/*
 * What passes between the engines of one scale (join.js puts them on one plane).
 *
 * Atoms. A solved molecule and an atom with one electron are bodies among the crowd: they are pushed by
 * its molecules and push back, on the crowd's clock. Moving a molecule as a whole changes nothing about
 * its electrons, so the solver need not know. Charges act on charges: the crowd's ions, the charges
 * solved on a molecule's atoms, bare protons and ions with one electron. The field of what stands near
 * can tear an electron off an excited atom.
 *
 * Nuclei. One clock for nuclei and particles, and Coulomb's force between every two charges.
 *
 * What one engine gives another is taken from the one and added to the other's books, so that each
 * engine's own check of its energy stays a check of its own steps.
 */
(() => {
  const BOHR = A0,
    KC = 138.935458, // e²/4πε₀, kJ/mol nm
    VNM = 96.4853321; // e × 1 V/nm, in kJ/mol/nm
  // Rappé's universal force field: distance of least energy (Å) and depth (kcal/mol), H to Kr
  const UFF =
    "2.886 .044 2.362 .056 2.451 .025 2.745 .085 4.083 .18 3.851 .105 3.66 .069 3.5 .06 3.364 .05 3.243 .042 2.983 .03 3.021 .111 4.499 .505 4.295 .402 4.147 .305 4.035 .274 3.947 .227 3.868 .185 3.812 .035 3.399 .238 3.295 .019 3.175 .017 3.144 .016 3.023 .015 2.961 .013 2.912 .013 2.872 .014 2.834 .015 3.495 .005 2.763 .124 4.383 .415 4.28 .379 4.23 .309 4.205 .291 4.189 .251 4.141 .22"
      .split(" ")
      .map(Number);
  /** an atom's size σ (nm) and depth ε (kJ/mol) as the crowd feels it */
  const lj = (Z) => {
    const i = 2 * (Math.min(Z, 36) - 1);
    return { s: (UFF[i] / 2 ** (1 / 6)) * 0.1, e: UFF[i + 1] * 4.184 };
  };

  // ------------------------------------------------------------------ nanometres
  /**
   * What is put down on top of others comes in softly: its push grows to its full size over a
   * picosecond, so that they move aside instead of being shot away. The work of that is the hand's.
   */
  const grown = (a, t) => {
    if (!(a.since <= t)) a.since = t;
    return Math.min(1, t - a.since);
  };
  /** a molecule of the solver as one body: where its atoms are around its middle, and how it moves */
  function ofMolecule(C, m, turn, t) {
    const c = C.centre(m),
      dot = (d, p) => d[0] * p[0] + d[1] * p[1] + d[2] * p[2],
      q = m.state === "blown" ? null : m.R?.q,
      g = {
        m: 0,
        x: c[0] * BOHR * 1e9,
        y: c[1] * BOHR * 1e9,
        vx: 0,
        vy: 0,
        r: 0,
        q: 0,
        // bare charges flying apart run a thousand times faster than the crowd: only their push is felt
        free: m.state !== "blown" && !m.atoms.includes(C.held),
      };
    g.sites = m.atoms.map((a, i) => {
      const w = grown(a, t);
      const M = SB.chemMass[a.Z - 1],
        d = [a.x - c[0], a.y - c[1], a.z - c[2]],
        [dx, dy, z] = turn.map((p) => dot(d, p) * BOHR * 1e9),
        s = {
          dx,
          dy,
          z,
          ...lj(a.Z),
          // a lone atom is neutral to the last digit
          q: q ? (m.atoms.length > 1 ? (q[i] ?? 0) : 0) : (a.Q ?? 0),
        };
      s.grow = w;
      s.q *= w;
      g.m += M;
      g.vx += M * (a.V?.[0] ?? 0);
      g.vy += M * (a.V?.[1] ?? 0);
      g.r = Math.max(g.r, Math.hypot(dx, dy, z) + s.s / 2);
      g.q += s.q;
      return s;
    });
    g.vx /= g.m;
    g.vy /= g.m;
    if (!g.free) g.vx = g.vy = 0;
    g.back = (x, y, V) => {
      for (const a of m.atoms) {
        a.x += x / BOHR / 1e9;
        a.y += y / BOHR / 1e9;
        a.sx += x / BOHR / 1e9;
        a.sy += y / BOHR / 1e9;
        a.V = V;
      }
      // the way to rest is learned from places: they moved with the whole
      m.bfgs?.x?.forEach((_, i, X) => {
        if (i % 3 === 0) X[i] += x / BOHR / 1e9;
        if (i % 3 === 1) X[i] += y / BOHR / 1e9;
      });
    };
    return g;
  }
  /** an atom with one electron as a body; null for what is no atom to a molecule (a positron, a muon's tiny atom) */
  function ofAtom(a, t) {
    const S = SB.oneElectron[a.sp];
    if (!S || S.M < 1000 * ME || S.l !== ME) return null;
    const Z = S.Z,
      w = grown(a, t),
      q = (a.n ? Z - 1 : Z) * w,
      g = {
        m: (S.M + (a.n ? S.l : 0)) / U,
        x: a.x * 1e9,
        y: a.y * 1e9,
        vx: a.V?.[0] ?? 0,
        vy: a.V?.[1] ?? 0,
        q,
        free: true,
        sites: [{ dx: 0, dy: 0, z: 0, ...lj(Z), q }],
      };
    g.sites[0].grow = w;
    g.r = g.sites[0].s / 2;
    g.back = (x, y, V) => {
      a.x += x * 1e-9;
      a.y += y * 1e-9;
      a.V = V;
    };
    return g;
  }
  const sign = (G, Z) =>
    G.map((g) =>
      [
        g.free,
        ...[g.x, g.y, g.vx, g.vy].map((v) => v.toFixed(7)),
        ...g.sites.map((q) =>
          [q.dx, q.dy, q.z, q.q, q.grow ?? 1].map((v) => v.toFixed(6))
        ),
      ].join()
    ).join(";") + JSON.stringify(Z);

  /** the particle on its line as the others feel it: its charge spread as |ψ|², held to the line */
  function ofWave(J) {
    const e = J.by.bond,
      B = e.E,
      q = B.charge(),
      S = 32;
    if (!q || !B.re) return null;
    const n = B.re.length / S,
      sites = [];
    for (let i = 0; i < S; i++) {
      let p = 0;
      for (let j = i * n; j < (i + 1) * n; j++)
        p += B.re[j] ** 2 + B.im[j] ** 2;
      p *= B.dx * q;
      if (Math.abs(p) > 1e-4)
        sites.push({
          dx: (B.x[0] + (i + 0.5) * n * B.dx) * BOHR * 1e9,
          dy: 0,
          z: 0,
          s: 0,
          e: 0,
          q: p,
          soft: 2 * (BOHR * 1e9) ** 2,
        });
    }
    return {
      m: 1,
      x: e.at[0] * 1e9,
      y: e.at[1] * 1e9,
      vx: 0,
      vy: 0,
      r: 0,
      q: 0,
      free: false,
      wave: true,
      sites,
      back() {},
    };
  }
  /** every charge of the plane but the quantum particle's: where (nm), how much, whose; er: how much water weakens it */
  function sources(J) {
    const M = J.by.molecules.E,
      on = J.on.includes(J.by.molecules),
      er = on && M.o.implicit ? 78.4 : 1,
      all = [];
    if (on)
      for (const p of M.a) {
        const q = SB.crowdKinds[p.t].q || (p.ion ? 1 : 0);
        if (q) all.push([p.x, p.y, 0, q]);
      }
    for (const g of J.bodies)
      if (!g.wave)
        for (const s of g.sites)
          if (s.q) all.push([g.x + s.dx, g.y + s.dy, s.z, s.q, g]);
    return { all, er };
  }
  /** the push of every charge near a one-electron atom, V/m: enough of it frees the electron */
  function fieldNear(J) {
    const { all, er } = sources(J),
      K = ((KC / VNM) * 1e9) / er;
    J.bodies.forEach((g) => {
      if (!g.atom) return;
      let ex = 0,
        ey = 0;
      for (const [x, y, z, q, of] of all) {
        if (of === g) continue;
        const dx = g.x - x,
          dy = g.y - y,
          r2 = dx * dx + dy * dy + z * z,
          k = (K * q) / (r2 * Math.sqrt(r2) || Infinity);
        ex += k * dx;
        ey += k * dy;
      }
      if (ex || ey) g.atom.near = [ex, ey];
      else delete g.atom.near;
    });
  }

  const atoms = {
    before(J) {
      const { molecules, chem, atom, bond } = J.by,
        M = molecules.E,
        C = chem.E,
        A = atom.E,
        crowd = J.on.includes(molecules),
        G = [];
      if (J.on.includes(chem)) {
        if (J.on.includes(atom)) this.join(J, C, A);
        // two that drifted together are one problem for the solver from here on
        if (
          crowd &&
          C.mols.length > 1 &&
          !C.held &&
          (J.beat = (J.beat ?? 0) + 1) % 5 === 0
        )
          C.regroup();
        const turn = C.turn();
        for (const m of C.mols)
          if (m.atoms.length) G.push(ofMolecule(C, m, turn, M.t));
      }
      if (J.on.includes(atom))
        for (const a of A.atoms) {
          const g = ofAtom(a, M.t);
          if (g) G.push(Object.assign(g, { atom: a }));
          else delete a.near;
        }
      if (J.on.includes(bond)) {
        const w = ofWave(J);
        if (w) G.push(w);
      }
      J.bodies = G;
      if (crowd) {
        const Z = J.on.includes(atom)
            ? A.things
                .filter((f) => f.k === "plates")
                .map((f) => ({
                  x: f.x * 1e9,
                  y: f.y * 1e9,
                  w: f.w * 1e9,
                  h: f.h * 1e9,
                  E: f.F * 1e-9,
                }))
            : [],
          is = sign(G, Z);
        // the same bodies, where the last step left them: nothing to work out again
        if (M.guests && is === J.bodiesWere) {
          M.guests.forEach((g, i) =>
            Object.assign(g, { back: G[i].back, atom: G[i].atom })
          );
          J.bodies = M.guests;
        } else {
          const had = M.E0 != null && M.U !== undefined ? M.energy() : null;
          M.guests = G;
          M.zones = Z;
          M.forces();
          // what a hand, the solver or a new neighbour did is counted from here
          if (had !== null && !J.opened) M.E0 += M.energy() - had;
          J.opened = false;
        }
        for (const g of J.bodies) [g.x0, g.y0] = [g.x, g.y];
      }
      if (J.on.includes(atom)) fieldNear(J);
      if (J.on.includes(bond)) {
        const { all, er } = sources(J),
          a = BOHR * 1e9;
        bond.E.beside(
          all.map(([x, y, z, q]) => [
            (x - bond.at[0] * 1e9) / a,
            (y - bond.at[1] * 1e9) / a,
            z / a,
            q / er,
          ])
        );
      }
    },
    after(J) {
      if (!J.on.includes(J.by.molecules)) return;
      const G = J.by.molecules.E.guests ?? [];
      for (const g of G)
        if (g.free) {
          g.back(g.x - g.x0, g.y - g.y0, [g.vx, g.vy]);
          [g.x0, g.y0] = [g.x, g.y];
        }
      J.bodiesWere = sign(G, J.by.molecules.E.zones);
    },
    /** a hydrogen atom at rest within a bond's reach of a solved atom bonds: its electron is solved with theirs */
    join(J, C, A) {
      for (const a of [...A.atoms]) {
        if (a.sp !== "H") continue;
        const x = a.x / BOHR,
          y = a.y / BOHR,
          near = C.atoms.some(
            (b) => Math.hypot(b.x - x, b.y - y, b.z) < C.reach(1, b.Z)
          );
        if (!near) a.stay = false;
        if (!near || a.stay || a.n !== 1 || C.held) continue;
        const b = C.place("H", a.x, a.y);
        if (typeof b === "string") continue;
        b.V = a.V;
        b.since = a.since;
        A.remove(a);
        if (J.sel === a) J.sel = null;
      }
    },
  };

  // ------------------------------------------------------------------ femtometres
  const FMC = 3.33564095198e-24, // one fm/c in seconds
    KE2 = 1.43996448; // e²/4πε₀, MeV fm
  /** every charge of the plane: q, where, how fast, and how to push it (MeV/c) */
  function charges(J) {
    const N = J.by.nucleus.E,
      K = J.by.quark.E,
      out = [];
    if (J.on.includes(J.by.nucleus))
      for (const p of N.b)
        if (p.Z)
          out.push({
            of: "N",
            p,
            q: p.Z,
            R: p.R ?? 1,
            x: p.x,
            y: p.y,
            fix: !!p.held,
            k: 1,
            E: N.En(p),
          });
    if (J.on.includes(J.by.quark)) {
      for (const p of K.p)
        if (p.q && !p.open)
          out.push({
            of: "K",
            p,
            q: p.q,
            R: p.in ? 0.84 : 0,
            x: p.x,
            y: p.y,
            fix: K.pull?.p === p,
            k: 1e-3,
            E: 1e3 * Math.hypot(p.m, p.px, p.py),
          });
      // a tube's two ends move as one: what pushes them pushes the whole
      for (const s of K.s) {
        const q = s.q.reduce((t, e) => t + K.endCharge(e), 0);
        if (Math.abs(q) > 1e-9)
          out.push({
            of: "K",
            p: s,
            q,
            R: 0.84,
            x: s.x,
            y: s.y,
            k: 1e-3,
            E: 1e3 * Math.hypot(s.M, s.px, s.py),
          });
      }
    }
    return out;
  }
  /** Coulomb between two even balls of charge, taken as a point and a ball of radius R: finite everywhere */
  const pull = (a, b) => {
    const r = Math.hypot(a.x - b.x, a.y - b.y),
      R = Math.max(a.R, b.R, 0.2),
      k = KE2 * a.q * b.q;
    return r > R
      ? { U: k / r, f: k / (r * r * r) }
      : { U: (k * (3 - (r / R) ** 2)) / (2 * R), f: k / (R * R * R) };
  };
  const nuclei = {
    /** those pairs that no engine works out by itself: two nuclei are nucleus.js's own */
    pairs(J, f) {
      const Q = charges(J);
      for (let i = 0; i < Q.length; i++)
        for (let j = i + 1; j < Q.length; j++)
          if (Q[i].of === "K" || Q[j].of === "K")
            f(Q[i], Q[j], pull(Q[i], Q[j]));
    },
    U(J) {
      let U = 0;
      this.pairs(J, (a, b, w) => (U += w.U));
      return U; // MeV
    },
    kick(J, h) {
      const N = J.by.nucleus.E,
        K = J.by.quark.E,
        [n, k] = [this.kin(N, "b"), K.energy()];
      this.pairs(J, (a, b, w) => {
        const x = w.f * (a.x - b.x) * h,
          y = w.f * (a.y - b.y) * h;
        if (!a.fix) {
          a.p.px += x * a.k;
          a.p.py += y * a.k;
        }
        if (!b.fix) {
          b.p.px -= x * b.k;
          b.p.py -= y * b.k;
        }
      });
      const dn = this.kin(N, "b") - n,
        dk = K.energy() - k;
      if (N.E0 != null) N.E0 += dn;
      K.E0 += dk;
      return dn + 1e3 * dk;
    },
    kin: (N) => N.b.reduce((s, p) => s + N.En(p), 0),
    fastest(J) {
      let v = 0;
      for (const p of J.by.nucleus.E.b)
        v = Math.max(v, Math.hypot(p.px, p.py) / J.by.nucleus.E.En(p));
      for (const p of J.by.quark.E.p)
        v = Math.max(v, Math.hypot(p.px, p.py) / Math.hypot(p.m, p.px, p.py));
      return v;
    },
    /** fm/c a second for both: the clock follows the fastest, as the nuclei's own does */
    rate(J) {
      const N = J.by.nucleus.E,
        K = J.by.quark.E;
      let r = N.o.warp / FMC;
      if (N.o.auto) {
        const v = this.fastest(J);
        r = v > 1e-9 ? (0.2 * J.view * 1e15) / v : K.o.rate;
      }
      // a stretched tube has its own quick motion, which must be followed
      return K.s.length || K.pull ? Math.min(r, 10) : r;
    },
    step(J, dt) {
      const N = J.by.nucleus.E,
        K = J.by.quark.E,
        both = J.on.includes(J.by.nucleus) && J.on.includes(J.by.quark),
        r = both ? this.rate(J) : K.o.rate;
      N.shared = both ? r * FMC : 0;
      K.shared = both ? r : 0;
      let T = dt * r;
      const asked = T;
      if (!T) return void J.on.forEach((e) => e.E.step(dt));
      // between two pushes nothing crosses a tenth of the way to a neighbour, nor is thrown that far by it
      let most = Infinity;
      this.pairs(J, (a, b) => {
        if (a.fix && b.fix) return;
        const r = Math.max(Math.hypot(a.x - b.x, a.y - b.y), a.R, b.R, 0.2),
          m = 1 / ((a.fix ? 0 : 1 / a.E) + (b.fix ? 0 : 1 / b.E));
        most = Math.min(
          most,
          (0.1 * r) / (this.fastest(J) + 1e-12),
          0.1 * Math.sqrt((r * r * r * m) / (KE2 * Math.abs(a.q * b.q)))
        );
      });
      const n = Math.min(16, Math.max(1, Math.ceil(T / most))),
        slice = SB.slice;
      if (T / n > most) {
        // sixteen are not enough: the clock runs slower, and says so
        dt *= (n * most) / T;
        T = n * most;
      }
      SB.slice = slice / n;
      for (let i = 0; i < n; i++) {
        this.kick(J, T / n / 2);
        let t = T / n;
        if (both) {
          // the nuclei may have had no time for all of it: the others then wait for them
          N.step(dt / n);
          t = Math.min(t, N.ran);
          K.step(t / r);
        } else J.on.forEach((e) => e.E.step(dt / n));
        this.kick(J, t - T / n / 2);
      }
      SB.slice = slice;
      if (T < asked) for (const e of J.on) SB.kept(e.E, T / asked);
    },
  };

  SB.cross = { atoms, nuclei, lj };
})();
