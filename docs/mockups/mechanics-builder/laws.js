/*
 * The law each circuit part obeys, in textbook notation, and the few that tie a
 * whole circuit together. They are the ones circuit-core.js solves: change one
 * there and change it here too.
 */
const LAWS = {
  battery: [
    [
      "Its voltage, less what its own resistance takes",
      String.raw`V=\mathcal{E}-Ir`,
    ],
  ],
  ac: [
    [
      "A voltage that swings",
      String.raw`V=\mathcal{E}\sin\left(2\pi ft\right)-Ir`,
    ],
  ],
  resistor: [["Ohm's law", String.raw`V=IR,\qquad P=I^{2}R`]],
  capacitor: [
    [
      "Charge, current and energy held",
      String.raw`Q=CV,\qquad I=C\frac{dV}{dt},\qquad U=\frac{1}{2}CV^{2}`,
    ],
  ],
  inductor: [
    [
      "It resists any change of current",
      String.raw`V=L\frac{dI}{dt}+Ir,\qquad U=\frac{1}{2}LI^{2}`,
    ],
    [
      "Near another coil, or a magnet that moves, it shares their flux",
      String.raw`V_{1}=L_{1}\frac{dI_{1}}{dt}+I_{1}r_{1}+M\frac{dI_{2}}{dt}+\frac{d\Phi}{dt},\qquad M\le\sqrt{L_{1}L_{2}}`,
    ],
  ],
  relay: [
    ["The coil that pulls its contact over", String.raw`V=L\frac{dI}{dt}+IR`],
  ],
  lamp: [
    [
      "The filament's heat (Stefan–Boltzmann)",
      String.raw`C\frac{dT}{dt}=\frac{V^{2}}{R}-A\sigma\left(T^{4}-T_{0}^{4}\right)`,
    ],
    [
      "Hot tungsten resists more",
      String.raw`R=\frac{V_{0}^{2}}{P_{0}}\left(\frac{T}{2700\ \mathrm{K}}\right)^{1.2}`,
    ],
  ],
  fuse: [
    [
      "Heat of its wire: it melts at h = 1",
      String.raw`\tau\frac{dh}{dt}=\left(\frac{I}{2I_{0}}\right)^{2}-h,\qquad\tau=0.25\ \mathrm{s}`,
    ],
  ],
  ldr: [
    [
      "Light frees charges in it",
      String.raw`R=R_{1}\left(\frac{E}{1\ \mathrm{W/m^{2}}}\right)^{-a}`,
    ],
  ],
  diode: [
    [
      "One way only (Shockley)",
      String.raw`I=I_{s}\left(e^{V/nV_{T}}-1\right),\qquad V_{T}=\frac{k_{B}T}{e}`,
    ],
  ],
  led: [
    [
      "One way only (Shockley)",
      String.raw`I=I_{s}\left(e^{V/nV_{T}}-1\right),\qquad V_{T}=\frac{k_{B}T}{e}`,
    ],
    [
      "It lights near the voltage of one photon",
      String.raw`eV\approx\frac{hc}{\lambda}`,
    ],
  ],
  solar: [
    [
      "Light's current, less what leaks back through the junction",
      String.raw`I=I_{L}-I_{s}\left(e^{\left(V+Ir\right)/nV_{T}}-1\right)`,
    ],
  ],
  photodiode: [
    [
      "Each photon frees a charge with chance η",
      String.raw`I=\eta e\frac{dN}{dt}-I_{s}\left(e^{\left(V+Ir\right)/nV_{T}}-1\right)`,
    ],
  ],
  npn: [
    [
      "A small base current steers a large one (Ebers–Moll)",
      String.raw`I_{C}=I_{s}\left(e^{V_{BE}/V_{T}}-e^{V_{BC}/V_{T}}\right)-I_{s}\left(e^{V_{BC}/V_{T}}-1\right)`,
    ],
    [
      "While it amplifies",
      String.raw`I_{C}\approx\beta I_{B},\qquad I_{E}=I_{B}+I_{C}`,
    ],
  ],
  nmos: [
    [
      "The gate's voltage opens it, once past the threshold",
      String.raw`I_{D}=\begin{cases}0&V_{GS}\le V_{t}\\k\left[\left(V_{GS}-V_{t}\right)V_{DS}-\frac{1}{2}V_{DS}^{2}\right]&V_{DS}<V_{GS}-V_{t}\\\frac{k}{2}\left(V_{GS}-V_{t}\right)^{2}&V_{DS}\ge V_{GS}-V_{t}\end{cases}`,
    ],
  ],
  teg: [
    [
      "Voltage of a hot joint (Seebeck)",
      String.raw`\mathcal{E}=S\left(T-T_{0}\right)`,
    ],
    [
      "Heat in, and the ways it leaves",
      String.raw`C\frac{dT}{dt}=\dot{Q}-k\left(T-T_{0}\right)-STI+\frac{1}{2}I^{2}r`,
    ],
    ["Its fuel fades", String.raw`\dot{Q}=\dot{Q}_{0}\,2^{-t/T_{1/2}}`],
  ],
  gastube: [
    [
      "Charge crossing a vacuum holds itself back (Child–Langmuir)",
      String.raw`I=GV^{3/2}`,
    ],
  ],
  rod: [["The magnet that holds it up", String.raw`V=IR`]],
  motor: [
    [
      "The winding: turning makes a voltage of its own",
      String.raw`V=L\frac{dI}{dt}+IR+K\omega`,
    ],
    ["The shaft", String.raw`J\frac{d\omega}{dt}=KI-b\omega`],
  ],
  turbine: [
    [
      "A drop caught at radius r shares its swing",
      String.raw`J\omega'+mr^{2}\omega'=J\omega+mrv_{t}`,
    ],
    [
      "The generator on its shaft",
      String.raw`L\frac{dI}{dt}=V-IR-K\omega,\qquad J\frac{d\omega}{dt}=KI-b\omega`,
    ],
  ],
  clock: [["Its beat", String.raw`T=\frac{1}{f}`]],
  not: [["Logic", String.raw`Y=\overline{A}`]],
  and: [["Logic", String.raw`Y=A\cdot B`]],
  or: [["Logic", String.raw`Y=A+B`]],
  nand: [["Logic", String.raw`Y=\overline{A\cdot B}`]],
  nor: [["Logic", String.raw`Y=\overline{A+B}`]],
  xor: [
    ["Logic", String.raw`Y=A\oplus B=A\cdot\overline{B}+\overline{A}\cdot B`],
  ],
  dff: [["At each rise of the clock", String.raw`Q_{n+1}=D_{n}`]],
  geiger: [
    [
      "Share of the rays that meet its window",
      String.raw`\frac{\Omega}{4\pi}=\frac{1}{2}\left(1-\frac{d}{\sqrt{d^{2}+r^{2}}}\right)`,
    ],
  ],
  dome: [
    [
      "A charged ball",
      String.raw`C=4\pi\varepsilon_{0}R,\qquad E=\frac{Q}{4\pi\varepsilon_{0}R^{2}},\qquad U=\frac{Q^{2}}{2C}`,
    ],
  ],
  cloud: [
    [
      "The field a channel grows in, and where it steps",
      String.raw`\nabla^{2}\varphi=0,\qquad p_{i}=\frac{E_{i}^{2}}{\sum_{j}E_{j}^{2}}`,
    ],
  ],
};
for (const [k, v] of Object.entries(LAWS)) MATTER_EQS[k] ??= v;

/** a page with a circuit and no machine: the laws the whole of it obeys */
function circuitLaws(box, comps = ckt.comps, joints = true) {
  const list =
    !joints || !ckt.wires.length
      ? []
      : [
          [
            "No charge is lost at a joint (Kirchhoff)",
            String.raw`\sum_{k}I_{k}=0`,
          ],
          [
            "The voltages round any loop add up to nothing (Kirchhoff)",
            String.raw`\sum_{k}V_{k}=0`,
          ],
        ];
  for (const type of new Set(comps.map((c) => c.type)))
    for (const e of MATTER_EQS[type] ?? [])
      if (!list.some((x) => x[1] === e[1])) list.push(e);
  if (!list.length)
    box.append(
      Object.assign(document.createElement("p"), {
        className: "note",
        textContent:
          "Choose a part to read its own laws. Those of the whole system come with its wires and its machines.",
      })
    );
  // a formula is measured once it is on the page
  requestAnimationFrame(() => {
    for (const [name, latex] of list)
      box.append(
        Object.assign(document.createElement("p"), {
          className: "note",
          textContent: name,
        }),
        eqBox(latex)
      );
  });
}
