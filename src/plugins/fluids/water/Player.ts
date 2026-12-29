/**
 * The water's clock. The solver works ahead by a few pictures; the player
 * runs through them at a steady rate and says which two the screen is
 * between, so motion is as smooth as the screen is fast, whatever a step
 * costs. It also picks the speed: real time where the computer can, and the
 * fastest slow motion that never waits where it cannot.
 */
import type { FromSolver, Key } from "./messages";

/** Playback speeds Auto chooses from. */
export const SPEEDS = [
  1,
  3 / 4,
  1 / 2,
  3 / 8,
  1 / 4,
  1 / 8,
  1 / 16,
  1 / 32,
  1 / 64,
] as const;
/**
 * How long the solved pictures ahead must last, in seconds. A solver that is
 * fast enough still answers late now and then, by 50 to 130 ms on a busy
 * computer, so what is kept is time, not a number of pictures. Less while
 * something is pulled through the water, which answers the pointer that much
 * later; more after the screen has had to wait, and then slowly less again.
 */
const LEAD = 0.16;
const LEAD_DRAGGING = 0.07;
const LONGEST_LEAD = 0.35;
const LEAD_GROWTH = 1.5;
const LEAD_FADES = 20;
/** So many waits in so many seconds mean the plan is wrong, not unlucky. */
const TOO_MANY = 3;
const COUNTED = 4;
/** Plans in a row that must allow the next speed up, or one beyond it. */
const SURE = 4;
const QUITE_SURE = 2;
/** Solved pictures come at most this many sixtieths of a second apart. */
const WIDEST_GAP = 6;
/**
 * The part of the solver's time a plan may fill. Pictures are solved well ahead,
 * so what counts is what most of them cost, not the worst: planned by the worst
 * step, the worst rest and the shortest stride at once, it went half as fast as
 * it could.
 */
const BUSY = 0.78;
/** Costs remembered, and how many a plan needs. */
const REMEMBERED = 60;
const ENOUGH = 8;
/** The first few, taken while the browser still compiles the solver. */
const WARMING = 6;

export interface Shown {
  from: Key;
  to: Key;
  /** How far from one to the other, 0 to 1. */
  mix: number;
  /** Simulated time, in seconds. */
  time: number;
}

interface Costs {
  step: number;
  rest: number;
  longest: number;
}

const near = (values: number[], part: number) => {
  const sorted = [...values].sort((a, b) => a - b);
  return sorted[Math.min(sorted.length - 1, Math.floor(part * sorted.length))];
};

/** Sixtieths of a second between solved pictures at a speed, if any will do. */
export function gapFor(speed: number, cost: Costs): number | undefined {
  for (let gap = 1; gap <= WIDEST_GAP; gap++) {
    const steps = Math.max(
      1,
      Math.ceil((gap * speed) / 60 / cost.longest - 1e-9)
    );
    if (cost.rest + steps * cost.step <= (BUSY * gap * 1000) / 60) return gap;
  }
  return undefined;
}

export class Player {
  /** "auto", or the speed the user holds it to. */
  wanted: "auto" | number = "auto";
  dragging = false;
  /** Times the screen caught up with the solver. */
  stalls = 0;

  private keys: Key[] = [];
  private pending = 0;
  private at = 0;
  /** How far the solver has been asked to go, and how late shapes come. */
  private asked = 0;
  private late = 0;
  private automatic = 1 / 2;
  private gap = 1;
  private costs: Costs[] = [];
  private warming = WARMING;
  /** How long ago each of the last waits was, in seconds. */
  private waits: number[] = [];
  private extra = 1;
  private faster = 0;
  private sincePlan = 0;
  private waiting = false;

  constructor(private readonly solve: (duration: number) => void) {}

  get speed() {
    return this.wanted === "auto" ? this.automatic : this.wanted;
  }

  /** How fast the water really goes now: not at all where it waits. */
  get pace() {
    return this.at === 0 || this.waiting ? 0 : this.speed;
  }

  reset() {
    this.keys = [];
    this.pending = 0;
    this.at = 0;
    this.asked = 0;
    this.late = 0;
    this.gap = 1;
    this.costs = [];
    this.warming = WARMING;
    this.waits = [];
    this.extra = 1;
    this.faster = 0;
    this.sincePlan = 0;
    this.stalls = 0;
    this.waiting = false;
  }

  receive({ key, cost }: FromSolver) {
    this.keys.push(key);
    if (cost.step === 0) return;
    this.pending = Math.max(0, this.pending - 1);
    if (this.warming > 0) this.warming--;
    else this.costs.push(cost);
    if (this.costs.length > REMEMBERED) this.costs.shift();
  }

  /** Runs the clock on by `wall` seconds and keeps the solver at work. */
  tick(wall: number) {
    const last = this.keys.at(-1);
    if (!last) return;
    // A page that was hidden goes on from where it was.
    const step = Math.min(wall, 0.1);
    this.waits = this.waits.map((w) => w + step).filter((w) => w < COUNTED);
    this.extra = Math.max(1, this.extra * (1 - step / LEAD_FADES));
    this.sincePlan += step;
    // Nothing moves until a few steps have been timed: the first second used
    // to guess, and stumble.
    if (this.at === 0 && this.costs.length < ENOUGH) {
      this.sincePlan = Infinity;
      this.request();
      return;
    }
    if (this.at === 0) this.plan(true);
    const next = this.at + step * this.speed;
    if (next > last.time) {
      this.at = last.time;
      // The start has nothing to wait for yet, and one wait counts once.
      if (last.time > 0 && !this.waiting) {
        this.stalls++;
        this.waits.push(0);
        this.extra *= LEAD_GROWTH;
      }
      this.waiting = true;
    } else {
      this.at = next;
      this.waiting = false;
    }
    while (this.keys.length > 2 && this.keys[1].time <= this.at)
      this.keys.shift();
    this.plan();
    this.request();
  }

  /**
   * When a shape drawn now is to be there, which the solver must not have
   * passed. Always as long after, so that it moves as evenly as it was drawn:
   * solves are asked for in bunches, and the first took all of the way.
   */
  due(moving: boolean) {
    const gap = (this.gap * this.speed) / 60;
    const need = Math.max(this.asked - this.at, (this.wantedAhead + 1) * gap);
    const before = moving ? this.late - this.speed / 600 : 0;
    this.late = Math.max(need, before);
    return this.at + this.late;
  }

  private get wantedAhead() {
    const lead = this.dragging ? LEAD_DRAGGING : LEAD;
    this.extra = Math.min(this.extra, LONGEST_LEAD / lead);
    return Math.max(
      // At the start, enough of them to have timed the solver.
      this.at === 0 ? WARMING + ENOUGH + 1 : 2,
      Math.ceil((lead * this.extra * 60) / this.gap)
    );
  }

  private request() {
    const wanted = this.wantedAhead;
    let ahead = this.pending;
    for (const key of this.keys) if (key.time > this.at) ahead++;
    for (; ahead < wanted; ahead++) {
      this.pending++;
      const duration = (this.gap * this.speed) / 60;
      this.asked += duration;
      this.solve(duration);
    }
  }

  /** Once a second, from what steps have cost of late. */
  private plan(first = false) {
    if (this.costs.length < ENOUGH || this.sincePlan < 1) return;
    this.sincePlan = 0;
    const cost: Costs = {
      step: near(
        this.costs.map((c) => c.step),
        0.6
      ),
      rest: near(
        this.costs.map((c) => c.rest),
        0.6
      ),
      longest: near(
        this.costs.map((c) => c.longest),
        0.3
      ),
    };
    if (this.wanted === "auto") {
      const slowest = SPEEDS.length - 1;
      let pick = SPEEDS.findIndex((s) => gapFor(s, cost) !== undefined);
      if (pick < 0) pick = slowest;
      const now = SPEEDS.indexOf(this.automatic);
      if (this.waits.length >= TOO_MANY && pick <= now) {
        pick = Math.min(now + 1, slowest);
        this.waits = [];
      }
      // Slower at once, faster only when that is sure to last.
      this.faster = pick < now ? this.faster + 1 : 0;
      if (first) this.faster = 0;
      else if (pick < now)
        pick =
          this.faster < (pick < now - 1 ? QUITE_SURE : SURE) ? now : now - 1;
      if (pick !== now) this.faster = 0;
      this.automatic = SPEEDS[pick];
    }
    this.gap = gapFor(this.speed, cost) ?? WIDEST_GAP;
  }

  get shown(): Shown | undefined {
    const [from, to = from] = this.keys;
    if (!from) return undefined;
    const span = to.time - from.time;
    const mix = span > 0 ? (this.at - from.time) / span : 1;
    return { from, to, mix: Math.max(0, Math.min(1, mix)), time: this.at };
  }
}
