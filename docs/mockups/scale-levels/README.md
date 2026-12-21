# Mock-up: scale levels

Rafael, 2026-12-21: zoom out with an animation to space systems, or in to micro and then quantum systems. Systems at different levels must not interfere unless that is mathematically valid.

His picks were:

- Animated jumps through powers of ten.
- Effective coupling only.
- This mock-up first: the zoom plus one working system per level.

Open `index.html` from the mock-up server (`/scale-levels/`). Scroll to zoom, or pick a level.

| Level             | System                                                  | Checked against                                    | Passes on                                                         |
| ----------------- | ------------------------------------------------------- | -------------------------------------------------- | ----------------------------------------------------------------- |
| Space, 10⁹ m      | Earth and Moon, Newtonian two-body, velocity Verlet     | Kepler's period (7 digits); energy drift ~10⁻⁹     | g = GM/R² to the human level                                      |
| Human, 1 m        | pendulum at θ₀ = 1 rad (the builder's world)            | exact period by the AGM (10 digits)                | receives g; Stokes drag b = 6πηa while Re ≪ 1                     |
| Cells, 10⁻⁵ m     | 400 beads in water, overdamped Langevin                 | Stokes–Einstein D (within the ±7% sampling spread) | η up; inertia dropped, because m/6πηa ≈ 10⁻⁷ s                    |
| Molecules, 10⁻⁸ m | 64 Lennard-Jones argon atoms, 2D, periodic              | energy drift; virial pressure vs. ideal gas        | T and P(ρ, T) up                                                  |
| Quantum, 10⁻¹⁰ m  | the H₂ bond as a quantum oscillator, split-step Fourier | ⟨x⟩ = d cos ωt and ⟨H⟩ to 9 digits                 | bond stiffness k = μω² and zero-point energy, by Born–Oppenheimer |

The rule between levels: each level runs its own equations. A level passes on only a quantity that an average or a limit proves valid, and the panel states the condition. Nothing else crosses.

Recommended further levels: a galaxy (rotation curves), relativistic bodies, nuclear decay.

Not decided yet:

- How the real build ties levels into the mechanics builder: one panel with a level switch, or separate tabs.
- Whether passed values update live. For example, heating the molecule level would change the gas piston in the builder.
