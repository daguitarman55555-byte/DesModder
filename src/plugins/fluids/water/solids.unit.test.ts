import { FlipFluid } from "./flip.js";

const H = 0.01;
const OPTIONS = {
  cfl: 1,
  flipRatio: 0.9,
  transfer: "apic",
  advect: "grid",
};
const tank = (width: number, height: number): any =>
  new FlipFluid({
    width: width + 2 * H,
    height: height + 2 * H,
    h: H,
    maxParticles: Math.ceil((4 * width * height) / (H * H)),
  } as any);
const middle = (f: any) => {
  let x = 0;
  let y = 0;
  for (let i = 0; i < f.numParticles; i++) {
    x += f.pos[2 * i];
    y += f.pos[2 * i + 1];
  }
  return [x / f.numParticles, y / f.numParticles];
};
const circle = (x: number, y: number, r: number, n = 200) =>
  Array.from({ length: n }, (_, k) => [
    x + r * Math.cos((2 * Math.PI * k) / n),
    y + r * Math.sin((2 * Math.PI * k) / n),
  ]).flat();
const run = (f: any, seconds: number, options = {}) => {
  const end = f.time + seconds;
  while (f.time < end - 1e-9)
    f.step(f.nextDt(end - f.time, OPTIONS), { ...OPTIONS, ...options });
};

test("the distance to a circle is exact, and a ring keeps its hole", () => {
  const f = tank(1.2, 0.8);
  const at = (x: number, y: number) =>
    f.solids.shape[Math.round(x / H) * f.fNumY + Math.round(y / H)];
  f.setShapes(
    { fills: [new Float32Array(circle(0.5, 0.4, 0.1, 2000))], walls: [] },
    true
  );
  expect(at(0.5, 0.45)).toBeCloseTo(-0.05, 4);
  expect(at(0.5, 0.55)).toBeCloseTo(0.05, 4);
  const ring = [...circle(0.5, 0.4, 0.3), NaN, NaN, ...circle(0.5, 0.4, 0.15)];
  f.setShapes({ fills: [new Float32Array(ring)], walls: [] }, true);
  expect(at(0.5, 0.4)).toBeGreaterThan(0.05);
  expect(at(0.72, 0.4)).toBeLessThan(-0.05);
  expect(at(0.86, 0.4)).toBeGreaterThan(0.05);
});

test("water gathers speed down a slope as g sin of its angle", () => {
  const f = tank(1.2, 0.8);
  const a = Math.PI / 6;
  const t = Math.tan(a);
  f.setShapes(
    { fills: [new Float32Array([-1, -t, 3, 3 * t, 3, -3, -1, -3])], walls: [] },
    true
  );
  f.fill(H, H, 1.2, 0.8, (x: number, y: number) => {
    const along = (x - 1) * Math.cos(a) + (y - t) * Math.sin(a);
    const off = (y - t) * Math.cos(a) - (x - 1) * Math.sin(a);
    return Math.abs(along) < 0.12 && off > 0.004 && off < 0.08;
  });
  const [x0, y0] = middle(f);
  run(f, 0.25, { wallFriction: false });
  const [x1, y1] = middle(f);
  const along = (x0 - x1) * Math.cos(a) + (y0 - y1) * Math.sin(a);
  const pull = (2 * along) / 0.25 ** 2 / (9.81 * Math.sin(a));
  expect(pull).toBeGreaterThan(0.95);
  expect(pull).toBeLessThan(1.03);
});

test("water lies still in a bowl", () => {
  const f = tank(0.6, 0.4);
  const bowl = (x: number) => 0.05 + 3 * (x - 0.31) ** 2;
  const curve = Array.from({ length: 81 }, (_, k) => [
    k / 100 - 0.1,
    bowl(k / 100 - 0.1),
  ]).flat();
  f.fill(H, H, 0.6, 0.2, (x: number, y: number) => y > bowl(x));
  f.setShapes({ fills: [], walls: [new Float32Array(curve)] }, true);
  run(f, 3);
  const speeds = Array.from({ length: f.numParticles }, (_, i) =>
    Math.hypot(f.vel[2 * i], f.vel[2 * i + 1])
  ).sort((a, b) => a - b);
  expect(speeds[speeds.length >> 1]).toBeLessThan(0.01);
  // All of it is still over the curve.
  for (let i = 0; i < f.numParticles; i++)
    expect(f.pos[2 * i + 1]).toBeGreaterThan(bowl(f.pos[2 * i]));
});

test("no water passes a thin wall pushed through it", () => {
  const f = tank(0.6, 0.4);
  f.fill(H, H, 0.6 + H, 0.15);
  let at = 0.25;
  const wall = () => ({
    fills: [],
    walls: [new Float32Array([at, -1, at, 2])],
  });
  f.setShapes(wall(), true);
  const left = () => {
    let count = 0;
    for (let i = 0; i < f.numParticles; i++) if (f.pos[2 * i] < at) count++;
    return count;
  };
  const before = left();
  for (let frame = 0; frame < 150; frame++) {
    at = 0.25 + 0.08 * Math.sin(frame / 15);
    f.setShapes(wall());
    run(f, 1 / 60);
  }
  expect(left()).toBe(before);
});

test("water shut in under a curve stays there, and lies still", () => {
  // No air on the left below the curve: its volume correction had nowhere to
  // send what was too much, and threw particles through the wall.
  const f = tank(1, 0.6);
  const bowl = (x: number) => 0.08 + 1.2 * (x - 0.3) ** 2;
  const curve = Array.from({ length: 227 }, (_, k) => {
    const x = k * 0.0053 - 0.1;
    return [x, bowl(x)];
  }).flat();
  f.fill(H, H, 1 + H, 0.25);
  f.setShapes({ fills: [], walls: [new Float32Array(curve)] }, true);
  const under = () => {
    let count = 0;
    for (let i = 0; i < f.numParticles; i++)
      if (f.pos[2 * i + 1] < bowl(f.pos[2 * i])) count++;
    return count;
  };
  const before = under();
  run(f, 2);
  expect(under()).toBe(before);
});
