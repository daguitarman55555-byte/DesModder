/*
 * What only shows must show what is so: a ripple stands where the ball cut the water, nothing is drawn for a ball
 * that touches nothing, still pictures are left out but not missed, reduced motion is kept, the view goes along,
 * and in the workshop nothing in front of a cut can be taken hold of.
 *   node docs/mockups/check-marks.cjs http://localhost:PORT
 */
const pp = require("puppeteer");
const base = (process.argv[2] ?? "http://localhost:8765").replace(/\/$/, "");
let bad = 0;
const is = (name, ok, said = "") => {
  if (!ok) bad++;
  console.log(`${ok ? "ok   " : "WRONG"} ${name} ${said}`);
};
(async () => {
  const b = await pp.launch({
      headless: true,
      defaultViewport: { width: 1280, height: 720 },
    }),
    p = await b.newPage(),
    errors = [];
  p.on("pageerror", (e) => errors.push(e.message));
  await p.goto(`${base}/mechanics-builder/`);
  await p.waitForFunction("window.Marks && window.Sounds");
  const drop = (y, full) =>
    p.evaluate(
      (y, full) => {
        const frame = window.requestAnimationFrame;
        window.requestAnimationFrame = () => 0;
        clearAll();
        ckt.comps.push({
          id: "c1",
          type: "tub",
          x: 0,
          y: 0.5,
          r: 0,
          props: { w: 12, h: 6, full, deep: 25, a: 2 },
        });
        const a = addPart("ball", { props: { m: 0.5, R: 0.12 } });
        state[`${a.id}:x`] = { q: 0, w: 0 };
        state[`${a.id}:y`] = { q: y, w: 0 };
        rebuild();
        playing = true;
        const out = [];
        let now = performance.now();
        for (let i = 0; i < 40; i++) {
          const y0 = posOf(a.id)[1];
          oneFrame((now += 1000 / 60));
          const top = Meet.still()[0]?.top,
            y1 = posOf(a.id)[1];
          for (const h of Marks.list)
            if (h.flat && !h.seen) {
              h.seen = 1;
              out.push({ y: h.y, top, y0, y1, x: h.x });
            }
        }
        playing = false;
        window.requestAnimationFrame = frame;
        requestAnimationFrame(window.frame ?? (() => 0));
        return out;
      },
      y,
      full
    );
  const wet = await drop(1.6, 60),
    dry = await drop(1.6, 0);
  is(
    "a ripple where the ball cuts the water",
    wet.length > 0 &&
      wet.every((h) => h.y >= Math.min(h.y0, h.y1) - 1e-9 && h.y <= Math.max(h.y0, h.y1) + 1e-9), // prettier-ignore
    JSON.stringify(wet[0] ?? null)
  );
  is("no ripple without water", dry.length === 0, String(dry.length));
  await p.emulateMediaFeatures([
    { name: "prefers-reduced-motion", value: "reduce" },
  ]);
  const calm = await drop(1.6, 60);
  is("none where less motion is asked for", !calm.length, String(calm.length));
  await p.emulateMediaFeatures([]);
  // ---------------------------------------------- pictures left out
  await p.reload();
  await p.waitForFunction("window.Marks && window.Sounds");
  const idle = await p.evaluate(async () => {
    const wait = (t) => new Promise((r) => setTimeout(r, t));
    playing = false;
    await wait(3500);
    let n = 0;
    const was = drawFrame;
    drawFrame = () => (n++, was());
    await wait(2000);
    const still = n;
    n = 0;
    dispatchEvent(new Event("pointermove"));
    await wait(600);
    const after = n;
    drawFrame = was;
    return { still, after };
  });
  is(
    "what stands still is not drawn sixty times a second",
    idle.still > 2 && idle.still < 14,
    JSON.stringify(idle)
  );
  is("a touch wakes it at once", idle.after >= 4, String(idle.after));
  // ---------------------------------------------- the view goes along
  const go = await p.evaluate(async () => {
    const wait = (t) => new Promise((r) => setTimeout(r, t));
    loadPreset("A walking machine with one motor");
    await wait(300);
    document.getElementById("follow").click();
    const at = () => Robots.poseOf(Robots.robots[0].main)[0],
      a = [at(), view[0]];
    playing = true;
    await wait(2500);
    playing = false;
    await wait(100);
    return { ran: at() - a[0], view: view[0] - a[1] };
  });
  is(
    "the view goes as far as the machine",
    Math.abs(go.ran) > 0.2 && Math.abs(go.ran - go.view) < 0.05,
    JSON.stringify(go)
  );
  // ---------------------------------------------- sound where it is easily lost
  for (const helper of [true, false]) {
    const q = await b.newPage();
    q.on("pageerror", (e) => errors.push(e.message));
    if (!helper)
      await q.evaluateOnNewDocument(() => {
        delete window.Worker;
      });
    await q.goto(`${base}/mechanics-builder/`);
    await q.waitForFunction("window.Marks && window.Sounds");
    await (await q.evaluateHandle(() => labSound.shadowRoot.querySelector("#on"))).click(); // prettier-ignore
    const r = await q.evaluate(async () => {
      const wait = (t) => new Promise((r) => setTimeout(r, t)),
        go = () => LabSound.update("test", true, () => {}),
        o = (name, k) => {
          const one = Acoustics.stuff(name);
          return { one, other: one, mass: 0.1, M: 0.3, v: 2, e: 0.5, face: 1, spot: 1, held: 0.004, form: { kind: "block", size: [0.1 * k, 0.05 * k, 0.01 * k] } }; // prettier-ignore
        };
      for (let i = 0; i < 100 && LabSound.context?.state !== "running"; i++)
        await wait(20);
      window.requestAnimationFrame = () => 0;
      go();
      const first = LabSound.contact("a", o("steel", 1.31)),
        both = LabSound.contact("b", o("oak", 1.47));
      for (let i = 0; i < 40; i++) go(), await wait(25);
      const f = (n) => Acoustics.hit(o(n, 1.31)).ring[0].f,
        again = LabSound.contact("a", o("glass", 1.31)),
        other = Math.abs(f("steel") / f("glass") - 1) > 0.02;
      await wait(60);
      Object.defineProperty(document, "hidden", { get: () => true, configurable: true }); // prettier-ignore
      const quiet = !LabSound.active;
      delete document.hidden;
      LabSound.update("test", false, () => {});
      const paused = LabSound.contact("a", o("steel", 1.31));
      return { first, both, again, other, quiet, paused, error: LabSound.state.error, on: LabSound.active }; // prettier-ignore
    });
    is(
      `two blows at once are both heard, ${helper ? "with" : "without"} a helper`,
      r.first && r.both,
      JSON.stringify(r)
    );
    is("another material by the same name is heard as it is", r.again && r.other); // prettier-ignore
    is("a hidden page and a paused one are silent", r.quiet && !r.paused);
    await q.close();
  }
  // ---------------------------------------------- the workshop's cut
  await p.goto(`${base}/workshop-3d/?demo=engine`);
  await p.waitForFunction("window.Page || typeof Page !== 'undefined'");
  await new Promise((r) => setTimeout(r, 1500));
  const cut = await p.evaluate(async () => {
    const wait = (t) => new Promise((r) => setTimeout(r, t)),
      v = document.getElementById("view"),
      r = v.getBoundingClientRect(),
      at = () => {
        const [x, y] = Page.to2d([0, 0, 95]);
        v.dispatchEvent(new PointerEvent("pointermove", { clientX: r.left + x, clientY: r.top + y, bubbles: true })); // prettier-ignore
        return Page.hot?.p.id ?? null;
      };
    const whole = at();
    Page.seen.way = 1;
    Page.seen.at = 0.5;
    await wait(200);
    const open = at(),
      depth = Page.hot?.v[1];
    // what the mouse now lies over is drawn once more; after that nothing changes
    await wait(200);
    let n = 0;
    const gl = v.getContext("webgl2"),
      was = gl.drawArrays;
    gl.drawArrays = function (...a) {
      n++;
      return was.apply(this, a);
    };
    await wait(500);
    gl.drawArrays = was;
    return { whole, open, depth, drawn: n };
  });
  is(
    "what is cut away cannot be taken hold of",
    cut.whole !== cut.open && cut.depth < 1.5,
    JSON.stringify(cut)
  );
  is("the workshop draws nothing while nothing changes", cut.drawn === 0, String(cut.drawn)); // prettier-ignore
  is("no errors", !errors.length, errors.join("; "));
  await b.close();
  process.exit(bad ? 1 : 0);
})();
