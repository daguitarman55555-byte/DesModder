/*
 * A machine: parts with their places, and what joins them.
 *
 * Parts are put together by their faces. A pin that comes near a hole of its size jumps into line with
 * it, flat faces lie flush, gears of one size of tooth mesh; and the joint such a fit would make in steel
 * is made with it. A machine is written down as a recipe, plain enough to be typed by hand.
 */
const Machine = (() => {
  const { abs, hypot, PI, min, max, sin, cos, round, acos, sqrt } = Math,
    { sub, dot, cross, unit } = Cut,
    add = (a, b, k = 1) => [a[0] + k * b[0], a[1] + k * b[1], a[2] + k * b[2]];

  // density in kg/m³, how well it grips the floor, its colour [red, green, blue, metal, rough]
  const STUFF = {
    steel: { rho: 7850, mu: 0.45, c: [0.78, 0.79, 0.82, 0.95, 0.28] },
    iron: { rho: 7200, mu: 0.4, c: [0.33, 0.35, 0.38, 0.55, 0.55] },
    aluminium: { rho: 2700, mu: 0.45, c: [0.72, 0.74, 0.77, 0.75, 0.45] },
    brass: { rho: 8500, mu: 0.35, c: [0.85, 0.66, 0.3, 0.9, 0.3] },
    bronze: { rho: 8800, mu: 0.35, c: [0.8, 0.52, 0.26, 0.9, 0.35] },
    copper: { rho: 8960, mu: 0.4, c: [0.85, 0.45, 0.3, 0.9, 0.35] },
    titanium: { rho: 4510, mu: 0.4, c: [0.6, 0.59, 0.6, 0.8, 0.4] },
    plastic: { rho: 1050, mu: 0.4, c: [0.13, 0.36, 0.68, 0, 0.4] },
    nylon: { rho: 1140, mu: 0.3, c: [0.9, 0.9, 0.86, 0, 0.45] },
    acrylic: { rho: 1180, mu: 0.4, c: [0.62, 0.8, 0.88, 0, 0.08], alpha: 0.35 },
    wood: { rho: 650, mu: 0.5, c: [0.72, 0.52, 0.32, 0, 0.75] },
    rubber: { rho: 1150, mu: 0.95, c: [0.06, 0.06, 0.065, 0, 0.9] },
    gold: { rho: 19300, mu: 0.4, c: [0.9, 0.72, 0.3, 0.95, 0.2] },
    silver: { rho: 10490, mu: 0.4, c: [0.88, 0.88, 0.86, 0.95, 0.16] },
    "rusty iron": { rho: 7200, mu: 0.6, c: [0.46, 0.27, 0.17, 0.3, 0.8] },
    oak: { rho: 720, mu: 0.5, c: [0.6, 0.42, 0.26, 0, 0.7] },
    pine: { rho: 510, mu: 0.5, c: [0.82, 0.66, 0.44, 0, 0.7] },
    concrete: { rho: 2400, mu: 0.7, c: [0.63, 0.62, 0.6, 0, 0.9] },
    brick: { rho: 1900, mu: 0.65, c: [0.62, 0.32, 0.24, 0, 0.9] },
    glass: { rho: 2500, mu: 0.4, c: [0.75, 0.88, 0.86, 0, 0.05], alpha: 0.22 },
  };
  /*
   * The same materials as light meets them: [red, green, blue, metal, rough, grain]. The colour is
   * linear light: for a metal what it mirrors head-on, for the rest what it scatters. The grains
   * are made in scene.js: 1 machined, 2 cast, 3 wood, 4 concrete, 5 brick, 6 rubber, 7 rust, 8 moulded.
   */
  const REAL = {
    steel: [0.56, 0.57, 0.58, 1, 0.3, 1],
    iron: [0.3, 0.3, 0.31, 1, 0.6, 2],
    aluminium: [0.91, 0.92, 0.92, 1, 0.36, 1],
    brass: [0.89, 0.72, 0.38, 1, 0.27, 1],
    bronze: [0.71, 0.45, 0.25, 1, 0.34, 1],
    copper: [0.95, 0.64, 0.54, 1, 0.27, 1],
    titanium: [0.54, 0.5, 0.45, 1, 0.4, 1],
    plastic: [0.02, 0.12, 0.42, 0, 0.3, 8],
    nylon: [0.78, 0.77, 0.71, 0, 0.42, 8],
    acrylic: [0.4, 0.62, 0.72, 0, 0.07, 0],
    wood: [0.45, 0.25, 0.11, 0, 0.6, 3],
    rubber: [0.018, 0.018, 0.02, 0, 0.75, 6],
    gold: [1, 0.77, 0.34, 1, 0.2, 1],
    silver: [0.97, 0.96, 0.92, 1, 0.17, 1],
    "rusty iron": [0.3, 0.3, 0.31, 1, 0.55, 7],
    oak: [0.38, 0.2, 0.085, 0, 0.6, 3],
    pine: [0.62, 0.41, 0.2, 0, 0.65, 3],
    concrete: [0.36, 0.35, 0.33, 0, 0.9, 4],
    brick: [0.38, 0.11, 0.06, 0, 0.9, 5],
    glass: [0.55, 0.72, 0.68, 0, 0.05, 0],
  };
  const turned = new WeakMap();
  /** the axis a part was turned about on a lathe, if its largest outside is round: [axis, a point on it] */
  function lathe(S) {
    if (!turned.has(S)) {
      let best = null,
        most = 0;
      for (const f of S.faces ?? [])
        if (f.kind === "round" && f.out && f.r * (f.h ?? 0) > most)
          (most = f.r * f.h), (best = f);
      const d = S.box ? hypot(...[0, 1, 2].map((k) => S.box[k + 3] - S.box[k])) : 1e9; // prettier-ignore
      turned.set(S, best && best.r > 0.12 * d ? [best.n, best.o] : null);
    }
    return turned.get(S);
  }
  const JOINTS = {
    weld: "Fixed",
    hinge: "Turns",
    slide: "Slides",
    both: "Turns and slides",
    ball: "Ball",
    gears: "Gears",
    belt: "Belt",
  };

  // ---------------------------------------------------------------- a part's solid, weight and contact points
  const kept = new WeakMap();
  /** what a part's steps make: kept until a step, a size or the material changes */
  function solid(p) {
    // steps are never changed in place: a changed list is a new list
    const say = JSON.stringify([p.names, p.stuff]);
    if (!kept.has(p.steps)) kept.set(p.steps, new Map());
    const mine = kept.get(p.steps),
      had = mine.get(say);
    if (had) return had;
    const S = Shape.make(p),
      w = Cut.weigh(S.skin),
      rho = (STUFF[p.stuff] ?? STUFF.steel).rho,
      o = {
        ...S,
        V: w.V,
        mass: w.V * 1e-9 * rho,
        c: w.c,
        I: w.I.map((x) => x * 1e-15 * rho),
        mesh: Cut.mesh(S.skin),
        box: S.skin.length ? Cut.boxes(S.skin) : null,
        touch: touch(S),
      };
    if (S.skin.length) {
      const b = [Infinity, Infinity, Infinity, -Infinity, -Infinity, -Infinity];
      for (const q of S.skin)
        for (const v of q.p)
          for (let k = 0; k < 3; k++) {
            b[k] = min(b[k], v[k]);
            b[k + 3] = max(b[k + 3], v[k]);
          }
      o.box = b;
    }
    if (mine.size > 40) mine.delete(mine.keys().next().value);
    mine.set(say, o);
    return o;
  }
  /** where it can stand on a floor: the rims of its round outside, and its outermost corners */
  function touch(S) {
    const rims = [],
      out = [],
      P = [];
    for (const q of S.skin) for (const v of q.p) P.push(v);
    if (!P.length) return out;
    S.faces.forEach((f) => {
      if (f.kind !== "round" || !f.out || !(f.h > 0) || f.r < 2) return;
      // a rim counts only if nothing of the part reaches further out all round it
      const far = max(
        ...P.map((v) => {
          const d = sub(v, f.o),
            h = dot(d, f.n);
          return h > -0.5 && h < f.h + 0.5 ? hypot(...add(d, f.n, -h)) : 0;
        })
      );
      if (far > f.r * 1.012) return;
      rims.push(f);
      for (const h of [0, f.h])
        out.push({ o: add(f.o, f.n, h), n: f.n, r: f.r });
    });
    const seen = new Set();
    for (let i = 0; i < 90; i++) {
      const z = 1 - (2 * i + 1) / 90,
        a = i * 2.399963,
        r = sqrt(1 - z * z),
        w = [r * cos(a), r * sin(a), z];
      let best = 0,
        b = -Infinity;
      for (let k = 0; k < P.length; k++) {
        const d = dot(P[k], w);
        if (d > b) (b = d), (best = k);
      }
      const v = P[best],
        on = rims.some((f) => {
          const d = sub(v, f.o),
            h = dot(d, f.n);
          return (
            h > -0.1 && h < f.h + 0.1 && hypot(...add(d, f.n, -h)) > f.r * 0.98
          );
        }),
        k = v.map((x) => round(x * 100)).join();
      if (on || seen.has(k)) continue;
      seen.add(k);
      out.push({ o: v });
    }
    return out;
  }
  const faces = (p) => Shape.moved(solid(p).faces, p.m);
  const box = (p) => {
    const b = solid(p).box;
    if (!b) return null;
    const o = [Infinity, Infinity, Infinity, -Infinity, -Infinity, -Infinity];
    for (let i = 0; i < 8; i++) {
      const v = Mat.at(p.m, [
        b[i & 1 ? 3 : 0],
        b[i & 2 ? 4 : 1],
        b[i & 4 ? 5 : 2],
      ]);
      for (let k = 0; k < 3; k++) {
        o[k] = min(o[k], v[k]);
        o[k + 3] = max(o[k + 3], v[k]);
      }
    }
    return o;
  };
  const apart = (a, b, e = 0) =>
    !a ||
    !b ||
    [0, 1, 2].some((k) => a[k] > b[k + 3] + e || b[k] > a[k + 3] + e);

  // ---------------------------------------------------------------- faces that fit
  const par = (a, b) => dot(a, b),
    line = (f, g) => {
      // from g's axis to f's axis, square to g
      const d = sub(f.o, g.o);
      return add(d, g.n, -dot(d, g.n));
    },
    lap = (f, g) => {
      const s = dot(f.n, g.n) < 0 ? -1 : 1,
        a = dot(sub(f.o, g.o), g.n),
        b = a + s * f.h;
      return min(max(a, b), g.h) - max(min(a, b), 0);
    };
  /** a pin and the hole it is made for */
  const fits = (f, g) => {
    if (f.kind !== "round" || g.kind !== "round" || f.out === g.out)
      return false;
    const [pin, hole] = f.out ? [f, g] : [g, f];
    return hole.r - pin.r > -0.02 && hole.r - pin.r <= 0.35 + 0.03 * pin.r;
  };
  const mesh = (f, g) =>
    f.kind === "gear" &&
    g.kind === "gear" &&
    abs(f.m - g.m) < 1e-6 &&
    (f.out || g.out);
  const apartBy = (f, g) => (f.out === g.out ? f.r + g.r : abs(f.r - g.r));
  /** turns teeth into gaps: how far f is to be turned about its own axis */
  function phase(f, g) {
    const u = unit(line(f, g)), // from g to f
      ang = (h, w) => {
        const x = Shape.across(h.n),
          X = h.x ?? x;
        return Math.atan2(dot(cross(X, w), h.n), dot(X, w)) - 0;
      },
      inner = f.out !== g.out,
      s = dot(f.n, g.n) < 0 ? -1 : 1;
    // places in tooth steps, seen where they touch; a tooth of f must lie on a gap of g
    const pf =
        (ang(f, inner && f.out ? u : u.map((x) => -x)) - (f.turn ?? 0)) /
        ((2 * PI) / f.z),
      pg = (ang(g, inner && f.out ? u : u) - (g.turn ?? 0)) / ((2 * PI) / g.z),
      want = inner ? s * pg : 0.5 - s * pg,
      d = pf - want;
    return (d - round(d)) * ((2 * PI) / f.z);
  }
  /**
   * Near fits of part p with the others: the best move that makes one, or null. { m: what p is moved by,
   * f, g: the faces, q: the other part, kind: "pin" | "flat" | "gear" }
   */
  function snap(p, others, reach = 6) {
    const F = faces(p),
      list = [];
    const B = box(p);
    for (const q of others) {
      if (q === p || apart(B, box(q), reach * 2)) continue;
      for (const g of faces(q))
        for (const f of F) {
          if (fits(f, g)) {
            const c = par(f.n, g.n);
            if (abs(c) < 0.94) continue;
            const T = Mat.bring(
                f.n,
                g.n.map((x) => x * Math.sign(c)),
                add(f.o, f.n, f.h / 2)
              ),
              f2 = Shape.moved([f], T)[0],
              d = line(f2, g),
              l = hypot(...d);
            if (l > reach || lap(f2, g) < -reach) continue;
            list.push({
              kind: "pin",
              q,
              f,
              g,
              l: l - reach,
              m: Mat.mul(Mat.move(...d.map((x) => -x)), T),
            });
          } else if (mesh(f, g)) {
            if (abs(par(f.n, g.n)) < 0.999) continue;
            const d = line(f, g),
              l = hypot(...d),
              want = apartBy(f, g);
            if (l < 1e-6 || abs(l - want) > reach || lap(f, g) < 0.5) continue;
            list.push({
              kind: "gear",
              q,
              f,
              g,
              l: abs(l - want) - reach / 2,
              m: Mat.move(...d.map((x) => x * (want / l - 1))),
            });
          } else if (f.kind === "flat" && g.kind === "flat") {
            const c = par(f.n, g.n);
            if (c > -0.995) continue;
            const T = Mat.bring(
                f.n,
                g.n.map((x) => -x),
                f.o
              ),
              l = dot(sub(f.o, g.o), g.n);
            if (abs(l) > reach || !over(p, f, q, g)) continue;
            list.push({
              kind: "flat",
              q,
              f,
              g,
              l: abs(l),
              m: Mat.mul(Mat.move(...g.n.map((x) => -x * l)), T),
            });
          }
        }
    }
    if (!list.length) return null;
    list.sort((a, b) => a.l - b.l);
    const best = list[0];
    // a pin in line may also lie flush, a flat face may also line up with a hole
    if (best.kind !== "gear") {
      let more = null;
      for (const o of list) {
        if (o.kind !== "flat" || o === best) continue;
        const c = abs(dot(o.g.n, best.g.n)),
          fine = best.kind === "pin" ? c > 0.999 : c < 0.01;
        if (fine && (!more || o.l < more.l)) more = o;
      }
      if (more) {
        const f = Shape.moved([more.f], best.m)[0],
          l = dot(sub(f.o, more.g.o), more.g.n);
        if (abs(l) <= reach)
          best.m = Mat.mul(Mat.move(...more.g.n.map((x) => -x * l)), best.m);
      }
    }
    return best;
  }
  /**
   * How the part p moves so that its face f meets g of another part, wherever both are: a pin or a hole
   * comes into line, middle on middle; flat faces lie flush; gears stand side by side with their teeth in mesh.
   */
  function meet(f, g) {
    const mid = (h) => add(h.o, h.n, (h.h ?? 0) / 2),
      s = dot(f.n, g.n) < 0 ? -1 : 1;
    if (f.kind === "flat" && g.kind === "flat") {
      // already face to face: only the gap closes, and what was lined up stays so
      const l = dot(sub(f.o, g.o), g.n);
      if (dot(f.n, g.n) < -0.9999 && !f.beside)
        return Mat.move(...g.n.map((x) => -x * l));
      const at = f.c ?? f.o,
        to = g.c ?? g.o;
      return Mat.mul(
        Mat.move(...sub(to, at)),
        Mat.bring(
          f.n,
          g.n.map((x) => -x),
          at
        )
      );
    }
    if (!f.n || !g.n || f.kind === "flat" || g.kind === "flat") return null;
    const T = Mat.bring(
        f.n,
        g.n.map((x) => x * s),
        mid(f)
      ),
      a = Shape.moved([f], T)[0],
      d = sub(mid(a), mid(g));
    if (!mesh(f, g)) return Mat.mul(Mat.move(...d.map((x) => -x)), T);
    // beside it, on the side where it is now
    const h = dot(d, g.n),
      flat = add(d, g.n, -h),
      l = hypot(...flat),
      u = beside(l > 1e-3 ? flat.map((x) => x / l) : Shape.across(g.n), g.n),
      m = Mat.mul(Mat.move(...u.map((x, k) => x * apartBy(f, g) - d[k])), T),
      b = Shape.moved([f], m)[0];
    return Mat.mul(Mat.turn(b.n, phase(b, g), b.o), m);
  }
  /**
   * Which face of p goes to which of q, when those that were touched (names, or undefined) do not say it by
   * themselves. The one touched on q counts most: a hole asks for the pin of its size, teeth ask for teeth,
   * and on a flat face p stands with the side that already looks that way, so that it need not be turned over.
   */
  function pairOf(p, touchedP, q, touchedQ) {
    const F = faces(p),
      G = faces(q),
      f0 = F.find((x) => x.name === touchedP),
      g0 = G.find((x) => x.name === touchedQ),
      go = (f, g) => fits(f, g) || mesh(f, g),
      long = (f, g) => min(f.h ?? 0, g.h ?? 0) + (f.r ?? 0),
      // the longest and widest fit of a list
      best = (l) => l.sort((a, b) => long(...b) - long(...a))[0],
      flats = (r, l) => l.map((f) => ({ ...f, c: middle(r, f) })),
      // two flat faces, and whether they lie beside each other: then their middles meet
      two = (f, g) => {
        const [a, b] = [flats(p, [f])[0], flats(q, [g])[0]];
        a.beside = !over(p, f, q, g);
        // on something much larger there is no telling where: it goes to the place that was touched
        const x = Shape.across(g.n),
          y = cross(g.n, x),
          [s, l] = [reach(p, f, x, y), reach(q, g, x, y)];
        b.wide = l[2] - l[0] > 2 * (s[2] - s[0]) && l[3] - l[1] > 2 * (s[3] - s[1]); // prettier-ignore
        return [a, b];
      };
    if (f0 && g0 && go(f0, g0)) return [f0, g0];
    if (g0 && g0.kind !== "flat") {
      const l = best(F.filter((f) => go(f, g0)).map((f) => [f, g0]));
      if (l) return l;
    }
    if (g0?.kind === "flat") {
      if (f0?.kind === "flat" && dot(f0.n, g0.n) < -0.999) return two(f0, g0); // prettier-ignore
      const l = F.filter((f) => f.kind === "flat" && dot(f.n, g0.n) < -0.999);
      if (l.length) {
        // the outermost of them
        const o = l.sort((a, b) => dot(a.o, g0.n) - dot(b.o, g0.n))[0];
        return two(o, g0);
      }
    }
    if (f0 && f0.kind !== "flat") {
      const l = best(G.filter((g) => go(f0, g)).map((g) => [f0, g]));
      if (l) return l;
    }
    const any = best(
      F.flatMap((f) => G.filter((g) => go(f, g)).map((g) => [f, g]))
    );
    if (any) return any;
    if (f0 && g0) return [f0, g0].map((x, i) => (x.kind === "flat" ? flats(i ? q : p, [x])[0] : x)); // prettier-ignore
    return null;
  }
  /** the way along x, y or z that is nearest to u and square to n: two gears stand level or over each other */
  function beside(u, n) {
    let best = u,
      most = 0;
    for (let i = 0; i < 6; i++) {
      const w = [0, 0, 0];
      w[i % 3] = i < 3 ? 1 : -1;
      const c = dot(u, w);
      if (abs(dot(w, n)) < 1e-6 && c > most) (most = c), (best = w);
    }
    return best;
  }
  /**
   * Everything that hangs together moved, each thing as little as can be, until face f of one part meets
   * g of another and every joint there was still holds. How each part moves, by id; null when it cannot be.
   */
  function settle(d, a, f, b, g) {
    const flat = f.kind === "flat" && g.kind === "flat";
    if (!flat && !(f.kind === "round" && g.kind === "round")) return null;
    const lumps = [],
      lump = new Map(),
      of = (id) => {
        if (id == null) return null;
        if (lump.has(id)) return lump.get(id);
        const ids = stuck(d.joints, id),
          ps = ids.map((i) => d.parts.find((p) => p.id === i)),
          c = [0, 0, 0];
        ps.forEach((p) =>
          Mat.at(p.m, solid(p).c).forEach((x, k) => (c[k] += x / ps.length))
        );
        const L = { ids, c, m: Mat.id(), still: ps.some((p) => p.fixed) };
        for (const i of ids) lump.set(i, L);
        lumps.push(L);
        return L;
      },
      A = of(a),
      B = of(b),
      rows = [],
      teethOf = new Map(),
      used = new Set();
    if (A === B) return null;
    // all that is reached from the two by joints
    for (let i = 0; i < lumps.length; i++) {
      if (lumps[i].still) continue;
      for (const j of d.joints)
        if (
          !used.has(j) &&
          j.kind !== "weld" &&
          !j.off &&
          (lumps[i].ids.includes(j.a) || lumps[i].ids.includes(j.b))
        )
          used.add(j), of(j.a), of(j.b);
    }
    const free = lumps.filter((l) => !l.still),
      N = 6 * free.length,
      R = 50; // a turn by one radian counts as this many mm
    if (!N) return null;
    const p = (L, v) => (L ? Mat.at(L.m, v) : v),
      w = (L, v) => (L ? Mat.to(L.m, v) : v),
      // one line of the sum: how much each lump's going and turning changes it
      put = (list, off) => {
        const r = new Float64Array(N + 1);
        for (const [L, go, turn] of list) {
          const i = 6 * free.indexOf(L);
          if (i < 0) continue;
          for (let k = 0; k < 3; k++)
            (r[i + k] += go[k]), (r[i + 3 + k] += turn[k] / R);
        }
        r[N] = -off;
        rows.push(r);
      },
      at = (L, v) => (L ? sub(v, Mat.at(L.m, L.c)) : v),
      // points of two lumps kept together along n
      point = (L, v, M, u, n, k = 1) =>
        put(
          [
            [L, n.map((x) => x * k), cross(at(L, v), n).map((x) => x * k)],
            [M, n.map((x) => -x * k), cross(at(M, u), n).map((x) => -x * k)],
          ],
          dot(sub(v, u), n) * k
        ),
      // ways of two lumps kept parallel: what is left of it is x cross y
      way = (L, x, M, y, all) => {
        const c = cross(x, y);
        for (const n of all) {
          // d(x cross y).n for a turn of x, and of y
          const t = cross(x, cross(y, n)),
            s = cross(y, cross(n, x));
          put(
            [
              [L, [0, 0, 0], t.map((v) => v * R)],
              [M, [0, 0, 0], s.map((v) => v * R)],
            ],
            dot(c, n) * R
          );
        }
      },
      E = [
        [1, 0, 0],
        [0, 1, 0],
        [0, 0, 1],
      ],
      mid = (h) => (h.kind === "flat" ? (h.c ?? h.o) : add(h.o, h.n, h.h / 2)),
      same = dot(f.n, g.n) * (flat ? -1 : 1) < 0 ? -1 : 1;
    let off = Infinity;
    for (let turn = 0; turn < 160; turn++) {
      rows.length = 0;
      for (const j of used) {
        const [L, M] = [of(j.a), of(j.b)];
        if (j.kind === "gears") {
          // the middles go along; the place between them does not turn with either
          if (!teethOf.has(j))
            teethOf.set(
              j,
              toothed(
                d.parts.find((p) => p.id === j.a),
                d.parts.find((p) => p.id === j.b)
              )
            );
          const h = teethOf.get(j);
          if (!h) continue;
          const now = (L, f) => ({ ...f, o: p(L, f.o), n: w(L, f.n) }),
            { o, t } = pitch(now(L, h.g), now(M, h.f));
          put(
            [
              [L, t, cross(at(L, o), t)],
              [M, t.map((v) => -v), cross(at(M, o), t).map((v) => -v)],
            ],
            0
          );
          continue;
        }
        const n0 = unit(j.n ?? [0, 0, 1]),
          x = j.o && p(L, j.o),
          y = j.o && p(M, j.o),
          n = w(L, n0),
          s = Shape.across(n),
          q = [s, cross(n, s)];
        if (j.kind === "belt") {
          put(
            [
              [L, [0, 0, 0], n.map((v) => v * j.ra)],
              [M, [0, 0, 0], n.map((v) => -v * j.rb)],
            ],
            0
          );
          continue;
        }
        const slides = j.kind === "slide" || j.kind === "both";
        for (const k of slides ? q : E) point(L, x, M, y, k);
        if (j.kind === "slide")
          for (const k of [n0, ...[Shape.across(n0)]])
            way(L, w(L, k), M, w(M, k), E);
        else if (j.kind !== "ball") way(L, n, M, w(M, n0), q);
      }
      // the new fit
      const x = p(A, mid(f)),
        y = p(B, mid(g)),
        n = w(B, g.n),
        s = Shape.across(n),
        q = [s, cross(n, s)];
      if (flat) point(A, x, B, y, n);
      else for (const k of q) point(A, x, B, y, k);
      way(
        A,
        w(A, f.n).map((v) => v * same * (flat ? -1 : 1)),
        B,
        n,
        q
      );
      off = max(...rows.map((r) => abs(r[N])));
      // where along the pin: its middle, if nothing speaks against it
      if (turn < 100) {
        if (flat) for (const k of q) point(A, x, B, y, k, 0.02);
        else point(A, x, B, y, n, 0.02);
      } else if (off < 1e-7) break;
      const H = Array.from({ length: N }, (_, i) => {
        const h = new Float64Array(N + 1);
        for (const r of rows)
          if (r[i]) for (let k = 0; k <= N; k++) h[k] += r[i] * r[k];
        h[i] += off > 1 ? 1e-3 : 1e-9;
        return h;
      });
      for (let i = 0; i < N; i++)
        for (let k = i + 1; k < N; k++) {
          const c = H[k][i] / H[i][i];
          if (c) for (let l = i; l <= N; l++) H[k][l] -= c * H[i][l];
        }
      const z = new Float64Array(N);
      for (let i = N - 1; i >= 0; i--) {
        let v = H[i][N];
        for (let k = i + 1; k < N; k++) v -= H[i][k] * z[k];
        z[i] = v / H[i][i];
      }
      // never far in one go
      let big = 0;
      for (let i = 0; i < N; i += 6)
        big = max(big, hypot(z[i + 3], z[i + 4], z[i + 5]) / R);
      const k = big > 0.25 ? 0.25 / big : 1;
      free.forEach((L, i) => {
        const v = [0, 1, 2].map((h) => k * z[6 * i + h]),
          r = [3, 4, 5].map((h) => (k * z[6 * i + h]) / R),
          a = hypot(...r);
        if (a > 1e-14)
          L.m = Mat.mul(
            Mat.turn(
              r.map((h) => h / a),
              a,
              Mat.at(L.m, L.c)
            ),
            L.m
          );
        L.m = Mat.mul(Mat.move(...v), L.m);
      });
    }
    if (!(off < 1e-3)) return null;
    return new Map(free.flatMap((L) => L.ids.map((id) => [id, L.m])));
  }
  /** the middle of a flat face, by area */
  function middle(p, f) {
    const S = solid(p),
      i = S.faces.findIndex((h) => h.name === f.name),
      c = [0, 0, 0];
    let A = 0;
    for (const w of S.skin) {
      if (w.f !== i) continue;
      const q = w.p.map((v) => Mat.at(p.m, v));
      for (let k = 2; k < q.length; k++) {
        const a = hypot(...cross(sub(q[k - 1], q[0]), sub(q[k], q[0])));
        A += a;
        for (let h = 0; h < 3; h++)
          c[h] += (a * (q[0][h] + q[k - 1][h] + q[k][h])) / 3;
      }
    }
    return A ? c.map((x) => x / A) : f.o;
  }
  /** how far a flat face reaches along two ways in its plane: [x0, y0, x1, y1] */
  function reach(part, face, x, y) {
    const S = solid(part),
      i = S.faces.findIndex((h) => h.name === face.name),
      b = [Infinity, Infinity, -Infinity, -Infinity];
    for (const w of S.skin)
      if (w.f === i)
        for (const v of w.p) {
          const a = Mat.at(part.m, v),
            u = [dot(a, x), dot(a, y)];
          b[0] = min(b[0], u[0]);
          b[1] = min(b[1], u[1]);
          b[2] = max(b[2], u[0]);
          b[3] = max(b[3], u[1]);
        }
    return b;
  }
  /** do two flat faces lie over each other? judged by their corners' extents in the plane */
  function over(p, f, q, g) {
    const x = Shape.across(g.n),
      y = cross(g.n, x),
      a = reach(p, f, x, y),
      b = reach(q, g, x, y);
    return (
      min(a[2], b[2]) - max(a[0], b[0]) > 0.5 &&
      min(a[3], b[3]) - max(a[1], b[1]) > 0.5
    );
  }
  /** what now fits between p and the others, as joints: a pin turns, meshed gears roll, flat faces hold */
  function joints(p, others, have = []) {
    const out = [],
      F = faces(p);
    for (const q of others) {
      if (q === p || apart(box(p), box(q), 0.2)) continue;
      if (
        have.some(
          (j) =>
            (j.a === p.id && j.b === q.id) || (j.a === q.id && j.b === p.id)
        )
      )
        continue;
      let best = null;
      const G = faces(q);
      for (const g of G)
        for (const f of F) {
          if (
            fits(f, g) &&
            abs(par(f.n, g.n)) > 0.9999 &&
            hypot(...line(f, g)) < 0.05
          ) {
            const l = lap(f, g);
            if (l < 0.3) continue;
            const s = max(-1e9, dot(sub(f.o, g.o), g.n)),
              o = add(
                g.o,
                g.n,
                max(0, min(g.h, s + (dot(f.n, g.n) * f.h) / 2))
              );
            if (!best || best.kind !== "hinge" || l > best.l)
              best = { kind: "hinge", a: q.id, b: p.id, o, n: g.n, l };
          } else if (
            !best &&
            mesh(f, g) &&
            abs(par(f.n, g.n)) > 0.9999 &&
            abs(hypot(...line(f, g)) - apartBy(f, g)) < 0.02 &&
            lap(f, g) > 0.3
          )
            best = { kind: "gears", a: q.id, b: p.id, ...pitch(g, f) };
          else if (
            !best &&
            f.kind === "flat" &&
            g.kind === "flat" &&
            par(f.n, g.n) < -0.99999 &&
            abs(dot(sub(f.o, g.o), g.n)) < 0.02 &&
            over(p, f, q, g)
          )
            best = { kind: "weld", a: q.id, b: p.id, o: f.o, n: g.n };
        }
      if (best) {
        delete best.l;
        out.push(best);
      }
    }
    return out;
  }
  /** what a belt over two parts runs on: the widest rims whose axes lie side by side, or null */
  function belt(p, q) {
    const rims = (r) => faces(r).filter((f) => f.kind === "round" && f.out),
      list = rims(p).flatMap((f) =>
        rims(q)
          .filter(
            (g) =>
              abs(dot(f.n, g.n)) > 0.9999 &&
              hypot(...line(f, g)) > f.r + g.r &&
              abs(dot(sub(add(f.o, f.n, f.h / 2), add(g.o, g.n, g.h / 2)), g.n)) < 3 // prettier-ignore
          )
          .map((g) => ({ f, g }))
      );
    if (!list.length) return null;
    const { f, g } = list.sort((a, b) => b.f.r + b.g.r - a.f.r - a.g.r)[0],
      n = f.n;
    return {
      kind: "belt",
      a: p.id,
      b: q.id,
      o: add(f.o, f.n, f.h / 2),
      ob: add(g.o, g.n, g.h / 2),
      n,
      ra: f.r,
      rb: g.r,
      w: neat(min(f.h, g.h) * 0.8),
    };
  }
  /** a belt's own solid, its first wheel at 0, the second at d along x, both turning about z */
  function band({ ra, rb, w }, d) {
    const t = max(0.8, w * 0.12),
      loop = (e) => {
        const [r, s] = [ra + e, rb + e],
          a = acos((r - s) / d),
          out = [];
        for (let i = 0; i <= 24; i++) {
          const u = -a + (2 * a * i) / 24;
          out.push([d + s * Math.cos(u), s * Math.sin(u)]);
        }
        for (let i = 0; i <= 24; i++) {
          const u = a + ((2 * PI - 2 * a) * i) / 24;
          out.push([r * Math.cos(u), r * Math.sin(u)]);
        }
        return out;
      };
    return { t, pts: [loop(t), loop(0.05)] };
  }
  /** where two gears' pitch circles touch, and which way the teeth go there */
  function pitch(g, f) {
    const u = unit(line(f, g)),
      s = f.out !== g.out && f.r > g.r ? -1 : 1, // in a ring they touch on the far side
      o = add(add(g.o, g.n, g.h / 2), u, g.r * s);
    return { o, t: cross(g.n, u) };
  }
  /**
   * Holes for a pin through every part it passes: the pin is fixed in the first and turns in the others.
   * Returns { parts: [[part, step]], joints }
   */
  function drill(pin, others, play = 0.1) {
    const f = faces(pin)
      .filter((h) => h.kind === "round" && h.out)
      .sort((a, b) => b.h * b.r - a.h * a.r)[0];
    if (!f) return { parts: [], joints: [] };
    const out = [],
      made = [];
    for (const q of others) {
      if (q === pin || apart(box(pin), box(q))) continue;
      const S = solid(q),
        back = Mat.back(q.m),
        o = Mat.at(back, f.o),
        n = Mat.to(back, f.n);
      let hit = 0;
      for (let i = 0; i <= 40; i++)
        if (Cut.inside(S.skin, add(o, n, (f.h * (i + 0.5)) / 41))) hit++;
      if (!hit) continue;
      const id = fresh(q.steps, "hole");
      out.push([
        q,
        {
          id,
          do: "push",
          how: "cut",
          at: { o: add(o, n, -1).map(neat), z: n.map(neat) },
          draw: [{ circle: [0, 0, neat(f.r + play)] }],
          h: neat(f.h + 2),
        },
      ]);
      made.push({
        kind: made.length ? "hinge" : "weld",
        a: q.id,
        b: pin.id,
        o: add(f.o, f.n, f.h / 2),
        n: f.n,
      });
    }
    return { parts: out, joints: made };
  }
  const neat = (x) => (abs(x) < 1e-9 ? 0 : +x.toFixed(6));
  const fresh = (list, name) => {
    let i = 1;
    while (list.some((s) => s.id === name + i)) i++;
    return name + i;
  };
  /** p moved along x, y or both until its box is clear of the others' */
  function free(p, others, gap = 10) {
    const b = box(p),
      B = others
        .filter((q) => q !== p)
        .map(box)
        .filter(Boolean),
      open = (v) =>
        !B.some(
          (c) =>
            !apart(
              b.map((x, k) => x + (v[k % 3] ?? 0)),
              c,
              gap * 0.99
            )
        );
    if (!b || open([0, 0, 0])) return p.m;
    // the nearest of the places that touch some other box, tried by how far they are
    const X = [0],
      Y = [0];
    for (const c of B) {
      X.push(c[3] + gap - b[0], c[0] - gap - b[3]);
      Y.push(c[4] + gap - b[1], c[1] - gap - b[4]);
    }
    let best = null;
    for (const x of X)
      for (const y of Y) {
        const l = hypot(x, y);
        if ((!best || l < best.l) && open([x, y, 0])) best = { l, x, y };
      }
    return Mat.mul(Mat.move(best.x, best.y, 0), p.m);
  }
  /** how much of two parts is in the same place, in mm³ */
  function clash(p, q) {
    if (apart(box(p), box(q), -0.05)) return 0;
    const A = solid(p).skin,
      B = Cut.put(solid(q).skin, Mat.mul(Mat.back(p.m), q.m));
    return abs(Cut.weigh(Cut.both(A, B, "keep")).V);
  }

  // ---------------------------------------------------------------- recipes
  /** the joint's own place and axis in the world, from numbers or from a face named "part/step/face" */
  function seat(j, parts) {
    if (!j.on) return j;
    const [id, ...r] = j.on.split("/"),
      p = parts.find((q) => q.id === id),
      f = p && faces(p).find((h) => h.name === r.join("/"));
    if (!f) throw new Error(`a joint sits on ${j.on}, which is not there`);
    return {
      ...j,
      o: j.o ?? (f.h ? add(f.o, f.n, f.h / 2) : f.o),
      n: j.n ?? f.n,
    };
  }
  function place(p) {
    if (p.m) return p.m;
    let m = Mat.id();
    for (const [n, deg] of turns(p.turn))
      m = Mat.mul(
        Mat.turn(
          { x: [1, 0, 0], y: [0, 1, 0], z: [0, 0, 1] }[n] ?? n,
          (deg * PI) / 180
        ),
        m
      );
    const at = (p.at ?? [0, 0, 0]).map((x) => Shape.value(x, p.names));
    return Mat.mul(Mat.move(...at), m);
  }
  /** ["x", 90] or [["x", 90], ["z", 45]] */
  const turns = (t) => (!t ? [] : typeof t[1] === "number" ? [t] : t);
  /** the teeth of a and b that are nearest to meshing, and how far off they are */
  function toothed(a, b) {
    return faces(a)
      .flatMap((g) => faces(b).map((f) => [f, g]))
      .filter(([f, g]) => mesh(f, g) && abs(par(f.n, g.n)) > 0.999)
      .map(([f, g]) => ({
        f,
        g,
        off: abs(hypot(...line(f, g)) - apartBy(f, g)) - min(0, lap(f, g)),
      }))
      .sort((x, y) => x.off - y.off)[0];
  }
  /** where two gears touch: between their middles, wherever those now are, and never carried round by either */
  function touching(j, parts) {
    const [a, b] = [j.a, j.b].map((id) => parts.find((p) => p.id === id)),
      best = a && b && toothed(a, b);
    return best && best.off < 0.3 ? pitch(best.g, best.f) : null;
  }
  /** two gears of a recipe: b is turned until its teeth lie in a's gaps */
  function teeth(j, parts) {
    const [a, b] = [j.a, j.b].map((id) => parts.find((p) => p.id === id)),
      best = toothed(a, b);
    if (!best)
      throw new Error(`${a.name} and ${b.name} have no teeth that fit`);
    const { f, g, off } = best;
    if (off > 0.3)
      throw new Error(
        `${a.name} and ${b.name} are ${off.toFixed(1)} mm from meshing`
      );
    if (!b.fixed) b.m = Mat.mul(Mat.turn(f.n, phase(f, g), f.o), b.m);
    else if (!a.fixed) a.m = Mat.mul(Mat.turn(g.n, phase(g, f), g.o), a.m);
    return pitch(g, f);
  }
  /** a recipe made into a machine; says what is wrong with it in words */
  function read(r) {
    if (typeof r === "string") {
      const a = r.indexOf("{"),
        b = r.lastIndexOf("}");
      if (a < 0) throw new Error("there is no recipe in this text");
      r = JSON.parse(r.slice(a, b + 1));
    }
    if (!Array.isArray(r.parts))
      throw new Error("a recipe needs a list of parts");
    const ids = new Set(),
      parts = r.parts.map((p, i) => {
        const id = String(p.id ?? `p${i + 1}`);
        if (ids.has(id)) throw new Error(`two parts are both called ${id}`);
        ids.add(id);
        const ready = p.ready && Ready.make(p.ready, p.names);
        if (p.ready && !ready)
          throw new Error(`there is no ready part "${p.ready}"`);
        if (p.stuff && !STUFF[p.stuff])
          throw new Error(
            `"${p.stuff}" is not a material here. There are: ${Object.keys(STUFF).join(", ")}`
          );
        const q = {
          ...ready,
          ...p,
          id,
          name: p.name ?? ready?.name ?? id,
          stuff: p.stuff ?? ready?.stuff ?? "steel",
          names: { ...ready?.names, ...p.names },
          steps: [
            ...(ready?.steps ?? []),
            ...(p.steps ?? []).map((s, k) => ({ id: `s${k + 1}`, ...s })),
          ],
        };
        q.m = place(q);
        delete q.at;
        delete q.turn;
        delete q.ready;
        return q;
      });
    for (const p of parts) {
      const S = solid(p);
      if (S.bad.length)
        throw new Error(`${p.name}, step ${S.bad[0].id}: ${S.bad[0].says}`);
      if (!S.skin.length) throw new Error(`${p.name} has no solid`);
    }
    const js = (r.joints ?? []).map((j, i) => {
      for (const k of ["a", "b", "c"])
        if (j[k] != null && !ids.has(j[k]))
          throw new Error(`a joint names ${j[k]}, which is not a part`);
      if (!JOINTS[j.kind])
        throw new Error(
          `"${j.kind}" is not a joint. There are: ${Object.keys(JOINTS).join(", ")}`
        );
      const s = seat(j, parts);
      if (j.kind === "gears" && !j.t) Object.assign(s, teeth(j, parts));
      return { ...s, id: j.id ?? `j${i + 1}` };
    });
    return {
      name: r.name ?? "Machine",
      says: r.says,
      floor: r.floor ?? null,
      g: r.g ?? 9.81,
      cam: r.cam,
      parts,
      joints: js,
      start: r.start,
      throttle: r.throttle,
      slow: r.slow,
      follow: r.follow,
    };
  }
  /** written down again, as short as it goes */
  function write(d, files = true) {
    const v3 = (v) => v.map((x) => +x.toFixed(3));
    return JSON.stringify(
      {
        name: d.name,
        ...(d.floor !== null && { floor: d.floor }),
        ...(d.g !== 9.81 && { g: d.g }),
        parts: d.parts.map((p) => {
          const m = p.m,
            c = max(-1, min(1, (m[0] + m[5] + m[10] - 1) / 2)),
            a = acos(c);
          let n = [m[6] - m[9], m[8] - m[2], m[1] - m[4]];
          if (hypot(...n) < 1e-6 && a > 1) {
            const k = [m[0], m[5], m[10]],
              i = k.indexOf(max(...k));
            n = [m[i], m[4 + i], m[8 + i]].map((x, h) => x + (h === i ? 1 : 0));
          }
          return {
            id: p.id,
            name: p.name,
            stuff: p.stuff,
            ...(p.colour && { colour: p.colour }),
            ...(p.fixed && { fixed: true }),
            ...(Object.keys(p.names ?? {}).length && { names: p.names }),
            at: v3([m[12], m[13], m[14]]),
            ...(a > 1e-6 && {
              turn: [
                unit(n).map((x) => +x.toFixed(6)),
                +((a * 180) / PI).toFixed(4),
              ],
            }),
            steps: files
              ? p.steps
              : p.steps.map((s) =>
                  s.solid ? { ...s, solid: undefined, says: "from a file" } : s
                ),
          };
        }),
        joints: d.joints.map(({ on, l, ...j }) => ({
          ...j,
          ...(j.o && { o: v3(j.o) }),
          ...(j.n && { n: j.n.map((x) => +x.toFixed(6)) }),
          ...(j.t && { t: j.t.map((x) => +x.toFixed(6)) }),
        })),
        ...Object.fromEntries(
          ["start", "throttle", "slow", "follow", "says", "cam"]
            .filter((k) => d[k] !== undefined)
            .map((k) => [k, d[k]])
        ),
      },
      null,
      1
    );
  }
  /** ready to move: what every gear pair rolls on is found, and motors of single joints are wired */
  function run(d) {
    const js = d.joints.map((j) => ({ ...j }));
    // the arm of two gears is the part in which both their axes stand still
    const rep = (id) => {
        if (id == null) return null;
        const l = stuck(js, id);
        return l.some((x) => d.parts.find((p) => p.id === x)?.fixed)
          ? null
          : l.sort()[0];
      },
      turns = js.filter(
        (h) => (h.kind === "hinge" || h.kind === "both") && !h.off
      ),
      same = (o, n, h) => {
        const k = sub(h.o, o);
        return abs(dot(unit(h.n), n)) > 0.9999 && hypot(...cross(k, n)) < 0.05;
      };
    for (const j of js)
      if (j.kind === "gears" && !j.off) Object.assign(j, touching(j, d.parts));
    for (const j of js) {
      if (
        (j.kind !== "gears" && j.kind !== "belt") ||
        j.c !== undefined ||
        j.off
      )
        continue;
      const axes = ["a", "b"].map((k) => {
          const mine = turns.filter(
            (h) => rep(h.a) === rep(j[k]) || rep(h.b) === rep(j[k])
          );
          // the axis of the gear itself, or, if it does not turn, of its teeth
          const g = faces(d.parts.find((p) => p.id === j[k])).find(
            (f) => f.kind === "gear" || f.kind === "round"
          );
          return mine
            .map((h) => [h.o, unit(h.n)])
            .concat(g ? [[g.o, g.n]] : []);
        }),
        still = (x, l) =>
          turns.some(
            (h) =>
              (rep(h.a) === x || rep(h.b) === x) &&
              l.some(([o, n]) => same(o, n, h))
          ),
        list = new Set(turns.flatMap((h) => [rep(h.a), rep(h.b)]));
      list.delete(rep(j.a) ?? 0);
      list.delete(rep(j.b) ?? 0);
      j.c =
        [...list].find((x) => still(x, axes[0]) && still(x, axes[1])) ?? null;
    }
    return Motion.build(
      d.parts.map((p) => {
        const S = solid(p);
        return {
          id: p.id,
          m: p.m,
          mass: S.mass,
          c: S.c,
          I: S.I,
          fixed: p.fixed,
          mu: (STUFF[p.stuff] ?? STUFF.steel).mu,
          touch: S.touch,
        };
      }),
      js,
      { g: d.g, floor: d.floor }
    );
  }
  /** a part and all that is fixed to it */
  function stuck(js, id) {
    const s = new Set([id]);
    for (let n = 0; n !== s.size; ) {
      n = s.size;
      for (const j of js)
        if (j.kind === "weld" && !j.off) {
          if (s.has(j.a) && j.b != null) s.add(j.b);
          if (s.has(j.b) && j.a != null) s.add(j.a);
        }
    }
    return [...s];
  }
  return {
    meet,
    pairOf,
    settle,
    middle,
    belt,
    band,
    fits,
    mesh,
    STUFF,
    REAL,
    lathe,
    JOINTS,
    solid,
    faces,
    box,
    apart,
    snap,
    joints,
    free,
    phase,
    touching,
    drill,
    clash,
    read,
    write,
    run,
    stuck,
    fresh,
    neat,
    pitch,
    place,
  };
})();
if (typeof module !== "undefined") module.exports = Machine;
