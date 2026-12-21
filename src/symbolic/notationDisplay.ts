/**
 * floor(x) and ceil(x) drawn as ⌊x⌋ and ⌈x⌉, and sign(x) as sgn(x) (see
 * SHORT_NAMES), in every Desmos math field and every piece of static maths
 * on the page.
 *
 * Only the drawing changes. The row still holds Desmos's own
 * \operatorname{floor}\left(x\right), so typing behaves exactly as Desmos
 * does (x/2 typed inside stays inside, as the bracket is a real block), the
 * graph evaluates with nothing in between, and a saved graph opens as
 * floor(x) without the extension. Typing the symbols as characters was tried
 * first and measured worse: a / after ⌊x took ⌊x as its numerator.
 *
 * MathQuill draws the name as one var.dcg-mq-operator-name per letter and
 * the bracket as two scaled SVGs (measured 2026-12-05); this hides the
 * letters and gives the SVGs the floor or ceiling shape, in the same
 * viewBox, so they stretch with what is inside as the round ones do.
 */
import { NAMED, variableSubscriptsOn } from "./variableSubscripts";

const HIDDEN = "dsm-notation-hidden";
const SHAPED = "data-dsm-notation";

// In the paren's own viewBox, 3 0 106 186: a stem and a foot.
const SHAPES: Record<string, [string, string]> = {
  floor: [
    "M46 0 L56 0 L56 178 L96 178 L96 186 L46 186 Z",
    "M53 0 L63 0 L63 186 L13 186 L13 178 L53 178 Z",
  ],
  ceil: [
    "M46 0 L96 0 L96 8 L56 8 L56 186 L46 186 Z",
    "M13 0 L63 0 L63 186 L53 186 L53 8 L13 8 Z",
  ],
};

/**
 * Names a textbook writes shorter (Rafael, 2026-12-06): sign as sgn, trace
 * as tr, the plugins' FresnelS as S and so on. Drawn by hiding the letters
 * that are not in the short name; the row keeps Desmos's own.
 */
const SHORT_NAMES: Readonly<Record<string, string>> = {
  sign: "sgn",
  trace: "tr",
  FresnelS: "S",
  FresnelC: "C",
  // Rafael, 2026-12-06: the Greek letter, not a Latin B. The row keeps
  // Beta, so β stays free as a variable (β = v/c) and Beta(a, b) still
  // evaluates in a graph opened without the extension.
  Beta: "β",
  EllipticK: "K",
};

/**
 * A short name that is not a subsequence of the long one (β of Beta): the
 * first letter draws the glyph instead of itself, the rest are hidden.
 */
const GLYPH = "dsm-notation-glyph";
const GLYPH_TEXT = "data-dsm-glyph";

function drawShort(letters: Element[], name: string, short: string) {
  const hide = hiddenFor(name, short);
  if (name.length - hide.length === short.length) {
    for (const i of hide) letters[i].classList.add(HIDDEN);
    return;
  }
  letters[0].classList.add(GLYPH);
  letters[0].setAttribute(GLYPH_TEXT, short);
  for (const l of letters.slice(1)) l.classList.add(HIDDEN);
}

/** The letters of `name` to hide so the rest spell `short`. */
function hiddenFor(name: string, short: string): number[] {
  const hide: number[] = [];
  let j = 0;
  for (let i = 0; i < name.length; i++)
    if (j < short.length && name[i] === short[j]) j++;
    else hide.push(i);
  return hide;
}

/** A glyph drawn small and low, as a left subscript: the p of ₚF_q. */
const PRESCRIPT = "dsm-notation-prescript";

/**
 * hyp_{pq}(a₁, …, b₁, …, z) drawn as the textbook ₚF_q(a₁, …; b₁, …; z)
 * (Rafael, 2026-12-14). The row keeps hyp_{pq}, which is what can be typed
 * and evaluated: h draws p as a left subscript, y draws F, p is hidden, the
 * subscript's first digit is hidden, and the commas that end the a's and
 * the b's draw as semicolons once the call has its full p + q + 1 arguments.
 */
function drawHypergeometric(letters: Element[], supsub: Element) {
  const sub = supsub.querySelector(":scope > .dcg-mq-sub");
  const digits = sub ? [...sub.children] : [];
  if (
    digits.length !== 2 ||
    !digits.every((d) => d.classList.contains("dcg-mq-digit")) ||
    supsub.querySelector(":scope > .dcg-mq-sup")
  )
    return;
  const p = Number(digits[0].textContent);
  const q = Number(digits[1].textContent);
  letters[0].classList.add(GLYPH, PRESCRIPT);
  letters[0].setAttribute(GLYPH_TEXT, String(p));
  letters[1].classList.add(GLYPH);
  letters[1].setAttribute(GLYPH_TEXT, "F");
  letters[2].classList.add(HIDDEN);
  digits[0].classList.add(HIDDEN);
  const middle = supsub.nextElementSibling?.querySelector(
    ":scope > .dcg-mq-bracket-middle"
  );
  const commas = middle
    ? [...middle.children].filter((c) => c.classList.contains("dcg-mq-comma"))
    : [];
  if (commas.length !== p + q) return;
  for (const i of new Set([p - 1, p + q - 1]))
    if (i >= 0) {
      commas[i].classList.add(GLYPH);
      commas[i].setAttribute(GLYPH_TEXT, ";");
    }
}

/**
 * Airy's derivatives, Aip(x) and Bip(x) in a row, drawn Ai′(x) and Bi′(x):
 * the p draws a prime, in its own width, so nothing moves.
 */
const PRIMED = new Set(["Aip", "Bip"]);

/**
 * The incomplete gammas, Gamma_inc(a, x) and gamma_inc(a, x) in a row, drawn
 * as textbooks write them, Γ(a, x) and γ(a, x) (Rafael, 2026-12-21): the
 * two arguments already tell them from Γ(x), so the subscript is hidden.
 * Only right before the bracket, so a variable named Γ_inc keeps its name.
 */
const INCOMPLETE_GAMMA = new Set(["Γ", "γ"]);

function drawIncompleteGamma(supsub: Element) {
  const head = supsub.previousElementSibling;
  const sub = supsub.querySelector(":scope > .dcg-mq-sub");
  if (
    head &&
    INCOMPLETE_GAMMA.has(head.textContent ?? "") &&
    sub?.textContent === "inc" &&
    !supsub.querySelector(":scope > .dcg-mq-sup") &&
    supsub.nextElementSibling?.classList.contains("dcg-mq-bracket-container")
  )
    supsub.classList.add(HIDDEN);
}

const isName = (el: Element | null): el is Element =>
  el?.tagName === "VAR" && el.classList.contains("dcg-mq-operator-name");

/** The letters of the operator name that ends just before `container`. */
function nameBefore(container: Element): Element[] {
  const letters: Element[] = [];
  let el = container.previousElementSibling;
  while (isName(el)) {
    letters.unshift(el);
    el = el.previousElementSibling;
  }
  return letters;
}

function setPath(side: Element | null, d: string | undefined) {
  const path = side?.querySelector("svg path");
  if (!path) return;
  if (d === undefined) {
    // Back to the paren MathQuill drew.
    const original = path.getAttribute(`${SHAPED}-was`);
    if (original !== null) path.setAttribute("d", original);
    path.removeAttribute(`${SHAPED}-was`);
    return;
  }
  if (!path.hasAttribute(`${SHAPED}-was`))
    path.setAttribute(`${SHAPED}-was`, path.getAttribute("d") ?? "");
  path.setAttribute("d", d);
}

/** Draws every floor and ceil under `root`, and undraws what stopped being one. */
export function decorate(root: ParentNode) {
  // What was drawn before and is no longer a floor: a letter deleted, say.
  for (const el of root.querySelectorAll(`.${HIDDEN}`))
    el.classList.remove(HIDDEN);
  for (const el of root.querySelectorAll(`.${GLYPH}`)) {
    el.classList.remove(GLYPH, PRESCRIPT);
    el.removeAttribute(GLYPH_TEXT);
  }
  for (const supsub of root.querySelectorAll(".dcg-mq-supsub")) {
    const letters = nameBefore(supsub);
    if (letters.map((l) => l.textContent).join("") === "hyp")
      drawHypergeometric(letters, supsub);
    drawIncompleteGamma(supsub);
  }
  // A family typed by its full name, Hermite_n(x) or Catalan_n: drawn as
  // its letter, H_n(x), C_n. Only before a subscript, so BesselJ(2, x)
  // typed without one keeps its name.
  if (variableSubscriptsOn())
    for (const supsub of root.querySelectorAll(".dcg-mq-supsub")) {
      const letters = nameBefore(supsub);
      const name = letters.map((l) => l.textContent).join("");
      const family = Object.prototype.hasOwnProperty.call(NAMED, name)
        ? NAMED[name]
        : undefined;
      if (family && supsub.querySelector(":scope > .dcg-mq-sub"))
        drawShort(letters, name, family.short);
    }
  for (const container of root.querySelectorAll(".dcg-mq-bracket-container")) {
    const letters = nameBefore(container);
    const name = letters.map((l) => l.textContent).join("");
    // Only the whole name: arcfloor is not floor.
    const shape = Object.keys(SHAPES).find((n) => name === n);
    const left = container.querySelector(":scope > .dcg-mq-bracket-l");
    const right = container.querySelector(":scope > .dcg-mq-bracket-r");
    const isParen = left?.classList.contains("dcg-mq-paren");
    const short = Object.prototype.hasOwnProperty.call(SHORT_NAMES, name)
      ? SHORT_NAMES[name]
      : undefined;
    if (short !== undefined && isParen) drawShort(letters, name, short);
    if (PRIMED.has(name) && isParen) {
      const p = letters[letters.length - 1];
      p.classList.add(GLYPH);
      p.setAttribute(GLYPH_TEXT, "′");
    }
    if (shape === undefined || !isParen) {
      if (container.hasAttribute(SHAPED)) {
        setPath(left, undefined);
        setPath(right, undefined);
        container.removeAttribute(SHAPED);
      }
      continue;
    }
    for (const l of letters) l.classList.add(HIDDEN);
    if (container.getAttribute(SHAPED) !== shape) {
      setPath(left, SHAPES[shape][0]);
      setPath(right, SHAPES[shape][1]);
      container.setAttribute(SHAPED, shape);
    }
  }
}

/**
 * Keeps the page's maths drawn so, as Desmos and MathQuill redraw it.
 * Returns the function that stops it and puts the round brackets back.
 */
export function watchNotationDisplay(root: Document = document): () => void {
  const style = root.createElement("style");
  // The glyph's own letter is kept for its width and made see-through; the
  // glyph sits over it in the text's real colour (currentcolor is not
  // touched by text-fill-color), so dark mode draws it light.
  style.textContent =
    `.${HIDDEN}{display:none!important}` +
    `.${GLYPH}{position:relative;-webkit-text-fill-color:transparent}` +
    `.${GLYPH}::before{content:attr(${GLYPH_TEXT});position:absolute;top:0;left:0;right:0;text-align:center;-webkit-text-fill-color:currentcolor}` +
    `.${PRESCRIPT}::before{font-size:70%;top:.55em;text-align:right}`;
  root.head.append(style);
  let frame: number | undefined;
  const pending = new Set<Element>();
  const flush = () => {
    frame = undefined;
    for (const block of pending) if (block.isConnected) decorate(block);
    pending.clear();
  };
  const observer = new MutationObserver((records) => {
    for (const r of records) {
      const target =
        r.target instanceof Element ? r.target : r.target.parentElement;
      // The whole field: a name and its bracket can sit in different nodes.
      const block =
        target?.closest(".dcg-mq-root-block") ??
        target?.closest(".dcg-expressionlist") ??
        null;
      if (block) pending.add(block);
      else if (target) pending.add(target);
    }
    frame ??= requestAnimationFrame(flush);
  });
  observer.observe(root.body, {
    childList: true,
    subtree: true,
    characterData: true,
  });
  decorate(root.body);
  return () => {
    observer.disconnect();
    if (frame !== undefined) cancelAnimationFrame(frame);
    style.remove();
    for (const el of root.querySelectorAll(`.${HIDDEN}`))
      el.classList.remove(HIDDEN);
    for (const el of root.querySelectorAll(`.${GLYPH}`)) {
      el.classList.remove(GLYPH, PRESCRIPT);
      el.removeAttribute(GLYPH_TEXT);
    }
    for (const c of root.querySelectorAll(`[${SHAPED}]`)) {
      setPath(c.querySelector(":scope > .dcg-mq-bracket-l"), undefined);
      setPath(c.querySelector(":scope > .dcg-mq-bracket-r"), undefined);
      c.removeAttribute(SHAPED);
    }
  };
}
