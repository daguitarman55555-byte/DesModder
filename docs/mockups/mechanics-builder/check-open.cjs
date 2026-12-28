/*
 * Substances in the open, the two pumps built of pieces, and the backgrounds, on the page itself.
 *   node check-open.cjs [address of docs/mockups]
 */
const puppeteer = require("../../../node_modules/puppeteer"),
  base = (process.argv[2] ?? "http://localhost:8766/").replace(/\/?$/, "/");
let ok = 0,
  bad = 0;
const is = (what, good, got = "") => {
  good ? ok++ : bad++;
  console.log(good ? "ok " : "BAD", what, typeof got === "string" ? got : JSON.stringify(got)); // prettier-ignore
};
(async () => {
  const b = await puppeteer.launch({ headless: require("../films-by-hand/shell.cjs"), args: ["--use-angle=gl", "--disable-gpu-vsync", "--disable-frame-rate-limit"], defaultViewport: { width: 1280, height: 800 } }); // prettier-ignore
  /** the example, and what is so in it at each of the times */
  const run = async (name, times, see) => {
    const p = await b.newPage(),
      errors = [];
    p.on("pageerror", (e) => errors.push(e.message));
    await p.goto(`${base}mechanics-builder/`);
    await p.waitForFunction(() => typeof Pumps !== "undefined" && typeof loadPreset === "function" && window.Desmos); // prettier-ignore
    await new Promise((r) => setTimeout(r, 1200));
    await p.evaluate((n) => {
      loadPreset(n);
      window.t0 = t;
      /** kg of one substance, of it solid, liquid and gas, and how warm it is on the average */
      window.kg = (k) => {
        const o = { m: 0, s: 0, l: 0, g: 0, T: 0 };
        for (const q of Phases.list) {
          if (q.k !== k) continue;
          o.m += q.m;
          o.T += q.m * q.T;
          o[q.gas ? "g" : q.solid ? "s" : "l"] += q.m;
        }
        o.T /= o.m || 1;
        return o;
      };
    }, name);
    const out = [];
    for (const T of times) {
      await p.waitForFunction((T) => t - window.t0 >= T, { timeout: 60000, polling: 100 }, T); // prettier-ignore
      out.push(await p.evaluate(see));
    }
    const scene = await p.evaluate(() => Backdrop.current());
    is(`${name}: no error`, !errors.length, errors);
    await p.close();
    return [out, scene];
  };
  const all = await Promise.all([
    run("Solid, liquid, gas and plasma", [0.2, 5, 12], () => ({ water: kg("water"), co2: kg("co2"), ga: kg("gallium") })), // prettier-ignore
    run("A heat pump, piece by piece", [0.5, 10], () => {
      const c = ckt.comps.find((c) => c.type === "compr").S;
      return { cold: kg("water"), hot: kg("ethanol"), Qc: c.Qc, W: c.W };
    }),
    run("An air pump, piece by piece", [0.3, 9], () => ({ P: Vacuum.all()[0]?.run?.P, water: kg("water") })), // prettier-ignore
    run("Liquid nitrogen locks a magnet", [0.5, 4], () => ({ n2: kg("nitrogen") })), // prettier-ignore
  ]);
  const [[st], [hp], [ap], [ln]] = all;
  is("ice on a hot plate gets warmer", st[2].water.T > st[0].water.T + 10, [st[0].water.T, st[2].water.T]); // prettier-ignore
  is("  and stops being ice", st[2].water.s < 0.7 * st[0].water.s, [st[0].water.s, st[2].water.s]); // prettier-ignore
  is(
    "dry ice never becomes a liquid",
    st.every((x) => x.co2.l === 0)
  );
  is("gallium melts", st[2].ga.l > 0.3 * st[2].ga.m, st[2].ga);
  is("the heat pump cools the water", hp[1].cold.T < hp[0].cold.T - 2, [hp[0].cold.T, hp[1].cold.T]); // prettier-ignore
  is("  and warms the alcohol", hp[1].hot.T > hp[0].hot.T + 2, [hp[0].hot.T, hp[1].hot.T]); // prettier-ignore
  is("the pump empties the box", ap[1].P < 0.05 * ap[0].P, [ap[0].P, ap[1].P]); // prettier-ignore
  is("  and its water boils without a fire", ap[1].water.T < ap[0].water.T, [ap[0].water.T, ap[1].water.T]); // prettier-ignore
  is("the nitrogen is cold", ln[1].n2.T < 200, ln[1].n2);
  is("their background goes with them", all.every((x) => x[1] === "lab"), all.map((x) => x[1])); // prettier-ignore

  // every background is painted, light and dark, and none leaves the sheet as it was
  const p = await b.newPage(),
    errors = [];
  p.on("pageerror", (e) => errors.push(e.message));
  await p.goto(`${base}mechanics-builder/`);
  await p.waitForFunction(() => typeof Backdrop !== "undefined" && typeof loadPreset === "function" && window.Desmos); // prettier-ignore
  await new Promise((r) => setTimeout(r, 1200));
  const seen = await p.evaluate(async () => {
    const out = {};
    for (const dark of [false, true]) {
      Look.set(dark);
      for (const k of ["none", ...Object.keys(Backdrop.SCENES)]) {
        Backdrop.choose(k);
        await new Promise((r) => requestAnimationFrame(() => setTimeout(r, 30)));
        const c = document.getElementById("backdrop"),
          d = c.getContext("2d").getImageData(0, 0, c.width, c.height).data;
        let h = 0;
        for (let i = 0; i < d.length; i += 3989) h = (h * 31 + d[i]) | 0;
        out[`${k} ${dark ? "dark" : "light"}`] = h;
      }
    }
    Backdrop.choose("as the example");
    return out;
  }); // prettier-ignore
  is("every background is a picture of its own", new Set(Object.values(seen)).size >= Object.keys(seen).length - 1, `${new Set(Object.values(seen)).size} of ${Object.keys(seen).length}`); // prettier-ignore
  is("no error", !errors.length, errors);
  await b.close();
  console.log(ok, "right,", bad, "wrong");
  process.exit(bad ? 1 : 0);
})();
