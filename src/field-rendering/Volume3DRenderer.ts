/**
 * Two ways of drawing a field over Desmos 3D that show its middle as well as
 * its edges: streamlines traced through the box, and a glow cloud whose
 * density follows the field's strength.
 *
 * Arrows are opaque, and a box full of opaque glyphs is a wall: the front
 * layer hides the middle, which is usually where the field's structure is.
 * Both looks here are many thin, faint marks instead, so the eye sees through
 * the near ones to the far ones.
 *
 * Streamlines are traced on the GPU — RK4, at unit speed in box units, every
 * other line backwards so sources and sinks look alike — into a history
 * texture array, and kept: the trace depends on the field, the box and the
 * settings, never on the camera, so turning the view only redraws it. The
 * animated look is that of 3dstreamlines (James Runnalls, MIT): a lit stretch
 * of each line travels along it, its tail fading by exp(1 − 1/c²), each line
 * at its own phase. Here it is a window moving over the stored trace, so
 * animating integrates nothing.
 *
 * Ported from the step-1 mock-up (`docs/mockups/vector-3d-arrows/looks.ts`).
 */
import {
  Bake,
  FULLSCREEN_VERTEX,
  ITEM_GLSL,
  PACK_GLSL,
  UNPACK_GLSL,
} from "./Bake";
import { multiplyMat4, type Camera3D } from "./camera3d";
import {
  field3dFunctions,
  sameField3D,
  uploadField3DParameters,
  type Field3D,
} from "./field3d";
import { FieldScale3D, type ScaleRule3D } from "./FieldScale3D";
import { boxRect } from "./Flow3DRenderer";
import { FlowRendererError } from "./FlowRenderer";
import {
  CLIP_GLSL,
  CUT_GLSL,
  cutUniforms,
  depthRange,
  HASH_GLSL,
  hexToUnitRGB,
  uploadCut,
  type CutSettings,
} from "./glsl3d";
import type { Box3D, Overlay3DRenderer } from "./Overlay3D";
import { PALETTE_GLSL, paletteUniforms, type PaletteID } from "./palettes";
import { linkProgram3D, uniformsOf, type Uniforms } from "./program3d";
import { AUTO_SURFACE_RESOLUTION, SurfaceDepth } from "./SurfaceDepth";
import type { Surface3D } from "./surfaces3d";
import type { Occlusion3D } from "./Arrow3DRenderer";
import { OUTLINE, SteadyBoxSize } from "./boxSize";

type VolumeLook3D = "streamlines" | "cloud";

export interface Volume3DOptions {
  look: VolumeLook3D;
  /** Streamlines, or Auto from the box's size on screen. */
  lines: number | "auto";
  /** Steps along each line. */
  steps: number;
  /** Each line's length, as a fraction of the box's diagonal. */
  lineLength: number;
  lineOpacity: number;
  /**
   * How far a streamline that shows nothing gives way to those that do, 0 to
   * 1: at 1, only lines that wind, loop or are caught are drawn in full, and
   * one passing straight through fades to nearly nothing (`WORTH`).
   */
  focus: number;
  /** Send a lit stretch along each streamline, with the flow. */
  animate: boolean;
  /** Line lengths travelled per second. */
  flowSpeed: number;
  /** How much of a line is lit at once. */
  flowWindow: number;
  /**
   * How much of a still line's strength stays where no light is passing, 0 to
   * 1. Above 0 the whole picture is there at once, as it is when still, and
   * the light running along it says which way and that it flows.
   */
  rest: number;
  /** Points tried for the cloud, or Auto. */
  points: number | "auto";
  pointPx: number;
  cloudOpacity: number;
  /** How sharply the cloud thins out where the field is weak. */
  cloudContrast: number;
  /** Colour the cloud by direction, which separates a dipole's lobes. */
  cloudByDirection: boolean;
  colorMode: "magnitude" | "fixed";
  palette: PaletteID;
  fixedColor: string;
  saturation: number;
  contrast: number;
  scale: number | ScaleRule3D;
  fog: boolean;
  clip: boolean;
  cut: CutSettings;
  occlusion: Occlusion3D;
  surfaceResolution: number | "auto";
  /**
   * A dark laid over the graph, as the particle flow is drawn on; "" for
   * none. On it, light builds up where lines cross.
   */
  backdrop?: string;
  backdropOpacity?: number;
}

export const DEFAULT_VOLUME_3D_OPTIONS: Volume3DOptions = {
  look: "streamlines",
  lines: "auto",
  steps: 96,
  lineLength: 0.6,
  lineOpacity: 0.4,
  focus: 0,
  animate: true,
  flowSpeed: 0.25,
  flowWindow: 0.4,
  rest: 0,
  points: "auto",
  pointPx: 2,
  cloudOpacity: 0.35,
  cloudContrast: 3,
  cloudByDirection: false,
  colorMode: "magnitude",
  palette: "spectral",
  fixedColor: "#2f6fd6",
  saturation: 1,
  contrast: 1,
  scale: "field",
  fog: false,
  clip: true,
  cut: { cutaway: "off", angle: Math.PI / 2, turn: undefined },
  occlusion: "hide",
  surfaceResolution: "auto",
};

/**
 * Auto's counts, from the box's size on screen: threads about one per 9 px of
 * it, and a cloud of about half a point per square pixel — dense enough to
 * read as a volume, faint enough to see through.
 */
export function autoLines3D(boxPx: number) {
  return clamp(Math.round((boxPx / 9) ** 2), 800, 6000);
}
export function autoPoints3D(boxPx: number) {
  return clamp(Math.round(0.5 * boxPx ** 2), 40_000, 400_000);
}

export interface Volume3DFrame {
  look: VolumeLook3D;
  /** Lines traced, or points tried. */
  count: number;
  vertices: number;
  speedScale: number;
  scaleSource: ScaleRule3D | "manual";
  boxPx: number;
  cameraAzimuth: number;
  hidingSurfaces: number;
}

/** The colour scale is measured over a jittered 10³, as the arrows' would be. */
const SCALE_SAMPLING = {
  placement: "jitter" as const,
  count: 10,
  sliceAxis: 2 as const,
  slicePosition: 0.5,
  instances: 1000,
};

/** One step of every line at once, in a fragment shader. */
function traceFragment(field: Field3D) {
  return `#version 300 es
precision highp float;
precision highp int;
uniform highp sampler2D u_state;
uniform float u_step;
uniform int u_init;
uniform int u_count;
layout(location = 0) out vec4 o_state;
layout(location = 1) out vec4 o_history;
${field3dFunctions(field)}
${HASH_GLSL}
${CLIP_GLSL}

/**
 * The direction of the line at p, at unit speed in box half-widths. A line
 * at unit speed has the same length whatever the field's magnitude, so a
 * line near a pole does not leave the box in one step and a line where the
 * field is weak does not stall: magnitude is shown by colour instead.
 */
vec3 vtDirection(vec3 p) {
  vec3 half_ = 0.5 * (u_boxMax - u_boxMin);
  vec3 w = vtField(p) / half_;
  float l = length(w);
  return l < 1.0e-12 ? vec3(0.0) : half_ * (w / l);
}

void main() {
  ivec2 q = ivec2(gl_FragCoord.xy);
  int width = textureSize(u_state, 0).x;
  int id = q.y * width + q.x;
  vec4 s;
  if (u_init == 1) {
    vec3 t = vtHash3(uint(id) * 2654435761u + 7u);
    s = vec4(mix(u_boxMin, u_boxMax, t), id < u_count ? 1.0 : -1.0);
  } else {
    s = texelFetch(u_state, q, 0);
    if (s.w > 0.0) {
      vec3 p = s.xyz;
      // Every other line is traced backwards. Traced only forwards, lines
      // start anywhere but all end in the sinks, and pile up there: a
      // negative charge would look far busier than the positive one.
      float h = id % 2 == 0 ? u_step : -u_step;
      vec3 k1 = vtDirection(p);
      vec3 k2 = vtDirection(p + 0.5 * h * k1);
      vec3 k3 = vtDirection(p + 0.5 * h * k2);
      vec3 k4 = vtDirection(p + h * k3);
      vec3 next = p + h * (k1 + 2.0 * k2 + 2.0 * k3 + k4) / 6.0;
      // A line that leaves the box, or reaches a point with no direction,
      // ends there. Its position stays where it was, so the rest of the
      // line collapses onto its last point instead of jumping anywhere.
      if (length(k1) == 0.0 || vtOutsideBox(next)) s.w = -1.0;
      else s.xyz = next;
    }
  }
  o_state = s;
  o_history = vec4(s.xyz, s.w > 0.0 ? length(vtField(s.xyz)) : -1.0);
}
`;
}

/**
 * How much each line has to show, 0 to 1, from how far it turns in all: half a
 * turn or more says swirl, loop, or a line caught at a sink or a pole, where
 * it doubles back on itself step after step; one that only crosses the box
 * says nothing its neighbours do not. In box half-widths, as it was traced, so
 * a long thin box does not make its lines look straight.
 */
const WORTH = `#version 300 es
precision highp float;
precision highp int;
uniform highp sampler2DArray u_history;
uniform int u_steps;
uniform vec3 u_half;
layout(location = 0) out float o_worth;
void main() {
  ivec2 line = ivec2(gl_FragCoord.xy);
  vec3 before = texelFetch(u_history, ivec3(line, 0), 0).xyz;
  vec3 way = vec3(0.0);
  float turned = 0.0;
  // Every third point: enough to follow a turn, and past what a half float's
  // rounding would add to one.
  for (int k = 3; k < u_steps; k += 3) {
    vec4 h = texelFetch(u_history, ivec3(line, k), 0);
    if (h.w < 0.0) break;
    vec3 run = (h.xyz - before) / u_half;
    before = h.xyz;
    float l = length(run);
    // Went nowhere in three steps: caught.
    if (l < 1.0e-3) { turned += 1.0; continue; }
    run /= l;
    if (way != vec3(0.0)) turned += acos(clamp(dot(way, run), -1.0, 1.0));
    way = run;
  }
  o_worth = smoothstep(0.7, 4.0, turned);
}
`;

const COMMON_UNIFORMS = `
uniform mat4 u_mathToView;
uniform mat4 u_projection;
uniform float u_opacity;
uniform vec2 u_depthRange;
float vtFogFor(vec3 view) {
  return clamp((-view.z - u_depthRange.x) / max(u_depthRange.y - u_depthRange.x, 1.0e-6), 0.0, 1.0);
}
`;

const COLOR_GLSL = `
uniform float u_speedScale;
uniform int u_colorMode;
uniform vec3 u_fixedColor;
vec3 vtColorFor(float m) {
  return u_colorMode == 1 ? vtAdjust(u_fixedColor) : vtPalette(1.0 - exp(-m / u_speedScale));
}
`;

const LINE_VERTEX = `#version 300 es
precision highp float;
precision highp int;
${COMMON_UNIFORMS}
uniform highp sampler2DArray u_history;
uniform highp sampler2D u_worth;
uniform float u_focus;
uniform int u_width;
uniform int u_steps;
uniform int u_points;
uniform int u_animate;
uniform float u_clock;
uniform float u_flowSpeed;
uniform float u_window;
uniform float u_rest;
uniform float u_linePx;
uniform vec2 u_viewportPx;
uniform int u_dark;
out vec2 v_across;
out vec4 v_color;
out vec3 v_view;
out vec3 v_math;
out float v_fog;
${HASH_GLSL}
${PALETTE_GLSL}
${COLOR_GLSL}
/**
 * How bright a thread running along \`along\` is: a thin shiny one is
 * brightest across the light and dark towards it, which is how the eye tells
 * which way a line runs in depth. Diffuse, then the highlight.
 */
vec2 vtThread(vec3 along) {
  float l = length(along);
  if (l < 1.0e-9) return vec2(1.0, 0.0);
  float c = dot(along / l, vec3(-0.41, 0.68, 0.61));
  float across = sqrt(max(1.0 - c * c, 0.0));
  float half_ = dot(along / l, normalize(vec3(-0.41, 0.68, 1.61)));
  return vec2(across, pow(max(1.0 - half_ * half_, 0.0), 24.0));
}
void main() {
  int id = gl_InstanceID;
  ivec2 line = ivec2(id % u_width, id / u_width);
  float shown = 1.0;
  if (u_focus > 0.0) {
    float worth = texelFetch(u_worth, line, 0).r;
    shown = mix(1.0, 0.04 + 1.36 * worth, u_focus);
  }
  // Too faint to see: not drawn at all.
  if (shown * u_opacity < 0.02) {
    gl_Position = vec4(2.0, 2.0, 2.0, 1.0);
    return;
  }
  // How far from its tail end this point of the drawn stretch is.
  float k = float(gl_VertexID / 2) / float(u_points - 1);
  // How far along the flow it is, 0 at the upstream end.
  float along = k;
  float taper;
  float swell = 0.0;
  if (u_animate == 1) {
    // Only the lit stretch is drawn, and its ends are put between the stored
    // points: it slides, where lighting whole stored steps made it hop.
    float period = 1.0 + u_window;
    float phase = vtHash3(uint(id) * 747796405u + 11u).x * period;
    float head = mod(u_clock * u_flowSpeed + phase, period);
    along = clamp(head - u_window * (1.0 - k), 0.0, 1.0);
    float c = 1.0 - (head - along) / u_window;
    taper = c < 0.0 ? 0.0 : exp(1.0 - 1.0 / max(c * c, 1.0e-3));
    // A soft nose, and no line that stops dead where its trace ends.
    taper *= smoothstep(1.0, 0.94, c) * smoothstep(1.0, 0.93, along);
    // Over its own line, a light is wider than it, or it would be lost there.
    if (u_rest > 0.0) swell = taper;
  } else {
    // Each line fades in from one end and out towards the other, so lines
    // read as threads rather than as hard-ended sticks.
    taper = smoothstep(0.0, 0.12, along) * (1.0 - smoothstep(0.75, 1.0, along));
    if (u_rest > 0.0) taper *= u_rest;
  }
  // A line traced backwards was stored downstream-first.
  float at = (id % 2 == 0 ? along : 1.0 - along) * float(u_steps - 1);
  int i = clamp(int(at), 0, u_steps - 2);
  vec4 h0 = texelFetch(u_history, ivec3(line, i), 0);
  vec4 h1 = texelFetch(u_history, ivec3(line, i + 1), 0);
  vec3 math = mix(h0.xyz, h1.xyz, at - float(i));
  vec3 view = (u_mathToView * vec4(math, 1.0)).xyz;
  vec3 run = mat3(u_mathToView) * (h1.xyz - h0.xyz);
  v_view = view;
  v_math = math;
  v_fog = vtFogFor(view);
  gl_Position = u_projection * vec4(view, 1.0);
  vec4 ahead = u_projection * vec4(view + run, 1.0);
  vec2 way = (ahead.xy / ahead.w - gl_Position.xy / gl_Position.w) * u_viewportPx;
  float l = length(way);
  vec2 side = l > 1.0e-6 ? vec2(-way.y, way.x) / l : vec2(0.0);
  float px = u_linePx * (mix(0.55, 1.0, min(taper, 1.0)) + 1.1 * swell);
  // Half a pixel wider each side, which the fragments fade out: a smooth edge
  // for a fraction of what sampling every pixel four times over costs.
  float edge = 0.5 * px + 0.5;
  v_across = vec2(gl_VertexID % 2 == 0 ? edge : -edge, edge);
  gl_Position.xy += side * 2.0 * v_across.x / u_viewportPx * gl_Position.w;
  float m = mix(h0.w, h1.w, at - float(i));
  float a = h0.w < 0.0 || h1.w < 0.0 ? 0.0 : min(1.0, u_opacity * shown * (1.0 + 2.0 * swell)) * taper;
  vec2 lit = vtThread(run);
  vec3 rgb = vtColorFor(m);
  rgb = u_dark == 1
    ? rgb * (0.45 + 0.65 * lit.x) + 0.35 * lit.y * rgb
    : rgb * (0.6 + 0.4 * lit.x);
  // A light stands out from the lines under it: darker on paper, and brighter
  // on the backdrop, where they build up towards white.
  rgb *= u_dark == 1 ? 1.0 + 0.6 * swell : 1.0 - 0.3 * swell;
  v_color = vec4(min(rgb, 1.0) * a, a);
}
`;

/**
 * Points along the drawn stretch of a line: one to every `spacing` pixels of
 * it, at ten of which a curve round a circle of fifty pixels is a quarter of a pixel off,
 * and never more than seven to every ten stored.
 */
function pointsDrawn(
  steps: number,
  share: number,
  linePx: number,
  spacing: number
) {
  const lit = Math.min(1, share);
  return clamp(
    Math.ceil((lit * linePx) / spacing) + 1,
    6,
    Math.ceil(0.7 * steps * lit)
  );
}

/** Puts the kept picture of the still lines on the canvas. */
const KEPT_FRAGMENT = `#version 300 es
precision highp float;
uniform highp sampler2D u_kept;
out vec4 outColor;
void main() { outColor = texelFetch(u_kept, ivec2(gl_FragCoord.xy), 0); }
`;

/** The settings a still line's look follows, besides where it runs. */
const LINE_LOOK = [
  "lineOpacity",
  "focus",
  "animate",
  "rest",
  "colorMode",
  "palette",
  "fixedColor",
  "saturation",
  "contrast",
  "fog",
  "clip",
  "backdrop",
  "backdropOpacity",
] as const;

/** Seconds without a change after which the view has been let go of. */
const SETTLE = 0.15;

/** A streamline's width at its brightest, in CSS pixels. */
const LINE_PX = 1.5;

/**
 * The cloud's points, one to a pixel: where each is and its colour, or no
 * colour for one that is not kept.
 */
function cloudBakeSource(field: Field3D) {
  return `#version 300 es
precision highp float;
precision highp int;
uniform float u_densityContrast;
uniform int u_byDirection;
layout(location = 0) out vec4 b_point;
${ITEM_GLSL}
${field3dFunctions(field)}
${HASH_GLSL}
${CLIP_GLSL}
${PALETTE_GLSL}
${PACK_GLSL}
${COLOR_GLSL}
void main() {
  uint id = uint(vtItem());
  vec3 p = mix(u_boxMin, u_boxMax, vtHash3(id * 2246822519u + 3u));
  vec3 F = vtField(p);
  float m = length(F);
  float ramp = 1.0 - exp(-m / u_speedScale);
  // Keep a point with probability rising with the ramp, so the cloud is
  // dense where the field is strong and thins out to nothing where it is
  // weak: the field's own shape drawn as density. The exponent sharpens that
  // edge without moving where it is.
  bool kept = vtHash3(id ^ 0x68bc21ebu).x <= pow(ramp, u_densityContrast);
  // By direction: the absolute direction as red, green and blue, the map 3D
  // flow and diffusion imaging use. Strength alone is a featureless blob for
  // many fields (a dipole's is); direction is what separates its lobes.
  vec3 rgb = u_byDirection == 1 ? abs(F) / max(m, 1.0e-12) : vtColorFor(m);
  b_point = vec4(p, kept ? vtPack(rgb) : -1.0);
}
`;
}

const CLOUD_VERTEX = `#version 300 es
precision highp float;
precision highp int;
${COMMON_UNIFORMS}
uniform highp sampler2D u_cloud;
uniform float u_pointPx;
uniform vec2 u_viewportPx;
uniform float u_fog;
uniform float u_alpha;
flat out vec4 v_color;
out vec2 v_at;
${UNPACK_GLSL}
${CUT_GLSL}
// A triangle round each dot: what a GPU makes of a point is two, by way of a
// stage of its own that costs more than all the rest.
const vec2 ROUND[3] = vec2[3](vec2(0.0, 2.0), vec2(-1.7320508, -1.0), vec2(1.7320508, -1.0));
void main() {
  int across = textureSize(u_cloud, 0).x;
  int id = gl_VertexID / 3;
  vec4 point = texelFetch(u_cloud, ivec2(id % across, id / across), 0);
  vec3 view = (u_mathToView * vec4(point.xyz, 1.0)).xyz;
  gl_Position = vec4(2.0, 2.0, 2.0, 1.0);
  if (point.w < 0.0 || vtCutAway(point.xyz, view)) return;
  gl_Position = u_projection * vec4(view, 1.0);
  v_at = ROUND[gl_VertexID % 3];
  gl_Position.xy += v_at * u_pointPx / u_viewportPx * gl_Position.w;
  float a = u_alpha * u_opacity * mix(1.0, 0.25, vtFogFor(view) * u_fog);
  v_color = vec4(vtUnpack(point.w).rgb * a, a);
}
`;

const CLOUD_FRAGMENT = `#version 300 es
precision mediump float;
flat in vec4 v_color;
in vec2 v_at;
out vec4 outColor;
void main() { outColor = v_color * (1.0 - smoothstep(0.6, 1.0, length(v_at))); }
`;

const GLOW_FRAGMENT = `#version 300 es
precision highp float;
precision highp int;
uniform int u_clip;
uniform float u_fog;
uniform float u_alpha;
in vec2 v_across;
in vec4 v_color;
in vec3 v_view;
in vec3 v_math;
in float v_fog;
out vec4 outColor;
${CLIP_GLSL}
${CUT_GLSL}
void main() {
  if (u_clip == 1 && vtOutsideBox(v_math)) discard;
  if (vtCutAway(v_math, v_view)) discard;
  float a = clamp(v_across.y - abs(v_across.x), 0.0, 1.0);
  a *= u_alpha * mix(1.0, 0.25, v_fog * u_fog);
  outColor = v_color * a;
}
`;

export class Volume3DRenderer implements Overlay3DRenderer {
  private readonly gl: WebGL2RenderingContext;
  private readonly vao: WebGLVertexArrayObject;
  private readonly framebuffer: WebGLFramebuffer;
  private readonly lineProgram: WebGLProgram;
  private readonly lineUniforms: Uniforms;
  private traceProgram?: WebGLProgram;
  private traceUniforms: Uniforms = {};
  private readonly cloudProgram: WebGLProgram;
  private readonly cloudUniforms: Uniforms;
  /** The cloud's points, worked out when something they depend on changes. */
  private cloud?: Bake;
  private readonly surfaceDepth: SurfaceDepth;
  private readonly scale: FieldScale3D;
  private readonly canTrace: boolean;
  private state: WebGLTexture[] = [];
  private history?: WebGLTexture;
  private readonly boxSize = new SteadyBoxSize();
  /**
   * The still lines as they were last drawn, for as long as nothing they
   * depend on changes: with light running along them, or Desmos redrawing for
   * its own reasons, only what moved is drawn again.
   */
  private kept?: { texture: WebGLTexture; width: number; height: number };
  private keptKey = "";
  private lastKey = "";
  /** When that last changed, in seconds. */
  private changedAt = -Infinity;
  private readonly keptProgram: WebGLProgram;
  private readonly keptUniforms: Uniforms;
  private traceKey = "";
  private traceWidth = 0;
  private traceHeight = 0;
  /** What each line has to show (`WORTH`), worked out as they are traced. */
  private worth?: WebGLTexture;
  private readonly worthProgram: WebGLProgram;
  private readonly worthUniforms: Uniforms;
  private historySteps = 0;
  private field?: Field3D;
  private fieldVersion = 0;
  private options: Volume3DOptions = DEFAULT_VOLUME_3D_OPTIONS;
  private parameters: ReadonlyMap<string, number> = new Map();
  /** The field's own clock, `t`. */
  private time = 0;
  private pixelRatio = 1;
  last?: Volume3DFrame;

  constructor(private readonly canvas: HTMLCanvasElement) {
    const gl = canvas.getContext("webgl2", {
      // Every mark here softens its own edge.
      antialias: false,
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
    this.vao = gl.createVertexArray();
    this.framebuffer = gl.createFramebuffer();
    this.canTrace = gl.getExtension("EXT_color_buffer_float") !== null;
    this.lineProgram = linkProgram3D(gl, LINE_VERTEX, GLOW_FRAGMENT);
    this.lineUniforms = uniformsOf(gl, this.lineProgram);
    this.worthProgram = linkProgram3D(gl, FULLSCREEN_VERTEX, WORTH);
    this.worthUniforms = uniformsOf(gl, this.worthProgram);
    this.keptProgram = linkProgram3D(gl, FULLSCREEN_VERTEX, KEPT_FRAGMENT);
    this.keptUniforms = uniformsOf(gl, this.keptProgram);
    this.cloudProgram = linkProgram3D(gl, CLOUD_VERTEX, CLOUD_FRAGMENT);
    this.cloudUniforms = uniformsOf(gl, this.cloudProgram);
    this.surfaceDepth = new SurfaceDepth(gl);
    this.scale = new FieldScale3D(gl, this.vao);
  }

  get isContextLost() {
    return this.gl.isContextLost();
  }

  /** Animated streamlines want frames between Desmos's redraws. */
  get animating() {
    return this.options.look === "streamlines" && this.options.animate;
  }

  setField(field: Field3D) {
    if (sameField3D(this.field, field)) return;
    const { gl } = this;
    const cloud = this.canTrace
      ? new Bake(gl, cloudBakeSource(field), 1)
      : undefined;
    const trace = this.canTrace
      ? linkProgram3D(gl, FULLSCREEN_VERTEX, traceFragment(field))
      : undefined;
    this.cloud?.dispose();
    if (this.traceProgram !== undefined) gl.deleteProgram(this.traceProgram);
    this.cloud = cloud;
    this.traceProgram = trace;
    this.traceUniforms = trace !== undefined ? uniformsOf(gl, trace) : {};
    this.field = field;
    this.fieldVersion++;
    this.scale.setField(field);
  }

  setSurfaces(surfaces: readonly Surface3D[]) {
    this.surfaceDepth.setSurfaces(surfaces);
  }

  setOptions(options: Volume3DOptions) {
    this.options = options;
  }

  setParameters(values: ReadonlyMap<string, number>) {
    this.parameters = values;
  }

  setTime(seconds: number) {
    this.time = seconds;
  }

  resize(width: number, height: number, pixelRatio: number) {
    this.pixelRatio = pixelRatio;
    const w = Math.max(1, Math.round(width * pixelRatio));
    const h = Math.max(1, Math.round(height * pixelRatio));
    if (this.canvas.width !== w) this.canvas.width = w;
    if (this.canvas.height !== h) this.canvas.height = h;
  }

  draw(camera: Camera3D, box: Box3D, clock: number) {
    const { gl, options: o, field } = this;
    const dark = o.backdrop !== undefined && o.backdrop !== "";
    const ba = dark ? Math.min(1, Math.max(0, o.backdropOpacity ?? 0.9)) : 0;
    const clear = () => {
      const [r, g, b] = hexToUnitRGB(dark ? o.backdrop! : "#000000");
      gl.viewport(0, 0, this.canvas.width, this.canvas.height);
      gl.clearColor(r * ba, g * ba, b * ba, ba);
      gl.clearDepth(1);
      gl.depthMask(true);
      gl.clear(gl.COLOR_BUFFER_BIT | gl.DEPTH_BUFFER_BIT);
    };
    if (field === undefined) {
      clear();
      return;
    }
    if (!this.canTrace) {
      clear();
      throw new FlowRendererError(
        "Streamlines and the glow cloud need float render targets, which this browser does not offer. The arrows still work."
      );
    }

    const mathToView = multiplyMat4(camera.view, camera.world);
    const boxPx = OUTLINE * this.boxSize.of(camera, box);
    const { speedScale, scaleSource } = this.scale.resolve(
      o.scale,
      box,
      SCALE_SAMPLING,
      this.parameters,
      this.time
    );
    const lines =
      o.lines === "auto"
        ? autoLines3D(boxPx)
        : Math.max(1, Math.round(o.lines));
    const points =
      o.points === "auto"
        ? autoPoints3D(boxPx)
        : Math.max(1, Math.round(o.points));
    const uploadColours = (u: Uniforms) => {
      gl.uniform1f(u.u_speedScale, Math.max(1e-9, speedScale));
      gl.uniform1i(u.u_colorMode, o.colorMode === "fixed" ? 1 : 0);
      gl.uniform3fv(u.u_fixedColor, hexToUnitRGB(o.fixedColor));
      const palette = paletteUniforms(o.palette);
      gl.uniform1fv(u.u_paletteAt, palette.positions);
      gl.uniform3fv(u.u_paletteRGB, palette.colors);
      gl.uniform1i(u.u_paletteCount, palette.count);
      gl.uniform1i(u.u_paletteIsHue, o.palette === "direction-hue" ? 1 : 0);
      gl.uniform1f(u.u_saturation, o.saturation);
      gl.uniform1f(u.u_contrast, o.contrast);
    };
    if (o.look === "streamlines") this.trace(box, lines, o.steps, o.lineLength);
    else this.bakeCloud(box, points, speedScale, uploadColours);
    const cut = cutUniforms(mathToView, box, o.cut);
    const occluding = o.occlusion !== "over" && this.surfaceDepth.count > 0;
    const blend = () => {
      gl.enable(gl.BLEND);
      // On the backdrop, screen blending, as the particle flow: crossings
      // brighten towards white without passing it.
      if (ba > 0) {
        gl.blendFuncSeparate(
          gl.ONE,
          gl.ONE_MINUS_SRC_COLOR,
          gl.ONE,
          gl.ONE_MINUS_SRC_ALPHA
        );
      } else gl.blendFunc(gl.ONE, gl.ONE_MINUS_SRC_ALPHA);
    };

    const streamlines = o.look === "streamlines";
    const program = streamlines ? this.lineProgram : this.cloudProgram;
    const u = streamlines ? this.lineUniforms : this.cloudUniforms;
    gl.bindVertexArray(this.vao);
    gl.useProgram(program);
    gl.uniformMatrix4fv(u.u_mathToView, false, mathToView);
    gl.uniformMatrix4fv(u.u_projection, false, camera.projection);
    gl.uniform3fv(u.u_boxMin, box.min);
    gl.uniform3fv(u.u_boxMax, box.max);
    if (streamlines) uploadColours(u);
    gl.uniform2fv(u.u_depthRange, depthRange(mathToView, box));
    gl.uniform1i(u.u_clip, o.clip ? 1 : 0);
    gl.uniform1f(u.u_fog, o.fog ? 1 : 0);
    gl.uniform1f(u.u_alpha, 1);
    uploadCut(gl, u, cut);
    // Everything the still lines are drawn from: the same as last time, and
    // they are only put back.
    const same = [
      camera.view,
      camera.world,
      camera.projection,
      this.canvas.width,
      this.canvas.height,
      this.traceKey,
      speedScale,
      LINE_LOOK.map((name) => o[name]),
      o.cut.cutaway,
      o.cut.angle,
      o.cut.turn,
    ].join();
    const lights = streamlines && o.animate;
    const wholeLines = streamlines && (!o.animate || o.rest > 0);
    const unchanged = same === this.lastKey;
    if (!unchanged && this.lastKey !== "") this.changedAt = clock;
    this.lastKey = same;
    // A drag has frames in which nothing moved, so a moving picture waits a
    // moment before it calls the view still. A still one gets no more frames.
    const turning = lights && Math.abs(clock - this.changedAt) < SETTLE;
    const keeping = wholeLines && !occluding && unchanged && !turning;
    const linePx = o.lineLength * boxPx;
    let vertices = 0;
    const drawLines = (moving: boolean) => {
      // While the view is turned no eye can follow a line: half of them, a
      // little stronger, with fewer points along each.
      const thinned = turning && !moving;
      const spacing = thinned ? 18 : 10;
      const n = pointsDrawn(
        o.steps,
        moving ? o.flowWindow : 1,
        linePx,
        spacing
      );
      gl.uniform1i(u.u_animate, moving ? 1 : 0);
      gl.uniform1i(u.u_points, n);
      // Over whole lines, a light on every third: more only fill the picture.
      const drawn = Math.ceil(
        lines / (moving && o.rest > 0 ? 3 : thinned ? 2 : 1)
      );
      gl.uniform1f(u.u_opacity, o.lineOpacity * (thinned ? 1.4 : 1));
      vertices += drawn * 2 * n;
      gl.drawArraysInstanced(gl.TRIANGLE_STRIP, 0, 2 * n, drawn);
    };
    let draw: () => void;
    if (streamlines) {
      gl.uniform1f(u.u_linePx, LINE_PX * this.pixelRatio);
      gl.uniform2f(u.u_viewportPx, this.canvas.width, this.canvas.height);
      gl.uniform1i(u.u_dark, ba > 0 ? 1 : 0);
      gl.uniform1i(u.u_width, this.traceWidth);
      gl.uniform1i(u.u_steps, o.steps);
      gl.uniform1f(u.u_clock, clock);
      gl.uniform1f(u.u_flowSpeed, o.flowSpeed);
      gl.uniform1f(u.u_window, o.flowWindow);
      gl.uniform1f(u.u_rest, o.animate ? clamp(o.rest, 0, 1) : 0);
      gl.activeTexture(gl.TEXTURE0);
      gl.bindTexture(gl.TEXTURE_2D_ARRAY, this.history ?? null);
      gl.uniform1i(u.u_history, 0);
      gl.activeTexture(gl.TEXTURE1);
      gl.bindTexture(gl.TEXTURE_2D, this.worth ?? null);
      gl.uniform1i(u.u_worth, 1);
      gl.uniform1f(u.u_focus, clamp(o.focus, 0, 1));
      if (keeping && this.keptKey !== same) {
        this.bindKept();
        gl.disable(gl.DEPTH_TEST);
        blend();
        drawLines(false);
        gl.bindFramebuffer(gl.FRAMEBUFFER, null);
        this.keptKey = same;
      }
      draw = () => {
        if (wholeLines && !keeping) drawLines(false);
        if (lights) drawLines(true);
      };
    } else {
      gl.uniform1i(u.u_cloud, 0);
      gl.uniform1f(u.u_opacity, o.cloudOpacity);
      gl.uniform2f(u.u_viewportPx, this.canvas.width, this.canvas.height);
      gl.uniform1f(u.u_pointPx, o.pointPx * this.pixelRatio);
      const kept = field.usesTime ? points : this.cloud!.packed();
      this.cloud!.bind(0, 0);
      draw = () => gl.drawArrays(gl.TRIANGLES, 0, 3 * kept);
      vertices = points;
    }
    // Not before the passes above: leaving a cleared canvas for another
    // target and coming back costs as much again.
    clear();
    blend();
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
      gl.bindVertexArray(this.vao);
    }
    if (keeping)
      this.putKept(boxRect(camera, box, this.kept!.width, this.kept!.height));
    gl.useProgram(program);
    // Thin, faint marks never write depth, so the near ones never hide the
    // far ones; the surfaces' copies still hide what they cover.
    gl.depthMask(false);
    if (occluding && o.occlusion === "fade") {
      gl.enable(gl.DEPTH_TEST);
      gl.depthFunc(gl.GREATER);
      gl.uniform1f(u.u_alpha, 0.25);
      draw();
      gl.uniform1f(u.u_alpha, 1);
    }
    if (occluding) {
      gl.enable(gl.DEPTH_TEST);
      gl.depthFunc(gl.LEQUAL);
    } else {
      gl.disable(gl.DEPTH_TEST);
    }
    draw();
    gl.depthMask(true);
    gl.bindVertexArray(null);
    this.last = {
      look: o.look,
      count: streamlines ? lines : points,
      vertices,
      speedScale,
      scaleSource,
      boxPx,
      cameraAzimuth: cut.facing,
      hidingSurfaces: occluding ? this.surfaceDepth.count : 0,
    };
  }

  /** Makes the kept picture the target, the canvas's size and empty. */
  private bindKept() {
    const { gl } = this;
    const { width, height } = this.canvas;
    if (this.kept?.width !== width || this.kept.height !== height) {
      if (this.kept !== undefined) gl.deleteTexture(this.kept.texture);
      const texture = gl.createTexture();
      gl.bindTexture(gl.TEXTURE_2D, texture);
      gl.texStorage2D(gl.TEXTURE_2D, 1, gl.RGBA8, width, height);
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.NEAREST);
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.NEAREST);
      this.kept = { texture, width, height };
      gl.bindTexture(gl.TEXTURE_2D, this.worth ?? null);
    }
    gl.bindFramebuffer(gl.FRAMEBUFFER, this.framebuffer);
    gl.framebufferTexture2D(
      gl.FRAMEBUFFER,
      gl.COLOR_ATTACHMENT0,
      gl.TEXTURE_2D,
      this.kept.texture,
      0
    );
    gl.viewport(0, 0, width, height);
    gl.clearColor(0, 0, 0, 0);
    gl.clear(gl.COLOR_BUFFER_BIT);
  }

  /** Puts the kept picture on the canvas, over the part the box is in. */
  private putKept(rect: ReturnType<typeof boxRect>) {
    const { gl } = this;
    gl.useProgram(this.keptProgram);
    gl.activeTexture(gl.TEXTURE2);
    gl.bindTexture(gl.TEXTURE_2D, this.kept!.texture);
    gl.uniform1i(this.keptUniforms.u_kept, 2);
    gl.disable(gl.DEPTH_TEST);
    if (rect !== undefined) {
      gl.enable(gl.SCISSOR_TEST);
      gl.scissor(...rect);
    }
    gl.drawArrays(gl.TRIANGLES, 0, 3);
    gl.disable(gl.SCISSOR_TEST);
    gl.activeTexture(gl.TEXTURE0);
  }

  /** Works the cloud's points out again, if anything they depend on changed. */
  private bakeCloud(
    box: Box3D,
    points: number,
    speedScale: number,
    uploadColours: (u: Uniforms) => void
  ) {
    const { gl, field, options: o } = this;
    if (field === undefined || this.cloud === undefined) return;
    const key = [
      box.min,
      box.max,
      points,
      speedScale,
      o.cloudContrast,
      o.cloudByDirection,
      o.colorMode,
      o.palette,
      o.fixedColor,
      o.saturation,
      o.contrast,
      ...this.parameters,
      field.usesTime ? this.time : 0,
    ].join("|");
    gl.bindVertexArray(this.vao);
    this.cloud.run(points, key, (u) => {
      uploadField3DParameters(gl, u, field, this.parameters, this.time);
      gl.uniform3fv(u.u_boxMin, box.min);
      gl.uniform3fv(u.u_boxMax, box.max);
      uploadColours(u);
      gl.uniform1f(u.u_densityContrast, o.cloudContrast);
      gl.uniform1i(u.u_byDirection, o.cloudByDirection ? 1 : 0);
    });
  }

  /** Traces every line again, if anything the trace depends on changed. */
  private trace(box: Box3D, lines: number, steps: number, lineLength: number) {
    const { gl, field } = this;
    if (this.traceProgram === undefined || field === undefined) return;
    const params = [...this.parameters].map(([k, v]) => `${k}=${v}`).join();
    const key = [
      this.fieldVersion,
      box.min.join(),
      box.max.join(),
      lines,
      steps,
      lineLength,
      params,
      // A field that moves with t is retraced ten times a second, not every
      // frame: ninety-odd passes per trace.
      field.usesTime ? Math.floor(this.time * 10) : 0,
    ].join("|");
    if (key === this.traceKey) return;
    this.traceKey = key;
    const width = Math.ceil(Math.sqrt(lines));
    const height = Math.ceil(lines / width);
    const sizeChanged =
      width !== this.traceWidth ||
      height !== this.traceHeight ||
      this.history === undefined;
    if (sizeChanged || this.historySteps !== steps) {
      for (const t of this.state) gl.deleteTexture(t);
      if (this.history !== undefined) gl.deleteTexture(this.history);
      if (this.worth !== undefined) gl.deleteTexture(this.worth);
      const make2D = (format: number = gl.RGBA32F) => {
        const t = gl.createTexture();
        gl.bindTexture(gl.TEXTURE_2D, t);
        gl.texStorage2D(gl.TEXTURE_2D, 1, format, width, height);
        gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.NEAREST);
        gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.NEAREST);
        return t;
      };
      this.state = [make2D(), make2D()];
      this.worth = make2D(gl.R16F);
      this.history = gl.createTexture();
      gl.bindTexture(gl.TEXTURE_2D_ARRAY, this.history);
      // Half floats, as for the 3D flow's trails: to about one part in two
      // thousand of the box, which no screen resolves, at half the memory —
      // what lets 200,000 lines fit on an integrated GPU.
      gl.texStorage3D(gl.TEXTURE_2D_ARRAY, 1, gl.RGBA16F, width, height, steps);
      gl.texParameteri(gl.TEXTURE_2D_ARRAY, gl.TEXTURE_MIN_FILTER, gl.NEAREST);
      gl.texParameteri(gl.TEXTURE_2D_ARRAY, gl.TEXTURE_MAG_FILTER, gl.NEAREST);
      this.traceWidth = width;
      this.traceHeight = height;
      this.historySteps = steps;
    }
    const u = this.traceUniforms;
    gl.useProgram(this.traceProgram);
    gl.bindVertexArray(this.vao);
    gl.disable(gl.BLEND);
    gl.disable(gl.DEPTH_TEST);
    gl.bindFramebuffer(gl.FRAMEBUFFER, this.framebuffer);
    gl.drawBuffers([gl.COLOR_ATTACHMENT0, gl.COLOR_ATTACHMENT1]);
    gl.viewport(0, 0, width, height);
    uploadField3DParameters(gl, u, field, this.parameters, this.time);
    gl.uniform3fv(u.u_boxMin, box.min);
    gl.uniform3fv(u.u_boxMax, box.max);
    gl.uniform1i(u.u_count, lines);
    // The whole line spans lineLength of the box's diagonal, in box
    // half-widths, where the diagonal is 2√3.
    gl.uniform1f(
      u.u_step,
      (lineLength * 2 * Math.sqrt(3)) / Math.max(steps - 1, 1)
    );
    gl.uniform1i(u.u_state, 0);
    gl.activeTexture(gl.TEXTURE0);
    let read = 0;
    for (let k = 0; k < steps; k++) {
      const write = 1 - read;
      gl.framebufferTexture2D(
        gl.FRAMEBUFFER,
        gl.COLOR_ATTACHMENT0,
        gl.TEXTURE_2D,
        this.state[write],
        0
      );
      gl.framebufferTextureLayer(
        gl.FRAMEBUFFER,
        gl.COLOR_ATTACHMENT1,
        this.history!,
        0,
        k
      );
      gl.bindTexture(gl.TEXTURE_2D, this.state[read]);
      gl.uniform1i(u.u_init, k === 0 ? 1 : 0);
      gl.drawArrays(gl.TRIANGLES, 0, 3);
      read = write;
    }
    const { TEXTURE_2D, FRAMEBUFFER } = gl;
    gl.framebufferTextureLayer(FRAMEBUFFER, gl.COLOR_ATTACHMENT1, null, 0, 0);
    gl.framebufferTexture2D(
      FRAMEBUFFER,
      gl.COLOR_ATTACHMENT0,
      TEXTURE_2D,
      this.worth!,
      0
    );
    gl.drawBuffers([gl.COLOR_ATTACHMENT0]);
    const w = this.worthUniforms;
    gl.useProgram(this.worthProgram);
    gl.bindTexture(gl.TEXTURE_2D_ARRAY, this.history!);
    gl.uniform1i(w.u_history, 0);
    gl.uniform1i(w.u_steps, steps);
    const half = box.max.map((high, i) => (high - box.min[i]) / 2);
    gl.uniform3f(w.u_half, half[0], half[1], half[2]);
    gl.drawArrays(gl.TRIANGLES, 0, 3);
    gl.bindFramebuffer(gl.FRAMEBUFFER, null);
    gl.drawBuffers([gl.BACK]);
    gl.enable(gl.BLEND);
  }

  destroy() {
    const { gl } = this;
    for (const t of this.state) gl.deleteTexture(t);
    if (this.history !== undefined) gl.deleteTexture(this.history);
    if (this.worth !== undefined) gl.deleteTexture(this.worth);
    gl.deleteProgram(this.worthProgram);
    if (this.kept !== undefined) gl.deleteTexture(this.kept.texture);
    gl.deleteProgram(this.keptProgram);
    this.cloud?.dispose();
    if (this.traceProgram !== undefined) gl.deleteProgram(this.traceProgram);
    gl.deleteProgram(this.cloudProgram);
    gl.deleteProgram(this.lineProgram);
    gl.deleteFramebuffer(this.framebuffer);
    this.surfaceDepth.dispose();
    this.scale.dispose();
    gl.deleteVertexArray(this.vao);
  }
}

function clamp(v: number, lo: number, hi: number) {
  return Math.min(hi, Math.max(lo, v));
}
