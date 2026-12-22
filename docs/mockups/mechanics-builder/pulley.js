/*
 * When a pulley stops being ideal (Rafael, 2026-12-21).
 *
 * While its rope is taut and nothing touches anything, an Atwood machine has
 * one coordinate s, and that exact equation is what runs. The moment a block is
 * about to land or meet the pulley, or the rope would have to push, the
 * equation no longer holds: the same blocks go on with the same positions and
 * velocities as two free bodies, a disk and a rope that pulls only when taut
 * (contact.ts). Reset, or dragging a block, threads the rope again.
 */
const groundY = () => parts.find((p) => p.type === "ground")?.props.y;
/** the shortest rope a block of radius r can hang by: there it meets the rim */
const nearRim = (R, r) => Math.sqrt((R + r) ** 2 - R * R);
/** the run s the ground and the rim leave to an ideal pulley */
function pulleyRange(p) {
  const { y, R, l1, l2, m1, m2 } = p.props,
    ra = E.blockSize(m1) / 2,
    rb = E.blockSize(m2) / 2,
    G = groundY() ?? -Infinity;
  return [
    Math.max(nearRim(R, ra) - l1, G + rb - y + l2), // left up, right down
    Math.min(l2 - nearRim(R, rb), y - l1 - ra - G),
  ];
}
let pulleyWas = new Map(); // id → speed one step ago
/** after each step of h: a pulley that must stop being ideal, if there is one */
function pulleyTrip(h) {
  for (const p of sys.ideal) {
    const i = p.at,
      s = q[i],
      v = w[i],
      [lo, hi] = p.range,
      near = 2 * Math.abs(v) * h + 1e-5;
    const was = pulleyWas.get(p.id);
    pulleyWas.set(p.id, v);
    if (env.collide && s >= hi - near && v > 0) return freePulley(p, "hit");
    if (env.collide && s <= lo + near && v < 0) return freePulley(p, "hit");
    if (was === undefined) continue;
    const { m1, m2, Mp, b } = p.part.props,
      a = (v - was) / h,
      drag = (Mp / 2) * a + b * v; // T_left − T_right turns the disk
    let Ta, Tb;
    if (p.bareA) (Ta = m1 * (g - a)), (Tb = Ta - drag);
    else if (p.bareB) (Tb = m2 * (g + a)), (Ta = Tb + drag);
    else continue;
    p.T = (Ta + Tb) / 2;
    if (Ta < 0 || Tb < 0) return freePulley(p, "slack");
  }
  return false;
}
/** which pulleys are ideal now, looked up once per rebuild */
function findIdeal() {
  pulleyWas.clear();
  const bare = (id) =>
    !parts.some((x) => x.parent === id || x.other === id || x.type === "rope");
  sys.ideal = parts
    .filter((p) => p.type === "pulley" && !p.loose)
    .map((p) => ({
      id: p.id,
      part: p,
      at: coordIndex(p.id, "s"),
      range: pulleyRange(p),
      bareA: bare(`${p.id}:a`),
      bareB: bare(`${p.id}:b`),
      T: 0,
    }));
}
/** the same instant, described by free blocks instead of the run s */
function freePulley(info, why) {
  const p = info.part,
    { x, y, R, l1, l2 } = p.props,
    s = q[info.at],
    v = w[info.at];
  saveState();
  const set = (slot, qq, ww) => (state[`${p.id}:${slot}`] = { q: qq, w: ww });
  set("xa", x - R, 0);
  set("ya", y - l1 - s, -v);
  set("xb", x + R, 0);
  set("yb", y - l2 + s, v);
  set("turn", s / R, v / R);
  p.loose = {
    L0: l1 + l2 + Math.PI * R - Math.max(0, info.T) / E.ROPE_K,
    fa: Math.PI,
    fb: 0,
  };
  swapSystem();
  toast(
    why === "slack"
      ? "The rope went slack: the blocks fly freely."
      : "Contact: the blocks now move freely, tied by the rope."
  );
  return true;
}
/** lets bodies meet each other, walls and the ground, or pass through */
function setCollide(on) {
  saveState();
  env.collide = on;
  if (on)
    for (const p of parts)
      if (p.type === "pulley" && !p.loose) {
        const [lo, hi] = pulleyRange(p),
          s = state[`${p.id}:s`];
        if (s) s.q = Math.max(lo, Math.min(hi, s.q));
      }
  swapSystem();
  const b = document.getElementById("collide");
  b.textContent = `Collisions: ${on ? "on" : "off"}`;
  b.classList.toggle("primary", on);
}
/** rebuilds in mid-flight: time, work and the energy balance carry on */
function swapSystem() {
  const keep = {
    t,
    Win,
    Wloss,
    off: energyNow() - E0,
    fired: parts.map((p) => p.firedAt),
  };
  // touches and hits that are going on carry on: forgotten, what stands on the
  // ground would sink through it
  const name = (c) => `${c.part}|${c.other}|${c.n}`,
    going = new Map(sys.contacts.map((c) => [name(c), c]));
  rebuild({ equations: false });
  for (const c of sys.contacts) {
    const o = going.get(name(c));
    if (o) Object.assign(c, { hit: o.hit, armed: o.armed, v0: o.v0 });
  }
  ({ t, Win, Wloss } = keep);
  E0 = energyNow() - keep.off;
  P.clock.t = t;
  P.setTime(t);
  parts.forEach((p, i) => {
    if (keep.fired[i] !== undefined) p.firedAt = keep.fired[i];
  });
}
/** threads every rope over its pulley again; true if one was loose */
function threadPulleys(only) {
  let any = false;
  for (const p of parts)
    if (p.loose && (!only || p === only)) {
      delete p.loose;
      any = true;
    }
  return any;
}
/** is anything pushed below the ground? */
function underGround() {
  const G = groundY();
  if (G === undefined || !env.collide) return false;
  return parts.some(
    (p) =>
      (isBob(p) || p.type === "ball") &&
      p.props.m > 0 &&
      posOf(p.id)[1] < G + E.bobSize(p)
  );
}

/** the rope and blocks of a freed pulley */
function drawLoose(p, b) {
  const { x, y, R } = p.props,
    v = P.winches(q, w).find((o) => o.part === p.id);
  const A = posOf(`${p.id}:a`),
    B = posOf(`${p.id}:b`);
  const on = (t) => [x + R * Math.cos(t), y + R * Math.sin(t)];
  /** a stretch of rope with some length to spare hangs in a bow */
  const bow = (from, to, spare, side) => {
    const dx = to[0] - from[0],
      dy = to[1] - from[1],
      l = Math.hypot(dx, dy) || 1e-6,
      h = Math.min(0.6, (2 * Math.sqrt(spare * l)) / Math.PI);
    return Array.from({ length: 17 }, (_, i) => {
      const u = i / 16,
        k = h * Math.sin(Math.PI * u);
      return [
        from[0] + dx * u + (side * k * -dy) / l,
        from[1] + dy * u + (side * k * dx) / l,
      ];
    });
  };
  const edge = (c, m, from) => {
    const d = Math.hypot(from[0] - c[0], from[1] - c[1]) || 1,
      r = Math.min(d, E.blockSize(m) / 2);
    return [
      c[0] + ((from[0] - c[0]) * r) / d,
      c[1] + ((from[1] - c[1]) * r) / d,
    ];
  };
  let rope;
  if (v.on) {
    const Ta = on(v.ta),
      Tb = on(v.tb),
      arc = Array.from({ length: 25 }, (_, i) =>
        on(v.ta + ((v.tb - v.ta) * i) / 24)
      );
    rope = [
      ...bow(edge(A, p.props.m1, Ta), Ta, v.slack / 2, 1),
      ...arc,
      ...bow(Tb, edge(B, p.props.m2, Tb), v.slack / 2, 1),
    ];
  } else {
    const [L, Rr] = A[0] < B[0] ? [A, B] : [B, A];
    rope = bow(
      edge(L, L === A ? p.props.m1 : p.props.m2, Rr),
      edge(Rr, Rr === A ? p.props.m1 : p.props.m2, L),
      v.slack,
      -1
    );
  }
  const G = groundY();
  if (G !== undefined) rope = rope.map(([a, c]) => [a, Math.max(c, G + 0.015)]); // it lies there
  b.ex.push(poly(`mb-rope-${p.id}`, rope, { lineWidth: 1.6 }));
}
