/*
 * Rigid bodies in space, joined in chains and trees: a first core for the builder in 3D.
 *
 * Every joint has its own coordinates, as in the flat builder, so a joint cannot come apart.
 * A hinge has one angle. A ball joint and a free body turn by a unit quaternion, since any
 * three angles fail at some position. The speeds u are turning rates about axes fixed in the
 * body before it, and for a free body the speed of its middle. The equations are
 *     M(q) u' = Q,   M = sum over bodies of m Jv'Jv + Jw' I Jw,
 * with all forces and all that comes from turning axes in Q.
 */
const Space = (() => {
  const dot = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2],
    cross = (a, b) => [
      a[1] * b[2] - a[2] * b[1],
      a[2] * b[0] - a[0] * b[2],
      a[0] * b[1] - a[1] * b[0],
    ],
    add = (a, b) => [a[0] + b[0], a[1] + b[1], a[2] + b[2]],
    sub = (a, b) => [a[0] - b[0], a[1] - b[1], a[2] - b[2]],
    mul = (a, k) => [a[0] * k, a[1] * k, a[2] * k],
    unit = (a) => mul(a, 1 / Math.sqrt(dot(a, a))),
    // matrices are three rows
    app = (R, v) => [dot(R[0], v), dot(R[1], v), dot(R[2], v)],
    back = (R, v) =>
      add(add(mul(R[0], v[0]), mul(R[1], v[1])), mul(R[2], v[2])),
    mat = (A, B) => A.map((r) => back(B, r)),
    ofQuat = ([w, x, y, z]) => [
      [1 - 2 * (y * y + z * z), 2 * (x * y - w * z), 2 * (x * z + w * y)],
      [2 * (x * y + w * z), 1 - 2 * (x * x + z * z), 2 * (y * z - w * x)],
      [2 * (x * z - w * y), 2 * (y * z + w * x), 1 - 2 * (x * x + y * y)],
    ],
    about = (a, t) => {
      const s = Math.sin(t / 2);
      return [Math.cos(t / 2), a[0] * s, a[1] * s, a[2] * s];
    },
    X = [
      [1, 0, 0],
      [0, 1, 0],
      [0, 0, 1],
    ];

  /**
   * bodies: [{ parent: index or -1, joint: "hinge" | "ball" | "free", at: the joint in the
   * parent's axes from the parent's joint, axis: of a hinge, mid: middle of mass from the own
   * joint, m, I: three moments about the middle, along the body's own axes }], parents first.
   */
  function world(bodies, g = 9.81) {
    const B = bodies.map((b) => ({
      ...b,
      mid: b.joint === "free" ? [0, 0, 0] : b.mid,
    }));
    let nu = 0,
      nq = 0;
    for (const b of B) {
      b.u = nu;
      b.q = nq;
      nu += { hinge: 1, ball: 3, free: 6 }[b.joint];
      nq += { hinge: 1, ball: 4, free: 7 }[b.joint];
      if (b.joint === "hinge") b.axis = unit(b.axis);
      if (b.joint === "free" && b.parent >= 0)
        throw new Error("a free body has no parent");
    }
    // which joint speeds move which body
    B.forEach((b) => {
      b.by = b.parent < 0 ? [] : [...B[b.parent].by];
      for (let i = b.u; i < b.u + { hinge: 1, ball: 3, free: 6 }[b.joint]; i++)
        b.by.push(i);
    });
    const q = new Float64Array(nq),
      u = new Float64Array(nu);
    for (const b of B)
      if (b.joint === "ball") q[b.q] = 1;
      else if (b.joint === "free") {
        q.set(b.at ?? [0, 0, 0], b.q);
        q[b.q + 3] = 1;
      }
    const S = Array(nu), // the axis of each speed
      O = Array(nu), // the point it turns about; null: it moves and does not turn
      M = new Float64Array(nu * nu),
      Q = new Float64Array(nu);
    /** where everything is and how it moves */
    function pose(q, u) {
      return B.reduce((P, b) => {
        const p = b.parent < 0 ? null : P[b.parent],
          R0 = p ? p.R : X,
          w0 = p ? p.w : [0, 0, 0];
        let o,
          turn,
          vo,
          i = b.u;
        if (b.joint === "free") {
          o = [q[b.q], q[b.q + 1], q[b.q + 2]];
          vo = [u[i], u[i + 1], u[i + 2]];
          for (let k = 0; k < 3; k++) {
            S[i + k] = X[k];
            O[i + k] = null;
          }
          i += 3;
        } else {
          const r = app(R0, b.at);
          o = p ? add(p.o, r) : b.at;
          vo = p ? add(p.vo, cross(w0, r)) : [0, 0, 0];
        }
        let rel = [0, 0, 0];
        if (b.joint === "hinge") {
          S[i] = app(R0, b.axis);
          O[i] = o;
          rel = mul(S[i], u[i]);
          turn = about(b.axis, q[b.q]);
        } else {
          const at = b.joint === "free" ? b.q + 3 : b.q;
          turn = [q[at], q[at + 1], q[at + 2], q[at + 3]];
          for (let k = 0; k < 3; k++) {
            S[i + k] = [R0[0][k], R0[1][k], R0[2][k]];
            O[i + k] = o;
            rel = add(rel, mul(S[i + k], u[i + k]));
          }
        }
        const R = mat(R0, ofQuat(turn)),
          w = add(w0, rel),
          d = app(R, b.mid);
        P.push({
          R,
          o,
          vo,
          w,
          w0,
          rel,
          c: add(o, d),
          d,
          vc: add(vo, cross(w, d)),
        });
        return P;
      }, []);
    }
    /** u' for a state; false if something that moves has no mass */
    function accel(q, u, out) {
      const P = pose(q, u);
      M.fill(0);
      Q.fill(0);
      B.forEach((b, n) => {
        const s = P[n],
          p = b.parent < 0 ? null : P[b.parent];
        // what the accelerations would be if no speed changed
        s.al = add(p ? p.al : [0, 0, 0], cross(s.w0, s.rel));
        if (p) {
          const r = sub(s.o, p.o);
          s.ao = add(p.ao, add(cross(p.al, r), cross(p.w, cross(p.w, r))));
        } else s.ao = [0, 0, 0];
        const ac = add(
            s.ao,
            add(cross(s.al, s.d), cross(s.w, cross(s.w, s.d)))
          ),
          Iw = (v) =>
            app(
              s.R,
              back(s.R, v).map((x, k) => x * b.I[k])
            ),
          F = [-b.m * ac[0], -b.m * ac[1], -b.m * (ac[2] + g)],
          N = mul(add(Iw(s.al), cross(s.w, Iw(s.w))), -1),
          Jv = b.by.map((i) => (O[i] ? cross(S[i], sub(s.c, O[i])) : S[i])),
          IJ = b.by.map((i) => (O[i] ? Iw(S[i]) : null));
        b.by.forEach((i, x) => {
          Q[i] += dot(Jv[x], F) + (O[i] ? dot(S[i], N) : 0);
          for (let y = 0; y <= x; y++) {
            const j = b.by[y];
            M[i * nu + j] +=
              b.m * dot(Jv[x], Jv[y]) + (O[i] && IJ[y] ? dot(S[i], IJ[y]) : 0);
          }
        });
      });
      // Cholesky, in place
      for (let i = 0; i < nu; i++)
        for (let j = 0; j <= i; j++) {
          let s = M[i * nu + j];
          for (let k = 0; k < j; k++) s -= M[i * nu + k] * M[j * nu + k];
          if (i > j) M[i * nu + j] = s / M[j * nu + j];
          else if (!(s > 0)) return false;
          else M[i * nu + i] = Math.sqrt(s);
        }
      for (let i = 0; i < nu; i++) {
        let s = Q[i];
        for (let k = 0; k < i; k++) s -= M[i * nu + k] * out[k];
        out[i] = s / M[i * nu + i];
      }
      for (let i = nu - 1; i >= 0; i--) {
        let s = out[i];
        for (let k = i + 1; k < nu; k++) s -= M[k * nu + i] * out[k];
        out[i] = s / M[i * nu + i];
      }
      return true;
    }
    /** q' = N(q) u */
    function rates(q, u, out) {
      for (const b of B) {
        let i = b.u,
          k = b.q;
        if (b.joint === "hinge") {
          out[k] = u[i];
          continue;
        }
        if (b.joint === "free") for (let n = 0; n < 3; n++) out[k++] = u[i++];
        const [w, x, y, z] = [q[k], q[k + 1], q[k + 2], q[k + 3]],
          [a, e, c] = [u[i], u[i + 1], u[i + 2]];
        out[k] = -(a * x + e * y + c * z) / 2;
        out[k + 1] = (a * w + e * z - c * y) / 2;
        out[k + 2] = (e * w + c * x - a * z) / 2;
        out[k + 3] = (c * w + a * y - e * x) / 2;
      }
    }
    const K = Array.from({ length: 4 }, () => [
        new Float64Array(nq),
        new Float64Array(nu),
      ]),
      tq = new Float64Array(nq),
      tu = new Float64Array(nu);
    function step(h) {
      for (let s = 0; s < 4; s++) {
        const f = [0, h / 2, h / 2, h][s],
          last = K[Math.max(0, s - 1)];
        for (let i = 0; i < nq; i++) tq[i] = q[i] + f * last[0][i];
        for (let i = 0; i < nu; i++) tu[i] = u[i] + f * last[1][i];
        if (s === 0) {
          tq.set(q);
          tu.set(u);
        }
        rates(tq, tu, K[s][0]);
        if (!accel(tq, tu, K[s][1])) return false;
      }
      const sum = (v, w) => {
        for (let i = 0; i < v.length; i++)
          v[i] +=
            (h / 6) *
            (K[0][w][i] + 2 * K[1][w][i] + 2 * K[2][w][i] + K[3][w][i]);
      };
      sum(q, 0);
      sum(u, 1);
      for (const b of B) {
        if (b.joint === "hinge") continue;
        const k = b.joint === "free" ? b.q + 3 : b.q,
          l = Math.hypot(q[k], q[k + 1], q[k + 2], q[k + 3]);
        for (let i = k; i < k + 4; i++) q[i] /= l;
      }
      return true;
    }
    /** energy, and the turning (angular momentum) about the point `at` */
    function books(at = [0, 0, 0]) {
      let E = 0,
        L = [0, 0, 0];
      pose(q, u).forEach((s, n) => {
        const b = B[n],
          h = app(
            s.R,
            back(s.R, s.w).map((x, k) => x * b.I[k])
          );
        E += (b.m * dot(s.vc, s.vc)) / 2 + dot(s.w, h) / 2 + b.m * g * s.c[2];
        L = add(L, add(h, mul(cross(sub(s.c, at), s.vc), b.m)));
      });
      return { E, L };
    }
    return { q, u, step, accel, books, pose: () => pose(q, u), bodies: B, nu };
  }
  return { world, dot, cross, add, sub, mul, unit, app, back, about, ofQuat };
})();
if (typeof module !== "undefined") module.exports = Space;
