/*
 * What only shows: a short ring where two things have just struck, a ripple where something goes through
 * a surface of still water, and a view that goes along with a part. Nothing here pushes anything.
 *
 * A ring stands at a contact the engine itself found, and only where the point is known exactly: a round
 * body touches one radius from its middle, and the robots' and the bars' contacts have a point of their
 * own. A ripple stands on the surface, where the way of the body cut it. Water that is itself worked out,
 * drop by drop, needs no ripple.
 */
const Marks = (() => {
  const LAST = 0.45, // s of real time
    MOST = 40,
    list = [],
    calm = matchMedia("(prefers-reduced-motion: reduce)"),
    round = new Set(["ball", "bob", "rod", "elastic", "magnet"]),
    bare = (id) => (id == null ? null : `${id}`.split(":")[0]);
  const put = (x, y, v, flat) => {
    if (!layers.hits || calm.matches || !(Number.isFinite(x) && v > 0.15))
      return;
    if (list.length >= MOST) list.shift();
    list.push({ x, y, v, flat, t: 0 });
  };
  /** a contact of the machines, as contact.ts tells of it */
  function machine(s, v) {
    const id = bare(s.part),
      p = byId(id),
      n = s.hit?.n;
    if (!p || !n || s.box || !round.has(p.type)) return;
    const on = bare(s.way?.on ?? s.other),
      at = posOf(id),
      to = on && byId(on) && posOf(on);
    if (!at) return;
    const R = E.bobSize(p),
      // the normal points away from what it met; of a pair, either way
      k = to && (to[0] - at[0]) * n[0] + (to[1] - at[1]) * n[1] > 0 ? 1 : -1;
    put(at[0] + k * R * n[0], at[1] + k * R * n[1], v);
  }
  const robot = (c) => put(c.x, c.y, c.v),
    bar = (r, v) => {
      const [B, i] = r.on[0];
      put(B.x1[2 * i], B.x1[2 * i + 1], v);
    };
  /** the engines tell of their contacts here, and through here to the sound */
  const heard = { machine: null, robot: null, bar: null };
  function join() {
    E.impact.heard = (s, v) => {
      heard.machine?.(s, v);
      machine(s, v);
    };
    Robots.world.heard = (c) => {
      heard.robot?.(c);
      robot(c);
    };
    Frames.net.heard = (r, v) => {
      heard.bar?.(r, v);
      bar(r, v);
    };
  }
  let was = new Map(),
    of = null;
  /** what went through a surface since the last picture */
  function surfaces(dt) {
    if (of !== P) (was = new Map()), (of = P), (list.length = 0);
    if (!Meet.still || !(dt > 0)) return;
    const tubs = Meet.still();
    if (!tubs.length) return;
    for (const p of parts) {
      if (!round.has(p.type) && p.type !== "mass") continue;
      const at = posOf(p.id);
      if (!at) continue;
      const old = was.get(p.id);
      was.set(p.id, at);
      if (!old) continue;
      for (const V of tubs) {
        if ((old[1] - V.top) * (at[1] - V.top) >= 0) continue;
        const k = (V.top - old[1]) / (at[1] - old[1]),
          x = old[0] + k * (at[0] - old[0]);
        if (x > V.x0 && x < V.x0 + V.W)
          put(x, V.top, Math.abs(at[1] - old[1]) / dt, [V.x0, V.x0 + V.W]);
      }
    }
  }
  function draw(m, dt, real) {
    surfaces(dt);
    for (const h of list) h.t += real;
    while (list.length && list[0].t > LAST) list.shift();
    const c = octx;
    c.save();
    c.setLineDash([]);
    for (const h of list) {
      const u = h.t / LAST,
        [x, y] = m.px(h.x, h.y),
        r = 4 + 20 * Math.min(1, h.v / 4) ** 0.5 * (1 - (1 - u) ** 2);
      if (u >= 1) continue;
      c.globalAlpha = 0.85 * (1 - u);
      c.lineWidth = 2.2 - 1.4 * u;
      c.strokeStyle = h.flat ? "#2f8fd0" : "#e0802a";
      c.beginPath();
      if (h.flat) {
        // on the water, seen from a little above, and no wider than the tub
        const [a] = m.px(h.flat[0], h.y),
          [b] = m.px(h.flat[1], h.y);
        c.rect(a, y - 40, b - a, 80);
        c.clip();
        c.beginPath();
        for (const k of [1, 1.9])
          c.moveTo(x + k * r, y), c.ellipse(x, y, k * r, 0.22 * k * r, 0, 0, 7);
      } else c.arc(x, y, r, 0, 7);
      c.stroke();
      if (h.flat) c.restore(), c.save();
    }
    c.restore();
  }

  // ---------------------------------------------------------------- the view goes along
  let going = false,
    last = null;
  /** what it goes along with: the chosen thing, or a cart, a round body, a robot */
  const whom = () => {
      if (byId(selected)) return selected;
      const chosen = ckt.comps.find((c) => ckt.sel.has(c.id) && c.S);
      return (
        chosen ??
        parts.find((p) => p.type === "cart" && !p.props.fixed)?.id ??
        parts.find((p) => round.has(p.type))?.id ??
        Robots.robots[0]?.main
      );
    },
    where = (it) =>
      typeof it === "string" ? posOf(it) : Robots.poseOf(it).slice(0, 2);
  /** the sheet stays where it is; only the window over it moves */
  function follow() {
    if (!going) return;
    const id = whom(),
      at = id && where(id);
    if (!at || last?.id !== id || last.P !== P)
      return void (last = at && { id, at, P });
    const d = [at[0] - last.at[0], at[1] - last.at[1]];
    if (Math.hypot(...d) < 0.002 * (view[1] - view[0])) return;
    last.at = at;
    calc.setMathBounds({
      left: view[0] + d[0],
      right: view[1] + d[0],
      bottom: view[2] + d[1],
      top: view[3] + d[1],
    });
  }
  const box = Object.assign(document.createElement("label"), {
    className: "inline",
    title: "the chosen part, or the cart",
    innerHTML: `<input type="checkbox" id="follow" /> go along with it`,
  });
  document.getElementById("grid").closest("label").after(box);
  box.firstChild.onchange = (e) => {
    going = e.target.checked;
    last = null;
  };

  // ---------------------------------------------------------------- nothing new, nothing to draw
  let news = 0,
    drawn = 0,
    looked = "";
  for (const e of ["pointermove","pointerdown","pointerup","wheel","keydown","keyup","input","change","click","resize","message","focus","load"]) // prettier-ignore
    addEventListener(e, () => (news = performance.now()), {
      capture: true,
      passive: true,
    });
  /**
   * Whether a picture may be left out: all stands still, nobody has touched anything for a while, and the
   * last one is not a quarter of a second old (for what arrives by itself, as a font does).
   */
  function idle(now, moving) {
    // a window that still glides somewhere is news too
    const at = view.join();
    if (at !== looked) (looked = at), (news = now);
    if (moving || window.Assemble?.on || list.length || now - news < 700) {
      drawn = now;
      return false;
    }
    if (now - drawn > 240) {
      drawn = now;
      return false;
    }
    return true;
  }
  join();
  return {
    draw,
    follow,
    idle,
    heard,
    list,
    /** something changed that no hand on the page did */
    touch: () => (news = performance.now()),
  };
})();
window.Marks = Marks;
