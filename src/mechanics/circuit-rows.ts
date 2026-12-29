/**
 * A circuit whose parts all obey straight laws, as one exact step in time: what capacitors and coils
 * hold after h seconds is a sum of what they hold now, with numbers that are worked out once. So a step
 * is as right for a circuit that settles in a microsecond as for one that takes an hour.
 *
 * What comes from outside goes on within the step as it does: a battery stays, a sine is a sine, and a
 * shaft goes on speeding up. Each is a state of its own that nothing acts on.
 */
import {
  rotorInertia,
  type Board,
  type CompType,
  type Element,
} from "./circuit";
import { solve } from "./engine";

export type CircuitState =
  /** the voltage of a capacitor, the current of a coil or a motor, the speed of a motor's own flywheel */
  | { of: "volts" | "amps" | "speed"; id: string; now: number }
  /** what comes from outside: 1, sin and cos of 2πft, a driven shaft's speed and what that gains a second */
  | { of: "one" }
  | { of: "sin" | "cos"; f: number }
  | { of: "shaft" | "gain"; id: string };
export interface CircuitStep {
  states: CircuitState[];
  /** for each state that the circuit holds: its next value, by all states now */
  next: number[][];
}

const CURVED: Partial<Record<CompType, string>> = {
  lamp: "a lamp: its filament's resistance goes with its heat",
  diode: "a diode",
  led: "an LED",
  npn: "a transistor",
  nmos: "a transistor",
  relay: "a relay",
};
/** what of a circuit rows cannot hold, in words */
export function beyondLinear(board: Board): string[] {
  return [...new Set(board.parts.flatMap(({ c }) => CURVED[c.type] ?? []))];
}

type Matrix = number[][];
const times = (A: Matrix, B: Matrix): Matrix =>
  A.map((row) => {
    const out = row.map(() => 0);
    row.forEach((x, k) => {
      if (x) B[k].forEach((y, j) => (out[j] += x * y));
    });
    return out;
  });

/** the state after `span` seconds, by the state now; null where the circuit has no answer */
export function circuitStep(board: Board, span: number): CircuitStep | null {
  const states: CircuitState[] = [];
  const at = new Map<string, number>();
  const add = (key: string, state: CircuitState) => {
    if (!at.has(key)) at.set(key, states.push(state) - 1);
  };
  const parts = board.parts.filter((e) => e.n.length === 2);
  for (const e of parts) {
    const { id, type } = e.c;
    if (type === "capacitor") add(id, { of: "volts", id, now: e.y });
    if (type === "inductor" || e.isMotor) add(id, { of: "amps", id, now: e.y });
    if (e.isMotor && !e.shaft) add(`${id}w`, { of: "speed", id, now: e.om });
  }
  const held = states.length;
  for (const e of parts) {
    const { id, type, props } = e.c;
    if (type === "battery") add("one", { of: "one" });
    if (type === "ac") {
      add(`sin${props.f}`, { of: "sin", f: props.f });
      add(`cos${props.f}`, { of: "cos", f: props.f });
    }
    if (e.isMotor && e.shaft) {
      add(`${id}w`, { of: "shaft", id });
      add(`${id}a`, { of: "gain", id });
    }
  }
  const size = states.length;

  /** one implicit step of Euler's */
  const euler = (h: number): Matrix | null => {
    const nets = board.V.length;
    const G = Array.from({ length: nets }, () =>
      new Array<number>(nets).fill(0)
    );
    /** for each branch: siemens, and the current it brings by itself, by the states */
    const branches = parts.map((e) => branchOf(e, h));
    parts.forEach(({ n: [a, b] }, k) => {
      const [g] = branches[k];
      G[a][a] += g;
      G[b][b] += g;
      G[a][b] -= g;
      G[b][a] -= g;
    });
    for (let i = 0; i < nets; i++) {
      if (!board.isZero(i)) {
        G[i][i] += 1e-15;
        continue;
      }
      G[i].fill(0);
      for (const row of G) row[i] = 0;
      G[i][i] = 1;
    }
    const columns: number[][] = [];
    for (let j = 0; j < size; j++) {
      const right = new Array<number>(nets).fill(0);
      parts.forEach(({ n: [a, b] }, k) => {
        const s = branches[k][1].get(j) ?? 0;
        right[a] -= s;
        right[b] += s;
      });
      for (let i = 0; i < nets; i++) if (board.isZero(i)) right[i] = 0;
      const V = solve(
        G.map((r) => [...r]),
        right
      );
      if (!V) return null;
      const column = new Array<number>(size).fill(0);
      parts.forEach((e, k) => {
        const [a, b] = e.n;
        const { id, type } = e.c;
        const own = at.get(id);
        if (own === undefined) return;
        const [g, by] = branches[k];
        const v = V[a] - V[b];
        const i = g * v + (by.get(j) ?? 0);
        column[own] = type === "capacitor" ? v : i;
        if (!e.isMotor || e.shaft) return;
        const [J, w] = [rotorInertia(e.c), at.get(`${id}w`)!];
        const before = j === w ? 1 : 0;
        column[w] = (J * before + h * e.c.props.K * i) / (J + h * e.c.props.b);
      });
      columns.push(column);
    }
    const out = Array.from({ length: size }, (_, i) =>
      Array.from({ length: size }, (_, j) => columns[j][i])
    );
    states.forEach((s, i) => {
      if (s.of === "one" || s.of === "gain") out[i][i] = 1;
      if (s.of === "shaft") {
        out[i][i] = 1;
        out[i][at.get(`${s.id}a`)!] = h;
      }
      if (s.of !== "sin" && s.of !== "cos") return;
      const turn = 2 * Math.PI * s.f * h;
      out[i][i] = Math.cos(turn);
      const other = at.get(`${s.of === "sin" ? "cos" : "sin"}${s.f}`)!;
      out[i][other] = s.of === "sin" ? Math.sin(turn) : -Math.sin(turn);
    });
    return out;
  };
  /** i = g·v + Σ s·state for one branch, at the end of a step */
  function branchOf(e: Element, h: number): [number, Map<number, number>] {
    const { id, type, props } = e.c;
    const by = new Map<number, number>();
    const own = at.get(id)!;
    switch (type) {
      case "battery":
        by.set(at.get("one")!, -props.eps / props.r);
        return [1 / props.r, by];
      case "ac": {
        const turn = 2 * Math.PI * props.f * h;
        const top = -props.eps / props.r;
        by.set(at.get(`sin${props.f}`)!, top * Math.cos(turn));
        by.set(at.get(`cos${props.f}`)!, top * Math.sin(turn));
        return [1 / props.r, by];
      }
      case "capacitor":
        by.set(own, -props.C / h);
        return [props.C / h, by];
      case "inductor":
      case "motor": {
        const { K, L, b } = props;
        const R = props.R ?? props.r;
        if (!e.isMotor || e.shaft) {
          const u = 1 + (h * R) / L;
          by.set(own, 1 / u);
          if (e.isMotor) {
            by.set(at.get(`${id}w`)!, (-h * K) / L / u);
            by.set(at.get(`${id}a`)!, (-h * h * K) / L / u);
          }
          return [h / L / u, by];
        }
        const J = rotorInertia(e.c);
        const s = h / (J + h * b);
        const u = 1 + (h * (R + K * K * s)) / L;
        by.set(own, 1 / u);
        by.set(at.get(`${id}w`)!, (-h * K * J) / (J + h * b) / L / u);
        return [h / L / u, by];
      }
      default:
        return [board.conductance(e), by];
    }
  }

  // tiny steps, each made far better by two of half its length, and then doubled up to the whole
  const DOUBLINGS = 14;
  const h = span / 2 ** DOUBLINGS;
  const [one, half] = [euler(h), euler(h / 2)];
  if (!one || !half) return null;
  let all = times(half, half).map((r, i) => r.map((x, j) => 2 * x - one[i][j]));
  for (let k = 0; k < DOUBLINGS; k++) all = times(all, all);
  if (!all.every((r) => r.every(Number.isFinite))) return null;
  return { states, next: all.slice(0, held) };
}
