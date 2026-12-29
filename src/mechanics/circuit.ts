/**
 * Circuits with real wires, solved by Kirchhoff's laws.
 *
 * Ideal wires join pins into nets; the unknowns are the nets' voltages, and the equations say that no
 * current is lost at any net. Every branch is written as i = g·v + s, so sources and coils need no
 * unknowns of their own. Time goes by TR-BDF2 (Bank and others, 1985): second order, and stable however
 * fast a part is. Each step tells how much it left out; one that left out too much is made again in
 * halves. Diodes and transistors are solved by Newton's method.
 *
 * Nets that nothing joins cannot disturb each other, so each such island has a matrix of its own.
 *
 * The method is the mock-up's (docs/mockups/mechanics-builder/circuit-core.js), where it was measured.
 */

/** the first stage ends at this share of a step */
const GAMMA = 2 - Math.SQRT2;
const D = GAMMA / 2;
/** the method's weights for an integral over a step: B0, B0 and D */
const B0 = Math.SQRT2 / 4;
/** its error, by the third slope */
const LEFT = (3 * GAMMA * GAMMA - 4 * GAMMA + 2) / (6 * (2 - GAMMA));
/** what one step may leave out, as a share of the whole: about 120 steps a swing */
const ERR = 5e-6;
/** a step is halved this often at the most, and this often at least right after something switched */
const FINEST = 12;
const AFTER_SWITCH = 7;
/** kT/e at 300 K, V */
const VT = 0.025852;
/** the room, and a lamp's filament at its rating, K */
const ROOM = 300;
const HOT = 2700;
/** siemens of a closed contact, of an open one, and of a meter for each kind */
const CLOSED = 1e3;
const OPEN = 1e-12;
/** a gap of 1 mm breaks down here, V; an arc holds this many volts until it carries less than 50 mA */
const BREAKS = 3000;
const ARC = 25;
const DIES = 0.05;

export type CompType =
  | "battery"
  | "ac"
  | "resistor"
  | "lamp"
  | "fuse"
  | "capacitor"
  | "inductor"
  | "switch"
  | "button"
  | "relay"
  | "diode"
  | "led"
  | "npn"
  | "nmos"
  | "ammeter"
  | "voltmeter"
  | "motor"
  | "earth"
  | "joint";
/** a pin of a part: its id and which one */
export type Pin = readonly [id: string, pin: number];
export interface Comp {
  id: string;
  type: CompType;
  props: Record<string, number>;
  /** switch, button: whether it is closed at the start */
  closed?: boolean;
}
export interface Wire {
  id: string;
  a: Pin;
  b: Pin;
}
interface CompSpec {
  name: string;
  /** where its pins are, in steps of the grid, before it is turned */
  pins: readonly (readonly [number, number])[];
  /** the letter it goes by on the page: R₁, C₂ */
  letter: string;
  props: Record<
    string,
    { label: string; unit: string; def: number; min?: number }
  >;
}
const num = (label: string, unit: string, def: number, min = 0) => ({
  label,
  unit,
  def,
  min,
});
const TWO = [
  [-2, 0],
  [2, 0],
] as const;
const THREE = [
  [-2, 0],
  [0, 2],
  [0, -2],
] as const;

export const COMPS: Record<CompType, CompSpec> = {
  battery: {
    name: "Battery",
    pins: TWO,
    letter: "ε",
    props: {
      eps: num("voltage", "V", 9, -1e6),
      r: num("internal resistance", "Ω", 0.2, 1e-3),
    },
  },
  ac: {
    name: "AC source",
    pins: TWO,
    letter: "ε",
    props: {
      eps: num("peak voltage", "V", 9),
      f: num("frequency", "Hz", 1),
      r: num("internal resistance", "Ω", 0.2, 1e-3),
    },
  },
  resistor: {
    name: "Resistor",
    pins: TWO,
    letter: "R",
    props: { R: num("resistance", "Ω", 10, 1e-3) },
  },
  lamp: {
    name: "Lamp",
    pins: TWO,
    letter: "H",
    props: {
      P: num("rated power", "W", 5, 1e-3),
      V: num("rated voltage", "V", 9, 0.01),
    },
  },
  fuse: {
    name: "Fuse",
    pins: TWO,
    letter: "F",
    props: { I: num("rated current", "A", 2, 1e-6) },
  },
  capacitor: {
    name: "Capacitor",
    pins: TWO,
    letter: "C",
    props: {
      C: num("capacitance", "F", 0.05, 1e-12),
      v0: num("starting voltage", "V", 0, -1e6),
    },
  },
  inductor: {
    name: "Coil",
    pins: TWO,
    letter: "L",
    props: {
      L: num("inductance", "H", 1, 1e-9),
      r: num("wire resistance", "Ω", 0.1),
    },
  },
  switch: { name: "Switch", pins: TWO, letter: "S", props: {} },
  button: { name: "Push button", pins: TWO, letter: "S", props: {} },
  relay: {
    name: "Relay",
    // its coil, then the arm, where the arm rests on when pulled, and where it rests otherwise
    pins: [
      [-2, 1],
      [-2, -1],
      [2, 0],
      [2, 1],
      [2, -1],
    ],
    letter: "K",
    props: {
      R: num("coil resistance", "Ω", 50, 1e-3),
      L: num("coil inductance", "H", 0.5, 1e-9),
      on: num("pulls in at", "A", 0.05, 1e-9),
      off: num("lets go at", "A", 0.02),
    },
  },
  diode: {
    name: "Diode",
    pins: TWO,
    letter: "D",
    props: {
      Is: num("saturation current", "A", 1e-12, 1e-30),
      n: num("ideality", "", 1, 0.5),
    },
  },
  led: {
    name: "LED",
    pins: TWO,
    letter: "D",
    props: {
      nm: num("wavelength", "nm", 625, 200),
      I: num("rated current", "A", 0.02, 1e-6),
    },
  },
  npn: {
    name: "NPN transistor",
    pins: THREE,
    letter: "Q",
    props: {
      beta: num("current gain", "", 150, 1),
      Is: num("saturation current", "A", 1e-14, 1e-30),
    },
  },
  nmos: {
    name: "MOSFET",
    pins: THREE,
    letter: "Q",
    props: {
      Vt: num("threshold", "V", 2, -100),
      k: num("strength", "A/V²", 0.5, 1e-9),
    },
  },
  ammeter: { name: "Ammeter", pins: TWO, letter: "A", props: {} },
  voltmeter: { name: "Voltmeter", pins: TWO, letter: "V", props: {} },
  motor: {
    name: "Motor",
    pins: TWO,
    letter: "M",
    props: {
      K: num("motor constant K", "N·m/A", 0.3),
      R: num("winding resistance", "Ω", 1, 1e-3),
      L: num("winding inductance", "H", 0.01, 1e-9),
      ratio: num("turns per turn of what it drives", "", 1, -1e4),
      mf: num("rotor and flywheel: mass", "kg", 0.5, 1e-6),
      rf: num("rotor and flywheel: radius", "m", 0.1, 1e-4),
      b: num("bearing friction", "N·m·s", 0.0005),
    },
  },
  earth: { name: "Earth", pins: [[0, 1]], letter: "", props: {} },
  joint: { name: "Joint", pins: [[0, 0]], letter: "", props: {} },
};
export const isCompType = (type: string): type is CompType =>
  Object.prototype.hasOwnProperty.call(COMPS, type);
/** a disk's inertia about its axle, ½mr² */
export const rotorInertia = ({ props }: Comp) => (props.mf * props.rf ** 2) / 2;

// ---------------------------------------------------------------- the matrix of an island
/** a multiplier beyond this: worked again with its rows swapped. A passive circuit has none above 1 */
const LARGEST = 1e3;
/**
 * A pivot is what a net has to earth, plus what it has to the nets that are left. Added up so, and not
 * subtracted from the diagonal, it keeps all its digits however unlike the resistances are (Grassmann,
 * Taksar and Heyman 1985). That holds while no part steers another; a row where one does takes the usual
 * difference. Where a multiplier grows large the matrix is worked again with rows swapped.
 */
class Matrix {
  readonly a: Float64Array;
  /** what each net has to earth: its row's sum */
  readonly s: Float64Array;
  private readonly lu: Float64Array;
  private readonly sum: Float64Array;
  private readonly swap: Int32Array;
  private swapped = false;
  constructor(readonly n: number) {
    this.a = new Float64Array(n * n);
    this.lu = new Float64Array(n * n);
    this.s = new Float64Array(n);
    this.sum = new Float64Array(n);
    this.swap = new Int32Array(n);
  }
  clear() {
    this.a.fill(0);
    this.s.fill(0);
  }
  /** false where there is no answer */
  factor(): boolean {
    this.swapped = !this.plainly();
    return !this.swapped || this.swapping();
  }
  private plainly() {
    const { n, a, lu, s, sum } = this;
    lu.set(a);
    sum.set(s);
    for (let i = 0; i < n; i++) {
      const at = i * n;
      for (let k = 0; k < i; k++) {
        if (!lu[at + k]) continue;
        const f = (lu[at + k] /= lu[k * n + k]);
        if (!(Math.abs(f) <= LARGEST)) return false;
        for (let j = k + 1; j < n; j++) lu[at + j] -= f * lu[k * n + j];
        sum[i] -= f * sum[k];
      }
      let plain = sum[i] >= 0;
      let pivot = sum[i];
      for (let j = i + 1; j < n; j++) {
        if (lu[at + j] > 0) plain = false;
        pivot -= lu[at + j];
      }
      if (plain) lu[at + i] = pivot;
      if (!(Math.abs(lu[at + i]) > 1e-300)) return false;
    }
    return true;
  }
  private swapping() {
    const { n, a, lu, swap } = this;
    lu.set(a);
    for (let k = 0; k < n; k++) {
      let r = k;
      for (let i = k + 1; i < n; i++)
        if (Math.abs(lu[i * n + k]) > Math.abs(lu[r * n + k])) r = i;
      swap[k] = r;
      if (r !== k)
        for (let j = 0; j < n; j++) {
          const t = lu[k * n + j];
          lu[k * n + j] = lu[r * n + j];
          lu[r * n + j] = t;
        }
      const d = lu[k * n + k];
      if (!(Math.abs(d) > 1e-300)) return false;
      for (let i = k + 1; i < n; i++) {
        const f = (lu[i * n + k] /= d);
        if (f)
          for (let j = k + 1; j < n; j++) lu[i * n + j] -= f * lu[k * n + j];
      }
    }
    return true;
  }
  solve(x: Float64Array) {
    const { n, lu, swap } = this;
    if (this.swapped)
      for (let k = 0; k < n; k++) {
        const t = x[k];
        x[k] = x[swap[k]];
        x[swap[k]] = t;
      }
    for (let i = 1; i < n; i++)
      for (let j = 0; j < i; j++) x[i] -= lu[i * n + j] * x[j];
    for (let i = n - 1; i >= 0; i--) {
      for (let j = i + 1; j < n; j++) x[i] -= lu[i * n + j] * x[j];
      x[i] /= lu[i * n + i];
    }
  }
}

// ---------------------------------------------------------------- junctions
const expo = (x: number) => (x > 80 ? Math.exp(80) * (x - 79) : Math.exp(x));
/** keeps Newton from overshooting an exponential, as SPICE does */
function soft(v: number, old: number, nvt: number, Is: number) {
  const vc = nvt * Math.log(nvt / (Math.SQRT2 * Is));
  if (!(v > vc) || Math.abs(v - old) <= 2 * nvt) return v;
  return old > 0
    ? old + nvt * Math.log(Math.max(1e-3, 1 + (v - old) / nvt))
    : nvt * Math.log(Math.max(v / nvt, 1.0001));
}
/** SPICE's DEVfetlim: a gate's step is small near the threshold, larger away from it */
function fetGate(v: number, old: number, Vt: number) {
  const hi = Math.abs(2 * (old - Vt)) + 2;
  const lo = hi / 2 + 2;
  const far = Vt + 3.5;
  const d = v - old;
  if (old >= Vt) {
    if (old >= far) {
      if (d > 0) return Math.min(v, old + hi);
      return v >= far ? Math.max(v, old - lo) : Math.max(v, Vt + 2);
    }
    return d <= 0 ? Math.max(v, Vt - 0.5) : Math.min(v, Vt + 4);
  }
  if (d <= 0) return Math.max(v, old - hi);
  return v <= Vt + 0.5 ? Math.min(v, old + lo) : Vt + 0.5;
}
/** SPICE's DEVlimvds, for the drain */
function fetDrain(v: number, old: number) {
  if (old >= 3.5) {
    if (v > old) return Math.min(v, 3 * old + 2);
    return v < 3.5 ? Math.max(v, 2) : v;
  }
  return v > old ? Math.min(v, 4) : Math.max(v, -0.5);
}

// ---------------------------------------------------------------- what each part remembers
/** what a motor's shaft does while the electricity takes its step: J ω̇ = K i + T − b ω */
export interface Shaft {
  J: number;
  T: number;
  b: number;
}
/** a part on the board, and what it remembers. Voltages in V, currents in A */
export class Element {
  /** the nets of its pins; 0 is earth */
  n: number[] = [];
  /** capacitor: its voltage. coil, relay, motor: its current. And how fast that changes */
  y = 0;
  f = 0;
  /** motor: how fast it turns, rad/s, and how far it has */
  om = 0;
  turned = 0;
  /** motor: another shaft than its own flywheel, for as long as it drives something */
  shaft: Shaft | null = null;
  /** its mean current over the last step */
  mean = 0;
  closed: boolean;
  /** lamp: its filament, K, and the light and warmth it sheds, W */
  T = ROOM;
  glow = 0;
  /** fuse */
  hot = 0;
  blown = false;
  /** an open contact that a coil's current jumps across */
  arc = false;
  carries = 0;
  high = 0;
  /** diode, transistors: the current that was solved, from its first pin */
  i = 0;
  base = 0;
  /** where Newton's method stands: junction voltages */
  u = 0;
  u2 = 0;

  // within a step
  y0 = 0;
  ym = 0;
  fm = 0;
  yn = 0;
  fn = 0;
  w0 = 0;
  wm = 0;
  wn = 0;
  sum = 0;
  /** the most it has held lately: what a step leaves out is told as a share of this */
  top = 0;
  readonly holds: boolean;
  readonly isMotor: boolean;
  constructor(readonly c: Comp) {
    this.isMotor = c.type === "motor";
    this.holds =
      this.isMotor || ["capacitor", "inductor", "relay"].includes(c.type);
    this.closed = c.closed ?? false;
    if (c.type === "capacitor") this.y = c.props.v0;
  }
  /** goes on from what the same part was, where it was one before */
  carryOn(was: Element) {
    for (const key of [
      ...(["y", "f", "om", "turned", "T", "glow", "hot", "carries"] as const),
      ...(["i", "base", "u", "u2", "top", "mean"] as const),
    ])
      this[key] = was[key];
    this.closed = was.closed;
    this.blown = was.blown;
    this.arc = was.arc;
  }
}

interface Island {
  nets: number[];
  parts: Element[];
  M: Matrix;
  x: Float64Array;
  /** whether it has parts that Newton's method is for */
  live: boolean;
  /** the matrix is that of another step, or of other resistances */
  dirty: boolean;
  dh: number;
  ready: boolean;
}
/** the pairs of nets between which a part lets current through */
const ways = ({ c, n }: Element): [number, number][] => {
  if (c.type === "relay")
    return [
      [n[0], n[1]],
      [n[2], n[3]],
      [n[2], n[4]],
    ];
  if (n.length === 3)
    return [
      [n[0], n[2]],
      [n[1], n[2]],
      [n[0], n[1]],
    ];
  return n.length === 2 ? [[n[0], n[1]]] : [];
};
const LIVE: ReadonlySet<CompType> = new Set(["diode", "led", "npn", "nmos"]);
const SOURCES: ReadonlySet<CompType> = new Set(["battery", "ac"]);

/** joins things by number: find gives the same for all that are joined */
export function joiner(n: number) {
  const up = Array.from({ length: n }, (_, i) => i);
  const find = (i: number) => {
    while (up[i] !== i) i = up[i] = up[up[i]];
    return i;
  };
  return { find, join: (a: number, b: number) => (up[find(a)] = find(b)) };
}

export class Board {
  readonly parts: Element[];
  readonly byId: ReadonlyMap<string, Element>;
  /** the voltage of every net; net 0 is earth */
  V!: Float64Array;
  t = 0;
  /** J that the sources gave, and J that became heat and light */
  given = 0;
  heat = 0;
  /** how often the step is halved now, and the most it has been in the last step */
  level = AFTER_SWITCH;
  /** a swing here is quicker than it can be followed */
  behind = false;
  private calm = 0;
  private jump = true;
  private islands: Island[] = [];
  /** in which island a net is, and at which place in it; −1: held at 0 V */
  private home!: Int32Array;
  private place!: Int32Array;
  private readonly held: Element[];
  private readonly warm: Element[];
  private readonly contacts: Element[];
  private settled = true;
  /** the powers [from the sources, into heat] where the last step ended */
  private P: [number, number] = [0, 0];

  constructor(comps: readonly Comp[], wires: readonly Wire[], before?: Board) {
    this.parts = comps.map((c) => new Element(c));
    this.byId = new Map(this.parts.map((e) => [e.c.id, e]));
    for (const e of this.parts) {
      const was = before?.byId.get(e.c.id);
      if (was) e.carryOn(was);
    }
    if (before) {
      this.t = before.t;
      this.given = before.given;
      this.heat = before.heat;
    }
    this.held = this.parts.filter((e) => e.holds);
    this.warm = this.parts.filter((e) => e.c.type === "lamp");
    this.contacts = this.parts.filter((e) =>
      ["switch", "button", "fuse", "relay"].includes(e.c.type)
    );
    this.wire(wires);
  }
  get empty() {
    return !this.parts.some((e) => e.n.length > 1);
  }

  /** nets from wires, and islands from what joins the nets */
  private wire(wires: readonly Wire[]) {
    const first = new Map<string, number>();
    let count = 0;
    for (const { c } of this.parts) {
      first.set(c.id, count);
      count += COMPS[c.type].pins.length;
    }
    const { find, join } = joiner(count);
    const at = ([id, k]: Pin) => first.get(id)! + k;
    for (const { a, b } of wires)
      if (first.has(a[0]) && first.has(b[0])) join(at(a), at(b));
    // all symbols of earth are one net, number 0
    const names = new Map<number, number>();
    for (const { c } of this.parts)
      if (c.type === "earth") names.set(find(at([c.id, 0])), 0);
    let next = 1;
    for (const e of this.parts)
      e.n = COMPS[e.c.type].pins.map((_, k) => {
        const r = find(at([e.c.id, k]));
        if (!names.has(r)) names.set(r, next++);
        return names.get(r)!;
      });
    this.V = new Float64Array(next);
    const near = joiner(next);
    const earthed = new Set<number>();
    for (const e of this.parts)
      for (const [a, b] of ways(e)) if (a && b) near.join(a, b);
    for (const e of this.parts)
      for (const [a, b] of ways(e)) if (!a !== !b) earthed.add(near.find(a || b)); // prettier-ignore
    // without an earth, the − of a source is called zero volts, as on paper
    const zero = new Map<number, number>();
    for (const { c, n } of this.parts)
      if (SOURCES.has(c.type) && n[1]) {
        const r = near.find(n[1]);
        if (!zero.has(r)) zero.set(r, n[1]);
      }
    const isles = new Map<number, number[]>();
    this.home = new Int32Array(next).fill(-1);
    this.place = new Int32Array(next).fill(-1);
    for (let i = 1; i < next; i++) {
      const r = near.find(i);
      if (!earthed.has(r)) {
        if (!zero.has(r)) zero.set(r, i);
        if (zero.get(r) === i) continue;
      }
      if (!isles.has(r)) isles.set(r, []);
      isles.get(r)!.push(i);
    }
    this.islands = [...isles.values()].map((nets, k) => {
      nets.forEach((net, i) => {
        this.home[net] = k;
        this.place[net] = i;
      });
      const parts = this.parts.filter(
        (e) => e.n.length > 1 && e.n.some((net) => this.home[net] === k)
      );
      return {
        nets,
        parts,
        M: new Matrix(nets.length),
        x: new Float64Array(nets.length),
        live: parts.some((e) => LIVE.has(e.c.type)),
        dirty: true,
        dh: 0,
        ready: false,
      };
    });
  }

  // ---------------------------------------------------------------- reading it
  /** the voltage from one pin of a part to another */
  v({ n }: Element, a = 0, b = 1) {
    return this.V[n[a]] - this.V[n[b]];
  }
  emf({ c }: Element, t = this.t) {
    const { eps, f } = c.props;
    return c.type === "ac" ? eps * Math.sin(2 * Math.PI * f * t) : eps;
  }
  /** the current through a part, from its first pin to its second */
  current(e: Element) {
    const { c } = e;
    switch (c.type) {
      case "battery":
      case "ac":
        return (this.v(e) - this.emf(e)) / c.props.r;
      case "capacitor":
        return c.props.C * e.f;
      case "inductor":
      case "relay":
      case "motor":
        return e.y;
      case "diode":
      case "led":
        return e.i;
      case "npn":
      case "nmos":
        return e.i;
      default:
        return e.n.length === 2 ? this.conducts(e) * this.v(e) : 0;
    }
  }
  /** the current into every pin */
  into(e: Element): number[] {
    const { c } = e;
    if (e.n.length < 2) return [0];
    if (c.type === "npn" || c.type === "nmos")
      return [e.base, e.i, -e.base - e.i];
    if (c.type === "relay") {
      const [a, b] = this.arms(e).map((g, k) => g * this.v(e, 2, 3 + k));
      return [e.y, -e.y, a + b, -a, -b];
    }
    const i = this.current(e);
    return [i, -i];
  }
  /** what a motor's shaft takes now, N·m */
  torque(e: Element) {
    return e.c.props.K * e.y;
  }
  /** J held in capacitors, coils and flywheels of their own */
  get stored() {
    let E = 0;
    for (const e of this.held) {
      E += 0.5 * worth(e) * e.y ** 2;
      if (e.isMotor && !e.shaft) E += 0.5 * rotorInertia(e.c) * e.om ** 2;
    }
    return E;
  }
  /** nets that are zero volts by themselves: earth, and one of each circuit without it */
  isZero(net: number) {
    return this.home[net] === -1;
  }
  conductance(e: Element) {
    return this.conducts(e);
  }
  /** siemens of a part that is only a resistance */
  private conducts(e: Element) {
    const { type, props } = e.c;
    switch (type) {
      case "resistor":
        return 1 / props.R;
      case "lamp":
        return 1 / this.filament(e);
      case "fuse":
        return e.blown ? this.gap(e) : 100;
      case "ammeter":
        return CLOSED;
      case "voltmeter":
        return 1e-7;
      case "switch":
      case "button":
        return e.closed ? CLOSED : this.gap(e);
      default:
        return 0;
    }
  }
  private gap(e: Element) {
    return e.arc ? e.carries / ARC : OPEN;
  }
  /** tungsten: R ∝ T^1.2, and the rated point is at 2700 K */
  private filament({ c, T }: Element) {
    return (c.props.V ** 2 / c.props.P) * (T / HOT) ** 1.2;
  }
  private isOpen(e: Element) {
    if (e.c.type === "relay") return false;
    return e.c.type === "fuse" ? e.blown : !e.closed;
  }
  /** siemens from a relay's arm to where it is pulled, and to where it rests */
  private arms(e: Element): [number, number] {
    return e.closed ? [CLOSED, OPEN] : [OPEN, CLOSED];
  }

  // ---------------------------------------------------------------- by hand
  /** a switch or a button is pressed */
  press(id: string, closed: boolean) {
    const e = this.byId.get(id);
    if (!e || e.closed === closed) return;
    e.closed = closed;
    e.arc = false;
    this.changed();
  }
  /** something switched: the slopes from before no longer hold */
  changed() {
    this.jump = true;
  }

  // ---------------------------------------------------------------- time
  /** Moves everything on by h. Each motor's mean current over it is in `mean` */
  step(h: number) {
    if (!(h > 0)) return;
    for (const e of this.held) e.sum = 0;
    // a source needs its steps too, also where nothing is held that would show an error
    let least = 0;
    for (const { c } of this.parts)
      if (c.type === "ac" && c.props.f > 0)
        least = Math.max(least, Math.ceil(Math.log2(24 * c.props.f * h)));
    least = Math.min(FINEST, least);
    this.behind = false;
    // where it is in the step, counted in the finest pieces there are
    const whole = 2 ** FINEST;
    for (let at = 0; at < whole; ) {
      this.level = Math.max(this.level, least);
      if (this.jump) this.level = Math.max(this.level, AFTER_SWITCH);
      const piece = 2 ** (FINEST - this.level);
      const d = (h * piece) / whole;
      const first = this.jump;
      const off = this.attempt(d, first) / ERR;
      if (off > 8 && this.level < FINEST) {
        this.level = Math.min(
          FINEST,
          this.level + Math.max(1, Math.round(Math.log2(off) / 3))
        );
        continue;
      }
      if (off > 8) this.behind = true;
      this.accept(d, first, off > 8);
      at += piece;
      // the error goes as the cube of the step: one twice as long leaves out eight times as much
      this.calm = off < 1 / 16 ? this.calm + 1 : 0;
      if (this.calm > 3 && this.level > least && at % (2 * piece) === 0) {
        this.level--;
        this.calm = 2;
      }
    }
    for (const e of this.held) e.mean = e.sum / h;
  }
  private shaftOf(e: Element): Shaft {
    return e.shaft ?? { J: rotorInertia(e.c), T: 0, b: e.c.props.b };
  }
  /** one step tried, and what it left out, as a share of the whole. Nothing is changed for good */
  private attempt(h: number, first: boolean): number {
    const { held } = this;
    this.settled = true;
    if (this.warm.length || first) for (const I of this.islands) I.dirty = true;
    if (first) {
      // no slopes yet: the first step is Euler's, backwards
      for (const e of held) {
        e.y0 = e.y;
        e.w0 = e.om;
      }
      this.stage(h, this.t + h);
      // a coil's current cannot stop at once: the gap that just opened breaks down
      let sparks = false;
      for (const e of this.contacts)
        if (
          this.isOpen(e) &&
          !e.arc &&
          e.carries > DIES &&
          Math.abs(this.v(e)) > BREAKS
        )
          // prettier-ignore
          e.arc = sparks = true;
      if (sparks) {
        this.settled = true;
        for (const I of this.islands) I.dirty = true;
        this.stage(h, this.t + h);
      }
      return this.settled ? 0 : Infinity;
    }
    const d = D * h;
    for (const e of held) {
      e.y0 = e.y + d * e.f;
      if (!e.isMotor) continue;
      const { J, T, b } = this.shaftOf(e);
      e.w0 = e.om + (d * (e.c.props.K * e.y + T - b * e.om)) / J;
    }
    this.stage(d, this.t + GAMMA * h);
    this.middle = this.power(this.t + GAMMA * h);
    const k1 = 1 / (GAMMA * (2 - GAMMA));
    const k0 = k1 * (1 - GAMMA) ** 2;
    for (const e of held) {
      e.ym = e.yn;
      e.fm = e.fn;
      e.wm = e.wn;
      e.y0 = k1 * e.yn - k0 * e.y;
      e.w0 = k1 * e.wn - k0 * e.om;
    }
    this.stage(d, this.t + h);
    if (!this.settled) return Infinity;
    let most = 0;
    for (const e of held) {
      const least = e.c.type === "capacitor" ? 1e-3 : 1e-6;
      const size = Math.max(Math.abs(e.yn), Math.abs(e.y), e.top, least);
      const bend =
        e.f / GAMMA - e.fm / (GAMMA * (1 - GAMMA)) + e.fn / (1 - GAMMA);
      most = Math.max(most, (LEFT * h * Math.abs(bend)) / size);
    }
    return most;
  }
  private middle: [number, number] = [0, 0];
  private accept(h: number, first: boolean, rough: boolean) {
    this.t += h;
    // a rush quicker than the step (a capacitor switched onto another) still leaves its heat: what
    // capacitors and coils gave shows it, and the powers at the end do not
    let rush = 0;
    if (first || rough)
      for (const e of this.held) {
        const E = worth(e);
        rush -= (E * (e.yn ** 2 - e.y ** 2)) / 2;
        rush += first
          ? E * h * e.yn * e.fn
          : E * h * (B0 * (e.y * e.f + e.ym * e.fm) + D * e.yn * e.fn);
        if (first && e.isMotor && !e.shaft)
          rush += (rotorInertia(e.c) * (e.wn - e.om) ** 2) / 2;
      }
    for (const e of this.held) {
      e.sum += h * (first ? e.yn : B0 * (e.y + e.ym) + D * e.yn);
      e.turned += h * (first ? e.wn : B0 * (e.om + e.wm) + D * e.wn);
      e.top = Math.max(Math.abs(e.yn), e.top * (1 - Math.min(1, h)));
      e.y = e.yn;
      e.f = e.fn;
      e.om = e.wn;
    }
    // energy goes by the method's own weights
    const end = this.power(this.t);
    const add = (k: 0 | 1) =>
      h * (first ? end[k] : B0 * (this.P[k] + this.middle[k]) + D * end[k]);
    this.given += add(0);
    this.heat += add(1) + rush;
    this.jump = false;
    if (first) for (const I of this.islands) I.dirty = true;
    this.after(h);
    // as it was solved: a filament that has warmed since would not fit these voltages
    this.P = end;
  }
  /** one implicit stage: y = y₀ + dh·f(y) for all that hold something */
  private stage(dh: number, t: number) {
    for (const I of this.islands) if (!this.solve(I, dh, t)) this.settled = false; // prettier-ignore
    for (const e of this.held) {
      const { props, type } = e.c;
      if (type === "capacitor") e.yn = this.v(e);
      else {
        const [w0, s] = this.turns(e, dh);
        const K = e.isMotor ? props.K : 0;
        const R = (props.R ?? props.r) + K * K * s;
        e.yn =
          (e.y0 + (dh * (this.v(e) - K * w0)) / props.L) /
          (1 + (dh * R) / props.L);
        e.wn = w0 + s * K * e.yn;
      }
      e.fn = (e.yn - e.y0) / dh;
    }
  }
  /** a motor's speed as ω₀ + s·Ki at the end of a stage: its shaft answers within the step */
  private turns(e: Element, dh: number): [number, number] {
    if (!e.isMotor) return [0, 0];
    const { J, T, b } = this.shaftOf(e);
    const s = dh / (J + dh * b);
    return [s * ((J * e.w0) / dh + T), s];
  }

  private solve(I: Island, dh: number, t: number): boolean {
    const { nets, M, x } = I;
    const { V, home, place } = this;
    const k = home[nets[0]];
    const n = nets.length;
    let mats = true;
    /** a branch from net a to net b that carries g(Va − Vb) + s */
    const G = (a: number, b: number, g: number, s: number) => {
      const i = home[a] === k ? place[a] : -1;
      const j = home[b] === k ? place[b] : -1;
      if (i === j) return;
      if (mats) {
        if (i >= 0) M.a[i * n + i] += g;
        if (j >= 0) M.a[j * n + j] += g;
        if (i >= 0 && j >= 0) {
          M.a[i * n + j] -= g;
          M.a[j * n + i] -= g;
        } else M.s[i >= 0 ? i : j] += g;
      }
      if (i >= 0) x[i] -= s;
      if (j >= 0) x[j] += s;
    };
    /** a current g(Vc − Vd) from net a to net b */
    const steer = (a: number, b: number, c: number, d: number, g: number) => {
      if (!mats) return;
      for (const [r, way] of [
        [a, 1],
        [b, -1],
      ]) {
        if (home[r] !== k) continue;
        const i = place[r];
        for (const [from, sign] of [
          [c, way],
          [d, -way],
        ])
          if (home[from] === k) {
            M.a[i * n + place[from]] += sign * g;
            M.s[i] += sign * g;
          }
      }
    };
    for (let tries = 0; tries < 60; tries++) {
      // a try squares what is left of the error: one that has not come to rest after a few only
      // shakes in the last figures
      const near = tries < 6 ? 1e-9 : 1e-7;
      x.fill(0);
      mats = I.dirty || I.live || I.dh !== dh;
      if (mats) M.clear();
      let still = true;
      for (const e of I.parts) {
        const { type, props } = e.c;
        const [a, b, c] = e.n;
        switch (type) {
          case "battery":
          case "ac":
            G(a, b, 1 / props.r, -this.emf(e, t) / props.r);
            break;
          case "capacitor":
            G(a, b, props.C / dh, (-props.C / dh) * e.y0);
            break;
          case "relay":
          case "inductor":
          case "motor": {
            const [w0, s] = this.turns(e, dh);
            const K = e.isMotor ? props.K : 0;
            const { L } = props;
            const u = 1 + (dh * ((props.R ?? props.r) + K * K * s)) / L;
            G(a, b, dh / L / u, (e.y0 - (dh * K * w0) / L) / u);
            if (type === "relay")
              this.arms(e).forEach((g, i) => G(c, e.n[3 + i], g, 0));
            break;
          }
          case "diode":
          case "led": {
            const { nvt, Is, rs } = junction(e.c);
            const v = V[a] - V[b];
            // the junction's own voltage u, with rₛ·i + u = v
            let { u } = e;
            for (let j = 0; j < 40; j++) {
              const ex = expo(u / nvt);
              const f = u + rs * Is * (ex - 1) - v;
              const next = soft(u - f / (1 + (rs * Is * ex) / nvt), u, nvt, Is);
              const moved = Math.abs(next - u);
              u = next;
              if (moved < 1e-13) break;
            }
            const ex = expo(u / nvt);
            const gd = (Is * ex) / nvt + 1e-12;
            const g = gd / (1 + rs * gd);
            if (Math.abs(u - e.u) > near) still = false;
            e.u = u;
            e.i = Is * (ex - 1) + 1e-12 * u;
            G(a, b, g, e.i - g * v);
            break;
          }
          case "npn": {
            // Ebers and Moll, transport form. a: base, b: collector, c: emitter
            const { beta, Is } = props;
            const be = soft(V[a] - V[c], e.u, VT, Is);
            const bc = soft(V[a] - V[b], e.u2, VT, Is);
            if (Math.abs(be - e.u) > near || Math.abs(bc - e.u2) > near)
              still = false;
            e.u = be;
            e.u2 = bc;
            const f = expo(be / VT);
            const r = expo(bc / VT);
            const gf = (Is * f) / VT;
            const gr = (Is * r) / VT;
            const i1 = (Is * (f - 1)) / beta;
            const i2 = Is * (r - 1);
            const over = Is * (f - r);
            G(a, c, gf / beta + 1e-12, i1 - (gf / beta) * be);
            G(a, b, gr + 1e-12, i2 - gr * bc);
            steer(b, c, a, c, gf);
            steer(b, c, a, b, -gr);
            G(b, c, 0, over - gf * be + gr * bc);
            e.i = over - i2;
            e.base = i1 + i2;
            break;
          }
          case "nmos": {
            // a: gate, b: drain, c: source
            const { Vt, k: strong } = props;
            const g1 = V[a] - V[c];
            const d1 = V[b] - V[c];
            let gs: number;
            let ds: number;
            if (e.u2 >= 0) {
              gs = fetGate(g1, e.u, Vt);
              ds = fetDrain(gs - (g1 - d1), e.u2);
            } else {
              const gd = fetGate(g1 - d1, e.u - e.u2, Vt);
              ds = -fetDrain(gd - g1, -e.u2);
              gs = gd + ds;
            }
            if (Math.abs(gs - g1) + Math.abs(ds - d1) > near) still = false;
            e.u = gs;
            e.u2 = ds;
            // the lower end is the source
            const [dr, so] = ds >= 0 ? [b, c] : [c, b];
            const gate = ds >= 0 ? gs : gs - ds;
            const vg = gate - Vt;
            const vd = Math.abs(ds);
            let [i, gm, gd] = [0, 0, 1e-12];
            if (vg > 0 && vd < vg) {
              i = strong * (vg * vd - (vd * vd) / 2);
              gm = strong * vd;
              gd += strong * (vg - vd);
            } else if (vg > 0) {
              i = (strong * vg * vg) / 2;
              gm = strong * vg;
            }
            const now = dr === b ? i : -i;
            if (Math.abs(now - e.i) > 1e-10 + 1e-9 * Math.abs(i)) still = false;
            e.i = now;
            G(a, c, 1e-9, 0);
            steer(dr, so, a, so, gm);
            G(dr, so, gd, i - gm * gate - gd * vd);
            break;
          }
          default:
            G(a, b, this.conducts(e), 0);
        }
      }
      if (mats) {
        // a net that nothing holds: at zero, softly
        for (let i = 0; i < n; i++) {
          M.a[i * n + i] += 1e-15;
          M.s[i] += 1e-15;
        }
        I.ready = M.factor();
        I.dirty = false;
        I.dh = dh;
      }
      if (!I.ready) return false;
      M.solve(x);
      let move = 0;
      for (let i = 0; i < n; i++) {
        move = Math.max(move, Math.abs(x[i] - V[nets[i]]));
        V[nets[i]] = x[i];
      }
      if (!(move < Infinity)) return false;
      if (!I.live || (still && move < near)) return true;
    }
    return false;
  }

  /** [from the sources, into heat and light], W, with what was solved last */
  private power(t: number): [number, number] {
    let src = 0;
    let heat = 0;
    for (const e of this.parts) {
      if (e.n.length < 2) continue;
      const { type, props } = e.c;
      switch (type) {
        case "battery":
        case "ac": {
          const E = this.emf(e, t);
          const i = (this.v(e) - E) / props.r;
          src -= E * i;
          heat += props.r * i * i;
          break;
        }
        case "capacitor":
          break;
        case "inductor":
        case "relay":
        case "motor":
          heat += (props.R ?? props.r) * e.yn ** 2;
          if (e.isMotor && !e.shaft) heat += props.b * e.wn ** 2;
          if (type === "relay")
            this.arms(e).forEach((g, k) => (heat += g * this.v(e, 2, 3 + k) ** 2)); // prettier-ignore
          break;
        case "diode":
        case "led":
          heat += this.v(e) * e.i;
          break;
        case "npn":
        case "nmos":
          heat += e.i * this.v(e, 1, 2) + e.base * this.v(e, 0, 2);
          break;
        default:
          heat += this.conducts(e) * this.v(e) ** 2;
      }
    }
    return [src, heat];
  }

  /** what heat and contacts do after a step */
  private after(h: number) {
    for (const e of this.warm) {
      // it radiates as a hot body: P = Aσ(T⁴ − T₀⁴), A from its rating. A filament takes a tenth of
      // a second; implicit in T, so any step is stable
      const { P } = e.c.props;
      const A = P / (HOT ** 4 - ROOM ** 4);
      const W = this.v(e) ** 2 / this.filament(e);
      const k = h / (P * 5e-5);
      let { T } = e;
      for (let i = 0; i < 6; i++)
        T -=
          (T - e.T - k * (W - A * (T ** 4 - ROOM ** 4))) /
          (1 + 4 * k * A * T ** 3);
      e.T = Math.max(ROOM, Math.min(6000, T));
      e.glow = A * (e.T ** 4 - ROOM ** 4);
    }
    for (const e of this.contacts) {
      if (e.c.type === "relay") {
        const i = Math.abs(e.y);
        const on = e.closed ? i > e.c.props.off : i > e.c.props.on;
        if (on !== e.closed) {
          e.closed = on;
          this.changed();
        }
        continue;
      }
      const i = Math.abs(this.current(e));
      if (!this.isOpen(e)) e.carries = Math.max(DIES, i);
      if (e.c.type === "fuse" && !e.blown) {
        // the wire warms as i² and cools; it melts at twice its rating
        e.hot += h * 4 * ((i / e.c.props.I) ** 2 / 4 - e.hot);
        if (e.hot > 1) {
          e.blown = true;
          this.changed();
        }
        continue;
      }
      if (e.closed) continue;
      if (e.arc) {
        e.carries = Math.max(DIES, i);
        for (const I of this.islands) I.dirty = true;
        if (i > DIES) continue;
        e.arc = false;
        this.changed();
        continue;
      }
      // what an arc leaves in a coil is gone within a few steps; a supply of that voltage is not
      e.high = Math.abs(this.v(e)) > BREAKS ? e.high + 1 : 0;
      if (e.high < 20) continue;
      e.high = 0;
      e.arc = true;
      e.carries = DIES;
      this.changed();
    }
  }
}
/** what a square of its state is worth, in half joules: C for a volt, L for an ampere */
const worth = ({ c }: Element) =>
  c.type === "capacitor" ? c.props.C : c.props.L;
/** the junction of a diode or an LED: n·kT/e, its saturation current and the resistance behind it */
export function junction({ type, props }: Comp) {
  if (type === "diode") return { nvt: props.n * VT, Is: props.Is, rs: 0.02 };
  // an LED lights near the voltage of its photon, hc/eλ
  const nvt = 2 * VT;
  return {
    nvt,
    Is: props.I * Math.exp(-(1239.84 / props.nm - 0.15) / nvt),
    rs: 5,
  };
}
