/**
 * Five planar systems written as one slope, from GPT Work's renderer stress
 * set (2026-12-04), each with what is exactly known about it.
 *
 * Written as Desmos stores them: `\left(…\right)`, `x^{2}`, `\frac`.
 */
export interface GalleryField {
  name: string;
  slug: string;
  latex: string;
  /** Initial-value rows. */
  initial: string[];
  bounds: { left: number; right: number; bottom: number; top: number };
  /** The planar system (ẋ, ẏ) whose slope ẏ/ẋ the row is. */
  system: (x: number, y: number) => [number, number];
  /** A quantity constant along some or all trajectories, when one is known. */
  invariant?: (x: number, y: number) => number;
}

const r2 = (x: number, y: number) => x * x + y * y;

export const GALLERY: GalleryField[] = [
  {
    // A = 1 − G with G = x⁴ + y⁴ − (3/2)x²y², and (P, Q) = ∇G. The field is
    // A∇G plus ∇G turned a quarter, so on G = 1 it runs along the level set.
    name: "four-leaf clover limit cycle",
    slug: "clover",
    latex: String.raw`y'=\frac{x\left(4x^{2}-3y^{2}\right)+\left(1-x^{4}-y^{4}+1.5x^{2}y^{2}\right)y\left(4y^{2}-3x^{2}\right)}{\left(1-x^{4}-y^{4}+1.5x^{2}y^{2}\right)x\left(4x^{2}-3y^{2}\right)-y\left(4y^{2}-3x^{2}\right)}`,
    initial: [
      String.raw`y\left(1\right)=0`,
      String.raw`y\left(0.3\right)=0`,
      String.raw`y\left(1.4\right)=0.6`,
    ],
    bounds: { left: -2.2, right: 2.2, bottom: -1.8, top: 1.8 },
    system: (x, y) => {
      const A = 1 - x ** 4 - y ** 4 + 1.5 * x * x * y * y;
      const P = x * (4 * x * x - 3 * y * y);
      const Q = y * (4 * y * y - 3 * x * x);
      return [A * P - Q, P + A * Q];
    },
    invariant: (x, y) => x ** 4 + y ** 4 - 1.5 * x * x * y * y,
  },
  {
    // F = (r²−1)(r²−4)(r²−9) vanishes on r = 1, 2, 3, where the field is the
    // pure rotation (−20y, 20x).
    name: "triple-ring vortex",
    slug: "rings",
    latex: String.raw`y'=\frac{20x-y\left(x^{2}+y^{2}-1\right)\left(x^{2}+y^{2}-4\right)\left(x^{2}+y^{2}-9\right)}{-20y-x\left(x^{2}+y^{2}-1\right)\left(x^{2}+y^{2}-4\right)\left(x^{2}+y^{2}-9\right)}`,
    initial: [
      String.raw`y\left(1\right)=0`,
      String.raw`y\left(2\right)=0`,
      String.raw`y\left(3\right)=0`,
      String.raw`y\left(1.5\right)=0`,
      String.raw`y\left(2.5\right)=0`,
    ],
    bounds: { left: -4.5, right: 4.5, bottom: -3.7, top: 3.7 },
    system: (x, y) => {
      const F = (r2(x, y) - 1) * (r2(x, y) - 4) * (r2(x, y) - 9);
      return [-20 * y - x * F, 20 * x - y * F];
    },
    invariant: r2,
  },
  {
    // H = sin x · sin(y − ½ sin x) is conserved: every trajectory is a
    // contour of H.
    name: "sinusoidal vortex lattice",
    slug: "lattice",
    latex: String.raw`y'=\frac{1}{2}\cos\left(x\right)-\frac{\cos\left(x\right)\sin\left(y-\frac{1}{2}\sin\left(x\right)\right)}{\sin\left(x\right)\cos\left(y-\frac{1}{2}\sin\left(x\right)\right)}`,
    initial: [
      String.raw`y\left(1.5\right)=1`,
      String.raw`y\left(1.5\right)=2.5`,
      String.raw`y\left(-1.5\right)=0.8`,
      String.raw`y\left(4.5\right)=-1`,
    ],
    bounds: { left: -6.5, right: 6.5, bottom: -5.3, top: 5.3 },
    // ẋ ∝ sin x cos u, ẏ ∝ ½cos x · sin x cos u − cos x sin u, u = y − ½sin x.
    system: (x, y) => {
      const u = y - 0.5 * Math.sin(x);
      const dx = Math.sin(x) * Math.cos(u);
      return [dx, 0.5 * Math.cos(x) * dx - Math.cos(x) * Math.sin(u)];
    },
    invariant: (x, y) => Math.sin(x) * Math.sin(y - 0.5 * Math.sin(x)),
  },
  {
    // dz/dt = z² + 1 with z = x + iy: ẋ = x² − y² + 1, ẏ = 2xy. The orbits
    // are the circles x² + (y − C)² = C² − 1, plus the line y = 0.
    name: "circular vortex dipole",
    slug: "dipole",
    latex: String.raw`y'=\frac{2xy}{1+x^{2}-y^{2}}`,
    initial: [
      String.raw`y\left(0\right)=2`,
      String.raw`y\left(0\right)=3`,
      String.raw`y\left(0\right)=-1.5`,
      String.raw`y\left(0\right)=0`,
    ],
    bounds: { left: -4, right: 4, bottom: -3.3, top: 3.3 },
    system: (x, y) => [1 + x * x - y * y, 2 * x * y],
    // (x² + y² + 1)/y = 2C on each circle.
    invariant: (x, y) => (x * x + y * y + 1) / y,
  },
  {
    name: "quadruple spiral attractor",
    slug: "quadruple",
    latex: String.raw`y'=\frac{x\left(x^{2}-1\right)-y\left(y^{2}-1\right)}{-x\left(x^{2}-1\right)-y\left(y^{2}-1\right)}`,
    initial: [
      String.raw`y\left(0.2\right)=0.1`,
      String.raw`y\left(-0.3\right)=0.2`,
      String.raw`y\left(1.6\right)=0.4`,
      String.raw`y\left(-1.2\right)=-1.5`,
    ],
    bounds: { left: -2.2, right: 2.2, bottom: -1.8, top: 1.8 },
    system: (x, y) => [
      -x * (x * x - 1) - y * (y * y - 1),
      x * (x * x - 1) - y * (y * y - 1),
    ],
  },
];
