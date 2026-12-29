/** What the circuit buttons of the shelf have to offer, and what each asks for. */
import type { CompType } from "../../mechanics";
import { addComp, addWire, emptyMachine, type Machine } from "./model";

export const CIRCUIT_SHELF = [
  "wire",
  "battery",
  "resistor",
  "lamp",
  "capacitor",
  "inductor",
  "switch",
  "diode",
  "transistor",
  "meter",
  "motor",
  "earth",
] as const;
export type CircuitShelf = (typeof CIRCUIT_SHELF)[number];

export interface CircuitKind {
  name: string;
  /** "wire" is what joins the others */
  comp: CompType | "wire";
  props?: Record<string, number>;
  closed?: boolean;
}
const of =
  (comp: CircuitKind["comp"]) =>
  (
    name: string,
    props?: Record<string, number>,
    closed?: boolean
  ): CircuitKind => ({ name, comp, props, closed });
const [battery, ac, resistor, lamp] = (
  ["battery", "ac", "resistor", "lamp"] as const
).map(of);
const [fuse, capacitor, coil, led] = (
  ["fuse", "capacitor", "inductor", "led"] as const
).map(of);
const [diode, npn, nmos, motor] = (
  ["diode", "npn", "nmos", "motor"] as const
).map(of);

export const CIRCUIT_KINDS: Record<CircuitShelf, readonly CircuitKind[]> = {
  wire: [of("wire")("Wire"), of("joint")("Joint")],
  battery: [
    battery("Battery, 9 V"),
    battery("Cell, 1.5 V", { eps: 1.5, r: 0.3 }),
    battery("Car battery, 12 V", { eps: 12, r: 0.02 }),
    ac("Alternating, 1 Hz"),
    ac("Alternating, 50 Hz", { eps: 12, f: 50 }),
    ac("Mains, 230 V", { eps: 325, f: 50, r: 0.5 }),
  ],
  resistor: [
    resistor("10 Ω"),
    resistor("1 Ω", { R: 1 }),
    resistor("100 Ω", { R: 100 }),
    resistor("1 kΩ", { R: 1e3 }),
    resistor("100 kΩ", { R: 1e5 }),
  ],
  lamp: [
    lamp("Lamp, 9 V 5 W"),
    lamp("Torch bulb", { P: 0.75, V: 2.5 }),
    lamp("Headlight", { P: 55, V: 12 }),
    lamp("House lamp", { P: 60, V: 230 }),
    fuse("Fuse, 2 A"),
    fuse("Fuse, 10 A", { I: 10 }),
  ],
  capacitor: [
    capacitor("50 mF"),
    capacitor("1 mF", { C: 1e-3 }),
    capacitor("100 µF", { C: 1e-4 }),
    capacitor("Supercapacitor", { C: 5 }),
    capacitor("Charged to 9 V", { v0: 9 }),
  ],
  inductor: [
    coil("1 H"),
    coil("10 mH", { L: 0.01 }),
    coil("10 H, iron core", { L: 10, r: 2 }),
    coil("Without resistance", { r: 0 }),
  ],
  switch: [
    of("switch")("Open switch"),
    of("switch")("Closed switch", undefined, true),
    of("button")("Push button"),
    of("relay")("Relay"),
  ],
  diode: [
    diode("Diode"),
    diode("Schottky diode", { Is: 1e-7, n: 1.05 }),
    led("Red LED"),
    led("Yellow LED", { nm: 590 }),
    led("Green LED", { nm: 525 }),
    led("Blue LED", { nm: 470 }),
  ],
  transistor: [
    npn("NPN"),
    npn("NPN for power", { beta: 50, Is: 1e-12 }),
    nmos("MOSFET"),
    nmos("MOSFET for power", { Vt: 3, k: 5 }),
  ],
  meter: [of("ammeter")("Ammeter"), of("voltmeter")("Voltmeter")],
  motor: [
    motor("Motor"),
    motor("Small, fast motor", {
      K: 0.03,
      R: 2,
      L: 1e-3,
      mf: 0.05,
      rf: 0.03,
      b: 1e-6,
    }),
    motor("Strong motor", { K: 1, R: 0.5, mf: 2 }),
    motor("Geared down 10 : 1", { K: 0.1, ratio: 10, mf: 0.1, rf: 0.05 }),
    motor("Heavy flywheel", { mf: 5, rf: 0.25 }),
    motor("Generator", { K: 1, b: 1e-3 }),
  ],
  earth: [of("earth")("Earth, 0 V")],
};
export const CIRCUIT_NAMES: Record<CircuitShelf, string> = {
  wire: "Wire",
  battery: "Battery",
  resistor: "Resistor",
  lamp: "Lamp and fuse",
  capacitor: "Capacitor",
  inductor: "Coil",
  switch: "Switch",
  diode: "Diode and LED",
  transistor: "Transistor",
  meter: "Meter",
  motor: "Motor",
  earth: "Earth",
};
export const WIRE_ASKS = "Click the pin where the wire starts.";
export const WIRE_GOES =
  "Click the pin where it ends. A click in an empty place makes a corner, and Escape cancels.";
export const askOf = ({ comp }: CircuitKind) =>
  comp === "wire"
    ? WIRE_ASKS
    : comp === "motor"
      ? "Click what the motor turns: a gear, a pulley, a cart or a rod. In an empty place it turns a flywheel of its own."
      : "Click where it goes. R turns it.";

/** the smallest circuit that shows a kind */
export function circuitSample({ comp, props, closed }: CircuitKind): Machine {
  const m = emptyMachine();
  if (comp !== "wire" && comp !== "joint") {
    addComp(m, comp, [0, 0], { props, ...(closed && { closed }) });
    return m;
  }
  const at = (x: number, y: number) => addComp(m, "joint", [x, y]);
  const [a, b] = [at(-0.5, -0.25), at(0.5, 0.25)];
  addWire(m, [a.id, 0], [b.id, 0]);
  if (comp === "joint") {
    const c = at(0, 0);
    m.wires = [];
    for (const [x, y] of [
      [-0.5, 0],
      [0.5, 0],
      [0, 0.375],
    ])
      addWire(m, [c.id, 0], [at(x, y).id, 0]);
    m.comps = m.comps.filter((o) => o !== a && o !== b);
  }
  return m;
}
