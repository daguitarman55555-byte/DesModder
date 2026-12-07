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
  // ∇· and ∇×, divergence and curl (Rafael, 2026-12-06).
  div: String.raw`∇\cdot`,
  curl: String.raw`∇\times`,
  // The transforms as their script letters; ^-1 after one is the inverse.
  laplace: "ℒ",
  fourier: "ℱ",
  // del waits for ta: delta is δ, which Desmos's own typing never makes
  // (Rafael, 2026-12-07).
  delta: String.raw`\delta`,
};

/** Words that start with a trigger but stay letters. */
export const KEEP_AS_LETTERS: readonly string[] = [];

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
  /** Replaces the name and this key, which is not typed. */
  bracket?: Bracket;
}

/**
 * Functions Desmos knows by name that a reader writes as a symbol: the name
 * followed by ( becomes the symbol, with the cursor where the argument goes.
 * desmosNotation.ts hands the evaluator the function back.
 *
 * floor and ceil are not here: they stay Desmos's own block and are only
 * drawn as ⌊⌋ and ⌈⌉ (notationDisplay.ts). Typed as characters, a / after
 * ⌊x took ⌊x as its numerator (measured 2026-12-05).
 */
export const BRACKET_TRIGGERS: Readonly<Record<string, string>> = {
  nCr: "binom",
};

/** A name followed by (, to be replaced by its symbol. */
export interface Bracket {
  typed: string;
  name: string;
}

const words = () => [
  ...Object.keys(OPERATOR_TRIGGERS),
  ...Object.keys(BRACKET_TRIGGERS),
  ...KEEP_AS_LETTERS,
];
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
  if (key === "(" && run && BRACKET_TRIGGERS[run] !== undefined)
    return { run: "", bracket: { typed: run, name: run } };
  if (!/^[a-zA-Z]$/.test(key)) {
    // The word ends: settle what was waiting, then the key lands after it.
    return { run: "", before: run ? swapFor(run) : undefined };
  }
  if (run === null) return { run: null };
  const next = run + key;
  if (KEEP_AS_LETTERS.includes(next)) return { run: null };
  if (OPERATOR_TRIGGERS[next] !== undefined && !longer(next))
    return { run: "", after: swapFor(next) };
  // A bracket name waits for its (.
  if (BRACKET_TRIGGERS[next] !== undefined || longer(next))
    return { run: next };
  // This letter leads nowhere: settle what was waiting, the letter after.
  return { run: null, before: run ? swapFor(run) : undefined };
}

/** The field a key goes to: the focused Desmos math field. */
interface Field {
  keystroke: (key: string) => void;
  typedText: (text: string) => void;
  write: (latex: string) => void;
}

/**
 * The field being typed in now, looked up at the moment of use; or `where`,
 * the field a word was typed in, once the focus has left it.
 */
function focusedField(where?: Element | null): Field | null {
  const el = where ?? document.activeElement?.closest(".dcg-math-field");
  return el
    ? (window.Desmos.MathQuill.getApiInstanceForElement(el) as Field | null)
    : null;
}

/** The name goes, and its symbol comes with the cursor inside it. */
function applyBracket(b: Bracket) {
  const field = focusedField();
  if (!field) return;
  for (const _ of b.typed) field.keystroke("Backspace");
  const symbol = BRACKET_TRIGGERS[b.name];
  if (symbol === "binom") {
    field.write(String.raw`\binom{}{}`);
    // From after the binomial into its top slot.
    field.keystroke("Left");
    field.keystroke("Up");
  }
}

/** Swap in the field being typed in now, or in `where`. */
function apply(s: Swap, where?: Element | null) {
  const field = focusedField(where);
  if (!field) return;
  for (const _ of s.typed) field.keystroke("Backspace");
  // Written, not typed: typing \cdot would give a backslash and letters.
  field.write(s.symbol);
  if (s.rest) field.typedText(s.rest);
}

/**
 * Watches typing in the page's math fields. Returns the function that stops
 * it. Listens in the capture phase, so a swap lands before MathQuill
 * handles the key that follows the word.
 *
 * `commit` tells Desmos what a row now holds, given the row's expression id
 * and LaTeX. A swap made through the field's API reaches Desmos's model only
 * with the next real key (measured 2026-12-05), so one made as the focus
 * leaves the row, with no key to follow, is committed this way.
 */
export function watchOperatorTyping(
  root: Document = document,
  commit?: (id: string, latex: string) => void
): () => void {
  let run: Run = "";
  /** The field the word is being typed in. */
  let where: Element | null = null;
  let pending: Swap | undefined;
  let timer: ReturnType<typeof setTimeout> | undefined;
  /** Whether the last thing done in the field was a swap. */
  let swapped = false;
  const settle = () => {
    clearTimeout(timer);
    const s = pending;
    pending = undefined;
    if (s) {
      apply(s);
      swapped = true;
    }
  };
  /** Tells Desmos what the field `el` now holds. */
  const commitField = (el: Element | null) => {
    const id = el?.closest(".dcg-expressionitem")?.getAttribute("expr-id");
    const latex = (
      focusedField(el) as (Field & { latex?: () => string }) | null
    )?.latex?.();
    if (commit && id && latex !== undefined)
      setTimeout(() => commit(id, latex), 0);
  };
  const reset = () => {
    settle();
    // A word still waiting, as delt waits to see whether delta comes, is
    // finished by leaving the row: swapped in the row it was typed in, as
    // the focus may already have gone (the graph paper takes it on
    // pointerdown, before any mousedown).
    const waiting = run ? swapFor(run) : undefined;
    if (waiting && where?.isConnected) {
      apply(waiting, where);
      // After Desmos has handled the click or blur that ended the word.
      commitField(where);
    }
    run = "";
    where = null;
  };
  const onKey = (e: KeyboardEvent) => {
    settle();
    const afterSwap = swapped;
    swapped = false;
    const inField = (e.target as Element | null)?.closest?.(".dcg-math-field");
    if (!inField || e.ctrlKey || e.metaKey || e.altKey) {
      run = "";
      return;
    }
    where = inField;
    if (e.key === "Shift") return;
    const s = step(run, e.key);
    ({ run } = s);
    if (s.bracket) {
      // The ( is not typed: the symbol stands for it and its partner.
      e.preventDefault();
      e.stopPropagation();
      applyBracket(s.bracket);
      return;
    }
    if (s.before) apply(s.before);
    // A space after a swapped word is MathQuill's "\ " in the row, and
    // ∂ f/… would then put only the f on the fraction's top: not typed.
    if (e.key === " " && (afterSwap || s.before)) {
      e.preventDefault();
      e.stopPropagation();
      return;
    }
    if (s.after) {
      // After MathQuill has inserted this letter.
      pending = s.after;
      // A word that ends the row, as delta often does, has no next key to
      // carry its swap to Desmos: the pause commits it.
      const at = where;
      timer = setTimeout(() => {
        settle();
        commitField(at);
      }, 30);
    }
  };
  root.addEventListener("keydown", onKey, true);
  // Moving to another row, by click, Tab, arrows or code, starts a new word.
  root.addEventListener("pointerdown", reset, true);
  root.addEventListener("mousedown", reset, true);
  root.addEventListener("focusin", reset, true);
  root.addEventListener("focusout", reset, true);
  return () => {
    clearTimeout(timer);
    root.removeEventListener("keydown", onKey, true);
    root.removeEventListener("pointerdown", reset, true);
    root.removeEventListener("mousedown", reset, true);
    root.removeEventListener("focusin", reset, true);
    root.removeEventListener("focusout", reset, true);
  };
}
