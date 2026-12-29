import { CpuD2Q9, CX, CY, Q, W, collideCell } from "./d2q9";

/** A Taylor–Green vortex: the exact decaying solution on a periodic square. */
function taylorGreen(n: number, u0: number) {
  const k = (2 * Math.PI) / n;
  return (x: number, y: number) => ({
    // The pressure field that goes with the vortex, as density: p = c_s² δρ.
    deltaRho:
      -3 * ((u0 * u0) / 4) * (Math.cos(2 * k * x) + Math.cos(2 * k * y)),
    ux: -u0 * Math.cos(k * x) * Math.sin(k * y),
    uy: u0 * Math.sin(k * x) * Math.cos(k * y),
  });
}

/** The vortex's amplitude, projected out of the measured field. */
function amplitude(lattice: CpuD2Q9) {
  const { nx } = lattice;
  const k = (2 * Math.PI) / nx;
  let dot = 0;
  let norm = 0;
  for (let y = 0; y < lattice.ny; y++) {
    for (let x = 0; x < nx; x++) {
      const shape = -Math.cos(k * x) * Math.sin(k * y);
      dot += lattice.ux[y * nx + x] * shape;
      norm += shape * shape;
    }
  }
  return dot / norm;
}

describe("the D2Q9 reference", () => {
  test("the lattice is the standard one", () => {
    expect(W.reduce((a, b) => a + b, 0)).toBeCloseTo(1, 15);
    let sxx = 0;
    let sxy = 0;
    for (let i = 0; i < Q; i++) {
      sxx += W[i] * CX[i] * CX[i];
      sxy += W[i] * CX[i] * CY[i];
    }
    // Second moment c_s² = 1/3, isotropic.
    expect(sxx).toBeCloseTo(1 / 3, 15);
    expect(sxy).toBe(0);
  });

  test("collision conserves mass, and momentum less the force it adds", () => {
    const g = [
      0.01, -0.002, 0.003, 0.001, -0.004, 0.0005, 0.0002, -0.001, 0.002,
    ];
    const before = [...g];
    const fx = 1e-4;
    const fy = -2e-4;
    collideCell(g, { omega: 1 / 0.6, fx, fy }, "float64");
    const sum = (p: number[], c: readonly number[] | null) =>
      p.reduce((s, v, i) => s + v * (c ? c[i] : 1), 0);
    expect(sum(g, null)).toBeCloseTo(sum(before, null), 15);
    expect(sum(g, CX) - sum(before, CX)).toBeCloseTo(fx, 15);
    expect(sum(g, CY) - sum(before, CY)).toBeCloseTo(fy, 15);
  });

  test("a uniform force adds exactly F of momentum per cell per step", () => {
    const lattice = new CpuD2Q9({
      nx: 8,
      ny: 6,
      tau: 0.8,
      force: [2e-5, -1e-5],
    });
    lattice.initialize(() => ({ ux: 0, uy: 0 }));
    lattice.step(50);
    const [jx, jy] = lattice.momentum();
    expect(jx).toBeCloseTo(50 * 2e-5 * 48, 12);
    expect(jy).toBeCloseTo(50 * -1e-5 * 48, 12);
    // The velocity at the last collision: 49 steps of momentum, plus half the
    // force that step adds, which is the Guo convention.
    expect(lattice.ux[0]).toBeCloseTo(49.5 * 2e-5, 12);
    expect(lattice.massIncrement()).toBeCloseTo(0, 13);
  });

  test("a Taylor–Green vortex decays at the rate ν sets", () => {
    const n = 64;
    const tau = 0.56;
    const nu = (tau - 0.5) / 3;
    const u0 = 0.01;
    const lattice = new CpuD2Q9({ nx: n, ny: n, tau });
    lattice.initialize(taylorGreen(n, u0));
    lattice.step(1);
    const a1 = amplitude(lattice);
    const steps = 1500;
    lattice.step(steps);
    const a2 = amplitude(lattice);
    const k = (2 * Math.PI) / n;
    const measured = -Math.log(a2 / a1) / steps;
    const exact = 2 * nu * k * k;
    // Second-order accurate: at 64 cells per wavelength the rate is within a
    // fraction of a percent.
    expect(Math.abs(measured - exact) / exact).toBeLessThan(0.005);
    expect(Math.abs(lattice.massIncrement())).toBeLessThan(1e-12);
  });

  test("shifted float32 keeps a weak vortex that float32 would otherwise lose", () => {
    // GPT's third round, §C1: 16 × 16, U₀ = 10⁻⁴, τ = 0.5006, where unshifted
    // float32 arithmetic lost most of the amplitude. Shorter here, for speed.
    const n = 16;
    const run = (arithmetic: "float64" | "float32") => {
      const lattice = new CpuD2Q9({ nx: n, ny: n, tau: 0.5006, arithmetic });
      lattice.initialize(taylorGreen(n, 1e-4));
      lattice.step(8000);
      return amplitude(lattice);
    };
    const double = run("float64");
    const single = run("float32");
    expect(Math.abs(single - double) / double).toBeLessThan(0.005);
  });
});

describe("the central-moment collision", () => {
  /** Moments about (u, v) of the true populations, `[a][b]` for c_x^a c_y^b. */
  const centralMoments = (g: readonly number[], u: number, v: number) =>
    [0, 1, 2].map((a) =>
      [0, 1, 2].map((b) =>
        g.reduce(
          (s, value, i) =>
            s + (value + W[i]) * (CX[i] - u) ** a * (CY[i] - v) ** b,
          0
        )
      )
    );

  test("relaxes the shear stress at ω and everything else at once", () => {
    const g = [
      0.01, -0.002, 0.003, 0.001, -0.004, 0.0005, 0.0002, -0.001, 0.002,
    ];
    const before = [...g];
    const omega = 1 / 0.52;
    const fx = 1e-3;
    const fy = -2e-3;
    const [dr, u, v] = collideCell(
      g,
      { omega, fx, fy, collision: "central" },
      "float64"
    );
    const rho = 1 + dr;
    const pre = centralMoments(before, u, v);
    const post = centralMoments(g, u, v);
    expect(post[0][0]).toBeCloseTo(rho, 14);
    // Half the force before the collision is missing, half after is extra.
    expect(pre[1][0]).toBeCloseTo(-fx / 2, 14);
    expect(post[1][0]).toBeCloseTo(fx / 2, 14);
    expect(post[0][1]).toBeCloseTo(fy / 2, 14);
    expect(post[1][1]).toBeCloseTo((1 - omega) * pre[1][1], 14);
    expect(post[2][0] - post[0][2]).toBeCloseTo(
      (1 - omega) * (pre[2][0] - pre[0][2]),
      14
    );
    expect(post[2][0] + post[0][2]).toBeCloseTo((2 * rho) / 3, 14);
    expect(post[2][1]).toBeCloseTo(fy / 6, 14);
    expect(post[1][2]).toBeCloseTo(fx / 6, 14);
    expect(post[2][2]).toBeCloseTo(rho / 9, 14);
  });

  test("a Taylor–Green vortex decays at the rate ν sets, carried along or not", () => {
    const n = 64;
    const tau = 0.56;
    const nu = (tau - 0.5) / 3;
    const u0 = 0.01;
    const k = (2 * Math.PI) / n;
    const lattice = new CpuD2Q9({ nx: n, ny: n, tau, collision: "central" });
    lattice.initialize(taylorGreen(n, u0));
    lattice.step(1);
    const a1 = amplitude(lattice);
    lattice.step(1500);
    const measured = -Math.log(amplitude(lattice) / a1) / 1500;
    const exact = 2 * nu * k * k;
    expect(Math.abs(measured - exact) / exact).toBeLessThan(0.005);
    expect(Math.abs(lattice.massIncrement())).toBeLessThan(1e-12);
  });

  test("damps a checkerboard of sound that BGK keeps", () => {
    const n = 16;
    const left = (collision: "bgk" | "central") => {
      const lattice = new CpuD2Q9({ nx: n, ny: n, tau: 0.502, collision });
      lattice.initialize((x, y) => ({
        deltaRho: (x + y) % 2 === 0 ? 1e-3 : -1e-3,
        ux: 0,
        uy: 0,
      }));
      lattice.step(200);
      return Math.sqrt(lattice.deltaRho.reduce((s, d) => s + d * d, 0)) / n;
    };
    expect(left("bgk")).toBeGreaterThan(1e-5);
    expect(left("central")).toBeLessThan(1e-9);
  });
});

describe("half-precision storage", () => {
  test("makes and loses no mass, however long it runs", () => {
    const n = 16;
    const lattice = new CpuD2Q9({
      nx: n,
      ny: n,
      tau: 0.51,
      arithmetic: "float32",
      storage: "fp16s",
      collision: "central",
    });
    lattice.initialize(taylorGreen(n, 0.05));
    const before = lattice.massIncrement();
    lattice.step(2000);
    // Without the rounding kept it drifts by some 1e-4 over this run.
    expect(Math.abs(lattice.massIncrement() - before)).toBeLessThan(2e-6);
  });
});

/**
 * Auto slows a flow that runs too fast by rescaling it, not restarting it:
 * half the lattice speed, a quarter of δρ, and the non-equilibrium part
 * scaled to the new relaxation time (`rescaleFactors`). Rescaled halfway
 * through a Taylor–Green vortex's decay, it should carry on as the same
 * vortex would have at the old speed, scaled.
 */
describe("rescaling the lattice speed", () => {
  const n = 48;
  const u0 = 0.06;
  const tau = 0.58;
  const s = 0.5;
  // The same Reynolds number at half the speed: ν halves with it.
  const tauNew = 0.5 + s * (tau - 0.5);

  /** The worst velocity error against the unscaled run, as a fraction. */
  const error = (slowDown: (lattice: CpuD2Q9) => void) => {
    const reference = new CpuD2Q9({ nx: n, ny: n, tau });
    reference.initialize(taylorGreen(n, u0));
    reference.step(300 + 600);
    const lattice = new CpuD2Q9({ nx: n, ny: n, tau });
    lattice.initialize(taylorGreen(n, u0));
    lattice.step(300);
    const mass = lattice.massIncrement();
    slowDown(lattice);
    // Mass is unchanged by the rescale itself; δρ's own scaling moves only
    // the pressure's pattern, which sums to nothing.
    expect(Math.abs(lattice.massIncrement() - s * s * mass)).toBeLessThan(
      1e-12
    );
    // Twice the steps at half the speed: the same physical time.
    lattice.step(2 * 600);
    let worst = 0;
    let peak = 0;
    for (let k = 0; k < n * n; k++) {
      worst = Math.max(
        worst,
        Math.abs(lattice.ux[k] - s * reference.ux[k]),
        Math.abs(lattice.uy[k] - s * reference.uy[k])
      );
      peak = Math.max(peak, Math.abs(s * reference.ux[k]));
    }
    return worst / peak;
  };

  test("a decaying vortex carries on as it would have, at half the speed", () => {
    const rescaled = error((lattice) => lattice.rescale(s, tauNew));
    // What a restart that kept the flow but not its stress would give.
    const fromEquilibrium = error((lattice) => {
      const ux = Float64Array.from(lattice.ux);
      const uy = Float64Array.from(lattice.uy);
      const dr = Float64Array.from(lattice.deltaRho);
      lattice.tau = tauNew;
      lattice.initialize((x, y) => ({
        deltaRho: s * s * dr[y * n + x],
        ux: s * ux[y * n + x],
        uy: s * uy[y * n + x],
      }));
    });
    // Measured: 0.08% against 0.31%.
    expect(rescaled).toBeLessThan(0.002);
    expect(rescaled).toBeLessThan(fromEquilibrium / 2);
  });
});
