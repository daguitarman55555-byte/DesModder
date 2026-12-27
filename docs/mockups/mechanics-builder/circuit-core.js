/*
 * Circuits with real wires, solved by Kirchhoff's laws (Rafael, 2026-12-21).
 *
 * Ideal wires join pins into nets; the unknowns are the nets' voltages and the
 * equations say that no current is lost at any net. Every branch is written as
 * i = g·v + s, so sources and coils need no unknowns of their own. Time goes by
 * TR-BDF2: second order, and stable however fast a part is. Diodes and
 * transistors are solved by Newton's method.
 *
 * Nets that only meet through ground or through a gate's input cannot disturb
 * each other, so each such island has its own small sparse matrix (Sparse), factored again only
 * when a conductance changes. That is what lets hundreds of gates run live.
 *
 * Runs in the page and in node.
 */
const Circuit = (() => {
  const GAMMA = 2 - Math.SQRT2,
    D = GAMMA / 2,
    B0 = Math.SQRT2 / 4, // the method's weights for an integral over a step
    LEFT = (3 * GAMMA * GAMMA - 4 * GAMMA + 2) / (6 * (2 - GAMMA)), // its error, by the third slope
    ERR = 5e-6, // of the whole, in one step: about 120 steps a swing, late by 1 part in 10,000
    VT = 0.025852; // kT/e at 300 K
  const VDD = 5,
    ROUT = 100;
  const SIGMA = 5.670374e-8;

  const num = (label, unit, def, min = 0, max) => ({
    label,
    unit,
    def,
    min,
    max,
  });
  /** how many: a whole number from 1 to max */
  const count = (label, def, max) => ({
    ...num(label, "", def, 1, max),
    whole: true,
  });
  /** pins: [x, y] in grid units; a two-pin part lies along x */
  const two = [
    [-2, 0],
    [2, 0],
  ];
  const gate = (n) =>
    n === 1
      ? [
          [-2, 0],
          [2, 0],
        ]
      : [
          [-2, 1],
          [-2, -1],
          [2, 0],
        ];
  const PARTS = {
    battery: {
      name: "Battery",
      pins: two,
      group: "Sources",
      props: {
        eps: num("voltage", "V", 9, -1e6),
        r: num("internal resistance", "Ω", 0.2, 1e-3),
      },
    },
    ac: {
      name: "AC source",
      pins: two,
      group: "Sources",
      props: {
        eps: num("peak voltage", "V", 9),
        f: num("frequency", "Hz", 1),
        r: num("internal resistance", "Ω", 0.2, 1e-3),
      },
    },
    solar: {
      name: "Solar cell",
      pins: two,
      group: "Sources",
      props: {
        area: num("area", "cm²", 100, 0.01),
        eta: num("light turned into charge", "", 0.9, 0, 1),
        cells: num("cells in series", "", 10, 1),
        r: num("series resistance", "Ω", 0.2, 1e-3),
      },
    },
    teg: {
      name: "Nuclear heat generator",
      pins: two,
      group: "Sources",
      props: {
        heat: num("decay heat now", "W", 60),
        life: num("half-life", "years", 87.7, 1e-9),
        S: num("Seebeck coefficient", "V/K", 0.05),
        r: num("resistance", "Ω", 2, 1e-3),
        k: num("heat leak", "W/K", 0.12, 1e-6),
        Ch: num("heat capacity", "J/K", 0.4, 1e-3),
      },
      // when its fuel is what lies on the nucleus level
      more: {
        mass: num("fuel", "g", 1, 0),
        size: num("radius of the core", "cm", 18, 0.1),
        alpha: num("reactivity lost per kelvin", "1/K", 1.4e-5, 0),
      },
    },
    photodiode: {
      name: "Photodiode",
      pins: two,
      group: "Between levels",
      props: {
        area: num("area", "cm²", 1, 1e-4),
        gap: num("distance from the tube", "cm", 1, 0.01),
        eta: num("electrons per photon", "", 0.6, 0, 1),
        cells: num("cells in series", "", 1, 1),
        r: num("series resistance", "Ω", 10, 1e-3),
      },
    },
    gastube: {
      name: "Gas tube",
      pins: two,
      group: "Between levels",
      props: {
        G: num("current at 1 V", "A/V^1.5", 2e-5, 0),
        pa: num("gas pressure", "Pa", 5, 0),
        len: num("path through the gas", "cm", 5, 0.01),
      },
    },
    rod: {
      name: "Control rod",
      pins: two,
      group: "Between levels",
      props: {
        R: num("magnet's resistance", "Ω", 48, 1e-3),
        worth: num("reactivity it takes", "", 0.05, 0),
      },
    },
    resistor: {
      name: "Resistor",
      pins: two,
      group: "Basic",
      props: { R: num("resistance", "Ω", 10, 1e-3) },
    },
    capacitor: {
      name: "Capacitor",
      pins: two,
      group: "Basic",
      props: {
        C: num("capacitance", "F", 0.05, 1e-12),
        v0: num("starting voltage", "V", 0, -1e6),
      },
    },
    inductor: {
      name: "Coil",
      pins: two,
      group: "Basic",
      props: {
        L: num("inductance", "H", 1, 1e-9),
        r: num("wire resistance", "Ω", 0.1, 0),
      },
    },
    lamp: {
      name: "Lamp",
      pins: two,
      group: "Basic",
      props: {
        P: num("rated power", "W", 5, 1e-3),
        V: num("rated voltage", "V", 9, 0.01),
      },
    },
    fuse: {
      name: "Fuse",
      pins: two,
      group: "Basic",
      props: { I: num("rated current", "A", 2, 1e-6) },
    },
    ammeter: { name: "Ammeter", pins: two, group: "Basic", props: {} },
    voltmeter: { name: "Voltmeter", pins: two, group: "Basic", props: {} },
    ground: { name: "Ground", pins: [[0, 1]], group: "Basic", props: {} },
    switch: { name: "Switch", pins: two, group: "Control", props: {} },
    button: { name: "Push button", pins: two, group: "Control", props: {} },
    relay: {
      name: "Relay",
      pins: [
        [-2, 1],
        [-2, -1],
        [2, 0],
        [2, 1],
        [2, -1],
      ],
      group: "Control",
      props: {
        R: num("coil resistance", "Ω", 50, 1e-3),
        L: num("coil inductance", "H", 0.5, 1e-9),
        on: num("pulls in at", "A", 0.05, 1e-9),
        off: num("lets go at", "A", 0.02, 0),
      },
    },
    touch: {
      name: "Touch switch",
      pins: two,
      group: "Control",
      props: { reach: num("closes when a body is within", "m", 0.25, 0) },
    },
    ldr: {
      name: "Light sensor",
      pins: two,
      group: "Control",
      props: {
        R10: num("resistance at 1 W/m²", "Ω", 2000, 1e-3),
        a: num("steepness", "", 0.8),
      },
    },
    diode: {
      name: "Diode",
      pins: two,
      group: "Electronics",
      props: {
        Is: num("saturation current", "A", 1e-12, 1e-30),
        n: num("ideality", "", 1, 0.5),
      },
    },
    led: {
      name: "LED",
      pins: two,
      group: "Electronics",
      props: {
        nm: num("wavelength", "nm", 625, 200),
        I: num("rated current", "A", 0.02, 1e-6),
      },
    },
    npn: {
      name: "Transistor NPN",
      pins: [
        [-2, 0],
        [0, 2],
        [0, -2],
      ],
      group: "Electronics",
      props: {
        beta: num("current gain", "", 150, 1),
        Is: num("saturation current", "A", 1e-14, 1e-30),
      },
    },
    nmos: {
      name: "Transistor MOSFET",
      pins: [
        [-2, 0],
        [0, 2],
        [0, -2],
      ],
      group: "Electronics",
      props: {
        Vt: num("threshold", "V", 2, -100),
        k: num("strength", "A/V²", 0.5, 1e-9),
      },
    },
    clock: {
      name: "Clock",
      pins: [[2, 0]],
      group: "Logic (5 V)",
      props: { f: num("frequency", "Hz", 2, 1e-6) },
    },
    not: { name: "NOT", pins: gate(1), group: "Logic (5 V)", props: {} },
    and: { name: "AND", pins: gate(2), group: "Logic (5 V)", props: {} },
    or: { name: "OR", pins: gate(2), group: "Logic (5 V)", props: {} },
    nand: { name: "NAND", pins: gate(2), group: "Logic (5 V)", props: {} },
    nor: { name: "NOR", pins: gate(2), group: "Logic (5 V)", props: {} },
    xor: { name: "XOR", pins: gate(2), group: "Logic (5 V)", props: {} },
    dff: {
      name: "Memory bit (D flip-flop)",
      pins: [
        [-2, 1],
        [-2, -1],
        [2, 1],
        [2, -1],
      ],
      group: "Logic (5 V)",
      props: {},
    },
    motor: {
      name: "Motor / generator",
      pins: two,
      group: "Machines",
      props: {
        K: num("motor constant K", "N·m/A", 0.3, 0),
        R: num("winding resistance", "Ω", 1, 1e-3),
        L: num("winding inductance", "H", 0.01, 1e-9),
        mf: num("own flywheel: mass", "kg", 0.5, 1e-6),
        rf: num("own flywheel: radius", "m", 0.2, 1e-4),
        b: num("bearing friction", "N·m·s", 0.0005, 0),
        ratio: num("turns per turn of what it drives", "", 1, -1e4),
      },
    },
    turbine: {
      name: "Water turbine",
      pins: two,
      group: "Machines",
      props: {
        K: num("generator constant K", "N·m/A", 0.6, 0),
        R: num("winding resistance", "Ω", 1, 1e-3),
        L: num("winding inductance", "H", 0.01, 1e-9),
        b: num("bearing friction", "N·m·s", 0.002, 0),
        Rt: num("wheel radius", "m", 0.35, 0.02),
        mf: num("wheel's mass", "kg", 0.33, 1e-6),
      },
    },
  };
  /** SPICE's DEVfetlim: a gate's step is small near the threshold, larger away from it */
  function fetGate(v, old, Vt) {
    const hi = Math.abs(2 * (old - Vt)) + 2,
      lo = hi / 2 + 2,
      far = Vt + 3.5,
      d = v - old;
    if (old >= Vt) {
      if (old >= far) {
        if (d <= 0)
          return v >= far ? Math.max(v, old - lo) : Math.max(v, Vt + 2);
        return Math.min(v, old + hi);
      }
      return d <= 0 ? Math.max(v, Vt - 0.5) : Math.min(v, Vt + 4);
    }
    if (d <= 0) return Math.max(v, old - hi);
    return v <= Vt + 0.5 ? Math.min(v, old + lo) : Vt + 0.5;
  }
  /** SPICE's DEVlimvds, for the drain */
  function fetDrain(v, old) {
    if (old >= 3.5)
      return v > old ? Math.min(v, 3 * old + 2) : v < 3.5 ? Math.max(v, 2) : v;
    return v > old ? Math.min(v, 4) : Math.max(v, -0.5);
  }
  const isCell = (c) => c.type === "solar" || c.type === "photodiode";
  const LOGIC = {
    not: (a) => a ^ 1,
    and: (a, b) => a & b,
    or: (a, b) => a | b,
    nand: (a, b) => (a & b) ^ 1,
    nor: (a, b) => (a | b) ^ 1,
    xor: (a, b) => a ^ b,
  };
  const word = (v, from, n) => {
    let x = 0;
    for (let k = 0; k < n; k++) x |= v[from + k] << k;
    return x;
  };
  const bits = (x, n) => Array.from({ length: n }, (_, k) => (x >> k) & 1);
  const KINDS = ["not", "and", "or", "nand", "nor", "xor", "dff"],
    DFF = 7,
    BUDGET = 7; // ms of a picture that a quick clock may take
  const LETGO = 2; // an output that drives nothing, so others can use the wire
  /**
   * Digital parts: how many pins are inputs, and what the outputs become. They
   * run on events: a part is looked at again only when one of its inputs has
   * changed, so a processor costs what changes in it, not what it is made of.
   */
  /** a memory's word on its pins, made anew only when it is another word */
  const put = (S, key, x, n) => {
    if (S.key !== key || S.word !== x) {
      S.key = key;
      S.word = x;
      const o = S.o?.length === n ? S.o : (S.o = new Uint8Array(n));
      for (let k = 0; k < n; k++) o[k] = key < 0 ? LETGO : (x >> k) & 1;
    }
    return S.o;
  };
  const DEV = {
    clock: { ins: () => 0, run: (S) => [S.tick ? 1 : 0] },
    geiger: { ins: () => 0, run: (S) => [S.tick ? 1 : 0] },
    // a small computer (robots.js runs it), a knob and a range finder
    mcu: { ins: () => 4, run: (S) => S.pins ?? [0, 0, 0, 0, 0, 0, 0, 0] },
    knob: { ins: () => 0, run: (S, v, p) => [Math.min(1, p.set / 100)] },
    sonar: { ins: () => 0, run: (S) => [S.share ?? 1] },
    high: { ins: () => 0, run: () => [1] },
    hand: { ins: () => 0, run: (S, v, p) => [p.on] },
    table: {
      ins: (p) => p.n,
      run: (S, v, p) => p.rows[v.reduce((a, x) => 2 * a + x, 0)],
    },
    // a closed chip as one piece of code, made from its own gates (see forge)
    code: {
      ins: (p) => p.J.ins,
      run(S, v, { J }) {
        const { reg, d, c } = S;
        J.run(v, reg, S.o, S.d1, S.c1);
        // the flip-flops take what waited before the clock went up, and what that changes comes
        // out one gate delay later: a clock that is passed on arrives before new data
        S.again = false;
        for (let i = 0; i < J.on.length; i++)
          if (S.c1[i] && !c[i] && !S.was) {
            for (const r of J.on[i]) reg[r] = d[r];
            S.again = true;
          }
        S.d = S.d1;
        S.d1 = d;
        S.c = S.c1;
        S.c1 = c;
        return S.o;
      },
    },
    dff: {
      ins: () => 2,
      hears: () => [1], // what waits at D changes nothing until the clock goes up
      run(S, v) {
        if (v[1] && !S.was) S.q = v[0];
        S.was = v[1];
        return [S.q, S.q ^ 1];
      },
    },
    tri: { ins: () => 2, run: (S, v) => [v[1] ? v[0] : LETGO] },
    rom: {
      ins: (p) => p.A + 1,
      run(S, v, p) {
        if (!v[p.A]) return put(S, -1, 0, p.D);
        const at = word(v, 0, p.A);
        return put(S, at, p.data?.[at] ?? 0, p.D);
      },
    },
    // pins: address, data in, write on the clock's edge, clock, enable; data out
    ram: {
      ins: (p) => p.A + p.D + 3,
      hears: (p) => [
        ...Array(p.A).keys(),
        p.A + p.D + 1, // clock
        p.A + p.D + 2,
      ],
      run(S, v, p) {
        const at = word(v, 0, p.A),
          k = p.A + p.D;
        S.mem ??= Array.from({ length: 2 ** p.A }, (_, i) => p.data?.[i] ?? 0);
        if (v[k + 1] && !S.was && v[k]) S.mem[at] = word(v, p.A, p.D);
        S.was = v[k + 1];
        return v[k + 2] ? put(S, at, S.mem[at], p.D) : put(S, -1, 0, p.D);
      },
    },
    probe: { ins: () => 1, run: () => [] },
    hex: { ins: () => 4, run: (S, v) => ((S.show = word(v, 0, 4)), []) },
    // a screen of 2^X by 2^Y dots: address, colour bit, write, clock
    screen: {
      ins: (p) => p.X + p.Y + 3,
      hears: (p) => [p.X + p.Y + 2],
      run(S, v, p) {
        const k = p.X + p.Y;
        S.mem ??= new Array(2 ** k).fill(0);
        if (v[k + 2] && !S.was && v[k + 1]) S.mem[word(v, 0, k)] = v[k];
        S.was = v[k + 2];
        return [];
      },
    },
  };
  for (const [k, f] of Object.entries(LOGIC))
    DEV[k] = {
      ins: () => (k === "not" ? 1 : 2),
      run: (S, v) => [f(v[0], v[1])],
    };
  /** a column of pins on one side of a box, top to bottom, one apart */
  const column = (x, n, top) =>
    Array.from({ length: n }, (_, k) => [x, top - k]);
  const boxes = new Map(); // the pins of a box are asked for at every drawing
  const box = (left, right, half = 2.5) => {
    const key = `${left},${right},${half}`;
    let b = boxes.get(key);
    if (!b) boxes.set(key, (b = boxPins(left, right, half)));
    return b;
  };
  const boxPins = (left, right, half) => {
    const h = Math.max(left, right),
      x = half + 0.5;
    return [...column(-x, left, (h - 1) / 2), ...column(x, right, (h - 1) / 2)];
  };
  Object.assign(PARTS, {
    tri: {
      name: "Bus driver (3-state)",
      pins: [
        [-2, 0],
        [0, 1],
        [2, 0],
      ],
      names: ["in", "on", "out"],
      group: "Logic (5 V)",
      props: {},
    },
    rom: {
      name: "Program memory (ROM)",
      pins: (p) => box(p.A + 1, p.D),
      names: (p) => [...tags("A", p.A), "on", ...tags("D", p.D)],
      group: "Logic (5 V)",
      props: {
        A: count("address bits", 4, 14),
        D: count("data bits", 8, 24),
      },
    },
    ram: {
      name: "Memory (RAM)",
      pins: (p) => box(p.A + p.D + 3, p.D),
      names: (p) => [
        ...tags("A", p.A),
        ...tags("I", p.D),
        "write",
        "clk",
        "on",
        ...tags("D", p.D),
      ],
      group: "Logic (5 V)",
      props: {
        A: count("address bits", 4, 14),
        D: count("data bits", 8, 24),
      },
    },
    hex: {
      name: "Digit display",
      pins: column(-2, 4, 1.5),
      names: ["1", "2", "4", "8"],
      group: "Logic (5 V)",
      props: {},
    },
    screen: {
      name: "Dot screen",
      pins: (p) => column(-5, p.X + p.Y + 3, (p.X + p.Y + 2) / 2),
      names: (p) => [
        ...tags("X", p.X),
        ...tags("Y", p.Y),
        "dot",
        "write",
        "clk",
      ],
      group: "Logic (5 V)",
      props: {
        X: count("columns, 2 to the", 3, 6),
        Y: count("rows, 2 to the", 3, 6),
      },
    },
    high: {
      name: "Always on",
      pins: [[1, 0]],
      group: "Logic (5 V)",
      props: {},
    },
    probe: {
      name: "Signal light",
      pins: [[-1, 0]],
      group: "Logic (5 V)",
      props: {},
    },
    label: { name: "Named wire", pins: [[0, 0]], group: "Basic", props: {} },
    geiger: {
      name: "Geiger counter",
      pins: [[2, 0]],
      group: "Between levels",
      props: {
        m: num("sample", "ng", 0.1, 0),
        d: num("distance to the sample", "cm", 3, 0.01),
        r: num("window radius", "cm", 1, 0.01),
      },
    },
    dome: {
      name: "Charged dome",
      pins: [],
      group: "Lightning",
      props: {
        Rs: num("radius", "m", 0.3, 0.02),
        I: num("charging current", "µA", 20, 0),
      },
    },
    cloud: {
      name: "Storm cloud",
      pins: [],
      group: "Lightning",
      props: {
        Q: num("charge in a flash", "C", 5, 0),
        every: num("time between flashes", "s", 5, 1),
      },
    },
    spike: {
      name: "Lightning rod",
      pins: [[0, -2]],
      group: "Lightning",
      props: {},
    },
    // not electrical: benches a few centimetres wide (levitate.js runs them). Each has a place of its own, so
    // they are off the shelf and only in examples: with plain blocks locking.js does the same on the plane
    levsuper: {
      name: "Superconductor",
      pins: [],
      group: "Levitation",
      hidden: true,
      props: {
        Br: num("magnet's remanence", "T", 1.3, 0.05),
        R: num("magnet's radius", "mm", 5, 1),
        h: num("magnet's height", "mm", 4, 1),
        z0: num("cooled at a height of", "mm", 12, 3),
        T: num("temperature of the superconductor", "K", 77, 1),
        Tc: num("superconducts below", "K", 92, 1),
        c: num("damping", "mN·s/m", 8, 0),
      },
    },
    levdia: {
      name: "Between graphite",
      pins: [],
      group: "Levitation",
      hidden: true,
      props: {
        Br: num("magnet's remanence", "T", 1.3, 0.05),
        R: num("magnet's radius", "mm", 2, 0.5),
        h: num("magnet's height", "mm", 2, 0.5),
        chi: num("susceptibility χ", "10⁻⁶", -450, -1e6),
        gap: num("gap between the sheets", "mm", 5, 1),
        lift: num("lifting magnet's height, from its best", "mm", 0, -50),
      },
    },
    levsheet: {
      name: "Moving copper",
      pins: [],
      group: "Levitation",
      hidden: true,
      props: {
        Br: num("magnet's remanence", "T", 1.3, 0.05),
        R: num("magnet's radius", "mm", 5, 1),
        h: num("magnet's height", "mm", 6, 1),
        v: num("speed of the copper", "m/s", 12, -1e3, 1e3),
        d: num("its thickness", "mm", 5, 0.1),
        sigma: num("its conductivity", "MS/m", 59.6, 0),
      },
    },
    levservo: {
      name: "Servo magnet",
      pins: [
        [-8, 1],
        [-8, -1],
      ],
      group: "Levitation",
      hidden: true,
      props: {
        aim: num("height to hold", "mm", 30, 5),
        Br: num("magnet's remanence", "T", 1.3, 0.05),
        N: num("turns of the coil", "", 600, 1),
        ohm: num("its resistance", "Ω", 8, 0.1),
        henry: num("its inductance", "mH", 12, 0.1),
        kp: num("answer to height", "A/m", 160),
        kd: num("answer to speed", "A·s/m", 4),
        vmax: num("its own supply, while no wire is joined", "V", 24, 0),
      },
    },
    levtop: {
      name: "Spinning top",
      pins: [],
      group: "Levitation",
      hidden: true,
      props: {
        f: num("spin", "turns/s", 27),
        mass: num("mass", "g", 32.1, 1),
        Br: num("remanence of the base", "T", 0.4, 0.05),
        fade: num("spin lost to the air", "%/s", 1, 0),
      },
    },
    // not electrical: a stream of water for a turbine, or into a tub
    tap: {
      name: "Water tap",
      pins: [],
      group: "Machines",
      props: { flow: num("flow", "kg/s", 5, 0) },
    },
    // ---- made of something: matter.ts has the materials
    bar: {
      name: "Bar of a material",
      pins: two,
      group: "Materials",
      props: {
        L: num("length", "cm", 10, 0.1),
        A: num("cross-section", "mm²", 20, 1e-4),
      },
    },
    bimetal: {
      name: "Bimetal switch",
      pins: two,
      group: "Materials",
      props: {
        L: num("length", "cm", 4, 0.1),
        h: num("both strips together", "mm", 0.2, 1e-3),
        w: num("width", "mm", 5, 0.01),
        gap: num("lets go when bent by", "mm", 1.5, 0),
        snap: num("comes back sooner by", "mm", 0.3, 0),
      },
    },
    coil: {
      name: "Wound coil",
      pins: two,
      group: "Materials",
      props: {
        N: num("turns", "", 200, 1),
        l: num("length", "cm", 5, 0.1),
        d: num("width", "cm", 2, 0.1),
        w: num("wire thickness", "mm", 0.5, 0.01),
      },
    },
    burner: {
      name: "Burner",
      pins: [[0, 1]],
      group: "Materials",
      props: { P: num("heat it can give", "W", 50) },
    },
    icebath: {
      name: "Ice bath",
      pins: [[0, 1]],
      group: "Materials",
      props: { T: num("kept at", "°C", 0, -273) },
    },
    thermo: {
      name: "Thermometer",
      pins: [[0, -1]],
      group: "Materials",
      props: {},
    },
    tub: {
      name: "Tub of liquid",
      pins: [],
      group: "Materials",
      props: {
        w: num("width", "grid steps", 12, 2),
        h: num("height", "grid steps", 6, 2),
        full: num("filled at the start", "%", 60),
        deep: num("depth into the page", "cm", 10, 0.1),
        a: num("radius of the bare wires", "mm", 2, 0.05),
      },
    },
    chip: {
      name: "Chip",
      // drawn as a box, or as the gate it stands for
      pins: (p) =>
        looksLike(p.def)
          ? PARTS[p.def.look].pins
          : box(
              p.def.ports.filter((x) => x.side < 0).length,
              p.def.ports.filter((x) => x.side > 0).length,
              p.def.half
            ),
      names: (p) => chipPorts(p.def).map((x) => x.name),
      group: "Chips",
      props: {},
    },
  });
  /** a chip can be drawn as a gate while it has that gate's pins */
  function looksLike(def) {
    return (
      def.look &&
      PARTS[def.look].pins.length === def.ports.length &&
      def.ports.filter((x) => x.side > 0).length ===
        (def.look === "dff" ? 2 : 1)
    );
  }
  function tags(s, n) {
    return Array.from({ length: n }, (_, k) => s + k);
  }
  /** a chip's ports in pin order: those on the left, then those on the right */
  function chipPorts(def) {
    return [
      ...def.ports.filter((x) => x.side < 0),
      ...def.ports.filter((x) => x.side > 0),
    ];
  }
  Object.assign(PARTS, {
    mcu: {
      name: "Small computer",
      pins: [
        ...[3, 1, -1, -3].map((y) => [-4, y]),
        ...[0, 1, 2, 3, 4, 5, 6, 7].map((k) => [4, 3.5 - k]),
      ],
      names: [...tags("A", 4), ...tags("D", 8)],
      group: "Robots",
      props: { MHz: num("speed", "million steps/s", 16, 0.001) },
    },
    driver: {
      name: "Motor driver",
      pins: [
        [-3, 1],
        [-3, -1],
        [0, 3],
        [0, -3],
        [3, 1],
        [3, -1],
      ],
      names: ["+", "−", "V", "0", "a", "b"],
      group: "Robots",
      props: { R: num("resistance", "Ω", 0.1, 1e-3) },
    },
    knob: {
      name: "Knob (0 to 5 V)",
      pins: [[2, 0]],
      group: "Robots",
      props: { set: num("turned to", "%", 50, 0) },
    },
    sonar: {
      name: "Range finder (0 to 5 V)",
      pins: [[-2, 0]],
      group: "Robots",
      props: { far: num("5 V means", "m", 2, 0.05) },
    },
  });
  /** wires in a liquid: made while running, never placed by hand */
  Object.assign(PARTS, {
    // a finger on a chip's input pin, and a chip worked out from its truth table
    law: { name: "Part with a rule", pins: two, props: {}, hidden: true },
    hand: { pins: [[1, 0]], props: {}, hidden: true },
    table: {
      pins: (p) =>
        Array.from({ length: p.n + p.rows[0].length }, (_, i) => [i, 0]),
      props: {},
      hidden: true,
    },
    code: {
      pins: (p) => p.J.pins.map((_, i) => [i, 0]),
      props: {},
      hidden: true,
    },
    cell: { pins: two, props: {}, hidden: true },
    film: { pins: two, props: {}, hidden: true },
  });
  /** pins that carry heat, not current */
  const TAFEL = 0.0521;
  const HEAT = new Set(["burner", "icebath", "thermo"]);
  const AIR = 293.15,
    FLAME = 2200, // a gas flame, K
    CELLS = 20;
  const matter = () =>
    (Circuit.matter ??= globalThis.MechEngine?.Matter) ?? null;
  const stuff = (id) => matter().MATERIALS[id];
  /** a bimetal: its resistance, heat capacity, surface, and how far its tip goes for a kelvin, m */
  function strips(c) {
    const p = c.props,
      a = stuff(p.a ?? "brass"),
      b = stuff(p.b ?? "invar"),
      [L, h, w] = [p.L / 100, p.h / 1000, p.w / 1000];
    return {
      R: L / ((w * h * (1 / a.re + 1 / b.re)) / 2),
      C: (L * w * h * (a.rho * a.c + b.rho * b.c)) / 2,
      A: 2 * L * (w + h),
      bend: matter().bimetal(a, b, L, h),
    };
  }
  /** a wound coil's inductance and resistance, from its shape */
  function wind(c) {
    const p = c.props,
      M = matter(),
      core = p.core ? stuff(p.core) : null,
      W = M.windCoil(
        p.N,
        p.l / 100,
        p.d / 100,
        p.w / 1000,
        stuff(p.wire ?? "Cu"),
        core
      );
    Object.assign(p, { L: W.L, r: W.r });
    return Object.assign(W, { Bs: core?.Bs });
  }
  const pinsOf = (c) => {
    const p = PARTS[c.type].pins;
    return typeof p === "function" ? p(c.props) : p;
  };
  const namesOf = (c) => {
    const p = PARTS[c.type].names;
    return typeof p === "function" ? p(c.props) : (p ?? []);
  };
  /**
   * Chips opened up: a chip is only a drawing around the parts inside it, so
   * the solver sees those parts and nothing about it is approximated.
   */
  function flatten(comps, wires, open, raw) {
    const out = { comps: [], wires: [] },
      codes = new Map();
    const inner = new Map(); // "chip.pin" → the pin inside
    const go = (list, ws, pre, names) => {
      for (const c of list) {
        const id = pre + c.id;
        if (c.type === "chip") {
          const { def } = c.props;
          if (def.fast && !open?.has(id)) {
            // its inside is known from its truth table, and nobody is looking
            const { type, ...p } = def.fast,
              k = { id: id + "/=", type, props: p };
            k.S = c.S?.fast ?? fresh(k);
            (c.S ??= {}).fast = k.S;
            DEV[type]?.close?.(c.S);
            out.comps.push(k);
            chipPorts(def).forEach((x, i) =>
              inner.set(`${id}.${i}`, [k.id, i])
            );
            continue;
          }
          c.S ??= {};
          if (!raw && !open?.has(id)) {
            if (!codes.has(def)) codes.set(def, forge(def));
            const J = codes.get(def);
            if (J) {
              const k = forged(c, id, J);
              out.comps.push(k);
              J.pins.forEach((x, i) => inner.set(`${id}.${x}`, [k.id, i]));
              continue;
            }
          }
          settleBits(c.S);
          c.S.in ??= new Map();
          const kids = def.comps.map((k) => {
            let S = c.S.in.get(k.id);
            if (!S) c.S.in.set(k.id, (S = k.type === "chip" ? {} : fresh(k)));
            return { ...k, S };
          });
          // what it remembered while it was closed goes to the parts inside
          if (def.fast && DEV[def.fast.type]?.open) {
            c.S.fast ??= fresh({ type: def.fast.type, props: {} });
            DEV[def.fast.type].open(c.S, kids);
          }
          chipPorts(def).forEach((x, i) =>
            inner.set(`${id}.${i}`, [`${id}/${x.at[0]}`, x.at[1]])
          );
          go(kids, def.wires, id + "/", id + "/");
        } else {
          c.S ??= fresh(c);
          out.comps.push(pre ? Object.assign(c, { id, scope: names }) : c);
        }
      }
      for (const [a, b] of ws)
        out.wires.push([
          [pre + a[0], a[1]],
          [pre + b[0], b[1]],
        ]);
    };
    go(comps, wires, "", "");
    const deep = ([id, k]) => {
      let at = [id, k];
      while (inner.has(`${at[0]}.${at[1]}`))
        at = inner.get(`${at[0]}.${at[1]}`);
      return at;
    };
    out.wires = out.wires.map(([a, b]) => [deep(a), deep(b)]);
    out.deep = deep;
    return out;
  }

  /** the nets a drawing makes: each part gets c.n, its pins' net numbers; returns how many */
  function netsOf(comps, wires) {
    const up = new Map();
    const find = (k) => {
      while (up.get(k) !== k) {
        up.set(k, up.get(up.get(k)));
        k = up.get(k);
      }
      return k;
    };
    for (const c of comps)
      pinsOf(c).forEach((_, i) => up.set(`${c.id}.${i}`, `${c.id}.${i}`));
    for (const [[a, i], [b, j]] of wires) {
      const x = `${a}.${i}`,
        y = `${b}.${j}`;
      if (up.has(x) && up.has(y)) up.set(find(x), find(y));
    }
    // the same name is the same wire, inside its own chip
    const named = new Map();
    // a dot without a name is only a joint
    for (const c of comps)
      if (c.type === "label" && c.props.name) {
        const k = (c.scope ?? "") + (c.props.name ?? ""),
          pin = `${c.id}.0`;
        if (named.has(k)) up.set(find(pin), find(named.get(k)));
        else named.set(k, pin);
      }
    // all ground symbols are one net, number 0
    const names = new Map();
    for (const c of comps)
      if (c.type === "ground") names.set(find(`${c.id}.0`), 0);
    let next = 1;
    for (const c of comps)
      c.n = pinsOf(c).map((_, i) => {
        const r = find(`${c.id}.${i}`);
        if (!names.has(r)) names.set(r, next++);
        return names.get(r);
      });
    return next;
  }

  /**
   * A chip of gates that nobody looks into, as one piece of code. Its own gates are put in the
   * order in which signals pass them and written out as one line of code each, as hardware
   * simulators such as Verilator do. Nothing is assumed about what the chip is for, and its
   * flip-flops keep their bits when it is opened and its gates run one by one again.
   * Null for chips that are too small, or that hold anything but gates, or latches.
   */
  const GATES = {
    not: (a) => `1^${a}`,
    and: (a, b) => `${a}&${b}`,
    or: (a, b) => `${a}|${b}`,
    xor: (a, b) => `${a}^${b}`,
    nand: (a, b) => `1^(${a}&${b})`,
    nor: (a, b) => `1^(${a}|${b})`,
  };
  const SMALL = 12;
  const onlyGates = (def, seen = new Map()) => {
    if (!seen.has(def)) {
      let n = 0;
      seen.set(def, 0);
      for (const c of def.comps) {
        if (c.type === "chip") {
          const m = c.props.def.fast ? NaN : onlyGates(c.props.def, seen);
          n += m;
        } else if (GATES[c.type] || c.type === "dff") n++;
        else if (c.type !== "label" && c.type !== "high") n = NaN;
      }
      seen.set(def, n);
    }
    return seen.get(def);
  };
  function forge(def) {
    if (!(onlyGates(def) >= SMALL)) return null;
    const box = { id: "", type: "chip", props: { def }, S: {} },
      flat = flatten([box], [], new Set([""]), true),
      n = netsOf(flat.comps, flat.wires),
      from = new Array(n).fill(null), // what drives a net
      regs = [],
      gates = [];
    for (const c of flat.comps) {
      const drives = (net, x) => {
        if (from[net]) return false;
        from[net] = x;
        return true;
      };
      if (c.type === "high" && !drives(c.n[0], "1")) return null;
      if (c.type === "dff") {
        const i = regs.push(c) - 1;
        if (!drives(c.n[2], `q[${i}]`) || !drives(c.n[3], `(1^q[${i}])`))
          return null;
      }
      if (GATES[c.type]) {
        gates.push(c);
        if (!drives(c.n.at(-1), c)) return null;
      }
    }
    // pins: a net that something inside drives comes out, any other goes in
    const ins = [],
      outs = [],
      seen = new Set(),
      net = new Map(flat.comps.map((c) => [c.id, c.n]));
    chipPorts(def).forEach((p, i) => {
      const [id, k] = flat.deep(["", i]),
        x = net.get(id)[k];
      if (seen.has(x)) outs.push(NaN);
      seen.add(x);
      (from[x] ? outs : ins).push([i, x]);
    });
    if (outs.some((o) => !o.length)) return null;
    const lines = [],
      done = new Array(n).fill(0),
      name = new Array(n).fill("0");
    ins.forEach(([, x], i) => (name[x] = `v[${i}]`));
    const reach = (x) => {
      if (done[x] === 2) return true;
      if (done[x] === 1) return false; // a loop: a latch made of gates
      done[x] = 1;
      const c = from[x];
      if (typeof c === "string") name[x] = c;
      else if (c) {
        for (const y of c.n.slice(0, -1)) if (!reach(y)) return false;
        lines.push(
          `const n${x}=${GATES[c.type](...c.n.slice(0, -1).map((y) => name[y]))};`
        );
        name[x] = `n${x}`;
      }
      done[x] = 2;
      return true;
    };
    for (const c of gates) if (!reach(c.n.at(-1))) return null;
    for (const [, x] of outs) reach(x);
    for (const c of regs) if (!reach(c.n[0]) || !reach(c.n[1])) return null;
    const beats = [...new Set(regs.map((c) => c.n[1]))];
    outs.forEach(([, x], i) => lines.push(`o[${i}]=${name[x]};`));
    regs.forEach((c, i) => lines.push(`d[${i}]=${name[c.n[0]]};`));
    beats.forEach((x, i) => lines.push(`c[${i}]=${name[x]};`));
    return {
      run: new Function("v", "q", "o", "d", "c", lines.join("\n")),
      // which pin of the chip each of its own pins is
      pins: [...ins, ...outs].map(([i]) => i),
      ins: ins.length,
      outs: outs.length,
      regs: regs.map((c) => c.id.slice(1)),
      on: beats.map((x) => regs.flatMap((c, i) => (c.n[1] === x ? [i] : []))),
      size: gates.length + regs.length,
    };
  }
  /** the part that stands for such a chip, with what its flip-flops hold */
  function forged(c, id, J) {
    settleBits(c.S);
    const bits = J.regs.map((path) => {
      let S = c.S;
      const ids = path.split("/");
      ids.forEach((k, i) => {
        S.in ??= new Map();
        if (!S.in.get(k))
          S.in.set(
            k,
            i < ids.length - 1 ? {} : fresh({ type: "dff", props: {} })
          );
        S = S.in.get(k);
      });
      return S;
    });
    const S = {
      q: 0,
      was: 1,
      i: 0,
      v: 0,
      f: 0,
      W: 0,
      heat: 0,
      bits,
      reg: Uint8Array.from(bits, (b) => b.q),
      out: new Uint8Array(J.outs).fill(LETGO),
      o: new Uint8Array(J.outs),
      d: new Uint8Array(J.regs.length),
      d1: new Uint8Array(J.regs.length),
      c: new Uint8Array(J.on.length),
      c1: new Uint8Array(J.on.length),
    };
    c.S.live = S;
    return { id: id + "/=", type: "code", props: { J }, S };
  }
  /** what a chip's code holds, back into its flip-flops */
  function settleBits(S) {
    if (!S?.live) return;
    S.live.bits.forEach((b, i) => (b.q = S.live.reg[i]));
    S.live = null;
  }

  /** parts with a coil on a shaft */
  /** what turns, from its shape: a disk ½mr², or blades that are rods about their ends, ⅓mR² */
  const inertia = ({ type, props: p }) =>
    type === "windmill"
      ? (p.mf * p.Rt ** 2) / 3
      : (p.mf * (type === "turbine" ? p.Rt : p.rf) ** 2) / 2;
  /** a part from when its inertia was typed: the mass that gives the same */
  function modern(c) {
    const p = c.props;
    if (!SPINS.has(c.type) || !(p?.J > 0) || "mf" in p) return;
    if (c.type === "motor" || c.type === "pump")
      p.rf = PARTS[c.type].props.rf.def;
    p.mf = 1;
    p.mf = p.J / inertia(c);
    delete p.J;
  }
  const SPINS = new Set(["motor", "turbine", "pump", "windmill"]);
  /** a part's memory at the start */
  function fresh(c) {
    const p = c.props,
      S = { i: 0, v: 0, f: 0, W: 0, heat: 0 };
    if (c.type === "capacitor") S.y = p.v0;
    if (c.type === "inductor" || c.type === "relay") S.y = 0;
    if (SPINS.has(c.type)) Object.assign(S, { y: 0, om: 0, th: 0, bar: 0 });
    if (c.type === "coil") {
      wind(c);
      S.y = 0;
    }
    if (c.type === "bar") {
      // ice comes at its melting point: there is none as warm as the room
      const T = Math.min(AIR, stuff(p.mat ?? "Cu").Tm);
      Object.assign(S, {
        T: new Float64Array(CELLS).fill(T),
        melt: new Float64Array(CELLS),
        Ta: T,
        Tb: T,
        ohm: 0,
      });
    }
    if (c.type === "bimetal") Object.assign(S, { T: AIR, closed: !p.inv });
    if (HEAT.has(c.type)) S.T = c.type === "icebath" ? 273.15 + p.T : AIR;
    if (c.type === "lamp") S.T = 300;
    if (c.type === "fuse") Object.assign(S, { hot: 0, blown: false });
    if (c.type === "teg")
      Object.assign(S, { T: p.fuel ? 300 : 300 + p.heat / p.k, age: 0 });
    if (DEV[c.type]) Object.assign(S, { q: 0, was: 1, out: [] });
    if (c.type === "relay") S.on = false;
    return S;
  }

  /** what the solver has done so far, in multiply-and-subtracts: check-sparse.mjs reads it */
  const work = {
    tries: 0,
    factor: 0,
    solve: 0,
    whole: 0,
    part: 0,
    kept: 0,
    dense: 0,
  };
  /** dense LU with partial pivoting, in place; null if singular */
  function factor(A, n) {
    const P = new Int32Array(n);
    for (let k = 0; k < n; k++) {
      let r = k;
      for (let i = k + 1; i < n; i++)
        if (Math.abs(A[i * n + k]) > Math.abs(A[r * n + k])) r = i;
      P[k] = r;
      if (r !== k)
        for (let j = 0; j < n; j++) {
          const t = A[k * n + j];
          A[k * n + j] = A[r * n + j];
          A[r * n + j] = t;
        }
      const d = A[k * n + k];
      if (!(Math.abs(d) > 1e-300)) return null;
      for (let i = k + 1; i < n; i++) {
        const f = (A[i * n + k] /= d);
        if (f) {
          work.factor += n - k - 1;
          for (let j = k + 1; j < n; j++) A[i * n + j] -= f * A[k * n + j];
        }
      }
    }
    return P;
  }
  function solve(A, P, n, x) {
    work.solve += n * (n - 1);
    for (let k = 0; k < n; k++) {
      const r = P[k];
      if (r !== k) {
        const t = x[k];
        x[k] = x[r];
        x[r] = t;
      }
    }
    for (let i = 1; i < n; i++)
      for (let j = 0; j < i; j++) x[i] -= A[i * n + j] * x[j];
    for (let i = n - 1; i >= 0; i--) {
      for (let j = i + 1; j < n; j++) x[i] -= A[i * n + j] * x[j];
      x[i] /= A[i * n + i];
    }
  }
  /**
   * The matrix of one island. Which joints touch which hardly ever changes, so the order in which
   * they are worked away (least degree first: Rose 1972) and the places that fill up on the way are
   * found once. After that only the rows whose numbers changed are worked out again, and the rows
   * that build on them (the elimination tree: Liu 1990). The rest stands as it is.
   *
   * A pivot is what a joint has to earth, plus what it has to the joints that are left. Added up
   * so, and not subtracted from the diagonal, it keeps all its digits however unlike the
   * resistances are (Grassmann, Taksar and Heyman 1985; Alfa, Xue and Ye 2002). That holds while
   * no part steers another; a row where one does takes the usual difference. The diagonal is
   * always the pivot, so a multiplier may grow large there: then the dense way with its row
   * swaps does it.
   */
  const LARGEST = 1e3; // multiplier; a passive circuit has none above 1
  class Sparse {
    constructor(n) {
      this.n = n;
      this.m = 0;
      this.id = new Int32Array(n * n).fill(-1);
      this.row = [];
      this.col = [];
      this.a = new Float64Array(6 * n + 8);
      this.s = new Float64Array(n); // each row's sum: what the joint has to earth
      this.sWas = new Float64Array(n);
      this.b = new Float64Array(n);
      for (let i = 0; i < n; i++) this.entry(i, i);
    }
    entry(i, j) {
      const e = this.m++;
      if (e === this.a.length) {
        const more = new Float64Array(2 * e);
        more.set(this.a);
        this.a = more;
      }
      this.row.push(i);
      this.col.push(j);
      this.order = null;
      return (this.id[i * this.n + j] = e);
    }
    clear() {
      this.a.fill(0);
      this.s.fill(0);
    }
    /** a number off the diagonal */
    add(i, j, g) {
      let e = this.id[i * this.n + j];
      if (e < 0) e = this.entry(i, j);
      this.a[e] += g;
    }
    /** the order, and the places of L and U, from the places that are taken now */
    arrange() {
      const { n, m, row, col } = this,
        near = Array.from({ length: n }, () => new Set());
      for (let e = n; e < m; e++) {
        near[row[e]].add(col[e]);
        near[col[e]].add(row[e]);
      }
      const order = (this.order = new Int32Array(n)),
        at = new Int32Array(n).fill(-1),
        after = [];
      for (let k = 0; k < n; k++) {
        let best = -1;
        for (let i = 0; i < n; i++)
          if (at[i] < 0 && (best < 0 || near[i].size < near[best].size))
            best = i;
        order[k] = best;
        at[best] = k;
        const list = [...near[best]];
        after.push(list);
        for (const i of list) {
          near[i].delete(best);
          for (const j of list) if (i !== j) near[i].add(j);
        }
      }
      // rows of U, and the rows of L below: L has the same places, turned over
      const Up = (this.Up = new Int32Array(n + 1)),
        Lp = (this.Lp = new Int32Array(n + 1)),
        left = Array.from({ length: n }, () => []);
      after.forEach((list, k) => {
        Up[k + 1] = Up[k] + list.length;
        for (const i of list) left[at[i]].push(k); // k grows, so these are in order
      });
      this.Uj = new Int32Array(Up[n]);
      after.forEach((list, k) =>
        this.Uj.set(
          list.map((i) => at[i]).sort((p, q) => p - q),
          Up[k]
        )
      );
      left.forEach((list, i) => (Lp[i + 1] = Lp[i] + list.length));
      this.Lj = new Int32Array(Lp[n]);
      left.forEach((list, i) => this.Lj.set(list, Lp[i]));
      this.Ux = new Float64Array(Up[n]);
      this.Lx = new Float64Array(Lp[n]);
      this.d = new Float64Array(n);
      this.e = new Float64Array(n); // row sums, worked along with the rows
      // the entries of A, row by row in the new order
      const mine = Array.from({ length: n }, () => []);
      for (let e = 0; e < m; e++) mine[at[row[e]]].push(e);
      this.Ap = new Int32Array(n + 1);
      mine.forEach((list, i) => (this.Ap[i + 1] = this.Ap[i] + list.length));
      this.Ae = Int32Array.from(mine.flat());
      this.Aj = this.Ae.map((e) => at[col[e]]);
      this.was = new Float64Array(m);
      this.w = new Float64Array(n);
      this.fresh = new Uint8Array(n);
      this.good = false; // nothing of the numbers is worked out yet
    }
    /** false if there is no answer */
    factor() {
      if (!this.order) this.arrange();
      const { n, a, s, was, sWas, w, d, e, order, fresh } = this,
        { Up, Uj, Ux, Lp, Lj, Lx, Ap, Ae, Aj } = this,
        all = !this.good;
      let count = 0,
        rows = 0,
        fine = !Sparse.dense;
      for (let i = 0; i < n && fine; i++) {
        const o = order[i];
        let need = all || s[o] !== sWas[o];
        for (let q = Ap[i]; q < Ap[i + 1] && !need; q++)
          need = a[Ae[q]] !== was[Ae[q]];
        for (let q = Lp[i]; q < Lp[i + 1] && !need; q++) need = fresh[Lj[q]];
        fresh[i] = need ? 1 : 0;
        if (!need) continue;
        rows++;
        for (let q = Lp[i]; q < Lp[i + 1]; q++) w[Lj[q]] = 0;
        for (let q = Up[i]; q < Up[i + 1]; q++) w[Uj[q]] = 0;
        w[i] = 0;
        for (let q = Ap[i]; q < Ap[i + 1]; q++) {
          w[Aj[q]] = a[Ae[q]];
          was[Ae[q]] = a[Ae[q]];
        }
        let sum = (sWas[o] = s[o]);
        for (let q = Lp[i]; q < Lp[i + 1]; q++) {
          const k = Lj[q],
            f = (Lx[q] = w[k] / d[k]);
          if (!f) continue;
          if (!(Math.abs(f) <= LARGEST)) {
            fine = false;
            break;
          }
          count += Up[k + 1] - Up[k] + 1;
          for (let r = Up[k]; r < Up[k + 1]; r++) w[Uj[r]] -= f * Ux[r];
          sum -= f * e[k];
        }
        let plain = sum >= 0,
          pivot = sum;
        for (let q = Up[i]; q < Up[i + 1]; q++) {
          const u = (Ux[q] = w[Uj[q]]);
          if (u > 0) plain = false;
          pivot -= u;
        }
        e[i] = sum;
        d[i] = plain ? pivot : w[i];
        if (!(Math.abs(d[i]) > 1e-300)) fine = false;
      }
      work.factor += count;
      if (fine) {
        if (rows === n) work.whole++;
        else if (rows) work.part++;
        else work.kept++;
        this.good = true;
        this.P = null;
        return true;
      }
      this.good = false;
      work.dense++;
      const F = (this.F ??= new Float64Array(n * n)).fill(0);
      for (let k = 0; k < this.m; k++) F[this.row[k] * n + this.col[k]] = a[k];
      this.P = factor(F, n);
      return !!this.P;
    }
    solve(x) {
      const { n, order, b, d, Up, Uj, Ux, Lp, Lj, Lx } = this;
      if (this.P) return solve(this.F, this.P, n, x);
      for (let i = 0; i < n; i++) {
        let v = x[order[i]];
        for (let q = Lp[i]; q < Lp[i + 1]; q++) v -= Lx[q] * b[Lj[q]];
        b[i] = v;
      }
      for (let i = n - 1; i >= 0; i--) {
        let v = b[i];
        for (let q = Up[i]; q < Up[i + 1]; q++) v -= Ux[q] * b[Uj[q]];
        b[i] = v / d[i];
      }
      for (let i = 0; i < n; i++) x[order[i]] = b[i];
      work.solve += Lp[n] + Up[n];
    }
  }
  /** keeps Newton from overshooting an exponential (as SPICE does) */
  const over = (nvt, Is) => nvt * Math.log(nvt / (Math.SQRT2 * Is));
  const soft = (v, old, nvt, Is) => softer(v, old, nvt, over(nvt, Is));
  const softer = (v, old, nvt, vc) => {
    if (v > vc && Math.abs(v - old) > 2 * nvt)
      return old > 0
        ? old + nvt * Math.log(Math.max(1e-3, 1 + (v - old) / nvt))
        : nvt * Math.log(Math.max(v / nvt, 1.0001));
    return v;
  };
  const expo = (x) => (x > 80 ? Math.exp(80) * (1 + x - 80) : Math.exp(x));

  // ---------------------------------------------------------------- an island written out
  /** the parts whose stamps `written` knows; an island with any other goes the general way */
  const WRITES = new Set(["battery","ac","resistor","rod","bcoil","flowcell","trapcoil","film","lamp","fuse","ammeter","voltmeter","switch","button","touch","bimetal","ldr","piezo","pockels","capacitor","inductor","coil","motor","pump","windmill","turbine","relay","diode","led","laserd","solar","photodiode","npn","nmos","ground","bar","gastube","gascyl","cup","teg","spike","driver"]); // prettier-ignore
  const texts = new Map(); // the same circuit twice is written once
  /**
   * An island as one plain function: its stamps, its factoring and its solving, with every place in the
   * matrix found beforehand and every number in a variable of its own. It does what `stand`, `factor` and
   * `solve` do, in their order, so it gives their digits. What it cannot do (a multiplier too large, a
   * pivot of nothing) it hands back with nothing changed, and `stand` begins again. It returns its tries.
   */
  function written(I, at) {
    const { M, nets, n, felt } = I,
      { id, m, order } = M;
    if (!order || n > 40 || M.Up[n] > 260) return null;
    if (!felt.every((c) => WRITES.has(c.type) || DEV[c.type])) return null;
    const head = [],
      loop = [],
      keep = [], // what the parts are left with
      here = (k) => (k && nets[at[k]] === k ? at[k] : -1),
      volts = new Map(),
      v = (net) => {
        const i = here(net);
        if (i >= 0) return `v${i}`;
        if (!volts.has(net)) {
          volts.set(net, `o${net}`);
          head.push(`const o${net}=V[${net}];`);
        }
        return volts.get(net);
      };
    let holds = true;
    const place = (i, j) => {
      const e = i === j ? i : id[i * n + j];
      if (e < 0) holds = false;
      return `a${e}`;
    };
    /** the matrix's part and the right side's part of a branch */
    const G = (a, b, g, s) => {
      const i = here(a),
        j = here(b),
        out = [];
      if (i >= 0) out.push(`a${i}+=${g};`);
      if (j >= 0) out.push(`a${j}+=${g};`);
      if (i >= 0 && j >= 0)
        out.push(`${place(i, j)}+=-${g};${place(j, i)}+=-${g};`);
      else if (i >= 0) out.push(`s${i}+=${g};`);
      else if (j >= 0) out.push(`s${j}+=${g};`);
      if (s !== "0") {
        if (i >= 0) out.push(`x${i}-=${s};`);
        if (j >= 0) out.push(`x${j}+=${s};`);
      }
      return out.join("");
    };
    const steer = (r, c, d, g, less) => {
      const k = here(r),
        C = here(c),
        D = here(d);
      if (k < 0) return "";
      let out = "";
      if (C >= 0) out += `${place(k, C)}+=${less}${g};`;
      if (D >= 0) out += `${place(k, D)}+=${less ? "" : "-"}${g};`;
      if (C >= 0 !== D >= 0) out += `s${k}+=${C >= 0 === !less ? "" : "-"}${g};`; // prettier-ignore
      return out;
    };
    const GM = (a, b, c, d, g) => steer(a, c, d, g, "") + steer(b, c, d, g, "-"); // prettier-ignore
    felt.forEach((c, k) => {
      const [a, b, e] = c.n,
        C = `c${k}`,
        S = `S${k}`,
        g = `g${k}`,
        s = `s_${k}`,
        q = (x) => `${x}_${k}`;
      if (c.type === "ground") return;
      head.push(`const ${C}=F[${k}],${S}=${C}.S,p${k}=${C}.props;`);
      const p = `p${k}`;
      if (DEV[c.type]) {
        c.n.forEach((net, j) => {
          if (here(net) < 0) return;
          if (j < c.ins) loop.push(G(net, 0, "1e-6", "0"));
          else {
            const o = q(`q${j}`);
            head.push(`const ${o}=${S}.out[${j - c.ins}],${o}s=(-${VDD}*(${o}??0))/${ROUT};`); // prettier-ignore
            loop.push(`if(${o}!==${LETGO}){${G(net, 0, `${1 / ROUT}`, `${o}s`)}}`); // prettier-ignore
          }
        });
        return;
      }
      switch (c.type) {
        case "battery":
        case "ac":
          head.push(`const ${g}=1/${p}.r,${s}=-B.emf(${C},t)/${p}.r;`);
          loop.push(G(a, b, g, s));
          return;
        case "capacitor":
          head.push(`const ${g}=${p}.C/dh,${s}=-${g}*base.get(${C});`);
          loop.push(G(a, b, g, s));
          return;
        case "relay": {
          head.push(`const ${q("k")}=1+(dh*${p}.R)/${p}.L,${g}=dh/${p}.L/${q("k")},${s}=base.get(${C})/${q("k")},${q("on")}=${S}.on;`); // prettier-ignore
          const [on, off] = [c.n[3], c.n[4]];
          loop.push(G(a, b, g, s));
          loop.push(
            `if(${q("on")}){${G(e, on, "1e3", "0")}${G(e, off, "1e-9", "0")}}else{${G(e, off, "1e3", "0")}${G(e, on, "1e-9", "0")}}`
          );
          return;
        }
        case "coil":
        case "inductor":
          head.push(`const ${q("k")}=1+(dh*${p}.r)/${p}.L,${g}=dh/${p}.L/${q("k")},${s}=B.pushed(${C},base.get(${C}),dh)/${q("k")};`); // prettier-ignore
          loop.push(G(a, b, g, s));
          return;
        case "motor":
        case "pump":
        case "windmill":
        case "turbine":
          head.push(`const ${q("w")}=B.shaft(${C},dh),${q("k")}=1+(dh*(${p}.R+${p}.K*${p}.K*${q("w")}[1]))/${p}.L,${g}=dh/${p}.L/${q("k")},${s}=(base.get(${C})-(dh*${p}.K*${q("w")}[0])/${p}.L)/${q("k")};`); // prettier-ignore
          loop.push(G(a, b, g, s));
          return;
        case "photodiode":
        case "solar":
        case "led":
        case "laserd":
        case "diode": {
          const rs = c.type === "diode" ? "0.02" : c.type === "led" ? "5" : `${p}.r`; // prettier-ignore
          head.push(`const ${q("nv")}=B.nvt(${C}),${q("Is")}=B.sat(${C}),${q("rs")}=${rs},${q("Il")}=${isCell(c) ? `B.photo(${C})` : "0"},${q("vc")}=over(${q("nv")},${q("Is")});let ${q("u")}=${S}.u??0,${q("i")}=${S}.ij;`); // prettier-ignore
          loop.push(`{const v=${v(a)}-${v(b)},nv=${q("nv")},Is=${q("Is")},rs=${q("rs")},Il=${q("Il")};let u=${q("u")};
for(let k=0;k<40;k++){const ex=expo(u/nv),f=u+rs*(Is*(ex-1)-Il)-v,fp=1+(rs*Is*ex)/nv,nu=softer(u-f/fp,u,nv,${q("vc")}),dd=Math.abs(nu-u);u=nu;if(dd<1e-13)break}
const ex=expo(u/nv),gd=(Is*ex)/nv+1e-12,g=gd/(1+rs*gd),i=Is*(ex-1)-Il+1e-12*u;
if(Math.abs(u-${q("u")})>near)still=false;${q("u")}=u;${q("i")}=i;const s=i-g*v;${G(a, b, "g", "s")}}`);
          keep.push(`${S}.u=${q("u")};${S}.ij=${q("i")};`);
          return;
        }
        case "npn":
          head.push(`const ${q("be")}=${p}.beta,${q("Is")}=${p}.Is,${q("vc")}=over(${VT},${q("Is")});let ${q("e")}=${S}.be??0,${q("c")}=${S}.bc??0,${q("ic")}=${S}.ic,${q("ib")}=${S}.ib;`); // prettier-ignore
          loop.push(`{const beta=${q("be")},Is=${q("Is")},vbe=softer(${v(a)}-${v(e)},${q("e")},${VT},${q("vc")}),vbc=softer(${v(a)}-${v(b)},${q("c")},${VT},${q("vc")});
if(Math.abs(vbe-${q("e")})>near||Math.abs(vbc-${q("c")})>near)still=false;${q("e")}=vbe;${q("c")}=vbc;
const f=expo(vbe/${VT}),r=expo(vbc/${VT}),gf=(Is*f)/${VT},gr=(Is*r)/${VT},ib1=(Is*(f-1))/beta,ib2=(Is*(r-1))/1,ic=Is*(f-r),
g1=gf/beta+1e-12,h1=ib1-(gf/beta)*vbe,g2=gr/1+1e-12,h2=ib2-(gr/1)*vbc,h3=ic-gf*vbe+gr*vbc,gm=-gr;
${G(a, e, "g1", "h1")}${G(a, b, "g2", "h2")}${GM(b, e, a, e, "gf")}${GM(b, e, a, b, "gm")}${G(b, e, "0", "h3")}
${q("ic")}=ic-ib2;${q("ib")}=ib1+ib2;}`);
          keep.push(`${S}.be=${q("e")};${S}.bc=${q("c")};${S}.ic=${q("ic")};${S}.ib=${q("ib")};`); // prettier-ignore
          return;
        case "nmos": {
          const way = (dr, so, sign) =>
            `${G(a, e, "1e-9", "0")}${GM(dr, so, a, so, "gm")}${G(dr, so, "gd", "s")}${q("ic")}=${sign}i;`;
          head.push(`const ${q("Vt")}=${p}.Vt,${q("kk")}=${p}.k;let ${q("g")}=${S}.vgs??0,${q("d")}=${S}.vds??0,${q("im")}=${S}.im??0,${q("ic")}=${S}.ic;`); // prettier-ignore
          loop.push(`{const Vt=${q("Vt")},k=${q("kk")},ve=${v(e)},g1=${v(a)}-ve,d1=${v(b)}-ve,d0=${q("d")},g0=${q("g")};let vgs,vds;
if(d0>=0){vgs=fetGate(g1,g0,Vt);vds=fetDrain(vgs-(g1-d1),d0)}else{const vgd=fetGate(g1-d1,g0-d0,Vt);vds=-fetDrain(vgd-g1,-d0);vgs=vgd+vds}
if(Math.abs(vgs-g1)+Math.abs(vds-d1)>near)still=false;${q("g")}=vgs;${q("d")}=vds;
const vG=vds>=0?vgs:vgs-vds,vg=vG-Vt,vd=Math.abs(vds);let i=0,gm=0,gd=1e-12;
if(vg>0&&vd<vg){i=k*(vg*vd-(vd*vd)/2);gm=k*vd;gd+=k*(vg-vd)}else if(vg>0){i=(k*vg*vg)/2;gm=k*vg}
if(Math.abs(i-${q("im")})>1e-10+1e-9*Math.abs(i))still=false;${q("im")}=i;
const s=i-gm*vG-gd*vd;if(vds>=0){${way(b, e, "")}}else{${way(e, b, "-")}}}`);
          keep.push(`${S}.vgs=${q("g")};${S}.vds=${q("d")};${S}.im=${q("im")};${S}.ic=${q("ic")};`); // prettier-ignore
          return;
        }
        case "teg":
          head.push(`const ${g}=1/${p}.r,${s}=-(${S}.E=${p}.S*(${S}.T-(${S}.air??300)))/${p}.r;`); // prettier-ignore
          loop.push(G(a, b, g, s));
          return;
        case "spike":
          head.push(`const ${s}=-(${S}.I??0);`);
          loop.push(G(a, 0, "1e-9", s));
          return;
        case "driver": {
          const [i1, i2, plus, minus, o1, o2] = c.n;
          head.push(`const ${g}=1/${p}.R,${q("d")}=${S}.duty??0,${q("in")}=${g}*${q("d")}*${q("d")}+1e-6,${q("m")}=-${g}*${q("d")};`); // prettier-ignore
          loop.push(
            G(i1, 0, "1e-6", "0"),
            G(i2, 0, "1e-6", "0"),
            G(o1, o2, g, "0"),
            G(plus, minus, q("in"), "0"),
            G(o1, minus, "1e-6", "0"),
            `if(${q("d")}){${GM(o1, o2, plus, minus, q("m"))}${GM(plus, minus, o1, o2, q("m"))}}` // prettier-ignore
          );
          return;
        }
        case "bar":
          head.push(`const ${g}=B.conduct(${C}),${s}=${S}.broken?0:${g}*B.seebeck(${C});`); // prettier-ignore
          loop.push(G(a, b, g, s));
          return;
        case "gastube":
          head.push(`const ${q("k")}=${p}.G;let ${q("i")}=${S}.ij;`);
          loop.push(`{const v=${v(a)}-${v(b)},u=Math.max(v,0),g=1.5*${q("k")}*Math.sqrt(u)+1e-9,i=${q("k")}*u**1.5+1e-9*v,s=i-g*v;${q("i")}=i;${G(a, b, "g", "s")}}`); // prettier-ignore
          keep.push(`${S}.ij=${q("i")};`);
          return;
        case "gascyl":
          head.push(`const ${g}=1/${p}.R,${q("h")}=${S}.shut===false?1e-9:1e3;`); // prettier-ignore
          loop.push(G(a, b, g, "0"), G(e, c.n[3], q("h"), "0"));
          return;
        case "cup":
          head.push(`const ${g}=1e-10,${s}=${S}.Ic??0;`);
          loop.push(G(a, b, g, s));
          return;
        default:
          head.push(`const ${g}=B.conduct(${C});`);
          loop.push(G(a, b, g, "0"));
      }
    });
    if (!holds) return null;
    // the elimination, as Sparse.factor and Sparse.solve do it
    const { Up, Uj, Lp, Lj, Ap, Ae, Aj } = M,
      lu = [];
    for (let i = 0; i < n; i++) {
      const o = order[i],
        own = new Map();
      for (let q = Ap[i]; q < Ap[i + 1]; q++) own.set(Aj[q], `a${Ae[q]}`);
      const row = [];
      for (let q = Lp[i]; q < Lp[i + 1]; q++) row.push(Lj[q]);
      row.push(i);
      for (let q = Up[i]; q < Up[i + 1]; q++) row.push(Uj[q]);
      lu.push(`let ${row.map((j) => `w${i}_${j}=${own.get(j) ?? 0}`).join()},r${i}=s${o};`); // prettier-ignore
      for (let q = Lp[i]; q < Lp[i + 1]; q++) {
        const k = Lj[q],
          f = `l${i}_${k}`;
        lu.push(`const ${f}=w${i}_${k}/d${k};if(${f}!==0){if(!(Math.abs(${f})<=${LARGEST}))break;`); // prettier-ignore
        for (let r = Up[k]; r < Up[k + 1]; r++)
          lu.push(`w${i}_${Uj[r]}-=${f}*w${k}_${Uj[r]};`);
        lu.push(`r${i}-=${f}*r${k};}`);
      }
      const up = row.slice(row.indexOf(i) + 1),
        plain = [`r${i}>=0`, ...up.map((j) => `!(w${i}_${j}>0)`)].join("&&");
      lu.push(`const d${i}=${plain}?r${i}${up.map((j) => `-w${i}_${j}`).join("")}:w${i}_${i};if(!(Math.abs(d${i})>1e-300))break;`); // prettier-ignore
    }
    for (let i = 0; i < n; i++)
      lu.push(`const y${i}=x${order[i]}${Array.from(Lj.slice(Lp[i], Lp[i + 1]), (k) => `-l${i}_${k}*y${k}`).join("")};`); // prettier-ignore
    for (let i = n - 1; i >= 0; i--)
      lu.push(`const z${i}=(y${i}${Array.from(Uj.slice(Up[i], Up[i + 1]), (k) => `-w${i}_${k}*z${k}`).join("")})/d${i};`); // prettier-ignore
    const rows = Array.from({ length: n }, (_, i) => i),
      places = Array.from({ length: m }, (_, e) => e),
      back = rows.map((i) => `V[N[${i}]]=v${i};`).join(""),
      as = (l) => rows.map((i) => `${l}${i}=0`).join();
    const text = `return function(B,V,dh,t,base){
${rows.map((i) => `let v${i}=V[N[${i}]];`).join("")}
${head.join("\n")}
let it=0,ok=true;
for(;it<60;it++){ok=false;const near=it<6?1e-9:1e-7;let still=true;
let ${places.map((e) => `a${e}=0`).join()};let ${as("s")};let ${as("x")};
${loop.join("\n")}
${rows.map((i) => `a${i}+=1e-12;s${i}+=1e-12;`).join("")}
${lu.join("\n")}
ok=true;let move=0;
${Array.from(order, (o, i) => [o, i])
  .sort((p, q) => p[0] - q[0])
  .map(([o, i]) => `move=Math.max(move,Math.abs(z${i}-v${o}));v${o}=z${i};`)
  .join("")}
${I.live ? "if(still&&move<near){it++;break}" : "it++;break;"}}
if(!ok)return 0;
${back}
${keep.join("\n")}
return it;}`;
    let make = texts.get(text);
    if (!make) {
      if (texts.size > 200) texts.clear();
      make = new Function("F", "N", "over", "softer", "expo", "fetGate", "fetDrain", text); // prettier-ignore
      texts.set(text, make);
    }
    return Object.assign(make(felt, Int32Array.from(nets), over, softer, expo, fetGate, fetDrain), { m }); // prettier-ignore
  }

  /** what a square of its state is worth, in half joules: C for a volt, L for an ampere */
  const worth = (c) => (c.type === "capacitor" ? c.props.C : c.props.L);

  /** what `power` does with a part, as a number: comparing names costs more than the sum itself */
  const COUNTED = { npn: 1, nmos: 1, driver: 2, battery: 3, ac: 3, teg: 4, solar: 5, photodiode: 5, capacitor: 6, inductor: 7, coil: 7, relay: 8, motor: 9, pump: 9, windmill: 9, turbine: 9, resistor: 10, diode: 11, led: 11, laserd: 11, gascyl: 12, cup: 13 }; // prettier-ignore
  const turnOver = (S) => {
      const y = S.y;
      S.y = S.yn;
      S.yn = y;
    },
    turnSpeed = (S) => {
      const w = S.om;
      S.om = S.omn;
      S.omn = w;
    };
  /** a number for each part that holds something: what a stage starts from */
  class Held {
    constructor(list) {
      this.at = new Float64Array(list.length);
    }
    get(c) {
      return this.at[c.held];
    }
    set(c, x) {
      this.at[c.held] = x;
    }
  }

  class Board {
    /**
     * comps: { id, type, props, S?, closed? }; wires: [[id, pin], [id, pin]].
     * env: { sun } in W/m², and per part: light(c) W/m², touched(c).
     */
    constructor(comps, wires, env = {}) {
      const flat = flatten(comps, wires, env.open, env.raw);
      this.comps = flat.comps;
      this.wires = flat.wires;
      this.deep = flat.deep;
      this.env = env;
      this.t = 0;
      this.wire();
    }
    /** nets from wires, islands from what conducts between nets */
    wire() {
      const next = netsOf(this.comps, this.wires);
      this.nets = next;
      this.V = new Float64Array(next);
      // islands: nets joined by parts that carry current between them
      const g = Array.from({ length: next }, (_, i) => i);
      const root = (i) => {
        while (g[i] !== i) i = g[i] = g[g[i]];
        return i;
      };
      const joins = [];
      for (const c of this.comps) {
        const n = c.n;
        if (c.type === "driver")
          joins.push(
            [c, n[0], 0],
            [c, n[1], 0],
            [c, n[2], n[3]],
            [c, n[4], n[5]],
            [c, n[4], n[3]],
            [c, n[2], n[4]] // what it sends out it draws from its supply
          );
        else if (c.type === "relay")
          joins.push([c, n[0], n[1]], [c, n[2], n[3]], [c, n[2], n[4]]);
        else if (c.type === "gascyl")
          joins.push([c, n[0], n[1]], [c, n[2], n[3]]);
        else if (c.type === "npn" || c.type === "nmos")
          // all three pins go together even when one is grounded: the base steers
          joins.push([c, n[0], n[2]], [c, n[1], n[2]], [c, n[0], n[1]]);
        else if (n.length === 2 && !DEV[c.type]) joins.push([c, n[0], n[1]]);
      }
      for (const [, a, b] of joins) if (a && b) g[root(a)] = root(b);
      const isl = new Map();
      this.where = new Int32Array(next).fill(-1);
      const grounded = new Set();
      for (const [, a, b] of joins) {
        if (!a && b) grounded.add(root(b));
        if (!b && a) grounded.add(root(a));
      }
      const of = (net) => {
        const r = root(net);
        if (!isl.has(r))
          isl.set(r, {
            nets: [],
            comps: new Set(),
            key: "",
            grounded: grounded.has(r),
          });
        return isl.get(r);
      };
      for (const c of this.comps) {
        for (const net of c.n) if (net) of(net).comps.add(c);
      }
      // with no ground, the − of a source is called zero volts, as on paper
      const low = new Map();
      for (const type of ["battery", "ac", "solar", "teg"])
        for (const c of this.comps)
          if (c.type === type && c.n[1] && !low.has(root(c.n[1])))
            low.set(root(c.n[1]), c.n[1]);
      for (let i = 1; i < next; i++) {
        const I = of(i);
        // a gate's input leaks a little to ground, which also fixes the zero
        if ([...I.comps].some((c) => DEV[c.type])) I.grounded = true;
        // a floating island without a source: its first net
        if (!I.grounded && !I.zero && i === (low.get(root(i)) ?? i)) {
          I.zero = i;
          continue;
        }
        this.where[i] = I.nets.length;
        I.nets.push(i);
      }
      this.islands = [...isl.values()];
      for (const I of this.islands) {
        const n = I.nets.length;
        I.comps = [...I.comps];
        // those that carry a current
        I.felt = I.comps.filter((c) => c.type !== "label" && !HEAT.has(c.type));
        I.n = n;
        I.M = new Sparse(n);
        I.ready = false; // has M been factored, and could it be?
        I.x = new Float64Array(n);
        I.live = I.comps.some((c) =>
          [
            "law",
            "diode",
            "led",
            "laserd",
            "solar",
            "photodiode",
            "gastube",
            "npn",
            "nmos",
            "cell",
            "cup",
          ].includes(c.type)
        );
        I.dirty = true;
        I.logic =
          n === 1 && I.comps.every((c) => DEV[c.type] || c.type === "label");
      }
      this.solved = this.islands.filter((I) => !I.logic && I.n);
      this.gates = this.comps.filter((c) => DEV[c.type]);
      this.rods = this.comps.filter((c) => c.type === "spike");
      this.rest = this.comps.filter(
        (c) =>
          !DEV[c.type] &&
          ![
            "ground",
            "label",
            "tap",
            "tub",
            "dome",
            "cloud",
            "spike",
            "vacuum",
            "bm",
          ].includes(c.type) &&
          !HEAT.has(c.type) &&
          (c.type === "levservo" || !c.type.startsWith("lev"))
      );
      this.active = this.rest.filter((c) =>
        [
          "lamp",
          "fuse",
          "switch",
          "button",
          "touch",
          "bimetal",
          "relay",
          "teg",
          "driver",
        ].includes(c.type)
      );
      for (const c of this.comps) if (c.type === "coil") wind(c);
      this.bars = this.comps.filter((c) => c.type === "bar");
      this.heatNets();
      this.clocks = this.gates.filter((c) => c.type === "clock");
      // who listens to a net, who drives it, and what it reads as
      this.fan = Array.from({ length: next }, () => []);
      this.drive = Array.from({ length: next }, () => []);
      this.lv = new Uint8Array(next);
      this.plain = new Uint8Array(next);
      for (const I of this.islands) if (I.logic) this.plain[I.nets[0]] = 1;
      this.load = new Float64Array(next); // what the inputs leak, in siemens
      for (const c of this.gates) {
        c.dev = DEV[c.type];
        c.ins = c.dev.ins(c.props);
        c.vin = new Uint8Array(c.ins);
        c.nin = Int32Array.from(c.n.slice(0, c.ins));
        c.nout = Int32Array.from(c.n.slice(c.ins));
        c.n.forEach((net, k) => {
          if (!net) return;
          if (k < c.ins) {
            if (!this.fan[net].includes(c)) this.fan[net].push(c);
            this.load[net] += 1e-6;
          } else this.drive[net].push([c.S, k - c.ins]);
        });
      }
      // nets where gates meet wires, coils and lamps are read after each solve
      this.mixed = [];
      for (let i = 1; i < next; i++)
        if (!this.plain[i] && this.fan[i].length) this.mixed.push(i);
      for (const I of this.solved)
        I.tri = I.comps.some((c) => ["tri", "rom", "ram"].includes(c.type));
      this.dyn = this.slow = this.turning = this.acs = undefined;
      this.feeds = undefined;
      this.jump = true;
      this.mutual = null; // circuit-fields.js says again which coils feel each other
      this.flat();
      for (const c of this.gates) this.wake(c);
      for (const c of this.gates)
        c.S.out.forEach((v, k) => this.settleNet(c.n[c.ins + k]));
      if (!this.t) {
        // power on: everything agrees with its inputs before the first edge
        for (const c of this.gates) c.S.was = 1;
        this.booting = true;
        this.logic(4000);
        this.booting = false;
        for (const c of this.gates) c.S.was = 0;
        for (const c of this.gates)
          if (c.type === "dff") c.S.was = this.lv[c.n[1]];
          else if (c.type === "ram" || c.type === "screen")
            c.S.was = this.lv[c.n[c.ins - (c.type === "ram" ? 2 : 1)]];
      }
    }
    /** a net that only gates touch: its drivers against each other */
    settleNet(net) {
      if (!net) return;
      let on = 0,
        off = 0;
      for (const [S, k] of this.drive[net])
        if (S.out[k] !== LETGO) {
          // between 0 and 1: switched on and off quickly, seen as its average
          on += S.out[k] ?? 0;
          off += 1 - (S.out[k] ?? 0);
        }
      if (!this.plain[net]) return;
      // each drives through 100 Ω: two that disagree leave 2.5 V, a bus fight
      this.V[net] =
        (on * VDD) / ROUT / ((on + off) / ROUT + this.load[net] + 1e-12);
      this.read(net);
    }
    /**
     * The gates as rows of numbers, so that a processor's many thousand can be worked through
     * without touching an object for each: kind, the nets of the inputs and outputs, and for
     * every net the gates that have to look again when it changes.
     */
    flat() {
      const G = this.gates,
        n = G.length;
      this.kind = new Uint8Array(n);
      this.ga = new Int32Array(n);
      this.gb = new Int32Array(n);
      this.go = new Int32Array(n);
      this.val = new Uint8Array(n).fill(255);
      this.waits = new Uint8Array(n);
      this.queue = new Int32Array(n);
      this.spare = new Int32Array(n);
      this.due = 0; // how many wait
      this.newG = new Int32Array(n);
      this.newX = new Uint8Array(n);
      // what larger parts put out: part, which of its outputs, and as what
      const pins = G.reduce((s, c) => s + c.nout.length, 0);
      this.newC = new Array(pins).fill(null);
      this.newJ = new Int32Array(pins);
      this.newV = new Float64Array(pins);
      // a net with one gate on it needs no weighing up of who pulls harder
      this.solo = new Uint8Array(this.nets);
      this.hi = new Float64Array(this.nets);
      for (let i = 1; i < this.nets; i++) {
        this.hi[i] = VDD / ROUT / (1 / ROUT + this.load[i] + 1e-12);
        this.solo[i] =
          this.plain[i] && this.drive[i].length === 1 && this.hi[i] > 3.5;
      }
      const ears = Array.from({ length: this.nets }, () => []);
      G.forEach((c, g) => {
        c.gi = g;
        this.kind[g] = KINDS.indexOf(c.type) + 1;
        this.ga[g] = c.n[0];
        this.gb[g] = c.n[1];
        this.go[g] = c.n[c.ins] ?? 0;
        this.val[g] = c.S.out[0] ?? 255;
        const hears = DEV[c.type].hears?.(c.props);
        c.n.slice(0, c.ins).forEach((net, k) => {
          if (net && (!hears || hears.includes(k)) && ears[net].at(-1) !== g)
            ears[net].push(g);
        });
      });
      this.from = new Int32Array(this.nets + 1);
      ears.forEach((l, i) => (this.from[i + 1] = this.from[i] + l.length));
      this.ears = Int32Array.from(ears.flat());
    }
    read(net) {
      const v = this.V[net],
        now = this.lv[net] ? (v > 1.5 ? 1 : 0) : v > 3.5 ? 1 : 0; // a Schmitt trigger
      if (now !== this.lv[net]) this.heard(net, now);
    }
    heard(net, now) {
      this.lv[net] = now;
      const { ears, waits, queue } = this;
      for (let i = this.from[net], z = this.from[net + 1]; i < z; i++) {
        const g = ears[i];
        if (waits[g]) continue;
        waits[g] = 1;
        queue[this.due++] = g;
      }
    }
    wake(c) {
      const g = c.gi;
      if (this.gates[g] !== c || this.waits[g]) return;
      this.waits[g] = 1;
      this.queue[this.due++] = g;
    }
    /** a gate's output (a flip-flop has two) as it now is */
    becomes(g, x) {
      const c = this.gates[g],
        net = this.go[g];
      this.val[g] = c.S.out[0] = x;
      if (this.solo[net]) {
        this.V[net] = x ? this.hi[net] : 0;
        if (this.lv[net] !== x) this.heard(net, x);
      } else this.settleNet(net);
      if (this.kind[g] === DFF) {
        c.S.out[1] = x ^ 1;
        this.settleNet(c.n[3]);
      }
    }
    /** runs events, one gate delay a round, until quiet or out of time */
    logic(rounds) {
      let k = 0;
      const { lv, kind, ga, gb, val, waits, newG, newX, gates } = this,
        boot = this.booting,
        { newC, newJ, newV } = this;
      for (; k < rounds && this.due; k++) {
        const list = this.queue,
          n = this.due;
        this.queue = this.spare;
        this.spare = list;
        this.due = 0;
        let m = 0,
          r = 0;
        for (let i = 0; i < n; i++) waits[list[i]] = 0;
        // all look first, then all change: no part sees half of an instant
        for (let i = 0; i < n; i++) {
          const g = list[i];
          let x;
          switch (kind[g]) {
            case 1:
              x = lv[ga[g]] ^ 1;
              break;
            case 2:
              x = lv[ga[g]] & lv[gb[g]];
              break;
            case 3:
              x = lv[ga[g]] | lv[gb[g]];
              break;
            case 4:
              x = (lv[ga[g]] & lv[gb[g]]) ^ 1;
              break;
            case 5:
              x = (lv[ga[g]] | lv[gb[g]]) ^ 1;
              break;
            case 6:
              x = lv[ga[g]] ^ lv[gb[g]];
              break;
            case DFF: {
              const S = gates[g].S,
                clk = lv[gb[g]];
              if (clk && !S.was) S.q = lv[ga[g]];
              S.was = boot ? 1 : clk;
              x = S.q;
              break;
            }
            default: {
              const c = gates[g];
              const { vin, nin } = c;
              for (let j = 0; j < vin.length; j++) vin[j] = lv[nin[j]];
              const out = c.dev.run(c.S, c.vin, c.props);
              if (boot) c.S.was = 1; // no edges while powering on
              if (c.S.again) this.wake(c);
              const was = c.S.out;
              for (let j = 0; j < out.length; j++)
                if (out[j] !== was[j]) {
                  newC[r] = c;
                  newJ[r] = j;
                  newV[r++] = out[j];
                }
              continue;
            }
          }
          if (x === val[g]) continue;
          // powering on, one by one: see tell
          if (boot) this.becomes(g, x);
          else {
            newG[m] = g;
            newX[m++] = x;
          }
        }
        for (let i = 0; i < m; i++) this.becomes(newG[i], newX[i]);
        this.tell(r);
        this.events = (this.events ?? 0) + n;
      }
      return k;
    }
    /**
     * What gates put out changes. Powering on, it changes one by one: two gates that hold each
     * other, as in a latch, would otherwise swing together for ever.
     */
    tell(count) {
      for (let i = 0; i < count; i++) {
        const c = this.newC[i],
          x = this.newV[i],
          net = c.nout[this.newJ[i]];
        c.S.out[this.newJ[i]] = x;
        if (this.solo[net] && (x === 0 || x === 1)) {
          this.V[net] = x ? this.hi[net] : 0;
          if (this.lv[net] !== x) this.heard(net, x);
        } else this.settleNet(net);
      }
    }
    /** something switched: the slopes from before no longer hold */
    changed() {
      this.jump = true;
    }
    v(c, a = 0, b = 1) {
      return this.V[c.n[a]] - this.V[c.n[b]];
    }
    /** one implicit stage at time t: y = a + dh·f(y) for every C and L */
    stage(dh, t, base) {
      this.stand(this.solved, dh, t, base);
      if (this.mutual) this.agree(dh, t, base);
    }
    /**
     * Coils that stand near each other share flux: Lᵢ i̇ᵢ + Σ Mᵢⱼ i̇ⱼ = vᵢ − rᵢiᵢ − eᵢ, where eᵢ (S.emf)
     * is what a moving magnet makes. `list` holds the coils, `M` the henries of each pair.
     * circuit-fields.js works them out from where they stand.
     */
    couple(list, M) {
      for (const c of this.comps) if (c.S.mut) c.S.mut = 0;
      if (!list.length) return void (this.mutual = null);
      const at = new Set(list.flatMap((c) => c.n));
      this.mutual = {
        list,
        M,
        near: this.solved.filter((I) => I.nets.some((n) => at.has(n))),
        H: null,
      };
    }
    /** what a coil starts a step with, less what others and a moving magnet take off it */
    pushed(c, y, dh) {
      const { emf, mut } = c.S;
      return emf || mut ? y - (dh * (emf ?? 0) + (mut ?? 0)) / c.props.L : y;
    }
    /** a coil's current at the end of a stage, from the voltage across it */
    coilNow(c, y, dh) {
      const { L, r } = c.props;
      return (
        (this.pushed(c, y, dh) + (dh * this.v(c)) / L) / (1 + (dh * r) / L)
      );
    }
    /**
     * The flux that coils send each other has to agree with the currents they then have. That is one
     * number for each coil, found by Broyden's method; what it learnt about the circuit is kept from
     * step to step, so that one or two rounds do.
     */
    agree(dh, t, base) {
      const X = this.mutual,
        { list, M, near } = X,
        n = list.length,
        u = list.map((c) => c.S.mut ?? 0),
        miss = () => {
          const di = list.map(
            (c) => this.coilNow(c, base.get(c), dh) - base.get(c)
          );
          let most = 0;
          const r = u.map((x, k) => {
            let f = 0;
            for (let j = 0; j < n; j++) {
              f += M[k][j] * di[j];
              most = Math.max(
                most,
                Math.abs(M[k][j]) *
                  (Math.abs(di[j]) + Math.abs(base.get(list[j])))
              );
            }
            return f - x;
          });
          return [r, 1e-11 * most + 1e-18];
        };
      let [r, tol] = miss();
      for (let it = 0; it < 60; it++) {
        if (!r.some((x) => Math.abs(x) > tol)) return;
        if (!X.H || it === 30)
          X.H = list.map((_, i) => list.map((_, j) => +(i === j)));
        const H = X.H,
          d = H.map((row) => row.reduce((s, x, j) => s + x * r[j], 0));
        for (let k = 0; k < n; k++) list[k].S.mut = u[k] += d[k];
        this.stand(near, dh, t, base);
        const [r1, tol1] = miss(),
          // −H Δr is the way that this change of the miss asked for
          y = H.map(
            (row) => -row.reduce((s, x, j) => s + x * (r1[j] - r[j]), 0)
          ),
          dy = d.reduce((s, x, j) => s + x * y[j], 0);
        if (Math.abs(dy) > 1e-300) {
          const dH = list.map((_, j) =>
            d.reduce((s, x, i) => s + x * H[i][j], 0)
          );
          for (let i = 0; i < n; i++)
            for (let j = 0; j < n; j++) H[i][j] += ((d[i] - y[i]) * dH[j]) / dy;
        }
        r = r1;
        tol = tol1;
      }
    }
    /** Σ Mᵢⱼ f(i, j) over the pairs */
    pairs(f) {
      const X = this.mutual;
      let s = 0;
      if (X)
        for (let i = 0; i < X.list.length; i++)
          for (let j = 0; j < i; j++)
            s += X.M[i][j] * f(X.list[i].S, X.list[j].S);
      return s;
    }
    stand(solved, dh, t, base) {
      for (const I of solved) {
        const n = I.n,
          M = I.M,
          x = I.x;
        const V = this.V,
          at = this.where,
          { nets } = I;
        // its matrix is new at each try, and it has shown which places it takes: it is written out
        if ((I.live || I.tri) && !Sparse.dense && !this.general) {
          if (I.quick && I.quick.m !== M.m) I.quick = undefined;
          if (I.quick === undefined && I.runs > 40) I.quick = written(I, at);
          I.runs = (I.runs ?? 0) + 1;
          if (I.quick) {
            const k = I.quick(this, V, dh, t, base);
            if (k) {
              work.tries += k;
              work.factor += k * M.m;
              work.solve += k * (M.Lp[n] + M.Up[n]);
              I.ready = true;
              I.dirty = false;
              I.dh = dh;
              continue;
            }
            // one that is mostly handed back is better off without
            if ((I.back = (I.back ?? 0) + 1) > 100 && 4 * I.back > I.runs)
              I.quick = null;
          }
        }
        let mats = true;
        const G = (a, b, g, s) => {
          // a branch from net a to net b carrying g(Va − Vb) + s
          // a part can stand in two islands: only the pins in this one count here
          const i = a && nets[at[a]] === a ? at[a] : -1,
            j = b && nets[at[b]] === b ? at[b] : -1;
          if (mats) {
            if (i >= 0) M.a[i] += g;
            if (j >= 0) M.a[j] += g;
            if (i >= 0 && j >= 0) {
              M.add(i, j, -g);
              M.add(j, i, -g);
            } else if (i >= 0) M.s[i] += g;
            else if (j >= 0) M.s[j] += g;
          }
          if (i >= 0) x[i] -= s;
          if (j >= 0) x[j] += s;
        };
        const here = (k) => k && nets[at[k]] === k,
          /** what the voltage from c to d puts into the row of net r */
          steer = (r, c, d, C, D, g) => {
            if (!here(r)) return;
            const k = at[r];
            if (C) M.add(k, at[c], g);
            if (D) M.add(k, at[d], -g);
            // seen from both ends alike, a common voltage steers nothing
            if (C !== D) M.s[k] += C ? g : -g;
          },
          // a current gm(Vc − Vd) from a to b
          GM = (a, b, c, d, gm) => {
            const C = here(c),
              D = here(d);
            steer(a, c, d, C, D, gm);
            steer(b, c, d, C, D, -gm);
          };
        for (let it = 0; it < 60; it++) {
          // a try squares what is left of the error, so one that has not come to rest after a few
          // only shakes in the last figures (a circuit tied to no ground does, by some nV)
          const near = it < 6 ? 1e-9 : 1e-7;
          work.tries++;
          x.fill(0);
          mats = I.dirty || I.live || I.tri || I.dh !== dh;
          if (mats) M.clear();
          let still = true;
          for (const c of I.felt) {
            const S = c.S,
              [a, b, e] = c.n;
            if (c.type === "spike") {
              G(a, 0, 1e-9, -(S.I ?? 0));
              continue;
            }
            if (DEV[c.type]) {
              // inputs: 1 MΩ to ground; outputs: 0 or 5 V behind 100 Ω
              c.n.forEach((net, k) => {
                if (!net || at[net] < 0 || I.nets[at[net]] !== net) return;
                if (k < c.ins) G(net, 0, 1e-6, 0);
                else {
                  const o = c.S.out[k - c.ins];
                  if (o !== LETGO)
                    G(net, 0, 1 / ROUT, (-VDD * (o ?? 0)) / ROUT);
                }
              });
              continue;
            }
            if (c.type === "driver") {
              // four switches, seen as their average: the output is the share d of the
              // supply, and draws the share d of its own current from it
              const [i1, i2, p, m, o1, o2] = c.n,
                k = 1 / c.props.R,
                d = S.duty ?? 0;
              G(i1, 0, 1e-6, 0);
              G(i2, 0, 1e-6, 0);
              G(o1, o2, k, 0);
              G(p, m, k * d * d + 1e-6, 0);
              G(o1, m, 1e-6, 0);
              if (mats && d) {
                GM(o1, o2, p, m, -k * d);
                GM(p, m, o1, o2, -k * d);
              }
              continue;
            }
            const y = base.get(c);
            switch (c.type) {
              case "battery":
              case "ac": {
                const E = this.emf(c, t);
                G(a, b, 1 / c.props.r, -E / c.props.r);
                break;
              }
              case "teg": {
                // kept: it warms on after this, and its current is the one that was solved
                const E = (S.E = c.props.S * (S.T - (S.air ?? 300)));
                G(a, b, 1 / c.props.r, -E / c.props.r);
                break;
              }
              case "capacitor": {
                const g = c.props.C / dh;
                G(a, b, g, -g * y);
                break;
              }
              case "relay": {
                const { L, R } = c.props,
                  k = 1 + (dh * R) / L;
                G(a, b, dh / L / k, y / k);
                G(e, c.n[S.on ? 3 : 4], 1e3, 0);
                G(e, c.n[S.on ? 4 : 3], 1e-9, 0);
                break;
              }
              case "coil":
              case "inductor": {
                const { L, r } = c.props,
                  k = 1 + (dh * r) / L;
                G(a, b, dh / L / k, this.pushed(c, y, dh) / k);
                break;
              }
              case "motor":
              case "pump":
              case "windmill":
              case "turbine": {
                // its own flywheel turns in the same step, so a light one cannot run away:
                // ω = ω₀ + sKi, with s and ω₀ from Jω' = Ki + T − bω
                const { L, R, K } = c.props,
                  [w0, s] = this.shaft(c, dh),
                  k = 1 + (dh * (R + K * K * s)) / L;
                G(a, b, dh / L / k, (y - (dh * K * w0) / L) / k);
                break;
              }
              case "bar": {
                // V = iR − S(Tₐ − T_b): a hot end drives a current of its own
                const g = this.conduct(c);
                G(a, b, g, S.broken ? 0 : g * this.seebeck(c));
                break;
              }
              case "cell": {
                // a bare wire in water: ions must be made into gas, and the
                // current grows tenfold for each 120 mV (Tafel)
                const v = V[a] - V[b];
                let u = S.u ?? 0;
                const d = v - u,
                  step = 0.1;
                if (Math.abs(d) > step && Math.abs(v) > Math.abs(u))
                  u += Math.sign(d) * step * (1 + Math.log(Math.abs(d) / step));
                else u = v;
                if (Math.abs(v - (S.u ?? 0)) > near) still = false;
                S.u = u;
                const e = expo(Math.abs(u) / TAFEL),
                  i = Math.sign(u) * c.props.i0 * (e - 1 / e),
                  g = (c.props.i0 * (e + 1 / e)) / TAFEL + 1e-12;
                S.ij = i;
                G(a, b, g, i - g * u);
                break;
              }
              case "gastube": {
                // space charge: a hot cathode passes G V^1.5, one way
                const v = V[a] - V[b],
                  u = Math.max(v, 0),
                  g = 1.5 * c.props.G * Math.sqrt(u) + 1e-9,
                  i = c.props.G * u ** 1.5 + 1e-9 * v;
                S.ij = i;
                G(a, b, g, i - g * v);
                break;
              }
              case "law": {
                // any rule at all: its slope is measured, and it moves on by steps that
                // do not multiply its current too much at once
                const f = Maker.lawOf(c.props.says),
                  v = V[a] - V[b],
                  u0 = S.u ?? 0,
                  i0 = Math.abs(f(u0, t));
                let u = v;
                for (let k = 0; k < 40; k++) {
                  if (Math.abs(f(u, t)) <= 8 * i0 + 1e-3) break;
                  u = (u + u0) / 2;
                }
                const d = 1e-6 * (1 + Math.abs(u)),
                  i = f(u, t) || 0;
                let g = (f(u + d, t) - f(u - d, t)) / (2 * d);
                g = Number.isFinite(g) ? g + 1e-12 : 1e-12;
                if (Math.abs(u - v) > near || Math.abs(u - u0) > near)
                  still = false;
                S.u = u;
                S.ij = i + g * (v - u);
                G(a, b, g, i - g * u);
                break;
              }
              case "photodiode":
              case "solar":
              case "led":
              case "laserd":
              case "diode": {
                // the solar cell: light's current backwards through a diode
                const nv = this.nvt(c),
                  Is = this.sat(c);
                const rs =
                  c.type === "diode" ? 0.02 : c.type === "led" ? 5 : c.props.r;
                // the junction's own voltage u, with rs·i + u = v
                const v = V[a] - V[b],
                  Il = isCell(c) ? this.photo(c) : 0;
                let u = S.u ?? 0;
                for (let k = 0; k < 40; k++) {
                  const ex = expo(u / nv),
                    f = u + rs * (Is * (ex - 1) - Il) - v,
                    fp = 1 + (rs * Is * ex) / nv;
                  const nu = soft(u - f / fp, u, nv, Is);
                  const dd = Math.abs(nu - u);
                  u = nu;
                  if (dd < 1e-13) break;
                }
                const ex = expo(u / nv),
                  gd = (Is * ex) / nv + 1e-12,
                  g = gd / (1 + rs * gd),
                  i = Is * (ex - 1) - Il + 1e-12 * u;
                if (Math.abs(u - (S.u ?? 0)) > near) still = false;
                S.u = u;
                S.ij = i;
                G(a, b, g, i - g * v);
                break;
              }
              case "npn": {
                const { beta, Is } = c.props,
                  bR = 1;
                const vbe = soft(V[a] - V[e], S.be ?? 0, VT, Is),
                  vbc = soft(V[a] - V[b], S.bc ?? 0, VT, Is);
                if (
                  Math.abs(vbe - (S.be ?? 0)) > near ||
                  Math.abs(vbc - (S.bc ?? 0)) > near
                )
                  still = false;
                S.be = vbe;
                S.bc = vbc;
                const f = expo(vbe / VT),
                  r = expo(vbc / VT),
                  gf = (Is * f) / VT,
                  gr = (Is * r) / VT;
                // Ebers and Moll, transport form
                const ib1 = (Is * (f - 1)) / beta,
                  ib2 = (Is * (r - 1)) / bR,
                  ic = Is * (f - r);
                G(a, e, gf / beta + 1e-12, ib1 - (gf / beta) * vbe);
                G(a, b, gr / bR + 1e-12, ib2 - (gr / bR) * vbc);
                GM(b, e, a, e, gf);
                GM(b, e, a, b, -gr);
                G(b, e, 0, ic - gf * vbe + gr * vbc);
                S.ic = ic - ib2;
                S.ib = ib1 + ib2;
                break;
              }
              case "nmos": {
                const { Vt, k } = c.props;
                // from one guess to the next these may only move so far, as in SPICE, or a
                // transistor whose source hangs free is thrown to and fro and never settles
                const g1 = V[a] - V[e],
                  d1 = V[b] - V[e],
                  d0 = S.vds ?? 0,
                  g0 = S.vgs ?? 0;
                let vgs, vds;
                if (d0 >= 0) {
                  vgs = fetGate(g1, g0, Vt);
                  vds = fetDrain(vgs - (g1 - d1), d0);
                } else {
                  const vgd = fetGate(g1 - d1, g0 - d0, Vt);
                  vds = -fetDrain(vgd - g1, -d0);
                  vgs = vgd + vds;
                }
                if (Math.abs(vgs - g1) + Math.abs(vds - d1) > near)
                  still = false;
                S.vgs = vgs;
                S.vds = vds;
                // the lower end is the source
                const [dr, so] = vds >= 0 ? [b, e] : [e, b],
                  vG = vds >= 0 ? vgs : vgs - vds,
                  vg = vG - Vt,
                  vd = Math.abs(vds);
                let i = 0,
                  gm = 0,
                  gd = 1e-12;
                if (vg > 0 && vd < vg) {
                  i = k * (vg * vd - (vd * vd) / 2);
                  gm = k * vd;
                  gd += k * (vg - vd);
                } else if (vg > 0) {
                  i = (k * vg * vg) / 2;
                  gm = k * vg;
                }
                if (Math.abs(i - (S.im ?? 0)) > 1e-10 + 1e-9 * Math.abs(i))
                  still = false;
                S.im = i;
                S.ic = dr === b ? i : -i;
                G(a, e, 1e-9, 0);
                GM(dr, so, a, so, gm);
                G(dr, so, gd, i - gm * vG - gd * vd);
                break;
              }
              case "gascyl":
                G(a, b, 1 / c.props.R, 0);
                G(e, c.n[3], S.shut === false ? 1e-9 : 1e3, 0);
                break;
              case "cup":
                G(a, b, 1e-10, S.Ic ?? 0); // links.js: what the beam brings
                break;
              default:
                G(a, b, this.conduct(c), 0);
            }
          }
          if (mats) {
            // a net tied to nothing conducting: held at zero, softly
            for (let i = 0; i < n; i++) {
              M.a[i] += 1e-12;
              M.s[i] += 1e-12;
            }
            I.ready = M.factor();
            I.dirty = false;
            I.dh = dh;
          }
          if (!I.ready) break;
          M.solve(x);
          let move = 0;
          for (let i = 0; i < n; i++) {
            const net = I.nets[i];
            move = Math.max(move, Math.abs(x[i] - V[net]));
            V[net] = x[i];
          }
          if (!I.live || (still && move < near)) break;
        }
      }
    }
    /** a machine's speed as ω₀ + sKi after dh; S.own is its own flywheel, if nothing else holds it */
    shaft(c, dh) {
      const { S, props: p } = c,
        o = S.own;
      if (!o) return [S.om, 0];
      const s = dh / (o.J + dh * p.b);
      return [s * ((o.J * S.omBase) / dh + o.T), s];
    }
    nvt(c) {
      if (isCell(c)) return 1.3 * VT * c.props.cells;
      if (c.type === "led" || c.type === "laserd") return 2 * VT;
      return c.props.n * VT;
    }
    sat(c) {
      if (isCell(c)) return 1e-12 * c.props.area;
      // an LED lights near the voltage of its photon, hc/eλ
      if (c.type === "led" || c.type === "laserd") {
        const { I, nm } = c.props,
          k = (c.lights ??= { I: NaN, nm: NaN, Is: 0 });
        if (k.I !== I || k.nm !== nm) {
          k.I = I;
          k.nm = nm;
          k.Is = I * Math.exp(-(1239.84 / nm - 0.15) / (2 * VT));
        }
        return k.Is;
      }
      return c.props.Is;
    }
    light(c) {
      return (
        (this.env.sunOn?.(c) ?? this.env.sun ?? 0) + (this.env.light?.(c) ?? 0)
      );
    }
    /** the current light frees: silicon gives about 0.45 A per watt, and cells in
     * series share the area */
    photo(c) {
      return (
        ((this.light(c) * c.props.area * 1e-4 * 0.45 +
          1.602176634e-19 * (this.env.photons?.(c) ?? 0)) *
          c.props.eta) /
        c.props.cells
      );
    }
    emf(c, t) {
      return c.type === "ac"
        ? c.props.eps * Math.sin(2 * Math.PI * c.props.f * t)
        : c.props.eps;
    }
    conduct(c) {
      const { S, props: p } = c;
      switch (c.type) {
        case "resistor":
        case "rod":
        case "gascyl":
        case "bcoil":
        case "flowcell":
        case "trapcoil":
          return 1 / p.R;
        case "cup":
          return 1e-10;
        case "bar":
          return S.broken ? 1e-9 : 1 / (S.ohm || this.barOhm(c));
        case "film":
          return p.G;
        case "lamp":
          return 1 / this.lampR(c);
        case "fuse":
          return S.blown ? (S.arc ? S.ai / 25 : 1e-9) : 100;
        case "ammeter":
          return 1e3;
        case "voltmeter":
          return 1e-7;
        case "switch":
        case "button":
        case "touch":
          return S.closed ? 1e3 : S.arc ? S.ai / 25 : 1e-9;
        case "bimetal":
          return S.closed ? 1 / strips(c).R : S.arc ? S.ai / 25 : 1e-9;
        case "levservo":
          return S.load || 1e-7; // what its controller draws (levitate.js)
        case "piezo":
        case "pockels":
          return 1e-9; // crystals: they take a voltage and hardly any current
        case "ldr":
          return Math.max(
            1e-12,
            Math.min(1e6, Math.max(1e-4, this.light(c)) ** p.a / p.R10)
          );
      }
      return 0;
    }
    // ---- bars: current, heat and the two together
    /** a bar's resistance, each slice at its own temperature */
    barOhm(c) {
      const { L, A, mat } = c.props,
        m = stuff(mat ?? "Cu");
      let r = 0;
      for (const T of c.S.T) r += matter().resistivity(m, T);
      return (c.S.ohm = (r * (L / 100)) / CELLS / (A * 1e-6));
    }
    seebeck(c) {
      const S = stuff(c.props.mat ?? "Cu").S ?? 0;
      return S * 1e-6 * (c.S.Ta - c.S.Tb);
    }
    /** where bars meet they share a temperature, and burners and ice act there */
    heatNets() {
      const at = new Map();
      const of = (net) => {
        if (!at.has(net)) at.set(net, { bars: [], heat: [], show: [], T: AIR });
        return at.get(net);
      };
      for (const c of this.bars)
        c.n.forEach((net, k) => of(net).bars.push([c, k]));
      for (const c of this.comps)
        if (HEAT.has(c.type)) {
          const N = of(c.n[0]);
          N.show.push(c);
          if (c.type !== "thermo") N.heat.push(c);
        }
      this.warm = [...at.values()].filter((N) => N.bars.length);
    }
    heatBars(h) {
      // the joints first: they hold no heat, so what comes in goes out
      for (const N of this.warm) {
        let g = 0,
          q = 0,
          held = null;
        for (const [c, k] of N.bars) {
          const S = c.S;
          const { L, A, mat } = c.props,
            m = stuff(mat ?? "Cu"),
            gk = (2 * CELLS * m.k * A * 1e-6) / (L / 100),
            i = (k ? -1 : 1) * this.current(c);
          g += gk + (m.S ?? 0) * 1e-6 * i; // Peltier: a current takes S·T·i along
          q += gk * S.T[k ? CELLS - 1 : 0];
        }
        for (const c of N.heat)
          if (c.type === "icebath") held = 273.15 + c.props.T;
          else if (!c.S.out) {
            const f = c.props.P / (FLAME - AIR);
            g += f;
            q += f * FLAME;
          }
        N.T = held ?? q / g;
        // the rest of a flame's heat passes the bar by
        for (const c of N.heat)
          if (c.type !== "icebath" && !c.S.out) {
            c.S.fed = true;
            c.S.past = Math.max(0, 1 - (FLAME - N.T) / (FLAME - AIR));
            // a fifth of a flame's heat is light (rays.js)
            c.S.shed = (c.S.shed ?? 0) + 0.8 * h * c.props.P * c.S.past;
          }
        for (const [c, k] of N.bars) c.S[k ? "Tb" : "Ta"] = N.T;
        for (const c of N.show) c.S.T = N.T;
      }
      for (const c of this.bars) {
        const S = c.S,
          { L, A, mat } = c.props,
          m = stuff(mat ?? "Cu"),
          dx = L / 100 / CELLS,
          a = A * 1e-6,
          i = this.current(c),
          joule = S.broken ? 0 : (i * i * m.re * dx) / a,
          g = (m.k * a) / dx,
          C = m.rho * m.c * a * dx,
          skin = 2 * Math.sqrt(Math.PI * a) * dx,
          T = S.T,
          n = Math.max(1, Math.ceil((h * 6 * g) / C)),
          d = h / n;
        for (let r = 0; r < n; r++) {
          let flow = 2 * g * (S.Ta - T[0]);
          const Tr = S.air ?? AIR,
            hc = 10 * (S.thin ?? 1);
          const lit = r === 0 && S.lit; // light that fell on it, J (rays.js)
          for (let j = 0; j < CELLS; j++) {
            const on =
                j === CELLS - 1
                  ? 2 * g * (T[j] - S.Tb)
                  : S.broken && j === CELLS / 2 - 1
                    ? 0
                    : g * (T[j] - T[j + 1]),
              shed = skin * hc * (T[j] - Tr),
              q =
                flow -
                on +
                joule * Math.max(0.05, 1 + m.al * (T[j] - AIR)) -
                shed -
                skin * 0.3 * SIGMA * (T[j] ** 4 - Tr ** 4);
            S.shed = (S.shed ?? 0) + shed * d;
            flow = on;
            // at its melting point heat goes into melting first, and comes
            // back out of it before the bar can cool: no joule is dropped
            const heat = (q * d + (lit ? lit[j] : 0)) / (m.rho * a * dx);
            if (T[j] < m.Tm || (heat < 0 && !(S.melt[j] > 0))) {
              T[j] += heat / m.c;
              if (T[j] > m.Tm) {
                S.melt[j] = (T[j] - m.Tm) * m.c;
                T[j] = m.Tm;
              }
            } else {
              S.melt[j] += heat;
              if (S.melt[j] < 0) {
                T[j] = m.Tm + S.melt[j] / m.c;
                S.melt[j] = 0;
              }
            }
            if (S.melt[j] > (m.Lf ?? 0)) {
              S.melt[j] = m.Lf ?? 0; // what is hotter drips off
              if (!S.broken) {
                S.broken = true;
                S.at = j;
                this.changed();
              }
            }
          }
          if (lit) lit.fill(0);
        }
        this.barOhm(c);
      }
    }
    /** tungsten: R ∝ T^1.2, and the rated point is at 2700 K */
    lampR(c) {
      return (c.props.V ** 2 / c.props.P) * (c.S.T / 2700) ** 1.2;
    }
    /** the current through a two-pin part, from its first pin to its second */
    current(c) {
      const { S, props: p } = c,
        v = this.v(c);
      switch (c.type) {
        case "battery":
        case "ac":
          return (v - this.emf(c, this.t)) / p.r;
        case "teg":
          return (v - (S.E ?? v)) / p.r;
        case "capacitor":
          return p.C * S.f;
        case "bar":
          return S.broken ? 1e-9 * v : this.conduct(c) * (v + this.seebeck(c));
        case "inductor":
        case "coil":
        case "relay":
        case "motor":
        case "pump":
        case "windmill":
        case "turbine":
          return S.y;
        case "law":
        case "diode":
        case "led":
        case "laserd":
        case "solar":
        case "photodiode":
        case "gastube":
        case "cell":
          return S.ij ?? 0;
        case "cup":
          return 1e-10 * v + (S.Ic ?? 0);
        default:
          return this.conduct(c) * v;
      }
    }

    /**
     * Moves everything on by h; motors read S.om and leave S.bar, their mean current over it.
     * A ring of coil and capacitor can swing hundreds of times a second, so h is cut into as many
     * steps as the method's own error asks for. `room` is how many seconds of work a second of the
     * sheet may cost: a swing too quick for that is followed as well as there is time for.
     */
    step(h) {
      const dyn = this.dyn ?? this.holders();
      this.cuts ??= 1;
      const n = this.cuts;
      this.off = this.lost = 0;
      if (n === 1) this.one(h);
      else {
        const began = performance.now();
        for (const c of dyn) c.S.sum = 0;
        for (let i = 0; i < n; i++) {
          this.one(h / n);
          for (const c of dyn) c.S.sum += c.S.bar;
        }
        for (const c of dyn) c.S.bar = c.S.sum / n;
        const each = (performance.now() - began) / 1000 / n;
        // some browsers' clocks move in jumps of 1 ms: a step that seems to take no time is not free
        this.cost = Math.max(
          1e-6,
          this.cost ? this.cost + (each - this.cost) / 30 : each || 2e-5
        );
      }
      // a source needs its steps too, also where nothing is held that would show an error
      let beat = 0;
      for (const c of (this.acs ??= this.comps.filter((c) => c.type === "ac")))
        beat = Math.max(beat, 24 * c.props.f * h);
      if (!dyn.length && beat <= 1 && n === 1) return;
      const most = Math.max(
          1,
          Math.min(4096, ((this.room ?? Infinity) * h) / (this.cost ?? 2e-5))
        ),
        // the error of a step goes as its length cubed
        want = Math.max(beat, n * Math.cbrt(this.off / ERR));
      // maybe too quick to be followed: it has all the steps there is time for, and each still
      // leaves out enough to see, of something that holds a share of the energy that counts.
      // circuit-notes.js asks the circuit itself whether that is a swing
      this.behind =
        want > 2 * most &&
        n >= most / 2 &&
        (this.lost > 2e-3 || beat > 2 * most);
      this.finest = most / h; // steps a second, at best
      if (n > most) this.cuts = Math.max(1, n / 2);
      else if (want > n) {
        this.calm = 0;
        this.cuts = Math.max(
          n,
          2 ** Math.floor(Math.log2(Math.min(4 * n, 2 * want - 1, most)))
        );
      } else if (n > 1 && want < n / 3) {
        if (++this.calm > 200) {
          this.calm = 0;
          this.cuts = n / 2;
        }
      } else this.calm = 0;
    }
    /** the parts that hold a voltage, a current or a turning */
    holders() {
      this.dyn = this.comps.filter((c) => c.S.y !== undefined);
      this.dyn.forEach((c, i) => (c.held = i));
      this.base = new Held(this.dyn);
      return this.dyn;
    }
    one(h) {
      // logic is far quicker than the rest: up to 200 gate delays in a step
      // a clock quicker than the step ticks several times in it
      for (const c of this.clocks) {
        const S = c.S,
          due = 2 * h * c.props.f;
        S.ph = (S.ph ?? 0) + due;
        if (due <= 20) S.ph = Math.min(20, S.ph);
        // a computer's clock: as many ticks as it asks for, or as there is time for
        else {
          const now = performance.now();
          // no picture for a while: there is no one to keep waiting
          if (now > (this.until ?? 0) + 200) this.until = now + BUDGET;
          else if (now > this.until) S.ph = Math.min(S.ph, 0.99);
        }
        let ph = S.ph,
          half = 0;
        const many = due > 20,
          g = c.gi;
        for (; ph >= 1; ph--) {
          S.tick = !S.tick;
          half++;
          if (!this.waits[g]) {
            this.waits[g] = 1;
            this.queue[this.due++] = g;
          }
          if (ph >= 2) this.logic(many ? 1000 : 200);
          if (many && half % 64 === 0 && performance.now() > this.until) {
            ph = 0;
            break;
          }
        }
        S.ph = ph;
        S.ticks = (S.ticks ?? 0) + half / 2;
      }
      for (const net of this.mixed) this.read(net);
      if (this.due) this.logic(200);
      for (const c of this.active)
        if (c.type === "touch") {
          const on = !!this.env.touched?.(c);
          if (on !== !!c.S.closed) {
            c.S.closed = on;
            this.changed();
          }
        }
      const dyn = this.dyn ?? this.holders(),
        base = this.base;
      const slow = (this.slow ??= this.comps.filter(
        (c) => c.type === "lamp" || c.type === "ldr" || c.type === "bar"
      ));
      // a resistance that drifts with heat or light: only the circuits that hold one
      if (this.jump) for (const I of this.solved) I.dirty = true;
      else if (slow.length) {
        if (this.warmOf !== this.solved) {
          this.warmOf = this.solved;
          this.drift = this.solved.filter((I) =>
            I.comps.some((c) => slow.includes(c))
          );
        }
        for (const I of this.drift) I.dirty = true;
      }
      const y1 = (c) => (c.type === "capacitor" ? this.v(c) : null);
      const read = (dh) => {
        for (const c of dyn) {
          const a = base.get(c),
            p = c.props,
            S = c.S;
          if (c.type === "capacitor") S.yn = y1(c);
          else if (c.type === "inductor" || c.type === "coil")
            S.yn = this.coilNow(c, a, dh);
          else {
            const [w0, s] = p.K ? this.shaft(c, dh) : [0, 0],
              e = p.K ? p.K * w0 : 0,
              R = (p.R ?? p.r ?? 0) + (p.K ? p.K * p.K * s : 0);
            S.yn = (a + (dh * (this.v(c) - e)) / p.L) / (1 + (dh * R) / p.L);
            if (S.own) S.omn = w0 + s * p.K * S.yn;
          }
          S.fn = (S.yn - a) / dh;
        }
      };
      const meters = this.meters,
        turning = (this.turning ??= dyn.filter((c) => SPINS.has(c.type)));
      for (const c of turning)
        if (!!c.S.own !== !!c.S.held) {
          // it was joined to a machine, or let go
          c.S.held = !!c.S.own;
          for (const I of this.solved) I.dirty = true;
        }
      this.rush = this.slip = 0;
      // energy goes by the method's own weights: what it held at the start, between and at the
      // end of the step; after a switch, what holds from now on
      if (meters) this.book(this.jump ? 0 : B0 * h);
      const first = this.jump;
      if (first) {
        for (const c of dyn) base.set(c, c.S.y);
        for (const c of turning) c.S.omBase = c.S.om;
        this.t += h;
        this.stage(h, this.t, base);
        // a coil's current cannot stop at once: the gap that opened breaks down
        let spark = false;
        for (const c of this.active)
          if (c.S.closed === false || c.S.blown)
            if (!c.S.arc && Math.abs(this.v(c)) > 3000) {
              c.S.arc = c.S.flash = spark = true;
              c.S.ai = Math.abs(c.S.last ?? 1);
            }
        if (spark) {
          for (const I of this.solved) I.dirty = true;
          this.stage(h, this.t, base);
        }
        read(h);
        for (const c of dyn) {
          c.S.bar = c.S.yn;
          // a rush quicker than the step (a capacitor switched onto another) still leaves its
          // heat: what coils and capacitors gave and the powers at the end do not show
          this.rush += 0.5 * worth(c) * (c.S.yn - c.S.y) ** 2;
        }
        this.rush += this.pairs((a, b) => (a.yn - a.y) * (b.yn - b.y));
        for (const { S } of turning)
          if (S.own) this.slip += 0.5 * S.own.J * (S.omn - S.om) ** 2;
        this.jump = false;
        for (const I of this.solved) I.dirty = true;
      } else {
        const d = D * h;
        for (const c of dyn) base.set(c, c.S.y + d * c.S.f);
        for (const { S, props: p } of turning)
          if (S.own)
            S.omBase =
              S.om + (d * (p.K * S.y + S.own.T - p.b * S.om)) / S.own.J;
        this.stage(d, this.t + GAMMA * h, base);
        read(d);
        const k1 = 1 / (GAMMA * (2 - GAMMA)),
          k0 = ((1 - GAMMA) * (1 - GAMMA)) / (GAMMA * (2 - GAMMA));
        for (const c of dyn) {
          c.S.fm = c.S.fn;
          c.S.ym = c.S.yn;
          c.S.bar = B0 * (c.S.y + c.S.yn);
          base.set(c, k1 * c.S.yn - k0 * c.S.y);
        }
        for (const { S } of turning)
          if (S.own) S.omBase = k1 * S.omn - k0 * S.om;
        if (meters) {
          const t = this.t;
          this.t += GAMMA * h;
          for (const { S } of dyn) turnOver(S);
          for (const { S } of turning) if (S.own) turnSpeed(S);
          this.Pm = this.power();
          this.book(B0 * h, this.Pm);
          for (const { S } of dyn) turnOver(S);
          for (const { S } of turning)
            if (S.own) {
              turnSpeed(S);
              S.omm = S.omn;
            }
          this.t = t;
        }
        this.t += h;
        this.stage(d, this.t, base);
        read(d);
        for (const { S, props: p } of turning)
          if (S.own) {
            const push = (y, w) => w * (p.K * y + S.own.T - p.b * w);
            this.slip +=
              h *
                (B0 * (push(S.y, S.om) + push(S.ym, S.omm ?? S.om)) +
                  D * push(S.yn, S.omn)) -
              0.5 * S.own.J * (S.omn ** 2 - S.om ** 2);
          }
        let full = 0;
        for (const c of dyn) {
          const S = c.S;
          this.rush +=
            worth(c) *
            (h * (B0 * (S.y * S.f + S.ym * S.fm) + D * S.yn * S.fn) -
              0.5 * (S.yn ** 2 - S.y ** 2));
          S.bar += D * S.yn;
          // what this step leaves out (Bank and others, 1985), of the most there has been lately
          S.top = Math.max(
            Math.abs(S.yn),
            (S.top ?? 0) * (1 - h),
            c.type === "capacitor" ? 1e-3 : 1e-6
          );
          const e =
            (LEFT *
              h *
              Math.abs(
                S.f / GAMMA - S.fm / (GAMMA * (1 - GAMMA)) + S.fn / (1 - GAMMA)
              )) /
            S.top;
          if (e > this.off) this.off = e;
          const U = worth(c) * S.top ** 2;
          if (U > full) full = U;
          if (e > this.lost && U > 1e-4 * (this.full ?? 0)) this.lost = e;
        }
        this.full = full;
        this.rush += this.pairs(
          (a, b) =>
            h *
              (B0 * (a.y * b.f + b.y * a.f + a.ym * b.fm + b.ym * a.fm) +
                D * (a.yn * b.fn + b.yn * a.fn)) -
            (a.yn * b.yn - a.y * b.y)
        );
      }
      for (const c of dyn) {
        c.S.y = c.S.yn;
        c.S.f = c.S.fn;
      }
      for (const { S } of turning) if (S.own) S.om = S.omn;
      // before heat and arcs change the resistances these currents belong to
      if (meters) {
        this.P1 = this.power();
        this.book(first ? h : D * h);
        this.settle();
      }
      this.after(h);
      if (this.warm.length) this.heatBars(h);
    }
    /** what heat, switches and nuclei do after a step */
    after(h) {
      for (const c of this.active) {
        const S = c.S,
          p = c.props;
        switch (c.type) {
          case "driver": {
            const d = Math.max(
              -1,
              Math.min(1, (this.V[c.n[0]] - this.V[c.n[1]]) / VDD)
            );
            if (Math.abs(d - (S.duty ?? 0)) > 1e-4) {
              S.duty = d;
              for (const I of this.solved)
                if (I.comps.includes(c)) I.dirty = true;
            }
            break;
          }
          case "lamp": {
            // radiates as a hot body: P = A σ (T⁴ − T₀⁴), A from the rating
            const A = p.P / (SIGMA * (2700 ** 4 - 300 ** 4)),
              v = this.v(c),
              heat = (v * v) / this.lampR(c),
              Tr = S.air ?? 300,
              Cw = p.P * 5e-5; // a filament takes about a tenth of a second
            // implicit in T, so any step is stable
            let T = S.T;
            for (let k = 0; k < 6; k++) {
              const f =
                T - S.T - (h / Cw) * (heat - A * SIGMA * (T ** 4 - Tr ** 4));
              T -= f / (1 + (h / Cw) * 4 * A * SIGMA * T ** 3);
            }
            S.T = Math.max(Tr, Math.min(6000, T));
            S.glow = A * SIGMA * (S.T ** 4 - Tr ** 4);
            break;
          }
          case "fuse": {
            const i = this.current(c);
            if (!S.blown) {
              S.last = i;
              // the wire heats as i² and cools; it melts at twice its rating
              S.hot += h * ((i / p.I) ** 2 / 4 - S.hot) * 4;
              if (S.hot > 1) {
                S.blown = true;
                this.changed();
              }
            } else this.arc(c, i);
            break;
          }
          case "bimetal": {
            // warmed by its own current and by the air; it bends, and lets go (or takes hold)
            const X = strips(c),
              i = this.current(c),
              Tr = S.air ?? AIR,
              k =
                X.A *
                (10 * (S.thin ?? 1) +
                  0.3 * SIGMA * (S.T + Tr) * (S.T ** 2 + Tr ** 2)),
              was = S.T,
              end = Tr + (S.closed ? i * i * X.R : 0) / (k || 1e-12);
            // towards the warmth at which it sheds what it gets, exactly for a steady current
            S.T = end + (S.T - end) * Math.exp((-h * k) / X.C);
            const mid = (was + S.T) / 2;
            S.shed = (S.shed ?? 0) + X.A * 10 * (S.thin ?? 1) * (mid - Tr) * h;
            const bent = Math.abs(X.bend * (S.T - AIR)) * 1000,
              away = S.away ? bent > p.gap - p.snap : bent > p.gap;
            S.away = away;
            if (away === !p.inv ? S.closed : !S.closed) {
              S.closed = !S.closed;
              this.changed();
            }
          }
          // falls through
          case "switch":
          case "button":
          case "touch":
            if (!S.closed) this.arc(c, this.current(c));
            else {
              S.arc = false;
              S.last = this.current(c);
            }
            break;
          case "relay": {
            const i = Math.abs(S.y),
              on = S.on ? i > p.off : i > p.on;
            if (on !== S.on) {
              S.on = on;
              this.changed();
            }
            break;
          }
          case "teg": {
            S.age += h;
            const heat = p.fuel
                ? (S.nuc ?? 0)
                : p.heat * 0.5 ** (S.age / (p.life * 3.15576e7)),
              i = -this.current(c),
              Tc = S.air ?? 300;
            // Peltier heat S T i leaves the hot side, half the Joule heat returns; a warmer joint
            // loses more, and drives more current: taken along, so that no step is too long
            const more = p.k + p.S * i + (p.S * (p.S * S.T - i * p.r)) / p.r;
            S.T +=
              ((h / p.Ch) *
                (heat - p.k * (S.T - Tc) - p.S * S.T * i + 0.5 * i * i * p.r)) /
              (1 + (h / p.Ch) * Math.max(0, more));
            // the cold side gives the air what came through and was not made into current
            S.shed =
              (S.shed ?? 0) +
              h * (p.k * (S.T - Tc) + p.S * Tc * i + 0.5 * i * i * p.r);
            break;
          }
        }
      }
    }
    /**
     * An open contact: past 3 kV across its 1 mm the air breaks down (3 MV/m),
     * and an arc holds about 25 V until it carries less than 50 mA.
     */
    arc(c, i) {
      const S = c.S;
      if (S.arc) {
        S.ai = Math.max(0.05, Math.abs(i));
        for (const I of this.solved) if (I.comps.includes(c)) I.dirty = true;
      }
      if (!S.arc && Math.abs(this.v(c)) > 3000) {
        S.arc = S.flash = true;
        S.ai = 0.05;
        this.changed();
      } else if (S.arc && Math.abs(i) <= 0.05) {
        S.arc = false;
        this.changed();
      }
    }
    /** [taken from sources, lost as heat and light, given to shafts] in watts */
    power() {
      let src = 0,
        heat = 0,
        shaft = 0;
      const { rest, V } = this;
      if (this.Q?.length !== rest.length || this.countedOf !== rest) {
        this.countedOf = rest;
        this.counted = Uint8Array.from(rest, (c) => COUNTED[c.type] ?? 0);
        this.Q = new Float64Array(rest.length); // W in each part
        this.EE = new Float64Array(rest.length); // J in it, in this step
      }
      const { counted, Q } = this;
      for (let k = 0; k < rest.length; k++) {
        const c = rest[k],
          was = heat;
        switch (counted[k]) {
          case 1: {
            const S = c.S,
              n = c.n,
              e = V[n[2]];
            heat += (S.ic ?? 0) * (V[n[1]] - e) + (S.ib ?? 0) * (V[n[0]] - e);
            break;
          }
          case 2:
            heat += c.props.R * this.driven(c) ** 2;
            break;
          case 3: {
            const E = this.emf(c, this.t),
              r = c.props.r,
              i = (this.v(c) - E) / r;
            src -= E * i;
            heat += r * i * i;
            break;
          }
          case 4: {
            const i = this.current(c);
            src -= (c.S.E ?? 0) * i;
            heat += c.props.r * i * i;
            break;
          }
          case 5:
            src -= this.v(c) * (c.S.ij ?? 0);
            break;
          case 6:
            break;
          case 7: {
            const S = c.S,
              p = c.props,
              i = S.y;
            heat += (p.R ?? p.r) * i * i;
            if (S.emf) shaft += S.emf * i;
            break;
          }
          case 8: {
            const S = c.S,
              i = S.y;
            heat += c.props.R * i * i;
            heat += (S.on ? 1e3 : 1e-9) * this.v(c, 2, 3) ** 2;
            heat += (S.on ? 1e-9 : 1e3) * this.v(c, 2, 4) ** 2;
            break;
          }
          case 9: {
            const S = c.S,
              p = c.props,
              i = S.y;
            heat += (p.R ?? p.r) * i * i;
            if (p.K) shaft += p.K * S.om * i;
            else if (S.emf) shaft += S.emf * i;
            break;
          }
          case 10: {
            const v = this.v(c);
            heat += v * ((1 / c.props.R) * v);
            break;
          }
          case 11:
            heat += this.v(c) * (c.S.ij ?? 0);
            break;
          case 12:
            heat += this.v(c) * this.current(c);
            heat += (c.S.shut === false ? 1e-9 : 1e3) * this.v(c, 2, 3) ** 2;
            break;
          case 13: {
            // what the beam brings is its own work; what leaks past is heat
            const v = this.v(c);
            src -= v * (c.S.Ic ?? 0);
            heat += 1e-10 * v * v;
            break;
          }
          default:
            heat += this.v(c) * this.current(c);
        }
        Q[k] = heat - was;
      }
      // what lightning drives into a rod, against the rod's own voltage
      for (const c of this.rods) src += (c.S.I ?? 0) * this.V[c.n[0]];
      // a gate's output is 0 or 5 V behind 100 Ω, and what it drives takes its power from there
      for (const [net, S, k] of (this.feeds ??= this.outlets())) {
        const o = S.out[k];
        if (o === LETGO) continue;
        const E = VDD * (o ?? 0),
          i = (E - this.V[net]) / ROUT;
        src += E * i;
        heat += ROUT * i * i;
      }
      return [src, heat, shaft];
    }
    /** the outputs of gates that meet something other than gates */
    outlets() {
      const at = new Set(this.solved.flatMap((I) => I.nets)),
        out = [];
      for (const net of at)
        for (const [S, k] of this.drive[net]) out.push([net, S, k]);
      return out;
    }
    /** the powers that were just worked out, held for so many seconds */
    book(s, P = this.P1) {
      const W = (this.W ??= [0, 0, 0]);
      if (!s || !P) return;
      for (let k = 0; k < 3; k++) W[k] += s * P[k];
      const { Q, EE } = this;
      for (let k = 0; k < Q.length; k++) EE[k] += s * Q[k];
    }
    /**
     * What swings faster than the steps dies out in the sum as it would in the resistances, and
     * its energy is heat there: shared out as the rest of this step's heat is.
     */
    settle() {
      const { W, rush, slip, rest, EE } = this;
      let sum = 0;
      for (let k = 0; k < EE.length; k++) sum += EE[k];
      const all = sum > 0 ? Math.max(0, 1 + (rush + slip) / sum) : 1;
      W[1] += rush + slip;
      W[2] -= slip;
      for (let k = 0; k < EE.length; k++) {
        const S = rest[k].S;
        S.J = (S.J ?? 0) + EE[k] * all;
        EE[k] = 0;
      }
    }
    /** energy held in capacitors and coils */
    stored() {
      let E = 0;
      for (const c of this.comps)
        if (c.type === "capacitor") E += 0.5 * c.props.C * c.S.y ** 2;
        else if (c.S.y !== undefined) E += 0.5 * c.props.L * c.S.y ** 2;
      return E + this.pairs((a, b) => a.y * b.y);
    }
    /** what a motor driver sends out of its first output */
    driven(c) {
      const V = this.V,
        [, , p, m, o1, o2] = c.n;
      return ((c.S.duty ?? 0) * (V[p] - V[m]) - V[o1] + V[o2]) / c.props.R;
    }
    /** current into every pin, for drawing charge along the wires */
    pinCurrents(c) {
      const S = c.S,
        n = c.n;
      if (c.type === "ground" || c.type === "label" || HEAT.has(c.type))
        return [0];
      if (!n.length) return [];
      if (c.type === "spike") return [-(c.S.I ?? 0)];
      if (DEV[c.type])
        return n.map((net, k) => {
          if (k < c.ins) return this.V[net] * 1e-6;
          const o = S.out[k - c.ins];
          return o === LETGO ? 0 : (this.V[net] - VDD * (o ?? 0)) / ROUT;
        });
      if (c.type === "driver") {
        const i = this.driven(c),
          j = i * (S.duty ?? 0);
        return [0, 0, j, -j, -i, i];
      }
      if (c.type === "npn")
        return [S.ib ?? 0, S.ic ?? 0, -(S.ib ?? 0) - (S.ic ?? 0)];
      if (c.type === "nmos") return [0, S.ic ?? 0, -(S.ic ?? 0)];
      if (c.type === "relay") {
        const a = (S.on ? 1e3 : 1e-9) * this.v(c, 2, 3),
          b = (S.on ? 1e-9 : 1e3) * this.v(c, 2, 4);
        return [S.y, -S.y, a + b, -a, -b];
      }
      const i = this.current(c);
      if (c.type === "pump") return [i, -i, 0, 0];
      if (c.type === "gascyl") {
        const j = (S.shut === false ? 1e-9 : 1e3) * this.v(c, 2, 3);
        return [i, -i, j, -j];
      }
      return [i, -i];
    }
  }
  return {
    SPINS,
    inertia,
    modern,
    PARTS,
    LOGIC,
    DEV,
    HEAT,
    strips,
    Board,
    fresh,
    wind,
    Sparse,
    work,
    pinsOf,
    namesOf,
    chipPorts,
    looksLike,
    VDD,
  };
})();
if (typeof module !== "undefined") module.exports = Circuit;
