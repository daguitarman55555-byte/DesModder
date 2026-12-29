/*
 * The bench's FLIP/APIC solver on the GPU, in WebGL2 fragment shaders, so
 * 5 mm cells run faster than the CPU's 30 ms a step. It is the CPU solver in
 * flip.js step for step, with four differences, each because a fragment
 * shader cannot do the CPU's version cheaply:
 *
 * - Pressure is solved by conjugate gradient preconditioned with one
 *   multigrid V-cycle (McAdams, Sifakis & Teran 2010), for a fixed number of
 *   iterations from the last step's pressure, not with MIC(0), whose
 *   preconditioner runs cell after cell. Every scalar stays on the GPU.
 * - Particles are pushed apart from the neighbours found in a table of bins
 *   0.4 h across, all at once rather than one after another.
 * - Particle-to-grid adds with float blending: each particle draws one 3x3
 *   point over the u faces, v faces and cell centres it touches.
 * - The fastest particle, which sizes the next step, is read a step or two
 *   late, plus what gravity can have added since.
 *
 * State lives in float textures. Particle i is texel (i % PW, i / PW) of
 * P0 (x, y, vx, vy), P1 (APIC's du/dx, du/dy, dv/dx, dv/dy) and F (on the
 * grid this step). Grid cell (i, j) is texel (i, j), the CPU's i * fNumY + j;
 * u sits on its left face, v on its bottom face, as in flip.js.
 *
 * Scenes and the page read pos, vel, particleDensity, cellType and p as on
 * the CPU; each is read back from the GPU the first time it is asked for
 * after a step, so a frame pays for one read of each, not one a step.
 *
 * Needs flip.js first (it borrows nextDt, advance, volume, front and
 * surfaceAt). Works on the page and in a worker (OffscreenCanvas).
 */
import { DRIFT_REACH, FlipFluid, SPURT, THIN, WARMEST } from "./flip.js";
import { Solids } from "./solids.js";

const PW = 512; // particle texture width
const SPREAD = 64; // interleaving of the particle draws
const FLUID = 0;
const AIR = 1;
const SOLID = 2;
const MOST_ROUNDS = 40;
/** What liquids weigh is counted in this, kg/m^3. */
const UNIT = 1000;
/** Liquids that do not mix part in drops this wide, metres. */
const DROP = 0.003;

const COMMON = `#version 300 es
precision highp float;
precision highp int;
precision highp sampler2D;
uniform ivec2 N;
uniform float h;
uniform float r;
uniform float rest, cut; // particles in a full cell; solve to the cut surface
const float FLUID = 0., AIR = 1., SOLID = 2.;
const ivec2 E1 = ivec2(1, 0), E2 = ivec2(0, 1);
bool inGrid(ivec2 c) { return c.x >= 0 && c.y >= 0 && c.x < N.x && c.y < N.y; }
bool inTank(ivec2 c) { return c.x > 0 && c.y > 0 && c.x < N.x - 1 && c.y < N.y - 1; }
// Every program is built twice, with solids.js in the tank and without.
#ifdef SHAPES
// The open share of the faces left of and below a cell, and the velocity of
// what shuts the rest; coarse grids have the shares only.
uniform sampler2D faceT;
vec2 wAt(ivec2 c) { return inGrid(c) ? texelFetch(faceT, c, 0).xy : vec2(0.); }
#endif
`;

const CELL = `
uniform sampler2D cellT;
float typeAt(ivec2 c) { return inGrid(c) ? texelFetch(cellT, c, 0).r : SOLID; }
float sAt(ivec2 c) { return typeAt(c) == SOLID ? 0. : 1.; }
// How open the sides of a cell are, and all of them.
#ifdef SHAPES
#define SHARED(f, c) dot(sides(c), vec4(f(c + E1), f(c - E1), f(c + E2), f(c - E2)))
vec4 sides(ivec2 c) {
  vec2 w = wAt(c);
  return vec4(wAt(c + E1).x, w.x, wAt(c + E2).y, w.y);
}
float openings(ivec2 c) { return dot(sides(c), vec4(1.)); }
#else
#define SHARED(f, c) (f(c + E1) + f(c - E1) + f(c + E2) + f(c - E2))
float openings(ivec2 c) { return sAt(c + E1) + sAt(c - E1) + sAt(c + E2) + sAt(c - E2); }
#endif
// The matrix's diagonal: open sides, or with the surface cut what \`mark\` left.
// Coarse grids have one channel, so theirs is always the open sides.
float diagOf(ivec2 c) {
  float b = texelFetch(cellT, c, 0).b;
  return cut > 0. && b > 0. ? b : openings(c);
}
// flip.js surfaceCut, from the densities of a liquid cell and an air cell.
float surfaceCut(float dc, float da) {
  return dc <= 0.5 * rest ? 1. : clamp((min(dc, rest) + da) / rest - 0.5, 0.1, 1.);
}
`;

const FULL_VS = `#version 300 es
void main() {
  vec2 p = vec2(float((gl_VertexID & 1) * 4 - 1), float((gl_VertexID & 2) * 2 - 1));
  gl_Position = vec4(p, 0., 1.);
}`;

// Distance to the solids at a point, and the way off them (solids.js, at).
const SOLIDS = `
#ifdef SHAPES
uniform sampler2D solidT; // by corner: distance, velocity, open share of a cell
float solidAt(vec2 p, out vec2 off) {
  vec2 g = clamp(p / h, vec2(0.), vec2(N) - 1.001), f = floor(g), t = g - f;
  ivec2 c = ivec2(f);
  float a = texelFetch(solidT, c, 0).x, b = texelFetch(solidT, c + E1, 0).x;
  float d = texelFetch(solidT, c + E2, 0).x, e = texelFetch(solidT, c + E1 + E2, 0).x;
  vec2 s = vec2(mix(b - a, e - d, t.y), mix(d - a, e - b, t.x));
  float l = length(s);
  off = l > 0. ? s / l : vec2(0., 1.);
  return mix(mix(a, b, t.x), mix(d, e, t.x), t.y);
}
vec2 solidSpeed(vec2 p) {
  return texelFetch(solidT, clamp(ivec2(round(p / h)), ivec2(0), N - 1), 0).yz;
}
#endif
`;

// Walls and solids, as handleParticleCollisions.
const COLLIDE = `${SOLIDS}
void collide(inout vec2 p, inout vec2 v, bool flying) {
#ifdef SHAPES
  vec2 n;
  float d = solidAt(p, n);
  if (d < r) {
    p += (r - d) * n;
    float vn = dot(v - solidSpeed(p), n);
    if (vn < 0. && flying) v -= vn * n;
  }
#endif
  p = clamp(p, vec2(h + r), vec2(float(N.x - 1) * h - r, float(N.y - 1) * h - r));
}
`;

const PARTICLE = `
uniform int np;
int pid() { ivec2 t = ivec2(gl_FragCoord.xy); return t.y * ${PW} + t.x; }
`;

// How much harder a speed pulls on one it is nearer to than a cell's breadth:
// one shut by a solid, or the tank's wall, half a cell off the faces along it.
const STIR = `
uniform sampler2D X; // the speeds, and how far off a solid they are
float nearer(float here, ivec2 c, int a) {
  float there = texelFetch(X, c, 0)[2 + a];
  return there <= 0. ? 1. / max(here / (here - there), 0.1) : 1.;
}
float beside(float here, ivec2 c, int a) { return inTank(c) ? nearer(here, c, a) : 2.; }
// What a cell weighs, if there is a pull across it: if it is liquid.
#ifdef MIXED
uniform sampler2D mixT;
float mass(ivec2 c, float pull) { return pull > 0. ? texelFetch(mixT, c, 0).x : 0.; }
#else
float mass(ivec2 c, float pull) { return float(pull > 0.); }
#endif
`;

// ------------------------------------------------------------ programs
/**
 * A whole red-black sweep in one draw: a cell of the second colour works its
 * neighbours of the first out itself. The same sums as in two draws, and it is
 * the draws that take time here, not the sums.
 */
const sweep = (more, q, chan, omega) => `${COMMON}${CELL}
uniform sampler2D qT, rhsT;
uniform int parity;
${more}
out vec4 o;
float was(ivec2 c) { return typeAt(c) == FLUID ? ${q} : 0.; }
float first(ivec2 c) {
  if (typeAt(c) != FLUID) return 0.;
  float ss = diagOf(c);
  if (ss == 0.) return 0.;
  float q = was(c);
  float gs = (texelFetch(rhsT, c, 0)[${chan}] + SHARED(was, c)) / ss;
  return q + ${omega} * (gs - q);
}
void main() {
  ivec2 c = ivec2(gl_FragCoord.xy);
  if (((c.x + c.y) & 1) == parity) { o = vec4(first(c)); return; }
  float ss = diagOf(c);
  if (typeAt(c) != FLUID || ss == 0.) { o = vec4(0.); return; }
  float q = was(c);
  float gs = (texelFetch(rhsT, c, 0)[${chan}] + SHARED(first, c)) / ss;
  o = vec4(q + ${omega} * (gs - q));
}`;

const PROGRAMS = {
  // Particle to grid: one 3x3 point per particle, additive. Outputs the
  // weighted u and its weight, the same for v, and density with occupancy.
  p2g: {
    vs: `${COMMON}
uniform sampler2D P0, P1;
uniform float apic;
uniform int block, np;
flat out vec4 pv;
flat out vec4 af;
flat out ivec2 occ;
#ifdef MIXED
uniform sampler2D kindT;
flat out vec4 kind;
#endif
void main() {
  // Interleaved order: neighbours in the seeding are far apart in the draw,
  // so additions to one cell do not queue behind each other.
  int id = (gl_VertexID % ${SPREAD}) * block + gl_VertexID / ${SPREAD};
  if (id >= np) { gl_Position = vec4(2., 2., 2., 1.); gl_PointSize = 1.; return; }
  ivec2 t = ivec2(id % ${PW}, id / ${PW});
  vec4 p = texelFetch(P0, t, 0);
  af = texelFetch(P1, t, 0) * apic;
#ifdef MIXED
  kind = texelFetch(kindT, t, 0);
#endif
  float x = clamp(p.x, h, float(N.x - 1) * h);
  float y = clamp(p.y, h, float(N.y - 1) * h);
  pv = vec4(x, y, p.zw);
  occ = clamp(ivec2(floor(p.xy / h)), ivec2(0), N - 1);
  ivec2 base = ivec2(floor(vec2(x, y) / h - 0.5));
  gl_Position = vec4((vec2(base) + 1.5) / vec2(N) * 2. - 1., 0., 1.);
  gl_PointSize = 3.;
}`,
    fs: `${COMMON}
flat in vec4 pv;
flat in vec4 af;
flat in ivec2 occ;
layout(location = 0) out vec4 oU;
layout(location = 1) out vec4 oV;
layout(location = 2) out vec4 oC;
// Of several liquids, what goes to the grid is momentum over mass.
#ifdef MIXED
flat in vec4 kind;
#define HEAVY kind.x
#else
#define HEAVY 1.
#endif
float w1(int X, int a, int b, float t) { return (X == a ? 1. - t : 0.) + (X == b ? t : 0.); }
void main() {
  ivec2 X = ivec2(gl_FragCoord.xy);
  float x = pv.x, y = pv.y, hh = 0.5 * h;
  {
    int x0 = min(int(floor(x / h)), N.x - 2);
    float tx = (x - float(x0) * h) / h;
    int y0 = min(int(floor((y - hh) / h)), N.y - 2);
    float ty = (y - hh - float(y0) * h) / h;
    float w = w1(X.x, x0, min(x0 + 1, N.x - 2), tx) * w1(X.y, y0, min(y0 + 1, N.y - 2), ty);
    float val = pv.z + af.x * (float(X.x) * h - x) + af.y * (float(X.y) * h + hh - y);
    oU = vec4(w * val, w, 0., 0.) * HEAVY;
  }
  {
    int x0 = min(int(floor((x - hh) / h)), N.x - 2);
    float tx = (x - hh - float(x0) * h) / h;
    int y0 = min(int(floor(y / h)), N.y - 2);
    float ty = (y - float(y0) * h) / h;
    float w = w1(X.x, x0, min(x0 + 1, N.x - 2), tx) * w1(X.y, y0, min(y0 + 1, N.y - 2), ty);
    float val = pv.w + af.z * (float(X.x) * h + hh - x) + af.w * (float(X.y) * h - y);
    oV = vec4(w * val, w, 0., 0.) * HEAVY;
  }
  {
    int x0 = int(floor((x - hh) / h));
    float tx = (x - hh - float(x0) * h) / h;
    int y0 = int(floor((y - hh) / h));
    float ty = (y - hh - float(y0) * h) / h;
    float w = w1(X.x, x0, min(x0 + 1, N.x - 2), tx) * w1(X.y, y0, min(y0 + 1, N.y - 2), ty);
    oC = vec4(w, X == occ ? 1. : 0., 0., 0.);
#ifdef MIXED
    oC.zw = w * kind.xy;
    oV.z = w * kind.z;
#endif
  }
}`,
  },

  // Normalise the sums; solid faces take the solid's velocity. Cell types.
  prep: {
    fs: `${COMMON}
#ifdef SHAPES
uniform sampler2D solidT;
#endif
uniform sampler2D accU, accV, accC;
layout(location = 0) out vec4 oVel;
layout(location = 1) out vec4 oCell;
void main() {
  ivec2 c = ivec2(gl_FragCoord.xy);
  vec4 au = texelFetch(accU, c, 0), av = texelFetch(accV, c, 0), ac = texelFetch(accC, c, 0);
  float u = au.g > 0. ? au.r / au.g : 0.;
  float v = av.g > 0. ? av.r / av.g : 0.;
  bool sc = !inTank(c);
#ifdef SHAPES
  vec4 w = texelFetch(faceT, c, 0);
  sc = sc || w.x + w.y + wAt(c + E1).x + wAt(c + E2).y == 0.;
  if (w.x == 0.) u = w.z;
  if (w.y == 0.) v = w.w;
#else
  if (sc || !inTank(c - E1)) u = 0.;
  if (sc || !inTank(c - E2)) v = 0.;
#endif
  oVel = vec4(u, v, 0., 0.);
  // flip.js foldDensity: what particles beside a wall gave the wall's cells
  // belongs to the cell beside it, and solids take a share of the cells
  // around them.
  float dens = 0.;
  if (inTank(c)) {
    int x0 = c.x == 1 ? -1 : 0, x1 = c.x == N.x - 2 ? 1 : 0;
    int y0 = c.y == 1 ? -1 : 0, y1 = c.y == N.y - 2 ? 1 : 0;
    for (int i = x0; i <= x1; i++)
      for (int j = y0; j <= y1; j++) dens += texelFetch(accC, c + ivec2(i, j), 0).r;
#ifdef SHAPES
    dens /= texelFetch(solidT, c, 0).w;
#endif
  }
  oCell = vec4(sc ? SOLID : ac.g > 0. ? FLUID : AIR, dens, 0., 0.);
}`,
  },

  // Several liquids: what a cell holds of them weighs so much (over UNIT), is so
  // thick (viscosity over UNIT; thicknesses mix by their logarithms) and is of
  // such a sort (see \`liquids\`). A cell with next to none asks round it.
  blend: {
    fs: `${COMMON}
uniform sampler2D accV, accC;
out vec4 o;
vec4 held(ivec2 c) {
  vec4 sum = vec4(0.);
  if (!inTank(c)) return sum;
  int x0 = c.x == 1 ? -1 : 0, x1 = c.x == N.x - 2 ? 1 : 0;
  int y0 = c.y == 1 ? -1 : 0, y1 = c.y == N.y - 2 ? 1 : 0;
  for (int i = x0; i <= x1; i++)
    for (int j = y0; j <= y1; j++) {
      ivec2 q = c + ivec2(i, j);
      sum += vec4(texelFetch(accC, q, 0).rba, texelFetch(accV, q, 0).b);
    }
  return sum;
}
void main() {
  ivec2 c = ivec2(gl_FragCoord.xy);
  vec4 m = held(c);
  if (m.x < 0.05)
    for (int k = 0; k < 9; k++) m += held(c + ivec2(k % 3, k / 3) - 1);
  o = m.x > 1e-4 ? vec4(m.y, m.z, m.w, 0.) / m.x : vec4(1., -14., 1., 0.);
  o.y = exp(o.y);
}`,
  },

  // How much a push gives the liquid at a face: one over what it weighs there,
  // the mean of the two sides, or of the one with liquid. With the open share.
  weigh: {
    fs: `${COMMON}${CELL}
uniform sampler2D mixT;
out vec4 o;
float heavy(ivec2 c) { return texelFetch(mixT, c, 0).x; }
float gives(ivec2 c, ivec2 a) {
  bool here = typeAt(c) == FLUID, there = typeAt(a) == FLUID;
  return here && there ? 2. / (heavy(c) + heavy(a)) : here ? 1. / heavy(c) : there ? 1. / heavy(a) : 1.;
}
void main() {
  ivec2 c = ivec2(gl_FragCoord.xy);
  vec2 g = vec2(gives(c, c - E1), gives(c, c - E2));
  o = vec4(wAt(c) * g, g);
}`,
  },

  // flip.js markSurface, and the pressure matrix's diagonal with the
  // surface where it cuts between a liquid and an air cell.
  mark: {
    fs: `${COMMON}${CELL}
out vec4 o;
float dAt(ivec2 c) { return inGrid(c) ? texelFetch(cellT, c, 0).g : 0.; }
bool wet(ivec2 c) { return typeAt(c) != SOLID && dAt(c) > 0.5 * rest; }
float marked(ivec2 c) {
  float t = typeAt(c);
  if (t != FLUID || dAt(c) > 0.5 * rest) return t;
  return (wet(c + E1) && wet(c + 2 * E1)) || (wet(c - E1) && wet(c - 2 * E1)) ||
         (wet(c + E2) && wet(c + 2 * E2)) || (wet(c - E2) && wet(c - 2 * E2)) ? AIR : FLUID;
}
void main() {
  ivec2 c = ivec2(gl_FragCoord.xy);
  float t = marked(c), dc = dAt(c), sum = 0.;
#ifndef SHAPES // else the slivers come first, then diagonal below
  if (t == FLUID) {
    ivec2 e[4] = ivec2[4](E1, -E1, E2, -E2);
    for (int i = 0; i < 4; i++) {
      float a = marked(c + e[i]);
      sum += a == SOLID ? 0. : a == AIR ? 1. / surfaceCut(dc, dAt(c + e[i])) : 1.;
    }
  }
#endif
  o = vec4(t, dc, sum, 0.);
}`,
  },

  // flip.js fillSlivers, one pass of it.
  sliver: {
    fs: `${COMMON}${CELL}
uniform sampler2D solidT;
out vec4 o;
float lean(ivec2 c) { float t = typeAt(c); return t == FLUID ? 1. : t == AIR ? -1. : 0.; }
void main() {
  ivec2 c = ivec2(gl_FragCoord.xy);
  o = texelFetch(cellT, c, 0);
  if (o.r != AIR || texelFetch(solidT, c, 0).w == 1.) return;
  if (SHARED(lean, c) > 0.) o.r = FLUID;
}`,
  },

  // The matrix's diagonal between solids.
  diagonal: {
    fs: `${COMMON}${CELL}
out vec4 o;
void main() {
  ivec2 c = ivec2(gl_FragCoord.xy);
  o = texelFetch(cellT, c, 0);
  o.b = 0.;
  if (o.r != FLUID) return;
  ivec2 e[4] = ivec2[4](E1, -E1, E2, -E2);
  vec4 w = sides(c);
  for (int i = 0; i < 4; i++) {
    if (w[i] == 0.) continue;
    vec4 a = texelFetch(cellT, c + e[i], 0);
    o.b += a.r == AIR && cut > 0. ? w[i] / surfaceCut(o.g, a.g) : w[i];
  }
}`,
  },

  // Open shares of a coarse grid's faces: the mean of the two they are of.
  coarseFace: {
    fs: `${COMMON}
uniform sampler2D fineF;
uniform ivec2 NF;
out vec4 o;
vec2 f(ivec2 c) { return c.x < NF.x && c.y < NF.y ? texelFetch(fineF, c, 0).xy : vec2(0.); }
void main() {
  ivec2 c = ivec2(gl_FragCoord.xy) * 2;
  vec2 a = f(c);
  o = vec4(0.5 * (a.x + f(c + E2).x), 0.5 * (a.y + f(c + E1).y), 0., 0.);
}`,
  },

  // Right-hand sides: minus the divergence, and the drift solve's outflow.
  rhs: {
    fs: `${COMMON}${CELL}
uniform sampler2D vel0;
uniform float band, driftScale, driftSurface;
out vec4 o;
bool deepInside(ivec2 c) {
  for (int di = -2; di <= 2; di++)
    for (int dj = -2; dj <= 2; dj++) {
      if (abs(di) + abs(dj) > 2) continue;
      ivec2 q = c + ivec2(di, dj);
      if (inGrid(q) && texelFetch(cellT, q, 0).r == AIR) return false;
    }
  return true;
}
void main() {
  ivec2 c = ivec2(gl_FragCoord.xy);
  vec4 cell = texelFetch(cellT, c, 0);
  if (cell.r != FLUID || openings(c) == 0.) { o = vec4(0.); return; }
  vec4 v = texelFetch(vel0, c, 0);
  vec2 on = vec2(texelFetch(vel0, c + E1, 0).x, texelFetch(vel0, c + E2, 0).y);
  float div = on.x - v.x + on.y - v.y;
#ifdef SHAPES // flip.js outflow
  vec4 w = texelFetch(faceT, c, 0), wr = texelFetch(faceT, c + E1, 0), wt = texelFetch(faceT, c + E2, 0);
  div = mix(wr.z, on.x, wr.x) - mix(w.z, v.x, w.x) + mix(wt.w, on.y, wt.y) - mix(w.w, v.y, w.y);
#endif
  float b = 0.;
  if (driftScale > 0.) {
    float raw = cell.g - rest;
    float excess = raw > band ? raw - band : raw < -band ? raw + band : 0.;
    if (deepInside(c) || (excess > 0. && driftSurface > 0.)) b = driftScale * excess;
  }
  o = vec4(-div, b, 0., 0.);
}`,
  },

  // One half-sweep of red-black SOR on A q = b, A as in projectPcg.
  sor: {
    fs: sweep(
      "uniform int chan;\nuniform float omega, qScale;",
      "texelFetch(qT, c, 0).r * qScale",
      "chan",
      "omega"
    ),
  },

  // Conjugate gradient, as projectPcg but every scalar a 1x1 texture.
  // Start: q from last step's times qScale, r = b - A q.
  pcgInit: {
    fs: `${COMMON}${CELL}
uniform sampler2D qT, rhsT;
uniform int chan;
uniform float qScale;
layout(location = 0) out vec4 oQ;
layout(location = 1) out vec4 oR;
float nq(ivec2 c) { return typeAt(c) == FLUID ? texelFetch(qT, c, 0).r * qScale : 0.; }
void main() {
  ivec2 c = ivec2(gl_FragCoord.xy);
  float ss = diagOf(c);
  if (typeAt(c) != FLUID || ss == 0.) { oQ = vec4(0.); oR = vec4(0.); return; }
  float q = nq(c);
  float Aq = ss * q - SHARED(nq, c);
  oQ = vec4(q);
  oR = vec4(texelFetch(rhsT, c, 0)[chan] - Aq);
}`,
  },

  // A d, and d . A d per cell for the sum.
  matvec: {
    fs: `${COMMON}${CELL}
uniform sampler2D dT;
out vec4 o;
float nd(ivec2 c) { return typeAt(c) == FLUID ? texelFetch(dT, c, 0).r : 0.; }
void main() {
  ivec2 c = ivec2(gl_FragCoord.xy);
  float ss = diagOf(c);
  if (typeAt(c) != FLUID || ss == 0.) { o = vec4(0.); return; }
  float d = nd(c);
  float Ad = ss * d - SHARED(nd, c);
  o = vec4(Ad, d * Ad, 0., 0.);
}`,
  },

  // q += alpha d, r -= alpha A d, alpha = sigma / (d . A d).
  pcgUpdate: {
    fs: `${COMMON}
uniform sampler2D qT, rT, dT, adT, sigT, dAdT;
layout(location = 0) out vec4 oQ;
layout(location = 1) out vec4 oR;
void main() {
  ivec2 c = ivec2(gl_FragCoord.xy);
  float dAd = texelFetch(dAdT, ivec2(0), 0).r;
  float alpha = dAd != 0. ? texelFetch(sigT, ivec2(0), 0).r / dAd : 0.;
  oQ = vec4(texelFetch(qT, c, 0).r + alpha * texelFetch(dT, c, 0).r);
  oR = vec4(texelFetch(rT, c, 0).r - alpha * texelFetch(adT, c, 0).r);
}`,
  },

  // d = z + beta d, beta = sigma new / sigma old (0 on the first).
  pcgDir: {
    fs: `${COMMON}
uniform sampler2D zT, dT, newT, oldT;
uniform float first;
out vec4 o;
void main() {
  ivec2 c = ivec2(gl_FragCoord.xy);
  float old = texelFetch(oldT, ivec2(0), 0).r;
  float beta = first > 0. || old == 0. ? 0. : texelFetch(newT, ivec2(0), 0).r / old;
  o = vec4(texelFetch(zT, c, 0).r + beta * texelFetch(dT, c, 0).r);
}`,
  },

  // Sum over 16x16 blocks: of X.r Y.r (mode 0), X.g (1), X.r (2) or X.b (3).
  sum: {
    fs: `${COMMON}
uniform sampler2D X, Y;
uniform ivec2 size;
uniform int mode;
out vec4 o;
void main() {
  ivec2 b = ivec2(gl_FragCoord.xy) * 16;
  float s = 0.;
  for (int i = 0; i < 16; i++)
    for (int j = 0; j < 16; j++) {
      ivec2 c = b + ivec2(i, j);
      if (c.x >= size.x || c.y >= size.y) continue;
      vec4 t = texelFetch(X, c, 0);
      s += mode == 0 ? t.r * texelFetch(Y, c, 0).r : mode == 1 ? t.g : mode == 3 ? t.b : t.r;
    }
  o = vec4(s);
}`,
  },

  // Multigrid: a coarse cell is liquid if any of its four is, solid if all
  // four are, else air.
  coarseType: {
    fs: `${COMMON}
uniform sampler2D fineT;
uniform ivec2 NF;
out vec4 o;
void main() {
  ivec2 c = ivec2(gl_FragCoord.xy) * 2;
  float liquid = 0., solid = 0.;
  for (int i = 0; i < 4; i++) {
    ivec2 f = c + ivec2(i & 1, i >> 1);
    float t = f.x < NF.x && f.y < NF.y ? texelFetch(fineT, f, 0).r : SOLID;
    liquid += t == FLUID ? 1. : 0.;
    solid += t == SOLID ? 1. : 0.;
  }
  o = vec4(liquid > 0. ? FLUID : solid == 4. ? SOLID : AIR);
}`,
  },

  // The fine residual b - A q, summed over each coarse cell's four and
  // halved: with piecewise-constant prolongation the Galerkin coarse
  // operator is twice the coarse grid's own stencil.
  restrict: {
    fs: `${COMMON}${CELL}
uniform sampler2D fineT, qF, rhsF, coarseT;
uniform ivec2 NF;
uniform int chan;
out vec4 o;
float fType(ivec2 c) { return c.x >= 0 && c.y >= 0 && c.x < NF.x && c.y < NF.y ? texelFetch(fineT, c, 0).r : SOLID; }
float fs_(ivec2 c) { return fType(c) == SOLID ? 0. : 1.; }
float fq(ivec2 c) { return fType(c) == FLUID ? texelFetch(qF, c, 0).r : 0.; }
#ifdef SHAPES
uniform sampler2D fineF;
vec2 fw(ivec2 c) { return c.x >= 0 && c.y >= 0 && c.x < NF.x && c.y < NF.y ? texelFetch(fineF, c, 0).xy : vec2(0.); }
vec4 fsides(ivec2 c) { vec2 w = fw(c); return vec4(fw(c + E1).x, w.x, fw(c + E2).y, w.y); }
#else
vec4 fsides(ivec2 c) { return vec4(fs_(c + E1), fs_(c - E1), fs_(c + E2), fs_(c - E2)); }
#endif
void main() {
  ivec2 C = ivec2(gl_FragCoord.xy);
  if (texelFetch(coarseT, C, 0).r != FLUID) { o = vec4(0.); return; }
  float sum = 0.;
  for (int i = 0; i < 4; i++) {
    ivec2 c = C * 2 + ivec2(i & 1, i >> 1);
    if (fType(c) != FLUID) continue;
    float b = texelFetch(fineT, c, 0).b;
    vec4 w = fsides(c);
    float ss = cut > 0. && b > 0. ? b : dot(w, vec4(1.));
    if (ss == 0.) continue;
    float Aq = ss * fq(c) - dot(w, vec4(fq(c + E1), fq(c - E1), fq(c + E2), fq(c - E2)));
    sum += texelFetch(rhsF, c, 0)[chan] - Aq;
  }
  o = vec4(0.5 * sum);
}`,
  },

  // Add the coarse correction to each liquid cell.
  prolong: {
    fs: `${COMMON}${CELL}
uniform sampler2D qT, qC;
out vec4 o;
void main() {
  ivec2 c = ivec2(gl_FragCoord.xy);
  float q = texelFetch(qT, c, 0).r;
  float ss = diagOf(c);
  if (typeAt(c) == FLUID && ss > 0.) q += texelFetch(qC, c / 2, 0).r;
  o = vec4(q);
}`,
  },

  // The same, fused with the first half-sweep after it: one pass fewer a
  // level. A liquid neighbour always has a non-solid side (this cell), so
  // it takes the correction too.
  prolongSor: {
    fs: sweep(
      "uniform sampler2D qC;",
      "texelFetch(qT, c, 0).r + texelFetch(qC, c / 2, 0).r",
      "0",
      "1."
    ),
  },

  // Largest |b - A q| and |b| over the liquid, for checking convergence.
  residual: {
    fs: `${COMMON}${CELL}
uniform sampler2D qT, rhsT;
uniform int chan;
out vec4 o;
float nq(ivec2 c) { return typeAt(c) == FLUID ? texelFetch(qT, c, 0).r : 0.; }
void main() {
  ivec2 c = ivec2(gl_FragCoord.xy);
  float ss = diagOf(c);
  if (typeAt(c) != FLUID || ss == 0.) { o = vec4(0.); return; }
  float b = texelFetch(rhsT, c, 0)[chan];
  float Aq = ss * nq(c) - SHARED(nq, c);
  o = vec4(abs(b - Aq), abs(b), 0., 0.);
}`,
  },

  // Apply the pressure; mark the faces that border liquid or solid.
  project: {
    fs: `${COMMON}${CELL}
uniform sampler2D vel0, qT;
#ifdef MIXED
uniform sampler2D heavyT;
#endif
out vec4 o;
float Q(ivec2 c) { return inGrid(c) ? texelFetch(qT, c, 0).r : 0.; }
float across(ivec2 c, ivec2 a) {
  float push = Q(a) - Q(c);
  if (cut <= 0.) return push;
  vec4 C = texelFetch(cellT, c, 0), A = texelFetch(cellT, a, 0);
  if (C.r == FLUID && A.r == AIR) return push / surfaceCut(C.g, A.g);
  if (A.r == FLUID && C.r == AIR) return push / surfaceCut(A.g, C.g);
  return push;
}
void main() {
  ivec2 c = ivec2(gl_FragCoord.xy);
  vec4 v0 = texelFetch(vel0, c, 0);
  float q = Q(c), s = sAt(c), t = typeAt(c);
  float u = v0.x, v = v0.y;
#ifdef SHAPES
  // flip.js markGood and extrapolateVelocity: known are the liquid's open
  // faces and the tank's own; solids get the water's.
  vec2 w = wAt(c), gives = vec2(1.);
#ifdef MIXED
  gives = texelFetch(heavyT, c, 0).zw;
#endif
  if (w.x > 0.) u += gives.x * across(c, c - E1);
  if (w.y > 0.) v += gives.y * across(c, c - E2);
  u = clamp(u, -${SPURT.toFixed(1)}, ${SPURT.toFixed(1)});
  v = clamp(v, -${SPURT.toFixed(1)}, ${SPURT.toFixed(1)});
  bvec2 good = bvec2(w.x > 0. && (t == FLUID || typeAt(c - E1) == FLUID), w.y > 0. && (t == FLUID || typeAt(c - E2) == FLUID));
  o = vec4(u, v, good.x || !inTank(c) || !inTank(c - E1) ? 1. : 0., good.y || !inTank(c) || !inTank(c - E2) ? 1. : 0.);
  return;
#endif
  if (s > 0. && sAt(c - E1) > 0.) u += across(c, c - E1);
  if (s > 0. && sAt(c - E2) > 0.) v += across(c, c - E2);
  o = vec4(u, v, t != AIR || typeAt(c - E1) != AIR ? 1. : 0., t != AIR || typeAt(c - E2) != AIR ? 1. : 0.);
}`,
  },

  // Thick liquids, flip.js `stir`, for both faces of a cell at once. First the
  // speeds with those a solid shuts at the solid's own, and how far each face
  // is from it in cells: nought or less where it is shut.
  stirOff: {
    fs: `${COMMON}${SOLIDS}
uniform sampler2D X;
out vec4 o;
void main() {
  ivec2 c = ivec2(gl_FragCoord.xy);
  o = vec4(texelFetch(X, c, 0).xy, 1., 1.);
  bvec2 open = bvec2(inTank(c) && inTank(c - E1), inTank(c) && inTank(c - E2));
  if (!open.x) o.x = 0.;
  if (!open.y) o.y = 0.;
#ifdef SHAPES
  vec4 w = texelFetch(faceT, c, 0);
  vec2 n;
  if (open.x) {
    o.z = solidAt((vec2(c) + vec2(0., 0.5)) * h, n) / h;
    if (w.x == 0. || o.z <= 0.) { o.z = min(o.z, 0.); o.x = w.z; }
  }
  if (open.y) {
    o.w = solidAt((vec2(c) + vec2(0.5, 0.)) * h, n) / h;
    if (w.y == 0. || o.w <= 0.) { o.w = min(o.w, 0.); o.y = w.w; }
  }
#endif
}`,
  },

  // The matrix: the pull across a cell, that round its lower left corner, and
  // the diagonals of u and v, nought where the speed is not to be found.
  stirAll: {
    fs: `${COMMON}${CELL}${STIR}
uniform float k;
out vec4 o;
#ifdef MIXED
float thick(ivec2 c) { return texelFetch(mixT, c, 0).y; }
#endif
float across(ivec2 c) {
#ifdef MIXED
  return typeAt(c) == FLUID ? 2. * k * thick(c) : 0.;
#endif
  return typeAt(c) == FLUID ? 2. * k : 0.;
}
float round_(ivec2 c) {
  vec4 t = vec4(typeAt(c), typeAt(c - E1), typeAt(c - E2), typeAt(c - E1 - E2));
  vec4 wet = vec4(equal(t, vec4(FLUID)));
  float many = dot(wet, vec4(1.));
  if (many == 0.) return 0.;
  float all_ = k * (4. - dot(vec4(equal(t, vec4(AIR))), vec4(1.))) / 4.;
#ifdef MIXED // one on another they slide as the thinnest lets them
  all_ *= many / dot(wet, 1. / vec4(thick(c), thick(c - E1), thick(c - E2), thick(c - E1 - E2)));
#endif
  return all_;
}
void main() {
  ivec2 c = ivec2(gl_FragCoord.xy);
  o = vec4(across(c), round_(c), 0., 0.);
  if (!inTank(c)) return;
  vec2 all_ = vec2(0.); // an output takes no index that is worked out
  for (int a = 0; a < 2; a++) {
    ivec2 back = a == 0 ? E1 : E2, side = a == 0 ? E2 : E1;
    float here = texelFetch(X, c, 0)[2 + a];
    if (!inTank(c - back) || here <= 0.) continue;
    vec2 w = vec2(o.x, across(c - back)), s = vec2(o.y, round_(c + side));
    if (s.x + s.y == 0.) continue;
    all_[a] = 0.5 * (mass(c, w.x) + mass(c - back, w.y))
      + w.x * nearer(here, c + back, a) + w.y * nearer(here, c - back, a)
      + s.x * beside(here, c - side, a) + s.y * beside(here, c + side, a);
  }
  o.zw = all_;
}`,
  },

  // What the speeds there are leave over: r, and r . r / diagonal to sum.
  stirRest: {
    fs: `${COMMON}${STIR}
uniform sampler2D W;
out vec4 o;
void main() {
  ivec2 c = ivec2(gl_FragCoord.xy);
  vec3 left = vec3(0.);
  vec4 w = texelFetch(W, c, 0);
  for (int a = 0; a < 2; a++) {
    if (w[2 + a] == 0.) continue;
    ivec2 back = a == 0 ? E1 : E2, side = a == 0 ? E2 : E1;
    vec4 x = texelFetch(X, c, 0);
    float here = x[2 + a], wb = texelFetch(W, c - back, 0).x, st = texelFetch(W, c + side, 0).y;
    float own = 0.5 * (mass(c, w.x) + mass(c - back, wb));
    #define AT(q, b) texelFetch(X, q, 0)[b]
    left[a] = (own - w[2 + a]) * x[a]
      + w.x * nearer(here, c + back, a) * AT(c + back, a)
      + wb * nearer(here, c - back, a) * AT(c - back, a)
      + w.y * (beside(here, c - side, a) * AT(c - side, a) - x[1 - a] + AT(c - back, 1 - a))
      + st * (beside(here, c + side, a) * AT(c + side, a) + AT(c + side, 1 - a) - AT(c + side - back, 1 - a));
    left.z += left[a] * left[a] / w[2 + a];
  }
  o = vec4(left, 0.);
}`,
  },

  // The matrix times a way to go, and the two multiplied to sum.
  stirDoes: {
    fs: `${COMMON}
uniform sampler2D W, dT;
out vec4 o;
#define D(q) texelFetch(dT, q, 0).xy
void main() {
  ivec2 c = ivec2(gl_FragCoord.xy);
  o = vec4(0.);
  vec4 w = texelFetch(W, c, 0);
  if (w.z + w.w == 0.) return;
  float l = texelFetch(W, c - E1, 0).x, b = texelFetch(W, c - E2, 0).x;
  float t = texelFetch(W, c + E2, 0).y, r = texelFetch(W, c + E1, 0).y;
  vec2 d = D(c), L = D(c - E1), R = D(c + E1), B = D(c - E2), T = D(c + E2);
  float TL = D(c + E2 - E1).y, RB = D(c + E1 - E2).x;
  if (w.z > 0.) o.x = w.z * d.x - w.x * R.x - l * L.x - w.y * (B.x - d.y + L.y) - t * (T.x + T.y - TL);
  if (w.w > 0.) o.y = w.w * d.y - w.x * T.y - b * B.y - w.y * (L.y - d.x + B.x) - r * (R.y + R.x - RB);
  o.z = dot(o.xy, d);
}`,
  },

  // Conjugate gradients as pcgUpdate and pcgDir, over the diagonal alone. Once
  // hardly anything is left it stands still: what is left is rounding.
  stirGo: {
    fs: `${COMMON}
uniform sampler2D W, X, rT, dT, adT, sigT, dAdT, begunT;
layout(location = 0) out vec4 oX;
layout(location = 1) out vec4 oR;
void main() {
  ivec2 c = ivec2(gl_FragCoord.xy);
  float dAd = texelFetch(dAdT, ivec2(0), 0).r, sig = texelFetch(sigT, ivec2(0), 0).r;
  float far = dAd > 0. && sig > 1e-9 * texelFetch(begunT, ivec2(0), 0).r ? sig / dAd : 0.;
  vec2 all_ = texelFetch(W, c, 0).zw;
  oX = texelFetch(X, c, 0);
  oX.xy += far * texelFetch(dT, c, 0).xy;
  vec2 r = texelFetch(rT, c, 0).xy - far * texelFetch(adT, c, 0).xy;
  oR = vec4(r, dot(r * r, vec2(all_.x > 0. ? 1. / all_.x : 0., all_.y > 0. ? 1. / all_.y : 0.)), 0.);
}`,
  },
  stirTurn: {
    fs: `${COMMON}
uniform sampler2D W, rT, dT, newT, oldT;
uniform float first;
out vec4 o;
void main() {
  ivec2 c = ivec2(gl_FragCoord.xy);
  float old = texelFetch(oldT, ivec2(0), 0).r;
  float beta = first > 0. || old == 0. ? 0. : texelFetch(newT, ivec2(0), 0).r / old;
  vec2 all_ = texelFetch(W, c, 0).zw, r = texelFetch(rT, c, 0).xy;
  o = vec4(vec2(all_.x > 0. ? r.x / all_.x : 0., all_.y > 0. ? r.y / all_.y : 0.) + beta * texelFetch(dT, c, 0).xy, 0., 0.);
}`,
  },

  // One layer of extrapolation into the air, as extrapolateVelocity.
  extrapolate: {
    fs: `${COMMON}
uniform sampler2D X;
out vec4 o;
void main() {
  ivec2 c = ivec2(gl_FragCoord.xy);
  vec4 f = texelFetch(X, c, 0);
  o = f;
  if (c.x < 1 || c.y < 1 || c.x > N.x - 2 || c.y > N.y - 2) return;
  vec4 a = texelFetch(X, c - E1, 0), b = texelFetch(X, c + E1, 0);
  vec4 d = texelFetch(X, c - E2, 0), e = texelFetch(X, c + E2, 0);
  if (f.z == 0.) {
    float n = a.z + b.z + d.z + e.z;
    if (n > 0.) { o.x = (a.z * a.x + b.z * b.x + d.z * d.x + e.z * e.x) / n; o.z = 1.; }
  }
  if (f.w == 0.) {
    float n = a.w + b.w + d.w + e.w;
    if (n > 0.) { o.y = (a.w * a.y + b.w * b.y + d.w * d.y + e.w * e.y) / n; o.w = 1.; }
  }
}`,
  },

  // flip.js slideAlongSolids.
  slide: {
    fs: `${COMMON}${SOLIDS}
uniform sampler2D X;
out vec4 o;
void main() {
  ivec2 c = ivec2(gl_FragCoord.xy);
  o = texelFetch(X, c, 0);
  if (!inTank(c)) return;
  vec4 f = o;
  vec2 w = wAt(c), n, own;
  if (w.x == 0. && f.z > 0. && inTank(c - E1)) {
    vec4 a = texelFetch(X, c + E2, 0), b = texelFetch(X, c - E1, 0), d = texelFetch(X, c - E1 + E2, 0);
    float k = f.w + a.w + b.w + d.w;
    float v = k > 0. ? (f.w * f.y + a.w * a.y + b.w * b.y + d.w * d.y) / k : 0.;
    vec2 p = (vec2(c) + vec2(0., 0.5)) * h;
    solidAt(p, n);
    o.x -= dot(vec2(f.x, v) - solidSpeed(p), n) * n.x;
  }
  if (w.y == 0. && f.w > 0. && inTank(c - E2)) {
    vec4 a = texelFetch(X, c + E1, 0), b = texelFetch(X, c - E2, 0), d = texelFetch(X, c - E2 + E1, 0);
    float k = f.z + a.z + b.z + d.z;
    float u = k > 0. ? (f.z * f.x + a.z * a.x + b.z * b.x + d.z * d.x) / k : 0.;
    vec2 p = (vec2(c) + vec2(0.5, 0.)) * h;
    solidAt(p, n);
    o.y -= dot(vec2(u, f.y) - solidSpeed(p), n) * n.y;
  }
}`,
  },

  // Move particles: through last step's grid (RK2), or by their own
  // velocity; then gravity and collisions.
  advect: {
    fs: `${COMMON}${PARTICLE}${COLLIDE}
uniform sampler2D P0, F, velX;
uniform float dt, gridAdvect, hasField;
uniform vec2 g;
out vec4 o;
#ifdef MIXED
uniform sampler2D kindT, mixT;
uniform float drop;
// Stirred up, liquids that do not mix part again: a particle goes through the
// rest as a drop would, by how much heavier than all about it its sort is. The
// slips of a cell's particles add up to nought. Not where they lie in order.
vec2 part(vec2 p) {
  float pull = length(g);
  if (pull == 0.) return vec2(0.);
  ivec2 c = clamp(ivec2(p / h), ivec2(1), N - 2);
  vec4 m = texelFetch(mixT, c, 0);
  float over = texelFetch(kindT, ivec2(gl_FragCoord.xy), 0).z - m.z;
  // (Nought all through: not a step has been taken with them yet.)
  if (m.x == 0. || abs(over) < 0.01 * m.z) return vec2(0.);
  vec2 down = g / pull;
  ivec2 e = ivec2(round(down * 1.4 / max(abs(down.x) + abs(down.y), 1.)));
  float order = texelFetch(mixT, clamp(c + e, ivec2(1), N - 2), 0).z - texelFetch(mixT, clamp(c - e, ivec2(1), N - 2), 0).z;
  float a = pull * abs(over) / m.x, d = drop;
  float slow = a * d * d / (18. * m.y / m.x), fast = sqrt(2.7 * a * d);
  return sign(over) * down * slow * fast / (slow + fast) * (1. - smoothstep(0.1, 0.7, order / abs(over)));
}
#endif
float face(ivec2 c, int k) { return texelFetch(velX, c, 0)[k]; }
float sampleKnown(int k, vec2 p, float fallback) {
  float dx = k == 0 ? 0. : 0.5 * h, dy = k == 0 ? 0.5 * h : 0.;
  float x = clamp(p.x, h, float(N.x - 1) * h), y = clamp(p.y, h, float(N.y - 1) * h);
  int x0 = min(int(floor((x - dx) / h)), N.x - 2);
  float tx = (x - dx - float(x0) * h) / h;
  int x1 = min(x0 + 1, N.x - 2);
  int y0 = min(int(floor((y - dy) / h)), N.y - 2);
  float ty = (y - dy - float(y0) * h) / h;
  int y1 = min(y0 + 1, N.y - 2);
  ivec2 c0 = ivec2(x0, y0), c1 = ivec2(x1, y0), c2 = ivec2(x1, y1), c3 = ivec2(x0, y1);
  float k0 = texelFetch(velX, c0, 0)[2 + k] * (1. - tx) * (1. - ty);
  float k1 = texelFetch(velX, c1, 0)[2 + k] * tx * (1. - ty);
  float k2 = texelFetch(velX, c2, 0)[2 + k] * tx * ty;
  float k3 = texelFetch(velX, c3, 0)[2 + k] * (1. - tx) * ty;
  float w = k0 + k1 + k2 + k3;
  float s = k0 * face(c0, k) + k1 * face(c1, k) + k2 * face(c2, k) + k3 * face(c3, k);
  return w < 0.999 ? fallback * (1. - w) + s : s;
}
void main() {
  vec4 p = texelFetch(P0, ivec2(gl_FragCoord.xy), 0);
  if (pid() >= np) { o = p; return; }
  vec2 x = p.xy, v = p.zw;
  bool flying = texelFetch(F, ivec2(gl_FragCoord.xy), 0).r == 0.;
  if (gridAdvect > 0.) {
    if (hasField > 0.) {
      if (flying) x += dt * v;
      else {
        vec2 m = x + 0.5 * dt * vec2(sampleKnown(0, x, v.x), sampleKnown(1, x, v.y));
        x += dt * vec2(sampleKnown(0, m, v.x), sampleKnown(1, m, v.y));
#ifdef MIXED
        x += dt * part(p.xy);
#endif
      }
    }
    v += dt * g;
  } else {
    v += dt * g;
    x += dt * v;
  }
  collide(x, v, flying);
  o = vec4(x, v);
}`,
  },

  // Keep apart, step 1: each particle writes its position and id + 1 into
  // its bin, bins 0.4 h across, at most about one particle each. Where
  // two share a bin one is lost from the table, but still sees the other.
  bin: {
    vs: `${COMMON}
uniform sampler2D P0;
uniform ivec2 NB;
uniform float cb;
uniform int block, np;
flat out vec4 pv;
void main() {
  int id = (gl_VertexID % ${SPREAD}) * block + gl_VertexID / ${SPREAD};
  if (id >= np) { gl_Position = vec4(2., 2., 2., 1.); gl_PointSize = 1.; return; }
  ivec2 t = ivec2(id % ${PW}, id / ${PW});
  vec4 p = texelFetch(P0, t, 0);
  pv = vec4(p.xy, float(id + 1), 0.);
  vec2 b = clamp(floor(p.xy / cb), vec2(0.), vec2(NB - 1));
  gl_Position = vec4((b + 0.5) / vec2(NB) * 2. - 1., 0., 1.);
  gl_PointSize = 1.;
}`,
    fs: `${COMMON}
flat in vec4 pv;
out vec4 o;
void main() { o = pv; }`,
  },

  // Step 2: push each particle half the overlap away from every particle
  // within 2r, as pushParticlesApart, all at once; then collide.
  separate: {
    fs: `${COMMON}${PARTICLE}${COLLIDE}
uniform sampler2D P0, binT;
uniform ivec2 NB;
uniform float cb, minDist;
out vec4 o;
void main() {
  vec4 p = texelFetch(P0, ivec2(gl_FragCoord.xy), 0);
  int id = pid();
  if (id >= np) { o = p; return; }
  ivec2 b = ivec2(floor(p.xy / cb));
  vec2 move = vec2(0.);
  for (int i = -2; i <= 2; i++)
    for (int j = -2; j <= 2; j++) {
      ivec2 c = b + ivec2(i, j);
      if (c.x < 0 || c.y < 0 || c.x >= NB.x || c.y >= NB.y) continue;
      vec4 q = texelFetch(binT, c, 0);
      if (q.z == 0. || int(q.z) - 1 == id) continue;
      vec2 d = q.xy - p.xy;
      float d2 = dot(d, d);
      if (d2 > minDist * minDist || d2 == 0.) continue;
      float dl = sqrt(d2);
      move -= d * (0.5 * (minDist - dl) / dl);
    }
  vec2 x = p.xy + move, v = p.zw;
  collide(x, v, false);
  o = vec4(x, v);
}`,
  },

  // Grid to particle (FLIP or APIC), then wall friction by the log law.
  g2p: {
    fs: `${COMMON}${CELL}${PARTICLE}${SOLIDS}
uniform sampler2D P0, P1, F, velX, vel0;
uniform float flipRatio, apic, friction, dt;
#ifdef MIXED
uniform sampler2D kindT;
float nu;
#else
uniform float nu;
#endif
layout(location = 0) out vec4 oP;
layout(location = 1) out vec4 oA;
layout(location = 2) out vec4 oF;
float faceValid(ivec2 c, ivec2 off) {
#ifdef SHAPES
  int k = off.x == 1 ? 0 : 1;
  if (!inTank(c) || !inTank(c - off)) return 0.;
  if (wAt(c)[k] == 0.) return texelFetch(velX, c, 0)[2 + k];
#endif
  float a = typeAt(c), b = typeAt(c - off);
  if (a == SOLID || b == SOLID) return 0.;
  return a == FLUID || b == FLUID ? 1. : 0.;
}
// Returns (new velocity, weight); grad gets the APIC gradient.
vec2 gather(int k, vec2 p, float pvel, inout vec2 grad) {
  float dx = k == 0 ? 0. : 0.5 * h, dy = k == 0 ? 0.5 * h : 0.;
  ivec2 off = k == 0 ? E1 : E2;
  float x = clamp(p.x, h, float(N.x - 1) * h), y = clamp(p.y, h, float(N.y - 1) * h);
  int x0 = min(int(floor((x - dx) / h)), N.x - 2);
  float tx = (x - dx - float(x0) * h) / h;
  int x1 = min(x0 + 1, N.x - 2);
  int y0 = min(int(floor((y - dy) / h)), N.y - 2);
  float ty = (y - dy - float(y0) * h) / h;
  int y1 = min(y0 + 1, N.y - 2);
  float sx = 1. - tx, sy = 1. - ty;
  ivec2 c0 = ivec2(x0, y0), c1 = ivec2(x1, y0), c2 = ivec2(x1, y1), c3 = ivec2(x0, y1);
  float v0 = faceValid(c0, off), v1 = faceValid(c1, off), v2 = faceValid(c2, off), v3 = faceValid(c3, off);
  float d0 = sx * sy, d1 = tx * sy, d2 = tx * ty, d3 = sx * ty;
  float f0 = texelFetch(velX, c0, 0)[k], f1 = texelFetch(velX, c1, 0)[k];
  float f2 = texelFetch(velX, c2, 0)[k], f3 = texelFetch(velX, c3, 0)[k];
  float w = v0 * d0 + v1 * d1 + v2 * d2 + v3 * d3;
  if (w <= 0.) return vec2(pvel, 0.);
  float pic = (v0 * d0 * f0 + v1 * d1 * f1 + v2 * d2 * f2 + v3 * d3 * f3) / w;
  if (apic > 0.) {
    if (v0 * v1 * v2 * v3 > 0.)
      grad = vec2(sy * (f1 - f0) + ty * (f2 - f3), sx * (f3 - f0) + tx * (f2 - f1)) / h;
    else grad = vec2(0.);
    return vec2(pic, w);
  }
  float g0 = texelFetch(vel0, c0, 0)[k], g1 = texelFetch(vel0, c1, 0)[k];
  float g2 = texelFetch(vel0, c2, 0)[k], g3 = texelFetch(vel0, c3, 0)[k];
  float corr = (v0 * d0 * (f0 - g0) + v1 * d1 * (f1 - g1) + v2 * d2 * (f2 - g2) + v3 * d3 * (f3 - g3)) / w;
  return vec2((1. - flipRatio) * pic + flipRatio * (pvel + corr), w);
}
vec2 rub(vec2 v, float dist, vec2 tg, float wallSpeed) {
  float y = min(max(dist, 0.1 * h), h);
  float ut = dot(v, tg) - wallSpeed;
  float u = abs(ut);
  if (u < 1e-6) return v;
  float us = sqrt(nu * u / y);
  for (int k = 0; k < 6; k++) {
    float plus = y * us / nu;
    if (plus < 11.) break;
    us = u / (log(plus) / 0.41 + 5.2);
  }
  float slow = min(us * us / h * dt, u);
  return v - sign(ut) * slow * tg;
}
void main() {
  ivec2 t = ivec2(gl_FragCoord.xy);
  vec4 p = texelFetch(P0, t, 0);
  vec4 a = texelFetch(P1, t, 0);
  if (pid() >= np) { oP = p; oA = a; oF = texelFetch(F, t, 0); return; }
  vec2 gu = a.xy, gv = a.zw;
  vec2 ru = gather(0, p.xy, p.z, gu);
  vec2 rv = gather(1, p.xy, p.w, gv);
  vec2 v = vec2(ru.x, rv.x);
  bool rubs = friction > 0.;
#ifdef MIXED
  nu = texelFetch(kindT, t, 0).w;
  rubs = rubs && nu * dt < ${THIN} * h * h;
#endif
  if (rubs) {
    float x = p.x, y = p.y;
    if (x - h < h) v = rub(v, x - h, vec2(0., 1.), 0.);
    if (float(N.x - 1) * h - x < h) v = rub(v, float(N.x - 1) * h - x, vec2(0., 1.), 0.);
    if (y - h < h) v = rub(v, y - h, vec2(1., 0.), 0.);
#ifdef SHAPES
    vec2 n;
    float d = solidAt(p.xy, n);
    if (d < h) {
      vec2 tg = vec2(-n.y, n.x);
      v = rub(v, d, tg, dot(solidSpeed(p.xy), tg));
    }
#endif
  }
  oP = vec4(p.xy, v);
  oA = vec4(gu, gv);
  oF = vec4(ru.y > 0. && rv.y > 0. ? 1. : 0.);
}`,
  },

  // Drift correction: move particles by the drift solve's face field.
  drift: {
    fs: `${COMMON}${CELL}${PARTICLE}${COLLIDE}
uniform sampler2D P0, qT;
uniform float dt;
out vec4 o;
float Q(ivec2 c) { return inGrid(c) ? texelFetch(qT, c, 0).r : 0.; }
#ifdef MIXED
uniform sampler2D heavyT;
#endif
float faceVal(ivec2 c, ivec2 off) {
#ifdef MIXED
  int k = off.x == 1 ? 0 : 1;
  return wAt(c)[k] > 0. ? texelFetch(heavyT, c, 0)[2 + k] * (Q(c - off) - Q(c)) : 0.;
#endif
#ifdef SHAPES
  return wAt(c)[off.x == 1 ? 0 : 1] > 0. ? Q(c - off) - Q(c) : 0.;
#endif
  return sAt(c) > 0. && sAt(c - off) > 0. ? Q(c - off) - Q(c) : 0.;
}
float sampleFace(int k, vec2 p) {
  float dx = k == 0 ? 0. : 0.5 * h, dy = k == 0 ? 0.5 * h : 0.;
  ivec2 off = k == 0 ? E1 : E2;
  float x = clamp(p.x, h, float(N.x - 1) * h), y = clamp(p.y, h, float(N.y - 1) * h);
  int x0 = min(int(floor((x - dx) / h)), N.x - 2);
  float tx = (x - dx - float(x0) * h) / h;
  int x1 = min(x0 + 1, N.x - 2);
  int y0 = min(int(floor((y - dy) / h)), N.y - 2);
  float ty = (y - dy - float(y0) * h) / h;
  int y1 = min(y0 + 1, N.y - 2);
  ivec2 c[4] = ivec2[4](ivec2(x0, y0), ivec2(x1, y0), ivec2(x1, y1), ivec2(x0, y1));
  float w[4] = float[4]((1. - tx) * (1. - ty), tx * (1. - ty), tx * ty, (1. - tx) * ty);
  float sum = 0., ws = 0.;
  for (int i = 0; i < 4; i++) {
    float k2 = typeAt(c[i]) != AIR || typeAt(c[i] - off) != AIR ? w[i] : 0.;
    sum += k2 * faceVal(c[i], off);
    ws += k2;
  }
  return ws > 0. ? sum / ws : 0.;
}
void main() {
  vec4 p = texelFetch(P0, ivec2(gl_FragCoord.xy), 0);
  if (pid() >= np) { o = p; return; }
  vec2 move = dt * vec2(sampleFace(0, p.xy), sampleFace(1, p.xy));
#ifdef SHAPES // flip.js DRIFT_REACH
  move *= min(1., ${DRIFT_REACH} * h / (length(move) + 1e-12));
#endif
  vec2 x = p.xy + move;
  vec2 v = p.zw;
  collide(x, v, false);
  o = vec4(x, v);
}`,
  },

  // Max over 4x4 blocks: of speed squared from P0 (first), then of .r.
  reduce: {
    fs: `${COMMON}
uniform sampler2D X;
uniform ivec2 size;
uniform float first;
out vec4 o;
void main() {
  ivec2 b = ivec2(gl_FragCoord.xy) * 4;
  float m = 0.;
  for (int i = 0; i < 4; i++)
    for (int j = 0; j < 4; j++) {
      ivec2 c = b + ivec2(i, j);
      if (c.x >= size.x || c.y >= size.y) continue;
      vec4 t = texelFetch(X, c, 0);
      m = max(m, first > 0. ? dot(t.zw, t.zw) : t.r);
    }
  o = vec4(m);
}`,
  },
};

// ------------------------------------------------------------ context
let practised = null;
let shared = null;

function context() {
  if (shared) return shared;
  if (typeof OffscreenCanvas === "undefined") return null;
  const gl = new OffscreenCanvas(1, 1).getContext("webgl2", {
    antialias: false,
    depth: false,
    stencil: false,
  });
  if (!gl) return null;
  for (const e of ["EXT_color_buffer_float", "EXT_float_blend"])
    if (!gl.getExtension(e)) return null;
  // With it asked for, programs are compiled beside each other.
  gl.getExtension("KHR_parallel_shader_compile");
  gl.bindVertexArray(gl.createVertexArray());
  shared = { gl, programs: {}, begun: {}, fbos: new Map(), nextId: 1 };
  return shared;
}

function compile(gl, type, src) {
  const s = gl.createShader(type);
  gl.shaderSource(s, src);
  gl.compileShader(s);
  return s;
}

const keyOf = (name, shapes, mixed) =>
  mixed ? `${name}*` : shapes ? `${name}+` : name;

/** Has a program compiled, without waiting for it: asking how it went would. */
function begin(ctx, name, shapes, mixed) {
  const key = keyOf(name, shapes, mixed);
  if (ctx.begun[key]) return ctx.begun[key];
  const define = `#define SHAPES\n${mixed ? "#define MIXED\n" : ""}`;
  const of = (code) =>
    shapes || mixed ? code.replace("#version 300 es\n", `$&${define}`) : code;
  const { gl } = ctx;
  const def = PROGRAMS[name];
  const p = gl.createProgram();
  gl.attachShader(p, compile(gl, gl.VERTEX_SHADER, of(def.vs || FULL_VS)));
  gl.attachShader(p, compile(gl, gl.FRAGMENT_SHADER, of(def.fs)));
  gl.linkProgram(p);
  return (ctx.begun[key] = p);
}

function program(ctx, name, shapes, mixed) {
  const key = keyOf(name, shapes, mixed);
  if (ctx.programs[key]) return ctx.programs[key];
  const { gl } = ctx;
  const p = begin(ctx, name, shapes, mixed);
  if (!gl.getProgramParameter(p, gl.LINK_STATUS)) {
    const logs = gl.getAttachedShaders(p).map((s) => gl.getShaderInfoLog(s));
    throw new Error([name, gl.getProgramInfoLog(p), ...logs].join("\n"));
  }
  const uniforms = {};
  const count = gl.getProgramParameter(p, gl.ACTIVE_UNIFORMS);
  for (let i = 0; i < count; i++) {
    const info = gl.getActiveUniform(p, i);
    uniforms[info.name] = {
      loc: gl.getUniformLocation(p, info.name),
      type: info.type,
    };
  }
  return (ctx.programs[key] = { p, uniforms: Object.entries(uniforms) });
}

/** Steps the fastest particle may be known by its speed of before. */
const MOST_READS = 10;

const PLAIN = { density: 1000, viscosity: 1e-6 };
/** Kinds of tank: whether something stands in it, and what is in it. */
const PRACTICE = [
  [false, [PLAIN]],
  [true, [PLAIN]],
  [true, [PLAIN, { ...PLAIN, viscosity: 0.01, apart: true }]],
];
/** Steps that are timed. */
const TIMED = 12;

async function practise(ctx) {
  const { gl } = ctx;
  const { COMPLETION_STATUS_KHR: DONE } =
    gl.getExtension("KHR_parallel_shader_compile") ?? {};
  const rest = (ms) => new Promise((then) => setTimeout(then, ms));
  const h = 0.01;
  const make = (width, height) =>
    new GpuFlip({ width, height, h, maxParticles: 3.3 * width * height * 1e4 });
  const options = {
    transfer: "apic",
    advect: "grid",
    viscosity: PLAIN.viscosity,
    gx: 0,
    gy: -9.81,
  };
  for (const [stands, liquids] of PRACTICE) {
    const mixed = liquids.length > 1;
    const all = Object.keys(PROGRAMS).map((n) => begin(ctx, n, stands, mixed));
    gl.flush();
    // Asked too early how one went, it waits for them all.
    while (DONE && all.some((p) => !gl.getProgramParameter(p, DONE)))
      await rest(30);
    const tank = make(0.3, 0.3);
    tank.fill(h, h, 0.2, 0.2);
    tank.setLiquids(liquids);
    const wall = new Float32Array([0.05, 0.1, 0.25, 0.1]);
    if (stands) tank.setShapes({ fills: [], walls: [wall] }, true);
    const thick = mixed ? { ...options, viscosity: 0.01 } : options;
    for (let k = 0; k < 4; k++) tank.step(1e-3, thick);
    tank.finish();
    tank.dispose();
    await rest(0);
  }
  const tank = make(1, 0.6);
  tank.fill(h, h, 1 - h, 0.3);
  for (let k = 0; k < 2; k++) tank.step(1e-3, options);
  tank.finish();
  const begun = performance.now();
  for (let k = 0; k < TIMED; k++) tank.step(1e-3, options);
  tank.finish();
  const each = (performance.now() - begun) / TIMED;
  tank.dispose();
  return each;
}

export class GpuFlip {
  static available() {
    try {
      return !!context();
    } catch (e) {
      return false;
    }
  }

  /**
   * Has all its programs compiled in the background, and takes a few steps with
   * each where nobody sees it, since the card has more to make at the first.
   * Comes to what a step of water costs here, in milliseconds.
   */
  static ready() {
    if (!GpuFlip.available()) return Promise.resolve(Infinity);
    return (practised ??= practise(context()));
  }

  constructor({ width, height, h, maxParticles, density = 1000 }) {
    const ctx = context();
    if (!ctx) throw new Error("WebGL2 with float render targets is needed");
    this.ctx = ctx;
    this.gl = ctx.gl;
    this.gpu = true;
    this.h = h;
    this.invH = 1 / h;
    this.fNumX = Math.round(width / h);
    this.fNumY = Math.round(height / h);
    this.width = this.fNumX * h;
    this.height = this.fNumY * h;
    this.density = density;
    this.fNumCells = this.fNumX * this.fNumY;
    this.r = 0.3 * h;
    this.seedDx = 2 * this.r;
    this.seedDy = Math.sqrt(3) * this.r;
    this.restDensity = (h * h) / (this.seedDx * this.seedDy);
    this.maxParticles = maxParticles;
    this.numParticles = 0;
    /** Which liquid each particle is of, and what new ones are. */
    this.kinds = new Uint8Array(maxParticles);
    this.kind = 0;
    this.mixed = false;
    this.obstacle = { active: false, x: 0, y: 0, r: 0, vx: 0, vy: 0 };
    this.solids = new Solids(this.fNumX, this.fNumY, h);
    this.time = 0;
    this.speedReads = []; // readbacks of the fastest particle in flight
    this.speedKnown = { v: 0, time: 0 };
    this.gMag = 9.81;
    this.stepCount = 0;
    this.hasField = false;
    this.dtPrev = { main: 0, drift: 0 };
    this.pending = []; // particles added since the last upload
    this.pendingStart = 0;
    this.sent = -1; // the version of the solids last uploaded
    this.mirror = {}; // read-back arrays and the step they belong to
    this.version = 0;

    const gl = this.gl;
    const nx = this.fNumX;
    const ny = this.fNumY;
    this.PH = Math.max(1, Math.ceil(maxParticles / PW));
    const tex = (this.tex = (w, hgt, fmt) => {
      const t = gl.createTexture();
      gl.bindTexture(gl.TEXTURE_2D, t);
      gl.texStorage2D(gl.TEXTURE_2D, 1, fmt, w, hgt);
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.NEAREST);
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.NEAREST);
      t._id = ctx.nextId++;
      t._w = w;
      t._h = hgt;
      this.textures.push(t);
      return t;
    });
    const pair = (this.pair = (w, hgt, fmt) => {
      const p = { a: tex(w, hgt, fmt), b: tex(w, hgt, fmt) };
      p.swap = () => ([p.a, p.b] = [p.b, p.a]);
      return p;
    });
    this.textures = [];
    const { RGBA32F, RG32F, R32F } = gl;
    this.P0 = pair(PW, this.PH, RGBA32F);
    this.P1 = pair(PW, this.PH, RGBA32F);
    this.F = pair(PW, this.PH, R32F);
    this.accU = tex(nx, ny, RG32F);
    this.accV = tex(nx, ny, RG32F);
    this.accC = tex(nx, ny, RG32F);
    this.vel0 = tex(nx, ny, RGBA32F);
    this.cell = tex(nx, ny, RGBA32F);
    this.cell0 = tex(nx, ny, RGBA32F); // before `mark`
    this.cell1 = tex(nx, ny, RGBA32F); // between the passes beside solids
    this.faceT = tex(nx, ny, RGBA32F);
    this.solidT = tex(nx, ny, RGBA32F);
    this.cutNow = false; // whether the solve running now meets the cut surface
    this.rhs = tex(nx, ny, RG32F);
    this.q = pair(nx, ny, R32F);
    this.qd = pair(nx, ny, R32F);
    this.velX = pair(nx, ny, RGBA32F);
    this.resT = tex(nx, ny, RG32F);
    this.cb = 0.4 * h;
    this.NB = [
      Math.ceil(this.width / this.cb),
      Math.ceil(this.height / this.cb),
    ];
    this.binT = tex(this.NB[0], this.NB[1], RGBA32F);
    // Multigrid levels: level 0 is the grid itself.
    this.levels = [
      { N: [nx, ny], type: this.cell, rhs: this.rhs, face: this.faceT },
    ];
    for (let w = nx, hh = ny; Math.max(w, hh) > 8; ) {
      w = Math.ceil(w / 2);
      hh = Math.ceil(hh / 2);
      this.levels.push({
        N: [w, hh],
        type: tex(w, hh, R32F),
        rhs: tex(w, hh, R32F),
        face: tex(w, hh, RG32F),
        q: pair(w, hh, R32F),
      });
    }
    this.cg = {
      r: pair(nx, ny, R32F),
      z: pair(nx, ny, R32F),
      d: pair(nx, ny, R32F),
      adT: tex(nx, ny, RG32F),
      sig: pair(1, 1, R32F),
      dAd: tex(1, 1, R32F),
    };
    this.gridChain = [];
    for (let w = nx, hh = ny; w > 1 || hh > 1; ) {
      w = Math.ceil(w / 16);
      hh = Math.ceil(hh / 16);
      this.gridChain.push(tex(w, hh, R32F));
    }
    this.chain = [];
    let w = PW;
    let hh = this.PH;
    do {
      w = Math.ceil(w / 4);
      hh = Math.ceil(hh / 4);
      this.chain.push(tex(w, hh, R32F));
    } while (w > 1 || hh > 1);
  }

  dispose() {
    const gl = this.gl;
    for (const r of this.speedReads) {
      gl.deleteSync(r.sync);
      gl.deleteBuffer(r.buf);
    }
    for (const b of [...(this.freeBuffers ?? []), ...(this.spare ?? [])])
      gl.deleteBuffer(b);
    this.speedReads = [];
    for (const t of this.textures) {
      for (const [key, fbo] of this.ctx.fbos)
        if (key.split(",").includes(String(t._id))) {
          gl.deleteFramebuffer(fbo);
          this.ctx.fbos.delete(key);
        }
      gl.deleteTexture(t);
    }
    this.textures = [];
  }

  // ---------------------------------------------------------- plumbing
  fbo(targets) {
    const key = targets.map((t) => t._id).join(",");
    let f = this.ctx.fbos.get(key);
    if (!f) {
      const gl = this.gl;
      f = gl.createFramebuffer();
      gl.bindFramebuffer(gl.FRAMEBUFFER, f);
      targets.forEach((t, i) =>
        gl.framebufferTexture2D(
          gl.FRAMEBUFFER,
          gl.COLOR_ATTACHMENT0 + i,
          gl.TEXTURE_2D,
          t,
          0
        )
      );
      gl.drawBuffers(targets.map((_, i) => gl.COLOR_ATTACHMENT0 + i));
      this.ctx.fbos.set(key, f);
    }
    return f;
  }

  run(name, uniforms, targets, opts = {}) {
    const gl = this.gl;
    const prog = program(this.ctx, name, this.solids.active, this.mixed);
    gl.useProgram(prog.p);
    const all = {
      N: [this.fNumX, this.fNumY],
      h: this.h,
      r: this.r,
      faceT: this.faceT,
      solidT: this.solidT,
      kindT: this.kindT,
      mixT: this.mixT,
      heavyT: this.heavyT,
      np: this.numParticles,
      drop: this.drop ?? DROP,
      rest: this.restDensity,
      cut: this.cutNow ? 1 : 0,
      ...uniforms,
    };
    let unit = 0;
    for (const [name2, u] of prog.uniforms) {
      const val = all[name2];
      if (val === undefined) throw new Error(`${name}: no ${name2}`);
      if (u.type === gl.SAMPLER_2D) {
        gl.activeTexture(gl.TEXTURE0 + unit);
        gl.bindTexture(gl.TEXTURE_2D, val);
        if (u.is !== unit) gl.uniform1i(u.loc, (u.is = unit));
        unit++;
        continue;
      }
      // A program keeps what it was told.
      const { is } = u;
      if (
        typeof val === "number"
          ? is === val
          : is && is.every((x, i) => x === val[i])
      )
        continue;
      u.is = typeof val === "number" ? val : [...val];
      switch (u.type) {
        case gl.FLOAT:
          gl.uniform1f(u.loc, val);
          break;
        case gl.INT:
          gl.uniform1i(u.loc, val);
          break;
        case gl.FLOAT_VEC2:
          gl.uniform2fv(u.loc, val);
          break;
        case gl.FLOAT_VEC4:
          gl.uniform4fv(u.loc, val);
          break;
        case gl.INT_VEC2:
          gl.uniform2iv(u.loc, val);
          break;
        default:
          throw new Error("uniform type " + u.type);
      }
    }
    gl.bindFramebuffer(gl.FRAMEBUFFER, this.fbo(targets));
    const t = targets[0];
    gl.viewport(0, 0, t._w, opts.rows ?? t._h);
    if (opts.points != null) {
      gl.clearColor(0, 0, 0, 0);
      gl.clear(gl.COLOR_BUFFER_BIT);
      if (opts.blend !== false) {
        gl.enable(gl.BLEND);
        gl.blendFunc(gl.ONE, gl.ONE);
      }
      if (opts.points > 0) gl.drawArrays(gl.POINTS, 0, opts.points);
      gl.disable(gl.BLEND);
    } else gl.drawArrays(gl.TRIANGLES, 0, 3);
  }

  block() {
    return Math.ceil(this.numParticles / SPREAD);
  }

  rows() {
    return Math.max(1, Math.ceil(this.numParticles / PW));
  }

  read(t, rows) {
    const gl = this.gl;
    const out = new Float32Array(t._w * rows * 4);
    gl.bindFramebuffer(gl.FRAMEBUFFER, this.fbo([t]));
    gl.readBuffer(gl.COLOR_ATTACHMENT0);
    gl.readPixels(0, 0, t._w, rows, gl.RGBA, gl.FLOAT, out);
    return out;
  }

  // ---------------------------------------------------------- particles
  addParticle(x, y, vx = 0, vy = 0) {
    if (this.numParticles >= this.maxParticles) return false;
    if (!this.pending.length) this.pendingStart = this.numParticles;
    this.pending.push(x, y, vx, vy);
    this.kinds[this.numParticles++] = this.kind;
    this.version++;
    return true;
  }

  flush() {
    if (!this.pending.length) return;
    const gl = this.gl;
    const data = new Float32Array(this.pending);
    let i = this.pendingStart;
    const end = i + data.length / 4;
    gl.bindTexture(gl.TEXTURE_2D, this.P0.a);
    while (i < end) {
      const row = Math.floor(i / PW);
      const x0 = i - row * PW;
      const n = Math.min(PW - x0, end - i);
      const from = (i - this.pendingStart) * 4;
      gl.texSubImage2D(
        gl.TEXTURE_2D,
        0,
        x0,
        row,
        n,
        1,
        gl.RGBA,
        gl.FLOAT,
        data.subarray(from, from + 4 * n)
      );
      i += n;
    }
    this.pending = [];
    this.sendKinds(this.pendingStart, end);
  }

  /**
   * The liquids there are: what each weighs, kg/m^3, how thick it is, m^2/s,
   * and whether it keeps `apart` from the others or mixes with them.
   */
  setLiquids(liquids) {
    this.liquids = liquids;
    const mixed = liquids.length > 1;
    if (mixed && !this.kindT) {
      const { gl, fNumX: nx, fNumY: ny } = this;
      const { RGBA32F, RG32F } = gl;
      this.kindT = this.tex(PW, this.PH, RGBA32F);
      this.mixT = this.tex(nx, ny, RGBA32F);
      this.heavyT = this.tex(nx, ny, RGBA32F);
      this.accV = this.tex(nx, ny, RGBA32F);
      this.accC = this.tex(nx, ny, RGBA32F);
      for (const lv of this.levels) {
        lv.open = lv.face;
        lv.heavy =
          lv === this.levels[0] ? this.heavyT : this.tex(...lv.N, RG32F);
      }
    }
    if (mixed !== this.mixed) {
      this.mixed = mixed;
      this.solids.always = mixed;
      this.sent = -1;
      for (const lv of this.levels) lv.face = mixed ? lv.heavy : lv.open;
      // The pressure is in other units now.
      this.dtPrev = { main: 0, drift: 0 };
    }
    this.sendKinds();
  }

  /** What the particles from one to another are, in whole rows of them. */
  sendKinds(from = 0, to = this.numParticles) {
    if (!this.mixed || !(to > from)) return;
    this.thickestNow = undefined;
    const { gl, kinds, liquids } = this;
    const first = Math.floor(from / PW);
    const rows = Math.ceil(to / PW) - first;
    const each = liquids.map(({ density, viscosity, apart }) => {
      const heavy = density / UNIT;
      const thick = Math.max(viscosity, 1e-7);
      // By sort they part: all that mix with water are of one.
      return [heavy, Math.log(thick * heavy), apart ? heavy : 1, thick];
    });
    const data = new Float32Array(4 * PW * rows);
    for (let i = 0; i < PW * rows; i++)
      data.set(each[kinds[first * PW + i]] ?? each[0], 4 * i);
    gl.bindTexture(gl.TEXTURE_2D, this.kindT);
    gl.texSubImage2D(
      gl.TEXTURE_2D,
      0,
      0,
      first,
      PW,
      rows,
      gl.RGBA,
      gl.FLOAT,
      data
    );
  }

  // The CPU's arrays, read back once per step at most.
  /**
   * Asks for the particles and cells as they are now, without waiting: the
   * next steps can be sent off while the card is still at these.
   */
  capture() {
    this.flush();
    const { gl } = this;
    const ask = (t, rows) => {
      const buffer = (this.spare ??= []).pop() ?? gl.createBuffer();
      gl.bindBuffer(gl.PIXEL_PACK_BUFFER, buffer);
      gl.bufferData(gl.PIXEL_PACK_BUFFER, 16 * t._w * rows, gl.STREAM_READ);
      gl.bindFramebuffer(gl.FRAMEBUFFER, this.fbo([t]));
      gl.readBuffer(gl.COLOR_ATTACHMENT0);
      gl.readPixels(0, 0, t._w, rows, gl.RGBA, gl.FLOAT, 0);
      gl.bindBuffer(gl.PIXEL_PACK_BUFFER, null);
      return { buffer, long: 4 * t._w * rows };
    };
    const particles = ask(this.P0.a, this.rows());
    const cells = ask(this.cell, this.fNumY);
    const sync = gl.fenceSync(gl.SYNC_GPU_COMMANDS_COMPLETE, 0);
    gl.flush();
    return {
      particles,
      cells,
      sync,
      count: this.numParticles,
      time: this.time,
    };
  }
  /** Whether they have come. */
  arrived({ sync }) {
    const { gl } = this;
    const state = gl.clientWaitSync(sync, 0, 0);
    return state === gl.ALREADY_SIGNALED || state === gl.CONDITION_SATISFIED;
  }
  /** Not wanted any more. */
  forgo({ particles, cells, sync }) {
    this.gl.deleteSync(sync);
    this.spare.push(particles.buffer, cells.buffer);
  }
  /** What was asked for, as Spray wants it; waits for it if it must. */
  collect({ particles, cells, sync, count, time }) {
    const { gl, fNumX, fNumY, h, seedDx, seedDy } = this;
    const get = ({ buffer, long }) => {
      if (!(this.raw?.length >= long)) this.raw = new Float32Array(long);
      gl.bindBuffer(gl.PIXEL_PACK_BUFFER, buffer);
      gl.getBufferSubData(gl.PIXEL_PACK_BUFFER, 0, this.raw, 0, long);
      gl.bindBuffer(gl.PIXEL_PACK_BUFFER, null);
      this.spare.push(buffer);
      return this.raw;
    };
    gl.deleteSync(sync);
    let raw = get(particles);
    const pos = new Float32Array(2 * count);
    if (!(this.lastVel?.length >= 2 * count))
      this.lastVel = new Float32Array(2 * this.maxParticles);
    const vel = this.lastVel;
    for (let i = 0; i < count; i++) {
      pos[2 * i] = raw[4 * i];
      pos[2 * i + 1] = raw[4 * i + 1];
      vel[2 * i] = raw[4 * i + 2];
      vel[2 * i + 1] = raw[4 * i + 3];
    }
    raw = get(cells);
    const cellType = (this.lastCells ??= new Int32Array(this.fNumCells));
    for (let i = 0; i < fNumX; i++)
      for (let j = 0; j < fNumY; j++)
        cellType[i * fNumY + j] = raw[4 * (j * fNumX + i)];
    const size = { fNumX, fNumY, h, seedDx, seedDy };
    return { ...size, pos, vel, cellType, numParticles: count, time };
  }

  sync(key) {
    const m = this.mirror;
    if (m[key + "V"] === this.version) return;
    this.flush();
    if (key === "particles") {
      const n = this.numParticles;
      const raw = this.read(this.P0.a, this.rows());
      const pos =
        m.pos && m.pos.length >= 2 * n
          ? m.pos
          : new Float32Array(2 * this.maxParticles);
      const vel =
        m.vel && m.vel.length >= 2 * n
          ? m.vel
          : new Float32Array(2 * this.maxParticles);
      for (let i = 0; i < n; i++) {
        pos[2 * i] = raw[4 * i];
        pos[2 * i + 1] = raw[4 * i + 1];
        vel[2 * i] = raw[4 * i + 2];
        vel[2 * i + 1] = raw[4 * i + 3];
      }
      m.pos = pos;
      m.vel = vel;
    } else if (key === "cells") {
      const nx = this.fNumX;
      const ny = this.fNumY;
      const cell = this.read(this.cell, ny);
      m.cellType = m.cellType || new Int32Array(this.fNumCells);
      for (let i = 0; i < nx; i++)
        for (let j = 0; j < ny; j++)
          m.cellType[i * ny + j] = cell[4 * (j * nx + i)];
    } else if (key === "grid") {
      const nx = this.fNumX;
      const ny = this.fNumY;
      const q = this.read(this.q.a, ny);
      m.p = m.p || new Float32Array(this.fNumCells);
      const cp = (this.density * this.h) / (this.dtPrev.main || 1 / 60);
      for (let i = 0; i < nx; i++)
        for (let j = 0; j < ny; j++) m.p[i * ny + j] = cp * q[4 * (j * nx + i)];
    } else if (key === "density") {
      // From the particles as they are now, as updateParticleDensity.
      this.scatter();
      const nx = this.fNumX;
      const ny = this.fNumY;
      const d = this.read(this.accC, ny);
      m.density = m.density || new Float32Array(this.fNumCells);
      for (let i = 0; i < nx; i++)
        for (let j = 0; j < ny; j++)
          m.density[i * ny + j] = d[(j * nx + i) * 4];
      this.foldDensity(m.density);
    }
    m[key + "V"] = this.version;
  }

  get pos() {
    this.sync("particles");
    return this.mirror.pos;
  }
  get vel() {
    this.sync("particles");
    return this.mirror.vel;
  }
  get particleDensity() {
    this.sync("density");
    return this.mirror.density;
  }
  get cellType() {
    this.sync("cells");
    return this.mirror.cellType;
  }
  get p() {
    this.sync("grid");
    return this.mirror.p;
  }

  updateParticleDensity() {
    this.sync("density");
  }

  /** Seed the hexagonal lattice over a region, as FlipFluid.fill. */
  fill(x0, y0, x1, y1, inside = () => true) {
    const { seedDx, seedDy, r } = this;
    let row = 0;
    for (let y = y0 + r; y <= y1 - r + 1e-9; y += seedDy, row++)
      for (let x = x0 + r + (row % 2) * r; x <= x1 - r + 1e-9; x += seedDx)
        if (inside(x, y)) this.addParticle(x, y);
  }

  // ---------------------------------------------------------- solids
  setShapes(shapes, atOnce = false, over = undefined) {
    this.solids.aim(shapes, atOnce, over);
    if (!atOnce) return;
    this.updateSolids(1);
    const { pending, solids, r } = this;
    if (!solids.active) return;
    // A scene's water is still on its way to the graphics card.
    const off = [0, 0];
    const kept = [];
    for (let k = 0; k < pending.length; k += 4)
      if (solids.at(pending[k], pending[k + 1], off) >= r)
        kept.push(...pending.slice(k, k + 4));
    this.numParticles = this.pendingStart + kept.length / 4;
    this.pending = kept;
  }

  updateSolids(dt) {
    const { solids, fNumX: nx, fNumY: ny, gl } = this;
    solids.update(dt, this.obstacle);
    if (solids.version === this.sent || !solids.active) return;
    this.sent = solids.version;
    this.upload ??= new Float32Array(4 * nx * ny);
    const { upload } = this;
    const send = (tex, ...parts) => {
      for (let i = 0; i < nx; i++)
        for (let j = 0; j < ny; j++)
          for (let k = 0; k < 4; k++)
            upload[4 * (j * nx + i) + k] = parts[k][i * ny + j];
      gl.bindTexture(gl.TEXTURE_2D, tex);
      gl.texSubImage2D(
        gl.TEXTURE_2D,
        0,
        0,
        0,
        nx,
        ny,
        gl.RGBA,
        gl.FLOAT,
        upload
      );
    };
    send(this.faceT, solids.wu, solids.wv, solids.su, solids.sv);
    send(this.solidT, solids.d, solids.vx, solids.vy, solids.open);
    if (!this.mixed) this.coarsen();
  }

  /** The faces of the coarser grids. */
  coarsen() {
    for (let l = 1; l < this.levels.length; l++) {
      const lv = this.levels[l];
      const fine = this.levels[l - 1];
      this.run("coarseFace", { N: lv.N, NF: fine.N, fineF: fine.face }, [
        lv.face,
      ]);
    }
  }

  // ---------------------------------------------------------- the step
  scatter(apic = 0) {
    this.run(
      "p2g",
      { P0: this.P0.a, P1: this.P1.a, apic, block: this.block() },
      [this.accU, this.accV, this.accC],
      { points: this.block() * SPREAD }
    );
  }

  /** Red-black sweeps on one multigrid level; `scale` multiplies q first. */
  smooth(lv, pair, chan, iters, scale = 1, order = 0, omega = 1) {
    for (let k = 0; k < iters; k++) {
      this.run(
        "sor",
        {
          N: lv.N,
          faceT: lv.face,
          qT: pair.a,
          cellT: lv.type,
          rhsT: lv.rhs,
          parity: order,
          chan,
          omega,
          qScale: k === 0 ? scale : 1,
        },
        [pair.b]
      );
      pair.swap();
    }
  }

  /**
   * z = M r: one multigrid V-cycle from zero, the preconditioner. Red-black
   * sweeps down, black-red up, so M is symmetric as conjugate gradient
   * needs. A coarse cell is liquid if any of its four is.
   */
  vcycle(z, rTex, smoothing) {
    const L = this.levels;
    const lv0 = { ...L[0], rhs: rTex };
    const lvs = [lv0, ...L.slice(1)];
    // Each level starts from zero: its first half-sweep reads q times 0,
    // which saves a clear a level.
    const qs = [z];
    for (let l = 0; l < lvs.length - 1; l++) {
      const lv = lvs[l];
      this.smooth(lv, qs[l], 0, smoothing, 0, 0);
      const next = lvs[l + 1];
      this.run(
        "restrict",
        {
          N: next.N,
          NF: lv.N,
          fineF: lv.face,
          fineT: lv.type,
          qF: qs[l].a,
          rhsF: lv.rhs,
          coarseT: next.type,
          chan: 0,
        },
        [next.rhs]
      );
      qs.push(next.q);
    }
    // The coarsest grid is at most 8 cells across.
    const last = lvs.length - 1;
    this.smooth(lvs[last], qs[last], 0, 2, 0, 0);
    this.smooth(lvs[last], qs[last], 0, 2, 1, 1);
    for (let l = last - 1; l >= 0; l--) {
      const lv = lvs[l];
      // Black-red on the way up.
      this.run(
        "prolongSor",
        {
          N: lv.N,
          faceT: lv.face,
          qT: qs[l].a,
          qC: qs[l + 1].a,
          cellT: lv.type,
          rhsT: lv.rhs,
          parity: 1,
        },
        [qs[l].b]
      );
      qs[l].swap();
      this.smooth(lv, qs[l], 0, smoothing - 1, 1, 1);
    }
  }

  /** Sum a grid field into a 1x1 texture (mode as the `sum` shader). */
  sum(X, Y, mode, target) {
    let size = [this.fNumX, this.fNumY];
    let src = X;
    this.gridChain.forEach((t, k) => {
      const out = k === this.gridChain.length - 1 ? target : t;
      this.run(
        "sum",
        { X: src, Y: k === 0 ? Y : src, size, mode: k === 0 ? mode : 2 },
        [out]
      );
      src = out;
      size = [t._w, t._h];
    });
  }

  /**
   * Solve A q = b (b in channel `chan` of rhs) from the last step's q
   * times `scale`, by `iters` iterations of conjugate gradient
   * preconditioned with a multigrid V-cycle (McAdams, Sifakis & Teran
   * 2010). Red-black sweeps alone moved pressure a cell a sweep: 50 of
   * them let the 5 mm paddle's water lose 16% of its volume in half a
   * second. V-cycles alone cut the residual only 25% a cycle, since the
   * coarse grids see the free surface coarsely.
   */
  solve(q, chan, iters, scale, { smoothing = 1, rhs = this.rhs } = {}) {
    const { r, z, d, adT, sig, dAd } = this.cg;
    this.run(
      "pcgInit",
      {
        qT: q.a,
        rhsT: rhs,
        cellT: this.cell,
        faceT: this.levels[0].face,
        chan,
        qScale: scale,
      },
      [q.b, r.b]
    );
    q.swap();
    r.swap();
    this.vcycle(z, r.a, smoothing);
    this.sum(z.a, r.a, 0, sig.a);
    this.run(
      "pcgDir",
      { zT: z.a, dT: d.a, newT: sig.a, oldT: sig.a, first: 1 },
      [d.b]
    );
    d.swap();
    for (let k = 0; k < iters; k++) {
      this.run(
        "matvec",
        { dT: d.a, cellT: this.cell, faceT: this.levels[0].face },
        [adT]
      );
      this.sum(adT, adT, 1, dAd);
      this.run(
        "pcgUpdate",
        { qT: q.a, rT: r.a, dT: d.a, adT, sigT: sig.a, dAdT: dAd },
        [q.b, r.b]
      );
      q.swap();
      r.swap();
      if (k === iters - 1) break;
      this.vcycle(z, r.a, smoothing);
      this.sum(z.a, r.a, 0, sig.b);
      this.run(
        "pcgDir",
        { zT: z.a, dT: d.a, newT: sig.b, oldT: sig.a, first: 0 },
        [d.b]
      );
      d.swap();
      sig.swap();
    }
  }

  /**
   * flip.js `stir`: the stress of a thick liquid, by conjugate gradients over
   * the diagonal, and the pressure once more. `k` is how far a step's rubbing
   * spreads, in cells squared, which is what the rounds it needs go by.
   */
  stir(k, dt, o) {
    const { W, x, r, d, ad, sig, dAd, begun, rhs, q } = (this.stirring ??=
      this.stirrer());
    const { velX, cell: cellT } = this;
    this.run("stirOff", { X: velX.a }, [x.a]);
    const spread = this.mixed ? dt / (this.h * this.h) : k;
    this.run("stirAll", { X: x.a, cellT, k: spread }, [W]);
    this.run("stirRest", { X: x.a, W }, [r.a]);
    this.sum(r.a, r.a, 3, sig.a);
    this.sum(r.a, r.a, 3, begun);
    const turn = (first) => {
      this.run(
        "stirTurn",
        {
          W,
          rT: r.a,
          dT: d.a,
          newT: first ? sig.a : sig.b,
          oldT: sig.a,
          first: first ? 1 : 0,
        },
        [d.b]
      );
      d.swap();
      if (!first) sig.swap();
    };
    turn(true);
    const rounds =
      o.stirRounds ?? Math.min(Math.ceil(3 + 10 * Math.sqrt(k)), MOST_ROUNDS);
    for (let n = 0; n < rounds; n++) {
      this.run("stirDoes", { W, dT: d.a }, [ad]);
      this.sum(ad, ad, 3, dAd);
      this.run(
        "stirGo",
        {
          W,
          X: x.a,
          rT: r.a,
          dT: d.a,
          adT: ad,
          sigT: sig.a,
          dAdT: dAd,
          begunT: begun,
        },
        [x.b, r.b]
      );
      x.swap();
      r.swap();
      if (n === rounds - 1) break;
      this.sum(r.a, r.a, 3, sig.b);
      turn(false);
    }
    this.run(
      "rhs",
      { cellT, vel0: x.a, band: 0, driftScale: 0, driftSurface: 0 },
      [rhs]
    );
    const last = this.dtPrev.after;
    this.solve(
      q,
      0,
      o.afterCgIters ?? 3,
      last ? Math.min(WARMEST, dt / last) : 0,
      {
        rhs,
      }
    );
    this.dtPrev.after = dt;
    this.run("project", { vel0: x.a, qT: q.a, cellT }, [velX.b]);
    velX.swap();
  }

  stirrer() {
    const { gl, fNumX: nx, fNumY: ny } = this;
    const { RGBA32F, RG32F, R32F } = gl;
    return {
      W: this.tex(nx, ny, RGBA32F),
      x: this.pair(nx, ny, RGBA32F),
      r: this.pair(nx, ny, RGBA32F),
      d: this.pair(nx, ny, RG32F),
      ad: this.tex(nx, ny, RGBA32F),
      sig: this.pair(1, 1, R32F),
      dAd: this.tex(1, 1, R32F),
      begun: this.tex(1, 1, R32F),
      rhs: this.tex(nx, ny, RG32F),
      q: this.pair(nx, ny, R32F),
    };
  }

  /** The viscosity of the thickest liquid about, found when they change. */
  thickest() {
    if (this.thickestNow !== undefined) return this.thickestNow;
    const there = new Uint8Array(this.liquids.length);
    for (let i = 0; i < this.numParticles; i++) there[this.kinds[i]] = 1;
    return (this.thickestNow = Math.max(
      1e-7,
      ...this.liquids.map(({ viscosity }, k) => (there[k] ? viscosity : 0))
    ));
  }

  clear(t) {
    const gl = this.gl;
    gl.bindFramebuffer(gl.FRAMEBUFFER, this.fbo([t]));
    gl.clearColor(0, 0, 0, 0);
    gl.clear(gl.COLOR_BUFFER_BIT);
  }

  /** Largest |b - A q| over the largest |b|, for the main or drift solve. */
  residual(drift = false) {
    const pair = drift ? this.qd : this.q;
    this.cutNow = !drift && this.lastCut;
    this.run(
      "residual",
      {
        qT: pair.a,
        rhsT: this.rhs,
        cellT: this.cell,
        faceT: this.levels[0].face,
        chan: drift ? 1 : 0,
      },
      [this.resT]
    );
    this.cutNow = false;
    const d = this.read(this.resT, this.fNumY);
    let r = 0;
    let b = 0;
    for (let i = 0; i < d.length; i += 4) {
      r = Math.max(r, d[i]);
      b = Math.max(b, d[i + 1]);
    }
    return b > 0 ? r / b : 0;
  }

  step(dt, o) {
    this.flush();
    this.version++;
    this.updateSolids(dt);
    const apic = o.transfer === "apic" ? 1 : 0;
    const gridAdvect = o.advect === "grid";
    // The coarser grids cannot see a curve's thin wall, so with one the solve
    // comes on slowly, and gets two sweeps a grid for one. Round shapes that are
    // filled then need no more than 5 for a hundredth of the error.
    const graph = this.solids.hasShape;
    const filled = graph && !(this.solids.shapes?.walls.length > 0);
    const cgIters = o.cgIters ?? (filled ? 5 : 6);
    const every = o.driftEvery ?? 4;
    this.stepCount++;
    const drift = o.compensateDrift !== false && this.stepCount % every === 0;
    const driftK = Math.min((o.driftK ?? 0.1) * every, 1);
    const rows = this.rows();
    const np = this.numParticles;

    // Move, add gravity, collide.
    this.run(
      "advect",
      {
        P0: this.P0.a,
        F: this.F.a,
        velX: this.velX.a,
        dt,
        gridAdvect: gridAdvect ? 1 : 0,
        hasField: this.hasField ? 1 : 0,
        g: [o.gx ?? 0, o.gy ?? -9.81],
      },
      [this.P0.b],
      { rows }
    );
    this.P0.swap();
    // The fastest particle, for the next step's length (as the CPU's
    // integrateParticles measures it: after gravity, before the grid).
    this.measureSpeed();
    this.gMag = Math.hypot(o.gx ?? 0, o.gy ?? -9.81);
    this.queueSpeedRead(this.time + dt);
    if (o.separate !== false)
      for (let k = 0; k < (o.particleIters ?? 1); k++) {
        const common = { NB: this.NB, cb: this.cb };
        this.run(
          "bin",
          { P0: this.P0.a, block: this.block(), ...common },
          [this.binT],
          {
            points: this.block() * SPREAD,
            blend: false,
          }
        );
        this.run(
          "separate",
          {
            P0: this.P0.a,
            binT: this.binT,
            minDist: 2 * this.r * (o.separation ?? 1),
            ...common,
          },
          [this.P0.b],
          { rows }
        );
        this.P0.swap();
      }

    // Particles to grid, cell types, right-hand sides.
    this.scatter(apic);
    this.run("prep", { accU: this.accU, accV: this.accV, accC: this.accC }, [
      this.vel0,
      this.cell0,
    ]);
    const cutSurface = o.cutSurface !== false;
    if (this.solids.active) {
      const { cell0, cell1 } = this;
      if (cutSurface) this.run("mark", { cellT: cell0 }, [cell1]);
      else this.run("sliver", { cellT: cell0 }, [cell1]);
      this.run("sliver", { cellT: cell1 }, [cell0]);
      this.run("sliver", { cellT: cell0 }, [cell1]);
      this.cutNow = cutSurface;
      if (this.mixed) {
        this.run("blend", { accV: this.accV, accC: this.accC }, [this.mixT]);
        this.run("weigh", { cellT: cell1 }, [this.heavyT]);
        this.coarsen();
      }
      this.run("diagonal", { cellT: cell1, faceT: this.levels[0].face }, [
        this.cell,
      ]);
      this.cutNow = false;
    } else if (cutSurface) this.run("mark", { cellT: this.cell0 }, [this.cell]);
    else {
      [this.cell, this.cell0] = [this.cell0, this.cell];
      this.levels[0].type = this.cell;
    }
    for (let l = 1; l < this.levels.length; l++) {
      const lv = this.levels[l];
      const fine = this.levels[l - 1];
      this.run("coarseType", { N: lv.N, NF: fine.N, fineT: fine.type }, [
        lv.type,
      ]);
    }
    this.run(
      "rhs",
      {
        cellT: this.cell,
        vel0: this.vel0,
        band: (o.driftBand ?? 0) * this.restDensity,
        driftScale: drift ? (driftK * this.h) / (dt * this.restDensity) : 0,
        driftSurface: o.driftSurface === false ? 0 : 1,
      },
      [this.rhs]
    );

    // Pressure, from last step's rescaled to this step's length.
    const warm = o.warmStart !== false;
    const scaleMain =
      warm && this.dtPrev.main > 0
        ? Math.min(WARMEST, dt / this.dtPrev.main)
        : 0;
    this.cutNow = this.lastCut = cutSurface;
    const smoothing = o.smoothing ?? (graph ? 2 : 1);
    this.solve(this.q, 0, cgIters, scaleMain, { smoothing });
    this.dtPrev.main = dt;
    this.lastPcgIters = cgIters;
    this.run("project", { vel0: this.vel0, qT: this.q.a, cellT: this.cell }, [
      this.velX.b,
    ]);
    this.velX.swap();
    const nu = this.mixed ? this.thickest() : (o.viscosity ?? 1e-6);
    const k = (nu * dt) / (this.h * this.h);
    if (k > THIN) this.stir(k, dt, o);
    this.cutNow = false;
    if (gridAdvect)
      for (let k = 0; k < 2; k++) {
        this.run("extrapolate", { X: this.velX.a }, [this.velX.b]);
        this.velX.swap();
      }
    if (this.solids.active) {
      this.run("slide", { X: this.velX.a }, [this.velX.b]);
      this.velX.swap();
    }
    this.hasField = true;

    // Grid to particles, wall friction.
    this.run(
      "g2p",
      {
        P0: this.P0.a,
        P1: this.P1.a,
        F: this.F.a,
        velX: this.velX.a,
        vel0: this.vel0,
        cellT: this.cell,
        flipRatio: o.flipRatio ?? 0.9,
        apic,
        friction: o.wallFriction === false || (k > THIN && !this.mixed) ? 0 : 1,
        nu,
        dt,
      },
      [this.P0.b, this.P1.b, this.F.b],
      { rows }
    );
    this.P0.swap();
    this.P1.swap();
    this.F.swap();

    // Drift correction, by position only.
    if (drift) {
      const scaleDrift =
        warm && this.dtPrev.drift > 0
          ? Math.min(WARMEST, this.dtPrev.drift / dt)
          : 0;
      this.solve(this.qd, 1, o.driftCgIters ?? 2, scaleDrift);
      this.dtPrev.drift = dt;
      this.run(
        "drift",
        { P0: this.P0.a, qT: this.qd.a, cellT: this.cell, dt },
        [this.P0.b],
        { rows }
      );
      this.P0.swap();
    }
    this.time += dt;
  }

  /**
   * The fastest particle, for the next step's length. Reading it at once
   * made the CPU wait for the GPU every step, so neither ran while the
   * other did: 6.8 ms a 5 mm paddle step against 4.6 without the wait.
   * It is read into a buffer instead and collected a step or two later,
   * plus what gravity can have added since, which the CFL rule needs.
   */
  queueSpeedRead(time) {
    const gl = this.gl;
    const buf =
      (this.freeBuffers || (this.freeBuffers = [])).pop() || gl.createBuffer();
    gl.bindBuffer(gl.PIXEL_PACK_BUFFER, buf);
    gl.bufferData(gl.PIXEL_PACK_BUFFER, 16, gl.STREAM_READ);
    gl.bindFramebuffer(
      gl.FRAMEBUFFER,
      this.fbo([this.chain[this.chain.length - 1]])
    );
    gl.readBuffer(gl.COLOR_ATTACHMENT0);
    gl.readPixels(0, 0, 1, 1, gl.RGBA, gl.FLOAT, 0);
    gl.bindBuffer(gl.PIXEL_PACK_BUFFER, null);
    const sync = gl.fenceSync(gl.SYNC_GPU_COMMANDS_COMPLETE, 0);
    gl.flush();
    this.speedReads.push({ buf, sync, time });
  }

  collectSpeed(force) {
    const gl = this.gl;
    const px = new Float32Array(4);
    while (this.speedReads.length) {
      const r = this.speedReads[0];
      const state = gl.clientWaitSync(r.sync, 0, 0);
      const ready =
        state === gl.ALREADY_SIGNALED || state === gl.CONDITION_SATISFIED;
      // Within one solve none ever is: the browser tells between them. Waited
      // for at every step past the third, it cost as much as the step.
      if (!ready && !(force || this.speedReads.length > MOST_READS)) break;
      gl.bindBuffer(gl.PIXEL_PACK_BUFFER, r.buf);
      gl.getBufferSubData(gl.PIXEL_PACK_BUFFER, 0, px);
      gl.bindBuffer(gl.PIXEL_PACK_BUFFER, null);
      gl.deleteSync(r.sync);
      this.freeBuffers.push(r.buf);
      this.speedReads.shift();
      this.speedKnown = { v: Math.sqrt(px[0]), time: r.time };
    }
  }

  /** Wait for every queued pass: read one texel of the particles. */
  finish() {
    const gl = this.gl;
    gl.bindFramebuffer(gl.FRAMEBUFFER, this.fbo([this.P0.a]));
    gl.readBuffer(gl.COLOR_ATTACHMENT0);
    gl.readPixels(0, 0, 1, 1, gl.RGBA, gl.FLOAT, new Float32Array(4));
  }

  get maxSpeed() {
    if (this.numParticles === 0) return 0;
    this.collectSpeed(false);
    const k = this.speedKnown;
    return k.v + this.gMag * Math.max(this.time - k.time, 0);
  }

  measureSpeed() {
    let src = this.P0.a;
    let size = [PW, this.rows()];
    this.chain.forEach((t, k) => {
      this.run("reduce", { X: src, size, first: k === 0 ? 1 : 0 }, [t]);
      src = t;
      size = [t._w, t._h];
    });
  }
}

for (const name of [
  "nextDt",
  "advance",
  "volume",
  "front",
  "surfaceAt",
  "foldDensity",
])
  GpuFlip.prototype[name] = FlipFluid.prototype[name];
