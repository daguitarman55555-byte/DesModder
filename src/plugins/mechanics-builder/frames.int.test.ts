/** Bars and joints in the live calculator: built by hand, dragged, driven, and sent to the graph. */
import { testWithPage, type Driver } from "../../tests/puppeteer-utils";
import type { Calc as CalcType } from "#globals";
import type MechanicsBuilder from ".";

declare let Calc: CalcType;
declare let DSM: Window["DSM"];

const PANEL = ".dsm-mechanics-menu";
const SHOTS = "docs/assets/mechanics-builder";
const wait = async (ms: number) =>
  await new Promise((resolve) => setTimeout(resolve, ms));

function frameTest(name: string, body: (driver: Driver) => Promise<void>) {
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
      } catch (e) {
        // what went wrong on the page says more than what it led to
        if (errors.length) throw new Error(errors.join("\n"));
        throw e;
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
const drag = async (driver: Driver, from: number[], to: number[]) => {
  const a = await pixels(driver, from[0], from[1]);
  const b = await pixels(driver, to[0], to[1]);
  await driver.page.mouse.move(a.x, a.y);
  await driver.page.mouse.down();
  await driver.page.mouse.move(b.x, b.y, { steps: 6 });
  await wait(60);
  await driver.page.mouse.up();
  await wait(60);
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
      joints: machine.joints.map((j) => ({
        id: j.id,
        hold: j.hold,
        at: [...sim.frames.posOf(j.id)!],
      })),
      bars: machine.bars.map((b) => `${b.type} ${b.a} ${b.b}`),
      drives: machine.comps.map((c) => c.drives),
      turns: machine.bars.map((b) => sim.frames.speedAt(b.id)),
      chosen: session.chosen,
      told: session.told,
      t: sim.t,
      off: sim.balance,
      stuck: sim.stuck,
    };
  });
const view = async (driver: Driver) => {
  await driver.evaluate(() =>
    Calc.setMathBounds({ left: -3, right: 8, bottom: -3.2, top: 6.3 })
  );
  await wait(200);
};

describe("Bars and joints in the builder", () => {
  frameTest(
    "a linkage is built by clicks, dragged and undone",
    async (driver) => {
      await view(driver);
      await take(driver, "Crank", "Slow crank");
      await click(driver, -1, 1);
      await click(driver, -1, 1.5);
      // one bar after another: from the crank, to a new joint, to a new one, and stop
      await take(driver, "Bar", "Steel bar");
      await click(driver, -1, 1.5);
      await click(driver, 1, 2.2);
      await click(driver, 1, 0.8);
      await driver.page.keyboard.press("Escape");
      let now = await look(driver);
      expect(now.bars).toEqual(["crank j1 j2", "link j2 j3", "link j3 j4"]);
      // the last joint is made a pin by a click on it
      await take(driver, "Joint", "Fixed pin");
      await click(driver, 1, 0.8);
      now = await look(driver);
      expect(now.joints.map((j) => j.hold)).toEqual(["pin", "free", "free", "pin"]); // prettier-ignore
      await drag(driver, [1, 0.8], [1.4, 0.8]);
      now = await look(driver);
      expect(now.joints[3].at[0]).toBeCloseTo(1.4, 1);
      await press(driver, "Undo");
      now = await look(driver);
      expect(now.joints[3].at[0]).toBeCloseTo(1, 1);
      await press(driver, "Play");
      await wait(1200);
      now = await look(driver);
      expect(now.stuck).toBeUndefined();
      expect(now.t).toBeGreaterThan(0.8);
      expect(now.turns[0]).toBeCloseTo(Math.PI, 0);
      await press(driver, "Pause");
      // a bar goes with one key, and what held nothing else goes with it
      const [b, c] = [now.joints[1].at, now.joints[2].at];
      await click(driver, (b[0] + c[0]) / 2, (b[1] + c[1]) / 2);
      now = await look(driver);
      expect(now.chosen).toBe("b2");
      await shot(driver, "bars-built");
      await driver.page.keyboard.press("Backspace");
      now = await look(driver);
      expect(now.bars).toEqual(["crank j1 j2", "link j3 j4"]);
    }
  );

  frameTest("a click with nothing begun leaves nothing", async (driver) => {
    await view(driver);
    await take(driver, "Bar", "Steel bar");
    await click(driver, 0, 1);
    await driver.page.keyboard.press("Escape");
    expect((await look(driver)).joints).toEqual([]);
  });

  frameTest("a joint let go on another becomes one with it", async (driver) => {
    await view(driver);
    await take(driver, "Bar", "Steel bar");
    await click(driver, -1, 1);
    await click(driver, 0, 1);
    await driver.page.keyboard.press("Escape");
    await take(driver, "Bar", "Oak pole");
    await click(driver, 1, 2);
    await click(driver, 2, 2);
    await driver.page.keyboard.press("Escape");
    await drag(driver, [1, 2], [0.02, 1.01]);
    const now = await look(driver);
    expect(now.joints).toHaveLength(3);
    expect(now.bars).toEqual(["link j1 j2", "link j2 j4"]);
  });

  frameTest("a motor put on a bar with a pin turns it", async (driver) => {
    await view(driver);
    await take(driver, "Joint", "Fixed pin");
    await click(driver, 0, 1);
    await take(driver, "Bar", "Steel bar");
    await click(driver, 0, 1);
    await click(driver, 0.8, 1);
    await driver.page.keyboard.press("Escape");
    await take(driver, "Motor", "Motor");
    await click(driver, 0.4, 1);
    expect((await look(driver)).drives).toEqual(["b1"]);
  });

  frameTest("every button shows its kinds with a picture", async (driver) => {
    for (const [name, kinds] of [
      ["Joint", 8],
      ["Bar", 8],
      ["Beam that bends", 7],
      ["Hanging rope", 5],
      ["Coil spring", 5],
      ["Ram", 4],
      ["Crank", 5],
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
      if (name === "Joint") await shot(driver, "bars-joint-kinds");
      if (name === "Crank") await shot(driver, "bars-crank-kinds");
      await press(driver, name);
    }
  });

  frameTest("the examples run without a stutter", async (driver) => {
    for (const [name, file] of [
      ["Four-bar", "bars-four"],
      ["Engine", "bars-engine"],
      ["Battery motor that drives a piston", "bars-motor"],
      ["Walking leg", "bars-leg"],
      ["Straight line", "bars-line"],
      ["Truss", "bars-truss"],
      ["Springy beam", "bars-beam"],
    ]) {
      await open(driver, name);
      if (file === "bars-engine") {
        const { joints } = await look(driver);
        await click(driver, joints[2].at[0], joints[2].at[1]);
        await press(driver, "Show");
      }
      await press(driver, "Play");
      // the beam is at the bottom of its swing then
      await wait(file === "bars-beam" ? 1150 : 1500);
      const now = await look(driver);
      await shot(driver, file);
      expect([file, now.stuck]).toEqual([file, undefined]);
      expect([file, now.t > 0.9]).toEqual([file, true]);
      await press(driver, "Pause");
      if (file === "bars-engine") await press(driver, "Hide");
    }
  });

  frameTest("no equation of any example is blank", async (driver) => {
    const names = await driver.evaluate(() =>
      [
        ...document.querySelector<HTMLSelectElement>(".dsm-mechanics-examples")!
          .options,
      ]
        .slice(1)
        .map((o) => o.text)
    );
    expect(names.length).toBeGreaterThan(20);
    await press(driver, "Show");
    const blank: string[] = [];
    let count = 0;
    for (const name of names) {
      await open(driver, name);
      const seen = await driver.evaluate(() => {
        const lines = [...document.querySelectorAll(".dsm-mechanics-math")];
        lines[0]?.scrollIntoView();
        return lines.map((e) => {
          const typeset = e.querySelector(".dcg-mq-root-block");
          const words = e.textContent?.startsWith("Too long");
          return words === true || Boolean(typeset?.textContent?.trim());
        });
      });
      count += seen.length;
      if (seen.includes(false)) blank.push(name);
      const file = {
        Engine: "bars-equations",
        Springy: "bars-equations-beam",
        Walking: "bars-equations-leg",
      }[name.split(/[ :]/)[0]];
      if (file) await shot(driver, file);
    }
    await press(driver, "Hide");
    expect(blank).toEqual([]);
    expect(count).toBeGreaterThan(100);
  });

  frameTest("linkages run as rows of the graph", async (driver) => {
    for (const name of [
      "Straight line",
      "Battery motor that drives a piston",
      "Walking leg",
    ]) {
      await open(driver, name);
      await press(driver, "Send to graph");
      await wait(1500);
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
        const began = performance.now();
        for (let i = 0; i < 100; i++)
          Calc.controller.dispatch({ type: "action-single-step", id: last.id });
        const each = (performance.now() - began) / 100;
        await new Promise((resolve) => setTimeout(resolve, 400));
        const t = await read("t_{ime}");
        const letter = String.fromCharCode(64 + s.machine.joints.length);
        const x = await read(`P_{${letter}}.x`);
        const y = await read(`P_{${letter}}.y`);
        s.reset();
        s.sim.advance(t);
        const at = s.sim.frames.posOf(s.machine.joints.at(-1)!.id)!;
        return { wrong, rows: list.length, each, t, seen: [x, y], at: [...at], told: s.told }; // prettier-ignore
      });
      // eslint-disable-next-line no-console
      console.log(name, JSON.stringify(told));
      expect(told.wrong).toEqual([]);
      expect(told.t).toBeGreaterThan(0.05);
      // a crank of its own takes a moment to get going in the builder
      const close = name === "Walking leg" ? 0.06 : 5e-3;
      expect(
        Math.hypot(told.seen[0] - told.at[0], told.seen[1] - told.at[1])
      ).toBeLessThan(close);
      if (name === "Straight line") await shot(driver, "bars-rows");
    }
  });
});
