// Atoms and light, 1.6 nm across. One-electron atoms (H, D, T, He⁺, Li²⁺, C⁵⁺, muonic hydrogen,
// positronium) in exact hydrogen-like states (n ≤ 6, every l and m). What can happen to each one is a
// set of rates, and the next event is drawn exactly (Gillespie):
//   spontaneous E1 decay (A from the exact radial integral), the 2s two-photon decay,
//   absorption and stimulated emission from a laser (natural Lorentzian, σ₀ = λ²(g_u/g_l)/2π)
//   or a blackbody lamp (Einstein's B coefficients, photon occupation n̄),
//   electron impact: excitation (van Regemorter), ionisation (Lotz), recombination (Kramers),
//   field ionisation over the Stark saddle, positronium annihilation, the muon's own decay.
// A magnet shifts each line by μB·B·Δm (normal Zeeman; spin is left out).
(() => {
  const H = 2 * Math.PI * HBAR,
    RY = 13.605693122994, // eV
    MP = 1.67262192369e-27,
    MMU = 1.883531627e-28,
    FAU = 5.14220674763e11; // atomic unit of field, V/m
  const SPC = {
    H: { name: "Hydrogen", Z: 1, M: MP, l: ME, col: "#2b6cb0" },
    D: { name: "Deuterium", Z: 1, M: 3.3435837724e-27, l: ME, col: "#2c5282" },
    T: { name: "Tritium", Z: 1, M: 5.0073567446e-27, l: ME, col: "#1a365d" },
    He: {
      name: "Helium ion He⁺",
      Z: 2,
      M: 6.6446573357e-27,
      l: ME,
      col: "#6b46c1",
    },
    Li: {
      name: "Lithium ion Li²⁺",
      Z: 3,
      M: 7.0160034366 * U - 3 * ME,
      l: ME,
      col: "#c05621",
    },
    C: {
      name: "Carbon ion C⁵⁺",
      Z: 6,
      M: 12 * U - 6 * ME,
      l: ME,
      col: "#2d3748",
    },
    muH: {
      name: "Muonic hydrogen (p μ⁻)",
      Z: 1,
      M: MP,
      l: MMU,
      col: "#2f855a",
      decay: 1 / 2.1969811e-6,
    },
    Ps: { name: "Positronium (e⁺ e⁻)", Z: 1, M: ME, l: ME, col: "#c53030" },
  };
  Object.assign(SPC, SB.more?.atom);
  SB.oneElectron = SPC; // read by cross.js
  // radial integrals ∫R_nl R_n'l' r³ dr in units of a (universal for every hydrogen-like atom)
  const NMAX = 6,
    RI = {};
  const rint = (n, l, n2, l2) => {
    const key = `${n}${l}${n2}${l2}`;
    if (RI[key] !== undefined) return RI[key];
    const R = 40 * Math.max(n, n2) ** 2 + 40,
      N = 8000,
      h = R / N;
    let I = 0;
    for (let i = 1; i <= N; i++) {
      const r = (i - 0.5) * h;
      I += radial(n, l, r, 1) * radial(n2, l2, r, 1) * r ** 3 * h;
    }
    return (RI[key] = RI[`${n2}${l2}${n}${l}`] = I);
  };
  const AT = {
    name: "Atom",
    view: 1.6e-9,
    o: { warp: 3e-9, cloud: true },
    atoms: [],
    things: [],
    flashes: [],
    spec: [],
    t: 0,
    items: [
      ...Object.entries(SPC).map(([k, v]) => ({
        k,
        name: v.name,
        g: v.g ?? "Atoms",
        help: v.help
          ? v.help
          : k === "Ps"
            ? "an electron and a positron: it annihilates"
            : k === "muH"
              ? "a muon 207× heavier than an electron, 186× closer in"
              : `Z = ${v.Z}, one electron, in its ground state`,
      })),
      {
        k: "bare",
        name: "Bare proton (H⁺)",
        g: "Atoms",
        help: "an ion: it can catch an electron and glow",
      },
      {
        k: "array",
        name: "Row of 6 hydrogen atoms",
        g: "Atoms",
        help: "so light from one can be caught by the next",
      },
      {
        k: "laser",
        name: "Laser",
        g: "Light",
        help: "tuned to one line; drag to aim",
      },
      {
        k: "lamp",
        name: "Hot lamp (blackbody)",
        g: "Light",
        help: "Planck light at a temperature you set, from every side",
      },
      {
        k: "gun",
        name: "Electron gun",
        g: "Light",
        help: "electrons of one energy; drag to aim",
      },
      {
        k: "plates",
        name: "Electric field plates",
        g: "Fields",
        help: "a strong field tears off loosely bound electrons",
      },
      {
        k: "magnet",
        name: "Magnet",
        g: "Fields",
        help: "splits each line into three (Zeeman)",
      },
      {
        k: "spect",
        name: "Spectrometer",
        g: "Light",
        help: "records every photon: a spectrum at the bottom",
      },
    ],
    clock() {
      return `1 s on screen = ${SB.si(this.o.warp * (this.pace ?? 1), "s")}${SB.late(this)}`;
    },
    env() {
      return [
        {
          label: "time warp",
          min: 1e-13,
          max: 1e-4,
          log: true,
          k: "warp",
          f: (v) => SB.si(v, "s") + " per second",
        },
        {
          label: "view width",
          min: 1e-11,
          max: 2e-8,
          log: true,
          get: () => this.view,
          set: (v) => (this.view = v),
          f: (v) => SB.si(v, "m"),
        },
        { label: "draw the electron clouds", check: true, k: "cloud" },
      ];
    },
    clear() {
      this.atoms = [];
      this.things = [];
      this.flashes = [];
      this.spec = [];
      this.t = 0;
      this.ev = {};
    },
    dragLabel(dx, dy) {
      return `aim ${((Math.atan2(dy, dx) * 180) / Math.PI).toFixed(0)}°`;
    },
    // -------------------------------------------------- an atom's physics
    mu(sp) {
      const S = SPC[sp];
      return (S.M * S.l) / (S.M + S.l);
    },
    a(sp) {
      return (A0 * (ME / this.mu(sp))) / SPC[sp].Z;
    },
    E(sp, n) {
      return (
        -(SPC[sp].Z ** 2 * this.mu(sp) * C * C * ALPHA * ALPHA) / (2 * n * n)
      ); // J
    },
    A(sp, n, l, n2, l2) {
      // E1 rate: A = (4αω³/3c²)·max(l,l')/(2l+1)·(a·I)²
      const w = (this.E(sp, n) - this.E(sp, n2)) / HBAR,
        I = rint(n, l, n2, l2) * this.a(sp);
      return (
        ((4 * ALPHA * w ** 3) / (3 * C * C)) *
        (Math.max(l, l2) / (2 * l + 1)) *
        I *
        I
      );
    },
    downs(sp, n, l) {
      const out = [];
      for (let n2 = 1; n2 < n; n2++)
        for (const l2 of [l - 1, l + 1])
          if (l2 >= 0 && l2 < n2)
            out.push({ n2, l2, A: this.A(sp, n, l, n2, l2) });
      if (n === 2 && l === 0)
        out.push({
          n2: 1,
          l2: 0,
          A: 8.2291 * SPC[sp].Z ** 6 * (this.mu(sp) / ME),
          two: true,
        }); // the 2s → 1s two-photon decay
      return out;
    },
    ups(sp, n, l) {
      const out = [];
      for (let n2 = n + 1; n2 <= NMAX; n2++)
        for (const l2 of [l - 1, l + 1])
          if (l2 >= 0 && l2 < n2)
            out.push({ n2, l2, A: this.A(sp, n2, l2, n, l) });
      return out;
    },
    mBranch(l, m, l2) {
      // how a decay shares out among m' (squared Clebsch–Gordan weights)
      const c = [];
      if (l2 === l - 1) {
        c.push(
          [m, l * l - m * m],
          [m - 1, ((l + m) * (l + m - 1)) / 2],
          [m + 1, ((l - m) * (l - m - 1)) / 2]
        );
      } else {
        c.push(
          [m, (l + 1) ** 2 - m * m],
          [m - 1, ((l - m + 1) * (l - m + 2)) / 2],
          [m + 1, ((l + m + 1) * (l + m + 2)) / 2]
        );
      }
      const ok = c.filter(([mm, w]) => Math.abs(mm) <= l2 && w > 0),
        tot = ok.reduce((s, x) => s + x[1], 0);
      let r = Math.random() * tot;
      for (const [mm, w] of ok) if ((r -= w) <= 0) return mm;
      return ok.length ? ok[0][0] : 0;
    },
    fieldAt(x, y) {
      let F = 0,
        B = 0;
      for (const f of this.things) {
        if (
          (f.k === "plates" || f.k === "magnet") &&
          Math.abs(x - f.x) < f.w / 2 &&
          Math.abs(y - f.y) < f.h / 2
        ) {
          if (f.k === "plates") F += f.F;
          else B += f.B;
        }
      }
      return [F, B];
    },
    inBeam(f, x, y) {
      const dx = x - f.x,
        dy = y - f.y,
        c = Math.cos(f.ang),
        s = Math.sin(f.ang),
        along = dx * c + dy * s,
        across = Math.abs(-dx * s + dy * c);
      return along > 0 && across < f.w / 2 ? along : null;
    },
    nbar(f, nu) {
      return f.W / Math.expm1((H * nu) / (KB * f.T)); // Planck photon occupation, diluted
    },
    rates(at) {
      // every way this atom can change now, with its rate (s⁻¹)
      const out = [],
        S = SPC[at.sp];
      if (!at.n) return out;
      // the plates' field, and that of the charges which stand near (cross.js)
      const [ex, ey] = at.near ?? [0, 0],
        F = Math.hypot(ex, this.fieldAt(at.x, at.y)[0] + ey);
      if (F > (S.Z ** 3 / (16 * at.n ** 4)) * FAU * (this.mu(at.sp) / ME) ** 2)
        out.push({ rate: 1e15, kind: "field" });
      if (S.decay) out.push({ rate: S.decay, kind: "mudecay" });
      if (at.sp === "Ps" && at.l === 0)
        out.push({
          rate: (at.ortho ? 7.0401e6 : 7.9852e9) / at.n ** 3,
          kind: "annihilate",
        });
      const lamps = this.things.filter((f) => f.k === "lamp"),
        lasers = this.things.filter(
          (f) =>
            f.k === "laser" &&
            f.sp === at.sp &&
            this.inBeam(f, at.x, at.y) !== null
        );
      for (const d of this.downs(at.sp, at.n, at.l)) {
        let r = d.A;
        const nu = (this.E(at.sp, at.n) - this.E(at.sp, d.n2)) / H;
        if (!d.two) for (const f of lamps) r += d.A * this.nbar(f, nu); // stimulated emission in the lamp's light
        out.push({ rate: r, kind: "down", d });
        if (!d.two)
          for (const f of lasers)
            if (
              f.lo[0] === d.n2 &&
              f.lo[1] === d.l2 &&
              f.up[0] === at.n &&
              f.up[1] === at.l
            )
              out.push({
                rate: this.laserW(f, at.sp) * ((2 * d.l2 + 1) / (2 * at.l + 1)),
                kind: "stim",
                d,
                by: f,
              });
      }
      for (const u of this.ups(at.sp, at.n, at.l)) {
        const nu = (this.E(at.sp, u.n2) - this.E(at.sp, at.n)) / H,
          gr = (2 * u.l2 + 1) / (2 * at.l + 1);
        for (const f of lamps)
          out.push({ rate: gr * u.A * this.nbar(f, nu), kind: "up", u });
        for (const f of lasers)
          if (
            f.lo[0] === at.n &&
            f.lo[1] === at.l &&
            f.up[0] === u.n2 &&
            f.up[1] === u.l2
          )
            out.push({
              rate: this.laserW(f, at.sp),
              kind: "up",
              u,
              laser: true,
            });
      }
      return out;
    },
    gamma(sp, n, l) {
      return this.downs(sp, n, l).reduce((s, d) => s + d.A, 0);
    },
    laserW(f, sp) {
      // absorption rate W = σ(ν) I / hν, natural Lorentzian of both levels' widths (plus the laser's)
      const [n1, l1] = f.lo,
        [n2, l2] = f.up,
        A = this.A(sp, n2, l2, n1, l1),
        nu = (this.E(sp, n2) - this.E(sp, n1)) / H,
        lam = C / nu,
        G =
          (this.gamma(sp, n2, l2) + this.gamma(sp, n1, l1)) / (2 * Math.PI) +
          f.lw,
        L = G / (2 * Math.PI) / (f.det * f.det + (G / 2) ** 2),
        sig =
          ((lam * lam) / (8 * Math.PI)) * ((2 * l2 + 1) / (2 * l1 + 1)) * A * L;
      return (sig * f.I) / (H * nu);
    },
    emit(at, Ephot, dir, what) {
      const [, B] = this.fieldAt(at.x, at.y);
      const lam = (H * C) / Ephot;
      this.flashes.push({
        x: at.x,
        y: at.y,
        ang: dir ?? Math.random() * 2 * Math.PI,
        lam,
        t: 0.7,
        kind: "photon",
      });
      if (this.things.some((f) => f.k === "spect"))
        this.spec.push({ lam, sp: at.sp, what });
      // the photon may be caught by another atom it passes, if it matches one of that atom's lines
      this.reabsorb(at, Ephot, this.flashes[this.flashes.length - 1].ang);
      this.ev.photons = (this.ev.photons ?? 0) + 1;
      return lam;
    },
    reabsorb(src, Ephot, ang) {
      const c = Math.cos(ang),
        s = Math.sin(ang);
      let best = null;
      for (const b of this.atoms) {
        if (b === src || !b.n) continue;
        const dx = b.x - src.x,
          dy = b.y - src.y,
          along = dx * c + dy * s,
          across = Math.abs(-dx * s + dy * c);
        if (along <= 0) continue;
        // enough energy to free its electron: Kramers' cross-section, as for the catching of one
        const need = -this.E(b.sp, b.n);
        if (Ephot > need) {
          const S = SPC[b.sp],
            sig =
              ((7.907e-22 * b.n) / S.Z ** 2) *
              (ME / this.mu(b.sp)) ** 2 *
              (need / Ephot) ** 3;
          if (across < Math.sqrt(sig / Math.PI) && (!best || along < best[1]))
            best = [b, along, null];
          continue;
        }
        for (const u of this.ups(b.sp, b.n, b.l)) {
          const dE = this.E(b.sp, u.n2) - this.E(b.sp, b.n);
          if (Math.abs(dE - Ephot) > 1e-6 * dE) continue;
          const lam = (H * C) / dE,
            sig0 =
              ((lam * lam) / (2 * Math.PI)) *
              ((2 * u.l2 + 1) / (2 * b.l + 1)) *
              0.5; // peak σ, halved for two equal Lorentzians overlapping
          if (across < Math.sqrt(sig0 / Math.PI) && (!best || along < best[1]))
            best = [b, along, u];
        }
      }
      if (best) {
        const [b, , u] = best;
        if (!u) {
          this.flashes.push({ x: b.x, y: b.y, ang: 0, t: 0.8, kind: "ion" });
          this.ionize(b);
          this.ev.photo = (this.ev.photo ?? 0) + 1;
          return;
        }
        this.setState(b, u.n2, u.l2, this.mBranch(b.l, b.m, u.l2));
        this.ev.trapped = (this.ev.trapped ?? 0) + 1;
      }
    },
    setState(at, n, l, m) {
      Object.assign(at, { n, l, m: Math.max(-l, Math.min(l, m)) });
    },
    act(at, e) {
      const S = SPC[at.sp];
      if (e.kind === "down" || e.kind === "stim") {
        const d = e.d,
          m2 = d.two ? 0 : this.mBranch(at.l, at.m, d.l2),
          [, B] = this.fieldAt(at.x, at.y),
          zee = ((QE * HBAR) / (2 * S.l)) * B * (at.m - m2),
          dE = this.E(at.sp, at.n) - this.E(at.sp, d.n2);
        if (d.two) {
          // two photons share the energy
          const f = 0.2 + 0.6 * Math.random();
          this.emit(at, dE * f, undefined, "2s two-photon");
          this.emit(at, dE * (1 - f), undefined, "2s two-photon");
        } else
          this.emit(
            at,
            dE + zee,
            // it goes the way of the light that called for it
            e.by?.ang,
            `${at.n}${"spdfgh"[at.l]}→${d.n2}${"spdfgh"[d.l2]}`
          );
        this.setState(at, d.n2, d.l2, m2);
      } else if (e.kind === "up")
        this.setState(at, e.u.n2, e.u.l2, this.mBranch(at.l, at.m, e.u.l2));
      else if (e.kind === "field") {
        this.flashes.push({ x: at.x, y: at.y, ang: 0, t: 0.8, kind: "ion" });
        this.ionize(at);
        this.ev.field = (this.ev.field ?? 0) + 1;
      } else if (e.kind === "annihilate") {
        const k = at.ortho ? 3 : 2;
        for (let i = 0; i < k; i++)
          this.emit(
            at,
            k === 2 ? ME * C * C : (2 * ME * C * C) / 3,
            (2 * Math.PI * i) / k + 0.3,
            k === 2 ? "annihilation, 2γ" : "annihilation, 3γ"
          );
        this.atoms = this.atoms.filter((a) => a !== at);
        this.ev.ann = (this.ev.ann ?? 0) + 1;
      } else if (e.kind === "mudecay") {
        this.flashes.push({ x: at.x, y: at.y, ang: 0, t: 0.8, kind: "ion" });
        // muonium loses its middle; the others keep the nucleus, bare
        if (at.sp === "Mu") this.atoms = this.atoms.filter((a) => a !== at);
        else
          Object.assign(at, {
            sp: { muD: "D", muHe: "He" }[at.sp] ?? "H",
            n: 0,
          });
        this.ev.mudecay = (this.ev.mudecay ?? 0) + 1;
      }
    },
    ionize(at) {
      if (at.sp === "Ps") this.atoms = this.atoms.filter((a) => a !== at);
      else at.n = 0;
    },
    // -------------------------------------------------- electrons from the gun
    fire(g) {
      const off = (Math.random() - 0.5) * g.w,
        c = Math.cos(g.ang),
        s = Math.sin(g.ang),
        x0 = g.x - s * off,
        y0 = g.y + c * off,
        E = g.KE;
      let hit = null;
      for (const at of this.atoms) {
        const dx = at.x - x0,
          dy = at.y - y0,
          along = dx * c + dy * s,
          b = Math.abs(-dx * s + dy * c);
        if (along <= 0) continue;
        const ch = this.channels(at, E),
          sig = ch.reduce((t, x) => t + x.sig, 0);
        if (sig > 0 && b < Math.sqrt(sig / Math.PI) && (!hit || along < hit[1]))
          hit = [at, along, ch, sig];
      }
      const len = hit ? hit[1] : this.view * 2;
      this.flashes.push({ x: x0, y: y0, ang: g.ang, len, t: 0.5, kind: "e" });
      this.ev.electrons = (this.ev.electrons ?? 0) + 1;
      if (!hit) return;
      const [at, , ch, sig] = hit;
      let r = Math.random() * sig;
      for (const x of ch)
        if ((r -= x.sig) <= 0) {
          if (x.kind === "exc")
            this.setState(at, x.n2, x.l2, this.mBranch(at.l, at.m, x.l2));
          else if (x.kind === "ion") {
            this.ionize(at);
            this.flashes.push({
              x: at.x,
              y: at.y,
              ang: 0,
              t: 0.8,
              kind: "ion",
            });
          } else if (x.kind === "rec") {
            this.setState(at, x.n2, Math.floor(Math.random() * x.n2), 0);
            this.emit(at, x.Ephot, undefined, `recombination into n=${x.n2}`);
          }
          this.ev[x.kind] = (this.ev[x.kind] ?? 0) + 1;
          break;
        }
    },
    channels(at, Ee) {
      // cross-sections (m²) for an electron of energy Ee (eV)
      const out = [],
        S = SPC[at.sp],
        Ry = RY * (this.mu(at.sp) / ME);
      if (!at.n) {
        // Kramers: σ_n = 2.105×10⁻²⁶ m² · n·I_n² / (E(I_n + E))
        if (at.sp === "Ps" || S.decay) return out;
        for (let n = 1; n <= NMAX; n++) {
          const In = (S.Z * S.Z * Ry) / (n * n);
          out.push({
            kind: "rec",
            n2: n,
            sig: (2.105e-26 * n * In * In) / (Ee * (In + Ee)),
            Ephot: (In + Ee) * QE,
          });
        }
        return out;
      }
      const P = -this.E(at.sp, at.n) / QE;
      if (Ee > P)
        out.push({ kind: "ion", sig: (4.5e-18 * Math.log(Ee / P)) / (Ee * P) }); // Lotz
      for (const u of this.ups(at.sp, at.n, at.l)) {
        const dE = (this.E(at.sp, u.n2) - this.E(at.sp, at.n)) / QE;
        if (Ee <= dE) continue;
        const nu = (dE * QE) / H,
          f =
            u.A *
            ((2 * u.l2 + 1) / (2 * at.l + 1)) *
            ((EPS0 * S.l * C ** 3) / (2 * Math.PI * QE * QE * nu * nu)),
          g = Math.max(0.2, (Math.sqrt(3) / (2 * Math.PI)) * Math.log(Ee / dE));
        out.push({
          kind: "exc",
          n2: u.n2,
          l2: u.l2,
          sig:
            ((8 * Math.PI) / Math.sqrt(3)) *
            Math.PI *
            A0 *
            A0 *
            f *
            ((RY * RY) / (Ee * dE)) *
            g,
        }); // van Regemorter
      }
      return out;
    },
    /**
     * What a gas of these atoms gives off when electrons of V electronvolts cross
     * it: [wavelength, cross-section] for every line. Each atom is struck in its
     * ground state and falls by its own branching ratios.
     */
    struck(kinds, V) {
      const all = Object.values(kinds).reduce((a, b) => a + b, 0),
        lines = new Map();
      const add = (lam, sig) => {
        const key = lam.toPrecision(7);
        lines.set(key, (lines.get(key) ?? 0) + sig);
      };
      for (const [sp, count] of Object.entries(kinds)) {
        const fall = (n, l, sig) => {
          const D = this.downs(sp, n, l),
            tot = D.reduce((s, d) => s + d.A, 0);
          for (const d of D) {
            const part = (sig * d.A) / tot,
              dE = this.E(sp, n) - this.E(sp, d.n2);
            // a two-photon decay counts as two of half the energy
            if (d.two) add((2 * H * C) / dE, 2 * part);
            else add((H * C) / dE, part);
            fall(d.n2, d.l2, part);
          }
        };
        for (const x of this.channels({ sp, n: 1, l: 0 }, V))
          if (x.kind === "exc") fall(x.n2, x.l2, (x.sig * count) / all);
      }
      return [...lines].map(([k, sig]) => [+k, sig]);
    },
    // -------------------------------------------------- placing and stepping
    newAtom(sp, x, y) {
      const a = {
        sp,
        x,
        y,
        n: 1,
        l: 0,
        m: 0,
        ortho: sp === "Ps" && Math.random() < 0.75,
      };
      if (SPC[sp].caught ?? sp === "muH") {
        // a muon is caught high up (near n ≈ 14 in reality; n = 6 here) and cascades down, giving X-rays
        let r = Math.random() * 36;
        for (let l = 0; l < 6; l++)
          if ((r -= 2 * l + 1) <= 0) {
            a.n = 6;
            a.l = l;
            break;
          }
      }
      this.atoms.push(a);
      return a;
    },
    place(k, x, y, dx, dy, dragged) {
      const L = this.view,
        ang = dragged ? Math.atan2(dy, dx) : 0;
      if (SPC[k]) this.newAtom(k, x, y);
      else if (k === "bare") this.newAtom("H", x, y).n = 0;
      else if (k === "array")
        for (let i = 0; i < 6; i++)
          this.newAtom("H", x + (i - 2.5) * L * 0.12, y);
      else if (k === "laser")
        this.things.push({
          k,
          x,
          y,
          ang,
          sp: "H",
          lo: [1, 0],
          up: [2, 1],
          det: 0,
          lw: 1e6,
          I: 1e5,
          w: L * 0.3,
        });
      else if (k === "lamp") this.things.push({ k, x, y, T: 30000, W: 1 });
      else if (k === "gun")
        this.things.push({ k, x, y, ang, KE: 15, rate: 3e8, w: L * 0.3 });
      else if (k === "plates")
        this.things.push({ k, x, y, w: L * 0.4, h: L * 0.4, F: 5e7 });
      else if (k === "magnet")
        this.things.push({ k, x, y, w: L * 0.5, h: L * 0.5, B: 10 });
      else if (k === "spect")
        this.things.push({ k, x, y, auto: true, lo: 100e-9, hi: 700e-9 });
    },
    step(dt) {
      const T = dt * this.o.warp,
        t0 = performance.now(),
        sum = (R) => R.reduce((s, r) => s + r.rate, 0);
      let left = T;
      // in pieces short enough for some ten events each, so that all atoms go through time
      // together; when the time for this picture is gone the clock runs slower, and says so
      for (let piece = 0; left > 0; piece++) {
        if (piece && performance.now() - t0 > (SB.slice ?? 14)) break;
        if (piece > 5000) break;
        let top = 0;
        for (const g of this.things)
          if (g.k === "gun") top = Math.max(top, g.rate);
        for (const at of this.atoms) top = Math.max(top, sum(this.rates(at)));
        const h = Math.min(left, 10 / top);
        for (const g of this.things)
          if (g.k === "gun")
            for (let u = SB.expo() / g.rate; u < h; u += SB.expo() / g.rate)
              this.fire(g);
        for (const at of [...this.atoms])
          for (let rest = h; this.atoms.includes(at); ) {
            const R = this.rates(at),
              tot = sum(R);
            if (tot <= 0) break;
            const w = SB.expo() / tot;
            if (w > rest) break; // memoryless: the remainder starts afresh
            rest -= w;
            let r = Math.random() * tot;
            for (const e of R)
              if ((r -= e.rate) <= 0) {
                this.act(at, e);
                break;
              }
          }
        left -= h;
        this.t += h;
        // the eye cannot follow more than these
        if (this.flashes.length > 300)
          this.flashes.splice(0, this.flashes.length - 300);
      }
      if (T > 0) SB.kept(this, 1 - left / T);
      for (const f of this.flashes) f.t -= dt;
      this.flashes = this.flashes.filter((f) => f.t > 0);
      if (this.spec.length > 4000) this.spec.splice(0, this.spec.length - 4000);
    },
    // -------------------------------------------------- picking, editing, drawing
    pick(x, y, s) {
      let best = null,
        bd = 16 / s;
      for (const q of [...this.things, ...this.atoms]) {
        const d = Math.hypot(q.x - x, q.y - y);
        if (d < bd) [bd, best] = [d, q];
      }
      return best;
    },
    move(q, x, y) {
      q.x = x;
      q.y = y;
    },
    remove(q) {
      this.atoms = this.atoms.filter((a) => a !== q);
      this.things = this.things.filter((a) => a !== q);
    },
    lines(sp) {
      const out = [];
      for (let n = 1; n < NMAX; n++)
        for (let l = 0; l < n; l++)
          for (const u of this.ups(sp, n, l))
            if (u.n2 <= 4)
              out.push([
                `${n}${"spdf"[l]} → ${u.n2}${"spdf"[u.l2]}  ${(((H * C) / (this.E(sp, u.n2) - this.E(sp, n))) * 1e9).toFixed(3)} nm`,
                `${n},${l},${u.n2},${u.l2}`,
              ]);
      return out;
    },
    props(q) {
      if (SPC[q.sp] && q.n !== undefined)
        return [
          {
            label: "state",
            select: [
              ["0", "ionised (bare nucleus)"],
              ...Array.from({ length: NMAX }, (_, n) =>
                Array.from({ length: n + 1 }, (_, l) => [
                  `${n + 1},${l}`,
                  `${n + 1}${"spdfgh"[l]}`,
                ])
              ).flat(),
            ],
            get: () => (q.n ? `${q.n},${q.l}` : "0"),
            set: (v) => {
              if (v === "0") q.n = 0;
              else {
                const [n, l] = v.split(",").map(Number);
                this.setState(q, n, l, 0);
              }
            },
          },
          {
            label: "Excite it to n = 3",
            button: () => this.setState(q, 3, 1, 0),
          },
        ];
      if (q.k === "laser")
        return [
          {
            label: "atom it is tuned for",
            select: Object.entries(SPC).map(([k, v]) => [k, v.name]),
            get: () => q.sp,
            set: (v) => (q.sp = v),
          },
          {
            label: "line",
            select: this.lines(q.sp),
            get: () => `${q.lo[0]},${q.lo[1]},${q.up[0]},${q.up[1]}`,
            set: (v) => {
              const a = v.split(",").map(Number);
              q.lo = [a[0], a[1]];
              q.up = [a[2], a[3]];
            },
          },
          {
            label: "detuning",
            min: -5e9,
            max: 5e9,
            step: 1e6,
            get: () => q.det,
            set: (v) => (q.det = v),
            f: (v) => SB.si(v, "Hz"),
          },
          {
            label: "intensity",
            min: 1,
            max: 1e9,
            log: true,
            get: () => q.I,
            set: (v) => (q.I = v),
            f: (v) => SB.si(v, "W/m²"),
          },
          {
            label: "aim",
            min: -180,
            max: 180,
            step: 1,
            get: () => (q.ang * 180) / Math.PI,
            set: (v) => (q.ang = (v * Math.PI) / 180),
            f: (v) => v.toFixed(0) + "°",
          },
        ];
      if (q.k === "lamp")
        return [
          {
            label: "temperature",
            min: 1000,
            max: 1e6,
            log: true,
            get: () => q.T,
            set: (v) => (q.T = v),
            f: (v) => SB.si(v, "K"),
          },
          {
            label: "dilution (1 = surrounded by it)",
            min: 1e-6,
            max: 1,
            log: true,
            get: () => q.W,
            set: (v) => (q.W = v),
            f: (v) => fmtE(v, 1),
          },
        ];
      if (q.k === "gun")
        return [
          {
            label: "electron energy",
            min: 0.1,
            max: 1e5,
            log: true,
            get: () => q.KE,
            set: (v) => (q.KE = v),
            f: (v) => SB.si(v, "eV"),
          },
          {
            label: "electrons per second",
            min: 1e5,
            max: 1e12,
            log: true,
            get: () => q.rate,
            set: (v) => (q.rate = v),
            f: (v) => SB.si(v, "/s"),
          },
          {
            label: "aim",
            min: -180,
            max: 180,
            step: 1,
            get: () => (q.ang * 180) / Math.PI,
            set: (v) => (q.ang = (v * Math.PI) / 180),
            f: (v) => v.toFixed(0) + "°",
          },
        ];
      if (q.k === "plates")
        return [
          {
            label: "field",
            min: 1e5,
            max: 1e12,
            log: true,
            get: () => q.F,
            set: (v) => (q.F = v),
            f: (v) => SB.si(v, "V/m"),
          },
        ];
      if (q.k === "magnet")
        return [
          {
            label: "B",
            min: 0,
            max: 50,
            get: () => q.B,
            set: (v) => (q.B = v),
            f: (v) => SB.si(v, "T"),
          },
        ];
      if (q.k === "spect")
        return [
          {
            label: "range set by the lines it sees",
            check: true,
            get: () => q.auto,
            set: (v) => (q.auto = v),
          },
          {
            label: "from",
            min: 1e-12,
            max: 3e-6,
            log: true,
            get: () => q.lo,
            set: (v) => (q.lo = v),
            f: (v) => SB.si(v, "m"),
          },
          {
            label: "to",
            min: 1e-12,
            max: 3e-6,
            log: true,
            get: () => q.hi,
            set: (v) => (q.hi = v),
            f: (v) => SB.si(v, "m"),
          },
          { label: "Clear the spectrum", button: () => (this.spec = []) },
        ];
      return [];
    },
    cloudImg(n, l, m) {
      // |ψ|² on the y = 0 slice, drawn once per state and scaled for every atom in it
      this.cache ??= {};
      const key = `${n}${l}${m}`;
      if (this.cache[key]) return this.cache[key];
      const N = 72,
        R = 2.2 * n * n + 3,
        cv = document.createElement("canvas");
      cv.width = cv.height = N;
      const g = cv.getContext("2d"),
        im = g.createImageData(N, N),
        vals = [];
      let mx = 0;
      for (let j = 0; j < N; j++)
        for (let i = 0; i < N; i++) {
          const v =
            orbital(
              n,
              l,
              Math.abs(m),
              ((i + 0.5) / N - 0.5) * 2 * R,
              (0.5 - (j + 0.5) / N) * 2 * R,
              1
            ) ** 2;
          vals.push(v);
          mx = Math.max(mx, v);
        }
      vals.forEach((v, k) => {
        const a = Math.sqrt(v / mx);
        im.data[4 * k] = 49;
        im.data[4 * k + 1] = 130;
        im.data[4 * k + 2] = 206;
        im.data[4 * k + 3] = 255 * Math.min(1, a * 1.1);
      });
      g.putImageData(im, 0, 0);
      return (this.cache[key] = { cv, R });
    },
    fieldsOf() {
      const has = (k) => this.things.some((f) => f.k === k),
        L = [];
      if (has("plates"))
        L.push({
          name: "electric field E",
          col: FIELD_E,
          f: (x, y) => [0, this.fieldAt(x, y)[0]], // along m's axis, up
        });
      if (has("magnet"))
        L.push({
          name: "magnetic field B",
          col: FIELD_B,
          f: (x, y) => [0, this.fieldAt(x, y)[1]],
        });
      return L;
    },
    draw(c, W, H2, s) {
      const P = SB.P(W, H2, s);
      if (SB.scr) [W, H2] = SB.scr;
      for (const f of this.things) {
        const [x, y] = P(f.x, f.y),
          sel = f === this.sel;
        if (f.k === "plates" || f.k === "magnet") {
          const w = f.w * s,
            h = f.h * s;
          c.fillStyle =
            f.k === "plates" ? "rgba(214,158,46,.07)" : "rgba(49,130,206,.06)";
          c.fillRect(x - w / 2, y - h / 2, w, h);
          c.strokeStyle = sel ? "#3182ce" : "#cbd5e0";
          c.strokeRect(x - w / 2, y - h / 2, w, h);
          SB.text(
            c,
            f.k === "plates"
              ? `E = ${SB.si(f.F, "V/m")}`
              : `B = ${SB.si(f.B, "T")}`,
            x - w / 2 + 4,
            y - h / 2 + 14,
            "#4a5568",
            11
          );
        } else if (f.k === "laser") {
          const L = this.view * 3,
            ex = f.x + Math.cos(f.ang) * L,
            ey = f.y + Math.sin(f.ang) * L,
            lam = (H * C) / (this.E(f.sp, f.up[0]) - this.E(f.sp, f.lo[0]));
          c.strokeStyle = wavelengthColor(lam);
          c.globalAlpha *= 0.25;
          c.lineWidth = f.w * s;
          c.beginPath();
          c.moveTo(x, y);
          c.lineTo(...P(ex, ey));
          c.stroke();
          c.globalAlpha /= 0.25;
          c.fillStyle = sel ? "#3182ce" : "#2d3748";
          c.fillRect(x - 10, y - 7, 14, 14);
          SB.text(
            c,
            `laser ${(lam * 1e9).toFixed(3)} nm`,
            x - 10,
            y - 10,
            "#4a5568",
            11
          );
        } else if (f.k === "gun") {
          c.fillStyle = sel ? "#3182ce" : "#2d3748";
          c.fillRect(x - 10, y - 6, 14, 12);
          SB.text(c, `e⁻ ${SB.si(f.KE, "eV")}`, x - 10, y - 9, "#4a5568", 11);
        } else if (f.k === "lamp") {
          const g = c.createRadialGradient(x, y, 2, x, y, 26);
          g.addColorStop(0, "rgba(255,240,200,1)");
          g.addColorStop(1, "rgba(246,173,85,0)");
          c.fillStyle = g;
          c.beginPath();
          c.arc(x, y, 26, 0, 7);
          c.fill();
          SB.text(c, `lamp ${SB.si(f.T, "K")}`, x + 14, y - 12, "#975a16", 11);
        } else if (f.k === "spect") {
          c.fillStyle = sel ? "#3182ce" : "#4a5568";
          c.fillRect(x - 9, y - 9, 18, 18);
          SB.text(c, "spectrometer", x + 12, y + 4, "#4a5568", 11);
        }
      }
      for (const at of this.atoms) {
        const [x, y] = P(at.x, at.y),
          a = this.a(at.sp);
        if (at.n && this.o.cloud) {
          const { cv, R } = this.cloudImg(at.n, at.l, at.m),
            size = Math.max(18, 2 * R * a * s);
          // excited clouds grow as n²: past n = 3 they are drawn fainter so neighbours stay visible
          const ga = c.globalAlpha;
          c.globalAlpha = ga * (at.n <= 2 ? 1 : at.n === 3 ? 0.6 : 0.35);
          c.drawImage(cv, x - size / 2, y - size / 2, size, size);
          c.globalAlpha = ga;
        }
        c.fillStyle = SPC[at.sp].col;
        c.beginPath();
        c.arc(x, y, at.n ? 2.5 : 4, 0, 7);
        c.fill();
        if (at === this.sel) {
          c.strokeStyle = "#3182ce";
          c.beginPath();
          c.arc(x, y, 9, 0, 7);
          c.stroke();
        }
        SB.text(
          c,
          at.n
            ? `${at.n}${"spdfgh"[at.l]}${at.l ? ` m=${at.m}` : ""}`
            : at.sp === "H"
              ? "H⁺"
              : "bare",
          x + 6,
          y + 14,
          "#2d3748",
          10
        );
      }
      for (const f of this.flashes) {
        const [x, y] = P(f.x, f.y);
        c.globalAlpha = Math.min(1, f.t * 1.5);
        if (f.kind === "photon") {
          // a wavy arrow coloured by wavelength
          c.strokeStyle = wavelengthColor(f.lam);
          c.lineWidth = 1.6;
          c.beginPath();
          const L = 160 * (1 - f.t / 0.7) + 20,
            cs = Math.cos(f.ang),
            sn = Math.sin(f.ang);
          for (let u = 0; u <= L; u += 2) {
            const w = 4 * Math.sin(u / 4);
            c.lineTo(x + cs * u - sn * w, y - sn * u - cs * w);
          }
          c.stroke();
          SB.text(
            c,
            f.lam > 1e-9
              ? `${(f.lam * 1e9).toFixed(2)} nm`
              : `${SB.si((H * C) / f.lam / QE, "eV")}`,
            x + cs * L,
            y - sn * L,
            wavelengthColor(f.lam),
            10
          );
        } else if (f.kind === "e") {
          c.strokeStyle = "#2b6cb0";
          c.lineWidth = 1;
          c.beginPath();
          c.moveTo(x, y);
          c.lineTo(
            x + Math.cos(f.ang) * f.len * s,
            y - Math.sin(f.ang) * f.len * s
          );
          c.stroke();
        } else if (f.kind === "ion") {
          c.strokeStyle = "#dd6b20";
          c.beginPath();
          c.arc(x, y, 30 * (1 - f.t), 0, 7);
          c.stroke();
        }
        c.globalAlpha = 1;
      }
      const sp = this.things.find((f) => f.k === "spect");
      if (sp && this.spec.length) {
        // the spectrum: one tick per photon, on a log wavelength axis
        const lams = this.spec.map((x) => x.lam),
          lo = sp.auto ? Math.min(...lams) / 1.05 : sp.lo,
          hi = sp.auto ? Math.max(...lams) * 1.05 : sp.hi,
          x0 = 10,
          w = W - 20,
          y0 = H2 - 118,
          hh = 56,
          nb = 300,
          bins = new Array(nb).fill(0),
          seen = new Array(nb).fill(0);
        for (const l of lams) {
          const u = Math.log(l / lo) / Math.log(hi / lo);
          if (!(u >= 0 && u < 1)) continue;
          bins[Math.floor(u * nb)]++;
          seen[Math.floor(u * nb)] += l;
        }
        SB.paper(c, x0, y0 - 4, w, hh + 22);
        const m = Math.max(...bins);
        bins.forEach((b, i) => {
          if (!b) return;
          const l = lo * (hi / lo) ** ((i + 0.5) / nb);
          c.fillStyle = Look.own(wavelengthColor(l));
          c.fillRect(
            x0 + (i * w) / nb,
            y0 + hh - 4 - ((hh - 18) * b) / m,
            Math.max(1.5, w / nb),
            ((hh - 18) * b) / m
          );
        });
        const top = bins
          .map((b, i) => [b, i])
          .sort((a, b) => b[0] - a[0])
          .slice(0, 4);
        const said = [];
        for (const [b, i] of top)
          if (
            b &&
            !said.some((j) => Math.abs(j - i) * w < 80 * nb) &&
            said.push(i)
          )
            SB.note(
              c,
              // the photons' own wavelength, not the middle of the bar they fell in
              SB.si(seen[i] / b, "m", 6),
              x0 + (i * w) / nb,
              y0 + 12,
              SB.INK.text,
              12
            );
        SB.note(
          c,
          `${SB.si(lo, "m")}`,
          x0 + 6,
          y0 + hh + 13,
          SB.INK.number,
          12
        );
        SB.note(
          c,
          `${SB.si(hi, "m")}`,
          x0 + w - 6,
          y0 + hh + 13,
          SB.INK.number,
          12,
          "right"
        );
      }
    },
    eqs() {
      const has = (k) => this.things.some((f) => f.k === k),
        L = [
          [
            "Electron and nucleus (Schrödinger)",
            String.raw`\left(-\frac{\hbar^{2}}{2\mu}\nabla^{2}-\frac{Ze^{2}}{4\pi\varepsilon_{0}r}\right)\psi=E\,\psi,\qquad\mu=\frac{mM}{m+M}`,
          ],
          [
            "Its states and energies",
            String.raw`\psi_{n\ell m}=R_{n\ell}\left(r\right)Y_{\ell}^{m}\left(\theta,\varphi\right),\qquad E_{n}=-\frac{Z^{2}\alpha^{2}\mu c^{2}}{2n^{2}}`,
          ],
          [
            "Light given off in a fall",
            String.raw`\begin{aligned}\hbar\omega&=E_{n}-E_{n'}\\A&=\frac{4\alpha\omega^{3}}{3c^{2}}\frac{\max\left(\ell,\ell'\right)}{2\ell+1}\left|\int_{0}^{\infty}R_{n\ell}R_{n'\ell'}r^{3}\,dr\right|^{2}\end{aligned}`,
          ],
          [
            "When the next event comes",
            String.raw`P\left(t\right)=e^{-\Gamma t},\qquad\Gamma=\sum_{i}\Gamma_{i}`,
          ],
        ];
      if (has("laser"))
        L.push([
          "Absorbing laser light",
          String.raw`W=\frac{\sigma I}{h\nu},\qquad\sigma=\frac{\lambda^{2}}{8\pi}\frac{g_{u}}{g_{l}}A\,\frac{\Delta\nu/2\pi}{\left(\nu-\nu_{0}\right)^{2}+\left(\Delta\nu/2\right)^{2}}`,
        ]);
      if (has("lamp"))
        L.push([
          "Light of a hot lamp (Planck, Einstein)",
          String.raw`\bar{n}=\frac{w}{e^{h\nu/k_{B}T}-1},\qquad\Gamma_{\mathrm{up}}=\frac{g_{u}}{g_{l}}A\bar{n},\qquad\Gamma_{\mathrm{down}}=A\left(1+\bar{n}\right)`,
        ]);
      if (has("gun"))
        L.push(
          [
            "Struck by an electron: lifted (van Regemorter)",
            String.raw`\sigma=\frac{8\pi}{\sqrt{3}}\,\pi a_{0}^{2}\,\frac{R_{y}^{2}}{E\,\Delta E}\,f\,\bar{g}`,
          ],
          [
            "Struck by an electron: ionised (Lotz)",
            String.raw`\sigma=4.5\times10^{-18}\,\mathrm{m^{2}\,eV^{2}}\,\frac{\ln\left(E/I_{n}\right)}{E\,I_{n}}`,
          ],
          [
            "A bare nucleus catches an electron (Kramers)",
            String.raw`\sigma_{n}=2.105\times10^{-26}\,\mathrm{m^{2}}\,\frac{n\,I_{n}^{2}}{E\left(I_{n}+E\right)}`,
          ]
        );
      if (has("plates"))
        L.push([
          "Field that pulls the electron off",
          String.raw`F_{\mathrm{ion}}=\frac{Z^{3}}{16n^{4}}\left(\frac{\mu}{m_{e}}\right)^{2}F_{0},\qquad F_{0}=5.14\times10^{11}\,\mathrm{V/m}`,
        ]);
      if (has("magnet"))
        L.push([
          "Magnet splits the lines (Zeeman, spin left out)",
          String.raw`\Delta E=\mu_{B}B\,\Delta m,\qquad\mu_{B}=\frac{e\hbar}{2m}`,
        ]);
      return L;
    },
    readout() {
      let h = `<h3>Atoms and light, built by you</h3><table>
        <tr><td>atoms</td><td class="num">${this.atoms.length}</td></tr>
        <tr><td>time</td><td class="num">${SB.si(this.t, "s")}</td></tr>
        ${Object.entries(this.ev ?? {})
          .map(
            ([k, v]) =>
              `<tr><td>${{ photons: "photons given off", trapped: "photons caught by a neighbour", photo: "electrons freed by a neighbour's light", electrons: "electrons fired", exc: "excited by an electron", ion: "ionised by an electron", rec: "recombined", field: "torn off by the field", ann: "positronium annihilated", mudecay: "muons decayed" }[k] ?? k}</td><td class="num">${v}</td></tr>`
          )
          .join("")}</table>`;
      const at = this.atoms.includes(this.sel) ? this.sel : null;
      if (at && at.n) {
        const d = this.downs(at.sp, at.n, at.l),
          G = d.reduce((s, x) => s + x.A, 0),
          [F, B] = this.fieldAt(at.x, at.y),
          a = this.a(at.sp);
        h += `<h3>${SPC[at.sp].name}, ${at.n}${"spdfgh"[at.l]}</h3><table>
          <tr><td>energy $-\\frac{Z^{2}\\alpha^{2}\\mu c^{2}}{2n^{2}}$</td><td class="num">${(this.E(at.sp, at.n) / QE).toPrecision(10)} eV</td></tr>
          <tr><td>mean radius $\\frac{a}{2}\\left[3n^{2}-\\ell\\left(\\ell+1\\right)\\right]$</td><td class="num">${SB.si((a * (3 * at.n * at.n - at.l * (at.l + 1))) / 2, "m")}</td></tr>
          <tr><td>lifetime $\\frac{1}{\\sum A}$</td><td class="num">${G ? SB.si(1 / G, "s") : "stable"}</td></tr>
          ${d.map((x) => `<tr><td>→ ${x.n2}${"spdfgh"[x.l2]}${x.two ? " (two photons)" : `: ${(((H * C) / (this.E(at.sp, at.n) - this.E(at.sp, x.n2))) * 1e9).toFixed(4)} nm`}</td><td class="num">${fmtE(x.A, 4)} s⁻¹</td></tr>`).join("")}
          ${B ? `<tr><td>Zeeman: $\\mu_{B}B$ for each step in $m$</td><td class="num">${SB.si((((QE * HBAR) / (2 * SPC[at.sp].l)) * B) / QE, "eV")}</td></tr>` : ""}
          ${F ? `<tr><td>field needed to tear it off, $\\frac{Z^{3}}{16n^{4}}F_{0}$</td><td class="num">${SB.si((SPC[at.sp].Z ** 3 / (16 * at.n ** 4)) * FAU * (this.mu(at.sp) / ME) ** 2, "V/m")}</td></tr>` : ""}</table>`;
      }
      return (
        h +
        `<p class="note">Exact for one electron without spin: the fine structure and Lamb shift (about $10^{-5}$ of each line) are left out, so a magnet gives the normal Zeeman triplet. Electron collisions use standard approximate cross-sections (van Regemorter, Lotz, Kramers), good to tens of percent; everything else is exact rates drawn exactly. Atoms here are held still and apart; when clouds overlap they would bond, which is the next level down.</p>`
      );
    },
  };
  AT.presets = [
    [
      "Hydrogen glows in a hot lamp",
      () => {
        AT.clear();
        AT.o.warp = 2e-8;
        for (let i = 0; i < 6; i++)
          AT.newAtom(
            "H",
            ((i % 3) - 1) * 4.5e-10,
            (Math.floor(i / 3) - 0.5) * 5e-10
          );
        AT.things.push(
          { k: "lamp", x: -6.5e-10, y: 5.5e-10, T: 40000, W: 1 },
          { k: "spect", x: 6.5e-10, y: 5.5e-10, auto: true }
        );
      },
    ],
    [
      "A laser drives hydrogen's Lyman-α line",
      () => {
        AT.clear();
        AT.o.warp = 3e-9;
        for (let i = 0; i < 3; i++) AT.newAtom("H", (i - 1) * 4.5e-10, 0);
        AT.things.push(
          {
            k: "laser",
            x: -7e-10,
            y: 0,
            ang: 0,
            sp: "H",
            lo: [1, 0],
            up: [2, 1],
            det: 0,
            lw: 1e6,
            I: 1e5,
            w: 2e-10,
          },
          { k: "spect", x: 6.5e-10, y: 5.5e-10, auto: true }
        );
      },
    ],
    [
      "Electrons excite atoms (Franck–Hertz)",
      () => {
        AT.clear();
        AT.o.warp = 3e-9;
        for (let i = 0; i < 6; i++)
          AT.newAtom("H", (i - 2.5) * 2.2e-10, ((i % 2) - 0.5) * 2e-10);
        AT.things.push(
          { k: "gun", x: -7e-10, y: 0, ang: 0, KE: 12.5, rate: 3e9, w: 6e-10 },
          { k: "spect", x: 6.5e-10, y: 5.5e-10, auto: true }
        );
      },
    ],
    [
      "A magnet splits a line in three (Zeeman)",
      () => {
        AT.clear();
        AT.o.warp = 2e-8;
        for (let i = 0; i < 6; i++)
          AT.newAtom(
            "H",
            ((i % 3) - 1) * 4e-10,
            (Math.floor(i / 3) - 0.5) * 4e-10
          );
        AT.things.push(
          { k: "magnet", x: 0, y: 0, w: 1.4e-9, h: 1e-9, B: 20 },
          { k: "lamp", x: -6.5e-10, y: 6e-10, T: 40000, W: 1 },
          {
            k: "spect",
            x: 6.5e-10,
            y: 6e-10,
            auto: false,
            lo: 121.53e-9,
            hi: 121.6e-9,
          }
        );
      },
    ],
    [
      "Hydrogen and deuterium: the isotope shift",
      () => {
        AT.clear();
        AT.o.warp = 2e-8;
        for (let i = 0; i < 3; i++) {
          AT.newAtom("H", (i - 1) * 4.5e-10, 2.5e-10);
          AT.newAtom("D", (i - 1) * 4.5e-10, -2.5e-10);
        }
        AT.things.push(
          { k: "lamp", x: -6.5e-10, y: 6e-10, T: 40000, W: 1 },
          {
            k: "spect",
            x: 6.5e-10,
            y: 6e-10,
            auto: false,
            lo: 121.5e-9,
            hi: 121.6e-9,
          }
        );
      },
    ],
    [
      "A strong field tears off excited electrons",
      () => {
        AT.clear();
        AT.o.warp = 2e-8;
        for (let i = 0; i < 6; i++)
          AT.newAtom(
            "H",
            ((i % 3) - 1) * 4e-10,
            (Math.floor(i / 3) - 0.5) * 4e-10
          );
        AT.things.push(
          { k: "plates", x: 0, y: 0, w: 1.4e-9, h: 1e-9, F: 4e7 },
          { k: "gun", x: -7e-10, y: 0, ang: 0, KE: 13.4, rate: 2e9, w: 8e-10 }
        );
      },
    ],
    [
      "Positronium annihilates",
      () => {
        AT.clear();
        AT.o.warp = 1e-8;
        for (let i = 0; i < 8; i++)
          AT.newAtom(
            "Ps",
            ((i % 4) - 1.5) * 3.5e-10,
            (Math.floor(i / 4) - 0.5) * 4e-10
          );
        AT.things.push({ k: "spect", x: 6.5e-10, y: 6e-10, auto: true });
      },
    ],
    [
      "Muonic hydrogen gives X-rays",
      () => {
        AT.clear();
        AT.o.warp = 3e-11;
        AT.view = 1.6e-9;
        for (let i = 0; i < 8; i++)
          AT.newAtom(
            "muH",
            ((i % 4) - 1.5) * 3e-10,
            (Math.floor(i / 4) - 0.5) * 3e-10
          );
        AT.things.push({ k: "spect", x: 6.5e-10, y: 6e-10, auto: true });
      },
    ],
  ];
  /** a part's colour, for the list of parts */
  AT.look = (k) => SPC[k]?.col;
  SB.atom = AT;
})();
