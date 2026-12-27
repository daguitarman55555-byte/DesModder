/*
 * Lightning and sparks. A dome or a cloud gathers charge until the air beside it
 * breaks down (3 MV/m), and then a channel grows the way a real one does: the
 * field around it is solved again as it grows, and each step goes at random to
 * where that field is strong (the dielectric breakdown model of Niemeyer,
 * Pietronero and Wiesmann, 1984). So nobody picks what it hits. Tall and pointed
 * things are hit more because the field is stronger there.
 */
const BREAKS = 3e6, // V/m: air at sea level
  RUNS = 5e5; // V/m: a streamer keeps going above this
Object.assign(SYM, {
  dome(c, o) {
    const r = o.props?.Rs ? o.props.Rs / ckt.u : 0.9;
    line(c, -0.25, -r, -0.25, -r - 2);
    line(c, 0.25, -r, 0.25, -r - 2);
    line(c, -0.9, -r - 2, 0.9, -r - 2);
    ring(c, r);
  },
  cloud(c) {
    for (const [x, y, r] of [
      [-1.9, 0, 0.8],
      [-0.8, 0.5, 1.1],
      [0.7, 0.55, 1.2],
      [1.9, 0, 0.8],
    ]) {
      c.moveTo(x + r, y);
      c.arc(x, y, r, 0, 7);
    }
    // the line first and the grey over it: one outline, however many puffs
    c.save();
    c.lineWidth *= 2;
    c.stroke();
    const g = c.createLinearGradient(0, 1.7, 0, -0.8);
    g.addColorStop(0, "#e2e8f0");
    g.addColorStop(1, "#8a97a8");
    c.fillStyle = g;
    c.fill();
    c.restore();
    c.beginPath();
  },
  spike(c) {
    line(c, 0, -2, 0, 1.4);
    line(c, -0.16, 1, 0, 1.6, 0.16, 1);
  },
});
Object.assign(CKT_HELP, {
  dome: "A belt inside brings it charge. Its capacitance is 4πε₀R. When the field at its surface reaches 3 MV/m the air breaks down: a spark, if something is near enough, or else a glow that leaks the charge away.",
  cloud:
    "Lets its charge go every few seconds. The bolt finds its own way down; the current's peak is the usual fit to measured strokes, 10.6 Q^0.7 kA.",
  spike:
    "A pointed rod. What hits it goes down its pin into your circuit, in about half a millisecond. Earth that circuit.",
});
const domeC = (c) => 4 * Math.PI * 8.8541878128e-12 * c.props.Rs;
/** things a bolt can hit: [x, y, radius, what] */
function strikeable() {
  const out = [];
  for (const p of parts)
    if (isBody(p) || isBob(p)) {
      const at = posOf(p.id);
      if (at) out.push([at[0], at[1], 0.22, p]);
    } else if (p.type === "pulley")
      for (const k of ["a", "b"]) {
        const at = posOf(`${p.id}:${k}`);
        if (at) out.push([at[0], at[1], 0.16, p]);
      }
  for (const c of ckt.comps)
    if (c.type === "wall" && (c.props.mat ?? "steel") === "steel") {
      // a steel wall, which stands on the earth
      const [x, y] = Frames.spot(c),
        a = (c.props.deg * Math.PI) / 180;
      for (let i = -8; i <= 8; i++)
        out.push([x + ((i / 16) * c.props.w) * Math.cos(a), y + ((i / 16) * c.props.w) * Math.sin(a), 0.15, c]); // prettier-ignore
    } else if (c.type === "spike") {
      const [dx, dy] = turned(c, [0, 1.6]),
        [ex, ey] = turned(c, [0, -2]);
      for (let k = 0; k <= 8; k++)
        out.push([
          c.x + (dx + ((ex - dx) * k) / 8) * ckt.u,
          c.y + (dy + ((ey - dy) * k) / 8) * ckt.u,
          0.03,
          c,
        ]);
    }
  return out;
}
/** where the earth is: the ground, or else a metre below the lowest thing there is */
function earthY() {
  const g = groundY();
  if (g !== null && g !== undefined) return g;
  let low = Infinity;
  for (const c of ckt.comps) low = Math.min(low, c.y);
  for (const [, y, r] of strikeable()) low = Math.min(low, y - r);
  return low - 1;
}
/**
 * A new channel from a dome or cloud, on a grid over the place it can reach: as far to each side
 * as one and a half times its height. What is on the screen has no part in it.
 */
function startBolt(from) {
  const earth = earthY(),
    tall = Math.max(from.y - earth, 4 * (from.props.Rs ?? 0), 8 * ckt.u),
    nx = 96,
    d = (3 * tall) / nx,
    ny = Math.ceil((1.3 * tall) / d) + 2,
    n = nx * ny,
    B = {
      from,
      nx,
      ny,
      d,
      x0: from.x - 1.5 * tall,
      y0: earth - 2 * d,
      phi: new Float32Array(n).fill(0.5),
      kind: new Uint8Array(n), // 0 air, 1 the channel, 2 something to hit
      hit: new Array(n),
      up: new Int32Array(n).fill(-1),
      edge: new Set(),
      age: 0,
      done: null,
      jit: Array.from({ length: n }, () => Math.random() - 0.5),
    };
  const floor = earth,
    put = (x, y, r, what, kind) => {
      const lo = (v, o) => Math.floor((v - o) / d - 0.5);
      for (let j = lo(y - r, B.y0); j <= lo(y + r, B.y0) + 1; j++)
        for (let i = lo(x - r, B.x0); i <= lo(x + r, B.x0) + 1; i++) {
          if (i < 0 || j < 0 || i >= nx || j >= ny) continue;
          const cx = B.x0 + (i + 0.5) * d,
            cy = B.y0 + (j + 0.5) * d;
          if (Math.hypot(cx - x, cy - y) > Math.max(r, 0.71 * d)) continue;
          const k = j * nx + i;
          B.kind[k] = kind;
          B.phi[k] = kind === 1 ? 1 : 0;
          B.hit[k] = what;
        }
    };
  for (let j = 0; j < ny; j++)
    if (B.y0 + (j + 0.5) * d <= floor)
      for (let i = 0; i < nx; i++) {
        B.kind[j * nx + i] = 2;
        B.phi[j * nx + i] = 0;
        B.hit[j * nx + i] = "ground";
      }
  for (const [x, y, r, what] of strikeable()) put(x, y, r, what, 2);
  if (from.type === "cloud")
    for (const x of [-1.9, -0.9, 0, 0.9, 1.9])
      put(from.x + x * ckt.u, from.y, 0.9 * ckt.u, null, 1);
  else put(from.x, from.y, from.props.Rs, null, 1);
  relax(B, 150);
  for (let k = 0; k < n; k++) if (B.kind[k] === 1) around(B, k);
  ckt.bolt = B;
}
function around(B, k) {
  const i = k % B.nx,
    j = (k - i) / B.nx;
  for (let b = -1; b <= 1; b++)
    for (let a = -1; a <= 1; a++) {
      const x = i + a,
        y = j + b,
        q = y * B.nx + x;
      if (x < 0 || y < 0 || x >= B.nx || y >= B.ny || B.kind[q] === 1) continue;
      if (B.up[q] < 0) B.up[q] = k;
      B.edge.add(q);
    }
}
/** Laplace's equation in the air, by over-relaxation; nothing crosses the frame */
function relax(B, sweeps) {
  const { nx, ny, phi, kind } = B;
  for (let s = 0; s < sweeps; s++)
    for (let j = 0; j < ny; j++)
      for (let i = 0; i < nx; i++) {
        const k = j * nx + i;
        if (kind[k]) continue;
        const sum =
          phi[i ? k - 1 : k + 1] +
          phi[i < nx - 1 ? k + 1 : k - 1] +
          phi[j ? k - nx : k + nx] +
          phi[j < ny - 1 ? k + nx : k - nx];
        phi[k] += 1.8 * (sum / 4 - phi[k]);
      }
}
/** one step of the channel; true once it has touched something */
function growBolt(B) {
  let tot = 0;
  const w = [];
  for (const q of B.edge) {
    const p = B.up[q],
      far = q % B.nx !== p % B.nx && Math.abs(q - p) > 1 ? Math.SQRT2 : 1,
      e = (Math.max(0, 1 - B.phi[q]) / far) ** 2;
    w.push([q, (tot += e)]);
  }
  if (!(tot > 0)) return true;
  const r = Math.random() * tot,
    q = (w.find((x) => x[1] >= r) ?? w[w.length - 1])[0];
  if (B.kind[q] === 2) {
    B.done = q;
    return true;
  }
  B.kind[q] = 1;
  B.phi[q] = 1;
  B.edge.delete(q);
  around(B, q);
  return false;
}
/** what a strike does: the charge goes, and a rod sends it down its wire */
function strike(B) {
  const c = B.from,
    what = B.hit[B.done],
    S = (c.S ??= {}),
    cloud = c.type === "cloud",
    Q = cloud ? c.props.Q : (S.Q ?? 0);
  B.main = [];
  for (let k = B.done; k >= 0; k = B.up[k]) B.main.push(k);
  B.text = cloud
    ? `${short(Q, "C")}, peak ${(10.6 * Q ** 0.7).toFixed(0)} kA`
    : `${short(Q, "C")}, ${short(Q ** 2 / (2 * domeC(c)), "J")}`;
  S.hits = (S.hits ?? 0) + 1;
  S.last = B.text;
  S.what = what?.type === "spike" ? "a lightning rod" : (what?.type ?? what);
  if (!cloud) {
    S.E = (S.E ?? 0) + Q ** 2 / (2 * domeC(c));
    S.Q = 0;
  }
  if (what?.type === "spike") {
    const b = ckt.at?.get(what.id);
    if (b) b.S.q = (b.S.q ?? 0) + Q;
  }
}
/** charge gathers, breaks down, and channels grow; dt is the machines' time */
function stepLightning(dt) {
  for (const c of ckt.comps) {
    if (c.type !== "dome" && c.type !== "cloud") continue;
    const S = (c.S ??= {}),
      busy = !!ckt.bolt;
    if (c.type === "cloud") {
      S.wait = (S.wait ?? 0.4 * c.props.every) + dt;
      if (S.wait >= c.props.every && !busy) {
        S.wait = 0;
        startBolt(c);
      }
      continue;
    }
    if (ckt.bolt?.from === c && !ckt.bolt.main) continue;
    const R = c.props.Rs,
      C = domeC(c);
    S.Q = (S.Q ?? 0) + c.props.I * 1e-6 * dt;
    let gap = c.y - R - earthY();
    for (const [x, y, r] of strikeable())
      gap = Math.min(gap, Math.hypot(x - c.x, y - c.y) - R - r);
    gap = Math.max(gap, 1e-3);
    // the strongest field on a ball of radius R a gap away from something earthed
    const V = S.Q / C,
      E = (0.9 * V * (R + gap)) / (R * gap);
    Object.assign(S, { V, field: E, gap, leak: false });
    if (E < BREAKS) continue;
    if (V / gap >= RUNS) {
      if (!busy) startBolt(c);
    } else S.leak = true;
    S.Q *= BREAKS / E; // the glow holds it at the limit
  }
  const B = ckt.bolt;
  if (!B) return;
  B.age += dt;
  if (!B.main) {
    // slowed about ten thousand times, so that it can be seen to grow
    for (let k = 0; k < 5 && !B.main; k++) {
      if (growBolt(B)) {
        if (B.done === null) {
          ckt.bolt = null;
          return;
        }
        B.age = 0;
        strike(B);
      } else relax(B, 6);
    }
  } else if (B.age > 0.9) ckt.bolt = null;
}
/** the rods' current, for the step the circuit is about to take */
function feedRods(h) {
  for (const c of ckt.spikes ?? []) {
    const S = c.S,
      out = (S.q ?? 0) * (1 - Math.exp(-h / 5e-4));
    S.I = out / h;
    S.q = (S.q ?? 0) - out;
    if (Math.abs(S.q) < 1e-15) S.q = 0;
  }
}
function drawBolt(m) {
  const B = ckt.bolt;
  if (ckt.path.length || show) return;
  for (const c of ckt.comps)
    if (c.type === "dome" && c.S?.V) {
      const f = Math.min(1, c.S.field / BREAKS),
        [x, y] = m.px(c.x, c.y),
        r = c.props.Rs * m.scale,
        G = octx.createRadialGradient(x, y, r * 0.9, x, y, r * 1.6);
      G.addColorStop(0, Look.own(`rgba(124,92,255,${0.45 * f * f})`));
      G.addColorStop(1, Look.own("rgba(124,92,255,0)"));
      octx.fillStyle = G;
      octx.beginPath();
      octx.arc(x, y, r * 1.6, 0, 7);
      octx.fill();
    }
  if (!B) return;
  const at = (k) =>
    m.px(
      B.x0 + ((k % B.nx) + 0.5 + 0.7 * B.jit[k]) * B.d,
      B.y0 +
        (Math.floor(k / B.nx) + 0.5 + 0.7 * B.jit[(k * 7) % B.jit.length]) * B.d
    );
  const fade = B.main ? Math.max(0, 1 - B.age / 0.9) : 1;
  octx.save();
  octx.lineCap = octx.lineJoin = "round";
  octx.beginPath();
  for (let k = 0; k < B.kind.length; k++)
    if (B.kind[k] === 1 && B.up[k] >= 0) {
      octx.moveTo(...at(B.up[k]));
      octx.lineTo(...at(k));
    }
  octx.strokeStyle = Look.own(`rgba(124,92,255,${0.55 * fade})`);
  octx.lineWidth = 1.2;
  octx.stroke();
  if (B.main) {
    octx.beginPath();
    B.main.forEach((k, i) =>
      i ? octx.lineTo(...at(k)) : octx.moveTo(...at(k))
    );
    for (const [wide, col] of [
      [16, `rgba(124,92,255,${0.2 * fade})`],
      [7, `rgba(110,86,255,${0.55 * fade})`],
      [2.4, `rgba(255,255,255,${fade})`],
    ]) {
      octx.lineWidth = wide;
      octx.strokeStyle = Look.own(col);
      octx.stroke();
    }
    const [x, y] = at(B.done);
    octx.font = "600 12px system-ui";
    // on the side the bolt did not come from
    const right = at(B.main[Math.min(5, B.main.length - 1)])[0] > x;
    octx.textAlign = right ? "right" : "left";
    octx.fillStyle = `rgba(68,51,170,${fade})`;
    octx.fillText(B.text, x + (right ? -14 : 14), y - 10);
  }
  octx.restore();
}
CIRCUIT_PRESETS["Lightning and sparks"] = () => {
  addPart("ground", { props: { y: -1 } });
  const cart = addPart("cart", { props: { y: -0.72, w: 1, h: 0.4 } });
  state[`${cart.id}:x`] = { q: -0.8, w: 0 };
  drawing(
    [
      ["cl", "cloud", -13, 20, { Q: 5, every: 5 }],
      ["rod", "spike", -20, 9],
      ["am", "resistor", -20, 3, { R: 10 }, { r: 3 }],
      ["e", "ground", -20, -1],
      ["dome", "dome", 12, 10, { Rs: 0.3, I: 20 }],
      ["rod2", "spike", 16, 6],
      ["jar", "capacitor", 16, 1, { C: 1e-5 }, { r: 3 }],
      ["vm", "voltmeter", 21, 1, {}, { r: 3 }],
      ["e2", "ground", 16, -2],
    ],
    [
      ["rod.0", "am.0"],
      ["am.1", "e.0"],
      ["rod2.0", "jar.0"],
      ["jar.1", "e2.0"],
      ["jar.0", "vm.0"],
      ["jar.1", "vm.1"],
    ]
  );
  presetNote = {
    title: "Lightning and sparks",
    html: `Nobody chooses where these land. The field around the channel is solved again as it grows, and each step goes at random to where the field is strong.
      <ul><li><b>Cloud:</b> 5 coulombs every few seconds. The rod stands tall, so it takes the bolts and leads them to earth through 10 Ω. Delete both rods, and the cart is hit about one time in three.</li>
      <li><b>Dome:</b> charged at 20 µA. At 3 MV/m the air beside it breaks down. Each spark to the small rod adds about 2 to 3 V to the capacitor, as Franklin's jar did.</li></ul>
      The growth is slowed about ten thousand times. Its current is real in size, though spread over half a millisecond.`,
  };
  return [-6.5, 6.5, -1.4, 6];
};
