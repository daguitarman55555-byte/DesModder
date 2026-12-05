/**
 * The Fourier transform, its inverse, and the cosine and sine transforms,
 * exactly, with the convention
 *
 *     F(ω) = ∫ f(t) e^{−iωt} dt,     f(t) = (1/2π) ∫ F(ω) e^{iωt} dω.
 *
 * Three routes, by the shape of the signal:
 *
 * - **Split at 0.** A signal built from exponentials, polynomials,
 *   oscillations, |t|, sign t and steps is two half-line signals, and the
 *   integral over each half is a Laplace transform at s = ±iω. The Laplace
 *   engine gives a rational function; at s = iω its real and imaginary parts
 *   are rational in ω, and a delay τ becomes cos τω and sin τω. All of it in
 *   exact rational arithmetic, so e^{−|t|} comes out as 2/(ω²+1) and not as a
 *   sum of two fractions.
 * - **Gaussians,** tⁿ e^{−ct²}, from √(π/c) e^{−ω²/4c} and the rule
 *   F{t f} = i F′, modulated by cos bt or sin bt as shifts in ω.
 * - **Rational functions** with no pole on the real line, by partial fractions
 *   over the exact field and the table for 1/((t−α)²+β²) and its relatives,
 *   which give e^{−β|ω|}; this is the residue theorem done once in general.
 *
 * What does not decay (1, cos bt, tⁿ) has a transform only as a distribution,
 * δ and its derivatives, which is given as LaTeX beside the graphable part.
 */
import {
  add,
  call,
  differentiate,
  evaluate,
  divide,
  fold,
  id,
  multiply,
  negative,
  number,
  power,
  replaceIdentifier,
  subtract,
  visit,
  type Node,
} from "../../symbolic";
import * as Q from "../rational";
import type { Field } from "../field";
import { partialFractionPieces } from "../partialFractions";
import { laplace } from "./laplace";
import {
  addPoly,
  mulPoly,
  numericValue,
  ratAdd,
  ratFromNode,
  ratNeg,
  ratToNode,
  reduce,
  type QPoly,
  type RatFunc,
} from "./ratfunc";
import { decompose, halves, TransformError, type Term } from "./terms";

const ZERO = number(0);
const ONE = number(1);
const isZeroNode = (n: Node) => numericValue(n) === 0;

export interface Pair {
  re: Node;
  im: Node;
}

/** A δ-type part: coef · factor · i^phase · δ^{(order)}(ω ∓ shift), summed over shifts. */
export interface Distribution {
  coef: Node;
  factor: Node;
  phase: number;
  order: number;
  shifts: { at: Node; sign: 1 | -1 }[];
}

export interface FourierResult {
  re: Node;
  im: Node;
  distributions: Distribution[];
  rules: string[];
}

const pairAdd = (a: Pair, b: Pair): Pair => ({
  re: add(a.re, b.re),
  im: add(a.im, b.im),
});
const pairScale = (a: Pair, k: Node): Pair => ({
  re: multiply(k, a.re),
  im: multiply(k, a.im),
});
const pairFold = (a: Pair): Pair => ({ re: fold(a.re), im: fold(a.im) });
const ZERO_PAIR: Pair = { re: ZERO, im: ZERO };

/** e^{−iαω}·(re + i·im). */
function shiftPhase(p: Pair, alpha: Node, w: string): Pair {
  if (isZeroNode(alpha)) return p;
  const arg = multiply(alpha, id(w));
  const C = call("cos", arg);
  const S = call("sin", arg);
  return {
    re: add(multiply(p.re, C), multiply(p.im, S)),
    im: subtract(multiply(p.im, C), multiply(p.re, S)),
  };
}

/** Multiplying the signal by cos bt or sin bt shifts its transform by ±b. */
function modulate(G: (w: string) => Pair, osc: Term["osc"], w: string): Pair {
  if (!osc) return G(w);
  if (osc.kind !== "sin" && osc.kind !== "cos")
    throw new TransformError(
      "sinh and cosh grow in one direction: no Fourier transform."
    );
  const at = (shift: Node): Pair => {
    const p = G(w);
    const moved = add(id(w), shift);
    return {
      re: replaceIdentifier(p.re, w, moved),
      im: replaceIdentifier(p.im, w, moved),
    };
  };
  const minus = at(negative(osc.freq)); // G(ω − b)
  const plus = at(osc.freq); // G(ω + b)
  const half = number(0.5);
  if (osc.kind === "cos") return pairScale(pairAdd(minus, plus), half);
  // [G(ω−b) − G(ω+b)]/(2i).
  return {
    re: multiply(half, subtract(minus.im, plus.im)),
    im: multiply(half, subtract(plus.re, minus.re)),
  };
}

// ---- the split route -------------------------------------------------------

/** P(±iω) for a polynomial in s: its real and imaginary parts, in ω. */
function atImaginary(p: QPoly, sign: 1 | -1): { re: QPoly; im: QPoly } {
  const re: QPoly = [];
  const im: QPoly = [];
  p.forEach((c, k) => {
    // (±i)^k = (±1)^k i^k.
    const flip = sign < 0 && k % 2 === 1 ? -1n : 1n;
    const quarter = k % 4;
    const value = Q.multiply(c, Q.rational(flip * (quarter >= 2 ? -1n : 1n)));
    while (re.length <= k) re.push(Q.ZERO);
    while (im.length <= k) im.push(Q.ZERO);
    if (quarter % 2 === 0) re[k] = value;
    else im[k] = value;
  });
  return { re, im };
}

/** R(±iω) for a rational function of s, as real and imaginary parts. */
function rationalAtImaginary(
  r: RatFunc,
  sign: 1 | -1
): { re: RatFunc; im: RatFunc } {
  const P = atImaginary(r.num, sign);
  const D = atImaginary(r.den, sign);
  const den = addPoly(mulPoly(D.re, D.re), mulPoly(D.im, D.im));
  const re = addPoly(mulPoly(P.re, D.re), mulPoly(P.im, D.im));
  const im = addPoly(
    mulPoly(P.im, D.re),
    mulPoly(P.re, D.im).map((c) => Q.negate(c))
  );
  return { re: reduce({ num: re, den })!, im: reduce({ num: im, den })! };
}

interface Spectrum {
  /** Signed delay τ → the transform's part carrying e^{−iτω}. */
  parts: Map<number, { re: RatFunc; im: RatFunc }>;
}

function addToSpectrum(spec: Spectrum, tau: number, re: RatFunc, im: RatFunc) {
  const entry = spec.parts.get(tau);
  if (entry === undefined) spec.parts.set(tau, { re, im });
  else
    spec.parts.set(tau, {
      re: ratAdd(entry.re, re)!,
      im: ratAdd(entry.im, im)!,
    });
}

/** ∫₀^∞ g(t) e^{∓iωt} dt for one half, into the spectrum. */
function halfSpectrum(
  g: Node,
  t: string,
  sign: 1 | -1,
  spec: Spectrum,
  rules: Set<string>
) {
  const L = laplace(g, t, "s");
  L.rules.forEach((r) => rules.add(r));
  if (L.abscissa === undefined) throw new TransformError("NEEDS_NUMBERS");
  // A box, or a ramp that stops, is built from steps that do not decay one by
  // one; their sum is zero after the last of them, and that is what counts.
  const last = Math.max(
    0,
    ...L.groups.map((gr) => numericValue(gr.delay) ?? 0)
  );
  const vanishes = [0.5, 1.7, 3.1, 10, 37].every(
    (d) => Math.abs(evaluate(g, { [t]: last + d })) < 1e-12
  );
  if (
    L.abscissa >= 0 &&
    !vanishes &&
    L.groups.some((gr) => !(gr.rational && gr.rational.num.length === 0))
  )
    throw new TransformError(
      sign > 0
        ? "The signal does not decay as t → ∞, so its Fourier integral does not converge."
        : "The signal does not decay as t → −∞, so its Fourier integral does not converge. (A one-sided signal is written with a step, or with |t|.)"
    );
  for (const group of L.groups) {
    const tau = numericValue(group.delay);
    if (tau === undefined) throw new TransformError("NEEDS_NUMBERS");
    if (group.rational === undefined) {
      // A free letter makes it unevaluable at a number; a non-rational
      // function of s alone (an erfc) does not.
      const free = !Number.isFinite(evaluate(group.body, { s: 1.2345 }));
      throw new TransformError(free ? "NEEDS_NUMBERS" : "NOT_RATIONAL");
    }
    const { re, im } = rationalAtImaginary(group.rational, sign);
    // e^{−τs} at s = ±iω is e^{∓iτω}: a delay of ±τ.
    addToSpectrum(spec, sign * tau, re, im);
  }
}

/** The spectrum written out: Σ cos(τω)·A + sin(τω)·B for each part. */
function spectrumPair(spec: Spectrum, w: string): Pair {
  const byMagnitude = new Map<
    number,
    { cr: RatFunc; sr: RatFunc; ci: RatFunc; si: RatFunc }
  >();
  const zero: RatFunc = { num: [], den: [Q.ONE] };
  for (const [tau, { re, im }] of spec.parts) {
    const m = Math.abs(tau);
    const sgn = Math.sign(tau);
    const e = byMagnitude.get(m) ?? { cr: zero, sr: zero, ci: zero, si: zero };
    // e^{−iτω}(R + iI) = R cos τω + I sin τω + i(I cos τω − R sin τω).
    e.cr = ratAdd(e.cr, re)!;
    e.ci = ratAdd(e.ci, im)!;
    if (sgn !== 0) {
      e.sr = ratAdd(e.sr, sgn > 0 ? im : ratNeg(im))!;
      e.si = ratAdd(e.si, sgn > 0 ? ratNeg(re) : re)!;
    }
    byMagnitude.set(m, e);
  }
  const terms = (pick: "r" | "i") => {
    const out: Node[] = [];
    for (const [m, e] of [...byMagnitude.entries()].sort(
      (a, b) => a[0] - b[0]
    )) {
      const cosPart = pick === "r" ? e.cr : e.ci;
      const sinPart = pick === "r" ? e.sr : e.si;
      const arg = multiply(number(m), id(w));
      if (cosPart.num.length)
        out.push(
          m === 0
            ? ratToNode(cosPart, w)
            : multiply(ratToNode(cosPart, w), call("cos", arg))
        );
      if (sinPart.num.length && m !== 0)
        out.push(multiply(ratToNode(sinPart, w), call("sin", arg)));
    }
    return out.length ? fold(out.reduce((a, b) => add(a, b))) : ZERO;
  };
  return { re: terms("r"), im: terms("i") };
}

// ---- Gaussians and rational functions --------------------------------------

function gaussianPair(term: Term, w: string, rules: Set<string>): Pair {
  const c = fold(negative(term.gauss));
  const cv = numericValue(c);
  if (cv !== undefined && cv <= 0)
    throw new TransformError(
      "e^{ct²} with c ≥ 0 does not decay: no Fourier transform."
    );
  if (!isZeroNode(term.growth))
    throw new TransformError(
      "Only a centred Gaussian, e^{−ct²} with no e^{at} beside it, has a table entry here."
    );
  const n = numericValue(term.power);
  if (n === undefined || !Number.isInteger(n) || n < 0)
    throw new TransformError(
      "A Gaussian times a power of t must have a whole power."
    );
  rules.add(
    String.raw`\mathcal{F}\left\{e^{-ct^{2}}\right\}=\sqrt{\frac{\pi}{c}}e^{-\frac{\omega^{2}}{4c}},\ \mathcal{F}\left\{t^{n}f\right\}=i^{n}F^{\left(n\right)}\left(\omega\right)`
  );
  const G = (v: string): Pair => {
    let D: Node = multiply(
      call("sqrt", divide(id("pi"), c)),
      power(
        id("e"),
        negative(divide(power(id(v), number(2)), multiply(number(4), c)))
      )
    );
    for (let k = 0; k < n; k++) D = differentiate(D, v);
    const quarter = n % 4;
    return {
      re: quarter === 0 ? D : quarter === 2 ? negative(D) : ZERO,
      im: quarter === 1 ? D : quarter === 3 ? negative(D) : ZERO,
    };
  };
  if (term.osc)
    rules.add(
      String.raw`\mathcal{F}\left\{f\left(t\right)\cos bt\right\}=\frac{F\left(\omega-b\right)+F\left(\omega+b\right)}{2}`
    );
  return pairScale(modulate(G, term.osc, w), term.coef);
}

function sqrtIn<T>(F: Field<T>, value: T): Node {
  const exact = F.sqrt(value);
  return exact !== undefined ? F.toNode(exact) : call("sqrt", F.toNode(value));
}

/** F of a rational function with no real pole; distributions for its polynomial part. */
function rationalPair(
  r: RatFunc,
  w: string,
  rules: Set<string>,
  distributions: Distribution[],
  coef: Node,
  osc: Term["osc"]
): Pair {
  const split = partialFractionPieces(r.num, r.den);
  if (split === undefined)
    throw new TransformError(
      "The denominator's roots are not exact here; the numerical transform still works."
    );
  split.whole.forEach((q, k) => {
    if (Q.isZero(q)) return;
    distributions.push(
      ...distributionsOf(fold(multiply(coef, rationalConstant(q))), k, osc)
    );
  });
  const F = split.field;
  rules.add(
    String.raw`\mathcal{F}\left\{\frac{1}{t^{2}+\beta^{2}}\right\}=\frac{\pi}{\beta}e^{-\beta\left|\omega\right|},\ \mathcal{F}\left\{\frac{t}{t^{2}+\beta^{2}}\right\}=-i\pi\operatorname{sign}\left(\omega\right)e^{-\beta\left|\omega\right|}`
  );
  const G = (v: string): Pair => {
    let total = ZERO_PAIR;
    const W = id(v);
    const absW = call("abs", W);
    for (const piece of split.pieces) {
      if (piece.factor.kind === "linear")
        throw new TransformError(
          "A pole on the real line: the Fourier integral exists only as a principal value, which this does not take."
        );
      const { b, c } = piece.factor;
      const alpha = F.divide(F.negate(b), F.of(Q.rational(2n)));
      const D = F.subtract(c, F.multiply(alpha, alpha));
      if (F.sign(D) <= 0)
        throw new TransformError(
          "A pole on the real line: the Fourier integral exists only as a principal value."
        );
      const beta = sqrtIn(F, D);
      const A = piece.numerator[1] ?? F.zero;
      const B = F.add(piece.numerator[0] ?? F.zero, F.multiply(A, alpha));
      const decay = power(id("e"), negative(multiply(beta, absW)));
      let p: Pair;
      if (piece.at === 1) {
        p = {
          re: multiply(divide(multiply(F.toNode(B), id("pi")), beta), decay),
          im: negative(
            multiply(
              multiply(F.toNode(A), id("pi")),
              multiply(call("sign", W), decay)
            )
          ),
        };
      } else if (piece.at === 2) {
        p = {
          re: multiply(
            F.toNode(B),
            divide(
              multiply(
                id("pi"),
                multiply(add(ONE, multiply(beta, absW)), decay)
              ),
              multiply(number(2), power(beta, number(3)))
            )
          ),
          im: negative(
            multiply(
              F.toNode(A),
              divide(
                multiply(id("pi"), multiply(W, decay)),
                multiply(number(2), beta)
              )
            )
          ),
        };
      } else {
        throw new TransformError(
          "A denominator factor cubed or higher has no table entry here; the numerical transform still works."
        );
      }
      total = pairAdd(total, shiftPhase(p, F.toNode(alpha), v));
    }
    return total;
  };
  return pairScale(modulate(G, osc, w), coef);
}

const rationalConstant = (q: Q.Rational): Node =>
  Q.isInteger(q)
    ? number(Number(q.n))
    : divide(number(Number(q.n)), number(Number(q.d)));

/** c·tⁿ·osc(bt): δ-functions. */
function distributionsOf(
  coef: Node,
  n: number,
  osc: Term["osc"]
): Distribution[] {
  if (!osc)
    return [
      {
        coef,
        factor: multiply(number(2), id("pi")),
        phase: n % 4,
        order: n,
        shifts: [{ at: ZERO, sign: 1 }],
      },
    ];
  if (osc.kind !== "sin" && osc.kind !== "cos")
    throw new TransformError(
      "sinh and cosh grow in one direction: no Fourier transform."
    );
  // cos: π iⁿ[δ⁽ⁿ⁾(ω−b) + δ⁽ⁿ⁾(ω+b)];  sin: −iπ iⁿ[δ⁽ⁿ⁾(ω−b) − δ⁽ⁿ⁾(ω+b)].
  return [
    {
      coef,
      factor: id("pi"),
      phase: (n + (osc.kind === "sin" ? 3 : 0)) % 4,
      order: n,
      shifts: [
        { at: osc.freq, sign: 1 },
        { at: negative(osc.freq), sign: osc.kind === "sin" ? -1 : 1 },
      ],
    },
  ];
}

function hasHalfLineParts(node: Node): boolean {
  let found = false;
  visit(node, (n) => {
    if (n.type === "Norm" || n.type === "Piecewise") found = true;
    if (
      n.type === "FunctionCall" &&
      ["abs", "sign", "heaviside", "dirac"].includes(n.callee.symbol)
    )
      found = true;
  });
  return found;
}

export function fourier(f: Node, t: string, w: string): FourierResult {
  const rules = new Set<string>();
  const distributions: Distribution[] = [];
  let total: Pair = ZERO_PAIR;
  const spec: Spectrum = { parts: new Map() };
  let split = false;

  if (hasHalfLineParts(f)) {
    rules.add(
      String.raw`\mathcal{F}\left\{f\right\}\left(\omega\right)=\mathcal{L}\left\{f\left(t\right)\right\}\left(i\omega\right)+\mathcal{L}\left\{f\left(-t\right)\right\}\left(-i\omega\right)`
    );
    const { right, left } = halves(f, t);
    halfSpectrum(right, t, 1, spec, rules);
    halfSpectrum(left, t, -1, spec, rules);
    split = true;
  } else {
    const whole = ratFromNode(f, t);
    if (whole && whole.den.length > 1) {
      total = rationalPair(whole, w, rules, distributions, ONE, undefined);
    } else {
      const rest: Node[] = [];
      for (const term of decompose(f, t)) {
        if (!isZeroNode(term.gauss)) {
          total = pairAdd(total, gaussianPair(term, w, rules));
          continue;
        }
        const n = numericValue(term.power);
        if (
          term.rest &&
          isZeroNode(term.growth) &&
          n !== undefined &&
          Number.isInteger(n) &&
          n >= 0
        ) {
          const r = ratFromNode(
            fold(multiply(power(id(t), term.power), term.rest)),
            t
          );
          if (r) {
            total = pairAdd(
              total,
              rationalPair(r, w, rules, distributions, term.coef, term.osc)
            );
            continue;
          }
        }
        if (
          !term.rest &&
          isZeroNode(term.growth) &&
          n !== undefined &&
          Number.isInteger(n) &&
          n >= 0
        ) {
          rules.add(
            String.raw`\mathcal{F}\left\{1\right\}=2\pi\delta\left(\omega\right),\ \mathcal{F}\left\{\cos bt\right\}=\pi\left(\delta\left(\omega-b\right)+\delta\left(\omega+b\right)\right)`
          );
          distributions.push(...distributionsOf(term.coef, n, term.osc));
          continue;
        }
        rest.push(fold(multiply(term.coef, termBody(term, t))));
      }
      if (rest.length) {
        // e^{−t} alone grows as t → −∞: say so plainly.
        const { right, left } = halves(
          fold(rest.reduce((a, b) => add(a, b))),
          t
        );
        halfSpectrum(right, t, 1, spec, rules);
        halfSpectrum(left, t, -1, spec, rules);
        split = true;
      }
    }
  }
  if (split) total = pairAdd(total, spectrumPair(spec, w));
  const folded = pairFold(total);
  return { ...folded, distributions, rules: [...rules] };
}

function termBody(term: Term, t: string): Node {
  // The term without its coefficient, as an expression in t.
  let out: Node = ONE;
  const T = id(t);
  if (!isZeroNode(term.power)) out = multiply(out, power(T, term.power));
  if (!isZeroNode(term.growth))
    out = multiply(out, power(id("e"), multiply(term.growth, T)));
  if (term.osc)
    out = multiply(out, call(term.osc.kind, multiply(term.osc.freq, T)));
  if (term.rest) out = multiply(out, term.rest);
  return out;
}

/** f(t) = (1/2π) ∫ F(ω) e^{iωt} dω = G(−t)/2π, G the forward transform of F. */
export function inverseFourier(F: Node, w: string, t: string): FourierResult {
  const forward = fourier(F, w, t);
  const flip = (n: Node) =>
    fold(
      divide(
        replaceIdentifier(n, t, negative(id(t))),
        multiply(number(2), id("pi"))
      )
    );
  return {
    re: flip(forward.re),
    im: flip(forward.im),
    distributions: forward.distributions.map((d) => ({
      ...d,
      factor: fold(divide(d.factor, multiply(number(2), id("pi")))),
      // δ⁽ⁿ⁾(−t − a) = (−1)ⁿ δ⁽ⁿ⁾(t + a).
      coef: d.order % 2 ? fold(negative(d.coef)) : d.coef,
      shifts: d.shifts.map((s) => ({ at: fold(negative(s.at)), sign: s.sign })),
    })),
    rules: [
      String.raw`\mathcal{F}^{-1}\left\{F\right\}\left(t\right)=\frac{1}{2\pi}\mathcal{F}\left\{F\right\}\left(-t\right)`,
      ...forward.rules,
    ],
  };
}

/**
 * The cosine and sine transforms, ∫₀^∞ f(t) cos ωt dt and ∫₀^∞ f(t) sin ωt dt:
 * the real part and minus the imaginary part of the one-sided transform.
 * A Gaussian or a rational signal goes through its even or odd extension.
 */
export function fourierCosSin(
  f: Node,
  t: string,
  w: string,
  kind: "cos" | "sin"
): FourierResult {
  const rules = new Set<string>([
    kind === "cos"
      ? String.raw`\mathcal{F}_{c}\left\{f\right\}=\operatorname{Re}\int_{0}^{\infty}f\left(t\right)e^{-i\omega t}dt`
      : String.raw`\mathcal{F}_{s}\left\{f\right\}=-\operatorname{Im}\int_{0}^{\infty}f\left(t\right)e^{-i\omega t}dt`,
  ]);
  try {
    const spec: Spectrum = { parts: new Map() };
    halfSpectrum(f, t, 1, spec, rules);
    const p = spectrumPair(spec, w);
    return {
      re: kind === "cos" ? p.re : fold(negative(p.im)),
      im: ZERO,
      distributions: [],
      rules: [...rules],
    };
  } catch (error) {
    if (error instanceof TransformError && error.message === "NEEDS_NUMBERS")
      throw error;
    // The even (or odd) extension through the whole-line rules.
    const extended =
      kind === "cos"
        ? replaceIdentifier(f, t, call("abs", id(t)))
        : multiply(
            call("sign", id(t)),
            replaceIdentifier(f, t, call("abs", id(t)))
          );
    const symmetric = evenPowersOfAbs(extended, t);
    const whole = fourier(symmetric, t, w);
    rules.add(
      kind === "cos"
        ? String.raw`\mathcal{F}_{c}\left\{f\right\}=\frac{1}{2}\mathcal{F}\left\{f\left(\left|t\right|\right)\right\}`
        : String.raw`\mathcal{F}_{s}\left\{f\right\}=-\frac{1}{2}\operatorname{Im}\mathcal{F}\left\{\operatorname{sign}\left(t\right)f\left(\left|t\right|\right)\right\}`
    );
    whole.rules.forEach((r) => rules.add(r));
    return {
      re: fold(
        multiply(number(0.5), kind === "cos" ? whole.re : negative(whole.im))
      ),
      im: ZERO,
      distributions: [],
      rules: [...rules],
    };
  }
}

/** |t|^{2k} → t^{2k}, so an even extension of a Gaussian or rational stays one. */
function evenPowersOfAbs(node: Node, t: string): Node {
  const map = (n: Node): Node => {
    if (
      n.type === "BinaryOperator" &&
      n.name === "Exponent" &&
      n.left.type === "FunctionCall" &&
      n.left.callee.symbol === "abs" &&
      n.left.args[0].type === "Identifier" &&
      n.left.args[0].symbol === t
    ) {
      const k = numericValue(n.right);
      if (k !== undefined && Number.isInteger(k) && k % 2 === 0)
        return power(id(t), n.right);
    }
    const out: Record<string, unknown> = {};
    for (const key in n) {
      const value = (n as unknown as Record<string, unknown>)[key];
      if (Array.isArray(value))
        out[key] = value.map((x) =>
          x && typeof x === "object" && "type" in x ? map(x as Node) : x
        );
      else if (value && typeof value === "object" && "type" in value)
        out[key] = map(value as Node);
      else out[key] = value;
    }
    return out as unknown as Node;
  };
  return map(node);
}
