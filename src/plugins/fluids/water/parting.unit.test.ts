import { FlipFluid } from "./flip.js";

/** Two alone on one spot were left there, and went as one from then on. */
describe("two particles on the very same spot", () => {
  const h = 0.05;
  const [low, high] = [h * 1.3, 0.5 - h * 1.3];
  it.each([
    [low, low],
    [high, low],
    [low, high],
    [0.25, 0.25],
  ])("part at %f, %f, and stay in the tank", (x, y) => {
    const fluid: any = new FlipFluid({
      width: 0.5,
      height: 0.5,
      h,
      maxParticles: 10,
    });
    fluid.addParticle(x, y);
    fluid.addParticle(x, y);
    for (let k = 0; k < 3; k++) fluid.pushParticlesApart(1);
    const [ax, ay, bx, by] = fluid.pos;
    expect(Math.hypot(ax - bx, ay - by)).toBeGreaterThan(1.9 * fluid.r);
    for (const at of [ax, ay, bx, by]) {
      expect(at).toBeGreaterThan(h);
      expect(at).toBeLessThan(0.5 - h);
    }
  });
});
