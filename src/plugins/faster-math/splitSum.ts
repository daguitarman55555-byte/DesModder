/**
 * Ways to write a term as a few simpler ones, each of which has a shortcut of
 * its own where the whole has none.
 */
import {
  type Node,
  bin,
  call,
  id,
  linear,
  mentions,
  num,
  print,
  replaceParts,
} from "./ast";
import type { Piece, Wave } from "./pieces";

const SIN = "BuiltIn.sin";
const COS = "BuiltIn.cos";
/** Three waves make four, and more are rare. */
const MOST_WAVES = 3;

/** a ± b, which is exactly zero where the two are the same. */
function combine(op: "+" | "-", a: Node, b: Node): Node {
  if (op === "-" && print(a) === print(b)) return num(0);
  return bin(op, a, b);
}

function addWaves(op: "+" | "-", f: string, a: Wave, b: Wave): Wave {
  const slope = combine(op, a.slope, b.slope);
  const exact =
    slope.t === "num" ||
    print(a.slope) === print(b.slope) ||
    a.low !== undefined ||
    b.low !== undefined;
  const right = op === "+" ? b.slope : { t: "neg" as const, a: b.slope };
  return {
    f,
    slope,
    offset: combine(op, a.offset, b.offset),
    ...(exact ? {} : { low: call("_se", a.slope, right) }),
  };
}

/**
 * A product of two or three waves as a sum of single ones:
 * 2 sin a sin b = cos(a − b) − cos(a + b), and so on.
 */
export function unmixWaves(p: Piece, index: string): Piece[] | undefined {
  if (p.waves.length < 2 || p.waves.length > MOST_WAVES) return undefined;
  if (p.factorials.length + p.chooses.length > 0) return undefined;
  let sums: { by: number; wave: Wave }[] = [{ by: 1, wave: p.waves[0] }];
  for (const b of p.waves.slice(1))
    sums = sums.flatMap(({ by, wave: a }) => {
      const same = a.f === b.f;
      const f = same ? COS : SIN;
      const minus = addWaves("-", f, a, b);
      const plus = addWaves("+", f, a, b);
      const [m, q] =
        a.f === SIN && b.f === SIN
          ? [1, -1]
          : a.f === COS && b.f === SIN
            ? [-1, 1]
            : [1, 1];
      return [
        { by: (by * m) / 2, wave: minus },
        { by: (by * q) / 2, wave: plus },
      ];
    });
  const others = [
    ...p.geometrics.map((g) =>
      g.base ? call("BuiltIn.pow", g.base, line(g)) : call("Math.exp", line(g))
    ),
    ...p.powers.map((q) => q.value),
    ...p.rest,
  ];
  const calm = others.reduce((a, b) => bin("*", a, b), num(1));
  return sums.map(({ by, wave }) => {
    const steady = wave.slope.t === "num" && wave.slope.v === 0;
    const scale = bin("*", p.scale, num(by));
    if (steady)
      return {
        ...p,
        scale: bin("*", scale, call(wave.f, wave.offset)),
        waves: [],
        direct: calm,
      };
    const swing = call(wave.f, line(wave));
    return { ...p, scale, waves: [wave], direct: bin("*", calm, swing) };
  });

  function line({ slope, offset }: { slope: Node; offset: Node }) {
    return bin("+", bin("*", slope, id(index)), offset);
  }
}

/** More classes than this are more sums than they save. */
const MOST_CLASSES = 12;
const REMAINDER = "BuiltIn.mod";
const FLOOR = "Math.floor";
const CEIL = "Math.ceil";

const gcd = (a: number, b: number): number => (b === 0 ? a : gcd(b, a % b));

/**
 * mod(i, M), ⌊i/M⌋ and ⌈i/M⌉ are plain formulas once i is known to be
 * M·k + r. Returns the term for each r from 0 to M − 1, in terms of k, or
 * undefined where the term holds none of these.
 */
export function byRemainder(term: Node, index: string): Node[] | undefined {
  let M = 1;
  /** The whole numbers a, b, m of (a·i + b)/m, if that is what this is. */
  const read = (n: Node) => {
    if (n.t !== "call" || !mentions(n, index)) return undefined;
    let [of] = n.args;
    let m = 1;
    if (n.f === REMAINDER) {
      if (n.args[1]?.t !== "num") return undefined;
      m = n.args[1].v;
    } else if (n.f === FLOOR || n.f === CEIL) {
      if (of.t !== "bin" || of.op !== "/" || of.b.t !== "num") return undefined;
      ({ v: m } = of.b);
      ({ a: of } = of);
    } else return undefined;
    const l = linear(of, index);
    if (l?.slope.t !== "num" || l.offset.t !== "num") return undefined;
    const [a, b] = [l.slope.v, l.offset.v];
    if (![a, b, m].every(Number.isInteger) || m < 1) return undefined;
    return m <= MOST_CLASSES ? { a, b, m } : undefined;
  };
  replaceParts(term, (n) => {
    const l = read(n);
    if (l) M = (M * l.m) / gcd(M, l.m);
    return undefined;
  });
  if (M === 1 || M > MOST_CLASSES) return undefined;
  const k = id(index);
  return Array.from({ length: M }, (_, r) =>
    replaceParts(term, (n) => {
      if (n.t === "id" && n.name === index)
        return bin("+", bin("*", num(M), k), num(r));
      const l = read(n);
      if (!l || n.t !== "call") return undefined;
      // (a(Mk + r) + b)/m = (aM/m)·k + (ar + b)/m, and aM/m is whole.
      const { a, b, m } = l;
      const at = a * r + b;
      if (n.f === REMAINDER) return num(((at % m) + m) % m);
      const part = n.f === FLOOR ? Math.floor(at / m) : Math.ceil(at / m);
      return bin("+", bin("*", num((a * M) / m), k), num(part));
    })
  );
}
