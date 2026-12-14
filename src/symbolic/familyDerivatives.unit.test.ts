// special.ts first, as the extension loads it: it imports the families.
import { evaluate } from "./evaluate";
import { SPECIAL_FUNCTIONS } from "./special";
import { familyDerivative } from "./familyDerivatives";
import { number } from "./tree";

/** Every family's rule against a central difference of the function itself. */
const POINTS: Record<string, number[]> = {
  BesselJ: [2, 1.3],
  BesselY: [2, 1.3],
  BesselI: [2, 1.3],
  BesselK: [2, 1.3],
  SphJ: [2, 1.3],
  SphY: [2, 1.3],
  SphI: [2, 1.3],
  SphK: [2, 1.3],
  LegendreP: [3, 0.4],
  LegendreQ: [3, 0.4],
  ChebyshevT: [4, 0.3],
  ChebyshevU: [4, 0.3],
  HermiteHe: [4, 0.7],
  ParabolicD: [3, 0.7],
  PolyLog: [3, 0.4],
  Polygamma: [2, 1.4],
  HurwitzZeta: [3, 1.4],
  LambertW: [0, 0.8],
  HermiteH: [4, 0.7],
  LaguerreL: [3, 0.5, 0.4],
  GegenbauerC: [3, 1.5, 0.4],
  BernoulliB: [5, 0.6],
  ExpIntE: [2, 1.3],
  StruveH: [0, 1.7],
  StruveL: [0.5, 1.7],
};

describe("each family's derivative rule", () => {
  test.each(Object.entries(POINTS))("%s", (symbol, args) => {
    const f = SPECIAL_FUNCTIONS.find((g) => g.symbol === symbol)!;
    const rule = familyDerivative(
      symbol,
      args.map((a) => number(a)),
      () => false
    )!;
    expect(rule).toBeDefined();
    const x = args[args.length - 1];
    const at = (v: number) => f.evaluate(...args.slice(0, -1), v);
    const h = 1e-4;
    const numeric = (at(x + h) - at(x - h)) / (2 * h);
    const exact = evaluate(rule.derivative(number(x)), {});
    expect(Math.abs(exact - numeric)).toBeLessThan(
      1e-6 * Math.max(1, Math.abs(numeric))
    );
  });
});
