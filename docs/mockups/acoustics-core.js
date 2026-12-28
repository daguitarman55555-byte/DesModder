/*
 * What things sound like, from what they are: shape, size, stiffness, density, inner loss, warmth, and
 * how hard they meet. Only formulas here, no sound card, so that Node can check them (check-acoustics.mjs).
 *
 * - A solid rings at its own tones, found by Rayleigh and Ritz from its shape (`ritz`); a long thin
 *   one bends as a bar (`slender`).
 * - How much of each tone is woken hangs on where it is hit and on how long the two touch: Hertz's
 *   τ = 2.87·(m²/(R·E*²·v))^⅕. Tones much faster than 1/τ are not woken. So a harder hit is brighter.
 * - The tones die as e^(−πfηt), η being what the material loses in itself, what holds it takes, and what
 *   leaves as sound.
 * - Sound falls as 1/r, comes r/c late, and is shifted by c/(c+v) from what moves away at v.
 *   Thin air carries less: a source's pressure goes as the density of the air around it.
 * - A closed wall lets through 1/√(1+(ωm″/2ρ₀c)²) of the pressure, m″ its weight for each m².
 */
const Acoustics = (() => {
  const { PI, sqrt, abs, min, max, cos, cbrt, exp, hypot } = Math,
    ROOM = 293.15,
    PLASTIC = "Plastics and rubber",
    AIR = 101325,
    RHO = 1.204;

  // E in GPa, ν, ρ in kg/m³, for pages without the big table; and one that nothing is said about
  const FEW = {
    steel: [200, 0.29, 7850],
    iron: [110, 0.26, 7200],
    aluminium: [69, 0.33, 2700],
    brass: [100, 0.34, 8500],
    bronze: [110, 0.34, 8800],
    copper: [120, 0.34, 8960],
    titanium: [114, 0.34, 4510],
    plastic: [2.3, 0.37, 1050],
    nylon: [2.7, 0.39, 1140],
    acrylic: [3.1, 0.37, 1180],
    wood: [11, 0.35, 650],
    rubber: [0.003, 0.499, 1150],
    glass: [70, 0.22, 2500],
    concrete: [30, 0.2, 2400],
    unsaid: [3, 0.37, 1200],
  };
  /**
   * The share of its energy that a tone loses in each radian, in units of 10⁻⁴, at 20 °C. Handbooks
   * (Ashby's charts, Cremer & Heckl, Bucur for wood) give ranges of a factor of three to ten: these are
   * middles. A plastic that is not named follows Ashby's line η = 0.04/E (GPa).
   */
  // prettier-ignore
  const LOSS = {
    glass: 9, tempered: 9, silica: 1, pyrex: 5, crystal: 6, porcelain: 25, alumina: 3, brick: 100, zirconia: 8,
    sic: 3, si3n4: 3, b4c: 4, wc: 8, mgo: 6, batio: 60, ferrite: 15, ndfeb: 20, smco: 20, alnico: 15, hexa: 15,
    magnetite: 60, graphite: 60, ice: 100, Si: 1, Ge: 1, gaas: 1, diamond: 1, quartz: 1, sapphire: 1, salt: 10,
    fluorite: 5, calcite: 10, granite: 70, concrete: 100, marble: 30, limestone: 60, sandstone: 120, basalt: 40,
    obsidian: 12, slate: 50, oak: 90, pine: 80, wood: 90, balsa: 160, ebony: 60, bamboo: 80, cork: 1500, bone: 200,
    enamel: 60, wax: 1500, rubber: 1500, silicone: 1200, foam: 2500, epoxy: 200, kevlar: 170, cfrp: 40, unsaid: 200,
    // metals whose own way of losing it is known: flakes, twins that shift, domains, creep
    castiron: 80, nitinol: 120, bronze: 4, brass: 6, al6061: 2, dural: 2, ti64: 3, aluminium: 2, inox: 4, hard: 2,
    maraging: 2, becu: 3, solder: 250, pewter: 120, inconel: 4, Mg: 40, Pb: 200, Sn: 60, Fe: 12, Ni: 25,
  };
  /** a metal loses more the nearer it is to melting: a rule of thumb through W, steel, Cu and Pb */
  const warm = (T, Tm) => exp(15 * max(0, min(0.9, T / Tm) - 0.2));
  function loss(key, m, T = ROOM) {
    let eta = LOSS[key];
    if (eta === undefined)
      eta = m.metal ? 2 * warm(ROOM, m.Tm ?? 1500) : m.grp === PLASTIC ? 400 / m.E : 60; // prettier-ignore
    if (m.metal && T !== ROOM)
      eta *= warm(T, m.Tm ?? 1500) / warm(ROOM, m.Tm ?? 1500);
    return max(1e-4, min(0.4, eta * 1e-4));
  }
  // how far apart the bumps of a surface as it is sold are, m
  const grain = (key, m) =>
    /glass|silica|pyrex|tempered|crystal|obsidian|diamond|sapphire|quartz|Si|Ge/.test(key) // prettier-ignore
      ? 1.5e-4
      : /concrete|brick|stone|granite|cork|basalt|slate/.test(key)
        ? 2e-3
        : /oak|pine|wood|balsa|ebony|bamboo|bone/.test(key)
          ? 9e-4
          : m.metal
            ? 3e-4
            : 6e-4;
  /** what a material is for the ear: a row of the big table with its key, a name, or nothing; T in K */
  function stuff(x, key = "", T = ROOM) {
    if (x && typeof x === "object") {
      const { kind, name, rho } = x;
      if (kind === "gas" || kind === "liquid" || !(x.E > 0))
        return { name: name ?? "gas", key, kind, soft: true, E: kind === "liquid" ? 2e6 : 1e5, nu: 0.3, rho: rho ?? 1.2, eta: 0.4, grain: 1e-3 }; // prettier-ignore
      const metal = kind === "metal" || kind === "alloy",
        Tm = x.Tm ?? 1500;
      return {
        name,
        key,
        metal,
        // stiffness falls by about half on the way to melting
        E: (x.E * 1e9 * (1 - 0.5 * min(1, T / Tm))) / (1 - 0.5 * min(1, ROOM / Tm)), // prettier-ignore
        nu: min(0.499, x.nu ?? 0.3),
        rho,
        eta: loss(key, { E: x.E, metal, Tm, grp: x.grp }, T),
        grain: grain(key, { metal }),
        wood: /oak|pine|balsa|ebony|bamboo/.test(key),
      };
    }
    key = FEW[x] ? x : "unsaid";
    const [E, nu, rho] = FEW[key],
      metal = E > 60 && key !== "glass";
    return { name: key, key, metal, E: E * 1e9, nu, rho, eta: loss(key, { E, metal, Tm: 1500, grp: PLASTIC }), grain: grain(key, { metal }), wood: key === "wood" }; // prettier-ignore
  }
  /** the word for it: what the captions say */
  const word = (m) =>
    m.soft
      ? m.kind === "liquid"
        ? "Splash"
        : "Puff"
      : m.name[0].toUpperCase() + m.name.slice(1);

  // ---------------------------------------------------------------- the tones of a solid
  /**
   * How a free solid shakes, by Rayleigh and Ritz: its motion is written in powers of x, y, z, and the
   * least energy for its motion gives the tones (Visscher 1991, as in resonant ultrasound). One method
   * for a ball, a block and a cylinder, solid or hollow: only ∫xᵖyᑫzʳ over the body differs.
   *
   * kind: ball, block, rod (its axis along z); size: half of it along x, y, z; hollow: inner over outer.
   * Gives { L, modes: [{ k: ωL/c_t, at: how much the surface moves, squared, where it is hit }] }.
   */
  const POWER = 8,
    dfact = (n) => (n <= 0 ? 1 : n * dfact(n - 2)),
    /** where a side is hit: on the face across x, y or z, at these parts of its half sizes */
    SPOTS = [[0.13, 0.3], [-0.52, 0.61], [0.77, -0.2], [0.93, 0.85]]; // prettier-ignore
  function moment(kind, h, p, q, r) {
    if (p % 2 || q % 2 || r % 2) return 0;
    if (kind === "ball")
      return (4 * PI * dfact(p - 1) * dfact(q - 1) * dfact(r - 1) * (1 - h ** (p + q + r + 3))) / dfact(p + q + r + 3); // prettier-ignore
    if (kind === "rod")
      return (((2 * PI * dfact(p - 1) * dfact(q - 1)) / dfact(p + q + 2)) * (1 - h ** (p + q + 2)) * 2) / (r + 1); // prettier-ignore
    return 8 / ((p + 1) * (q + 1) * (r + 1));
  }
  /**
   * The eigenvalues and vectors (in rows) of a symmetric matrix: Householder's mirrors to three
   * diagonals, then QL with shifts (EISPACK's tred2 and tql2). It works on rows, which lie together.
   */
  function eigen(V, n) {
    const d = Float64Array.from(V[n - 1]),
      e = new Float64Array(n);
    // V is symmetric: V[j][i] of the original is V[i][j] here, so that every inner loop runs along a row
    for (let i = n - 1; i > 0; i--) {
      let scale = 0,
        h = 0;
      for (let k = 0; k < i; k++) scale += abs(d[k]);
      if (scale === 0) {
        e[i] = d[i - 1];
        for (let j = 0; j < i; j++) {
          d[j] = V[j][i - 1];
          V[j][i] = V[i][j] = 0;
        }
      } else {
        for (let k = 0; k < i; k++) {
          d[k] /= scale;
          h += d[k] * d[k];
        }
        let f = d[i - 1],
          g = f > 0 ? -sqrt(h) : sqrt(h);
        e[i] = scale * g;
        h -= f * g;
        d[i - 1] = f - g;
        for (let j = 0; j < i; j++) e[j] = 0;
        for (let j = 0; j < i; j++) {
          const R = V[j];
          f = d[j];
          V[i][j] = f;
          g = e[j] + R[j] * f;
          for (let k = j + 1; k < i; k++) {
            g += R[k] * d[k];
            e[k] += R[k] * f;
          }
          e[j] = g;
        }
        f = 0;
        for (let j = 0; j < i; j++) {
          e[j] /= h;
          f += e[j] * d[j];
        }
        const hh = f / (h + h);
        for (let j = 0; j < i; j++) e[j] -= hh * d[j];
        for (let j = 0; j < i; j++) {
          const R = V[j];
          f = d[j];
          g = e[j];
          for (let k = j; k < i; k++) R[k] -= f * e[k] + g * d[k];
          d[j] = R[i - 1];
          R[i] = 0;
        }
      }
      d[i] = h;
    }
    for (let i = 0; i < n - 1; i++) {
      V[i][n - 1] = V[i][i];
      V[i][i] = 1;
      const h = d[i + 1],
        U = V[i + 1];
      if (h !== 0) {
        for (let k = 0; k <= i; k++) d[k] = U[k] / h;
        for (let j = 0; j <= i; j++) {
          const R = V[j];
          let g = 0;
          for (let k = 0; k <= i; k++) g += U[k] * R[k];
          for (let k = 0; k <= i; k++) R[k] -= g * d[k];
        }
      }
      for (let k = 0; k <= i; k++) U[k] = 0;
    }
    for (let j = 0; j < n; j++) {
      d[j] = V[j][n - 1];
      V[j][n - 1] = 0;
    }
    V[n - 1][n - 1] = 1;
    for (let i = 1; i < n; i++) e[i - 1] = e[i];
    e[n - 1] = 0;
    let f = 0,
      top = 0;
    for (let l = 0; l < n; l++) {
      top = max(top, abs(d[l]) + abs(e[l]));
      let m = l;
      while (m < n - 1 && abs(e[m]) > 2.3e-16 * top) m++;
      if (m > l)
        for (let turn = 0; turn < 60; turn++) {
          let g = d[l],
            p = (d[l + 1] - g) / (2 * e[l]),
            r = p < 0 ? -hypot(p, 1) : hypot(p, 1);
          d[l] = e[l] / (p + r);
          d[l + 1] = e[l] * (p + r);
          const dl1 = d[l + 1];
          let h = g - d[l];
          for (let i = l + 2; i < n; i++) d[i] -= h;
          f += h;
          p = d[m];
          let c = 1,
            c2 = 1,
            c3 = 1,
            s = 0,
            s2 = 0;
          const el1 = e[l + 1];
          for (let i = m - 1; i >= l; i--) {
            c3 = c2;
            c2 = c;
            s2 = s;
            g = c * e[i];
            h = c * p;
            r = hypot(p, e[i]);
            e[i + 1] = s * r;
            s = e[i] / r;
            c = p / r;
            p = c * d[i] - s * g;
            d[i + 1] = h + s * (c * g + s * d[i]);
            const A = V[i],
              B = V[i + 1];
            for (let k = 0; k < n; k++) {
              const x = B[k];
              B[k] = s * A[k] + c * x;
              A[k] = c * A[k] - s * x;
            }
          }
          p = (-s * s2 * c3 * el1 * e[l]) / dl1;
          e[l] = s * p;
          d[l] = c * p;
          if (abs(e[l]) <= 2.3e-16 * top) break;
        }
      d[l] += f;
      e[l] = 0;
    }
    return { val: [...d], vec: V };
  }
  function ritz({ kind, size, hollow = 0 }, nu, most = 28) {
    const L = max(...size),
      s = size.map((x) => x / L),
      lam = (2 * nu) / (1 - 2 * nu),
      W = 2 * POWER + 2,
      // every integral that is asked for, once
      all = Float64Array.from({ length: W ** 3 }, (_, i) =>
        moment(
          kind,
          hollow,
          i % W,
          Math.floor(i / W) % W,
          Math.floor(i / W / W)
        )
      ),
      I = (p, q, r) => all[p + W * (q + W * r)],
      V0 = I(0, 0, 0),
      found = [];
    // the powers fall into eight families by what is even and what is odd: each is solved by itself
    for (let fam = 0; fam < 8; fam++) {
      const f = [];
      for (let i = 0; i < 3; i++) {
        const odd = [0, 1, 2].map((a) => ((fam >> a) & 1) ^ +(a === i));
        for (let l = odd[0]; l <= POWER; l += 2)
          for (let m = odd[1]; l + m <= POWER; m += 2)
            for (let n = odd[2]; l + m + n <= POWER; n += 2) f.push({ i, p: [l, m, n] }); // prettier-ignore
      }
      const n = f.length,
        /** ∫ ∂ₐφ ∂_bφ′, or ∫ φφ′ without a and b */
        inner = (x, y, a = -1, b = -1) => {
          if (a < 0) return I(x[0] + y[0], x[1] + y[1], x[2] + y[2]);
          const c = (x[a] / s[a]) * (y[b] / s[b]);
          if (!c) return 0;
          return c * I(x[0] + y[0] - (a === 0) - (b === 0), x[1] + y[1] - (a === 1) - (b === 1), x[2] + y[2] - (a === 2) - (b === 2)); // prettier-ignore
        },
        one = f.map((g) => 1 / sqrt(inner(g.p, g.p))),
        M = [],
        K = [];
      for (let x = 0; x < n; x++) {
        M.push(new Float64Array(n));
        K.push(new Float64Array(n));
        for (let y = 0; y <= x; y++) {
          const { i, p } = f[x],
            { i: k, p: q } = f[y],
            c = one[x] * one[y];
          if (i === k) M[x][y] = c * inner(p, q);
          let e = lam * inner(p, q, i, k) + inner(p, q, k, i);
          if (i === k) for (let l = 0; l < 3; l++) e += inner(p, q, l, l);
          K[x][y] = c * e;
        }
      }
      // M = LLᵀ, then the plain problem of L⁻¹KL⁻ᵀ
      for (let j = 0; j < n; j++)
        for (let i = j; i < n; i++) {
          const R = M[i],
            Q = M[j];
          let v = R[j];
          for (let k = 0; k < j; k++) v -= R[k] * Q[k];
          M[i][j] = i === j ? sqrt(max(1e-13, v)) : v / M[j][j];
        }
      for (let i = 0; i < n; i++) for (let j = 0; j < i; j++) K[j][i] = K[i][j];
      const down = (v) => {
        for (let i = 0; i < n; i++) {
          const R = M[i];
          let x = v[i];
          for (let k = 0; k < i; k++) x -= R[k] * v[k];
          v[i] = x / R[i];
        }
        return v;
      };
      const B = K.map((r) => down(r)); // rows: K L⁻ᵀ
      const A = Array.from({ length: n }, (_, j) => down(Float64Array.from({ length: n }, (_, i) => B[i][j]))); // prettier-ignore
      for (let i = 0; i < n; i++)
        for (let j = 0; j < i; j++) A[i][j] = A[j][i] = (A[i][j] + A[j][i]) / 2;
      const { val, vec } = eigen(A, n),
        // the columns of L, each in one piece, and every power at every spot, once
        Lt = Array.from({ length: n }, (_, i) => Float64Array.from({ length: n }, (_, k) => M[k][i])), // prettier-ignore
        there = [0, 1, 2].map((face) =>
          SPOTS.map(([u, v]) => {
            const X = [0, 0, 0];
            X[face] = 1;
            if (kind === "block") {
              X[(face + 1) % 3] = u;
              X[(face + 2) % 3] = v;
            } else if (kind === "rod") {
              if (face < 2) X[2] = v;
              else X[0] = u;
            }
            return Float64Array.from(f, (g) =>
              g.i === face
                ? X[0] ** g.p[0] * X[1] ** g.p[1] * X[2] ** g.p[2]
                : 0
            );
          })
        );
      val.forEach((w2, m) => {
        if (!(w2 > 1e-3)) return; // it only moves or turns
        const c = vec[m];
        for (let i = n - 1; i >= 0; i--) {
          const R = Lt[i];
          let v = c[i];
          for (let k = i + 1; k < n; k++) v -= R[k] * c[k];
          c[i] = v / R[i];
        }
        const at = there.map((spots, face) =>
          spots.map((X) => {
            let d = 0;
            for (let j = 0; j < n; j++)
              if (f[j].i === face) d += c[j] * one[j] * X[j];
            return d * d * V0;
          })
        );
        found.push({ k: sqrt(w2), at });
      });
    }
    found.sort((a, b) => a.k - b.k);
    // those that only differ by how they are turned are one tone
    const modes = [];
    for (const m of found) {
      const o = modes.at(-1);
      if (o && m.k - o.k < 2e-3 * m.k)
        o.at.forEach((r, i) => r.forEach((_, j) => (r[j] += m.at[i][j])));
      else if (modes.length < most) modes.push(m);
      else break;
    }
    return { L, modes };
  }
  const BAR = [4.73004, 7.8532, 10.9956, 14.1372, 17.2788, 20.4204, 23.5619];
  /** a long thin one: Euler's bar that bends, with what shear and turning take off it (Timoshenko) */
  function slender({ kind, size, hollow = 0 }, m) {
    const long = max(...size),
      along = size.indexOf(long),
      E2 = 2 * (1 + m.nu),
      modes = [];
    for (let a = 0; a < 3; a++) {
      if (a === along) continue;
      const g = kind === "block" ? size[a] / sqrt(3) : (size[a] / 2) * sqrt(1 + hollow ** 2); // prettier-ignore
      BAR.forEach((b, i) => {
        const x = (b * g) / (2 * long),
          k = ((b * b * g) / (4 * long)) * sqrt(E2) * (1 / sqrt(1 + x * x * (1 + 1.18 * E2))); // prettier-ignore
        const at = [0, 1, 2].map(
          (face) =>
          SPOTS.map(([u, v]) => (face === a ? 2 * cos((b * (1 + (kind === "rod" ? v : u))) / 2) ** 2 + 0.1 : 0)) // prettier-ignore
        );
        modes.push({ k, at });
      });
      if (kind !== "block") break;
    }
    for (let i = 1; i < 4; i++)
      modes.push({ k: (i * PI * sqrt(E2)) / 2, at: [0, 1, 2].map((f) => SPOTS.map(() => (f === along ? 2 : 0.02))) }); // prettier-ignore
    return { bar: true, L: long, modes: modes.sort((a, b) => a.k - b.k) };
  }
  const known = new Map();
  /** what is known of a shape goes by its proportions alone, and by ν */
  function shapeOf(form, m) {
    // the same thing is asked about at every blow: its last few answers are kept with the material
    const [a, b, c] = form.size,
      hollow = form.hollow ?? 0;
    let list = lately.get(m);
    if (!list) lately.set(m, (list = []));
    for (const e of list)
      if (e.a === a && e.b === b && e.c === c && e.hollow === hollow && e.nu === m.nu && e.kind === form.kind) return e.s; // prettier-ignore
    const s = shapeNew(form, m);
    if (list.length >= 12) list.shift();
    list.push({ a, b, c, hollow, nu: m.nu, kind: form.kind, s });
    return s;
  }
  const lately = new WeakMap();
  function shapeNew(form, m) {
    const L = max(...form.size),
      r = form.size.map((x) => max(0.004, +(x / L).toPrecision(2))),
      nu = min(0.45, Math.round(20 * m.nu) / 20),
      h = Math.round(20 * (form.hollow ?? 0)) / 20,
      thin = [...r].sort((a, b) => a - b)[1] < 0.09;
    return { L, r, nu, h, thin, key: `${form.kind} ${r} ${h} ${nu}` };
  }
  const keep = (key, s) => {
    if (known.size > 300) known.clear();
    known.set(key, s);
    return s;
  };
  const tones = ({ kind }, { r, nu, h }) => ritz({ kind, size: r.map((x) => max(0.03, x)), hollow: min(0.95, h) }, nu); // prettier-ignore
  // A new shape takes 20 to 80 ms, and a cart that lands strikes five at once: too long for a picture.
  // So a second thread works them out, where there is one: a page opened as a file has none.
  const asked = new Map(), // each shape still to be worked out, and who waits for it: { ask, wait }
    here = globalThis.document?.currentScript?.src;
  let helper; // undefined: not tried yet; null: there is none
  const alone = () => {
    helper = null;
    const all = [...asked.values()].flatMap((a) => a.wait);
    asked.clear();
    for (const f of all) f();
  };
  let busy = false;
  /** gives the helper one shape at a time: first what has been struck, the last one before the others */
  function next() {
    if (busy || !helper || !asked.size) return;
    const all = [...asked.values()],
      a = all.findLast((x) => x.wait.length) ?? all[0];
    busy = true;
    helper.postMessage(a.ask);
  }
  function help() {
    if (helper !== undefined) return helper;
    helper = null;
    if (!here || typeof Worker === "undefined") return null;
    try {
      helper = new Worker(here);
      helper.onerror = alone;
      helper.onmessage = ({ data: { key, s } }) => {
        const all = asked.get(key)?.wait ?? [];
        asked.delete(key);
        keep(key, s);
        busy = false;
        next();
        for (const f of all) f();
      };
    } catch {
      // not allowed here: each is worked out when it is needed
    }
    return helper;
  }
  /** whether `body` answers at once. If not, the shape is worked out aside, and then() called after */
  function ready(form, m, then) {
    if (m.soft) return true;
    const s = shapeOf(form, m);
    if (s.thin || known.has(s.key) || !s.r.every(Number.isFinite) || !help()) return true; // prettier-ignore
    if (!asked.has(s.key))
      asked.set(s.key, { ask: { key: s.key, form: { kind: form.kind }, of: s }, wait: [] }); // prettier-ignore
    if (then) asked.get(s.key).wait.push(then);
    next();
    return false;
  }
  if (!globalThis.document && typeof importScripts === "function")
    globalThis.onmessage = ({ data: { key, form, of } }) => postMessage({ key, s: tones(form, of) }); // prettier-ignore
  /** the tones of a body of this material: f = k·c_t/(2πL). Worked out once for each shape */
  function body(form, m) {
    const { L, r, nu, h, thin, key } = shapeOf(form, m),
      s = known.get(key) ?? keep(key, thin ? slender({ ...form, size: r, hollow: h }, { nu }) : tones(form, { r, nu, h })); // prettier-ignore
    const ct = sqrt(m.E / (2 * (1 + (s.bar ? nu : m.nu))) / m.rho); // a bar bends by E alone
    return s.modes.map((x) => ({ f: (x.k * ct) / (2 * PI * L), at: x.at }));
  }
  const volumeOf = ({ kind, size: [a, b, c], hollow: h = 0 }) =>
    kind === "ball"
      ? (4 / 3) * PI * a * b * c * (1 - h ** 3)
      : kind === "rod"
        ? 2 * PI * a * b * c * (1 - h * h)
        : 8 * a * b * c;
  /** Hertz: how long two bodies touch, s. mass: the two together, 1/(1/m₁+1/m₂); R: of the curves */
  function touching(m1, m2, mass, R, v) {
    const Es = 1 / ((1 - m1.nu ** 2) / m1.E + (1 - m2.nu ** 2) / m2.E);
    return 2.87 * (mass ** 2 / (R * Es ** 2 * v)) ** 0.2;
  }
  /** how much of a tone f a push of length τ, half a wave of a sine, wakes; 1 for a slow tone */
  function woken(f, tau) {
    const x = 2 * f * tau;
    if (abs(x - 1) < 1e-6) return PI / 4;
    // past the first zero no real push has zeros: their middle is taken
    return x > 2 ? 0.707 / (x * x) : abs(cos((PI * x) / 2) / (1 - x * x));
  }
  /**
   * How fast what a thing lies on stills it, 1/s. Measured in 1500 recordings of 411 everyday things that lay on
   * a support (Agarwal, Traer, Schwartz and McDermott, MIT 2026): a tone of 1 kHz of one 20 cm long is 60 dB
   * down after some 75 ms, a higher one a little sooner, and of metal, glass or wood it is nearly the same.
   * What a stuff loses by itself (LOSS) is only heard where a thing hangs free.
   */
  const stilled = (f, size) => 6.908 / (0.076 * (1000 / f) ** 0.2 * (max(0.02, min(2, size)) / 0.2) ** 0.2); // prettier-ignore
  /**
   * How much of the next tenth of a second a thing lies that has just landed at v: thrown up again it is in
   * the air for 2ev/g and rings freely; what does not bounce lies at once, and without weight nothing does.
   */
  const lying = (v, e = 0.5, g = 9.81) => g / (g + 20 * max(0, e * v));
  /**
   * The spot (of SPOTS) nearest to where a side is hit. at: x, y, z over the half sizes, undefined where
   * that is not known. Each tone is even or odd across the middle, so that both halves are alike.
   */
  function spotAt(face, at) {
    const off = [at[(face + 1) % 3], at[(face + 2) % 3]].map((x) => (Number.isFinite(x) ? min(1, abs(x)) : null)); // prettier-ignore
    let best = 1,
      least = Infinity;
    if (off[0] !== null || off[1] !== null)
      SPOTS.forEach((s, i) => {
        const d = off.reduce((a, x, k) => a + (x === null ? 0 : (x - abs(s[k])) ** 2), 0); // prettier-ignore
        if (d < least) (least = d), (best = i);
      });
    return best;
  }
  /**
   * The tones of a body at how loud and how long each is heard. J: the push, N·s; spot: where it is hit;
   * face: 0, 1, 2 for a push along x, y, z; held: what is lost each radian to what holds it.
   * rest: how much of the time it lies on something: 1 set down, 0 hung on a thread.
   * spread: 0 struck at one point, 1 all over its face; a broad landing leaves no tone out or alone.
   * rough: no surface is smooth, so part of the push comes in ten times shorter jolts; more of it where
   * the stuff is hard. 0.06 brings the balance of metal and glass near that of recorded blows.
   * p: pressure at 1 m, Pa: ρ₀c·a·v·x²/(1+x²) with x = ka, what a body that shakes to and fro sends out.
   */
  function ringing(
    form,
    m,
    M,
    {
      J,
      tau,
      face = 0,
      spot = 0,
      held = 0,
      rest = 0,
      spread = 0,
      T = 293,
      rough = m.metal || (m.E > 4e10 && m.eta < 0.005) ? 0.06 : 0.03,
    }
  ) {
    if (m.soft) return [];
    const c = speed(T),
      a = cbrt(volumeOf({ ...form, hollow: 0 }) / 4.19),
      S = 4 * PI * a * a,
      long = 2 * max(...form.size),
      out = [];
    for (const { f, at } of body(form, m)) {
      if (f > 17000) break;
      const here = at[face][spot % 4],
        all = at[face].reduce((s, x) => s + x * x, 0) / at[face].length,
        way = sqrt((1 - spread) * here ** 2 + spread * all);
      const v = ((J * way) / M) * hypot(woken(f, tau), rough / (1 + (f * tau) ** 2 / 100)), // prettier-ignore
        w = 2 * PI * f,
        x = (w * a) / c,
        rad = (x * x) / (1 + x * x),
        // wood and plastics lose more at high tones; and the sound that leaves is lost as well
        eta = m.eta * (m.wood ? 1 + f / 4000 : 1) + held + (RHO * c * S * rad) / (w * M), // prettier-ignore
        p = 0.5 * RHO * c * a * v * rad;
      if (f > 25)
        out.push({
          f,
          p,
          die: min(6, 1 / (PI * f * eta + rest * stilled(f, long))),
        });
    }
    return out;
  }
  /**
   * What the push alone gives, before the tones are known: { tau, energy, p: Pa at 1 m, thump: 1, grit }.
   * The knock is the air pushed by a body that stops short: ρ₀a³/(2c)·d²v/dt².
   */
  function blow({ one, other, mass, M = mass, v, form, a, e = 0.5, T }) {
    form ??= { kind: "ball", size: [a, a, a] };
    a ??= cbrt(volumeOf({ ...form, hollow: 0 }) / 4.19);
    const c = speed(T),
      tau = max(4e-5, min(0.05, touching(one, other, mass, max(1e-4, min(...form.size)), v))), // prettier-ignore
      J = mass * v * (1 + e),
      near = (a / (c * tau)) ** 2;
    return {
      tau,
      energy: 0.5 * mass * v * v,
      J,
      p: max((RHO * a ** 3 * PI * PI * (J / M)) / (4 * c * tau * tau) / (1 + near), 1e-9), // prettier-ignore
      thump: 1,
      grit: min(0.5, 0.12 + 150 * max(one.grain, other.grain)),
    };
  }
  /**
   * A hit: { tau, energy, p: Pa at 1 m, ring: [{f, amp, die}], thump, grit }. one: what is heard, of the
   * shape `form`; other: what it meets; mass: the two together; M: its own; e: how much it bounces.
   */
  function hit(o) {
    const {
        one,
        mass,
        M = mass,
        a,
        face = 0,
        spot = 0,
        held = 0,
        rest = 0,
        spread = 0,
        T,
      } = o,
      form = o.form ?? { kind: "ball", size: [a, a, a] },
      { tau, energy, J, p: knock, grit } = blow(o),
      ring = ringing(form, one, M, {
        J,
        tau,
        face,
        spot,
        held,
        rest,
        spread,
        T,
      }),
      all = knock + ring.reduce((s, r) => s + r.p, 0);
    return {
      tau,
      energy,
      p: all,
      ring: ring.map(({ f, p, die }) => ({ f, amp: p / all, die })).filter((r) => r.amp > 1e-4), // prettier-ignore
      thump: knock / all,
      grit,
    };
  }
  /** loudness on a screen's speaker: real pressures differ a million times, so it goes as a root of them */
  const loud = (pascal) => min(1, (max(0, pascal) / 20) ** 0.33);
  /** the same for what is known only by its joules */
  const level = (joules, k = 0.22) => min(1, k * max(0, joules) ** 0.25);

  // ---------------------------------------------------------------- the way to the ear
  const speed = (T = 293.15) => 331.3 * sqrt(max(1, T) / 273.15);
  /**
   * From a source at (x, y) moving at (vx, vy) to an ear before the middle of the page.
   * ear: {x, y, far, half}; air: {P, T}; wall: {m2: kg/m², air: share of the pressure inside}.
   */
  function path(s, ear, air = {}) {
    const c = speed(air.T),
      dx = s.x - ear.x,
      dy = s.y - ear.y,
      r = sqrt(dx * dx + dy * dy + ear.far ** 2),
      away = (dx * (s.vx ?? 0) + dy * (s.vy ?? 0)) / r,
      wall = s.wall;
    return {
      r,
      late: r / c,
      shift: c / max(0.1 * c, c + away),
      gain: ((ear.far / r) * (air.P ?? AIR) * (wall ? wall.air : 1)) / AIR,
      pan: max(-1, min(1, dx / ear.half)),
      // above this a wall lets through as 1/f
      dull: wall ? (RHO * c) / (PI * wall.m2) : Infinity,
    };
  }
  const through = (f, dull) =>
    dull === Infinity ? 1 : 1 / sqrt(1 + (f / dull) ** 2);

  // ---------------------------------------------------------------- what goes on
  /** bangs a second of a four-stroke engine: each cylinder once in two turns */
  const firing = (w, cylinders) => (abs(w) / (2 * PI)) * (cylinders / 2);
  /** a motor with p pairs of poles and Q teeth: the field's rate, and the jerks of teeth on magnets */
  function motor(w, p = 2, Q = 12) {
    const n = abs(w) / (2 * PI),
      gcd = (a, b) => (b ? gcd(b, a % b) : a);
    return { field: 2 * p * n, cogs: ((2 * p * Q) / gcd(2 * p, Q)) * n };
  }
  /** rubbing: its watts, and the rate at which the bumps go by; the body's tones colour it */
  const rub = (v, W, one = { grain: 6e-4 }, other = one) => ({
    f: max(60, min(9000, abs(v) / max(one.grain, other.grain))),
    amp: min(0.3, 0.07 * max(0, W) ** 0.25),
  });
  /** wind past a body d wide sheds eddies at 0.2 v/d (Strouhal), and is as loud as v³ (a dipole) */
  const wind = (v, d) => ({
    f: max(30, min(5000, (0.2 * abs(v)) / d)),
    amp: min(0.2, 0.05 * (abs(v) / 10) ** 1.5),
  });
  /** water in a pipe or a jet of diameter d at speed v */
  const water = (v, d) => ({
    f: max(150, min(5000, (0.2 * abs(v)) / d + 250)),
    amp: min(0.2, 0.045 * abs(v) ** 0.75),
  });
  // water at 0, 10 ... 80 °C: kg/m³, mPa·s, mN/m. The table is of a review of this page's sounds by GPT
  const WATER = [[999.84, 1.792, 75.64], [999.7, 1.306, 74.22], [998.2, 1.002, 72.75], [995.65, 0.797, 71.18], [992.22, 0.653, 69.56], [988.04, 0.547, 67.91], [983.2, 0.466, 66.18], [977.77, 0.404, 64.4], [971.8, 0.354, 62.6]], // prettier-ignore
    // how strongly a liquid's surface pulls, mN/m near 20 °C or where it is liquid
    SKIN = { sea: 73.5, oil: 31, Hg: 486, ethanol: 22.3, methanol: 22.6, acetone: 23.7, glycerol: 63.4, benzene: 28.9, hexane: 18.4, ccl4: 27, petrol: 22, olive: 32, honey: 55, acid: 55, bromine: 41, galinstan: 535, ln2: 8.9, lox: 13.2, lhe: 0.12 }; // prettier-ignore
  /** a liquid for the ear, in SI: its row of the big table and its key, or water; T in K, P in Pa */
  function liquid(x, key = "pure", T = ROOM, P = AIR) {
    if (x && key !== "pure" && key !== "tap" && x.eta > 0)
      return { rho: x.rho, eta: x.eta, sigma: (SKIN[key] ?? 30) / 1000, P };
    const t = max(0, min(79.99, T - 273.15)) / 10,
      i = Math.floor(t),
      [rho, eta, sigma] = WATER[i].map((v, k) => v + (t - i) * (WATER[i + 1][k] - v)); // prettier-ignore
    return { rho, eta: eta / 1000, sigma: sigma / 1000, P };
  }
  const PLAIN = liquid();
  /**
   * A round bubble of air, r in m, z under the surface: its tone, Hz, by Minnaert with the pull of the
   * surface, and how fast it dies, 1/s: by the sound it sends off, by heat, and by what is viscous.
   */
  function bubble(r, { rho, eta, sigma, P } = PLAIN, z = 0) {
    const f = sqrt((4.2 * (P + rho * 9.81 * z) + (6.4 * sigma) / r) / rho) / (2 * PI * r), // prettier-ignore
      k = (f * r) / 3.26;
    return { f, d: (0.13 * k * k) / r + 0.0072 * r ** -1.5 * sqrt(k) + (2 * eta) / (rho * r * r) }; // prettier-ignore
  }
  /**
   * What a thing d wide does that goes into a liquid at v. M: its kg; angle: what a drop of it makes
   * with it, °; grain: how rough it is, m; deep: of the liquid, m.
   *
   * - A smooth thing takes no air along unless it is faster than `least` (Duez and others, Nature Physics
   *   3, 180, 2007): 0.1·σ/η where it is wetted, some 7 m/s in water, less where it is not.
   *   They measured smooth balls only. That a rough one needs less, as (0.3 mm/grain)^½, is a guess.
   * - The hole behind it closes after `shuts` = 2.06·√(d/2g) (Duclaux and others, 2007), whatever its speed.
   *   What is shut in sounds as one bubble of its volume (Grumstrup and others, 2007).
   *   How much of the hole that is, SHUT, is set by the 360 Hz measured behind a steel rod 10 mm thick
   *   at 2.5 m/s (arXiv 2602.22761); at 3 m/s it then gives what they measured within a tenth.
   */
  /** the angle that a drop of water makes with a clean thing: plastics, wax and rubber let it run off */
  const angleOf = (m) => (/wax|ptfe|teflon/i.test(m.key) ? 110 : /rubber|silicone|poly|^pp$|^pe$|hdpe|ldpe/i.test(m.key) ? 95 : 60); // prettier-ignore
  const SHUT = 0.36;
  function entry({ d, v, M, angle = 60, grain = 3e-4, deep = 10 }, L = PLAIN) {
    const cap = L.sigma / L.eta,
      wet = 0.1 * cap,
      dry = 0.026 * cap * ((180 - angle) * (PI / 180)) ** 3,
      least = (angle < 90 ? wet : min(wet, dry)) * min(1, sqrt(3e-4 / grain)),
      share = v > 0 ? 1 / (1 + (least / v) ** 4) : 0,
      shuts = 2.06 * sqrt(d / 19.62),
      // it is slowed on its way by what it pushes aside
      far = M / (0.15 * L.rho * (PI / 4) * d * d),
      long = min(deep, far * Math.log(1 + (v * shuts) / far)),
      r = cbrt((3 * SHUT * (PI / 4) * d * d * long * share) / (4 * PI));
    return { least, share, shuts, long, r, We: (L.rho * v * v * d) / L.sigma, Re: (L.rho * v * d) / L.eta }; // prettier-ignore
  }
  /**
   * The sound of it, as { wave, late: 0, ...entry }: a slap; the hole that shuts, with a cloud of small
   * bubbles; then the drops that were thrown up and fall back, each of which may trap a bubble of its own
   * (Phillips and others, 2018). When and how big the small ones are is chance: their numbers are chosen
   * by ear (Rafael: deeper than the recordings, which have next to nothing below 600 Hz). No two are alike, but `seed` gives the same one again.
   */
  function splash(o, L = PLAIN, rate = 48000, seed = 1) {
    const e = entry(o, L),
      { d, v } = o,
      { share, shuts, r } = e,
      rnd = () => (seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0) / 2 ** 32, // prettier-ignore
      up = min(3, 0.35 * v * sqrt(share)), // m/s, of the drops
      out = new Float32Array(Math.ceil((shuts + 0.75 + (2 * up) / 9.81) * rate)), // prettier-ignore
      put = (t, r, amp, z, rise = 0) => {
        const { f, d: dies } = bubble(r, L, z);
        if (f > 16000 || f < 25 || !(amp > 0)) return;
        const at = Math.floor(t * rate),
          w = (2 * PI * f) / rate,
          k = exp(-max(4, dies) / rate),
          soft = max(8, (0.3 * rate) / f),
          n = min(out.length - at, Math.ceil(6 / -Math.log(k)));
        for (let i = 0, a = amp, ph = 0; i < n; i++) {
          ph += w * (1 + rise * min(1, (i * max(4, dies)) / rate / 6));
          out[at + i] += a * Math.sin(ph) * min(1, i / soft);
          a *= k;
        }
      };
    // the slap: the water beside it is pushed off in about d/2v, the duller the wider it is
    const slap = min(0.03, max(0.0015, d / (2 * v))),
      q = exp((-2 * PI * min(5000, max(180, 0.9 / slap))) / rate);
    for (let i = 0, y = 0, z = 0; i < 5 * slap * rate && i < out.length; i++) {
      const x = i / (slap * rate);
      y = q * y + (1 - q) * (2 * rnd() - 1);
      z = q * z + (1 - q) * y;
      out[i] += (2.2 / sqrt(1 - q)) * z * 0.3 * min(1, 3 * x) * exp(-1.5 * x);
    }
    if (r > 2e-4) {
      put(shuts, r, 0.3 * share, 0.5 * e.long);
      // it does not stay whole: the pieces give a splash its body, between the boom and the fizz
      for (let i = 0; i < 9; i++) put(shuts * (0.9 + 0.2 * rnd()) + 0.22 * rnd() ** 1.5, min(0.032, r * (0.2 + 0.4 * rnd())), (0.16 + 0.2 * rnd()) * share, 0.3 * e.long * rnd(), 0.12 * rnd()); // prettier-ignore
    }
    // thick liquids tear into fewer and bigger bubbles
    const thin = min(1, (e.Re / 2e4) ** 0.5),
      cloud = Math.round(share * thin * min(110, 14 * (max(1, e.We) / 100) ** 0.45)), // prettier-ignore
      big = min(0.012, max(1.5e-3, 0.4 * r));
    for (let i = 0; i < cloud; i++) {
      const s = 3.5e-4 * (big / 3.5e-4) ** (rnd() ** 1.6);
      put(shuts * (0.75 + 0.25 * rnd()) - (0.14 + shuts) * 0.5 * Math.log(1 - 0.98 * rnd()), s, (0.08 + 0.34 * rnd() ** 3) * (s / big) ** 0.4, 0.3 * rnd() * e.long, rnd() < 0.35 ? 0.25 : 0); // prettier-ignore
    }
    // a gentle entry still shuts in a bubble or two under the lip of the liquid
    if (share < 0.5)
      for (let i = 0; i < 2; i++) put(shuts * (0.5 + 0.5 * rnd()), min(0.012, 0.11 * d) * (0.6 + 0.6 * rnd()), 0.22 * (1 - share) * min(1, v), 0.2 * d, 0.2); // prettier-ignore
    const drops = Math.round(cloud * 0.5);
    for (let i = 0; i < drops; i++)
      if (rnd() < 0.6) put(0.3 * shuts + ((2 * up) / 9.81) * (0.35 + 0.65 * rnd()), 6e-4 + 2e-3 * rnd() ** 2, 0.015 + 0.05 * rnd() ** 2, 0.004); // prettier-ignore
    let top = 1e-9;
    for (const x of out) top = max(top, abs(x));
    const fade = 0.05 * rate;
    for (let i = 0; i < out.length; i++)
      out[i] *= min(1, (out.length - i) / fade) / top;
    return { wave: out, ...e };
  }
  /**
   * Thunder (Few): every bit of the channel, [x0, y0, x1, y1] in m, sends one push shaped like an N, whose
   * length goes with the root of the joules in each metre. They come one after another, from near to far.
   */
  function thunder(bits, ear, joules, rate, c = speed()) {
    const R0 = sqrt(joules / (PI * AIR)),
      T = (2.6 * R0) / c,
      way = (x, y) => sqrt((x - ear.x) ** 2 + (y - ear.y) ** 2 + ear.far ** 2),
      list = bits.map(([x0, y0, x1, y1]) => {
        const l = hypot(x1 - x0, y1 - y0),
          r = way((x0 + x1) / 2, (y0 + y1) / 2);
        // a straight bit is loudest across itself
        const along = abs((x1 - x0) * (x0 - ear.x) + (y1 - y0) * (y0 - ear.y)) / (l * r || 1); // prettier-ignore
        return { t: r / c, a: (l * sqrt(max(0.05, 1 - along ** 2))) / r, r };
      }),
      first = min(...list.map((b) => b.t)),
      last = max(...list.map((b) => b.t)),
      out = new Float32Array(Math.ceil((last - first + T + 0.02) * rate));
    let top = 0;
    for (const b of list) {
      const i0 = (b.t - first) * rate,
        n = T * rate;
      for (let i = Math.ceil(i0); i < i0 + n; i++) out[i] += b.a * (1 - (2 * (i - i0)) / n); // prettier-ignore
    }
    // the air takes the highest tones on the way: one pole, lower the farther
    const q = exp((-2 * PI * min(9000, 3e5 / max(20, first * c))) / rate);
    let y = 0;
    for (let i = 0; i < out.length; i++) {
      y = q * y + (1 - q) * out[i];
      out[i] = y;
      top = max(top, abs(y));
    }
    if (top) for (let i = 0; i < out.length; i++) out[i] /= top;
    return { wave: out, late: first };
  }
  /** how long the push of a blast lasts at r (Sadovsky, W in kg of TNT), s */
  const push = (joules, r) =>
    1.2e-3 * (joules / 4.184e6) ** (1 / 6) * sqrt(max(0.1, r));

  return { AIR, FEW, stuff, word, ritz, body, ready, volumeOf, touching, woken, ringing, blow, hit, loud, level, speed, path, through, firing, motor, rub, wind, water, liquid, bubble, angleOf, stilled, lying, spotAt, entry, splash, thunder, push, cube: (V) => cbrt((3 * V) / (4 * PI)) }; // prettier-ignore
})();
if (typeof module !== "undefined") module.exports = Acoustics;
