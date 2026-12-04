/**
 * ODE Fields against a real Desmos.
 *
 * GPT Work's draft was tested in jsdom with Desmos's evaluator loaded, and never
 * in a browser: its own notes say Chromium could not start there. Everything
 * this plugin does that can go wrong goes wrong in the browser: the rewritten
 * change set reaching the real evaluator, the canvas sitting over the graph and
 * lining up with it, and the rows showing a status instead of a Desmos error.
 * A slope field can also have the right number of marks pointing the wrong way,
 * so the evidence is a picture as well as the counts.
 */
import { clean, Driver, testWithPage } from "../../tests/puppeteer-utils";
import type { Calc as CalcType } from "#globals";

declare let Calc: CalcType;
declare let DSM: Window["DSM"];

const CANVAS = "canvas.dsm-ode-canvas";

interface Diagnostics {
  fields: number;
  segments: number;
  curves: number;
  traceReasons: string[];
}

async function setRows(driver: Driver, rows: string[], owned = rows.length) {
  await driver.evaluate((latexes: string[]) => {
    Calc.setExpressions(
      latexes.map((latex, i) => ({ id: `ode-${i}`, latex, color: "#c74440" }))
    );
  }, rows);
  await driver.waitForSync();
  // The plugin scans 60 ms after a change and draws on the next frame, and a
  // loaded run can stretch that past any fixed pause; wait for the draw to
  // report the rows instead.
  await driver.page.waitForFunction(
    (count: number) => {
      const plugin = DSM.odeFields as unknown as {
        owned: Set<string>;
        diagnostics: { fields: number };
      };
      return (
        plugin.owned.size === count &&
        (count === 0 || plugin.diagnostics.fields > 0)
      );
    },
    { timeout: 5000 },
    owned
  );
  await new Promise((resolve) => setTimeout(resolve, 100));
}

async function diagnostics(driver: Driver): Promise<Diagnostics> {
  return await driver.evaluate(
    () => (DSM.odeFields as unknown as { diagnostics: Diagnostics }).diagnostics
  );
}

/**
 * Each row's diagnostic, as its action button reports it. Rows with none are
 * left out, so ordinary rows give an empty list.
 */
async function statuses(driver: Driver): Promise<string[]> {
  return await driver.evaluate(() => {
    const plugin = DSM.odeFields as unknown as {
      statusText: (id: string) => string;
    };
    return Calc.getExpressions()
      .map((e) => plugin.statusText(e.id ?? ""))
      .filter((text) => text !== "");
  });
}

/** The status of one row once the exact solver has finished with it. */
async function settledStatus(driver: Driver, id: string): Promise<string> {
  await driver.page.waitForFunction(
    (rowId: string) =>
      !(DSM.odeFields as unknown as { statusText: (id: string) => string })
        .statusText(rowId)
        .includes("looking for an exact solution"),
    { timeout: 10000 },
    id
  );
  return await driver.evaluate(
    (rowId: string) =>
      (
        DSM.odeFields as unknown as { statusText: (id: string) => string }
      ).statusText(rowId),
    id
  );
}

/** Whether Desmos itself reports an error on any row. */
async function desmosErrors(driver: Driver): Promise<string[]> {
  return await driver.evaluate(() => {
    const analysis = (
      Calc as unknown as {
        expressionAnalysis: Record<
          string,
          { isError?: boolean; errorMessage?: string }
        >;
      }
    ).expressionAnalysis;
    return Object.entries(analysis)
      .filter(([, a]) => a.isError)
      .map(([id, a]) => `${id}: ${a.errorMessage ?? "error"}`);
  });
}

testWithPage(
  "a native y' row draws a field and its initial value draws a curve",
  async (driver) => {
    await driver.setBlank();
    await setRows(driver, ["y'=x-y", "y\\left(0\\right)=1"]);
    await driver.assertSelector(CANVAS);
    const d = await diagnostics(driver);
    expect(d.fields).toBe(1);
    expect(d.segments).toBeGreaterThan(100);
    expect(d.curves).toBe(1);
    // Backwards, y = x − 1 + 2e^{−x} leaves the screen by a thousand screen
    // heights before reaching the end of the traced range, which is where it
    // is meant to stop.
    expect(d.traceReasons).toEqual(["growth-limit", "complete"]);
    // Nothing is added inside Desmos's rows any more.
    await driver.assertSelectorNot(".dsm-ode-status");
    expect(await settledStatus(driver, "ode-1")).toBe(
      "Exact solution, checked against the equation and the numerical curve: y=x-1+2e^{-x}"
    );

    // Panning inside the traced range reuses the curve instead of
    // integrating it again on every frame.
    const before = await driver.evaluate(() =>
      (DSM.odeFields as unknown as { traces: Map<string, unknown> }).traces.get(
        "ode-1"
      )
    );
    await driver.evaluate(() => {
      const m = Calc.graphpaperBounds.mathCoordinates;
      Calc.setMathBounds({
        left: m.left + 2,
        right: m.right + 2,
        bottom: m.bottom,
        top: m.top,
      });
    });
    await new Promise((resolve) => setTimeout(resolve, 200));
    const reused = await driver.evaluate(
      (old: unknown) =>
        JSON.stringify(
          (
            DSM.odeFields as unknown as { traces: Map<string, unknown> }
          ).traces.get("ode-1")
        ) === JSON.stringify(old),
      before
    );
    expect(reused).toBe(true);
    expect(await desmosErrors(driver)).toEqual([]);
    // What Desmos is handed in place of an ODE row must not look like anything
    // to it: an earlier mask, `y=0`, gave every row a slider.
    await driver.assertSelectorNot(".dcg-slider-container");
    const status = await statuses(driver);
    expect(status).toHaveLength(2);
    await driver.page.screenshot({ path: "docs/assets/ode-fields-linear.png" });

    await driver.setBlank();
    // The rescan is debounced by 60 ms and the canvas goes on the next frame.
    await new Promise((resolve) => setTimeout(resolve, 300));
    await driver.assertSelectorNot(CANVAS);
    return clean;
  },
  40000
);

testWithPage(
  "Leibniz, two slope branches and a second-order equation",
  async (driver) => {
    await driver.setBlank();
    await setRows(driver, [
      "\\frac{dy}{dx}=y\\left(1-y\\right)",
      "y\\left(0\\right)=0.1",
    ]);
    let d = await diagnostics(driver);
    expect(d.fields).toBe(1);
    expect(d.curves).toBe(1);
    await driver.page.screenshot({
      path: "docs/assets/ode-fields-logistic.png",
    });

    await setRows(driver, ["\\left(y'\\right)^{2}=y", "y\\left(0\\right)=1"]);
    d = await diagnostics(driver);
    expect(d.curves).toBe(2);
    await driver.page.screenshot({
      path: "docs/assets/ode-fields-two-branches.png",
    });

    await setRows(driver, [
      "y''=-y",
      "y\\left(0\\right)=1",
      "y'\\left(0\\right)=0",
    ]);
    d = await diagnostics(driver);
    expect(d.curves).toBe(1);
    expect(await desmosErrors(driver)).toEqual([]);
    await driver.page.screenshot({
      path: "docs/assets/ode-fields-second-order.png",
    });

    await driver.setBlank();
    return clean;
  },
  40000
);

testWithPage(
  "odd roots of negatives are real, as they are in Desmos",
  async (driver) => {
    await driver.setBlank();
    // Measured, not assumed: the unit tests take -2 as given.
    const desmos = await driver.evaluate(async () => {
      const read = async (latex: string) => {
        const helper = Calc.HelperExpression({ latex }) as unknown as {
          numericValue: number;
        };
        for (let i = 0; i < 50 && !Number.isFinite(helper.numericValue); i++)
          await new Promise((resolve) => setTimeout(resolve, 20));
        return helper.numericValue;
      };
      return [
        await read(String.raw`\left(-8\right)^{\frac{1}{3}}`),
        await read(String.raw`\sqrt[3]{-8}`),
      ];
    });
    expect(desmos).toEqual([-2, -2]);

    await setRows(driver, [String.raw`y'=\sqrt[3]{y}`]);
    const d = await diagnostics(driver);
    expect(d.fields).toBe(1);
    expect((await statuses(driver))[0]).toBe("ODE · x, y slope field");
    await driver.setBlank();
    return clean;
  },
  40000
);

testWithPage(
  "an ordinary function and its derivative stay Desmos's",
  async (driver) => {
    await driver.setBlank();
    await setRows(
      driver,
      ["f\\left(x\\right)=x^{2}", "y=f'\\left(x\\right)"],
      0
    );
    const d = await diagnostics(driver);
    expect(d.fields).toBe(0);
    expect(await statuses(driver)).toEqual([]);
    await driver.assertSelectorNot(CANVAS);
    await driver.setBlank();
    return clean;
  },
  40000
);

/**
 * Rafael's field, 2026-12-04: a planar system written as one slope. With
 * u = y − (3/10)sin 2x it is x′ = A x(x²−1) − x u, u′ = A u + x²(x²−1), with
 * A = ¼(½ − (x²−1)² − 2u²). The denominator vanishes on whole curves, so the
 * field has vertical tangents and its solution curves close into loops.
 */
const LOOP_FIELD = String.raw`y'=\frac{\frac{1}{4}\left(\frac{1}{2}-\left(x^{2}-1\right)^{2}-2\left(y-\frac{3}{10}\sin\left(2x\right)\right)^{2}\right)\left(y-\frac{3}{10}\sin\left(2x\right)\right)+x^{2}\left(x^{2}-1\right)}{\frac{1}{4}\left(\frac{1}{2}-\left(x^{2}-1\right)^{2}-2\left(y-\frac{3}{10}\sin\left(2x\right)\right)^{2}\right)x\left(x^{2}-1\right)-x\left(y-\frac{3}{10}\sin\left(2x\right)\right)}+\frac{3}{5}\cos\left(2x\right)`;

testWithPage(
  "a slope with vertical tangents along whole curves",
  async (driver) => {
    await driver.setBlank();
    await driver.evaluate(() =>
      Calc.setMathBounds({ left: -2.5, right: 2.5, bottom: -2, top: 2 })
    );
    await setRows(driver, [
      LOOP_FIELD,
      String.raw`y\left(0.5\right)=0.2`,
      String.raw`y\left(-1.2\right)=0.5`,
    ]);
    const d = await diagnostics(driver);
    expect(d.fields).toBe(1);
    expect(await desmosErrors(driver)).toEqual([]);
    // Both curves pass their vertical tangents and wind onto the cycles around
    // x = ±1. Neither stops at a vertical tangent any more.
    expect(d.curves).toBe(2);
    expect(d.traceReasons).not.toContain("domain");
    const status = await statuses(driver);
    expect(status[1]).toContain("Integral curve");
    expect(status[1]).not.toContain("Curve stopped");
    await driver.page.screenshot({
      path: "docs/assets/ode-fields-loop-field.png",
    });
    await driver.setBlank();
    return clean;
  },
  40000
);

/** y' = y² through (0, 1), restricted to the side of the pole it starts on. */
const POLE_SOLUTION = String.raw`y=\frac{1}{1-x}\left\{x<1\right\}`;

testWithPage(
  "the exact solution is offered on the row and added on request",
  async (driver) => {
    await driver.setBlank();
    await setRows(driver, ["y'=y^{2}", String.raw`y\left(0\right)=1`]);
    expect(await settledStatus(driver, "ode-1")).toContain(POLE_SOLUTION);
    // The diagnostic lives on the row's action strip, shown in edit-list mode,
    // where Pin Expressions' buttons are.
    await driver.enterEditListMode();
    await driver.assertSelector(".dsm-ode-add-exact", ".dsm-ode-status-button");
    await driver.page.screenshot({
      path: "docs/assets/ode-fields-exact-button.png",
    });
    await driver.click(".dsm-ode-add-exact");
    await driver.waitForSync();
    await driver.exitEditListMode();
    const added = (await driver.getState()).expressions.list.find(
      (item) => item.id === "ode-exact-ode-1"
    );
    expect(added && "latex" in added && added.latex).toBe(POLE_SOLUTION);
    // Desmos takes the restricted formula as an ordinary curve.
    expect(await desmosErrors(driver)).toEqual([]);
    await driver.page.screenshot({
      path: "docs/assets/ode-fields-exact-pole.png",
    });
    await driver.setBlank();
    return clean;
  },
  40000
);

testWithPage(
  "no elementary solution still draws, and says why there is no formula",
  async (driver) => {
    await driver.setBlank();
    await setRows(driver, [
      String.raw`y'=\cos\left(e^{y^{2}}\right)`,
      String.raw`y\left(0\right)=0`,
      String.raw`y\left(-4\right)=1.2`,
      String.raw`y\left(-6\right)=-1.5`,
    ]);
    const d = await diagnostics(driver);
    expect(d.curves).toBe(3);
    expect(d.traceReasons.every((r) => r === "complete")).toBe(true);
    expect(await settledStatus(driver, "ode-1")).toContain("no exact solution");
    await driver.page.screenshot({
      path: "docs/assets/ode-fields-no-elementary.png",
    });
    await driver.setBlank();
    return clean;
  },
  40000
);
