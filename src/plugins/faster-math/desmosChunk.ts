/**
 * The parts of Desmos's compiler that Faster Math reads. A chunk is one
 * expression as a list of numbered steps, each using the results of earlier
 * ones.
 */

/** Step kinds, by Desmos's own numbers. */
export const Op = {
  Constant: 1,
  LoadArg: 2,
  FunctionHeader: 4,
  Exponent: 12,
  RawExponent: 13,
  EndLoop: 20,
  Equal: 25,
  GreaterEqual: 29,
  Piecewise: 33,
  List: 38,
  ListAccess: 39,
  InboundsListAccess: 41,
  ExtendSeed: 44,
  BroadcastResult: 48,
  BeginFunction: 53,
  FunctionCall: 55,
} as const;

/** The value type of a plain number. */
export const NUMBER = 1;

export interface Instruction {
  type: number;
  valueType: number;
  args?: number[];
}

/** A whole-number fraction kept exact, or a plain number. */
export type CompilerNumber = number | { n: number; d: number };

export interface Compiled {
  source: string;
  args: string[];
  constants: unknown[];
  executionMetadata: object;
  fn: (...args: any[]) => any;
}

export interface Chunk {
  argNames: string[];
  argTypes: number[];
  degreeMode: boolean;
  measuresAnglesInDegrees: boolean;
  instructionsLength: () => number;
  getInstruction: (i: number) => Instruction;
  getDirectDependencies: (instruction: Instruction) => number[];
  getReturnIndex: () => number;
  setReturnIndex: (i: number) => void;
  getLiveArgNames: () => string[];
  isInClosedBlock: (i: number) => boolean;
  copyLeafInstruction: (instruction: Instruction) => number;
  copyInstructionWithArgs: (instruction: Instruction, args: number[]) => number;
  InboundsListAccess: (args: number[]) => number;
  List: (args: number[]) => number;
  getCompiledFunction: (args: string[]) => Compiled;
  getCompiledFunctionWithCompilerValues: (args: string[]) => Compiled;
}

export type ChunkClass = new (shape: {
  argNames: string[];
  argTypes: number[];
  degreeMode: boolean;
  measuresAnglesInDegrees: boolean;
}) => Chunk;

export interface Bound {
  type: string;
  tight?: boolean;
  bounds?: [number, number];
}

/** An expression that has been compiled down to a chunk. */
export interface IRExpression {
  type: string;
  _chunk: Chunk;
  valueType: number;
  isList: boolean;
  length?: number;
  getDependencies: () => string[];
  boundDomain: (name: string) => Bound;
  polynomialOrder: (name: string) => number;
  getPolynomialCoefficients: (name: string) => IRExpression[];
  slot: (i: number) => IRExpression;
  takeDerivative: (name: string) => IRExpression;
  eachElement: (f: (element: any, index: number) => void) => void;
}

export function asFloat(v: CompilerNumber): number {
  return typeof v === "object" ? v.n / v.d : v;
}

/** The function headers, blocks and calls that recursion needs. */
export function usesFunctions(chunk: Chunk) {
  for (let i = 0; i < chunk.instructionsLength(); i++) {
    const { type } = chunk.getInstruction(i);
    if (type === Op.FunctionHeader) return true;
    if (type >= Op.BeginFunction && type <= Op.FunctionCall) return true;
  }
  return false;
}

export function argsOf(chunk: Chunk, i: number): number[] {
  const step = chunk.getInstruction(i);
  return step.args ? chunk.getDirectDependencies(step) : [];
}

/** Which steps change when argument `arg` changes. */
export function dependents(chunk: Chunk, arg: number): boolean[] {
  const n = chunk.instructionsLength();
  const out = new Array<boolean>(n).fill(false);
  out[arg] = true;
  // Twice, since a loop's running value can depend on something later in it.
  for (let pass = 0; pass < 2; pass++) {
    let again = false;
    for (let i = 0; i < n; i++) {
      if (out[i]) continue;
      const args = argsOf(chunk, i);
      out[i] = args.some((a) => out[a]);
      const step = chunk.getInstruction(i);
      if (!out[i] || step.type !== Op.EndLoop || out[args[0]]) continue;
      for (let m = 1; m < args.length - 1; m++) {
        if (!out[args[m]]) continue;
        const running = args[0] + m;
        if (!out[running]) again = out[running] = true;
      }
    }
    if (!again) break;
  }
  return out;
}

/** Which steps the answer needs. */
export function needed(chunk: Chunk, from: number[]): boolean[] {
  const out = new Array<boolean>(chunk.instructionsLength()).fill(false);
  const todo = [...from];
  while (todo.length > 0) {
    const i = todo.pop()!;
    if (out[i]) continue;
    out[i] = true;
    todo.push(...argsOf(chunk, i));
  }
  return out;
}

/**
 * A copy with extra number arguments after the ones it has. Steps named in
 * `replace` become those arguments. `map` tells where each old step went.
 */
export function copyWithArgs(
  chunk: Chunk,
  extra: string[],
  replace = new Map<number, string>()
) {
  const argNames = [...chunk.argNames, ...extra];
  const copy = new (chunk.constructor as ChunkClass)({
    argNames,
    argTypes: [...chunk.argTypes, ...extra.map(() => NUMBER)],
    degreeMode: chunk.degreeMode,
    measuresAnglesInDegrees: chunk.measuresAnglesInDegrees,
  });
  const map: number[] = [];
  for (let i = 0; i < chunk.instructionsLength(); i++) {
    const step = chunk.getInstruction(i);
    const name = replace.get(i);
    if (name !== undefined) map[i] = argNames.indexOf(name);
    else if (step.type === Op.LoadArg) map[i] = i;
    else if (step.args)
      map[i] = copy.copyInstructionWithArgs(
        step,
        step.args.map((a) => map[a])
      );
    else map[i] = copy.copyLeafInstruction(step);
  }
  copy.setReturnIndex(map[chunk.getReturnIndex()]);
  return { copy, map };
}
