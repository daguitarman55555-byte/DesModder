/*
 * How a field looks: many short arrows that glide along it. They are not
 * matter: they show which way the combined field points and how strong it is.
 * Nothing feels them.
 */
const flowClock = { t: 0 };
/** a picture's typical strength: the geometric mean along every line */
function fieldRef(lines) {
  let s = 0,
    k = 0;
  for (const L of lines)
    for (const p of L)
      if (p[2] > 0) {
        s += Math.log(p[2]);
        k++;
      }
  return k ? Math.exp(s / k) : 1;
}
/**
 * The colours of a field from where it is weak to where it is strong, after 3Blue1Brown's: the hue climbs with the
 * strength, so it can be seen without a scale. One row for the bright page and one for the dark one.
 */
const FIELD_HUES = {
  "44,90,160": [["122,172,236", "44,104,206", "62,42,158"], ["38,92,190", "88,196,221", "236,252,255"]], // prettier-ignore
  "13,128,116": [["112,200,186", "13,140,126", "10,84,110"], ["16,112,104", "92,208,179", "236,255,246"]], // prettier-ignore
  "192,57,43": [["246,170,110", "222,78,52", "146,24,84"], ["168,48,44", "255,134,47", "255,244,196"]], // prettier-ignore
};
const SHADES = 12;
const hueLists = new Map();
/** its shades, weakest first, as rgb words that both looks leave alone */
function shadesOf(rgb) {
  const base = rgb.replace(/\s/g, ""),
    key = base + Look.dark;
  let S = hueLists.get(key);
  if (!S) {
    const stops = (FIELD_HUES[base]?.[+Look.dark] ?? [base, base, base]).map(
      (c) => c.split(",").map(Number)
    );
    S = Array.from({ length: SHADES }, (_, k) => {
      const u = (2 * k) / (SHADES - 1),
        i = Math.min(1, Math.floor(u));
      return stops[i]
        .map((v, n) => Math.round(v + (u - i) * (stops[i + 1][n] - v)))
        .join(",");
    });
    hueLists.set(key, S);
  }
  return S;
}
/**
 * A field as a crowd of short arrows (Rafael, 2026-12-26: "the vector arrows are too long", with pictures of dense
 * quivers): each is a thin, slightly bent piece of the field's own line with a small head. Its length and its ink
 * follow the strength, so the picture is dark where the field dies out and gleams where it is strong. They glide a
 * little way along the field, come up and fade away, each in its own time.
 */
class Quiver {
  constructor(rgb) {
    this.hues = shadesOf(rgb);
    this.tails = new Map(); // shade and ink → path
    this.heads = new Map();
  }
  /** how long an arrow is where the field is s times its typical strength; `full`: the longest */
  static long(s, full) {
    return full * Math.min(1, 0.22 + (0.78 * s) / (0.45 + s));
  }
  /** P: points from tail to tip, in pixels; s: strength over the typical one; fade: how far it has come up */
  add(P, s, fade = 1, head = 2.6) {
    const ink = Math.round(8 * Math.min(1, s) * fade);
    if (ink < 1 || P.length < 2) return;
    const shade = Math.min(SHADES, Math.max(1, Math.round(s < 1 ? s * 0.55 * SHADES : SHADES * (0.55 + 0.15 * Math.log2(s))))), // prettier-ignore
      key = shade * 16 + ink,
      of = (all) => all.get(key) ?? all.set(key, new Path2D()).get(key),
      t = of(this.tails),
      n = P.length - 1,
      [x, y] = P[n],
      [a, b] = P[n - 1],
      d = Math.sqrt((x - a) ** 2 + (y - b) ** 2) || 1,
      // a weak arrow has a smaller head as well
      r = head * (0.55 + 0.45 * Math.min(1, s)),
      ex = ((x - a) / d) * r,
      ey = ((y - b) / d) * r;
    t.moveTo(...P[0]);
    for (let i = 1; i < n; i++)
      t.quadraticCurveTo(P[i][0], P[i][1], (P[i][0] + P[i + 1][0]) / 2, (P[i][1] + P[i + 1][1]) / 2); // prettier-ignore
    t.lineTo(x, y);
    const h = of(this.heads);
    h.moveTo(x + 1.3 * ex, y + 1.3 * ey);
    h.lineTo(x - ex - 0.75 * ey, y - ey + 0.75 * ex);
    h.lineTo(x - ex + 0.75 * ey, y - ey - 0.75 * ex);
    h.closePath();
  }
  draw(c, alpha = 1, width = 1.1) {
    c.save();
    c.lineCap = "round";
    c.lineJoin = "round";
    const was = c.globalAlpha;
    for (const [heads, all] of [[false, this.tails], [true, this.heads]]) // prettier-ignore
      for (const [key, p] of all) {
        const shade = key >> 4,
          ink = (key & 15) / 8,
          hue = Look.own(`rgb(${this.hues[shade - 1]})`);
        if (heads) {
          c.globalAlpha = was * alpha * ink;
          c.fillStyle = hue;
          c.fill(p);
          continue;
        }
        c.strokeStyle = hue;
        // what is strong glows a little
        if (shade > 0.6 * SHADES) {
          c.globalAlpha = was * alpha * ink * (Look.dark ? 0.16 : 0.08);
          c.lineWidth = 4.5 * width;
          c.stroke(p);
        }
        c.globalAlpha = was * alpha * ink * 0.72;
        c.lineWidth = width;
        c.stroke(p);
      }
    c.restore();
  }
}
/** a number from 0 to 1 that belongs to a place of the paper for good */
const spotDice = (i, j, k) => {
  const v = Math.sin(i * 127.1 + j * 311.7 + k * 74.7) * 43758.5453;
  return v - Math.floor(v);
};
/**
 * The field F(x, y) → [Fx, Fy] of the sheet as a quiver over all that is in view. The arrows belong to the paper: they
 * stay with it when it is moved. `ref`: the strength that has full ink. `off(x, y)`: a place that is not to be drawn on.
 */
function arrowField(c, m, F, rgb, ref, off = () => false, alpha = 1) {
  const { left, right, bottom, top } = m.M,
    ppm = (m.px(right, 0)[0] - m.px(left, 0)[0]) / (right - left),
    // 14 to 20 pixels from one to the next, in steps, so that none slides when the view is moved
    g = 2 ** (Math.ceil(2 * Math.log2(14 / ppm)) / 2),
    full = 1.35 * g, // the longest arrow, a cell and a third
    quiver = new Quiver(rgb),
    go = layers.flow,
    BEAT = 3.2, // seconds from its coming up to its going
    STEPS = 4;
  for (let j = Math.floor(bottom / g); j <= Math.ceil(top / g); j++)
    for (let i = Math.floor(left / g); i <= Math.ceil(right / g); i++) {
      let x = (i + 0.5 * (j & 1) + 0.3 * (spotDice(i, j, 1) - 0.5)) * g,
        y = (j + 0.3 * (spotDice(i, j, 2) - 0.5)) * g,
        [a, b] = F(x, y),
        f = Math.sqrt(a * a + b * b);
      const s = f / ref;
      if (!(s > 0.05) || off(x, y)) continue;
      const long = Quiver.long(s, full),
        u = go ? (flowClock.t / BEAT + spotDice(i, j, 3)) % 1 : 0.5,
        // it comes up, stays, and fades away while it glides over half its cell
        fade = go ? Math.min(1, 4.5 * u, 4.5 * (1 - u)) : 1,
        h = long / STEPS,
        P = [];
      // back to where its tail is, then along the field to its tip
      const start = -0.5 * long + (u - 0.5) * 0.9 * g * Math.min(1, 0.4 + s);
      x += (start * a) / f;
      y += (start * b) / f;
      P.push(m.px(x, y));
      for (let k = 0; k < STEPS; k++) {
        [a, b] = F(x, y);
        f = Math.sqrt(a * a + b * b);
        if (!(f > 0)) break;
        x += (h * a) / f;
        y += (h * b) / f;
        if (off(x, y)) break;
        P.push(m.px(x, y));
      }
      if (P.length > STEPS >> 1) quiver.add(P, s, fade);
    }
  quiver.draw(c, alpha);
}
/**
 * The same small arrows inside a machine, where the lines [x, y, strength] of its field are known already: they
 * follow one another along each line, in pixels. `size`: how big a head; `flip`: −1 if the field points the other way.
 */
function arrowsAlong(
  c,
  lines,
  rgb,
  alpha,
  size,
  flip = 1,
  ref = fieldRef(lines)
) {
  const quiver = new Quiver(rgb),
    full = 5.5 * size,
    gap = 1.55 * full,
    speed = 4 * size; // pixels a second
  lines.forEach((L, n) => {
    if (L.length < 2) return;
    const S = [0];
    for (let i = 1; i < L.length; i++)
      S.push(S[i - 1] + Math.hypot(L[i][0] - L[i - 1][0], L[i][1] - L[i - 1][1])); // prettier-ignore
    const end = S[S.length - 1],
      spot = (at) => {
        let i = 1;
        while (i < L.length - 1 && S[i] < at) i++;
        const u = (at - S[i - 1]) / (S[i] - S[i - 1] || 1);
        return [0, 1, 2].map((k) => L[i - 1][k] + u * (L[i][k] - L[i - 1][k]));
      },
      // as many as there is room for, so that a short line has one too
      room = end / Math.max(1, Math.round(end / gap)),
      move = layers.flow ? (flowClock.t * speed) / room : 0,
      first = (((flip * move + n * 0.618034) % 1) + 1) % 1;
    for (let at = first * room; at < end; at += room) {
      const f = spot(at)[2],
        s = f > 0 ? f / ref : 1,
        long = Math.min(0.8 * end, Quiver.long(s, full)),
        a = Math.max(0, at - long / 2),
        b = Math.min(end, at + long / 2),
        P = [0, 1, 2, 3].map((k) => spot(a + (k * (b - a)) / 3));
      if (flip < 0) P.reverse();
      quiver.add(P, s, Math.min(1, (3 * Math.min(at, end - at)) / long), size);
    }
  });
  quiver.draw(c, alpha, Math.max(0.6, 0.42 * size));
}
