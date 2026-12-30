import {
  type Node,
  bin,
  call,
  linear,
  mentions,
  names,
  neg,
  num,
  print,
} from "./ast";

/** base^(slope·i + offset); no base means e, as Desmos writes Math.exp. */
export interface Geometric {
  base?: Node;
  slope: Node;
  offset: Node;
}
/** (slope·i + offset)!, multiplied in or divided out. */
export interface Factorial {
  slope: number;
  offset: number;
  power: 1 | -1;
}
export interface Wave {
  f: string;
  slope: Node;
  offset: Node;
  /** What rounding took off the slope, where it is a sum of two. */
  low?: Node;
}
/** (slope·i + offset)^power, with plain numbers. */
export interface Power {
  slope: number;
  offset: number;
  power: number;
  value: Node;
}

/**
 * One product inside the sum, sorted by how each factor changes from a term
 * to the next. `direct` is the same product as Desmos wrote it, less `scale`.
 */
export interface Piece {
  /** Everything that is the same in every term. */
  scale: Node;
  geometrics: Geometric[];
  factorials: Factorial[];
  /** n choose i, by n. */
  chooses: Node[];
  waves: Wave[];
  powers: Power[];
  /** Factors with no known shortcut, worked out afresh for each term. */
  rest: Node[];
  direct: Node;
}

/** curve·i² + slope·i + offset, inside a sine or cosine. */
export interface Curved extends Wave {
  curve: Node;
}

/** Offsets past this would lose digits when (i + c)² is multiplied out. */
const SMALL_OFFSET = 16;

/** `n` as a square in the index, or undefined, also if it is a line. */
function squareIn(n: Node, index: string): Omit<Curved, "f"> | undefined {
  type Square = Omit<Curved, "f">;
  const times = (a: Node, k: Node) =>
    a.t === "num" && a.v === 0 ? num(0) : bin("*", a, k);
  const product = (a: Node, b: Node): Square | undefined => {
    const [p, q] = [linear(a, index), linear(b, index)];
    if (!p || !q) return undefined;
    for (const { offset } of [p, q])
      if (offset.t !== "num" || Math.abs(offset.v) > SMALL_OFFSET)
        return undefined;
    return {
      curve: bin("*", p.slope, q.slope),
      slope: bin("+", times(p.offset, q.slope), times(q.offset, p.slope)),
      offset: bin("*", p.offset, q.offset),
    };
  };
  const read = (n: Node): Square | undefined => {
    const l = linear(n, index);
    if (l) return { curve: num(0), ...l };
    const each = (s: Square | undefined, f: (n: Node) => Node) =>
      s && { curve: f(s.curve), slope: f(s.slope), offset: f(s.offset) };
    if (n.t === "neg") return each(read(n.a), neg);
    const raised = asPower(n);
    if (raised) {
      const { base, exponent } = raised;
      return exponent.t === "num" && exponent.v === 2
        ? product(base, base)
        : undefined;
    }
    if (n.t !== "bin") return undefined;
    const { op } = n;
    if (op === "*") {
      if (!mentions(n.b, index)) return each(read(n.a), (a) => times(a, n.b));
      if (!mentions(n.a, index)) return each(read(n.b), (b) => times(b, n.a));
      return product(n.a, n.b);
    }
    if (op === "/") {
      if (mentions(n.b, index)) return undefined;
      return each(read(n.a), (a) =>
        a.t === "num" && a.v === 0 ? a : bin("/", a, n.b)
      );
    }
    const [a, b] = [read(n.a), read(n.b)];
    if (!a || !b) return undefined;
    return {
      curve: bin(op, a.curve, b.curve),
      slope: bin(op, a.slope, b.slope),
      offset: bin(op, a.offset, b.offset),
    };
  };
  const s = read(n);
  return s && mayVary(s.curve) ? s : undefined;
}

/** sin(x·i²) and the like, which turn by steps that turn themselves. */
export function curvedWave(n: Node, index: string): Curved | undefined {
  if (n.t !== "call" || (n.f !== "BuiltIn.sin" && n.f !== "BuiltIn.cos"))
    return undefined;
  const s = squareIn(n.args[0], index);
  return s && { f: n.f, ...s };
}

/** The value depends on nothing that changes between calls. */
export function isFixed(n: Node, index: string) {
  for (const name of names(n))
    if (name !== index && !name.startsWith("_C[")) return false;
  return true;
}

/** Splits a + b − c into signed parts, and (a + b)·k where k is one factor. */
export function addends(n: Node, sign: 1 | -1 = 1): [Node, 1 | -1][] {
  const flip = -sign as 1 | -1;
  if (n.t === "neg") return addends(n.a, flip);
  if (n.t === "bin" && (n.op === "+" || n.op === "-"))
    return [...addends(n.a, sign), ...addends(n.b, n.op === "+" ? sign : flip)];
  return [[n, sign]];
}

type Call = Extract<Node, { t: "call" }>;
const isPow = (n: Node): n is Call =>
  n.t === "call" && (n.f === "BuiltIn.pow" || n.f === "Math.pow");

export function sortFactors(term: Node, sign: 1 | -1, index: string): Piece {
  const piece: Piece = {
    scale: num(sign),
    geometrics: [],
    factorials: [],
    chooses: [],
    waves: [],
    powers: [],
    rest: [],
    direct: num(1),
  };
  const place = (n: Node, power: 1 | -1) => {
    piece.direct = bin(power === 1 ? "*" : "/", piece.direct, n);
  };
  const rest = (n: Node, power: 1 | -1) => {
    place(n, power);
    piece.rest.push(power === 1 ? n : bin("/", num(1), n));
  };
  function walk(n: Node, power: 1 | -1) {
    if (!mentions(n, index)) {
      piece.scale = bin(power === 1 ? "*" : "/", piece.scale, n);
      return;
    }
    if (n.t === "neg") {
      piece.scale = neg(piece.scale);
      walk(n.a, power);
      return;
    }
    if (n.t === "bin" && n.op === "*") {
      walk(n.a, power);
      walk(n.b, power);
      return;
    }
    if (n.t === "bin" && n.op === "/") {
      walk(n.a, power);
      walk(n.b, -power as 1 | -1);
      return;
    }
    const raised = asPower(n);
    if (raised) {
      const { base, exponent } = raised;
      if (!mentions(base, index)) {
        const e = linear(exponent, index);
        if (e && mayVary(e.slope)) {
          place(n, power);
          piece.geometrics.push({
            base,
            slope: power === 1 ? e.slope : neg(e.slope),
            offset: power === 1 ? e.offset : neg(e.offset),
          });
          return;
        }
      } else if (exponent.t === "num" && Number.isInteger(exponent.v)) {
        if (asLine(base)) {
          placeLine(base, power * exponent.v, n, power);
          return;
        }
        // (x^i)^2 is x^i twice. Sums inside stay whole.
        const k = exponent.v;
        if (k >= 1 && k <= 4 && splits(base)) {
          for (let j = 0; j < k; j++) walk(base, power);
          return;
        }
      }
      rest(n, power);
      return;
    }
    if (asLine(n)) {
      placeLine(n, power, n, power);
      return;
    }
    if (n.t !== "call") {
      rest(n, power);
      return;
    }
    if (n.f === "Math.exp" || n.f === "BuiltIn.exp") {
      const e = linear(n.args[0], index);
      if (!e || !mayVary(e.slope)) {
        rest(n, power);
        return;
      }
      place(n, power);
      piece.geometrics.push({
        slope: power === 1 ? e.slope : neg(e.slope),
        offset: power === 1 ? e.offset : neg(e.offset),
      });
      return;
    }
    if (n.f === "BuiltIn.factorial") {
      const l = asLine(n.args[0]);
      if (!l || l.slope < 1 || l.slope > 6) {
        rest(n, power);
        return;
      }
      if (!Number.isInteger(l.slope) || !Number.isInteger(l.offset)) {
        rest(n, power);
        return;
      }
      place(n, power);
      piece.factorials.push({ ...l, power });
      return;
    }
    if (n.f === "BuiltIn.nCr" && power === 1) {
      const [top, bottom] = n.args;
      if (
        mentions(top, index) ||
        bottom.t !== "id" ||
        piece.chooses.length > 0
      ) {
        rest(n, power);
        return;
      }
      place(n, power);
      piece.chooses.push(top);
      return;
    }
    if ((n.f === "BuiltIn.sin" || n.f === "BuiltIn.cos") && power === 1) {
      const e = linear(n.args[0], index);
      if (!e || !mayVary(e.slope)) {
        rest(n, power);
        return;
      }
      place(n, power);
      piece.waves.push({ f: n.f, ...e });
      return;
    }
    rest(n, power);
  }
  function asLine(n: Node) {
    const l = linear(n, index);
    if (!l || l.slope.t !== "num" || l.offset.t !== "num") return undefined;
    if (l.slope.v === 0) return undefined;
    return { slope: l.slope.v, offset: l.offset.v };
  }
  function placeLine(line: Node, k: number, whole: Node, power: 1 | -1) {
    const l = asLine(line)!;
    place(whole, power);
    piece.powers.push({
      ...l,
      power: k,
      value: power === 1 ? whole : bin("/", num(1), whole),
    });
  }
  function splits(n: Node): boolean {
    if (n.t === "neg") return true;
    if (n.t === "bin") return n.op === "*" || n.op === "/";
    return n.t === "call" && SPLITS.has(n.f);
  }
  walk(term, 1);
  return piece;
}

/** Calls that are products of a known kind, so their powers are too. */
const SPLITS = new Set([
  "BuiltIn.pow",
  "Math.pow",
  "Math.exp",
  "BuiltIn.factorial",
  "BuiltIn.nCr",
  "BuiltIn.sin",
  "BuiltIn.cos",
]);

const mayVary = (slope: Node) => !(slope.t === "num" && slope.v === 0);

function asPower(n: Node) {
  if (n.t === "bin" && n.op === "**") return { base: n.a, exponent: n.b };
  if (isPow(n)) return { base: n.args[0], exponent: n.args[1] };
  return undefined;
}

/** Everything but the scale is the same on every call. */
export const isFixedPiece = (p: Piece, index: string) =>
  isFixed(p.direct, index);

/** Whether a piece has work that need not be redone for every term. */
export function hasShortcut(p: Piece, index: string): boolean {
  return (
    p.geometrics.length + p.factorials.length > 0 ||
    p.chooses.length + p.waves.length > 0 ||
    costs(p.scale) ||
    p.rest.some((r) => hasSteadyPart(r, index) || curvedWave(r, index))
  );
}
/**
 * Work worth doing once instead of every term, however few they are. Plain
 * arithmetic is not: carrying the rounding along costs more than it saves.
 */
const costs = (n: Node) => hasCall(n);
function hasCall(n: Node): boolean {
  if (n.t === "neg") return hasCall(n.a);
  if (n.t === "bin") return hasCall(n.a) || hasCall(n.b);
  return n.t === "call";
}
function hasSteadyPart(n: Node, index: string): boolean {
  if (!mentions(n, index)) return costs(n);
  if (n.t === "neg") return hasSteadyPart(n.a, index);
  if (n.t === "bin")
    return hasSteadyPart(n.a, index) || hasSteadyPart(n.b, index);
  if (n.t === "call") return n.args.some((a) => hasSteadyPart(a, index));
  return false;
}

/**
 * Prints expressions for the inside of a loop. A part that does not change is
 * worked out once, before the loop, and a function call used twice is worked
 * out once a term.
 */
export class Printer {
  readonly before: string[] = [];
  private inside: string[] = [];
  private readonly known = new Map<string, string>();
  private readonly knownInside = new Map<string, string>();

  constructor(
    private readonly index: string,
    private readonly prefix: string
  ) {}

  steady(n: Node): string {
    if (n.t === "num" || n.t === "id") return print(n);
    const src = print(n);
    let name = this.known.get(src);
    if (!name) {
      name = `${this.prefix}h${this.known.size}`;
      this.known.set(src, name);
      this.before.push(`const ${name}=${src};`);
    }
    return name;
  }

  changing(n: Node): string {
    if (!mentions(n, this.index)) return this.steady(n);
    switch (n.t) {
      case "num":
      case "id":
        return print(n);
      case "neg":
        return `(-${this.changing(n.a)})`;
      case "bin":
        return `(${this.changing(n.a)}${n.op}${this.changing(n.b)})`;
      case "call": {
        const src = print(call(n.f, ...n.args));
        let name = this.knownInside.get(src);
        if (!name) {
          const args = n.args.map((a) => this.changing(a)).join(",");
          name = `${this.prefix}t${this.knownInside.size}`;
          this.knownInside.set(src, name);
          this.inside.push(`const ${name}=${n.f}(${args});`);
        }
        return name;
      }
    }
  }

  /** The statements `changing` has needed since the last time, in order. */
  takeInside() {
    const out = this.inside.join("");
    this.inside = [];
    this.knownInside.clear();
    return out;
  }
}
