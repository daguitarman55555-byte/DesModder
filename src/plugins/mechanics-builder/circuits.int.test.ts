/** Circuits and motors in the live calculator: built by hand, switched, and sent to the graph. */
import { testWithPage, type Driver } from "../../tests/puppeteer-utils";
import type { Calc as CalcType } from "#globals";
import type MechanicsBuilder from ".";

declare let Calc: CalcType;
declare let DSM: Window["DSM"];

const PANEL = ".dsm-mechanics-menu";
const SHOTS = "docs/assets/mechanics-builder";
const wait = async (ms: number) =>
  await new Promise((resolve) => setTimeout(resolve, ms));

function circuitTest(name: string, body: (driver: Driver) => Promise<void>) {
  testWithPage(
    name,
    async (driver) => {
      const errors: string[] = [];
      driver.page.on("pageerror", (e) => errors.push(String(e)));
      try {
        await driver.page.setViewport({ width: 1280, height: 800 });
        await wait(300);
        await driver.click(".dsm-action-menu .dsm-icon-mechanics");
        await driver.page.waitForSelector(PANEL);
        await body(driver);
        expect(errors).toEqual([]);
      } finally {
        await driver.evaluate(() => {
          const plugin = DSM.enabledPlugins["mechanics-builder"];
          (plugin as MechanicsBuilder | undefined)?.session.clear();
        });
        await wait(700);
        await driver.page.waitForFunction(() => !DSM.delaySetPluginSettings);
        await driver.setBlank();
      }
    },
    60000
  );
}
const press = async (driver: Driver, text: string) =>
  await driver.page.evaluate((t) => {
    const b = [
      ...document.querySelectorAll<HTMLButtonElement>(".dsm-mechanics-button"),
    ].find((x) => x.textContent === t);
    if (!b) throw new Error(`no button ${t}`);
    b.click();
  }, text);
const take = async (driver: Driver, part: string, kind: string) => {
  await press(driver, part);
  await driver.page.evaluate((name) => {
    const cards = [
      ...document.querySelectorAll<HTMLButtonElement>(
        ".dsm-mechanics-choice .card"
      ),
    ];
    cards.find((c) => c.textContent === name)!.click();
  }, kind);
};
/** a place of the page, for the mouse */
const pixels = async (driver: Driver, x: number, y: number) =>
  await driver.page.evaluate(
    (a, b) => {
      const at = Calc.mathToPixels({ x: a, y: b });
      const box = document
        .querySelector("canvas.dcg-graph-inner")!
        .getBoundingClientRect();
      return { x: at.x, y: box.top + at.y };
    },
    x,
    y
  );
const click = async (driver: Driver, x: number, y: number) => {
  const at = await pixels(driver, x, y);
  await driver.page.mouse.move(at.x, at.y);
  await driver.page.mouse.click(at.x, at.y);
  await wait(40);
};
const open = async (driver: Driver, name: string) => {
  await driver.page.evaluate((text) => {
    const list = document.querySelector<HTMLSelectElement>(
      ".dsm-mechanics-examples"
    )!;
    list.value = [...list.options].find((o) => o.text.startsWith(text))!.value;
    list.dispatchEvent(new Event("change"));
  }, name);
  await wait(250);
};
const shot = async (driver: Driver, name: string) =>
  await driver.page.screenshot({
    path: `${SHOTS}-${name}.png` as `${string}.png`,
  });
const look = async (driver: Driver) =>
  await driver.evaluate(() => {
    const { session } = DSM.enabledPlugins[
      "mechanics-builder"
    ] as MechanicsBuilder;
    const { sim, machine } = session;
    return {
      comps: machine.comps.map((c) => ({
        id: c.id,
        type: c.type,
        x: c.x,
        y: c.y,
        turn: c.turn,
        drives: c.drives,
        amps: sim.board.current(sim.board.byId.get(c.id)!),
        closed: sim.board.byId.get(c.id)!.closed,
      })),
      wires: machine.wires.length,
      parts: machine.parts.map((p) => p.type),
      chosen: session.chosen,
      told: session.told,
      t: sim.t,
      speeds: Array.from(sim.w),
      off: sim.balance,
    };
  });

describe("Circuits in the builder", () => {
  circuitTest(
    "a lamp is wired by hand, switched on, and taken apart",
    async (driver) => {
      await driver.evaluate(() =>
        Calc.setMathBounds({ left: -3, right: 7, bottom: -2.2, top: 6.5 })
      );
      await wait(200);
      await take(driver, "Battery", "Battery, 9 V");
      await click(driver, -1, 0);
      await take(driver, "Switch", "Open switch");
      await click(driver, -1, 2);
      await take(driver, "Lamp and fuse", "Lamp, 9 V 5 W");
      // R turns it while it is in the hand
      await driver.page.keyboard.press("r");
      await click(driver, 1, 1);
      let now = await look(driver);
      expect(now.comps.map((c) => [c.type, c.x, c.y, c.turn])).toEqual([
        ["battery", -1, 0, 0],
        ["switch", -1, 2, 0],
        ["lamp", 1, 1, 1],
      ]);
      // from pin to pin by clicks
      await click(driver, -1.5, 0);
      await click(driver, -1.5, 2);
      await click(driver, -0.5, 2);
      await click(driver, 1, 1.5);
      // and by a drag
      const [a, b] = [
        await pixels(driver, 1, 0.5),
        await pixels(driver, -0.5, 0),
      ];
      await driver.page.mouse.move(a.x, a.y);
      await driver.page.mouse.down();
      await driver.page.mouse.move((a.x + b.x) / 2, a.y + 10, { steps: 4 });
      await driver.page.mouse.move(b.x, b.y, { steps: 4 });
      await driver.page.mouse.up();
      now = await look(driver);
      expect(now.wires).toBe(3);
      await press(driver, "Play");
      await wait(300);
      expect(Math.abs((await look(driver)).comps[2].amps)).toBeLessThan(1e-6);
      await click(driver, -1, 2);
      await wait(900);
      now = await look(driver);
      expect(now.comps[1].closed).toBe(true);
      expect(Math.abs(now.comps[2].amps)).toBeGreaterThan(0.4);
      expect(Math.abs(now.off)).toBeLessThan(1e-3);
      await click(driver, 1, 1);
      await wait(150);
      await press(driver, "Show");
      await wait(300);
      await shot(driver, "circuit-lamp");
      await press(driver, "Hide");
      // the lamp and its wires go with one key
      await driver.page.keyboard.press("Backspace");
      now = await look(driver);
      expect(now.comps.map((c) => c.type)).toEqual(["battery", "switch"]);
      expect(now.wires).toBe(1);
      await press(driver, "Undo");
      now = await look(driver);
      expect(now.comps.map((c) => c.type)).toEqual([
        "battery",
        "switch",
        "lamp",
      ]);
      expect(now.wires).toBe(3);
    }
  );

  circuitTest(
    "a click on a wire makes a joint; Escape forgets a wire",
    async (driver) => {
      await open(driver, "Battery, switch");
      const before = await look(driver);
      await take(driver, "Wire", "Wire");
      // the wire at the top right, between switch and lamp
      await click(driver, 1, 2.25);
      await click(driver, 0.5, 1.25);
      expect((await look(driver)).comps.length).toBe(before.comps.length + 2);
      await driver.page.keyboard.press("Escape");
      const now = await look(driver);
      expect(now.comps.filter((c) => c.type === "joint")).toHaveLength(1);
      expect(now.wires).toBe(before.wires + 1);
    }
  );

  circuitTest("every button shows its kinds with a picture", async (driver) => {
    for (const [name, kinds] of [
      ["Battery", 6],
      ["Diode and LED", 6],
      ["Motor", 6],
      ["Transistor", 4],
    ] as const) {
      await press(driver, name);
      await wait(120);
      const seen = await driver.evaluate(() =>
        [...document.querySelectorAll(".dsm-mechanics-choice .card")].map(
          (c) => {
            const canvas = c.querySelector("canvas")!;
            const { data } = canvas
              .getContext("2d")!
              .getImageData(0, 0, canvas.width, canvas.height);
            return data.some((x) => x > 0);
          }
        )
      );
      expect(seen).toEqual(new Array(kinds).fill(true));
      if (name === "Diode and LED") await shot(driver, "circuit-kinds");
      await press(driver, name);
    }
  });

  circuitTest("a motor put on a gear turns it", async (driver) => {
    await driver.evaluate(() =>
      Calc.setMathBounds({ left: -3, right: 5, bottom: -1.2, top: 3.8 })
    );
    await wait(200);
    await take(driver, "Gear", "Medium gear");
    await click(driver, 0, 2.5);
    await take(driver, "Motor", "Motor");
    await click(driver, 0, 2.5);
    let now = await look(driver);
    expect(now.comps[0].drives).toBe("p1");
    const [{ x, y }] = now.comps;
    // against the motor's pins it is joined to them without a wire
    await take(driver, "Battery", "Battery, 9 V");
    await click(driver, x, y - 1);
    await click(driver, x - 0.5, y - 1);
    await click(driver, x - 0.5, y);
    await click(driver, x + 0.5, y - 1);
    await click(driver, x + 0.5, y);
    await press(driver, "Play");
    await wait(1200);
    now = await look(driver);
    expect(now.wires).toBe(2);
    expect(now.speeds[0]).toBeGreaterThan(1);
    expect(Math.abs(now.off)).toBeLessThan(1e-2);
    await click(driver, x, y);
    await wait(150);
    await press(driver, "Show");
    await wait(400);
    await shot(driver, "circuit-motor");
  });

  circuitTest("the examples run without a stutter", async (driver) => {
    for (const [name, file] of [
      ["Coil and capacitor", "circuit-swing"],
      ["Alternating voltage", "circuit-diode"],
      ["Transistor that", "circuit-transistor"],
      ["Motor that winds", "circuit-winch"],
      ["Motor driving", "circuit-gears"],
      ["Electric cart", "circuit-cart"],
      ["Falling weight", "circuit-generator"],
    ]) {
      await open(driver, name);
      await press(driver, "Play");
      if (file === "circuit-transistor") {
        const at = await pixels(driver, -1, 2.75);
        await driver.page.mouse.move(at.x, at.y);
        await driver.page.mouse.down();
      }
      await wait(file === "circuit-generator" ? 650 : 1300);
      const now = await look(driver);
      await shot(driver, file);
      if (file === "circuit-transistor") {
        const led = now.comps.find((c) => c.type === "led")!;
        expect(led.amps).toBeGreaterThan(0.01);
        await driver.page.mouse.up();
        await wait(100);
        const after = (await look(driver)).comps.find((c) => c.type === "led")!;
        expect(after.amps).toBeLessThan(1e-4);
      }
      expect(now.told).not.toMatch(/answer|blew/);
      expect(now.t).toBeGreaterThan(0.4);
      await press(driver, "Pause");
    }
  });

  circuitTest(
    "a motor on a train of gears runs as rows of the graph",
    async (driver) => {
      await open(driver, "Motor driving");
      await press(driver, "Send to graph");
      await wait(1200);
      const told = await driver.page.evaluate(async () => {
        const { session: s } = DSM.enabledPlugins[
          "mechanics-builder"
        ] as MechanicsBuilder;
        const analysis = Calc.expressionAnalysis;
        const { list } = Calc.getState().expressions;
        const wrong = list
          .filter((i) => analysis[i.id]?.isError)
          .map((i) => ("latex" in i ? i.latex : ""));
        const [last] = list.slice(-1);
        const read = async (latex: string) => {
          const h = Calc.HelperExpression({ latex });
          return await new Promise<number>((resolve) => {
            const poll = () =>
              Number.isFinite(h.numericValue)
                ? resolve(h.numericValue)
                : setTimeout(poll, 20);
            setTimeout(poll, 60);
          });
        };
        for (let i = 0; i < 200; i++)
          Calc.controller.dispatch({ type: "action-single-step", id: last.id });
        await new Promise((resolve) => setTimeout(resolve, 400));
        const t = await read("t_{ime}");
        const [w, i] = [await read("v_{psi1}"), await read("I_{M1}")];
        s.reset();
        s.sim.advance(t);
        const e = s.sim.board.byId.get("c2")!;
        return { wrong, t, w, i, mine: [s.sim.w[0], e.y], told: s.told };
      });
      expect(told.wrong).toEqual([]);
      expect(told.t).toBeGreaterThan(0.1);
      expect(Math.abs(told.w / told.mine[0] - 1)).toBeLessThan(2e-3);
      expect(Math.abs(told.i / told.mine[1] - 1)).toBeLessThan(2e-3);
      await shot(driver, "circuit-rows");
    }
  );

  circuitTest("what can be sent has no row with an error", async (driver) => {
    for (const name of ["Coil and capacitor", "Motor that winds"]) {
      await open(driver, name);
      await press(driver, "Send to graph");
      await wait(1000);
      const rows = await driver.evaluate(() => {
        const analysis = Calc.expressionAnalysis;
        const { list } = Calc.getState().expressions;
        return {
          count: list.length,
          wrong: list.filter((i) => analysis[i.id]?.isError).map((i) => i.id),
        };
      });
      expect(rows.count).toBeGreaterThan(5);
      expect(rows.wrong).toEqual([]);
      await driver.setBlank();
    }
  });
});
