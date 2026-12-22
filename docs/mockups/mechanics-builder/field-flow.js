/*
 * Markers that glide along field lines (Rafael, 2026-12-21). They are not
 * matter: they show which way the combined field points, and move faster where
 * it is stronger. Nothing feels them. Lines carry the field's strength as a
 * third number per point; without it the markers move evenly.
 */
const flowClock = { t: 0 };
function flowDots(c, lines, color, r = 1.9, speed = 42) {
  if (!layers.flow || !lines.length) return;
  // the picture's typical strength: the geometric mean along every line
  let s = 0,
    k = 0;
  for (const L of lines)
    for (const p of L)
      if (p[2] > 0) {
        s += Math.log(p[2]);
        k++;
      }
  const ref = k ? Math.exp(s / k) : 1,
    gap = 0.95; // seconds between markers on one line
  const dots = [];
  for (const L of lines) {
    if (L.length < 2) continue;
    // the time a marker needs to each point, dt = ds/v
    const T = [0];
    for (let i = 1; i < L.length; i++) {
      const ds = Math.hypot(L[i][0] - L[i - 1][0], L[i][1] - L[i - 1][1]),
        f =
          L[i][2] > 0 ? Math.min(3, Math.max(0.35, (L[i][2] / ref) ** 0.4)) : 1;
      T.push(T[i - 1] + ds / (speed * f));
    }
    const end = T[T.length - 1];
    if (end < 0.12) continue;
    let i = 1;
    for (let at = flowClock.t % gap; at < end; at += gap) {
      while (T[i] < at) i++;
      const u = (at - T[i - 1]) / (T[i] - T[i - 1] || 1);
      dots.push([
        L[i - 1][0] + u * (L[i][0] - L[i - 1][0]),
        L[i - 1][1] + u * (L[i][1] - L[i - 1][1]),
      ]);
    }
  }
  // stamped from one small picture: a path of hundreds of circles costs the
  // GPU enough to drop frames
  const R = 2.1 * r,
    dot = dotSprite(color);
  for (const [x, y] of dots) c.drawImage(dot, x - R, y - R, 2 * R, 2 * R);
}
const dotSprites = new Map();
function dotSprite(color) {
  let S = dotSprites.get(color);
  if (!S) {
    S = document.createElement("canvas");
    S.width = S.height = 32;
    const g = S.getContext("2d");
    for (const [R, a] of [
      [16, 0.22],
      [16 / 2.1, 0.95],
    ]) {
      g.fillStyle = `rgba(${color},${a})`;
      g.beginPath();
      g.arc(16, 16, R, 0, 2 * Math.PI);
      g.fill();
    }
    dotSprites.set(color, S);
  }
  return S;
}
