/* What the coil car does once it is built: the scenes, the driver, and what is read off it. */
Car.drive(Electric.OUTPUT);
Car.body({ lever: false, under: "motor" });
const Engine = (() => {
  const { PI, min, max, sin, cos, abs, sqrt } = Math,
    Q = Electric,
    Z = Solids,
    { move, turn, all, size } = Kit.mat;
  let trace = [];
  const make = () => {
      const E = Coils.make();
      E.driver = Coils.driver(E);
      return E;
    },
    of = (name) => Kit.steps.findIndex((s) => s.name === name),
    [HOUSE, GEARS, FRAME, FLOOR, BONNET, BATTERY] = [
      "Housing and bearings",
      "One pair of gears",
      "Frame",
      "Floor, seats and controls",
      "Bonnet",
      "Battery",
    ].map(of);
  /** by hand: the currents are given, and the rotor stands where their field holds it */
  const hand = (th, s, u) => {
    const on = s.lit ? min(1, 40 * u, 12 * (1 - u)) : 0;
    return {
      th,
      i: [0, 1, 2].map((k) => 330 * on * cos(4 * th - (k * 2 * PI) / 3)),
      thd: (th * Coils.GEAR[0]) / Coils.GEAR[1],
      arrows: s.lit ? on : 0,
      gear: 0,
    };
  };
  const scenes = [
    {
      name: "Switched on, sixteen times slower",
      says: "The switches send currents round the coils, always a quarter wave ahead of the magnets.",
      time: 13,
      rate: 0.0625,
      inside: true,
      jump: true,
      graph: true,
      arrows: true,
      hide: (k) => k >= BATTERY && k !== GEARS,
      skip: (p) => p.shell,
      begin: (E) => {
        E.driver.set("go");
        trace = [];
      },
      cam: (E, t) => ({
        a: 0.1 + 0.018 * t,
        e: 0.12,
        d: 640,
        to: [Q.X0, -28, 72],
      }),
    },
    {
      name: "It pulls at once",
      says: "Full torque from standstill. No clutch, no gear changes.",
      time: 5,
      rate: 1,
      jump: true,
      cam: (E, t) => ({
        a: 0.75 + 0.05 * t,
        e: 0.14,
        d: 5200,
        to: [-600, 0, 40],
      }),
    },
    {
      name: "The push on its way to the road, ten times slower",
      says: "Battery, switches, coils, magnets, gears, shaft, differential, wheels.",
      time: 9,
      rate: 0.1,
      jump: true,
      inside: true,
      ghost: (k, p) =>
        k >= FLOOR || k === FRAME
          ? 0.07
          : p.shell
            ? 0.12
            : p.cut && k > GEARS
              ? 0.16
              : undefined,
      cam: (E, t) => ({
        a: 2.15 - 0.03 * t,
        e: 0.45,
        d: 2300,
        to: [-150 - 140 * t, 0, 20],
      }),
    },
    {
      name: "One gear for every speed",
      says: "Above 4 000 turns a minute the magnets use up the battery's voltage, and the pull falls off.",
      time: 7,
      rate: 1,
      jump: true,
      cam: (E, t) => ({
        a: 1.0 + 0.16 * t,
        e: 0.17 + 0.012 * t,
        d: 5600,
        to: [-600, 0, 80],
      }),
    },
    {
      name: "Slowing down, it charges",
      says: "The same coils now make current. The car's motion goes back into the battery.",
      time: 9,
      rate: 1,
      jump: true,
      begin: (E) => {
        E.driver.set("slow");
        E.back0 = E.books.battery;
      },
      cam: (E, t) => ({
        a: 0.55 + 0.04 * t,
        e: 0.2,
        d: 5400,
        to: [-600, 0, 60],
      }),
    },
  ];
  function run(E, T, quick) {
    Coils.run(E, T, (E, dt) => {
      E.driver.act(dt);
      if (!quick) trace.push([E.t, ...E.i]);
    });
    while (trace.length && trace[0][0] < E.t - 0.16) trace.shift();
  }
  // arrows for the flux: up through a tooth, round the steel, and back through another
  const arrow = Z.push(
    [
      [-2.4, 0],
      [2.4, 0],
      [2.4, 0.62],
      [6.2, 0.62],
      [0, 1],
      [-6.2, 0.62],
      [-2.4, 0.62],
    ],
    0,
    3
  );
  function extra(items, E, s) {
    const on = s ? (s.arrows ? 1 : 0) : (E.arrows ?? 0);
    if (!on) return;
    const x = Q.X0 + Q.HALF + 17,
      flux = Array.from({ length: 12 }, (_, k) => Coils.tooth(k, E.th, E.i)),
      top = 0.0043,
      put = (at, a, y, f) => {
        const u = min(1.15, abs(f) / top) * on;
        if (u < 0.06) return;
        // the outline's up is the arrow's way; it lies in the plane of the sheets
        const m = all(
          move(x, 0, Q.AX),
          turn(0, a),
          move(0, at, y),
          turn(0, f > 0 ? -PI / 2 : PI / 2),
          move(0, 0, -0.5 * 27 * u),
          [0, 1, 0, 0, 0, 0, 27 * u, 0, 1, 0, 0, 0, 0, 0, 0, 1]
        );
        items.push({
          mesh: arrow,
          m,
          colour: f > 0 ? [0.9, 0.1, 0.1, 0, 0.5] : [0.1, 0.25, 0.9, 0, 0.5],
          glow: 0.35,
          two: true,
        });
      };
    flux.forEach((f, k) => put(84, Q.way(k), 0, f));
    // in the ring outside, what the teeth send in adds up; the mean of it is none
    let sum = 0;
    const ring = flux.map((f) => (sum += f)),
      mean = ring.reduce((a, b) => a + b, 0) / 12;
    ring.forEach((f, k) => {
      const a = (Q.way(k) + Q.way(k + 1)) / 2,
        g = f - mean,
        u = min(1.15, abs(g) / top) * on;
      if (u < 0.06) return;
      const m = all(
        move(x - 14, 0, Q.AX),
        turn(0, a),
        move(0, 105, 0),
        g > 0 ? turn(0, PI) : Kit.mat.id(),
        move(0, 0, -0.5 * 26 * u),
        [0, 1, 0, 0, 0, 0, 26 * u, 0, 1, 0, 0, 0, 0, 0, 0, 1]
      );
      items.push({
        mesh: arrow,
        m,
        colour: [0.55, 0.12, 0.55, 0, 0.5],
        glow: 0.35,
        two: true,
      });
    });
  }
  function graph(E, box) {
    const g = box.getContext("2d"),
      w = box.width,
      h = box.height,
      t1 = E.t,
      span = 0.16,
      X = (t) => w - 14 - ((w - 70) * (t1 - t)) / span,
      Y = (i) => h / 2 + 6 - ((h - 70) / 2) * (i / 420);
    g.clearRect(0, 0, w, h);
    g.font = "15px 'Cambria Math', Cambria, serif";
    g.fillStyle = "#445";
    g.strokeStyle = "#8884";
    for (const i of [-400, 0, 400]) {
      g.beginPath();
      g.moveTo(52, Y(i));
      g.lineTo(w - 14, Y(i));
      g.stroke();
      g.fillText(i, 12, Y(i) + 5);
    }
    g.fillText("current in each group, ampere", 10, 18);
    g.fillText("the last 0.16 s", w - 110, h - 8);
    ["#c96a0c", "#23804a", "#6a45ad"].forEach((c, k) => {
      g.strokeStyle = c;
      g.lineWidth = 2.4;
      g.beginPath();
      trace.forEach((p, n) =>
        (n ? g.lineTo : g.moveTo).call(g, max(52, X(p[0])), Y(p[1 + k]))
      );
      g.stroke();
      const z = trace.at(-1);
      if (z) {
        g.fillStyle = c;
        g.beginPath();
        g.arc(X(z[0]), Y(z[1 + k]), 4.5, 0, 7);
        g.fill();
      }
    });
  }
  function gauges(E, s, $) {
    if (!s) return;
    const power = (E.volts * E.amps) / 1000,
      last = s.name.startsWith("Slowing");
    $("dials").innerHTML = [
      [Math.round((E.w * 9.549) / 10) * 10, "turns a minute"],
      [Math.round(abs(E.v) * 3.6), "km/h"],
      [Math.round(E.torque), "N·m on the shaft"],
      last
        ? [Math.round((E.back0 - E.books.battery) / 1000), "kJ given back"]
        : [Math.round(power), "kW from the battery"],
    ]
      .map(([v, n]) => `<div><b>${v}</b>${n}</div>`)
      .join("");
    $("graph").hidden = !s.graph;
    if (s.graph) graph(E, $("graph"));
  }
  /** places at which to look whether anything stands in anything */
  const poses = () =>
    [0, 0.13, 0.31, 0.52, 1.1, 2.3].map((th) => ({
      th,
      i: [0, 0, 0],
      thd: (th * 20) / 32,
      thw: (((th * 20) / 32) * 11) / 41,
      thf: 0.3,
      gear: 0,
    }));
  return { make, run, hand, scenes, extra, gauges, poses, bench: [330, 0, 0] };
})();
