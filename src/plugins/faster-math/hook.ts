import { optimizeLoops } from "./optimizeLoops";

/**
 * What Desmos's compile step calls (see faster-math.replacements) with the
 * whole text of a compiled function. Undefined means nothing to improve.
 */
export function fasterLoops(source: string): string | undefined {
  try {
    const { outside, source: inner } = optimizeLoops(source);
    return outside === "" ? undefined : outside + inner;
  } catch {
    // Desmos's own loop is always right, so a fault here costs only speed.
    return undefined;
  }
}
