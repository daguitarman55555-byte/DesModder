/**
 * Five fields GPT Work designed to stress a slope-field renderer, run live.
 *
 * Each is a planar system written as one slope, so every one has vertical
 * tangents along whole curves and equilibria where the slope is 0/0. The
 * pictures are the evidence that the field and the integral curves look
 * right. The unit tests in `gallery.unit.test.ts` hold the same curves
 * against each system's exact invariant or its own planar integration.
 */
import { clean, Driver, testWithPage } from "../../tests/puppeteer-utils";
import type { Calc as CalcType } from "#globals";
import { GALLERY } from "./gallery.fixtures";

declare let Calc: CalcType;
declare let DSM: Window["DSM"];

interface Diagnostics {
  fields: number;
  curves: number;
  traceReasons: string[];
}

async function draw(
  driver: Driver,
  rows: string[],
  bounds: { left: number; right: number; bottom: number; top: number }
) {
  await driver.evaluate(
    (latexes: string[], b: typeof bounds) => {
      Calc.setMathBounds(b);
      Calc.setExpressions(
        latexes.map((latex, i) => ({
          id: `ode-${i}`,
          latex,
          color: "#2d70b3",
        }))
      );
    },
    rows,
    bounds
  );
  await driver.waitForSync();
  await driver.page.waitForFunction(
    (count: number) => {
      const plugin = DSM.odeFields as unknown as {
        owned: Set<string>;
        diagnostics: { fields: number };
      };
      return plugin.owned.size === count && plugin.diagnostics.fields > 0;
    },
    { timeout: 5000 },
    rows.length
  );
  await new Promise((resolve) => setTimeout(resolve, 150));
  return {
    diagnostics: await driver.evaluate(
      () =>
        (DSM.odeFields as unknown as { diagnostics: Diagnostics }).diagnostics
    ),
    statuses: await driver.evaluate(() => {
      const plugin = DSM.odeFields as unknown as {
        statusText: (id: string) => string;
      };
      return Calc.getExpressions().map((e) => plugin.statusText(e.id ?? ""));
    }),
  };
}

for (const field of GALLERY) {
  testWithPage(
    `gallery: ${field.name}`,
    async (driver) => {
      await driver.setBlank();
      const { diagnostics, statuses } = await draw(
        driver,
        [field.latex, ...field.initial],
        field.bounds
      );
      expect(diagnostics.fields).toBe(1);
      if (diagnostics.curves !== field.initial.length)
        throw new Error(JSON.stringify({ diagnostics, statuses }, null, 1));
      // No curve may report a failure: every initial value's status is a
      // curve, not "Curve stopped".
      for (const status of statuses.slice(1))
        expect(status).not.toContain("Curve stopped");
      await driver.page.screenshot({
        path: `docs/assets/ode-fields-gallery-${field.slug}.png`,
      });
      await driver.setBlank();
      return clean;
    },
    40000
  );
}
