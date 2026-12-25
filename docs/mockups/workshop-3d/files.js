/*
 * Files from other programs: STEP (what CAD programs exchange), STL, OBJ and 3MF; and STL to take away.
 *
 * STEP keeps true surfaces: planes, cylinders, cones, balls, rings, free-form surfaces, each trimmed by
 * edges. Every face is laid out flat in its own two coordinates (u, v), where its edges are plain
 * outlines, cut into triangles there, and bent back. Round faces stay round for the snapping.
 * The other formats hold triangles only; their flat and round faces are found again by measuring.
 *
 * read(name, bytes) gives { parts: [{ name, colour, skin, faces }], notes }, in millimetres.
 */
const Files = (() => {
  const {
      PI,
      sin,
      cos,
      tan,
      atan2,
      hypot,
      abs,
      min,
      max,
      round,
      floor,
      ceil,
      sqrt,
    } = Math,
    { cross, dot, unit, sub, poly } = Cut,
    add = (a, b, k = 1) => [a[0] + k * b[0], a[1] + k * b[1], a[2] + k * b[2]],
    TURN = 72; // straight pieces in a full circle

  // ================================================================ STEP
  /** the text of a STEP file as a map: number -> { t: type, a: arguments } or a list of those */
  function parse(text) {
    const E = new Map();
    let i = text.indexOf("DATA;");
    if (i < 0) throw new Error("this is not a STEP file: it has no data");
    i += 5;
    const n = text.length;
    const blank = () => {
      for (;;) {
        const c = text.charCodeAt(i);
        if (c <= 32) i++;
        else if (c === 47 && text[i + 1] === "*") {
          const e = text.indexOf("*/", i);
          i = e < 0 ? n : e + 2;
        } else return;
      }
    };
    const word = /[A-Za-z_][\w-]*/y,
      num = /[+-]?\d+\.?\d*(?:[Ee][+-]?\d+)?/y;
    const token = (r) => {
      r.lastIndex = i;
      const m = r.exec(text);
      if (!m)
        throw new Error(
          `the STEP file cannot be read near "${text.slice(i, i + 30)}"`
        );
      i = r.lastIndex;
      return m[0];
    };
    const list = () => {
      const a = [];
      i++;
      for (;;) {
        blank();
        if (text[i] === ")") return i++, a;
        if (text[i] === ",") i++;
        else if (i >= n) throw new Error("the STEP file ends too early");
        else a.push(one());
      }
    };
    const one = () => {
      blank();
      const c = text[i];
      if (c === "(") return list();
      if (c === "#") return i++, { ref: +token(/\d+/y) };
      if (c === "'") {
        let s = "";
        for (i++; i < n; i++) {
          if (text[i] !== "'") s += text[i];
          else if (text[i + 1] === "'") (s += "'"), i++;
          else break;
        }
        i++;
        return s;
      }
      if (c === "$" || c === "*") return i++, null;
      if (c === ".") {
        const e = text.indexOf(".", i + 1),
          s = text.slice(i + 1, e);
        i = e + 1;
        return s === "T" ? true : s === "F" ? false : s;
      }
      if (c === '"') {
        const e = text.indexOf('"', i + 1);
        i = e + 1;
        return null;
      }
      if (/[A-Za-z_]/.test(c)) {
        const t = token(word);
        blank();
        return { t, a: text[i] === "(" ? list() : [] };
      }
      return +token(num);
    };
    for (;;) {
      blank();
      if (i >= n || text.startsWith("ENDSEC", i)) break;
      if (text[i] !== "#") {
        i++;
        continue;
      }
      i++;
      const id = +token(/\d+/y);
      blank();
      i++; // =
      blank();
      E.set(id, text[i] === "(" ? list() : one());
      blank();
      if (text[i] === ";") i++;
    }
    return E;
  }

  /** the values of the basis functions that are not nothing, by de Boor and Cox */
  function basis(U, p, x) {
    let k = p;
    const last = U.length - p - 2;
    while (k < last && x >= U[k + 1]) k++;
    const N = [1];
    for (let d = 1; d <= p; d++) {
      let keep = 0;
      for (let r = 0; r < d; r++) {
        const a = U[k + r + 1],
          b = U[k + 1 - d + r],
          t = a > b ? N[r] / (a - b) : 0;
        N[r] = keep + (a - x) * t;
        keep = (x - b) * t;
      }
      N[d] = keep;
    }
    return [k - p, N];
  }
  const spread = (mult, knots) =>
    knots.flatMap((k, i) => Array(mult[i]).fill(k));

  function step(text) {
    const E = parse(text),
      notes = new Set(),
      get = (r) => (r?.ref === undefined ? r : E.get(r.ref)),
      /** an entity as one record; what is written in several parts is found by type */
      is = (r, t) => {
        const e = get(r);
        return Array.isArray(e)
          ? e.find((x) => x.t === t)
          : e?.t === t
            ? e
            : undefined;
      },
      kind = (r) => {
        const e = get(r);
        return Array.isArray(e) ? e.map((x) => x.t).join("+") : e?.t;
      };
    // ---------------------------------------------------------------- units
    const PRE = {
      MILLI: 1e-3,
      CENTI: 1e-2,
      DECI: 0.1,
      MICRO: 1e-6,
      KILO: 1e3,
      NANO: 1e-9,
    };
    const metres = (r, deep = 0) => {
      const e = [get(r)].flat();
      const si = e.find((x) => x?.t === "SI_UNIT");
      if (si) return si.a.at(-1) === "METRE" ? (PRE[si.a.at(-2)] ?? 1) : null;
      const c = e.find((x) => x?.t === "CONVERSION_BASED_UNIT");
      if (c && deep < 3) {
        const m = [get(c.a[1])]
          .flat()
          .find((x) => /MEASURE_WITH_UNIT/.test(x?.t ?? ""));
        if (!m) return /INCH/i.test(c.a[0]) ? 0.0254 : null;
        const v = typeof m.a[0] === "number" ? m.a[0] : m.a[0]?.a[0],
          u = metres(m.a[1], deep + 1);
        return u && v ? u * v : null;
      }
      return null;
    };
    let mm = 1,
      angle = 1;
    for (const [id, e] of E) {
      const l = [e].flat();
      if (l.some((x) => x?.t === "LENGTH_UNIT")) {
        const u = metres({ ref: id });
        // inches are written down beside the millimetres they are made of
        if (u && (l.some((x) => x.t === "CONVERSION_BASED_UNIT") || mm === 1))
          mm = u * 1000;
      }
      if (
        l.some((x) => x?.t === "PLANE_ANGLE_UNIT") &&
        l.some((x) => x?.t === "CONVERSION_BASED_UNIT" && /DEG/i.test(x.a[0]))
      )
        angle = PI / 180;
    }
    // the unit that the shapes' own context names wins
    for (const [, e] of E) {
      const c = [e].flat().find((x) => x?.t === "GLOBAL_UNIT_ASSIGNED_CONTEXT");
      if (!c) continue;
      for (const r of c.a[0]) {
        const l = [get(r)].flat();
        if (l.some((x) => x?.t === "LENGTH_UNIT"))
          mm = (metres(r) ?? 1e-3) * 1000;
      }
      break;
    }
    // ---------------------------------------------------------------- points and axes
    const point = (r) => {
        const a = get(r).a.at(-1);
        return [(a[0] ?? 0) * mm, (a[1] ?? 0) * mm, (a[2] ?? 0) * mm];
      },
      way = (r) => {
        const a = get(r).a.at(-1);
        return unit([a[0] ?? 0, a[1] ?? 0, a[2] ?? 0]);
      },
      axes = (r) => {
        const [, o, z, x] = get(r).a,
          Z = z ? way(z) : [0, 0, 1];
        let X = x ? way(x) : abs(Z[0]) < 0.9 ? [1, 0, 0] : [0, 1, 0];
        X = unit(add(X, Z, -dot(X, Z)));
        return { o: point(o), x: X, y: cross(Z, X), z: Z };
      },
      out = (A, p) =>
        [0, 1, 2].map(
          (k) => A.o[k] + p[0] * A.x[k] + p[1] * A.y[k] + p[2] * A.z[k]
        ),
      own = (A, p) => {
        const d = sub(p, A.o);
        return [dot(d, A.x), dot(d, A.y), dot(d, A.z)];
      };
    // ---------------------------------------------------------------- curves
    /** { at(t), from: t of a point, per: period, n(a, b): how many straight pieces } */
    const curves = new Map();
    function curve(r) {
      if (curves.has(r.ref)) return curves.get(r.ref);
      const e = get(r),
        c = curveOf(r, e);
      curves.set(r.ref, c);
      return c;
    }
    function curveOf(r, e) {
      const t = kind(r);
      if (/SURFACE_CURVE|SEAM_CURVE|INTERSECTION_CURVE/.test(t))
        return curve(e.a[1]);
      if (t === "TRIMMED_CURVE") return curve(e.a[1]);
      if (t === "LINE") {
        const o = point(e.a[1]),
          v = get(e.a[2]),
          d = way(v.a[1]);
        return {
          line: true,
          at: (s) => add(o, d, s),
          from: (p) => dot(sub(p, o), d),
          n: () => 1,
        };
      }
      if (t === "CIRCLE" || t === "ELLIPSE") {
        const A = axes(e.a[1]),
          a = e.a[2] * mm,
          b = t === "CIRCLE" ? a : e.a[3] * mm;
        return {
          per: 2 * PI,
          at: (s) => out(A, [a * cos(s), b * sin(s), 0]),
          from: (p) => {
            const q = own(A, p);
            return atan2(q[1] / b, q[0] / a);
          },
          step: (2 * PI) / TURN,
        };
      }
      if (t === "POLYLINE") {
        const P = e.a[1].map(point);
        return {
          at: (s) => {
            const i = max(0, min(P.length - 2, floor(s)));
            return add(P[i], sub(P[i + 1], P[i]), s - i);
          },
          from: (p) => {
            let best = 0;
            P.forEach(
              (q, i) =>
                hypot(...sub(q, p)) < hypot(...sub(P[best], p)) && (best = i)
            );
            return best;
          },
          step: 1,
          lo: 0,
          hi: P.length - 1,
        };
      }
      const all = [e].flat(),
        base = all.find((x) => x.t === "B_SPLINE_CURVE"),
        knots = all.find((x) => x.t === "B_SPLINE_CURVE_WITH_KNOTS"),
        rat = all.find((x) => x.t === "RATIONAL_B_SPLINE_CURVE");
      if (knots) {
        const [p, ctrl] = base ? base.a : knots.a.slice(1),
          at = base ? 0 : 6,
          U = spread(knots.a[at], knots.a[at + 1]),
          P = ctrl.map(point),
          W = rat?.a[0],
          lo = U[p],
          hi = U[U.length - p - 1],
          f = (s) => {
            const [k, N] = basis(U, p, max(lo, min(hi, s)));
            let q = [0, 0, 0],
              w = 0;
            N.forEach((b, i) => {
              const h = b * (W ? W[k + i] : 1);
              w += h;
              q = add(q, P[k + i], h);
            });
            return q.map((x) => x / w);
          },
          spans = new Set(U.filter((u) => u >= lo && u <= hi)).size - 1,
          many = max(8, spans * 12),
          seeds = Array.from({ length: many + 1 }, (_, i) => {
            const s = lo + ((hi - lo) * i) / many;
            return [s, f(s)];
          });
        return {
          at: f,
          lo,
          hi,
          step:
            p === 1
              ? (hi - lo) / spans
              : (hi - lo) / min(96, max(12, spans * 8)),
          closed: hypot(...sub(f(lo), f(hi))) < 1e-6 * mm,
          from: (q) => {
            let [s] = seeds.reduce((a, b) =>
              hypot(...sub(b[1], q)) < hypot(...sub(a[1], q)) ? b : a
            );
            const h = (hi - lo) * 1e-6;
            for (let i = 0; i < 12; i++) {
              const a = f(s),
                d = sub(f(min(hi, s + h)), f(max(lo, s - h))).map(
                  (x) => x / (min(hi, s + h) - max(lo, s - h))
                ),
                m = dot(sub(q, a), d) / (dot(d, d) || 1);
              s = max(lo, min(hi, s + m));
              if (abs(m) < 1e-12 * (hi - lo)) break;
            }
            return s;
          },
        };
      }
      throw new Error(`curves of the kind ${t} are not read yet`);
    }
    // ---------------------------------------------------------------- edges, sampled once for both faces
    const edges = new Map();
    function edge(ref) {
      if (edges.has(ref.ref)) return edges.get(ref.ref);
      const [, a, b, c, same] = get(ref).a,
        A = point(get(a).a[1]),
        B = point(get(b).a[1]),
        C = curve(c);
      let P;
      if (C.line) P = [A, B];
      else {
        let s = C.from(A),
          t = C.from(B);
        const loop = a.ref === b.ref || hypot(...sub(A, B)) < 1e-7;
        const way = same === false ? -1 : 1;
        if (C.per) {
          if (loop) t = s + way * C.per;
          else {
            while (way * (t - s) <= 1e-9) t += way * C.per;
            while (way * (t - s) > C.per + 1e-9) t -= way * C.per;
          }
        } else if (loop) [s, t] = way > 0 ? [C.lo, C.hi] : [C.hi, C.lo];
        else if (C.closed && way * (t - s) <= 0) {
          if (abs(s - C.hi) < 1e-9) s = C.lo;
          else if (abs(t - C.lo) < 1e-9) t = C.hi;
          if (way < 0 && t > s)
            [s, t] = [s === C.lo ? C.hi : s, t === C.hi ? C.lo : t];
        }
        // cut at whole steps, so that neighbours' cuts fall on the same places
        P = [A];
        const d = C.step,
          up = t > s,
          base = C.lo ?? 0;
        let k = up
          ? floor((s - base) / d + 1e-6) + 1
          : ceil((s - base) / d - 1e-6) - 1;
        for (let g = 0; g < 4000; g++) {
          const x = base + k * d;
          if (up ? x >= t - d * 1e-3 : x <= t + d * 1e-3) break;
          P.push(C.at(x));
          k += up ? 1 : -1;
        }
        P.push(B);
      }
      edges.set(ref.ref, P);
      return P;
    }
    function ring(ref) {
      const L = get(ref);
      if (L.t === "VERTEX_LOOP") return [];
      if (L.t === "POLY_LOOP") return L.a[1].map(point);
      const P = [];
      for (const o of L.a[1]) {
        const [, , , e, same] = get(o).a,
          p = edge(e),
          q = same === false ? [...p].reverse() : p;
        P.push(...q.slice(0, -1));
      }
      return P;
    }
    // ---------------------------------------------------------------- surfaces
    /** { at(u, v), from(p, near), normal(u, v), pu, pv: periods, su, sv: steps, face } */
    function surface(r) {
      const e = get(r),
        t = kind(r),
        num = (f) => (u, v) => {
          const h = 1e-5;
          return unit(
            cross(sub(f(u + h, v), f(u - h, v)), sub(f(u, v + h), f(u, v - h)))
          );
        };
      if (t === "PLANE") {
        const A = axes(e.a[1]);
        return {
          flat: true,
          at: (u, v) => out(A, [u, v, 0]),
          from: (p) => own(A, p),
          normal: () => A.z,
          face: { kind: "flat", o: A.o, n: A.z, x: A.x },
        };
      }
      if (t === "CYLINDRICAL_SURFACE" || t === "CONICAL_SURFACE") {
        const A = axes(e.a[1]),
          R = e.a[2] * mm,
          k = t[1] === "O" ? tan(e.a[3] * angle) : 0;
        return {
          pu: 2 * PI,
          su: (2 * PI) / TURN,
          at: (u, v) => out(A, [(R + k * v) * cos(u), (R + k * v) * sin(u), v]),
          from: (p, near) => {
            const q = own(A, p),
              at0 = hypot(q[0], q[1]) < 1e-7;
            return [at0 && near ? near[0] : atan2(q[1], q[0]), q[2], at0];
          },
          normal: (u) => {
            const c = 1 / hypot(1, k);
            return [0, 1, 2].map(
              (i) => c * (cos(u) * A.x[i] + sin(u) * A.y[i] - k * A.z[i])
            );
          },
          pole: k ? () => -R / k : null,
          face: k
            ? { kind: "cone", o: A.o, n: A.z }
            : { kind: "round", o: A.o, n: A.z, r: R, long: true },
        };
      }
      if (t === "SPHERICAL_SURFACE") {
        const A = axes(e.a[1]),
          R = e.a[2] * mm;
        return {
          pu: 2 * PI,
          su: (2 * PI) / TURN,
          sv: (2 * PI) / TURN,
          at: (u, v) =>
            out(A, [R * cos(v) * cos(u), R * cos(v) * sin(u), R * sin(v)]),
          from: (p, near) => {
            const q = own(A, p),
              h = hypot(q[0], q[1]),
              at0 = h < 1e-6 * R;
            return [
              at0 && near ? near[0] : atan2(q[1], q[0]),
              atan2(q[2], h),
              at0,
            ];
          },
          normal: (u, v) =>
            unit(sub(out(A, [cos(v) * cos(u), cos(v) * sin(u), sin(v)]), A.o)),
          pole: (up) => (up ? PI / 2 : -PI / 2),
          all: [0, -PI / 2, 2 * PI, PI / 2],
          face: { kind: "ball", o: A.o, n: A.z, r: R, h: 0 },
        };
      }
      if (t === "TOROIDAL_SURFACE" || t === "DEGENERATE_TOROIDAL_SURFACE") {
        const A = axes(e.a[1]),
          R = e.a[2] * mm,
          r2 = e.a[3] * mm;
        return {
          pu: 2 * PI,
          pv: 2 * PI,
          su: (2 * PI) / TURN,
          sv: (2 * PI) / (TURN / 2),
          at: (u, v) =>
            out(A, [
              (R + r2 * cos(v)) * cos(u),
              (R + r2 * cos(v)) * sin(u),
              r2 * sin(v),
            ]),
          from: (p) => {
            const q = own(A, p);
            return [atan2(q[1], q[0]), atan2(q[2], hypot(q[0], q[1]) - R)];
          },
          normal: (u, v) =>
            unit(sub(out(A, [cos(v) * cos(u), cos(v) * sin(u), sin(v)]), A.o)),
          all: [0, 0, 2 * PI, 2 * PI],
          face: { kind: "ring", o: A.o, n: A.z },
        };
      }
      if (t === "SURFACE_OF_LINEAR_EXTRUSION") {
        const C = curve(e.a[1]),
          d = way(get(e.a[2]).a[1]),
          at = (u, v) => add(C.at(u), d, v);
        const S = {
          at,
          pu: C.per ?? (C.closed ? C.hi - C.lo : 0),
          su: C.line ? 0 : C.step,
          lo: C.lo,
          normal: num(at),
          face: { kind: "free" },
        };
        S.from = (p, near) => {
          // slide along d until the point is nearest the curve
          let v = near?.[1] ?? 0,
            u = 0;
          for (let i = 0; i < 40; i++) {
            u = C.from(add(p, d, -v));
            const m = dot(sub(p, add(C.at(u), d, v)), d);
            v += m;
            if (abs(m) < 1e-10) break;
          }
          return [u, v];
        };
        return S;
      }
      if (t === "SURFACE_OF_REVOLUTION") {
        const C = curve(e.a[1]),
          ax = get(e.a[2]),
          o = point(ax.a[1]),
          z = ax.a[2] ? way(ax.a[2]) : [0, 0, 1],
          spin = (p, a) => {
            const q = sub(p, o),
              h = dot(q, z),
              r1 = add(q, z, -h),
              r3 = cross(z, r1);
            return [0, 1, 2].map(
              (i) => o[i] + z[i] * h + r1[i] * cos(a) + r3[i] * sin(a)
            );
          },
          at = (u, v) => spin(C.at(v), u),
          lo = C.lo ?? -PI,
          hi = C.hi ?? PI,
          flat = (p) => {
            const q = sub(p, o),
              h = dot(q, z);
            return [hypot(...add(q, z, -h)), h];
          },
          seeds = C.line
            ? null
            : Array.from({ length: 65 }, (_, i) => {
                const s = lo + ((hi - lo) * i) / 64;
                return [s, flat(C.at(s))];
              });
        return {
          at,
          pu: 2 * PI,
          pv: C.per,
          su: (2 * PI) / TURN,
          sv: C.line ? 0 : C.step,
          normal: num(at),
          from: (p, near) => {
            const f = flat(p);
            let v;
            if (C.line) {
              const a = flat(C.at(0)),
                b = flat(C.at(1)),
                d = [b[0] - a[0], b[1] - a[1]];
              v =
                ((f[0] - a[0]) * d[0] + (f[1] - a[1]) * d[1]) /
                (d[0] ** 2 + d[1] ** 2);
            } else {
              const far = (g) => hypot(g[0] - f[0], g[1] - f[1]);
              [v] = seeds.reduce((a, b) => (far(b[1]) < far(a[1]) ? b : a));
              let w = (hi - lo) / 64;
              for (let i = 0; i < 60; i++) {
                const [a, b] = [v - w, v + w].map((s) =>
                  far(flat(C.at(C.per ? s : max(lo, min(hi, s)))))
                );
                const c = far(flat(C.at(v)));
                if (a < c && a <= b) v -= w;
                else if (b < c) v += w;
                else w /= 2;
              }
            }
            const q = sub(C.at(v), o),
              x = add(q, z, -dot(q, z)),
              g = sub(p, o),
              y = cross(z, x),
              at0 = hypot(...x) < 1e-7;
            return [
              at0 ? (near?.[0] ?? 0) : atan2(dot(g, y), dot(g, x)),
              v,
              at0,
            ];
          },
          face: { kind: "free", o, n: z },
        };
      }
      const all = [e].flat(),
        base = all.find((x) => x.t === "B_SPLINE_SURFACE"),
        knots = all.find((x) => x.t === "B_SPLINE_SURFACE_WITH_KNOTS"),
        rat = all.find((x) => x.t === "RATIONAL_B_SPLINE_SURFACE");
      if (knots) {
        const [p, q, ctrl] = base ? base.a : knots.a.slice(1),
          k0 = base ? 0 : 8,
          U = spread(knots.a[k0], knots.a[k0 + 2]),
          V = spread(knots.a[k0 + 1], knots.a[k0 + 3]),
          P = ctrl.map((l) => l.map(point)),
          W = rat?.a[0],
          u0 = U[p],
          u1 = U[U.length - p - 1],
          v0 = V[q],
          v1 = V[V.length - q - 1],
          at = (u, v) => {
            const [i, A] = basis(U, p, max(u0, min(u1, u))),
              [j, B] = basis(V, q, max(v0, min(v1, v)));
            let s = [0, 0, 0],
              w = 0;
            A.forEach((a, x) =>
              B.forEach((b, y) => {
                const h = a * b * (W ? W[i + x][j + y] : 1);
                w += h;
                s = add(s, P[i + x][j + y], h);
              })
            );
            return s.map((x) => x / w);
          },
          spans = (K, a, b) =>
            new Set(K.filter((x) => x >= a && x <= b)).size - 1,
          many = (n, p) => (p === 1 ? n : min(96, max(12, n * 8))), // as finely as its edges
          nu = many(spans(U, u0, u1), p),
          nv = many(spans(V, v0, v1), q),
          same = (f) => [0.2, 0.5, 0.8].every((s) => hypot(...f(s)) < 1e-6),
          loopU = same((s) =>
            sub(at(u0, v0 + s * (v1 - v0)), at(u1, v0 + s * (v1 - v0)))
          ),
          loopV = same((s) =>
            sub(at(u0 + s * (u1 - u0), v0), at(u0 + s * (u1 - u0), v1))
          ),
          G = [];
        const gu = max(10, nu),
          gv = max(10, nv);
        for (let i = 0; i <= gu; i++)
          for (let j = 0; j <= gv; j++) {
            const u = u0 + ((u1 - u0) * i) / gu,
              v = v0 + ((v1 - v0) * j) / gv;
            G.push([u, v, at(u, v)]);
          }
        const du = (u1 - u0) * 1e-6,
          dv = (v1 - v0) * 1e-6,
          slope = (u, v) => {
            const [a, b] = [max(u0, u - du), min(u1, u + du)],
              [c, d] = [max(v0, v - dv), min(v1, v + dv)];
            return [
              sub(at(b, v), at(a, v)).map((x) => x / (b - a)),
              sub(at(u, d), at(u, c)).map((x) => x / (d - c)),
            ];
          };
        const down = (u, v, g) => {
          for (let i = 0; i < 25; i++) {
            const d = sub(g, at(u, v)),
              [a, b] = slope(u, v),
              aa = dot(a, a),
              bb = dot(b, b),
              ab = dot(a, b),
              D = aa * bb - ab * ab;
            if (!(abs(D) > 1e-20)) break;
            const x = (dot(d, a) * bb - dot(d, b) * ab) / D,
              y = (dot(d, b) * aa - dot(d, a) * ab) / D;
            u = max(u0, min(u1, u + x));
            v = max(v0, min(v1, v + y));
            if (abs(x) < 1e-11 * (u1 - u0) && abs(y) < 1e-11 * (v1 - v0)) break;
          }
          return [u, v, hypot(...sub(g, at(u, v)))];
        };
        return {
          at,
          pu: loopU ? u1 - u0 : 0,
          pv: loopV ? v1 - v0 : 0,
          su: (u1 - u0) / nu,
          sv: (v1 - v0) / nv,
          lo: u0,
          lov: v0,
          from: (g, near) => {
            const a =
              near &&
              down(max(u0, min(u1, near[0])), max(v0, min(v1, near[1])), g);
            if (a && a[2] < 1e-5) return a;
            const s = G.reduce((x, y) =>
                hypot(...sub(y[2], g)) < hypot(...sub(x[2], g)) ? y : x
              ),
              b = down(s[0], s[1], g);
            return a && a[2] <= b[2] ? a : b;
          },
          normal: (u, v) => {
            let [a, b] = slope(u, v),
              n = cross(a, b);
            if (hypot(...n) < 1e-9 * (hypot(...a) * hypot(...b) + 1e-30)) {
              const m = [(u0 + u1) / 2, (v0 + v1) / 2];
              [a, b] = slope(u + (m[0] - u) * 1e-3, v + (m[1] - v) * 1e-3);
              n = cross(a, b);
            }
            return unit(n);
          },
          all: [u0, v0, u1, v1],
          face: { kind: "free" },
        };
      }
      throw new Error(`surfaces of the kind ${t} are not read yet`);
    }
    // ---------------------------------------------------------------- a face, laid flat, cut and bent back
    const flatArea = (p) =>
      p.reduce((s, a, i) => {
        const b = p[(i + 1) % p.length];
        return s + (a[0] * b[1] - b[0] * a[1]) / 2;
      }, 0);
    function face(ref, skin, faces) {
      const [, bounds, sref, same] = get(ref).a,
        S = surface(sref),
        loops = bounds
          .map((b) => {
            const [, l, o] = get(b).a,
              p = ring(l);
            return o === false ? [...p].reverse() : p;
          })
          .filter((p) => p.length > 1),
        good = same !== false,
        id = faces.length;
      // each loop in (u, v), followed round without jumps
      let flat = loops
        .map((P) => {
          const Q = [];
          let near = null;
          const start = S.flat
            ? 0
            : max(
                0,
                P.findIndex((p) => !S.from(p)[2])
              );
          for (let i = 0; i < P.length; i++) {
            const p = P[(start + i) % P.length],
              f = S.from(p, near);
            let [u, v] = f;
            if (near) {
              if (S.pu) u += S.pu * round((near[0] - u) / S.pu);
              if (S.pv) v += S.pv * round((near[1] - v) / S.pv);
            }
            const q = [u, v];
            q.p = p;
            q.pole = f[2];
            Q.push(q);
            near = q;
          }
          // out along a seam and back the same way encloses nothing
          for (let again = true; again && Q.length > 2; ) {
            again = false;
            for (let i = 0; i < Q.length && Q.length > 2; i++) {
              const a = Q[i],
                b = Q[(i + 2) % Q.length];
              if (hypot(a[0] - b[0], a[1] - b[1]) < 1e-9 && a !== b) {
                const k = (i + 1) % Q.length;
                Q.splice(max(k, (i + 2) % Q.length), 1);
                Q.splice(min(k, (i + 2) % Q.length), 1);
                again = true;
                break;
              }
            }
          }
          const a = Q[0],
            b = S.from(a.p, Q.at(-1));
          // how often it goes round the surface
          Q.wu = S.pu
            ? round(
                (b[0] + S.pu * round((Q.at(-1)[0] - b[0]) / S.pu) - a[0]) / S.pu
              )
            : 0;
          Q.wv = S.pv
            ? round(
                (b[1] + S.pv * round((Q.at(-1)[1] - b[1]) / S.pv) - a[1]) / S.pv
              )
            : 0;
          return Q;
        })
        .filter((Q) => Q.length > 2 || Q.wu || Q.wv);
      const make = (u, v) => {
          const q = [u, v];
          q.p = S.at(u, v);
          return q;
        },
        moved = (q, u, v) => {
          const r = [q[0] + u, q[1] + v];
          r.p = q.p;
          return r;
        };
      const round1 = flat.filter((q) => q.wu || q.wv),
        plain = flat.filter((q) => !q.wu && !q.wv && abs(flatArea(q)) > 1e-14);
      let rings;
      if (!S.flat && round1.length === 2) {
        // a band: opened along a seam
        const [A, B0] = round1,
          i = A.wu ? 0 : 1,
          per = i ? S.pv : S.pu,
          end = moved(A[0], i ? 0 : A.wu * per, i ? A.wv * per : 0);
        let B = B0,
          k = 0;
        const gap = (q) => {
          const d = (q[i] - end[i]) / per;
          return abs(d - round(d));
        };
        B.forEach((q, j) => gap(q) < gap(B[k]) && (k = j));
        const w = i ? B.wv : B.wu;
        B = [
          ...B.slice(k),
          ...B.slice(0, k).map((q) =>
            moved(q, i ? 0 : w * per, i ? w * per : 0)
          ),
        ];
        B.push(moved(B[0], i ? 0 : w * per, i ? w * per : 0));
        const by = per * round((end[i] - B[0][i]) / per);
        rings = [
          [...A, end, ...B.map((q) => moved(q, i ? 0 : by, i ? by : 0))],
        ];
        rings.push(...plain);
      } else if (!S.flat && round1.length === 1 && S.pole) {
        // a cap: closed over the pole that lies to the left of its edge
        const A = round1[0],
          up = A.wu > 0 === good,
          v = S.pole(up),
          end = moved(A[0], A.wu * S.pu, 0);
        rings = [[...A, end, make(end[0], v), make(A[0][0], v)], ...plain];
      } else if (!plain.length && S.all) {
        const [a, b, c, d] = S.all;
        rings = [[make(a, b), make(c, b), make(c, d), make(a, d)]];
      } else rings = plain;
      if (!rings.length)
        return void notes.add("a face without an edge was left out");
      rings.sort((a, b) => abs(flatArea(b)) - abs(flatArea(a)));
      const mid = (r, k) =>
          (min(...r.map((q) => q[k])) + max(...r.map((q) => q[k]))) / 2,
        first = rings[0],
        rest = rings.slice(1).map((r) => {
          const u = S.pu ? S.pu * round((mid(first, 0) - mid(r, 0)) / S.pu) : 0,
            v = S.pv ? S.pv * round((mid(first, 1) - mid(r, 1)) / S.pv) : 0;
          return u || v ? r.map((q) => moved(q, u, v)) : r;
        });
      let pieces = Solids.fill(first, rest);
      // bent surfaces are cut along lines of equal u and equal v
      const cutBy = (k, d, base) => {
        if (!d) return;
        pieces = pieces.flatMap((t) => {
          const done = [];
          let q = t,
            lo = min(...q.map((x) => x[k])),
            hi = max(...q.map((x) => x[k])),
            g = 0;
          for (
            let n = floor((lo - base) / d + 1e-6) + 1;
            base + n * d < hi - 1e-6 * d && g++ < 400;
            n++
          ) {
            const s = base + n * d,
              A = [],
              B = [];
            q.forEach((a, i) => {
              const b = q[(i + 1) % q.length],
                x = a[k] - s,
                y = b[k] - s,
                e = 1e-7 * d;
              if (x <= e) A.push(a);
              if (x >= -e) B.push(a);
              if ((x < -e && y > e) || (x > e && y < -e)) {
                const h = x / (x - y),
                  m = [a[0] + h * (b[0] - a[0]), a[1] + h * (b[1] - a[1])];
                A.push(m);
                B.push(m);
              }
            });
            if (A.length > 2) done.push(A);
            q = B;
            if (q.length < 3) return done;
          }
          done.push(q);
          return done;
        });
      };
      if (!S.flat) {
        cutBy(0, S.su, S.lo ?? 0);
        cutBy(1, S.sv, S.lov ?? 0);
      }
      const F = { name: `f${id}`, ...S.face },
        s = good ? 1 : -1;
      if (F.kind === "flat") {
        const c = [0, 0, 0];
        first.forEach((q) => q.p.forEach((x, i) => (c[i] += x / first.length)));
        F.o = c;
        F.n = F.n.map((x) => x * s);
      } else F.out = good;
      if (F.long) {
        const v = first.map((q) => q[1]),
          lo = min(...v);
        F.o = add(F.o, F.n, lo);
        F.h = max(...v) - lo;
        delete F.long;
      }
      faces.push(F);
      for (const t of pieces) {
        const at = t.map((q) => q.p ?? S.at(q[0], q[1])),
          n = t.map((q) => S.normal(q[0], q[1]).map((x) => x * s));
        for (let i = 1; i + 1 < t.length; i++) {
          const p = [at[0], at[i], at[i + 1]],
            m = [n[0], n[i], n[i + 1]];
          if (!good) p.reverse(), m.reverse();
          const w = poly(p, id, m);
          if (w) skin.push(w);
        }
      }
    }
    // ---------------------------------------------------------------- solids, and where assemblies put them
    const colours = new Map(),
      seek = (r, t, deep = 0) => {
        const e = get(r);
        if (!e || deep > 9) return null;
        for (const x of [e].flat()) {
          if (x?.t === t) return x;
          for (const a of (x?.a ?? []).flat(3))
            if (a?.ref !== undefined) {
              const f = seek(a, t, deep + 1);
              if (f) return f;
            }
        }
        return null;
      };
    for (const [, e] of E)
      if (e?.t === "STYLED_ITEM" && e.a[2]) {
        const c = seek(e.a[1][0], "COLOUR_RGB");
        if (c) colours.set(e.a[2].ref, c.a.slice(1, 4));
      }
    const made = new Map();
    function solid(ref) {
      if (made.has(ref.ref)) return made.get(ref.ref);
      const e = get(ref),
        shells =
          e.t === "SHELL_BASED_SURFACE_MODEL"
            ? e.a[1]
            : e.t === "BREP_WITH_VOIDS"
              ? [e.a[1], ...e.a[2]]
              : [e.a[1]],
        skin = [],
        faces = [];
      let colour = colours.get(ref.ref);
      for (const s of shells) {
        let S = get(s),
          back = false;
        if (/ORIENTED_/.test(S.t)) {
          back = S.a.at(-1) === false;
          S = get(S.a[2]);
        }
        const from = skin.length;
        for (const f of S.a[1]) {
          colour ??= colours.get(f.ref);
          try {
            face(f, skin, faces);
          } catch (x) {
            notes.add(x.message);
          }
        }
        if (back)
          for (let i = from; i < skin.length; i++) skin[i] = Cut.flip(skin[i]);
      }
      const o = {
        skin,
        faces,
        colour,
        name: typeof e.a[0] === "string" ? e.a[0] : "",
      };
      made.set(ref.ref, o);
      return o;
    }
    const SOLID =
        /^(MANIFOLD_SOLID_BREP|BREP_WITH_VOIDS|FACETED_BREP|SHELL_BASED_SURFACE_MODEL)$/,
      isRep = /^(?!CONTEXT_).*SHAPE_REPRESENTATION$/;
    const kids = new Map(),
      child = new Set(),
      push = (m, k, v) => (m.has(k) ? m.get(k).push(v) : m.set(k, [v]));
    const names = new Map(), // shape -> the product's name
      shapeOf = new Map(); // product definition -> its shape
    for (const [, e] of E)
      if (e?.t === "SHAPE_DEFINITION_REPRESENTATION") {
        const pds = get(e.a[0]),
          pd = pds?.a[2],
          d = get(pd);
        if (
          d?.t !== "PRODUCT_DEFINITION" &&
          !/^PRODUCT_DEFINITION/.test(d?.t ?? "")
        )
          continue;
        if (d.t === "NEXT_ASSEMBLY_USAGE_OCCURRENCE") continue;
        shapeOf.set(pd.ref, e.a[1].ref);
        const product = get(get(d.a[2])?.a[2]);
        if (product?.t === "PRODUCT")
          names.set(e.a[1].ref, product.a[1] || product.a[0]);
      }
    const { mul } = Mat,
      inverse = Mat.back,
      M = (A) => [...A.x, 0, ...A.y, 0, ...A.z, 0, ...A.o, 1];
    const usage = new Map(); // relation -> the child's shape
    for (const [, e] of E)
      if (e?.t === "CONTEXT_DEPENDENT_SHAPE_REPRESENTATION") {
        const n = get(get(e.a[1])?.a[2]);
        if (n?.t === "NEXT_ASSEMBLY_USAGE_OCCURRENCE")
          usage.set(e.a[0].ref, {
            shape: shapeOf.get(n.a[4]?.ref),
            name: n.a[1],
          });
      }
    for (const [id, e] of E) {
      const l = [e].flat(),
        rel = l.find(
          (x) =>
            /^(SHAPE_)?REPRESENTATION_RELATIONSHIP$/.test(x?.t ?? "") &&
            x.a.length > 3
        );
      if (!rel) continue;
      let [, , a, b] = rel.a,
        m = null;
      const w = l.find(
          (x) => x.t === "REPRESENTATION_RELATIONSHIP_WITH_TRANSFORMATION"
        ),
        T = w && get(w.a[0]);
      if (T?.t === "ITEM_DEFINED_TRANSFORMATION") {
        m = mul(M(axes(T.a[3])), inverse(M(axes(T.a[2]))));
        const u = usage.get(id);
        if (u?.shape !== undefined && u.shape === b.ref && u.shape !== a.ref) {
          [a, b] = [b, a];
          m = inverse(m);
        }
        push(kids, b.ref, { to: a.ref, m });
        child.add(a.ref);
      } else {
        // the same thing said twice: whichever of them holds the solids belongs to the other
        push(kids, a.ref, { to: b.ref, m: null });
        push(kids, b.ref, { to: a.ref, m: null });
      }
    }
    const parts = [],
      used = new Set();
    function walk(id, m, name, on) {
      if (on.has(id) || on.size > 40) return;
      on = new Set([...on, id]);
      const rep = [E.get(id)].flat().find((x) => isRep.test(x?.t ?? ""));
      if (!rep) return;
      name = names.get(id) ?? name;
      const ghost = (rep.a[1] ?? []).filter((x) => x?.ref !== undefined);
      for (const it of ghost) {
        const t = kind(it) ?? "";
        if (SOLID.test(t)) {
          used.add(it.ref);
          parts.push({ ...place(solid(it), m), name: solid(it).name || name });
        } else if (t === "MAPPED_ITEM") {
          const [, src, to] = get(it).a,
            [o, rep2] = get(src).a,
            k =
              kind(to) === "AXIS2_PLACEMENT_3D"
                ? mul(M(axes(to)), inverse(M(axes(o))))
                : null;
          walk(rep2.ref, k ? (m ? mul(m, k) : k) : m, name, on);
          child.add(rep2.ref);
        }
      }
      for (const k of kids.get(id) ?? [])
        walk(k.to, k.m ? (m ? mul(m, k.m) : k.m) : m, name, on);
    }
    const place = (S, m) =>
      m
        ? { ...S, skin: Cut.put(S.skin, m), faces: Shape.moved(S.faces, m) }
        : S;
    const mapped = new Set();
    for (const [, e] of E)
      if (e?.t === "REPRESENTATION_MAP") mapped.add(e.a[1].ref);
    const roots = [...E.keys()].filter((id) =>
      [E.get(id)].flat().some((x) => isRep.test(x?.t ?? ""))
    );
    const seen = new Set(),
      family = (id, s = new Set()) => {
        if (s.has(id)) return s;
        s.add(id);
        for (const k of kids.get(id) ?? []) if (!k.m) family(k.to, s);
        return s;
      };
    for (const id of roots) {
      if (seen.has(id)) continue;
      const f = family(id);
      f.forEach((x) => seen.add(x));
      if ([...f].some((x) => child.has(x) || mapped.has(x))) continue;
      walk(
        names.has(id) ? id : ([...f].find((x) => names.has(x)) ?? id),
        null,
        "",
        new Set()
      );
    }
    // solids that no shape mentions
    for (const [id, e] of E)
      if (SOLID.test(e?.t ?? "") && !used.has(id))
        parts.push({ ...solid({ ref: id }) });
    if (!parts.length) notes.add("there is no solid in this file");
    return { parts: parts.filter((p) => p.skin.length), notes: [...notes] };
  }

  // ================================================================ triangles
  /** the smallest and the other directions of a symmetric 3 by 3 matrix, by Jacobi's turns */
  function directions(A) {
    A = A.map((r) => [...r]);
    const V = [
      [1, 0, 0],
      [0, 1, 0],
      [0, 0, 1],
    ];
    for (let s = 0; s < 40; s++) {
      let [i, j] = [0, 1];
      for (const [a, b] of [
        [0, 2],
        [1, 2],
      ])
        if (abs(A[a][b]) > abs(A[i][j])) [i, j] = [a, b];
      if (abs(A[i][j]) < 1e-15) break;
      const t = 0.5 * atan2(2 * A[i][j], A[i][i] - A[j][j]),
        c = cos(t),
        d = sin(t);
      for (let k = 0; k < 3; k++)
        [A[k][i], A[k][j]] = [
          c * A[k][i] + d * A[k][j],
          c * A[k][j] - d * A[k][i],
        ];
      for (let k = 0; k < 3; k++)
        [A[i][k], A[j][k]] = [
          c * A[i][k] + d * A[j][k],
          c * A[j][k] - d * A[i][k],
        ];
      for (let k = 0; k < 3; k++)
        [V[k][i], V[k][j]] = [
          c * V[k][i] + d * V[k][j],
          c * V[k][j] - d * V[k][i],
        ];
    }
    return [0, 1, 2]
      .map((k) => ({ l: A[k][k], v: [V[0][k], V[1][k], V[2][k]] }))
      .sort((a, b) => a.l - b.l);
  }
  /**
   * a solid from bare triangles [[a, b, c], …]. Triangles in one plane make a flat face. Strips that
   * bend evenly, all square to one direction, make a round one: its axis is where their arrows have no part.
   */
  function skinOf(T, name = "") {
    let big = 0;
    for (const t of T)
      for (const p of t) for (const x of p) big = max(big, abs(x));
    const e = max(1e-5, big * 1e-6),
      ids = new Map(),
      V = [],
      // corners nearer than e are the same: looked for in this box and the ones beside it
      vertex = (p) => {
        const c = p.map((x) => round(x / e)),
          known = ids.get(c.join());
        if (known !== undefined) return known;
        for (let i = -1; i < 2; i++)
          for (let j = -1; j < 2; j++)
            for (let k = -1; k < 2; k++) {
              const h = ids.get(`${c[0] + i},${c[1] + j},${c[2] + k}`);
              if (h !== undefined) return h;
            }
        ids.set(c.join(), V.length);
        V.push(p);
        return V.length - 1;
      };
    let tris = [];
    for (const t of T) {
      const v = t.map(vertex);
      if (v[0] === v[1] || v[1] === v[2] || v[2] === v[0]) continue;
      const w = Cut.plane(v.map((i) => V[i]));
      if (w) tris.push({ v, w });
    }
    const side = new Map();
    let open = 0;
    const sides = (f) =>
      tris.forEach((t, i) => {
        for (let k = 0; k < 3; k++) f(i, t.v[k], t.v[(k + 1) % 3]);
      });
    sides((i, a, b) => {
      const k = a < b ? `${a},${b}` : `${b},${a}`;
      side.has(k) ? side.get(k).push(i) : side.set(k, [i]);
    });
    for (const l of side.values()) if (l.length !== 2) open++;
    // inside out? then the signed volume is below nothing
    let vol = 0;
    for (const { v } of tris) vol += dot(V[v[0]], cross(V[v[1]], V[v[2]]));
    if (vol < 0)
      tris = tris.map(({ v, w }) => ({
        v: [...v].reverse(),
        w: w.map((x) => -x),
      }));
    const size = tris.map(
        ({ v }) =>
          hypot(...cross(sub(V[v[1]], V[v[0]]), sub(V[v[2]], V[v[0]]))) / 2
      ),
      join = (n) => {
        const up = Array.from({ length: n }, (_, i) => i),
          find = (i) => {
            while (up[i] !== i) i = up[i] = up[up[i]];
            return i;
          };
        return { find, tie: (a, b) => (up[find(a)] = find(b)) };
      },
      flat = join(tris.length);
    for (const l of side.values())
      if (l.length === 2 && dot(tris[l[0]].w, tris[l[1]].w) > 1 - 2e-7)
        flat.tie(l[0], l[1]);
    const strip = new Map();
    tris.forEach((_, i) => {
      const r = flat.find(i);
      if (!strip.has(r)) strip.set(r, { a: 0, n: tris[r].w, t: [] });
      strip.get(r).a += size[i];
      strip.get(r).t.push(i);
    });
    const bend = join(tris.length);
    for (const l of side.values()) {
      if (l.length !== 2) continue;
      const [a, b] = l.map(flat.find);
      if (a === b || dot(tris[a].w, tris[b].w) < 0.81) continue;
      const k = strip.get(a).a / strip.get(b).a;
      if (k < 4 && k > 0.25) bend.tie(a, b);
    }
    const groups = new Map();
    for (const [r, s] of strip) {
      const g = bend.find(r);
      groups.has(g) ? groups.get(g).push(s) : groups.set(g, [s]);
    }
    const faces = [],
      face = new Int32Array(tris.length),
      smooth = [];
    for (const g of groups.values()) {
      let F = null;
      if (g.length >= 5) {
        const A = [0, 1, 2].map((i) =>
            [0, 1, 2].map((j) =>
              g.reduce((s, x) => s + x.a * x.n[i] * x.n[j], 0)
            )
          ),
          d = directions(A),
          all = d[0].l + d[1].l + d[2].l;
        if (d[0].l < 1e-4 * all) {
          const z = unit(d[0].v),
            x = Shape.across(z),
            y = cross(z, x),
            P = [
              ...new Set(g.flatMap((s) => s.t.flatMap((i) => tris[i].v))),
            ].map((i) => V[i]),
            U = P.map((p) => [dot(p, x), dot(p, y), dot(p, z)]);
          // the circle through them: |p|² = 2a·p + c, by least squares
          const m = U.reduce(
            (s, u) => [s[0] + u[0] / U.length, s[1] + u[1] / U.length],
            [0, 0]
          );
          let [xx, xy, yy, xr, yr, rr] = [0, 0, 0, 0, 0, 0];
          for (const u of U) {
            const a = u[0] - m[0],
              b = u[1] - m[1],
              r = a * a + b * b;
            (xx += a * a),
              (xy += a * b),
              (yy += b * b),
              (xr += a * r),
              (yr += b * r),
              (rr += r);
          }
          const D = 2 * (xx * yy - xy * xy);
          if (abs(D) > 1e-12 * rr * rr) {
            const a = (xr * yy - yr * xy) / D,
              b = (yr * xx - xr * xy) / D,
              r = sqrt(rr / U.length + a * a + b * b),
              off = max(
                ...U.map((u) =>
                  abs(hypot(u[0] - m[0] - a, u[1] - m[1] - b) - r)
                )
              );
            if (off < 0.01 * r + 2 * e) {
              const h = U.map((u) => u[2]),
                lo = min(...h),
                c = [m[0] + a, m[1] + b],
                s = g[0],
                p = V[tris[s.t[0]].v[0]];
              F = {
                kind: "round",
                r,
                n: z,
                o: [0, 1, 2].map((k) => c[0] * x[k] + c[1] * y[k] + lo * z[k]),
                h: max(...h) - lo,
                out:
                  (dot(p, x) - c[0]) * dot(s.n, x) +
                    (dot(p, y) - c[1]) * dot(s.n, y) >
                  0,
              };
            }
          }
        }
        F ??= { kind: "free" };
      }
      if (F) {
        for (const s of g) for (const i of s.t) face[i] = faces.length;
        smooth[faces.length] = true;
        faces.push({ name: `f${faces.length}`, ...F });
      } else
        for (const s of g) {
          const c = [0, 0, 0];
          for (const i of s.t)
            for (const v of tris[i].v)
              V[v].forEach((x, k) => (c[k] += (x * size[i]) / 3 / (s.a || 1)));
          for (const i of s.t) face[i] = faces.length;
          faces.push({
            name: `f${faces.length}`,
            kind: "flat",
            o: c,
            n: s.n.slice(0, 3),
          });
        }
    }
    // arrows at the corners of round faces: the mean of those about it that are of the same face
    const mean = new Map();
    tris.forEach((t, i) => {
      if (smooth[face[i]])
        for (const v of t.v) {
          const k = `${v}/${face[i]}`,
            m = mean.get(k) ?? [0, 0, 0];
          mean.set(k, add(m, t.w, size[i] || 1e-12));
        }
    });
    return {
      name,
      faces,
      open,
      skin: tris.map((t, i) => {
        const n = [t.w[0], t.w[1], t.w[2]];
        return {
          p: t.v.map((v) => V[v]),
          n: t.v.map((v) => {
            if (!smooth[face[i]]) return n;
            const m = unit(mean.get(`${v}/${face[i]}`));
            return dot(m, n) > 0.5 ? m : n;
          }),
          w: t.w,
          f: face[i],
        };
      }),
    };
  }
  function stl(b) {
    const d = new DataView(b.buffer, b.byteOffset, b.byteLength),
      n = b.length >= 84 ? d.getUint32(80, true) : 0;
    if (n && 84 + 50 * n <= b.length && 84 + 50 * n + 200 > b.length)
      return [
        {
          T: Array.from({ length: n }, (_, i) =>
            [0, 1, 2].map((k) =>
              [0, 1, 2].map((j) =>
                d.getFloat32(84 + 50 * i + 12 + 12 * k + 4 * j, true)
              )
            )
          ),
        },
      ];
    const text = new TextDecoder().decode(b),
      out = [];
    for (const s of text.split(/\bendsolid\b[^\n]*/)) {
      const v = [...s.matchAll(/vertex\s+(\S+)\s+(\S+)\s+(\S+)/g)].map((m) => [
          +m[1],
          +m[2],
          +m[3],
        ]),
        T = [];
      for (let i = 0; i + 2 < v.length; i += 3)
        T.push([v[i], v[i + 1], v[i + 2]]);
      if (T.length)
        out.push({ T, name: s.match(/solid\s+([^\n]+)/)?.[1].trim() });
    }
    if (!out.length) throw new Error("this STL file holds no triangles");
    return out;
  }
  function obj(text) {
    const V = [],
      out = [];
    let now = null;
    for (const line of text.replace(/\\\r?\n/g, " ").split(/\r?\n/)) {
      const [k, ...a] = line.trim().split(/\s+/);
      if (k === "v") V.push(a.slice(0, 3).map(Number));
      else if (k === "o" || k === "g") now = { T: [], name: a.join(" ") };
      else if (k === "f") {
        now ??= { T: [] };
        if (!out.includes(now)) out.push(now);
        const v = a.map((s) => {
          const i = parseInt(s);
          return V[i < 0 ? V.length + i : i - 1];
        });
        if (v.some((p) => !p))
          throw new Error(
            "a face of this OBJ file names a corner that is not there"
          );
        for (let i = 1; i + 1 < v.length; i++)
          now.T.push([v[0], v[i], v[i + 1]]);
      }
    }
    if (!out.length) throw new Error("this OBJ file holds no faces");
    return out;
  }
  /** the files in a zip, by its list at the end */
  async function unzip(b) {
    const d = new DataView(b.buffer, b.byteOffset, b.byteLength),
      out = new Map();
    let e = b.length - 22;
    while (e >= 0 && d.getUint32(e, true) !== 0x06054b50) e--;
    if (e < 0) throw new Error("this file is not a whole zip");
    let at = d.getUint32(e + 16, true);
    for (let i = d.getUint16(e + 10, true); i--; ) {
      const how = d.getUint16(at + 10, true),
        size = d.getUint32(at + 20, true),
        [n, x, c] = [28, 30, 32].map((k) => d.getUint16(at + k, true)),
        from = d.getUint32(at + 42, true),
        name = new TextDecoder().decode(b.subarray(at + 46, at + 46 + n)),
        head =
          from +
          30 +
          d.getUint16(from + 26, true) +
          d.getUint16(from + 28, true),
        raw = b.subarray(head, head + size);
      out.set(name, async () =>
        how === 0
          ? raw
          : new Uint8Array(
              await new Response(
                new Blob([raw])
                  .stream()
                  .pipeThrough(new DecompressionStream("deflate-raw"))
              ).arrayBuffer()
            )
      );
      at += 46 + n + x + c;
    }
    return out;
  }
  async function threeMF(b) {
    const Z = await unzip(b),
      out = [],
      text = async (n) => new TextDecoder().decode(await Z.get(n)()),
      model = [...Z.keys()].filter((n) => /\.model$/i.test(n));
    if (!model.length) throw new Error("this 3MF file holds no model");
    // read by its tags alone, which is all that is needed here
    const attr = (s, k) => s.match(new RegExp(`\\b${k}="([^"]*)"`))?.[1],
      UNIT = {
        micron: 1e-3,
        millimeter: 1,
        centimeter: 10,
        inch: 25.4,
        foot: 304.8,
        meter: 1000,
      },
      things = new Map();
    let build = null,
      k = 1;
    for (const f of model) {
      const x = await text(f);
      if (/<build\b/.test(x))
        k =
          UNIT[
            attr(x.match(/<model\b[^>]*>/)?.[0] ?? "", "unit") ?? "millimeter"
          ] ?? 1;
      for (const m of x.matchAll(/<object\b([^>]*)>([\s\S]*?)<\/object>/g)) {
        const V = [...m[2].matchAll(/<vertex\b([^>]*)>/g)].map((v) =>
            ["x", "y", "z"].map((c) => +attr(v[1], c))
          ),
          T = [...m[2].matchAll(/<triangle\b([^>]*)>/g)].map((t) =>
            ["v1", "v2", "v3"].map((c) => V[+attr(t[1], c)])
          ),
          C = [...m[2].matchAll(/<component\b([^>]*)>/g)].map((c) => ({
            id: attr(c[1], "objectid"),
            path: attr(c[1], "p:path")?.slice(1) ?? f,
            m: attr(c[1], "transform"),
          }));
        things.set(`${f}#${attr(m[1], "id")}`, {
          T,
          C,
          name: attr(m[1], "name"),
        });
      }
      const b0 = x.match(/<build\b[^>]*>([\s\S]*?)<\/build>/);
      if (b0)
        build = [...b0[1].matchAll(/<item\b([^>]*)>/g)].map((i) => ({
          id: attr(i[1], "objectid"),
          path: attr(i[1], "p:path")?.slice(1) ?? f,
          m: attr(i[1], "transform"),
        }));
    }
    const move = (s) => {
        if (!s) return (p) => p;
        const a = s.trim().split(/\s+/).map(Number);
        return (p) =>
          [0, 1, 2].map(
            (i) => p[0] * a[i] + p[1] * a[3 + i] + p[2] * a[6 + i] + a[9 + i]
          );
      },
      walk = (o, f, deep = 0) => {
        const t = things.get(`${o.path}#${o.id}`),
          g = move(o.m),
          h = (p) => f(g(p));
        if (!t || deep > 12) return;
        if (t.T.length)
          out.push({
            T: t.T.map((x) => x.map((p) => h(p).map((c) => c * k))),
            name: t.name,
          });
        for (const c of t.C) walk(c, h, deep + 1);
      };
    (build ?? []).forEach((o) => walk(o, (p) => p));
    if (!out.length) throw new Error("this 3MF file holds no triangles");
    return out;
  }

  // ================================================================ in and out
  const KINDS = ".step,.stp,.stl,.obj,.3mf";
  async function read(name, bytes) {
    const b = bytes instanceof Uint8Array ? bytes : new Uint8Array(bytes),
      end = name.split(".").pop().toLowerCase(),
      plain = name.replace(/\.[^.]*$/, "");
    if (end === "step" || end === "stp") {
      const r = step(new TextDecoder("latin1").decode(b));
      r.parts.forEach(
        (p, i) =>
          (p.name =
            p.name || (r.parts.length > 1 ? `${plain} ${i + 1}` : plain))
      );
      return r;
    }
    let l;
    if (end === "stl") l = stl(b);
    else if (end === "obj") l = obj(new TextDecoder().decode(b));
    else if (end === "3mf") l = await threeMF(b);
    else
      throw new Error(
        `.${end} files cannot be opened. Save it as STEP (.step), which every CAD program can, or as STL, OBJ or 3MF.`
      );
    const notes = [],
      parts = l
        .filter((o) => o.T.length)
        .map((o, i) => {
          const s = skinOf(
            o.T,
            o.name || (l.length > 1 ? `${plain} ${i + 1}` : plain)
          );
          if (s.open)
            notes.push(
              `${s.name}: its skin has ${s.open} open or doubled sides, so its weight may be wrong`
            );
          return s;
        });
    if (end !== "3mf")
      notes.push(
        "this kind of file does not say its unit: it is read as millimetres"
      );
    return { parts, notes, unitless: end !== "3mf" };
  }
  /** solids [{ skin, m }] as an STL file */
  function write(list) {
    const T = list.flatMap(({ skin, m }) =>
        Cut.heal(m ? Cut.put(skin, m) : skin).map((t) => [
          Cut.plane(t) ?? [0, 0, 0],
          ...t,
        ])
      ),
      b = new Uint8Array(84 + 50 * T.length),
      d = new DataView(b.buffer);
    d.setUint32(80, T.length, true);
    T.forEach((t, i) =>
      t.forEach((v, k) => {
        for (let j = 0; j < 3; j++)
          d.setFloat32(84 + 50 * i + 12 * k + 4 * j, v[j], true);
      })
    );
    return b;
  }
  return { read, write, step, skinOf, directions, KINDS };
})();
if (typeof module !== "undefined") module.exports = Files;
