/*
 * Water in pipes: tanks, pumps, valves, nozzles and gauges, joined by hoses drawn like
 * wires. Every joint has one total pressure φ = p + ½ρv² + ρgy, so height is the height
 * on the page. Every part gives its flow from the φ at its two ends, with real losses:
 * Darcy and Weisbach's formula, with the friction factor of Colebrook and White.
 *
 * The joints are solved together by Newton's method, once a step, with the water's
 * inertia in the pipes. Water is taken as incompressible, so there is no water hammer.
 */
const Hydro = (() => {
  const RHO = 998.2, // kg/m³ and Pa·s at 20 °C
    MU = 1.0016e-3,
    TINY = 1e-15; // what a shut part lets through, m³/s per Pa
  const round = (mm) => (Math.PI * (mm / 1000) ** 2) / 4;
  /** friction factor of a full pipe */
  function friction(Re, rough) {
    if (Re < 1e-9) return 0;
    const rubbed = (re) => {
      // Haaland's guess, then Colebrook's equation itself, x = 1/√λ
      let x = -1.8 * Math.log10((rough / 3.7) ** 1.11 + 6.9 / re);
      for (let i = 0; i < 3; i++) {
        const u = rough / 3.7 + (2.51 * x) / re,
          f = x + 2 * Math.log10(u);
        x -= f / (1 + (2 * 2.51) / re / (u * Math.LN10));
      }
      return 1 / (x * x);
    };
    if (Re <= 2300) return 64 / Re;
    if (Re >= 4000) return rubbed(Re);
    // between the two nobody can say; a straight line joins them
    const s = (Re - 2300) / 1700;
    return (1 - s) * (64 / 2300) + s * rubbed(4000);
  }
  /** loss of total pressure in a pipe at flow Q ≥ 0 */
  function pipeLoss(p, Q) {
    const D = p.D / 1000,
      A = round(p.D),
      v = Q / A,
      Re = (RHO * v * D) / MU;
    if (Re < 2300)
      return (
        (128 * MU * p.L * Q) / (Math.PI * D ** 4) +
        ((p.K ?? 0) * RHO * v * v) / 2
      );
    return (
      ((friction(Re, p.rough / p.D) * p.L) / D + (p.K ?? 0)) * 0.5 * RHO * v * v
    );
  }
  /**
   * A bend, a gap or an end: K of the speed's ½ρv². Creeping water loses more than that, K(1 + 75/Re):
   * so the loss falls evenly to nothing with the flow, and a dead end comes to rest.
   */
  const turb = (K, A) => {
    const slow = (K * 75 * MU) / (2 * A * Math.sqrt((4 * A) / Math.PI));
    return (Q) => (K * RHO * Q * Q) / (2 * A * A) + slow * Q;
  };
  /** at a tank's wall: half of ½ρv² to get into the hose, all of it lost in the still water */
  const mouth = (p) => ({
    loss: turb(1, round(p.D)),
    out: turb(0.5, round(p.D)),
  });
  /** no more than `most` can pass: what is not there cannot flow */
  const upTo = (loss, most) => (Q) => loss(Q) + 1e14 * Math.max(0, Q - most);
  /** Q ≥ 0 with loss(Q) + I·Q = d, for a rising loss; and dQ/dd */
  function invert(loss, I, d, guess) {
    let lo = 0,
      hi = Math.max(guess, 1e-9);
    while (loss(hi) + I * hi < d && hi < 1e6) {
      lo = hi;
      hi *= 4;
    }
    let Q = Math.min(Math.max(guess, lo), hi),
      s = 1;
    for (let i = 0; i < 60; i++) {
      const f = loss(Q) + I * Q - d;
      if (f > 0) hi = Q;
      else lo = Q;
      const e = Math.max(1e-12, Q * 1e-6);
      s = Math.max(1e-30, (loss(Q + e) - loss(Q)) / e + I);
      let n = Q - f / s;
      if (!(n > lo && n < hi)) n = (lo + hi) / 2;
      if (Math.abs(n - Q) <= 1e-12 * Q + 1e-18) {
        Q = n;
        break;
      }
      Q = n;
    }
    return [Q, 1 / s];
  }
  const has = (c) => c.type in PARTS,
    only = (c) => has(c) && !PARTS[c.type].wired;
  /** flows from one joint to the next, or from a joint to a fixed φ */
  const PARTS = {
    main: {},
    wtank: {},
    pipe: {},
    valve: {},
    checkv: {},
    pump: { wired: 2 },
    venturi: {},
    standpipe: {},
    pgauge: {},
    flowm: {},
    nozzle: {},
    jack: {},
    intake: {},
  };
  // other shelves add their own parts to the list, to be left out of the wiring: they carry no water
  const WET = new Set(Object.keys(PARTS)),
    wet = (c) => WET.has(c.type);
  /** pins of a part that carry water */
  const waterPin = (c, k) =>
    PARTS[c.type]?.air ?? (has(c) && k >= (PARTS[c.type].wired ?? 0)); // "air": hoses for gas (pumps.js)
  const net = {
    nodes: 0,
    of: new Map(),
    links: [],
    phi: new Float64Array(0),
    hoses: new Set(),
  };
  /** joints from the hoses */
  function wire() {
    net.of.clear();
    net.hoses.clear();
    net.links = [];
    for (const W of ckt.wires)
      if (W.some(([id]) => PARTS[compBy(id, ckt)?.type]?.air)) net.hoses.add(W);
    const comps = ckt.comps.filter((c) => has(c) && !PARTS[c.type].air);
    net.comps = comps;
    if (!comps.length) return;
    const up = new Map(),
      find = (k) => {
        while (up.get(k) !== k) k = up.get(k);
        return k;
      },
      add = (k) => up.has(k) || up.set(k, k);
    for (const [[a, i], [b, j]] of ckt.wires) {
      add(`${a}.${i}`);
      add(`${b}.${j}`);
      up.set(find(`${a}.${i}`), find(`${b}.${j}`));
    }
    for (const c of ckt.comps)
      if (c.type === "label" && c.props.name) {
        add(`${c.id}.0`);
        add("#" + c.props.name);
        up.set(find(`${c.id}.0`), find("#" + c.props.name));
      }
    const no = new Map(),
      node = (c, k) => {
        const key = `${c.id}.${k}`;
        add(key);
        const r = find(key);
        if (!no.has(r)) no.set(r, no.size);
        const n = no.get(r);
        net.of.set(key, n);
        return n;
      };
    for (const c of comps) {
      const S = (c.S ??= Circuit.fresh(c)),
        n = [];
      Circuit.pinsOf(c).forEach(
        (_, k) => (n[k] = waterPin(c, k) ? node(c, k) : -1)
      );
      S.w ??= {};
      c.wn = n;
    }
    ckt.wires.forEach((W) => {
      const r = find(`${W[0][0]}.${W[0][1]}`);
      if (no.has(r)) net.hoses.add(W);
    });
    // a first guess: at every joint the water just stands there
    net.phi = new Float64Array(no.size);
    for (const c of comps)
      c.wn.forEach((i, k) => {
        if (i >= 0) net.phi[i] = RHO * g * pinY(c, k);
      });
    net.nodes = no.size;
  }
  const pinY = (c, k) => pinAt(c, k)[1];
  /** the water tank's box and level */
  function tankOf(c) {
    const p = c.props,
      W = p.w * ckt.u,
      H = p.h * ckt.u,
      area = W * p.deep;
    c.S ??= {};
    c.S.w ??= {};
    const S = c.S.w;
    S.V ??= (area * H * p.full) / 100;
    const level = Math.min(H, S.V && (S.V + (S.under ?? 0)) / area);
    return {
      W,
      H,
      area,
      x0: c.x - W / 2,
      y0: c.y - H / 2,
      level,
      top: c.y - H / 2 + level,
      S,
    };
  }
  const tubUnder = (c) =>
    ckt.comps.find((t) => {
      if (t.type !== "tub") return false;
      const B = tubOf(t);
      return c.x > B.x0 && c.x < B.x0 + B.W && c.y > B.y0 && c.y < B.y0 + B.H;
    });
  /**
   * What joins what this step. A link: a, b (joint numbers, b = −1 for a fixed φ),
   * loss(Q), out(Q) for the way from b to a where that differs, inertia I (Pa·s/m³ over the step),
   * push (added φ), and key for its flow.
   */
  function links(dt) {
    const out = [],
      G = RHO * g;
    for (const c of net.comps) {
      const p = c.props,
        S = c.S.w,
        n = c.wn;
      const add = (k, a, b, loss, more) =>
        out.push({ c, k, a, b, loss, I: 0, push: 0, fix: 0, ...more });
      switch (c.type) {
        case "main":
          add("Q", n[0], -1, mouth(p).loss, {
            out: mouth(p).out,
            fix: p.p * 1000 + G * pinY(c, 0),
          });
          break;
        case "wtank": {
          const T = tankOf(c);
          const { loss, out } = mouth(p),
            // both outlets draw on the same water
            half = T.S.V / dt / 2;
          // an empty tank can still be filled from below
          for (const k of [0, 1])
            add("Q" + k, n[k], -1, loss, {
              out: upTo(out, half),
              fix: G * Math.max(T.top, T.y0),
              oneWay: T.S.V <= 0 ? 1 : 0,
            });
          break;
        }
        case "pipe": {
          const I = (RHO * p.L) / round(p.D) / dt;
          add("Q", n[0], n[1], (Q) => pipeLoss(p, Q), {
            I,
            push: I * (S.Q ?? 0),
          });
          break;
        }
        case "valve": {
          const o = Math.min(1, Math.max(0, p.open / 100));
          if (o > 1e-4)
            add(
              "Q",
              n[0],
              n[1],
              turb(0.2 + (1 / o ** 2 - 1) * 1.6, round(p.D))
            );
          else S.Q = 0;
          break;
        }
        case "checkv":
          add("Q", n[0], n[1], turb(2, round(p.D)), { oneWay: -1 });
          break;
        case "flowm":
          add("Q", n[0], n[1], turb(0.1, round(p.D)));
          break;
        case "venturi": {
          const A1 = round(p.D1),
            A2 = round(p.D2);
          add("Q", n[0], n[1], turb(0.06, A2));
          // the thin tubes feel the pressure at the wall, not the moving water's all
          const v2 = (S.Q ?? 0) ** 2,
            tube = (Q) => 3e8 * Q;
          add("t1", n[2], n[0], tube, { push: (RHO * v2) / (2 * A1 * A1) });
          add("t2", n[3], n[0], tube, { push: (RHO * v2) / (2 * A2 * A2) });
          break;
        }
        case "pump": {
          // a gear pump: each turn moves D, and a little slips back
          const d = (p.D * 1e-6) / (2 * Math.PI),
            slip = Math.max(1e-14, p.slip * 1e-9);
          add("s", n[2], n[3], (Q) => Q / slip);
          out.push({ c, k: "d", a: n[2], b: n[3], source: d * (c.S.om ?? 0) });
          break;
        }
        case "standpipe": {
          const A = round(p.D),
            h = S.h ?? 0,
            // the water that stands in it has to be set moving too
            I = (RHO * h) / A / dt,
            still = 2e4 + (dt * G) / A;
          add("Q", n[0], -1, (Q) => still * Q + (RHO * Q * Q) / (2 * A * A), {
            out: upTo((Q) => still * Q, (h * A) / dt),
            I,
            push: I * (S.Q ?? 0),
            fix: G * (pinY(c, 0) + h),
            oneWay: h <= 0 ? 1 : 0,
          });
          break;
        }
        case "nozzle": {
          const A = round(p.D);
          add("Q", n[0], -1, turb(1.04, A), {
            fix: G * (c.y + 0.0),
            oneWay: 1,
          });
          break;
        }
        case "jack": {
          const A = round(p.D),
            x = S.x ?? 0,
            v = S.v ?? 0;
          // M(v′ − v)/dt = φA − ρg(y + x + v′dt)A − Mg − cv′, with Q = v′A, where M is the load and
          // the water under it. Turned on its side it lifts nothing; upside down its load hangs
          const up = TURN[(c.r ?? 0) % 4][0],
            at = (p.M * g * up) / A,
            all = p.M + RHO * A * x,
            M = all / A / dt,
            // upside down, the load runs away with it: what holds that back is only what is new
            loss = (Q) =>
              ((p.c + all / dt) / A / A + (G * dt * Math.max(0, up)) / A) * Q;
          add("Q", n[0], -1, upTo(loss, (Math.max(0, p.stroke - x) * A) / dt), {
            out: upTo(loss, (x * A) / dt),
            fix: G * (pinY(c, 0) + x * up) + at - M * v,
            oneWay: x <= 0 ? 1 : x >= p.stroke ? -1 : 0,
          });
          break;
        }
        case "intake": {
          const t = tubUnder(c),
            B = t && tubOf(t);
          S.tub = t;
          if (B && isWater(B.main) && B.top > c.y)
            add("Q", n[0], -1, mouth(p).loss, {
              out: upTo(mouth(p).out, B.kg / RHO / dt),
              fix: G * B.top,
            });
          else S.Q = 0;
          break;
        }
      }
    }
    return out;
  }
  /** flow through a link at the present φ, and its slope */
  function flow(L, phi) {
    if (L.source !== undefined) return [L.source, 0];
    const d = phi[L.a] - (L.b < 0 ? L.fix : phi[L.b]) + L.push,
      s = d < 0 ? -1 : 1;
    // oneWay 1: only from a on; −1 likewise, for links between joints it means a → b
    const shut =
      L.b < 0
        ? (L.oneWay === 1 && d < 0) || (L.oneWay === -1 && d > 0)
        : L.oneWay && d < 0;
    if (shut) return [TINY * d, TINY];
    const loss = d < 0 && L.out ? L.out : L.loss,
      [Q, k] = invert(loss, L.I, Math.abs(d), Math.abs(L.Q ?? 0) || 1e-6);
    return [s * Q, Math.min(k, 1e3)];
  }
  function solveFor(dt) {
    const n = net.nodes,
      phi = net.phi,
      was = phi.slice(),
      LK = links(dt),
      J = new Float64Array(n * n),
      r = new Float64Array(n);
    const balance = () => {
      J.fill(0);
      r.fill(0);
      for (const L of LK) {
        const [Q, k] = flow(L, phi);
        L.Q = Q;
        r[L.a] += Q;
        J[L.a * n + L.a] += k;
        if (L.b >= 0) {
          r[L.b] -= Q;
          J[L.b * n + L.b] += k;
          J[L.a * n + L.b] -= k;
          J[L.b * n + L.a] -= k;
        }
      }
      let e = 0;
      for (let i = 0; i < n; i++) {
        J[i * n + i] += TINY;
        // a joint that nothing flows to keeps the pressure it had
        r[i] += TINY * (phi[i] - was[i]);
        e += r[i] * r[i];
      }
      return Math.sqrt(e);
    };
    let e = balance();
    const old = new Float64Array(n);
    for (let it = 0; it < 60 && e > 1e-13; it++) {
      const dx = gauss(J, r, n);
      if (!dx) break;
      old.set(phi);
      // Every flow rises with the pressure that drives it, so the pressures that balance are the
      // bottom of one valley (Millar's content), and the way Newton points goes down it. How far to
      // go is where the slope along that way is gone. The size of what is left over is no guide: it
      // may have to grow on the way
      const slope = (t) => {
        for (let i = 0; i < n; i++) phi[i] = old[i] - t * dx[i];
        e = balance();
        let s = 0;
        for (let i = 0; i < n; i++) s += r[i] * dx[i];
        return s;
      };
      let s0 = 0;
      for (let i = 0; i < n; i++) s0 += r[i] * dx[i];
      let lo = 0,
        hi = Infinity,
        t = 1;
      for (let j = 0; j < 40; j++) {
        const s = slope(t);
        if (e <= 1e-13 || Math.abs(s) <= 0.3 * s0) break;
        if (s > 0) lo = t;
        else hi = t;
        t = hi < Infinity ? (lo + hi) / 2 : 2 * t;
        if (hi - lo < 1e-15 * hi) break;
      }
    }
    net.err = e;
    return LK;
  }
  function gauss(A, b, n) {
    const M = Float64Array.from(A),
      x = Float64Array.from(b);
    for (let i = 0; i < n; i++) {
      let p = i;
      for (let k = i + 1; k < n; k++)
        if (Math.abs(M[k * n + i]) > Math.abs(M[p * n + i])) p = k;
      const d = M[p * n + i];
      if (!(Math.abs(d) > 0)) return null;
      if (p !== i) {
        for (let k = i; k < n; k++)
          [M[i * n + k], M[p * n + k]] = [M[p * n + k], M[i * n + k]];
        [x[i], x[p]] = [x[p], x[i]];
      }
      for (let k = i + 1; k < n; k++) {
        const f = M[k * n + i] / d;
        if (!f) continue;
        for (let j = i; j < n; j++) M[k * n + j] -= f * M[i * n + j];
        x[k] -= f * x[i];
      }
    }
    for (let i = n - 1; i >= 0; i--) {
      for (let j = i + 1; j < n; j++) x[i] -= M[i * n + j] * x[j];
      x[i] /= M[i * n + i];
    }
    return x;
  }
  /** one step: flows first, then what they fill, empty, lift and turn */
  function step(dt) {
    if (!net.comps?.length || !(dt > 0)) return;
    for (const L of solveFor(dt)) {
      const { c, k, Q } = L,
        p = c.props,
        S = c.S.w;
      S[k] = Q;
      switch (c.type) {
        case "wtank":
          S.V = Math.max(0, S.V + Q * dt);
          break;
        case "standpipe":
          S.h = Math.max(0, (S.h ?? 0) + (Q * dt) / round(p.D));
          if (S.h > p.tall) {
            spill(
              c.x,
              pinY(c, 0) + p.tall,
              (S.h - p.tall) * round(p.D) * RHO,
              0.2,
              0.3
            );
            S.h = p.tall;
          }
          break;
        case "jack": {
          const A = round(p.D);
          S.v = Q / A;
          S.x = (S.x ?? 0) + S.v * dt;
          if (S.x <= 0 || S.x >= p.stroke) {
            S.x = Math.min(p.stroke, Math.max(0, S.x));
            S.v = 0;
          }
          break;
        }
        case "intake":
          if (S.tub) {
            const kg = S.tub.S.kg,
              all = Object.values(kg).reduce((a, b) => a + b, 0),
              more = Q * RHO * dt;
            // what is drawn is the mixture; what comes back is water
            if (more > 0) kg.tap = (kg.tap ?? 0) + more;
            else
              for (const j in kg)
                kg[j] *= Math.max(0, 1 + more / Math.max(all, 1e-9));
          }
          break;
        case "nozzle":
          if (Q > 1e-9) spray(c, Q, dt);
          break;
      }
    }
    for (const c of net.comps) {
      if (c.type === "pump") {
        const S = c.S.w,
          p = c.props;
        S.Q = (S.s ?? 0) + (S.d ?? 0);
        S.dp = net.phi[c.wn[3]] - net.phi[c.wn[2]];
        // what the water asks of the shaft
        c.S.load = -((p.D * 1e-6) / (2 * Math.PI)) * S.dp;
      }
      if (c.type === "wtank") {
        const T = tankOf(c),
          full = T.area * T.H - (T.S.under ?? 0);
        if (T.S.V > full) {
          T.S.side = -(T.S.side ?? 1);
          spill(
            c.x + T.S.side * (T.W / 2 + 0.02),
            T.y0 + T.H,
            (T.S.V - full) * RHO,
            0.25 * T.S.side,
            0
          );
          T.S.V = full;
        }
      }
    }
  }
  function spill(x, y, kg, vx, vy) {
    if (kg > 0) ckt.drops.push({ x, y, vx, vy, kg, of: "tap", age: 0 });
  }
  /** a jet: drops that together carry the flow, at the speed it leaves with */
  function spray(c, Q, dt) {
    const S = c.S.w,
      v = Q / round(c.props.D),
      a = Optics.angle(c);
    S.owe = (S.owe ?? 0) + dt * 110;
    S.kg = (S.kg ?? 0) + Q * RHO * dt;
    while (S.owe > 1) {
      S.owe--;
      const kg = S.kg / (Math.floor(S.owe) + 1),
        t = a + (Math.random() - 0.5) * 0.03,
        late = Math.random() * 0.009;
      S.kg -= kg;
      ckt.drops.push({
        x: c.x + 0.28 * Math.cos(a) + v * late * Math.cos(t),
        y: c.y + 0.28 * Math.sin(a) + v * late * Math.sin(t),
        vx: v * Math.cos(t),
        vy: v * Math.sin(t),
        kg,
        of: "tap",
        age: 0,
      });
    }
  }
  /** drops that fall into a tank */
  function catches(dt) {
    if (!ckt.drops.length) return;
    for (const c of net.comps ?? []) {
      if (c.type !== "wtank") continue;
      const T = tankOf(c);
      for (const d of ckt.drops)
        if (
          !d.dead &&
          d.x > T.x0 &&
          d.x < T.x0 + T.W &&
          d.y < T.top &&
          d.y - Math.min(0, d.vy) * dt > T.y0 - 0.1
        ) {
          T.S.V += d.kg / RHO;
          d.dead = true;
        }
    }
  }
  /** flow into a part at a pin, m³/s, for the markers in the hoses */
  function into(c, k) {
    if (PARTS[c.type]?.air) return Pumps.into(c, k);
    const S = c.S?.w;
    if (!S) return 0;
    switch (c.type) {
      case "wtank":
        return S["Q" + k] ?? 0;
      case "venturi":
        return k === 0
          ? (S.Q ?? 0)
          : k === 1
            ? -(S.Q ?? 0)
            : (S["t" + (k - 1)] ?? 0);
      case "pump":
        return k === 2 ? (S.Q ?? 0) : k === 3 ? -(S.Q ?? 0) : 0;
      case "pipe":
      case "valve":
      case "checkv":
      case "flowm":
        return k ? -(S.Q ?? 0) : (S.Q ?? 0);
      case "pgauge":
        return 0;
    }
    return S.Q ?? 0;
  }
  /** gauge pressure at a pin, Pa: what a gauge there would show in still water */
  const pressure = (c, k) => {
    const i = c.wn?.[k];
    return i >= 0 ? net.phi[i] - RHO * g * pinY(c, k) : 0;
  };
  /**
   * The lowest pressure in the water at its pins, Pa, counted from nothing at all. Below the 2.3 kPa
   * of its vapour at 20 °C real water boils, and the column breaks: these equations do not know that.
   */
  const BOILS = 2339;
  function lowest(c) {
    let low = Infinity;
    (c.wn ?? []).forEach((i, k) => {
      if (!(i >= 0)) return;
      const p = c.props,
        D =
          c.type === "venturi"
            ? k === 3
              ? p.D2
              : p.D1
            : ["pump", "jack", "pgauge"].includes(c.type)
              ? 0
              : p.D,
        Q = c.type === "venturi" ? (c.S?.w?.Q ?? 0) : into(c, k),
        v = D ? Q / round(D) : 0;
      low = Math.min(low, Room.press() + pressure(c, k) - (RHO * v * v) / 2);
    });
    return low;
  }
  return {
    BOILS,
    lowest,
    PARTS,
    RHO,
    MU,
    round,
    friction,
    pipeLoss,
    has,
    wet,
    only,
    waterPin,
    net,
    wire,
    step,
    tankOf,
    catches,
    into,
    pressure,
    pinY,
  };
})();
{
  const n = (label, unit, def, min) => ({ label, unit, def, min: min ?? 0 }),
    two = [
      [-2, 0],
      [2, 0],
    ],
    part = (name, pins, props, names) => ({
      name,
      pins,
      names,
      props,
      group: "Water and pipes",
    }),
    D = (v = 25) => n("inside width", "mm", v, 0.1);
  Object.assign(Circuit.PARTS, {
    wtank: part(
      "Water tank",
      // two spouts under its floor, wherever that is
      ({ w = 5, h = 5 } = {}) =>
        [-1, 1].map((s) => [
          s * (w >= 4 ? 2 : Math.max(0.25, w / 2 - 0.5)),
          -Math.ceil(h / 2 + 0.5),
        ]),
      {
        w: n("width", "steps", 5, 1),
        h: n("height", "steps", 5, 1),
        deep: n("depth into the page", "m", 0.2, 0.001),
        full: n("filled at the start", "%", 80, 0),
        D: D(40),
      }
    ),
    main: part("Water main", [[2, 0]], {
      p: n("pressure", "kPa", 300, -90),
      D: D(40),
    }),
    intake: part("Intake (put it in a tub)", [[0, 2]], { D: D(40) }),
    pipe: part("Pipe", two, {
      L: n("length", "m", 10, 0.01),
      D: D(),
      rough: n("roughness", "mm", 0.0015, 0),
      K: n("bends and fittings", "", 0, 0),
    }),
    valve: part("Valve", two, { open: n("open", "%", 100, 0), D: D() }),
    checkv: part("One-way valve", two, { D: D() }),
    pump: part(
      "Gear pump and motor",
      [
        [-1, -2],
        [1, -2],
        [-2, 0],
        [2, 0],
      ],
      {
        K: n("motor constant K", "N·m/A", 0.1, 0),
        R: n("winding resistance", "Ω", 0.5, 1e-3),
        L: n("winding inductance", "H", 0.005, 1e-9),
        mf: n("rotor's mass", "kg", 0.4, 1e-6),
        rf: n("rotor's radius", "m", 0.1, 1e-4),
        b: n("bearing friction", "N·m·s", 0.0005, 0),
        D: n("water moved a turn", "cm³", 20, 0.001),
        slip: n("slips back", "cm³/s per kPa", 0.5, 0),
      },
      ["+", "−", "in", "out"]
    ),
    venturi: part(
      "Venturi tube",
      [
        [-4, 0],
        [4, 0],
        [-3, 2],
        [0, 2],
      ],
      { D1: n("wide part", "mm", 40, 0.1), D2: n("narrow part", "mm", 20, 0.1) }
    ),
    standpipe: part("Glass tube, open on top", [[0, 0]], {
      D: D(15),
      tall: n("height", "m", 2, 0.05),
    }),
    pgauge: part("Pressure gauge", [[0, -2]], {}),
    flowm: part("Flow meter", two, { D: D(40) }),
    nozzle: part("Nozzle", [[-2, 0]], {
      D: D(8),
      deg: n("aimed", "°", 0, -1e9),
    }),
    jack: part("Water lift", [[0, -2]], {
      D: n("piston's width", "mm", 100, 1),
      M: n("load", "kg", 50, 0),
      stroke: n("travel", "m", 1, 0.01),
      c: n("friction", "N·s/m", 200, 0),
    }),
  });
}
// ---------------------------------------------------------------- how they look
const HOSE_SOFT = "rgba(98,160,214,0.55)";
Object.assign(SYM, {
  main(c) {
    line(c, 0.9, 0, 2, 0);
    c.rect(-1, -0.8, 1.9, 1.6);
    waveLine(c, -0.75, 0.2);
    waveLine(c, -0.75, -0.25);
  },
  intake(c) {
    line(c, 0, 0.6, 0, 2);
    c.moveTo(-0.6, 0.6);
    c.arc(0, 0.6, 0.6, Math.PI, 0);
    line(c, -0.6, 0.6, 0.6, 0.6);
    for (const x of [-0.35, 0, 0.35]) line(c, x, 0.55, x, 0.2);
  },
  pipe(c, o) {
    const w = Math.min(0.55, 0.16 + (o.props?.D ?? 25) / 160);
    line(c, -2, 0, -1.7, 0);
    line(c, 1.7, 0, 2, 0);
    fillBox(c, -1.7, -w, 3.4, 2 * w, HOSE_SOFT);
    c.rect(-1.7, -w, 3.4, 2 * w);
  },
  valve(c, o) {
    leads(c, 0.9);
    c.moveTo(-0.9, 0.6);
    c.lineTo(-0.9, -0.6);
    c.lineTo(0.9, 0.6);
    c.lineTo(0.9, -0.6);
    c.closePath();
    line(c, 0, 0, 0, 0.9);
    const a = ((o.props?.open ?? 100) / 100) * (Math.PI / 2);
    line(
      c,
      -0.7 * Math.sin(a),
      0.9 + 0.25 * Math.cos(a),
      0.7 * Math.sin(a),
      0.9 - 0.25 * Math.cos(a)
    );
  },
  checkv(c) {
    leads(c, 0.8);
    c.rect(-0.8, -0.6, 1.6, 1.2);
    line(c, -0.45, 0, 0.35, 0);
    line(c, 0.05, 0.25, 0.35, 0, 0.05, -0.25);
    line(c, 0.5, 0.45, 0.5, -0.45);
  },
  pump(c, o, S) {
    leads(c, 1);
    ring(c, 1);
    line(c, -1, -2, -1, -1.3);
    line(c, 1, -2, 1, -1.3);
    line(c, -1, -1.3, -0.6, -0.8);
    line(c, 1, -1.3, 0.6, -0.8);
    const t = S?.ang ?? 0;
    for (const [x, s] of [
      [-0.42, 1],
      [0.42, -1],
    ]) {
      c.moveTo(x + 0.4, 0);
      for (let i = 0; i <= 32; i++) {
        const a = (i / 32) * 2 * Math.PI,
          r = 0.36 + 0.07 * Math.cos(8 * (a - s * t) + (s < 0 ? Math.PI : 0));
        c[i ? "lineTo" : "moveTo"](x + r * Math.cos(a), r * Math.sin(a));
      }
    }
  },
  venturi(c, o) {
    const p = o.props ?? { D1: 40, D2: 20 },
      a = 0.75,
      b = Math.max(0.12, Math.min(0.75, (0.75 * p.D2) / p.D1));
    line(c, -4, 0, -3.7, 0);
    line(c, 3.7, 0, 4, 0);
    const half = (s) => [
      [-3.7, a * s],
      [-1.9, a * s],
      [-0.7, b * s],
      [0.7, b * s],
      [3.7, a * s],
    ];
    c.save();
    const path = new Path2D(),
      pts = [...half(1), ...half(-1).reverse()];
    pts.forEach(([x, y], i) => (i ? path.lineTo(x, y) : path.moveTo(x, y)));
    path.closePath();
    c.fillStyle = HOSE_SOFT;
    c.fill(path);
    c.restore();
    line(c, ...half(1).flat());
    line(c, ...half(-1).flat());
    line(c, -3.7, a, -3.7, -a);
    line(c, 3.7, a, 3.7, -a);
    line(c, -3, a, -3, 2);
    line(c, 0, b, 0, 2);
  },
  standpipe(c, o, S) {
    const tall = (o.props?.tall ?? 0.5) / ckt.u,
      h = (S?.w?.h ?? 0.25) / ckt.u,
      w = 0.22;
    fillBox(c, -w, 0, 2 * w, h, HOSE_SOFT);
    line(c, -w, tall, -w, 0, w, 0, w, tall);
    line(c, -w, h, w, h);
  },
  pgauge(c, o, S) {
    line(c, 0, -2, 0, -1);
    ring(c, 1);
    for (let i = 0; i <= 6; i++) {
      const a = ((225 - 45 * i) * Math.PI) / 180;
      line(c, 0.78 * Math.cos(a), 0.78 * Math.sin(a), Math.cos(a), Math.sin(a));
    }
    const p = Math.max(
        -0.1,
        Math.min(
          1.05,
          Math.log1p(Math.max(0, S?.p ?? 0) / 5e3) / Math.log1p(200)
        )
      ),
      a = ((225 - 270 * p) * Math.PI) / 180;
    line(c, 0, 0, 0.7 * Math.cos(a), 0.7 * Math.sin(a));
  },
  flowm(c, o, S) {
    leads(c, 0.9);
    ring(c, 0.9);
    const a = S?.w?.turn ?? 0.4;
    for (let i = 0; i < 4; i++) {
      const t = a + (i * Math.PI) / 2;
      line(c, 0, 0, 0.7 * Math.cos(t), 0.7 * Math.sin(t));
    }
  },
  jack(c, o, S) {
    const p = o.props ?? { D: 100, stroke: 0.5, M: 50 },
      w = Math.max(0.5, Math.min(2.6, (p.D / 1000 / ckt.u) * 2)),
      x = (S?.w?.x ?? 0.1) / ckt.u,
      top = p.stroke / ckt.u + 0.4;
    line(c, 0, -2, 0, -1);
    fillBox(c, -w, -1, 2 * w, x, HOSE_SOFT);
    line(c, -w, top - 1, -w, -1, w, -1, w, top - 1);
    fillBox(c, -w, x - 1, 2 * w, 0.4, "#a0aec0");
    c.rect(-w, x - 1, 2 * w, 0.4);
    c.rect(-0.12, x - 0.6, 0.24, 0.5);
    const m = Math.min(2.4, 0.5 + 0.35 * Math.cbrt(p.M));
    fillBox(c, -m / 1.4, x - 0.1, (2 * m) / 1.4, m * 0.7, "#718096");
    c.rect(-m / 1.4, x - 0.1, (2 * m) / 1.4, m * 0.7);
  },
  wtank(c) {
    // only in the list of parts; the one on the page is drawn with its level
    fillBox(c, -1.4, -1.1, 2.8, 1.5, HOSE_SOFT);
    line(c, -1.4, 1.1, -1.4, -1.1, 1.4, -1.1, 1.4, 1.1);
  },
  nozzle(c, o) {
    // the pin turns with r; the spout points where it is aimed
    line(c, -2, 0, 0, 0);
    ring(c, 0.35);
    const a = ((o.props?.deg ?? 0) * Math.PI) / 180,
      R = (x, y) => [
        x * Math.cos(a) - y * Math.sin(a),
        x * Math.sin(a) + y * Math.cos(a),
      ];
    line(
      c,
      ...R(0.2, 0.32),
      ...R(1.1, 0.14),
      ...R(1.1, -0.14),
      ...R(0.2, -0.32)
    );
  },
});
function waveLine(c, x, y) {
  c.moveTo(x, y);
  for (let i = 0; i < 3; i++) {
    c.quadraticCurveTo(x + 0.12, y + 0.2, x + 0.25, y);
    c.quadraticCurveTo(x + 0.37, y - 0.2, x + 0.5, y);
    x += 0.5;
  }
}
/** half width and height, in grid steps; null for parts of the usual size */
function hydroBox(c) {
  const p = c.props;
  switch (c.type) {
    case "wtank":
      return [p.w / 2, p.h / 2];
    case "venturi":
      return [3.8, 0.9];
    case "standpipe":
      return [0.5, p.tall / ckt.u];
    case "pump":
      return [1.3, 1.4];
    case "jack":
      return [1.6, 2];
    case "tunnel":
      return [p.w / 2, p.h / 2];
    case "nozzle":
      return [1.2, 0.8];
  }
  return null;
}
/** tanks stand behind everything, like tubs */
function drawWaterTanks(m) {
  for (const c of Hydro.net.comps ?? []) {
    if (c.type !== "wtank") continue;
    const T = Hydro.tankOf(c),
      a = m.px(T.x0, T.top),
      b = m.px(T.x0 + T.W, T.y0),
      lip = m.px(T.x0, T.y0 + T.H),
      k = m.scale * ckt.u,
      o = octx;
    const grad = o.createLinearGradient(0, a[1], 0, b[1]);
    grad.addColorStop(0, "rgba(137,190,230,0.65)");
    grad.addColorStop(1, "rgba(66,128,186,0.75)");
    o.fillStyle = grad;
    o.fillRect(a[0], a[1], b[0] - a[0], b[1] - a[1]);
    o.strokeStyle = ckt.sel.has(c.id) ? SEL : INK;
    o.lineWidth = 2.4;
    o.beginPath();
    o.moveTo(lip[0], lip[1]);
    o.lineTo(a[0], b[1]);
    o.lineTo(b[0], b[1]);
    o.lineTo(b[0], lip[1]);
    // its two outlets
    for (const q of [0, 1]) {
      const [x, y] = m.px(...pinAt(c, q));
      o.moveTo(x, b[1]);
      o.lineTo(x, y);
    }
    o.stroke();
    o.lineWidth = 1;
    o.beginPath();
    o.moveTo(...a);
    o.lineTo(b[0], a[1]);
    o.stroke();
    if (layers.labels && k > 5) {
      o.fillStyle = "#22496b";
      o.font = "12px system-ui";
      o.textAlign = "center";
      o.textBaseline = "middle";
      o.fillText(
        `${(T.S.V * 1000).toFixed(1)} L`,
        (a[0] + b[0]) / 2,
        Math.min(b[1] - 10, a[1] + 14)
      );
    }
  }
}
/** hoses: water-blue, with marks that run at the speed of the flow */
function drawHoses(list, T, dt, k) {
  if (!list.length) return;
  const o = octx,
    trace = () => {
      o.beginPath();
      for (const [p] of list) {
        o.moveTo(p[0][0], p[0][1]);
        for (let i = 1; i < p.length; i++) o.lineTo(p[i][0], p[i][1]);
      }
    };
  const w = Math.max(2.5, Math.min(9, k * 0.42));
  trace();
  o.strokeStyle = "#2c5a86";
  o.lineWidth = w;
  o.stroke();
  trace();
  o.strokeStyle = "#a9cfee";
  o.lineWidth = w - 2;
  o.stroke();
  if (!T || !layers.water) return;
  o.strokeStyle = "#2b6cb0";
  o.lineWidth = Math.max(1.2, w * 0.3);
  for (const [p, i] of list) {
    const Q = T.flow[i];
    if (!(Math.abs(Q) > 1e-8)) continue;
    // a hose is drawn as 25 mm wide; slower for the eye when it is fast
    const v = Q / Hydro.round(25);
    T.phase[i] += dt * 26 * Math.asinh(3 * v);
    const gap = 20;
    let at = ((T.phase[i] % gap) + gap) % gap;
    o.beginPath();
    for (let j = 1; j < p.length; j++) {
      const [ax, ay] = p[j - 1],
        dx = p[j][0] - ax,
        dy = p[j][1] - ay,
        L = Math.hypot(dx, dy) || 1;
      for (; at < L; at += gap) {
        const e = Math.min(L, at + 7);
        o.moveTo(ax + (dx * at) / L, ay + (dy * at) / L);
        o.lineTo(ax + (dx * e) / L, ay + (dy * e) / L);
      }
      at -= L;
    }
    o.stroke();
  }
}
// ---------------------------------------------------------------- numbers and words
const litres = (Q) => {
  const q = Math.abs(Q * 1000);
  return q < 1e-6
    ? "0 L/s"
    : q < 0.1
      ? `${(Q * 1e6).toPrecision(3)} mL/s`
      : `${(Q * 1000).toPrecision(3)} L/s`;
};
function hydroWord(c) {
  const S = c.S?.w ?? {},
    p = c.props;
  switch (c.type) {
    case "main":
      return `${p.p} kPa`;
    case "pipe":
      return `${p.L} m, ${p.D} mm`;
    case "valve":
      return p.open >= 100 ? "open" : p.open <= 0 ? "shut" : `${p.open} %`;
    case "pgauge":
      return `${(Hydro.pressure(c, 0) / 1000).toFixed(1)} kPa`;
    case "flowm":
      return litres(S.Q ?? 0);
    case "nozzle":
      return `${((S.Q ?? 0) / Hydro.round(p.D)).toFixed(1)} m/s`;
    case "jack":
      return `${p.M} kg`;
    case "standpipe":
      return `${((S.h ?? 0) * 100).toFixed(0)} cm`;
    case "pump":
      return litres(Math.abs(S.Q ?? 0));
  }
  return "";
}
function hydroLive(c, lines) {
  if (!Hydro.wet(c)) return;
  const S = c.S?.w ?? {},
    p = c.props,
    P = (k) => `${(Hydro.pressure(c, k) / 1000).toFixed(2)} kPa`,
    re = (Q, D) =>
      (4 * Hydro.RHO * Math.abs(Q)) / (Math.PI * (D / 1000) * Hydro.MU);
  switch (c.type) {
    case "pipe": {
      const Q = S.Q ?? 0,
        Re = re(Q, p.D);
      lines.push(
        `flow     ${litres(Q)}, ${(Q / Hydro.round(p.D)).toFixed(3)} m/s`,
        `loses    ${(Hydro.pipeLoss(p, Math.abs(Q)) / 1000).toPrecision(3)} kPa`,
        `Reynolds ${Re.toFixed(0)}: ${Re < 2300 ? "smooth layers" : Re < 4000 ? "on the edge" : "full of eddies"}`,
        `friction ${Re > 1 ? Hydro.friction(Re, p.rough / p.D).toFixed(4) : "–"}`
      );
      break;
    }
    case "wtank": {
      const T = Hydro.tankOf(c);
      lines.push(
        `holds    ${(T.S.V * 1000).toFixed(2)} L, ${(100 * T.level).toFixed(1)} cm deep`
      );
      break;
    }
    case "pump":
      lines.push(
        `flow     ${litres(S.Q ?? 0)}`,
        `lifts    ${((S.dp ?? 0) / 1000).toFixed(2)} kPa, ${((S.dp ?? 0) / Hydro.RHO / 9.81).toFixed(2)} m of water`,
        `to water ${short((S.dp ?? 0) * (S.Q ?? 0), "W")}`,
        `turning  ${(c.S?.om ?? 0).toFixed(1)} rad/s`
      );
      break;
    case "venturi": {
      const Q = S.Q ?? 0;
      lines.push(
        `flow     ${litres(Q)}`,
        `speeds   ${(Q / Hydro.round(p.D1)).toFixed(2)} and ${(Q / Hydro.round(p.D2)).toFixed(2)} m/s`,
        `at walls ${P(2)}, ${P(3)}`
      );
      break;
    }
    case "jack":
      lines.push(
        `pushed   ${((S.x ?? 0) * 100).toFixed(1)} cm out`,
        `pressure ${P(0)}`,
        `lifts    ${short(Hydro.pressure(c, 0) * Hydro.round(p.D), "N")}`
      );
      break;
    case "intake":
      lines.push(
        S.tub ? `draws    ${litres(-(S.Q ?? 0))}` : "not in a tub of water"
      );
      break;
    case "pgauge":
      lines.push(`pressure ${P(0)}`);
      break;
    case "standpipe":
      lines.push(`stands   ${((S.h ?? 0) * 100).toFixed(2)} cm high`);
      break;
    default:
      lines.push(`flow     ${litres(Math.abs(S.Q ?? 0))}`);
      if (c.type === "nozzle")
        lines.push(
          `leaves at ${((S.Q ?? 0) / Hydro.round(p.D)).toFixed(2)} m/s`
        );
  }
  const low = Hydro.lowest(c);
  if (low < Hydro.BOILS)
    lines.push(
      low < 0
        ? "beyond   what water can do: it would have to be pulled apart here, so real water boils and the flow breaks"
        : "boils    real water would, at a pressure this low, and the flow would break"
    );
}
Object.assign(CKT_HELP, {
  main: "The town's supply: it holds one pressure at this height.",
  wtank:
    "An open tank. Its water stands as high as it is drawn, so height on the page is pressure. It can be filled from its lower pins, or by drops from above, and it spills when full.",
  intake: "Draws water out of the tub it stands in.",
  pipe: "Its length is what you set, not what is drawn. Slow water moves in layers; fast water fills with eddies and loses far more.",
  valve: "Click it to open or shut it, or set how far it is open.",
  checkv: "Lets water through one way only.",
  pump: "Two gears push the water round. Turn it with the motor and it pumps; push water through it and it is a generator. Blue pins take hoses, the lower two take wires.",
  venturi:
    "The water must run faster through the narrow part, and there its pressure is lower. Stand glass tubes on the two upper pins to see it.",
  standpipe: "Water rises in it until its weight balances the pressure.",
  pgauge: "Pressure above the air's.",
  flowm: "Shows how much passes in a second.",
  nozzle:
    "A jet into the air. Its drops can turn a wheel, fill a tub or tank, or wet a circuit.",
  jack: "Water pushes a piston up. Join a narrow one and a wide one: the same pressure lifts far more on the wide one.",
});
{
  const R = String.raw,
    BERN = [
      "Along the water, this only falls by what friction takes (Bernoulli)",
      R`\phi=p+\frac{1}{2}\rho v^{2}+\rho gy`,
    ],
    LOSS = [
      "What friction takes (Darcy and Weisbach)",
      R`\Delta\phi=\left(\lambda\frac{L}{D}+K\right)\frac{\rho v^{2}}{2}`,
    ],
    MASS = ["No water is lost at a joint", R`\sum_{k}Q_{k}=0`];
  Object.assign(MATTER_EQS, {
    pipe: [
      LOSS,
      [
        "The friction factor: slow, and fast (Colebrook and White)",
        R`\lambda=\frac{64}{\mathrm{Re}},\qquad \frac{1}{\sqrt{\lambda}}=-2\log_{10}\left(\frac{\varepsilon}{3.7D}+\frac{2.51}{\mathrm{Re}\sqrt{\lambda}}\right)`,
      ],
      ["The Reynolds number", R`\mathrm{Re}=\frac{\rho vD}{\mu}`],
      [
        "The water in it has to be set moving",
        R`\frac{\rho L}{A}\frac{dQ}{dt}=\phi_{1}-\phi_{2}-\Delta\phi`,
      ],
    ],
    wtank: [BERN, MASS, ["Its level", R`A\frac{dh}{dt}=Q`]],
    main: [BERN, MASS],
    intake: [BERN],
    nozzle: [
      ["From a tank, height h below its surface (Torricelli)", R`v=\sqrt{2gh}`],
      BERN,
    ],
    venturi: [
      BERN,
      ["The same water passes both parts", R`A_{1}v_{1}=A_{2}v_{2}`],
      [
        "So the pressure falls by",
        R`p_{1}-p_{2}=\frac{\rho v_{1}^{2}}{2}\left[\left(\frac{A_{1}}{A_{2}}\right)^{2}-1\right]`,
      ],
    ],
    standpipe: [["Its water balances the pressure", R`p=\rho gh`]],
    pgauge: [["What it shows", R`p=\phi-\rho gy`]],
    valve: [["What it takes", R`\Delta\phi=K\frac{\rho v^{2}}{2}`]],
    checkv: [["What it takes", R`\Delta\phi=K\frac{\rho v^{2}}{2}`]],
    pump: [
      ["The water it moves", R`Q=\frac{V}{2\pi}\omega-k\,\Delta p`],
      [
        "Motor, water and bearing on one shaft",
        R`J\frac{d\omega}{dt}=Ki-\frac{V}{2\pi}\Delta p-b\omega`,
      ],
      ["Its winding", R`L\frac{di}{dt}=U-Ri-K\omega`],
    ],
    jack: [
      ["The piston", R`M\ddot{x}=pA-Mg-c\dot{x}`],
      ["One pressure, two pistons", R`\frac{F_{1}}{A_{1}}=\frac{F_{2}}{A_{2}}`],
    ],
  });
}
// ---------------------------------------------------------------- examples
Object.assign(CIRCUIT_PRESETS, {
  "Fast water, low pressure"() {
    ckt.sun = 0;
    drawing(
      [
        ["t", "wtank", -12, 9, { w: 6, h: 6, full: 90, deep: 1 }],
        ["v", "venturi", 0, 0, { D1: 40, D2: 22 }],
        ["a", "standpipe", -3, 2, { tall: 2.6 }],
        ["b", "standpipe", 0, 2, { tall: 2.6 }],
        ["e", "standpipe", 7, 2, { tall: 2.6 }],
        ["j0", "label", 7, 0],
        ["w", "valve", 10, 0, { open: 42, D: 40 }],
        ["n", "nozzle", 15, 0, { D: 24 }],
        ["j1", "label", -10, 0],
        ["q", "wtank", 28, -11, { w: 14, h: 4, full: 5, deep: 0.6 }],
      ],
      [
        ["t.1", "j1"],
        ["j1", "v.0"],
        ["v.2", "a"],
        ["v.3", "b"],
        ["v.1", "j0"],
        ["j0", "e"],
        ["j0", "w.0"],
        ["w.1", "n"],
      ]
    );
    presetNote = {
      title: "Fast water, low pressure",
      html: `The glass tubes show the pressure in the pipe under them. In the narrow part the water runs three times faster, and its pressure is lower: the middle tube stands lowest. Behind it the water slows down and the pressure comes back, all but a little.
        <ul><li>Click the valve to shut it: with the water at rest all three stand as high as the tank.</li></ul>`,
    };
    return [-4.6, 9.4, -4, 5];
  },
  "Water pumped in a ring, and a wheel that makes current"() {
    ckt.sun = 0;
    drawing(
      [
        ["u", "tub", 7, -9, { w: 26, h: 5, full: 60, deep: 12 }],
        ["i", "intake", -4, -10, {}],
        ["p", "pump", -10, -3, { D: 40 }, { r: 3 }],
        ["j1", "label", -4, -5],
        ["t", "wtank", -6, 13, { w: 6, h: 5, full: 20, deep: 0.3 }],
        ["j3", "label", -10, 7],
        ["n", "nozzle", 0, 6, { D: 16, deg: 0 }],
        ["j4", "label", -4, 6],
        ["b", "battery", -17, -3, { eps: 12, r: 0.1 }, { r: 3 }],
        ["g", "turbine", 7, 3, { Rt: 0.45, mf: 0.5, K: 0.8 }],
        ["l", "lamp", 17, 3, { P: 0.5, V: 2 }],
        ["m3", "label", 5, -2],
        ["m4", "label", 19, -2],
      ],
      [
        ["i", "j1"],
        ["j1", "p.3"],
        ["p.2", "j3"],
        ["j3", "t.0"],
        ["t.1", "j4"],
        ["j4", "n"],
        ["b.0", "p.1"],
        ["b.1", "p.0"],
        ["g.1", "l.0"],
        ["g.0", "m3"],
        ["m3", "m4"],
        ["m4", "l.1"],
      ]
    );
    presetNote = {
      title: "Water pumped in a ring, and a wheel that makes current",
      html: `The battery turns the pump, the pump lifts water from the tub to the tank, the tank feeds the nozzle, the jet turns the wheel, and the wheel lights the lamp. The water falls back into the tub.
        <ul><li>Compare what the battery gives with what the lamp gets: every step loses some.</li></ul>`,
    };
    return [-5, 5.4, -3.6, 4.6];
  },
  "One pressure lifts two loads"() {
    ckt.sun = 0;
    drawing(
      [
        ["m", "main", -14, -4, { p: 120 }],
        ["v", "valve", -8, -4, { open: 10, D: 20 }],
        ["a", "jack", -2, 0, { D: 50, M: 20, c: 300, stroke: 0.9 }],
        ["b", "jack", 7, 0, { D: 200, M: 330, c: 3000, stroke: 0.9 }],
        ["g", "pgauge", 13, 0, {}],
        ["j1", "label", -2, -4],
        ["j2", "label", 7, -4],
        ["j3", "label", 13, -4],
      ],
      [
        ["m", "v.0"],
        ["v.1", "j1"],
        ["j1", "a"],
        ["j1", "j2"],
        ["j2", "b"],
        ["j2", "j3"],
        ["j3", "g"],
      ]
    );
    presetNote = {
      title: "One pressure lifts two loads",
      html: `Both pistons stand on the same water. The right one is four times wider, so sixteen times larger in area, and it lifts sixteen times the load.
        <ul><li>The left load needs a little less pressure, so it rises first. Make it 21 kg and the right one goes first.</li><li>Shut the valve: the loads stay up.</li></ul>`,
    };
    return [-4.4, 4.6, -2, 4.4];
  },
  "Water swings between two tanks"() {
    ckt.sun = 0;
    drawing(
      [
        ["a", "wtank", -7, 5, { w: 4, h: 9, full: 90, deep: 0.1 }],
        ["b", "wtank", 7, 5, { w: 4, h: 9, full: 20, deep: 0.1 }],
        ["p", "pipe", 0, -2, { L: 5, D: 150, rough: 0.0015 }],
        ["j1", "label", -5, -2],
        ["j2", "label", 5, -2],
      ],
      [
        ["a.1", "j1"],
        ["j1", "p.0"],
        ["p.1", "j2"],
        ["j2", "b.0"],
      ]
    );
    presetNote = {
      title: "Water swings between two tanks",
      html: `The water in the long pipe has inertia, so it does not stop when the levels are equal: it swings like a weight on a spring, and friction calms it. Make the pipe narrow, 30 mm, and it creeps instead.`,
    };
    return [-3.4, 3.4, -1.4, 3.2];
  },
});
