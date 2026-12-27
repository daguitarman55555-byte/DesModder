/*
 * Light. Every ray is traced through the real shape of every lens, mirror and prism.
 * At a surface Fresnel's formulas split it, for both directions of its electric field,
 * and the glass has the refractive index its maker measured, colour by colour.
 *
 * A ray carries a complex amplitude and the length it has travelled, so waves of one
 * laser that meet on the same line add or cancel. That is all an interferometer is.
 *
 * Convention: s points out of the page, p = k × s, so p turns round with the ray and
 * Fresnel's r_p is positive at normal incidence on glass while r_s is negative.
 */
const Optics = (() => {
  const TAU = 2 * Math.PI,
    EPS = 1e-9,
    H = 6.62607015e-34,
    C = 299792458;
  // Sellmeier: n² = 1 + Σ Bλ²/(λ² − C), λ in µm; it lets light through between cut[0] and cut[1]
  const GLASS = {
    BK7: {
      name: "crown glass (N-BK7)",
      B: [1.03961212, 0.231792344, 1.01046945],
      C: [0.00600069867, 0.0200179144, 103.560653],
      cut: [0.31, 2.5],
    },
    F2: {
      name: "flint glass (F2)",
      B: [1.34533359, 0.209073176, 0.937357162],
      C: [0.00997743871, 0.0470450767, 111.886764],
      cut: [0.33, 2.5],
    },
    SF10: {
      name: "dense flint glass (SF10)",
      B: [1.62153902, 0.256287842, 1.64447552],
      C: [0.0122241457, 0.0595736775, 147.468793],
      cut: [0.38, 2.5],
    },
    SiO2: {
      name: "fused quartz",
      B: [0.6961663, 0.4079426, 0.8974794],
      C: [0.0684043 ** 2, 0.1162414 ** 2, 9.896161 ** 2],
      cut: [0.16, 3.5],
    },
    CaF2: {
      name: "fluorite",
      B: [0.5675888, 0.4710914, 3.8484723],
      C: [0.050263605 ** 2, 0.1003909 ** 2, 34.64904 ** 2],
      cut: [0.125, 9],
    },
    Al2O3: {
      name: "sapphire",
      B: [1.4313493, 0.65054713, 5.3414021],
      C: [0.0726631 ** 2, 0.1193242 ** 2, 18.028251 ** 2],
      cut: [0.15, 5.5],
    },
    C: {
      name: "diamond",
      B: [0.3306, 4.3356],
      C: [0.175 ** 2, 0.106 ** 2],
      cut: [0.225, 100],
    },
    H2O: {
      name: "water",
      B: [0.5684027565, 0.1726177391, 0.02086189578, 0.1130748688],
      C: [0.005101829712, 0.01821153936, 0.02620722293, 10.69792721],
      cut: [0.19, 1.3],
    },
  };
  const memo = new Map();
  function index(mat, lam) {
    let of = memo.get(mat);
    if (!of) memo.set(mat, (of = new Map()));
    let n = of.get(lam);
    if (n === undefined) {
      const g = GLASS[mat],
        l2 = (lam * 1e6) ** 2;
      let s = 1;
      g.B.forEach((b, i) => (s += (b * l2) / (l2 - g.C[i])));
      n = lam * 1e6 < g.cut[0] || lam * 1e6 > g.cut[1] ? 0 : Math.sqrt(s);
      if (of.size > 2000) of.clear();
      of.set(lam, n);
    }
    return n;
  }
  // ---------------------------------------------------------------- colour
  const bump = (l, m, a, b) =>
    Math.exp(-0.5 * ((l - m) / (l < m ? a : b)) ** 2);
  /** the eye's three answers to one wavelength in nm (Wyman, Sloan and Shirley 2013) */
  function eye(l) {
    return [
      1.056 * bump(l, 599.8, 37.9, 31) +
        0.362 * bump(l, 442, 16, 26.7) -
        0.065 * bump(l, 501.1, 20.4, 26.2),
      0.821 * bump(l, 568.8, 46.9, 40.5) + 0.286 * bump(l, 530.9, 16.3, 31.1),
      1.217 * bump(l, 437, 11.8, 36) + 0.681 * bump(l, 459, 26, 13.8),
    ];
  }
  const linear = ([X, Y, Z]) => [
    3.2406 * X - 1.5372 * Y - 0.4986 * Z,
    -0.9689 * X + 1.8758 * Y + 0.0415 * Z,
    0.0557 * X - 0.204 * Y + 1.057 * Z,
  ];
  /** as bright as it can be shown, [r, g, b] from 0 to 1 before gamma */
  function rgb(xyz) {
    const c = linear(xyz).map((v) => Math.max(0, v)),
      hi = Math.max(...c, 1e-30);
    return c.map((v) => v / hi);
  }
  const gamma = (v) =>
    v <= 0.0031308 ? 12.92 * v : 1.055 * v ** (1 / 2.4) - 0.055;
  /** the colour to draw light in on paper; null when it is white */
  function ink(xyz) {
    if (!(xyz[0] + xyz[1] + xyz[2] > 1e-4)) return "#8b7fa8"; // nothing the eye sees
    const c = rgb(xyz);
    if (Math.min(...c) > 0.38) return null;
    // yellow and green are hard to see on paper: a little darker
    const lum = 0.21 * c[0] + 0.72 * c[1] + 0.07 * c[2],
      d = lum > 0.45 ? 0.45 / lum : 1;
    return `rgb(${c.map((v) => Math.round(255 * gamma(v * d))).join()})`;
  }
  const D65 = [0.95047, 1, 1.08883];
  const planck = (lam, T) =>
    lam ** -5 / Math.expm1((H * C) / (lam * 1.380649e-23 * T));
  /** thirty-six colours of a glowing body, [λ, share] */
  function glowing(T) {
    const out = [];
    let sum = 0;
    for (let i = 0; i < 36; i++) {
      const lam = (392 + i * 9) * 1e-9,
        p = planck(lam, T);
      sum += p;
      out.push([lam, p]);
    }
    return out.map(([l, p]) => [l, p / sum]);
  }
  // ---------------------------------------------------------------- a surface
  /** Fresnel: amplitudes [r_s, r_p, t_s, t_p], each complex, t scaled so |t|² is power */
  function fresnel(n1, n2, ci) {
    const s2 = (n1 / n2) ** 2 * (1 - ci * ci);
    if (s2 >= 1) {
      // all of it turns back, a little delayed
      const k = Math.sqrt(s2 - 1),
        ph = (a, b) => {
          const d = a * a + b * b;
          return [(a * a - b * b) / d, (-2 * a * b) / d];
        };
      return [ph(n1 * ci, n2 * k), ph(n2 * ci, n1 * k), null, null, 0];
    }
    const ct = Math.sqrt(1 - s2),
      a = n1 * ci,
      b = n2 * ct,
      c = n2 * ci,
      d = n1 * ct,
      w = Math.sqrt(b / a);
    return [
      [(a - b) / (a + b), 0],
      [(c - d) / (c + d), 0],
      [(2 * a * w) / (a + b), 0],
      [(2 * a * w) / (c + d), 0],
      ct,
    ];
  }
  /** a thin layer (or gap) between two like faces of amplitude r: all its echoes summed */
  function layer(r, half) {
    // δ = 2·half a round trip; R = −r(1 − e^{iδ})/(1 − r²e^{iδ}), T = (1 − r²)e^{iδ/2}/(…)
    const c = Math.cos(2 * half),
      s = Math.sin(2 * half),
      r2 = r * r,
      dr = 1 - r2 * c,
      di = -r2 * s,
      d = dr * dr + di * di,
      div = (x, y) => [(x * dr + y * di) / d, (y * dr - x * di) / d];
    return [
      div(r * (1 - c), -r * s),
      div((1 - r2) * Math.cos(half), (1 - r2) * Math.sin(half)),
    ];
  }
  // ---------------------------------------------------------------- shapes
  const seg = (x0, y0, x1, y1, more) => ({ seg: 1, x0, y0, x1, y1, ...more });
  /** part of a circle through (vx, 0), as high as ±h; R > 0 has its centre at larger x */
  const arc = (vx, R, h, more) =>
    Math.abs(R) > 1e5
      ? seg(vx, -h, vx, h, more)
      : {
          arc: 1,
          cx: vx + R,
          cy: 0,
          R: Math.abs(R),
          side: -Math.sign(R),
          h,
          ...more,
        };
  const sag = (R, h) =>
    Math.abs(R) > 1e5
      ? 0
      : Math.sign(R) * (Math.abs(R) - Math.sqrt(Math.max(0, R * R - h * h)));
  const poly = (pts, more) =>
    pts.map((p, i) => {
      const q = pts[(i + 1) % pts.length];
      return seg(p[0], p[1], q[0], q[1], more);
    });
  /** the thickness on the axis that leaves the rim or the middle at least as thick as t */
  function lensShape(p) {
    const h = p.h / 2,
      fix = (R) =>
        !R ? 1e9 : Math.abs(R) < h * 1.02 ? Math.sign(R) * h * 1.02 : R,
      R1 = fix(p.R1),
      R2 = fix(p.R2),
      thin = Math.min(0, -(sag(R1, h) - sag(R2, h))),
      d = p.t - thin;
    return { h, R1, R2, d, x1: -d / 2, x2: d / 2 };
  }
  const F_LINE = 587.56e-9; // the yellow line glass makers quote
  /** focal length of a real lens, thickness included */
  function focal(p, lam = F_LINE) {
    const { R1, R2, d } = lensShape(p),
      n = index(p.mat ?? "BK7", lam);
    return 1 / ((n - 1) * (1 / R1 - 1 / R2 + ((n - 1) * d) / (n * R1 * R2)));
  }
  /**
   * Rays close to the axis through faces [x, R, n after it], first face first: { f, near, far } with the
   * two foci as places along the axis. Matrices of thick lenses: height y and slope × index change in turn.
   */
  function paraxial(faces) {
    const run = (list) => {
      let y = 1,
        u = 0, // n × slope
        n = 1,
        x = list[0][0];
      for (const [at, R, after] of list) {
        y += ((at - x) * u) / n;
        x = at;
        u -= ((after - n) * y) / R;
        n = after;
      }
      return [-1 / u, x - y / u];
    };
    const [f, far] = run(faces),
      back = faces
        .map(([x, R], i) => [-x, -R, i ? faces[i - 1][2] : 1])
        .reverse();
    return { f, far, near: -run(back)[1] };
  }
  /** where parallel light meets, on both sides: { f, near, far }, or null for a part that has no focus */
  function foci(c, lam = F_LINE) {
    const p = c.props;
    let F = null;
    if (c.type === "lens" || c.type === "concave") {
      const { R1, R2, x1, x2 } = lensShape(p);
      F = paraxial([
        [x1, R1, index(p.mat ?? "BK7", lam)],
        [x2, R2, 1],
      ]);
    } else if (c.type === "ballens")
      F = paraxial([
        [-p.d / 2, p.d / 2, index(p.mat ?? "H2O", lam)],
        [p.d / 2, -p.d / 2, 1],
      ]);
    else if (c.type === "achromat") F = pair(doublet(p), lam);
    else if (c.type === "thinlens") F = { f: p.f, near: -p.f, far: p.f };
    else if (c.type === "cmirror") {
      const f = hollow(p) / 2;
      F = { f, near: -f };
    } else if (c.type === "dish") F = { f: p.f, near: -p.f };
    return F && Math.abs(F.f) < 1e4 && F.f ? F : null;
  }
  /** a curved mirror's radius: no less than its height allows; 0 is flat */
  const hollow = (p) =>
    !p.Rc ? 1e9 : Math.sign(p.Rc) * Math.max(Math.abs(p.Rc), (p.h / 2) * 1.02);
  /*
   * Kinds of part. `make` gives its surfaces in its own axes: x along the light, y
   * across it. A glass surface names the body it closes, with its normal outward.
   */
  const KINDS = {
    // the housing of a source stops light from elsewhere, and what comes back to it
    laser: {
      size: () => [0.4, 0.14],
      make: () => poly(boxPoints({ w: 0.8, h: 0.24 }), { stop: 1 }),
    },
    laserd: {
      size: () => [0.5, 0.25],
      make: () => poly(boxPoints({ w: 1, h: 0.46 }), { stop: 1 }),
    },
    sunslit: {
      size: (p) => [0.1, p.w / 2 + 0.2],
      make: (p) =>
        [-1, 1].map((k) =>
          seg(0, (k * p.w) / 2, 0, k * (p.w / 2 + 0.2), { stop: 1 })
        ),
    },
    bulb: { size: () => [0.2, 0.2] },
    collim: {
      size: (p) => [0.45, p.w / 2 + 0.12],
      make: (p) => poly(boxPoints({ w: 0.9, h: p.w + 0.24 }), { stop: 1 }),
    },
    lens: {
      size: (p) => [Math.abs(lensShape(p).d) / 2 + 0.06, p.h / 2],
      make(p) {
        const { h, R1, R2, x1, x2 } = lensShape(p),
          a = x1 + sag(R1, h),
          b = x2 + sag(R2, h),
          body = p.mat ?? "BK7";
        return [
          arc(x1, R1, h, { glass: body, out: -1 }),
          arc(x2, R2, h, { glass: body, out: 1 }),
          seg(a, h, b, h, { stop: 1 }),
          seg(a, -h, b, -h, { stop: 1 }),
        ];
      },
    },
    achromat: {
      size: (p) => [0.2, p.h / 2],
      // crown and flint cemented, their curves set so red and blue meet
      make(p) {
        const h = p.h / 2,
          D = doublet(p),
          { x1, x3 } = D;
        return [
          arc(x1, D.R1, h, { glass: "BK7", out: -1 }),
          arc(0, D.R2, h, { glass: "BK7", next: "F2", out: 1 }),
          arc(x3, D.R3, h, { glass: "F2", out: 1 }),
          seg(x1 + sag(D.R1, h), h, x3 + sag(D.R3, h), h, { stop: 1 }),
          seg(x1 + sag(D.R1, h), -h, x3 + sag(D.R3, h), -h, { stop: 1 }),
        ];
      },
    },
    thinlens: {
      size: (p) => [0.08, p.h / 2],
      make: (p) => [seg(0, -p.h / 2, 0, p.h / 2, { ideal: p.f || 1e9 })],
    },
    ballens: {
      size: (p) => [p.d / 2, p.d / 2],
      make: (p) => [
        {
          arc: 1,
          cx: 0,
          cy: 0,
          R: p.d / 2,
          side: 0,
          h: 9,
          glass: p.mat ?? "H2O",
        },
      ],
    },
    prism: {
      size: (p) => [p.a / 2, (p.a * Math.sqrt(3)) / 4],
      make: (p) => poly(prismPoints(p), { glass: p.mat ?? "SF10" }),
    },
    block: {
      size: (p) => [p.w / 2, p.h / 2],
      make: (p) => poly(boxPoints(p), { glass: p.mat ?? "BK7" }),
    },
    guide: {
      size: (p) => [
        Math.min(p.R + p.w / 2, p.R * 1.02) / 2 + 0.1,
        Math.min(p.R + p.w / 2, p.R * 1.02) / 2 + 0.1,
      ],
      // a rod of glass bent through a quarter turn, then on
      make: (p) => poly(guidePoints(p), { glass: p.mat ?? "BK7" }),
    },
    mirror: {
      size: (p) => [0.08, p.h / 2],
      make: (p) => [
        seg(0, -p.h / 2, 0, p.h / 2, { mirror: p.R, push: p.nm * 1e-9 }),
      ],
    },
    piezo: {
      size: (p) => [0.5, Math.max(0.3, p.h / 2)],
      make: (p, c) => [
        seg(0, -p.h / 2, 0, p.h / 2, {
          mirror: p.R,
          push: p.k * 1e-9 * volts(c),
        }),
      ],
    },
    cmirror: {
      size: (p) => [0.1 + Math.abs(sag(hollow(p), p.h / 2)), p.h / 2],
      make: (p) => [arc(0, -hollow(p), p.h / 2, { mirror: p.R })],
    },
    dish: {
      size: (p) => [0.1 + p.h ** 2 / (16 * Math.abs(p.f || 1e9)), p.h / 2],
      make: (p) => [
        p.f
          ? { dish: 1, f: p.f, h: p.h / 2, mirror: p.R }
          : seg(0, -p.h / 2, 0, p.h / 2, { mirror: p.R }),
      ],
    },
    corner: {
      size: (p) => [p.h / 4 + 0.05, p.h / 2],
      make: (p) => [
        seg(-p.h / 4, p.h / 2, p.h / 4, 0, { mirror: p.R }),
        seg(p.h / 4, 0, -p.h / 4, -p.h / 2, { mirror: p.R }),
      ],
    },
    splitter: {
      size: (p) => [0.08, p.h / 2],
      make: (p) => [seg(0, -p.h / 2, 0, p.h / 2, { split: p.R })],
    },
    polariser: {
      size: (p) => [0.08, p.h / 2],
      make: (p) => [
        seg(0, -p.h / 2, 0, p.h / 2, { pol: (p.ax * Math.PI) / 180 }),
      ],
    },
    plate: {
      size: (p) => [0.08, p.h / 2],
      make: (p) => [
        seg(0, -p.h / 2, 0, p.h / 2, {
          slow: (p.ax * Math.PI) / 180,
          ret: (lam) => (TAU * p.nm * 1e-9) / lam,
        }),
      ],
    },
    pockels: {
      size: (p) => [0.5, Math.max(0.3, p.h / 2)],
      make: (p, c) => [
        seg(0, -p.h / 2, 0, p.h / 2, {
          slow: Math.PI / 4,
          ret: () => (Math.PI * volts(c)) / p.Vpi,
        }),
      ],
    },
    faraday: {
      size: (p) => [0.4, p.h / 2],
      make: (p) => [
        seg(0, -p.h / 2, 0, p.h / 2, {
          turn: (p.V * p.B * p.l * Math.PI) / 180,
        }),
      ],
    },
    filter: {
      size: (p) => [0.08, p.h / 2],
      make: (p) => [
        seg(0, -p.h / 2, 0, p.h / 2, { band: [p.nm * 1e-9, p.wide * 1e-9] }),
      ],
    },
    grating: {
      size: (p) => [0.08, p.h / 2],
      make: (p) => [
        seg(0, -p.h / 2, 0, p.h / 2, { pitch: 1e-3 / p.lines, open: p.open }),
      ],
    },
    slits: {
      size: (p) => [0.08, p.h / 2],
      make: (p) => [
        seg(0, -p.h / 2, 0, p.h / 2, {
          slits: Math.max(1, Math.round(p.n)),
          a: p.a * 1e-6,
          // slits wider than their distance run together into one
          d: Math.max(p.d, p.a) * 1e-6,
        }),
      ],
    },
    soap: {
      size: (p) => [0.08, p.h / 2],
      make: (p) => [
        seg(0, -p.h / 2, 0, p.h / 2, { film: p.nm * 1e-9, n: p.n }),
      ],
    },
    etalon: {
      size: (p) => [0.12, p.h / 2],
      make: (p) => [
        seg(0, -p.h / 2, 0, p.h / 2, { film: p.gap * 1e-6, R: p.R }),
      ],
    },
    iris: {
      size: (p) => [0.08, p.h / 2],
      make: (p) =>
        p.gap >= p.h
          ? []
          : [
              seg(0, p.gap / 2, 0, p.h / 2, { stop: 1 }),
              seg(0, -p.h / 2, 0, -p.gap / 2, { stop: 1 }),
            ],
    },
    catcher: {
      size: (p) => [0.12, p.h / 2],
      make: (p) => [seg(0, -p.h / 2, 0, p.h / 2, { screen: 1 })],
    },
  };
  const prismPoints = ({ a, apex }) => {
    const w = a * Math.tan((Math.min(170, apex) * Math.PI) / 360),
      h = (a * Math.sqrt(3)) / 2,
      b = Math.min(a, w * Math.sqrt(3));
    return [
      [-b / 2, -h / 2],
      [b / 2, -h / 2],
      [0, h / 2],
    ];
  };
  const boxPoints = ({ w, h }) => [
    [-w / 2, -h / 2],
    [w / 2, -h / 2],
    [w / 2, h / 2],
    [-w / 2, h / 2],
  ];
  function guidePoints(p) {
    const n = 48,
      a = [],
      b = [],
      w = Math.min(p.w, p.R) / 2,
      o = p.R / 2;
    for (let i = 0; i <= n; i++) {
      const t = -Math.PI / 2 + ((Math.PI / 2) * i) / n;
      a.push([-o + (p.R + w) * Math.cos(t), o + (p.R + w) * Math.sin(t)]);
      b.push([-o + (p.R - w) * Math.cos(t), o + (p.R - w) * Math.sin(t)]);
    }
    return [...a, ...b.reverse()];
  }
  /**
   * Curves of a crown and flint pair whose focal length is f and whose red and blue foci fall together.
   * Thin lenses give the first guess, φ₁/V₁ + φ₂/V₂ = 0; Newton's method then finds the two powers for
   * the real thicknesses. A pair can be no steeper than its height allows: f is at least 2.4 of it.
   */
  const pairs = new Map();
  function doublet(p) {
    const key = p.f + " " + p.h;
    let D = pairs.get(key);
    if (D) return D;
    const V = (m) =>
        (index(m, F_LINE) - 1) / (index(m, 486.13e-9) - index(m, 656.27e-9)),
      V1 = V("BK7"),
      V2 = V("F2"),
      f = Math.sign(p.f || 1) * Math.max(Math.abs(p.f), p.h * 2.4),
      h = p.h / 2,
      shape = ([P1, P2]) => {
        const k1 = P1 / f / (index("BK7", F_LINE) - 1),
          k2 = P2 / f / (index("F2", F_LINE) - 1),
          R1 = 1 / (0.58 * k1), // near the bending with the least spherical error
          R2 = 1 / (1 / R1 - k1),
          R3 = 1 / (1 / R2 - k2),
          t1 = Math.max(0.03, sag(R1, h) - sag(R2, h) + 0.03),
          t2 = Math.max(0.03, sag(R2, h) - sag(R3, h) + 0.03);
        return { R1, R2, R3, x1: -t1 - 0.02, x3: t2 + 0.04 };
      },
      miss = (P) => {
        const S = shape(P);
        return [
          f / pair(S).f - 1,
          (pair(S, 656.27e-9).far - pair(S, 486.13e-9).far) / f,
        ];
      };
    let P = [V1 / (V1 - V2), -V2 / (V1 - V2)];
    for (let i = 0; i < 20; i++) {
      const [a, b] = miss(P),
        e = 1e-5,
        [a1, b1] = miss([P[0] + e, P[1]]),
        [a2, b2] = miss([P[0], P[1] + e]),
        m = [(a1 - a) / e, (a2 - a) / e, (b1 - b) / e, (b2 - b) / e],
        det = m[0] * m[3] - m[1] * m[2],
        off = Math.hypot(a, b);
      if (off < 1e-12) break;
      // a step that makes it worse is halved
      for (let k = 1; k > 1e-3; k /= 2) {
        const Q = [
          P[0] - (k * (m[3] * a - m[1] * b)) / det,
          P[1] - (k * (m[0] * b - m[2] * a)) / det,
        ];
        if (!(Math.hypot(...miss(Q)) < off)) continue;
        P = Q;
        break;
      }
    }
    D = { ...shape(P), f };
    if (pairs.size > 200) pairs.clear();
    pairs.set(key, D);
    return D;
  }
  const pair = (D, lam = F_LINE) =>
    paraxial([
      [D.x1, D.R1, index("BK7", lam)],
      [0, D.R2, index("F2", lam)],
      [D.x3, D.R3, 1],
    ]);
  const volts = (c) => {
    const b = ckt.at?.get(c.id);
    return b?.n && ckt.board ? ckt.board.v(b) : 0;
  };
  const has = (c) => c.type in KINDS;
  const angle = (c) => ((c.r ?? 0) * 90 + (c.props.deg ?? 0)) * (Math.PI / 180);
  // ---------------------------------------------------------------- where light starts
  /** the lamp or tube a collimator looks at */
  function lampOf(c) {
    let best = null,
      far = 10 * ckt.u;
    for (const o of ckt.comps)
      if (["gastube", "lamp", "led"].includes(o.type)) {
        const d = Math.hypot(o.x - c.x, o.y - c.y);
        if (d < far) [best, far] = [o, d];
      }
    return best;
  }
  function lampLight(o) {
    if (!o) return [[], 0];
    const S = stateOf(o);
    if (!S) return [[], 0];
    if (o.type === "gastube") {
      const lines = tubeLines(ckt.at?.get(o.id) ?? o).map(([lam, n]) => [
          lam,
          (n * H * C) / lam,
        ]),
        all = lines.reduce((s, x) => s + x[1], 0);
      // the brightest 40 lines; each keeps its true place and share
      return [
        lines
          .sort((a, b) => b[1] - a[1])
          .slice(0, 40)
          .map(([l, p]) => [l, p / (all || 1)]),
        all,
      ];
    }
    const W = lightOf(ckt.at?.get(o.id) ?? o);
    if (!(W > 1e-9)) return [[], 0];
    if (o.type === "led") {
      const out = [];
      for (let i = -3; i <= 3; i++)
        out.push([
          (o.props.nm + 7 * i) * 1e-9,
          Math.exp(-((7 * i) ** 2) / 200),
        ]);
      const s = out.reduce((a, x) => a + x[1], 0);
      return [out.map(([l, p]) => [l, p / s]), W];
    }
    return [glowing(Math.max(900, S.T || 2700)), W];
  }
  /** power a laser diode sends out: nothing until its threshold, then in proportion */
  const diodeLight = (c) => {
    const b = ckt.at?.get(c.id),
      i = b?.S?.ij ?? 0;
    return Math.max(0, i - c.props.Ith / 1000) * c.props.slope;
  };
  /** every source: { c, light: [[λ, share]], P, rays: [[x, y, dx, dy]], pol, Lc } */
  function sources() {
    const out = [];
    for (const c of ckt.comps) {
      const p = c.props,
        th = angle(c),
        co = Math.cos(th),
        si = Math.sin(th),
        at = (x, y) => [c.x + co * x - si * y, c.y + si * x + co * y, co, si],
        beam = (x, w, n) =>
          w > 0
            ? Array.from({ length: n }, (_, i) =>
                at(x, w * ((i + 0.5) / n - 0.5))
              )
            : [at(x, 0)];
      if (c.type === "laser")
        out.push({
          c,
          light: [[p.nm * 1e-9, 1]],
          P: p.P / 1000,
          rays: beam(0.41, p.w, 21),
          pol: (p.pol * Math.PI) / 180,
          Lc: p.Lc,
        });
      else if (c.type === "laserd")
        out.push({
          c,
          light: [[p.nm * 1e-9, 1]],
          P: diodeLight(c),
          rays: beam(0.51, 0, 1),
          pol: 0,
          Lc: 0.5,
        });
      else if (c.type === "sunslit")
        out.push({
          c,
          light: glowing(5772),
          P: 1000 * p.w * 0.01,
          rays: beam(0.02, p.w, p.w > 0.12 ? 9 : 2),
          Lc: 0,
        });
      else if (c.type === "bulb") {
        const n = Math.round(Math.min(720, p.n)),
          half = Math.min(360, p.fan) * (Math.PI / 360);
        out.push({
          c,
          light: p.nm > 0 ? [[p.nm * 1e-9, 1]] : glowing(2850),
          P: p.P,
          rays: Array.from({ length: n }, (_, i) => {
            const a = th + half * ((2 * (i + 0.5)) / n - 1);
            return [c.x, c.y, Math.cos(a), Math.sin(a)];
          }),
          Lc: 0,
          fan: 1,
        });
      } else if (c.type === "collim") {
        const o = lampOf(c),
          [light, W] = lampLight(o),
          d = o ? Math.max(0.05, Math.hypot(o.x - c.x, o.y - c.y)) : 1;
        out.push({
          c,
          light,
          // what its front lens, 5 cm across, catches of light that goes every way
          P: W * share(0.025, d),
          rays: beam(0.46, p.w, p.w > 0.12 ? 9 : 2),
          Lc: 0,
        });
      }
    }
    return out.filter((s) => s.P > 1e-15 && s.light.length);
  }
  // ---------------------------------------------------------------- the scene
  /** moving things that stop light */
  function shadows() {
    const out = [];
    for (const p of parts) {
      if (isBob(p) || p.type === "ball") {
        const at = posOf(p.id);
        if (at) out.push([at[0], at[1], E.bobSize(p)]);
      } else if (isBody(p)) {
        const at = posOf(p.id);
        if (at) out.push([at[0], at[1], p.props.w / 2, p.props.h / 2]);
      }
    }
    return out;
  }
  /** `but`: a part that is left out */
  function scene(dark, but) {
    const S = [];
    let id = 0;
    const add = (s, c, co, si) => {
      const X = (x, y) => c.x + co * x - si * y,
        Y = (x, y) => c.y + si * x + co * y,
        t = { ...s, id: ++id, c, co, si };
      if (s.seg)
        Object.assign(t, {
          x0: X(s.x0, s.y0),
          y0: Y(s.x0, s.y0),
          x1: X(s.x1, s.y1),
          y1: Y(s.x1, s.y1),
        });
      if (s.arc) Object.assign(t, { cx: X(s.cx, s.cy), cy: Y(s.cx, s.cy) });
      S.push(t);
    };
    for (const c of ckt.comps) {
      const K = KINDS[c.type];
      if (K?.make && c !== but) {
        const th = angle(c),
          co = Math.cos(th),
          si = Math.sin(th);
        for (const s of K.make(c.props, c)) add(s, c, co, si);
      } else if (c.type === "wall") {
        // a pane of glass, or something light does not come through
        const [x, y] = Frames.spot(c),
          a = (c.props.deg * Math.PI) / 180,
          [w, h] = [c.props.w / 2, c.props.thick / 200],
          clear = c.props.mat === "glass",
          at = { ...c, x, y };
        for (const s of poly([[-w, -h], [w, -h], [w, h], [-w, h]], clear ? { glass: "BK7" } : { stop: 1 })) // prettier-ignore
          add(s, at, Math.cos(a), Math.sin(a));
      } else if (c.type === "bm") {
        // a screen or a foil stops light, wherever it stands
        for (const l of Vacuum.stops(c)) add(seg(...l, { stop: 1 }), c, 1, 0);
      } else if (["photodiode", "solar", "ldr"].includes(c.type))
        add(
          { arc: 1, cx: 0, cy: 0, R: 0.3, side: 0, h: 9, sensor: 1 },
          c,
          1,
          0
        );
      else if (c.type === "tub") {
        const B = tubOf(c);
        if (B.level > 0.005 && isWater(B.main)) {
          const at = { x: 0, y: 0 },
            box = [
              [B.x0, B.y0],
              [B.x0 + B.W, B.y0],
              [B.x0 + B.W, B.top],
              [B.x0, B.top],
            ];
          for (const s of poly(box, { glass: "H2O", tub: 1 }))
            add({ ...s, c }, at, 1, 0);
        }
      }
    }
    for (const [x, y, a, b] of dark) {
      const at = { x, y };
      if (b === undefined)
        add({ arc: 1, cx: 0, cy: 0, R: a, side: 0, h: 9, stop: 1 }, at, 1, 0);
      else
        for (const s of poly(boxPoints({ w: 2 * a, h: 2 * b }), { stop: 1 }))
          add(s, at, 1, 0);
    }
    return S;
  }
  /** the glass bodies a point is inside of, outermost first */
  function within(S, x, y) {
    const cross = new Map();
    for (const s of S) {
      if (!s.glass && !(s.stop && KINDS[s.c?.type]?.make)) continue;
      // count crossings of a ray in an odd direction
      const hit = [];
      crossings(s, x, y, 0.8137, 0.5813, hit);
      if (hit.length) {
        const c = s.of ?? s.c;
        cross.set(c, (cross.get(c) ?? 0) + hit.length);
      }
    }
    const out = [];
    for (const [c, n] of cross)
      if (n % 2) {
        const g = S.find((s) => (s.of ?? s.c) === c && s.glass);
        if (g) out.push(g.glass);
      }
    return out;
  }
  /** distances along a ray at which it crosses a surface */
  function crossings(s, x, y, dx, dy, out) {
    if (s.seg) {
      const ex = s.x1 - s.x0,
        ey = s.y1 - s.y0,
        d = dx * ey - dy * ex;
      if (Math.abs(d) < 1e-14) return;
      const ax = s.x0 - x,
        ay = s.y0 - y,
        u = (ax * dy - ay * dx) / d;
      if (u < 0 || u > 1) return;
      const t = (ax * ey - ay * ex) / d;
      if (t > EPS) out.push(t);
    } else if (s.arc) {
      const ax = x - s.cx,
        ay = y - s.cy,
        b = ax * dx + ay * dy,
        q = b * b - (ax * ax + ay * ay - s.R * s.R);
      if (q < 0) return;
      const r = Math.sqrt(q);
      for (const t of [-b - r, -b + r]) {
        if (t <= EPS) continue;
        if (s.side) {
          const hx = ax + t * dx,
            hy = ay + t * dy;
          if ((hx * s.co + hy * s.si) * s.side < 0) continue;
          if (Math.abs(-hx * s.si + hy * s.co) > s.h) continue;
        }
        out.push(t);
      }
    } else if (s.dish) {
      // x = −y²/4f in its own axes
      const X = (x - s.c.x) * s.co + (y - s.c.y) * s.si,
        Y = -(x - s.c.x) * s.si + (y - s.c.y) * s.co,
        ux = dx * s.co + dy * s.si,
        uy = -dx * s.si + dy * s.co,
        A = uy * uy,
        B = 2 * Y * uy + 4 * s.f * ux,
        D = Y * Y + 4 * s.f * X;
      const roots =
        A < 1e-18
          ? [-D / B]
          : (() => {
              const q = B * B - 4 * A * D;
              if (q < 0) return [];
              const w = -(B + (B < 0 ? -1 : 1) * Math.sqrt(q)) / 2;
              return [w / A, w ? D / w : NaN];
            })();
      for (const t of roots)
        if (t > EPS && Math.abs(Y + t * uy) <= s.h) out.push(t);
    }
  }
  /** how far along a ray it first meets a surface; Infinity if it does not */
  function first(s, x, y, dx, dy) {
    if (s.seg) {
      const ex = s.x1 - s.x0,
        ey = s.y1 - s.y0,
        d = dx * ey - dy * ex;
      if (d < 1e-14 && d > -1e-14) return Infinity;
      const ax = s.x0 - x,
        ay = s.y0 - y,
        u = (ax * dy - ay * dx) / d;
      if (u < 0 || u > 1) return Infinity;
      const t = (ax * ey - ay * ex) / d;
      return t > EPS ? t : Infinity;
    }
    if (s.arc) {
      const ax = x - s.cx,
        ay = y - s.cy,
        b = ax * dx + ay * dy,
        q = b * b - (ax * ax + ay * ay - s.R * s.R);
      if (q < 0) return Infinity;
      const w = Math.sqrt(q);
      for (let k = -1; k < 2; k += 2) {
        const t = -b + k * w;
        if (t <= EPS) continue;
        if (s.side) {
          const hx = ax + t * dx,
            hy = ay + t * dy;
          if ((hx * s.co + hy * s.si) * s.side < 0) continue;
          if (Math.abs(-hx * s.si + hy * s.co) > s.h) continue;
        }
        return t;
      }
      return Infinity;
    }
    found.length = 0;
    crossings(s, x, y, dx, dy, found);
    return found.length ? Math.min(...found) : Infinity;
  }
  const found = [];
  /** unit normal at a point, and the direction along the surface */
  function normal(s, x, y) {
    if (s.seg) {
      const ex = s.x1 - s.x0,
        ey = s.y1 - s.y0,
        l = Math.hypot(ex, ey);
      return [ey / l, -ex / l];
    }
    if (s.arc) return [(x - s.cx) / s.R, (y - s.cy) / s.R];
    const Y = -(x - s.c.x) * s.si + (y - s.c.y) * s.co,
      a = 2 * s.f,
      l = Math.hypot(a, Y),
      nx = a / l,
      ny = Y / l;
    return [nx * s.co - ny * s.si, nx * s.si + ny * s.co];
  }
  // ---------------------------------------------------------------- tracing
  const FAR = 60, // m: light that meets nothing is drawn this far
    MOST = 60000, // pieces of ray in one picture
    LEAST = 1e-4; // a branch with less than this share of its ray is dropped
  /** follows every ray; gives { lines, hits } */
  function trace(src, S) {
    const lines = [],
      hits = [];
    // glass bodies need their outward normals: for polygons, their turning sense
    for (let k = 0; k < src.length; k++) {
      const s = src[k];
      s.xyz = s.light.map(([lam]) => eye(lam * 1e9));
      // the eye takes the colour of the lamp itself for white
      if (s.light.length > 20) {
        const w = [0, 1, 2].map((q) =>
          s.light.reduce((sum, l, i) => sum + l[1] * s.xyz[i][q], 0)
        );
        s.xyz = s.xyz.map((e) => e.map((v, q) => (v * D65[q] * w[1]) / w[q]));
      }
      s.inks = s.xyz.map(ink);
      const inside = s.rays.length ? within(S, s.rays[0][0], s.rays[0][1]) : [];
      for (let li = 0; li < s.light.length; li++) {
        const [lam, frac] = s.light[li];
        s.rays.forEach((r, idx) => {
          const E0 = Math.sqrt((s.P * frac) / s.rays.length);
          // light with no direction of its own: two waves that never add, one each way
          const pols = s.pol === undefined ? [0, 1] : [2];
          for (const q of pols) {
            const a = q === 2 ? s.pol : q ? Math.PI / 2 : 0,
              E1 = q === 2 ? E0 : E0 * Math.SQRT1_2;
            follow(
              {
                x: r[0],
                y: r[1],
                dx: r[2],
                dy: r[3],
                sr: E1 * Math.sin(a),
                si: 0,
                pr: E1 * Math.cos(a),
                pi: 0,
                L: 0,
                med: inside,
                idx,
                sig: q + 1,
                gain: 1,
                deep: 0,
                k,
                li,
                lam,
                q,
                room: 40000 / (s.rays.length * s.light.length * 2),
              },
              S,
              lines,
              hits,
              E0 * E0
            );
          }
        });
      }
    }
    return { lines, hits };
  }
  function follow(start, S, lines, hits, P0) {
    const stack = [start];
    while (stack.length) {
      const r = stack.pop();
      let best = Infinity,
        s = null;
      for (let i = 0; i < S.length; i++) {
        const t = first(S[i], r.x, r.y, r.dx, r.dy);
        if (t < best) {
          best = t;
          s = S[i];
        }
      }
      const n1 = r.med.length ? index(r.med[r.med.length - 1], r.lam) : 1;
      if (!n1) continue; // the glass swallows this colour
      const len = s ? best : FAR,
        x = r.x + len * r.dx,
        y = r.y + len * r.dy,
        P = r.sr * r.sr + r.si * r.si + r.pr * r.pr + r.pi * r.pi;
      lines.push({ r, x1: x, y1: y, P });
      if (!s || lines.length > MOST) continue;
      const L = r.L + n1 * len;
      if (s.stop) continue;
      if (s.screen || s.sensor) {
        const u = s.screen ? -(x - s.c.x) * s.si + (y - s.c.y) * s.co : 0;
        hits.push({ r, s, x, y, u, L, P });
        continue;
      }
      meet(r, s, x, y, L, n1, P0, stack);
    }
  }
  const times = (r, a, b) => [
    r.sr * a[0] - r.si * a[1],
    r.sr * a[1] + r.si * a[0],
    r.pr * b[0] - r.pi * b[1],
    r.pr * b[1] + r.pi * b[0],
  ];
  /** what one surface does to one ray */
  function meet(r, s, x, y, L, n1, P0, stack) {
    let [nx, ny] = normal(s, x, y);
    let ci = -(r.dx * nx + r.dy * ny);
    const send = (dx, dy, E, tag, more) => {
      const P =
        (E[0] ** 2 + E[1] ** 2 + E[2] ** 2 + E[3] ** 2) * (more?.gain ?? 1);
      if (!(P * r.gain > LEAST * P0) || r.deep > 400) return;
      const l = Math.hypot(dx, dy);
      stack.push({
        x,
        y,
        dx: dx / l,
        dy: dy / l,
        sr: E[0],
        si: E[1],
        pr: E[2],
        pi: E[3],
        L: L + (more?.L ?? 0),
        med: more?.med ?? r.med,
        idx: more?.idx ?? r.idx,
        sig: (Math.imul(r.sig, 31) + s.id * 1024 + tag) | 0,
        gain: r.gain * (more?.gain ?? 1),
        deep: r.deep + 1,
        k: r.k,
        li: r.li,
        lam: r.lam,
        q: r.q,
        of: more?.of ?? r.of,
        room: r.room,
      });
    };
    const E = [r.sr, r.si, r.pr, r.pi],
      through = (E2, more) => send(r.dx, r.dy, E2, 1, more),
      back = (E2, more) =>
        send(r.dx + 2 * ci * nx, r.dy + 2 * ci * ny, E2, 2, more);
    if (s.glass) {
      // which side: `out` is where the outside lies along the part's own axis
      let going;
      if (s.out !== undefined)
        going = (r.dx * s.co + r.dy * s.si) * s.out > 0 ? "out" : "in";
      else if (s.arc) going = ci > 0 ? "in" : "out";
      else going = ci > 0 ? "in" : "out"; // corners run anticlockwise: normal is outward
      if (ci < 0) [nx, ny, ci] = [-nx, -ny, -ci];
      let med;
      const drop = (m) => {
        const i = r.med.lastIndexOf(m);
        return i < 0 ? r.med : [...r.med.slice(0, i), ...r.med.slice(i + 1)];
      };
      if (going === "in")
        med = s.next ? [...drop(s.next), s.glass] : [...r.med, s.glass];
      else med = s.next ? [...drop(s.glass), s.next] : drop(s.glass);
      const n2 = med.length ? index(med[med.length - 1], r.lam) : 1;
      if (!n2) return;
      if (n2 === n1) return through(E, { med });
      const [rs, rp, ts, tp, ct] = fresnel(n1, n2, ci);
      back(times(r, rs, rp));
      if (ts) {
        const e = n1 / n2;
        send(
          e * r.dx + (e * ci - ct) * nx,
          e * r.dy + (e * ci - ct) * ny,
          times(r, ts, tp),
          1,
          { med }
        );
      }
      return;
    }
    if (ci < 0) [nx, ny, ci] = [-nx, -ny, -ci];
    // along the surface, the way its own +y runs; p leans along it with this sign
    const tx = -s.si,
      ty = s.co,
      lean = r.dy * tx - r.dx * ty > 0 ? 1 : -1;
    if (s.mirror !== undefined || s.split !== undefined) {
      const R = Math.min(1, s.mirror ?? s.split),
        a = Math.sqrt(R);
      // pushed by a few nanometres: only the length of the path can tell
      const side = r.dx * s.co + r.dy * s.si > 0 ? 1 : -1;
      back(times(r, [-a, 0], [a, 0]), {
        L: s.push ? 2 * s.push * ci * side : 0,
      });
      if (s.split !== undefined) {
        const t = Math.sqrt(1 - R);
        // a loss-free splitter: what goes through is a quarter wave from what turns back
        through(times(r, [0, t], [0, t]));
      }
    } else if (s.pol !== undefined || s.ret) {
      const a = s.pol ?? s.slow,
        us = Math.sin(a),
        up = Math.cos(a) * lean,
        ar = E[0] * us + E[2] * up,
        ai = E[1] * us + E[3] * up;
      if (s.pol !== undefined)
        return through([ar * us, ai * us, ar * up, ai * up]);
      const br = -E[0] * up + E[2] * us,
        bi = -E[1] * up + E[3] * us,
        G = s.ret(r.lam),
        c = Math.cos(G),
        d = Math.sin(G),
        cr = ar * c - ai * d,
        c1 = ar * d + ai * c;
      through([
        cr * us - br * up,
        c1 * us - bi * up,
        cr * up + br * us,
        c1 * up + bi * us,
      ]);
    } else if (s.turn !== undefined) {
      // turned in the room's own sense, so it does not undo itself on the way back
      const c = Math.cos(s.turn),
        d = Math.sin(s.turn) * lean;
      through([
        E[0] * c + E[2] * d,
        E[1] * c + E[3] * d,
        E[2] * c - E[0] * d,
        E[3] * c - E[1] * d,
      ]);
    } else if (s.band) {
      const f = Math.exp(
        -2 * Math.LN2 * ((r.lam - s.band[0]) / s.band[1]) ** 2
      );
      through(times(r, [f, 0], [f, 0]));
    } else if (s.film !== undefined) {
      let half, a, b;
      if (s.R !== undefined) {
        half = (TAU * s.film * ci) / r.lam;
        a = b = -Math.sqrt(s.R);
        b = -a;
      } else {
        const st = Math.sqrt(1 - ci * ci) / s.n,
          ct = Math.sqrt(1 - st * st);
        half = (TAU * s.n * s.film * ct) / r.lam;
        a = (ci - s.n * ct) / (ci + s.n * ct);
        b = (s.n * ci - ct) / (s.n * ci + ct);
      }
      const A = layer(a, half),
        B = layer(b, half);
      back(times(r, A[0], B[0]));
      through(times(r, A[1], B[1]));
    } else if (s.ideal !== undefined) {
      const X = r.dx * s.co + r.dy * s.si,
        Y = r.dx * tx + r.dy * ty,
        u = (x - s.c.x) * tx + (y - s.c.y) * ty,
        side = X > 0 ? 1 : -1,
        m = Y / Math.abs(X) - u / s.ideal;
      send(side * s.co + m * tx, side * s.si + m * ty, E, 1, {
        L: -(u * u) / (2 * s.ideal),
      });
    } else if (s.pitch) {
      const in_ = r.dx * tx + r.dy * ty,
        side = r.dx * s.co + r.dy * s.si > 0 ? 1 : -1,
        u = (x - s.c.x) * tx + (y - s.c.y) * ty;
      for (let m = -9; m <= 9; m++) {
        const k = in_ + (m * r.lam) / s.pitch;
        if (Math.abs(k) >= 1) continue;
        const b = Math.PI * m * s.open,
          a = s.open * (b ? Math.sin(b) / b : 1),
          c = Math.sqrt(1 - k * k) * side;
        send(
          c * s.co + k * tx,
          c * s.si + k * ty,
          times(r, [a, 0], [a, 0]),
          m + 20,
          { L: (m * r.lam * u) / s.pitch }
        );
      }
    } else if (s.slits) {
      const u = (x - s.c.x) * tx + (y - s.c.y) * ty;
      if (Math.abs(u) > 0.03) return;
      const in_ = r.dx * tx + r.dy * ty,
        side = r.dx * s.co + r.dy * s.si > 0 ? 1 : -1,
        wide = s.slits > 1 ? s.slits * s.d : s.a,
        reach = Math.min(0.96, (3.2 * r.lam) / s.a),
        n =
          Math.round(
            Math.max(
              61,
              Math.min(r.of ? 121 : 1201, r.room, (24 * reach * wide) / r.lam)
            )
          ) | 1,
        amp = [];
      let sum = 0;
      for (let j = 0; j < n; j++) {
        const k = in_ + reach * ((2 * j) / (n - 1) - 1);
        const q = (Math.PI * (k - in_)) / r.lam,
          b = q * s.a,
          g = q * s.d,
          one = Math.abs(b) < 1e-9 ? 1 : Math.sin(b) / b,
          sg = Math.sin(g),
          all =
            s.slits < 2
              ? 1
              : Math.abs(sg) < 1e-9
                ? Math.cos(s.slits * g) / Math.cos(g)
                : Math.sin(s.slits * g) / (s.slits * sg);
        amp.push([k, one * all]);
        if (Math.abs(k) < 1) sum += (one * all) ** 2;
      }
      // of a beam a millimetre across, this much gets through
      const pass = Math.min(1, (s.slits * s.a) / 1e-3);
      for (let j = 0; j < n; j++) {
        const [k, a] = amp[j];
        if (Math.abs(k) >= 1 || !a) continue;
        const c = Math.sqrt(1 - k * k) * side,
          f = a * Math.sqrt(pass / sum);
        send(
          c * s.co + k * tx,
          c * s.si + k * ty,
          times(r, [f, 0], [f, 0]),
          3,
          {
            idx: r.idx * 2003 + j,
            gain: n / pass,
            of: n,
          }
        );
      }
    }
  }
  // ---------------------------------------------------------------- waves that meet
  /** adds the waves of one ray that run on the same line; gives their power */
  function together(list, src) {
    const { lam } = list[0].r,
      Lc = src[list[0].r.k].Lc,
      k = TAU / lam;
    let P = 0;
    for (let i = 0; i < list.length; i++) {
      const a = list[i].r;
      P += list[i].P;
      for (let j = 0; j < i; j++) {
        const b = list[j].r,
          dL = list[i].L - list[j].L,
          see = Lc > 0 ? Math.exp(-((dL / Lc) ** 2)) : 0;
        if (!see) continue;
        const re = a.sr * b.sr + a.si * b.si + a.pr * b.pr + a.pi * b.pi,
          im = a.si * b.sr - a.sr * b.si + (a.pi * b.pr - a.pr * b.pi);
        P += 2 * see * (re * Math.cos(k * dL) - im * Math.sin(k * dL));
      }
    }
    return Math.max(0, P);
  }
  const near = (v) => Math.round(v * 1e6);
  function merge(list, src, key, L) {
    if (!src.some((s) => s.Lc > 0)) return list;
    const groups = new Map(),
      out = [];
    for (const h of list) {
      if (!(src[h.r.k].Lc > 0)) {
        out.push(h);
        continue;
      }
      h.L = L(h);
      const k = key(h),
        g = groups.get(k);
      if (g) g.push(h);
      else {
        const list1 = [h];
        groups.set(k, list1);
        out.push(list1);
      }
    }
    return out.map((g) =>
      Array.isArray(g)
        ? g.length < 2
          ? g[0]
          : { ...g[0], P: together(g, src) }
        : g
    );
  }
  const BINS = 300;
  /** light on a screen: power a metre in each bin, and its colour */
  function expose(hits, src, c) {
    const h = c.props.h,
      out = {
        P: new Float64Array(BINS),
        xyz: new Float64Array(3 * BINS),
        W: 0,
      },
      put = (a, b, P, col) => {
        // spread evenly between two places, at least one bin wide
        let x0 = (a / h + 0.5) * BINS,
          x1 = (b / h + 0.5) * BINS;
        if (x1 - x0 < 1) {
          x0 = (x0 + x1) / 2 - 0.5;
          x1 = x0 + 1;
        }
        const w = ((P / (x1 - x0)) * BINS) / h;
        for (
          let k = Math.max(0, Math.floor(x0));
          k < Math.min(BINS, Math.ceil(x1));
          k++
        ) {
          const v = w * (Math.min(k + 1, x1) - Math.max(k, x0));
          out.P[k] += v;
          for (let q = 0; q < 3; q++)
            out.xyz[3 * k + q] += v * Math.max(0, col[q]);
        }
      };
    const runs = new Map();
    for (const x of hits) {
      out.W += x.P;
      const s = src[x.r.k],
        alone = s.rays.length < 3 && !x.r.of,
        key = alone
          ? `${x.r.k} ${x.r.idx} ${x.r.sig}`
          : `${x.r.k} ${x.r.li} ${x.r.sig}`;
      if (!runs.has(key)) runs.set(key, []);
      runs.get(key).push([alone && s.light.length > 20 ? x.r.li : x.r.idx, x]);
    }
    for (const run of runs.values()) {
      run.sort((a, b) => a[0] - b[0]);
      const cells = run.map(([i, x], n) => {
        const s = src[x.r.k],
          joined = s.light.length > 20 || x.r.of || s.rays.length > 2,
          half = (o) =>
            joined && o && Math.abs(o[0] - i) === 1 ? (x.u + o[1].u) / 2 : null;
        let a = half(run[n - 1]),
          b = half(run[n + 1]);
        a ??= b === null ? x.u : 2 * x.u - b;
        b ??= 2 * x.u - a;
        return { x, a, b, col: src[x.r.k].xyz[x.r.li] };
      });
      if (run[0][1].r.of) {
        // a pattern that was sampled ray by ray runs straight from one sample to the next
        const thick = cells.map(({ x, a, b }) => x.P / Math.abs(b - a)),
          parts = [];
        let sum = 0,
          all = 0;
        cells.forEach(({ x, a, b, col }, n) => {
          all += x.P;
          for (const [e, w] of [
            [a, thick[n - 1] ?? thick[n]],
            [b, thick[n + 1] ?? thick[n]],
          ]) {
            const P = Math.abs(e - x.u) * (0.75 * thick[n] + 0.25 * w);
            sum += P;
            parts.push([Math.min(e, x.u), Math.max(e, x.u), P, col]);
          }
        });
        if (sum > 0)
          for (const [a, b, P, col] of parts) put(a, b, (P * all) / sum, col);
      } else
        for (const { x, a, b, col } of cells)
          put(Math.min(a, b), Math.max(a, b), x.P, col);
    }
    return out;
  }
  // ---------------------------------------------------------------- one picture
  const now = {
    version: 0, // goes up whenever the picture changes
    looks: [],
    src: [],
    screens: new Map(),
    seen: new Map(),
    ms: 0,
  };
  /** everything that stands still and bends, stops or measures light */
  function stillKey() {
    let k = "";
    for (const c of ckt.comps)
      if (
        has(c) ||
        c.type === "photodiode" ||
        c.type === "solar" ||
        c.type === "ldr"
      ) {
        k += `${c.type}${c.x},${c.y},${c.r ?? 0}`;
        if (has(c)) for (const q in c.props) k += "," + c.props[q];
        if (c.type === "piezo" || c.type === "pockels")
          k += volts(c).toFixed(4);
      } else if (c.type === "wall") {
        const { w, deg, thick, mat } = c.props;
        k += `v${Frames.spot(c)},${w},${deg},${thick},${mat}`;
      } else if (c.type === "bm") {
        const l = Vacuum.stops(c);
        if (l.length) k += `w${c.x},${c.y},${l.join()}`;
      } else if (c.type === "tub")
        k += `t${c.x},${c.y},${tubOf(c).top.toFixed(3)}`;
    return k;
  }
  /** a source but for its power: that only makes its picture brighter */
  const lightKey = (s) =>
    s.light.length < 36
      ? s.light.map((l) => l[0] * 1e9 + ":" + l[1].toFixed(3)).join()
      : s.light[0][1].toFixed(3);
  /** does a disk at (x, y) touch any of these pieces of ray? */
  function touches(seg, x, y, R) {
    const R2 = R * R;
    for (let i = 0; i < seg.length; i += 4) {
      const ex = seg[i + 2] - seg[i],
        ey = seg[i + 3] - seg[i + 1],
        ax = x - seg[i],
        ay = y - seg[i + 1];
      let t = (ax * ex + ay * ey) / (ex * ex + ey * ey);
      t = t < 0 ? 0 : t > 1 ? 1 : t;
      const dx = ax - t * ex,
        dy = ay - t * ey;
      if (dx * dx + dy * dy <= R2) return true;
    }
    return false;
  }
  const reach = (d) =>
    (d[3] === undefined ? d[2] : Math.hypot(d[2], d[3])) + 1e-3;
  /*
   * Each source keeps its own picture, for light from two sources never adds as waves.
   * It is followed anew only when what stands still has changed, or when a moving thing
   * was in one of its beams or has come into one. Everything else leaves it as it is.
   */
  const kept = new Map();
  let free = 0; // when the next slow one may be worked out
  function picture(s, S, dark) {
    const one = [{ ...s, P: 1 }],
      { lines, hits } = trace(one, S),
      seg = new Float64Array(4 * lines.length),
      on = new Map();
    lines.forEach((l, i) => seg.set([l.r.x, l.r.y, l.x1, l.y1], 4 * i));
    const by = new Map();
    for (const h of hits) {
      if (!by.has(h.s.c)) by.set(h.s.c, []);
      by.get(h.s.c).push(h);
    }
    for (const [c, list] of by) {
      const all = merge(
        list,
        one,
        (h) =>
          `${h.r.li} ${h.r.idx} ${near(h.x)} ${near(h.y)} ${near(h.r.dx)} ${near(h.r.dy)}`,
        (h) => h.L
      );
      if (c.type === "catcher") on.set(c, expose(all, one, c));
      else {
        let n = 0,
          W = 0;
        for (const h of all) {
          W += h.P;
          if (h.r.lam < 1100e-9) n += (h.P * h.r.lam) / (H * C);
        }
        on.set(c, { n, W });
      }
    }
    const looks = paint(
      merge(
        lines,
        one,
        (l) =>
          `${l.r.li} ${l.r.idx} ${near(l.r.x)} ${near(l.r.y)} ${near(l.x1)} ${near(l.y1)}`,
        (l) => l.r.L
      ),
      one
    );
    return {
      seg,
      on,
      looks,
      dark,
      count: lines.length,
      pure: s.light.length < 2,
    };
  }
  /**
   * The beam nearest to a point: { x, y, a: its direction, d: how far } or null. It is traced as if the
   * part `but` were not there: a lens is put on the light that comes to it, not on what it bent itself.
   */
  function beamAt(x, y, but) {
    let best = null;
    const S = scene(shadows(), but);
    for (const s of now.src) {
      // the middle ray of a beam, or all of a fan, where at least a tenth of it goes
      const mid = s.fan ? -1 : s.rays.length >> 1,
        full = (r) => s.light[r.li][1] / s.rays.length / (r.q === 2 ? 1 : 2);
      for (const l of trace([{ ...s, P: 1 }], S).lines) {
        if (
          (mid >= 0 && l.r.idx !== mid) ||
          l.r.li !== s.light.length >> 1 ||
          !(l.P * l.r.gain > 0.1 * full(l.r))
        )
          continue;
        const { x: x0, y: y0 } = l.r,
          { x1, y1 } = l,
          ex = x1 - x0,
          ey = y1 - y0,
          t = Math.max(
            0,
            Math.min(1, ((x - x0) * ex + (y - y0) * ey) / (ex * ex + ey * ey))
          ),
          at = { x: x0 + t * ex, y: y0 + t * ey, a: Math.atan2(ey, ex) };
        at.d = Math.hypot(at.x - x, at.y - y);
        if (!best || at.d < best.d - 1e-9) best = at;
      }
    }
    return best;
  }
  /**
   * What the pattern on a screen measures: { gap } between bright lines that are evenly spaced, or
   * { wide }, how far what is at least half as bright as the brightest reaches; both in m, null when it is neither.
   */
  function measure({ P, pure }, h) {
    const top = Math.max(...P),
      d = h / P.length,
      tops = [];
    if (!(top > 0)) return null;
    // a maximum counts when the light falls by a tenth of the brightest on both sides of it
    let hi = 0,
      lo = 0,
      up = true;
    for (let i = 0; i < P.length; i++) {
      if (up) {
        if (P[i] >= P[hi]) hi = i;
        else if (P[i] < P[hi] - 0.1 * top) {
          let j = hi;
          while (j && P[j - 1] === P[hi]) j--;
          tops.push([(j + hi) / 2, P[hi]]);
          up = false;
          lo = i;
        }
      } else if (P[i] <= P[lo]) lo = i;
      else if (P[i] > P[lo] + 0.1 * top) {
        up = true;
        hi = i;
      }
    }
    if (up && P[hi] > 0.1 * top) tops.push([hi, P[hi]]);
    if (pure && tops.length > 2) {
      const n = tops.length - 1,
        gap = (tops[n][0] - tops[0][0]) / n;
      return tops.every(
        ([x], i) => !i || Math.abs(x - tops[i - 1][0] - gap) < 0.12 * gap + 1.01
      )
        ? { gap: gap * d }
        : null;
    }
    // from the first place at half the height to the last, between two places of the count
    const half = top / 2,
      a = P.findIndex((v) => v >= half),
      b = P.findLastIndex((v) => v >= half),
      over = (i, j) => (P[i] - half) / (P[i] - (P[j] ?? 0)),
      w = b - a + over(a, a - 1) + over(b, b + 1);
    return w > 3 ? { wide: w * d } : null;
  }
  function isStale(K, key, dark) {
    if (K?.key !== key || K.dark.length !== dark.length) return true;
    for (let i = 0; i < dark.length; i++) {
      const a = K.dark[i],
        b = dark[i];
      if (a[0] === b[0] && a[1] === b[1] && a[2] === b[2]) continue;
      if (
        touches(K.seg, b[0], b[1], reach(b)) ||
        touches(K.seg, a[0], a[1], reach(a))
      )
        return true;
    }
    return false;
  }
  /** follows the light again, but only where something changed */
  function update() {
    if (!ckt.comps.some((c) => has(c))) {
      if (now.src.length) {
        Object.assign(now, { looks: [], src: [], count: 0 });
        now.version++;
      }
      kept.clear();
      now.screens.clear();
      now.seen.clear();
      return;
    }
    const t0 = performance.now(),
      src = sources(),
      dark = shadows(),
      still = stillKey(),
      seen = new Map();
    let S = null,
      drawn = src.length !== now.src.length,
      power = drawn;
    now.src = src;
    const stale = [];
    for (const s of src) {
      const nth = seen.get(s.c.id) ?? 0;
      seen.set(s.c.id, nth + 1);
      s.id = `${s.c.id}/${nth}`;
      s.key = still + "|" + lightKey(s);
      if (isStale(kept.get(s.id), s.key, dark)) stale.push(s);
    }
    // Light gets 4 ms a frame, the oldest picture first, and one that takes longer than
    // that alone gets a sixth of the time: a beam may be a few frames late in a crowded
    // scene, but it always catches up
    const age = (s) => kept.get(s.id)?.at ?? 0;
    stale.sort((a, b) => age(a) - age(b));
    for (const s of stale) {
      const old = kept.get(s.id),
        T = performance.now();
      if (old && (T - t0 > 4 || (old.ms > 4 && T < free))) continue;
      const t1 = performance.now();
      S ??= scene(dark);
      const K = picture(s, S, dark);
      K.key = s.key;
      K.at = performance.now();
      K.ms = K.at - t1;
      if (K.ms > 4) free = K.at + 5 * K.ms;
      kept.set(s.id, K);
      drawn = true;
    }
    if (drawn) power = true;
    for (const s of src) {
      const K = kept.get(s.id);
      if (K.P !== s.P) {
        K.P = s.P;
        power = true;
      }
    }
    if (drawn) {
      for (const id of kept.keys())
        if (!src.some((s) => s.id === id)) kept.delete(id);
      now.looks = [];
      now.count = 0;
      for (const K of kept.values()) {
        now.looks.push(...K.looks);
        now.count += K.count;
      }
      now.looks.sort((a, b) => a.a - b.a);
      now.version++;
    }
    if (power) {
      // what falls on screens and sensors, summed over the sources
      now.screens.clear();
      now.seen.clear();
      for (const K of kept.values())
        for (const [c, o] of K.on) {
          if (!o.xyz) {
            const T = now.seen.get(c.id) ?? { n: 0, W: 0 };
            T.n += o.n * K.P;
            T.W += o.W * K.P;
            now.seen.set(c.id, T);
            continue;
          }
          let T = now.screens.get(c);
          if (!T)
            now.screens.set(
              c,
              (T = {
                P: new Float64Array(BINS),
                xyz: new Float64Array(3 * BINS),
                W: 0,
              })
            );
          T.W += o.W * K.P;
          // lines of one colour tell a wave apart from the lines of a spectrum
          T.pure = T.pure !== false && K.pure;
          for (let i = 0; i < BINS; i++) T.P[i] += o.P[i] * K.P;
          for (let i = 0; i < 3 * BINS; i++) T.xyz[i] += o.xyz[i] * K.P;
        }
    }
    if (drawn) now.ms = performance.now() - t0;
  }
  /** gathers the pieces into a few paths, one for each colour and strength */
  function paint(lines, src) {
    const looks = new Map(),
      // a reflection of 4 % should look faint, not a fifth as strong
      strong = (P, full) => (full > 0 ? Math.pow(P / full, 0.8) : 0),
      look = (colour, a, wide) => {
        const step = Math.max(1, Math.ceil(Math.min(1, a) * 14)),
          key = colour + step + wide;
        let k = looks.get(key);
        if (!k)
          looks.set(
            key,
            (k = { colour, a: step / 14, wide, path: new Path2D() })
          );
        return k.path;
      },
      add = (l, colour, a, wide) => {
        const p = look(colour, a, wide);
        p.moveTo(l.r.x, l.r.y);
        p.lineTo(l.x1, l.y1);
      };
    const white = new Map();
    for (const l of lines) {
      const s = src[l.r.k],
        full = (s.P * s.light[l.r.li][1]) / s.rays.length;
      if (s.light.length < 20) {
        const a = strong(l.P * l.r.gain, full * (l.r.q === 2 ? 1 : 0.5));
        if (l.r.of) add(l, s.inks[l.r.li], 0.3 * Math.min(1.6, a), 0);
        else add(l, s.inks[l.r.li], s.fan ? 0.7 * a : a, s.fan ? 0 : 1);
        continue;
      }
      // the colours of one ray that have met the same surfaces
      const key = `${l.r.k} ${l.r.idx} ${l.r.q} ${l.r.sig}`;
      const g = white.get(key);
      if (g) g.push(l);
      else white.set(key, [l]);
    }
    for (const g of white.values()) {
      g.sort((a, b) => a.r.li - b.r.li);
      const s = src[g[0].r.k],
        a = g[0],
        b = g[g.length - 1],
        apart = Math.max(
          Math.hypot(a.r.x - b.r.x, a.r.y - b.r.y),
          Math.hypot(a.x1 - b.x1, a.y1 - b.y1)
        );
      let P = 0,
        full = 0;
      const xyz = [0, 0, 0];
      for (const l of g) {
        P += l.P * l.r.gain;
        full += (s.P * s.light[l.r.li][1]) / s.rays.length / 2;
        for (let q = 0; q < 3; q++) xyz[q] += l.P * s.xyz[l.r.li][q];
      }
      const strength = strong(P, full) * (g[0].r.of ? 0.3 : s.fan ? 0.6 : 1);
      if (apart < 0.004 || g.length < 2) {
        const colour = ink(xyz);
        add(b, colour ?? "white", strength, g[0].r.of || s.fan ? 0 : 1);
        continue;
      }
      // a fan of colours, each filling its share of it so that none hides another
      for (let i = 0; i < g.length; i++) {
        const l = g[i],
          p = g[i - 1] ?? l,
          n = g[i + 1] ?? l,
          path = look(s.inks[l.r.li] ?? "#999", strength, 2),
          mid = (u, v) => (u + v) / 2;
        path.moveTo(mid(p.r.x, l.r.x), mid(p.r.y, l.r.y));
        path.lineTo(mid(p.x1, l.x1), mid(p.y1, l.y1));
        path.lineTo(mid(n.x1, l.x1), mid(n.y1, l.y1));
        path.lineTo(mid(n.r.x, l.r.x), mid(n.r.y, l.r.y));
        path.closePath();
      }
    }
    return [...looks.values()].sort((a, b) => a.a - b.a);
  }
  /*
   * The beams can be thousands of lines. They are drawn on a sheet of their own, and that
   * sheet is laid on the page as it is until the light or the view changes.
   */
  let sheetOf = null,
    sheetKey = "";
  function drawLight(m) {
    if (!now.looks.length) return;
    const [X, Y] = m.px(0, 0),
      { width, height } = octx.canvas,
      T = octx.getTransform(),
      key = [
        now.version,
        X,
        Y,
        m.scale,
        width,
        height,
        T.a,
        layers.ghosts,
        Look.dark,
      ].join();
    if (sheetKey !== key) {
      sheetOf ??= document.createElement("canvas").getContext("2d");
      const v = sheetOf.canvas;
      if (v.width !== width || v.height !== height)
        Object.assign(v, { width, height });
      sheetOf.setTransform(1, 0, 0, 1, 0, 0);
      sheetOf.clearRect(0, 0, width, height);
      sheetOf.setTransform(T);
      beams(m, sheetOf);
      sheetKey = key;
    }
    octx.save();
    octx.setTransform(1, 0, 0, 1, 0, 0);
    octx.drawImage(sheetOf.canvas, 0, 0);
    octx.restore();
  }
  function beams(m, o) {
    const [X, Y] = m.px(0, 0),
      z = m.scale;
    o.save();
    o.transform(z, 0, 0, -z, X, Y);
    o.lineCap = "butt";
    for (const k of now.looks) {
      if (!layers.ghosts && k.a < 0.3) continue;
      o.globalAlpha = k.a;
      if (k.wide === 2) {
        o.fillStyle = o.strokeStyle = Look.own(k.colour);
        o.lineWidth = 0.5 / z;
        o.fill(k.path);
        o.stroke(k.path);
        continue;
      }
      if (k.colour === "white") {
        // white light on white paper: a pale beam with an edge
        if (!Look.dark) {
          o.strokeStyle = "#8d94a3";
          o.lineWidth = 3.2 / z;
          o.stroke(k.path);
        }
        if (!Look.dark) o.globalAlpha = 1;
        o.strokeStyle = Look.own("#fffdf0");
        o.lineWidth = 1.8 / z;
      } else {
        o.strokeStyle = Look.own(k.colour);
        o.lineWidth = (k.wide ? 1.9 : 1) / z;
      }
      o.stroke(k.path);
    }
    o.restore();
  }
  return {
    KINDS,
    GLASS,
    index,
    eye,
    rgb,
    gamma,
    ink,
    fresnel,
    layer,
    focal,
    foci,
    hollow,
    beamAt,
    measure,
    doublet,
    lensShape,
    sag,
    prismPoints,
    boxPoints,
    guidePoints,
    has,
    angle,
    volts,
    lampOf,
    diodeLight,
    scene,
    trace,
    update,
    drawLight,
    now,
    BINS,
    loose: (c) => has(c) && !Circuit.PARTS[c.type].pins.length,
  };
})();
