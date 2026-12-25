# Mechanics builder: what to do next, and why

Research of 24 December 2026. Each number says where it comes from: **measured** here on the builder's own
code, or **read** on the web. The measurements were made while other work ran on the same computer, so read
them as ratios and not as records; they must be repeated alone before anything is claimed.

## 1. Speed: which work can take nanoseconds

One RK4 step works the accelerations out four times. "Now" is the generated JavaScript in `program.ts`. The
prototype takes the same derived equations, puts the fixed numbers in, shares every sine and product, writes
the elimination out as straight-line code and turns all of it into WebAssembly on the spot.

| Machine (measured) | One acceleration now | Prototype | One RK4 step now | Prototype | Gain |
| ------------------ | -------------------: | --------: | ---------------: | --------: | ---: |
| Pendulum           |                91 ns |     33 ns |           825 ns |    133 ns |   6x |
| Double pendulum    |               275 ns |     58 ns |         1 868 ns |    202 ns |   9x |
| Chain of 4 rods    |               764 ns |    123 ns |         4 030 ns |    527 ns |   8x |
| Chain of 8 rods    |             3 129 ns |    394 ns |        13 837 ns |  1 621 ns | 8.5x |

After one simulated second the two agree to between 0 and 1.3e-15, so the accuracy is kept. The prototype's
step leaves out the energy book-keeping that today's step also does, so part of the gain is work not done.

**The exam cart is not in the table on purpose.** The prototype has no magnets or contacts yet, so its answer
for the cart is wrong by 8 % and its time means nothing. What the profile of the real cart says (measured,
about 98 µs a step with contacts on):

| Part of the step                      | Share |
| ------------------------------------- | ----: |
| Solving the 19 by 19 matrix           |  40 % |
| The generated equations               |  37 % |
| Contacts, magnets, energies, the rest |  23 % |

If the first two cost nothing at all, the step would still be only about 4 times faster. To go further,
the last quarter has to move as well.

What this means:

- Nanoseconds are real for the acceleration of small machines, and for a whole step of a pendulum.
- A big machine stays in microseconds. Published hand-tuned robot code is in that range too.
- Desmos.com sends no content security policy (looked at on this day), so making WebAssembly while the page
  runs is allowed there today. It could change; the JavaScript version must stay as the fallback.

In this order:

1. **Fixed elimination.** The pattern of zeros never changes for a machine, so write the elimination out once.
2. **Fixed numbers folded, sines shared.** Plain JavaScript already gains 3 to 10 times on one acceleration.
   Changing a slider then has to rebuild the code (about 2 to 30 ms for the chains) or keep the number as an input.
3. **WebAssembly for the whole step**, so the crossing from JavaScript is paid once per frame.
4. **Machines that do not touch are stepped apart**, two at a time with SIMD, later in workers.
5. **Circuits**: today a dense elimination for each island. Circuit simulators order the matrix once and then
   only redo the numbers. The gain here has not been measured.

Not advised for the exact engine: the graphics card. WebGPU has no 64-bit numbers, and one project reports
that the usual way of imitating them failed its accuracy test in Chrome. It suits particles, water and looks.

## 2. Desmos equations that act on the world

- **Reading them.** The public Desmos API has `HelperExpression` with `numericValue` and `listValue`, so a
  user's `f` can be read at a whole list of points. That gives samples. Contact needs exact slopes, so the
  builder should also read the formula itself, as `formula.js` does, and use Desmos's numbers as the check.
- **Ground and walls.** For a ball: the closest point of the curve, by a guarded Newton iteration with several
  starts, so that a ball in a narrow valley touches in two places. The curve's radius of bending,
  (1 + f'²)^(3/2) / |f''|, tells when a ball is too big for a valley. For moving ground, `f(x, t)`, the speed
  of the surface enters friction and bounce.
- **Fast things** need a sweep, or a bounded advance, so that nothing passes through. Interval methods give a
  guarantee and are slower.
- **Anything else in the world**: one menu beside an equation. Drawn only, ground or wall, force, driven
  motion, a rate of change, the value of a setting. A rate of change adds one unknown to the system.

## 3. Realistic mode

- Poly Haven and ambientCG give their materials away under CC0, which allows putting them in the extension.
- Their files are large (up to 8K). A builder with 100+ materials should **make its textures by formula**
  (grain, brushing, rust, bubbles) and ship at most a few small pictures.
- The normal-map method lights a flat picture as if it had relief. It needs one WebGL layer under the ink.
- The ink drawing stays as its own mode. Colour and shine should come from the material's own data.
- **Tried:** `mockups/realistic-mode` draws 13 materials by formula, in ink or lit. 211 things ran at 60
  pictures a second on this laptop's built-in graphics. It does not touch the builder.

## 4. Going to 3D

- `src/field-rendering/camera3d.ts` already follows the camera of Desmos 3D and lands within 0.1 to 0.7 px RMS
  of what Desmos draws. It reads private fields, because the public 3D page documents no such thing.
- The Lagrangian method carries over to 3D for hinges and sliders. A free body needs a quaternion and Euler's
  equations; three angles fail at some positions.
- For heaps of loose things: Rapier (WebAssembly with SIMD, deterministic), Jolt (soft bodies too), Box3D
  (released mid-2026, MIT, still 0.1). MuJoCo has official WebAssembly bindings and works in joint
  coordinates as we do, so it is the best **referee** for our 3D answers.
- Order: free body, hinge and ball joint; checked against MuJoCo and known tops; then contacts; then drawing.
- **Tried:** `mockups/mechanics-3d` has hinges, ball joints and free bodies, and no contacts yet. Its check has
  ten tests: the flips of a thrown handle against Jacobi's formula, a steady top against theory, and the flat
  builder's double pendulum, which it repeats to 1.4e-14. The page also derives its equations
  with letters, to copy, using the flat builder's own algebra; `check-derive.mjs` finds the same accelerations
  both ways in nine kinds of scene. A step with 8 speeds takes about 130 µs (measured under load), so it needs section 1 as well.

## 5. Menus

- In one study, showing all commands flat, each always in its own place, was 25 % faster than a ribbon for
  people who knew the commands. Never move or reorder the shelf by use.
- Icons without words are hard for beginners, according to an expert review of a CAD program. Keep the words.
- Search helps, and is not a replacement for good order. Good evidence on ribbon against search was not found.

## 6. Questions for Rafael

1. A fast core that must rebuild when a slider moves, or a slightly slower one that never has to?
2. Realistic mode: textures made by formula only, or also a few CC0 photographs (a bigger download)?
3. 3D: **decided on 24 December 2026: our own derived equations first.** Heaps of loose things come later.

## 7. Nothing by itself: what still does not act on what

Five bug hunts built large contraptions and asked of each pair of things: does either feel the other? Most
pairs that did nothing act now. Balls roll, and meet bars, soft blocks, slopes, floors and tubs. Everything
floats, sinks and is blown along. Coils act on coils, magnets and iron. Fields, light, pressure and heat go
through the wall of the vacuum chamber. On the levels, molecules, atoms and nuclei of different engines push
on each other.

What is left, the most useful first. The costs are estimates.

| What does nothing yet                | How to couple it                                                                            | Cost a frame               | A test with a known answer |
| ------------------------------------ | ------------------------------------------------------------------------------------------- | -------------------------- | -------------------------- |
| hot water in pipes and tanks         | $\rho c V\,\dot T=\sum\dot m c\,(T_{in}-T)$, upwind, one temperature for each joint         | < 0.1 ms                   | the sum of the enthalpies  |
| a ball's own temperature             | $mc\,\dot T=hA(T_f-T)+$ light, and latent heat for ice                                      | < 0.1 ms                   | ice in a tub               |
| a ball on a gear                     | the gear as a round solid whose angle is the rolling coordinate                             | one distance for each ball | angular momentum           |
| the wind behind a windmill or a ball | the drag, taken from the room's air                                                         | 0.1 ms                     | the wake's speed, $1-2a$   |
| plain wires                          | $d\vec B=\frac{\mu_0 I}{4\pi}\frac{d\vec l\times\hat r}{r^2}$, $\vec F=I\vec l\times\vec B$ | pieces × bodies            | two parallel wires         |
| an iron core that joins two coils    | $L$ and $M$ from where the iron is and how full it is                                       | small                      | $V_2/V_1=N_2/N_1$          |
| a motor's shaft on a robot's joint   | one shared angle in the robot's solver                                                      | none                       | power in = work + heat     |
| a blast under water                  | stiffened gas in the wave solver                                                            | twice a blast now          | Cole's pressure law        |
| what stands in a flow tunnel         | lattice Boltzmann with moving walls                                                         | 1 ms, in its worker        | momentum lost = gained     |

Two things are still worlds of their own, and need a larger step:

- **The vacuum chamber.** Its walls would become ordinary solid parts. Any closed space would have a pressure,
  $V\dot P=-S(P-P_p)+C(P_{out}-P)$, so a vacuum is only a place where $P$ is low. A 1 keV electron crosses
  0.4 m in 21 ns, so for everything else the beam is a steady line: its path is traced once a frame, and it
  brings current, heat and force by $I\,dt$. Traps and pulses keep a slow clock, shown on the part.
- **The cold gas at Micro.** One grid for the whole place would hold $T$, $p$, $\vec E$, $\vec B$, light and flow.
  Each engine reads it and gives back heat, charge and momentum. Cold and vacuum are then what the grid says
  at a spot, and a magnet or a tweezer beside the gas acts on it by itself.

## What is weak in this research

No fair 2026 comparison of 3D engines was found, no survey of what teachers ask for, and no measurement of
WebAssembly SIMD for physics like ours. The drawing cost of a frame has not been measured in this round.

## Sources

- WebAssembly and SIMD: <https://godotengine.org/article/upcoming-serious-web-performance-boost/>,
  <https://box2d.org/posts/2024/08/simd-matters/>
- Generated robot dynamics: <https://arxiv.org/pdf/1709.03799>,
  <https://ferrolho.github.io/ModernRoboticsBook.jl/dev/man/benchmarks>
- Circuits: <https://arxiv.org/html/2411.14082v2>
- 64-bit numbers on the graphics card: <https://github.com/gpuweb/gpuweb/issues/2805>,
  <https://github.com/tsotchke/eshkol/pull/715>,
  <https://luma.gl/docs/api-guide/shaders/gpu-floating-point-precision>
- Desmos: <https://www.desmos.com/api/v1.11/docs/index.html>, <https://www.desmos.com/api/3d>
- Contact with curves: <https://www.gg.caltech.edu/papers/collideabstract.html>,
  <https://www.staff.uni-mainz.de/schoemer/publications/WSCG01.pdf>,
  <https://nbviewer.jupyter.org/urls/www.numfys.net/media/notebooks/rollercoaster.ipynb>
- Materials: <https://polyhaven.com/license>, <https://ambientcg.com>,
  <https://github.com/mattdesl/lwjgl-basics/wiki/shaderlesson6>
- 3D engines: <https://box2d.org>, <https://github.com/google-deepmind/mujoco>,
  <https://developer.playcanvas.com/user-manual/physics/ammo-alternatives/>,
  <https://gamefromscratch.com/box2d-enters-the-3rd-dimension-box3d-released/>
- Menus: <https://www.csse.canterbury.ac.nz/andrew.cockburn/papers/commandMap-finalCamera.pdf>,
  <https://lab.interface-design.co.uk/cad-software-ui-design-patterns-benchmarking-97cc7834ad02>
