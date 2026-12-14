/**
 * Every special function, typed into a row in the notation the catalogue
 * shows, evaluates in Desmos to what our own evaluator says (the notation
 * pass's audit, Rafael 2026-12-06: "fixing any bugs with those"). Built
 * from SPECIAL_FUNCTIONS, so a function added to the catalogue is checked
 * here without anyone listing it.
 *
 * The first run (2026-12-14) found Heₙ written upright,
 * \operatorname{He}_{3}(x), refused: the printer's own spelling.
 */
import { testWithPage } from "../tests/puppeteer-utils";
import type { Calc as CalcType } from "#globals";
import { SPECIAL_FUNCTIONS } from "./special";

declare let Calc: CalcType;

interface Case {
  symbol: string;
  latex: string;
  expected: number;
}

const number = (v: number) =>
  v < 0 ? String.raw`\left(${v}\right)` : String(v);

const CASES: Case[] = SPECIAL_FUNCTIONS.filter(
  (f) => f.arity > 0 && f.notation
).flatMap((f) => {
  const args = f.sample ?? Array.from({ length: f.arity }, (_, i) => 0.4 + i);
  const expected = f.evaluate(...args);
  if (!Number.isFinite(expected)) return [];
  const latex = args
    .reduce((s, a, i) => s.split(`#${i + 1}`).join(number(a)), f.notation)
    // 𝐇 and 𝐋 are drawn short; a row holds the name typed.
    .replace(String.raw`\mathbf{H}`, String.raw`\operatorname{Struve}`)
    .replace(String.raw`\mathbf{L}`, String.raw`\operatorname{StruveL}`);
  return [{ symbol: f.symbol, latex, expected }];
});

// The textbook letters typed by hand, beside the catalogue's names.
CASES.push(
  {
    symbol: "BesselJ",
    latex: String.raw`J_{2.5}\left(1.3\right)`,
    expected: 0.0906895213536789,
  },
  {
    symbol: "HermiteHe",
    latex: String.raw`He_{3}\left(1.3\right)`,
    expected: 1.3 ** 3 - 3 * 1.3,
  },
  // Off by 2 % before the substitution u = tᵃ (mpmath's value).
  {
    symbol: "gamma_inc",
    latex: String.raw`\gamma\left(0.1,0.3\right)`,
    expected: 8.641670728443934,
  }
);

testWithPage(
  "every special function, typed in a row, agrees with our evaluator",
  async (driver) => {
    await driver.enablePlugin("vector-rows");
    await driver.setBlank();
    await driver.evaluate(
      (cases: Case[]) =>
        Calc.setExpressions(
          cases.map((c, i) => ({ id: `sf${i}`, latex: c.latex }))
        ),
      CASES
    );
    // The definitions come in, then everything evaluates.
    await new Promise((resolve) => setTimeout(resolve, 15000));
    await driver.waitForSync();
    const values = await driver.evaluate(
      (n: number) =>
        Array.from({ length: n }, (_, i) => {
          const a = (
            Calc.expressionAnalysis as Record<
              string,
              { evaluation?: { value?: number } } | undefined
            >
          )[`sf${i}`];
          return a?.evaluation?.value ?? null;
        }),
      CASES.length
    );
    const wrong = CASES.filter((c, i) => {
      const v = values[i];
      return (
        v === null ||
        Math.abs(v - c.expected) > 1e-7 * Math.max(1, Math.abs(c.expected))
      );
    }).map((c) => `${c.symbol}: ${c.latex} → ${values[CASES.indexOf(c)]}`);
    expect(wrong).toEqual([]);
    expect(CASES.length).toBeGreaterThan(60);

    await driver.setBlank();
    await driver.disablePlugin("vector-rows");
  },
  120000
);
