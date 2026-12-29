/**
 * Desmos's compiled functions, worked out at every point of a lattice.
 *
 * A slider that plays asks for that at every picture, so nothing is done twice:
 * a part that follows one axis alone, as sin(3x) does, is worked out once for
 * each place along it, and in a sum once for each of its terms. The arithmetic
 * is Desmos's own, in its order, so the answers are the same to the last digit.
 * And as only numbers change from picture to picture, they are handed to one
 * function instead of being compiled into another.
 */

/** The functions Desmos's compiled code calls beside Math's own. */
const EXTRA: Record<string, (...x: number[]) => number> = {
  log: Math.log,
  ln: Math.log,
  common_log: Math.log10,
  logbase: (x, b) => Math.log(x) / Math.log(b),
  mod: (x, m) => x - m * Math.floor(x / m),
  cot: (x) => 1 / Math.tan(x),
  sec: (x) => 1 / Math.cos(x),
  csc: (x) => 1 / Math.sin(x),
  nthroot: (x, n) => (x < 0 && n % 2 === 1 ? -((-x) ** (1 / n)) : x ** (1 / n)),
  square: (x) => x * x,
};
function known(name: string) {
  const of = Object.prototype.hasOwnProperty.call(EXTRA, name)
    ? EXTRA[name]
    : (Math as unknown as Record<string, unknown>)[name];
  if (typeof of !== "function") throw new Error(`No ${name} here`);
  return of;
}

type Line = ArrayLike<number>;
type Fill = (
  out: Float32Array,
  lines: readonly Line[],
  numbers: readonly number[],
  functions: Record<string, unknown>
) => void;
interface Made {
  fill: Fill;
  functions: Record<string, unknown>;
}

/** Functions kept, by their text without its numbers. */
const MOST_KEPT = 64;
const kept = new Map<string, Made>();
/** More terms than this times places on an axis are not kept in a table. */
const MOST_TERMS = 2000;

/** Whole numbers stay: x to the 2 is quicker than x to the k. */
const NUMBER = /(\*\*)?\((-?\d+(?:\.\d+(?:e[+-]?\d+)?|e[+-]?\d+))\)/g;
const LOOP = /for\((_\d+)=\((-?\d+)\);\1<=\((-?\d+)\);\1\+\+\)/g;
const WORTH = /BuiltIn|Math|\*\*/;

/** Where the bracket opened at `at` is closed. */
function closing(text: string, at: number) {
  let deep = 0;
  for (let i = at; i < text.length; i++) {
    if (text[i] === "(") deep++;
    else if (text[i] === ")" && --deep === 0) return i;
  }
  throw new Error("A bracket is left open");
}

interface Loop {
  from: number;
  terms: number;
}

/** Puts parts that follow one axis alone, and a sum's term, in tables. */
function tabled(body: string, axes: readonly string[], both = false) {
  const loops = new Map<string, Loop>();
  for (const [, name, from, to] of body.matchAll(LOOP)) {
    const terms = Number(to) - Number(from) + 1;
    if (loops.has(name) || !(terms > 0 && terms <= MOST_TERMS)) continue;
    loops.set(name, { from: Number(from), terms });
  }
  const tables: string[] = [];
  /** Which axes each table is along. */
  const ways: string[][] = [];
  const names = new Map<string, string>();
  const table = (part: string) => {
    const used = new Set(
      part.replace(/(BuiltIn|Math)\.\w+/g, "").match(/[A-Za-z_]\w*/g)
    );
    used.delete("N");
    const along = axes.filter((a) => used.delete(a));
    if (both && along.length === 2 && used.size === 0)
      return sheet(part, along);
    if (along.length !== 1 || used.size > 1) return undefined;
    const [term] = used;
    const loop = term ? loops.get(term) : undefined;
    if (term && !loop) return undefined;
    const [axis] = along;
    const had = names.get(part);
    if (had) return had;
    const t = `T${tables.length}`;
    const n = `L${axis}.length`;
    // Within a term the table runs along the axis.
    const at = loop ? `(${term}-(${loop.from}))*${n}+` : "";
    tables.push(
      `const ${t}=new Float64Array(${loop?.terms ?? 1}*${n});` +
        (loop
          ? `for(let ${term}=${loop.from};${term}<${loop.from + loop.terms};${term}++)`
          : "") +
        `for(let I${axis}=0;I${axis}<${n};I${axis}++){` +
        `const ${axis}=L${axis}[I${axis}];${t}[${at}I${axis}]=${part};}`
    );
    const read = `${t}[${at}I${axis}]`;
    names.set(part, read);
    ways.push(along);
    return read;
  };
  /** A part that follows two axes, for the graphics card alone. */
  function sheet(part: string, along: string[]) {
    const had = names.get(part);
    if (had) return had;
    const [a, b] = along;
    const t = `T${tables.length}`;
    const [na, nb] = [`L${a}.length`, `L${b}.length`];
    tables.push(
      `const ${t}=new Float64Array(${na}*${nb});` +
        `for(let I${b}=0;I${b}<${nb};I${b}++){const ${b}=L${b}[I${b}];` +
        `for(let I${a}=0;I${a}<${na};I${a}++){const ${a}=L${a}[I${a}];` +
        `${t}[I${a}+${na}*I${b}]=${part};}}`
    );
    ways.push(along);
    names.set(part, `${t}[I${a}+I${b}]`);
    return `${t}[I${a}+I${b}]`;
  }
  let out = "";
  for (let i = 0; i < body.length; ) {
    const call = /^(?:(?:BuiltIn|Math)\.\w+)?\(/.exec(body.slice(i, i + 40));
    if (!call || /[\w.]/.test(body[i - 1] ?? "")) {
      out += body[i++];
      continue;
    }
    const open = i + call[0].length;
    const part = body.slice(i, closing(body, open - 1) + 1);
    const read = WORTH.test(part) ? table(part) : undefined;
    out += read ?? call[0];
    i += read ? part.length : call[0].length;
  }
  return { body: out, tables, ways };
}

function make(text: string, axes: readonly string[]): Made {
  const functions: Record<string, unknown> = {};
  for (const [, name] of text.matchAll(/BuiltIn\.(\w+)/g))
    functions[name] = known(name);
  // Any text Desmos ends otherwise is run as it stands.
  const end = text.lastIndexOf("return ");
  const simple =
    end === text.indexOf("return") &&
    /^return [^;]*;?\s*$/.test(text.slice(end));
  let inner = `out[i++]=f(${axes.join(",")});`;
  let before = `const f=(${axes.join(",")})=>{${text}};`;
  if (simple) {
    const { body, tables } = tabled(text, axes);
    inner = body.replace(/return ([^;]*);?\s*$/, "out[i++]=$1;");
    before = tables.join("\n");
  }
  const named = (code: string) => code.replace(/BuiltIn\.(\w+)/g, "B_$1");
  const code = [
    ...Object.keys(functions).map((name) => `const B_${name}=B.${name};`),
    ...axes.map((axis, k) => `const L${axis}=lines[${k}];`),
    named(before),
    "let i=0;",
    ...axes.map(
      (a) =>
        `for(let I${a}=0;I${a}<L${a}.length;I${a}++){const ${a}=L${a}[I${a}];`
    ),
    named(inner),
    "}".repeat(axes.length),
  ].join("\n");
  // eslint-disable-next-line @typescript-eslint/no-implied-eval, no-new-func
  const fill = new Function("out", "lines", "N", "B", code) as Fill;
  return { fill, functions };
}

/** Faster Math's exact totals for sums, where that plugin is on. */
function quicker(source: string): string | undefined {
  if (!source.includes("for(")) return undefined;
  return (
    globalThis as { dsm_faster?: { loops?: (s: string) => string | undefined } }
  ).dsm_faster?.loops?.(source);
}

/**
 * `source` at every point of `lines`, one line of places an axis. The last
 * axis runs fastest. Throws where the code asks for something not known here.
 */
export function onLattice(
  source: string,
  axes: readonly string[],
  lines: readonly Line[]
): Float32Array {
  const out = new Float32Array(lines.reduce((n, line) => n * line.length, 1));
  const better = quicker(source);
  if (better !== undefined) {
    const { fill, functions } = make(better, axes);
    fill(out, lines, [], functions);
    return out;
  }
  const numbers: number[] = [];
  const text = source.replace(NUMBER, (all, power, number) =>
    power ? all : `(N[${numbers.push(Number(number)) - 1}])`
  );
  const key = `${axes.join()}:${text}`;
  let made = kept.get(key);
  if (!made) {
    made = make(text, axes);
    if (kept.size >= MOST_KEPT) kept.delete(kept.keys().next().value!);
    kept.set(key, made);
  }
  made.fill(out, lines, numbers, made.functions);
  return out;
}

type Whole = (at: readonly number[], numbers: readonly number[]) => number;
const wholes = new Map<string, Whole>();
/** `source` as a function of a point, for where there is no lattice. */
export function atPoint(source: string, axes: readonly string[]) {
  const numbers: number[] = [];
  const text = source.replace(NUMBER, (all, power, number) =>
    power ? all : `(N[${numbers.push(Number(number)) - 1}])`
  );
  const key = `${axes.join()}:${text}`;
  let made = wholes.get(key);
  if (!made) {
    const functions: Record<string, unknown> = {};
    for (const [, name] of text.matchAll(/BuiltIn\.(\w+)/g))
      functions[name] = known(name);
    // eslint-disable-next-line @typescript-eslint/no-implied-eval, no-new-func
    const run = new Function(`[${axes.join()}]`, "N", "BuiltIn", text);
    made = (at, n) => run(at, n, functions);
    if (wholes.size >= MOST_KEPT) wholes.delete(wholes.keys().next().value!);
    wholes.set(key, made);
  }
  const whole = made;
  return (at: readonly number[]) => whole(at, numbers);
}

/** An equation for the graphics card (drawn.js). */
export interface OnCard {
  /** What it is at the corner `g`, in its language, of what is in `tab`. */
  code: string;
  /** The numbers, and tables of all that follows one axis, or two. */
  tab: Float32Array;
}
/** Past this the card's numbers, of 7 digits, are as good as without end. */
const ENDLESS = 1e15;
/** Stands in a table for what is not a number: nothing stands there. */
const NOTHING = 1e35;
/** All of them here: another whole number would be another program there. */
const ANY_NUMBER = /(\*\*)?\((-?\d+(?:\.\d+)?(?:e[+-]?\d+)?)\)/g;
/** More than this is not sent at every picture. */
const MOST_SHEETS = 6;
interface Carded {
  code: string;
  tables: (
    lines: readonly Line[],
    numbers: readonly number[],
    functions: Record<string, unknown>
  ) => Float64Array[];
  functions: Record<string, unknown>;
}
const carded = new Map<string, Carded | undefined>();

/** What the card works out itself, and what with (drawn.js). */
const THERE: Record<string, string> = {
  sin: "sin_",
  cos: "cos_",
  tan: "tan_",
  exp: "exp_",
  atan: "atan_",
  tanh: "tanh_",
  abs: "abs",
  log: "ln_",
  ln: "ln_",
  sqrt: "sqrt_",
};

/**
 * Code for the card from what is left of an equation once tables are made: sums,
 * products, quotients and powers; with `calls`, also of functions the card has
 * itself, to its own 7 digits. Throws where there is more to it.
 */
function toCard(
  body: string,
  place: { number: (k: number) => string; table: (t: string) => string },
  calls: boolean
) {
  const tokens =
    body.match(
      /T\d+\[I[a-z](?:\+I[a-z])?\]|N\[\d+\]|(?:BuiltIn|Math)\.\w+|\d+(?:\.\d+)?(?:e[+-]?\d+)?|\*\*|\S/g
    ) ?? [];
  let i = 0;
  const fail = () => {
    throw new Error("Not for the card");
  };
  const want = (t: string) => (tokens[i++] === t ? t : fail());
  function atom(): string {
    const t = tokens[i++] ?? fail();
    if (t === "(") {
      const inner = sum();
      want(")");
      return `(${inner})`;
    }
    if (/^T\d/.test(t) || /^[xyz]$/.test(t)) return place.table(t);
    const number = /^N\[(\d+)\]$/.exec(t);
    if (number) return place.number(Number(number[1]));
    if (/^\d/.test(t)) return /[.e]/.test(t) ? t : `${t}.0`;
    const [, name] = /^(?:BuiltIn|Math)\.(\w+)$/.exec(t) ?? [];
    if (!name) return fail();
    want("(");
    const first = sum();
    if (name === "max" || name === "min") {
      want(",");
      const second = sum();
      want(")");
      return `${name}(${first},${second})`;
    }
    want(")");
    if (!calls || !Object.prototype.hasOwnProperty.call(THERE, name))
      return fail();
    return `${THERE[name]}(${first})`;
  }
  function power(): string {
    const base = atom();
    if (tokens[i] !== "**") return base;
    i++;
    const wrapped = tokens[i] === "(";
    if (wrapped) i++;
    const less = tokens[i] === "-";
    if (less) i++;
    const n = Number(tokens[i++]);
    if (wrapped) want(")");
    if (!(n > 0)) return fail();
    let out: string;
    if (n % 1 === 0 && n <= 8) out = `(${Array(n).fill(base).join("*")})`;
    else if (n % 1 !== 0 && calls) out = `exp_(${n}*ln_(${base}))`;
    else return fail();
    return less ? `over(1.0,${out})` : out;
  }
  function signed(): string {
    if (tokens[i] !== "-") return power();
    i++;
    return `(-${signed()})`;
  }
  function product(): string {
    let out = signed();
    while (tokens[i] === "*" || tokens[i] === "/")
      if (tokens[i++] === "*") out = `${out}*${signed()}`;
      else out = `over(${out},${signed()})`;
    return out;
  }
  function sum(): string {
    let out = product();
    while (tokens[i] === "+" || tokens[i] === "-")
      out += tokens[i++] + product();
    return out;
  }
  const code = sum();
  return i === tokens.length ? code : fail();
}

function card(
  text: string,
  axes: readonly string[],
  sizes: readonly number[],
  from: number,
  /** Whether to take tables along two axes too, and then the card's own sin. */
  [both, calls]: readonly boolean[]
): Carded {
  const functions: Record<string, unknown> = {};
  for (const [, name] of text.matchAll(/BuiltIn\.(\w+)/g))
    functions[name] = known(name);
  const { body, tables, ways } = tabled(text, axes, both);
  const [, expression] = /^return ([^;]*);?\s*$/.exec(body) ?? [];
  if (!expression) throw new Error("More than one line");
  if (ways.filter((way) => way.length > 1).length > MOST_SHEETS)
    throw new Error("Too much to send");
  // The numbers come first, then the axes, and then the tables.
  let end = from + (text.match(/N\[/g) ?? []).length;
  const size = (axis: string) => sizes[axes.indexOf(axis)];
  const starts = [...axes.map((axis) => [axis]), ...ways].map((way) => {
    const start = end;
    end += way.reduce((n, axis) => n * size(axis), 1);
    return start;
  });
  // Along the solver's axes: the graph's y is its third, and z its second.
  const corner: Record<string, string> = { x: "g.x", y: "g.z", z: "g.y" };
  const table = (t: string) => {
    const [, k, a, b] = /^T(\d+)\[I(.)(?:\+I(.))?\]$/.exec(t) ?? [];
    if (!k) return `at(${starts[axes.indexOf(t)]}u+${corner[t]})`;
    const start = starts[axes.length + Number(k)];
    return b
      ? `at(${start}u+${corner[a]}+${size(a)}u*${corner[b]})`
      : `at(${start}u+${corner[a]})`;
  };
  const number = (k: number) => `tab[${from + k}u]`;
  const code = toCard(expression, { number, table }, calls);
  const make = [
    ...Object.keys(functions).map((name) => `const B_${name}=B.${name};`),
    ...axes.map((axis, k) => `const L${axis}=lines[${k}];`),
    ...tables.map((t) => t.replace(/BuiltIn\.(\w+)/g, "B_$1")),
    `return [${tables.map((_, k) => `T${k}`).join()}];`,
  ].join("\n");
  return {
    code,
    functions,
    // eslint-disable-next-line @typescript-eslint/no-implied-eval, no-new-func
    tables: new Function("lines", "N", "B", make) as Carded["tables"],
  };
}

/** What is hard is worked out here where it can be, and there where not. */
const TRIES = [
  [false, false],
  [true, false],
  [true, true],
];

/**
 * `source` for the graphics card. Parts that follow one axis, or two, are worked
 * out here to Desmos's last digit, and a few thousand numbers go there instead
 * of a quarter of a million. `from` is where in `tab` its own may begin.
 */
export function onCard(
  source: string,
  axes: readonly string[],
  lines: readonly Line[],
  from = 0
): OnCard | undefined {
  if (source.includes("for(")) return undefined;
  const numbers: number[] = [];
  const text = source.replace(ANY_NUMBER, (all, power, number) =>
    power ? all : `(N[${numbers.push(Number(number)) - 1}])`
  );
  const sizes = lines.map((line) => line.length);
  const key = `${from}:${sizes.join()}:${text}`;
  if (!carded.has(key)) {
    let made: Carded | undefined;
    for (const how of TRIES)
      try {
        made ??= card(text, axes, sizes, from, how);
      } catch {}
    if (carded.size >= MOST_KEPT) carded.delete(carded.keys().next().value!);
    carded.set(key, made);
  }
  const made = carded.get(key);
  if (!made) return undefined;
  const all = [
    numbers,
    ...lines,
    ...made.tables(lines, numbers, made.functions),
  ];
  const tab = new Float32Array(all.reduce((n, part) => n + part.length, from));
  let at = from;
  for (const part of all) {
    tab.set(part, at);
    at += part.length;
  }
  for (let k = from; k < tab.length; k++)
    if (!(Math.abs(tab[k]) < ENDLESS))
      tab[k] = tab[k] > 0 ? ENDLESS : tab[k] < 0 ? -ENDLESS : NOTHING;
  return { code: made.code, tab };
}
