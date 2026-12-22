/*
 * The fields inside a DC motor and its circuit, for every motor drawn here
 * (Rafael, 2026-12-21: the coils' alternating field was missing).
 *
 * Lengths are the exam drawing's pixels, x right and y down, about the rotor's
 * centre; the rotor's radius is 60. Everything is a 2D cross-section:
 *  - the stator's pole faces are sheets of magnetic pole, N on the left;
 *  - the armature is the drawing's loop, whose two windings are air-cored
 *    solenoids along the loop's own axis: rows of ± line currents;
 *  - the coil's strength against the stator's is not a free choice. The coil
 *    links Li of its own flux and at most K of the stator's (𝓛 has both), so
 *    their fluxes through the windings stand as Li : K.
 * The commutator swaps the loop's current each half turn, so its field flips
 * then, and again whenever the supply's current changes sign. That is why
 * the torque keeps the sign of i: K is the average over a turn.
 */
const MotorField = (() => {
  const X0 = 38, // each winding's distance from the shaft
    HW = 7,
    HL = 30;
  /** B of line currents [x, y, I]: a wire's field is I r̂⊥/r */
  const wiresB = (W, x, y) => {
    let bx = 0,
      by = 0;
    for (const [a, b, I] of W) {
      const dx = x - a,
        dy = y - b,
        k = I / (dx * dx + dy * dy + 6);
      bx -= k * dy;
      by += k * dx;
    }
    return [bx, by];
  };
  /** field of line charges or poles [x, y, s]: s r̂/r */
  const polesB = (P, x, y) => {
    let bx = 0,
      by = 0;
    for (const [a, b, s] of P) {
      const dx = x - a,
        dy = y - b,
        k = s / (dx * dx + dy * dy + 6);
      bx += k * dx;
      by += k * dy;
    }
    return [bx, by];
  };
  /** a line of F from (x, y), by midpoint steps of h, while go(x, y) holds */
  const trace = (F, x, y, h, n, go) => {
    const L = [[x, y, Math.hypot(...F(x, y))]];
    for (let i = 0; i < n; i++) {
      let [a, b] = F(x, y),
        f = Math.hypot(a, b) || 1;
      [a, b] = F(x + (h * a) / f / 2, y + (h * b) / f / 2);
      f = Math.hypot(a, b) || 1;
      x += (h * a) / f;
      y += (h * b) / f;
      L.push([x, y, f]);
      if (!go(x, y)) break;
    }
    return L;
  };
  const solenoid = (x0, n) => {
    const W = [];
    for (let i = 0; i < n; i++) {
      const y = -HL + ((i + 0.5) * 2 * HL) / n;
      W.push([x0 - HW, y, 1], [x0 + HW, y, -1]);
    }
    return W;
  };
  const winding = (n) => [...solenoid(-X0, n), ...solenoid(X0, n)];
  const fine = winding(40), // for the loops, traced once
    rotor = winding(8); // for the whole field, traced every frame
  /** closed loops of a winding, started beside it at the given offsets */
  const loopsOf = (W, starts) =>
    starts.map(([x, y]) => {
      const F = (a, b) => wiresB(W, a, b);
      let out = false;
      return trace(F, x, y, 2, 400, (a, b) => {
        const d = Math.hypot(a - x, b - y);
        if (d > 6) out = true;
        return !(out && d < 2.2);
      });
    });
  const armLoops = loopsOf(
    fine,
    [12, 18, 25, 34].flatMap((d) => [
      [-X0 - d, 0],
      [X0 + d, 0],
      ...(d < 26
        ? [
            [-X0 + d, 0],
            [X0 - d, 0],
          ]
        : []),
    ])
  );
  /** one winding alone, for the circuit's L, along its own y axis */
  const oneLoops = loopsOf(
    solenoid(0, 40),
    [12, 18, 25, 34].flatMap((d) => [
      [-d, 0],
      [d, 0],
    ])
  );
  // the capacitor: two plates of line charge, 26 long and 10 apart
  const plates = [];
  for (let i = 0; i < 14; i++)
    plates.push(
      [-5, -13 + (26 * (i + 0.5)) / 14, 1],
      [5, -13 + (26 * (i + 0.5)) / 14, -1]
    );
  const capLines = [];
  for (const [x, y] of [
    [-3.4, -11],
    [-3.4, -6.6],
    [-3.4, -2.2],
    [-3.4, 2.2],
    [-3.4, 6.6],
    [-3.4, 11],
    [-4.6, -14.6],
    [-4.6, 14.6],
    [-6.4, -14],
    [-6.4, 14],
  ])
    capLines.push(
      trace(
        (a, b) => polesB(plates, a, b),
        x,
        y,
        1,
        160,
        (a, b) => !(a > 3.2 && a < 6.8 && Math.abs(b) < 14.4)
      )
    );

  // the stator's faces, as the exam draws them; `lift` raises them off centre
  const face = [
    [79, -61],
    [97, -34],
    [105, 0],
    [97, 36],
    [79, 62],
  ];
  const stator = (lift) => {
    const P = [];
    for (let i = 1; i < face.length; i++)
      for (const t of [0.17, 0.5, 0.83]) {
        const x = face[i - 1][0] + t * (face[i][0] - face[i - 1][0]),
          y = face[i - 1][1] + t * (face[i][1] - face[i - 1][1]) - lift;
        P.push([-x, y, 1], [x, y, -1]);
      }
    return P;
  };
  const cache = new Map();
  const setup = (lift) => {
    if (!cache.has(lift)) {
      const P = stator(lift);
      // flux through the two windings' cross-sections, each field aligned
      let own = 0,
        fixed = 0;
      for (const s of [-1, 1])
        for (let i = -3; i <= 3; i++) {
          const c = s * X0 + (i * HW) / 3.5;
          own += wiresB(rotor, c, 0)[1];
          fixed += polesB(P, 0, c)[0];
        }
      cache.set(lift, { P, gain: Math.abs(fixed / own) });
    }
    return cache.get(lift);
  };
  // traced finely, drawn from every third point: no eye tells them apart, and
  // thousands of short segments a frame cost the GPU dropped frames
  const thin = (lines) =>
    lines.map((L) => L.filter((_, i) => i % 3 === 0 || i === L.length - 1));
  return {
    armLoops: thin(armLoops),
    oneLoops: thin(oneLoops),
    capLines: thin(capLines),
    /** the winding's drive: sign of the loop's current after the commutator */
    comm: (al) => (Math.cos(al) >= 0 ? 1 : -1),
    /** lines of the whole field, stator and coil together, N face to S face */
    lines(al, i, Lm, K, lift = 0, n = 9) {
      const { P, gain } = setup(lift);
      const s = this.comm(al) * ((Lm * i) / (K || 1e-9)) * gain;
      const ca = Math.cos(al),
        sa = Math.sin(al);
      const W = rotor.map(([x, y, I]) => [
        x * ca + y * sa,
        -x * sa + y * ca,
        I * s,
      ]);
      const F = (x, y) => {
        const a = polesB(P, x, y),
          b = wiresB(W, x, y);
        return [a[0] + b[0], a[1] + b[1]];
      };
      const out = [];
      for (let k = 0; k < n; k++) {
        const y = -56 + (112 * k) / (n - 1);
        let x = 74;
        for (let j = 1; j < face.length; j++)
          if (y >= face[j - 1][1] && y <= face[j][1])
            x =
              face[j - 1][0] +
              ((y - face[j - 1][1]) / (face[j][1] - face[j - 1][1])) *
                (face[j][0] - face[j - 1][0]);
        out.push(
          trace(
            F,
            -x + 3,
            y - lift,
            5,
            90,
            (a, b) =>
              Math.abs(b + lift) < 92 &&
              a > -112 &&
              !(a > 76 && Math.abs(a) > faceAt(b + lift) - 3)
          )
        );
      }
      return out;
    },
  };
  function faceAt(y) {
    for (let j = 1; j < face.length; j++)
      if (y >= face[j - 1][1] && y <= face[j][1])
        return (
          face[j - 1][0] +
          ((y - face[j - 1][1]) / (face[j][1] - face[j - 1][1])) *
            (face[j][0] - face[j - 1][0])
        );
    return 140;
  }
})();
const B_BLUE = "44,90,160",
  B_COIL = "13,128,116",
  E_RED = "192,57,43";

/** strokes polylines through `at`, with an arrowhead on every `every`-th */
function fieldStrokes(c, lines, at, color, width, size, flip = 1, every = 1) {
  c.strokeStyle = c.fillStyle = color;
  c.lineWidth = width;
  c.beginPath();
  const P = lines.map((L) => L.map(([x, y, f]) => [...at(x, y), f]));
  for (const L of P) L.forEach(([x, y], i) => c[i ? "lineTo" : "moveTo"](x, y));
  c.stroke();
  c.beginPath();
  P.forEach((L, j) => {
    if (j % every || L.length < 6) return;
    const i = Math.floor(L.length * 0.5),
      a = L[i - 1],
      b = L[i + 1],
      g = Math.atan2(b[1] - a[1], b[0] - a[0]) + (flip < 0 ? Math.PI : 0),
      [x, y] = L[i];
    c.moveTo(x + size * Math.cos(g), y + size * Math.sin(g));
    c.lineTo(x - size * Math.cos(g - 0.6), y - size * Math.sin(g - 0.6));
    c.lineTo(x - size * Math.cos(g + 0.6), y - size * Math.sin(g + 0.6));
    c.closePath();
  });
  c.fill();
  flowDots(
    c,
    flip < 0 ? P.map((L) => L.reverse()) : P,
    color.match(/\d+,\d+,\d+/)[0],
    Math.max(0.9, size * 0.36),
    size * 7
  );
}

/**
 * The field inside a motor. `at` takes the motor's pixels to the screen, `u`
 * scales a length. The coil's own loops brighten and reverse with its current.
 */
function drawMotorField(c, at, u, { al, i, Lm, K, lift }) {
  if (!layers.B) return;
  fieldStrokes(
    c,
    MotorField.lines(al, i, Lm, K, lift),
    at,
    `rgba(${B_BLUE},.62)`,
    u(1.3),
    u(4.5)
  );
  const s = Math.sign(i) * MotorField.comm(al),
    f = Math.min(1, Math.abs((Lm * i) / (K || 1e-9)));
  if (f < 0.02) return;
  const ca = Math.cos(al),
    sa = Math.sin(al);
  const turn = (x, y) => at(x * ca + y * sa, -x * sa + y * ca);
  fieldStrokes(
    c,
    MotorField.armLoops,
    turn,
    `rgba(${B_COIL},${0.25 + 0.7 * Math.sqrt(f)})`,
    u(1.1 + 0.8 * f),
    u(4.5),
    s
  );
}
/** which end of the coil is its N pole now, on the loop's own axis */
function motorPoles(al, i) {
  return Math.sign(i) * MotorField.comm(al);
}
/** the field of an inductor lying from a to b, for a current i of scale i0 */
function drawInductorField(c, a, b, i, i0) {
  if (!layers.B) return;
  const f = Math.min(1, Math.abs(i / i0));
  if (f < 0.02) return;
  const L = Math.hypot(b[0] - a[0], b[1] - a[1]),
    k = L / 60,
    e = [(b[0] - a[0]) / L, (b[1] - a[1]) / L],
    m = [(a[0] + b[0]) / 2, (a[1] + b[1]) / 2];
  fieldStrokes(
    c,
    MotorField.oneLoops,
    (x, y) => [
      m[0] + k * (y * e[0] - x * e[1]),
      m[1] + k * (y * e[1] + x * e[0]),
    ],
    `rgba(${B_COIL},${0.25 + 0.65 * Math.sqrt(f)})`,
    1.2 * k,
    4 * k,
    Math.sign(i)
  );
}
/** E between a capacitor's plates: `at` takes the gap's own pixels (10 apart) */
function drawCapacitorField(c, at, k, Q, Q0) {
  if (!layers.E) return;
  const f = Math.min(1, Math.abs(Q / Q0));
  if (f < 0.02) return;
  fieldStrokes(
    c,
    MotorField.capLines,
    at,
    `rgba(${E_RED},${0.15 + 0.7 * f})`,
    1 * k,
    2 * k,
    Math.sign(Q)
  );
}
