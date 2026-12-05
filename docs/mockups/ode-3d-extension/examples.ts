const L = String.raw;
export const examples = [
  {
    name: "Rays",
    takeaway: "Data on y=1 spreads along rays; height scales with y.",
    rows: [L`xu_{x}+yu_{y}=u`, L`u\left(x,1\right)=\sin(x)`],
    box: [-4, 4, 1, 4, -4, 4],
  },
  {
    name: "Gradient arrows",
    takeaway: "The gradient points toward increasing scalar values.",
    rows: [L`f\left(x,y,z\right)=x^{2}+y^{2}-z^{2}`, L`\nabla f`],
    box: [-3, 3, -3, 3, -3, 3],
  },
  {
    name: "Partial derivative",
    takeaway:
      "A partial derivative changes one coordinate while holding the others fixed.",
    rows: [L`f\left(x,y\right)=x^{2}+y^{2}`, L`\frac{\partial f}{\partial x}`],
    box: [-3, 3, -3, 3, -6, 6],
  },

  {
    name: "Lorenz",
    takeaway: "A deterministic system can separate nearby futures.",
    rows: [
      "x'=10(y-x)",
      "y'=x(28-z)-y",
      L`z'=xy-\frac{8}{3}z`,
      L`\left(1,1,1\right)`,
    ],
    box: [-25, 25, -30, 30, 0, 50],
  },
  {
    name: "Lorenz close starts",
    takeaway:
      "Close starts, different futures; finite-time separation is evidence, not a chaos proof.",
    rows: [
      "x'=10(y-x)",
      "y'=x(28-z)-y",
      L`z'=xy-\frac{8}{3}z`,
      L`\left(1,1,1\right)`,
      L`\left(1.000001,1,1\right)`,
    ],
    box: [-25, 25, -30, 30, 0, 50],
  },
  {
    name: "Rössler",
    takeaway: "Spiralling motion can repeatedly stretch and fold.",
    rows: ["x'=-y-z", "y'=x+0.2y", "z'=0.2+z(x-5.7)", L`\left(1,1,1\right)`],
    box: [-15, 15, -20, 10, 0, 30],
  },
  {
    name: "Spiral saddle",
    takeaway:
      "An equilibrium can attract in a plane and repel along another direction.",
    rows: ["x'=-x-y", "y'=x-y", "z'=z", L`\left(2,0,0.01\right)`],
    box: [-4, 4, -4, 4, -2, 8],
  },
  {
    name: "Center in time",
    takeaway: "A closed phase orbit becomes a helix when height records time.",
    rows: ["x'=y", "y'=-x", L`\left(2,0\right)`],
    box: [-3, 3, -3, 3, 0, 20],
  },
  {
    name: "Van der Pol",
    takeaway: "Different starts approach a repeating oscillation.",
    rows: [
      "x'=y",
      L`y'=(1-x^{2})y-x`,
      L`\left(0.2,0\right)`,
      L`\left(3,0\right)`,
    ],
    box: [-4, 4, -4, 4, 0, 30],
  },
  {
    name: "Damped spring",
    takeaway: "Oscillations shrink as time advances.",
    rows: ["x'=y", "y'=-x-0.3y", L`\left(2,0\right)`],
    box: [-3, 3, -3, 3, 0, 25],
  },
  {
    name: "Forced oscillator",
    takeaway: "Crossings in the phase plane can occur at different times.",
    rows: [
      "x'=y",
      L`y'=-x-0.2y+\cos(2t)`,
      L`\left(0,0\right)`,
      L`\left(2,0\right)`,
    ],
    box: [-4, 4, -4, 4, 0, 30],
  },
  ...[
    [
      "Transport",
      L`u_{t}+2u_{x}=0`,
      L`e^{-x^{2}}`,
      "The profile moves without changing shape.",
    ],
    [
      "Stretching",
      L`u_{t}+xu_{x}=0`,
      L`e^{-x^{2}}`,
      "Characteristics spread and stretch the profile.",
    ],
    [
      "Decay",
      L`u_{t}+u_{x}=-u`,
      L`e^{-x^{2}}`,
      "Transport and decay happen together; no entropy rule is supplied.",
    ],
    [
      "Burgers Gaussian",
      L`u_{t}+uu_{x}=0`,
      L`e^{-x^{2}}`,
      "Faster high values overtake lower values and form a shock.",
    ],
    [
      "Burgers partial notation",
      L`\frac{\partial u}{\partial t}+u\frac{\partial u}{\partial x}=0`,
      L`e^{-x^{2}}`,
      "Textbook partial notation describes the same equation.",
    ],
    [
      "Jump down",
      L`u_{t}+uu_{x}=0`,
      L`\left\{x<0:1,0\right\}`,
      "A shock moves at half a unit per time.",
    ],
    [
      "Jump up",
      L`u_{t}+uu_{x}=0`,
      L`\left\{x<0:0,1\right\}`,
      "A rarefaction fan spreads a jump into a continuous ramp.",
    ],
    [
      "Traffic",
      L`u_{t}+(1-2u)u_{x}=0`,
      L`\left\{x<0:0.25,1\right\}`,
      "A traffic queue can travel backward.",
    ],
  ].map(([name, eq, data, takeaway]) => ({
    name,
    takeaway,
    rows: [eq + L`\left\{` + data + L`\right\}`],
    box: [-4, 6, 0, 4, -1, 2],
  })),
];
