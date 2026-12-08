/**
 * Math inside a row's note, made readable as plain text.
 *
 * A note under a calculus row is text, not typeset math: it is a sentence
 * that names a formula, and it is shown in a span. Two things leaked into
 * them as source code. A formula an answer builds was spliced in as Desmos
 * LaTeX ("Substituting u = -\ln\left(t\right)."), and the hand-written notes
 * use TeX's braces for any exponent longer than a character
 * ("e^{−axⁿ}", "a^{(m+1)/n}"). Both read as markup, not mathematics.
 *
 * `latexToPlain` turns a LaTeX fragment into the same plain notation the notes
 * are written in; `plainMath` then writes braced exponents and subscripts as
 * Unicode superscripts and subscripts when every character has one
 * (e^{−sx} → e⁻ˢˣ, a^{m+1} → aᵐ⁺¹), and with parentheses when one does not
 * (a^{(m+1)/n} → a^((m+1)/n), since "/" has no superscript form).
 */

const SUPER: Record<string, string> = {
  "0": "⁰",
  "1": "¹",
  "2": "²",
  "3": "³",
  "4": "⁴",
  "5": "⁵",
  "6": "⁶",
  "7": "⁷",
  "8": "⁸",
  "9": "⁹",
  "+": "⁺",
  "−": "⁻",
  "-": "⁻",
  "=": "⁼",
  "(": "⁽",
  ")": "⁾",
  a: "ᵃ",
  b: "ᵇ",
  c: "ᶜ",
  d: "ᵈ",
  e: "ᵉ",
  f: "ᶠ",
  g: "ᵍ",
  h: "ʰ",
  i: "ⁱ",
  j: "ʲ",
  k: "ᵏ",
  l: "ˡ",
  m: "ᵐ",
  n: "ⁿ",
  o: "ᵒ",
  p: "ᵖ",
  r: "ʳ",
  s: "ˢ",
  t: "ᵗ",
  u: "ᵘ",
  v: "ᵛ",
  w: "ʷ",
  x: "ˣ",
  y: "ʸ",
  z: "ᶻ",
};
const SUB: Record<string, string> = {
  "0": "₀",
  "1": "₁",
  "2": "₂",
  "3": "₃",
  "4": "₄",
  "5": "₅",
  "6": "₆",
  "7": "₇",
  "8": "₈",
  "9": "₉",
  "+": "₊",
  "−": "₋",
  "-": "₋",
  "=": "₌",
  "(": "₍",
  ")": "₎",
  a: "ₐ",
  e: "ₑ",
  h: "ₕ",
  i: "ᵢ",
  j: "ⱼ",
  k: "ₖ",
  l: "ₗ",
  m: "ₘ",
  n: "ₙ",
  o: "ₒ",
  p: "ₚ",
  r: "ᵣ",
  s: "ₛ",
  t: "ₜ",
  u: "ᵤ",
  v: "ᵥ",
  x: "ₓ",
};

const SYMBOLS: Record<string, string> = {
  pi: "π",
  theta: "θ",
  alpha: "α",
  beta: "β",
  gamma: "γ",
  Gamma: "Γ",
  delta: "δ",
  Delta: "Δ",
  epsilon: "ε",
  lambda: "λ",
  mu: "μ",
  nu: "ν",
  sigma: "σ",
  tau: "τ",
  phi: "φ",
  psi: "ψ",
  omega: "ω",
  zeta: "ζ",
  infty: "∞",
  cdot: "·",
  times: "×",
  le: "≤",
  ge: "≥",
  ne: "≠",
  partial: "∂",
  nabla: "∇",
};

/** The group starting at `text[open]` === "{", and the index after it. */
function group(text: string, open: number): [string, number] | undefined {
  if (text[open] !== "{") return undefined;
  let depth = 0;
  for (let i = open; i < text.length; i++) {
    if (text[i] === "{") depth++;
    else if (text[i] === "}" && --depth === 0)
      return [text.slice(open + 1, i), i + 1];
  }
  return undefined;
}

/** One character, or a parenthesised group when it is longer. */
const wrap = (s: string) =>
  [...s].length <= 1 || /^[A-Za-z0-9.π]+$/.test(s) ? s : `(${s})`;

/** A LaTeX fragment as plain notation: −ln(t), (x + 1)/2, √(1 − x²). */
export function latexToPlain(latex: string): string {
  let out = "";
  let i = 0;
  while (i < latex.length) {
    const c = latex[i];
    if (c === "\\") {
      const [, name] = /^\\([A-Za-z]+|.)/.exec(latex.slice(i))!;
      i += 1 + name.length;
      if (name === "left" || name === "right") continue;
      if (name === "frac") {
        const top = group(latex, i);
        const bottom = top && group(latex, top[1]);
        if (top && bottom) {
          out += `${wrap(latexToPlain(top[0]))}/${wrap(latexToPlain(bottom[0]))}`;
          [, i] = bottom;
          continue;
        }
      }
      if (name === "sqrt") {
        const body = group(latex, i);
        if (body) {
          out += `√${wrap(latexToPlain(body[0]))}`;
          [, i] = body;
          continue;
        }
      }
      if (name === "operatorname" || name === "mathrm") {
        const body = group(latex, i);
        if (body) {
          out += body[0];
          [, i] = body;
          continue;
        }
      }
      if (name === " " || name === ",") {
        out += " ";
        continue;
      }
      out += SYMBOLS[name] ?? name;
      continue;
    }
    if (c === "^" || c === "_") {
      const body = group(latex, i + 1);
      if (body) {
        out += `${c}{${latexToPlain(body[0])}}`;
        [, i] = body;
        continue;
      }
    }
    if (c === "{" || c === "}") {
      i++;
      continue;
    }
    // In a formula a hyphen is always a minus sign.
    out += c === "-" ? "−" : c === "*" ? "·" : c;
    i++;
  }
  return out;
}

/** `^{…}` and `_{…}` in a note as superscripts, subscripts or parentheses. */
export function plainMath(text: string): string {
  let out = "";
  let i = 0;
  while (i < text.length) {
    const c = text[i];
    const body = (c === "^" || c === "_") && group(text, i + 1);
    if (body) {
      const table = c === "^" ? SUPER : SUB;
      const inner = plainMath(body[0]);
      const chars = [...inner];
      out += chars.every((ch) => table[ch] !== undefined)
        ? chars.map((ch) => table[ch]).join("")
        : `${c}(${inner})`;
      [, i] = body;
      continue;
    }
    out += c;
    i++;
  }
  return out;
}
