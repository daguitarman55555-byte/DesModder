import { PlacedCurve, SharedBody } from "./placedCurve";

/**
 * Desmos's worker sends the page one object for every curve it draws. For
 * thousands of curves, copying those objects between the two took longer than
 * working the curves out. Here everything the curves share is sent once, and
 * their numbers go as single blocks, which copy at memory speed.
 */

/** Below this many curves, sending them one by one is as quick. */
const FEWEST = 32;

type Branch = Record<string, any>;

interface Segments {
  /** How many pieces each curve has. */
  pieces: Uint32Array;
  /** How many numbers each piece has. */
  lengths: Uint32Array;
  numbers: Float64Array;
}

export interface Packed {
  dsmPacked: true;
  count: number;
  /** The names of the properties, in Desmos's order. */
  keys: string[];
  shared: Branch;
  columns: Record<string, unknown[]>;
  segments: Segments;
  compiled?: Omit<SharedBody, "fn" | "compile">;
}

function packSegments(branches: Branch[]): Segments | undefined {
  let pieces = 0;
  let total = 0;
  for (const { segments } of branches) {
    if (!Array.isArray(segments)) return;
    pieces += segments.length;
    for (const piece of segments) {
      if (!Array.isArray(piece)) return;
      total += piece.length;
    }
  }
  const out = {
    pieces: new Uint32Array(branches.length),
    lengths: new Uint32Array(pieces),
    numbers: new Float64Array(total),
  };
  let p = 0;
  let k = 0;
  for (let i = 0; i < branches.length; i++) {
    const { segments } = branches[i];
    out.pieces[i] = segments.length;
    for (const piece of segments) {
      out.lengths[p++] = piece.length;
      for (const v of piece) {
        if (typeof v !== "number") return;
        out.numbers[k++] = v;
      }
    }
  }
  return out;
}

function isEmptyPoints(poi: any) {
  for (const kind in poi) {
    if (poi[kind]?.x?.length !== 0 || poi[kind]?.y?.length !== 0) return false;
  }
  return true;
}

function packCompiled(branches: Branch[]) {
  const first = branches[0].compiled;
  if (!(first instanceof PlacedCurve)) return;
  const { body } = first;
  for (let i = 0; i < branches.length; i++) {
    const { compiled } = branches[i];
    if (!(compiled instanceof PlacedCurve)) return;
    if (compiled.body !== body || compiled.index !== i) return;
  }
  const { source, name, constants, executionMetadata, fixed, width } = body;
  return { source, name, constants, executionMetadata, fixed, width };
}

/** The same curves in few pieces, or undefined if they are too unlike. */
export function pack(branches: Branch[]): Packed | undefined {
  if (!Array.isArray(branches) || branches.length < FEWEST) return;
  const keys = Object.keys(branches[0]);
  if (!keys.includes("segments")) return;
  for (const b of branches) {
    let n = 0;
    for (const key in b) if (keys[n++] !== key) return;
    if (n !== keys.length) return;
  }
  const segments = packSegments(branches);
  if (!segments) return;
  const compiled = packCompiled(branches);
  const shared: Branch = {};
  const columns: Record<string, unknown[]> = {};
  for (const key of keys) {
    if (key === "segments" || (key === "compiled" && compiled)) continue;
    const first = branches[0][key];
    const same =
      key === "poi"
        ? branches.every((b) => isEmptyPoints(b.poi))
        : branches.every((b) => Object.is(b[key], first));
    if (same) shared[key] = first;
    else columns[key] = branches.map((b) => b[key]);
  }
  return {
    dsmPacked: true,
    count: branches.length,
    keys,
    shared,
    columns,
    segments,
    compiled,
  };
}

export function unpack(packed: Packed): Branch[] {
  const { count, keys, shared, columns, segments, compiled } = packed;
  const body =
    compiled &&
    new SharedBody(
      compiled.source,
      compiled.name,
      compiled.constants,
      compiled.executionMetadata,
      compiled.fixed,
      compiled.width
    );
  const out: Branch[] = [];
  let p = 0;
  let k = 0;
  const { pieces, lengths, numbers } = segments;
  for (let i = 0; i < count; i++) {
    const own: number[][] = [];
    for (let j = 0; j < pieces[i]; j++) {
      const n = lengths[p++];
      const piece: number[] = [];
      for (let m = 0; m < n; m++) piece.push(numbers[k++]);
      own.push(piece);
    }
    const branch: Branch = {};
    for (const key of keys) {
      if (key === "segments") branch.segments = own;
      else if (key === "compiled" && body)
        branch.compiled = new PlacedCurve(body, i);
      else branch[key] = key in columns ? columns[key][i] : shared[key];
    }
    out.push(branch);
  }
  return out;
}

type Graphs = Record<string, Branch[] | Packed | undefined>;

/** Pack what the worker is about to send. */
export function packGraphs<T extends { graphChanges?: Graphs }>(result: T): T {
  const graphs = result.graphChanges;
  for (const id in graphs) {
    const branches = graphs[id] as Branch[];
    if (!Array.isArray(branches)) continue;
    const packed = pack(branches);
    if (packed) graphs[id] = packed;
    else
      for (const b of branches)
        if (b.compiled instanceof PlacedCurve) b.compiled = b.compiled.plain();
  }
  return result;
}

/** Undo `packGraphs` in the page. */
export function unpackGraphs(graphs: Graphs) {
  for (const id in graphs) {
    const packed = graphs[id];
    if (packed && "dsmPacked" in packed) graphs[id] = unpack(packed);
  }
  return graphs;
}
