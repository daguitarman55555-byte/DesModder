/**
 * The glow cloud as smoke: the field baked into a small 3D texture, and light
 * marched through it along each pixel's line of sight.
 *
 * The cloud was dots, thrown at random and kept where the field is strong.
 * Dots are a sample of the density, so however many there are the picture is
 * grain, and every one costs an evaluation of the field in every frame. The
 * density itself is smooth almost everywhere, so 64 samples a side hold it;
 * the hardware's trilinear filter reads between them, and the field is
 * evaluated again only when something it depends on changes. Turning the view
 * evaluates nothing.
 *
 * Marched at half the resolution, as there is no detail in it to lose, unless
 * a surface or the cutaway puts a sharp edge through it.
 */
import { multiplyMat4 } from "./camera3d";
import { CLIP_GLSL, CUT_GLSL } from "./glsl3d";
import {
  field3dFunctions,
  uploadField3DParameters,
  type Field3D,
} from "./field3d";
import { PALETTE_GLSL } from "./palettes";
import { linkProgram3D, uniformsOf, type Uniforms } from "./program3d";

/** Samples of the field along each side of the box. */
export const CLOUD_GRID = 64;
/** Steps of the march across one side of the box: under two samples apart. */
const STEPS_PER_SIDE = 40;
/**
 * How much light a box-width of full density stops, at full opacity. Set so
 * the default opacity looks as solid as the dots it replaced.
 */
const EXTINCTION = 9;
/** How much the shells stand out of the cloud, 0 to 1. */
const SHELLS = 0.7;

const FULLSCREEN = `#version 300 es
const vec2 P[3] = vec2[3](vec2(-1.0, -1.0), vec2(3.0, -1.0), vec2(-1.0, 3.0));
out vec2 v_ndc;
void main() { v_ndc = P[gl_VertexID]; gl_Position = vec4(v_ndc, 0.0, 1.0); }
`;

/**
 * One layer of the box: the colour, and how strong the field is, as a
 * logarithm. The density follows from it, but levels off a few times past the
 * median, where a field with poles still has most of its shape.
 */
function bakeFragment(field: Field3D) {
  return `#version 300 es
precision highp float;
precision highp int;
uniform float u_layer;
uniform float u_speedScale;
uniform int u_colorMode;
uniform int u_byDirection;
uniform vec3 u_fixedColor;
out vec4 outColor;
${field3dFunctions(field)}
${CLIP_GLSL}
${PALETTE_GLSL}
void main() {
  // Samples on the faces of the box, so nothing is extrapolated there.
  vec3 t = vec3(gl_FragCoord.xy - 0.5, u_layer) / ${(CLOUD_GRID - 1).toFixed(1)};
  vec3 F = vtField(mix(u_boxMin, u_boxMax, t));
  float m = length(F);
  if (any(isnan(F))) { outColor = vec4(0.0); return; }
  float ramp = 1.0 - exp(-min(m / u_speedScale, 60.0));
  // By direction: the absolute direction as red, green and blue, the map 3D
  // flow and diffusion imaging use. Strength alone is a featureless blob for
  // many fields (a dipole's is); direction is what separates its lobes.
  vec3 rgb = u_byDirection == 1 ? abs(F) / clamp(m, 1.0e-12, 1.0e30)
    : u_colorMode == 1 ? vtAdjust(u_fixedColor)
    : vtPalette(ramp);
  outColor = vec4(rgb, log2(1.0 + min(m / u_speedScale, 1.0e6)));
}
`;
}

const MARCH_FRAGMENT = `#version 300 es
precision highp float;
precision highp int;
precision highp sampler3D;
precision highp sampler2D;
uniform sampler3D u_volume;
uniform sampler2D u_depth;
/** 0: nothing in the way. 1: surfaces hide what they cover. 2: they fade it. */
uniform int u_occlusion;
uniform mat4 u_clipToMath;
uniform mat4 u_mathToView;
uniform vec3 u_boxMin;
uniform vec3 u_boxMax;
/** A short way towards the light, in box widths. */
uniform vec3 u_light;
uniform float u_extinction;
uniform float u_densityContrast;
uniform float u_fog;
uniform vec2 u_depthRange;
in vec2 v_ndc;
out vec4 outColor;
const float SHELLS = ${SHELLS.toFixed(2)};
${CUT_GLSL}
vec3 vtAt(float z) {
  vec4 p = u_clipToMath * vec4(v_ndc, z, 1.0);
  return (p.xyz / p.w - u_boxMin) / (u_boxMax - u_boxMin);
}
vec4 vtCloud(vec3 q) {
  return texture(u_volume, (q * ${(CLOUD_GRID - 1).toFixed(1)} + 0.5) / ${CLOUD_GRID.toFixed(1)});
}
/** The exponent sharpens the cloud's edge without moving where it is. */
float vtDensity(float strength) {
  return pow(1.0 - exp(-strength), u_densityContrast);
}
void main() {
  vec3 from = vtAt(-1.0);
  vec3 ray = vtAt(1.0) - from;
  // Where the line of sight is inside the box, as fractions of the ray.
  vec3 a = (0.0 - from) / ray;
  vec3 b = (1.0 - from) / ray;
  vec3 lo = min(a, b);
  vec3 hi = max(a, b);
  float near = max(max(lo.x, lo.y), max(lo.z, 0.0));
  float far = min(min(hi.x, hi.y), min(hi.z, 1.0));
  float solid = 2.0;
  if (u_occlusion > 0) {
    float d = texelFetch(u_depth, ivec2(gl_FragCoord.xy), 0).r;
    if (d < 1.0) solid = dot(vtAt(2.0 * d - 1.0) - from, ray) / dot(ray, ray);
    if (u_occlusion == 1) far = min(far, solid);
  }
  if (!(far > near)) { outColor = vec4(0.0); return; }
  float reach = (far - near) * length(ray);
  int steps = clamp(int(ceil(reach * ${STEPS_PER_SIDE.toFixed(1)})), 1, 80);
  float ds = reach / float(steps);
  // Each pixel starts at its own part of a step, so what the steps miss is
  // a fine grain the eye averages rather than rings.
  float offset = fract(52.9829189 * fract(dot(gl_FragCoord.xy, vec2(0.06711056, 0.00583715))));
  vec3 light = vec3(0.0);
  float through = 1.0;
  for (int i = 0; i < steps; i++) {
    float t = mix(near, far, (float(i) + offset) / float(steps));
    vec3 q = from + ray * t;
    vec4 c = vtCloud(q);
    float strength = exp2(c.a) - 1.0;
    float here = vtDensity(strength);
    if (here < 1.0e-3) continue;
    float density = here;
    if (u_cut != 0 || u_fog > 0.0) {
      vec3 math = mix(u_boxMin, u_boxMax, q);
      vec3 view = (u_mathToView * vec4(math, 1.0)).xyz;
      if (vtCutAway(math, view)) continue;
      float depth = (-view.z - u_depthRange.x) / max(u_depthRange.y - u_depthRange.x, 1.0e-6);
      density *= mix(1.0, 0.25, clamp(depth, 0.0, 1.0) * u_fog);
    }
    if (t > solid) density *= 0.25;
    // Faint shells, one each time the field doubles: what is inside a smooth
    // cloud cannot be seen, and the shells inside one another can. They
    // close up towards a pole, so they stop before they are too thin to
    // draw, and the pole itself is a denser core.
    float doublings = log2(max(strength, 1.0e-3));
    float shell = 0.5 + 0.5 * cos(6.2831853 * doublings);
    density *= mix(1.0, 0.35 + 1.5 * shell * shell, SHELLS * (1.0 - smoothstep(4.5, 6.5, doublings)));
    density *= 1.0 + 0.6 * max(doublings - 2.0, 0.0);
    // The colours end a few times past the median; from there it glows, so a
    // pole is seen inside the cloud round it.
    vec3 rgb = mix(c.rgb, vec3(1.0, 0.98, 0.9), 0.85 * smoothstep(2.5, 5.0, doublings));
    // The side of the cloud facing the light is where there is less of it
    // that way: brighter there and darker behind, which is what gives smoke
    // a shape.
    float shade = clamp(1.0 + 0.8 * (here - vtDensity(exp2(vtCloud(q + u_light).a) - 1.0)), 0.78, 1.15);
    float stopped = 1.0 - exp(-u_extinction * density * ds);
    light += through * stopped * shade * rgb;
    through *= 1.0 - stopped;
    if (through < 0.01) break;
  }
  outColor = vec4(min(light, vec3(1.0 - through)), 1.0 - through);
}
`;

const SHOW_FRAGMENT = `#version 300 es
precision highp float;
uniform sampler2D u_picture;
in vec2 v_ndc;
out vec4 outColor;
void main() {
  // Four taps between pixels: a soft 3x3 filter over the march's grain.
  vec2 uv = 0.5 * v_ndc + 0.5;
  vec2 h = 0.5 / vec2(textureSize(u_picture, 0));
  vec4 c = 0.25 * (texture(u_picture, uv + h) + texture(u_picture, uv - h)
    + texture(u_picture, uv + vec2(h.x, -h.y)) + texture(u_picture, uv + vec2(-h.x, h.y)));
  // A smooth cloud in eight bits shows its steps as rings; half a step of
  // noise hides them.
  float noise = fract(52.9829189 * fract(dot(gl_FragCoord.xy, vec2(0.06711056, 0.00583715)))) - 0.5;
  outColor = c.a > 0.0 ? clamp(c + noise / 255.0, 0.0, 1.0) : vec4(0.0);
}
`;

export interface CloudFrame {
  field: Field3D;
  /** Changes with the field, the box, the colours: anything baked in. */
  bakeKey: string;
  /** Uploads what the field reads and how it is coloured, for the bake. */
  uploadLook: (u: Uniforms) => void;
  box: { min: readonly number[]; max: readonly number[] };
  mathToView: readonly number[];
  projection: readonly number[];
  opacity: number;
  contrast: number;
  fog: boolean;
  depthRange: readonly [number, number];
  /** Whether an edge runs through it that half resolution would blur. */
  sharp: boolean;
  occlusion: 0 | 1 | 2;
  /** Draws the surfaces' depth into the framebuffer that is bound. */
  drawSurfaces: () => void;
  uploadCut: (u: Uniforms) => void;
  parameters: ReadonlyMap<string, number>;
  time: number;
}

export class CloudVolume {
  private bake?: { field: Field3D; program: WebGLProgram; uniforms: Uniforms };
  private readonly march: { program: WebGLProgram; uniforms: Uniforms };
  private readonly show: { program: WebGLProgram; uniforms: Uniforms };
  private readonly volume: WebGLTexture;
  private readonly framebuffer: WebGLFramebuffer;
  private readonly bakeFramebuffer: WebGLFramebuffer;
  private picture?: WebGLTexture;
  private depth?: WebGLTexture;
  private size = "";
  private bakeKey = "";

  constructor(private readonly gl: WebGL2RenderingContext) {
    const build = (fragment: string) => {
      const program = linkProgram3D(gl, FULLSCREEN, fragment);
      return { program, uniforms: uniformsOf(gl, program) };
    };
    this.march = build(MARCH_FRAGMENT);
    this.show = build(SHOW_FRAGMENT);
    this.framebuffer = gl.createFramebuffer();
    this.bakeFramebuffer = gl.createFramebuffer();
    this.volume = gl.createTexture();
    gl.bindTexture(gl.TEXTURE_3D, this.volume);
    const n = CLOUD_GRID;
    gl.texStorage3D(gl.TEXTURE_3D, 1, gl.RGBA16F, n, n, n);
    for (const wrap of [
      gl.TEXTURE_WRAP_S,
      gl.TEXTURE_WRAP_T,
      gl.TEXTURE_WRAP_R,
    ])
      gl.texParameteri(gl.TEXTURE_3D, wrap, gl.CLAMP_TO_EDGE);
    gl.texParameteri(gl.TEXTURE_3D, gl.TEXTURE_MIN_FILTER, gl.LINEAR);
    gl.texParameteri(gl.TEXTURE_3D, gl.TEXTURE_MAG_FILTER, gl.LINEAR);
  }

  /**
   * Draws the cloud over what is on the canvas, with the caller's blending.
   * The caller has a vertex array bound.
   */
  draw(width: number, height: number, frame: CloudFrame) {
    const { gl } = this;
    gl.disable(gl.BLEND);
    gl.disable(gl.DEPTH_TEST);
    this.fill(frame);

    const w = frame.sharp ? width : Math.ceil(width / 2);
    const h = frame.sharp ? height : Math.ceil(height / 2);
    this.resize(w, h);
    gl.bindFramebuffer(gl.FRAMEBUFFER, this.framebuffer);
    gl.viewport(0, 0, w, h);
    if (frame.occlusion > 0) {
      gl.framebufferTexture2D(
        gl.FRAMEBUFFER,
        gl.DEPTH_ATTACHMENT,
        gl.TEXTURE_2D,
        this.depth!,
        0
      );
      gl.clearDepth(1);
      gl.depthMask(true);
      gl.clear(gl.DEPTH_BUFFER_BIT);
      frame.drawSurfaces();
      gl.disable(gl.DEPTH_TEST);
    }
    // Read by the march, so no longer attached to what it draws into.
    gl.framebufferTexture2D(
      gl.FRAMEBUFFER,
      gl.DEPTH_ATTACHMENT,
      gl.TEXTURE_2D,
      null,
      0
    );
    const { program, uniforms: u } = this.march;
    gl.useProgram(program);
    gl.activeTexture(gl.TEXTURE0);
    gl.bindTexture(gl.TEXTURE_3D, this.volume);
    gl.uniform1i(u.u_volume, 0);
    gl.activeTexture(gl.TEXTURE1);
    gl.bindTexture(gl.TEXTURE_2D, this.depth!);
    gl.uniform1i(u.u_depth, 1);
    gl.uniform1i(u.u_occlusion, frame.occlusion);
    gl.uniformMatrix4fv(
      u.u_clipToMath,
      false,
      invertMat4(multiplyMat4(frame.projection, frame.mathToView))
    );
    gl.uniformMatrix4fv(u.u_mathToView, false, frame.mathToView);
    gl.uniform3fv(u.u_boxMin, frame.box.min);
    gl.uniform3fv(u.u_boxMax, frame.box.max);
    gl.uniform3fv(u.u_light, towardsLight(frame.mathToView, frame.box));
    gl.uniform1f(u.u_extinction, EXTINCTION * frame.opacity);
    gl.uniform1f(u.u_densityContrast, frame.contrast);
    gl.uniform1f(u.u_fog, frame.fog ? 1 : 0);
    gl.uniform2fv(u.u_depthRange, frame.depthRange);
    frame.uploadCut(u);
    gl.drawArrays(gl.TRIANGLES, 0, 3);

    gl.bindFramebuffer(gl.FRAMEBUFFER, null);
    gl.viewport(0, 0, width, height);
    gl.enable(gl.BLEND);
    gl.useProgram(this.show.program);
    gl.bindTexture(gl.TEXTURE_2D, this.picture!);
    gl.uniform1i(this.show.uniforms.u_picture, 1);
    gl.drawArrays(gl.TRIANGLES, 0, 3);
    gl.activeTexture(gl.TEXTURE0);
  }

  /** Evaluates the field through the box, if anything baked in has changed. */
  private fill(frame: CloudFrame) {
    const { gl } = this;
    const { field } = frame;
    if (this.bake === undefined || this.bake.field !== field) {
      const program = linkProgram3D(gl, FULLSCREEN, bakeFragment(field));
      if (this.bake !== undefined) gl.deleteProgram(this.bake.program);
      this.bake = { field, program, uniforms: uniformsOf(gl, program) };
      this.bakeKey = "";
    }
    const key = JSON.stringify([
      frame.bakeKey,
      frame.box.min,
      frame.box.max,
      [...frame.parameters],
      field.usesTime ? frame.time : 0,
    ]);
    if (key === this.bakeKey) return;
    this.bakeKey = key;
    const { program, uniforms: u } = this.bake;
    gl.useProgram(program);
    uploadField3DParameters(gl, u, field, frame.parameters, frame.time);
    frame.uploadLook(u);
    gl.uniform3fv(u.u_boxMin, frame.box.min);
    gl.uniform3fv(u.u_boxMax, frame.box.max);
    gl.bindFramebuffer(gl.FRAMEBUFFER, this.bakeFramebuffer);
    gl.viewport(0, 0, CLOUD_GRID, CLOUD_GRID);
    for (let layer = 0; layer < CLOUD_GRID; layer++) {
      gl.framebufferTextureLayer(
        gl.FRAMEBUFFER,
        gl.COLOR_ATTACHMENT0,
        this.volume,
        0,
        layer
      );
      gl.uniform1f(u.u_layer, layer);
      gl.drawArrays(gl.TRIANGLES, 0, 3);
    }
  }

  private resize(width: number, height: number) {
    const size = `${width}x${height}`;
    if (size === this.size) return;
    this.size = size;
    const { gl } = this;
    if (this.picture !== undefined) gl.deleteTexture(this.picture);
    if (this.depth !== undefined) gl.deleteTexture(this.depth);
    const make = (format: number, filter: number) => {
      const t = gl.createTexture();
      gl.bindTexture(gl.TEXTURE_2D, t);
      gl.texStorage2D(gl.TEXTURE_2D, 1, format, width, height);
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, filter);
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, filter);
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE);
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
      return t;
    };
    this.picture = make(gl.RGBA16F, gl.LINEAR);
    this.depth = make(gl.DEPTH_COMPONENT24, gl.NEAREST);
    gl.bindFramebuffer(gl.FRAMEBUFFER, this.framebuffer);
    gl.framebufferTexture2D(
      gl.FRAMEBUFFER,
      gl.COLOR_ATTACHMENT0,
      gl.TEXTURE_2D,
      this.picture,
      0
    );
  }

  dispose() {
    const { gl } = this;
    if (this.bake !== undefined) gl.deleteProgram(this.bake.program);
    gl.deleteProgram(this.march.program);
    gl.deleteProgram(this.show.program);
    gl.deleteTexture(this.volume);
    if (this.picture !== undefined) gl.deleteTexture(this.picture);
    if (this.depth !== undefined) gl.deleteTexture(this.depth);
    gl.deleteFramebuffer(this.framebuffer);
    gl.deleteFramebuffer(this.bakeFramebuffer);
  }
}

/** A tenth of a box width up, to the left and towards the camera. */
function towardsLight(
  mathToView: readonly number[],
  box: { min: readonly number[]; max: readonly number[] }
) {
  const m = invertMat4(mathToView);
  const [x, y, z] = [-0.45, 0.75, 0.5];
  const q = [0, 1, 2].map(
    (i) => (m[i] * x + m[4 + i] * y + m[8 + i] * z) / (box.max[i] - box.min[i])
  );
  const length = Math.hypot(...q) || 1;
  return q.map((v) => (0.1 * v) / length);
}

/**
 * The inverse of a 4x4 matrix, by Gauss-Jordan elimination with pivoting;
 * the identity if it has none.
 */
export function invertMat4(m: readonly number[]): number[] {
  // Rows, each followed by the same row of the identity.
  const rows = [0, 1, 2, 3].map((r) => [
    ...[0, 1, 2, 3].map((c) => m[c * 4 + r]),
    ...[0, 1, 2, 3].map((c) => (c === r ? 1 : 0)),
  ]);
  for (let c = 0; c < 4; c++) {
    let pivot = c;
    for (let r = c + 1; r < 4; r++)
      if (Math.abs(rows[r][c]) > Math.abs(rows[pivot][c])) pivot = r;
    if (rows[pivot][c] === 0 || !Number.isFinite(rows[pivot][c]))
      return [1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1];
    [rows[c], rows[pivot]] = [rows[pivot], rows[c]];
    const by = rows[c][c];
    rows[c] = rows[c].map((v) => v / by);
    for (let r = 0; r < 4; r++) {
      if (r === c) continue;
      const times = rows[r][c];
      rows[r] = rows[r].map((v, i) => v - times * rows[c][i]);
    }
  }
  return Array.from({ length: 16 }, (_, i) => rows[i % 4][4 + (i >> 2)]);
}
