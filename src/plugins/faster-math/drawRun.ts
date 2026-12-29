/**
 * Drawing a list of straight lines. Desmos sets up and strokes every curve on
 * its own. In a list they nearly all look alike, so here the first is drawn by
 * Desmos, and the rest reuse the pen it set up, many lines to a stroke.
 */

/** Lines given to the graphics card at once. More gains nothing. */
const TOGETHER = 64;
const FEWEST = 32;

interface Pen extends CanvasRenderingContext2D {
  desmos_batching?: boolean;
}

interface LineBranch {
  branchMode: number;
  segments: number[][];
  color: unknown;
  style: unknown;
  lineWidth?: number;
  lineOpacity?: number;
  operator?: string;
  listIndex?: number;
}

interface Sketch {
  id: string;
  branches: LineBranch[];
  getCurveDisplayColor: (color: unknown, settings: unknown) => string;
}

export interface DrawContext {
  ctx: Pen;
  projection: {
    settings: unknown;
    screen: { width: number; height: number };
    mathToPixels: { mapX: (x: number) => number; mapY: (y: number) => number };
  };
}

interface Clickable {
  shouldDrawHovered: (c: DrawContext, id: string, i?: number) => boolean;
  shouldDrawPressed: (id: string, i?: number) => boolean;
}

/** Curve kinds drawn as they are: x of y, y of x, and parametric. */
const X_OF_Y = 1;
const PLAIN = new Set([X_OF_Y, 2, 5]);

const KNOWN = new Set(
  "segments resolved branchMode color style lineWidth lineOpacity listIndex operator poi compiled boundingBox".split(
    " "
  )
);

function alike(a: LineBranch, b: LineBranch) {
  return (
    a.branchMode === b.branchMode &&
    a.style === b.style &&
    a.lineOpacity === b.lineOpacity &&
    a.operator === b.operator
  );
}

function canShare(sketch: Sketch, clickable: Clickable, context: DrawContext) {
  const { branches, id } = sketch;
  const [first] = branches;
  if (branches.length < FEWEST || !PLAIN.has(first.branchMode)) return false;
  if (first.operator !== "=" || !(first.lineWidth! > 0)) return false;
  // Writing an SVG file has to name every curve, and dashes are measured
  // along each one.
  if ("_dcgSaveClassName" in context.ctx || first.style !== "SOLID")
    return false;
  for (const b of branches) {
    if (!alike(first, b)) return false;
    for (const key in b) if (!KNOWN.has(key)) return false;
    if (clickable.shouldDrawHovered(context, id, b.listIndex)) return false;
    if (clickable.shouldDrawPressed(id, b.listIndex)) return false;
  }
  return true;
}

/**
 * Called when Desmos has just drawn `drawn`. If that was the first of many
 * alike, draw the others and answer true. `stroke` is Desmos's own way to
 * draw one, for anything that is not a plain line inside the screen.
 */
export function drawRest(
  sketch: Sketch,
  drawn: LineBranch,
  context: DrawContext,
  clickable: Clickable,
  stroke: (segment: number[]) => void
): boolean {
  const { branches } = sketch;
  if (drawn !== branches[0] || !canShare(sketch, clickable, context))
    return false;
  const { ctx, projection } = context;
  const { settings, screen, mathToPixels } = projection;
  // A line one pixel wide is moved onto whole pixels, which Desmos can do.
  const scale = ctx.lineWidth / drawn.lineWidth!;
  const swap = drawn.branchMode === X_OF_Y;
  // See-through lines must darken where they cross, so they stay separate.
  const together = ctx.globalAlpha === 1 ? TOGETHER : 1;
  let { color, lineWidth } = drawn;
  let plain = ctx.lineWidth !== 1;
  let waiting = 0;
  const finish = () => {
    if (waiting > 0) ctx.stroke();
    waiting = 0;
  };
  const inside = (x: number, y: number) =>
    x >= 0 && y >= 0 && x <= screen.width && y <= screen.height;

  for (let i = 1; i < branches.length; i++) {
    const b = branches[i];
    if (b.color !== color || b.lineWidth !== lineWidth) {
      finish();
      ({ color, lineWidth } = b);
      ctx.strokeStyle = sketch.getCurveDisplayColor(b.color, settings);
      ctx.lineWidth = lineWidth! * scale;
      plain = ctx.lineWidth !== 1;
    }
    if (!(lineWidth! > 0 && lineWidth! < Infinity)) continue;
    for (const s of b.segments) {
      if (plain && s.length === 4) {
        const x0 = mathToPixels.mapX(swap ? s[1] : s[0]);
        const y0 = mathToPixels.mapY(swap ? s[0] : s[1]);
        const x1 = mathToPixels.mapX(swap ? s[3] : s[2]);
        const y1 = mathToPixels.mapY(swap ? s[2] : s[3]);
        if (inside(x0, y0) && inside(x1, y1) && (x0 !== x1 || y0 !== y1)) {
          if (waiting === 0) ctx.beginPath();
          ctx.moveTo(x0, y0);
          ctx.lineTo(x1, y1);
          if (++waiting >= together) finish();
          continue;
        }
      }
      finish();
      stroke(s);
    }
  }
  finish();
  return true;
}
