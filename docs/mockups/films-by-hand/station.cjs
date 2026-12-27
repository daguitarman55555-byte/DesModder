/*
 * The 2D build: a station on a planet, from its star down to the quarks of its atoms, made with the hands.
 * Every scene leaves what it made for the next ones. Lengths are the sheet's metres.
 */
module.exports = ({ h, b, wait }) => {
  const S = {}; // what was made, by name
  const add = async (as, name, x, y, turns = 0) => {
    S[as] = (await b.add(name, x, y)).at(-1);
    if (turns) await h.key(turns > 0 ? "r" : "Shift+R", Math.abs(turns));
  };
  /** the same from the shelf, as one does who does not know the name */
  const pick = async (as, tab, name, x, y, turns = 0) => {
    S[as] = (await b.take(tab, name, x, y)).at(-1);
    if (!S[as]) throw new Error(`${name} was not set down`);
    if (turns) await h.key(turns > 0 ? "r" : "Shift+R", Math.abs(turns));
  };
  const wire = (p, i, q, j) => b.wire(S[p], i, S[q], j);
  /** a motor that drives a machine, on the wires called bus and gnd */
  const motor = async (as, x, y, turns) => {
    await add(as, "motor / gen", x, y);
    await b.set("turns", turns);
    await add(as + "+", "=bus", x - 1, y);
    await wire(as + "+", 0, as, 0);
    await add(as + "-", "=gnd", x + 1, y);
    await wire(as + "-", 0, as, 1);
  };
  /** the wheel, turned over a place until the sheet shows so many metres across */
  const across = async (w, px, py) => {
    // a long way of the wheel can stop short: one looks, and turns on
    for (let i = 0; i < 4; i++) {
      const v = await b.view(),
        n = Math.round(Math.log(w / (v[1] - v[0])) / 0.2375);
      if (!n) break;
      await h.wheel(100 * n, px, py);
    }
  };
  /**
   * To a place of the sheet. One far off is brought into sight with the wheel first, out and then in
   * over it; the paper is taken by the hand for the rest.
   */
  const look = async (x, y, w) => {
    const v = await b.view(),
      mid = (v[0] + v[1]) / 2,
      far = Math.abs(mid - x),
      wide = Math.max(w, v[1] - v[0]);
    if (far > 0.45 * wide) {
      await across(2.6 * far, ...(await b.at(mid, (v[2] + v[3]) / 2)));
      await across(w, ...(await b.at(x, y)));
    } else await across(w, ...(await b.at(mid, (v[2] + v[3]) / 2)));
    for (let i = 0; i < 4; i++) {
      const u = await b.view(),
        s = (u[1] - u[0]) / 1216,
        dx = ((u[0] + u[1]) / 2 - x) / s,
        dy = (y - (u[2] + u[3]) / 2) / s;
      if (Math.hypot(dx, dy) < 60) break;
      await b.pan(
        Math.max(-900, Math.min(900, dx)),
        Math.max(-420, Math.min(420, dy))
      );
    }
  };
  // ---------------------------------------------------------------- the other levels
  const inside = () => h.page.frames().find((f) => /scale-levels/.test(f.url())); // prettier-ignore
  /** 0 space, 1 human, 2 micro, 3 atoms, 4 nucleus */
  const level = async (n, clear = true) => {
    await h.click("css=#levelbar button", { nth: n });
    await wait(n === 1 ? 600 : 1500);
    // the way back up from the nuclei is long: the keys belong to the sheet once one is there
    if (n === 1) await h.page.waitForFunction(() => window.levelHidden(), { timeout: 20000 }); // prettier-ignore
    if (n !== 1) {
      await inside().waitForFunction(() => LEVELS[cur] && SBof(LEVELS[cur]));
      await wait(1200);
    }
    if (n !== 1 && clear) await h.click("Clear", { frame: inside() });
    // time goes on there, if it was stopped
    if (n !== 1) await h.click("▶ Run", { frame: inside(), soft: true });
  };
  const hold = async (name) => {
    await h.key("/");
    await h.type(name);
    await h.key("Enter");
  };
  /** takes one from the list and sets it down, once at every place */
  const put = async (name, ...at) => {
    await hold(name);
    for (const [x, y] of at) await h.tap(x, y);
  };
  const button = (words) => h.click(words, { frame: inside() });
  return {
    S,
    look,
    async start() {
      await h.click("css=.dcg-api-trial-notice-close", { soft: true });
      await h.click("File");
      await h.click("New: an empty sheet");
      await add("floor", "ground", 0, 0);
    },
    async power() {
      await look(6, 3, 17);
      await pick("sun", "Circuits", "Solar cell", 0, 1.5, 1);
      await add("d", "diode", 1.25, 2.5);
      await pick("teg", "Circuits", "Nuclear heat", 2.5, 1.5, 1);
      await pick("bat", "Circuits", "Battery", 4, 1.5, 1);
      await pick("cap", "Circuits", "Capacitor", 5.5, 1.5, 1);
      await add("volt", "voltmeter", 7, 1.5, 1);
      await add("fuse", "fuse", 8.25, 2.5);
      await pick("sw", "Circuits", "Switch", 9.75, 2.5);
      await pick("lamp", "Circuits", "Lamp", 11, 1.5, 1);
      await add("amp", "ammeter", 9.75, 0.5);
      await wire("sun", 0, "d", 0);
      await wire("d", 1, "teg", 0);
      await wire("teg", 0, "bat", 0);
      await wire("bat", 0, "cap", 0);
      await wire("cap", 0, "volt", 0);
      await wire("volt", 0, "fuse", 0);
      await wire("fuse", 1, "sw", 0);
      await wire("sw", 1, "lamp", 0);
      await wire("lamp", 1, "amp", 1);
      await wire("amp", 0, "volt", 1);
      await wire("volt", 1, "cap", 1);
      await wire("cap", 1, "bat", 1);
      await wire("bat", 1, "teg", 1);
      await wire("teg", 1, "sun", 1);
      // the two wires that run through the whole station
      await add("bus", "=bus", 7, 3.25);
      await wire("bus", 0, "volt", 0);
      await add("gnd", "=gnd", 7, 0.25);
      await wire("gnd", 0, "volt", 1);
      await b.pick(S.sw); // and the light goes on
    },
    async water() {
      await look(20, 3.5, 14);
      await add("tub", "tub", 25.2, 0.9);
      await pick("intake", "Water", "Intake", 24, 0.75);
      await pick("pump", "Water", "Gear pump", 17.75, 2.5, 1);
      await add("cell", "battery", 16, 2.5, -1);
      await pick("tank", "Water", "Water tank", 18.75, 6.25);
      await pick("valve", "Water", "Valve", 19.75, 4.5);
      await pick("noz", "Water", "Nozzle", 21.15, 4.5);
      await add("tur", "water turbine", 23.4, 3.7);
      await add("glow", "lamp", 23.4, 5.6);
      await wire("intake", 0, "pump", 3);
      await wire("cell", 0, "pump", 1);
      await wire("cell", 1, "pump", 0);
      await wire("pump", 2, "tank", 0);
      await wire("tank", 1, "valve", 0);
      await wire("valve", 1, "noz", 0);
      await wire("tur", 1, "glow", 0);
      await wire("tur", 0, "glow", 1);
    },
    async machines() {
      await look(36, 3.2, 14);
      await h.key(" ");
      // two pendulums that feel each other's magnets, one of them double
      await pick("p1", "Machines", "Pivot", 30.5, 6);
      await pick("rod1", "Machines", "Rod + bob", 30.2, 5);
      await pick("rod2", "Machines", "Rod + bob", 29.9, 4);
      await pick("p2", "Machines", "Pivot", 32.6, 6);
      await pick("rod3", "Machines", "Rod + bob", 33, 5);
      await pick("mag", "Machines", "Magnet pair", 31.6, 5);
      // a sprung cart with a sprung load, and a bob on a spring under it
      await pick("cart", "Machines", "Cart", 33, 0.75);
      await pick("load", "Machines", "Sliding mass", 33, 0.8);
      await add("spr", "spring-damper", 31, 0.75);
      await pick("p4", "Machines", "Pivot", 34.4, 5);
      await pick("sp2", "Machines", "Spring + bob", 34.4, 4);
      // a charged bob between two plates
      await add("plates", "capacitor plates", 40.5, 2.3);
      await pick("p3", "Machines", "Pivot", 40.5, 3.75);
      await pick("rod4", "Machines", "Rod + bob", 40.7, 2.6);
      await pick("q", "Machines", "Point charge", 40.7, 2.6);
      // a hoist and gears, turned by motors of the circuit
      await pick("hoist", "Machines", "Pulley + rope", 36.75, 6);
      await motor("m1", 34.8, 6.7, "pulley");
      await pick("gears", "Machines", "Gear pair", 41.4, 5.75);
      await motor("m2", 38.75, 6.75, "gear");
      await h.key(" ");
      await add("ball", "ball", 35.5, 5);
    },
    async frames() {
      await look(66, 3.2, 15);
      await h.key(" ");
      // a bridge: two ends that are held, and triangles
      await pick("deck", "Structures", "Bar", 61.5, 3);
      await b.pick((await b.ends(S.deck))[0]);
      await b.set("is", "held");
      const [, right] = await b.ends(S.deck);
      await b.pick((await b.ends(S.deck))[0]);
      for (const [x, y] of [[61.5, 1.75], [62.25, 3], [63, 1.75], [63.75, 3]]) await b.pull(x, y); // prettier-ignore
      await b.set("is", "held");
      await b.pickAt(61.5, 1.75);
      await b.pull(63, 1.75);
      await b.pickAt(62.25, 3);
      await b.pull(63.75, 3);
      await pick("jelly", "Structures", "Soft block", 62.25, 3.45);
      await pick("crank", "Structures", "Crank", 66.5, 3);
      await b.pick((await b.ends(S.crank))[1]);
      await b.pull(69, 3);
      await pick("beam", "Structures", "Bending beam", 66.5, 5.5);
      await b.pick((await b.ends(S.beam))[0]);
      await b.set("is", "held");
      await b.box("welded");
      await pick("cord", "Structures", "Rope or string", 70, 5.5);
      await b.pick((await b.ends(S.cord))[0]);
      await b.set("is", "held");
      await pick("sprg", "Structures", "Coil spring", 71.5, 5.5);
      await b.pick((await b.ends(S.sprg))[0]);
      await b.set("is", "held");
      await h.key(" ");
    },
    async beams() {
      await look(82, 4, 14);
      // four walls; then the room between them is clicked, and its air taken out
      await pick("box", "Structures", "Box of four walls", 82, 4);
      await b.pickAt(80.6, 5.2);
      await wait(400);
      await h.click("Take the air out", { within: "#side" });
      await wait(1500);
      await pick("gun", "Beams", "Particle source", 79.8, 4);
      await add("Bf", "magnetic field region", 82, 4);
      await pick("scr", "Beams", "Detector screen", 83.7, 4);
      await add("coil", "beam magnet", 82, 7);
      await add("cup", "faraday", 86.5, 4);
      await add("coil+", "=bus", 81, 7);
      await wire("coil+", 0, "coil", 0);
      await add("coil-", "=gnd", 83, 7);
      await wire("coil-", 0, "coil", 1);
    },
    async robots() {
      await look(96, 1, 4.5);
      await pick("rob", "Robots", "Rover, arm", 95, 0.4);
      await pick("cr1", "Robots", "Loose box", 96.5, 0.2);
      await add("cr2", "loose ball", 97, 0.2);
      await add("bal", "balancing", 94.3, 0.4);
      // its program: faster, and told what to do in blocks or in text
      await h.click("Program", { within: "#side" });
      await wait(900);
      await h.click("Text", { within: "#rbEd", exact: true });
      await wait(1200);
      await h.click("Blocks", { within: "#rbEd", exact: true });
      await wait(400);
      await h.key("Escape");
    },
    /** air that blows, and what is seen of it */
    async world() {
      await h.click("World");
      await h.click("css=.pop[open] select", { nth: 1 });
      await h.type("air");
      await h.key("Enter");
      await wait(300);
      await b.box("wind");
      await h.type("8");
      await h.key("Enter");
      await wait(300);
      await h.click("World");
    },
    async blast() {
      await look(180, 2, 10);
      await add("w1", "ball", 178.6, 0.3);
      await b.set("made of", "glass");
      await add("w2", "ball", 181.8, 0.3);
      await b.set("made of", "steel");
      await add("H2", "ball", 180, 1);
      await b.set("made of", "hydrogen");
      await b.set("mixed with", "oxygen");
      await h.click("Light it");
      await wait(2500);
    },
    /** box round it, name it, look inside, copy, undo, line up, measure, equations, materials */
    async tools() {
      await look(196, 3, 11);
      await add("t1", "=bus", 192, 4);
      await add("t2", "resistor 1k", 193.5, 4);
      await add("t3", "resistor 2k", 195, 3, 1);
      await add("t4", "=gnd", 195, 2);
      await add("t5", "=out", 196.25, 4);
      await wire("t1", 0, "t2", 0);
      await wire("t2", 1, "t3", 0);
      await wire("t3", 1, "t4", 0);
      await wire("t3", 0, "t5", 0);
      await h.key("s");
      await h.drag(...(await b.at(191.3, 5)), ...(await b.at(197, 1.4)), {});
      await h.key("s");
      await h.click("css=#side input[placeholder='name of the chip']");
      await h.type("divider");
      await h.click("Make a chip");
      await wait(500);
      await h.click("Look inside");
      await wait(1200);
      await h.click("Back out");
      await wait(400);
      await h.key("Control+c");
      await h.go(...(await b.at(198.5, 4)));
      await h.key("Control+v");
      await h.key("Control+z");
      await h.key("Control+y");
      await add("p9", "pivot", 199.5, 5.5);
      await add("r9", "rod", 200.3, 4.5);
      await h.click("speed", { within: "#side", exact: true });
      await wait(2500);
      await h.click("Equations", { within: "#side" });
      await wait(1500);
      await h.click("Part", { within: "#side" });
    },
    async chips() {
      await look(108, 3.5, 14);
      await pick("clk", "Chips", "Clock", 102.5, 4);
      for (let i = 0; i < 4; i++) await add("b" + i, "memory bit", 104.5 + 1.75 * i, 4); // prettier-ignore
      await add("hex", "digit display", 112, 6);
      await wire("clk", 0, "b0", 1);
      for (let i = 0; i < 4; i++) {
        await wire("b" + i, 3, "b" + i, 0);
        if (i < 3) await wire("b" + i, 3, "b" + (i + 1), 1);
        await wire("b" + i, 2, "hex", i);
      }
    },
    async matter() {
      await look(122, 3.5, 14);
      await pick("dome", "Matter", "Charged dome", 119, 3);
      await add("rod2", "lightning rod", 123, 3);
      await add("gas", "gas cylinder", 126, 3);
      await add("wind", "wind turbine", 128, 5);
    },
    async light() {
      await look(52, 3.6, 14);
      await pick("laser", "Light", "Laser", 46.5, 6);
      await pick("pol", "Light", "Polariser", 48, 6);
      await pick("split", "Light", "Beam splitter", 49.5, 6);
      await add("mir", "mirror", 49.5, 7, 1);
      await pick("lens", "Light", "Lens", 51.5, 6);
      await add("scr", "screen for light", 54, 6);
      // what the splitter turns down switches a lamp
      await add("ldr", "light sensor", 49.5, 3.75);
      await add("ldr+", "=bus", 48.25, 3.75);
      await wire("ldr+", 0, "ldr", 0);
      await add("rl", "resistor 10k", 50, 1.75, 1);
      await wire("ldr", 1, "rl", 0);
      await add("rl-", "=gnd", 50, 0.75);
      await wire("rl-", 0, "rl", 1);
      await add("fet", "mosfet", 51.25, 2.5);
      await wire("rl", 0, "fet", 0);
      await add("sign", "lamp", 51.25, 4, 1);
      await wire("sign", 1, "fet", 1);
      await add("sign+", "=bus", 51.25, 5);
      await wire("sign+", 0, "sign", 0);
      await add("fet-", "=gnd", 51.25, 1.25);
      await wire("fet-", 0, "fet", 2);
      // sunlight taken apart
      await add("slit", "sunlight", 53.25, 2);
      await b.set("aimed", "30");
      await add("prism", "prism", 56.5, 3.9);
      await add("scr2", "screen for light", 58.4, 3.5);
      await b.set("aimed", "-10");
    },
    async heat() {
      await look(138, 3.5, 14);
      await pick("fl", "Matter", "Burner", 133, 2);
      await add("ch", "bar of a", 134, 4);
      await b.set("made of", "chromel");
      await add("cn", "bar of a", 134, 3);
      await b.set("made of", "constantan");
      await add("ice", "ice bath", 136, 2);
      await add("uv", "voltmeter", 136, 3.5, 1);
      await wire("fl", 0, "ch", 0);
      await wire("fl", 0, "cn", 0);
      await wire("ch", 1, "uv", 0);
      await wire("cn", 1, "uv", 1);
      await wire("cn", 1, "ice", 0);
      await add("th", "thermometer", 133, 5.25);
      await wire("th", 0, "ch", 0);
      // a strip of two metals that switches its own lamp off and on
      await add("bi", "bimetal", 139.5, 4.5);
      await add("bi+", "=bus", 138.25, 4.5);
      await wire("bi+", 0, "bi", 0);
      await add("bl", "lamp", 141.5, 4.5);
      await wire("bi", 1, "bl", 0);
      await add("bl-", "=gnd", 142.75, 4.5);
      await wire("bl", 1, "bl-", 0);
      await add("wound", "wound coil", 141, 2);
      await add("sea", "tub", 143, 1);
    },
    /**
     * A cold room, built wall by wall. In it a ceramic plate, a block of wood and a magnet. Nobody says that
     * anything should float: below 92 K the plate holds the field that runs through it.
     */
    async cold() {
      await look(152, 1.6, 6.4);
      const wall = async (as, x, y, long, turned) => {
        await pick(as, "Structures", "Wall", x, y);
        await b.set("length", long);
        if (!turned) await b.set("tilt", 0);
      };
      await wall("low", 152, 0.5, 3.1);
      await wall("left", 150.5, 1.5, 2, true);
      await wall("right", 153.5, 1.5, 2, true);
      const block = async (as, x, y, w, high, deep, mat) => {
        await pick(as, "Robots", "Loose box", x, y);
        await b.set("made of", mat);
        await b.set("width", w);
        await b.set("height", high);
        await b.set("depth", deep);
      };
      await h.key(" ");
      await block("plate", 152, 0.63, 0.8, 0.12, 0.8, "ybco");
      await block("wood", 152, 0.77, 0.12, 0.14, 0.12, "oak");
      await block("magnet", 152, 0.9, 0.24, 0.09, 0.24, "neodymium magnet");
      await h.key(" ");
      await wall("high", 152, 2.5, 3.1);
      await b.pickAt(151, 2);
      await wait(400);
      await h.click("Cool it to 77 K", { within: "#side" });
      await wait(4500);
      // the wood goes, the magnet stays
      await b.pick(S.wood);
      await h.key("Delete");
      await wait(2500);
      // and it comes along with the plate
      const [x, y] = await b.where(S.plate);
      await h.go(x, y, 14);
      await h.press();
      let [u, v] = [0, 0];
      for (const [dx, dy] of [
        [0, -70],
        [-90, -80],
        [80, -60],
        [0, -4],
      ]) {
        // slowly: it carries a heavy magnet that nothing touches
        const n = Math.ceil(Math.hypot(dx - u, dy - v) / 9);
        for (let k = 1; k <= n; k++) {
          await h.go(
            x + u + ((dx - u) * k) / n,
            y + v + ((dy - v) * k) / n,
            60
          );
          await wait(25);
        }
        [u, v] = [dx, dy];
        await wait(350);
      }
      await h.let();
      await wait(1500);
      // warmer again, and it lets go
      await b.pickAt(151, 2.2);
      await wait(300);
      await h.click("Stop cooling it", { within: "#side" });
      await wait(5000);
    },
    /** one thing dragged, many, and the floor under them, while all goes on, and while it is stopped */
    async drag() {
      await look(214, 2, 9);
      await pick("shelf", "Structures", "Floor or slope", 214, 1.4);
      for (const [i, x] of [213.2, 213.9, 214.6].entries())
        await pick("n" + i, "Robots", "Loose box", x, 1.9);
      await pick("n3", "Robots", "Loose ball", 214.2, 2.6);
      await wait(1200);
      const pull = async (id, ...way) => {
        const [x, y] = await b.where(id);
        await h.go(x, y, 14);
        await h.press();
        for (const [dx, dy] of way) {
          await h.go(x + dx, y + dy, 50);
          await wait(350);
        }
        await h.let();
        await wait(900);
      };
      // one of them, thrown about among the others
      await pull(S.n0, [30, -150], [190, -120], [120, -40]);
      // all of them, by one
      await h.key("s");
      await h.drag(...(await b.at(212, 3.4)), ...(await b.at(216.2, 1.5)), {});
      await h.key("s");
      await pull(S.n1, [0, -130], [-60, -160], [0, -30]);
      await h.key("Escape");
      // the floor itself, with all that is on it
      const [x, y] = await b.at(212.9, 1.4);
      await h.go(x, y, 12);
      await h.press();
      for (const [dx, dy] of [[0, -90], [70, -60], [-40, 20]]) await h.go(x + dx, y + dy, 60); // prettier-ignore
      await h.let();
      await wait(1200);
      // stopped, nothing answers until it goes on
      await h.key(" ");
      await pull(S.n2, [-30, -170]);
      await pull(S.n0, [40, -190]);
      await h.key(" ");
      await wait(2000);
    },
    async links() {
      await look(166, 3.5, 14);
      for (const [as, name, x, y] of [
        ["tube", "gas tube", 162, 5],
        ["rod3", "control rod", 165, 5],
        ["flow", "flow cell", 168, 5],
        ["trap", "atom trap", 171, 5],
      ]) {
        await add(as, name, x, y);
        await add(as + "+", "=bus", x - 1, y);
        await wire(as + "+", 0, as, 0);
        await add(as + "-", "=gnd", x + 1, y);
        await wire(as + "-", 0, as, 1);
      }
      await add("gei", "geiger", 165, 2.5);
    },
    /** everything at once, on the sheet where it all stands */
    async end() {
      await level(1);
      await h.click("Graphs");
      await h.key("Escape");
      await h.key("f");
      await wait(4000);
      // along all of it, with everything going
      for (const [x, y, w] of [
        [14, 3.5, 30],
        [38, 3.5, 24],
        [62, 3.5, 30],
        [90, 3.5, 34],
        [122, 3.5, 34],
        [152, 3.5, 30],
      ]) {
        await look(x, y, w);
        await wait(2500);
      }
      await h.key("f");
      await wait(1500);
      // and the planet it stands on
      await level(0, false);
      await wait(4000);
    },
    async space() {
      await level(0);
      await put("sun-like", [600, 480]);
      await put("mercury", [757, 480]);
      await put("venus", [600, 189]);
      await put("earth", [196, 480]);
      await put("comet", [250, 300]);
      await h.wheel(300, 600, 480);
      await put("mars", [600, 720]);
      await put("jupiter", [900, 300]);
      await put("saturn", [250, 700]);
      await wait(2500);
      // the station stands on this Earth: its gravity, and the light of this star
      await button("↖ Move");
      await h.click("Pause", { frame: inside(), exact: false });
      const at = await inside().evaluate(() => {
        const B = SBof(LEVELS[cur]),
          p = B.b.find((p) => p.name === "Earth"),
          r = document.getElementById("view").getBoundingClientRect(),
          k = r.width / B.view;
        return [r.x + r.width / 2 + p.x * k, r.y + r.height / 2 - p.y * k];
      });
      const off = await (await inside().frameElement()).boundingBox();
      await h.tap(at[0] + off.x, at[1] + off.y);
      await wait(300);
      await h.click("Stand on it", { frame: inside(), exact: false });
      await wait(600);
      await level(1);
    },
    async micro() {
      await level(2);
      await put("red blood", [200, 250], [300, 330], [220, 420], [330, 520], [200, 600]); // prettier-ignore
      await put("white blood", [480, 300]);
      await put("e. coli", [600, 250], [640, 400], [560, 500]);
      await put("sugar", [900, 250]);
      await put("magnetotactic", [800, 600], [850, 660]);
      await put("magnet particle", [1050, 700]);
      await put("gold nano", [450, 650], [480, 700], [520, 660]);
      await put("optical tweezers", [700, 700]);
      await put("silica", [700, 690]);
      await put("sound wave", [600, 780]);
      await wait(1500);
    },
    async atoms() {
      await level(3);
      // methane, water, salt and ammonia, atom by atom
      await put("c", [250, 250]);
      await put("h", [310, 250], [190, 250], [250, 190], [250, 310]);
      await put("o", [500, 250]);
      await put("h", [545, 285], [455, 285]);
      await put("na", [750, 250]);
      await put("cl", [840, 250]);
      // an atom, a lamp that lights it, and what it gives back
      await put("hydrogen", [950, 600]);
      await put("laser", [800, 600]);
      await put("spectrometer", [1050, 700]);
      // an electron wave, and a wall it goes through
      await put("wave packet", [250, 600]);
      await put("barrier", [450, 600]);
      await wait(2500);
    },
    async nucleus() {
      await level(4);
      await put("carbon-12", [250, 300]);
      await hold("proton");
      await h.drag(80, 300, 180, 300);
      await put("uranium-235", [700, 300], [820, 220], [820, 400]);
      await hold("neutron");
      await h.drag(520, 300, 610, 300);
      await wait(4000);
      // nearer: the quarks that protons and neutrons are made of
      await button("Clear");
      await hold("up");
      await h.tap(200, 250);
      await h.tap(230, 260);
      await hold("down");
      await h.tap(215, 280);
      await h.tap(400, 250);
      await h.tap(430, 260);
      await h.key("2");
      await h.tap(415, 280);
      await put("strange", [600, 250]);
      await put("charm", [620, 262]);
      await put("bottom", [605, 275]);
      await put("top", [900, 250]);
      await put("electron–positron", [600, 600]);
      await wait(2000);
    },
  };
};
module.exports.page = "mechanics-builder";
module.exports.order =
  "start space world power water machines frames beams robots chips matter light heat cold links drag blast tools micro atoms nucleus end".split(
    " "
  );
