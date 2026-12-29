import { brush, BRUSH, type Painted } from "./brush";

/** A tank a metre by half a metre, with nothing in it yet. */
const empty = (): Painted => {
  const h = 0.01;
  const tank: Painted = {
    h,
    r: 0.0028,
    width: 1,
    height: 0.5,
    seedDx: 0.0056,
    seedDy: 0.00485,
    fNumX: 100,
    fNumY: 50,
    restDensity: 3,
    numParticles: 0,
    pos: new Float32Array(60000),
    kinds: new Uint8Array(30000),
    kind: 0,
    solids: { active: false, at: () => 1 },
    addParticle: (x, y) => {
      const i = tank.numParticles++;
      tank.pos.set([x, y], 2 * i);
      tank.kinds[i] = tank.kind;
      return true;
    },
    sendKinds: () => {},
  };
  return tank;
};
const nearest = ({ pos, numParticles }: Painted) => {
  let least = Infinity;
  for (let i = 0; i < numParticles; i++)
    for (let j = 0; j < i; j++)
      least = Math.min(
        least,
        Math.hypot(pos[2 * i] - pos[2 * j], pos[2 * i + 1] - pos[2 * j + 1])
      );
  return least;
};

test("the brush fills the air it passes, and nothing twice", () => {
  const tank = empty();
  const line = [
    [0.3, 0.3],
    [0.5, 0.3],
  ] as const;
  expect(brush(tank, 1, line)).toBe(true);
  const { numParticles } = tank;
  const area = Math.PI * BRUSH ** 2 + 2 * BRUSH * 0.2;
  const each = tank.seedDx * tank.seedDy;
  expect(Math.abs((numParticles * each) / area - 1)).toBeLessThan(0.03);
  expect(tank.kinds.slice(0, numParticles).every((k) => k === 1)).toBe(true);
  expect(nearest(tank)).toBeGreaterThan(1.8 * tank.r);
  brush(tank, 1, line);
  expect(tank.numParticles).toBe(numParticles);
});

test("what liquid is under it becomes the one placed", () => {
  const tank = empty();
  brush(tank, 0, [[0.4, 0.2]]);
  const { numParticles } = tank;
  brush(tank, 2, [[0.4, 0.2]]);
  expect(tank.numParticles).toBe(numParticles);
  expect(tank.kinds.slice(0, numParticles).every((k) => k === 2)).toBe(true);
  // What pours on by itself is what the tank was filled with.
  expect(tank.kind).toBe(0);
});

test("it keeps out of the walls and of what stands in the tank", () => {
  const tank = empty();
  // Solid to the right of the middle.
  tank.solids = { active: true, at: (x) => 0.5 - x };
  brush(tank, 1, [
    [0, 0],
    [0.5, 0.02],
  ]);
  expect(tank.numParticles).toBeGreaterThan(100);
  for (let i = 0; i < tank.numParticles; i++) {
    const [x, y] = [tank.pos[2 * i], tank.pos[2 * i + 1]];
    expect(x).toBeGreaterThan(tank.h);
    expect(y).toBeGreaterThan(tank.h);
    expect(x).toBeLessThan(0.5);
  }
});

test("a full tank takes no more, and says so", () => {
  const tank = empty();
  tank.numParticles = Math.ceil(0.93 * 98 * 48 * 3);
  tank.pos.fill(0.9);
  expect(brush(tank, 1, [[0.2, 0.2]])).toBe(false);
});
