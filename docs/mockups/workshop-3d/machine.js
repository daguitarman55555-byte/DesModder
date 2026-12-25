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
  };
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
  /** do two flat faces lie over each other? judged by their corners' extents in the plane */
  function over(p, f, q, g) {
    const x = Shape.across(g.n),
      y = cross(g.n, x),
      size = (part, face) => {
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
      },
      a = size(p, f),
      b = size(q, g);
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
  /** two gears of a recipe: b is turned until its teeth lie in a's gaps */
  function teeth(j, parts) {
    const [a, b] = [j.a, j.b].map((id) => parts.find((p) => p.id === id)),
      pairs = faces(a)
        .flatMap((g) => faces(b).map((f) => [f, g]))
        .filter(([f, g]) => mesh(f, g) && abs(par(f.n, g.n)) > 0.999)
        .map(([f, g]) => ({
          f,
          g,
          off: abs(hypot(...line(f, g)) - apartBy(f, g)) - min(0, lap(f, g)),
        }))
        .sort((x, y) => x.off - y.off);
    if (!pairs.length)
      throw new Error(`${a.name} and ${b.name} have no teeth that fit`);
    const { f, g, off } = pairs[0];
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
    STUFF,
    JOINTS,
    solid,
    faces,
    box,
    apart,
    snap,
    joints,
    free,
    phase,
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
