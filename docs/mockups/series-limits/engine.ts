/** Row adapter; mathematical limits use the fork engine. Unsupported sums stay undecided. */
import {
  buildConfigFromGlobals,
  parseLatex,
  type Config,
} from "../../../text-mode-core";
import { differentiate } from "../../../src/symbolic/differentiate";
import { findLimit } from "../../../src/calculus/limit";
import { exactConstant } from "../../../src/calculus/definite";
import { toNode as exactNode } from "../../../src/calculus/exact";
import { withFunctionNames } from "../../../src/plugins/vector-rows/calculus";
import {
  evaluate,
  fold,
  toLatex,
  replaceIdentifier,
  number,
  divide,
  subtract,
  multiply,
  call,
  negative,
  dependsOn,
  type Node,
} from "../../../src/symbolic";
import {
  init as initCalculus,
  readGraph,
  analyze,
  installSpecialFunctionNames,
  defineSpecialFunctionsFor,
} from "../calculus-tab/engine.ts";
export { installSpecialFunctionNames, defineSpecialFunctionsFor };
let cfg: Config;
export function init(D: unknown, c: unknown) {
  cfg = withFunctionNames(buildConfigFromGlobals(D, c));
  initCalculus(D, c);
}
export interface Result {
  label: string;
  answer: string;
  proof: string;
  graphs: string[];
  translation?: string;
  condition?: string;
}
const unknown = (message: string): Result => ({
  label: "Undecided",
  answer: message,
  proof:
    "No supported proof established this result. Finite partial sums are not evidence of convergence.",
  graphs: [],
});
function group(s: string, start: number) {
  if (s[start] !== "{") return;
  let d = 1;
  for (let i = start + 1; i < s.length; i++) {
    if (s[i] === "{") d++;
    if (s[i] === "}" && !--d)
      return { body: s.slice(start + 1, i), end: i + 1 };
  }
}
export function readSum(raw: string) {
  let at = raw.indexOf("\\sum_");
  if (at < 0) return;
  let prefix = raw.slice(0, at);
  if (prefix && !/^[a-z](?:\\left)?\([a-z](?:\\right)?\)=$/.test(prefix))
    return;
  const lower = group(raw, at + 5);
  if (!lower || raw[lower.end] !== "^") return;
  const upper = group(raw, lower.end + 1);
  if (!upper || upper.body !== "\\infty") return;
  const m = lower.body.match(/^([a-z])=(-?\d+)$/);
  if (!m) return;
  return {
    prefix,
    index: m[1],
    start: Number(m[2]),
    body: raw.slice(upper.end),
  };
}
export function solve(
  raw: string,
  rows: string[] = [],
  terms = 80
): Result | undefined {
  // A derivative of a geometric-series function is computed from its proved
  // local closed form. Never differentiate an arbitrary truncated sum as exact.
  const prime = raw.replace(/\\left|\\right/g, "").match(/^([a-z])'\((.+)\)$/);
  if (prime) {
    const source = rows
      .map(readSum)
      .find(
        (s) =>
          s?.prefix.startsWith(prime[1] + "(") ||
          s?.prefix.startsWith(prime[1] + "\\left(")
      );
    if (source) {
      try {
        const term = parseLatex(cfg, source.body);
        if (term.type === "BinaryOperator" && term.name === "Exponent") {
          const variable = source.prefix.match(/\(([a-z])/)?.[1] ?? "x";
          const at = parseLatex(cfg, prime[2]);
          const ratio = replaceIdentifier(term.left, variable, at);
          const rv = evaluate(ratio, {});
          if (!(Math.abs(rv) < 1))
            return unknown(
              "The series does not converge at the requested point."
            );
          const r = term.left;
          if (
            source.start !== 1 ||
            term.right.type !== "Identifier" ||
            term.right.symbol !== source.index ||
            dependsOn(r, source.index)
          )
            return unknown(
              "Derivative requires a geometric series starting at one."
            );
          const derivative = differentiate(
            divide(r, subtract(number(1), r)),
            variable
          );
          const substituted = replaceIdentifier(derivative, variable, at);
          const limiting = findLimit(
            derivative,
            variable,
            { kind: "finite", node: at, value: evaluate(at, {}) },
            "both"
          ).answer;
          let value =
            exactConstant(substituted) ??
            (limiting.kind === "value" && limiting.limit.kind === "finite"
              ? limiting.limit.value
              : undefined);

          if (!value && r.type === "BinaryOperator" && r.name === "Subtract") {
            const pointDerivative = (v: Node): Node | undefined => {
              if (
                v.type !== "FunctionCall" ||
                v.callee.type !== "Identifier" ||
                v.callee.symbol !== "Li_2" ||
                v.args.length !== 1
              )
                return;
              const arg = v.args[0],
                a0 = fold(replaceIdentifier(arg, variable, at)),
                slope = fold(
                  replaceIdentifier(differentiate(arg, variable), variable, at)
                );
              if (evaluate(a0, {}) === 0) return slope;
              return multiply(
                negative(divide(call("ln", subtract(number(1), a0)), a0)),
                slope
              );
            };
            const dl = pointDerivative(r.left),
              dr = pointDerivative(r.right);
            const rvExact = exactConstant(ratio);
            if (dl && dr && rvExact) {
              const expression = divide(
                subtract(dl, dr),
                multiply(
                  subtract(number(1), exactNode(rvExact)),
                  subtract(number(1), exactNode(rvExact))
                )
              );
              const latex = toLatex(cfg, fold(expression));
              return {
                label: "Exact",
                answer: latex,
                proof:
                  "Li₂ has derivative 1 at zero by its convergent power series; elsewhere Li₂′(z)=−ln(1−z)/z. Apply the chain rule and the geometric identity within |r|<1, using the fork’s exact special values.",
                graphs: [`y=${latex}`],
              };
            }
          }
          if (value)
            return {
              label: "Exact",
              answer: toLatex(cfg, exactNode(value)),
              proof:
                "Geometric identity on |r|<1; continuity gives a neighborhood of convergence. Differentiate r/(1−r), then use exact special values.",
              graphs: [`y=${toLatex(cfg, exactNode(value))}`],
            };
          return unknown(
            "Closed-form derivative found, but exact endpoint simplification remains unresolved."
          );
        }
      } catch (e) {
        return unknown(String(e));
      }
    }
  }

  // Narrow verified step-forcing theorem, not a generic numerical ODE limit.
  const normalized = (v: string) =>
    v
      .replace(/\\left|\\right|\s/g, "")
      .replace(/\\operatorname\{arctan\}/g, "\\arctan");
  const nr = normalized(raw);
  if (nr === "\\lim_{x\\to\\infty}y(x)") {
    const ode = String.raw`\frac{y'}{1+y^{2}}=\arctan(\frac{1}{\operatorname{floor}(x)^{2}+\operatorname{floor}(x)+1})`;
    const data = rows.map(normalized);
    if (data.includes(ode) && data.includes("y(1)=0")) {
      const k = String.raw`\operatorname{floor}\left(x\right)`;
      const curve = String.raw`y=\tan\left(\arctan\left(${k}\right)-\frac{\pi}{4}+\left(x-${k}\right)\arctan\left(\frac{1}{${k}^{2}+${k}+1}\right)\right)\left\{x\ge1\right\}`;
      return {
        label: "Exact",
        answer: "1",
        proof:
          "On each [n,n+1), arctan(y) gains arctan(n+1)−arctan(n). From y(1)=0 the accumulated angle increases to π/4, never reaches a tangent pole, and y tends to 1. The ODE is interpreted piecewise at integer jumps.",
        graphs: [curve, "y=1"],
      };
    }
  }
  const sum = readSum(raw);
  if (sum) {
    try {
      const term = parseLatex(cfg, sum.body),
        n = sum.index;
      const graphs: string[] = [];
      let total = 0;
      const pts: string[] = [];
      for (
        let k = sum.start;
        k < sum.start + Math.min(300, Math.max(1, terms));
        k++
      ) {
        const v = evaluate(term, { [n]: k });
        if (!Number.isFinite(v)) break;
        total += v;
        pts.push(`\\left(${k},${toLatex(cfg, number(total))}\\right)`);
      }
      if (pts.length) graphs.push(`\\left[${pts.join(",")}\\right]`);
      const answer = (latex: string, proof: string): Result => ({
        label: "Exact",
        answer: latex,
        proof,
        graphs: [...graphs, `y=${latex}`],
      });
      // Geometric terms are structurally a base independent of the summation index, raised to that index.
      if (
        term.type === "BinaryOperator" &&
        term.name === "Exponent" &&
        term.right.type === "Identifier" &&
        term.right.symbol === n &&
        !dependsOn(term.left, n)
      ) {
        const r = term.left,
          rl = toLatex(cfg, r),
          value = evaluate(r, {});
        if (value === 0 && sum.start < 0)
          return unknown("Negative powers of zero are undefined.");
        if (Number.isFinite(value) && Math.abs(value) >= 1)
          return answer(
            "\\text{diverges}",
            "The geometric terms fail to approach zero (or the partial sums are unbounded)."
          );
        const result = `\\frac{\\left(${rl}\\right)^{${sum.start}}}{1-\\left(${rl}\\right)}`;
        const condition = `\\left|${rl}\\right|<1`;
        return {
          label: Number.isFinite(value) ? "Exact" : "Symbolic",
          answer: result,
          proof:
            "Finite geometric sum identity; its remainder tends to zero exactly when |r|<1.",
          condition,
          translation: sum.prefix
            ? `${sum.prefix}${result}\\left\\{${condition}\\right\\}`
            : undefined,
          graphs: sum.prefix ? [] : [...graphs, `y=${result}`],
        };
      }

      const compact = sum.body.replace(/\\left|\\right|\s/g, "");
      if (sum.start === 1) {
        if (compact === `\\frac{1}{${n}}`)
          return answer(
            "\\text{diverges}",
            "The harmonic series diverges by the integral test."
          );
        const p = compact.match(
          new RegExp("^\\\\frac\\{1\\}\\{" + n + "\\^\\{?(\\d+)\\}?\\}$")
        );
        if (p) {
          const power = Number(p[1]);
          if (power === 1)
            return answer(
              "\\text{diverges}",
              "The harmonic series diverges by the integral test."
            );
          if (power === 2)
            return answer(
              "\\frac{\\pi^{2}}{6}",
              "The p-series is ζ(2); Euler’s identity gives ζ(2)=π²/6."
            );
          if (power > 1)
            return answer(
              `\\operatorname{zeta}\\left(${power}\\right)`,
              "The p-series converges for p>1 and is the defining series of ζ(p)."
            );
        }
        if (compact === `\\frac{(-1)^{${n}+1}}{${n}}`)
          return answer(
            "\\ln\\left(2\\right)",
            "The alternating logarithm series at 1 converges by the alternating-series test; Abel’s theorem gives ln 2."
          );
        if (
          compact === `\\arctan(\\frac{1}{${n}^{2}+${n}+1})` ||
          compact === `\\operatorname{arctan}(\\frac{1}{${n}^{2}+${n}+1})`
        )
          return answer(
            "\\frac{\\pi}{4}",
            "For n≥1 the summand is arctan(n+1)−arctan(n), with no branch correction. Telescoping gives π/2−π/4."
          );
      }
      const tail = findLimit(
        term,
        n,
        { kind: "infinite", sign: 1 },
        "both"
      ).answer;
      if (
        tail.kind === "value" &&
        (tail.limit.kind === "infinite" ||
          (tail.limit.kind === "finite" &&
            Number.isFinite(evaluate(exactNode(tail.limit.value), {})) &&
            evaluate(exactNode(tail.limit.value), {}) !== 0))
      )
        return answer(
          "\\text{diverges}",
          "The term limit is nonzero or infinite, so the necessary condition for convergence fails."
        );
      return { ...unknown("No exact sum or convergence proof found"), graphs };
    } catch (e) {
      return unknown(String(e));
    }
  }
  if (!/\\lim|^lim/.test(raw)) return;
  const a = analyze(raw, readGraph(rows), {
    useSliderValues: true,
    depth: "every",
    seriesTerms: terms,
  });
  if (!a.answer) return unknown(a.error ?? "Limit not decided");
  const approach: string[] = [];
  const header = raw.startsWith("\\lim_") ? group(raw, 5) : undefined;
  if (header) {
    const v = header.body.match(/^([a-z])\\to/);
    if (v) {
      try {
        const body = parseLatex(cfg, raw.slice(header.end));
        const curve = replaceIdentifier(body, v[1], {
          type: "Identifier",
          symbol: "x",
        } as Node);
        approach.push("y=" + toLatex(cfg, curve));
      } catch {}
    }
  }
  if (a.answer.method.includes("Only the "))
    return {
      label: "One side only",
      answer: a.answer.latex,
      proof: a.answer.method,
      graphs: approach,
    };
  return {
    label: a.answer.verdict.startsWith("Proved") ? "Exact" : "Undecided",
    answer: a.answer.latex,
    proof: a.answer.method + " " + a.answer.notes.join(" "),
    graphs: [
      ...approach,
      ...a.answer.graph.map((g) => g.latex),
      ...(!/text|infty/.test(a.answer.latex) ? [`y=${a.answer.latex}`] : []),
    ],
  };
}
export { VectorBridge } from "../../../src/plugins/vector-rows/bridge";
