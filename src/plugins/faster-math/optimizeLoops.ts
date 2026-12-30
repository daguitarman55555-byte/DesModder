/**
 * Rewrites the loops Desmos compiles for Σ and Π so that they stop repeating
 * work, without changing what they add up. Desmos calls this on the source of
 * every function it compiles, in its worker and in the page.
 *
 * A loop comes out of Desmos in one fixed shape (see `readLoop`). Where the
 * terms are understood, a function that finds the same total another way is
 * put in front of the loop; the loop itself stays, and still runs whenever
 * that function answers with something that is not a finite number. A loop of
 * any other shape is not touched.
 */
import {
  type Node,
  bin,
  call,
  id,
  mentions,
  namePlaces,
  names,
  neg,
  num,
  outer,
  parse,
  print,
  replaceParts,
  size,
  unnamePlaces,
} from "./ast";
import { emitPiece, emitProduct, HELPERS } from "./emitSum";
import { addends, hasShortcut, isFixed, sortFactors } from "./pieces";
import { mayCancel } from "./precise";
import { asNode, emitSmooth, FEWEST, fraction } from "./smoothSum";
import { byRemainder, unmixWaves } from "./splitSum";

export interface Optimized {
  /** Goes beside the compiled function: what is kept between its calls. */
  outside: string;
  source: string;
}

const LONG = 20_000;
const MAX_PIECES = 6;
const MAX_SIZE = 400;

interface Loop {
  index: string;
  lo: Node;
  loSrc: string;
  hiSrc: string;
  /** The line `}else{`, before which the shortcut goes. */
  elseLine: number;
  /** Each result with its expression in terms of `carried` and the index. */
  results: { into: string; value: Node }[];
  carried: { name: string; first: Node; next: Node }[];
}

export function optimizeLoops(source: string): Optimized {
  const named = namePlaces(source);
  if (named === source) return optimize(source);
  const { outside, source: text } = optimize(named);
  return { outside: unnamePlaces(outside), source: unnamePlaces(text) };
}

function optimize(source: string): Optimized {
  if (!source.includes("for(")) return { outside: "", source };
  const lines = source.split("\n");
  let outside = "";
  let count = 0;
  for (let i = 0; i < lines.length; i++) {
    const loop = readLoop(lines, i);
    const endless = lines[i].includes("<=(Infinity);");
    // Desmos takes a loop with no end for an empty one.
    if (endless) endlessStart(lines, i, loop);
    if (!loop) continue;
    const tag = `${loop.index}_${count++}`;
    const shortcut = shortcutFor(loop, tag);
    if (!shortcut) {
      if (endless) lines[loop.elseLine] = undefinedInstead(loop);
      continue;
    }
    outside += shortcut.outside;
    lines[loop.elseLine] = endless
      ? `}else if(${shortcut.test}){\n${undefinedInstead(loop)}`
      : `}else if(${shortcut.test}){\n}else{`;
  }
  if (outside === "") return { outside, source: lines.join("\n") };
  return { outside: HELPERS + outside, source: lines.join("\n") };
}

/** Desmos's own loop would never come back, so it is stepped over. */
const undefinedInstead = (loop: Loop) =>
  `}else if(true){\n${loop.results.map((r) => `${r.into}=NaN;`).join("")}\n}else{`;

/**
 * `if(lo>hi||!isFinite(hi−lo)){ …=(0); }else{` is what comes before a loop. A
 * sum with no last term is not empty, so the second test goes, and where the
 * loop cannot be understood its results are undefined, not 0.
 */
function endlessStart(lines: string[], at: number, loop: Loop | undefined) {
  let k = at - 1;
  while (k >= 0 && !(lines[k].startsWith("if(") && lines[k].endsWith("){")))
    k--;
  if (k < 0) return;
  if (loop) lines[k] = lines[k].replace(/\|\|!isFinite\(.*\)\{$/, "){");
  else
    for (let j = k + 1; lines[j] !== "}else{" && j < at; j++)
      lines[j] = lines[j].replace(/=\([^=]*\);$/, "=NaN;");
}

const FOR = /^for\((_\d+)=(.+);\1<=(.+);\1\+\+\) \{$/;

/**
 * Desmos writes
 *
 *     }else{
 *     _12=(0);                    what is carried, at the start
 *     for(_11=(1);_11<=_4;_11++) {
 *     _16=_12+…;                  the body
 *     if (_11<_4) {
 *     _12=_16;                    carried to the next term
 *     } else {
 *     _18=_16;                    the results
 *     }
 *     }
 *     }
 */
function readLoop(lines: string[], at: number): Loop | undefined {
  const head = FOR.exec(lines[at]);
  if (!head) return undefined;
  const [, index, loSrc, hiSrc] = head;
  const lo = parse(loSrc);
  if (!lo || !parse(hiSrc)) return undefined;

  const first = new Map<string, Node>();
  let elseLine = at - 1;
  for (; lines[elseLine] !== "}else{"; elseLine--) {
    const s = assignment(lines[elseLine] ?? "");
    const value = s && parse(s.value);
    if (!s || !value) return undefined;
    first.set(s.name, value);
  }

  const env = new Map<string, Node>();
  /** Reads assignments up to the line `end`, in the order they run. */
  const read = (from: number, end: string) => {
    const seen: [string, Node][] = [];
    let j = from;
    for (; lines[j] !== end; j++) {
      if (lines[j] === undefined) return undefined;
      for (const part of lines[j].split(";")) {
        if (part === "") continue;
        const s = assignment(part);
        const value = s && parse(s.value, env);
        if (!s || !value || size(value, MAX_SIZE) >= MAX_SIZE) return undefined;
        seen.push([s.name, value]);
        if (end !== "}") env.set(s.name, value);
      }
    }
    return { seen, next: j + 1 };
  };
  const body = read(at + 1, `if (${index}<${hiSrc}) {`);
  if (!body) return undefined;
  const inBody = new Map(env);
  const carry = read(body.next, "} else {");
  if (!carry) return undefined;
  // The results see the body, not what is carried on.
  env.clear();
  for (const [k, v] of inBody) env.set(k, v);
  const out = read(carry.next, "}");
  if (!out || lines[out.next] !== "}" || lines[out.next + 1] !== "}")
    return undefined;

  const carried = [...first].map(([name, value]) => {
    const last = carry.seen.filter(([n]) => n === name).pop();
    return { name, first: value, next: last ? last[1] : id(name) };
  });
  // A name the body sets must not be one it also carries.
  if (body.seen.some(([n]) => first.has(n) || n === index)) return undefined;
  return {
    index,
    lo,
    loSrc,
    hiSrc,
    elseLine,
    carried,
    results: out.seen.map(([into, value]) => ({ into, value })),
  };
}

function assignment(s: string) {
  const m = /^(?:var )?(_\w+)=([^=].*?);?$/.exec(s);
  return m ? { name: m[1], value: m[2] } : undefined;
}

function shortcutFor(desmos: Loop, tag: string) {
  if (desmos.results.length === 0) return undefined;
  const loop = fromOneUp(desmos);
  let outside = "";
  const tests: string[] = [];
  let worthIt = false;
  for (const [n, { into, value }] of loop.results.entries()) {
    const src = print(value);
    const own = loop.carried.find((c) => print(c.next) === src);
    if (!own) return undefined;
    const made =
      sumCode(loop, own, `${tag}_${n}`) ??
      productCode(loop, own, `${tag}_${n}`);
    if (!made) return undefined;
    worthIt ||= made.worthIt;
    const free = names(value);
    free.delete(loop.index);
    for (const c of loop.carried) free.delete(c.name);
    const params = [...free].filter((f) => !f.startsWith("_C["));
    const last = made.endless
      ? "hi===Infinity"
      : `Number.isInteger(hi)&&hi-lo<${2 ** 52}`;
    // A sum is only ever infinite here where that has been made sure of, and
    // answers with that itself. Undefined means that it is surely undefined.
    const f = `_f${tag}_${n}`;
    const all = ["lo", "hi", ...params].join(",");
    const inner = made.endless ? f : `${f}i`;
    outside += `${made.outside}function ${inner}(${all}){"use strict";if(!(Number.isInteger(lo)&&${last}))return NaN;let S=${made.start},Z=0;${made.body}S+=Z;return S-S===0?S:NaN;}\n`;
    // Where it keeps failing, as when every total is too large for a number,
    // it is only tried now and then. Never when the loop would take long.
    if (!made.endless)
      outside += `let ${f}n=0;function ${f}(${all}){if(${f}n>7&&++${f}n&15&&hi-lo<${LONG})return NaN;const S=${inner}(${all});${f}n=S===S?0:${f}n+1;return S;}\n`;
    const args = [loop.loSrc, loop.hiSrc, ...params.map(outer)];
    const call = `${into}=_f${tag}_${n}(${args.join(",")})`;
    tests.push(
      made.endless
        ? `(((${call})),true)`
        : `((${call})===${into}&&(${into}=+${into},true))`
    );
  }
  return worthIt ? { outside, test: tests.join("&&") } : undefined;
}

/**
 * Desmos writes i^2.2 as sign(i)·|i|^2.2. With i from 1 up, sign(i) is 1 and
 * |i| is i.
 */
function fromOneUp(loop: Loop): Loop {
  const { index, lo } = loop;
  if (!(lo.t === "num" && lo.v >= 1)) return loop;
  const simple = (n: Node): Node =>
    replaceParts(n, (part) => {
      if (part.t === "bin" && part.op === "*")
        if (isSign(part.a)) return simple(part.b);
        else if (isSign(part.b)) return simple(part.a);
      if (part.t !== "call" || part.args[0].t !== "id") return undefined;
      if (part.args[0].name !== index) return undefined;
      if (part.f === "BuiltIn.sign") return num(1);
      return part.f === "Math.abs" ? id(index) : undefined;
    });
  const isSign = (n: Node) =>
    n.t === "call" &&
    n.f === "BuiltIn.sign" &&
    n.args[0].t === "id" &&
    n.args[0].name === index;
  return {
    ...loop,
    results: loop.results.map((r) => ({ ...r, value: simple(r.value) })),
    carried: loop.carried.map((c) => ({ ...c, next: simple(c.next) })),
  };
}

const isEndless = (loop: Loop) => /^\(Infinity\)$/.test(loop.hiSrc);

type Carried = Loop["carried"][number];

function sumCode(loop: Loop, own: Carried, tag: string) {
  const { index } = loop;
  if (!(own.first.t === "num" && own.first.v === 0)) return undefined;
  const parts = addends(own.next);
  const self = parts.filter(([n]) => n.t === "id" && n.name === own.name);
  if (self.length !== 1 || self[0][1] !== 1) return undefined;
  const terms = parts.filter((p) => p !== self[0]);
  if (terms.length === 0 || terms.length > MAX_PIECES) return undefined;
  if (terms.some(([n]) => loop.carried.some((c) => mentions(n, c.name))))
    return undefined;
  const endless = isEndless(loop);
  let outside = "";
  let body = "";
  let worthIt = endless;
  /** Something here is quicker however few the terms are. */
  let always = endless;
  let count = 0;
  /** Fewer terms than this are not worth taking apart. */
  let apartFrom = 0;
  /** Code for one term over lo…hi, both whole numbers. */
  const emit = (term: Node, sign: 1 | -1, lo: Node): string => {
    const piece = sortFactors(term, sign, index);
    always ||= hasShortcut(piece, index);
    // A total that can be kept is worth it however plain its terms are.
    always ||= lo.t === "num" && isFixed(piece.direct, index);
    const one = (p: typeof piece) => {
      const made = emitPiece(p, index, lo, `${tag}_${count++}`, endless);
      worthIt ||= made.byBlocks === true;
      outside += made.outside;
      return made.body;
    };
    const apart = unmixWaves(piece, index);
    if (!apart) return one(piece);
    worthIt = true;
    const all = apart.map((p) => `${one(p)}B+=Math.abs(S+Z-A);A=S+Z;`).join("");
    // The parts can cancel where the whole is small, as sin² does near 0.
    const test = endless ? "true" : `Math.abs(S+Z)>=B*${2 ** -10}`;
    const whole = `{let A=0,B=0;const S0=S,Z0=Z;S=0;Z=0;${all}if(${test}){const t=S+Z,T=S0+t,U=T-S0;Z=Z0+(S0-(T-U))+(t-U);S=T;}else{S=S0;Z=Z0;d=true;}}`;
    return endless
      ? whole
      : `{let d=hi-lo<${FEWEST};if(!d)${whole}if(d)${one(piece)}}`;
  };
  // √(i² + 1) and −i are huge apart and small together.
  const joined = terms.length > 1 && inOne(terms, index);
  const sums: typeof terms = joined ? [[joined, 1]] : terms;
  for (const [term, sign] of sums) {
    if (sums.length > 1) body += "{const A=S+Z;";
    const split = byRemainder(term, index);
    if (!split) {
      body += emit(term, sign, loop.lo);
      if (sums.length > 1) body += "B+=Math.abs(S+Z-A);}";
      continue;
    }
    // Every M-th term is a sum of its own, with no remainder in it.
    const M = split.length;
    if (!endless) apartFrom = Math.max(apartFrom, 8 * M);
    split.forEach((part, r) => {
      const { lo } = loop;
      const first = lo.t === "num" ? num(Math.ceil((lo.v - r) / M)) : lo;
      const inner = emit(part, sign, first.t === "num" ? first : id("lo"));
      body += `{const l=Math.ceil((lo-${r})/${M}),h=Math.floor((hi-${r})/${M});if(l<=h){let lo=l,hi=h;${inner}}}`;
    });
    if (sums.length > 1) body += "B+=Math.abs(S+Z-A);}";
    worthIt = true;
  }
  const hi = parse(loop.hiSrc);
  const fewest = Math.max(always ? 0 : FEWEST, apartFrom);
  if (loop.lo.t === "num" && hi?.t === "num")
    if (hi.v - loop.lo.v < fewest) return undefined;
  // Where they cancel all the same, their digits have to cancel term by term.
  if (sums.length > 1)
    body = `let B=0;${body}if(!(Math.abs(S+Z)>=B*${2 ** -10}))return NaN;`;
  // A short sum is best left to Desmos's own loop.
  const few = fewest ? `if(!(hi-lo>=${fewest}))return NaN;` : "";
  return {
    outside,
    body: few + body,
    worthIt: worthIt || always,
    start: 0,
    endless,
  };
}

/** Several terms as one, where that is a term blocks can take. */
function inOne(terms: [Node, 1 | -1][], index: string): Node | undefined {
  const all = replaceParts(
    terms.reduce((sum, [n, sign]) => bin(sign > 0 ? "+" : "-", sum, n), num(0)),
    withoutCancelling
  );
  if (terms.length === 2 && !mayCancel(all, index)) return all;
  if (!mayCancel(all, index)) return undefined;
  const parts = fraction(all, index);
  if (parts) return bin("/", asNode(parts[0], index), asNode(parts[1], index));
  const smooth = emitSmooth(sortFactors(all, 1, index), index, "", "q");
  return smooth ? all : undefined;
}

/** e^u − 1 and 1 − cos u, where the two would cancel for a small u. */
function withoutCancelling(n: Node): Node | undefined {
  if (n.t !== "bin" || n.op !== "-") return undefined;
  const isOne = (m: Node) => m.t === "num" && m.v === 1;
  const [f, flip] = isOne(n.b) ? [n.a, 1] : isOne(n.a) ? [n.b, -1] : [n.a, 0];
  if (flip === 0 || f.t !== "call") return undefined;
  const [u] = f.args;
  if (f.f === "Math.exp") {
    const out = call("Math.expm1", u);
    return flip > 0 ? out : neg(out);
  }
  if (f.f !== "BuiltIn.cos") return undefined;
  const half = call("BuiltIn.sin", bin("/", u, num(2)));
  return bin("*", num(-2 * flip), bin("**", half, num(2)));
}

function productCode(loop: Loop, own: Carried, tag: string) {
  const { index } = loop;
  if (!(own.first.t === "num" && own.first.v === 1)) return undefined;
  const factor = without(own.next, own.name);
  if (!factor || loop.carried.some((c) => mentions(factor, c.name)))
    return undefined;
  const endless = isEndless(loop);
  const made = emitProduct(factor, index, loop.lo, tag, endless);
  return made && { ...made, worthIt: true, start: 1, endless };
}

/** What `name` is multiplied by in `n`, if it is one factor of it. */
function without(n: Node, name: string): Node | undefined {
  if (n.t === "id") return n.name === name ? num(1) : undefined;
  if (n.t !== "bin" || (n.op !== "*" && n.op !== "/")) return undefined;
  if (!mentions(n.b, name)) {
    const a = without(n.a, name);
    return a && bin(n.op, a, n.b);
  }
  if (n.op === "/" || mentions(n.a, name)) return undefined;
  const b = without(n.b, name);
  return b && bin("*", n.a, b);
}
