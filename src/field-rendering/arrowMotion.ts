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
 * All of it is on the GPU: two float textures of arrows, stepped by a fragment
 * shader, and a texture holding the count at each point. Having
 * the GPU leave off drawing for a side job costs as much as drawing all the
 * arrows, however small the job. So a step covers a tenth of a second and is
 * worked out ahead of time, the arrows glide between the last step and the
 * next, and the jobs a step takes are done in different frames.
 */
import { Bake, ITEM_GLSL } from "./Bake";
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

/** The time one step covers, in seconds. */
const STEP_SECONDS = 0.1;

/** Well clear of the units a sampled field binds its texture to. */
const UNIT = 8;

const RANDOM = `
uint vtMix(uint v) {
  v = v * 747796405u + 2891336453u;
  v = ((v >> ((v >> 28u) + 4u)) ^ v) * 277803737u;
  return (v >> 22u) ^ v;
}
float vtRandom(uint a, uint b) { return float(vtMix(a ^ vtMix(b))) / 4294967295.0; }
`;

/**
 * Reads arrow `id` in the renderer's shader, from the textures `bind` leaves
 * bound: puts in `p` where it is, `between` 0 at the last step and 1 at the
 * next, and returns how much of it shows, 0 for one that is not there.
 */
export function streamReadGLSL(dimension: 2 | 3) {
  const at = dimension === 2 ? "xy" : "xyz";
  return `
uniform highp sampler2D u_streamPlace;
uniform highp sampler2D u_streamLife;
uniform highp sampler2D u_streamNextPlace;
uniform highp sampler2D u_streamNextLife;
float vtStreamed(int id, float between, out vec${dimension} p) {
  int w = textureSize(u_streamPlace, 0).x;
  ivec2 q = ivec2(id % w, id / w);
  vec4 life = texelFetch(u_streamLife, q, 0);
  p = texelFetch(u_streamPlace, q, 0).${at};
  if (life.x >= life.y) return 0.0;
  vec4 next = texelFetch(u_streamNextLife, q, 0);
  float span = life.y;
  // The next step may have given its slot to a new arrow somewhere else.
  if (next.x >= life.x) {
    p = mix(p, texelFetch(u_streamNextPlace, q, 0).${at}, between);
    span = next.y;
  }
  float age = life.x + between * ${STEP_SECONDS};
  // One that was there from the start does not appear: it is the still arrow.
  float arriving = life.z > 0.5 ? 1.0 : smoothstep(0.0, ${FADE_SECONDS}, age);
  return arriving * smoothstep(0.0, ${FADE_SECONDS}, span - age);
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
uniform float u_travel;
uniform float u_streamScale;
layout(location = 0) out vec4 o_place;
layout(location = 1) out vec4 o_life;
${ITEM_GLSL}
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
  int id = vtItem();
  float chance = vtRandom(uint(id), uint(u_frame));
  float span = mix(${SHORTEST_LIFE.toFixed(1)}, ${LONGEST_LIFE.toFixed(1)}, vtRandom(uint(id) ^ 0x9e3779b9u, uint(u_frame)));
  ${vec} p = ${vec}(0.0);
  if (u_init == 1) {
    bool real = id < u_points && vtPoint(id, p);
    o_place = vec4(p, ${dimension === 2 ? "0.0, " : ""}float(id));
    o_life = vec4(0.0, real ? span : -1.0, 1.0, 0.0);
    return;
  }
  vec4 place = texelFetch(u_streamPlace, ivec2(gl_FragCoord.xy), 0);
  vec4 life = texelFetch(u_streamLife, ivec2(gl_FragCoord.xy), 0);
  if (life.x >= life.y) {
    // Not there: look at a few sample points, different ones for every arrow
    // so no two take the same, and appear at the first that is empty.
    o_place = place;
    o_life = life;
    int w = textureSize(u_streamCount, 0).x;
    for (int k = 0; k < 3; k++) {
      int at = (id + int(vtMix(uint(u_frame + k * 7919)) % uint(u_points))) % u_points;
      if (texelFetch(u_streamCount, ivec2(at % w, at / w), 0).r < 0.5 && vtPoint(at, p)) {
        o_place = vec4(p, ${dimension === 2 ? "0.0, " : ""}float(at));
        o_life = vec4(0.0, span, 0.0, 0.0);
        return;
      }
    }
    return;
  }
  p = place.${xyz};
  life.x += ${STEP_SECONDS};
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
  if (ended || vtGone(p) || (life.x > 1.0 && chance < 1.2 * ${STEP_SECONDS} * (crowd - room)))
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

/** What the caller knows of a frame. */
interface StreamFrame {
  points: number;
  /** Between sample points, in the places' units. */
  spacing: number;
  speed: number;
  scale: number;
  /** Any clock that only runs forwards. */
  seconds: number;
  /** Gives a program what the places' GLSL reads. */
  upload: (u: Uniforms) => void;
  /**
   * For what the caller works out for each step: called in a frame of its own
   * with the step after the last, to `bind` and work out before its turn.
   */
  ahead?: (at: number) => void;
}

/** The last step, the next, and room for the one after it. */
const SHEETS = 3;

export class ArrowStream {
  private readonly states: Bake;
  private readonly tally: WebGLProgram;
  private readonly tallyUniforms: Uniforms;
  private readonly framebuffer: WebGLFramebuffer;
  private count?: WebGLTexture;
  private countSize: [number, number] = [1, 1];
  private points = 0;
  /** Which sheet is the last step. */
  private at = 0;
  /** What is still to do for the step after the next. */
  private todo: ((now: StreamFrame) => void)[] = [];
  private elapsed = 0;
  private frame = 0;
  private last = 0;
  /** Arrows there is room for; not all are there at any moment. */
  arrows = 0;
  /** Steps gone by, to know one from another. */
  steps = 0;

  constructor(
    private readonly gl: WebGL2RenderingContext,
    places: StreamPlaces
  ) {
    if (gl.getExtension("EXT_color_buffer_float") === null)
      throw new FlowRendererError(
        "Moving arrows need float render targets, which this browser does not offer. Still arrows work."
      );
    this.states = new Bake(gl, update(places), 2, SHEETS);
    this.tally = linkProgram3D(gl, countVertex(places), COUNT_FRAGMENT);
    this.tallyUniforms = uniformsOf(gl, this.tally);
    this.framebuffer = gl.createFramebuffer();
  }

  /** How far the arrows are from the last step to the next, 0 to 1. */
  get between() {
    return Math.min(1, this.elapsed / STEP_SECONDS);
  }

  /**
   * One frame. Needs a vertex array without attributes bound; the caller sets
   * its own viewport and blending afterwards.
   */
  step(now: StreamFrame) {
    const starting = now.points !== this.points;
    if (starting) {
      this.resize(now.points);
      this.elapsed = 0;
      // The still picture, and the first step from it.
      this.advance(now, 2, 0, true);
      this.countAt(now, 0);
      this.advance(now, 0, 1, false);
      this.plan();
    } else {
      // Capped: back from a hidden tab, they go on from where they were.
      this.elapsed += Math.min(0.05, Math.max(0, now.seconds - this.last));
    }
    this.last = now.seconds;
    if (this.elapsed >= STEP_SECONDS) {
      // Late, in a slow picture: whatever is left of it now.
      while (this.todo.length > 0) this.todo.shift()!(now);
      this.elapsed -= STEP_SECONDS;
      this.at = (this.at + 1) % SHEETS;
      this.steps++;
      this.plan();
    } else if (!starting) this.todo.shift()?.(now);
  }

  /** Lines up the jobs for the step after the next, one to a frame. */
  private plan() {
    const next = (this.at + 1) % SHEETS;
    const after = (this.at + 2) % SHEETS;
    this.todo = [
      (now) => this.countAt(now, next),
      (now) => this.advance(now, next, after, false),
      (now) => now.ahead?.(next),
    ];
  }

  /** Steps the arrows of one sheet into another. */
  private advance(
    now: StreamFrame,
    from: number,
    into: number,
    starting: boolean
  ) {
    const { gl } = this;
    this.frame = (this.frame + 1) % 0x3fffffff;
    const upload = (u: Uniforms) => {
      now.upload(u);
      this.states.bind(from, UNIT);
      gl.uniform1i(u.u_streamPlace, UNIT);
      gl.uniform1i(u.u_streamLife, UNIT + 1);
      gl.activeTexture(gl.TEXTURE0 + UNIT + 2);
      gl.bindTexture(gl.TEXTURE_2D, this.count!);
      gl.activeTexture(gl.TEXTURE0);
      gl.uniform1i(u.u_streamCount, UNIT + 2);
      gl.uniform1i(u.u_points, now.points);
      gl.uniform1i(u.u_init, starting ? 1 : 0);
      gl.uniform1i(u.u_frame, this.frame);
      gl.uniform1f(
        u.u_travel,
        STEP_SECONDS * now.speed * SPACINGS_PER_SECOND * now.spacing
      );
      gl.uniform1f(u.u_streamScale, now.scale);
    };
    this.states.run(this.arrows, String(this.frame), upload, into);
  }

  /** Binds step `at` and the one after it, for `streamReadGLSL`. */
  bind(u: Uniforms, at = this.at) {
    const { gl } = this;
    this.states.bind(at, UNIT);
    this.states.bind((at + 1) % SHEETS, UNIT + 2);
    gl.uniform1i(u.u_streamPlace, UNIT);
    gl.uniform1i(u.u_streamLife, UNIT + 1);
    gl.uniform1i(u.u_streamNextPlace, UNIT + 2);
    gl.uniform1i(u.u_streamNextLife, UNIT + 3);
  }

  /** How many arrows are round each sample point, each arrow adding one. */
  private countAt({ upload }: StreamFrame, of: number) {
    const { gl, tallyUniforms: u } = this;
    gl.bindFramebuffer(gl.FRAMEBUFFER, this.framebuffer);
    gl.viewport(0, 0, ...this.countSize);
    gl.clearColor(0, 0, 0, 0);
    gl.clear(gl.COLOR_BUFFER_BIT);
    gl.useProgram(this.tally);
    upload(u);
    this.states.bind(of, UNIT);
    gl.uniform1i(u.u_streamPlace, UNIT);
    gl.uniform1i(u.u_streamLife, UNIT + 1);
    gl.uniform2i(u.u_countSize, ...this.countSize);
    gl.disable(gl.DEPTH_TEST);
    gl.enable(gl.BLEND);
    gl.blendFunc(gl.ONE, gl.ONE);
    gl.drawArrays(gl.POINTS, 0, this.arrows);
    gl.disable(gl.BLEND);
    gl.bindFramebuffer(gl.FRAMEBUFFER, null);
  }

  private resize(points: number) {
    const { gl } = this;
    if (this.count !== undefined) gl.deleteTexture(this.count);
    this.points = points;
    this.arrows = Math.ceil(points * ARROWS_PER_POINT);
    const w = Math.max(1, Math.ceil(Math.sqrt(points)));
    this.countSize = [w, Math.max(1, Math.ceil(points / w))];
    this.count = gl.createTexture();
    gl.activeTexture(gl.TEXTURE0);
    gl.bindTexture(gl.TEXTURE_2D, this.count);
    gl.texStorage2D(gl.TEXTURE_2D, 1, gl.R16F, ...this.countSize);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.NEAREST);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.NEAREST);
    gl.bindFramebuffer(gl.FRAMEBUFFER, this.framebuffer);
    gl.framebufferTexture2D(
      gl.FRAMEBUFFER,
      gl.COLOR_ATTACHMENT0,
      gl.TEXTURE_2D,
      this.count,
      0
    );
    gl.bindFramebuffer(gl.FRAMEBUFFER, null);
    this.at = 0;
    this.todo = [];
  }

  dispose() {
    const { gl } = this;
    this.states.dispose();
    if (this.count !== undefined) gl.deleteTexture(this.count);
    gl.deleteProgram(this.tally);
    gl.deleteFramebuffer(this.framebuffer);
  }
}
