import type { Stuff } from "../liquids";
import type { Disc, SceneId } from "./scenes";

/** What stands in the water, in the tank's metres: x, y, x, y and on. */
export interface Shapes {
  /** Closed outlines of solids; NaN parts one with several, for holes. */
  fills: Float32Array[];
  /** Curves, which stand as thin walls. */
  walls: Float32Array[];
  /** What each is, by which it is found again among the next. */
  names?: { fills: string[]; walls: string[] };
  /** Counts the shapes sent. */
  number?: number;
  /** When they are to be there, seconds of water. */
  due?: number;
  /** The part of the paper they were read from: x and y from, x and y to. */
  seen?: [number, number, number, number];
}

/** What fills the tank, as far as it matters to how it moves. */
export interface Runs {
  /** By the numbers the particles bear. */
  liquids: Stuff[];
  /** m/s^2 */
  gravity: number;
  /** How large it stands for (liquids.ts SIZES). */
  times: number;
}
/** Thicker than this it is solved for its viscosity, m^2/s. */
export const THICK = 3e-6;

/** Where the pointer's disc is wanted, in metres. */
export interface Drag {
  active: boolean;
  x: number;
  y: number;
  /** It pours the liquid of this number instead of pushing what is there. */
  pours?: number;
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
  /** Several liquids may be asked for soon. */
  | { type: "ready" }
  /** `whole`: all there is becomes the first of them. */
  | { type: "liquid"; liquid: Runs; whole: boolean }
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
  /** Which liquid each particle is of, where there are several. */
  kinds?: Uint8Array<ArrayBuffer>;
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
  /** Why nothing more can be poured in, if it cannot. */
  refused?: "full" | "single";
  cost: {
    /** Milliseconds a step. */
    step: number;
    /** Milliseconds a picture takes besides its steps. */
    rest: number;
    /** The longest step the water's speed allows now, seconds. */
    longest: number;
  };
}
