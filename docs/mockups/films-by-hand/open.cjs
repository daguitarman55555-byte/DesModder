/*
 * Substances out in the open, made with the hands: every state of matter on plates, a heat pump and an
 * air pump built piece by piece, liquid nitrogen that locks a magnet, and a background for each.
 */
module.exports = ({ h, b, wait }) => {
  const S = {};
  /** from the shelf: its tab, the tile, the place; then its values */
  const pick = async (as, tab, name, x, y, set = {}) => {
    S[as] = (await b.take(tab, name, x, y)).at(-1);
    if (!S[as]) throw new Error(`${name} was not set down`);
    for (const [k, v] of Object.entries(set)) await b.set(k, v);
  };
  /** by its name, typed into the search */
  const add = async (as, name, x, y, set = {}) => {
    S[as] = (await b.add(name, x, y)).at(-1);
    for (const [k, v] of Object.entries(set)) await b.set(k, v);
  };
  const matter = (as, name, x, y, set) => pick(as, "Matter", name, x, y, set),
    wire = (p, i, q, j) => b.wire(S[p], i, S[q], j),
    wall = async (as, x, y, long, up) => {
      await pick(as, "Structures", "Wall", x, y, { "made of": "glass", length: long }); // prettier-ignore
      if (!up) await b.set("tilt", 0);
    };
  /** the background, from the list under World */
  const scene = async (name) => {
    await h.click("World");
    await wait(350);
    await b.set("background", name);
    await wait(500);
    await h.click("World");
    await wait(300);
  };
  const empty = async () => {
    await h.key("Escape");
    await h.click("File");
    await h.click("New: an empty sheet");
    await wait(400);
  };
  /** the wheel, until the sheet shows so many metres across; then the paper to where one builds */
  const look = async (x, y, w) => {
    for (let i = 0; i < 3; i++) {
      const v = await b.view(),
        n = Math.round(Math.log(w / (v[1] - v[0])) / 0.2375);
      if (!n) break;
      await h.wheel(100 * n, ...(await b.at((v[0] + v[1]) / 2, (v[2] + v[3]) / 2))); // prettier-ignore
    }
    const u = await b.view(),
      s = (u[1] - u[0]) / 1216;
    await b.pan(((u[0] + u[1]) / 2 - x) / s, (y - (u[2] + u[3]) / 2) / s);
  };
  return {
    S,
    async start() {
      await h.click("css=.dcg-api-trial-notice-close", { soft: true });
    },
    /** ice, dry ice, gallium and iodine on plates; a torch over them */
    async states() {
      await empty();
      await look(0, 2, 12);
      await scene("Laboratory");
      await add("floor", "ground", 0, 0);
      await h.key(" "); // time stands still while it is laid out
      /** glass at both ends, so that what melts stays on its plate */
      const plate = async (as, x, of, T, hot, w = 1.2) => {
        await matter(as + "0", "Hot or cold plate", x, 0.55, { "kept at": hot, "most heat": 60 }); // prettier-ignore
        await wall(as + "l", x - 0.85, 0.85, 0.7, true);
        await wall(as + "r", x + 0.85, 0.85, 0.7, true);
        await matter(as, "Any substance", x, 0.9, { "made of": of, "temperature at the start": T, width: w, height: 0.6 }); // prettier-ignore
      };
      await plate("ice", -3.6, "water", -15, 190);
      await plate("dry", 0, "carbon dioxide", -90, -60);
      await plate("metal", 3.6, "gallium", 20, 120);
      await matter("torch", "Plasma torch", 0, 3.2);
      await h.key("Escape");
      await h.key(" ");
      await wait(4500);
      await b.pick(S.ice); // its map of states, with its own dots in it
      await wait(2500);
      await b.pick(S.ice0);
      await b.set("kept at", -80); // and it freezes again
      await wait(11000);
    },
    /** compressor, coil, narrow valve, coil: joined in a ring with hoses */
    async heat() {
      await empty();
      await look(0, 2, 11);
      await scene("Ice and");
      await add("floor", "ground", 0, 0);
      const tub = async (as, x) => {
        await wall(as + "a", x, 0.6, 2);
        await wall(as + "b", x - 0.95, 1.05, 0.9, true);
        await wall(as + "c", x + 0.95, 1.05, 0.9, true);
      };
      await tub("l", -2.6);
      await tub("r", 2.6);
      await h.key(" ");
      await matter("cold", "Heat coil", -2.6, 1.05);
      await matter("hot", "Heat coil", 2.6, 1.05);
      await matter("wet", "Any substance", -2.6, 1.5, { "made of": "water", "temperature at the start": 12, width: 1.7, height: 0.55 }); // prettier-ignore
      await matter("spirit", "Any substance", 2.6, 1.5, { "made of": "ethanol", "temperature at the start": 20, width: 1.7, height: 0.5 }); // prettier-ignore
      await matter("comp", "Compressor", 0, 3, { "power of its motor": 12, coolant: "ammonia" }); // prettier-ignore
      await matter("valve", "Narrow valve", 0, 2);
      await wire("comp", 1, "hot", 1);
      await wire("hot", 0, "valve", 1);
      await wire("valve", 0, "cold", 1);
      await wire("cold", 0, "comp", 0);
      await h.key("Escape");
      await h.key(" ");
      await wait(5000);
      await b.pick(S.comp);
      await wait(13000);
      await b.pick(S.cold);
      await wait(4000);
    },
    /** a box of four walls, a hose end in it, a pump: and its water boils cold */
    async air() {
      await empty();
      await look(0.2, 2, 11);
      await scene("Workshop");
      await add("floor", "ground", 0, 0);
      await wall("low", -1.6, 0.55, 3.5);
      await wall("left", -3.3, 1.75, 2.5, true);
      await wall("right", 0.1, 1.75, 2.5, true);
      await wall("lid", -1.6, 3, 3.5);
      await matter("wet", "Any substance", -1.6, 1.1, { "made of": "water", "temperature at the start": 25, width: 2.6, height: 0.4 }); // prettier-ignore
      await matter("in", "Hose end", -0.7, 2.4);
      await matter("pump", "Air pump", 1.9, 3.6);
      await matter("out", "Hose end", 3.6, 2.6);
      await wire("in", 0, "pump", 0);
      await wire("pump", 1, "out", 0);
      await h.key("Escape");
      await b.pickAt(-2.6, 2.4);
      await wait(14000);
      // a wall is taken away, and the air comes back
      await b.pick(S.lid);
      await h.key("Delete");
      await wait(4500);
    },
    /** nitrogen poured on a ceramic plate */
    async lock() {
      await h.key("Escape");
      await h.click("Examples", { within: "#rtabs" });
      await wait(500);
      await h.click("css=#find, #ribbon input[type=search]");
      await h.type("nitrogen");
      await wait(600);
      await h.click("Liquid nitrogen locks a magnet", { exact: false });
      await wait(12000);
    },
    /** the same sheet in other places */
    async scenes() {
      for (const s of ["Mountains", "Night sky", "Mars", "Goes with"])
        await scene(s).then(() => wait(1500));
      const light = () => h.page.evaluate(() => !document.documentElement.classList.contains("dark")); // prettier-ignore
      for (let i = 0; i < 2; i++) {
        await h.click((await light()) ? "Dark" : "Light", { within: "#levelbar", exact: false }); // prettier-ignore
        await wait(2500);
      }
      await wait(1500);
    },
  };
};
module.exports.page = "mechanics-builder";
module.exports.order = "start states heat air lock scenes".split(" ");
