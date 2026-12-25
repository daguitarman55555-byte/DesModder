/*
 * A part is a short list of steps, read from the top: draw an outline and push it out, turn it round, run
 * it along a path, stretch a skin over ribs; add it, cut it away or keep what both have; repeat it.
 * Change a number in any step and the part is made again.
 *
 * Every piece of skin remembers which face it is of. A face is flat, round, conical or a gear's teeth, with
 * its true measures, so that pins find holes, gears find gears, and a later step can stand on an earlier
 * face by its name ("s1/end") even after its size has changed. Lengths are millimetres.
 */
const Shape = (() => {
  const { PI, sin, cos, hypot, sqrt, abs, tan, atan2, max, min } = Math,
    { cross, dot, unit, sub, poly, both, put } = Cut;

  // ---------------------------------------------------------------- sizes by name: "R/2 + t"
  const KNOWN = {
    pi: PI,
    sqrt,
    sin: (d) => sin((d * PI) / 180),
    cos: (d) => cos((d * PI) / 180),
    tan: (d) => tan((d * PI) / 180),
    abs,
    min,
    max,
    round: Math.round,
  };
  function value(x, names = {}, deep = 0) {
    if (typeof x === "number") return x;
    if (x == null || x === "") return 0;
    if (deep > 20) throw new Error("these sizes are defined by each other");
    const T = String(x).match(/\d*\.?\d+(?:e[+-]?\d+)?|[a-z_]\w*|\S/gi) ?? [];
    let i = 0;
    const need = (c) => {
      if (T[i++] !== c)
        throw new Error(`"${x}" cannot be read: ${c} is missing`);
    };
    const sum = () => {
        let v = product();
        while (T[i] === "+" || T[i] === "-")
          v = T[i++] === "+" ? v + product() : v - product();
        return v;
      },
      product = () => {
        let v = power();
        while (T[i] === "*" || T[i] === "/")
          v = T[i++] === "*" ? v * power() : v / power();
        return v;
      },
      power = () => {
        const v = one();
        return T[i] === "^" ? (i++, v ** power()) : v;
      },
      one = () => {
        const t = T[i++];
        if (t === "-") return -power();
        if (t === "+") return power();
        if (t === "(") {
          const v = sum();
          need(")");
          return v;
        }
        if (/^[\d.]/.test(t ?? "")) return +t;
        if (Object.hasOwn(names, t)) return value(names[t], names, deep + 1);
        if (Object.hasOwn(KNOWN, t)) {
          if (typeof KNOWN[t] === "number") return KNOWN[t];
          need("(");
          const a = [sum()];
          while (T[i] === ",") i++, a.push(sum());
          need(")");
          return KNOWN[t](...a);
        }
        throw new Error(
          t ? `"${t}" is not a size that is known` : `"${x}" stops too early`
        );
      };
    const v = sum();
    if (i < T.length) throw new Error(`"${x}" cannot be read at "${T[i]}"`);
    if (!Number.isFinite(v)) throw new Error(`"${x}" is not a number`);
    return v;
  }
  /** every formula in a step replaced by its number */
  const PLAIN = new Set([
    "id",
    "do",
    "how",
    "face",
    "name",
    "of",
    "open",
    "says",
  ]);
  function numbers(o, names, key = "") {
    if (typeof o === "string")
      return PLAIN.has(key) || key === "at" ? o : value(o, names);
    if (Array.isArray(o))
      return PLAIN.has(key) ? o : o.map((x) => numbers(x, names, key));
    if (o && typeof o === "object" && !o.solid)
      return Object.fromEntries(
        Object.entries(o).map(([k, v]) => [k, numbers(v, names, k)])
      );
    return o;
  }

  // ---------------------------------------------------------------- planes to draw on
  const PLANES = {
    top: { o: [0, 0, 0], x: [1, 0, 0], z: [0, 0, 1] },
    front: { o: [0, 0, 0], x: [1, 0, 0], z: [0, -1, 0] },
    side: { o: [0, 0, 0], x: [0, 1, 0], z: [1, 0, 0] },
  };
  const full = ({ o, x, z }) => ({ o, x, y: cross(z, x), z });
  const matrix = ({ o, x, y, z }) => [...x, 0, ...y, 0, ...z, 0, ...o, 1];
  const across = (n) =>
    abs(n[2]) > 0.9
      ? unit(
          sub(
            [1, 0, 0],
            n.map((v) => v * n[0])
          )
        )
      : unit(cross([0, 0, 1], n));
  /** where a step stands: a named plane, a face made earlier, or a plane given by its numbers */
  function frame(at, faces) {
    if (!at) return full(PLANES.top);
    let f;
    if (typeof at === "string") f = PLANES[at];
    else if (at.face) {
      const F = PLANES[at.face] ?? faces.find((g) => g.name === at.face);
      if (!F) throw new Error(`the face it stood on is gone (${at.face})`);
      f = PLANES[at.face]
        ? F
        : F.kind === "flat"
          ? { o: F.o, x: F.x ?? across(F.n), z: F.n }
          : { o: F.o, x: across(F.n), z: F.n };
    } else f = { o: at.o ?? [0, 0, 0], x: at.x ?? across(at.z), z: at.z };
    f = full({ o: f.o, x: unit(f.x), z: unit(f.z) });
    const [a = 0, b = 0, c = 0] = at.by ?? [];
    let { o, x, y, z } = f;
    o = o.map((v, k) => v + a * x[k] + b * y[k] + c * z[k]);
    if (at.turn) {
      const t = (at.turn * PI) / 180;
      [x, y] = [
        x.map((v, k) => cos(t) * v + sin(t) * y[k]),
        y.map((v, k) => cos(t) * v - sin(t) * x[k]),
      ];
    }
    return { o, x, y, z };
  }

  // ---------------------------------------------------------------- outlines
  const sides = (r) => 4 * Math.round(max(6, min(24, 2 + 1.9 * sqrt(abs(r)))));
  /** a many-sided ring with the area of the true circle, so that weights come out right */
  const fair = (x) => sqrt(x / sin(x));
  const area = (p) =>
    p.reduce((s, a, i) => {
      const b = p[(i + 1) % p.length];
      return s + (a[0] * b[1] - b[0] * a[1]) / 2;
    }, 0);
  /**
   * an outline as corners V and, for the side from each corner to the next, the directions out at both
   * its ends and the face it belongs to: { kind: "flat" | "round" | "gear" | "free", ... }
   */
  function outline(l) {
    const V = [],
      S = [],
      side = (v, n0, n1, f) => (V.push(v), S.push({ n0, n1, f }));
    if (l.circle) {
      const [x, y, r] = l.circle;
      if (!(r > 0)) throw new Error("a circle needs a radius above 0");
      const n = l.n ?? sides(r),
        R = l.n ? r : r * fair((2 * PI) / n),
        f = { kind: "round", at: [x, y], r };
      for (let i = 0; i < n; i++) {
        const [a, b] = [i, i + 1].map((k) => (2 * PI * k) / n);
        if (l.n) {
          const m = (a + b) / 2;
          side(
            [x + R * cos(a), y + R * sin(a)],
            [cos(m), sin(m)],
            [cos(m), sin(m)],
            {
              kind: "flat",
            }
          );
        } else
          side(
            [x + R * cos(a), y + R * sin(a)],
            [cos(a), sin(a)],
            [cos(b), sin(b)],
            f
          );
      }
    } else if (l.gear) {
      const g = l.gear,
        z = Math.round(g.z),
        t = ((g.turn ?? 0) * PI) / 180,
        [x, y] = g.at ?? [0, 0],
        p = Solids.gear(z, g.m, {
          play: g.play ?? 0.04,
          tip: g.tip ?? 0.95,
        }).map(([u, v]) => [
          x + u * cos(t) - v * sin(t),
          y + u * sin(t) + v * cos(t),
        ]),
        f = { kind: "gear", at: [x, y], z, m: g.m, r: (z * g.m) / 2, turn: t };
      soft(p, side, f);
    } else if (l.curve) soft(l.curve, side, { kind: "free" });
    else {
      let p = l.box
        ? [
            [l.box[0], l.box[1]],
            [l.box[2], l.box[1]],
            [l.box[2], l.box[3]],
            [l.box[0], l.box[3]],
          ]
        : l.slot
          ? null
          : l.pts;
      if (l.slot) {
        // a long hole from one point to another
        const [x0, y0, x1, y1, r] = l.slot,
          d = hypot(x1 - x0, y1 - y0) || 1,
          u = [(x1 - x0) / d, (y1 - y0) / d],
          v = [-u[1] * r, u[0] * r];
        const n = sides(r) / 2,
          half = (x, y, a0) => {
            const f = { kind: "round", at: [x, y], r };
            for (let i = 0; i < n; i++) {
              const [a, b] = [i, i + 1].map((k) => a0 + (PI * k) / n);
              side(
                [x + r * cos(a), y + r * sin(a)],
                [cos(a), sin(a)],
                [cos(b), sin(b)],
                f
              );
            }
          };
        const a = atan2(-v[1], -v[0]);
        half(x1, y1, a);
        side([x1 + v[0], y1 + v[1]], unit2(v), unit2(v), { kind: "flat" });
        half(x0, y0, a + PI);
        side(
          [x0 - v[0], y0 - v[1]],
          unit2([-v[0], -v[1]]),
          unit2([-v[0], -v[1]]),
          {
            kind: "flat",
          }
        );
        return { V, S };
      }
      p = p.filter(
        (a, i) => hypot(a[0] - p.at(i - 1)[0], a[1] - p.at(i - 1)[1]) > 1e-9
      );
      if (p.length < 3) throw new Error("an outline needs three corners");
      if (area(p) < 0) p = [...p].reverse();
      const K = p.length;
      p.forEach((c, i) => {
        const a = p[(i + K - 1) % K],
          b = p[(i + 1) % K],
          r = c[2] ?? l.r ?? 0,
          u = unit2([c[0] - a[0], c[1] - a[1]]),
          w = unit2([b[0] - c[0], b[1] - c[1]]),
          out = [w[1], -w[0]],
          bend = atan2(u[0] * w[1] - u[1] * w[0], u[0] * w[0] + u[1] * w[1]);
        if (r > 0 && abs(bend) > 1e-3) {
          const room =
              0.4999 *
              min(
                hypot(c[0] - a[0], c[1] - a[1]),
                hypot(b[0] - c[0], b[1] - c[1])
              ),
            t = min(room, r * tan(abs(bend) / 2)),
            R = t / tan(abs(bend) / 2),
            s = Math.sign(bend),
            n0 = [u[1] * s, -u[0] * s],
            m = [c[0] - u[0] * t - n0[0] * R, c[1] - u[1] * t - n0[1] * R],
            k = max(2, Math.ceil((sides(R) * abs(bend)) / (2 * PI))),
            a0 = atan2(n0[1], n0[0]),
            f = { kind: "round", at: m, r: R };
          for (let j = 0; j < k; j++) {
            const [x, y] = [j, j + 1].map((h) => a0 + (bend * h) / k);
            side(
              [m[0] + R * cos(x), m[1] + R * sin(x)],
              [s * cos(x), s * sin(x)],
              [s * cos(y), s * sin(y)],
              f
            );
          }
          side([c[0] + w[0] * t, c[1] + w[1] * t], out, out, { kind: "flat" });
        } else side([c[0], c[1]], out, out, { kind: "flat" });
      });
    }
    return { V, S };
  }
  const unit2 = (a) => {
    const l = hypot(a[0], a[1]) || 1;
    return [a[0] / l, a[1] / l];
  };
  /** an outline by many points: round where it bends a little, sharp where it bends much */
  function soft(p, side, f) {
    if (area(p) < 0) p = [...p].reverse();
    const K = p.length,
      d = p.map((a, i) => {
        const b = p[(i + 1) % K];
        return unit2([b[1] - a[1], a[0] - b[0]]);
      }),
      mix = (a, b) =>
        a[0] * b[0] + a[1] * b[1] > 0.86
          ? unit2([a[0] + b[0], a[1] + b[1]])
          : null;
    p.forEach((v, i) =>
      side(
        v,
        mix(d[(i + K - 1) % K], d[i]) ?? d[i],
        mix(d[i], d[(i + 1) % K]) ?? d[i],
        f
      )
    );
  }
  const turned = ({ V, S }) => {
    // the same outline run the other way: a hole
    const K = V.length;
    return {
      V: V.map((_, i) => V[K - 1 - i]),
      S: S.map((_, i) => {
        const s = S[(2 * K - 2 - i) % K];
        const back = (n) => [-n[0], -n[1]];
        return { n0: back(s.n1), n1: back(s.n0), f: s.f, hole: true };
      }),
    };
  };
  /** the outline moved inwards by d (a hole's grows), corner by corner */
  function inset({ V }, d) {
    if (!d) return V;
    const K = V.length;
    return V.map((v, i) => {
      const a = V[(i + K - 1) % K],
        b = V[(i + 1) % K],
        u = unit2([v[0] - a[0], v[1] - a[1]]),
        w = unit2([b[0] - v[0], b[1] - v[1]]),
        n = [-(u[1] + w[1]), u[0] + w[0]],
        s = 1 + u[0] * w[0] + u[1] * w[1];
      return s < 0.05
        ? [v[0] - u[1] * d, v[1] + u[0] * d]
        : [v[0] + (n[0] * d) / s, v[1] + (n[1] * d) / s];
    });
  }
  const holds = (p, [x, y]) => {
    let c = false;
    for (let i = 0, j = p.length - 1; i < p.length; j = i++)
      if (
        p[i][1] > y !== p[j][1] > y &&
        x <
          ((p[j][0] - p[i][0]) * (y - p[i][1])) / (p[j][1] - p[i][1]) + p[i][0]
      )
        c = !c;
    return c;
  };
  /** outlines sorted into solids: one within another is a hole, one within a hole stands again */
  function sheets(draw) {
    const L = draw.map(outline),
      deep = L.map(
        (a, i) => L.filter((b, j) => j !== i && holds(b.V, a.V[0])).length
      );
    if (!L.length) throw new Error("nothing is drawn yet");
    return L.flatMap((a, i) =>
      deep[i] % 2
        ? []
        : [
            {
              outer: a,
              holes: L.filter(
                (b, j) => deep[j] === deep[i] + 1 && holds(a.V, b.V[0])
              ).map(turned),
            },
          ]
    );
  }

  // ---------------------------------------------------------------- solids in the plane's own axes
  function maker(id) {
    const faces = [],
      known = new Map(),
      face = (name, f) => {
        if (!known.has(name)) {
          known.set(name, faces.length);
          faces.push({ name: `${id}/${name}`, ...f });
        }
        return known.get(name);
      };
    return { faces, face, skin: [] };
  }
  /** pushed from z0 to z1; `rim` softens the edges of both ends: { r, round } */
  function push(M, draw, z0, z1, rim = 0, flat = false, tag = "") {
    const lo = min(z0, z1),
      hi = max(z0, z1),
      b = min(abs(rim), (hi - lo) / 2.0001),
      k = flat ? 1 : 4,
      layers = b
        ? [
            ...Array.from({ length: k + 1 }, (_, i) => {
              const t = ((i / k) * PI) / 2;
              return flat
                ? [lo + b * i, b * (1 - i)]
                : [lo + b * (1 - cos(t)), b * (1 - sin(t))];
            }),
            ...Array.from({ length: k + 1 }, (_, i) => {
              const t = ((i / k) * PI) / 2;
              return flat
                ? [hi - b * (1 - i), b * i]
                : [hi - b * (1 - sin(t)), b * (1 - cos(t))];
            }),
          ]
        : [
            [lo, 0],
            [hi, 0],
          ],
      endName = z1 >= z0 ? ["start", "end"] : ["end", "start"];
    const low = M.face(tag + endName[0], {
        kind: "flat",
        o: [0, 0, lo],
        n: [0, 0, -1],
        x: [1, 0, 0],
      }),
      top = M.face(tag + endName[1], {
        kind: "flat",
        o: [0, 0, hi],
        n: [0, 0, 1],
        x: [1, 0, 0],
      });
    let count = 0;
    for (const { outer, holes } of sheets(draw)) {
      const rings = [outer, ...holes],
        cap = rings.map((r) => inset(r, layers[0][1]));
      for (const t of Solids.fill(cap[0], cap.slice(1))) {
        const up = t.map((p) => [p[0], p[1], hi]);
        M.skin.push(
          poly(up, top),
          poly(t.map((p) => [p[0], p[1], lo]).reverse(), low)
        );
      }
      for (const R of rings) {
        const K = R.V.length,
          at = layers.map(([, d]) => inset(R, d)),
          loop = count++,
          of = new Map();
        for (let i = 0; i < K; i++) {
          const s = R.S[i],
            j = (i + 1) % K;
          // one face for a flat side, and one for all of a round one
          let name = of.get(s.f);
          if (name === undefined) {
            name = `${tag}side${loop ? `${loop}.` : ""}${of.size || ""}`;
            of.set(s.f, name);
          }
          const f = s.f,
            who = M.face(
              name,
              f.kind === "flat"
                ? {
                    kind: "flat",
                    o: [
                      (R.V[i][0] + R.V[j][0]) / 2,
                      (R.V[i][1] + R.V[j][1]) / 2,
                      (lo + hi) / 2,
                    ],
                    n: [...s.n0, 0],
                    x: unit([R.V[j][0] - R.V[i][0], R.V[j][1] - R.V[i][1], 0]),
                  }
                : f.kind === "free"
                  ? { kind: "free" }
                  : {
                      kind: f.kind,
                      o: [...f.at, lo],
                      n: [0, 0, 1],
                      r: f.r,
                      h: hi - lo,
                      out:
                        // a gear's first side may be the flank of a tooth
                        f.kind === "gear"
                          ? !s.hole
                          : dot(
                              [...s.n0, 0],
                              sub([...R.V[i], 0], [...f.at, 0])
                            ) > 0,
                      ...(f.kind === "gear" && {
                        x: [1, 0, 0],
                        z: f.z,
                        m: f.m,
                        turn: f.turn,
                      }),
                    }
            );
          for (let l = 0; l + 1 < layers.length; l++) {
            const [za, da] = layers[l],
              [zb, db] = layers[l + 1],
              p = [
                [...at[l][i], za],
                [...at[l][j], za],
                [...at[l + 1][j], zb],
                [...at[l + 1][i], zb],
              ];
            if (zb - za < 1e-9 && abs(db - da) < 1e-9) continue;
            const lean = (n, d, dz) => unit([n[0] * dz, n[1] * dz, d]);
            const ends =
              l < k && b
                ? [l, l + 1]
                    .map((h) => (flat ? 0.5 : h / k))
                    .map((h) => [-cos((h * PI) / 2), sin((h * PI) / 2)])
                : b && l > k
                  ? [l - k - 1, l - k]
                      .map((h) => (flat ? 0.5 : h / k))
                      .map((h) => [sin((h * PI) / 2), cos((h * PI) / 2)])
                  : [
                      [0, 1],
                      [0, 1],
                    ];
            const n = [
              lean(s.n0, ends[0][0], ends[0][1]),
              lean(s.n1, ends[0][0], ends[0][1]),
              lean(s.n1, ends[1][0], ends[1][1]),
              lean(s.n0, ends[1][0], ends[1][1]),
            ];
            M.skin.push(poly(p, who, n));
          }
        }
      }
    }
  }
  /** turned round the plane's y axis: x is the way out from it */
  function turn(M, draw, deg = 360) {
    const whole = abs(deg) >= 360 - 1e-9,
      th = (whole ? 360 : deg) * (PI / 180);
    let loop = 0;
    for (const { outer, holes } of sheets(draw)) {
      const rings = [outer, ...holes],
        big = max(...outer.V.map((p) => p[0]));
      if (min(...outer.V.map((p) => p[0])) < -1e-6)
        throw new Error("what is turned must stay on one side of the axis");
      const n = max(3, Math.ceil((sides(big) * abs(th)) / (2 * PI))),
        k = fair(abs(th) / n),
        at = (p, t) => [p[0] * k * cos(t), p[1], -p[0] * k * sin(t)],
        away = (v, t) => [v[0] * cos(t), v[1], -v[0] * sin(t)];
      for (const R of rings) {
        const K = R.V.length,
          of = new Map();
        for (let i = 0; i < K; i++) {
          const a = R.V[i],
            b = R.V[(i + 1) % K],
            s = R.S[i];
          if (abs(a[0]) < 1e-9 && abs(b[0]) < 1e-9) continue;
          let name = of.get(s.f);
          if (name === undefined) {
            name = `side${loop ? `${loop}.` : ""}${of.size || ""}`;
            of.set(s.f, name);
          }
          const flat = s.f.kind === "flat",
            who = M.face(
              name,
              flat && abs(a[1] - b[1]) < 1e-9
                ? {
                    kind: "flat",
                    o: [0, a[1], 0],
                    n: [0, Math.sign(s.n0[1]), 0],
                    x: [1, 0, 0],
                    round: true,
                  }
                : flat && abs(a[0] - b[0]) < 1e-9
                  ? {
                      kind: "round",
                      o: [0, min(a[1], b[1]), 0],
                      n: [0, 1, 0],
                      r: a[0],
                      h: abs(a[1] - b[1]),
                      out: s.n0[0] > 0,
                    }
                  : {
                      kind: "cone",
                      o: [0, min(a[1], b[1]), 0],
                      n: [0, 1, 0],
                      out: s.n0[0] > 0,
                    }
            );
          for (let j = 0; j < n; j++) {
            const [t0, t1] = [j, j + 1].map((h) => (th * h) / n);
            let p = [at(a, t1), at(b, t1), at(b, t0), at(a, t0)],
              m = [
                away(s.n0, t1),
                away(s.n1, t1),
                away(s.n1, t0),
                away(s.n0, t0),
              ];
            if (th < 0) p.reverse(), m.reverse();
            if (abs(a[0]) < 1e-9) (p = p.slice(0, 3)), (m = m.slice(0, 3));
            else if (abs(b[0]) < 1e-9)
              (p = [p[0], p[1], p[3]]), (m = [m[0], m[1], m[3]]);
            M.skin.push(poly(p, who, m));
          }
        }
        loop++;
      }
      if (!whole) {
        const z0 = [0, 0, th > 0 ? 1 : -1],
          e = th > 0 ? [-sin(th), 0, -cos(th)] : [sin(th), 0, cos(th)],
          a = M.face("start", {
            kind: "flat",
            o: [0, 0, 0],
            n: z0,
            x: [1, 0, 0],
          }),
          b = M.face("end", {
            kind: "flat",
            o: [0, 0, 0],
            n: e,
            x: [cos(th), 0, -sin(th)],
          });
        for (const t of Solids.fill(
          outer.V,
          holes.map((h) => h.V)
        )) {
          const p = t.map((v) => at(v, 0)),
            q = t.map((v) => at(v, th));
          M.skin.push(
            poly(th > 0 ? p : p.reverse(), a),
            poly(th > 0 ? q.reverse() : q, b)
          );
        }
      }
    }
  }
  /** a path with its corners rounded: { p: points, straight: which pieces are }  */
  function bent(path, r) {
    const out = [],
      line = [];
    path.forEach((c, i) => {
      if (!i || i === path.length - 1 || !(r > 0)) return void out.push(c);
      const a = path[i - 1],
        b = path[i + 1],
        u = unit(sub(c, a)),
        w = unit(sub(b, c)),
        ang = Math.acos(max(-1, min(1, dot(u, w))));
      if (ang < 0.02) return void out.push(c);
      const t = min(
          r * tan(ang / 2),
          0.499 * hypot(...sub(c, a)),
          0.499 * hypot(...sub(b, c))
        ),
        R = t / tan(ang / 2),
        side = unit(
          sub(
            w,
            u.map((x) => x * dot(u, w))
          )
        ),
        m = c.map((x, k) => x - u[k] * t + side[k] * R),
        n = max(3, Math.ceil(ang / 0.2));
      for (let j = 0; j <= n; j++) {
        const h = (ang * j) / n;
        out.push(m.map((x, k) => x - side[k] * R * cos(h) + u[k] * R * sin(h)));
      }
    });
    for (let i = 0; i + 1 < out.length; i++)
      line.push(hypot(...sub(out[i + 1], out[i])));
    return out;
  }
  function pipe(M, path, r, n = sides(r), tag = "") {
    const m = Solids.tube(path, r * fair((2 * PI) / n), { n }),
      a = M.face(`${tag}start`, {
        kind: "flat",
        o: path[0],
        n: unit(sub(path[0], path[1])),
        round: true,
      }),
      b = M.face(`${tag}end`, {
        kind: "flat",
        o: path.at(-1),
        n: unit(sub(path.at(-1), path.at(-2))),
        round: true,
      }),
      skin = 6 * n * (path.length - 1),
      long = path.map((p, i) => (i ? hypot(...sub(p, path[i - 1])) : 0));
    for (let i = 0; i < m.P.length; i += 3) {
      let f;
      if (i < skin) {
        const k = Math.floor(i / (6 * n));
        f =
          long[k + 1] > 2 * r
            ? M.face(`${tag}side${k || ""}`, {
                kind: "round",
                o: path[k],
                n: unit(sub(path[k + 1], path[k])),
                r,
                h: long[k + 1],
                out: true,
              })
            : M.face(`${tag}bend`, { kind: "free" });
      } else f = i < skin + 3 * n ? a : b;
      // this mesh runs its triangles the other way round in places: the normals say which is out
      const p = m.P.slice(i, i + 3),
        N = m.N.slice(i, i + 3),
        w = poly(p, f, N);
      if (!w) continue;
      if (dot(w.w, N[0]) < 0) M.skin.push(poly(p.reverse(), f, N.reverse()));
      else M.skin.push(w);
    }
  }
  /** a skin over ribs: outlines at heights, each [height, outline] */
  function skin(M, ribs, thin = 0) {
    const lists = ribs.map((r) => outline(r.draw[0])),
      same = lists.every((l) => l.V.length === lists[0].V.length),
      N = 72,
      even = ({ V }) => {
        // the corner that lies furthest to the right begins, then equal steps along the outline
        const L = [0];
        V.forEach((p, i) => {
          const q = V[(i + 1) % V.length];
          L.push(L[i] + hypot(q[0] - p[0], q[1] - p[1]));
        });
        let s0 = 0,
          best = -Infinity;
        const cy = V.reduce((s, p) => s + p[1], 0) / V.length;
        V.forEach((p, i) => {
          const q = V[(i + 1) % V.length];
          if (p[1] <= cy && q[1] > cy) {
            const t = (cy - p[1]) / (q[1] - p[1]),
              x = p[0] + t * (q[0] - p[0]);
            if (x > best) (best = x), (s0 = L[i] + t * (L[i + 1] - L[i]));
          }
        });
        return Array.from({ length: N }, (_, k) => {
          const s = (s0 + (L.at(-1) * k) / N) % L.at(-1);
          let i = 0;
          while (L[i + 1] < s) i++;
          const t = (s - L[i]) / (L[i + 1] - L[i] || 1),
            p = V[i],
            q = V[(i + 1) % V.length];
          return [p[0] + t * (q[0] - p[0]), p[1] + t * (q[1] - p[1])];
        });
      };
    let rows = lists.map((l) => (same ? l.V : even(l)));
    if (thin) rows = rows.map((V) => inset({ V }, thin));
    const K = rows[0].length,
      P = rows.map((r, i) => r.map((p) => [p[0], p[1], ribs[i].h])),
      I = P.length,
      who = M.face("side", { kind: "free" }),
      along = (i, j) => sub(P[min(I - 1, i + 1)][j], P[max(0, i - 1)][j]),
      nor = (i, j, k) => {
        // sharp where the outline bends much
        const a = unit(sub(P[i][j], P[i][(j + K - 1) % K])),
          b = unit(sub(P[i][(j + 1) % K], P[i][j])),
          d = dot(a, b) > 0.8 ? a.map((x, h) => x + b[h]) : k ? a : b;
        return unit(cross(d, along(i, j)));
      };
    for (let i = 0; i + 1 < I; i++)
      for (let j = 0; j < K; j++) {
        const h = (j + 1) % K,
          q = [P[i][j], P[i][h], P[i + 1][h], P[i + 1][j]],
          n = [nor(i, j, 0), nor(i, h, 1), nor(i + 1, h, 1), nor(i + 1, j, 0)];
        for (const t of [
          [0, 1, 2],
          [0, 2, 3],
        ]) {
          const p = poly(
            t.map((x) => q[x]),
            who,
            t.map((x) => n[x])
          );
          if (p) M.skin.push(p);
        }
      }
    const a = M.face("start", {
        kind: "flat",
        o: [0, 0, ribs[0].h],
        n: [0, 0, -1],
        x: [1, 0, 0],
      }),
      b = M.face("end", {
        kind: "flat",
        o: [0, 0, ribs.at(-1).h],
        n: [0, 0, 1],
        x: [1, 0, 0],
      });
    for (const t of Solids.fill(rows[0], []))
      M.skin.push(poly(t.map((p) => [...p, ribs[0].h]).reverse(), a));
    for (const t of Solids.fill(rows.at(-1), []))
      M.skin.push(
        poly(
          t.map((p) => [...p, ribs.at(-1).h]),
          b
        )
      );
  }

  // ---------------------------------------------------------------- faces, moved along with their solid
  const moved = (faces, m, add = "") => {
    const at = (v) =>
        [0, 1, 2].map(
          (k) => m[k] * v[0] + m[4 + k] * v[1] + m[8 + k] * v[2] + m[12 + k]
        ),
      to = (v) =>
        [0, 1, 2].map((k) => m[k] * v[0] + m[4 + k] * v[1] + m[8 + k] * v[2]),
      size = hypot(m[0], m[1], m[2]);
    return faces.map((f) => ({
      ...f,
      name: f.name + add,
      ...(f.o && { o: at(f.o), n: unit(to(f.n)) }),
      ...(f.x && { x: unit(to(f.x)) }),
      ...(f.r && { r: f.r * size, h: f.h * size }),
      ...(f.m && { m: f.m * size }),
    }));
  };
  const about = (f, a) => {
    // turned by a about the z axis of a frame
    const c = cos(a),
      s = sin(a),
      { z, o } = f,
      R = [0, 1, 2].map((i) =>
        [0, 1, 2].map(
          (j) =>
            z[i] * z[j] * (1 - c) +
            (i === j ? c : 0) +
            s *
              [
                [0, -z[2], z[1]],
                [z[2], 0, -z[0]],
                [-z[1], z[0], 0],
              ][i][j]
        )
      ),
      t = o.map((x, i) => x - dot(R[i], o));
    return [
      R[0][0],
      R[1][0],
      R[2][0],
      0,
      R[0][1],
      R[1][1],
      R[2][1],
      0,
      R[0][2],
      R[1][2],
      R[2][2],
      0,
      ...t,
      1,
    ];
  };
  const shift = (v) => [1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1, 0, ...v, 1];
  const mirror = (f) => {
    const n = f.z,
      d = dot(n, f.o),
      c = (j) => [0, 1, 2].map((i) => (i === j ? 1 : 0) - 2 * n[i] * n[j]);
    return [...c(0), 0, ...c(1), 0, ...c(2), 0, ...n.map((x) => 2 * d * x), 1];
  };

  // ---------------------------------------------------------------- the list of steps, carried out
  const HOW = { add: "add", cut: "cut", keep: "keep" };
  /** the solid one step makes by itself, in the part's own axes */
  function tool(s, faces, deep) {
    const M = maker(s.id),
      F = frame(s.at, faces);
    if (s.do === "push") {
      const a = s.mid ? -s.h / 2 : (s.from ?? 0),
        b = s.mid ? s.h / 2 : a + s.h;
      if (abs(b - a) < 1e-9) throw new Error("it is pushed out by nothing");
      push(M, s.draw, a, b, s.rim ?? 0, s.bevel);
      if (s.hollow > 0) {
        const I = maker(s.id),
          way = Math.sign(b - a),
          in0 = s.open === "both" ? a - way : a + way * s.hollow,
          in1 = s.open === "none" ? b - way * s.hollow : b + way,
          thin = sheets(s.draw).flatMap(({ outer }) => [
            { curve: inset(outer, s.hollow) },
          ]);
        const round = s.draw.map((l) =>
          l.circle
            ? { circle: [l.circle[0], l.circle[1], l.circle[2] - s.hollow] }
            : null
        );
        push(I, round.every(Boolean) ? round : thin, in0, in1, 0, false, "in-");
        const n = M.faces.length;
        M.faces.push(...I.faces);
        I.skin.forEach((q) => q && (q.f += n));
        M.skin = both(M.skin.filter(Boolean), I.skin.filter(Boolean), "cut");
      }
    } else if (s.do === "turn") turn(M, s.draw, s.deg ?? 360);
    else if (s.do === "pipe") {
      const path = bent(s.path, s.bend ?? 0);
      pipe(M, path, s.r);
      if (s.inner > 0) {
        const I = maker(s.id),
          p = [...path],
          a = unit(sub(p[0], p[1])),
          b = unit(sub(p.at(-1), p.at(-2)));
        p[0] = p[0].map((x, k) => x + a[k]);
        p[p.length - 1] = p.at(-1).map((x, k) => x + b[k]);
        pipe(I, p, s.inner, undefined, "in-");
        const n = M.faces.length;
        M.faces.push(...I.faces);
        I.skin.forEach((q) => (q.f += n));
        M.skin = both(M.skin.filter(Boolean), I.skin.filter(Boolean), "cut");
      }
    } else if (s.do === "coil") {
      const n = 32,
        T = max(1, s.turns),
        k = Math.round(T * n);
      pipe(
        M,
        Array.from({ length: k + 1 }, (_, i) => {
          const a = (2 * PI * i) / n;
          return [s.r * cos(a), s.r * sin(a), (s.h * i) / k];
        }),
        s.wire,
        10
      );
    } else if (s.do === "skin") {
      skin(M, s.ribs);
      if (s.hollow > 0) {
        const I = maker(s.id + "/in"),
          h = s.ribs.map((r) => r.h),
          open = s.open ?? "none",
          ends = [
            open === "both" || open === "start" ? -1 : s.hollow,
            open === "both" || open === "end" ? -1 : s.hollow,
          ];
        const ribs = s.ribs.map((r, i) => ({
          ...r,
          h:
            i === 0
              ? h[0] + ends[0]
              : i === h.length - 1
                ? h[i] - ends[1]
                : r.h,
        }));
        skin(I, ribs, s.hollow);
        const n = M.faces.length;
        M.faces.push(...I.faces);
        I.skin.forEach((q) => q && (q.f += n));
        M.skin = both(M.skin.filter(Boolean), I.skin.filter(Boolean), "cut");
      }
    } else if (s.do === "part") {
      const P = make({ steps: s.steps, names: {} }, deep + 1);
      M.skin = P.skin;
      M.faces.push(
        ...P.faces.map((f) => ({ ...f, name: `${s.id}/${f.name}` }))
      );
      const m = s.m ?? matrix(F);
      return { skin: put(M.skin, m), faces: moved(M.faces, m) };
    } else if (s.do === "file") {
      M.skin = s.solid.skin;
      M.faces.push(
        ...s.solid.faces.map((f) => ({ ...f, name: `${s.id}/${f.name}` }))
      );
      const k = s.scale || 1,
        m = matrix(F).map((x, i) => (i < 12 && i % 4 < 3 ? x * k : x));
      return { skin: put(M.skin, m), faces: moved(M.faces, m) };
    } else throw new Error(`"${s.do}" is not a step that is known`);
    const m = matrix(F);
    return { skin: put(M.skin.filter(Boolean), m), faces: moved(M.faces, m) };
  }
  const kept = new Map(); // the solids after each step, by all that led to it
  let ticket = 0;
  const said = new WeakMap(),
    say = (s) => {
      // a file's skin is long: it is known by a number, not by its text
      if (!s.solid) return JSON.stringify(s);
      if (!said.has(s.solid)) said.set(s.solid, ++ticket);
      return JSON.stringify({ ...s, solid: said.get(s.solid) });
    };
  /** carries out a part's steps; { skin, faces, bad: what went wrong in which step } */
  function make(part, deep = 0) {
    if (deep > 6) throw new Error("parts stand in each other without end");
    let S = { skin: [], faces: [], tools: new Map() },
      key = "";
    const bad = [];
    for (const raw of part.steps) {
      if (raw.off) continue;
      let s;
      try {
        s = numbers(raw, part.names);
        key += say(s) + "\n";
        const had = kept.get(key);
        if (had) {
          kept.delete(key);
          kept.set(key, had); // the last used stay longest
          S = had;
          continue;
        }
        const tools = new Map(S.tools);
        let made;
        if (s.do === "ring" || s.do === "line" || s.do === "mirror") {
          const F = frame(s.at, S.faces),
            of = (s.of?.length ? s.of : [[...tools.keys()].at(-1)])
              .map((i) => tools.get(i))
              .filter(Boolean);
          if (!of.length) throw new Error("there is no step to repeat yet");
          const n = s.do === "mirror" ? 2 : Math.round(s.n);
          if (!(n > 0 && n <= 400)) throw new Error("repeat it 1 to 400 times");
          made = { how: of[0].how, all: [] };
          for (const t of of)
            for (let i = 1; i < n; i++) {
              const m =
                s.do === "mirror"
                  ? mirror(F)
                  : s.do === "line"
                    ? shift(s.by.map((x) => x * i))
                    : about(
                        F,
                        ((s.deg ?? 360) * (PI / 180) * i) /
                          (abs(s.deg ?? 360) >= 360 ? n : max(1, n - 1))
                      );
              for (const one of t.all)
                made.all.push({
                  skin: put(one.skin, m),
                  faces: moved(one.faces, m, `@${s.id}.${i}`),
                  how: one.how ?? t.how,
                });
            }
        } else {
          const how = HOW[s.how] ?? "add";
          made = { how, all: [{ ...tool(s, S.faces, deep), how }] };
        }
        let { skin, faces } = S;
        faces = [...faces];
        for (const o of made.all) {
          const n = faces.length;
          faces.push(
            ...o.faces.map((f) =>
              o.how === "cut" && f.o
                ? {
                    ...f,
                    ...(f.kind === "flat"
                      ? { n: f.n.map((x) => -x) }
                      : { out: !f.out }),
                  }
                : f
            )
          );
          skin = both(
            skin,
            o.skin.map((q) => ({ ...q, f: q.f + n, b: undefined })),
            o.how
          );
        }
        // faces of which nothing is left are forgotten
        const live = new Set(skin.map((q) => q.f)),
          at = new Map(),
          left = [];
        faces.forEach(
          (f, i) => live.has(i) && (at.set(i, left.length), left.push(f))
        );
        skin = skin.map((q) => ({ ...q, f: at.get(q.f) }));
        tools.set(s.id, made);
        S = { skin, faces: left, tools };
        kept.set(key, S);
        if (kept.size > 300) kept.delete(kept.keys().next().value);
      } catch (e) {
        bad.push({ id: raw.id, says: e.message });
        key += "bad\n";
      }
    }
    return { skin: S.skin, faces: S.faces, bad };
  }
  return {
    make,
    value,
    numbers,
    frame,
    matrix,
    full,
    outline,
    sheets,
    area,
    moved,
    about,
    shift,
    across,
    sides,
    PLANES,
  };
})();
if (typeof module !== "undefined") module.exports = Shape;
