/*
 * The 3D build by hand: a petrol engine from nothing, and all it drives. Every part is drawn, typed or
 * taken from the shelf, and joined by touching two faces.
 */
module.exports = ({ h, wait }) => {
  const { Shop } = require("./shop.cjs"),
    s = new Shop(h),
    P = {},
    { page } = h,
    up = [0, 0, 1],
    name = (n) => h.fill("css=#panel > input", n),
    draw = async () => {
      await s.button("Draw on this face");
      await wait(900);
    },
    /** an empty drawing, from the tab Draw; the tools to draw with come with it */
    sheet = async () => {
      await h.click("Draw", { within: "#rtabs" });
      await wait(300);
      await h.click("css=.part[data-name='Rectangle']", { within: "#shelf" });
    },
    show = async (f) => {
      await h.click("Show", { within: "header", exact: false });
      await wait(250);
      await f();
      await wait(250);
      if (await page.$eval("#look", (e) => e.parentElement.open)) await h.click("Show", { within: "header", exact: false }); // prettier-ignore
    },
    done = async (how) => {
      await h.click(how, { within: "#tools" });
      await wait(800);
    },
    pin = (r) => ({ kind: "round", r, out: true }),
    hole = (r) => ({ kind: "round", r, out: false }),
    flat = (n) => ({ kind: "flat", n });
  return {
    s,
    P,
    async start() {
      if (!(await page.evaluate(() => Page.seen.real)))
        await show(() => h.click("Realistic", { within: "#look" }));
      await wait(600);
      await h.key("/");
      P.base = await s.typed("concrete plate 700 long 560 wide 24 thick");
      await h.click("Held still", { within: "#panel" });
      await s.all();
    },
    /** a box drawn on the slab, hollow, with a window and a bearing cut through it */
    async crankcase() {
      await sheet();
      await wait(900);
      await s.drawn("Rectangle", -40, -50, 40, 50);
      await done("Push out");
      P.box = (await s.ids()).at(-1);
      await s.set("Height", 118);
      await s.set("Wall, if hollow", 9);
      await s.set("Left", -44);
      await s.set("Right", 44);
      await s.set("Round corners", 12);
      await name("Crankcase");
      await s.stuff("aluminium");
      await s.face(P.box, flat([0, -1, 0]));
      await draw();
      await s.drawn("Rectangle", -20, -40, 20, 40);
      await done("Cut in");
      await s.set("Left", -26);
      await s.set("Right", 26);
      await s.set("Round corners", 10);
      await s.face(P.box, flat([1, 0, 0]));
      await draw();
      await s.drawn("Circle", 0, 10, 0, 20);
      await done("Cut in");
      await s.set("Radius", 10.05);
    },
    async crank() {
      await s.near(P.box);
      P.crank = await s.shelf("Crankshaft, one throw");
      await s.set("Front", 70);
      await s.set("Rear", 62);
      await s.join(P.crank, pin(10), P.box, hole(10.05));
      await s.place("x", 0);
      P.rod = await s.shelf("Connecting rod");
      await s.join(P.rod, hole(8.05), P.crank, pin(8));
    },
    /** the piston with its pin goes on the rod, and all three then find their way into the cylinder */
    async piston() {
      await s.near(P.box);
      P.piston = await s.shelf("Piston");
      P.wrist = await s.typed("pin 10 across 44 long");
      await s.join(P.wrist, {}, P.piston, hole(5.03));
      await s.set("Piston", "Fixed");
      await s.join(P.wrist, {}, P.rod, hole(5.05));
      P.cylinder = await s.shelf("Cylinder with cooling fins");
      await s.set("High", 94);
      await s.join(P.cylinder, {}, P.box, flat(up));
      await s.join(P.piston, {}, P.cylinder, hole(25));
      await s.set("Cylinder with cooling fins", "Slides");
    },
    /** head and flywheel, petrol over the piston, and the first turn by hand */
    async fire() {
      await s.near(P.cylinder);
      P.head = await s.shelf("Cylinder head with a plug");
      await s.join(P.head, {}, P.cylinder, flat(up));
      P.wheel = await s.typed("flywheel 120 across");
      await s.join(P.wheel, {}, P.crank, pin(10));
      await s.place("x", -67);
      await s.set("Crankshaft, one throw", "Fixed");
      await s.tab("Joints");
      await h.click("Cylinder with cooling fins – Piston", { within: "#panel", exact: false }); // prettier-ignore
      await s.button("Burn petrol over it");
      await h.click("Crankcase – Crankshaft, one throw", { within: "#panel", exact: false }); // prettier-ignore
      await s.set("Turns at the start", 1800);
      await s.set("Air holds back", 0.00012);
      await s.set("Friction", 0.1);
      await s.tab("Part");
    },
    /** a belt from the engine to a shaft in two bearings */
    async belt() {
      await s.near(P.cylinder, 900);
      P.drive = await s.typed("pulley 40 across bore 20");
      await s.join(P.drive, {}, P.crank, pin(10));
      await s.place("x", 62);
      await s.set("Crankshaft, one throw", "Fixed");
      await s.all();
      P.bearA = await s.typed("bearing housing bore 20 high 69");
      await s.button("Turn z");
      await s.join(P.bearA, {}, P.base, { ...flat(up), near: [40, 150, 24] });
      await s.place("x", 30);
      await s.place("y", 150);
      P.line = await s.typed("shaft 20 across 250 long");
      await s.join(P.line, pin(10), P.bearA, hole(10.05));
      await s.place("x", 5);
      P.bearB = await s.typed("bearing housing bore 20 high 69");
      await s.join(P.bearB, hole(10.05), P.line, pin(10));
      await s.place("x", 170);
      P.driven = await s.typed("pulley 90 across bore 20");
      await s.join(P.driven, {}, P.line, pin(10));
      await s.place("x", 62);
      await s.set("Pin or shaft", "Fixed");
      await s.face(P.drive, {}, { keys: ["Shift"] });
      await s.button("Belt");
    },
    /** a small gear drives a large one: the second shaft turns slower, and with more force */
    async gears() {
      await s.near(P.bearB, 700);
      P.small = await s.typed("gear 24 teeth 12 thick bore 20");
      await s.join(P.small, hole(10.05), P.line, pin(10));
      await s.place("x", 232);
      await s.set("Pin or shaft", "Fixed");
      P.bearC = await s.typed("bearing housing bore 14 high 69");
      await s.button("Turn z");
      await s.join(P.bearC, {}, P.base, { ...flat(up), near: [205, 80, 24] });
      await s.place("x", 205);
      await s.place("y", 80);
      P.second = await s.typed("shaft 14 across 110 long");
      await s.join(P.second, pin(7), P.bearC, hole(7.05));
      await s.place("x", 190);
      P.big = await s.typed("gear with spokes 46 teeth 10 thick bore 14");
      await s.join(P.big, hole(7.05), P.second, pin(7));
      await s.place("x", 233);
      await s.set("Pin or shaft", "Fixed");
      P.bearD = await s.shelf("Bearing housing");
      await s.set("Bore", 14);
      await s.set("High", 69);
      await s.join(P.bearD, hole(7.05), P.second, pin(7));
      await s.place("x", 268);
    },
    /** a crank on the second shaft pushes a ram to and fro, against a spring */
    async ram() {
      await s.near(P.bearD, 700);
      P.arm = await s.typed("crank with a handle 30 long hole 14 8 thick");
      await s.join(P.arm, hole(7.05), P.second, pin(7));
      await s.place("x", 288);
      await s.set("Pin or shaft", "Fixed");
      P.guide = await s.typed("bearing housing bore 20 high 69 wide 30");
      await s.join(P.guide, {}, P.base, { ...flat(up), near: [306, -110, 24] });
      await s.place("x", 306);
      await s.place("y", -110);
      P.ram = await s.typed("shaft 20 across 150 long");
      await s.stuff("brass");
      await s.join(P.ram, pin(10), P.guide, hole(10.05));
      await s.set("Bearing housing", "Slides");
      await s.near(P.ram, 500);
      P.cross = await s.typed("pin 12.6 across 36 long");
      await s.button("Turn y");
      await s.place("z", 93);
      await s.place("y", -47);
      await s.place("x", 291);
      await s.button("Drill for this pin");
      await wait(400);
      P.bar = await s.typed("bar 120 long 12.6 holes 26 wide 6 thick");
      await s.join(P.bar, hole(6.35), P.cross, pin(6.3));
      await s.place("x", 318);
      await s.join(P.bar, { name: await s.farHole(P.bar, P.cross) }, P.arm, pin(6.3)); // prettier-ignore
      await s.near(P.ram, 300);
      await s.set("Bearing housing", "Slides");
      await s.tab("Joints");
      await h.click("Bearing housing – Pin or shaft", { within: "#panel", exact: false }); // prettier-ignore
      await s.set("Spring", 400);
      await s.set("Friction", 1);
      await s.tab("Part");
    },
    /** a motor with a fan on it that is drawn here: a hub, one blade, and that blade six times */
    async fan() {
      await h.key("Escape");
      await s.all();
      P.motor = await s.typed("electric motor 44 across");
      await s.join(P.motor, {}, P.base, { ...flat(up), near: [-240, 170, 24] });
      await s.near(P.motor, 500);
      P.spindle = await s.typed("pin 6 across 34 long");
      await s.join(P.spindle, pin(3), P.motor, hole(3.05));
      await s.place("z", 68);
      await h.key("Escape");
      await sheet();
      await wait(900);
      await s.drawn("Circle", 0, 0, 14, 0);
      await done("Push out");
      P.fan = (await s.ids()).at(-1);
      await s.set("Radius", 14);
      await s.set("Height", 12);
      await name("Fan");
      await s.stuff("nylon");
      await h.click('css=#panel [aria-label="Red"]');
      await s.near(P.fan, 300);
      await s.face(P.fan, flat(up));
      await draw();
      await s.drawn("Rectangle", 10, -10, 60, 10);
      await done("Push out");
      await s.set("Right", 62);
      await s.set("Round corners", 5);
      await s.set("Height", -4);
      await s.button("Repeat in a ring");
      await wait(300);
      await s.face(P.fan, flat(up));
      await draw();
      await s.drawn("Circle", 0, 0, 4, 0);
      await done("Cut in");
      await s.set("Radius", 3.02);
      // beside the motor first, so that the hole and the pin are both in sight
      await s.place("x", -160);
      await s.place("y", 170);
      await s.all();
      await s.zoom(300);
      await s.join(P.fan, hole(3.02), P.spindle, pin(3));
      await s.place("z", 88);
      await s.set("Pin or shaft", "Fixed");
      await s.near(P.motor, 200);
      await s.tab("Joints");
      await h.click("Electric motor – Pin or shaft", { within: "#panel", exact: false }); // prettier-ignore
      await s.set("Motor torque", 0.2);
      await s.set("Top speed", 900);
      await s.set("Air holds back", 0.00001);
      await s.tab("Part");
    },
    /** a post of oak drawn corner by corner, and a gold ball on a rod that swings every way */
    async swing() {
      await h.key("Escape");
      await s.all();
      await sheet();
      await wait(900);
      await s.lines([[-40, 0], [40, 0], [40, 10], [10, 10], [10, 160], [90, 160], [90, 170], [-10, 170], [-10, 10], [-40, 10]]); // prettier-ignore
      await done("Push out");
      P.post = (await s.ids()).at(-1);
      await s.set("Height", 30);
      await name("Post");
      await s.stuff("oak");
      await s.button("Turn x");
      await s.join(P.post, {}, P.base, { ...flat(up), near: [-270, -200, 24] }); // prettier-ignore
      await s.near(P.post, 100);
      await s.orbit(-2.1, 0.35);
      // the arm of the post ends 184 mm up; the rod hangs from there
      P.rod2 = await s.typed("pin 4 across 100 long");
      const b = await page.evaluate(
          (id) => Machine.box(Page.doc.parts.find((p) => p.id === id)),
          P.post
        ),
        [x, y, z] = [b[3] - 20, (b[1] + b[4]) / 2, b[5] - 110].map(Math.round);
      await s.place("x", x);
      await s.place("y", y);
      await s.place("z", z);
      P.ball = await s.typed("gold ball 34 across");
      await s.place("x", x);
      await s.place("y", y);
      await s.place("z", z + 6);
      await s.face(P.rod2, pin(2));
      await wait(300);
      await s.button("Drill for this pin");
      await wait(300);
      await s.face(P.post, {});
      await s.face(P.rod2, pin(2), { keys: ["Shift"] });
      await s.button("Ball");
    },
    /** a plate held down by four bolts: one is put in, the others are copies of it */
    async bolts() {
      await h.key("Escape");
      await s.all();
      P.oak = await s.typed("oak block 100 long 60 wide 24 thick");
      await s.join(P.oak, {}, P.base, { ...flat(up), near: [-220, 40, 24] });
      await s.near(P.oak, 200);
      P.plate = await s.typed("plate with four holes 100 long 60 wide 6 holes");
      await s.stuff("brass");
      await s.join(P.plate, {}, P.oak, flat(up));
      for (let i = 0; i < 4; i++) {
        const b = await (i
          ? s.made(() => h.key("Control+d"))
          : s.typed("hexagon bolt 6 across 32 long"));
        P[`bolt${i}`] = b;
        if (!i) {
          await s.button("Turn x");
          await s.button("Turn x");
        }
        await s.join(b, pin(3), P.plate, { name: `holes/side${i ? `${i}.` : ""}` }); // prettier-ignore
        await s.place("z", 54);
        await s.button("Drill for this pin");
      }
    },
    /** a profile of straight lines turned round into a vase of glass, on top of the plate */
    async vase() {
      await s.near(P.plate, 100);
      await sheet();
      await wait(900);
      await s.lines([[0, 0], [16, 0], [22, 20], [10, 45], [16, 60], [13, 60], [7, 45], [18, 20], [13, 4], [0, 4]]); // prettier-ignore
      await done("Turn round");
      P.vase = (await s.ids()).at(-1);
      await name("Vase");
      await s.stuff("glass");
    },
    /** a gear, a long hole, a row and a mirror: a part drawn whole, kept on the shelf and used again */
    async plaque() {
      await h.key("Escape");
      await s.all();
      await sheet();
      await wait(900);
      await s.drawn("Gear", 0, 0, 30, 0);
      await done("Push out");
      P.rack = (await s.ids()).at(-1);
      await s.set("Teeth", 36);
      await s.set("Height", 10);
      await name("My gear");
      await s.stuff("bronze");
      await s.near(P.rack, 200);
      await s.face(P.rack, flat(up));
      await draw();
      await s.drawn("Long hole", 0, 14, 0, 24);
      await done("Cut in");
      await s.button("Repeat in a ring");
      await s.set("How many", 5);
      await s.button("To my shelf");
      await s.place("x", -110);
      await s.place("y", -200);
      P.rack2 = await s.shelf("My gear");
      await s.face(P.rack2, { kind: "gear" });
      await s.face(P.rack, { kind: "gear" }, { keys: ["Shift"] });
      await h.key("j");
      await wait(300);
      // both turn on the slab, and one of them has a motor
      await s.set("Plate", "Turns");
      await s.pick(P.rack);
      await s.set("Plate", "Turns");
      await s.tab("Joints");
      await h.click("Plate – My gear", { within: "#panel", exact: false });
      await s.set("Motor torque", 0.1);
      await s.set("Top speed", 60);
      await s.tab("Part");
    },
    /** one shape cut out of another, a row of fins and its mirror, two parts made one, a file from elsewhere */
    async shapes() {
      await h.key("Escape");
      await s.all();
      P.brick = await s.typed("brick block 70 long 60 wide 40 thick");
      await s.place("x", 120);
      await s.place("y", -210);
      await s.near(P.brick, 300);
      P.bowl = await s.typed("silver ball 44 across");
      await s.place("x", 120);
      await s.place("y", -210);
      await s.place("z", 66);
      await s.pick(P.bowl);
      await s.face(P.brick, {}, { keys: ["Shift"] });
      await s.button("Cut ball out of block");
      await wait(500);
      await s.pick(P.bowl);
      await h.key("Delete");
      await wait(500);
      await h.key("Control+z");
      await wait(500);
      await h.key("Control+y");
      await wait(400);
      await h.key("Escape");
      await s.all();
      P.sink = await s.typed("copper plate 70 long 50 wide 6 thick");
      await s.place("x", 215);
      await s.place("y", -230);
      await s.near(P.sink, 200);
      await s.face(P.sink, flat(up));
      await draw();
      await s.drawn("Rectangle", 4, -20, 7, 20);
      await done("Push out");
      await s.set("Height", 24);
      await s.button("In a line");
      await s.set("Each further x", 9);
      await s.set("How many", 4);
      await s.button("Mirror");
      await wait(400);
      await h.key("Escape");
      await s.all();
      P.foot = await s.typed("titanium plate 60 long 60 wide 8 thick");
      await s.place("x", -300);
      await s.place("y", -40);
      P.neck = await s.typed("titanium pipe 26 across 4 wall 40 long");
      await s.join(P.neck, {}, P.foot, { ...flat(up), near: [-300, -40, 32] }); // prettier-ignore
      await s.near(P.foot, 200);
      await s.orbit(-2.2, 0.6);
      await s.pick(P.neck);
      await s.face(P.foot, {}, { keys: ["Shift"] });
      await s.button("Make them one part");
      await wait(400);
      const [chooser] = await Promise.all([
        page.waitForFileChooser(),
        h.click("Open a file", { within: "header" }),
      ]);
      P.knob = await s.made(async () => {
        await chooser.accept([require("path").join(__dirname, "knob.stl")]);
        await wait(700);
      });
      await s.stuff("rusty iron");
      await s.join(P.knob, {}, P.foot, flat(up));
    },
    /** one angle says where all of it is: its equation, its graph, and the whole machine as text */
    async sums() {
      await h.key("Escape");
      await s.all();
      await s.tab("Equations");
      await wait(2500);
      for (let i = 0; i < 3; i++) {
        await h.wheel(300, 1440, 600);
        await wait(700);
      }
      await h.click("Copy for Desmos", { within: "#panel", soft: true });
      await wait(900);
      await s.tab("Recipe");
      await wait(1200);
      await h.wheel(400, 1440, 400);
      await wait(700);
      await s.tab("Part");
    },
    /** cut open, seen alone, light and dark, drawn plainly and as it looks */
    async looks() {
      await h.key("Escape");
      await s.button("Crankcase");
      await s.all();
      await s.zoom(400);
      await h.click("Show", { within: "header", exact: false });
      await wait(300);
      await h.click("css=#cutway");
      await wait(300);
      await h.type("across x");
      await h.key("Enter");
      await wait(700);
      const r = await page.$eval("#cutat", (e) => {
        const b = e.getBoundingClientRect();
        return [b.x, b.y + b.height / 2, b.width];
      });
      await h.drag(r[0] + r[2] * 0.5, r[1], r[0] + r[2] * 0.3, r[1], { size: 6, hold: 200 }); // prettier-ignore
      await wait(500);
      await h.drag(r[0] + r[2] * 0.3, r[1], r[0] + r[2] * 0.5, r[1], { size: 6, hold: 200 }); // prettier-ignore
      await wait(700);
      await h.click("Show", { within: "header", exact: false });
    },
    /** running: cut open first, then whole; the throttle, slow and fast, and a hand that pulls */
    async run1() {
      await h.click("Run", { within: "header" });
      await wait(5000);
      await show(async () => {
        await h.click("css=#cutway");
        await wait(300);
        await h.type("no");
        await h.key("Enter");
      });
      await show(() =>
        h.click("Only the chosen", { within: "#look", exact: false })
      );
      await wait(3000);
      await show(() =>
        h.click("Only the chosen", { within: "#look", exact: false })
      );
      await h.key("Escape");
      await s.all();
      await wait(3000);
      const slide = async (id, to) => {
        const r = await page.$eval(id, (e) => {
          const b = e.getBoundingClientRect();
          return [b.x, b.y + b.height / 2, b.width, (e.value - e.min) / (e.max - e.min)]; // prettier-ignore
        });
        await h.drag(r[0] + 8 + (r[2] - 16) * r[3], r[1], r[0] + 8 + (r[2] - 16) * to, r[1], { size: 6, hold: 150 }); // prettier-ignore
      };
      await slide("#gas", 0.35);
      await wait(4000);
      await slide("#gas", 1);
      await wait(3000);
      await slide("#speed", 0.45);
      await wait(5000);
      await slide("#speed", 0.75);
      await s.orbit(-2.2, 0.4);
      await wait(1500);
      const at = await s.spot(P.ball, {});
      if (at) await h.drag(at[0], at[1], at[0] - 120, at[1] - 40, { size: 8, hold: 700 }); // prettier-ignore
      await wait(4000);
      await s.orbit(0.8, 0.42);
      await wait(2500);
    },
    /** a place to stand in, behind it all, while it runs */
    async place() {
      await s.all();
      await s.orbit(0.8, 0.1); // low, so that one sees far
      for (const place of ["Mountains", "Workshop"]) {
        await h.click("World", { within: "header", exact: false });
        await wait(400);
        await h.click("css=#scene");
        await wait(200);
        await h.type(place);
        await h.key("Enter");
        await wait(500);
        await h.click("World", { within: "header", exact: false });
        await wait(3500);
      }
      await s.orbit(0.8, 0.42);
    },
    /** the same in the other light, and without the grain; then back to where it began */
    async end() {
      await h.click("css=#theme");
      await wait(2500);
      await h.click("css=#theme");
      await wait(1200);
      await show(() => h.click("Realistic", { within: "#look", exact: false }));
      await wait(2000);
      await show(() => h.click("Realistic", { within: "#look", exact: false }));
      await wait(1500);
      await h.click("Pause", { within: "header" });
      await wait(700);
      await h.click("Back to start", { within: "header" });
      await wait(1200);
      await h.click("Save", { within: "header" });
      await wait(1500);
      await h.key("Escape");
    },
  };
};
module.exports.page = "workshop-3d";
module.exports.solid = true; // drawn by the graphics card
module.exports.order =
  "start crankcase crank piston fire belt gears ram sums fan swing bolts vase plaque shapes looks run1 place end".split(
    " "
  );
