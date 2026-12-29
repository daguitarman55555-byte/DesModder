import type { Compiled } from "./desmosChunk";

/**
 * One curve of a list, told apart from the others only by its numbers. It
 * looks to Desmos like any compiled function, but its text is written and its
 * function made only if something asks, which for most curves is never.
 */

export const INDEX = "dsm_i";

export const fixedName = (k: number) => `dsm_h${k}`;

function literal(v: number) {
  return Object.is(v, -0) ? "-0" : String(v);
}

/** What the curves of one list have in common. */
export class SharedBody {
  /** The function of the variable, the place, and the place's numbers. */
  fn?: Compiled["fn"];

  constructor(
    readonly source: string,
    readonly name: string,
    readonly constants: unknown[],
    readonly executionMetadata: object,
    /** Every curve's own numbers, `width` for each. */
    readonly fixed: Float64Array,
    readonly width: number
  ) {}

  compile(make: (c: Omit<Compiled, "fn">) => Compiled["fn"]) {
    const names: string[] = [];
    for (let k = 0; k < this.width; k++) names.push(fixedName(k));
    this.fn ??= make({
      source: this.source,
      args: [this.name, INDEX, ...names],
      constants: this.constants,
      executionMetadata: this.executionMetadata,
    });
    return this.fn;
  }
}

export class PlacedCurve {
  /** Set in the page, where the shared function has to be made again. */
  make?: (c: Omit<Compiled, "fn">) => Compiled["fn"];
  private made?: Compiled["fn"];

  constructor(
    readonly body: SharedBody,
    readonly index: number
  ) {}

  get args() {
    return [this.body.name];
  }

  get constants() {
    return this.body.constants;
  }

  get executionMetadata() {
    return this.body.executionMetadata;
  }

  get source() {
    const { source, fixed, width } = this.body;
    let start = `var ${INDEX}=${this.index + 1}`;
    for (let k = 0; k < width; k++)
      start += `,${fixedName(k)}=${literal(fixed[this.index * width + k])}`;
    return `${start};${source}`;
  }

  get fn() {
    this.made ??= this.bind(this.body.fn ?? this.body.compile(this.make!));
    return this.made;
  }

  /** The same for many numbers in one loop, where `compileOnce` made one. */
  private bind(f: Compiled["fn"] & { dsmMany?: any }): Compiled["fn"] {
    const own = this.bindOne(f);
    const { fixed, width } = this.body;
    const at = this.index * width;
    const numbers = [this.index + 1, ...fixed.subarray(at, at + width)];
    if (f.dsmMany)
      Object.assign(own, {
        dsmMany: (xs: Float64Array, n: number, out: Float64Array) =>
          f.dsmMany(xs, n, out, ...numbers),
      });
    return own;
  }

  private bindOne(f: Compiled["fn"]): Compiled["fn"] {
    const { fixed, width } = this.body;
    const i = this.index + 1;
    const at = this.index * width;
    const [a, b, c, d] = [
      fixed[at],
      fixed[at + 1],
      fixed[at + 2],
      fixed[at + 3],
    ];
    switch (width) {
      case 0:
        return (t: number) => f(t, i);
      case 1:
        return (t: number) => f(t, i, a);
      case 2:
        return (t: number) => f(t, i, a, b);
      case 3:
        return (t: number) => f(t, i, a, b, c);
      case 4:
        return (t: number) => f(t, i, a, b, c, d);
      default: {
        const own = fixed.subarray(at, at + width);
        return (t: number) => f(t, i, ...own);
      }
    }
  }

  /** The same thing as plain data, for when it is sent without packing. */
  plain(): Omit<Compiled, "fn"> {
    const { source, args, constants, executionMetadata } = this;
    return { source, args, constants, executionMetadata };
  }
}
