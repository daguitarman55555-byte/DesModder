# Research brief for GPT Work: from "most PDEs" to "any PDE", cheaper implicit curves, and a per-row edit menu

Repository: `daguitarman55555-byte/DesModder`, branch `feature/vector-tools-foundation`, pinned at `797be2cc`.

The plugin is ODE Fields, in `src/plugins/ode-fields/`. Rafael typed rows such as `\frac{∂u}{∂t}=∇^{2}u` into the ordinary Desmos expression list, and the plugin solves and draws them.

Don't edit production files. Prototypes go on a scratch branch or in a zip. Every timing must name its hardware, browser and build (`npm run build` is the Chrome MV3 build).

## Rafael's words (2026-12-05)

> "can you also make sure that we solve more types of pdes other than heat equations, i want any equation, we should also figure out a way to graph a single solution on implicit des so that curve rendering is cheaper"

> "prototype an edit menu for each expression field so you can click a little pencil button to edit more details about it like bounds and color gradients and such"

## What exists now (read these before proposing anything)

| File                                | What it does                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                         |
| ----------------------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `pde.ts`                            | `readEvolution` reads any PDE in one unknown that is linear in its highest time derivative. On a line it handles up to u_xxxx; in x and y it handles up to second order. With no t it reads a steady equation. `extendRun` is a method of lines: central differences, two ghost points per edge, explicit RK4. The step is set by probing ∂F/∂u and each ∂F/∂u_x… and is limited to 2.4/λ. `relax` solves steady equations by nonlinear SOR. Ends can hold a value, a slope, nothing (open) or be joined (periodic). |
| `characteristics.ts`                | First-order quasilinear equations along characteristics, with shock (fold) detection. It is tried before the grid.                                                                                                                                                                                                                                                                                                                                                                                                   |
| `pde.unit.test.ts`                  | Exact-solution checks: heat, wave, insulated ends, beam (4th order), u_t = −u_xxx with joined ends, u_t + u_x² = 0, heat in the plane, and Laplace (x² − y²).                                                                                                                                                                                                                                                                                                                                                        |
| `equation.ts`                       | Compiles an ODE row. `sample` is the root search for the highest derivative (128 brackets plus bisection for non-polynomial equations). The new `follow`/`side` do Newton continuation that stays on one branch, using the sign of ∂F/∂y⁽ⁿ⁾.                                                                                                                                                                                                                                                                         |
| `index.ts`                          | Scanning rows, views (chips under a row), drawing on the 2D canvas, `tracesFor` (curve tracing), and `draw3D`.                                                                                                                                                                                                                                                                                                                                                                                                       |
| `view3d.ts`, `desmos3d.ts`          | Desmos /3d rows: banded surfaces, tubes and arrows.                                                                                                                                                                                                                                                                                                                                                                                                                                                                  |
| `docs/mockups/ode-3d/ode-live*.cjs` | Puppeteer live checks on desmos.com and /3d.                                                                                                                                                                                                                                                                                                                                                                                                                                                                         |

### Known limits, each refused with a message today

1. Systems of PDEs, with two unknowns (reaction–diffusion pairs, Navier–Stokes in ψ–ω form, Maxwell in 1D).
2. Mixed time–space derivatives such as u_xt (Sobolev equations, and BBM: u_t + u_x + uu_x − u_xxt = 0).
3. Three space variables (x, y, z), and the plane beyond second order (the biharmonic Δ²u, and Kuramoto–Sivashinsky in 2D).
4. Time derivatives past u_tt, and equations that are not linear in their top time derivative.
5. Stiffness. A fourth-order equation on 41 points takes about 10⁵ RK4 steps to reach t = 1; the beam test took 5 s to reach t = 0.5. Explicit stepping caps the grid.
6. Nonlinear first-order equations on the grid, such as u_t + u_x² = 0. Central differences smear or oscillate at kinks, so shocks need upwinding.
7. Edges with no row are taken as zero slope. That reflects waves back instead of letting them leave the screen.
8. Domains other than rectangles: discs, and regions given by an inequality row.
9. Implicit ODEs. Tracing (y′)³ + xy′ − y = sin(xy′) from y(0) = 1 stops near x ≈ −1.43, where y → 0 and the step shrinks to nothing. Newton continuation already halved the cost there (890 full searches instead of 2852, 65 ms instead of 122). The left half still hits the time limit rather than being identified as a singular point.

## Questions to answer, with evidence

### A. What "any PDE" should mean, as a ranked plan

1. **Coverage matrix.** One table. Each row is a PDE class or a named equation, at least 40 of them:

   - heat, wave, Schrödinger (complex u), KdV, mKdV, BBM, Burgers (viscous and inviscid);
   - Fisher–KPP, Allen–Cahn, Cahn–Hilliard, Kuramoto–Sivashinsky, Swift–Hohenberg;
   - sine-Gordon, Klein–Gordon, the telegraph equation, Euler–Bernoulli and Timoshenko beams;
   - Laplace, Poisson, Helmholtz, the biharmonic equation, Monge–Ampère;
   - Hamilton–Jacobi, the eikonal equation, porous medium, p-Laplacian;
   - Black–Scholes, Fokker–Planck, advection–diffusion with variable coefficients;
   - Gray–Scott and FitzHugh–Nagumo (systems), shallow water (a system).

   Columns:

   - solved now? (run `pde.unit.test.ts`-style checks yourself, and say which);
   - the method that would solve it;
   - Desmos-drawable form;
   - the size of the change in `pde.ts`.

2. **Method choices, as trade-offs for Rafael.** Present each as a measured table:

   - IMEX or exponential integrators (ETDRK4), against implicit Crank–Nicolson with a banded or sparse solver, against keeping explicit RK4 for stiff high orders;
   - spectral (FFT) for periodic ends, against finite differences;
   - WENO or upwind schemes for first-order nonlinear terms.

   Prototype the two you'd shortlist. For the beam (u_tt = −u_xxxx, [0, π], pinned) and KdV (2 sech² soliton, [−10, 10], joined), measure the wall-clock to t = 1 and the error against the exact solution. Don't recommend one silently.

3. **Systems.** What the reading and data-row syntax should be for two unknowns (u and v in two rows). Should both be grouped in a Desmos folder, or linked by sharing variables? Show it on Gray–Scott in the plane.
4. **Mixed derivatives and u_xt.** The standard reformulation, such as solving (1 − ∂ₓ²)u_t = … with a banded solve each step, and how it fits the slot design of `F(slots)`.
5. **Open edges.** Absorbing or radiating boundaries, such as one-way-wave conditions or a sponge layer, so that "no row given" means "the wave leaves". Check this against the wave test.
6. **Non-rectangular domains.** Masking a rectangular grid with an inequality row, using embedded or ghost-fluid edges. What accuracy is lost.
7. **3D space.** Is u(x, y, z, t) worth drawing in Desmos /3d (isosurfaces, slices)? Within the 10,000-entry list limit, what grid fits?

### B. Implicit ODEs: cheaper single curves

1. Pseudo-arclength continuation, treating F(x, y, p) = 0 together with dy/dx = p as a curve in (x, y, p). Can it go through folds and vertical tangents instead of stopping? Prototype it on the equation above and on Clairaut's equation, y = xp + p², whose singular solution is the envelope.
2. Classify the point where tracing stops (singular point, cusp, branch merger) so the row can say so, instead of "time limit".
3. Pick the starting branch when y(c) has several slopes. How should the row let you choose which one?
4. A budget model: evaluations per pixel of curve, with Newton against the bracket search. When does the field become cheaper than the curve?

### C. The per-row edit menu (the pencil)

Claude has built an interactive mock-up at `docs/mockups/edit-menu/index.html`, to judge before anything is built. Answer these:

1. **Hosting it.** Where does a per-row popover belong in Desmos's DOM? Look at how DesModder's own plugins add row UI: `RowStatus.tsx` here, and other plugins' expression-row hooks. Does Desmos's own colour/style menu (the long-press on the row's icon) expose a hook we can extend, or must the pencil be ours?
2. **Saving it.** Per-row settings must survive save and reload. Can they ride in the graph state, for example as hidden helper rows or in DesModder's own stored state? What happens on desmos.com when the extension is off? Evidence from a saved graph JSON, please.
3. **What belongs in it**, for each row kind:

   - first-order ODE: spacing, marks, slope limit, curve-only;
   - order 2: phase plane;
   - PDE: domain, grid points, t range, colour scale;
   - 3D: surface bands.

   Compare it against the plugin's global settings in `config.ts`. Which become per-row overrides, and which stay global?

4. **Colour gradients.** Which perceptual scales should be offered (cool–warm as now, viridis, a diverging scale centred on 0, a single hue)? Should the user be able to pin min/max or keep them automatic? How should the same scale show on /3d with banded surfaces, where each band is a separate row?
5. **Accessibility.** Keyboard reach, and contrast on Desmos's dark mode.

## What to deliver

- The coverage matrix and the method trade-off tables, as markdown.
- Prototype code as a zip or on a scratch branch, with its measurements.
- A ranked list of what to build next, each item with its expected cost and a test that would prove it.
- Mark anything you didn't run as unverified.
