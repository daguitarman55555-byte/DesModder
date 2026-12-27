/*
 * Putting several things in order: in line, evenly spaced, turned or mirrored as one, and locked in
 * their place. What is joined stiffly (a linkage, a robot) counts as one thing, so that lining it up
 * with something else does not fold it; alone it is taken apart into its joints. Wires and springs
 * follow what they are fastened to.
 */
const Arrange = (() => {
  const el = (tag, cls, text) => {
    const e = document.createElement(tag);
    if (cls) e.className = cls;
    if (text !== undefined) e.textContent = text;
    return e;
  };
  const held = (id) => String(id ?? "").split(":")[0];
  const hull = (boxes) => [
    Math.min(...boxes.map((b) => b[0])),
    Math.max(...boxes.map((b) => b[1])),
    Math.min(...boxes.map((b) => b[2])),
    Math.max(...boxes.map((b) => b[3])),
  ];
  /** left, right, bottom, top of a circuit part, as it is turned */
  function boxOf(c) {
    let [w, h] = c.type === "joint" ? [0, 0] : sizeOf(c).map((x) => x * ckt.u);
    if ((c.r ?? 0) % 2) [w, h] = [h, w];
    return [c.x - w, c.x + w, c.y - h, c.y + h];
  }
  /** the same for a machine that stands by itself, without what hangs on it */
  function boxOfMachine(p) {
    const o = p.props;
    if ("x0" in o)
      return [
        Math.min(o.x0, o.x1),
        Math.max(o.x0, o.x1),
        Math.min(o.y0, o.y1),
        Math.max(o.y0, o.y1),
      ];
    const [x, y] = o.Rb > 0 ? [o.cx, o.cy] : (posOf(p.id) ?? [o.x, o.y]),
      w = o.Rb > 0 ? o.Rb : p.type === "cart" ? o.w / 2 : (o.R ?? 0),
      h = o.Rb > 0 ? o.Rb : p.type === "cart" ? o.h / 2 : (o.R ?? 0);
    return [x - w, x + w, y - h, y + h];
  }
  /** all the room one machine part takes now, with what it hangs by; null for ground, ropes and the like */
  function room(p) {
    if (p.type === "ground" || p.path) return null;
    if ("x0" in p.props) return boxOfMachine(p);
    const at = [p.id, p.parent, p.other, `${p.id}:a`, `${p.id}:b`]
        .map((id) => id && posOf(id))
        .filter(Boolean),
      own = posOf(p.id);
    if (!at.length) return null;
    const b = hull(at.map(([x, y]) => [x, x, y, y]));
    // a wall that a spring is fixed to, at the height of its cart
    if (Move.walled(p)) {
      b[0] = Math.min(b[0], p.props.d);
      b[1] = Math.max(b[1], p.props.d);
    }
    // a bob is drawn as large as it is heavy
    const r = isBob(p) ? E.bobSize(p) : p.type === "pulley" ? 0.3 : 0.1,
      all = [b.map((v, i) => v + (i % 2 ? r : -r))];
    if (own && !isBob(p)) all.push(boxOfMachine(p));
    return all.flat().every(Number.isFinite) ? hull(all) : null;
  }
  /**
   * How far something with these boxes has to be moved from `from` to lie clear of all else: the
   * nearest place there is. Such a place always touches some other box, or the one asked for is free.
   * `grid`: only by whole steps of it.
   */
  function clear(ids, from = [0, 0], grid = 0) {
    const mine = [],
      others = [];
    for (const p of parts) {
      const b = room(p);
      if (b) (ids.has(p.id) ? mine : others).push(b);
      // nothing is put into the ground
      if (p.type === "ground" && !ids.has(p.id))
        others.push([-1e5, 1e5, p.props.y - 1e5, p.props.y]);
    }
    // a field is no thing in the way, and what fits into a tub or a chamber may lie in it
    const hollow = [];
    for (const c of sheet().comps)
      (ids.has(c.id)
        ? mine
        : HOLLOW.has(c.type) || Vacuum.has(c)
          ? hollow
          : others
      ).push(boxOf(c));
    if (!mine.length) return from;
    const gap = Math.max(0.12, grid),
      me = hull(mine),
      on = (dx, dy) => (o) =>
        me[0] + dx < o[1] + 0.05 &&
        me[1] + dx > o[0] - 0.05 &&
        me[2] + dy < o[3] + 0.05 &&
        me[3] + dy > o[2] - 0.05,
      open = ([dx, dy]) =>
        !others.some(on(dx, dy)) &&
        !hollow.some(
          (o) =>
            on(dx, dy)(o) &&
            !(
              me[0] + dx >= o[0] &&
              me[1] + dx <= o[1] &&
              me[2] + dy >= o[2] &&
              me[3] + dy <= o[3]
            )
        ),
      out = (v, side) =>
        grid ? (side > 0 ? Math.ceil : Math.floor)(v / grid - 1e-9) * grid : v,
      X = [from[0]],
      Y = [from[1]];
    if (open(from)) return from;
    for (const o of [...others, ...hollow]) {
      X.push(out(o[1] + gap - me[0], 1), out(o[0] - gap - me[1], -1));
      Y.push(out(o[3] + gap - me[2], 1), out(o[2] - gap - me[3], -1));
    }
    // what stood in a space, tub or tank stays in it if it can
    const held = (o, [dx, dy]) =>
        me[0] + dx >= o[0] && me[1] + dx <= o[1] && me[2] + dy >= o[2] && me[3] + dy <= o[3], // prettier-ignore
      home = hollow.find((o) => held(o, from)),
      far = (d) =>
        Math.hypot(d[0] - from[0], d[1] - from[1]) +
        (home && !held(home, d) ? 1e3 : 0);
    return (
      [...new Set(X)]
        .flatMap((x) => [...new Set(Y)].map((y) => [x, y]))
        .filter((d) => far(d) < 1e4)
        .sort((a, b) => far(a) - far(b))
        .find(open) ?? from
    );
  }
  /** the chosen things: each with its box, and how to move it */
  function units() {
    const cs = Frames.withEnds(Many.comps()),
      group = new Map(cs.map((c) => [c, c])),
      top = (c) => (group.get(c) === c ? c : top(group.get(c))),
      join = (a, b) =>
        group.has(a) && group.has(b) && group.set(top(a), top(b));
    for (const s of sheet().comps)
      if (Frames.STICK.has(s.type)) join(compBy(s.a), compBy(s.b));
    for (const c of cs)
      if (Robots.isPiece(c)) for (const o of Robots.matesOf(c)) join(c, o);
    const sets = new Map();
    for (const c of cs) sets.set(top(c), [...(sets.get(top(c)) ?? []), c]);
    const roots = [...new Set(Many.machines().map(Move.rootOf))].filter(
      (p) => p.type !== "ground"
    );
    let lists = [...sets.values()];
    if (lists.length === 1 && !roots.length && !lists[0].some(Robots.isPiece))
      lists = lists[0].map((c) => [c]);
    return [
      ...lists.map((list) => ({
        list,
        box: hull(list.map(boxOf)),
        lock: list.some((c) => c.lock),
        move(dx, dy) {
          for (const c of list) {
            c.x = +(c.x + dx).toFixed(4);
            c.y = +(c.y + dy).toFixed(4);
          }
        },
      })),
      ...roots.map((p) => ({
        p,
        box: boxOfMachine(p),
        lock: p.lock,
        move(dx, dy) {
          Move.shift(p, dx, dy);
        },
      })),
    ];
  }
  /** after places have changed: wires, bars, machines and the panel */
  function done(machines) {
    const cs = Many.comps();
    ckt.trees = null;
    if (cs.some(Frames.has)) Frames.wire(cs.some((c) => !Frames.deck(c)));
    if (cs.some(Robots.isPiece)) for (const c of cs) Robots.lift(c);
    if (machines) {
      saveState();
      rebuild();
      takeSnapshot();
    }
    renderPanel();
    drawFrame();
    Ease.mark();
  }
  const machinesToo = (us) => us.some((u) => u.p);

  const SIDES = {
    left: [0, 0],
    centre: [0, 0.5],
    right: [0, 1],
    bottom: [1, 0],
    middle: [1, 0.5],
    top: [1, 1],
  };
  /** in line with the outermost of them, or on the middle of all */
  function line(side) {
    const us = units(),
      [axis, s] = SIDES[side],
      a = 2 * axis;
    if (us.length < 2) return toast("Choose two or more things first.");
    // what is locked stays, so the others come to it
    const fixed = us.filter((u) => u.lock),
      all = hull((fixed.length ? fixed : us).map((u) => u.box)),
      to = all[a] + s * (all[a + 1] - all[a]);
    for (const u of us) {
      if (u.lock) continue;
      const by = to - (u.box[a] + s * (u.box[a + 1] - u.box[a]));
      u.move(axis ? 0 : by, axis ? by : 0);
    }
    done(machinesToo(us));
  }
  /** the outer two stay, and the gaps between all are the same */
  function space(axis) {
    const a = 2 * axis,
      us = units().sort(
        (p, q) => p.box[a] + p.box[a + 1] - q.box[a] - q.box[a + 1]
      ),
      n = us.length;
    if (n < 3) return toast("Choose three or more things to space evenly.");
    if (us.some((u) => u.lock))
      return toast("One of them is locked: L unlocks it.");
    const size = (u) => u.box[a + 1] - u.box[a],
      gap =
        (us[n - 1].box[a + 1] -
          us[0].box[a] -
          us.reduce((s, u) => s + size(u), 0)) /
        (n - 1);
    let at = us[0].box[a];
    for (const u of us) {
      const by = at - u.box[a];
      u.move(axis ? 0 : by, axis ? by : 0);
      at += size(u) + gap;
    }
    done(machinesToo(us));
  }
  const middleOf = (list) => {
    const b = hull(list.map(boxOf));
    return [snap((b[0] + b[1]) / 2), snap((b[2] + b[3]) / 2)];
  };
  /** the circuit parts, which have places on a grid; machines hang and roll, and are not turned */
  function chosen(word) {
    const cs = Frames.withEnds(Many.comps()),
      bars = Many.comps().length > 0;
    if (!cs.length && !bars) {
      toast(`Weight pulls down on machines: they cannot be ${word}.`);
      return null;
    }
    if (cs.some((c) => c.lock)) {
      toast("One of them is locked: L unlocks it.");
      return null;
    }
    if (Many.machines().length)
      toast(
        `Only the circuit parts and frames were ${word}: machines hang by their weight and stay.`
      );
    return cs;
  }
  /** what holds a liquid by its weight, or a weight by a gas, stands upright */
  const UPRIGHT = new Set(["wtank", "tub", "standpipe", "gascyl"]);
  /** a quarter turn to the right, all as one body */
  function turn() {
    const cs = chosen("turned");
    if (!cs) return;
    if (cs.length && cs.every((c) => UPRIGHT.has(c.type)))
      toast(`${Circuit.PARTS[cs[0].type].name}: it always stands upright.`);
    if (cs.length > 1) {
      const [X, Y] = middleOf(cs);
      for (const c of cs)
        [c.x, c.y] = [X + (c.y - Y), Y - (c.x - X)].map((v) => +v.toFixed(4));
    }
    for (const c of cs) if (!UPRIGHT.has(c.type)) c.r = ((c.r ?? 0) + 3) % 4;
    done(false);
  }
  /** the quarter turn in which its pins lie as in a mirror; null when there is none */
  function mirrored(c) {
    if (UPRIGHT.has(c.type)) return c.r ?? 0;
    const pins = Circuit.pinsOf(c),
      at = pins.map((x) => turned(c, x));
    if (!pins.length) return (4 - (c.r ?? 0)) % 4; // what is up stays up
    for (const r of [c.r ?? 0, 0, 1, 2, 3])
      if (
        pins.every((x, k) => {
          const [a, b] = turned({ r }, x);
          return Math.abs(a + at[k][0]) + Math.abs(b - at[k][1]) < 1e-6;
        })
      )
        return r;
    return null;
  }
  /** left and right change places */
  function mirror() {
    const cs = chosen("mirrored");
    if (!cs) return;
    if (cs.some(Robots.has))
      return toast(
        "A robot is not mirrored: its program would steer it wrong."
      );
    const [X] = middleOf(cs);
    let same = 0;
    for (const c of cs) {
      if (cs.length > 1) c.x = +(2 * X - c.x).toFixed(4);
      const tilts = Optics.has(c) || Frames.deck(c),
        r = tilts || c.type === "joint" ? null : mirrored(c);
      if (tilts) {
        // an angle a becomes 180° − a; for a slope, which is the same from both ends, −a
        const deg = c.props.deg ?? 0;
        if (Frames.deck(c)) c.props.deg = -deg || 0;
        else {
          const all = 180 - 90 * (c.r ?? 0) - deg;
          c.r = 0;
          c.props.deg = ((((all + 180) % 360) + 360) % 360) - 180;
        }
      } else if (r !== null) c.r = r;
      else if (c.type !== "joint") same++;
    }
    done(false);
    if (same)
      toast(
        `${same === 1 ? "One part has" : `${same} parts have`} no mirrored form and look${same === 1 ? "s" : ""} as before; the wires are the same.`
      );
  }

  // ---------------------------------------------------------------- locks
  const things = () => [...Many.machines(), ...Many.comps()];
  const locked = () => things().length > 0 && things().every((x) => x.lock);
  function lock() {
    const on = !locked(),
      list = things();
    if (!list.length) return;
    for (const x of list)
      if (on) x.lock = true;
      else delete x.lock;
    // a bar is where its joints are
    for (const c of Frames.withEnds(Many.comps()))
      if (on) c.lock = true;
      else delete c.lock;
    renderPanel();
    Ease.mark();
    toast(
      on
        ? "Locked: it cannot be dragged or deleted. Time still moves it."
        : "Unlocked."
    );
  }
  const LOCK =
    "It cannot be dragged or deleted by mistake (L). Time still moves it.";
  function lockButton(to, button) {
    const text = locked() ? "Unlock" : "Lock",
      b = button ? button(to, text, lock) : el("button", "", text);
    b.onclick = lock;
    b.title = LOCK;
    if (!button) to.append(b);
    return b;
  }

  // ---------------------------------------------------------------- the panel
  /** a small drawing: a line, and two boxes that stand against it */
  const icon = (d) =>
    `<svg width="18" height="18" viewBox="0 0 18 18" fill="none" stroke="currentColor" stroke-width="1.5" aria-hidden="true"><path d="${d}"/></svg>`;
  const ICON = {
    left: icon("M2 1v16M4 4h11v3.5H4zM4 10.5h6V14H4z"),
    centre: icon("M9 1v3M9 7.5v3M9 14v3M3.5 4h11v3.5h-11zM6 10.5h6V14H6z"),
    right: icon("M16 1v16M3 4h11v3.5H3zM8 10.5h6V14H8z"),
    top: icon("M1 2h16M4 4v11h3.5V4zM10.5 4v6H14V4z"),
    middle: icon("M1 9h3M7.5 9h3M14 9h3M4 3.5v11h3.5v-11zM10.5 6v6H14V6z"),
    bottom: icon("M1 16h16M4 3v11h3.5V3zM10.5 8v6H14V8z"),
    across: icon("M2 1v16M16 1v16M7 4.5h4v9H7z"),
    down: icon("M1 2h16M1 16h16M4.5 7v4h9V7z"),
  };
  function panel(to) {
    const n = units().length,
      set = (name) => {
        const row = el("div", "arrange");
        row.setAttribute("role", "group");
        row.setAttribute("aria-label", name);
        row.append(el("b", "", name));
        to.append(row);
        return row;
      },
      add = (row, name, title, f, off) => {
        const b = el("button");
        // the word stays beside the drawing: a drawing alone has to be learned
        b.innerHTML = ICON[name];
        b.append(el("span", "", name));
        b.title = title;
        b.setAttribute("aria-label", `${name}: ${title}`);
        b.disabled = off;
        b.onclick = f;
        row.append(b);
      };
    const lines = set("Line up"),
      gaps = set("Even gaps");
    for (const [side, words] of [
      ["left", "Left sides in line"],
      ["centre", "Middles in line, one above the other"],
      ["right", "Right sides in line"],
      ["top", "Top sides in line"],
      ["middle", "Middles in line, side by side"],
      ["bottom", "Undersides in line"],
    ])
      add(lines, side, words, () => line(side), n < 2);
    add(
      gaps,
      "across",
      "The same gap between all, side by side",
      () => space(0),
      n < 3
    );
    add(
      gaps,
      "down",
      "The same gap between all, one above the other",
      () => space(1),
      n < 3
    );
    const more = el("div", "row");
    if (Many.comps().length) {
      const b = el("button", "", "Mirror");
      b.title = "Left and right change places (M)";
      b.onclick = mirror;
      more.append(b);
    }
    lockButton(more);
    to.append(more);
  }
  document.head.append(
    Object.assign(el("style"), {
      textContent: `
      .arrange{display:flex;flex-wrap:wrap;gap:3px;margin:6px 0}
      .arrange b{flex:1 0 100%;font-size:12px;font-weight:600;color:var(--quiet)}
      .arrange button{display:grid;justify-items:center;gap:1px;min-width:46px;padding:4px 3px 3px}
      .arrange span{font-size:11px;line-height:1.2}
      .arrange button:disabled{opacity:.35;cursor:default}`,
    })
  );
  return {
    units,
    clear,
    line,
    space,
    turn,
    mirror,
    lock,
    locked,
    lockButton,
    panel,
  };
})();
