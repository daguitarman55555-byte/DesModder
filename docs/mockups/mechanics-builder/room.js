/*
 * The surroundings, made by what is in them. Every part that gets rid of heat gives it to the
 * air where it stands; the air carries it, and warm air rises. Each part then feels the air at
 * its own place. Gravity, sunlight, air and the temperature outside follow from the planet you
 * stand on and its star.
 */
let Room_sync = () => {};
const Room = (() => {
  const { abs, min, max, exp, sqrt, PI, ceil } = Math;
  const R = 8.314462618,
    SIGMA = 5.670374419e-8,
    GRAV = 6.6743e-11,
    LSUN = 3.828e26,
    AU = 1.495978707e11,
    EARTH = [5.9722e24, 6.371e6],
    P0 = 101325,
    START = 293.15, // a room, before anything in it has run
    H = 10; // W/(m² K), still air on a surface: the same as the bars use
  /** mass and radius (Earths), light of the star (Suns), distance (AU), pressure (kPa), molar mass (g/mol),
   *  share of the light thrown back, how opaque the air is to heat (τ) and to sunlight */
  const PLACES = {
    Earth: {
      m: 1,
      r: 1,
      L: 1,
      d: 1,
      P: 101.325,
      M: 28.965,
      A: 0.306,
      tau: 0.853,
      dim: 0.31,
      cp: 1005,
    },
    Moon: {
      m: 0.0123,
      r: 0.2727,
      L: 1,
      d: 1,
      P: 0,
      M: 28.965,
      A: 0.11,
      tau: 0,
      dim: 0,
      cp: 1005,
    },
    Mars: {
      m: 0.10745,
      r: 0.532,
      L: 1,
      d: 1.5237,
      P: 0.636,
      M: 43.34,
      A: 0.25,
      tau: 0.02,
      dim: 0.3,
      cp: 770,
    },
    Venus: {
      m: 0.815,
      r: 0.9499,
      L: 1,
      d: 0.7233,
      P: 9200,
      M: 43.45,
      A: 0.77,
      tau: 148,
      dim: 5,
      cp: 1150,
    },
    Titan: {
      m: 0.0225,
      r: 0.4041,
      L: 1,
      d: 9.58,
      P: 146.7,
      M: 28.6,
      A: 0.265,
      tau: 0.8,
      dim: 2.3,
      cp: 1040,
    },
  };
  let place = null, // null: a room, with the numbers in the boxes
    name = "",
    flux = null, // W/m² from the star of the space level, when standing there
    closed = false,
    depth = 1; // m of air into the page
  /** what a planet and its star make */
  function climate(p, S = (p.L * LSUN) / (4 * PI * (p.d * AU) ** 2)) {
    // light taken in = heat let out through a grey air (Eddington)
    const T =
      ((S * (1 - p.A)) / (4 * SIGMA)) ** 0.25 * (1 + 0.75 * p.tau) ** 0.25;
    return {
      S,
      T,
      g: (GRAV * p.m * EARTH[0]) / (p.r * EARTH[1]) ** 2,
      sun: S * exp(-p.dim),
      rho: T > 0 ? (p.P * 1000 * p.M * 1e-3) / (R * T) : 0,
    };
  }
  /** the air here before anything warms it: density, heat capacity, temperature, pressure */
  function still() {
    if (place) {
      const c = climate(place, flux ?? undefined);
      return {
        rho: c.rho,
        cp: place.cp,
        T: c.T,
        P: place.P * 1000,
        M: place.M / 1000,
      };
    }
    const a = STUFF[env.fill];
    if (a?.kind === "liquid")
      // 2.1·10⁻⁴ per kelvin is water's swelling; other liquids are near it
      return { rho: a.rho, cp: a.c ?? 4186, T: START, P: P0, beta: 2.1e-4 };
    const M = a ? (a.rho * R * START) / P0 : 0.028965;
    return {
      rho: a ? a.rho : env.air > 0.05 ? env.air : (P0 * M) / (R * START),
      cp: a?.c ?? 1005,
      T: START,
      P: P0,
      M,
    };
  }

  /** is there oxygen in the air here? Of the planets only Earth's has it; in a room, unless it is
   *  filled with something else */
  const oxygen = () =>
    place
      ? place.P > 0 && abs(place.M - 28.965) < 0.01
      : !env.fill || env.fill === "air" || env.fill === "O2";

  // ---------------------------------------------------------------- the air as a grid
  let G = null,
    air = null,
    T0 = START;
  function grid() {
    // around what is on the sheet, and what is in view
    let [x0, x1, y0, y1] = view;
    for (const s of ckt.comps)
      if (s.x !== undefined) {
        x0 = min(x0, s.x - 0.3);
        x1 = max(x1, s.x + 0.3);
        y0 = min(y0, s.y - 0.3);
        y1 = max(y1, s.y + 0.3);
      }
    const floor = parts.find((p) => p.type === "ground");
    if (floor && floor.props.y > y0 && floor.props.y < y1) y0 = floor.props.y;
    const dx = max((x1 - x0) / 64, (y1 - y0) / 56),
      nx = max(4, ceil((x1 - x0) / dx)),
      ny = max(4, ceil((y1 - y0) / dx));
    return {
      x0,
      y0,
      dx,
      nx,
      ny,
      th: new Float64Array(nx * ny), // kelvins above the air outside
      th2: new Float64Array(nx * ny),
      u: new Float64Array((nx + 1) * ny),
      v: new Float64Array(nx * (ny + 1)),
      u2: new Float64Array((nx + 1) * ny),
      v2: new Float64Array(nx * (ny + 1)),
      p: new Float64Array(nx * ny),
      nu: new Float64Array(nx * ny),
      wind: 0, // m/s of it that is the wind over the whole sheet
      busy: false,
    };
  }
  const reset = () => {
    G = null;
    Rays.reset();
    given = taken = 0;
  };
  let given = 0, // J put into the air by the parts
    taken = 0; // J that left with it
  /** bilinear weights of a point among cell middles */
  function at(x, y, f) {
    const { x0, y0, dx, nx, ny } = G,
      a = max(0, min(nx - 1.0001, (x - x0) / dx - 0.5)),
      b = max(0, min(ny - 1.0001, (y - y0) / dx - 0.5)),
      i = a | 0,
      j = b | 0,
      s = a - i,
      t = b - j;
    f(i + nx * j, (1 - s) * (1 - t));
    f(i + 1 + nx * j, s * (1 - t));
    f(i + nx * (j + 1), (1 - s) * t);
    f(i + 1 + nx * (j + 1), s * t);
  }
  const inside = (x, y) =>
    G &&
    x >= G.x0 &&
    y >= G.y0 &&
    x <= G.x0 + G.nx * G.dx &&
    y <= G.y0 + G.ny * G.dx;
  /** the temperature at a point, K: of the liquid of a tub, if it is in one, or else of the air */
  const temp = (x, y) =>
    (x !== undefined && Meet.tubAt(x, y)?.S.T) || airTemp(x, y);
  function airTemp(x, y) {
    if (!G?.busy || x === undefined || !inside(x, y)) return T0;
    let s = 0;
    at(x, y, (k, w) => (s += w * G.th[k]));
    return T0 + s;
  }
  /** wind that the heat makes, on top of the wind that blows */
  function flow(x, y) {
    if (!G?.busy || !inside(x, y)) return [0, 0];
    const i = min(G.nx - 1, ((x - G.x0) / G.dx) | 0),
      j = min(G.ny - 1, ((y - G.y0) / G.dx) | 0),
      k = i + (G.nx + 1) * j;
    return [
      (G.u[k] + G.u[k + 1]) / 2 - G.wind,
      (G.v[i + G.nx * j] + G.v[i + G.nx * (j + 1)]) / 2,
    ];
  }
  /** joules for what is at a point: the liquid of a tub, or the air */
  function give(x, y, J) {
    const B = J && Number.isFinite(J) && Meet.tubAt(x, y);
    if (B) warmTub(B, J);
    else warm(x, y, J);
  }
  function warm(x, y, J) {
    if (!Number.isFinite(J) || !J || !(air?.rho > 0) || !inside(x, y)) return;
    G.busy = true;
    given += J;
    const C =
      air.rho *
      (closed && air.M ? air.cp - R / air.M : air.cp) *
      G.dx ** 2 *
      depth;
    at(x, y, (k, w) => (G.th[k] += (w * J) / C));
  }
  const slope = (a, b) => (a * b <= 0 ? 0 : abs(a) < abs(b) ? a : b);
  /*
   * Whirls smaller than a cell mix the air too. Smagorinsky: νₜ = (Cₛ Δ)² |S|, with |S| the rate at
   * which the flow is sheared; heat is mixed 1/0.85 as fast as motion is.
   */
  const CS = 0.35,
    MOST = 0.16; // νₜ dt/Δ² an explicit step of the full stress can take
  function mix(dt) {
    const { nx, ny, dx, u, v, u2, v2, nu } = G,
      N = nx + 1,
      U = (i, j) => u[max(0, min(nx, i)) + N * max(0, min(ny - 1, j))],
      V = (i, j) => v[max(0, min(nx - 1, i)) + nx * max(0, min(ny, j))];
    for (let j = 0; j < ny; j++)
      for (let i = 0; i < nx; i++) {
        const a = u[i + 1 + N * j] - u[i + N * j],
          b = v[i + nx * (j + 1)] - v[i + nx * j],
          c =
            (U(i, j + 1) + U(i + 1, j + 1) - U(i, j - 1) - U(i + 1, j - 1)) /
              4 +
            (V(i + 1, j) + V(i + 1, j + 1) - V(i - 1, j) - V(i - 1, j + 1)) / 4;
        // νₜ dt/Δ², and no more than an explicit step can take
        nu[i + nx * j] = min(
          MOST,
          CS * CS * dt * (sqrt(2 * (a * a + b * b) + c * c) / dx)
        );
      }
    /*
     * The push of one bit of air on the next, τ = ν (∇u + ∇uᵀ), is worked out once at each border
     * and given to both sides with opposite signs: whatever νₜ does from cell to cell, no momentum
     * is made or lost. (One νₜ times each cell's own ∇²u, as before, did not keep it.)
     */
    u2.set(u);
    v2.set(v);
    for (let j = 0; j < ny; j++)
      for (let i = 0; i < nx; i++) {
        const k = i + N * j,
          c = i + nx * j,
          n = 2 * nu[c],
          a = n * (u2[k + 1] - u2[k]),
          b = n * (v2[c + nx] - v2[c]);
        if (i > 0) u[k] += a;
        if (i < nx - 1) u[k + 1] -= a;
        if (j > 0) v[c] += b;
        if (j < ny - 1) v[c + nx] -= b;
      }
    // the corners, where u changes upwards and v sideways
    for (let j = 1; j < ny; j++)
      for (let i = 1; i < nx; i++) {
        const k = i + N * j,
          c = i + nx * j,
          n = (nu[c] + nu[c - 1] + nu[c - nx] + nu[c - nx - 1]) / 4,
          t = n * (u2[k] - u2[k - N] + v2[c] - v2[c - 1]);
        u[k] -= t;
        u[k - N] += t;
        v[c] -= t;
        v[c - 1] += t;
      }
  }
  let fans = [], // [cells i0, i1, j0, j1, speed]: where a tunnel sets the air's speed
    stirred = false;
  function jets() {
    const out = [];
    for (const c of ckt.comps) {
      // a tunnel of water goes round in its own pipes
      if (c.type !== "tunnel" || c.props.rho > 50) continue;
      const w = (c.props.w * ckt.u) / 2,
        h = (c.props.h * ckt.u) / 2,
        i = (x) => max(0, min(G.nx, Math.round((x - G.x0) / G.dx))),
        j = (y) => max(0, min(G.ny, Math.round((y - G.y0) / G.dx)));
      out.push([i(c.x - w), i(c.x + w), j(c.y - h), j(c.y + h), c.props.U]);
    }
    return out;
  }
  let taps = []; // [cell, m/s over its sides]: where air is taken out or let in (pumps.js)
  /** the sides of the cells that a wall, a floor or a bar lies across: no air goes through, nor its heat */
  function screens() {
    const { nx, ny, dx, x0, y0 } = G,
      L = Spaces.lines().filter((l) => l[4].type !== "ground"),
      key = L.map((l) => l.slice(0, 4).map((x) => Math.round(x * 50))).join();
    if (G.shut?.key === key) return G.shut.any ? G.shut : null;
    const U = new Uint8Array((nx + 1) * ny),
      V = new Uint8Array(nx * (ny + 1));
    let any = false;
    for (const [ax, ay, bx, by] of L) {
      // cells as it goes along: each time it passes from one middle to the next, the side between is shut
      const a = (ax - x0) / dx - 0.5,
        b = (ay - y0) / dx - 0.5,
        c = (bx - x0) / dx - 0.5,
        d = (by - y0) / dx - 0.5;
      // it crosses the line from middle (i−1) to middle (i) of row j where that row's height is on it
      for (
        let j = max(0, ceil(min(b, d) - 0.5));
        j <= min(ny - 1, max(b, d) + 0.5);
        j++
      ) {
        // prettier-ignore
        const s = abs(d - b) < 1e-9 ? NaN : (j - b) / (d - b);
        if (!(s > -0.5 / max(1, abs(d - b)) && s < 1 + 0.5 / max(1, abs(d - b)))) continue; // prettier-ignore
        const i = Math.floor(a + s * (c - a)) + 1;
        if (i > 0 && i < nx && abs(d - b) > 0.4 * abs(c - a)) (U[i + (nx + 1) * j] = 1), (any = true); // prettier-ignore
      }
      for (
        let i = max(0, ceil(min(a, c) - 0.5));
        i <= min(nx - 1, max(a, c) + 0.5);
        i++
      ) {
        // prettier-ignore
        const s = abs(c - a) < 1e-9 ? NaN : (i - a) / (c - a);
        if (!(s > -0.5 / max(1, abs(c - a)) && s < 1 + 0.5 / max(1, abs(c - a)))) continue; // prettier-ignore
        const j = Math.floor(b + s * (d - b)) + 1;
        if (j > 0 && j < ny && abs(c - a) > 0.4 * abs(d - b)) (V[i + nx * j] = 1), (any = true); // prettier-ignore
      }
    }
    G.shut = { key, U, V, any };
    return any ? G.shut : null;
  }
  /** f, given at the points of a w × h grid, at (a, b) between them */
  function pick(f, w, h, a, b) {
    a = a > 0 ? (a < w - 1.0001 ? a : w - 1.0001) : 0;
    b = b > 0 ? (b < h - 1.0001 ? b : h - 1.0001) : 0;
    const i = a | 0,
      j = b | 0,
      s = a - i,
      t = b - j,
      k = i + w * j;
    return (
      (1 - t) * ((1 - s) * f[k] + s * f[k + 1]) +
      t * ((1 - s) * f[k + w] + s * f[k + w + 1])
    );
  }
  function move(dt) {
    const { nx, ny, dx, th, th2, u, v, u2, v2, p, nu } = G,
      W = screens(),
      wind = closed ? 0 : env.wind,
      N = nx + 1;
    // warm air is lighter: g(ρ₀ − ρ)/ρ₀, with ρ ∝ 1/T
    for (let j = 1; j < ny; j++)
      for (let i = 0; i < nx; i++) {
        const t = (th[i + nx * j] + th[i + nx * (j - 1)]) / 2;
        v[i + nx * j] +=
          dt * g * (air.beta ? air.beta * t : t / max(20, T0 + t));
      }
    // the flow carries itself along: each point takes the speed it had upstream
    const c = dt / dx;
    for (let j = 0; j < ny; j++)
      for (let i = 0; i <= nx; i++) {
        const V = pick(v, nx, ny + 1, i - 0.5, j + 0.5),
          k = i + N * j;
        u2[k] = pick(u, N, ny, i - c * u[k], j - c * V);
      }
    for (let j = 0; j <= ny; j++)
      for (let i = 0; i < nx; i++) {
        const U = pick(u, N, ny, i + 0.5, j - 0.5),
          k = i + nx * j;
        v2[k] = pick(v, nx, ny + 1, i - c * U, j - c * v[k]);
      }
    u.set(u2);
    v.set(v2);
    mix(dt);
    for (let i = 0; i < nx; i++) {
      v[i] = 0; // the floor
      if (closed) v[i + nx * ny] = 0;
    }
    if (closed || wind)
      for (let j = 0; j < ny; j++) u[N * j] = u[nx + N * j] = wind;
    for (const [i0, i1, j0, j1, U] of fans)
      for (let j = j0; j < j1; j++) {
        for (let i = i0; i <= i1; i++) u[i + N * j] = U;
        for (let i = i0; i < i1; i++) v[i + nx * j] = 0;
      }
    if (W) {
      for (let k = 0; k < u.length; k++) if (W.U[k]) u[k] = 0;
      for (let k = 0; k < v.length; k++) if (W.V[k]) v[k] = 0;
    }
    // no air piles up anywhere: the pressure that sees to it, from the last one on
    const open = !(closed || wind);
    // what flows out of each cell stays the same all along
    const out = G.th2;
    for (let j = 0; j < ny; j++)
      for (let i = 0; i < nx; i++) {
        const k = i + nx * j;
        out[k] = u[k + j + 1] - u[k + j] + v[k + nx] - v[k];
      }
    for (const [k, q] of taps) if (k < out.length) out[k] -= q;
    if (W) {
      // the same, with the sides that are shut left out
      if (!W.n) {
        W.n = new Uint8Array(nx * ny);
        W.near = new Int32Array(4 * nx * ny).fill(-1);
      }
      for (let j = 0; j < ny; j++)
        for (let i = 0; i < nx; i++) {
          const k = i + nx * j;
          let n = 0;
          const to = (free, at, edge) => {
            W.near[4 * k + (edge & 3)] = free && at >= 0 ? at : -1;
            if (free) n++;
          };
          to(i > 0 ? !W.U[i + N * j] : open, i > 0 ? k - 1 : -1, 0);
          to(i < nx - 1 ? !W.U[i + 1 + N * j] : open, i < nx - 1 ? k + 1 : -1, 1); // prettier-ignore
          to(j > 0 && !W.V[k], j > 0 ? k - nx : -1, 2);
          to(j < ny - 1 ? !W.V[k + nx] : !closed, j < ny - 1 ? k + nx : -1, 3);
          W.n[k] = n;
        }
      for (let it = 0; it < 30; it++)
        for (let red = 0; red < 2; red++)
          for (let j = 0; j < ny; j++)
            for (let i = (j + red) & 1; i < nx; i += 2) {
              const k = i + nx * j,
                n = W.n[k];
              if (!n) continue;
              let s = 0;
              for (let e = 4 * k; e < 4 * k + 4; e++) if (W.near[e] >= 0) s += p[W.near[e]]; // prettier-ignore
              p[k] += 1.7 * ((s - out[k]) / n - p[k]);
            }
    }
    for (let it = 0; it < (W ? 0 : 24); it++)
      for (let red = 0; red < 2; red++)
        for (let j = 0; j < ny; j++) {
          const inner = j > 0 && j < ny - 1;
          for (let i = (j + red) & 1; i < nx; i += 2) {
            const k = i + nx * j;
            if (inner && i > 0 && i < nx - 1) {
              // inside, four neighbours: nearly every cell, so the whole row of them at once
              let c = k;
              for (const last = nx * j + nx - 1; c < last; c += 2)
                p[c] +=
                  1.8 *
                  ((p[c - 1] + p[c + 1] + p[c - nx] + p[c + nx] - out[c]) / 4 -
                    p[c]);
              i = c - nx * j - 2;
              continue;
            }
            let n = 0,
              s = 0;
            if (i > 0) n++, (s += p[k - 1]);
            else if (open) n++;
            if (i < nx - 1) n++, (s += p[k + 1]);
            else if (open) n++;
            if (j > 0) n++, (s += p[k - nx]);
            if (j < ny - 1) n++, (s += p[k + nx]);
            else if (!closed) n++;
            p[k] += 1.8 * ((s - out[k]) / n - p[k]);
          }
        }
    for (let j = 0; j < ny; j++)
      for (let i = 0; i <= nx; i++) {
        if ((i === 0 || i === nx) && !open) continue;
        if (W?.U[i + N * j]) continue;
        u[i + N * j] -=
          (i < nx ? p[i + nx * j] : 0) - (i > 0 ? p[i - 1 + nx * j] : 0);
      }
    for (let j = 1; j <= ny; j++)
      for (let i = 0; i < nx; i++) {
        if (j === ny && closed) continue;
        if (W?.V[i + nx * j]) continue;
        v[i + nx * j] -= (j < ny ? p[i + nx * j] : 0) - p[i + nx * (j - 1)];
      }
    // heat goes with the air: what leaves one cell enters the next, so none is lost
    let top = 0;
    for (let k = 0; k < u.length; k++) top = max(top, abs(u[k] - wind));
    for (const f of v) top = max(top, abs(f));
    stirred = top > 0.01;
    let top2 = 0;
    for (let k = 0; k < v.length; k++) top2 = max(top2, abs(v[k]));
    const n = min(12, max(1, ceil((1.6 * dt * (top + top2)) / dx))),
      a = dt / n / dx,
      still = (2.1e-5 * dt) / n / dx ** 2, // m²/s, heat through still air
      C = air.rho * air.cp * dx ** 2 * depth,
      cl = (x) => max(-0.6, min(0.6, x));
    for (let r = 0; r < n; r++) {
      th2.set(th);
      for (let j = 0; j < ny; j++)
        for (let i = 0; i <= nx; i++) {
          const f = cl(a * u[i + N * j]),
            k = i + nx * j,
            L = i > 0 ? th[k - 1] : 0,
            Q = i < nx ? th[k] : 0;
          let F;
          if (f > 0)
            F = L + (i > 1 ? 0.5 * (1 - f) * slope(Q - L, L - th[k - 2]) : 0);
          else
            F =
              Q -
              (i < nx - 1 ? 0.5 * (1 + f) * slope(Q - L, th[k + 1] - Q) : 0);
          F *= f;
          if (i > 0 && i < nx)
            F += (still + (nu[k - 1] + nu[k]) / (1.7 * n)) * (L - Q);
          if (W?.U[i + N * j]) continue;
          if (i > 0) th2[k - 1] -= F;
          if (i < nx) th2[k] += F;
          if (i === 0) taken -= F * C;
          if (i === nx) taken += F * C;
        }
      for (let j = 1; j <= ny; j++)
        for (let i = 0; i < nx; i++) {
          const k = i + nx * j,
            f = cl(a * v[k]),
            L = th[k - nx],
            Q = j < ny ? th[k] : 0;
          let F;
          if (f > 0)
            F =
              L +
              (j > 1 ? 0.5 * (1 - f) * slope(Q - L, L - th[k - 2 * nx]) : 0);
          else
            F =
              Q -
              (j < ny - 1 ? 0.5 * (1 + f) * slope(Q - L, th[k + nx] - Q) : 0);
          F *= f;
          if (j < ny) F += (still + (nu[k - nx] + nu[k]) / (1.7 * n)) * (L - Q);
          if (W?.V[k]) continue;
          th2[k - nx] -= F;
          if (j < ny) th2[k] += F;
          else taken += F * C;
        }
      th.set(th2);
    }
  }

  // ---------------------------------------------------------------- who gives heat, and who feels it
  /** the share of a hot body's light beyond 2.7 µm, which its glass keeps */
  function kept(T) {
    const x = 14387.77 / (2.7 * T);
    let s = 0;
    for (let n = 1; n < 30; n++)
      s +=
        exp(-n * x) *
        (x ** 3 / n + (3 * x * x) / n ** 2 + (6 * x) / n ** 3 + 6 / n ** 4);
    return 1 - (15 / PI ** 4) * s;
  }
  let lost = 0;
  function parcels(dt) {
    const B = ckt.board,
      thin = min(1, sqrt(air.rho / 1.2)); // thin air takes heat away more slowly
    for (const c of ckt.comps) {
      const S = c.S,
        x = c.x,
        y = c.y;
      if (!S || x === undefined) continue;
      // a part in a tub gives its heat to the liquid, which takes it some 50 times as fast as air
      const dipped = c.type !== "tub" && Meet.tubAt(x, y);
      S.air = dipped ? dipped.S.T : airTemp(x, y);
      S.dipped = !!dipped; // what it sends out stays in the liquid (rays.js)
      S.thin = dipped ? 50 : air.rho > 0 ? thin : 0;
      if (c.type === "burner") S.out = S.dipped || !oxygen();
      const J = S.J ?? 0;
      S.J = 0;
      switch (c.type) {
        case "bar":
        case "bimetal":
        case "lamp":
        case "teg":
        case "burner":
        case "gascyl":
        case "cell":
          break;
        case "thermo":
          if (!B?.warm.some((N) => N.show.includes(ckt.at.get(c.id))))
            S.T = S.air;
          break;
        case "tub": {
          const t = tubOf(c);
          if (!(t.kg > 0)) break;
          const wet = t.W * t.deep + 2 * (t.W + t.deep) * t.level,
            C = t.kg * STUFF[t.main].c,
            q = (S.T - S.air) * C * -Math.expm1((-H * S.thin * wet * dt) / C);
          S.T -= q / C;
          warm(x, y, q);
          warmTub(t, 0); // it may boil already, where little air presses on it
          // its open surface dries, and the vapour takes its heat with it
          const V = MechEngine.Matter.evaporation(
            t.main,
            S.T,
            press(),
            H * S.thin
          );
          if (V) {
            const out = min(0.5 * t.kg, V.rate * t.W * t.deep * dt);
            S.T -= (out * V.L) / C;
            for (const k in S.kg) S.kg[k] *= 1 - out / t.kg;
            S.dried = (S.dried ?? 0) + out;
            Phases.steam(c, t.main, out, t.x0, t.x0 + t.W, t.top);
            S.dry = [out / dt, V.p]; // for the panel
          } else S.dry = undefined;
          break;
        }
        case "icebath":
          // it stays at its temperature, and takes what the air brings: 0.1 m² of it
          give(x, y, H * S.thin * 0.1 * (273.15 + c.props.T - S.air) * dt);
          break;
        default:
          give(x, y, J);
      }
      // what each of these sheds is worked out where its own temperature is
      if (S.shed) {
        give(x, y, S.shed);
        S.shed = 0;
      }
      if (c.type === "lamp")
        give(x, y, (S.glow ?? 0) * kept(max(300, S.T ?? 300)) * dt);
      if (c.type === "burner" && !S.fed) {
        S.past = 1;
        if (!S.out) give(x, y, 0.8 * c.props.P * dt);
      }
      S.fed = false;
      if (S.bot) {
        const b = S.bot.body,
          q = S.bot.heat - (S.told ?? 0);
        S.told = S.bot.heat;
        if (q > 0) give(b.X, b.Y, q);
      }
    }
    // rubbing, dragging and damping end as heat too: given out where the bodies are
    if (N?.n) {
      const q = Wloss - lost;
      lost = Wloss;
      if (q > 1e-9) {
        const ps = parts.filter(
          (p) => isBody(p) || isBob(p) || p.type === "ball"
        );
        for (const p of ps) {
          const a = posOf(p.id);
          if (a) give(a[0], a[1], q / ps.length);
        }
      }
    }
    for (const f of Blasts.fires)
      if (f.heat && f.t < f.T) give(f.x, f.y, (0.7 * f.heat * dt) / f.T);
  }
  let told = 0;
  /** a dish of cells stands in this room: its water is as warm, unless a bath holds it */
  function dish() {
    const now = performance.now();
    if (now - told < 500) return;
    told = now;
    const c = levelsNow()?.cells;
    if (!c) return;
    c.room = max(273.2, min(363, mean()));
    if (!c.o.hold) c.o.T = c.room;
  }
  function step(dt) {
    if (!(dt > 0)) return;
    dish();
    air = still();
    const C =
      air.rho *
      (closed && air.M ? air.cp - R / air.M : air.cp) *
      (G?.dx ?? 0) ** 2 *
      depth;
    if (G && air.T !== T0 && G.busy) {
      // the air outside changed: what is in here has not yet
      for (let k = 0; k < G.th.length; k++) G.th[k] += T0 - air.T;
      given += (T0 - air.T) * C * G.th.length;
    }
    T0 = air.T;
    G ??= grid();
    const blows = closed ? 0 : env.wind;
    if (G.wind !== blows) {
      // the wind blows over the whole sheet, and what heat has set in motion goes along in it
      for (let k = 0; k < G.u.length; k++) G.u[k] += blows - G.wind;
      G.wind = blows;
    }
    parcels(dt);
    // heat that comes down from the sky: on a planet, what keeps its mean temperature
    const c = place && climate(place, flux ?? undefined),
      sky = SIGMA * T0 ** 4 - (c ? (c.S * (1 - place.A)) / 4 : 0);
    Rays.step(dt, air, T0, max(0, sky));
    // what a tunnel blows out goes on into the room, and what it draws in comes from there
    fans = STUFF[env.fill]?.kind === "liquid" ? [] : jets();
    taps = Pumps.taps(G, depth);
    if (fans.length || taps.length) G.busy = true;
    if (!G.busy || !(air.rho > 0)) return;
    let hot = 0;
    for (let k = 0; k < G.th.length; k++) {
      // no flame here is hotter; what is above it leaves as light, and is counted as gone
      const was = G.th[k];
      G.th[k] = max(40 - T0, min(2200 - T0, was));
      if (G.th[k] !== was) taken += (was - G.th[k]) * C;
      hot = max(hot, abs(G.th[k]));
    }
    if (hot < 0.002 && !fans.length && !taps.length && !stirred) {
      // calm again: nothing is left but the wind
      G.u.fill(blows);
      G.v.fill(0);
      return;
    }
    const n = min(4, ceil(dt / 0.02));
    for (let i = 0; i < n; i++) move(dt / n);
  }
  const mean = () => {
    if (!G) return T0;
    let s = 0;
    for (const x of G.th) s += x;
    return T0 + s / G.th.length;
  };
  /** pressure: shut in, warm air presses harder */
  const press = () => {
    const a = air ?? still();
    return closed && !a.beta ? (a.P * mean()) / a.T : a.P;
  };

  // ---------------------------------------------------------------- drawing
  let pic = null;
  const motes = [];
  function draw(m, dt) {
    Rays.draw(m, T0);
    if (!G?.busy || layers.heat === false) return;
    const { nx, ny, th, x0, y0, dx } = G,
      o = octx;
    pic ??= document.createElement("canvas");
    if (pic.width !== nx || pic.height !== ny) {
      pic.width = nx;
      pic.height = ny;
    }
    const c = pic.getContext("2d"),
      im = c.createImageData(nx, ny);
    for (let j = 0; j < ny; j++)
      for (let i = 0; i < nx; i++) {
        const t = th[i + nx * (ny - 1 - j)],
          k = 4 * (i + nx * j),
          a = 1 - exp(-abs(t) / 12);
        im.data[k] = t > 0 ? 226 : 66;
        im.data[k + 1] = t > 0 ? 106 - 40 * a : 133;
        im.data[k + 2] = t > 0 ? 44 : 214;
        im.data[k + 3] = (Phases.list.length ? 60 : 130) * a; // fainter where there is steam to see
      }
    c.putImageData(im, 0, 0);
    const [X, Y] = m.px(x0, y0 + ny * dx);
    o.save();
    o.imageSmoothingEnabled = true;
    o.drawImage(pic, X, Y, nx * dx * m.scale, ny * dx * m.scale);
    if (layers.flow) {
      // specks that drift with the air, where it is warmer or colder
      while (motes.length < 90) motes.push({ life: 0 });
      o.strokeStyle = "rgba(90,60,40,0.45)";
      o.lineWidth = 1.3;
      o.lineCap = "round";
      o.beginPath();
      for (const p of motes) {
        if ((p.life -= dt) <= 0 || !inside(p.x, p.y)) {
          p.life = 0;
          const k = (Math.random() * th.length) | 0;
          if (abs(th[k]) < 0.4) continue;
          p.x = x0 + ((k % nx) + Math.random()) * dx;
          p.y = y0 + (((k / nx) | 0) + Math.random()) * dx;
          p.life = 1 + 2 * Math.random();
        }
        const [u, v] = flow(p.x, p.y);
        p.x += u * dt;
        p.y += v * dt;
        const [a, b] = m.px(p.x, p.y),
          q = sqrt(u * u + v * v),
          l = min(12, 18 * q) / (q || 1);
        o.moveTo(a, b);
        o.lineTo(a - u * l - 0.01, b + v * l);
      }
      o.stroke();
    }
    o.restore();
  }
  const degC = (T) => `${(T - 273.15).toFixed(1)} °C`;
  function lines() {
    const E = Rays.ground,
      mid = E && E.T.reduce((s, x) => s + x[0], 0) / E.n,
      earth = E?.hot > 0.3 ? [`ground   ${degC(mid)}`] : [];
    if (place && !(air?.rho > 0))
      return ["no air: heat leaves only as light", ...earth];
    return [...earth, ...airLines()];
  }
  function airLines() {
    if (!G?.busy) return place ? [`outside  ${degC(T0)}`] : [];
    let lo = 0,
      hi = 0;
    for (const x of G.th) (lo = min(lo, x)), (hi = max(hi, x));
    if (hi - lo < 0.05) return place ? [`outside  ${degC(T0)}`] : [];
    return [
      `air      ${degC(T0 + lo)} to ${degC(T0 + hi)}`,
      ...(closed ? [`pressure ${(press() / 1000).toFixed(2)} kPa`] : []),
    ];
  }

  // ---------------------------------------------------------------- the World box
  const $ = (id) => document.getElementById(id);
  let ours = false; // these boxes are being filled in, not typed in
  function show() {
    const c = place && climate(place, flux ?? undefined);
    if (c) {
      ours = true;
      const G0 = $("g");
      if (abs(+G0.value - c.g) > 1e-3) {
        G0.value = +c.g.toPrecision(4);
        G0.onchange({ target: G0 });
      }
      if (abs(env.air - c.rho) > 1e-3 * (c.rho || 1) || env.fill) {
        setAir(+c.rho.toPrecision(4), env.wind);
        if (sys) swapSystem();
      }
      ckt.sun = +c.sun.toPrecision(4);
      syncSun();
      ours = false;
    }
    where.value = name && PLACES[name] ? name : place ? "own" : "";
    planet.style.display = place ? "grid" : "none";
    for (const el of planet.querySelectorAll("input"))
      el.value = +place?.[el.dataset.k]?.toPrecision(5);
    if (c)
      katex.render(
        String.raw`\begin{aligned}g&=\frac{GM}{R^{2}}=${c.g.toFixed(2)}\ \mathrm{m/s^{2}}\\[4pt]S&=\frac{L}{4\pi d^{2}}=${c.S.toFixed(1)}\ \mathrm{W/m^{2}}\\[4pt]T&=\left(\frac{S\left(1-A\right)}{4\sigma}\left(1+\tfrac{3}{4}\tau\right)\right)^{\frac{1}{4}}=${c.T.toFixed(1)}\ \mathrm{K}\\[4pt]\rho&=\frac{PM}{RT}=${+c.rho.toPrecision(3)}\ \mathrm{kg/m^{3}}\end{aligned}`,
        laws,
        { throwOnError: false }
      );
  }
  /** stand somewhere: a name, a planet's numbers, or null for a room */
  function go(p, n = "", S = null) {
    const was = place;
    place = p && { ...p };
    name = n;
    flux = S;
    if (!p && was) {
      ours = true;
      const el = $("g");
      el.value = 9.81;
      el.onchange({ target: el });
      setAir(0, env.wind);
      ckt.sun = 1000;
      syncSun();
      if (sys) swapSystem();
      ours = false;
    }
    reset();
    show();
  }
  const where = document.createElement("select"),
    planet = document.createElement("div"),
    laws = document.createElement("div");
  {
    const row = (text, el, unit = "") => {
      const l = document.createElement("label"),
        s = document.createElement("span"),
        i = document.createElement("i");
      s.textContent = text;
      i.textContent = unit;
      l.append(s, el, i);
      return l;
    };
    where.append(new Option("a room", ""));
    for (const k in PLACES) where.append(new Option(k, k));
    where.append(new Option("another planet", "own"));
    where.onchange = () => {
      Links.leave();
      const k = where.value;
      go(
        k === "own" ? { ...(place ?? PLACES.Earth) } : (PLACES[k] ?? null),
        k === "own" ? "" : k
      );
    };
    for (const [k, t, u] of [
      ["m", "planet's mass", "Earths"],
      ["r", "its radius", "Earths"],
      ["L", "its star's light", "Suns"],
      ["d", "distance to it", "AU"],
      ["P", "air pressure", "kPa"],
      ["tau", "air stops heat (τ)", ""],
    ]) {
      const el = Object.assign(document.createElement("input"), {
        type: "number",
        step: "any",
        min: 0,
      });
      el.dataset.k = k;
      el.onchange = () => {
        const v = parseFloat(el.value);
        if (!Number.isFinite(v) || v < 0 || (v === 0 && "mrLd".includes(k)))
          return show();
        if (k === "L" || k === "d") {
          Links.leave();
          flux = null;
        }
        place[k] = v;
        name = "";
        show();
      };
      planet.append(row(t, el, u));
    }
    planet.style.cssText = "display:none;gap:inherit";
    laws.style.cssText = "font-size:12px;padding:6px 0 2px;overflow-x:auto";
    planet.append(laws);
    const box = $("g").closest("div"),
      shut = document.createElement("select"),
      deep = Object.assign(document.createElement("input"), {
        type: "number",
        step: 0.1,
        min: 0.01,
        value: 1,
      });
    shut.append(
      new Option("open to the outside", ""),
      new Option("closed, walls keep heat", "1")
    );
    shut.onchange = () => {
      closed = !!shut.value;
      reset();
    };
    deep.onchange = () => {
      depth = max(0.01, +deep.value || 1);
      reset();
    };
    box.prepend(row("where", where), planet);
    box.append(row("the air is", shut), row("air into the page", deep, "m"));
    Room_sync = () => {
      shut.value = closed ? "1" : "";
      deep.value = depth;
    };
    // a number typed over a planet's: it is a room with that number from then on
    const own = () => {
      if (ours || !place) return;
      place = null;
      name = "";
      flux = null;
      reset();
      show();
    };
    for (const id of ["g", "air", "sun"])
      $(id).addEventListener("change", (e) => e.isTrusted && own());
    layers.heat = true;
    LAYER_NAMES.heat = "warm and cold air";
  }
  const load0 = loadPreset;
  loadPreset = (n) => {
    if (place) go(null);
    closed = false;
    depth = 1;
    Room_sync();
    lost = 0;
    reset();
    load0(n);
    reset();
  };
  const again = $("reset").onclick;
  $("reset").onclick = (e) => {
    again(e);
    lost = 0;
    reset();
  };
  return {
    PLACES,
    get box() {
      return (
        G && { x0: G.x0, y0: G.y0, y1: G.y0 + G.ny * G.dx, dx: G.dx, nx: G.nx }
      );
    },
    get depth() {
      return depth;
    },
    climate,
    step,
    draw,
    lines,
    temp,
    flow,
    give,
    reset,
    press,
    mean,
    kept,
    oxygen,
    go,
    still: () => air ?? still(),
    set closed(v) {
      closed = v;
      Room_sync();
      reset();
    },
    get closed() {
      return closed;
    },
    /** on a body of the space level: its own air where we know it, and the light it gets right now */
    stand(n, gs, S) {
      const known = PLACES[n],
        p = known ?? {
          m: 1,
          r: sqrt(9.82 / gs),
          L: 1,
          d: 1,
          P: 0,
          M: 28.965,
          A: 0.3,
          tau: 0,
          dim: 0,
          cp: 1005,
        };
      if (!known) p.r = sqrt((GRAV * EARTH[0]) / gs) / EARTH[1];
      go(p, known ? n : "", S);
    },
    light(S) {
      if (!place || S === flux) return;
      flux = S;
      show();
    },
    save: () => ({ place, name, closed, depth }),
    open(d) {
      closed = !!d?.closed;
      depth = d?.depth ?? 1;
      place = d?.place ?? null;
      name = d?.name ?? "";
      flux = null;
      Room_sync();
      lost = 0;
      reset();
      show();
    },
    /** joules in the air now, given to it, and gone with it: for checking */
    get books() {
      let s = 0;
      if (G) for (const x of G.th) s += x;
      return [
        s *
          (air?.rho ?? 0) *
          (closed && air?.M ? air.cp - R / air.M : (air?.cp ?? 0)) *
          (G?.dx ?? 0) ** 2 *
          depth,
        given,
        taken,
      ];
    },
  };
})();

{
  const heat = [
    "The heat it sheds warms the air, which carries it off",
    String.raw`\rho c_{p}\left(\frac{\partial T}{\partial t}+\vec{u}\cdot\nabla T\right)=k\,\nabla^{2}T+\frac{P}{V}`,
  ];
  const rise = [
    "Warm air is lighter, so it rises",
    String.raw`\frac{\partial\vec{u}}{\partial t}+\left(\vec{u}\cdot\nabla\right)\vec{u}=-\frac{\nabla p}{\rho_{0}}+g\,\frac{T-T_{0}}{T}\,\hat{y},\qquad\nabla\cdot\vec{u}=0`,
  ];
  const cool = [
    "Air on a surface takes heat from it",
    String.raw`\dot{Q}=hA\left(T-T_{\text{air}}\right)`,
  ];
  for (const k of ["burner", "icebath", "thermo"])
    MATTER_EQS[k] = [...(MATTER_EQS[k] ?? []), cool, heat, rise];
  for (const k of ["bar", "tub"]) if (MATTER_EQS[k]) MATTER_EQS[k].push(cool);
  MATTER_EQS.tub?.push(
    [
      "Its open surface dries, and the vapour takes heat with it. The warmer, the faster, up to where its vapour presses as hard as the air: there it boils",
      String.raw`\dot{m}=\frac{MhA}{C_{p}}\left(\frac{D}{a}\right)^{\frac{2}{3}}\ln\frac{P}{P-p\left(T\right)},\qquad\dot{Q}=\dot{m}L\left(T\right)`,
    ],
    [
      "How hard its vapour presses (Clausius and Clapeyron)",
      String.raw`\frac{dp}{dT}=\frac{ML\left(T\right)p}{RT^{2}}`,
    ]
  );
  Object.assign(PRESETS, {
    "Heat that moves the air"() {
      ckt.sun = 0;
      const u = ckt.u,
        put = (t, x, y, p = {}, r = 0) =>
          Object.assign(addComp(t, x * u, y * u, p), { r });
      const b = put("battery", -9, 0, { eps: 48, r: 0.2 }, 3),
        h = put("resistor", -4, -4, { R: 5 }),
        l = put("lamp", 0, 3, { P: 100, V: 48 }),
        a = put("ground", -9, -7);
      addWire([b, 0], [l, 0]);
      addWire([l, 1], [a, 0]);
      addWire([b, 0], [h, 0]);
      addWire([h, 1], [a, 0]);
      addWire([b, 1], [a, 0]);
      put("icebath", 9, 4, { T: 0 });
      for (const [x, y] of [
        [-4, 5],
        [9, -6],
        [2, -6],
      ])
        put("thermo", x, y);
      setTimeout(() => (Room.closed = true));
      presetNote = {
        title: "Heat that moves the air",
        html: `Nothing here has a temperature typed in. The resistor and the lamp heat the air, the ice bath cools it, and the three thermometers read what comes to them. The room is closed, so the pressure rises as it warms.
        <ul><li>Open it under <b>World</b>: the warm air leaves at the top.</li><li>Stand on the Moon there: no air, so nothing carries the heat.</li></ul>`,
      };
      return [-3.8, 3.8, -2.6, 3];
    },
  });
}
