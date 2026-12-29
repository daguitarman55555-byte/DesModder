/**
 * The water's scenes, in metres and seconds, from the liquid bench
 * (docs/mockups/flip-bench/scenes.js), where the first three are measured
 * against experiments. They run where the solver runs, in its worker.
 */

/** What a scene may ask of either solver. */
export interface Liquid {
  h: number;
  r: number;
  width: number;
  height: number;
  seedDx: number;
  seedDy: number;
  time: number;
  numParticles: number;
  obstacle: Disc;
  fill: (
    x0: number,
    y0: number,
    x1: number,
    y1: number,
    inside?: (x: number, y: number) => boolean
  ) => void;
  addParticle: (x: number, y: number, vx?: number, vy?: number) => boolean;
}

/** The disc in the water, the pointer's or the paddle's. */
export interface Disc {
  active: boolean;
  x: number;
  y: number;
  r: number;
  vx: number;
  vy: number;
}

export interface Scene {
  id: SceneId;
  label: string;
  /** The water's room, without its walls. */
  width: number;
  height: number;
  about: string;
  setup: (f: Liquid) => void;
  /** Called before every step; made anew at each start. */
  driver?: (f: Liquid) => (dt: number, dragging: boolean) => void;
}

export type SceneId =
  | "empty"
  | "dam"
  | "runup"
  | "slosh"
  | "rest"
  | "drop"
  | "pour"
  | "paddle";

/** The disc under the pointer. */
export const DISC_RADIUS = 0.05;

export const SCENES: readonly Scene[] = [
  {
    id: "empty",
    label: "Empty tank",
    width: 1.2,
    height: 0.8,
    about:
      "Nothing is in it. Choose a liquid below, and drag in the tank to pour it.",
    setup: () => {},
  },
  {
    id: "dam",
    label: "Dam break",
    width: 1.2,
    // The jet climbs the far wall to about 2.6 times the column.
    height: 1.4,
    about:
      "A column of water 25 cm wide and 50 cm tall collapses along a dry floor and climbs the far wall.",
    setup: (f) => f.fill(f.h, f.h, f.h + 0.25, f.h + 0.5),
  },
  {
    id: "runup",
    label: "Wall run-up",
    width: 1.1,
    height: 1,
    about:
      "Water 30 cm deep is let go, runs 85 cm along the floor and climbs the end wall.",
    setup: (f) => f.fill(f.h, f.h, f.h + 0.25, f.h + 0.3),
  },
  {
    id: "slosh",
    label: "Sloshing",
    width: 0.5,
    height: 0.6,
    about:
      "A tank 50 cm wide starts with its surface tilted by 2 cm, and rocks until it comes to rest.",
    setup: (f) =>
      f.fill(
        f.h,
        f.h,
        f.h + 0.5,
        2 * f.h + 0.42,
        (x, y) => y < f.h + 0.4 + 0.02 * Math.cos((Math.PI * (x - f.h)) / 0.5)
      ),
  },
  {
    id: "rest",
    label: "Still water",
    width: 1,
    height: 0.6,
    about: "Water 30 cm deep with nothing moving. Pull something through it.",
    setup: (f) => f.fill(f.h, f.h, f.width - f.h, f.h + 0.3),
  },
  {
    id: "drop",
    label: "Drop",
    width: 1,
    height: 0.8,
    about: "A ball of water 16 cm across falls 30 cm into a pool 15 cm deep.",
    setup: (f) => {
      f.fill(f.h, f.h, f.width - f.h, f.h + 0.15);
      f.fill(
        0.42,
        0.47,
        0.58,
        0.63,
        (x, y) => (x - 0.5) ** 2 + (y - 0.55) ** 2 < 0.08 ** 2
      );
    },
  },
  {
    id: "pour",
    label: "Pour",
    width: 1,
    height: 0.8,
    about:
      "A tap 2 cm wide pours at 1 m/s into a shallow pool, until it is 30 cm deep.",
    setup: (f) => f.fill(f.h, f.h, f.width - f.h, f.h + 0.05),
    driver: (f) => {
      const speed = 1;
      const full = Math.floor(
        (0.3 * (f.width - 2 * f.h)) / (f.seedDx * f.seedDy)
      );
      let owed = 0;
      return (dt) => {
        if (f.numParticles >= full) return;
        owed += speed * dt;
        while (owed >= f.seedDy) {
          owed -= f.seedDy;
          for (let x = 0.2 + f.r; x <= 0.22 - f.r; x += f.seedDx)
            f.addParticle(x, 0.6 - owed, 0, -speed);
        }
      };
    },
  },
  {
    id: "paddle",
    label: "Paddle",
    width: 1,
    height: 0.6,
    about: "A 12 cm disc sweeps through 30 cm of water, at up to 0.75 m/s.",
    setup: (f) => f.fill(f.h, f.h, f.width - f.h, f.h + 0.3),
    driver: (f) => (dt, dragging) => {
      if (dragging) return;
      const o = f.obstacle;
      const x = 0.5 + 0.24 * Math.sin(Math.PI * (f.time + dt));
      o.vx = (x - (o.active ? o.x : x)) / dt;
      o.vy = 0;
      Object.assign(o, { active: true, x, y: 0.2, r: 0.06 });
    },
  },
];

export const sceneOf = (id: SceneId) =>
  SCENES.find((scene) => scene.id === id) ?? SCENES[0];
