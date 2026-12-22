/*
 * More real devices between levels. A coil's current is the field the beam feels; the
 * charge a beam brings is a current; a voltage across a flow cell is the field its beads
 * feel; the current in trap coils is how tightly cold atoms are held; and the star over
 * the planet you stand on is the sunlight on your panels.
 */
const Links = (() => {
  const MU0 = 4e-7 * Math.PI,
    MUB = 9.2740100783e-24,
    U0 = 1.66053907e-27,
    TYPES = new Set(["bcoil", "cup", "flowcell", "trapcoil"]),
    TO = {
      bcoil: ["beam", "Go to its beam"],
      cup: ["beam", "Go to its beam"],
      flowcell: ["cells", "Go to its beads"],
      trapcoil: ["cold", "Go to its atoms"],
    };
  const seen = new WeakMap(); // screens: how many hits were counted
  /** the field between the poles: iron adds little once it is full, near 2 T */
  const fieldOf = (c, i) => {
    const B = (MU0 * c.props.N * i) / (c.props.gap * 1e-2);
    return B / Math.cbrt(1 + Math.abs(B / 2) ** 3);
  };
  /** how fast atoms swing across an Ioffe trap: ω = B′ √(μ_B / m B₀) */
  const swing = (c, i) => {
    const m = COLD_MASS[levelsNow()?.cold.o.sp ?? "Rb"] ?? 86.909;
    return (
      (Math.abs(i) *
        c.props.G1 *
        Math.sqrt(MUB / (m * U0 * c.props.B0 * 1e-4))) /
      (2 * Math.PI)
    );
  };
  const COLD_MASS = { Rb: 86.909, Na: 22.99, He: 4.0026, Dy: 163.93 };
  /** once a frame: what the circuit says to the levels, and what the beam says back */
  function step(dt) {
    follow();
    const mine = ckt.comps.filter((c) => TYPES.has(c.type));
    if (!mine.length) return;
    const L = levelsNow(),
      B = ckt.board;
    if (!L || !B) return;
    for (const c of mine) {
      const b = ckt.at?.get(c.id);
      if (!b?.n) continue;
      const v = B.v(b),
        i = v * B.conduct(b);
      if (c.type === "bcoil") {
        c.S.B = fieldOf(c, i);
        for (const f of L.beam.things) if (f.k === "B") f.B = c.S.B;
      } else if (c.type === "flowcell") {
        c.S.E = v / (c.props.gap * 1e-3);
        for (const f of L.cells.f) if (f.k === "elec") f.E = c.S.E;
      } else if (c.type === "trapcoil") {
        c.S.f = swing(c, i);
        L.cold.o.f = Math.min(1000, Math.max(10, c.S.f));
      }
    }
    const cups = mine.filter((c) => c.type === "cup"),
      beamed = cups.length || mine.some((c) => c.type === "bcoil");
    // out of sight, the beam still runs
    if (beamed && window.levelHidden?.() && L.beam.things.length)
      L.beam.step(dt);
    if (!cups.length) return;
    const guns = new Map();
    for (const q of L.beam.things) if (q.k === "gun") guns.set(q.sp, q);
    let Q = 0;
    for (const s of L.beam.things) {
      if (s.k !== "screen") continue;
      let from = seen.get(s) ?? s.hits.length;
      if (from > s.hits.length) from = 0;
      for (; from < s.hits.length; from++) {
        const sp = s.hits[from][1],
          q = guns.get(sp);
        // each dot stands for all that its source gives in the time between two dots
        if (q) Q += (Math.sign(L.beam.chargeOf(sp)) * q.I) / q.rate;
      }
      if (s.hits.length > 3000) s.hits.splice(0, 1500);
      seen.set(s, s.hits.length);
    }
    for (const c of cups) {
      const k = Math.exp(-dt / 0.35);
      c.S.Ic = (c.S.Ic ?? 0) * k + (Q * (1 - k)) / dt;
    }
  }
  /** the light of the star above the planet stood on, a few times a second */
  let last = 0,
    star = null;
  function follow() {
    if (!star) return;
    const now = performance.now();
    if (now - last < 400) return;
    last = now;
    const s = levelsNow()?.space.lightAt(star);
    if (s === null || s === undefined) return void (star = null);
    Room.light(s);
  }
  return {
    TYPES,
    /** W/m² that reaches a body of the space level now */
    shine: (n) => levelsNow()?.space.lightAt(n) ?? null,
    step,
    standUnder(name) {
      star = name;
      last = 0;
      follow();
      return star && ckt.sun;
    },
    leave: () => (star = null),
    get star() {
      return star;
    },
    panel(c, box, button) {
      const [k, words] = TO[c.type] ?? [];
      if (k) button(box, words, () => window.goLevel(k));
    },
    live(c, S, out) {
      if (!TYPES.has(c.type)) return;
      const L = levelsNow();
      if (!L) return;
      if (c.type === "bcoil")
        out.push(
          `field    ${short(S.B ?? 0, "T")}`,
          `drives   ${L.beam.things.filter((f) => f.k === "B").length} magnets on the Beam level`
        );
      if (c.type === "cup")
        out.push(
          `catches  ${short(S.Ic ?? 0, "A")}`,
          L.beam.things.some((f) => f.k === "screen")
            ? ""
            : "put a detector screen on the Beam level: it is this cup"
        );
      if (c.type === "flowcell") out.push(`field    ${short(S.E ?? 0, "V/m")}`);
      if (c.type === "trapcoil")
        out.push(
          `atoms swing ${short(S.f ?? 0, "Hz")}`,
          S.f > 1000 || S.f < 10 ? "the level can follow 10 to 1000 Hz" : ""
        );
    },
  };
})();
{
  const n = (label, unit, def, min) => ({ label, unit, def, min: min ?? 0 }),
    pins = [
      [-2, 0],
      [2, 0],
    ],
    group = "Between levels";
  const mine = {
    bcoil: {
      name: "Beam magnet",
      pins,
      group,
      props: {
        N: n("turns", "", 2000, 1),
        gap: n("gap between its poles", "cm", 2, 0.01),
        R: n("resistance", "Ω", 3, 1e-3),
      },
    },
    cup: { name: "Faraday cup", pins, group, props: {} },
    flowcell: {
      name: "Flow cell",
      pins,
      group,
      props: {
        gap: n("between its plates", "mm", 5, 1e-3),
        R: n("resistance of the water", "Ω", 5e4, 1),
      },
    },
    trapcoil: {
      name: "Atom trap coils",
      pins,
      group,
      props: {
        G1: n("field gradient for each ampere", "T/m", 0.15, 1e-6),
        B0: n("field at the middle", "G", 1, 1e-3),
        R: n("resistance", "Ω", 0.5, 1e-3),
      },
    },
  };
  for (const k in mine)
    if (Circuit.PARTS[k]) throw Error(`two parts are called ${k}`);
  Object.assign(Circuit.PARTS, mine);
  Object.assign(SYM, {
    bcoil(c) {
      leads(c, 1.2);
      c.rect(-1.2, 0.35, 2.4, 0.5);
      c.rect(-1.2, -0.85, 2.4, 0.5);
      for (const x of [-0.7, 0, 0.7]) line(c, x, 0.3, x, -0.3);
    },
    cup(c) {
      line(c, -2, 0, -0.9, 0);
      line(c, 0.9, 0, 2, 0);
      c.moveTo(0.7, 0.7);
      c.lineTo(-0.9, 0.7);
      c.lineTo(-0.9, -0.7);
      c.lineTo(0.7, -0.7);
      line(c, 0.9, 0, 0.1, 0);
    },
    flowcell(c) {
      leads(c, 1.1);
      line(c, -1.1, 0.8, -1.1, -0.8);
      line(c, 1.1, 0.8, 1.1, -0.8);
      for (const [x, y] of [
        [-0.5, 0.3],
        [0.1, -0.35],
        [0.55, 0.25],
      ]) {
        c.moveTo(x + 0.18, y);
        c.arc(x, y, 0.18, 0, 7);
      }
    },
    trapcoil(c) {
      leads(c, 1.2);
      for (const x of [-0.9, 0.9]) {
        c.moveTo(x + 0.3, 0);
        c.ellipse(x, 0, 0.3, 0.85, 0, 0, 7);
      }
      c.moveTo(0.25, 0);
      c.ellipse(0, 0, 0.25, 0.15, 0, 0, 7);
    },
  });
  Object.assign(CKT_HELP, {
    bcoil:
      "Its current makes the field of every magnetic region on the Beam level: more current, tighter circles.",
    cup: "Catches the charge that lands on the detector screens of the Beam level. A short screen catches one kind of particle and lets the others by.",
    flowcell:
      "Its voltage is the electric field on the Cells level: + and − beads drift apart.",
    trapcoil:
      "Its current holds the atoms of the Ultracold level: more current, a tighter trap.",
  });
  const R = String.raw;
  Object.assign(MATTER_EQS, {
    bcoil: [
      ["The field in its gap (Ampère)", R`B=\frac{\mu_{0}NI}{g}`],
      ["A charge circles in it", R`r=\frac{p}{\left|q\right|B}`],
    ],
    cup: [["Charge that lands is a current", R`I=\frac{dQ}{dt}`]],
    flowcell: [
      ["The field between its plates", R`E=\frac{V}{d}`],
      ["A bead drifts with it", R`\vec{v}=\mu_{e}\vec{E}`],
    ],
    trapcoil: [
      [
        "How fast the atoms swing",
        R`\omega=B'\sqrt{\frac{\mu_{B}}{mB_{0}}},\qquad B'\propto I`,
      ],
    ],
  });
}
