import { match, matchAny } from "./morph.js";

/**
 * Desmos's own curves, drawn where the water shown now has them.
 *
 * The solver works ahead of the screen, so water meets a curve that moves a
 * few frames after Desmos has it there. Drawn both ways there were two curves,
 * one behind the other. So nothing is drawn over Desmos's: while a curve
 * moves, Desmos is handed the points it had in the frame the water is at.
 */
interface Sketch {
  branches?: unknown;
}
interface Line {
  branchMode: number;
  segments: readonly number[][];
}
type Sketches = Record<string, Sketch | undefined>;
type Redraw = (context: unknown, sketches: Sketches, ...rest: any[]) => void;
interface Grapher {
  graphSketches?: Sketches;
  graphsLayer?: { redrawToCtx?: Redraw };
  redrawAllLayers?: () => void;
  redrawAllLayersSynchronously?: () => void;
}

/** Desmos's branchMode of a region's outline, which goes round. */
const OUTLINE = 7;
/** The least of a frame that a curve is drawn between two places for. */
const FINEST = 0.02;

/** A branch, and where each of its points is in one frame and in the next. */
type Going = [Line, [number[], number[]][]];

/** The way of a curve from one frame to the next, where it has one. */
function between(from: unknown, to: unknown, close: number) {
  if (from === to || !Array.isArray(from) || !Array.isArray(to))
    return undefined;
  if (from.length !== to.length) return undefined;
  // Of a region the edges are all there, however far it went. Another curve may
  // have been cut elsewhere by the edge of the paper.
  const whole = to.some((b: Line) => b.branchMode === OUTLINE);
  const pairs = whole ? matchAny : match;
  const out: Going[] = [];
  for (let k = 0; k < to.length; k++) {
    const [a, b] = [from[k], to[k]] as [Line, Line];
    if (
      a.branchMode !== b.branchMode ||
      a.segments?.length !== b.segments?.length
    )
      return undefined;
    const ways: Going[1] = [];
    for (let m = 0; m < b.segments.length; m++) {
      const [p, q] = [a.segments[m], b.segments[m]];
      if (p.length < 4 || q.length < 4) return undefined;
      const way = pairs(p, q, b.branchMode === OUTLINE, close);
      if (!way) return undefined;
      ways.push(way as [number[], number[]]);
    }
    out.push([b, ways]);
  }
  return out;
}

const partOf = (going: Going[], mix: number) =>
  going.map(([branch, ways]) => ({
    ...branch,
    segments: ways.map(([p, q]) => p.map((x, n) => x + mix * (q[n] - x))),
  }));

/** More frames than the solver is ever ahead. */
const MOST = 240;

export class HeldCurves {
  private readonly past = new Map<number, Map<string, unknown>>();
  private newest = -1;
  private held?: Map<string, unknown>;
  private at?: number;
  /** How each curve goes from this frame to the next. */
  private way = { last: -1, going: new Map<string, Going[] | undefined>() };
  private layer?: { redrawToCtx?: Redraw };

  constructor(private readonly grapher: () => unknown) {}

  /** Notes what is drawn now, under the number its shapes went out with. */
  note(number: number) {
    const now = new Map<string, unknown>();
    const { graphSketches = {} } = this.now;
    for (const id in graphSketches) now.set(id, graphSketches[id]?.branches);
    this.past.set(number, now);
    this.newest = number;
    for (const old of this.past.keys())
      if (old <= number - MOST) this.past.delete(old);
  }

  /**
   * Has Desmos draw what went out with this number; between two, what lies
   * between them, or the fastest curves are half a frame's way off the water.
   * `close` is how far a point may go in a frame, in the graph's units. True
   * where that is new.
   */
  show(number: number | undefined, close = 0): boolean {
    let next: Map<string, unknown> | undefined;
    let at: number | undefined;
    if (number !== undefined) {
      at = Math.min(number, this.newest);
      const last = Math.floor(at + FINEST);
      if (at - last < FINEST) at = last;
      if (at !== this.newest) next = this.past.get(Math.round(at));
      if (next && at === this.at) return false;
      if (next && at !== last) next = this.blend(next, last, at - last, close);
      for (const old of this.past.keys()) if (old < last) this.past.delete(old);
    }
    this.at = next && at;
    if (next === this.held) return false;
    this.held = next;
    this.attach();
    // In this frame, or the curve is one behind the water again.
    const { now } = this;
    if (now.redrawAllLayersSynchronously) now.redrawAllLayersSynchronously();
    else now.redrawAllLayers?.();
    return true;
  }

  /** Each curve between two frames where it can be, else in the nearer. */
  private blend(
    nearer: Map<string, unknown>,
    last: number,
    mix: number,
    close: number
  ) {
    const from = this.past.get(last);
    const to = this.past.get(last + 1);
    if (!from || !to) return nearer;
    if (this.way.last !== last) {
      const going = new Map<string, Going[] | undefined>();
      for (const [id, branches] of to)
        going.set(id, between(from.get(id), branches, close));
      this.way = { last, going };
    }
    if (![...this.way.going.values()].some((going) => going)) return nearer;
    const out = new Map(nearer);
    for (const [id, going] of this.way.going)
      if (going) out.set(id, partOf(going, mix));
    return out;
  }

  /** Desmos's curves are where Desmos has them again. */
  release() {
    this.past.clear();
    this.way = { last: -1, going: new Map() };
    this.newest = -1;
    this.show(undefined);
  }

  detach() {
    this.release();
    // Desmos's own is on its prototype.
    if (this.layer) Reflect.deleteProperty(this.layer, "redrawToCtx");
    this.layer = undefined;
  }

  private get now() {
    return (this.grapher() ?? {}) as Grapher;
  }

  private attach() {
    const { graphsLayer: layer } = this.now;
    if (!layer?.redrawToCtx || layer === this.layer) return;
    const plain = layer.redrawToCtx;
    this.layer = layer;
    layer.redrawToCtx = (context, sketches, ...rest) => {
      plain.call(layer, context, this.swap(sketches), ...rest);
    };
  }

  /** The sketches as they are, their colours too, with the points held. */
  private swap(sketches: Sketches): Sketches {
    if (!this.held) return sketches;
    const out = { ...sketches };
    for (const [id, branches] of this.held) {
      const sketch = sketches[id];
      if (!sketch || !branches || sketch.branches === branches) continue;
      out[id] = Object.assign(
        Object.create(Object.getPrototypeOf(sketch) as object) as Sketch,
        sketch,
        { branches }
      );
    }
    return out;
  }
}
