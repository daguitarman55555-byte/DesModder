// Water in a box, in three dimensions, on the graphics card (WebGPU).
//
// Particles carry the water and a staggered grid makes it incompressible
// (FLIP with affine particles). In a step: particles to grid, gravity, the
// pressure that leaves no cell gaining or losing water, grid back to
// particles, particles move. Metres, seconds; y is up.
//
// A cell is water where it is more than half full. What is thinner than that
// (a drop, a splash) falls freely, as it should. The pressure is nought at the
// surface itself, found between two cell centres from how full they are, and
// not at the nearest cell centre, or still water would show the grid's steps.
//
// There can be several liquids: a particle bears the number of its own, a cell
// has the density and the thickness of what is in it, and a face gives way to
// a push by one over the density there. Those that do not mix part again, as
// drops would. (As in ../water/gpu-flip.js, where it is told in full.)

import { Order } from "./order.js";
import { SURFACE } from "./equation.js";

/** The most liquids at once, and the most points of a stroke that pours one. */
export const KINDS = 8;
const POINTS = 8;
/** Spreading less than this, in cells squared a step, a liquid rubs less than
 * the grid itself does. */
const THIN = 3e-4;
/** What may be left of the rubbing to be done, squared. */
const LEFT = "1e-6";
/** Numbers a node has in `acc`: with several liquids, what a cell holds too. */
export const STRIDE = { plain: 7, mixed: 16 };
/** Liquids that do not mix part in drops this wide, metres. */
const DROP = 0.003;
/**
 * The longest step, by g dt^2 over a cell: at twice it, waves slowly grew. And
 * how many cells the fastest water may go in one.
 */
const LONGEST = 0.0436;
const CELLS_A_STEP = 1.2;
/** Water this fast somewhere, metres a second, is not calm. */
const STIRRED = 1;
/** A tank of more corners than this has its steps sent off in parts, and so many
 * rounds of rubbing in one. */
const LARGE = 500000;
const ROUNDS = 6;
/** Steps from one lot of particles put in order to the next. */
const LOT_EVERY = 4;
/** What it may gain on the last word of how fast it is, seconds of falling. */
const SINCE = 0.05;
/** The part of the tank that can be filled: past this nothing could move. */
const MOST = 0.85;

const WGSL = (solid, mixed) => /* wgsl */ `
const MIXED = ${mixed};
const STRIDE = ${mixed ? STRIDE.mixed : STRIDE.plain}u;
struct U {
  n: vec3<i32>, count: u32,
  h: f32, dt: f32, g: f32, flip: f32,
  ball: vec4<f32>,          // centre and radius; radius 0 for none
  drift: vec4<f32>,         // its velocity; the root of how large the tank stands for
  omega: f32, even: f32, time: f32,
  thick: f32,               // viscosity / density x dt / h^2
  brush: vec4<f32>,         // how wide, which liquid, points; the most particles
  line: array<vec4<f32>, ${POINTS}>, // where it goes
  // A liquid's density over water's, the logarithm of its viscosity x dt / h^2
  // over water's density, its sort, and thick as above.
  kinds: array<vec4<f32>, ${KINDS}>,
};
struct P { x: vec4<f32>, v: vec4<f32>, a: vec4<f32>, b: vec4<f32>, c: vec4<f32> };
@group(0) @binding(0) var<uniform> u: U;
@group(0) @binding(1) var<storage, read_write> part: array<P>;
@group(0) @binding(2) var<storage, read_write> acc: array<atomic<i32>>;
@group(0) @binding(3) var<storage, read_write> vel: array<vec4<f32>>; // w: how each came to be known
@group(0) @binding(4) var<storage, read_write> old: array<vec4<f32>>;
@group(0) @binding(5) var<storage, read_write> face: array<vec4<f32>>; // how open the three lower faces are; 1 / diagonal
@group(0) @binding(6) var<storage, read_write> cell: array<vec4<f32>>; // right side, how full, whether water
@group(0) @binding(7) var<storage, read_write> pres: array<f32>;
@group(0) @binding(8) var<storage, read_write> fine: array<atomic<i32>>;

const FIX = 524288.0;
// No water of the tank's comes to this, even falling its whole height on Jupiter.
// Squeezed between two solids that shut it in, it has nowhere to go, and no
// pressure is enough.
const SPURT = 8.0;
const PER = 8.0; // particles in a full cell
fn id(c: vec3<i32>) -> u32 { let s = u.n + 1; return u32(c.x + s.x * (c.y + s.y * c.z)); }
fn corner(k: i32) -> vec3<i32> { return vec3<i32>(k & 1, (k >> 1) & 1, k >> 2); }
fn axis(a: i32) -> vec3<i32> { return vec3<i32>(i32(a == 0), i32(a == 1), i32(a == 2)); }
fn shift(a: i32) -> vec3<f32> { return vec3<f32>(0.5) - 0.5 * vec3<f32>(axis(a)); }
fn within(c: vec3<i32>) -> bool { return all(c >= vec3<i32>(0)) && all(c < u.n); }
fn node(c: vec3<i32>, a: i32) -> vec3<i32> { return clamp(c, vec3<i32>(0), u.n - 1 + axis(a)); }
// Of several liquids, in acc: a cell's density, viscosity and sort in 10 to 12,
// and in 13 to 15 one over the density at its three lower faces, by which the
// openings in face are multiplied already.
fn more(i: u32, k: u32) -> f32 { return bitcast<f32>(atomicLoad(&acc[STRIDE * i + k])); }
fn gives(i: u32, a: i32) -> f32 { if (!MIXED) { return 1.0; } return more(i, 13u + u32(a)); }
fn open_(i: u32, a: i32) -> f32 { return face[i][a] / gives(i, a); }
fn heavy(i: u32) -> f32 { if (!MIXED) { return 1.0; } return more(i, 10u); }
fn viscous(i: u32) -> f32 { if (!MIXED) { return u.thick; } return more(i, 11u); }
fn share(f: vec3<f32>, o: vec3<i32>) -> vec3<f32> { return select(1.0 - f, f, o == vec3<i32>(1)); }
${SURFACE(solid)}
// What is nearest, the ball or the graph, \`ago\` seconds before this step ends.
fn solid(x: vec3<f32>, ago: f32) -> vec4<f32> {
  let s = surface(x, u.time - ago);
  if (u.ball.w <= 0.0) { return s; }
  let q = x - u.ball.xyz + ago * u.drift.xyz;
  let r = max(length(q), 1e-6);
  if (r - u.ball.w > s.w) { return s; }
  return vec4<f32>(q / r, r - u.ball.w);
}
// How fast the solid nearest to here moves. A graph's points only go up and
// down; of other surfaces only the way out is known.
fn moves(x: vec3<f32>, s: vec4<f32>) -> vec3<f32> {
  if (u.ball.w > 0.0 && distance(x, u.ball.xyz) - u.ball.w <= s.w + 1e-6) { return u.drift.xyz; }
  let rate = (level(x, u.time - u.dt) - level(x, u.time)) / u.dt;
  ${solid?.graph ? "return vec3<f32>(0.0, rate, 0.0);" : "return clamp(rate * s.w / select(level(x, u.time), 1e-9, abs(level(x, u.time)) < 1e-9), -3.0, 3.0) * s.xyz;"}
}
// The open part of a face a plane cuts, with the plane's lean along its sides.
fn cut(d: f32, one: f32, two: f32) -> f32 {
  let a = max(max(abs(one), abs(two)), 1e-4);
  let b = max(min(abs(one), abs(two)), 1e-5);
  let q = d / u.h;
  let top = 0.5 * (a + b);
  if (abs(q) >= top) { return f32(q > 0.0); }
  if (abs(q) <= 0.5 * (a - b)) { return 0.5 + q / a; }
  let tail = (top - abs(q)) * (top - abs(q)) / (2.0 * a * b);
  return select(tail, 1.0 - tail, q > 0.0);
}
// The part a cell's particles can come from: they count from a cell away.
fn within1(s: vec4<f32>) -> f32 {
  let q = clamp(s.w / u.h, -1.0, 1.0);
  return select(1.0 - 0.5 * (1.0 - q) * (1.0 - q), 0.5 * (1.0 + q) * (1.0 + q), q < 0.0);
}

@compute @workgroup_size(256) fn wipe(@builtin(global_invocation_id) g: vec3<u32>) {
  let i = g.x + g.y * 65535u * 256u;
  if (i < arrayLength(&acc)) { atomicStore(&acc[i], 0); }
}
@compute @workgroup_size(256) fn wipeFine(@builtin(global_invocation_id) g: vec3<u32>) {
  let i = g.x + g.y * 65535u * 256u;
  if (i < arrayLength(&fine)) { atomicStore(&fine[i], 0); }
}

@compute @workgroup_size(64) fn toGrid(@builtin(global_invocation_id) g: vec3<u32>) {
  if (g.x >= u.count) { return; }
  let q = part[g.x];
  let x = q.x.xyz / u.h;
  // What goes to the grid is momentum over mass.
  let kind = u.kinds[u32(q.v.w)];
  let weighs = select(1.0, kind.x, MIXED);
  let differs = kind.xyz - u.kinds[0].xyz;
  for (var a = 0; a < 3; a++) {
    let at = x - shift(a);
    let b = vec3<i32>(floor(at));
    let f = fract(at);
    var lean = q.a.xyz;
    if (a == 1) { lean = q.b.xyz; } else if (a == 2) { lean = q.c.xyz; }
    for (var k = 0; k < 8; k++) {
      let o = corner(k);
      let s = share(f, o);
      let w = s.x * s.y * s.z * weighs;
      let i = STRIDE * id(node(b + o, a));
      let m = q.v[a] + dot(lean, (vec3<f32>(o) - f) * u.h);
      atomicAdd(&acc[i + u32(a)], i32(round(w * m * FIX)));
      atomicAdd(&acc[i + 3u + u32(a)], i32(round(w * FIX)));
    }
  }
  let at = x - 0.5;
  let b = vec3<i32>(floor(at));
  let f = fract(at);
  for (var k = 0; k < 8; k++) {
    let o = corner(k);
    let s = share(f, o);
    let i = STRIDE * id(clamp(b + o, vec3<i32>(0), u.n - 1));
    let w = s.x * s.y * s.z * FIX;
    atomicAdd(&acc[i + 6u], i32(round(w)));
    // By how much each differs from the first liquid, which most of it is.
    if (MIXED) { for (var m = 0; m < 3; m++) { if (differs[m] != 0.0) { atomicAdd(&acc[i + 7u + u32(m)], i32(round(w * differs[m]))); } } }
  }
}

@compute @workgroup_size(4, 4, 4) fn grid(@builtin(global_invocation_id) g: vec3<u32>) {
  let c = vec3<i32>(g);
  if (any(c > u.n)) { return; }
  let i = id(c);
  var v = vec3<f32>(0.0);
  var known = 0u;
  var open = vec3<f32>(0.0);
  for (var a = 0; a < 3; a++) {
    let w = f32(atomicLoad(&acc[STRIDE * i + 3u + u32(a)]));
    if (w > 0.0) { v[a] = f32(atomicLoad(&acc[STRIDE * i + u32(a)])) / w; known |= 1u << u32(2 * a); }
    if (c[a] > 0 && c[a] < u.n[a]) {
      let s = solid((vec3<f32>(c) + shift(a)) * u.h, 0.0);
      open[a] = cut(s.w, s[(a + 1) % 3], s[(a + 2) % 3]);
      if (open[a] < 0.02) { open[a] = 0.0; }
    }
  }
  old[i] = vec4<f32>(v, 0.0);
  v.y -= u.g * u.dt;
  for (var a = 0; a < 3; a++) { if (c[a] == 0 || c[a] == u.n[a]) { v[a] = 0.0; known |= 1u << u32(2 * a); }
    // Nothing flows through a shut face; it takes after the water beside it.
    else if (open[a] == 0.0) { known &= ~(3u << u32(2 * a)); } }
  vel[i] = vec4<f32>(v, f32(known));
  face[i] = vec4<f32>(open, 0.0);
  var full = 0.0;
  if (within(c)) {
    let s = solid((vec3<f32>(c) + 0.5) * u.h, 0.0);
    if (s.w > -0.9 * u.h) { full = f32(atomicLoad(&acc[STRIDE * i + 6u])) / (FIX * PER * max(within1(s), 0.3)); }
  }
  cell[i] = vec4<f32>(0.0, full, f32(full > 0.5), 0.0);
}

// The open corner of a cell beside a solid often holds no particle. As air it
// would have no pressure, and still water would stream into it: it is water
// where most of its opening is to water.
@compute @workgroup_size(4, 4, 4) fn corners(@builtin(global_invocation_id) g: vec3<u32>) {
  let c = vec3<i32>(g);
  if (!within(c)) { return; }
  let i = id(c);
  if (cell[i].z > 0.5 || solid((vec3<f32>(c) + 0.5) * u.h, 0.0).w > 0.0) { return; }
  var all_ = 0.0;
  var wet = 0.0;
  for (var a = 0; a < 3; a++) {
    for (var s = 0; s < 2; s++) {
      let w = face[id(c + s * axis(a))][a];
      if (w <= 0.0) { continue; }
      all_ += w;
      wet += w * cell[id(c + (2 * s - 1) * axis(a))].z;
    }
  }
  if (all_ > 0.0 && wet > 0.5 * all_) { cell[i].w = 1.0; }
}
@compute @workgroup_size(4, 4, 4) fn fillCorners(@builtin(global_invocation_id) g: vec3<u32>) {
  let c = vec3<i32>(g);
  if (!within(c)) { return; }
  let i = id(c);
  if (cell[i].w > 0.5) { cell[i] = vec4<f32>(0.0, 1.0, 1.0, 0.0); }
}

// Several liquids: what a cell holds of them. Thicknesses mix by their
// logarithms. A cell with next to nothing in it asks round it.
fn holds(c: vec3<i32>) -> vec4<f32> {
  if (!within(c)) { return vec4<f32>(0.0); }
  let i = STRIDE * id(c) + 6u;
  if (atomicLoad(&acc[i]) == 0) { return vec4<f32>(0.0); }
  return vec4<f32>(f32(atomicLoad(&acc[i])), f32(atomicLoad(&acc[i + 1u])), f32(atomicLoad(&acc[i + 2u])), f32(atomicLoad(&acc[i + 3u])));
}
@compute @workgroup_size(4, 4, 4) fn blend(@builtin(global_invocation_id) g: vec3<u32>) {
  let c = vec3<i32>(g);
  if (any(c > u.n)) { return; }
  var m = holds(c);
  if (m.x < 0.05 * FIX) {
    for (var k = 0; k < 27; k++) { m += holds(c + vec3<i32>(k % 3, (k / 3) % 3, k / 9) - 1); }
  }
  let q = select(vec3<f32>(1.0, -14.0, 1.0), u.kinds[0].xyz + m.yzw / max(m.x, 1.0), m.x > 0.0);
  let i = STRIDE * id(c);
  atomicStore(&acc[i + 10u], bitcast<i32>(q.x));
  atomicStore(&acc[i + 11u], bitcast<i32>(exp(q.y)));
  atomicStore(&acc[i + 12u], bitcast<i32>(q.z));
}
// How far a push moves what is at a face: one over what it weighs there, the
// mean of the two sides, or that of the one with liquid.
@compute @workgroup_size(4, 4, 4) fn weigh(@builtin(global_invocation_id) g: vec3<u32>) {
  let c = vec3<i32>(g);
  if (any(c > u.n)) { return; }
  let i = id(c);
  for (var a = 0; a < 3; a++) {
    var push = 1.0;
    if (all(c < u.n + axis(a)) && c[a] > 0) {
      let m = id(c - axis(a));
      let here = c[a] < u.n[a] && cell[i].z > 0.5;
      let there = cell[m].z > 0.5;
      if (here && there) { push = 2.0 / (heavy(i) + heavy(m)); }
      else if (here) { push = 1.0 / heavy(i); }
      else if (there) { push = 1.0 / heavy(m); }
    }
    atomicStore(&acc[STRIDE * i + 13u + u32(a)], bitcast<i32>(push));
    face[i][a] *= push;
  }
}

// How far from a water cell to the surface, as a part of the way to the next.
// Under a flat surface x above the wet centre the two read 1 - (1 - x)^2 / 2
// and x^2 / 2, so together they give x itself; a line drawn between them would
// be a quarter out, one way low in a cell and the other way high in it.
fn reach(wet: f32, dry: f32) -> f32 { return clamp(min(wet, 1.0) + dry - 0.5, 0.1, 1.0); }

fn hangs(c: vec3<i32>) -> bool {
  for (var y = c.y - 1; y >= 0; y--) {
    let above = id(vec3<i32>(c.x, y + 1, c.z));
    if (open_(above, 1) < 0.5) { return false; }
    if (cell[id(vec3<i32>(c.x, y, c.z))].z < 0.5) { return true; }
  }
  return false;
}
@compute @workgroup_size(4, 4, 4) fn balance(@builtin(global_invocation_id) g: vec3<u32>) {
  let c = vec3<i32>(g);
  if (!within(c)) { return; }
  let i = id(c);
  if (cell[i].z < 0.5) { pres[i] = 0.0; return; }
  var diagonal = 0.0;
  var out = 0.0;
  var surface = false;
  // The solid's skin in the cell, from what it shuts of the faces: what it
  // sweeps as it moves, the water has to leave.
  var skin = vec3<f32>(0.0);
  for (var a = 0; a < 3; a++) {
    let e = axis(a);
    for (var s = 0; s < 2; s++) {
      let f = id(c + s * e);
      let w = face[f][a];
      let away = f32(2 * s - 1);
      let free_ = open_(f, a);
      out += away * free_ * vel[f][a];
      if (c[a] + s > 0 && c[a] + s < u.n[a]) { skin[a] += away * (1.0 - free_); }
      if (w > 0.0) {
        let m = id(c + (2 * s - 1) * e);
        if (cell[m].z > 0.5) { diagonal += w; } else { diagonal += w / reach(cell[i].y, cell[m].y); surface = true; }
      }
    }
  }
  if (any(skin != vec3<f32>(0.0))) {
    let x = (vec3<f32>(c) + 0.5) * u.h;
    out += dot(skin, moves(x, solid(x, 0.0)));
  }
  cell[i].x = -(u.h / u.dt) * out;
  cell[i].w = u.even * clamp(cell[i].y - 1.0, select(-0.5, 0.0, surface || face[i].w < 0.0), 0.5);
  old[i].w = 0.0;
  // Water lets go of the tank's roof, and of a solid's underside where it hangs
  // there over air: nothing holds it up. Under a solid it stands beneath it is
  // held by the air's weight. Such a cell is told by a sign, and never pulls.
  let roof = !surface && (c.y == u.n.y - 1 || (open_(id(c + axis(1)), 1) < 0.5 && hangs(c)));
  face[i].w = select(0.0, select(1.0, -1.0, roof) / diagonal, diagonal > 1e-4);
}

override SHADE: i32 = 0;
override AFTER: bool = false; // what is to be added to the pressure there was
override ROUND: u32 = 1u;
@compute @workgroup_size(8, 8, 4) fn press(@builtin(global_invocation_id) g: vec3<u32>) {
  var c = vec3<i32>(i32(g.x) * 2, i32(g.y), i32(g.z));
  c.x += (c.y + c.z + SHADE) & 1;
  if (!within(c)) { return; }
  let i = id(c);
  if (cell[i].z < 0.5) { return; }
  let s = u.n + 1;
  let r = i + 1u; let t = i + u32(s.x); let k = i + u32(s.x * s.y);
  var sum = cell[i].x;
  let lo = face[i].xyz;
  if (lo.x > 0.0) { sum += lo.x * pres[i - 1u]; }
  if (lo.y > 0.0) { sum += lo.y * pres[i - u32(s.x)]; }
  if (lo.z > 0.0) { sum += lo.z * pres[i - u32(s.x * s.y)]; }
  sum += face[r].x * pres[r] + face[t].y * pres[t] + face[k].z * pres[k];
  let p = mix(pres[i], sum * abs(face[i].w), u.omega);
  let least = select(0.0, -bitcast<f32>(atomicLoad(&acc[STRIDE * i + 3u])), AFTER);
  pres[i] = select(p, max(p, least), face[i].w < 0.0);
}

@compute @workgroup_size(4, 4, 4) fn project(@builtin(global_invocation_id) g: vec3<u32>) {
  let c = vec3<i32>(g);
  if (any(c > u.n)) { return; }
  let i = id(c);
  for (var a = 0; a < 3; a++) {
    if (c[a] == 0 || c[a] == u.n[a] || any(c >= u.n + axis(a))) { continue; }
    let w = face[i][a];
    let m = id(c - axis(a));
    let here = cell[i].z > 0.5;
    let there = cell[m].z > 0.5;
    if (w > 0.0 && (here || there)) {
      var slope = pres[i] - pres[m];
      if (here && !there) { slope = pres[i] / reach(cell[i].y, cell[m].y); }
      if (there && !here) { slope = -pres[m] / reach(cell[m].y, cell[i].y); }
      vel[i][a] = clamp(vel[i][a] - u.dt / u.h * slope * gives(i, a), -SPURT, SPURT);
    }
  }
}

// Thick liquids. The stress is 2 nu D, D the rate at which the liquid is
// stretched, over the liquid only: so none on the surface, where nothing
// pulls, and a blob in the air turns without being braked. What touches a
// solid goes with it. Solved as it will be at the end of the step, and after
// the pressure, or gravity itself would be sheared by the walls (the form is
// Batty and Bridson's of 2008; how full a cell is, is taken as all or nothing).
//
// Kept meanwhile: the speeds before in acc 0 to 2, the pressure in acc 3, how
// far each face is from a solid in acc 4 to 6, and in old.w whether a cell counts, as the liquid's or as the solid it rubs on.
//
// The groups of 4 by 4 by 4 with any such liquid in them are listed in fine,
// and only those are solved: beside a blob of lava most of a tank has none.
var<workgroup> any_: atomic<u32>;
@compute @workgroup_size(4, 4, 4) fn keep(@builtin(global_invocation_id) g: vec3<u32>, @builtin(workgroup_id) w: vec3<u32>, @builtin(local_invocation_index) l: u32) {
  let c = vec3<i32>(g);
  if (all(c <= u.n)) { if (kept(c)) { atomicStore(&any_, 1u); } }
  workgroupBarrier();
  if (l == 0u && atomicLoad(&any_) > 0u) {
    let k = u32(atomicAdd(&fine[blocks()], 1));
    atomicStore(&fine[blocks() + 3u + k], bitcast<i32>(w.x + 1024u * (w.y + 1024u * w.z)));
  }
}
fn kept(c: vec3<i32>) -> bool {
  let i = id(c);
  for (var a = 0; a < 3; a++) {
    let x = (vec3<f32>(c) + shift(a)) * u.h;
    let s = solid(x, 0.0);
    if (s.w <= 0.0 && c[a] > 0 && c[a] < u.n[a] && all(c < u.n + axis(a))) { 
      vel[i][a] = moves(x, s)[a];
    }
    atomicStore(&acc[STRIDE * i + 4u + u32(a)], bitcast<i32>(s.w));
    atomicStore(&acc[STRIDE * i + u32(a)], bitcast<i32>(vel[i][a]));
    // Read beside the groups that are solved.
    hold(i, 3u + u32(a), 0.0);
  }
  atomicStore(&acc[STRIDE * i + 3u], bitcast<i32>(pres[i]));
  pres[i] = 0.0;
  old[i].w = 0.0;
  // Whether any liquid is about that is thick enough to matter: beside lava
  // most of a tank of water has nothing to do here.
  var near = 0.0;
  for (var k = 0; k < 27 && near == 0.0; k++) {
    let q = c + vec3<i32>(k % 3, (k / 3) % 3, k / 9) - 1;
    if (within(q)) { let m = id(q); if (!MIXED || viscous(m) > ${THIN} * heavy(m)) { near = max(near, cell[m].z); } }
  }
  cell[i].w = near;
  if (within(c)) { old[i].w = max(cell[i].z, f32(solid((vec3<f32>(c) + 0.5) * u.h, 0.0).w < 0.0)); }
  return near > 0.0;
}
@compute @workgroup_size(4, 4, 4) fn restore(@builtin(global_invocation_id) g: vec3<u32>) {
  let c = vec3<i32>(g);
  if (any(c > u.n)) { return; }
  let i = id(c);
  pres[i] += bitcast<f32>(atomicLoad(&acc[STRIDE * i + 3u]));
}
fn off(i: u32, a: i32) -> f32 { return bitcast<f32>(atomicLoad(&acc[STRIDE * i + 4u + u32(a)])); }
// A face's neighbour in a solid stands for the solid's skin on the way there.
fn nearer(d: f32, i: u32, a: i32) -> f32 {
  if (d > 1.5 * u.h) { return 1.0; }
  let there = off(i, a);
  return select(1.0, 1.0 / clamp(d / (d - there), 0.1, 1.0), there <= 0.0);
}
fn counts(c: vec3<i32>) -> f32 { if (!within(c)) { return 0.0; } return old[id(c)].w; }

// One row of it, for the face of axis a at c: the diagonal, and what v gives.
// v is the speeds themselves (V = 0) or a search direction kept in fine.
fn held(i: u32, k: u32) -> f32 { return bitcast<f32>(atomicLoad(&fine[12u * i + k])); }
fn hold(i: u32, k: u32, x: f32) { atomicStore(&fine[12u * i + k], bitcast<i32>(x)); }
fn speed(i: u32, a: i32, search: bool) -> f32 {
  if (search) { return held(i, 3u + u32(a)); }
  return vel[i][a];
}
fn free(c: vec3<i32>, a: i32) -> bool {
  return c[a] > 0 && all(c < u.n) && cell[id(c)].w > 0.0 && off(id(c), a) > 0.0;
}
fn weighs(i: u32, m: u32) -> f32 { return 0.5 * (cell[i].z * heavy(i) + cell[m].z * heavy(m)); }
// Four cells about an edge. Liquids slide on each other as the thinnest lets them.
fn round_(c: vec3<i32>, d: vec3<i32>, e: vec3<i32>) -> f32 {
  let there = vec4<f32>(counts(c), counts(c - e), counts(d), counts(d - e));
  let many = dot(there, vec4<f32>(1.0));
  if (!MIXED || many == 0.0) { return 0.25 * u.thick * many; }
  let thin = 1.0 / vec4<f32>(viscous(id(c)), viscous(id(c - e)), viscous(id(d)), viscous(id(d - e)));
  return 0.25 * many * many / dot(there, thin);
}
// The three edges that begin at a node, by the axis they go along. Asked for by
// four rows each in every round, and dear: kept where the sums of the liquids'
// sorts were, which nobody needs any more.
@compute @workgroup_size(4, 4, 4) fn edges(@builtin(global_invocation_id) g: vec3<u32>) {
  let c = vec3<i32>(g);
  if (!MIXED || any(c > u.n)) { return; }
  for (var a = 0; a < 3; a++) {
    let e = axis((a + 1) % 3);
    let w = round_(c, c - axis((a + 2) % 3), e);
    atomicStore(&acc[STRIDE * id(c) + 7u + u32(a)], bitcast<i32>(w));
  }
}
fn edge(k: vec3<i32>, c: vec3<i32>, next: vec3<i32>, a: i32, b: i32) -> f32 {
  if (!MIXED) { return round_(c, next, axis(a)); }
  return more(id(k), 7u + u32(3 - a - b));
}
fn row(c: vec3<i32>, a: i32, search: bool) -> vec2<f32> {
  let e = axis(a);
  let i = id(c);
  let m = id(c - e);
  let d = off(i, a);
  let ahead = 2.0 * viscous(i) * counts(c) * nearer(d, id(c + e), a);
  let behind = 2.0 * viscous(m) * counts(c - e) * nearer(d, m, a);
  var all_ = ahead + behind;
  if (!search) { all_ += weighs(i, m); }
  var sum = ahead * speed(id(c + e), a, search) + behind * speed(m, a, search);
  let own = viscous(i) * counts(c) + viscous(m) * counts(c - e);
  for (var b = 0; b < 3; b++) {
    if (b == a) { continue; }
    let f = axis(b);
    for (var s = 0; s < 2; s++) {
      let way = f32(2 * s - 1);
      let next = c + (2 * s - 1) * f;
      if (next[b] < 0 || next[b] >= u.n[b]) { all_ += own; continue; } // the glass, half a cell off
      let close = nearer(d, id(next), a);
      let k = c + s * f;
      let w = edge(k, c, next, a, b);
      all_ += w * close;
      sum += w * (close * speed(id(next), a, search) + way * (speed(id(k), b, search) - speed(id(k - e), b, search)));
    }
  }
  if (search) { all_ = 1.0 / held(i, 9u + u32(a)); }
  return vec2<f32>(all_, all_ * speed(i, a, search) - sum);
}

// Conjugate gradients: in fine, which only the picture needs, a node has what
// is left over (0 to 2), the way to go (3 to 5), what going there does (6 to
// 8) and one over the diagonal (9 to 11). After them come the sums of the groups, and before those the numbers
// of a round: what is left, squared, and the length of the next stride.
fn sums() -> u32 { return 12u * u32((u.n.x + 1) * (u.n.y + 1) * (u.n.z + 1)); }
// After those sums: how many groups are solved, as a dispatch wants it, and which.
fn blocks() -> u32 { let s = vec3<u32>(u.n + 4) / 4u; return sums() + 4u + s.x * s.y * s.z; }
fn block(k: u32, at: vec3<u32>) -> vec3<i32> {
  let b = u32(atomicLoad(&fine[blocks() + 3u + k]));
  return vec3<i32>(4u * vec3<u32>(b & 1023u, (b >> 10u) & 1023u, b >> 20u) + at);
}
// Done where a thousandth is left of what there was to do.
fn done() -> bool {
  let had = bitcast<f32>(atomicLoad(&fine[sums()]));
  return !(had > max(${LEFT} * bitcast<f32>(atomicLoad(&fine[sums() + 3u])), 1e-20));
}
var<workgroup> part_: array<f32, 64>;
fn gather(w: vec3<u32>, l: u32) {
  if (l == 0u) {
    var t = 0.0;
    for (var k = 0; k < 64; k++) { t += part_[k]; }
    atomicStore(&fine[sums() + 4u + w.x], bitcast<i32>(t));
  }
}
@compute @workgroup_size(4, 4, 4) fn begin(@builtin(local_invocation_id) at: vec3<u32>, @builtin(workgroup_id) w: vec3<u32>, @builtin(local_invocation_index) l: u32) {
  let c = block(w.x, at);
  part_[l] = 0.0;
  if (all(c <= u.n)) {
    let i = id(c);
    for (var a = 0; a < 3; a++) {
      var rest = 0.0;
      var go = 0.0;
      var by = 0.0;
      if (free(c, a)) {
        let q = row(c, a, false);
        let mass = weighs(i, id(c - axis(a)));
        if (q.x > 1e-6) { by = 1.0 / q.x; rest = mass * vel[i][a] - q.y; go = rest * by; }
      }
      hold(i, u32(a), rest);
      hold(i, 3u + u32(a), go);
      hold(i, 9u + u32(a), by);
      part_[l] += rest * go;
    }
  }
  workgroupBarrier();
  gather(w, l);
}
// What a group's rows ask for, with a node all round it. Each number is wanted by
// some eight rows: fetched once for all it takes a third of the time.
var<workgroup> go_: array<vec3<f32>, 216>;
var<workgroup> edge_: array<vec3<f32>, 216>;
var<workgroup> mid_: array<f32, 216>; // twice a cell's viscosity, where it counts
fn by_(q: vec3<i32>) -> u32 { return u32(q.x + 1 + 6 * (q.y + 1 + 6 * (q.z + 1))); }
fn fetch(first: vec3<i32>, j: u32) {
  let c = first + vec3<i32>(i32(j % 6u), i32((j / 6u) % 6u), i32(j / 36u)) - 1;
  var go = vec3<f32>(0.0);
  var w = vec3<f32>(0.0);
  var mid = 0.0;
  if (all(c >= vec3<i32>(0)) && all(c <= u.n)) {
    let i = id(c);
    for (var a = 0; a < 3; a++) {
      go[a] = held(i, 3u + u32(a));
      if (MIXED) { w[a] = more(i, 7u + u32(a)); }
      else { w[a] = round_(c, c - axis((a + 2) % 3), axis((a + 1) % 3)); }
    }
    mid = 2.0 * viscous(i) * counts(c);
  }
  go_[j] = go; edge_[j] = w; mid_[j] = mid;
}
// As row does, for the way to go.
fn does_(c: vec3<i32>, q: vec3<i32>, a: i32) -> f32 {
  let i = id(c);
  let by = held(i, 9u + u32(a));
  if (by <= 0.0) { return 0.0; }
  let e = axis(a);
  let d = off(i, a);
  let beside = d <= 1.5 * u.h;
  var ahead = mid_[by_(q)];
  var behind = mid_[by_(q - e)];
  if (beside) { ahead *= nearer(d, id(c + e), a); behind *= nearer(d, id(c - e), a); }
  var sum = ahead * go_[by_(q + e)][a] + behind * go_[by_(q - e)][a];
  for (var b = 0; b < 3; b++) {
    if (b == a) { continue; }
    let f = axis(b);
    for (var s = 0; s < 2; s++) {
      let way = 2 * s - 1;
      if (c[b] + way < 0 || c[b] + way >= u.n[b]) { continue; }
      let k = q + s * f;
      let w = edge_[by_(k)][3 - a - b];
      var there = go_[by_(q + way * f)][a];
      if (beside) { there *= nearer(d, id(c + way * f), a); }
      sum += w * (there + f32(way) * (go_[by_(k)][b] - go_[by_(k - e)][b]));
    }
  }
  return go_[by_(q)][a] / by - sum;
}
@compute @workgroup_size(4, 4, 4) fn tryout(@builtin(local_invocation_id) at: vec3<u32>, @builtin(workgroup_id) w: vec3<u32>, @builtin(local_invocation_index) l: u32) {
  let c = block(w.x, at);
  let more_ = !done();
  part_[l] = 0.0;
  if (more_) { for (var j = l; j < 216u; j += 64u) { fetch(c - vec3<i32>(at), j); } }
  workgroupBarrier();
  if (more_ && all(c <= u.n)) {
    let i = id(c);
    for (var a = 0; a < 3; a++) {
      var does = 0.0;
      if (free(c, a)) { does = does_(c, vec3<i32>(at), a); }
      hold(i, 6u + u32(a), does);
      part_[l] += does * go_[by_(vec3<i32>(at))][a];
    }
  }
  workgroupBarrier();
  gather(w, l);
}
@compute @workgroup_size(4, 4, 4) fn stride(@builtin(local_invocation_id) at: vec3<u32>, @builtin(workgroup_id) w: vec3<u32>, @builtin(local_invocation_index) l: u32) {
  let c = block(w.x, at);
  part_[l] = 0.0;
  if (!done() && all(c <= u.n)) {
    let i = id(c);
    let far = bitcast<f32>(atomicLoad(&fine[sums() + 1u]));
    for (var a = 0; a < 3; a++) {
      if (!free(c, a)) { continue; }
      let k = u32(a);
      vel[i][a] += far * held(i, 3u + k);
      let rest = held(i, k) - far * held(i, 6u + k);
      hold(i, k, rest);
      part_[l] += rest * rest * held(i, 9u + k);
    }
  }
  workgroupBarrier();
  gather(w, l);
}
@compute @workgroup_size(4, 4, 4) fn turn(@builtin(local_invocation_id) at: vec3<u32>, @builtin(workgroup_id) w: vec3<u32>) {
  let c = block(w.x, at);
  if (done() || any(c > u.n)) { return; }
  let i = id(c);
  let more = bitcast<f32>(atomicLoad(&fine[sums() + 2u]));
  for (var a = 0; a < 3; a++) {
    if (!free(c, a)) { continue; }
    let k = u32(a);
    hold(i, 3u + k, held(i, k) * held(i, 9u + k) + more * held(i, 3u + k));
  }
}
// The groups' sums together. ROUND 0: what is left at first; 1: how far to go;
// 2: how much of the last way to keep.
var<workgroup> whole_: array<f32, 256>;
@compute @workgroup_size(256) fn total(@builtin(local_invocation_index) l: u32) {
  let many = u32(atomicLoad(&fine[blocks()]));
  var t = 0.0;
  for (var k = l; k < many; k += 256u) { t += bitcast<f32>(atomicLoad(&fine[sums() + 4u + k])); }
  whole_[l] = t;
  workgroupBarrier();
  if (l != 0u) { return; }
  t = 0.0;
  for (var k = 0; k < 256; k++) { t += whole_[k]; }
  let had = bitcast<f32>(atomicLoad(&fine[sums()]));
  if (ROUND == 0u) { atomicStore(&fine[sums() + 3u], bitcast<i32>(t)); }
  if (ROUND > 0u && done()) { return; }
  if (ROUND == 1u) { atomicStore(&fine[sums() + 1u], bitcast<i32>(select(0.0, had / t, t > 1e-20))); return; }
  if (ROUND == 2u) { atomicStore(&fine[sums() + 2u], bitcast<i32>(t / had)); }
  atomicStore(&fine[sums()], bitcast<i32>(t));
}

// Particles bunch up and thin out slowly, because a step is not exact. The same
// kind of solve finds the smallest shift that evens them out, and only moves
// them by it: a velocity that did the same stirred still water (Kugelstadt,
// Longva, Thuerey and Bender 2019). Its unknown lives in old.w.
@compute @workgroup_size(8, 8, 4) fn ease(@builtin(global_invocation_id) g: vec3<u32>) {
  var c = vec3<i32>(i32(g.x) * 2, i32(g.y), i32(g.z));
  c.x += (c.y + c.z + SHADE) & 1;
  if (!within(c)) { return; }
  let i = id(c);
  if (cell[i].z < 0.5) { return; }
  let s = u.n + 1;
  let r = i + 1u; let t = i + u32(s.x); let k = i + u32(s.x * s.y);
  var sum = cell[i].w;
  let lo = face[i].xyz;
  if (lo.x > 0.0) { sum += lo.x * old[i - 1u].w; }
  if (lo.y > 0.0) { sum += lo.y * old[i - u32(s.x)].w; }
  if (lo.z > 0.0) { sum += lo.z * old[i - u32(s.x * s.y)].w; }
  sum += face[r].x * old[r].w + face[t].y * old[t].w + face[k].z * old[k].w;
  old[i].w = mix(old[i].w, sum * abs(face[i].w), 1.6);
}
// The shift at each face, in cells, kept where the sums of this step were.
@compute @workgroup_size(4, 4, 4) fn shifts(@builtin(global_invocation_id) g: vec3<u32>) {
  let c = vec3<i32>(g);
  if (any(c > u.n)) { return; }
  let i = id(c);
  for (var a = 0; a < 3; a++) {
    var d = 0.0;
    if (face[i][a] > 0.0 && all(c < u.n + axis(a))) {
      let m = id(c - axis(a));
      let here = cell[i].z > 0.5;
      let there = cell[m].z > 0.5;
      d = old[m].w - old[i].w;
      if (here && !there) { d = -old[i].w / reach(cell[i].y, cell[m].y); }
      if (there && !here) { d = old[m].w / reach(cell[m].y, cell[i].y); }
      if (!here && !there) { d = 0.0; }
      d *= gives(i, a);
    }
    atomicStore(&acc[STRIDE * i + u32(a)], bitcast<i32>(clamp(d, -0.25, 0.25)));
  }
  if (i == 0u) { atomicStore(&acc[3], 0); }
}

// Faces no particle reached get their neighbours' mean, two cells out.
@compute @workgroup_size(4, 4, 4) fn spread(@builtin(global_invocation_id) g: vec3<u32>) {
  let c = vec3<i32>(g);
  if (any(c > u.n)) { return; }
  let i = id(c);
  var known = u32(vel[i].w);
  let was = known;
  for (var a = 0; a < 3; a++) {
    if (((was >> u32(2 * a)) & 3u) != 0u) { continue; }
    var sum = 0.0;
    var many = 0.0;
    for (var k = 0; k < 6; k++) {
      let d = c + (2 * (k & 1) - 1) * axis(k >> 1);
      if (any(d < vec3<i32>(0)) || any(d > u.n - 1 + axis(a))) { continue; }
      let j = id(d);
      let level = (u32(vel[j].w) >> u32(2 * a)) & 3u;
      if (level > 0u && level <= ROUND) { sum += vel[j][a]; many += 1.0; }
    }
    if (many > 0.0) { vel[i][a] = sum / many; known |= (ROUND + 1u) << u32(2 * a); }
  }
  vel[i].w = f32(known);
}

fn flow(x: vec3<f32>) -> vec3<f32> {
  var v = vec3<f32>(0.0);
  for (var a = 0; a < 3; a++) {
    let at = x / u.h - shift(a);
    let b = vec3<i32>(floor(at));
    let f = fract(at);
    for (var k = 0; k < 8; k++) {
      let o = corner(k);
      let s = share(f, o);
      v[a] += s.x * s.y * s.z * vel[id(node(b + o, a))][a];
    }
  }
  return v;
}

// Beside a solid water goes along it: the more shut a face is, the less its
// water comes or goes by the solid's way out.
@compute @workgroup_size(4, 4, 4) fn slide(@builtin(global_invocation_id) g: vec3<u32>) {
  let c = vec3<i32>(g);
  if (any(c > u.n)) { return; }
  let i = id(c);
  for (var a = 0; a < 3; a++) {
    var v = vel[i][a];
    let w = open_(i, a);
    if (w < 0.9999 && c[a] > 0 && c[a] < u.n[a] && all(c < u.n + axis(a))) {
      let x = (vec3<f32>(c) + shift(a)) * u.h;
      let s = solid(x, 0.0);
      if (s.w > -2.0 * u.h) { v -= (1.0 - w) * dot(flow(x) - moves(x, s), s.xyz) * s[a]; }
    }
    atomicStore(&acc[STRIDE * i + 3u + u32(a)], bitcast<i32>(v));
  }
}
@compute @workgroup_size(4, 4, 4) fn slid(@builtin(global_invocation_id) g: vec3<u32>) {
  let c = vec3<i32>(g);
  if (any(c > u.n)) { return; }
  let i = id(c);
  for (var a = 0; a < 3; a++) { vel[i][a] = bitcast<f32>(atomicLoad(&acc[STRIDE * i + 3u + u32(a)])); }
}

// Stirred up, liquids that do not mix part again: a particle goes through the
// rest as a drop would, by how much heavier than all about it its sort is. Not
// where they lie in order.
fn parts(x: vec3<f32>, sort: f32) -> f32 {
  let c = clamp(vec3<i32>(x / u.h), vec3<i32>(0), u.n - 1);
  let i = id(c);
  let about = more(i, 12u);
  let over = sort - about;
  if (u.g <= 0.0 || abs(over) < 0.01 * about) { return 0.0; }
  let below = more(id(max(c - axis(1), vec3<i32>(0))), 12u);
  let above = more(id(min(c + axis(1), u.n - 1)), 12u);
  let pull = u.g * abs(over) / heavy(i);
  let drop = ${DROP} / (u.drift.w * u.drift.w);
  let slow = pull * drop * drop / (18.0 * viscous(i) / heavy(i) * u.h * u.h / u.dt);
  let fast = sqrt(2.7 * pull * drop);
  return -sign(over) * slow * fast / (slow + fast) * (1.0 - smoothstep(0.1, 0.7, (below - above) / abs(over)));
}

// How fast the fastest goes is told of a group at a time, in acc where the
// tank's first corner has nothing to say.
var<workgroup> quickest: atomic<i32>;
@compute @workgroup_size(64) fn toParticles(@builtin(global_invocation_id) g: vec3<u32>, @builtin(local_invocation_index) l: u32) {
  if (g.x < u.count) { atomicMax(&quickest, bitcast<i32>(carried(g.x))); }
  workgroupBarrier();
  if (l == 0u) { atomicMax(&acc[3], atomicLoad(&quickest)); }
}
fn carried(at_: u32) -> f32 {
  var q = part[at_];
  var now = vec3<f32>(0.0);
  var before = vec3<f32>(0.0);
  var lean = array<vec3<f32>, 3>();
  var ease = vec3<f32>(0.0);
  for (var a = 0; a < 3; a++) {
    let at = q.x.xyz / u.h - shift(a);
    let b = vec3<i32>(floor(at));
    let f = fract(at);
    for (var k = 0; k < 8; k++) {
      let o = corner(k);
      let s = share(f, o);
      let i = id(node(b + o, a));
      let up = select(vec3<f32>(-1.0), vec3<f32>(1.0), o == vec3<i32>(1)) / u.h;
      let w = s.x * s.y * s.z;
      now[a] += w * vel[i][a];
      before[a] += w * old[i][a];
      ease[a] += w * bitcast<f32>(atomicLoad(&acc[STRIDE * i + u32(a)]));
      lean[a] += vec3<f32>(up.x * s.y * s.z, s.x * up.y * s.z, s.x * s.y * up.z) * vel[i][a];
    }
  }
  var keeps = u.flip;
  if (MIXED) {
    let kind = u.kinds[u32(q.v.w)];
    keeps *= exp(-20.0 * kind.w);
    ease.y += u.dt / u.h * parts(q.x.xyz, kind.z);
  }
  var v = now + keeps * (q.v.xyz - before);
  let half_ = q.x.xyz + 0.5 * u.dt * now;
  let top = vec3<f32>(u.n) * u.h;
  let edge = 0.02 * u.h;
  var x = q.x.xyz + u.dt * flow(clamp(half_, vec3<f32>(edge), top - edge)) + ease * u.h;
  for (var k = 0; k < 2; k++) {
    let s = solid(x, 0.0);
    if (s.w >= edge) { break; }
    x += s.xyz * (edge - s.w);
    v -= min(dot(v - moves(x, s), s.xyz), 0.0) * s.xyz;
  }
  x = clamp(x, vec3<f32>(edge), top - edge);
  v = clamp(v, vec3<f32>(-SPURT), vec3<f32>(SPURT));
  // Froth: fast water with air about it. It lasts a second or so.
  let c = clamp(vec3<i32>(x / u.h), vec3<i32>(0), u.n - 1);
  let thin = 1.0 - smoothstep(0.35, 0.95, cell[id(c)].y);
  // As the waves of a larger tank go, slower for their length.
  let rough = smoothstep(0.7, 2.2, u.drift.w * length(v));
  let swirl = smoothstep(18.0, 70.0, u.drift.w * length(vec3<f32>(lean[2].y - lean[1].z, lean[0].z - lean[2].x, lean[1].x - lean[0].y)));
  let since = u.dt / u.drift.w;
  let born = since * 9.0 * thin * max(rough * 0.6, swirl);
  let foam = clamp(q.x.w + born * (1.0 - q.x.w) - since * 0.9 * q.x.w, 0.0, 1.0);
  part[at_] = P(vec4<f32>(x, foam), vec4<f32>(v, q.v.w), vec4<f32>(lean[0], 0.0), vec4<f32>(lean[1], 0.0), vec4<f32>(lean[2], 0.0));
  return dot(v, v);
}

// How full space is, twice as finely, for drawing.
@compute @workgroup_size(64) fn draw(@builtin(global_invocation_id) g: vec3<u32>) {
  if (g.x >= u.count) { return; }
  let q = part[g.x].x;
  let at = q.xyz * 2.0 / u.h - 0.5;
  let b = vec3<i32>(floor(at));
  let f = fract(at);
  let s = 2 * u.n;
  for (var k = 0; k < 8; k++) {
    let o = corner(k);
    let w3 = share(f, o);
    let w = w3.x * w3.y * w3.z;
    let c = clamp(b + o, vec3<i32>(0), s - 1);
    let i = 2u * u32(c.x + s.x * (c.y + s.y * c.z));
    atomicAdd(&fine[i], i32(w * FIX));
    atomicAdd(&fine[i + 1u], i32(w * q.w * FIX));
  }
  if (!MIXED) { return; }
  // How much of each liquid is in a cell, for its colour.
  let kind = u32(part[g.x].v.w);
  let at2 = q.xyz / u.h - 0.5;
  let b2 = vec3<i32>(floor(at2));
  for (var k = 0; k < 8; k++) {
    let o = corner(k);
    let w = share(fract(at2), o);
    atomicAdd(&acc[STRIDE * id(clamp(b2 + o, vec3<i32>(0), u.n - 1)) + kind], i32(w.x * w.y * w.z * FIX));
  }
}

// Pouring. What liquid is under the brush becomes the one poured: put in
// between, it would have no room. What air there is gets a particle in every
// eighth of a cell that has none.
fn brushed(x: vec3<f32>) -> bool {
  var least = distance(x, u.line[0].xyz);
  for (var k = 1; k < i32(u.brush.z); k++) {
    let a = u.line[k - 1].xyz;
    let d = u.line[k].xyz - a;
    least = min(least, distance(x, a + d * clamp(dot(x - a, d) / max(dot(d, d), 1e-12), 0.0, 1.0)));
  }
  return least < u.brush.x;
}
// A tank as it begins, by the height of the water in every column, which lies
// in acc, and with a ball of it besides. On the page half a million of them held
// everything up for a third of a second.
@compute @workgroup_size(4, 4, 4) fn seed(@builtin(global_invocation_id) g: vec3<u32>) {
  let c = vec3<i32>(g);
  let s = 2 * u.n;
  if (any(c >= s)) { return; }
  let middle = (vec3<f32>(c) + 0.5) * 0.5 * u.h;
  let top = bitcast<f32>(atomicLoad(&acc[c.x + s.x * c.z]));
  if (middle.y >= top && distance(middle, u.line[0].xyz) >= u.brush.x) { return; }
  let off = fract(vec3<f32>(0.754878, 0.569840, 0.438579) * f32(g.x + 7u * g.y + 31u * g.z)) - 0.5;
  let x = middle + 0.35 * off * 0.5 * u.h;
  if (solid(x, 0.0).w <= 0.0) { return; }
  let i = u32(atomicAdd(&fine[1], 1));
  if (f32(i) >= u.brush.w) { return; }
  part[i] = P(vec4<f32>(x, 0.0), vec4<f32>(0.0), vec4<f32>(0.0), vec4<f32>(0.0), vec4<f32>(0.0));
}
fn eighth(c: vec3<i32>) -> u32 { let s = 2 * u.n; return 2u * u32(c.x + s.x * (c.y + s.y * c.z)); }
@compute @workgroup_size(64) fn mark(@builtin(global_invocation_id) g: vec3<u32>) {
  if (g.x >= u.count) { return; }
  let x = part[g.x].x.xyz;
  if (brushed(x)) { part[g.x].v.w = u.brush.y; }
  atomicAdd(&fine[eighth(clamp(vec3<i32>(x * 2.0 / u.h), vec3<i32>(0), 2 * u.n - 1))], 1);
}
@compute @workgroup_size(4, 4, 4) fn pour(@builtin(global_invocation_id) g: vec3<u32>) {
  let c = vec3<i32>(g);
  if (any(c >= 2 * u.n)) { return; }
  let off = fract(vec3<f32>(0.754878, 0.569840, 0.438579) * f32(g.x + 7u * g.y + 31u * g.z)) - 0.5;
  let x = (vec3<f32>(c) + 0.5 + 0.35 * off) * 0.5 * u.h;
  if (!brushed(x) || atomicLoad(&fine[eighth(c)]) > 0 || solid(x, 0.0).w < 0.1 * u.h) { return; }
  // Counted in a place no mark is made in.
  let i = u.count + u32(atomicAdd(&fine[1], 1));
  if (f32(i) >= u.brush.w) { return; }
  part[i] = P(vec4<f32>(x, 0.0), vec4<f32>(0.0, 0.0, 0.0, u.brush.y), vec4<f32>(0.0), vec4<f32>(0.0), vec4<f32>(0.0));
}
`;

const PARTICLE = 80; // bytes
const UNIFORM = 80 + 16 * (1 + POINTS + KINDS);

export class Water3D {
  static async create(device, options) {
    const w = new Water3D(device, options);
    await w.build();
    return w;
  }

  /** `size` in cells, `cell` in metres, `fill(x, y, z)` whether water starts there. */
  constructor(
    device,
    {
      size,
      cell,
      fill,
      // For the card to fill: how high water stands in each column half a cell
      // wide, along x and then z, and a ball of it, its middle and radius.
      tops,
      ball,
      velocity,
      solid,
      viscosity = 1e-6,
      dt = 1 / 240,
      sweeps = 30,
    }
  ) {
    Object.assign(this, { device, size, cell, solid, dt, sweeps });
    this.liquids = [{ density: 1000, viscosity }];
    this.mixed = false;
    this.time = 0;
    // What moves by itself counts its time from here.
    this.since = 0;
    this.steps = 0;
    this.gravity = 9.81;
    /** How large the tank stands for: it is solved a metre wide. */
    this.times = 1;
    /** The fastest particle, m/s, as last heard. */
    this.fastest = Infinity;
    this.answers = [];
    this.flip = 0.96;
    this.even = 0.5; // how much of a crowd each step lets out
    this.easing = 8;
    this.ball = [0, 0, 0, 0];
    this.drift = [0, 0, 0];
    this.nodes = (size[0] + 1) * (size[1] + 1) * (size[2] + 1);
    const h = cell;
    let list = new Float32Array(0);
    let count = 0;
    let seed = 7;
    const random = () => (seed = (seed * 16807) % 2147483647) / 2147483647;
    const layers = fill ? 2 * size[2] : 0;
    for (let k = 0; k < layers; k++)
      for (let j = 0; j < 2 * size[1]; j++)
        for (let i = 0; i < 2 * size[0]; i++) {
          const at = [i, j, k].map(
            (c) => (c + 0.5 + 0.35 * (random() - 0.5)) * h * 0.5
          );
          if (
            !fill(
              (i + 0.5) * h * 0.5,
              (j + 0.5) * h * 0.5,
              (k + 0.5) * h * 0.5
            ) ||
            solid?.at(...at) <= 0
          )
            continue;
          // Twenty numbers a particle: where it is, how fast, and none yet of
          // how that changes about it.
          if (count === list.length / 20) {
            const more = new Float32Array(
              Math.max(2 * list.length, 20 * 65536)
            );
            more.set(list);
            list = more;
          }
          list.set(at, 20 * count);
          if (velocity) list.set(velocity(...at), 20 * count + 4);
          count++;
        }
    this.count = count;
    const storage =
      GPUBufferUsage.STORAGE |
      GPUBufferUsage.COPY_SRC |
      GPUBufferUsage.COPY_DST;
    const buffer = (bytes, usage = storage) =>
      device.createBuffer({ size: bytes, usage });
    this.buffer = buffer;
    this.uniform = buffer(
      UNIFORM,
      GPUBufferUsage.UNIFORM | GPUBufferUsage.COPY_DST
    );
    let room = this.count;
    if (tops) {
      const wide = 2 / cell;
      for (const top of tops) room += Math.max(0, Math.ceil(top * wide));
      if (ball) room += Math.ceil(4.4 * (ball[3] * wide + 1) ** 3);
      this.begins = { tops, ball };
    }
    this.room = Math.max(Math.min(room, this.most), 1);
    this.particles = buffer(this.room * PARTICLE);
    if (count > 0)
      device.queue.writeBuffer(this.particles, 0, list, 0, 20 * count);
    this.fineCount = 8 * size[0] * size[1] * size[2];
    this.buffers = [
      this.uniform,
      this.particles,
      buffer(this.nodes * 4 * STRIDE.plain), // acc
      buffer(this.nodes * 16), // vel
      buffer(this.nodes * 16), // old
      buffer(this.nodes * 16), // face
      buffer(this.nodes * 16), // cell
      buffer(this.nodes * 4), // pres
      buffer(this.fineCount * 8), // fine
    ];
    [this.fine] = this.buffers.slice(8);
    /** Where fine tells which groups are solved for thickness: blocks() there. */
    const groups = size.reduce((all, n) => all * Math.ceil((n + 1) / 4), 1);
    this.blocksAt = 4 * (12 * this.nodes + 4 + groups);
    const { INDIRECT, COPY_DST, COPY_SRC } = GPUBufferUsage;
    this.args = buffer(12, INDIRECT | COPY_DST);
    this.none = buffer(12, COPY_SRC | COPY_DST);
    device.queue.writeBuffer(this.none, 0, new Uint32Array([0, 1, 1]));
  }

  async build() {
    const { device } = this;
    const bindGroupLayout = device.createBindGroupLayout({
      entries: this.buffers.map((_, binding) => ({
        binding,
        visibility: GPUShaderStage.COMPUTE,
        buffer: { type: binding === 0 ? "uniform" : "storage" },
      })),
    });
    this.groupLayout = bindGroupLayout;
    const { size, cell, fine: tally } = this;
    this.order = new Order(device, { size, cell, tally });
    const ordered = this.order.build();
    this.bind();
    const layout = device.createPipelineLayout({
      bindGroupLayouts: this.solid?.drawn
        ? [bindGroupLayout, this.solid.layout]
        : [bindGroupLayout],
    });
    this.layout = layout;
    [this.plain] = await Promise.all([this.compile(false), ordered]);
    this.order.bind(this.particles);
    this.pipes = this.plain;
    if (this.begins) await this.seed(this.begins);
  }

  async seed({ tops, ball }) {
    const { device } = this;
    device.queue.writeBuffer(this.buffers[2], 0, tops);
    const [x = 0, y = 0, z = 0, wide = 0] = ball ?? [];
    this.settings({ points: [[x, y, z]], wide, kind: 0 });
    const encoder = device.createCommandEncoder();
    this.marked(encoder, (run) =>
      run("seed", ...this.size.map((n) => Math.ceil(n / 2)))
    );
    this.count = Math.min(await this.counted(encoder), this.room);
  }
  /** How many particles what `encoder` has came to: it is told in fine. */
  async counted(encoder) {
    const { device } = this;
    const told = device.createBuffer({
      size: 4,
      usage: GPUBufferUsage.COPY_DST | GPUBufferUsage.MAP_READ,
    });
    encoder.copyBufferToBuffer(this.fine, 4, told, 0, 4);
    device.queue.submit([encoder.finish()]);
    await told.mapAsync(GPUMapMode.READ);
    const [came] = new Int32Array(told.getMappedRange().slice(0));
    told.destroy();
    return came;
  }

  bind() {
    this.group = this.device.createBindGroup({
      layout: this.groupLayout,
      entries: this.buffers.map((buffer, binding) => ({
        binding,
        resource: { buffer },
      })),
    });
  }

  async compile(mixed) {
    const { device, layout } = this;
    const module = device.createShaderModule({
      code: WGSL(this.solid, mixed),
    });
    const make = (entryPoint, constants) =>
      device.createComputePipelineAsync({
        layout,
        compute: { module, entryPoint, constants },
      });
    const names = [
      "wipe",
      "wipeFine",
      "toGrid",
      "grid",
      "corners",
      "fillCorners",
      "balance",
      "keep",
      "begin",
      "tryout",
      "stride",
      "turn",
      "restore",
      "project",
      "shifts",
      "slide",
      "slid",
      "toParticles",
      "draw",
      "mark",
      "pour",
      "seed",
      ...(mixed ? ["blend", "weigh", "edges"] : []),
    ];
    const made = await Promise.all([
      ...names.map((n) => make(n)),
      make("press", { SHADE: 0 }),
      make("press", { SHADE: 1 }),
      make("press", { SHADE: 0, AFTER: 1 }),
      make("press", { SHADE: 1, AFTER: 1 }),
      make("ease", { SHADE: 0 }),
      make("ease", { SHADE: 1 }),
      make("spread", { ROUND: 1 }),
      make("spread", { ROUND: 2 }),
      ...[0, 1, 2].map((ROUND) => make("total", { ROUND })),
    ]);
    return Object.fromEntries(
      [
        ...names,
        ...[
          "red",
          "black",
          "redAfter",
          "blackAfter",
          "ease1",
          "ease2",
          "spread1",
          "spread2",
        ],
        ...["total0", "total1", "total2"],
      ].map((n, i) => [n, made[i]])
    );
  }

  /** Makes ready for more than one liquid; till then there can be only one. */
  prepare() {
    this.prepared ??= this.compile(true).then((pipes) => {
      this.mixing = pipes;
    });
    return this.prepared;
  }

  /**
   * The liquids there are, by the numbers particles bear: what each weighs,
   * kg/m^3, how thick it is, m^2/s, and whether it keeps `apart` or mixes.
   */
  setLiquids(liquids) {
    this.liquids = liquids;
    const mixed = liquids.length > 1;
    if (mixed === this.mixed) return;
    if (mixed && !this.mixing) throw new Error("prepare() comes first");
    this.mixed = mixed;
    this.pipes = mixed ? this.mixing : this.plain;
    this.buffers[2].destroy();
    this.buffers[2] = this.buffer(
      this.nodes * 4 * (mixed ? STRIDE.mixed : STRIDE.plain)
    );
    this.bind();
  }
  /** That of the thickest there is. */
  get viscosity() {
    return Math.max(...this.liquids.map(({ viscosity }) => viscosity));
  }

  set viscosity(viscosity) {
    this.setLiquids([{ density: 1000, viscosity }]);
  }

  /** What a step's rubbing spreads over, in cells squared. */
  get thick() {
    return this.spreads(this.viscosity);
  }
  /** How many rounds that takes at most. */
  get rubs() {
    return this.rubsIn(this.dt);
  }
  /** The same in a step of so many seconds. */
  rubsIn(dt) {
    const thick = (this.thick * dt) / this.dt;
    return thick > 0 ? Math.min(Math.ceil(3 + 6 * Math.sqrt(thick)), 32) : 0;
  }
  spreads(viscosity) {
    const thick = (viscosity * this.dt) / this.cell ** 2;
    return thick > THIN ? thick : 0;
  }

  /** The most particles there may be. */
  get most() {
    const [nx, ny, nz] = this.size;
    const { maxStorageBufferBindingSize, maxBufferSize } = this.device.limits;
    return Math.floor(
      Math.min(
        MOST * 8 * nx * ny * nz,
        64 * 65535,
        maxStorageBufferBindingSize / PARTICLE,
        maxBufferSize / PARTICLE
      )
    );
  }

  /**
   * Pours a liquid along a line of points, in metres, `wide` its radius. What
   * comes in is known a little later: true, or false where the tank is full.
   */
  async pour(line, wide, kind) {
    const points = line.slice(0, POINTS);
    let long = 0;
    for (let k = 1; k < points.length; k++)
      long += Math.hypot(...points[k].map((x, a) => x - points[k - 1][a]));
    const volume = Math.PI * wide ** 2 * (long + (4 / 3) * wide);
    const { device, count } = this;
    const encoder = device.createCommandEncoder();
    this.reserve(count + Math.ceil((8.8 * volume) / this.cell ** 3), encoder);
    this.settings({ points, wide, kind });
    this.marked(encoder, (run) => {
      run("wipeFine", Math.ceil((this.fineCount * 2) / 256));
      run("mark", Math.ceil(count / 64));
      run("pour", ...this.size.map((n) => Math.ceil(n / 2)));
    });
    const came = await this.counted(encoder);
    this.count = Math.min(count + came, this.room);
    return count + came <= this.room;
  }
  /** All there is becomes the first of the liquids. */
  repaint() {
    const encoder = this.device.createCommandEncoder();
    this.settings({ points: [[0, 0, 0]], wide: 1e6, kind: 0 });
    this.marked(encoder, (run) => run("mark", Math.ceil(this.count / 64)));
    this.device.queue.submit([encoder.finish()]);
  }
  marked(encoder, work) {
    this.changes = (this.changes ?? 0) + 1;
    const pass = encoder.beginComputePass();
    pass.setBindGroup(0, this.group);
    if (this.solid?.drawn) pass.setBindGroup(1, this.solid.group);
    work((name, ...groups) => {
      if (groups[0] === 0) return;
      pass.setPipeline(this.pipes[name]);
      pass.dispatchWorkgroups(...groups);
    });
    pass.end();
  }
  /** Room for so many particles, or for as many as there may be. */
  reserve(wanted, encoder) {
    const { most, particles, count } = this;
    if (wanted <= this.room || this.room >= most) return;
    this.room = Math.min(most, Math.ceil(1.3 * wanted));
    this.particles = this.buffer(this.room * PARTICLE);
    encoder.copyBufferToBuffer(
      particles,
      0,
      this.particles,
      0,
      count * PARTICLE
    );
    this.buffers[1] = this.particles;
    this.bind();
    this.order.bind(this.particles);
    // What is under way may still be reading the old one.
    this.device.queue.onSubmittedWorkDone().then(() => particles.destroy());
  }

  settings(brush) {
    const [nx, ny, nz] = this.size;
    const data = new ArrayBuffer(UNIFORM);
    new Int32Array(data, 0, 4).set([nx, ny, nz, this.count]);
    new Float32Array(data, 16).set([
      this.cell,
      this.dt,
      this.gravity,
      this.flip * (this.mixed ? 1 : Math.exp(-20 * this.thick)),
      ...this.ball,
      ...this.drift,
      Math.sqrt(this.times),
      // The best over-relaxation for a box this size, a little under it.
      this.omega ?? 2 / (1 + Math.sin(Math.PI / Math.max(...this.size))) - 0.06,
      this.even,
      this.time - this.since + this.dt,
      this.thick,
    ]);
    const more = new Float32Array(data, 80);
    if (brush) {
      const { points, wide, kind } = brush;
      more.set([wide, kind, points.length, this.room]);
      points.forEach((x, k) => more.set(x, 4 + 4 * k));
    }
    this.liquids.forEach(({ density, viscosity, apart }, k) => {
      const heavy = density / 1000;
      const spread = (Math.max(viscosity, 1e-7) * this.dt) / this.cell ** 2;
      more.set(
        [
          heavy,
          Math.log(spread * heavy),
          // By sort they part: all that mix with water are of one.
          apart ? heavy : 1,
          this.spreads(viscosity),
        ],
        4 * (1 + POINTS + k)
      );
    });
    this.device.queue.writeBuffer(this.uniform, 0, data);
  }

  /**
   * `steps` steps of `dt`; what stands in the water moves once in all. With no
   * encoder given a long step is sent off in parts: the browser draws between
   * two parts, but not in the middle of one.
   */
  step(steps = 1, given, stamps) {
    let encoder = given ?? this.device.createCommandEncoder();
    this.settings();
    const [nx, ny, nz] = this.size;
    let pass;
    const open = () => {
      pass = encoder.beginComputePass(
        stamps ? { timestampWrites: stamps } : undefined
      );
      pass.setBindGroup(0, this.group);
      if (this.solid?.drawn) pass.setBindGroup(1, this.solid.group);
    };
    open();
    // Of a small tank a step is a part itself.
    const cuts = !given && this.nodes > LARGE;
    const cut = () => {
      if (!cuts) return;
      pass.end();
      this.device.queue.submit([encoder.finish()]);
      encoder = this.device.createCommandEncoder();
      open();
    };
    /** Copies between two passes. */
    const copy = (from, at, to, there) => {
      pass.end();
      encoder.copyBufferToBuffer(from, at, to, there, 12);
      open();
    };
    const some = (name) => {
      pass.setPipeline(this.pipes[name]);
      pass.dispatchWorkgroupsIndirect(this.args, 0);
    };
    const run = (name, ...groups) => {
      // An empty tank has no particles to move.
      if (groups[0] === 0) return;
      pass.setPipeline(this.pipes[name]);
      pass.dispatchWorkgroups(...groups);
    };
    const many = Math.ceil(this.count / 64);
    const all = [nx, ny, nz].map((n) => Math.ceil((n + 1) / 4));
    const half = [Math.ceil(nx / 16), Math.ceil(ny / 8), Math.ceil(nz / 4)];
    const { thick } = this;
    const rounds = this.rounds ?? this.rubs;
    const press = (sweeps, after = "") => {
      run("balance", ...all);
      for (let s = 0; s < sweeps; s++) {
        run("red" + after, ...half);
        run("black" + after, ...half);
      }
      run("project", ...all);
    };
    for (let k = 0; k < steps; k++) {
      run("wipe", this.wiping);
      run("toGrid", many);
      cut();
      run("grid", ...all);
      run("corners", ...all);
      run("fillCorners", ...all);
      if (this.mixed) {
        run("blend", ...all);
        run("weigh", ...all);
      }
      press(this.mixed ? Math.ceil(1.5 * this.sweeps) : this.sweeps);
      cut();
      if (thick > 0) {
        copy(this.none, 0, this.fine, this.blocksAt);
        run("keep", ...all);
        if (this.mixed) run("edges", ...all);
        copy(this.fine, this.blocksAt, this.args, 0);
        some("begin");
        run("total0", 1);
        for (let s = 0; s < rounds; s++) {
          some("tryout");
          run("total1", 1);
          some("stride");
          run("total2", 1);
          some("turn");
          if (s % ROUNDS === ROUNDS - 1) cut();
        }
        press(this.after ?? 12, "After");
        run("restore", ...all);
        cut();
      }
      for (let s = 0; s < this.easing; s++) {
        run("ease1", ...half);
        run("ease2", ...half);
      }
      run("shifts", ...all);
      run("spread1", ...all);
      run("spread2", ...all);
      if (this.solid || this.ball[3] > 0) {
        run("slide", ...all);
        run("slid", ...all);
      }
      cut();
      run("toParticles", many);
    }
    pass.end();
    const lots = (n) => Math.floor(n / LOT_EVERY);
    if (lots(this.steps + steps) > lots(this.steps))
      this.order.run(encoder, this.count);
    this.time += steps * this.dt;
    this.steps += steps;
    return encoder;
  }

  /** How long a step may be, seconds; not less than `least`. */
  stride(least) {
    const { gravity: g, cell, fastest } = this;
    // Between two liquids there are quicker ripples, which matter in calm water.
    const calm = !(fastest > STIRRED);
    const longer = this.mixed && calm ? LONGEST / 4 : LONGEST;
    const longest = Math.min(
      Math.sqrt((longer * cell) / Math.max(g, 1e-9)),
      0.1
    );
    const goes = (CELLS_A_STEP * cell) / (fastest + g * SINCE);
    return Math.max(least, Math.min(longest, goes));
  }
  /**
   * Asks how fast the fastest is after what `encoder` has. What it gives back
   * is to be called once that is sent; the answer is heard some pictures later.
   */
  ask(encoder) {
    // Two on their way are enough.
    if (this.asked >= 2 || this.count === 0) return undefined;
    const { device } = this;
    const told =
      this.answers.pop() ??
      device.createBuffer({
        size: 4,
        usage: GPUBufferUsage.COPY_DST | GPUBufferUsage.MAP_READ,
      });
    encoder.copyBufferToBuffer(this.buffers[2], 12, told, 0, 4);
    this.asked = (this.asked ?? 0) + 1;
    return () =>
      told.mapAsync(GPUMapMode.READ).then(
        () => {
          const [squared] = new Float32Array(told.getMappedRange());
          this.fastest = Math.sqrt(squared);
          told.unmap();
          this.answers.push(told);
          this.asked--;
        },
        () => {}
      );
  }

  /** So many groups empty acc. */
  get wiping() {
    return Math.ceil(this.buffers[2].size / 4 / 256);
  }
  /** How much of each liquid cells hold, once `field` has filled it. */
  get shares() {
    return this.buffers[2];
  }

  /** Fills the finer grid the picture is drawn from. */
  field(encoder) {
    const pass = encoder.beginComputePass();
    pass.setBindGroup(0, this.group);
    if (this.solid?.drawn) pass.setBindGroup(1, this.solid.group);
    pass.setPipeline(this.pipes.wipeFine);
    pass.dispatchWorkgroups(Math.ceil((this.fineCount * 2) / 256));
    if (this.mixed) {
      pass.setPipeline(this.pipes.wipe);
      pass.dispatchWorkgroups(this.wiping);
    }
    pass.setPipeline(this.pipes.draw);
    if (this.count > 0) pass.dispatchWorkgroups(Math.ceil(this.count / 64));
    pass.end();
  }

  /** A copy of a buffer's numbers, for the checks. */
  async read(which) {
    const from = this.buffers[which];
    const to = this.device.createBuffer({
      size: from.size,
      usage: GPUBufferUsage.COPY_DST | GPUBufferUsage.MAP_READ,
    });
    const encoder = this.device.createCommandEncoder();
    encoder.copyBufferToBuffer(from, 0, to, 0, from.size);
    this.device.queue.submit([encoder.finish()]);
    await to.mapAsync(GPUMapMode.READ);
    const out = new Float32Array(to.getMappedRange().slice(0));
    to.destroy();
    return out;
  }

  destroy() {
    this.order?.destroy();
    for (const b of [...this.buffers, ...this.answers, this.args, this.none])
      b.destroy();
  }
}
