/**
 * Arrows that stream along the field, for the 2D and the 3D arrows alike.
 *
 * They start as the still picture: one on every sample point. Then each sets
 * off the way it points and follows the field for five to ten seconds. The
 * points they leave behind fill again: an arrow whose time is up goes back to
 * a sample point that has no arrow near it, stands there a moment as an
 * ordinary arrow, and follows the stream in its turn.
 *
 * Left at that, arrows would still pile up where the field runs together. So
 * a frame counts the arrows round each sample point, and where there are too
 * many the odd one ends early, which gives an empty place somewhere else its
 * new arrow.
 *
 * All of it is on the GPU: two float textures of arrows, one step a frame in
 * a fragment shader, and a third texture holding the count at each point.
 */
import { FlowRendererError } from "./FlowRenderer";
import { linkProgram3D, uniformsOf, type Uniforms } from "./program3d";

/** Spacings of the arrows a second, at normal speed where the field is strongest. */
const SPACINGS_PER_SECOND = 1.5;
/** How long an arrow streams for, in seconds. */
const SHORTEST_LIFE = 5;
const LONGEST_LIFE = 10;
/** How long one takes to appear or go, in seconds. */
const FADE_SECONDS = 0.5;
/**
 * Arrows to every sample point. The spare ones are what fills a point as soon
 * as it is left, rather than when some other arrow's time is up.
 */
const ARROWS_PER_POINT = 1.15;

/** Well clear of the units a sampled field binds its texture to. */
const UNIT = 8;

const FULLSCREEN = `#version 300 es
const vec2 P[3] = vec2[3](vec2(-1.0, -1.0), vec2(3.0, -1.0), vec2(-1.0, 3.0));
void main() { gl_Position = vec4(P[gl_VertexID], 0.0, 1.0); }
`;

const RANDOM = `
uint vtMix(uint v) {
  v = v * 747796405u + 2891336453u;
  v = ((v >> ((v >> 28u) + 4u)) ^ v) * 277803737u;
  return (v >> 22u) ^ v;
}
float vtRandom(uint a, uint b) { return float(vtMix(a ^ vtMix(b))) / 4294967295.0; }
`;

/**
 * Reads arrow `gl_InstanceID` in the renderer's vertex shader: puts it in
 * `p` and returns how much of it shows, 0 for one that is not there.
 */
export function streamReadGLSL(dimension: 2 | 3) {
  return `
uniform highp sampler2D u_streamPlace;
uniform highp sampler2D u_streamLife;
float vtStreamed(int id, out vec${dimension} p) {
  int w = textureSize(u_streamPlace, 0).x;
  ivec2 q = ivec2(id % w, id / w);
  vec4 place = texelFetch(u_streamPlace, q, 0);
  vec4 life = texelFetch(u_streamLife, q, 0);
  p = place.${dimension === 2 ? "xy" : "xyz"};
  // One that was there from the start does not appear: it is the still arrow.
  float arriving = life.z > 0.5 ? 1.0 : smoothstep(0.0, ${FADE_SECONDS}, life.x);
  return life.x >= life.y ? 0.0 : arriving * smoothstep(0.0, ${FADE_SECONDS}, life.y - life.x);
}
`;
}

/** What a renderer says about where its arrows live. */
export interface StreamPlaces {
  dimension: 2 | 3;
  /**
   * GLSL with the uniforms and functions it needs, the field's `vtField`
   * among them, defining over `vec`s of the dimension:
   *
   *     bool vtPoint(int id, out vec p)     sample point `id`, if it is real
   *     int vtPointNear(vec p, int home)    the point p is nearest, or -1
   *     bool vtGone(vec p)                  whether p is out of the picture
   *     vec vtUnit()                        the units lengths are measured in
   *     vec vtAllowed(vec F)                F, or what of it may be followed
   */
  glsl: string;
}

const update = ({ dimension, glsl }: StreamPlaces) => {
  const vec = `vec${dimension}`;
  const xyz = dimension === 2 ? "xy" : "xyz";
  return `#version 300 es
precision highp float;
precision highp int;
uniform highp sampler2D u_streamPlace;
uniform highp sampler2D u_streamLife;
uniform highp sampler2D u_streamCount;
uniform int u_points;
uniform int u_init;
uniform int u_frame;
uniform float u_dt;
uniform float u_travel;
uniform float u_streamScale;
layout(location = 0) out vec4 o_place;
layout(location = 1) out vec4 o_life;
${glsl}
${RANDOM}
/**
 * The way to go at p: the field's direction, faster where it is stronger but
 * never under a third of the full speed. A field with a pole is thousands of
 * times faster there, and in proportion everything else would stand still.
 * It does stop where the field does.
 */
${vec} vtGo(${vec} p) {
  ${vec} F = vtAllowed(vtField(p));
  float m = length(F);
  ${vec} w = F / vtUnit();
  float l = length(w);
  if (!(l > 1.0e-12) || !(m < 1.0e30)) return ${vec}(0.0);
  float s = m / u_streamScale;
  return w / l * vtUnit() * (0.35 + 0.65 * (1.0 - exp(-s))) * min(50.0 * s, 1.0);
}
void main() {
  ivec2 q = ivec2(gl_FragCoord.xy);
  int id = q.y * textureSize(u_streamPlace, 0).x + q.x;
  float chance = vtRandom(uint(id), uint(u_frame));
  float span = mix(${SHORTEST_LIFE.toFixed(1)}, ${LONGEST_LIFE.toFixed(1)}, vtRandom(uint(id) ^ 0x9e3779b9u, uint(u_frame)));
  ${vec} p = ${vec}(0.0);
  if (u_init == 1) {
    bool real = id < u_points && vtPoint(id, p);
    o_place = vec4(p, ${dimension === 2 ? "0.0, " : ""}float(id));
    o_life = vec4(0.0, real ? span : -1.0, 1.0, 0.0);
    return;
  }
  vec4 place = texelFetch(u_streamPlace, q, 0);
  vec4 life = texelFetch(u_streamLife, q, 0);
  if (life.x >= life.y) {
    // Not there: look at one sample point a frame, a different one for every
    // arrow so no two take the same, and appear if it is empty.
    int at = (id + int(vtMix(uint(u_frame)) % uint(u_points))) % u_points;
    int w = textureSize(u_streamCount, 0).x;
    bool empty = texelFetch(u_streamCount, ivec2(at % w, at / w), 0).r < 0.5;
    if (id < 2 * u_points && empty && vtPoint(at, p)) {
      o_place = vec4(p, ${dimension === 2 ? "0.0, " : ""}float(at));
      o_life = vec4(0.0, span, 0.0, 0.0);
    } else {
      o_place = place;
      o_life = life;
    }
    return;
  }
  p = place.${xyz};
  life.x += u_dt;
  // Still for a moment, then off, gathering speed.
  float h = u_travel * smoothstep(0.3, 1.3, life.x);
  ${vec} k = vtGo(p);
  ${vec} next = p + h * vtGo(p + 0.5 * h * k);
  // Where the way ahead turns right back, the arrow has reached a sink or a
  // pole and would only shake there. Where there is no way to go it stands,
  // like any arrow of a still picture.
  ${vec} then_ = vtGo(next);
  bool ended = dot(k / vtUnit(), then_ / vtUnit()) < 0.0;
  if (!ended) p = next;
  int near = vtPointNear(p, int(place.w));
  float crowd = 0.0;
  if (near >= 0) {
    int w = textureSize(u_streamCount, 0).x;
    crowd = texelFetch(u_streamCount, ivec2(near % w, near / w), 0).r;
  }
  // Before its five seconds are up only a real heap ends one early; after
  // them, the ones in company go first.
  float room = life.x < ${SHORTEST_LIFE.toFixed(1)} ? 4.0 : 2.0;
  if (ended || vtGone(p) || (life.x > 1.0 && chance < 1.2 * u_dt * (crowd - room)))
    life.y = min(life.y, life.x + ${FADE_SECONDS});
  o_place = vec4(p, ${dimension === 2 ? "0.0, " : ""}place.w);
  o_life = life;
}
`;
};

const countVertex = ({ dimension, glsl }: StreamPlaces) => `#version 300 es
precision highp float;
precision highp int;
uniform highp sampler2D u_streamPlace;
uniform highp sampler2D u_streamLife;
uniform ivec2 u_countSize;
${glsl}
void main() {
  int w = textureSize(u_streamPlace, 0).x;
  ivec2 q = ivec2(gl_VertexID % w, gl_VertexID / w);
  vec4 place = texelFetch(u_streamPlace, q, 0);
  vec4 life = texelFetch(u_streamLife, q, 0);
  gl_PointSize = 1.0;
  gl_Position = vec4(2.0, 2.0, 2.0, 1.0);
  // One on its way out has already left its place to the next.
  if (life.y - life.x <= ${FADE_SECONDS}) return;
  int at = vtPointNear(place.${dimension === 2 ? "xy" : "xyz"}, int(place.w));
  if (at < 0) return;
  vec2 cell = vec2(at % u_countSize.x, at / u_countSize.x) + 0.5;
  gl_Position = vec4(2.0 * cell / vec2(u_countSize) - 1.0, 0.0, 1.0);
}
`;

const COUNT_FRAGMENT = `#version 300 es
precision highp float;
out vec4 outColor;
void main() { outColor = vec4(1.0); }
`;

export class ArrowStream {
  private readonly update: { program: WebGLProgram; uniforms: Uniforms };
  private readonly tally: { program: WebGLProgram; uniforms: Uniforms };
  private readonly framebuffer: WebGLFramebuffer;
  private states: { place: WebGLTexture; life: WebGLTexture }[] = [];
  private count?: WebGLTexture;
  private countSize: [number, number] = [1, 1];
  private stateSize: [number, number] = [1, 1];
  private points = 0;
  private read = 0;
  private frame = 0;
  private last?: number;
  /** Arrows there is room for; not all are there at any moment. */
  arrows = 0;

  constructor(
    private readonly gl: WebGL2RenderingContext,
    places: StreamPlaces
  ) {
    if (gl.getExtension("EXT_color_buffer_float") === null)
      throw new FlowRendererError(
        "Moving arrows need float render targets, which this browser does not offer. Still arrows work."
      );
    const build = (vertex: string, fragment: string) => {
      const program = linkProgram3D(gl, vertex, fragment);
      return { program, uniforms: uniformsOf(gl, program) };
    };
    this.update = build(FULLSCREEN, update(places));
    this.tally = build(countVertex(places), COUNT_FRAGMENT);
    this.framebuffer = gl.createFramebuffer();
  }

  /**
   * One frame's step. The caller has a vertex array bound, and sets its own
   * viewport, blending and textures afterwards.
   *
   * `spacing` is between sample points, in the places' units; `seconds` any
   * clock that only runs forwards; `upload` gives a program what the places'
   * GLSL reads.
   */
  step(now: {
    points: number;
    spacing: number;
    speed: number;
    scale: number;
    seconds: number;
    upload: (u: Uniforms) => void;
  }) {
    const { gl } = this;
    const starting = now.points !== this.points;
    if (starting) this.resize(now.points);
    // Capped: back from a hidden tab, they go on from where they were.
    const dt = Math.min(
      0.05,
      Math.max(0, now.seconds - (this.last ?? now.seconds))
    );
    this.last = now.seconds;
    this.frame = (this.frame + 1) % 0x40000000;
    gl.disable(gl.DEPTH_TEST);
    gl.disable(gl.BLEND);
    gl.bindFramebuffer(gl.FRAMEBUFFER, this.framebuffer);

    if (!starting) this.tallyPlaces(now.upload);

    const { program, uniforms: u } = this.update;
    const write = 1 - this.read;
    gl.framebufferTexture2D(
      gl.FRAMEBUFFER,
      gl.COLOR_ATTACHMENT0,
      gl.TEXTURE_2D,
      this.states[write].place,
      0
    );
    gl.framebufferTexture2D(
      gl.FRAMEBUFFER,
      gl.COLOR_ATTACHMENT1,
      gl.TEXTURE_2D,
      this.states[write].life,
      0
    );
    gl.drawBuffers([gl.COLOR_ATTACHMENT0, gl.COLOR_ATTACHMENT1]);
    gl.viewport(0, 0, ...this.stateSize);
    gl.useProgram(program);
    now.upload(u);
    this.bind(u);
    gl.activeTexture(gl.TEXTURE0 + UNIT + 2);
    gl.bindTexture(gl.TEXTURE_2D, starting ? null : this.count!);
    gl.uniform1i(u.u_streamCount, UNIT + 2);
    gl.uniform1i(u.u_points, now.points);
    gl.uniform1i(u.u_init, starting ? 1 : 0);
    gl.uniform1i(u.u_frame, this.frame);
    gl.uniform1f(u.u_dt, dt);
    gl.uniform1f(
      u.u_travel,
      dt * now.speed * SPACINGS_PER_SECOND * now.spacing
    );
    gl.uniform1f(u.u_streamScale, now.scale);
    gl.drawArrays(gl.TRIANGLES, 0, 3);
    this.read = write;
    gl.framebufferTexture2D(
      gl.FRAMEBUFFER,
      gl.COLOR_ATTACHMENT1,
      gl.TEXTURE_2D,
      null,
      0
    );
    gl.drawBuffers([gl.COLOR_ATTACHMENT0]);
    gl.bindFramebuffer(gl.FRAMEBUFFER, null);
    gl.activeTexture(gl.TEXTURE0);
  }

  /** Binds the arrows as they are now, for `streamReadGLSL`. */
  bind(u: Uniforms) {
    const { gl } = this;
    const { place, life } = this.states[this.read];
    gl.activeTexture(gl.TEXTURE0 + UNIT);
    gl.bindTexture(gl.TEXTURE_2D, place);
    gl.uniform1i(u.u_streamPlace, UNIT);
    gl.activeTexture(gl.TEXTURE0 + UNIT + 1);
    gl.bindTexture(gl.TEXTURE_2D, life);
    gl.uniform1i(u.u_streamLife, UNIT + 1);
    gl.activeTexture(gl.TEXTURE0);
  }

  /** Starts again from the still picture. */
  restart() {
    this.points = 0;
  }

  /** How many arrows are round each sample point, each arrow adding one. */
  private tallyPlaces(upload: (u: Uniforms) => void) {
    const { gl } = this;
    const { program, uniforms: u } = this.tally;
    gl.framebufferTexture2D(
      gl.FRAMEBUFFER,
      gl.COLOR_ATTACHMENT0,
      gl.TEXTURE_2D,
      this.count!,
      0
    );
    gl.viewport(0, 0, ...this.countSize);
    gl.clearColor(0, 0, 0, 0);
    gl.clear(gl.COLOR_BUFFER_BIT);
    gl.useProgram(program);
    upload(u);
    this.bind(u);
    gl.uniform2i(u.u_countSize, ...this.countSize);
    gl.enable(gl.BLEND);
    gl.blendFunc(gl.ONE, gl.ONE);
    gl.drawArrays(gl.POINTS, 0, this.arrows);
    gl.disable(gl.BLEND);
  }

  private resize(points: number) {
    const { gl } = this;
    this.deleteTextures();
    const square = (n: number): [number, number] => {
      const w = Math.max(1, Math.ceil(Math.sqrt(n)));
      return [w, Math.max(1, Math.ceil(n / w))];
    };
    const make = (format: number, [w, h]: [number, number]) => {
      const t = gl.createTexture();
      gl.activeTexture(gl.TEXTURE0 + UNIT);
      gl.bindTexture(gl.TEXTURE_2D, t);
      gl.texStorage2D(gl.TEXTURE_2D, 1, format, w, h);
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.NEAREST);
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.NEAREST);
      return t;
    };
    this.points = points;
    this.stateSize = square(Math.ceil(points * ARROWS_PER_POINT));
    this.arrows = this.stateSize[0] * this.stateSize[1];
    this.countSize = square(points);
    this.states = [0, 1].map(() => ({
      place: make(gl.RGBA32F, this.stateSize),
      life: make(gl.RGBA32F, this.stateSize),
    }));
    this.count = make(gl.R16F, this.countSize);
    this.read = 0;
  }

  private deleteTextures() {
    const { gl } = this;
    for (const { place, life } of this.states) {
      gl.deleteTexture(place);
      gl.deleteTexture(life);
    }
    this.states = [];
    if (this.count !== undefined) gl.deleteTexture(this.count);
    this.count = undefined;
  }

  dispose() {
    this.deleteTextures();
    this.gl.deleteProgram(this.update.program);
    this.gl.deleteProgram(this.tally.program);
    this.gl.deleteFramebuffer(this.framebuffer);
  }
}
