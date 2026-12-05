/**
 * The Fourier family, Z, Mellin, Hankel and Hilbert: each exact answer
 * against the table where the table is well known, and always against the
 * transform computed numerically from its definition (index.ts's own check).
 */
import "../../tests/run_calc_for_tests";
import {
  buildConfig,
  buildConfigFromGlobals,
  parseLatex,
} from "../../../text-mode-core";
import { evaluate, toLatex, type Node } from "../../symbolic";
import { transform, samples, type TransformKind } from ".";

const calc = window.Desmos.GraphingCalculator(document.createElement("div"));
const cfg = buildConfigFromGlobals(window.Desmos, calc);
const parse = (latex: string) => parseLatex(cfg, latex);
const emitCfg = buildConfig({
  commandNames:
    "sin cos tan sec csc cot ln log exp sqrt sinh cosh tanh arcsin arccos arctan omega pi",
});
const emit = (node: Node) => toLatex(emitCfg, node);

const cases: [TransformKind, string, string][] = [
  [
    "fourier",
    String.raw`e^{-\left|t\right|}`,
    String.raw`\frac{2}{\omega^{2}+1}`,
  ],
  ["fourier", String.raw`e^{-t^{2}}`, ""],
  ["fourier", String.raw`te^{-t^{2}}`, ""],
  ["fourier", String.raw`\frac{1}{t^{2}+1}`, ""],
  ["fourier", String.raw`\frac{t}{\left(t^{2}+4\right)^{2}}`, ""],
  ["fourier", String.raw`\left\{-1<t<1:1,0\right\}`, ""],
  ["fourier", String.raw`e^{-t}\operatorname{heaviside}\left(t\right)`, ""],
  ["fourier", String.raw`e^{-\left|t\right|}\cos\left(3t\right)`, ""],
  ["fourier", String.raw`e^{-t^{2}}\sin\left(2t\right)`, ""],
  ["invfourier", String.raw`\frac{2}{\omega^{2}+1}`, ""],
  ["fouriercos", String.raw`e^{-2t}`, String.raw`\frac{2}{\omega^{2}+4}`],
  ["fouriersin", String.raw`e^{-2t}`, String.raw`\frac{\omega}{\omega^{2}+4}`],
  ["fouriercos", String.raw`e^{-t^{2}}`, ""],
  ["bilaplace", String.raw`e^{-\left|t\right|}`, ""],
  ["ztrans", String.raw`2^{-n}`, ""],
  ["ztrans", String.raw`n\left(0.5\right)^{n}`, ""],
  ["ztrans", String.raw`\cos\left(n\right)`, ""],
  ["invztrans", String.raw`\frac{z}{z-0.5}`, ""],
  ["invztrans", String.raw`\frac{z}{\left(z-1\right)\left(z-0.5\right)}`, ""],
  ["invztrans", String.raw`\frac{z^{2}}{z^{2}+0.25}`, ""],
  ["mellin", String.raw`e^{-t}`, ""],
  ["mellin", String.raw`\frac{1}{1+t}`, ""],
  ["mellin", String.raw`e^{-t^{2}}`, ""],
  ["hankel", String.raw`e^{-r}`, ""],
  ["hankel", String.raw`e^{-r^{2}}`, ""],
  ["hilbert", String.raw`\frac{1}{t^{2}+1}`, String.raw`\frac{x}{x^{2}+1}`],
  ["hilbert", String.raw`\frac{1}{\left(t^{2}+1\right)^{2}}`, ""],
  // The box as people type it, with bars in the condition: the numerical
  // side read the bars as false and gave 0 everywhere.
  ["fourier", String.raw`\left\{\left|t\right|<1:1,0\right\}`, ""],
  // An integrand that decays only as 1/τ: the tail is summed lobe by lobe.
  ["hilbert", String.raw`\cos t`, ""],
  ["hilbert", String.raw`\sin\left(2t\right)`, ""],
  // Signs where a reader puts them, and a half under a bar.
  [
    "fouriersin",
    String.raw`te^{-t}`,
    String.raw`\frac{2\omega}{\left(\omega^{2}+1\right)^{2}}`,
  ],
  [
    "fouriercos",
    String.raw`\frac{1}{t^{2}+1}`,
    String.raw`\frac{\pi e^{-\left|\omega\right|}}{2}`,
  ],
  [
    "invfourier",
    String.raw`\frac{2}{\omega^{2}+1}`,
    String.raw`e^{-\left|t\right|}`,
  ],
  [
    "hankel",
    String.raw`r^{2}e^{-r^{2}}`,
    String.raw`\frac{e^{-\frac{k^{2}}{4}}}{2}-\frac{e^{-\frac{k^{2}}{4}}k^{2}}{8}`,
  ],
];

describe.each(cases)("%s of %s", (kind, f, expected) => {
  const answer = transform(kind, parse(f));
  test("has an exact answer", () => {
    expect(answer.refusal).toBeUndefined();
    expect(answer.exact).toBeDefined();
  });
  if (expected)
    test("as the table prints it", () => {
      expect(emit(answer.exact!.re)).toBe(expected);
    });
  test("agrees with the numerical transform", () => {
    expect(answer.check).toBeDefined();
    expect(answer.check!.samples).toBeGreaterThanOrEqual(3);
    expect(answer.check!.maxError).toBeLessThan(1e-6);
  });
});

describe("distributions", () => {
  test("cos 2t is two impulses", () => {
    const a = transform("fourier", parse(String.raw`\cos\left(2t\right)`));
    expect(a.exact!.distributions).toHaveLength(1);
    expect(a.exact!.distributions[0].shifts).toHaveLength(2);
  });
});

describe("no exact answer, still graphable", () => {
  test("e^{-t^3}: Laplace numerically", () => {
    const a = transform("laplace", parse(String.raw`e^{-t^{3}}`));
    expect(a.exact).toBeUndefined();
    expect(a.refusal).toBeTruthy();
    const pts = samples(a, 20);
    expect(pts.every((p) => Number.isFinite(p.re))).toBe(true);
    // At s = 1 the integral is about 0.56889 (Simpson by hand: 0.569).
    expect(a.numeric(1).re).toBeCloseTo(0.56889, 4);
  });

  test("1/(s^3+s+1): no exact roots, inverted numerically", () => {
    const a = transform("invlaplace", parse(String.raw`\frac{1}{s^{3}+s+1}`));
    expect(a.exact).toBeUndefined();
    expect(Number.isFinite(a.numeric(1).re)).toBe(true);
  });
});

test("letters take the graph's values when the answer needs numbers", () => {
  const a = transform("invlaplace", parse(String.raw`\frac{1}{s^{2}+a^{2}}`), {
    values: { a: 2 },
  });
  expect(a.substituted).toEqual(["a"]);
  expect(evaluate(a.exact!.re, { t: 1 })).toBeCloseTo(Math.sin(2) / 2, 12);
});
