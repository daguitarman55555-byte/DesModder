/* What the petrol car does once it is built: the scenes, the driver, and what is read off it. */
Car.drive(-790);
Car.body();
const Engine = (() => {
  const { PI, min, max, sin, cos, abs } = Math,
    P = Petrol,
    Z = Solids,
    { move, turn, all, size } = Kit.mat,
    B = (Motor.SIZE.bore * 1000) / 2;
  let who = null,
    loop = [];
  const make = () => {
      const E = Motor.make();
      E.driver = Motor.driver(E);
      return E;
    },
    of = (name) => Kit.steps.findIndex((s) => s.name === name),
    [BOX, FRAME, FLOOR, BODY, WINGS, BONNET, STARTER] = [
      "Gearbox: the first shafts",
      "Frame",
      "Floor, seats and controls",
      "Body",
      "Wings, lamps and screen",
      "Bonnet",
      "Starter motor",
    ].map(of);
  const gas = Z.rod(B - 0.5, 0, 1, 48),
    flash = Z.ball(5);
  /** the engine by hand: only the crank is given, the rest follows */
  const hand = (th, s, u) => ({
    th,
    thg: s.box ? s.box * u : 0,
    thd: 0,
    clutch: 1,
    pedal: 0,
    gear: s.lever ? [0, 1, 2, 3, 4, 5, 0][min(6, Math.floor(u * 7))] : 0,
  });
  const drift =
    (a, e, d, z, x, k = 0.03) =>
    (E, t) => ({ a: a + k * t, e, d: d * 1000, to: [x, 0, z] });
  const scenes = [
    {
      name: "The starter turns it, then it runs by itself",
      says: "Air and petrol go in, a spark lights them, and the hot gas pushes the pistons.",
      time: 5,
      rate: 1,
      hide: (k) => k === BONNET,
      begin: (E) => E.driver.set("start"),
      cam: drift(0.9, 0.42, 2.7, 130, 60, 0.05),
    },
    {
      name: "Sawn open, twenty times slower",
      says: "In, squeeze, burn, out. One cylinder after another: 1, 3, 4, 2.",
      time: 15,
      rate: 0.05,
      saw: true,
      inside: true,
      jump: true,
      graph: true,
      hide: (k) => k >= BOX || k === STARTER,
      cam: (E, t) => ({
        a: PI / 2 - 0.32 + 0.02 * t,
        e: 0.12,
        d: 1330,
        to: [70, 0, 150],
      }),
      begin: () => (loop = []),
    },
    {
      name: "First gear",
      says: "The clutch slides until engine and wheels agree. The nose lifts as it pulls.",
      time: 5.5,
      rate: 1,
      jump: true,
      begin: (E) => E.driver.set("go"),
      cam: (E, t) => ({
        a: 0.75 + 0.05 * t,
        e: 0.14,
        d: 5200,
        to: [-600, 0, 40],
      }),
    },
    {
      name: "The push on its way to the road, ten times slower",
      says: "Crank, clutch, gears, shaft, differential, wheels.",
      time: 9,
      rate: 0.1,
      jump: true,
      inside: true,
      ghost: (k, p) =>
        k >= FLOOR || k === FRAME ? 0.07 : p.cut && k >= BOX ? 0.16 : undefined,
      skip: () => false,
      cam: (E, t) => ({
        a: 2.15 - 0.03 * t,
        e: 0.42,
        d: 2500,
        to: [-300 - 130 * t, 0, 20],
      }),
    },
    {
      name: "Through the gears",
      says: "Each gear up trades pull for speed.",
      time: 13,
      rate: 1,
      jump: true,
      cam: (E, t) => ({
        a: 1.0 + 0.13 * t,
        e: 0.17 + 0.012 * t,
        d: 5600,
        to: [-600, 0, 80],
      }),
    },
    {
      name: "And it stops",
      says: "The brakes turn its motion into heat. The engine runs on.",
      time: 7,
      rate: 1,
      jump: true,
      begin: (E) => E.driver.set("stop"),
      cam: (E, t) => ({
        a: 0.55 + 0.04 * t,
        e: 0.2,
        d: 5400,
        to: [-600, 0, 60],
      }),
    },
  ];
  function run(E, T, quick) {
    const slow = E.w * T < 1.5;
    Motor.run(
      E,
      T,
      (E, dt) => {
        E.driver.act(dt);
        if (!quick && slow) {
          const c = Motor.stroke(E.th, 0);
          if (!loop.length || abs(c - loop.at(-1)[2]) > 0.02)
            loop.push([Motor.volume(E.th) * 1e6, E.gas[0].p / 1e5, c]);
        }
      },
      quick ? 1.6 : 0.8
    );
    if (loop.length > 1300) loop.splice(0, loop.length - 1300);
  }
  const heat = (T) => {
    // from a cool blue over orange to nearly white
    const u = max(0, min(1, (T - 350) / 2100)),
      at = [
        [0.45, 0.68, 0.95],
        [0.95, 0.55, 0.25],
        [1, 0.75, 0.3],
        [1, 0.97, 0.85],
      ],
      k = min(2.999, u * 3),
      i = Math.floor(k),
      f = k - i;
    return [0, 1, 2].map((j) => at[i][j] + (at[i + 1][j] - at[i][j]) * f);
  };
  function extra(items, E, s) {
    if (!s?.saw) return;
    P.CYL.forEach((x, i) => {
      const top = Motor.slider(E.th + Motor.PIN[i]).z * 1000 + 30,
        g = E.gas[i];
      items.push({
        mesh: gas,
        m: all(move(x, 0, top), size(1, 1, max(0.3, P.HEAD - top))),
        colour: [...heat(g.T), 0, 1],
        glow: 0.62,
        alpha: 0.82,
        saw: 0,
      });
      const c = Motor.stroke(E.th, i),
        to = 4 * PI - c;
      if (min(c, to) < 0.16)
        items.push({
          mesh: flash,
          m: move(x, -4, P.HEAD + 5),
          colour: [1, 0.95, 0.6, 0, 1],
          glow: 1,
        });
    });
  }
  function graph(E, box) {
    const g = box.getContext("2d"),
      w = box.width,
      h = box.height,
      X = (v) => 46 + ((w - 60) * v) / 560,
      Y = (p) => h - 34 - ((h - 60) * p) / 40;
    g.clearRect(0, 0, w, h);
    g.font = "15px 'Cambria Math', Cambria, serif";
    g.strokeStyle = "#8884";
    g.lineWidth = 1;
    g.fillStyle = "#445";
    for (const p of [0, 10, 20, 30]) {
      g.beginPath();
      g.moveTo(X(0), Y(p));
      g.lineTo(w - 14, Y(p));
      g.stroke();
      g.fillText(p, 14, Y(p) + 5);
    }
    g.fillText("pressure, bar", 10, 18);
    g.fillText("volume, cm³", w - 92, h - 10);
    for (const v of [100, 300, 500]) g.fillText(v, X(v) - 10, h - 14 + 0 * v);
    const tint = ["#d9480f", "#5c636a", "#1971c2", "#6741d9"];
    g.lineWidth = 2.6;
    g.lineJoin = "round";
    for (let i = 1; i < loop.length; i++) {
      const [a, b] = [loop[i - 1], loop[i]];
      if (b[2] < a[2]) continue;
      g.strokeStyle = tint[min(3, Math.floor(b[2] / PI))];
      g.beginPath();
      g.moveTo(X(a[0]), Y(a[1]));
      g.lineTo(X(b[0]), Y(b[1]));
      g.stroke();
    }
    const z = loop.at(-1);
    if (z) {
      g.fillStyle = "#111";
      g.beginPath();
      g.arc(X(z[0]), Y(z[1]), 5, 0, 7);
      g.fill();
    }
  }
  function gauges(E, s, $) {
    if (!s) return;
    const power = (E.torque * E.w) / 1000;
    $("dials").innerHTML = [
      [Math.round((E.w * 9.549) / 10) * 10, "turns a minute"],
      [Math.round(abs(E.v) * 3.6), "km/h"],
      [E.gear || "–", "gear"],
      [Math.round(power), "kW at the crank"],
    ]
      .map(([v, n]) => `<div><b>${v}</b>${n}</div>`)
      .join("");
    $("graph").hidden = !s.graph;
    if (s.graph) graph(E, $("graph"));
  }
  /** places at which to look whether anything stands in anything */
  const poses = () =>
    [0, 0.7, 1.9, 3.3, 5.1, 7.4, 9.6, 11.2].map((th, i) => {
      const g = i % 6,
        thg = th * 1.3,
        thd = g ? thg / Motor.ratio(g) : 0.4;
      return {
        th,
        thg,
        thd,
        thw: (thd * 11) / 41,
        thf: 0.3,
        clutch: 1,
        pedal: i / 7,
        gear: g,
        starter: !(i % 2),
      };
    });
  return { make, run, hand, scenes, extra, gauges, poses };
})();
