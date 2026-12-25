/* Places in space, as sixteen numbers, column by column; they turn and move, and never stretch. */
const Mat = (() => {
  const { sin, cos, hypot } = Math,
    id = () => [1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1],
    mul = (a, b) => {
      const o = new Array(16);
      for (let c = 0; c < 16; c += 4)
        for (let i = 0; i < 4; i++)
          o[c + i] =
            a[i] * b[c] +
            a[4 + i] * b[c + 1] +
            a[8 + i] * b[c + 2] +
            a[12 + i] * b[c + 3];
      return o;
    },
    at = (m, v) => [
      m[0] * v[0] + m[4] * v[1] + m[8] * v[2] + m[12],
      m[1] * v[0] + m[5] * v[1] + m[9] * v[2] + m[13],
      m[2] * v[0] + m[6] * v[1] + m[10] * v[2] + m[14],
    ],
    to = (m, v) => [
      m[0] * v[0] + m[4] * v[1] + m[8] * v[2],
      m[1] * v[0] + m[5] * v[1] + m[9] * v[2],
      m[2] * v[0] + m[6] * v[1] + m[10] * v[2],
    ],
    /** the way back */
    back = (m) => {
      const t = [m[12], m[13], m[14]],
        r = (i) => -(m[i] * t[0] + m[i + 1] * t[1] + m[i + 2] * t[2]);
      return [
        m[0],
        m[4],
        m[8],
        0,
        m[1],
        m[5],
        m[9],
        0,
        m[2],
        m[6],
        m[10],
        0,
        r(0),
        r(4),
        r(8),
        1,
      ];
    },
    move = (x, y, z) => [1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1, 0, x, y, z, 1],
    /** turned by a about the axis n through the point o */
    turn = (n, a, o = [0, 0, 0]) => {
      const l = hypot(...n) || 1,
        [x, y, z] = n.map((v) => v / l),
        c = cos(a),
        s = sin(a),
        k = 1 - c,
        m = [
          c + x * x * k,
          y * x * k + z * s,
          z * x * k - y * s,
          0,
          x * y * k - z * s,
          c + y * y * k,
          z * y * k + x * s,
          0,
          x * z * k + y * s,
          y * z * k - x * s,
          c + z * z * k,
          0,
          0,
          0,
          0,
          1,
        ],
        p = to(m, o);
      for (let i = 0; i < 3; i++) m[12 + i] = o[i] - p[i];
      return m;
    },
    /** the smallest turn that brings the direction a to b */
    bring = (a, b, o) => {
      const n = [
          a[1] * b[2] - a[2] * b[1],
          a[2] * b[0] - a[0] * b[2],
          a[0] * b[1] - a[1] * b[0],
        ],
        s = hypot(...n),
        c = a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
      if (s > 1e-12) return turn(n, Math.atan2(s, c), o);
      if (c > 0) return id();
      return turn(
        Math.abs(a[2]) < 0.9 ? [-a[1], a[0], 0] : [0, -a[2], a[1]],
        Math.PI,
        o
      );
    };
  return {
    id,
    mul,
    at,
    to,
    back,
    move,
    turn,
    bring,
    all: (...m) => m.reduce(mul),
  };
})();
if (typeof module !== "undefined") module.exports = Mat;
