/**
 * What is in the tank. A liquid moves by its viscosity over its density alone
 * (and by gravity), so mercury runs like water however heavy it is, and honey
 * creeps. Surface tension is not solved for: in a tank a metre wide it only
 * matters to drops smaller than a cell.
 */
export interface Liquid {
  id: string;
  name: string;
  /** kg/m^3 */
  density: number;
  /** mPa s, which is 1 for water. */
  viscosity: number;
  /** As in CSS, "#rrggbb": what is seen in a depth of it. */
  colour: string;
  /** 0 to 1: nothing is seen through it, or it is clear as water. */
  clarity: number;
  /** How it bends light, as a refractive index. */
  bend: number;
  metal?: boolean;
  /** Keeps apart from water, as oil does, where others mix with it. */
  apart?: boolean;
}

/** At 20 C, and for lava as it runs; honey and syrup differ jar by jar. */
export const LIQUIDS: readonly Liquid[] = [
  {
    id: "water",
    name: "Water",
    density: 998,
    viscosity: 1,
    colour: "#1a6b85",
    clarity: 1,
    bend: 1.333,
  },
  {
    id: "milk",
    name: "Milk",
    density: 1030,
    viscosity: 2,
    colour: "#f7f3e8",
    clarity: 0,
    bend: 1.35,
  },
  {
    id: "oliveOil",
    name: "Olive oil",
    density: 911,
    viscosity: 84,
    colour: "#b9a01c",
    clarity: 0.8,
    bend: 1.47,
    apart: true,
  },
  {
    id: "syrup",
    name: "Maple syrup",
    density: 1330,
    viscosity: 170,
    colour: "#8a3a08",
    clarity: 0.55,
    bend: 1.46,
  },
  {
    id: "glycerine",
    name: "Glycerine",
    density: 1261,
    viscosity: 1410,
    colour: "#d5e6e4",
    clarity: 1,
    bend: 1.473,
  },
  {
    id: "honey",
    name: "Honey",
    density: 1420,
    viscosity: 10000,
    colour: "#e08a0c",
    clarity: 0.5,
    bend: 1.49,
  },
  {
    id: "mercury",
    name: "Mercury",
    density: 13546,
    viscosity: 1.53,
    colour: "#dfe2e6",
    clarity: 0,
    bend: 1.6,
    metal: true,
    apart: true,
  },
  {
    id: "lava",
    name: "Lava",
    density: 2700,
    viscosity: 100000,
    colour: "#ff5a0a",
    clarity: 0,
    bend: 1.6,
    apart: true,
  },
];

export const GRAVITIES = [
  { id: "earth", label: "Earth", g: 9.81 },
  { id: "moon", label: "Moon", g: 1.62 },
  { id: "mars", label: "Mars", g: 3.71 },
  { id: "jupiter", label: "Jupiter", g: 24.8 },
  { id: "none", label: "None", g: 0 },
] as const;
export type GravityId = (typeof GRAVITIES)[number]["id"];

/**
 * How large a tank stands for, over the size it is solved at, which is about a
 * metre. Lengths a hundred times as long are gravity a hundredth as strong, and
 * rubbing a ten-thousandth: the same work, and the waves of so much water.
 */
export const SIZES = [
  { times: 1, label: "1 m" },
  { times: 10, label: "10 m" },
  { times: 100, label: "100 m" },
  { times: 1000, label: "1 km" },
] as const;

export interface LiquidConfig {
  /** What the tank is filled with. */
  chosen: string;
  /** What dragging in the tank does, and the liquid it places. */
  drag: "push" | "place";
  placed: string;
  custom: Liquid[];
  gravity: GravityId;
  /** One of SIZES. */
  times: number;
}

/** What a custom liquid may be, least and most. */
export const LIMITS = {
  density: [100, 25000],
  viscosity: [0, 1e6],
  clarity: [0, 1],
  bend: [1, 2.5],
} as const;
export type Measure = keyof typeof LIMITS;

export function within(measure: Measure, value: number) {
  const [least, most] = LIMITS[measure];
  return Math.min(most, Math.max(least, value));
}

function readLiquid(saved: unknown): Liquid | undefined {
  const { id, name, colour, metal, apart, ...rest } = (saved ??
    {}) as Partial<Liquid>;
  if (typeof id !== "string" || typeof name !== "string") return undefined;
  if (typeof colour !== "string" || !/^#[\da-f]{6}$/i.test(colour))
    return undefined;
  const measures = Object.keys(LIMITS) as Measure[];
  if (!measures.every((m) => Number.isFinite(rest[m]))) return undefined;
  const [density, viscosity, clarity, bend] = measures.map((m) =>
    within(m, rest[m]!)
  );
  return {
    id,
    name: name.slice(0, 40),
    colour,
    density,
    viscosity,
    clarity,
    bend,
    ...(metal === true && { metal }),
    ...(apart === true && { apart }),
  };
}

export function readLiquidConfig(text: string): LiquidConfig {
  let saved: Partial<LiquidConfig> = {};
  try {
    saved = JSON.parse(text) ?? {};
  } catch {}
  const custom = (Array.isArray(saved.custom) ? saved.custom : [])
    .map(readLiquid)
    .filter((liquid) => liquid !== undefined);
  const known = (wanted: unknown, otherwise: string) =>
    [...LIQUIDS, ...custom].find(({ id }) => id === wanted)?.id ?? otherwise;
  return {
    custom,
    chosen: known(saved.chosen, "water"),
    drag: saved.drag === "place" ? "place" : "push",
    placed: known(saved.placed, "honey"),
    gravity: GRAVITIES.some(({ id }) => id === saved.gravity)
      ? saved.gravity!
      : "earth",
    times: SIZES.find(({ times }) => times === saved.times)?.times ?? 1,
  };
}

export const findLiquid = ({ custom }: LiquidConfig, wanted: string) =>
  [...LIQUIDS, ...custom].find(({ id }) => id === wanted);
export const chosenLiquid = (config: LiquidConfig) =>
  findLiquid(config, config.chosen) ?? LIQUIDS[0];
export const placedLiquid = (config: LiquidConfig) =>
  findLiquid(config, config.placed) ?? LIQUIDS[0];

/** As it is where the tank is solved. */
export const gravityOf = (config: LiquidConfig) =>
  GRAVITIES.find(({ id }) => id === config.gravity)!.g / config.times;

/**
 * Viscosity over density, m^2/s. Past the most, nothing is seen to change, and
 * with none at all the rubbing at a wall would be nought over nought.
 */
export const kinematic = ({ viscosity, density }: Liquid) =>
  Math.min(Math.max(viscosity / 1000 / density, 1e-8), 1);

/** What a solver needs of a liquid. */
export interface Stuff {
  /** kg/m^3 */
  density: number;
  /** Viscosity over density, m^2/s. */
  viscosity: number;
  apart: boolean;
}
export const stuffOf = (liquid: Liquid, times: number): Stuff => ({
  density: liquid.density,
  viscosity: kinematic(liquid) / times ** 2,
  apart: liquid.apart === true,
});

/** More kinds than this at once a tank does not hold. */
export const MOST_KINDS = 8;

/**
 * The liquids in a tank, each by the number its particles bear: the first is
 * what it was filled with, the others have been placed in it.
 */
export class Contents {
  list: Liquid[] = [];

  private filled?: string;
  /** Fills it all with this one, unless that is what it was filled with. */
  fill(liquid: Liquid) {
    const another = liquid.id !== this.filled;
    if (another) this.list = [liquid];
    this.filled = liquid.id;
    return another;
  }
  /** A tank as it begins. An empty one has only what is placed in it. */
  begin(
    from: { liquid: () => Liquid; placing: () => Liquid | undefined },
    empty: boolean
  ) {
    const liquid = from.liquid();
    this.list = [(empty ? from.placing() : undefined) ?? liquid];
    this.filled = liquid.id;
  }
  /** The number of a liquid that is to be placed; none where there is no room. */
  add(liquid: Liquid): number | undefined {
    const at = this.list.findIndex(({ id }) => id === liquid.id);
    if (at >= 0) return at;
    if (this.list.length >= MOST_KINDS) return undefined;
    this.list = [...this.list, liquid];
    return this.list.length - 1;
  }
  /** As they are now: the user may have changed one, or thrown it away. */
  renew(find: (id: string) => Liquid | undefined) {
    const now = this.list.map((liquid) => find(liquid.id) ?? liquid);
    if (now.some((liquid, i) => liquid !== this.list[i])) this.list = now;
  }
}

/** What the picture needs of a liquid (tank/look.js). */
export interface LiquidLook {
  drink: number[];
  glow: number[];
  bend: number;
  froth: number;
  metal: boolean;
}

export function lookOf(liquid: Liquid): LiquidLook {
  const channels = [1, 3, 5].map(
    (at) => parseInt(liquid.colour.slice(at, at + 2), 16) / 255
  );
  // Clear: metres deep before it hides what is behind. Not clear: a skin.
  const strength = 1.3 * 60 ** (1 - liquid.clarity);
  return {
    // Its colour is what it leaves of the light, so it takes the rest.
    drink: channels.map(
      (c) => strength * (0.25 + 0.9 * -Math.log(Math.max(c, 0.05)))
    ),
    glow: channels,
    bend: liquid.bend,
    // What is thick lets no bubbles in, nor out.
    froth: liquid.metal ? 0 : Math.exp(-kinematic(liquid) / 2e-5),
    metal: liquid.metal === true,
  };
}
