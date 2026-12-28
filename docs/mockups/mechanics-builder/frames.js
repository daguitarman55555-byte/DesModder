/*
 * Bars, beams, ropes, springs and rams between joints, on the page. frames-core.js moves
 * them; this file turns the drawing into bodies, draws them, and says what they feel.
 *
 * Building: a bar comes with a joint at each end. Drop a joint on another and they are one.
 * A chosen joint shows a +: pull a new bar out of it. While time runs, a drag pulls a joint
 * as a hand would; while it stands still, a drag changes the design.
 */
const Frames = (() => {
  const num = (label, unit, def, min, max) => ({
    label,
    unit,
    def,
    min: min ?? 0,
    max,
  });
  // Young's modulus (Pa), density, stress it bears pulled and pushed (Pa), damping ratio
  const STOCK = {
    steel: ["steel", 2.0e11, 7850, 4.0e8, 4.0e8],
    alu: ["aluminium", 6.9e10, 2700, 2.7e8, 2.7e8],
    ti: ["titanium", 1.14e11, 4430, 8.8e8, 8.8e8],
    oak: ["oak, along the grain", 1.2e10, 720, 9.0e7, 5.0e7],
    concrete: ["concrete", 3.0e10, 2400, 3.0e6, 3.0e7],
    cfrp: ["carbon fibre", 1.35e11, 1600, 1.5e9, 1.2e9],
    nylon: ["nylon", 3.0e9, 1140, 7.5e7, 7.5e7],
    rubber: ["rubber", 5.0e6, 1100, 1.5e7, 1.5e7],
  };
  // everything else solid comes from the one table (matter.ts): what shatters bears its
  // tensile strength and about ten times that when pushed; the rest bears its yield
  for (const [k, a] of Object.entries(MechEngine.Matter.MATERIALS))
    if (!["liquid", "gas"].includes(a.kind) && !STOCK[k]) {
      const pull = (a.st ?? a.Y ?? 10) * 1e6;
      STOCK[k] = [
        a.name.toLowerCase(),
        a.E * 1e9,
        a.rho,
        pull,
        a.st ? Math.min(10 * pull, (a.Y ?? Infinity) * 1e6) : pull,
      ];
    }
  const TYPES = {
    joint: {
      name: "Joint",
      props: { m: num("extra mass on it", "kg", 0) },
    },
    link: { name: "Bar", props: { d: num("thickness", "mm", 20, 0.01) } },
    beam: {
      name: "Beam that bends",
      props: { d: num("thickness", "mm", 20, 0.01) },
    },
    cord: {
      name: "Rope or string",
      props: {
        d: num("thickness", "mm", 6, 0.001),
        slack: num("longer than the gap by", "%", 5, -50, 1000),
      },
    },
    fspring: {
      name: "Coil spring",
      props: {
        k: num("stiffness", "N/m", 400, 0),
        c: num("damping", "N·s/m", 0.5, 0),
        L: num("length at rest", "% of the gap", 100, 1),
      },
    },
    actuator: {
      name: "Ram that pushes and pulls",
      props: {
        d: num("thickness", "mm", 20, 0.01),
        A: num("stroke, each way", "% of its length", 15, 0),
        f: num("strokes a second", "Hz", 0.5, 0),
        ph: num("starts at", "°", 0, -360),
      },
    },
    crank: {
      name: "Crank with a motor",
      props: {
        d: num("thickness", "mm", 20, 0.01),
        rps: num("turns a second (− is clockwise)", "", 0.5, -1e3, 1e3),
        T: num("most torque", "N·m", 200, 0),
      },
    },
    slope: {
      name: "Floor or slope",
      props: {
        w: num("length", "m", 4, 0.01),
        deg: num("tilt", "°", 0, -180),
        mu: num("friction", "", 0.4, 0, 10),
        grip: num("push it takes to shift it", "kN", 10, 0, 1e6),
        m: num("mass", "kg", 200, 1),
      },
    },
    wall: {
      name: "Wall",
      props: {
        w: num("length", "m", 3, 0.01),
        deg: num("tilt", "°", 90, -180),
        thick: num("thickness", "cm", 10, 0.1),
        mu: num("friction", "", 0.4, 0, 10),
        grip: num("push it takes to shift it", "kN", 10, 0, 1e6),
        m: num("mass", "kg", 200, 1),
      },
    },
    jelly: {
      name: "Soft block",
      props: {
        w: num("width", "m", 1, 0.05),
        h: num("height", "m", 0.75, 0.05),
        E: num("Young's modulus", "kPa", 150, 0.01),
        rho: num("density", "kg/m³", 1000, 1),
        t: num("depth into the page", "m", 0.2, 1e-4),
        tau: num("loss (delay of its push)", "ms", 4, 0),
        nu: num("how little it shrinks (Poisson, up to 0.5)", "", 0.45, 0, 0.5),
      },
    },
  };
  const STICK = new Set([
      "link",
      "beam",
      "cord",
      "fspring",
      "actuator",
      "crank",
    ]),
    STUFFED = new Set(["link", "beam", "cord", "actuator", "crank"]);
  const has = (c) => c.type in TYPES;
  /** a floor has one side, a wall two; both hold still unless something shifts them */
  const deck = (c) => c.type === "slope" || c.type === "wall";
  const solid = (c) => {
    const p = c.props,
      own = p.mat === "bond" && bondStuff();
    const [name, E, rho, pull, push] =
        own || STOCK[p.mat ?? "steel"] || STOCK.steel,
      r = (p.d * 1e-3) / 2,
      A = Math.PI * r * r;
    return { name, E, rho, pull, push, r, A, I: (Math.PI * r ** 4) / 4 };
  };
  /**
   * What a crystal of the bond on the Atoms level would be: one bond of stiffness 2Da² for
   * every r₀² of cross-section. It breaks where the bond's pull is greatest, Da/2.
   */
  function bondStuff() {
    const b = levelsNow()?.bond?.pieces?.find((q) => q.k === "morse");
    if (!b) return null;
    const eV = 1.602176634e-19,
      a = b.a * 1e9, // the level counts in 1/nm
      r0 = BOND_LENGTH,
      k = 2 * b.D * eV * a * a,
      top = (0.5 * b.D * eV * a) / (r0 * r0);
    return [`the bond on the Atoms level`, k / r0, 3510, top, top];
  }
  const BOND_LENGTH = 1.54e-10;

  // ---------------------------------------------------------------- from drawing to bodies
  const net = { bodies: [], at: new Map(), of: new Map(), floors: [], ms: 0 };
  let hand = null; // what is held: [{ body, i, x, y, carry, floor, dx, dy }]
  const joints = () => ckt.comps.filter((c) => c.type === "joint");
  const ends = (c) => [byIdC(c.a), byIdC(c.b)];
  const byIdC = (id) => ckt.comps.find((c) => c.id === id);
  const gap = (c) => {
    const [a, b] = ends(c);
    return Math.max(1e-6, Math.hypot(b.x - a.x, b.y - a.y));
  };
  /** in how many pieces a stick is worked out */
  const pieces = (c) =>
    c.type === "beam"
      ? 12
      : c.type === "cord"
        ? Math.max(2, Math.min(60, c.n ?? 16))
        : 1;
  /** `fresh`: from the design, not from where things are now */
  function wire(fresh = false) {
    const was = net.at,
      old = new Map(net.bodies.map((B) => [B, B]));
    net.at = new Map();
    net.of = new Map();
    const comps = ckt.comps.filter(has),
      ids = new Set(comps.map((c) => c.id));
    // a stick whose joint is gone goes too
    const lost = comps.filter(
      (c) => STICK.has(c.type) && !(ids.has(c.a) && ids.has(c.b))
    );
    if (lost.length) {
      const gone = new Set(lost);
      ckt.comps = ckt.comps.filter((c) => !gone.has(c));
    }
    net.floors = [];
    net.decks = [];
    const nodes = [],
      sticks = [],
      bends = [],
      tris = [],
      name = [];
    const index = new Map();
    const node = (key, p) => {
      const o = !fresh && was.get(key);
      if (o && old.has(o.body) && !p.moved) {
        const { x1, v } = o.body;
        Object.assign(p, {
          x: x1[2 * o.i],
          y: x1[2 * o.i + 1],
          vx: v[2 * o.i],
          vy: v[2 * o.i + 1],
        });
      }
      index.set(key, nodes.length);
      name.push(key);
      nodes.push(p);
      return nodes.length - 1;
    };
    const live = comps.filter((c) => !lost.includes(c));
    for (const c of live)
      if (c.type === "joint")
        node(c.id, {
          x: c.x,
          y: c.y,
          m: c.props.m,
          mi: 0,
          hold: { pin: 2, slide: 1 }[c.props.hold] ?? 0,
          ang: ((c.props.ang ?? 0) * Math.PI) / 180,
          R: c.props.m > 0 ? ballR(c) : 0,
          c,
        });
    const meets = new Map(); // at a stiff joint: the sticks that come in, as [node, dx, dy, c]
    for (const c of live) {
      if (!STICK.has(c.type)) continue;
      const [A, B] = ends(c),
        p = c.props,
        n = pieces(c),
        D = gap(c),
        L =
          c.type === "cord"
            ? D * (1 + p.slack / 100)
            : c.type === "fspring"
              ? (D * p.L) / 100
              : D,
        l = L / n,
        q = STUFFED.has(c.type) ? solid(c) : null;
      c.S ??= {};
      if (c.S.broken && n === 1) continue;
      const list = [index.get(c.a)];
      const at = n > 1 && L > D ? hang(A, B, n, l) : null; // a slack rope
      for (let i = 1; i < n; i++) {
        const u = i / n;
        list.push(
          node(`${c.id}#${i}`, {
            x: at ? at[i][0] : A.x + u * (B.x - A.x),
            y: at ? at[i][1] : A.y + u * (B.y - A.y),
            m: 0,
            hold: 0,
            R: 0,
          })
        );
      }
      list.push(index.get(c.b));
      for (let i = 0; i < n; i++) {
        if (c.S.broken === i + 1 && n > 1) continue;
        const m = q ? q.rho * q.A * l : 0,
          k = q ? (q.E * q.A) / l : p.k,
          s = {
            a: list[i],
            b: list[i + 1],
            L: l,
            m,
            k,
            c: q ? 0.03 * Math.sqrt(k * Math.max(m, 1e-9)) * 2 : p.c,
            slack: c.type === "cord",
            soft: c.type === "fspring",
            wide: q ? 2 * q.r : 0,
            vol: q ? q.A * l : 0,
            of: c,
            i,
          };
        if (c.type === "actuator")
          s.beat = { A: p.A / 100, f: p.f, ph: (p.ph * Math.PI) / 180 };
        if (c.type === "crank") {
          s.spin = { om: 2 * Math.PI * p.rps, max: p.T, is: 0 };
          c.S.stick = undefined;
        }
        sticks.push(s);
      }
      if (c.type === "beam" && q) {
        const w = 1 / l,
          EI = q.E * q.I,
          tau = 2e-4;
        for (let i = 1; i < n; i++)
          if (c.S.broken !== i && c.S.broken !== i + 1)
            bends.push({
              c: EI / l,
              tau,
              tx: 0,
              ty: 0,
              w: [
                [list[i - 1], w, 0],
                [list[i], -2 * w, 0],
                [list[i + 1], w, 0],
              ],
              of: c,
              i,
            });
      }
      if (q && c.type !== "cord") {
        const stiff =
          c.type === "beam" ? (2 * q.E * q.I) / l : (3 * q.E * q.I) / l;
        for (const [J, i, j, far] of [
          [A, list[0], list[1], B],
          [B, list[n], list[n - 1], A],
        ])
          if (J.props.stiff) {
            if (!meets.has(J)) meets.set(J, []);
            meets
              .get(J)
              .push([i, j, (far.x - J.x) / D, (far.y - J.y) / D, l, stiff, c]);
          }
      }
    }
    for (const [J, list] of meets) {
      if (J.props.hold === "pin")
        for (const [i, j, x, y, l, k, c] of list)
          bends.push({
            c: k,
            tau: 2e-4,
            tx: x,
            ty: y,
            weld: true,
            on: [c],
            node: i,
            w: [
              [i, -1 / l, 0],
              [j, 1 / l, 0],
            ],
          });
      else
        for (let n = 1; n < list.length; n++) {
          // the second's direction is the first's, turned by the angle they were drawn at
          const [i, j, x, y, l, k, c] = list[0],
            [, j2, x2, y2, l2, k2, c2] = list[n],
            co = x * x2 + y * y2,
            si = x * y2 - y * x2;
          bends.push({
            c: 1 / (1 / k + 1 / k2),
            tau: 2e-4,
            tx: 0,
            ty: 0,
            weld: true,
            on: [c, c2],
            node: i,
            w: [
              [i, co / l - 1 / l2, si / l],
              [j, -co / l, -si / l],
              [j2, 1 / l2, 0],
            ],
          });
        }
    }
    for (const c of live)
      if (c.type === "jelly") lattice(c, node, tris, fresh ? null : was);
    for (const c of ckt.machines ?? [])
      if (c.type === "motor" && c.link?.startsWith("crank:")) {
        const s = sticks.find((q) => q.of.id === c.link.slice(6));
        if (!s) continue;
        s.spin = { T: 0, om: 0, is: s.spin?.is ?? 0, motor: c };
        nodes[s.b].mi = (c.props.J * (c.props.ratio || 1) ** 2) / s.L ** 2;
      }
    // a coil spring is drawn without mass. At an end that holds nothing its pin weighs 5 g: with
    // no mass at all no acceleration would be right
    const heavy = new Set();
    for (const s of sticks) if (s.m) heavy.add(s.a).add(s.b);
    for (const q of tris) for (const i of q.n) heavy.add(i);
    for (const s of sticks)
      for (const i of [s.a, s.b])
        if (!heavy.has(i) && !nodes[i].m && !nodes[i].mi) nodes[i].m = 0.005;
    // what hangs together is one body; bodies apart are worked out apart
    const up = nodes.map((_, i) => i);
    const root = (i) => {
      while (up[i] !== i) i = up[i] = up[up[i]];
      return i;
    };
    for (const s of sticks) up[root(s.a)] = root(s.b);
    for (const q of tris) for (const i of q.n) up[root(i)] = root(q.n[0]);
    for (const b of bends) for (const [i] of b.w) up[root(i)] = root(b.w[0][0]);
    const sets = new Map();
    nodes.forEach((p, i) => {
      const r = root(i);
      if (!sets.has(r)) sets.set(r, { n: [], s: [], b: [], t: [] });
      p.k = sets.get(r).n.push(i) - 1;
    });
    for (const s of sticks) sets.get(root(s.a)).s.push(s);
    for (const b of bends) sets.get(root(b.w[0][0])).b.push(b);
    for (const q of tris) sets.get(root(q.n[0])).t.push(q);
    net.bodies = [];
    for (const { n, s, b, t } of sets.values()) {
      for (const q of s) [q.a, q.b] = [nodes[q.a].k, nodes[q.b].k];
      for (const q of b) {
        q.w = q.w.map(([i, x, y]) => [nodes[i].k, x, y]);
        if (q.weld) q.node = nodes[q.node].k;
      }
      for (const q of t) q.n = q.n.map((i) => nodes[i].k);
      const B = new FrameCore.Body(
        n.map((i) => nodes[i]),
        s,
        b,
        t
      );
      const same = !fresh && was.get(name[n[0]])?.body;
      if (same) B.t = same.t;
      n.forEach((i, k) => {
        if (nodes[i].mi) B.addK(B.M, k, k, nodes[i].mi, 0, 0, nodes[i].mi);
        net.at.set(name[i], { body: B, i: k });
      });
      for (const q of s) {
        if (!net.of.has(q.of.id)) net.of.set(q.of.id, []);
        net.of.get(q.of.id).push([B, q]);
      }
      // a frame of stiff bars that cannot move starts at rest under its load, not with a jolt; a
      // beam is let go straight, and rings
      if (
        !same &&
        B.n &&
        B.n < 120 &&
        !B.sticks.some((s) => s.slack || s.beat || s.spin) &&
        !B.bends.some((b) => !b.weld) &&
        B.freedom().ways === 0
      ) {
        const x = B.x1.slice();
        if (!B.settle({ g })) B.x1.set(x);
        for (const s of B.sticks) s.L1 = undefined;
      }
      B.E0 = null;
      net.bodies.push(B);
    }
    net.motors = net.bodies.some((B) => B.sticks.some((s) => s.spin?.motor));
    for (const c of live)
      if (deck(c)) {
        const T = (c.S ??= {}),
          // where it has got to, how fast, and what pushed it since
          S = (T.go ??= {});
        if (fresh || !S.at) Object.assign(S, { at: [0, 0], v: [0, 0], J: [0, 0], m: 0 }); // prettier-ignore
        const D = { c, own: S, on: [], sides: [] },
          face = (side, thick) => ({ own: S, c, side, thick, on: D.on });
        if (c.type === "slope") D.sides.push(face(1, 0.25));
        else for (const s of [1, -1]) D.sides.push(face(s, c.props.thick / 200)); // prettier-ignore
        net.decks.push(D);
        net.floors.push(...D.sides);
        D.sides.forEach(lay);
        const F = D.sides[0];
        // a joint that is held, on a floor, is held by that floor
        for (const j of live) {
          if (j.type !== "joint" || j.props.hold !== "pin") continue;
          const q = net.at.get(j.id),
            [x, y] = place(j.id),
            up = F.nx * x + F.ny * y - F.d,
            along = F.ny * x - F.nx * y;
          if (
            up < 0.15 &&
            up > -0.3 - (F.half ?? 0) &&
            along > F.lo &&
            along < F.hi
          )
            D.on.push(q);
        }
      }
    // a hand keeps hold of what it has, also when something breaks meanwhile
    hand = hand?.filter((o) => {
      if (o.floor) return net.decks.some((F) => F.c === o.floor);
      const q = net.at.get(o.key);
      if (!q) return false;
      const node = q.body.nodes[q.i];
      Object.assign(o, q, { carry: node.hold === 2 ? node : null });
      if (o.carry) node.to = [o.x, o.y];
      return true;
    });
    if (!hand?.length) hand = null;
  }
  /** a floor where it has got to: from where it was put, by what has pushed it or carried it since */
  const spot = (c) => [
    c.x + (c.S?.go?.at[0] ?? 0),
    c.y + (c.S?.go?.at[1] ?? 0),
  ];
  function lay(F) {
    const { c, own: S } = F,
      a = (c.props.deg * Math.PI) / 180 + (F.side < 0 ? Math.PI : 0),
      [nx, ny] = [-Math.sin(a), Math.cos(a)],
      [x, y] = spot(c),
      s = ny * x - nx * y;
    F.nx = nx;
    F.ny = ny;
    F.half = c.type === "wall" ? c.props.thick / 200 : 0;
    F.d = nx * x + ny * y + F.half;
    F.mu = c.props.mu;
    F.lo = s - c.props.w / 2;
    F.hi = s + c.props.w / 2;
    F.vn = nx * S.v[0] + ny * S.v[1];
    F.vt = -ny * S.v[0] + nx * S.v[1];
  }
  /**
   * Floors that float hold still, as a clamp does: only what pushes harder than their grip shifts them, and
   * then the grip rubs all the way. A hand moves them as it likes. What is fastened on goes along. The bars
   * that push are stiff, so how far it gives in a step is found together with how much that relieves them.
   */
  function shift(dt) {
    for (const F of net.decks) {
      const { c, own: S } = F,
        held = hand?.find((o) => o.floor === c),
        M = c.props.m;
      let [fx, fy] = [S.J[0] / dt, S.J[1] / dt],
        more = M + S.m / dt,
        k = 0;
      S.J[0] = S.J[1] = S.m = 0;
      const p = Robots.pushOn(c);
      fx += p[0];
      fy += p[1];
      more += p[2];
      for (const { body: B, i } of F.on) {
        if (!B.t) continue;
        const r = B.support(i, g);
        fx -= r[0];
        fy -= r[1];
        // what else holds it does not give; what stands on this floor alone is only so much more to move
        if (
          B.nodes.some(
            (n, j) => n.hold && !F.on.some((q) => q.body === B && q.i === j)
          )
        ) {
          for (const s of B.sticks) if (s.a === i || s.b === i) k += s.k;
        } else
          more +=
            B.mass.reduce((a, b) => a + b, 0) /
            F.on.filter((q) => q.body === B).length;
      }
      S.push = [fx, fy];
      const was = S.v;
      if (held) {
        const at = spot(c),
          [X, Y] = [held.x - at[0], held.y - at[1]],
          far = Math.hypot(X, Y) || 1e-9,
          // no faster than it can be stopped again on the way, and never with a jerk
          speed = Math.min(4, 14 * far, Math.sqrt(40 * far)),
          [ax, ay] = [(X / far) * speed - was[0], (Y / far) * speed - was[1]],
          q = Math.min(1, 25 * dt, (40 * dt) / (Math.hypot(ax, ay) || 1e-9));
        S.v = [was[0] + q * ax, was[1] + q * ay];
      } else {
        const px = M * was[0] + dt * fx,
          py = M * was[1] + dt * fy,
          P = Math.hypot(px, py),
          left = P - 1000 * c.props.grip * dt;
        S.v = left > 0 && P > 0 ? [px, py].map((v) => ((v / P) * left) / (more + k * dt * dt)) : [0, 0]; // prettier-ignore
      }
      S.at = S.at.map((x, i) => x + (dt * (was[i] + S.v[i])) / 2);
      lay(F);
      const moves = S.v[0] || S.v[1];
      for (const { body: B, i } of F.on) {
        const node = B.nodes[i];
        if (node.to) node.rel = null;
        node.rel ??= [0, 1].map((q) => B.x1[2 * i + q] - S.at[q] + (dt * (was[q] + S.v[q])) / 2); // prettier-ignore
        const T = (B.owe ?? 0) + dt,
          mean = [0, 1].map((q) => (node.rel[q] + S.at[q] - B.x1[2 * i + q]) / T), // prettier-ignore
          acc = [0, 1].map((q) => (S.v[q] - was[q]) / T);
        node.vel = moves || node.vel ? [...mean.map((u, q) => u - (acc[q] * T) / 2), ...acc, B.t] : null; // prettier-ignore
        if (moves) B.calm = 0;
        else if (node.vel && Math.hypot(...mean, ...acc) < 1e-9)
          node.vel = null;
      }
    }
  }
  /**
   * Where n links of length l hang at rest between A and B. Every link leans along the
   * pull on it: sideways the same H all along, upwards one link's weight more each time.
   */
  function hang(A, B, n, l) {
    const X = B.x - A.x,
      Y = B.y - A.y,
      f = X < 0 ? -1 : 1;
    let H = 0.3 * n,
      V = -n / 2;
    const off = (h, v) => {
      let x = -X * f,
        y = -Y,
        a = 0,
        b = 0,
        c = 0;
      for (let i = 0; i < n; i++) {
        const w = v + i + 0.5,
          r = Math.hypot(h, w);
        x += (l * h) / r;
        y += (l * w) / r;
        a += (l * w * w) / r ** 3;
        b -= (l * h * w) / r ** 3;
        c += (l * h * h) / r ** 3;
      }
      return [x, y, a, b, c];
    };
    for (let k = 0; k < 80; k++) {
      const [x, y, a, b, c] = off(H, V),
        d = a * c - b * b;
      if (Math.hypot(x, y) < 1e-13) break;
      const p = (c * x - b * y) / d,
        q = (a * y - b * x) / d;
      // half steps until it comes nearer
      let s = 1;
      while (
        s > 1e-6 &&
        (H - s * p <= 0 ||
          Math.hypot(...off(H - s * p, V - s * q).slice(0, 2)) >
            Math.hypot(x, y))
      )
        s /= 2;
      H -= s * p;
      V -= s * q;
    }
    const out = [[A.x, A.y]];
    for (let i = 0; i < n; i++) {
      const w = V + i + 0.5,
        r = Math.hypot(H, w),
        [x, y] = out[i];
      out.push([x + (f * l * H) / r, y + (l * w) / r]);
    }
    return out;
  }
  const ballR = (c) =>
    Math.min(0.25, Math.max(0.06, 0.075 * Math.cbrt(c.props.m)));
  /** a soft block: a net of triangles, each of the material */
  function lattice(c, node, tris, was) {
    const p = c.props,
      // Six rows across its thin side: with two, a slender block bends as if it were twice as
      // stiff, for a flat triangle cannot bend. A very slender one gets as many as 120 cells allow
      cell = Math.max(Math.min(p.w, p.h) / 6, Math.sqrt((p.w * p.h) / 120)),
      nx = Math.min(60, Math.max(2, Math.round(p.w / cell))),
      s = p.w / nx,
      ny = Math.min(60, Math.max(2, Math.round(p.h / (s * 0.8660254)))),
      dy = p.h / ny,
      id = [];
    c.S ??= {};
    // every other row is half a step across, with one more at each edge
    const xs = (j) =>
      j % 2
        ? [0, ...Array.from({ length: nx }, (_, i) => i + 0.5), nx]
        : Array.from({ length: nx + 1 }, (_, i) => i);
    // another size is another grid: it stands where the old one stood, and goes on as fast
    const size = `${p.w} ${p.h}`,
      had =
        c.S.size && c.S.size !== size && !p.held
          ? (c.S.keys?.map((k) => was?.get(k)).filter(Boolean) ?? [])
          : [],
      moved = !!c.S.size && c.S.size !== size,
      go = { x: c.x, y: c.y - p.h / 2, vx: 0, vy: 0 };
    c.S.size = size;
    if (had.length) {
      const mean = (f) => had.reduce((a, o) => a + f(o), 0) / had.length;
      go.x = mean((o) => o.body.x1[2 * o.i]);
      go.y = Math.min(...had.map((o) => o.body.x1[2 * o.i + 1]));
      go.vx = mean((o) => o.body.v[2 * o.i]);
      go.vy = mean((o) => o.body.v[2 * o.i + 1]);
    }
    const all = p.rho * p.w * p.h * p.t;
    let shares = 0;
    const share = (j, i, row) =>
      (j % ny ? 1 : 0.5) *
      ((i ? row[i] - row[i - 1] : 0) +
        (i < row.length - 1 ? row[i + 1] - row[i] : 0));
    for (let j = 0; j <= ny; j++)
      xs(j).forEach((_, i, row) => (shares += share(j, i, row)));
    for (let j = 0; j <= ny; j++)
      id.push(
        xs(j).map((x, i, row) =>
          node(`${c.id}#${j}.${i}`, {
            x: go.x - p.w / 2 + x * s,
            y: go.y + j * dy,
            vx: go.vx,
            vy: go.vy,
            moved,
            m: (all * share(j, i, row)) / shares,
            hold: c.props.held && j === ny ? 2 : 0,
            R: 0,
          })
        )
      );
    // its outline, once round
    const last = (j) => id[j].length - 1;
    c.S.keys = [
      ...id[0].map((_, i) => `0.${i}`),
      ...id.slice(1, -1).map((_, j) => `${j + 1}.${last(j + 1)}`),
      ...id[ny].map((_, i) => `${ny}.${last(ny) - i}`),
      ...id.slice(1, -1).map((_, j) => `${ny - 1 - j}.0`),
    ].map((k) => `${c.id}#${k}`);
    // a flat sheet, free to grow thicker or thinner
    const E = p.E * 1e3,
      nu = Math.min(p.nu ?? 0.45, 0.5),
      mu = E / (2 * (1 + nu)),
      lam = (E * nu) / (1 - nu * nu),
      at = (j, i) => [xs(j)[i] * s, j * dy];
    const three = (A, B, C) => {
      const [a, b, q] = [A, B, C].map((k) => at(...k)),
        D = (b[0] - a[0]) * (q[1] - a[1]) - (b[1] - a[1]) * (q[0] - a[0]);
      tris.push({
        n: [A, B, C].map(([j, i]) => id[j][i]),
        G: [
          b[1] - q[1],
          q[0] - b[0],
          q[1] - a[1],
          a[0] - q[0],
          a[1] - b[1],
          b[0] - a[0],
        ].map((x) => x / D),
        V: (D / 2) * p.t,
        mu,
        lam,
        eta: E * p.tau * 1e-3,
        J: 1,
        of: c,
      });
    };
    for (let j = 0; j < ny; j++) {
      const [a, b] = [xs(j), xs(j + 1)];
      for (let i = 0, k = 0; i + 1 < a.length || k + 1 < b.length; )
        if (k + 1 === b.length || (i + 1 < a.length && a[i + 1] <= b[k + 1]))
          three([j, i], [j, ++i], [j + 1, k]);
        else three([j, i], [j + 1, k + 1], [j + 1, k++]);
    }
  }

  // ---------------------------------------------------------------- running
  function world() {
    const floors = env.collide
      ? [
          ...net.floors,
          ...Robots.sides(),
          ...Meet.floors(),
          ...parts
            .filter((p) => p.type === "ground")
            .map((p) => ({
              nx: 0,
              ny: 1,
              d: p.props.y,
              mu: p.props.mu ?? 0.5,
              lo: -1e9,
              hi: 1e9,
            })),
        ]
      : [];
    return {
      g,
      air: env.air,
      wind: env.wind,
      at: Meet.fluidAt(),
      floors,
      pools: Meet.vessels(),
      pull: hand?.filter((o) => o.body && !o.carry),
    };
  }
  /** how much each tub's liquid is pushed aside by bars and blocks, m³ (meet.js) */
  function displace(pools) {
    for (const p of pools) {
      p.S.soft = 0;
      if (!(p.level > 0)) continue;
      for (const B of net.bodies)
        for (let i = 0; i < B.nodes.length; i++)
          p.S.soft += (B.under(i, p) * B.mass[i]) / (B.rho?.[i] ?? 7850);
    }
  }
  function step(dt) {
    net.shared = []; // of a block that was deleted, too
    if (net.decks.length && dt > 0) shift(dt);
    if (!net.bodies.length) return displace(Meet.vessels());
    const t0 = performance.now(),
      W = world();
    for (const B of net.bodies) B.rho ??= densities(B);
    displace(W.pools);
    let cut = false;
    // what has come to rest is left alone until something about it changes
    const key = [
      W.g,
      W.air,
      W.wind,
      env.collide,
      W.floors.map((F) => [F.nx, F.ny, F.d, F.mu, F.lo, F.hi]),
    ].join();
    if (key !== net.key) {
      net.key = key;
      for (const B of net.bodies) B.calm = 0;
    }
    const rests = (B) => {
      if ((B.driven ??= B.sticks.some((s) => s.beat || s.spin))) return false;
      if (hand?.some((o) => o.body === B) || B.nodes.some((q) => q.to))
        return (B.calm = 0) > 0;
      // where something flows or is wet, it can be moved again at any time
      if (W.at && B.nodes.some((_, i) => W.at(B.x1[2 * i], B.x1[2 * i + 1])))
        return (B.calm = 0) > 0;
      if (B.calm > 0.3) return true;
      let top = 0;
      for (const x of B.v) top = Math.max(top, Math.abs(x));
      B.calm = top < 2e-5 ? (B.calm ?? 0) + dt : 0;
      return false;
    };
    // what a robot is close to takes its steps with it (robot-touch.js)
    net.shared = Robots.leansOn(touching);
    const mine = new Set(net.shared),
      blocks = env.collide ? jellies().filter(([B]) => !mine.has(B)) : [],
      // Where there are soft blocks, all go by one clock: were one ahead of another when a frame
      // runs out of time, it would pass through where the other has not yet come to
      both = blocks.length ? net.bodies.filter((B) => B.n && !mine.has(B)) : [];
    if (both.length) {
      let due = 0;
      for (const B of both) {
        B.E0 ??= B.energy(g).reduce((a, b) => a + b);
        due = Math.max(due, (B.owe ?? 0) + dt);
      }
      // what rests, and has nothing that moves beside it, is the same at any time
      const still = new Set(both.filter(rests)),
        box = new Map(both.map((B) => [B, boxOf(B)])),
        up = both.filter((B) => !still.has(B));
      for (let i = 0; i < up.length; i++)
        for (const B of still)
          if (near(box.get(B), box.get(up[i]))) {
            still.delete(B);
            up.push(B);
          }
      const soft = blocks.filter(([B]) => up.includes(B)),
        on = up.filter((B) => !B.tris.length),
        n = Math.max(1, Math.ceil(due * 240 - 1e-9)),
        h = due / n;
      for (let i = 0; i < n && !cut && up.length; i++) {
        W.late = due = Math.max(0, due - h);
        push(soft);
        for (const B of on) B.ext = null; // last step's pushes are not this one's
        lean(on, soft, up, h, W);
        for (const B of up) Scope.inner("frame", due - ahead, B);
        cut = i < n - 1 && performance.now() - t0 > 14;
      }
      if (!up.length) due = 0;
      for (const B of both) {
        B.owe = due;
        B.ext = null;
        if (still.has(B)) Scope.inner("frame", due - ahead, B);
      }
    }
    for (const B of net.bodies) {
      if (mine.has(B)) {
        B.calm = 0;
        continue;
      }
      if (!B.n || both.includes(B)) continue;
      if (rests(B)) {
        B.owe = 0;
        Scope.inner("frame", -ahead, B);
        continue;
      }
      B.E0 ??= B.energy(g).reduce((a, b) => a + b);
      // a step is never dropped: what does not fit in this frame is owed
      const due = (B.owe = (B.owe ?? 0) + dt),
        n = Math.max(
          1,
          Math.ceil(due * (B.n > 150 || B.tris.length ? 240 : 480) - 1e-9)
        );
      for (let i = 0; i < n && !B.bad; i++) {
        if (i && performance.now() - t0 > 14) {
          cut = true;
          break;
        }
        W.late = B.owe = Math.max(0, B.owe - due / n);
        if (!B.step(due / n, W)) B.bad = true;
        Scope.inner("frame", B.owe - ahead, B);
      }
      if (B.bad && !B.told) {
        B.told = true;
        toast(
          "A bar was pulled harder than this can follow. Reset, or change it."
        );
      }
    }
    net.slow = cut;
    if (cut) {
      let owed = 0;
      for (const B of net.bodies)
        if (!mine.has(B)) owed = Math.max(owed, B.owe ?? 0);
      Pace.late(owed);
    }
    net.ms = performance.now() - t0;
    strain();
    for (const c of ckt.comps)
      if (c.type === "joint" && c.props.trace) {
        const at = now(c),
          T = (c.S ??= {}).path ?? (c.S.path = []);
        const e = T.at(-1);
        if (!e || Math.hypot(e[0] - at[0], e[1] - at[1]) > 0.012) T.push(at);
        if (T.length > 900) T.splice(0, T.length - 900);
      }
  }
  /** kg/m³ of what each place of a body is made of, for what lies in a liquid */
  function densities(B) {
    const rho = new Float64Array(B.nodes.length).fill(7850);
    for (const s of B.sticks)
      if (s.of?.props.mat)
        rho[s.a] = rho[s.b] = STUFF[s.of.props.mat]?.rho ?? 7850;
    const soft = jellies().find(([o]) => o === B)?.[3];
    if (soft) {
      for (const t of B.tris) for (const i of t.n) rho[i] = soft.props.rho;
      B.thick = soft.props.t;
    }
    return rho;
  }
  /** one step of a body by itself, to see where it would go */
  function alone(B, h, f) {
    B.E0 ??= B.energy(g).reduce((a, b) => a + b);
    B.ext = f;
    const ok = B.step(h, world());
    B.ext = null;
    return ok;
  }
  /** a step of the bodies that robots are close to, with what the robots push on each */
  function together(list, h, pushed) {
    if (!list.length) return;
    const W = world(),
      soft = env.collide ? touching().filter(([B]) => list.includes(B)) : [];
    if (soft.length) push(soft);
    for (const B of list) {
      const f = pushed.get(B);
      if (f) {
        B.ext ??= new Float64Array(B.x1.length);
        for (let i = 0; i < f.length; i++) B.ext[i] += f[i];
      }
      if (!B.bad && !B.step(h, W)) B.bad = true;
      B.ext = null;
    }
  }
  /** the soft blocks, each with its outline as places in its body */
  function jellies() {
    const all = [];
    for (const c of ckt.comps) {
      const o = c.type === "jelly" && c.S?.keys && net.at.get(c.S.keys[0]);
      if (!o) continue;
      const ring = c.S.keys.map((k) => net.at.get(k).i);
      all.push([o.body, ring, boxOf(o.body, ring), c]);
    }
    return all;
  }
  /** the box round a body, or round some of its places: [left, right, down, up] */
  function boxOf(B, some = B.nodes.keys()) {
    const X = B.x1,
      box = [1e9, -1e9, 1e9, -1e9];
    for (const i of some) {
      const r = B.nodes[i].R ?? 0;
      box[0] = Math.min(box[0], X[2 * i] - r);
      box[1] = Math.max(box[1], X[2 * i] + r);
      box[2] = Math.min(box[2], X[2 * i + 1] - r);
      box[3] = Math.max(box[3], X[2 * i + 1] + r);
    }
    return box;
  }
  const near = (a, b) =>
    a[0] < b[1] + 0.1 &&
    b[0] < a[1] + 0.1 &&
    a[2] < b[3] + 0.1 &&
    b[2] < a[3] + 0.1;
  /** soft blocks whose boxes meet */
  function touching() {
    const all = jellies();
    return all.filter((p) => all.some((q) => q !== p && near(p[2], q[2])));
  }
  /** where joints and bars are at soft blocks: [bar's body, its two joints, how far along,
   *  block's body, its two corners, how far along, the way out, the gap] */
  function touches(frames, soft, h) {
    const hits = [];
    for (const A of frames) {
      const X = A.x1,
        points = [];
      A.nodes.forEach((p, i) => {
        const wide = A.sticks.reduce(
          (r, s) => (s.a === i || s.b === i ? Math.max(r, s.wide / 2) : r),
          0
        );
        points.push([i, i, 0, Math.max(p.R ?? 0, wide)]);
      });
      for (const s of A.sticks) {
        if (s.soft) continue;
        const l = Math.hypot(
            X[2 * s.b] - X[2 * s.a],
            X[2 * s.b + 1] - X[2 * s.a + 1]
          ),
          n = Math.min(80, Math.floor(l / 0.07));
        for (let i = 1; i < n; i++) points.push([s.a, s.b, i / n, s.wide / 2]);
      }
      let far = 0;
      for (const v of A.v) far = Math.max(far, Math.abs(v));
      for (const [B, ring, box] of soft) {
        const Y = B.x1;
        let quick = far;
        for (const i of ring)
          quick = Math.max(
            quick,
            Math.abs(B.v[2 * i]),
            Math.abs(B.v[2 * i + 1])
          );
        const reach = 3 * h * (quick + 0.1);
        for (const [a, b, u, R] of points) {
          const x = (1 - u) * X[2 * a] + u * X[2 * b],
            y = (1 - u) * X[2 * a + 1] + u * X[2 * b + 1],
            r = R + reach;
          if (
            x < box[0] - r ||
            x > box[1] + r ||
            y < box[2] - r ||
            y > box[3] + r
          )
            continue;
          let inside = false,
            best = null;
          for (let k = 0; k < ring.length; k++) {
            const p = ring[k],
              q = ring[(k + 1) % ring.length],
              ax = Y[2 * p],
              ay = Y[2 * p + 1],
              dx = Y[2 * q] - ax,
              dy = Y[2 * q + 1] - ay;
            if (ay > y !== ay + dy > y && x < ax + ((y - ay) / dy) * dx)
              inside = !inside;
            const w = Math.max(
                0,
                Math.min(
                  1,
                  ((x - ax) * dx + (y - ay) * dy) / (dx * dx + dy * dy || 1e-12)
                )
              ),
              px = ax + w * dx - x,
              py = ay + w * dy - y,
              d = Math.hypot(px, py);
            if (!best || d < best[0]) best = [d, px, py, p, q, w];
          }
          const [d, px, py, p, q, w] = best;
          if (d < 1e-9 || (!inside && d >= r)) continue;
          const o = inside ? 1 / d : -1 / d;
          hits.push([
            A,
            a,
            b,
            u,
            B,
            p,
            q,
            w,
            px * o,
            py * o,
            inside ? -R - d : d - R,
          ]);
          // the block's own corners round a wide joint
          if (!inside && a === b && R > 0.03)
            for (const i of ring) {
              const cx = x - Y[2 * i],
                cy = y - Y[2 * i + 1],
                c = Math.hypot(cx, cy);
              if (c < r && (i !== p || w > 0) && (i !== q || w < 1))
                hits.push([A, a, a, 0, B, i, i, 0, cx / c, cy / c, c - R]);
            }
        }
      }
    }
    return hits;
  }
  /**
   * A step of soft blocks and of the bars and joints that lie on them. Where they touch they may not
   * come closer, and rub with μ = 0.5. The pushes that this takes are the unknowns: how each body
   * gives way to them, its own stiffness and all it carries included, follows from the matrix that
   * its step has just solved (the Schur complement). So any load is carried, on any block. The
   * pushes are found by going round them until none asks for a change (projected Gauss and Seidel),
   * the step is taken again with them, and what is still wrong is put right the same way.
   */
  function lean(frames, soft, all, h, W) {
    const step = (B) => {
        // bars alone ring faster than blocks do: two steps for one
        const n = B.ext || B.n > 150 ? 1 : 2;
        for (let i = 0; i < n; i++)
          if (!B.bad && !B.step(h / n, W)) B.bad = true;
      },
      hits = frames.length
        ? touches(
            frames,
            soft.filter(([B]) => all.includes(B)),
            h
          )
        : [];
    if (!hits.length) {
      for (const B of frames) B.rubs = null;
      return all.forEach(step);
    }
    const some = [...new Set(hits.flatMap((c) => [c[0], c[4]]))],
      before = new Map(some.map((B) => [B, [B.remember(), B.ext?.slice()]])),
      // each touch as numbers on the joints it is at: across the side, then along it
      rows = [];
    for (const [A, a, b, u, B, p, q, w, nx, ny, gap] of hits)
      for (const [x, y] of [
        [nx, ny],
        [-ny, nx],
      ])
        rows.push({
          on: [
            [A, a, 1 - u, x, y],
            [A, b, u, x, y],
            [B, p, w - 1, x, y],
            [B, q, -w, x, y],
          ].filter((e) => e[2]),
          gap,
          P: 0,
          key: `${a},${b},${u.toFixed(3)}`,
          A,
          B,
        });
    const speed = (r) =>
      r.on.reduce(
        (s, [B, i, z, x, y]) => s + z * (x * B.v[2 * i] + y * B.v[2 * i + 1]),
        0
      );
    for (let k = 0; k < rows.length; k += 2) {
      const r = rows[k],
        // what the last step ended with is a good guess
        old = r.A.rubs?.get(r.B)?.get(r.key);
      r.was = speed(r);
      rows[k + 1].was = speed(rows[k + 1]);
      if (old && r.gap < 1e-3) [r.P, rows[k + 1].P] = old;
      // a blow, for the sound of it (sounds.js only listens)
      if (net.heard && !(old?.[0] > 0) && r.was < -0.1 && -r.was * h > r.gap)
        net.heard(r, -r.was);
      // Not closer than touching at the end of the step, and never thrown back: at rest at most
      r.least = Math.min(0, (-2 * Math.max(0, r.gap)) / h - r.was);
    }
    // Sunk in by what a blow took to stop, it is let out again slowly, with energy that touching
    // has taken before and no other: what was drawn inside a block stays where it was drawn
    const lift = new Map();
    for (let k = 0; k < rows.length; k += 2) {
      const r = rows[k],
        purse = (r.A.purse ??= new WeakMap()).get(r.B) ?? 0;
      if (r.gap < -1e-3 && r.P > 0 && purse > 0 && Math.abs(r.was) < 0.02)
        lift.set(r, Math.min(0.01, (0.1 * (-r.gap - 1e-3)) / h));
    }
    let need = 0;
    for (const [r, v] of lift) need += (r.P * v) / 2;
    for (const [r, v] of lift)
      r.least =
        v * Math.min(1, (0.5 * r.A.purse.get(r.B)) / Math.max(need, 1e-12));
    const load = () => {
      for (const B of some) {
        const e = before.get(B)[1];
        B.ext ??= new Float64Array(B.x1.length);
        if (e) B.ext.set(e);
        else B.ext.fill(0);
      }
      for (const r of rows)
        if (r.P)
          for (const [B, i, z, x, y] of r.on) {
            B.ext[2 * i] += (r.P * z * x) / h;
            B.ext[2 * i + 1] += (r.P * z * y) / h;
          }
    };
    load();
    all.forEach(step);
    if (some.some((B) => B.bad)) return;
    const n = rows.length,
      G = new Float64Array(n * n);
    let known = false;
    for (let round = 0; round < 6; round++) {
      const now = rows.map(speed);
      let wrong = 0;
      for (let k = 0; k < n; k += 2) {
        const r = rows[k],
          off = r.least - now[k];
        wrong = Math.max(wrong, r.P > 0 ? Math.abs(off) : off);
        // rubbing less than it may, it must have come to rest
        const t = rows[k + 1],
          cap = 0.5 * r.P,
          v = now[k + 1];
        if (t.P < cap) wrong = Math.max(wrong, Math.min(0, -t.was) - v);
        if (t.P > -cap) wrong = Math.max(wrong, v - Math.max(0, -t.was));
        if (Math.abs(t.P) > cap * (1 + 1e-6)) wrong = 1;
      }
      if (wrong < 3e-6) break;
      if (!known) {
        known = true;
        // how each gives way to each
        G.fill(0);
        for (const B of some) {
          const mine = rows
              .map((r, k) => [k, r.on.filter((e) => e[0] === B)])
              .filter((e) => e[1].length),
            list = [...new Set(mine.flatMap((e) => e[1].map((o) => o[1])))],
            at = new Map(list.map((i, k) => [i, k])),
            m = 2 * list.length,
            C = B.yields(list);
          for (const [k, on] of mine) {
            const to = new Float64Array(m);
            for (const [, i, z, x, y] of on) {
              const c = 2 * at.get(i);
              for (let o = 0; o < m; o++)
                to[o] += z * (x * C[o * m + c] + y * C[o * m + c + 1]);
            }
            for (const [j, un] of mine)
              for (const [, i, z, x, y] of un) {
                const c = 2 * at.get(i);
                G[j * n + k] += z * (x * to[c] + y * to[c + 1]);
              }
          }
        }
      }
      const P0 = rows.map((r) => r.P);
      let top = 0;
      for (let k = 0; k < n; k++) top = Math.max(top, G[k * n + k]);
      if (!(top > 0)) break;
      const eps = 1e-9 * top;
      // how each would go with the pushes as they stand: kept up to date as one of them changes
      const go = Float64Array.from(now),
        Q = Float64Array.from(P0);
      for (let it = 0; it < 200; it++) {
        let most = 0;
        for (let k = 0; k < n; k++) {
          const own = G[k * n + k],
            v = go[k] - own * Q[k],
            was = rows[k].was;
          // v is how it would go without this push. Rubbing brings it to rest, or no further
          // back than it came: so on the whole step it can only take energy
          const cap = k & 1 ? 0.5 * Q[k - 1] : Infinity,
            goal =
              k & 1
                ? Math.max(Math.min(0, -was), Math.min(Math.max(0, -was), v))
                : rows[k].least,
            P = Math.min(
              cap,
              Math.max(k & 1 ? -cap : 0, (goal - v) / (own + eps))
            ),
            more = P - Q[k];
          if (!more) continue;
          most = Math.max(most, Math.abs(more) * own);
          Q[k] = P;
          for (let j = 0, c = k; j < n; j++, c += n) go[j] += G[c] * more;
        }
        if (most < 1e-7) break;
      }
      rows.forEach((r, k) => (r.P = Q[k]));
      if (rows.every((r, k) => Math.abs(r.P - P0[k]) * top < 3e-6)) break;
      for (const B of some) B.recall(before.get(B)[0]);
      load();
      some.forEach(step);
      if (some.some((B) => B.bad)) return;
    }
    // what touching took from them goes in the purse
    for (const A of frames) A.rubs = null;
    for (let k = 0; k < n; k += 2) {
      const r = rows[k],
        t = rows[k + 1];
      let U = 0;
      for (const e of [r, t])
        for (const [B, i, z, x, y] of e.on) {
          const x0 = before.get(B)[0].x;
          U +=
            ((e.P * z) / h) *
            (x * (B.x1[2 * i] - x0[2 * i]) +
              y * (B.x1[2 * i + 1] - x0[2 * i + 1]));
        }
      r.A.purse.set(r.B, (r.A.purse.get(r.B) ?? 0) - U);
      if (!r.P) continue;
      const kept = (r.A.rubs ??= new Map());
      if (!kept.has(r.B)) kept.set(r.B, new Map());
      kept.get(r.B).set(r.key, [r.P, t.P]);
    }
  }
  /** a corner that is inside another block is pushed out of its nearest side, and rubs */
  // How hard, for each kg and m (s⁻²), and how much it loses (s⁻¹). It must not hang on the length
  // of the step: with h⁻² the short step that ends a frame threw two blocks apart at 400 m/s
  const STIFF = 7000,
    LOSS = 36;
  function push(soft) {
    for (const [B] of soft) (B.ext ??= new Float64Array(B.x1.length)).fill(0);
    const boxes = soft.map(([B, ring]) => {
      const X = B.x1;
      let l = 1e300,
        r = -1e300,
        d = 1e300,
        u = -1e300;
      for (const i of ring) {
        const x = X[2 * i],
          y = X[2 * i + 1];
        if (x < l) l = x;
        if (x > r) r = x;
        if (y < d) d = y;
        if (y > u) u = y;
      }
      return [l, r, d, u];
    });
    for (let m = 0; m < soft.length; m++)
      for (let n = 0; n < soft.length; n++) {
        const [A, ra] = soft[m],
          [B, rb] = soft[n],
          [l, r, d0, u0] = boxes[n],
          near = boxes[m];
        if (
          A === B ||
          near[1] < l ||
          near[0] > r ||
          near[3] < d0 ||
          near[2] > u0
        )
          continue;
        const X = B.x1;
        for (const i of ra) {
          const x = A.x1[2 * i],
            y = A.x1[2 * i + 1];
          if (x < l || x > r || y < d0 || y > u0) continue;
          let inside = false,
            best = null;
          for (let k = 0; k < rb.length; k++) {
            const a = rb[k],
              b = rb[(k + 1) % rb.length],
              ax = X[2 * a],
              ay = X[2 * a + 1],
              dx = X[2 * b] - ax,
              dy = X[2 * b + 1] - ay;
            if (ay > y !== ay + dy > y && x < ax + ((y - ay) / dy) * dx)
              inside = !inside;
            const l2 = dx * dx + dy * dy || 1e-12,
              u = Math.max(
                0,
                Math.min(1, ((x - ax) * dx + (y - ay) * dy) / l2)
              ),
              px = ax + u * dx - x,
              py = ay + u * dy - y,
              d = Math.hypot(px, py);
            if (!best || d < best[0]) best = [d, px, py, a, b, u];
          }
          if (!inside || best[0] < 1e-9) continue;
          const [d, px, py, a, b, u] = best,
            nx = px / d,
            ny = py / d,
            m = Math.min(A.mass[i], B.mass[a], B.mass[b]),
            k = m * STIFF,
            vx = A.v[2 * i] - (1 - u) * B.v[2 * a] - u * B.v[2 * b],
            vy = A.v[2 * i + 1] - (1 - u) * B.v[2 * a + 1] - u * B.v[2 * b + 1],
            N = Math.max(0, k * d - m * LOSS * (vx * nx + vy * ny)),
            vt = -vx * ny + vy * nx,
            T = -Math.sign(vt) * Math.min(0.5 * N, m * LOSS * Math.abs(vt)),
            fx = N * nx - T * ny,
            fy = N * ny + T * nx;
          A.ext[2 * i] += fx;
          A.ext[2 * i + 1] += fy;
          B.ext[2 * a] -= (1 - u) * fx;
          B.ext[2 * a + 1] -= (1 - u) * fy;
          B.ext[2 * b] -= u * fx;
          B.ext[2 * b + 1] -= u * fy;
        }
      }
  }
  /** motors of the circuit turn their crank in step with the current */
  let owe = 0;
  let ahead = 0;
  function withMotors(h) {
    if (!net.motors) return;
    for (const B of net.bodies)
      for (const s of B.sticks) {
        const M = s.spin?.motor;
        if (!M) continue;
        const n = M.props.ratio || 1;
        M.S.om = n * s.spin.is;
        s.spin.T = n * (M.props.K * (M.S.bar ?? 0) - M.props.b * M.S.om);
      }
    owe += h;
    if (owe >= 1 / 700) {
      ahead = h; // this step of the circuit's is not in the graphs yet
      step(owe);
      owe = ahead = 0;
    }
  }
  /** what is pulled past its strength gives way */
  function strain() {
    let broke = false;
    for (const list of net.of.values()) {
      const c = list[0][1].of;
      if (!STUFFED.has(c.type) || c.S.broken) continue;
      const q = solid(c),
        euler =
          c.type === "link" || c.type === "actuator"
            ? (Math.PI ** 2 * q.E * q.I) / gap(c) ** 2
            : Infinity;
      let top = 0,
        bent = 0;
      const [body] = list[0],
        // how hard it is bent: inside a beam, and where a weld holds its end
        moments = body.bends
          .filter((b) => b.of === c || b.on?.includes(c))
          .map((b) => [b, b.c * Math.hypot(b.X ?? 0, b.Y ?? 0)]);
      for (const [B, s] of list) {
        let M = 0;
        for (const [b, m] of moments)
          if (
            m > M &&
            (b.weld
              ? b.node === s.a || b.node === s.b
              : b.i === s.i || b.i === s.i + 1)
          )
            M = m;
        // one face is pulled by the bend and the other pushed; each has its own limit
        const N = s.N / q.A,
          sig = (M * q.r) / q.I,
          pulled = (N + sig) / q.pull,
          pushed = (sig - N) / q.push,
          u = Math.max(pulled, pushed, -s.N / euler);
        bent = Math.max(bent, M);
        if (u > top) {
          top = u;
          c.S.worst = s.i + 1;
        }
        if (u > 1 && B.t > 0.05 && !c.props.safe) {
          c.S.broken = s.i + 1;
          c.S.how =
            -s.N / euler > 1
              ? "buckled"
              : sig > Math.abs(N)
                ? "bent until it broke"
                : pulled > pushed
                  ? "pulled apart"
                  : "crushed";
          broke = true;
        }
      }
      c.S.bent = bent;
      c.S.load = top;
      if (c.S.broken) toast(`${TYPES[c.type].name}: ${c.S.how}.`);
    }
    if (broke) wire();
  }
  function reset() {
    hand = null;
    for (const c of ckt.comps) if (deck(c)) c.S = undefined;
    wire(true);
  }
  /** where a part is now */
  const now = (c) => {
    const o = net.at.get(c.id);
    return o ? [o.body.x1[2 * o.i], o.body.x1[2 * o.i + 1]] : [c.x, c.y];
  };
  const place = (key) => {
    const o = net.at.get(key);
    return [o.body.x1[2 * o.i], o.body.x1[2 * o.i + 1]];
  };
  /** the line a stick runs along now */
  const path = (c) => {
    const [a, b] = ends(c);
    if (!a || !b) return [];
    const out = [now(a)];
    for (let i = 1; i < pieces(c); i++)
      if (net.at.has(`${c.id}#${i}`)) out.push(place(`${c.id}#${i}`));
    out.push(now(b));
    return out;
  };

  // ---------------------------------------------------------------- by hand
  function box(c) {
    if (c.type === "slope") return [c.props.w / 2 / ckt.u, 0.6];
    if (c.type === "wall") {
      const a = (c.props.deg * Math.PI) / 180,
        [co, si] = [Math.abs(Math.cos(a)), Math.abs(Math.sin(a))],
        [l, t] = [c.props.w / 2 / ckt.u, c.props.thick / 200 / ckt.u];
      return [co * l + si * t, si * l + co * t].map((v) => Math.max(v, 0.6));
    }
    if (c.type === "jelly")
      return [c.props.w / 2 / ckt.u, c.props.h / 2 / ckt.u];
    if (c.type === "joint") return [0.6, 0.6];
    const [a, b] = ends(c);
    return a && b
      ? [
          Math.abs(a.x - b.x) / 2 / ckt.u + 0.3,
          Math.abs(a.y - b.y) / 2 / ckt.u + 0.3,
        ]
      : [0.5, 0.5];
  }
  const toSeg = ([x, y], [ax, ay], [bx, by]) => {
    const u = bx - ax,
      v = by - ay,
      s = Math.max(
        0,
        Math.min(1, ((x - ax) * u + (y - ay) * v) / (u * u + v * v || 1))
      );
    return Math.hypot(ax + s * u - x, ay + s * v - y);
  };
  function inside(c, at) {
    const tol = (view[1] - view[0]) / calcHost.clientWidth; // metres a pixel
    if (c.type === "joint") {
      const [x, y] = now(c);
      return (
        Math.hypot(at[0] - x, at[1] - y) <
        Math.max(11 * tol, c.props.m > 0 ? ballR(c) : 0)
      );
    }
    if (deck(c)) {
      const [X, Y] = spot(c),
        a = (c.props.deg * Math.PI) / 180,
        u = [(Math.cos(a) * c.props.w) / 2, (Math.sin(a) * c.props.w) / 2];
      return (
        toSeg(at, [X - u[0], Y - u[1]], [X + u[0], Y + u[1]]) <
        Math.max(9 * tol, (c.props.thick ?? 0) / 200)
      );
    }
    if (c.type === "jelly") {
      const P = c.S?.keys?.map(place) ?? [];
      let odd = false;
      for (let i = 0, j = P.length - 1; i < P.length; j = i++)
        if (
          P[i][1] > at[1] !== P[j][1] > at[1] &&
          at[0] <
            ((P[j][0] - P[i][0]) * (at[1] - P[i][1])) / (P[j][1] - P[i][1]) +
              P[i][0]
        )
          odd = !odd;
      return odd;
    }
    const L = path(c);
    for (let i = 1; i < L.length; i++)
      if (toSeg(at, L[i - 1], L[i]) < 8 * tol) return true;
    return false;
  }
  /** the + beside a chosen joint, in pixels */
  const plusAt = () => {
    if (ckt.path.length || ckt.sel.size !== 1) return null;
    const c = compBy([...ckt.sel][0]);
    if (c?.type !== "joint") return null;
    const [X, Y] = toPx(...now(c));
    return [X + 22, Y - 22, c];
  };
  const jointNear = (at, not, px = 14) => {
    const tol = ((view[1] - view[0]) / calcHost.clientWidth) * px;
    let best = null,
      bd = tol;
    for (const c of joints()) {
      if (c === not) continue;
      const [x, y] = now(c),
        d = Math.hypot(at[0] - x, at[1] - y);
      if (d < bd) [bd, best] = [d, c];
    }
    return best;
  };
  function grabPlus(e) {
    const p = plusAt();
    if (!p) return null;
    const [X, Y] = evPx(e);
    return Math.hypot(X - p[0], Y - p[1]) < 13 ? p[2] : null;
  }
  /** a pull while time runs: a spring from the pointer to the joint, or to the nearest speck */
  function grab(c, m, list = [c]) {
    const all = [];
    for (const one of list) {
      const o = take(one, m);
      if (!o || all.some((p) => p.body && p.body === o.body && p.i === o.i))
        continue;
      // several keep their places to each other
      const [x, y] = o.floor ? spot(one) : [o.body.x1[2 * o.i], o.body.x1[2 * o.i + 1]]; // prettier-ignore
      [o.dx, o.dy] = o.floor || list.length > 1 ? [x - m.x, y - m.y] : [0, 0];
      all.push(o);
    }
    if (!all.length) return false;
    hand = all;
    pull(m);
    return true;
  }
  function take(c, m) {
    if (deck(c)) return { floor: c };
    let o = net.at.get(c.id);
    if (c.type !== "joint") {
      let bd = Infinity;
      for (const [key, q] of net.at) {
        const mine =
          key.startsWith(c.id + "#") ||
          (STICK.has(c.type) && (key === c.a || key === c.b));
        if (!mine || q.body.nodes[q.i].hold === 2) continue;
        const [x, y] = place(key),
          d = Math.hypot(x - m.x, y - m.y);
        if (d < bd) [bd, o] = [d, q];
      }
    }
    if (!o) return null;
    const node = o.body.nodes[o.i];
    const key = [...net.at].find(
      ([, q]) => q.body === o.body && q.i === o.i
    )[0];
    return { key, body: o.body, i: o.i, carry: node.hold === 2 ? node : null };
  }
  function pull(m) {
    for (const o of hand ?? []) {
      o.x = m.x + o.dx;
      o.y = m.y + o.dy;
      if (o.carry) o.carry.to = [o.x, o.y];
    }
  }
  function letGo() {
    for (const o of hand ?? []) if (o.carry) o.carry.to = null;
    hand = null;
  }
  /** two joints become one */
  function merge(gone, keep) {
    for (const c of ckt.comps)
      if (STICK.has(c.type)) {
        if (c.a === gone.id) c.a = keep.id;
        if (c.b === gone.id) c.b = keep.id;
      }
    ckt.comps = ckt.comps.filter(
      (c) => c !== gone && !(STICK.has(c.type) && c.a === c.b)
    );
    if (gone.props.hold === "pin") keep.props.hold = "pin";
    keep.props.m += gone.props.m;
  }
  function dropped(list) {
    for (const c of list) {
      if (c.type !== "joint" || !ckt.comps.includes(c)) continue;
      const o = joints().find(
        (j) =>
          j !== c &&
          !list.includes(j) &&
          Math.hypot(j.x - c.x, j.y - c.y) < 0.3 * ckt.u
      );
      if (o) {
        merge(c, o);
        // one of many that were moved: the others stay chosen
        if (ckt.sel.size < 2) ckt.sel.clear();
        ckt.sel.delete(c.id);
        ckt.sel.add(o.id);
      }
    }
    wire(!playing);
  }
  let kind = "link";
  /** a new stick between two joints, or from a joint to an empty place */
  function draw1(from, m) {
    const at = [m.x, m.y],
      to = jointNear(at, from) ?? addComp("joint", snap(m.x), snap(m.y));
    if (to === from) return;
    remember();
    addComp(kind, 0, 0, {}, { a: from.id, b: to.id });
    ckt.sel = new Set([to.id]);
  }
  /** a part from the list: sticks bring joints of their own, or take those they land on */
  function put(type, m) {
    if (!STICK.has(type)) return addComp(type, m.x, m.y);
    // what is pulled out of its + next: another of its kind, but no second motor
    kind = type === "crank" ? "link" : type;
    const half = 3 * ckt.u,
      J = (x, y) => jointNear([x, y], null, 18) ?? addComp("joint", x, y);
    const a = J(m.x - half, m.y);
    let b = J(m.x + half, m.y);
    if (a === b) b = addComp("joint", m.x + half, m.y);
    if (type === "crank") a.props.hold = "pin";
    return addComp(type, 0, 0, {}, { a: a.id, b: b.id });
  }

  // ---------------------------------------------------------------- the picture
  const SHADE = {
    steel: "#aab4c0",
    alu: "#cfd8e1",
    ti: "#b7b4bd",
    oak: "#d8b487",
    concrete: "#c9c5bd",
    cfrp: "#59626e",
    nylon: "#e9e4d2",
    rubber: "#6d5a5a",
    bond: "#9fd3c7",
  };
  const heat = (u, N) => {
    // red pulls, blue pushes; the stronger, the nearer to giving way
    const a = Math.min(1, Math.max(0, u) ** 0.5);
    return N > 0 ? `rgba(214,48,49,${a})` : `rgba(37,99,235,${a})`;
  };
  function lines(o, pts, colour, w) {
    o.strokeStyle = colour;
    o.lineWidth = w;
    o.beginPath();
    pts.forEach((p, i) => o[i ? "lineTo" : "moveTo"](p[0], p[1]));
    o.stroke();
  }
  function drawStick(m, c) {
    const o = octx,
      P = path(c).map((p) => m.px(...p));
    if (
      P.length < 2 ||
      !P.every((p) => Math.abs(p[0]) < 1e5 && Math.abs(p[1]) < 1e5)
    )
      return;
    const on = ckt.sel.has(c.id),
      S = c.S ?? {},
      seg = net.of.get(c.id) ?? [],
      N = seg.length ? seg[Math.floor(seg.length / 2)][1].N : 0;
    o.lineCap = o.lineJoin = "round";
    if (S.broken) {
      o.setLineDash([5, 5]);
      const cut = pieces(c) > 1 ? S.broken : 0;
      if (cut) {
        o.setLineDash([]);
        lines(o, P.slice(0, cut), on ? SEL : INK, 3);
        lines(o, P.slice(cut), on ? SEL : INK, 3);
      } else lines(o, P, "#a0aec0", 2);
      o.setLineDash([]);
      return;
    }
    const w = STUFFED.has(c.type)
      ? Math.max(
          c.type === "cord" ? 1.6 : 6,
          Math.min(26, (c.props.d / 1000) * m.scale)
        )
      : 2;
    if (c.type === "fspring") return coilSpring(o, P[0], P[1], on ? SEL : INK);
    if (c.type === "cord") {
      lines(
        o,
        P,
        on ? SEL : c.props.mat === "rubber" ? "#6d4c41" : "#4a5568",
        w
      );
      if (layers.forces && S.load > 0.002)
        lines(o, P, heat(S.load, 1), w + 0.6);
      return;
    }
    lines(o, P, on ? SEL : INK, w + 2.4);
    lines(o, P, SHADE[c.props.mat ?? "steel"], w);
    if (layers.forces && S.load > 1e-4) lines(o, P, heat(S.load, N), w);
    const [a, b] = [P[0], P.at(-1)];
    if (c.type === "actuator") {
      const mid = [a[0] + 0.55 * (b[0] - a[0]), a[1] + 0.55 * (b[1] - a[1])];
      lines(o, [a, mid], on ? SEL : INK, w + 8);
      lines(o, [a, mid], "#7b8794", w + 5.6);
    }
    if (c.type === "crank") {
      const r = Math.hypot(b[0] - a[0], b[1] - a[1]);
      o.strokeStyle = on ? SEL : INK;
      o.fillStyle = "rgba(170,180,192,0.22)";
      o.lineWidth = 1.6;
      o.beginPath();
      o.arc(a[0], a[1], r, 0, 7);
      o.fill();
      o.stroke();
      const s = seg[0]?.[1].spin,
        om = s?.is ?? 0;
      if (Math.abs(om) > 0.05) {
        const t = -Math.atan2(b[1] - a[1], b[0] - a[0]),
          q = Math.sign(om);
        o.beginPath();
        o.arc(a[0], a[1], 0.62 * r, -(t + q * 0.5), -(t + q * 1.5), q > 0);
        o.stroke();
        const z = t + q * 1.5,
          [x, y] = [
            a[0] + 0.62 * r * Math.cos(z),
            a[1] - 0.62 * r * Math.sin(z),
          ],
          d = z + (q * Math.PI) / 2;
        for (const e of [2.5, -2.5]) {
          o.beginPath();
          o.moveTo(x, y);
          o.lineTo(x + 7 * Math.cos(d + e), y - 7 * Math.sin(d + e));
          o.stroke();
        }
      }
    }
    if (
      layers.labels &&
      layers.forces &&
      seg.length &&
      (on || net.of.size < 24) &&
      Math.abs(N) > 1
    ) {
      const i = P.length >> 1,
        q = P[i - 1],
        r = P[i],
        l = Math.hypot(r[0] - q[0], r[1] - q[1]) || 1;
      if (Math.hypot(b[0] - a[0], b[1] - a[1]) < 46) return;
      o.font = "11px system-ui";
      o.textAlign = "center";
      o.textBaseline = "middle";
      const side = q[0] > r[0] ? -1 : 1,
        x = (q[0] + r[0]) / 2 + ((r[1] - q[1]) / l) * side * (w / 2 + 11),
        y = (q[1] + r[1]) / 2 - ((r[0] - q[0]) / l) * side * (w / 2 + 11);
      o.strokeStyle = "rgba(255,255,255,0.9)";
      o.lineWidth = 3;
      const T = short(Math.abs(N), "N");
      // along its bar, so that no two bars' words can meet
      o.save();
      o.translate(x, y);
      o.rotate(Math.atan((r[1] - q[1]) / (r[0] - q[0] || 1e-9)));
      o.strokeText(T, 0, 0);
      o.fillStyle = N > 0 ? "#b91c1c" : "#1d4ed8";
      o.fillText(T, 0, 0);
      o.restore();
    }
  }
  function coilSpring(o, a, b, colour) {
    const L = Math.hypot(b[0] - a[0], b[1] - a[1]) || 1,
      [i, j] = [(b[0] - a[0]) / L, (b[1] - a[1]) / L],
      n = 10,
      pts = [a, [a[0] + 0.12 * L * i, a[1] + 0.12 * L * j]];
    for (let k = 0; k < n; k++) {
      const u = 0.12 + (0.76 * (k + 0.5)) / n,
        s = (k % 2 ? 1 : -1) * 7;
      pts.push([a[0] + u * L * i - s * j, a[1] + u * L * j + s * i]);
    }
    pts.push([a[0] + 0.88 * L * i, a[1] + 0.88 * L * j], b);
    lines(o, pts, colour, 1.8);
  }
  /** which way a support stands off a joint: down, or where no bar runs through it */
  function clearOf(c, m) {
    const [X, Y] = m.px(...now(c)),
      ways = [];
    for (const s of ckt.comps)
      if (STICK.has(s.type) && (s.a === c.id || s.b === c.id)) {
        const l = path(s).map((q) => m.px(...q));
        if (l.length < 2) continue;
        const [x, y] = s.a === c.id ? l[1] : l.at(-2);
        ways.push(Math.atan2(y - Y, x - X));
      }
    let best = 0,
      most = -1;
    // down, up, right, left: turned from down, as the canvas turns
    for (const turn of [0, Math.PI, -Math.PI / 2, Math.PI / 2]) {
      const d = Math.min(3, ...ways.map((a) => Math.abs(Math.atan2(Math.sin(a - turn - Math.PI / 2), Math.cos(a - turn - Math.PI / 2))))); // prettier-ignore
      if (d > 0.9) return turn;
      if (d > most + 0.05) [most, best] = [d, turn];
    }
    return best;
  }
  function drawJoint(m, c) {
    const o = octx,
      [X, Y] = m.px(...now(c)),
      on = ckt.sel.has(c.id),
      p = c.props;
    o.strokeStyle = on ? SEL : INK;
    o.lineWidth = 1.8;
    if (c.S?.path?.length > 1) {
      o.save();
      o.setLineDash([]);
      lines(
        o,
        c.S.path.map((q) => m.px(...q)),
        "rgba(213,63,140,0.65)",
        1.8
      );
      o.restore();
      o.strokeStyle = on ? SEL : INK;
      o.lineWidth = 1.8;
    }
    const floor =
      p.hold === "pin" &&
      net.floors.find((F) => F.on.includes(net.at.get(c.id)));
    if (floor) {
      // bolted to a floor: its foot lies on it
      o.save();
      o.translate(X, Y);
      o.rotate((-floor.c.props.deg * Math.PI) / 180);
      o.fillStyle = "#fff";
      for (const [x, y, w, h] of [
        [-14, 0, 28, 5],
        [-7, -9, 14, 9],
      ]) {
        o.fillRect(x, y - 2, w, h);
        o.strokeRect(x, y - 2, w, h);
      }
      o.restore();
    } else if (p.hold) {
      const slide = p.hold === "slide";
      o.save();
      o.translate(X, Y);
      o.rotate(slide ? -((p.ang ?? 0) * Math.PI) / 180 : clearOf(c, m));
      o.fillStyle = "#fff";
      o.beginPath();
      o.moveTo(0, 0);
      o.lineTo(-10, 16);
      o.lineTo(10, 16);
      o.closePath();
      o.fill();
      o.stroke();
      if (slide) {
        for (const x of [-5.5, 5.5]) {
          o.beginPath();
          o.arc(x, 19.5, 3.2, 0, 7);
          o.stroke();
        }
      }
      const y = slide ? 23.5 : 16;
      o.beginPath();
      o.moveTo(-15, y);
      o.lineTo(15, y);
      for (let x = -12; x <= 15; x += 6) {
        o.moveTo(x, y);
        o.lineTo(x - 5, y + 6);
      }
      o.stroke();
      o.restore();
    }
    const r = p.m > 0 ? Math.max(7, ballR(c) * m.scale) : 5;
    o.fillStyle = p.m > 0 ? MASS : "#fff";
    o.beginPath();
    p.stiff ? o.rect(X - 6, Y - 6, 12, 12) : o.arc(X, Y, r, 0, 7);
    o.fill();
    o.stroke();
    if (p.m > 0 && layers.labels && r > 6) {
      o.fillStyle = INK;
      o.font = "11px system-ui";
      // in it where there is room, else under it: a bar may leave it on either side
      const T = mass(p.m),
        fits = o.measureText(T).width < 2 * r - 8;
      if (fits) o.fillStyle = "#fff";
      o.textAlign = "center";
      o.textBaseline = fits ? "middle" : "top";
      o.fillText(T, X, fits ? Y : Y + r + 5);
    }
  }
  function drawJelly(m, c) {
    if (!c.S?.keys) return;
    const o = octx,
      P = c.S.keys.map((k) => m.px(...place(k)));
    o.beginPath();
    P.forEach((p, i) => o[i ? "lineTo" : "moveTo"](...p));
    o.closePath();
    o.fillStyle = "rgba(72,187,120,0.28)";
    o.fill();
    // each triangle by the push or pull in it, in a few strokes
    const bins = new Map(),
      { body: B } = net.at.get(c.S.keys[0]),
      X = B.x1;
    for (const { n, J } of B.tris) {
      const q = Math.max(-5, Math.min(5, Math.round((J - 1) * 40)));
      if (!bins.has(q)) bins.set(q, []);
      bins.get(q).push(n.map((i) => m.px(X[2 * i], X[2 * i + 1])));
    }
    for (const [q, list] of bins) {
      o.beginPath();
      for (const [a, b, e] of list) {
        o.moveTo(...a);
        o.lineTo(...b);
        o.lineTo(...e);
        o.closePath();
      }
      if (layers.forces && q) {
        o.fillStyle =
          q > 0
            ? `rgba(214,48,49,${0.11 * q})`
            : `rgba(37,99,235,${-0.11 * q})`;
        o.fill();
      }
      o.strokeStyle = "rgba(39,103,73,0.28)";
      o.lineWidth = 1;
      o.stroke();
    }
    o.beginPath();
    P.forEach((p, i) => o[i ? "lineTo" : "moveTo"](...p));
    o.closePath();
    o.strokeStyle = ckt.sel.has(c.id) ? SEL : "#276749";
    o.lineWidth = 2;
    o.stroke();
  }
  const WALLS = { steel: "#c3cad3", glass: "#d5e9ee", concrete: "#d3cfc6", oak: "#e2c9a3" }; // prettier-ignore
  function drawWall(m, c) {
    const o = octx,
      [X, Y] = m.px(...spot(c)),
      l = c.props.w * m.scale,
      t = Math.max(3, (c.props.thick / 100) * m.scale);
    o.save();
    o.translate(X, Y);
    o.rotate((-c.props.deg * Math.PI) / 180);
    o.fillStyle = WALLS[c.props.mat] ?? WALLS.steel;
    o.strokeStyle = ckt.sel.has(c.id) ? SEL : "#6b7683";
    o.lineWidth = ckt.sel.has(c.id) ? 2 : 1.2;
    o.beginPath();
    o.roundRect(-l / 2, -t / 2, l, t, Math.min(3, t / 3));
    o.fill();
    o.stroke();
    if (c.props.mat === "glass" && t > 5) {
      o.strokeStyle = "rgba(255,255,255,0.8)";
      o.beginPath();
      o.moveTo(-l / 2 + 4, -t / 4);
      o.lineTo(l / 2 - 4, -t / 4);
      o.stroke();
    }
    o.restore();
  }
  function drawSlope(m, c) {
    const o = octx,
      a = (c.props.deg * Math.PI) / 180,
      h = c.props.w / 2,
      [x, y] = spot(c),
      A = m.px(x - h * Math.cos(a), y - h * Math.sin(a)),
      B = m.px(x + h * Math.cos(a), y + h * Math.sin(a)),
      L = Math.hypot(B[0] - A[0], B[1] - A[1]),
      [i, j] = [(B[0] - A[0]) / L, (B[1] - A[1]) / L];
    o.strokeStyle = ckt.sel.has(c.id) ? SEL : INK;
    o.lineWidth = 2;
    o.beginPath();
    o.moveTo(...A);
    o.lineTo(...B);
    o.stroke();
    o.lineWidth = 1;
    o.beginPath();
    for (let s = 6; s < L; s += 9) {
      o.moveTo(A[0] + s * i, A[1] + s * j);
      o.lineTo(A[0] + (s - 6) * i - 7 * j, A[1] + (s - 6) * j + 7 * i);
    }
    o.stroke();
  }
  let swing = null; // the shape of a tone that is being shown
  /** a tone's shape about where it rests, larger and slower than it is */
  function drawSwing(m) {
    const f = swing?.some[swing.k];
    if (!f || !ckt.sel.has(swing.c.id) || !ckt.comps.includes(swing.c)) return;
    const { x, sticks } = swing;
    let [a, b, c, d] = [Infinity, -Infinity, Infinity, -Infinity];
    for (let i = 0; i < x.length; i += 2) {
      a = Math.min(a, x[i]);
      b = Math.max(b, x[i]);
      c = Math.min(c, x[i + 1]);
      d = Math.max(d, x[i + 1]);
    }
    const size = 0.12 * Math.hypot(b - a, d - c);
    octx.save();
    octx.strokeStyle = "#805ad5";
    octx.lineCap = "round";
    for (const [far, wide] of [
      [size * Math.sin(performance.now() / 320), 3],
      [size, 1],
      [-size, 1],
    ]) {
      octx.lineWidth = wide;
      octx.setLineDash(wide === 1 ? [4, 4] : []);
      octx.beginPath();
      const at = (i) =>
        m.px(x[2 * i] + far * f.u[2 * i], x[2 * i + 1] + far * f.u[2 * i + 1]);
      for (const s of sticks) {
        octx.moveTo(...at(s.a));
        octx.lineTo(...at(s.b));
      }
      octx.stroke();
    }
    octx.restore();
  }
  /** what holds up the frame that is chosen, at every support, and the weight it carries */
  function drawSupports(m) {
    for (const B of net.bodies) {
      const mine = [...ckt.sel].some((id) => {
        const c = byIdC(id);
        return (
          c && (c.type === "joint" || STICK.has(c.type)) && bodyOf(c) === B
        );
      });
      if (!mine || !B.n) continue;
      const held = joints()
        .filter((c) => c.props.hold && net.at.get(c.id)?.body === B)
        .map((c) => [now(c), B.support(net.at.get(c.id).i, g)]);
      if (!held.length) continue;
      const all = B.mass.reduce((a, b) => a + b, 0),
        mid = [0, 1].map(
          (k) => B.mass.reduce((s, q, i) => s + q * B.x1[2 * i + k], 0) / all
        ),
        most = Math.max(all * g, ...held.map(([, [x, y]]) => Math.hypot(x, y)));
      if (!(most > 1e-9)) continue;
      const word = (F) => short(Math.hypot(...F), "N");
      const W = [0, -all * g];
      if (g) arrow(m, mid, W, 60 / most, "#8d6e63", word(W));
      for (const [at, [x, y, turn]] of held) {
        if (Math.hypot(x, y) > 1e-3 * most)
          arrow(m, at, [x, y], 60 / most, "#7b3fa0", word([x, y]));
        if (!(Math.abs(turn) > 1e-6 * most)) continue;
        // the clamp's turning, as a bent arrow round it
        const [X, Y] = m.px(...at),
          r = 24,
          q = Math.sign(turn),
          z = Math.PI - q * 1.1,
          end = [X + r * Math.cos(z), Y - r * Math.sin(z)],
          d = z + (q * Math.PI) / 2;
        octx.beginPath();
        octx.arc(X, Y, r, -(Math.PI + q * 1.1), -z, q > 0);
        octx.strokeStyle = octx.fillStyle = "#7b3fa0";
        octx.lineWidth = 2;
        octx.stroke();
        octx.beginPath();
        octx.moveTo(end[0] + 5 * Math.cos(d), end[1] - 5 * Math.sin(d));
        for (const e of [2.5, -2.5])
          octx.lineTo(
            end[0] + 6 * Math.cos(d + e),
            end[1] - 6 * Math.sin(d + e)
          );
        octx.fill();
        if (layers.labels) {
          octx.font = "11px system-ui";
          octx.textAlign = "right";
          octx.textBaseline = "middle";
          octx.fillText(short(Math.abs(turn), "N·m"), X - r - 8, Y);
          octx.textAlign = "left";
          octx.textBaseline = "alphabetic";
        }
      }
    }
  }
  function drawAll(m) {
    drawSwing(m);
    if (ckt.path.length) return;
    for (const c of ckt.comps) if (c.type === "slope") drawSlope(m, c);
    for (const c of ckt.comps) if (c.type === "wall") drawWall(m, c);
    for (const c of ckt.comps) if (c.type === "jelly") drawJelly(m, c);
    for (const c of ckt.comps) if (STICK.has(c.type)) drawStick(m, c);
    for (const c of ckt.comps) if (c.type === "joint") drawJoint(m, c);
    if (layers.forces) drawSupports(m);
    for (const { body: B, i, carry, x, y } of hand ?? []) {
      if (!B || carry) continue;
      octx.setLineDash([4, 4]);
      lines(octx, [m.px(B.x1[2 * i], B.x1[2 * i + 1]), m.px(x, y)], SEL, 1.6);
      octx.setLineDash([]);
    }
    const p = plusAt();
    if (p && !cdrag) {
      octx.fillStyle = "#2563eb";
      octx.beginPath();
      octx.arc(p[0], p[1], 9, 0, 7);
      octx.fill();
      lines(
        octx,
        [
          [p[0] - 4, p[1]],
          [p[0] + 4, p[1]],
        ],
        "#fff",
        2
      );
      lines(
        octx,
        [
          [p[0], p[1] - 4],
          [p[0], p[1] + 4],
        ],
        "#fff",
        2
      );
    }
  }

  // ---------------------------------------------------------------- what is said about them
  function panel(c, box, button, row) {
    const pick = (words, key, list, first, then) => {
      const el = document.createElement("select");
      for (const [v, n] of list)
        el.append(new Option(n, v, false, v === (c.props[key] ?? first)));
      el.onchange = () => {
        remember();
        c.props[key] = el.value;
        then?.();
        editedCircuit();
        renderPanel();
      };
      row(words, el);
    };
    const tick = (words, key, flip) => {
      const el = document.createElement("input");
      el.type = "checkbox";
      el.checked = flip ? !c.props[key] : !!c.props[key];
      el.onchange = () => {
        remember();
        c.props[key] = flip ? !el.checked : el.checked;
        if (key === "trace" && c.S) c.S.path = [];
        editedCircuit();
      };
      row(words, el);
    };
    if (c.type === "joint") {
      pick(
        "is",
        "hold",
        [
          ["", "free to move"],
          ["pin", "held in place"],
          ["slide", "on a rail"],
        ],
        ""
      );
      if (c.props.hold === "slide") {
        const el = document.createElement("input");
        el.type = "number";
        el.value = c.props.ang ?? 0;
        el.onchange = () => {
          remember();
          c.props.ang = +el.value || 0;
          editedCircuit();
        };
        row("the rail's tilt", el, "°");
      }
      tick("welded: bars keep their angles", "stiff");
      tick("draws its path", "trace");
    }
    if (STUFFED.has(c.type)) {
      pick(
        "made of",
        "mat",
        [
          ...Object.entries(STOCK).map(([k, v]) => [k, v[0]]),
          ["bond", "the bond on the Atoms level"],
        ],
        "steel",
        () => c.props.mat === "bond" && window.levelSB?.(true)
      );
      if (c.props.mat === "bond")
        button(box, "Go to its bond", () => window.goLevel("bond"));
      tick("can break", "safe", true);
    }
    if (c.type === "jelly") tick("top edge held", "held");
    if (c.type === "wall") {
      const line = document.createElement("label"),
        pick = document.createElement("select");
      line.className = "vrow";
      for (const [k, t] of [
        ["steel", "steel: no light or electric field comes through"],
        ["glass", "glass: both come through"],
        ["concrete", "concrete"],
        ["oak", "wood"],
      ])
        pick.append(new Option(t, k));
      pick.value = c.props.mat ?? "steel";
      pick.onchange = () => {
        remember();
        c.props.mat = pick.value;
        renderPanel();
      };
      line.append("made of ", pick);
      box.append(line);
    }
    if (deck(c)) return;
    button(box, "Its own tones", () => {
      const B = bodyOf(c);
      if (!B) return;
      if (B.n > (B.tris.length ? 600 : 170))
        return toast("Too many pieces to work out its tones here.");
      const T = new FrameCore.Body(
        B.nodes.map((p, i) => ({ ...p, x: B.x1[2 * i], y: B.x1[2 * i + 1] })),
        B.sticks.map((s) => ({ ...s, L1: undefined })),
        B.bends.map((b) => ({ ...b })),
        B.tris.map((q) => ({ ...q, F0: undefined }))
      );
      // what nothing holds has no rest to go to: a loose block rings about its own shape
      if (T.nodes.some((p) => p.hold)) T.settle({ g });
      else if (T.tris.length) {
        // held by two of its points only so that it cannot drift while it finds that shape
        const X = B.x1,
          z = T.nodes.length - 1,
          R = new FrameCore.Body(
            T.nodes.map((p, i) =>
              i === 0
                ? { ...p, hold: 2 }
                : i === z
                  ? {
                      ...p,
                      hold: 1,
                      ang: Math.atan2(X[2 * z + 1] - X[1], X[2 * z] - X[0]),
                    }
                  : { ...p }
            ),
            [],
            [],
            T.tris.map((q) => ({ ...q, F0: undefined }))
          );
        if (R.settle({ g: 0 })) T.x1.set(R.x1);
      }
      const few = T.tris.length ? T.lowest(5) : null,
        all = few?.list ?? T.tones(true),
        top = few?.top ?? all.at(-1).w2,
        some = all.filter((x) => x.w2 > 1e-9 * top && x.w2 > 1e-6).slice(0, 5);
      c.S ??= {};
      c.S.tones = some.map((x) => Math.sqrt(x.w2) / 2 / Math.PI);
      c.S.loose = all.filter((x) => x.w2 < -1e-9 * top).length;
      swing = c.S.loose
        ? null
        : {
            c,
            was: JSON.stringify(c.props),
            x: T.x1,
            // of a soft block, its outline
            sticks: [
              ...T.sticks,
              ...ckt.comps.flatMap((q) =>
                q.type === "jelly" && bodyOf(q) === B
                  ? q.S.keys.map((k, i, all) => ({
                      a: net.at.get(k).i,
                      b: net.at.get(all[(i + 1) % all.length]).i,
                    }))
                  : []
              ),
            ],
            some,
            k: 0,
          };
      circuitLive();
      renderPanel();
    });
    if (swing?.c === c && swing.was !== JSON.stringify(c.props)) swing = null; // another beam now
    if (swing?.c === c && swing.some.length) {
      // how it moves at each of them
      const row = document.createElement("div");
      row.className = "measure";
      swing.some.forEach((x, k) => {
        const b = document.createElement("button");
        b.textContent = short(Math.sqrt(x.w2) / 2 / Math.PI, "Hz");
        b.title = "show how it moves at this tone, much larger and slower";
        b.setAttribute("aria-pressed", swing.k === k);
        b.onclick = () => {
          swing.k = swing.k === k ? -1 : k;
          [...row.children].forEach((z, j) =>
            z.setAttribute("aria-pressed", swing?.k === j)
          );
        };
        row.append(b);
      });
      box.append(row);
    }
  }
  const bodyOf = (c) =>
    net.at.get(c.id)?.body ??
    net.of.get(c.id)?.[0]?.[0] ??
    net.at.get(`${c.id}#0.0`)?.body;
  /** a joint's or a bar's middle: [x, y, vx, vy] now, or null */
  function motion(c) {
    const o = net.at.get(c.id);
    if (o) {
      const { x1, v } = o.body,
        k = 2 * o.i;
      return [x1[k], x1[k + 1], v[k], v[k + 1]];
    }
    const s = net.of.get(c.id);
    if (!s?.length || !s[0][0]?.x1) return null;
    const [B, i] = s[s.length >> 1],
      { a, b } = B.sticks[i] ?? {};
    if (a === undefined) return null;
    const mid = (A, k) => (A[2 * a + k] + A[2 * b + k]) / 2;
    return [mid(B.x1, 0), mid(B.x1, 1), mid(B.v, 0), mid(B.v, 1)];
  }
  function live(c, out) {
    if (!has(c)) return;
    const S = c.S ?? {},
      B = bodyOf(c);
    if (deck(c)) return;
    if (c.type === "joint" && B) {
      const { i } = net.at.get(c.id),
        v = Math.hypot(B.v[2 * i], B.v[2 * i + 1]);
      if (c.props.hold) {
        const [x, y, turn] = B.support(i, g);
        out.push(
          `held by  ${short(x, "N")} across, ${short(y, "N")} up`,
          ...(B.bends.some((q) => q.w.length === 2 && q.w[0][0] === i)
            ? [
                `         ${short(Math.abs(turn), "N·m")} ${turn < 0 ? "clockwise" : "anticlockwise"}`,
              ]
            : [])
        );
        if (c.props.hold === "slide") out.push(`speed    ${short(v, "m/s")}`);
      } else out.push(`speed    ${short(v, "m/s")}`);
    }
    if (STICK.has(c.type)) {
      const seg = net.of.get(c.id);
      if (S.broken) out.push(`${S.how}. Reset puts it back`);
      else if (seg?.length) {
        const N = seg[seg.length >> 1][1].N;
        out.push(
          `force    ${short(Math.abs(N), "N")} ${N > 0 ? "pulls" : "pushes"}`,
          `length   ${short(gap(c), "m")} as drawn`
        );
        if (STUFFED.has(c.type)) {
          const q = solid(c);
          out.push(
            ...(S.bent > 0
              ? [`bends it ${short(S.bent, "N·m")} at the most`]
              : []),
            `load     ${(100 * (S.load ?? 0)).toPrecision(3)} % of what it bears`,
            `mass     ${mass(q.rho * q.A * gap(c))}`
          );
          if (c.type === "link" || c.type === "actuator")
            out.push(
              `buckles  at ${short((Math.PI ** 2 * q.E * q.I) / gap(c) ** 2, "N")} (Euler)`
            );
          if (c.props.mat === "bond")
            out.push(
              bondStuff()
                ? `E        ${short(q.E, "Pa")} from the bond`
                : "no Morse well on the Atoms level: steel stands in"
            );
        }
        const s = seg[0][1].spin;
        if (s)
          out.push(
            `turning  ${(s.is / 2 / Math.PI).toFixed(3)} a second`,
            `torque   ${short(s.now ?? 0, "N·m")}`,
            `power    ${short((s.now ?? 0) * s.is, "W")}`
          );
      }
    }
    if (!B) return;
    const F = (B.free ??= B.n <= 130 ? B.freedom() : null);
    if (F && c.type !== "jelly")
      out.push(
        F.ways
          ? `the whole can move in ${F.ways} way${F.ways > 1 ? "s" : ""}`
          : "the whole is rigid",
        ...(F.spare > 0
          ? [
              F.welded
                ? `held ${F.spare} time${F.spare > 1 ? "s" : ""} more than it needs`
                : `and could spare ${F.spare} bar${F.spare > 1 ? "s" : ""}`,
            ]
          : [])
      );
    const [T, V] = B.energy(g);
    out.push(`T        ${short(T, "J")}`, `V        ${short(V, "J")}`);
    if (!B.touched && B.E0 !== null)
      out.push(
        `balance  ${(T + V - B.E0 - B.Win + B.Wloss).toExponential(1)} J`
      );
    if (S.tones)
      out.push(
        S.loose
          ? "it does not rest steadily here"
          : `tones    ${S.tones.map((x) => short(x, "Hz")).join(", ") || "none: it moves freely"}`
      );
    if (net.slow) out.push("slowed to keep up");
  }
  /** a chosen group's bars and joints, for a copy: old ids to new ones */
  function relink(copies, as) {
    for (const c of copies)
      if (STICK.has(c.type)) {
        c.a = as.get(c.a) ?? c.a;
        c.b = as.get(c.b) ?? c.b;
      }
  }
  /** a joint that is chosen by its bar moves with it */
  /** grams for the light, kilograms for the rest, however heavy */
  const mass = (m) =>
    m >= 1 ? `${+m.toPrecision(3)} kg` : short(m * 1000, "g");
  const withEnds = (list) => {
    const all = new Set(list);
    for (const c of list)
      if (STICK.has(c.type)) for (const e of ends(c)) if (e) all.add(e);
    // what stands in a vacuum chamber goes with it
    for (const c of list)
      if (Vacuum.has(c)) {
        for (const x of Vacuum.contents(c)) all.add(x);
        for (const x of Vacuum.wallsOf(c) ?? [])
          if (ckt.comps.includes(x)) all.add(x);
      }
    // and so does the space, when all of its walls go
    for (const c of ckt.comps)
      if (
        Vacuum.has(c) &&
        !all.has(c) &&
        Vacuum.wallsOf(c)?.every((x) => all.has(x))
      ) {
        all.add(c);
        for (const x of Vacuum.contents(c)) all.add(x);
      }
    return [...all].filter((c) => !STICK.has(c.type));
  };
  const cranks = () =>
    ckt.comps
      .filter((c) => c.type === "crank")
      .map((c, i) => ({ key: "crank:" + c.id, name: `Crank ${i + 1}` }));
  return {
    motion,
    bodyOf,
    TYPES,
    deck,
    spot,
    path,
    STICK,
    STOCK,
    net,
    has,
    wire,
    step,
    alone,
    together,
    withMotors,
    reset,
    box,
    inside,
    grabPlus,
    grab,
    pull,
    letGo,
    dropped,
    draw1,
    put,
    drawAll,
    panel,
    live,
    relink,
    withEnds,
    cranks,
    now,
    jointNear,
    path,
    solid,
    get kind() {
      return kind;
    },
  };
})();

for (const [k, v] of Object.entries(Frames.TYPES)) {
  Hydro.PARTS[k] = {};
  if (Circuit.PARTS[k]) throw Error(`two parts are called ${k}`);
  Circuit.PARTS[k] = { ...v, pins: [], group: "Bars, ropes and soft things" };
}
{
  const R = String.raw,
    bar = [
      [
        "Motion energy of a straight bar, from its two ends",
        R`T=\frac{m}{6}\left(\left|\vec{v}_{a}\right|^{2}+\vec{v}_{a}\cdot\vec{v}_{b}+\left|\vec{v}_{b}\right|^{2}\right)`,
      ],
      [
        "Its pull, and when it bends out (Euler)",
        R`N=\frac{EA}{L}\left(\ell-L\right),\qquad N_{c}=-\frac{\pi^{2}EI}{L^{2}}`,
      ],
    ],
    whole = [
      "Every joint, with the force of each bar as an unknown",
      R`\frac{d}{dt}\frac{\partial T}{\partial\dot{\vec{r}}_{i}}+\frac{\partial V}{\partial\vec{r}_{i}}+\sum_{k}N_{k}\frac{\partial\ell_{k}}{\partial\vec{r}_{i}}=\vec{Q}_{i}`,
    ],
    ways = [
      "Ways left to move",
      R`f=n-\operatorname{rank}\frac{\partial\ell_{k}}{\partial q_{j}}`,
    ];
  Object.assign(MATTER_EQS, {
    joint: [
      whole,
      ways,
      ["Its own tones", R`\det\left(\mathbf{K}-\omega^{2}\mathbf{M}\right)=0`],
    ],
    link: [...bar, whole],
    actuator: [
      [
        "Its length is driven",
        R`L\left(t\right)=L_{0}\left(1+a\sin\left(2\pi ft+\varphi\right)\right)`,
      ],
      ...bar,
    ],
    crank: [
      [
        "The motor's work",
        R`P=\tau\omega,\qquad\left|\tau\right|\le\tau_{\text{max}}`,
      ],
      ...bar,
    ],
    beam: [
      [
        "How a beam bends and rings (Euler and Bernoulli)",
        R`\rho A\frac{\partial^{2}y}{\partial t^{2}}+EI\frac{\partial^{4}y}{\partial x^{4}}=q\left(x\right)`,
      ],
      ["The energy in its bend", R`V=\frac{1}{2}\int_{0}^{L}EI\kappa^{2}\,ds`],
      ["The most stress in it", R`\sigma=\frac{N}{A}+\frac{Mr}{I}`],
    ],
    cord: [
      [
        "Waves along it",
        R`\frac{\partial^{2}y}{\partial t^{2}}=\frac{N}{\rho A}\frac{\partial^{2}y}{\partial x^{2}},\qquad f_{n}=\frac{n}{2L}\sqrt{\frac{N}{\rho A}}`,
      ],
      [
        "It pulls, and never pushes",
        R`N=\frac{EA}{L}\max\left(0,\ell-L\right)`,
      ],
    ],
    fspring: [
      ["Hooke's law, with damping", R`N=k\left(\ell-L\right)+c\dot{\ell}`],
    ],
    wall: [],
    slope: [
      ["Contact and friction (Coulomb)", R`N\ge0,\qquad\left|F\right|\le\mu N`],
    ],
    jelly: [
      [
        "The energy of a piece stretched by F (neo-Hookean)",
        R`W=\frac{\mu}{2}\left(\left|\mathbf{F}\right|^{2}-2-2\ln J\right)+\frac{\lambda}{2}\ln^{2}J,\qquad J=\det\mathbf{F}`,
      ],
      [
        "Its two moduli, for a sheet",
        R`\mu=\frac{E}{2\left(1+\nu\right)},\qquad\lambda=\frac{E\nu}{1-\nu^{2}}`,
      ],
    ],
  });
}
Object.assign(CKT_HELP, {
  joint:
    "Bars turn freely round it. Choose it and pull a new bar out of the +. Drop it on another joint and they are one. While time runs you pull it; pause, and you change the design.",
  link: "Straight, and only pulled or pushed. Red pulls, blue pushes, stronger near its limit.",
  beam: "Bends under load and rings when struck. Weld its joint to clamp it.",
  cord: "Pulls but never pushes. Make it shorter than the gap (a minus number) and it is a tight string.",
  fspring: "Pulls when stretched, pushes when pressed.",
  actuator: "Its length goes to and fro by itself, as strongly as it must.",
  crank:
    "The motor at its held joint turns it. A motor of a circuit can turn it instead: choose this crank there.",
  wall: "Solid on both sides. Walls, floors and bars that close all round make a space: click in it to take its air out, or to cool it.",
  slope: "Joints and soft blocks rest on it, slide and rub.",
  jelly: "Rubber-like: squeeze it, drop it, hang it by its top edge.",
});
Object.assign(SYM, {
  joint(c) {
    ring(c, 0.45);
  },
  link(c) {
    line(c, -1.2, -0.5, 1.2, 0.5);
    c.moveTo(-1.05, -0.5);
    c.arc(-1.3, -0.55, 0.25, 0, 7);
    c.moveTo(1.55, 0.55);
    c.arc(1.3, 0.55, 0.25, 0, 7);
  },
  beam(c) {
    line(c, -1.5, 0.9, -1.5, -0.5);
    c.moveTo(-1.5, 0.35);
    c.quadraticCurveTo(0.2, 0.35, 1.5, -0.6);
    c.moveTo(-1.5, 0.05);
    c.quadraticCurveTo(0.2, 0.05, 1.4, -0.85);
  },
  cord(c) {
    c.moveTo(-1.5, 0.6);
    c.quadraticCurveTo(0, -1.6, 1.5, 0.6);
  },
  fspring(c) {
    c.moveTo(-1.6, 0);
    [-0.4, 0.4, -0.4, 0.4, -0.4, 0.4].forEach((y, i) =>
      c.lineTo(-1 + 0.4 * i, y)
    );
    c.lineTo(1.6, 0);
  },
  actuator(c) {
    c.rect(-1.5, -0.35, 1.7, 0.7);
    line(c, 0.2, 0, 1.6, 0);
  },
  crank(c) {
    ring(c, 0.95);
    line(c, 0, 0, 0.65, 0.65);
    c.moveTo(0.2, 0);
    c.arc(0, 0, 0.2, 0, 7);
  },
  wall(c) {
    c.rect(-0.3, -1.3, 0.6, 2.6);
  },
  slope(c) {
    line(c, -1.5, -0.7, 1.5, 0.6);
    for (let i = 0; i < 6; i++)
      line(
        c,
        -1.3 + 0.5 * i,
        -0.61 + 0.217 * i,
        -1.35 + 0.5 * i,
        -0.95 + 0.217 * i
      );
  },
  jelly(c) {
    c.moveTo(-1, -0.7);
    c.quadraticCurveTo(-1.35, 0, -0.9, 0.7);
    c.quadraticCurveTo(0, 0.95, 0.9, 0.7);
    c.quadraticCurveTo(1.35, 0, 1, -0.7);
    c.closePath();
  },
});
