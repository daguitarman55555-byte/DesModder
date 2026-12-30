import {
  type Node,
  bin,
  COMPARISONS,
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
 * number or a straight line, polynomials up to t³, and any one power of a
 * line, such as √t, t^x or 1/t. Everything but t may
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
/** A line to a power that does not change with t. */
interface Root extends Line {
  power: Node;
}
/** k · the lines · the wave, or k · the root */
interface Term {
  k: Node;
  lines: Line[];
  waves: Wave[];
  roots?: Root[];
}

const MOST_TERMS = 8;

/** `n` as a sum of such products, or undefined. */
function terms(n: Node, t: string): Term[] | undefined {
  if (!mentions(n, t)) return [{ k: n, lines: [], waves: [] }];
  if (n.t === "neg") return terms(n.a, t)?.map((a) => ({ ...a, k: neg(a.k) }));
  const line = linear(n, t);
  if (line) return [{ k: num(1), lines: [line], waves: [] }];
  if (n.t === "call") {
    if (n.f === "BuiltIn.sqrt" || n.f === "Math.sqrt")
      return root(n.args[0], num(0.5), t);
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
    if (mentions(n.b, t)) return over(a, n.b, t);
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

function root(base: Node, power: Node, t: string): Term[] | undefined {
  const l = linear(base, t);
  return l && [{ k: num(1), lines: [], waves: [], roots: [{ ...l, power }] }];
}

/** a/b, where a is a number and b is a line to some power. */
function over(a: Term[], b: Node, t: string): Term[] | undefined {
  const bare = (p: Term) => !p.lines.length && !p.waves.length && !p.roots;
  if (!a.every(bare)) return undefined;
  let below: Term[] | undefined;
  if (linear(b, t)) below = root(b, num(1), t);
  else if (b.t === "call" && b.f.endsWith(".sqrt")) below = terms(b, t);
  else if (b.t === "bin" && b.op === "**") below = root(b.a, b.b, t);
  else if (b.t === "call" && b.f.endsWith(".pow"))
    below = root(b.args[0], b.args[1], t);
  const [r] = below?.[0].roots ?? [];
  if (!r || mentions(r.power, t)) return undefined;
  const roots = [{ ...r, power: neg(r.power) }];
  return a.map((p) => ({ ...p, roots }));
}

function times(a: Term[], b: Term[]): Term[] | undefined {
  if (a.length * b.length > MOST_TERMS) return undefined;
  return a.flatMap((p) =>
    b.map((q) => ({
      k: bin("*", p.k, q.k),
      lines: [...p.lines, ...q.lines],
      waves: [...p.waves, ...q.waves],
      roots:
        (p.roots ?? q.roots)
          ? [...(p.roots ?? []), ...(q.roots ?? [])]
          : undefined,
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
  if (power.t !== "num" || (power.v !== 2 && power.v !== 3))
    return mentions(power, t) ? undefined : root(base, power, t);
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
  for (const { k, lines, waves, roots = [] } of all) {
    if (waves.length > 1 || lines.length > (waves.length ? 1 : 3))
      return undefined;
    if (roots.length > 0) {
      if (roots.length > 1 || lines.length + waves.length > 0) return undefined;
      const [r] = roots;
      sum.push(`${give(k)}*A.root(c,h,${line(r)},${give(r.power)})`);
      continue;
    }
    let area: string;
    if (waves.length > 0) {
      const wave = `c,h,${line(waves[0])}`;
      area = `A.${waves[0].f}(${wave},${lines[0] ? line(lines[0]) : "0,1"})`;
    } else area = `A.power(c,h,${lines.map(line).join(",")})`;
    sum.push(`${give(k)}*${area.replace("h,)", "h)")}`);
  }
  return { sum: sum.join("+"), given };
}

/**
 * The slope of the one wave in the body of f(t), as cos(xt) has x, or
 * undefined if there is none, or if there are more.
 */
export function waveSlope(text: string, t: string) {
  const n = body(namePlaces(text));
  const slopes = new Set<string>();
  let odd = false;
  const visit = (n: Node) => {
    if (n.t === "neg") visit(n.a);
    else if (n.t === "bin") {
      visit(n.a);
      visit(n.b);
    } else if (n.t === "call") {
      n.args.forEach(visit);
      const f = WAVES[n.f];
      if (!f || f === "exp" || !mentions(n, t)) return;
      const l = linear(n.args[0], t);
      if (l) slopes.add(print(l.slope));
      else odd = true;
    }
  };
  if (n) visit(n);
  if (odd || slopes.size !== 1) return undefined;
  return unnamePlaces([...slopes][0].replace(/\$(?=[A-Za-z])/g, ""));
}

/** The functions that jump or bend where a line reaches a whole number. */
const STEPS: Record<string, number | undefined> = {
  "Math.floor": 0,
  "BuiltIn.floor": 0,
  "Math.ceil": 0,
  "BuiltIn.ceil": 0,
  "Math.round": 0.5,
  "BuiltIn.round": 0.5,
};
const AT_ZERO = new Set(["Math.abs", "BuiltIn.abs", "BuiltIn.sign"]);

/**
 * Where f(t) jumps or bends, as slope, offset, period in turn: at each t with
 * slope·t + offset a multiple of the period, or 0 if that is infinite. Not all
 * of them need be found. Undefined if there are none.
 */
export function kinksOf(text: string, t: string) {
  const n = body(namePlaces(text));
  const found = new Set<string>();
  const place = (n: Node, period: Node, shift = 0) => {
    const l = linear(n, t);
    if (!l || (l.slope.t === "num" && l.slope.v === 0)) return;
    const offset = bin("+", l.offset, num(shift));
    found.add([l.slope, offset, period].map(print).join(","));
  };
  const visit = (n: Node) => {
    if (n.t === "neg") visit(n.a);
    else if (n.t === "bin") {
      visit(n.a);
      visit(n.b);
    } else if (n.t === "call") {
      n.args.forEach(visit);
      const [a, b] = n.args;
      const shift = STEPS[n.f];
      if (shift !== undefined && n.args.length === 1) place(a, num(1), shift);
      else if (AT_ZERO.has(n.f)) place(a, num(Infinity));
      else if (n.f === "BuiltIn.mod" && !mentions(b, t)) place(a, b);
      else if (COMPARISONS.has(n.f)) place(bin("-", a, b), num(Infinity));
    }
  };
  if (n) visit(n);
  if (found.size === 0 || found.size > 6) return undefined;
  const all = [...found].join(",").replace(/\$(?=[A-Za-z])/g, "");
  return unnamePlaces(all);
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
    /**
     * (a·t + b)^p, or NaN where the formula loses digits, or f is not
     * defined all the way.
     */
    root(c: number, h: number, a: number, b: number, p: number) {
      const from = a * (c - h) + b;
      const to = a * (c + h) + b;
      if (p === -1)
        return from * to > 0 ? Math.log1p((to - from) / from) / a : NaN;
      if (!(from >= 0 && to >= 0) || !(p > -1 || from * to > 0)) return NaN;
      const [first, last] = [from ** (p + 1), to ** (p + 1)];
      const all = last - first;
      const kept = Math.abs(all) >= 0.5 * Math.max(first, last);
      return kept ? all / ((p + 1) * a) : NaN;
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
