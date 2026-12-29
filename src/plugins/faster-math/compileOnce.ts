import { type CertainSign, certainSignCode } from "./certainSign";
import { keepIntegrals } from "./keptIntegral";
import { liftWhole } from "./liftWhole";
import { optimizeLoops } from "./optimizeLoops";

/**
 * Desmos writes a slider's value into the text of every function that uses
 * it, so each step of the slider made new text, which the browser compiled
 * from nothing and ran in its slowest mode, never reaching its fastest. Here
 * the numbers are taken out of the text and handed over beside it. The text
 * then stays the same from step to step, and so does the compiled code.
 */

/** A number in brackets, as Desmos prints constants. Whole ones stay: x**2. */
const NUMBER = /\((-?(?:\d+\.\d+(?:e[-+]?\d+)?|\d+e-\d+))\)/g;
const MOST_KEPT = 500;

type Factory = (
  builtIn: unknown,
  errorMsg: unknown,
  constants: unknown[],
  meta: unknown
) => (...args: any[]) => any;

/** The oldest used goes first when there are too many. */
const factories = new Map<string, Factory>();

/** A text in quotes could hold something that only looks like a number. */
const hasQuotes = (source: string) =>
  /["'`]/.test(source.replace('"use strict"', ""));

/** `source` with its numbers taken out, and those numbers. */
export function liftNumbers(source: string, first: number) {
  const numbers: number[] = [];
  if (hasQuotes(source)) return { source, numbers };
  const places = new Map<string, number>();
  const lifted = source.replace(NUMBER, (_, digits: string) => {
    let k = places.get(digits);
    if (k === undefined) {
      k = numbers.push(Number(digits)) - 1;
      places.set(digits, k);
    }
    return `(_C[${first + k}])`;
  });
  return { source: lifted, numbers };
}

/**
 * Puts beside a function of one variable another that works it out for many
 * numbers in one loop (curveRun.ts). Written into the same text, so that the
 * browser can make one piece of code of the two.
 */
function withMany(text: string) {
  const [, x, rest] =
    /^var fn = \(function\((\w+)((?:,dsm_\w+)*)\)/m.exec(text) ?? [];
  if (!x) return text;
  return text.replace(
    /return fn;\s*$/,
    `fn.dsmMany=function(X,N,O${rest}){for(let k=0;k<N;k++)O[k]=fn(X[k]${rest});};\n$&`
  );
}

function build(source: string, first: number, count: number): Factory {
  let text = source;
  try {
    const { outside, source: inner } = optimizeLoops(source);
    text = outside + inner;
  } catch {
    // Desmos's own loop is always right, so a fault here costs only speed.
  }
  const kept = keepIntegrals(text);
  text = kept.outside + kept.source;
  let names = "";
  for (let k = first; k < first + count; k++) {
    names += `const _L${k}=_C[${k}];`;
    text = text.split(`_C[${k}]`).join(`_L${k}`);
  }
  text = withMany(text);
  // eslint-disable-next-line no-new-func, @typescript-eslint/no-implied-eval
  return new Function(
    "BuiltIn",
    "ErrorMsg",
    "_C",
    "__meta",
    names + text
  ) as Factory;
}

/** By text, what makes the function that knows its sign over a rectangle. */
const signs = new Map<string, Factory | undefined>();
const madeFrom = new WeakMap<
  object,
  { source: string; builtIn: unknown; constants: unknown[] }
>();

/** For a function of x and y, or of x, y and z, that `compileOnce` gave. */
export function certainSignOf<T = CertainSign>(fn: object): T | undefined {
  const from = madeFrom.get(fn);
  if (!from) return undefined;
  const { source, builtIn, constants } = from;
  let factory = signs.get(source);
  if (!factory && !signs.has(source)) {
    try {
      const code = certainSignCode(source);
      if (code !== undefined)
        // eslint-disable-next-line no-new-func, @typescript-eslint/no-implied-eval
        factory = new Function("BuiltIn", "_E", "_C", code) as Factory;
    } catch {
      // Without it, every square is looked at.
    }
    if (signs.size >= MOST_KEPT) signs.delete(signs.keys().next().value!);
    signs.set(source, factory);
  }
  return factory?.(builtIn, undefined, constants, undefined) as T | undefined;
}

/** What `new Function(…, source)(…)` in Desmos gives, compiled once. */
export function compileOnce(
  source: string,
  builtIn: unknown,
  errorMsg: unknown,
  constants: unknown[],
  meta: unknown
) {
  const first = constants.length;
  const lifted = liftNumbers(source, first);
  const whole =
    /\bfor\(|quad\(/.test(lifted.source) && !hasQuotes(source)
      ? liftWhole(lifted.source, first + lifted.numbers.length)
      : undefined;
  if (whole) {
    lifted.source = whole.source;
    lifted.numbers.push(...whole.numbers);
  }
  const key = `${first} ${lifted.source}`;
  let factory = factories.get(key);
  if (factory) factories.delete(key);
  else {
    factory = build(lifted.source, first, lifted.numbers.length);
    if (factories.size >= MOST_KEPT)
      factories.delete(factories.keys().next().value!);
  }
  factories.set(key, factory);
  const all =
    lifted.numbers.length > 0 ? [...constants, ...lifted.numbers] : constants;
  const fn = factory(builtIn, errorMsg, all, meta);
  if (/^var fn = \(function\(x,y(,z)?\)/.test(lifted.source))
    madeFrom.set(fn, { source: lifted.source, builtIn, constants: all });
  return fn;
}
