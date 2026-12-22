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
  for (const [f, p] of P)
    if (a >= f * 0.9995) return `${+(x / f).toPrecision(d)} ${p}${unit}`;
  return `${fmtE(x, d)} ${unit}`;
};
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
SB.text = (c, t, x, y, col = "#1a202c", size = 12, align = "left") => {
  t = SB.plain(t);
  c.font = `${size}px system-ui`;
  c.textAlign = align;
  c.fillStyle = "rgba(255,255,255,.75)";
  const w = c.measureText(t).width,
    x0 = align === "center" ? x - w / 2 : align === "right" ? x - w : x;
  c.fillRect(x0 - 2, y - size + 1, w + 4, size + 3);
  c.fillStyle = col;
  c.fillText(t, x, y);
  c.textAlign = "left";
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
SB.hist = (c, x, y, w, h, bins, col, label) => {
  const m = Math.max(1, ...bins);
  c.fillStyle = "rgba(255,255,255,.85)";
  c.fillRect(x, y, w, h);
  c.strokeStyle = "#cbd5e0";
  c.strokeRect(x, y, w, h);
  c.fillStyle = col;
  const bw = w / bins.length;
  bins.forEach((b, i) => {
    const bh = ((h - 16) * b) / m;
    c.fillRect(x + i * bw, y + h - bh, Math.max(1, bw - 0.5), bh);
  });
  if (label) SB.text(c, label, x + 4, y + 12, "#4a5568", 11);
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
SB.show = { fields: true };
SB.drawFields = (B, c, W, H, s) => {
  if (!SB.show.fields || !B.fieldsOf) return;
  const D = Math.max(26, Math.min(44, W / 24)),
    nx = Math.ceil(W / D),
    ny = Math.ceil(H / D),
    x0 = (W - (nx - 1) * D) / 2,
    y0 = (H - (ny - 1) * D) / 2;
  let line = 0;
  B.fieldsOf().forEach((F, n) => {
    const val = new Float64Array(2 * nx * ny),
      mags = [];
    for (let j = 0; j < ny; j++)
      for (let i = 0; i < nx; i++) {
        const x = (x0 + i * D - W / 2) / s,
          y = (H / 2 - y0 - j * D) / s,
          k = 2 * (j * nx + i);
        if (F.z) val[k] = F.z(x, y);
        else {
          const v = F.f(x, y);
          val[k] = v[0];
          val[k + 1] = v[1];
        }
      }
    if (F.avg) {
      const key = `${n}:${nx}:${ny}:${s.toPrecision(4)}`,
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
};
const FIELD_E = "192,57,43",
  FIELD_B = "44,90,160",
  FIELD_G = "91,75,138";
