import {
  type Node,
  bin,
  linear,
  mentions,
  namePlaces,
  neg,
  num,
  parse,
  print,
  unnamePlaces,
} from "./ast";

/**
 * Integrals with a formula: sums of sin(αt + β), cos and e^…, each times a
 * number or a straight line, and polynomials up to t³. Everything but t may
 * change from one call to the next, as x does in ∫ sin(xt) dt.
 *
 * The formulas are written around the middle of the way. The usual one,
 * (cos(αa) − cos(αb))/α, loses its digits as α nears 0 and is 0/0 there.
 */

/** slope·t + offset */
interface Line {
  slope: Node;
  offset: Node;
}
interface Wave extends Line {
  f: "sin" | "cos" | "exp";
}
/** k · the lines · the wave */
interface Term {
  k: Node;
  lines: Line[];
  waves: Wave[];
}

const MOST_TERMS = 8;

/** `n` as a sum of such products, or undefined. */
function terms(n: Node, t: string): Term[] | undefined {
  if (!mentions(n, t)) return [{ k: n, lines: [], waves: [] }];
  if (n.t === "neg") return terms(n.a, t)?.map((a) => ({ ...a, k: neg(a.k) }));
  const line = linear(n, t);
  if (line) return [{ k: num(1), lines: [line], waves: [] }];
  if (n.t === "call") {
    if (n.f === "Math.pow" || n.f === "BuiltIn.pow")
      return raised(n.args[0], n.args[1], t);
    const f = WAVES[n.f];
    const inside = f && linear(n.args[0], t);
    return inside && [{ k: num(1), lines: [], waves: [{ f, ...inside }] }];
  }
  if (n.t !== "bin") return undefined;
  if (n.op === "**") return raised(n.a, n.b, t);
  const a = terms(n.a, t);
  if (!a) return undefined;
  if (n.op === "/") {
    if (mentions(n.b, t)) return undefined;
    return a.map((p) => ({ ...p, k: bin("/", p.k, n.b) }));
  }
  const b = terms(n.b, t);
  if (!b) return undefined;
  if (n.op === "*") return times(a, b);
  return [...a, ...(n.op === "+" ? b : b.map((p) => ({ ...p, k: neg(p.k) })))];
}
const WAVES: Record<string, Wave["f"] | undefined> = {
  "BuiltIn.sin": "sin",
  "BuiltIn.cos": "cos",
  "Math.exp": "exp",
  "BuiltIn.exp": "exp",
};

function times(a: Term[], b: Term[]): Term[] | undefined {
  if (a.length * b.length > MOST_TERMS) return undefined;
  return a.flatMap((p) =>
    b.map((q) => ({
      k: bin("*", p.k, q.k),
      lines: [...p.lines, ...q.lines],
      waves: [...p.waves, ...q.waves],
    }))
  );
}

function raised(base: Node, power: Node, t: string): Term[] | undefined {
  if (!mentions(base, t)) {
    const l = linear(power, t);
    if (!l || base.t !== "num" || !(base.v > 0)) return undefined;
    const log = num(Math.log(base.v));
    const wave: Wave = {
      f: "exp",
      slope: bin("*", l.slope, log),
      offset: bin("*", l.offset, log),
    };
    return [{ k: num(1), lines: [], waves: [wave] }];
  }
  if (power.t !== "num" || (power.v !== 2 && power.v !== 3)) return undefined;
  const one = terms(base, t);
  const two = one && times(one, one);
  return power.v === 2 ? two : two && times(two, one);
}

/** Reads `return …;`, with names given to parts of it first. */
function body(text: string): Node | undefined {
  const env = new Map<string, Node>();
  for (const line of text.trim().split("\n")) {
    if (/^var [\w,]+;$/.test(line)) continue;
    const [, name, value] = /^(?:(_\d+)=|return )(.*);$/.exec(line) ?? [];
    const n = value === undefined ? undefined : parse(value, env);
    if (!n) return undefined;
    if (name === undefined) return n;
    env.set(name, n);
  }
  return undefined;
}

/**
 * For the body of f(t): what to add up, in calls to `exactAreas`, and what to
 * hand over for it. `at` is the name of the function that is made.
 */
export function exactArea(text: string, t: string) {
  const n = body(namePlaces(text));
  const all = n && terms(n, t);
  if (!all || all.length > MOST_TERMS) return undefined;
  const given: string[] = [];
  const give = (value: Node) => {
    if (value.t === "num") return print(value);
    // The parser marks names that are not Desmos's own.
    const text = print(value).replace(/\$(?=[A-Za-z])/g, "");
    return `g${given.push(unnamePlaces(text))}`;
  };
  const line = (l: Line) => `${give(l.slope)},${give(l.offset)}`;
  const sum: string[] = [];
  for (const { k, lines, waves } of all) {
    if (waves.length > 1 || lines.length > (waves.length ? 1 : 3))
      return undefined;
    let area: string;
    if (waves.length > 0) {
      const wave = `c,h,${line(waves[0])}`;
      area = `A.${waves[0].f}(${wave},${lines[0] ? line(lines[0]) : "0,1"})`;
    } else area = `A.power(c,h,${lines.map(line).join(",")})`;
    sum.push(`${give(k)}*${area.replace("h,)", "h)")}`);
  }
  return { sum: sum.join("+"), given };
}

/** ∫ s·sin(αs) ds from −h to h is 2h² times this, of u = αh. */
function j1(u: number, sin: (x: number) => number) {
  if (Math.abs(u) > 1) return (sin(u) - u * Math.cos(u)) / (u * u);
  return series(u, -1);
}
function series(u: number, sign: 1 | -1) {
  let term = u / 3;
  let sum = term;
  for (let k = 1; k < 12; k++) {
    term *= (sign * u * u) / (2 * k * (2 * k + 3));
    sum += term;
  }
  return sum;
}

/**
 * The areas from c − h to c + h, of a wave with slope a and offset b, times
 * the line p·t + q.
 */
export function exactAreas(builtIn: {
  sin: (x: number) => number;
  cos: (x: number) => number;
}) {
  const { sin, cos } = builtIn;
  const share = (u: number) => (u === 0 ? 1 : sin(u) / u);
  return {
    sin(c: number, h: number, a: number, b: number, p: number, q: number) {
      const at = a * c + b;
      const all = (p * c + q) * 2 * h * share(a * h) * sin(at);
      return p === 0 ? all : all + p * cos(at) * 2 * h * h * j1(a * h, sin);
    },
    cos(c: number, h: number, a: number, b: number, p: number, q: number) {
      const at = a * c + b;
      const all = (p * c + q) * 2 * h * share(a * h) * cos(at);
      return p === 0 ? all : all - p * sin(at) * 2 * h * h * j1(a * h, sin);
    },
    exp(c: number, h: number, a: number, b: number, p: number, q: number) {
      const at = a * c + b;
      const u = a * h;
      const v = Math.abs(u);
      if (v < 1) {
        const e = Math.exp(at);
        const all = (p * c + q) * 2 * h * (u === 0 ? 1 : Math.sinh(u) / u) * e;
        return p === 0 ? all : all + p * e * 2 * h * h * series(u, 1);
      }
      const high = Math.exp(at + v);
      const low = Math.exp(at - v);
      const all = ((p * c + q) * h * (high - low)) / v;
      if (p === 0) return all;
      const turn = ((v - 1) * high + (v + 1) * low) / (v * u);
      return all + p * h * h * turn;
    },
    /** One to three lines, or none. */
    power(c: number, h: number, ...l: number[]) {
      const [p, q, r, s, v, w] = l;
      if (l.length === 0) return 2 * h;
      const one = p * c + q;
      if (l.length === 2) return 2 * h * one;
      const two = r * c + s;
      const third = (h * h) / 3;
      if (l.length === 4) return 2 * h * (one * two + p * r * third);
      const three = v * c + w;
      return (
        2 *
        h *
        (one * two * three +
          third * (p * r * three + p * v * two + r * v * one))
      );
    },
  };
}
