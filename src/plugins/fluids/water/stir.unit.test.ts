import { FlipFluid } from "./flip.js";

const OPTIONS = {
  cfl: 1,
  flipRatio: 0.9,
  separate: true,
  solver: "pcg",
  transfer: "apic",
  advect: "grid",
  gx: 0,
  gy: 0,
};
const SIDE = 0.4;

/** How fast a slow swirl in a full square box dies away, a second. */
function dying(viscosity: number, h: number) {
  const n = Math.round(SIDE / h) + 2;
  const fluid: any = new FlipFluid({
    width: n * h,
    height: n * h,
    h,
    maxParticles: 4 * n * n,
  });
  fluid.fill(h, h, h + SIDE, h + SIDE);
  const slow = 0.02;
  for (let i = 0; i < fluid.numParticles; i++) {
    const [x, y] = [0, 1].map(
      (k) => (Math.PI * (fluid.pos[2 * i + k] - h)) / SIDE
    );
    // The slowest swirl's shape, near enough: it is what is left soon.
    fluid.vel[2 * i] = slow * Math.sin(x) ** 2 * Math.sin(2 * y);
    fluid.vel[2 * i + 1] = -slow * Math.sin(2 * x) * Math.sin(y) ** 2;
  }
  const energy = () => {
    let sum = 0;
    for (const f of [fluid.u, fluid.v]) for (const x of f) sum += x * x;
    return sum;
  };
  const rate = (52.345 * viscosity) / SIDE ** 2;
  const dt = Math.min(0.1 / rate, 1 / 60);
  const run = (time: number) => {
    const steps = Math.ceil(time / dt);
    for (let k = 0; k < steps; k++) fluid.step(dt, { ...OPTIONS, viscosity });
    return steps * dt;
  };
  run(0.5 / rate);
  const before = energy();
  const time = run(0.7 / rate);
  return Math.log(before / energy()) / (2 * time) / rate;
}

// The slowest swirl of a square of side L dies away as 52.345 nu / L^2.
test.each([
  [0.001, 0.02],
  [0.01, 0.02],
  [0.01, 0.01],
  [0.1, 0.02],
])("viscosity %d at cells of %d m", (viscosity, h) => {
  const found = dying(viscosity, h);
  expect(found).toBeGreaterThan(0.85);
  expect(found).toBeLessThan(1.15);
});
