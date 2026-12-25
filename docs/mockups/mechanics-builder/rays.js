/*
 * Heat that travels as light. Every warm body shines εσT⁴; what lands on another warms it, and the
 * ground takes in sunlight and passes its warmth on to the air above it.
 *
 * Between two bodies with surfaces A₁ and A₂ a distance d apart: each shows a quarter of its surface
 * to any side (Cauchy), so P = ε₁ε₂σ(T₁⁴ − T₂⁴) · (A₁/4)(A₂/4)/(πd²).
 */
const Rays = (() => {
  const { min, max, hypot, abs, sqrt, PI, exp } = Math,
    SIGMA = 5.670374419e-8,
    HC = 10; // W/(m² K), still air on a surface, as everywhere here
  let ground = null, // {x0, dx, n, T: layers of each column}
    walls = [],
    look = 0,
    sunIn = 0; // W/m² of ground
  /** boxes that stop light: [x, y, half width, half height, turned, who] */
  function blockers() {
    const out = [];
    for (const c of ckt.comps)
      if (c.type === "rfloor")
        out.push([
          c.x,
          c.y,
          c.props.w / 2,
          c.props.h / 2,
          (c.props.deg * PI) / 180,
          c,
        ]);
      else if (c.type === "tub") {
        const t = tubOf(c);
        out.push([c.x, c.y, t.W / 2, (c.props.h * ckt.u) / 2, 0, c]);
      } else if (c.type === "crate" && c.S?.tree) {
        const b = c.S.tree.bodies[0];
        out.push([b.X, b.Y, c.props.w / 2, c.props.h / 2, b.a, c]);
      }
    if (N?.n)
      for (const s of solids())
        out.push([s.x, s.y, ...(s.box ?? [s.r, s.r]), s.chi, null]);
    return out;
  }
  /** does something stand between two points? */
  function shaded(x0, y0, x1, y1, a, b) {
    for (const [x, y, w, h, t, who] of walls) {
      if (who && (who === a || who === b)) continue;
      const c = Math.cos(t),
        s = Math.sin(t),
        px = c * (x0 - x) + s * (y0 - y),
        py = c * (y0 - y) - s * (x0 - x),
        dx = c * (x1 - x0) + s * (y1 - y0),
        dy = c * (y1 - y0) - s * (x1 - x0);
      let lo = 0,
        hi = 1;
      for (const [p, d, r] of [
        [px, dx, w],
        [py, dy, h],
      ]) {
        if (abs(d) < 1e-12) {
          if (abs(p) > r) hi = -1;
          continue;
        }
        const u = (-r - p) / d,
          v = (r - p) / d;
        lo = max(lo, min(u, v));
        hi = min(hi, max(u, v));
      }
      if (lo < hi) return true;
    }
    return false;
  }
  /** what is warm, or can be warmed: place, surface, how black, and what a joule does to it */
  function bodies(dt, T0) {
    const out = [];
    for (const c of ckt.comps) {
      const S = c.S;
      // under a liquid nothing shines further than the liquid, which has its heat already (room.js)
      if (!S || c.x === undefined || S.dipped) continue;
      if (c.type === "bar" && S.T?.length) {
        const n = S.T.length,
          { L, A } = c.props,
          a = A * 1e-6,
          dx = L / 100 / n,
          [p, q] = [0, 1].map((k) => pinAt(c, k)),
          G = 5; // four lumps of it are enough for how it looks from outside
        for (let g = 0; g < n; g += G) {
          let T = 0;
          for (let j = g; j < g + G; j++) T += S.T[j] / G;
          const u = (g + G / 2) / n;
          out.push({
            c,
            x: p[0] + u * (q[0] - p[0]),
            y: p[1] + u * (q[1] - p[1]),
            T,
            A: 2 * sqrt(PI * a) * dx * G,
            eps: 0.3,
            // its own light it sends to the room already (circuit-core.js), all round: the
            // share that falls on a body instead of on the room is not to leave it twice
            home: S.air ?? T0,
            take: (J) => {
              // the bar's own step uses it, and melts with it if it must
              S.lit ??= new Float64Array(n);
              for (let j = g; j < g + G; j++) S.lit[j] += J / G;
            },
          });
        }
      } else if (c.type === "tub") {
        const t = tubOf(c);
        if (t.kg > 0)
          out.push({
            c,
            x: c.x,
            y: c.y,
            T: S.T,
            A: 2 * (t.W * t.deep + (t.W + t.deep) * t.level),
            eps: 0.95,
            take: (J) => warmTub(t, J),
          });
      } else if (c.type === "thermo") {
        // a small dark bead: it is as warm as the light on it and the air round it make it
        if (!ckt.board?.warm.some((k) => k.show.includes(ckt.at.get(c.id))))
          out.push({
            c,
            x: c.x,
            y: c.y,
            T: S.T ?? S.air,
            A: 1,
            eps: 0.95,
            bead: true,
            take: (J) =>
              (S.T +=
                J / dt / (HC * (S.thin ?? 1) + 4 * 0.95 * SIGMA * S.T ** 3)),
          });
      } else if (c.type === "icebath")
        out.push({
          c,
          x: c.x,
          y: c.y,
          T: 273.15 + c.props.T,
          A: 0.1,
          eps: 0.95,
          take: () => {},
        });
    }
    return out;
  }
  /** what shines at a rate of its own: lamps, flames */
  function lights() {
    const out = [];
    for (const c of ckt.comps)
      if (c.type === "lamp" && c.S?.glow > 0.01)
        out.push({
          c,
          x: c.x,
          y: c.y,
          P: c.S.glow * (1 - Room.kept(max(300, c.S.T ?? 300))),
        });
      else if (c.type === "burner" && c.props.P > 0 && !c.S?.out)
        out.push({ c, x: c.x, y: c.y, P: 0.2 * c.props.P * (c.S?.past ?? 1) });
    for (const f of Blasts.fires)
      if (f.heat && f.t < f.T)
        out.push({ x: f.x, y: f.y, P: (0.3 * f.heat) / f.T });
    return out;
  }
  let moved = 0; // J that went from one body to another
  /*
   * How much of a body's light falls on each other body. It is worked out again only when something
   * has moved. The shares of what one body sends out may not add up to more than all of it, and
   * Aᵢ Fᵢⱼ = Aⱼ Fⱼᵢ has to hold, so a pair is scaled by whichever of its two needs it more.
   */
  let seen = null;
  function views(B, L) {
    const now = [];
    for (const b of B) now.push(b.x, b.y, b.A, b.c.id);
    for (const s of L) now.push(s.x, s.y, s.c?.id);
    if (
      seen &&
      seen.walls === walls &&
      seen.now.length === now.length &&
      now.every((x, i) => x === seen.now[i])
    )
      return seen;
    const n = B.length,
      F = new Float64Array(n * n),
      lit = new Float64Array(n * L.length),
      all = new Float64Array(n);
    for (let i = 0; i < n; i++)
      for (let k = i + 1; k < n; k++) {
        const b = B[i],
          o = B[k];
        if (o.c === b.c || (b.bead && o.bead)) continue;
        if (shaded(b.x, b.y, o.x, o.y, b.c, o.c)) continue;
        const d2 = (b.x - o.x) ** 2 + (b.y - o.y) ** 2,
          // no body gets more than half of what another sends out
          see = min((b.A * o.A) / (16 * PI * d2 || 1e-9), 0.5 * min(b.A, o.A));
        F[i * n + k] = see;
        // a bead is too small to take light from the others
        if (!b.bead && !o.bead) {
          all[i] += see;
          all[k] += see;
        }
      }
    for (let i = 0; i < n; i++)
      for (let k = i + 1; k < n; k++)
        if (!B[i].bead && !B[k].bead)
          F[i * n + k] *= min(1, B[i].A / all[i], B[k].A / all[k]);
    L.forEach((s, j) => {
      let sum = 0;
      for (let i = 0; i < n; i++) {
        const b = B[i];
        if (s.c === b.c || shaded(s.x, s.y, b.x, b.y, s.c, b.c)) continue;
        const d2 = (s.x - b.x) ** 2 + (s.y - b.y) ** 2;
        lit[i * L.length + j] = min(0.5, b.A / (16 * PI * d2 || 1e-9));
        if (!b.bead) sum += lit[i * L.length + j];
      }
      if (sum > 1)
        for (let i = 0; i < n; i++)
          if (!B[i].bead) lit[i * L.length + j] /= sum;
    });
    return (seen = { now, walls, F, lit });
  }
  function step(dt, air, T0, down) {
    if ((look -= dt) <= 0) {
      look = 0.25;
      walls = blockers();
    }
    const B = bodies(dt, T0),
      L = lights(),
      { F, lit } = views(B, L),
      n = B.length;
    for (let i = 0; i < B.length; i++) {
      const b = B[i];
      let J = 0;
      for (let j = 0; j < L.length; j++)
        J += dt * b.eps * L[j].P * lit[i * L.length + j];
      if (J) b.take(J);
      for (let k = i + 1; k < B.length; k++) {
        const o = B[k],
          see = F[i * n + k];
        if (!see) continue;
        const u = dt * b.eps * o.eps * SIGMA * see;
        if (b.home && !o.bead) b.take(u * (b.T ** 4 - b.home ** 4));
        if (o.home && !b.bead) o.take(u * (o.T ** 4 - o.home ** 4));
        if (abs(o.T - b.T) < 0.05) continue;
        const q = u * (b.T ** 4 - o.T ** 4);
        // a bead is too small to change the other
        if (!b.bead) o.take(q);
        if (!o.bead) b.take(-q);
        moved += abs(q);
      }
      if (b.bead && ckt.sun > 0 && !shaded(b.x, b.y, b.x, b.y + 50, b.c))
        b.take((dt * b.eps * ckt.sun) / 4); // a ball shows the sun a quarter of its surface
    }
    earth(dt, air, T0, down, L);
  }

  // ---------------------------------------------------------------- the ground
  const DEEP = 9; // layers, each 1.7 times as thick as the one above; the first is 1 mm
  const thick = Array.from({ length: DEEP }, (_, i) => 1e-3 * 1.7 ** i);
  function earth(dt, air, T0, down, L) {
    const p = parts.find((q) => q.type === "ground"),
      box = Room.box;
    if (!p || !box || p.props.y < box.y0 - 1e-6 || p.props.y > box.y1) {
      ground = null;
      return;
    }
    const y = p.props.y;
    if (
      !ground ||
      ground.x0 !== box.x0 ||
      ground.dx !== box.dx ||
      ground.y !== y
    )
      ground = {
        x0: box.x0,
        dx: box.dx,
        y,
        n: box.nx,
        T: Array.from({ length: box.nx }, () =>
          new Float64Array(DEEP).fill(T0)
        ),
        lit: new Float32Array(box.nx),
      };
    const m = STUFF[p.mat ?? "concrete"] ?? STUFF.concrete,
      dark = 0.7, // of sunlight, taken in; of heat, 0.9
      eps = 0.9,
      S = ckt.sun,
      thin = air?.rho > 0 ? min(1, sqrt(air.rho / 1.2)) : 0,
      n = DEEP;
    if (look === 0.25 || ground.fresh === undefined) {
      ground.fresh = false;
      for (let i = 0; i < ground.n; i++) {
        const x = ground.x0 + (i + 0.5) * ground.dx;
        ground.lit[i] = shaded(x, y + 1e-3, x, y + 60) ? 0 : 1;
      }
    }
    let hot = 0;
    const a = new Float64Array(n),
      c = new Float64Array(n);
    for (let i = 0; i < ground.n; i++) {
      const T = ground.T[i],
        x = ground.x0 + (i + 0.5) * ground.dx,
        near = Room.temp(x, y + ground.dx / 2);
      let q = dark * S * ground.lit[i] + eps * (down - SIGMA * T[0] ** 4);
      for (const s of L) {
        const dx = s.x - x,
          h = s.y - y;
        if (h <= 0) continue;
        const d2 = dx * dx + h * h;
        if (shaded(s.x, s.y, x, y + 1e-3, s.c)) continue;
        q += (dark * s.P * h) / (4 * PI * d2 * sqrt(d2));
      }
      // conduction down, implicit; the top also loses to the air
      const h = HC * thin,
        r0 = 4 * eps * SIGMA * T[0] ** 3; // how its own light grows with T
      for (let j = 0; j < n; j++) {
        const up = j ? (2 * m.k) / (thick[j] + thick[j - 1]) : 0,
          dn = j < n - 1 ? (2 * m.k) / (thick[j] + thick[j + 1]) : 0,
          C = (m.rho * m.c * thick[j]) / dt;
        let b = C + up + dn,
          f = C * T[j];
        if (!j) {
          b += h + r0;
          f += q + r0 * T[0] + h * near;
        }
        const w = b - (j ? up * c[j - 1] : 0);
        c[j] = dn / w;
        a[j] = (f + (j ? up * a[j - 1] : 0)) / w;
      }
      for (let j = n - 1; j >= 0; j--)
        T[j] = a[j] + (j < n - 1 ? c[j] * T[j + 1] : 0);
      if (abs(T[0] - near) > 0.02)
        Room.give(
          x,
          y + ground.dx / 2,
          h * (T[0] - near) * ground.dx * Room.depth * dt
        );
      hot = max(hot, abs(T[0] - T0));
    }
    ground.hot = hot;
  }
  /** the ground's skin, tinted by how warm it is */
  function draw(m, T0) {
    if (!ground || !(ground.hot > 0.3) || layers.heat === false) return;
    const o = octx;
    o.save();
    for (let i = 0; i < ground.n; i++) {
      const t = ground.T[i][0] - T0;
      if (abs(t) < 0.2) continue;
      const [x, y] = m.px(ground.x0 + i * ground.dx, ground.y);
      o.globalAlpha = 0.75 * (1 - exp(-abs(t) / 15));
      o.fillStyle = t > 0 ? "#e2662c" : "#4285d6";
      o.fillRect(x, y, ground.dx * m.scale + 0.5, 6);
    }
    o.restore();
  }
  return {
    step,
    draw,
    shaded,
    reset: () => {
      ground = null;
      look = 0;
      moved = 0;
    },
    get ground() {
      return ground;
    },
    get moved() {
      return moved;
    },
  };
})();
