/*
 * How a machine of solid parts moves, from its shapes and joints alone.
 *
 * Parts fixed to each other are one body. The bodies hang in a tree of joints, each with its own
 * coordinates q, so that such joints cannot come apart; the speeds are u. Joints that close a loop (the
 * second end of a connecting rod) and gears that mesh are conditions J(q) u = 0. Newton, Euler and
 * Lagrange together say
 *
 *     M(q) u' = Q(q, u) + J' λ,      J u' = −(what turning axes add),
 *
 * where λ are the forces in the loops. Both lines are solved for u' and λ at every quarter of a step
 * (Runge and Kutta), then what rounding has opened is closed again. A loop may say the same thing twice,
 * as every flat linkage does in space; conditions that add nothing are found and dropped.
 *
 * Where the floor is touched, a step is a small knock: speeds after it may not enter the floor, and
 * friction holds up to μ times the push. Lengths come in millimetres and are metres in here; all SI.
 */
const Motion = (() => {
  const { abs, min, max, sqrt, hypot, PI, sin, cos, exp, tanh } = Math,
    dot = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2],
    cross = (a, b) => [
      a[1] * b[2] - a[2] * b[1],
      a[2] * b[0] - a[0] * b[2],
      a[0] * b[1] - a[1] * b[0],
    ],
    add = (a, b) => [a[0] + b[0], a[1] + b[1], a[2] + b[2]],
    sub = (a, b) => [a[0] - b[0], a[1] - b[1], a[2] - b[2]],
    mul = (a, k) => [a[0] * k, a[1] * k, a[2] * k],
    unit = (a) => mul(a, 1 / (hypot(a[0], a[1], a[2]) || 1)),
    app = (R, v) => [dot(R[0], v), dot(R[1], v), dot(R[2], v)],
    back = (R, v) =>
      add(add(mul(R[0], v[0]), mul(R[1], v[1])), mul(R[2], v[2])),
    times = (A, B) => A.map((r) => back(B, r)),
    ofQuat = (w, x, y, z) => [
      [1 - 2 * (y * y + z * z), 2 * (x * y - w * z), 2 * (x * z + w * y)],
      [2 * (x * y + w * z), 1 - 2 * (x * x + z * z), 2 * (y * z - w * x)],
      [2 * (x * z - w * y), 2 * (y * z + w * x), 1 - 2 * (x * x + y * y)],
    ],
    about = (a, t) => {
      const c = cos(t / 2),
        s = sin(t / 2);
      return ofQuat(c, a[0] * s, a[1] * s, a[2] * s);
    },
    X = [
      [1, 0, 0],
      [0, 1, 0],
      [0, 0, 1],
    ],
    // what a joint allows: t = to slide along, r = to turn about; B: to turn any way
    WAYS = { hinge: "r", slide: "t", both: "tr", ball: "B", free: "xyzB" };

  /**
   * parts: [{ id, m: place (mm), mass (kg), c: middle (mm, own axes), I: six moments (kg m²) about it,
   * fixed, mu, touch: points and rims for the floor }]
   * joints: [{ id, kind, a, b, o: point (mm, world), n: axis (world), ... }]
   */
  function build(parts, joints, { g = 9.81, floor = null } = {}) {
    // ---------------------------------------------------------------- what is fixed to what
    const at = new Map(parts.map((p, i) => [p.id, i + 1])), // 0 is the ground
      up = Array.from({ length: parts.length + 1 }, (_, i) => i),
      find = (i) => {
        while (up[i] !== i) i = up[i] = up[up[i]];
        return i;
      },
      tie = (a, b) => {
        a = find(a);
        b = find(b);
        if (a !== b) up[max(a, b)] = min(a, b);
      },
      who = (id) => (id == null ? 0 : (at.get(id) ?? 0));
    parts.forEach((p, i) => p.fixed && tie(0, i + 1));
    for (const j of joints)
      if (j.kind === "weld" && !j.off) tie(who(j.a), who(j.b));
    // ---------------------------------------------------------------- the bodies and their weights
    const B = new Map();
    parts.forEach((p, i) => {
      const r = find(i + 1);
      if (!r) return;
      if (!B.has(r)) B.set(r, { m: 0, c: [0, 0, 0], parts: [], touch: [] });
      const b = B.get(r),
        c = mul(Mat.at(p.m, p.c), 1e-3);
      b.parts.push({ p, c });
      b.c = add(b.c, mul(c, p.mass));
      b.m += p.mass;
    });
    for (const b of B.values()) {
      b.c = mul(b.c, 1 / b.m);
      b.I = [
        [0, 0, 0],
        [0, 0, 0],
        [0, 0, 0],
      ];
      for (const { p, c } of b.parts) {
        const [xx, yy, zz, xy, yz, zx] = p.I,
          L = [
            [xx, -xy, -zx],
            [-xy, yy, -yz],
            [-zx, -yz, zz],
          ],
          R = [0, 1, 2].map((i) => [p.m[i], p.m[4 + i], p.m[8 + i]]),
          W = times(
            times(R, L),
            [0, 1, 2].map((i) => [R[0][i], R[1][i], R[2][i]])
          ),
          d = sub(c, b.c),
          dd = dot(d, d);
        for (let i = 0; i < 3; i++)
          for (let j = 0; j < 3; j++)
            b.I[i][j] += W[i][j] + p.mass * ((i === j ? dd : 0) - d[i] * d[j]);
        for (const t of p.touch ?? [])
          b.touch.push({
            o: mul(Mat.at(p.m, t.o), 1e-3),
            n: t.n && Mat.to(p.m, t.n),
            r: (t.r ?? 0) * 1e-3,
            mu: p.mu ?? 0.4,
          });
      }
      if (!(b.m > 0)) throw new Error("something that moves has no weight");
    }
    // ---------------------------------------------------------------- a tree of joints, and what closes loops
    const live = joints.filter(
        (j) => !j.off && WAYS[j.kind] && find(who(j.a)) !== find(who(j.b))
      ),
      list = [],
      index = new Map([[0, -1]]),
      loops = [],
      used = new Set();
    const hang = (r, parent, j, flip) => {
      const b = B.get(r),
        o = j ? mul(j.o, 1e-3) : b.c,
        n = j ? unit(j.n ?? [0, 0, 1]) : [0, 0, 1];
      index.set(r, list.length);
      list.push({
        ...b,
        parent,
        kind: j ? j.kind : "free",
        j: j?.id,
        o0: o,
        n: flip ? mul(n, -1) : n,
        flip: flip ? -1 : 1,
        mid: sub(b.c, o),
      });
    };
    const spread = () => {
      // the nearest first, so that chains stay short
      for (let i = 0, last = -1; ; ) {
        if (last === used.size && i >= live.length) break;
        i = 0;
        last = used.size;
        const known = new Set(index.keys());
        for (; i < live.length; i++) {
          const j = live[i];
          if (used.has(j)) continue;
          const [a, b] = [find(who(j.a)), find(who(j.b))],
            ka = known.has(a),
            kb = known.has(b);
          if (ka && !index.has(b)) used.add(j), hang(b, index.get(a), j, false);
          else if (kb && !index.has(a))
            used.add(j), hang(a, index.get(b), j, true);
        }
      }
    };
    spread();
    for (;;) {
      const free = [...B.keys()].filter((r) => !index.has(r));
      if (!free.length) break;
      hang(
        free.reduce((x, y) => (B.get(y).m > B.get(x).m ? y : x)),
        -1,
        null,
        false
      );
      spread();
    }
    for (const j of live) if (!used.has(j)) loops.push(j);
    // ---------------------------------------------------------------- coordinates
    let nu = 0,
      nq = 0;
    const bodies = list,
      D = []; // each speed: { b: body, t: "t" slide, "r" turn, or 0, 1, 2 for a ball's own axes }
    // Speeds are numbered from the leaves of the tree to its root: then the root of M has no more in it
    // than M itself, and a condition touches only the bodies between it and the ground.
    const wide = { B: 3 },
      size = (b) => [...WAYS[b.kind]].reduce((n, w) => n + (wide[w] ?? 1), 0),
      first = [];
    for (let i = bodies.length - 1; i >= 0; i--) {
      first[i] = nu;
      nu += size(bodies[i]);
    }
    for (const [i, b] of bodies.entries()) {
      let k = first[i];
      b.dofs = [];
      for (const w of WAYS[b.kind]) {
        if (w === "B") {
          b.quat = nq;
          nq += 4;
          for (let h = 0; h < 3; h++)
            (D[k] = { b: i, t: "B", k: h }), b.dofs.push(k++);
        } else {
          D[k] = { b: i, t: w, q: nq++ };
          b.dofs.push(k++);
        }
      }
      const p = b.parent < 0 ? null : bodies[b.parent];
      b.by = [...b.dofs, ...(p ? p.by : [])];
      b.at = p ? sub(b.o0, p.o0) : b.o0;
    }
    const q = new Float64Array(nq),
      u = new Float64Array(nu);
    for (const b of bodies) if (b.quat !== undefined) q[b.quat] = 1;
    /** which body a part belongs to; −1 for the ground */
    const bodyOf = (id) => index.get(find(who(id)));
    const S = Array(nu),
      O = Array(nu),
      T = Array(nu).fill(false); // true: it slides
    const GROUND = {
      R: X,
      o: [0, 0, 0],
      v: [0, 0, 0],
      w: [0, 0, 0],
      al: [0, 0, 0],
      a: [0, 0, 0],
    };
    /** where everything is and how it moves; al and a are the accelerations if no speed changed */
    function pose(q, u) {
      const P = [];
      for (const b of bodies) {
        const p = b.parent < 0 ? null : P[b.parent],
          R0 = p ? p.R : X;
        let o = b.at,
          w = [0, 0, 0],
          v = w,
          al = w,
          a = w,
          R = R0;
        if (p) {
          const r = app(R0, b.at);
          o = add(p.o, r);
          w = p.w;
          v = add(p.v, cross(p.w, r));
          al = p.al;
          a = add(p.a, add(cross(p.al, r), cross(p.w, cross(p.w, r))));
        }
        for (const i of b.dofs) {
          const d = D[i];
          if (d.t === "x" || d.t === "y" || d.t === "z" || d.t === "t") {
            // it slides along an axis that turns with the body before it
            const s = d.t === "t" ? app(R0, b.n) : X["xyz".indexOf(d.t)],
              x = q[d.q],
              r = mul(s, x),
              w0 = p ? p.w : [0, 0, 0],
              al0 = p ? p.al : [0, 0, 0],
              vr = mul(s, u[i]);
            S[i] = s;
            O[i] = null;
            T[i] = true;
            o = add(o, r);
            v = add(v, add(cross(w0, r), vr));
            a = add(
              a,
              add(
                add(cross(al0, r), cross(w0, cross(w0, r))),
                mul(cross(w0, vr), 2)
              )
            );
          } else if (d.t === "r") {
            const s = app(R0, b.n),
              rel = mul(s, u[i]);
            S[i] = s;
            O[i] = o;
            al = add(al, cross(w, rel));
            w = add(w, rel);
            R = times(R0, about(b.n, q[d.q]));
          } else if (d.k === 0) {
            let rel = [0, 0, 0];
            for (let k = 0; k < 3; k++) {
              S[i + k] = [R0[0][k], R0[1][k], R0[2][k]];
              O[i + k] = o;
              rel = add(rel, mul(S[i + k], u[i + k]));
            }
            al = add(al, cross(w, rel));
            w = add(w, rel);
            const h = b.quat;
            R = times(R0, ofQuat(q[h], q[h + 1], q[h + 2], q[h + 3]));
          }
        }
        const d = app(R, b.mid);
        P.push({ R, o, v, w, al, a, d, c: add(o, d) });
      }
      return P;
    }
    // the turning axis of a slide-and-turn joint goes through the moved point: O is set after the slide
    const speedAt = (s, x) => add(s.v, cross(s.w, sub(x, s.o))),
      gainAt = (s, x) => {
        const r = sub(x, s.o);
        return add(s.a, add(cross(s.al, r), cross(s.w, cross(s.w, r))));
      };
    /** adds k · (direction n) · (speed of the point x of body b) to a row of J */
    const rowAt = (J, r, b, n, x, k) => {
      if (b < 0) return;
      for (const i of bodies[b].by)
        J[r * nu + i] +=
          k * (T[i] ? dot(n, S[i]) : dot(n, cross(S[i], sub(x, O[i]))));
    };
    const rowTurn = (J, r, b, n, k) => {
      if (b < 0) return;
      for (const i of bodies[b].by)
        if (!T[i]) J[r * nu + i] += k * dot(n, S[i]);
    };
    // ---------------------------------------------------------------- conditions: loops, gears, belts
    const ties = [];
    const pose0 = pose(q, u),
      ownPoint = (b, x) => (b < 0 ? x : back(pose0[b].R, sub(x, pose0[b].o))),
      ownWay = (b, n) => (b < 0 ? n : back(pose0[b].R, n)),
      nowPoint = (P, b, x) => (b < 0 ? x : add(P[b].o, app(P[b].R, x))),
      nowWay = (P, b, n) => (b < 0 ? n : app(P[b].R, n)),
      side = (n) => {
        const x = unit(cross(n, abs(n[2]) < 0.8 ? [0, 0, 1] : [1, 0, 0]));
        return [x, cross(n, x)];
      };
    for (const j of loops) {
      const a = bodyOf(j.a),
        b = bodyOf(j.b),
        o = mul(j.o, 1e-3),
        ob = j.ob ? mul(j.ob, 1e-3) : o,
        n = unit(j.n ?? [0, 0, 1]),
        nb = j.nb ? unit(j.nb) : n,
        [x, y] = side(n);
      ties.push({
        id: j.id,
        kind: j.kind,
        a,
        b,
        pa: ownPoint(a, o),
        pb: ownPoint(b, ob),
        x: ownWay(a, x),
        y: ownWay(a, y),
        n: ownWay(a, n),
        nb: ownWay(b, nb),
        yb: ownWay(b, y),
        rows: { hinge: 5, slide: 5, both: 4, ball: 3 }[j.kind],
      });
    }
    for (const j of joints) {
      if (j.off || (j.kind !== "gears" && j.kind !== "belt")) continue;
      const a = bodyOf(j.a),
        b = bodyOf(j.b),
        c = bodyOf(j.c);
      if (a === b) continue;
      ties.push(
        j.kind === "gears"
          ? {
              id: j.id,
              kind: "gears",
              a,
              b,
              c,
              pc: ownPoint(c, mul(j.o, 1e-3)),
              t: ownWay(c, unit(j.t)),
              rows: 1,
            }
          : {
              id: j.id,
              kind: "belt",
              a,
              b,
              c,
              na: ownWay(c, unit(j.n)),
              nb: ownWay(c, unit(j.nb ?? j.n)),
              ra: j.ra * 1e-3,
              rb: j.rb * 1e-3,
              rows: 1,
            }
      );
    }
    const reach = []; // the speeds each condition has to do with
    for (const t of ties) {
      const l = [
        ...new Set(
          [t.a, t.b, t.c ?? -1].flatMap((b) => (b < 0 ? [] : bodies[b].by))
        ),
      ].sort((x, y) => x - y);
      for (let k = 0; k < t.rows; k++) reach.push(l);
    }
    const nc = ties.reduce((s, t) => s + t.rows, 0),
      J = new Float64Array(nc * nu),
      bias = new Float64Array(nc),
      gap = new Float64Array(nc);
    /** J, what turning axes add, and how far each condition is from being met */
    function conditions(P) {
      J.fill(0);
      let r = 0;
      for (const t of ties) {
        const A = t.a < 0 ? GROUND : P[t.a],
          Bb = t.b < 0 ? GROUND : P[t.b];
        if (t.kind === "gears") {
          // where the pitch circles touch, both teeth go the same way at the same speed
          const C = t.c < 0 ? GROUND : P[t.c],
            p = nowPoint(P, t.c, t.pc),
            n = nowWay(P, t.c, t.t),
            vp = speedAt(C, p),
            gain = (s) =>
              add(s.a, add(cross(s.al, sub(p, s.o)), cross(s.w, sub(vp, s.v)))),
            dn = cross(C.w, n);
          rowAt(J, r, t.a, n, p, 1);
          rowAt(J, r, t.b, n, p, -1);
          bias[r] =
            dot(n, sub(gain(A), gain(Bb))) +
            dot(dn, sub(speedAt(A, p), speedAt(Bb, p)));
          gap[r++] = 0;
          continue;
        }
        if (t.kind === "belt") {
          const C = t.c < 0 ? GROUND : P[t.c],
            na = nowWay(P, t.c, t.na),
            nb = nowWay(P, t.c, t.nb);
          rowTurn(J, r, t.a, na, t.ra);
          rowTurn(J, r, t.c, na, -t.ra);
          rowTurn(J, r, t.b, nb, -t.rb);
          rowTurn(J, r, t.c, nb, t.rb);
          bias[r] =
            t.ra * dot(na, sub(A.al, C.al)) -
            t.rb * dot(nb, sub(Bb.al, C.al)) +
            t.ra * dot(cross(C.w, na), sub(A.w, C.w)) -
            t.rb * dot(cross(C.w, nb), sub(Bb.w, C.w));
          gap[r++] = 0;
          continue;
        }
        const pa = nowPoint(P, t.a, t.pa),
          pb = nowPoint(P, t.b, t.pb),
          x = nowWay(P, t.a, t.x),
          y = nowWay(P, t.a, t.y);
        if (t.kind === "hinge" || t.kind === "ball") {
          const g = sub(gainAt(A, pa), gainAt(Bb, pb)),
            d = sub(pa, pb);
          for (let k = 0; k < 3; k++) {
            rowAt(J, r, t.a, X[k], pa, 1);
            rowAt(J, r, t.b, X[k], pb, -1);
            bias[r] = g[k];
            gap[r++] = d[k];
          }
        } else {
          const vr = sub(speedAt(Bb, pb), speedAt(A, pb)),
            g = sub(sub(gainAt(Bb, pb), gainAt(A, pb)), mul(cross(A.w, vr), 2)),
            d = sub(pb, pa);
          for (const e of [x, y]) {
            rowAt(J, r, t.b, e, pb, 1);
            rowAt(J, r, t.a, e, pb, -1);
            bias[r] = dot(e, g);
            gap[r++] = dot(e, d);
          }
        }
        if (t.kind === "ball") continue;
        const dw = sub(A.w, Bb.w),
          da = sub(A.al, Bb.al),
          n = nowWay(P, t.b, t.nb),
          square = (e, f) => {
            // e of a stays square to f of b
            const c = cross(e, f),
              dc = add(cross(cross(A.w, e), f), cross(e, cross(Bb.w, f)));
            rowTurn(J, r, t.a, c, 1);
            rowTurn(J, r, t.b, c, -1);
            bias[r] = dot(dc, dw) + dot(c, da);
            gap[r++] = dot(e, f);
          };
        square(x, n);
        square(y, n);
        if (t.kind === "slide") square(x, nowWay(P, t.b, t.yb));
      }
    }
    // ---------------------------------------------------------------- M, Q and the solving
    const M = new Float64Array(nu * nu),
      Q = new Float64Array(nu),
      Y = new Float64Array(nc * nu), // J with the root of M taken out: Y = J L'⁻¹
      A = new Float64Array(nc * nc),
      F = new Float64Array(nc),
      order = new Int32Array(nc),
      scale = new Float64Array(nc);
    let rank = 0,
      rows = null; // which conditions add something; found again now and then
    function root() {
      for (let i = 0; i < nu; i++)
        for (let j = 0; j <= i; j++) {
          let s = M[i * nu + j];
          for (let k = 0; k < j; k++) s -= M[i * nu + k] * M[j * nu + k];
          if (i > j) M[i * nu + j] = s / M[j * nu + j];
          else
            M[i * nu + i] = sqrt(max(s, 1e-14 * abs(M[i * nu + i]) + 1e-300));
        }
    }
    const down = (x) => {
        for (let i = 0; i < nu; i++) {
          let s = x[i];
          for (let k = 0; k < i; k++) s -= M[i * nu + k] * x[k];
          x[i] = s / M[i * nu + i];
        }
      },
      upw = (x) => {
        for (let i = nu - 1; i >= 0; i--) {
          let s = x[i];
          for (let k = i + 1; k < nu; k++) s -= M[k * nu + i] * x[k];
          x[i] = s / M[i * nu + i];
        }
      };
    const inertia = (P, forces) => {
      M.fill(0);
      Q.fill(0);
      for (let n = 0; n < bodies.length; n++) {
        const b = bodies[n],
          s = P[n],
          Iw = (v) => app(s.R, app(b.I, back(s.R, v)));
        // a motor's rotor turns with its joint and has a weight of its own
        for (const i of b.dofs) M[i * nu + i] += D[i].rotor ?? 0;
        const jv = b.by.map((i) => (T[i] ? S[i] : cross(S[i], sub(s.c, O[i])))),
          jw = b.by.map((i) => (T[i] ? null : Iw(S[i])));
        let f, t;
        if (forces) {
          const ac = add(
            s.a,
            add(cross(s.al, s.d), cross(s.w, cross(s.w, s.d)))
          );
          f = [-b.m * ac[0], -b.m * ac[1], -b.m * (ac[2] + g)];
          t = mul(add(Iw(s.al), cross(s.w, Iw(s.w))), -1);
        }
        for (let x = 0; x < b.by.length; x++) {
          const i = b.by[x];
          if (forces) Q[i] += dot(jv[x], f) + (T[i] ? 0 : dot(S[i], t));
          for (let y = 0; y <= x; y++)
            M[i * nu + b.by[y]] +=
              b.m * dot(jv[x], jv[y]) + (T[i] || !jw[y] ? 0 : dot(S[i], jw[y]));
        }
      }
    };
    /**
     * the conditions made ready: Y Y' = P L L' P', with those that add nothing left out. A flat linkage says
     * most things twice; which ones is remembered, and looked at afresh every so often.
     */
    function readyTies(all) {
      rank = 0;
      if (!nc) return;
      const use =
          (rows && !all ? rows : (rows = null)) ??
          Array.from({ length: nc }, (_, r) => r),
        n = use.length;
      for (const r of use) {
        const near = reach[r];
        let l = 0;
        for (let x = 0; x < near.length; x++) {
          const i = near[x];
          let s = J[r * nu + i];
          for (let y = 0; y < x; y++)
            s -= M[i * nu + near[y]] * Y[r * nu + near[y]];
          s /= M[i * nu + i];
          Y[r * nu + i] = s;
          l += s * s;
        }
        scale[r] = l > 1e-24 ? 1 / sqrt(l) : 0;
      }
      use.forEach((r, i) => (order[i] = r));
      for (let x = 0; x < n; x++)
        for (let y = 0; y <= x; y++) {
          const r = use[x],
            s = use[y];
          let d = 0;
          for (const i of reach[s]) d += Y[r * nu + i] * Y[s * nu + i];
          A[r * nc + s] = A[s * nc + r] = d * scale[r] * scale[s];
        }
      for (const r of use) left[r] = A[r * nc + r];
      for (let k = 0; k < n; k++) {
        let best = k;
        for (let i = k + 1; i < n; i++)
          if (left[order[i]] > left[order[best]]) best = i;
        const p = order[best];
        if (!(left[p] > 1e-8)) break;
        order[best] = order[k];
        order[k] = p;
        F[k] = sqrt(left[p]);
        for (let i = k + 1; i < n; i++) {
          const r = order[i];
          let s = A[r * nc + p];
          for (let h = 0; h < k; h++) s -= G[r * nc + h] * G[p * nc + h];
          G[r * nc + k] = s / F[k];
          left[r] -= G[r * nc + k] ** 2;
        }
        G[p * nc + k] = F[k];
        rank++;
      }
      if (rows && rank < rows.length) readyTies(true);
      else rows ??= Array.from(order.subarray(0, rank)).sort((x, y) => x - y);
    }
    const left = new Float64Array(nc);
    const G = new Float64Array(nc * nc),
      z = new Float64Array(nc),
      lam = new Float64Array(nc);
    /** forces λ with (J M⁻¹ J') λ = b, on the conditions that count */
    function solveTies(b) {
      lam.fill(0);
      for (let k = 0; k < rank; k++) {
        const r = order[k];
        let s = b[r] * scale[r];
        for (let h = 0; h < k; h++) s -= G[r * nc + h] * z[h];
        z[k] = s / F[k];
      }
      for (let k = rank - 1; k >= 0; k--) {
        let s = z[k];
        for (let h = k + 1; h < rank; h++) s -= G[order[h] * nc + k] * z[h];
        z[k] = s / F[k];
        lam[order[k]] = z[k] * scale[order[k]];
      }
    }
    /** takes from x (already divided by the root of M) what the conditions forbid, up to `b` */
    const rhs = new Float64Array(nc);
    function hold(x, b) {
      if (!nc) return;
      for (const r of rows) {
        let s = b ? b[r] : 0;
        for (const i of reach[r]) s -= Y[r * nu + i] * x[i];
        rhs[r] = s;
      }
      solveTies(rhs);
      for (const r of rows)
        if (lam[r]) for (const i of reach[r]) x[i] += Y[r * nu + i] * lam[r];
    }
    // ---------------------------------------------------------------- motors, springs, gas, friction
    const jointOf = new Map(joints.map((j) => [j.id, j]));
    const axisOf = new Map();
    for (const j of live) {
      const a = bodyOf(j.a),
        b = bodyOf(j.b),
        n = unit(j.n ?? [0, 0, 1]),
        o = mul(j.o, 1e-3),
        t = bodies.find((x) => x.j === j.id),
        [x] = side(n);
      axisOf.set(j.id, {
        a,
        b,
        na: ownWay(a, n),
        oa: ownPoint(a, o),
        ob: ownPoint(b, o),
        xa: ownWay(a, x),
        xb: ownWay(b, x),
        r: t && D.find((d) => bodies[d.b] === t && d.t === "r"),
        t: t && D.find((d) => bodies[d.b] === t && d.t === "t"),
        flip: t?.flip ?? 1,
        turns: 0,
        last: 0,
      });
    }
    /** how far a joint has turned or slid, and how fast; + is b against a, about n */
    function reading(P, q, id, what) {
      const x = axisOf.get(id);
      if (!x) return { x: 0, v: 0 };
      const A = x.a < 0 ? GROUND : P[x.a],
        Bb = x.b < 0 ? GROUND : P[x.b],
        n = nowWay(P, x.a, x.na);
      if (what === "t") {
        const pa = nowPoint(P, x.a, x.oa),
          pb = nowPoint(P, x.b, x.ob);
        return {
          x: dot(n, sub(pb, pa)),
          v: dot(n, sub(speedAt(Bb, pb), speedAt(A, pb))),
          n,
          pb,
        };
      }
      const v = dot(n, sub(Bb.w, A.w));
      if (x.r) return { x: q[x.r.q], v, n };
      const xa = nowWay(P, x.a, x.xa),
        xb = nowWay(P, x.b, x.xb);
      let t = Math.atan2(dot(cross(xa, xb), n), dot(xa, xb));
      t += 2 * PI * Math.round((x.last - t) / (2 * PI));
      return { x: t, v, n };
    }
    const push = (P, id, what, f, r) => {
      const x = axisOf.get(id),
        put = (b, k) => {
          if (b < 0) return;
          for (const i of bodies[b].by)
            if (what === "r") {
              if (!T[i]) Q[i] += k * f * dot(S[i], r.n);
            } else
              Q[i] +=
                k *
                f *
                (T[i]
                  ? dot(S[i], r.n)
                  : dot(cross(S[i], sub(r.pb, O[i])), r.n));
        };
      put(x.b, 1);
      put(x.a, -1);
    };
    const drives = [];
    for (const j of live) {
      const slides = j.kind === "slide" || j.kind === "both",
        turns = j.kind === "hinge" || j.kind === "both";
      const own = axisOf.get(j.id).r;
      // unless it is given: such that the free motor gets to speed in about a hundredth of a second
      if (j.motor && own)
        own.rotor =
          j.motor.rotor ?? j.motor.torque / ((j.motor.rpm * 2 * PI) / 60) / 100;
      if (j.motor && turns)
        drives.push({ id: j.id, what: "r", kind: "motor", d: j.motor });
      if (j.spring)
        drives.push({
          id: j.id,
          what:
            slides && j.kind !== "both" ? "t" : turns && !slides ? "r" : "t",
          kind: "spring",
          d: j.spring,
        });
      if (j.gas && slides)
        drives.push({ id: j.id, what: "t", kind: "gas", d: { ...j.gas } });
      if (j.clutch)
        drives.push({ id: j.id, what: "r", kind: "clutch", d: j.clutch });
      if (j.fan > 0)
        drives.push({ id: j.id, what: "r", kind: "fan", d: j.fan });
      if (j.rub > 0)
        drives.push({
          id: j.id,
          what: slides ? "t" : "r",
          kind: "rub",
          d: j.rub,
        });
    }
    const hand = { on: false };
    const throttle = { u: 1 }; // what the person asks for, 0 to 1 (−1 is backwards)
    /** adds what drives; returns [power given, power lost, energy kept in springs] */
    function drive(P, q) {
      let given = 0,
        lost = 0,
        kept = 0;
      for (const d of drives) {
        const r = reading(P, q, d.id, d.what);
        let f = 0;
        if (d.kind === "motor") {
          // the straight line of a direct-current motor: most torque standing, none at its top speed
          const top = (d.d.rpm * 2 * PI) / 60,
            x = d.d.off ? 0 : (d.d.sign ?? 1) * throttle.u;
          if (x) f = max(-1, min(1, x - r.v / top)) * d.d.torque;
          given += f * r.v;
        } else if (d.kind === "spring") {
          const k = d.d.k,
            s = r.x - (d.d.rest ?? 0) * (d.what === "t" ? 1e-3 : PI / 180);
          f = -k * s - (d.d.c ?? 0) * r.v;
          kept += (k * s * s) / 2;
          lost += (d.d.c ?? 0) * r.v * r.v;
        } else if (d.kind === "clutch") {
          // shoes thrown out by turning grip with the square of the speed, once it is over `from`
          const A = axisOf.get(d.id).a,
            w = A < 0 ? 0 : dot(P[A].w, r.n),
            w0 = (d.d.from * 2 * PI) / 60,
            most = d.d.grip * min(1, max(0, (w * w) / (w0 * w0) - 1));
          f = -most * tanh(r.v / max(0.05, most * (d.share ?? 0)));
          lost -= f * r.v;
        } else if (d.kind === "fan") {
          // air thrown about takes a torque that grows with the square of the speed
          f = -d.d * r.v * abs(r.v);
          lost -= f * r.v;
        } else if (d.kind === "rub") {
          const s = max(d.what === "r" ? 0.05 : 0.002, d.d * (d.share ?? 0));
          f = -d.d * tanh(r.v / s);
          lost -= f * r.v;
        } else if (d.d.ready) {
          f =
            d.d.sign *
            d.d.area *
            (gas(d.d, r.x, reading(P, q, d.d.crank, "r").x).p - 101325);
          given += f * r.v;
        }
        d.f = f;
        d.x = r.x;
        d.v = r.v;
        if (f) push(P, d.id, d.what, f, r);
      }
      if (hand.on) {
        // a hand that holds a point of a body by a spring
        const b = hand.b,
          x = nowPoint(P, b, hand.p),
          v = speedAt(P[b], x),
          m = bodies[b].m,
          k = m * 400,
          c = m * 30,
          f = [0, 1, 2].map((i) => k * (hand.to[i] - x[i]) - c * v[i]);
        for (const i of bodies[b].by)
          Q[i] += dot(f, T[i] ? S[i] : cross(S[i], sub(x, O[i])));
        given += dot(f, v);
      }
      return [given, lost, kept];
    }
    /**
     * The gas over a piston, four strokes: in, squeeze, burn and push, out. Squeezed and stretched without
     * losing heat, p Vᵞ stays the same; burning raises it. An ideal Otto engine with a fire that takes time.
     */
    function gas(d, x, crank) {
      const V = d.Vc + d.area * max(0, d.sign * x - d.x0),
        a =
          ((((crank - d.th0) * d.dir + d.phase + 3 * PI) % (4 * PI)) + 4 * PI) %
          (4 * PI),
        th = a - 3 * PI; // −3π … π, the fire at 0
      if (th < -PI) return { p: 101325, V, th, burnt: 0 };
      const k = 1.35,
        t = (th + 0.26) / 0.9,
        burnt = t <= 0 ? 0 : 1 - exp(-6.9 * t ** 3),
        Vm = d.Vc + d.area * d.stroke,
        u = max(0, throttle.u),
        p0 = 101325 * (0.35 + 0.65 * u),
        Qf =
          3.4e6 *
          d.area *
          d.stroke *
          (0.35 + 0.65 * u) *
          (d.off ? 0 : 1) *
          0.75 *
          (d.fuel ?? 1);
      return {
        p: (p0 * Vm ** k + (k - 1) * Qf * d.Vc ** (k - 1) * burnt) / V ** k,
        V,
        th,
        burnt,
      };
    }
    // ---------------------------------------------------------------- one step
    const books = { given: 0, lost: 0, knocked: 0 };
    function accel(q, u, out) {
      const P = pose(q, u);
      inertia(P, true);
      const [given, lost] = drive(P, q);
      root();
      conditions(P);
      readyTies();
      out.set(Q);
      down(out);
      if (nc) {
        for (let r = 0; r < nc; r++) mb[r] = -bias[r];
        hold(out, mb);
        hinged.set(lam);
      }
      upw(out);
      return [given, lost];
    }
    const mb = new Float64Array(nc),
      hinged = new Float64Array(nc);
    function rates(q, u, out) {
      for (const b of bodies)
        for (const i of b.dofs) {
          const d = D[i];
          if (d.t !== "B") out[d.q] = u[i];
          else if (d.k === 0) {
            const k = b.quat,
              [w, x, y, z] = [q[k], q[k + 1], q[k + 2], q[k + 3]],
              [a, e, c] = [u[i], u[i + 1], u[i + 2]];
            out[k] = -(a * x + e * y + c * z) / 2;
            out[k + 1] = (a * w + e * z - c * y) / 2;
            out[k + 2] = (e * w + c * x - a * z) / 2;
            out[k + 3] = (c * w + a * y - e * x) / 2;
          }
        }
    }
    const even = (q) => {
      for (const b of bodies)
        if (b.quat !== undefined) {
          const k = b.quat,
            l = hypot(q[k], q[k + 1], q[k + 2], q[k + 3]);
          for (let i = k; i < k + 4; i++) q[i] /= l;
        }
    };
    const dq = new Float64Array(nq),
      x = new Float64Array(nu);
    /** closes the loops where they stand open; returns how far open they were, in metres or radians */
    function close(q, turns = 1) {
      let open = 0;
      for (let t = 0; t < turns; t++) {
        const P = pose(q, u);
        conditions(P);
        open = 0;
        for (let r = 0; r < nc; r++) open = max(open, abs(gap[r]));
        // one that was left out has opened after all
        if (rows && open > 1e-9 && now.steps - looked > 40)
          (rows = null), (looked = now.steps);
        if (open < 1e-13) break;
        inertia(P, false);
        root();
        readyTies();
        x.fill(0);
        for (let r = 0; r < nc; r++) mb[r] = -gap[r];
        hold(x, mb);
        upw(x);
        // far from closed, small steps
        let big = 0;
        for (let i = 0; i < nu; i++) big = max(big, abs(x[i]) * (T[i] ? 5 : 1));
        const k = big > 0.4 ? 0.4 / big : 1;
        for (let i = 0; i < nu; i++) x[i] *= k;
        dq.fill(0);
        rates(q, x, dq);
        for (let i = 0; i < nq; i++) q[i] += dq[i];
        even(q);
      }
      return open;
    }
    /** takes from the speeds what the loops forbid */
    function settle(q, u) {
      if (!nc) return;
      const P = pose(q, u);
      inertia(P, false);
      root();
      conditions(P);
      readyTies();
      // u in the measure of M: L' u
      for (let i = 0; i < nu; i++) {
        let s = 0;
        for (let k = i; k < nu; k++) s += M[k * nu + i] * u[k];
        x[i] = s;
      }
      hold(x, null);
      upw(x);
      u.set(x);
    }
    const K = Array.from({ length: 4 }, () => [
        new Float64Array(nq),
        new Float64Array(nu),
      ]),
      tq = new Float64Array(nq),
      tu = new Float64Array(nu),
      power = [0, 0, 0, 0].map(() => [0, 0]);
    /** Runge and Kutta's step; false if it was too long to be trusted */
    function fly(h, sure) {
      for (let s = 0; s < 4; s++) {
        const f = [0, h / 2, h / 2, h][s],
          last = K[max(0, s - 1)];
        for (let i = 0; i < nq; i++) tq[i] = q[i] + (s ? f * last[0][i] : 0);
        for (let i = 0; i < nu; i++) tu[i] = u[i] + (s ? f * last[1][i] : 0);
        rates(tq, tu, K[s][0]);
        power[s] = accel(tq, tu, K[s][1]);
      }
      let off = 0;
      for (let i = 0; i < nu; i++) {
        const e =
          (h / 6) * abs(K[0][1][i] - K[1][1][i] - K[2][1][i] + K[3][1][i]);
        off = max(off, e / (0.05 + abs(u[i])));
      }
      if (!(off < 5e-5) && !sure) return false;
      const W = [1, 2, 2, 1];
      for (let s = 0; s < 4; s++) {
        for (let i = 0; i < nq; i++) q[i] += (h / 6) * W[s] * K[s][0][i];
        for (let i = 0; i < nu; i++) u[i] += (h / 6) * W[s] * K[s][1][i];
        books.given += (h / 6) * W[s] * power[s][0];
        books.lost += (h / 6) * W[s] * power[s][1];
      }
      even(q);
      return off < 5e-6 ? 2 : 1;
    }
    /** where the bodies are near the floor, or in it */
    function near(P, reach) {
      const out = [];
      if (floor === null) return out;
      const z0 = floor * 1e-3;
      bodies.forEach((b, i) => {
        const s = P[i];
        for (const t of b.touch) {
          let p = add(s.o, app(s.R, sub(t.o, b.o0)));
          if (t.r) {
            // the lowest point of a rim
            const n = app(s.R, t.n),
              down = sub([0, 0, -1], mul(n, -n[2])),
              l = hypot(...down);
            if (l < 1e-3) continue;
            p = add(p, mul(down, t.r / l));
          }
          if (p[2] - z0 < reach)
            out.push({ b: i, p, gap: p[2] - z0, mu: t.mu });
        }
      });
      // of many, those that lie furthest out in eight directions hold it as well as all would
      if (out.length > 40) {
        const keep = new Set();
        for (let i = 0; i < bodies.length; i++) {
          const l = out.filter((c) => c.b === i);
          for (let k = 0; k < 8; k++) {
            const w = [cos((k * PI) / 4), sin((k * PI) / 4)];
            let best = null;
            for (const c of l) {
              const v = c.p[0] * w[0] + c.p[1] * w[1] - c.gap * 20;
              if (!best || v > best.v) best = { c, v };
            }
            if (best) keep.add(best.c);
          }
        }
        return [...keep];
      }
      return out;
    }
    /**
     * The floor after a step: a sharp push where something would go into it. The speeds change at once; the
     * places by half of what that would have done in the step, as if it had come evenly.
     */
    function knock(h, C) {
      const P = pose(q, u),
        e0 = energy().E;
      inertia(P, false);
      root();
      conditions(P);
      readyTies();
      // L' u
      for (let i = 0; i < nu; i++) {
        let s = 0;
        for (let k = i; k < nu; k++) s += M[k * nu + i] * u[k];
        x[i] = s;
      }
      hold(x, null);
      const m = C.length,
        R = new Float64Array(3 * m * nu);
      C.forEach((c, k) => {
        [X[2], X[0], X[1]].forEach((n, d) => {
          const r = 3 * k + d;
          rowAt(R, r, c.b, n, c.p, 1);
          const y = R.subarray(r * nu, (r + 1) * nu);
          down(y);
          hold(y, null); // what this push does once the loops have had their say
        });
        c.f = [0, 0, 0];
        c.d = [0, 1, 2].map((d) => {
          let s = 0;
          for (let i = 0; i < nu; i++) s += R[(3 * k + d) * nu + i] ** 2;
          return s;
        });
        c.want =
          c.gap > 0 ? -c.gap / h : min(0.3, ((-c.gap - 2e-5) * 0.15) / h);
        if (c.gap <= 0 && c.gap > -2e-5) c.want = 0;
      });
      for (let turn = 0; turn < 60; turn++) {
        let moved = 0;
        for (let k = 0; k < m; k++) {
          const c = C[k];
          for (let d = 0; d < 3; d++) {
            if (!(c.d[d] > 1e-12)) continue;
            const y = (3 * k + d) * nu;
            let v = 0;
            for (let i = 0; i < nu; i++) v += R[y + i] * x[i];
            const was = c.f[d];
            let f = was + ((d ? 0 : c.want) - v) / c.d[d];
            if (!d) f = max(0, f);
            else {
              // the friction is one arrow: its length counts, not its two parts
              const other = c.f[3 - d],
                most = c.mu * c.f[0];
              f =
                max(
                  -1,
                  min(
                    1,
                    f / (sqrt(max(0, most * most - other * other)) || 1e-300)
                  )
                ) * sqrt(max(0, most * most - other * other));
            }
            c.f[d] = f;
            const by = f - was;
            if (by) {
              for (let i = 0; i < nu; i++) x[i] += R[y + i] * by;
              moved = max(moved, abs(by) * sqrt(c.d[d]));
            }
          }
        }
        if (moved < 1e-9) break;
      }
      upw(x);
      for (let i = 0; i < nu; i++) {
        tu[i] = x[i] - u[i];
        u[i] = x[i];
      }
      dq.fill(0);
      rates(q, tu, dq);
      for (let i = 0; i < nq; i++) q[i] += (h / 2) * dq[i];
      even(q);
      if (nc) {
        close(q);
        settle(q, u);
      }
      books.knocked += e0 - energy().E;
      now.touch = C.filter((c) => c.f[0] > 0).map((c) => ({
        p: mul(c.p, 1e3),
        f: c.f.map((f) => f / h),
      }));
    }
    let looked = 0;
    const now = { t: 0, h: 1 / 1200, touch: [], steps: 0 };
    /** goes on by dt seconds, in as many steps as it takes; gives up after `ms` milliseconds */
    function run(dt, ms = Infinity) {
      const t0 = performance.now(),
        end = now.t + dt;
      now.touch = [];
      if (!nu) return (now.t = end), dt;
      while (now.t < end - 1e-12) {
        let h = min(now.h, end - now.t),
          ok,
          C = [];
        while (!(ok = fly(h, h < 2e-6))) h /= 2;
        if (ok === 2) now.h = max(now.h, h) * 1.2;
        else now.h = max(h, 2e-6);
        now.h = min(now.h, 1 / 240);
        if (nc) {
          close(q);
        }
        if (floor !== null) {
          const P = pose(q, u);
          let fast = 0;
          for (const s of P)
            fast = max(fast, hypot(...s.v) + hypot(...s.w) * 0.3);
          C = near(P, max(1e-5, fast * h * 1.5 + 5e-6));
        }
        if (C.length) knock(h, C);
        else settle(q, u);
        for (const [id, a] of axisOf)
          if (!a.r) a.last = reading(pose(q, u), q, id, "r").x;
        now.t += h;
        now.steps++;
        if (performance.now() - t0 > ms) break;
      }
      return dt - (end - now.t);
    }
    function energy() {
      const P = pose(q, u);
      let T0 = 0,
        V = 0;
      bodies.forEach((b, i) => {
        const s = P[i],
          v = speedAt(s, s.c),
          l = back(s.R, s.w);
        T0 += (b.m * dot(v, v)) / 2 + dot(l, app(b.I, l)) / 2;
        V += b.m * g * s.c[2];
      });
      D.forEach((d, i) => (T0 += ((d.rotor ?? 0) * u[i] * u[i]) / 2));
      for (const d of drives)
        if (d.kind === "spring") {
          const r = reading(P, q, d.id, d.what),
            s = r.x - (d.d.rest ?? 0) * (d.what === "t" ? 1e-3 : PI / 180);
          V += (d.d.k * s * s) / 2;
        }
      return { T: T0, V, E: T0 + V };
    }
    /** a part's place now, in millimetres */
    function places() {
      const P = pose(q, u),
        out = new Map();
      parts.forEach((p) => {
        const i = bodyOf(p.id);
        if (i < 0) return void out.set(p.id, p.m);
        const b = bodies[i],
          s = P[i],
          t = sub(s.o, app(s.R, b.o0));
        out.set(
          p.id,
          Mat.mul(
            [
              s.R[0][0],
              s.R[1][0],
              s.R[2][0],
              0,
              s.R[0][1],
              s.R[1][1],
              s.R[2][1],
              0,
              s.R[0][2],
              s.R[1][2],
              s.R[2][2],
              0,
              t[0] * 1e3,
              t[1] * 1e3,
              t[2] * 1e3,
              1,
            ],
            p.m
          )
        );
      });
      return out;
    }
    /** how many ways the machine can move */
    function freedoms() {
      const P = pose(q, u);
      inertia(P, false);
      root();
      conditions(P);
      readyTies(true);
      return nu - rank;
    }
    /**
     * With one freedom, everything moves with one angle θ. If a unit push on it gives it 1/I(θ), then I(θ) is
     * the inertia the whole machine shows there. Also V(θ), the height energy. Turned by hand, once round or `turns` times.
     */
    function byHand(id, many = 96, what = "r", f, turns = 1) {
      const a = axisOf.get(id),
        d = a?.[what];
      if (!d) return null;
      const i = bodies[d.b].dofs.find((k) => D[k] === d),
        q0 = Float64Array.from(q),
        u0 = Float64Array.from(u),
        out = [];
      u.fill(0);
      for (let k = 0; k <= many; k++) {
        const th = q0[d.q] + (2 * PI * turns * k) / many;
        // the crank is led there, the rest follows
        for (let t = 0; t < 40; t++) {
          const P = pose(q, u);
          inertia(P, false);
          root();
          conditions(P);
          readyTies();
          x.fill(0);
          x[i] = 1;
          down(x);
          hold(x, null);
          let share = 0;
          upw(x);
          share = x[i];
          if (!(share > 1e-14)) {
            q.set(q0);
            u.set(u0);
            return null;
          }
          const by = th - q[d.q];
          if (abs(by) < 1e-10) {
            out.push({
              th: th - q0[d.q],
              I: 1 / share,
              V: energy().V,
              ...f?.(
                P,
                Float64Array.from(x, (v) => v / share)
              ),
            });
            break;
          }
          const s = max(-0.12, min(0.12, by)) / share;
          for (let j = 0; j < nu; j++) x[j] *= s;
          dq.fill(0);
          rates(q, x, dq);
          for (let j = 0; j < nq; j++) q[j] += dq[j];
          even(q);
          close(q, 6);
        }
        if (out.length !== k + 1) break;
      }
      q.set(q0);
      u.set(u0);
      return out.length === many + 1 ? out : null;
    }
    // ---------------------------------------------------------------- made ready
    const open = nc ? close(q, 200) : 0;
    settle(q, u);
    for (const d of drives)
      if (d.kind === "rub" || d.kind === "clutch") {
        // how fast a unit of push speeds this joint up: friction may not be stiffer than a step can follow
        const P = pose(q, u);
        inertia(P, false);
        root();
        conditions(P);
        readyTies();
        const r = reading(P, q, d.id, d.what);
        Q.fill(0);
        push(P, d.id, d.what, 1, r);
        x.set(Q);
        down(x);
        hold(x, null);
        upw(x);
        let v = 0;
        for (let i = 0; i < nu; i++) v += x[i] * Q[i];
        d.share = v / 1200;
      }
    for (const d of drives)
      if (d.kind === "gas") {
        // it pushes the piston towards the crank; turned by hand once, the top of the stroke is found
        const g0 = d.d,
          c = jointOf.get(g0.crank);
        if (!c || !axisOf.has(g0.crank)) continue;
        const r0 = reading(pose(q, u), q, d.id, "t");
        g0.sign ??= Math.sign(dot(r0.n, sub(mul(c.o, 1e-3), r0.pb))) || 1;
        const turn = byHand(g0.crank, 180, "r", (P) => ({
          x: reading(P, q, d.id, "t").x,
        }));
        if (!turn) continue;
        // + is the way the gas pushes: away from the head
        const s = g0.sign,
          xs = turn.map((t) => t.x * s),
          k = xs.indexOf(min(...xs)),
          stroke = max(...xs) - min(...xs);
        if (stroke < 1e-6) continue;
        Object.assign(g0, {
          ready: true,
          sign: s,
          area: PI * (g0.bore / 2000) ** 2,
          x0: min(...xs),
          stroke,
          Vc: 0,
          th0: turn[k].th + 0,
          dir: g0.dir ?? 1,
          phase: ((g0.phase ?? 0) * PI) / 180,
        });
        g0.Vc = (g0.area * stroke) / ((g0.squeeze ?? 9) - 1);
        g0.start = reading(pose(q, u), q, g0.crank, "r").x;
        g0.th0 += g0.start;
        // an engine on its own that is started while its piston rises begins with an open valve: squeezed
        // at once, it would kick back. At the very top it begins with the fire
        const before =
          ((((g0.th0 - g0.start) * g0.dir) % (2 * PI)) + 2 * PI) % (2 * PI);
        if (
          g0.phase === 0 &&
          jointOf.get(d.id).gas.phase === undefined &&
          drives.filter((e) => e.kind === "gas").length === 1 &&
          before > 1e-6 &&
          before < PI
        )
          g0.th0 += 2 * PI;
      }
    return {
      q,
      u,
      run,
      energy,
      places,
      /** how each body turns now, rad/s, in the order of `bodies` */
      turning: () => pose(q, u).map((s) => s.w),
      freedoms,
      byHand,
      books,
      now,
      throttle,
      open,
      bodies,
      loops: ties.length,
      drives,
      /** takes hold of a part at a point of the world (mm), draws it to another, or lets go */
      grab(id, x) {
        const b = bodyOf(id);
        if (b < 0 || b === undefined) return false;
        x = mul(x, 1e-3);
        const s = pose(q, u)[b];
        Object.assign(hand, { on: true, b, p: back(s.R, sub(x, s.o)), to: x });
        return true;
      },
      pull: (x) => (hand.to = mul(x, 1e-3)),
      drop: () => (hand.on = false),
      gas: (d) => gas(d.d, d.x ?? 0, reading(pose(q, u), q, d.d.crank, "r").x),
      read: (id, what = "r") => reading(pose(q, u), q, id, what),
      /** gives a joint a speed, and all that hangs on it follows */
      spin(id, w) {
        const a = axisOf.get(id),
          d = a?.r;
        if (!d) return false;
        const i = bodies[d.b].dofs.find((k) => D[k] === d),
          P = pose(q, u);
        inertia(P, false);
        root();
        conditions(P);
        readyTies();
        x.fill(0);
        x[i] = 1;
        down(x);
        hold(x, null);
        upw(x);
        const k = (w - u[i]) / x[i];
        for (let j = 0; j < nu; j++) u[j] += x[j] * k;
        return true;
      },
      forces: () => hinged,
      bodyOf,
      jointOf,
    };
  }
  return { build, WAYS };
})();
if (typeof module !== "undefined") module.exports = Motion;
