/*
 * Flow round a body, off the page's thread: the Navier–Stokes equations in two
 * dimensions, by the lattice Boltzmann method (D2Q9). Of what is not at rest with itself
 * only the stress is kept, and the third moments that follow from it (Malaspinas 2015):
 * so thin fluid does not blow up. Walls are met where they are, between the
 * cells (Bouzidi, Firdaouss and Lallemand 2001); force is the momentum that the walls
 * hand back.
 *
 * Lattice units: one cell, one step. U is the speed far upstream, D the body's size.
 */
const CX = [0, 1, 0, -1, 0, 1, -1, -1, 1],
  CY = [0, 0, 1, 0, -1, 1, 1, -1, -1],
  WT = [4 / 9, 1 / 9, 1 / 9, 1 / 9, 1 / 9, 1 / 36, 1 / 36, 1 / 36, 1 / 36],
  OP = [0, 3, 4, 1, 2, 7, 8, 5, 6];
/** closed outlines, in units of the body's size, about its middle */
const SHAPES = {
  circle: () => [round(0, 0, 0.5)],
  square: () => [
    [
      [-0.5, -0.5],
      [0.5, -0.5],
      [0.5, 0.5],
      [-0.5, 0.5],
    ],
  ],
  plate: () => [
    [
      [-0.05, -0.5],
      [0.05, -0.5],
      [0.05, 0.5],
      [-0.05, 0.5],
    ],
  ],
  wing: () => {
    // NACA 0012, closed at the back; its size is its chord
    const up = [];
    for (let i = 0; i <= 60; i++) {
      const x = (1 - Math.cos((Math.PI * i) / 60)) / 2;
      up.push([
        x - 0.5,
        0.6 *
          (0.2969 * Math.sqrt(x) -
            0.126 * x -
            0.3516 * x * x +
            0.2843 * x ** 3 -
            0.1036 * x ** 4),
      ]);
    }
    return [
      [
        ...up,
        ...up
          .slice(1, -1)
          .reverse()
          .map(([x, y]) => [x, -y]),
      ],
    ];
  },
  drop: () => {
    // a round nose and a long tail; its size is its height
    const p = [];
    for (let i = 0; i < 90; i++) {
      const a = (2 * Math.PI * i) / 90,
        s = Math.sin(a / 2);
      p.push([1.5 * Math.cos(a) * -1 + 0.6, 0.77 * Math.sin(a) * s * s]);
    }
    return [p.map(([x, y]) => [-x + 0.6, y])];
  },
  pair: () => [round(-1.2, 0, 0.5), round(1.2, 0, 0.5)],
};
function round(x, y, r) {
  return Array.from({ length: 180 }, (_, i) => {
    const a = (Math.PI * i) / 90;
    return [x + r * Math.cos(a), y + r * Math.sin(a)];
  });
}
const THIRD = 1 / 3;
class Flow {
  /** o: nx, ny (cells of fluid), D, Re, U, shape, deg, at [x, y], walls */
  constructor(o) {
    Object.assign(this, { U: 0.08, deg: 0, walls: "slip" }, o);
    this.W = this.nx + 2;
    this.H = this.ny + 2;
    const n = this.W * this.H;
    this.f = Array.from({ length: 9 }, () => new Float32Array(n));
    this.b = Array.from({ length: 9 }, () => new Float32Array(n));
    this.rho = new Float32Array(n).fill(1);
    this.u = new Float32Array(n);
    this.v = new Float32Array(n);
    this.solid = new Uint8Array(n);
    this.setRe(this.Re);
    this.shapeIt();
    // at rest; the wind rises gently, for a blow would ring through the tunnel
    for (let k = 0; k < 9; k++) this.f[k].fill(WT[k]);
    this.gust = 0;
    this.t = 0;
    this.Fx = this.Fy = 0;
    this.meter();
  }
  setRe(Re) {
    this.Re = Re;
    this.nu = (this.U * this.D) / Re;
    const tp = 3 * this.nu + 0.5;
    this.wp = 1 / tp;
  }
  meter() {
    this.sum = {
      n: 0,
      cd: 0,
      cl: 0,
      lo: Infinity,
      hi: -Infinity,
      max: 0,
      up: [],
      marks: [],
    };
  }
  inlet(y) {
    const U = this.U * this.gust;
    if (this.walls !== "stick") return U;
    // the parabola of a long channel; U is its mean
    const s = (y - 0.5) / this.ny;
    return 6 * U * Math.max(0, s * (1 - s));
  }
  shapeIt() {
    const a = (-this.deg * Math.PI) / 180,
      c = Math.cos(a),
      s = Math.sin(a);
    // a hair off the lattice, so that no wall runs exactly through a row of cells
    this.outline = SHAPES[this.shape]().map((p) =>
      p.map(([x, y]) => [
        this.at[0] + 0.0137 + this.D * (c * x - s * y),
        this.at[1] + 0.0071 + this.D * (s * x + c * y),
      ])
    );
    const { W, H, solid } = this,
      within = (x, y) => {
        let inn = false;
        for (const p of this.outline)
          for (let i = 0, j = p.length - 1; i < p.length; j = i++) {
            const [x1, y1] = p[i],
              [x2, y2] = p[j];
            if (
              y1 > y !== y2 > y &&
              x < ((x2 - x1) * (y - y1)) / (y2 - y1) + x1
            )
              inn = !inn;
          }
        return inn;
      };
    solid.fill(0);
    const all = this.outline.flat(),
      X0 = Math.max(1, Math.floor(Math.min(...all.map((p) => p[0]))) - 1),
      X1 = Math.min(W - 2, Math.ceil(Math.max(...all.map((p) => p[0]))) + 1),
      Y0 = Math.max(1, Math.floor(Math.min(...all.map((p) => p[1]))) - 1),
      Y1 = Math.min(H - 2, Math.ceil(Math.max(...all.map((p) => p[1]))) + 1);
    for (let y = Y0; y <= Y1; y++)
      for (let x = X0; x <= X1; x++) solid[y * W + x] = within(x, y) ? 1 : 0;
    // each link that a wall cuts, and how far along it the wall stands. Thin parts
    // can lie between two cells: every link near the body is looked at
    const L = [];
    for (let y = Y0; y <= Y1; y++)
      for (let x = X0; x <= X1; x++) {
        const i = y * W + x;
        if (solid[i]) continue;
        for (let k = 1; k < 9; k++) {
          let q = 2;
          for (const p of this.outline)
            for (let m = 0, j = p.length - 1; m < p.length; j = m++)
              q = Math.min(q, cut(x, y, CX[k], CY[k], p[j], p[m]));
          const to = i + CX[k] + CY[k] * W;
          if (q > 1 && !solid[to]) continue;
          L.push([i, k, Math.min(1, q), solid[to]]);
        }
      }
    this.links = L;
    this.nl = L.length;
    this.li = Int32Array.from(L, (l) => l[0]);
    this.lk = Uint8Array.from(L, (l) => l[1]);
    this.lq = Float64Array.from(L, (l) => l[2]);
    this.lv = new Float64Array(L.length);
  }
  step() {
    const { W, H, f, b, rho, u, v, solid, wp, li, lk, lq, lv, nl } = this;
    const age = (this.t * this.U) / this.D;
    this.gust = age < 8 ? (1 - Math.cos((Math.PI * age) / 8)) / 2 : 1;
    // ---- what the edges send in
    const slip = this.walls !== "stick",
      top = (H - 1) * W,
      last = (H - 2) * W;
    for (let x = 1; x < W - 1; x++) {
      if (slip) {
        f[2][x] = f[4][W + x];
        f[5][x] = f[8][W + x];
        f[6][x] = f[7][W + x];
        f[4][top + x] = f[2][last + x];
        f[8][top + x] = f[5][last + x];
        f[7][top + x] = f[6][last + x];
      } else {
        f[2][x] = f[4][W + x];
        f[5][x - 1] = f[7][W + x];
        f[6][x + 1] = f[8][W + x];
        f[4][top + x] = f[2][last + x];
        f[7][top + x + 1] = f[5][last + x];
        f[8][top + x - 1] = f[6][last + x];
      }
    }
    const e1 = this.e1 ?? (this.e1 = new Float64Array(9)),
      e2 = this.e2 ?? (this.e2 = new Float64Array(9));
    // sound runs along the tunnel as flat waves and would echo for ever. Water keeps
    // the mean speed of every section the same, so what the mean differs by at the far
    // end is sound: the end gives way to it by just as much, and lets it out
    let mean = 0;
    for (let y = 1; y < H - 1; y++) mean += u[y * W + W - 2];
    const swell = 1 + Math.sqrt(3) * (mean / (H - 2) - this.U * this.gust);
    // a puff from below as the wind gets up: a wake that is due to beat would else wait
    // for rounding errors to start it
    const puff =
      age > 4 && age < 9
        ? 0.12 * this.U * Math.sin((Math.PI * (age - 4)) / 5)
        : 0;
    // both ends send in fluid at rest with itself. Handing on the stresses found next
    // to them instead is a little more exact, and blows up when the fluid is thin
    for (let y = 0; y < H; y++) {
      const i = y * W,
        row = Math.min(H - 2, Math.max(1, y)) * W;
      equil(rho[row + 1], this.inlet(y), puff, e1);
      equil(swell, u[row + W - 2], v[row + W - 2], e2);
      for (const k of [1, 5, 8]) f[k][i] = e1[k];
      for (const k of [3, 6, 7]) f[k][i + W - 1] = e2[k];
    }
    // ---- walls: the value each cut link sends back
    let Fx = 0,
      Fy = 0;
    for (let l = 0; l < nl; l++) {
      const i = li[l],
        k = lk[l],
        q = lq[l],
        o = OP[k],
        out = f[k][i],
        from = i - CX[k] - CY[k] * W;
      const back =
        q < 0.5 && !solid[from]
          ? 2 * q * out + (1 - 2 * q) * f[k][from]
          : q < 0.5
            ? out
            : out / (2 * q) + ((2 * q - 1) / (2 * q)) * f[o][i];
      lv[l] = back;
      Fx += CX[k] * (out + back);
      Fy += CY[k] * (out + back);
    }
    this.Fx = Fx;
    this.Fy = Fy;
    // ---- all cells: collect what arrives, then let it relax
    const [f0, f1, f2, f3, f4, f5, f6, f7, f8] = f,
      [b0, b1, b2, b3, b4, b5, b6, b7, b8] = b,
      k = 1 - wp;
    // a wall between two cells of fluid cannot use the cell behind it as a letter box:
    // the few cells it touches are done again, with what the wall sent back
    const relax = (i, g0, g1, g2, g3, g4, g5, g6, g7, g8) => {
      const x2 = g1 + g3,
        y2 = g2 + g4,
        e2 = g5 + g7,
        d2 = g8 + g6,
        o2 = e2 + d2,
        r = g0 + x2 + y2 + o2,
        ux = (g1 - g3 + g5 - g6 - g7 + g8) / r,
        uy = (g2 - g4 + g5 + g6 - g7 - g8) / r,
        uu = ux * ux,
        vv = uy * uy,
        // the stress that is left after the step, k of what arrived
        a = k * (x2 + o2 - r * (THIRD + uu)),
        c = k * (y2 + o2 - r * (THIRD + vv)),
        t = k * (e2 - d2 - r * ux * uy),
        // second and third moments of what is sent on
        xx = r * uu + a,
        yy = r * vv + c,
        xy = r * ux * uy + t,
        xxy = r * uu * uy + 2 * ux * t + uy * a,
        xyy = r * vv * ux + 2 * uy * t + ux * c,
        jx = r * ux,
        jy = r * uy,
        e0 = r - 1.5 * (xx + yy),
        sx = (e0 + 4.5 * xx) / 9,
        sy = (e0 + 4.5 * yy) / 9,
        tx = (3 * jx - 4.5 * xyy) / 9,
        ty = (3 * jy - 4.5 * xxy) / 9,
        s5 = (r + 3 * (xx + yy) + 9 * xy) / 36,
        s6 = (r + 3 * (xx + yy) - 9 * xy) / 36,
        t5 = (3 * (jx + jy) + 9 * (xxy + xyy)) / 36,
        t6 = (3 * (jy - jx) + 9 * (xxy - xyy)) / 36;
      rho[i] = r;
      u[i] = ux;
      v[i] = uy;
      b0[i] = (4 / 9) * e0;
      b1[i] = sx + tx;
      b3[i] = sx - tx;
      b2[i] = sy + ty;
      b4[i] = sy - ty;
      b5[i] = s5 + t5;
      b7[i] = s5 - t5;
      b6[i] = s6 + t6;
      b8[i] = s6 - t6;
    };
    for (let y = 1; y < H - 1; y++) {
      const row = y * W;
      for (let i = row + 1, z = row + W - 1; i < z; i++) {
        if (solid[i]) continue;
        const g0 = f0[i],
          g1 = f1[i - 1],
          g2 = f2[i - W],
          g3 = f3[i + 1],
          g4 = f4[i + W],
          g5 = f5[i - 1 - W],
          g6 = f6[i + 1 - W],
          g7 = f7[i + 1 + W],
          g8 = f8[i - 1 + W];
        const x2 = g1 + g3,
          y2 = g2 + g4,
          e2 = g5 + g7,
          d2 = g8 + g6,
          o2 = e2 + d2,
          r = g0 + x2 + y2 + o2,
          ux = (g1 - g3 + g5 - g6 - g7 + g8) / r,
          uy = (g2 - g4 + g5 + g6 - g7 - g8) / r,
          uu = ux * ux,
          vv = uy * uy,
          // the stress that is left after the step, k of what arrived
          a = k * (x2 + o2 - r * (THIRD + uu)),
          c = k * (y2 + o2 - r * (THIRD + vv)),
          t = k * (e2 - d2 - r * ux * uy),
          // second and third moments of what is sent on
          xx = r * uu + a,
          yy = r * vv + c,
          xy = r * ux * uy + t,
          xxy = r * uu * uy + 2 * ux * t + uy * a,
          xyy = r * vv * ux + 2 * uy * t + ux * c,
          jx = r * ux,
          jy = r * uy,
          e0 = r - 1.5 * (xx + yy),
          sx = (e0 + 4.5 * xx) / 9,
          sy = (e0 + 4.5 * yy) / 9,
          tx = (3 * jx - 4.5 * xyy) / 9,
          ty = (3 * jy - 4.5 * xxy) / 9,
          s5 = (r + 3 * (xx + yy) + 9 * xy) / 36,
          s6 = (r + 3 * (xx + yy) - 9 * xy) / 36,
          t5 = (3 * (jx + jy) + 9 * (xxy + xyy)) / 36,
          t6 = (3 * (jy - jx) + 9 * (xxy - xyy)) / 36;
        rho[i] = r;
        u[i] = ux;
        v[i] = uy;
        b0[i] = (4 / 9) * e0;
        b1[i] = sx + tx;
        b3[i] = sx - tx;
        b2[i] = sy + ty;
        b4[i] = sy - ty;
        b5[i] = s5 + t5;
        b7[i] = s5 - t5;
        b6[i] = s6 + t6;
        b8[i] = s6 - t6;
      }
    }
    const g = this.g ?? (this.g = new Float64Array(9));
    for (let l = 0; l < nl; ) {
      const i = li[l];
      for (let k = 0; k < 9; k++) g[k] = f[k][i - CX[k] - CY[k] * W];
      for (; l < nl && li[l] === i; l++) g[OP[lk[l]]] = lv[l];
      relax(i, g[0], g[1], g[2], g[3], g[4], g[5], g[6], g[7], g[8]);
    }
    this.f = b;
    this.b = f;
    this.t++;
    const S = this.sum,
      q = 0.5 * this.U * this.U * this.D,
      cd = Fx / q,
      cl = Fy / q;
    this.cd = cd;
    this.cl = cl;
    S.n++;
    S.cd += cd;
    S.cl += cl;
    S.max = Math.max(S.max, cd);
    // the wake's beat: each time the lift rises through its middle, having been well
    // below it
    const mid = S.mid ?? 0,
      deep = 0.4 * (S.amp ?? 0);
    if (cl < mid - deep) S.armed = true;
    if (S.armed && this.was < mid && cl >= mid) {
      S.armed = false;
      S.up.push(this.t - (cl - mid) / (cl - this.was || 1));
      S.marks.push([S.n, S.cd, S.cl, (S.hi - S.lo) / 2]);
      if (S.up.length > 7) {
        S.up.shift();
        S.marks.shift();
      }
      if (S.lo < S.hi) {
        S.mid = (S.lo + S.hi) / 2;
        S.amp = (S.hi - S.lo) / 2;
      }
      S.lo = Infinity;
      S.hi = -Infinity;
    }
    S.lo = Math.min(S.lo, cl);
    S.hi = Math.max(S.hi, cl);
    this.was = cl;
  }
  strouhal() {
    const { up, amp } = this.sum;
    if (up.length < 4 || !(amp > 0.01)) return 0;
    // it beats once the last three beats are as long as one another; before that the wake is
    // still finding its beat, and a mean over what has been would be wrong for a long time
    const k = this.even(),
      { marks } = this.sum;
    // and it must not be dying away: below the Reynolds number where a wake begins to beat, it
    // still rocks for a while after the start
    return k < 3 || marks.at(-1)[3] < 0.93 * marks.at(-3)[3]
      ? 0
      : ((k / (up.at(-1) - up.at(-1 - k))) * this.D) / this.U;
  }
  /** how many of the last beats are of one length, to 5 % */
  even() {
    const { up } = this.sum,
      last = up.at(-1) - up.at(-2);
    let k = 0;
    while (
      k + 1 < up.length &&
      Math.abs(up.at(-1 - k) - up.at(-2 - k) - last) < 0.05 * last
    )
      k++;
    return k;
  }
  /**
   * Mean drag and lift: over whole beats when the wake beats, else over the last ten to twenty
   * lengths of the body that went by. What came before, while the flow was settling, is left out.
   */
  mean() {
    const S = this.sum,
      now = [S.n, S.cd, S.cl],
      gone = Math.floor((S.n * this.U) / this.D / 10);
    if (gone !== S.gone) {
      S.gone = gone;
      S.blocks = [...(S.blocks ?? []).slice(-1), now];
    }
    const beats = this.strouhal() > 0,
      to = beats ? S.marks.at(-1) : now,
      from = beats
        ? S.marks.at(-1 - this.even())
        : gone > 1
          ? S.blocks[0]
          : [0, 0, 0],
      n = to[0] - from[0];
    return n > 0
      ? [(to[1] - from[1]) / n, (to[2] - from[2]) / n]
      : [this.cd, this.cl];
  }
}
function equil(r, ux, uy, out) {
  const c = 1 - 1.5 * (ux * ux + uy * uy);
  for (let k = 0; k < 9; k++) {
    const e = 3 * (CX[k] * ux + CY[k] * uy);
    out[k] = WT[k] * r * (c + e + 0.5 * e * e);
  }
}
/** how far along the link from (x, y) the edge from a to b crosses it; 2 for never */
function cut(x, y, dx, dy, a, b) {
  const ex = b[0] - a[0],
    ey = b[1] - a[1],
    det = dx * -ey + dy * ex;
  if (Math.abs(det) < 1e-12) return 2;
  const px = a[0] - x,
    py = a[1] - y,
    q = (px * -ey + py * ex) / det,
    s = (dx * py - dy * px) / det;
  return q > 1e-9 && q <= 1 && s >= -1e-9 && s <= 1 + 1e-9 ? q : 2;
}
if (typeof module !== "undefined") module.exports = { Flow, SHAPES };
// ---------------------------------------------------------------- talking to the page
const mix = (a, b, t) => a + (b - a) * t;
/** 256 colours through the given stops */
function ramp(stops) {
  const out = new Uint32Array(256);
  for (let i = 0; i < 256; i++) {
    const x = (i / 255) * (stops.length - 1),
      j = Math.min(stops.length - 2, Math.floor(x)),
      [p, q] = [stops[j], stops[j + 1]],
      c = [0, 1, 2].map((k) => Math.round(mix(p[k], q[k], x - j)));
    out[i] = (255 << 24) | (c[2] << 16) | (c[1] << 8) | c[0];
  }
  return out;
}
const TURNING = ramp([
    [20, 60, 130],
    [70, 140, 205],
    [250, 251, 252],
    [226, 120, 90],
    [140, 25, 40],
  ]),
  FAST = ramp([
    [18, 32, 68],
    [32, 92, 150],
    [70, 175, 190],
    [225, 235, 170],
    [250, 170, 70],
  ]);
/** the picture of one quantity, a pixel a cell */
function paint(F, view, img) {
  const px = new Uint32Array(img.data.buffer),
    { nx, ny, W, u, v, rho, solid, U, D } = F;
  for (let y = 0; y < ny; y++) {
    const row = (ny - y) * W + 1;
    let o = y * nx;
    for (let i = row; i < row + nx; i++, o++) {
      if (solid[i]) {
        px[o] = 0xff66574a;
        continue;
      }
      let s, c;
      if (view === "speed") {
        s = Math.hypot(u[i], v[i]) / (1.7 * U);
        c = FAST;
      } else if (view === "pressure") {
        s = 0.5 + (rho[i] - 1) / (6 * U * U);
        c = TURNING;
      } else {
        // twice the turning rate of a speck of fluid
        const om = (v[i + 1] - v[i - 1] - u[i + W] + u[i - W]) / 2;
        s = 0.5 + 0.5 * Math.tanh((om * D) / U / 3);
        c = TURNING;
      }
      px[o] = c[s <= 0 ? 0 : s >= 1 ? 255 : (s * 255) | 0];
    }
  }
}
/** threads of smoke: specks let go upstream, carried by the flow */
function smoke(F, steps) {
  const S = (F.smoke ??= { x: new Float32Array(3000), n: 0, wait: 0 }),
    { nx, ny, W, H, u, v, solid } = F;
  let n = 0;
  for (let i = 0; i < S.n; i++) {
    let x = S.x[2 * i],
      y = S.x[2 * i + 1];
    const at = (x, y) => {
      const a = Math.min(W - 2, Math.max(0, Math.floor(x))),
        b = Math.min(H - 2, Math.max(0, Math.floor(y))),
        s = x - a,
        t = y - b,
        j = b * W + a,
        f = (q) =>
          (1 - t) * ((1 - s) * q[j] + s * q[j + 1]) +
          t * ((1 - s) * q[j + W] + s * q[j + W + 1]);
      return [f(u), f(v)];
    };
    const [a, b] = at(x, y),
      [c, d] = at(x + (a * steps) / 2, y + (b * steps) / 2);
    x += c * steps;
    y += d * steps;
    if (
      x > nx ||
      y < 0.5 ||
      y > ny + 0.5 ||
      solid[Math.round(y) * W + Math.round(x)]
    )
      continue;
    S.x[2 * n] = x;
    S.x[2 * n++ + 1] = y;
  }
  S.n = n;
  S.wait -= steps * F.U * F.gust;
  if (S.wait <= 0) {
    S.wait = Math.max(2, nx / 110);
    for (let k = 0; k < 13 && S.n < 1500; k++) {
      S.x[2 * S.n] = 1.5;
      S.x[2 * S.n++ + 1] = 0.5 + (ny * (k + 0.5)) / 13;
    }
  }
  return S.x.slice(0, 2 * S.n);
}
/** the flow on a coarser net, in units of the speed that comes in, for what is put in it (meet.js) */
function coarse(F) {
  const { W, nx, ny, u, v, U } = F,
    s = 4,
    a = Math.floor(nx / s),
    b = Math.floor(ny / s),
    out = new Float32Array(2 * a * b);
  for (let j = 0; j < b; j++)
    for (let i = 0; i < a; i++) {
      let p = 0,
        q = 0;
      for (let y = 1; y <= s; y++)
        for (let x = 1; x <= s; x++) {
          const k = (j * s + y) * W + i * s + x;
          p += u[k];
          q += v[k];
        }
      out[2 * (i + a * j)] = p / (s * s * U);
      out[2 * (i + a * j) + 1] = q / (s * s * U);
    }
  return { nx: a, ny: b, v: out };
}
if (typeof module === "undefined") {
  const flows = new Map();
  onmessage = ({ data: m }) => {
    if (m.gone) return flows.delete(m.id);
    let R = flows.get(m.id);
    if (R?.key !== m.key) {
      R = {
        key: m.key,
        F: new Flow(m.cfg),
        img: new ImageData(m.cfg.nx, m.cfg.ny),
      };
      flows.set(m.id, R);
    }
    const { F } = R,
      t0 = performance.now();
    if (F.Re !== m.cfg.Re) {
      F.setRe(m.cfg.Re);
      F.meter();
    }
    // no more than a frame can afford; a slower computer sees a slower tunnel
    let n = 0;
    while (n < m.steps && performance.now() - t0 < 11) {
      F.step();
      n++;
    }
    const specks = smoke(F, n);
    paint(F, m.view, R.img);
    if ((F.t * F.U) / F.D < 12) F.meter();
    const [cd, cl] = F.mean(),
      field = coarse(F);
    createImageBitmap(R.img).then((pic) =>
      postMessage(
        {
          id: m.id,
          key: m.key,
          pic,
          specks,
          field,
          outline: n === F.t ? F.outline : null,
          steps: n,
          ms: performance.now() - t0,
          age: (F.t * F.U) / F.D,
          cd,
          cl,
          now: [F.cd, F.cl],
          St: F.strouhal(),
        },
        [pic, specks.buffer, field.v.buffer]
      )
    );
  };
}
