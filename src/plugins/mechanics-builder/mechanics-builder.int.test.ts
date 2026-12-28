import { testWithPage, type Driver } from "../../tests/puppeteer-utils";
import type { Calc as CalcType } from "#globals";
import type MechanicsBuilder from ".";

declare let Calc: CalcType;
declare let DSM: Window["DSM"];

const BUTTON = ".dsm-action-menu .dsm-icon-mechanics";
const PANEL = ".dsm-mechanics-menu";
const SHOTS = "docs/assets/mechanics-builder";

/** leaves no machine behind: settings outlive the page */
function builderTest(name: string, body: (driver: Driver) => Promise<void>) {
  testWithPage(
    name,
    async (driver) => {
      const errors: string[] = [];
      driver.page.on("pageerror", (e) => errors.push(String(e)));
      driver.page.on("dialog", (d) => {
        d.accept().catch(() => {});
      });
      try {
        // another size of the window closes whatever panel is open
        await driver.page.setViewport({ width: 1280, height: 800 });
        await wait(300);
        await driver.click(BUTTON);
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
const open = async (driver: Driver, name: string) => {
  await driver.page.evaluate((text) => {
    const list = document.querySelector<HTMLSelectElement>(
      ".dsm-mechanics-examples"
    )!;
    list.value = [...list.options].find((o) => o.text.startsWith(text))!.value;
    list.dispatchEvent(new Event("change"));
  }, name);
  await wait(200);
};
const wait = async (ms: number) =>
  await new Promise((resolve) => setTimeout(resolve, ms));
const press = async (driver: Driver, text: string) =>
  await driver.page.evaluate((t) => {
    const b = [
      ...document.querySelectorAll<HTMLButtonElement>(".dsm-mechanics-button"),
    ].find((x) => x.textContent === t);
    if (!b) throw new Error(`no button ${t}`);
    b.click();
  }, text);
const session = () =>
  (DSM.enabledPlugins["mechanics-builder"] as MechanicsBuilder).session;
/** where a part is, on the page */
const onPage = async (driver: Driver, index: number) =>
  await driver.page.evaluate(
    (i, get) => {
      // eslint-disable-next-line @typescript-eslint/no-implied-eval, no-new-func
      const s = new Function(`return (${get})()`)() as ReturnType<
        typeof session
      >;
      const [x, y] = s.sim.posOf(s.machine.parts[i].id)!;
      // across it counts from the edge of the page, down it from the top of the paper
      const at = Calc.mathToPixels({ x, y });
      const box = document
        .querySelector("canvas.dcg-graph-inner")!
        .getBoundingClientRect();
      return { x: at.x, y: box.top + at.y, math: [x, y] };
    },
    index,
    session.toString()
  );
const shot = async (driver: Driver, name: string) =>
  await driver.page.screenshot({
    path: `${SHOTS}-${name}.png` as `${string}.png`,
  });

describe("Mechanics Builder in Desmos", () => {
  builderTest("an example opens, runs and is drawn in time", async (driver) => {
    for (const [name, file] of [
      ["Pendulum on a sprung cart", "cart"],
      ["Coupled carts", "coupled"],
      ["Balls falling", "balls"],
      ["Double pendulum", "double"],
    ]) {
      await open(driver, name);
      await press(driver, "Play");
      await wait(1500);
      const told = await driver.evaluate(() => {
        const s = (DSM.enabledPlugins["mechanics-builder"] as MechanicsBuilder)
          .session;
        const canvas = document.querySelector<HTMLCanvasElement>(
          "#dsm-mechanics-builder-canvas"
        )!;
        const ink = canvas
          .getContext("2d")!
          .getImageData(0, 0, canvas.width, canvas.height).data;
        let marks = 0;
        for (let i = 3; i < ink.length; i += 4) if (ink[i]) marks++;
        // what a picture costs, with nothing between them
        const n = 120;
        let begin = performance.now();
        for (let i = 0; i < n; i++) s.sim.advance(1 / 60);
        const step = (performance.now() - begin) / n;
        begin = performance.now();
        for (let i = 0; i < n; i++) (s as any).overlay.drawNow();
        const paint = (performance.now() - begin) / n;
        return { t: s.sim.t, stuck: s.sim.stuck, marks, step, paint };
      });
      // eslint-disable-next-line no-console
      console.log(name, JSON.stringify(told));
      expect(told.stuck).toBeUndefined();
      expect(told.t).toBeGreaterThan(1);
      expect(told.marks).toBeGreaterThan(1000);
      expect(told.step + told.paint).toBeLessThan(8);
      await shot(driver, file);
      await press(driver, "Pause");
    }
  });

  builderTest(
    "parts are placed, dragged and undone by hand",
    async (driver) => {
      const box = await driver.page.evaluate(() => {
        const r = document
          .querySelector("canvas.dcg-graph-inner")!
          .getBoundingClientRect();
        return { x: r.left, y: r.top, w: r.width, h: r.height };
      });
      const x0 = box.x + box.w * 0.3;
      const y0 = box.y + box.h * 0.3;
      const view = async () =>
        await driver.evaluate(() => JSON.stringify(Calc.graphpaperBounds));
      const before = await view();
      await press(driver, "Rod and bob");
      await driver.page.mouse.click(x0, y0);
      await driver.page.mouse.click(x0 + 90, y0 + 60);
      await press(driver, "Spring and bob");
      await driver.page.mouse.click(x0 + 90, y0 + 60);
      await driver.page.mouse.click(x0 + 130, y0 + 150);
      const types = async () =>
        await driver.evaluate(() =>
          (
            DSM.enabledPlugins["mechanics-builder"] as MechanicsBuilder
          ).session.machine.parts.map((p) => p.type)
        );
      expect(await types()).toEqual(["anchor", "rod", "elastic"]);
      // at rest a bob goes where it is put
      const from = await onPage(driver, 2);
      await driver.page.mouse.move(from.x, from.y);
      await driver.page.mouse.down();
      await driver.page.mouse.move(from.x - 40, from.y - 30, { steps: 4 });
      await wait(60);
      await driver.page.mouse.up();
      const to = await onPage(driver, 2);
      expect(Math.abs(to.x - from.x + 40)).toBeLessThan(2);
      expect(Math.abs(to.y - from.y + 30)).toBeLessThan(2);
      // a press that moves nothing is nothing to undo
      const undos = async () =>
        await driver.evaluate(
          () =>
            (DSM.enabledPlugins["mechanics-builder"] as any).session.undos
              .length
        );
      const many = await undos();
      await driver.page.mouse.click(to.x, to.y);
      expect(await undos()).toBe(many);
      // while it runs it is pulled there
      await press(driver, "Play");
      const at = await onPage(driver, 2);
      await driver.page.mouse.move(at.x, at.y);
      await driver.page.mouse.down();
      await driver.page.mouse.move(x0 + 60, y0 + 160, { steps: 4 });
      await wait(1200);
      await shot(driver, "pulled");
      const there = await onPage(driver, 2);
      await driver.page.mouse.up();
      expect(Math.hypot(there.x - x0 - 60, there.y - y0 - 160)).toBeLessThan(
        25
      );
      await press(driver, "Pause");
      // and the paper has not moved under any of it
      expect(await view()).toBe(before);
      await driver.page.evaluate(() => {
        const list = document.querySelectorAll<HTMLButtonElement>(
          ".dsm-mechanics-button"
        );
        [...list].find((x) => x.textContent === "Remove")!.click();
      });
      expect(await types()).toEqual(["anchor", "rod"]);
      await press(driver, "Undo");
      expect(await types()).toEqual(["anchor", "rod", "elastic"]);
      // an empty place still belongs to Desmos
      await driver.page.mouse.move(x0 + 20, y0 + box.h * 0.5);
      await driver.page.mouse.down();
      await driver.page.mouse.move(x0 + 80, y0 + box.h * 0.5, { steps: 4 });
      await driver.page.mouse.up();
      expect(await view()).not.toBe(before);
    }
  );

  builderTest("equations are shown, and run as plain rows", async (driver) => {
    await open(driver, "Double pendulum");
    await press(driver, "Show");
    await driver.page.waitForSelector(".dsm-mechanics-math .dcg-mq-root-block");
    await driver.page.evaluate(() => {
      document.querySelector(".dsm-mechanics-math")!.scrollIntoView();
    });
    await shot(driver, "equations");
    await press(driver, "Send to graph");
    await driver.waitForSync();
    const told = await driver.evaluate(async () => {
      const s = (DSM.enabledPlugins["mechanics-builder"] as MechanicsBuilder)
        .session;
      const analysis = Calc.expressionAnalysis;
      const wrong = Calc.getState()
        .expressions.list.filter((i) => analysis[i.id]?.isError)
        .map((i) => [i.id, "latex" in i ? i.latex : "", analysis[i.id]]);
      const [last] = Calc.getState().expressions.list.slice(-1);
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
      const steps = 200;
      for (let i = 0; i < steps; i++) {
        Calc.controller.dispatch({ type: "action-single-step", id: last.id });
      }
      await new Promise((resolve) => setTimeout(resolve, 400));
      const t = await read("t_{ime}");
      const th = await read("\\theta_{1}");
      s.reset();
      s.sim.advance(t);
      return {
        wrong,
        t,
        th,
        mine: s.sim.q[0],
        ticker: Calc.getState().expressions.ticker,
      };
    });
    expect(told.wrong).toEqual([]);
    expect(told.t).toBeGreaterThan(0.1);
    expect(Math.abs(told.th - told.mine)).toBeLessThan(1e-4);
    expect(told.ticker?.handlerLatex).toBe("S_{tep}");
    await shot(driver, "rows");
  });

  builderTest("a machine is there again after a reload", async (driver) => {
    await open(driver, "Elastic pendulum");
    await wait(900);
    await driver.page.waitForFunction(() => !DSM.delaySetPluginSettings);
    await driver.page.reload();
    await driver.page.waitForSelector(".dsm-pillbox-and-popover");
    await driver.click(BUTTON);
    await driver.page.waitForSelector(PANEL);
    const parts = await driver.evaluate(() =>
      (
        DSM.enabledPlugins["mechanics-builder"] as MechanicsBuilder
      ).session.machine.parts.map((p) => p.type)
    );
    expect(parts).toEqual(["anchor", "elastic"]);
    await driver.disablePlugin("mechanics-builder");
    expect(
      await driver.evaluate(
        () => document.querySelector("#dsm-mechanics-builder-canvas") === null
      )
    ).toBe(true);
    await driver.enablePlugin("mechanics-builder");
  });
});
