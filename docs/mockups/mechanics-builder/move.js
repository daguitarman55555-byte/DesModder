/*
 * Moving, copying and nudging what stands on the page. Everything that was put somewhere can be
 * picked up again and put somewhere else, by the point it was grabbed at, as in the building
 * games: the ground, a cart with its track, a bowl, a field, a motor, a mount. What is joined to
 * it comes along; what stands on the ground is lifted with it.
 */
window.Move = (() => {
  let d = null; // {p, slot, g: the grip, at0, props, …}
  const NEAR = 12; // px: how close a line has to be to pull a part onto it

  const flat = (p) => p.type === "cart" && !p.props.Rb;
  const trackOf = (p) => p.props.y - p.props.h / 2 - 2 * p.props.rw;
  const held = (id) => String(id ?? "").split(":")[0];
  /** carts on one track with springs between them share its height */
  function train(p) {
    const on = new Set([p.id]);
    for (let grew = true; grew; ) {
      grew = false;
      for (const s of parts)
        if (
          s.type === "spring" &&
          s.other &&
          on.has(held(s.parent)) !== on.has(held(s.other))
        ) {
          on.add(held(s.parent)).add(held(s.other));
          grew = true;
        }
    }
    return parts.filter((x) => on.has(x.id) && flat(x));
  }
  const rootOf = (p) => {
    const up = byId(held(p.parent));
    return up ? rootOf(up) : p;
  };
  /** the place a part is picked up by */
  const gripOf = (p, slot) =>
    p.type === "ground"
      ? [0, p.props.y]
      : slot === "bowl"
        ? [p.props.cx, p.props.cy]
        : p.type === "efield" || p.type === "bfield"
          ? [p.props.x0, p.props.y0]
          : slot === "mount"
            ? mountOf(p)
            : p.type === "motor" || p.type === "idler"
              ? isBody(byId(p.parent))
                ? local(p.parent, p.props.ox, p.props.oy)
                : posOf(p.parent)
              : p.type === "pulley" || p.type === "gears"
                ? slot && p.type === "pulley"
                  ? posOf(`${p.id}:${slot}`)
                  : [p.props.x, p.props.y]
                : p.type === "spring"
                  ? [p.props.d, 0]
                  : (posOf(p.id) ?? [0, 0]);

  /** what else a press takes: the ends of rods, corners, a bowl, hubs. Sets `slot` */
  function slotOf(p, at) {
    const near = (r, far = 11) => r && pxDist(r, at) < far;
    if (isBob(p) && !near(posOf(p.id), 16) && near(mountOf(p), 28))
      return "mount";
    if (p.type === "efield" || p.type === "bfield") {
      const { x0, x1, y0, y1 } = p.props;
      for (const [x, i] of [
        [x0, "x0"],
        [x1, "x1"],
      ])
        for (const [y, j] of [
          [y0, "y0"],
          [y1, "y1"],
        ])
          if (near([x, y], 13)) return [i, j];
    }
    if (
      p.type === "gears" &&
      (near(posOf(p.id)) || near([p.props.x, p.props.y]))
    )
      return "hub";
    return null;
  }
  /** the ground by its surface or its hatching, a bowl by its wall, a cart by its track */
  function hit(at) {
    const px = (a, b) => pxDist([0, a], [0, b]);
    // where something hangs on a cart, before the cart itself
    const on = parts.find(
      (p) =>
        isBob(p) && isBody(byId(held(p.parent))) && pxDist(mountOf(p), at) < 9
    );
    if (on) return [on, "mount"];
    if (cartAt(at)) return null;
    for (const p of parts) {
      if (p.type !== "cart") continue;
      const { Rb, cx, cy } = p.props;
      if (Rb > 0) {
        const r = Math.hypot(at[0] - cx, at[1] - cy);
        if (px(r, Rb) < 9 && at[1] < cy) return [p, "bowl"];
      } else if (px(at[1], trackOf(p)) < 7) return [p, "track"];
    }
    const G = parts.find((p) => p.type === "ground");
    if (
      G &&
      (at[1] < G.props.y ? px(at[1], G.props.y) < 26 : px(at[1], G.props.y) < 7)
    )
      return [G, null];
    return null;
  }

  /** a spring from a cart to a wall: the wall is its own to move */
  const walled = (p) => p.type === "spring" && !p.other;
  /**
   * What moves when the chosen machines do: what they stand on, and the walls that are chosen. Each
   * with how much of the way sideways it goes: carts on one track go up and down together, and
   * sideways only those that are chosen.
   */
  const roots = () => {
    const own = new Set(
      Many.machines().map((p) => (walled(p) ? p : rootOf(p)))
    );
    const all = new Set([...own].flatMap((p) => (flat(p) ? train(p) : [p])));
    return [...all].filter((p) => !p.lock).map((p) => [p, own.has(p) ? 1 : 0]);
  };
  /** the circuit parts that are chosen with them, and where they were */
  const along = () =>
    Frames.withEnds(Many.comps())
      .filter((c) => !c.lock)
      .map((c) => (Robots.lift(c), [c, c.x, c.y]));
  /** a drag that began on a circuit part takes the machines along */
  function start(m) {
    d = { p: null, mates: roots(), comps: [], from: [m.x, m.y] };
    return true;
  }
  /** false when the ground is in the way: then nothing has moved */
  function slide(m) {
    const step = [m.x - d.from[0], m.y - d.from[1]],
      was = [q.slice(), parts.map((p) => ({ ...p.props }))],
      free = !underGround();
    for (const [k, side] of d.mates) shift(k, side * step[0], step[1]);
    saveState();
    still();
    if (free && underGround()) {
      parts.forEach((p, i) => (p.props = was[1][i]));
      q.set(was[0]);
      saveState();
      still();
      return false;
    }
    d.from = [m.x, m.y];
    return true;
  }
  function done() {
    d = null;
    saveState();
    rebuild();
    takeSnapshot();
  }
  function grab(p, m, slot) {
    const at = [m.x, m.y],
      s = slot ?? slotOf(p, at),
      g0 = gripOf(p, s),
      G = groundY();
    d = {
      p,
      slot: s,
      off: [g0[0] - at[0], g0[1] - at[1]],
      from: at,
      begun: at,
      g0,
      props: { ...p.props },
      x: flat(p) ? posOf(p.id)[0] : 0,
      // what stands on the ground goes up and down with it
      stands:
        p.type === "ground"
          ? parts.filter(
              (b) =>
                b.type === "ball" && posOf(b.id)[1] - E.bobSize(b) - G < 0.03
            )
          : [],
      mates: group.has(p.id) ? roots() : [],
      comps:
        group.has(p.id) || (selected === p.id && ckt.sel.size) ? along() : [],
    };
    if (d.comps.length && !d.mates.length) d.mates = [[rootOf(p), 1]];
    return s;
  }
  const still = () => (rebuild({ equations: false }), true);
  const put = (p, slot, v) => {
    const i = coordIndex(p.id, slot);
    if (i >= 0) q[i] = v;
  };

  /** moves a part that stands by itself by (dx, dy): its numbers, not yet the system */
  function shift(p, dx, dy) {
    const o = p.props,
      add = (k, v) => (o[k] = +(o[k] + v).toFixed(4));
    if (p.type === "cart") {
      if (o.Rb > 0) {
        add("cx", dx);
        add("cy", dy);
      } else {
        put(p, "x", q[coordIndex(p.id, "x")] + dx);
        add("y", dy);
      }
    } else if (p.type === "ball") {
      put(p, "x", q[coordIndex(p.id, "x")] + dx);
      put(p, "y", q[coordIndex(p.id, "y")] + dy);
    } else if (p.type === "ground") add("y", dy);
    else if (walled(p)) add("d", dx);
    else if ("x0" in o)
      for (const [k, v] of [
        ["x0", dx],
        ["x1", dx],
        ["y0", dy],
        ["y1", dy],
      ])
        add(k, v);
    else if ("x" in o && "y" in o) {
      add("x", dx);
      add("y", dy);
    } else return false;
    return true;
  }

  /** the pointer is at m: true when this part is ours to move */
  function to(m, alt) {
    if (!d) return false;
    if (d.mates.length) return follow(m, alt); // slide looks after the ground itself
    const was = [q.slice(), parts.map((p) => ({ ...p.props }))],
      free = !underGround(),
      ours = follow(m, alt);
    if (ours && free && underGround()) {
      // nothing is pushed into the ground: this step is taken back
      parts.forEach((p, i) => (p.props = was[1][i]));
      q.set(was[0]);
      saveState();
      still();
    }
    return ours;
  }
  function follow(m, alt) {
    const { p, slot, g0, props } = d,
      x = m.x + d.off[0],
      y = m.y + d.off[1],
      o = p.props,
      r3 = (v) => +v.toFixed(3);
    if (d.mates.length) {
      const by = [m.x - d.begun[0], m.y - d.begun[1]];
      // with circuit parts all go by whole steps of the grid, and keep their places to each other
      if (d.comps.some(([c]) => !Robots.isPiece(c))) {
        by[0] = snap(by[0]);
        by[1] = snap(by[1]);
      }
      if (!slide({ x: d.begun[0] + by[0], y: d.begun[1] + by[1] })) return true;
      for (const [c, x0, y0] of d.comps) {
        const to = Robots.isPiece(c) ? Robots.fine : snap;
        c.x = to(x0 + by[0]);
        c.y = to(y0 + by[1]);
      }
      if (d.comps.some(([c]) => Frames.has(c)))
        Frames.wire(d.comps.some(([c]) => !Frames.deck(c)));
      ckt.trees = null;
      return true;
    }
    if (p.type === "ground") {
      o.y = r3(y);
      // onto a cart's track, when it comes near
      for (const c of parts)
        if (flat(c) && pxDist([0, trackOf(c)], [0, y]) < NEAR) o.y = trackOf(c);
      for (const b of parts)
        if (b.type === "ball") {
          const up = o.y + E.bobSize(b),
            i = coordIndex(b.id, "y");
          if (i >= 0 && (d.stands.includes(b) || q[i] < up)) q[i] = up;
        }
      saveState();
      return still();
    }
    if (p.type === "cart") {
      if (slot === "bowl") {
        o.cx = r3(x);
        o.cy = r3(y);
        saveState();
        return still();
      }
      if (o.Rb > 0) return false;
      if (slot !== "track") q[coordIndex(p.id, "x")] = x;
      // it stays on its track until it is clearly pulled off it, and takes to another one
      let Y = y;
      const others = parts.filter((c) => flat(c) && !train(p).includes(c));
      const snaps = [props.y, ...others.map((c) => c.props.y)];
      const G = groundY();
      if (G !== undefined) snaps.push(G + o.h / 2 + 2 * o.rw);
      for (const s of snaps) if (pxDist([0, s], [0, y]) < NEAR) Y = s;
      if (Y === o.y) return true;
      saveState();
      for (const c of train(p)) c.props.y = +Y.toFixed(4);
      return still();
    }
    if (p.type === "efield" || p.type === "bfield") {
      if (slot) {
        const [i, j] = slot;
        o[i] = r3(m.x);
        o[j] = r3(m.y);
      } else {
        const dx = x - g0[0],
          dy = y - g0[1];
        for (const k of ["x0", "x1"]) o[k] = r3(props[k] + dx);
        for (const k of ["y0", "y1"]) o[k] = r3(props[k] + dy);
      }
      saveState();
      return still();
    }
    if (p.type === "motor" || p.type === "idler") {
      const host = byId(p.parent);
      if (!isBody(host)) return host ? moveHost(host, x, y) : false;
      [o.ox, o.oy] = toLocal(host.id, x, y).map((v) => +v.toFixed(3));
      if (host.type === "cart") {
        o.ox = Math.max(-host.props.w / 2, Math.min(host.props.w / 2, o.ox));
        o.oy = Math.max(-host.props.h / 2, Math.min(host.props.h / 2, o.oy));
      }
      saveState();
      return still();
    }
    if (p.type === "charge") {
      const host = byId(p.parent);
      return host ? moveHost(host, x, y) : false;
    }
    if (p.type === "spring") {
      if (p.other) {
        if (!d.told) toast("Its ends are on two carts: drag the carts.");
        d.told = true;
        return true;
      }
      const c = posOf(p.parent)[0],
        side = d.props.d > c ? 1 : -1,
        gap = byId(held(p.parent)).props.w / 2 + 0.1;
      o.d = r3(side > 0 ? Math.max(c + gap, x) : Math.min(c - gap, x));
      saveState();
      return still();
    }
    if (p.type === "gears" && slot === "hub") {
      o.x = r3(x);
      o.y = r3(y);
      saveState();
      return still();
    }
    if (p.type === "slider" && alt) {
      // its place on what carries it, not how far its springs are stretched
      const [lx, ly] = toLocal(p.parent, x, y);
      o.ox = r3(lx);
      o.oy = r3(ly);
      put(p, "u", 0);
      put(p, "v", 0);
      saveState();
      return still();
    }
    if (isBob(p) && slot === "mount") {
      d.to = [m.x, m.y];
      Joints.hold(p.type, d.to, (h) => !under(p).has(h.id));
      return true;
    }
    if (isBob(p) && alt) {
      const b = mountOf(p),
        L = Math.max(0.05, Math.hypot(m.x - b[0], m.y - b[1]));
      o[p.type === "rod" ? "l" : "l0"] = r3(L);
      put(p, "th", Math.atan2(m.x - b[0], b[1] - m.y));
      if (p.type === "elastic") put(p, "r", L);
      saveState();
      return still();
    }
    return false;
  }
  function moveHost(host, x, y) {
    if (host.type === "anchor") {
      host.props.x = +x.toFixed(3);
      host.props.y = +y.toFixed(3);
      saveState();
      return still();
    }
    if (!d.told)
      toast(`It sits on ${E.PARTS[host.type].name.toLowerCase()}: drag that.`);
    d.told = true;
    return true;
  }
  /** a part and all that is held by it */
  function under(p) {
    const ids = new Set([p.id]);
    for (let grew = true; grew; ) {
      grew = false;
      for (const x of parts)
        if (!ids.has(x.id) && ids.has(held(x.parent)))
          ids.add(x.id), (grew = true);
    }
    return ids;
  }
  /** let go. A mount that was pulled off goes to what lit up under it */
  function drop() {
    const k = d;
    d = null;
    if (k?.comps.length) {
      const list = k.comps.map((x) => x[0]);
      if (list.some((c) => Robots.isPiece(c))) Robots.settle(list);
      Frames.dropped(list);
    }
    if (!k || k.slot !== "mount" || !k.to) return;
    Joints.hold(null);
    const { p } = k,
      mine = under(p),
      got = Joints.find(p.type, k.to, (h) => !mine.has(h.id));
    if (!got) return toast("Nothing there can hold it: it stays where it was.");
    const end = posOf(p.id),
      [b] = got.pts,
      L = Math.max(0.05, Math.hypot(end[0] - b[0], end[1] - b[1]));
    saveState();
    p.parent = got.on[0].id;
    p.props.ox = got.ox;
    p.props.oy = got.oy;
    p.props[p.type === "rod" ? "l" : "l0"] = +L.toFixed(3);
    state[`${p.id}:th`] = { q: Math.atan2(end[0] - b[0], b[1] - end[1]), w: 0 };
    if (p.type === "elastic") state[`${p.id}:r`] = { q: L, w: 0 };
    // what holds a part comes before it
    const at = parts.indexOf(got.on[0]);
    if (at > parts.indexOf(p)) {
      const all = parts.filter((x) => mine.has(x.id));
      parts = parts.filter((x) => !mine.has(x.id));
      parts.splice(parts.indexOf(got.on[0]) + 1, 0, ...all);
    }
    rebuild();
    Joints.made(p);
  }

  // ---------------------------------------------------------------- by the keys
  const chosen = () => Many.machines();
  function nudge(dx, dy) {
    const was = q.slice(),
      list = roots();
    const kept = list.map(([p]) => [p, { ...p.props }]);
    let any = false;
    for (const [p, side] of list) any = shift(p, side * dx, dy) || any;
    if (!any) return false;
    if (underGround()) {
      for (const [p, o] of kept) p.props = o;
      q.set(was);
      toast("The ground is in the way.");
      return true;
    }
    saveState();
    rebuild();
    takeSnapshot();
    renderPanel();
    return true;
  }
  let clip = null,
    named = new Map();
  function copy() {
    const ids = new Set(),
      from = chosen().filter((p) => p.type !== "ground");
    for (const p of from) for (const id of under(p)) ids.add(id);
    if (!ids.size) return false;
    // springs, pairs and ropes come along when both their ends do
    for (const p of parts)
      if (
        p.other &&
        (ids.has(held(p.parent)) || ids.has(held(p.other))) &&
        !(ids.has(held(p.parent)) && ids.has(held(p.other)))
      )
        ids.delete(p.id);
    for (const p of parts)
      if (p.path)
        p.path.every((s) => ids.has(held(s.id)))
          ? ids.add(p.id)
          : ids.delete(p.id);
    saveState();
    clip = JSON.parse(
      JSON.stringify({
        parts: parts.filter((p) => ids.has(p.id)),
        state: Object.entries(state).filter(([k]) => ids.has(held(k))),
        c: posOf(from[0].id) ?? gripOf(from[0]),
        many: from.length > 1 || ckt.sel.size > 0,
      })
    );
    return true;
  }
  /** a second one, where the pointer is or beside the first: at the nearest place that is free */
  function paste(at, exactly) {
    if (!clip) return false;
    let [dx, dy] = at ? [at[0] - clip.c[0], at[1] - clip.c[1]] : [0.6, 0.3];
    const as = new Map(),
      re = (id) => id && String(id).replace(/^[^:]+/, (h) => as.get(h) ?? h);
    saveState();
    for (const c of JSON.parse(JSON.stringify(clip.parts))) {
      if (c.parent && !as.has(held(c.parent)) && !byId(held(c.parent)))
        continue;
      const id = `p${nextId++}`;
      as.set(c.id, id);
      const n = { ...c, id };
      delete n.lock;
      if (c.parent) n.parent = re(c.parent);
      if (c.other) n.other = re(c.other);
      if (c.path) n.path = c.path.map((s) => ({ ...s, id: re(s.id) }));
      parts.push(n);
    }
    for (const [k, v] of clip.state)
      if (as.has(held(k))) state[re(k)] = { ...v };
    named = as;
    // one that hangs where the first one hangs is set beside it
    const fresh = [...as.values()].map(byId);
    rebuild({ equations: false });
    // what stays on a cart or a pivot that was there before has its place given
    if (!exactly && fresh.some((p) => !p.parent))
      [dx, dy] = Arrange.clear(new Set(fresh.map((p) => p.id)), [dx, dy]);
    for (const p of fresh) {
      if (!p.parent || walled(p)) shift(p, dx, dy);
      else if (!fresh.some((f) => f.id === held(p.parent)) && isBob(p))
        put(p, "th", q[coordIndex(p.id, "th")] + 0.35);
    }
    Many.choose((clip.many ? fresh : fresh.slice(0, 1)).map((p) => p.id));
    saveState();
    rebuild();
    takeSnapshot();
    renderPanel();
    return true;
  }
  return {
    hit,
    grab,
    roots,
    start,
    slide,
    done,
    to,
    drop,
    nudge,
    copy,
    paste,
    under,
    shift,
    rootOf,
    walled,
    /** the new names of what was pasted last, by the old ones */
    get as() {
      return named;
    },
    get has() {
      return !!clip;
    },
    get clip() {
      return clip;
    },
    forget: () => (clip = null),
    get offset() {
      return d?.off ?? [0, 0];
    },
  };
})();
