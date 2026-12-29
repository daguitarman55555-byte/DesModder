import { addPart, emptyMachine } from "./model";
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
/** a part from the shelf: its button, and then one of its kinds, the first where none is named */
const take = async (driver: Driver, part: string, kind = "") => {
  await press(driver, part);
  await driver.page.evaluate((name) => {
    const cards = [
      ...document.querySelectorAll<HTMLButtonElement>(
        ".dsm-mechanics-choice .card"
      ),
    ];
    const card = cards.find((c) => !name || c.textContent === name);
    if (!card) throw new Error(`no kind ${name}`);
    card.click();
  }, kind);
};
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

function onSprings() {
  const m = emptyMachine();
  const gear = addPart(m, "gear", { props: { x: 0, y: 3, r: 0.6 } });
  const cart = addPart(
    m,
    "cart",
    { props: { free: 1, mw: 0.2 } },
    { x: 0.5, y: 1.4, th: 0.3, wa: 0, wb: 0 }
  );
  const block = addPart(
    m,
    "slider",
    { props: { m: 1.5 } },
    { x: -1, y: 0.8, th: -0.4 }
  );
  addPart(m, "spring", {
    path: [
      { id: gear.id, ox: 0.3, oy: 0 },
      { id: cart.id, ox: 0.4, oy: 0.1 },
    ],
    props: { k: 40, c: 1.5, s: 1 },
  });
  addPart(m, "spring", {
    path: [
      { id: cart.id, ox: -0.4, oy: 0 },
      { id: block.id, ox: 0.1, oy: 0.1 },
    ],
    props: { k: 25, s: 0.8 },
  });
  return m;
}

describe("Mechanics Builder in Desmos", () => {
  builderTest("an example opens, runs and is drawn in time", async (driver) => {
    for (const [name, file] of [
      ["Pendulum on a sprung cart", "cart"],
      ["Coupled carts", "coupled"],
      ["Balls falling", "balls"],
      ["Double pendulum", "double"],
      ["Atwood machine", "atwood"],
      ["Gear train", "gears"],
      ["Swinging Atwood", "swinging"],
      ["Rope, pulleys", "exam"],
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
      await press(driver, "Clear");
      await take(driver, "Rod and bob");
      await driver.page.mouse.click(x0, y0);
      await driver.page.mouse.click(x0 + 90, y0 + 60);
      await take(driver, "Spring and bob");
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

  builderTest("pulleys, ropes and gears by hand", async (driver) => {
    const box = await driver.page.evaluate(() => {
      const r = document
        .querySelector("canvas.dcg-graph-inner")!
        .getBoundingClientRect();
      return { x: r.left, y: r.top, w: r.width, h: r.height };
    });
    const { mouse } = driver.page;
    const click = async (x: number, y: number) => {
      await mouse.move(x, y);
      await mouse.click(x, y);
    };
    const drag = async (x: number, y: number, dx: number, dy: number) => {
      await mouse.move(x, y);
      await mouse.down();
      await mouse.move(x + dx, y + dy, { steps: 8 });
      await wait(60);
      await mouse.up();
    };
    const look = async () =>
      await driver.evaluate(() => {
        const s = (DSM.enabledPlugins["mechanics-builder"] as MechanicsBuilder)
          .session;
        const { sim } = s;
        return {
          types: s.machine.parts.map((p) => p.type),
          q: [...sim.q],
          told: s.told,
          undos: (s as any).undos.length as number,
          ropes: [...sim.ropes().values()].map((r) => ({
            length: r.length,
            arcs: r.arcs.length,
          })),
          L0: s.machine.parts.map((p) => p.props.L0).filter(Boolean),
          paths: s.machine.parts.flatMap((p) => (p.path ? [p.path] : [])),
        };
      });
    const at = async (id: string) =>
      await driver.page.evaluate((part) => {
        const s = (DSM.enabledPlugins["mechanics-builder"] as MechanicsBuilder)
          .session;
        const [x, y] = s.sim.posOf(part)!;
        const p = Calc.mathToPixels({ x, y });
        const r = document
          .querySelector("canvas.dcg-graph-inner")!
          .getBoundingClientRect();
        return { x: p.x, y: r.top + p.y };
      }, id);
    const X = box.x + box.w * 0.25;
    const Y = box.y + box.h * 0.3;

    // a pulley brings its rope and its blocks, and nothing else; the left block pulled down lifts the other
    await take(driver, "Pulley and blocks");
    await click(X, Y);
    expect((await look()).types).toEqual(["pulley"]);
    const left = await at("p1:a");
    const right = await at("p1:b");
    await drag(left.x, left.y, 0, 20);
    expect((await at("p1:a")).y - left.y).toBeCloseTo(20, 0);
    expect((await at("p1:b")).y - right.y).toBeCloseTo(-20, 0);
    // a rod hangs from its block
    await take(driver, "Rod and bob");
    const block = await at("p1:b");
    await click(block.x, block.y);
    await click(block.x + 40, block.y + 50);
    expect((await look()).types).toEqual(["pulley", "rod"]);
    await shot(driver, "pulley-by-hand");

    // a rope over two guide pulleys, with a ball on each end
    await press(driver, "Clear");
    for (const x of [X, X + 120]) {
      await take(driver, "Guide pulley");
      await click(x, Y);
    }
    for (const [x, y] of [
      [X - 40, Y + 130],
      [X + 160, Y + 100],
    ]) {
      await take(driver, "Ball");
      await click(x, y);
    }
    await take(driver, "Rope");
    await click(X - 40, Y + 130);
    await click(X, Y);
    await click(X + 120, Y);
    await click(X + 160, Y + 100);
    const laid = await look();
    expect(laid.types.filter((t) => t === "rope")).toHaveLength(1);
    // it goes over the top of both, as long as it is drawn
    expect(laid.paths[0].map((st: any) => st.s)).toEqual([
      undefined,
      1,
      1,
      undefined,
    ]);
    expect(laid.ropes[0].arcs).toBe(2);
    expect(laid.L0[0]).toBeCloseTo(laid.ropes[0].length, 3);
    await shot(driver, "rope-by-hand");
    // Escape gives up the next one, and leaves nothing to undo
    await take(driver, "Rope");
    await click(X, Y);
    await driver.page.keyboard.press("Escape");
    const after = await look();
    expect(after.types).toEqual(laid.types);
    expect(after.undos).toBe(laid.undos);

    // a gear that is put beside another goes against it; the rim turns both
    await press(driver, "Clear");
    await take(driver, "Gear", "Large gear");
    await click(X + 60, Y + 60);
    const hub = await at("p1");
    const scale = await driver.evaluate(() => {
      const { pixelCoordinates, mathCoordinates } = Calc.graphpaperBounds;
      return pixelCoordinates.width / mathCoordinates.width;
    });
    await take(driver, "Gear", "Small gear");
    await click(hub.x + 1.1 * scale, hub.y);
    const gears = await look();
    expect(gears.types).toEqual(["gear", "gear"]);
    expect(gears.q).toHaveLength(1);
    const read = async () =>
      await driver.evaluate(() => {
        const { sim } = (
          DSM.enabledPlugins["mechanics-builder"] as MechanicsBuilder
        ).session;
        return ["p1", "p2"].map((id) => sim.gearOf(id).angle);
      });
    await drag(hub.x + 0.5 * scale, hub.y, 0, -0.5 * scale);
    const [big, small] = await read();
    expect(big).toBeCloseTo(Math.PI / 4, 1);
    expect(small).toBeCloseTo((-big * 0.8) / 0.25, 9);
    await shot(driver, "gears-by-hand");
  });

  builderTest("the shelf shows every kind with its picture", async (driver) => {
    const shown = async () =>
      await driver.page.evaluate(() =>
        [
          ...document.querySelectorAll<HTMLElement>(
            ".dsm-mechanics-choice:not([hidden]) .card"
          ),
        ].map((card) => {
          const canvas = card.querySelector("canvas")!;
          const { data } = canvas
            .getContext("2d")!
            .getImageData(0, 0, canvas.width, canvas.height);
          let ink = 0;
          for (let i = 3; i < data.length; i += 4) if (data[i]) ink++;
          return { name: card.textContent, ink };
        })
      );
    for (const [part, file] of [
      ["Pivot", "pivot"],
      ["Rod and bob", "rod"],
      ["Spring and bob", "elastic"],
      ["Cart", "cart"],
      ["Sliding block", "slider"],
      ["Spring", "spring"],
      ["Ball", "ball"],
      ["Pulley and blocks", "pulley"],
      ["Guide pulley", ""],
      ["Rope", "rope"],
      ["Gear", "gear"],
      ["Ground", "ground"],
    ]) {
      await press(driver, part);
      const cards = await shown();
      expect(cards.length).toBeGreaterThan(1);
      for (const c of cards) expect([c.name, c.ink > 60]).toEqual([c.name, true]); // prettier-ignore
      if (file) await shot(driver, `kinds-${file}`);
    }
    // Escape closes it, and so does a press beside it
    await driver.page.keyboard.press("Escape");
    expect(await shown()).toEqual([]);
    await press(driver, "Gear");
    await driver.page.mouse.click(300, 500);
    expect(await shown()).toEqual([]);
  });

  builderTest(
    "the chosen part has its centre told, and Backspace takes it away",
    async (driver) => {
      const { page } = driver;
      const paper = await page.evaluate(() => {
        const r = document
          .querySelector("canvas.dcg-graph-inner")!
          .getBoundingClientRect();
        return { x: r.left + r.width * 0.3, y: r.top + r.height * 0.4 };
      });
      const told = async () =>
        await page.evaluate(
          () => document.querySelector(".dsm-mechanics-place")!.textContent
        );
      const types = async () =>
        await driver.evaluate(() =>
          (
            DSM.enabledPlugins["mechanics-builder"] as MechanicsBuilder
          ).session.machine.parts.map((p) => p.type)
        );
      expect(await told()).toBe("");
      await take(driver, "Gear");
      await page.mouse.click(paper.x, paper.y);
      const where = await onPage(driver, 0);
      const text = (v: number) => v.toFixed(3).replace("-", "−");
      expect(await told()).toBe(
        `Gear 1 Centre: (${text(where.math[0])}, ${text(where.math[1])}) m`
      );
      // it stands right above the equations
      expect(
        await page.evaluate(
          () =>
            document.querySelector(".dsm-mechanics-place")!.nextElementSibling!
              .textContent
        )
      ).toMatch(/^Equations/);
      // a row of the graph has the keys until the part is pressed again
      await driver.evaluate(() => {
        Calc.setExpression({ id: "mine", latex: "y=123" });
        Calc.controller.dispatch({
          type: "set-focus-location",
          location: { type: "expression", id: "mine" },
        } as any);
      });
      await wait(200);
      await page.keyboard.press("End");
      await page.keyboard.press("Backspace");
      const mine = async () =>
        await driver.evaluate(() => {
          const row = Calc.getState().expressions.list.find(
            (i) => i.id === "mine"
          );
          return row && "latex" in row ? row.latex : null;
        });
      expect(await mine()).toBe("y=12");
      expect(await types()).toEqual(["gear"]);
      await page.mouse.click(paper.x, paper.y);
      await shot(driver, "centre");
      await page.keyboard.press("Backspace");
      expect(await types()).toEqual([]);
      expect(await told()).toBe("");
      // the row is as it was, however often the key comes down
      await page.keyboard.press("Backspace");
      expect(await mine()).toBe("y=12");
      await press(driver, "Undo");
      expect(await types()).toEqual(["gear"]);
      // in a field of the panel it takes a figure, not the part
      await page.mouse.click(paper.x, paper.y);
      await page.focus(".dsm-mechanics-field input");
      await page.keyboard.press("Backspace");
      expect(await types()).toEqual(["gear"]);
    }
  );

  builderTest(
    "ground is drawn by hand, and a cart comes with none of it",
    async (driver) => {
      const { page } = driver;
      const { mouse } = page;
      const box = await page.evaluate(() => {
        const r = document
          .querySelector("canvas.dcg-graph-inner")!
          .getBoundingClientRect();
        return { x: r.left, y: r.top, w: r.width, h: r.height };
      });
      const [X, Y] = [box.x + 20, box.y + box.h * 0.45];
      const state = async () =>
        await driver.evaluate(() => {
          const s = (
            DSM.enabledPlugins["mechanics-builder"] as MechanicsBuilder
          ).session;
          return {
            types: s.machine.parts.map((p) => p.type),
            lines: s.machine.parts.map((p) => p.line?.length ?? 0),
            chosen: s.chosen,
            trails: s.machine.trails,
            told: s.told,
          };
        });
      await take(driver, "Cart");
      await mouse.click(X + 150, Y - 60);
      expect((await state()).types).toEqual(["cart"]);
      // it falls, for there is nothing under it
      const from = await onPage(driver, 0);
      await press(driver, "Play");
      await wait(500);
      await press(driver, "Pause");
      expect((await onPage(driver, 0)).y).toBeGreaterThan(from.y + 10);
      await press(driver, "Reset");
      // a hill and a valley, drawn
      await take(driver, "Ground", "Draw its shape");
      await mouse.move(X, Y);
      await mouse.down();
      for (let i = 0; i <= 60; i++)
        await mouse.move(X + 6 * i, Y + 70 * Math.sin(i / 14) + 0.7 * i);
      await mouse.up();
      const drawn = await state();
      expect(drawn.types).toEqual(["cart", "ground"]);
      expect(drawn.lines[1]).toBeGreaterThan(3);
      // each has a trail of its own, and one that stays
      const label = async (text: string) =>
        await page.evaluate((t) => {
          const l = [
            ...document.querySelectorAll<HTMLElement>(".dsm-mechanics-check"),
          ].find((x) => x.textContent === t);
          if (!l) throw new Error(`no ${t}`);
          l.querySelector("input")!.click();
        }, text);
      await mouse.click(from.x, from.y);
      expect((await state()).chosen).toBe("p1");
      await label("Leaves a trail");
      await label("Trail never disappears");
      expect((await state()).trails).toEqual({ p1: -1 });
      await take(driver, "Ball", "Heavy ball");
      await mouse.click(X + 60, Y - 90);
      await label("Leaves a trail");
      await take(driver, "Sliding block", "Loose block");
      await mouse.click(X + 260, Y - 150);
      await press(driver, "Play");
      await wait(1500);
      await shot(driver, "drawn-ground");
      await press(driver, "Pause");
      // a cart, a ball and a block fell on it: nothing is won or lost that is not in the books
      const off = await driver.evaluate(
        () =>
          (DSM.enabledPlugins["mechanics-builder"] as MechanicsBuilder).session
            .sim.balance
      );
      expect(Math.abs(off)).toBeLessThan(0.05);
      await press(driver, "Reset");
      // one way for ever, and a spring from the cart to nothing but a place
      await take(driver, "Ground", "For ever one way");
      await mouse.click(X + 40, Y + 190);
      await mouse.click(X + 140, Y + 192);
      await take(driver, "Spring");
      await mouse.click(from.x, from.y);
      await mouse.click(from.x + 20, from.y - 120);
      const all = await state();
      expect(all.types.slice(-3)).toEqual(["ground", "anchor", "spring"]);
      await mouse.click(X + 300, Y + 190);
      await shot(driver, "ground-one-way");
      expect((await state()).chosen).not.toBeNull();
    }
  );

  builderTest("a pulley and gears run as plain rows", async (driver) => {
    await press(driver, "Show");
    for (const name of ["Atwood machine", "Gear train", "turned", "springs"]) {
      const own = name === "turned" || name === "springs";
      await open(driver, own ? "Gear train" : name);
      if (name === "springs")
        // a cart and a block that are on nothing, held to a gear and to each other
        await driver.page.evaluate((m) => {
          (
            DSM.enabledPlugins["mechanics-builder"] as MechanicsBuilder
          ).session.open(m);
        }, onSprings());
      if (name === "turned")
        // the other gear first: the rod then hangs from one that is turned by it, with a dry hinge
        await driver.evaluate(() => {
          const s = (
            DSM.enabledPlugins["mechanics-builder"] as MechanicsBuilder
          ).session;
          const m = s.machine;
          const [big, small, rod] = m.parts;
          rod.props.Tc = 0.3;
          m.parts = [small, big, rod];
          s.open(m);
        });
      await press(driver, "Send to graph");
      await driver.waitForSync();
      const told = await driver.evaluate(async () => {
        const s = (DSM.enabledPlugins["mechanics-builder"] as MechanicsBuilder)
          .session;
        const { list } = Calc.getState().expressions;
        const analysis = Calc.expressionAnalysis;
        const wrong = list
          .filter((i) => analysis[i.id]?.isError)
          .map((i) => ["latex" in i ? i.latex : "", analysis[i.id]]);
        const [last] = list.slice(-1);
        const read = async (latex: string) => {
          const h = Calc.HelperExpression({ latex });
          return await new Promise<number>((resolve) => {
            let tries = 0;
            const poll = () =>
              Number.isFinite(h.numericValue) || ++tries > 100
                ? resolve(h.numericValue)
                : setTimeout(poll, 20);
            setTimeout(poll, 60);
          });
        };
        for (let i = 0; i < 100; i++)
          Calc.controller.dispatch({ type: "action-single-step", id: last.id });
        // the steps are done one by one, and this is read only when all of them are
        const end = 100 * (await read("h_{step}"));
        let t = 0;
        for (let k = 0; k < 60 && !(Math.abs(t - end) < 1e-9); k++) {
          await new Promise((resolve) => setTimeout(resolve, 150));
          t = await read("t_{ime}");
        }
        const rows: number[] = [];
        // the rows write φ as Desmos types it
        for (const c of s.sim.sys.coords)
          rows.push(await read(c.q.replace("\\varphi", "\\phi")));
        s.reset();
        // one call goes no further than there is time for in a picture
        for (let k = 0; k < 500 && s.sim.t < t - 1e-12; k++)
          s.sim.advance(Math.min(1 / 60, t - s.sim.t));
        return { wrong, t, end, rows, mine: [...s.sim.q] };
      });
      expect(told.wrong).toEqual([]);
      expect(told.t).toBeGreaterThan(0.05);
      expect(told.t).toBeCloseTo(told.end, 9);
      // which of them is off, where one is
      const off = told.rows.flatMap((x, i) =>
        Math.abs(x - told.mine[i]) < 1e-4 ? [] : [[name, i, x, told.mine[i]]]
      );
      expect(off).toEqual([]);
      await shot(
        driver,
        name.startsWith("A")
          ? "atwood-rows"
          : name.startsWith("G")
            ? "gears-rows"
            : `${name === "turned" ? "gears-turned" : name}-rows`
      );
      await driver.setBlank();
    }
  });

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
