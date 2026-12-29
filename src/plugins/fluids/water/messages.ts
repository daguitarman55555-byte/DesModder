import type { Disc, SceneId } from "./scenes";

/** Where the pointer's disc is wanted, in metres. */
export interface Drag {
  active: boolean;
  x: number;
  y: number;
}

export type ToSolver =
  | { type: "start"; run: number; scene: SceneId; cell: number }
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
