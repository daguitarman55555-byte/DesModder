/*
 * What things are made of, on the page (matter.ts holds the numbers and the
 * formulas). Three things happen here:
 *   a hard enough hit breaks glass, ice or stone, and the pieces fly on;
 *   a liquid joins the bare wires that stand in it, or that it falls on;
 *   bars, burners and wound coils show their heat and their field.
 */
const MT = MechEngine.Matter,
  STUFF = MT.MATERIALS;

// ---------------------------------------------------------------- breaking
/** the pieces, and where the energy of the broken body went (J) */
const debris = { list: [], heat: 0, crack: 0, gone: [], born: 0, note: null };
const MOST = 160; // pieces in the air at once
const clearDebris = () => (
  typeof Blasts !== "undefined" && Blasts.stop(),
  window.Holes?.stop(),
  Object.assign(debris, { list: [], heat: 0, crack: 0, born: 0, note: null })
);
/** a mass set by what it is made of and how big it is */
function weigh(p) {
  if (p.mat && p.props.R && p.props.m !== undefined)
    p.props.m = +MT.ballMass(STUFF[p.mat], p.props.R).toPrecision(6);
}
const roundness = (p) =>
  p.type === "ball" ? p.props.R : MT.ballRadius(STUFF[p.mat], p.props.m);
/** the greatest speed a part survives against another material */
function limitOf(p, against, m) {
  const R = roundness(p);
  return MT.breakSpeed(STUFF[p.mat], STUFF[against], 2 * R, m, R);
}
const matOf = (id) => byId(id)?.mat ?? "concrete";
/** after each step: has anything just been hit harder than it can take? */
function breakCheck() {
  for (const s of sys.fragile) {
    const v = s.hit?.v;
    if (!v || s.hit.seen) continue;
    s.hit.seen = true;
    for (const [id, other] of [
      [s.part, s.other],
      [s.other, s.part],
    ]) {
      const p = byId(id);
      // the ground is taken as endless: it chips nothing off
      if (!p?.mat || p.type === "ground" || !STUFF[p.mat].st) continue;
      const vc = limitOf(p, matOf(other), s.m);
      if (v <= vc) continue;
      shatter(p, s, id === s.part ? other : s.part, v, vc);
      breakCheck(); // others may have landed in the same instant
      return true;
    }
  }
  return false;
}
function findFragile() {
  sys.fragile = sys.contacts.filter((s) =>
    [s.part, s.other].some((id) => {
      const p = byId(id);
      return p && p.type !== "ground" && STUFF[p.mat]?.st;
    })
  );
}
/** cuts a polygon by the half-plane nearer to a than to b */
function nearerPart(poly, a, b) {
  const nx = b[0] - a[0],
    ny = b[1] - a[1],
    c = (b[0] ** 2 + b[1] ** 2 - a[0] ** 2 - a[1] ** 2) / 2,
    side = (p) => nx * p[0] + ny * p[1] - c,
    out = [];
  poly.forEach((p, i) => {
    const o = poly[(i + 1) % poly.length],
      s = side(p),
      u = side(o);
    if (s <= 0) out.push(p);
    if (s * u < 0) {
      const k = s / (s - u);
      out.push([p[0] + k * (o[0] - p[0]), p[1] + k * (o[1] - p[1])]);
    }
  });
  return out;
}
const areaOf = (poly) => {
  let A = 0,
    x = 0,
    y = 0;
  poly.forEach((p, i) => {
    const o = poly[(i + 1) % poly.length],
      c = p[0] * o[1] - o[0] * p[1];
    A += c / 2;
    x += ((p[0] + o[0]) * c) / 6;
    y += ((p[1] + o[1]) * c) / 6;
  });
  return [A, x / A, y / A];
};
/** a flat outline broken into about n cells (Voronoi, seeds at random) */
function crackUp(poly, n) {
  const xs = poly.map((p) => p[0]),
    ys = poly.map((p) => p[1]),
    [x0, x1, y0, y1] = [
      Math.min(...xs),
      Math.max(...xs),
      Math.min(...ys),
      Math.max(...ys),
    ];
  const within = (x, y) =>
    poly.every((p, i) => {
      const o = poly[(i + 1) % poly.length];
      return (o[0] - p[0]) * (y - p[1]) - (o[1] - p[1]) * (x - p[0]) >= 0;
    });
  const seeds = [];
  for (let k = 0; seeds.length < n && k < 60 * n; k++) {
    const x = x0 + Math.random() * (x1 - x0),
      y = y0 + Math.random() * (y1 - y0);
    if (within(x, y)) seeds.push([x, y]);
  }
  return seeds
    .map((a) => {
      let c = poly;
      for (const b of seeds)
        if (b !== a && c.length > 2) c = nearerPart(c, a, b);
      return c;
    })
    .filter((c) => c.length > 2 && areaOf(c)[0] > 1e-9);
}
/** makes the pieces of one body; `spare` joules throw them apart */
function pieces(outline, n, m, v, mat, spare, deep) {
  const cells = crackUp(outline, n).map((poly) => {
      const [A, x, y] = areaOf(poly);
      return { poly, A, x, y };
    }),
    all = cells.reduce((s, c) => s + c.A, 0),
    cx = cells.reduce((s, c) => s + c.A * c.x, 0) / all,
    cy = cells.reduce((s, c) => s + c.A * c.y, 0) / all;
  // outward in step with the distance, so together they carry no momentum
  const spread = cells.reduce(
      (s, c) => s + (0.5 * m * c.A * ((c.x - cx) ** 2 + (c.y - cy) ** 2)) / all,
      0
    ),
    k = spread > 0 ? Math.sqrt(Math.max(0, spare) / spread) : 0;
  return cells.map((c) => {
    const r = Math.sqrt(c.A / Math.PI),
      kg = (m * c.A) / all;
    return {
      mat,
      m: kg,
      r,
      deep,
      I: 0.5 * kg * r * r,
      poly: c.poly.map((p) => [p[0] - c.x, p[1] - c.y]),
      x: c.x,
      y: c.y,
      vx: v[0] + k * (c.x - cx),
      vy: v[1] + k * (c.y - cy),
      a: 0,
      om: 0,
    };
  });
}
/**
 * A body breaks at the moment its squeeze reaches the force it can stand. Up
 * to then the hit has taken ½mv_c² out of the motion, so what is left of the
 * closing speed is √(v² − v_c²). The stored energy opens the cracks and
 * throws the pieces.
 */
function shatter(p, s, other, v, vc) {
  const mat = STUFF[p.mat],
    R = roundness(p),
    d = 2 * R,
    m = p.props.m,
    before = energyNow();
  let [nx, ny] = s.hit.n; // towards s.part, or towards s.other for a pair
  if (s.box) {
    const chi = chiOf(s.other);
    [nx, ny] = [
      nx * Math.cos(chi) - ny * Math.sin(chi),
      nx * Math.sin(chi) + ny * Math.cos(chi),
    ];
  }
  const free = !s.box && !s.n && s.other && !s.other.includes(":"),
    pair = free && byId(s.other)?.type !== "pulley",
    toward = pair ? s.other : s.part, // the end the normal points to
    sign = toward === p.id ? 1 : -1;
  const at = posOf(p.id),
    vel = kinematics(p.id).v.map((f) => f(q, w, Z, P.p)),
    held = posOf(other)
      ? kinematics(other).v.map((f) => f(q, w, Z, P.p))
      : [0, 0],
    // the squeeze has begun within this step: count from the speed now, and
    // what the contact holds, ½mω²p²
    closing = -sign * ((vel[0] - held[0]) * nx + (vel[1] - held[1]) * ny),
    J =
      s.m *
      (closing -
        Math.sqrt(
          Math.max(0, closing ** 2 + (E.OMEGA * s.hit.p) ** 2 - vc * vc)
        )),
    stored = 0.5 * s.m * vc * vc;
  if (posOf(other)) blow(pushOn(other, -sign * J * nx, -sign * J * ny, 1));
  const now = [vel[0] + (sign * J * nx) / m, vel[1] + (sign * J * ny) / m];
  // Grady's size at this speed; opening the cracks may take all that is stored
  const G = MT.crackEnergy(mat);
  let size = MT.pieceSize(mat, d, v);
  if (G * MT.crackArea(d, size) > stored)
    size = 1 / (1 / d + stored / (G * 3 * (Math.PI / 6) * d ** 3));
  const crack = G * MT.crackArea(d, size),
    drawn = E.bobSize(p),
    n = Math.max(3, Math.min(70, Math.round((d / size) ** 2)));
  const disk = Array.from({ length: 28 }, (_, i) => {
    const a = (2 * Math.PI * i) / 28;
    return [at[0] + drawn * Math.cos(a), at[1] + drawn * Math.sin(a)];
  });
  const born = pieces(disk, n, m, now, p.mat, stored - crack, d);
  debris.crack += crack;
  debris.note = `${mat.name} broke at ${v.toFixed(1)} m/s; it stands ${vc.toFixed(1)} m/s here. About ${Math.round((d / size) ** 3)} pieces of ${(100 * size).toFixed(1)} cm.`;
  // the body goes, and what hung from it hangs on
  saveState();
  const heldUp = parts.some(
    (x) => String(x.parent).split(":")[0] === p.id && x.type !== "charge"
  );
  if (heldUp || (p.type === "rod" && p.props.mr > 0)) {
    debris.gone.push({ p, m });
    p.props.m = 0;
  } else {
    const lost = new Set([p.id]);
    for (const x of parts)
      if (
        x.parent === p.id ||
        x.other === p.id ||
        (x.path ?? []).some((k) => k.id === p.id)
      )
        lost.add(x.id);
    parts.forEach((x, i) => lost.has(x.id) && debris.gone.push({ p: x, i }));
    parts = parts.filter((x) => !lost.has(x.id));
    if (lost.has(selected)) selected = null;
  }
  makeRoom(born.length);
  debris.list.push(...born);
  debris.born += born.length;
  const zero = E0;
  swapSystem();
  E0 = zero;
  Win += energyNow() - before; // it left with the pieces
  modesInfo = findModes();
  renderPanel();
  toast(debris.note);
}
/** the oldest pieces lying still make way */
function makeRoom(n) {
  while (debris.list.length + n > MOST) {
    let k = debris.list.findIndex((d) => d.vx ** 2 + d.vy ** 2 < 0.01);
    if (k < 0) k = 0;
    const [d] = debris.list.splice(k, 1);
    debris.heat +=
      0.5 * d.m * (d.vx ** 2 + d.vy ** 2) +
      0.5 * d.I * d.om ** 2 +
      d.m * g * d.y;
  }
}
/** what was broken is whole again */
function mendAll() {
  const any = debris.gone.length > 0;
  for (const { p, m, i } of debris.gone.reverse())
    if (m !== undefined) p.props.m = m;
    else if (!byId(p.id)) parts.splice(Math.min(i, parts.length), 0, p);
  debris.gone = [];
  clearDebris();
  return any;
}
/** boxes and circles the pieces can meet, with their speed and turning */
function solids() {
  const out = [];
  for (const p of parts) {
    const own = (id, more) => {
      const at = posOf(id),
        K = kinematics(id);
      if (!at || !K) return;
      const v = K.v.map((f) => f(q, w, Z, P.p)),
        chi = more.box ? chiOf(p.id) : 0,
        turns = more.box ? (sys.frameAngle.get(p.id) ?? []) : [],
        rate = turns.reduce((a, i) => a + w[i], 0);
      out.push({
        id,
        mat: p.mat ?? "steel",
        x: at[0],
        y: at[1],
        v,
        chi,
        rate,
        turns,
        J: [0, 0, 0],
        ...more,
      });
    };
    if ((isBob(p) || p.type === "ball") && p.props.m > 0)
      own(p.id, { r: E.bobSize(p), m: p.props.m });
    // a ball turns where it is rubbed
    if (p.type === "ball" && p.props.m > 0) {
      const i = coordIndex(p.id, "turn"),
        b = out.at(-1);
      if (i >= 0 && b?.id === p.id)
        Object.assign(b, { turns: [i], chi: q[i], rate: w[i] });
    } else if (p.type === "cart")
      own(p.id, { box: [p.props.w / 2, p.props.h / 2] });
    else if (p.type === "slider") {
      const hw = p.props.bw ?? 0.22 + 0.08 * Math.sqrt(p.props.m);
      own(p.id, { box: [hw, p.props.bh ?? hw * 0.75] });
    } else if (p.type === "pulley")
      for (const [k, m] of [
        ["a", p.props.m1],
        ["b", p.props.m2],
      ])
        own(`${p.id}:${k}`, { box: [E.blockSize(m) / 2, E.blockSize(m) / 2] });
  }
  return out;
}
/** the generalized impulse of a push (jx, jy) on a body and a twist about its point */
function pushAll(b, jx, jy, twist) {
  const f = pushOn(b.id, jx, jy, 1);
  if (b.box) for (const i of b.turns) f[i] += twist;
  return f;
}
/** how a body gives way: the change of its velocity and turning, 3 × 3, per unit
 * of push in x, push in y and twist */
function giveOf(b) {
  const n = sys.coords.length,
    M = new Float64Array(n * n),
    r = new Float64Array(n);
  P.dyn(q, w, M, r);
  const J = [pushAll(b, 1, 0, 0), pushAll(b, 0, 1, 0), pushAll(b, 0, 0, 1)];
  const x = J.map((j) => {
    const A = Array.from({ length: n }, (_, i) =>
        Array.from({ length: n }, (_, k) => M[i * n + k])
      ),
      f = [...j];
    for (const i of sys.locked) {
      for (let k = 0; k < n; k++) A[i][k] = A[k][i] = i === k ? 1 : 0;
      f[i] = 0;
    }
    return E.solve(A, f) ?? f.fill(0);
  });
  const dot = (a, b) => a.reduce((t, v, i) => t + v * b[i], 0);
  return J.map((j) => x.map((y) => dot(j, y)));
}
/** one blow between a piece and the ground (body: null) or a body, at (lx, ly)
 * from the body's own point */
function bounceOff(d, nx, ny, gap, vx, vy, other, body, h, lx = 0, ly = 0) {
  const rx = d.vx - vx,
    ry = d.vy - vy,
    vn = rx * nx + ry * ny;
  if (gap < 0) {
    d.x -= gap * nx;
    d.y -= gap * ny;
    debris.heat += d.m * g * gap * ny; // the lift out is paid from the heat
  }
  if (vn >= 0) return;
  const B = body ? (body.give ??= giveOf(body)) : null,
    // what a push (a, b) there does: [velocity x, y, turning]
    moved = (a, b) =>
      B.map((r) => r[0] * a + r[1] * b + r[2] * (lx * b - ly * a)),
    soft = (a, b) => {
      if (!B) return 0;
      const u = moved(a, b);
      return a * (u[0] - u[2] * ly) + b * (u[1] + u[2] * lx);
    },
    mn = 1 / (1 / d.m + soft(nx, ny)),
    mt = 1 / (3 / d.m + soft(-ny, nx));
  const rest = -vn < 0.15 + 2 * g * h,
    meet = MT.meeting(d.mat, other, mn, d.r),
    e = rest ? 0 : meet.e(-vn),
    Jn = -(1 + e) * mn * vn;
  // the rim's slip; a disk rolls once friction has stopped it
  const slip = -rx * ny + ry * nx - d.om * d.r,
    most = meet.mu * Jn,
    Jt = Math.max(-most, Math.min(most, -slip * mt));
  const energy = () =>
    0.5 * (d.m * (d.vx * d.vx + d.vy * d.vy) + d.I * d.om ** 2);
  const E0 = energy(),
    jx = Jn * nx - Jt * ny,
    jy = Jn * ny + Jt * nx;
  d.vx += jx / d.m;
  d.vy += jy / d.m;
  d.om -= (Jt * d.r) / d.I;
  if (rest) d.om *= 0.96; // corners: a real piece does not roll for ever
  debris.heat += E0 - energy();
  if (B) {
    const u = moved(jx, jy);
    // what the body gains is not heat
    debris.heat += jx * vx + jy * vy - 0.5 * soft(jx, jy);
    body.J[0] -= jx;
    body.J[1] -= jy;
    body.J[2] -= lx * jy - ly * jx;
    body.v[0] -= u[0];
    body.v[1] -= u[1];
    body.rate -= u[2];
  }
  return -vn;
}
/** the pieces fall, bounce, push things and break again */
function stepDebris(dt) {
  if (!debris.list.length || !(dt > 0)) return;
  const G = parts.find((p) => p.type === "ground"),
    floor = G?.props.y,
    under = G ? (G.mat ?? "concrete") : null,
    bowls = parts.filter((p) => p.type === "cart" && p.props.Rb > 0),
    set = env.collide ? solids() : [],
    n = Math.min(24, Math.max(1, Math.ceil(dt * 480))),
    h = dt / n,
    more = [];
  for (let k = 0; k < n; k++) {
    for (const d of debris.list) {
      if (env.air > 0) {
        // the same air as the bodies feel: ½ρC_dA|u|u, C_d ≈ 1 for a shard
        const ux = d.vx - env.wind,
          c = (0.5 * env.air * Math.PI * d.r ** 2 * Math.hypot(ux, d.vy)) / d.m,
          f = 1 / (1 + c * h),
          was = d.vx ** 2 + d.vy ** 2;
        d.vx = env.wind + ux * f;
        d.vy *= f;
        debris.heat += 0.5 * d.m * (was - d.vx ** 2 - d.vy ** 2);
      }
      d.vy -= g * h;
      d.x += d.vx * h;
      d.y += (d.vy + 0.5 * g * h) * h; // exact for a fall
      d.a += d.om * h;
      if (!env.collide) continue;
      if (G && d.y - d.r * 0.8 < floor) {
        const v = bounceOff(
          d,
          0,
          1,
          d.y - d.r * 0.8 - floor,
          0,
          0,
          under,
          null,
          h
        );
        if (v) again(d, v, under, more);
      }
      for (const b of bowls) {
        const dx = b.props.cx - d.x,
          dy = b.props.cy - d.y,
          L = Math.hypot(dx, dy) || 1e-9,
          gap = b.props.Rb - L - 0.8 * d.r;
        // the lower half only; what lies outside its wall stays there
        if (gap >= 0 || gap < -0.5 || dy < 0) continue;
        const v = bounceOff(d, dx / L, dy / L, gap, 0, 0, "steel", null, h);
        if (v) again(d, v, "steel", more);
      }
      for (const b of set) {
        if (more.length && more.at(-1)[0] === d) break; // it is in pieces
        const X = b.x + b.v[0] * k * h,
          Y = b.y + b.v[1] * k * h;
        let dx = d.x - X,
          dy = d.y - Y;
        if (b.r) {
          const L = Math.hypot(dx, dy) || 1e-9,
            gap = L - b.r - 0.8 * d.r;
          if (gap < 0) {
            const v = bounceOff(d, dx / L, dy / L, gap, ...b.v, b.mat, b, h);
            if (v) again(d, v, b.mat, more);
          }
          continue;
        }
        const c = Math.cos(b.chi),
          s = Math.sin(b.chi),
          lx = dx * c + dy * s,
          ly = dy * c - dx * s,
          [hw, hh] = b.box;
        const ox = lx - Math.max(-hw, Math.min(hw, lx)),
          oy = ly - Math.max(-hh, Math.min(hh, ly));
        let ax, ay, gap;
        if (ox || oy) {
          const L = Math.hypot(ox, oy);
          gap = L - 0.8 * d.r;
          [ax, ay] = [ox / L, oy / L];
        } else {
          // inside: out through the nearest face
          const ix = hw - Math.abs(lx),
            iy = hh - Math.abs(ly);
          gap = -Math.min(ix, iy) - 0.8 * d.r;
          [ax, ay] =
            ix < iy ? [Math.sign(lx) || 1, 0] : [0, Math.sign(ly) || 1];
        }
        if (gap >= 0) continue;
        const nx = ax * c - ay * s,
          ny = ax * s + ay * c;
        const v = bounceOff(
          d,
          nx,
          ny,
          gap,
          b.v[0] - b.rate * dy,
          b.v[1] + b.rate * dx,
          b.mat,
          b,
          h,
          dx,
          dy
        );
        if (v) again(d, v, b.mat, more);
      }
    }
    if (more.length) {
      const cut = new Set(more.map((x) => x[0]));
      debris.list = debris.list.filter((d) => !cut.has(d));
      for (const [, list] of more) debris.list.push(...list);
      debris.born += more.reduce((s, x) => s + x[1].length - 1, 0);
      more.length = 0;
    }
    if (env.collide && k % 2 === 0) mingle(debris.list);
  }
  // what the bodies took from the pieces
  const before = energyNow();
  let any = false;
  for (const b of set)
    if (b.J.some((x) => x)) {
      blow(pushAll(b, ...b.J));
      any = true;
    }
  if (any) Win += energyNow() - before;
  if (debris.list.some((d) => d.y < view[2] - 40))
    debris.list = debris.list.filter((d) => d.y > view[2] - 40);
}
/** a piece that lands hard enough breaks too: small ones are stronger */
function again(d, v, other, more) {
  const mat = STUFF[d.mat],
    D = 2 * d.r;
  if (D < 0.03 || debris.list.length + 4 * (more.length + 1) > MOST) return;
  if (more.some((x) => x[0] === d)) return;
  const vc = MT.breakSpeed(mat, STUFF[other], D, d.m, d.r);
  if (v < vc) return;
  const size = MT.pieceSize(mat, D, v),
    n = Math.max(2, Math.min(5, Math.round((D / size) ** 2))),
    c = Math.cos(d.a),
    s = Math.sin(d.a),
    out = d.poly.map(([x, y]) => [d.x + x * c - y * s, d.y + x * s + y * c]);
  const crack = MT.crackEnergy(mat) * MT.crackArea(D, D / Math.sqrt(n));
  if (crack > 0.5 * d.m * vc * vc) return;
  // the blow has already cost more than this: the cracks take their part of it
  const list = pieces(out, n, d.m, [d.vx, d.vy], d.mat, 0, D);
  if (list.length < 2) return;
  debris.crack += crack;
  debris.heat -= crack;
  debris.heat += 0.5 * d.I * d.om ** 2;
  more.push([d, list]);
}
/** the pieces against each other: equal and opposite blows */
function mingle(list) {
  const sorted = [...list].sort((a, b) => a.x - a.r - (b.x - b.r));
  for (let i = 0; i < sorted.length; i++) {
    const a = sorted[i];
    for (let j = i + 1; j < sorted.length; j++) {
      const b = sorted[j];
      if (b.x - b.r > a.x + a.r) break;
      const dx = b.x - a.x,
        dy = b.y - a.y,
        L = Math.hypot(dx, dy),
        gap = L - 0.8 * (a.r + b.r);
      if (gap >= 0 || !L) continue;
      const nx = dx / L,
        ny = dy / L,
        vn = (b.vx - a.vx) * nx + (b.vy - a.vy) * ny,
        mu = (a.m * b.m) / (a.m + b.m),
        part = (0.2 * -gap) / (a.m + b.m);
      a.x -= part * b.m * nx;
      a.y -= part * b.m * ny;
      b.x += part * a.m * nx;
      b.y += part * a.m * ny;
      if (vn >= 0) continue;
      const e = -vn < 0.3 ? 0 : 0.4,
        J = -(1 + e) * mu * vn;
      debris.heat += 0.5 * mu * vn * vn * (1 - e * e);
      a.vx -= (J * nx) / a.m;
      a.vy -= (J * ny) / a.m;
      b.vx += (J * nx) / b.m;
      b.vy += (J * ny) / b.m;
    }
  }
}
function drawDebris(m) {
  octx.strokeStyle = INK;
  for (const d of debris.list) {
    octx.lineWidth = Math.min(1, d.r * m.scale * 0.12);
    const c = Math.cos(d.a),
      s = Math.sin(d.a);
    octx.beginPath();
    d.poly.forEach(([x, y], i) =>
      octx[i ? "lineTo" : "moveTo"](
        ...m.px(d.x + x * c - y * s, d.y + x * s + y * c)
      )
    );
    octx.closePath();
    octx.fillStyle = STUFF[d.mat].tint;
    octx.fill();
    octx.stroke();
  }
}
const debrisEnergy = () =>
  debris.list.reduce(
    (s, d) =>
      s +
      0.5 * d.m * (d.vx ** 2 + d.vy ** 2) +
      0.5 * d.I * d.om ** 2 +
      d.m * g * d.y,
    0
  );

// ---------------------------------------------------------------- the panel
const eqBox = (tex) => {
  const d = document.createElement("div");
  d.className = "eq";
  katex.render(tex, d, { displayMode: true, throwOnError: false });
  return d;
};
/** a menu of materials; `none` names the empty choice */
function stuffMenu(now, keep, none) {
  const el = document.createElement("select");
  if (none) el.append(new Option(none, "", false, !now));
  const shelves = new Map();
  for (const [key, a] of Object.entries(STUFF)) {
    if (!keep(a)) continue;
    if (!shelves.has(a.grp)) {
      const s = document.createElement("optgroup");
      s.label = a.grp;
      shelves.set(a.grp, s);
      el.append(s);
    }
    shelves.get(a.grp).append(new Option(a.name, key, false, key === now));
  }
  return el;
}
const HIT_EQS = [
  [
    "Hertz: how hard two round bodies press when they meet at speed v",
    "F_{\\text{max}}=k\\left(\\frac{5mv^{2}}{4k}\\right)^{3/5},\\qquad k=\\frac{4}{3}E^{*}\\sqrt{R},\\qquad \\frac{1}{E^{*}}=\\frac{1-\\nu_{1}^{2}}{E_{1}}+\\frac{1-\\nu_{2}^{2}}{E_{2}}",
  ],
  [
    "It breaks when the pull inside it passes its strength; a big body holds a worse flaw",
    "\\frac{2.8\\,F_{\\text{max}}}{\\pi d^{2}}>\\sigma_{1}\\left(\\frac{V_{1}}{V}\\right)^{1/10}",
  ],
  [
    "Size of the pieces, and the energy that opens the cracks",
    "s=\\left(\\frac{\\sqrt{20}\\,K_{Ic}\\,d}{\\rho c v}\\right)^{2/3},\\qquad E_{\\text{crack}}=\\frac{K_{Ic}^{2}\\left(1-\\nu^{2}\\right)}{E}\\,A",
  ],
];
const DENT_EQ = [
  "Metals dent instead of breaking. Above the yield speed the bounce weakens slowly with speed",
  "e\\approx 1.18\\left(\\frac{v_{Y}}{v}\\right)^{1/4},\\qquad \\frac{1}{2}mv_{Y}^{2}=\\frac{53R^{3}Y^{5}}{E^{*4}}",
];
function matterControls(p, section) {
  if (!isBob(p) && p.type !== "ball" && p.type !== "ground") return;
  const line = document.createElement("div");
  line.className = "row";
  const el = stuffMenu(
    p.mat,
    (a) => a.kind !== "liquid" && (p.type === "ball" || a.kind !== "gas"),
    p.type === "ground" ? "as typed above" : "ideal: never breaks"
  );
  el.onchange = () => {
    p.mat = el.value || undefined;
    weigh(p);
    edited();
  };
  line.append("made of ", el);
  section.append(line);
  const say = (t) =>
    section.append(
      Object.assign(document.createElement("p"), {
        className: "note",
        textContent: t,
      })
    );
  if (p.type === "ball") {
    const speed = document.createElement("div");
    speed.className = "row";
    for (const [k, name] of [
      ["x", "speed across"],
      ["y", "speed up"],
    ]) {
      const i = coordIndex(p.id, k),
        inp = Object.assign(document.createElement("input"), {
          type: "number",
          step: 0.5,
          value: +w[i].toFixed(3),
        });
      inp.style.width = "64px";
      inp.onchange = () => {
        if (!Number.isFinite(+inp.value)) return;
        w[i] = +inp.value;
        edited();
      };
      const lab = document.createElement("label");
      lab.className = "inline";
      lab.append(name + " ", inp, " m/s ");
      speed.append(lab);
    }
    section.append(speed);
  }
  if (!p.mat) return;
  const a = STUFF[p.mat],
    f = (x) => +x.toPrecision(3);
  say(
    `Measured: density ${a.rho} kg/m³, stiffness ${+a.E.toPrecision(3)} GPa${a.st ? `, tensile strength ${a.st} MPa (1 cm³), toughness ${a.K} MPa√m` : a.Y ? `, yields at ${a.Y} MPa` : ""}, heat conductivity ${a.k} W/(m·K), resistivity ${a.re.toExponential(1)} Ω·m${a.mur ? `, relative permeability ${a.mur}` : ""}.`
  );
  if (p.type === "ground") return;
  const under = parts.find((x) => x.type === "ground")?.mat ?? "concrete",
    vc = limitOf(p, under, p.props.m);
  if (Number.isFinite(vc))
    say(
      `On ${STUFF[under].name.toLowerCase()} it breaks above ${f(vc)} m/s, a fall of ${f((vc * vc) / 2 / Math.max(g, 1e-9))} m.`
    );
  for (const [t, tex] of a.kind === "gas" ? [] : a.st ? HIT_EQS : [DENT_EQ]) {
    say(t);
    section.append(eqBox(tex));
  }
}
/** the ball itself, drawn with the bodies */
function drawBalls(m) {
  const round = [];
  for (const p of parts) {
    if (p.type !== "ball" && !(isBob(p) && p.mat)) continue;
    if (!(p.props.m > 0)) continue;
    const at = posOf(p.id);
    if (!at) continue;
    const [x, y] = m.px(...at),
      r = E.bobSize(p) * m.scale;
    octx.beginPath();
    octx.arc(x, y, r, 0, 7);
    octx.fillStyle = p.mat ? STUFF[p.mat].tint : "#8a8a8a";
    octx.fill();
    octx.strokeStyle = selected === p.id || group.has(p.id) ? SEL : INK;
    octx.lineWidth = 1.8;
    octx.stroke();
    const roll = p.type === "ball" && r > 5 ? coordIndex(p.id, "turn") : -1;
    if (roll >= 0 && !(p.mat && STUFF[p.mat].Br)) {
      // a line across it, so that rolling can be seen
      const c = 0.72 * r * Math.cos(q[roll]),
        s = -0.72 * r * Math.sin(q[roll]);
      octx.globalAlpha = 0.55;
      octx.lineWidth = 1.4;
      octx.beginPath();
      octx.moveTo(x - c, y - s);
      octx.lineTo(x + c, y + s);
      octx.stroke();
      octx.globalAlpha = 1;
    }
    // a magnet shows its north half in red
    if (p.mat && STUFF[p.mat].Br) {
      const i = coordIndex(p.id, p.type === "ball" ? "turn" : "th");
      const a = -q[i];
      octx.beginPath();
      octx.arc(x, y, r - 1, a - Math.PI / 2, a + Math.PI / 2);
      octx.fillStyle = "#c94f4f";
      octx.fill();
      if (r > 11) {
        octx.fillStyle = "#fff";
        octx.font = "bold 11px system-ui";
        octx.textAlign = "center";
        octx.textBaseline = "middle";
        for (const [t, s] of [
          ["N", 1],
          ["S", -1],
        ])
          octx.fillText(
            t,
            x + s * r * 0.5 * Math.cos(a),
            y + s * r * 0.5 * Math.sin(a)
          );
      }
    }
    octx.beginPath();
    octx.arc(x - r * 0.3, y - r * 0.3, r * 0.42, 3.3, 4.6);
    octx.strokeStyle = "rgba(255,255,255,0.75)";
    octx.stroke();
    round.push({
      x,
      y,
      r,
      name: p.mat ? STUFF[p.mat].name : "ball",
      own: selected === p.id,
    });
  }
  if (!layers.labels) return;
  octx.fillStyle = INK;
  octx.font = "12px system-ui";
  octx.textAlign = "left";
  octx.textBaseline = "middle";
  // in a heap a name has no room: it is left out where it would lie on another ball
  for (const b of round) {
    const from = b.x + b.r + 5,
      to = from + octx.measureText(b.name).width;
    if (
      b.own ||
      !round.some(
        (o) =>
          o !== b &&
          Math.abs(o.y - b.y) < o.r + 6 &&
          o.x + o.r > from - 3 &&
          o.x - o.r < to
      )
    )
      octx.fillText(b.name, from, b.y);
  }
}

// ---------------------------------------------------------------- liquids
const isWater = (k) => ["pure", "tap", "sea"].includes(k);
/** a tub: what is in it now, its surface and its conductivity */
function tubOf(c) {
  const p = c.props,
    u = ckt.u,
    W = p.w * u,
    H = p.h * u,
    x0 = c.x - W / 2,
    y0 = c.y - H / 2,
    deep = p.deep / 100;
  c.S ??= {};
  const S = c.S,
    main = p.liquid ?? "tap";
  S.kg ??= { [main]: (p.full / 100) * W * H * deep * STUFF[main].rho };
  S.T ??= 293.15;
  let vol = 0,
    sigma = 0,
    kg = 0;
  for (const [k, m] of Object.entries(S.kg)) {
    const v = m / STUFF[k].rho;
    vol += v;
    kg += m;
    sigma += v / STUFF[k].re; // salt water thinned with fresh
  }
  // it stands higher by what is in it (meet.js)
  const level = Math.min(H, vol && (vol + (S.under ?? 0)) / (W * deep));
  return {
    c,
    S,
    W,
    H,
    x0,
    y0,
    deep,
    kg,
    level,
    main,
    top: y0 + level,
    // water gains about 2 % a kelvin
    sigma:
      (vol ? sigma / vol : 0) * (isWater(main) ? 1 + 0.02 * (S.T - 293.15) : 1),
  };
}
/** joules into (or out of) a tub: first it warms; at its boiling point the rest makes steam */
function warmTub(B, J) {
  const S = B.S,
    a = STUFF[B.main],
    C = B.kg * a.c;
  if (!(C > 0)) return;
  S.T += J / C;
  // under less air it boils sooner
  const [Tb, L] =
    STUFF[env.fill]?.kind === "liquid"
      ? [a.Tm, a.Lf ?? Infinity]
      : MT.boiling(B.main, Room.press());
  S.boils = Tb;
  if (!(S.T > Tb)) return;
  const gone = B.kg * -Math.expm1((-(S.T - Tb) * a.c) / L);
  S.T = Tb;
  // what is left keeps its mixture (in truth the salt stays behind, and sea water grows saltier)
  for (const k in S.kg) S.kg[k] *= 1 - gone / B.kg;
  B.kg -= gone;
  S.steam = (S.steam ?? 0) + gone;
  Phases.steam(B.c, B.main, gone, B.x0, B.x0 + B.W, B.top);
}
const FIELDCACHE = new Map();
/** bare pins under the surface of each tub, as grid points of its liquid */
function wetPins() {
  const out = [];
  for (const c of ckt.comps) {
    if (c.type !== "tub") continue;
    const B = tubOf(c),
      h = ckt.u / 4,
      nx = Math.round(B.W / h) + 1,
      ny = Math.floor(B.level / h + 1e-6) + 1,
      pins = [],
      used = new Set();
    if (ny < 3) continue;
    for (const o of ckt.comps) {
      if (["label", "tub", "tap"].includes(o.type) || Circuit.HEAT.has(o.type))
        continue;
      Circuit.pinsOf(o).forEach((_, k) => {
        const [x, y] = pinAt(o, k);
        let i = Math.round((x - B.x0) / h);
        const j = Math.round((y - B.y0) / h);
        if (i < 0 || j < 0 || i >= nx || j >= ny) return;
        i = Math.max(1, Math.min(nx - 2, i));
        const J = Math.max(1, Math.min(ny - 2, j));
        while (used.has(J * nx + i) && i < nx - 2) i++;
        used.add(J * nx + i);
        pins.push({ id: o.id, k, i, j: J, x, y });
      });
    }
    if (pins.length < 2) continue;
    out.push({ c, B, h, nx, ny, pins });
  }
  return out;
}
const soakKey = (T) =>
  T.map(
    (t) =>
      `${t.c.id}:${t.nx}:${t.ny}:${t.c.props.a}:${t.c.props.deep}:${t.B.main}:` +
      t.pins.map((p) => `${p.id}.${p.k}@${p.i},${p.j}`).join(" ")
  ).join("|") + ckt.comps.filter((c) => c.wet).map((c) => c.id);
/** the parts a liquid adds to the circuit, and the wires that join them on */
function soak() {
  const out = { comps: [], wires: [], at: new Map(), tubs: [], films: [] };
  const join = (pin, id, k) => {
    out.wires.push([
      [pin.id, pin.k],
      [id, k],
    ]);
  };
  const hold = (pin, c, sign) => {
    const key = `${pin.id}.${pin.k}`;
    if (!out.at.has(key)) out.at.set(key, []);
    out.at.get(key).push([c, sign]);
  };
  /** wires in a liquid: every pair joined, each behind its own electrode */
  const web = (tag, pins, G, ions, area) => {
    const links = [];
    if (ions)
      pins.forEach((p, n) => {
        p.cell = {
          id: `~${tag}.${n}`,
          type: "cell",
          props: { i0: 4.5e-7 * area },
        };
        out.comps.push(p.cell);
        join(p, p.cell.id, 0);
        hold(p, p.cell, 1);
      });
    for (let a = 0; a < pins.length; a++)
      for (let b = a + 1; b < pins.length; b++) {
        const f = {
          id: `~${tag}.${a}-${b}`,
          type: "film",
          props: { G: Math.max(1e-15, G(a, b)) },
          pair: [a, b],
        };
        out.comps.push(f);
        links.push(f);
        if (ions)
          out.wires.push(
            [
              [pins[a].cell.id, 1],
              [f.id, 0],
            ],
            [
              [pins[b].cell.id, 1],
              [f.id, 1],
            ]
          );
        else {
          join(pins[a], f.id, 0);
          join(pins[b], f.id, 1);
          hold(pins[a], f, 1);
          hold(pins[b], f, -1);
        }
      }
    return links;
  };
  for (const t of wetPins()) {
    const a = t.c.props.a / 1000,
      key = `${t.nx},${t.ny},${a},` + t.pins.map((p) => [p.i, p.j]).join(";");
    if (!FIELDCACHE.has(key)) {
      if (FIELDCACHE.size > 12) FIELDCACHE.clear();
      FIELDCACHE.set(
        key,
        MT.bath(
          t.nx,
          t.ny,
          t.h,
          t.pins.map((p) => [p.i, p.j]),
          a
        )
      );
    }
    t.net = FIELDCACHE.get(key);
    t.G = (i, j) => t.net.g[i][j] * t.B.sigma * t.B.deep;
    t.sigma = t.B.sigma;
    t.links = web(
      t.c.id,
      t.pins,
      t.G,
      isWater(t.B.main),
      2 * Math.PI * a * t.B.deep
    );
    out.tubs.push(t);
  }
  // a film left by falling water: m kilograms spread between pins d apart
  for (const c of ckt.comps) {
    if (!c.wet) continue;
    const pins = Circuit.pinsOf(c).map((_, k) => {
      const [x, y] = pinAt(c, k);
      return { id: c.id, k, x, y };
    });
    if (pins.length < 2) continue;
    const G = (a, b) => {
      const d2 = (pins[a].x - pins[b].x) ** 2 + (pins[a].y - pins[b].y) ** 2,
        s = STUFF[c.wet.of];
      return c.wet.kg / (s.rho * s.re * d2);
    };
    // an oil film insulates, and mercury rolls off
    if (!isWater(c.wet.of)) continue;
    out.films.push({ c, G, links: web(c.id + "w", pins, G, true, 1e-3) });
  }
  ckt.soakKey = soakKey(out.tubs.length ? out.tubs : wetPins());
  return (ckt.soak = out);
}
/** drops that fall into a tub fill it; drops that hit a part wet it */
function catchDrops() {
  const tubs = ckt.comps
    .filter((c) => c.type === "tub")
    .map((c) => [c, tubOf(c)]);
  const spilt = [];
  // what a drop can wet, and how far from its middle it reaches: most drops are nowhere near most parts
  const dry = [];
  for (const c of ckt.comps) {
    if (
      c.type === "tub" ||
      c.type === "tap" ||
      Hydro.has(c) ||
      c.type === "turbine" ||
      c.type === "label" ||
      c.type.startsWith("lev") ||
      Circuit.pinsOf(c).length < 2
    )
      continue;
    const [hx, hy] = sizeOf(c),
      most = 4 * hx * hy * ckt.u ** 2; // a millimetre of water stays on
    if (c.wet?.kg >= most) continue;
    const plain = !(
      Optics.has(c) ||
      Frames.has(c) ||
      Robots.has(c) ||
      Vacuum.isPart(c)
    );
    dry.push([c, most, plain ? Math.hypot(hx, hy) * ckt.u : Infinity]);
  }
  const take = (list) => {
    if (!list?.length) return;
    for (const d of list) {
      if (d.dead) continue;
      for (const [c, B] of tubs) {
        const of = d.of ?? "tap",
          rim = B.y0 + B.H,
          mixes = of === B.main || (isWater(of) && isWater(B.main)),
          edge = mixes ? B.top : rim;
        if (
          d.x < B.x0 ||
          d.x > B.x0 + B.W ||
          d.y > edge ||
          d.y + 0.05 - Math.min(0, d.vy) * (ckt.dt ?? 0) < B.y0
        )
          continue;
        const over = () => {
          c.S.side = -(c.S.side ?? 1);
          return {
            x: B.x0 + B.W / 2 + c.S.side * (B.W / 2 + 0.02),
            y: rim,
            vx: 0.25 * c.S.side,
            vy: 0,
          };
        };
        if (!mixes) {
          Object.assign(d, over()); // it stays apart, and runs off the rim
          break;
        }
        // it brings its own heat along: water from a tap or a pipe is at 20 °C
        const c1 = STUFF[of].c * d.kg,
          c2 = STUFF[B.main].c * B.kg;
        if (c1 + c2 > 0)
          c.S.T = (c2 * c.S.T + c1 * (d.T ?? 293.15)) / (c1 + c2);
        c.S.kg[of] = (c.S.kg[of] ?? 0) + d.kg;
        B.kg += d.kg;
        if (B.level > B.H - 1e-3) {
          // full: as much of the mixture leaves over the rim
          const keep = 1 - d.kg / B.kg;
          for (const k in c.S.kg) c.S.kg[k] *= keep;
          spilt.push({ ...d, ...over(), of: B.main, T: c.S.T, age: 0 });
        }
        d.dead = true;
        break;
      }
      if (d.dead) continue;
      for (const [c, most, reach] of dry) {
        if (
          Math.abs(d.x - c.x) > reach ||
          Math.abs(d.y - c.y) > reach ||
          !inside(c, [d.x, d.y])
        )
          continue;
        // the rest runs off
        const W = (c.wet ??= { kg: 0, of: d.of ?? "tap" });
        if (W.kg >= most) continue;
        W.kg += d.kg;
        W.of = STUFF[d.of ?? "tap"].re < STUFF[W.of].re ? d.of : W.of;
        d.dead = true;
        break;
      }
    }
  };
  take(ckt.drops);
  if (ckt.drops.some((d) => d.dead))
    ckt.drops = ckt.drops.filter((d) => !d.dead);
  for (const p of parts)
    if (p.water?.drops?.length) {
      take(p.water.drops);
      p.water.drops = p.water.drops.filter((d) => !d.dead);
    }
  ckt.drops.push(...spilt);
}
let soakWait = 0;
function stepLiquids(dt) {
  if (!ckt.comps.length || ckt.path.length) return;
  const any = ckt.comps.some((c) => c.type === "tub");
  if (any || ckt.drops.length || parts.some((p) => p.water?.drops?.length))
    catchDrops();
  if (!any && !ckt.comps.some((c) => c.wet) && !ckt.soak?.comps.length) return;
  soakWait -= dt;
  const T = wetPins(),
    B = ckt.board;
  if (soakWait <= 0 && soakKey(T) !== ckt.soakKey) {
    soakWait = 0.25;
    rewire();
    return;
  }
  // same wires in the same liquid: only how well it conducts has moved
  let moved = false;
  const set = (f, G) => {
    if (Math.abs(f.props.G - G) > 0.005 * f.props.G) {
      f.props.G = Math.max(1e-15, G);
      moved = true;
    }
  };
  for (const t of ckt.soak?.tubs ?? []) {
    t.B = tubOf(t.c);
    let W = 0;
    for (const f of t.links) {
      set(f, t.G(...f.pair));
      if (B && f.n) W += f.props.G * B.v(f) ** 2;
    }
    let I = 0;
    for (const p of t.pins)
      if (p.cell?.n && B) {
        const i = B.current(p.cell);
        I += Math.abs(i) / 2;
        // the electrode's own heat; 1.23 V of it goes into the gases
        W += Math.max(0, Math.abs(i * B.v(p.cell)) - 0.615 * Math.abs(i));
      }
    t.c.S.I = I;
    t.c.S.W = W;
    // hydrogen: one molecule for two electrons
    t.c.S.gas = (t.c.S.gas ?? 0) + (I * dt) / (2 * 96485.33212);
    warmTub(t.B, W * dt);
  }
  for (const f of ckt.soak?.films ?? [])
    for (const l of f.links) set(l, f.G(...l.pair));
  if (moved && B) for (const I of B.solved) I.dirty = true;
}
/** current that leaves a pin into the liquid round it */
const leakAt = (id, k) => {
  let i = 0;
  for (const [c, sign] of ckt.soak?.at.get(`${id}.${k}`) ?? [])
    if (c.n) i += sign * ckt.board.current(c);
  return i;
};
/** φ on the liquid's grid, from the current that enters at each wire */
function potential(t) {
  const n = t.nx * t.ny,
    f = (t.phi ??= new Float64Array(n));
  f.fill(0);
  let most = 0;
  t.pins.forEach((p, k) => {
    const i = leakAt(p.id, p.k);
    p.I = i;
    most = Math.max(most, Math.abs(i));
    if (!k) return;
    const M = t.net.maps[k - 1];
    for (let j = 0; j < n; j++) f[j] += i * M[j];
  });
  t.most = most;
  return f;
}
function drawTubs(m, dt) {
  for (const c of ckt.comps) {
    if (c.type !== "tub") continue;
    const B = tubOf(c),
      a = m.px(B.x0, B.top),
      b = m.px(B.x0 + B.W, B.y0),
      hot = Math.min(1, Math.max(0, (B.S.T - 293) / 80));
    octx.fillStyle = STUFF[B.main].tint;
    octx.globalAlpha = 0.5;
    octx.fillRect(a[0], a[1], b[0] - a[0], b[1] - a[1]);
    if (hot) {
      octx.fillStyle = "#e06a3b";
      octx.globalAlpha = 0.35 * hot;
      octx.fillRect(a[0], a[1], b[0] - a[0], b[1] - a[1]);
    }
    octx.globalAlpha = 1;
    const t = ckt.soak?.tubs.find((x) => x.c === c);
    if (t && ckt.board) drawIons(m, t, dt);
    const lip = m.px(B.x0, B.y0 + B.H);
    octx.strokeStyle = ckt.sel.has(c.id) ? SEL : INK;
    octx.lineWidth = 2.4;
    octx.beginPath();
    octx.moveTo(lip[0], lip[1]);
    octx.lineTo(a[0], b[1]);
    octx.lineTo(b[0], b[1]);
    octx.lineTo(b[0], lip[1]);
    octx.stroke();
    octx.lineWidth = 1;
    octx.beginPath();
    octx.moveTo(...a);
    octx.lineTo(b[0], a[1]);
    octx.stroke();
    if (layers.labels) {
      octx.fillStyle = "#4a5568";
      octx.font = "12px system-ui";
      octx.textAlign = "left";
      octx.textBaseline = "alphabetic";
      const s = B.S,
        now = s.I > 1e-6 ? `, ${short(s.I, "A")} through it` : "";
      octx.fillText(STUFF[B.main].name + now, a[0] + 6, a[1] + 15);
    }
  }
}
/** the current in the liquid: markers along −∇φ, and gas at the wires */
function drawIons(m, t, dt) {
  const f = potential(t),
    S = t.c.S,
    { nx, ny, h, B } = t;
  t.dots ??= [];
  if (!(t.most > 1e-7)) {
    t.dots.length = 0;
    return;
  }
  const slope = (x, y) => {
    const u = Math.max(0, Math.min(nx - 1.001, (x - B.x0) / h)),
      v = Math.max(0, Math.min(ny - 1.001, (y - B.y0) / h)),
      i = Math.floor(u),
      j = Math.floor(v),
      a = u - i,
      b = v - j,
      p = j * nx + i;
    const [A, Bb, C, D] = [f[p], f[p + 1], f[p + nx], f[p + nx + 1]];
    return [
      -((Bb - A) * (1 - b) + (D - C) * b),
      -((C - A) * (1 - a) + (D - Bb) * a),
    ];
  };
  if (layers.current) {
    const want = Math.min(110, 20 + 22 * Math.asinh(30 * t.most));
    const into = t.pins.filter((p) => p.I > 0.02 * t.most);
    for (let k = 0; k < 4 && t.dots.length < want && into.length; k++) {
      // born at the wires in step with the current each gives
      let r = Math.random() * into.reduce((s, p) => s + p.I, 0);
      const p = into.find((x) => (r -= x.I) <= 0) ?? into[0],
        a = 2 * Math.PI * Math.random();
      t.dots.push([
        B.x0 + (p.i + 0.6 * Math.cos(a)) * h,
        B.y0 + (p.j + 0.6 * Math.sin(a)) * h,
        0,
      ]);
    }
    octx.fillStyle = CHARGE;
    t.dots = t.dots.filter((d) => {
      const [gx, gy] = slope(d[0], d[1]),
        s = Math.hypot(gx, gy) || 1,
        go = dt * 0.8;
      d[0] += (go * gx) / s;
      d[1] += (go * gy) / s;
      d[2] += dt;
      const end = t.pins.some(
        (p) =>
          p.I < 0 &&
          Math.hypot(d[0] - B.x0 - p.i * h, d[1] - B.y0 - p.j * h) < 0.5 * h
      );
      if (end || d[2] > 12) return false;
      const [x, y] = m.px(d[0], d[1]);
      octx.fillRect(x - 1.6, y - 1.6, 3.2, 3.2);
      return true;
    });
  }
  // hydrogen leaves where the current comes out, twice the oxygen's volume
  if (!t.pins[0].cell) return;
  S.bub ??= [];
  for (const p of t.pins)
    if (
      Math.abs(p.I) > 1e-4 &&
      Math.random() <
        dt * 14 * Math.min(1, Math.abs(p.I) * 4) * (p.I < 0 ? 2 : 1)
    )
      S.bub.push([
        p.x + (Math.random() - 0.5) * 0.06,
        p.y,
        0.01 + 0.012 * Math.random(),
      ]);
  octx.strokeStyle = "rgba(255,255,255,0.95)";
  octx.lineWidth = 1.2;
  S.bub = S.bub.filter((b) => {
    b[1] += dt * 0.45;
    b[0] += (Math.random() - 0.5) * 0.01;
    if (b[1] > B.top) return false;
    const [x, y] = m.px(b[0], b[1]);
    octx.beginPath();
    octx.arc(x, y, Math.max(1.3, b[2] * m.scale), 0, 7);
    octx.stroke();
    return true;
  });
}

// ---------------------------------------------------------------- fields of parts
/** lines of a coil of this shape, in units of its half length; kept once made */
const coilShapes = new Map();
function coilLines(ratio) {
  const key = ratio.toFixed(2);
  if (coilShapes.has(key)) return coilShapes.get(key);
  const R = ratio,
    loops = 28,
    field = (x, y) => {
      // the coil's axis runs along x: turn the level loop on its side
      const out = [0, 0, 0];
      for (let i = 0; i < loops; i++)
        Lev.loop(out, [y, 0, x], 0, -1 + (2 * (i + 0.5)) / loops, R, 1);
      return [out[2], out[0]];
    };
  const lines = [];
  for (const y0 of [0, 0.35, 0.65, 0.9].flatMap((v) => (v ? [v, -v] : [v]))) {
    const one = (dir) => {
      let x = 0,
        y = y0 * R;
      const L = [[x, y, Math.hypot(...field(x, y))]];
      for (let i = 0; i < 400; i++) {
        const a = field(x, y),
          s = Math.hypot(...a),
          mx = x + (dir * 0.03 * a[0]) / s,
          my = y + (dir * 0.03 * a[1]) / s,
          b = field(mx, my),
          t = Math.hypot(...b);
        x += (dir * 0.06 * b[0]) / t;
        y += (dir * 0.06 * b[1]) / t;
        L.push([x, y, t]);
        if (Math.abs(x) > 3 || Math.abs(y) > 2.4) break;
        if (i > 20 && Math.abs(x) < 0.05 && Math.abs(y) > R) break;
      }
      return L;
    };
    lines.push([...one(-1).reverse(), ...one(1).slice(1)]);
  }
  coilShapes.set(key, lines);
  return lines;
}
/** a coil's own field and a capacitor's, faint until they are strong */
function drawPartFields(m, k) {
  if (!ckt.board || k < 6 || show) return;
  const pre = prefix();
  for (const c of sheet().comps) {
    const isCoil = ["coil", "inductor", "relay"].includes(c.type);
    if (!isCoil && c.type !== "capacitor") continue;
    const b = ckt.at.get(pre + c.id);
    if (!b?.n) continue;
    const [X, Y] = m.px(c.x, c.y),
      [a, d] = TURN[(c.r ?? 0) % 4];
    octx.save();
    octx.transform(a * k, -d * k, -d * k, -a * k, X, Y);
    // the field's short arrows, at the size they have on the glass
    const small = (lines, rgb, alpha, way) => {
      const M = octx.getTransform(),
        z = Math.hypot(M.a, M.b) / k;
      octx.setTransform(z, 0, 0, z, 0, 0);
      const px = lines.map((L) =>
        L.map(([x, y, f]) => [
          (M.a * x + M.c * y + M.e) / z,
          (M.b * x + M.d * y + M.f) / z,
          f,
        ])
      );
      arrowsAlong(octx, px, rgb, alpha, Math.max(1, Math.min(3, 0.1 * k)), way);
      octx.setTransform(M);
    };
    if (isCoil && layers.B) {
      const i = b.S.y ?? 0,
        // how strong, against a field most coils reach
        s = Math.min(1, Math.sqrt(0.5 * b.props.L * i * i) * 6);
      if (s > 0.02) {
        if (c.type === "relay") octx.translate(-1, 0);
        const ratio = c.type === "coil" ? c.props.d / c.props.l : 0.33;
        small(
          coilLines(Math.max(0.15, Math.min(1.2, ratio))).map((L) =>
            L.map(([x, y, f]) => [1.2 * x, 1.2 * y, f])
          ),
          B_BLUE,
          0.25 + 0.7 * s,
          Math.sign(i)
        );
      }
    }
    if (c.type === "capacitor" && layers.E) {
      const v = ckt.board.v(b),
        s = Math.min(1, Math.abs(v) / 5);
      if (s > 0.02) {
        small(
          [-0.55, -0.18, 0.18, 0.55].map((y) => [
            [-0.2, y],
            [0.2, y],
          ]),
          E_RED,
          0.25 + 0.7 * s,
          Math.sign(v)
        );
      }
    }
    octx.restore();
  }
}

// ---------------------------------------------------------------- the parts
/** the glow of a hot body, from dull red to white, over its own colour */
function hotColour(tint, T) {
  const mix = (a, b, f) => a.map((x, i) => Math.round(x + (b[i] - x) * f)),
    rgb = (h) => [1, 3, 5].map((i) => parseInt(h.slice(i, i + 2), 16)),
    lerp = (f) => Math.max(0, Math.min(1, f));
  let c = rgb(tint);
  // below glowing, a warm tint says it is hot (a map, not light)
  c = mix(c, [205, 92, 60], 0.55 * lerp((T - 300) / 450));
  c = mix(c, [200, 40, 10], lerp((T - 750) / 250));
  c = mix(c, [255, 170, 40], lerp((T - 1000) / 600));
  c = mix(c, [255, 250, 225], lerp((T - 1600) / 1500));
  return `rgb(${c})`;
}
Object.assign(SYM, {
  bar(c, o, S) {
    const tint = STUFF[o.props.mat ?? "Cu"].tint,
      n = S?.T?.length ?? 1;
    for (let i = 0; i < n; i++) {
      if (S?.broken && Math.abs(i + 0.5 - n / 2) < 1.6) continue;
      fillBox(
        c,
        -1.5 + (3 * i) / n,
        -0.32,
        3 / n + 0.02,
        0.64,
        hotColour(tint, S?.T?.[i] ?? 293)
      );
    }
    leads(c, 1.5);
    if (S?.broken) {
      c.moveTo(-0.24, 0.32);
      c.lineTo(-1.5, 0.32);
      c.lineTo(-1.5, -0.32);
      c.lineTo(-0.3, -0.32);
      c.lineTo(-0.18, 0);
      c.closePath();
      c.moveTo(0.24, 0.32);
      c.lineTo(1.5, 0.32);
      c.lineTo(1.5, -0.32);
      c.lineTo(0.3, -0.32);
      c.lineTo(0.18, 0);
      c.closePath();
    } else c.rect(-1.5, -0.32, 3, 0.64);
  },
  bimetal(c, o, S) {
    line(c, -2, 0, -1.2, 0);
    line(c, 1.2, 0, 2, 0);
    ring(c, 0.12, 1.2);
    // how far it is bent, drawn larger, against how far it has to go
    const p = o.props,
      f = S
        ? Math.min(
            1.3,
            (Circuit.strips(o).bend * (S.T - 293.15) * 1000) /
              Math.max(p.gap, 0.01)
          )
        : 0,
      rest = p.inv ? 0.75 : 0.06,
      way = p.inv ? -0.69 : 0.69,
      y = (s) => rest * s + way * Math.max(-1.3, f) * s * s,
      hot = (id, up) => {
        c.save();
        c.strokeStyle = hotColour(STUFF[id].tint, S?.T ?? 293);
        c.lineWidth = 0.17;
        c.beginPath();
        for (let i = 0; i <= 12; i++)
          c[i ? "lineTo" : "moveTo"](-1.2 + 0.2 * i, y(i / 12) + up);
        c.stroke();
        c.restore();
      };
    c.stroke();
    // the one that grows more is on the outside of the bend
    hot(p.a ?? "brass", p.inv ? 0.09 : -0.09);
    hot(p.b ?? "invar", p.inv ? -0.09 : 0.09);
    c.beginPath();
    c.rect(-1.35, -0.3, 0.15, 0.6);
    if (S?.arc) spark(c, 0.5);
  },
  coil(c, o) {
    if (o.props.core)
      fillBox(c, -1.35, -0.17, 2.7, 0.34, STUFF[o.props.core].tint);
    leads(c, 1.2);
    for (let i = 0; i < 6; i++) {
      c.moveTo(-1.2 + 0.4 * i, 0);
      c.bezierCurveTo(
        -1.2 + 0.4 * i,
        0.75,
        -0.8 + 0.4 * i,
        0.75,
        -0.8 + 0.4 * i,
        0
      );
    }
  },
  burner(c, o, S) {
    line(c, 0, 1, 0, 0.75);
    if (o.props.P > 0 && !S?.out) {
      c.save();
      c.fillStyle = "#f08a24";
      c.beginPath();
      c.moveTo(-0.32, -0.1);
      c.bezierCurveTo(-0.45, 0.3, -0.1, 0.45, 0, 0.78);
      c.bezierCurveTo(0.1, 0.45, 0.45, 0.3, 0.32, -0.1);
      c.fill();
      c.restore();
      c.beginPath();
      line(c, 0, 1, 0, 0.75);
    }
    c.rect(-0.35, -0.6, 0.7, 0.5);
    line(c, -0.7, -0.6, 0.7, -0.6);
  },
  icebath(c) {
    line(c, 0, 1, 0, 0.1);
    fillBox(c, -0.7, -0.6, 1.4, 0.9, "#d7ecf8");
    line(c, -0.7, 0.45, -0.7, -0.6, 0.7, -0.6, 0.7, 0.45);
    c.rect(-0.45, -0.05, 0.35, 0.3);
    c.rect(0.12, -0.2, 0.35, 0.3);
  },
  thermo(c, o, S) {
    line(c, 0, -1, 0, -0.75);
    const f = Math.max(0, Math.min(1, ((S?.T ?? 293) - 250) / 1000));
    fillBox(c, -0.07, -0.4, 0.14, 0.15 + 1.1 * f, "#c0392b");
    c.moveTo(0.14, -0.35);
    c.lineTo(0.14, 0.85);
    c.arc(0, 0.85, 0.14, 0, Math.PI);
    c.lineTo(-0.14, -0.35);
    fillRing(c, 0.24, "#c0392b");
  },
  tub(c) {
    fillBox(c, -1.3, -0.8, 2.6, 0.9, STUFF.tap.tint);
    line(c, -1.3, 0.8, -1.3, -0.8, 1.3, -0.8, 1.3, 0.8);
    line(c, -1.3, 0.1, 1.3, 0.1);
  },
});
const degC = (T) => `${(T - 273.15).toFixed(T < 1273 ? 1 : 0)} °C`;
const matterValue = (c, S) =>
  c.type === "bar"
    ? S?.T
      ? S.broken
        ? "melted through"
        : `${STUFF[c.props.mat ?? "Cu"].name}, ${degC(Math.max(...S.T))}`
      : STUFF[c.props.mat ?? "Cu"].name
    : c.type === "bimetal"
      ? `${degC(S?.T ?? 293.15)}, ${S?.closed ? "closed" : "open"}`
      : c.type === "coil"
        ? short(c.props.L ?? 0, "H")
        : Circuit.HEAT.has(c.type) && S?.T
          ? c.type === "burner"
            ? S.out
              ? "no oxygen: it is out"
              : short(c.props.P, "W")
            : degC(S.T)
          : "";
/** choices of material in a circuit part's panel */
function matterPanel(c, box, button, row) {
  const pick = (label, key, keep, none, fallback) => {
    const el = stuffMenu(c.props[key] ?? fallback, keep, none);
    el.onchange = () => {
      remember();
      c.props[key] = el.value || undefined;
      if (c.type === "tub") c.S = undefined;
      editedCircuit();
      renderPanel();
    };
    row(label, el);
  };
  if (c.type === "bar") {
    pick(
      "made of",
      "mat",
      (a) => a.kind !== "liquid" && a.kind !== "gas",
      null,
      "Cu"
    );
    if (c.S?.broken)
      button(box, "A new bar", () => {
        c.S = undefined;
        editedCircuit();
        renderPanel();
      });
  }
  if (c.type === "bimetal") {
    const grows = (a) => (a.kind === "metal" || a.kind === "alloy") && a.ex;
    pick("one strip", "a", grows, null, "brass");
    pick("the other", "b", grows, null, "invar");
    button(
      box,
      c.props.inv ? "Let it open when warm" : "Let it close when warm",
      () => {
        remember();
        c.props.inv = c.props.inv ? undefined : 1;
        c.S = undefined;
        editedCircuit();
        renderPanel();
      }
    );
  }
  if (c.type === "coil") {
    const metals = (a) => a.kind === "metal" || a.kind === "alloy";
    pick("wire", "wire", metals, null, "Cu");
    pick("wound on", "core", (a) => a.mur > 2 && !a.Br, "air");
  }
  if (c.type === "tub")
    pick(
      "filled with",
      "liquid",
      (a) => a.kind === "liquid" && !a.T,
      null,
      "tap"
    );
  if (c.type === "tap")
    pick(
      "gives",
      "liquid",
      (a) => ["Pure water", "Tap water", "Sea water"].includes(a.name),
      null,
      "tap"
    );
  if (c.type === "tub")
    button(box, "Fill it again", () => {
      c.S = undefined;
      editedCircuit();
    });
  if (c.wet)
    button(box, "Dry it", () => {
      delete c.wet;
      editedCircuit();
      renderPanel();
    });
  const eqs = MATTER_EQS[c.type];
  if (eqs)
    requestAnimationFrame(() => {
      for (const [t, tex] of eqs) {
        box.append(
          Object.assign(document.createElement("p"), {
            className: "note",
            textContent: t,
          }),
          eqBox(tex)
        );
      }
    });
}
function matterLive(c, S, lines) {
  const B = ckt.board;
  if (c.type === "bar" && S?.T) {
    const m = STUFF[c.props.mat ?? "Cu"];
    lines.push(
      `left     ${degC(S.Ta)}`,
      `hottest  ${degC(Math.max(...S.T))}`,
      `right    ${degC(S.Tb)}`,
      `R        ${S.broken ? "open: it melted" : short(S.ohm, "Ω")}`,
      `carries  ${short((m.k * c.props.A * 1e-6 * (S.Ta - S.Tb)) / (c.props.L / 100), "W")} of heat, left to right, when steady`
    );
    if (m.ex) {
      const mean = S.T.reduce((s, T) => s + T, 0) / S.T.length - 293.15,
        press = m.ex * mean * m.E * 1e3; // MPa
      lines.push(
        `longer   by ${short(m.ex * mean * (c.props.L / 100), "m")} than at 20 °C`,
        `held     between walls it would ${mean < 0 ? "pull" : "press"} with ${short(Math.abs(press) * c.props.A, "N")}${Math.abs(press) > (m.st ?? m.Y ?? Infinity) ? ": more than it can stand" : ""}`
      );
    }
    if (m.S) lines.push(`own emf  ${short(m.S * 1e-6 * (S.Ta - S.Tb), "V")}`);
  }
  if (c.type === "bimetal") {
    const X = Circuit.strips(c),
      k = Math.abs(X.bend) * 1000,
      at = c.props.gap / k;
    lines.push(
      `bends    ${short(k / 1000, "m")} for each kelvin`,
      `now      ${short(Math.abs(X.bend * ((S?.T ?? 293.15) - 293.15)), "m")} at ${degC(S?.T ?? 293.15)}`,
      k > 0
        ? `${c.props.inv ? "closes" : "opens "}   at ${degC(293.15 + at)}, back at ${degC(293.15 + Math.max(0, at - c.props.snap / k))}`
        : "two strips of one metal do not bend",
      `warms    in about ${(X.C / X.A / 11.7).toFixed(0)} s`
    );
  }
  if (c.type === "coil" && B) {
    const W = Circuit.wind(c),
      i = S?.y ?? 0;
    lines.push(
      `L        ${short(W.L, "H")}`,
      `wire     ${short(W.r, "Ω")}`,
      `core     multiplies the field by ${W.mu.toFixed(1)}`,
      `B inside ${short(Math.abs(W.B1 * i), "T")}`
    );
    if (W.Bs && Math.abs(W.B1 * i) > W.Bs)
      lines.push(
        `past the ${W.Bs} T its core can hold: the real field is weaker`
      );
  }
  if (Circuit.HEAT.has(c.type) && S?.T) lines.push(`here     ${degC(S.T)}`);
  if (c.type === "tub") {
    const T = tubOf(c),
      s = c.S;
    lines.push(
      `holds    ${T.kg.toFixed(1)} kg, ${(100 * T.level).toFixed(0)} cm deep`,
      `conducts ${short(T.sigma, "S/m")}`,
      `current  ${short(s.I ?? 0, "A")}`,
      `heat     ${short(s.W ?? 0, "W")}, ${degC(s.T)}`
    );
    if (s.dry?.[0] > 0)
      lines.push(
        `dries    ${short(60 * 1000 * s.dry[0], "g")} a minute, ${short(1000 * s.dried, "g")} so far`,
        `vapour   presses with ${short(s.dry[1], "Pa")}`
      );
    if (s.boils) lines.push(`boils    at ${degC(s.boils)} here`);
    if (s.steam > 1e-6)
      lines.push(`boiled   ${short(1000 * s.steam, "g")} away`);
    if (isWater(T.main))
      lines.push(`hydrogen ${short((s.gas ?? 0) * 2.016e-3 * 1000, "g")} made`);
  }
  if (c.wet)
    lines.push(
      `wet      ${(1000 * c.wet.kg).toFixed(0)} g of ${STUFF[c.wet.of].name.toLowerCase()} on it`
    );
}
const MATTER_EQS = {
  bimetal: [
    [
      "The metal that grows more pushes the pair round. For two strips of equal thickness, together h, with n the ratio of their stiffnesses (Timoshenko)",
      "\\delta=\\frac{L^{2}}{2}\\cdot\\frac{24\\left(\\alpha_{1}-\\alpha_{2}\\right)\\left(T-T_{0}\\right)}{h\\left(12+\\left(1+n\\right)\\left(1+\\frac{1}{n}\\right)\\right)}",
    ],
    [
      "Its own current and the air warm it",
      "C\\frac{dT}{dt}=I^{2}R-A\\left[h_{c}\\left(T-T_{\\text{air}}\\right)+\\varepsilon\\sigma\\left(T^{4}-T_{\\text{air}}^{4}\\right)\\right]",
    ],
  ],
  bar: [
    [
      "Current and heat in every slice",
      "\\rho_{m}c\\,\\frac{\\partial T}{\\partial t}=k\\,\\frac{\\partial^{2}T}{\\partial x^{2}}+\\rho_{e}\\!\\left(T\\right)\\left(\\frac{I}{A}\\right)^{2}-\\frac{p}{A}\\left[h\\left(T-T_{0}\\right)+\\varepsilon\\sigma\\left(T^{4}-T_{0}^{4}\\right)\\right]",
    ],
    [
      "Warm, it is longer; held between walls that do not give, it presses instead",
      "\\Delta L=\\alpha L\\,\\Delta T,\\qquad F=EA\\,\\alpha\\,\\Delta T",
    ],
    [
      "Its resistance, and the voltage a hot end makes (Seebeck)",
      "R=\\int_{0}^{L}\\frac{\\rho_{e}\\!\\left(T\\right)}{A}\\,dx,\\qquad V=IR-S\\left(T_{a}-T_{b}\\right)",
    ],
  ],
  coil: [
    [
      "Its inductance and the field inside",
      "L=\\frac{\\mu_{0}\\mu_{\\text{eff}}N^{2}\\pi d^{2}}{4\\left(l+0.45d\\right)},\\qquad B=\\frac{\\mu_{0}\\mu_{\\text{eff}}NI}{l+0.45d}",
    ],
    [
      "A short core works against its own field",
      "\\mu_{\\text{eff}}=\\frac{\\mu_{r}}{1+N_{d}\\left(\\mu_{r}-1\\right)}",
    ],
  ],
  tub: [
    [
      "Current through the liquid; none crosses the walls or the surface",
      "\\nabla\\cdot\\left(\\sigma\\nabla\\varphi\\right)=0,\\qquad \\vec{J}=-\\sigma\\nabla\\varphi",
    ],
    [
      "At a bare wire in water the ions turn into gas (Tafel)",
      "I=2I_{0}\\sinh\\!\\left(\\frac{\\eta}{b}\\right),\\qquad 2\\,\\mathrm{H_{2}O}\\rightarrow 2\\,\\mathrm{H_{2}}+\\mathrm{O_{2}}",
    ],
    [
      "Hydrogen made (Faraday)",
      "n_{\\mathrm{H_{2}}}=\\frac{1}{2F}\\int I\\,dt",
    ],
  ],
};
Object.assign(CKT_HELP, {
  bar: "A piece of any material. It carries current and heat, warms, loses heat to the air, and melts through if it gets too hot. Join two different metals and heat the joint: that is a thermocouple.",
  bimetal:
    "Two metals stuck together. One grows more when warm, so the strip bends and the contact opens: a thermostat, or a breaker when its own current warms it. It feels the air where it stands, so put it above what it should watch. The bend is drawn larger than it is.",
  coil: "Its inductance and resistance follow from its turns, its size, its wire and what it is wound on.",
  burner:
    "Heats the joint it is wired to. It gives less as the joint nears the flame's own 1930 °C. Without oxygen in the air round it, it goes out.",
  icebath: "Holds the joint it is wired to at one temperature.",
  thermo: "Shows the temperature where bars meet.",
  tub: "Pins inside the liquid are bare wires; wires between parts are insulated. Pure water hardly conducts, tap water a little, sea water well. Water passes almost nothing below about 1.5 V. Pour in another water and they mix. An open tub dries, which cools it: from each square metre of its surface, hot water loses far more heat that way than by warming the air.",
  tap: "Water falls from it: over a wheel, into a tub, or onto a circuit.",
});

// ---------------------------------------------------------------- presets
CIRCUIT_PRESETS["Things that break"] = () => {
  addPart("ground", { props: { y: 0 }, mat: "granite" });
  let x = -4.6;
  for (const [mat, R, h] of [
    ["glass", 0.28, 3.8],
    ["ice", 0.3, 3.8],
    ["concrete", 0.3, 3.8],
    ["hard", 0.24, 3.8],
    ["rubber", 0.26, 3.8],
  ]) {
    const b = addPart("ball", { mat, props: { R } });
    weigh(b);
    state[`${b.id}:x`] = { q: x, w: 0 };
    state[`${b.id}:y`] = { q: h, w: mat === "glass" ? -14 : 0 };
    x += 1.3;
  }
  // a glass ball thrown at a hanging steel one
  const a = addPart("anchor", { props: { x: 2.9, y: 3.9 } }),
    r = addPart("rod", {
      parent: a.id,
      mat: "hard",
      props: { l: 2.4, m: 60 },
    }),
    t = addPart("ball", { mat: "glass", props: { R: 0.16 } });
  weigh(t);
  state[`${r.id}:th`] = { q: 0, w: 0 };
  state[`${t.id}:x`] = { q: 6.2, w: -16 };
  state[`${t.id}:y`] = { q: 1.46, w: 1 };
  presetNote = {
    title: "Things that break",
    html: `Five balls fall on granite, and a glass ball is thrown at a hanging steel one. Each hit is judged by its own speed: the harder it presses, the more the ball is torn from inside.
      <ul><li>Glass, ice and concrete shatter. The faster the hit, the smaller the pieces.</li>
      <li>Hard steel barely dents and rubber hardly at all, so both bounce high.</li>
      <li>Each piece keeps its share of mass and momentum. The energy goes into motion, cracks and heat, and all three are counted at the bottom left.</li></ul>
      Click a ball to change its material, size or speed. Reset makes everything whole. The strengths are measured values; real ones differ from piece to piece.`,
  };
  return [-5.4, 6.8, -0.8, 5];
};
CIRCUIT_PRESETS["Water in the circuit"] = () => {
  drawing(
    [
      ["b1", "battery", -14, 6, { eps: 9 }, { r: 1 }],
      ["f1", "fuse", -9, 11, { I: 0.35 }],
      ["l1", "lamp", -2, 6, { V: 9, P: 4 }, { r: 3 }],
      ["t1", "tub", -8, -1, { w: 10, h: 5, full: 0, liquid: "sea", deep: 4 }],
      ["r1", "resistor", -8, -1.5, { R: 1e6 }],
      ["w1", "tap", -11.5, 7, { flow: 16, liquid: "sea" }],
      ["b2", "battery", 6, 6, { eps: 9 }, { r: 1 }],
      ["f2", "fuse", 11, 11, { I: 0.35 }],
      ["l2", "lamp", 18, 6, { V: 9, P: 4 }, { r: 3 }],
      ["t2", "tub", 12, -1, { w: 10, h: 5, full: 0, liquid: "tap", deep: 4 }],
      ["r2", "resistor", 12, -1.5, { R: 1e6 }],
      ["w2", "tap", 8.5, 7, { flow: 16, liquid: "tap" }],
    ],
    [
      ["b1.1", "f1.0"],
      ["f1.1", "l1.0"],
      ["l1.1", "b1.0"],
      ["r1.0", "b1.0"],
      ["r1.1", "l1.0"],
      ["b2.1", "f2.0"],
      ["f2.1", "l2.0"],
      ["l2.1", "b2.0"],
      ["r2.0", "b2.0"],
      ["r2.1", "l2.0"],
    ]
  );
  presetNote = {
    title: "Water in the circuit",
    html: `Two equal circuits, each with a lamp, a fuse and a resistor standing in an empty tub. Sea water runs into the left one, tap water into the right.
      <ul><li>When the water reaches the bare ends of the resistor it joins them. Sea water carries amperes: the fuse goes, and the lamp dies.</li>
      <li>Tap water conducts about a hundred times worse. Only a small current leaks, and the lamp stays lit.</li>
      <li>The markers in the water follow the current. The bubbles are hydrogen and oxygen.</li></ul>
      Click a tub to fill it with pure water, oil or mercury instead.`,
  };
  return [-4.4, 5.6, -1.4, 3.4];
};
CIRCUIT_PRESETS["Heat, current and magnetism"] = () => {
  drawing(
    [
      // a thermocouple
      ["fl", "burner", -16, 6, { P: 6 }],
      ["ch", "bar", -13, 10, { mat: "chromel", L: 6, A: 6 }],
      ["cn", "bar", -13, 7, { mat: "constantan", L: 6, A: 6 }],
      ["i1", "icebath", -10, 12, { T: 0 }, { r: 2 }],
      ["i2", "icebath", -8.5, 4, { T: 0 }],
      ["vm", "voltmeter", -7, 8.5, {}, { r: 1 }],
      ["th", "thermo", -16, 13],
      // one current through three metals
      ["ba", "battery", 0, 7, { eps: 1.9, r: 0.02 }, { r: 1 }],
      ["m1", "bar", 4, 11, { mat: "Cu", L: 6, A: 1 }],
      ["m2", "bar", 9, 11, { mat: "Fe", L: 6, A: 1 }],
      ["m3", "bar", 14, 11, { mat: "nichrome", L: 6, A: 1 }],
      ["am", "ammeter", 17.5, 7, {}, { r: 1 }],
      // the same coil, twice
      ["ac", "ac", -13, -4, { eps: 6, f: 4 }, { r: 1 }],
      ["k1", "coil", -7, -1, { N: 800, l: 20, d: 4, w: 1.5 }],
      ["a1", "ammeter", -2, -1],
      ["k2", "coil", -7, -6, { N: 800, l: 20, d: 4, w: 1.5, core: "Fe" }],
      ["a2", "ammeter", -2, -6],
    ],
    [
      ["ch.0", "cn.0"],
      ["fl.0", "cn.0"],
      ["th.0", "ch.0"],
      ["i1.0", "ch.1"],
      ["i2.0", "cn.1"],
      ["ch.1", "vm.0"],
      ["cn.1", "vm.1"],
      ["ba.1", "m1.0"],
      ["m1.1", "m2.0"],
      ["m2.1", "m3.0"],
      ["m3.1", "am.1"],
      ["am.0", "ba.0"],
      ["ac.1", "k1.0"],
      ["k1.1", "a1.0"],
      ["ac.1", "k2.0"],
      ["k2.1", "a2.0"],
      ["a1.1", "a2.1"],
      ["a2.1", "ac.0"],
    ]
  );
  presetNote = {
    title: "Heat, current and magnetism",
    html: `Three small experiments, each made of measured materials.
      <ul><li><b>Top left:</b> two different metals joined at a flame and kept at 0 °C at the far ends. The difference in heat drives a voltage: a type E thermocouple, about 61 µV for each kelvin.</li>
      <li><b>Top right:</b> one current through copper, iron and nichrome bars of the same size. Nichrome resists most, so it glows while the copper stays cool.</li>
      <li><b>Bottom:</b> the same coil on air and on an iron rod. Iron strengthens the field about eighteen times, so the coil holds back the alternating current much harder.</li></ul>
      Click any bar or coil to change what it is made of.`,
  };
  return [-5.2, 6.1, -2.2, 3.8];
};
CIRCUIT_PRESETS["A strip that bends when warm"] = () => {
  const list = [],
    wires = [];
  [20, 42, 84].forEach((P, k) => {
    const x = 11 * k - 15,
      n = (s) => s + k;
    list.push(
      [n("b"), "battery", x, 3, { eps: 12, r: 0.05 }, { r: 1 }],
      [
        n("s"),
        "bimetal",
        x + 4,
        7,
        { L: 3, h: 0.1, w: 1.5, b: "steel", gap: 4, snap: 0.6 },
      ],
      [n("l"), "lamp", x + 8, 3, { V: 12, P }, { r: 3 }],
      [n("a"), "ammeter", x + 4, -1]
    );
    wires.push(
      [n("b") + ".1", n("s") + ".0"],
      [n("s") + ".1", n("l") + ".0"],
      [n("l") + ".1", n("a") + ".1"],
      [n("a") + ".0", n("b") + ".0"]
    );
  });
  drawing(list, wires);
  presetNote = {
    title: "A strip that bends when warm",
    html: `Three equal batteries and three equal strips of brass on steel. Only the lamps differ: 20 W, 42 W and 84 W.
      <ul><li>Warm brass grows more than warm steel, so the strip bends, and far enough bent it opens the circuit.</li>
      <li>Its own current warms it, with I²R. Twice the current warms it four times as fast.</li>
      <li><b>Left:</b> it sheds that heat to the air before it gets warm enough. The lamp stays lit.</li>
      <li><b>Middle:</b> it opens, cools, closes and warms again: the flasher of older cars.</li>
      <li><b>Right:</b> it opens much sooner and stays closed for a shorter time. This is how a breaker guards a wire.</li></ul>
      Click a strip to change its metals, thickness or gap.`,
  };
  return [-5.2, 5, -1.2, 3.2];
};
