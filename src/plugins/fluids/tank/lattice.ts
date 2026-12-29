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
function tabled(body: string, axes: readonly string[]) {
  const loops = new Map<string, Loop>();
  for (const [, name, from, to] of body.matchAll(LOOP)) {
    const terms = Number(to) - Number(from) + 1;
    if (loops.has(name) || !(terms > 0 && terms <= MOST_TERMS)) continue;
    loops.set(name, { from: Number(from), terms });
  }
  const tables: string[] = [];
  const names = new Map<string, string>();
  const table = (part: string) => {
    const used = new Set(
      part.replace(/(BuiltIn|Math)\.\w+/g, "").match(/[A-Za-z_]\w*/g)
    );
    used.delete("N");
    const along = axes.filter((a) => used.delete(a));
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
    return read;
  };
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
  return { body: out, tables };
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
