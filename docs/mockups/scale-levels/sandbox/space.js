// Space: Newtonian N-body gravity. Every massive body pulls every other; test particles (rings, dust,
// spacecraft) feel gravity but pull nothing. Bodies that touch merge (momentum and mass kept, the lost
// energy counted as impact heat); a body inside another's Roche limit breaks into fragments.
(() => {
  const MS = 1.98847e30,
    RS = 6.957e8;
  const T = {
    sun: {
      name: "Sun-like star",
      m: MS,
      R: RS,
      col: ["#fff7c2", "#f6ad1d"],
      kind: "star",
      g: "Stars",
    },
    red: {
      name: "Red dwarf",
      m: 0.122 * MS,
      R: 0.154 * RS,
      col: ["#ffb199", "#c53030"],
      kind: "star",
      g: "Stars",
    },
    blue: {
      name: "Blue giant",
      m: 17.5 * MS,
      R: 7.4 * RS,
      col: ["#e6f0ff", "#4c7bd9"],
      kind: "star",
      g: "Stars",
    },
    wd: {
      name: "White dwarf",
      m: 1.02 * MS,
      R: 5.8e6,
      col: ["#ffffff", "#a0aec0"],
      kind: "compact",
      g: "Stars",
    },
    ns: {
      name: "Neutron star",
      m: 1.4 * MS,
      R: 1.2e4,
      col: ["#e9d8fd", "#6b46c1"],
      kind: "compact",
      g: "Stars",
    },
    bh: {
      name: "Black hole (10 M☉)",
      m: 10 * MS,
      R: 0,
      col: ["#2d3748", "#000"],
      kind: "bh",
      g: "Stars",
    },
    jup: {
      name: "Jupiter",
      m: 1.89813e27,
      R: 6.9911e7,
      col: ["#f6e0c2", "#b7791f"],
      kind: "planet",
      g: "Planets",
    },
    sat: {
      name: "Saturn",
      m: 5.6832e26,
      R: 5.8232e7,
      col: ["#fbf0d0", "#c9a227"],
      kind: "planet",
      g: "Planets",
    },
    earth: {
      name: "Earth",
      m: 5.9722e24,
      R: 6.371e6,
      col: ["#bee3f8", "#2b6cb0"],
      kind: "planet",
      g: "Planets",
    },
    mars: {
      name: "Mars",
      m: 6.4169e23,
      R: 3.3895e6,
      col: ["#fbb6a0", "#c05621"],
      kind: "planet",
      g: "Planets",
    },
    moon: {
      name: "Moon",
      m: 7.342e22,
      R: 1.7374e6,
      col: ["#edf2f7", "#718096"],
      kind: "moon",
      g: "Planets",
    },
    ceres: {
      name: "Ceres (dwarf planet)",
      m: 9.38e20,
      R: 4.697e5,
      col: ["#e2e8f0", "#4a5568"],
      kind: "moon",
      g: "Small bodies",
    },
    rock: {
      name: "Asteroid (1 km)",
      m: 1.36e12,
      R: 500,
      col: ["#cbd5e0", "#4a5568"],
      kind: "small",
      g: "Small bodies",
    },
    comet: {
      name: "Comet (Halley-like)",
      m: 2.2e14,
      R: 5500,
      col: ["#e6fffa", "#319795"],
      kind: "small",
      g: "Small bodies",
    },
  };
  const BH_RS = (m) => (2 * G * m) / (C * C);
  const SP = {
    name: "Space",
    view: 1.1e9,
    o: { warp: 2, auto: true, merge: true, roche: true, trails: true },
    b: [], // bodies {m, R, x, y, vx, vy, t (template), test, split, trail, name, eng}
    t: 0,
    heat: 0,
    E0: 0,
    slowed: false,
    items: [
      ...Object.entries(T).map(([k, v]) => ({
        k,
        name: v.name,
        g: v.g,
        help: `${SB.si(v.m, "kg")}; tap for a circular orbit, drag to throw`,
      })),
      {
        k: "craft",
        name: "Spacecraft",
        g: "Small bodies",
        help: "a test mass with an engine (set its thrust)",
      },
      {
        k: "binary",
        name: "Binary star",
        g: "Groups",
        help: "two Sun-like stars on a circular mutual orbit",
      },
      {
        k: "ring",
        name: "Ring of debris",
        g: "Groups",
        help: "60 test particles on circular orbits around the nearest big body",
      },
      {
        k: "dust",
        name: "Dust cloud",
        g: "Groups",
        help: "120 test particles; drag to give it a velocity",
      },
      {
        k: "trojan",
        name: "Trojans at L4 and L5",
        g: "Groups",
        help: "test particles 60° ahead of and behind the second-heaviest body",
      },
    ],
    presets: [],
    clock() {
      return `1 s on screen = ${this.o.warp >= 1 ? this.o.warp.toFixed(1) + " days" : (this.o.warp * 24).toFixed(2) + " hours"}${this.slowed ? " (slowed to keep up)" : ""}`;
    },
    env() {
      return [
        {
          label: "time warp (days per second)",
          min: 0.01,
          max: 3650,
          log: true,
          k: "warp",
          f: (v) => (v >= 1 ? v.toFixed(1) : v.toFixed(3)),
        },
        {
          label: "view width",
          min: 1e6,
          max: 2e13,
          log: true,
          k: "view",
          get: () => this.view,
          set: (v) => (this.view = v),
          f: (v) => SB.si(v, "m"),
        },
        { label: "tap gives a circular orbit", check: true, k: "auto" },
        { label: "bodies that touch merge", check: true, k: "merge" },
        { label: "Roche limit tears bodies apart", check: true, k: "roche" },
        { label: "trails", check: true, k: "trails" },
      ];
    },
    clear() {
      this.b = [];
      this.t = 0;
      this.heat = 0;
      this.E0 = 0;
    },
    massive() {
      return this.b.filter((p) => !p.test);
    },
    attractor(x, y, skip) {
      // the body whose pull is strongest here
      let best = null,
        bg = 0;
      for (const p of this.b)
        if (!p.test && p !== skip) {
          const g = p.m / ((p.x - x) ** 2 + (p.y - y) ** 2 + 1);
          if (g > bg) [bg, best] = [g, p];
        }
      return best;
    },
    add(k, x, y, vx = 0, vy = 0, extra = {}) {
      const t = T[k],
        p = {
          k,
          name: t.name,
          m: t.m,
          R: k === "bh" ? BH_RS(t.m) : t.R,
          x,
          y,
          vx,
          vy,
          test: false,
          split: true,
          trail: [],
          ...extra,
        };
      this.b.push(p);
      return p;
    },
    circular(p, A, sign = 1) {
      // a circular two-body orbit about A; A is nudged so the pair's momentum is unchanged
      if (!A) return;
      const dx = p.x - A.x,
        dy = p.y - A.y,
        r = Math.hypot(dx, dy) || 1,
        M = p.test ? A.m : A.m + p.m,
        v = Math.sqrt((G * M) / r),
        ux = (-dy / r) * sign,
        uy = (dx / r) * sign,
        f = p.test ? 1 : A.m / M;
      p.vx = A.vx + ux * v * f;
      p.vy = A.vy + uy * v * f;
      if (!p.test) {
        A.vx -= ux * v * (1 - f);
        A.vy -= uy * v * (1 - f);
      }
    },
    dragLabel(dx, dy) {
      return `v = ${SB.si(Math.hypot(...this.dragVel(dx, dy)), "m/s")} relative to the nearest big body`;
    },
    dragVel(dx, dy) {
      const A = this.massive().reduce(
          (m, p) => (!m || p.m > m.m ? p : m),
          null
        ),
        vref = A ? Math.sqrt((G * A.m) / (this.view / 4)) : 1000;
      return [(dx / (this.view / 4)) * vref, (dy / (this.view / 4)) * vref];
    },
    place(k, x, y, dx, dy, dragged) {
      const A = this.attractor(x, y),
        [vx, vy] = dragged ? this.dragVel(dx, dy) : [0, 0],
        base = A ? [A.vx, A.vy] : [0, 0];
      if (T[k]) {
        const p = this.add(k, x, y, base[0] + vx, base[1] + vy);
        if (!dragged && this.o.auto) this.circular(p, A);
      } else if (k === "craft") {
        const p = {
          k,
          name: "Spacecraft",
          m: 1000,
          R: 5,
          x,
          y,
          vx: base[0] + vx,
          vy: base[1] + vy,
          test: true,
          trail: [],
          thrust: 0,
          dv: 0,
        };
        this.b.push(p);
        if (!dragged && this.o.auto) this.circular(p, A);
      } else if (k === "binary") {
        const a = this.view / 8,
          v = Math.sqrt((G * 2 * MS) / a) / 2;
        this.add("sun", x - a / 2, y, base[0] + vx, base[1] + vy - v);
        this.add("sun", x + a / 2, y, base[0] + vx, base[1] + vy + v);
      } else if (k === "ring") {
        const C0 = A ?? { x: 0, y: 0, vx: 0, vy: 0, m: 0 },
          r0 = Math.max(Math.hypot(x - C0.x, y - C0.y), (A?.R ?? 0) * 1.5);
        for (let i = 0; i < 60; i++) {
          const r = r0 * (0.92 + 0.16 * Math.random()),
            a = Math.random() * 2 * Math.PI,
            p = {
              k: "dust",
              name: "ring particle",
              m: 0,
              R: 0,
              x: C0.x + r * Math.cos(a),
              y: C0.y + r * Math.sin(a),
              vx: 0,
              vy: 0,
              test: true,
              trail: [],
            };
          this.b.push(p);
          if (A) this.circular(p, A);
        }
      } else if (k === "dust") {
        for (let i = 0; i < 120; i++) {
          const r = (this.view / 40) * Math.sqrt(Math.random()),
            a = Math.random() * 2 * Math.PI;
          this.b.push({
            k: "dust",
            name: "dust grain",
            m: 0,
            R: 0,
            x: x + r * Math.cos(a),
            y: y + r * Math.sin(a),
            vx: base[0] + vx,
            vy: base[1] + vy,
            test: true,
            trail: [],
          });
        }
      } else if (k === "trojan") {
        const M = this.massive().sort((a, b) => b.m - a.m);
        if (M.length < 2)
          return "Place two big bodies first (a star and a planet).";
        const [P0, P1] = M,
          dx0 = P1.x - P0.x,
          dy0 = P1.y - P0.y,
          dvx = P1.vx - P0.vx,
          dvy = P1.vy - P0.vy;
        for (const s of [1, -1])
          for (let i = 0; i < 15; i++) {
            const a = (s * Math.PI) / 3 + (Math.random() - 0.5) * 0.12,
              c = Math.cos(a),
              sn = Math.sin(a),
              f = 1 + (Math.random() - 0.5) * 0.02;
            this.b.push({
              k: "dust",
              name: "Trojan asteroid",
              m: 0,
              R: 0,
              x: P0.x + f * (c * dx0 - sn * dy0),
              y: P0.y + f * (sn * dx0 + c * dy0),
              vx: P0.vx + c * dvx - sn * dvy,
              vy: P0.vy + sn * dvx + c * dvy,
              test: true,
              trail: [],
            });
          }
      }
      this.E0 = this.energy() + this.heat;
    },
    energy() {
      const M = this.massive();
      let E = 0;
      for (let i = 0; i < M.length; i++) {
        const a = M[i];
        E += 0.5 * a.m * (a.vx * a.vx + a.vy * a.vy);
        for (let j = i + 1; j < M.length; j++)
          E -= (G * a.m * M[j].m) / Math.hypot(a.x - M[j].x, a.y - M[j].y);
      }
      return E;
    },
    acc(M) {
      // accelerations of every body from the massive ones (exact 1/r², no softening)
      for (const p of this.b) {
        p.ax = 0;
        p.ay = 0;
      }
      for (let i = 0; i < M.length; i++) {
        const a = M[i];
        for (let j = i + 1; j < M.length; j++) {
          const b = M[j],
            dx = b.x - a.x,
            dy = b.y - a.y,
            r2 = Math.max(dx * dx + dy * dy, 1), // a floor of 1 m², far inside any body: only guards exact coincidence
            f = G / (r2 * Math.sqrt(r2));
          a.ax += f * b.m * dx;
          a.ay += f * b.m * dy;
          b.ax -= f * a.m * dx;
          b.ay -= f * a.m * dy;
        }
      }
      for (const p of this.b)
        if (p.test)
          for (const b of M) {
            const dx = b.x - p.x,
              dy = b.y - p.y,
              r2 = Math.max(dx * dx + dy * dy, 1),
              f = (G * b.m) / (r2 * Math.sqrt(r2));
            p.ax += f * dx;
            p.ay += f * dy;
          }
      for (const p of this.b)
        if (p.thrust) {
          const A = this.attractor(p.x, p.y),
            rvx = p.vx - (A?.vx ?? 0),
            rvy = p.vy - (A?.vy ?? 0),
            v = Math.hypot(rvx, rvy) || 1;
          p.ax += (p.thrust * rvx) / v; // prograde
          p.ay += (p.thrust * rvy) / v;
        }
    },
    hstep(M) {
      // the step size: a small fraction of the shortest two-body free-fall time
      let h = Infinity;
      for (let i = 0; i < M.length; i++)
        for (let j = i + 1; j < M.length; j++) {
          const a = M[i],
            b = M[j],
            r = Math.hypot(a.x - b.x, a.y - b.y),
            v = Math.hypot(a.vx - b.vx, a.vy - b.vy);
          h = Math.min(
            h,
            0.01 * Math.sqrt((r * r * r) / (G * (a.m + b.m))),
            (0.05 * r) / (v + 1e-30)
          );
        }
      for (const p of this.b)
        if (p.test && M.length) {
          const A = this.attractor(p.x, p.y);
          if (A) {
            const r = Math.hypot(p.x - A.x, p.y - A.y);
            h = Math.min(h, 0.02 * Math.sqrt((r * r * r) / (G * A.m)));
          }
        }
      return h;
    },
    step(dt) {
      if (!this.b.length) return;
      this.contacts(); // something just placed on top of a body merges with it before any force is taken
      let left = dt * this.o.warp * 86400,
        n = 0;
      const w1 = 1 / (2 - 2 ** (1 / 3)),
        w0 = 1 - 2 * w1;
      this.slowed = false;
      const t0 = performance.now();
      while (left > 0) {
        const M = this.massive();
        const h = Math.min(left, this.hstep(M));
        // fourth-order Yoshida: three kick-drift-kick steps of w1, w0, w1
        for (const w of [w1, w0, w1]) {
          this.acc(M);
          for (const p of this.b) {
            p.vx += (p.ax * w * h) / 2;
            p.vy += (p.ay * w * h) / 2;
            p.x += p.vx * w * h;
            p.y += p.vy * w * h;
            if (p.thrust) p.dv += p.thrust * w * h;
          }
          this.acc(M);
          for (const p of this.b) {
            p.vx += (p.ax * w * h) / 2;
            p.vy += (p.ay * w * h) / 2;
          }
        }
        left -= h;
        this.t += h;
        this.contacts();
        // past 14 ms of work the clock slows for this frame rather than the page stuttering
        if (++n > 1500 || ((n & 7) === 0 && performance.now() - t0 > 14)) {
          this.slowed = true;
          break;
        }
      }
      if (this.o.trails)
        for (const p of this.b) {
          if (p.test && p.k === "dust") continue;
          p.trail.push([p.x, p.y]);
          if (p.trail.length > 600) p.trail.shift();
        }
    },
    contacts() {
      const M = this.massive();
      // test particles that hit a body are absorbed
      if (M.length)
        this.b = this.b.filter(
          (p) =>
            !p.test ||
            !M.some((b) => Math.hypot(p.x - b.x, p.y - b.y) < Math.max(b.R, 1))
        );
      for (let i = 0; i < M.length; i++)
        for (let j = i + 1; j < M.length; j++) {
          const a = M[i],
            b = M[j];
          if (!this.b.includes(a) || !this.b.includes(b)) continue;
          const r = Math.hypot(a.x - b.x, a.y - b.y);
          if (this.o.merge && r < a.R + b.R) this.merge(a, b);
          else if (this.o.roche) {
            const [s, B] = a.m < b.m ? [a, b] : [b, a];
            if (
              s.split &&
              s.k !== "bh" &&
              T[s.k]?.kind !== "compact" &&
              s.m < B.m / 30 &&
              s.m > 1e18 &&
              r < 2.44 * s.R * Math.cbrt(B.m / s.m)
            )
              this.tear(s);
          }
        }
    },
    merge(a, b) {
      const E1 = this.energy(),
        m = a.m + b.m,
        [big, small] = a.m >= b.m ? [a, b] : [b, a];
      const c = {
        ...big,
        trail: big.trail,
        m,
        x: (a.m * a.x + b.m * b.x) / m,
        y: (a.m * a.y + b.m * b.y) / m,
        vx: (a.m * a.vx + b.m * b.vx) / m,
        vy: (a.m * a.vy + b.m * b.vy) / m,
      };
      if (big.k === "bh" || small.k === "bh")
        Object.assign(c, { k: "bh", name: "Black hole", R: BH_RS(m) });
      else c.R = big.R * Math.cbrt(m / big.m); // the bigger body's density
      c.split = a.split && b.split;
      this.b = this.b.filter((p) => p !== a && p !== b);
      this.b.push(c);
      if (this.sel === a || this.sel === b) this.sel = c;
      this.heat += E1 - this.energy();
      this.note = `${small.name} hit ${big.name}: ${SB.si((0.5 * a.m * b.m * ((a.vx - b.vx) ** 2 + (a.vy - b.vy) ** 2)) / m, "J")} of impact energy`;
    },
    tear(s) {
      const E1 = this.energy(),
        k = 12,
        rf = s.R / Math.cbrt(k);
      this.b = this.b.filter((p) => p !== s);
      for (let i = 0; i < k; i++) {
        const a = (2 * Math.PI * i) / k;
        this.b.push({
          ...s,
          name: `${s.name} fragment`,
          m: s.m / k,
          R: rf,
          x: s.x + 1.8 * s.R * Math.cos(a),
          y: s.y + 1.8 * s.R * Math.sin(a),
          split: false,
          trail: [],
        });
      }
      this.heat += E1 - this.energy();
      this.note = `${s.name} crossed the Roche limit and broke into ${k} pieces`;
    },
    pick(x, y, s) {
      let best = null,
        bd = 14 / s;
      for (const p of this.b) {
        const d = Math.hypot(p.x - x, p.y - y) - Math.max(p.R, 0);
        if (d < bd && (!p.test || p.k === "craft")) [bd, best] = [d, p];
      }
      return best;
    },
    move(p, x, y) {
      p.x = x;
      p.y = y;
      p.trail = [];
      this.E0 = this.energy() + this.heat;
    },
    remove(p) {
      this.b = this.b.filter((q) => q !== p);
      this.E0 = this.energy() + this.heat;
    },
    props(p) {
      if (p.k === "craft")
        return [
          {
            label: "engine thrust (prograde, m/s²)",
            min: 0,
            max: 50,
            k: "thrust",
            get: () => p.thrust,
            set: (v) => (p.thrust = v),
            f: (v) => v.toFixed(2),
          },
          {
            label: "Put it on a circular orbit",
            button: () => this.circular(p, this.attractor(p.x, p.y, p)),
          },
        ];
      return [
        {
          label: "mass",
          min: 1e10,
          max: 1e32,
          log: true,
          get: () => p.m,
          set: (v) => {
            p.m = v;
            if (p.k === "bh") p.R = BH_RS(v);
            this.E0 = this.energy() + this.heat;
          },
          f: (v) => SB.si(v, "kg"),
        },
        {
          label: "radius",
          min: 1,
          max: 1e10,
          log: true,
          get: () => p.R,
          set: (v) => {
            if (p.k !== "bh") p.R = v;
          },
          f: (v) => SB.si(v, "m"),
        },
        {
          label: "Put it on a circular orbit",
          button: () => {
            this.circular(p, this.attractor(p.x, p.y, p));
            this.E0 = this.energy() + this.heat;
          },
        },
        {
          label: "Stop it (zero velocity)",
          button: () => {
            p.vx = p.vy = 0;
            this.E0 = this.energy() + this.heat;
          },
        },
      ];
    },
    orbit(p) {
      const A = this.attractor(p.x, p.y, p);
      if (!A) return null;
      const rx = p.x - A.x,
        ry = p.y - A.y,
        vx = p.vx - A.vx,
        vy = p.vy - A.vy,
        r = Math.hypot(rx, ry),
        v2 = vx * vx + vy * vy,
        mu = G * (A.m + (p.test ? 0 : p.m)),
        a = 1 / (2 / r - v2 / mu),
        h = rx * vy - ry * vx,
        e = Math.sqrt(
          Math.max(0, 1 + (h * h * (v2 / 2 - mu / r) * 2) / (mu * mu))
        );
      return {
        A,
        r,
        a,
        e,
        v: Math.sqrt(v2),
        vesc: Math.sqrt((2 * mu) / r),
        P: a > 0 ? 2 * Math.PI * Math.sqrt((a * a * a) / mu) : Infinity,
        roche: p.m ? 2.44 * p.R * Math.cbrt(A.m / p.m) : 0,
      };
    },
    fieldsOf() {
      const M = this.massive();
      if (!M.length) return [];
      return [
        {
          name: "gravity g",
          col: FIELD_G,
          f: (x, y) => {
            let gx = 0,
              gy = 0;
            for (const b of M) {
              const dx = b.x - x,
                dy = b.y - y,
                r2 = dx * dx + dy * dy;
              if (r2 < b.R * b.R) continue; // inside the body
              const k = (G * b.m) / (r2 * Math.sqrt(r2));
              gx += k * dx;
              gy += k * dy;
            }
            return [gx, gy];
          },
        },
      ];
    },
    draw(c, W, H, s) {
      const P = SB.P(W, H, s);
      for (const p of this.b)
        if (p.trail.length > 1 && this.o.trails) {
          c.strokeStyle = p.test
            ? "rgba(113,128,150,.35)"
            : "rgba(74,85,104,.45)";
          c.lineWidth = 1;
          c.beginPath();
          p.trail.forEach(([x, y], i) =>
            i ? c.lineTo(...P(x, y)) : c.moveTo(...P(x, y))
          );
          c.stroke();
        }
      const sel = this.sel && this.b.includes(this.sel) ? this.sel : null;
      if (sel && !sel.test) {
        const o = this.orbit(sel);
        if (o && o.roche > 0 && T[o.A.k]?.kind !== "bh") {
          const [ax, ay] = P(o.A.x, o.A.y);
          c.setLineDash([4, 4]);
          c.strokeStyle = "#c53030";
          c.beginPath();
          c.arc(ax, ay, o.roche * s, 0, 7);
          c.stroke();
          c.setLineDash([]);
          SB.text(
            c,
            `Roche limit for ${sel.name}`,
            ax + o.roche * s * 0.71,
            ay - o.roche * s * 0.71,
            "#c53030",
            11
          );
        }
      }
      for (const p of this.b) {
        const [x, y] = P(p.x, p.y);
        if (p.test && p.k !== "craft") {
          c.fillStyle = "#4a5568";
          c.fillRect(x - 1, y - 1, 2, 2);
          continue;
        }
        if (p.k === "craft") {
          c.fillStyle = "#2d3748";
          c.beginPath();
          c.moveTo(x + 6, y);
          c.lineTo(x - 4, y - 4);
          c.lineTo(x - 4, y + 4);
          c.fill();
          if (p.thrust) SB.arrow(c, x - 4, y, x - 14, y, "#dd6b20");
          continue;
        }
        const t = T[p.k] ?? T.rock,
          min = { star: 6, compact: 4, bh: 5, planet: 4, moon: 3, small: 2 }[
            t.kind
          ],
          r = Math.max(p.R * s, min);
        if (p.k === "bh") {
          c.strokeStyle = "#dd6b20";
          c.lineWidth = 2;
          c.beginPath();
          c.arc(x, y, r + 3, 0, 7);
          c.stroke();
        }
        SB.disc(c, x, y, r, t.col, p === sel ? "#3182ce" : null);
        if (p === sel || this.b.filter((q) => !q.test).length < 9)
          SB.text(c, p.name, x + r + 5, y - 4, "#2d3748", 11);
      }
      if (this.note) SB.text(c, this.note, 12, H - 40, "#9c4221", 12);
    },
    readout() {
      const M = this.massive(),
        E = this.energy(),
        bal = E + this.heat - this.E0;
      let px = 0,
        py = 0,
        L = 0;
      for (const p of M) {
        px += p.m * p.vx;
        py += p.m * p.vy;
        L += p.m * (p.x * p.vy - p.y * p.vx);
      }
      let h = `<h3>Space, built by you</h3><table>
        <tr><td>massive bodies · test particles</td><td class="num">${M.length} · ${this.b.length - M.length}</td></tr>
        <tr><td>time</td><td class="num">${SB.si(this.t / 86400, "days")}</td></tr>
        <tr><td>energy E (kinetic + gravity)</td><td class="num">${SB.si(E, "J")}</td></tr>
        <tr><td>impact and tidal heat</td><td class="num">${SB.si(this.heat, "J")}</td></tr>
        <tr><td>balance (E + heat − E₀)/|E₀|</td><td class="num">${this.E0 ? fmtE(bal / Math.abs(this.E0), 1) : "—"}</td></tr>
        <tr><td>total momentum</td><td class="num">${SB.si(Math.hypot(px, py), "kg m/s")}</td></tr></table>`;
      const p = this.sel && this.b.includes(this.sel) ? this.sel : null,
        o = p && this.orbit(p);
      if (o)
        h += `<h3>${p.name}</h3><table>
          <tr><td>orbits</td><td class="num">${o.A.name}</td></tr>
          <tr><td>distance · speed</td><td class="num">${SB.si(o.r, "m")} · ${SB.si(o.v, "m/s")}</td></tr>
          <tr><td>escape speed here</td><td class="num">${SB.si(o.vesc, "m/s")}</td></tr>
          <tr><td>semi-major axis · eccentricity</td><td class="num">${o.a > 0 ? SB.si(o.a, "m") : "unbound"} · ${o.e.toFixed(4)}</td></tr>
          <tr><td>Kepler period 2π√(a³/μ)</td><td class="num">${isFinite(o.P) ? SB.si(o.P / 86400, "days") : "—"}</td></tr>
          ${p.k === "craft" ? `<tr><td>Δv spent</td><td class="num">${SB.si(p.dv, "m/s")}</td></tr>` : ""}</table>`;
      return (
        h +
        `<p class="note">Newton's gravity between every pair, exact 1/r² with no softening, integrated by 4th-order Yoshida with a step set by the closest pair. Merges keep mass and momentum; the energy they lose is the impact heat, so the balance should stay near zero. Relativity is left out: it matters near the neutron star and black hole (inside about 10 of their radii).</p>`
      );
    },
  };
  SP.presets = [
    [
      "Earth and Moon",
      () => {
        SP.clear();
        SP.view = 1.1e9;
        SP.o.warp = 2;
        const e = SP.add("earth", 0, 0);
        const m = SP.add("moon", 3.844e8, 0);
        SP.circular(m, e);
        SP.E0 = SP.energy();
      },
    ],
    [
      "Sun, Earth, Mars, Jupiter and the asteroid belt",
      () => {
        SP.clear();
        SP.view = 1.7e12;
        SP.o.warp = 60;
        const S = SP.add("sun", 0, 0),
          AU = 1.495978707e11;
        for (const [k, a] of [
          ["earth", 1],
          ["mars", 1.524],
          ["jup", 5.204],
        ])
          SP.circular(SP.add(k, a * AU, 0), S);
        SP.place("ring", 2.7 * AU, 0, 0, 0, false);
        SP.place("trojan", 0, 0, 0, 0, false);
        SP.E0 = SP.energy();
      },
    ],
    [
      "Binary star with a planet around both",
      () => {
        SP.clear();
        SP.view = 6e11;
        SP.o.warp = 20;
        SP.place("binary", 0, 0, 0, 0, false);
        const p = SP.add("earth", 2.2e11, 0);
        SP.circular(p, { x: 0, y: 0, vx: 0, vy: 0, m: 2 * MS });
        SP.E0 = SP.energy();
      },
    ],
    [
      "A black hole tears a star apart",
      () => {
        SP.clear();
        SP.view = 3e10;
        SP.o.warp = 0.3;
        SP.add("bh", 0, 0);
        const s = SP.add("sun", -1.2e10, 0.6e10);
        const r = Math.hypot(1.2e10, 0.6e10),
          v = Math.sqrt((2 * G * 10 * MS) / r) * 0.42;
        s.vx = v;
        s.vy = -0.15 * v;
        SP.E0 = SP.energy();
      },
    ],
    [
      "Saturn's rings and a moon",
      () => {
        SP.clear();
        SP.view = 6e8;
        SP.o.warp = 0.3;
        const s = SP.add("sat", 0, 0);
        for (const r of [7.5e7, 1e8, 1.3e8])
          SP.place("ring", r, 0, 0, 0, false);
        const m = SP.add("moon", 2.4e8, 0);
        SP.circular(m, s);
        SP.E0 = SP.energy();
      },
    ],
    [
      "A spacecraft slingshots past Jupiter",
      () => {
        SP.clear();
        SP.view = 4e9;
        SP.o.warp = 3;
        SP.add("jup", 0, 0);
        SP.b.push({
          k: "craft",
          name: "Spacecraft",
          m: 1000,
          R: 5,
          x: -1.8e9,
          y: -3e8,
          vx: 1.2e4,
          vy: 0,
          test: true,
          trail: [],
          thrust: 0,
          dv: 0,
        });
        SP.E0 = SP.energy();
      },
    ],
  ];
  SB.space = SP;
})();
