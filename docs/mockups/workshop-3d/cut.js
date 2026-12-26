/*
 * Joining, cutting and weighing solids. A solid is a closed skin of flat, convex pieces
 *     { p: corners, n: a normal at each corner, w: [nx, ny, nz, d] its plane, f: the face it is of }.
 *
 * To cut one solid with another, the pieces that really cross are split along each other's planes. Every
 * piece is then wholly inside, wholly outside or lying on the other skin, and that is found by a ray from
 * its middle: a ray that starts inside leaves the skin once more than it enters. What to keep follows.
 */
const Cut = (() => {
  const { abs, min, max, hypot } = Math,
    EPS = 1e-6;
  const sub = (a, b) => [a[0] - b[0], a[1] - b[1], a[2] - b[2]],
    dot = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2],
    cross = (a, b) => [
      a[1] * b[2] - a[2] * b[1],
      a[2] * b[0] - a[0] * b[2],
      a[0] * b[1] - a[1] * b[0],
    ],
    unit = (a) => {
      const l = hypot(a[0], a[1], a[2]) || 1;
      return [a[0] / l, a[1] / l, a[2] / l];
    };
  /** the plane of a ring of corners, by Newell's sum, which bears corners that lie in one line */
  function plane(p) {
    let x = 0,
      y = 0,
      z = 0;
    for (let i = 0; i < p.length; i++) {
      const a = p[i],
        b = p[(i + 1) % p.length];
      x += (a[1] - b[1]) * (a[2] + b[2]);
      y += (a[2] - b[2]) * (a[0] + b[0]);
      z += (a[0] - b[0]) * (a[1] + b[1]);
    }
    const l = hypot(x, y, z);
    if (!(l > 1e-14)) return null;
    const n = [x / l, y / l, z / l];
    let d = 0;
    for (const q of p) d += dot(n, q);
    return [...n, d / p.length];
  }
  function poly(p, f, n) {
    const w = plane(p);
    return w && { p, n: n ?? p.map(() => [w[0], w[1], w[2]]), w, f };
  }
  const box = (q) => {
    if (q.b) return q.b;
    const b = [Infinity, Infinity, Infinity, -Infinity, -Infinity, -Infinity];
    for (const v of q.p)
      for (let k = 0; k < 3; k++) {
        if (v[k] < b[k]) b[k] = v[k];
        if (v[k] > b[k + 3]) b[k + 3] = v[k];
      }
    return (q.b = b);
  };
  const boxes = (S) =>
    S.reduce(
      (b, q) => {
        const c = box(q);
        for (let k = 0; k < 3; k++) {
          b[k] = min(b[k], c[k]);
          b[k + 3] = max(b[k + 3], c[k + 3]);
        }
        return b;
      },
      [Infinity, Infinity, Infinity, -Infinity, -Infinity, -Infinity]
    );
  const meet = (a, b, e) =>
    a[0] <= b[3] + e &&
    b[0] <= a[3] + e &&
    a[1] <= b[4] + e &&
    b[1] <= a[4] + e &&
    a[2] <= b[5] + e &&
    b[2] <= a[5] + e;

  /** a piece parted by a plane: [behind, in front]; null where there is nothing */
  function part(q, w, e) {
    const s = q.p.map((v) => dot(w, v) - w[3]);
    if (s.every((x) => x <= e)) return [q, null];
    if (s.every((x) => x >= -e)) return [null, q];
    const A = { p: [], n: [] },
      B = { p: [], n: [] };
    for (let i = 0; i < s.length; i++) {
      const j = (i + 1) % s.length;
      if (s[i] <= e) A.p.push(q.p[i]), A.n.push(q.n[i]);
      if (s[i] >= -e) B.p.push(q.p[i]), B.n.push(q.n[i]);
      if ((s[i] < -e && s[j] > e) || (s[i] > e && s[j] < -e)) {
        const t = s[i] / (s[i] - s[j]),
          mix = (a, b) => [
            a[0] + t * (b[0] - a[0]),
            a[1] + t * (b[1] - a[1]),
            a[2] + t * (b[2] - a[2]),
          ],
          v = mix(q.p[i], q.p[j]),
          n = unit(mix(q.n[i], q.n[j]));
        A.p.push(v);
        A.n.push(n);
        B.p.push(v);
        B.n.push(n);
      }
    }
    const make = (o) =>
      o.p.length > 2 ? { p: o.p, n: o.n, w: q.w, f: q.f } : null;
    return [make(A), make(B)];
  }
  /** where a piece crosses a plane: the ends of that stretch, measured along `dir` */
  function stretch(q, w, dir, e) {
    let lo = Infinity,
      hi = -Infinity;
    const s = q.p.map((v) => dot(w, v) - w[3]);
    for (let i = 0; i < s.length; i++) {
      const j = (i + 1) % s.length;
      let v = null;
      if (abs(s[i]) <= e) v = q.p[i];
      else if (abs(s[j]) > e && s[i] < 0 !== s[j] < 0) {
        const t = s[i] / (s[i] - s[j]);
        v = [0, 1, 2].map((k) => q.p[i][k] + t * (q.p[j][k] - q.p[i][k]));
      }
      if (v) {
        const x = dot(dir, v);
        if (x < lo) lo = x;
        if (x > hi) hi = x;
      }
    }
    return [lo, hi];
  }
  /** pieces sorted into boxes of space, so that each asks only its neighbours */
  function sorted(S) {
    const B = boxes(S),
      n = max(1, min(40, Math.round(Math.cbrt(S.length)))),
      size = [0, 1, 2].map((k) => max((B[k + 3] - B[k]) / n, 1e-9)),
      cells = new Map(),
      span = (b, k, e) => [
        max(0, min(n - 1, Math.floor((b[k] - e - B[k]) / size[k]))),
        max(0, min(n - 1, Math.floor((b[k + 3] + e - B[k]) / size[k]))),
      ],
      over = (b, e, f) => {
        const [x, y, z] = [0, 1, 2].map((k) => span(b, k, e));
        for (let i = x[0]; i <= x[1]; i++)
          for (let j = y[0]; j <= y[1]; j++)
            for (let k = z[0]; k <= z[1]; k++) f((i * n + j) * n + k);
      };
    S.forEach((q, i) =>
      over(box(q), 1e-6, (c) =>
        cells.has(c) ? cells.get(c).push(i) : cells.set(c, [i])
      )
    );
    const seen = new Int32Array(S.length).fill(-1);
    let mark = 0;
    return (b, e) => {
      const out = [];
      if (!meet(b, B, e)) return out;
      mark++;
      over(b, e, (c) => {
        for (const i of cells.get(c) ?? [])
          if (seen[i] !== mark) {
            seen[i] = mark;
            if (meet(b, box(S[i]), e)) out.push(S[i]);
          }
      });
      return out;
    };
  }
  /**
   * What is left of piece q once the skin pieces `other` have parted it and `keep` has judged every part.
   * Where both halves of a split are kept whole, the split is forgotten, so that pieces stay few.
   */
  function left(q, other, i, j, e, keep) {
    for (; i < other.length; i++, j = 0) {
      const b = other[i];
      if (!meet(box(q), box(b), e)) continue;
      const side = b.p.map((v) => dot(q.w, v) - q.w[3]);
      let w = null;
      if (side.every((x) => abs(x) <= e)) {
        // in one plane: split along the sides of b, but only where b's outline runs through q
        for (; j < b.p.length && !w; j++) {
          const c = b.p[j],
            d = b.p[(j + 1) % b.p.length],
            along = unit(sub(d, c)),
            m = unit(cross(along, b.w)),
            cut = [...m, dot(m, c)],
            s = stretch(q, cut, along, e);
          if (min(s[1], dot(along, d)) - max(s[0], dot(along, c)) > e) w = cut;
        }
        j--;
      } else if (!side.every((x) => x > e) && !side.every((x) => x < -e)) {
        const dir = unit(cross(q.w, b.w)),
          s = stretch(q, b.w, dir, e),
          t = stretch(b, q.w, dir, e);
        if (min(s[1], t[1]) - max(s[0], t[0]) > e) w = b.w;
      }
      if (!w) continue;
      const [x, y] = part(q, w, e);
      j++;
      if (!x || !y) {
        if (j < b.p.length && side.every((h) => abs(h) <= e)) i--;
        else j = 0;
        if (j) {
          // the next side of the same piece
          return left(q, other, i + 1, j, e, keep);
        }
        continue;
      }
      const flat = side.every((h) => abs(h) <= e) && j < b.p.length,
        A = left(x, other, flat ? i : i + 1, flat ? j : 0, e, keep),
        B = left(y, other, flat ? i : i + 1, flat ? j : 0, e, keep);
      return A.length === 1 && B.length === 1 && A[0] === x && B[0] === y
        ? [q]
        : [...A, ...B];
    }
    return keep(q) ? [q] : [];
  }
  const WAYS = [
    [0.5403023, 0.6143, 0.5751],
    [-0.31337, 0.70711, 0.63391],
    [0.8191, -0.3417, 0.4607],
    [0.1234567, 0.271828, -0.954341],
    [-0.6180339, -0.5147, 0.5943],
  ].map(unit);
  /** is the point inside? +1 inside, −1 outside, 0 when no way of asking is clear */
  function inside(S, B, v, e) {
    for (let k = 0; k < 3; k++)
      if (v[k] < B[k] - e || v[k] > B[k + 3] + e) return -1;
    for (const r of WAYS) {
      let turns = 0,
        clear = true;
      for (const q of S) {
        const down = dot(q.w, r),
          far = q.w[3] - dot(q.w, v);
        if (abs(down) < 1e-9) {
          if (abs(far) < e) {
            clear = false;
            break;
          }
          continue;
        }
        const t = far / down;
        if (t < 0) continue;
        const b = box(q),
          x = v[0] + t * r[0],
          y = v[1] + t * r[1],
          z = v[2] + t * r[2];
        if (
          x < b[0] - e ||
          x > b[3] + e ||
          y < b[1] - e ||
          y > b[4] + e ||
          z < b[2] - e ||
          z > b[5] + e
        )
          continue;
        let least = Infinity;
        const p = q.p;
        for (let i = 0; i < p.length && least > -e; i++) {
          const a = p[i],
            c = p[(i + 1) % p.length],
            ex = c[0] - a[0],
            ey = c[1] - a[1],
            ez = c[2] - a[2],
            l = hypot(ex, ey, ez) || 1;
          // how far inside this side the ray goes through
          const h =
            ((q.w[1] * ez - q.w[2] * ey) * (x - a[0]) +
              (q.w[2] * ex - q.w[0] * ez) * (y - a[1]) +
              (q.w[0] * ey - q.w[1] * ex) * (z - a[2])) /
            l;
          if (h < least) least = h;
        }
        if (least < -e) continue;
        if (least < e || t < e) {
          clear = false; // it grazes a side: ask again another way
          break;
        }
        turns += down > 0 ? 1 : -1;
      }
      if (clear) return turns > 0 ? 1 : -1;
    }
    return 0;
  }
  const middle = (q) => {
    const c = [0, 0, 0];
    for (const v of q.p) for (let k = 0; k < 3; k++) c[k] += v[k] / q.p.length;
    return c;
  };
  const within = (q, v, e) => {
    for (let i = 0; i < q.p.length; i++) {
      const a = q.p[i],
        m = unit(cross(q.w, sub(q.p[(i + 1) % q.p.length], a)));
      if (dot(m, sub(v, a)) < -e) return false;
    }
    return true;
  };
  const flip = (q) => ({
    p: [...q.p].reverse(),
    n: [...q.n].reverse().map((n) => n.map((x) => -x)),
    w: q.w.map((x) => -x),
    f: q.f,
  });
  /** how: "add", "cut" (B taken out of A) or "keep" (only what both have) */
  function both(A, B, how) {
    if (!A.length) return how === "add" ? B : [];
    if (!B.length) return how === "keep" ? [] : A;
    const bA = boxes(A),
      bB = boxes(B),
      big = max(
        ...[0, 1, 2].map((k) => max(bA[k + 3] - bA[k], bB[k + 3] - bB[k]))
      ),
      e = max(EPS, big * 2e-9);
    if (!meet(bA, bB, e))
      return how === "add" ? [...A, ...B] : how === "cut" ? A : [];
    const nA = sorted(A),
      nB = sorted(B),
      out = [];
    const where = (q, S, box0, near) => {
      const m = middle(q);
      for (const o of near([m[0], m[1], m[2], m[0], m[1], m[2]], 4 * e))
        if (abs(dot(o.w, m) - o.w[3]) < 3 * e && abs(dot(o.w, q.w)) > 1 - 1e-7)
          if (within(o, m, e)) return dot(o.w, q.w) > 0 ? "same" : "facing";
      return inside(S, box0, m, e) > 0 ? "in" : "out";
    };
    const goodA = {
        add: ["out", "same"],
        cut: ["out", "facing"],
        keep: ["in", "same"],
      }[how],
      goodB = how === "add" ? "out" : "in";
    for (const q of A)
      out.push(
        ...left(q, nB(box(q), e), 0, 0, e, (p) =>
          goodA.includes(where(p, B, bB, nB))
        )
      );
    for (const q of B)
      for (const p of left(
        q,
        nA(box(q), e),
        0,
        0,
        e,
        (p) => where(p, A, bA, nA) === goodB
      ))
        out.push(how === "cut" ? flip(p) : p);
    return out;
  }

  /**
   * Volume, middle and the moments of a solid of density 1, exactly for its flat pieces: each triangle
   * and the origin make a pyramid, and the pyramids' signed shares add up (the divergence theorem).
   * I: [xx, yy, zz, xy, yz, zx] about the middle, the last three with the sign of ∫xy.
   */
  function weigh(S) {
    let V = 0;
    const c = [0, 0, 0],
      s = [0, 0, 0, 0, 0, 0]; // ∫x² ∫y² ∫z² ∫xy ∫yz ∫zx
    if (!S.length) return { V: 0, c, I: s };
    const o = middle(S[0]); // near the solid, so that no large numbers cancel
    for (const q of S)
      for (let i = 1; i + 1 < q.p.length; i++) {
        const A = sub(q.p[0], o),
          B = sub(q.p[i], o),
          C = sub(q.p[i + 1], o),
          v = dot(A, cross(B, C)) / 6;
        V += v;
        const sum = [0, 1, 2].map((k) => A[k] + B[k] + C[k]);
        for (let k = 0; k < 3; k++) c[k] += (v * sum[k]) / 4;
        const two = (i, j) =>
          (v * (sum[i] * sum[j] + A[i] * A[j] + B[i] * B[j] + C[i] * C[j])) /
          20;
        [
          [0, 0],
          [1, 1],
          [2, 2],
          [0, 1],
          [1, 2],
          [2, 0],
        ].forEach(([i, j], k) => (s[k] += two(i, j)));
      }
    if (!(abs(V) > 1e-300)) return { V: 0, c: o, I: [0, 0, 0, 0, 0, 0] };
    const m = c.map((x) => x / V);
    [
      [0, 0],
      [1, 1],
      [2, 2],
      [0, 1],
      [1, 2],
      [2, 0],
    ].forEach(([i, j], k) => (s[k] -= V * m[i] * m[j]));
    return {
      V,
      c: m.map((x, k) => x + o[k]),
      I: [s[1] + s[2], s[0] + s[2], s[0] + s[1], s[3], s[4], s[5]],
    };
  }

  /**
   * Triangles that meet corner to corner, as printers and other programs want them: a corner that lies
   * on the middle of a neighbour's side becomes a corner of the neighbour too.
   */
  function heal(S) {
    const B = boxes(S),
      e = 1e-6 * max(1, B[3] - B[0], B[4] - B[1], B[5] - B[2]),
      seen = new Map(),
      V = [];
    const same = (v) => {
      const k = v.map((x) => Math.round(x / e / 4));
      for (let i = 0; i < 27; i++) {
        const h = seen.get(
          `${k[0] + ((i % 3) - 1)},${k[1] + ((((i / 3) | 0) % 3) - 1)},${k[2] + (((i / 9) | 0) - 1)}`
        );
        if (h) return h;
      }
      seen.set(k.join(), v);
      V.push(v);
      return v;
    };
    const P = S.map((q) => q.p.map(same));
    V.sort((a, b) => a[0] - b[0]);
    const from = (x) => {
      let a = 0,
        b = V.length;
      while (a < b) {
        const m = (a + b) >> 1;
        V[m][0] < x ? (a = m + 1) : (b = m);
      }
      return a;
    };
    return P.flatMap((p, k) => {
      p = p.filter((v, i) => v !== p.at(i - 1));
      if (p.length < 3) return [];
      const ring = [];
      p.forEach((a, i) => {
        const b = p[(i + 1) % p.length],
          d = sub(b, a),
          l = hypot(...d),
          u = unit(d),
          on = [];
        for (
          let j = from(min(a[0], b[0]) - e);
          j < V.length && V[j][0] <= max(a[0], b[0]) + e;
          j++
        ) {
          const r = sub(V[j], a),
            t = dot(r, u);
          if (
            t > e &&
            t < l - e &&
            hypot(
              ...sub(
                r,
                u.map((x) => x * t)
              )
            ) <
              2 * e
          )
            on.push([t, V[j]]);
        }
        ring.push(a, ...on.sort((x, y) => x[0] - y[0]).map((x) => x[1]));
      });
      if (ring.length === 3) return [ring];
      if (ring.length === p.length)
        return Array.from({ length: p.length - 2 }, (_, i) => [
          p[0],
          p[i + 1],
          p[i + 2],
        ]);
      const m = middle(S[k]);
      return ring.map((a, i) => [m, a, ring[(i + 1) % ring.length]]);
    });
  }

  /** triangles for the drawing */
  function mesh(S) {
    const P = [],
      N = [];
    for (const q of S)
      for (let i = 1; i + 1 < q.p.length; i++) {
        P.push(q.p[0], q.p[i], q.p[i + 1]);
        N.push(q.n[0], q.n[i], q.n[i + 1]);
      }
    return { P, N, E: [] };
  }
  /** a solid put elsewhere by a matrix that turns, moves, mirrors or scales evenly */
  function put(S, m) {
    const at = (v) => [
        m[0] * v[0] + m[4] * v[1] + m[8] * v[2] + m[12],
        m[1] * v[0] + m[5] * v[1] + m[9] * v[2] + m[13],
        m[2] * v[0] + m[6] * v[1] + m[10] * v[2] + m[14],
      ],
      to = (v) =>
        unit([
          m[0] * v[0] + m[4] * v[1] + m[8] * v[2],
          m[1] * v[0] + m[5] * v[1] + m[9] * v[2],
          m[2] * v[0] + m[6] * v[1] + m[10] * v[2],
        ]),
      turned =
        dot(cross([m[0], m[1], m[2]], [m[4], m[5], m[6]]), [
          m[8],
          m[9],
          m[10],
        ]) < 0;
    return S.map((q) => {
      const p = q.p.map(at),
        n = q.n.map(to);
      if (turned) p.reverse(), n.reverse();
      const w = to(q.w);
      return { p, n, w: [...w, dot(w, p[0])], f: q.f };
    });
  }
  // what a ray asks of every face, laid out once for a solid: its plane, a ball round it, its edges
  const asked = new WeakMap();
  function ready(S) {
    let r = asked.get(S);
    if (r) return r;
    const face = new Float64Array(8 * S.length),
      from = new Int32Array(S.length + 1),
      edge = [];
    S.forEach((q, i) => {
      const c = middle(q);
      let far = 0;
      q.p.forEach((a, k) => {
        const m = unit(cross(q.w, sub(q.p[(k + 1) % q.p.length], a)));
        edge.push(m[0], m[1], m[2], dot(m, a) - 1e-6);
        far = max(far, hypot(...sub(a, c)));
      });
      face.set([...q.w, ...c, (far + 1e-3) ** 2], 8 * i);
      from[i + 1] = edge.length;
    });
    asked.set(S, (r = { face, from, edge: Float64Array.from(edge) }));
    return r;
  }
  /** where a ray first meets the solid: { t, q, v } */
  function shot(S, from, way) {
    const R = ready(S),
      { face, edge } = R,
      [x, y, z] = from,
      [a, b, c] = way;
    let best = Infinity,
      hit = -1;
    next: for (let i = 0, o = 0; i < S.length; i++, o += 8) {
      const down = face[o] * a + face[o + 1] * b + face[o + 2] * c;
      if (abs(down) < 1e-12) continue;
      const t =
        (face[o + 3] - face[o] * x - face[o + 1] * y - face[o + 2] * z) / down;
      if (!(t > 1e-6) || t >= best) continue;
      const X = x + t * a,
        Y = y + t * b,
        Z = z + t * c,
        dx = X - face[o + 4],
        dy = Y - face[o + 5],
        dz = Z - face[o + 6];
      if (dx * dx + dy * dy + dz * dz > face[o + 7]) continue;
      for (let e = R.from[i]; e < R.from[i + 1]; e += 4)
        if (edge[e] * X + edge[e + 1] * Y + edge[e + 2] * Z < edge[e + 3])
          continue next;
      best = t;
      hit = i;
    }
    return hit < 0
      ? null
      : { t: best, q: S[hit], v: from.map((f, k) => f + best * way[k]) };
  }
  return {
    poly,
    plane,
    both,
    weigh,
    mesh,
    heal,
    put,
    shot,
    boxes,
    box,
    flip,
    inside: (S, v) => inside(S, boxes(S), v, 1e-6) > 0,
    sub,
    dot,
    cross,
    unit,
  };
})();
if (typeof module !== "undefined") module.exports = Cut;
