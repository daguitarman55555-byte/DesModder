/**
 * Decides how many fixed simulation steps each animation frame runs.
 *
 * A step always advances the simulation by the same amount of simulated time.
 * Frames only decide how many steps to run, never how long one is. That
 * separation is what makes the physics independent of the display: a lattice
 * Boltzmann step is only stable at the dt its relaxation time was chosen for,
 * and a 120 Hz monitor must not produce a different flow from a 60 Hz one. The
 * existing particle flow is frame-rate dependent (briefing §11.1). This is the
 * part of a simulation that must not be.
 *
 * The step count is computed from elapsed time since the start of the current
 * segment, not by adding up frame deltas. Adding deltas lets rounding
 * accumulate differently at each frame rate. Computing from elapsed time means
 * that at any given moment, every frame rate has asked for exactly the same
 * number of steps. A segment starts on play, on a change of rate or speed, and
 * after a stall.
 *
 * Two limits keep a slow machine usable, and both are reported rather than
 * hidden:
 * - **A frame budget.** A frame runs at most `maxStepsPerFrame` steps. When
 *   the GPU cannot keep up, the simulation runs slower than real time, and
 *   `realTimeFactor` says by how much. The steps themselves never change size.
 * - **A stall limit.** After a gap longer than `stallSeconds`, such as a
 *   hidden tab or a breakpoint, the debt is dropped instead of caught up in a
 *   burst that would freeze the page. The frame still gets one ordinary
 *   frame's worth of steps, so a machine whose every frame is slow keeps
 *   moving, slower than real time, instead of stopping dead.
 * - **A time budget** (docs/VECTOR_TOOLS_AIRFLOW_PLAN.md, step 1). The step
 *   cap was a count, 64, whatever a step cost: a 1024-cell tank ran 183 ms
 *   frames, 6 fps. The cap now follows the frames: while the smoothed frame
 *   interval runs well past the display's own rhythm after frames of several
 *   steps, it is cut by 30%; while it keeps that rhythm and steps are owed, it
 *   grows. The rhythm is learnt from the quickest frames, so a 30 Hz display
 *   is not mistaken for a slow 60 Hz one, and at any ordinary frame rate the
 *   physics is exactly as before.
 *
 *   It used to act only past 40 ms, which left a machine that could not keep
 *   up at 25 fps, and to climb back a step a frame, so it was over the edge
 *   again a fraction of a second after each cut: a stutter three times a
 *   second for as long as it ran. It now climbs slowly near where it last
 *   failed.
 *
 *   A cut is a trial, not a verdict. A long frame is often the page's own
 *   doing, such as Desmos working through a slider drag, and then fewer steps
 *   make it no shorter: they only leave the fluid at a thirtieth of real time
 *   with a solid outrunning it. The frames before and after a cut say what a
 *   step costs and what a frame costs without any; where that alone is too
 *   slow, the steps are given a quarter of it and left alone for a while.
 */

/**
 * The time budget's thresholds, on the smoothed frame interval, as multiples
 * of the display's rhythm: past the first the step cap is cut, under the second
 * it may grow. The bounds, in milliseconds, keep a 30 Hz display's rhythm
 * from being called slow, and one uneven frame in a quick run from counting.
 */
const SLOW_RHYTHMS = 1.5;
const SMOOTH_RHYTHMS = 1.2;
const SLOW_BOUNDS_MS = [26, 50] as const;
const SMOOTH_BOUNDS_MS = [20, 40] as const;
/** Frames between decisions, or fewer once they have taken this long. */
const WINDOW_FRAMES = 8;
const WINDOW_MS = 500;
/**
 * Close to a cap that was too much, windows to wait before each step more: at
 * first, and at most, doubling each time the same cap proves too much again.
 */
const CAREFUL_WINDOWS = [4, 64] as const;
/** What the steps may add to a frame that is slow without them. */
const SHARE_OF_SLOW_FRAME = 0.25;
/** How long steps found not to be the cause are left alone. */
const INNOCENT_MS = 5000;

/** What a frame after a stall is credited with, in milliseconds. */
const STALL_CREDIT_MS = 1000 / 30;

const within = ([low, high]: readonly [number, number], value: number) =>
  Math.min(high, Math.max(low, value));

export interface StepSchedulerOptions {
  /** Simulated seconds that one step advances. */
  stepSeconds: number;
  /** Simulated seconds per real second: 1 is real time. */
  speed?: number;
  /** The most steps one frame may run. */
  maxStepsPerFrame?: number;
  /** A gap between frames longer than this is not caught up. */
  stallSeconds?: number;
}

export interface FramePlan {
  /** How many steps to run now. */
  steps: number;
  /** Simulated seconds since the simulation began, after those steps. */
  simulatedSeconds: number;
  /** Steps since the simulation began, after those steps. */
  totalSteps: number;
  /**
   * Simulated seconds per real second over about the last second, against
   * `speed`. Below 1 means the machine is not keeping up.
   */
  realTimeFactor: number;
  /** Whether steps are owed that this frame's budget could not run. */
  behind: boolean;
}

/** How far back the real-time factor looks, in milliseconds. */
const FACTOR_WINDOW_MS = 1000;

export class StepScheduler {
  private stepSeconds: number;
  private speed: number;
  private readonly maxStepsPerFrame: number;
  private readonly stallMs: number;

  private totalSteps = 0;
  private simulatedSeconds = 0;
  private running = false;
  /** When the current segment began, in milliseconds, or undefined if none. */
  private segmentStart: number | undefined;
  private segmentSteps = 0;
  private lastFrame: number | undefined;
  /** Recent frames' times and simulated seconds, for the real-time factor. */
  private history: { at: number; simulated: number }[] = [];
  private stalls = 0;
  /** The step cap the time budget has settled on; see the file comment. */
  private cap: number;
  /** Frames since the last decision: how many, how long, how many steps. */
  private window = { frames: 0, ms: 0, steps: 0 };
  /** The display's frame interval, learnt from its quickest frames. */
  private rhythm = 1000 / 30;
  /** The cap that last proved too much, and windows since it last grew. */
  private tooMuch = Infinity;
  private sinceGrown = 0;
  private patience: number = CAREFUL_WINDOWS[0];
  /** What a run of cuts began from, while it is not known if they help. */
  private trial: { steps: number; interval: number } | undefined;
  /** Time left in which slow frames are known not to be the steps' doing. */
  private innocentMs = 0;
  private lastSteps = 0;

  constructor(options: StepSchedulerOptions) {
    this.stepSeconds = positive(options.stepSeconds, "stepSeconds");
    this.speed = positive(options.speed ?? 1, "speed");
    this.maxStepsPerFrame = Math.max(
      1,
      Math.floor(options.maxStepsPerFrame ?? 64)
    );
    this.stallMs =
      positive(options.stallSeconds ?? 0.25, "stallSeconds") * 1000;
    this.cap = this.maxStepsPerFrame;
  }

  /** The most steps a frame may run now, under the time budget. */
  get stepCap() {
    return this.cap;
  }

  /**
   * Moves the cap by the last frame interval: cut when the frame after
   * several steps ran long against the display's rhythm, grown by one when
   * frames keep the rhythm while steps are owed.
   */
  private budget(interval: number, wasBehind: boolean) {
    this.rhythm +=
      (interval < this.rhythm ? 0.1 : 0.002) * (interval - this.rhythm);
    this.innocentMs -= interval;
    const { window } = this;
    window.frames++;
    window.ms += interval;
    window.steps += this.lastSteps;
    if (window.frames < WINDOW_FRAMES && window.ms < WINDOW_MS) return;
    const mean = window.ms / window.frames;
    const steps = window.steps / window.frames;
    this.window = { frames: 0, ms: 0, steps: 0 };

    const slowMs = within(SLOW_BOUNDS_MS, SLOW_RHYTHMS * this.rhythm);
    const smoothMs = within(SMOOTH_BOUNDS_MS, SMOOTH_RHYTHMS * this.rhythm);
    this.sinceGrown++;
    if (this.innocentMs > 0) return;
    // A machine too slow from its first frame has only shown slow ones, which
    // look like a slow display's. Falling behind is reason to find out.
    const slow = mean > slowMs || (wasBehind && mean > SLOW_BOUNDS_MS[0]);
    if (!slow) {
      if (this.trial !== undefined) this.tooMuch = this.trial.steps;
      this.trial = undefined;
      if (!wasBehind || mean > smoothMs) return;
      const careful = this.cap >= 0.8 * this.tooMuch;
      if (careful && this.sinceGrown < this.patience) return;
      this.cap = careful
        ? this.cap + 1
        : Math.min(
            this.cap + Math.min(8, Math.ceil(this.cap / 2)),
            Math.ceil(0.8 * this.tooMuch)
          );
      this.cap = Math.min(this.maxStepsPerFrame, this.cap);
      this.sinceGrown = 0;
      return;
    }
    const { trial } = this;
    if (trial === undefined) {
      if (steps <= 1) return;
      this.trial = { steps, interval: mean };
      // Over an edge already found, a small step back is enough.
      const again = steps < 1.3 * this.tooMuch && steps > 0.7 * this.tooMuch;
      this.patience = again
        ? Math.min(CAREFUL_WINDOWS[1], 2 * this.patience)
        : CAREFUL_WINDOWS[0];
      this.cap = Math.max(1, Math.floor((again ? 0.8 : 0.5) * steps));
      return;
    }
    // Milliseconds a step, and a frame with no steps at all.
    const each = Math.max(
      0,
      (trial.interval - mean) / Math.max(1, trial.steps - steps)
    );
    const without = mean - each * steps;
    if (without > slowMs) {
      this.cap =
        each * this.maxStepsPerFrame <= SHARE_OF_SLOW_FRAME * without
          ? this.maxStepsPerFrame
          : Math.max(1, Math.floor((SHARE_OF_SLOW_FRAME * without) / each));
      this.trial = undefined;
      this.innocentMs = INNOCENT_MS;
      return;
    }
    const room = each > 0 ? (smoothMs - without) / each : 0;
    this.cap = Math.max(1, Math.floor(Math.min(0.7 * steps, room)));
  }

  /** Starts or resumes. Time spent paused is never caught up. */
  play() {
    if (this.running) return;
    this.running = true;
    this.endSegment();
  }

  pause() {
    this.running = false;
    this.endSegment();
  }

  get isRunning() {
    return this.running;
  }

  /**
   * Changes the size of a step. Simulated time stays continuous: steps already
   * run keep the size they had. The Auto speed mode uses this when it halves
   * the lattice speed, which halves the simulated time one step covers.
   */
  setStepSeconds(stepSeconds: number) {
    positive(stepSeconds, "stepSeconds");
    // Unchanged is no change: ending the segment would drop the part of a
    // step already owed, and the tab sets this on every settings change.
    if (stepSeconds === this.stepSeconds) return;
    this.stepSeconds = stepSeconds;
    this.endSegment();
  }

  setSpeed(speed: number) {
    this.speed = positive(speed, "speed");
    this.endSegment();
  }

  /** Back to zero, as after a restart; running or paused is unchanged. */
  reset() {
    this.totalSteps = 0;
    this.simulatedSeconds = 0;
    this.history = [];
    this.stalls = 0;
    this.endSegment();
  }

  /** How many gaps have been dropped rather than caught up. */
  get stallCount() {
    return this.stalls;
  }

  /**
   * The plan for a frame drawn at `now` milliseconds, which must not go
   * backwards. The caller runs exactly `steps` steps.
   */
  frame(now: number): FramePlan {
    const previous = this.lastFrame;
    this.lastFrame = now;
    if (!this.running) {
      this.history = [];
      return this.plan(0, false);
    }
    if (previous !== undefined && now - previous > this.stallMs) {
      this.stalls++;
      this.segmentStart = now - STALL_CREDIT_MS;
      this.segmentSteps = 0;
    } else if (previous !== undefined && now > previous) {
      this.budget(now - previous, this.wasBehind);
    }
    if (this.segmentStart === undefined) {
      this.segmentStart = now;
      this.segmentSteps = 0;
    }

    const elapsed = (now - this.segmentStart) / 1000;
    // A whisker of tolerance so that a frame landing exactly on a step
    // boundary, give or take a rounding, counts that step at every frame rate.
    const target = Math.floor((elapsed * this.speed) / this.stepSeconds + 1e-9);
    const owed = Math.max(0, target - this.segmentSteps);
    const steps = Math.min(owed, this.cap);
    this.lastSteps = steps;
    this.segmentSteps += steps;
    this.totalSteps += steps;
    this.simulatedSeconds += steps * this.stepSeconds;

    let behind = owed > steps;
    // Debt worth more than a stall is not going to be repaid; carrying it
    // would only make the next fast frame a burst. Start counting afresh.
    if (
      behind &&
      ((owed - steps) * this.stepSeconds) / this.speed > this.stallMs / 1000
    ) {
      this.segmentStart = now;
      this.segmentSteps = 0;
      behind = true;
    }

    this.history.push({ at: now, simulated: this.simulatedSeconds });
    while (
      this.history.length > 2 &&
      now - this.history[1].at >= FACTOR_WINDOW_MS
    ) {
      this.history.shift();
    }
    this.wasBehind = behind;
    return this.plan(steps, behind);
  }

  private wasBehind = false;

  private plan(steps: number, behind: boolean): FramePlan {
    return {
      steps,
      simulatedSeconds: this.simulatedSeconds,
      totalSteps: this.totalSteps,
      realTimeFactor: this.realTimeFactor(),
      behind,
    };
  }

  private realTimeFactor() {
    if (this.history.length < 2) return this.running ? 1 : 0;
    const [first] = this.history;
    const last = this.history[this.history.length - 1];
    const real = (last.at - first.at) / 1000;
    if (real <= 0) return 1;
    return (last.simulated - first.simulated) / real / this.speed;
  }

  private endSegment() {
    this.segmentStart = undefined;
    this.segmentSteps = 0;
  }
}

function positive(value: number, name: string) {
  if (!(value > 0) || !Number.isFinite(value)) {
    throw new RangeError(`${name} must be a positive number, not ${value}.`);
  }
  return value;
}
