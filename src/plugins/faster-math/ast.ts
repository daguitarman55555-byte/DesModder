/**
 * The small language Desmos's compiler writes loop bodies in: arithmetic on
 * numbers, calls to its built-in functions, and conditions, which are read as
 * calls to the helpers named in CHOICES. Anything else (a list, a string) is
 * refused with `undefined`, so the caller leaves that loop
 * as Desmos wrote it.
 */
export type Node =
  | { t: "num"; v: number }
  | { t: "id"; name: string }
  | { t: "neg"; a: Node }
  | { t: "bin"; op: BinOp; a: Node; b: Node }
  | { t: "call"; f: string; args: Node[] };
export type BinOp = "+" | "-" | "*" | "/" | "**";

export const num = (v: number): Node => ({ t: "num", v });
export const id = (name: string): Node => ({ t: "id", name });
export const call = (f: string, ...args: Node[]): Node => ({
  t: "call",
  f,
  args,
});
export function neg(a: Node): Node {
  if (a.t === "num") return num(-a.v);
  if (a.t === "neg") return a.a;
  return { t: "neg", a };
}

/** A binary operation, worked out now when both sides are plain integers. */
export function bin(op: BinOp, a: Node, b: Node): Node {
  if (a.t === "num" && b.t === "num") {
    const v =
      op === "+"
        ? a.v + b.v
        : op === "-"
          ? a.v - b.v
          : op === "*"
            ? a.v * b.v
            : NaN;
    // Integers only: folding 0.1+0.2 is harmless, but folding must never
    // change which numbers are rounded.
    if (Number.isSafeInteger(a.v) && Number.isSafeInteger(b.v))
      if (Number.isSafeInteger(v)) return num(v);
  }
  if (op === "*") {
    if (a.t === "num" && a.v === 1) return b;
    if (b.t === "num" && b.v === 1) return a;
  }
  if (op === "/" && b.t === "num" && b.v === 1) return a;
  if (op === "+" && a.t === "num" && a.v === 0) return b;
  if ((op === "+" || op === "-") && b.t === "num" && b.v === 0) return a;
  return { t: "bin", op, a, b };
}

const TOKEN =
  /\s*(?:((?:\d+\.?\d*|\.\d+)(?:e[+-]?\d+)?)|([A-Za-z_$][\w$]*(?:\.[A-Za-z_$][\w$]*)*(?:\[\d+\])?)|(\*\*|===|!==|>=|<=|&&|\|\||[-+*/(),<>?:]))/y;

function tokenize(src: string): string[] | undefined {
  const out: string[] = [];
  TOKEN.lastIndex = 0;
  let end = 0;
  while (end < src.length) {
    TOKEN.lastIndex = end;
    const m = TOKEN.exec(src);
    if (!m) return src.slice(end).trim() === "" ? out : undefined;
    out.push(m[1] ?? m[2] ?? m[3]);
    end = TOKEN.lastIndex;
  }
  return out;
}

/** Names that stand for a value fixed for the whole compiled function. */
const isName = (s: string) => /^[A-Za-z_$][\w$]*$/.test(s);
const isConstantSlot = (s: string) => /^_C\[\d+\]$/.test(s);
const COMPARE: Record<string, string> = {
  ">": "_gt",
  ">=": "_ge",
  "<": "_lt",
  "<=": "_le",
  "===": "_eq",
  "!==": "_ne",
};
/** a > b and the like, as calls, so every other step can treat them as one. */
export const COMPARISONS = new Set(Object.values(COMPARE));
export const CHOICES = `
function _gt(a,b){return a>b}
function _ge(a,b){return a>=b}
function _lt(a,b){return a<b}
function _le(a,b){return a<=b}
function _eq(a,b){return a===b}
function _ne(a,b){return a!==b}
function _and(a,b){return a&&b}
function _or(a,b){return a||b}
function _if(c,a,b){return c?a:b}
`;
const isPureCall = (s: string) => /^(BuiltIn|Math)\.[A-Za-z_]\w*$/.test(s);

/**
 * A curve's own place in a list, as Desmos's list functions write it, is one
 * number for the whole call. The parser takes it for a name.
 */
export const namePlaces = (src: string) =>
  src.replace(/\(_C\[(\d+)\]\)\[(dsm_\w+)-1\]/g, "at_$1_$2");
export const unnamePlaces = (src: string) =>
  src.replace(/(?<![\w$])at_(\d+)_(dsm_\w+)/g, "(_C[$1])[$2-1]");

class Refused extends Error {}

/**
 * A variable's name inside the generated code. Desmos passes a graph's own
 * variables under their own names, and one called b must not meet a local of
 * ours called b.
 */
const inner = (name: string) => (name.startsWith("_") ? name : `$${name}`);
export const outer = (name: string) => name.replace(/^\$/, "");

export function parse(
  src: string,
  env: ReadonlyMap<string, Node> = new Map()
): Node | undefined {
  const found = tokenize(src);
  if (!found) return undefined;
  const toks: string[] = found;
  let p = 0;
  const eat = (s: string) => {
    if (toks[p++] !== s) throw new Refused();
  };
  function choice(): Node {
    const c = either();
    if (toks[p] !== "?") return c;
    p++;
    const a = choice();
    eat(":");
    return call("_if", c, a, choice());
  }
  function either(): Node {
    let a = both();
    while (toks[p] === "||") {
      p++;
      a = call("_or", a, both());
    }
    return a;
  }
  function both(): Node {
    let a = comparison();
    while (toks[p] === "&&") {
      p++;
      a = call("_and", a, comparison());
    }
    return a;
  }
  function comparison(): Node {
    const a = sum();
    const f = COMPARE[toks[p]];
    if (!f) return a;
    p++;
    return call(f, a, sum());
  }
  function sum(): Node {
    let a = product();
    while (toks[p] === "+" || toks[p] === "-") {
      const op = toks[p++] as BinOp;
      a = bin(op, a, product());
    }
    return a;
  }
  function product(): Node {
    let a = unary();
    while (toks[p] === "*" || toks[p] === "/") {
      const op = toks[p++] as BinOp;
      a = bin(op, a, unary());
    }
    return a;
  }
  function unary(): Node {
    if (toks[p] === "-") {
      p++;
      return neg(unary());
    }
    const a = atom();
    if (toks[p] === "**") {
      p++;
      return { t: "bin", op: "**", a, b: unary() };
    }
    return a;
  }
  function atom(): Node {
    const s = toks[p++];
    if (s === undefined) throw new Refused();
    if (s === "(") {
      const a = choice();
      eat(")");
      return a;
    }
    if (/^[\d.]/.test(s)) return num(Number(s));
    if (toks[p] === "(") {
      if (!isPureCall(s)) throw new Refused();
      p++;
      const args: Node[] = [];
      if (toks[p] !== ")") {
        args.push(choice());
        while (toks[p] === ",") {
          p++;
          args.push(choice());
        }
      }
      eat(")");
      return call(s, ...args);
    }
    if (s === "Infinity" || s === "NaN") return num(Number(s));
    if (isConstantSlot(s)) return id(s);
    if (!isName(s)) throw new Refused();
    return env.get(s) ?? id(inner(s));
  }
  try {
    const out = choice();
    return p === toks.length ? out : undefined;
  } catch (e) {
    if (e instanceof Refused) return undefined;
    throw e;
  }
}

export function print(n: Node): string {
  switch (n.t) {
    case "num":
      return n.v < 0 || Object.is(n.v, -0) ? `(-${-n.v})` : `${n.v}`;
    case "id":
      return n.name;
    case "neg":
      return `(-${print(n.a)})`;
    case "bin":
      return `(${print(n.a)}${n.op}${print(n.b)})`;
    case "call":
      return `${n.f}(${n.args.map(print).join(",")})`;
  }
}

/** How many operations `n` takes when printed in full, stopping at `limit`. */
export function size(n: Node, limit = 2000): number {
  let left = limit;
  (function walk(m: Node) {
    if (left-- <= 0) return;
    if (m.t === "neg") walk(m.a);
    else if (m.t === "bin") {
      walk(m.a);
      walk(m.b);
    } else if (m.t === "call") m.args.forEach(walk);
  })(n);
  return limit - Math.max(left, 0);
}

export function names(n: Node, out = new Set<string>()): Set<string> {
  if (n.t === "id") out.add(n.name);
  else if (n.t === "neg") names(n.a, out);
  else if (n.t === "bin") {
    names(n.a, out);
    names(n.b, out);
  } else if (n.t === "call") n.args.forEach((a) => names(a, out));
  return out;
}

export function mentions(n: Node, name: string): boolean {
  switch (n.t) {
    case "num":
      return false;
    case "id":
      return n.name === name;
    case "neg":
      return mentions(n.a, name);
    case "bin":
      return mentions(n.a, name) || mentions(n.b, name);
    case "call":
      return n.args.some((a) => mentions(a, name));
  }
}

/** `n` as slope·index + offset, both free of the index. */
export function linear(
  n: Node,
  index: string
): { slope: Node; offset: Node } | undefined {
  if (!mentions(n, index)) return { slope: num(0), offset: n };
  if (n.t === "id") return { slope: num(1), offset: num(0) };
  if (n.t === "neg") {
    const a = linear(n.a, index);
    return a && { slope: neg(a.slope), offset: neg(a.offset) };
  }
  if (n.t !== "bin") return undefined;
  const a = linear(n.a, index);
  const b = linear(n.b, index);
  if (!a || !b) return undefined;
  switch (n.op) {
    case "+":
    case "-":
      return {
        slope: bin(n.op, a.slope, b.slope),
        offset: bin(n.op, a.offset, b.offset),
      };
    case "*": {
      const [k, l] = mentions(n.a, index) ? [n.b, a] : [n.a, b];
      if (mentions(k, index)) return undefined;
      return { slope: times(l.slope, k), offset: times(l.offset, k) };
    }
    case "/":
      if (mentions(n.b, index)) return undefined;
      return { slope: over(a.slope, n.b), offset: over(a.offset, n.b) };
    default:
      return undefined;
  }
}
const isZero = (n: Node) => n.t === "num" && n.v === 0;
const times = (a: Node, k: Node) => (isZero(a) ? num(0) : bin("*", a, k));
const over = (a: Node, k: Node) => (isZero(a) ? num(0) : bin("/", a, k));

/** `n` with every part that `swap` answers for put in its place. */
export function replaceParts(
  n: Node,
  swap: (part: Node) => Node | undefined
): Node {
  const other = swap(n);
  if (other) return other;
  switch (n.t) {
    case "num":
    case "id":
      return n;
    case "neg":
      return neg(replaceParts(n.a, swap));
    case "bin":
      return bin(n.op, replaceParts(n.a, swap), replaceParts(n.b, swap));
    case "call":
      return call(n.f, ...n.args.map((a) => replaceParts(a, swap)));
  }
}
