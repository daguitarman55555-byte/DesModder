// Films systems being put together from nothing, one part at a time, then running.
//
//   node docs/mockups/mechanics-builder/record-assembly.cjs [mockupsUrl] [outDir] [film ...]
//
// It presses the page's own "Watch it being built" and clicks with real mouse events. The clock
// is virtual, so the film is smooth however slow a frame is, and Math.random is seeded, so a
// recording repeats. Needs the mock-up server and the ffmpeg of the imageio-ffmpeg package.
const fs = require("fs");
const path = require("path");
const { execFileSync, spawn } = require("child_process");
const puppeteer = require("puppeteer");

const BASE = process.argv[2] || "http://localhost:8765/";
const OUT = path.resolve(process.argv[3] || path.join(__dirname, "videos"));
const ONLY = process.argv.slice(4);
const FPS = 30;
const CHECK = process.env.CHECK; // a quick rehearsal: a picture where the words change, no film
const SIZE = { width: 1504, height: 846 };
const ffmpeg = execFileSync("python", [
  "-c",
  "import imageio_ffmpeg;print(imageio_ffmpeg.get_ffmpeg_exe())",
])
  .toString()
  .trim();

const FILMS = {
  async cart(d) {
    await d.build(
      "Cart in a bowl (final exam)",
      "The final exam's cart, piece by piece"
    );
    await d.say("Every piece is on, and it runs");
    await d.wait(14);
  },
  async robot(d) {
    await d.build("A rover that turns back", "A robot from separate parts");
    await d.say("Its program drives it to the wall and back");
    await d.wait(5);
    await d.run(() =>
      RobotEdit.open(ckt.comps.find((c) => c.type === "brain"))
    );
    await d.wait(14);
  },
  async computer(d) {
    await d.build(
      "A gate made of transistors",
      "First: power from water, and one gate"
    );
    await d.say("Not both switches closed: the LED is lit");
    await d.wait(3);
    await d.flip(0);
    await d.wait(2);
    await d.say("Both closed: it goes out. That is NAND");
    await d.flip(1);
    await d.wait(3);
    await d.flip(0);
    await d.wait(2);
    await d.build(
      "Computer that runs a hoist",
      "Now chips made of gates, and a computer made of chips"
    );
    await d.say("The program draws dots and runs the hoist up and down");
    await d.wait(16);
  },
  // a gate wired by hand, closed into a chip, and that chip used to make the next ones
  async gate(d) {
    await d.run(() => {
      clearAll();
      fitBounds([-4, 4, -2.3, 2.3]);
      rebuild();
      Ribbon.pick("Chips");
    });
    await d.say("A computer from nothing. First, one gate: a new, empty chip");
    await d.wait(2.5);
    await d.press("#newchip");
    await d.wait(1.2);
    await d.wide();
    await d.say("A and B are its wires in, Q is its wire out");
    await d.wait(2.5);
    await d.say("Two transistors, a resistor, 5 volts and ground");
    await d.place("nmos", 0, 0.5);
    await d.place("nmos", 0, -4.5);
    await d.place("resistor", 0, 5);
    await d.turn();
    await d.value("1000");
    await d.place("high", 0, 8.5);
    await d.turn(3);
    await d.place("ground", 0, -8.5);
    await d.dragPin("Q", 0, 2.5);
    await d.say("Wire it: drag from pin to pin");
    await d.wire(["high", 0], ["resistor", 1]);
    await d.wire(["resistor", 0], ["nmos", 1]);
    await d.wire(["nmos", 2], ["nmos:1", 1]);
    await d.wire(["nmos:1", 2], ["ground", 0]);
    await d.wire(["A", 0], ["nmos", 0]);
    await d.wire(["B", 0], ["nmos:1", 0]);
    await d.wire(["nmos", 1], ["Q", 0]);
    await d.say("Try it: click a pin to switch it on");
    await d.wait(1.5);
    await d.tap("A");
    await d.wait(1.5);
    await d.tap("B");
    await d.say("Both on, and the output goes off. That is a NAND gate");
    await d.wait(3);
    await d.press("button", "Draw it as");
    await d.wait(1);
    await d.name("NAND");
    await d.say("Zoom out: it closes into a chip, with those pins");
    await d.press("#sheetbar button.main");
    await d.wait(3);

    await d.say("Now a chip made of that chip: both inputs joined make NOT");
    await d.press("#newchip");
    await d.wait(1.2);
    await d.erase("B");
    await d.place("chip:NAND", 0, 0);
    await d.wire(["A", 0], ["chip", 0]);
    await d.wire(["A", 0], ["chip", 1]);
    await d.wire(["chip", 2], ["Q", 0]);
    await d.tap("A");
    await d.wait(1.5);
    await d.press("button", "Draw it as");
    await d.name("NOT");
    await d.press("#sheetbar button.main");
    await d.wait(2);

    await d.say("NAND and then NOT make AND");
    await d.press("#newchip");
    await d.wait(1.2);
    await d.place("chip:NAND", -2.5, 0);
    await d.place("chip:NOT", 3.5, 0);
    await d.wire(["A", 0], ["chip", 0]);
    await d.wire(["B", 0], ["chip", 1]);
    await d.wire(["chip", 2], ["chip:1", 0]);
    await d.wire(["chip:1", 1], ["Q", 0]);
    await d.tap("A");
    await d.tap("B");
    await d.wait(2);
    await d.press("button", "Draw it as");
    await d.name("AND");
    await d.press("#sheetbar button.main");
    await d.wait(2.5);
  },
  // the same again and again, up to a computer, and then down through all of it
  async ladder(d) {
    const top = "A computer from one gate (NAND)";
    await d.build(top, "The same again and again, up to a whole computer");
    await d.say("982 NAND gates, working out Fibonacci numbers");
    await d.wait(8);
    await d.say("Zoom in on a register, and go on zooming");
    for (const [name, words] of [
      ["Register A", "A register: eight memory cells"],
      ["Memory cell", "A memory cell: gates and a flip-flop"],
      ["Flip-flop", "A flip-flop: two latches"],
      ["Latch", "A latch: four NANDs that hold a bit"],
      ["NAND", "A NAND: two transistors, still running"],
    ]) {
      await d.into(name);
      await d.say(words);
      await d.wait(2.5);
    }
    await d.say("And all the way out again");
    await d.out();
    await d.wait(4);
  },
  async cpu(d) {
    await d.build("CPU made of gates (Fibonacci)", "A CPU, from the gates up");
    await d.say("It runs: Fibonacci numbers on its display");
    await d.wait(14);
  },
  // the computer that plays solitaire, a few moves of the game, and down to one dot
  async solitaire(d) {
    await d.build(
      "A computer that plays solitaire",
      "A computer and its screen from gates, to play solitaire"
    );
    await d.say("Power on: the program starts");
    await d.wait(3);
    await d.cell(12, 9);
    await d.say("It shuffles and deals. Tap a card, then where it goes");
    await d.wait(2.5);
    for (let i = 0; i < 16; i++) {
      for (const [x, y] of await d.run(() => __move())) await d.cell(x, y);
      await d.wait(0.35);
    }
    await d.say("Look closer: the screen, and its glass");
    await d.into("Screen");
    await d.wait(2);
    await d.into("Glass");
    await d.say("Every tile shows one letter");
    await d.wait(2.5);
    await d.into("Tile of 64 dots");
    await d.say("64 dots, each with its own memory");
    await d.wait(2.5);
    await d.into("Dot");
    await d.say("One dot: three flip-flops, three LEDs");
    await d.wait(3);
    await d.say("And all the way out: the game goes on");
    await d.out();
    for (let i = 0; i < 4; i++) {
      for (const [x, y] of await d.run(() => __move())) await d.cell(x, y);
      await d.wait(0.35);
    }
    await d.wait(1.5);
  },
  // a new part from what it should do
  async part(d) {
    await d.run(() => {
      clearAll();
      fitBounds([-7, 7, -4, 4]);
      rebuild();
      Ribbon.pick("Chips");
    });
    await d.say("A part that is not in the list? Say what it does");
    await d.wait(2);
    await d.press("#makepart");
    await d.say("Its gates are found while you write");
    await d.type("#mkText", "8-bit adder");
    await d.wait(2.5);
    await d.press("#mkGo");
    await d.wait(1);
    await d.say("Inside are real gates, already wired");
    await d.press("#panel button", "Look inside");
    await d.wait(4);
    await d.press("#sheetbar button.main");
    await d.wait(1.2);
    await d.run(() => {
      clearAll();
      rebuild();
    });
    await d.press("#makepart");
    await d.say("Or in formulas: a traffic light that counts");
    await d.type(
      "#mkText",
      "keep N[3]\nN <= N + 1\nred = N < 4\ngreen = N > 4\nyellow = N == 4 | N == 3",
      0.05
    );
    await d.press("#mkName");
    await d.run(() => (document.querySelector("#mkName").value = ""));
    await d.type("#mkName", "Traffic light");
    await d.wait(2);
    await d.press("#mkGo");
    await d.wait(0.6);
    await d.say("A clock and three LEDs, and it runs");
    await d.run(() => {
      const u = ckt.u,
        T = ckt.comps[0];
      fitBounds([T.x - 14 * u, T.x + 16 * u, T.y - 9 * u, T.y + 8.5 * u]);
    });
    await d.wait(0.5);
    await d.place("clock", -8, 0);
    await d.value("2");
    for (const [i, nm] of [630, 525, 590].entries()) {
      await d.place("led", 8, 5 - 5 * i);
      await d.value(String(nm));
      await d.place("ground", 11, 3.5 - 5 * i);
    }
    await d.wire(["clock", 0], ["chip", 0]);
    for (const i of [0, 1, 2]) {
      await d.wire(["chip", 1 + i], ["led:" + i, 0]);
      await d.wire(["led:" + i, 1], ["ground:" + i, 0]);
    }
    await d.wait(8);
    await d.run(() => {
      clearAll();
      rebuild();
      fitBounds([-7, 7, -4, 4]);
    });
    await d.say("Or how it conducts: a formula, or points you measured");
    await d.press("#makepart");
    await d.press("[data-kind=law]");
    await d.press("#mkEx button", "Tunnel");
    await d.wait(2.5);
    await d.press("#mkEx button", "From");
    await d.wait(3);
    await d.press("#mkGo");
    await d.wait(2);
    await d.say("It is under “Your chips” from now on");
    await d.wait(3);
  },
  // moving about in a graph, a formula beside a probe, and what each hit was
  async graphs(d) {
    await d.run(() => {
      Look.set(true);
      emptyPlane();
      addPart("ground", { props: { e: 0.93 } });
      const a = addPart("ball", { props: {} }),
        b = addPart("ball", { props: {} });
      state[a.id + ":x"] = { q: -0.6, w: 0.5 };
      state[a.id + ":y"] = { q: 1.2, w: 0 };
      state[b.id + ":x"] = { q: 0.6, w: -0.2 };
      state[b.id + ":y"] = { q: 0.7, w: 0 };
      rebuild();
      takeSnapshot();
      fitBounds([-2, 2, -0.3, 1.6]);
      Scope.put({ kind: "part", id: a.id }, "y");
      Scope.put({ kind: "part", id: a.id }, "vy");
    });
    await d.say("A ball's height and speed, and the formula of free fall");
    await d.press('#scope [data-do="own"]');
    await d.type("#scope form input", "1.2 - 4.905 t^2", 0.05);
    await d.key("Enter");
    await d.wait(1);
    await d.play();
    await d.say("The two agree, until it meets the ground");
    await d.wait(5);
    await d.say("Each hit leaves a mark: what met what, and how fast");
    await d.hoverHit();
    await d.wait(2.5);
    await d.run(() => {
      playing = false;
      syncPlay();
    });
    await d.say("Turn the wheel to go in and out of time");
    await d.wheel(0.45, 0.4, -120, 14);
    await d.wait(1.5);
    await d.say("Drag to move along");
    await d.drag([0.35, 0.4], [0.75, 0.4]);
    await d.wait(1);
    await d.drag([0.7, 0.4], [0.4, 0.4]);
    await d.wait(1);
    await d.say("Turn it on the numbers to stretch the values");
    await d.wheel(0.03, 0.2, -120, 6);
    await d.wait(1.5);
    await d.play();
    await d.say("Now: back to the latest, with all of it in sight");
    await d.press('#scope [data-do="live"]');
    await d.wait(2);
    await d.say("Whole run: everything since the start");
    await d.run(() => {
      const s = document.querySelector('[data-do="span"]');
      s.value = "Infinity";
      s.dispatchEvent(new Event("change"));
    });
    await d.wait(4);
    await d.say("Cursors: how much changed between two times");
    await d.press('#scope [data-do="marks"]');
    await d.wait(3);
    await d.press('#scope [data-do="marks"]');
    await d.run(() => {
      loadPreset("A spring and its graphs");
      Look.set(false);
    });
    await d.play();
    await d.say("One against the other: a spring's phase portrait, in light");
    await d.press("#scope label", " phase");
    await d.wait(6);
  },
  // a hundred things at once, and more
  async big(d) {
    const make = async (words, f, s) => {
      await d.say("");
      await d.run(f);
      await d.run(() => {
        rebuild();
        takeSnapshot();
        fitAll?.();
      });
      await d.say(words);
      await d.wait(0.7);
      await d.play();
      await d.wait(s);
    };
    await d.run(() => {
      Look.set(true);
      window.fitAll = null;
    });
    await make(
      "60 double pendulums: 180 parts, each able to touch any other",
      () => {
        clearAll();
        for (let i = 0; i < 60; i++) {
          const a = addPart("anchor", {
              props: { x: (i % 10) * 1.5, y: Math.floor(i / 10) * 2 },
            }),
            r = addPart("rod", { parent: a.id, props: { l: 0.6, m: 1 } }),
            s = addPart("rod", { parent: r.id, props: { l: 0.5, m: 0.5 } });
          state[r.id + ":th"] = { q: 1 + i * 0.1, w: 0 };
          state[s.id + ":th"] = { q: 0.5, w: 0 };
        }
        fitBounds([-1.5, 15, -1.6, 11.4]);
      },
      9
    );
    await make(
      "80 balls fall into a heap",
      () => {
        clearAll();
        addPart("ground", { props: {} });
        for (let i = 0; i < 80; i++) {
          const b = addPart("ball", { props: {} });
          state[b.id + ":x"] = {
            q: (i % 10) * 0.3 - 1.5 + 0.013 * (i % 7),
            w: 0,
          };
          state[b.id + ":y"] = { q: 0.6 + Math.floor(i / 10) * 0.3, w: 0 };
        }
        fitBounds([-3.2, 3.2, -0.5, 3.2]);
      },
      8
    );
    await make(
      "150 resistors, 150 capacitors and 150 diodes charge up",
      () => {
        clearAll();
        const L = [
            ["s", "battery", -8, 0, { eps: 9, r: 0.1 }, { r: 3 }],
            ["g", "ground", -8, -9],
          ],
          W = [["s.1", "g.0"]];
        let last = "s.0";
        for (let i = 0; i < 150; i++) {
          const x = (i % 30) * 5,
            y = -Math.floor(i / 30) * 14;
          L.push(
            ["r" + i, "resistor", x, y + 4, { R: 100 }],
            ["c" + i, "capacitor", x + 3, y, { C: 1e-4 }, { r: 3 }],
            ["d" + i, i % 2 ? "led" : "diode", x + 3, y - 6, {}, { r: 3 }]
          );
          W.push(
            [last, "r" + i + ".0"],
            [`r${i}.1`, `c${i}.0`],
            [`c${i}.1`, `d${i}.0`],
            [`d${i}.1`, "g.0"]
          );
          last = `r${i}.1`;
        }
        drawing(L, W);
        fitBounds([-12 * ckt.u, 154 * ckt.u, -68 * ckt.u, 12 * ckt.u]);
      },
      7
    );
  },
  // finding, placing, changing and asking
  async tools(d) {
    await d.run(() => {
      Look.set(false);
      emptyPlane();
      fitBounds([-3, 3, -1.2, 2.6]);
    });
    await d.say("Every part is on the shelf, by what it is for");
    for (const n of [
      "Machines",
      "Structures",
      "Circuits",
      "Chips",
      "Water",
      "Light",
      "Beams",
      "Matter",
      "Robots",
    ]) {
      await d.press("#tabs button, [role=tab]", n);
      await d.wait(0.9);
    }
    await d.say("Or search for it");
    await d.type("#find", "pendulum", 0.08);
    await d.wait(1.5);
    await d.key("Escape");
    await d.run(() => loadPreset("Atwood machine with a pendulum (sheet 1)"));
    await d.play();
    await d.say("Open an example, and select a part");
    await d.wait(1.5);
    await d.run(() => {
      selected = parts.find((p) => p.type === "pulley").id;
      renderPanel();
    });
    await d.say("Its size and material set its mass and inertia");
    await d.wait(3);
    await d.press("[role=tab]", "Equations");
    await d.say("Its equations of motion, worked out from what you built");
    await d.wait(4);
    await d.press("[role=tab]", "Analysis");
    await d.say("And ways to look further into it");
    await d.wait(3);
    await d.run(() => Look.set(true));
    await d.say("Light or dark, whenever you like");
    await d.wait(3);
  },
  // choosing many things, moving and changing them, and their equations, taken to Desmos
  async choose(d) {
    await d.run(() => {
      Look.set(true);
      loadPreset("Coupled carts with pendulums");
      playing = false;
      syncPlay();
      Side.pick("part");
      renderPanel();
    });
    const where = (i) => d.run((i) => posOf(parts[i].id), i),
      c1 = await where(0),
      r1 = await where(5),
      r2 = await where(6);
    await d.say("Press Select, and drag a box around what you want");
    await d.press("#boxtool");
    await d.pull([c1[0] - 1.4, c1[1] + 0.9], [r1[0] + 0.3, r1[1] - 0.4]);
    await d.wait(1);
    await d.press("#boxtool");
    await d.say("Only the equations of what is chosen: key E");
    await d.key("e");
    await d.wait(3);
    await d.say("Shift+click adds one more");
    await d.click(...(await d.on(r2)), "Shift");
    await d.wait(2.5);
    await d.press(".seg button", "On their own");
    await d.say("Or on their own, as if nothing else were there");
    await d.wait(3);
    await d.press(".eqbar button", "Copy as LaTeX");
    await d.say("Copied, for a report");
    await d.wait(2);

    await d.run(() => {
      Many.none();
      Eqs.how = "in";
      emptyPlane();
      for (const x of [-2, 0, 2]) {
        const a = addPart("anchor", { props: { x, y: 2.4 } }),
          r = addPart("rod", { parent: a.id, props: { l: 1, m: 1 } });
        state[`${r.id}:th`] = { q: 0.4, w: 0 };
      }
      rebuild();
      takeSnapshot();
      Many.none();
      Side.pick("part");
      renderPanel();
      fitBounds([-4, 6, -1, 4]);
    });
    await d.say("Several at once: drag one and all of them move");
    await d.press("#boxtool");
    await d.pull([-3, 3.1], [2.8, 0.9]);
    await d.press("#boxtool");
    await d.press("[role=tab]", "Part");
    await d.wait(1);
    const bob = await where(1);
    await d.pull(bob, [bob[0] + 0.8, bob[1] - 0.5]);
    await d.wait(1);
    await d.say("Type a length once, and each of them gets it");
    await d.value("1.6");
    await d.wait(1.5);
    await d.say(
      "Ctrl+D copies them, Delete takes them away, Ctrl+Z brings them back"
    );
    await d.combo("Control", "d");
    await d.wait(1.5);
    await d.key("Delete");
    await d.wait(1.5);
    await d.combo("Control", "z");
    await d.wait(1.5);
    await d.run(() => Many.none());
    await d.play();
    await d.wait(3);

    await d.run(() => {
      loadPreset("Double pendulum (chaotic)");
      playing = false;
      syncPlay();
      Side.pick("eq");
      renderPanel();
    });
    await d.say("The same equations, as rows that run in Desmos");
    await d.wait(1.5);
    await d.press(".eqbar button", "Copy for Desmos");
    await d.wait(1.5);
    await d.run(() => {
      const box = document.createElement("div");
      box.id = "__desmos";
      box.style.cssText = "position:fixed;inset:0;z-index:9000;background:#fff";
      document.body.append(box);
      window.__D = Desmos.GraphingCalculator(box, { actions: true });
      __D.setMathBounds({ left: -4, right: 4, bottom: -0.6, top: 6 });
      document.querySelector("#__desmos .dcg-api-trial-notice-close")?.click();
    });
    await d.say("An empty Desmos graph: Ctrl+V");
    await d.wait(1.5);
    await d.press("#__desmos .dcg-expressionitem");
    await d.combo("Control", "v");
    await d.wait(3);
    await d.say("Each press of the last row is one step in time");
    await d.run(() => {
      const rows = __D.getExpressions();
      window.__last = rows.at(-1).id;
      document
        .querySelector(`#__desmos .dcg-expressionitem[expr-id="${__last}"]`)
        ?.scrollIntoView({ block: "center" });
    });
    await d.wait(1);
    for (let i = 0; i < 40; i++) {
      await d.press(
        "#__desmos .dcg-action-button, #__desmos [aria-label*=action i]"
      );
      await d.wait(0.05);
    }
    await d.wait(2);
  },
  // a circuit, and the equations that hold for it
  async circuit(d) {
    await d.run(() => {
      Look.set(true);
      loadPreset("A gate made of transistors");
      Side.pick("eq");
      renderPanel();
    });
    await d.play();
    await d.say("A circuit has its own equations too: one for each joint");
    await d.wait(3);
    for (let i = 0; i < 4; i++) {
      await d.over(".points", i);
      await d.wait(1.2);
    }
    await d.say("Point at a line, and the parts it is about light up");
    await d.over(".points", 6);
    await d.wait(2);
    await d.press(".eqbar button", "Copy as LaTeX");
    await d.wait(2);
  },
  // friction that holds and lets go, parts put in order, how far ahead a motion can be known
  async order(d) {
    await d.run(() => {
      Look.set(true);
      loadPreset("A block that rides on a shaking cart");
      playing = false;
      syncPlay();
    });
    const block = await d.run(() =>
      posOf(parts.find((p) => p.type === "slider").id)
    );
    await d.say("Only friction carries this block. Click it to see its forces");
    await d.click(...(await d.on(block)));
    await d.wait(1);
    await d.play();
    await d.wait(5);
    await d.say("The lower cart swings farther: there the block slips");
    await d.wait(6);

    await d.run(() => {
      emptyPlane();
      const u = ckt.u;
      for (const [t, x, y] of [
        ["resistor", -6, 3],
        ["lamp", -3, -1],
        ["inductor", 2, 2],
        ["capacitor", 7, -2],
      ])
        addComp(t, x * u, y * u, {});
      rebuild();
      Side.pick("part");
      renderPanel();
      fitBounds([-3, 3, -1.6, 1.6]);
    });
    await d.say("Ctrl+A chooses everything. Then put it in order");
    await d.combo("Control", "a");
    await d.wait(1.5);
    await d.press("aside button", "middle");
    await d.wait(1.2);
    await d.press("aside button", "across");
    await d.say("In one line, with even gaps");
    await d.wait(1.8);
    await d.press("aside button", "Mirror");
    await d.say("Mirrored as one");
    await d.wait(1.8);

    await d.run(() => {
      Many.none();
      loadPreset("Double pendulum (chaotic)");
      Side.pick("more");
      renderPanel();
    });
    await d.play();
    await d.say("How far ahead can this motion be known?");
    await d.press("aside button", "Compare two starts");
    await d.wait(8);
  },
  // every example in the gallery, one after the other
  examples1: (d) => everyExample(d, 0),
  examples2: (d) => everyExample(d, 1),
  examples3: (d) => everyExample(d, 2),
  // out to the planets and in to the nucleus with the wheel alone
  async wheel(d) {
    await d.run(() => {
      Look.set(true);
      loadPreset("Atwood machine with a pendulum (sheet 1)");
    });
    await d.play();
    await d.say("The wheel zooms, and it takes a good deal of it to leave");
    await d.wait(2);
    await d.turn(120, 60, "Space");
    await d.say("Space");
    await d.wait(3);
    await d.turn(-120, 90, "Human");
    await d.say("And back");
    await d.wait(2);
  },
  levels1: (d) => everyLevel(d, "Space", "space"),
  levels2: (d) => everyLevel(d, "Micro", "micro"),
  levels3: (d) => everyLevel(d, "Atoms", "atoms"),
  levels4: (d) => everyLevel(d, "Nucleus", "nucleus"),
  async gpu(d) {
    await d.build("GPU made of gates (rings)", "A GPU, from the gates up");
    await d.say("Four lanes draw rings, 64 dots a picture");
    await d.wait(14);
  },
};

async function everyExample(d, k) {
  const names = await d.run(() => Object.keys(PRESETS)),
    each = Math.ceil(names.length / 3);
  await d.run(() => Look.set(true));
  for (const n of names.slice(k * each, (k + 1) * each)) {
    await d.run((n) => {
      loadPreset(n);
      document.querySelector("dialog[open]")?.close();
    }, n);
    await d.play();
    await d.say(n);
    await d.wait(3);
  }
}

async function everyLevel(d, button, key) {
  await d.press("button", button);
  await d.level();
  const n = await d.inside((k) => SB[k].presets.length, key);
  for (let i = 0; i < n; i++) {
    const words = await d.inside(
      (k, i) => {
        SB[k].runPreset(SB[k].presets[i][1]);
        return SB[k].presets[i][0];
      },
      key,
      i
    );
    await d.say(`${button}: ${words}`);
    await d.wait(3);
  }
}

async function film(browser, name) {
  const page = await browser.newPage();
  page.setDefaultTimeout(120000);
  page.on("pageerror", (e) => console.log(`${name}: page error ${e.message}`));
  // a drawing that fails is only a warning on the page: here it ends the film
  let broken = "";
  page.on("console", (m) => {
    if (m.text().startsWith("overlay:")) broken ||= m.text();
  });
  await page.setViewport(SIZE);
  await page.evaluateOnNewDocument(() => {
    const raf = window.requestAnimationFrame.bind(window),
      real = performance.now.bind(performance);
    let held = false,
      now = 0,
      seed = 20261222;
    const queue = [];
    // a level's page works for so many milliseconds of a picture: it has to see them pass
    const top = window.parent === window;
    let from = 0;
    performance.now = () =>
      held ? now + (top ? 0 : Math.min(30, real() - from)) : real();
    window.requestAnimationFrame = (f) =>
      held ? queue.push(f) : raf((x) => (held ? queue.push(f) : f(x)));
    window.__hold = () => {
      now = real();
      held = true;
    };
    window.__tick = (ms) => {
      now += ms;
      from = real();
      for (const f of queue.splice(0)) f(now);
    };
    Math.random = () => {
      seed = (seed + 0x6d2b79f5) | 0;
      let t = Math.imul(seed ^ (seed >>> 15), 1 | seed);
      t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
      return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    };
  });
  await page.goto(`${BASE}mechanics-builder/`, { waitUntil: "load" });
  await new Promise((r) => setTimeout(r, 2500));
  await page.evaluate(() => {
    const s = document.createElement("style");
    s.textContent = `#__dot{position:fixed;width:24px;height:24px;margin:-12px 0 0 -12px;border-radius:50%;
      border:2px solid #dd6b20;background:rgba(221,107,32,.35);z-index:99999;pointer-events:none;box-sizing:border-box}
      #__cap{position:fixed;left:50%;transform:translateX(-50%);bottom:18px;z-index:99998;pointer-events:none;
      background:#1a202c;color:#fff;border-radius:8px;padding:9px 14px;font:600 17px/1.3 system-ui,sans-serif}
      body:has(#sheetbar) #__cap{bottom:78px}
      body:has(#scope:not([hidden])) #__cap{bottom:auto;top:128px}
      #__cap:empty{display:none}
      #toast{bottom:auto!important;top:76px!important}
      dialog #__dot,dialog #__cap{z-index:99999}`;
    document.head.append(s);
    // held by name too: a window that closes takes them off the page with it
    for (const id of ["__dot", "__cap"])
      document.body.append(
        (window[id] = Object.assign(document.createElement("div"), { id }))
      );
    /** the next move of a plain way to play: what to tap, from what the screen's memory says */
    window.__move = () => {
      const S = ckt.comps.find((c) => c.type === "ram").S.mem,
        P = PC16.placesOf(),
        at = (n, i = 0) => S[P[n] + i],
        heaps = Array.from({ length: 7 }, (_, x) => {
          const n = at("size", x),
            u = at("under", x);
          return {
            x: 2 + 3 * x,
            hidden: u,
            open: Array.from({ length: n - u }, (_, i) => ({
              c: at("card", 20 * x + u + i),
              y: 3 + (u ? 1 : 0) + i,
            })),
          };
        }),
        r = (c) => c % 13,
        s = (c) => Math.floor(c / 13),
        home = [0, 1, 2, 3].map((i) => at("home", i)),
        waste = at("up") ? at("deck", at("up") - 1) : -1,
        fits = (c, h) => {
          const u = h.open.at(-1)?.c;
          return u === undefined
            ? r(c) === 12
            : r(u) === r(c) + 1 && s(u) < 2 !== s(c) < 2;
        },
        to = (h) => [h.x, h.open.at(-1)?.y ?? 3];
      for (const h of heaps) {
        const l = h.open.at(-1);
        if (l && home[s(l.c)] === r(l.c)) return [to(h), to(h)];
      }
      if (waste >= 0 && home[s(waste)] === r(waste))
        return [
          [5, 0],
          [5, 0],
        ];
      for (const h of heaps) {
        const f = h.open[0];
        if (!f || !h.hidden) continue;
        const t = heaps.find((q) => q !== h && fits(f.c, q));
        if (t) return [[h.x, f.y], to(t)];
      }
      const t = waste >= 0 && heaps.find((q) => fits(waste, q));
      return t ? [[5, 0], to(t)] : [[2, 0]];
    };
    // Desmos's own notice about its trial key, closed with its own cross
    document.querySelector(".dcg-api-trial-notice-close")?.click();
    __hold();
  });
  await new Promise((r) => setTimeout(r, 200));

  fs.mkdirSync(OUT, { recursive: true });
  const file = path.join(OUT, `build-${name}.mp4`),
    ff = spawn(
      ffmpeg,
      `-loglevel error -y -f image2pipe -framerate ${FPS} -c:v mjpeg -i - -c:v libx264 -pix_fmt yuv420p -crf 24 -movflags +faststart`
        .split(" ")
        .concat(file),
      { stdio: ["pipe", "inherit", "inherit"] }
    );
  let frames = 0,
    at = [SIZE.width / 2, SIZE.height / 2];
  const shoot = async () => {
    if (broken) throw Error(`${name}: ${broken}`);
    await page.evaluate((ms) => {
      // an open window is above everything outside it, the hand and the words too
      const host = document.querySelector("dialog[open]") ?? document.body;
      if (!host.contains(__dot) || __dot.parentNode !== host)
        host.append(__dot, __cap);
      const inner = Array.from(window.frames).filter((f) => f.__holding);
      for (let i = 0; i < 2; i++) {
        __tick(ms / 2);
        for (const f of inner) f.__tick(ms / 2);
      }
    }, 1000 / FPS);
    frames++;
    if (CHECK) return;
    const jpg = await page.screenshot({
      type: "jpeg",
      quality: 88,
      optimizeForSpeed: true,
      captureBeyondViewport: false,
    });
    if (!ff.stdin.write(jpg))
      await new Promise((r) => ff.stdin.once("drain", r));
  };
  const d = {
    /** a tap on one letter of the solitaire computer's screen */
    cell: async (x, y) => {
      const p = await page.evaluate(
        (X, Y) => {
          const c = ckt.comps.find((q) => q.props.def?.name === "Screen"),
            [l, t, w, h] = PC16.frame(c),
            z = calc.mathToPixels({
              x: c.x + (l + ((X + 0.6) / PC16.COLS) * w) * ckt.u,
              y: c.y + (t - ((Y + 0.5) / PC16.ROWS) * h) * ckt.u,
            }),
            r = calcHost.getBoundingClientRect();
          return [r.left + z.x, r.top + z.y];
        },
        x,
        y
      );
      await d.move(...p, 9);
      await page.mouse.down();
      await d.wait(0.1);
      await page.mouse.up();
      await d.wait(0.25);
    },
    type: async (css, words, pause = 0.09) => {
      await d.press(css);
      for (const ch of words) {
        if (ch === "\n") await page.keyboard.press("Enter");
        else await page.keyboard.type(ch);
        await d.wait(pause);
      }
    },
    say: async (t) => {
      if (CHECK)
        await page.screenshot({
          path: path.join(
            OUT,
            `${name}-${String(frames).padStart(5, "0")}.png`
          ),
        });
      await page.evaluate((x) => (__cap.textContent = x), t);
    },
    run: (f, ...a) => page.evaluate(f, ...a),
    key: (k) => page.keyboard.press(k),
    play: () =>
      page.evaluate(() => {
        if (!playing) {
          playing = true;
          syncPlay();
        }
      }),
    /** the level's page, once it is there, on the film's clock too */
    level: async () => {
      for (let i = 0; i < 400; i++) {
        const ok = await page.evaluate(() => {
          const f = document.querySelector("iframe")?.contentWindow;
          if (!f?.SB?.pack || !f.__hold) return false;
          if (!f.__holding) f.__hold();
          return (f.__holding = true);
        });
        if (ok) break;
        await new Promise((r) => setTimeout(r, 50));
      }
      await d.wait(1.5);
    },
    inside: (f, ...a) =>
      page
        .frames()
        .find((x) => x.url().includes("scale-levels"))
        .evaluate(f, ...a),
    /** a place on the graph, as shares of its width and height */
    spot: (u, v) =>
      page.evaluate(
        (u, v) => {
          const r = document
            .querySelector("#scope canvas")
            .getBoundingClientRect();
          return [r.left + u * r.width, r.top + v * r.height];
        },
        u,
        v
      ),
    wheel: async (u, v, dy, n) => {
      await d.move(...(await d.spot(u, v)));
      for (let i = 0; i < n; i++) {
        await page.mouse.wheel({ deltaY: dy });
        await d.wait(0.1);
      }
    },
    drag: async (a, b) => {
      await d.move(...(await d.spot(...a)));
      await page.mouse.down();
      await d.move(...(await d.spot(...b)), 24);
      await page.mouse.up();
      await d.wait(0.1);
    },
    /** a place on the sheet, on the screen */
    on: ([x, y]) =>
      page.evaluate(
        (x, y) => {
          const r = calcHost.getBoundingClientRect(),
            o = calc.mathToPixels({ x, y });
          return [r.left + o.x, r.top + o.y];
        },
        x,
        y
      ),
    /** the mouse held down from one place on the sheet to another */
    pull: async (a, b) => {
      await d.move(...(await d.on(a)));
      await page.mouse.down();
      await d.move(...(await d.on(b)), 24);
      await page.mouse.up();
      await d.wait(0.3);
    },
    combo: async (hold, k) => {
      await page.keyboard.down(hold);
      await page.keyboard.press(k);
      await page.keyboard.up(hold);
      await d.wait(0.2);
    },
    /** the mouse over the i-th of these, without a click */
    over: async (css, i) => {
      const p = await page.evaluate(
        (q, i) => {
          const e = document.querySelectorAll(q)[i];
          e.scrollIntoView({ block: "center" });
          const r = e.getBoundingClientRect();
          return [r.left + 40, r.top + r.height / 2];
        },
        css,
        i
      );
      await d.move(...p);
    },
    /** along the graph until the words of a hit show */
    hoverHit: async () => {
      await page.evaluate(() => {
        const plain = CanvasRenderingContext2D.prototype.fillText;
        CanvasRenderingContext2D.prototype.fillText = function (w, ...r) {
          if (/ meets /.test(w)) window.__drawn = w;
          return plain.call(this, w, ...r);
        };
      });
      for (let u = 0.95; u > 0.2; u -= 0.004) {
        const [x, y] = await d.spot(u, 0.5);
        await page.mouse.move(x, y);
        at = [x, y];
        await page.evaluate(
          (p, q) => {
            __dot.style.left = p + "px";
            __dot.style.top = q + "px";
          },
          x,
          y
        );
        if (Math.round(u * 250) % 3 === 0) await shoot();
        if (await page.evaluate(() => /meets/.test(window.__drawn ?? "")))
          return;
      }
    },
    /** the wheel over the plane until that level's button is the one pressed */
    turn: async (dy, most, name) => {
      const r = await page.evaluate(() => {
        const r = calcHost.getBoundingClientRect();
        return [r.left + r.width / 2, r.top + r.height / 2];
      });
      await d.move(...r);
      for (let i = 0; i < most; i++) {
        await page.mouse.wheel({ deltaY: dy });
        await d.wait(0.12);
        const there = await page.evaluate(
          (n) =>
            [...document.querySelectorAll("button")].some(
              (b) =>
                b.textContent.startsWith(n) &&
                (b.classList.contains("on") ||
                  b.getAttribute("aria-pressed") === "true")
            ),
          name
        );
        if (there) break;
      }
      if (name !== "Human") await d.level();
    },
    wait: async (s) => {
      for (let i = 0; i < s * FPS; i++) await shoot();
    },
    move: async (x, y, n = 16) => {
      const [a, b] = at;
      for (let i = 1; i <= n; i++) {
        const u = i / n,
          e = u * u * (3 - 2 * u);
        at = [a + (x - a) * e, b + (y - b) * e];
        await page.mouse.move(...at);
        await page.evaluate(
          (p, q) => {
            __dot.style.left = p + "px";
            __dot.style.top = q + "px";
          },
          ...at
        );
        await shoot();
      }
    },
    click: async (x, y, hold) => {
      await d.move(x, y);
      if (hold) await page.keyboard.down(hold);
      await page.mouse.down();
      await shoot();
      await page.mouse.up();
      if (hold) await page.keyboard.up(hold);
      await shoot();
    },
    /** a button, by selector and by how its words begin */
    press: async (css, words = "") => {
      const p = await page.evaluate(
        (q, w) => {
          const all = [...document.querySelectorAll(q)];
          // what is on the shelf may be behind another tab
          if (all[0]?.closest("#shelf")) Ribbon.reveal(all[0]);
          const b = all.find(
            (x) => x.offsetParent && x.textContent.startsWith(w)
          );
          if (!b) return null;
          b.scrollIntoView({ block: "center" });
          const r = b.getBoundingClientRect();
          return [r.left + r.width / 2, r.top + r.height / 2];
        },
        css,
        words
      );
      if (!p) throw Error(`${name}: no ${css} ${words}`);
      await d.click(...p);
    },
    /** from the palette onto the open sheet, x and y in its grid steps */
    place: async (type, x, y) => {
      const from = await page.evaluate((q) => {
        const el = Ribbon.reveal(q);
        const r = el.getBoundingClientRect();
        return [r.left + r.width / 2, r.top + r.height / 2];
      }, type);
      await d.move(...from, 12);
      // the browser's own picture of a dragged part is not in its screenshots
      await page.evaluate((q) => {
        const cv = document.querySelector(
            `.part[data-part="${CSS.escape(q)}"] canvas`
          ),
          c = document.createElement("canvas");
        c.id = "__held";
        [c.width, c.height] = [cv.width, cv.height];
        c.getContext("2d").drawImage(cv, 0, 0);
        c.style.cssText =
          "position:absolute;left:50%;top:50%;transform:translate(-50%,-50%) scale(1.5)";
        __dot.append(c);
      }, type);
      const to = await d.at(x, y);
      await d.move(...to, 20);
      await page.evaluate(
        (q, X, Y) => {
          Ribbon.shut();
          document.getElementById("__held").remove();
          const dataTransfer = new DataTransfer();
          dataTransfer.setData("text/plain", "c:" + q);
          calcHost.dispatchEvent(
            new DragEvent("drop", {
              bubbles: true,
              cancelable: true,
              clientX: X,
              clientY: Y,
              dataTransfer,
            })
          );
        },
        type,
        ...to
      );
      await d.wait(0.2);
    },
    at: (x, y) =>
      page.evaluate(
        (X, Y) => {
          // from the middle between the sheet's pins
          const L = (n) => sheet().comps.find((c) => c.props.name === n),
            C = sheet().comps[0], // on the main sheet: from its first part
            z = calc.mathToPixels(
              ckt.path.length
                ? {
                    x: (L("A").x + L("Q").x) / 2 + X * ckt.u,
                    y: L("A").y + (Y - 2) * ckt.u,
                  }
                : { x: C.x + X * ckt.u, y: C.y + Y * ckt.u }
            ),
            h = calcHost.getBoundingClientRect();
          return [h.left + z.x, h.top + z.y];
        },
        x,
        y
      ),
    /** where a pin is: a part's type (":1" for the second of them) or a pin's name */
    pin: async ([who, k]) => {
      const p = await page.evaluate(
        (w, i) => {
          const [type, n = 0] = w.split(":"),
            all = sheet().comps,
            c =
              all.find((q) => q.type === "label" && q.props.name === w) ??
              all.filter((q) => q.type === type)[n];
          if (!c) return null;
          const [x, y] =
              i < 0
                ? [c.x + (c.props.side ?? 0) * 1.2 * ckt.u, c.y]
                : pinAt(c, i),
            z = calc.mathToPixels({ x, y }),
            h = calcHost.getBoundingClientRect();
          return [h.left + z.x, h.top + z.y];
        },
        who,
        k
      );
      if (!p) throw Error(`${name}: no pin ${who}`);
      return p;
    },
    wire: async (from, to) => {
      const n = () => page.evaluate(() => sheet().wires.length),
        was = await n();
      await d.move(...(await d.pin(from)), 10);
      await page.mouse.down();
      await d.move(...(await d.pin(to)), 16);
      await page.mouse.up();
      await d.wait(0.15);
      if ((await n()) !== was + 1) {
        if (CHECK)
          await page.screenshot({ path: path.join(OUT, "failed.png") });
        throw Error(`${name}: ${from} to ${to} failed`);
      }
    },
    turn: async (n = 1) => {
      for (let i = 0; i < n; i++) await page.keyboard.press("r");
      await d.wait(0.3);
    },
    /** steps back a little, so the captions cover nothing */
    wide: async () => {
      await d.run(() => {
        // the page is wide and low beside the shelf, so it steps back by its width
        const w = view[1] - view[0],
          h = view[3] - view[2];
        Chips.glide(
          [
            view[0] - w / 4,
            view[1] + w / 4,
            view[2] - h / 3.4,
            view[3] + h / 5,
          ],
          0.6
        );
      });
      await d.wait(0.7);
    },
    /** moves a pin by some grid steps */
    dragPin: async (who, x, y) => {
      const p = await d.pin([who, -1]),
        [a, b] = await d.at(0, 0),
        [e, f] = await d.at(x, y);
      await d.move(...p, 12);
      await page.mouse.down();
      await d.move(p[0] + e - a, p[1] + f - b, 12);
      await page.mouse.up();
      await d.wait(0.2);
    },
    /** types into the first box of the chosen part's panel */
    value: async (words) => {
      await d.press("#panel table.props input");
      await page.evaluate(() => document.activeElement.select?.());
      for (const ch of words) {
        await page.keyboard.type(ch);
        await d.wait(0.1);
      }
      await page.keyboard.press("Enter");
      await page.evaluate(() => document.activeElement.blur());
      await d.wait(0.5);
    },
    tap: async (who) => {
      await d.click(...(await d.pin([who, -1])));
      await d.wait(0.4);
    },
    erase: async (who) => {
      const n = await page.evaluate(() => sheet().comps.length);
      await page.evaluate((w) => {
        ckt.sel = new Set([sheet().comps.find((c) => c.props.name === w).id]);
      }, who);
      await d.wait(0.5);
      await page.keyboard.press("Delete");
      await d.wait(0.3);
      if ((await page.evaluate(() => sheet().comps.length)) !== n - 1)
        throw Error(`${name}: ${who} is still there`);
    },
    name: async (words) => {
      await d.press("#sheetbar input");
      await page.evaluate(() =>
        document.querySelector("#sheetbar input").select()
      );
      for (const ch of words) {
        await page.keyboard.type(ch);
        await d.wait(0.1);
      }
      await page.keyboard.press("Enter");
      await d.wait(0.4);
      const is = await page.evaluate(() => sheet().name);
      if (is !== words) throw Error(`${name}: it is called ${is}`);
    },
    /** turn the wheel over a chip until the sheet inside it is the open one */
    into: async (who) => {
      const depth = () => page.evaluate(() => ckt.path.length),
        was = await depth(),
        p = await page.evaluate((w) => {
          const X = (view[0] + view[1]) / 2,
            Y = (view[2] + view[3]) / 2,
            far = (c) => Math.hypot(c.x - X, c.y - Y),
            c = sheet()
              .comps.filter((q) => q.type === "chip" && q.props.def.name === w)
              .sort((a, b) => far(a) - far(b))[0],
            z = calc.mathToPixels({ x: c.x, y: c.y }),
            h = calcHost.getBoundingClientRect();
          return [h.left + z.x, h.top + z.y];
        }, who);
      await d.move(...p, 14);
      for (let i = 0; i < 400 && (await depth()) === was; i++) {
        await page.mouse.wheel({ deltaY: -60 });
        await shoot();
      }
      if ((await depth()) === was) throw Error(`${name}: never entered ${who}`);
      // and on until it fills the window
      await d.run(() => {
        const s = sheet().comps,
          x = s.map((c) => c.x),
          y = s.map((c) => c.y),
          cx = (Math.min(...x) + Math.max(...x)) / 2,
          cy = (Math.min(...y) + Math.max(...y)) / 2,
          r = calcHost.clientHeight / calcHost.clientWidth,
          w = Math.max(
            (Math.max(...x) - Math.min(...x)) / 2 + 5 * ckt.u,
            ((Math.max(...y) - Math.min(...y)) / 2 + 4 * ckt.u) / r
          );
        Chips.glide([cx - w, cx + w, cy - w * r, cy + w * r], 0.8);
      });
      await d.wait(0.9);
    },
    out: async () => {
      const home = () =>
        page.evaluate(() => !ckt.path.length && view[1] - view[0] > 20);
      for (let i = 0; i < 700 && !(await home()); i++) {
        await page.mouse.wheel({ deltaY: 90 });
        await shoot();
      }
      if (!(await home())) throw Error(`${name}: never came out`);
    },
    /** open an example, press its button, and film until the last part is on */
    build: async (preset, title) => {
      await page.evaluate((n) => {
        loadPreset(n);
        __tick(16);
      }, preset);
      await new Promise((r) => setTimeout(r, 600));
      await d.say(title);
      await d.wait(2.5);
      // a robot's example opens with its program over the panel
      const shut = await page.evaluate(() => {
        const b = [...document.querySelectorAll("button")].find(
          (x) => x.textContent === "Close" && x.offsetParent
        );
        const r = b?.getBoundingClientRect();
        return r && [r.left + r.width / 2, r.top + r.height / 2];
      });
      if (shut) await d.click(...shut);
      const box = await page.evaluate(() => {
        const b = [...document.querySelectorAll("button")].find(
          (x) => x.textContent === "Watch it being built"
        );
        b.scrollIntoView({ block: "center" });
        const r = b.getBoundingClientRect();
        return [r.left + r.width / 2, r.top + r.height / 2];
      });
      await d.say("");
      await d.click(...box);
      await page.mouse.move(SIZE.width * 0.5, SIZE.height - 4);
      await page.evaluate(() => (__dot.style.left = "-50px"));
      const busy = () => page.evaluate(() => Assemble.on || !!show);
      if (!(await busy())) throw Error(`${name}: ${preset} did not start`);
      while (await busy()) await shoot();
    },
    flip: async (k) => {
      const [x, y] = await page.evaluate((i) => {
        const c = ckt.comps.filter((q) => q.type === "switch")[i],
          z = calc.mathToPixels({ x: c.x, y: c.y }),
          h = calcHost.getBoundingClientRect();
        return [h.left + z.x, h.top + z.y];
      }, k);
      const was = await page.evaluate(
        (i) => !!ckt.comps.filter((q) => q.type === "switch")[i].S.closed,
        k
      );
      await d.click(x, y);
      const is = await page.evaluate(
        (i) => !!ckt.comps.filter((q) => q.type === "switch")[i].S.closed,
        k
      );
      if (is === was) throw Error(`${name}: switch ${k} did not move`);
    },
  };
  await FILMS[name](d);
  if (CHECK) await d.say("");
  ff.stdin.end();
  await new Promise((r) => ff.on("close", r));
  await page.close();
  console.log(`${file}: ${(frames / FPS).toFixed(0)} s`);
}

(async () => {
  for (const name of ONLY.length ? ONLY : Object.keys(FILMS)) {
    const browser = await puppeteer.launch({
      headless: true,
      protocolTimeout: 600000,
    });
    await browser
      .defaultBrowserContext()
      .overridePermissions(new URL(BASE).origin, [
        "clipboard-read",
        "clipboard-write",
      ]);
    try {
      await film(browser, name);
    } catch (e) {
      console.log(`${name}: ${e.stack}`);
    }
    // Windows may still hold a file of the browser's own profile
    await browser.close().catch(() => {});
  }
  process.exit(0);
})();
