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

testWithPage("Lists go past 10,000 and stop at a million", async (driver) => {
  const got = await values(driver, [
    "\\operatorname{length}\\left(\\left[1...20000\\right]\\right)",
    "\\operatorname{total}\\left(\\left[1...300000\\right]^{2}\\right)",
    "\\operatorname{length}\\left(\\left[1...10000000\\right]\\right)",
    "A=\\left[1...300000\\right]",
    "\\operatorname{length}\\left(\\operatorname{join}\\left(A,A\\right)\\right)",
  ]);
  expect(got[0]).toBe(20000);
  expect(got[1]).toBe((300000 * 300001 * 600001) / 6);
  expect(got[2]).toBeNull();
  expect(got[4]).toBe(600000);
  const message = await driver.evaluate(
    () => (window as any).Calc.expressionAnalysis.r2.errorMessage
  );
  expect(message).toBeTruthy();

  await driver.clean();
  return clean;
});

testWithPage("A field of arrows drawn as one list is right", async (driver) => {
  await values(driver, [
    "a=1",
    "X=\\left[1...12000\\right]",
    "\\left(\\frac{X}{1000}+t\\cos\\left(aX\\right),\\frac{X}{2000}+t\\sin\\left(aX\\right)\\right)",
  ]);
  // Moving the slider is what goes through the shortcuts again.
  await driver.evaluate(() => {
    (window as any).Calc.setExpression({ id: "r0", latex: "a=1.5" });
  });
  await driver.waitForSync();
  const drawn = await driver.evaluate(() => {
    const { branches } = (window as any).Calc.controller.grapher2d.graphSketches
      .r2;
    const at = [0, 1, 2, 500, 11999];
    return {
      count: branches.length as number,
      segments: at.map((i) => branches[i].segments as number[][]),
      middle: at.map((i) => branches[i].compiled.fn(0.5) as number[]),
    };
  });
  expect(drawn.count).toBe(12000);
  [0, 1, 2, 500, 11999].forEach((i, k) => {
    const X = i + 1;
    const [cos, sin] = [Math.cos(1.5 * X), Math.sin(1.5 * X)];
    const [line] = drawn.segments[k];
    expect(line).toHaveLength(4);
    expect(line[0]).toBeCloseTo(X / 1000, 13);
    expect(line[1]).toBeCloseTo(X / 2000, 13);
    expect(line[2]).toBeCloseTo(X / 1000 + cos, 13);
    expect(line[3]).toBeCloseTo(X / 2000 + sin, 13);
    expect(drawn.middle[k][0]).toBeCloseTo(X / 1000 + cos / 2, 13);
    expect(drawn.middle[k][1]).toBeCloseTo(X / 2000 + sin / 2, 13);
  });

  await driver.clean();
  return clean;
});
