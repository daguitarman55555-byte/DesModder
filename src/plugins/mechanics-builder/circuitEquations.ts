/**
 * The equations of a circuit, by Kirchhoff's laws: one loop for each current that is free, taken from a
 * tree of the circuit in which coils and motors come last, so that each loop has a current of its own.
 */
import {
  joiner,
  latex,
  type Board,
  type CompType,
  type Element,
} from "../../mechanics";
import { namesOf } from "./model";
import type { Simulation } from "./Simulation";

interface Branch {
  a: number;
  b: number;
  /** the voltage over it from a to b, for a current that goes from a to b: +, and its terms */
  over: (current: Sum) => string[];
  /** in what order it is taken into the tree */
  rank: number;
  /** what is said about its current, beyond the loops */
  law?: (current: string) => string[];
}
/** loop currents and how often each goes through here, with its sign */
type Sum = Map<number, number>;
/** more loops than this are not written out */
const MOST = 12;

const plain = (s: Sum, name: (k: number) => string) =>
  [...s]
    .filter(([, sign]) => sign)
    .map(([k, sign]) => `${sign < 0 ? "-" : "+"}${name(k)}`)
    .join("")
    .replace(/^\+/, "") || "0";
const joinTerms = (terms: string[]) =>
  terms
    .map((t) => (t.startsWith("-") ? t : `+${t}`))
    .join("")
    .replace(/^\+/, "") || "0";
const negated = (t: string) => (t.startsWith("-") ? t.slice(1) : `-${t}`);

/** lines of LaTeX; one that begins with # is a heading, and with ' a sentence */
export function circuitEquations(sim: Simulation): string[] {
  const { board, machine } = sim;
  const names = namesOf(machine.comps);
  const shorts = joiner(board.V.length);
  for (const e of board.parts) for (const [a, b] of closedIn(e)) shorts.join(a, b); // prettier-ignore
  const branches = board.parts
    .flatMap((e) => branchesOf(e, names.get(e.c.id)?.[1] ?? 0))
    .map((b) => ({ ...b, a: shorts.find(b.a), b: shorts.find(b.b) }))
    .filter((b) => b.a !== b.b)
    .sort((x, y) => x.rank - y.rank);
  const loops = loopsOf(branches, board);
  if (!loops.length) return [];
  const out = ["#The circuit, by Kirchhoff"];
  if (loops.length > MOST)
    return [...out, `'It has ${loops.length} loops: too many to write out.`];
  const one = loops.length === 1;
  const I = (k: number) => (one ? "I" : `I_{${k + 1}}`);
  /** which loops go through each branch */
  const through = branches.map((_, i): Sum => {
    const s: Sum = new Map();
    loops.forEach((loop, k) => {
      const sign = loop.get(i);
      if (sign) s.set(k, sign);
    });
    return s;
  });
  const write = (terms: string[]) =>
    terms.map((t) =>
      t.replace(/@(D?)\[([^\]]*)\]/g, (_, dot: string, list: string) => {
        const s: Sum = new Map(
          list.split(";").map((x) => x.split(":").map(Number) as [number, number])
        ); // prettier-ignore
        const text = plain(s, (k) => (dot ? `\\dot{I}${one ? "" : `_{${k + 1}}`}` : I(k))); // prettier-ignore
        return s.size > 1 || text.startsWith("-") ? `\\left(${text}\\right)` : text; // prettier-ignore
      })
    );
  loops.forEach((loop, k) => {
    const sources: string[] = [];
    const drops: string[] = [];
    for (const [i, way] of loop) {
      // seen along this loop, its own current is positive
      const along: Sum = new Map([...through[i]].map(([j, s]) => [j, s * way]));
      along.delete(k);
      const own: Sum = new Map([[k, 1], ...along]);
      for (const t of write(branches[i].over(own))) {
        // what does not hang on the current keeps the sign of the way that the loop goes
        const odd = t.startsWith("=");
        const text = odd ? (way < 0 ? negated(t.slice(1)) : t.slice(1)) : t;
        if (text.includes("\\varepsilon")) sources.push(negated(text));
        else drops.push(text);
      }
    }
    if (!sources.length && !drops.length) return;
    out.push(`${joinTerms(sources)}=${joinTerms(drops)}`);
  });
  branches.forEach((b, i) => {
    if (b.law && through[i].size) out.push(...b.law(plain(through[i], I)));
  });
  for (const r of sim.sys.rotors) {
    const name = names.get(r.id)!.join("");
    out.push(`\\omega_{${name}}=${latex(r.rate, sim.sys.printer)}`);
  }
  return out;
}

/** each branch that is not in the tree closes one loop: branch → which way the loop goes through it */
function loopsOf(branches: readonly Branch[], board: Board) {
  const tree = joiner(board.V.length);
  const near = new Map<number, [branch: number, to: number, way: number][]>();
  const link = (at: number, to: [number, number, number]) =>
    near.set(at, [...(near.get(at) ?? []), to]);
  const loops: Map<number, number>[] = [];
  branches.forEach((c, i) => {
    if (tree.find(c.a) !== tree.find(c.b)) {
      tree.join(c.a, c.b);
      link(c.a, [i, c.b, 1]);
      link(c.b, [i, c.a, -1]);
      return;
    }
    // back from b to a through the tree
    const from = new Map<number, [branch: number, at: number, way: number]>();
    const next = [c.b];
    for (const at of next)
      for (const [branch, to, way] of near.get(at) ?? [])
        if (to !== c.b && !from.has(to)) {
          from.set(to, [branch, at, way]);
          next.push(to);
        }
    const loop = new Map([[i, 1]]);
    for (let at = c.a; at !== c.b; ) {
      const [branch, before, way] = from.get(at)!;
      loop.set(branch, way);
      at = before;
    }
    loops.push(loop);
  });
  return loops;
}

/** pairs of nets that are as good as one: closed contacts and ammeters */
function closedIn(e: Element): [number, number][] {
  const { n } = e;
  const shut: Partial<Record<CompType, boolean>> = {
    ammeter: true,
    switch: e.closed,
    button: e.closed,
    fuse: !e.blown,
  };
  if (e.c.type === "relay") return [[n[2], e.closed ? n[3] : n[4]]];
  return shut[e.c.type] ? [[n[0], n[1]]] : [];
}
const VT = "V_{T}";
function branchesOf(e: Element, k: number): Branch[] {
  const [a, b, c] = e.n;
  const { type, props } = e.c;
  /** the current, or how fast it changes, to be named once the loops are known */
  const i = (s: Sum, dot = "") =>
    `@${dot}[${[...s].map((x) => x.join(":")).join(";")}]`;
  const by = (s: Sum, name: string, dot = "") => `${name}${i(s, dot)}`;
  const of = (
    rank: number,
    over: Branch["over"],
    law?: Branch["law"],
    ends: [number, number] = [a, b]
  ): Branch => ({ a: ends[0], b: ends[1], over, rank, law });
  switch (type) {
    // "=" before a term: it does not turn round with the current
    case "battery":
    case "ac": {
      const wave = type === "ac" ? `\\sin\\left(2\\pi f_{${k}}t\\right)` : "";
      return [of(0, (s) => [`=\\varepsilon_{${k}}${wave}`, by(s, `r_{${k}}`)])];
    }
    case "resistor":
      return [of(2, (s) => [by(s, `R_{${k}}`)])];
    case "lamp":
      return [
        of(
          2,
          (s) => [by(s, `R_{H${k}}`)],
          () => [
            `R_{H${k}}=\\frac{V_{H${k}}^{2}}{P_{H${k}}}\\left(\\frac{T_{H${k}}}{2700}\\right)^{1.2}`,
          ]
        ),
      ];
    case "capacitor":
      return [
        of(
          1,
          () => [`=\\frac{Q_{${k}}}{C_{${k}}}`],
          (now) => [`\\dot{Q}_{${k}}=${now}`]
        ),
      ];
    case "inductor":
      return [
        of(4, (s) => [
          by(s, `L_{${k}}`, "D"),
          ...(props.r ? [by(s, `r_{L${k}}`)] : []),
        ]),
      ];
    case "relay":
      return [of(4, (s) => [by(s, `L_{K${k}}`, "D"), by(s, `R_{K${k}}`)])];
    case "motor":
      return [
        of(
          4,
          (s) => [
            by(s, `L_{M${k}}`, "D"),
            by(s, `R_{M${k}}`),
            `=K_{M${k}}\\omega_{M${k}}`,
          ],
          (now) =>
            e.shaft
              ? [`i_{M${k}}=${now}`]
              : [
                  `J_{M${k}}\\dot{\\omega}_{M${k}}=K_{M${k}}${/[+-]/.test(now) ? `\\left(${now}\\right)` : now}-b_{M${k}}\\omega_{M${k}}`,
                ]
        ),
      ];
    case "diode":
    case "led":
      return [
        of(
          3,
          () => [`=V_{D${k}}`],
          (now) => [
            `${now}=I_{sD${k}}\\left(e^{\\frac{V_{D${k}}}{n_{D${k}}${VT}}}-1\\right)`,
          ]
        ),
      ];
    case "npn":
      return [
        of(
          3,
          () => [`=V_{BE${k}}`],
          (now) => [`I_{B${k}}=${now}`],
          [a, c]
        ),
        of(
          3,
          () => [`=V_{CE${k}}`],
          (now) => [
            `${now}=\\beta_{${k}}I_{B${k}}\\quad\\text{while }V_{CE${k}}>0.2\\text{ V}`,
          ],
          [b, c]
        ),
      ];
    case "nmos":
      return [
        of(
          3,
          () => [`=V_{DS${k}}`],
          (now) => [
            `${now}=\\frac{1}{2}k_{${k}}\\left(V_{GS${k}}-V_{t${k}}\\right)^{2}\\quad\\text{while }V_{DS${k}}>V_{GS${k}}-V_{t${k}}>0`,
          ],
          [b, c]
        ),
      ];
    default:
      return [];
  }
}
