/*
 * What a person does at the human level, on top of the hands: put a part where the pointer is, join two
 * pins, open a menu, zoom. The page is asked only where things are, as eyes would see them.
 */
const { wait } = require("./hands.cjs");
class Bench {
  constructor(h) {
    this.h = h;
    this.page = h.page;
    this.said = [];
  }
  /** a place of the sheet, in metres, on the glass */
  async at(x, y) {
    return this.page.evaluate(
      (x, y) => {
        const r = calcHost.getBoundingClientRect(),
          p = calc.mathToPixels({ x, y });
        return [p.x + r.left, p.y + r.top];
      },
      x,
      y
    );
  }
  /** adds by name where the pointer is; gives back what to call it by */
  async add(name, x, y, want) {
    const [X, Y] = await this.at(x, y),
      before = await this.ids();
    await this.h.go(X, Y, 30);
    await this.h.key("/");
    await this.h.type(name);
    const top = await this.page.evaluate(
      () => document.querySelector(".ezbox button.on span")?.innerText
    );
    if (!top || (want && top !== want))
      this.said.push(`${name} -> ${top ?? "nothing"}`);
    await this.h.key("Enter");
    const now = await this.ids();
    return now.filter((i) => !before.includes(i));
  }
  ids() {
    return this.page.evaluate(() => [
      ...parts.map((p) => p.id),
      ...sheet().comps.map((c) => c.id),
    ]);
  }
  pin(id, k) {
    return this.page.evaluate(
      (id, k) => {
        const c = sheet().comps.find((c) => c.id === id),
          [x, y] = pinAt(c, k),
          r = calcHost.getBoundingClientRect(),
          p = calc.mathToPixels({ x, y });
        return [p.x + r.left, p.y + r.top];
      },
      id,
      k
    );
  }
  async wire(a, i, b, j) {
    const p = await this.pin(a, i),
      q = await this.pin(b, j);
    await this.h.drag(...p, ...q, { size: 14, hold: 40 });
  }
  where(id) {
    return this.page.evaluate((id) => {
      const c = sheet().comps.find((c) => c.id === id),
        q = c ? [c.x, c.y] : posOf(id),
        r = calcHost.getBoundingClientRect(),
        p = calc.mathToPixels({ x: q[0], y: q[1] });
      return [p.x + r.left, p.y + r.top];
    }, id);
  }
  /** the joints at the two ends of a bar, a rope or a spring */
  ends(id) {
    return this.page.evaluate((id) => {
      const c = sheet().comps.find((c) => c.id === id);
      return [c.a, c.b];
    }, id);
  }
  async pickAt(x, y) {
    await this.h.tap(...(await this.at(x, y)));
  }
  async pick(id, o) {
    await this.h.tap(...(await this.where(id)), o);
  }
  /** the box beside some words in the panel at the side, brought into sight and clicked */
  async box(label) {
    const ok = await this.page.evaluate((label) => {
      const plain = (t) => t.trim().replace(/\s+/g, " ").toLowerCase(),
        want = label.toLowerCase(),
        all = "#side input, #side select, details.pop[open] input, details.pop[open] select"; // prettier-ignore
      let best = null,
        long = Infinity;
      // the mark of last time, which may be in a menu that is shut by now
      for (const i of document.querySelectorAll("[data-hand]"))
        delete i.dataset.hand;
      for (const i of document.querySelectorAll(all)) {
        if (!i.offsetParent) continue;
        for (
          let r = i.parentElement, n = 0;
          r && n < 4;
          r = r.parentElement, n++
        ) {
          // prettier-ignore
          if (r.querySelectorAll("input,select").length > 1) break;
          const bare = r.cloneNode(true);
          bare.querySelectorAll("select").forEach((s) => s.remove());
          const words = plain((bare.querySelector("td") ?? bare).textContent);
          if (!words.startsWith(want)) continue;
          if (words.length < long) [best, long] = [i, words.length];
          break;
        }
      }
      if (!best) return null;
      best.dataset.hand = "1";
      return best.tagName + ":" + best.type;
    }, label);
    if (!ok) throw new Error(`no value called ${label}`);
    await this.h.click('css=[data-hand="1"]');
    return ok;
  }
  /** a number typed into its box, or a choice made from its list */
  async set(label, v) {
    const kind = await this.box(label);
    if (kind.startsWith("SELECT")) {
      // the panel may have been written anew under the mouse: then the list is opened again
      for (let i = 0; i < 4; i++) {
        await wait(250);
        if (await this.page.$(".pick-list")) break;
        console.log(`the list of ${label} did not open`);
        await this.box(label);
      }
      if (!(await this.page.$(".pick-list")))
        throw new Error(`the list of ${label} stays shut`);
      await this.h.type(v);
    } else {
      await this.h.key("Control+a");
      await this.h.type(v);
    }
    await this.h.key("Enter");
    await wait(120);
  }
  /** pulls a new bar out of the + of the joint that is chosen */
  async pull(x, y) {
    const from = await this.page.evaluate(() => {
      const c = sheet().comps.find((c) => ckt.sel.has(c.id)),
        r = calcHost.getBoundingClientRect(),
        p = calc.mathToPixels({ x: c.x, y: c.y });
      return [p.x + r.left + 22, p.y + r.top - 22];
    });
    await this.h.drag(...from, ...(await this.at(x, y)), { size: 14 });
  }
  view() {
    return this.page.evaluate(() => {
      const m = calc.graphpaperBounds.mathCoordinates;
      return [m.left, m.right, m.bottom, m.top];
    });
  }
  /** the paper taken hold of where nothing stands, and moved by so many points of the glass */
  async pan(dx, dy) {
    const from = await this.page.evaluate(
      (dx, dy) => {
        const r = calcHost.getBoundingClientRect();
        let best = null,
          far = -1;
        for (let x = r.left + 80; x < r.right - 80; x += 60)
          for (let y = r.top + 60; y < r.bottom - 60; y += 45) {
            const X = x + dx,
              Y = y + dy;
            if (X < r.left + 10 || X > r.right - 10 || Y < r.top + 10 || Y > r.bottom - 10) continue; // prettier-ignore
            if (document.elementFromPoint(x, y)?.closest("button,details,#live,.pop")) continue; // prettier-ignore
            const m = calc.pixelsToMath({ x: x - r.left, y: y - r.top });
            let d = 1e9;
            for (const c of sheet().comps) d = Math.min(d, Math.hypot(c.x - m.x, c.y - m.y)); // prettier-ignore
            for (const p of parts) { const q = posOf(p.id); if (q && p.type !== "ground") d = Math.min(d, Math.hypot(q[0] - m.x, q[1] - m.y)); else if (p.type === "ground") d = Math.min(d, Math.abs(m.y - p.props.y)); } // prettier-ignore
            d = Math.min(d, 3);
            if (d > far) [far, best] = [d, [x, y]];
          }
        return best;
      },
      dx,
      dy
    );
    if (!from) throw new Error("no empty paper to take hold of");
    await this.h.drag(from[0], from[1], from[0] + dx, from[1] + dy, { size: 80 }); // prettier-ignore
  }
  async menu(name, what) {
    await this.h.click(name);
    if (what) await this.h.click(what);
  }
}
module.exports = { Bench };
