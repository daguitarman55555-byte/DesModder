/*
 * Magnets, superconductors, metals and iron among the solid things on the plane (locking-core.js has the
 * law). Nothing here is a part: a block of YBCO is a block like any other. Where its place is colder than 92 K
 * it superconducts, and whatever field goes through it then stays in it, so a magnet near it is locked where it is
 * (Rafael, 2026-12-26: "something that happens naturally when the environmental conditions allow it").
 *
 * The things: loose boxes and balls, and the machines' balls when they are of a superconductor. What makes the
 * fields: the machines' magnets, boxes and balls of a magnet's material, and coils. Every push has its equal and
 * opposite: that on a machine goes in through its equations, that on a block at its middle with its torque.
 */
const Locking = (() => {
  const { abs, hypot, max, PI } = Math,
    { Thing, MU0 } = Magnetism;
  const live = new Map(); // id → its state
  let machine = []; // the machines' magnets now: {r, m, i}
  const stuff = (c) =>
    STUFF[c.props.mat ?? (c.type === "crate" ? "oak" : "rubber")];
  /** what a thing is to a field, if it is anything */
  function kindOf(a) {
    if (a.Br) return "magnet";
    if (a.Tsc) return "super";
    if (a.mur > 1.5) return "matter";
    if (a.re < 1e-5) return "metal";
    return abs(a.chi ?? 0) >= 100 ? "matter" : null;
  }
  const bodyOf = (c) => c.S?.tree?.bodies[0];
  /** where it is: x, y, the angle */
  function pose(c) {
    const b = bodyOf(c);
    return b ? [b.X, b.Y, b.a] : [c.x, c.y, ((c.r ?? 0) * PI) / 2];
  }
  /** every thing that a field does something to: {id, a: material, S: shape, at, c or p} */
  function things() {
    const out = [];
    if (ckt.path.length) return out;
    for (const c of ckt.comps)
      if (c.type === "crate" || c.type === "rball") {
        const a = stuff(c),
          k = a && kindOf(a);
        if (k)
          out.push({
            id: c.id,
            c,
            a,
            k,
            S: c.type === "rball" ? { r: c.props.r } : { w: c.props.w, h: c.props.h, d: c.props.deep }, // prettier-ignore
            at: pose(c),
          });
      }
    for (const p of parts)
      if (p.type === "ball" && STUFF[p.mat]?.Tsc) {
        const at = posOf(p.id);
        if (at) out.push({ id: p.id, p, a: STUFF[p.mat], k: "super", S: { r: p.props.R }, at: [...at, 0] }); // prettier-ignore
      }
    return out;
  }
  /** a superconductor's greatest field at a temperature, T */
  const bears = (a, T) => (T < a.Tsc ? a.Bsc * (1 - (T / a.Tsc) ** 2) : 0);
  const cold = (X) => X.T < X.a.Tsc;
  let list = [];
  /** brings what is known of each thing up to date with the sheet */
  function gather() {
    list = things();
    // a field needs a source; without one there is nothing to do
    machine = N.n ? (P?.moments?.(q) ?? []).map((b, i) => ({ ...b, i })).filter((b) => hypot(...b.m) > 1e-9) : []; // prettier-ignore
    const makes = machine.length || list.some((X) => X.k === "magnet") || CoilFields.coils.some((K) => K.c.S.y); // prettier-ignore
    if (!makes || !list.length) {
      live.clear();
      return (list = []);
    }
    const here = new Set();
    for (const X of list) {
      here.add(X.id);
      const key = JSON.stringify([X.S, X.a.name]);
      let L = live.get(X.id);
      if (L?.key !== key) {
        const o = { magnet: { Ms: X.a.Br / MU0 }, super: { many: 160, Jc: X.a.Jc }, metal: { rho: X.a.re }, matter: { chi: X.a.mur > 1.5 ? X.a.mur - 1 : X.a.chi * 1e-6, Ms: X.a.Bs ? X.a.Bs / MU0 : undefined } }[X.k]; // prettier-ignore
        L = { key, T: null, on: false, F: [0, 0, 0], X: new Thing(X.S, X.k, { ...o, x: X.at[0], y: X.at[1], a: X.at[2] }) }; // prettier-ignore
        live.set(X.id, L);
      }
      X.L = L;
      L.X.place(...X.at);
      Object.defineProperty(X, "T", { get: () => L.T });
    }
    for (const id of live.keys()) if (!here.has(id)) live.delete(id);
    return list;
  }
  const massOf = (X) =>
    (X.S.r ? (4 / 3) * PI * X.S.r ** 3 : X.S.w * X.S.h * X.S.d) * X.a.rho;
  /**
   * The pushes are worked out once a frame, but a light magnet close to a superconductor swings faster than
   * that can follow. So between two frames each pair keeps F = F₀ − K Δ, K how the push changes as they move
   * against each other (locking-core.js), and the small steps of the machines and of the blocks both go by it.
   */
  let links = [], // the pairs of this frame: {X, Y, F, K, x0, y0, J, owe}
    frame = 0,
    span = 0; // how long the machines went on by them
  const held = new Map(); // the K of a pair, and where it was found
  const NONE = new Array(9).fill(0);
  /** from the outside of X to a point, m */
  function gapOf(X, at) {
    if (X.S.r) return max(0.003, hypot(at[0] - X.at[0], at[1] - X.at[1]) - X.S.r); // prettier-ignore
    const c = Math.cos(X.at[2]),
      s = Math.sin(X.at[2]),
      x = at[0] - X.at[0],
      y = at[1] - X.at[1];
    return max(0.003, hypot(max(0, abs(c * x + s * y) - X.S.w / 2), max(0, abs(c * y - s * x) - X.S.h / 2))); // prettier-ignore
  }
  /** Y is {id, d, at, kg, block or machine}; F the push of X on it with the torque round its middle */
  function link(X, Y, F, dt) {
    if (hypot(F[0], F[1]) + abs(F[2]) < 1e-12 && !X.L.on) return;
    const key = `${X.id}|${Y.id}`,
      h = gapOf(X, Y.at),
      rel = [0, 1, 2].map((i) => Y.at[i] - X.at[i]);
    let k = held.get(key);
    // the push of its own mirror image tells whether it can swing too fast for a frame at all
    const M = Y.d.reduce((s, d) => [s[0] + d[2], s[1] + d[3]], [0, 0]).reduce((s, v) => hypot(s, v), 0) * (Y.d[0]?.[4] ? 2 : 1), // prettier-ignore
      image = (3 * MU0 * M * M) / (32 * PI * h ** 4) + hypot(F[0], F[1]),
      fast = Math.sqrt((4 * image) / (h * Math.min(Y.kg, massOf(X)))) * dt;
    if (fast < 0.1) k = null;
    else if (!k || fast > 0.7 || (frame + k.n) % 8 === 0 || hypot(rel[0] - k.rel[0], rel[1] - k.rel[1]) > 0.03 * h || abs(rel[2] - k.rel[2]) > 0.05) // prettier-ignore
      k = { n: k?.n ?? held.size, rel, K: X.L.X.stiffness(Y.d, Y.at[0], Y.at[1]) }; // prettier-ignore
    held.set(key, k);
    links.push({ key, X, Y, F, h, K: k?.K ?? NONE, x0: X.at, y0: Y.at, J: [0, 0, 0], T: dt, owe: owing.get(key) ?? [0, 0, 0] }); // prettier-ignore
    owing.delete(key);
  }
  const owing = new Map(); // what a block took and the machine has not yet given, N·s
  /** the push on Y with X and Y where they are now */
  function now(o, x, y) {
    const { F, K, x0, y0, h } = o,
      da = x[2] - x0[2],
      rx = y0[0] - x0[0],
      ry = y0[1] - x0[1],
      D = [y[0] - y0[0] - (x[0] - x0[0]) + da * ry, y[1] - y0[1] - (x[1] - x0[1]) - da * rx, y[2] - y0[2] - da], // prettier-ignore
      l = hypot(D[0], D[1]),
      s = l > h / 2 ? h / 2 / l : 1; // farther than this it says nothing
    D[0] *= s;
    D[1] *= s;
    D[2] = max(-0.5, Math.min(0.5, D[2]));
    return [0, 1, 2].map((i) => F[i] - K[3 * i] * D[0] - K[3 * i + 1] * D[1] - K[3 * i + 2] * D[2]); // prettier-ignore
  }
  const turnOf = (b) => Math.atan2(b.m[1], b.m[0]);
  const near = (a, b) => a + 2 * PI * Math.round((b - a) / (2 * PI));
  /** the machines' share of it, in each of their own steps */
  function during(d) {
    if (!links.length || !N.n) return;
    let any = null,
      mags = null;
    const J = new Float64Array(N.n);
    for (const o of links) {
      const mx = !!o.X.p,
        my = !!o.Y.machine;
      if (!mx && !my) continue;
      const x = mx ? [...posOf(o.X.id), 0] : o.x0;
      let y = o.y0;
      if (my) {
        mags ??= P.moments(q);
        const b = mags[o.Y.machine.i];
        if (!b) continue;
        y = [...b.r, near(turnOf(b), o.y0[2])];
      } else if (o.Y.p) y = [...posOf(o.Y.id), 0];
      const f = now(o, x, y),
        give = (id, fx, fy) => pushOn(id, fx, fy, d).forEach((v, k) => (J[k] += v)); // prettier-ignore
      any = true;
      for (let i = 0; i < 3; i++) o.J[i] += d * f[i];
      const [ox, oy, ot] = o.owe.map((v) => v / o.T);
      if (my || o.Y.p) give(o.Y.id, f[0] + ox, f[1] + oy);
      if (my) for (const k of sys.magnetic[o.Y.machine.i]?.ang ?? []) J[k] += d * (f[2] + ot); // prettier-ignore
      if (mx) give(o.X.id, -f[0] - ox, -f[1] - oy);
    }
    if (!any) return;
    span += d;
    kick(J);
  }
  function kick(J) {
    const was = Float64Array.from(w);
    blow(J);
    for (let i = 0; i < J.length; i++) Win += (J[i] * (was[i] + w[i])) / 2;
  }
  /** once a frame: what each feels, how it answers, and the pushes both ways */
  function step(dt) {
    if (!gather().length || !(dt > 0)) {
      links = [];
      return;
    }
    frame++;
    settle();
    links = [];
    const magnets = list.filter((X) => X.k === "magnet"),
      rest = list.filter((X) => X.k !== "magnet"),
      coils = CoilFields.coils.some((K) => K.c.S.y) ? CoilFields.at : null;
    for (const X of list) X.d = X.L.X.dipoles();
    // sources as the cells see them
    const from = [
      ...machine.map((b) => ({ id: b.id, d: [[...b.r, ...b.m]], M: hypot(...b.m), r: b.r })), // prettier-ignore
      ...list.map((X) => ({ id: X.id, d: X.d, r: X.at, M: X.d.reduce((s, d) => s + 2 * hypot(d[2], d[3]), 0) })), // prettier-ignore
    ];
    for (const X of rest) {
      const { L } = X,
        size = X.S.r ?? hypot(X.S.w, X.S.h) / 2;
      // as cold or warm as its place, within a second or so: sooner than in life
      const kg = massOf(X) * (Phases.THIN / (X.S.d ?? X.S.r)), // the slice of it that the sheet shows
        room = Vacuum.temp(X.at[0], X.at[1]);
      L.T ??= room;
      const [T, share] = Phases.touch({ x: X.at[0], y: X.at[1], a: X.at[2], w: X.S.w, h: X.S.h, r: X.S.r }, L.T, kg * (X.a.c ?? 500), dt); // prettier-ignore
      // what has lain in something cold or hot takes longer to be as the air again
      L.slow = max(share, (L.slow ?? 0) * Math.exp(-dt / 20));
      L.T = room + (T - room) * Math.exp(-dt / (0.6 + 12 * L.slow));
      // what is too weak to matter is left out: under the field of the Earth
      const near = from.filter((s) => {
        if (s.id === X.id || !s.M) return false;
        const r = max(0.02, hypot(s.r[0] - X.at[0], s.r[1] - X.at[1]) - size);
        return (2e-7 * s.M) / r ** 3 > 2e-5;
      });
      X.near = near;
      const was = L.on;
      if (X.k === "super" && !cold(X)) {
        L.on = false;
        if (was) L.X.M.fill(0);
        X.near = [];
        continue;
      }
      if (!near.length && !coils && !L.felt) continue;
      L.felt = near.length > 0 || !!coils;
      L.X.feel(near.flatMap((s) => s.d), coils); // prettier-ignore
      if (X.k === "super") {
        let most = 0;
        for (let i = 0; i < L.X.H.length; i += 3)
          most = max(most, hypot(L.X.H[i], L.X.H[i + 1], L.X.H[i + 2]));
        L.B = MU0 * most;
        L.on = L.B < bears(X.a, L.T);
        if (L.on && !was) L.X.freeze(X.a.pins);
        if (!L.on) {
          L.X.M.fill(0);
          continue;
        }
      }
      L.X.respond(dt);
      if (L.X.heat) {
        Room.give(X.at[0], X.at[1], L.X.heat);
        L.X.heat = 0;
      }
    }
    for (const X of list) {
      X.F = [0, 0, 0];
      X.d = X.L.X.dipoles();
    }
    const J = N.n ? new Float64Array(N.n) : null;
    let any = false;
    const give = (id, x, y) => {
      if (!(abs(x) + abs(y) > 1e-12)) return;
      pushOn(id, x, y, dt).forEach((v, k) => (J[k] += v));
      any = true;
    };
    /** the push of X on the cells of Y, and back */
    const pair = (X, Y) => {
      let [fx, fy, turn] = [0, 0, 0];
      for (const d of Y.d) {
        const f = X.L.X.push(d[0], d[1], d[2], d[3], d[4], d[5]);
        fx += 2 * f[0];
        fy += 2 * f[1];
        turn += 2 * (f[2] + (d[0] - Y.at[0]) * f[1] - (d[1] - Y.at[1]) * f[0]);
      }
      link(X, { id: Y.id, d: Y.d, at: Y.at, kg: massOf(Y), c: Y.c, p: Y.p, T: Y }, [fx, fy, turn], dt); // prettier-ignore
      note(X, Y, fx, fy, turn, Y.at);
    };
    /** for the panel: what each feels in all */
    const note = (X, Y, fx, fy, turn, at) => {
      if (Y) add(Y, fx, fy, turn, at);
      add(X, -fx, -fy, -turn, at);
    };
    const add = (X, fx, fy, turn, at) => {
      X.F[0] += fx;
      X.F[1] += fy;
      X.F[2] += turn + (at[0] - X.at[0]) * fy - (at[1] - X.at[1]) * fx;
    };
    const strong = (X) => X.L.X.M.some((v) => v);
    for (const X of list) {
      if (!strong(X)) continue;
      for (const b of machine) {
        if (b.id === X.id) continue;
        const F = X.L.X.push(...b.r, ...b.m).slice(0, 3);
        link(X, { id: b.id, d: [[...b.r, ...b.m]], at: [...b.r, turnOf(b)], kg: byId(b.id)?.props.m ?? 1, machine: b }, F, dt); // prettier-ignore
        note(X, null, ...F, b.r);
      }
    }
    for (const X of rest)
      if (strong(X))
        for (const Y of magnets) if (X.near.some((s) => s.id === Y.id)) pair(X, Y); // prettier-ignore
    magnets.forEach((X, i) => magnets.slice(i + 1).forEach((Y) => pair(X, Y)));
    rest.forEach((X, i) =>
      rest.slice(i + 1).forEach((Y) => {
        if (strong(X) && strong(Y) && X.near.some((s) => s.id === Y.id)) pair(X, Y); // prettier-ignore
      })
    );
    const coil = (X, fx, fy, turn, at) => {
      add(X, fx, fy, turn, at);
      X.K ??= [0, 0, 0];
      X.K[0] += fx;
      X.K[1] += fy;
      X.K[2] += turn + (at[0] - X.at[0]) * fy - (at[1] - X.at[1]) * fx;
    };
    if (coils)
      for (const X of list) {
        const h = 1e-3;
        for (const d of X.d) {
          const f = (x, y) => {
              const B = coils(x, y);
              return d[2] * B[0] + d[3] * B[1];
            },
            B = coils(d[0], d[1]);
          coil(
            X,
            (f(d[0] + h, d[1]) - f(d[0] - h, d[1])) / h,
            (f(d[0], d[1] + h) - f(d[0], d[1] - h)) / h,
            2 * (d[2] * B[1] - d[3] * B[0]),
            d
          );
        }
      }
    for (const X of list) {
      X.L.F = X.F;
      X.L.K = X.c ? X.K : null;
      if (X.p && X.K) give(X.id, X.K[0], X.K[1]);
    }
    if (any) kick(J);
  }
  /** what the machines did not give yet of what the blocks took goes into the next frame */
  function settle() {
    for (const o of links) {
      if (!(o.X.c && (o.Y.machine || o.Y.p)) && !(o.X.p && o.Y.c)) continue;
      if (!o.took) continue;
      const d = o.J.map((v, i) => o.took[i] - v);
      if (d.some((v) => abs(v) > 1e-12)) owing.set(o.key, d);
    }
    span = 0;
  }
  /** the blocks' share, in each of their small steps of h seconds */
  function push(trees, h) {
    if (!links.length && !live.size) return;
    const on = new Map();
    for (const T of trees) {
      // where they are now, not where the step before began: a push that comes late feeds every swing
      if (links.length && T.bodies.some((b) => live.has(b.of?.id ?? T.comp?.id))) T.place(); // prettier-ignore
      for (const b of T.bodies) {
        const id = b.of?.id ?? T.comp?.id,
          L = live.get(id);
        if (!L) continue;
        on.set(id, b);
        if (L.K) for (let i = 0; i < 3; i++) b.F[i] += L.K[i];
      }
    }
    const at = (b) => [b.X, b.Y, b.a];
    for (const o of links) {
      const X = on.get(o.X.id),
        Y = on.get(o.Y.id);
      if (!X && !Y) continue;
      // against a machine: what the machine felt in this frame, and what this block's own way adds
      let f = now(o, X ? at(X) : o.x0, Y ? at(Y) : o.y0);
      if (!(X && Y) && span > 0) {
        f = f.map((v, i) => v - o.F[i] + o.J[i] / span);
        o.took ??= [0, 0, 0];
        for (let i = 0; i < 3; i++) o.took[i] += h * f[i];
      }
      const [fx, fy, turn] = f;
      if (Y) {
        Y.F[0] += fx;
        Y.F[1] += fy;
        Y.F[2] += turn;
      }
      if (X) {
        const y = Y ? at(Y) : o.y0;
        X.F[0] -= fx;
        X.F[1] -= fy;
        X.F[2] -= turn + (y[0] - X.X) * fy - (y[1] - X.Y) * fx;
      }
    }
  }
  /** what each makes of the field, for its picture and for probes: seen from the front, columns of cells */
  function dips() {
    if (!live.size) gather();
    const out = [];
    for (const [id, L] of live) {
      const at = new Map(),
        d = L.X.dipoles();
      if (L.X.kind === "magnet") {
        const m = d.reduce((s, q) => [s[0] + 2 * q[2], s[1] + 2 * q[3]], [0, 0]); // prettier-ignore
        out.push({ id, r: [L.X.x, L.X.y], m, R: 0.4 * L.X.big, soft: false });
        continue;
      }
      if (!L.X.M.some((v) => v)) continue;
      for (const q of d) {
        const k = `${q[0].toFixed(6)},${q[1].toFixed(6)}`,
          o = at.get(k) ?? at.set(k, { id, r: [q[0], q[1]], m: [0, 0], R: 0.02, soft: true }).get(k); // prettier-ignore
        o.m[0] += 2 * q[2];
        o.m[1] += 2 * q[3];
      }
      out.push(...at.values());
    }
    return out;
  }
  const reset = () => {
    live.clear();
    held.clear();
    owing.clear();
    links = [];
  };

  // ---------------------------------------------------------------- what is seen
  /** poles on magnets, frost on what is very cold */
  function draw(m) {
    const o = octx;
    if (ckt.path.length) return;
    for (const c of ckt.comps) {
      if (c.type !== "crate" && c.type !== "rball") continue;
      const a = stuff(c),
        L = live.get(c.id);
      if (!a?.Br && !(L?.T < 200)) continue;
      const [x, y, t] = pose(c),
        [X, Y] = m.px(x, y),
        k = m.scale,
        w = c.props.w ?? 1.4 * c.props.r,
        h = c.props.h ?? 1.4 * c.props.r;
      o.save();
      o.translate(X, Y);
      o.rotate(-t);
      if (a.Br) {
        const s = Math.min(w, h) * k * 0.42;
        o.fillStyle = "#d6483c";
        o.fillRect((-w * k) / 2 + 2, (-h * k) / 2 + 2, w * k - 4, (h * k) / 2 - 2); // prettier-ignore
        o.fillStyle = "#3b6fc4";
        o.fillRect((-w * k) / 2 + 2, 0, w * k - 4, (h * k) / 2 - 2);
        if (s > 9) {
          o.fillStyle = "#fff";
          o.font = `600 ${s.toFixed(1)}px system-ui`;
          o.textAlign = "center";
          o.textBaseline = "middle";
          o.fillText("N", 0, (-h * k) / 4);
          o.fillText("S", 0, (h * k) / 4);
        }
      } else {
        const cold = Math.min(1, (200 - L.T) / 110);
        o.strokeStyle = `rgba(150, 210, 245, ${0.85 * cold})`;
        o.lineWidth = 3;
        o.strokeRect((-w * k) / 2, (-h * k) / 2, w * k, h * k);
        if (L.on) {
          // the flux that is held in it, as what it is: threads
          o.strokeStyle = `rgba(150, 210, 245, 0.9)`;
          o.lineWidth = 1.4;
          for (let i = -2; i <= 2; i++) {
            o.beginPath();
            o.moveTo((i * w * k) / 6, (-h * k) / 2 + 3);
            o.lineTo((i * w * k) / 6, (h * k) / 2 - 3);
            o.stroke();
          }
        }
      }
      o.restore();
    }
  }
  /** its lines in the panel */
  function tell(id, a) {
    const L = live.get(id),
      out = [];
    if (a?.Tsc) {
      const T = L?.T ?? null;
      out.push(
        T === null
          ? `superconducts below ${a.Tsc} K, near a magnet`
          : L.on
            ? `${T.toFixed(0)} K   superconducting: ${a.pins ? "the field in it is locked" : "it lets no field in"}`
            : T < a.Tsc
              ? `${T.toFixed(0)} K   the field is too strong for it to superconduct`
              : `${T.toFixed(0)} K   too warm: it superconducts below ${a.Tsc} K`
      );
    }
    if (L && hypot(L.F[0], L.F[1]) > 1e-9)
      out.push(`magnets  ${short(hypot(L.F[0], L.F[1]), "N")}`);
    return out;
  }
  return {
    step,
    during,
    push,
    dips,
    reset,
    draw,
    tell,
    live,
    kindOf,
    poseOf: pose,
  };
})();
