/**
 * Starting points typed after the equation, and planar systems, live.
 *
 * Rafael's choices (2026-12-04): a start is typed in the ODE's own row, as
 * `{1,0}`; the field is plain slope marks of one length by default, with
 * length and shade by speed as options; labels on equilibria and cycles show
 * on hover. The numbers checked here are the ones the mock-up measured.
 */
import { clean, Driver, testWithPage } from "../../tests/puppeteer-utils";
import type { Calc as CalcType } from "#globals";

declare let Calc: CalcType;
declare let DSM: Window["DSM"];

interface SystemDiagnostics {
  names: [string, string];
  trajectories: number;
  equilibria: { x: number; y: number; kind: string }[];
  cycles: { period: number; stability: string }[];
}
interface Diagnostics {
  fields: number;
  segments: number;
  curves: number;
  systems: SystemDiagnostics[];
}
interface Bounds {
  left: number;
  right: number;
  bottom: number;
  top: number;
}

async function draw(
  driver: Driver,
  rows: string[],
  bounds: Bounds,
  owned = rows.length
) {
  await driver.evaluate(
    (latexes: string[], b: Bounds) => {
      Calc.setMathBounds(b);
      Calc.setExpressions(
        latexes.map((latex, i) => ({
          id: `ode-${i}`,
          latex,
          color: i ? "#c74440" : "#2d70b3",
        }))
      );
    },
    rows,
    bounds
  );
  await driver.waitForSync();
  await driver.page
    .waitForFunction(
      (count: number) => {
        const plugin = DSM.odeFields as unknown as {
          owned: Set<string>;
          diagnostics: { fields: number };
        };
        return plugin.owned.size === count && plugin.diagnostics.fields > 0;
      },
      { timeout: 5000 },
      owned
    )
    .catch(async (error) => {
      const state = await driver.evaluate(() => {
        const plugin = DSM.odeFields as unknown as {
          owned: Set<string>;
          statusText: (id: string) => string;
        };
        return {
          owned: [...plugin.owned],
          statuses: Calc.getExpressions().map((e) => plugin.statusText(e.id!)),
        };
      });
      throw new Error(`${String(error)} ${JSON.stringify(state)}`);
    });
  return await settle(driver);
}

/** Diagnostics once equilibria and cycles have been looked for. */
async function settle(driver: Driver) {
  await driver.page.waitForFunction(
    () => {
      const plugin = DSM.odeFields as unknown as {
        analyses: Map<string, { run?: unknown }>;
      };
      return [...plugin.analyses.values()].every((a) => !a.run);
    },
    { timeout: 20000 }
  );
  await new Promise((resolve) => setTimeout(resolve, 200));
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

const VAN_DER_POL = [
  "x'=y",
  String.raw`y'=\left(1-x^{2}\right)y-x\left\{0.5,0\right\}`,
];
const VIEW = { left: -5, right: 5, bottom: -4, top: 4 };

testWithPage(
  "a start typed after the equation: y' = x + y {0, 1}",
  async (driver) => {
    await driver.setBlank();
    await driver.focusIndex(0);
    // Typed as a person types it, so the row holds what Desmos makes of `{`.
    await driver.page.keyboard.type("y'=x+y{0,1");
    await driver.waitForSync();
    const latex = await driver.evaluate(
      () => (Calc.getExpressions()[0] as { latex?: string }).latex
    );
    expect(latex).toBe(String.raw`y'=x+y\left\{0,1\right\}`);
    await driver.page.keyboard.press("Escape");
    await driver.page.waitForFunction(
      () =>
        (DSM.odeFields as unknown as { diagnostics: { curves: number } })
          .diagnostics.curves === 1,
      { timeout: 5000 }
    );
    // The exact solution is checked after the curve is drawn.
    await driver.page.waitForFunction(
      () =>
        !(DSM.odeFields as unknown as { statusText: (id: string) => string })
          .statusText(Calc.getExpressions()[0].id!)
          .includes("looking for"),
      { timeout: 10000 }
    );
    const status = await driver.evaluate(() =>
      (
        DSM.odeFields as unknown as { statusText: (id: string) => string }
      ).statusText(Calc.getExpressions()[0].id!)
    );
    expect(status).toContain("Exact solution");
    expect(status).toContain("e^{x}");
    await driver.page.screenshot({
      path: "docs/assets/ode-fields-inline-start.png",
    });
    await driver.setBlank();
    return clean;
  },
  40000
);

testWithPage(
  "Van der Pol as a system: cycle period 6.6633, origin unstable",
  async (driver) => {
    await driver.setBlank();
    const { diagnostics, statuses } = await draw(driver, VAN_DER_POL, VIEW);
    const [system] = diagnostics.systems;
    if (!system?.cycles.length)
      throw new Error(JSON.stringify({ diagnostics, statuses }, null, 1));
    expect(system.names).toEqual(["x", "y"]);
    expect(system.trajectories).toBe(1);
    expect(system.cycles[0].stability).toBe("attracting");
    expect(Math.abs(system.cycles[0].period - 6.663287)).toBeLessThan(1e-3);
    expect(system.equilibria).toEqual([
      expect.objectContaining({ kind: "unstable spiral" }),
    ]);
    expect(statuses[0]).toContain("1 equilibrium, 1 cycle");
    // Default: plain slope marks of one length, one per grid point.
    expect(diagnostics.segments).toBeGreaterThan(100);
    await driver.page.screenshot({
      path: "docs/assets/ode-fields-system-vdp.png",
    });

    // The label shows on hover, over the origin's marker.
    const at = await driver.evaluate(() => {
      const graph = document
        .querySelector("canvas.dsm-ode-canvas")!
        .getBoundingClientRect();
      const b = Calc.graphpaperBounds.mathCoordinates;
      return [
        graph.left + ((0 - b.left) / (b.right - b.left)) * graph.width,
        graph.top + ((b.top - 0) / (b.top - b.bottom)) * graph.height,
      ];
    });
    await driver.page.mouse.move(at[0] + 2, at[1] + 1);
    await driver.page.waitForFunction(
      () =>
        (
          DSM.odeFields as unknown as { hovered?: { lines: string[] } }
        ).hovered?.lines[0].startsWith("Unstable spiral"),
      { timeout: 3000 }
    );
    await new Promise((resolve) => setTimeout(resolve, 100));
    await driver.page.screenshot({
      path: "docs/assets/ode-fields-system-vdp-hover.png",
    });
    await driver.page.mouse.move(5, 5);
    await driver.setBlank();
    return clean;
  },
  60000
);

testWithPage(
  "arrows, and length and shade by speed",
  async (driver) => {
    await driver.setBlank();
    await driver.setPluginSetting("ode-fields", "marks", "arrows");
    await driver.setPluginSetting("ode-fields", "speedLength", true);
    await driver.setPluginSetting("ode-fields", "speedColor", true);
    const shared = String.raw`\left(x^{2}+y^{2}-1\right)\left(x^{2}+y^{2}-4\right)\left(x^{2}+y^{2}-9\right)`;
    const { diagnostics } = await draw(
      driver,
      [
        String.raw`x'=-20y-x${shared}\left\{1.5,0\right\}`,
        String.raw`y'=20x-y${shared}\left\{2.5,0\right\}`,
      ],
      { left: -4.5, right: 4.5, bottom: -3.7, top: 3.7 }
    );
    const [system] = diagnostics.systems;
    const stabilities = system.cycles.map((c) => c.stability).sort();
    // From between the rings: r = 1 and 3 attract, r = 2 repels, found from
    // both sides but kept once.
    expect(stabilities).toEqual(["attracting", "attracting", "repelling"]);
    await driver.page.screenshot({
      path: "docs/assets/ode-fields-system-rings-speed.png",
    });
    await driver.setPluginSetting("ode-fields", "marks", "slope");
    await driver.setPluginSetting("ode-fields", "speedLength", false);
    await driver.setPluginSetting("ode-fields", "speedColor", false);
    await driver.page.waitForFunction(() => !DSM.delaySetPluginSettings);
    await driver.setBlank();
    return clean;
  },
  90000
);

testWithPage(
  "x' and y' pair even uncoupled; y' alone stays a single ODE",
  async (driver) => {
    await driver.setBlank();
    let { diagnostics } = await draw(
      driver,
      ["x'=x", String.raw`y'=-y\left\{1,1\right\}\left\{-1,1\right\}`],
      { left: -3, right: 3, bottom: -2.5, top: 2.5 }
    );
    expect(diagnostics.systems).toHaveLength(1);
    expect(diagnostics.systems[0].trajectories).toBe(2);
    expect(diagnostics.systems[0].equilibria).toEqual([
      expect.objectContaining({ kind: "saddle" }),
    ]);
    await driver.setBlank();
    ({ diagnostics } = await draw(
      driver,
      [String.raw`y'=-y\left\{1,1\right\}`],
      { left: -3, right: 3, bottom: -2.5, top: 2.5 }
    ));
    expect(diagnostics.systems).toHaveLength(0);
    expect(diagnostics.curves).toBe(1);
    await driver.setBlank();
    return clean;
  },
  60000
);

testWithPage(
  "Lotka–Volterra with sliders: a center at (γ/δ, α/β)",
  async (driver) => {
    await driver.setBlank();
    const { diagnostics, statuses } = await draw(
      driver,
      [
        String.raw`x'=\alpha x-\beta xy\left\{1,1\right\}`,
        String.raw`y'=\delta xy-\gamma y`,
        String.raw`\alpha=\frac{2}{3}`,
        String.raw`\beta=\frac{1}{3}`,
        "\\gamma=1",
        String.raw`\delta=\frac{1}{3}`,
      ],
      { left: -1, right: 8, bottom: -1, top: 6 },
      2
    );
    const center = diagnostics.systems[0].equilibria.find(
      (e) => e.kind === "center"
    );
    if (!center) throw new Error(JSON.stringify({ diagnostics, statuses }));
    expect(Math.abs(center.x - 3)).toBeLessThan(1e-6);
    expect(Math.abs(center.y - 2)).toBeLessThan(1e-6);
    await driver.page.screenshot({
      path: "docs/assets/ode-fields-system-lotka-volterra.png",
    });
    await driver.setBlank();
    return clean;
  },
  60000
);
