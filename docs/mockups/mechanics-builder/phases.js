/*
 * Matter out in the open (Rafael, 2026-12-26: "remove everything from their containers … we should be able
 * to see steam"). A substance lies on the sheet as many small parcels, each with its mass and its energy.
 * What a parcel is, solid, liquid, gas or plasma, is not said anywhere: it follows from its energy and the
 * pressure where it is (phases-core.js). So all of it can melt, boil, freeze and thaw as often as one likes.
 *
 *  - Liquid parcels keep their distance and flow (position based fluids, Macklin and Müller 2013). Frozen
 *    ones hold on to each other and move as one body (shape matching, Müller 2005).
 *  - Gas goes with the air of the sheet (room.js), rises or sinks by its density, and is thinned by the air
 *    it mixes with. What is thinned and cold enough to be more than the air can hold is mist: that, and not
 *    the vapour itself, is the white one sees over a kettle.
 *  - Heat goes from parcel to parcel, to the air, and to whatever is hot or cold beside it. No joule is
 *    made or lost, but it passes much faster than in life: a pond would take a day to freeze.
 *
 * The substance lies 1 mm deep into the page, and the air 1 m. So as a liquid boils, what it fills on the
 * page grows as it does in truth: water a thousandfold.
 */
const Phases = (() => {
  const { abs, min, max, sqrt, exp, PI, atan2, cos, sin, random, floor } = Math;
  /** √(a² + b² + c²): Math.hypot guards against numbers there are none of here, and takes seven times as long */
  const hypot = (a, b, c = 0) => sqrt(a * a + b * b + c * c);
  const C = PhaseCore,
    THIN = 1e-3, // m into the page
    MOST = 1500,
    QUICK = 8, // how much faster than in life heat passes to the air
    AIR = 0.028965;
  let list = [],
    fresh = true, // the parcels are to be laid out anew
    lost = 0, // J that went as light, or off the sheet
    gone = {}, // kg that has mixed with the air
    dirty = true,
    bodies = [];
  const has = (c) => c.type === "blob",
    sub = (c) => (C.S[c.props.of] ? c.props.of : "water"),
    rnd = (a) => (random() - 0.5) * a;

  // ---------------------------------------------------------------- the air at a place
  /** the closed space a point is in, or null */
  const homeAt = (x, y) => Vacuum.at?.(x, y) ?? null;
  /** the space of a parcel: one that lies against a wall is still in it */
  function homeOf(p) {
    const H = homeAt(p.x, p.y);
    if (H || !p.H) return H;
    const dx = p.H.c.x - p.x,
      dy = p.H.c.y - p.y,
      l = hypot(dx, dy) || 1;
    return homeAt(p.x + (0.12 * dx) / l, p.y + (0.12 * dy) / l);
  }
  const pressAt = (H) => max(1e-3, H ? (H.run?.P ?? 101325) : Room.press());
  const airAt = (H, x, y) => (H?.run?.T ? H.run.T : Room.temp(x, y));
  function give(H, x, y, J) {
    if (H?.run) H.run.warmth += J;
    else Room.give(x, y, J);
  }

  // ---------------------------------------------------------------- parcels
  function parcel(k, m, h, x, y, P, of) {
    const p = { k, m, h, x, y, vx: 0, vy: 0, f: 1, d: 0.05, of, age: 0, H: null, turn: random() * 7, bonds: null }; // prettier-ignore
    p.a = C.S[k];
    know(p, P);
    list.push(p);
    return p;
  }
  const now = {};
  /** what it is at this pressure; a gas that is thinned has only its own share of it */
  function know(p, P) {
    C.state(p.k, p.h, p.gas ? P / p.f : P, now);
    p.T = now.T;
    p.s = now.s;
    p.l = now.l;
    p.g = now.g;
    p.i = now.i;
    const solid = p.s > (p.solid ? 0.4 : 0.6) && !p.gas;
    if (solid !== !!p.solid) {
      p.solid = solid;
      dirty = true;
      if (solid) p.new = true;
      else p.bonds = null;
    }
    if (p.gas) {
      // m R T / (M P) of vapour, thinned f times, in 1 m of air
      p.V = ((p.m * C.R * p.T) / (p.a.M * P)) * p.f * (1 + p.i * p.a.n);
      p.r = min(p.H ? 0.8 : 1.4, sqrt(p.V / PI));
    } else {
      const rho = p.solid ? p.a.rs : p.a.rl;
      p.d = sqrt(p.m / (rho * THIN));
    }
  }
  /** a piece of vapour of a substance, from anywhere on the sheet */
  function vapour(k, kg, x, y, h, P, more) {
    if (!(kg > 0) || list.length > MOST + 300) return (gone[k] = (gone[k] ?? 0) + kg), null; // prettier-ignore
    const p = parcel(k, kg, h, x, y, P, more?.of);
    p.gas = true;
    Object.assign(p, more);
    p.H = homeAt(x, y);
    know(p, P);
    return p;
  }
  /** lays out what each part holds */
  function lay(c) {
    dirty = true;
    list = list.filter((p) => p.of !== c.id);
    const k = sub(c),
      a = C.S[k],
      { w, h, T } = c.props,
      H = homeAt(c.x, c.y),
      P = pressAt(H),
      e = C.energy(k, max(0.5, T + 273.15), P),
      st = C.state(k, e, P);
    if (st.g > 0.5) {
      // a cloud: as many parcels as fill it
      const V1 = (C.R * st.T * (1 + st.i * a.n)) / (a.M * P),
        r = max(0.09, min(w, h) / 9),
        n = min(500, max(1, Math.round((w * h) / (PI * r * r)))),
        kg = (w * h) / V1 / n;
      for (let i = 0; i < n; i++) {
        const p = parcel(k, kg, e, c.x + rnd(w), c.y + rnd(h), P, c.id);
        p.gas = true;
        p.H = H;
        know(p, P);
      }
      return;
    }
    const d = max(0.05, sqrt((w * h) / 520)),
      nx = max(1, Math.round(w / d)),
      ny = max(1, Math.round(h / d)),
      rho = st.s > 0.5 ? a.rs : a.rl;
    for (let j = 0; j < ny; j++)
      for (let i = 0; i < nx; i++) {
        const p = parcel(k, (rho * THIN * w * h) / nx / ny, e, c.x - w / 2 + ((i + 0.5) * w) / nx, c.y - h / 2 + ((j + 0.5) * h) / ny, P, c.id); // prettier-ignore
        p.m0 = p.m;
        p.H = H;
        p.new = p.solid;
      }
    dirty = true;
  }
  const seeds = () => ckt.comps.filter(has);
  const keyOf = (c) => [c.props.of, c.props.w, c.props.h, c.props.T].join(); // prettier-ignore
  /** what goes on being poured: a slice of the part's size for each second, from its place */
  function pour(dt) {
    for (const c of seeds()) {
      const g1 = c.props.pour ?? 0;
      if (!(g1 > 0)) continue;
      const k = sub(c),
        H = homeAt(c.x, c.y),
        P = pressAt(H),
        e = C.energy(k, max(0.5, c.props.T + 273.15), P),
        a = C.S[k],
        st = C.state(k, e, P),
        gas = st.g > 0.5,
        w = c.props.w,
        bit = gas ? 2e-4 : (st.s > 0.5 ? a.rs : a.rl) * THIN * 0.055 ** 2;
      c.owe = (c.owe ?? 0) + g1 * 1e-3 * dt;
      while (c.owe > bit) {
        c.owe -= bit;
        if (list.length > MOST) continue;
        const p = parcel(k, bit, e, c.x + rnd(w), c.y - c.props.h / 2 - 0.03, P, c.id); // prettier-ignore
        p.m0 = bit;
        p.gas = gas;
        p.H = H;
        p.vy = -0.4;
        know(p, P);
        p.new = p.solid;
      }
    }
  }
  /** the parcels go with their part: laid out when it is new or changed, moved when it is moved */
  function follow() {
    if (ckt.path.length) return;
    const here = new Set();
    for (const c of seeds()) {
      here.add(c.id);
      const key = keyOf(c);
      if (fresh || c.laid?.key !== key) lay(c);
      else if (c.laid.x !== c.x || c.laid.y !== c.y) {
        const dx = c.x - c.laid.x,
          dy = c.y - c.laid.y;
        for (const p of list)
          if (p.of === c.id) {
            p.x += dx;
            p.y += dy;
            p.vx = p.vy = 0;
          }
        dirty = true;
      }
      c.laid = { key, x: c.x, y: c.y };
    }
    if (list.some((p) => p.of && !here.has(p.of)))
      (list = list.filter((p) => !p.of || here.has(p.of))), (dirty = true); // prettier-ignore
    fresh = false;
  }
  function reset() {
    list = [];
    fresh = true;
    lost = 0;
    gone = {};
    for (const c of seeds()) c.laid = null;
  }

  // ---------------------------------------------------------------- what is solid beside them
  let walls = [];
  /** lines with a half thickness that nothing gets through: [ax, ay, bx, by, half, vx, vy] */
  function solids() {
    walls = [];
    for (const [a, b, c, d, who] of Spaces.lines())
      walls.push([a, b, c, d, who.type === "wall" ? who.props.thick / 200 : who.type === "ground" ? 0 : 0.012]); // prettier-ignore
    for (const V of Meet.vessels())
      for (const l of [
        [V.x0, V.y0 + V.H, V.x0, V.y0],
        [V.x0, V.y0, V.x0 + V.W, V.y0],
        [V.x0 + V.W, V.y0, V.x0 + V.W, V.y0 + V.H],
      ])
        walls.push([...l, 0.012]);
    for (const c of ckt.comps) {
      if (c.type === "crate") {
        const [x, y, a] = Locking.poseOf(c),
          u = c.props.w / 2,
          v = c.props.h / 2,
          p = [[-u, -v], [u, -v], [u, v], [-u, v]].map(([i, j]) => [x + i * cos(a) - j * sin(a), y + i * sin(a) + j * cos(a)]); // prettier-ignore
        p.forEach((q, i) => walls.push([...q, ...p[(i + 1) % 4], 0.004]));
      } else if (c.type === "rball") {
        const [x, y] = Locking.poseOf(c);
        walls.push([x, y, x, y, c.props.r]);
      } else if (c.type === "hob") {
        const w = (c.props.w * ckt.u) / 2;
        walls.push([c.x - w, c.y, c.x + w, c.y, 0.06]);
      }
    }
    for (const { b, at } of Meet.balls())
      if (at) walls.push([at[0], at[1], at[0], at[1], b.r]);
  }
  const near = (p, reach) => {
    const out = [];
    for (const w of walls) {
      const l = reach + w[4];
      if (
        p.x < min(w[0], w[2]) - l ||
        p.x > max(w[0], w[2]) + l ||
        p.y < min(w[1], w[3]) - l ||
        p.y > max(w[1], w[3]) + l
      )
        continue;
      out.push(w);
    }
    return out;
  };
  /** out of a wall, to the side it came from */
  function out(p, w, r) {
    const [ax, ay, bx, by, half] = w,
      dx = bx - ax,
      dy = by - ay,
      L2 = dx * dx + dy * dy,
      reach = half + r;
    // crossed since the start of the step?
    if (L2 > 0) {
      const s0 = dx * (p.y0 - ay) - dy * (p.x0 - ax),
        s1 = dx * (p.y - ay) - dy * (p.x - ax);
      if (s0 * s1 < 0) {
        const q = s0 / (s0 - s1),
          x = p.x0 + q * (p.x - p.x0),
          y = p.y0 + q * (p.y - p.y0),
          t = ((x - ax) * dx + (y - ay) * dy) / L2;
        if (t >= 0 && t <= 1) {
          const l = sqrt(L2),
            side = s0 > 0 ? 1 : -1;
          p.x = x - (dy / l) * reach * side;
          p.y = y + (dx / l) * reach * side;
          return true;
        }
      }
    }
    const t = L2 ? max(0, min(1, ((p.x - ax) * dx + (p.y - ay) * dy) / L2)) : 0,
      nx = p.x - ax - t * dx,
      ny = p.y - ay - t * dy,
      l = hypot(nx, ny);
    if (l >= reach || !l) return false;
    p.x += (nx / l) * (reach - l);
    p.y += (ny / l) * (reach - l);
    return true;
  }

  // ---------------------------------------------------------------- neighbours
  // The liquids and solids are worked on as plain rows of numbers: one place in every row is one parcel.
  const ROW = {};
  let room1 = 0; // how many there is room for
  function rows(n) {
    if (n <= room1) return;
    room1 = max(256, 2 * n);
    for (const k of ["x", "y", "x0", "y0", "vx", "vy", "d", "w", "lam", "c", "gx", "gy", "g2", "dx", "dy", "up", "rho", "eta"]) // prettier-ignore
      ROW[k] = new Float64Array(room1);
    for (const k of ["solid", "body", "sort", "nn", "ci", "cj", "next"])
      ROW[k] = new Int32Array(room1);
  }
  let PA = new Int32Array(4096), // every two of them that are near each other
    PB = new Int32Array(4096),
    PG = new Float64Array(4096),
    PX = new Float64Array(4096),
    PY = new Float64Array(4096),
    np = 0,
    now1 = []; // the parcels that stand in the rows
  const HEAD = new Int32Array(8192);
  /** every two dense parcels nearer than a cell */
  function look() {
    const n = now1.length,
      { x, y, d, ci, cj, next } = ROW;
    let cell = 0.06;
    for (let i = 0; i < n; i++) cell = max(cell, min(0.4, 1.9 * d[i]));
    const at = (i, j) => ((i * 73856093) ^ (j * 19349663)) & 8191;
    HEAD.fill(-1);
    np = 0;
    const c2 = cell * cell;
    for (let k = 0; k < n; k++) {
      const i = (ci[k] = floor(x[k] / cell)),
        j = (cj[k] = floor(y[k] / cell));
      for (let a = i - 1; a <= i + 1; a++)
        for (let b = j - 1; b <= j + 1; b++)
          for (let o = HEAD[at(a, b)]; o >= 0; o = next[o]) {
            if (ci[o] !== a || cj[o] !== b) continue;
            const u = x[k] - x[o],
              v = y[k] - y[o];
            if (u * u + v * v >= c2) continue;
            if (np === PA.length) more();
            PA[np] = k;
            PB[np++] = o;
          }
      const q = at(i, j);
      next[k] = HEAD[q];
      HEAD[q] = k;
    }
  }
  function more() {
    const big = (A) => {
      const B = new A.constructor(2 * A.length);
      B.set(A);
      return B;
    };
    [PA, PB, PG, PX, PY] = [PA, PB, PG, PX, PY].map(big);
  }

  // ---------------------------------------------------------------- frozen pieces
  /** which frozen parcels hold on to each other, and how they lie */
  function freeze() {
    dirty = false;
    const { x, y } = ROW;
    for (const p of now1) if (p.solid && p.new) p.bonds ??= new Set();
    for (let k = 0; k < np; k++) {
      const p = now1[PA[k]],
        o = now1[PB[k]];
      if (
        p.solid &&
        o.solid &&
        (p.new || o.new) &&
        hypot(x[PA[k]] - x[PB[k]], y[PA[k]] - y[PB[k]]) < 0.8 * (p.d + o.d)
      ) {
        // prettier-ignore
        (p.bonds ??= new Set()).add(o);
        (o.bonds ??= new Set()).add(p);
      }
    }
    for (const p of now1) p.new = p.body = null;
    bodies = [];
    for (const p of now1) {
      if (!p.solid || p.body) continue;
      const B = { all: [], m: 0 };
      const todo = [p];
      p.body = B;
      while (todo.length) {
        const q = todo.pop();
        B.all.push(q);
        for (const o of q.bonds ?? [])
          if (!o.solid || o.gas || o.dead) q.bonds.delete(o);
          else if (!o.body) {
            o.body = B;
            todo.push(o);
          }
      }
      rest(B);
      bodies.push(B);
      B.nr = bodies.length;
      for (const q of B.all) ROW.body[q.di] = B.nr;
    }
  }
  /** how the parcels of a piece lie about its middle */
  function rest(B) {
    const { x, y } = ROW;
    let [a, b, m] = [0, 0, 0];
    B.at = Int32Array.from(B.all, (p) => p.di);
    B.ms = Float64Array.from(B.all, (p) => p.m);
    B.at.forEach((i, k) => {
      a += B.ms[k] * x[i];
      b += B.ms[k] * y[i];
      m += B.ms[k];
    });
    B.m = m;
    B.u = Float64Array.from(B.at, (i) => x[i] - a / m);
    B.v = Float64Array.from(B.at, (i) => y[i] - b / m);
  }
  /** back to its shape, turned and moved as its parcels have been */
  function hold(B) {
    const { at, ms, u, v, m } = B,
      n = at.length,
      { x, y } = ROW;
    if (n < 2) return;
    let [a, b, c, s] = [0, 0, 0, 0];
    for (let k = 0; k < n; k++) {
      a += ms[k] * x[at[k]];
      b += ms[k] * y[at[k]];
    }
    a /= m;
    b /= m;
    for (let k = 0; k < n; k++) {
      const dx = x[at[k]] - a,
        dy = y[at[k]] - b;
      c += ms[k] * (dx * u[k] + dy * v[k]);
      s += ms[k] * (dy * u[k] - dx * v[k]);
    }
    const l = hypot(c, s) || 1,
      i = c / l,
      j = s / l;
    for (let k = 0; k < n; k++) {
      x[at[k]] = a + i * u[k] - j * v[k];
      y[at[k]] = b + j * u[k] + i * v[k];
    }
  }

  // ---------------------------------------------------------------- how they move
  // Σ (1 − r²/H²)³ over the neighbours of a parcel in a close packing with H = 1.9 d, itself left out
  const FULL = 6 * (1 - 1 / 1.9 ** 2) ** 3 + 6 * (1 - 3 / 1.9 ** 2) ** 3;
  /** all liquids and solids, over dt in n steps */
  function flowAll(dense, dt, n) {
    now1 = dense;
    rows(dense.length);
    const R = ROW;
    dense.forEach((p, i) => {
      p.di = i;
      R.x[i] = p.x;
      R.y[i] = p.y;
      R.vx[i] = p.vx;
      R.vy[i] = p.vy;
      R.d[i] = p.d;
      R.w[i] = 1 / p.m;
      R.solid[i] = p.solid ? 1 : 0;
      R.rho[i] = p.solid ? p.a.rs : p.a.rl;
      R.eta[i] = p.a.eta;
      R.sort[i] = p.a.nr;
      R.body[i] = 0;
      // the walls it could come to in the whole of this time
      p.by = near(p, 1.5 * p.d + 0.05 + dt * hypot(p.vx, p.vy));
    });
    if (!dirty)
      for (const B of bodies) {
        B.at.forEach((_, k) => (B.at[k] = B.all[k].di));
        for (const k of B.at) R.body[k] = B.nr;
      }
    for (let i = 0; i < n; i++) {
      look();
      if (dirty) freeze();
      flow(dt / n);
    }
    dense.forEach((p, i) => {
      p.x = R.x[i];
      p.y = R.y[i];
      p.vx = R.vx[i];
      p.vy = R.vy[i];
      p.nn = R.nn[i];
    });
  }
  function flow(h) {
    const N1 = now1.length,
      { x, y, x0, y0, vx, vy, d, w, lam, c, gx, gy, g2, dx, dy, up, rho, eta, solid, body, sort, nn } = ROW; // prettier-ignore
    up.fill(0, 0, N1);
    nn.fill(0, 0, N1);
    // what is denser goes under: each is lifted by what it pushes aside of the others round it
    for (let k = 0; k < np; k++) {
      const p = PA[k],
        o = PB[k];
      nn[p]++;
      nn[o]++;
      if (!solid[o]) up[p] += rho[o] / rho[p] - 1;
      if (!solid[p]) up[o] += rho[p] / rho[o] - 1;
    }
    for (let i = 0; i < N1; i++) {
      x0[i] = x[i];
      y0[i] = y[i];
      const lift = nn[i] ? max(-1, min(3, up[i] / max(6, nn[i]))) : 0;
      vy[i] += h * g * (lift - 1);
      if (solid[i] && vy[i] > 0.6) vy[i] = 0.6;
      const v = hypot(vx[i], vy[i]),
        most = (0.45 * d[i]) / h; // no more than half its size in a step
      if (v > most) {
        vx[i] *= most / v;
        vy[i] *= most / v;
      }
      x[i] += h * vx[i];
      y[i] += h * vy[i];
      now1[i].hit = false;
    }
    for (let it = 0; it < 4; it++) {
      for (const A of [c, gx, gy, g2, dx, dy]) A.fill(0, 0, N1);
      for (let k = 0; k < np; k++) {
        const p = PA[k],
          o = PB[k],
          u = x[p] - x[o],
          v = y[p] - y[o],
          H = 0.95 * (d[p] + d[o]),
          H2 = H * H,
          r2 = (u * u + v * v) / H2;
        PG[k] = 0;
        if (r2 >= 1 || (body[p] && body[p] === body[o])) continue;
        const q = 1 - r2,
          G = (-6 * q * q) / H2 / FULL, // ∇W = G (u, v)
          W = (q * q * q) / FULL,
          s2 = G * G * r2 * H2;
        PG[k] = G;
        PX[k] = u;
        PY[k] = v;
        c[p] += W;
        c[o] += W;
        gx[p] += G * u;
        gy[p] += G * v;
        gx[o] -= G * u;
        gy[o] -= G * v;
        g2[p] += s2 * w[o];
        g2[o] += s2 * w[p];
      }
      for (let i = 0; i < N1; i++) {
        const over = c[i] - (solid[i] ? 0.5 : 1);
        lam[i] = over > 0 ? -over / (g2[i] + w[i] * (gx[i] ** 2 + gy[i] ** 2) + (2 * w[i]) / (d[i] * d[i])) : 0; // prettier-ignore
      }
      for (let k = 0; k < np; k++) {
        if (!PG[k]) continue;
        const p = PA[k],
          o = PB[k],
          u = PX[k],
          v = PY[k];
        let s = (lam[p] + lam[o]) * PG[k];
        if (solid[p] || solid[o]) {
          // what is frozen is hard: it is not entered at all
          const r = hypot(u, v) || 1e-6,
            deep = 0.46 * (d[p] + d[o]) - r;
          s = deep > 0 ? (0.5 * deep) / r / (w[p] + w[o]) : 0;
        }
        dx[p] += w[p] * s * u;
        dy[p] += w[p] * s * v;
        dx[o] -= w[o] * s * u;
        dy[o] -= w[o] * s * v;
      }
      for (let i = 0; i < N1; i++) {
        const l = hypot(dx[i], dy[i]),
          k = l > 0.2 * d[i] ? (0.2 * d[i]) / l : 1;
        x[i] += k * dx[i];
        y[i] += k * dy[i];
      }
      for (const B of bodies) hold(B);
      for (let i = 0; i < N1; i++) {
        const p = now1[i];
        if (!p.by.length) continue;
        p.x = x[i];
        p.y = y[i];
        p.x0 = x0[i];
        p.y0 = y0[i];
        for (const s of p.by) if (out(p, s, 0.45 * d[i])) p.hit = true;
        x[i] = p.x;
        y[i] = p.y;
      }
    }
    for (let i = 0; i < N1; i++) {
      vx[i] = (x[i] - x0[i]) / h;
      vy[i] = (y[i] - y0[i]) / h;
      // it rubs on what it touches
      if (now1[i].hit) vx[i] *= exp(-h * (solid[i] ? 6 : 1.2 + 200 * min(1, eta[i]))); // prettier-ignore
    }
    // neighbours drag each other along, thick liquids more; and they hold together a little
    for (let k = 0; k < np; k++) {
      const p = PA[k],
        o = PB[k];
      if (solid[p] || solid[o]) continue;
      const ux = x[o] - x[p],
        uy = y[o] - y[p],
        r = hypot(ux, uy) || 1e-6,
        q = min(0.24, 0.015 + 0.6 * max(eta[p], eta[o])),
        far = 0.5 * (d[p] + d[o]),
        pull = sort[p] === sort[o] && r > far ? (h * 2.2 * (r - far)) / far / r : 0, // prettier-ignore
        u = q * (vx[o] - vx[p]) + pull * ux,
        v = q * (vy[o] - vy[p]) + pull * uy,
        a = (2 * w[p]) / (w[p] + w[o]),
        b = 2 - a;
      vx[p] += a * u;
      vy[p] += a * v;
      vx[o] -= b * u;
      vy[o] -= b * v;
    }
  }
  /**
   * The air that is stirred into a puff cools or warms it. Its own heat capacity is found by asking what a
   * little more heat would do: where mist forms, that holds the temperature up.
   */
  function mixIn(p, more, Ta, Ma, dt) {
    const P = pressAt(p.H) / p.f,
      air = (p.m * Ma * 1005) / p.a.M, // J/K of as many moles of air
      bit = 200,
      T1 = C.state(p.k, p.h + bit, P).T,
      Cv = min(p.m * 5e5, (p.m * bit) / max(1e-6, T1 - C.state(p.k, p.h, P).T)),
      fresh = air * more + 0.25 * dt * (Cv + air * p.f), // and some passes without mixing
      dT = ((Ta - p.T) * fresh) / (Cv + air * p.f + fresh),
      // never further than to what it would be at the air's own temperature
      end = p.m * (C.energy(p.k, Ta, P) - p.h),
      q = dT < 0 ? max(Cv * dT, min(0, 0.7 * end)) : min(Cv * dT, max(0, 0.7 * end)); // prettier-ignore
    p.h += q / p.m;
    Room.give(p.x, p.y, -q);
  }
  /** gas and plasma: with the air, up or down by their weight, and ever thinner */
  function drift(dt) {
    const puffs = list.filter((p) => p.gas && !p.dead);
    for (const p of puffs) {
      const H = p.H,
        P = pressAt(H),
        Ta = airAt(H, p.x, p.y),
        [u, v] = H ? [0, 0] : Room.flow(p.x, p.y),
        rel = hypot(p.vx - u, p.vy - v);
      const Ma = Room.still()?.M ?? AIR,
        a = (P * Ma) / (C.R * Ta),
        own = (P / (C.R * p.T)) * (p.a.M / p.f + Ma * (1 - 1 / p.f)) / (1 + p.i), // prettier-ignore
        lift = (g * (a - own)) / (own + 0.5 * a);
      if (P > 3000) p.vy += dt * max(-14, min(14, lift));
      // it is stopped by the air it pushes through, and that stirs some of it in
      const k = exp(-dt * (0.4 + (0.9 * rel) / max(0.05, p.r)));
      if (!H || P > 3000) {
        p.vx = u + (p.vx - u) * k + rnd(0.5) * sqrt(dt);
        p.vy = v + (p.vy - v) * k + rnd(0.5) * sqrt(dt);
        if (!H) {
          const more = p.f * ((2 * dt * (0.07 * rel + 0.035)) / max(0.04, p.r));
          p.f += more;
          mixIn(p, more, Ta, Ma, dt);
        }
      } else {
        // hardly any air: it flies about by itself, from wall to wall
        p.vx += rnd(9) * sqrt(dt);
        p.vy += rnd(9) * sqrt(dt);
        const s = hypot(p.vx, p.vy);
        if (s > 1.6) (p.vx *= 1.6 / s), (p.vy *= 1.6 / s);
      }
      p.x0 = p.x;
      p.y0 = p.y;
      p.x += dt * p.vx;
      p.y += dt * p.vy;
      for (const w of near(p, 0.1))
        if (out(p, w, 0.03)) {
          const [ax, ay, bx, by] = w,
            l = hypot(bx - ax, by - ay) || 1,
            [i, j] = [(bx - ax) / l, (by - ay) / l],
            s = p.vx * i + p.vy * j;
          p.vx = s * i;
          p.vy = s * j;
        }
    }
    // they need room: a heavy gas lies in a layer, and does not fall into one point
    for (let i = 0; i < puffs.length; i++) {
      const p = puffs[i];
      for (let n = 0; n < 5; n++) {
        const o = puffs[(random() * puffs.length) | 0],
          dx = p.x - o.x,
          dy = p.y - o.y,
          r = hypot(dx, dy),
          R = 0.7 * min(p.r + o.r, 0.8);
        if (o === p || r > R || !r || o.H !== p.H) continue;
        const k = ((1 - r / R) * dt * 5 * puffs.length) / 60 / r;
        const j = min(k, 0.6 / r);
        p.vx += j * dx;
        p.vy += j * dy;
        o.vx -= j * dx;
        o.vy -= j * dy;
      }
    }
  }

  // ---------------------------------------------------------------- heat
  /** what is hot or cold by itself: {x, y, w, h, T, C, take(J)} (heat pumps, plates) */
  const stoves = [];
  /** what an ear would be told (sounds.js): how much boiled since the last time, and where, kg */
  const heard = { kg: 0, x: 0, y: 0, hot: 0 },
    tell = (p, kg) => {
      heard.kg += kg;
      heard.x += kg * p.x;
      heard.y += kg * p.y;
      // on something far hotter than itself it sizzles
      for (const s of stoves)
        if (s.T > p.T + 60 && abs(s.x - p.x) < s.w + p.d && abs(s.y - p.y) < s.h + 2 * p.d) heard.hot += kg; // prettier-ignore
    };
  function heat(dense, dt) {
    for (let k = 0; k < np; k++) {
      const p = now1[PA[k]],
        o = now1[PB[k]],
        r = hypot(p.x - o.x, p.y - o.y);
      if (r > 0.75 * (p.d + o.d)) continue;
      const metal = (x) => (x.a.n === 1 && x.a.Tm > 200 && x.a.rs > 900 && x.k !== "lava" ? 5 : 1), // prettier-ignore
        slow = (x) => (metal(x) * (x.solid ? 0.35 : 1)),
        Cp = min(p.m * (p.solid ? p.a.cs : p.a.cl), o.m * (o.solid ? o.a.cs : o.a.cl)), // prettier-ignore
        q = 0.2 * Cp * (p.T - o.T) * -Math.expm1(-dt * 3 * min(slow(p), slow(o))); // prettier-ignore
      p.h -= q / p.m;
      o.h += q / o.m;
    }
    for (const p of list) {
      if (p.dead) continue;
      const H = p.H,
        P = pressAt(H),
        T = airAt(H, p.x, p.y),
        Cp = p.m * (p.gas ? p.a.cg : p.solid ? p.a.cs : p.a.cl);
      let q;
      if (p.gas) {
        // it is mixed with the air: soon as warm as that
        q = !H || P < 3000 ? 0 : Cp * (T - p.T) * -Math.expm1(-dt * (1.1 + (p.i > 0.01 ? 0 : 0.6)) * min(1, P / 5e4)); // prettier-ignore
        if (p.T > 1500) {
          // it shines its heat away, ions most of all
          const J = p.m * p.a.cg * p.T * min(0.5, dt * (0.25 + 0.9 * p.i));
          p.h -= J / p.m;
          lost += J;
        }
      } else {
        // both faces of it, and those at the edge all round
        const A = 2 * p.d * p.d,
          rad = 5.67e-8 * 0.8 * (T ** 4 - p.T ** 4) * A * 4,
          G = 10 * QUICK * A * min(1, sqrt(P / 101325)) * (T - p.T > 80 ? 1.6 : 1); // prettier-ignore
        q = Cp * (T - p.T) * -Math.expm1((-dt * G) / Cp);
        const J = max(-0.2 * Cp * p.T, dt * rad);
        p.h += J / p.m;
        if (p.T > 900) lost -= J;
        else give(H, p.x, p.y, -J);
        // an open surface dries, and that cools it
        if (!p.solid ? p.l > 0.5 : p.s > 0.9) {
          const kg = C.dries(p.k, p.T, P, H ? 0 : wet(p.k, T), 10) * A * dt * 3 * (H ? 0.2 : p.nn < 6 ? 1 : 0.3); // prettier-ignore
          if (kg > 0 && kg < 0.2 * p.m && P > C.vapour(p.k, p.T)) {
            const a = p.a,
              hv = a.hg + a.cg * p.T;
            p.h = (p.h * p.m - kg * hv) / (p.m - kg);
            p.m -= kg;
            p.dry = (p.dry ?? 0) + kg;
            // now and then it can be seen
            if (p.dry > 0.03 * (p.m0 ?? p.m)) {
              vapour(p.k, p.dry, p.x + rnd(p.d), p.y + 0.6 * p.d, hv, P, { vy: 0.12, H }); // prettier-ignore
              p.dry = 0;
            }
          }
        }
      }
      if (q) {
        p.h += q / p.m;
        give(H, p.x, p.y, -q);
      }
      for (const s of stoves) {
        const x = abs(p.x - s.x) - s.w,
          y = abs(p.y - s.y) - s.h,
          far = max(x, y) - (p.gas ? 0.12 : 0.7 * p.d);
        if (far > 0) continue;
        const Q = Cp * (s.T - p.T) * -Math.expm1(-dt * (s.quick ?? 6) * (p.gas && s.T > p.T ? 0.1 : 1)),
          J = max(-abs(s.most ?? Infinity) * dt, min((s.most ?? Infinity) * dt, Q)); // prettier-ignore
        p.h += J / p.m;
        s.take(J);
        if (p.gas && s.T < p.T && p.s + p.l > 0.35) p.wets = true;
      }
      p.h = max(p.h, 1);
    }
  }
  /** what of it is in the room's air already: of water, half of what the air can hold */
  const wet = (k, T) =>
    k === "water" && Room.oxygen() ? 0.5 * C.vapour("water", min(T, 293)) : 0;

  // ---------------------------------------------------------------- from one state to another
  function turn() {
    const n = list.length;
    for (let i = 0; i < n; i++) {
      const p = list[i];
      if (p.dead) continue;
      const P = pressAt(p.H);
      know(p, P);
      if (!p.gas) {
        if (p.g <= 0) continue;
        const full = p.m0 ?? p.m,
          kg = p.g * p.m;
        // a little of it goes into the bubble it is blowing already, if that is still there
        const own = p.puff;
        if (
          kg > full / 60 &&
          own &&
          !own.dead &&
          own.gas &&
          own.m < full / 6 &&
          hypot(own.x - p.x, own.y - p.y) < 0.12 + p.d
        ) {
          // prettier-ignore
          const hv = p.a.hg + p.a.cg * p.T;
          p.h = (p.h * p.m - kg * hv) / (p.m - kg);
          p.m -= kg;
          own.h = (own.h * own.m + kg * hv) / (own.m + kg);
          own.m += kg;
          know(p, P);
          know(own, P);
          if (p.m > 0.12 * full) continue;
        }
        if (kg < full / 14 && p.g < 0.97) continue;
        const a = p.a,
          hv = a.hg + a.cg * p.T;
        if (p.g > 0.85 || p.m - kg < 0.12 * (p.m0 ?? p.m)) {
          // all of it is gas now
          p.gas = true;
          p.solid = false;
          p.bonds = null;
          p.f = 1;
          p.age = 0;
          dirty = true;
          p.vy += 0.25;
          know(p, P);
          continue;
        }
        p.h = (p.h * p.m - kg * hv) / (p.m - kg);
        p.m -= kg;
        tell(p, kg);
        p.puff = vapour(p.k, kg, p.x + rnd(p.d), p.y + 0.5 * p.d, hv, P, { vx: p.vx + rnd(0.3), vy: p.vy + 0.3 + 0.3 * random(), H: p.H, m0: p.m0 }); // prettier-ignore
        // it steams from the top, and boils over all of it
        know(p, P);
        continue;
      }
      // gas: mixed away, or back to a liquid
      const dew = p.s + p.l;
      if (
        dew > 0.5 &&
        (p.wets || (p.f < 1.6 && dew > 0.8) || (p.H && dew > 0.7))
      ) {
        // prettier-ignore
        p.gas = false;
        p.wets = false;
        p.f = 1;
        p.vx *= 0.3;
        p.vy *= 0.3;
        p.new = true;
        dirty = true;
        know(p, P);
        if (p.solid) p.new = true;
        continue;
      }
      p.wets = false;
      p.age += 1;
      if (!p.H && p.f > (p.a.gas ? 260 : 110) && p.i < 0.01 && (p.f > 1500 || fogs(p) < 3e-4)) leave(p); // prettier-ignore
    }
    list = list.filter((p) => !p.dead);
    // drops of one kind that touch become one, if one of them is small
    for (let k = 0; k < np; k++) {
      const p = now1[PA[k]],
        o = now1[PB[k]];
      if (p.dead || o.dead || p.gas || o.gas || p.k !== o.k || p.solid !== o.solid) continue; // prettier-ignore
      const [a, b] = p.m < o.m ? [p, o] : [o, p],
        full = max(a.m0 ?? 0, b.m0 ?? 0);
      if (a.m > 0.3 * full || a.m + b.m > 1.25 * full) continue;
      const m = a.m + b.m;
      for (const v of ["h", "vx", "vy"]) b[v] = (a.m * a[v] + b.m * b[v]) / m;
      b.m = m;
      b.m0 = full;
      a.dead = true;
      if (a.solid) dirty = true;
    }
    const [l, r, b] = view,
      wide = r - l;
    for (const p of list)
      if (p.y < b - 3 || p.y > view[3] + 8 || p.x < l - wide || p.x > r + wide) leave(p, true); // prettier-ignore
    if (list.some((p) => p.dead)) list = list.filter((p) => !p.dead);
  }
  function leave(p, off) {
    if (p.solid) dirty = true;
    p.dead = true;
    gone[p.k] = (gone[p.k] ?? 0) + p.m;
    if (off) lost += p.m * p.h;
  }
  /** which share of a level place is covered by liquids and solids */
  function covers(x, y, w) {
    let s = 0;
    for (const p of list)
      if (!p.gas && abs(p.x - x) < w && p.y > y - 0.05 && p.y < y + 0.8 * p.d + 0.05) s += p.d; // prettier-ignore
    return min(1, s / (2 * w));
  }
  const DAMP = 0.5 * C.vapour("water", 293); // Pa of water in the air of a room
  /** kg of droplets in 1 m³ that a cold gas makes of the damp in the air it is mixed with */
  function fogs(p) {
    if (p.H || p.T > 285 || !Room.oxygen() || Room.press() < 2e4) return 0;
    const over =
      DAMP * (1 - 1 / p.f) - (p.T < 150 ? 0 : C.vapour("water", p.T));
    return over > 0 ? (over * 0.018) / (C.R * p.T) : 0;
  }
  /** pressure of the vapour in a closed space, Pa, over V m³ */
  function pressure(c, V) {
    let n = 0;
    for (const p of list)
      if (p.gas && p.H?.id === c.id) n += ((p.m * p.g) / p.a.M) * p.T;
    return (n * C.R) / V;
  }
  /** a pump takes a share of the vapour in a space with it: gives what it took */
  function draw1(c, share) {
    const took = {};
    for (const p of list)
      if (p.gas && p.H?.id === c.id) {
        const kg = p.m * share,
          t = (took[p.k] ??= { kg: 0, J: 0 });
        t.kg += kg;
        t.J += kg * p.h;
        p.m -= kg;
        if (p.m < 2e-6) p.dead = true;
      }
    return took;
  }

  let turnNo = 0;
  function step(dt) {
    follow();
    if (dt > 0 && !ckt.path.length) pour(dt);
    if (!list.length || !(dt > 0)) return;
    turnNo++;
    solids();
    list.forEach((p, i) => {
      p.nr = i;
      if ((i + turnNo) % 8 === 0 || p.H === undefined) p.H = homeOf(p);
    });
    const dense = list.filter((p) => !p.gas),
      n = max(1, min(6, Math.ceil(dt / (1 / 240))));
    if (dense.length) {
      flowAll(dense, dt, n);
    } else np = 0;
    drift(dt);
    heat(dense, dt);
    turn();
    intoTubs();
  }
  /** a drop that falls into a tub of the same liquid is part of what is in it */
  const TUB = { water: ["pure", "tap", "sea"], ethanol: ["ethanol"], acetone: ["acetone"], mercury: ["Hg"], bromine: ["bromine"] }; // prettier-ignore
  function intoTubs() {
    const tubs = ckt.comps.filter((c) => c.type === "tub").map((c) => [c, tubOf(c)]); // prettier-ignore
    if (!tubs.length) return;
    for (const p of list) {
      if (p.gas || p.solid) continue;
      for (const [c, B] of tubs)
        if (
          B.level > 0.02 &&
          p.x > B.x0 &&
          p.x < B.x0 + B.W &&
          p.y > B.y0 &&
          p.y < B.top &&
          TUB[p.k]?.includes(B.main)
        ) {
          // prettier-ignore
          // as deep as the tub is: the sheet is only a slice of it
          const kg = (p.m / THIN) * B.deep;
          c.S.T = (B.kg * c.S.T + kg * p.T) / (B.kg + kg);
          c.S.kg[B.main] = (c.S.kg[B.main] ?? 0) + kg;
          p.dead = true;
          break;
        }
    }
    list = list.filter((p) => !p.dead);
  }
  const KIND = { pure: "water", tap: "water", sea: "water", ethanol: "ethanol", acetone: "acetone", bromine: "bromine", Hg: "mercury" }; // prettier-ignore
  const owed = new WeakMap();
  /** what boils or dries out of a tub is seen as well */
  function steam(c, main, kg, x0, x1, y) {
    const k = KIND[main],
      deep = c.props.deep / 100;
    if (!k || !(kg > 0)) return;
    const o = (owed.get(c) ?? 0) + (kg / deep) * THIN,
      bit = 1.2e-3;
    owed.set(c, o % bit);
    const a = C.S[k];
    for (let i = 0; i < min(4, floor(o / bit)); i++)
      vapour(k, bit, x0 + random() * (x1 - x0), y + 0.03, a.hg + a.cg * (c.S.T ?? 293), pressAt(homeAt(c.x, y + 0.03)), { vy: 0.25 }); // prettier-ignore
  }
  /**
   * Heat between a body and the liquids, ice and hot plates it touches. Gives its new temperature and how
   * much of it is touched, 0 to 1. `C` is the J/K of the slice of it that the sheet shows.
   */
  function touch({ x, y, a = 0, w = 0, h = 0, r = 0 }, T, C1, dt) {
    const [i, j] = [cos(a), sin(a)],
      far = (px, py) => {
        const u = (px - x) * i + (py - y) * j,
          v = (py - y) * i - (px - x) * j;
        return hypot(max(0, abs(u) - w / 2), max(0, abs(v) - h / 2)) - r;
      },
      round = r ? 2 * PI * r : 2 * (w + h);
    let share = 0;
    for (const p of list) {
      if (p.gas || far(p.x, p.y) > 0.8 * p.d) continue;
      const part = min(1, p.d / round),
        // it can only take or give what it has: a fifth of what boils it, at most
        most = 0.2 * p.m * (p.solid ? 3e5 : 2e5),
        J = max(-most, min(most, C1 * (T - p.T) * -Math.expm1(-dt * part * 9)));
      p.h = max(1, p.h + J / p.m);
      T -= J / C1;
      share += part;
    }
    for (const s of stoves)
      if (
        far(s.x, s.y) < max(s.w, s.h) + 0.03 &&
        far(max(s.x - s.w, min(s.x + s.w, x)), s.y) < s.h + 0.03
      ) {
        // prettier-ignore
        const J = C1 * (T - s.T) * -Math.expm1(-dt * 2);
        T -= J / C1;
        s.take(-J);
        share += 0.3;
      }
    return [T, min(1, share)];
  }
  return {
    THIN, step, follow, reset, give, vapour, homeAt, pressAt, airAt, pressure, draw1, steam, touch, stoves, heard, fogs, covers, has, sub, near,
    get list() { return list; },
    get lost() { return lost; },
    get gone() { return gone; },
    get bodies() { return bodies; },
    /** all the energy in it, J, and its mass, kg: for the books */
    get books() {
      let [E, m] = [0, 0];
      for (const p of list) (E += p.m * p.h), (m += p.m);
      return { E, m };
    },
  }; // prettier-ignore
})();
