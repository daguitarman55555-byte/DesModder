/**
 * The water in its tank, over Desmos's graph paper, seen through the front
 * glass. Carried over from the liquid bench (docs/mockups/flip-bench,
 * water-look.js), with the graph itself behind the water and bent by it.
 *
 *   surface   particles splatted twice: broad, for a smooth surface, and
 *             narrow, for jets and drops the broad one would lose
 *   light     a fan of rays from above, bent at the surface by Snell's law and
 *             drawn as strips as bright as they are narrow: caustics
 *   body      the graph behind, bent by the surface's slope and tinted by the
 *             tank's breadth of water, as light is really taken up
 *   foam      air beaten in (Spray.ts)
 *
 * The particles go to the graphics card once a solved picture. Where they are
 * between two of them the card works out, so a frame costs this thread a few
 * draw calls however many particles there are.
 */
import type { LiquidLook } from "../liquids";
import type { Shown } from "./Player";
import type { Key, Tank } from "./messages";

const RAYS = 768;
/** Water itself: drawn a little differently, by `look` in the last shader. */
export const WATER: LiquidLook & { water: true } = {
  drink: [0.95, 0.3, 0.2],
  glow: [0.02, 0.3, 0.6],
  bend: 1.333,
  froth: 1,
  metal: false,
  water: true,
};
type Paint = LiquidLook & { water?: boolean };
/** The most liquids at once, as in the shader below. */
const KINDS = 8;
/** A liquid in three lots of four, which mix by how much there is of each. */
const inked = (paint: Paint) => [
  ...paint.drink,
  1,
  // What a metre of it gives back: so the stronger colour shows in a mixture.
  ...paint.glow.map((c, i) => c * paint.drink[i]),
  paint.metal ? 1 : 0,
  paint.bend,
  paint.froth,
  paint.water ? 0 : 1,
  0,
];
/** Which way the sunlight falls. */
const SUN = [0.28, -1];

const HEAD = `#version 300 es
precision highp float;
precision highp sampler2D;
uniform vec2 uDomain, uGrid; // the tank in metres, the field in texels
uniform float uH, uS;        // solver cell, field texel
uniform vec4 uObstacle;
// The graph's shapes: distance on the corners of the cells, columns as rows,
// in the two pictures this one is between.
uniform sampler2D uSolidA, uSolidB;
uniform vec4 uSolid; // corners up and across, 1 where there are any
uniform float uSolidMix;
vec2 each(vec2 p) { // to what is filled, and to curves
  vec2 c = (p.yx / uH + 0.5) / uSolid.xy;
  return mix(texture(uSolidA, c).rg, texture(uSolidB, c).rg, uSolidMix);
}
float shapes(vec2 p) { vec2 d = each(p); return min(d.x, d.y); }
// Distance to the nearest solid in the tank.
float solid(vec2 p) {
  float d = uObstacle.w > 0. ? length(p - uObstacle.xy) - uObstacle.z : 1e3;
  return uSolid.z > 0. ? min(d, shapes(p)) : d;
}
bool solids() { return uObstacle.w > 0. || uSolid.z > 0.; }
uniform sampler2D uField;
vec4 raw(vec2 p) { return texture(uField, p / uS / uGrid); }
// What a particle spills into a wall or the disc is given back, so water
// meets them flush, as flip.js foldDensity does for the solver.
vec4 field(vec2 p) {
  vec2 m = vec2(p.x < 0.5 * uDomain.x ? 2. * uH - p.x : 2. * (uDomain.x - uH) - p.x, 2. * uH - p.y);
  bool x = p.x > uH && p.x < uDomain.x - uH && abs(m.x - p.x) < 4. * uH, y = p.y > uH && m.y > -uH;
  vec4 f = raw(p);
  if (x) f += raw(vec2(m.x, p.y));
  if (y) f += raw(vec2(p.x, m.y));
  if (x && y) f += raw(m);
  if (solids()) f.rgb /= mix(0.42, 1., smoothstep(-0.3, 1.5, solid(p) / uH));
  return f;
}
// Over 0.5 in water: the smooth surface, or a jet or drop too thin for it.
float water(vec4 f) { return max(f.r, f.g - 0.28); }
float level(vec2 p) { return water(field(p)); }
vec2 slope(vec2 p, float e) {
  return vec2(field(p + vec2(e, 0.)).r - field(p - vec2(e, 0.)).r,
              field(p + vec2(0., e)).r - field(p - vec2(0., e)).r) / (2. * e);
}
`;
const VS_FULL = `#version 300 es
out vec2 uv;
void main() {
  vec2 p = vec2(gl_VertexID == 1 ? 3. : -1., gl_VertexID == 2 ? 3. : -1.);
  uv = 0.5 * p + 0.5;
  gl_Position = vec4(p, 0., 1.);
}`;
const VS_SPLAT = `#version 300 es
layout(location = 0) in vec2 aFrom;
layout(location = 1) in vec2 aTo;
layout(location = 2) in vec2 aSpray; // foam, and how much to swell a lone drop
uniform vec2 uGrid; uniform float uS, uWide, uMix;
flat out vec2 vAt; flat out vec2 vFoam;
void main() {
  vAt = mix(aFrom, aTo, uMix) / uS; vFoam = aSpray;
  gl_Position = vec4(vAt / uGrid * 2. - 1., 0., 1.);
  gl_PointSize = 2. * ceil(uWide / uS) + 2.;
}`;
const FS_SPLAT = `#version 300 es
precision highp float;
flat in vec2 vAt; flat in vec2 vFoam; out vec4 o;
uniform float uS, uWide, uThin; uniform vec2 uNorm;
float k(vec2 d, float R) { float q = 1. - dot(d, d) / (R * R); return q > 0. ? q * q : 0.; }
void main() {
  vec2 d = (gl_FragCoord.xy - vAt) * uS;
  float w = k(d, uWide) * uNorm.x;
  if (w <= 0.) discard;
  o = vec4(w, k(d, uThin) * uNorm.y * vFoam.y, w * vFoam.x, 1.);
}`;
// Several liquids: the same particles again, each with its own colours. They
// spread less than the surface does, so that where two meet stays clear.
const VS_TINT = `#version 300 es
layout(location = 0) in vec2 aFrom;
layout(location = 1) in vec2 aTo;
layout(location = 3) in float aKind;
uniform vec2 uGrid; uniform float uS, uWide, uMix;
uniform vec4 uInk[${3 * KINDS}];
uniform int uPart;
flat out vec2 vAt; flat out vec4 vInk;
void main() {
  vAt = mix(aFrom, aTo, uMix) / uS;
  vInk = uInk[3 * int(aKind) + uPart];
  gl_Position = vec4(vAt / uGrid * 2. - 1., 0., 1.);
  gl_PointSize = 2. * ceil(uWide / uS) + 2.;
}`;
const FS_TINT = `#version 300 es
precision highp float;
flat in vec2 vAt; flat in vec4 vInk;
out vec4 o;
uniform float uS, uWide;
void main() {
  vec2 d = (gl_FragCoord.xy - vAt) * uS / uWide;
  float w = max(1. - dot(d, d), 0.);
  w *= w * w;
  if (w <= 0.) discard;
  o = w * vInk;
}`;
// One texel a ray: where it meets the water, and its direction below.
const FS_RAYS = `${HEAD}
uniform vec2 uSun;
out vec4 o;
void main() {
  float x = uH + (uDomain.x - 2. * uH) * gl_FragCoord.x / ${RAYS}.;
  vec2 p = vec2(x, uDomain.y);
  float step = uDomain.y / 160.;
  for (int k = 0; k < 160 && level(p) < 0.5; k++) p.y -= step;
  float lo = 0., hi = step;
  for (int k = 0; k < 6; k++) { float m = 0.5 * (lo + hi); if (level(p + vec2(0., m)) > 0.5) lo = m; else hi = m; }
  p.y += lo;
  vec2 n = -slope(p, 1.6 * uH) - slope(p + vec2(1.2 * uH, 0.), 1.6 * uH) - slope(p - vec2(1.2 * uH, 0.), 1.6 * uH);
  n = length(n) > 1e-4 ? normalize(n) : vec2(0., 1.);
  if (n.y < 0.35) n = normalize(vec2(sign(n.x) * 0.94, 0.35));
  vec2 d = refract(normalize(uSun), n, 1. / 1.333);
  o = vec4(p, d.y < -0.2 ? d : vec2(0., -1.));
}`;
// The strip of light between each ray and the next, down to the floor.
const VS_LIGHT = `#version 300 es
precision highp float;
uniform sampler2D uRays; uniform vec2 uDomain;
out vec2 vSides; // where this strip's two rays are, across
out float vDeep;
void main() {
  int strip = gl_VertexID / 6, c = gl_VertexID % 6;
  int side = c == 1 || c == 3 || c == 4 ? 1 : 0;
  bool foot = c == 2 || c >= 4;
  if (c == 5) side = 0;
  vec4 a = texelFetch(uRays, ivec2(strip, 0), 0), b = texelFetch(uRays, ivec2(strip + 1, 0), 0);
  float y = foot ? 0. : max(a.y, b.y);
  float xa = a.x + a.z / a.w * (y - a.y), xb = b.x + b.z / b.w * (y - b.y);
  vSides = vec2(xa, xb);
  vDeep = max(a.y, b.y) - y;
  gl_Position = vec4(vec2(side == 0 ? xa : xb, y) / uDomain * 2. - 1., 0., 1.);
}`;
const FS_LIGHT = `#version 300 es
precision highp float;
in vec2 vSides; in float vDeep; out vec4 o;
uniform vec2 uDomain; uniform float uH;
void main() {
  float even = (uDomain.x - 2. * uH) / ${RAYS}.;
  // The sun is half a degree wide, and small ripples below a cell blur it more.
  float wide = abs(vSides.y - vSides.x) + 0.3 * even + 0.02 * vDeep * even / uH;
  o = vec4(min(even / wide, 4.), 0., 0., 1.);
}`;
const FS_BLUR = `#version 300 es
precision highp float;
in vec2 uv; out vec4 o;
uniform sampler2D uTex; uniform vec2 uStep;
void main() {
  o = 0.375 * texture(uTex, uv) + 0.25 * (texture(uTex, uv + uStep) + texture(uTex, uv - uStep))
    + 0.0625 * (texture(uTex, uv + 2. * uStep) + texture(uTex, uv - 2. * uStep));
}`;
const FS_VIEW = `${HEAD}
in vec2 uv; out vec4 o;
uniform sampler2D uLight;
uniform sampler2D uPaper; // Desmos's canvas
uniform vec4 uPlace;      // the tank on it: a corner, and its size a metre
uniform float uInvert;
uniform vec2 uSun;
uniform vec4 uInkA, uInkB, uInkC; // the one liquid, or several by place
uniform sampler2D uTintA, uTintB, uTintC;
uniform float uSeveral;
vec4 uDrink; // what a metre of it takes of the light; w: not water
vec4 uGlow;  // the colour it has of its own; w: a metal
vec2 uKind;  // how it bends light, and how it froths
void liquidAt(vec2 p) {
  vec4 a = uInkA, b = uInkB, c = uInkC;
  if (uSeveral > 0.) {
    vec2 at = p / uS / uGrid;
    vec4 t = texture(uTintA, at);
    if (t.w > 1e-3) { a = t / t.w; b = texture(uTintB, at) / t.w; c = texture(uTintC, at) / t.w; }
  }
  uDrink = vec4(a.rgb, c.z); uGlow = vec4(b.rgb / a.rgb, b.w); uKind = c.xy;
}
// The graph behind the tank: the paper is white, or black where the user has
// inverted it, and Desmos's own canvas lies on it.
vec3 behind(vec2 p) {
  vec4 ink = texture(uPaper, uPlace.xy + p * uPlace.zw);
  vec3 seen = 1. - ink.a + ink.rgb;
  return mix(seen, 1. - seen, uInvert);
}
float hash(vec2 p) { return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); }
// Bubbles: a froth of rings two sizes, as many as the foam is thick.
float froth(vec2 p, float thick) {
  float white = 0.;
  for (int k = 0; k < 2; k++) {
    float s = k == 0 ? 0.0045 : 0.0025;
    vec2 q = p / s + float(k) * 17.3, c = floor(q);
    float best = 0.;
    for (int i = -1; i <= 1; i++) for (int j = -1; j <= 1; j++) {
      vec2 b = c + vec2(i, j);
      float r = 0.25 + 0.4 * hash(b + 3.1);
      float d = length(q - b - 0.2 - 0.6 * vec2(hash(b), hash(b + 9.7)));
      if (hash(b + 5.5) < 1.5 * thick) best = max(best, (1. - smoothstep(r * 0.8, r, d)) * (0.55 + 0.45 * smoothstep(0.2 * r, r, d)));
    }
    white = max(white, best);
  }
  return white;
}
vec4 look(vec2 p) {
  if (p.x < uH || p.x > uDomain.x - uH || p.y < uH) {
    float lit = p.y < uH ? min(texture(uLight, vec2(uv.x, 1.5 * uH / uDomain.y)).r, 3.) : 1.;
    return vec4(vec3(0.36, 0.41, 0.44) * (0.75 + 0.25 * lit), 1.);
  }
  // Nothing is drawn over the graph's shapes: Desmos draws them. The solver
  // keeps water a cell off a curve, and here it is drawn right up to it.
  // A curve that moves off leaves a gap thinner than the solver can tell,
  // which no air could get into: water a cell further out closes it.
  vec2 seen = p, beyond = p;
  float still = 1.;
  if (uSolid.z > 0.) {
    vec2 gap = each(p);
    if (gap.x < 0.) return vec4(0.);
    float d = min(gap.x, gap.y), e = 0.35 * uH;
    if (d < 1.8 * uH) {
      vec2 off = vec2(shapes(p + vec2(e, 0.)) - shapes(p - vec2(e, 0.)), shapes(p + vec2(0., e)) - shapes(p - vec2(0., e)));
      off /= max(length(off), 1e-6);
      beyond += (1.8 * uH - d) * off;
      p += max(0.8 * uH - d, 0.) * off;
    }
    still = smoothstep(0.8 * uH, 3. * uH, d);
  }
  vec4 f = field(p);
  if (beyond != p) {
    vec4 g = field(beyond);
    if (water(g) > water(f)) { f = g; p = beyond; }
  }
  vec2 s = slope(p, 0.8 * uH);
  float w = water(f);
  float g = max(length(vec2(dFdx(w), dFdy(w))), 1e-4);
  float inside = clamp((w - 0.5) / g + 0.5, 0., 1.);
  if (inside <= 0.) return vec4(0.); // air: the graph itself shows
  liquidAt(p);
  // How far inside the surface, in cells: flat faces read 0.5 at the surface.
  float deep = clamp((w - 0.5) / max(length(s) * uH, 0.15), 0., 4.);
  float bend = exp(-1.4 * deep);
  vec3 back = behind(seen + still * s * uH * 0.165 * (uKind.x - 1.) * bend);
  // Light taken up over the tank's breadth (30 cm) and the depth above it.
  float above = 0.;
  for (int k = 1; k <= 12; k++) above += smoothstep(0.3, 0.7, level(p + vec2(0., 0.035 * float(k)))) * 0.035;
  float path = 0.32 + 0.9 * above;
  vec3 keep = exp(-uDrink.rgb * path);
  vec3 c = back * keep;
  // Clear water hardly shows a beam from the side: only the floor gets it whole.
  float sun = mix(1., min(texture(uLight, uv).r, 3.), 0.045);
  if (uObstacle.w > 0.) { // the disc's shadow
    vec2 d = refract(normalize(uSun), vec2(0., 1.), 1. / 1.333), q = p - uObstacle.xy;
    if (dot(q, d) > 0.) sun *= mix(0.88, 1., smoothstep(-0.7 * uH, 0.7 * uH, abs(q.x * d.y - q.y * d.x) - uObstacle.z));
  }
  if (uSolid.z > 0.) { // and the shapes'
    vec2 d = -refract(normalize(uSun), vec2(0., 1.), 1. / 1.333);
    float far = 1.5 * uH, clear = 1.;
    for (int k = 0; k < 10; k++) {
      float gap = shapes(p + d * far);
      clear = min(clear, smoothstep(-0.7, 0.7, gap / uH));
      far += max(gap, 0.7 * uH);
      if (p.y + d.y * far > uDomain.y) break;
    }
    sun *= mix(0.88, 1., clear);
  }
  c *= 0.74 + 0.30 * min(sun, 3.);
  vec3 own = uGlow.rgb * (1. - keep) * (0.86 + 0.1 * min(sun, 2.5)) * mix(1., 0.75, uInvert);
  c += mix(vec3(0.006, 0.030, 0.040) * (0.5 + 0.5 * min(sun, 2.5)), own, max(uDrink.w, uSeveral));
  if (uGlow.w > 0.) { // a metal shows the room before it, brighter above
    float up = 0.5 + 0.5 * sin(5. * uv.y + 2.2 * uv.x + 0.4 * sin(7. * uv.x));
    c = mix(c, uGlow.rgb * mix(0.62, 1., up), uGlow.w);
  }
  // On black paper there is nothing behind for the water to take light from:
  // what is seen is the light it scatters itself, more of it near the top.
  c += (1. - uDrink.w) * uInvert * vec3(0.015, 0.150, 0.215) * (0.55 + 0.45 * exp(-3. * above)) * min(sun, 1.5);
  // The meniscus: a dark line where light is bent away, a bright one above.
  vec2 n = length(s) > 1e-3 ? -normalize(s) : vec2(0., 1.);
  float up = 0.5 + 0.5 * n.y;
  float line = exp(-pow((deep - 0.55) / 0.28, 2.));
  float lip = exp(-pow(deep / 0.24, 2.));
  c *= 1. - 0.34 * line;
  c = mix(c, vec3(0.97, 0.99, 1.), lip * (0.18 + 0.62 * up));
  float glint = pow(max(dot(n, normalize(vec2(-0.55, 0.83))), 0.), 24.) * exp(-pow((deep - 0.25) / 0.25, 2.));
  c += 0.35 * glint;
  float thick = clamp(f.b / max(f.r, 0.15), 0., 1.);
  thick *= uKind.y;
  float white = froth(p, thick) * smoothstep(0.03, 0.3, thick);
  white = max(white, 0.75 * smoothstep(0.35, 1., thick));
  c = mix(c, vec3(0.95, 0.975, 0.985) * (0.86 + 0.1 * min(sun, 1.4)), 0.92 * white);
  if (uObstacle.w > 0.) {
    float d = length(p - uObstacle.xy) - uObstacle.z;
    c *= 1. - 0.25 * exp(-max(d, 0.) / (0.8 * uH));
  }
  return vec4(c * inside, inside);
}
void main() {
  vec2 p = uv * uDomain;
  o = look(p);
  if (uObstacle.w > 0.) {
    float px = fwidth(p.x), d = length(p - uObstacle.xy) - uObstacle.z;
    float disc = 1. - smoothstep(0., px, d);
    vec3 steel = mix(vec3(0.28, 0.32, 0.35), vec3(0.12, 0.14, 0.16), smoothstep(-2.5 * px, -1.5 * px, d));
    o = mix(o, vec4(steel, 1.), disc);
  }
}`;

interface Program {
  program: WebGLProgram;
  uniforms: Map<string, WebGLUniformLocation | null>;
}

interface Target {
  texture: WebGLTexture;
  frame: WebGLFramebuffer;
  width: number;
  height: number;
}

/** The tank on the canvas, in its pixels, from its lower left corner. */
export interface Place {
  x: number;
  y: number;
  width: number;
  height: number;
}

type Values = Record<string, number | readonly number[]>;

export class WaterView {
  private readonly splat: Program;
  private readonly tint: Program;
  private readonly rays: Program;
  private readonly light: Program;
  private readonly blur: Program;
  private readonly view: Program;
  private readonly field = this.target();
  private readonly tints = [this.target(), this.target(), this.target()];
  private readonly fan = this.target();
  private readonly lit = this.target();
  private readonly litTmp = this.target();
  private readonly paper = this.gl.createTexture();
  private readonly solids = [this.gl.createTexture(), this.gl.createTexture()];
  private readonly solidNow: Key["solid"][] = [undefined, undefined];
  private readonly empty = this.gl.createVertexArray();
  private readonly points = this.gl.createVertexArray();
  private readonly buffers = [0, 1, 2, 3].map(() => this.gl.createBuffer());
  private from?: Key;
  private to?: Key;

  constructor(private readonly gl: WebGL2RenderingContext) {
    if (
      !gl.getExtension("EXT_color_buffer_float") &&
      !gl.getExtension("EXT_color_buffer_half_float")
    )
      throw new Error("This computer's graphics card cannot draw the water.");
    this.splat = this.link(VS_SPLAT, FS_SPLAT);
    this.tint = this.link(VS_TINT, FS_TINT);
    this.rays = this.link(VS_FULL, FS_RAYS);
    this.light = this.link(VS_LIGHT, FS_LIGHT);
    this.blur = this.link(VS_FULL, FS_BLUR);
    this.view = this.link(VS_FULL, FS_VIEW);
    for (const texture of this.solids) this.smooth(texture);
    this.smooth(this.paper);
    gl.texImage2D(
      gl.TEXTURE_2D,
      0,
      gl.RGBA,
      1,
      1,
      0,
      gl.RGBA,
      gl.UNSIGNED_BYTE,
      new Uint8Array(4)
    );
  }

  /** Takes a fresh copy of Desmos's canvas, for the water to bend. */
  setPaper(canvas: HTMLCanvasElement) {
    const { gl } = this;
    gl.bindTexture(gl.TEXTURE_2D, this.paper);
    gl.pixelStorei(gl.UNPACK_FLIP_Y_WEBGL, true);
    gl.pixelStorei(gl.UNPACK_PREMULTIPLY_ALPHA_WEBGL, true);
    try {
      gl.texImage2D(
        gl.TEXTURE_2D,
        0,
        gl.RGBA,
        gl.RGBA,
        gl.UNSIGNED_BYTE,
        canvas
      );
    } catch {
      // A picture from another site on the graph: the browser keeps it, and
      // the water goes on showing the last paper it was given.
    }
    gl.pixelStorei(gl.UNPACK_FLIP_Y_WEBGL, false);
    gl.pixelStorei(gl.UNPACK_PREMULTIPLY_ALPHA_WEBGL, false);
  }

  clear() {
    const { gl } = this;
    gl.bindFramebuffer(gl.FRAMEBUFFER, null);
    gl.clearColor(0, 0, 0, 0);
    gl.clear(gl.COLOR_BUFFER_BIT);
  }

  draw(
    shown: Shown,
    tank: Tank,
    place: Place,
    inverted: boolean,
    paints: readonly Paint[]
  ) {
    const { gl } = this;
    this.send(shown);
    const { from, to, mix } = shown;
    const blend = (a: number, b: number) => a + (b - a) * mix;
    const both = from.disc.active && to.disc.active;
    const texel = tank.h / 3;
    this.size(
      this.field,
      Math.ceil(tank.width / texel),
      Math.ceil(tank.height / texel)
    );
    const across = Math.min(1024, Math.max(64, Math.round(place.width)));
    const up = Math.max(1, Math.round((across * tank.height) / tank.width / 2));
    this.size(this.lit, across, up);
    this.size(this.litTmp, across, up);
    this.size(this.fan, RAYS, 1);
    const shared: Values = {
      uDomain: [tank.width, tank.height],
      uGrid: [this.field.width, this.field.height],
      uH: [tank.h],
      uS: [texel],
      uObstacle: [
        both ? blend(from.disc.x, to.disc.x) : to.disc.x,
        both ? blend(from.disc.y, to.disc.y) : to.disc.y,
        to.disc.r,
        to.disc.active ? 1 : 0,
      ],
      uSun: SUN,
      uSolidA: 3,
      uSolidB: 4,
      uSolid: [
        Math.round(tank.height / tank.h),
        Math.round(tank.width / tank.h),
        to.solid ? 1 : 0,
        0,
      ],
      uSolidMix: [from.solid ? mix : 1],
    };
    if (to.solid) {
      this.sendSolid(0, from.solid ?? to.solid, tank);
      this.sendSolid(1, to.solid, tank);
    }
    this.bind(3, this.solids[0]);
    this.bind(4, this.solids[1]);

    const wide = 1.9 * tank.h;
    const thin = 1.15 * tank.h;
    const norm = (radius: number) =>
      (3 * tank.seedDx * tank.seedDy) / (Math.PI * radius * radius);
    gl.clearColor(0, 0, 0, 0);
    this.into(this.field);
    gl.clear(gl.COLOR_BUFFER_BIT);
    gl.enable(gl.BLEND);
    gl.blendFunc(gl.ONE, gl.ONE);
    this.use(this.splat, {
      ...shared,
      uWide: [wide],
      uThin: [thin],
      uNorm: [norm(wide), norm(thin)],
      uMix: [mix],
    });
    gl.bindVertexArray(this.points);
    gl.drawArrays(gl.POINTS, 0, to.count);
    const several = to.kinds !== undefined && paints.length > 1;
    if (several) {
      const uInk = paints.slice(0, KINDS).flatMap(inked);
      // One after another: added up in all three at once, squares of the
      // second came out two or three times too strong (ANGLE on Direct3D 11).
      for (const [uPart, target] of this.tints.entries()) {
        this.size(target, this.field.width, this.field.height);
        this.into(target);
        gl.clear(gl.COLOR_BUFFER_BIT);
        this.use(this.tint, {
          ...shared,
          uWide: [1.4 * tank.h],
          uMix: [mix],
          "uInk[0]": uInk,
          uPart,
        });
        gl.drawArrays(gl.POINTS, 0, to.count);
      }
    }

    gl.bindVertexArray(this.empty);
    gl.disable(gl.BLEND);
    this.bind(0, this.field.texture);
    this.into(this.fan);
    this.use(this.rays, { ...shared, uField: 0 });
    gl.drawArrays(gl.TRIANGLES, 0, 3);
    gl.enable(gl.BLEND);
    this.bind(0, this.fan.texture);
    this.into(this.lit);
    gl.clear(gl.COLOR_BUFFER_BIT);
    this.use(this.light, { ...shared, uRays: 0 });
    gl.drawArrays(gl.TRIANGLES, 0, 6 * (RAYS - 1));
    gl.disable(gl.BLEND);
    this.soften(this.lit, this.litTmp, [1.2 / across, 0]);
    this.soften(this.litTmp, this.lit, [0, 1.2 / up]);

    this.clear();
    gl.viewport(place.x, place.y, place.width, place.height);
    this.bind(0, this.field.texture);
    this.bind(1, this.lit.texture);
    this.bind(2, this.paper);
    for (const [i, { texture }] of this.tints.entries())
      this.bind(5 + i, several ? texture : this.field.texture);
    const { drawingBufferWidth: w, drawingBufferHeight: h } = gl;
    const ink = inked(paints[0] ?? WATER);
    this.use(this.view, {
      ...shared,
      uField: 0,
      uLight: 1,
      uPaper: 2,
      uPlace: [
        place.x / w,
        place.y / h,
        place.width / w / tank.width,
        place.height / h / tank.height,
      ],
      uInvert: [inverted ? 1 : 0],
      uInkA: ink.slice(0, 4),
      uInkB: ink.slice(4, 8),
      uInkC: ink.slice(8, 12),
      uTintA: 5,
      uTintB: 6,
      uTintC: 7,
      uSeveral: [several ? 1 : 0],
    });
    gl.drawArrays(gl.TRIANGLES, 0, 3);
    gl.activeTexture(gl.TEXTURE0);
  }

  private sendSolid(
    at: 0 | 1,
    solid: Float32Array,
    { width, height, h }: Tank
  ) {
    if (this.solidNow[at] === solid) return;
    this.solidNow[at] = solid as Float32Array<ArrayBuffer>;
    const { gl } = this;
    gl.activeTexture(gl.TEXTURE0);
    gl.bindTexture(gl.TEXTURE_2D, this.solids[at]);
    gl.texImage2D(
      gl.TEXTURE_2D,
      0,
      gl.RG16F,
      Math.round(height / h),
      Math.round(width / h),
      0,
      gl.RG,
      gl.FLOAT,
      solid
    );
  }

  /** Gives the card the two pictures it is between, where they are new. */
  private send({ from, to }: Shown) {
    if (from === this.from && to === this.to) return;
    const { gl } = this;
    this.from = from;
    this.to = to;
    let start = from.pos;
    if (from.count < to.count) {
      // Water poured in between the two starts where it is first seen.
      start = to.pos.slice();
      start.set(from.pos);
    }
    gl.bindVertexArray(this.points);
    for (const [at, data] of [start, to.pos, to.spray].entries()) {
      gl.bindBuffer(gl.ARRAY_BUFFER, this.buffers[at]);
      gl.bufferData(gl.ARRAY_BUFFER, data, gl.DYNAMIC_DRAW);
      gl.enableVertexAttribArray(at);
      gl.vertexAttribPointer(at, 2, gl.FLOAT, false, 0, 0);
    }
    if (to.kinds) {
      gl.bindBuffer(gl.ARRAY_BUFFER, this.buffers[3]);
      gl.bufferData(gl.ARRAY_BUFFER, to.kinds, gl.DYNAMIC_DRAW);
      gl.enableVertexAttribArray(3);
      gl.vertexAttribPointer(3, 1, gl.UNSIGNED_BYTE, false, 0, 0);
    } else gl.disableVertexAttribArray(3);
    gl.bindVertexArray(null);
  }

  private soften(from: Target, to: Target, step: readonly number[]) {
    const { gl } = this;
    this.bind(0, from.texture);
    this.into(to);
    this.use(this.blur, { uTex: 0, uStep: step });
    gl.drawArrays(gl.TRIANGLES, 0, 3);
  }

  private link(vertex: string, fragment: string): Program {
    const { gl } = this;
    const program = gl.createProgram();
    for (const [type, source] of [
      [gl.VERTEX_SHADER, vertex],
      [gl.FRAGMENT_SHADER, fragment],
    ] as const) {
      const shader = gl.createShader(type)!;
      gl.shaderSource(shader, source);
      gl.compileShader(shader);
      if (!gl.getShaderParameter(shader, gl.COMPILE_STATUS))
        throw new Error(gl.getShaderInfoLog(shader) ?? "The shader failed.");
      gl.attachShader(program, shader);
    }
    gl.linkProgram(program);
    if (!gl.getProgramParameter(program, gl.LINK_STATUS))
      throw new Error(gl.getProgramInfoLog(program) ?? "The program failed.");
    const uniforms: Program["uniforms"] = new Map();
    const count: number = gl.getProgramParameter(program, gl.ACTIVE_UNIFORMS);
    for (let i = 0; i < count; i++) {
      const { name } = gl.getActiveUniform(program, i)!;
      uniforms.set(name, gl.getUniformLocation(program, name));
    }
    return { program, uniforms };
  }

  /** A plain number is a texture's unit; floats come in a list. */
  private use({ program, uniforms }: Program, values: Values) {
    const { gl } = this;
    gl.useProgram(program);
    for (const [name, location] of uniforms) {
      const value = values[name];
      if (typeof value === "number") gl.uniform1i(location, value);
      else if (value.length === 1) gl.uniform1f(location, value[0]);
      else if (value.length === 2) gl.uniform2fv(location, value);
      else gl.uniform4fv(location, value);
    }
  }

  private target(): Target {
    const { gl } = this;
    return {
      texture: gl.createTexture(),
      frame: gl.createFramebuffer(),
      width: 0,
      height: 0,
    };
  }

  private smooth(texture: WebGLTexture) {
    const { gl } = this;
    gl.bindTexture(gl.TEXTURE_2D, texture);
    for (const key of [gl.TEXTURE_MIN_FILTER, gl.TEXTURE_MAG_FILTER])
      gl.texParameteri(gl.TEXTURE_2D, key, gl.LINEAR);
    for (const key of [gl.TEXTURE_WRAP_S, gl.TEXTURE_WRAP_T])
      gl.texParameteri(gl.TEXTURE_2D, key, gl.CLAMP_TO_EDGE);
  }

  private size(target: Target, width: number, height: number) {
    if (target.width === width && target.height === height) return;
    const { gl } = this;
    Object.assign(target, { width, height });
    gl.activeTexture(gl.TEXTURE0);
    this.smooth(target.texture);
    gl.texImage2D(
      gl.TEXTURE_2D,
      0,
      gl.RGBA16F,
      width,
      height,
      0,
      gl.RGBA,
      gl.HALF_FLOAT,
      null
    );
    gl.bindFramebuffer(gl.FRAMEBUFFER, target.frame);
    gl.framebufferTexture2D(
      gl.FRAMEBUFFER,
      gl.COLOR_ATTACHMENT0,
      gl.TEXTURE_2D,
      target.texture,
      0
    );
  }

  /** Draws into a target, which no unit may be reading meanwhile. */
  private into(target: Target) {
    const { gl } = this;
    gl.bindFramebuffer(gl.FRAMEBUFFER, target.frame);
    gl.viewport(0, 0, target.width, target.height);
  }

  private bind(unit: number, texture: WebGLTexture) {
    const { gl } = this;
    gl.activeTexture(gl.TEXTURE0 + unit);
    gl.bindTexture(gl.TEXTURE_2D, texture);
  }
}
