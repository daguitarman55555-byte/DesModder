/**
 * Arrows that move along the flow, for the 2D and the 3D arrows alike.
 *
 * Let go for good, arrows would gather where the field runs together and
 * leave the rest empty. So each belongs to its own sample point: it fades in
 * upstream of it, rides the field through it and fades out downstream, and
 * starts again. At any moment the arrows are as evenly spread as the still
 * ones, and at the middle of its ride each is exactly where the still one is.
 *
 * Nothing is stored between frames. Where an arrow is follows from the clock
 * alone, by a few steps of the field from its sample point in the vertex
 * shader, so there is no state to reset when the field or the view changes.
 */

/** A ride's length where the field is strongest, in spacings of the arrows. */
export const RIDE_SPACINGS = 1.8;
/** How long a ride takes at normal speed, in seconds. */
const RIDE_SECONDS = 3;

/**
 * Needs the caller's `vtField` over `dimension`-vectors. The ride keeps to the
 * field's direction, faster where it is stronger but within a third of the
 * same speed: a field with a pole is thousands of times faster there, and in
 * proportion everything else would stand still. It does stop where the field
 * does.
 */
export function rideGLSL(dimension: 2 | 3) {
  const vec = `vec${dimension}`;
  return `
uniform int u_moving;
uniform float u_rides;
/** The space the ride is measured in: graph units, or a box half-width. */
uniform ${vec} u_rideUnit;
uniform float u_rideLength;
uniform float u_rideScale;
${vec} vtRideStep(${vec} p) {
  ${vec} F = vtField(p);
  float m = length(F);
  ${vec} w = F / u_rideUnit;
  float l = length(w);
  if (!(l > 1.0e-12) || !(m < 1.0e30)) return ${vec}(0.0);
  float s = m / u_rideScale;
  return w / l * u_rideUnit * u_rideLength * (0.35 + 0.65 * (1.0 - exp(-s))) * min(50.0 * s, 1.0);
}
/** Moves \`p\` to where its arrow is now; returns how much of it shows. */
float vtRide(inout ${vec} p, float stagger) {
  if (u_moving == 0) return 1.0;
  float phase = fract(u_rides + stagger);
  const int STEPS = 6;
  float h = (phase - 0.5) / float(STEPS);
  for (int i = 0; i < STEPS; i++) p += h * vtRideStep(p + 0.5 * h * vtRideStep(p));
  return smoothstep(0.0, 0.2, phase) * smoothstep(1.0, 0.8, phase);
}
`;
}

/**
 * How many rides have gone by. Added up frame by frame, so a change of speed
 * changes how fast the arrows go from where they are rather than moving them.
 */
export class RideClock {
  private rides = 0;
  private last?: number;

  /** `seconds` is any clock that only runs forwards. */
  advance(seconds: number, speed: number) {
    // Capped: back from a hidden tab, they go on from where they were.
    const passed = Math.min(0.1, Math.max(0, seconds - (this.last ?? seconds)));
    this.last = seconds;
    this.rides = (this.rides + (passed * speed) / RIDE_SECONDS) % 1;
    return this.rides;
  }
}
