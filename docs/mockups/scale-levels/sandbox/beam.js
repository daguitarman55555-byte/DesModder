// Beam: charged particles in electric and magnetic fields, 0.4 m across. Each particle moves by the
// relativistic Boris push in the sum of every field you place (B along z, E in the plane), plus gravity
// and, if you turn it on, the Coulomb push of every other particle. Muons decay in flight on their own
// (dilated) clocks; a gold foil scatters by Rutherford's law, sampled one nucleus at a time.
(() => {
  const MU0 = 4e-7 * Math.PI * 1.00000000055,
    MMU = 1.883531627e-28, // muon mass, kg
    TAU_MU = 2.1969811e-6;
  const ion = (A_u, Z) => ({ m: A_u * U - ME, q: QE }); // singly charged ion from the atomic mass
  const SPEC = {
    e: { name: "electron", m: ME, q: -QE, col: "#2b6cb0" },
    pos: { name: "positron", m: ME, q: QE, col: "#c53030" },
    p: { name: "proton", m: 1.67262192369e-27, q: QE, col: "#c05621" },
    d: { name: "deuteron", m: 3.3435837724e-27, q: QE, col: "#975a16" },
    a: { name: "α (He²⁺)", m: 6.6446573357e-27, q: 2 * QE, col: "#6b46c1" },
    mu: { name: "muon μ⁻", m: MMU, q: -QE, col: "#2f855a", tau: TAU_MU },
    Ne20: { name: "²⁰Ne⁺", ...ion(19.9924401762), col: "#c53030" },
    Ne22: { name: "²²Ne⁺", ...ion(21.991385114), col: "#2b6cb0" },
    Cl35: { name: "³⁵Cl⁺", ...ion(34.968852682), col: "#2f855a" },
    Cl37: { name: "³⁷Cl⁺", ...ion(36.965902602), col: "#b7791f" },
    Ar40: { name: "⁴⁰Ar⁺", ...ion(39.9623831237), col: "#805ad5" },
    U235: { name: "²³⁵U⁺", ...ion(235.0439301), col: "#2f855a" },
    U238: { name: "²³⁸U⁺", ...ion(238.0507884), col: "#9b2c2c" },
  };
  Object.assign(SPEC, SB.more?.beam.species);
  const KIND = SB.more?.beam.fields ?? {}, // fields made in catalog.js: { field, make, knobs, paint }
    FOIL = SB.more?.beam.foils ?? {};
  const specSel = Object.entries(SPEC).map(([k, v]) => [k, v.name]);
  const KEsel = (k) =>
    ({
      e: 1e3,
      pos: 1e3,
      p: 1e6,
      d: 1e6,
      a: 5e6,
      mu: 1e8,
      mup: 1e8,
      t: 1e6,
      h3: 2e6,
      pbar: 1e6,
      C6: 1e8,
    })[k] ?? 5e3; // eV
  const BM = {
    name: "Beam",
    view: 0.4,
    ms: 14, // what a frame may cost
    o: { warp: 3e-8, space: false, grav: true },
    parts: [], // particles
    things: [], // sources, fields, screens
    t: 0,
    items: [
      {
        k: "gun-e",
        name: "Particle source",
        g: "Sources",
        help: "electrons at first: tap it to choose any other particle or ion, and its energy; drag to aim",
      },
      {
        k: "gun-pos",
        name: "Positron source",
        g: "Sources",
        help: "fires positrons",
      },
      { k: "gun-p", name: "Proton gun", g: "Sources", help: "1 MeV protons" },
      {
        k: "gun-a",
        name: "α source",
        g: "Sources",
        help: "5 MeV α particles, as from radium",
      },
      {
        k: "gun-mu",
        name: "Muon beam",
        g: "Sources",
        help: "100 MeV μ⁻; they decay in flight",
      },
      {
        k: "gun-ion",
        name: "Ion source",
        g: "Sources",
        help: "pick the ion: neon, chlorine, argon, uranium isotopes",
      },
      {
        k: "one",
        name: "Single charge",
        g: "Sources",
        help: "one particle; drag to throw it",
      },
      {
        k: "B",
        name: "Magnetic field region",
        g: "Fields",
        help: "uniform B into or out of the page",
      },
      {
        k: "E",
        name: "Electric field (plates)",
        g: "Fields",
        help: "uniform E between two plates",
      },
      {
        k: "wien",
        name: "Wien filter",
        g: "Fields",
        help: "crossed E and B: one speed goes straight",
      },
      {
        k: "quad",
        name: "Electrostatic quadrupole",
        g: "Fields",
        help: "focuses in one direction, defocuses in the other",
      },
      {
        k: "cyc",
        name: "Cyclotron",
        g: "Fields",
        help: "two D's in B, an RF gap tuned to the chosen ion",
      },
      {
        k: "penning",
        name: "Penning trap",
        g: "Fields",
        help: "B plus a quadrupole potential: magnetron and cyclotron motion",
      },
      {
        k: "charge",
        name: "Fixed charge",
        g: "Fields",
        help: "a charged sphere: Coulomb's law",
      },
      {
        k: "dipole",
        name: "Magnet seen end-on",
        g: "Fields",
        help: "a dipole field, B ∝ 1/r³: particles drift around it",
      },
      {
        k: "screen",
        name: "Detector screen",
        g: "Matter",
        help: "drag to draw; counts where particles land",
      },
      { k: "slit", name: "Slit", g: "Matter", help: "a wall with a gap" },
      {
        k: "wall",
        name: "Absorbing wall",
        g: "Matter",
        help: "stops whatever hits it",
      },
      {
        k: "foil",
        name: "Metal foil",
        g: "Matter",
        help: "Rutherford scattering off gold nuclei, 0.4 µm thick",
      },
      {
        k: "cloud",
        name: "Electron cloud",
        g: "Sources",
        help: "40 electrons at a temperature you set",
      },
    ],
    clock() {
      return `1 s on screen = ${SB.si(this.o.warp * (this.pace ?? 1), "s")}${SB.late(this)}`;
    },
    env() {
      return [
        {
          label: "time warp (seconds per screen second)",
          min: 1e-11,
          max: 1e-3,
          log: true,
          k: "warp",
          f: (v) => SB.si(v, "s"),
        },
        {
          label: "view width",
          min: 0.01,
          max: 4,
          log: true,
          get: () => this.view,
          set: (v) => (this.view = v),
          f: (v) => SB.si(v, "m"),
        },
        {
          label: "particles repel each other (space charge)",
          check: true,
          k: "space",
        },
        {
          label: `gravity (g = ${env.g.toFixed(2)} m/s²)`,
          check: true,
          k: "grav",
        },
      ];
    },
    clear() {
      this.parts = [];
      this.things = [];
      this.t = 0;
      this.o.space = false;
      this.decays = 0;
    },
    dragLabel(dx, dy) {
      return this.tool?.startsWith("gun") || this.tool === "one"
        ? `aim ${((Math.atan2(dy, dx) * 180) / Math.PI).toFixed(0)}°`
        : `${SB.si(Math.hypot(dx, dy), "m")}`;
    },
    place(k, x, y, dx, dy, dragged) {
      const ang = dragged ? Math.atan2(dy, dx) : 0,
        L = this.view;
      if (k.startsWith("gun")) {
        const sp = {
          [k]: k.slice(4),
          "gun-e": "e",
          "gun-pos": "pos",
          "gun-p": "p",
          "gun-a": "a",
          "gun-mu": "mu",
          "gun-ion": "Ne20",
        }[k];
        this.things.push({
          k: "gun",
          x,
          y,
          ang,
          sp,
          KE: KEsel(sp),
          rate: 6,
          spread: 0,
          I: 1e-6,
          acc: 0,
          wide: 0,
        });
      } else if (KIND[k])
        this.things.push({ k, x, y, ...KIND[k].make(L, this) });
      else if (k === "one") {
        const sp = "e",
          v = dragged ? Math.hypot(dx, dy) / (this.view / 2) : 0;
        this.spawn(sp, x, y, ang, v > 0 ? 10 ** (1 + 5 * v) : 0, 1);
      } else if (k === "B")
        this.things.push({ k, x, y, w: L * 0.35, h: L * 0.3, B: 0.05 });
      else if (k === "E")
        this.things.push({ k, x, y, w: L * 0.3, h: L * 0.12, Ey: 2e4 });
      else if (k === "wien")
        this.things.push({
          k,
          x,
          y,
          w: L * 0.35,
          h: L * 0.14,
          B: 0.02,
          Ey: 0,
          v: 1e6,
        });
      else if (k === "quad")
        this.things.push({ k, x, y, w: L * 0.15, h: L * 0.15, Gq: 2e6 });
      else if (k === "cyc")
        this.things.push({
          k,
          x,
          y,
          R: L * 0.3,
          gap: L * 0.02,
          B: 1,
          V: 5e4,
          sp: "p",
          ph: 0,
        });
      else if (k === "penning")
        this.things.push({ k, x, y, R: L * 0.12, B: 1, V0: -10, d: 0.01 });
      else if (k === "charge")
        this.things.push({ k, x, y, Q: 1e-9, r: L * 0.015 });
      else if (k === "dipole")
        this.things.push({ k, x, y, mz: 5, r: L * 0.02 });
      else if (["screen", "slit", "wall", "foil"].includes(k) || FOIL[k]) {
        const [x2, y2] =
          dragged && Math.hypot(dx, dy) > L * 0.02
            ? [x + dx, y + dy]
            : [x, y + L * 0.3];
        const s = {
          k,
          x1: x,
          y1: y,
          x2,
          y2,
          hits: [],
          gap: L * 0.02,
          t_um: 0.4,
          n: 0,
          big: 0,
        };
        if (!dragged) {
          s.y1 = y - L * 0.15;
          s.y2 = y + L * 0.15;
        }
        this.things.push(s);
      } else if (k === "cloud") {
        const Te = this.cloudT ?? 3000;
        for (let i = 0; i < 40; i++) {
          const v = Math.sqrt((KB * Te) / ME);
          const p = this.spawn(
            "e",
            x + (Math.random() - 0.5) * L * 0.05,
            y + (Math.random() - 0.5) * L * 0.05,
            0,
            0,
            1
          );
          p.px = ME * v * gauss();
          p.py = ME * v * gauss();
        }
      }
    },
    spawn(sp, x, y, ang, KE_eV, w, many = 1) {
      const S = SPEC[sp],
        mc2 = S.m * C * C,
        K = KE_eV * QE,
        pmag = Math.sqrt(K * K + 2 * K * mc2) / C;
      const p = {
        sp,
        m: S.m,
        q: S.q,
        x,
        y,
        px: pmag * Math.cos(ang),
        py: pmag * Math.sin(ang),
        w,
        many, // how many real ones it stands for, by the screen's clock
        trail: [[x, y]],
        col: S.col,
        tau: S.tau ? S.tau * SB.expo() : Infinity,
        age: 0,
        tt: this.t, // the time it has been followed to; later than the clock while it waits in its source
      };
      this.parts.push(p);
      return p;
    },
    chargeOf: (sp) => SPEC[sp]?.q ?? 0,
    field(x, y, t, list = this.things) {
      // B along z (T) and E in the plane (V/m) at a point, summed over every field you placed
      let B = 0,
        Ex = 0,
        Ey = 0;
      for (const f of list) {
        const dx = x - f.x,
          dy = y - f.y;
        if (f.k === "B" && Math.abs(dx) < f.w / 2 && Math.abs(dy) < f.h / 2)
          B += f.B;
        else if (
          f.k === "E" &&
          Math.abs(dx) < f.w / 2 &&
          Math.abs(dy) < f.h / 2
        )
          Ey += f.Ey;
        else if (
          f.k === "wien" &&
          Math.abs(dx) < f.w / 2 &&
          Math.abs(dy) < f.h / 2
        ) {
          B += f.B;
          Ey += f.v * f.B; // E = −v × B for a particle moving along +x: qE balances qvB
        } else if (
          f.k === "quad" &&
          Math.abs(dx) < f.w / 2 &&
          Math.abs(dy) < f.h / 2
        ) {
          Ex += f.Gq * dx;
          Ey -= f.Gq * dy;
        } else if (f.k === "cyc" && Math.hypot(dx, dy) < f.R) {
          B += f.B;
          if (Math.abs(dx) < f.gap / 2) {
            const S = SPEC[f.sp],
              w = (Math.abs(S.q) * f.B) / S.m; // the non-relativistic cyclotron frequency the RF is tuned to
            Ex += (f.V / f.gap) * Math.cos(w * t + f.ph) * Math.sign(S.q);
          }
        } else if (f.k === "penning" && Math.hypot(dx, dy) < f.R) {
          B += f.B;
          const k = f.V0 / (2 * f.d * f.d); // Φ = V0(z² − r²/2)/(2d²): the radial field pushes outward
          Ex += k * dx;
          Ey += k * dy;
        } else if (f.k === "charge") {
          const r2 = dx * dx + dy * dy,
            r = Math.sqrt(r2),
            e = (KC * f.Q) / (Math.max(r, f.r) ** 2 * r);
          Ex += e * dx;
          Ey += e * dy;
        } else if (KIND[f.k]) {
          if (!KIND[f.k].inside(f, dx, dy)) continue;
          const v = KIND[f.k].field(f, dx, dy, t);
          B += v[0];
          Ex += v[1];
          Ey += v[2];
        } else if (f.k === "dipole") {
          const r = Math.max(Math.hypot(dx, dy), f.r);
          B += (-MU0 * f.mz) / (4 * Math.PI * r ** 3); // in the plane through a dipole's middle, B = −μ0 m/(4π r³)
        }
      }
      if (this.outside) {
        // what stands around the chamber makes a field in it too
        const o = this.outside(x, y);
        B += o[0];
        Ex += o[1];
        Ey += o[2];
      }
      return [B, Ex, Ey];
    },
    /** the things a particle can meet before it has gone a way m: all others have no say */
    about(p, m) {
      const near = [];
      for (const f of this.things) {
        if (f.x1 !== undefined) {
          if (
            p.x < Math.min(f.x1, f.x2) - m ||
            p.x > Math.max(f.x1, f.x2) + m ||
            p.y < Math.min(f.y1, f.y2) - m ||
            p.y > Math.max(f.y1, f.y2) + m
          )
            continue;
        } else if (f.k === "gun") continue;
        else if (f.k !== "charge" && f.k !== "dipole") {
          const w = f.w !== undefined ? f.w / 2 : f.R,
            h = f.w !== undefined ? f.h / 2 : f.R;
          if (Math.abs(p.x - f.x) > w + m || Math.abs(p.y - f.y) > h + m)
            continue;
        }
        near.push(f);
      }
      return near;
    },
    /** the field where a particle is: kept, for one step ends where the next begins */
    fieldAt(p, x, y, t) {
      const k = p.f0;
      if (k && k.x === x && k.y === y && k.t === t && k.n === this.nstep)
        return k.v;
      const v = this.field(x, y, t, p.near);
      p.f0 = { x, y, t, v, n: this.nstep };
      return v;
    },
    step(dt) {
      this.nstep = (this.nstep ?? 0) + 1;
      const t0 = performance.now(),
        T = dt * this.o.warp,
        L = this.view;
      const t1 = this.t;
      this.frame = T;
      for (const p of this.parts)
        if (!(p.tt >= t1) || p.tt - t1 > this.o.warp) p.tt = t1;
      // sources: each particle leaves at its own moment, on the clock of the beam and not of the screen,
      // so a clock that runs slower neither crowds a beam nor adds to its current
      for (const g of this.things)
        if (g.k === "gun") {
          const from = g.acc;
          g.acc += (T / this.o.warp) * g.rate;
          for (let i = 1; g.acc >= 1; i++) {
            g.acc -= 1;
            const tEmit = this.o.warp / g.rate, // sim time between particles
              w = this.o.space
                ? Math.max(1, (g.I * tEmit) / Math.abs(SPEC[g.sp].q))
                : 1,
              a = g.ang + ((g.spread * Math.PI) / 180) * (Math.random() - 0.5);
            const off = (g.wide ?? 0) * (Math.random() - 0.5);
            this.spawn(
              g.sp,
              g.x - off * Math.sin(g.ang),
              g.y + off * Math.cos(g.ang),
              a,
              g.KE,
              w,
              // each dot stands for all that its source sends out between two dots
              g.I / g.rate / Math.abs(SPEC[g.sp].q)
            ).tt = t1 + Math.max(0, i - from) * tEmit;
          }
        }
      const n = this.parts.length;
      if (!n) {
        this.t += T;
        SB.kept(this, 1);
        return;
      }
      const g = this.o.grav ? env.g : 0,
        hMin = (p, t = this.t) => {
          const [B, Ex, Ey] = this.fieldAt(p, p.x, p.y, t),
            gam = Math.sqrt(
              1 + (p.px * p.px + p.py * p.py) / (p.m * p.m * C * C)
            ),
            // of tiny circles only the drift of their middle covers ground
            v = this.winds(p, B, Ex, Ey, g)
              ? Math.hypot(...this.driftOf(p, B, Ex, Ey, g))
              : Math.hypot(p.px, p.py) / (gam * p.m),
            wc = p.wind ? 1e-30 : Math.abs(p.q * B) / (gam * p.m) || 1e-30;
          // how far one step may go; one that starts from rest is judged by its push
          let far = L / 400;
          for (const f of p.near ?? this.things)
            if (f.k === "charge")
              far = Math.min(
                far,
                0.02 * Math.max(Math.hypot(p.x - f.x, p.y - f.y), f.r)
              );
            else if (KIND[f.k]?.core)
              far = Math.min(
                far,
                0.02 *
                  Math.max(Math.hypot(p.x - f.x, p.y - f.y), KIND[f.k].core(f))
              );
          let h = Math.min(
            0.05 / wc,
            far / (v + 1e-30),
            p.wind
              ? Infinity
              : Math.sqrt(
                  (2 * far * p.m) / (Math.abs(p.q) * Math.hypot(Ex, Ey) + 1e-60)
                )
          );
          if (this.gas) h = Math.min(h, SB.more.gas.step(p, this.gas));
          for (const f of p.near ?? this.things) {
            // field edges are sharp: steps halve toward an edge so the step that crosses it is only about L/50000 long;
            // a long step straddling an edge applies the field over the wrong length and bends the beam by mrad
            let d = Infinity;
            if (["B", "E", "wien", "quad"].includes(f.k))
              d = Math.min(
                Math.abs(Math.abs(p.x - f.x) - f.w / 2),
                Math.abs(Math.abs(p.y - f.y) - f.h / 2)
              );
            else if (KIND[f.k]) {
              const K = KIND[f.k];
              if (f.w !== undefined)
                d = Math.min(
                  Math.abs(Math.abs(p.x - f.x) - f.w / 2),
                  Math.abs(Math.abs(p.y - f.y) - f.h / 2)
                );
              else if (f.R)
                d = Math.abs(Math.hypot(p.x - f.x, p.y - f.y) - f.R);
              // a field that swings or ripples: fifty steps a cycle
              if (K.period) h = Math.min(h, K.period(f, v) / 50);
              if (K.limit && K.inside(f, p.x - f.x, p.y - f.y))
                h = Math.min(h, K.limit(f, p));
            } else if (f.k === "cyc" || f.k === "penning")
              d = Math.abs(Math.hypot(p.x - f.x, p.y - f.y) - f.R);
            if (d < L / 400)
              h = Math.min(h, Math.max(d / 2, L / 50000) / (v + 1e-30));
          }
          return h;
        };
      if (this.o.space) {
        // shared steps so every pair sees the same instant: half a kick, a drift, and the other half
        // with the push at the new places. A step is short beside the time a pair needs to change
        for (const p of this.parts) p.near = undefined;
        const end = t1 + T;
        let on = [],
          F = this.pushes(on);
        while (this.t < end && performance.now() - t0 < this.ms) {
          let h = end - this.t;
          const now = this.t + 1e-12 * T,
            here = this.parts.filter((p) => !p.dead && p.tt <= now);
          for (const p of this.parts)
            if (!p.dead && p.tt > now) h = Math.min(h, p.tt - this.t);
          if (here.length !== on.length || here.some((p, i) => p !== on[i])) {
            on = here;
            F = this.pushes(on);
          }
          for (const p of on) {
            h = Math.min(h, hMin(p));
            p.wind = false; // here all take the same short steps
          }
          h = Math.min(h, F.h);
          on.forEach((p, i) => {
            this.kick(p, h / 2, g, F[i], this.t);
            this.drift(p, h);
          });
          F = this.pushes(on);
          this.t += h;
          on.forEach((p, i) => {
            this.kick(p, h / 2, g, F[i], this.t);
            this.after(p, h);
            p.tt = this.t;
            this.hitThings(p);
            this.mark(p);
          });
        }
      } else {
        // the frame is cut into slices, and every particle is taken to the end of one before the next
        // begins: a whole frame at once if that is easy, less when a slice proves too long. When the time
        // for a frame is up the rest is left. The clock shows what the slowest of them has reached
        while (this.t < t1 + T * (1 - 1e-9)) {
          const cut = Math.min(this.slice || T, T),
            end = Math.min(t1 + T, this.t + cut);
          let slowest = end;
          for (const p of this.parts) {
            if (p.dead) continue;
            // light's way in a slice, and the strip in which steps shrink toward an edge
            p.near = this.about(p, C * cut + L / 300);
            let it = 0;
            while (p.tt < end && it++ < 100 && !p.dead) {
              const h = Math.min(end - p.tt, hMin(p, p.tt));
              this.push(p, h, g, null, p.tt);
              p.tt = end - p.tt - h < 1e-10 * T ? end : p.tt + h;
              this.hitThings(p);
              this.mark(p);
            }
            if (!p.dead) slowest = Math.min(slowest, p.tt);
          }
          this.t = Math.max(this.t, slowest);
          this.slice = slowest < end ? cut / 2 : 1.5 * cut;
          if (performance.now() - t0 > 0.85 * this.ms) break;
        }
      }
      // what the frame could not do is not asked of the sources either
      const did = this.t - t1;
      for (const g of this.things)
        if (g.k === "gun") g.acc -= ((T - did) / this.o.warp) * g.rate;
      if (dt > 0) SB.kept(this, did / (dt * this.o.warp));
      this.parts = this.parts.filter((p) => {
        if (
          !p.dead &&
          Math.abs(p.x) < (this.walls?.[0] ?? 1.5) * L &&
          Math.abs(p.y) < (this.walls?.[1] ?? 1.5) * L
        )
          return true;
        // what stops a particle gets its energy as heat
        if (!p.gone) this.warmth += p.many * this.energyOf(p);
        return false;
      });
      for (const p of this.parts) this.mark(p, L / 400);
      this.cost = performance.now() - t0;
    },
    /**
     * Adds a point to the path that is drawn. A frame can hold whole turns, so a point is due as soon as the
     * particle has left the line it was last seen on by 1/500 of the view: the straight piece that is drawn then
     * misses the curve by a quarter of that, less than a pixel. `far`: also when it has come this far.
     */
    mark(p, far = Infinity) {
      const l = p.trail[p.trail.length - 1],
        dx = p.x - l[0],
        dy = p.y - l[1],
        way = (p.way ??= [p.px, p.py]),
        n = Math.hypot(way[0], way[1]);
      if (
        Math.hypot(dx, dy) > far ||
        // the way of tiny circles is that of their middle
        (p.wind
          ? Math.hypot(dx, dy) > this.view / 1000
          : Math.abs(dx * way[1] - dy * way[0]) > (n * this.view) / 500 ||
            way[0] * p.px + way[1] * p.py < 0)
      ) {
        p.trail.push([p.x, p.y]);
        p.way = [p.px, p.py];
        if (p.trail.length > 700) p.trail.shift();
      }
    },
    /**
     * What a charge q makes at a place dx, dy from it: [Ex, Ey, Bz]. It is the field of a charge in steady
     * motion, so for two that fly side by side the magnetic pull takes back all but 1/γ² of the electric push. Within a
     * ten-thousandth of the view its dot is taken as a small cloud.
     */
    ofCharge(q, dx, dy) {
      const mc = q.m * C,
        g2 = 1 + (q.px * q.px + q.py * q.py) / (mc * mc),
        // (γ β·r)² + r² is the distance squared seen by the charge itself
        along = (q.px * dx + q.py * dy) / mc,
        r2 = dx * dx + dy * dy + along * along + (this.view * 1e-4) ** 2,
        e = (KC * q.q * q.w * Math.sqrt(g2)) / (r2 * Math.sqrt(r2)),
        k = e / (mc * Math.sqrt(g2) * C);
      return [e * dx, e * dy, k * (q.px * dy - q.py * dx)];
    },
    /** the fields of all the others where each particle is, and the step (h) that follows them */
    pushes(on) {
      const n = on.length,
        F = on.map(() => [0, 0, 0]),
        soft = (this.view * 1e-4) ** 2,
        // ofCharge, with what depends on one particle alone worked out once
        G = on.map((q) => this.gamma(q)),
        U = on.map((q) => q.px / q.m),
        V = on.map((q) => q.py / q.m),
        A = on.map((q, i) => KC * q.q * q.w * G[i]);
      let h2 = Infinity;
      for (let i = 0; i < n; i++) {
        const p = on[i],
          f = F[i],
          qm = Math.abs(p.q) / p.m;
        for (let j = 0; j < i; j++) {
          const q = on[j],
            dx = p.x - q.x,
            dy = p.y - q.y,
            d2 = dx * dx + dy * dy + soft,
            aj = (U[j] * dx + V[j] * dy) / C,
            ai = (U[i] * dx + V[i] * dy) / C,
            rj = d2 + aj * aj,
            ri = d2 + ai * ai,
            ej = A[j] / (rj * Math.sqrt(rj)),
            ei = -A[i] / (ri * Math.sqrt(ri)),
            g = F[j];
          f[0] += ej * dx;
          f[1] += ej * dy;
          f[2] += (ej / (G[j] * C * C)) * (U[j] * dy - V[j] * dx);
          g[0] += ei * dx;
          g[1] += ei * dy;
          g[2] += (ei / (G[i] * C * C)) * (U[i] * dy - V[i] * dx);
          // the two change places in about √(r/a), or r/v when one flies past the other
          const du = U[i] - U[j],
            dv = V[i] - V[j];
          h2 = Math.min(
            h2,
            1 / (Math.abs(ej) * qm + Math.abs(ei * q.q) / q.m),
            d2 / (du * du + dv * dv)
          );
        }
      }
      F.h = 0.05 * Math.sqrt(h2);
      return F;
    },
    push(p, h, g, Fsc, t = this.t) {
      if (p.wind) return this.whirl(p, h, g, t);
      // kick–drift–kick: a relativistic Boris velocity update over h/2 with the field where the particle starts,
      // a straight drift, then another over h/2 with the field where it lands. Keeping velocity and position at the
      // same instant (rather than leapfrogged half a step apart) stays second order when the step size changes,
      // which it does near every sharp field edge; the leapfrog form turned ions 20 mrad off course there.
      this.kick(p, h / 2, g, Fsc, t);
      this.drift(p, h);
      this.kick(p, h / 2, g, Fsc, t + h);
      this.after(p, h);
    },
    /**
     * Is its circle so small (1/4000 of the view) that the field is the same all round it? Then whole
     * turns are taken at once: in a strong magnet a frame may hold a million of them.
     */
    winds(p, B, Ex, Ey, g) {
      const pm = Math.hypot(p.px, p.py),
        qB = Math.abs(p.q * B);
      p.wind =
        // more than a thousand turns in this picture: fewer are followed one by one
        qB * this.frame > 6000 * p.m &&
        qB * this.view > 4000 * pm &&
        // the drift is worked out for speeds well under light's, and must be the smaller part of the circle's field
        Math.hypot(Ex, Ey) + Math.abs((g * p.m) / p.q) <
          0.1 * C * Math.abs(B) &&
        qB * this.view * Math.abs(B * p.q) >
          4000 * p.m * (Math.abs(p.q) * Math.hypot(Ex, Ey) + p.m * g);
      return p.wind;
    },
    /** the middle of the circle goes along at E × B/B², gravity pulling like a field of −mg/q */
    driftOf: (p, B, Ex, Ey, g) => [(Ey - (g * p.m) / p.q) / B, -Ex / B],
    /** exact for a field that is even over the circle */
    whirl(p, h, g, t) {
      const [B, Ex, Ey] = this.fieldAt(p, p.x, p.y, t),
        g2 = this.gamma(p),
        k = (p.q * B) / p.m,
        [dx, dy] = this.driftOf(p, B, Ex, Ey, g),
        ux = p.px / p.m - dx,
        uy = p.py / p.m - dy,
        a = ((k * h) / g2) % (2 * Math.PI),
        c = Math.cos(a),
        s = Math.sin(a),
        vx = c * ux + s * uy,
        vy = c * uy - s * ux;
      p.ox = p.x;
      p.oy = p.y;
      p.x += dx * h - (vy - uy) / k;
      p.y += dy * h + (vx - ux) / k;
      p.px = (vx + dx) * p.m;
      p.py = (vy + dy) * p.m;
      p.age += h / g2;
      this.after(p, h);
    },
    kick(p, tau, g, Fsc, t) {
      const qm = p.q / p.m,
        [B0, Ex0, Ey0] = this.fieldAt(p, p.x, p.y, t),
        Ex = Ex0 + (Fsc ? Fsc[0] : 0),
        Ey = Ey0 + (Fsc ? Fsc[1] : 0),
        B = B0 + (Fsc ? Fsc[2] : 0);
      let ux = p.px / p.m + (qm * Ex * tau) / 2,
        uy = p.py / p.m + (qm * Ey * tau) / 2 - (g * tau) / 2;
      const gam = Math.sqrt(1 + (ux * ux + uy * uy) / (C * C)),
        tz = (qm * B * tau) / (2 * gam),
        s = (2 * tz) / (1 + tz * tz),
        upx = ux + uy * tz,
        upy = uy - ux * tz;
      ux += upy * s;
      uy -= upx * s;
      ux += (qm * Ex * tau) / 2;
      uy += (qm * Ey * tau) / 2 - (g * tau) / 2;
      p.px = ux * p.m;
      p.py = uy * p.m;
    },
    warmth: 0, // joules left in walls, screens and gas, by the screen's clock
    energyOf(p) {
      const p2 = p.px * p.px + p.py * p.py;
      return p2 / (p.m * (this.gamma(p) + 1));
    },
    gamma: (p) =>
      Math.sqrt(1 + (p.px * p.px + p.py * p.py) / (p.m * p.m * C * C)),
    drift(p, h) {
      const g2 = this.gamma(p);
      p.ox = p.x;
      p.oy = p.y;
      p.x += (p.px / (p.m * g2)) * h;
      p.y += (p.py / (p.m * g2)) * h;
      p.age += h / g2; // proper time runs slow by γ
    },
    /** what matter and its own age do to it in a step */
    after(p, h) {
      if (this.gas) this.warmth += p.many * SB.more.gas.meet(p, h, this.gas);
      for (const f of p.near ?? this.things)
        if (
          !p.dead &&
          KIND[f.k]?.slow &&
          KIND[f.k].inside(f, p.x - f.x, p.y - f.y)
        )
          KIND[f.k].slow(f, p, h);
      if (p.age >= p.tau && !p.dead) this.muDecay(p, this.gamma(p));
    },
    muDecay(p, gam) {
      // μ⁻ → e⁻ ν̄e νμ: electron energy from the Michel spectrum x²(3 − 2x), direction even in the muon's frame, then boosted
      p.dead = true;
      let x;
      do x = Math.random();
      while (Math.random() * 1 > x * x * (3 - 2 * x));
      const mmu = MMU * C * C,
        me = ME * C * C,
        E = Math.max(me * 1.0001, (x * mmu) / 2),
        pp = Math.sqrt(E * E - me * me) / C,
        a = Math.random() * 2 * Math.PI;
      // boost along the muon's velocity
      const vx = p.px / (gam * p.m),
        vy = p.py / (gam * p.m),
        v = Math.hypot(vx, vy) || 1e-30,
        nx = vx / v,
        ny = vy / v,
        pl = pp * (Math.cos(a) * nx + Math.sin(a) * ny),
        ptx = pp * Math.cos(a) - pl * nx,
        pty = pp * Math.sin(a) - pl * ny,
        pl2 = gam * (pl + (v * E) / (C * C));
      const e = this.spawn(p.q > 0 ? "pos" : "e", p.x, p.y, 0, 0, 1, p.many);
      p.gone = true; // what it had left goes with the electron and two neutrinos
      e.tt = p.tt;
      e.px = ptx + pl2 * nx;
      e.py = pty + pl2 * ny;
      e.col = "#38a169";
      this.decays = (this.decays ?? 0) + 1;
      this.flash = { x: p.x, y: p.y, t: 0.6 };
    },
    hitThings(p) {
      for (const f of p.near ?? this.things) {
        if (f.k === "charge" && Math.hypot(p.x - f.x, p.y - f.y) < f.r)
          p.dead = true;
        if (f.k === "dipole" && Math.hypot(p.x - f.x, p.y - f.y) < f.r)
          p.dead = true;
        if (!f.x1 && f.x1 !== 0) continue;
        const c = SB.crossT(p.ox, p.oy, p.x, p.y, f.x1, f.y1, f.x2, f.y2);
        if (!c) continue;
        const len = Math.hypot(f.x2 - f.x1, f.y2 - f.y1),
          along = c[1] * len;
        if (f.k === "slit" && Math.abs(along - len / 2) < f.gap / 2) continue;
        if (f.k === "foil" || FOIL[f.k]) {
          if (p.foil === f) continue;
          p.foil = f;
          this.rutherford(p, f);
          continue;
        }
        p.x = p.ox + (p.x - p.ox) * c[0];
        p.y = p.oy + (p.y - p.oy) * c[0];
        p.dead = true;
        if (f.k === "screen") f.hits.push([along, p.sp]);
      }
    },
    rutherford(p, f) {
      // single scattering off the nearest gold nucleus: b from the areal density, θ = 2 atan(d/2b)
      const M = FOIL[f.k] ?? { rho: 19.32e3, A: 196.96656879, Z: 79 },
        pm = Math.hypot(p.px, p.py),
        len = Math.hypot(f.x2 - f.x1, f.y2 - f.y1),
        // a slanted foil is thicker for the particle, up to its whole length
        slant = Math.max(
          Math.abs(p.px * (f.y2 - f.y1) - p.py * (f.x2 - f.x1)) / (pm * len),
          (f.t_um * 1e-6) / len
        ),
        nAu = ((M.rho / (M.A * U)) * f.t_um * 1e-6) / slant, // nuclei it passes, per m²
        b = Math.sqrt(SB.expo() / (nAu * Math.PI)),
        gam = Math.sqrt(1 + (pm * pm) / (p.m * p.m * C * C)),
        // head on it would stop at d when slow: 2k/pv holds at any speed
        d = (2 * KC * Math.abs(p.q) * M.Z * QE * gam * p.m) / (pm * pm),
        th = 2 * Math.atan(d / (2 * b)) * (Math.random() < 0.5 ? 1 : -1),
        c = Math.cos(th),
        s = Math.sin(th);
      [p.px, p.py] = [c * p.px - s * p.py, s * p.px + c * p.py];
      f.n++;
      if (Math.abs(th) > Math.PI / 18) f.big++;
      f.d = d;
      f.nAu = nAu;
    },
    nameOf: (f) =>
      f.k === "gun"
        ? `Particle source: ${SPEC[f.sp].name}`
        : f.k === "foil"
          ? "Gold foil"
          : FOIL[f.k]?.name,
    pick(x, y, s) {
      let best = null,
        bd = 16 / s;
      for (const f of this.things) {
        const d =
          f.x1 !== undefined
            ? SB.segDist(x, y, f.x1, f.y1, f.x2, f.y2)[0]
            : Math.hypot(x - f.x, y - f.y);
        if (d < bd) [bd, best] = [d, f];
      }
      return best;
    },
    move(f, x, y) {
      if (f.x1 !== undefined) {
        const cx = (f.x1 + f.x2) / 2,
          cy = (f.y1 + f.y2) / 2;
        f.x1 += x - cx;
        f.x2 += x - cx;
        f.y1 += y - cy;
        f.y2 += y - cy;
      } else {
        f.x = x;
        f.y = y;
      }
    },
    remove(f) {
      this.things = this.things.filter((q) => q !== f);
    },
    props(f) {
      const L = this.view,
        sz = [
          {
            label: "width",
            min: L * 0.02,
            max: L * 2,
            log: true,
            get: () => f.w,
            set: (v) => (f.w = v),
            f: (v) => SB.si(v, "m"),
          },
          {
            label: "height",
            min: L * 0.02,
            max: L * 2,
            log: true,
            get: () => f.h,
            set: (v) => (f.h = v),
            f: (v) => SB.si(v, "m"),
          },
        ];
      const Bs = {
        label: "B (out of the page +)",
        min: -2,
        max: 2,
        step: 0.0005,
        get: () => f.B,
        set: (v) => (f.B = v),
        f: (v) => SB.si(v, "T"),
      };
      if (f.k === "gun")
        return [
          {
            label: "particle",
            select: specSel,
            get: () => f.sp,
            set: (v) => {
              f.sp = v;
              f.KE = KEsel(v);
            },
          },
          {
            label: "kinetic energy",
            min: 1,
            max: 1e10,
            log: true,
            get: () => f.KE,
            set: (v) => (f.KE = v),
            f: (v) => SB.si(v, "eV"),
          },
          {
            label: "aim (degrees)",
            min: -180,
            max: 180,
            step: 1,
            get: () => (f.ang * 180) / Math.PI,
            set: (v) => (f.ang = (v * Math.PI) / 180),
            f: (v) => v.toFixed(0) + "°",
          },
          {
            label: "angular spread (degrees)",
            min: 0,
            max: 30,
            get: () => f.spread,
            set: (v) => (f.spread = v),
            f: (v) => v.toFixed(1) + "°",
          },
          {
            label: "width of the beam",
            min: 0,
            max: L / 4,
            get: () => f.wide ?? 0,
            set: (v) => (f.wide = v),
            f: (v) => SB.si(v, "m"),
          },
          {
            label: "particles drawn per screen second",
            min: 0,
            max: 40,
            step: 1,
            get: () => f.rate,
            set: (v) => (f.rate = v),
            f: (v) => v.toFixed(0),
          },
          {
            label: "beam current (for space charge)",
            min: 1e-9,
            max: 10,
            log: true,
            get: () => f.I,
            set: (v) => (f.I = v),
            f: (v) => SB.si(v, "A"),
          },
        ];
      if (f.k === "B") return [Bs, ...sz];
      if (f.k === "E")
        return [
          {
            label: "E (up +)",
            min: -1e6,
            max: 1e6,
            step: 100,
            get: () => f.Ey,
            set: (v) => (f.Ey = v),
            f: (v) => SB.si(v, "V/m"),
          },
          ...sz,
        ];
      if (f.k === "wien")
        return [
          Bs,
          {
            label: "speed it passes, $E=vB$",
            min: 1e3,
            max: 2.9e8,
            log: true,
            get: () => f.v,
            set: (v) => (f.v = v),
            f: (v) => SB.si(v, "m/s"),
          },
          ...sz,
        ];
      if (f.k === "quad")
        return [
          {
            label: "gradient $G$",
            min: -1e8,
            max: 1e8,
            step: 1e4,
            get: () => f.Gq,
            set: (v) => (f.Gq = v),
            f: (v) => SB.si(v, "V/m²"),
          },
          ...sz,
        ];
      if (f.k === "cyc")
        return [
          Bs,
          {
            label: "gap voltage",
            min: 100,
            max: 1e6,
            log: true,
            get: () => f.V,
            set: (v) => (f.V = v),
            f: (v) => SB.si(v, "V"),
          },
          {
            label: "RF tuned to",
            select: specSel,
            get: () => f.sp,
            set: (v) => (f.sp = v),
          },
          {
            label: "radius",
            min: L * 0.05,
            max: L,
            log: true,
            get: () => f.R,
            set: (v) => (f.R = v),
            f: (v) => SB.si(v, "m"),
          },
        ];
      if (f.k === "penning")
        return [
          Bs,
          {
            label:
              "trap voltage $V_{0}$ (− holds electrons, + holds positive ions)",
            min: -1000,
            max: 1000,
            get: () => f.V0,
            set: (v) => (f.V0 = v),
            f: (v) => SB.si(v, "V"),
          },
          {
            label: "trap size d",
            min: 1e-3,
            max: 0.1,
            log: true,
            get: () => f.d,
            set: (v) => (f.d = v),
            f: (v) => SB.si(v, "m"),
          },
        ];
      if (f.k === "charge")
        return [
          {
            label: "charge",
            min: -1e-7,
            max: 1e-7,
            step: 1e-11,
            get: () => f.Q,
            set: (v) => (f.Q = v),
            f: (v) => SB.si(v, "C"),
          },
        ];
      if (f.k === "dipole")
        return [
          {
            label: "magnetic moment (A m², + = north up)",
            min: -200,
            max: 200,
            step: 0.1,
            get: () => f.mz,
            set: (v) => (f.mz = v),
            f: (v) => v.toFixed(1),
          },
        ];
      if (f.k === "slit")
        return [
          {
            label: "gap",
            min: L * 0.002,
            max: L * 0.3,
            log: true,
            get: () => f.gap,
            set: (v) => (f.gap = v),
            f: (v) => SB.si(v, "m"),
          },
        ];
      if (KIND[f.k])
        return [...KIND[f.k].knobs(f, L), ...(f.w === undefined ? [] : sz)];
      if (f.k === "foil" || FOIL[f.k])
        return [
          {
            label: "made of",
            select: [
              ["foil", "gold"],
              ...Object.entries(FOIL).map(([k, v]) => [
                k,
                v.name.replace(" foil", "").toLowerCase(),
              ]),
            ],
            get: () => f.k,
            set: (v) => Object.assign(f, { k: v, n: 0, big: 0 }),
          },
          {
            label: "thickness",
            min: 0.01,
            max: 10,
            log: true,
            get: () => f.t_um,
            set: (v) => (f.t_um = v),
            f: (v) => v.toFixed(2) + " µm",
          },
        ];
      if (f.k === "screen")
        return [{ label: "Clear the counts", button: () => (f.hits = []) }];
      return [];
    },
    fieldsOf() {
      // the plates and B regions carry their own arrows and dots; these are the rest
      const has = (...k) => this.things.some((f) => k.includes(f.k)),
        own = (x, y, ks) =>
          this.things.some(
            (f) =>
              ks.includes(f.k) &&
              Math.abs(x - f.x) < f.w / 2 &&
              Math.abs(y - f.y) < f.h / 2
          ),
        L = [];
      // with space charge on, the beam's own field pushes it too
      const Q = this.o.space ? this.parts : [],
        fast = Q.some((q) => this.gamma(q) > 1.05);
      if (
        Q.length ||
        this.outside?.E ||
        has(
          "quad",
          "cyc",
          "penning",
          "charge",
          ...Object.keys(KIND).filter((k) => KIND[k].E)
        )
      )
        L.push({
          name: `electric field E${Q.length ? ", the beam's own included" : ""}`,
          col: FIELD_E,
          f: (x, y) => {
            let Ex = 0,
              Ey = 0;
            if (!own(x, y, ["E", "wien"]))
              [, Ex, Ey] = this.field(x, y, this.t);
            for (const q of Q) {
              const e = this.ofCharge(q, x - q.x, y - q.y);
              Ex += e[0];
              Ey += e[1];
            }
            return [Ex, Ey];
          },
        });
      if (
        fast ||
        this.outside?.B ||
        has(
          "cyc",
          "penning",
          "dipole",
          ...Object.keys(KIND).filter((k) => KIND[k].B)
        )
      )
        L.push({
          name: "magnetic field B (⊙ out, ⊗ in)",
          col: FIELD_B,
          z: (x, y) => {
            let B = own(x, y, ["B", "wien"]) ? 0 : this.field(x, y, this.t)[0];
            if (fast)
              for (const q of Q) B += this.ofCharge(q, x - q.x, y - q.y)[2];
            return B;
          },
        });
      return L;
    },
    draw(c, W, H, s) {
      const P = SB.P(W, H, s);
      for (const f of this.things) {
        const [x, y] = f.x !== undefined ? P(f.x, f.y) : [0, 0],
          sel = f === this.sel;
        c.lineWidth = sel ? 2.5 : 1.2;
        if (["B", "E", "wien", "quad"].includes(f.k)) {
          const w = f.w * s,
            h = f.h * s;
          c.fillStyle =
            f.k === "B"
              ? f.B >= 0
                ? "rgba(49,130,206,.07)"
                : "rgba(197,48,48,.07)"
              : f.k === "E"
                ? "rgba(214,158,46,.08)"
                : "rgba(128,90,213,.08)";
          c.fillRect(x - w / 2, y - h / 2, w, h);
          c.strokeStyle = sel ? "#3182ce" : "#a0aec0";
          c.strokeRect(x - w / 2, y - h / 2, w, h);
          if (f.k === "B" || f.k === "wien") {
            const st = Math.max(16, w / 9);
            c.strokeStyle = c.fillStyle = f.B >= 0 ? "#3182ce" : "#c53030";
            for (let i = x - w / 2 + st / 2; i < x + w / 2; i += st)
              for (let j = y - h / 2 + st / 2; j < y + h / 2; j += st) {
                c.beginPath();
                c.arc(i, j, 3, 0, 7);
                c.stroke();
                if (f.B >= 0) c.fillRect(i - 0.8, j - 0.8, 1.6, 1.6);
                else {
                  c.beginPath();
                  c.moveTo(i - 2, j - 2);
                  c.lineTo(i + 2, j + 2);
                  c.moveTo(i + 2, j - 2);
                  c.lineTo(i - 2, j + 2);
                  c.stroke();
                }
              }
          }
          if (f.k === "E" || f.k === "wien") {
            c.fillStyle = "#4a5568";
            c.fillRect(x - w / 2, y - h / 2 - 3, w, 3);
            c.fillRect(x - w / 2, y + h / 2, w, 3);
            const Ey = f.k === "E" ? f.Ey : f.v * f.B;
            for (let i = 1; i < 6; i++) {
              const xx = x - w / 2 + (i * w) / 6;
              SB.arrow(
                c,
                xx,
                y + (Math.sign(Ey) * h) / 3,
                xx,
                y - (Math.sign(Ey) * h) / 3,
                "#d69e2e",
                1
              );
            }
          }
          if (f.k === "quad")
            for (const [a, b] of [
              [1, 1],
              [-1, 1],
              [1, -1],
              [-1, -1],
            ]) {
              c.strokeStyle = a * b > 0 ? "#c53030" : "#2b6cb0";
              c.beginPath();
              for (let t = 0.15; t < 1; t += 0.05)
                c.lineTo(x + (a * w * t) / 2, y + (b * h * 0.08) / t / 2);
              c.stroke();
            }
          SB.text(
            c,
            { B: "B", E: "E", wien: "Wien filter", quad: "quadrupole" }[f.k],
            x - w / 2 + 4,
            y - h / 2 + 14,
            "#4a5568",
            11
          );
        } else if (f.k === "cyc" || f.k === "penning") {
          const R = f.R * s;
          c.fillStyle = "rgba(49,130,206,.06)";
          c.strokeStyle = sel ? "#3182ce" : "#718096";
          c.beginPath();
          c.arc(x, y, R, 0, 7);
          c.fill();
          c.stroke();
          if (f.k === "cyc") {
            const g = (f.gap * s) / 2;
            c.strokeStyle = "#2d3748";
            c.lineWidth = 2;
            c.beginPath();
            c.arc(x - g, y, R * 0.97, Math.PI / 2, (3 * Math.PI) / 2);
            c.closePath();
            c.stroke();
            c.beginPath();
            c.arc(x + g, y, R * 0.97, -Math.PI / 2, Math.PI / 2);
            c.closePath();
            c.stroke();
            if (SB.show.fields) {
              // the gap's alternating field, too narrow for the grid of arrows
              const S = SPEC[f.sp],
                w = (Math.abs(S.q) * f.B) / S.m,
                now = Math.cos(w * this.t + f.ph) * Math.sign(S.q * f.V),
                l = (g + 10) * now;
              if (Math.abs(now) > 0.05)
                for (let q = -0.85; q < 0.9; q += 0.17)
                  SB.arrow(
                    c,
                    x - l,
                    y + q * R,
                    x + l,
                    y + q * R,
                    `rgb(${FIELD_E})`,
                    1.6
                  );
            }
            SB.text(
              c,
              `cyclotron, RF tuned to ${SPEC[f.sp].name}`,
              x - R,
              y - R - 6,
              "#4a5568",
              11
            );
          } else SB.text(c, "Penning trap", x - R, y - R - 6, "#4a5568", 11);
        } else if (f.k === "charge") {
          SB.disc(
            c,
            x,
            y,
            Math.max(5, f.r * s),
            f.Q >= 0 ? ["#fed7d7", "#c53030"] : ["#bee3f8", "#2b6cb0"],
            sel ? "#3182ce" : null
          );
          SB.text(c, f.Q >= 0 ? "+" : "−", x - 3, y + 4, "#fff", 12);
        } else if (f.k === "dipole") {
          SB.disc(
            c,
            x,
            y,
            Math.max(6, f.r * s),
            ["#e2e8f0", "#4a5568"],
            sel ? "#3182ce" : null
          );
          SB.text(c, f.mz >= 0 ? "N" : "S", x - 4, y + 4, "#fff", 11);
        } else if (f.k === "gun") {
          c.save();
          c.translate(x, y);
          c.rotate(-f.ang);
          c.fillStyle = sel ? "#3182ce" : "#2d3748";
          c.fillRect(-16, -6, 18, 12);
          c.restore();
          SB.text(
            c,
            `${SPEC[f.sp].name} ${SB.si(f.KE, "eV")}`,
            x - 16,
            y - 10,
            "#4a5568",
            11
          );
        } else if (KIND[f.k]) {
          c.strokeStyle = sel ? "#3182ce" : "#a0aec0";
          c.fillStyle = KIND[f.k].tint ?? "rgba(128,90,213,.07)";
          c.beginPath();
          if (f.w !== undefined)
            c.rect(x - (f.w * s) / 2, y - (f.h * s) / 2, f.w * s, f.h * s);
          else c.arc(x, y, f.R * s, 0, 7);
          c.fill();
          c.stroke();
          KIND[f.k].paint?.(c, f, x, y, s, this.t);
          SB.text(
            c,
            KIND[f.k].name.toLowerCase(),
            x - ((f.w ?? 2 * f.R) * s) / 2 + 4,
            y - ((f.h ?? 2 * f.R) * s) / 2 - 5,
            "#4a5568",
            11
          );
        } else if (f.x1 !== undefined) {
          const [a, b] = P(f.x1, f.y1),
            [d, e] = P(f.x2, f.y2);
          c.strokeStyle =
            f.k === "foil" || FOIL[f.k]
              ? (FOIL[f.k]?.col ?? "#d69e2e")
              : f.k === "screen"
                ? "#2f855a"
                : "#2d3748";
          c.lineWidth = sel ? 5 : 3.5;
          if (f.k === "slit") {
            const L = Math.hypot(d - a, e - b),
              ux = (d - a) / L,
              uy = (e - b) / L,
              g = (f.gap * s) / 2;
            c.beginPath();
            c.moveTo(a, b);
            c.lineTo(a + ux * (L / 2 - g), b + uy * (L / 2 - g));
            c.moveTo(a + ux * (L / 2 + g), b + uy * (L / 2 + g));
            c.lineTo(d, e);
            c.stroke();
          } else {
            c.beginPath();
            c.moveTo(a, b);
            c.lineTo(d, e);
            c.stroke();
          }
          if (f.k === "screen" && f.hits.length) {
            // a histogram of where things landed, along the screen
            const L = Math.hypot(f.x2 - f.x1, f.y2 - f.y1),
              nb = 60,
              bins = new Array(nb).fill(0);
            for (const [u] of f.hits)
              bins[Math.min(nb - 1, Math.floor((u / L) * nb))]++;
            const m = Math.max(...bins),
              nx = -(f.y2 - f.y1) / L,
              ny = (f.x2 - f.x1) / L;
            c.fillStyle = "rgba(47,133,90,.6)";
            bins.forEach((b, i) => {
              if (!b) return;
              const u = ((i + 0.5) / nb) * L,
                [px, py] = P(
                  f.x1 + ((f.x2 - f.x1) * u) / L,
                  f.y1 + ((f.y2 - f.y1) * u) / L
                ),
                len = (40 * b) / m;
              c.fillRect(
                px - nx * len - 1.5,
                py + ny * len - 1.5,
                3 + Math.abs(nx) * 0,
                3
              );
              c.strokeStyle = "rgba(47,133,90,.6)";
              c.lineWidth = 3;
              c.beginPath();
              c.moveTo(px, py);
              c.lineTo(px - nx * len, py + ny * len);
              c.stroke();
            });
          }
          SB.text(
            c,
            {
              screen: `screen: ${f.hits?.length ?? 0} hits`,
              slit: "slit",
              wall: "wall",
              foil: `gold foil ${f.t_um} µm`,
            }[f.k] ?? `${FOIL[f.k].name.toLowerCase()} ${f.t_um} µm`,
            d + 4,
            e - 4,
            "#4a5568",
            11
          );
        }
      }
      for (const p of this.parts) {
        c.strokeStyle = p.col;
        c.globalAlpha *= 0.55;
        c.lineWidth = 1;
        c.beginPath();
        p.trail.forEach(([x, y], i) =>
          i ? c.lineTo(...P(x, y)) : c.moveTo(...P(x, y))
        );
        c.lineTo(...P(p.x, p.y));
        c.stroke();
        c.globalAlpha /= 0.55;
        const [x, y] = P(p.x, p.y);
        c.fillStyle = p.col;
        c.beginPath();
        c.arc(x, y, 2.6, 0, 7);
        c.fill();
      }
      if (this.flash && this.flash.t > 0) {
        const [x, y] = P(this.flash.x, this.flash.y);
        c.strokeStyle = `rgba(56,161,105,${this.flash.t})`;
        c.beginPath();
        c.arc(x, y, 14 * (1.2 - this.flash.t), 0, 7);
        c.stroke();
        this.flash.t -= 0.03;
      }
    },
    eqs() {
      const has = (...ks) => this.things.some((f) => ks.includes(f.k)),
        kind = (sp) =>
          this.parts.some((p) => p.sp === sp) ||
          this.things.some((f) => f.sp === sp);
      const L = [
        [
          "Motion of a charge",
          String.raw`\frac{d\vec{p}}{dt}=q\left(\vec{E}+\vec{v}\times\vec{B}\right)+m\vec{g},\qquad\vec{p}=\gamma m\vec{v}`,
        ],
        ...(this.gas
          ? [
              [
                "Way between two hits on gas molecules",
                String.raw`\lambda=\frac{1}{n\sigma},\qquad n=\frac{P}{k_{B}T}`,
              ],
              [
                "Turned by one atom of the gas (screened Rutherford)",
                String.raw`\frac{d\sigma}{d\Omega}=\left(\frac{a}{2}\right)^{2}\frac{1}{\left(\sin^{2}\frac{\theta}{2}+A\right)^{2}},\qquad a=\frac{Zzke^{2}}{pv}`,
              ],
              [
                "Slowed by its electrons (Bethe)",
                String.raw`-\frac{dE}{dx}=K\rho\,\frac{Z}{A}\,\frac{z^{2}}{\beta^{2}}\left(\ln\frac{2m_{e}c^{2}\beta^{2}\gamma^{2}}{I}-\beta^{2}\right)`,
              ],
            ]
          : []),
        [
          "Relativity",
          String.raw`\gamma=\sqrt{1+\frac{p^{2}}{m^{2}c^{2}}},\qquad K=\left(\gamma-1\right)mc^{2}`,
        ],
      ];
      if (has("B", "cyc", "penning", "wien"))
        L.push([
          "Circle in a magnetic field",
          String.raw`r=\frac{p}{\left|q\right|B},\qquad\omega=\frac{\left|q\right|B}{\gamma m}`,
        ]);
      if (has("wien"))
        L.push([
          "Velocity filter: only this speed goes straight",
          String.raw`qE=qvB\quad\Rightarrow\quad v=\frac{E}{B}`,
        ]);
      if (has("quad"))
        L.push([
          "Quadrupole: focuses one way, spreads the other",
          String.raw`\vec{E}=G\left(x\,\hat{x}-y\,\hat{y}\right)`,
        ]);
      if (has("cyc"))
        L.push([
          "Cyclotron: the gap's voltage keeps time with the turns",
          String.raw`E_{x}=\frac{V}{d}\cos\left(\omega_{0}t+\varphi\right),\qquad\omega_{0}=\frac{\left|q\right|B}{m}`,
        ]);
      if (has("penning"))
        L.push([
          "Penning trap, with the sign of $V_{0}$ that holds along the axis: across it E pushes outward, B turns it back",
          String.raw`\Phi=\frac{V_{0}}{2d^{2}}\left(z^{2}-\frac{r^{2}}{2}\right),\qquad\vec{E}=\frac{V_{0}}{2d^{2}}\,\vec{r}`,
        ]);
      if (has("charge") || this.o.space)
        L.push([
          "Field of a charge (Coulomb)",
          String.raw`\vec{E}=\frac{1}{4\pi\varepsilon_{0}}\frac{Q}{r^{2}}\,\hat{r}`,
        ]);
      if (has("dipole"))
        L.push([
          "Small magnet, seen in the plane through its middle",
          String.raw`\vec{B}=-\frac{\mu_{0}}{4\pi}\frac{\vec{m}}{r^{3}}`,
        ]);
      if (has("foil", ...Object.keys(FOIL)))
        L.push([
          "Rutherford scattering off nuclei",
          String.raw`\tan\frac{\theta}{2}=\frac{d}{2b},\qquad d=\frac{1}{4\pi\varepsilon_{0}}\frac{\left|q\right|Ze}{K}`,
        ]);
      const said = new Set();
      for (const f of this.things)
        for (const e of KIND[f.k]?.eqs ?? [])
          if (!said.has(e[0])) {
            said.add(e[0]);
            L.push(e);
          }
      if (kind("mu"))
        L.push([
          "Muon decay: its clock runs slow",
          String.raw`N\left(t\right)=N_{0}\,e^{-t/\gamma\tau},\qquad\mu^{-}\to e^{-}+\bar{\nu}_{e}+\nu_{\mu}`,
        ]);
      return L;
    },
    /** what a thing does to each kind of particle that its sources give or that flies now */
    numbers(f) {
      const kinds = new Map();
      for (const g of this.things)
        if (g.k === "gun") {
          const K = g.KE * QE,
            mc = SPEC[g.sp].m * C;
          kinds.set(`${g.sp} ${g.KE}`, [
            g.sp,
            Math.sqrt(K * K + 2 * K * mc * C) / C,
            `${SPEC[g.sp].name}, ${SB.si(g.KE, "eV")}`,
          ]);
        }
      const loose = ["penning", "paul", "sector"].includes(f.k);
      if (loose || !kinds.size)
        for (const p of this.parts)
          if (![...kinds.values()].some((k) => k[0] === p.sp))
            kinds.set(p.sp, [p.sp, Math.hypot(p.px, p.py), SPEC[p.sp].name]);
      const out = [];
      for (const [sp, p, name] of [...kinds.values()].slice(0, 4)) {
        const S = SPEC[sp],
          q = Math.abs(S.q),
          mc = S.m * C,
          gam = Math.sqrt(1 + (p / mc) ** 2),
          v = p / (gam * S.m),
          say = (t, x) => out.push([`${name}: ${t}`, x]);
        if (!(p > 0) && !["penning", "paul"].includes(f.k)) continue;
        if (f.k === "B" && f.B) {
          say("radius $\\frac{p}{qB}$", SB.si(p / (q * Math.abs(f.B)), "m"));
          say(
            "turns a second $\\frac{qB}{2\\pi\\gamma m}$",
            SB.si((q * Math.abs(f.B)) / (2 * Math.PI * gam * S.m), "Hz")
          );
        } else if (f.k === "E")
          say(
            "turned by a pass through the middle",
            `${((Math.atan((S.q * f.Ey * f.w) / (p * v)) * 180) / Math.PI).toPrecision(3)}°`
          );
        else if (f.k === "quad" || f.k === "magquad") {
          const G = f.k === "quad" ? f.Gq / v : f.G;
          if (G)
            say(
              S.q * G > 0
                ? "drawn together, thin-lens $f=\\frac{p}{qGw}$"
                : "spread apart, thin-lens $f$",
              SB.si(p / (S.q * G * f.w), "m")
            );
        } else if (f.k === "penning") {
          const wc = (q * Math.abs(f.B)) / S.m,
            wz2 = (S.q * f.V0) / (S.m * f.d * f.d),
            D = (wc * wc) / 4 - wz2 / 2,
            Hz = (w) => SB.si(w / (2 * Math.PI), "Hz");
          if (wz2 < 0)
            say(
              "not held",
              "this sign of $V_{0}$ drives it out along the axis"
            );
          else if (D <= 0) say("not held", "B is too weak for this voltage");
          else {
            say("cyclotron $f_{+}$", Hz(wc / 2 + Math.sqrt(D)));
            say("magnetron $f_{-}$", Hz(wz2 / 2 / (wc / 2 + Math.sqrt(D))));
            say("along the axis $f_{z}$ (not drawn)", Hz(Math.sqrt(wz2)));
          }
        } else if (f.k === "paul") {
          const W2 = (2 * Math.PI * f.f * f.d) ** 2 * S.m,
            mq = (2 * q * f.V) / W2,
            ma = (4 * S.q * f.U) / W2;
          say(
            "Mathieu $q$, $a$",
            `${mq.toPrecision(3)}, ${+ma.toPrecision(3)}`
          );
          say(
            "held",
            SB.mathieu(ma, mq) && SB.mathieu(-ma, mq)
              ? "yes"
              : "no: it swings ever wider"
          );
        } else if (f.k === "sector" && f.K)
          say(
            "goes round a circle when $qK=pv$, that is $K$ =",
            SB.si((p * v) / S.q, "V")
          );
        else if (f.k === "undulator") {
          const K = (q * f.B * f.lam) / (2 * Math.PI * mc);
          say("strength $K$", K.toPrecision(3));
          say(
            "its light, straight ahead",
            SB.si((f.lam / (2 * gam * gam)) * (1 + (K * K) / 2), "m")
          );
        } else if (f.k === "chamber") {
          const r = KIND.chamber.range(f, S, p);
          say("stops after", r ? SB.si(r, "m") : "more than a kilometre");
        }
      }
      return out;
    },
    readout() {
      const rows = (title, list) =>
        list.length
          ? `<h3>${title}</h3><table>${list
              .map(
                ([a, b]) => `<tr><td>${a}</td><td class="num">${b}</td></tr>`
              )
              .join("")}</table>`
          : "";
      let h = `<h3>Beam, built by you</h3><table>
        <tr><td>particles in flight</td><td class="num">${this.parts.length}</td></tr>
        <tr><td>time</td><td class="num">${SB.si(this.t, "s")}</td></tr>
        ${this.decays ? `<tr><td>muons decayed in flight</td><td class="num">${this.decays}</td></tr>` : ""}</table>`;
      for (const f of this.things) {
        if (f.k === "screen" && f.hits.length) {
          const by = {};
          for (const [u, sp] of f.hits) (by[sp] ??= []).push(u);
          h += rows(
            "Screen",
            Object.entries(by).flatMap(([sp, us]) => {
              const m = us.reduce((a, b) => a + b, 0) / us.length,
                v = us.reduce((a, b) => a + (b - m) ** 2, 0) / us.length;
              return [
                [
                  `${SPEC[sp].name}: ${us.length} hits, mean position along it`,
                  `${(m * 1000).toFixed(3)} mm`,
                ],
                [
                  "their spread, one standard deviation",
                  SB.si(Math.sqrt(v), "m"),
                ],
              ];
            })
          );
        }
        if ((f.k === "foil" || FOIL[f.k]) && f.n) {
          // the nearest nucleus turns it more than 10° when b < (d/2) cot 5°: 1 − exp(−n t π b²)
          const pred = -Math.expm1(
            (-f.nAu * Math.PI * (f.d / 2) ** 2) / Math.tan(Math.PI / 36) ** 2
          );
          h += `<h3>${FOIL[f.k]?.name ?? "Gold foil"}</h3><table><tr><td>particles through</td><td class="num">${f.n}</td></tr>
            <tr><td>turned more than 10°: measured</td><td class="num">${((100 * f.big) / f.n).toFixed(2)} %</td></tr>
            <tr><td>Rutherford's law predicts</td><td class="num">${(100 * pred).toFixed(2)} %</td></tr></table>`;
        }
        if (f.k === "cyc") {
          const S = SPEC[f.sp],
            mc2 = S.m * C * C,
            pc = Math.abs(S.q * f.B * f.R) * C,
            Kmax = (pc * pc) / (Math.sqrt(pc * pc + mc2 * mc2) + mc2);
          h += `<h3>Cyclotron</h3><table><tr><td>RF frequency $\\frac{qB}{2\\pi m}$</td><td class="num">${SB.si((Math.abs(S.q) * f.B) / (2 * Math.PI * S.m), "Hz")}</td></tr>
            <tr><td>energy that B can still turn at the rim, $\\sqrt{\\left(qBRc\\right)^{2}+m^{2}c^{4}}-mc^{2}$</td><td class="num">${SB.si(Kmax / QE, "eV")}</td></tr></table>
            <p class="note">At high energy the particle's mass grows by $\\gamma$, its turns slow, and it falls out of step with the RF: why cyclotrons top out and synchrotrons exist.</p>`;
        }
        if (f.k !== "screen" && f.k !== "gun")
          h += rows(
            {
              B: "Magnetic field region",
              E: "Plates",
              quad: "Electrostatic quadrupole",
              penning: "Penning trap",
            }[f.k] ?? KIND[f.k]?.name,
            this.numbers(f)
          );
      }
      const p = this.sel;
      if (p?.k === "gun") {
        const S = SPEC[p.sp],
          K = p.KE * QE,
          mc2 = S.m * C * C,
          pm = Math.sqrt(K * K + 2 * K * mc2) / C,
          gam = 1 + K / mc2;
        h += `<h3>${S.name} at ${SB.si(p.KE, "eV")}</h3><table>
          <tr><td>speed</td><td class="num">${(pm / (gam * S.m * C)).toPrecision(6)} c</td></tr>
          <tr><td>$\\gamma$</td><td class="num">${gam.toPrecision(8)}</td></tr>
          <tr><td>radius in 0.1 T, $\\frac{p}{qB}$</td><td class="num">${SB.si(pm / (Math.abs(S.q) * 0.1), "m")}</td></tr>
          ${S.tau ? `<tr><td>mean flight before decay, $\\gamma v\\tau$</td><td class="num">${SB.si((pm / S.m) * S.tau, "m")}</td></tr>` : ""}</table>`;
      }
      return (
        h +
        `<p class="note">Every particle moves by the relativistic Boris push, which keeps a magnetic circle's radius exact. Fields add up wherever regions overlap; region edges are sharp (real magnets fringe). With space charge on, each dot stands for many real particles, set by the beam current.</p>`
      );
    },
  };
  BM.presets = [
    [
      "Mass spectrometer: neon isotopes",
      () => {
        BM.clear();
        BM.view = 0.4;
        BM.o.warp = 2e-6;
        BM.things.push({ k: "B", x: 0, y: 0.06, w: 0.38, h: 0.2, B: 0.5 });
        for (const sp of ["Ne20", "Ne22"])
          BM.things.push({
            k: "gun",
            x: -0.17,
            y: -0.06,
            ang: Math.PI / 2,
            sp,
            KE: 1000,
            rate: 5,
            spread: 0,
            I: 1e-6,
            acc: Math.random(),
          });
        BM.things.push({
          k: "screen",
          x1: -0.12,
          y1: -0.045,
          x2: 0.19,
          y2: -0.045,
          hits: [],
        });
      },
    ],
    [
      "Wien filter picks one speed",
      () => {
        BM.clear();
        BM.view = 0.4;
        BM.o.warp = 2e-9;
        BM.things.push(
          {
            k: "gun",
            x: -0.18,
            y: 0,
            ang: 0,
            sp: "e",
            KE: 1000,
            rate: 14,
            spread: 0,
            I: 1e-6,
            acc: 0,
          },
          {
            k: "gun",
            x: -0.18,
            y: 0,
            ang: 0,
            sp: "e",
            KE: 1500,
            rate: 14,
            spread: 0,
            I: 1e-6,
            acc: 0.5,
          },
          { k: "wien", x: 0, y: 0, w: 0.25, h: 0.1, B: 1e-3, v: 1.8727e7 },
          { k: "slit", x1: 0.16, y1: -0.1, x2: 0.16, y2: 0.1, gap: 0.006 },
          { k: "screen", x1: 0.19, y1: -0.1, x2: 0.19, y2: 0.1, hits: [] }
        );
      },
    ],
    [
      "Cyclotron",
      () => {
        BM.clear();
        BM.view = 0.4;
        BM.o.warp = 1e-7;
        BM.things.push({
          k: "cyc",
          x: 0,
          y: 0,
          R: 0.15,
          gap: 0.006,
          B: 1,
          V: 6e4,
          sp: "p",
          ph: 0,
        });
        BM.spawn("p", 0, 0.001, Math.PI / 2, 1e3, 1);
      },
    ],
    [
      "Rutherford's gold foil",
      () => {
        BM.clear();
        BM.view = 0.4;
        BM.o.warp = 1e-8;
        BM.things.push(
          {
            k: "gun",
            x: -0.17,
            y: 0,
            ang: 0,
            sp: "a",
            KE: 5e6,
            rate: 40,
            spread: 0,
            I: 1e-9,
            acc: 0,
          },
          {
            k: "foil",
            x1: 0,
            y1: -0.05,
            x2: 0,
            y2: 0.05,
            t_um: 0.4,
            hits: [],
            n: 0,
            big: 0,
          }
        );
      },
    ],
    [
      "Muons circle in a magnet and decay",
      () => {
        BM.clear();
        BM.view = 1.4;
        BM.o.warp = 1e-6;
        BM.things.push(
          { k: "B", x: 0, y: 0, w: 1.36, h: 1.2, B: 0.3 },
          {
            k: "gun",
            x: 0.23, // its circle has this radius: it goes round the middle
            y: 0,
            ang: Math.PI / 2,
            sp: "mu",
            KE: 2e6,
            rate: 1.5,
            spread: 0,
            I: 1e-9,
            acc: 0.9,
          }
        );
      },
    ],
    [
      "Penning trap holds an electron",
      () => {
        BM.clear();
        BM.view = 0.05;
        BM.o.warp = 3e-9;
        BM.o.warp = 3e-7;
        BM.things.push({
          k: "penning",
          x: 0,
          y: 0,
          R: 0.02,
          B: 0.001,
          V0: -2,
          d: 0.01,
        });
        const p = BM.spawn("e", 0.004, 0, Math.PI / 2, 0.5, 1);
      },
    ],
    [
      "Electrons drift around a magnet (like the Van Allen belts)",
      () => {
        BM.clear();
        BM.view = 0.4;
        BM.o.warp = 4e-8;
        BM.things.push({ k: "dipole", x: 0, y: 0, mz: 50, r: 0.01 });
        for (let i = 0; i < 6; i++)
          BM.spawn("e", 0.05 + 0.01 * i, 0, Math.PI / 2 + i, 2e3, 1);
      },
    ],
    [
      "Space charge blows a beam apart",
      () => {
        BM.clear();
        BM.view = 0.4;
        BM.o.warp = 5e-9;
        BM.o.space = true;
        BM.things.push({
          k: "gun",
          x: -0.18,
          y: 0,
          ang: 0,
          sp: "e",
          KE: 200,
          rate: 15,
          spread: 0,
          I: 0.02,
          acc: 0,
          wide: 0.012,
        });
      },
    ],
  ];
  /** does x'' + (a − 2q cos 2τ) x = 0 stay small? Floquet: when |trace| of one period's map is under 2 */
  SB.mathieu = (a, q) => {
    const n = 400,
      h = Math.PI / n,
      acc = (x, t) => -(a - 2 * q * Math.cos(2 * t)) * x;
    let tr = 0;
    for (const at of [0, 1]) {
      let x = at ? 0 : 1,
        v = at;
      for (let i = 0; i < n; i++) {
        const t = i * h,
          k1 = acc(x, t),
          k2 = acc(x + (h / 2) * v, t + h / 2),
          k3 = acc(x + (h / 2) * v + (h * h * k1) / 4, t + h / 2),
          k4 = acc(x + h * v + (h * h * k2) / 2, t + h);
        x += h * v + (h * h * (k1 + k2 + k3)) / 6;
        v += (h * (k1 + 2 * k2 + 2 * k3 + k4)) / 6;
      }
      tr += at ? v : x;
    }
    return Math.abs(tr) < 2;
  };
  /** a part's colour, for the list of parts */
  BM.look = (k) => (SPEC[k.slice(4)] ?? SPEC[{ "gun-pos": "pos" }[k]])?.col;
  SB.beam = BM;
})();
