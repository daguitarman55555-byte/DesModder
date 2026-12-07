/**
 * What Desmos's 2D grapher draws, and in what order.
 *
 * The grapher draws a statement only if its id is in the draw order the
 * expression list sets (grapher2d.setDrawLayers): a statement the plugin
 * hands the evaluator that is not a row is evaluated, and has a sketch, but
 * is never drawn (measured on desmos.com 2026-12-06: y = −x + 1 added as a
 * statement drew once its id joined the draw order). So the draw order the
 * list sets is wrapped:
 *
 * - the plugin's own drawings join it, the bent plane under every row and
 *   the rest over;
 * - rows a matrix has moved leave it: their moved copies are drawn instead.
 *   Leaving the draw order changes nothing the evaluator sees, unlike
 *   shouldGraph false, which made Desmos read y = 1 as a definition of y and
 *   give the row a slider.
 */
interface DrawLayer {
  layer: number;
  drawOrder: string[];
  drawSet: Set<string>;
  [key: string]: unknown;
}
interface Grapher {
  setDrawLayers: (layers: DrawLayer[]) => void;
  getDrawLayers: () => DrawLayer[];
}

export class DrawOrder {
  private readonly original: Grapher["setDrawLayers"];
  private readonly wrapped: Grapher["setDrawLayers"];
  /** The draw order as the list last set it. */
  private raw: DrawLayer[];
  private under: string[] = [];
  private over: string[] = [];
  private hidden = new Set<string>();
  private key = "";

  constructor(private readonly grapher: Grapher) {
    this.raw = grapher.getDrawLayers();
    this.original = grapher.setDrawLayers;
    this.wrapped = (layers) => {
      this.raw = layers;
      this.original.call(grapher, this.adjust(layers));
    };
    grapher.setDrawLayers = this.wrapped;
  }

  private adjust(layers: DrawLayer[]): DrawLayer[] {
    if (!this.under.length && !this.over.length && !this.hidden.size)
      return layers;
    const keep = (id: string) => !this.hidden.has(id);
    const out = layers.map((l) => ({
      ...l,
      drawOrder: l.drawOrder.filter(keep),
      drawSet: new Set([...l.drawSet].filter(keep)),
    }));
    if (!out.length) out.push({ layer: 0, drawOrder: [], drawSet: new Set() });
    const [first] = out;
    first.drawOrder = [...this.under, ...first.drawOrder];
    const last = out[out.length - 1];
    last.drawOrder = [...last.drawOrder, ...this.over];
    first.drawSet = new Set([...first.drawSet, ...this.under]);
    last.drawSet = new Set([...last.drawSet, ...this.over]);
    return out;
  }

  /** The plugin's drawings, under and over the rows, and rows not drawn. */
  set(under: string[], over: string[], hidden: Set<string>) {
    const key = JSON.stringify([under, over, [...hidden]]);
    if (key === this.key) return;
    this.key = key;
    this.under = under;
    this.over = over;
    this.hidden = hidden;
    this.original.call(this.grapher, this.adjust(this.raw));
  }

  stop() {
    if (this.grapher.setDrawLayers === this.wrapped)
      this.grapher.setDrawLayers = this.original;
    this.original.call(this.grapher, this.raw);
  }
}
