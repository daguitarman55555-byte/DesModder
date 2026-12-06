/** Dormand–Prince 5(4), local error control and explicit termination reasons.
 * A requested tolerance is an error estimate, not a global error guarantee. */
export type StateFunction = (x: number, state: readonly number[]) => number[];
export interface TraceOptions {
  rtol: number;
  atol: number;
  maxStep: number;
  maxSteps?: number;
  maxMilliseconds?: number;
  maxMagnitude?: number;
  method?: "auto" | "explicit" | "stiff";
  /** Domain guard evaluated on accepted steps (e.g. denominator signs). */
  guard?: (x: number, state: readonly number[]) => readonly number[];
  /**
   * Called after every accepted step of the explicit method; a reason ends the
   * trace there. The line-field trace uses it to move its orientation forward
   * and to notice a closed loop.
   */
  accepted?: (
    x: number,
    state: readonly number[]
  ) => Trace["reason"] | undefined;
}
export interface Trace {
  points: { x: number; state: number[] }[];
  reason:
    | "complete"
    | "domain"
    | "step-limit"
    | "growth-limit"
    | "time-limit"
    | "step-underflow"
    | "closed"
    | "left-view"
    | "equilibrium"
    // An implicit curve's own ends (implicit-trace.ts): steep enough in y′
    // to trace by y′ instead; a cusp, where it turns back; a point where two
    // slopes meet and which way on is a choice; a vertical slope.
    | "switch-chart"
    | "cusp"
    | "slopes-meet"
    | "vertical";
  evaluations: number;
}
const A = [
  [],
  [1 / 5],
  [3 / 40, 9 / 40],
  [44 / 45, -56 / 15, 32 / 9],
  [19372 / 6561, -25360 / 2187, 64448 / 6561, -212 / 729],
  [9017 / 3168, -355 / 33, 46732 / 5247, 49 / 176, -5103 / 18656],
  [35 / 384, 0, 500 / 1113, 125 / 192, -2187 / 6784, 11 / 84],
];
const C = [0, 1 / 5, 3 / 10, 4 / 5, 8 / 9, 1, 1];
const [, , , , , , B] = A;
const E = [
  35 / 384 - 5179 / 57600,
  0,
  500 / 1113 - 7571 / 16695,
  125 / 192 - 393 / 640,
  -2187 / 6784 + 92097 / 339200,
  11 / 84 - 187 / 2100,
  -1 / 40,
];
function traceExplicit(
  f: StateFunction,
  x0: number,
  initial: readonly number[],
  target: number,
  opts: TraceOptions
): Trace {
  const deadline =
    opts.maxMilliseconds === undefined
      ? Infinity
      : performance.now() + opts.maxMilliseconds;
  const points = [{ x: x0, state: [...initial] }];
  let evaluations = 0;
  let x = x0;
  let state = [...initial];
  const finish = (reason: Trace["reason"]): Trace => ({
    points,
    reason,
    evaluations,
  });
  if (![x0, target, ...initial].every(Number.isFinite)) return finish("domain");
  if (!(opts.maxStep > 0 && opts.atol > 0 && opts.rtol > 0))
    return finish("domain");
  const direction = Math.sign(target - x0);
  if (!direction) return finish("complete");
  let h = direction * Math.min(opts.maxStep / 4, Math.abs(target - x0));
  let guards = opts.guard?.(x, state);
  if (guards?.some((g) => !Number.isFinite(g) || g === 0))
    return finish("domain");
  for (let attempt = 0; attempt < (opts.maxSteps ?? 12000); attempt++) {
    if (deadline !== Infinity && performance.now() >= deadline)
      return finish("time-limit");
    h = direction * Math.min(Math.abs(h), Math.abs(target - x), opts.maxStep);
    if (
      x + h === x ||
      Math.abs(h) < 32 * Number.EPSILON * Math.max(1, Math.abs(x))
    )
      return finish("step-underflow");
    const k: number[][] = [];
    let invalid = false;
    for (let stage = 0; stage < 7; stage++) {
      const y = state.map(
        (v, j) => v + h * A[stage].reduce((sum, a, i) => sum + a * k[i][j], 0)
      );
      const values = f(x + C[stage] * h, y);
      evaluations++;
      if (values.length !== state.length || !values.every(Number.isFinite)) {
        invalid = true;
        break;
      }
      k.push(values);
    }
    if (invalid) {
      h /= 4;
      if (Math.abs(h) < 1e-12 * Math.max(1, Math.abs(x)))
        return finish("domain");
      continue;
    }
    const next = state.map(
      (v, j) => v + h * B.reduce((sum, b, i) => sum + b * k[i][j], 0)
    );
    const error = Math.max(
      ...state.map(
        (v, j) =>
          Math.abs(h * E.reduce((sum, e, i) => sum + e * k[i][j], 0)) /
          (opts.atol + opts.rtol * Math.max(Math.abs(v), Math.abs(next[j])))
      )
    );
    if (!Number.isFinite(error)) return finish("domain");
    const nextGuards = opts.guard?.(x + h, next);
    if (
      nextGuards?.some(
        (g, i) =>
          !Number.isFinite(g) ||
          g === 0 ||
          Math.sign(g) !== Math.sign(guards![i])
      )
    ) {
      h /= 2;
      if (Math.abs(h) < 1e-10 * Math.max(1, Math.abs(x)))
        return finish("domain");
      continue;
    }
    if (error <= 1) {
      x += h;
      state = next;
      guards = nextGuards;
      if (state.some((v) => Math.abs(v) > (opts.maxMagnitude ?? 1e8)))
        return finish("growth-limit");
      points.push({ x, state: [...state] });
      const stopped = opts.accepted?.(x, state);
      if (stopped) return finish(stopped);
      if (direction * (target - x) <= 0) return finish("complete");
    }
    h *= Math.min(5, Math.max(0.1, error === 0 ? 5 : 0.9 * error ** -0.2));
  }
  return finish("step-limit");
}

/** Pivoted elimination for the small state vectors used by scalar ODEs. */
function solveLinear(matrix: number[][], rhs: number[]): number[] | undefined {
  const n = rhs.length;
  const a = matrix.map((row, i) => [...row, rhs[i]]);
  for (let j = 0; j < n; j++) {
    let pivot = j;
    for (let i = j + 1; i < n; i++)
      if (Math.abs(a[i][j]) > Math.abs(a[pivot][j])) pivot = i;
    if (!Number.isFinite(a[pivot][j]) || Math.abs(a[pivot][j]) < 1e-15)
      return undefined;
    [a[pivot], a[j]] = [a[j], a[pivot]];
    const scale = a[j][j];
    for (let k = j; k <= n; k++) a[j][k] /= scale;
    for (let i = 0; i < n; i++)
      if (i !== j) {
        const factor = a[i][j];
        for (let k = j; k <= n; k++) a[i][k] -= factor * a[j][k];
      }
  }
  return a.map((row) => row[n]);
}

/** L-stable two-stage SDIRK, with step doubling and Newton iteration.
 * Used after an explicit solver exhausts its work budget, or on request.
 * It does not make discontinuities or nonunique IVPs well-posed. */
function traceStiff(
  f: StateFunction,
  x0: number,
  initial: readonly number[],
  target: number,
  opts: TraceOptions
): Trace {
  const deadline =
    opts.maxMilliseconds === undefined
      ? Infinity
      : performance.now() + opts.maxMilliseconds;
  let evaluations = 0;
  let x = x0;
  let state = [...initial];
  const points = [{ x, state: [...state] }];
  const direction = Math.sign(target - x0);
  const gamma = 1 - 1 / Math.sqrt(2);
  const finish = (reason: Trace["reason"]): Trace => ({
    points,
    evaluations,
    reason,
  });
  if (
    ![x0, target, ...initial].every(Number.isFinite) ||
    !(opts.maxStep > 0 && opts.rtol > 0 && opts.atol > 0)
  )
    return finish("domain");
  if (!direction) return finish("complete");
  let h = direction * Math.min(opts.maxStep / 4, Math.abs(target - x0));
  let guards = opts.guard?.(x, state);
  if (guards?.some((g) => !Number.isFinite(g) || g === 0))
    return finish("domain");
  const evaluate = (x: number, y: readonly number[]) => {
    evaluations++;
    return f(x, y);
  };
  function stage(
    t: number,
    base: number[],
    step: number
  ): number[] | undefined {
    let z = [...base];
    for (let iteration = 0; iteration < 12; iteration++) {
      const values = evaluate(t, z);
      if (values.length !== base.length || !values.every(Number.isFinite))
        return undefined;
      const residual = z.map((v, i) => v - base[i] - gamma * step * values[i]);
      if (
        Math.max(
          ...residual.map(
            (v, i) =>
              Math.abs(v) /
              (opts.atol +
                opts.rtol * Math.max(Math.abs(z[i]), Math.abs(base[i])))
          )
        ) < 0.05
      )
        return z;
      const matrix = z.map(() => z.map(() => 0));
      for (let j = 0; j < z.length; j++) {
        const delta = Math.sqrt(Number.EPSILON) * Math.max(1, Math.abs(z[j]));
        const perturbed = [...z];
        perturbed[j] += delta;
        const next = evaluate(t, perturbed);
        for (let i = 0; i < z.length; i++)
          matrix[i][j] =
            (i === j ? 1 : 0) - (gamma * step * (next[i] - values[i])) / delta;
      }
      const correction = solveLinear(
        matrix,
        residual.map((v) => -v)
      );
      if (!correction?.every(Number.isFinite)) return undefined;
      z = z.map((v, i) => v + correction[i]);
    }
    return undefined;
  }
  function step(t: number, y: number[], h: number): number[] | undefined {
    const first = stage(t + gamma * h, y, h);
    if (!first) return undefined;
    const k = evaluate(t + gamma * h, first);
    return stage(
      t + h,
      y.map((v, i) => v + h * (1 - gamma) * k[i]),
      h
    );
  }
  for (let attempt = 0; attempt < (opts.maxSteps ?? 12000); attempt++) {
    if (deadline !== Infinity && performance.now() >= deadline)
      return finish("time-limit");
    h = direction * Math.min(Math.abs(h), opts.maxStep, Math.abs(target - x));
    if (
      x + h === x ||
      Math.abs(h) < 32 * Number.EPSILON * Math.max(1, Math.abs(x))
    )
      return finish("step-underflow");
    const coarse = step(x, state, h);
    const half = step(x, state, h / 2);
    const fine = half && step(x + h / 2, half, h / 2);
    if (!coarse || !fine?.every(Number.isFinite)) {
      h /= 4;
      continue;
    }
    const error = Math.max(
      ...fine.map(
        (v, i) =>
          Math.abs(v - coarse[i]) /
          (3 *
            (opts.atol + opts.rtol * Math.max(Math.abs(v), Math.abs(state[i]))))
      )
    );
    const nextGuards = opts.guard?.(x + h, fine);
    if (
      nextGuards?.some(
        (g, i) =>
          !Number.isFinite(g) ||
          g === 0 ||
          Math.sign(g) !== Math.sign(guards![i])
      )
    ) {
      h /= 2;
      continue;
    }
    if (error <= 1) {
      x += h;
      state = fine;
      guards = nextGuards;
      if (state.some((v) => Math.abs(v) > (opts.maxMagnitude ?? 1e8)))
        return finish("growth-limit");
      points.push({ x, state: [...state] });
      if (direction * (target - x) <= 0) return finish("complete");
    }
    h *= Math.min(3, Math.max(0.1, error === 0 ? 3 : 0.85 * error ** (-1 / 3)));
  }
  return finish("step-limit");
}
export interface LineFieldOptions {
  rtol: number;
  atol: number;
  /** Longest step, in arc length. */
  maxStep: number;
  maxSteps: number;
  /** Total arc length before the trace ends. */
  maxLength: number;
  box: { left: number; right: number; bottom: number; top: number };
  /** How near the start a later pass has to come to count as closing up. */
  closeTolerance: number;
}

/**
 * An integral curve of the slope field, followed by arc length, so it can
 * pass a vertical tangent.
 *
 * A y(x) solution has to end where y' is infinite. The integral curve does
 * not: it turns there and comes back, which is how the circles of
 * y' = −x/y and the loops of a planar system written as one slope are drawn.
 * The slope field is a field of lines, not arrows, so the direction of travel
 * is carried along: every stage of a step is oriented to agree with the
 * tangent accepted at the start of that step. Within a step the oriented field
 * is smooth even through a vertical tangent, where the slope jumps from +∞ to
 * −∞ but the line does not move.
 *
 * `slope` returns the slope, ±Infinity for a vertical line, or NaN where there
 * is none (a singular point, or outside the real domain), which ends the
 * trace. `sense` +1 starts towards +x (towards +y if the start is vertical).
 *
 * In the returned trace each point's x is the curve's x, not its arc length.
 */
export function traceLineField(
  slope: (x: number, y: number) => number,
  x0: number,
  y0: number,
  sense: 1 | -1,
  opts: LineFieldOptions
): Trace {
  const tangent = (x: number, y: number): [number, number] | undefined => {
    const s = slope(x, y);
    if (Number.isNaN(s)) return undefined;
    if (!Number.isFinite(s)) return [0, 1];
    const norm = Math.hypot(1, s);
    return [1 / norm, s / norm];
  };
  const first = tangent(x0, y0);
  if (!first)
    return {
      points: [{ x: x0, state: [y0] }],
      reason: "domain",
      evaluations: 1,
    };
  let reference: [number, number] = [sense * first[0], sense * first[1]];
  const start = reference;
  const oriented = (x: number, y: number): [number, number] | undefined => {
    const t = tangent(x, y);
    if (!t) return undefined;
    return t[0] * reference[0] + t[1] * reference[1] < 0 ? [-t[0], -t[1]] : t;
  };
  let previous: [number, number] = [x0, y0];
  const { box } = opts;
  /**
   * Whether a singular point of the line field lies within `radius` of
   * (x, y): a node, saddle or focus of the planar system the slope came from.
   *
   * A line has a direction only up to a half turn, so the doubled angle is
   * what is continuous. Away from a singular point it comes back to itself
   * around a small circle; around one it winds by a nonzero multiple of 2π
   * (4π for a node or focus, −4π for a saddle).
   */
  const windsAround = (x: number, y: number, radius: number) => {
    const samples = 12;
    let total = 0;
    let last: number | undefined;
    for (let k = 0; k <= samples; k++) {
      const a = (2 * Math.PI * k) / samples;
      const t = tangent(x + radius * Math.cos(a), y + radius * Math.sin(a));
      if (!t) return false;
      const doubled = 2 * Math.atan2(t[1], t[0]);
      if (last !== undefined) {
        let d = doubled - last;
        while (d > Math.PI) d -= 2 * Math.PI;
        while (d < -Math.PI) d += 2 * Math.PI;
        total += d;
      }
      last = doubled;
    }
    return Math.abs(total) > Math.PI;
  };
  let heading = start;
  const trace = traceExplicit(
    (_s, [x, y]) => oriented(x, y) ?? [NaN, NaN],
    0,
    [x0, y0],
    opts.maxLength,
    {
      rtol: opts.rtol,
      atol: opts.atol,
      maxStep: opts.maxStep,
      maxSteps: opts.maxSteps,
      maxMagnitude: Infinity,
      accepted: (s, [x, y]) => {
        const t = oriented(x, y);
        if (!t) return "domain";
        reference = t;
        if (x < box.left || x > box.right || y < box.bottom || y > box.top)
          return "left-view";
        const [px, py] = previous;
        previous = [x, y];
        // An equilibrium is where a trajectory ends, but an arc-length trace
        // reaches it in finite length (a spiral into a focus is finitely
        // long) and would step across it onto another trajectory. It ends
        // there if the curve curls tighter than the close tolerance, or if a
        // singular point lies within a step or two of where it is.
        const h = Math.hypot(x - px, y - py);
        const turn = Math.acos(
          Math.max(-1, Math.min(1, t[0] * heading[0] + t[1] * heading[1]))
        );
        heading = t;
        if (turn > 0 && h / turn < opts.closeTolerance) return "equilibrium";
        if (windsAround(x, y, Math.max(1.5 * h, opts.closeTolerance)))
          return "equilibrium";
        // Closed when a later step passes the start heading the same way.
        // Measured to the segment just taken, since an adaptive step can
        // carry the curve past the start between two accepted points.
        if (s < 4 * opts.closeTolerance + 2 * opts.maxStep) return;
        const dx = x - px;
        const dy = y - py;
        const length2 = dx * dx + dy * dy;
        const along = length2
          ? Math.max(
              0,
              Math.min(1, ((x0 - px) * dx + (y0 - py) * dy) / length2)
            )
          : 0;
        const gap = Math.hypot(px + along * dx - x0, py + along * dy - y0);
        if (
          gap < opts.closeTolerance &&
          t[0] * start[0] + t[1] * start[1] > 0.5
        )
          return "closed";
      },
    }
  );
  const points = trace.points.map((p) => ({
    x: p.state[0],
    state: [p.state[1]],
  }));
  if (trace.reason === "closed") points.push({ x: x0, state: [y0] });
  return { ...trace, points };
}

export function traceIVP(
  f: StateFunction,
  x0: number,
  initial: readonly number[],
  target: number,
  opts: TraceOptions
): Trace {
  if (opts.method === "stiff") return traceStiff(f, x0, initial, target, opts);
  const started = performance.now();
  const explicit = traceExplicit(f, x0, initial, target, {
    ...opts,
    maxMilliseconds:
      opts.maxMilliseconds === undefined || opts.method === "explicit"
        ? opts.maxMilliseconds
        : opts.maxMilliseconds / 2,
  });
  if (
    opts.method === "explicit" ||
    !["step-limit", "step-underflow", "time-limit"].includes(explicit.reason)
  )
    return explicit;
  const stiff = traceStiff(f, x0, initial, target, {
    ...opts,
    maxMilliseconds:
      opts.maxMilliseconds === undefined
        ? undefined
        : Math.max(0, opts.maxMilliseconds - (performance.now() - started)),
  });
  return stiff.reason === "complete" ||
    Math.abs(stiff.points.at(-1)!.x - x0) >
      Math.abs(explicit.points.at(-1)!.x - x0)
    ? { ...stiff, evaluations: explicit.evaluations + stiff.evaluations }
    : { ...explicit, evaluations: explicit.evaluations + stiff.evaluations };
}
