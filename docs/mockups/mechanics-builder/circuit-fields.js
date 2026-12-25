/*
 * What circuits do to things they do not touch: coils to each other, to magnets and to iron, and a
 * charged dome to charges. Each acts on the other through the same number, so nothing is one-sided.
 *
 * A turn of radius a is taken as ∇×∇×(m/√(r² + a²)). On its axis that is the loop's own field exactly,
 * far away it is a dipole's. A coil is three such rings along its length (Gauss's places). In the
 * same words two rings of radii a and b share flux with a² + b² in the place of a², which keeps the
 * energy of any number of coils above nought wherever they are put, on top of each other too.
 */
const CoilFields = (() => {
  const MU = 1e-7, // μ₀/4π
    KE = 8.9875517923e9,
    CORE2 = 0.05 ** 2; // m², as for every magnet and charge here
  const PLACES = [
    [-Math.sqrt(0.6), 5 / 18],
    [0, 4 / 9],
    [Math.sqrt(0.6), 5 / 18],
  ];
  /** how much flux two rings of one ampere-square-metre each share, along b and c, a way (x, y) apart */
  function share(b, c, x, y, soft) {
    const s = x * x + y * y + soft,
      q = 1 / (s * s * Math.sqrt(s));
    return (
      MU *
      q *
      (3 * (b[0] * x + b[1] * y) * (c[0] * x + c[1] * y) +
        (b[0] * c[0] + b[1] * c[1]) * (3 * soft - s))
    );
  }
  /** the field of one ampere at (x, y) */
  function fieldOf(K, x, y) {
    let bx = 0,
      by = 0;
    for (const [u, part] of PLACES) {
      const dx = x - K.x - (u * K.len * K.b[0]) / 2,
        dy = y - K.y - (u * K.len * K.b[1]) / 2,
        soft = K.a * K.a + CORE2,
        s = dx * dx + dy * dy + soft,
        q = (MU * K.NA * part) / (s * s * Math.sqrt(s)),
        along = 3 * (K.b[0] * dx + K.b[1] * dy);
      bx += q * (along * dx + K.b[0] * (3 * soft - s));
      by += q * (along * dy + K.b[1] * (3 * soft - s));
    }
    return [bx, by];
  }
  /** henries between two coils */
  function between(K, Q) {
    let M = 0;
    for (const [u, p] of PLACES)
      for (const [v, q] of PLACES)
        M +=
          p *
          q *
          share(
            K.b,
            Q.b,
            Q.x + (v * Q.len * Q.b[0]) / 2 - K.x - (u * K.len * K.b[0]) / 2,
            Q.y + (v * Q.len * Q.b[1]) / 2 - K.y - (u * K.len * K.b[1]) / 2,
            K.a * K.a + Q.a * Q.a
          );
    return M * K.NA * Q.NA;
  }
  /** where a coil stands, how long and wide it is, and its turns times their area */
  function shape(c, at, u) {
    const p = c.props,
      [A, Z] = at,
      d = Math.hypot(Z[0] - A[0], Z[1] - A[1]) || 1,
      K = {
        c,
        x: (A[0] + Z[0]) / 2,
        y: (A[1] + Z[1]) / 2,
        b: [(Z[0] - A[0]) / d, (Z[1] - A[1]) / d],
        NA: 1,
      };
    if (c.type === "coil") {
      K.len = p.l / 100;
      K.a = p.d / 200;
      K.NA = p.N * Math.PI * K.a ** 2 * Circuit.wind(c).mu;
    } else {
      // given by its henries alone: it is as large as it is drawn, with the turns that takes
      K.len = 2.4 * u;
      K.a = 0.3 * u;
      K.NA = Infinity;
    }
    // rings cannot share more flux with others than the coil has of its own
    const own = between({ ...K, NA: 1 }, { ...K, NA: 1 });
    K.NA = Math.min(K.NA, Math.sqrt((0.98 * p.L) / own));
    return K;
  }

  // ---------------------------------------------------------------- on the page
  let coils = [], // the shapes of those on the sheet
    key = "",
    board = null,
    of = null, // the machine that the bodies below are of
    bodies = [],
    charges = [],
    last = null; // the slopes and speeds one step ago
  const isCoil = (c) => c.type === "coil" || c.type === "inductor";
  /** which coils share flux, asked again when one was moved, turned or changed */
  function look() {
    const B = ckt.board,
      list = B ? ckt.comps.filter(isCoil) : [],
      now = list
        .map((c) =>
          [c.id, c.x, c.y, c.r, c.props.L, c.props.N, c.props.l, c.props.d]
            .concat(c.props.core)
            .join()
        )
        .join(";");
    if (B === board && now === key) return;
    key = now;
    board = B;
    last = null;
    coils = list
      .map((c) => {
        const b = ckt.at.get(c.id);
        return b?.S.y === undefined
          ? null
          : Object.assign(shape(b, [pinAt(c, 0), pinAt(c, 1)], ckt.u), {
              id: c.id,
            });
      })
      .filter(Boolean);
    if (!B) return;
    const n = coils.length,
      M = coils.map(() => new Array(n).fill(0)),
      felt = new Set();
    for (let i = 0; i < n; i++)
      for (let j = 0; j < i; j++) {
        const m = between(coils[i], coils[j]),
          k = m / Math.sqrt(coils[i].c.props.L * coils[j].c.props.L);
        if (Math.abs(k) < 1e-4) continue;
        M[i][j] = M[j][i] = m;
        felt.add(i).add(j);
      }
    const at = [...felt];
    B.couple(
      at.map((i) => coils[i].c),
      at.map((i) => at.map((j) => M[i][j]))
    );
  }
  /** what of the machine is a magnet, iron or a charge, and which coordinates move it */
  function bodiesOf() {
    of = P;
    last = null;
    bodies = [];
    charges = [];
    if (!sys) return;
    const had = new Set(),
      add = (id, mu, ang, more) => {
        const f = N.pos.get(id);
        if (!f || had.has(id)) return;
        had.add(id);
        bodies.push({ id, mu, ang, f, deps: leans(f), ...more });
      };
    for (const o of sys.opaque)
      if (o.kind === "dipole") {
        add(o.a, o.mu[0], o.angA);
        add(o.b, o.mu[1], o.angB);
      }
    for (const p of parts) {
      if (!p.mat || !(p.props.m > 0) || !N.pos.has(p.id)) continue;
      if (!["ball", "rod", "elastic"].includes(p.type)) continue;
      const a = STUFF[p.mat],
        R = E.bobSize(p),
        mu = E.Matter.moment(a, R);
      if (mu) {
        add(
          p.id,
          mu,
          ["turn", "th"].map((s) => coordIndex(p.id, s)).filter((k) => k >= 0)
        );
      } else {
        const { alpha, most } = E.Matter.pull(a, R);
        if (most > 0 && Math.abs(alpha) > 1e-3)
          add(p.id, 0, [], { alpha, most });
      }
    }
    for (const p of parts)
      if (p.type === "charge" && N.pos.has(p.parent)) {
        const f = N.pos.get(p.parent);
        charges.push({ q: p.props.q, f, deps: leans(f) });
      }
  }
  const Zero = new Float64Array(64),
    where = (f, x = q) => [f[0](x, w, Zero, N.p), f[1](x, w, Zero, N.p)],
    STEP = 1e-5;
  /** how a place moves with each coordinate */
  function slopes(f, deps) {
    return deps.map((k) => {
      const was = q[k];
      q[k] = was + STEP;
      const [a, b] = where(f);
      q[k] = was - STEP;
      const [c, d] = where(f);
      q[k] = was;
      return [(a - c) / (2 * STEP), (b - d) / (2 * STEP)];
    });
  }
  /** the coordinates that a place hangs on, tried a little away from any special position */
  function leans(f) {
    const was = Float64Array.from(q);
    q.forEach((x, i) => (q[i] = x + 0.137 * Math.sin(i + 1)));
    const out = slopes(
      f,
      Array.from(q, (_, i) => i)
    ).flatMap(([a, b], i) => (Math.hypot(a, b) > 1e-9 ? [i] : []));
    q.set(was);
    return out;
  }
  /**
   * Before each step: the voltage that moving magnets make in every coil. `S.emf` = ∂Φ/∂q · q̇, and
   * push() gives the machine I ∂Φ/∂q, with the same ∂Φ/∂q, so what one loses the other gets.
   */
  let wait = 0;
  function pull() {
    // once a picture is enough to see that a coil was moved
    if (ckt.board !== board || --wait < 0) {
      wait = 48;
      look();
    }
    if (of !== P) bodiesOf();
    for (const K of coils) K.c.S.emf = 0;
    const domes = charges.length
        ? ckt.comps.filter((c) => c.type === "dome" && c.S?.Q)
        : [],
      acts = (coils.length && bodies.length) || domes.length;
    if (!acts) {
      if (last) last = null;
      return false;
    }
    const n = q.length,
      G = coils.map(() => new Float64Array(n)),
      still = new Float64Array(n); // what does not depend on a current
    for (const b of coils.length ? bodies : []) {
      const [x, y] = where(b.f),
        J = slopes(b.f, b.deps),
        th = b.ang.reduce((s, i) => s + q[i], 0),
        e = 1e-4,
        all = coils.map((K) => [
          fieldOf(K, x, y),
          fieldOf(K, x + e, y),
          fieldOf(K, x - e, y),
          fieldOf(K, x, y + e),
          fieldOf(K, x, y - e),
        ]);
      let m;
      if (b.mu) m = [b.mu * Math.cos(th), b.mu * Math.sin(th)];
      else {
        // iron takes on a moment along the field of all coils, up to what it can hold
        let Bx = 0,
          By = 0;
        coils.forEach((K, i) => {
          Bx += K.c.S.y * all[i][0][0];
          By += K.c.S.y * all[i][0][1];
        });
        const B = Math.hypot(Bx, By),
          s = B > 0 ? Math.min(b.alpha, b.most / B) : 0;
        m = [s * Bx, s * By];
      }
      coils.forEach((_, i) => {
        const [o, r, l, u, d] = all[i],
          fx = (m[0] * (r[0] - l[0]) + m[1] * (r[1] - l[1])) / (2 * e),
          fy = (m[0] * (u[0] - d[0]) + m[1] * (u[1] - d[1])) / (2 * e);
        b.deps.forEach((k, j) => (G[i][k] += fx * J[j][0] + fy * J[j][1]));
        if (b.mu) for (const k of b.ang) G[i][k] += m[0] * o[1] - m[1] * o[0];
      });
    }
    for (const c of charges) {
      if (!domes.length) break;
      const [x, y] = where(c.f),
        J = slopes(c.f, c.deps);
      for (const D of domes) {
        const dx = x - D.x,
          dy = y - D.y,
          s = Math.max(dx * dx + dy * dy, D.props.Rs ** 2),
          F = (KE * c.q * D.S.Q) / (s * Math.sqrt(s));
        c.deps.forEach(
          (k, j) => (still[k] += F * (dx * J[j][0] + dy * J[j][1]))
        );
      }
    }
    // held for a whole step, so as they will be in the middle of it
    const now = { G, still, w: Float64Array.from(w) },
      old = last?.w.length === n && last.G.length === G.length ? last : now,
      ahead = (a, b) => a.map((x, i) => 1.5 * x - 0.5 * b[i]);
    last = now;
    const mid = {
      G: G.map((g, i) => ahead(g, old.G[i])),
      still: ahead(still, old.still),
      w: ahead(now.w, old.w),
    };
    coils.forEach((K, i) => {
      let e = 0;
      for (let k = 0; k < n; k++) e += mid.G[i][k] * mid.w[k];
      K.c.S.emf = e;
    });
    return mid;
  }
  /** after the circuit's step: what its mean currents do to the machine */
  function push(mid) {
    if (!mid) return;
    coils.forEach((K, i) => {
      const I = K.c.S.bar ?? 0;
      for (let k = 0; k < q.length; k++) P.ext.f[k] += I * mid.G[i][k];
    });
    for (let k = 0; k < q.length; k++) P.ext.f[k] += mid.still[k];
  }
  /** the field of all coils at a place, for a probe */
  const at = (x, y) =>
    coils.reduce(
      (s, K) => {
        const [a, b] = fieldOf(K, x, y);
        return [s[0] + K.c.S.y * a, s[1] + K.c.S.y * b];
      },
      [0, 0]
    );
  /** what a coil shares its flux with, for its panel: [[id, henries, k]] */
  const partners = (id) => {
    const X = ckt.board?.mutual,
      i = X ? X.list.findIndex((c) => c.id === id) : -1;
    return i < 0
      ? []
      : X.list.flatMap((c, j) =>
          X.M[i][j]
            ? [
                [
                  c.id,
                  X.M[i][j],
                  X.M[i][j] / Math.sqrt(c.props.L * X.list[i].props.L),
                ],
              ]
            : []
        );
  };
  return {
    pull,
    push,
    at,
    partners,
    fieldOf,
    between,
    shape,
    get coils() {
      return coils;
    },
  };
})();
if (typeof module !== "undefined") module.exports = CoilFields;
