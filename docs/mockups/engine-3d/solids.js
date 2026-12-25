/*
 * Solids from outlines: pushed out, turned round, or drawn along a path. Each knows its sharp edges,
 * which are inked. A mesh is { P, N, E }: points and normals of its triangles, and pairs of points.
 */
const Solids = (() => {
  const { PI, sin, cos, hypot, abs, sqrt } = Math,
    make = () => ({ P: [], N: [], E: [] });
  const sub = (a, b) => [a[0] - b[0], a[1] - b[1], a[2] - b[2]],
    cross = (a, b) => [
      a[1] * b[2] - a[2] * b[1],
      a[2] * b[0] - a[0] * b[2],
      a[0] * b[1] - a[1] * b[0],
    ],
    unit = (a) => {
      const l = hypot(...a) || 1;
      return [a[0] / l, a[1] / l, a[2] / l];
    };
  const area = (p) =>
    p.reduce((s, [x, y], i) => {
      const [u, v] = p[(i + 1) % p.length];
      return s + (x * v - u * y) / 2;
    }, 0);
  const wise = (p, up) => (area(p) > 0 === up ? p : [...p].reverse());

  /** triangles of a flat outline with holes: holes are joined on, then ears are cut */
  function fill(outer, holes) {
    let ring = wise(outer, true);
    for (const h of [...holes]
      .map((h) => wise(h, false))
      .sort(
        (a, b) =>
          Math.max(...b.map((p) => p[0])) - Math.max(...a.map((p) => p[0]))
      )) {
      let k = 0;
      h.forEach((p, i) => p[0] > h[k][0] && (k = i));
      const M = h[k];
      // the nearest place of the ring to the right that can be seen from there
      let best = null,
        far = Infinity;
      ring.forEach((a, i) => {
        const b = ring[(i + 1) % ring.length];
        if (a[1] <= M[1] && b[1] > M[1]) {
          const x = a[0] + ((M[1] - a[1]) / (b[1] - a[1])) * (b[0] - a[0]);
          if (x >= M[0] - 1e-9 && x < far) {
            far = x;
            best = [i, x];
          }
        }
      });
      const [i, x] = best,
        J = [x, M[1]];
      ring = [
        ...ring.slice(0, i + 1),
        J,
        ...h.slice(k),
        ...h.slice(0, k + 1),
        J,
        ...ring.slice(i + 1),
      ];
    }
    const T = [],
      V = ring.map((_, i) => i),
      turn = (a, b, c) =>
        (b[0] - a[0]) * (c[1] - a[1]) - (b[1] - a[1]) * (c[0] - a[0]);
    let guard = 0;
    while (V.length > 3 && guard < V.length) {
      let cut = false;
      for (let i = 0; i < V.length; i++) {
        const ia = V[(i + V.length - 1) % V.length],
          ib = V[i],
          ic = V[(i + 1) % V.length],
          [a, b, c] = [ring[ia], ring[ib], ring[ic]],
          t = turn(a, b, c);
        if (t < 0) continue;
        if (t > 1e-9) {
          let inside = false;
          for (const j of V) {
            if (j === ia || j === ib || j === ic) continue;
            const p = ring[j];
            if (
              (p[0] === a[0] && p[1] === a[1]) ||
              (p[0] === b[0] && p[1] === b[1]) ||
              (p[0] === c[0] && p[1] === c[1])
            )
              continue;
            if (
              turn(a, b, p) >= 0 &&
              turn(b, c, p) >= 0 &&
              turn(c, a, p) >= 0
            ) {
              inside = true;
              break;
            }
          }
          if (inside) continue;
          T.push([a, b, c]);
        }
        V.splice(i, 1);
        cut = true;
        break;
      }
      if (!cut) guard = V.length;
    }
    if (V.length === 3) T.push(V.map((i) => ring[i]));
    return T;
  }

  /** an outline in (u, v) pushed along w from w0 to w1; `small` shrinks the far end towards w = 0 */
  function push(outer, w0, w1, holes = [], small = 1) {
    const m = make(),
      at = (p, top) =>
        top ? [p[0] * small, p[1] * small, w1] : [p[0], p[1], w0],
      flip = w1 < w0;
    for (const [a, b, c] of fill(outer, holes))
      for (const top of [true, false]) {
        const t = [a, b, c].map((p) => at(p, top));
        if (top === flip) t.reverse();
        m.P.push(...t);
        const n = [0, 0, top === flip ? -1 : 1];
        m.N.push(n, n, n);
      }
    for (const [ring, out] of [
      [outer, true],
      ...holes.map((h) => [h, false]),
    ]) {
      const p = wise(ring, out),
        k = p.length,
        dir = p.map((a, i) => {
          const b = p[(i + 1) % k],
            l = hypot(b[0] - a[0], b[1] - a[1]) || 1;
          return [(b[1] - a[1]) / l, (a[0] - b[0]) / l];
        });
      for (let i = 0; i < k; i++) {
        const j = (i + 1) % k,
          n = dir[i],
          before = dir[(i + k - 1) % k],
          after = dir[j],
          // round where the outline bends a little, sharp where it bends much
          soft = (a, b) =>
            a[0] * b[0] + a[1] * b[1] > 0.86
              ? unit([a[0] + b[0], a[1] + b[1], 0])
              : null,
          na = soft(before, n) ?? [...n, 0],
          nb = soft(n, after) ?? [...n, 0],
          q = [
            at(p[i], false),
            at(p[j], false),
            at(p[j], true),
            at(p[i], true),
          ],
          t = [q[0], q[1], q[2], q[0], q[2], q[3]],
          N = [na, nb, nb, na, nb, na];
        if (flip) {
          t.reverse();
          N.reverse();
        }
        m.P.push(...t);
        m.N.push(...N);
        m.E.push(q[0], q[1], q[2], q[3]);
        if (!soft(before, n)) m.E.push(q[0], q[3]);
      }
    }
    return m;
  }

  /** an outline of [radius, height] turned round the w axis; a closed one is a ring */
  function turned(line, { closed = false, n = 48 } = {}) {
    const m = make(),
      p = closed ? [...line, line[0]] : line,
      // which way is out: a closed outline says so itself
      way = closed && area(line) < 0 ? -1 : 1,
      seg = [];
    for (let i = 0; i + 1 < p.length; i++) {
      const dr = p[i + 1][0] - p[i][0],
        dw = p[i + 1][1] - p[i][1],
        l = hypot(dr, dw) || 1;
      seg.push([(dw / l) * way, (-dr / l) * way]);
    }
    const ringAt = (r, w) => {
      for (let k = 0; k < n; k++)
        for (const j of [k, k + 1]) {
          const a = (2 * PI * j) / n;
          m.E.push([r * cos(a), r * sin(a), w]);
        }
    };
    seg.forEach((s, i) => {
      const near = (o) => o && o[0] * s[0] + o[1] * s[1] > 0.8,
        last = closed ? seg[(i + seg.length - 1) % seg.length] : seg[i - 1],
        next = closed ? seg[(i + 1) % seg.length] : seg[i + 1],
        mix = (o) => {
          if (!near(o)) return s;
          const l = hypot(o[0] + s[0], o[1] + s[1]);
          return [(o[0] + s[0]) / l, (o[1] + s[1]) / l];
        },
        [na, nb] = [mix(last), mix(next)],
        [a, b] = [p[i], p[i + 1]];
      if (!near(last) && a[0] > 0) ringAt(...a);
      if (!closed && i === seg.length - 1 && b[0] > 0) ringAt(...b);
      for (let k = 0; k < n; k++) {
        const [u, v] = [k, k + 1].map((j) => (2 * PI * j) / n),
          pt = (q, t) => [q[0] * cos(t), q[0] * sin(t), q[1]],
          nn = (q, t) => [q[0] * cos(t), q[0] * sin(t), q[1]],
          P = [pt(a, u), pt(a, v), pt(b, v), pt(a, u), pt(b, v), pt(b, u)],
          N = [
            nn(na, u),
            nn(na, v),
            nn(nb, v),
            nn(na, u),
            nn(nb, v),
            nn(nb, u),
          ];
        if (way < 0) {
          P.reverse();
          N.reverse();
        }
        m.P.push(...P);
        m.N.push(...N);
      }
    });
    return m;
  }

  /** a round bar along a path */
  function tube(path, R, { n = 14, loop = false, cap = true } = {}) {
    const m = make(),
      K = path.length,
      rings = [];
    let side = null;
    for (let i = 0; i < K; i++) {
      const a = path[loop ? (i + K - 1) % K : Math.max(0, i - 1)],
        b = path[loop ? (i + 1) % K : Math.min(K - 1, i + 1)],
        t = unit(sub(b, a));
      side ??= abs(t[2]) < 0.9 ? [0, 0, 1] : [1, 0, 0];
      const v = unit(cross(t, side)),
        u = cross(v, t);
      side = u;
      rings.push(
        Array.from({ length: n + 1 }, (_, k) => {
          const c = cos((2 * PI * k) / n),
            s = sin((2 * PI * k) / n),
            d = [0, 1, 2].map((j) => u[j] * c + v[j] * s),
            r = typeof R === "function" ? R(i / (K - 1)) : R;
          return [d.map((x, j) => path[i][j] + r * x), d, t];
        })
      );
    }
    for (let i = 0; i < (loop ? K : K - 1); i++)
      for (let k = 0; k < n; k++) {
        const A = rings[i],
          B = rings[(i + 1) % K],
          q = [A[k], B[k + 1], B[k], A[k], A[k + 1], B[k + 1]];
        m.P.push(...q.map((x) => x[0]));
        m.N.push(...q.map((x) => x[1]));
      }
    if (!loop && cap)
      for (const [i, s] of [
        [0, -1],
        [K - 1, 1],
      ])
        for (let k = 0; k < n; k++) {
          const nn = rings[i][0][2].map((x) => x * s),
            t = [path[i], rings[i][k][0], rings[i][k + 1][0]];
          if (s < 0) t.reverse();
          m.P.push(...t);
          m.N.push(nn, nn, nn);
          m.E.push(rings[i][k][0], rings[i][k + 1][0]);
        }
    return m;
  }

  /** a sheet over rows of points; smooth, with its rim and the chosen rows inked */
  function sheet(rows, ink = []) {
    const m = make(),
      I = rows.length,
      J = rows[0].length,
      nor = rows.map((r, i) =>
        r.map((_, j) =>
          unit(
            cross(
              sub(rows[Math.min(I - 1, i + 1)][j], rows[Math.max(0, i - 1)][j]),
              sub(r[Math.min(J - 1, j + 1)], r[Math.max(0, j - 1)])
            )
          )
        )
      );
    for (let i = 0; i + 1 < I; i++)
      for (let j = 0; j + 1 < J; j++)
        for (const [a, b] of [
          [i, j],
          [i + 1, j],
          [i + 1, j + 1],
          [i, j],
          [i + 1, j + 1],
          [i, j + 1],
        ]) {
          m.P.push(rows[a][b]);
          m.N.push(nor[a][b]);
        }
    for (const i of [0, I - 1, ...ink])
      for (let j = 0; j + 1 < J; j++) m.E.push(rows[i][j], rows[i][j + 1]);
    for (const j of [0, J - 1])
      for (let i = 0; i + 1 < I; i++) m.E.push(rows[i][j], rows[i + 1][j]);
    return m;
  }

  // ---------------------------------------------------------------- outlines
  const arc = (R, a, b, n, x = 0, y = 0) =>
      Array.from({ length: n + 1 }, (_, i) => {
        const t = a + ((b - a) * i) / n;
        return [x + R * cos(t), y + R * sin(t)];
      }),
    circle = (R, x = 0, y = 0, n = 40) =>
      arc(R, 0, 2 * PI, n, x, y).slice(0, n),
    rect = (x0, y0, x1, y1, r = 0) =>
      r
        ? [
            ...arc(r, PI, 1.5 * PI, 6, x0 + r, y0 + r),
            ...arc(r, 1.5 * PI, 2 * PI, 6, x1 - r, y0 + r),
            ...arc(r, 0, 0.5 * PI, 6, x1 - r, y1 - r),
            ...arc(r, 0.5 * PI, PI, 6, x0 + r, y1 - r),
          ]
        : [
            [x0, y0],
            [x1, y0],
            [x1, y1],
            [x0, y1],
          ];
  /** a gear's outline: true involutes, z teeth of module m, a gap's middle at angle 0 */
  function gear(z, m, { play = 0.04, press = 20, tip = 1 } = {}) {
    const r = (m * z) / 2,
      al = (press * PI) / 180,
      rb = r * cos(al),
      ra = r + tip * m,
      rf = r - 1.2 * m,
      inv = (a) => Math.tan(a) - a,
      half = PI / (2 * z) - (play * m) / (2 * r) + inv(al), // half a tooth's angle at the base
      out = [];
    for (let k = 0; k < z; k++) {
      const mid = (2 * PI * (k + 0.5)) / z,
        side = [];
      for (let i = 0; i <= 5; i++) {
        const R = Math.max(rb, rf) + ((ra - Math.max(rb, rf)) * i) / 5,
          a = Math.acos(Math.min(1, rb / R));
        side.push([R, Math.max(half - inv(a), 0.004)]);
      }
      if (rf < rb) side.unshift([rf, half]);
      for (const [R, a] of side) out.push([R * cos(mid - a), R * sin(mid - a)]);
      for (const [R, a] of side.reverse())
        out.push([R * cos(mid + a), R * sin(mid + a)]);
    }
    return out;
  }
  /** a chain wheel's outline: round seats for the rollers, a seat at angle 0 */
  function sprocket(z, p, roll) {
    const R = p / (2 * sin(PI / z)),
      out = [];
    for (let k = 0; k < z; k++) {
      const t = (2 * PI * k) / z,
        next = t + PI / z;
      for (let i = 0; i <= 6; i++) {
        const a = PI + 1.15 - (2.3 * i) / 6;
        out.push([
          R * cos(t) + roll * cos(t + a),
          R * sin(t) + roll * sin(t + a),
        ]);
      }
      for (const s of [-0.12, 0.12]) {
        const a = next + (s * p) / R;
        out.push([(R + 0.36 * p) * cos(a), (R + 0.36 * p) * sin(a)]);
      }
    }
    return out;
  }
  /** a band laid round circles [x, y, R]: its path, as points at equal steps, and its length */
  function round(circles, extra = 0, n = 360) {
    const pts = [];
    // the outside of the circles, felt for from every side
    for (let k = 0; k < n; k++) {
      const a = (2 * PI * k) / n,
        c = [cos(a), sin(a)];
      let best = -Infinity,
        at;
      for (const [x, y, R] of circles) {
        const h = x * c[0] + y * c[1] + R;
        if (h > best) {
          best = h;
          at = [x + (R + extra) * c[0], y + (R + extra) * c[1]];
        }
      }
      pts.push(at);
    }
    return pts;
  }
  /** the point s along a closed path, and its direction */
  function along(pts) {
    const L = [0];
    pts.forEach((p, i) => {
      const q = pts[(i + 1) % pts.length];
      L.push(L[i] + hypot(q[0] - p[0], q[1] - p[1]));
    });
    const all = L[pts.length];
    return {
      all,
      at(s) {
        s = ((s % all) + all) % all;
        let a = 0,
          b = pts.length;
        while (b - a > 1) {
          const m = (a + b) >> 1;
          if (L[m] <= s) a = m;
          else b = m;
        }
        const p = pts[a],
          q = pts[(a + 1) % pts.length],
          l = L[a + 1] - L[a] || 1,
          u = (s - L[a]) / l;
        return [
          p[0] + u * (q[0] - p[0]),
          p[1] + u * (q[1] - p[1]),
          Math.atan2(q[1] - p[1], q[0] - p[0]),
        ];
      },
    };
  }

  // ---------------------------------------------------------------- moving and joining
  const map = (m, f, g = f) => ({
      P: m.P.map(f),
      N: m.N.map(g),
      E: m.E.map(f),
    }),
    shift = (m, x, y, z) =>
      map(
        m,
        (p) => [p[0] + x, p[1] + y, p[2] + z],
        (n) => n
      ),
    /** the outline's (u, v) become (y, z) and it was pushed along x */
    alongX = (m) => map(m, (p) => [p[2], p[0], p[1]]),
    /** (u, v) become (z, x) and it was pushed along y */
    alongY = (m) => map(m, (p) => [p[1], p[2], p[0]]),
    lean = (m, a, axis = 0) => {
      const [i, j] = [
          [1, 2],
          [2, 0],
          [0, 1],
        ][axis],
        c = cos(a),
        s = sin(a);
      return map(m, (p) => {
        const q = [...p];
        q[i] = c * p[i] - s * p[j];
        q[j] = s * p[i] + c * p[j];
        return q;
      });
    },
    join = (...ms) => ({
      P: ms.flatMap((m) => m.P),
      N: ms.flatMap((m) => m.N),
      E: ms.flatMap((m) => m.E),
    }),
    box = (x0, y0, z0, x1, y1, z1, r = 0) =>
      push(rect(x0, y0, x1, y1, r), z0, z1),
    rod = (R, w0, w1, n = 32) =>
      turned(
        [
          [0, w0],
          [R, w0],
          [R, w1],
          [0, w1],
        ],
        { n }
      ),
    ring = (r, R, w0, w1, n = 48) =>
      turned(
        [
          [r, w0],
          [R, w0],
          [R, w1],
          [r, w1],
        ],
        { closed: true, n }
      ),
    ball = (R, n = 20) =>
      turned(
        arc(R, -PI / 2, PI / 2, n).map(([a, b]) => [Math.max(0, a), b]),
        { n: 28 }
      ),
    /** a smooth path through points */
    bend = (pts, each = 8) => {
      const out = [],
        g = (i) => pts[Math.max(0, Math.min(pts.length - 1, i))];
      for (let i = 0; i + 1 < pts.length; i++)
        for (let k = 0; k < each; k++) {
          const t = k / each,
            [a, b, c, d] = [g(i - 1), g(i), g(i + 1), g(i + 2)];
          out.push(
            [0, 1, 2].map(
              (j) =>
                0.5 *
                (2 * b[j] +
                  (c[j] - a[j]) * t +
                  (2 * a[j] - 5 * b[j] + 4 * c[j] - d[j]) * t * t +
                  (3 * b[j] - a[j] - 3 * c[j] + d[j]) * t ** 3)
            )
          );
        }
      out.push(pts.at(-1));
      return out;
    },
    coil = (R, wire, h0, h1, turns) =>
      tube(
        Array.from({ length: turns * 18 + 1 }, (_, i) => {
          const a = (2 * PI * i) / 18;
          return [R * cos(a), R * sin(a), h0 + ((h1 - h0) * i) / (turns * 18)];
        }),
        wire,
        { n: 8 }
      );
  return {
    fill,
    push,
    turned,
    tube,
    sheet,
    arc,
    circle,
    rect,
    gear,
    sprocket,
    round,
    along,
    map,
    shift,
    alongX,
    alongY,
    lean,
    join,
    box,
    rod,
    ring,
    ball,
    bend,
    coil,
    area,
  };
})();
if (typeof module !== "undefined") module.exports = Solids;
