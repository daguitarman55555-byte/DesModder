// The picture of the 3D water: each pixel's ray is followed into the tank,
// bent at the surface, tinted by the water it crosses, and bent again on the
// way out. The light on the floor is thrown there ray by ray as well.

import { SURFACE } from "./equation.js";
import { KINDS, STRIDE } from "./solver.js";

const FIELD = /* wgsl */ `
@group(0) @binding(0) var<storage, read> fine: array<i32>;
@group(0) @binding(1) var source: texture_3d<f32>;
@group(0) @binding(2) var to: texture_storage_3d<rgba16float, write>;
override AXIS: i32 = 0;
@compute @workgroup_size(4, 4, 4) fn load(@builtin(global_invocation_id) g: vec3<u32>) {
  let s = textureDimensions(to);
  if (any(g >= s)) { return; }
  let i = 2u * (g.x + s.x * (g.y + s.y * g.z));
  textureStore(to, g, vec4<f32>(f32(fine[i]), f32(fine[i + 1u]), 0.0, 0.0) / 524288.0);
}
@compute @workgroup_size(4, 4, 4) fn blur(@builtin(global_invocation_id) g: vec3<u32>) {
  let s = vec3<i32>(textureDimensions(to));
  let c = vec3<i32>(g);
  if (any(c >= s)) { return; }
  var e = vec3<i32>(0);
  e[AXIS] = 1;
  var v = 0.375 * textureLoad(source, c, 0);
  v += 0.25 * (textureLoad(source, max(c - e, vec3<i32>(0)), 0) + textureLoad(source, min(c + e, s - 1), 0));
  v += 0.0625 * (textureLoad(source, max(c - 2 * e, vec3<i32>(0)), 0) + textureLoad(source, min(c + 2 * e, s - 1), 0));
  textureStore(to, c, v);
}`;

/** Several liquids: each cell's colours, by how much it holds of each. */
const TINT = /* wgsl */ `
@group(0) @binding(0) var<storage, read> held: array<i32>;
@group(0) @binding(1) var<uniform> inks: array<vec4<f32>, ${3 * KINDS}>;
@group(0) @binding(2) var a_: texture_storage_3d<rgba16float, write>;
@group(0) @binding(3) var b_: texture_storage_3d<rgba16float, write>;
@group(0) @binding(4) var c_: texture_storage_3d<rgba16float, write>;
@compute @workgroup_size(4, 4, 4) fn tint(@builtin(global_invocation_id) g: vec3<u32>) {
  let s = textureDimensions(a_);
  if (any(g >= s)) { return; }
  let i = ${STRIDE.mixed}u * (g.x + (s.x + 1u) * (g.y + (s.y + 1u) * g.z));
  var a = vec4<f32>(0.0); var b = a; var c = a;
  var all_ = 1e-6;
  for (var k = 0u; k < ${KINDS}u; k++) { all_ += f32(held[i + k]) / 524288.0; }
  for (var k = 0u; k < ${KINDS}u; k++) {
    var w = f32(held[i + k]) / 524288.0;
    // What does not mix is there in drops, and stains nothing round them.
    if (inks[3u * k + 2u].w > 0.5) { w *= w / all_; }
    a += w * inks[3u * k]; b += w * inks[3u * k + 1u]; c += w * inks[3u * k + 2u];
  }
  textureStore(a_, g, a); textureStore(b_, g, b); textureStore(c_, g, c);
}`;
/** A liquid as three lots of four, which add up by how much there is of each. */
const inked = ({ drink, glow, bend, froth, metal, apart }) => [
  ...drink,
  1,
  // What a metre of it gives back: so the stronger colour shows in a mixture.
  ...glow.map((c, i) => c * drink[i]),
  metal ? 1 : 0,
  bend,
  froth,
  0,
  apart ? 1 : 0,
];

const SCENE = (solid, mixed) => /* wgsl */ `
struct V {
  eye: vec4<f32>, right: vec4<f32>, up: vec4<f32>, ahead: vec4<f32>, // w: aspect, zoom, pixel, dark
  room: vec4<f32>, // the tank's size, and a cell
  ball: vec4<f32>,
  sun: vec4<f32>, // w: the time
  drink: vec4<f32>, // what a metre of the liquid takes of the light; how it bends
  glow: vec4<f32>, // the colour it has of its own; w: whether a metal
  also: vec4<f32>, // how it froths, whether the tank's edges show
  back: mat4x4<f32>, on: mat4x4<f32>, // over a graph: from the screen, and to it
};
${SURFACE(solid)}
const GRAPH = ${Boolean(solid)};     // a graph stands in the water
const FLOOR = ${Boolean(solid?.graph)}; // and is a floor
fn inRock(p: vec3<f32>) -> bool { return GRAPH && level(p, v.sun.w) < 0.0; }
${solid?.drawn ? "fn away(p: vec3<f32>) -> f32 { return level(p, v.sun.w); }" : "fn away(p: vec3<f32>) -> f32 { return surface(p, v.sun.w).w; }"}
@group(0) @binding(0) var<uniform> v: V;
@group(0) @binding(1) var field: texture_3d<f32>;
@group(0) @binding(2) var soft: sampler;
// The liquid the ray is at, as in V.
const MIXED = ${Boolean(mixed)};
var<private> drink_: vec4<f32>;
var<private> glow_: vec4<f32>;
var<private> froth_: f32;
${
  mixed
    ? `@group(0) @binding(5) var tintA: texture_3d<f32>;
@group(0) @binding(6) var tintB: texture_3d<f32>;
@group(0) @binding(7) var tintC: texture_3d<f32>;`
    : ""
}
fn ink(p: vec3<f32>) {
  drink_ = v.drink; glow_ = v.glow; froth_ = v.also.x;
  ${
    mixed
      ? `if (p.x < -0.5) { return; }
  let at = p / v.room.xyz;
  let a = textureSampleLevel(tintA, soft, at, 0.0);
  if (a.w < 1e-3) { return; }
  let b = textureSampleLevel(tintB, soft, at, 0.0);
  let c = textureSampleLevel(tintC, soft, at, 0.0) / a.w;
  drink_ = vec4<f32>(a.xyz / a.w, c.x);
  glow_ = vec4<f32>(b.xyz / max(a.xyz, vec3<f32>(1e-5)), b.w / a.w);
  froth_ = c.y;`
      : ""
  }
}
fn wet(p: vec3<f32>) -> vec2<f32> { return textureSampleLevel(field, soft, p / v.room.xyz, 0.0).xy; }
fn normal(p: vec3<f32>) -> vec3<f32> {
  let e = 0.7 * v.room.w;
  let x = vec3<f32>(e, 0.0, 0.0); let y = vec3<f32>(0.0, e, 0.0); let z = vec3<f32>(0.0, 0.0, e);
  let g = vec3<f32>(wet(p - x).x - wet(p + x).x, wet(p - y).x - wet(p + y).x, wet(p - z).x - wet(p + z).x);
  return g / max(length(g), 1e-5);
}
fn meet(o: vec3<f32>, d: vec3<f32>) -> f32 { // the ball
  if (v.ball.w <= 0.0) { return 1e9; }
  let q = o - v.ball.xyz;
  let b = dot(q, d);
  let k = b * b - dot(q, q) + v.ball.w * v.ball.w;
  if (k < 0.0) { return 1e9; }
  let t = -b - sqrt(k);
  return select(1e9, t, t > 1e-4);
}`;

// Beside a solid the blur takes water for less than it is. Here it is given
// back, and carried on a little into the solid, so the two meet flush.
const MEND = (solid) => /* wgsl */ `${SCENE(solid)}
@group(0) @binding(3) var mended: texture_storage_3d<rgba16float, write>;
@compute @workgroup_size(4, 4, 4) fn mend(@builtin(global_invocation_id) g: vec3<u32>) {
  let s = textureDimensions(mended);
  if (any(g >= s)) { return; }
  let h = v.room.w;
  let p = (vec3<f32>(g) + 0.5) * 0.5 * h;
  var near = surface(p, v.sun.w);
  if (v.ball.w > 0.0) {
    let q = p - v.ball.xyz;
    let r = max(length(q), 1e-6);
    if (r - v.ball.w < near.w) { near = vec4<f32>(q / r, r - v.ball.w); }
  }
  let off = max(near.w, 0.8 * h);
  let seen = textureSampleLevel(field, soft, (p + (off - near.w) * near.xyz) / v.room.xyz, 0.0);
  textureStore(mended, g, seen / (0.5 + 0.5 * tanh(1.1 * off / h)));
}`;

const LIGHT = (solid, mixed) => /* wgsl */ `${SCENE(solid, mixed)}
@group(0) @binding(3) var<storage, read_write> hits: array<atomic<i32>>;
@group(0) @binding(4) var floor_: texture_storage_2d<rgba16float, write>;
@compute @workgroup_size(64) fn clear(@builtin(global_invocation_id) g: vec3<u32>) {
  if (g.x < arrayLength(&hits)) { atomicStore(&hits[g.x], 0); }
}
// Three by three rays for each point of the floor.
@compute @workgroup_size(8, 8) fn throw_(@builtin(global_invocation_id) g: vec3<u32>) {
  ink(vec3<f32>(-1.0));
  let s = vec2<f32>(textureDimensions(floor_));
  let down = normalize(v.sun.xyz);
  let top = v.room.y - 0.5 * v.room.w;
  // Aimed at an even net of places on the floor and beside it, since the sun
  // comes in through the glass of the sides too.
  let aim = (vec2<f32>(g.xy) + 0.5) / (3.0 * s) * v.room.xz + min(down.xz / -down.y * top, vec2<f32>(0.0));
  let lean = -down.xz / down.y;
  var p = vec3<f32>(aim.x - lean.x * top, top, aim.y - lean.y * top);
  let step = 0.5 * v.room.w;
  var d = down;
  let far = top / -down.y;
  var strength = 1.0;
  // Where it comes in, and whether through a side.
  let q0 = (select(v.room.xyz, vec3<f32>(0.0), d > vec3<f32>(0.0)) - p) / d;
  var t = max(max(q0.x, q0.z), 0.0) + 1e-4;
  if (t >= far || meet(p, d) < far) { return; }
  let e = p + d * t;
  if (any(e.xz < vec2<f32>(0.0)) || any(e.xz > v.room.xz)) { return; }
  if (t > 2e-4 && wet(e).x > 0.5) {
    let n = select(vec3<f32>(0.0, 0.0, -sign(d.z)), vec3<f32>(-sign(d.x), 0.0, 0.0), q0.x > q0.z);
    p = e;
    ink(p + 0.02 * d);
    d = refract(d, n, 1.0 / drink_.w);
    if (meet(p, d) < 1e8) { return; }
    t = 1e9;
  }
  // Where there is no water at all the blur has none for two cells about, so a
  // ray may go on by one and a half.
  var stride = step;
  while (t < far) {
    t += stride;
    var near = 1e9;
    if (GRAPH) { near = away(p + d * t); }
    if (near < 0.0) { p += d * t; d = vec3<f32>(0.0); break; }
    let here = wet(p + d * t).x;
    if (here <= 0.5) { stride = select(step, clamp(0.8 * near, step, 3.0 * step), here < 1e-4); }
    if (here > 0.5) {
      var lo = t - stride; var hi = t;
      for (var k = 0; k < 5; k++) { let m = 0.5 * (lo + hi); if (wet(p + d * m).x > 0.5) { hi = m; } else { lo = m; } }
      p += d * hi;
      ink(p + v.room.w * d);
      d = refract(d, normal(p), 1.0 / drink_.w);
      strength = 0.97 * (1.0 - 0.6 * clamp(wet(p).y * 3.0, 0.0, 1.0));
      if (dot(d, d) < 0.5 || meet(p, d) < 1e8) { return; }
      break;
    }
  }
  if (GRAPH) {
    // Down to the graph. A floor is lit where the ray lands, all else shades.
    // Nothing is nearer than the nearest is: so far it goes at once.
    for (var k = 0; k < 400 && d.y < -0.05 && p.y > 0.0; k++) {
      let near = away(vec3<f32>(v.room.x - abs(v.room.x - abs(p.x)), p.y, v.room.z - abs(v.room.z - abs(p.z))));
      if (near < 0.0) { d = vec3<f32>(0.0); break; }
      p += d * max(step, 0.8 * near);
    }
    if (d.y == 0.0) {
      if (!FLOOR) { return; }
      d = vec3<f32>(0.0, -1.0, 0.0);
    }
  }
  if (d.y > -0.05) { return; }
  // Water throws what meets the glass from inside back in.
  let r = p.xz - d.xz / d.y * p.y;
  let q = v.room.xz - abs(v.room.xz - abs(r));
  let c = q / v.room.xz * s - 0.5;
  let b = floor(c); let f = c - b;
  for (var k = 0; k < 4; k++) {
    let o = vec2<f32>(f32(k & 1), f32(k >> 1));
    let i = b + o;
    if (any(i < vec2<f32>(0.0)) || any(i >= s)) { continue; }
    let w = mix(1.0 - f, f, o);
    atomicAdd(&hits[u32(i.x) + u32(i.y) * u32(s.x)], i32(strength * w.x * w.y * 1024.0));
  }
}
@compute @workgroup_size(8, 8) fn gather(@builtin(global_invocation_id) g: vec3<u32>) {
  let s = vec2<i32>(textureDimensions(floor_));
  let c = vec2<i32>(g.xy);
  if (any(c >= s)) { return; }
  var sum = 0.0; var all_ = 0.0;
  for (var j = -1; j <= 1; j++) { for (var i = -1; i <= 1; i++) {
    let q = c + vec2<i32>(i, j);
    if (any(q < vec2<i32>(0)) || any(q >= s)) { continue; }
    let w = f32((2 - abs(i)) * (2 - abs(j)));
    sum += w * f32(atomicLoad(&hits[u32(q.x + q.y * s.x)])); all_ += w;
  } }
  textureStore(floor_, c, vec4<f32>(sum / all_ / 1024.0 / 9.0, 0.0, 0.0, 1.0));
}`;

// Over a graph all that is seen through the water is the graph's own picture,
// looked up where the bent ray ends: nothing of the graph is drawn again.
const VIEW = (solid, over, mixed) => /* wgsl */ `${SCENE(solid, mixed)}
const OVER = ${Boolean(over)};
${
  over
    ? `@group(0) @binding(4) var picture: texture_2d<f32>;
// The point of the screen that is being drawn.
var<private> own_: vec2<f32>;
// Whether the graph itself stands before this place, seen past the water.
fn hidden(p: vec3<f32>) -> bool {
  if (!GRAPH) { return false; }
  let c = v.on * vec4<f32>(p, 1.0);
  let e = v.back * vec4<f32>(c.xy / c.w, -1.0, 1.0);
  let d = normalize(e.xyz / e.w - p);
  let h = v.room.w;
  var t = 1.5 * h;
  for (var k = 0; k < 60; k++) {
    let x = p + t * d;
    if (any(x < vec3<f32>(0.0)) || any(x > v.room.xyz)) { return false; }
    let near = away(x);
    if (near < 0.0) { return true; }
    t += max(0.5 * h, 0.8 * near);
  }
  return false;
}
// Where that is so the picture has the graph's other side there. Seen straight
// on, without the water's bending, is the nearest there is to it.
fn seenAt(p: vec3<f32>) -> vec3<f32> {
  let c = v.on * vec4<f32>(p, 1.0);
  let at = select(vec2<f32>(0.5, -0.5) * c.xy / c.w + 0.5, own_, hidden(p));
  let q = textureSampleLevel(picture, soft, at, 0.0);
  return q.rgb + (1.0 - q.a) * paper();
}
// A sheet stands in the water as a plate, thicker than the graph draws it: past
// its rim nothing is seen, and there a ray goes on through. Whether this is
// such a place: no deeper than a plate is, and bare paper, as the corner is.
fn bare(p: vec3<f32>) -> bool {
  if (away(p) < -0.85 * v.room.w) { return false; }
  let c = v.on * vec4<f32>(p, 1.0);
  let q = textureSampleLevel(picture, soft, vec2<f32>(0.5, -0.5) * c.xy / c.w + 0.5, 0.0);
  let off = abs(q - textureLoad(picture, vec2<i32>(1), 0));
  return max(off.x, max(off.y, off.z)) < 0.006;
}`
    : `var<private> own_: vec2<f32>;
fn seenAt(p: vec3<f32>) -> vec3<f32> { return paper(); }
fn bare(p: vec3<f32>) -> bool { return false; }`
}
@group(0) @binding(3) var lit: texture_2d<f32>;
@vertex fn vs(@builtin(vertex_index) i: u32) -> @builtin(position) vec4<f32> {
  return vec4<f32>(f32(i & 1u) * 4.0 - 1.0, f32(i >> 1u) * 4.0 - 1.0, 0.0, 1.0);
}
fn paper() -> vec3<f32> { return mix(vec3<f32>(1.0), vec3<f32>(0.02), v.ahead.w); }
fn sky(d: vec3<f32>) -> vec3<f32> {
  let day = mix(vec3<f32>(0.80, 0.87, 0.92), vec3<f32>(0.98, 0.99, 1.0), smoothstep(-0.1, 0.7, d.y));
  let night = mix(vec3<f32>(0.03, 0.05, 0.08), vec3<f32>(0.16, 0.22, 0.30), smoothstep(0.0, 0.8, d.y));
  let s = max(dot(d, -normalize(v.sun.xyz)), 0.0);
  return mix(day, night, v.ahead.w) + vec3<f32>(1.0, 0.97, 0.9) * (0.9 * pow(s, 900.0) + 0.12 * pow(s, 30.0));
}
// Lines a tenth of a metre apart, as wide on the screen near and far.
fn ruled(p: vec2<f32>, wide: f32) -> f32 {
  let q = abs(fract(p * 10.0 - 0.5) - 0.5) / 10.0;
  let w = 0.7 * wide;
  let fade = clamp(0.012 / wide - 0.15, 0.0, 1.0);
  return fade * (1.0 - smoothstep(0.0, 1.6 * w, min(q.x, q.y)));
}
fn ground(p: vec3<f32>, slant: f32, far: f32) -> vec3<f32> {
  let inside = p.x > 0.0 && p.z > 0.0 && p.x < v.room.x && p.z < v.room.z;
  if (OVER) {
    let light = textureSampleLevel(lit, soft, p.xz / v.room.xz, 0.0).x;
    return seenAt(p) * (0.70 + 0.30 * min(light, 2.2));
  }
  let wide = far * v.up.w * v.right.w / max(slant, 0.15) + 1e-5;
  var c = paper();
  let line = mix(vec3<f32>(0.80), vec3<f32>(0.30), v.ahead.w);
  c = mix(c, line, 0.9 * ruled(p.xz, wide));
  if (inside) {
    let light = textureSampleLevel(lit, soft, p.xz / v.room.xz, 0.0).x;
    let l = 0.52 + 0.48 * min(light, 2.8);
    c = c * l + v.ahead.w * vec3<f32>(0.05, 0.10, 0.13) * light;
  } else {
    let q = p.xz - 0.5 * v.room.xz;
    c = mix(c, paper(), smoothstep(1.0, 1.9, length(q)));
  }
  return c;
}
fn around(o: vec3<f32>, d: vec3<f32>, far: f32) -> vec3<f32> {
  if (OVER) { return seenAt(o); }
  if (d.y < -1e-3) { let t = -o.y / d.y; return ground(o + d * t, -d.y, far + t); }
  return paper();
}
fn metal(p: vec3<f32>, d: vec3<f32>, under: bool) -> vec3<f32> {
  let n = normalize(p - v.ball.xyz);
  let l = -normalize(v.sun.xyz);
  let r = reflect(d, n);
  let shine = pow(max(dot(r, l), 0.0), 60.0);
  let base = vec3<f32>(0.90, 0.36, 0.16);
  var c = base * (0.30 + 0.62 * max(dot(n, l), 0.0) + 0.14 * n.y);
  c += 0.10 * sky(r) * (0.3 + 0.7 * pow(1.0 + dot(n, d), 3.0));
  return c + select(0.7, 0.25, under) * shine;
}
// The graph: its colour, the lines of its paper drawn on it, and the light.
const ROCK = vec3<f32>(0.70, 0.55, 0.95);
fn rock(p: vec3<f32>, d: vec3<f32>, far: f32) -> vec3<f32> {
  if (OVER) {
    let light = textureSampleLevel(lit, soft, p.xz / v.room.xz, 0.0).x;
    return seenAt(p) * (0.78 + 0.22 * min(light, 2.2));
  }
  let n = surface(p, v.sun.w).xyz;
  let l = -normalize(v.sun.xyz);
  let wide = far * v.up.w * v.right.w / max(abs(dot(n, d)), 0.2) + 1e-5;
  let q = abs(fract(p * 10.0 - 0.5) - 0.5) / 10.0 / max(sqrt(1.0 - n * n), vec3<f32>(0.05));
  let least = min(q.x, min(q.z, select(q.y, 1.0, FLOOR)));
  let line = clamp(0.02 / wide - 0.15, 0.0, 1.0) * (1.0 - smoothstep(0.4 * wide, 1.4 * wide, least));
  var light = 0.95;
  if (FLOOR) { light = min(textureSampleLevel(lit, soft, p.xz / v.room.xz, 0.0).x, 3.0); }
  let base = mix(ROCK, ROCK * 0.45, 0.75 * line);
  let bright = 0.34 + 0.10 * n.y + 0.62 * light * max(dot(n, l), 0.0);
  return base * bright * mix(1.0, 0.85, v.ahead.w);
}
// A liquid nothing is seen through shows how it lies by its light.
fn shaded(n: vec3<f32>, d: vec3<f32>) -> vec3<f32> {
  let l = -normalize(v.sun.xyz);
  let dense = smoothstep(8.0, 40.0, min(drink_.x, min(drink_.y, drink_.z)));
  return glow_.rgb * mix(1.0, 0.62 + 0.42 * max(dot(n, l), 0.0) + 0.08 * n.y, dense);
}
fn mirror(n: vec3<f32>, d: vec3<f32>) -> vec3<f32> {
  let r = reflect(d, n);
  let up = smoothstep(-0.35, 0.45, r.y);
  let far = mix(vec3<f32>(0.20, 0.21, 0.23), vec3<f32>(0.93, 0.95, 0.98), up) * mix(1.0, 0.6, v.ahead.w);
  let s = pow(max(dot(r, -normalize(v.sun.xyz)), 0.0), 80.0);
  return glow_.rgb * far + 0.8 * s;
}
fn fresnel(c: f32) -> f32 {
  let k = (drink_.w - 1.0) / (drink_.w + 1.0);
  return k * k + (1.0 - k * k) * pow(1.0 - clamp(c, 0.0, 1.0), 5.0);
}
fn edge(p: vec3<f32>, wide: f32) -> f32 {
  // Near two walls at once: an edge of the tank.
  let a = min(p, v.room.xyz - p);
  let least = min(a.x, min(a.y, a.z));
  let most = max(a.x, max(a.y, a.z));
  let second = a.x + a.y + a.z - least - most;
  return 1.0 - smoothstep(0.8 * wide, 2.0 * wide, second);
}
fn leave(o: vec3<f32>, d: vec3<f32>) -> f32 {
  let t = (select(vec3<f32>(0.0), v.room.xyz, d > vec3<f32>(0.0)) - o) / d;
  return min(t.x, min(t.y, t.z));
}
// Which way the k-th thing told of the liquid here grows less: how a cloud of milk or
// a drop of mercury in the water lies.
fn lies(p: vec3<f32>, k: i32) -> vec3<f32> {
  let e = 0.8 * v.room.w;
  var g = vec3<f32>(0.0);
  for (var a = 0; a < 3; a++) {
    var way = vec3<f32>(0.0);
    way[a] = e;
    g[a] = told(p - way)[k] - told(p + way)[k];
  }
  return g / max(length(g), 1e-5);
}
// How little is seen through it, and how far it is a metal.
fn told(p: vec3<f32>) -> vec2<f32> {
  ink(p);
  return vec2<f32>(min(min(drink_.x, min(drink_.y, drink_.z)), 40.0), glow_.w);
}
@fragment fn fs(@builtin(position) at: vec4<f32>) -> @location(0) vec4<f32> {
  ink(vec3<f32>(-1.0));
  let px = v.up.w;
  let s = vec2<f32>(at.x * px - v.eye.w, 1.0 - at.y * px) * v.right.w;
  var d = normalize(v.ahead.xyz + s.x * v.right.xyz + s.y * v.up.xyz);
  var o = v.eye.xyz;
  if (OVER) {
    let c = vec2<f32>(at.xy * px) * vec2<f32>(1.0 / v.eye.w, -1.0) + vec2<f32>(-1.0, 1.0);
    own_ = vec2<f32>(0.5, -0.5) * c + 0.5;
    let p0 = v.back * vec4<f32>(c, -1.0, 1.0);
    let p1 = v.back * vec4<f32>(c, 1.0, 1.0);
    o = p0.xyz / p0.w;
    d = normalize(p1.xyz / p1.w - o);
  }
  d = select(d, vec3<f32>(1e-6), abs(d) < vec3<f32>(1e-6));
  let a = (vec3<f32>(0.0) - o) / d;
  let b = (v.room.xyz - o) / d;
  let lo = min(a, b);
  let near = max(max(lo.x, lo.y), max(lo.z, 0.0));
  let hi = max(a, b);
  if (near >= min(hi.x, min(hi.y, hi.z))) { if (OVER) { return vec4<f32>(0.0); } return vec4<f32>(around(o, d, 0.0), 1.0); }
  let frame = mix(vec3<f32>(0.45, 0.50, 0.54), vec3<f32>(0.55, 0.62, 0.68), v.ahead.w);
  var far = near;
  let wide = far * px * v.right.w;
  o += d * (near + 1e-5);
  var seen = vec3<f32>(0.0);
  var clear_ = vec3<f32>(1.0);
  let front = 0.75 * edge(o, wide) * v.also.y;
  seen += front * frame; clear_ *= 1.0 - front;
  let ds = 0.5 * v.room.w;
  // The graph cut by the glass.
  let rim_ = inRock(o);
  if (rim_ && !bare(o)) {
    if (OVER) { return vec4<f32>(seen, front); }
    let rim = 1.0 - smoothstep(0.0, 2.0 * wide, -surface(o, v.sun.w).w);
    return vec4<f32>(seen + clear_ * ROCK * mix(0.50, 0.85, rim) * mix(1.0, 0.8, v.ahead.w), 1.0);
  }
  var inside = !rim_ && wet(o).x > 0.5;
  var met = inside;
  var colour = glow_.rgb;
  var faces = vec3<f32>(0.0, 1.0, 0.0);
  var dense = 0.0;
  if (inside) { // through the glass, straight into water
    ink(o + v.room.w * d);
    let n = -vec3<f32>(vec3<bool>(near == lo.x, near == lo.y, near == lo.z)) * sign(d);
    if (glow_.w > 0.5) { return vec4<f32>(seen + clear_ * mirror(n, d), 1.0); }
    colour = shaded(n, d);
    faces = n;
    dense = drink_.x;
    let f = fresnel(-dot(d, n));
    seen += clear_ * f * sky(reflect(d, n));
    clear_ *= 1.0 - f;
    d = refract(d, n, 1.0 / drink_.w);
  }
  var budget = 420;
  for (var turn = 0; turn < 7; turn++) {
    let out = leave(o, d);
    let ball = meet(o, d);
    let end = min(out, ball);
    var t = 0.0;
    var crossed = false;
    var struck = false;
    var froth = 0.0;
    var shut = false;
    var stride = ds;
    while (t < end && budget > 0) {
      budget--;
      let next = min(t + stride, end);
      if (MIXED && inside) {
        let here = o + d * 0.5 * (t + next);
        ink(here);
        if (glow_.w > 0.5) {
          let n = lies(here, 1);
          ink(here + 0.5 * v.room.w * d);
          seen += clear_ * mirror(n, d);
          shut = true;
          break;
        }
        let least = min(drink_.x, min(drink_.y, drink_.z));
        if (least > 6.0 && dense <= 6.0) { faces = lies(here, 0); ink(here); }
        dense = least;
        let keep = exp(-drink_.xyz * (next - t));
        seen += clear_ * (1.0 - keep) * shaded(faces, d);
        clear_ *= keep;
      }
      let rock_ = inRock(o + d * next);
      if (rock_ && next < end && bare(o + d * next)) { t = next; continue; }
      if (rock_) {
        var x = t; var y = next;
        for (var k = 0; k < 7; k++) { let m = 0.5 * (x + y); if (inRock(o + d * m)) { y = m; } else { x = m; } }
        if (inside) { froth += wet(o + d * x).y * (x - t); }
        t = x; struck = true; break;
      }
      let w = wet(o + d * next);
      // In empty air the blur has nothing for two cells about: there it may go
      // on by one and a half, if the graph is no nearer; deep in water by one.
      stride = ds;
      if ((!inside && w.x < 1e-4) || (inside && w.x > 0.98)) {
        stride = select(3.0, 2.0, inside) * ds;
        if (GRAPH) { stride = clamp(0.8 * away(o + d * next), ds, stride); }
      }
      if (inside) { froth += w.y * (next - t); }
      if ((w.x > 0.5) != inside) {
        var x = t; var y = next;
        for (var k = 0; k < 5; k++) { let m = 0.5 * (x + y); if ((wet(o + d * m).x > 0.5) != inside) { y = m; } else { x = m; } }
        t = y; crossed = true; break;
      }
      t = next;
      if (next >= end) { break; }
    }
    if (shut) { break; }
    if (inside) {
      let white = 1.0 - exp(-froth * 55.0 * froth_);
      if (!MIXED) {
        let keep = exp(-drink_.xyz * t);
        seen += clear_ * (1.0 - keep) * colour;
        clear_ *= keep;
      }
      seen += clear_ * white * mix(0.93, 0.62, v.ahead.w);
      clear_ *= 1.0 - white;
    }
    far += t;
    o += d * t;
    if (OVER && !met && !crossed) { return vec4<f32>(seen, front); }
    if (struck) { seen += clear_ * rock(o, d, far); break; }
    if (!crossed || max(clear_.x, max(clear_.y, clear_.z)) < 0.01) {
      if (ball <= out) { seen += clear_ * metal(o, d, inside); break; }
      let rim = 0.6 * edge(o, far * px * v.right.w) * v.also.y;
      seen += clear_ * rim * frame; clear_ *= 1.0 - rim;
      if (o.y < 1e-3) { seen += clear_ * ground(vec3<f32>(clamp(o.x, 1e-4, v.room.x - 1e-4), 0.0, clamp(o.z, 1e-4, v.room.z - 1e-4)), abs(d.y), far); break; }
      if (!inside) { seen += clear_ * around(o, d, far); break; }
      // Out through the glass, or thrown back by it.
      let a2 = min(o, v.room.xyz - o);
      let m = min(a2.x, min(a2.y, a2.z));
      let n = -vec3<f32>(vec3<bool>(a2.x == m, a2.y == m, a2.z == m)) * sign(d);
      let r = refract(d, n, drink_.w);
      if (dot(r, r) < 0.5) { d = reflect(d, n); o += d * 1e-4 + n * 1e-4; continue; }
      seen += clear_ * around(o, r, far);
      break;
    }
    var n = normal(o);
    met = true;
    ink(o + select(1.0, -1.0, inside) * 0.8 * v.room.w * d);
    if (!inside) {
      if (glow_.w > 0.5) { seen += clear_ * mirror(n, d); break; }
      colour = shaded(n, d);
      faces = n;
      dense = drink_.x;
    }
    let foam = clamp(wet(o).y * 2.2 - 0.12, 0.0, 0.92) * froth_;
    let l = 0.80 + 0.20 * max(dot(n, -normalize(v.sun.xyz)), 0.0);
    seen += clear_ * foam * l * mix(1.0, 0.7, v.ahead.w);
    clear_ *= 1.0 - foam;
    if (inside) { n = -n; }
    n = select(n, normalize(n - d * (dot(n, d) + 0.02)), dot(n, d) > 0.0);
    let r = refract(d, n, select(1.0 / drink_.w, drink_.w, inside));
    if (dot(r, r) < 0.5) { d = reflect(d, n); o += d * 0.3 * ds; continue; }
    // Schlick on the side with air, where the angle is the wider one.
    let f = fresnel(select(-dot(d, n), -dot(r, n), inside));
    seen += clear_ * f * select(sky(reflect(d, n)), colour, inside);
    clear_ *= 1.0 - f;
    d = r;
    inside = !inside;
    o += d * 0.25 * ds;
  }
  return vec4<f32>(seen, 1.0);
}`;

/** How a liquid looks: what a metre of it takes of red, green and blue. */
export const WATER = {
  drink: [2.6, 0.62, 0.36],
  glow: [0.1, 0.42, 0.52],
  bend: 1.333,
  froth: 1,
  metal: false,
};

/** The most cells of a tank's floor that have places of their own for light. */
const LIT = 64;

export class WaterLook {
  /**
   * Has what draws several liquids compiled beside the graph's own drawing,
   * which it held up for half a second. The browser gives the same programs
   * back when the look is made, for as long as these are kept.
   */
  static async prepare(device, water, format, over, mixed = true) {
    const soon = [];
    const later = {
      createComputePipeline: (d) =>
        soon.push(device.createComputePipelineAsync(d)),
      createRenderPipeline: (d) =>
        soon.push(device.createRenderPipelineAsync(d)),
    };
    const stand = new Proxy(device, {
      get(of, name) {
        const it = later[name] ?? of[name];
        return typeof it === "function" && !later[name] ? it.bind(of) : it;
      },
    });
    const { size, cell, solid, fine } = water;
    const like = { size, cell, solid, fine, shares: fine, mixed };
    new WaterLook(stand, like, format, over).destroy();
    const made = await Promise.all(soon);
    return made;
  }

  /** `over`: laid over a graph, whose picture is then this.picture. */
  constructor(device, water, format, over) {
    Object.assign(this, { device, water, format, over });
    const { size, cell } = water;
    this.liquid = WATER;
    /** All of them, by the numbers the particles bear, where there are several. */
    this.liquids = [WATER];
    const { mixed } = water;
    this.mixed = mixed;
    const drawn = (layout) =>
      water.solid?.drawn ? [layout, water.solid.layout] : [layout];
    this.room = size.map((n) => n * cell);
    const fine = size.map((n) => 2 * n);
    this.groups = fine.map((n) => Math.ceil(n / 4));
    const texture = () =>
      device.createTexture({
        size: fine,
        dimension: "3d",
        format: "rgba16float",
        usage:
          GPUTextureUsage.STORAGE_BINDING | GPUTextureUsage.TEXTURE_BINDING,
      });
    this.textures = [texture(), texture()];
    const [a, b] = this.textures.map((t) => t.createView());
    const module = device.createShaderModule({ code: FIELD });
    const layout = device.createBindGroupLayout({
      entries: [
        { binding: 0, visibility: 4, buffer: { type: "read-only-storage" } },
        { binding: 1, visibility: 4, texture: { viewDimension: "3d" } },
        {
          binding: 2,
          visibility: 4,
          storageTexture: { viewDimension: "3d", format: "rgba16float" },
        },
      ],
    });
    const group = (from, to) =>
      device.createBindGroup({
        layout,
        entries: [
          { binding: 0, resource: { buffer: water.fine } },
          { binding: 1, resource: from },
          { binding: 2, resource: to },
        ],
      });
    const compute = (module, entryPoint, layout, constants) =>
      device.createComputePipeline({
        layout: device.createPipelineLayout({
          bindGroupLayouts: drawn(layout),
        }),
        compute: { module, entryPoint, constants },
      });
    const blur = [0, 1, 2].map((AXIS) =>
      compute(module, "blur", layout, { AXIS })
    );
    // Load into b; then b, a, b, a ... twice over each axis ends in b, and a
    // is what it is mended into.
    this.field = [[compute(module, "load", layout), group(a, b)]];
    for (let k = 0; k < 6; k++)
      this.field.push([blur[k % 3], k % 2 ? group(a, b) : group(b, a)]);

    this.uniform = device.createBuffer({
      size: 288,
      usage: GPUBufferUsage.UNIFORM | GPUBufferUsage.COPY_DST,
    });
    const sampler = device.createSampler({
      magFilter: "linear",
      minFilter: "linear",
    });
    // Finer than this no more is seen of it, and it is most of a picture's work.
    const spots = [size[0], size[2]].map((n) => 4 * Math.min(n, LIT));
    this.spots = spots;
    const lit = device.createTexture({
      size: spots,
      format: "rgba16float",
      usage: GPUTextureUsage.STORAGE_BINDING | GPUTextureUsage.TEXTURE_BINDING,
    });
    const hits = device.createBuffer({
      size: spots[0] * spots[1] * 4,
      usage: GPUBufferUsage.STORAGE,
    });
    const shared = (stage) => [
      { binding: 0, visibility: stage, buffer: {} },
      { binding: 1, visibility: stage, texture: { viewDimension: "3d" } },
      { binding: 2, visibility: stage, sampler: {} },
    ];
    const resources = [
      { binding: 0, resource: { buffer: this.uniform } },
      { binding: 1, resource: a },
      { binding: 2, resource: sampler },
    ];
    const { solid } = water;
    const mendLayout = device.createBindGroupLayout({
      entries: [
        ...shared(4),
        {
          binding: 3,
          visibility: 4,
          storageTexture: { viewDimension: "3d", format: "rgba16float" },
        },
      ],
    });
    this.field.push([
      compute(
        device.createShaderModule({ code: MEND(solid) }),
        "mend",
        mendLayout
      ),
      device.createBindGroup({
        layout: mendLayout,
        entries: [
          resources[0],
          { binding: 1, resource: b },
          resources[2],
          { binding: 3, resource: a },
        ],
      }),
    ]);
    const tints = mixed ? this.tinting(compute) : [];
    const tinted = tints.map((t, i) => ({
      binding: 5 + i,
      resource: t.createView(),
    }));
    const tintedAt = (stage) =>
      tints.map((_, i) => ({
        binding: 5 + i,
        visibility: stage,
        texture: { viewDimension: "3d" },
      }));
    const lightLayout = device.createBindGroupLayout({
      entries: [
        ...shared(4),
        ...tintedAt(4),
        { binding: 3, visibility: 4, buffer: { type: "storage" } },
        {
          binding: 4,
          visibility: 4,
          storageTexture: { format: "rgba16float" },
        },
      ],
    });
    const light = device.createShaderModule({
      code: LIGHT(solid, mixed),
    });
    this.light = ["clear", "throw_", "gather"].map((n) =>
      compute(light, n, lightLayout)
    );
    this.lightGroup = device.createBindGroup({
      layout: lightLayout,
      entries: [
        ...resources,
        ...tinted,
        { binding: 3, resource: { buffer: hits } },
        { binding: 4, resource: lit.createView() },
      ],
    });
    this.viewLayout = device.createBindGroupLayout({
      entries: [
        ...shared(2),
        ...tintedAt(2),
        { binding: 3, visibility: 2, texture: {} },
        ...(over ? [{ binding: 4, visibility: 2, texture: {} }] : []),
      ],
    });
    const view = device.createShaderModule({
      code: VIEW(solid, over, mixed),
    });
    this.view = device.createRenderPipeline({
      layout: device.createPipelineLayout({
        bindGroupLayouts: drawn(this.viewLayout),
      }),
      vertex: { module: view, entryPoint: "vs" },
      fragment: { module: view, entryPoint: "fs", targets: [{ format }] },
    });
    this.seen = [
      ...resources,
      ...tinted,
      { binding: 3, resource: lit.createView() },
    ];
    if (!over) this.show();
    this.owned = [...this.textures, ...tints, lit, hits, this.uniform];
    if (mixed) this.owned.push(this.inks);
  }

  /** Makes what works out the colour of each cell, and where it is kept. */
  tinting(compute) {
    const { device, water } = this;
    const tints = [0, 1, 2].map(() =>
      device.createTexture({
        size: water.size,
        dimension: "3d",
        format: "rgba16float",
        usage:
          GPUTextureUsage.STORAGE_BINDING | GPUTextureUsage.TEXTURE_BINDING,
      })
    );
    this.inks = device.createBuffer({
      size: 48 * KINDS,
      usage: GPUBufferUsage.UNIFORM | GPUBufferUsage.COPY_DST,
    });
    const layout = device.createBindGroupLayout({
      entries: [
        { binding: 0, visibility: 4, buffer: { type: "read-only-storage" } },
        { binding: 1, visibility: 4, buffer: {} },
        ...tints.map((_, i) => ({
          binding: 2 + i,
          visibility: 4,
          storageTexture: { viewDimension: "3d", format: "rgba16float" },
        })),
      ],
    });
    // Beside a graph's solid, which this has no use for.
    const pipe = compute(
      device.createShaderModule({ code: TINT }),
      "tint",
      layout
    );
    this.tint = [
      pipe,
      device.createBindGroup({
        layout,
        entries: [
          { binding: 0, resource: { buffer: water.shares } },
          { binding: 1, resource: { buffer: this.inks } },
          ...tints.map((t, i) => ({
            binding: 2 + i,
            resource: t.createView(),
          })),
        ],
      }),
    ];
    return tints;
  }

  /** What the graph drew of itself, as a texture. */
  show(picture) {
    this.viewGroup = this.device.createBindGroup({
      layout: this.viewLayout,
      entries: picture
        ? [...this.seen, { binding: 4, resource: picture.createView() }]
        : this.seen,
    });
  }

  /** Where the water is, as the picture needs it, and the light on the floor. */
  study(encoder, sun) {
    const { water, device } = this;
    water.field(encoder);
    const pass = encoder.beginComputePass();
    if (water.solid?.drawn) pass.setBindGroup(1, water.solid.group);
    if (this.mixed) {
      const inks = this.liquids.slice(0, KINDS).flatMap(inked);
      device.queue.writeBuffer(this.inks, 0, new Float32Array(inks));
      const [pipe, group] = this.tint;
      pass.setPipeline(pipe);
      pass.setBindGroup(0, group);
      pass.dispatchWorkgroups(...water.size.map((n) => Math.ceil(n / 4)));
    }
    for (const [pipe, group] of this.field) {
      pass.setPipeline(pipe);
      pass.setBindGroup(0, group);
      pass.dispatchWorkgroups(...this.groups);
    }
    pass.setBindGroup(0, this.lightGroup);
    const [nx, nz] = this.spots;
    const groups = [
      [Math.ceil((nx * nz) / 64)],
      [nx, nz].map((n, i) =>
        Math.ceil(
          (3 *
            n *
            (1 + (Math.abs(sun[2 * i]) * this.room[1]) / this.room[2 * i])) /
            8
        )
      ),
      [Math.ceil(nx / 8), Math.ceil(nz / 8)],
    ];
    this.light.forEach((pipe, i) => {
      pass.setPipeline(pipe);
      pass.dispatchWorkgroups(...groups[i]);
    });
    pass.end();
  }

  /** Draws into `target`, seen from `camera` { eye, right, up, ahead, zoom }. */
  draw(encoder, target, [width, height], camera, dark = false, stamps) {
    const { water, device, liquid, over } = this;
    const none = [0, 0, 0];
    const { eye = none, right = none, up = none, ahead = none } = camera;
    const sun = [-0.38, -1, -0.28];
    const down = 2 / height;
    device.queue.writeBuffer(
      this.uniform,
      0,
      new Float32Array([
        ...eye,
        width / height,
        ...right,
        camera.zoom ?? 0,
        ...up,
        down,
        ...ahead,
        dark ? 1 : 0,
        ...this.room,
        water.cell,
        ...water.ball,
        ...sun,
        water.time - water.since,
        ...liquid.drink,
        liquid.bend,
        // Seen against black it glows less.
        ...liquid.glow.map((c) => (dark && !over ? 0.38 * c : c)),
        liquid.metal ? 1 : 0,
        liquid.froth,
        camera.edges === false ? 0 : 1,
        0,
        0,
        ...(camera.back ?? new Array(16).fill(0)),
        ...(camera.on ?? new Array(16).fill(0)),
      ])
    );
    // The graph may be drawn anew over water that has not gone on: then what
    // is known of the water still holds.
    const { solid } = water;
    const news = [water.steps, water.changes, solid?.changes, water.since];
    if (
      water.ball[3] > 0 ||
      solid?.graph ||
      !this.last?.every((x, i) => x === news[i]) ||
      this.lastLiquids !== this.liquids
    )
      this.study(encoder, sun);
    this.last = news;
    this.lastLiquids = this.liquids;
    const pass = encoder.beginRenderPass({
      colorAttachments: [
        {
          view: target,
          loadOp: "clear",
          storeOp: "store",
          clearValue: over ? [0, 0, 0, 0] : [1, 1, 1, 1],
        },
      ],
      ...(stamps && { timestampWrites: stamps }),
    });
    pass.setPipeline(this.view);
    pass.setBindGroup(0, this.viewGroup);
    if (water.solid?.drawn) pass.setBindGroup(1, water.solid.group);
    pass.draw(3);
    pass.end();
  }

  destroy() {
    for (const o of this.owned) o.destroy();
  }
}
