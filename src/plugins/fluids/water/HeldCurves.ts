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
type Sketches = Record<string, Sketch | undefined>;
type Redraw = (context: unknown, sketches: Sketches, ...rest: any[]) => void;
interface Grapher {
  graphSketches?: Sketches;
  graphsLayer?: { redrawToCtx?: Redraw };
  redrawAllLayers?: () => void;
  redrawAllLayersSynchronously?: () => void;
}

/** More frames than the solver is ever ahead. */
const MOST = 240;

export class HeldCurves {
  private readonly past = new Map<number, Map<string, unknown>>();
  private newest = -1;
  private held?: Map<string, unknown>;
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

  /** Has Desmos draw what went out with this number. True where that is new. */
  show(number: number | undefined): boolean {
    let next: Map<string, unknown> | undefined;
    if (number !== undefined) {
      const at = Math.min(Math.round(number), this.newest);
      next = at === this.newest ? undefined : this.past.get(at);
      for (const old of this.past.keys()) if (old < at) this.past.delete(old);
    }
    if (next === this.held) return false;
    this.held = next;
    this.attach();
    // In this frame, or the curve is one behind the water again.
    const { now } = this;
    if (now.redrawAllLayersSynchronously) now.redrawAllLayersSynchronously();
    else now.redrawAllLayers?.();
    return true;
  }

  /** Desmos's curves are where Desmos has them again. */
  release() {
    this.past.clear();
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
