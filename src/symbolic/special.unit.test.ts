/**
 * The special functions against values known to many digits, and the
 * catalogue's Desmos plumbing. scripts/check-special-functions.cjs checks the
 * same functions' Desmos definitions against these, in live Desmos.
 */
import {
  SPECIAL_FUNCTIONS,
  airy,
  upperGamma,
  lowerGamma,
  besselJ,
  beta,
  Ci,
  desmosDefinitions,
  digamma,
  dilog,
  Ei,
  ellipticK,
  erf,
  erfc,
  fresnelC,
  fresnelS,
  lambertW,
  li,
  mittagLeffler,
  Si,
  specialFunctionsIn,
  zeta,
} from "./special";
import { evaluate } from "./evaluate";
import { AugBuilders } from "../../text-mode-core";

const { functionCall, id, number } = AugBuilders;

describe("values known to many digits", () => {
  test.each([
    ["ζ(2) = π²/6", () => zeta(2), (Math.PI * Math.PI) / 6],
    ["ζ(3), Apéry", () => zeta(3), 1.2020569031595942],
    ["ψ(1) = −γ", () => digamma(1), -0.5772156649015329],
    ["B(½, ½) = π", () => beta(0.5, 0.5), Math.PI],
    ["erf(1)", () => erf(1), 0.8427007929497149],
    ["Si(π)", () => Si(Math.PI), 1.851937051982466],
    ["Ci(1)", () => Ci(1), 0.3374039229009681],
    ["Ei(1)", () => Ei(1), 1.8951178163559368],
    ["li(10)", () => li(10), 6.165599504787298],
    ["Li₂(1) = π²/6", () => dilog(1), (Math.PI * Math.PI) / 6],
    [
      "Li₂(½) = π²/12 − ln²2/2",
      () => dilog(0.5),
      Math.PI ** 2 / 12 - Math.LN2 ** 2 / 2,
    ],
    ["Li₂(−1) = −π²/12", () => dilog(-1), -(Math.PI * Math.PI) / 12],
    ["S(1), Fresnel", () => fresnelS(1), 0.4382591473903548],
    ["J₀(1)", () => besselJ(0, 1), 0.7651976865579666],
    [
      "J_{1/2}(1) = √(2/π) sin 1",
      () => besselJ(0.5, 1),
      Math.sqrt(2 / Math.PI) * Math.sin(1),
    ],
    ["W(1), the omega constant", () => lambertW(1), 0.5671432904097838],
    ["W(e) = 1", () => lambertW(Math.E), 1],
    ["K(1/√2)", () => ellipticK(Math.SQRT1_2), 1.8540746773013719],
    ["E_{1,1}(1) = e", () => mittagLeffler(1, 1, 1), Math.E],
    ["E_{2,1}(−π²) = cos π", () => mittagLeffler(2, 1, -Math.PI * Math.PI), -1],
    ["E_{2,1}(−400) = cos 20", () => mittagLeffler(2, 1, -400), Math.cos(20)],
    [
      "E_{1,2}(−20) = (e^{−20} − 1)/(−20)",
      () => mittagLeffler(1, 2, -20),
      (Math.exp(-20) - 1) / -20,
    ],
  ])("%s", (_, f, expected) => {
    expect(f()).toBeCloseTo(expected, 10);
  });

  // 2026-11-24 review: the series cancels for large negative z; these are
  // held relatively, since e^{−30} is below any absolute tolerance.
  test.each<[string, () => number, number]>([
    ["E_{1,1}(−30) = e^{−30}", () => mittagLeffler(1, 1, -30), Math.exp(-30)],
    ["E_{1,1}(100) = e^{100}", () => mittagLeffler(1, 1, 100), Math.exp(100)],
    ["erfc(5)", () => erfc(5), 1.537459794428035e-12],
    ["erfc(10)", () => erfc(10), 2.088487583762545e-45],
    ["C(1024), Fresnel", () => fresnelC(1024), 0.4999999999056373],
    ["S(1024), Fresnel", () => fresnelS(1024), 0.4996891505017737],
    ["B(20, 20)", () => beta(20, 20), 7.254444551924844e-13],
    ["J₀(120)", () => besselJ(0, 120), 0.07182341582915613],
    ["ζ(−3) = 1/120", () => zeta(-3), 1 / 120],
    [
      "E_{1/2,1}(−4.3) = erfcx(4.3)",
      () => mittagLeffler(0.5, 1, -4.3),
      0.12791372014976288,
    ],
  ])("%s", (_, f, expected) => {
    expect(Math.abs(f() - expected) / expected).toBeLessThan(1e-8);
  });
});

describe("the catalogue", () => {
  test("evaluate knows every special function", () => {
    for (const f of SPECIAL_FUNCTIONS) {
      // The subscripted families' shared tables: rows, not a function.
      if (f.arity === 0) continue;
      const args = (
        f.sample ?? Array.from({ length: f.arity }, (_, i) => 0.4 + i)
      ).map((v) => number(v));
      const tree = functionCall(id(f.symbol), ...args);
      const value = evaluate(tree, {});
      expect([f.symbol, Number.isFinite(value)]).toEqual([f.symbol, true]);
    }
  });

  test("definitions come with what they depend on, first and once", () => {
    const defs = desmosDefinitions(["Beta", "psi", "E_ML"]);
    const gammaAt = defs.findIndex((d) =>
      d.startsWith(String.raw`\Gamma\left(`)
    );
    const betaAt = defs.findIndex((d) =>
      d.startsWith(String.raw`\operatorname{Beta}\left(`)
    );
    expect(gammaAt).toBeGreaterThanOrEqual(0);
    expect(gammaAt).toBeLessThan(betaAt);
    expect(
      defs.filter((d) => d.startsWith(String.raw`\Gamma\left(`))
    ).toHaveLength(1);
    expect(defs.some((d) => d.startsWith(String.raw`\Gamma_{r}`))).toBe(true);
  });

  test("calls are found in an answer, and not inside other names", () => {
    expect(
      specialFunctionsIn(
        String.raw`x^{-\pi}E_{ML}\left(1,1-\pi,x\right)+\operatorname{Ei}\left(x\right)`
      ).sort()
    ).toEqual(["E_ML", "Ei"]);
    expect(specialFunctionsIn(String.raw`\Gamma_{r}\left(x\right)`)).toEqual([
      "Gamma_r",
    ]);
    expect(
      specialFunctionsIn(String.raw`\operatorname{Li}_{2}\left(-x\right)`)
    ).toEqual(["Li_2"]);
  });
});

describe("incomplete gamma values", () => {
  // Γ(1, x) = e^{-x}; Γ(1/2, x) = √π erfc(√x); Γ(0, 1) = E₁(1); γ + Γ = Γ.
  const gamma = (z: number) => Math.exp(Math.log(Math.abs(upperGamma(z, 0))));
  test("known closed forms", () => {
    for (const v of [0.1, 0.5, 1, 2.5, 7]) {
      expect(upperGamma(1, v)).toBeCloseTo(Math.exp(-v), 12);
      expect(upperGamma(0.5, v)).toBeCloseTo(
        Math.sqrt(Math.PI) * erfc(Math.sqrt(v)),
        12
      );
      expect(upperGamma(2.3, v) + lowerGamma(2.3, v)).toBeCloseTo(
        gamma(2.3),
        12
      );
      expect(upperGamma(-1, v)).toBeCloseTo(
        Math.exp(-v) / v - upperGamma(0, v),
        12
      );
    }
    expect(upperGamma(0, 1)).toBeCloseTo(0.21938393439552, 12);
    expect(upperGamma(-0.5, 2)).toBeCloseTo(
      -2 * (upperGamma(0.5, 2) - Math.exp(-2) / Math.sqrt(2)),
      12
    );
  });
});

describe("Airy functions", () => {
  test("known values, the Wronskian 1/π, and the series meeting the tails", () => {
    const [a0, ap0, b0, bp0] = airy(0);
    expect(a0).toBeCloseTo(0.355028053887817, 14);
    expect(ap0).toBeCloseTo(-0.258819403792807, 14);
    expect(b0).toBeCloseTo(0.614926627446001, 14);
    expect(bp0).toBeCloseTo(0.448288357353826, 14);
    expect(airy(2)[0]).toBeCloseTo(0.0349241304232744, 13);
    expect(airy(-3)[0]).toBeCloseTo(-0.378814293677658, 12);
    for (const x of [-12, -8.0001, -7.9999, -1, 0.5, 4.9999, 5.0001, 12]) {
      const [a, ap, b, bp] = airy(x);
      expect((a * bp - ap * b) * Math.PI).toBeCloseTo(1, 7);
    }
    // Either side of the switch from the series to the expansion.
    expect(airy(5)[0] / 1.083444281360744e-4).toBeCloseTo(1, 8);
    expect(airy(6)[0] / 9.947694360252907e-6).toBeCloseTo(1, 8);
  });
});
