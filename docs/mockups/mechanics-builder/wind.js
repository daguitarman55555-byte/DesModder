/*
 * Air and water that flow past things: a tunnel with a body in it, where the flow is
 * worked out by tunnel-worker.js, and a wind turbine whose blades meet the board's wind.
 */
const Tunnel = (() => {
  const VIEWS = {
      spin: "how it turns",
      speed: "how fast it is",
      pressure: "its pressure",
    },
    BODIES = {
      circle: "a cylinder",
      square: "a square bar",
      plate: "a plate",
      wing: "a wing (NACA 0012)",
      drop: "a teardrop",
      pair: "two cylinders",
    },
    CELLS = 36e3; // fine enough for a body of 20 cells, quick enough for 60 a second
  let worker = null,
    tries = 0;
  const live = new Map();
  /** what the solver needs: cells, body, Reynolds number */
  function config(c) {
    const p = c.props,
      ny = Math.round(Math.sqrt((CELLS * p.h) / p.w)),
      nx = Math.round((ny * p.w) / p.h),
      D = (ny * Math.min(70, Math.max(5, p.size))) / 100;
    return {
      nx,
      ny,
      D,
      Re: Math.min(1000, Math.max(1, p.Re)),
      shape: p.shape ?? "circle",
      deg: p.deg,
      at: [Math.max(0.24 * nx, Math.min(0.4 * nx, 1.7 * D)), ny / 2 + 0.5],
      U: 0.08,
    };
  }
  function start() {
    worker = new Worker(`tunnel-worker.js?${Date.now()}`);
    worker.onmessage = ({ data }) => {
      const T = live.get(data.id);
      if (!T || T.key !== data.key) return data.pic.close();
      T.pic?.close();
      const outline = data.outline ?? T.outline;
      Object.assign(T, data, { outline, busy: false });
    };
    worker.onerror = (e) => {
      console.warn("tunnel:", e.message);
      if (tries++ > 3) return;
      worker.terminate();
      worker = null;
      live.clear();
    };
  }
  /** asks for the next picture, if the last one has come */
  function ask(c, dt) {
    if (!worker) {
      if (tries > 3) return null;
      start();
    }
    const cfg = config(c),
      { Re, ...rest } = cfg,
      key = JSON.stringify(rest);
    let T = live.get(c.id);
    if (!T || T.key !== key) {
      T?.pic?.close();
      live.set(c.id, (T = { key, cfg, owe: 0 }));
    }
    const view = c.props.view ?? "spin";
    // the wind passes the body once in half a second of the page
    T.owe = Math.min(24, T.owe + (dt / 0.5) * (cfg.D / cfg.U));
    if (T.busy || (T.pic && T.owe < 1 && view === T.view)) return T;
    const steps = Math.floor(T.owe);
    T.owe -= steps;
    T.busy = true;
    T.view = view;
    worker.postMessage({ id: c.id, key, cfg, steps, view });
    return T;
  }
  /** forget tunnels that are no longer on the page */
  function sweep() {
    for (const [id, T] of live)
      if (!ckt.comps.some((c) => c.id === id && c.type === "tunnel")) {
        T.pic?.close();
        live.delete(id);
        worker?.postMessage({ id, gone: true });
      }
  }
  function draw(c, X, Y, k, dt) {
    const T = ask(c, playing ? dt : 0),
      p = c.props,
      w = p.w * k,
      h = p.h * k,
      x0 = X - w / 2,
      y0 = Y - h / 2,
      o = octx;
    o.save();
    if (T?.pic) {
      o.imageSmoothingEnabled = true;
      o.imageSmoothingQuality = "high";
      o.drawImage(T.pic, x0, y0, w, h);
      const { nx, ny } = T.cfg,
        s = w / nx,
        px = (x, y) => [x0 + (x - 0.5) * s, y0 + h - (y - 0.5) * (h / ny)];
      if (layers.water) {
        o.fillStyle =
          p.view === "speed" ? "rgba(255,255,255,0.75)" : "rgba(30,41,59,0.55)";
        const r = Math.max(0.8, Math.min(1.6, k * 0.07));
        for (let i = 0; i < T.specks.length; i += 2) {
          const [x, y] = px(T.specks[i], T.specks[i + 1]);
          o.fillRect(x - r, y - r, 2 * r, 2 * r);
        }
      }
      o.fillStyle = "#4a5766";
      o.strokeStyle = "#1f2933";
      o.lineWidth = 1.4;
      for (const q of T.outline ?? []) {
        o.beginPath();
        q.forEach((e, i) => o[i ? "lineTo" : "moveTo"](...px(...e)));
        o.closePath();
        o.fill();
        o.stroke();
      }
      if (layers.forces && T.outline && T.age > 1) {
        const [x, y] = px(...T.cfg.at),
          z = Math.min(0.3 * h, 40);
        pointer(x, y, x + z * clampTo(T.now[0], 2.2), y, "#c05621");
        pointer(x, y, x, y - z * clampTo(T.now[1], 2.2), "#2f855a");
      }
    }
    o.strokeStyle = ckt.sel.has(c.id) ? SEL : INK;
    o.lineWidth = 2.2;
    o.beginPath();
    o.moveTo(x0, y0);
    o.lineTo(x0 + w, y0);
    o.moveTo(x0, y0 + h);
    o.lineTo(x0 + w, y0 + h);
    o.stroke();
    o.restore();
    if (layers.labels && k > 5 && T?.pic) {
      o.fillStyle = "#4a5568";
      o.font = `${Math.min(14, 0.8 * k)}px system-ui`;
      o.textAlign = "center";
      o.textBaseline = "middle";
      const n = (x) => x.toFixed(2);
      o.fillText(
        T.age < 12
          ? "the flow is settling"
          : `drag ${n(T.cd)}, lift ${n(T.cl)}${T.St ? `, beat ${T.St.toFixed(3)}` : ""}`,
        X,
        y0 + h + 0.8 * k
      );
    }
  }
  const clampTo = (x, m) => Math.max(-m, Math.min(m, x));
  function pointer(x, y, a, b, colour) {
    const L = Math.hypot(a - x, b - y);
    if (L < 4) return;
    const [i, j] = [(a - x) / L, (b - y) / L],
      o = octx;
    o.strokeStyle = o.fillStyle = colour;
    o.lineWidth = 2.4;
    o.beginPath();
    o.moveTo(x, y);
    o.lineTo(a - 7 * i, b - 7 * j);
    o.stroke();
    o.beginPath();
    o.moveTo(a, b);
    o.lineTo(a - 9 * i + 4 * j, b - 9 * j - 4 * i);
    o.lineTo(a - 9 * i - 4 * j, b - 9 * j + 4 * i);
    o.fill();
  }
  return { VIEWS, BODIES, live, draw, sweep, config };
})();
/*
 * The blades, ring by ring (Glauert's blade element momentum theory): the push on each
 * ring of blade is what slows and turns the air through it. The angle of the air on
 * each ring is found by halving (Ning 2014), with Prandtl's loss at the tips.
 */
const Blades = (() => {
  const B = 3,
    FAST = 6, // built for tips six times as fast as the wind
    HUB = 0.15,
    N = 18,
    STALL = (13 * Math.PI) / 180,
    BEST = (7 * Math.PI) / 180;
  /** lift and drag of the blade's section at an angle to the air */
  function foil(a) {
    const s = Math.sin(a),
      k = 1 / (1 + Math.exp((Math.abs(a) - STALL) / 0.035)); // 1 before it stalls
    return [
      k * 2 * Math.PI * s + (1 - k) * 2 * s * Math.cos(a),
      0.012 + (1 - k) * 2 * s * s,
    ];
  }
  const lift0 = foil(BEST)[0];
  const rings = Array.from({ length: N }, (_, i) => {
    const r = HUB + ((1 - HUB) * (i + 0.5)) / N,
      phi = (2 / 3) * Math.atan(1 / (FAST * r));
    return {
      r,
      chord: (8 * Math.PI * r * (1 - Math.cos(phi))) / (B * lift0),
      twist: phi - BEST,
    };
  });
  /** torque / (½ρV²·πR²·R) at tip speed λ times the wind's */
  function torque(lam) {
    let sum = 0;
    for (const { r, chord, twist } of rings) {
      const sig = (B * chord) / (2 * Math.PI * r),
        x = Math.max(1e-3, lam * r);
      const at = (phi) => {
        const s = Math.sin(phi),
          c = Math.cos(phi),
          [cl, cd] = foil(phi - twist),
          cn = cl * c + cd * s,
          ct = cl * s - cd * c,
          F = Math.max(
            1e-4,
            (2 / Math.PI) *
              Math.acos(Math.exp((-B * (1 - r)) / (2 * r * Math.max(1e-6, s))))
          ),
          k = (sig * cn) / (4 * F * s * s),
          kt = (sig * ct) / (4 * F * s * c);
        let a = k / (1 + k);
        if (k > 2 / 3) {
          // past what momentum alone can say: Glauert's measured curve (Buhl's form)
          const g1 = 2 * F * k - (10 / 9 - F),
            g2 = Math.max(1e-9, 2 * F * k - F * (4 / 3 - F)),
            g3 = 2 * F * k - (25 / 9 - 2 * F);
          a =
            Math.abs(g3) < 1e-6
              ? 1 - 1 / (2 * Math.sqrt(g2))
              : (g1 - Math.sqrt(g2)) / g3;
        }
        const b = kt / (1 - kt);
        return { a, b, ct, s, c, res: s / (1 - a) - (c / x) * (1 - kt) };
      };
      let lo = 1e-4,
        hi = Math.PI / 2 - 1e-4;
      if (at(lo).res * at(hi).res > 0) continue;
      const up = at(hi).res > 0;
      for (let i = 0; i < 46; i++) {
        const m = (lo + hi) / 2;
        at(m).res > 0 === up ? (hi = m) : (lo = m);
      }
      const z = at((lo + hi) / 2),
        w2 = ((1 - z.a) / z.s) ** 2; // the air's speed over the blade, squared
      sum += ((B * chord * z.ct * w2 * r) / Math.PI) * ((1 - HUB) / N);
    }
    return sum;
  }
  let table = null;
  const STEP = 0.1,
    MOST = 16;
  function Cq(lam) {
    table ??= Float64Array.from({ length: MOST / STEP + 2 }, (_, i) =>
      torque(i * STEP)
    );
    const x = Math.min(MOST, Math.max(0, lam)) / STEP,
      i = Math.floor(x);
    return table[i] + (x - i) * (table[i + 1] - table[i]);
  }
  /** the wind's torque on a turbine now */
  function drive(c) {
    const R = c.props.Rt,
      blow = env.wind + Room.flow(c.x, c.y)[0],
      V = Math.abs(blow),
      way = blow < 0 ? -1 : 1,
      om = way * (c.S?.om ?? 0);
    if (!(V > 0 && env.air > 0)) return 0;
    return way * 0.5 * env.air * Math.PI * R ** 3 * V * V * Cq((om * R) / V);
  }
  return { Cq, drive, rings, foil };
})();
// ---------------------------------------------------------------- the two parts
{
  const n = (label, unit, def, min) => ({ label, unit, def, min: min ?? 0 });
  Hydro.PARTS.tunnel = {};
  Object.assign(Circuit.PARTS, {
    tunnel: {
      name: "Flow tunnel",
      pins: [],
      group: "Water and pipes",
      props: {
        w: n("width", "steps", 24, 6),
        h: n("height", "steps", 10, 3),
        size: n("body's size", "% of the height", 16, 5),
        deg: n("tilted against the flow", "°", 0, -180),
        Re: n("Reynolds number (1 to 1000)", "", 150, 1),
        U: n("speed of the flow", "m/s", 1, 1e-6),
        d: n("body's true size", "mm", 10, 1e-6),
        rho: n("density", "kg/m³", 1.204, 1e-6),
      },
    },
    windmill: {
      name: "Wind turbine",
      pins: [
        [-1, -5],
        [1, -5],
      ],
      group: "Machines",
      props: {
        Rt: n("blade length", "m", 1, 0.05),
        K: n("generator constant K", "N·m/A", 0.6, 0),
        R: n("winding resistance", "Ω", 0.5, 1e-3),
        L: n("winding inductance", "H", 0.01, 1e-9),
        mf: n("mass of the blades", "kg", 1.2, 1e-6),
        b: n("bearing friction", "N·m·s", 0.002, 0),
      },
    },
  });
}
Object.assign(SYM, {
  tunnel(c) {
    c.rect(-1.8, -1, 3.6, 2);
    c.moveTo(-0.2, 0);
    c.arc(-0.55, 0, 0.35, 0, 7);
    for (const [y, s] of [
      [0.65, 1],
      [-0.65, -1],
    ]) {
      c.moveTo(-1.7, y);
      c.lineTo(-0.6, y);
      c.bezierCurveTo(0.2, y, 0.3, 0, 0.7, 0.1 * s);
      c.bezierCurveTo(1.1, 0.2 * s, 1.2, 0.5 * s, 1.7, 0.4 * s);
    }
  },
  windmill(c, o, S) {
    const R = (o.props?.Rt ?? 0.4) / ckt.u,
      a = S?.ang ?? 0.5;
    line(c, -0.12, 0, -0.3, -4);
    line(c, 0.12, 0, 0.3, -4);
    c.rect(-1.3, -4.6, 2.6, 0.6);
    line(c, -1, -5, -1, -4.6);
    line(c, 1, -5, 1, -4.6);
    c.moveTo(0.22, 0);
    c.arc(0, 0, 0.22, 0, 7);
    // blades as they are worked out: chord and place of every ring
    c.stroke();
    c.fillStyle = "#dbe4ee";
    for (let k = 0; k < 3; k++) {
      const t = a + (k * 2 * Math.PI) / 3,
        q = Blades.rings,
        at = (r, y) => [
          R * (r * Math.cos(t) - y * Math.sin(t)),
          R * (r * Math.sin(t) + y * Math.cos(t)),
        ];
      c.beginPath();
      c.moveTo(...at(0.05, 0.02));
      for (const e of q) c.lineTo(...at(e.r, 0.3 * e.chord));
      c.lineTo(...at(1, 0));
      for (const e of [...q].reverse()) c.lineTo(...at(e.r, -0.7 * e.chord));
      c.lineTo(...at(0.05, -0.02));
      c.closePath();
      c.fill();
      c.stroke();
    }
    c.beginPath();
  },
});
Object.assign(CKT_HELP, {
  tunnel:
    "Fluid flows past a body, worked out anew in every cell: the Navier–Stokes equations in two dimensions. What the flow does depends only on the Reynolds number: speed times size over viscosity. Below about 47 the wake of a cylinder is still; above, it beats.",
  windmill:
    "Turns in the board's wind: set wind and air density at the top. The load decides how fast it spins, and that how much it takes from the wind.",
});
{
  const R = String.raw;
  Object.assign(MATTER_EQS, {
    tunnel: [
      [
        "What every speck of fluid obeys (Navier and Stokes)",
        R`\rho\left(\frac{\partial\vec{v}}{\partial t}+\left(\vec{v}\cdot\nabla\right)\vec{v}\right)=-\nabla p+\mu\nabla^{2}\vec{v},\qquad \nabla\cdot\vec{v}=0`,
      ],
      ["The number that decides", R`\mathrm{Re}=\frac{\rho Ud}{\mu}`],
      [
        "Drag and lift on each metre of the body",
        R`F_{D}=\frac{1}{2}C_{D}\rho U^{2}d,\qquad F_{L}=\frac{1}{2}C_{L}\rho U^{2}d`,
      ],
      ["The beat of the wake (Strouhal)", R`\mathrm{St}=\frac{fd}{U}`],
    ],
    windmill: [
      [
        "What it takes from the wind",
        R`P=\frac{1}{2}C_{P}\rho\pi R^{2}v^{3},\qquad C_{P}\le\frac{16}{27}`,
      ],
      ["Speed of the tips", R`\lambda=\frac{\omega R}{v}`],
      [
        "Wind, generator and bearing on one shaft",
        R`J\frac{d\omega}{dt}=\frac{C_{P}}{2\lambda}\rho\pi R^{3}v^{2}+Ki-b\omega`,
      ],
    ],
  });
}
function windPanel(c, row) {
  if (c.type !== "tunnel") return;
  for (const [k, words, list, first] of [
    ["shape", "body", Tunnel.BODIES, "circle"],
    ["view", "colours show", Tunnel.VIEWS, "spin"],
  ]) {
    const el = document.createElement("select");
    for (const [v, name] of Object.entries(list))
      el.append(new Option(name, v, false, v === (c.props[k] ?? first)));
    el.onchange = () => {
      remember();
      c.props[k] = el.value;
    };
    row(words, el);
  }
}
/** how much of the tunnel's height the body stands in the way of, % */
function blocks(c, T) {
  const y = (T.outline ?? []).flat().map((q) => q[1]);
  return y.length
    ? (100 * (Math.max(...y) - Math.min(...y))) / T.cfg.ny
    : c.props.size;
}
function windLive(c, lines) {
  const p = c.props;
  if (c.type === "tunnel") {
    const T = Tunnel.live.get(c.id),
      q = 0.5 * p.rho * p.U ** 2 * p.d * 1e-3,
      mu = (p.rho * p.U * p.d * 1e-3) / Tunnel.config(c).Re;
    lines.push(`viscosity ${mu.toExponential(2)} Pa·s goes with these`);
    if (!T?.pic) return;
    if (T.age < 12) return void lines.push("the flow is settling");
    lines.push(
      `drag     C ${T.cd.toFixed(3)}, ${short(T.cd * q, "N")} a metre`,
      `lift     C ${T.cl.toFixed(3)}, ${short(T.cl * q, "N")} a metre`,
      T.St
        ? `beat     St ${T.St.toFixed(3)}, ${short((T.St * p.U) / p.d / 1e-3, "Hz")}`
        : "beat     none: the wake is still, or has only begun",
      `walls    the body takes up ${blocks(c, T).toFixed(0)} % of the height, so the flow squeezes past: more drag and a quicker beat than in open air`
    );
    if (T.cfg.D < 10)
      lines.push(
        `coarse   the body is only ${T.cfg.D.toFixed(0)} cells across: a larger size is truer`
      );
  }
  if (c.type === "windmill") {
    const V = Math.abs(env.wind + Room.flow(c.x, c.y)[0]), // the same air that drives it
      om = Math.abs(c.S?.om ?? 0),
      lam = V ? (om * p.Rt) / V : 0,
      all = 0.5 * env.air * Math.PI * p.Rt ** 2 * V ** 3;
    if (!all) return void lines.push("no wind: set wind and air at the top");
    lines.push(
      `wind has ${short(all, "W")}, no wheel can take more than 59.3 %`,
      `takes    ${(100 * lam * Blades.Cq(lam)).toFixed(1)} %: ${short(all * lam * Blades.Cq(lam), "W")}`,
      `tips     ${lam.toFixed(2)} times the wind`
    );
  }
}
/** the board's wind and air, shown in their boxes too */
function setAir(air, wind) {
  Object.assign(env, { air, wind });
  document.getElementById("air").value = air;
  document.getElementById("wind").value = wind;
}
Object.assign(CIRCUIT_PRESETS, {
  "A wake that beats"() {
    ckt.sun = 0;
    drawing([["t", "tunnel", 0, 0, { w: 34, h: 14, size: 14, Re: 150 }]], []);
    presetNote = {
      title: "A wake that beats",
      html: `Eddies leave the cylinder from above and below in turn. Each one pushes it the other way, so it is shaken across the flow: this is why wires sing in the wind.
        <ul><li>Set the Reynolds number to 30: the wake is still.</li><li>Try the other bodies: the teardrop has the least drag for its height.</li><li>Tilt the wing by 8°, then by 25°: the flow lets go of it, and it stalls.</li></ul>`,
    };
    return [-4.8, 4.8, -2.6, 2.6];
  },
  "Wind that charges a battery"() {
    ckt.sun = 0;
    env.lent = [env.air, env.wind];
    setAir(1.204, 8);
    drawing(
      [
        ["w", "windmill", 6, 6, { Rt: 1.2 }],
        ["a", "ammeter", -2, 0, {}, { r: 2 }],
        ["d", "diode", 2, 0, {}, { r: 2 }],
        ["b", "battery", -6, -3, { eps: 12, r: 0.3 }, { r: 3 }],
        ["k1", "label", 5, 0],
        ["k2", "label", 7, -7],
        ["k3", "label", -6, -7],
        ["k4", "label", -6, 0],
      ],
      [
        ["w.0", "k1"],
        ["k1", "d.0"],
        ["d.1", "a.0"],
        ["a.1", "k4"],
        ["k4", "b.0"],
        ["w.1", "k2"],
        ["k2", "k3"],
        ["k3", "b.1"],
      ]
    );
    presetNote = {
      title: "Wind that charges a battery",
      html: `The blades spin up until the generator's voltage passes the battery's; then the diode lets the current through, and the battery holds the blades back.
        <ul><li>Halve the wind at the top, to 4 m/s: an eighth of the power is left in it.</li></ul>`,
    };
    return [-3.6, 2.8, -2.4, 3.2];
  },
});
