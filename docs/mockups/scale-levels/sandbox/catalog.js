// More things for every level: real bodies, ions, nuclei, atoms and gases by name, and new kinds of field,
// flow and light. Each level merges its table into its own before it builds its list, so a new thing runs on
// exactly the equations the level already had. more.js, after the levels, adds what is made of several parts.
// Values: masses and radii of bodies from NASA/JPL and the discovery papers; atomic masses AME2020; half-lives
// NUBASE2020; one-ball molecules from gas viscosity (Svehla 1962); metals from Heinz et al. (2008); ions in
// TIP3P water from Joung and Cheatham (2008).
SB.more = (() => {
  const MS = 1.98847e30,
    RS = 6.957e8,
    ME_ = 5.9722e24,
    RE = 6.371e6,
    MJ = 1.89813e27,
    RJ = 6.9911e7,
    DAY = 86400,
    YR = 3.15576e7,
    PI = Math.PI;
  const tab = (rows, f) => Object.fromEntries(rows.map((r) => [r[0], f(r)]));
  const knob = (f, label, k, min, max, unit, log) => ({
    label,
    min,
    max,
    log,
    get: () => f[k],
    set: (v) => (f[k] = v),
    f: (v) => (unit === "°" ? v.toFixed(0) + "°" : SB.si(v, unit)),
  });

  // ================================================================ space
  const body = (kind, g) => (r) => ({
    name: r[1],
    m: r[2],
    R: r[3],
    col: r[4],
    kind,
    g,
  });
  const pale = ["#edf2f7", "#718096"],
    warm = ["#fbf0d0", "#b7791f"],
    ice = ["#f0fbff", "#7fb3c8"],
    dark = ["#cbd5e0", "#4a5568"],
    hot = ["#fff7c2", "#f6ad1d"],
    orange = ["#ffe0b8", "#dd6b20"],
    red = ["#ffb199", "#c53030"],
    blue = ["#e6f0ff", "#4c7bd9"],
    hole = ["#2d3748", "#000"];
  const space = {
    ...tab(
      [
        ["siriusA", "Sirius A", 2.063 * MS, 1.711 * RS, blue],
        ["vega", "Vega", 2.135 * MS, 2.5 * RS, blue],
        ["acenA", "Alpha Centauri A", 1.0788 * MS, 1.2175 * RS, hot],
        ["acenB", "Alpha Centauri B", 0.9092 * MS, 0.8591 * RS, orange],
        ["proxima", "Proxima Centauri", 0.1221 * MS, 0.1542 * RS, red],
        ["barnard", "Barnard's Star", 0.162 * MS, 0.187 * RS, red],
        ["trappist", "TRAPPIST-1", 0.0898 * MS, 0.1192 * RS, red],
        ["arcturus", "Arcturus", 1.08 * MS, 25.4 * RS, orange],
        ["aldebaran", "Aldebaran", 1.16 * MS, 45.1 * RS, orange],
        ["betel", "Betelgeuse", 16.5 * MS, 764 * RS, red],
        ["rigel", "Rigel", 21 * MS, 74 * RS, blue],
      ],
      body("star", "Stars by name")
    ),
    ...tab(
      [
        ["siriusB", "Sirius B (white dwarf)", 1.018 * MS, 5.84e6, pale],
        ["crab", "Pulsar (Crab-like)", 1.4 * MS, 1.1e4, ["#e9d8fd", "#6b46c1"]],
        [
          "j0740",
          "Heaviest pulsar J0740+6620",
          2.08 * MS,
          1.239e4,
          ["#e9d8fd", "#553c9a"],
        ],
      ],
      body("compact", "Dense stars and holes")
    ),
    ...tab(
      [
        ["cyg", "Black hole Cygnus X-1", 21.2 * MS, 0, hole],
        ["gw36", "Black hole, 36 M☉ (GW150914)", 35.6 * MS, 0, hole],
        ["gw31", "Black hole, 31 M☉ (GW150914)", 30.6 * MS, 0, hole],
        ["m87", "Black hole M87*", 6.5e9 * MS, 0, hole],
      ],
      body("bh", "Dense stars and holes")
    ),
    ...tab(
      [
        ["venus", "Venus", 4.8675e24, 6.0518e6, ["#fff5d6", "#d69e2e"]],
        ["uranus", "Uranus", 8.681e25, 2.5362e7, ["#d6fbff", "#4fb3bf"]],
        ["neptune", "Neptune", 1.02413e26, 2.4622e7, ["#c3dafe", "#3456c4"]],
        ["pluto", "Pluto", 1.3025e22, 1.1883e6, ["#fbe9d7", "#9c6b45"]],
        ["eris", "Eris", 1.6466e22, 1.163e6, pale],
        ["haumea", "Haumea", 4.006e21, 7.8e5, pale],
        ["makemake", "Makemake", 3.1e21, 7.15e5, ["#fbd5c0", "#a0522d"]],
      ],
      body("planet", "Planets")
    ),
    ...tab(
      [
        ["hotjup", "Hot Jupiter HD 209458 b", 0.73 * MJ, 1.39 * RJ, orange],
        ["k16b", "Kepler-16 b", 0.333 * MJ, 0.7538 * RJ, warm],
        ["cnc", "Super-Earth 55 Cancri e", 7.99 * ME_, 1.875 * RE, red],
        ["t1b", "TRAPPIST-1 b", 1.374 * ME_, 1.116 * RE, orange],
        ["t1d", "TRAPPIST-1 d", 0.388 * ME_, 0.788 * RE, warm],
        ["t1e", "TRAPPIST-1 e", 0.692 * ME_, 0.92 * RE, ["#bee3f8", "#2f855a"]],
        ["t1g", "TRAPPIST-1 g", 1.321 * ME_, 1.129 * RE, ice],
      ],
      body("planet", "Planets of other stars")
    ),
    ...tab(
      [
        ["io", "Io", 8.9319e22, 1.8216e6, ["#fff7b0", "#d69e2e"]],
        ["europa", "Europa", 4.7998e22, 1.5608e6, ["#fffaf0", "#a98467"]],
        ["ganymede", "Ganymede", 1.4819e23, 2.6341e6, dark],
        ["callisto", "Callisto", 1.0759e23, 2.4103e6, ["#b7a99a", "#4a3f35"]],
        ["titan", "Titan", 1.3452e23, 2.5747e6, ["#fde4b0", "#c77d1e"]],
        ["enceladus", "Enceladus", 1.08e20, 2.521e5, ice],
        ["mimas", "Mimas", 3.7493e19, 1.982e5, pale],
        ["rhea", "Rhea", 2.3065e21, 7.638e5, pale],
        ["iapetus", "Iapetus", 1.8056e21, 7.345e5, dark],
        ["titania", "Titania", 3.4e21, 7.884e5, pale],
        ["triton", "Triton", 2.139e22, 1.3534e6, ["#ffe9e3", "#b08968"]],
        ["charon", "Charon", 1.586e21, 6.06e5, dark],
        ["phobos", "Phobos", 1.0659e16, 1.1267e4, ["#d6c7b8", "#6b5344"]],
        ["deimos", "Deimos", 1.4762e15, 6.2e3, ["#d6c7b8", "#6b5344"]],
      ],
      body("moon", "Moons")
    ),
    ...tab(
      [
        ["vesta", "Vesta", 2.5903e20, 2.627e5, dark],
        ["pallas", "Pallas", 2.04e20, 2.56e5, dark],
        ["eros", "Eros", 6.687e15, 8.42e3, ["#e0c9a6", "#7b5b3a"]],
        ["bennu", "Bennu", 7.329e10, 245, dark],
        ["ryugu", "Ryugu", 4.5e11, 448, dark],
        ["c67p", "Comet 67P", 9.982e12, 1.65e3, ice],
      ],
      body("small", "Small bodies")
    ),
  };

  // ================================================================ beam
  const ion = (name, u, q, col) => ({
    name,
    m: u * U - q * ME,
    q: q * QE,
    col,
  });
  const species = {
    t: { name: "triton", m: 5.0073567446e-27, q: QE, col: "#744210" },
    h3: { name: "³He²⁺", m: 5.0064127796e-27, q: 2 * QE, col: "#553c9a" },
    pbar: { name: "antiproton", m: 1.67262192369e-27, q: -QE, col: "#c53030" },
    mup: {
      name: "muon μ⁺",
      m: 1.883531627e-28,
      q: QE,
      col: "#276749",
      tau: 2.1969811e-6,
    },
    Li6: ion("⁶Li⁺", 6.0151228874, 1, "#c05621"),
    Li7: ion("⁷Li⁺", 7.0160034366, 1, "#9c4221"),
    C12: ion("¹²C⁺", 12, 1, "#2d3748"),
    C13: ion("¹³C⁺", 13.00335483507, 1, "#4a5568"),
    C14: ion("¹⁴C⁺", 14.0032419884, 1, "#c53030"),
    C6: ion("¹²C⁶⁺ (heals tumours)", 12, 6, "#1a202c"),
    N14: ion("¹⁴N⁺", 14.00307400443, 1, "#2c5282"),
    O16: ion("¹⁶O⁺", 15.99491461957, 1, "#9b2c2c"),
    Na23: ion("²³Na⁺", 22.989769282, 1, "#dd6b20"),
    Ca: ion("⁴⁰Ca⁺", 39.962590863, 1, "#c53030"),
    Fe56: ion("⁵⁶Fe⁺", 55.93493633, 1, "#744210"),
    Kr84: ion("⁸⁴Kr⁺", 83.9114977282, 1, "#2f855a"),
    Rb87: ion("⁸⁷Rb⁺", 86.909180531, 1, "#805ad5"),
    Xe132: ion("¹³²Xe⁺", 131.9041550856, 1, "#6b46c1"),
    Cs133: ion("¹³³Cs⁺", 132.905451961, 1, "#b7791f"),
    Au197: ion("¹⁹⁷Au⁺", 196.96656879, 1, "#d69e2e"),
    Pb208: ion("²⁰⁸Pb⁸²⁺", 207.9766525, 82, "#4a5568"),
  };
  const box = (f, x, y) => Math.abs(x) < f.w / 2 && Math.abs(y) < f.h / 2,
    disc = (f, x, y) => Math.hypot(x, y) < f.R;
  const wave = (c, x, y, w, amp, n, ph, col) => {
    c.strokeStyle = col;
    c.lineWidth = 1.4;
    c.beginPath();
    for (let i = 0; i <= 80; i++)
      c.lineTo(
        x - w / 2 + (w * i) / 80,
        y - amp * Math.sin((2 * PI * n * i) / 80 - ph)
      );
    c.stroke();
  };
  const fields = {
    magquad: {
      name: "Magnetic quadrupole",
      help: "B grows with the distance from its middle line: a lens for a fast beam",
      inside: box,
      B: true,
      field: (f, x, y) => [f.G * y, 0, 0],
      make: (L) => ({ w: L * 0.12, h: L * 0.2, G: 5 }),
      knobs: (f) => [knob(f, "gradient", "G", -200, 200, "T/m")],
      eqs: [
        [
          "Magnetic quadrupole: a lens for charges",
          String.raw`B_{z}=G\,y,\qquad F_{y}=-qvG\,y`,
        ],
      ],
    },
    sextupole: {
      name: "Sextupole",
      help: "B grows as the square of the distance: it corrects the colours of a beam",
      inside: box,
      B: true,
      field: (f, x, y) => [f.G * y * y, 0, 0],
      make: (L) => ({ w: L * 0.1, h: L * 0.2, G: 100 }),
      knobs: (f) => [knob(f, "strength", "G", -5000, 5000, "T/m²")],
    },
    gradient: {
      name: "Magnet with a slope",
      help: "B rises from left to right: circles drift sideways",
      inside: box,
      B: true,
      field: (f, x) => [f.B * (1 + (f.s * 2 * x) / f.w), 0, 0],
      make: (L) => ({ w: L * 0.4, h: L * 0.35, B: 0.02, s: 0.6 }),
      knobs: (f) => [
        knob(f, "B in the middle", "B", -1, 1, "T"),
        knob(f, "slope (share of B)", "s", -0.95, 0.95, ""),
      ],
      eqs: [
        [
          "Drift across a sloping field",
          String.raw`v_{\nabla B}=\frac{mv_{\perp}^{2}}{2qB}\,\frac{\left|\nabla B\right|}{B}`,
        ],
      ],
    },
    undulator: {
      name: "Undulator",
      help: "B flips again and again along the beam: electrons wiggle and shine",
      inside: box,
      B: true,
      field: (f, x) => [f.B * Math.sin((2 * PI * x) / f.lam), 0, 0],
      period: (f, v) => f.lam / Math.max(v, 1),
      make: (L) => ({ w: L * 0.5, h: L * 0.08, B: 0.05, lam: L * 0.05 }),
      knobs: (f, L) => [
        knob(f, "peak B", "B", 0, 1.5, "T"),
        knob(f, "period", "lam", L * 0.01, L * 0.3, "m", true),
      ],
      eqs: [
        [
          "Undulator: the light it gives off",
          String.raw`\lambda=\frac{\lambda_{u}}{2\gamma^{2}}\left(1+\frac{K^{2}}{2}\right),\qquad K=\frac{eB\lambda_{u}}{2\pi m_{e}c}`,
        ],
      ],
    },
    cavity: {
      name: "RF cavity",
      help: "an electric field along the beam that swings to and fro: it bunches particles",
      inside: box,
      E: true,
      field: (f, x, y, t) => [0, f.E * Math.cos(2 * PI * f.f * t + f.ph), 0],
      period: (f) => 1 / f.f,
      make: (L) => ({ w: L * 0.06, h: L * 0.16, E: 2e5, f: 5e8, ph: 0 }),
      knobs: (f) => [
        knob(f, "peak field", "E", 1e3, 5e7, "V/m", true),
        knob(f, "frequency", "f", 1e5, 1e10, "Hz", true),
      ],
      eqs: [
        [
          "A swinging field along the beam",
          String.raw`E_{x}=E_{0}\cos\left(2\pi ft+\varphi\right)`,
        ],
      ],
    },
    linac: {
      name: "Travelling-wave linac",
      help: "a wave that keeps pace with a chosen speed: particles surf it",
      inside: box,
      E: true,
      field: (f, x, y, t) => [
        0,
        f.E * Math.cos((2 * PI * (x - f.v * t)) / f.lam),
        0,
      ],
      period: (f, v) => f.lam / Math.max(Math.abs(v - f.v), f.v / 100, 1),
      make: (L) => ({ w: L * 0.6, h: L * 0.1, E: 1e5, v: 1.9e7, lam: L * 0.1 }),
      knobs: (f, L) => [
        knob(f, "peak field", "E", 1e3, 5e7, "V/m", true),
        knob(f, "speed of the wave", "v", 1e4, 2.9979e8, "m/s", true),
        knob(f, "wavelength", "lam", L * 0.02, L, "m", true),
      ],
      paint: (c, f, x, y, s, t) =>
        wave(
          c,
          x,
          y,
          f.w * s,
          f.h * s * 0.35,
          f.w / f.lam,
          (2 * PI * f.v * t) / f.lam,
          "#c05621"
        ),
      eqs: [
        [
          "A wave to surf on",
          String.raw`E_{x}=E_{0}\cos\left[k\left(x-v_{w}t\right)\right]`,
        ],
      ],
    },
    paul: {
      name: "Paul trap",
      help: "a quadrupole that swings: it holds ions with no magnet at all",
      inside: disc,
      E: true,
      field: (f, x, y, t) => {
        const k = (f.V * Math.cos(2 * PI * f.f * t) + f.U) / f.d ** 2;
        return [0, -k * x, k * y];
      },
      period: (f) => 1 / f.f,
      make: (L) => ({ R: L * 0.12, V: 300, U: 0, d: L * 0.12, f: 4e5 }),
      knobs: (f, L) => [
        knob(f, "swinging voltage", "V", 0, 1e4, "V"),
        knob(f, "steady voltage", "U", -500, 500, "V"),
        knob(f, "frequency", "f", 1e3, 1e9, "Hz", true),
        knob(f, "radius", "R", L * 0.02, L, "m", true),
      ],
      eqs: [
        [
          "Paul trap: held while q stays below 0.908 (Mathieu)",
          String.raw`\Phi=\frac{V\cos\Omega t}{2d^{2}}\left(x^{2}-y^{2}\right),\qquad q=\frac{2QV}{m\Omega^{2}d^{2}}`,
        ],
      ],
    },
    sector: {
      name: "Electrostatic deflector",
      help: "E points to a centre and falls as 1/r: one energy bends round it",
      inside: disc,
      E: true,
      field: (f, x, y) => {
        const r = Math.max(Math.hypot(x, y), f.R * 0.02);
        return [0, (-f.K * x) / (r * r), (-f.K * y) / (r * r)];
      },
      core: (f) => f.R * 0.02, // steps shrink toward the middle, down to here
      make: (L) => ({ R: L * 0.2, K: 2000 }),
      knobs: (f, L) => [
        knob(f, "strength $rE$", "K", -1e5, 1e5, "V"),
        knob(f, "radius", "R", L * 0.02, L, "m", true),
      ],
      eqs: [
        [
          "A field that falls as 1/r (between two curved plates)",
          String.raw`E=\frac{K}{r},\qquad\frac{mv^{2}}{r}=qE\ \Rightarrow\ mv^{2}=qK`,
        ],
      ],
    },
    betatron: {
      name: "Betatron (B that grows)",
      help: "a rising B drives electrons round by the field it induces",
      inside: disc,
      B: true,
      E: true,
      field: (f, x, y, t) => {
        // B(t) = B0 + B' t, and Faraday's induced field E = −(r/2) dB/dt round the middle
        const T = t - (f.t0 ?? 0);
        return [f.B + f.dB * T, (f.dB * y) / 2, (-f.dB * x) / 2];
      },
      make: (L, B) => ({ R: L * 0.25, B: 0.005, dB: 2e4, t0: B.t }),
      knobs: (f, L) => [
        knob(f, "B at the start", "B", -1, 1, "T"),
        knob(f, "how fast it grows", "dB", -1e6, 1e6, "T/s"),
        knob(f, "radius", "R", L * 0.02, L, "m", true),
      ],
      eqs: [
        [
          "A changing B drives E round it (Faraday)",
          String.raw`\oint\vec{E}\cdot d\vec{l}=-\frac{d\Phi_{B}}{dt}\quad\Rightarrow\quad E_{\varphi}=-\frac{r}{2}\frac{dB}{dt}`,
        ],
      ],
    },
    light: {
      name: "Strong light wave",
      help: "a plane wave of E and B together: it pushes charges along",
      inside: box,
      E: true,
      B: true,
      field: (f, x, y, t) => {
        const E = f.E * Math.cos((2 * PI * (x - C * t)) / f.lam);
        return [E / C, 0, E];
      },
      period: (f) => f.lam / C,
      make: (L) => ({ w: L * 0.7, h: L * 0.3, E: 1e6, lam: L * 0.2 }),
      knobs: (f, L) => [
        knob(f, "peak E", "E", 1e3, 1e10, "V/m", true),
        knob(f, "wavelength", "lam", L * 0.02, L * 2, "m", true),
      ],
      paint: (c, f, x, y, s, t) =>
        wave(
          c,
          x,
          y,
          f.w * s,
          f.h * s * 0.3,
          f.w / f.lam,
          (2 * PI * C * t) / f.lam,
          "#c53030"
        ),
      eqs: [
        [
          "Light: E and B in step",
          String.raw`E_{y}=E_{0}\cos\left[k\left(x-ct\right)\right],\qquad B_{z}=\frac{E_{y}}{c}`,
        ],
      ],
    },
    linecharge: {
      name: "Charged wire, end-on",
      help: "a long wire's field falls as 1/r",
      inside: disc,
      E: true,
      field: (f, x, y) => {
        const r2 = Math.max(x * x + y * y, (f.R * 0.01) ** 2),
          k = (2 * KC * f.lam) / r2;
        return [0, k * x, k * y];
      },
      core: (f) => f.R * 0.01,
      make: (L) => ({ R: L * 0.3, lam: 1e-8 }),
      knobs: (f, L) => [
        knob(f, "charge on each metre", "lam", -1e-6, 1e-6, "C/m"),
        knob(f, "reach of the picture", "R", L * 0.05, L, "m", true),
      ],
      eqs: [
        [
          "Field of a long charged wire (Gauss)",
          String.raw`E=\frac{\lambda}{2\pi\varepsilon_{0}r}`,
        ],
      ],
    },
    wireB: {
      name: "Two rails with current",
      help: "wires along the top and bottom edges: B is strongest beside them",
      inside: box,
      B: true,
      field: (f, x, y) => {
        const e = f.h / 200,
          k = 2e-7 * f.I;
        return [
          k * (1 / Math.max(f.h / 2 - y, e) + 1 / Math.max(f.h / 2 + y, e)),
          0,
          0,
        ];
      },
      make: (L) => ({ w: L * 0.5, h: L * 0.12, I: 500 }),
      knobs: (f) => [knob(f, "current in each", "I", -1e5, 1e5, "A")],
      eqs: [
        [
          "Field of a long wire (Ampère)",
          String.raw`B=\frac{\mu_{0}I}{2\pi r}`,
        ],
      ],
    },
    turning: {
      name: "Turning electric field",
      help: "E of one strength whose direction goes round",
      inside: box,
      E: true,
      field: (f, x, y, t) => {
        const a = 2 * PI * f.f * t;
        return [0, f.E * Math.cos(a), f.E * Math.sin(a)];
      },
      period: (f) => 1 / f.f,
      make: (L) => ({ w: L * 0.3, h: L * 0.3, E: 1e4, f: 1e7 }),
      knobs: (f) => [
        knob(f, "strength", "E", 1, 1e7, "V/m", true),
        knob(f, "turns a second", "f", 1e3, 1e10, "Hz", true),
      ],
    },
    chamber: {
      name: "Chamber of matter",
      help: "air, water or lead: charges lose energy to its electrons and stop",
      tint: "rgba(56,178,172,.12)",
      inside: box,
      field: () => [0, 0, 0],
      // a step may take at most a fiftieth of the energy left
      limit: (f, p) => {
        const { S, K, v } = bethe(p, MATTER[f.mat]);
        return (0.02 * K) / (S * v);
      },
      slow: (f, p, h) => {
        const at = bethe(p, MATTER[f.mat]),
          { K: K0, v, pp } = at,
          mc = p.m * C,
          mom = (K) => Math.sqrt(K * K + 2 * K * mc * C) / C,
          // the loss a metre half way through the step: the error falls as its square
          half = mom(Math.max(0.1 * K0, K0 - (at.S * v * h) / 2)) / pp,
          { S } = bethe(
            { m: p.m, q: p.q, px: p.px * half, py: p.py * half },
            MATTER[f.mat]
          ),
          K = K0 - S * v * h;
        f.heat = (f.heat ?? 0) + Math.min(K0, S * v * h);
        // under half a kilovolt it is one more atom of the stuff
        if (!(K > 500 * QE)) return (p.dead = true);
        const q = mom(K) / pp;
        p.px *= q;
        p.py *= q;
      },
      /** how far a particle of species S and momentum p0 gets, m: Simpson's rule for dK/S over ln K */
      range: (f, S, p0) => {
        const mc = S.m * C,
          mom = (K) => Math.sqrt(K * K + 2 * K * mc * C) / C,
          K1 = (p0 * p0) / (S.m * (Math.sqrt(1 + (p0 / mc) ** 2) + 1)),
          K0 = 500 * QE,
          n = 200,
          u = Math.log(K1 / K0) / n;
        if (!(u > 0)) return 1e-12;
        let sum = 0;
        for (let i = 0; i <= n; i++) {
          const K = K0 * Math.exp(i * u),
            { S: loss } = bethe(
              { m: S.m, q: S.q, px: mom(K), py: 0 },
              MATTER[f.mat]
            );
          sum += ((i % n ? (i % 2 ? 4 : 2) : 1) * K) / loss;
        }
        const r = (sum * u) / 3;
        return r < 1000 ? r : 0;
      },
      make: (L) => ({ w: L * 0.4, h: L * 0.3, mat: "air" }),
      knobs: (f) => [
        {
          label: "filled with",
          select: Object.entries(MATTER).map(([k, v]) => [k, v.name]),
          get: () => f.mat,
          set: (v) => (f.mat = v),
        },
      ],
      eqs: [
        [
          "Energy lost to matter (Bethe)",
          String.raw`-\frac{dE}{dx}=K\rho\,\frac{Z}{A}\,\frac{z^{2}}{\beta^{2}}\left(\ln\frac{2m_{e}c^{2}\beta^{2}\gamma^{2}}{I}-\beta^{2}\right)`,
        ],
      ],
    },
  };
  /** Bethe's formula: energy lost a metre, J/m. Its logarithm is kept above 1, below which slow particles break its assumptions */
  const bethe = (p, mat) => {
    const mc = p.m * C,
      pp = Math.hypot(p.px, p.py),
      gam = Math.sqrt(1 + (pp / mc) ** 2),
      b2 = 1 - 1 / (gam * gam),
      l = Math.max(1, Math.log((2 * 510998.95 * b2 * gam * gam) / mat.I) - b2);
    return {
      // MeV cm²/mol → J/m
      S: ((0.307075 * (p.q / QE) ** 2 * mat.ZA * mat.rho * l) / b2) * 1e8 * QE,
      K: (pp * pp) / (p.m * (gam + 1)),
      v: Math.sqrt(b2) * C,
      pp,
    };
  };
  /*
   * Thin or thick gas in the whole of a chamber: { n: molecules a m³, rho: g/cm³ }, taken as nitrogen's
   * atoms. A fast charge loses energy to its electrons by Bethe's law and is turned by its nuclei, whose
   * charge the electrons hide from afar (Wentzel). Turns are drawn one by one, but for the many that are
   * too small to matter singly: their sum is a normal spread. So the same few lines hold from a single
   * hit in a poor vacuum to thousands in open air. A slow one (an electron under 500 eV, an ion slower
   * than the electrons of an atom) is lost at its first hit: scattered at any angle, or neutral.
   */
  const gas = (() => {
    const Z = 7,
      SLOW = 1e-19, // m²: a molecule, as a slow charge meets it
      ORBIT = 2.1877e6, // m/s
      AIR = { ZA: 0.49919, I: 85.7 },
      TF = 0.8853 * 5.29177e-11 * Z ** (-1 / 3), // m: how far out the nucleus is hidden
      HBAR = 1.054571817e-34;
    const look = (p) => {
      const mc = p.m * C,
        pp = Math.hypot(p.px, p.py),
        gam = Math.sqrt(1 + (pp / mc) ** 2),
        v = pp / (gam * p.m),
        K = (pp * pp) / (p.m * (gam + 1));
      return { pp, v, K, slow: p.m < 1e-29 ? K < 500 * QE : v < ORBIT };
    };
    /** the screening A, and σ for a turn with s = sin²(θ/2) above c: πa²(1/(c + A) − 1/(1 + A)) */
    const turn = (p, { pp, v }) => {
      const a2 =
          (Z * (Z + 1) * ((p.q / QE) * KC * QE * QE) ** 2) / (pp * v) ** 2,
        born = (Z * Math.abs(p.q / QE)) / (137.036 * (v / C)),
        A = ((HBAR / (pp * TF)) ** 2 * (1.13 + 3.76 * born ** 2)) / 4;
      return { a2, A };
    };
    return {
      look,
      turn,
      /** metres between two hits */
      free(p, g) {
        const at = look(p);
        if (at.slow) return 1 / (g.n * SLOW);
        const { a2, A } = turn(p, at);
        return (A * (1 + A)) / (2 * g.n * Math.PI * a2);
      },
      /** a step loses at most a fiftieth of the energy, and turns by about a tenth at most */
      step(p, g) {
        const at = look(p);
        if (!(at.v > 0)) return Infinity;
        if (at.slow) return 0.1 / (g.n * SLOW * at.v);
        const { S } = bethe(p, { ...AIR, rho: g.rho }),
          { a2, A } = turn(p, at),
          bend = 8 * Math.PI * g.n * a2 * Math.log(1 + 1 / A);
        return Math.min((0.02 * at.K) / S, 0.01 / bend) / at.v;
      },
      /** what it meets in h seconds; gives the joules it left in the gas */
      meet(p, h, g) {
        const at = look(p),
          way = at.v * h;
        if (!(way > 0)) return 0;
        if (at.slow) {
          if (Math.random() < -Math.expm1(-g.n * SLOW * way)) p.dead = true;
          return 0; // its energy goes where it stops
        }
        const { S } = bethe(p, { ...AIR, rho: g.rho }),
          K = Math.max(0.5 * at.K, at.K - S * way),
          k = Math.sqrt(K * K + 2 * K * p.m * C * C) / C / at.pp,
          { a2, A } = turn(p, at),
          // atoms are two a molecule
          M = 2 * g.n * way * Math.PI * a2,
          // about three turns in a step are drawn singly; if there are fewer in all, every one
          cut = Math.min(1, Math.max(0, M / 3 - A)),
          many = M * (1 / (cut + A) - 1 / (1 + A)),
          // the mean square turn of the rest, half of it in the plane
          rest = cut ? 4 * M * (Math.log(1 + cut / A) - cut / (cut + A)) : 0;
        let th = rest ? Math.sqrt(rest / 2) * gauss() : 0;
        for (let left = many - SB.expo(); left > 0; left -= SB.expo()) {
          const lo = 1 / (cut + A),
            s = 1 / (lo - Math.random() * (lo - 1 / (1 + A))) - A,
            full = 2 * Math.asin(Math.sqrt(Math.min(1, Math.max(0, s))));
          th += Math.atan2(
            Math.sin(full) * Math.cos(2 * Math.PI * Math.random()),
            Math.cos(full)
          );
        }
        const c = k * Math.cos(th),
          s = k * Math.sin(th);
        [p.px, p.py] = [c * p.px - s * p.py, s * p.px + c * p.py];
        return at.K - K;
      },
    };
  })();
  // density g/cm³, Z/A, mean excitation energy eV (NIST)
  const MATTER = {
    air: { name: "air", rho: 1.20479e-3, ZA: 0.49919, I: 85.7 },
    helium: { name: "helium gas", rho: 1.66322e-4, ZA: 0.49967, I: 41.8 },
    water: { name: "water", rho: 1, ZA: 0.55508, I: 75 },
    carbon: { name: "graphite", rho: 1.7, ZA: 0.49954, I: 78 },
    al: { name: "aluminium", rho: 2.6989, ZA: 0.48181, I: 166 },
    lead: { name: "lead", rho: 11.35, ZA: 0.39575, I: 823 },
  };
  const foils = tab(
    [
      ["foilC", "Carbon foil", 2.0e3, 12.011, 6, "#4a5568"],
      ["foilAl", "Aluminium foil", 2.6989e3, 26.9815385, 13, "#a0aec0"],
      ["foilCu", "Copper foil", 8.96e3, 63.546, 29, "#c05621"],
      ["foilAg", "Silver foil", 10.49e3, 107.8682, 47, "#cbd5e0"],
      ["foilPt", "Platinum foil", 21.45e3, 195.084, 78, "#718096"],
      ["foilPb", "Lead foil", 11.35e3, 207.2, 82, "#2d3748"],
    ],
    ([, name, rho, A, Z, col]) => ({ name, rho, A, Z, col })
  );

  // ================================================================ cells
  const bead = (g) => (r) => ({
    name: r[1],
    a: r[2],
    rho: r[3],
    z: r[4],
    A: r[5] ?? 1e-20,
    col: r[6],
    g,
    ...r[7],
  });
  const things = {
    ...tab(
      [
        ["ps200", "Plastic bead 200 nm", 1e-7, 1050, -45, 1e-20, warm],
        ["ps3", "Plastic bead 3 µm", 1.5e-6, 1050, -55, 1e-20, warm],
        ["pmma", "Acrylic bead", 1e-6, 1190, -40, 1.05e-20, ice],
        ["sil300", "Silica bead 300 nm", 1.5e-7, 2000, -40, 0.8e-20, pale],
        ["titania", "Titania grain", 1.5e-7, 4230, -30, 6e-20, pale],
        ["ag60", "Silver nanoparticle", 3e-8, 10490, -40, 2.4e-19, pale],
        ["au20", "Gold nanoparticle 20 nm", 1e-8, 19300, -35, 2.5e-19, warm],
        ["clay", "Clay grain", 1e-6, 2600, -35, 2e-20, ["#eed9c4", "#8b5e3c"]],
        ["carbon", "Soot grain", 1.5e-7, 1800, -20, 6e-20, dark],
        ["oil", "Oil drop", 1e-6, 920, -50, 0.5e-20, ["#fefcbf", "#ecc94b"]],
        ["bubble", "Air bubble", 2e-6, 1.2, -25, 3.7e-20, ice],
        [
          "magbig",
          "Magnetic bead 3 µm",
          1.4e-6,
          1600,
          -30,
          1e-20,
          dark,
          { chi: 0.8 },
        ],
      ],
      bead("Particles")
    ),
    ...tab(
      [
        [
          "platelet",
          "Platelet",
          1.2e-6,
          1060,
          -12,
          0.5e-20,
          ["#fff5d6", "#d69e2e"],
          { skin: true, zI: 154, coat: 6e-9 },
        ],
        [
          "wbc",
          "White blood cell",
          5e-6,
          1070,
          -14,
          0.5e-20,
          ["#f0f4ff", "#7f9cf5"],
          { skin: true, zI: 154, coat: 8e-9 },
        ],
        [
          "hela",
          "Cancer cell (HeLa)",
          8e-6,
          1060,
          -20,
          0.5e-20,
          ["#fed7e2", "#b83280"],
          { skin: true, zI: 154, coat: 8e-9 },
        ],
        [
          "chlor",
          "Green alga (Chlorella)",
          2e-6,
          1080,
          -20,
          0.5e-20,
          ["#c6f6d5", "#276749"],
          { skin: true, coat: 2e-8 },
        ],
        [
          "staph",
          "Staphylococcus",
          4e-7,
          1100,
          -30,
          0.5e-20,
          ["#fefcbf", "#d69e2e"],
          { skin: true, coat: 1e-8 },
        ],
        [
          "spore",
          "Bacterial spore",
          6e-7,
          1300,
          -35,
          0.8e-20,
          ["#e2e8f0", "#744210"],
          { skin: true, coat: 1e-8 },
        ],
        [
          "mito",
          "Mitochondrion",
          4e-7,
          1190,
          -20,
          0.5e-20,
          ["#feebc8", "#c05621"],
          { skin: true, zI: 154, coat: 2e-9 },
        ],
      ],
      bead("Cells")
    ),
    ...tab(
      [
        ["tmv", "Phage (T4-like) 90 nm", 4.5e-8, 1400, -15, 0.5e-20, blue],
        [
          "covid",
          "Coronavirus 100 nm",
          5e-8,
          1180,
          -15,
          0.5e-20,
          red,
          { coat: 1.5e-8 },
        ],
        [
          "ribo",
          "Ribosome 25 nm",
          1.25e-8,
          1600,
          -15,
          0.5e-20,
          ["#e9d8fd", "#553c9a"],
          { zI: 154 },
        ],
        [
          "exosome",
          "Exosome 80 nm",
          4e-8,
          1130,
          -15,
          0.5e-20,
          ["#faf5ff", "#9f7aea"],
          { skin: true, zI: 154, coat: 2e-9 },
        ],
      ],
      bead("Particles")
    ),
    ...tab(
      [
        [
          "bacillus",
          "Bacillus subtilis",
          9e-7,
          1100,
          -30,
          0.5e-20,
          ["#c6f6d5", "#38a169"],
          { skin: true, coat: 1e-8, swim: 25e-6, tumble: 0.9 },
        ],
        [
          "vibrio",
          "Vibrio (fast swimmer)",
          7e-7,
          1100,
          -25,
          0.5e-20,
          ["#fefcbf", "#b7791f"],
          { skin: true, coat: 1e-8, swim: 80e-6, tumble: 1.5 },
        ],
        [
          "chlamy",
          "Chlamydomonas (swimming alga)",
          5e-6,
          1050,
          -10,
          0.5e-20,
          ["#c6f6d5", "#22543d"],
          { skin: true, coat: 1e-8, swim: 100e-6, tumble: 0.09 },
        ],
        [
          "sperm",
          "Sperm cell (slow, straight)",
          2e-6,
          1100,
          -15,
          0.5e-20,
          ["#edf2f7", "#4a5568"],
          { skin: true, coat: 1e-8, swim: 60e-6 },
        ],
        [
          "janus",
          "Janus bead (fuelled)",
          1e-6,
          1500,
          -30,
          1e-20,
          ["#fff", "#718096"],
          { swim: 6e-6 },
        ],
      ],
      bead("Swimmers")
    ),
  };
  const size3 = (q) => Math.min(1, (q.a / 0.5e-6) ** 3);
  const tools = {
    shear: {
      name: "Shear flow",
      help: "the top goes right and the bottom goes left",
      flow: (f, x, y) => [(2 * f.u * y) / f.h, 0],
      make: (L) => ({ w: L * 0.8, h: L * 0.5, u: 2e-5 }),
      knobs: (f) => [knob(f, "speed at the edge", "u", -2e-4, 2e-4, "m/s")],
      eqs: [["Shear flow", String.raw`u\left(y\right)=\dot{\gamma}\,y`]],
    },
    stretch: {
      name: "Stretching flow",
      help: "in from above and below, out at the sides: a still point in the middle",
      flow: (f, x, y) => [(2 * f.u * x) / f.w, (-2 * f.u * y) / f.w],
      make: (L) => ({ w: L * 0.6, h: L * 0.6, u: 2e-5 }),
      knobs: (f) => [knob(f, "speed at the edge", "u", -2e-4, 2e-4, "m/s")],
      eqs: [
        [
          "Stretching flow",
          String.raw`\vec{u}=\dot{\varepsilon}\left(x\,\hat{x}-y\,\hat{y}\right)`,
        ],
      ],
    },
    whirl: {
      name: "Whirlpool",
      help: "water that turns as one body in the middle and slows outside it",
      flow: (f, x, y) => {
        const r = Math.hypot(x, y) || 1e-12,
          v = f.u * (r < f.r ? r / f.r : f.r / r);
        return [(-v * y) / r, (v * x) / r];
      },
      make: (L) => ({ w: L * 0.6, h: L * 0.6, u: 3e-5, r: L * 0.08 }),
      knobs: (f, L) => [
        knob(f, "top speed", "u", -3e-4, 3e-4, "m/s"),
        knob(f, "radius of the core", "r", L * 0.01, L * 0.3, "m", true),
      ],
      eqs: [
        [
          "Whirlpool with a core (Rankine)",
          String.raw`u_{\varphi}=u_{0}\,\frac{r}{r_{0}}\ \left(r<r_{0}\right),\qquad u_{\varphi}=u_{0}\,\frac{r_{0}}{r}\ \left(r>r_{0}\right)`,
        ],
      ],
    },
    cellsflow: {
      name: "Convection rolls",
      help: "a chessboard of whirls that turn against each other",
      flow: (f, x, y) => {
        const k = (2 * PI) / f.lam;
        return [
          f.u * Math.sin(k * x) * Math.cos(k * y),
          -f.u * Math.cos(k * x) * Math.sin(k * y),
        ];
      },
      make: (L) => ({ w: L * 0.9, h: L * 0.6, u: 2e-5, lam: L * 0.4 }),
      knobs: (f, L) => [
        knob(f, "top speed", "u", 0, 2e-4, "m/s"),
        knob(f, "size of two rolls", "lam", L * 0.1, L, "m", true),
      ],
      eqs: [
        [
          "Rolls that turn against each other (Taylor and Green)",
          String.raw`\vec{u}=u_{0}\left(\sin kx\cos ky\,\hat{x}-\cos kx\sin ky\,\hat{y}\right)`,
        ],
      ],
    },
    pulse: {
      name: "Beating channel",
      help: "a channel whose flow comes in pulses, as blood does",
      flow: (f, x, y, t) => [
        f.u *
          (1 - ((2 * y) / f.h) ** 2) *
          (0.5 + 0.5 * Math.sin(2 * PI * f.f * t)),
        0,
      ],
      make: (L) => ({ w: L * 0.94, h: L * 0.25, u: 6e-5, f: 1 }),
      knobs: (f) => [
        knob(f, "top speed", "u", 0, 3e-4, "m/s"),
        knob(f, "beats a second", "f", 0.1, 10, "Hz", true),
      ],
    },
    plug: {
      name: "Electro-osmotic channel",
      help: "salt water dragged by its own charged skin: the same speed all the way across",
      flow: (f, x, y) => {
        // the skin (Debye layer) is nanometres thick: a flat profile at this scale
        return [Math.abs(y) < f.h / 2 ? f.u : 0, 0];
      },
      make: (L) => ({ w: L * 0.94, h: L * 0.2, u: 2e-5 }),
      knobs: (f) => [knob(f, "speed", "u", -2e-4, 2e-4, "m/s")],
      eqs: [
        [
          "Electro-osmosis (Smoluchowski)",
          String.raw`u=-\frac{\varepsilon\zeta E}{\eta}`,
        ],
      ],
    },
    spin: {
      name: "Centrifuge",
      help: "a steady pull to the right, hundreds of times gravity: heavy things go, light ones come back",
      force: (f, q, x, y, kT, B) => [
        (4 / 3) * PI * q.a ** 3 * (q.rho - B.o.rhoF) * f.G * 9.80665,
        0,
      ],
      tint: "rgba(214,158,46,.07)",
      make: (L) => ({ w: L * 0.94, h: L * 0.6, G: 300 }),
      knobs: (f) => [knob(f, "times gravity", "G", 1, 1e6, "g", true)],
      eqs: [
        [
          "Centrifuge",
          String.raw`F=\frac{4}{3}\pi a^{3}\left(\rho-\rho_{f}\right)\omega^{2}R`,
        ],
      ],
    },
    sound: {
      name: "Standing sound wave",
      help: "beads gather on the still planes of the sound (contrast 0.5)",
      force: (f, q, x, y) => [
        0,
        -4 *
          PI *
          0.5 *
          (PI / f.lam) *
          q.a ** 3 *
          f.E *
          Math.sin((2 * PI * y) / f.lam),
      ],
      make: (L) => ({ w: L * 0.8, h: L * 0.5, E: 0.5, lam: L * 0.25 }),
      paint: (c, f, x, y, s) => {
        c.strokeStyle = "rgba(49,130,206,.35)";
        c.setLineDash([5, 5]);
        c.beginPath();
        const n = Math.floor(f.h / 2 / f.lam);
        for (let i = -n; i <= n; i++) {
          c.moveTo(x - (f.w * s) / 2, y + i * f.lam * s);
          c.lineTo(x + (f.w * s) / 2, y + i * f.lam * s);
        }
        c.stroke();
        c.setLineDash([]);
      },
      knobs: (f, L) => [
        knob(f, "energy in the sound", "E", 0.001, 100, "J/m³", true),
        knob(f, "distance between still planes", "lam", L * 0.05, L, "m", true),
      ],
      eqs: [
        [
          "Push of a standing sound wave (Gor'kov)",
          String.raw`F=-4\pi\Phi ka^{3}E_{\mathrm{ac}}\sin\left(2ky\right)`,
        ],
      ],
    },
    lattice: {
      name: "Lattice of light",
      help: "crossed lasers: rows of wells that hold beads",
      force: (f, q, x, y, kT) => {
        const k = (2 * PI) / f.lam,
          F = 0.5 * f.U * kT * size3(q) * k;
        return [-F * Math.sin(k * x), -F * Math.sin(k * y)];
      },
      tint: "rgba(229,62,62,.05)",
      make: (L) => ({ w: L * 0.6, h: L * 0.5, U: 30, lam: L * 0.07 }),
      paint: (c, f, x, y, s) => {
        c.fillStyle = "rgba(229,62,62,.18)";
        const n = Math.floor(f.w / 2 / f.lam),
          m = Math.floor(f.h / 2 / f.lam);
        for (let i = -n; i <= n; i++)
          for (let j = -m; j <= m; j++) {
            c.beginPath();
            c.arc(x + i * f.lam * s, y + j * f.lam * s, f.lam * s * 0.25, 0, 7);
            c.fill();
          }
      },
      knobs: (f, L) => [
        knob(f, "depth (× kT, for a 1 µm bead)", "U", 0, 500, ""),
        knob(f, "spacing", "lam", L * 0.02, L * 0.3, "m", true),
      ],
      eqs: [
        [
          "Lattice of light",
          String.raw`U=-\frac{U_{0}}{2}\left(\cos kx+\cos ky\right)`,
        ],
      ],
    },
    ringtrap: {
      name: "Ring trap that turns beads",
      help: "a ring of twisted light: it holds beads and pushes them round",
      force: (f, q, x, y, kT) => {
        const r = Math.hypot(x, y) || 1e-12,
          d = r - f.r,
          e = Math.exp((-2 * d * d) / (f.b * f.b)) * f.U * kT * size3(q),
          F = (-4 * d * e) / (f.b * f.b),
          T = (f.push * e) / f.b;
        return [(F * x - T * y) / r, (F * y + T * x) / r];
      },
      make: (L) => ({ r: L * 0.15, b: 1e-6, U: 60, push: 0.15 }),
      paint: (c, f, x, y, s) => {
        c.strokeStyle = "rgba(229,62,62,.3)";
        c.lineWidth = f.b * s * 1.5;
        c.beginPath();
        c.arc(x, y, f.r * s, 0, 7);
        c.stroke();
        c.lineWidth = 1;
      },
      knobs: (f, L) => [
        knob(f, "depth (× kT)", "U", 0, 500, ""),
        knob(f, "radius", "r", L * 0.03, L * 0.4, "m", true),
        knob(f, "twist", "push", -1, 1, ""),
      ],
    },
    tip: {
      name: "AC needle (dielectrophoresis)",
      help: "an uneven swinging field drives plastic beads and cells away from the tip",
      force: (f, q, x, y) => {
        // E = E₀(r₀/r)²; F = 2πεa³ Re(K) ∇E², with Re(K) = −½ for what conducts less than the water
        const r = Math.max(Math.hypot(x, y), f.r),
          g = (-4 * f.E ** 2 * f.r ** 4) / r ** 5,
          F = 2 * PI * 78.4 * EPS0 * q.a ** 3 * -0.5 * g;
        return [(F * x) / r, (F * y) / r];
      },
      make: (L) => ({ E: 2e5, r: L * 0.03 }),
      paint: (c, f, x, y, s) =>
        SB.disc(c, x, y, f.r * s, ["#fefcbf", "#975a16"]),
      knobs: (f, L) => [
        knob(f, "field at the tip", "E", 1e4, 5e6, "V/m", true),
        knob(f, "radius of the tip", "r", L * 0.005, L * 0.1, "m", true),
      ],
      eqs: [
        [
          "Push of an uneven field (dielectrophoresis)",
          String.raw`\vec{F}=2\pi\varepsilon a^{3}\,\mathrm{Re}\left(K\right)\nabla\left|\vec{E}\right|^{2}`,
        ],
      ],
    },
  };

  // ================================================================ ultracold: background scattering lengths
  const species2 = tab(
    [
      ["K41", "Potassium-41", 40.9618252579, 60, 0],
      ["Cs", "Caesium-133", 132.905451961, 210, 0],
      ["Yb", "Ytterbium-174", 173.9388664, 105, 0],
      ["Yb170", "Ytterbium-170", 169.9347664, 64, 0],
      ["Sr", "Strontium-84", 83.9134191, 123, 0],
      ["Cr", "Chromium-52", 51.94050623, 102, 15.1],
      ["Er", "Erbium-168", 167.9323702, 137, 66.3],
      ["Er166", "Erbium-166", 165.9302995, 80, 65.5],
      ["H", "Hydrogen-1", 1.00782503223, 1.2, 0],
    ],
    ([, name, m, a, add]) => ({ name, m, a, add })
  );
  const kn = (q, label, k, min, max, unit) => ({
    label,
    min,
    max,
    step: (max - min) / 200,
    get: () => q[k],
    set: (v) => (q[k] = v),
    f: (v) => v.toFixed(2) + " " + unit,
  });
  const lights = {
    square: {
      name: "Square lattice of light",
      help: "crossed standing waves: an egg box for atoms",
      at: (q, x, y) =>
        q.A *
        (Math.sin((PI * x) / q.d) ** 2 + Math.sin((PI * y) / q.d) ** 2) *
        Math.exp(-(((x * x + y * y) / 18) ** 4)),
      make: (mu) => ({ A: 1.5 * mu, w: 1, d: 1.2 }),
      knobs: (q) => [kn(q, "distance between wells", "d", 0.4, 4, "µm")],
    },
    hexa: {
      name: "Triangular lattice of light",
      help: "three standing waves at 120°",
      at: (q, x, y) => {
        const k = (2 * PI) / q.d;
        let s = 0;
        for (let i = 0; i < 3; i++) {
          const a = (i * PI) / 3 + PI / 6;
          s += Math.cos(k * (x * Math.cos(a) + y * Math.sin(a)));
        }
        return (
          q.A * (1 / 3 - (2 * s) / 9) * Math.exp(-(((x * x + y * y) / 18) ** 4))
        );
      },
      make: (mu) => ({ A: 2 * mu, w: 1, d: 1.4 }),
      knobs: (q) => [kn(q, "distance between wells", "d", 0.4, 4, "µm")],
    },
    stripes: {
      name: "Rows of light",
      help: "one standing wave: the gas is cut into slices",
      at: (q, x, y) =>
        q.A *
        Math.sin((PI * (x * Math.cos(q.ang) + y * Math.sin(q.ang))) / q.d) **
          2 *
        Math.exp(-(((x * x + y * y) / 18) ** 4)),
      make: (mu) => ({ A: 1.5 * mu, w: 1, d: 1.2, ang: 0 }),
      knobs: (q) => [
        kn(q, "distance between rows", "d", 0.4, 4, "µm"),
        kn(q, "angle", "ang", 0, 3.14, "rad"),
      ],
    },
    walk: {
      name: "Walking lattice",
      help: "a standing wave that slides along: it carries atoms with it",
      moves: true,
      at: (q, x, y, t) =>
        q.A *
        Math.sin((PI * (x - q.n * t)) / q.d) ** 2 *
        Math.exp(-(((x * x + y * y) / 18) ** 4)),
      // the same as three pictures that stand still, added in shares that change:
      // sin²(θ − φ) = ½ − ½ cos 2θ cos 2φ − ½ sin 2θ sin 2φ
      parts: (q, x, y) => {
        const e = 0.5 * q.A * Math.exp(-(((x * x + y * y) / 18) ** 4)),
          a = (2 * PI * x) / q.d;
        return [e, -e * Math.cos(a), -e * Math.sin(a)];
      },
      shares: (q, t) => {
        const a = (2 * PI * q.n * t) / q.d;
        return [1, Math.cos(a), Math.sin(a)];
      },
      make: (mu) => ({ A: 1.5 * mu, w: 1, d: 1.2, n: 0.8 }),
      knobs: (q) => [
        kn(q, "distance between rows", "d", 0.4, 4, "µm"),
        kn(q, "speed", "n", -5, 5, "mm/s"),
      ],
    },
    donut: {
      name: "Ring of light that repels",
      help: "a round fence: atoms inside stay inside",
      at: (q, x, y) => {
        const e = (Math.hypot(x, y) - q.d) / q.w;
        return q.A * Math.exp(-2 * e * e);
      },
      make: (mu) => ({ A: 3 * mu, w: 0.35, d: 2 }),
      knobs: (q) => [kn(q, "radius", "d", 0.5, 5, "µm")],
    },
    moat: {
      name: "Ring of light that attracts",
      help: "a round gutter: a current in it goes on for ever",
      at: (q, x, y) => {
        const e = (Math.hypot(x, y) - q.d) / q.w;
        return -Math.abs(q.A) * Math.exp(-2 * e * e);
      },
      make: (mu) => ({ A: 2 * mu, w: 0.7, d: 2.4 }),
      knobs: (q) => [kn(q, "radius", "d", 0.5, 5, "µm")],
    },
    speckle: {
      name: "Speckle (disorder)",
      help: "laser light off frosted glass: random hills that can stop the gas",
      at: (q, x, y) => {
        // sixteen waves with fixed random phases; |sum|² has the exponential statistics of real speckle
        let a = 0,
          b = 0;
        for (let i = 0; i < 16; i++) {
          const t = i * 2.399963,
            k = ((2 * PI) / q.d) * Math.sqrt((i + 0.5) / 16),
            p =
              k * (x * Math.cos(t) + y * Math.sin(t)) +
              ((i * i * 7.31) % 6.2832);
          a += Math.cos(p);
          b += Math.sin(p);
        }
        return (q.A * (a * a + b * b)) / 16;
      },
      make: (mu) => ({ A: 0.6 * mu, w: 1, d: 1.2 }),
      knobs: (q) => [kn(q, "size of a grain", "d", 0.4, 4, "µm")],
    },
    spoon: {
      name: "Stirring beam",
      help: "a spot that goes round by itself: past a speed it leaves whirls",
      moves: true,
      at: (q, x, y, t) => {
        const a = 2 * PI * q.n * t,
          r2 =
            ((x - q.d * Math.cos(a)) ** 2 + (y - q.d * Math.sin(a)) ** 2) /
            q.w ** 2;
        return r2 > 12 ? 0 : q.A * Math.exp(-2 * r2);
      },
      make: (mu) => ({ A: 2 * mu, w: 0.6, d: 1.6, n: 0.12 }),
      knobs: (q) => [
        kn(q, "radius of its path", "d", 0.2, 4, "µm"),
        kn(q, "turns per millisecond", "n", -1, 1, ""),
      ],
    },
    dwell: {
      name: "Two wells of light",
      help: "two tweezers side by side: atoms tunnel from one to the other",
      at: (q, x, y) =>
        -Math.abs(q.A) *
        (Math.exp((-2 * ((x - q.d / 2) ** 2 + y * y)) / q.w ** 2) +
          Math.exp((-2 * ((x + q.d / 2) ** 2 + y * y)) / q.w ** 2)),
      make: (mu) => ({ A: 2 * mu, w: 0.8, d: 1.8 }),
      knobs: (q) => [kn(q, "distance", "d", 0.4, 5, "µm")],
    },
  };

  // ================================================================ molecules
  const KB_ = 0.00831446261815324;
  // one ball each: σ in Å, ε/k in K (Svehla 1962, from the viscosity of the gas)
  const balls = [
    ["H2", "Hydrogen H₂", 2.827, 59.7, 2.016, pale],
    ["D2", "Deuterium D₂", 2.827, 59.7, 4.028, pale],
    ["CO", "Carbon monoxide CO", 3.69, 91.7, 28.01, dark],
    ["CO2", "Carbon dioxide CO₂", 3.941, 195.2, 44.009, dark],
    ["NO", "Nitric oxide NO", 3.492, 116.7, 30.006, blue],
    ["N2O", "Laughing gas N₂O", 3.828, 232.4, 44.013, blue],
    ["SO2", "Sulfur dioxide SO₂", 4.112, 335.4, 64.066, warm],
    ["H2S", "Hydrogen sulfide H₂S", 3.623, 301.1, 34.08, warm],
    ["HCl", "Hydrogen chloride HCl", 3.339, 344.7, 36.458, ice],
    [
      "Cl2",
      "Chlorine Cl₂",
      4.217,
      316,
      70.9,
      ["#f0fff4", "#68a33a"],
      "Molecules",
    ],
    ["F2", "Fluorine F₂", 3.357, 112.6, 37.997, ["#fffff0", "#b5b52a"]],
    ["Br2", "Bromine Br₂", 4.296, 507.9, 159.808, red],
    ["I2", "Iodine I₂", 5.16, 474.2, 253.809, ["#e9d8fd", "#44337a"]],
    ["CF4", "Carbon tetrafluoride CF₄", 4.662, 134, 88.004, ice],
    ["CCl4", "Carbon tetrachloride CCl₄", 5.947, 322.7, 153.82, dark],
    ["SF6", "Sulfur hexafluoride SF₆", 5.128, 222.1, 146.055, warm],
    ["SiH4", "Silane SiH₄", 4.084, 207.6, 32.117, pale],
    ["C2H2", "Acetylene C₂H₂", 4.033, 231.8, 26.038, orange],
    ["UF6", "Uranium hexafluoride UF₆", 5.967, 236.8, 352.02, warm],
    ["Hat", "Hydrogen atom H", 2.708, 37, 1.008, pale],
    ["Clat", "Chlorine atom Cl", 3.613, 130.8, 35.45, ["#e6ffe0", "#2f9e44"]],
    ["Hg", "Mercury vapour", 2.969, 750, 200.592, pale],
  ];
  // r₀ in Å and ε in kcal/mol for the 12–6 form (Heinz, Vaia, Farmer and Naik 2008)
  const metals = [
    ["mAl", "Aluminium", 2.925, 4.02, 26.982, pale],
    ["mNi", "Nickel", 2.552, 5.65, 58.693, dark],
    ["mCu", "Copper", 2.616, 4.72, 63.546, orange],
    ["mPd", "Palladium", 2.819, 6.15, 106.42, pale],
    ["mAg", "Silver", 2.955, 4.56, 107.868, pale],
    ["mPt", "Platinum", 2.845, 7.8, 195.084, dark],
    ["mAu", "Gold", 2.951, 5.29, 196.967, warm],
    ["mPb", "Lead", 3.565, 2.93, 207.2, dark],
  ];
  // Rmin/2 in Å, ε in kcal/mol, self-diffusion in water 10⁻⁹ m²/s
  const ions = [
    ["Li", "Lithium ion Li⁺", 1.025, 0.0279896, 6.94, 1, 1.03, red],
    ["K", "Potassium ion K⁺", 1.705, 0.1936829, 39.098, 1, 1.96, orange],
    ["Rb", "Rubidium ion Rb⁺", 1.813, 0.3278219, 85.468, 1, 2.07, red],
    ["Cs", "Caesium ion Cs⁺", 1.976, 0.4065394, 132.905, 1, 2.06, warm],
    ["F", "Fluoride ion F⁻", 2.303, 0.003364, 18.998, -1, 1.48, ice],
    ["Br", "Bromide ion Br⁻", 2.608, 0.0586554, 79.904, -1, 2.08, red],
    [
      "I",
      "Iodide ion I⁻",
      2.86,
      0.0536816,
      126.904,
      -1,
      2.05,
      ["#e9d8fd", "#44337a"],
    ],
  ];
  const s6 = 2 ** (-1 / 6);
  const atoms = {
    ...tab(balls, (r) => ({
      s: r[2] / 10,
      e: r[3] * KB_,
      m: r[4],
      col: r[5],
    })),
    ...tab(metals, (r) => ({
      s: (r[2] / 10) * s6,
      e: r[3] * 4.184,
      m: r[4],
      col: r[5],
    })),
    ...tab(ions, (r) => ({
      s: (2 * r[2] * s6) / 10,
      e: r[3] * 4.184,
      m: r[4],
      q: r[5],
      D: r[6],
      col: r[7],
    })),
    // TraPPE, united atoms (σ nm, ε/k in K): ethylene, benzene and methanol
    CH2e: { s: 0.3675, e: 85 * KB_, m: 14.027, col: ["#f7fafc", "#2f855a"] },
    CHa: { s: 0.3695, e: 50.5 * KB_, m: 13.019, col: ["#f7fafc", "#2d3748"] },
    CH3o: {
      s: 0.375,
      e: 98 * KB_,
      m: 15.035,
      q: 0.265,
      col: ["#f7fafc", "#4a5568"],
    },
    Oa: {
      s: 0.302,
      e: 93 * KB_,
      m: 15.999,
      q: -0.7,
      col: ["#fff5f5", "#e53e3e"],
    },
    Ha: { s: 0.04, e: 0.02, m: 1.008, q: 0.435, col: ["#fff", "#a0aec0"] },
  };
  const ringOf = (k, n, d) => {
    const R = d / (2 * Math.sin(PI / n)),
      at = Array.from({ length: n }, (_, i) => [
        k,
        R * Math.cos((2 * PI * i) / n),
        R * Math.sin((2 * PI * i) / n),
      ]),
      cons = [];
    // every pair up to two apart, and one long one: rigid in the plane
    for (const step of [1, 2])
      for (let i = 0; i < n; i++)
        cons.push([
          i,
          (i + step) % n,
          Math.hypot(
            at[i][1] - at[(i + step) % n][1],
            at[i][2] - at[(i + step) % n][2]
          ),
        ]);
    return { at, cons: cons.slice(0, 2 * n - 3) };
  };
  const mols = {
    ...tab(balls, (r) => ({ name: r[1], at: [[r[0], 0, 0]], g: "Molecules" })),
    ...tab(metals, (r) => ({ name: r[1], at: [[r[0], 0, 0]], g: "Metals" })),
    ...tab(ions, (r) => ({
      name: r[1],
      at: [[r[0], 0, 0]],
      g: "Ions and metals",
    })),
    C2H6: {
      name: "Ethane C₂H₆",
      g: "Chains and rings",
      at: [
        ["CH3", -0.077, 0],
        ["CH3", 0.077, 0],
      ],
      cons: [[0, 1, 0.154]],
    },
    C2H4: {
      name: "Ethylene C₂H₄",
      g: "Chains and rings",
      at: [
        ["CH2e", -0.0665, 0],
        ["CH2e", 0.0665, 0],
      ],
      cons: [[0, 1, 0.133]],
    },
    ...tab(
      [
        ["C3", "Propane", 3],
        ["C4", "Butane", 4],
        ["C5", "Pentane", 5],
        ["C6", "Hexane", 6],
        ["C8", "Octane (petrol)", 8],
        ["C16", "Hexadecane (diesel)", 16],
      ],
      (r) => ({ name: r[1], g: "Chains and rings", n: r[2] })
    ),
    C6H6: {
      name: "Benzene C₆H₆",
      g: "Chains and rings",
      ...ringOf("CHa", 6, 0.14),
    },
    CH3OH: {
      name: "Methanol CH₃OH",
      g: "Chains and rings",
      at: [
        ["CH3o", -0.143, 0],
        ["Oa", 0, 0],
        [
          "Ha",
          -0.0945 * Math.cos((108.5 * PI) / 180),
          0.0945 * Math.sin((108.5 * PI) / 180),
        ],
      ],
      cons: [
        [0, 1, 0.143],
        [1, 2, 0.0945],
        [
          0,
          2,
          Math.sqrt(
            0.143 ** 2 +
              0.0945 ** 2 -
              2 * 0.143 * 0.0945 * Math.cos((108.5 * PI) / 180)
          ),
        ],
      ],
    },
  };

  // ================================================================ one-electron atoms
  const nucleus = (u, Z) => u * U - Z * ME,
    sup = (n) => [...String(n)].map((d) => "⁰¹²³⁴⁵⁶⁷⁸⁹"[d]).join(""),
    MMU = 1.883531627e-28;
  const oneE = (rows) =>
    tab(rows, ([, name, Z, u, col]) => ({
      name: `${name}${sup(Z - 1).replace("¹", Z === 2 ? "" : "¹")}⁺`,
      Z,
      M: nucleus(u, Z),
      l: ME,
      col,
      g: "Bare down to one electron",
      help: `Z = ${Z}, one electron, in its ground state. Speeds near ${((Z / 137.036) * 100).toFixed(0)} % of light: levels here leave out a shift of about ${(((Z / 137.036) ** 2 / 4) * 100).toPrecision(2)} %`,
    }));
  const atom = {
    ...oneE([
      ["He3", "Helium-3 ion ³He", 2, 3.0160293201, "#805ad5"],
      ["Be", "Beryllium Be", 4, 9.0121831, "#2f855a"],
      ["B", "Boron B", 5, 11.00930536, "#9c4221"],
      ["N", "Nitrogen N", 7, 14.00307400443, "#2c5282"],
      ["O", "Oxygen O", 8, 15.99491461957, "#9b2c2c"],
      ["F", "Fluorine F", 9, 18.9984031627, "#276749"],
      ["Ne", "Neon Ne", 10, 19.9924401762, "#c05621"],
      ["Na", "Sodium Na", 11, 22.989769282, "#b7791f"],
      ["Mg", "Magnesium Mg", 12, 23.985041697, "#4a5568"],
      ["Al", "Aluminium Al", 13, 26.98153853, "#718096"],
      ["Si", "Silicon Si", 14, 27.97692653465, "#744210"],
      ["S", "Sulfur S", 16, 31.9720711744, "#975a16"],
      ["Ar", "Argon Ar", 18, 39.9623831237, "#2b6cb0"],
      ["Ca", "Calcium Ca", 20, 39.962590863, "#c53030"],
      ["Fe", "Iron Fe", 26, 55.93493633, "#1a202c"],
    ]),
    Hbar: {
      name: "Antihydrogen",
      Z: 1,
      M: 1.67262192369e-27,
      l: ME,
      col: "#c53030",
      g: "Strange atoms",
      help: "an antiproton and a positron: every line where hydrogen has it",
    },
    Mu: {
      name: "Muonium (μ⁺ e⁻)",
      Z: 1,
      M: MMU,
      l: ME,
      col: "#d69e2e",
      decay: 1 / 2.1969811e-6,
      caught: false,
      g: "Strange atoms",
      help: "an electron round a muon: it lasts 2.2 µs",
    },
    muD: {
      name: "Muonic deuterium",
      Z: 1,
      M: 3.3435837724e-27,
      l: MMU,
      col: "#276749",
      decay: 1 / 2.1969811e-6,
      caught: true,
      g: "Strange atoms",
      help: "a muon round a deuteron: about 200 times smaller than the usual atom",
    },
    muHe: {
      name: "Muonic helium ion",
      Z: 2,
      M: 6.6446573357e-27,
      l: MMU,
      col: "#22543d",
      decay: 1 / 2.1969811e-6,
      caught: true,
      g: "Strange atoms",
      help: "a muon round a helium nucleus; its lines measured the nucleus's size",
    },
  };

  // ================================================================ one dimension: V in eV at X nm from the piece
  const H2M = 0.0380998212, // ħ²/2m_e in eV nm²
    sech = (x) => 1 / Math.cosh(x);
  const noise = (i, s) => {
    const x = Math.sin(i * 127.1 + s * 311.7) * 43758.5453;
    return x - Math.floor(x);
  };
  const pieces = {
    gauss: {
      name: "Smooth bump",
      d: { s: 0.1, V: 6 },
      V: (p, X) => p.V * Math.exp((-X * X) / (2 * p.s * p.s)),
      knobs: [["s", "width (one σ)", 0.01, 3, "nm", true]],
    },
    gausswell: {
      name: "Smooth dip",
      d: { s: 0.15, V: -8 },
      V: (p, X) => p.V * Math.exp((-X * X) / (2 * p.s * p.s)),
      knobs: [["s", "width (one σ)", 0.01, 3, "nm", true]],
    },
    down: {
      name: "Step down",
      d: { V: -3 },
      V: (p, X) => (X > 0 ? p.V : 0),
    },
    eckart: {
      name: "Eckart barrier",
      d: { s: 0.08, V: 6 },
      V: (p, X) => p.V * sech(X / p.s) ** 2,
      knobs: [["s", "width", 0.01, 1, "nm", true]],
      help: "a smooth barrier whose tunnelling has an exact formula: chemists use it for reactions",
    },
    pt: {
      name: "Well that reflects nothing",
      d: { l: 1, s: 0.1 },
      V: (p, X, m) =>
        ((-p.l * (p.l + 1) * H2M) / (m * p.s * p.s)) * sech(X / p.s) ** 2,
      knobs: [
        ["l", "strength (whole numbers let all through)", 0.2, 5, ""],
        ["s", "width", 0.02, 1, "nm", true],
      ],
      help: "Pöschl and Teller's well: at whole strengths every wave passes",
    },
    res: {
      name: "Two barriers (resonant tunnelling)",
      d: { w: 0.08, sep: 0.45, V: 5 },
      V: (p, X) => (Math.abs(Math.abs(X) - p.sep / 2) < p.w / 2 ? p.V : 0),
      help: "a few energies go straight through, as in a tunnelling diode",
    },
    tri: {
      name: "Slanted barrier (field emission)",
      d: { V: 5, Fe: 5 },
      V: (p, X) => (X > 0 ? Math.max(p.V - p.Fe * X, -20) : 0),
      knobs: [["Fe", "field", 0.5, 40, "V/nm"]],
      help: "a metal's surface in a strong field: electrons tunnel out (Fowler and Nordheim)",
    },
    vee: {
      name: "V-shaped well",
      d: { Fe: 5 },
      V: (p, X) => Math.min(p.Fe * Math.abs(X), 60),
      knobs: [["Fe", "slope", 0.2, 60, "eV/nm", true]],
    },
    bounce: {
      name: "Floor and gravity-like pull",
      d: { Fe: 6 },
      V: (p, X) => (X < 0 ? 1e6 : Math.min(p.Fe * X, 60)),
      knobs: [["Fe", "pull", 0.2, 60, "eV/nm", true]],
      help: "a quantum ball that bounces: its levels are the zeros of Airy's function",
    },
    quartic: {
      name: "Stiffening spring (x⁴)",
      d: { q4: 200 },
      V: (p, X) => Math.min(p.q4 * X ** 4, 60),
      knobs: [["q4", "strength", 0.5, 1e5, "eV/nm⁴", true]],
    },
    mexican: {
      name: "Two valleys (ammonia)",
      d: { B: 1.5, sep: 0.5 },
      V: (p, X) =>
        Math.min(
          p.B * ((2 * X) / p.sep - 1) ** 2 * ((2 * X) / p.sep + 1) ** 2,
          60
        ),
      knobs: [["B", "hill between them", 0.05, 30, "eV", true]],
      help: "a smooth double well: the lowest two levels are split by tunnelling",
    },
    hill: {
      name: "Upturned bowl",
      d: { V: 4, s: 0.5 },
      V: (p, X) => p.V * Math.max(0, 1 - (X / p.s) ** 2),
      knobs: [["s", "half width", 0.02, 3, "nm", true]],
    },
    lj: {
      name: "Lennard-Jones well",
      d: { D: 0.5, r0: 0.35 },
      V: (p, X) => {
        const r = X + p.r0;
        if (r < p.r0 * 0.6) return 200;
        const u = (p.r0 / r) ** 6;
        return Math.min(200, p.D * (u * u - 2 * u));
      },
      knobs: [["r0", "resting distance", 0.1, 1, "nm"]],
      help: "two atoms that attract from afar and push apart up close",
    },
    ws: {
      name: "Woods–Saxon well",
      d: { V: -10, w: 0.6, s: 0.03 },
      V: (p, X) => p.V / (1 + Math.exp((Math.abs(X) - p.w / 2) / p.s)),
      knobs: [["s", "softness of the edge", 0.002, 0.2, "nm", true]],
      help: "a square well with soft edges, as a nucleus has",
    },
    yukawa: {
      name: "Screened charge",
      d: { Z: 1, s: 0.3 },
      V: (p, X) => {
        const r = Math.sqrt(X * X + 0.0056);
        return ((-1.43996 * p.Z) / r) * Math.exp(-r / p.s);
      },
      knobs: [["s", "screening length", 0.02, 5, "nm", true]],
    },
    h2p: {
      name: "Two protons (a bond, H₂⁺)",
      d: { Z: 1, sep: 0.11 },
      V: (p, X) =>
        -1.43996 *
        p.Z *
        (1 / Math.sqrt((X - p.sep / 2) ** 2 + 0.0056) +
          1 / Math.sqrt((X + p.sep / 2) ** 2 + 0.0056)),
      help: "one electron shared by two: its levels split into bonding and antibonding",
    },
    chain6: {
      name: "Row of six atoms",
      d: { Z: 1, per: 0.25, n: 6 },
      V: (p, X) => {
        let s = 0;
        for (let i = 0; i < p.n; i++)
          s -=
            (1.43996 * p.Z) /
            Math.sqrt((X - (i - (p.n - 1) / 2) * p.per) ** 2 + 0.0056) /
            2;
        return s;
      },
    },
    messy: {
      name: "Disordered lattice (Anderson)",
      d: { n: 24, per: 0.12, V: 6, seed: 1 },
      V: (p, X) => {
        const u = Math.floor(X / p.per + p.n / 2);
        return u < 0 || u >= p.n ? 0 : p.V * noise(u, Math.round(p.seed));
      },
      knobs: [["seed", "another random one", 1, 50, ""]],
      help: "random heights: waves are trapped by their own echoes",
    },
    quasi: {
      name: "Quasicrystal",
      d: { n: 21, per: 0.14, V: 5, w: 0.06 },
      V: (p, X) => {
        // the Fibonacci word: a barrier or a gap by the golden ratio
        const u = X / p.per + p.n / 2,
          i = Math.floor(u);
        if (i < 0 || i >= p.n) return 0;
        const g = 0.6180339887,
          on = Math.floor((i + 2) * g) - Math.floor((i + 1) * g);
        return on && Math.abs(u - i - 0.5) * p.per < p.w / 2 ? p.V : 0;
      },
      help: "barriers in the order of the golden ratio: never repeating, never random",
    },
    cosine: {
      name: "Smooth crystal (cosine)",
      d: { n: 10, per: 0.25, V: 5 },
      V: (p, X) =>
        Math.abs(X) < (p.n * p.per) / 2
          ? (p.V / 2) * (1 - Math.cos((2 * PI * X) / p.per))
          : 0,
    },
    stairs: {
      name: "Staircase",
      d: { n: 5, per: 0.3, V: 1 },
      V: (p, X) =>
        p.V * Math.max(0, Math.min(p.n, Math.floor(X / p.per + p.n / 2 + 1))),
    },
    slope: {
      name: "Endless slope",
      d: { F: 1 },
      V: (p, X) => Math.max(-60, Math.min(60, p.F * X)),
      help: "a steady force everywhere: a packet speeds up as a ball would",
    },
  };
  const masses = {
    pi: [273.13204, "pion"],
    d: [3670.48296788, "deuteron"],
    t: [5496.92153573, "triton"],
    al: [7294.29954142, "α particle"],
    c12: [21874.6618, "carbon atom"],
    gaas: [0.067, "electron in GaAs"],
    insb: [0.014, "electron in InSb"],
    si: [0.26, "electron in silicon"],
    hh: [0.51, "heavy hole in GaAs"],
  };

  // ================================================================ nuclei (u; half-lives in s)
  const nu = ([k, name, Z, A, u, half, mode, d]) => [
    k,
    { name, Z, A, u, ...(half ? { half, mode, d } : {}) },
  ];
  const nuclides = Object.fromEntries(
    [
      ["Be7", "beryllium-7", 4, 7, 7.0169287, 53.22 * DAY, "stop"],
      ["C11", "carbon-11", 6, 11, 11.0114336, 20.364 * 60, "b+", "B11"],
      ["C13", "carbon-13", 6, 13, 13.00335483507],
      ["N13", "nitrogen-13", 7, 13, 13.00573861, 9.965 * 60, "b+", "C13"],
      ["N15", "nitrogen-15", 7, 15, 15.00010889888],
      ["O15", "oxygen-15", 8, 15, 15.0030656, 122.24, "b+", "N15"],
      ["O18", "oxygen-18", 8, 18, 17.99915961286],
      ["F18", "fluorine-18", 9, 18, 18.0009373, 109.77 * 60, "b+", "O18"],
      ["F19", "fluorine-19", 9, 19, 18.99840316273],
      ["Ne20", "neon-20", 10, 20, 19.9924401762],
      ["Ne22", "neon-22", 10, 22, 21.991385114],
      ["Na22", "sodium-22", 11, 22, 21.99443741, 2.6018 * YR, "b+", "Ne22"],
      ["Na23", "sodium-23", 11, 23, 22.989769282],
      ["Na24", "sodium-24", 11, 24, 23.99096295, 14.956 * 3600, "b-", "Mg24"],
      ["Mg24", "magnesium-24", 12, 24, 23.985041697],
      ["Si28", "silicon-28", 14, 28, 27.97692653465],
      ["P31", "phosphorus-31", 15, 31, 30.97376199842],
      ["P32", "phosphorus-32", 15, 32, 31.97390764, 14.268 * DAY, "b-", "S32"],
      ["S32", "sulfur-32", 16, 32, 31.9720711744],
      ["S35", "sulfur-35", 16, 35, 34.96903232, 87.37 * DAY, "b-", "Cl35"],
      ["Cl35", "chlorine-35", 17, 35, 34.968852682],
      ["Cl36", "chlorine-36", 17, 36, 35.96830682, 3.013e5 * YR, "b-", "Ar36"],
      ["Ar36", "argon-36", 18, 36, 35.967545105],
      ["Ar40", "argon-40", 18, 40, 39.9623831237],
      ["K39", "potassium-39", 19, 39, 38.9637064864],
      ["K40", "potassium-40", 19, 40, 39.963998166, 1.248e9 * YR, "b-", "Ca40"],
      ["Ca40", "calcium-40", 20, 40, 39.962590863],
      ["Ti48", "titanium-48", 22, 48, 47.94794198],
      ["Cr52", "chromium-52", 24, 52, 51.94050623],
      ["Fe56", "iron-56", 26, 56, 55.93493633],
      ["Co59", "cobalt-59", 27, 59, 58.93319429],
      ["Ni58", "nickel-58", 28, 58, 57.93534241],
      ["Ni62", "nickel-62", 28, 62, 61.92834537],
      ["Cu63", "copper-63", 29, 63, 62.92959772],
      ["Zn64", "zinc-64", 30, 64, 63.92914201],
      ["Kr90", "krypton-90", 36, 90, 89.9195279, 32.32, "b-", "Rb90"],
      ["Rb90", "rubidium-90", 37, 90, 89.9147982, 158, "b-", "Sr90"],
      ["Sr90", "strontium-90", 38, 90, 89.90773, 28.91 * YR, "b-", "Y90"],
      ["Y90", "yttrium-90", 39, 90, 89.9071439, 64.05 * 3600, "b-", "Zr90"],
      ["Zr90", "zirconium-90", 40, 90, 89.9046977],
      ["Sr96", "strontium-96", 38, 96, 95.921719, 1.07, "stop"],
      ["Mo98", "molybdenum-98", 42, 98, 97.90540482],
      ["Tc99", "technetium-99", 43, 99, 98.9062508, 2.111e5 * YR, "b-", "Ru99"],
      ["Ru99", "ruthenium-99", 44, 99, 98.9059341],
      ["Ag107", "silver-107", 47, 107, 106.9050916],
      ["Ag108", "silver-108", 47, 108, 107.9059503, 142.9, "b-", "Cd108"],
      ["Cd108", "cadmium-108", 48, 108, 107.9041834],
      ["Cd113", "cadmium-113", 48, 113, 112.90440813],
      ["Cd114", "cadmium-114", 48, 114, 113.90336509],
      ["Sn120", "tin-120", 50, 120, 119.90220163],
      ["I127", "iodine-127", 53, 127, 126.9044719],
      ["I131", "iodine-131", 53, 131, 130.9061263, 8.0252 * DAY, "b-", "Xe131"],
      ["Xe131", "xenon-131", 54, 131, 130.90508406],
      ["Xe135", "xenon-135", 54, 135, 134.907228, 9.14 * 3600, "stop"],
      ["Xe136", "xenon-136", 54, 136, 135.907214484],
      [
        "Cs137",
        "caesium-137",
        55,
        137,
        136.90708923,
        30.08 * YR,
        "b-",
        "Ba137",
      ],
      ["Ba137", "barium-137", 56, 137, 136.90582714],
      ["Gd157", "gadolinium-157", 64, 157, 156.9239686],
      ["Gd158", "gadolinium-158", 64, 158, 157.9241123],
      ["W184", "tungsten-184", 74, 184, 183.95093092],
      ["Pt195", "platinum-195", 78, 195, 194.9647917],
      ["Pb208", "lead-208", 82, 208, 207.9766525],
      ["Bi209", "bismuth-209", 83, 209, 208.9803991],
      ["Pb210", "lead-210", 82, 210, 209.9841889, 22.2 * YR, "b-", "Bi210"],
      [
        "Bi210",
        "bismuth-210",
        83,
        210,
        209.9841207,
        5.012 * DAY,
        "b-",
        "Po210",
      ],
      ["Po214", "polonium-214", 84, 214, 213.9952017, 1.6347e-4, "a", "Pb210"],
      ["Bi214", "bismuth-214", 83, 214, 213.9987116, 19.9 * 60, "b-", "Po214"],
      ["Pb214", "lead-214", 82, 214, 213.9998059, 27.06 * 60, "b-", "Bi214"],
      ["Po218", "polonium-218", 84, 218, 218.0089735, 185.88, "a", "Pb214"],
      ["Rn222", "radon-222", 86, 222, 222.0175782, 3.8215 * DAY, "a", "Po218"],
      ["Ra226", "radium-226", 88, 226, 226.0254103, 1600 * YR, "a", "Rn222"],
      ["Ra228", "radium-228", 88, 228, 228.0310707, 5.75 * YR, "stop"],
      ["Ac227", "actinium-227", 89, 227, 227.0277523, 21.772 * YR, "stop"],
      ["Th229", "thorium-229", 90, 229, 229.0317627, 7920 * YR, "stop"],
      ["Th230", "thorium-230", 90, 230, 230.0331341, 75400 * YR, "a", "Ra226"],
      ["Th232", "thorium-232", 90, 232, 232.0380558, 1.4e10 * YR, "a", "Ra228"],
      ["Th233", "thorium-233", 90, 233, 233.041582, 21.83 * 60, "b-", "Pa233"],
      [
        "Pa231",
        "protactinium-231",
        91,
        231,
        231.0358842,
        32650 * YR,
        "a",
        "Ac227",
      ],
      [
        "Pa233",
        "protactinium-233",
        91,
        233,
        233.040247,
        26.975 * DAY,
        "b-",
        "U233",
      ],
      [
        "Pa234",
        "protactinium-234",
        91,
        234,
        234.0433056,
        6.7 * 3600,
        "b-",
        "U234",
      ],
      ["U233", "uranium-233", 92, 233, 233.0396355, 1.592e5 * YR, "a", "Th229"],
      ["U234", "uranium-234", 92, 234, 234.0409523, 2.455e5 * YR, "a", "Th230"],
      [
        "Np237",
        "neptunium-237",
        93,
        237,
        237.0481736,
        2.144e6 * YR,
        "a",
        "Pa233",
      ],
      ["Pu238", "plutonium-238", 94, 238, 238.0495601, 87.7 * YR, "a", "U234"],
      ["Pu239", "plutonium-239", 94, 239, 239.0521636, 24110 * YR, "a", "U235"],
      ["Pu240", "plutonium-240", 94, 240, 240.0538138, 6561 * YR, "a", "U236"],
      [
        "Am241",
        "americium-241",
        95,
        241,
        241.0568293,
        432.6 * YR,
        "a",
        "Np237",
      ],
      ["Cm248", "curium-248", 96, 248, 248.0723499, 3.48e5 * YR, "stop"],
      [
        "Cf252",
        "californium-252",
        98,
        252,
        252.0816272,
        2.647 * YR,
        "a",
        "Cm248",
      ],
    ].map(nu)
  );
  // thermal neutron cross-sections in barns (Mughabghab; evaluated files), and a floor for fast ones
  const cap = (d, sig, fast = 0.001) => [{ out: [d, "g"], sig, fast }];
  const reactions = {
    "n+Pu239": [
      {
        out: ["Ba141", "Sr96", "n", "n", "n"],
        sig: 747.4,
        fast: 1.8,
        fission: true,
      },
      { out: ["Pu240", "g"], sig: 270.1, fast: 0.05 },
    ],
    "n+U233": [
      {
        out: ["Ba141", "Kr90", "n", "n", "n"],
        sig: 531.2,
        fast: 1.9,
        fission: true,
      },
      { out: ["U234", "g"], sig: 45.3, fast: 0.05 },
    ],
    "n+Th232": cap("Th233", 7.35, 0.1),
    "n+Cd113": cap("Cd114", 20600, 0.05),
    "n+Gd157": cap("Gd158", 254000, 0.05),
    "n+Xe135": cap("Xe136", 2.65e6, 0.05),
    "n+Co59": cap("Co60", 37.18),
    "n+Na23": cap("Na24", 0.53),
    "n+P31": cap("P32", 0.172),
    "n+Cl35": cap("Cl36", 43.6),
    "n+C12": cap("C13", 0.00353, 0),
    "n+Ag107": cap("Ag108", 37.6, 0.1),
    // the carbon cycle, and the other fires of stars
    "C12+H1": [{ out: ["N13", "g"] }],
    "C13+H1": [{ out: ["N14", "g"] }],
    "H1+N14": [{ out: ["O15", "g"] }],
    "H1+N15": [{ out: ["C12", "He4"] }],
    "H1+H2": [{ out: ["He3", "g"] }],
    "He3+He3": [{ out: ["He4", "H1", "H1"] }],
    "He3+He4": [{ out: ["Be7", "g"] }],
    "Be8+He4": [{ out: ["C12", "g"] }],
    "C12+He4": [{ out: ["O16", "g"] }],
    "He4+O16": [{ out: ["Ne20", "g"] }],
    "C12+C12": [{ out: ["Ne20", "He4"] }, { out: ["Na23", "H1"] }],
    "O16+O16": [{ out: ["Si28", "He4"] }, { out: ["P31", "H1"] }],
    "H2+Li6": [{ out: ["He4", "He4"] }],
    "Be9+H1": [{ out: ["Li6", "He4"] }],
    "F19+H1": [{ out: ["O16", "He4"] }],
  };

  return {
    space,
    gas,
    beam: { species, fields, foils },
    cells: { things, tools },
    cold: { species: species2, lights },
    molecules: { atoms, mols },
    atom,
    bond: { pieces, masses },
    nucleus: { nuclides, reactions },
  };
})();
