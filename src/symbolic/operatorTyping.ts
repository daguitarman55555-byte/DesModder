/**
 * Typing ∇ and ∂ in Desmos's own rows, by name.
 *
 * Desmos pastes both symbols but has no way to type them: its MathQuill has
 * no `\nabla` or `\partial` command, so they cannot be added to
 * `autoCommands` as Ei's name was ("Invalid auto-command", measured
 * 2026-12-05). What a paste puts in a row is the character itself: the row
 * holds `∇f`, which survives editing and save and reload, and Desmos reports
 * "Sorry, I don't understand the '∇' symbol" until a plugin reads the row.
 *
 * So this watches the letters typed in a row, and when they spell a trigger
 * word it deletes them and types the character through the field's own API,
 * leaving exactly what a paste would.
 *
 * - A trigger counts only as a whole word: the `par` in `spare` stays.
 * - A trigger that starts a longer one waits for the next key: `par` waits
 *   to see whether `partial` is coming. When the word ends, the longest
 *   trigger it starts with is swapped and the letters after it kept, so
 *   `delt` becomes ∂t.
 * - Words in KEEP stay letters, even though they start with a trigger.
 * - A finished trigger is swapped before the next key is handled, so a busy
 *   page cannot slip keys in between the word and its swap.
 */

export const OPERATOR_TRIGGERS: Readonly<Record<string, string>> = {
  nabla: "∇",
  grad: "∇",
  partial: "∂",
  del: "∂",
  par: "∂",
};

/** Words that start with a trigger but stay letters. */
export const KEEP_AS_LETTERS: readonly string[] = ["delta"];

/**
 * Letters typed since the word began, while they can still become a
 * trigger; `null` once they cannot, until a non-letter ends the word.
 */
export type Run = string | null;

/** Replace the last `typed.length` letters with `symbol` + `rest`. */
export interface Swap {
  typed: string;
  symbol: string;
  rest: string;
}

export interface Step {
  run: Run;
  /** Swapped before this key is handled. */
  before?: Swap;
  /** Swapped after this key is handled: at the next key, or a pause. */
  after?: Swap;
}

const words = () => [...Object.keys(OPERATOR_TRIGGERS), ...KEEP_AS_LETTERS];
const longer = (run: string) =>
  words().some((w) => w.length > run.length && w.startsWith(run));

/** The swap for letters that end here: the longest trigger they start with. */
export function swapFor(typed: string): Swap | undefined {
  const [t] = Object.keys(OPERATOR_TRIGGERS)
    .filter((w) => typed.startsWith(w))
    .sort((a, b) => b.length - a.length);
  if (t === undefined) return undefined;
  return { typed, symbol: OPERATOR_TRIGGERS[t], rest: typed.slice(t.length) };
}

/** What a key does to the word being typed. `key` is KeyboardEvent.key. */
export function step(run: Run, key: string): Step {
  if (!/^[a-zA-Z]$/.test(key)) {
    // The word ends: settle what was waiting, then the key lands after it.
    return { run: "", before: run ? swapFor(run) : undefined };
  }
  if (run === null) return { run: null };
  const next = run + key;
  if (KEEP_AS_LETTERS.includes(next)) return { run: null };
  if (OPERATOR_TRIGGERS[next] !== undefined && !longer(next))
    return { run: "", after: swapFor(next) };
  if (longer(next)) return { run: next };
  // This letter leads nowhere: settle what was waiting, the letter after.
  return { run: null, before: run ? swapFor(run) : undefined };
}

/** The field a key goes to: the focused Desmos math field. */
interface Field {
  keystroke: (key: string) => void;
  typedText: (text: string) => void;
}

/** Swap in the field being typed in now, looked up at the moment of use. */
function apply(s: Swap) {
  const el = document.activeElement?.closest(".dcg-math-field");
  const field = el
    ? (window.Desmos.MathQuill.getApiInstanceForElement(el) as Field | null)
    : null;
  if (!field) return;
  for (const _ of s.typed) field.keystroke("Backspace");
  field.typedText(s.symbol + s.rest);
}

/**
 * Watches typing in the page's math fields. Returns the function that stops
 * it. Listens in the capture phase, so a swap lands before MathQuill
 * handles the key that follows the word.
 */
export function watchOperatorTyping(root: Document = document): () => void {
  let run: Run = "";
  let pending: Swap | undefined;
  let timer: ReturnType<typeof setTimeout> | undefined;
  const settle = () => {
    clearTimeout(timer);
    const s = pending;
    pending = undefined;
    if (s) apply(s);
  };
  const reset = () => {
    settle();
    run = "";
  };
  const onKey = (e: KeyboardEvent) => {
    settle();
    const inField = (e.target as Element | null)?.closest?.(".dcg-math-field");
    if (!inField || e.ctrlKey || e.metaKey || e.altKey) {
      run = "";
      return;
    }
    if (e.key === "Shift") return;
    const s = step(run, e.key);
    ({ run } = s);
    if (s.before) apply(s.before);
    if (s.after) {
      // After MathQuill has inserted this letter.
      pending = s.after;
      timer = setTimeout(settle, 30);
    }
  };
  root.addEventListener("keydown", onKey, true);
  // Moving to another row, by click, Tab, arrows or code, starts a new word.
  root.addEventListener("mousedown", reset, true);
  root.addEventListener("focusin", reset, true);
  return () => {
    clearTimeout(timer);
    root.removeEventListener("keydown", onKey, true);
    root.removeEventListener("mousedown", reset, true);
    root.removeEventListener("focusin", reset, true);
  };
}
