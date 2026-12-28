/**
 * Live arrows for a field on Desmos 3D, drawn on `Overlay3D`'s canvas.
 *
 * The field is evaluated once for each arrow (`Bake`), into where the arrow
 * starts and ends and its colour, and again only when one of those changes:
 * turning the view costs no field at all. The glyph exists only in the vertex
 * shader, addressed by `gl_VertexID`, and all the arrows are one draw call.
 *
 * What is new is where the glyph is built. The arrow's two ends are placed in
 * math coordinates, so its tip lands on `start + F` the way Desmos's own
 * `vector(start, end)` would however unequal the box's axes are. Its body is
 * then built in camera space, where lengths are the same in every direction,
 * so a shaft stays round and a head stays a cone in a box twenty units wide
 * and two tall.
 *
 * Ported from the step-1 mock-up, where every choice here was settled against
 * a picture: `docs/mockups/vector-3d-arrows/README.md` has the measurements.
 */
import { Bake, ITEM_GLSL, PACK_GLSL, UNPACK_GLSL } from "./Bake";
import { ArrowStream, streamReadGLSL } from "./arrowMotion";
import { multiplyMat4, projectToScreen, type Camera3D } from "./camera3d";
import {
  field3dFunctions,
  sameField3D,
  uploadField3DParameters,
  type Field3D,
} from "./field3d";
import { FlowRendererError } from "./FlowRenderer";
import {
  CLIP_GLSL,
  CUT_GLSL,
  cutUniforms,
  depthRange,
  HASH_GLSL,
  hexToUnitRGB,
  PLACEMENT_INDEX,
  SAMPLE_GLSL,
  uploadCut,
  type CutSettings,
  type Placement3D,
} from "./glsl3d";
import type { Box3D, Overlay3DRenderer } from "./Overlay3D";
import { linkProgram3D, uniformsOf, type Uniforms } from "./program3d";
import {
  AUTO_SURFACE_RESOLUTION,
  SurfaceDepth,
  surfaceDomain,
  surfacePointSource,
} from "./SurfaceDepth";
import type { Surface3D } from "./surfaces3d";
import { FieldScale3D, type ScaleRule3D } from "./FieldScale3D";
import { PALETTE_GLSL, paletteUniforms, type PaletteID } from "./palettes";
export { boxScale3D, type ScaleRule3D } from "./FieldScale3D";

export type ArrowShape3D = "lines" | "flat" | "solid";
export type ArrowLength3D = "normalized" | "saturating" | "clamped" | "actual";

export interface Arrow3DOptions {
  shape: ArrowShape3D | "auto";
  placement: Placement3D;
  /**
   * With placement "surface": the id of the graphed surface the arrows stand
   * on, or "" (or one no longer graphed) for the first.
   */
  surfaceId?: string;
  /** Arrows per axis, or Auto from the box's size on screen. */
  count: number | "auto";
  sliceAxis: 0 | 1 | 2;
  /** 0..1 across the box along the slice axis. */
  slicePosition: number;
  lengthMode: ArrowLength3D;
  /** The arrow's nominal length as a multiple of the spacing between arrows. */
  lengthMultiple: number;
  /** Shaft width in CSS pixels. */
  widthPx: number;
  colorMode: "magnitude" | "fixed";
  palette: PaletteID;
  fixedColor: string;
  saturation: number;
  contrast: number;
  /**
   * The magnitude that lands 63% of the way along the saturating ramp, or a
   * rule for choosing it.
   *
   * `field`: the median |F| over the arrows drawn, ÷ ln 2, so the median lands
   * mid-ramp. A median survives a pole by construction: a pole moves a handful
   * of samples and the median does not care how large those few are.
   * `box`: the 2D overlay's rule, a third of the box's mean width — which on a
   * point charge left 97% of the arrows in the first tenth of the ramp,
   * because an inverse-square field is small almost everywhere in a box.
   */
  scale: number | ScaleRule3D;
  shading: boolean;
  fog: boolean;
  outline: boolean;
  /** Whether arrows hide each other. */
  selfDepth: boolean;
  /** Whether anything outside the box is cut off, as Desmos does. */
  clip: boolean;
  cut: CutSettings;
  /**
   * What happens to what a graphed surface covers: hidden (the default, by
   * Rafael's call), faded, or drawn over everything (X-ray).
   */
  occlusion: Occlusion3D;
  /** Cells a side of each surface's depth copy, or Auto. */
  surfaceResolution: number | "auto";
  /** How fast the arrows stream along the field, 1 being normal; 0 or absent for still. */
  moveSpeed?: number;
}

export type Occlusion3D = "hide" | "fade" | "over";

export const DEFAULT_ARROW_3D_OPTIONS: Arrow3DOptions = {
  shape: "auto",
  placement: "jitter",
  count: "auto",
  sliceAxis: 2,
  slicePosition: 0.5,
  lengthMode: "normalized",
  lengthMultiple: 0.8,
  widthPx: 3,
  colorMode: "magnitude",
  palette: "spectral",
  fixedColor: "#2f6fd6",
  saturation: 1,
  contrast: 1,
  scale: "field",
  shading: true,
  fog: false,
  outline: false,
  selfDepth: true,
  clip: true,
  cut: { cutaway: "off", angle: Math.PI / 2, turn: undefined },
  occlusion: "hide",
  surfaceResolution: "auto",
};

/** Sides of the shaded glyph's cone, and of the dome that closes its tail. */
export const SIDES = 8;
const TAIL_SIDES = 6;

/** How many corners of triangles one arrow costs, per shape. */
export function verticesPerArrow3D(shape: ArrowShape3D) {
  if (shape === "lines") return 6;
  if (shape === "flat") return 9;
  // The shaft is one strip turned to the camera and lit as a cylinder, which
  // is rounder than sides would be. A cone (a triangle a side), the disc that
  // closes its base and the dome that closes the tail are real. Left open, a
  // tail pointing at the camera was a dark ring.
  return 6 + 6 * SIDES + 3 * TAIL_SIDES;
}

/**
 * The corners by `gl_VertexID`, with the ones that triangles share standing
 * for each other, so each is worked out once.
 */
export function arrowIndices3D(shape: ArrowShape3D): Uint8Array {
  const strip = [0, 1, 2, 0, 2, 5];
  const n = verticesPerArrow3D(shape);
  return Uint8Array.from({ length: n }, (_, id) => {
    if (shape === "lines") return id;
    if (id < 6) return strip[id];
    if (shape === "flat") return id;
    const cone = 6;
    const disc = cone + 3 * SIDES;
    const tail = disc + 3 * SIDES;
    const start = id < disc ? cone : id < tail ? disc : tail;
    const sides = id < tail ? SIDES : TAIL_SIDES;
    const side = Math.floor((id - start) / 3);
    const corner = (id - start) % 3;
    // Corner 0 is the point of the cone or the middle of the disc; corner 2
    // of one side is corner 1 of the next. Each side of the cone keeps a
    // point of its own, which is lit its own way.
    if (corner === 2) return start + 3 * ((side + 1) % sides) + 1;
    return corner === 0 && start !== cone ? start : id;
  });
}

/** Arrows asked for: per axis cubed in a volume, squared on a slice or surface. */
export function arrowInstances3D(placement: Placement3D, count: number) {
  return placement === "grid" || placement === "jitter"
    ? count ** 3
    : count ** 2;
}

/**
 * Auto's count, from the box's size on screen: about one arrow per 75 px
 * across a volume, one per 34 px across a slice or a surface, so the field
 * reads the same whether the box fills the view or a corner of it.
 */
export function autoArrowCount3D(placement: Placement3D, boxPx: number) {
  const volume = placement === "grid" || placement === "jitter";
  return volume
    ? clamp(Math.round(boxPx / 75), 4, 12)
    : clamp(Math.round(boxPx / 34), 8, 32);
}

/**
 * Auto's glyph: shaded 3D until the field is dense enough that its shading
 * turns into noise and its vertices into cost. Measured on an Iris Xe: 1,000
 * shaded arrows ≈ 1.6 ms, 3,375 ≈ 4 ms, 8,000 ≈ 6.5 ms.
 */
export function autoArrowShape3D(instances: number): ArrowShape3D {
  return instances <= 3000 ? "solid" : "flat";
}

/** What the last frame drew, for the panel and the tests. */
export interface Arrow3DFrame {
  instances: number;
  count: number;
  shape: ArrowShape3D;
  speedScale: number;
  scaleSource: ScaleRule3D | "manual";
  /** The box's size on screen, which Auto's count follows. */
  boxPx: number;
  /** The camera's direction round z, for fixing a cake slice in place. */
  cameraAzimuth: number;
  /** Surfaces whose depth copy the field was drawn against. */
  hidingSurfaces: number;
}

const SHAPE_INDEX: Record<ArrowShape3D, number> = {
  lines: 0,
  flat: 1,
  solid: 2,
};
const LENGTH_INDEX: Record<ArrowLength3D, number> = {
  normalized: 0,
  saturating: 1,
  clamped: 2,
  actual: 3,
};
/** However long Auto would make it, no arrow is longer than this, in box half-widths: an eighth of the diagonal. */
const LENGTH_CAP = 0.125 * 2 * Math.sqrt(3);

/** One arrow to each pixel: where it starts and ends in math, and its colour. */
function arrowBakeSource(field: Field3D, onSurface?: Surface3D) {
  return `#version 300 es
precision highp float;
precision highp int;
uniform int u_lengthMode;
uniform float u_length;
uniform float u_cap;
uniform int u_colorMode;
uniform vec3 u_fixedColor;
uniform float u_speedScale;
uniform int u_streaming;
/** Where it starts, and its colour; where its tip is; both at the next step. */
layout(location = 0) out vec4 b_start;
layout(location = 1) out vec4 b_tip;
layout(location = 2) out vec4 b_nextStart;
layout(location = 3) out vec4 b_nextTip;
${ITEM_GLSL}

${field3dFunctions(field)}
${HASH_GLSL}
${CLIP_GLSL}
${PALETTE_GLSL}
${PACK_GLSL}
${onSurface === undefined ? "vec3 vtSurfacePoint(vec2 ab) { return vec3(vtUndefined()); }" : surfacePointSource(onSurface, field)}
${SAMPLE_GLSL}
${streamReadGLSL(3)}

/**
 * The arrow as it is at the last step of a stream or at the next, and at any
 * time when still. Without a colour there is none.
 */
void vtArrow(float between, out vec3 start, out vec3 tip, out float packed_) {
  start = tip = vec3(0.0);
  packed_ = -1.0;
  vec3 pos;
  float present = 1.0;
  if (u_streaming == 1) present = vtStreamed(vtItem(), between, pos);
  else if (!vtSample(vtItem(), pos)) present = 0.0;
  if (present <= 0.02) return;
  vec3 v = vtField(pos);
  float m = length(v);
  vec3 half_ = 0.5 * (u_boxMax - u_boxMin);
  // The vector in box half-widths: what it looks like drawn in this box.
  vec3 w = v / half_;
  float wl = length(w);
  if (m <= 1.0e-9 || wl <= 1.0e-12) return;

  float len;
  if (u_lengthMode == 0) len = u_length;
  else if (u_lengthMode == 1) len = u_length * (1.0 - exp(-m / u_speedScale));
  else if (u_lengthMode == 2) len = min(u_length * m / u_speedScale, 1.6 * u_length);
  else len = wl;
  // However the length was chosen, nothing is drawn longer than an eighth of
  // the box's diagonal: past that an arrow leaves the box before its
  // direction reads, which is the 2D overlay's 0.12-of-the-viewport rule.
  // One appearing or going grows or shrinks: arrows that hide each
  // other cannot be half there.
  len = min(len, u_cap) * present;
  // Direction from the vector, never from the capped one (briefing §6.4).
  start = pos;
  tip = pos + (w / wl) * len * half_;
  vec3 color = u_colorMode == 1
    ? vtAdjust(u_fixedColor)
    // The 2D overlay's saturating ramp (briefing §6.1), unchanged.
    : vtPalette(1.0 - exp(-m / u_speedScale));
  packed_ = vtPack(color);
}
void main() {
  vec3 start, tip, nextStart, nextTip;
  float color, nextColor;
  vtArrow(0.0, start, tip, color);
  nextStart = start;
  nextTip = tip;
  nextColor = color;
  if (u_streaming == 1) {
    vtArrow(1.0, nextStart, nextTip, nextColor);
    if (nextColor < 0.0) {
      // Gone by then: it closes up on where it is, rather than on nothing.
      nextStart = nextTip = start;
      nextColor = color;
    } else if (color < 0.0) {
      start = tip = nextStart;
      color = nextColor;
    }
  }
  b_start = vec4(start, color);
  b_tip = vec4(tip, 0.0);
  b_nextStart = vec4(nextStart, nextColor);
  b_nextTip = vec4(nextTip, 0.0);
}
`;
}
/** Textures those four take, and the first unit they are read from. */
const BAKED_NAMES = ["b_start", "b_tip", "b_nextStart", "b_nextTip"];
const BAKED_UNIT = 8;

const ARROW_VERTEX = `#version 300 es
precision highp float;
precision highp int;
uniform highp sampler2D b_start;
uniform highp sampler2D b_tip;
uniform highp sampler2D b_nextStart;
uniform highp sampler2D b_nextTip;
uniform float u_between;
${UNPACK_GLSL}
uniform mat4 u_mathToView;
uniform mat4 u_projection;
uniform int u_ortho;
uniform float u_viewportH;
uniform int u_shape;
uniform float u_widthPx;
uniform vec2 u_depthRange;
out vec4 v_color;
out vec3 v_normal;
out vec3 v_view;
out vec3 v_math;
out vec4 v_edge;
out float v_fog;
${CUT_GLSL}

const vec2 SHAFT[6] = vec2[6](
  vec2(0.0, -1.0), vec2(1.0, -1.0), vec2(1.0, 1.0),
  vec2(0.0, -1.0), vec2(1.0, 1.0), vec2(0.0, 1.0)
);
const vec3 BARY[3] = vec3[3](vec3(1, 0, 0), vec3(0, 1, 0), vec3(0, 0, 1));

void vtHide() {
  gl_Position = vec4(2.0, 2.0, 2.0, 1.0);
  v_color = vec4(0.0);
}

void main() {
  int across = textureSize(b_start, 0).x;
  ivec2 item = ivec2(gl_InstanceID % across, gl_InstanceID / across);
  vec4 start = texelFetch(b_start, item, 0);
  vec4 color = vtUnpack(start.w);
  if (color.a == 0.0) { vtHide(); return; }
  vec3 pos = start.xyz;
  vec3 tipMath = texelFetch(b_tip, item, 0).xyz;
  if (u_between > 0.0) {
    vec4 next = texelFetch(b_nextStart, item, 0);
    pos = mix(pos, next.xyz, u_between);
    tipMath = mix(tipMath, texelFetch(b_nextTip, item, 0).xyz, u_between);
    color = mix(color, vtUnpack(next.w), u_between);
  }

  vec3 a = (u_mathToView * vec4(pos, 1.0)).xyz;
  // The cutaway takes whole arrows: one that starts inside the cut is not
  // drawn, and one that starts outside is drawn whole even if its tip
  // reaches in. Clipping fragments instead sliced arrows along the cut's
  // edge into stubs.
  if (vtCutAway(pos, a)) { vtHide(); return; }
  vec3 b = (u_mathToView * vec4(tipMath, 1.0)).xyz;
  vec3 d = b - a;
  float L = length(d);
  if (L <= 1.0e-9) { vtHide(); return; }
  vec3 D = d / L;
  vec3 mid = 0.5 * (a + b);
  // One CSS pixel, in camera units, at the arrow's depth.
  float f = u_projection[1][1];
  float px = (u_ortho == 1 ? 2.0 : 2.0 * max(-mid.z, 1.0e-3)) / (f * u_viewportH);

  // The 2D rules for thickness: in pixels, so it does not change with zoom,
  // but never wider than a fifth of the arrow (a tenth for a solid one, which
  // reads as fat sooner) and never thinner than about a third of a pixel.
  float halfWidth = max(min(0.5 * u_widthPx * px, (u_shape == 2 ? 0.1 : 0.2) * L), 0.3 * px);
  float headLen = min(0.45 * L, max(0.28 * L, 5.0 * halfWidth));
  float headHalf = min(max(headLen * 0.45, 2.3 * halfWidth), 0.5 * L);
  float shaftEnd = L - headLen;

  vec3 toCamera = u_ortho == 1 ? vec3(0.0, 0.0, 1.0) : normalize(-mid);
  vec3 E = cross(D, toCamera);
  E = length(E) < 1.0e-6 ? normalize(cross(D, vec3(0.0, 1.0, 0.0) + 1.0e-3)) : normalize(E);

  vec3 local;
  vec3 normal = toCamera;
  v_edge = vec4(0.0, 1.0, 1.0, 1.0);
  int vid = gl_VertexID;
  if (u_shape == 0) {
    // Lines: the shaft, then the two wings of the head.
    vec3 wing = b - D * headLen;
    if (vid == 0) local = a;
    else if (vid == 3) local = wing + E * headHalf;
    else if (vid == 5) local = wing - E * headHalf;
    else local = b;
  } else if (u_shape == 1) {
    // Flat: the 2D arrow, turned to face the camera about its own axis.
    if (vid < 6) {
      vec2 c = SHAFT[vid];
      local = a + D * (c.x * shaftEnd) + E * (c.y * halfWidth);
      v_edge = vec4(c.y, 1.0, 1.0, 1.0);
    } else {
      int k = vid - 6;
      local = k == 1 ? b : a + D * shaftEnd + E * (k == 0 ? -headHalf : headHalf);
      v_edge = vec4(0.0, BARY[k]);
    }
  } else {
    // Solid: the shaft's strip, the cone, the disc under it and the dome.
    if (vid < 6) {
      vec2 c = SHAFT[vid];
      local = a + D * (c.x * shaftEnd) + E * (c.y * halfWidth);
      v_edge.x = c.y;
      normal = E;
    } else {
      vec3 U = normalize(cross(D, abs(D.y) < 0.9 ? vec3(0.0, 1.0, 0.0) : vec3(1.0, 0.0, 0.0)));
      vec3 V = cross(D, U);
      int part = vid < ${6 + 3 * SIDES} ? 0 : vid < ${6 + 6 * SIDES} ? 1 : 2;
      int k = vid - (part == 0 ? 6 : part == 1 ? ${6 + 3 * SIDES} : ${6 + 6 * SIDES});
      int corner = k % 3;
      float ang = (float(k / 3) + (corner == 0 ? 0.5 : float(corner - 1)))
        * 6.2831853 / (part == 2 ? ${TAIL_SIDES}.0 : ${SIDES}.0);
      vec3 radial = cos(ang) * U + sin(ang) * V;
      if (part == 0) {
        local = corner == 0 ? b : a + D * shaftEnd + radial * headHalf;
        normal = normalize(radial * headLen + D * headHalf);
      } else if (part == 1) {
        local = a + D * shaftEnd + (corner == 0 ? vec3(0.0) : radial * headHalf);
        normal = -D;
      } else {
        local = a + (corner == 0 ? -0.7 * D : radial) * halfWidth;
        normal = corner == 0 ? -D : radial;
      }
      v_edge.x = 2.0;
    }
  }

  v_view = local;
  v_normal = normal;
  v_math = mix(pos, tipMath, clamp(dot(local - a, D) / L, 0.0, 1.0));
  v_fog = clamp((-local.z - u_depthRange.x) / max(u_depthRange.y - u_depthRange.x, 1.0e-6), 0.0, 1.0);
  gl_Position = u_projection * vec4(local, 1.0);
  v_color = color;
}
`;

/**
 * Where the 3D arrows live: at the placement's sample points, and out of the
 * picture outside the box. Ones on a slice stay on it, following what of the
 * field lies along it; ones let go from a surface leave it, and its points
 * fill again once they have gone a spacing.
 */
function boxPlaces(field: Field3D, onSurface?: Surface3D) {
  return `
${field3dFunctions(field)}
${HASH_GLSL}
${CLIP_GLSL}
${onSurface === undefined ? "vec3 vtSurfacePoint(vec2 ab) { return vec3(vtUndefined()); }" : surfacePointSource(onSurface, field)}
${SAMPLE_GLSL}
vec3 vtUnit() { return 0.5 * (u_boxMax - u_boxMin); }
vec3 vtAllowed(vec3 F) {
  if (u_sampling == 2) F[u_sliceAxis] = 0.0;
  return F;
}
bool vtPoint(int id, out vec3 p) { return vtSample(id, p); }
bool vtGone(vec3 p) { return vtOutsideBox(p); }
int vtPointNear(vec3 p, int home) {
  if (vtOutsideBox(p)) return -1;
  if (u_sampling == 3) {
    vec3 from;
    if (!vtSample(home, from)) return -1;
    return length((p - from) / vtUnit()) < 2.0 / float(u_count) ? home : -1;
  }
  ivec3 c = clamp(ivec3((p - u_boxMin) / (u_boxMax - u_boxMin) * float(u_count)), ivec3(0), ivec3(u_count - 1));
  if (u_sampling == 2) {
    ivec2 q = u_sliceAxis == 0 ? c.yz : u_sliceAxis == 1 ? c.xz : c.xy;
    return q.y * u_count + q.x;
  }
  return (c.z * u_count + c.y) * u_count + c.x;
}
`;
}

const ARROW_FRAGMENT = `#version 300 es
precision highp float;
precision highp int;
uniform int u_clip;
uniform int u_shape;
uniform int u_ortho;
uniform int u_shading;
uniform int u_outline;
uniform float u_fog;
uniform float u_alpha;
in vec4 v_color;
in vec3 v_normal;
in vec3 v_view;
in vec3 v_math;
in vec4 v_edge;
in float v_fog;
out vec4 outColor;
${CLIP_GLSL}
void main() {
  if (u_clip == 1 && vtOutsideBox(v_math)) discard;
  vec3 c = v_color.rgb;
  vec3 n = normalize(v_normal);
  vec3 V = u_ortho == 1 ? vec3(0.0, 0.0, 1.0) : normalize(-v_view);
  // Across the shaft's strip the normal turns as a cylinder's does.
  if (u_shape == 2 && abs(v_edge.x) <= 1.0) n = n * v_edge.x + normalize(V - n * dot(n, V)) * sqrt(1.0 - v_edge.x * v_edge.x);
  if (dot(n, V) < 0.0) n = -n;
  if (u_shading == 1 && u_shape == 2) {
    vec3 L = normalize(vec3(-0.35, 0.55, 0.75));
    // Light that wraps past the edge of the lit side and a sky above: the
    // far side keeps its colour, where it used to go to brown and black and
    // the palette could not be read off it. The rim is a little darker, which
    // is what parts one arrow from the next.
    float diffuse = max((dot(n, L) + 0.35) / 1.35, 0.0);
    float spec = pow(max(dot(n, normalize(L + V)), 0.0), 40.0);
    float rim = 1.0 - max(dot(n, V), 0.0);
    c = c * (0.52 + 0.1 * n.y + 0.55 * diffuse) * (1.0 - 0.35 * rim * rim * rim) + 0.16 * spec;
  } else if (u_shading == 1 && u_shape == 1) {
    // Flat ones are drawn where there are thousands. A darker rim keeps them
    // arrows where they overlap instead of one mass of colour.
    float inside = min(1.0 - abs(v_edge.x), 3.0 * min(v_edge.y, min(v_edge.z, v_edge.w)));
    c *= mix(0.62, 1.04, smoothstep(0.0, 0.55, inside));
  }
  if (u_outline == 1) {
    bool edge = u_shape == 2
      ? dot(n, V) < 0.3
      : u_shape == 1 && (abs(v_edge.x) > 0.55 || min(v_edge.y, min(v_edge.z, v_edge.w)) < 0.09);
    if (edge) c *= 0.22;
  }
  // Distance fading: the far side of the box recedes, so a cluster of arrows
  // separates into near and far without any depth from Desmos.
  float a = u_alpha * mix(1.0, 0.16, v_fog * u_fog);
  outColor = vec4(clamp(c, 0.0, 1.0) * a, a);
}
`;

export class Arrow3DRenderer implements Overlay3DRenderer {
  private readonly gl: WebGL2RenderingContext;
  private readonly vao: WebGLVertexArrayObject;
  private readonly program: WebGLProgram;
  private readonly uniforms: Uniforms;
  private readonly surfaceDepth: SurfaceDepth;
  private readonly scale: FieldScale3D;
  private field?: Field3D;
  private options: Arrow3DOptions = DEFAULT_ARROW_3D_OPTIONS;
  private parameters: ReadonlyMap<string, number> = new Map();
  private time = 0;
  private cssHeight = 1;
  last?: Arrow3DFrame;

  constructor(private readonly canvas: HTMLCanvasElement) {
    const gl = canvas.getContext("webgl2", {
      antialias: true,
      premultipliedAlpha: true,
      alpha: true,
      depth: true,
    });
    if (gl === null) {
      throw new FlowRendererError(
        "This browser cannot draw the 3D field: it has no WebGL2."
      );
    }
    this.gl = gl;
    this.vao = gl.createVertexArray()!;
    this.program = linkProgram3D(gl, ARROW_VERTEX, ARROW_FRAGMENT);
    this.uniforms = uniformsOf(gl, this.program);
    this.surfaceDepth = new SurfaceDepth(gl);
    this.scale = new FieldScale3D(gl, this.vao);
  }

  /** The surfaces the field is hidden or faded behind. */
  setSurfaces(surfaces: readonly Surface3D[]) {
    this.surfaces = surfaces;
    this.surfaceDepth.setSurfaces(surfaces);
  }

  get isContextLost() {
    return this.gl.isContextLost();
  }

  /** The arrows on the move, made the first time they are. */
  private stream?: ArrowStream;

  /**
   * Still arrows are a still picture, and the plugin's clock redraws a field
   * with t; ones streaming along the field want every frame.
   */
  get animating() {
    return (this.options.moveSpeed ?? 0) > 0;
  }

  /** Builds the shaders if the field changed; a no-op otherwise. */
  setField(field: Field3D) {
    if (sameField3D(this.field, field) && this.bake !== undefined) return;
    this.field = field;
    this.scale.setField(field);
    this.link();
  }

  /**
   * The surface "On a surface" places arrows on, by id, from among the ones
   * `setSurfaces` was given; undefined for none.
   */
  private onSurface?: Surface3D;
  /** Where each arrow starts and ends, and its colour. */
  private bake?: Bake;
  /** Which field and surface that is for. */
  private bakeVersion = 0;
  /** Which of its two sheets is being drawn. */
  private front = 0;
  private readonly arrays = new Map<ArrowShape3D, WebGLVertexArrayObject>();
  private readonly indices: WebGLBuffer[] = [];

  private link() {
    const { gl, field } = this;
    if (field === undefined) return;
    const bake = new Bake(
      gl,
      arrowBakeSource(field, this.onSurface),
      BAKED_NAMES.length,
      2
    );
    this.front = 0;
    this.bake?.dispose();
    this.stream?.dispose();
    this.stream = undefined;
    this.bake = bake;
    this.bakeVersion++;
  }

  /** The corners of one arrow, to draw. */
  private arrayFor(shape: ArrowShape3D) {
    const { gl } = this;
    const ready = this.arrays.get(shape);
    if (ready !== undefined) return ready;
    const vao = gl.createVertexArray();
    gl.bindVertexArray(vao);
    const indices = gl.createBuffer();
    gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER, indices);
    gl.bufferData(
      gl.ELEMENT_ARRAY_BUFFER,
      new Uint16Array(arrowIndices3D(shape)),
      gl.STATIC_DRAW
    );
    this.indices.push(indices);
    this.arrays.set(shape, vao);
    return vao;
  }

  /** Relinks only when the surface the arrows stand on has changed. */
  private chooseSurface(id: string | undefined) {
    const chosen =
      id === undefined
        ? undefined
        : (this.surfaces.find((s) => s.id === id) ?? this.surfaces[0]);
    if (JSON.stringify(chosen) === JSON.stringify(this.onSurface)) return;
    this.onSurface = chosen;
    this.link();
  }

  private surfaces: readonly Surface3D[] = [];

  setOptions(options: Arrow3DOptions) {
    this.options = options;
  }

  setParameters(values: ReadonlyMap<string, number>) {
    this.parameters = values;
  }

  setTime(seconds: number) {
    this.time = seconds;
  }

  resize(width: number, height: number, pixelRatio: number) {
    this.cssHeight = Math.max(1, height);
    const w = Math.max(1, Math.round(width * pixelRatio));
    const h = Math.max(1, Math.round(height * pixelRatio));
    if (this.canvas.width !== w) this.canvas.width = w;
    if (this.canvas.height !== h) this.canvas.height = h;
  }

  private clear() {
    const { gl } = this;
    gl.viewport(0, 0, this.canvas.width, this.canvas.height);
    gl.clearColor(0, 0, 0, 0);
    gl.clearDepth(1);
    gl.depthMask(true);
    gl.clear(gl.COLOR_BUFFER_BIT | gl.DEPTH_BUFFER_BIT);
  }

  draw(camera: Camera3D, box: Box3D, clock = 0) {
    const { gl, options: o } = this;
    this.chooseSurface(
      o.placement === "surface" ? (o.surfaceId ?? "") : undefined
    );
    const { field, program, bake } = this;
    if (field === undefined || bake === undefined) {
      this.clear();
      return;
    }

    const mathToView = multiplyMat4(camera.view, camera.world);
    const boxPx = boxScreenSize(camera, box);
    const count =
      o.count === "auto"
        ? autoArrowCount3D(o.placement, boxPx)
        : clamp(Math.round(o.count), 1, 64);
    const instances = arrowInstances3D(o.placement, count);
    const shape = o.shape === "auto" ? autoArrowShape3D(instances) : o.shape;
    const { speedScale, scaleSource } = this.speedScale(box, count, instances);
    const cut = cutUniforms(mathToView, box, o.cut);

    gl.bindVertexArray(this.vao);
    /** The field, the box and where its sample points are. */
    const uploadPlaces = (u: Uniforms) => {
      uploadField3DParameters(gl, u, field, this.parameters, this.time);
      gl.uniform3fv(u.u_boxMin, box.min);
      gl.uniform3fv(u.u_boxMax, box.max);
      // On a surface with none to stand on, there are no arrows to draw.
      gl.uniform1i(
        u.u_sampling,
        o.placement === "surface" && this.onSurface === undefined
          ? PLACEMENT_INDEX.jitter
          : PLACEMENT_INDEX[o.placement]
      );
      if (this.onSurface !== undefined) {
        const d = surfaceDomain(this.onSurface, box);
        gl.uniform2fv(u.u_surfFrom, d.from);
        gl.uniform2fv(u.u_surfTo, d.to);
        uploadField3DParameters(
          gl,
          u,
          this.onSurface,
          this.parameters,
          this.time
        );
      }
      gl.uniform1i(u.u_count, count);
      gl.uniform1i(u.u_sliceAxis, o.sliceAxis);
      gl.uniform1f(u.u_slicePos, o.slicePosition);
    };
    // The spacing is two box half-widths over the count.
    const length = (o.lengthMultiple * 2) / count;
    const moving = this.animating;
    const key = [
      this.bakeVersion,
      box.min,
      box.max,
      count,
      o.placement,
      o.sliceAxis,
      o.slicePosition,
      o.lengthMode,
      length,
      o.colorMode,
      o.palette,
      o.fixedColor,
      o.saturation,
      o.contrast,
      speedScale,
      ...this.parameters,
      field.usesTime || this.onSurface?.usesTime === true ? this.time : 0,
    ].join("|");
    const upload = (step?: number) => (u: Uniforms) => {
      uploadPlaces(u);
      gl.uniform1i(u.u_streaming, moving ? 1 : 0);
      if (moving) this.stream!.bind(u, step);
      gl.uniform1i(u.u_lengthMode, LENGTH_INDEX[o.lengthMode]);
      gl.uniform1f(u.u_length, length);
      gl.uniform1f(u.u_cap, LENGTH_CAP);
      gl.uniform1i(u.u_colorMode, o.colorMode === "fixed" ? 1 : 0);
      gl.uniform3fv(u.u_fixedColor, hexToUnitRGB(o.fixedColor));
      gl.uniform1f(u.u_speedScale, Math.max(1e-9, speedScale));
      const palette = paletteUniforms(o.palette);
      gl.uniform1fv(u.u_paletteAt, palette.positions);
      gl.uniform3fv(u.u_paletteRGB, palette.colors);
      gl.uniform1i(u.u_paletteCount, palette.count);
      gl.uniform1i(u.u_paletteIsHue, o.palette === "direction-hue" ? 1 : 0);
      gl.uniform1f(u.u_saturation, o.saturation);
      gl.uniform1f(u.u_contrast, o.contrast);
    };
    let drawn = instances;
    let step = "still";
    if (moving) {
      const stream = (this.stream ??= new ArrowStream(gl, {
        dimension: 3,
        glsl: boxPlaces(field, this.onSurface),
      }));
      stream.step({
        points: instances,
        spacing: 2 / count,
        speed: o.moveSpeed ?? 0,
        scale: Math.max(1e-9, speedScale),
        seconds: clock,
        upload: uploadPlaces,
        ahead: (at) => {
          const next = `${key}|${stream.steps + 1}`;
          bake.run(stream.arrows, next, upload(at), 1 - this.front);
        },
      });
      drawn = stream.arrows;
      step = String(stream.steps);
    } else {
      this.stream?.dispose();
      this.stream = undefined;
    }
    this.front = bake.holding(`${key}|${step}`) ?? this.front;
    bake.run(drawn, `${key}|${step}`, upload(), this.front);
    // Not before the passes above: a canvas cleared and then left for another
    // target costs as much again as drawing the arrows.
    this.clear();
    gl.enable(gl.BLEND);
    gl.blendFunc(gl.ONE, gl.ONE_MINUS_SRC_ALPHA);
    const u = this.uniforms;
    gl.useProgram(program);
    gl.uniform3fv(u.u_boxMin, box.min);
    gl.uniform3fv(u.u_boxMax, box.max);
    gl.uniformMatrix4fv(u.u_mathToView, false, mathToView);
    gl.uniformMatrix4fv(u.u_projection, false, camera.projection);
    gl.uniform1i(u.u_ortho, camera.orthographic ? 1 : 0);
    gl.uniform1f(u.u_viewportH, this.cssHeight);
    gl.uniform1i(u.u_shape, SHAPE_INDEX[shape]);
    bake.bind(this.front, BAKED_UNIT);
    BAKED_NAMES.forEach((name, i) => gl.uniform1i(u[name], BAKED_UNIT + i));
    gl.uniform1f(u.u_between, moving ? this.stream!.between : 0);
    gl.uniform1f(u.u_widthPx, o.widthPx);
    gl.uniform2fv(u.u_depthRange, depthRange(mathToView, box));
    gl.uniform1i(u.u_clip, o.clip ? 1 : 0);
    gl.uniform1i(u.u_shading, o.shading ? 1 : 0);
    gl.uniform1i(u.u_outline, o.outline ? 1 : 0);
    gl.uniform1f(u.u_fog, o.fog ? 1 : 0);
    gl.uniform1f(u.u_alpha, 1);
    uploadCut(gl, u, cut);

    const drawArrows = () => {
      gl.bindVertexArray(this.arrayFor(shape));
      gl.drawElementsInstanced(
        shape === "lines" ? gl.LINES : gl.TRIANGLES,
        verticesPerArrow3D(shape),
        gl.UNSIGNED_SHORT,
        0,
        drawn
      );
    };
    // The user's surfaces, depth only, first: Desmos's own depth is in
    // another context, and this copy is the only way an arrow can know it is
    // behind one.
    const occluding = o.occlusion !== "over" && this.surfaceDepth.count > 0;
    if (occluding) {
      this.surfaceDepth.draw(
        mathToView,
        camera.projection,
        box,
        o.surfaceResolution === "auto"
          ? AUTO_SURFACE_RESOLUTION
          : o.surfaceResolution,
        this.parameters,
        this.time
      );
      gl.useProgram(program);
    }
    if (occluding && o.occlusion === "fade") {
      // What a surface covers, drawn faintly first: only fragments behind
      // the copy pass a GREATER test against its depth.
      gl.enable(gl.DEPTH_TEST);
      gl.depthFunc(gl.GREATER);
      gl.depthMask(false);
      gl.uniform1f(u.u_alpha, 0.22);
      drawArrows();
      gl.uniform1f(u.u_alpha, 1);
    }
    if (occluding || o.selfDepth) {
      gl.enable(gl.DEPTH_TEST);
      gl.depthFunc(gl.LEQUAL);
      gl.depthMask(o.selfDepth);
    } else {
      gl.disable(gl.DEPTH_TEST);
    }
    drawArrows();
    gl.depthMask(true);
    gl.bindVertexArray(null);
    this.last = {
      instances,
      count,
      shape,
      speedScale,
      scaleSource,
      boxPx,
      cameraAzimuth: cut.facing,
      hidingSurfaces: occluding ? this.surfaceDepth.count : 0,
    };
  }

  /**
   * The colour scale for this frame: a number given outright, or one of the
   * two rules. The field rule's median is measured only when what it depends
   * on changes — never on a rotation — and falls back to the box rule where
   * the browser cannot read a float back.
   */
  private speedScale(
    box: Box3D,
    count: number,
    instances: number
  ): { speedScale: number; scaleSource: ScaleRule3D | "manual" } {
    const { scale } = this.options;
    if (typeof scale === "number")
      return { speedScale: scale, scaleSource: "manual" };
    const o = this.options;
    const resolved = this.scale.resolve(
      scale,
      box,
      {
        placement: o.placement,
        count,
        sliceAxis: o.sliceAxis,
        slicePosition: o.slicePosition,
        instances,
      },
      this.parameters,
      this.time
    );
    this.gl.viewport(0, 0, this.canvas.width, this.canvas.height);
    return resolved;
  }

  destroy() {
    const { gl } = this;
    gl.deleteProgram(this.program);
    this.bake?.dispose();
    this.bake = undefined;
    for (const b of this.indices) gl.deleteBuffer(b);
    for (const a of this.arrays.values()) gl.deleteVertexArray(a);
    this.stream?.dispose();
    this.stream = undefined;
    this.surfaceDepth.dispose();
    this.scale.dispose();
    gl.deleteVertexArray(this.vao);
  }
}

/** The box's size on screen, in CSS pixels: the diagonal of its outline. */
export function boxScreenSize(camera: Camera3D, box: Box3D) {
  let x0 = Infinity;
  let x1 = -Infinity;
  let y0 = Infinity;
  let y1 = -Infinity;
  for (let i = 0; i < 8; i++) {
    const p = projectToScreen(
      camera,
      i & 1 ? box.max[0] : box.min[0],
      i & 2 ? box.max[1] : box.min[1],
      i & 4 ? box.max[2] : box.min[2]
    );
    if (p === undefined) continue;
    x0 = Math.min(x0, p.x);
    x1 = Math.max(x1, p.x);
    y0 = Math.min(y0, p.y);
    y1 = Math.max(y1, p.y);
  }
  return Number.isFinite(x0) ? Math.hypot(x1 - x0, y1 - y0) : 0;
}

function clamp(v: number, lo: number, hi: number) {
  return Math.min(hi, Math.max(lo, v));
}
