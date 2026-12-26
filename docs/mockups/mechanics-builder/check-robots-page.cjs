// Robots in the page itself, with a real mouse and real keys: the program editor, one line at a time,
// undo, copies, a robot from single pieces, and the forces that are drawn on it.
//   node docs/mockups/mechanics-builder/check-robots-page.cjs http://localhost:8766/
const puppeteer = require("puppeteer");
const base = process.argv[2] ?? "http://localhost:8766/";
const shots = process.argv[3]; // a folder for pictures, if they are wanted
let bad = 0;
const is = (what, a, b, tol = 0) => {
  const ok =
    typeof b === "number" ? Math.abs(a - b) <= tol : String(a) === String(b);
  if (!ok) bad++;
  console.log(
    `${ok ? "ok " : "BAD"} ${what}: ${ok ? String(a).split("\n")[0] : a}${ok ? "" : `, answer ${b}`}`
  );
};
(async () => {
  const b = await puppeteer.launch({
    headless: true,
    defaultViewport: { width: 1500, height: 850 },
  });
  const p = await b.newPage(),
    // by the page's own clock, and two pictures more: a page that is slow gets the time it needs
    z = (ms) =>
      p.evaluate(
        (ms) =>
          new Promise((r) =>
            setTimeout(
              () => requestAnimationFrame(() => requestAnimationFrame(r)),
              ms
            )
          ),
        ms
      );
  p.on("pageerror", (e) => is("no error in the page", e.message, "none"));
  await p.goto(`${base}mechanics-builder/`);
  await p.waitForFunction(
    () => typeof RobotEdit !== "undefined" && typeof loadPreset === "function"
  );
  const shot = (n) => shots && p.screenshot({ path: `${shots}/${n}.png` });
  const code = () => p.evaluate(() => Robots.codeOf(RobotEdit.of));
  const press = async (sel, text) => {
    const r = await p.evaluate(
      (sel, text) => {
        const b = [...document.querySelectorAll(sel)].find(
          (q) => q.textContent.trim() === text
        );
        const r = b?.getBoundingClientRect();
        return r?.width ? [r.x + r.width / 2, r.y + r.height / 2] : null;
      },
      sel,
      text
    );
    if (!r) return is(`a button "${text}"`, "none", "there");
    await p.mouse.click(...r);
    await z(200);
  };
  /** taps the block whose words begin so */
  const tap = async (start) => {
    const r = await p.evaluate((start) => {
      const b = [...document.querySelectorAll("#rbEd .sheet .rb")].find((q) =>
        q.querySelector(":scope>.h")?.textContent.startsWith(start)
      );
      b.scrollIntoView({ block: "center" });
      const r = b.querySelector(".h span").getBoundingClientRect();
      return [r.x + 4, r.y + 5];
    }, start);
    await p.mouse.click(...r);
    await z(150);
  };
  const chord = async (key) => {
    await p.keyboard.down("Control");
    await p.keyboard.press(key);
    await p.keyboard.up("Control");
    await z(300);
  };

  // ---------------------------------------------------------------- the editor
  await p.evaluate(() => {
    loadPreset("A rover that turns back");
    playing = false;
    syncPlay();
  });
  await z(700);
  const first = await code(),
    count = (s, w) => s.split(w).length - 1;
  await tap("if");
  await press("#rbEd .rb.sel>.more button", "+ or if");
  is("another case", count(await code(), "elif"), count(first, "elif") + 1);
  await press("#rbEd .rb.sel>.more button", "− or if");
  is("and away again", await code(), first);
  await press("#rbEd .rb.sel>.more button", "copy");
  const twice = await code();
  is("a copy of a block", count(twice, "RED"), 2 * count(first, "RED"));
  await p.keyboard.press("Delete");
  await z(200);
  is("taken out with a key", await code(), first);
  await chord("z");
  is("and undone", await code(), twice);
  is(
    "the chip runs what is shown",
    await p.evaluate(() => {
      Robots.sync();
      return RobotEdit.of.S.code === Robots.codeOf(RobotEdit.of);
    }),
    true
  );
  await chord("z");
  is("undone twice", await code(), first);

  // a block is chosen, then a part on the sheet: the keys are for the part. And a copy is a second robot
  await tap("if");
  const at = await p.evaluate(() => {
    const B = Robots.robots[0].bot.body,
      r = calcHost.getBoundingClientRect(),
      k = r.width / (view[1] - view[0]);
    return [
      r.x + (B.X - view[0]) * k,
      r.y + r.height / 2 - (B.Y - (view[2] + view[3]) / 2) * k,
    ];
  });
  await p.mouse.click(...at);
  await z(200);
  await p.evaluate(() => {
    // the button for this lies under the editor
    ckt.sel = new Set(Robots.robots[0].comps.map((c) => c.id));
    renderPanel();
  });
  await chord("c");
  await chord("v");
  const two = () =>
    p.evaluate(() => {
      Robots.sync();
      return Robots.robots
        .map((R) => `${R.comps.length} ${Robots.codeOf(R.main).length}`)
        .join(", ");
    });
  const alone = `13 ${first.length}`;
  // the copy is what is chosen now, so the first one's program was put away
  is(
    "its program is as it was",
    await p.evaluate(() => Robots.codeOf(Robots.robots[0].main)),
    first
  );
  is("a copy is a second robot", await two(), `${alone}, ${alone}`);
  const apart = await p.evaluate(async () => {
    const X = () =>
      Robots.robots.map((R) => R.bot.body.X).sort((a, b) => a - b);
    const [a, b] = X(),
      far = b - a;
    for (const R of Robots.robots) {
      R.main.props.code = "drive(0)";
      Robots.load(R.main);
    }
    for (let i = 0; i < 60; i++) Robots.step(1 / 60);
    const [c, d] = X();
    return [far, Math.max(Math.abs(c - a), Math.abs(d - b))];
  });
  is("beside the first, not in it, m", apart[0] > 0.5, true);
  is("and neither pushes the other, m", apart[1], 0, 0.02);
  await p.evaluate((code) => {
    for (const R of Robots.robots) R.main.props.code = code;
  }, first);
  await chord("z");
  is("undone, one is left", await two(), alone);

  // one line at a time: which line, and that the world waits meanwhile
  await p.evaluate(() => RobotEdit.open(Robots.robots[0].main));
  await z(200);
  await press("#rbEd header button", "Run again");
  await p.evaluate(() => {
    playing = false;
    syncPlay();
    RobotEdit.of.props.code =
      "x = 1\nwait(0.05)\nif x == 1:\n    x = 2\nelse:\n    x = 3\nx = 4\nwait(1)";
    Robots.load(RobotEdit.of);
  });
  await z(200);
  const seen = [];
  for (let i = 0; i < 5; i++) {
    await press("#rbEd header button", "Step");
    await p.waitForFunction(() => !playing, { timeout: 5000 });
    await z(120);
    seen.push(
      await p.evaluate(() => [
        RobotEdit.of.S.chip.line,
        +Robots.world.t.toFixed(4),
      ])
    );
  }
  is("the lines, one by one", seen.map((s) => s[0]).join(" "), "2 3 4 7 8");
  is("wait(0.05) takes 0.05 s", seen[1][1] - seen[0][1], 0.05, 0.0011);
  is("the others take no time", seen[4][1] - seen[1][1], 0, 0.0011);
  await z(400);
  is(
    "and then all waits",
    (await p.evaluate(() => Robots.world.t)) - seen[4][1],
    0,
    1e-4
  );
  await shot("step");

  // a sensor beside its block says what the sensor says, and the robot does not notice
  const eye = await p.evaluate(() => {
    const c = RobotEdit.of,
      bot = Robots.robotOf(c).bot,
      seed = bot.seed;
    const v = Robots.peek(c, "distance");
    return [v, bot.seed === seed, Robots.peek(c, "colour")];
  });
  is("looking changes nothing", eye[1], true);
  is("a distance", eye[0] > 0.1 && eye[0] <= 4, true);
  await press("#rbEd .tabs button", "Words");
  is(
    "every word of this robot is explained",
    await p.evaluate(() => {
      const t = document.querySelector("#rbEd .words").textContent;
      return Robots.apiOf(RobotEdit.of).filter((a) => !t.includes(`${a[0]}(`))
        .length;
    }),
    0
  );
  await shot("words");

  // ---------------------------------------------------------------- forces on it
  const still = await p.evaluate(async () => {
    RobotEdit.of.props.code = "drive(0)";
    Robots.load(RobotEdit.of);
    playing = true;
    syncPlay();
    await new Promise((r) => setTimeout(r, 2500));
    const f = Robots.forcesOn(Robots.robots[0].bot);
    return [
      f.weight[1],
      f.list.reduce((s, q) => s + q.F[1], 0),
      f.list.reduce((s, q) => s + q.F[0], 0),
      // moments about the centre of mass
      f.list.reduce(
        (s, q) =>
          s + (q.at[0] - f.at[0]) * q.F[1] - (q.at[1] - f.at[1]) * q.F[0],
        0
      ),
    ];
  });
  is("the ground carries the weight, N", still[1], -still[0], 0.02);
  is("nothing pushes it sideways, N", still[2], 0, 0.02);
  is("and nothing turns it, N·m", still[3], 0, 0.02);

  await b.close();
  console.log(bad ? `${bad} wrong` : "all ok");
  process.exit(bad ? 1 : 0);
})();
