/**
 * Typing where a limit goes, in lim's subscript.
 *
 * lim is a typed name (li then m), and _ opens its subscript, but Desmos's
 * subscripts take letters and digits only: a - or + typed there leaves the
 * subscript, so lim_x->0 came out as lim_x →0 with the arrow outside, and
 * ∞ and π are never made from their names (measured 2026-12-07). Written
 * through the field's API, anything stays in the subscript, and the keys
 * after it land there too until → is pressed. So inside lim's subscript:
 *
 * - `->` is →, written;
 * - `-` straight after → is a minus sign: x → −∞;
 * - `+` or `-` after where it goes is the side: 0⁺, 0⁻;
 * - `inf` (as in infty, infinity) is ∞, and `pi` is π.
 */

interface Field {
  typedText: (text: string) => void;
  keystroke: (key: string) => void;
  write: (latex: string) => void;
  latex: () => string;
}

function fieldOf(el: Element): Field | null {
  const at = el.closest(".dcg-math-field");
  return at
    ? (window.Desmos.MathQuill.getApiInstanceForElement(at) as Field | null)
    : null;
}

/** The subscript the cursor is in, when it is lim's; else undefined. */
export function limSubscript(root: Document = document): Element | undefined {
  const cursor = root.querySelector(".dcg-mq-focused .dcg-mq-cursor");
  const sub = cursor?.parentElement;
  if (!sub?.classList.contains("dcg-mq-sub")) return undefined;
  const supsub = sub.parentElement;
  if (!supsub?.classList.contains("dcg-mq-supsub")) return undefined;
  // The operator name's letters, read back from the subscript's left.
  let name = "";
  for (
    let n = supsub.previousElementSibling;
    n?.classList.contains("dcg-mq-operator-name");
    n = n.previousElementSibling
  )
    name = (n.textContent ?? "") + name;
  return name.endsWith("lim") ? sub : undefined;
}

/**
 * How many parts sit between a lim (with its subscript) and the cursor,
 * when a / typed now would take the lim into its numerator; else undefined.
 *
 * MathQuill's / takes everything back to the last operator, and lim is
 * letters to it: lim_{x→∞}1/x came out as (lim 1)/x (measured 2026-12-07).
 */
export function partsAfterLim(root: Document = document): number | undefined {
  const cursor = root.querySelector(".dcg-mq-focused .dcg-mq-cursor");
  if (!cursor) return undefined;
  let count = 0;
  for (
    let n = cursor.previousElementSibling;
    n;
    n = n.previousElementSibling, count++
  ) {
    if (n.classList.contains("dcg-mq-binary-operator")) return undefined;
    if (
      n.classList.contains("dcg-mq-supsub") &&
      n.classList.contains("dcg-mq-after-operator-name")
    ) {
      let name = "";
      for (
        let m = n.previousElementSibling;
        m?.classList.contains("dcg-mq-operator-name");
        m = m.previousElementSibling
      )
        name = (m.textContent ?? "") + name;
      return name.endsWith("lim") && count > 0 ? count : undefined;
    }
  }
  return undefined;
}

/** What is left of the cursor in the subscript, as the reader sees it. */
function before(sub: Element): string {
  let text = "";
  for (const n of sub.children) {
    if (n.classList.contains("dcg-mq-cursor")) break;
    text += n.textContent ?? "";
  }
  return text.replace(/\s/g, "");
}

/**
 * Watches typing in lim's subscripts. `commit` tells Desmos what a row now
 * holds, as for operator typing: an API write reaches its model only with
 * the next real key, and → is often the last key of a pause.
 */
export function watchLimitTyping(
  root: Document = document,
  commit?: (id: string, latex: string) => void
): () => void {
  const committed = (el: Element, field: Field) => {
    const id = el.closest(".dcg-expressionitem")?.getAttribute("expr-id");
    if (commit && id) setTimeout(() => commit(id, field.latex()), 0);
  };
  const onKey = (e: KeyboardEvent) => {
    if (e.ctrlKey || e.metaKey || e.altKey) return;
    if (e.key === "/") {
      const after = partsAfterLim(root);
      if (after === undefined) return;
      const cursor = root.querySelector(".dcg-mq-focused .dcg-mq-cursor");
      const f = cursor && fieldOf(cursor);
      if (!f) return;
      e.preventDefault();
      e.stopImmediatePropagation();
      // What follows the lim, selected, becomes the top of the fraction.
      for (let k = 0; k < after; k++) f.keystroke("Shift-Left");
      f.typedText("/");
      committed(cursor, f);
      return;
    }
    const sub = limSubscript(root);
    if (!sub) return;
    const field = fieldOf(sub);
    if (!field) return;
    const left = before(sub);
    let latex: string | undefined;
    let erase = 0;
    if (e.key === ">" && /[-−]$/.test(left)) {
      erase = 1;
      latex = String.raw`\to `;
    } else if (e.key === "-" || e.key === "+") {
      // Nothing yet after →, or no → at all: a sign. After a value: a side.
      const value = /→(.+)$/.exec(left)?.[1];
      latex = value === undefined ? e.key : `^{${e.key}}`;
    }
    if (latex !== undefined) {
      e.preventDefault();
      e.stopImmediatePropagation();
      for (let k = 0; k < erase; k++) field.keystroke("Backspace");
      field.write(latex);
      committed(sub, field);
      return;
    }
    if (!/^[a-zA-Z]$/.test(e.key)) return;
    // After MathQuill has put the letter in: inf and pi become symbols.
    setTimeout(() => {
      const now = limSubscript(root);
      if (!now) return;
      const text = before(now);
      const word = /(inf|pi)$/.exec(text)?.[1];
      if (!word) return;
      const f = fieldOf(now);
      if (!f) return;
      for (const _ of word) f.keystroke("Backspace");
      f.write(word === "inf" ? String.raw`\infty ` : String.raw`\pi `);
      committed(now, f);
    }, 0);
  };
  root.addEventListener("keydown", onKey, true);
  return () => root.removeEventListener("keydown", onKey, true);
}
