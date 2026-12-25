# Mock-up: scale levels

Rafael, 2026-12-21: zoom out with an animation to space systems, or in to micro and then quantum systems. Systems at different levels must not interfere unless that is mathematically valid. His picks: animated jumps through powers of ten, effective coupling only, and this mock-up first.

Second round, the same day: zoom the way successful games do; atoms with a visible nucleus, electrons and reactions; every environment variable adjustable; small charged particles flowing in E and B fields; as accurate as possible; videos and images for his phone.

Open `index.html` from the mock-up server (`/scale-levels/`). Scroll, pinch or drag the rail to zoom, or pick a level. `record-tour.cjs` records the zoom as MP4 videos (see its header). `record-builds.cjs` records a system being built on each level, and the exam cart.

## How the zoom follows the games

- **One continuous log zoom on a rail**, as in [The Scale of the Universe](https://en.wikipedia.org/wiki/The_Scale_of_the_Universe) and Kurzgesagt's _Universe in a Nutshell_. Letting go settles on the nearest level, the way the Eames film _Powers of Ten_ settles on its landmarks.
- **Floating origin**, as in Kerbal Space Program: each level draws in its own coordinates centred on its focus, so 10⁹ m and 10⁻¹⁴ m never share one float.
- **Level of detail by apparent size**: a level fades in when its picture is a sensible size on screen and fades out when it is not. Between levels, landmarks pass by ("a hair's width", "a virus").
- **Time follows scale**, as in Universe Sandbox: each level has its own clock, shown bottom right.
- **"On rails" off screen** (KSP): a level out of view does not step.

## One place for each scale (2026-12-22)

Rafael: things of one size belong in one place, not in tabs beside each other. So there are five
places, and everything of a size stands together in its own:

| Place   | What can stand there together                                                  |
| ------- | ------------------------------------------------------------------------------ |
| Space   | stars, planets, holes, galaxies                                                |
| Human   | the builder; ion beams run in a vacuum chamber you put on the same plane       |
| Micro   | cells and beads in water, and a gas in a vacuum chamber                        |
| Atoms   | a crowd of molecules, atoms that bond, atoms and light, one particle on a line |
| Nucleus | nuclei, and the quarks inside a particle                                       |

`sandbox/join.js` puts the engines of one size on one plane with one camera. The engines keep their own
equations and clocks, because no single calculation does both; they act on each other where nature does
(water stops at the chamber's wall, the crowd bounces off a solved molecule), and a thing can be handed
from one to another ("Solve its electrons", "Let it join the crowd", "See its quarks").

**What acts on what (2026-12-25, `sandbox/cross.js`).** On the Atoms plane the crowd, solved molecules and
lit atoms push each other on the crowd's clock (Lennard-Jones with UFF sizes, and
$F=\frac{1}{4\pi\varepsilon_{0}}\frac{q_{1}q_{2}}{r^{2}}$ between charges); a solved molecule is moved whole and
is not turned. Charges beside the quantum line change its potential, and its cloud pulls back. On the Nucleus
plane every charge of the two engines pushes every other on one shared clock. On the Micro plane the chamber's
wall is as warm as the water, and the air left inside throws atoms out of the trap; beads and cold atoms do not
touch. What is put down on the Atoms plane comes in softly over 1 ps, so that it does not shoot its neighbours
away. The energy and momentum of all this are booked: `node sandbox/check-cross.cjs http://localhost:8765/`.

**Settings are not things (2026-12-22).** Very cold is a temperature, not a level or a part. A gas comes in
at the room's temperature and has a slider from 1000 K to under a billionth of a kelvin; below its critical
temperature it becomes one wave by itself. The same was done for every part that was really a setting: one
particle source (particle, energy), one foil (metal), one wall (its temperature, whether atoms stick), one
laser, lamp and electron gun (line, temperature, energy), one nuclear source, bead sizes, a hydrogen atom's
state, what a quantum wave starts as, and antimatter. The old keys still work in examples and files
(the end of `sandbox/more.js`).

Below, "level" means one engine.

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

## Build mode: your own systems on every level

Third round, 2026-12-21: Rafael chose a level switch in the builder, and asked that every level hold many different systems, built from 10–50+ things you place and that interact.

Each level panel now has **Watch the demo | Build here**. Build mode gives a palette of parts grouped by kind, examples, Clear, Pause, the environment, and the selected part's settings with Delete. Tap the view to place a part. Drag while placing to throw or aim it; an arrow shows the speed or energy. With no part chosen, tap to select and drag to move. Every example starts from the default settings. The sandboxes live in `sandbox/`, one file per level, on the API described in `sandbox/core.js`.

| Level           | Parts to place                                                                                                                                                                                     | Physics                                                                                                                                                             | Checked in the browser                                                                                                        |
| --------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ----------------------------------------------------------------------------------------------------------------------------- |
| Space (19)      | 6 stars from red dwarf to black hole, 5 planets and moons, Ceres, asteroid, comet, spacecraft with thrust; binary, debris ring, dust cloud, Trojans                                                | N-body, 4th-order Yoshida with a step set by the closest pair; merges keep mass and momentum (heat counted); Roche tearing                                          | energy balance 10⁻¹³ over 600 days with 94 bodies                                                                             |
| Beam (20)       | e, e⁺, p, α, μ and ion guns, a single charge, an electron cloud; B and E regions, Wien filter, quadrupole, cyclotron, Penning trap, fixed charge, dipole; screen, slit, wall, gold foil            | relativistic Boris velocity update in a kick–drift–kick step, halved toward sharp field edges; muon decay (Michel); Rutherford single scattering; space charge      | ²⁰Ne/²²Ne landing 31.430/35.404 mm vs exact 31.4287/35.4025 mm; Wien filter centre to 11 µm; foil 0.42% vs Rutherford's 0.50% |
| Cells (20)      | silica, plastic, amine, gold and magnetic beads, vesicle, virus, protein, E. coli, magnetotactic bacteria, red blood cell, yeast; tweezers, electrodes, flow, wall, post, sugar, heat spot, magnet | overdamped Langevin; Henry electrophoresis; DLVO sticking (stuck particles move as one); chemotaxis; magnetotaxis; thermophoresis                                   | D measured 428 vs Stokes–Einstein 429                                                                                         |
| Molecules (20)  | He, Ne, Ar, Kr, Xe, CH₄, N₂, O₂, water, decane, Na⁺, Cl⁻, NaCl, argon crystal; wall, hot and cold walls, divider with a hole, piston, sticky surface                                               | MD with Lennard-Jones and Coulomb between every pair, RATTLE bonds, Langevin walls; implicit water (εr = 78.4, friction from measured D)                            | energy drift 10⁻⁵–10⁻⁴ of KE; ion drift vs Nernst–Einstein: Na⁺ 0.046–0.049 vs 0.0516, Cl⁻ 0.071–0.078 vs 0.0786 nm/ps        |
| Atom (16)       | H, D, T, He⁺, Li²⁺, C⁵⁺, muonic H, positronium, bare proton, a row of 6 atoms; laser, hot lamp, electron gun, spectrometer; field plates, magnet                                                   | exact one-electron rates (E1 from radial integrals, 2s two-photon), drawn by Gillespie; laser, blackbody, collisions, field ionisation, Zeeman, re-absorption       | lines and lifetimes from the exact formulas                                                                                   |
| Bond (17)       | barrier, well, step, spring, Morse, spike, double well, soft-Coulomb atom, field, Kronig–Penney lattice, wall, absorber, detector; packet, ground, first, mixed states                             | 1D Schrödinger, split-step Fourier on 2048 points; absorbers count what leaves; eigenstates by Sturm bisection                                                      | total probability 1.0000000000; T measured against the exact packet-averaged T                                                |
| Nucleus (22)    | n, p, d, t, ³He, α, ⁶Li, ⁷Li, ⁹Be, ¹⁰B, ¹¹B, ¹²C, ¹⁴C, ¹⁴N, ¹⁶O, ²⁷Al, ⁶⁰Co, ¹⁹⁷Au, ²¹⁰Po, ²³⁵U, ²³⁸U; a particle source                                                                           | relativistic Coulomb between every pair; reactions on contact or by WKB tunnelling; neutrons by cross-section (1/v); α, β⁻, β⁺ decays; skip ahead to the next decay | Q from AME2020 masses: 17.589 (D+T), 173.280 (fission), 5.702, −1.192, 17.346, 2.790, 5.407 MeV; energy kept to ~10⁻⁴ MeV     |
| Gas (28)        | a gas (Rb, Na, He\* or dipolar Dy), a vortex either way, a dark soliton, a laser that repels or attracts, a sheet of light, two slits                                                              | Gross–Pitaevskii in a plane, split-step Fourier                                                                                                                     | see the ultracold section                                                                                                     |
| Chemistry (103) | every element from H to Lr; nothing about compounds is listed                                                                                                                                      | density functional theory (LSDA) on the atoms' own orbitals; the forces move the atoms                                                                              | see the chemistry section                                                                                                     |
| Quark (27)      | quarks, leptons, bosons and hadrons                                                                                                                                                                | a confining tube between colours; decays from the vertices and the conservation laws                                                                                | see the quark section                                                                                                         |

The human level is the mechanics builder itself (15 parts). In the builder, the level bar opens any other level over it and zooms there with the powers-of-ten animation. Zooming back to the human level, from the bar or inside the page, brings the builder back.

When a system is too heavy for real time, the clock slows and says so; the page does not stutter. Targets in a solid can be held in place on the nucleus level, because bare nuclei would otherwise fly off their neighbours. Two things can be dropped on one spot, and a wall can be drawn through matter (it removes what it cuts); neither breaks the numbers.

### More of everything

`sandbox/catalog.js` holds tables that each level merges into its own before it builds its
list: real bodies, ions, foils, beads, cells, gases, metals, nuclides, one-electron ions,
potentials. A new row runs on the equations the level already had. It also holds new kinds
of field, flow and light, each a small object with its formula, its knobs and its equation.
`sandbox/more.js` adds what is made of several parts (a whole Solar System, a block of
graphite, a molecule at its measured shape) and more examples.

| Level     | Parts | Examples |
| --------- | ----- | -------- |
| Space     | 86    | 25       |
| Beam      | 35    | 13       |
| Cells     | 62    | 14       |
| Cold gas  | 28    | 9        |
| Molecules | 81    | 16       |
| Chemistry | 163   | 12       |
| Atom      | 38    | 8        |
| Bond      | 37    | 13       |
| Nucleus   | 123   | 14       |
| Quark     | 65    | 9        |

Checked against published values: Io 1.769 days, Charon 6.388 days, the figure eight closes
on itself after one period, all 40 new decays' energies, ranges in matter within 4 % (α
particles in air 9 % short, where Bethe's formula stops being good), an undulator's swing
K/γ within 0.4 %, and the levels of a bouncing quantum ball, x⁴ and V-shaped wells.

The list of parts has a search box and groups that fold.

### Fields are drawn wherever they act

A field that pushes something must be visible (Rafael, 2026-12-21). Each level lists its fields in `fieldsOf()`, from the same expressions its physics uses, and `SB.drawFields` in `sandbox/core.js` draws them behind the parts. A checkbox turns them off.

- **Space**: gravity of every body, also in the demo.
- **Beam**: E of quadrupoles, fixed charges, the Penning trap, the cyclotron's alternating gap, and the beam's own charge when space charge is on; B out of or into the page.
- **Cells**: E between electrodes, B of magnets and the Earth.
- **Molecules**: the outside field plus every ion's and polar molecule's own, averaged over recent frames because it flickers.
- **Atom**: E of the plates and B of the magnet.
- **Bond**: the force −dV/dx under the potential.
- **Nucleus**: E of every nucleus.

Arrow directions are exact. Lengths are logarithmic over three decades, because 1/r² spans more than a straight scale can show. Forces between touching neighbours (Lennard-Jones, DLVO, the strong force) act but are not drawn as fields.

`shoot-sandboxes.cjs` takes a still of each level's examples (see its header).

Every level has switches for its labels, its fields and forces, and for markers
that glide along each field, faster where it is stronger. Markers are drawings of
the field, not matter: nothing feels them.

## Space: relativity, dark matter and debris

- **Light and light bodies** move on exact Schwarzschild geodesics, in coordinate time.
- **Two heavy bodies** use the Kidder–Will–Wiseman form: exact for a light body, plus the first-order terms of
  two comparable masses, plus the 2.5PN push back from gravitational waves. The bare first-order form was tried and
  dropped: it turns repulsive near contact and more than doubled the time to merge.
- **Dark matter** is a Navarro–Frenk–White halo that pulls and is drawn. The rotation curve compares it with the
  stars alone.
- **Accretion discs** are Shakura–Sunyaev thin discs: gas drifts in by viscosity, and its colour is its temperature.
- **Rubble.** Planets that hit each other become grains that attract, push and rub, in a flat slice. Nothing scripts
  a moon: a 55° hit at 1.1 times escape speed leaves 1.5 Moons in orbit after 24 h.

Checked: rays bent at b = 2.7, 4 and 10 r_s match the exact integral to 6 digits; a ray grazing the Sun turns
1.751″; rays are captured inside 2.598 r_s; a clock on a circular orbit matches √(1 − 3r_s/2r) to 13 digits; a
rosette's turn matches the exact integral (41.33901°); Mercury turns 104 milliarcseconds an orbit, as the formula
says. Two 10 M☉ holes merge in 0.56 s, where Peters' leading-order formula says 0.74 s; at that closeness the two
should differ. Energy is kept to 10⁻³ in rubble and 10⁻² in a merger. Spin and frame dragging are left out.

## Molecules: phases

Molecules can now freeze, melt, boil, sublime, set as a glass and turn into plasma. Nothing tells a molecule its phase:
the rings and shares only read off how many neighbours it has, how regular they are, and whether they change.

- **Argon, xenon and others**: the same Lennard-Jones forces as before. Flat argon melts near 48 K and boils soon after;
  in three dimensions it is 84 K, because an atom in a flat crystal has 6 neighbours rather than 12.
- **Flat water**: the Mercedes-Benz model (Ben-Naim; Silverstein, Haymet and Dill), a disc with three arms that bond.
  Its ice is open rings of six, which come apart between about 280 and 330 K when heated
  at 4 K per picosecond. The bond's strength, 13.5 kJ/mol, is chosen, not derived.
- **Glass**: Kob and Andersen's two-atom alloy, whose atoms prefer each other, cooled at 25 K per picosecond.
- **Plasma**: Saha's law gives the share of noble atoms that have lost an electron; ions repel through a screened
  (Debye) force. The free electrons are a smooth background, not drawn one by one.

Checks: forces and torques equal the slope of the energy to 4 decimals; with no heat bath, energy holds to 4×10⁻⁵
(argon) and 6×10⁻⁴ (water) of the kinetic energy over 2 ps.

## Gas in a vacuum chamber, 10⁻⁶ m

A few thousand atoms at any temperature. Warm, they fly about on their own, and the cloud is Bose's ideal
gas: $n=\frac{\left(k_{B}T\right)^{2}}{2\pi\hbar^{3}\omega_{z}/m}g_{2}\left(ze^{-V/k_{B}T}\right)$, with the fugacity z found from the number of atoms. Below T_c they share one wave; T_c and the share follow the shape of the
trap (T³ in a bowl, T^5/2 in a ring, T² in a box). The Gross–Pitaevskii equation is solved on a 128 × 128 grid
(split step with Fourier transforms); vortices, sound, stripes, tunnelling and the supersolid come out of it.

| Checked against                          | Here             | Exact or expected              |
| ---------------------------------------- | ---------------- | ------------------------------ |
| Sloshing in the bowl (Kohn's theorem)    | 1.000002 ω       | ω                              |
| Breathing of a flat gas                  | 2.00002 ω        | 2ω, exact in a plane           |
| Virial theorem at rest                   | 6×10⁻⁵ to 2×10⁻⁴ | 0                              |
| Energy while sloshing for 11 ms          | drifts 1×10⁻⁷    | 0                              |
| Stripes when two clouds meet             | 2.774 µm         | 2.780 µm                       |
| Three-turn current in a ring, ħ per atom | 3.0000           | 3                              |
| Laser at 0.20, 0.35 of sound's speed     | no vortices      | no drag below a critical speed |
| Laser at 0.55, 0.80 of it                | vortices         | drag above it                  |

**Supersolid**: 60 000 dysprosium atoms. When the scattering length drops from 94 to 92 Bohr radii the smooth cloud turns into seven
droplets that still share one wave. Settled in a slowly turning trap it carries 28% of a solid's angular momentum at
92, 77% at 90, and nothing at 94, where it is a plain superfluid.

Limits, also in the panel: the gas is flat and its thickness is the one with least energy at each moment; the warm gas
is an ideal one that does not push the wave; the friction γ = 12a²mk_BT/(πħ²) comes from the warm atoms, and
more can be added, as some examples do, so things settle within seconds; vortices are marked only in the denser part of the gas.

## Chemistry level, 10⁻⁹ m

Put any of the 103 elements near each other. There is no list of compounds. The page solves the
Kohn–Sham equations for all the electrons, finds what pulls on each nucleus, moves the atoms and starts
again until they rest. BF₃ forms that way. What it then says about a compound (shape, strength,
bond orders, charges, dipole, magnetism, what it costs to take an electron, vibrations) is worked out.

- `dft-atom.js`: a free atom, scalar relativistic from potassium up. The energies agree with NIST's tables
  to about six decimals from hydrogen to uranium.
- `dft-mol.js`: atomic orbitals as numbers on a grid, two sizes each, with two sets of the next angular
  momentum. Integrals on atom-centred grids, electrostatics by multipoles, spins free to differ.
- `dft-worker.js`: up to five background threads, so the page keeps its frame rate.

Shapes and vibrations use the local density approximation; the energy holding a molecule together has the
gradient correction (RPBE) added at the end. Over 22 molecules, from H₂ to C₂H₄, the energy to pull one into
atoms is off by 6.7 kcal/mol on average and 19 at worst (SiH₄); the correction used before, PBE, gave 9.5 and 36.

| Checked against        | Here                    | Measured               |
| ---------------------- | ----------------------- | ---------------------- |
| BF₃, length and energy | 1.310 Å, 20.49 eV, flat | 1.307 Å, 20.6 eV, flat |
| H₂O, angle, dipole     | 104.8°, 1.86 D          | 104.5°, 1.85 D         |
| H₂O, energy            | 9.98 eV                 | 10.06 eV               |
| H₂O, vibrations (cm⁻¹) | 1560, 3751, 3870        | 1649, 3832, 3943       |
| N₂, length, energy     | 1.10 Å, 9.93 eV         | 1.098 Å, 9.9 eV        |
| O₂, length, energy     | 1.21 Å, 6.14 eV         | 1.208 Å, 5.2 eV        |
| O₂, unpaired electrons | 2                       | 2                      |
| NaCl, energy, dipole   | 4.06 eV, 8.4 D          | 4.23 eV, 9.0 D         |
| Au₂, length, energy    | 2.468 Å, 2.07 eV        | 2.472 Å, 2.30 eV       |
| He, taking an electron | 24.31 eV                | 24.59 eV               |

**At first sight.** `elements.js` holds measured facts for all 103 elements: electronegativity, the energy to
take or add an electron, bond radius, melting and boiling points, usual charges. From those alone, for any pair
and at once, come the kind of bond, its share of ionic character, its length and strength, and the compounds
whose charges balance. `node check-elements.mjs`: 33 measured single bonds, 2.3 % off in length and 6.4 % in
strength on average (worst O–F length 11 %, C–O strength 16 %). The solved numbers stand above it in the panel.

Limits. O₂ comes out 18 % too strong, F₂ 37 % and FeO about 33 %: that is this theory, not the
grid. Attraction between closed shells by dispersion is not in it. Nine atoms at most in one molecule, and time grows fast: about
40 s in all for BF₃, some 30 s a step for SF₆. Spins may only line up along one axis, and
spin–orbit coupling is left out, which matters for the heaviest elements. Sliding to rest finds the nearest resting shape, which need not
be the best one.

## Quark level, 10⁻¹⁵ m

- **Colour tubes.** Quarks are joined by a tube with a constant pull of 0.9 GeV/fm (the Lund string), plus the
  Cornell 1/r part inside a hadron. Drag a quark out and the tube stores the work until it snaps into a new pair, so
  no quark ever comes out alone. Each tube is stepped in its own rest frame.
- **Decays come from the Standard Model's vertices**, not from a list: every final state that charge, baryon number,
  lepton number and energy allow is tried, with its rate.
- **Masses** of hadrons are measured ones where known, and predicted from quark masses and spins elsewhere.

| From the vertices     | Computed      | Measured         |
| --------------------- | ------------- | ---------------- |
| Muon's mean life      | 2.188 µs      | 2.197 µs         |
| Tau's mean life       | 2.918×10⁻¹³ s | 2.903×10⁻¹³ s    |
| Neutron's mean life   | 877.7 s       | 878.4 s          |
| Charged pion's        | 2.660×10⁻⁸ s  | 2.603×10⁻⁸ s     |
| Neutral pion's        | 8.46×10⁻¹⁷ s  | 8.43×10⁻¹⁷ s     |
| Width of the W        | 2.097 GeV     | 2.085 GeV        |
| Width of the Z        | 2.487 GeV     | 2.4955 GeV       |
| Width of the Higgs    | 3.95 MeV      | 4.1 MeV (theory) |
| Hadrons at the Z peak | 40.1 nb       | 41.5 nb          |

Predicted masses of 61 hadrons are within 11%, the worst being heavy pairs. In 60 high-energy events and 320 chains of
decays, charge, baryon and lepton number never changed, and energy held to 6×10⁻⁵.

Limits, also in the panel: quarks are drawn as particles though they are a quantum cloud; lifetimes of strange, charm
and bottom hadrons are measured ones, because a simple estimate misses by up to five times, and strange decays carry a
measured boost (the ΔI = ½ rule); quarks do not shed gluons, so a collision at the Z gives about 12 charged particles
instead of 21.

## Corrections of the last accuracy pass (2026-12-22)

- **Do two particles stick (DLVO)?** The repulsion between two spheres was half as strong as Hogg, Healy and Fuerstenau give. It now has R = a₁a₂/(a₁+a₂), the attraction is retarded (Gregory, λ = 100 nm) and starts behind the soft coat of a cell, and the zeta potential falls as salt is added (Kirby and Hasselbrink). Plastic beads begin to clump near 60 mM; blood cells stay apart in saline. Two clusters that meet now join where they first touch. Before, they kept whatever overlap they had when the step ended, up to a whole bead.
- **A lone hydrogen atom** said 0.89 eV to take its electron. Energies were counted from the free atom, but the bare proton from zero. It now says 13.02 eV (measured 13.60) and 0.88 eV gained by adding one (measured 0.75), which is this theory's own error.

## Crowded levels (2026-12-22)

Forty random parts on a level, drawn in software, frames a second before and after: Space 0
(it crashed) and 56, Beam 7 and 41, Cells 11 and 51, Ultracold 13 and 40, Nucleus 9 and 38.
When a frame's time is up, the clock runs slower and says so; no particle lags behind.

Two mistakes of physics came out of it:

- Something placed on a circle close to a giant black hole was given Newton's speed, more than
  a hundred times that of light. Inside 1.5 $r_s$ nothing can circle, so it now starts at rest
  and falls. A black hole also swallows everything within its reach at once.
- Energy lost in matter was taken at the start of each step, which made ranges 0.7 % long. It
  is now taken half way: 0.005 % from the integral of Bethe's formula. 100 MeV protons go
  7.711 cm in water; NIST gives 7.718.

## Explosions on every level that has them (2026-12-22)

The human-size ones are in the mechanics builder. Here:

- **Space.** A white dwarf that passes 1.38 M☉, by a collision or by its mass slider, burns
  through (type Ia). A star above 8 M☉ can be told to collapse: gas at 1.2×10⁴⁴ J and a
  neutron star, or a black hole above 25 M☉. Neutron stars above 2.2 M☉ fall in. The gas is an
  even ball that coasts and still pulls, so orbits open as it passes them; its wind pushes
  stars and boils planets away. The yields and the last two limits are typical measured or modelled
  values, not solved here. No kick to the neutron star, no light curve.
- **Cells.** A laser bubble (Rayleigh and Plesset; first collapse 1.556 µs for 17.6 µm,
  Rayleigh's formula 1.62 without surface tension). Cells near it are stretched and tear.
  Osmosis bursts red cells below about 68 mM of salt (measured: 50 % at about 73). The bubble stays round:
  no jet, no shock.
- **Cold gas.** Bosenova: the force between atoms turns to a pull, the cloud falls in, and
  atoms that meet three at a time leave. The loss rate is set higher than nature's, so that
  the collapse stops at a size the grid can show.
- **Molecules.** Light splits chlorine and starts the chain with hydrogen. Bond energies
  and barriers are measured; energy is kept to about 3×10⁻⁴ of the motion through the whole run.
  Nothing falls apart again when hot, so the end is hotter than a real one.
- **Chemistry.** Strip electrons from a solved molecule and its bare charges fly apart.
- **Nucleus.** The fission chain reaction was already there.
- **Ion beam, atom, bond, quark:** nothing at that size explodes.

## Built since the first plan

Circuits that control machinery, and lower levels that drive higher ones, are in the mechanics builder: a Geiger counter, a gas tube, a photodiode and a reactor's control rod carry a small level's result up through a real device.

## Not decided yet

- Whether passed values update live. For example, heating the molecule level would change the gas piston in the builder.
- Further levels recommended: a star's core.

## Links between levels

A value passes live between levels only where it does in real life: one gas seen at two
sizes has one temperature, and one room has one gravity. Where a person would have to
choose, it takes a button: "Stand on it" on a planet sets g for every other level.
`sandbox/build-free.mjs` works out the free atoms' energies for the chemistry level and keeps
them in `dft-free.js` (about an hour, two processes; `--check` compares a few afresh). Without
that table each thread solves them itself, which is slower.

## Clocks and files (2026-12-22)

- **No time is lost.** Every level does all the steps it owes. When a frame has no time for them, the level's
  clock slows and the label shows the speed it really has (`SB.kept` and `SB.late` in `core.js`).
- **The quantum wave** keeps a ledger of what was absorbed left, right and measured. Measuring no longer
  wipes it: the panel shows “since the last measurement” and all runs since it was set up.
- **Files** open whole or not at all (`save.js`, `save-check.js`). Unknown names, links to nothing, and
  numbers that are not numbers are refused with the reason. `node sandbox/check-saves.mjs`: 136 checks.
- **A saved wave must fit its grid.** Its points and cells follow from the width of the box and are made anew; a
  file whose wave, grid and counters disagree is refused, never scaled to fit.
