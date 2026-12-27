/*
 * The 3D workshop by hand: finds on the screen what a hand would look for, and does the rest with the
 * mouse and the keys alone. Parts are known by their number, faces by what they are.
 */
const wait = (ms) => new Promise((r) => setTimeout(r, ms));
class Shop {
  constructor(h) {
    this.h = h;
    this.page = h.page;
    this.said = [];
  }
  ids() {
    return this.page.evaluate(() => Page.doc.parts.map((p) => p.id));
  }
  async made(f) {
    const was = new Set(await this.ids());
    await f();
    await wait(200);
    return (await this.ids()).find((i) => !was.has(i));
  }
  /** a part by its words: "gear 40 teeth 10 thick" */
  typed(text) {
    return this.made(async () => {
      await this.h.click("#type");
      await this.h.type(text);
      await this.h.key("Enter");
      await this.page.evaluate(() => document.activeElement?.blur());
    });
  }
  /** as one does it: its tab, its group if that is folded, the part, and the place it goes to */
  async shelf(name) {
    const at = await this.page.evaluate((name) => {
      const t = [...document.querySelectorAll("#shelf .part")].find((x) => x.dataset.name === name); // prettier-ignore
      t.id = "wanted";
      const g = t.closest(".rg"),
        i = [...document.querySelectorAll("#shelf .rpage")].indexOf(t.closest(".rpage")); // prettier-ignore
      return { tab: document.querySelectorAll("#rtabs button")[i].textContent, open: !t.closest(".rpage").hidden, folded: g.classList.contains("folded") }; // prettier-ignore
    }, name);
    if (!at.open) await this.h.click(at.tab, { within: "#rtabs", exact: true });
    await wait(250);
    if (
      await this.page.$eval("#wanted", (t) =>
        t.closest(".rg").classList.contains("folded")
      )
    ) {
      // prettier-ignore
      const f = await this.page.$eval("#wanted", (t) => {
        const f = t.closest(".rg").querySelector(".fold");
        f.id = "itsfold";
        return 1;
      });
      if (f) await this.h.click("#itsfold");
      await this.page.$eval("#itsfold", (f) => f.removeAttribute("id"));
    }
    await this.h.click("#wanted");
    const id = await this.made(async () => {
      const spot = await this.page.evaluate(() => {
        const r = document.getElementById("view").getBoundingClientRect();
        const a = Page.to2d(Page.cam.to) ?? [r.width / 2, r.height * 0.6];
        return [r.x + Math.min(r.width - 80, Math.max(80, a[0])), r.y + Math.min(r.height - 90, Math.max(90, a[1]))]; // prettier-ignore
      });
      await this.h.tap(...spot);
    });
    await this.page.$eval("#wanted", (t) => t.removeAttribute("id"));
    return id;
  }
  /** a place on the screen where one sees this face of this part: [x, y], or null */
  spot(id, want) {
    return this.page.evaluate(
      (id, want) => {
        const p = Page.doc.parts.find((q) => q.id === id),
          S = Machine.solid(p),
          F = Machine.faces(p),
          r = document.getElementById("view").getBoundingClientRect(),
          good = F.map((f, i) => [f, i]).filter(
            ([f]) =>
              (!want.kind || f.kind === want.kind) &&
              (want.r === undefined || Math.abs(f.r - want.r) < 0.3) &&
              (want.out === undefined || !!f.out === want.out) &&
              (!want.n ||
                f.n.reduce((s, x, k) => s + x * want.n[k], 0) > 0.98) &&
              (!want.name || f.name === want.name)
          );
        // nothing of the page lies over it
        const clear = (a) =>
          document.elementFromPoint(a[0] + r.x, a[1] + r.y)?.id === "view";
        let best = null;
        for (const [f, i] of good) {
          const mid = [0, 0, 0],
            all = [];
          for (const q of S.skin)
            if (q.f === i) {
              const c = [0, 1, 2].map(
                (k) => q.p.reduce((s, v) => s + v[k], 0) / q.p.length
              );
              for (const e of [c, ...q.p.map((v) => v.map((x, k) => 0.5 * x + 0.5 * c[k]))]) all.push(Mat.at(p.m, e)); // prettier-ignore
            }
          if (!all.length) continue;
          for (const c of all) c.forEach((x, k) => (mid[k] += x / all.length));
          if (want.near) {
            // the very place, if it is in sight
            mid.splice(0, 3, ...want.near);
            const a = Page.to2d(mid),
              h = a && clear(a) && Page.pick(...a);
            if (h?.p?.id === id && h.f?.name === f.name) return [a[0] + r.x, a[1] + r.y]; // prettier-ignore
          }
          const m2 = Page.to2d(mid);
          for (const c of all) {
            const a = Page.to2d(c);
            if (!a || a[0] < 8 || a[1] < 8 || a[0] > r.width - 8 || a[1] > r.height - 60 || !clear(a)) continue; // prettier-ignore
            let sure = 0;
            for (const [dx, dy] of [
              [0, 0],
              [4, 0],
              [-4, 0],
              [0, 4],
              [0, -4],
            ]) {
              // prettier-ignore
              const h = Page.pick(a[0] + dx, a[1] + dy);
              if (h?.p?.id === id && h.f?.name === f.name) sure++;
              else if (!dx && !dy) break;
            }
            if (!sure) continue;
            const s =
              sure * 60 - (m2 ? Math.hypot(a[0] - m2[0], a[1] - m2[1]) : 0);
            if (!best || s > best.s) best = { s, at: [a[0] + r.x, a[1] + r.y] };
          }
        }
        return best?.at ?? null;
      },
      id,
      want
    );
  }
  /** the name of the hole of one part that is farthest from another */
  farHole(id, from) {
    return this.page.evaluate(
      (id, from) => {
        const p = (i) => Page.doc.parts.find((q) => q.id === i),
          b = Machine.box(p(from)),
          c = [0, 1, 2].map((k) => (b[k] + b[k + 3]) / 2),
          l = Machine.faces(p(id)).filter((f) => f.kind === "round" && !f.out);
        const off = (f) => Math.hypot(...f.o.map((x, k) => x - c[k]));
        return l.sort((f, g) => off(g) - off(f))[0].name;
      },
      id,
      from
    );
  }
  cam() {
    return this.page.evaluate(() => ({ ...Page.cam, to: [...Page.cam.to] }));
  }
  /** goes round it with the right button until it is seen from a and e, in radians */
  async orbit(a, e) {
    for (let i = 0; i < 4; i++) {
      const c = await this.cam();
      let da = (a - c.a) % (2 * Math.PI);
      if (da > Math.PI) da -= 2 * Math.PI;
      if (da < -Math.PI) da += 2 * Math.PI;
      const dx = Math.max(-420, Math.min(420, -da / 0.008)),
        dy = Math.max(-300, Math.min(300, (e - c.e) / 0.008));
      if (Math.hypot(dx, dy) < 12) return;
      const x = 740 - dx / 2,
        y = 460 - dy / 2;
      await this.h.go(x, y);
      await this.page.mouse.down({ button: "right" });
      await this.h.go(x + dx, y + dy, 60);
      await this.page.mouse.up({ button: "right" });
    }
  }
  /** all of it, or what is chosen, into sight */
  async all() {
    // from right above or below little is seen: back to where one looks at it from the side
    const c = await this.cam();
    if (c.e > 0.9 || c.e < 0.15) await this.orbit(c.a, 0.5);
    await this.h.key("f");
    await wait(700);
  }
  /** closer to one thing: it is chosen, brought into sight, and a little of what is round it */
  async near(id, dy = 500) {
    await this.pick(id);
    await this.all();
    if (dy) await this.zoom(dy);
    await wait(300);
  }
  async zoom(dy, x = 740, y = 460) {
    await this.h.wheel(dy, x, y);
  }
  /** a face clicked; when it is not seen from here, one goes round until it is */
  async face(id, want, { keys = [] } = {}) {
    let at = await this.spot(id, want);
    // a little further off, then round it
    for (let i = 0; i < 2 && !at; i++) {
      await this.zoom(260);
      await wait(200);
      at = await this.spot(id, want);
    }
    for (const [a, e] of [
      [0.8, 0.45],
      [0.8, 1.1],
      [2.4, 0.45],
      [-0.8, 0.45],
      [-2.4, 0.45],
      [2.4, 1.1],
      [0.8, -0.4],
      [-2.4, -0.4],
    ]) {
      // prettier-ignore
      if (at) break;
      await this.orbit(a, e);
      at = await this.spot(id, want);
    }
    if (!at)
      throw new Error(`no such face in sight: ${id} ${JSON.stringify(want)}`);
    await this.h.tap(at[0], at[1], { size: want.near ? 1 : 5, keys });
    await wait(80);
    const chosen = () => this.page.evaluate(() => Page.sel.at(-1));
    // the hand slipped, or something stood in front: once more, on the very spot
    if ((await chosen()) !== id) {
      at = (await this.spot(id, want)) ?? at;
      await this.h.tap(at[0], at[1], { size: 1, keys });
      await wait(80);
      if ((await chosen()) !== id)
        throw new Error(`${id} would not be chosen: ${await chosen()}`);
    }
  }
  /** the first one's face brought to the other's */
  async join(a, wa, b, wb) {
    await this.face(a, wa);
    await this.face(b, wb, { keys: ["Shift"] });
    await this.h.key("j");
    await wait(350);
    this.said.push(
      await this.page.evaluate(
        () => document.getElementById("toast").textContent
      )
    );
  }
  /** a number in the panel, by the words before it */
  async set(label, v, nth = 0) {
    const ok = await this.page.evaluate(
      (label, nth) => {
        document
          .querySelectorAll("[data-hand]")
          .forEach((e) => delete e.dataset.hand);
        const l = [...document.querySelectorAll("#panel .row")].filter(
          (r) =>
            r.offsetParent &&
            (r.closest("details")?.open ?? true) &&
            r.querySelector("span")?.textContent.trim() === label &&
            r.querySelector("input,select")
        );
        const i = l.at(nth)?.querySelector("input,select");
        if (i) i.dataset.hand = "1";
        return i?.tagName;
      },
      label,
      nth
    );
    if (!ok) throw new Error(`no value called ${label}`);
    await this.h.click('css=[data-hand="1"]');
    if (ok === "INPUT") await this.h.key("Control+a");
    else await wait(250);
    await this.h.type(String(v));
    await this.h.key("Enter");
    await wait(150);
    await this.page.evaluate(() => document.activeElement?.blur());
  }
  /** a place along x, y or z, typed */
  async place(axis, v) {
    await this.h.fill(`css=#panel .three input[aria-label="${axis}"]`, v);
    await wait(150);
    await this.page.evaluate(() => document.activeElement?.blur());
  }
  pick(id) {
    return this.face(id, {});
  }
  async stuff(name) {
    await this.h.click("css=#panel .row select");
    await wait(200);
    await this.h.type(name);
    await this.h.key("Enter");
    await wait(150);
  }
  button(words, o) {
    return this.h.click(words, { within: "#panel", exact: true, ...o });
  }
  tab(name) {
    return this.h.click(name, { within: "#tabs", exact: true });
  }
  /** a tool of the drawing, then a drag from one place to another, in its own millimetres */
  async drawn(tool, ax, ay, bx, by) {
    await this.h.click(tool, { within: "#tools", exact: true });
    await this.h.drag(
      ...(await this.paper(ax, ay)),
      ...(await this.paper(bx, by)),
      {}
    );
    await wait(120);
  }
  /** a place of the drawing, in its own millimetres, on the screen */
  paper(x, y) {
    return this.page.evaluate(
      (x, y) => {
        const F = Page.sketch.F,
          r = document.getElementById("view").getBoundingClientRect(),
          p = Page.to2d([0, 1, 2].map((k) => F.o[k] + x * F.x[k] + y * F.y[k]));
        return [p[0] + r.x, p[1] + r.y];
      },
      x,
      y
    );
  }
  /** an outline of straight lines: its corners one after another, and the first again */
  async lines(l) {
    await this.h.click("Lines", { within: "#tools", exact: true });
    for (const p of [...l, l[0]]) {
      await this.h.tap(...(await this.paper(...p)), { size: 1 });
      await wait(60);
    }
  }
}
module.exports = { Shop };
