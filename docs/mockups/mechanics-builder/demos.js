/*
 * Examples for bars and joints, tracks, spin, waves, strain, and the newer links between
 * levels.
 */
{
  /** joints [name, x, y, props] and sticks [type, a, b, props], in metres */
  const frame = (joints, sticks) => {
    const at = {};
    for (const [k, x, y, p = {}] of joints) at[k] = addComp("joint", x, y, p);
    for (const [type, a, b, p = {}] of sticks)
      addComp(type, 0, 0, p, { a: at[a].id, b: at[b].id });
    return at;
  };
  const one = (type, x, y, props) => addComp(type, x, y, props);
  const note = (title, html) => (presetNote = { title, html });
  const pin = { hold: "pin" };
  /** where circles of radius r about a and s about b meet, on the left of a → b */
  const meet = ([ax, ay], r, [bx, by], s) => {
    const d = Math.hypot(bx - ax, by - ay),
      u = (d * d + r * r - s * s) / (2 * d),
      h = Math.sqrt(r * r - u * u),
      [i, j] = [(bx - ax) / d, (by - ay) / d];
    return [ax + u * i - h * j, ay + u * j + h * i];
  };
  Object.assign(CIRCUIT_PRESETS, {
    "An engine: crank, rod and piston"() {
      ckt.sun = 0;
      frame(
        [
          ["o", 0, 0, pin],
          ["a", 0, 0.8],
          ["p", 0, 3, { hold: "slide", ang: 90, m: 3 }],
          ["q", 0.55, 1.8, { trace: true }],
        ],
        [
          ["crank", "o", "a", { rps: 0.8, T: 400, d: 45 }],
          ["link", "a", "p", { d: 30 }],
          ["link", "a", "q", { d: 14 }],
          ["link", "p", "q", { d: 14 }],
        ]
      );
      note(
        "An engine: crank, rod and piston",
        `The crank turns evenly, but the piston does not: it is quicker near the top. Colours show which way each bar is loaded.
        <ul><li>Click the rod to see its force. It grows as the square of the speed.</li><li>Pause, drag a joint, and play: the machine is another one.</li></ul>`
      );
      return [-3, 3, -1.4, 3.8];
    },
    "A walking leg (Jansen's linkage)"() {
      ckt.sun = 0;
      // Theo Jansen's eleven lengths, at 1/20 m to a unit
      const k = 1 / 20,
        L = {
          a: 38,
          b: 41.5,
          c: 39.3,
          d: 40.1,
          e: 55.8,
          f: 39.4,
          g: 36.7,
          h: 65.7,
          i: 49,
          j: 50,
          k: 61.9,
          l: 7.8,
          m: 15,
        };
      for (const n in L) L[n] *= k;
      const O = [0, 0],
        B = [-L.a, -L.l],
        A = [0, L.m],
        C = meet(B, L.b, A, L.j),
        D = meet(B, L.d, C, L.e),
        E = meet(A, L.k, B, L.c),
        F = meet(E, L.g, D, L.f),
        G = meet(E, L.i, F, L.h);
      const d = 26;
      frame(
        [
          ["O", ...O, pin],
          ["B", ...B, pin],
          ["A", ...A],
          ["C", ...C],
          ["D", ...D],
          ["E", ...E],
          ["F", ...F],
          ["G", ...G, { trace: true }],
        ],
        [
          ["crank", "O", "A", { rps: 0.4, T: 3000, d: 40 }],
          ["link", "A", "C", { d }],
          ["link", "B", "C", { d }],
          ["link", "B", "D", { d }],
          ["link", "C", "D", { d }],
          ["link", "A", "E", { d }],
          ["link", "B", "E", { d }],
          ["link", "E", "F", { d }],
          ["link", "D", "F", { d }],
          ["link", "E", "G", { d }],
          ["link", "F", "G", { d }],
        ]
      );
      note(
        "A walking leg (Jansen's linkage)",
        `Twelve bars turn a circle into a step: the foot runs flat along the ground, then lifts and comes back. Theo Jansen found these lengths for his beach animals.
        <ul><li>It has one way to move: the panel counts it.</li></ul>`
      );
      return [-7, 3.4, -5.4, 2.8];
    },
    "A straight line from circles (Peaucellier)"() {
      ckt.sun = 0;
      // turned so that the line is level: as it swings, the bars rise and the weight does not
      const O = [0, 0],
        t = 0.75,
        A = [Math.sin(t), -1 - Math.cos(t)],
        P = meet(O, 3, A, 1.4),
        n = Math.hypot(...A),
        [i, j] = [A[0] / n, A[1] / n],
        s = P[0] * i + P[1] * j,
        Q = [2 * s * i - P[0], 2 * s * j - P[1]],
        T = [P[0] + Q[0] - A[0], P[1] + Q[1] - A[1]],
        d = 24;
      frame(
        [
          ["O", ...O, pin],
          ["M", 0, -1, pin],
          ["A", ...A],
          ["P", ...P],
          ["Q", ...Q],
          ["T", ...T, { trace: true, m: 5 }],
        ],
        [
          ["link", "M", "A", { d }],
          ["link", "O", "P", { d }],
          ["link", "O", "Q", { d }],
          ["link", "A", "P", { d }],
          ["link", "A", "Q", { d }],
          ["link", "T", "P", { d }],
          ["link", "T", "Q", { d }],
        ]
      );
      note(
        "A straight line from circles (Peaucellier)",
        `Every bar only turns, yet the weight swings along an exactly straight, level line. Before 1864 many thought this could not be done.
        <ul><li>Pull the weight: it will not leave its line.</li><li>It swings because the bars rise and fall; the weight itself stays at one height.</li></ul>`
      );
      return [-3.6, 3.6, -4.4, 0.9];
    },
    "A bridge, and what breaks it"() {
      ckt.sun = 0;
      const J = [],
        S = [],
        n = 6,
        d = 24;
      for (let i = 0; i <= n; i++)
        J.push([
          `b${i}`,
          i - 3,
          0,
          i === 0
            ? pin
            : i === n
              ? { hold: "slide", ang: 0 }
              : i === 3
                ? { m: 1500 }
                : {},
        ]);
      for (let i = 0; i < n; i++) {
        J.push([`t${i}`, i - 2.5, 0.9]);
        S.push(
          ["link", `b${i}`, `b${i + 1}`, { d }],
          ["link", `b${i}`, `t${i}`, { d }],
          ["link", `t${i}`, `b${i + 1}`, { d }]
        );
        if (i) S.push(["link", `t${i - 1}`, `t${i}`, { d }]);
      }
      frame(J, S);
      note(
        "A bridge, and what breaks it",
        `One and a half tonnes hang from the middle. Red bars are pulled, blue ones pushed: the top is pushed together, the bottom pulled apart.
        <ul><li>Double the load on the middle joint. A blue bar bends out long before steel would crush (Euler), and the bridge falls.</li><li>Make that bar thicker and try again. Reset mends it.</li></ul>`
      );
      return [-4, 4, -2.6, 2.4];
    },
    "Beams that bend and ring"() {
      ckt.sun = 0;
      ["steel", "oak", "nylon"].forEach((mat, i) => {
        const y = 2.4 - 1.6 * i;
        frame(
          [
            ["w", -2.5, y, { hold: "pin", stiff: true }],
            ["e", 1.5, y, { m: 0.5 }],
          ],
          [["beam", "w", "e", { mat, d: 30 }]]
        );
      });
      note(
        "Beams that bend and ring",
        `The same rod in steel, oak and nylon, clamped at the left, with half a kilogram on its end.
        <ul><li>Pull an end and let go.</li><li>Click a beam, then <b>Its own tones</b>: the pitches it rings at.</li></ul>`
      );
      return [-3.6, 3.4, -2.6, 3.4];
    },
    "Strings, chains and a flag"() {
      ckt.sun = 0;
      env.lent = [env.air, env.wind];
      setAir(1.204, 7);
      const at = frame(
        [
          ["a", -3, 2.6, pin],
          ["b", 0, 2.6, pin],
          ["c", -3, 1.2, pin],
          ["d", 0, 1.2, pin],
          ["e", 1.2, 2.2, pin],
          ["f", 3, 1.5],
          ["g", 1.4, 0.4, pin],
          ["h", 1.6, -0.5, { m: 1 }],
        ],
        [
          ["cord", "a", "b", { slack: -1, d: 4, mat: "nylon" }],
          ["cord", "c", "d", { slack: 25, d: 14 }],
          ["cord", "e", "f", { slack: 0, d: 3, mat: "nylon" }],
          ["cord", "g", "h", { slack: 0, d: 8, mat: "rubber" }],
        ]
      );
      for (const c of ckt.comps)
        if (c.type === "cord" && c.b === at.f.id) c.n = 24;
      note(
        "Strings, chains and a flag",
        `Four ropes: a tight string, a chain that hangs in a catenary, one that streams in the wind, and a rubber band with a kilogram on it.
        <ul><li>Pull the tight string sideways and let go: the bend runs along it and comes back.</li><li>Click it, then <b>Its own tones</b>: each is a whole multiple of the lowest.</li></ul>`
      );
      return [-3.8, 4.2, -2.2, 3.4];
    },
    "Soft blocks and slopes"() {
      ckt.sun = 0;
      one("slope", -1.6, 1, { w: 3.4, deg: -24, mu: 0.25 });
      one("slope", 1.6, -0.6, { w: 6, deg: 0, mu: 0.5 });
      one("slope", 4.4, 0.3, { w: 2.4, deg: 68, mu: 0.3 });
      one("jelly", -2.4, 2.25, { w: 0.9, h: 0.7, E: 250 });
      one("jelly", 2.6, 0.5, { w: 1, h: 0.8, E: 60 });
      one("jelly", 0.6, 3.6, { w: 0.6, h: 0.9, E: 40, held: true });
      note(
        "Soft blocks and slopes",
        `Blocks of rubber and jelly: red where they are stretched, blue where they are pressed.
        <ul><li>Pull at any of them, or drop one on another.</li><li>Lower the friction of the slope to 0.05, and the block slides faster.</li><li>Make one ten times stiffer.</li></ul>`
      );
      return [-4, 5.6, -1.4, 4.4];
    },
    "A block that rides on a shaking cart"() {
      ckt.sun = 0;
      // two of the same, let go from this side and from that of the farthest that friction can hold
      for (const [y, x] of [
        [2.4, 0.45],
        [0, 0.7],
      ]) {
        const c = addPart("cart", {
          props: { y, M: 2, w: 2.2, h: 0.4, rw: 0.14 },
        });
        state[`${c.id}:x`] = { q: x, w: 0 };
        addPart("slider", {
          parent: c.id,
          props: { m: 1, k: 0, oy: 0.67, mus: 0.5, muk: 0.3 },
        });
        addPart("spring", {
          parent: c.id,
          props: { k: 30, d: -3.6, s: 3.6, side: 0 },
        });
      }
      note(
        "A block that rides on a shaking cart",
        `Only friction carries the block along. Both carts have the same spring; the lower one was let go from farther out.
        <ul><li>The block needs a = ω²A of the cart, with ω² = k/(M + m) = 10 /s². Friction gives at most μ<sub>s</sub>g = 4.9 m/s², so it holds up to A = 0.49 m.</li><li>Above, A = 0.45 m: it holds. Below, A = 0.7 m: it slips, and rubs until the swing is small enough.</li><li>Click a block and see its friction arrow turn round with the cart. Then make μ<sub>s</sub> smaller.</li></ul>`
      );
      return [-4.2, 3.4, -0.6, 3.8];
    },
    "The fastest way down"() {
      ckt.sun = 0;
      const all = { w: 3.2, h: 1.6, mu: 0, r: 0.08, runs: "block" };
      one("track", -2, 2.2, { ...all, shape: "straight" });
      one("track", 2, 2.2, { ...all, shape: "fastest" });
      one("track", -2, -0.6, {
        ...all,
        shape: "straight",
        mu: 0.6,
        runs: "ball,disc,hoop",
      });
      one("track", 2.2, -0.6, {
        ...all,
        w: 3.6,
        h: 1.5,
        R: 0.5,
        mu: 0.8,
        r: 0.07,
        shape: "loop",
        runs: "ball",
      });
      note(
        "The fastest way down",
        `Top: the same drop, straight and along a cycloid. The longer way is quicker, because it gains speed early.
        <ul><li>Bottom left: a ball beats a disc, and a disc a hoop, whatever they weigh.</li><li>Bottom right: a ball needs to start 2.7 radii up to stay on the loop. Lower it to 1.3 m and it falls off.</li></ul>`
      );
      return [-4.2, 4.6, -2, 3.6];
    },
    "Spin: a block that flips, and a top"() {
      ckt.sun = 0;
      one("spinner", -1.8, 0.8, {});
      one("spinner", 1.8, 0.2, {
        kind: "top",
        a: 10,
        c: 2,
        l: 6,
        wa: 0,
        wb: 0,
        wc: 150,
        lean: 25,
      });
      note(
        "Spin: a block that flips, and a top",
        `Nothing touches the block, yet it turns over again and again: turning about the middle one of its three axes is unsteady. What stays is $\\vec{L}$, the blue arrow.
        <ul><li>Spin it about a or c instead: it stays as it is.</li><li>The top does not fall while it spins: its weight turns $\\vec{L}$ sideways. At 60 rad/s it is too slow.</li></ul>`
      );
      return [-3.6, 3.6, -1.6, 3];
    },
    "Waves through slits, and a source that moves"() {
      ckt.sun = 0;
      one("wavetank", -2.3, 1.7, { w: 4.2, scene: "slits", sep: 3, gap: 0.8 });
      one("wavetank", 2.6, 1.7, { w: 4.2, scene: "moving", mach: 0.6 });
      one("wavetank", -2.3, -1.1, { w: 4.2, scene: "mirror" });
      one("wavetank", 2.6, -1.1, { w: 4.2, scene: "slab", n: 1.8 });
      note(
        "Waves through slits, and a source that moves",
        `Four tanks, one equation. Two slits make beams; a moving source crowds its waves ahead of it; a curved mirror makes a beam from a point; a slower layer bends the waves.
        <ul><li>Give the moving source 1.5 times the wave's speed: a cone, as behind a supersonic aircraft.</li></ul>`
      );
      return [-4.8, 5.4, -2.6, 3.2];
    },
    "Where a solid is strained"() {
      ckt.sun = 0;
      one("solid", -2, 1.8, { form: "hole" });
      one("solid", 2, 1.8, { form: "slot" });
      one("solid", -2, -0.6, { form: "arch", h: 1.8, F: 300 });
      one("solid", 2, -0.6, { form: "angle", w: 2, h: 1.8, F: 20 });
      note(
        "Where a solid is strained",
        `Red is strained the most. A small round hole makes the strain beside it three times what it is elsewhere; a flat hole, across the pull, five times. This is why cracks grow, and why windows of aircraft are round.
        <ul><li>Click a plate and change its hole. The numbers are for real steel.</li></ul>`
      );
      return [-4, 4, -1.9, 3];
    },
    "A magnet that sorts isotopes"() {
      ckt.sun = 0;
      drawing(
        [
          ["b", "battery", -10, 4, { eps: 12.2, r: 0.01 }, { r: 3 }],
          ["ac", "ac", -10, 8, { eps: 0.9, f: 0.04, r: 0.01 }, { r: 3 }],
          ["bm", "bcoil", -3, 11, {}, {}],
          ["am", "ammeter", 2, 11],
          ["e", "ground", -10, 0],
          ["e1", "ground", 6, 0],
          ["f", "cup", -3, 5],
          ["ef", "ground", -7, 2],
          ["r", "resistor", 2, 2, { R: 6e6 }, { r: 1 }],
          ["er", "ground", 2, -2],
          ["q", "nmos", 11, 5],
          ["eq", "ground", 11, 0],
          ["l", "lamp", 11, 9, { P: 6, V: 12 }, { r: 1 }],
          ["b2", "battery", 16, 8, { eps: 12 }, { r: 3 }],
          ["e2", "ground", 16, 4],
        ],
        [
          ["b.0", "ac.1"],
          ["ac.0", "bm.0"],
          ["bm.1", "am.0"],
          ["am.1", "e1"],
          ["b.1", "e"],
          ["f.0", "ef"],
          ["f.1", "r.1"],
          ["r.0", "er"],
          ["f.1", "q.0"],
          ["q.2", "eq"],
          ["q.1", "l.0"],
          ["l.1", "b2.0"],
          ["b2.1", "e2"],
        ]
      );
      const tube = addComp("vacuum", 0.6, 6, {
        want: "Mass spectrometer: neon isotopes",
      });
      whenLevels(() => {
        if (!ckt.comps.includes(tube)) return; // another sheet was opened meanwhile
        const B = Vacuum.of(tube);
        // in place of the long screen, a cup 3 mm wide where neon-20 lands at 0.5 T
        const s = B.things.find((f) => f.k === "screen");
        Object.assign(s, { x1: -0.0896, x2: -0.0876 });
        for (const q of B.things) if (q.k === "gun") q.rate = 8;
        Vacuum.kept(tube, B);
      });
      note(
        "A magnet that sorts isotopes",
        `A mass spectrometer, built from both ends. The current swings slowly, so the field in the <b>vacuum chamber</b> does too, and the circles of neon-20 and neon-22 sweep over a narrow cup. The lamp lights as each kind lands in it.
        <ul><li>The cup is the short green screen in the chamber: watch the ions sweep past it.</li><li>Take the AC source away: one field, one isotope.</li></ul>`
      );
      return [-5, 6.2, -1.2, 8.8];
    },
  });
}
