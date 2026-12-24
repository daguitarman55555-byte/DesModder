// Build mode, shared helpers. Every level registers SB[key] with:
//   name, view (m: the width the sandbox shows), o (settings), items (the palette), presets,
//   env() → settings controls, place(k, x, y, vx, vy, dragged, seg), step(dt), draw(c, W, H, s),
//   pick(x, y, s) → a thing or null, props(thing) → controls, remove(thing), move(thing, x, y),
//   readout(), clock(), clear(), dragLabel(dx, dy) → text shown while dragging out a velocity.
// Coordinates are metres, origin at the centre of the view, y up. Each level's physics lives in its own file.
window.SB = {};
SB.si = (x, unit, d = 3) => {
  if (!isFinite(x)) return "—";
  if (x === 0) return `0 ${unit}`;
  const P = [
    [1e24, "Y"],
    [1e21, "Z"],
    [1e18, "E"],
    [1e15, "P"],
    [1e12, "T"],
    [1e9, "G"],
    [1e6, "M"],
    [1e3, "k"],
    [1, ""],
    [1e-3, "m"],
    [1e-6, "µ"],
    [1e-9, "n"],
    [1e-12, "p"],
    [1e-15, "f"],
    [1e-18, "a"],
    [1e-21, "z"],
    [1e-24, "y"],
  ];
  const a = Math.abs(x);
  // prefixes read oddly on these units (Ykg, mdays): plain powers of ten instead
  // already-prefixed or squared units (µm²/s, mPa s) take plain numbers too: no "mµm²/s"
  const plainUnit =
    ["kg", "J", "kg m/s", "days", "u", "", "/s"].includes(unit) ||
    /^[µnm][a-zA-Z]|²/.test(unit);
  if (plainUnit && (a >= 1e4 || a < 1e-2))
    return `${fmtE(x, d - 1)} ${unit}`.trim();
  if (plainUnit) return `${+x.toPrecision(d)} ${unit}`.trim();
  if (a >= 1e27) return `${fmtE(x, d - 1)} ${unit}`;
  for (const [f, p] of P)
    if (a >= f * 0.9995) return `${+(x / f).toPrecision(d)} ${p}${unit}`;
  return `${fmtE(x, d)} ${unit}`;
};
/** a time as people say it: seconds and their small parts, then minutes, days, years, billions of years */
SB.span = (t, d = 3) => {
  const n = (x) => String(+x.toPrecision(d)),
    y = t / YEAR;
  return !isFinite(t) || t < 60
    ? SB.si(t, "s", d)
    : t < 5400
      ? `${n(t / 60)} min`
      : t < 172800
        ? `${n(t / 3600)} h`
        : y < 2
          ? `${n(t / 86400)} days`
          : y < 9999.5
            ? `${n(y)} years`
            : y < 999500
              ? `${n(y / 1e3)} thousand years`
              : y < 9.995e8
                ? `${n(y / 1e6)} million years`
                : y < 1e13
                  ? `${n(y / 1e9)} billion years`
                  : `${SB.plain(fmtE(y, d - 1))} years`;
};
/*
 * How much of the time asked for a level really worked out: share is 1 when it kept up. The clock
 * shows the speed it runs at (smoothed over some frames), not the speed that was asked for.
 */
SB.kept = (B, share) => {
  B.slowed = share < 1 - 1e-9;
  const p = 0.9 * (B.pace ?? 1) + 0.1 * Math.max(0, Math.min(1, share));
  B.pace = !B.slowed && p > 0.99 ? 1 : p;
};
SB.late = (B) => ((B.pace ?? 1) < 0.99 ? " (slowed to keep up)" : "");
SB.P = (W, H, s) => (x, y) => [W / 2 + x * s, H / 2 - y * s];
SB.arrow = (c, x1, y1, x2, y2, col = "#1a202c", w = 1.6) => {
  const a = Math.atan2(y2 - y1, x2 - x1),
    L = Math.hypot(x2 - x1, y2 - y1),
    h = Math.min(9, L / 2.5);
  c.strokeStyle = c.fillStyle = col;
  c.lineWidth = w;
  c.beginPath();
  c.moveTo(x1, y1);
  c.lineTo(x2, y2);
  c.stroke();
  c.beginPath();
  c.moveTo(x2, y2);
  c.lineTo(x2 - h * Math.cos(a - 0.4), y2 - h * Math.sin(a - 0.4));
  c.lineTo(x2 - h * Math.cos(a + 0.4), y2 - h * Math.sin(a + 0.4));
  c.fill();
};
// canvas and textContent show tags as text: 10<sup>26</sup> → 10²⁶
SB.plain = (t) =>
  String(t).replace(/<sup>(.*?)<\/sup>/g, (_, d) =>
    [...d]
      .map((ch) => "⁰¹²³⁴⁵⁶⁷⁸⁹"[ch] ?? (ch === "-" || ch === "−" ? "⁻" : ch))
      .join("")
  );
// text with real subscripts, superscripts and bars. In a name, _x or _{xy} is a subscript and a
// letter followed by U+0304 has a bar; <sub> and <sup> work too
SB.runs = (t) => {
  const out = [],
    re = /<su([bp])>(.*?)<\/su[bp]>|_\{(.*?)\}|_(\p{L}|\d)|([\s\S])\u0304/gu;
  let at = 0,
    m;
  t = String(t).normalize("NFD");
  while ((m = re.exec(t))) {
    if (m.index > at) out.push([t.slice(at, m.index), ""]);
    if (m[1]) out.push([m[2], m[1] === "b" ? "sub" : "sup"]);
    else if (m[5]) out.push([m[5], "bar"]);
    else out.push([m[3] ?? m[4], "sub"]);
    at = m.index + m[0].length;
  }
  if (at < t.length) out.push([t.slice(at), ""]);
  return out.map(([q, k]) => [q.normalize("NFC"), k]);
};
SB.html = (t) =>
  SB.runs(t)
    .map(([q, k]) =>
      k === "bar"
        ? `<span class="bar">${q}</span>`
        : k
          ? `<${k}>${q}</${k}>`
          : q
    )
    .join("");
SB.text = (c, t, x, y, col = "#1a202c", size = 12, align = "left") => {
  if (!SB.show.labels) return;
  const small = Math.round(size * 0.75),
    runs = SB.runs(t).map(([q, k]) => {
      c.font = `${k === "sub" || k === "sup" ? small : size}px system-ui`;
      return [q, k, c.measureText(q).width];
    }),
    w = runs.reduce((a, q) => a + q[2], 0);
  let X = align === "center" ? x - w / 2 : align === "right" ? x - w : x;
  c.textAlign = "left";
  c.fillStyle = "rgba(255,255,255,.75)";
  c.fillRect(X - 2, y - size + 1, w + 4, size + 3);
  c.fillStyle = col;
  for (const [q, k, l] of runs) {
    c.font = `${k === "sub" || k === "sup" ? small : size}px system-ui`;
    c.fillText(
      q,
      X,
      y + (k === "sub" ? size * 0.22 : k === "sup" ? -size * 0.35 : 0)
    );
    if (k === "bar")
      c.fillRect(
        X + l * 0.12,
        y - size * (/[a-zνπρω]/.test(q) && !/[bdhklt]/.test(q) ? 0.68 : 0.88),
        l * 0.8,
        Math.max(1, size / 13)
      );
    X += l;
  }
};
SB.segDist = (px, py, x1, y1, x2, y2) => {
  // distance from a point to a segment, and the nearest point on it
  const dx = x2 - x1,
    dy = y2 - y1,
    L2 = dx * dx + dy * dy || 1e-300,
    t = Math.max(0, Math.min(1, ((px - x1) * dx + (py - y1) * dy) / L2)),
    qx = x1 + t * dx,
    qy = y1 + t * dy;
  return [Math.hypot(px - qx, py - qy), qx, qy, t];
};
SB.crossT = (ax, ay, bx, by, cx, cy, dx, dy) => {
  // where the step a→b crosses segment c–d: [t along a→b, u along c→d] or null
  const rx = bx - ax,
    ry = by - ay,
    sx = dx - cx,
    sy = dy - cy,
    den = rx * sy - ry * sx;
  if (Math.abs(den) < 1e-300) return null;
  const t = ((cx - ax) * sy - (cy - ay) * sx) / den,
    u = ((cx - ax) * ry - (cy - ay) * rx) / den;
  return t >= 0 && t <= 1 && u >= 0 && u <= 1 ? [t, u] : null;
};
SB.expo = () => -Math.log(1 - Math.random()); // an exponential waiting time with mean 1
// graphs: plain paper, quiet axes, a few strong lines, book figures. In dark mode look.js turns
// them, and these inks become the blue and the red of 3Blue1Brown on black
SB.INK = {
  axis: "#8a94a3",
  number: "#5b6676",
  text: "#1a202c",
  blue: "#0079a0",
  red: "#d93a2a",
};
SB.paper = (c, x, y, w, h) => {
  c.fillStyle = "rgba(255,255,255,.93)";
  c.strokeStyle = "#dbe3ea";
  c.lineWidth = 1;
  c.beginPath();
  c.roundRect(x, y, w, h, 6);
  c.fill();
  c.stroke();
};
/** words on a graph: on its paper, so with nothing behind them */
SB.note = (c, t, x, y, col = SB.INK.text, size = 13, align = "left") => {
  c.font = `${size}px "STIX Two Text", "Cambria Math", Cambria, "Times New Roman", serif`;
  c.textAlign = align;
  c.fillStyle = col;
  c.fillText(t, x, y);
  c.textAlign = "left";
};
SB.hist = (c, x, y, w, h, bins, col, label) => {
  const m = Math.max(1, ...bins),
    bw = w / bins.length;
  SB.paper(c, x - 8, y - 6, w + 16, h + 14);
  c.fillStyle = col;
  bins.forEach((b, i) => {
    const bh = ((h - 16) * b) / m;
    c.fillRect(x + i * bw, y + h - bh, Math.max(1, bw - 1), bh);
  });
  c.fillStyle = SB.INK.axis;
  c.fillRect(x, y + h, w, 1);
  if (label) SB.note(c, label, x, y + 9);
};
// a disc drawn with a soft highlight, used by most levels
SB.disc = (c, x, y, r, col, ring) => {
  ball(c, x, y, Math.max(1.2, r), col[0], col[1]);
  if (ring) {
    c.strokeStyle = ring;
    c.lineWidth = 2;
    c.beginPath();
    c.arc(x, y, Math.max(1.2, r) + 3, 0, 7);
    c.stroke();
  }
};

// ---- the fields that act on a level, drawn behind its things (Rafael, 2026-12-21: no field that
// pushes something may be left undrawn). A level lists them in fieldsOf(), from the same expressions its
// step uses: { f(x, y) → [Fx, Fy], or z(x, y) → a field out of the page, col, name, avg }.
// Arrow directions are exact; lengths are logarithmic over three decades, since 1/r² spans far more than a
// linear arrow can show. avg smooths a field that flickers faster than the eye over recent frames.
SB.show = { fields: true, labels: true, flow: true };
SB.drawFields = (B, c, W, H, s) => {
  if (!SB.show.fields || !B.fieldsOf) return;
  // the plane's origin on the screen; where a joint view has been moved, it is not the middle
  const ox = W / 2,
    oy = H / 2;
  if (SB.scr) [W, H] = SB.scr;
  const D = Math.max(30, Math.min(52, W / 20)),
    nx = Math.ceil(W / D),
    ny = Math.ceil(H / D),
    x0 = (W - (nx - 1) * D) / 2,
    y0 = (H - (ny - 1) * D) / 2;
  let line = SB.fieldLine ?? 0;
  B.fieldsOf().forEach((F, n) => {
    // The field of many bodies takes longer than a picture may: then only every second, third or
    // fourth arrow is worked out anew, in turns, and none is older than four pictures.
    const place = `${nx}:${ny}:${s.toPrecision(6)}:${ox.toFixed(1)}:${oy.toFixed(1)}`,
      held = ((B.fieldKept ??= [])[n] ??= {}),
      turns = held.place === place && !F.avg ? held.turns : 1,
      val = turns > 1 ? held.val : new Float64Array(2 * nx * ny),
      from = performance.now(),
      mags = [];
    held.turn = ((held.turn ?? 0) + 1) % turns;
    for (let j = 0; j < ny; j++)
      for (let i = 0; i < nx; i++) {
        if (turns > 1 && (i + 2 * j) % turns !== held.turn) continue;
        const x = (x0 + i * D - ox) / s,
          y = (oy - y0 - j * D) / s,
          k = 2 * (j * nx + i);
        if (F.z) val[k] = F.z(x, y);
        else {
          const v = F.f(x, y);
          val[k] = v[0];
          val[k + 1] = v[1];
        }
      }
    const whole = (performance.now() - from) * turns;
    held.cost = held.place === place ? 0.9 * held.cost + 0.1 * whole : whole;
    held.place = place;
    held.val = val;
    held.turns = Math.max(1, Math.min(4, Math.ceil(held.cost / 2)));
    if (F.avg) {
      const key = `${n}:${nx}:${ny}:${s.toPrecision(4)}:${Math.round(ox)}:${Math.round(oy)}`,
        old = B.fieldAvg;
      if (old?.key === key)
        for (let k = 0; k < val.length; k++)
          val[k] = old.val[k] + 0.06 * (val[k] - old.val[k]);
      B.fieldAvg = { key, val: val.slice() };
    }
    for (let k = 0; k < val.length; k += 2) {
      const m = Math.hypot(val[k], val[k + 1]);
      if (m > 0) mags.push(m);
    }
    if (!mags.length) return;
    mags.sort((a, b) => a - b);
    const ref = mags[Math.floor(mags.length * 0.97)];
    if (!F.z) SB.flowMarks(B, n, F.col, c, val, { nx, ny, x0, y0, D, ref });
    c.lineCap = "round";
    // three strengths share a path each, so a full page costs three strokes
    for (let band = 0; band < 3; band++) {
      const path = new Path2D(),
        tips = new Path2D();
      for (let j = 0; j < ny; j++)
        for (let i = 0; i < nx; i++) {
          const k = 2 * (j * nx + i),
            m = Math.hypot(val[k], val[k + 1]);
          if (!(m > ref * 1e-3)) continue;
          const r = Math.min(1, 1 + Math.log10(m / ref) / 3);
          if (Math.min(2, Math.floor(r * 3)) !== band) continue;
          const px = x0 + i * D,
            py = y0 + j * D;
          if (F.z) {
            const R = 2 + 3 * r;
            path.moveTo(px + R, py);
            path.arc(px, py, R, 0, 2 * Math.PI);
            if (val[k] > 0) tips.rect(px - 1, py - 1, 2, 2);
            else {
              const e = R * 0.7;
              path.moveTo(px - e, py - e);
              path.lineTo(px + e, py + e);
              path.moveTo(px + e, py - e);
              path.lineTo(px - e, py + e);
            }
          } else {
            const L = (0.2 + 0.62 * r) * D,
              ux = val[k] / m,
              uy = -val[k + 1] / m,
              bx = px + (ux * L) / 2,
              by = py + (uy * L) / 2,
              h = 2.5 + 2.5 * r;
            path.moveTo(px - (ux * L) / 2, py - (uy * L) / 2);
            path.lineTo(bx, by);
            tips.moveTo(bx, by);
            tips.lineTo(bx - h * (ux + 0.5 * uy), by - h * (uy - 0.5 * ux));
            tips.lineTo(bx - h * (ux - 0.5 * uy), by - h * (uy + 0.5 * ux));
            tips.closePath();
          }
        }
      const a = [0.16, 0.3, 0.5][band];
      c.strokeStyle = c.fillStyle = `rgba(${F.col},${a})`;
      c.lineWidth = 1 + band * 0.25;
      c.stroke(path);
      c.fill(tips);
    }
    SB.text(
      c,
      F.name,
      W - 90,
      H - 46 - 15 * line++,
      `rgb(${F.col})`,
      11,
      "right"
    );
  });
  if (SB.fieldLine !== undefined) SB.fieldLine = line;
};
const FIELD_E = "192,57,43",
  FIELD_B = "44,90,160",
  FIELD_G = "91,75,138";

// Markers that glide the way a field points, faster where it is stronger (Rafael, 2026-12-21). They
// are not matter: nothing feels them. They ride on the same grid of values the arrows show, which
// already is the total of every source of that field.
SB.flowMarks = (B, n, col, c, val, { nx, ny, x0, y0, D, ref }) => {
  if (!SB.show.flow) return;
  const all = (B.flowPool ??= []),
    count = Math.min(110, Math.round((nx * ny) / 4)),
    pool = (all[n] ??= []),
    now = performance.now(),
    dt = Math.min(0.05, (now - (pool.t ?? now)) / 1000);
  pool.t = now;
  const w = (nx - 1) * D,
    h = (ny - 1) * D;
  pool.length = Math.min(pool.length, count);
  while (pool.length < count)
    pool.push([Math.random() * w, Math.random() * h, 3 * Math.random()]);
  const dot = SB.markDot(col);
  for (const p of pool) {
    p[2] -= dt;
    if (p[2] <= 0 || p[0] < 0 || p[1] < 0 || p[0] >= w || p[1] >= h) {
      p[0] = Math.random() * w;
      p[1] = Math.random() * h;
      p[2] = 1.5 + 1.5 * Math.random();
    }
    // the field between the four nearest grid points
    const i = Math.min(nx - 2, Math.floor(p[0] / D)),
      j = Math.min(ny - 2, Math.floor(p[1] / D)),
      u = p[0] / D - i,
      v = p[1] / D - j,
      k = 2 * (j * nx + i),
      at = (o) =>
        (1 - v) * ((1 - u) * val[k + o] + u * val[k + 2 + o]) +
        v * ((1 - u) * val[k + 2 * nx + o] + u * val[k + 2 * nx + 2 + o]),
      fx = at(0),
      fy = at(1),
      m = Math.hypot(fx, fy);
    if (!(m > ref * 1e-3)) {
      p[2] = 0;
      continue;
    }
    const r = Math.min(1, 1 + Math.log10(m / ref) / 3),
      sp = 14 + 70 * r;
    p[0] += (sp * dt * fx) / m;
    p[1] -= (sp * dt * fy) / m;
    const R = 2.6 + 1.2 * r;
    c.drawImage(dot, x0 + p[0] - R, y0 + p[1] - R, 2 * R, 2 * R);
  }
};
SB.dots = new Map();
SB.markDot = (col) => {
  let S = SB.dots.get(col);
  if (!S) {
    S = document.createElement("canvas");
    S.width = S.height = 32;
    const g = S.getContext("2d");
    for (const [R, a] of [
      [16, 0.2],
      [8, 0.85],
    ]) {
      g.fillStyle = `rgba(${col},${a})`;
      g.beginPath();
      g.arc(16, 16, R, 0, 7);
      g.fill();
    }
    SB.dots.set(col, S);
  }
  return S;
};
