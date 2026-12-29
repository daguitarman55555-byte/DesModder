import {
  chosenLiquid,
  gravityOf,
  kinematic,
  LIQUIDS,
  lookOf,
  readLiquidConfig,
  within,
} from "./liquids";

const own = { ...LIQUIDS[0], id: "own1", name: "Slime", viscosity: 5000 };

test("with nothing saved, or nonsense, it is water on Earth", () => {
  for (const text of ["", "null", "{", '{"chosen":"gone","gravity":3}']) {
    const config = readLiquidConfig(text);
    expect(chosenLiquid(config).id).toBe("water");
    expect(gravityOf(config)).toBe(9.81);
    expect(config.custom).toEqual([]);
  }
});

test("a liquid of one's own is kept, within what can be solved", () => {
  const saved = { chosen: "own1", gravity: "moon", custom: [own] };
  const config = readLiquidConfig(JSON.stringify(saved));
  expect(chosenLiquid(config)).toEqual(own);
  expect(gravityOf(config)).toBe(1.62);
  const wild = { ...own, density: -5, viscosity: 1e12 };
  const [tamed] = readLiquidConfig(JSON.stringify({ custom: [wild] })).custom;
  expect(tamed.density).toBe(100);
  expect(tamed.viscosity).toBe(1e6);
});

test("one that is not whole is left out", () => {
  const { colour, ...noColour } = own;
  const custom = [noColour, { ...own, colour: "red" }, { id: "own2" }, null];
  expect(colour).toBeTruthy();
  expect(readLiquidConfig(JSON.stringify({ custom })).custom).toEqual([]);
});

test("mercury runs like water, and honey thousands of times slower", () => {
  const nu = (id: string) => kinematic(LIQUIDS.find((l) => l.id === id)!);
  expect(nu("water")).toBeCloseTo(1.002e-6, 9);
  expect(nu("mercury")).toBeLessThan(nu("water"));
  expect(nu("honey") / nu("water")).toBeGreaterThan(5000);
  expect(within("clarity", 7)).toBe(1);
});

test("a liquid takes least of its own colour from the light", () => {
  for (const liquid of LIQUIDS) {
    const { drink, glow } = lookOf(liquid);
    const most = glow.indexOf(Math.max(...glow));
    expect(drink[most]).toBe(Math.min(...drink));
    expect(drink.every((d) => d > 0)).toBe(true);
  }
});
