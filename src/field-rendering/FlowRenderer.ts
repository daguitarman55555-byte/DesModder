/**
 * GPU particle advection for the Vector Tools flow visualizer.
 *
 * The technique — ping-ponged particle-state textures, an RK4 step in a
 * fragment shader, particles drawn into a trail texture that fades a little
 * every frame — is adapted from Andrei Kashcha's fieldplay
 * (https://github.com/anvaka/fieldplay, MIT licensed; see LICENSE-fieldplay.md
 * in this directory).
 *
 * The port differs from the original in three ways that matter here:
 *  - It targets WebGL2 and stores particle state in a float texture, so the
 *    RGBA float packing/unpacking fieldplay needs for WebGL1 is gone.
 *  - Its bounds are driven by Desmos's graphpaper bounds rather than its own
 *    pan/zoom, so the flow stays registered with the graph underneath it.
 *  - It renders onto a transparent canvas layered over the Desmos graph
 *    instead of owning the whole screen.
 */
import { startLink, type ProgramLink } from "./programLink";
import {
  PALETTE_GLSL,
  paletteUniforms,
  type ColorAdjust,
  type PaletteID,
} from "./palettes";
import {
  fieldFunctions,
  fieldMoves,
  uploadFieldDisturbances,
  uploadFieldParameters,
  FlowRendererError,
  NO_DISTURBANCES,
} from "./field";
import type { DisturbanceState, FlowBounds, FlowField } from "./field";
import type { FlowColorMode } from "./types";

// Re-exported so the parts that only ever wanted a field keep one import.
export {
  fieldFunctions,
  uploadFieldDisturbances,
  uploadFieldParameters,
  FlowRendererError,
  NO_DISTURBANCES,
  RIPPLE_STRIDE,
} from "./field";
export type {
  DisturbanceState,
  FieldDisturbances,
  FlowBounds,
  FlowField,
  Ripple,
} from "./field";

export interface FlowOptions {
  /**
   * Exact number of particles. Storage is allocated in coarser steps (see
   * {@link particleCapacityFor}), but only this many are ever advanced or
   * drawn, so any value works and the count you ask for is the count you get.
   */
  particleCount: number;
  /** Relative step size for the integrator. */
  speed: number;
  /** How much of the previous frame survives, 0..1. Higher means longer trails. */
  trailPersistence: number;
  /** Per-frame chance that a particle restarts somewhere random, 0..1. */
  dropRate: number;
  pointSize: number;
  /**
   * How much of a halo each particle draws around itself, 0..1.
   *
   * At 0 a particle is the flat disc it has always been. Above that it gains a
   * soft falloff around a brighter core, which is the difference between a
   * field drawn in dots and one drawn in light — thousands of overlapping
   * haloes accumulate into the diffuse glow that makes a dense flow read as
   * luminous rather than stippled.
   *
   * It costs fill rate rather than particles: the sprite has to grow for the
   * halo to have anywhere to go, so the area drawn per particle grows with it.
   * The spread is capped for that reason.
   */
  glow: number;
  /**
   * A colour laid under the particles, as `#rrggbb`, or "" for none.
   *
   * The palettes built for this run from near-black to near-white, because a
   * particle's dark end is where it fades out and starting near black is what
   * makes the bright end read as light. On Desmos's white graph paper that is
   * exactly backwards: the dark end of the ramp is the most visible part of it,
   * and a field drawn in light comes out as navy scribble.
   *
   * Laying down a dark backdrop first is what fixes it, and it is a genuine
   * trade rather than an improvement — the graph paper, the axes and every
   * other expression go behind it. `backdropOpacity` is how much of them
   * survives.
   */
  backdrop: string;
  /** How opaque the backdrop is, 0..1. */
  backdropOpacity: number;
  opacity: number;
  colorMode: FlowColorMode;
  /** The ramp the `speed` color mode runs along, shared with the arrows. */
  palette: PaletteID;
  /** Hex color used by the `fixed` color mode. */
  fixedColor: string;
  /** How far the colours are pushed once chosen; see {@link ColorAdjust}. */
  saturation: number;
  contrast: number;
  /** Draw streamlines at a constant speed instead of the field's own magnitude. */
  normalizeSpeed: boolean;
  /**
   * Fraction of the display's own pixels to render at, 0..1.
   *
   * Three of the four passes in a frame cover the whole canvas, so their cost
   * is the drawing buffer's area — which on a high-density display is four
   * times the area of the CSS box. Trails are soft and faded, so halving this
   * quarters that work for very little visible difference. It scales the
   * device pixel ratio rather than replacing it, so the setting means the same
   * thing on every screen.
   */
  renderScale: number;
  /**
   * Whether the overlay lowers the detail itself while frames run slow, on
   * top of `renderScale`. Off holds `renderScale` as set.
   */
  autoQuality?: boolean;
  /**
   * The speed the colour ramp is spread over, in math units per second, or
   * Auto: a third of the view's width.
   */
  colorScale?: number | "auto";
  /**
   * A black hole at the origin, seen from above: the horizon absorbs what
   * reaches it, and its shadow and photon ring are drawn over the flow.
   */
  lens?: boolean;
  /** Its horizon radius, in math units. */
  lensHorizon?: number;
  /**
   * How far past each edge of the view particles live and are born, as a
   * fraction of its size, with the count raised to keep the view as dense.
   * Born only in the view, the edge the flow comes in through looked faded:
   * nothing there had had time to grow a trail.
   */
  margin?: number;
  /**
   * For the `scalar` colour mode: the tint at which the ramp is three
   * quarters of the way to either end. It saturates, tanh(tint / scale),
   * so a pole in the tint runs into the ends instead of flattening the rest.
   */
  tintScale?: number;
}

export const DEFAULT_FLOW_OPTIONS: FlowOptions = {
  particleCount: 16_000,
  speed: 1,
  trailPersistence: 0.95,
  dropRate: 0.01,
  pointSize: 2,
  glow: 0.45,
  backdrop: "",
  backdropOpacity: 0.9,
  opacity: 0.42,
  colorMode: "speed",
  palette: "spectral",
  fixedColor: "#6042a6",
  saturation: 1,
  contrast: 1,
  normalizeSpeed: true,
  renderScale: 1,
};

interface ProgramInfo {
  program: WebGLProgram;
  uniforms: Record<string, WebGLUniformLocation | null>;
}

const QUAD = new Float32Array([0, 0, 1, 0, 0, 1, 0, 1, 1, 0, 1, 1]);

/**
 * The screen quad's vertex attribute slot, shared by all screen passes.
 * Particle passes obtain their indices from gl_VertexID, without a buffer.
 */
const VERTEX_ATTRIBUTE_SLOT = 0;

/**
 * The smallest capacity ever allocated. Below this the textures are too small
 * for the allocation to be worth avoiding.
 */
const MINIMUM_PARTICLE_CAPACITY = 512;

/**
 * Storage capacity for a requested particle count, rounded up to a power of
 * two.
 *
 * The count slider fires on every pointermove, so the count itself cannot own
 * an allocation: at the 400,000 maximum, reallocating per move would delete and
 * recreate two float textures and upload a fresh multi-megabyte seed array
 * every frame of the drag. Capacity is what owns the textures, and it only
 * changes at the ~10 power-of-two boundaries across the whole slider range.
 * Everywhere else a count change is one field assignment.
 */
export function particleCapacityFor(count: number) {
  const wanted = Number.isFinite(count) ? Math.ceil(count) : 0;
  let capacity = MINIMUM_PARTICLE_CAPACITY;
  // Doubling rather than 2 ** ceil(log2(n)) so an exact power of two cannot
  // round up through a floating-point logarithm.
  while (capacity < wanted) capacity *= 2;
  return capacity;
}

/** Side of the square texture that holds `capacity` particles. */
export function particleResolutionFor(capacity: number) {
  return Math.max(1, Math.ceil(Math.sqrt(capacity)));
}

/**
 * Up to here a flow is drawn with a dot on every particle; past it by the
 * lines they leave alone, with the ink of `LINE_INK` of them however many
 * there are. Dots drawn over each other fill the picture in, a flat wash with
 * no lines in it, and were most of the cost. At constant ink, more particles
 * make the lines finer and steadier rather than the picture darker.
 */
const LINES_ONLY = 60_000;
const LINE_INK = 160_000;
/** Past here lines alone whatever size of dot was asked for. */
const DOTS_AT_MOST = 400_000;

/** Whether this many particles are drawn as lines alone. */
export function linesOnly(
  o: Pick<FlowOptions, "particleCount" | "pointSize" | "glow">
) {
  // Someone who made the dots bigger, or glow more, is asking to see them.
  const askedForDots =
    o.pointSize > DEFAULT_FLOW_OPTIONS.pointSize ||
    o.glow > DEFAULT_FLOW_OPTIONS.glow;
  return o.particleCount > (askedForDots ? DOTS_AT_MOST : LINES_ONLY);
}

/** What to multiply the opacity of a flow of lines alone by. */
export function lineInk(count: number) {
  return LINE_INK / Math.max(count, 1);
}

/** Where in the old trail texture each texel of the new view came from. */
export interface TrailReprojection {
  scaleX: number;
  scaleY: number;
  offsetX: number;
  offsetY: number;
}

/**
 * Reads the old trail under new bounds: a texel at `uv` in the new view held
 * whatever sat at `offset + uv * scale` in the old one.
 *
 * Returns undefined for bounds with no extent, which nothing can be carried
 * across — the caller clears instead.
 */
export function trailReprojection(
  from: FlowBounds,
  to: FlowBounds
): TrailReprojection | undefined {
  const width = from.xMax - from.xMin;
  const height = from.yMax - from.yMin;
  if (!Number.isFinite(width) || !Number.isFinite(height)) return undefined;
  if (width === 0 || height === 0) return undefined;
  return {
    scaleX: (to.xMax - to.xMin) / width,
    scaleY: (to.yMax - to.yMin) / height,
    offsetX: (to.xMin - from.xMin) / width,
    offsetY: (to.yMin - from.yMin) / height,
  };
}

export class FlowRenderer {
  private readonly gl: WebGL2RenderingContext;
  private readonly quadBuffer: WebGLBuffer;
  private readonly framebuffer: WebGLFramebuffer;

  private updateProgram?: ProgramInfo;
  private readonly drawProgram: ProgramInfo;
  private readonly fadeProgram: ProgramInfo;
  private readonly blitProgram: ProgramInfo;
  private readonly reprojectProgram: ProgramInfo;

  private readonly quadArray: WebGLVertexArrayObject;

  /** No attributes: both particle passes read gl_VertexID. */
  private readonly particleArray: WebGLVertexArrayObject;
  private particleRead?: WebGLTexture;
  private particleWrite?: WebGLTexture;
  private particleResolution = 0;
  private particleCapacity = 0;
  private particleCount = 0;

  private trailFront?: WebGLTexture;
  private trailBack?: WebGLTexture;
  /** The way the flow goes, in pixels, a quarter of the picture's size. */
  private along?: WebGLTexture;
  private alongWidth = 0;
  private alongHeight = 0;
  /** The field or the view has changed since it was worked out. */
  private alongStale = true;
  /** A step's fade the kept trails are still owed; see `frame`. */
  private fadeOwed = false;
  /** Whether the trails have sixteen bits a channel; see `faint`. */
  private trailsFine = false;
  private trailWidth = 0;
  private trailHeight = 0;

  private options: FlowOptions = { ...DEFAULT_FLOW_OPTIONS };
  private bounds: FlowBounds = { xMin: -10, xMax: 10, yMin: -6, yMax: 6 };
  private fieldSource?: string;
  /** The field currently linked, so its parameter names are to hand each frame. */
  private linkedField?: FlowField;
  /** A field still being compiled; the one before it flows until it is. */
  private linking?: { link: ProgramLink; field: FlowField; key: string };
  private parameters: ReadonlyMap<string, number> = new Map();
  /** This frame's ripples and pointer. Uploaded, never part of the identity. */
  private disturbances: DisturbanceState = NO_DISTURBANCES;
  /** Seconds on the animation clock, uploaded as `u_time` when the field reads it. */
  private time = 0;
  private frameSeed = 1;
  /**
   * The colour mode the particles' stored colour values were measured for, or
   * undefined while they hold none (just seeded). See `updateFragmentShader`.
   */
  private coloredFor?: FlowColorMode;
  /** The next step places every particle rather than moving it. */
  private needsInit = true;
  private destroyed = false;

  constructor(private readonly canvas: HTMLCanvasElement) {
    const gl = canvas.getContext("webgl2", {
      alpha: true,
      antialias: false,
      depth: false,
      premultipliedAlpha: true,
      preserveDrawingBuffer: false,
    });
    if (gl === null) {
      throw new FlowRendererError(
        "This browser does not support WebGL2, which the flow visualizer needs."
      );
    }
    if (gl.getExtension("EXT_color_buffer_float") === null) {
      throw new FlowRendererError(
        "This GPU does not support float render targets, which the flow visualizer needs."
      );
    }
    this.gl = gl;

    const quadBuffer = gl.createBuffer();
    const framebuffer = gl.createFramebuffer();
    if (quadBuffer === null || framebuffer === null) {
      throw new FlowRendererError("Could not allocate WebGL resources.");
    }
    this.quadBuffer = quadBuffer;
    this.framebuffer = framebuffer;
    gl.bindBuffer(gl.ARRAY_BUFFER, quadBuffer);
    gl.bufferData(gl.ARRAY_BUFFER, QUAD, gl.STATIC_DRAW);
    this.quadArray = this.createVertexArray(quadBuffer, 2);
    const particleArray = gl.createVertexArray();
    if (particleArray === null)
      throw new FlowRendererError("Could not allocate particle vertex array.");
    this.particleArray = particleArray;

    this.drawProgram = this.createProgram(
      DRAW_VERTEX_SHADER,
      DRAW_FRAGMENT_SHADER
    );
    this.fadeProgram = this.createProgram(
      SCREEN_VERTEX_SHADER,
      FADE_FRAGMENT_SHADER
    );
    this.blitProgram = this.createProgram(
      SCREEN_VERTEX_SHADER,
      BLIT_FRAGMENT_SHADER
    );
    this.reprojectProgram = this.createProgram(
      SCREEN_VERTEX_SHADER,
      REPROJECT_FRAGMENT_SHADER
    );
    this.setParticleCount(this.options.particleCount);
  }

  /** Whether the GPU has taken the context away underneath this renderer. */
  get isContextLost() {
    return this.gl.isContextLost();
  }

  /**
   * The current value of every name the field reads.
   *
   * Separate from `setField` on purpose: these change as often as a slider is
   * dragged, and routing them through the field would rebuild both programs on
   * every frame of that drag.
   */
  setParameters(values: ReadonlyMap<string, number>) {
    this.alongStale ||=
      values.size !== this.parameters.size ||
      [...values].some(([name, v]) => this.parameters.get(name) !== v);
    this.parameters = values;
  }

  setTime(seconds: number) {
    this.time = seconds;
  }

  /**
   * This frame's ripples and pointer.
   *
   * Kept off `setField` for exactly the reason parameters are: these change
   * every frame, and routing them through the field would relink both programs
   * sixty times a second. Only the *number* of ripple slots is part of the
   * field, because only that changes the shader.
   */
  setDisturbances(state: DisturbanceState) {
    this.disturbances = state;
  }

  /**
   * Swaps in a new field. Throws {@link FlowRendererError} if the GLSL will not
   * compile, which is the last line of defence behind the LaTeX compiler.
   */
  setField(field: FlowField) {
    // Same reasoning as ArrowRenderer: an unchanged field is the same object,
    // and comparing that is free where serialising it is not.
    if (this.linkedField === field) {
      this.stopLinking();
      return;
    }
    if (this.linking?.field === field) return;
    const key = JSON.stringify(field);
    if (this.fieldSource === key) {
      this.linkedField = field;
      this.stopLinking();
      return;
    }
    if (this.linking?.key === key) {
      this.linking.field = field;
      return;
    }
    this.stopLinking();
    const link = this.startLink(
      QUAD_VERTEX_SHADER,
      updateFragmentShader(field)
    );
    this.linking = { link, field, key };
    this.takeLinked();
  }

  private stopLinking() {
    this.linking?.link.cancel();
    this.linking = undefined;
  }

  /** Changes over to the new field, once it is compiled. */
  private takeLinked() {
    if (this.linking?.link.done !== true) return;
    const { link, field, key } = this.linking;
    this.linking = undefined;
    const updateProgram = this.programInfo(link.take());
    this.deleteProgram(this.updateProgram);
    this.updateProgram = updateProgram;
    this.linkedField = field;
    this.fieldSource = key;
    this.alongStale = true;
    this.seedParticles();
  }

  /**
   * Moves the view, carrying the trails with it.
   *
   * The trail texture is in screen space, so a pan or zoom invalidates every
   * pixel in it. Clearing was the obvious answer and the wrong one: Desmos
   * reports bounds on every pointermove, so dragging the graph wiped the trails
   * sixty times a second and the flow blinked out for the whole gesture.
   * Redrawing the old trail into its new place instead costs one screen pass
   * and keeps the motion continuous; whatever pans in from off-screen is
   * transparent and fills in over the next few frames.
   */
  setBounds(bounds: FlowBounds) {
    const previous = this.bounds;
    this.bounds = bounds;
    this.alongStale = true;
    if (this.trailFront === undefined || this.trailBack === undefined) return;
    this.reprojectTrails(previous, bounds);
  }

  /** Moves the view without carrying anything over, e.g. when starting. */
  resetBounds(bounds: FlowBounds) {
    this.bounds = bounds;
    this.alongStale = true;
    this.clearTrails();
  }

  private reprojectTrails(from: FlowBounds, to: FlowBounds) {
    const mapping = trailReprojection(from, to);
    if (mapping === undefined) {
      this.clearTrails();
      return;
    }
    const { gl } = this;
    const program = this.reprojectProgram;
    gl.useProgram(program.program);
    gl.disable(gl.BLEND);
    gl.bindVertexArray(this.quadArray);
    gl.activeTexture(gl.TEXTURE0);
    // The newest trail is in the back texture between frames, matching the
    // swap at the end of `frame`.
    gl.bindTexture(gl.TEXTURE_2D, this.trailBack!);
    gl.uniform1i(program.uniforms.u_screen, 0);
    gl.uniform2f(program.uniforms.u_scale, mapping.scaleX, mapping.scaleY);
    gl.uniform2f(program.uniforms.u_offset, mapping.offsetX, mapping.offsetY);
    this.bindTrailTarget(this.trailFront!);
    gl.drawArrays(gl.TRIANGLES, 0, 6);
    gl.bindFramebuffer(gl.FRAMEBUFFER, null);
    [this.trailFront, this.trailBack] = [this.trailBack, this.trailFront];
  }

  setOptions(options: FlowOptions) {
    this.options = { ...options };
    this.setParticleCount(
      options.particleCount * (1 + 2 * (options.margin ?? 0)) ** 2
    );
    if (this.trailBack !== undefined && this.faint !== this.trailsFine)
      this.reallocateTrails(true);
  }

  /**
   * How far every particle moves a frame, in pixels of the drawing buffer; 0
   * when the field sets the pace, since then some may hardly move.
   */
  private get stepPixels() {
    return this.options.normalizeSpeed
      ? 0.004 * this.options.speed * Math.max(this.trailWidth, this.trailHeight)
      : 0;
  }

  /**
   * Matches the drawing buffer to the CSS box. Returns true if it changed.
   *
   * With `keep`, the trails drawn so far are resampled into the new size
   * rather than cleared. The automatic detail changes the size while
   * nothing on the graph moved, and clearing then blanked the whole flow
   * for a moment, which Rafael saw as the screen flickering (2026-11-08).
   */
  resize(
    cssWidth: number,
    cssHeight: number,
    devicePixelRatio: number,
    keep = false
  ) {
    const width = Math.max(1, Math.round(cssWidth * devicePixelRatio));
    const height = Math.max(1, Math.round(cssHeight * devicePixelRatio));
    if (width === this.trailWidth && height === this.trailHeight) return false;
    this.canvas.width = width;
    this.canvas.height = height;
    this.trailWidth = width;
    this.trailHeight = height;
    this.reallocateTrails(keep);
    return true;
  }

  /**
   * Whether the marks are too faint for trails of eight bits a channel, as
   * those of a great many particles are: a mark is then a few parts in 255,
   * and rounding would add up. The rest are written at twice the speed, and
   * fade to nothing all the same (`FADE_FRAGMENT_SHADER`).
   */
  private get faint() {
    const { options } = this;
    return (
      options.opacity *
        (linesOnly(options) ? lineInk(options.particleCount) : 1) <
      0.15
    );
  }

  /** New trail textures, with what the old ones showed drawn in if `keep`. */
  private reallocateTrails(keep: boolean) {
    // Between frames the newest trail is the back texture (the swap at the
    // end of `frame`), so that is the one to keep; the front holds the
    // frame before it.
    const old = keep ? this.trailBack : undefined;
    if (old !== undefined) this.trailBack = undefined;
    this.allocateTrails();
    if (old !== undefined) {
      this.copyTrails(old);
      this.gl.deleteTexture(old);
    }
  }

  /** Draws `from`, at any size, into both trail textures. */
  private copyTrails(from: WebGLTexture) {
    const { gl } = this;
    const program = this.fadeProgram;
    gl.useProgram(program.program);
    gl.disable(gl.BLEND);
    gl.bindVertexArray(this.quadArray);
    gl.activeTexture(gl.TEXTURE0);
    gl.bindTexture(gl.TEXTURE_2D, from);
    gl.uniform1i(program.uniforms.u_screen, 0);
    gl.uniform1f(program.uniforms.u_fade, 1);
    gl.uniform1f(program.uniforms.u_roll, -1);
    for (const target of [this.trailFront!, this.trailBack!]) {
      this.bindTrailTarget(target);
      gl.drawArrays(gl.TRIANGLES, 0, 6);
    }
    gl.bindFramebuffer(gl.FRAMEBUFFER, null);
  }

  /** Clears the trail texture, e.g. after a pan or zoom. */
  clearTrails() {
    const { gl } = this;
    for (const texture of [this.trailFront, this.trailBack]) {
      if (texture === undefined) continue;
      gl.bindFramebuffer(gl.FRAMEBUFFER, this.framebuffer);
      gl.framebufferTexture2D(
        gl.FRAMEBUFFER,
        gl.COLOR_ATTACHMENT0,
        gl.TEXTURE_2D,
        texture,
        0
      );
      gl.viewport(0, 0, this.trailWidth, this.trailHeight);
      gl.clearColor(0, 0, 0, 0);
      gl.clear(gl.COLOR_BUFFER_BIT);
    }
    gl.bindFramebuffer(gl.FRAMEBUFFER, null);
  }

  frame() {
    if (this.destroyed) return;
    this.takeLinked();
    if (
      this.updateProgram === undefined ||
      this.particleRead === undefined ||
      this.trailFront === undefined ||
      this.trailBack === undefined
    ) {
      return;
    }
    this.frameSeed = (this.frameSeed * 16807) % 2147483647;
    this.stepParticles();
    // The trails are faded every second frame, by two frames' worth: a pass
    // over the whole picture is most of what a light flow costs. In between,
    // this frame's marks go straight onto the last picture, darker by the
    // fade they will be given with it, and it is shown as if faded.
    const keep = this.options.trailPersistence;
    if (this.fadeOwed || keep < 0.5) {
      this.fadeTrails(this.fadeOwed ? keep * keep : keep);
      this.drawParticles(this.trailFront, 1);
      this.blitToCanvas(this.trailFront, 1);
      [this.trailFront, this.trailBack] = [this.trailBack, this.trailFront];
      this.fadeOwed = false;
    } else {
      this.drawParticles(this.trailBack, 1 / keep);
      this.blitToCanvas(this.trailBack, keep);
      this.fadeOwed = true;
    }
  }

  destroy() {
    if (this.destroyed) return;
    this.destroyed = true;
    this.stopLinking();
    const { gl } = this;
    this.deleteProgram(this.updateProgram);
    this.deleteProgram(this.drawProgram);
    this.deleteProgram(this.fadeProgram);
    this.deleteProgram(this.blitProgram);
    this.deleteProgram(this.reprojectProgram);
    for (const texture of [
      this.particleRead,
      this.particleWrite,
      this.trailFront,
      this.trailBack,
      this.along,
    ]) {
      if (texture !== undefined) gl.deleteTexture(texture);
    }
    gl.deleteVertexArray(this.quadArray);
    gl.deleteVertexArray(this.particleArray);
    gl.deleteBuffer(this.quadBuffer);
    gl.deleteFramebuffer(this.framebuffer);
    gl.getExtension("WEBGL_lose_context")?.loseContext();
  }

  // ---- internals ---------------------------------------------------------

  /**
   * Rows of the particle texture that the draw pass can reach. The last drawn
   * index is `particleCount - 1`, which the draw shader reads from row
   * `(particleCount - 1) / resolution`.
   */
  private get liveParticleRows() {
    if (this.particleResolution === 0) return 0;
    return Math.min(
      this.particleResolution,
      Math.max(1, Math.ceil(this.particleCount / this.particleResolution))
    );
  }

  private stepParticles() {
    const { gl } = this;
    const program = this.updateProgram!;
    gl.useProgram(program.program);
    uploadFieldParameters(
      gl,
      program.uniforms,
      this.linkedField,
      this.parameters,
      this.time
    );
    uploadFieldDisturbances(
      gl,
      program.uniforms,
      this.linkedField,
      this.disturbances
    );
    gl.disable(gl.BLEND);
    gl.bindVertexArray(this.quadArray);

    gl.activeTexture(gl.TEXTURE0);
    gl.bindTexture(gl.TEXTURE_2D, this.particleRead!);
    gl.uniform1i(program.uniforms.u_particles, 0);

    const { xMin, xMax, yMin, yMax } = this.bounds;
    const span = Math.max(xMax - xMin, yMax - yMin);
    gl.uniform2f(program.uniforms.u_min, xMin, yMin);
    gl.uniform2f(program.uniforms.u_max, xMax, yMax);
    gl.uniform1f(
      program.uniforms.u_h,
      this.options.normalizeSpeed
        ? 0.004 * this.options.speed * span
        : 0.01 * this.options.speed
    );
    gl.uniform1f(
      program.uniforms.u_normalize,
      this.options.normalizeSpeed ? 1 : 0
    );
    gl.uniform1f(program.uniforms.u_dropRate, this.options.dropRate);
    gl.uniform1f(
      program.uniforms.u_horizon,
      this.options.lens === true ? (this.options.lensHorizon ?? 0) : 0
    );
    gl.uniform1f(program.uniforms.u_seed, this.frameSeed / 2147483647);
    gl.uniform1f(program.uniforms.u_margin, this.options.margin ?? 0);
    gl.uniform1i(
      program.uniforms.u_colorMode,
      colorModeIndex(this.options.colorMode)
    );
    gl.uniform1i(program.uniforms.u_init, this.needsInit ? 1 : 0);
    this.needsInit = false;

    gl.bindFramebuffer(gl.FRAMEBUFFER, this.framebuffer);
    gl.framebufferTexture2D(
      gl.FRAMEBUFFER,
      gl.COLOR_ATTACHMENT0,
      gl.TEXTURE_2D,
      this.particleWrite!,
      0
    );
    // Only the rows that hold live particles are integrated. Capacity can be up
    // to twice the count, and the texels past it are never drawn, so stepping
    // them would be work nobody sees.
    gl.viewport(0, 0, this.particleResolution, this.liveParticleRows);
    gl.drawArrays(gl.TRIANGLES, 0, 6);

    if (this.alongStale || fieldMoves(this.linkedField))
      this.findAlong(program);
    gl.bindFramebuffer(gl.FRAMEBUFFER, null);

    [this.particleRead, this.particleWrite] = [
      this.particleWrite,
      this.particleRead,
    ];
  }

  /**
   * The same step, from a grid of places rather than from the particles, is
   * which way the flow goes there: what the picture is smoothed along.
   */
  private findAlong(program: ProgramInfo) {
    const { gl } = this;
    gl.uniform1i(program.uniforms.u_init, 2);
    gl.uniform2f(program.uniforms.u_grid, this.alongWidth, this.alongHeight);
    gl.framebufferTexture2D(
      gl.FRAMEBUFFER,
      gl.COLOR_ATTACHMENT0,
      gl.TEXTURE_2D,
      this.along!,
      0
    );
    gl.viewport(0, 0, this.alongWidth, this.alongHeight);
    gl.drawArrays(gl.TRIANGLES, 0, 6);
    this.alongStale = false;
  }

  private fadeTrails(fade = this.options.trailPersistence) {
    const { gl } = this;
    const program = this.fadeProgram;
    gl.useProgram(program.program);
    gl.disable(gl.BLEND);
    gl.bindVertexArray(this.quadArray);
    gl.activeTexture(gl.TEXTURE0);
    gl.bindTexture(gl.TEXTURE_2D, this.trailBack!);
    gl.uniform1i(program.uniforms.u_screen, 0);
    gl.uniform1f(program.uniforms.u_fade, fade);
    gl.uniform1f(
      program.uniforms.u_roll,
      this.trailsFine ? -1 : this.frameSeed % 64
    );
    this.bindTrailTarget(this.trailFront!);
    gl.drawArrays(gl.TRIANGLES, 0, 6);
    gl.bindFramebuffer(gl.FRAMEBUFFER, null);
  }

  private drawParticles(target = this.trailFront!, ink = 1) {
    const { gl } = this;
    const lines = linesOnly(this.options);
    const program = this.drawProgram;
    gl.useProgram(program.program);
    this.bindTrailTarget(target);
    gl.enable(gl.BLEND);
    // Colors leave the shader premultiplied, which keeps repeated blending
    // into the trail texture from washing out toward white.
    gl.blendFunc(gl.ONE, gl.ONE_MINUS_SRC_ALPHA);

    gl.activeTexture(gl.TEXTURE0);
    gl.bindTexture(gl.TEXTURE_2D, this.particleRead!);
    gl.uniform1i(program.uniforms.u_particles, 0);
    // After the step the two swapped: the write texture holds where each
    // particle was a step ago.
    gl.activeTexture(gl.TEXTURE1);
    gl.bindTexture(gl.TEXTURE_2D, this.particleWrite!);
    gl.uniform1i(program.uniforms.u_previous, 1);
    gl.uniform1i(program.uniforms.u_resolution, this.particleResolution);
    // Just seeded, or the mode just changed: the step before last measured
    // something else, or nothing, so a segment takes its end's colour whole.
    gl.uniform1i(
      program.uniforms.u_previousColored,
      this.coloredFor === this.options.colorMode ? 1 : 0
    );
    this.coloredFor = this.options.colorMode;

    const { xMin, xMax, yMin, yMax } = this.bounds;
    gl.uniform2f(program.uniforms.u_min, xMin, yMin);
    gl.uniform2f(program.uniforms.u_max, xMax, yMax);
    gl.uniform1f(
      program.uniforms.u_pointSize,
      Math.max(
        1,
        (lines ? 1 : this.options.pointSize) *
          (this.canvas.width / Math.max(1, this.canvas.clientWidth))
      )
    );
    gl.uniform1f(
      program.uniforms.u_opacity,
      ink *
        this.options.opacity *
        (lines ? lineInk(this.options.particleCount) : 1)
    );
    gl.uniform2f(
      program.uniforms.u_viewportPx,
      this.trailWidth,
      this.trailHeight
    );
    gl.uniform1f(program.uniforms.u_glow, lines ? 0 : this.options.glow);
    gl.uniform1i(
      program.uniforms.u_colorMode,
      colorModeIndex(this.options.colorMode)
    );
    const [r, g, b] = hexToUnitRGB(this.options.fixedColor);
    gl.uniform3f(program.uniforms.u_fixedColor, r, g, b);
    const palette = paletteUniforms(this.options.palette);
    gl.uniform1fv(program.uniforms.u_paletteAt, palette.positions);
    gl.uniform3fv(program.uniforms.u_paletteRGB, palette.colors);
    gl.uniform1i(program.uniforms.u_paletteCount, palette.count);
    gl.uniform1i(
      program.uniforms.u_paletteIsHue,
      this.options.palette === "direction-hue" ? 1 : 0
    );
    gl.uniform1f(program.uniforms.u_saturation, this.options.saturation);
    gl.uniform1f(program.uniforms.u_contrast, this.options.contrast);
    const { colorScale } = this.options;
    gl.uniform1f(
      program.uniforms.u_speedScale,
      typeof colorScale === "number" && colorScale > 0
        ? colorScale
        : Math.max(1e-6, (xMax - xMin) / 3)
    );

    gl.uniform1f(
      program.uniforms.u_tintScale,
      Math.max(1e-9, this.options.tintScale ?? 1)
    );

    // Each particle's step as a segment first, then the particle over its
    // end. A particle moves several pixels a frame, so its points alone left
    // a dotted trail (Rafael, 2026-11-08: "the flow quality is bad"); the
    // segments join the dots into the streamline the particle is on.
    gl.bindVertexArray(this.particleArray);
    gl.uniform1i(program.uniforms.u_lineMode, 1);
    gl.drawArrays(gl.LINES, 0, 2 * this.particleCount);
    // Without its glow a dot is one pixel, which a segment a few pixels long
    // has already drawn: only where particles creep is there a dot to add.
    if (!lines || this.stepPixels < 2) {
      gl.uniform1i(program.uniforms.u_lineMode, 0);
      gl.drawArrays(gl.TRIANGLES, 0, 3 * this.particleCount);
    }
    gl.disable(gl.BLEND);
    gl.bindFramebuffer(gl.FRAMEBUFFER, null);
  }

  private blitToCanvas(trails = this.trailFront!, fade = 1) {
    const { gl } = this;
    const program = this.blitProgram;
    gl.useProgram(program.program);
    gl.bindFramebuffer(gl.FRAMEBUFFER, null);
    gl.viewport(0, 0, this.trailWidth, this.trailHeight);
    gl.bindVertexArray(this.quadArray);
    gl.activeTexture(gl.TEXTURE0);
    gl.bindTexture(gl.TEXTURE_2D, trails);
    gl.uniform1i(program.uniforms.u_screen, 0);
    gl.uniform1f(program.uniforms.u_fade, fade);
    gl.activeTexture(gl.TEXTURE1);
    gl.bindTexture(gl.TEXTURE_2D, this.along!);
    gl.uniform1i(program.uniforms.u_along, 1);
    gl.activeTexture(gl.TEXTURE0);
    const { xMin, xMax, yMin, yMax } = this.bounds;
    const horizon =
      this.options.lens === true ? (this.options.lensHorizon ?? 0) : 0;
    const shadow = ((3 * Math.sqrt(3)) / 2) * horizon;
    gl.uniform2f(program.uniforms.u_min, xMin, yMin);
    gl.uniform2f(program.uniforms.u_max, xMax, yMax);
    gl.uniform1f(program.uniforms.u_shadow, shadow);
    // About one and a half pixels wide, whatever the zoom.
    const pixel = (xMax - xMin) / Math.max(1, this.trailWidth);
    gl.uniform1f(
      program.uniforms.u_ringWidth,
      shadow > 0 ? (1.5 * pixel) / shadow : 1
    );
    const palette = paletteUniforms(this.options.palette);
    const n = palette.count;
    gl.uniform3fv(
      program.uniforms.u_ringColor,
      palette.colors.slice((n - 1) * 3, n * 3)
    );

    // The backdrop is *cleared* to rather than drawn, so the trails composite
    // over it in one pass. Trail colours are premultiplied, which is what makes
    // `ONE, ONE_MINUS_SRC_ALPHA` the right blend for putting them on top of
    // something rather than on top of nothing.
    const backdrop = this.backdropRGBA;
    if (backdrop === undefined) {
      gl.disable(gl.BLEND);
      gl.clearColor(0, 0, 0, 0);
    } else {
      gl.enable(gl.BLEND);
      gl.blendFunc(gl.ONE, gl.ONE_MINUS_SRC_ALPHA);
      const [r, g, b, a] = backdrop;
      // Premultiplied, because the canvas is composited over the page the same
      // way the trails are composited over the backdrop.
      gl.clearColor(r * a, g * a, b * a, a);
    }
    gl.clear(gl.COLOR_BUFFER_BIT);
    gl.uniform2f(
      program.uniforms.u_texel,
      1 / this.trailWidth,
      1 / this.trailHeight
    );
    gl.drawArrays(gl.TRIANGLES, 0, 6);
    gl.disable(gl.BLEND);
  }

  /** The backdrop as premultiplication-ready components, or undefined for none. */
  private get backdropRGBA():
    | readonly [number, number, number, number]
    | undefined {
    const { backdrop, backdropOpacity } = this.options;
    if (backdrop === "") return undefined;
    const alpha = Math.min(1, Math.max(0, backdropOpacity));
    if (alpha <= 0) return undefined;
    const [r, g, b] = hexToUnitRGB(backdrop);
    return [r, g, b, alpha];
  }

  private bindTrailTarget(texture: WebGLTexture) {
    const { gl } = this;
    gl.bindFramebuffer(gl.FRAMEBUFFER, this.framebuffer);
    gl.framebufferTexture2D(
      gl.FRAMEBUFFER,
      gl.COLOR_ATTACHMENT0,
      gl.TEXTURE_2D,
      texture,
      0
    );
    gl.viewport(0, 0, this.trailWidth, this.trailHeight);
  }

  /**
   * A vertex array holding one float attribute in {@link VERTEX_ATTRIBUTE_SLOT}.
   *
   * The pointer state lives in the object rather than being re-established per
   * draw, which is the whole reason WebGL2 has these.
   */
  private createVertexArray(buffer: WebGLBuffer, size: number) {
    const { gl } = this;
    const array = gl.createVertexArray();
    if (array === null)
      throw new FlowRendererError("Could not allocate a vertex array.");
    gl.bindVertexArray(array);
    gl.bindBuffer(gl.ARRAY_BUFFER, buffer);
    gl.enableVertexAttribArray(VERTEX_ATTRIBUTE_SLOT);
    gl.vertexAttribPointer(VERTEX_ATTRIBUTE_SLOT, size, gl.FLOAT, false, 0, 0);
    gl.bindVertexArray(null);
    return array;
  }

  /**
   * Points the renderer at a new particle count, reallocating only when the
   * count no longer fits the current capacity — or has fallen far enough below
   * it to be worth giving the memory back.
   */
  private setParticleCount(count: number) {
    const wanted = Math.max(1, Math.round(count));
    if (wanted === this.particleCount) return;
    const outgrown = wanted > this.particleCapacity;
    // Only shrink once the capacity is mostly idle, so a count hovering around
    // a power of two cannot reallocate on every step.
    const oversized =
      wanted * 4 <= this.particleCapacity &&
      particleCapacityFor(wanted) < this.particleCapacity;
    if (outgrown || oversized) this.allocateParticles(wanted);
    else this.particleCount = wanted;
  }

  /**
   * Particle state lives in the smallest square texture that holds the current
   * capacity. Only `particleCount` points are advanced and drawn, so the
   * leftover texels are simply never read and the user gets the exact count
   * they asked for rather than the nearest square.
   */
  private allocateParticles(count: number) {
    const { gl } = this;
    if (this.particleRead !== undefined) gl.deleteTexture(this.particleRead);
    if (this.particleWrite !== undefined) gl.deleteTexture(this.particleWrite);
    const capacity = particleCapacityFor(count);
    const resolution = particleResolutionFor(capacity);
    this.particleCapacity = capacity;
    this.particleResolution = resolution;
    this.particleCount = count;

    this.particleRead = this.createFloatTexture(resolution);
    this.particleWrite = this.createFloatTexture(resolution);
    this.seedParticles();
  }

  /**
   * Has the next step place every particle. On the GPU rather than from an
   * array: that was 64 MB of random numbers at four million particles, made
   * and uploaded again at every change of field.
   */
  private seedParticles() {
    this.coloredFor = undefined;
    this.needsInit = true;
  }

  private allocateTrails() {
    const { gl } = this;
    this.trailsFine = this.faint;
    if (this.trailFront !== undefined) gl.deleteTexture(this.trailFront);
    if (this.trailBack !== undefined) gl.deleteTexture(this.trailBack);
    this.trailFront = this.createTrailTexture(
      this.trailWidth,
      this.trailHeight
    );
    this.trailBack = this.createTrailTexture(this.trailWidth, this.trailHeight);
    if (this.along !== undefined) gl.deleteTexture(this.along);
    this.alongWidth = Math.max(1, Math.ceil(this.trailWidth / 4));
    this.alongHeight = Math.max(1, Math.ceil(this.trailHeight / 4));
    this.along = this.createTrailTexture(
      this.alongWidth,
      this.alongHeight,
      gl.RG16F
    );
    this.alongStale = true;
    this.clearTrails();
  }

  private createFloatTexture(resolution: number) {
    const { gl } = this;
    const texture = gl.createTexture();
    if (texture === null)
      throw new FlowRendererError("Could not allocate a texture.");
    gl.bindTexture(gl.TEXTURE_2D, texture);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.NEAREST);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.NEAREST);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
    gl.texImage2D(
      gl.TEXTURE_2D,
      0,
      gl.RGBA32F,
      resolution,
      resolution,
      0,
      gl.RGBA,
      gl.FLOAT,
      null
    );
    return texture;
  }

  /**
   * A trail texture. Filtered linearly, unlike the particle state, because
   * reprojecting it across a zoom samples between texels; the fade and blit
   * passes read it one-to-one, where linear filtering lands on texel centres
   * and returns exactly what nearest would.
   */
  private createTrailTexture(
    width: number,
    height: number,
    format: number = this.trailsFine ? this.gl.RGBA16F : this.gl.RGBA8
  ) {
    const { gl } = this;
    const texture = gl.createTexture();
    if (texture === null)
      throw new FlowRendererError("Could not allocate a texture.");
    gl.bindTexture(gl.TEXTURE_2D, texture);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
    gl.texStorage2D(gl.TEXTURE_2D, 1, format, width, height);
    return texture;
  }

  private createProgram(
    vertexSource: string,
    fragmentSource: string
  ): ProgramInfo {
    return this.programInfo(
      this.startLink(vertexSource, fragmentSource).take()
    );
  }

  private startLink(vertexSource: string, fragmentSource: string) {
    const { gl } = this;
    return startLink(
      gl,
      vertexSource,
      fragmentSource,
      (log) =>
        new FlowRendererError(`The field could not be compiled. ${log}`.trim()),
      (program) => {
        gl.bindAttribLocation(program, VERTEX_ATTRIBUTE_SLOT, "a_pos");
      }
    );
  }

  private programInfo(program: WebGLProgram): ProgramInfo {
    const { gl } = this;
    const uniforms: Record<string, WebGLUniformLocation | null> = {};
    const count = gl.getProgramParameter(program, gl.ACTIVE_UNIFORMS) as number;
    for (let i = 0; i < count; i++) {
      const info = gl.getActiveUniform(program, i);
      if (info === null) continue;
      uniforms[info.name] = gl.getUniformLocation(program, info.name);
      // An array uniform is reported as `u_name[0]`, but every call site names
      // it without the index, so it is stored under both.
      const array = /^(.*)\[0\]$/.exec(info.name);
      if (array !== null) uniforms[array[1]] = uniforms[info.name];
    }
    return { program, uniforms };
  }

  private deleteProgram(program: ProgramInfo | undefined) {
    if (program !== undefined) this.gl.deleteProgram(program.program);
  }
}

const MAX_PARTICLE_AGE = 400;

function colorModeIndex(mode: FlowColorMode) {
  return mode === "fixed"
    ? 0
    : mode === "speed"
      ? 1
      : mode === "direction"
        ? 2
        : 3;
}

export function hexToUnitRGB(hex: string): [number, number, number] {
  const value = hex.replace("#", "");
  const full =
    value.length === 3 ? [...value].map((char) => char + char).join("") : value;
  const parsed = Number.parseInt(full.slice(0, 6), 16);
  if (Number.isNaN(parsed)) return [0.4, 0.3, 0.7];
  return [
    ((parsed >> 16) & 255) / 255,
    ((parsed >> 8) & 255) / 255,
    (parsed & 255) / 255,
  ];
}

// ---- shader sources ------------------------------------------------------

const QUAD_VERTEX_SHADER = `#version 300 es
precision highp float;
in vec2 a_pos;
void main() { gl_Position = vec4(2.0 * a_pos - 1.0, 0.0, 1.0); }
`;

const SCREEN_VERTEX_SHADER = `#version 300 es
precision highp float;
in vec2 a_pos;
out vec2 v_uv;
void main() {
  v_uv = a_pos;
  gl_Position = vec4(2.0 * a_pos - 1.0, 0.0, 1.0);
}
`;

const FADE_FRAGMENT_SHADER = `#version 300 es
precision highp float;
uniform sampler2D u_screen;
uniform float u_fade;
/** Which picture this is, for a new roll in each; negative not to round. */
uniform float u_roll;
in vec2 v_uv;
out vec4 outColor;
void main() {
  outColor = texture(u_screen, v_uv) * u_fade;
  if (u_roll < 0.0) return;
  // Into eight bits, up or down by chance, as often as is right on average.
  // Rounded to the nearest, a mark below ten parts in 255 would never fade.
  // One roll for all four channels keeps colour and coverage in step.
  vec2 q = gl_FragCoord.xy + 5.588238 * u_roll;
  float roll = fract(52.9829189 * fract(dot(q, vec2(0.06711056, 0.00583715))));
  outColor = floor(outColor * 255.0 + roll) / 255.0;
}
`;

/**
 * The trails onto the canvas, and a black hole's shadow and photon ring over
 * them when there is one: a disc of radius (3√3 / 2) r_s, the photon
 * sphere's capture radius, black and opaque, and a thin ring of light at its
 * edge in the palette's hottest colour.
 */
const BLIT_FRAGMENT_SHADER = `#version 300 es
precision highp float;
uniform sampler2D u_screen;
uniform vec2 u_min;
uniform vec2 u_max;
uniform float u_shadow;
uniform float u_ringWidth;
uniform vec3 u_ringColor;
uniform float u_fade;
uniform sampler2D u_along;
uniform vec2 u_texel;
in vec2 v_uv;
out vec4 outColor;
/**
 * The trails, smoothed along the flow and sharpened across it.
 *
 * A line is drawn as a staircase of pixels, and a trail as a string of dots.
 * Every trail runs along the flow, so averaging a few pixels that way joins
 * both into smooth lines without blurring one line into the next, for the
 * same small cost however many particles there are. Taking away a little of
 * what lies to either side then lifts each strand off its neighbours.
 *
 * Six reads, the four along the flow each between two pixels, so that they
 * cover what seven did. With only two of them the lines come out dotted.
 */
vec4 vtAlong() {
  vec2 way = texture(u_along, v_uv).xy;
  float far = length(way);
  // Where neighbours disagree, at a sink or a centre, there is no one way.
  if (far < 0.5) return texture(u_screen, v_uv);
  way /= far;
  vec2 on = way * u_texel;
  vec2 side = 1.5 * vec2(-way.y, way.x) * u_texel;
  vec4 line = 0.31 * (texture(u_screen, v_uv + 0.65 * on) + texture(u_screen, v_uv - 0.65 * on))
    + 0.19 * (texture(u_screen, v_uv + 2.35 * on) + texture(u_screen, v_uv - 2.35 * on));
  vec4 beside = texture(u_screen, v_uv + side) + texture(u_screen, v_uv - side);
  vec4 c = 1.4 * line - 0.2 * beside;
  c.a = clamp(c.a, 0.0, 1.0);
  return vec4(clamp(c.rgb, 0.0, c.a), c.a);
}
void main() {
  outColor = u_fade * vtAlong();
  if (u_shadow <= 0.0) return;
  float r = length(mix(u_min, u_max, v_uv)) / u_shadow;
  float hole = 1.0 - smoothstep(0.97, 1.0, r);
  outColor = mix(outColor, vec4(0.0, 0.0, 0.0, 1.0), hole);
  float g = 0.85 * exp(-pow((r - 1.0 - u_ringWidth) / u_ringWidth, 2.0));
  outColor = vec4(outColor.rgb + (1.0 - outColor.rgb) * u_ringColor * g, max(outColor.a, g));
}
`;

/**
 * Redraws the trail texture under a new view.
 *
 * Sampling outside the old view has to come out transparent rather than
 * clamped: the edge texel would otherwise smear across everything that panned
 * in from off-screen.
 */
const REPROJECT_FRAGMENT_SHADER = `#version 300 es
precision highp float;
uniform sampler2D u_screen;
uniform vec2 u_scale;
uniform vec2 u_offset;
in vec2 v_uv;
out vec4 outColor;
void main() {
  vec2 uv = u_offset + v_uv * u_scale;
  if (any(lessThan(uv, vec2(0.0))) || any(greaterThan(uv, vec2(1.0)))) {
    outColor = vec4(0.0);
    return;
  }
  outColor = texture(u_screen, uv);
}
`;

/**
 * One step for every particle: x and y where it is, z its age, w the number
 * its colour comes from — the field's strength, direction or tint there.
 *
 * The colour is measured here, once a particle, where the draw pass would
 * measure it three times (both ends of a segment, and the dot). What that buys
 * is not frame time, which on a fast GPU is spent filling pixels, but that the
 * draw reads no field, so it is one program for every field: a new field links
 * one program rather than two, and is drawing in 44 ms rather than 95 (a short
 * one, RTX 5080, 2026-12-27; frame times from scripts/perf/flow-passes.mjs).
 */
function updateFragmentShader(field: FlowField) {
  // A nonuniform seed may require 48 rejection samples. Do that only for
  // particles that die. Uniform seeding normally succeeds on its first try;
  // retain the original eager path there to avoid extra SIMD divergence.
  return `#version 300 es
precision highp float;
uniform sampler2D u_particles;
uniform vec2 u_min;
uniform vec2 u_max;
uniform float u_h;
uniform float u_seed;
uniform float u_dropRate;
uniform float u_normalize;
uniform int u_colorMode;
uniform int u_init;
uniform vec2 u_grid;
out vec4 outState;

${fieldFunctions(field)}

float vtRand(vec2 co) {
  return fract(sin(dot(co.xy, vec2(12.9898, 78.233))) * 43758.5453);
}

uniform float u_horizon;
uniform float u_margin;

/**
 * Where a particle is born: a point in the view kept with the chance the seed
 * gives there, tried up to 48 times — rejection sampling, so births follow the
 * seed's density whatever its shape. None kept is a point far outside, which
 * the next step finds escaped and tries again.
 */
vec2 vtBirth(vec2 seed, vec2 span) {
  vec2 from = u_min - u_margin * span;
  vec2 across = span * (1.0 + 2.0 * u_margin);
  for (int i = 0; i < 48; i++) {
    vec2 k = seed + vec2(float(i) * 3.17, float(i) * 1.37);
    vec2 p = vec2(vtRand(k + 1.9), vtRand(k + 8.4)) * across + from;
    if (vtRand(k + 5.3) < vtSeed(p)) return p;
  }
  return u_max + 10.0 * span;
}

vec2 vtVelocity(vec2 p) {
  vec2 v = vtField(p);
  float m = length(v);
  return mix(v, v / max(m, 1e-9), u_normalize);
}

vec2 vtStep(vec2 p) {
  // Runge and Kutta's four slopes in a loop, because the compiler copies the
  // whole field in wherever it is called: once here, not four times.
  vec2 k = vec2(0.0);
  vec2 sum = vec2(0.0);
  for (int i = 0; i < 4; i++) {
    bool outer = i == 0 || i == 3;
    k = vtVelocity(p + k * u_h * (outer ? 1.0 : 0.5));
    sum += outer ? k : 2.0 * k;
  }
  return sum * u_h / 6.0;
}

float vtColorValue(vec2 p) {
  if (u_colorMode == 0) return 0.0;
  if (u_colorMode == 3) return vtTint(p);
  // Written once for both modes: the compiler copies the whole field in
  // wherever it is called, which for a long one is what linking waits on.
  vec2 v = vtField(p);
  return u_colorMode == 1
    ? length(v)
    : fract(atan(v.y, v.x) / 6.2831853 + 1.0);
}

// PCG3D (Jarzynski & Olano, 2020), for a first scatter with no pattern in it.
vec3 vtScatter(uvec3 v) {
  v = v * 1664525u + 1013904223u;
  v.x += v.y * v.z; v.y += v.z * v.x; v.z += v.x * v.y;
  v ^= v >> 16u;
  v.x += v.y * v.z; v.y += v.z * v.x; v.z += v.x * v.y;
  return vec3(v >> 8u) / 16777216.0;
}

void main() {
  ivec2 texel = ivec2(gl_FragCoord.xy);
  if (u_init == 1) {
    // Ages spread out, so the whole field does not start again in lockstep.
    vec3 r = vtScatter(uvec3(uvec2(texel), floatBitsToUint(u_seed)));
    vec2 margin = u_margin * (u_max - u_min);
    vec2 born = ${field.seed === undefined ? "mix(u_min - margin, u_max + margin, r.xy)" : "vtBirth(97.0 * r.xy, u_max - u_min)"};
    outState = vec4(born, floor(r.z * ${MAX_PARTICLE_AGE}.0), vtColorValue(born));
    return;
  }
  vec4 state = texelFetch(u_particles, texel, 0);
  vec2 pos = u_init == 2
    ? mix(u_min, u_max, gl_FragCoord.xy / u_grid)
    : state.xy;
  float age = state.z;

  vec2 span = u_max - u_min;
  vec2 seed = (pos + gl_FragCoord.xy) * (u_seed + 0.31);
  ${field.seed === undefined ? "vec2 respawn = vtBirth(seed, span);" : ""}

  vec2 delta = vtStep(pos);
  if (u_init == 2) {
    vec2 way = delta / (u_max - u_min) * u_grid;
    float far = length(way);
    outState = vec4(far > 1e-9 && far < 1e9 ? way / far : vec2(0.0), 0.0, 0.0);
    return;
  }
  vec2 next = pos + delta;

  bool escaped = any(lessThan(next, u_min - (u_margin + 0.05) * span)) ||
                 any(greaterThan(next, u_max + (u_margin + 0.05) * span));
  bool stalled = length(delta) < 1e-9 * max(span.x, span.y);
  bool expired = age > ${MAX_PARTICLE_AGE}.0 || vtRand(seed) < u_dropRate;
  bool broken = isnan(next.x) || isnan(next.y) || isinf(next.x) || isinf(next.y);
  // Nothing comes back out of a horizon.
  bool fell = length(next) < u_horizon;

  if (escaped || stalled || expired || broken || fell) {
    next = ${field.seed === undefined ? "respawn" : "vtBirth(seed, span)"};
    age = 0.0;
  } else {
    age += 1.0;
  }
  outState = vec4(next, age, vtColorValue(next));
}
`;
}

/**
 * How much wider a fully glowing particle's sprite is than a bare one.
 *
 * Capped, because the cost of the glow is the area drawn per particle and area
 * goes as the square of this. At 1.5 a glowing particle costs about six times
 * the fill of a bare one, which a mid-range GPU absorbs at the particle counts
 * this visualizer actually runs at.
 */
const GLOW_SPREAD = 1.5;

/**
 * A number as a GLSL float literal.
 *
 * `${2}` interpolates as `2`, which GLSL rejects where a float is wanted, and
 * the failure is a shader that does not compile rather than one that looks
 * wrong — so it has to be right for every value the constant could take, not
 * just the one it has.
 */
function glslFloat(value: number) {
  return Number.isInteger(value) ? `${value}.0` : String(value);
}

const DRAW_VERTEX_SHADER = `#version 300 es
precision highp float;
uniform sampler2D u_particles;
uniform sampler2D u_previous;
uniform int u_lineMode;
uniform int u_resolution;
uniform vec2 u_min;
uniform vec2 u_max;
uniform float u_pointSize;
uniform float u_glow;
uniform float u_opacity;
uniform int u_colorMode;
uniform vec3 u_fixedColor;
uniform float u_speedScale;
uniform float u_tintScale;
out vec4 v_color;
// Whether this is the line pass, for the fragment shader: a varying, since
// an int uniform shared by both stages differs in default precision and the
// program will not link.
out float v_line;
uniform int u_previousColored;
uniform vec2 u_viewportPx;
// From the middle of a dot, 1 at its edge.
out vec2 v_at;
const vec2 ROUND[3] = vec2[3](vec2(0.0, 2.0), vec2(-1.7320508, -1.0), vec2(1.7320508, -1.0));

${PALETTE_GLSL}

void main() {
  // Dots: a triangle round each, which a GPU draws faster than the points it
  // would make two of. Lines: two vertices, the even one where the particle
  // was a step ago.
  int index = gl_VertexID / (u_lineMode == 1 ? 2 : 3);
  ivec2 texel = ivec2(index % u_resolution, index / u_resolution);
  vec4 state = texelFetch(u_particles, texel, 0);
  if (u_lineMode == 1 && gl_VertexID % 2 == 0) {
    vec4 before = texelFetch(u_previous, texel, 0);
    // A particle born this step has no segment: it would streak across the
    // picture from where it died. Nor does one that jumped further than a
    // step goes, which is the same thing seen another way.
    vec2 jump = (before.xy - state.xy) / (u_max - u_min);
    if (state.z >= 1.0 && dot(jump, jump) < 0.0025) {
      state.xy = before.xy;
      if (u_previousColored == 1) state.w = before.w;
    }
  }

  vec2 normalized = (state.xy - u_min) / (u_max - u_min);
  gl_Position = vec4(2.0 * normalized - 1.0, 0.0, 1.0);
  // The sprite grows so the halo has somewhere to go. The core keeps its own
  // size by shrinking in sprite coordinates, so raising the glow softens a
  // particle without also making it look bigger.
  if (u_lineMode == 0) {
    v_at = ROUND[gl_VertexID % 3];
    gl_Position.xy += v_at * u_pointSize * (1.0 + ${glslFloat(GLOW_SPREAD)} * u_glow) / u_viewportPx;
  }

  // vtPalette adjusts its own stops; the other two branches are colours that
  // never went through a ramp, so they are adjusted here.
  vec3 rgb;
  if (u_colorMode == 1) {
    // A ramp that saturates rather than one stretched between two measured
    // ends. Nothing has to be reduced to find the field's range — and, which
    // matters more, nothing can take the range over. A field with a pole in it
    // reaches magnitudes larger than the rest of it put together, and a ramp
    // spread to one of those leaves every ordinary particle at the bottom of
    // it. This one gives the ordinary values most of the ramp and lets the
    // poles run into its end.
    rgb = vtPalette(1.0 - exp(-state.w / u_speedScale));
  } else if (u_colorMode == 2) {
    rgb = vtAdjust(vtHueRamp(state.w));
  } else if (u_colorMode == 3) {
    rgb = vtPalette(0.5 + 0.5 * tanh(state.w / u_tintScale));
  } else {
    rgb = vtAdjust(u_fixedColor);
  }

  // Ease particles in and out so respawns do not pop.
  float fade = min(1.0, state.z / 10.0) *
               min(1.0, (${MAX_PARTICLE_AGE}.0 - state.z) / 40.0);
  float alpha = clamp(u_opacity * fade, 0.0, 1.0);
  // A segment is the thinner mark, a pixel wide, so it carries less ink.
  if (u_lineMode == 1) alpha *= 0.7;
  v_color = vec4(rgb * alpha, alpha);
  v_line = float(u_lineMode);
}
`;

const DRAW_FRAGMENT_SHADER = `#version 300 es
precision highp float;
in vec4 v_color;
in float v_line;
in vec2 v_at;
uniform float u_glow;
out vec4 outColor;
void main() {
  if (v_line > 0.5) {
    outColor = v_color;
    return;
  }
  // Distance from the sprite's centre, 0 at the middle and 1 at its edge.
  float d = length(v_at);
  if (d > 1.0) discard;
  float spread = 1.0 + ${glslFloat(GLOW_SPREAD)} * u_glow;
  // The core is the particle as it has always been drawn, kept the same size
  // on screen while the sprite around it grows.
  float core = 1.0 - smoothstep(0.7 / spread, 1.0 / spread, d);
  float halo = exp(-2.5 * d * d);
  float mask = clamp(core + u_glow * halo, 0.0, 1.0);
  outColor = v_color * mask;
}
`;
