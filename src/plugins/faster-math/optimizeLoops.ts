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
  id,
  mentions,
  names,
  num,
  outer,
  parse,
  print,
  size,
} from "./ast";
import { emitPiece, emitProduct, HELPERS } from "./emitSum";
import { addends, hasShortcut, isFixed, sortFactors } from "./pieces";

export interface Optimized {
  /** Goes beside the compiled function: what is kept between its calls. */
  outside: string;
  source: string;
}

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
  if (!source.includes("for(")) return { outside: "", source };
  const lines = source.split("\n");
  let outside = "";
  let count = 0;
  for (let i = 0; i < lines.length; i++) {
    const loop = readLoop(lines, i);
    if (!loop) continue;
    const tag = `${loop.index}_${count++}`;
    const shortcut = shortcutFor(loop, tag);
    if (!shortcut) continue;
    outside += shortcut.outside;
    lines[loop.elseLine] = `}else if(${shortcut.test}){\n}else{`;
  }
  if (outside === "") return { outside, source };
  return { outside: HELPERS + outside, source: lines.join("\n") };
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

function shortcutFor(loop: Loop, tag: string) {
  if (loop.results.length === 0) return undefined;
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
    outside += `${made.outside}function _f${tag}_${n}(${["lo", "hi", ...params].join(",")}){"use strict";if(!(Number.isInteger(lo)&&Number.isInteger(hi)&&hi-lo<${2 ** 52}))return NaN;let S=${made.start},Z=0;${made.body}return S+Z;}\n`;
    const args = [loop.loSrc, loop.hiSrc, ...params.map(outer)];
    tests.push(`isFinite(${into}=_f${tag}_${n}(${args.join(",")}))`);
  }
  return worthIt ? { outside, test: tests.join("&&") } : undefined;
}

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
  let outside = "";
  let body = "";
  let worthIt = false;
  terms.forEach(([term, sign], j) => {
    const piece = sortFactors(term, sign, index);
    worthIt ||= hasShortcut(piece, index);
    // A total that can be kept is worth it however plain its terms are.
    worthIt ||= loop.lo.t === "num" && isFixed(piece.direct, index);
    const made = emitPiece(piece, index, loop.lo, `${tag}_${j}`);
    worthIt ||= made.byBlocks === true;
    outside += made.outside;
    body += made.body;
  });
  return { outside, body, worthIt, start: 0 };
}

function productCode(loop: Loop, own: Carried, tag: string) {
  const { index } = loop;
  if (!(own.first.t === "num" && own.first.v === 1)) return undefined;
  const factor = without(own.next, own.name);
  if (!factor || !isFixed(factor, index)) return undefined;
  const made = emitProduct(factor, index, loop.lo, tag);
  return made && { ...made, worthIt: true, start: 1 };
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
