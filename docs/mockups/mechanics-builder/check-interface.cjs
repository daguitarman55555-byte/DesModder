// How the builder is used, with a real mouse and real keys: what may be typed as a number, moving
// through the panel with Tab, groups that are moved, lined up, turned, mirrored and locked, and one
// step of Undo for each thing done.
//   node docs/mockups/mechanics-builder/check-interface.cjs http://localhost:8766/ [folder for pictures]
const puppeteer = require("puppeteer");
const base = process.argv[2] ?? "http://localhost:8766/",
  pics = process.argv[3];
let ok = 0,
  bad = 0;
const is = (name, seen, answer) => {
  const right = JSON.stringify(seen) === JSON.stringify(answer);
  right ? ok++ : bad++;
  console.log(
    right ? "ok " : "BAD",
    name,
    right ? "" : `${JSON.stringify(seen)}, not ${JSON.stringify(answer)}`
  );
};
(async () => {
  const b = await puppeteer.launch({
    headless: true,
    defaultViewport: { width: 1360, height: 860 },
  });
  const p = await b.newPage();
  p.on("pageerror", (e) => is(e.message, 1, 0));
  await p.goto(`${base}mechanics-builder/`);
  await p.waitForFunction(
    () => typeof Eqs !== "undefined" && typeof Typing !== "undefined"
  );
  const wait = (ms = 220) => new Promise((r) => setTimeout(r, ms)),
    shot = (n) => pics && p.screenshot({ path: `${pics}/interface-${n}.png` }),
    px = (x, y) =>
      p.evaluate(
        (x, y) => {
          const r = calcHost.getBoundingClientRect(),
            o = calc.mathToPixels({ x, y });
          return [r.left + o.x, r.top + o.y];
        },
        x,
        y
      ),
    drag = async (from, to, keys = []) => {
      for (const k of keys) await p.keyboard.down(k);
      await p.mouse.move(...(await px(...from)));
      await p.mouse.down();
      await p.mouse.move(...(await px(...to)), { steps: 7 });
      await p.mouse.up();
      for (const k of keys) await p.keyboard.up(k);
      await wait();
    },
    click = async (at, shift) => {
      if (shift) await p.keyboard.down("Shift");
      await p.mouse.click(...(await px(...at)));
      if (shift) await p.keyboard.up("Shift");
      await wait();
    },
    key = async (...ks) => {
      for (const k of ks.slice(0, -1)) await p.keyboard.down(k);
      await p.keyboard.press(ks.at(-1));
      for (const k of ks.slice(0, -1)) await p.keyboard.up(k);
      await wait();
    },
    steps = () => p.evaluate(() => Ease.past.length),
    box = async (label) =>
      (
        await p.evaluateHandle(
          (label) =>
            [...document.querySelectorAll("#panel table.props tr")]
              .find((r) => r.cells[0].textContent.startsWith(label))
              .querySelector("input"),
          label
        )
      ).asElement(),
    type = async (label, v, end = "Enter") => {
      const h = await box(label);
      await h.click({ clickCount: 3 });
      await h.type(v);
      await key(end);
    },
    said = () => p.evaluate(() => document.getElementById("toast").textContent);
  await wait(800);

  // ------------------------------------------------ numbers as people write them
  const read = (list) =>
    p.evaluate((l) => l.map(([t, u]) => Typing.read(t, u).v ?? null), list);
  is(
    "numbers with units, commas and fractions",
    await read([
      ["5,2", "kg"],
      ["1e-3", "m"],
      ["4.7k", "Ω"],
      ["4.7k", "kΩ"],
      ["20 cm", "m"],
      ["12,000", "N/m"],
      ["1,234.5", ""],
      ["0,125", "m"],
      ["3/4", "m"],
      ["2(3+4)^2", "m"],
      ["180°", "rad"],
      ["100 µF", "F"],
      ["36 km/h", "m/s"],
      ["1 g/cm³", "kg/m³"],
      ["2 N/mm", "N/m"],
      ["300 K", "°C"],
      ["68 °F", "°C"],
      ["1 kWh", "J"],
      ["−3", "m"],
      ["5×10^-3", "m"],
      ["2*100", "m"],
      ["1/2*10^3", "m"],
      ["2*10+3", "m"],
      ["2x10^3", "m"],
      ["1e308 km", "m"],
    ]),
    [
      5.2,
      0.001,
      4700,
      4.7,
      0.2,
      12000,
      1234.5,
      0.125,
      0.75,
      98,
      +Math.PI.toPrecision(15),
      0.0001,
      10,
      1000,
      2000,
      26.85,
      20,
      3.6e6,
      -3,
      0.005,
      200,
      500,
      23,
      2000,
      null,
    ]
  );
  is(
    "  what is no number, or of another kind, is refused",
    await read([
      ["abc", "kg"],
      ["5 s", "kg"],
      ["1/0", "m"],
      ["1.5.2", "m"],
      ["5 m", "s"],
      ["2 1", "m"],
      ["(3", "m"],
      ["", "m"],
    ]),
    Array(8).fill(null)
  );

  // ------------------------------------------------ the same in the panel
  await p.evaluate(() => {
    emptyPlane();
    playing = false;
    syncPlay();
    const a = addPart("anchor", { props: { x: 0, y: 3 } }),
      r = addPart("rod", { parent: a.id, props: { l: 2, m: 1 } });
    state[`${r.id}:th`] = { q: 0.4, w: 0 };
    rebuild();
    takeSnapshot();
    fitBounds([-4, 6, -1, 4]);
    Ease.mark();
  });
  await wait(300);
  const bob = await p.evaluate(() => posOf(parts[1].id));
  await click(bob);
  const props = () => p.evaluate(() => ({ ...parts[1].props }));
  await type("bob mass", "750 g");
  is("750 g in a box of kilograms", (await props()).m, 0.75);
  await type("length", "1,5");
  is("1,5 is one and a half", (await props()).l, 1.5);
  await type("length", "abc");
  is("  a word changes nothing", (await props()).l, 1.5);
  is("  and is told", await said(), "“abc” is not a number. It stays 1.5.");
  const before = await steps();
  await type("length", "2 s");
  is(
    "  a second is not a metre",
    await said(),
    "“s” cannot be turned into m. It stays 1.5."
  );
  is("  no step of Undo for it", (await steps()) - before, 0);
  await type("length", "120 cm");
  await key("Control", "z");
  is("Enter, then Ctrl+Z takes the value back", (await props()).l, 1.5);
  await key("Control", "y");
  is("  and Ctrl+Y brings it again", (await props()).l, 1.2);
  // Tab goes on to the next box although the panel is written anew
  await click(await p.evaluate(() => posOf(parts[1].id)));
  await type("length", "1.4", "Tab");
  is(
    "Tab goes to the next box of the new panel",
    await p.evaluate(() => {
      const rows = [...document.querySelectorAll("#panel table.props tr")],
        i = rows.findIndex((r) => r.cells[0].textContent.startsWith("length"));
      return rows
        .slice(i + 1)
        .find((r) => r.querySelector("input:not(:disabled)"))
        .contains(document.activeElement);
    }),
    true
  );
  await key("Escape");

  // ------------------------------------------------ circuits: line up, space, turn, mirror, lock
  const lay = () =>
    p.evaluate(() => {
      emptyPlane();
      playing = false;
      syncPlay();
      const u = ckt.u,
        r = [
          [-9, 3],
          [-3, 1],
          [8, -2],
        ].map(([x, y]) => addComp("resistor", x * u, y * u, { R: 10 }));
      addWire([r[0], 1], [r[1], 0]);
      addWire([r[1], 1], [r[2], 0]);
      rewire();
      fitBounds([-14 * u, 14 * u, -8 * u, 8 * u]);
      Many.all();
      renderPanel();
      Ease.mark();
    });
  const at = () =>
      p.evaluate(() =>
        ckt.comps.map((c) => [
          +(c.x / ckt.u).toFixed(3),
          +(c.y / ckt.u).toFixed(3),
          c.r ?? 0,
        ])
      ),
    tool = async (title) => {
      const h = await p.evaluateHandle(
        (t) =>
          [...document.querySelectorAll("#panel button")].find(
            (x) => x.title.startsWith(t) || x.textContent === t
          ),
        title
      );
      await h.asElement().click();
      await wait();
    };
  await lay();
  await wait(300);
  const first = await at();
  await shot("group");
  let n = await steps();
  await tool("Top sides");
  is("top sides in line", await at(), [
    [-9, 3, 0],
    [-3, 3, 0],
    [8, 3, 0],
  ]);
  is("  one step of Undo", (await steps()) - n, 1);
  await tool("The same gap between all, side");
  is("evenly spaced: the outer two stay", await at(), [
    [-9, 3, 0],
    [-0.5, 3, 0],
    [8, 3, 0],
  ]);
  await key("Control", "z");
  await key("Control", "z");
  is("  Undo twice, and all is as it was", await at(), first);
  await p.evaluate(() => (Many.all(), renderPanel()));
  const spin = async (k, times) => {
    for (let i = 0; i < times; i++) await key(k);
  };
  await spin("r", 1);
  is(
    "R turns them as one: the first is now above the last",
    await p.evaluate(() => {
      const [a, , c] = ckt.comps;
      return [
        +((a.x - c.x) / ckt.u).toFixed(3),
        +((a.y - c.y) / ckt.u).toFixed(3),
      ];
    }),
    [5, 17]
  );
  await spin("r", 3);
  is("  four quarter turns change nothing", await at(), first);
  await spin("m", 1);
  is(
    "M mirrors: a resistor's first pin is now on its right",
    await p.evaluate(() =>
      ckt.comps.map((c) => Math.sign(pinAt(c, 0)[0] - pinAt(c, 1)[0]))
    ),
    [1, 1, 1]
  );
  await spin("m", 1);
  is("  twice, and nothing has changed", await at(), first);

  // the same current flows after a mirror and a turn, whatever way the parts look
  is(
    "a circuit works the same turned and mirrored",
    await p.evaluate(async () => {
      emptyPlane();
      const u = ckt.u,
        V = addComp("battery", -4 * u, 0, { V: 9 }),
        T = addComp("npn", 4 * u, 0),
        A = addComp("resistor", 0, 4 * u, { R: 1000 }),
        B = addComp("resistor", 4 * u, 4 * u, { R: 100 });
      const [plus, minus] = [0, 1],
        [base, collector, emitter] = [0, 1, 2];
      addWire([V, plus], [A, 0]);
      addWire([V, plus], [B, 0]);
      addWire([A, 1], [T, base]);
      addWire([B, 1], [T, collector]);
      addWire([T, emitter], [V, minus]);
      const flow = () => {
        rewire();
        for (let i = 0; i < 200; i++) ckt.board.step(1e-4);
        return ckt.board.current(ckt.at.get(B.id));
      };
      const one = flow();
      Many.all();
      Arrange.mirror();
      Arrange.turn();
      const two = flow();
      return Math.abs(one) > 1e-3 && Math.abs(two / one - 1) < 1e-9;
    }),
    true
  );

  await lay();
  await wait(300);
  await key("Escape");
  await click([(await at())[1][0] * 1, 0].map(() => 0));
  const mid = await p.evaluate(() => [ckt.comps[1].x, ckt.comps[1].y]);
  await click(mid);
  await key("l");
  await drag(mid, [mid[0] + 1, mid[1] + 1]);
  is("a locked part is not dragged", (await at())[1], first[1]);
  await key("ArrowUp");
  is("  nor pushed with the arrows", (await at())[1], first[1]);
  await key("Delete");
  is("  nor deleted", (await at()).length, 3);
  await click(mid);
  await key("l");
  await key("Delete");
  is("  L again, and Delete takes it away", (await at()).length, 2);

  // ------------------------------------------------ machines in a group
  await p.evaluate(() => {
    emptyPlane();
    playing = false;
    syncPlay();
    const c = addPart("cart", { props: { y: 2, M: 2 } });
    state[`${c.id}:x`] = { q: 0, w: 0 };
    addPart("spring", {
      parent: c.id,
      other: null,
      props: { k: 12, d: -3, s: 3, side: 0 },
    });
    rebuild();
    takeSnapshot();
    fitBounds([-5, 7, -1, 5]);
    Many.all();
    renderPanel();
    Ease.mark();
  });
  await wait(300);
  const stretch = () =>
    p.evaluate(() => {
      const [c, s] = parts;
      return [+(posOf(c.id)[0] - s.props.d).toFixed(3), +s.props.d.toFixed(2)];
    });
  await drag([0, 2], [2, 2]);
  const [len, wall] = await stretch();
  is("a cart and its spring go together, wall and all", len, 3);
  is("  as far as the mouse went", Math.abs(wall + 1) < 0.02, true);
  n = await steps();
  await key("ArrowRight");
  is("  the arrows too", (await stretch())[0], 3);
  is("  in one step of Undo", (await steps()) - n, 1);
  await key("Control", "d");
  is(
    "  and a copy of both",
    await p.evaluate(() => {
      const [c, s] = parts.slice(2);
      return +(posOf(c.id)[0] - s.props.d).toFixed(3);
    }),
    3
  );
  await shot("cart");

  // the ground stops a group as a whole
  await p.evaluate(() => {
    emptyPlane();
    playing = false;
    if (!env.collide) document.getElementById("collide").click();
    addPart("ground", { props: { y: 0 } });
    const B = addPart("ball", { mat: "glass" });
    weigh(B);
    state[`${B.id}:x`] = { q: 0, w: 0 };
    state[`${B.id}:y`] = { q: 1, w: 0 };
    addComp("resistor", 2, 1, { R: 10 });
    rebuild();
    rewire();
    fitBounds([-4, 6, -2, 4]);
    Many.choose([B.id]);
    ckt.sel = new Set([ckt.comps[0].id]);
    renderPanel();
    Ease.mark();
  });
  await wait(300);
  const apart = () =>
      p.evaluate(() => {
        const r = posOf(parts[1].id),
          c = ckt.comps[0];
        return [+(c.x - r[0]).toFixed(2), +(c.y - r[1]).toFixed(2)];
      }),
    were = await apart();
  await drag([0, 1], [1, -1.5]);
  is(
    "a ball and a resistor, pushed at the ground, stay together",
    await apart(),
    were
  );
  is(
    "  and above it",
    await p.evaluate(() => posOf(parts[1].id)[1] >= E.bobSize(parts[1]) - 1e-9),
    true
  );
  await drag(await p.evaluate(() => [ckt.comps[0].x, ckt.comps[0].y]), [3, -2]);
  is("  by the resistor too", await apart(), were);

  // ------------------------------------------------ menus and keys
  await lay();
  await key("Control", "a");
  const world = () => p.evaluate(() => !!document.querySelector(".pop[open]")),
    chosen = () => p.evaluate(() => Many.count());
  await p.click("#bar summary");
  is("a menu opens", await world(), true);
  await key("Escape");
  is(
    "  Escape puts the menu away, not the selection",
    [await world(), await chosen()],
    [false, 3]
  );
  const was = await p.evaluate(() => ckt.comps.map((c) => [c.x, c.y]));
  await click(was[0], false);
  await key("ArrowRight");
  is(
    "  after a press on the sheet the arrows move what is chosen",
    (await p.evaluate(() => ckt.comps[0].x)) - was[0][0],
    0.25
  );
  await p.evaluate(() => document.querySelector("#bar summary").focus());
  await key("Tab");
  await key("Shift", "Tab");
  await key("Space");
  is(
    "  Space on a menu opens it and does not start the time",
    [await world(), await p.evaluate(() => playing)],
    [true, false]
  );
  await key("Escape");
  is(
    "a wire between two pins that look the same way stays off its parts",
    await p.evaluate(() => {
      emptyPlane();
      const u = ckt.u,
        a = addComp("switch", 0, 4 * u),
        b = addComp("battery", 5 * u, -4 * u);
      let through = 0;
      for (const [i, j] of [
        [0, 1],
        [1, 0],
        [0, 0],
        [1, 1],
      ]) {
        ckt.wires.length = 0;
        const [p, q] = [pinAt(a, i), pinAt(b, j)];
        if (Math.sign(p[0] - a.x) !== Math.sign(q[0] - b.x)) continue;
        addWire([a, i], [b, j]);
        const path = wirePath(ckt.wires[0]);
        // the upright piece between the two ends of either part
        for (const c of [a, b]) {
          const x = [0, 1].map((k) => pinAt(c, k)[0]).sort((m, n) => m - n);
          for (const [X] of path.slice(1, -1))
            if (X > x[0] + 1e-9 && X < x[1] - 1e-9) through++;
        }
      }
      return through;
    }),
    0
  );

  // an example takes the place of what was built, and Undo returns to it
  await lay();
  await p.evaluate(() => Ease.mark());
  const steps0 = await steps();
  await p.evaluate(() => loadPreset("Triple pendulum"));
  await wait(500);
  const comps = () => p.evaluate(() => ckt.comps.length);
  is("an example opens in place of what was built", await comps(), 0);
  await key("Control", "z");
  await wait(300);
  is(
    "  Ctrl+Z brings that back, with its own steps",
    [await comps(), await steps()],
    [3, steps0]
  );
  await p.evaluate(() => loadPreset("Four ways to make power"));
  await wait(2500);
  await p.evaluate(() => {
    toast("");
    loadPreset("Triple pendulum");
  });
  is("  an example that was only watched is not kept", await said(), "");

  // ------------------------------------------------ several off the grid keep their shape
  for (const name of [
    "A robot that walks",
    "A walking leg (Jansen's linkage)",
  ]) {
    await p.evaluate((name) => {
      document.activeElement.blur();
      loadPreset(name);
      playing = false;
      syncPlay();
      Many.all();
      renderPanel();
    }, name);
    await wait(500);
    const spread = async (act) => {
        // bars lie between their joints and have no place of their own
        const at = () =>
            p.evaluate(() =>
              ckt.comps.filter((c) => !c.a).map((c) => [c.x, c.y])
            ),
          a = await at();
        await act();
        const b = await at(),
          d = b.map((v, i) => [v[0] - a[i][0], v[1] - a[i][1]]),
          far = Math.hypot(...d[0]);
        return [
          far > 0.05,
          Math.max(
            ...d.map((v) => Math.hypot(v[0] - d[0][0], v[1] - d[0][1]))
          ) < 1e-5,
        ];
      },
      grab = () =>
        p.evaluate(() => {
          const c = ckt.comps.find((x) => ["rbar", "joint"].includes(x.type));
          return [c.x, c.y];
        });
    is(
      `${name}, moved by an arrow, keeps its shape`,
      await spread(() => key("ArrowUp")),
      [true, true]
    );
    const [x, y] = await grab();
    is(
      "  and by the mouse",
      await spread(() => drag([x, y], [x + 0.31, y + 0.17])),
      [true, true]
    );
  }

  // ------------------------------------------------ two parts with one name
  await p.evaluate(() => {
    emptyPlane();
    fitBounds([-4, 6, -3, 4]);
  });
  const named = async (name, x, y) => {
    await p.mouse.click(...(await px(x, y)), { clickCount: 2 });
    await wait();
    await p.keyboard.type(name);
    await key("Enter");
    await key("Escape");
  };
  await named("ground", 0, -2);
  await named("battery", 0, 2);
  await named("resistor", 3, 2);
  const earths = () =>
    p.evaluate(() => ckt.comps.filter((c) => c.type === "ground").length);
  is("“ground” on an empty sheet is the machines' ground", await earths(), 0);
  await p.evaluate(() => {
    parts.length = 0;
    rebuild();
  });
  await p.reload();
  await p.waitForFunction(() => typeof Eqs !== "undefined");
  await wait(800);
  await p.evaluate(() => {
    emptyPlane();
    fitBounds([-4, 6, -3, 4]);
  });
  await named("battery", 0, 2);
  await named("ground", 0, 0);
  is("  beside a battery it is the circuit's", await earths(), 1);

  // ------------------------------------------------ a rope that came off its pulley while it ran
  await p.evaluate(() => {
    emptyPlane();
    addPart("pulley", { props: { x: 0, y: 3 } });
    rebuild();
    takeSnapshot();
    fitBounds([-4, 6, -3, 4]);
    Ease.mark();
    addComp("lamp", 3, 2);
    rewire();
    Ease.mark();
    playing = true;
    syncPlay();
  });
  await p.waitForFunction(() => parts[0].loose, { timeout: 30000 });
  await p.evaluate(() => {
    playing = false;
    syncPlay();
    ckt.comps[0].x = 3.5;
    Ease.mark(); // the step that is taken back was made after the rope came off
    window.kept = JSON.stringify(Ease.whole());
  });
  await key("Control", "z");
  await key("Control", "z");
  await key("Control", "z");
  await key("Control", "y");
  await key("Control", "y");
  await key("Control", "y");
  const hangs = () =>
    p.evaluate(async () => {
      playing = true;
      syncPlay();
      await new Promise((r) => setTimeout(r, 700));
      const r = [[...q].every(Number.isFinite), t > 0.1, playing];
      playing = false;
      syncPlay();
      return r;
    });
  is("undo and redo after a rope came off: it runs", await hangs(), [
    true,
    true,
    true,
  ]);
  await p.evaluate(() => Ease.open(JSON.parse(window.kept)));
  is("  and so does the file saved then", await hangs(), [true, true, true]);

  // ------------------------------------------------ the page
  await p.evaluate(() => emptyPlane());
  await wait(400);
  await shot("empty");
  is(
    "nothing in the panel is wider than it",
    await p.evaluate(() => {
      const P = document.getElementById("panel");
      return P.scrollWidth <= P.clientWidth;
    }),
    true
  );
  is(
    "every button and box has a name for a screen reader",
    await p.evaluate(
      () =>
        [...document.querySelectorAll("button, summary, input, select")].filter(
          (x) =>
            x.offsetParent &&
            !(
              x.textContent.trim() ||
              x.getAttribute("aria-label") ||
              x.title ||
              x.labels?.length ||
              x.placeholder
            )
        ).length
    ),
    0
  );
  for (const [w, h] of [
    [1000, 650],
    [1300, 700],
    [1360, 860],
  ]) {
    await p.setViewport({ width: w, height: h });
    await wait(400);
    is(
      `at ${w} points no button of the bar is off the page`,
      await p.evaluate(() =>
        Math.max(
          0,
          ...[...document.querySelectorAll("#bar > *")].map(
            (x) => x.getBoundingClientRect().right - innerWidth
          )
        )
      ),
      0
    );
    is(
      `at ${w} points the hints are clear of the buttons`,
      await p.evaluate(() => {
        const [a, b] = ["bar", "hint"].map((i) =>
          document.getElementById(i).getBoundingClientRect()
        );
        return b.top >= a.bottom - 1;
      }),
      true
    );
  }
  await b.close();
  console.log(`${ok} right, ${bad} wrong`);
  process.exit(bad ? 1 : 0);
})();
