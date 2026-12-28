// What the page tells about a system, on the page itself: the rows for Desmos run in a real Desmos
// calculator beside the engine, and the measured numbers are compared with closed forms.
//   node docs/mockups/mechanics-builder/check-graphs-page.cjs http://localhost:8766/ [only this]
const puppeteer = require("puppeteer");
const base = process.argv[2] ?? "http://localhost:8766/",
  only = process.argv[3];
let ok = 0,
  bad = 0;
const is = (name, right, seen) => {
  right ? ok++ : bad++;
  console.log(right ? "ok " : "BAD", name, right ? "" : JSON.stringify(seen));
};
/** [name, what is on the sheet, presses, the furthest the two may be apart] */
const RUNS = [
  ["a triple pendulum", `loadPreset("Triple pendulum")`, 250, 2e-5],
  [
    "the crane and its motor",
    `loadPreset("Motor-driven crane (sheet 2)")`,
    250,
    2e-4,
  ],
  [
    "its supply alternating, from t = 0.35 s on",
    `loadPreset("Motor-driven crane (sheet 2)");
     parts.find((p) => p.type === "motor").props.f = 1.3; rebuild();
     for (let i = 0; i < 1000; i++) P.rk4(q, w, 0.35 / 1000)`,
    250,
    2e-4,
  ],
  [
    "its switch open",
    `loadPreset("Motor-driven crane (sheet 2)");
     parts.find((p) => p.type === "motor").props.open = 1; w.fill(0); saveState(); rebuild()`,
    200,
    2e-4,
  ],
  [
    "two charges in E and B",
    `loadPreset("Charges between plates, in a magnetic field")`,
    300,
    5e-5,
  ],
  [
    "a double pendulum in thick air and wind",
    `loadPreset("Double pendulum (chaotic)"); env.air = 20; env.wind = 3; rebuild()`,
    250,
    2e-5,
  ],
  [
    "two carts with magnets, one of which turns",
    `clearAll(); env.collide = false;
     const a = addPart("cart", { props: { M: 1, y: 0, b: 0 } }),
       b = addPart("cart", { props: { M: 2, y: 0.4, b: 0 } });
     addPart("magnet", { parent: a.id, other: b.id, props: { mu1: 900, mu2: 700, r2: 0.2 } });
     state[a.id + ":x"] = { q: 0, w: 0 }; state[b.id + ":x"] = { q: 0.9, w: 0 }; rebuild();
     sys.coords.forEach((c, i) => { if (c.angle) q[i] = 1; }); saveState(); rebuild()`,
    250,
    2e-4,
  ],
  [
    "a cart that rolling friction slows",
    `clearAll();
     const a = addPart("cart", { props: { M: 2, y: 0, b: 0, crr: 0.05 } });
     state[a.id + ":x"] = { q: 0, w: 0.2 }; rebuild()`,
    400, // it stands still after 0.41 s
    1e-5,
  ],
  [
    "a block that slips on a cart",
    `clearAll();
     const a = addPart("cart", { props: { M: 2, y: 0, b: 0 } }),
       r = addPart("slider", { parent: a.id, props: { m: 1, k: 30, mus: 0.4, muk: 0.3 } });
     state[r.id + ":u"] = { q: 0.4, w: 0 }; rebuild()`,
    300,
    2e-5,
  ],
  [
    "a dry bearing that holds a rod up",
    `clearAll();
     const a = addPart("anchor", { props: { x: 0, y: 2 } }),
       r = addPart("rod", { parent: a.id, props: { l: 1, m: 1, Tc: 3 } });
     state[r.id + ":th"] = { q: 0.3, w: 0 }; rebuild()`,
    200,
    1e-9, // it does not move at all
  ],
  [
    "rolling friction under a pendulum, whose swing presses the cart down",
    `clearAll();
     const a = addPart("cart", { props: { M: 1, y: 0, b: 0, crr: 0.03 } }),
       r = addPart("rod", { parent: a.id, props: { l: 1, m: 2 } });
     state[a.id + ":x"] = { q: 0, w: 3 };
     state[r.id + ":th"] = { q: 1.2, w: 0 }; rebuild()`,
    300,
    3e-5,
  ],
  [
    "a dry hinge between two rods that both turn",
    `clearAll();
     const a = addPart("anchor", { props: { x: 0, y: 2 } }),
       r = addPart("rod", { parent: a.id, props: { l: 1, m: 1 } }),
       s = addPart("rod", { parent: r.id, props: { l: 0.7, m: 1, Tc: 1 } });
     state[r.id + ":th"] = { q: 1, w: 0 };
     state[s.id + ":th"] = { q: -0.5, w: 6 }; rebuild()`,
    250,
    6e-5,
  ],
];
(async () => {
  const b = await puppeteer.launch({
    headless: true,
    defaultViewport: { width: 1280, height: 900 },
  });
  const p = await b.newPage();
  p.on("pageerror", (e) => is(e.message, false));
  await p.goto(`${base}mechanics-builder/`);
  await p.waitForFunction(
    () => typeof Eqs !== "undefined" && typeof Scope !== "undefined"
  );
  for (const [name, make, presses, most] of RUNS) {
    if (only && !name.includes(only)) continue;
    const r = await p.evaluate(
      async (make, presses) => {
        (0, eval)(`{${make}}`);
        playing = false;
        const no = Eqs.beyond(sys);
        if (no.length) return { off: no };
        const R = Eqs.rows(Eqs.view()),
          host = document.createElement("div"),
          wait = (ms) => new Promise((r) => setTimeout(r, ms));
        host.style.cssText =
          "width:600px;height:400px;position:absolute;left:-2000px";
        document.body.append(host);
        const D = Desmos.GraphingCalculator(host, {
          actions: true,
          expressions: false,
          graphpaper: false,
        });
        D.setExpressions(R.list.map((latex, i) => ({ id: `r${i}`, latex })));
        const told = (i) => D.expressionAnalysis[`r${i}`];
        for (let k = 0; k < 1000 && !R.list.every((_, i) => told(i)); k++)
          await wait(25);
        const wrong = R.list.filter((_, i) => told(i)?.isError);
        const value = (name) => {
          const list = D.getState().expressions.list,
            s = list.find((e) => e.latex?.startsWith(`${name}=`)).latex;
          return +s.slice(name.length + 1).replace(/\\cdot10\^\{(.*)\}/, "e$1");
        };
        const clock = R.list.findIndex((s) => s.startsWith("t_{ime}=")),
          start = value("t_{ime}");
        for (let k = 0; k < presses; k++) {
          D.controller.dispatch({
            type: "action-single-step",
            id: `r${R.list.length - 1}`,
          });
          // the next press uses what this one has made: wait until Desmos has worked it out
          const due = start + (k + 1) * R.h;
          for (let m = 0; m < 4000; m++) {
            if (Math.abs(told(clock).evaluation?.value - due) < R.h / 2) break;
            await wait(0);
          }
        }
        await wait(300);
        const T = presses * R.h,
          n = Math.ceil(T * 11520),
          from = [...q];
        for (let i = 0; i < n; i++) P.rk4(q, w, T / n);
        const out = {
          wrong,
          off: Math.max(
            ...sys.coords.map((c, i) =>
              Math.abs(value(R.names.get(c.q)) - q[i])
            )
          ),
          went: Math.max(...from.map((x, i) => Math.abs(x - q[i]))),
        };
        D.destroy();
        host.remove();
        env.air = env.wind = 0;
        env.collide = true;
        return out;
      },
      make,
      presses
    );
    is(
      `Desmos runs ${name}: ${r.off?.toExponential?.(1)} off after ${presses} presses, ${r.went?.toFixed(3)} gone`,
      r.off < most && !r.wrong.length,
      r
    );
  }
  // every rate that can be measured, against the change of what it is the rate of
  if (!only || only === "rates") {
    const r = await p.evaluate(() => {
      const wrong = [],
        h = 1 / 23040;
      let tried = 0;
      for (const name of Object.keys(PRESETS)) {
        loadPreset(name);
        playing = false;
        if (!N.n) continue;
        for (let i = 0; i < 40; i++) P.rk4(q, w, 1 / 5760);
        if (P.touching(q)) continue;
        const all = parts.flatMap((x) =>
          Scope.offers({ kind: "part", id: x.id }).map((o) => [
            `${x.id} ${o[0]}`,
            o[3],
          ])
        );
        Scope.put({ kind: "whole" }, "H", { quiet: true });
        let now = t;
        const read = () => {
          Scope.step((now += h));
          return new Map(all.map(([k, f]) => [k, f()]));
        };
        const a = read();
        P.rk4(q, w, h);
        const b = read();
        P.rk4(q, w, h);
        const c = read();
        const of = [
          [/ v([xy].*)$/, " $1"],
          [/ a([xy].*)$/, " v$1"],
          [/ F([xy].*)$/, " p$1"],
          [/ w:/, " q:"],
        ];
        for (const [k, v] of b)
          for (const [is, to] of of) {
            const from = k.replace(is, to);
            if (!is.test(k) || !b.has(from)) continue;
            tried++;
            const rate = (c.get(from) - a.get(from)) / (2 * h);
            if (!(Math.abs(rate - v) < 1e-4 * (1 + Math.abs(v))))
              wrong.push([name, k, v, rate]);
          }
      }
      return { tried, wrong };
    });
    is(
      `${r.tried} velocities, accelerations, forces and rates, each against its own difference`,
      r.tried > 300 && !r.wrong.length,
      r.wrong.slice(0, 5)
    );
  }
  // pulls, stretches and energies against the formula
  if (!only || only === "forces") {
    const r = await p.evaluate(() => {
      const out = [],
        at = (kind, id) => (k) =>
          Scope.offers({ kind, id }).find((o) => o[0] === k)?.[3](),
        all = at("whole"),
        set = (make) => {
          clearAll();
          playing = false;
          const x = make();
          rebuild();
          Scope.put({ kind: "whole" }, "H", { quiet: true });
          Scope.step(1);
          return x;
        };
      const rod = set(() => {
        const a = addPart("anchor", { props: { x: 0, y: 2 } }),
          r = addPart("rod", { parent: a.id, props: { l: 2, m: 3 } });
        state[`${r.id}:th`] = { q: 0.7, w: 1.3 };
        return at("part", r.id);
      });
      out.push([
        "a rod pulls mg cos θ + mlω²",
        rod("Fr"),
        3 * 9.81 * Math.cos(0.7) + 3 * 2 * 1.3 ** 2,
      ]);
      for (const side of [-1, 1]) {
        const [cart, spring] = set(() => {
            const c = addPart("cart", { props: { M: 2, y: 0, b: 0 } }),
              s = addPart("spring", {
                parent: c.id,
                props: { k: 10, c: 2, s: 2, d: 4 * side, side: +(side > 0) },
              });
            state[`${c.id}:x`] = { q: 1.5 * side, w: 0.4 };
            return [at("part", c.id), at("part", s.id)];
          }),
          F = 10 * 0.5 - 2 * 0.4 * side,
          where = side < 0 ? "left" : "right";
        out.push(
          [
            `a spring to the ${where} is stretched by |d − x| − s`,
            spring("dL"),
            0.5,
          ],
          ["  and pulls k ΔL + c dL/dt", spring("Fs"), F],
          ["  which is the net force on the cart", cart("Fx"), F * side],
          [
            "  and holds ½k ΔL², nothing when it is not stretched",
            spring("EV"),
            1.25,
          ],
          [
            "  all of the energy: ½mv² + ½k ΔL²",
            all("H"),
            0.5 * 2 * 0.16 + 1.25,
          ]
        );
      }
      const hung = set(() => {
        const a = addPart("anchor", { props: { x: 0, y: 2 } }),
          r = addPart("elastic", {
            parent: a.id,
            props: { l0: 1, k: 40, m: 1 },
          });
        state[`${r.id}:r`] = { q: 1.3, w: 0 };
        state[`${r.id}:th`] = { q: 0, w: 0 };
        return at("part", r.id);
      });
      out.push(
        ["a hanging spring pulls k(r − l)", hung("Fs"), 12],
        ["  and leaves F − mg on its bob", hung("Fy"), 12 - 9.81]
      );
      return out;
    });
    for (const [name, seen, answer] of r)
      is(name, Math.abs(seen - answer) < 1e-9, [seen, answer]);
  }
  // a wall typed on the other side of the cart
  if (!only || only === "wall") {
    await p.evaluate(() => {
      clearAll();
      playing = false;
      const c = addPart("cart", { props: { M: 1, y: 0, b: 0 } }),
        s = addPart("spring", { parent: c.id, props: { k: 10, s: 2, d: -2 } });
      rebuild();
      selected = s.id;
      Side.pick("part");
      renderPanel();
    });
    const box = await p.evaluateHandle(() =>
      [...document.querySelectorAll("#panel table.props tr")]
        .find((r) => r.textContent.startsWith("wall position"))
        .querySelector("input")
    );
    await box.click({ clickCount: 3 });
    await box.type("2");
    await p.keyboard.press("Enter");
    const a = await p.evaluate(() => {
      const z = new Float64Array(1);
      P.accel(q, w, z);
      return z[0];
    });
    is(
      "a wall typed 2 m to the right, the spring's rest length: no pull",
      Math.abs(a) < 1e-12,
      a
    );
  }
  // reading a probe changes nothing: the same bits with accelerations measured and without
  if (!only || only === "bits") {
    const r = await p.evaluate(() =>
      [0, 1].map((measure) => {
        loadPreset("Things that break");
        playing = false;
        if (measure)
          for (const x of parts.filter((x) => x.type === "ball").slice(0, 4))
            Scope.put({ kind: "part", id: x.id }, "Fy", { quiet: true });
        for (let i = 0; i < 3000; i++) {
          P.rk4(q, w, 1 / 2880);
          Scope.step(t + (i + 1) / 2880);
        }
        return [...q, ...w].join();
      })
    );
    is(
      "3000 steps with hits end in the same bits with forces measured",
      r[0] === r[1],
      ""
    );
  }
  // a curve through the readings, the spectrum, the cursors and the table, on x = e^{−0.15t}…
  if (!only || only === "read") {
    await p.evaluate(() => {
      loadPreset("A spring and its graphs");
      playing = false;
      parts.find((x) => x.type === "spring").props.c = 0.3;
      rebuild();
    });
    const spring = await p.evaluate(() => {
      const c = parts.find((x) => x.type === "cart"),
        s = parts.find((x) => x.type === "spring");
      Scope.put({ kind: "part", id: c.id }, "x", { quiet: true });
      Scope.put({ kind: "part", id: c.id }, "vx", { quiet: true });
      Scope.show(true);
      Scope.first(0);
      for (let i = 1; i <= 2880 * 9; i++) {
        P.rk4(q, w, 1 / 2880);
        Scope.step(i / 2880);
      }
      return {
        m: c.props.M,
        k: s.props.k,
        c: 0.3,
        names: Scope.list.map((x) => x.name),
      };
    });
    const wait = (ms) => new Promise((r) => setTimeout(r, ms)),
      told = () => p.$eval("form.fit small", (x) => x.textContent),
      give = (text, what) =>
        Number(
          text
            .split(" · ")
            .find((x) => x.startsWith(what))
            ?.slice(what.length)
            .trim()
            .split(" ")[0]
            .replace("−", "-")
        );
    await wait(400);
    const at = spring.names.indexOf("x");
    await p.click("[data-do=fit]");
    await p.select("[data-fit=who]", String(at));
    await p.select("[data-fit=kind]", "damped");
    await p.click("form.fit button");
    const text = await told(),
      gone = spring.c / (2 * spring.m),
      omega = Math.sqrt(spring.k / spring.m - gone ** 2);
    is(
      "a fitted swing gives ω = √(k/m − (c/2m)²) and 2m/c",
      Math.abs(give(text, "ω") - omega) < 1e-5 &&
        Math.abs(give(text, "falls to 1/e in") - 1 / gone) < 1e-4,
      [text, omega, 1 / gone]
    );
    const drawn = await p.evaluate((at) => {
      const f = Scope.list.at(-1).d,
        x = Scope.list[at].d;
      let worst = 0;
      for (let i = 0; i < Scope.count(); i++)
        worst = Math.max(worst, Math.abs(f[i] - x[i]));
      return worst;
    }, at);
    is("  and its curve lies on the readings", drawn < 1e-8, drawn);
    const n = await p.evaluate(() => Scope.list.length);
    await p.select("[data-fit=kind]", "line");
    await p.click("form.fit button");
    is(
      "  another curve takes the place of the first",
      (await p.evaluate(() => Scope.list.length)) === n,
      n
    );
    const t = await p.evaluate(() => {
      const x = Scope.table(100),
        rows = x.text.split("\n").map((r) => r.split("\t"));
      return {
        rows: x.rows,
        wide: [...new Set(rows.map((r) => r.length))],
        head: rows[0],
        last: rows.at(-1).map(Number),
        t: Scope.list[0].d[Scope.count() - 1],
      };
    });
    is(
      "the table: 100 rows, the time and every probe, the last reading last",
      t.rows === 100 &&
        t.wide.join() === String(n + 1) &&
        t.head[0] === "t_{ime}" &&
        Math.abs(t.last[0] - 9) < 1e-9 &&
        Math.abs(t.last[1] - t.t) < 1e-11,
      t
    );
    await p.click("[data-do=tones]");
    await wait(600);
    const f = await p.evaluate((at) => Scope.list[at].tone?.top[0]?.f, at);
    is(
      "the spectrum's line is where the swing is",
      Math.abs(f - omega / 2 / Math.PI) < 0.005,
      [f, omega / 2 / Math.PI]
    );
    const back = await p.evaluate(() => {
      const d = JSON.parse(JSON.stringify(Scope.save()));
      while (Scope.list.length) document.querySelector(".probe button").click();
      Scope.open(d);
      return [Scope.save().list, d.list, Scope.save().tones].map((x) =>
        JSON.stringify(x)
      );
    });
    is(
      "saved and opened again: the same graphs",
      back[0] === back[1] && back[2] === "true",
      back
    );
  }
  // the question of the Analysis tab, asked on the page
  if (!only || only === "chaos") {
    const ask = async (setup) => {
      await p.evaluate((setup) => {
        (0, eval)(setup);
        playing = false;
        Side.pick("more");
        renderPanel();
      }, setup);
      const button = await p.evaluateHandle(() =>
        [...document.querySelectorAll("#panel button")].find(
          (b) => b.textContent === "Compare two starts"
        )
      );
      await p.waitForFunction((b) => b.offsetParent, { timeout: 5000 }, button);
      await button.click();
      await p.waitForFunction(() => chaosSeen?.sys === sys && !preciseBusy, {
        timeout: 50000,
      });
      return p.evaluate(() => ({
        text: [...document.querySelectorAll("#panel .precise-out .note")]
          .map((x) => x.textContent)
          .join(" "),
        cuts: chaosSeen.cuts.length,
        picture: !!document.querySelector("#panel .precise-out canvas"),
      }));
    };
    const wild = await ask(
      `loadPreset("Triple pendulum"); q.fill(2); w.fill(0); playing = false`
    );
    is(
      "three rods thrown high: a difference grows tenfold, and there is a picture",
      /grows tenfold/.test(wild.text) && wild.picture && wild.cuts > 5,
      wild
    );
    const calm = await ask(`loadPreset("A spring and its graphs")`);
    is(
      "a cart on a spring: no sign of chaos",
      /No sign of chaos/.test(calm.text),
      calm
    );
  }
  // a quarter of an hour: one reading that sticks out is still there, and a fit says what it is of
  if (!only || only === "long") {
    const r = await p.evaluate(async () => {
      loadPreset("A spring and its graphs");
      playing = false;
      while (Scope.list.length) document.querySelector(".probe button").click();
      Scope.put(
        { kind: "formula", id: "50/(1+(1000(t-200))^2)", unit: "N" },
        "f",
        { quiet: true }
      );
      Scope.show(true);
      Scope.first(0);
      const { frame } = Scope;
      let seen = () => {};
      Scope.frame = (m) => {
        frame(m);
        seen();
      };
      const drawn = () => new Promise((r) => (seen = r));
      for (let i = 1; i <= 2880 * 900; i++) {
        Scope.step(i / 2880);
        // what is old is folded together when a picture is drawn, which a page at rest seldom does
        if (i % 57600 === 0) await drawn();
      }
      const s = document.querySelector("[data-do=span]");
      s.value = [...s.options].find((o) => /whole run/.test(o.text)).value;
      s.onchange({ target: s });
      await new Promise((r) => setTimeout(r, 900));
      const told = document.querySelector(".probe small").textContent;
      document.querySelector("[data-do=fit]").click();
      document.querySelector("form.fit button").click();
      return [told, document.querySelector("form.fit small").textContent];
    });
    is(
      "after 15 minutes the highest is still the needle at 200 s",
      /to 50 N/.test(r[0]),
      r
    );
    is(
      "  and the fit says that it is of the last minute",
      /from 83\d\.?\d* s to 900 s/.test(r[1]),
      r
    );
  }
  // MORE
  await b.close();
  console.log(`${ok} right, ${bad} wrong`);
  process.exit(bad ? 1 : 0);
})();
