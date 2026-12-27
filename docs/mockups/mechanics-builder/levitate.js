/*
 * Magnetic levitation on the graph: five benches, each a few centimetres wide,
 * drawn magnified with a scale bar. levitate-core.js holds the physics.
 *
 * Take hold of the magnet and pull: the hand is a spring, so what holds the
 * magnet pulls back. The field lines are the whole field, the magnet's own with
 * everything that answers it, in the plane of the drawing.
 */
const LEV_BOX = [7, 6]; // half width and height of a bench, in grid steps
const levs = new Map(); // id → the running bench
const GRAPHITE = 2200;

/** too warm to superconduct, or in a field past what it bears: 100 T cold, and less the warmer it is */
const levWarm = (p, B = 0) => {
  const t = (p.T ?? 77) / (p.Tc ?? 92);
  return t >= 1 || B > 100 * (1 - t) ** 1.5;
};
/** the field of all else on the plane where a bench stands, T */
const levOuter = (c) => Math.hypot(...(levs.get(c.id)?.W.outer?.B ?? [0]));
/** the running bench of a part, built from what its table says */
function levOf(c) {
  const p = c.props;
  if (p.warm) {
    // files from before the temperature was a number
    p.T = 293;
    delete p.warm;
  }
  // its temperature changes while it runs, so it does not make a new bench
  const key = JSON.stringify({ ...p, T: 0, Tc: 0 }) + g;
  let B = levs.get(c.id);
  if (B?.key === key) {
    if (c.type === "levsuper" && B.W.slab.warm !== levWarm(p, levOuter(c))) {
      B.W.slab.warm = levWarm(p, levOuter(c));
      // the flux that runs through it as it goes cold is caught
      if (!B.W.slab.warm) B.W.cool();
      B.lines = null;
    }
    return B;
  }
  const mm = 1e-3,
    body = p.R && { Br: p.Br, R: p.R * mm, h: p.h * mm };
  B = { key, wide: 0.06, low: 0.008, h: 1 / 1440 };
  if (c.type === "levsuper") {
    B.W = new Lev.World({
      body,
      slab: { kind: p.pin === 0 ? "super" : "pinned", warm: levWarm(p) },
      g: p.flip ? -g : g,
      drag: p.c * mm,
      wobble: 3,
    });
    B.start = [[0, 0, p.z0 * mm], p.lie ? [1, 0, 0] : [0, 0, 1]];
    B.after = () => B.W.cool();
  } else if (c.type === "levdia") {
    const lift = { Br: 1.2, R: 0.02, h: 0.02 },
      W = new Lev.World({
        body,
        slab: { kind: "dia", chi: p.chi * 1e-6, top: p.gap * mm },
        g,
        drag: 2e-5,
        wobble: 4,
      }),
      need = (W.M * g) / W.m,
      mid = (p.gap * mm) / 2;
    // the height at which the lifter alone would carry the weight
    let a = 0.02,
      b = 1;
    for (let i = 0; i < 50; i++) {
      const d = (a + b) / 2;
      if (axisSlope(Lev.diskLoops({ z: d, ...lift }), 0) > need) a = d;
      else b = d;
    }
    B.lifter = a + p.lift * mm;
    W.loops = Lev.diskLoops({ z: mid + B.lifter, ...lift });
    B.W = W;
    B.wide = 0.02;
    B.low = 0.004;
    B.start = [
      [0, 0, mid],
      [0, 0, 1],
    ];
  } else if (c.type === "levsheet") {
    B.W = new Lev.World({
      body,
      slab: { kind: "sheet", sigma: p.sigma * 1e6, d: p.d * mm, v: p.v },
      g,
      rigid: true,
      guide: 40,
      drag: 0.02,
    });
    B.start = [
      [0, 0, 0.02],
      [0, 0, 1],
    ];
  } else if (c.type === "levservo") {
    B.wide = 0.09;
    B.h = 1 / 2880;
    B.low = 0.006;
    B.W = new Lev.World({
      body: { Br: p.Br, R: 0.006, h: 0.01 },
      servo: {
        z: 0.062,
        R: 0.012,
        N: p.N,
        ohm: p.ohm,
        henry: p.henry * mm,
        kp: p.kp,
        kd: p.kd,
        gain: 60,
        aim: p.aim * mm,
        vmax: p.vmax,
        off: p.off,
      },
      g,
      drag: 2e-4,
      wobble: 2,
    });
    B.start = [
      [0.001, 0, p.aim * mm - 0.002],
      [0, 0, 1],
    ];
  } else {
    const R = 0.014,
      h = 0.006,
      M = p.mass * mm,
      m = (0.4 * Math.PI * R * R * h) / Lev.MU0;
    B.wide = 0.12;
    B.h = 1 / 5760;
    B.low = 0.028;
    B.base = { z: -0.01, Br: p.Br, R: 0.05, h: 0.02, hole: 0.0225 };
    B.W = new Lev.World({
      body: {
        m,
        M,
        R,
        h,
        I3: 0.5 * M * R * R,
        I1: 1.1 * M * ((R * R) / 4 + (h * h) / 12),
        spin: 2 * Math.PI * p.f,
      },
      loops: Lev.diskLoops(B.base),
      g,
      drag: 1e-4,
      fade: p.fade / 100,
    });
    // let go where the pull of gravity is balanced, leaning a little
    let z = 0.053;
    for (let k = 0.045; k < 0.075; k += 1e-4)
      if (-axisSlope(B.W.loops, k) * m > M * g) z = k;
    B.start = [
      [0.0004, 0, z],
      [0.02, 0, -1],
    ];
  }
  B.tall = (B.wide * LEV_BOX[1]) / LEV_BOX[0];
  B.W.room = [B.wide / 2, B.tall - B.low];
  B.restart = () => {
    B.W.put(...B.start);
    B.W.i = B.W.servo ? B.W.holding(B.W.servo.aim) : 0;
    B.after?.();
    B.lines = null;
    B.phase = 0;
  };
  B.restart();
  levs.set(c.id, B);
  return B;
}
/** dB_z/dz of level loops on their axis */
function axisSlope(loops, z) {
  const e = 1e-5,
    at = (z) => {
      const o = [0, 0, 0];
      for (const [x, cz, a, I] of loops) Lev.loop(o, [x, 0, z], x, cz, a, I);
      return o[2];
    };
  return (at(z + e) - at(z - e)) / (2 * e);
}
function resetLevitation() {
  levs.clear();
}
/** the servo's controller feeds its coil from the wires, if any are joined: it can
 * give no more volts than they do, and draws from them the watts the coil takes */
function feedServo(c, B, joules, dt) {
  const board = ckt.board,
    b = ckt.at?.get(c.id),
    servo = B.W.servo;
  B.fed = !!board && b?.n && servoWired(c);
  if (!B.fed) {
    servo.vmax = c.props.vmax;
    return;
  }
  const v = Math.abs(board.v(b));
  servo.vmax = v;
  // watts over a few hundredths of a second, as its own capacitor evens them out
  B.watts = (B.watts ?? 0) + (Math.max(0, joules / dt) - (B.watts ?? 0)) * 0.3;
  b.S.load = v > 0.5 ? Math.min(B.watts / v ** 2, 1 / c.props.ohm) : 1e-7;
  for (const I of board.solved) if (I.comps.includes(b)) I.dirty = true;
}
const servoWired = (c) =>
  [0, 1].every((k) =>
    ckt.wires.some((W) => [W[0], W[1]].some((e) => e[0] === c.id && e[1] === k))
  );
function stepLevitation(span) {
  const began = performance.now();
  for (const c of ckt.comps) {
    if (!c.type.startsWith("lev")) continue;
    const B = levOf(c),
      due = (B.owe ?? 0) + span,
      n = Math.max(1, Math.ceil(due / B.W.pace(B.h)));
    let joules = 0,
      dt = due;
    for (let i = 0; i < n; i++) {
      // what does not fit in the frame is owed, and the sheet slows down with it
      if (i % 8 === 7 && performance.now() - began > 14) {
        dt = (due * i) / n;
        break;
      }
      B.W.step(due / n);
      if (B.W.servo) joules += ((B.W.volts ?? 0) * B.W.i * due) / n;
    }
    B.owe = due - dt;
    if (B.owe > 1e-9) Pace.late(B.owe);
    if (B.W.servo && dt > 0) feedServo(c, B, joules, dt);
    B.phase += 2 * Math.PI * (c.props.f ?? 0) * dt;
    if (c.type === "levsheet") B.phase += c.props.v * dt;
    if (!B.W.s.every(Number.isFinite)) B.restart();
  }
}

// ---------------------------------------------------------------- the hand
/** bench metres of a point on the sheet; upside down, z counts downward */
function levAt(c, m) {
  const B = levOf(c),
    k = B.wide / (2 * LEV_BOX[0] * ckt.u),
    y = (m.y - c.y) * k * (c.props.flip ? -1 : 1);
  return [(m.x - c.x) * k, y + B.tall / 2 - B.low];
}
function grabLev(c, m) {
  if (!c.type.startsWith("lev")) return false;
  const B = levOf(c),
    [x, z] = levAt(c, m),
    s = B.W.s;
  if (Math.hypot(x - s[0], z - s[2]) > Math.max(B.W.R, B.wide / 22) * 1.3)
    return false;
  B.grip = [s[0] - x, s[2] - z];
  return true;
}
function moveLev(c, m) {
  const B = levOf(c),
    [x, z] = levAt(c, m),
    W = B.W,
    in_ = (v, a, b) => Math.max(a, Math.min(b, v));
  W.hand = [
    in_(x + B.grip[0], -W.room[0], W.room[0]),
    in_(z + B.grip[1], 0, W.room[1]),
  ];
  return true;
}
function dropLev(c) {
  levOf(c).W.hand = null;
}

// ---------------------------------------------------------------- the picture
/** the whole field in the plane of the drawing, inside the materials too */
function levField(B, x, z) {
  const W = B.W,
    S = W.slab,
    s = W.s,
    out = [0, 0, 0],
    r = [x, 0, z];
  const own = () =>
    Lev.dipole(out, r, s[0], s[1], s[2], W.m * s[6], W.m * s[7], W.m * s[8]);
  if (z < 0 && S && !S.warm && S.kind !== "dia") {
    if (S.kind === "super") return out;
    if (S.kind === "pinned") {
      // the flux that was there when it was cooled is there still
      const f = W.frozen;
      Lev.dipole(out, r, f[0], f[1], f[2], W.m * f[6], W.m * f[7], W.m * f[8]);
      return out;
    }
    // under a sheet the answer of its currents is the mirror of that above
    const up = [0, 0, 0];
    for (const T of W.images(s)) Lev.dipole(up, [x, 0, -z], ...T);
    out[0] -= up[0];
    out[2] += up[2];
    own();
    return out;
  }
  own();
  return W.field(r, s, out);
}
/** field lines, taken where they cross the level of the magnet */
function levLines(B, coarse) {
  const W = B.W,
    s = W.s,
    room = W.room,
    lines = [],
    ds = B.wide / (coarse ? 70 : 110),
    n = Math.hypot(s[6], s[8]) || 1,
    [a, b] = [s[6] / n, s[8] / n],
    trace = (x, z, dir) => {
      const L = [[x, z, 0]];
      for (let i = 0; i < 230; i++) {
        const p = levField(B, x, z),
          A = Math.hypot(p[0], p[2]);
        if (!(A > 0)) break;
        if (!i) L[0][2] = A;
        const u = (dir * ds) / (2 * A),
          f = levField(B, x + u * p[0], z + u * p[2]),
          F = Math.hypot(f[0], f[2]);
        if (!(F > 0)) break;
        x += (dir * ds * f[0]) / F;
        z += (dir * ds * f[2]) / F;
        L.push([x, z, F]);
        if (Math.abs(x) > room[0] || z > room[1] || z < -B.low) break;
        // home in the magnet
        const along = (x - s[0]) * a + (z - s[2]) * b,
          across = (x - s[0]) * b - (z - s[2]) * a;
        if (Math.abs(along) < W.h * 0.45 && Math.abs(across) < W.R * 0.95)
          break;
      }
      return L;
    },
    both = (x, z) =>
      lines.push([...trace(x, z, -1).reverse(), ...trace(x, z, 1).slice(1)]);
  for (const d of [1.2, 1.6, 2.2, 3.1, 4.4, 6.3])
    for (const e of [-1, 1])
      both(s[0] + e * d * W.R * b, s[2] - e * d * W.R * a);
  for (const e of [-1, 1])
    both(s[0] + e * W.h * 0.55 * a, s[2] + e * W.h * 0.55 * b);
  // a lifting coil or base has lines of its own
  const from = W.servo && W.i ? [W.servo.R, room[1]] : B.base && [0.05, 0.001];
  if (from)
    for (let i = -4; i < 4; i++) both(((i + 0.5) / 4) * from[0], from[1]);
  return lines.filter((L) => L.length > 3);
}
let levTurn = 0;
function drawLev(c, X, Y, k) {
  const B = levOf(c),
    W = B.W,
    s = W.s,
    o = octx,
    hx = LEV_BOX[0] * k,
    hy = LEV_BOX[1] * k,
    q = (2 * hx) / B.wide, // pixels a metre of the bench
    up = c.props.flip ? -1 : 1,
    at = (x, z) => [X + x * q, Y - up * (z - (B.tall / 2 - B.low)) * q],
    slab = (z0, z1, colour) => {
      const [, a] = at(0, z0),
        [, b] = at(0, z1);
      o.fillStyle = colour;
      o.fillRect(X - hx, Math.min(a, b), 2 * hx, Math.abs(a - b));
    };
  o.save();
  // the leads of the one that takes its power from a circuit
  o.strokeStyle = INK;
  o.lineWidth = Math.max(1, k * 0.09);
  for (const [x, y] of Circuit.pinsOf(c)) {
    o.beginPath();
    o.moveTo(X + x * k, Y - y * k);
    o.lineTo(X - hx, Y - y * k);
    o.stroke();
  }
  o.beginPath();
  o.rect(X - hx, Y - hy, 2 * hx, 2 * hy);
  o.fillStyle = "#fff";
  o.fill();
  o.save();
  o.clip();
  const S = W.slab;
  if (S?.kind === "dia") {
    slab(-B.low, 0, "#4a4f57");
    slab(S.top, S.top + 0.003, "#4a4f57");
  } else if (S?.kind === "sheet") {
    slab(-c.props.d * 1e-3, 0, "#d08b5b");
    // marks that run with the copper
    o.strokeStyle = "#8d4f27";
    o.lineWidth = 1.5;
    o.beginPath();
    const gap = 0.01,
      // drawn a hundred times slower than it runs, or it would only blur
      run = (((B.phase / 100) % gap) + gap) % gap;
    for (let x = -B.wide / 2 - gap; x < B.wide / 2 + gap; x += gap) {
      o.moveTo(...at(x + run, 0));
      o.lineTo(...at(x + run, -c.props.d * 1e-3));
    }
    o.stroke();
  } else if (S) slab(-B.low, 0, S.warm ? "#6d6660" : "#27323f");
  if (B.base) {
    const { R, hole, h } = B.base;
    for (const e of [-1, 1]) {
      const [a, b] = at(e > 0 ? hole : -R, 0);
      o.fillStyle = "#59636e";
      o.fillRect(a, b, (R - hole) * q, h * q);
    }
    slab(-0.0005, 0, "#b9b2a6"); // the lid it is started on
  }
  if (W.servo) {
    const { R, z } = W.servo,
      [cx, cy] = at(0, z);
    o.fillStyle = "#c98a4b";
    for (const e of [-1, 1])
      o.fillRect(
        cx + e * R * q - 0.0025 * q,
        cy - 0.004 * q,
        0.005 * q,
        0.008 * q
      );
    o.strokeStyle = "#8c5a2b";
    o.lineWidth = 1;
    o.strokeRect(
      cx - (R + 0.0025) * q,
      cy - 0.004 * q,
      (2 * R + 0.005) * q,
      0.008 * q
    );
  }
  // one bench a frame has its lines traced again
  const many = ckt.comps.filter((x) => x.type.startsWith("lev")).length,
    mine = ckt.comps
      .filter((x) => x.type.startsWith("lev"))
      .findIndex((x) => x === c);
  if (mine === 0) levTurn++;
  // sooner if the magnet has moved a pixel or turned a degree
  const was = B.drawn;
  if (
    !B.lines ||
    levTurn % Math.max(3, many) === mine ||
    Math.hypot(s[0] - was[0], s[2] - was[1]) * q > 1 ||
    Math.hypot(s[6] - was[2], s[8] - was[3]) > 0.02
  ) {
    B.lines = levLines(B, many > 1);
    B.drawn = [s[0], s[2], s[6], s[8]];
  }
  if (layers.B) {
    const px = B.lines.map((L) => L.map(([x, z, f]) => [...at(x, z), f]));
    arrowsAlong(o, px, "44,90,160", 0.9, 2.2);
  }
  drawFloater(o, B, c, at(s[0], s[2]), q, up);
  if (W.hand) {
    o.strokeStyle = SEL;
    o.setLineDash([4, 3]);
    o.beginPath();
    o.moveTo(...at(s[0], s[2]));
    o.lineTo(...at(...W.hand));
    o.stroke();
    o.setLineDash([]);
  }
  if (layers.forces) {
    // the magnetic force and the weight, 1 weight = 2 grid steps
    const F = W.force(),
      w = W.M * Math.abs(W.g),
      [a, b] = at(s[0], s[2]),
      arrow = (dx, dy, col) => {
        const n = Math.hypot(dx, dy);
        if (n < 3) return;
        o.strokeStyle = o.fillStyle = col;
        o.lineWidth = 2;
        o.beginPath();
        o.moveTo(a, b);
        o.lineTo(a + dx, b + dy);
        o.stroke();
        o.beginPath();
        o.moveTo(a + dx * (1 + 7 / n), b + dy * (1 + 7 / n));
        o.lineTo(a + dx - (dy * 4) / n, b + dy + (dx * 4) / n);
        o.lineTo(a + dx + (dy * 4) / n, b + dy - (dx * 4) / n);
        o.fill();
      };
    const u = (2 * k) / w;
    arrow(0, 2 * k, INK);
    arrow(F[0] * u, -up * F[2] * u, "#2c5aa0");
  }
  o.restore();
  o.strokeStyle = ckt.sel.has(c.id) ? SEL : "#8a94a0";
  o.lineWidth = ckt.sel.has(c.id) ? 2 : 1;
  o.strokeRect(X - hx, Y - hy, 2 * hx, 2 * hy);
  if (layers.labels !== false && k > 5) {
    const say = (t, x, y, align) => {
      o.textAlign = align;
      o.lineWidth = 3;
      o.strokeStyle = "rgba(255,255,255,.9)";
      o.strokeText(t, x, y);
      o.fillStyle = INK;
      o.fillText(t, x, y);
    };
    o.textBaseline = "alphabetic";
    o.font = `600 ${Math.min(14, k)}px system-ui`;
    say(levTitle(c), X - hx + 8, Y - hy + 16, "left");
    // the scale: this is centimetres, not the metres around it
    const small = B.wide < 0.03,
      cm = (small ? 0.002 : 0.01) * q;
    o.font = `${Math.min(12, k * 0.9)}px system-ui`;
    o.fillStyle = o.strokeStyle = INK;
    o.fillRect(X + hx - 8 - cm, Y - hy + 10, cm, 2);
    say(small ? "2 mm" : "1 cm", X + hx - 8 - cm / 2, Y - hy + 25, "center");
  }
  o.restore();
}
const levTitle = (c) =>
  ({
    levsuper: levWarm(c.props, levOuter(c))
      ? levWarm(c.props)
        ? `${+(c.props.T ?? 77).toFixed(0)} K: too warm to superconduct`
        : `${short(levOuter(c), "T")}: too strong a field`
      : c.props.pin === 0
        ? "Superconductor, no pinning"
        : c.props.flip
          ? "Quantum locking, hung below"
          : "Quantum locking",
    levdia: "Diamagnetic: graphite",
    levsheet: "Eddy currents: moving copper",
    levservo: "Servo: coil and sensor",
    levtop: "Spin-stabilised: a top",
  })[c.type];
/** the magnet, red north and blue south, seen from the side */
function drawFloater(o, B, c, [a, b], q, up) {
  const W = B.W,
    s = W.s,
    ang = Math.atan2(s[6], up * s[8]),
    R = W.R * q,
    h = W.h * q;
  o.save();
  o.translate(a, b);
  o.rotate(ang);
  o.fillStyle = "#c8463c";
  o.fillRect(-R, -h / 2, 2 * R, h / 2);
  o.fillStyle = "#3c6cb4";
  o.fillRect(-R, 0, 2 * R, h / 2);
  if (c.type === "levtop") {
    // stripes that go round with it, and the stem
    o.fillStyle = "#20262e";
    o.fillRect(-0.0012 * q, 0, 0.0024 * q, h * 2.4);
    o.beginPath();
    o.moveTo(-0.004 * q, -h / 2);
    o.lineTo(0, -h);
    o.lineTo(0.004 * q, -h / 2);
    o.fill();
    o.strokeStyle = "rgba(255,255,255,.85)";
    o.lineWidth = 2;
    o.beginPath();
    for (let i = 0; i < 6; i++) {
      const f = B.phase / 12 + (i * Math.PI) / 3; // slowed twelve times
      if (Math.cos(f) < 0) continue;
      o.moveTo(R * Math.sin(f), -h / 2);
      o.lineTo(R * Math.sin(f), h / 2);
    }
    o.stroke();
  } else if (h > 9) {
    o.fillStyle = "#fff";
    o.font = `600 ${Math.min(12, h * 0.42)}px system-ui`;
    o.textAlign = "center";
    o.textBaseline = "middle";
    o.fillText("N", 0, -h / 4);
    o.fillText("S", 0, h / 4);
  }
  o.strokeStyle = INK;
  o.lineWidth = 1;
  o.strokeRect(-R, -h / 2, 2 * R, h);
  o.restore();
}

// ---------------------------------------------------------------- the panel
function levPanel(c, box, button) {
  const p = c.props,
    B = levOf(c),
    set = (k, v) => () => {
      remember();
      p[k] = v;
      renderPanel();
    };
  button(box, "Start again", () => levOf(c).restart(), true);
  if (c.type === "levsuper") {
    // it warms and cools with the magnet where it is
    const row = document.createElement("label"),
      say = () =>
        (word.textContent = `Temperature ${+(p.T ?? 77).toFixed(0)} K: ${levWarm(p) ? "too warm, an ordinary ceramic" : levWarm(p, levOuter(c)) ? "cold enough, but the field here is too strong" : "superconducting"}`),
      word = document.createElement("span"),
      slide = Object.assign(document.createElement("input"), {
        type: "range",
        min: 4,
        max: 300,
        step: 1,
        value: p.T ?? 77,
      });
    row.style.display = slide.style.width = "block";
    slide.style.width = "100%";
    slide.setAttribute("aria-label", "temperature of the superconductor");
    slide.onpointerdown = () => remember();
    slide.oninput = () => {
      p.T = +slide.value;
      levOf(c);
      say();
    };
    slide.onchange = () => renderPanel();
    say();
    row.append(word, slide);
    box.append(row);
    button(
      box,
      p.pin === 0 ? "With pinning" : "Without pinning",
      set("pin", p.pin === 0 ? 1 : 0)
    );
    button(
      box,
      p.flip ? "Slab below" : "Slab above",
      set("flip", p.flip ? 0 : 1)
    );
    button(
      box,
      p.lie ? "Stand the magnet up" : "Lay the magnet down",
      set("lie", p.lie ? 0 : 1)
    );
  }
  if (c.type === "levservo")
    button(box, p.off ? "Switch it on" : "Switch it off", () => {
      p.off = p.off ? 0 : 1;
      B.W.servo.off = p.off;
      B.key = JSON.stringify(p) + g;
      renderPanel();
    });
}
function levLive(c) {
  const { W } = levOf(c),
    s = W.s,
    F = W.force(),
    w = W.M * g,
    up = c.props.flip ? -1 : 1,
    out = [
      `height   ${(s[2] * 1e3).toFixed(2)} mm ${c.props.flip ? "below" : "above"} the ${W.slab ? "surface" : "base"}`,
      `sideways ${(s[0] * 1e3).toFixed(2)} mm`,
      `weight   ${short(w, "N")}`,
      `lift     ${short(F[2] * up, "N")}`,
      `moment   ${short(W.m, "A·m²")}`,
    ];
  if (c.type === "levsheet") {
    const v = Math.abs(c.props.v);
    out.push(
      `drag     ${short(Math.abs(F[0]), "N")}`,
      W.w < 1e6 ? `images   sink at ${W.w.toFixed(2)} m/s` : "",
      W.w < 1e6 ? `steady   lift/drag = v/w = ${(v / W.w).toFixed(2)}` : ""
    );
  }
  if (c.type === "levservo")
    out.push(
      `current  ${short(W.i, "A")}`,
      `voltage  ${short(W.volts ?? 0, "V")}`,
      levOf(c).fed
        ? `supply   ${short(W.servo.vmax, "V")} from the wires, ${short(levOf(c).watts ?? 0, "W")}`
        : `supply   ${short(W.servo.vmax, "V")}, its own`
    );
  if (c.type === "levdia")
    out.push(
      `lifter   ${(levOf(c).lifter * 1e3).toFixed(1)} mm above the middle`
    );
  if (c.type === "levtop") {
    const l3 = s[9] * s[6] + s[10] * s[7] + s[11] * s[8],
      f = l3 / W.I3 / (2 * Math.PI),
      B = Math.hypot(...W.field([s[0], s[1], s[2]], s));
    out.push(
      `spin     ${f.toFixed(2)} turns/s`,
      `needs    ${(Math.sqrt(4 * W.m * B * W.I1) / W.I3 / (2 * Math.PI)).toFixed(1)} turns/s not to tip over`,
      `leans    ${((Math.acos(Math.min(1, Math.abs(s[8]))) * 180) / Math.PI).toFixed(1)}°`
    );
  }
  if (W.down && !W.hand) out.push("it is lying on the bench");
  return out;
}
const LEV_MOVES = [
  "M\\frac{d\\vec{v}}{dt}=\\nabla\\left(\\vec{m}\\cdot\\vec{B}\\right)+M\\vec{g}",
  "\\frac{d\\vec{L}}{dt}=\\vec{m}\\times\\vec{B},\\qquad\\frac{d\\hat{n}}{dt}=\\frac{\\vec{L}\\times\\hat{n}}{I_{1}}",
];
const LEV_EQS = {
  levsuper: (c) =>
    c.props.pin === 0
      ? [
          [
            "No field enters, so the slab answers with a mirror image",
            "\\vec{m}_{\\mathrm{im}}=\\left(m_{x},m_{y},-m_{z}\\right)\\text{ at }\\left(x,y,-z\\right)",
          ],
          [
            "Its push, at an angle θ from upright",
            "F_{z}=\\frac{3\\mu_{0}m^{2}}{64\\pi z^{4}}\\left(1+\\cos^{2}\\theta\\right)",
          ],
        ]
      : [
          [
            "The slab keeps the flux it was cooled with: a second image, frozen in place",
            "\\vec{B}=\\vec{B}_{\\mathrm{im}}\\left(\\vec{r}\\right)-\\vec{B}_{\\mathrm{im}}\\left(\\vec{r}_{0}\\right)",
          ],
          [
            "Where it was cooled the force is zero; near there it is a spring",
            "k_{z}=\\frac{3\\mu_{0}m^{2}}{16\\pi z_{0}^{5}},\\qquad k_{x}=\\frac{k_{z}}{2}",
          ],
        ],
  levdia: () => [
    [
      "Graphite answers weakly, with a fraction of a mirror image",
      "\\vec{m}_{\\mathrm{im}}=-\\frac{\\chi}{2+\\chi}\\left(m_{x},m_{y},-m_{z}\\right)",
    ],
    [
      "The lifting magnet carries the weight",
      "m\\frac{\\partial B_{z}}{\\partial z}=Mg",
    ],
    [
      "It would pull the magnet up or drop it, unless the graphite is stiffer",
      "k_{\\mathrm{graphite}}>m\\frac{\\partial^{2}B_{z}}{\\partial z^{2}}",
    ],
  ],
  levsheet: () => [
    [
      "The currents fade, as if the images sank away",
      "w=\\frac{2}{\\mu_{0}\\sigma d}",
    ],
    [
      "Lift at a steady speed",
      "F_{L}=\\frac{3\\mu_{0}m^{2}}{32\\pi z^{4}}\\left(1-\\frac{w}{\\sqrt{v^{2}+w^{2}}}\\right)",
    ],
    ["Drag", "F_{D}=\\frac{w}{v}F_{L}"],
  ],
  levservo: () => [
    [
      "The coil's current; the supply sets how many volts it can get",
      "L\\frac{di}{dt}+Ri=V\\left(t\\right),\\qquad\\left|V\\right|\\le V_{\\text{supply}}",
    ],
    [
      "What it draws from the wires",
      "I_{\\text{supply}}=\\frac{\\left\\langle Vi\\right\\rangle}{V_{\\text{supply}}}",
    ],
    [
      "What the controller asks for",
      "i^{*}=i_{0}+k_{p}\\left(z^{*}-z\\right)-k_{d}\\dot{z}",
    ],
    [
      "The current that holds it still",
      "i_{0}=\\frac{Mg}{m\\,\\partial_{z}b_{z}\\left(z^{*}\\right)},\\qquad B_{z}=i\\,b_{z}",
    ],
  ],
  levtop: () => [
    [
      "Spinning fast, it keeps its angle to the field, so it feels only the field's size",
      "U=\\mu\\left|\\vec{B}\\right|+Mgz",
    ],
    [
      "That has a minimum where",
      "\\frac{\\partial^{2}B_{z}}{\\partial z^{2}}>0,\\qquad\\left(\\frac{\\partial B_{z}}{\\partial z}\\right)^{2}>2B_{z}\\frac{\\partial^{2}B_{z}}{\\partial z^{2}}",
    ],
    [
      "Fast enough not to tip over",
      "\\omega>\\frac{\\sqrt{4\\mu BI_{1}}}{I_{3}}",
    ],
    [
      "Slow enough to follow the field as it moves",
      "\\Omega_{\\mathrm{prec}}=\\frac{\\mu B}{I_{3}\\omega}\\gg\\omega_{\\mathrm{sideways}}",
    ],
  ],
};
function levEquations(c, box) {
  const add = (text, tex) => {
    if (text) {
      const p = document.createElement("p");
      p.className = "note";
      p.textContent = text;
      box.append(p);
    }
    const d = document.createElement("div");
    d.className = "eq";
    katex.render(tex, d, { displayMode: true, throwOnError: false });
    box.append(d);
  };
  add("How the magnet moves", LEV_MOVES[0]);
  if (c.type !== "levsheet") add("", LEV_MOVES[1]);
  for (const [t, x] of LEV_EQS[c.type](c)) add(t, x);
}
Object.assign(CKT_HELP, {
  levsuper:
    "Set its temperature: below 92 K (this ceramic, YBCO) it superconducts, above it does not. Pull the magnet and let go. With pinning it returns to where the slab was cooled, even hanging below it. Without pinning the slab only pushes up, so nothing brings the magnet back. The magnet is treated as a point dipole; the pinning is perfect, so flux never creeps.",
  levdia:
    "Graphite pushes every field away, feebly. The big magnet far above carries the weight, and the two sheets stop the magnet from rising or falling. Remove the push (set χ to 0) and it sticks to one of them.",
  levsheet:
    "The copper runs under the magnet and currents in it push back. A carriage keeps the magnet upright and a spring holds it against the drag. Set the speed to 0 and it sinks gently, braked by the same currents. The marks on the copper are drawn a hundred times slower. The sheet counts as thin.",
  levservo:
    "No fixed magnet can hold another still (Earnshaw). This coil measures the height thousands of times a second and corrects its current. Switch it off, or set the answer to speed to 0, and it falls or shakes itself loose. Join wires to its two pins and it lives on that circuit: cut the power and the magnet drops.",
  levtop:
    "A magnet pushed up by another tips over, unless it spins. Too slow and it tips; too fast and it cannot follow the field and slides off. The air slows it until it falls.",
});
const icon = (draw) => (c) => {
  draw(c);
};
Object.assign(SYM, {
  levsuper: icon((c) => {
    c.rect(-1.8, -1.2, 3.6, 0.6);
    c.rect(-0.7, 0.2, 1.4, 0.6);
    line(c, -0.4, -0.5, -0.4, 0.1);
    line(c, 0.4, -0.5, 0.4, 0.1);
  }),
  levdia: icon((c) => {
    c.rect(-1.8, -1.2, 3.6, 0.35);
    c.rect(-1.8, 0.85, 3.6, 0.35);
    c.rect(-0.5, -0.25, 1, 0.5);
  }),
  levsheet: icon((c) => {
    c.rect(-0.6, 0.1, 1.2, 0.7);
    line(c, -1.8, -0.7, 1.8, -0.7);
    line(c, -1.8, -1.1, 1.8, -1.1);
    line(c, 1.1, -0.2, 1.7, -0.2, 1.45, 0);
  }),
  levservo: icon((c) => {
    for (const x of [-0.8, -0.4, 0, 0.4, 0.8]) ring(c, 0.25, x, 0.9);
    c.rect(-0.45, -0.9, 0.9, 0.7);
  }),
  levtop: icon((c) => {
    line(c, -0.9, 0.3, 0.9, 0.3, 0, -0.5, -0.9, 0.3);
    line(c, 0, 0.3, 0, 1);
    c.rect(-1.6, -1.3, 1, 0.4);
    c.rect(0.6, -1.3, 1, 0.4);
  }),
});

// ---------------------------------------------------------------- presets
CIRCUIT_PRESETS["Four ways to hold a magnet up"] = () => {
  drawing(
    [
      ["c", "levdia", -8, 6.5, {}],
      ["d", "levsheet", 8, 6.5, {}],
      ["e", "levservo", -8, -6.5, {}],
      ["f", "levtop", 8, -6.5, {}],
    ],
    []
  );
  presetNote = {
    title: "Four ways to hold a magnet up",
    html: `Fixed magnets alone cannot hold a magnet still in the air (Earnshaw, 1842). These are four ways round that; the fifth, a superconductor, is the example Quantum locking. Pull any of the magnets and let go.
      <ul><li><b>Diamagnetic:</b> graphite pushes any field away, a little.</li>
      <li><b>Eddy currents:</b> copper moving under a magnet pushes it up and drags it along. Maglev trains use this.</li>
      <li><b>Servo:</b> a coil corrects its current all the time.</li>
      <li><b>Spin:</b> a top keeps upright, between about 18 and 40 turns a second.</li></ul>
      Each bench is a few centimetres wide, drawn larger. Click one for its equations.`,
  };
  return [-4.4, 4.4, -3.3, 3.3];
};
CIRCUIT_PRESETS["A circuit that holds a magnet up"] = () => {
  drawing(
    [
      ["b", "battery", -16, 4, { eps: 24, r: 0.5 }, { r: 3 }],
      ["s", "switch", -12, 8, {}],
      ["m", "ammeter", -6, 8, {}],
      ["v", "levservo", 8, 1, {}],
      ["l", "lamp", -3, 4, { P: 6, V: 24 }, { r: 3 }],
    ],
    [
      ["b.0", "s.0"],
      ["s.1", "m.0"],
      ["m.1", "v.0"],
      ["m.1", "l.0"],
      ["l.1", "v.1"],
      ["v.1", "b.1"],
    ]
  );
  const s = ckt.comps.find((c) => c.type === "switch");
  s.S = { ...Circuit.fresh(s), closed: true };
  presetNote = {
    title: "A circuit that holds a magnet up",
    html: `The coil's controller has no battery of its own: all it needs comes through the wires.
      <ul><li>Click the switch. The lamp goes out, the coil loses its current, and the magnet falls.</li>
      <li>Close it again. The magnet is now too far below for the coil to catch: drag it back up with the mouse.</li>
      <li>Click the battery and lower its voltage. Holding still takes little; catching a magnet that is pulled away takes more, so a weak supply lets go sooner.</li></ul>`,
  };
  return [-5.2, 4.4, -2.2, 3.4];
};
CIRCUIT_PRESETS["Quantum locking"] = () => {
  // nothing but blocks: walls make the room, its cold makes the ceramic superconduct
  Spaces.box(0, 0.8, 2.8, 1.6);
  addComp("crate", 0, 0.1, { w: 0.7, h: 0.1, deep: 0.7, mat: "ybco" });
  addComp("crate", 0, 0.21, { w: 0.1, h: 0.12, deep: 0.1, mat: "oak" }); // prettier-ignore
  addComp("crate", 0, 0.305, { w: 0.2, h: 0.07, deep: 0.2, mat: "ndfeb" });
  addComp("vacuum", 0, 1.2, { P: 101325, free: true, cool: 77 });
  Frames.wire();
  layers.B = true;
  presetNote = {
    title: "Quantum locking",
    html: `A closed room at 77 K. In it: a plate of YBCO ceramic, a block of wood, and a neodymium magnet on top. Nothing here is told to float.
      <ul><li>Wait until the plate frosts over: below 92 K it superconducts, and the magnet's field is caught where it runs through it.</li>
      <li>Click the block of wood and press Delete. The magnet stays where it is.</li>
      <li>Drag the plate, or tilt it: the magnet comes along.</li>
      <li>Click the empty room and stop cooling it. Above 92 K the plate lets go, and the magnet falls.</li></ul>`,
  };
  return [-1.7, 1.7, -0.25, 1.8];
};
