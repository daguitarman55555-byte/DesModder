import type { FromSolver } from "./messages";
import { gapFor, Player } from "./Player";
import { readWaterConfig } from "./WaterSession";

const picture = (time: number, cost: FromSolver["cost"]): FromSolver => ({
  run: 1,
  engine: "cpu",
  tank: { width: 1, height: 1, h: 0.01, seedDx: 0.006, seedDy: 0.005 },
  key: {
    time,
    count: 0,
    pos: new Float32Array(),
    spray: new Float32Array(),
    disc: { active: false, x: 0, y: 0, r: 0, vx: 0, vy: 0 },
  },
  cost,
});

/** A solver that takes `step` ms a step, each 5 ms of water, in real time. */
function play(
  each: number | (() => number),
  seconds: number,
  wanted: Player["wanted"] = "auto"
) {
  const asked: number[] = [];
  const player = new Player((duration) => asked.push(duration));
  player.wanted = wanted;
  let time = 0;
  const solved = (cost: FromSolver["cost"]) =>
    player.receive(picture(time, cost));
  solved({ step: 0, rest: 0, longest: 0.005 });
  let free = 0;
  let takes = 0;
  const shown: number[] = [];
  let early = 0;
  for (let now = 0; now < seconds * 1000; now += 1000 / 120) {
    while (asked.length > 0) {
      const steps = Math.ceil(asked[0] / 0.005 - 1e-9);
      if (takes === 0)
        for (let i = 0; i < steps; i++)
          takes += typeof each === "number" ? each : each();
      if (free + takes > now) break;
      free = Math.max(free + takes, now - 5);
      time += asked.shift()!;
      solved({ step: takes / steps, rest: 0.5, longest: 0.005 });
      takes = 0;
    }
    player.tick(1 / 120);
    shown.push(player.shown!.time);
    if (now < 3000) early = player.stalls;
  }
  return { player, shown, stalls: player.stalls - early };
}

describe("the water's clock", () => {
  test("a fast computer shows real time", () => {
    const { player, shown, stalls } = play(1, 20);
    expect(player.speed).toBe(1);
    expect(stalls).toBe(0);
    const late = shown.slice(-240);
    expect(late.at(-1)! - late[0]).toBeCloseTo(239 / 120, 3);
  });

  test("a slow one shows slow motion, and never waits or jumps", () => {
    const { player, shown, stalls } = play(25, 20);
    expect(player.speed).toBeLessThan(0.5);
    expect(stalls).toBe(0);
    const late = shown.slice(-480);
    const moves = late.slice(1).map((t, i) => t - late[i]);
    // Every frame of a 120 Hz screen moves on by as much as the last.
    for (const move of moves) expect(move).toBeCloseTo(player.speed / 120, 9);
  });

  test("a late answer now and then is not seen", () => {
    // Every 300th step takes 100 ms, as on a busy computer.
    let n = 0;
    const { player, stalls } = play(() => (++n % 300 === 0 ? 100 : 3), 20);
    expect(stalls).toBe(0);
    expect(player.speed).toBeGreaterThanOrEqual(1 / 2);
  });

  test("a speed the user picks is kept", () => {
    expect(play(25, 5, 1 / 4).player.speed).toBe(1 / 4);
  });

  test("solved pictures are spaced so that the solver can keep up", () => {
    const cost = { step: 20, rest: 2, longest: 0.005 };
    expect(gapFor(1, cost)).toBeUndefined();
    // 2 + 20 ms fit in 70% of two sixtieths of a second, not of one.
    expect(gapFor(1 / 8, cost)).toBe(2);
  });

  test("the picture is between the two solved ones round its time", () => {
    const player = new Player(() => {});
    player.wanted = 1;
    for (let i = 0; i <= 14; i++)
      player.receive(
        picture(i / 10, { step: i === 0 ? 0 : 1, rest: 0, longest: 0.01 })
      );
    player.tick(0.05);
    player.tick(0.08);
    const { from, to, mix } = player.shown!;
    expect([from.time, to.time]).toEqual([0.1, 0.2]);
    expect(mix).toBeCloseTo(0.3, 9);
  });
});

test("a saved setting that makes no sense falls back to the default", () => {
  expect(readWaterConfig("").scene).toBe("dam");
  expect(readWaterConfig("null").scene).toBe("dam");
  expect(
    readWaterConfig(
      '{"scene":"sea","detail":3,"speed":7,"place":{"x":0,"y":0,"metre":-1}}'
    )
  ).toEqual({
    scene: "dam",
    detail: "normal",
    speed: "auto",
    solid: true,
    place: undefined,
  });
});
