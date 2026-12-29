import type { Disc, SceneId } from "./scenes";

/** What stands in the water, in the tank's metres: x, y, x, y and on. */
export interface Shapes {
  /** Closed outlines of solids; NaN parts one with several, for holes. */
  fills: Float32Array[];
  /** Curves, which stand as thin walls. */
  walls: Float32Array[];
  /** Counts the shapes sent. */
  number?: number;
  /** When they are to be there, seconds of water. */
  due?: number;
  /** The part of the paper they were read from: x and y from, x and y to. */
  seen?: [number, number, number, number];
}

/** What fills the tank, as far as it matters to how it moves. */
export interface Runs {
  /** Viscosity over density, m^2/s. */
  viscosity: number;
  /** m/s^2 */
  gravity: number;
}
/** Thicker than this it is solved for its viscosity, m^2/s: the CPU does it. */
export const THICK = 3e-6;

/** Where the pointer's disc is wanted, in metres. */
export interface Drag {
  active: boolean;
  x: number;
  y: number;
}

export type ToSolver =
  | {
      type: "start";
      run: number;
      scene: SceneId;
      cell: number;
      shapes: Shapes;
      liquid: Runs;
    }
  | { type: "liquid"; liquid: Runs }
  | { type: "shapes"; shapes: Shapes }
  /** Solve this much more time, in seconds, and send the picture. */
  | { type: "solve"; duration: number }
  | { type: "drag"; drag: Drag };

/** The tank, which a run never changes. Metres. */
export interface Tank {
  width: number;
  height: number;
  h: number;
  seedDx: number;
  seedDy: number;
}

/** One solved picture. */
export interface Key {
  time: number;
  count: number;
  pos: Float32Array<ArrayBuffer>;
  spray: Float32Array<ArrayBuffer>;
  disc: Disc;
  /**
   * Signed distance to the graph's filled shapes and to its curves, in turn,
   * on the corners of the cells, column by column; null for none, and left out
   * where it is as before.
   */
  solid?: Float32Array<ArrayBuffer> | null;
  /** Which shapes these are: between two numbers, on the way between them. */
  shapes?: number;
}

export interface FromSolver {
  run: number;
  tank: Tank;
  key: Key;
  engine: "gpu" | "cpu";
  /** Set where the run cannot go on. */
  broken?: string;
  cost: {
    /** Milliseconds a step. */
    step: number;
    /** Milliseconds a picture takes besides its steps. */
    rest: number;
    /** The longest step the water's speed allows now, seconds. */
    longest: number;
  };
}
