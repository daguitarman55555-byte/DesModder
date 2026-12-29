import {
  testWithPage,
  testWithPageAndOpts,
  type Driver,
} from "../../tests/puppeteer-utils";
import type { Calc as CalcType } from "#globals";

declare let Calc: CalcType;
declare let DSM: Window["DSM"];

const BUTTON = ".dsm-action-menu .dsm-icon-fluids";
const chip = (value: string) => `.dsm-fluids-chip[data-value="${value}"]`;

const tab = (n: number) =>
  `.dsm-fluids-tabs .dcg-segmented-control-btn:nth-child(${n})`;

const water = async (driver: Driver) =>
  await driver.evaluate(() => {
    const { water } = DSM.fluids!;
    const { shown } = (water as any).player;
    const pos: number[] = Array.from(shown?.to.pos ?? []);
    return {
      time: water.time,
      message: water.message,
      count: shown?.to.count as number,
      disc: shown?.to.disc as { active: boolean; x: number } | undefined,
      finite: pos.every(Number.isFinite),
      middle: pos.filter((_, i) => i % 2 === 0).reduce((a, b) => a + b, 0),
    };
  });
const waterReaches = async (driver: Driver, seconds: number) =>
  await driver.waitForFunction(
    (t) => DSM.fluids!.water.time > t,
    { timeout: 30000 },
    seconds
  );

/** The colour of the water's canvas at a point of the graph. */
const colourAt = async (driver: Driver, x: number, y: number) =>
  await driver.evaluate(
    async (x, y) => {
      // Read in the frame it is drawn in, before the browser clears it.
      const session = DSM.fluids!.water as any;
      const { left, right, bottom, top } =
        Calc.graphpaperBounds.mathCoordinates;
      return await new Promise<number[]>((resolve) =>
        requestAnimationFrame((now) => {
          session.draw(now);
          const canvas: HTMLCanvasElement = session.canvas;
          const gl = canvas.getContext("webgl2")!;
          const out = new Uint8Array(4);
          gl.readPixels(
            Math.round(((x - left) / (right - left)) * canvas.width),
            Math.round(((y - bottom) / (top - bottom)) * canvas.height),
            1,
            1,
            gl.RGBA,
            gl.UNSIGNED_BYTE,
            out
          );
          resolve([...out]);
        })
      );
    },
    x,
    y
  );

testWithPage(
  "Fluids: water stands on the graph, runs, and is pushed by the pointer",
  async (driver) => {
    // Wide enough for a tank between the expression list and the panel.
    await driver.page.setViewport({ width: 1280, height: 800 });
    await driver.enablePlugin("fluids");
    await driver.assertSelectorEventually(BUTTON);
    await driver.click(BUTTON);
    await driver.click(chip("rest"));
    await waterReaches(driver, 0.1);
    const before = await water(driver);
    expect(before.message).toBe("");
    expect(before.finite).toBe(true);
    expect(before.count).toBeGreaterThan(5000);

    // Water at the bottom of the tank, and nothing over it: the graph shows.
    const place = await driver.evaluate(() => DSM.fluids!.water.config.place!);
    const at = (x: number, y: number) =>
      [place.x + x * place.metre, place.y + y * place.metre] as const;
    const wet = await colourAt(driver, ...at(0.8, 0.15));
    const dry = await colourAt(driver, ...at(0.8, 0.5));
    expect(wet[3]).toBe(255);
    expect(wet[2]).toBeGreaterThan(wet[0]);
    expect(dry[3]).toBe(0);

    // A pull through it: the disc comes, and neither paper nor panel goes.
    const pixels = await driver.evaluate(
      (points) => {
        const box = document
          .querySelector("#dsm-fluids-water-canvas")!
          .getBoundingClientRect();
        const { left, right, bottom, top } =
          Calc.graphpaperBounds.mathCoordinates;
        return points.map(([x, y]) => [
          box.left + ((x - left) / (right - left)) * box.width,
          box.top + ((top - y) / (top - bottom)) * box.height,
        ]);
      },
      [at(0.3, 0.2), at(0.6, 0.2)]
    );
    const bounds = async () =>
      await driver.evaluate(() => Calc.graphpaperBounds.mathCoordinates.left);
    const left = await bounds();
    const { mouse } = driver.page;
    await mouse.move(pixels[0][0], pixels[0][1]);
    await mouse.down();
    await mouse.move(pixels[1][0], pixels[1][1], { steps: 20 });
    await driver.waitForFunction(() => {
      const { shown } = (DSM.fluids!.water as any).player;
      return shown.to.disc.active && Math.abs(shown.to.disc.x - 0.6) < 0.03;
    });
    await mouse.up();
    await driver.waitForFunction(
      () => !(DSM.fluids!.water as any).player.shown.to.disc.active
    );
    expect(await bounds()).toBe(left);
    await driver.waitForSelector(".dsm-fluids-menu");
    const after = await water(driver);
    expect(after.count).toBe(before.count);
    expect(after.finite).toBe(true);

    // Paused, the time stands; emptied, nothing is left on the paper.
    await driver.click(".dsm-fluids-play");
    const { time } = await water(driver);
    await new Promise((resolve) => setTimeout(resolve, 300));
    expect((await water(driver)).time).toBe(time);
    await driver.click(".dsm-fluids-stop");
    await driver.assertSelectorNot("#dsm-fluids-water-canvas");

    // The tunnel is Vector Tools', and the panel can switch that on. One
    // fluid at a time: the tunnel empties the tank, and water stops the wind.
    await driver.disablePlugin("vector-tools");
    await driver.click(chip("dam"));
    await driver.click(tab(2));
    await driver.click(".dsm-fluids-vector-tools");
    await driver.assertSelectorEventually(".dsm-vector-tools-fluid-start");
    await driver.click(".dsm-vector-tools-fluid-start");
    await driver.assertSelectorNot("#dsm-fluids-water-canvas");
    const wind = async () =>
      await driver.evaluate(() => DSM.vectorTools!.getConfig().fluid.mode);
    expect(await wind()).toBe("windTunnel");
    await driver.click(tab(1));
    await driver.click(chip("dam"));
    expect(await wind()).toBe("off");
    await driver.click(".dsm-fluids-stop");
    await driver.disablePlugin("vector-tools");

    await driver.disablePlugin("fluids");
    await driver.setBlank();
  },
  60000
);

testWithPage(
  "Fluids: the fine water runs, and a lost solver begins again",
  async (driver) => {
    await driver.enablePlugin("fluids");
    await driver.assertSelectorEventually(BUTTON);
    await driver.click(BUTTON);
    await driver.click(chip("fine"));
    await driver.click(chip("slosh"));
    await waterReaches(driver, 0.02);
    const fine = await water(driver);
    expect(fine.finite).toBe(true);
    expect(fine.count).toBeGreaterThan(20000);
    await driver.click(chip("normal"));
    await waterReaches(driver, 0.05);
    await driver.evaluate(() => {
      const session = DSM.fluids!.water as any;
      session.worker.onerror({ message: "stopped by the test" });
    });
    await waterReaches(driver, 0.1);
    expect((await water(driver)).message).toContain("began again");
    await driver.click(".dsm-fluids-stop");
    await driver.disablePlugin("fluids");
    await driver.setBlank();
  },
  60000
);

testWithPage(
  "Fluids: graphs hold the water, and shaded shapes push it",
  async (driver) => {
    await driver.page.setViewport({ width: 1280, height: 800 });
    await driver.enablePlugin("fluids");
    await driver.evaluate(() => {
      Calc.setMathBounds({ left: -1, right: 11, bottom: -1, top: 7 });
      Calc.setExpressions([
        { id: "bowl", latex: "y=0.5(x-2.5)^2+0.5" },
        { id: "k", latex: "k=1.5" },
        { id: "disc", latex: "(x-k)^2+(y-1.6)^2<0.1" },
      ]);
      const { water } = DSM.fluids!;
      (water as any).set({ place: { x: 0, y: 0, metre: 5 }, detail: "normal" });
    });
    // Where the water is, in the graph's units, and how much of it is wrong.
    const look = async () =>
      await driver.evaluate(() => {
        const { shown } = (DSM.fluids!.water as any).player;
        const { pos, count, solid } = shown.to;
        const k = Calc.controller.getItemModel("k") as any;
        const at = Number(k.latex.split("=")[1]);
        const points = Array.from({ length: count }, (_, i) => [
          5 * pos[2 * i],
          5 * pos[2 * i + 1],
        ]);
        const bowl = (x: number) => 0.5 * (x - 2.5) ** 2 + 0.5;
        return {
          solid: Boolean(solid),
          over: points.filter(([x, y]) => y > bowl(x)).length,
          onCurve: points.filter(([x, y]) => Math.abs(y - bowl(x)) < 0.02)
            .length,
          inDisc: points.filter(([x, y]) => Math.hypot(x - at, y - 1.6) < 0.25)
            .length,
        };
      });
    await driver.waitForFunction(() => {
      const { graphSketches } = Calc.controller.getGrapher() as any;
      return graphSketches.bowl && graphSketches.disc;
    });
    await driver.evaluate(() => DSM.fluids!.water.start("rest"));
    await waterReaches(driver, 0.2);
    const first = await look();
    expect(first.solid).toBe(true);
    expect(first.over).toBeGreaterThan(200);
    expect(first.onCurve).toBe(0);
    expect(first.inDisc).toBe(0);

    // While the disc moves, Desmos draws it where the water shown has it.
    const apart = await driver.evaluate(async () => {
      const { water } = DSM.fluids as any;
      const grapher = Calc.controller.getGrapher() as any;
      const middle = (points: ArrayLike<number>) => {
        let [low, high] = [Infinity, -Infinity];
        for (let i = 0; i < points.length; i += 2) {
          low = Math.min(low, points[i]);
          high = Math.max(high, points[i]);
        }
        return (low + high) / 2;
      };
      const sent = new Map<number, number>();
      const tell = water.tell.bind(water);
      water.tell = (m: any) => {
        if (m.type === "shapes")
          sent.set(m.shapes.number, 5 * middle(m.shapes.fills[0]));
        tell(m);
      };
      let [most, seen, k] = [0, 0, 1.5];
      for (let n = 0; n < 60; n++) {
        k += n < 30 ? 0.01 : -0.01;
        Calc.setExpression({ id: "k", latex: `k=${k.toFixed(3)}` });
        await new Promise((resolve) => requestAnimationFrame(resolve));
        const { from, to, mix } = water.player.shown;
        const at = from.shapes + mix * (to.shapes - from.shapes);
        const wet = sent.get(Math.round(at));
        const held = water.curves.held?.get("disc");
        const drawn = held ?? grapher.graphSketches.disc.branches;
        // Desmos's branchMode 7 is a region's outline.
        const outline = drawn.find(
          (b: any) => b.branchMode === 7 && b.segments.length > 0
        );
        if (wet === undefined || !outline) continue;
        seen++;
        most = Math.max(most, Math.abs(wet - middle(outline.segments[0])));
      }
      delete water.tell;
      return { most, seen };
    });
    expect(apart.seen).toBeGreaterThan(20);
    expect(apart.most).toBeLessThan(0.011);

    // The disc goes through the water, and what the bowl holds stays in it.
    for (let k = 1.5; k < 3.4; k += 0.1)
      await driver.evaluate(async (k) => {
        Calc.setExpression({ id: "k", latex: `k=${k.toFixed(2)}` });
        await new Promise((resolve) => setTimeout(resolve, 50));
      }, k);
    const then = await driver.evaluate(() => DSM.fluids!.water.time);
    await waterReaches(driver, then + 0.4);
    const last = await look();
    expect(last.inDisc).toBe(0);
    expect(last.onCurve).toBe(0);
    expect(Math.abs(last.over - first.over)).toBeLessThan(0.03 * first.over);

    // Switched off, nothing stands in the water any more.
    await driver.evaluate(() => DSM.fluids!.water.setSolid(false));
    await driver.waitForFunction(
      () => (DSM.fluids!.water as any).player.shown.to.solid === null
    );
    await driver.evaluate(() => DSM.fluids!.water.stop());
    await driver.disablePlugin("fluids");
    await driver.setBlank();
  },
  60000
);

testWithPage(
  "Fluids: lava creeps where water runs, and a liquid can be made",
  async (driver) => {
    await driver.page.setViewport({ width: 1280, height: 800 });
    await driver.enablePlugin("fluids");
    await driver.assertSelectorEventually(BUTTON);
    await driver.click(BUTTON);
    /** How far the falling column has come by a quarter of a second. */
    const reach = async (liquid: string) => {
      await driver.click(chip(liquid));
      await driver.click(chip("dam"));
      await driver.waitForFunction(() => DSM.fluids!.water.time < 0.1);
      await waterReaches(driver, 0.25);
      return await driver.evaluate(() => {
        const { to } = (DSM.fluids!.water as any).player.shown;
        const across = Array.from(to.pos as Float32Array).filter(
          (_, i) => i % 2 === 0
        );
        across.sort((a, b) => a - b);
        return across[Math.floor(0.98 * across.length)];
      });
    };
    const water = await reach("water");
    const lava = await reach("lava");
    expect(lava).toBeLessThan(0.9 * water);

    await driver.click(".dsm-fluids-new-liquid");
    await driver.assertSelectorEventually(".dsm-fluids-editor");
    const own = await driver.evaluate(() => {
      const fluids = DSM.fluids!;
      fluids.changeLiquid(fluids.liquids.chosen, { viscosity: 7 });
      return fluids.liquids;
    });
    expect(own.chosen).toBe("own1");
    expect(own.custom[0].viscosity).toBe(7);
    await driver.click(".dsm-fluids-drop-liquid");
    await driver.assertSelectorNot(".dsm-fluids-editor");
    await driver.click(chip("water"));
    await driver.evaluate(() => DSM.fluids!.water.stop());
    await driver.disablePlugin("fluids");
    await driver.setBlank();
  },
  60000
);

testWithPage(
  "Fluids: liquids are placed by dragging, and the light one ends on top",
  async (driver) => {
    await driver.page.setViewport({ width: 1280, height: 800 });
    await driver.enablePlugin("fluids");
    await driver.assertSelectorEventually(BUTTON);
    await driver.click(BUTTON);
    // Where it fits, and not where the test before left it.
    await driver.evaluate(() =>
      (DSM.fluids!.water as any).set({ place: undefined })
    );
    await driver.click(chip("rest"));
    await waterReaches(driver, 0.05);
    const before = await water(driver);
    await driver.click(chip("place"));
    /** Drags across a part of the tank, in metres of it. */
    const drag = async (from: [number, number], to: [number, number]) => {
      const pixels = await driver.evaluate(
        (points) => {
          const { place } = DSM.fluids!.water.config;
          const box = document
            .querySelector("#dsm-fluids-water-canvas")!
            .getBoundingClientRect();
          const { left, right, bottom, top } =
            Calc.graphpaperBounds.mathCoordinates;
          return points.map(([x, y]) => [
            box.left +
              ((place!.x + x * place!.metre - left) / (right - left)) *
                box.width,
            box.top +
              ((top - place!.y - y * place!.metre) / (top - bottom)) *
                box.height,
          ]);
        },
        [from, to]
      );
      const { mouse } = driver.page;
      await mouse.move(pixels[0][0], pixels[0][1]);
      await mouse.down();
      await mouse.move(pixels[1][0], pixels[1][1], { steps: 20 });
      await mouse.up();
    };
    const kinds = async () =>
      await driver.evaluate(() => {
        const { to } = (DSM.fluids!.water as any).player.shown;
        const all = [0, 0, 0].map(() => ({ count: 0, height: 0 }));
        for (let i = 0; i < to.count; i++) {
          const kind = all[to.kinds?.[i] ?? 0];
          kind.count++;
          kind.height += to.pos[2 * i + 1];
        }
        return all.map(({ count, height }) => ({
          count,
          height: height / count,
        }));
      });
    const holds = async (kind: number) =>
      await driver.waitForFunction(
        (k) => (DSM.fluids!.water as any).player.shown.to.kinds?.includes(k),
        { timeout: 30000 },
        kind
      );
    // Oil at the bottom, in water's place; mercury into the air over it.
    await driver.click(chip("oliveOil"));
    await drag([0.3, 0.1], [0.6, 0.1]);
    await holds(1);
    await driver.click(chip("mercury"));
    await drag([0.7, 0.4], [0.8, 0.4]);
    await holds(2);
    const { time } = await water(driver);
    await waterReaches(driver, time + 1);
    const [still, oil, mercury] = await kinds();
    expect(oil.count).toBeGreaterThan(300);
    expect(mercury.count).toBeGreaterThan(200);
    expect(still.count).toBeLessThan(before.count);
    expect(still.count + oil.count + mercury.count).toBeGreaterThan(
      before.count
    );
    expect(oil.height).toBeGreaterThan(still.height);
    expect(mercury.height).toBeLessThan(still.height);
    const after = await water(driver);
    expect(after.finite).toBe(true);
    expect(after.message).toBe("");
    expect(after.disc?.active).toBe(false);

    // Another liquid to fill it with, and there is only that one.
    await driver.click(chip("push"));
    await driver.click(chip("honey"));
    await driver.waitForFunction(
      () => !(DSM.fluids!.water as any).player.shown.to.kinds
    );
    await driver.click(chip("water"));
    await driver.evaluate(() => DSM.fluids!.water.stop());
    await driver.disablePlugin("fluids");
    await driver.setBlank();
  },
  60000
);

testWithPage(
  "Fluids: a liquid is placed without a scene, in a tank that begins empty",
  async (driver) => {
    await driver.page.setViewport({ width: 1280, height: 800 });
    await driver.enablePlugin("fluids");
    await driver.assertSelectorEventually(BUTTON);
    await driver.click(BUTTON);
    await driver.evaluate(() => {
      DSM.fluids!.water.stop();
      (DSM.fluids!.water as any).set({ place: undefined });
    });
    await driver.click(chip("push"));
    await driver.click(chip("place"));
    await driver.click(chip("honey"));
    await waterReaches(driver, 0.05);
    expect((await water(driver)).count).toBe(0);
    const [x, y] = await driver.evaluate(() => {
      const { place } = DSM.fluids!.water.config;
      const { left, right, bottom, top } =
        Calc.graphpaperBounds.mathCoordinates;
      const box = document
        .querySelector("#dsm-fluids-water-canvas")!
        .getBoundingClientRect();
      const [x, y] = [
        place!.x + 0.5 * place!.metre,
        place!.y + 0.4 * place!.metre,
      ];
      return [
        box.left + ((x - left) / (right - left)) * box.width,
        box.top + ((top - y) / (top - bottom)) * box.height,
      ];
    });
    const { mouse } = driver.page;
    await mouse.move(x, y);
    await mouse.down();
    await mouse.move(x + 60, y, { steps: 10 });
    await mouse.up();
    await driver.waitForFunction(
      () => (DSM.fluids!.water as any).player.shown.to.count > 200
    );
    const { time } = await water(driver);
    await waterReaches(driver, time + 0.5);
    const after = await water(driver);
    expect(after.finite).toBe(true);
    expect(after.message).toBe("");
    // A scene still begins where one is picked, and that is not empty.
    await driver.click(chip("rest"));
    await driver.waitForFunction(
      () => (DSM.fluids!.water as any).player.shown?.to.count > 5000
    );
    await driver.click(chip("push"));
    await driver.click(".dsm-fluids-stop");
    await driver.disablePlugin("fluids");
    await driver.setBlank();
  },
  60000
);

testWithPageAndOpts(
  "Fluids: in 3D a drag places a liquid, and beside the tank it turns the graph",
  { path: "/3d", timeout: 60000 },
  async (driver) => {
    await driver.enablePlugin("fluids");
    const able = await driver.evaluate(async () =>
      Boolean(await (navigator as any).gpu?.requestAdapter())
    );
    if (!able) return;
    await driver.evaluate(() => {
      const fluids = DSM.fluids!;
      fluids.setLiquids({ chosen: "water", drag: "place", placed: "mercury" });
      fluids.tank.start("still");
    });
    await driver.waitForFunction(() => DSM.fluids!.tank.time > 0.05, {
      timeout: 30000,
    });
    const tank = async () =>
      await driver.evaluate(() => {
        const { tank, camera, contents } = DSM.fluids!.tank as any;
        return {
          count: tank.water.count as number,
          mixed: tank.water.mixed as boolean,
          camera: JSON.stringify(camera),
          list: contents.list.map(({ id }: { id: string }) => id),
        };
      });
    const before = await tank();
    // From the middle of the tank, seen on the screen.
    const box = await driver.evaluate(() => {
      const { left, top, width, height } = document
        .querySelector("#dsm-fluids-tank-canvas")!
        .getBoundingClientRect();
      return { left, top, width, height };
    });
    const { mouse } = driver.page;
    const drag = async (x: number, y: number) => {
      const [px, py] = [box.left + x * box.width, box.top + y * box.height];
      await mouse.move(px, py);
      await mouse.down();
      await mouse.move(px + 40, py, { steps: 10 });
      await mouse.up();
    };
    await drag(0.5, 0.4);
    await driver.waitForFunction(
      (n) => (DSM.fluids!.tank as any).tank.water.count > n + 1000,
      { timeout: 30000 },
      before.count
    );
    const after = await tank();
    expect(after.list).toEqual(["water", "mercury"]);
    expect(after.mixed).toBe(true);
    expect(after.camera).toBe(before.camera);

    await drag(0.02, 0.98);
    await driver.waitForFunction(
      (was) => JSON.stringify((DSM.fluids!.tank as any).camera) !== was,
      {},
      before.camera
    );

    // Filled with another, it holds only that.
    await driver.evaluate(() =>
      DSM.fluids!.setLiquids({ drag: "push", chosen: "oliveOil" })
    );
    expect(await tank()).toMatchObject({ mixed: false, list: ["oliveOil"] });
    await driver.evaluate(() => {
      DSM.fluids!.setLiquids({ chosen: "water" });
      DSM.fluids!.tank.stop();
    });
    await driver.disablePlugin("fluids");
  }
);

testWithPageAndOpts(
  "Fluids: in 3D a surface holds the water and pushes it",
  { path: "/3d", timeout: 60000 },
  async (driver) => {
    await driver.enablePlugin("fluids");
    const able = await driver.evaluate(async () =>
      Boolean(await (navigator as any).gpu?.requestAdapter())
    );
    await driver.evaluate(() =>
      Calc.setExpressions([
        { id: "floor", latex: "z=\\sin(x+k)-2.5" },
        { id: "k", latex: "k=0" },
      ])
    );
    await driver.waitForFunction(
      () => (Calc.controller as any).grapher3d.graphSketches.floor
    );
    await driver.evaluate(() => {
      DSM.fluids!.tank.start("still");
    });
    if (!able) {
      // No graphics card to run it on: it says so, and nothing breaks.
      await driver.waitForFunction(() => DSM.fluids!.tank.message !== "");
      await driver.evaluate(() => DSM.fluids!.tank.stop());
      return;
    }
    const reaches = async (t: number) =>
      await driver.waitForFunction(
        (t) => DSM.fluids!.tank.time > t,
        { timeout: 30000 },
        t
      );
    await reaches(0.2);
    // Under the floor's crest it is solid, and over its trough it is not.
    const off = async () =>
      await driver.evaluate(() => {
        const { solid } = (DSM.fluids!.tank as any).tank;
        const at = (x: number, z: number) =>
          solid.at((x + 5) / 10, (z + 5) / 10, 0.5) as number;
        return [at(Math.PI / 2, -2), at(-Math.PI / 2, -2)];
      });
    const [crest, trough] = await off();
    expect(crest).toBeLessThan(0);
    expect(trough).toBeGreaterThan(0);

    for (let k = 0.1; k < 1.5; k += 0.1)
      await driver.evaluate(async (k) => {
        Calc.setExpression({ id: "k", latex: `k=${k.toFixed(1)}` });
        await new Promise((resolve) => setTimeout(resolve, 40));
      }, k);
    await driver.evaluate(() => {
      DSM.fluids!.setLiquids({ chosen: "honey", gravity: "moon" });
    });
    const now = await driver.evaluate(() => DSM.fluids!.tank.time);
    await reaches(now + 0.3);
    const { message, count } = await driver.evaluate(() => {
      const { tank } = DSM.fluids! as any;
      return { message: tank.message, count: tank.tank.water.count };
    });
    expect(message).toBe("");
    expect(count).toBeGreaterThan(100000);
    const left = await driver.evaluate(() => {
      DSM.fluids!.setLiquids({ chosen: "water", gravity: "earth" });
      DSM.fluids!.tank.stop();
      return document.querySelectorAll("canvas[id^=dsm-fluids]").length;
    });
    expect(left).toBe(0);
    await driver.disablePlugin("fluids");
  }
);
