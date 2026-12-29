/**
 * The D2Q9 lattice on the GPU: one fragment pass per step, which pulls each
 * cell's nine populations from its neighbours, rebuilds any it cannot pull,
 * and collides them.
 *
 * It is the CPU reference (`d2q9.ts`, `boundaries.ts`) transcribed into GLSL,
 * in the same operation order, and the integration tests hold the two to each
 * other. The tables a boundary needs, such as which direction a slip wall
 * mirrors into and which three populations an open side must rebuild, are
 * generated from the TypeScript tables, so the two cannot drift apart.
 *
 * The shifted populations live in three RGBA32F textures, written at once
 * through three draw buffers:
 *
 *   texture 0: g8 g1 g2 g3
 *   texture 1: g4 g5 g6 g7
 *   texture 2: g0 δρ ux uy
 *
 * g0 and g8 have changed places (`slot`), because texture 2 is always stored
 * in full: g0, fluid at rest, is the largest and carries no momentum, so it
 * can hold what the others lose to rounding without pushing the flow.
 *
 * The last three channels are the macroscopic fields at collision time. Moving
 * walls read δρ from there, and anything that draws the flow reads all three.
 * A fourth target holds, per fluid cell, the momentum it exchanged with walls
 * that step and which body it touched, for drag and lift (see `links.ts`).
 *
 * Two sets of textures ping-pong, so a step reads one set and writes the
 * other, and nothing is read and written in the same pass.
 */

import { startLink } from "../../programLink";
import { Q, rescaleFactors, shiftedEquilibrium, type Collision } from "./d2q9";
import { CX, CY, OPPOSITE, W } from "./lattice";
import {
  MIRROR,
  PERIODIC,
  SIDES,
  isOpen,
  sideFrame,
  validateBoundaries,
  type Boundaries,
  type BoundaryKind,
  type InletLayer,
} from "./boundaries";

export interface GpuLatticeOptions {
  nx: number;
  ny: number;
  tau: number;
  force?: readonly [number, number];
  /**
   * How populations g1..g8 are stored: float32, or `fp16s`, IEEE half of
   * 32768·g in RGBA16F (Lehmann et al. 2022; GPT's round 4, §A). g0, the
   * macroscopic fields and the force target stay float32 either way, and the
   * arithmetic is float32 throughout.
   */
  storage?: PopulationStorage;
  /** `LatticeOptions.collision`: the oracle's BGK if absent. */
  collision?: Collision;
}

export type PopulationStorage = "fp32" | "fp16s";

/** Which place population i is stored in, and the other way round. */
const slot = (i: number) => (i === 0 ? 8 : i === 8 ? 0 : i);

/** FP16S's scale: half(32768·g) is stored, and read back over 32768. */
const FP16S_SCALE = 32768;

const KIND_CODE: Record<BoundaryKind, number> = {
  periodic: 0,
  noSlip: 1,
  slip: 2,
  velocity: 3,
  pressure: 4,
};

export const VERTEX = `#version 300 es
void main() {
  vec2 corner = vec2(float((gl_VertexID << 1) & 2), float(gl_VertexID & 2));
  gl_Position = vec4(corner * 2.0 - 1.0, 0.0, 1.0);
}`;

/** Rectangles of cells, x0 y0 x1 y1 to a texel, for the full step. */
const EDGE_VERTEX = `#version 300 es
precision highp int;
uniform highp usampler2D u_edges;
uniform ivec2 u_size;
void main() {
  int id = gl_VertexID / 6;
  int w = textureSize(u_edges, 0).x;
  uvec4 r = texelFetch(u_edges, ivec2(id % w, id / w), 0);
  int corner = gl_VertexID % 6;
  uvec2 at = uvec2(
    corner == 1 || corner == 2 || corner == 4 ? r.z : r.x,
    corner == 2 || corner == 4 || corner == 5 ? r.w : r.y
  );
  gl_Position = vec4(2.0 * vec2(at) / vec2(u_size) - 1.0, 0.0, 1.0);
}`;

const glslFloat = (value: number) => {
  const text = String(value);
  return /[.e]/.test(text) ? text : `${text}.0`;
};
const intArray = (name: string, values: readonly number[]) =>
  `const int ${name}[${values.length}] = int[${values.length}](${values.join(", ")});`;
const floatArray = (name: string, values: readonly number[]) =>
  `const float ${name}[${values.length}] = float[${values.length}](${values.map(glslFloat).join(", ")});`;

/** E NE SE West NW SW North South, for the left side then the right. */
const FRAMES = (["left", "right"] as const).flatMap((side) => {
  const f = sideFrame(side);
  return [f.E, f.NE, f.SE, f.West, f.NW, f.SW, f.North, f.South];
});
/** n then t, for the left side then the right. */
const FRAME_VECTORS = (["left", "right"] as const).flatMap((side) => {
  const f = sideFrame(side);
  return [...f.n, ...f.t];
});

/** `cx·x + cy·y` for direction i, without the zeros. */
const along = (i: number, x: string, y: string) => {
  const term = (c: number, v: string) =>
    c === 0 ? [] : [c > 0 ? `+ ${v}` : `- ${v}`];
  const sum = [...term(CX[i], x), ...term(CY[i], y)].join(" ");
  return sum === "" ? "0.0" : sum.replace(/^\+ /, "").replace(/^- /, "-");
};
const DIRECTIONS = Array.from({ length: Q }, (_, i) => i);
/** GLSL for each direction, written out: a loop is indexed at every turn. */
const each = (line: (i: number) => string) => DIRECTIONS.map(line).join("\n");

/**
 * Pull streaming, boundaries, collision and sponge. Each block follows the
 * CPU function named beside it; keep the two in step.
 *
 * It is linked twice. With OPEN_ONLY it knows nothing of edges and solids, and
 * is drawn over the whole lattice; without, it is drawn over the few cells
 * that have one beside them. One program for both took half as long again: a
 * GPU gives every cell the registers the longest path needs, so nearly all of
 * them were paying for walls they are nowhere near.
 */
/** Moving population i of a cell, from its first two texels. */
const held = (i: number, texels: string) =>
  `${texels}[${slot(i) >> 2}][${slot(i) & 3}] / POP_SCALE`;

const STEP = `#version 300 es
#define OPEN_ONLY __OPEN_ONLY__
#define CENTRAL __CENTRAL__
precision highp float;
precision highp int;
precision highp sampler2D;
#define POP_SCALE __POP_SCALE__

// Rounds to the nearest IEEE half (FP16S storage), so writing the result to
// an RGBA16F target is exact whatever rounding the hardware's conversion
// uses: on Direct3D it may truncate toward zero, which took energy from every
// population every step and decayed a Taylor-Green vortex 84% too fast.
vec4 halfGrid(vec4 x) {
  if (POP_SCALE == 1.0) return x;
  ivec4 e = max(((floatBitsToInt(x) >> 23) & 0xff) - 127, -14);
  vec4 ulp = intBitsToFloat((e - 10 + 127) << 23);
  return floor(x / ulp + 0.5) * ulp;
}
uniform sampler2D u_g0;
uniform sampler2D u_g1;
uniform sampler2D u_g2;
uniform sampler2D u_solid;
uniform sampler2D u_inlet;
uniform sampler2D u_links0;
uniform sampler2D u_links1;
uniform sampler2D u_forceField;
uniform bool u_hasForceField;
uniform float u_forceScale;
uniform sampler2D u_psm;
uniform bool u_hasPsm;
uniform bool u_hasSolid;
uniform bool u_hasLinks;
uniform ivec2 u_size;
uniform float u_omega;
uniform float u_tau;
uniform float u_smagorinsky;
uniform vec2 u_force;
uniform int u_kind[4];
uniform vec2 u_wallVelocity[4];
uniform bool u_regularize[4];
uniform float u_openDeltaRho[4];
uniform float u_inletScale;
uniform float u_layerWidth;
uniform float u_layerMax;
uniform float u_layerMeanRate;
uniform sampler2D u_g3;
uniform float u_spongeWidth;
uniform float u_spongeMax;
uniform float u_spongeEq[9];
uniform float u_spongeFollow;
uniform vec2 u_spongeReference;
layout(location = 0) out vec4 o0;
layout(location = 1) out vec4 o1;
layout(location = 2) out vec4 o2;
layout(location = 3) out vec4 o3;

${intArray("CXS", CX)}
${intArray("CYS", CY)}
${floatArray("WS", W)}
${intArray("FRAME", FRAMES)}
${floatArray("FRAME_VECTOR", FRAME_VECTORS)}

// reconstructOpen in boundaries.ts. side is 0 for left, 1 for right.
void reconstruct(inout float g[9], int side, vec2 prescribed, vec2 force) {
  int E = FRAME[side * 8];
  int NE = FRAME[side * 8 + 1];
  int SE = FRAME[side * 8 + 2];
  int West = FRAME[side * 8 + 3];
  int NW = FRAME[side * 8 + 4];
  int SW = FRAME[side * 8 + 5];
  int North = FRAME[side * 8 + 6];
  int South = FRAME[side * 8 + 7];
  vec2 n = vec2(FRAME_VECTOR[side * 4], FRAME_VECTOR[side * 4 + 1]);
  vec2 t = vec2(FRAME_VECTOR[side * 4 + 2], FRAME_VECTOR[side * 4 + 3]);
  float knownDelta = ((g[0] + g[North]) + g[South]) + 2.0 * ((g[West] + g[NW]) + g[SW]);
  float fn = force.x * n.x + force.y * n.y;
  float ft = force.x * t.x + force.y * t.y;
  float rd;
  float rho;
  float un;
  float ut;
  if (u_kind[side] == 3) {
    float normal = prescribed.x * n.x + prescribed.y * n.y;
    float tangent = prescribed.x * t.x + prescribed.y * t.y;
    rd = ((knownDelta + normal) - fn / 2.0) / (1.0 - normal);
    rho = 1.0 + rd;
    un = normal - fn / (2.0 * rho);
    ut = tangent - ft / (2.0 * rho);
  } else {
    rd = u_openDeltaRho[side];
    rho = 1.0 + rd;
    un = (rd - knownDelta) / rho;
    ut = -(ft / (2.0 * rho));
  }
  g[E] = g[West] + ((2.0 * rho) * un) / 3.0;
  g[NE] = ((g[SW] + (g[South] - g[North]) / 2.0) + (rho * un) / 6.0) + (rho * ut) / 2.0;
  g[SE] = ((g[NW] + (g[North] - g[South]) / 2.0) + (rho * un) / 6.0) - (rho * ut) / 2.0;
  if (u_regularize[side]) {
    float ux = un * n.x + ut * t.x;
    float uy = un * n.y + ut * t.y;
    float usq = 1.5 * (ux * ux + uy * uy);
    float eq[9];
    float xx = 0.0;
    float xy = 0.0;
    float yy = 0.0;
${each(
  (i) => `    {
      float cx = float(CXS[${i}]);
      float cy = float(CYS[${i}]);
      float cu = cx * ux + cy * uy;
      eq[${i}] = WS[${i}] * (rd + rho * ((3.0 * cu + (4.5 * cu) * cu) - usq));
      float ne = g[${i}] - eq[${i}];
      xx = xx + (cx * cx) * ne;
      xy = xy + (cx * cy) * ne;
      yy = yy + (cy * cy) * ne;
    }`
)}
${each(
  (i) => `    {
      float cx = float(CXS[${i}]);
      float cy = float(CYS[${i}]);
      g[${i}] = eq[${i}] + (4.5 * WS[${i}]) * ((((cx * cx - 1.0 / 3.0) * xx) + ((2.0 * cx * cy) * xy)) + ((cy * cy - 1.0 / 3.0) * yy));
    }`
)}
  }
}

/**
 * Where a cell by an edge or a solid finds the population that would come from
 * cell s: which cell, which of its populations, and how far that is all there
 * is to it (OPEN_FLUID may still turn out to be solid, MOVING adds the wall's
 * motion). It answers with one of four names, not a number to look up: tables
 * read at a computed place took Direct3D 0.4 s more to compile.
 */
const int PLAIN = 0;
const int OPEN_FLUID = 1;
const int MOVING = 2;
const int ITSELF = 0;
const int OPPOSITE = 1;
const int MIRROR_X = 2;
const int MIRROR_Y = 3;
void source(ivec2 s, ivec2 c, ivec2 n, out ivec2 from, out int which, out int how) {
  int wall = -1;
  bool open = false;
  if (s.x < 0 || s.x >= n.x) {
    int side = s.x < 0 ? 0 : 1;
    int kind = side == 0 ? u_kind[0] : u_kind[1];
    if (kind == 0) s.x = s.x < 0 ? s.x + n.x : s.x - n.x;
    else if (kind <= 2) wall = side;
    else open = true;
  }
  if (s.y < 0 || s.y >= n.y) {
    int side = s.y < 0 ? 2 : 3;
    int kind = side == 2 ? u_kind[2] : u_kind[3];
    if (kind == 0) s.y = s.y < 0 ? s.y + n.y : s.y - n.y;
    else wall = side;
  }
  bool slips = wall >= 0 && (wall < 2 ? (wall == 0 ? u_kind[0] : u_kind[1]) : (wall == 2 ? u_kind[2] : u_kind[3])) == 2;
  bool upright = wall < 2;
  from = wall < 0 ? (open ? c : s)
    : slips ? (upright ? ivec2(c.x, clamp(s.y, 0, n.y - 1)) : ivec2(clamp(s.x, 0, n.x - 1), c.y))
    : c;
  which = wall < 0 ? ITSELF : slips ? (upright ? MIRROR_X : MIRROR_Y) : OPPOSITE;
  how = wall < 0 ? (open ? PLAIN : OPEN_FLUID) : slips ? PLAIN : MOVING + wall;
}

void main() {
  ivec2 c = ivec2(gl_FragCoord.xy);
  ivec2 n = u_size;
#if OPEN_ONLY == 0
  if (u_hasSolid && texelFetch(u_solid, c, 0).r > 0.0) {
    o0 = texelFetch(u_g0, c, 0);
    o1 = texelFetch(u_g1, c, 0);
    o2 = vec4(texelFetch(u_g2, c, 0).x, 0.0, 0.0, 0.0);
    o3 = vec4(0.0);
    return;
  }
#endif
  float g[9];
  float linkFx = 0.0;
  float linkFy = 0.0;
  float kept = 0.0;
  int linkBody = 0;
#if OPEN_ONLY == 1
${each(
  (i) =>
    `  g[${i}] = texelFetch(u_g${slot(i) >> 2}, c - ivec2(${CX[i]}, ${CY[i]}), 0)[${slot(i) & 3}]${i > 0 ? " / POP_SCALE" : ""};`
)}
#else
    // Everything it may need is read at once and sorted out afterwards: these
    // cells are few, but a step is over only when its slowest cell is.
    ivec2 from[9];
    int which[9];
    int how[9];
${each((i) =>
  i === 0
    ? "    from[0] = c; which[0] = ITSELF; how[0] = OPEN_FLUID;"
    : `    source(c - ivec2(${CX[i]}, ${CY[i]}), c, n, from[${i}], which[${i}], how[${i}]);`
)}
    vec4 mine[2] = vec4[2](texelFetch(u_g0, c, 0), texelFetch(u_g1, c, 0));
    vec4 mine2 = texelFetch(u_g2, c, 0);
    vec4 cut0 = texelFetch(u_links0, c, 0);
    vec4 cut1 = texelFetch(u_links1, c, 0);
    float rhoOld = 1.0 + mine2.y;
    float pulled[9];
    int body[9];
${each(
  (i) => `${
    i === 0
      ? "    pulled[0] = texelFetch(u_g2, from[0], 0).x;"
      : `    vec4 near${i}[2] = vec4[2](texelFetch(u_g0, from[${i}], 0), texelFetch(u_g1, from[${i}], 0));
    pulled[${i}] = which[${i}] == ITSELF ? ${held(i, `near${i}`)}
      : which[${i}] == OPPOSITE ? ${held(OPPOSITE[i], `near${i}`)}
      : which[${i}] == MIRROR_X ? ${held(MIRROR.left[i], `near${i}`)}
      : ${held(MIRROR.bottom[i], `near${i}`)};`
  }
    // Stored as a byte in a normalized texture.
    body[${i}] = how[${i}] == OPEN_FLUID && u_hasSolid ? int(texelFetch(u_solid, from[${i}], 0).r * 255.0 + 0.5) : 0;`
)}
${each((i) => {
  const o = OPPOSITE[i];
  if (i === 0) return "    g[0] = pulled[0];";
  return `    g[${i}] = pulled[${i}];
    if (how[${i}] >= MOVING) {
      int w = how[${i}] - MOVING;
      vec2 wv = w == 0 ? u_wallVelocity[0] : w == 1 ? u_wallVelocity[1] : w == 2 ? u_wallVelocity[2] : u_wallVelocity[3];
      g[${i}] += (6.0 * WS[${i}]) * (rhoOld * (float(CXS[${i}]) * wv.x + float(CYS[${i}]) * wv.y));
    }
    if (body[${i}] > 0) {
      // Interpolated bounce-back, as in CpuD2Q9.step. Where the wall cuts the
      // link: halfway without link fractions. The cell beyond this one is the
      // one the opposite population is pulled from.
      float outgoing = ${held(o, "mine")};
      float twoQ = 2.0 * (u_hasLinks ? cut${i <= 4 ? 0 : 1}[${(i - 1) & 3}] : 0.5);
      ivec2 k = c + ivec2(CXS[${i}], CYS[${i}]);
      bool beyond = k.x >= 0 && k.x < n.x && k.y >= 0 && k.y < n.y && body[${o}] == 0;
      float incoming = twoQ < 1.0
        ? (beyond ? twoQ * outgoing + (1.0 - twoQ) * pulled[${o}] : outgoing)
        : outgoing / twoQ + ((twoQ - 1.0) / twoQ) * ${held(i, "mine")};
      g[${i}] = incoming;
      linkFx -= float(CXS[${i}]) * (outgoing + incoming);
      linkFy -= float(CYS[${i}]) * (outgoing + incoming);
      kept += outgoing - incoming;
      linkBody = body[${i}];
    }`;
})}
    // What an interpolated wall did not give back stays, at rest, where no
    // side is open to let it out. See CpuD2Q9.step.
    if (u_kind[0] < 3 && u_kind[1] < 3) g[0] += kept;
#endif

  // The uniform force plus this cell's share of a force field.
  vec2 force = u_hasForceField ? u_force + u_forceScale * texelFetch(u_forceField, c, 0).xy : u_force;

  // A partially saturated cell keeps its pre-collision populations for the
  // solid collision below.
  vec4 psm = u_hasPsm ? texelFetch(u_psm, c, 0) : vec4(0.0);
  // openPrescribed in boundaries.ts: an inlet blows only into the fluid part
  // of a cell, and moves the solid part at the solid's own speed.
  // InletLayer in boundaries.ts: each velocity side's row keeps a slow mean
  // of its δρ, in the force target's last channel from one step to the next.
  float inletMean = 0.0;
#if OPEN_ONLY == 0
  int openSide = c.x == 0 ? 0 : (c.x == n.x - 1 ? 1 : -1);
  if (openSide >= 0 && u_kind[openSide] == 3 && u_layerWidth > 0.0) {
    float mean = texelFetch(u_g3, c, 0).w;
    inletMean = mean + u_layerMeanRate * (texelFetch(u_g2, c, 0).y - mean);
  }
  if (openSide >= 0) {
    vec2 inflow = texelFetch(u_inlet, ivec2(c.y, 0), 0).xy * u_inletScale;
    vec2 prescribed = psm.x > 0.0 ? (1.0 - psm.x) * inflow + psm.x * psm.zw : inflow;
    if (c.x == 0 && u_kind[0] >= 3) {
      reconstruct(g, 0, prescribed, force);
    }
    if (c.x == n.x - 1 && u_kind[1] >= 3) {
      reconstruct(g, 1, prescribed, force);
    }
  }
#endif

  // collideCell in d2q9.ts.
  float fx = force.x;
  float fy = force.y;
  float omega = u_omega;
  float dr = (((((((g[0] + g[1]) + g[2]) + g[3]) + g[4]) + g[5]) + g[6]) + g[7]) + g[8];
  float rho = 1.0 + dr;
  float jx = ((((g[1] - g[3]) + g[5]) - g[6]) - g[7]) + g[8];
  float jy = ((((g[2] - g[4]) + g[5]) + g[6]) - g[7]) - g[8];
  float ux = (jx + 0.5 * fx) / rho;
  float uy = (jy + 0.5 * fy) / rho;
#if CENTRAL == 1
  // collideCentral in d2q9.ts.
  float pre[9] = g;
  float ax = 0.5 * fx;
  float ay = 0.5 * fy;
  float diagonal = ((g[5] + g[6]) + g[7]) + g[8];
  float uu = ux * ux;
  float vv = uy * uy;
  float uv = ux * uy;
  float third = dr / 3.0;
  float exx = (third + rho * uu) + (2.0 * ux) * ax;
  float eyy = (third + rho * vv) + (2.0 * uy) * ay;
  float exy = rho * uv + (ux * ay + uy * ax);
  float nxx = ((g[1] + g[3]) + diagonal) - (exx - (4.0 * ux) * ax);
  float nyy = ((g[2] + g[4]) + diagonal) - (eyy - (4.0 * uy) * ay);
  float nxy = (((g[5] - g[6]) + g[7]) - g[8]) - (exy - 2.0 * (ux * ay + uy * ax));
  if (u_smagorinsky > 0.0) {
    float stress = sqrt((nxx * nxx + nyy * nyy) + 2.0 * (nxy * nxy));
    float c2 = u_smagorinsky * u_smagorinsky;
    float inner = u_tau * u_tau + (((18.0 * 1.4142135623730951) * c2) * stress) / rho;
    omega = 1.0 / (0.5 * (u_tau + sqrt(inner)));
  }
  float keep = 1.0 - omega;
  float kxx = (0.5 * keep) * (nxx - nyy);
  float kxy = keep * nxy;
  float pxx = exx + kxx;
  float pyy = eyy - kxx;
  float pxy = exy + kxy;
  float mx = rho * ux + ax;
  float my = rho * uy + ay;
  float momentXX = uu + 1.0 / 3.0;
  float momentYY = vv + 1.0 / 3.0;
  float xxy = (momentXX * my + (2.0 * uv) * ax) + (uy * kxx + (2.0 * ux) * kxy);
  float xyy = (momentYY * mx + (2.0 * uv) * ay) + ((2.0 * uy) * kxy - ux * kxx);
  float rho3 = rho / 3.0;
  float xxyy = (((dr / 9.0 + (rho * uu) * vv) + (vv * (rho3 + kxx) + uu * (rho3 - kxx))) + (4.0 * uv) * kxy) + 2.0 * ((ux * ax) * momentYY + (uy * ay) * momentXX);
  g[0] = ((dr - pxx) - pyy) + xxyy;
  float east = pxx - xxyy;
  float north = pyy - xxyy;
  g[1] = 0.5 * (east + (mx - xyy));
  g[2] = 0.5 * (north + (my - xxy));
  g[3] = 0.5 * (east - (mx - xyy));
  g[4] = 0.5 * (north - (my - xxy));
  g[5] = 0.25 * ((xxyy + pxy) + (xxy + xyy));
  g[6] = 0.25 * ((xxyy - pxy) + (xxy - xyy));
  g[7] = 0.25 * ((xxyy + pxy) - (xxy + xyy));
  g[8] = 0.25 * ((xxyy - pxy) - (xxy - xyy));
#else
  float usq = 1.5 * (ux * ux + uy * uy);
  float cu[9];
  float eq[9];
${each(
  (i) => `  cu[${i}] = ${along(i, "ux", "uy")};
  eq[${i}] = WS[${i}] * (dr + rho * ((3.0 * cu[${i}] + (4.5 * cu[${i}]) * cu[${i}]) - usq));`
)}
  if (u_smagorinsky > 0.0) {
    // The closure in collideCell: |Π| of the non-equilibrium stress with
    // Guo's force correction, then this cell's own relaxation time.
    float n1 = g[1] - eq[1];
    float n2 = g[2] - eq[2];
    float n3 = g[3] - eq[3];
    float n4 = g[4] - eq[4];
    float n5 = g[5] - eq[5];
    float n6 = g[6] - eq[6];
    float n7 = g[7] - eq[7];
    float n8 = g[8] - eq[8];
    float xx = (((((n1 + n3) + n5) + n6) + n7) + n8) + ux * fx;
    float yy = (((((n2 + n4) + n5) + n6) + n7) + n8) + uy * fy;
    float xy = (((n5 - n6) + n7) - n8) + 0.5 * (ux * fy + uy * fx);
    float stress = sqrt((xx * xx + yy * yy) + 2.0 * (xy * xy));
    float t = u_tau;
    float c2 = u_smagorinsky * u_smagorinsky;
    float tauEff = 0.5 * (t + sqrt(t * t + (((18.0 * 1.4142135623730951) * c2) * stress) / rho));
    omega = 1.0 / tauEff;
  }
  float keep = 1.0 - omega;
  float source = 1.0 - 0.5 * omega;
  float pre[9] = g;
${each((i) => `  g[${i}] = keep * g[${i}] + omega * eq[${i}];`)}
  if (fx != 0.0 || fy != 0.0) {
${each(
  (i) =>
    `    g[${i}] += source * (WS[${i}] * (3.0 * ((${glslFloat(CX[i])} - ux) * fx + (${glslFloat(CY[i])} - uy) * fy) + (9.0 * cu[${i}]) * (${along(i, "fx", "fy")})));`
)}
  }
#endif

  // partiallySaturated in d2q9.ts: M2 and B2, at the base relaxation time.
  if (psm.x > 0.0) {
    float eps = psm.x;
    float wu = psm.z;
    float wv = psm.w;
    float halfTau = u_tau - 0.5;
    float B = (eps * halfTau) / ((1.0 - eps) + halfTau);
    float keepBase = 1.0 - u_omega;
    float usqWall = 1.5 * (wu * wu + wv * wv);
    float usqFluid = 1.5 * (ux * ux + uy * uy);
${each(
  (i) => `    {
      float cuW = float(CXS[${i}]) * wu + float(CYS[${i}]) * wv;
      float eqW = WS[${i}] * (dr + rho * ((3.0 * cuW + (4.5 * cuW) * cuW) - usqWall));
      float cuF = float(CXS[${i}]) * ux + float(CYS[${i}]) * uy;
      float eqF = WS[${i}] * (dr + rho * ((3.0 * cuF + (4.5 * cuF) * cuF) - usqFluid));
      float omegaS = (eqW - pre[${i}]) + keepBase * (pre[${i}] - eqF);
      float delta = B * omegaS;
      g[${i}] = (pre[${i}] + (1.0 - B) * (g[${i}] - pre[${i}])) + delta;
      linkFx -= float(CXS[${i}]) * delta;
      linkFy -= float(CYS[${i}]) * delta;
    }`
)}
    linkBody = int(psm.y + 0.5);
  }

  // The inlet layer (InletLayer, inletLayerStrength in boundaries.ts):
  // toward the inflow at last step's row mean δρ, fading in from the side.
  if (u_layerWidth > 0.0) {
    for (int side = 0; side < 2; side++) {
      if (u_kind[side] != 3) continue;
      float distance = side == 0 ? float(c.x) : float(n.x - 1 - c.x);
      if (distance >= u_layerWidth) continue;
      float t = (u_layerWidth - distance) / u_layerWidth;
      float strength = u_layerMax * t * t;
      if (psm.x > 0.0) strength = strength * (1.0 - psm.x);
      float mean = texelFetch(u_g3, ivec2(side == 0 ? 0 : n.x - 1, c.y), 0).w;
      vec2 target = texelFetch(u_inlet, ivec2(c.y, 0), 0).xy * u_inletScale;
      float rhoT = 1.0 + mean;
      float usqT = 1.5 * (target.x * target.x + target.y * target.y);
${each(
  (i) => `      {
        float cu = float(CXS[${i}]) * target.x + float(CYS[${i}]) * target.y;
        float eqT = WS[${i}] * (mean + rhoT * ((3.0 * cu + (4.5 * cu) * cu) - usqT));
        g[${i}] = (1.0 - strength) * g[${i}] + strength * eqT;
      }`
)}
    }
  }

  // spongeStrength in boundaries.ts.
  float start = float(n.x - 1) - u_spongeWidth;
  if (u_spongeWidth > 0.0 && float(c.x) >= start) {
    float a = (float(c.x) - start) / u_spongeWidth;
    float strength = u_spongeMax * a * a;
    // followedEquilibrium in d2q9.ts.
    vec2 us = u_spongeReference + u_spongeFollow * (vec2(ux, uy) - u_spongeReference);
    float usqS = 1.5 * (us.x * us.x + us.y * us.y);
${each(
  (i) => `    {
      float cuS = float(CXS[${i}]) * us.x + float(CYS[${i}]) * us.y;
      float eqS = u_spongeFollow > 0.0 ? WS[${i}] * ((3.0 * cuS + (4.5 * cuS) * cuS) - usqS) : u_spongeEq[${i}];
      g[${i}] = (1.0 - strength) * g[${i}] + strength * eqS;
    }`
)}
  }

  vec4 a = vec4(g[8], g[1], g[2], g[3]) * POP_SCALE;
  vec4 b = vec4(g[4], g[5], g[6], g[7]) * POP_SCALE;
  o0 = halfGrid(a);
  o1 = halfGrid(b);
  if (POP_SCALE != 1.0) {
    // What the rounding dropped, kept in the population stored in full, so
    // that no mass is made or lost: a closed box gained it a grain at a time,
    // and its pressure rose by a sixth of rho U^2 an hour of flow.
    vec4 lost = (a - o0) + (b - o1);
    g[0] += ((lost.x + lost.y) + (lost.z + lost.w)) / POP_SCALE;
  }
  o2 = vec4(g[0], dr, ux, uy);
  o3 = vec4(linkFx, linkFy, float(linkBody), inletMean);
}`;

/** `CpuD2Q9.rescale`, in the same operation order. */
const RESCALE = `#version 300 es
precision highp float;
precision highp int;
precision highp sampler2D;
#define POP_SCALE __POP_SCALE__

// Rounds to the nearest IEEE half (FP16S storage), so writing the result to
// an RGBA16F target is exact whatever rounding the hardware's conversion
// uses: on Direct3D it may truncate toward zero, which took energy from every
// population every step and decayed a Taylor-Green vortex 84% too fast.
vec4 halfGrid(vec4 x) {
  if (POP_SCALE == 1.0) return x;
  ivec4 e = max(((floatBitsToInt(x) >> 23) & 0xff) - 127, -14);
  vec4 ulp = intBitsToFloat((e - 10 + 127) << 23);
  return floor(x / ulp + 0.5) * ulp;
}
uniform sampler2D u_g0;
uniform sampler2D u_g1;
uniform sampler2D u_g2;
uniform sampler2D u_solid;
uniform bool u_hasSolid;
uniform float u_scale;
uniform float u_neqScale;
uniform sampler2D u_g3;
layout(location = 0) out vec4 o0;
layout(location = 1) out vec4 o1;
layout(location = 2) out vec4 o2;
layout(location = 3) out vec4 o3;

${intArray("CXS", CX)}
${intArray("CYS", CY)}
${floatArray("WS", W)}

void main() {
  ivec2 c = ivec2(gl_FragCoord.xy);
  vec4 a = texelFetch(u_g0, c, 0);
  vec4 b = texelFetch(u_g1, c, 0);
  vec4 m = texelFetch(u_g2, c, 0);
  // The inlet layer's mean pressure, like any other: times s².
  o3 = vec4(0.0, 0.0, 0.0, (u_scale * u_scale) * texelFetch(u_g3, c, 0).w);
  if (u_hasSolid && texelFetch(u_solid, c, 0).r > 0.0) {
    o0 = a;
    o1 = b;
    o2 = m;
    return;
  }
  a = a / POP_SCALE;
  b = b / POP_SCALE;
  float g[9] = float[9](m.x, a.y, a.z, a.w, b.x, b.y, b.z, b.w, a.x);
  float dr = (((((((g[0] + g[1]) + g[2]) + g[3]) + g[4]) + g[5]) + g[6]) + g[7]) + g[8];
  float rho = 1.0 + dr;
  float jx = ((((g[1] - g[3]) + g[5]) - g[6]) - g[7]) + g[8];
  float jy = ((((g[2] - g[4]) + g[5]) + g[6]) - g[7]) - g[8];
  float ux = jx / rho;
  float uy = jy / rho;
  float usq = 1.5 * (ux * ux + uy * uy);
  float s = u_scale;
  float dr2 = (s * s) * dr;
  float rho2 = 1.0 + dr2;
  float ux2 = s * ux;
  float uy2 = s * uy;
  float usq2 = 1.5 * (ux2 * ux2 + uy2 * uy2);
  float h[9];
  for (int i = 0; i < 9; i++) {
    float cu = float(CXS[i]) * ux + float(CYS[i]) * uy;
    float eq = WS[i] * (dr + rho * ((3.0 * cu + (4.5 * cu) * cu) - usq));
    float cu2 = float(CXS[i]) * ux2 + float(CYS[i]) * uy2;
    float eq2 = WS[i] * (dr2 + rho2 * ((3.0 * cu2 + (4.5 * cu2) * cu2) - usq2));
    h[i] = eq2 + u_neqScale * (g[i] - eq);
  }
  o0 = halfGrid(vec4(h[8], h[1], h[2], h[3]) * POP_SCALE);
  o1 = halfGrid(vec4(h[4], h[5], h[6], h[7]) * POP_SCALE);
  o2 = vec4(h[0], dr2, ux2, uy2);
}`;

interface TextureSet {
  textures: WebGLTexture[];
  framebuffer: WebGLFramebuffer;
}

/** A readback the GPU has been asked for and may not have done yet. */
export interface PendingRead {
  /** The lattice's step count when it was asked for. */
  readonly step: number;
  readonly width: number;
  readonly height: number;
  readonly buffer: WebGLBuffer;
  readonly sync: WebGLSync;
}

/** Each body's exchanged momentum in force-target texels, summed. */
export function sumForceTexels(
  texel: Float32Array
): Map<number, [number, number]> {
  const sums = new Map<number, [number, number]>();
  for (let k = 0; k < texel.length / 4; k++) {
    const body = Math.round(texel[4 * k + 2]);
    if (body === 0) continue;
    const sum = sums.get(body) ?? [0, 0];
    sum[0] += texel[4 * k];
    sum[1] += texel[4 * k + 1];
    sums.set(body, sum);
  }
  return sums;
}

/** δρ, ux and uy from macroscopic-target texels (`g8 δρ ux uy`). */
function macroFromTexels(texel: Float32Array): {
  deltaRho: Float32Array;
  ux: Float32Array;
  uy: Float32Array;
} {
  const cells = texel.length / 4;
  const deltaRho = new Float32Array(cells);
  const ux = new Float32Array(cells);
  const uy = new Float32Array(cells);
  for (let k = 0; k < cells; k++) {
    deltaRho[k] = texel[4 * k + 1];
    ux[k] = texel[4 * k + 2];
    uy[k] = texel[4 * k + 3];
  }
  return { deltaRho, ux, uy };
}

export interface Sponge {
  width: number;
  max: number;
  reference: readonly [number, number];
  /**
   * How far the blend keeps each cell's own velocity, 0 to 1: 0 if absent, a
   * blend toward the reference flow. That stops an eddy dead at the sponge
   * and rolls up a false one of the other sign in front of it. Near 1 only
   * pressure is damped, so eddies leave as they came.
   */
  follow?: number;
}

/**
 * The flow as whoever looks at it needs it, worked out before it is read back:
 * the mean velocity of each block of cells, in the reader's units and zero in
 * a solid, and the block's fastest cell and lowest density, where a density
 * that is no number, or not positive, comes back as -1.
 */
const VIEW = `#version 300 es
precision highp float;
precision highp int;
precision highp sampler2D;
uniform sampler2D u_macro;
uniform sampler2D u_solid;
uniform sampler2D u_psm;
uniform bool u_hasSolid;
uniform bool u_hasPsm;
uniform ivec2 u_size;
uniform int u_block;
uniform float u_unit;
out vec4 outView;
void main() {
  ivec2 from = ivec2(gl_FragCoord.xy) * u_block;
  ivec2 to = min(from + u_block, u_size);
  vec2 sum = vec2(0.0);
  float peak = 0.0;
  float low = 1.0;
  for (int y = from.y; y < to.y; y++)
    for (int x = from.x; x < to.x; x++) {
      ivec2 c = ivec2(x, y);
      if (u_hasSolid && texelFetch(u_solid, c, 0).r > 0.0) continue;
      vec4 m = texelFetch(u_macro, c, 0);
      peak = max(peak, dot(m.zw, m.zw));
      float rho = 1.0 + m.y;
      low = rho > 0.0 && rho < 1.0e6 ? min(low, rho) : -1.0;
      // A moving solid is fluid to the lattice, moving with the solid. Its
      // inside reads as no flow too, so particles there respawn rather than
      // drift through it.
      if (u_hasPsm && texelFetch(u_psm, c, 0).r >= 0.5) continue;
      sum += m.zw;
    }
  ivec2 cells = to - from;
  outView = vec4(sum * u_unit / float(cells.x * cells.y), peak, low);
}`;

/** What a step reads from each texture unit. */
const STEP_UNITS = [
  "u_g0",
  "u_g1",
  "u_g2",
  "u_g3",
  "u_solid",
  "u_inlet",
  "u_links0",
  "u_links1",
  "u_forceField",
  "u_psm",
  "u_edges",
];

/** One of the step's two programs, and where its uniforms are. */
interface Pass {
  program: WebGLProgram;
  at: (name: string) => WebGLUniformLocation | null;
}

/** Pixel buffers kept for reads to come. */
const SPARE_BUFFERS = 12;

/** Rectangles to a row of the texture that lists them. */
const EDGE_ROW = 256;

/** 1 for each cell that is a solid's, or has one among its eight neighbours. */
export function nearSolid(solid: Uint8Array, nx: number, ny: number) {
  const near = new Uint8Array(nx * ny);
  for (let y = 0; y < ny; y++)
    for (let x = 0; x < nx; x++) {
      if (solid[y * nx + x] === 0) continue;
      const from = Math.max(0, x - 1);
      const to = Math.min(nx, x + 2);
      for (let j = Math.max(0, y - 1); j <= Math.min(ny - 1, y + 1); j++)
        near.fill(1, j * nx + from, j * nx + to);
    }
  return near;
}

export class GpuD2Q9 {
  readonly nx: number;
  readonly ny: number;
  tau: number;
  force: readonly [number, number];
  /** Multiplies the inlet profile, for an eased start or a gust. */
  inletScale = 1;
  /** `CpuD2Q9.inletLayer`. */
  inletLayer: InletLayer | undefined;
  /** The Smagorinsky constant, 0 for plain BGK. See `CollisionParameters`. */
  smagorinsky = 0;
  /** What the force field is multiplied by (`CpuD2Q9.forceScale`). */
  forceScale = 1;
  steps = 0;
  private boundaries: Boundaries = PERIODIC;
  private sponge: Sponge | undefined;
  private hasSolid = false;
  /** For open fluid, and for cells beside an edge or a solid. See `STEP`. */
  private readonly passes: readonly [Pass, Pass];
  private readonly edgeTexture: WebGLTexture;
  private edgeCount = 0;
  private rescaleProgram?: WebGLProgram;
  private readonly sets: [TextureSet, TextureSet];
  private readonly solidTexture: WebGLTexture;
  private readonly inletTexture: WebGLTexture;
  private readonly linkTextures: WebGLTexture[];
  private hasLinks = false;
  private readonly forceTexture: WebGLTexture;
  private hasForceField = false;
  private readonly psmTexture: WebGLTexture;
  private hasPsm = false;
  /** Which set holds the current populations. */
  private current = 0;

  constructor(
    private readonly gl: WebGL2RenderingContext,
    options: GpuLatticeOptions
  ) {
    if (gl.getExtension("EXT_color_buffer_float") === null) {
      throw new Error("This GPU cannot render to float32 textures.");
    }
    this.nx = options.nx;
    this.ny = options.ny;
    this.tau = options.tau;
    this.force = options.force ?? [0, 0];
    this.storage = options.storage ?? "fp32";
    const stepSource = (openOnly: number) =>
      stepFragment(openOnly, options.collision);
    const step = (vertex: string, openOnly: number): Pass => {
      const source = stepSource(openOnly);
      const program = kept(gl, vertex, this.withScale(source)).take();
      const cache = new Map<string, WebGLUniformLocation | null>();
      const at = (name: string) => {
        if (!cache.has(name))
          cache.set(name, gl.getUniformLocation(program, name));
        return cache.get(name)!;
      };
      gl.useProgram(program);
      STEP_UNITS.forEach((name, unit) => gl.uniform1i(at(name), unit));
      return { program, at };
    };
    // Both asked for before either is waited for: they compile side by side.
    kept(gl, VERTEX, this.withScale(stepSource(1)));
    kept(gl, EDGE_VERTEX, this.withScale(stepSource(0)));
    this.passes = [step(VERTEX, 1), step(EDGE_VERTEX, 0)];
    this.sets = [this.createSet(), this.createSet()];
    this.solidTexture = this.createTexture(gl.R8, this.nx, this.ny);
    this.inletTexture = this.createTexture(gl.RGBA32F, Math.max(1, this.ny), 1);
    this.linkTextures = [0, 1].map(() =>
      this.createTexture(gl.RGBA32F, this.nx, this.ny)
    );
    this.forceTexture = this.createTexture(gl.RG32F, this.nx, this.ny);
    this.psmTexture = this.createTexture(gl.RGBA32F, this.nx, this.ny);
    // Room for the four edges and, in every row, a run in each three cells.
    this.edgeTexture = this.createTexture(
      gl.RGBA16UI,
      EDGE_ROW,
      Math.ceil((4 + this.ny * Math.ceil(this.nx / 3 + 1)) / EDGE_ROW)
    );
    this.setEdges(undefined);
    this.psmBox = [0, 0, this.nx - 1, this.ny - 1];
  }

  /** Lists the cells beside an edge or a solid, as rectangles. */
  private setEdges(solid: Uint8Array | undefined) {
    const { gl, nx, ny } = this;
    const edges = [
      ...[0, 0, nx, 1],
      ...[0, ny - 1, nx, ny],
      ...[0, 0, 1, ny],
      ...[nx - 1, 0, nx, ny],
    ];
    if (solid) {
      const near = nearSolid(solid, nx, ny);
      for (let y = 0; y < ny; y++)
        for (let x = 0; x < nx; x++) {
          if (near[y * nx + x] === 0) continue;
          const from = x;
          while (x < nx && near[y * nx + x] !== 0) x++;
          edges.push(from, y, x, y + 1);
        }
    }
    this.edgeCount = edges.length / 4;
    const rows = Math.ceil(this.edgeCount / EDGE_ROW);
    const texel = new Uint16Array(4 * EDGE_ROW * rows);
    texel.set(edges);
    gl.bindTexture(gl.TEXTURE_2D, this.edgeTexture);
    gl.texSubImage2D(
      gl.TEXTURE_2D,
      0,
      0,
      0,
      EDGE_ROW,
      rows,
      gl.RGBA_INTEGER,
      gl.UNSIGNED_SHORT,
      texel
    );
  }

  private createTexture(format: number, width: number, height: number) {
    const { gl } = this;
    const texture = gl.createTexture();
    gl.bindTexture(gl.TEXTURE_2D, texture);
    gl.texStorage2D(gl.TEXTURE_2D, 1, format, width, height);
    // Exact texel reads only: a filtered read would average neighbours.
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.NEAREST);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.NEAREST);
    return texture;
  }

  /** g1..g8's storage; see `GpuLatticeOptions.storage`. */
  readonly storage: PopulationStorage;

  /** What populations are multiplied by in their textures. */
  private get populationScale() {
    return this.storage === "fp16s" ? FP16S_SCALE : 1;
  }

  private withScale(source: string) {
    return withScale(source, this.storage);
  }

  private createSet(): TextureSet {
    const { gl } = this;
    const half = this.storage === "fp16s";
    const textures = [0, 1, 2, 3].map((t) =>
      this.createTexture(
        half && t < 2 ? gl.RGBA16F : gl.RGBA32F,
        this.nx,
        this.ny
      )
    );
    const framebuffer = gl.createFramebuffer();
    gl.bindFramebuffer(gl.FRAMEBUFFER, framebuffer);
    textures.forEach((texture, i) =>
      gl.framebufferTexture2D(
        gl.FRAMEBUFFER,
        gl.COLOR_ATTACHMENT0 + i,
        gl.TEXTURE_2D,
        texture,
        0
      )
    );
    gl.drawBuffers([
      gl.COLOR_ATTACHMENT0,
      gl.COLOR_ATTACHMENT1,
      gl.COLOR_ATTACHMENT2,
      gl.COLOR_ATTACHMENT3,
    ]);
    const status = gl.checkFramebufferStatus(gl.FRAMEBUFFER);
    gl.bindFramebuffer(gl.FRAMEBUFFER, null);
    if (status !== gl.FRAMEBUFFER_COMPLETE) {
      throw new Error(`The lattice framebuffer is incomplete (${status}).`);
    }
    return { textures, framebuffer };
  }

  setBoundaries(boundaries: Boundaries) {
    validateBoundaries(boundaries);
    this.boundaries = boundaries;
  }

  /** Solid cells, `y·nx + x`: the body's number (1–255), 0 for fluid. */
  setSolid(solid: Uint8Array | undefined) {
    const { gl } = this;
    this.hasSolid = solid?.some((v) => v !== 0) === true;
    const bytes = new Uint8Array(this.nx * this.ny);
    if (solid) bytes.set(solid.subarray(0, bytes.length));
    this.setEdges(this.hasSolid ? bytes : undefined);
    gl.bindTexture(gl.TEXTURE_2D, this.solidTexture);
    gl.pixelStorei(gl.UNPACK_ALIGNMENT, 1);
    gl.texSubImage2D(
      gl.TEXTURE_2D,
      0,
      0,
      0,
      this.nx,
      this.ny,
      gl.RED,
      gl.UNSIGNED_BYTE,
      bytes
    );
  }

  /**
   * Link fractions from `computeLinks`, `i·N + k`; undefined for halfway walls
   * everywhere.
   */
  setLinks(q: Float32Array | undefined) {
    const { gl, nx, ny } = this;
    const cells = nx * ny;
    this.hasLinks = q !== undefined;
    for (let t = 0; t < 2; t++) {
      const texel = new Float32Array(4 * cells).fill(0.5);
      if (q) {
        for (let k = 0; k < cells; k++) {
          for (let c = 0; c < 4; c++)
            texel[4 * k + c] = q[(1 + 4 * t + c) * cells + k];
        }
      }
      gl.bindTexture(gl.TEXTURE_2D, this.linkTextures[t]);
      gl.texSubImage2D(
        gl.TEXTURE_2D,
        0,
        0,
        0,
        nx,
        ny,
        gl.RGBA,
        gl.FLOAT,
        texel
      );
    }
  }

  /**
   * A force density per cell (`2k`, `2k + 1`), added to the uniform force;
   * undefined for none.
   */
  setForceField(field: ArrayLike<number> | undefined) {
    const { gl, nx, ny } = this;
    this.hasForceField = field !== undefined;
    if (field === undefined) return;
    gl.bindTexture(gl.TEXTURE_2D, this.forceTexture);
    gl.texSubImage2D(
      gl.TEXTURE_2D,
      0,
      0,
      0,
      nx,
      ny,
      gl.RG,
      gl.FLOAT,
      Float32Array.from(field)
    );
  }

  /**
   * Partially saturated cells for moving solids (see `partiallySaturated` in
   * `d2q9.ts`): coverage, body number and solid velocity per cell, or
   * undefined for none.
   */
  setPartialSolids(
    psm:
      | {
          coverage: ArrayLike<number>;
          velocity: ArrayLike<number>;
          body: ArrayLike<number>;
          /** The cells with any coverage, `[x0, y0, x1, y1]`, if known. */
          box?: readonly [number, number, number, number];
        }
      | undefined
  ) {
    const { gl, nx, ny } = this;
    this.hasPsm = psm !== undefined;
    if (psm === undefined) return;
    // Only the solids, and where they were: the rest of the tank is clear
    // already, and sending all of it for a solid on a hundredth of it was
    // most of what a moving one cost.
    const box = psm.box ?? [0, 0, nx - 1, ny - 1];
    const was = this.psmBox;
    this.psmBox = box;
    const x0 = Math.min(box[0], was[0]);
    const y0 = Math.min(box[1], was[1]);
    const width = Math.max(box[2], was[2]) - x0 + 1;
    const height = Math.max(box[3], was[3]) - y0 + 1;
    if (!(width > 0 && height > 0)) return;
    if (this.psmTexel.length < 4 * width * height)
      this.psmTexel = new Float32Array(4 * width * height);
    const texel = this.psmTexel;
    let t = 0;
    for (let y = y0; y < y0 + height; y++)
      for (let k = y * nx + x0; k < y * nx + x0 + width; k++) {
        texel[t++] = psm.coverage[k];
        texel[t++] = psm.body[k];
        texel[t++] = psm.velocity[2 * k];
        texel[t++] = psm.velocity[2 * k + 1];
      }
    gl.bindTexture(gl.TEXTURE_2D, this.psmTexture);
    gl.texSubImage2D(
      gl.TEXTURE_2D,
      0,
      x0,
      y0,
      width,
      height,
      gl.RGBA,
      gl.FLOAT,
      texel
    );
  }

  /** Where the solids were last written; at first, everywhere. */
  private psmBox: readonly [number, number, number, number];
  private psmTexel = new Float32Array(0);

  /** An open velocity side's profile, one value per row. */
  setInlet(ux: ArrayLike<number>, uy: ArrayLike<number>) {
    const { gl } = this;
    const texel = new Float32Array(4 * this.ny);
    for (let y = 0; y < this.ny; y++) {
      texel[4 * y] = ux[y];
      texel[4 * y + 1] = uy[y];
    }
    gl.bindTexture(gl.TEXTURE_2D, this.inletTexture);
    gl.texSubImage2D(
      gl.TEXTURE_2D,
      0,
      0,
      0,
      this.ny,
      1,
      gl.RGBA,
      gl.FLOAT,
      texel
    );
  }

  setSponge(sponge: Sponge | undefined) {
    this.sponge = sponge;
  }

  /** Sets every cell to equilibrium at the density and velocity given. */
  initialize(
    at: (x: number, y: number) => { deltaRho?: number; ux: number; uy: number }
  ) {
    const cells = this.nx * this.ny;
    const populations = new Float32Array(Q * cells);
    const eq = new Array<number>(Q);
    for (let y = 0; y < this.ny; y++) {
      for (let x = 0; x < this.nx; x++) {
        const { deltaRho = 0, ux, uy } = at(x, y);
        shiftedEquilibrium(deltaRho, ux, uy, eq);
        const k = y * this.nx + x;
        for (let i = 0; i < Q; i++) populations[i * cells + k] = eq[i];
      }
    }
    this.setPopulations(populations);
  }

  /**
   * Uploads shifted populations, structure of arrays `i·N + k`. δρ goes beside
   * them, as each cell's sum, because a moving wall reads it before the first
   * collision has computed one.
   */
  setPopulations(populations: Float32Array) {
    const { gl, nx, ny } = this;
    const cells = nx * ny;
    const set = this.sets[this.current];
    for (let t = 0; t < 3; t++) {
      const texel = new Float32Array(4 * cells);
      for (let k = 0; k < cells; k++) {
        for (let c = 0; c < 4; c++) {
          const at = t * 4 + c;
          texel[k * 4 + c] =
            at < Q
              ? populations[slot(at) * cells + k] *
                (at < 8 ? this.populationScale : 1)
              : 0;
        }
        if (t === 2) {
          let sum = 0;
          for (let i = 0; i < Q; i++)
            sum = Math.fround(sum + populations[i * cells + k]);
          texel[k * 4 + 1] = sum;
        }
      }
      gl.bindTexture(gl.TEXTURE_2D, set.textures[t]);
      gl.texSubImage2D(
        gl.TEXTURE_2D,
        0,
        0,
        0,
        nx,
        ny,
        gl.RGBA,
        gl.FLOAT,
        texel
      );
    }
    this.steps = 0;
  }

  /** Gives a program everything it reads that is the same for every step. */
  private prepare({ program, at }: Pass) {
    const { gl } = this;
    gl.useProgram(program);
    gl.uniform2i(at("u_size"), this.nx, this.ny);
    gl.uniform1f(at("u_omega"), 1 / this.tau);
    gl.uniform1f(at("u_tau"), this.tau);
    gl.uniform1f(at("u_smagorinsky"), this.smagorinsky);
    gl.uniform2f(at("u_force"), this.force[0], this.force[1]);
    gl.uniform1i(at("u_hasSolid"), this.hasSolid ? 1 : 0);
    gl.uniform1i(at("u_hasLinks"), this.hasLinks ? 1 : 0);
    gl.uniform1i(at("u_hasForceField"), this.hasForceField ? 1 : 0);
    gl.uniform1f(at("u_forceScale"), this.forceScale);
    gl.uniform1i(at("u_hasPsm"), this.hasPsm ? 1 : 0);
    gl.uniform1f(at("u_inletScale"), this.inletScale);
    gl.uniform1f(at("u_layerWidth"), this.inletLayer?.width ?? 0);
    gl.uniform1f(at("u_layerMax"), this.inletLayer?.max ?? 0);
    gl.uniform1f(at("u_layerMeanRate"), this.inletLayer?.meanRate ?? 0);
    const specs = SIDES.map((side) => this.boundaries[side]);
    gl.uniform1iv(
      at("u_kind"),
      specs.map((s) => KIND_CODE[s.kind])
    );
    gl.uniform2fv(
      at("u_wallVelocity"),
      specs.flatMap((s) => [...(s.wallVelocity ?? [0, 0])])
    );
    gl.uniform1iv(
      at("u_regularize"),
      specs.map((s) => (isOpen(s) && s.regularize === true ? 1 : 0))
    );
    gl.uniform1fv(
      at("u_openDeltaRho"),
      specs.map((s) => s.deltaRho ?? 0)
    );
    gl.uniform1f(at("u_spongeWidth"), this.sponge?.width ?? 0);
    gl.uniform1f(at("u_spongeMax"), this.sponge?.max ?? 0);
    gl.uniform1f(at("u_spongeFollow"), this.sponge?.follow ?? 0);
    gl.uniform2f(
      at("u_spongeReference"),
      ...(this.sponge?.reference ?? ([0, 0] as const))
    );
    gl.uniform1fv(
      at("u_spongeEq"),
      shiftedEquilibrium(0, ...(this.sponge?.reference ?? [0, 0]))
    );
  }

  step(count = 1) {
    if (count < 1) return;
    const { gl } = this;
    const [open, edge] = this.passes;
    gl.viewport(0, 0, this.nx, this.ny);
    gl.disable(gl.BLEND);
    gl.disable(gl.DEPTH_TEST);
    gl.disable(gl.SCISSOR_TEST);
    gl.disable(gl.CULL_FACE);
    this.prepare(open);
    this.prepare(edge);
    const bind = (unit: number, texture: WebGLTexture) => {
      gl.activeTexture(gl.TEXTURE0 + unit);
      gl.bindTexture(gl.TEXTURE_2D, texture);
    };
    [
      this.solidTexture,
      this.inletTexture,
      ...this.linkTextures,
      this.forceTexture,
      this.psmTexture,
      this.edgeTexture,
    ].forEach((texture, i) => bind(4 + i, texture));
    for (let n = 0; n < count; n++) {
      const from = this.sets[this.current];
      const to = this.sets[1 - this.current];
      from.textures.forEach((texture, t) => bind(t, texture));
      gl.bindFramebuffer(gl.FRAMEBUFFER, to.framebuffer);
      gl.useProgram(open.program);
      gl.drawArrays(gl.TRIANGLES, 0, 3);
      gl.useProgram(edge.program);
      gl.drawArrays(gl.TRIANGLES, 0, 6 * this.edgeCount);
      this.current = 1 - this.current;
      this.steps++;
    }
    gl.bindFramebuffer(gl.FRAMEBUFFER, null);
  }

  /**
   * The same flow at `scale` times the lattice speed, relaxing with `tau`
   * from here on (`CpuD2Q9.rescale`): one pass, which leaves the step count
   * alone.
   */
  rescale(scale: number, tau: number) {
    const { gl } = this;
    this.rescaleProgram ??= kept(gl, VERTEX, this.withScale(RESCALE)).take();
    const program = this.rescaleProgram;
    gl.useProgram(program);
    gl.viewport(0, 0, this.nx, this.ny);
    gl.disable(gl.BLEND);
    const at = (name: string) => gl.getUniformLocation(program, name);
    const from = this.sets[this.current];
    const to = this.sets[1 - this.current];
    for (let t = 0; t < 3; t++) {
      gl.activeTexture(gl.TEXTURE0 + t);
      gl.bindTexture(gl.TEXTURE_2D, from.textures[t]);
      gl.uniform1i(at(`u_g${t}`), t);
    }
    gl.activeTexture(gl.TEXTURE3);
    gl.bindTexture(gl.TEXTURE_2D, this.solidTexture);
    gl.uniform1i(at("u_solid"), 3);
    gl.activeTexture(gl.TEXTURE4);
    gl.bindTexture(gl.TEXTURE_2D, from.textures[3]);
    gl.uniform1i(at("u_g3"), 4);
    gl.uniform1i(at("u_hasSolid"), this.hasSolid ? 1 : 0);
    gl.uniform1f(at("u_scale"), scale);
    gl.uniform1f(
      at("u_neqScale"),
      rescaleFactors(this.tau, tau, scale).neqScale
    );
    gl.bindFramebuffer(gl.FRAMEBUFFER, to.framebuffer);
    gl.drawArrays(gl.TRIANGLES, 0, 3);
    gl.bindFramebuffer(gl.FRAMEBUFFER, null);
    this.current = 1 - this.current;
    this.tau = tau;
  }

  /** The three textures holding the current state, for anything drawing it. */
  get textures(): readonly WebGLTexture[] {
    return this.sets[this.current].textures.slice(0, 3);
  }

  /**
   * Each cell's exchanged momentum at the last step (`2k`, `2k + 1`) and the
   * body it touched, for `bodyForce`. Waits for the GPU.
   */
  readForces(): { cellForce: Float32Array; cellBody: Uint8Array } {
    const { nx, ny } = this;
    const texel = this.readForceTexels(0, 0, nx, ny);
    const cells = nx * ny;
    const cellForce = new Float32Array(2 * cells);
    const cellBody = new Uint8Array(cells);
    for (let k = 0; k < cells; k++) {
      cellForce[2 * k] = texel[4 * k];
      cellForce[2 * k + 1] = texel[4 * k + 1];
      cellBody[k] = Math.round(texel[4 * k + 2]);
    }
    return { cellForce, cellBody };
  }

  /**
   * Each body's exchanged momentum at the last step, summed over a rectangle
   * of cells that contains it, without the rest share (see `bodyForce`).
   * Reading only the rectangle is what makes sampling a force every few steps
   * affordable: walls are thin, and the field around them is not needed.
   */
  sumForces(
    x: number,
    y: number,
    width: number,
    height: number
  ): Map<number, [number, number]> {
    return sumForceTexels(this.readForceTexels(x, y, width, height));
  }

  /**
   * Starts copying a rectangle of the force target ("forces") or the
   * macroscopic one ("macro") into a buffer, without waiting for the GPU.
   * `finishRead` collects it once the GPU has done every step queued before
   * it, typically by the next frame.
   *
   * The synchronous reads below stall the page's main thread until the GPU
   * has run every queued step. Measured on the live tab (300 × 120, two
   * solids), that stall was 78% of each frame's time; read this way, the
   * main thread never waits, and a sample arrives a frame late, labelled with
   * the step it was taken at.
   */
  beginRead(
    target: "forces" | "macro",
    x: number,
    y: number,
    width: number,
    height: number
  ): PendingRead {
    const { gl } = this;
    gl.bindFramebuffer(
      gl.READ_FRAMEBUFFER,
      this.sets[this.current].framebuffer
    );
    return this.beginPack(
      target === "forces" ? gl.COLOR_ATTACHMENT3 : gl.COLOR_ATTACHMENT2,
      [x, y, width, height]
    );
  }

  /** Begins reading a rectangle of the framebuffer bound for reading. */
  private beginPack(
    attachment: number,
    [x, y, width, height]: readonly [number, number, number, number]
  ): PendingRead {
    const { gl } = this;
    const buffer = this.takeBuffer(16 * width * height);
    gl.readBuffer(attachment);
    gl.readPixels(x, y, width, height, gl.RGBA, gl.FLOAT, 0);
    gl.bindFramebuffer(gl.FRAMEBUFFER, null);
    gl.bindBuffer(gl.PIXEL_PACK_BUFFER, null);
    const sync = gl.fenceSync(gl.SYNC_GPU_COMMANDS_COMPLETE, 0)!;
    gl.flush();
    return { step: this.steps, width, height, buffer, sync };
  }

  /**
   * Begins reading the flow a block of cells at a time (`VIEW`), `block` cells
   * across, with velocities times `unit`. Collected like any other read.
   */
  beginView(block: number, unit: number): PendingRead {
    const { gl } = this;
    this.viewPass ??= this.createViewPass();
    const { program, at, texture, framebuffer } = this.viewPass;
    const width = Math.ceil(this.nx / block);
    const height = Math.ceil(this.ny / block);
    const bind = (unit: number, source: WebGLTexture) => {
      gl.activeTexture(gl.TEXTURE0 + unit);
      gl.bindTexture(gl.TEXTURE_2D, source);
    };
    bind(0, this.sets[this.current].textures[2]);
    bind(1, this.solidTexture);
    bind(2, this.psmTexture);
    gl.useProgram(program);
    gl.uniform1i(at("u_hasSolid"), this.hasSolid ? 1 : 0);
    gl.uniform1i(at("u_hasPsm"), this.hasPsm ? 1 : 0);
    gl.uniform2i(at("u_size"), this.nx, this.ny);
    gl.uniform1i(at("u_block"), block);
    gl.uniform1f(at("u_unit"), unit);
    if (this.viewPass.width !== width || this.viewPass.height !== height) {
      this.viewPass.width = width;
      this.viewPass.height = height;
      bind(3, texture);
      gl.texImage2D(
        gl.TEXTURE_2D,
        0,
        gl.RGBA32F,
        width,
        height,
        0,
        gl.RGBA,
        gl.FLOAT,
        null
      );
    }
    gl.bindFramebuffer(gl.FRAMEBUFFER, framebuffer);
    gl.viewport(0, 0, width, height);
    gl.disable(gl.BLEND);
    gl.disable(gl.DEPTH_TEST);
    gl.disable(gl.SCISSOR_TEST);
    gl.disable(gl.CULL_FACE);
    gl.drawArrays(gl.TRIANGLES, 0, 3);
    return this.beginPack(gl.COLOR_ATTACHMENT0, [0, 0, width, height]);
  }

  private viewPass?: Pass & {
    texture: WebGLTexture;
    framebuffer: WebGLFramebuffer;
    width: number;
    height: number;
  };

  private createViewPass() {
    const { gl } = this;
    const program = kept(gl, VERTEX, VIEW).take();
    const at = (name: string) => gl.getUniformLocation(program, name);
    gl.useProgram(program);
    ["u_macro", "u_solid", "u_psm"].forEach((name, unit) =>
      gl.uniform1i(at(name), unit)
    );
    const texture = gl.createTexture();
    gl.activeTexture(gl.TEXTURE3);
    gl.bindTexture(gl.TEXTURE_2D, texture);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.NEAREST);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.NEAREST);
    const framebuffer = gl.createFramebuffer();
    gl.bindFramebuffer(gl.FRAMEBUFFER, framebuffer);
    gl.framebufferTexture2D(
      gl.FRAMEBUFFER,
      gl.COLOR_ATTACHMENT0,
      gl.TEXTURE_2D,
      texture,
      0
    );
    return { program, at, texture, framebuffer, width: 0, height: 0 };
  }

  /**
   * A read's texels if the GPU has finished it, or undefined if it has not
   * yet. A finished read is released; call this until it returns texels, or
   * `cancelRead`. They go into `into` if it is the right length: a read every
   * frame that made its own array gave the collector a megabyte a frame.
   */
  finishRead(read: PendingRead, into?: Float32Array): Float32Array | undefined {
    const { gl } = this;
    if (gl.clientWaitSync(read.sync, 0, 0) === gl.TIMEOUT_EXPIRED)
      return undefined;
    const length = 4 * read.width * read.height;
    const texel = into?.length === length ? into : new Float32Array(length);
    gl.bindBuffer(gl.PIXEL_PACK_BUFFER, read.buffer);
    gl.getBufferSubData(gl.PIXEL_PACK_BUFFER, 0, texel);
    gl.bindBuffer(gl.PIXEL_PACK_BUFFER, null);
    this.cancelRead(read);
    return texel;
  }

  cancelRead(read: PendingRead) {
    this.gl.deleteSync(read.sync);
    const bytes = 16 * read.width * read.height;
    // Kept for the next read of its size, which is nearly always the next.
    if (this.spareBuffers.length < SPARE_BUFFERS)
      this.spareBuffers.push({ buffer: read.buffer, bytes });
    else this.gl.deleteBuffer(read.buffer);
  }

  private readonly spareBuffers: { buffer: WebGLBuffer; bytes: number }[] = [];

  /** A pixel buffer of a size, bound: one read before if there is one. */
  private takeBuffer(bytes: number): WebGLBuffer {
    const { gl } = this;
    const at = this.spareBuffers.findIndex((spare) => spare.bytes === bytes);
    if (at >= 0) {
      const [{ buffer }] = this.spareBuffers.splice(at, 1);
      gl.bindBuffer(gl.PIXEL_PACK_BUFFER, buffer);
      return buffer;
    }
    const buffer = gl.createBuffer();
    gl.bindBuffer(gl.PIXEL_PACK_BUFFER, buffer);
    gl.bufferData(gl.PIXEL_PACK_BUFFER, bytes, gl.STREAM_READ);
    return buffer;
  }

  /**
   * The inlet layer's row means, from the force target's last channel at the
   * two open columns (`[left rows…, right rows…]`), and back: for carrying a
   * running flow into a lattice stored another way.
   */
  readInletMeans(): Float32Array {
    const { nx, ny } = this;
    const out = new Float32Array(2 * ny);
    for (const [side, x] of [
      [0, 0],
      [1, nx - 1],
    ] as const) {
      const texel = this.readForceTexels(x, 0, 1, ny);
      for (let y = 0; y < ny; y++) out[side * ny + y] = texel[4 * y + 3];
    }
    return out;
  }

  writeInletMeans(means: Float32Array) {
    const { gl, nx, ny } = this;
    const set = this.sets[this.current];
    gl.bindTexture(gl.TEXTURE_2D, set.textures[3]);
    for (const [side, x] of [
      [0, 0],
      [1, nx - 1],
    ] as const) {
      const texel = new Float32Array(4 * ny);
      for (let y = 0; y < ny; y++) texel[4 * y + 3] = means[side * ny + y];
      gl.texSubImage2D(gl.TEXTURE_2D, 0, x, 0, 1, ny, gl.RGBA, gl.FLOAT, texel);
    }
    gl.bindTexture(gl.TEXTURE_2D, null);
  }

  private readForceTexels(x: number, y: number, width: number, height: number) {
    const { gl } = this;
    const texel = new Float32Array(4 * width * height);
    gl.bindFramebuffer(
      gl.READ_FRAMEBUFFER,
      this.sets[this.current].framebuffer
    );
    gl.readBuffer(gl.COLOR_ATTACHMENT3);
    gl.readPixels(x, y, width, height, gl.RGBA, gl.FLOAT, texel);
    gl.bindFramebuffer(gl.READ_FRAMEBUFFER, null);
    return texel;
  }

  /**
   * δρ, ux and uy at the last collision, `k`, without the populations: what a
   * stability or Mach check needs, at a third of the read.
   */
  readMacro(): { deltaRho: Float32Array; ux: Float32Array; uy: Float32Array } {
    const { gl, nx, ny } = this;
    const cells = nx * ny;
    const texel = new Float32Array(4 * cells);
    gl.bindFramebuffer(
      gl.READ_FRAMEBUFFER,
      this.sets[this.current].framebuffer
    );
    gl.readBuffer(gl.COLOR_ATTACHMENT2);
    gl.readPixels(0, 0, nx, ny, gl.RGBA, gl.FLOAT, texel);
    gl.bindFramebuffer(gl.READ_FRAMEBUFFER, null);
    return macroFromTexels(texel);
  }

  /**
   * Reads everything back: the shifted populations as `i·N + k`, and δρ, ux
   * and uy at the last collision. Slow, because it waits for the GPU; for
   * tests and measurements, not for drawing.
   */
  read(): {
    populations: Float32Array;
    deltaRho: Float32Array;
    ux: Float32Array;
    uy: Float32Array;
  } {
    const { gl, nx, ny } = this;
    const cells = nx * ny;
    const set = this.sets[this.current];
    const populations = new Float32Array(Q * cells);
    const deltaRho = new Float32Array(cells);
    const ux = new Float32Array(cells);
    const uy = new Float32Array(cells);
    const texel = new Float32Array(4 * cells);
    gl.bindFramebuffer(gl.READ_FRAMEBUFFER, set.framebuffer);
    for (let t = 0; t < 3; t++) {
      gl.readBuffer(gl.COLOR_ATTACHMENT0 + t);
      gl.readPixels(0, 0, nx, ny, gl.RGBA, gl.FLOAT, texel);
      for (let k = 0; k < cells; k++) {
        for (let c = 0; c < 4; c++) {
          const at = t * 4 + c;
          if (at < Q)
            populations[slot(at) * cells + k] =
              texel[k * 4 + c] / (at < 8 ? this.populationScale : 1);
        }
        if (t === 2) {
          deltaRho[k] = texel[k * 4 + 1];
          ux[k] = texel[k * 4 + 2];
          uy[k] = texel[k * 4 + 3];
        }
      }
    }
    gl.bindFramebuffer(gl.READ_FRAMEBUFFER, null);
    return { populations, deltaRho, ux, uy };
  }

  dispose() {
    const { gl } = this;
    for (const set of this.sets) {
      for (const texture of set.textures) gl.deleteTexture(texture);
      gl.deleteFramebuffer(set.framebuffer);
    }
    gl.deleteTexture(this.solidTexture);
    gl.deleteTexture(this.inletTexture);
    for (const texture of this.linkTextures) gl.deleteTexture(texture);
    gl.deleteTexture(this.forceTexture);
    gl.deleteTexture(this.psmTexture);
    gl.deleteTexture(this.edgeTexture);
    for (const { buffer } of this.spareBuffers) gl.deleteBuffer(buffer);
    this.spareBuffers.length = 0;
    if (this.viewPass !== undefined) {
      gl.deleteTexture(this.viewPass.texture);
      gl.deleteFramebuffer(this.viewPass.framebuffer);
      this.viewPass = undefined;
    }
  }
}

/**
 * The programs a context has compiled. The step's two took a second, and a
 * lattice is built afresh at every restart, and twice at the first start; so
 * they stay until the context goes, which takes them with it.
 */
const programs = new WeakMap<
  WebGL2RenderingContext,
  Map<string, { take: () => WebGLProgram }>
>();

function kept(
  gl: WebGL2RenderingContext,
  vertex: string,
  fragment: string
): { take: () => WebGLProgram } {
  let known = programs.get(gl);
  if (known === undefined) programs.set(gl, (known = new Map()));
  const key = vertex + fragment;
  let entry = known.get(key);
  if (entry === undefined) {
    const link = startLink(
      gl,
      vertex,
      fragment,
      (log) => new Error(`The fluid's shader could not be compiled: ${log}`)
    );
    let program: WebGLProgram | undefined;
    entry = { take: () => (program ??= link.take()) };
    known.set(key, entry);
  }
  return entry;
}

export function link(
  gl: WebGL2RenderingContext,
  vertexSource: string,
  fragmentSource: string
): WebGLProgram {
  const compile = (type: number, source: string) => {
    const shader = gl.createShader(type)!;
    gl.shaderSource(shader, source);
    gl.compileShader(shader);
    if (!gl.getShaderParameter(shader, gl.COMPILE_STATUS)) {
      const log = gl.getShaderInfoLog(shader);
      gl.deleteShader(shader);
      throw new Error(`Lattice shader failed to compile: ${log}`);
    }
    return shader;
  };
  const vertex = compile(gl.VERTEX_SHADER, vertexSource);
  const fragment = compile(gl.FRAGMENT_SHADER, fragmentSource);
  const program = gl.createProgram();
  gl.attachShader(program, vertex);
  gl.attachShader(program, fragment);
  gl.linkProgram(program);
  gl.deleteShader(vertex);
  gl.deleteShader(fragment);
  if (!gl.getProgramParameter(program, gl.LINK_STATUS)) {
    throw new Error(
      `Lattice shader failed to link: ${gl.getProgramInfoLog(program)}`
    );
  }
  return program;
}

const withScale = (source: string, storage: PopulationStorage) =>
  source.replace(
    "__POP_SCALE__",
    storage === "fp16s" ? `${FP16S_SCALE}.0` : "1.0"
  );

/** The step's program: one for cells with nothing near, one for the rest. */
const stepFragment = (openOnly: number, collision: Collision | undefined) =>
  STEP.replace("__OPEN_ONLY__", String(openOnly)).replace(
    "__CENTRAL__",
    collision === "central" ? "1" : "0"
  );

let warmed = false;
/**
 * Has the browser compile what a fluid starts with, before one is asked for.
 * It keeps what it has compiled, so the start itself need not wait: the step
 * near walls alone held the page for 0.7 s.
 */
export function warmUp() {
  if (warmed) return;
  warmed = true;
  const gl = document.createElement("canvas").getContext("webgl2");
  if (!gl) return;
  const links = [[VERTEX, 1] as const, [EDGE_VERTEX, 0] as const].map(
    ([vertex, openOnly]) =>
      startLink(
        gl,
        vertex,
        withScale(stepFragment(openOnly, "central"), "fp32"),
        (log) => new Error(log)
      )
  );
  const look = () => {
    if (!links.every((link) => link.done)) {
      setTimeout(look, 100);
      return;
    }
    for (const link of links) link.cancel();
    gl.getExtension("WEBGL_lose_context")?.loseContext();
  };
  setTimeout(look, 100);
}

/** A lattice on a context of its own, as the verification tests use. */
export function createStandaloneLattice(options: GpuLatticeOptions): {
  lattice: GpuD2Q9;
  release: () => void;
} {
  const canvas = document.createElement("canvas");
  canvas.width = 1;
  canvas.height = 1;
  const gl = canvas.getContext("webgl2", { antialias: false });
  if (gl === null) throw new Error("This browser has no WebGL2.");
  const lattice = new GpuD2Q9(gl, options);
  return {
    lattice,
    release: () => {
      lattice.dispose();
      gl.getExtension("WEBGL_lose_context")?.loseContext();
    },
  };
}
