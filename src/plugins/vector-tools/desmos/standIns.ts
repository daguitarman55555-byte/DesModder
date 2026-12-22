/**
 * Which rows of a loaded preset the calculator need not work out now, and
 * what it is handed for them instead (`NativeSwitch`).
 *
 * Desmos works a row out again whenever something it reads moves, shown or
 * not, switched on or not: with the electric charges, 625 hidden arrows and
 * ten switched-off ones were most of what each frame of a drag cost
 * (measured 2026-12-22). Each stand-in means what the row means as things
 * are: what is switched off is undefined, and what is hidden is not seen.
 */
import { NATIVE_ON } from "../../../field-rendering/gallery/native-charge-lines";
import type { StandIns } from "./nativeSwitch";

export interface GraphRow {
  id: string;
  latex: string;
}

/** `R_{E1vt}=\left\{s_{parts}=1:…`, an arrow that is switched off. */
const SWITCHED_VECTOR = /^(R_\{[a-zA-Z0-9]+\}=)\\left\\\{(s_\{[a-zA-Z]+\})=1:/;
/** `…\left\{s_{equi}=1\right\}`, a drawing that is. */
const SWITCHED_DRAWING = /\\left\\\{(s_\{[a-zA-Z]+\})=1\\right\\\}/;
const DEFINITION = /^\\?[a-zA-Z]+(?:_\{[a-zA-Z0-9]+\})?(?:\\left\([^=]*\))?=/;

export function standInsFor(
  rows: readonly GraphRow[],
  graph: {
    /** The start of every scene row's id. */
    scene: string;
    /** A slider's value, by its name in LaTeX. */
    slider: (name: string) => number | undefined;
    /**
     * The preset's own Desmos arrows, if their folder is hidden, and how
     * every name they define starts.
     */
    hiddenArrows?: { namespace: string; symbols: string };
    is3d: boolean;
  }
): StandIns {
  const out = new Map<string, string>([
    // The charges' lines are traced here, finer than the graph's own.
    [graph.scene + NATIVE_ON.key, NATIVE_ON.off],
    [graph.scene + NATIVE_ON.drawn, ""],
  ]);
  if (graph.is3d) return out;
  if (graph.hiddenArrows !== undefined) {
    const { namespace, symbols } = graph.hiddenArrows;
    const count = rows.find((row) => row.id === `${namespace}_n_arrows`);
    const name = count?.latex.split("=")[0];
    // A row of the user's that reads the arrows wants all of them.
    if (
      count !== undefined &&
      name !== undefined &&
      !rows.some(
        ({ id, latex }) =>
          !id.startsWith(`${namespace}_`) &&
          (latex.includes(symbols) || latex.includes(name))
      )
    )
      out.set(count.id, `${name}=2`);
  }
  for (const row of rows) {
    if (!row.id.startsWith(graph.scene)) continue;
    const vector = SWITCHED_VECTOR.exec(row.latex);
    if (vector !== null) {
      if (graph.slider(vector[2]) === 0)
        out.set(
          row.id,
          String.raw`${vector[1]}\left(\frac{0}{0},\frac{0}{0}\right)`
        );
      continue;
    }
    const drawing = SWITCHED_DRAWING.exec(row.latex);
    if (
      drawing !== null &&
      !DEFINITION.test(row.latex) &&
      graph.slider(drawing[1]) === 0
    )
      out.set(row.id, "");
  }
  return out;
}
