/**
 * Whether every row of the list is nothing to a plugin, by its `isPlainRow`.
 * It reads the calculator's own models: `getExpressions` copies out every row
 * first, which on a long list is most of what reading it costs.
 */
export function everyRowIs(
  isPlainRow: (latex: string) => boolean,
  controller: { getAllItemModels: () => readonly object[] }
) {
  return controller.getAllItemModels().every((item) => {
    const { type, latex } = item as { type?: string; latex?: unknown };
    return (
      type !== "expression" || typeof latex !== "string" || isPlainRow(latex)
    );
  });
}

/**
 * A named list of numbers and nothing else: a traced curve's points, new and
 * thousands long at each frame. No plugin has anything to read in one, so it
 * is known without parsing, and not kept either.
 */
export function isNumberList(latex: string) {
  return /^[a-zA-Z](?:_\{[a-zA-Z0-9]+\})?=\\left\[(?:[-\d.,]|\\frac\{0\}\{0\})*\\right\]$/.test(
    latex
  );
}

/** The signature of a list `everyRowIs` nothing in: all such lists are one. */
export const NOTHING_TO_READ = "nothing";

/**
 * What a pure function of a row's text gave for it, kept.
 *
 * The rows are read again at every change to the list, which while a slider
 * is dragged is every frame, and a frame changes one or two rows of what may
 * be hundreds. A graph of 367 rows, none of them an ODE or a vector, was half
 * as fast to drag with these plugins on (2026-12-21): all of it was parsing
 * the same text again.
 *
 * Only for answers nobody changes: strings and booleans, or arrays read and
 * dropped. The same object is handed out every time.
 */
export function rememberByText<T>(work: (text: string) => T, limit = 5000) {
  const known = new Map<string, T>();
  return (text: string): T => {
    const had = known.get(text);
    if (had !== undefined || known.has(text)) return had as T;
    const value = work(text);
    // A slider's row is a new text at every step. Starting over is rare, and
    // costs one full read.
    if (known.size >= limit) known.clear();
    known.set(text, value);
    return value;
  };
}
