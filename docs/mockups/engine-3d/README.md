# Two engines in 3D, each built part by part

Open `index.html` (petrol) or `electric.html` (coils) through any web server, for example
`npx http-server docs/mockups`. Each page puts the engine together step by step, builds the car round it,
and drives it. Drag to look round, scroll to come closer, and choose a step in the bar below.

Nothing here is a film or a ready-made engine: the shapes are made from their measures, and what moves
is worked out from the equations below, in SI units.

## Petrol (`motor.js`, checked by `check-motor.mjs`)

- One Lagrange equation for the crank angle: the moment of inertia changes as pistons and rods move.
- Each cylinder: an ideal gas whose heat capacity rises with temperature, burning after Wiebe, heat to the
  walls after Hohenberg, and air through the valves, choked where it must be.
- Throttle, friction, clutch, five gears by their teeth, tyres that slip, air drag, a car on springs.

## Coils (`coils.js`, checked by `check-coils.mjs`)

- Twelve teeth with six turns of wire each, eight magnets. The flux through a tooth is the magnets' field
  added up over its face; voltage and torque both follow from its slope, so no energy is lost between them.
- Six switches at 12 000 a second, held at the moments they really switch. The currents follow
  L di/dt = u − R i − dλ/dt. Above about 4 000 turns a minute the field is weakened.
- Braking turns the motor into a generator, and the battery takes the current.

## What is left out

The burnt gas does not come apart in the heat, and the engine does not knock. The motor does not jerk from
tooth to tooth with no current (cogging), its switches lose nothing, and the loss in its iron is a fitted
formula. The car drives straight on.

## Files

| File                                   | What it holds                                                  |
| -------------------------------------- | -------------------------------------------------------------- |
| `solids.js`, `kit.js`                  | shapes from measures; steps, and how a part comes to its place |
| `petrol.js`, `electric.js`, `car.js`   | the parts                                                      |
| `petrol-run.js`, `electric-run.js`     | the scenes after the build, dials and graphs                   |
| `scene.js`, `show.js`, `show.css`      | the drawing and the show                                       |
| `check-clear.mjs petrol` or `electric` | does any part stand in another?                                |
| `record.cjs`                           | films a page picture by picture                                |
