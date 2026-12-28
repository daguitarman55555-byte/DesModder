/*
 * Robots, boxes and balls against everything else that moves: carts, sliding blocks and bobs,
 * bars, ropes and soft blocks. Each of those keeps its own equations; here it is a guest in the
 * robots' world for one frame.
 *
 * A guest goes the way it would have gone alone. A push J at a point changes its motion by its own
 * M⁻¹Jᵀ: for a machine M(q) is the mass matrix of its equations, for bars and soft blocks it is
 * the matrix of their own implicit step, stiffness included. So the contact solver finds pushes that
 * both sides agree on, and what the robot gains the guest gives.
 */
const RobotTouch = (() => {
  const { min, max, sqrt, cos, sin, ceil } = Math;
  /** √(a² + b² + c²): Math.hypot guards against numbers there are none of here, and takes seven times as long */
  const hypot = (a, b, c = 0) => sqrt(a * a + b * b + c * c);
  let before = null, // the machines at the start of the frame
    boxes = [], // and the room each of them may need in it
    serial = 1e6;
  const quad = () => ({
    pts: [0, 1, 2, 3].map(() => [0, 0]),
    n: [0, 1, 2, 3].map(() => [0, 0]),
  });
  const outward = (w) => {
    for (let i = 0; i < 4; i++) {
      const a = w.pts[i],
        b = w.pts[(i + 1) % 4],
        L = hypot(b[0] - a[0], b[1] - a[1]) || 1;
      w.n[i][0] = (b[1] - a[1]) / L;
      w.n[i][1] = (a[0] - b[0]) / L;
    }
  };
  /** the extra motion of a guest: dv from the pushes so far, and how far it has carried it */
  class Extra {
    constructor(n, solve) {
      this.n = n;
      this.v = new Float64Array(n);
      this.d = new Float64Array(n);
      this.J = new Float64Array(n); // the sum of the pushes
      this.solve = solve;
      this.bodies = [];
      this.machines = false;
      this.Q = 0; // J, what its touches turned into heat
    }
    move(h) {
      for (let i = 0; i < this.n; i++) this.d[i] += h * this.v[i];
    }
  }

  // ---------------------------------------------------------------- the machines
  /** called before the machines take their step */
  function mark() {
    // robots that have not yet lived through the last frame start from where they left off
    if (before?.late && before.P === P && before.n === q.length) return;
    before = null;
    boxes = [];
    if (!N?.n || !env.collide) return;
    const at = new Map();
    for (const b of solids()) at.set(b.id, b);
    if (!at.size) return;
    before = { P, n: q.length, at, late: 0 };
    // where each can be by the end of this frame
    boxes = [...at.values()].map((b) => {
      const r = (b.r ?? hypot(...b.box)) + 0.05 * hypot(...b.v);
      return [b.x - r, b.x + r, b.y - r, b.y + r];
    });
  }
  /** is a machine near a bar, a soft block, a slope or a floor of its own? */
  function meets(still) {
    if (!before || !env.collide) return false;
    if (Frames.net.shared?.length) return true;
    const near = still.some(
      (S) => !S.ground && boxes.some((o) => close(o, spanOf(S)))
    );
    // nothing is owed to what is not there
    if (!near) before = null;
    return near;
  }
  /** what stands still where something can come in this frame */
  const within = (still, trees) => {
    if (still.length < 8) return still;
    const all = rooms(trees);
    return still.filter((S) => all.some((o) => close(o, spanOf(S))));
  };
  const spanOf = (S) =>
    (S.span ??= S.world[0].pts.reduce(
      (o, [x, y]) => [min(o[0], x), max(o[1], x), min(o[2], y), max(o[3], y)],
      [1e9, -1e9, 1e9, -1e9]
    ));
  const names = new Map(); // a contact keeps its push from step to step by name
  const nameOf = (k) => names.get(k) ?? (names.set(k, serial++), names.get(k));
  function machines(T, span) {
    if (!before || before.P !== P || before.n !== q.length) return null;
    const n = q.length;
    let X = null;
    const tree = new Extra(n, (b) => {
      X ??= inverse(n);
      const r = b.slice();
      for (let i = 0; i < n; i++) {
        let s = 0;
        for (let k = 0; k < n; k++) s += X[i * n + k] * r[k];
        b[i] = s;
      }
    });
    tree.machines = true;
    for (const s of solids()) {
      const o = before.at.get(s.id);
      if (!o) continue;
      const stuff = STUFF[s.mat] ?? STUFF.steel,
        shape = s.r ? { r: s.r, x: 0, y: 0 } : quad();
      shape.src = {};
      const b = {
        id: nameOf(s.id),
        m: s.m,
        of: s.id,
        guest: true,
        tree,
        mu: stuff.mu,
        e: stuff.e0,
        reach: s.r ?? hypot(...s.box),
        world: [shape],
        paint: 0,
      };
      // J is asked for only when something comes near
      let J = null;
      const jac = () => {
        J = [new Float64Array(n), new Float64Array(n), new Float64Array(n)];
        const K = kinematics(s.id).v,
          e = new Float64Array(n);
        for (let i = 0; i < n; i++) {
          e.fill(0);
          e[i] = 1;
          J[0][i] = K[0](q, e, Z, P.p);
          J[1][i] = K[1](q, e, Z, P.p);
        }
        for (const i of s.turns) J[2][i] = 1;
        return J;
      };
      for (const [k, i] of [
        ["Jx", 0],
        ["Jy", 1],
        ["Jw", 2],
      ])
        Object.defineProperty(b, k, { get: () => (J ?? jac())[i] });
      // the cubic that has the right place and the right speed at both ends of the machines' step
      const S = span,
        way = (p0, v0, p1, v1) => {
          const g = p1 - p0 - v0 * S,
            d = (v1 - v0) * S,
            A = 3 * g - d,
            B = d - 2 * g;
          return (u) => [
            p0 + u * (v0 * S + u * (A + u * B)),
            v0 + (u * (2 * A + 3 * u * B)) / S,
          ];
        },
        wx = way(o.x, o.v[0], s.x, s.v[0]),
        wy = way(o.y, o.v[1], s.y, s.v[1]),
        wa = way(o.chi, o.rate, s.chi, s.rate);
      b.path = (u) => {
        const [x, vx] = wx(u),
          [y, vy] = wy(u),
          [chi, rate] = wa(u);
        return { ...o, x, y, chi, rate, v: [vx, vy] };
      };
      b.place = (t) => {
        const u = min(1, t / T);
        let x, y, a;
        [x, b.vx] = wx(u);
        [y, b.vy] = wy(u);
        [a, b.w] = wa(u);
        b.vx0 = b.vx;
        b.vy0 = b.vy;
        b.w0 = b.w;
        if (J)
          for (let i = 0; i < n; i++) {
            x += J[0][i] * tree.d[i];
            y += J[1][i] * tree.d[i];
            a += J[2][i] * tree.d[i];
            b.vx += J[0][i] * tree.v[i];
            b.vy += J[1][i] * tree.v[i];
            b.w += J[2][i] * tree.v[i];
          }
        b.X = x;
        b.Y = y;
        if (s.r) {
          shape.x = x;
          shape.y = y;
          return;
        }
        const c = cos(a),
          d = sin(a),
          [hw, hh] = s.box;
        [
          [-hw, -hh],
          [hw, -hh],
          [hw, hh],
          [-hw, hh],
        ].forEach(([p, r], i) => {
          shape.pts[i][0] = x + c * p - d * r;
          shape.pts[i][1] = y + d * p + c * r;
        });
        outward(shape);
      };
      b.drift = (x, y) => [
        b.vx0 - b.w0 * (y - b.Y),
        b.vy0 + b.w0 * (x - b.X),
        b.w0,
      ];
      b.place(0);
      tree.bodies.push(b);
    }
    return tree.bodies.length ? tree : null;
  }
  /** M(q)⁻¹, with what is locked left still */
  function inverse(n) {
    const M = new Float64Array(n * n),
      r = new Float64Array(n);
    P.dyn(q, w, M, r);
    for (const i of sys.locked)
      for (let k = 0; k < n; k++) M[i * n + k] = M[k * n + i] = i === k ? 1 : 0;
    // Gauss and Jordan, all columns at once; M is positive, so its diagonal will do for pivots
    const X = new Float64Array(n * n);
    for (let i = 0; i < n; i++) X[i * n + i] = sys.locked.includes(i) ? 0 : 1;
    for (let c = 0; c < n; c++) {
      const d = M[c * n + c];
      if (!(d > 0)) return X.fill(0);
      for (let k = 0; k < n; k++) {
        M[c * n + k] /= d;
        X[c * n + k] /= d;
      }
      for (let i = 0; i < n; i++) {
        const f = M[i * n + c];
        if (i === c || !f) continue;
        for (let k = 0; k < n; k++) {
          M[i * n + k] -= f * M[c * n + k];
          X[i * n + k] -= f * X[c * n + k];
        }
      }
    }
    return X;
  }
  /** the machines take what the robots gave them */
  function giveMachines(T) {
    if (!T.v.some((x) => x)) return;
    const was = N.E(q, w, w, N.p);
    for (let i = 0; i < T.n; i++) {
      q[i] += T.d[i];
      w[i] += T.v[i];
    }
    Win += N.E(q, w, w, N.p) - was + T.Q;
    Wloss += T.Q;
  }

  // ---------------------------------------------------------------- bars, ropes, soft blocks
  /** the sides of a body that something can touch: [a, b, half thickness, of] */
  function sides(B) {
    if (B.sides) return B.sides;
    const out = [];
    for (const s of B.sticks)
      if (!s.soft && (s.wide || s.slack))
        out.push([s.a, s.b, max(0.004, s.wide / 2), s.of]);
    for (const c of ckt.comps) {
      if (c.type !== "jelly" || !c.S?.keys) continue;
      const at = c.S.keys.map((k) => Frames.net.at.get(k));
      if (at[0]?.body !== B) continue;
      let A = 0;
      at.forEach((p, i) => {
        const r = at[(i + 1) % at.length];
        A +=
          B.x1[2 * p.i] * B.x1[2 * r.i + 1] - B.x1[2 * r.i] * B.x1[2 * p.i + 1];
      });
      at.forEach((p, i) => {
        const r = at[(i + 1) % at.length];
        out.push(A > 0 ? [p.i, r.i, 0, c] : [r.i, p.i, 0, c]);
      });
    }
    return (B.sides = out);
  }
  const boxOf = (tree) => {
    const o = [1e9, -1e9, 1e9, -1e9];
    for (const b of tree.bodies) {
      if (b.joint === "fixed" || b.ghost) continue;
      o[0] = min(o[0], b.X - b.reach);
      o[1] = max(o[1], b.X + b.reach);
      o[2] = min(o[2], b.Y - b.reach);
      o[3] = max(o[3], b.Y + b.reach);
    }
    return o;
  };
  const NEAR = 0.12;
  const close = (b, o) =>
    b[0] < o[1] + NEAR &&
    o[0] < b[1] + NEAR &&
    b[2] < o[3] + NEAR &&
    o[2] < b[3] + NEAR;
  /** the bodies some robot or machine is close to: they step together with it */
  function shared(trees) {
    if (!env.collide) return [];
    const all = rooms(trees);
    if (!all.length) return [];
    return Frames.net.bodies.filter((B) => {
      if (B.bad || !sides(B).length) return false;
      const o = [1e9, -1e9, 1e9, -1e9],
        X = B.x1;
      for (let i = 0; i < X.length; i += 2) {
        o[0] = min(o[0], X[i]);
        o[1] = max(o[1], X[i]);
        o[2] = min(o[2], X[i + 1]);
        o[3] = max(o[3], X[i + 1]);
      }
      return all.some((b) => close(b, o));
    });
  }
  const rooms = (trees) => [
    ...trees
      .filter((T) => T.n)
      .map((T) => {
        const o = boxOf(T);
        let far = 0;
        for (const b of T.bodies)
          far = max(far, hypot(b.vx ?? 0, b.vy ?? 0) * 0.05);
        return [o[0] - far, o[1] + far, o[2] - far, o[3] + far];
      }),
    ...(before ? boxes : []),
  ];
  /** one body for the next T seconds: where it would go alone, and how it gives way */
  function guestOf(B, trees, T, alone) {
    const all = rooms(trees),
      x0 = B.x1.slice(),
      v0 = B.v.slice(),
      list = sides(B).filter(([a, b]) =>
        all.some(
          (o) =>
            min(x0[2 * a], x0[2 * b]) < o[1] + NEAR &&
            max(x0[2 * a], x0[2 * b]) > o[0] - NEAR &&
            min(x0[2 * a + 1], x0[2 * b + 1]) < o[3] + NEAR &&
            max(x0[2 * a + 1], x0[2 * b + 1]) > o[2] - NEAR
        )
      );
    if (!list.length) return null;
    // a taut rope and a slack one give way quite differently: try it with the pushes of the
    // step before still on it, and count from there
    const nodes = [...new Set(list.flatMap(([a, b]) => [a, b]))],
      load = new Float64Array(x0.length);
    if (B.pushed)
      for (const i of nodes) {
        load[2 * i] = B.pushed[2 * i];
        load[2 * i + 1] = B.pushed[2 * i + 1];
      }
    const keep = B.remember();
    if (!alone(B, load)) return null;
    const x1 = B.x1.slice(),
      v1 = B.v.slice(),
      at = new Map(nodes.map((i, k) => [i, k])),
      n = 2 * nodes.length,
      C = B.yields(nodes);
    B.recall(keep);
    const tree = new Extra(n, (b) => {
      const r = b.slice();
      for (let i = 0; i < n; i++) {
        let s = 0;
        for (let k = 0; k < n; k++) s += C[i * n + k] * r[k];
        b[i] = s;
      }
    });
    tree.B = B;
    tree.nodes = nodes;
    // the tried pushes, taken off again a little at every step: the real ones come instead
    const off = Float64Array.from(
      { length: n },
      (_, k) => load[2 * nodes[k >> 1] + (k & 1)]
    );
    tree.solve(off);
    tree.lighten = (h) => {
      for (let i = 0; i < n; i++) tree.v[i] -= h * off[i];
    };
    const pos = (i, t, p) => {
        const j = 2 * i + p;
        return (
          x0[j] +
          v0[j] * t +
          (x1[j] - x0[j] - v0[j] * T) * (t / T) ** 2 +
          tree.d[2 * at.get(i) + p]
        );
      },
      vel = (i, t, p) => {
        const j = 2 * i + p;
        return v0[j] + ((v1[j] - v0[j]) * t) / T;
      };
    for (const [a, b, r, c] of list) {
      const stuff =
          c.type === "jelly"
            ? { mu: 0.8, e0: 0.3 }
            : (STUFF[c.props.mat] ?? STUFF.steel),
        shape = quad();
      shape.src = {};
      const o = {
        id: nameOf(`${c.id}:${a}:${b}`),
        of: c,
        guest: true,
        tree,
        mu: stuff.mu ?? 0.5,
        e: stuff.e0 ?? 0.3,
        world: [shape],
        paint: 0,
      };
      let ax, ay, dx, dy, l2, va, vb;
      const share = (x, y) =>
        max(0, min(1, ((x - ax) * dx + (y - ay) * dy) / l2));
      o.place = (t) => {
        ax = pos(a, t, 0);
        ay = pos(a, t, 1);
        dx = pos(b, t, 0) - ax;
        dy = pos(b, t, 1) - ay;
        l2 = dx * dx + dy * dy || 1e-12;
        va = [vel(a, t, 0), vel(a, t, 1)];
        vb = [vel(b, t, 0), vel(b, t, 1)];
        const l = Math.sqrt(l2),
          nx = dy / l, // out of the block, which runs counter-clockwise
          ny = -dx / l,
          deep = r || min(0.04, 0.5 * l);
        const P4 = [
          [ax + r * nx, ay + r * ny],
          [ax + dx + r * nx, ay + dy + r * ny],
          [ax + dx - deep * nx, ay + dy - deep * ny],
          [ax - deep * nx, ay - deep * ny],
        ];
        P4.forEach(
          (p, i) => ((shape.pts[i][0] = p[0]), (shape.pts[i][1] = p[1]))
        );
        outward(shape);
        o.X = ax + dx / 2;
        o.Y = ay + dy / 2;
        o.reach = l / 2 + deep;
        const ka = 2 * at.get(a),
          kb = 2 * at.get(b),
          Va = [va[0] + tree.v[ka], va[1] + tree.v[ka + 1]],
          Vb = [vb[0] + tree.v[kb], vb[1] + tree.v[kb + 1]];
        o.vx = (Va[0] + Vb[0]) / 2;
        o.vy = (Va[1] + Vb[1]) / 2;
        o.w = (dx * (Vb[1] - Va[1]) - dy * (Vb[0] - Va[0])) / l2;
      };
      o.drift = (x, y) => {
        const u = share(x, y);
        return [
          (1 - u) * va[0] + u * vb[0],
          (1 - u) * va[1] + u * vb[1],
          (dx * (vb[1] - va[1]) - dy * (vb[0] - va[0])) / l2,
        ];
      };
      o.push = (x, y, nx, ny, s, twist) => {
        if (twist) return null; // a thin side takes no twist
        const u = share(x, y),
          J = new Float64Array(n),
          ka = 2 * at.get(a),
          kb = 2 * at.get(b);
        J[ka] = s * (1 - u) * nx;
        J[ka + 1] = s * (1 - u) * ny;
        J[kb] = s * u * nx;
        J[kb + 1] = s * u * ny;
        return [tree, J];
      };
      o.place(0);
      tree.bodies.push(o);
    }
    return tree;
  }
  /** what the robots pushed, as forces on the body's corners over the T seconds */
  function forceOf(tree, T) {
    const f = new Float64Array(tree.B.x1.length);
    tree.nodes.forEach((i, k) => {
      f[2 * i] = tree.J[2 * k] / T;
      f[2 * i + 1] = tree.J[2 * k + 1] / T;
    });
    return f;
  }

  // ---------------------------------------------------------------- one frame together
  const PIECE = 8; // robot steps to one step of a bar: 1/250 s
  /**
   * Runs the robots for K steps of H; one() is a step of theirs, and says when to stop. The machines
   * went on by dt in this frame. Gives back how many steps were done; the others are still owed.
   */
  function run(world, K, H, one, dt) {
    const T = K * H,
      M = machines(T, dt + (before?.late ?? 0)),
      soft = Frames.net.shared ?? [];
    let k = 0;
    if (!M && !soft.length) {
      world.guests = [];
      while (k < K) {
        k++;
        if (one() === false) break;
      }
      return k;
    }
    let cut = false;
    while (k < K && !cut) {
      const n = min(PIECE, K - k),
        h = n * H;
      const G = soft
        .map((B) => guestOf(B, world.trees, h, (b, f) => Frames.alone(b, h, f)))
        .filter(Boolean);
      world.guests = M ? [M, ...G] : G;
      let i = 0;
      for (; i < n && !cut; i++) {
        if (M) for (const b of M.bodies) b.place((k + i) * H);
        for (const g of G) {
          for (const b of g.bodies) b.place(i * H);
          g.lighten(H);
        }
        cut = one() === false;
      }
      // the bars go exactly as far as the robots did
      k += i;
      const done = i * H,
        pushed = new Map(G.map((g) => [g.B, forceOf(g, done)]));
      for (const B of soft) B.pushed = pushed.get(B);
      Frames.together(soft, done, pushed);
    }
    if (M) {
      const left = (1 - k / K) * (dt + before.late);
      if (left > 1e-9)
        for (const b of M.bodies) before.at.set(b.of, b.path(k / K));
      before.late = left > 1e-9 ? left : 0;
      giveMachines(M);
    }
    return k;
  }
  /** what an eye can see besides robots: the machines, bars and blocks as they are now */
  function sight() {
    if (!env.collide) return [];
    const out = [];
    if (N?.n)
      for (const s of solids()) {
        if (s.r) {
          out.push({ world: [{ r: s.r, x: s.x, y: s.y }], paint: 0 });
          continue;
        }
        const Q = quad(),
          c = cos(s.chi),
          d = sin(s.chi);
        [
          [-1, -1],
          [1, -1],
          [1, 1],
          [-1, 1],
        ].forEach(([i, j], k) => {
          const x = i * s.box[0],
            y = j * s.box[1];
          Q.pts[k] = [s.x + c * x - d * y, s.y + d * x + c * y];
        });
        outward(Q);
        out.push({ world: [Q], paint: 0 });
      }
    for (const B of Frames.net.bodies)
      for (const [a, b, r] of sides(B)) {
        const X = B.x1,
          Q = quad(),
          dx = X[2 * b] - X[2 * a],
          dy = X[2 * b + 1] - X[2 * a + 1],
          l = hypot(dx, dy) || 1,
          nx = dy / l,
          ny = -dx / l,
          deep = r || 0.01;
        Q.pts = [
          [X[2 * a] + r * nx, X[2 * a + 1] + r * ny],
          [X[2 * b] + r * nx, X[2 * b + 1] + r * ny],
          [X[2 * b] - deep * nx, X[2 * b + 1] - deep * ny],
          [X[2 * a] - deep * nx, X[2 * a + 1] - deep * ny],
        ];
        outward(Q);
        out.push({ world: [Q], paint: 0 });
      }
    return out;
  }
  return { mark, run, meets, within, shared, sight };
})();
