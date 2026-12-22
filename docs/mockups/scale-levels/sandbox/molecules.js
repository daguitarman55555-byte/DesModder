// Molecules: classical molecular dynamics in a 10 nm box, in the units MD codes use (nm, ps, u, kJ/mol).
// Every pair of atoms in different molecules feels Lennard-Jones (Lorentz–Berthelot mixing) and
// Coulomb, summed over all pairs with no cutoff. Molecules are rigid where real ones nearly are
// (bond lengths held by RATTLE), chains bend with a harmonic angle. Walls push with a smooth WCA
// repulsion, so energy is kept; hot and cold walls are thin Langevin layers at their own temperature.
(() => {
  const kB = 0.00831446261815324, // kJ/mol/K
    KCOUL = 138.935458, // kJ/mol nm / e²
    VNM = 96.4853321; // 1 V/nm on a charge e, in kJ/mol/nm
  const AT = {
    He: { s: 0.2556, e: 0.0849, m: 4.0026, col: ["#fff5f7", "#d53f8c"] },
    Ne: { s: 0.2749, e: 0.296, m: 20.18, col: ["#fff5f5", "#e53e3e"] },
    Ar: { s: 0.3405, e: 0.9961, m: 39.948, col: ["#ebf8ff", "#3182ce"] },
    Kr: { s: 0.36, e: 1.4218, m: 83.798, col: ["#f0fff4", "#38a169"] },
    Xe: { s: 0.41, e: 1.8375, m: 131.293, col: ["#faf5ff", "#805ad5"] },
    CH4: { s: 0.373, e: 1.2305, m: 16.043, col: ["#f7fafc", "#4a5568"] },
    Na: { s: 0.2439, e: 0.36585, m: 22.99, q: 1, col: ["#fffaf0", "#dd6b20"] },
    Cl: {
      s: 0.4478,
      e: 0.14891,
      m: 35.453,
      q: -1,
      col: ["#f0fff4", "#2f855a"],
    },
    N: { s: 0.331, e: 0.29932, m: 14.007, col: ["#ebf4ff", "#434190"] },
    O: { s: 0.302, e: 0.4074, m: 15.999, col: ["#fff5f5", "#c53030"] },
    Ow: {
      s: 0.315061,
      e: 0.636386,
      m: 15.9994,
      q: -0.834,
      col: ["#fff5f5", "#e53e3e"],
    },
    Hw: { s: 0.04, e: 0.192, m: 1.008, q: 0.417, col: ["#ffffff", "#a0aec0"] },
    CH3: { s: 0.375, e: 0.81482, m: 15.035, col: ["#f7fafc", "#2d3748"] },
    CH2: { s: 0.395, e: 0.38246, m: 14.027, col: ["#f7fafc", "#4a5568"] },
  };
  const deg = Math.PI / 180;
  function chain(n) {
    const at = [],
      cons = [],
      ang = [];
    for (let i = 0; i < n; i++) {
      at.push([
        i === 0 || i === n - 1 ? "CH3" : "CH2",
        i * 0.154 * Math.sin(57 * deg),
        i % 2 ? 0.154 * Math.cos(57 * deg) : 0,
      ]);
      if (i) cons.push([i - 1, i, 0.154]);
      if (i > 1) ang.push([i - 2, i - 1, i, 114 * deg, 519.65]);
    }
    return { at, cons, ang };
  }
  const MOL = {
    He: { name: "Helium", at: [["He", 0, 0]] },
    Ne: { name: "Neon", at: [["Ne", 0, 0]] },
    Ar: { name: "Argon", at: [["Ar", 0, 0]] },
    Kr: { name: "Krypton", at: [["Kr", 0, 0]] },
    Xe: { name: "Xenon", at: [["Xe", 0, 0]] },
    CH4: { name: "Methane", at: [["CH4", 0, 0]] },
    Na: { name: "Sodium ion Na⁺", at: [["Na", 0, 0]] },
    Cl: { name: "Chloride ion Cl⁻", at: [["Cl", 0, 0]] },
    N2: {
      name: "Nitrogen N₂",
      at: [
        ["N", -0.055, 0],
        ["N", 0.055, 0],
      ],
      cons: [[0, 1, 0.11]],
    },
    O2: {
      name: "Oxygen O₂",
      at: [
        ["O", -0.0605, 0],
        ["O", 0.0605, 0],
      ],
      cons: [[0, 1, 0.121]],
    },
    H2O: {
      name: "Water (rigid TIP3P)",
      at: [
        ["Ow", 0, 0],
        [
          "Hw",
          0.09572 * Math.sin(52.26 * deg),
          0.09572 * Math.cos(52.26 * deg),
        ],
        [
          "Hw",
          -0.09572 * Math.sin(52.26 * deg),
          0.09572 * Math.cos(52.26 * deg),
        ],
      ],
      cons: [
        [0, 1, 0.09572],
        [0, 2, 0.09572],
        [1, 2, 0.15139],
      ],
    },
    C10: { name: "Decane chain", ...chain(10) },
    NaCl: {
      name: "Na⁺Cl⁻ ion pair",
      at: [
        ["Na", -0.14, 0],
        ["Cl", 0.14, 0],
      ],
    },
  };
  const MO = {
    name: "Molecules",
    view: 1.2e-8,
    o: {
      warp: 2,
      T: 300,
      thermo: false,
      bath: false,
      implicit: false,
      Ex: 0,
      Ey: 0,
      gexp: 0,
      hist: true,
    },
    a: [], // atoms {t, x, y, vx, vy, fx, fy, mol}
    mols: [], // {k, atoms: [indices into a], cons, ang, excl: Set}
    walls: [],
    t: 0,
    items: [
      ...Object.entries(MOL).map(([k, v]) => ({
        k,
        name: v.name,
        g: ["He", "Ne", "Ar", "Kr", "Xe"].includes(k)
          ? "Noble gases"
          : ["Na", "Cl", "NaCl"].includes(k)
            ? "Ions"
            : "Molecules",
        help: `tap: one, at the set temperature; drag: thrown`,
      })),
      {
        k: "crystal",
        name: "Argon crystal (19 atoms)",
        g: "Noble gases",
        help: "a cold hexagonal cluster: heat it and watch it melt",
      },
      { k: "wall", name: "Wall", g: "Walls", help: "drag to draw" },
      {
        k: "hot",
        name: "Hot wall",
        g: "Walls",
        help: "a wall at its own temperature, hotter",
      },
      {
        k: "cold",
        name: "Cold wall",
        g: "Walls",
        help: "a wall at its own temperature, colder",
      },
      {
        k: "divider",
        name: "Divider with a hole",
        g: "Walls",
        help: "effusion: light atoms get through faster",
      },
      {
        k: "piston",
        name: "Piston",
        g: "Walls",
        help: "the lid becomes a heavy piston pressed by an outside pressure",
      },
      {
        k: "sticky",
        name: "Sticky surface (graphite-like)",
        g: "Walls",
        help: "attracts atoms: they stick and slide (adsorption)",
      },
    ],
    clock() {
      return `1 s on screen = ${this.o.warp.toFixed(2)} ps${this.slowed ? " (slowed to keep up)" : ""}`;
    },
    env() {
      return [
        {
          label: "time warp (ps per second)",
          min: 0.1,
          max: 30,
          log: true,
          k: "warp",
          f: (v) => v.toFixed(2),
        },
        {
          label: "temperature for new molecules (and the thermostat)",
          min: 10,
          max: 2000,
          log: true,
          k: "T",
          f: (v) => v.toFixed(0) + " K",
        },
        {
          label:
            "implicit water: charges screened by εr = 78.4, friction from each ion's measured diffusion",
          check: true,
          k: "implicit",
        },
        {
          label: "thermostat on (else energy is conserved)",
          check: true,
          k: "thermo",
        },
        ...(this.o.thermo
          ? [
              {
                label:
                  "thermostat on neutral atoms only (ions feel only collisions)",
                check: true,
                k: "bath",
              },
            ]
          : []),
        {
          label: "electric field, sideways",
          min: -3,
          max: 3,
          step: 0.01,
          k: "Ex",
          f: (v) => v.toFixed(2) + " V/nm",
        },
        {
          label: "electric field, up",
          min: -3,
          max: 3,
          step: 0.01,
          k: "Ey",
          f: (v) => v.toFixed(2) + " V/nm",
        },
        {
          label: "gravity, × 10^k (real g does nothing you can see here)",
          min: 0,
          max: 15,
          step: 1,
          k: "gexp",
          f: (v) => `g × 10^${v.toFixed(0)}`,
        },
        { label: "speed histogram", check: true, k: "hist" },
      ];
    },
    clear() {
      this.a = [];
      this.mols = [];
      this.t = 0;
      this.walls = this.boxWalls();
      this.E0 = null;
      this.pres = [];
      this.vsum = {};
    },
    boxWalls() {
      const L = 5;
      return [
        { x1: -L, y1: -L, x2: L, y2: -L, bottom: true },
        { x1: L, y1: -L, x2: L, y2: L },
        { x1: L, y1: L, x2: -L, y2: L, lid: true },
        { x1: -L, y1: L, x2: -L, y2: -L },
      ];
    },
    dragLabel(dx, dy) {
      return `v = ${(Math.hypot(dx, dy) * 1e9 * 400).toFixed(0)} m/s`;
    },
    // -------------------------------------------------- placing
    addMol(k, x, y, vx, vy, ang = Math.random() * 2 * Math.PI, T = this.o.T) {
      const M = MOL[k],
        c = Math.cos(ang),
        s = Math.sin(ang),
        idx = [];
      const pos = M.at.map(([t, px, py]) => [
        t,
        x + c * px - s * py,
        y + s * px + c * py,
      ]);
      for (const [t, px, py] of pos)
        for (const b of this.a) {
          const sg = (AT[t].s + AT[b.t].s) / 2;
          // no closer than 0.95σ, where the LJ energy is under 2ε: an overlap would heat the gas by tens of kJ/mol
          if (Math.hypot(px - b.x, py - b.y) < 0.95 * sg) return false;
        }
      for (const [t, px, py] of pos)
        for (const w of this.walls)
          if (SB.segDist(px, py, w.x1, w.y1, w.x2, w.y2)[0] < 0.9 * AT[t].s)
            return false;
      for (const [t, px, py] of pos) {
        const sd = Math.sqrt((kB * T) / AT[t].m);
        idx.push(this.a.length);
        this.a.push({
          t,
          x: px,
          y: py,
          vx: vx + sd * gauss(),
          vy: vy + sd * gauss(),
          fx: 0,
          fy: 0,
          mol: this.mols.length,
        });
      }
      // exclusions: atoms joined by three bonds or fewer (1-2, 1-3, 1-4, as TraPPE does) do not feel each other's LJ and Coulomb
      const cons = M.cons ?? [],
        excl = new Set(),
        nb = idx.map(() => []);
      for (const [i, j] of cons) {
        nb[i].push(j);
        nb[j].push(i);
      }
      for (let i = 0; i < idx.length; i++) {
        const seen = new Map([[i, 0]]),
          q = [i];
        while (q.length) {
          const u = q.shift();
          if (seen.get(u) >= 3) continue;
          for (const w of nb[u])
            if (!seen.has(w)) seen.set(w, seen.get(u) + 1), q.push(w);
        }
        for (const j of seen.keys())
          if (j !== i) excl.add(idx[i] * 65536 + idx[j]);
      }
      if (M.cons && k !== "NaCl")
        for (let i = 0; i < idx.length; i++)
          for (let j = 0; j < idx.length; j++)
            if (i !== j && k !== "C10") excl.add(idx[i] * 65536 + idx[j]);
      this.mols.push({
        k,
        idx,
        cons: cons.map(([i, j, d]) => [idx[i], idx[j], d]),
        ang: (M.ang ?? []).map(([i, j, l, t0, kk]) => [
          idx[i],
          idx[j],
          idx[l],
          t0,
          kk,
        ]),
        excl,
      });
      this.rattleV();
      return true;
    },
    place(k, x, y, dx, dy, dragged) {
      x *= 1e9;
      y *= 1e9;
      const vx = dragged ? dx * 1e9 * 0.4 : 0,
        vy = dragged ? dy * 1e9 * 0.4 : 0;
      if (MOL[k]) {
        for (let tries = 0; tries < 40; tries++)
          if (
            this.addMol(
              k,
              x + (tries ? (Math.random() - 0.5) * 0.8 : 0),
              y + (tries ? (Math.random() - 0.5) * 0.8 : 0),
              vx,
              vy
            )
          )
            break;
      } else if (k === "crystal") {
        const d = 2 ** (1 / 6) * AT.Ar.s;
        for (let i = -2; i <= 2; i++)
          for (let j = -2; j <= 2; j++) {
            const px = (i + j / 2) * d,
              py = (j * d * Math.sqrt(3)) / 2;
            if (Math.hypot(px, py) < 2.1 * d)
              this.addMol("Ar", x + px, y + py, vx, vy, 0, 1);
          }
      } else if (k === "piston") {
        const lid = this.walls.find((w) => w.lid);
        if (lid) Object.assign(lid, { piston: true, M: 2000, v: 0, Pext: 0.5 });
        for (const w of this.walls) {
          // the side walls grow upward so the piston can rise
          if (w.x1 === 5 && w.x2 === 5) w.y2 = 15;
          if (w.x1 === -5 && w.x2 === -5) w.y1 = 15;
        }
      } else {
        const [x2, y2] =
          dragged && Math.hypot(dx, dy) > 1.2e-10
            ? [x + dx * 1e9, y + dy * 1e9]
            : k === "divider"
              ? [x, 5]
              : [x + 2, y];
        if (k === "divider") {
          const g = 0.9;
          this.walls.push(
            { x1: x, y1: -5, x2: x, y2: y - g / 2, div: true },
            { x1: x, y1: y + g / 2, x2: x, y2: 5, div: true }
          );
        } else
          this.walls.push({
            x1: x,
            y1: y,
            x2,
            y2,
            T: k === "hot" ? 900 : k === "cold" ? 60 : undefined,
            sticky: k === "sticky",
          });
        // a wall cannot be built through matter: molecules it would cut are taken out
        const nw =
          k === "divider" ? this.walls.slice(-2) : this.walls.slice(-1);
        // one at a time: removing a molecule renumbers the rest
        const cuts = (m) =>
          m.idx.some((i) =>
            nw.some(
              (w) =>
                SB.segDist(
                  this.a[i].x,
                  this.a[i].y,
                  w.x1,
                  w.y1,
                  w.x2,
                  w.y2
                )[0] <
                0.9 * AT[this.a[i].t].s
            )
          );
        for (let m = this.mols.find(cuts); m; m = this.mols.find(cuts))
          this.remove(m);
      }
      this.E0 = null;
    },
    // -------------------------------------------------- forces
    forces() {
      const A = this.a,
        n = A.length;
      let U = 0;
      for (const p of A) {
        p.fx = 0;
        p.fy = 0;
      }
      for (let i = 0; i < n; i++) {
        const a = A[i],
          ta = AT[a.t];
        for (let j = i + 1; j < n; j++) {
          const b = A[j];
          if (a.mol === b.mol && this.mols[a.mol].excl.has(i * 65536 + j))
            continue;
          const tb = AT[b.t],
            dx = a.x - b.x,
            dy = a.y - b.y,
            sg = (ta.s + tb.s) / 2,
            r2 = Math.max(dx * dx + dy * dy, 0.36 * sg * sg), // below 0.6σ only if something was dropped on top: cap, don't explode
            ep = Math.sqrt(ta.e * tb.e),
            s6 = ((sg * sg) / r2) ** 3;
          let f = (24 * ep * s6 * (2 * s6 - 1)) / r2; // −dU/dr ÷ r
          U += 4 * ep * s6 * (s6 - 1);
          if (ta.q && tb.q) {
            const r = Math.sqrt(r2),
              e = (KCOUL * ta.q * tb.q) / (r * (this.o.implicit ? 78.4 : 1));
            U += e;
            f += e / r2;
          }
          a.fx += f * dx;
          a.fy += f * dy;
          b.fx -= f * dx;
          b.fy -= f * dy;
        }
      }
      // chain angles: U = ½k(θ − θ₀)²
      for (const m of this.mols)
        for (const [i, j, l, t0, k] of m.ang) {
          const a = A[i],
            b = A[j],
            c = A[l],
            ux = a.x - b.x,
            uy = a.y - b.y,
            vx = c.x - b.x,
            vy = c.y - b.y,
            lu = Math.hypot(ux, uy),
            lv = Math.hypot(vx, vy),
            cs = Math.max(-1, Math.min(1, (ux * vx + uy * vy) / (lu * lv))),
            th = Math.acos(cs),
            sn = Math.max(1e-9, Math.sin(th)),
            dU = k * (th - t0);
          U += 0.5 * k * (th - t0) ** 2;
          // dθ/da = −(v̂ − cosθ û)/(|u| sinθ)
          const fax = (dU * (vx / lv - (cs * ux) / lu)) / (lu * sn),
            fay = (dU * (vy / lv - (cs * uy) / lu)) / (lu * sn),
            fcx = (dU * (ux / lu - (cs * vx) / lv)) / (lv * sn),
            fcy = (dU * (uy / lu - (cs * vy) / lv)) / (lv * sn);
          a.fx += fax;
          a.fy += fay;
          c.fx += fcx;
          c.fy += fcy;
          b.fx -= fax + fcx;
          b.fy -= fay + fcy;
        }
      // walls
      let wallF = 0;
      for (const w of this.walls) {
        w.F = 0;
        for (const p of A) {
          const [d, qx, qy] = SB.segDist(p.x, p.y, w.x1, w.y1, w.x2, w.y2),
            nx = (p.x - qx) / (d || 1),
            ny = (p.y - qy) / (d || 1);
          const sw = 0.5 * AT[p.t].s + 0.05,
            rc = 1.122462 * sw;
          if (d < rc) {
            const dc = Math.max(d, 0.6 * sw), // a wall drawn through an atom pushes it out hard, not infinitely
              s6 = (sw / dc) ** 6,
              f = (24 * s6 * (2 * s6 - 1)) / dc; // WCA with ε = 1 kJ/mol
            U += 4 * s6 * (s6 - 1) + 1;
            p.fx += f * nx;
            p.fy += f * ny;
            w.F += f;
          }
          if (w.sticky && d < 1.2) {
            // a 9-3 wall: U = ε[(2/15)(σ/d)⁹ − (σ/d)³], ε = 6 kJ/mol, σ = 0.34 nm, shifted to zero at 1.2 nm
            const e = 6,
              s = 0.34,
              u = (dd) => e * ((2 / 15) * (s / dd) ** 9 - (s / dd) ** 3);
            U += u(Math.max(d, 0.15)) - u(1.2);
            const dd = Math.max(d, 0.15),
              f =
                e * (((18 / 15) * s ** 9) / dd ** 10 - (3 * s ** 3) / dd ** 4);
            p.fx += f * nx;
            p.fy += f * ny;
          }
        }
      }
      // outside fields
      const g = 9.80665e-15 * 10 ** this.o.gexp;
      for (const p of A) {
        const t = AT[p.t];
        if (t.q) {
          p.fx += t.q * this.o.Ex * VNM;
          p.fy += t.q * this.o.Ey * VNM;
          U -= t.q * (this.o.Ex * p.x + this.o.Ey * p.y) * VNM;
        }
        p.fy -= t.m * g;
        U += t.m * g * p.y;
      }
      const lid = this.walls.find((w) => w.piston);
      if (lid) U += lid.Pext * 10 * lid.y1 + lid.M * g * lid.y1;
      this.U = U;
    },
    shake(old) {
      for (let it = 0; it < 60; it++) {
        let ok = true;
        for (const m of this.mols)
          for (const [i, j, d] of m.cons) {
            const a = this.a[i],
              b = this.a[j],
              rx = a.x - b.x,
              ry = a.y - b.y,
              diff = rx * rx + ry * ry - d * d;
            if (Math.abs(diff) < 1e-10 * d * d) continue;
            ok = false;
            const ox = old[i][0] - old[j][0],
              oy = old[i][1] - old[j][1],
              ia = 1 / AT[a.t].m,
              ib = 1 / AT[b.t].m,
              g = diff / (2 * (ia + ib) * (rx * ox + ry * oy));
            a.x -= g * ox * ia;
            a.y -= g * oy * ia;
            b.x += g * ox * ib;
            b.y += g * oy * ib;
            a.vx -= (g * ox * ia) / this.dt;
            a.vy -= (g * oy * ia) / this.dt;
            b.vx += (g * ox * ib) / this.dt;
            b.vy += (g * oy * ib) / this.dt;
          }
        if (ok) break;
      }
    },
    rattleV() {
      for (let it = 0; it < 60; it++) {
        let ok = true;
        for (const m of this.mols)
          for (const [i, j, d] of m.cons) {
            const a = this.a[i],
              b = this.a[j],
              rx = a.x - b.x,
              ry = a.y - b.y,
              ia = 1 / AT[a.t].m,
              ib = 1 / AT[b.t].m,
              k =
                (rx * (a.vx - b.vx) + ry * (a.vy - b.vy)) / (d * d * (ia + ib));
            if (Math.abs(k) < 1e-12) continue;
            ok = false;
            a.vx -= k * rx * ia;
            a.vy -= k * ry * ia;
            b.vx += k * rx * ib;
            b.vy += k * ry * ib;
          }
        if (ok) break;
      }
    },
    // -------------------------------------------------- velocity Verlet with RATTLE, dt = 2 fs
    step(dtR) {
      this.dt = 0.002;
      if (!this.a.length) return;
      const n = Math.min(
          250,
          Math.max(1, Math.round((dtR * this.o.warp) / this.dt))
        ),
        h = this.dt,
        lid = this.walls.find((w) => w.piston);
      if (this.E0 == null) {
        this.forces();
        this.E0 = this.energy();
      }
      const t0 = performance.now();
      this.slowed = false;
      for (let it = 0; it < n; it++) {
        if (it > 0 && performance.now() - t0 > 14) {
          this.slowed = true; // the clock slows down instead of the page stuttering
          break;
        }
        const old = this.a.map((p) => [p.x, p.y]);
        for (const p of this.a) {
          const m = AT[p.t].m;
          p.vx += (p.fx / m) * (h / 2);
          p.vy += (p.fy / m) * (h / 2);
          p.x += p.vx * h;
          p.y += p.vy * h;
        }
        if (lid) {
          // the piston: M ÿ = (push of the atoms) − P_ext·L − M g
          const a =
            (lid.F - lid.Pext * 10) / lid.M - 9.80665e-15 * 10 ** this.o.gexp;
          lid.v += (a * h) / 2;
          lid.y1 = lid.y2 = lid.y1 + lid.v * h;
        }
        this.shake(old);
        this.forces();
        for (const p of this.a) {
          const m = AT[p.t].m;
          p.vx += (p.fx / m) * (h / 2);
          p.vy += (p.fy / m) * (h / 2);
        }
        if (lid)
          lid.v +=
            ((lid.F - lid.Pext * 10) / lid.M -
              9.80665e-15 * 10 ** this.o.gexp) *
            (h / 2);
        // thermostats: hot and cold walls are thin Langevin layers; the global one is optional
        let touched = false;
        for (const w of this.walls)
          if (w.T)
            for (const p of this.a)
              if (SB.segDist(p.x, p.y, w.x1, w.y1, w.x2, w.y2)[0] < 0.6)
                this.langevin(p, w.T, 5, h), (touched = true);
        // the global thermostat: friction 1/ps, or 20/ps while a freshly built system settles; with "bath" only neutral
        // atoms feel it, so ions are slowed by collisions with them rather than by the thermostat
        if (this.o.implicit) {
          // implicit water: each atom feels the friction its measured diffusion constant implies, γ = kT/(mD) (Einstein),
          // so drift in a field obeys v = qE·D/kT and a free ion spreads as ⟨x²⟩ = 2Dt per axis
          for (const p of this.a)
            this.langevin(p, this.o.T, this.gammaOf(p.t), h);
          // counted only away from the walls, where nothing but the field and the water acts
          for (const p of this.a)
            if (AT[p.t].q && Math.abs(p.x) < 3.8 && Math.abs(p.y) < 3.8) {
              (this.vsum ??= {})[p.t] ??= [0, 0];
              this.vsum[p.t][0] += p.vx * h;
              this.vsum[p.t][1] += h;
            }
        } else if (this.o.thermo)
          for (const p of this.a)
            if (!this.o.bath || !AT[p.t].q)
              this.langevin(
                p,
                this.o.T,
                this.t < (this.settle ?? 0) ? 20 : 1,
                h
              );
        this.rattleV();
        this.t += h;
        const bot = this.walls.find((w) => w.bottom),
          top = this.walls.find((w) => w.lid);
        if (bot && top) this.pres.push((bot.F + top.F) / 20); // force per length on the floor and the lid
        if (this.pres.length > 5000) this.pres.shift();
      }
      this.open =
        this.walls.some((w) => w.T) || this.o.thermo || this.o.implicit;
    },
    Dwater(t) {
      // diffusion in water at 25 °C, nm²/ps: Na⁺ and Cl⁻ measured (CRC); others from Stokes–Einstein with radius σ/2
      const meas = { Na: 1.334e-3, Cl: 2.032e-3 };
      return (
        meas[t] ??
        ((KB * this.o.T) / (6 * Math.PI * 8.9e-4 * (AT[t].s / 2) * 1e-9)) * 1e6
      );
    },
    gammaOf(t) {
      return (kB * this.o.T) / (AT[t].m * this.Dwater(t));
    },
    langevin(p, T, xi, h) {
      const m = AT[p.t].m,
        c = Math.exp(-xi * h),
        s = Math.sqrt(((kB * T) / m) * (1 - c * c));
      p.vx = c * p.vx + s * gauss();
      p.vy = c * p.vy + s * gauss();
    },
    energy() {
      let K = 0;
      for (const p of this.a)
        K += 0.5 * AT[p.t].m * (p.vx * p.vx + p.vy * p.vy);
      const lid = this.walls.find((w) => w.piston);
      if (lid) K += 0.5 * lid.M * lid.v * lid.v;
      this.K = K;
      return K + this.U;
    },
    temperature() {
      const nc = this.mols.reduce((s, m) => s + m.cons.length, 0),
        dof = 2 * this.a.length - nc;
      let K = 0;
      for (const p of this.a)
        K += 0.5 * AT[p.t].m * (p.vx * p.vx + p.vy * p.vy);
      return dof > 0 ? (2 * K) / (dof * kB) : 0;
    },
    // -------------------------------------------------- picking and editing
    pick(x, y, s) {
      x *= 1e9;
      y *= 1e9;
      const tol = 14 / (s * 1e-9);
      let best = null,
        bd = tol;
      for (const w of this.walls) {
        const d = SB.segDist(x, y, w.x1, w.y1, w.x2, w.y2)[0];
        if (d < bd) [bd, best] = [d, w];
      }
      for (const m of this.mols)
        for (const i of m.idx) {
          const d = Math.hypot(this.a[i].x - x, this.a[i].y - y);
          if (d < bd) [bd, best] = [d, m];
        }
      return best;
    },
    move(o, x, y) {
      x *= 1e9;
      y *= 1e9;
      if (o.idx) {
        const a0 = this.a[o.idx[0]],
          dx = x - a0.x,
          dy = y - a0.y;
        for (const i of o.idx) {
          this.a[i].x += dx;
          this.a[i].y += dy;
        }
      } else {
        const cx = (o.x1 + o.x2) / 2,
          cy = (o.y1 + o.y2) / 2;
        Object.assign(o, {
          x1: o.x1 + x - cx,
          x2: o.x2 + x - cx,
          y1: o.y1 + y - cy,
          y2: o.y2 + y - cy,
        });
      }
      this.E0 = null;
    },
    remove(o) {
      if (o.idx) {
        const gone = new Set(o.idx),
          map = new Map(),
          keep = [];
        this.a.forEach((p, i) => {
          if (!gone.has(i)) {
            map.set(i, keep.length);
            keep.push(p);
          }
        });
        const mols = this.mols.filter((m) => m !== o);
        this.a = [];
        this.mols = [];
        const saved = keep;
        for (const m of mols) {
          const atoms = m.idx.map((i) => saved[map.get(i)]);
          const M = MOL[m.k],
            idx = [];
          for (const p of atoms) {
            idx.push(this.a.length);
            this.a.push({ ...p, mol: this.mols.length });
          }
          const off = (i) => idx[m.idx.indexOf(i)];
          const excl = new Set();
          for (const key of m.excl)
            excl.add(off(Math.floor(key / 65536)) * 65536 + off(key % 65536));
          this.mols.push({
            k: m.k,
            idx,
            cons: m.cons.map(([i, j, d]) => [off(i), off(j), d]),
            ang: m.ang.map(([i, j, l, t0, k]) => [
              off(i),
              off(j),
              off(l),
              t0,
              k,
            ]),
            excl,
          });
        }
      } else this.walls = this.walls.filter((w) => w !== o);
      this.E0 = null;
    },
    props(o) {
      if (o.idx) {
        return [
          {
            label: "Heat it up (×2 its speed)",
            button: () => {
              for (const i of o.idx) {
                this.a[i].vx *= 2;
                this.a[i].vy *= 2;
              }
              this.rattleV();
              this.E0 = null;
            },
          },
          {
            label: "Stop it",
            button: () => {
              for (const i of o.idx) this.a[i].vx = this.a[i].vy = 0;
              this.E0 = null;
            },
          },
        ];
      }
      if (o.piston)
        return [
          {
            label: "outside pressure on the piston",
            min: 0,
            max: 30,
            get: () => o.Pext,
            set: (v) => {
              o.Pext = v;
              this.E0 = null;
            },
            f: (v) =>
              `${v.toFixed(2)} kJ/mol/nm² = ${(v * 1.66054).toFixed(2)} mN/m`,
          },
          {
            label: "piston mass",
            min: 100,
            max: 1e5,
            log: true,
            get: () => o.M,
            set: (v) => (o.M = v),
            f: (v) => SB.si(v, "u"),
          },
        ];
      if (o.T)
        return [
          {
            label: "wall temperature",
            min: 10,
            max: 3000,
            log: true,
            get: () => o.T,
            set: (v) => (o.T = v),
            f: (v) => v.toFixed(0) + " K",
          },
        ];
      return [];
    },
    fieldsOf() {
      const Q = this.a.filter((p) => AT[p.t].q),
        { Ex, Ey } = this.o;
      if (!Q.length && !Ex && !Ey) return [];
      const k = KCOUL / VNM / (this.o.implicit ? 78.4 : 1); // V nm per charge e
      return [
        {
          name: `electric field E${Q.length ? ", averaged over recent frames" : ""}`,
          col: FIELD_E,
          avg: true,
          f: (X, Y) => {
            const x = X * 1e9,
              y = Y * 1e9;
            let fx = Ex,
              fy = Ey;
            for (const p of Q) {
              const dx = x - p.x,
                dy = y - p.y,
                r2 = dx * dx + dy * dy + 0.01, // blunt inside an atom, 0.1 nm
                e = (k * AT[p.t].q) / (r2 * Math.sqrt(r2));
              fx += e * dx;
              fy += e * dy;
            }
            return [fx, fy];
          },
        },
      ];
    },
    draw(c, W, H, sm) {
      const s = sm * 1e-9,
        P = (x, y) => [W / 2 + x * s, H / 2 - y * s];
      for (const w of this.walls) {
        c.strokeStyle =
          w === this.sel
            ? "#3182ce"
            : w.T
              ? w.T > this.o.T
                ? "#e53e3e"
                : "#3182ce"
              : w.sticky
                ? "#2d3748"
                : "#4a5568";
        c.lineWidth = w.piston ? 7 : w.sticky ? 5 : w.T ? 4 : 2.5;
        c.setLineDash(w.sticky ? [3, 2] : []);
        c.beginPath();
        c.moveTo(...P(w.x1, w.y1));
        c.lineTo(...P(w.x2, w.y2));
        c.stroke();
        c.setLineDash([]);
        if (w.piston) {
          const [x, y] = P(0, w.y1);
          SB.arrow(c, x, y - 34, x, y - 6, "#2d3748");
          SB.text(
            c,
            `piston, P_ext = ${(w.Pext * 1.66054).toFixed(2)} mN/m`,
            x + 8,
            y - 16,
            "#2d3748",
            11
          );
        }
        if (w.T)
          SB.text(
            c,
            `${w.T.toFixed(0)} K`,
            ...P((w.x1 + w.x2) / 2, (w.y1 + w.y2) / 2),
            w.T > this.o.T ? "#c53030" : "#2b6cb0",
            11
          );
      }
      for (const m of this.mols) {
        for (const [i, j] of m.cons) {
          c.strokeStyle = "#718096";
          c.lineWidth = 2;
          c.beginPath();
          c.moveTo(...P(this.a[i].x, this.a[i].y));
          c.lineTo(...P(this.a[j].x, this.a[j].y));
          c.stroke();
        }
        for (const i of m.idx) {
          const p = this.a[i],
            t = AT[p.t];
          SB.disc(
            c,
            ...P(p.x, p.y),
            (t.s / 2) * s,
            t.col,
            m === this.sel ? "#3182ce" : null
          );
          if (t.q && t.s > 0.2)
            SB.text(
              c,
              t.q > 0 ? "+" : "−",
              P(p.x, p.y)[0] - 3,
              P(p.x, p.y)[1] + 4,
              "#fff",
              10
            );
        }
      }
      if (this.o.hist && this.a.length > 8) {
        // speeds of the commonest atom against the 2D Maxwell–Boltzmann law at the measured temperature
        const cnt = {};
        for (const p of this.a) cnt[p.t] = (cnt[p.t] ?? 0) + 1;
        const t = Object.keys(cnt).sort((x, y) => cnt[y] - cnt[x])[0],
          m = AT[t].m,
          T = this.temperature(),
          vmax = 4 * Math.sqrt((kB * T) / m),
          nb = 24,
          bins = new Array(nb).fill(0);
        for (const p of this.a)
          if (p.t === t)
            bins[
              Math.min(nb - 1, Math.floor((Math.hypot(p.vx, p.vy) / vmax) * nb))
            ]++;
        this.vh = (this.vh ?? bins).map((v, i) => 0.97 * v + 0.03 * bins[i]);
        const x0 = 10,
          y0 = H - 110,
          w = 190,
          hh = 90;
        SB.hist(
          c,
          x0,
          y0,
          w,
          hh,
          this.vh,
          "rgba(49,130,206,.5)",
          `${t} speeds vs Maxwell–Boltzmann, ${T.toFixed(0)} K`
        );
        const N = cnt[t],
          dv = vmax / nb,
          mx = Math.max(1, ...this.vh);
        c.strokeStyle = "#c53030";
        c.lineWidth = 1.5;
        c.beginPath();
        for (let i = 0; i <= 60; i++) {
          const v = (i / 60) * vmax,
            f =
              ((N * dv * m * v) / (kB * T)) *
              Math.exp((-m * v * v) / (2 * kB * T));
          c.lineTo(x0 + (i / 60) * w, y0 + hh - ((hh - 16) * f) / mx);
        }
        c.stroke();
      }
    },
    sides() {
      // with a divider: how many of each kind are on each side (Graham's law: rate ∝ 1/√m)
      const d = this.walls.find((w) => w.div);
      if (!d) return "";
      const c = {};
      for (const m of this.mols) {
        const x = this.a[m.idx[0]].x,
          k = MOL[m.k].name;
        c[k] ??= [0, 0];
        c[k][x < d.x1 ? 0 : 1]++;
      }
      return Object.entries(c)
        .map(
          ([k, [l, r]]) =>
            `<tr><td>${k}: left · right of the divider</td><td class="num">${l} · ${r}</td></tr>`
        )
        .join("");
    },
    drift() {
      // ions in implicit water with a field: measured mean speed along E against Nernst–Einstein v = qE·D/kT
      if (!this.o.implicit || !this.o.Ex || !this.vsum) return "";
      let h = "";
      for (const [t, [sx, st]] of Object.entries(this.vsum)) {
        if (st <= 0) continue;
        const v =
          (AT[t].q * this.o.Ex * VNM * this.Dwater(t)) / (kB * this.o.T);
        h += `<tr><td>${t === "Na" ? "Na⁺" : t === "Cl" ? "Cl⁻" : t} drift: measured · v = qE·D/kT</td><td class="num">${(sx / st).toFixed(4)} · ${v.toFixed(4)} nm/ps</td></tr>`;
      }
      if (h)
        h += `<tr><td colspan="2" class="note">The law is for a lone ion; here they run a little slower because opposite charges pull back on each other (the relaxation effect of Debye–Hückel–Onsager).</td></tr>`;
      return h;
    },
    readout() {
      if (!this.a.length)
        return `<h3>Molecules, built by you</h3><p class="note">Pick a molecule on the left, then tap inside the box.</p>`;
      const E = this.energy(),
        T = this.temperature(),
        lid = this.walls.find((w) => w.piston),
        area = 10 * ((lid ? lid.y1 : 5) + 5),
        Pw = this.pres.length
          ? this.pres.reduce((a, b) => a + b, 0) / this.pres.length
          : 0,
        nmol = this.mols.length;
      return `<h3>Molecules, built by you</h3><table>
        <tr><td>molecules · atoms</td><td class="num">${nmol} · ${this.a.length}</td></tr>
        <tr><td>temperature (from ½mv², per degree of freedom)</td><td class="num">${T.toFixed(1)} K</td></tr>
        <tr><td>energy E (kinetic + LJ + Coulomb + walls + fields)</td><td class="num">${(E / nmol).toFixed(4)} kJ/mol per molecule</td></tr>
        <tr><td>drift since start${this.open ? " (heat bath on: not kept)" : ""}</td><td class="num">${fmtE(Math.abs((E - this.E0) / (this.K || 1)), 1)} of KE</td></tr>
        <tr><td>wall pressure (2D: force per length)</td><td class="num">${(Pw * 1.66054).toFixed(3)} mN/m</td></tr>
        <tr><td>ideal gas N k T / A</td><td class="num">${(((nmol * kB * T) / area) * 1.66054).toFixed(3)} mN/m</td></tr>
        <tr><td>time</td><td class="num">${this.t.toFixed(2)} ps</td></tr>${this.sides()}${this.drift()}</table>
        <p class="note">Classical MD in a plane (a 2D slice of the real thing, so pressure is a force per length). Parameters: noble gases from viscosity data, methane, N₂, O₂ and alkanes from TraPPE, water rigid TIP3P (CHARMM), ions Joung–Cheatham. All pairs, no cutoff, dt = 2 fs. Atoms are classical: fine for these heavy atoms at room temperature, wrong for helium below about 20 K.</p>`;
    },
  };
  MO.clear();
  const fill = (k, n, x0, x1, y0, y1, T) => {
    for (let i = 0; i < n; i++)
      for (let t = 0; t < 30; t++)
        if (
          MO.addMol(
            k,
            x0 + Math.random() * (x1 - x0),
            y0 + Math.random() * (y1 - y0),
            0,
            0,
            undefined,
            T
          )
        )
          break;
  };
  MO.presets = [
    [
      "Argon gas",
      () => {
        MO.clear();
        MO.o.thermo = false;
        fill("Ar", 70, -4.6, 4.6, -4.6, 4.6, 300);
      },
    ],
    [
      "Effusion: helium escapes faster than xenon",
      () => {
        MO.clear();
        MO.walls.push(
          { x1: 0, y1: -5, x2: 0, y2: -0.45, div: true },
          { x1: 0, y1: 0.45, x2: 0, y2: 5, div: true }
        );
        fill("He", 30, -4.6, -0.5, -4.6, 4.6, 300);
        fill("Xe", 30, -4.6, -0.5, -4.6, 4.6, 300);
      },
    ],
    [
      "Heat flows from a hot wall to a cold one",
      () => {
        MO.clear();
        MO.walls.push(
          { x1: -4.7, y1: -4.7, x2: -4.7, y2: 4.7, T: 900 },
          { x1: 4.7, y1: -4.7, x2: 4.7, y2: 4.7, T: 60 }
        );
        fill("Ar", 80, -4.4, 4.4, -4.6, 4.6, 300);
      },
    ],
    [
      "Salt dissolves in a water droplet (thermostat at 300 K)",
      () => {
        // liquid density, not a vapour: molecules on a 0.31 nm grid filling a 2 nm disc; the ions' hydration
        // energy (hundreds of kJ/mol) would boil a small droplet, so the thermostat carries the heat away
        MO.clear();
        MO.o.T = 300;
        MO.o.thermo = true;
        MO.settle = MO.t + 2; // strong friction for the first 2 ps carries off the packing and hydration heat
        for (let i = 0; i < 3; i++)
          for (let j = 0; j < 2; j++)
            MO.addMol(
              (i + j) % 2 ? "Na" : "Cl",
              -0.3 + i * 0.29,
              -0.15 + j * 0.29,
              0,
              0,
              0,
              1
            );
        for (let x = -2; x <= 2; x += 0.31)
          for (let y = -2; y <= 2; y += 0.31)
            if (
              Math.hypot(x, y) < 2 &&
              (Math.abs(x) > 0.55 || Math.abs(y) > 0.4)
            )
              MO.addMol("H2O", x, y, 0, 0, undefined, 300);
      },
    ],
    // resting on a 160 K wall (argon melts at 84 K): heat enters through its bottom row
    [
      "An argon crystal melts on a hot plate",
      () => {
        MO.clear();
        MO.walls.push({ x1: -4.8, y1: -4.6, x2: 4.8, y2: -4.6, T: 160 });
        MO.place("crystal", 0, -3.53e-9, 0, 0, false);
      },
    ],
    [
      "A piston squeezes a gas",
      () => {
        MO.clear();
        fill("N2", 45, -4.6, 4.6, -4.6, 4.6, 300);
        MO.place("piston", 0, 0, 0, 0, false);
        MO.walls.find((w) => w.piston).Pext = 3;
      },
    ],
    [
      "A chain on a sticky surface",
      () => {
        MO.clear();
        MO.walls.push({ x1: -4.9, y1: -3, x2: 4.9, y2: -3, sticky: true });
        MO.addMol("C10", -0.7, 0, 0, 0, 0.2, 300);
        fill("Ar", 20, -4.5, 4.5, 0, 4.6, 300);
      },
    ],
    [
      "Salt ions drift apart in a field (implicit water)",
      () => {
        MO.clear();
        MO.o.implicit = true;
        MO.o.Ex = 1;
        MO.o.warp = 4;
        fill("Na", 10, -2, 2, -4, 4, 300);
        fill("Cl", 10, -2, 2, -4, 4, 300);
      },
    ],
  ];
  SB.molecules = MO;
})();
