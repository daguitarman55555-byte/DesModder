import {
  chosenLiquid,
  findLiquid,
  stuffOf,
  Contents,
  gravityOf,
  kinematic,
  LIQUIDS,
  lookOf,
  MOST_KINDS,
  placedLiquid,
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

test("what is placed is remembered apart from what fills the tank", () => {
  const config = readLiquidConfig('{"drag":"place","placed":"lava"}');
  expect(chosenLiquid(config).id).toBe("water");
  expect(placedLiquid(config).id).toBe("lava");
  expect(readLiquidConfig('{"drag":"?","placed":"?"}')).toMatchObject({
    drag: "push",
    placed: "honey",
  });
});

test("a tank numbers its liquids, and holds only so many", () => {
  const contents = new Contents();
  contents.fill(LIQUIDS[0]);
  const { list } = contents;
  expect(contents.add(LIQUIDS[0])).toBe(0);
  expect(contents.list).toBe(list);
  expect(contents.add(LIQUIDS[1])).toBe(1);
  const own = (id: string) => ({ ...LIQUIDS[0], id });
  for (let i = 2; i < MOST_KINDS; i++) contents.add(own(`own${i}`));
  expect(contents.add(own("one more"))).toBeUndefined();
  // One that is changed changes in the tank; one thrown away stays in it.
  const thinner = { ...LIQUIDS[1], viscosity: 0.5 };
  contents.renew((id) => (id === thinner.id ? thinner : undefined));
  expect(contents.list[1].viscosity).toBe(0.5);
  expect(contents.list[2].id).toBe("own2");
});

test("a tank that stands for a larger one has its gravity and its rubbing", () => {
  const config = readLiquidConfig(JSON.stringify({ times: 100 }));
  expect(gravityOf(config)).toBeCloseTo(0.0981, 10);
  const honey = findLiquid(config, "honey")!;
  const [here, there] = [1, 100].map((n) => stuffOf(honey, n).viscosity);
  expect(there / here).toBeCloseTo(1e-4, 12);
  expect(readLiquidConfig(JSON.stringify({ times: 7 })).times).toBe(1);
});
