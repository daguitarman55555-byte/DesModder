import { clean, testWithPage } from "#tests";

const LONG =
  "f(x)=\\sum_{i=1}^{x}\\left(\\sin\\left(x\\right)\\right)^{i}\\left(\\cos\\left(x\\right)\\right)^{i}";

/** The values of `rows` once Desmos has worked them all out. */
async function values(driver: any, rows: string[]): Promise<number[]> {
  await driver.evaluate((rows: string[]) => {
    (window as any).Calc.setExpressions(
      rows.map((latex, i) => ({ id: `r${i}`, latex }))
    );
  }, rows);
  await driver.waitForSync();
  return await driver.evaluate(
    (n: number) =>
      Array.from({ length: n }, (_, i) => {
        const a = (window as any).Calc.expressionAnalysis[`r${i}`];
        return a?.evaluation?.value;
      }),
    rows.length
  );
}

testWithPage("Long sums and products keep their values", async (driver) => {
  const got = await values(driver, [
    LONG,
    "f(50)",
    "f(1000)",
    "f(100000)",
    "f(10^{15})",
    "\\sum_{n=0}^{1000}\\frac{500^{n}}{n!}-e^{500}",
    "\\sum_{n=1}^{1000}\\frac{1}{n^{2}}",
    "\\sum_{n=0}^{80}\\frac{\\left(-1\\right)^{n}30^{2n}}{\\left(2n\\right)!}",
    "\\prod_{n=2}^{1000}\\left(1-\\frac{1}{n^{2}}\\right)",
  ]);
  // Read from desmos.com without the extension, 2026-12-29.
  expect(got[1]).toBeCloseTo(-0.20203183159084173, 14);
  expect(got[2]).toBeCloseTo(0.8692278904265777, 14);
  expect(got[3]).toBeCloseTo(-0.0344936299885396, 14);
  const u = Math.sin(1e15) * Math.cos(1e15);
  expect(got[4]).toBeCloseTo(u / (1 - u), 14);
  // Without it this is undefined: 500^n and n! both overflow.
  expect(Math.abs(got[5]) / Math.exp(500)).toBeLessThan(1e-13);
  expect(got[6]).toBeCloseTo(1.64393456668156, 14);
  expect(got[7]).toBeCloseTo(Math.cos(30), 14);
  expect(got[8]).toBeCloseTo(1001 / 2000, 13);

  await driver.clean();
  return clean;
});
