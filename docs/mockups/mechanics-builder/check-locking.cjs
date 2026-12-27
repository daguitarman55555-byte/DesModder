// One law for all that is solid in a magnetic field, against answers that are known without it.
//   node docs/mockups/mechanics-builder/check-locking.cjs
const { Thing, between, MU0 } = require("./locking-core.js");
let ok = 0,
  bad = 0;
const is = (name, x, want, tol) => {
  const right = Math.abs(x - want) <= tol * Math.max(Math.abs(want), 1e-12);
  right ? ok++ : bad++;
  console.log(right ? "ok " : "BAD", `${name}: ${x}, answer ${want}`);
};
const cube = between(0, 0, 0, 1, 1, 1);
is("a cube in its own field, N", cube[0], 1 / 3, 1e-9);
const n = between(1, 0, 0, 1, 1, 1);
is(
  "  and beside another: the three add up to nought",
  n[0] + n[1] + n[2] + 1,
  1,
  1e-9
);
const far = between(8.9, 3, 2, 1, 1, 1),
  r = Math.hypot(8.9, 3, 2);
is("  far off, a dipole's", far[0], (1 - (3 * 8.9 ** 2) / r ** 2) / (4 * Math.PI * r ** 3), 0.01); // prettier-ignore
const flat = between(0, 0, 0, 1, 0.01, 1);
is("a thin plate, N across it", flat[1], 0.9694, 0.01);

// a magnet over a wide flat superconductor that lets no field in: its mirror image
const m = 1e3,
  image = (h, k = 1) => (k * 3 * MU0 * m * m) / (32 * Math.PI * h ** 4); // upright; half of it lying down
const slab = new Thing({ w: 4, h: 0.5, d: 4 }, "super", { many: 220 });
slab.place(0, -0.25, 0);
const over = (T, x, h, mx, my) => {
  T.feel([[x, h, mx, my]]).respond(1 / 60);
  return T.push(x, h, mx, my);
};
const up = over(slab, 0, 0.5, 0, m);
is("a magnet over a superconductor, its image pushes with, N", up[1], image(0.5), 0.15); // prettier-ignore
is(
  "  lying down, half as much",
  over(slab, 0, 0.5, m, 0)[1],
  image(0.5) / 2,
  0.2
);
is("  nothing sideways", over(slab, 0, 0.5, 0, m)[0] / up[1] + 1, 1, 1e-6);

// a ball: −3V/2μ₀ B
const ball = new Thing({ r: 0.1 }, "super", { many: 110 }),
  B = 0.01;
ball.feel([], () => [0, B]).respond(0);
const got = ball.dipoles().reduce((s, d) => s + 2 * d[3], 0);
is("a superconducting ball in an even field, A·m²", got, (-1.5 * ((4 / 3) * Math.PI * 1e-3) * B) / MU0, 0.05); // prettier-ignore

// field-cooled: nothing until it is moved, then back to where it was, above and below, and sideways
slab.feel([[0, 0.5, 0, m]]).freeze(true);
is(
  "cooled with the magnet over it: no push there",
  over(slab, 0, 0.5, 0, m)[1] / up[1] + 1,
  1,
  1e-9
);
const higher = over(slab, 0, 0.55, 0, m)[1],
  lower = over(slab, 0, 0.45, 0, m)[1],
  side = over(slab, 0.05, 0.5, 0, m)[0];
is("  moved up it is pulled down", Math.sign(higher), -1, 0);
is("  moved down it is pushed up", Math.sign(lower), 1, 0);
is("  moved sideways it is pulled back", Math.sign(side), -1, 0);
// the frozen image (Kordyuk 1998): stiffness from the two images
const force = (h, h0) => {
  const F = (d) => (6 * MU0 * m * m) / (4 * Math.PI * d ** 4);
  return F(2 * h) - F(h + h0);
};
is("  as two images say, up", higher, force(0.55, 0.5), 0.25);
is("  as two images say, down", lower, force(0.45, 0.5), 0.25);

// the pull and the push are one: what the slab feels is what its energy says
const E = (h) => {
  slab.freeze(false);
  slab.feel([[0.1, h, 0.3 * m, m]]).respond(0);
  let e = 0;
  for (let i = 0; i < slab.M.length; i++)
    e -= (MU0 / 2) * slab.V * slab.M[i] * slab.H[i];
  return e;
};
slab.freeze(false);
const now = over(slab, 0.1, 0.4, 0.3 * m, m)[1];
const d = 1e-4;
is("the push is the slope of the energy, N",
  now, -(E(0.4 + d) - E(0.4 - d)) / 2 / d, 1e-5); // prettier-ignore

// graphite: χ/2 of the image
const c = new Thing({ w: 4, h: 0.5, d: 4 }, "matter", {
  chi: -4.5e-4,
  many: 220,
});
c.place(0, -0.25, 0);
is(
  "graphite pushes by χ/2 of that",
  over(c, 0, 0.5, 0, m)[1],
  2.25e-4 * image(0.5),
  0.25
);
// iron pulls as an image of the other sign
const iron = new Thing({ w: 4, h: 0.5, d: 4 }, "matter", {
  chi: 4000,
  many: 220,
});
iron.place(0, -0.25, 0);
is(
  "iron pulls, nearly as its image",
  over(iron, 0, 0.5, 0, m)[1],
  -image(0.5),
  0.12
);

// a metal: a field that is switched on is first kept out like in a superconductor, then comes in
const cu = new Thing({ r: 0.1 }, "metal", { rho: 1.7e-8, many: 110 }),
  sum = () => cu.dipoles().reduce((s, q) => s + 2 * q[3], 0);
cu.feel([]).respond(0);
cu.feel([], () => [0, B]).respond(1 / 120);
const first = sum();
is("a copper ball at first keeps a field out", first, (-1.5 * ((4 / 3) * Math.PI * 1e-3) * B) / MU0, 0.2); // prettier-ignore
let t1 = 0, last = 0; // prettier-ignore
for (let i = 1; i <= 240; i++) {
  cu.respond(1 / 120);
  if (i === 120) t1 = sum();
  if (i === 180) last = sum();
}
// its slowest currents die as exp(−π² ρ t / μ₀ R²)
is("  then lets it in, 1/s", Math.log(t1 / last) / 0.5, (Math.PI ** 2 * 1.7e-8) / (MU0 * 0.01), 0.12); // prettier-ignore

// a magnet that flies over a thick metal plate is braked
const plate = new Thing({ w: 3, h: 0.6, d: 3 }, "metal", {
    rho: 1.7e-6,
    many: 220,
  }),
  v = 0.05,
  h = 0.4;
plate.place(0, -0.3, 0);
let F = [0, 0];
for (let i = 0; i < 240; i++) {
  const x = (i / 120 - 1) * v;
  plate.feel([[x, h, 0, m]]).respond(1 / 120);
  F = plate.push(x, h, 0, m);
}
// slow over a half space: F = μ₀² m² σ v / (128 π h³) for an upright dipole (Thess, Votyakov, Knaepen and Zikanov 2007)
is("a magnet over copper is held back, N", F[0], (-1 * MU0 ** 2 * m * m * v) / (128 * Math.PI * h ** 3 * 1.7e-6), 0.3); // prettier-ignore
const t0 = performance.now();
for (let i = 0; i < 20; i++) over(slab, 0, 0.5, 0, m);
console.log(
  `     one look at ${slab.G.n} cells takes ${((performance.now() - t0) / 20).toFixed(2)} ms`
);
console.log(`${ok} right, ${bad} wrong`);
process.exit(bad ? 1 : 0);
