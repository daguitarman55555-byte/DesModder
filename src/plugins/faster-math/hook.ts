import { eachCurve } from "./curveLists";
import { addPoint, rememberLast } from "./curvePoints";
import { drawRest } from "./drawRun";
import type { Compiled } from "./desmosChunk";
import { packGraphs, unpackGraphs } from "./packBranches";
import { PlacedCurve } from "./placedCurve";
import { optimizeLoops } from "./optimizeLoops";

/**
 * Called by Desmos's compile step with the whole text of a compiled function.
 * Undefined means nothing to improve.
 */
function loops(source: string): string | undefined {
  try {
    const { outside, source: inner } = optimizeLoops(source);
    return outside === "" ? undefined : outside + inner;
  } catch {
    // Desmos's own loop is always right, so a fault here costs only speed.
    return undefined;
  }
}

/** Give `curve` a function that is compiled the first time it is read. */
function lazyFunction(
  curve: Compiled | PlacedCurve,
  compile: (curve: Omit<Compiled, "fn">) => Compiled["fn"]
) {
  if (curve instanceof PlacedCurve) {
    curve.make = compile;
    return;
  }
  let made: Compiled["fn"] | undefined;
  Object.defineProperty(curve, "fn", {
    configurable: true,
    enumerable: true,
    get: () => (made ??= compile(curve)),
    set: (f) => {
      made = f;
    },
  });
}

/**
 * What the replacements in faster-math.replacements call, both in the page
 * and in Desmos's worker. When it is missing, Desmos behaves as it always did.
 */
export const faster = {
  loops,
  eachCurve,
  lazyFunction,
  packGraphs,
  unpackGraphs,
  drawRest,
  addPoint,
  rememberLast,
  /** Whether each list holds a fraction. Desmos never changes a list. */
  knownFractions: new WeakMap<object, boolean>(),
  /** The pen settings Desmos last drew a curve with. */
  lastStroke: undefined as unknown,
  /** Desmos stops at 10,000. A million numbers take 8 MB. */
  maxList: 1_000_000,
};
