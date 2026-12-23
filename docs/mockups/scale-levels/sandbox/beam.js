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
      return `1 s on screen = ${SB.si(this.o.warp * (this.fac ?? 1), "s")}${(this.fac ?? 1) < 0.99 ? " (slowed to keep up)" : ""}`;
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
        this.things.push({ k, x, y, R: L * 0.12, B: 1, V0: 10, d: 0.01 });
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
    spawn(sp, x, y, ang, KE_eV, w) {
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
        trail: [[x, y]],
        col: S.col,
        tau: S.tau ? S.tau * SB.expo() : Infinity,
        age: 0,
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
      // adaptive: if the last frame's physics took over 14 ms, this one covers proportionally less time (shown on the clock)
      this.fac = Math.min(
        1,
        Math.max(
          1e-4,
          (this.fac ?? 1) * (this.cost > this.ms ? this.ms / this.cost : 1.25)
        )
      );
      const t0 = performance.now(),
        T = dt * this.o.warp * this.fac,
        L = this.view;
      // sources
      for (const g of this.things)
        if (g.k === "gun") {
          g.acc += dt * g.rate;
          while (g.acc >= 1) {
            g.acc -= 1;
            const tEmit = this.o.warp / g.rate, // sim time between particles
              w = this.o.space
                ? Math.max(1, (g.I * tEmit) / Math.abs(SPEC[g.sp].q))
                : 1,
              a = g.ang + ((g.spread * Math.PI) / 180) * (Math.random() - 0.5);
            this.spawn(g.sp, g.x, g.y, a, g.KE, w);
          }
        }
      const n = this.parts.length;
      if (!n) {
        this.t += T;
        return;
      }
      const g = this.o.grav ? env.g : 0,
        hMin = (p, t = this.t) => {
          const [B] = this.fieldAt(p, p.x, p.y, t),
            gam = Math.sqrt(
              1 + (p.px * p.px + p.py * p.py) / (p.m * p.m * C * C)
            ),
            v = Math.hypot(p.px, p.py) / (gam * p.m),
            wc = Math.abs(p.q * B) / (gam * p.m) || 1e-30;
          let h = Math.min(0.05 / wc, L / 400 / (v + 1e-30));
          for (const f of p.near ?? this.things) {
            if (f.k === "charge")
              h = Math.min(
                h,
                (0.02 * Math.max(Math.hypot(p.x - f.x, p.y - f.y), f.r)) /
                  (v + 1e-30)
              );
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
        // shared steps so every pair sees the same instant
        for (const p of this.parts) p.near = undefined;
        let left = T,
          it = 0;
        while (left > 0 && it++ < 150) {
          let h = left;
          for (const p of this.parts) h = Math.min(h, hMin(p));
          const F = this.parts.map((p) => {
            let fx = 0,
              fy = 0;
            for (const q of this.parts)
              if (q !== p) {
                const dx = p.x - q.x,
                  dy = p.y - q.y,
                  r2 = dx * dx + dy * dy + (L * 1e-4) ** 2,
                  f = (KC * p.q * q.q * q.w) / (r2 * Math.sqrt(r2));
                fx += f * dx;
                fy += f * dy;
              }
            return [fx / p.q, fy / p.q];
          });
          this.parts.forEach((p, i) => this.push(p, h, g, F[i]));
          this.t += h;
          left -= h;
          this.collide();
        }
        if (left > 0) this.t += left;
      } else {
        // the frame is cut into slices, and every particle is taken to the end of one before
        // the next begins. When 12 ms are gone the clock runs slower: none lags behind
        const slices = 16;
        for (let k = 0; k < slices; k++) {
          const end = this.t + T / slices;
          for (const p of this.parts) {
            // light's way in a slice, and the strip in which steps shrink toward an edge
            p.near = this.about(p, (C * T) / slices + L / 300);
            let left = T / slices,
              it = 0,
              tt = this.t;
            while (left > 0 && it++ < 400 && !p.dead) {
              const h = Math.min(left, hMin(p, tt));
              this.push(p, h, g, null, tt);
              tt += h;
              left -= h;
              this.hitThings(p);
            }
          }
          this.t = end;
          if (performance.now() - t0 > 0.85 * this.ms) break;
        }
      }
      this.parts = this.parts.filter(
        (p) => !p.dead && Math.abs(p.x) < L * 1.5 && Math.abs(p.y) < L * 1.5
      );
      for (const p of this.parts) {
        const l = p.trail[p.trail.length - 1];
        if (Math.hypot(l[0] - p.x, l[1] - p.y) > L / 400)
          p.trail.push([p.x, p.y]);
        if (p.trail.length > 700) p.trail.shift();
      }
      this.cost = performance.now() - t0;
    },
    collide() {
      for (const p of this.parts) this.hitThings(p);
    },
    push(p, h, g, Fsc, t = this.t) {
      // kick–drift–kick: a relativistic Boris velocity update over h/2 with the field where the particle starts,
      // a straight drift, then another over h/2 with the field where it lands. Keeping velocity and position at the
      // same instant (rather than leapfrogged half a step apart) stays second order when the step size changes,
      // which it does near every sharp field edge; the leapfrog form turned ions 20 mrad off course there.
      const qm = p.q / p.m,
        kick = (x, y, tt, tau) => {
          const [B, Ex0, Ey0] = this.fieldAt(p, x, y, tt),
            Ex = Ex0 + (Fsc ? Fsc[0] : 0),
            Ey = Ey0 + (Fsc ? Fsc[1] : 0);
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
        };
      p.ox = p.x;
      p.oy = p.y;
      kick(p.x, p.y, t, h / 2);
      const g2 = Math.sqrt(
        1 + (p.px * p.px + p.py * p.py) / (p.m * p.m * C * C)
      );
      p.x += (p.px / (p.m * g2)) * h;
      p.y += (p.py / (p.m * g2)) * h;
      kick(p.x, p.y, t + h, h / 2);
      for (const f of p.near ?? this.things)
        if (
          !p.dead &&
          KIND[f.k]?.slow &&
          KIND[f.k].inside(f, p.x - f.x, p.y - f.y)
        )
          KIND[f.k].slow(f, p, h);
      if (isFinite(p.tau)) {
        p.age += h / g2; // proper time runs slow by γ
        if (p.age >= p.tau) this.muDecay(p, g2);
      }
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
      const e = this.spawn(p.q > 0 ? "pos" : "e", p.x, p.y, 0, 0, 1);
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
        nAu = (M.rho / (M.A * U)) * f.t_um * 1e-6, // nuclei per m²
        b = Math.sqrt(SB.expo() / (nAu * Math.PI)),
        pm = Math.hypot(p.px, p.py),
        gam = Math.sqrt(1 + (pm * pm) / (p.m * p.m * C * C)),
        K = (gam - 1) * p.m * C * C,
        d = (KC * Math.abs(p.q) * M.Z * QE) / K,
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
            label: "trap voltage $V_{0}$",
            min: 0,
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
      const soft = (this.view * 1e-4) ** 2,
        Q = this.o.space ? this.parts : [];
      if (
        Q.length ||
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
              const dx = x - q.x,
                dy = y - q.y,
                r2 = dx * dx + dy * dy + soft,
                e = (KC * q.q * q.w) / (r2 * Math.sqrt(r2));
              Ex += e * dx;
              Ey += e * dy;
            }
            return [Ex, Ey];
          },
        });
      if (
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
          z: (x, y) =>
            own(x, y, ["B", "wien"]) ? 0 : this.field(x, y, this.t)[0],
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
          "Penning trap: its field pushes outward, B turns it back",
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
    readout() {
      let h = `<h3>Beam, built by you</h3><table>
        <tr><td>particles in flight</td><td class="num">${this.parts.length}</td></tr>
        <tr><td>time</td><td class="num">${SB.si(this.t, "s")}</td></tr>
        ${this.decays ? `<tr><td>muons decayed in flight</td><td class="num">${this.decays}</td></tr>` : ""}</table>`;
      for (const f of this.things) {
        if (f.k === "screen" && f.hits.length) {
          const by = {};
          for (const [u, sp] of f.hits) (by[sp] ??= []).push(u);
          h += `<h3>Screen</h3><table>${Object.entries(by)
            .map(([sp, us]) => {
              const m = us.reduce((a, b) => a + b, 0) / us.length;
              return `<tr><td>${SPEC[sp].name}: ${us.length} hits, mean position along it</td><td class="num">${(m * 1000).toFixed(3)} mm</td></tr>`;
            })
            .join("")}</table>`;
        }
        if ((f.k === "foil" || FOIL[f.k]) && f.n) {
          // single-scattering prediction for θ > 10°: n t π (d/2)² cot²(5°)
          const pred =
            (f.nAu * Math.PI * (f.d / 2) ** 2) / Math.tan(Math.PI / 36) ** 2;
          h += `<h3>${FOIL[f.k]?.name ?? "Gold foil"}</h3><table><tr><td>particles through</td><td class="num">${f.n}</td></tr>
            <tr><td>turned more than 10°: measured</td><td class="num">${((100 * f.big) / f.n).toFixed(2)} %</td></tr>
            <tr><td>Rutherford's law predicts</td><td class="num">${(100 * pred).toFixed(2)} %</td></tr></table>`;
        }
        if (f.k === "cyc") {
          const S = SPEC[f.sp],
            Kmax = (S.q * f.B * f.R) ** 2 / (2 * S.m);
          h += `<h3>Cyclotron</h3><table><tr><td>RF frequency $\\frac{qB}{2\\pi m}$</td><td class="num">${SB.si((Math.abs(S.q) * f.B) / (2 * Math.PI * S.m), "Hz")}</td></tr>
            <tr><td>top energy $\\frac{\\left(qBR\\right)^{2}}{2m}$, non-relativistic</td><td class="num">${SB.si(Kmax / QE, "eV")}</td></tr></table>
            <p class="note">At high energy the particle's mass grows by $\\gamma$, its turns slow, and it falls out of step with the RF: why cyclotrons top out and synchrotrons exist.</p>`;
        }
        if (f.k === "penning") {
          const S = SPEC.e,
            wc = (Math.abs(S.q) * f.B) / S.m,
            wz2 = (Math.abs(S.q) * f.V0) / (S.m * f.d * f.d),
            wm = wc / 2 - Math.sqrt((wc * wc) / 4 - wz2 / 2);
          h += `<h3>Penning trap (for an electron)</h3><table><tr><td>cyclotron $f_{+}$</td><td class="num">${SB.si((wc - wm) / (2 * Math.PI), "Hz")}</td></tr><tr><td>magnetron $f_{-}$</td><td class="num">${SB.si(wm / (2 * Math.PI), "Hz")}</td></tr></table>`;
        }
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
            x: -0.25,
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
          V0: 2,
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
        BM.o.warp = 2e-9;
        BM.o.space = true;
        BM.things.push({
          k: "gun",
          x: -0.18,
          y: 0,
          ang: 0,
          sp: "e",
          KE: 200,
          rate: 30,
          spread: 0,
          I: 0.02,
          acc: 0,
        });
      },
    ],
  ];
  /** a part's colour, for the list of parts */
  BM.look = (k) => (SPEC[k.slice(4)] ?? SPEC[{ "gun-pos": "pos" }[k]])?.col;
  SB.beam = BM;
})();
