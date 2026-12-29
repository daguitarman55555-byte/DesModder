import { optimizeLoops } from "./optimizeLoops";

/**
 * `compileOnce` leaves whole numbers in the text, as knowing that a power is a
 * square, or that a sum starts at 1, makes better code. But a list such as
 * Σ sin(n·[1...2000]) is then 2,000 texts that differ in a whole number. After
 * three such texts, the numbers that were seen to change are taken out too.
 */

/** A whole number in brackets, unless a loop starts from it. */
const WHOLE = /(for\(_\d+=)?\((-?\d+)\)/g;
/** Texts to look at before choosing what to take out. */
const SAMPLES = 3;
const MOST_CHOICES = 6;
const MOST_SHAPES = 200;

interface Shape {
  samples: string[][];
  /**
   * For each number in the text, which of the numbers taken out it is, or −1
   * if it stays. The same number twice, as the end of a loop is, stays one.
   */
  groups?: number[];
  choices: number;
}
const shapes = new Map<string, Shape>();

export function liftWhole(source: string, first: number) {
  const digits: string[] = [];
  const starts: boolean[] = [];
  const text = source.replace(
    WHOLE,
    (_, loop: string | undefined, d: string) => {
      digits.push(d);
      starts.push(loop !== undefined);
      return `${loop ?? ""}(#)`;
    }
  );
  if (digits.length === 0) return undefined;
  let shape = shapes.get(text);
  if (!shape) {
    if (shapes.size >= MOST_SHAPES) shapes.delete(shapes.keys().next().value!);
    shapes.set(text, (shape = { samples: [], choices: 0 }));
  }
  if (shape.choices > MOST_CHOICES) return undefined;
  if (shape.groups) {
    const out = lift(source, first, digits, shape.groups);
    if (out) return out;
    shape.groups = undefined;
  }
  const { samples } = shape;
  if (samples.every((s) => s.some((d, i) => d !== digits[i])))
    samples.push(digits);
  if (samples.length < SAMPLES) return undefined;
  shape.choices++;
  const groups = choose(samples, starts);
  const out = groups && lift(source, first, digits, groups);
  if (!out || !sameMethods(source, out.source)) {
    shape.choices = Infinity;
    return undefined;
  }
  shape.groups = groups;
  return out;
}

/** Numbers that changed together all along are one number. */
function choose(samples: string[][], starts: boolean[]) {
  const stays = new Set<string>();
  const rows = starts.map((_, i) => samples.map((s) => s[i]).join());
  rows.forEach((row, i) => {
    if (starts[i] || samples.every((s) => s[i] === samples[0][i]))
      stays.add(row);
  });
  const known = [...new Set(rows)].filter((row) => !stays.has(row));
  return known.length > 0 ? rows.map((row) => known.indexOf(row)) : undefined;
}

function lift(
  source: string,
  first: number,
  digits: string[],
  groups: number[]
) {
  const found: string[] = [];
  for (let i = 0; i < groups.length; i++) {
    const g = groups[i];
    if (g < 0) continue;
    if ((found[g] ??= digits[i]) !== digits[i]) return undefined;
  }
  let i = 0;
  const lifted = source.replace(WHOLE, (all, loop: string | undefined) => {
    const g = groups[i++];
    return g < 0 ? all : `${loop ?? ""}(_C[${first + g}])`;
  });
  return { source: lifted, numbers: found.map(Number) };
}

/**
 * Some shortcuts need the number itself, as mod(n, 3) does. Then every text
 * is better off on its own.
 */
function sameMethods(a: string, b: string) {
  const called = (source: string) => {
    const { outside } = optimizeLoops(source);
    const body = outside.replace(/_f\w+|_\d\w*/g, "_");
    return [...new Set(body.match(/[\w.]+(?=\()/g))].sort().join();
  };
  try {
    return called(a) === called(b);
  } catch {
    return false;
  }
}
