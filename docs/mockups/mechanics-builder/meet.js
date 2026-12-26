/*
 * Where the fluids of the sheet and its bodies meet. A tub, a water tank and a flow tunnel are no
 * boxes of their own: what falls in is held by their walls, floats or sinks, and is carried by what
 * flows there; the liquid rises by what is put into it, takes the heat of the rubbing, and runs over.
 * Falling water pushes what it hits.
 *
 * A body in a fluid, with the speed u it has against that fluid:
 *   m dv/dt = … + (ρ − ρ_board) V g − ½ρC_dA|u|u − 6πηr u − ½ρV du/dt
 * with V and A the part of it that is under the surface. It is solved with the step, for the speed at
 * its end, so no fluid is ever too thick. A wall takes away no more speed than would carry the body
 * through it before the next step, and gives back what the two materials do (Thornton).
 */
const Meet = (() => {
  const { PI, min, max, hypot, abs } = Math;
  const EVERY = 1 / 480; // s between two looks
  /** tubs and tanks: {c, x0, y0, W, H, deep, top, rho, eta, tub} */
  function vessels() {
    const out = [];
    for (const c of ckt.comps)
      if (c.type === "tub") {
        const B = tubOf(c),
          a = STUFF[B.main];
        out.push({
          ...B,
          c,
          tub: B,
          rho: a.rho,
          eta: a.eta ?? 1e-3,
        });
      } else if (c.type === "wtank") {
        const T = Hydro.tankOf(c);
        out.push({
          ...T,
          c,
          deep: c.props.deep,
          rho: Hydro.RHO,
          eta: Hydro.MU,
        });
      }
    return out;
  }
  /** a chamber's wall has two faces, and a lid */
  const shell = (B) =>
    [0, B.thick].flatMap((t) => {
      const [a, b, d, e] = [B.x0 - t, B.y0 - t, B.x0 + B.W + t, B.y0 + B.H + t];
      return [
        [a, b, d, b],
        [d, b, d, e],
        [d, e, a, e],
        [a, e, a, b],
      ];
    });
  const box = (V) => [
    // its walls, from the rim down, along the floor and up again
    [V.x0, V.y0 + V.H, V.x0, V.y0],
    [V.x0, V.y0, V.x0 + V.W, V.y0],
    [V.x0 + V.W, V.y0, V.x0 + V.W, V.y0 + V.H],
  ];
  /** the walls for bars and joints: planes with two ends (frames-core.js), met from both sides */
  function floors() {
    const out = [],
      side = (nx, ny, d, lo, hi) =>
        out.push({ nx, ny, d, lo, hi, mu: 0.4, thick });
    let thick = 0.004;
    for (const c of ckt.comps) {
      if (c.type !== "tub" && c.type !== "wtank") continue;
      const u = ckt.u,
        W = c.props.w * u,
        H = c.props.h * u,
        x0 = c.x - W / 2,
        y0 = c.y - H / 2;
      side(0, 1, y0, x0, x0 + W);
      side(0, -1, -y0, -x0 - W, -x0);
      for (const x of [x0, x0 + W]) {
        side(1, 0, x, -y0 - H, -y0);
        side(-1, 0, -x, y0, y0 + H);
      }
    }
    for (const B of Vacuum.walls()) {
      thick = B.thick / 2;
      const [a, b, d, e] = [B.x0, B.y0, B.x0 + B.W, B.y0 + B.H],
        w = B.thick;
      // from within
      side(0, 1, b, a, d);
      side(0, -1, -e, -d, -a);
      side(1, 0, a, -e, -b);
      side(-1, 0, -d, b, e);
      // and from without
      side(0, -1, w - b, -d - w, w - a);
      side(0, 1, e + w, a - w, d + w);
      side(-1, 0, w - a, b - w, e + w);
      side(1, 0, d + w, -e - w, w - b);
    }
    return out;
  }
  /** the same walls for robots: thin boxes */
  const slabs = () => [
    ...Vacuum.walls().flatMap(({ x0, y0, W, H, thick: w }) =>
      [
        [x0 - w, y0 - w, x0 + W + w, y0],
        [x0 - w, y0 + H, x0 + W + w, y0 + H + w],
        [x0 - w, y0, x0, y0 + H],
        [x0 + W, y0, x0 + W + w, y0 + H],
      ].map(([a, b, d, e]) => [
        [a, b],
        [d, b],
        [d, e],
        [a, e],
      ])
    ),
    ...ckt.comps
      .filter((c) => c.type === "tub" || c.type === "wtank")
      .flatMap((c) => {
        const u = ckt.u,
          w = (c.props.w * u) / 2,
          h = (c.props.h * u) / 2,
          t = 0.02,
          slab = (a, b, d, e) =>
            [
              [a, b],
              [d, b],
              [d, e],
              [a, e],
            ].map(([x, y]) => [c.x + x, c.y + y]);
        return [
          slab(-w - t, -h - t, w + t, -h),
          slab(-w - t, -h, -w, h),
          slab(w, -h, w + t, h),
        ];
      }),
  ];

  // ---------------------------------------------------------------- the air at a place
  const tunnels = () => ckt.comps.filter((c) => c.type === "tunnel");
  /** the tunnel's flow at a place: {rho, eta, v}, or null outside */
  function inTunnel(c, x, y) {
    const p = c.props,
      w = p.w * ckt.u,
      h = p.h * ckt.u,
      a = (x - c.x) / w + 0.5,
      b = (y - c.y) / h + 0.5;
    if (a < 0 || a > 1 || b < 0 || b > 1) return null;
    const F = Tunnel.live.get(c.id)?.field;
    let v = [0, 0];
    if (F) {
      const i = min(F.nx - 1, (a * F.nx) | 0),
        j = min(F.ny - 1, (b * F.ny) | 0),
        k = 2 * (i + F.nx * j);
      v = [p.U * F.v[k], p.U * F.v[k + 1]];
    }
    return { rho: p.rho, eta: (p.rho * p.U * p.d * 1e-3) / p.Re, v };
  }
  /** the wind at a place: what blows over the board, and what heat and tunnels make of it */
  function wind(x, y) {
    const [u, v] = Room.flow(x, y);
    return [env.wind + u, v];
  }

  // ---------------------------------------------------------------- what is in what
  /** how much of a ball is under a surface `d` above its lowest point */
  const sunk = (r, d) => {
    const h = max(0, min(2 * r, d));
    return (PI * h * h * (3 * r - h)) / 3;
  };
  let bodies = [],
    of = null;
  /** the machines' balls, bobs and hanging blocks */
  function list() {
    if (of === sys) return bodies;
    of = sys;
    bodies = [];
    const n = sys.coords.length,
      add = (id, r, m, V, mat, p) => {
        const free = p.type === "ball",
          ix = free ? coordIndex(id, "x") : -1,
          iy = free ? coordIndex(id, "y") : -1;
        bodies.push({
          id,
          r,
          m,
          V,
          s: Math.cbrt((3 * V) / 4 / PI), // as wide as it is for what flows past
          // what the board's air has to do with it (engine.ts goes by the size it draws)
          Va: p.mat || p.type === "ball" ? (4 / 3) * PI * r ** 3 : 0,
          mat,
          free: ix >= 0 && iy >= 0 && !sys.locked.length ? [ix, iy] : null,
          turn: free ? coordIndex(id, "turn") : -1,
          air: sys.air.find((s) => s.part === id),
        });
      };
    if (!n) return bodies;
    for (const p of parts) {
      if ((isBob(p) || p.type === "ball") && p.props.m > 0 && !p.tank) {
        const r = E.bobSize(p);
        // a bob is drawn larger than it is: what it pushes aside is its mass by its density
        const V =
          p.type === "ball"
            ? (4 / 3) * PI * r ** 3
            : p.props.m / STUFF[p.mat ?? "steel"].rho;
        add(p.id, r, p.props.m, V, p.mat, p);
      }
      if (p.type === "pulley")
        for (const [s, m] of [
          ["a", p.props.m1],
          ["b", p.props.m2],
        ]) {
          const h = E.blockSize(m);
          add(`${p.id}:${s}`, h / 2, m, m / STUFF.steel.rho, "steel", p);
        }
    }
    return bodies;
  }
  /** how fast a push on it moves it: the 2 × 2 of its inverse mass there */
  function ease(b) {
    if (b.free) {
      const k = 1 / (b.m + 0.5 * env.air * b.Va);
      return [k, 0, k];
    }
    const G = giveOf({ id: b.id });
    return [G[0][0], (G[0][1] + G[1][0]) / 2, G[1][1]];
  }
  function push(b, jx, jy) {
    if (b.d) {
      b.d.vx += jx / b.d.m;
      b.d.vy += jy / b.d.m;
    } else if (b.free) {
      const k = 1 / (b.m + 0.5 * env.air * b.Va);
      w[b.free[0]] += k * jx;
      w[b.free[1]] += k * jy;
    } else blow(pushOn(b.id, jx, jy, 1));
  }
  const placeOf = (b) =>
    b.d ? [b.d.x, b.d.y] : b.free ? [q[b.free[0]], q[b.free[1]]] : posOf(b.id);
  const speedOf = (b) =>
    b.d
      ? [b.d.vx, b.d.vy]
      : b.free
        ? [w[b.free[0]], w[b.free[1]]]
        : kinematics(b.id).v.map((f) => f(q, w, Z, P.p));
  /** one body and all that it is in, for h seconds */
  function one(b, h, all, tubes) {
    const [x, y] = placeOf(b),
      r = b.r;
    let v = null,
      R = null,
      wet = 0,
      ma = 0; // kg of fluid that go along
    const now = [0, 0, 0, 0]; // N, from the fluid and from the walls
    const start = () => {
        v = speedOf(b);
        R = b.d ? [1 / b.m, 0, 1 / b.m] : ease(b);
      },
      kick = (jx, jy, kind) => {
        now[kind] += jx / h;
        now[kind + 1] += jy / h;
        if (kind && ma) {
          // a wall stops the water that goes along too: it pushes that much harder, the water back
          const bx = (ma * (R[0] * jx + R[1] * jy)) / h,
            by = (ma * (R[1] * jx + R[2] * jy)) / h;
          now[2] += bx;
          now[3] += by;
          now[0] -= bx;
          now[1] -= by;
        }
        const a = [v[0] + R[0] * jx + R[1] * jy, v[1] + R[1] * jx + R[2] * jy];
        push(b, jx, jy);
        // the work of a blow is the push times the mean of the speeds before and after
        if (!b.d) Win += (jx * (v[0] + a[0]) + jy * (v[1] + a[1])) / 2;
        v = a;
      },
      /** share of it that is under, and the fluid it is in */
      fluid = (rho, eta, part, vf, still) => {
        if (!v) start();
        const V = part * b.V,
          k0 =
            6 * PI * eta * b.s * part +
            // What bobs in a surface makes waves, and they carry its motion off: about a fifth of
            // the water it stirs, times its rhythm √(g/r), for a ball half under
            (still === undefined
              ? 0
              : 0.8 *
                part *
                (1 - part) *
                rho *
                (b.V / 2) *
                Math.sqrt(abs(g) / r)),
          k1 = 0.5 * rho * 0.47 * PI * b.s * b.s * part,
          along = 0.5 * rho * V,
          // the board's air has lifted it already
          up = (rho * b.V - env.air * b.Va) * part * g;
        // the fluid that goes along has to be sped up by whatever speeds up the body, its weight too:
        // it counts from the speed at the last look
        const was = b.last ?? v;
        let a = v;
        for (let i = 0; i < 4; i++) {
          const k = k0 + k1 * hypot(a[0] - vf[0], a[1] - vf[1]),
            c = h * k + along,
            bx = h * k * vf[0] + along * was[0],
            by = h * k * vf[1] + along * was[1] + h * up,
            // (1 + R c) v′ = v + R b
            A = 1 + R[0] * c,
            B = R[1] * c,
            D = 1 + R[2] * c,
            X = v[0] + R[0] * bx + R[1] * by,
            Y = v[1] + R[1] * bx + R[2] * by,
            q = A * D - B * B;
          a = [(D * X - B * Y) / q, (A * Y - B * X) / q];
        }
        const k = k0 + k1 * hypot(a[0] - vf[0], a[1] - vf[1]),
          jx = -h * k * (a[0] - vf[0]) - along * (a[0] - was[0]),
          jy = -h * k * (a[1] - vf[1]) - along * (a[1] - was[1]) + h * up;
        kick(jx, jy, 0);
        ma += along;
        wet += part;
        // what the rubbing takes ends as heat in the liquid
        if (still) still(h * k * (a[0] ** 2 + a[1] ** 2));
      };
    let thin = 1; // the air round it, of the air of the board
    for (const V of all) {
      if (
        x + r < V.x0 - 0.5 ||
        x - r > V.x0 + V.W + 0.5 ||
        y + r < V.y0 - 0.5 ||
        y - r > V.y0 + V.H + 0.5
      )
        continue;
      const inside = x > V.x0 && x < V.x0 + V.W && y > V.y0;
      if (V.air < 1 && inside && y < V.y0 + V.H) {
        // the air that is not there does not lift it, nor has it to be sped up with it (half of it is)
        thin = V.air;
        if (b.Va) {
          if (!v) start();
          kick(0, -h * (1 - thin) * 1.5 * env.air * b.Va * g, 0);
        }
      }
      if (inside && V.level > 0 && y - r < V.top) {
        const part = sunk(r, V.top - y + r) / ((4 / 3) * PI * r ** 3);
        V.S.next = (V.S.next ?? 0) + part * b.V;
        fluid(V.rho, V.eta, part, [0, 0], (J) => (V.heat = (V.heat ?? 0) + J));
      }
      if (!env.collide) continue;
      for (const [ax, ay, bx, by] of V.air === undefined ? box(V) : shell(V)) {
        const dx = bx - ax,
          dy = by - ay,
          t = max(
            0,
            min(1, ((x - ax) * dx + (y - ay) * dy) / (dx * dx + dy * dy))
          ),
          nx = x - ax - t * dx,
          ny = y - ay - t * dy,
          l = hypot(nx, ny);
        if (!(l > 0)) continue;
        const gap = l - r,
          [i, j] = [nx / l, ny / l];
        if (!v) {
          const s = speedOf(b);
          if (gap + h * (s[0] * i + s[1] * j) >= 0) continue;
          start();
        }
        const vn = v[0] * i + v[1] * j;
        if (gap + h * vn >= 0) continue;
        const give = R[0] * i * i + 2 * R[1] * i * j + R[2] * j * j;
        if (!(give > 1e-12)) continue;
        const slow = -vn < 0.1 + 2 * abs(g) * h,
          law = MT.meeting(b.mat ?? "steel", V.mat ?? "glass", 1 / give, r),
          // out of it again at no more than 0.5 m/s, if it was put there
          to = slow
            ? min(0.5, max(0, -gap - 1e-4) / h, (0.2 * max(0, -gap)) / h) -
              max(0, gap) / h
            : -law.e(-vn) * vn,
          J = max(0, (to - vn) / give);
        // a ball rolls along a wall: its surface goes by at v − rω
        const turns = b.turn >= 0,
          roll = turns ? 5 / 2 / b.m : 0,
          vt = -v[0] * j + v[1] * i - (turns ? r * w[b.turn] : 0),
          gt = R[0] * j * j - 2 * R[1] * i * j + R[2] * i * i + roll,
          T = max(-law.mu * J, min(law.mu * J, gt > 1e-12 ? -vt / gt : 0));
        kick(J * i - T * j, J * j + T * i, 2);
        if (turns) {
          const was = w[b.turn],
            I = 0.4 * b.m * r * r;
          w[b.turn] -= (r * T) / I;
          Win += (I * (w[b.turn] ** 2 - was ** 2)) / 2;
        }
      }
    }
    for (const c of tubes) {
      const F = inTunnel(c, x, y);
      if (F) fluid(F.rho, F.eta, 1, F.v);
    }
    // the pushes as they are shown: a mean over the last twentieth of a second
    b.F ??= [0, 0, 0, 0];
    for (let i = 0; i < 4; i++) b.F[i] += (now[i] - b.F[i]) * min(1, h / 0.05);
    // walls stop the fluid round it as well
    b.last = wet ? v : null;
    if (b.air) {
      // the board's air blows on what is out of the water, as it blows at that place
      b.air.share = thin * max(0, 1 - wet);
      b.air.gust = Room.flow(x, y);
    }
  }

  let owe = 0;
  /** called with the machines' own steps */
  function step(h) {
    if (!N.n) return;
    owe += h;
    if (owe < EVERY - 1e-12) return;
    const dt = owe;
    owe = 0;
    if (!ready.on && !sys.air.length) return;
    for (const b of list()) one(b, dt, ready.met, ready.tubes);
    for (const V of ready.all) settle(V, 0);
  }
  /** how far the liquid has risen: by what is in it */
  function settle(V, dt) {
    const S = V.S,
      area = V.W * V.deep;
    if (dt) return;
    const want = min(
      0.95 * area * V.H,
      (S.next ?? 0) + (S.dip ?? 0) + (S.soft ?? 0)
    );
    S.next = 0;
    // half way at each look, so that a ball that nearly fills its tub finds its level
    S.under =
      abs(want) < 1e-12 && (S.under ?? 0) < 1e-9
        ? 0
        : ((S.under ?? 0) + want) / 2;
    const own = V.tub
      ? Object.entries(S.kg).reduce((s, [k, m]) => s + m / STUFF[k].rho, 0)
      : S.V;
    V.level = min(V.H, own > 0 ? (own + S.under) / area : 0);
    V.top = V.y0 + V.level;
    const more = own + S.under - area * V.H;
    if (!(more > 1e-9) || !(own > 0)) return;
    // over the rim
    const out = min(more, own);
    S.side = -(S.side ?? 1);
    const kg = V.tub ? (out / own) * V.tub.kg : out * V.rho;
    if (V.tub) {
      for (const k in S.kg) S.kg[k] *= 1 - out / own;
      V.tub.kg -= kg;
    } else S.V -= out;
    S.owe = (S.owe ?? 0) + kg;
    if (S.owe > 2e-3) {
      ckt.drops.push({
        x: V.x0 + V.W / 2 + S.side * (V.W / 2 + 0.03),
        y: V.y0 + V.H,
        vx: 0.25 * S.side,
        vy: 0,
        kg: S.owe,
        of: V.tub ? V.tub.main : "tap",
        T: V.tub ? S.T : undefined,
        age: 0,
      });
      S.owe = 0;
    }
  }
  const ready = { on: false, all: [], met: [], tubes: [] };
  /** at the start of a frame: what there is to meet */
  let clock = 0;
  function look() {
    // back at the start: what the water did then is forgotten
    if (t < clock) for (const b of bodies) b.last = null;
    clock = t;
    ready.all = vessels();
    ready.tubes = tunnels();
    ready.met = [...ready.all, ...Vacuum.walls()];
    ready.on = ready.met.length + ready.tubes.length > 0;
  }

  // ---------------------------------------------------------------- robots, crates and loose balls
  /** the part of a convex outline that lies below a surface: [its share, middle x, middle y] */
  function dipped(pts, top) {
    const area = (l) => {
      let A = 0,
        X = 0,
        Y = 0;
      l.forEach(([x, y], i) => {
        const [u, v] = l[(i + 1) % l.length],
          k = x * v - u * y;
        A += k / 2;
        X += ((x + u) * k) / 6;
        Y += ((y + v) * k) / 6;
      });
      return [A, X / A, Y / A];
    };
    const cut = [];
    pts.forEach((p, i) => {
      const o = pts[(i + 1) % pts.length];
      if (p[1] <= top) cut.push(p);
      if (p[1] <= top !== o[1] <= top) {
        const s = (top - p[1]) / (o[1] - p[1]);
        cut.push([p[0] + s * (o[0] - p[0]), top]);
      }
    });
    if (cut.length < 3) return [0, 0, 0];
    const [a, x, y] = area(cut);
    return [a / area(pts)[0], x, y];
  }
  /** what one shape of a robot is to the fluid: how much room it takes up, how deep it is into the page */
  function hull(b, s) {
    if (s.hull) return s.hull;
    const q = s.src?.piece,
      c = q?.c ?? b.of,
      p = c?.props ?? {};
    // the motors and other devices are given by their mass alone: they are only what the flow meets
    const V = !c || q?.device ? 0 : (q?.m ?? b.m) / Robots.stuff(c);
    return (s.hull = {
      V,
      ball: c?.type === "rball",
      deep: p.deep ?? p.wide ?? 0.03,
    });
  }
  /**
   * The same for each body of a robot, and for crates and loose balls: lift at the middle of what is
   * under, which rights a boat or turns it over, and the drag of water and wind, solved for the
   * speed at the end of the step. The water that goes along is counted as if the body were loose.
   */
  function robots(trees, h) {
    for (const V of ready.all) V.S.dip = 0;
    if (!ready.on && !(env.air > 0)) return;
    for (const T of trees)
      for (const b of T.bodies) {
        let fx = 0,
          fy = 0,
          turn = 0,
          k = 0, // N s/m
          kx = 0,
          ky = 0,
          kw = 0,
          along = 0;
        for (const s of b.world) {
          const { V, ball, deep } = hull(b, s),
            X = s.r === undefined ? null : s,
            pts = s.pts;
          let size = s.r, // half its width
            low = Infinity,
            left = Infinity,
            right = -Infinity,
            high = -Infinity;
          if (X)
            (low = s.y - s.r),
              (high = s.y + s.r),
              (left = s.x - s.r),
              (right = s.x + s.r);
          else
            for (const [x, y] of pts) {
              low = min(low, y);
              high = max(high, y);
              left = min(left, x);
              right = max(right, x);
            }
          size ??= hypot(right - left, high - low) / 2;
          const cx = X ? s.x : (left + right) / 2,
            cy = X ? s.y : (low + high) / 2,
            /** one fluid, with the share of the shape in it, the middle of that, and its flow */
            fluid = (rho, eta, part, x, y, vf, wave, V0) => {
              const up = part * V * rho * g,
                vx = vf[0] - b.vx,
                vy = vf[1] - b.vy,
                u = hypot(vx, vy),
                // as wide as it stands across the flow
                wide =
                  X || !u
                    ? 2 * size
                    : (abs(vy) * (right - left) + abs(vx) * (high - low)) / u,
                A = ball ? PI * size * size : wide * deep,
                c =
                  part *
                    (0.5 * rho * (ball ? 0.47 : X ? 1.1 : 1.05) * A * u +
                      6 * PI * eta * size) +
                  (wave
                    ? 0.8 *
                      part *
                      (1 - part) *
                      rho *
                      (V / 2) *
                      Math.sqrt(abs(g) / size)
                    : 0);
              fy += up;
              turn += (x - b.X) * up;
              k += c;
              kx += c * vf[0];
              ky += c * vf[1];
              if (!X)
                kw +=
                  part *
                  (0.25 * rho * 1.05 * deep * size ** 4 * abs(b.w) +
                    8 * PI * eta * size ** 3 +
                    (wave
                      ? 0.2 *
                        (1 - part) *
                        rho *
                        V *
                        size *
                        size *
                        Math.sqrt(abs(g) / size)
                      : 0));
              along += 0.5 * rho * V * part;
              if (V0) V0.S.dip += part * V;
            };
          let dry = 1;
          if (ready.on) {
            for (const W of ready.all) {
              if (cx < W.x0 || cx > W.x0 + W.W || cy < W.y0 || low > W.top)
                continue;
              const [part, x, y] = !X
                ? dipped(pts, W.top)
                : ball
                  ? [sunk(s.r, W.top - low) / ((4 / 3) * PI * s.r ** 3), s.x, 0]
                  : [disc(s.r, W.top - s.y), s.x, 0];
              if (part > 0) fluid(W.rho, W.eta, part, x, y, [0, 0], true, W);
              dry -= part;
            }
            for (const c of ready.tubes) {
              const F = inTunnel(c, cx, cy);
              if (F) {
                fluid(F.rho, F.eta, 1, cx, cy, F.v, false);
                dry = 0;
              }
            }
          }
          if (dry > 0 && env.air > 0)
            fluid(env.air, 1.8e-5, dry, cx, cy, wind(cx, cy), false);
        }
        if (b.joint === "fixed" || !(k || fy)) continue;
        // (m + mₐ) dv/dt = −m g + lift + k (v_f − v), for the speed at the end of the step
        const m = b.m + along,
          ax = (kx - k * b.vx) / (m + h * k),
          ay = (fy - b.m * g + ky - k * b.vy) / (m + h * k);
        b.F[0] += fx + b.m * ax;
        b.F[1] += b.m * (ay + g);
        b.F[2] += turn - (kw * b.w) / (1 + (h * kw) / b.I);
      }
  }
  /** the share of a disc that lies below a line `d` above its middle */
  const disc = (r, d) => {
    const s = max(-1, min(1, d / r));
    return 1 - (Math.acos(s) - s * Math.sqrt(1 - s * s)) / PI;
  };

  // ---------------------------------------------------------------- pieces, and falling water
  const known = new WeakMap(),
    heft = (d) => {
      let b = known.get(d);
      if (!b) known.set(d, (b = piece(d)));
      return b;
    };
  const piece = (d) => ({
    d,
    r: d.r,
    m: d.m,
    V: d.m / (STUFF[d.mat]?.rho ?? 2500),
    mat: d.mat,
    Va: 0,
    s: d.r,
  });
  /** once a frame, before the pieces and the drops go on */
  function frame(dt) {
    if (!(dt > 0)) return;
    if (ready.on) {
      for (const d of debris.list) one(heft(d), dt, ready.all, ready.tubes);
      if (!N.n || debris.list.length) for (const V of ready.all) settle(V, 0);
    }
    for (const V of ready.all)
      if (V.tub && V.heat) {
        warmTub(tubOf(V.c), V.heat);
        V.heat = 0;
      }
    splash(dt);
  }
  /**
   * Drops on balls, bobs and blocks. A drop that comes in loses the speed with which it does, and runs
   * off along the body: both get the same push, so no momentum is lost.
   */
  function splash(dt) {
    const drops = ckt.drops;
    if (drops.length)
      for (const V of ready.all)
        for (const d of drops) {
          // the side of a tub is no way in or out
          if (d.dead || d.y < V.y0 || d.y > V.y0 + V.H) continue;
          const was = d.x - d.vx * dt;
          for (const x of [V.x0, V.x0 + V.W])
            if (was < x !== d.x < x) {
              d.x = x + (was < x ? -2e-3 : 2e-3);
              d.vx *= -0.1;
              break;
            }
        }
    if (!drops.length || !N.n) return;
    for (const b of list()) {
      const [x, y] = posOf(b.id);
      let v = null,
        R = null,
        jx = 0,
        jy = 0;
      for (const d of drops) {
        if (d.dead) continue;
        // where on its last way it came closest
        const ex = d.vx * dt,
          ey = d.vy * dt,
          rx = d.x - x,
          ry = d.y - y,
          t = max(0, min(1, (rx * ex + ry * ey) / (ex * ex + ey * ey || 1))),
          cx = rx - t * ex,
          cy = ry - t * ey;
        if (cx * cx + cy * cy > b.r * b.r) continue;
        // from where it entered
        let nx = rx - ex,
          ny = ry - ey;
        const l = hypot(nx, ny) || 1e-9,
          k = l > b.r ? hitAt(nx, ny, ex, ey, b.r) : 0;
        nx += k * ex;
        ny += k * ey;
        const n = hypot(nx, ny) || 1e-9;
        nx /= n;
        ny /= n;
        if (!v) {
          v = speedOf(b);
          R = ease(b);
        }
        const vn = (d.vx - v[0]) * nx + (d.vy - v[1]) * ny;
        d.x = x + nx * (b.r + 1e-3);
        d.y = y + ny * (b.r + 1e-3);
        if (vn >= 0) continue;
        const J =
          -vn /
          (1 / d.kg + R[0] * nx * nx + 2 * R[1] * nx * ny + R[2] * ny * ny);
        d.vx += (J * nx) / d.kg;
        d.vy += (J * ny) / d.kg;
        jx -= J * nx;
        jy -= J * ny;
        v[0] -= J * (R[0] * nx + R[1] * ny);
        v[1] -= J * (R[1] * nx + R[2] * ny);
      }
      if (jx || jy) {
        const was = speedOf(b);
        push(b, jx, jy);
        Win += (jx * (was[0] + v[0]) + jy * (was[1] + v[1])) / 2;
      }
    }
  }
  /** the first moment (0 to 1) at which a point on its way touches the circle */
  function hitAt(x, y, ex, ey, r) {
    const a = ex * ex + ey * ey,
      b = x * ex + y * ey,
      c = x * x + y * y - r * r,
      D = b * b - a * c;
    return D > 0 && a > 0 ? max(0, min(1, (-b - Math.sqrt(D)) / a)) : 0;
  }
  /** what fluid and walls do to a body now: [kind, words, [Fx, Fy]] */
  function pushes(id) {
    const F = ready.on && list().find((b) => b.id === id)?.F;
    if (!F) return [];
    return [
      ["water", "what flows round it", [F[0], F[1]]],
      ["touch", "push of the wall", [F[2], F[3]]],
    ].filter((f) => hypot(...f[2]) > 1e-6);
  }
  /** and how they speed it up */
  function hastens(id) {
    const b = ready.on && list().find((b) => b.id === id);
    if (!b?.F || !b.F.some(Boolean)) return [0, 0];
    const R = ease(b),
      x = b.F[0] + b.F[2],
      y = b.F[1] + b.F[3];
    return [R[0] * x + R[1] * y, R[1] * x + R[2] * y];
  }
  /** which fluid of a tub, a tank or a tunnel a place is in, or null; nothing at all if there are none */
  function fluidAt() {
    if (!ready.on) return null;
    return (x, y) => {
      for (const V of ready.all)
        if (x > V.x0 && x < V.x0 + V.W && y > V.y0 && y < V.top)
          return { rho: V.rho, eta: V.eta, v: [0, 0], wet: true };
      for (const c of ready.tubes) {
        const F = inTunnel(c, x, y);
        if (F) return F;
      }
      return null;
    };
  }
  /** the bodies of still water: { x0, W, y0, top } */
  const still = () => (ready.on ? ready.all : []);
  /** the tub whose liquid a place is in */
  function tubAt(x, y) {
    for (const c of ckt.comps) {
      if (c.type !== "tub") continue;
      const B = tubOf(c);
      if (x > B.x0 && x < B.x0 + B.W && y > B.y0 && y < B.top) return B;
    }
    return null;
  }
  return {
    fluidAt,
    still,
    robots,
    pushes,
    hastens,
    look,
    step,
    frame,
    wind,
    inTunnel,
    floors,
    slabs,
    vessels,
    push,
    /** the machines' balls, bobs and blocks with where they are */
    balls: () => (N.n ? list().map((b) => ({ b, at: placeOf(b) })) : []),
    tubAt,
    sunk,
  };
})();
