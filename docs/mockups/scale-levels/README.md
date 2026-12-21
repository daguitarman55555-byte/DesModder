# Mock-up: scale levels

Rafael, 2026-12-21: zoom out with an animation to space systems, or in to micro and then quantum systems. Systems at different levels must not interfere unless that is mathematically valid. His picks: animated jumps through powers of ten, effective coupling only, and this mock-up first.

Second round, the same day: zoom the way successful games do; atoms with a visible nucleus, electrons and reactions; every environment variable adjustable; small charged particles flowing in E and B fields; as accurate as possible; videos and images for his phone.

Open `index.html` from the mock-up server (`/scale-levels/`). Scroll, pinch or drag the rail to zoom, or pick a level. `record-tour.cjs` records the zoom as MP4 videos (see its header).

## How the zoom follows the games

- **One continuous log zoom on a rail**, as in [The Scale of the Universe](https://en.wikipedia.org/wiki/The_Scale_of_the_Universe) and Kurzgesagt's _Universe in a Nutshell_. Letting go settles on the nearest level, the way the Eames film _Powers of Ten_ settles on its landmarks.
- **Floating origin**, as in Kerbal Space Program: each level draws in its own coordinates centred on its focus, so 10⁹ m and 10⁻¹⁴ m never share one float.
- **Level of detail by apparent size**: a level fades in when its picture is a sensible size on screen and fades out when it is not. Between levels, landmarks pass by ("a hair's width", "a virus").
- **Time follows scale**, as in Universe Sandbox: each level has its own clock, shown bottom right.
- **"On rails" off screen** (KSP): a level out of view does not step.

## Levels

| Level             | System                                                                   | Checked against                                                                                          | Environment you can change                                                    |
| ----------------- | ------------------------------------------------------------------------ | -------------------------------------------------------------------------------------------------------- | ----------------------------------------------------------------------------- |
| Space, 10⁹ m      | Earth and Moon, Newtonian two-body, velocity Verlet                      | Kepler's period (7 digits); \|ΔE/E\| ~10⁻¹⁰, \|ΔL/L\| ~10⁻¹⁴                                             | Earth's mass, launch speed, time warp                                         |
| Human, 1 m        | pendulum, in vacuum or a fluid with drag, buoyancy and added mass        | vacuum: exact AGM period, 13 digits; fluid: energy balance ΔE + W ~10⁻¹⁰ J                               | g (or linked from space), fluid density and viscosity, length, angle, bob     |
| Beam, 10⁻¹ m      | ions in E and B: a mass spectrometer, relativistic                       | B only: exact gyration + bisection, landing to 15–16 digits; Wien filter: ²⁰Ne flies straight to 10⁻¹⁵ m | ion set, voltage, B, Eₓ, E_y, spread; Wien filter and no-field buttons        |
| Cells, 10⁻⁵ m     | 400 beads in a fluid: Brownian motion, sinking, electrophoresis          | Stokes–Einstein D within the ±7% sampling spread; drift v = F/γ                                          | T, η, bead radius, density, charge, E                                         |
| Molecules, 10⁻⁸ m | 64 Lennard-Jones atoms (Ne, Ar, Kr, Xe), 2D, periodic                    | energy drift; virial pressure against the ideal gas                                                      | gas, T, density, thermostat                                                   |
| Atom, 10⁻⁹ m      | a nucleus and one electron: exact hydrogen-like orbitals, superpositions | H 2p → 1s: 121.568 nm and A = 6.2649×10⁸ s⁻¹ (textbook)                                                  | Z (one-electron ions up to Kr³⁵⁺), state, superposition; emit, absorb, ionise |
| Bond, 10⁻¹⁰ m     | the bond as a quantum oscillator (H₂, HCl, CO)                           | Yoshida 4th-order split step: ⟨H⟩ to 10⁻¹⁰, norm to 10⁻¹³, ⟨x⟩ to 9 digits over 10 vibrations            | molecule, eigenstate or coherent state, displacement                          |
| Nucleus, 10⁻¹⁴ m  | protons and neutrons at true size; α and β⁻ decay, D–T fusion            | Q values from AME2020 masses; relativistic two-body shares; a 10⁵-nucleus sample against 2^(−t/T½)       | nuclide (³H, ¹⁴C, ⁶⁰Co, ²¹⁰Po, ²³⁸U, D+T); watch a decay                      |

The rule between levels: each level runs its own equations. A level passes on only a quantity that an average or a limit proves valid, and the panel states the condition. The quantities are g, η, T, P, a bond's k, and a nucleus's Z and mass. Nothing else crosses.

Honest limits, also stated in the panels:

- Atoms with more than one electron have no exact solution. The real build would solve them numerically (Hartree–Fock) and say so.
- Fine structure, the Lamb shift and the nucleus's size are left out of the atom (about 10⁻⁵ relative).
- Sphere drag in a fluid is an empirical fit, good to about 5%.

## Not decided yet

- How the real build ties levels into the mechanics builder: one panel with a level switch, or separate tabs.
- Whether passed values update live. For example, heating the molecule level would change the gas piston in the builder.
- Further levels recommended: galaxy (rotation curves), relativistic bodies, a nuclear reactor or star core.
