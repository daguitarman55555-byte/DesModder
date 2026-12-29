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

import { SURFACE } from "./equation.js";

const WGSL = (solid) => /* wgsl */ `
struct U {
  n: vec3<i32>, count: u32,
  h: f32, dt: f32, g: f32, flip: f32,
  ball: vec4<f32>,          // centre and radius; radius 0 for none
  drift: vec4<f32>,         // its velocity
  omega: f32, even: f32, time: f32,
  thick: f32,               // viscosity / density x dt / h^2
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
const PER = 8.0; // particles in a full cell
fn id(c: vec3<i32>) -> u32 { let s = u.n + 1; return u32(c.x + s.x * (c.y + s.y * c.z)); }
fn corner(k: i32) -> vec3<i32> { return vec3<i32>(k & 1, (k >> 1) & 1, k >> 2); }
fn axis(a: i32) -> vec3<i32> { return vec3<i32>(i32(a == 0), i32(a == 1), i32(a == 2)); }
fn shift(a: i32) -> vec3<f32> { return vec3<f32>(0.5) - 0.5 * vec3<f32>(axis(a)); }
fn within(c: vec3<i32>) -> bool { return all(c >= vec3<i32>(0)) && all(c < u.n); }
fn node(c: vec3<i32>, a: i32) -> vec3<i32> { return clamp(c, vec3<i32>(0), u.n - 1 + axis(a)); }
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
  for (var a = 0; a < 3; a++) {
    let at = x - shift(a);
    let b = vec3<i32>(floor(at));
    let f = fract(at);
    var lean = q.a.xyz;
    if (a == 1) { lean = q.b.xyz; } else if (a == 2) { lean = q.c.xyz; }
    for (var k = 0; k < 8; k++) {
      let o = corner(k);
      let s = share(f, o);
      let w = s.x * s.y * s.z;
      let i = 7u * id(node(b + o, a));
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
    atomicAdd(&acc[7u * id(clamp(b + o, vec3<i32>(0), u.n - 1)) + 6u], i32(round(s.x * s.y * s.z * FIX)));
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
    let w = f32(atomicLoad(&acc[7u * i + 3u + u32(a)]));
    if (w > 0.0) { v[a] = f32(atomicLoad(&acc[7u * i + u32(a)])) / w; known |= 1u << u32(2 * a); }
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
    if (s.w > -0.9 * u.h) { full = f32(atomicLoad(&acc[7u * i + 6u])) / (FIX * PER * max(within1(s), 0.3)); }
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

// How far from a water cell to the surface, as a part of the way to the next.
// Under a flat surface x above the wet centre the two read 1 - (1 - x)^2 / 2
// and x^2 / 2, so together they give x itself; a line drawn between them would
// be a quarter out, one way low in a cell and the other way high in it.
fn reach(wet: f32, dry: f32) -> f32 { return clamp(min(wet, 1.0) + dry - 0.5, 0.1, 1.0); }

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
      out += away * w * vel[f][a];
      if (c[a] + s > 0 && c[a] + s < u.n[a]) { skin[a] += away * (1.0 - w); }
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
  cell[i].w = u.even * clamp(cell[i].y - 1.0, select(-0.5, 0.0, surface), 0.5);
  old[i].w = 0.0;
  face[i].w = select(0.0, 1.0 / diagonal, diagonal > 1e-4);
}

override SHADE: i32 = 0;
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
  pres[i] = mix(pres[i], sum * face[i].w, u.omega);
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
      vel[i][a] -= u.dt / u.h * slope;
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
@compute @workgroup_size(4, 4, 4) fn keep(@builtin(global_invocation_id) g: vec3<u32>) {
  let c = vec3<i32>(g);
  if (any(c > u.n)) { return; }
  let i = id(c);
  for (var a = 0; a < 3; a++) {
    let x = (vec3<f32>(c) + shift(a)) * u.h;
    let s = solid(x, 0.0);
    if (s.w <= 0.0 && c[a] > 0 && c[a] < u.n[a] && all(c < u.n + axis(a))) { 
      vel[i][a] = moves(x, s)[a];
    }
    atomicStore(&acc[7u * i + 4u + u32(a)], bitcast<i32>(s.w));
    atomicStore(&acc[7u * i + u32(a)], bitcast<i32>(vel[i][a]));
  }
  atomicStore(&acc[7u * i + 3u], bitcast<i32>(pres[i]));
  pres[i] = 0.0;
  old[i].w = 0.0;
  // Whether any liquid is about: where there is none, there is nothing to do.
  var near = 0.0;
  for (var k = 0; k < 27; k++) {
    let q = c + vec3<i32>(k % 3, (k / 3) % 3, k / 9) - 1;
    if (within(q)) { near = max(near, cell[id(q)].z); }
  }
  cell[i].w = near;
  if (within(c)) { old[i].w = max(cell[i].z, f32(solid((vec3<f32>(c) + 0.5) * u.h, 0.0).w < 0.0)); }
}
@compute @workgroup_size(4, 4, 4) fn restore(@builtin(global_invocation_id) g: vec3<u32>) {
  let c = vec3<i32>(g);
  if (any(c > u.n)) { return; }
  let i = id(c);
  pres[i] += bitcast<f32>(atomicLoad(&acc[7u * i + 3u]));
}
fn off(i: u32, a: i32) -> f32 { return bitcast<f32>(atomicLoad(&acc[7u * i + 4u + u32(a)])); }
// A face's neighbour in a solid stands for the solid's skin on the way there.
fn nearer(d: f32, i: u32, a: i32) -> f32 {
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
fn row(c: vec3<i32>, a: i32, search: bool) -> vec2<f32> {
  let e = axis(a);
  let i = id(c);
  let m = id(c - e);
  let d = off(i, a);
  let mass = 0.5 * (cell[i].z + cell[m].z);
  let ahead = 2.0 * u.thick * counts(c) * nearer(d, id(c + e), a);
  let behind = 2.0 * u.thick * counts(c - e) * nearer(d, m, a);
  var all_ = mass + ahead + behind;
  var sum = ahead * speed(id(c + e), a, search) + behind * speed(m, a, search);
  let own = counts(c) + counts(c - e);
  for (var b = 0; b < 3; b++) {
    if (b == a) { continue; }
    let f = axis(b);
    for (var s = 0; s < 2; s++) {
      let way = f32(2 * s - 1);
      let next = c + (2 * s - 1) * f;
      if (next[b] < 0 || next[b] >= u.n[b]) { all_ += u.thick * own; continue; } // the glass, half a cell off
      let w = 0.25 * u.thick * (own + counts(next) + counts(next - e));
      let close = nearer(d, id(next), a);
      let k = c + s * f;
      all_ += w * close;
      sum += w * (close * speed(id(next), a, search) + way * (speed(id(k), b, search) - speed(id(k - e), b, search)));
    }
  }
  return vec2<f32>(all_, all_ * speed(i, a, search) - sum);
}

// Conjugate gradients: in fine, which only the picture needs, a node has what
// is left over (0 to 2), the way to go (3 to 5), what going there does (6 to
// 8) and one over the diagonal (9 to 11). After them come the sums of the groups, and before those the numbers
// of a round: what is left, squared, and the length of the next stride.
fn sums() -> u32 { return 12u * u32((u.n.x + 1) * (u.n.y + 1) * (u.n.z + 1)); }
var<workgroup> part_: array<f32, 64>;
fn gather(w: vec3<u32>, l: u32) {
  if (l == 0u) {
    var t = 0.0;
    for (var k = 0; k < 64; k++) { t += part_[k]; }
    let s = vec3<u32>(u.n + 4) / 4u;
    atomicStore(&fine[sums() + 4u + w.x + s.x * (w.y + s.y * w.z)], bitcast<i32>(t));
  }
}
@compute @workgroup_size(4, 4, 4) fn begin(@builtin(global_invocation_id) g: vec3<u32>, @builtin(workgroup_id) w: vec3<u32>, @builtin(local_invocation_index) l: u32) {
  let c = vec3<i32>(g);
  part_[l] = 0.0;
  if (all(c <= u.n)) {
    let i = id(c);
    for (var a = 0; a < 3; a++) {
      var rest = 0.0;
      var go = 0.0;
      var by = 0.0;
      if (free(c, a)) {
        let q = row(c, a, false);
        let mass = 0.5 * (cell[i].z + cell[id(c - axis(a))].z);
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
@compute @workgroup_size(4, 4, 4) fn tryout(@builtin(global_invocation_id) g: vec3<u32>, @builtin(workgroup_id) w: vec3<u32>, @builtin(local_invocation_index) l: u32) {
  let c = vec3<i32>(g);
  part_[l] = 0.0;
  if (all(c <= u.n)) {
    let i = id(c);
    for (var a = 0; a < 3; a++) {
      var does = 0.0;
      if (free(c, a)) { does = row(c, a, true).y; }
      hold(i, 6u + u32(a), does);
      part_[l] += does * held(i, 3u + u32(a));
    }
  }
  workgroupBarrier();
  gather(w, l);
}
@compute @workgroup_size(4, 4, 4) fn stride(@builtin(global_invocation_id) g: vec3<u32>, @builtin(workgroup_id) w: vec3<u32>, @builtin(local_invocation_index) l: u32) {
  let c = vec3<i32>(g);
  part_[l] = 0.0;
  if (all(c <= u.n)) {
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
@compute @workgroup_size(4, 4, 4) fn turn(@builtin(global_invocation_id) g: vec3<u32>) {
  let c = vec3<i32>(g);
  if (any(c > u.n)) { return; }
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
  let s = vec3<u32>(u.n + 4) / 4u;
  var t = 0.0;
  for (var k = l; k < s.x * s.y * s.z; k += 256u) { t += bitcast<f32>(atomicLoad(&fine[sums() + 4u + k])); }
  whole_[l] = t;
  workgroupBarrier();
  if (l != 0u) { return; }
  t = 0.0;
  for (var k = 0; k < 256; k++) { t += whole_[k]; }
  let had = bitcast<f32>(atomicLoad(&fine[sums()]));
  // Done where a hundred-thousandth is left: past that it divides rounding.
  let first = bitcast<f32>(atomicLoad(&fine[sums() + 3u]));
  if (ROUND == 0u) { atomicStore(&fine[sums() + 3u], bitcast<i32>(t)); }
  if (ROUND == 1u) { atomicStore(&fine[sums() + 1u], bitcast<i32>(select(0.0, had / t, t > 1e-20 && had > 1e-10 * first))); return; }
  if (ROUND == 2u) { atomicStore(&fine[sums() + 2u], bitcast<i32>(select(0.0, t / had, had > 1e-20 && had > 1e-10 * first))); }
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
  old[i].w = mix(old[i].w, sum * face[i].w, 1.6);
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
    }
    atomicStore(&acc[7u * i + u32(a)], bitcast<i32>(clamp(d, -0.25, 0.25)));
  }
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
    let w = face[i][a];
    if (w < 1.0 && c[a] > 0 && c[a] < u.n[a] && all(c < u.n + axis(a))) {
      let x = (vec3<f32>(c) + shift(a)) * u.h;
      let s = solid(x, 0.0);
      if (s.w > -2.0 * u.h) { v -= (1.0 - w) * dot(flow(x) - moves(x, s), s.xyz) * s[a]; }
    }
    atomicStore(&acc[7u * i + 3u + u32(a)], bitcast<i32>(v));
  }
}
@compute @workgroup_size(4, 4, 4) fn slid(@builtin(global_invocation_id) g: vec3<u32>) {
  let c = vec3<i32>(g);
  if (any(c > u.n)) { return; }
  let i = id(c);
  for (var a = 0; a < 3; a++) { vel[i][a] = bitcast<f32>(atomicLoad(&acc[7u * i + 3u + u32(a)])); }
}

@compute @workgroup_size(64) fn toParticles(@builtin(global_invocation_id) g: vec3<u32>) {
  if (g.x >= u.count) { return; }
  var q = part[g.x];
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
      ease[a] += w * bitcast<f32>(atomicLoad(&acc[7u * i + u32(a)]));
      lean[a] += vec3<f32>(up.x * s.y * s.z, s.x * up.y * s.z, s.x * s.y * up.z) * vel[i][a];
    }
  }
  var v = now + u.flip * (q.v.xyz - before);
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
  // Froth: fast water with air about it. It lasts a second or so.
  let c = clamp(vec3<i32>(x / u.h), vec3<i32>(0), u.n - 1);
  let thin = 1.0 - smoothstep(0.35, 0.95, cell[id(c)].y);
  let rough = smoothstep(0.7, 2.2, length(v));
  let swirl = smoothstep(18.0, 70.0, length(vec3<f32>(lean[2].y - lean[1].z, lean[0].z - lean[2].x, lean[1].x - lean[0].y)));
  let born = u.dt * 9.0 * thin * max(rough * 0.6, swirl);
  let foam = clamp(q.x.w + born * (1.0 - q.x.w) - u.dt * 0.9 * q.x.w, 0.0, 1.0);
  part[g.x] = P(vec4<f32>(x, foam), vec4<f32>(v, 0.0), vec4<f32>(lean[0], 0.0), vec4<f32>(lean[1], 0.0), vec4<f32>(lean[2], 0.0));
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
}
`;

const PARTICLE = 80; // bytes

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
      velocity,
      solid,
      viscosity = 1e-6,
      dt = 1 / 240,
      sweeps = 30,
    }
  ) {
    Object.assign(this, { device, size, cell, solid, viscosity, dt, sweeps });
    this.time = 0;
    // What moves by itself counts its time from here.
    this.since = 0;
    this.steps = 0;
    this.gravity = 9.81;
    this.flip = 0.96;
    this.even = 0.5; // how much of a crowd each step lets out
    this.easing = 8;
    this.ball = [0, 0, 0, 0];
    this.drift = [0, 0, 0];
    this.nodes = (size[0] + 1) * (size[1] + 1) * (size[2] + 1);
    const h = cell;
    const list = [];
    let seed = 7;
    const random = () => (seed = (seed * 16807) % 2147483647) / 2147483647;
    for (let k = 0; k < 2 * size[2]; k++)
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
          list.push(
            ...at,
            0,
            ...(velocity?.(...at) ?? [0, 0, 0]),
            0,
            0,
            0,
            0,
            0,
            0,
            0,
            0,
            0,
            0,
            0,
            0,
            0
          );
        }
    this.count = list.length / 20;
    const storage =
      GPUBufferUsage.STORAGE |
      GPUBufferUsage.COPY_SRC |
      GPUBufferUsage.COPY_DST;
    const buffer = (bytes, usage = storage) =>
      device.createBuffer({ size: bytes, usage });
    this.uniform = buffer(80, GPUBufferUsage.UNIFORM | GPUBufferUsage.COPY_DST);
    this.particles = buffer(Math.max(this.count, 1) * PARTICLE);
    device.queue.writeBuffer(this.particles, 0, new Float32Array(list));
    this.fineCount = 8 * size[0] * size[1] * size[2];
    this.buffers = [
      this.uniform,
      this.particles,
      buffer(this.nodes * 28), // acc
      buffer(this.nodes * 16), // vel
      buffer(this.nodes * 16), // old
      buffer(this.nodes * 16), // face
      buffer(this.nodes * 16), // cell
      buffer(this.nodes * 4), // pres
      buffer(this.fineCount * 8), // fine
    ];
    [this.fine] = this.buffers.slice(8);
  }

  async build() {
    const { device } = this;
    const module = device.createShaderModule({ code: WGSL(this.solid) });
    const bindGroupLayout = device.createBindGroupLayout({
      entries: this.buffers.map((_, binding) => ({
        binding,
        visibility: GPUShaderStage.COMPUTE,
        buffer: { type: binding === 0 ? "uniform" : "storage" },
      })),
    });
    this.group = device.createBindGroup({
      layout: bindGroupLayout,
      entries: this.buffers.map((buffer, binding) => ({
        binding,
        resource: { buffer },
      })),
    });
    const layout = device.createPipelineLayout({
      bindGroupLayouts: this.solid?.drawn
        ? [bindGroupLayout, this.solid.layout]
        : [bindGroupLayout],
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
    ];
    const made = await Promise.all([
      ...names.map((n) => make(n)),
      make("press", { SHADE: 0 }),
      make("press", { SHADE: 1 }),
      make("ease", { SHADE: 0 }),
      make("ease", { SHADE: 1 }),
      make("spread", { ROUND: 1 }),
      make("spread", { ROUND: 2 }),
      ...[0, 1, 2].map((ROUND) => make("total", { ROUND })),
    ]);
    this.pipes = Object.fromEntries(
      [
        ...names,
        ...["red", "black", "ease1", "ease2", "spread1", "spread2"],
        ...["total0", "total1", "total2"],
      ].map((n, i) => [n, made[i]])
    );
  }

  /** What a step's rubbing spreads over, in cells squared. */
  get thick() {
    const thick = (this.viscosity * this.dt) / this.cell ** 2;
    // Thinner than this the grid itself rubs more than the liquid does.
    return thick > 3e-4 ? thick : 0;
  }
  settings() {
    const [nx, ny, nz] = this.size;
    const data = new ArrayBuffer(80);
    new Int32Array(data, 0, 4).set([nx, ny, nz, this.count]);
    new Float32Array(data, 16).set([
      this.cell,
      this.dt,
      this.gravity,
      this.flip * Math.exp(-20 * this.thick),
      ...this.ball,
      ...this.drift,
      0,
      // The best over-relaxation for a box this size, a little under it.
      this.omega ?? 2 / (1 + Math.sin(Math.PI / Math.max(...this.size))) - 0.06,
      this.even,
      this.time - this.since + this.dt,
      this.thick,
    ]);
    this.device.queue.writeBuffer(this.uniform, 0, data);
  }

  /** `steps` steps of `dt`; what stands in the water moves once in all. */
  step(steps = 1, encoder = this.device.createCommandEncoder(), stamps) {
    this.settings();
    const [nx, ny, nz] = this.size;
    const pass = encoder.beginComputePass(
      stamps ? { timestampWrites: stamps } : undefined
    );
    pass.setBindGroup(0, this.group);
    if (this.solid?.drawn) pass.setBindGroup(1, this.solid.group);
    const run = (name, ...groups) => {
      pass.setPipeline(this.pipes[name]);
      pass.dispatchWorkgroups(...groups);
    };
    const many = Math.ceil(this.count / 64);
    const all = [nx, ny, nz].map((n) => Math.ceil((n + 1) / 4));
    const half = [Math.ceil(nx / 16), Math.ceil(ny / 8), Math.ceil(nz / 4)];
    const { thick } = this;
    const rounds =
      this.rounds ?? Math.min(Math.ceil(3 + 6 * Math.sqrt(thick)), 32);
    const press = (sweeps) => {
      run("balance", ...all);
      for (let s = 0; s < sweeps; s++) {
        run("red", ...half);
        run("black", ...half);
      }
      run("project", ...all);
    };
    for (let k = 0; k < steps; k++) {
      run("wipe", Math.ceil((this.nodes * 7) / 256));
      run("toGrid", many);
      run("grid", ...all);
      run("corners", ...all);
      run("fillCorners", ...all);
      press(this.sweeps);
      if (thick > 0) {
        run("keep", ...all);
        run("begin", ...all);
        run("total0", 1);
        for (let s = 0; s < rounds; s++) {
          run("tryout", ...all);
          run("total1", 1);
          run("stride", ...all);
          run("total2", 1);
          run("turn", ...all);
        }
        press(this.after ?? 12);
        run("restore", ...all);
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
      run("toParticles", many);
    }
    pass.end();
    this.time += steps * this.dt;
    this.steps += steps;
    return encoder;
  }

  /** Fills the finer grid the picture is drawn from. */
  field(encoder) {
    const pass = encoder.beginComputePass();
    pass.setBindGroup(0, this.group);
    if (this.solid?.drawn) pass.setBindGroup(1, this.solid.group);
    pass.setPipeline(this.pipes.wipeFine);
    pass.dispatchWorkgroups(Math.ceil((this.fineCount * 2) / 256));
    pass.setPipeline(this.pipes.draw);
    pass.dispatchWorkgroups(Math.ceil(this.count / 64));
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
    for (const b of this.buffers) b.destroy();
  }
}
