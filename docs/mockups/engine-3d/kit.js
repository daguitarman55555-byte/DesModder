/*
 * What every built thing here is made with: colours, moves, and the list of steps the parts are put on by.
 * Lengths are millimetres; x is forward, y to the left, z up.
 */
const Kit = (() => {
  const { PI, sin, cos } = Math,
    Z = Solids;
  // colours: [red, green, blue, how much of a metal, how rough]
  const X = {
    iron: [0.33, 0.35, 0.38, 0.55, 0.55],
    alloy: [0.72, 0.74, 0.77, 0.75, 0.45],
    steel: [0.78, 0.79, 0.82, 0.95, 0.28],
    dark: [0.2, 0.21, 0.24, 0.7, 0.45],
    bronze: [0.8, 0.52, 0.26, 0.9, 0.35],
    copper: [0.85, 0.45, 0.3, 0.9, 0.35],
    gold: [0.83, 0.65, 0.3, 0.9, 0.35],
    black: [0.07, 0.07, 0.08, 0, 0.7],
    rubber: [0.055, 0.055, 0.06, 0, 0.9],
    red: [0.72, 0.09, 0.08, 0.1, 0.35],
    paint: [0.62, 0.05, 0.06, 0.15, 0.22],
    blue: [0.12, 0.3, 0.6, 0.2, 0.4],
    white: [0.9, 0.9, 0.88, 0, 0.35],
    leather: [0.23, 0.13, 0.08, 0, 0.65],
    glass: [0.6, 0.75, 0.85, 0, 0.05],
    oil: [0.75, 0.45, 0.05, 0, 0.1],
    frame: [0.24, 0.26, 0.3, 0.4, 0.5],
    lamp: [1, 0.96, 0.85, 0, 0.15],
    tail: [0.9, 0.08, 0.06, 0, 0.2],
  };
  // ---------------------------------------------------------------- moves (matrices, column by column)
  const mat = {
    id: () => [1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1],
    mul(a, b) {
      const o = new Array(16);
      for (let c = 0; c < 4; c++)
        for (let i = 0; i < 4; i++)
          o[c * 4 + i] =
            a[i] * b[c * 4] +
            a[4 + i] * b[c * 4 + 1] +
            a[8 + i] * b[c * 4 + 2] +
            a[12 + i] * b[c * 4 + 3];
      return o;
    },
    move: (x, y, z) => [1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1, 0, x, y, z, 1],
    /** turned by a about x, y or z */
    turn(axis, a) {
      const c = cos(a),
        s = sin(a),
        o = mat.id(),
        [i, j] = [
          [1, 2],
          [2, 0],
          [0, 1],
        ][axis];
      o[i * 4 + i] = c;
      o[i * 4 + j] = s;
      o[j * 4 + i] = -s;
      o[j * 4 + j] = c;
      return o;
    },
    size: (x, y = x, z = x) => [x, 0, 0, 0, 0, y, 0, 0, 0, 0, z, 0, 0, 0, 0, 1],
    all: (...m) => m.reduce(mat.mul),
  };
  const { move, turn, size, all } = mat;

  const steps = [];
  let step;
  /** the next step of the building: its name, what it is for, and where to look from */
  const next = (name, says, look, more = {}) =>
    steps.push((step = { name, says, look, parts: [], ...more }));
  /**
   * one more part of this step. `from` is where it comes from, `go(E)` its motion, `late` when it
   * starts within the step (0 to 1), `spin` the turns of a bolt that is screwed in, `cut` whether the
   * saw goes through it, `on` what carries it: the engine, the car's body, or an axle.
   */
  const add = (mesh, colour, o = {}) => {
    const p = {
      mesh,
      colour: X[colour],
      from: [0, 0, 0],
      late: 0,
      on: "engine",
      ...o,
    };
    step.parts.push(p);
    return p;
  };
  const along = (m, x) => Z.shift(Z.alongX(m), x, 0, 0), // pushed or turned along the crank
    bolt = (R, L) =>
      Z.join(
        Z.push(Z.circle(R * 1.75, 0, 0, 6), 0, R * 1.3),
        Z.rod(R, -L, 0, 16)
      );
  const spinX = (f) => (E) => turn(0, f(E));

  /**
   * how far gear 2 has turned when gear 1 has turned t1, b being the way from 1 to 2: where they
   * meet, a tooth of the one stands in a gap of the other
   */
  const meshed = (z1, z2, b, t1) => b + PI + ((b - t1) * z1) / z2 - PI / z2;

  return { steps, next, add, along, bolt, spinX, meshed, mat, X };
})();
if (typeof module !== "undefined") module.exports = Kit;
