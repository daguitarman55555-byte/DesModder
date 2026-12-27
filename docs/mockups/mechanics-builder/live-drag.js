/*
 * Moving things while time runs (Rafael, 2026-12-26): whatever is dragged is pulled as a hand would pull
 * it, and all that hangs on it, leans on it or is wired to it answers at once. Where time stands still a
 * drag only puts things elsewhere, and nothing answers; that is move.js.
 *
 * What the simulators do that feel right (box2d's mouse joint, Algodoo, Matter.js): the pointer never sets a
 * place, it pulls by a spring with a damper. So here: P.hold in program.ts. What is fastened to the page, a
 * pivot, an axle, gets a place of its own for as long as it is carried, so that what hangs on it swings.
 * The equations are put together once when a drag begins and once when it ends, never in between.
 */
window.LiveDrag = (() => {
  let on = null; // { hands: [[part or index, x0, y0]], carried: [parts], steps: [[part, side]], from, at }
  /** the system is put together again, and time, energy and motion go on as they were */
  function quietly(change) {
    saveState();
    const keep = { t, Win, Wloss, off: P.aux ? N.E(q, w, w, N.p) - E0 : 0 },
      fired = parts.map((p) => p.firedAt);
    change?.();
    rebuild({ equations: false });
    ({ t, Win, Wloss } = keep);
    E0 = N.E(q, w, w, N.p) - keep.off;
    P.clock.t = t;
    P.setTime(t);
    parts.forEach((p, i) => fired[i] !== undefined && (p.firedAt = fired[i]));
  }
  const seat = (p) =>
    p.type === "anchor" || p.type === "gears" || p.type === "pulley";
  /** p: what was pressed, by the point m, at its `slot`. True when the drag is ours */
  function start(p, m, slot) {
    if (!playing || on) return false;
    const mine = p ? machines(p, m, slot) : null;
    if (p && !mine) return false;
    // bars, joints, blocks and floors that were chosen with it are pulled too, and what stands still is moved
    const chosen = !p || Many.machines().includes(p) ? sheet().comps.filter((c) => ckt.sel.has(c.id) && !c.lock) : [], // prettier-ignore
      bars = chosen.filter(Frames.has);
    if (bars.length) Frames.grab(bars[0], m, bars);
    on = mine ?? { hands: [], carried: [], goal: [] };
    on.rest = chosen.filter((c) => !Frames.has(c)).map((c) => [c, c.x, c.y]);
    on.bars = bars.length > 0;
    on.m0 = m;
    on.P = P;
    return true;
  }
  /** pulls at machines: null where this is no drag of ours */
  function machines(p, m, slot) {
    if (!playing || on || slot === "mount" || slot === "bowl" || slot === "track") return null; // prettier-ignore
    const many = Many.machines().length > 1 && Many.machines().includes(p),
      list = many ? Move.roots().filter(([, side]) => side).map(([x]) => x) : [p], // prettier-ignore
      hands = [],
      carried = [];
    for (let x of list) {
      // a charge or a motor goes where that goes which it sits on
      while (["charge", "motor", "idler", "magnet"].includes(x?.type)) x = byId(String(x.parent ?? "").split(":")[0]); // prettier-ignore
      if (!x || x.lock) continue;
      if (x.type === "gears" && !many && slot !== "hub") {
        // a wheel is turned by its rim
        const c = posOf(x.id),
          i = coordIndex(x.id, "psi");
        hands.push([i, q[i] - Math.atan2(m.y - c[1], m.x - c[0]), c]);
      } else if (seat(x) && !(x.type === "pulley" && slot && !many))
        carried.push(x); // prettier-ignore
      else if (
        ["rod", "elastic", "ball", "cart", "slider", "pulley"].includes(x.type)
      ) {
        // prettier-ignore
        const id = x.type === "pulley" ? `${x.id}:${slot ?? "a"}` : x.id,
          r = posOf(id);
        if (r) hands.push([id, r[0] - m.x, r[1] - m.y]);
      } else return null;
    }
    if (!hands.length && !carried.length) return null;
    if (carried.length)
      quietly(() => {
        for (const x of carried) {
          x.carried = true;
          state[`${x.id}:bx`] = { q: x.props.x, w: 0 };
          state[`${x.id}:by`] = { q: x.props.y, w: 0 };
        }
      });
    const mine = { hands, carried, turned: list[0]?.id };
    on = mine;
    for (const x of carried) {
      const r = [x.props.x, x.props.y];
      hands.push([x.type === "gears" ? { gear: x, r } : x.id, r[0] - m.x, r[1] - m.y]); // prettier-ignore
    }
    const goal = hands.map(([id, a, b]) => ({
      on: id.gear ? id.gear.id : id,
      // the middle of a pair of gears is the axle of the big one
      to: typeof id === "number" ? [a] : id.gear ? [a + id.gear.props.r1 + id.gear.props.r2, b] : [a, b], // prettier-ignore
    }));
    on.goal = goal;
    on.base = goal.map((g) => g.to.slice());
    to(m);
    P.hold(goal, q, w);
    return mine;
  }
  function to(m) {
    if (!on) return;
    if (on.bars) Frames.pull(m);
    for (const [c, x, y] of on.rest ?? []) {
      c.x = +(x + snap(m.x - on.m0.x)).toFixed(6);
      c.y = +(y + snap(m.y - on.m0.y)).toFixed(6);
    }
    on.goal.forEach((g, k) => {
      const [id, a, c] = on.hands[k];
      if (typeof id === "number") {
        // the nearest turn to where it is now
        const v = a + Math.atan2(m.y - c[1], m.x - c[0]);
        g.to[0] = v + 2 * Math.PI * Math.round((q[id] - v) / (2 * Math.PI));
      } else {
        g.to[0] = on.base[k][0] + m.x;
        g.to[1] = on.base[k][1] + m.y;
      }
    });
  }
  /** what is carried is drawn, and found, where it is */
  function follow() {
    if (on && on.P !== P) {
      // the machine was put together anew in the middle of it: a rope went slack, a rod broke
      on.goal.forEach((g, k) => {
        const [id] = on.hands[k];
        if (typeof id === "number") g.on = on.hands[k][0] = coordIndex(on.turned, "psi"); // prettier-ignore
      });
      P.hold(on.goal, q, w);
      on.P = P;
    }
    for (const x of on?.carried ?? []) {
      const i = coordIndex(x.id, "bx");
      if (i < 0) continue;
      x.props.x = q[i];
      x.props.y = q[i + 1];
    }
  }
  function end() {
    if (!on) return false;
    const { carried } = on;
    if (on.bars) Frames.letGo();
    follow();
    P.hold([], q, w);
    on = null;
    if (carried.length)
      quietly(() => {
        for (const x of carried) {
          delete x.carried;
          delete x.going;
          delete state[`${x.id}:bx`];
          delete state[`${x.id}:by`];
          x.props.x = +x.props.x.toFixed(4);
          x.props.y = +x.props.y.toFixed(4);
        }
      });
    return true;
  }
  /** the axle of a pulley whose rope hangs loose is carried by itself; the work that takes is counted */
  function step(h) {
    if (!on?.carried.length) return;
    on.carried.forEach((x, k) => {
      const s = x.loose && sys.winches.find((s) => s.part === x.id);
      if (!s) return;
      const { to } = on.goal[on.hands.length - on.carried.length + k],
        v = (x.going ??= [0, 0]),
        E1 = N.E(q, w, w, N.p);
      ["X", "Y"].forEach((key, i) => {
        v[i] += h * (900 * (to[i] - s[key]) - 60 * v[i]);
        s[key] += h * v[i];
        x.props["xy"[i]] = s[key];
      });
      Win += N.E(q, w, w, N.p) - E1;
    });
  }
  /** a hand's spring, from what it holds to the pointer */
  function draw(m) {
    if (!on) return;
    on.goal.forEach((g, k) => {
      if (typeof on.hands[k][0] === "number") return;
      const r = posOf(g.on);
      if (!r || pxDist(r, g.to) < 4) return;
      octx.save();
      octx.setLineDash([4, 4]);
      octx.strokeStyle = SEL;
      octx.lineWidth = 1.6;
      octx.beginPath();
      octx.moveTo(...m.px(...r));
      octx.lineTo(...m.px(...g.to));
      octx.stroke();
      octx.restore();
    });
  }
  return { start, to, end, step, follow, draw, quietly, get on() { return !!on; } }; // prettier-ignore
})();
