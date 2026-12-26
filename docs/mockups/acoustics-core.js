/*
 * What things sound like, from what they are: size, stiffness, density and how hard they meet.
 * Only formulas here, no sound card, so that Node can check them (check-acoustics.mjs).
 *
 * - A solid rings at its own tones. A compact one is taken as a ball of its size: Lamb's tones of a
 *   sphere, f = s·c_t/(2πa), with c_t = √(G/ρ). A long one is a free bar that bends:
 *   f = (βL)²/(2πL²)·√(EI/ρA).
 * - How much of each tone is heard is set by how long the two touch: Hertz's contact time
 *   τ = 2.87·(m²/(R·E*²·v))^⅕. Tones much faster than 1/τ are not woken. So a harder hit is brighter.
 * - The tones die away as e^(−πfηt), η being the material's loss factor.
 * - Sound falls as 1/r, comes r/c late, and is shifted by c/(c+v) from what moves away at v.
 *   Thin air carries less: a source's pressure goes as the density of the air around it.
 * - A closed wall lets through 1/√(1+(ωm″/2ρ₀c)²) of the pressure, m″ its weight for each m².
 */
const Acoustics = (() => {
  const { PI, sqrt, abs, min, max, cos, cbrt } = Math,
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
   * The share of its energy that a tone loses in each radian. Handbooks give ranges of a factor of
   * ten, and what holds a part takes more than the part itself: these are for loosely held things.
   */
  function loss(name, m) {
    if (/rubber|foam|gel|silicone|latex/i.test(name)) return 0.25;
    if (/glass|quartz|ceramic|alumina|porcelain|diamond|sapphire/i.test(name))
      return 1e-3;
    if (/wood|oak|pine|balsa|bamboo|maple|birch|cork/i.test(name)) return 0.015;
    if (/lead\b/i.test(name)) return 0.02;
    if (/stone|granite|concrete|brick|marble|ice/i.test(name)) return 0.01;
    if (m.metal ?? m.E > 40) return 5e-4;
    return 0.04;
  }
  /** what a material is for the ear, from a row of the big table, a name, or nothing */
  function stuff(x) {
    if (x && typeof x === "object") {
      const kind = x.kind;
      if (kind === "gas" || kind === "liquid" || !(x.E > 0))
        return { name: x.name ?? "gas", soft: true, E: 1e5, nu: 0.3, rho: x.rho ?? 1.2, eta: 1 }; // prettier-ignore
      return {
        name: x.name,
        E: x.E * 1e9,
        nu: min(0.499, x.nu ?? 0.3),
        rho: x.rho,
        eta: loss(x.name ?? "", {
          E: x.E,
          metal: kind === "metal" || kind === "alloy",
        }),
      };
    }
    const key = FEW[x] ? x : "unsaid",
      [E, nu, rho] = FEW[key];
    return { name: key, E: E * 1e9, nu, rho, eta: loss(key, { E }) };
  }
  /** the word for it: what the captions say */
  const word = (m) =>
    m.soft
      ? "Thud"
      : m.eta >= 0.2
        ? "Rubber"
        : /glass/i.test(m.name)
          ? "Glass"
          : m.eta === 0.015
            ? "Wood"
            : m.eta === 0.01
              ? "Stone"
              : m.E > 4e10
                ? "Metal"
                : "Knock";

  // ---------------------------------------------------------------- the tones
  // ωa/c_t of a ball's lowest tones (Lamb), for ν near 0.3: twist 2, squash 2, twist 3, squash 3, 4
  const BALL = [2.501, 2.65, 3.865, 3.95, 5.09],
    BAR = [4.73004, 7.8532, 10.9956, 14.1372, 17.2788];
  /** the tones of a body: its size a (m); or, for a bar, its length and thickness (m) */
  function tones(m, { a = 0.1, long = 0, thick = 0 }) {
    if (m.soft) return [];
    if (long > 4 * thick && thick > 0) {
      const c = sqrt(m.E / m.rho);
      // √(I/A) of a round bar is a quarter of its thickness
      return BAR.map((b) => (b * b * c * thick) / 4 / (2 * PI * long * long));
    }
    const ct = sqrt(m.E / (2 * (1 + m.nu)) / m.rho);
    return BALL.map((s) => (s * ct) / (2 * PI * a));
  }
  /** Hertz: how long two bodies touch, s. mass: the two together, 1/(1/m₁+1/m₂); R: of the curves */
  function touching(m1, m2, mass, R, v) {
    const Es = 1 / ((1 - m1.nu ** 2) / m1.E + (1 - m2.nu ** 2) / m2.E);
    return 2.87 * (mass ** 2 / (R * Es ** 2 * v)) ** 0.2;
  }
  /** how much of a tone f a push of length τ, half a wave of a sine, wakes; 1 for a slow tone */
  function woken(f, tau) {
    const x = 2 * f * tau;
    if (abs(x - 1) < 1e-6) return PI / 4;
    return abs(cos((PI * x) / 2) / (1 - x * x));
  }
  /**
   * A hit: { tau, power, ring: [{f, amp, die}], thump: {f, amp, die} }. one: what rings; other: what
   * it meets. The knock itself, air pushed aside by a body that stops short, has half a wave of τ.
   */
  function hit({ one, other, mass, v, a, long, thick }) {
    const R = max(1e-4, long ? thick / 2 || 0.01 : a),
      tau = min(0.05, touching(one, other, mass, R, v)),
      energy = 0.5 * mass * v * v,
      // What is heard goes as how fast the surface speeds up. A tone of speed v·woken has 2πf times that;
      // the knock itself at most πv/2τ: so a tone is 4fτ·woken as loud as the knock, and lasts longer.
      // Past twice 1/2τ the zeros of an exact half sine are smoothed over: no real push has them.
      loud = (f) =>
        4 *
        f *
        tau *
        (2 * f * tau < 2 ? woken(f, tau) : 0.707 / (2 * f * tau) ** 2),
      ring = tones(one, { a, long, thick })
        .map((f) => ({
          f,
          amp: loud(f),
          die: min(2.5, 1 / (PI * f * one.eta)),
        }))
        // past hearing, or dead before its first waves are over
        .filter((t) => t.f > 25 && t.f < 16000 && t.amp > 0.01);
    return {
      tau,
      energy,
      ring,
      thump: { f: max(35, min(6000, 0.5 / tau)), die: max(0.012, 3 * tau) },
    };
  }
  /** loudness on a screen's speaker: real ones differ a million times, so it goes as a fourth root */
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
  /** rubbing: its watts, and the rate at which bumps about half a millimetre apart go by */
  const rub = (v, W) => ({
    f: max(120, min(7000, abs(v) / 5e-4)),
    amp: min(0.2, 0.05 * max(0, W) ** 0.25),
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
  /** how long the push of a blast lasts at r (Sadovsky, W in kg of TNT), s */
  const push = (joules, r) =>
    1.2e-3 * (joules / 4.184e6) ** (1 / 6) * sqrt(max(0.1, r));

  return { AIR, stuff, word, tones, touching, woken, hit, level, speed, path, through, firing, motor, rub, wind, water, push, cube: (V) => cbrt((3 * V) / (4 * PI)) }; // prettier-ignore
})();
if (typeof module !== "undefined") module.exports = Acoustics;
