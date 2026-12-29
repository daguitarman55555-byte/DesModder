/** Circuits as ink: the symbols of the textbooks, the wires, and the charge that goes through them. */
import { COMPS } from "../../mechanics";
import {
  STEP,
  namesOf,
  pinAt,
  placed,
  turnsWith,
  type Placed,
  type Point,
} from "./model";
import { waysOf, type Flow } from "./wiring";
import type { Simulation } from "./Simulation";

const LOW = "₀₁₂₃₄₅₆₇₈₉";
const low = (n: number) =>
  String(n).replace(/\d/g, (digit) => LOW[Number(digit)]);
const PREFIX: [number, string][] = [
  [1e6, "M"],
  [1e3, "k"],
  [1, ""],
  [1e-3, "m"],
  [1e-6, "µ"],
  [1e-9, "n"],
  [1e-12, "p"],
];
/** 0.002 A as 2 mA */
export function amount(x: number, unit: string, digits = 3): string {
  const size = Math.abs(x);
  if (!(size >= 1e-13)) return `0 ${unit}`;
  const rounded = Number(size.toPrecision(digits));
  const [by, name] =
    PREFIX.find(([p]) => rounded >= p) ?? PREFIX[PREFIX.length - 1];
  const shown = Number((rounded / by).toPrecision(digits));
  return `${x < 0 ? "−" : ""}${shown} ${name}${unit}`;
}
/** what stands beside a part besides its name */
function valueOf({ type, props: p }: Placed): string {
  switch (type) {
    case "battery":
      return amount(p.eps, "V");
    case "ac":
      return `${amount(p.eps, "V")}, ${amount(p.f, "Hz")}`;
    case "resistor":
      return amount(p.R, "Ω");
    case "lamp":
      return amount(p.P, "W");
    case "fuse":
      return amount(p.I, "A");
    case "capacitor":
      return amount(p.C, "F");
    case "inductor":
      return amount(p.L, "H");
    default:
      return "";
  }
}
/** the colour of light of this wavelength, nm */
function hue(nm: number): string {
  if (nm > 700 || nm < 380) return "150, 60, 90";
  const [r, g, b] =
    nm > 600
      ? [255, Math.max(0, 150 - 3 * (nm - 600)), 20]
      : nm > 565
        ? [255, 215 - 1.8 * (nm - 565), 0]
        : nm > 495
          ? [40 + 2.5 * Math.max(0, nm - 510), 205, 60]
          : [70 + 0.8 * Math.max(0, 440 - nm), 110, 255];
  return `${Math.round(r)}, ${Math.round(g)}, ${Math.round(b)}`;
}

/** what a symbol is drawn with: places in steps, as the part lies before it is turned */
interface Ink {
  line: (...xy: number[]) => void;
  ring: (r: number, x?: number, y?: number) => void;
  /** a filled disk of light round it, 0 to 1 */
  glow: (r: number, rgb: string, strength: number) => void;
}
interface State {
  closed: boolean;
  blown: boolean;
  arc: boolean;
  glow: number;
  light: number;
  angle: number;
}
const leads = (ink: Ink, a: number) => {
  ink.line(-2, 0, -a, 0);
  ink.line(a, 0, 2, 0);
};
const spark = (ink: Ink, r: number) => {
  ink.glow(2.5 * r, "120, 170, 255", 0.8);
  ink.line(-r, 0.1, -0.3 * r, 0.35, 0.2 * r, -0.15, r, 0.2);
};
const rays = (ink: Ink) => {
  for (const x of [0, 0.55]) {
    ink.line(x, 0.85, x + 0.5, 1.35);
    ink.line(x + 0.2, 1.3, x + 0.5, 1.35, x + 0.45, 1.05);
  }
};
const round = (ink: Ink) => {
  leads(ink, 0.9);
  ink.ring(0.9);
};
const SYMBOLS: Record<Placed["type"], (ink: Ink, s: State, c: Placed) => void> =
  {
    // the longer line is the +
    battery(ink) {
      leads(ink, 0.2);
      ink.line(-0.2, 0.9, -0.2, -0.9);
      ink.line(0.2, 0.45, 0.2, -0.45);
      ink.line(-0.95, 0.7, -0.55, 0.7);
      ink.line(-0.75, 0.9, -0.75, 0.5);
    },
    ac(ink) {
      round(ink);
      const wave = Array.from({ length: 21 }, (_, i) => {
        const x = i / 10 - 1;
        return [0.55 * x, 0.4 * -Math.sin(-Math.PI * x)];
      });
      ink.line(...wave.flat());
    },
    resistor(ink) {
      const way = [-2, 0, -1, 0];
      for (let i = 0; i < 6; i++)
        way.push(-0.835 + (i * 1.67) / 5, i % 2 ? -0.4 : 0.4);
      ink.line(...way, 1, 0, 2, 0);
    },
    lamp(ink, { glow }) {
      if (glow > 0.01) ink.glow(3, "255, 196, 60", 0.85 * Math.min(1, glow));
      round(ink);
      ink.line(-0.64, 0.64, 0.64, -0.64);
      ink.line(-0.64, -0.64, 0.64, 0.64);
    },
    fuse(ink, { blown, arc }) {
      leads(ink, 1);
      ink.line(-1, -0.4, 1, -0.4, 1, 0.4, -1, 0.4, -1, -0.4);
      if (blown) {
        ink.line(-1, 0, -0.35, 0.15);
        ink.line(1, 0, 0.35, -0.15);
      } else ink.line(-1, 0, 1, 0);
      if (arc) spark(ink, 0.35);
    },
    capacitor(ink) {
      leads(ink, 0.2);
      ink.line(-0.2, 0.8, -0.2, -0.8);
      ink.line(0.2, 0.8, 0.2, -0.8);
    },
    inductor(ink) {
      const way = [-2, 0];
      for (let i = 0; i < 4; i++)
        for (let k = 0; k <= 10; k++) {
          const a = Math.PI * (1 - k / 10);
          way.push(-0.9 + 0.6 * i + 0.3 * Math.cos(a), 0.42 * Math.sin(a));
        }
      ink.line(...way, 2, 0);
    },
    switch(ink, { closed, arc }) {
      ink.line(-2, 0, -1, 0);
      ink.line(1, 0, 2, 0);
      ink.line(-1, 0, closed ? 1 : 0.8, closed ? 0.05 : 0.9);
      ink.ring(0.12, -1);
      ink.ring(0.12, 1);
      if (arc) spark(ink, 0.5);
    },
    button(ink, { closed, arc }) {
      const y = closed ? 0.12 : 0.45;
      ink.line(-2, 0, -0.8, 0);
      ink.line(0.8, 0, 2, 0);
      ink.line(-0.9, y, 0.9, y);
      ink.line(0, y, 0, y + 0.5);
      ink.line(-0.35, y + 0.5, 0.35, y + 0.5);
      if (arc) spark(ink, 0.4);
    },
    relay(ink, { closed }) {
      ink.line(-1.5, -0.6, -0.6, -0.6, -0.6, 0.6, -1.5, 0.6, -1.5, -0.6);
      ink.line(-1.5, -0.35, -0.6, 0.35);
      ink.line(-2, 1, -1.05, 1, -1.05, 0.6);
      ink.line(-2, -1, -1.05, -1, -1.05, -0.6);
      ink.line(2, 0, 0.4, 0, 1.4, closed ? 0.85 : -0.85);
      ink.line(2, 1, 1.4, 1);
      ink.line(2, -1, 1.4, -1);
    },
    diode(ink) {
      leads(ink, 0.6);
      ink.line(-0.6, 0.6, -0.6, -0.6, 0.6, 0, -0.6, 0.6);
      ink.line(0.6, 0.6, 0.6, -0.6);
    },
    led(ink, state, c) {
      if (state.light > 0.01)
        ink.glow(
          2.4,
          hue(c.props.nm),
          0.85 * Math.min(1, Math.sqrt(state.light))
        );
      SYMBOLS.diode(ink, state, c);
      rays(ink);
    },
    npn(ink) {
      ink.ring(1.2);
      ink.line(-2, 0, -0.5, 0);
      ink.line(-0.5, 0.7, -0.5, -0.7);
      ink.line(0, 2, 0, 0.9, -0.5, 0.35);
      ink.line(-0.5, -0.35, 0, -0.9, 0, -2);
      ink.line(-0.35, -0.75, -0.02, -0.88, -0.1, -0.52);
    },
    nmos(ink) {
      ink.ring(1.2);
      ink.line(-2, 0, -0.7, 0);
      ink.line(-0.7, 0.6, -0.7, -0.6);
      for (const y of [0.55, 0, -0.55])
        ink.line(-0.45, y - 0.2, -0.45, y + 0.2);
      ink.line(0, 2, 0, 0.55, -0.45, 0.55);
      ink.line(0, -2, 0, -0.55, -0.45, -0.55);
      ink.line(-0.45, 0, 0, 0, 0, -0.55);
      ink.line(-0.2, 0.15, -0.42, 0, -0.2, -0.15);
    },
    ammeter: round,
    voltmeter: round,
    motor(ink, { angle }) {
      leads(ink, 1);
      ink.ring(1);
      for (let k = 0; k < 3; k++) {
        const a = angle + (2 * Math.PI * k) / 3;
        const [x, y] = [Math.cos(a), Math.sin(a)];
        ink.line(0.65 * x, 0.65 * y, 0.95 * x, 0.95 * y);
      }
    },
    earth(ink) {
      ink.line(0, 1, 0, 0);
      ink.line(-0.8, 0, 0.8, 0);
      ink.line(-0.5, -0.3, 0.5, -0.3);
      ink.line(-0.2, -0.6, 0.2, -0.6);
    },
    joint() {},
  };
/** letters inside a round symbol */
const INSIDE: Partial<Record<Placed["type"], string>> = {
  ammeter: "A",
  voltmeter: "V",
  motor: "M",
};

export interface Paper {
  /** a place in metres, in pixels */
  px: (p: Point) => Point;
  /** pixels a metre */
  scale: number;
  ink: string;
  marked: string;
  font: string;
}
interface Shown {
  chosen: string | null;
  plain?: boolean;
  flow?: Flow;
}

function paintPart(
  c: CanvasRenderingContext2D,
  { px, scale, ink, marked }: Paper,
  part: Placed,
  state: State,
  picked: boolean
) {
  const path = new Path2D();
  const at = (x: number, y: number) => px(placed(part, x, y));
  const step = STEP * scale;
  SYMBOLS[part.type](
    {
      line(...xy) {
        for (let i = 0; i < xy.length; i += 2) {
          const [x, y] = at(xy[i], xy[i + 1]);
          if (i) path.lineTo(x, y);
          else path.moveTo(x, y);
        }
      },
      ring(r, x = 0, y = 0) {
        const [cx, cy] = at(x, y);
        path.moveTo(cx + r * step, cy);
        path.arc(cx, cy, r * step, 0, 7);
      },
      glow(r, rgb, strength) {
        const [x, y] = at(0, 0);
        const g = c.createRadialGradient(x, y, 0, x, y, r * step);
        g.addColorStop(0, `rgba(${rgb}, ${strength})`);
        g.addColorStop(1, `rgba(${rgb}, 0)`);
        c.fillStyle = g;
        c.beginPath();
        c.arc(x, y, r * step, 0, 7);
        c.fill();
      },
    },
    state,
    part
  );
  c.strokeStyle = picked ? marked : ink;
  c.lineWidth = picked ? 3 : 2;
  c.stroke(path);
}
const REST: State = {
  closed: false,
  blown: false,
  arc: false,
  glow: 0,
  light: 0,
  angle: 0.5,
};
function stateOf(sim: Simulation, part: Placed): State {
  const e = sim.board.byId.get(part.id);
  if (!e) return { ...REST, closed: part.closed ?? false };
  return {
    closed: e.closed,
    blown: e.blown,
    arc: e.arc,
    glow: part.type === "lamp" ? e.glow / part.props.P : 0,
    light: part.type === "led" ? Math.max(0, e.i / part.props.I) : 0,
    angle: 0.5 + e.turned,
  };
}
/** a part that is still in the hand */
export function paintHeld(
  c: CanvasRenderingContext2D,
  paper: Paper,
  part: Placed
) {
  c.globalAlpha = 0.55;
  const state = { ...REST, closed: part.closed ?? false };
  paintPart(c, paper, part, state, true);
  c.globalAlpha = 1;
}

/** charges on a wire: as far apart everywhere, and as far along as the current has brought them */
const APART = 15;
function charges(path: Path2D, way: readonly Point[], gone: number) {
  let left = ((gone % APART) + APART) % APART;
  for (let i = 1; i < way.length; i++) {
    const [[ax, ay], [bx, by]] = [way[i - 1], way[i]];
    const long = Math.hypot(bx - ax, by - ay);
    // on the page, or a wire that is miles long would hold millions
    if (long > 2e4) return;
    for (; left < long; left += APART) {
      const x = ax + ((bx - ax) * left) / long;
      const y = ay + ((by - ay) * left) / long;
      path.moveTo(x + 2.4, y);
      path.arc(x, y, 2.4, 0, 7);
    }
    left -= long;
  }
}

/** the wires and symbols as lines, [x₁, y₁, x₂, y₂], and rings, [x, y, r], in metres */
export function outlineOf(sim: Simulation) {
  const lines: number[][] = [];
  const rings: number[][] = [];
  const add = (points: readonly Point[]) =>
    points.slice(1).forEach((b, i) => lines.push([...points[i], ...b]));
  for (const way of waysOf(sim)) add(way);
  for (const part of sim.machine.comps)
    SYMBOLS[part.type](
      {
        line(...xy) {
          const points: Point[] = [];
          for (let i = 0; i < xy.length; i += 2)
            points.push(placed(part, xy[i], xy[i + 1]));
          add(points);
        },
        ring: (r, x = 0, y = 0) =>
          rings.push([...placed(part, x, y), r * STEP]),
        glow() {},
      },
      stateOf(sim, part),
      part
    );
  return { lines, rings };
}

export function paintCircuit(
  c: CanvasRenderingContext2D,
  sim: Simulation,
  paper: Paper,
  { chosen, plain, flow }: Shown
) {
  const { comps, wires } = sim.machine;
  if (!comps.length) return;
  const { px, scale, ink, marked, font } = paper;
  const step = STEP * scale;
  c.lineJoin = c.lineCap = "round";
  c.setLineDash([]);

  const dots = new Path2D();
  waysOf(sim).forEach((way, k) => {
    const { id } = wires[k];
    const points = way.map(px);
    c.beginPath();
    points.forEach(([x, y], i) => (i ? c.lineTo(x, y) : c.moveTo(x, y)));
    c.strokeStyle = chosen === id ? marked : ink;
    c.lineWidth = chosen === id ? 3.2 : 2;
    c.stroke();
    if (Math.abs(flow?.current.get(id) ?? 0) > 1e-6)
      charges(dots, points, flow!.gone.get(id) ?? 0);
  });
  c.fillStyle = "#e07b00";
  c.fill(dots);

  // what a motor turns hangs on it by a belt
  c.setLineDash([6, 4]);
  c.strokeStyle = "#555";
  c.lineWidth = 1.6;
  for (const m of comps) {
    const to =
      m.drives !== undefined && turnsWith(sim.machine, m.drives)
        ? sim.axleOf(m.drives)
        : undefined;
    if (!to) continue;
    const [a, b] = [px([m.x, m.y]), px(to)];
    const long = Math.hypot(b[0] - a[0], b[1] - a[1]) || 1;
    const [nx, ny] = [(a[1] - b[1]) / long, (b[0] - a[0]) / long];
    c.beginPath();
    for (const s of [-1, 1]) {
      c.moveTo(a[0] + s * step * nx, a[1] + s * step * ny);
      c.lineTo(b[0] + 0.35 * s * step * nx, b[1] + 0.35 * s * step * ny);
    }
    c.stroke();
  }
  c.setLineDash([]);

  for (const part of comps) {
    if (part.type === "joint") continue;
    const state = stateOf(sim, part);
    // on the shelf an LED shows its colour
    if (plain && part.type === "led") state.light = 0.6;
    paintPart(c, paper, part, state, chosen === part.id);
  }
  const joined = new Set(wires.flatMap((w) => [w.a.join(), w.b.join()]));
  for (const part of comps) {
    if (part.type === "joint") {
      const [x, y] = px([part.x, part.y]);
      const ends = wires.filter((w) => w.a[0] === part.id || w.b[0] === part.id); // prettier-ignore
      const corner = ends.length === 2 && chosen !== part.id;
      c.fillStyle = chosen === part.id ? marked : ink;
      c.beginPath();
      c.arc(x, y, corner ? 2 : 4, 0, 7);
      c.fill();
      continue;
    }
    if (plain) continue;
    // a pin with nothing on it asks for a wire
    COMPS[part.type].pins.forEach((_, k) => {
      if (joined.has([part.id, k].join())) return;
      const [x, y] = px(pinAt(part, k));
      c.beginPath();
      c.arc(x, y, 3.5, 0, 7);
      c.fillStyle = "#fff";
      c.fill();
      c.strokeStyle = chosen === part.id ? marked : ink;
      c.lineWidth = 1.6;
      c.stroke();
    });
  }

  c.textBaseline = "middle";
  c.strokeStyle = "rgba(255,255,255,0.85)";
  c.lineWidth = 3;
  c.fillStyle = ink;
  const names = namesOf(comps);
  for (const part of comps) {
    const inside = INSIDE[part.type];
    const [x, y] = px([part.x, part.y]);
    if (inside) {
      c.textAlign = "center";
      c.font = `${Math.round(0.95 * step)}px ${font}`;
      c.fillText(inside, x, y + 0.05 * step);
    }
    // too small to be read, they would only lie over each other
    if (plain === true || step < 9) continue;
    const name = names.get(part.id);
    if (!name) continue;
    const e = sim.board.byId.get(part.id)!;
    let text = `${name[0]}${low(name[1])}`;
    const value =
      part.type === "ammeter"
        ? amount(sim.board.current(e), "A")
        : part.type === "voltmeter"
          ? amount(sim.board.v(e), "V")
          : valueOf(part);
    if (value) text += ` ${value}`;
    c.font = `13px ${font}`;
    const side = part.turn % 2 === 1;
    const three = part.type === "npn" || part.type === "nmos";
    // three pins leave free only what is beside them
    const wide = three || part.type === "relay" || part.type === "motor";
    const out = (part.type === "led" && side ? 1.9 : wide ? 1.55 : 1.25) * step;
    c.textAlign = side || three ? "left" : "center";
    const led = part.type === "led" ? 0.5 * step : 0;
    const [tx, ty] =
      side || three ? [x + out, three ? y - out : y] : [x, y - out - 7 - led];
    c.strokeText(text, tx, ty);
    c.fillText(text, tx, ty);
  }
}
