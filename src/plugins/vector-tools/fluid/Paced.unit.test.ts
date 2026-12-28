import { Paced } from "./Paced";

function runFor(ms: number, cost: number) {
  let now = 0;
  let runs = 0;
  const paced = new Paced(250, 0.1, () => now);
  while (now < ms) {
    paced.run(() => {
      now += cost;
      runs++;
    });
    now += 1;
  }
  return runs;
}

test("cheap work runs at its interval", () => {
  expect(runFor(10_000, 2)).toBe(40);
});

test("dear work waits, and keeps to its share of the time", () => {
  const runs = runFor(60_000, 100);
  expect(runs * 100).toBeLessThanOrEqual(0.1 * 60_000 + 100);
  expect(runs).toBeGreaterThan(55);
});
