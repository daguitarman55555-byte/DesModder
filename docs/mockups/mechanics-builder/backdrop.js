/*
 * What stands behind the sheet (Rafael, 2026-12-26: "we should also be able to add a background or change it
 * between the presets"). Each scene is painted here, by rule and by seeded chance, in a few flat layers that
 * move past each other as one goes along. The ground of a scene is the ground of the sheet. By day it is pale
 * and by night deep, so that the ink on it is always read. It is only a picture: nothing on the sheet feels it.
 */
const Backdrop = (() => {
  const { sin, cos, PI, max, min, abs, floor } = Math;
  const W = 2400, // a layer, which begins again at its end
    H = 1000,
    Z = 720; // the row of the horizon in it
  let night = null; // a page with its own light and dark says so (the workshop)
  const dark = () => night ?? !!window.Look?.dark;
  const pick = (day, night) => (dark() ? night : day);
  const chance = (seed) => () =>
    (seed = (seed * 16807 + 11) % 2147483647) / 2147483647;

  // ---------------------------------------------------------------- brushes
  /** a line of hills that joins on to itself: waves of whole numbers across the layer */
  function ridge(seed, high, first = 2, sharp = 0.55, n = 7) {
    const r = chance(seed),
      waves = Array.from({ length: n }, (_, i) => [
        first * (i + 1) + floor(r() * 2),
        r() * 2 * PI,
        sharp ** i,
      ]);
    const all = waves.reduce((s, w) => s + w[2], 0);
    return (x) => {
      let y = 0;
      for (const [k, a, b] of waves) y += b * sin((2 * PI * k * x) / W + a);
      return (high * (y / all + 1)) / 2;
    };
  }
  /** the same with peaks: |sin| turned over */
  function peaks(seed, high, first = 3) {
    const r = chance(seed),
      waves = Array.from({ length: 6 }, (_, i) => [first * 2 ** i, r() * PI, 0.5 ** i]); // prettier-ignore
    return (x) => {
      let y = 0;
      for (const [k, a, b] of waves) y += b * (1 - abs(sin((PI * k * x) / W + a))) ** 1.25; // prettier-ignore
      return (high * y) / 1.75;
    };
  }
  function land(c, f, colour, to = Z + 40) {
    c.fillStyle = colour;
    c.beginPath();
    c.moveTo(0, to);
    for (let x = 0; x <= W; x += 6) c.lineTo(x, Z - f(x));
    c.lineTo(W, to);
    c.fill();
  }
  const fade = (c, y0, y1, ...stops) => {
    const G = c.createLinearGradient(0, y0, 0, y1);
    stops.forEach((s, i) => G.addColorStop(i / (stops.length - 1), s));
    return G;
  };
  function glow(c, x, y, r, colour, a = 1) {
    const G = c.createRadialGradient(x, y, 0, x, y, r);
    G.addColorStop(0, `rgba(${colour},${a})`);
    G.addColorStop(0.4, `rgba(${colour},${0.35 * a})`);
    G.addColorStop(1, `rgba(${colour},0)`);
    c.fillStyle = G;
    c.fillRect(x - r, y - r, 2 * r, 2 * r);
  }
  function disc(c, x, y, r, colour) {
    c.fillStyle = colour;
    c.beginPath();
    c.arc(x, y, r, 0, 7);
    c.fill();
  }
  function stars(c, seed, n, w = W, h = H, colour = "255,255,255") {
    const r = chance(seed);
    for (let i = 0; i < n; i++) {
      const s = 0.4 + 1.3 * r() ** 5;
      disc(c, r() * w, r() * h, s, `rgba(${colour},${0.25 + 0.7 * r()})`);
      if (s > 1.3) glow(c, r() * w, r() * h, 9, colour, 0.35);
    }
  }
  /** a heap of soft balls with a flat underside */
  function cloud(c, x, y, s, colour, r) {
    for (let i = 0; i < 16; i++) {
      const u = (r() - 0.5) * 2,
        q = s * (0.24 + 0.24 * r()) * (1.15 - abs(u));
      glow(c, x + u * s, y - q * 0.75 * r(), q * 1.5, colour, 0.42);
    }
  }
  function clouds(c, seed, n, colour, lo = 90, hi = 330) {
    const r = chance(seed);
    for (let i = 0; i < n; i++) {
      const x = 180 + ((W - 360) * (i + 0.7 * r())) / n;
      cloud(c, x, lo + (hi - lo) * r(), 60 + 90 * r(), colour, r);
    }
  }
  function fir(c, x, y, h, colour) {
    c.fillStyle = colour;
    c.beginPath();
    c.moveTo(x, y - h);
    for (let i = 1; i <= 5; i++) {
      const w = (h * 0.24 * i) / 5,
        t = y - h + (h * 0.94 * i) / 5;
      c.lineTo(x + w, t);
      c.lineTo(x + w * 0.55, t - h * 0.02);
    }
    c.lineTo(x + h * 0.025, y - h * 0.06);
    c.lineTo(x + h * 0.025, y + 6);
    c.lineTo(x - h * 0.025, y + 6);
    c.lineTo(x - h * 0.025, y - h * 0.06);
    for (let i = 5; i >= 1; i--) {
      const w = (h * 0.24 * i) / 5,
        t = y - h + (h * 0.94 * i) / 5;
      c.lineTo(x - w * 0.55, t - h * 0.02);
      c.lineTo(x - w, t);
    }
    c.fill();
  }
  function tree(c, x, y, h, leaf, wood, r) {
    c.strokeStyle = wood;
    c.lineCap = "round";
    c.lineWidth = h * 0.07;
    c.beginPath();
    c.moveTo(x, y + 4);
    c.lineTo(x, y - h * 0.55);
    c.stroke();
    for (let i = 0; i < 9; i++)
      disc(c, x + (r() - 0.5) * h * 0.55, y - h * (0.5 + 0.38 * r()), h * (0.13 + 0.1 * r()), leaf); // prettier-ignore
  }
  function craters(c, seed, n, light, shade, from = Z + 6) {
    const r = chance(seed);
    for (let i = 0; i < n; i++) {
      const y = from + (H - from) * r() ** 1.5,
        s = (6 + 50 * r() ** 2) * (0.3 + (y - from) / 200),
        x = s + r() * (W - 2 * s);
      c.fillStyle = shade;
      c.beginPath();
      c.ellipse(x, y, s, s * 0.24, 0, 0, 7);
      c.fill();
      c.strokeStyle = light;
      c.lineWidth = max(1, s * 0.05);
      c.beginPath();
      c.ellipse(x, y + s * 0.03, s, s * 0.24, 0, 0.1, PI - 0.1);
      c.stroke();
    }
  }
  function mist(c, y, h, colour, a) {
    c.fillStyle = fade(c, y - h, y + h * 0.4, `rgba(${colour},0)`, `rgba(${colour},${a})`, `rgba(${colour},0)`); // prettier-ignore
    c.fillRect(0, y - h, W, h * 1.4);
  }
  const box = (c, x, y, w, h, colour) => {
    c.fillStyle = colour;
    c.fillRect(x, y, w, h);
  };

  // ---------------------------------------------------------------- scenes
  // sky(c, w, h): what stays behind all; layers: [how much it goes along, paint]; ground: [above, below]
  const outdoors = {
    meadow: {
      name: "Meadow",
      sky: () => pick(["#cfe6f7", "#eaf4fb", "#fbf7ea"], ["#0a1426", "#13243c", "#27405a"]), // prettier-ignore
      layers: () => [
        [
          0.02,
          (c) => {
            // prettier-ignore
            if (dark()) { stars(c, 5, 260, W, 520); glow(c, 1500, 170, 130, "220,230,255", 0.35); disc(c, 1500, 170, 26, "#dfe6f5"); } // prettier-ignore
          else { glow(c, 1500, 190, 260, "255,244,205", 0.9); disc(c, 1500, 190, 34, "#fff6d8"); } // prettier-ignore
          },
        ],
        [0.05, (c) => clouds(c, 21, 9, pick("255,255,255", "70,92,125"))],
        [0.09, (c) => (land(c, ridge(3, 190), pick("#cddfe0", "#1b3145")), mist(c, Z - 40, 110, pick("245,248,240", "40,62,84"), 0.5))], // prettier-ignore
        [0.16, (c) => land(c, ridge(8, 120, 3), pick("#c4dcb9", "#17302e"))],
        [
          0.27,
          (c) => {
            // prettier-ignore
            const f = ridge(12, 66, 3), r = chance(9); // prettier-ignore
            for (let i = 0; i < 34; i++) { const x = 40 + r() * (W - 80); tree(c, x, Z - f(x) + 4, 44 + 44 * r(), pick("#a5c794", "#12291f"), pick("#a99778", "#1c2420"), r); } // prettier-ignore
            land(c, f, pick("#b6d4a0", "#143024"));
            for (let i = 0; i < 900; i++) { const x = r() * W, y = Z - f(x) + 6 + r() * 60; c.strokeStyle = pick("rgba(120,160,95,.35)", "rgba(70,120,85,.3)"); c.beginPath(); c.moveTo(x, y); c.lineTo(x + 3 * r(), y - 5 - 6 * r()); c.stroke(); } // prettier-ignore
          },
        ],
      ],
      ground: () => pick(["#b6d4a0", "#d9e6c8"], ["#143024", "#0a1612"]),
    },
    forest: {
      name: "Forest",
      sky: () => pick(["#dfeceb", "#eef4ec", "#f6f6e8"], ["#07131a", "#0d2024", "#1a3631"]), // prettier-ignore
      layers: () =>
        [
          [0.05, 0.42, 190, 150, 60],
          [0.11, 0.62, 230, 110, 48],
          [0.2, 0.82, 280, 60, 34],
          [0.33, 1, 340, 12, 20],
        ].map(([k, deep, tall, up, n], q) => [
          k,
          (c) => {
            // prettier-ignore
            const f = ridge(31 + q, 40 + up), r = chance(7 + q), a = [226, 236, 226], b = pick([133, 170, 138], [6, 20, 19]), far = pick(a, [30, 60, 56]); // prettier-ignore
            const col = `rgb(${far.map((v, i) => Math.round(v + (b[i] - v) * deep)).join()})`; // prettier-ignore
            for (let i = 0; i < n; i++) { const x = ((i + 0.8 * r()) * W) / n, h = tall * (0.6 + 0.5 * r()); if (x > 80 && x < W - 80) fir(c, x, Z - f(x) + 5, h, col); } // prettier-ignore
            land(c, f, col);
            mist(c, Z - 10, 170, pick("250,252,244", "34,66,62"), 0.4 * (1 - deep) + 0.12); // prettier-ignore
          },
        ]),
      ground: () => pick(["#a9c5a5", "#d6e2cd"], ["#0b1f1c", "#050d0c"]),
    },
    mountains: {
      name: "Mountains",
      sky: () => pick(["#c9ddf0", "#e4edf5", "#fbeee3"], ["#070d1f", "#131f3a", "#3a3a5a"]), // prettier-ignore
      layers: () => [
        [0.02, (c) => { if (dark()) stars(c, 15, 420, W, 480); else glow(c, 700, 420, 420, "255,226,196", 0.7); }], // prettier-ignore
        [0.05, (c) => (land(c, peaks(4, 430), pick("#cad5e4", "#232e4b")), mist(c, Z - 60, 190, pick("250,240,232", "58,58,92"), 0.6))], // prettier-ignore
        [
          0.1,
          (c) => {
            // prettier-ignore
            const f = peaks(17, 340);
            land(c, f, pick("#b3c2d6", "#1a2440"));
            // snow lies above a height, with a ragged lower edge
            const e = peaks(44, 60, 24);
            c.fillStyle = pick("#f8fbfe", "#5b6890");
            for (let x = 0; x < W; x += 2) {
              const low = 165 + e(x);
              if (f(x) > low) c.fillRect(x, Z - f(x), 2.5, f(x) - low);
            }
            mist(c, Z - 20, 140, pick("246,244,242", "42,48,80"), 0.6);
          },
        ],
        [0.18, (c) => { const f = ridge(23, 130, 3), r = chance(3); for (let i = 0; i < 130; i++) { const x = 30 + r() * (W - 60); fir(c, x, Z - f(x) + 4, 26 + 34 * r(), pick("#9fb7ad", "#101c2a")); } land(c, f, pick("#a9c0b2", "#111e2b")); }], // prettier-ignore
      ],
      ground: () => pick(["#b4c9ba", "#dde6dc"], ["#0f1b26", "#070c13"]),
    },
    desert: {
      name: "Desert",
      sky: () => pick(["#d4e7f3", "#f3efdf", "#fde4c4"], ["#0c0b22", "#2a1a3d", "#6b3546"]), // prettier-ignore
      layers: () => [
        [0.02, (c) => { if (dark()) stars(c, 25, 420, W, 460), disc(c, 1650, 200, 22, "#f1e4d2"); else glow(c, 1650, 260, 340, "255,238,200", 1), disc(c, 1650, 260, 40, "#fffaea"); }], // prettier-ignore
        [
          0.06,
          (c) => {
            // prettier-ignore
            const r = chance(41); // tables of rock
            for (let i = 0; i < 8; i++) { const x = 120 + (i * (W - 300)) / 8, w = 70 + 130 * r(), h = 60 + 120 * r(); c.fillStyle = pick("#eccbb0", "#4a2740"); c.beginPath(); c.moveTo(x - 30, Z + 10); c.lineTo(x + 4, Z - h); c.lineTo(x + w - 6, Z - h - 5); c.lineTo(x + w + 34, Z + 10); c.fill(); } // prettier-ignore
          },
        ],
        ...[
          [0.1, 90, 2, "#f3dcb4", "#4d2b38"],
          [0.18, 62, 3, "#efd2a2", "#3b2130"],
          [0.3, 36, 3, "#ebc892", "#2b1826"],
        ].map(([k, h, n, a, b], q) => [
          k,
          (c) => {
            // prettier-ignore
            const f = ridge(51 + q, h, n, 0.4, 4);
            land(c, f, pick(a, b));
            c.strokeStyle = pick(
              "rgba(190,140,80,.16)",
              "rgba(255,190,150,.07)"
            );
            for (let i = 1; i < 6; i++) { c.beginPath(); for (let x = 0; x <= W; x += 10) c.lineTo(x, Z - f(x) + 9 * i + 2 * sin(x / 40 + i)); c.stroke(); } // prettier-ignore
          },
        ]),
      ],
      ground: () => pick(["#ebc892", "#f7e6c8"], ["#2b1826", "#130a12"]),
    },
    sea: {
      name: "Sea shore",
      sky: () => pick(["#bfe0f4", "#e0f1f8", "#fdf6e6"], ["#050d20", "#0d2140", "#254a68"]), // prettier-ignore
      layers: () => [
        [0.02, (c) => { if (dark()) stars(c, 35, 340, W, 480), glow(c, 900, 230, 200, "215,228,255", 0.4), disc(c, 900, 230, 32, "#e6ecf8"); else glow(c, 900, 230, 330, "255,247,215", 1); }], // prettier-ignore
        [0.05, (c) => clouds(c, 61, 10, pick("255,255,255", "56,80,112"), 180, 420)], // prettier-ignore
        [
          0.07,
          (c) => {
            // prettier-ignore
            const r = chance(77), top = Z - 150; // prettier-ignore
            c.fillStyle = fade(c, top, Z + 20, ...pick(["#a9d3e6", "#9accd9", "#c3e6e2"], ["#12304a", "#0e2a40", "#164653"])); // prettier-ignore
            c.fillRect(0, top, W, 190);
            for (let i = 0; i < 900; i++) { const v = r() ** 1.6, y = top + 4 + 150 * v, x = r() * W, l = 6 + 60 * v * r(); c.strokeStyle = `rgba(255,255,255,${pick(0.5, 0.13) * (0.3 + r())})`; c.lineWidth = 0.6 + 1.6 * v; c.beginPath(); c.moveTo(x, y); c.quadraticCurveTo(x + l / 2, y - 2 * v - 1, x + l, y); c.stroke(); } // prettier-ignore
            for (let i = 0; i < 240; i++) { const v = r(); c.fillStyle = pick("rgba(255,255,255,.5)", "rgba(220,232,255,.22)"); c.fillRect(900 + (r() - 0.5) * (30 + 190 * v), top + 150 * v, 8 + 16 * v, 1.6); } // prettier-ignore
          },
        ],
        [0.3, (c) => land(c, ridge(66, 24, 2, 0.4, 3), pick("#f3e6c6", "#2b2a30"))], // prettier-ignore
      ],
      ground: () => pick(["#f3e6c6", "#faf3e2"], ["#2b2a30", "#111116"]),
    },
    city: {
      name: "City",
      sky: () => pick(["#d3e0ee", "#e9eef3", "#fcf0e4"], ["#070917", "#141632", "#43294c"]), // prettier-ignore
      layers: () => [
        [0.02, (c) => { if (dark()) stars(c, 45, 160, W, 380); }], // prettier-ignore
        ...[
          [0.06, 380, 46, 0.35],
          [0.12, 280, 36, 0.65],
          [0.2, 180, 26, 1],
        ].map(([k, tall, n, deep], q) => [
          k,
          (c) => {
            // prettier-ignore
            const r = chance(81 + q), A = pick([214, 224, 235], [44, 38, 72]), B = pick([160, 178, 200], [14, 15, 32]), col = `rgb(${A.map((v, i) => Math.round(v + (B[i] - v) * deep)).join()})`; // prettier-ignore
            let x = 6;
            for (let i = 0; i < n && x < W - 40; i++) {
              const w = min((W / n) * (0.6 + 0.7 * r()), W - 6 - x), h = tall * (0.35 + 0.65 * r()); // prettier-ignore
              box(c, x, Z - h, w, h + 40, col);
              if (r() < 0.25) box(c, x + w / 2 - 1.5, Z - h - 34, 3, 34, col);
              else if (r() < 0.4)
                box(c, x + w * 0.25, Z - h - 12, w * 0.5, 12, col);
              const u = 9 + 3 * q; // windows; by night some of them are lit
              for (let a = x + 7; a < x + w - 8; a += u) for (let b = Z - h + 9; b < Z - 8; b += u * 1.3) { const lit = r() < 0.34; c.fillStyle = dark() ? (lit ? `rgba(255,${200 + 40 * r()},130,${0.2 + 0.4 * r()})` : "rgba(255,255,255,.03)") : `rgba(255,255,255,${lit ? 0.5 : 0.22})`; c.fillRect(a, b, u * 0.45, u * 0.62); } // prettier-ignore
              x += w + (r() < 0.3 ? 12 * r() : 1);
            }
            mist(
              c,
              Z,
              130,
              pick("250,246,242", "80,46,86"),
              0.35 * (1.2 - deep)
            );
          },
        ]),
      ],
      ground: () => pick(["#c3cbd5", "#e6e9ee"], ["#16162a", "#08080f"]),
    },
    ice: {
      name: "Ice and northern lights",
      sky: () => pick(["#d5e8f4", "#e8f3f8", "#f6fafb"], ["#030a18", "#06182b", "#0f3042"]), // prettier-ignore
      layers: () => [
        [
          0.02,
          (c) => {
            // prettier-ignore
            if (!dark()) return glow(c, 1200, 420, 420, "255,250,235", 0.9);
            stars(c, 55, 520, W, 560);
            const r = chance(4);
            c.globalCompositeOperation = "lighter";
            for (const [seed, y0, tint] of [
              [91, 420, "70,240,160"],
              [92, 330, "80,220,200"],
              [93, 250, "150,110,240"],
            ]) {
              // prettier-ignore
              const f = ridge(seed, 170, 1, 0.5, 4), a = ridge(seed + 9, 1, 3, 0.7, 6); // prettier-ignore
              for (let x = 0; x < W; x += 4) { const y = y0 - f(x), l = 120 + 130 * a(x); c.fillStyle = fade(c, y - l, y + 24, `rgba(${tint},0)`, `rgba(${tint},${0.13 * a(x) + 0.03 * r()})`, `rgba(${tint},${0.3 * a(x)})`, `rgba(${tint},0)`); c.fillRect(x, y - l, 4, l + 24); } // prettier-ignore
            }
            c.globalCompositeOperation = "source-over";
          },
        ],
        [
          0.08,
          (c) => {
            // prettier-ignore
            const r = chance(95);
            for (let i = 0; i < 9; i++) { const x = 60 + (i * (W - 260)) / 9 + 60 * r(), w = 110 + 150 * r(), h = 60 + 150 * r(); const p = [[x, Z + 8], [x + w * 0.18, Z - h * 0.7], [x + w * 0.42, Z - h], [x + w * 0.7, Z - h * 0.55], [x + w, Z + 8]]; c.fillStyle = pick("#cfe3ee", "#1d4558"); c.beginPath(); p.forEach((q) => c.lineTo(...q)); c.fill(); c.fillStyle = pick("#b9d5e4", "#143546"); c.beginPath(); c.moveTo(...p[2]); c.lineTo(...p[3]); c.lineTo(...p[4]); c.lineTo(x + w * 0.5, Z + 8); c.fill(); } // prettier-ignore
          },
        ],
        [0.24, (c) => (land(c, ridge(99, 34, 3, 0.45, 4), pick("#e6f1f6", "#173a4a")), mist(c, Z - 8, 60, pick("255,255,255", "90,150,165"), 0.3))], // prettier-ignore
      ],
      ground: () => pick(["#e6f1f6", "#f5fafc"], ["#173a4a", "#08161e"]),
    },
    volcano: {
      name: "Volcano",
      sky: () => pick(["#dcdfe6", "#ecdfd8", "#fbdcc6"], ["#0c0709", "#26100f", "#5c2015"]), // prettier-ignore
      layers: () => [
        [0.03, (c) => { const r = chance(6); for (let i = 0; i < 34; i++) glow(c, 1240 + 11 * i + 40 * r(), 330 - 9 * i + 30 * r(), 60 + 5 * i, pick("158,152,156", "70,52,54"), pick(0.28, 0.4)); }], // prettier-ignore
        [
          0.05,
          (c) => {
            // prettier-ignore
            const f = (x) => { const d = abs(x - 1200); return d < 62 ? 372 + 6 * sin(x / 5) : 372 * Math.exp(-(d - 62) / 300) + 14 * sin(x / 37); }; // prettier-ignore
            glow(c, 1200, Z - 372, 190, "255,130,50", pick(0.5, 0.9));
            land(c, f, pick("#c9b6b2", "#2a1816"));
            c.lineCap = "round";
            for (const s of [-1, 1, 0.3]) { c.beginPath(); for (let d = 0; d < 330; d += 8) { const x = 1200 + s * (30 + d) + 7 * sin(d / 17); c.lineTo(x, Z - f(x) + 4 + d * 0.05); } c.strokeStyle = "rgba(255,110,40,.35)"; c.lineWidth = 12; c.stroke(); c.strokeStyle = pick("#ff9a5c", "#ffb35a"); c.lineWidth = 3.5; c.stroke(); } // prettier-ignore
          },
        ],
        [0.2, (c) => land(c, peaks(71, 70, 7), pick("#b8a5a2", "#170e0e"))],
      ],
      ground: () => pick(["#b8a5a2", "#ddd2cf"], ["#170e0e", "#090505"]),
    },
    moon: {
      name: "Moon",
      sky: () => pick(["#cfd4dc", "#dde0e6", "#e9ebee"], ["#000", "#000", "#04050a"]), // prettier-ignore
      layers: () => [
        [0.01, (c) => stars(c, 65, dark() ? 900 : 150, W, Z, pick("255,255,255", "255,255,255"))], // prettier-ignore
        [
          0.02,
          (c) => {
            // prettier-ignore
            const [x, y, s] = [1560, 220, 62]; // the Earth, lit from the left
            glow(c, x, y, 150, "120,170,255", 0.35);
            disc(c, x, y, s, pick("#a9c8ea", "#2f6fbe"));
            c.save();
            c.beginPath();
            c.arc(x, y, s, 0, 7);
            c.clip(); // prettier-ignore
            const r = chance(12);
            for (let i = 0; i < 9; i++) disc(c, x + (r() - 0.5) * 100, y + (r() - 0.5) * 100, 10 + 16 * r(), pick("#b9d5ae", "#4c8a4d")); // prettier-ignore
            c.strokeStyle = "rgba(255,255,255,.75)";
            c.lineCap = "round"; // prettier-ignore
            for (let i = 0; i < 12; i++) { c.lineWidth = 3 + 6 * r(); const a = x - 60 + 120 * r(), b = y - 60 + 120 * r(); c.beginPath(); c.moveTo(a, b); c.quadraticCurveTo(a + 20, b - 8, a + 30 + 30 * r(), b + 4); c.stroke(); } // prettier-ignore
            disc(c, x + 44, y + 12, s * 1.06, pick("rgba(150,160,180,.4)", "rgba(0,0,8,.72)")); // prettier-ignore
            c.restore();
          },
        ],
        [0.07, (c) => land(c, ridge(73, 120, 2, 0.4, 5), pick("#c2c5cb", "#5a5d64"))], // prettier-ignore
        [0.24, (c) => { land(c, ridge(78, 26, 2, 0.4, 4), pick("#d3d5d9", "#43454b"), H); craters(c, 13, 30, pick("#eceef0", "#7a7d85"), pick("#bcbfc6", "#2c2e33")); }], // prettier-ignore
      ],
      ground: () => pick(["#d3d5d9", "#e8e9eb"], ["#43454b", "#17181b"]),
    },
    mars: {
      name: "Mars",
      sky: () => pick(["#eed7c4", "#f5e2d1", "#fbeddf"], ["#1d0f0c", "#3a1c14", "#6a3a28"]), // prettier-ignore
      layers: () => [
        [0.02, (c) => { glow(c, 800, 330, 190, pick("255,255,255", "190,205,230"), 0.7); disc(c, 800, 330, 17, pick("#fff", "#dfe8f6")); }], // prettier-ignore
        [0.05, (c) => (land(c, ridge(83, 260, 2, 0.5, 6), pick("#e7bfa2", "#5a2d20")), mist(c, Z - 40, 170, pick("250,230,212", "110,62,44"), 0.55))], // prettier-ignore
        [0.12, (c) => land(c, peaks(85, 95, 5), pick("#dfaa87", "#46231a"))],
        [0.26, (c) => { land(c, ridge(88, 30, 3, 0.4, 4), pick("#d99b74", "#371a13"), H); const r = chance(8); for (let i = 0; i < 150; i++) { const y = Z + 6 + (H - Z) * r() ** 1.6, s = 2 + ((y - Z) / 26) * r() + 2 * r(), x = 20 + r() * (W - 40); c.fillStyle = pick("rgba(150,85,55,.45)", "rgba(20,8,6,.7)"); c.beginPath(); c.ellipse(x, y, s * 1.6, s, 0, 0, 7); c.fill(); } }], // prettier-ignore
      ],
      ground: () => pick(["#d99b74", "#efd0b8"], ["#371a13", "#160a07"]),
    },
    lab: {
      name: "Laboratory",
      sky: () => pick(["#eef3f6", "#e8eff3", "#e2eaef"], ["#0b141b", "#0e1a23", "#12222d"]), // prettier-ignore
      layers: () => [
        [
          0.05,
          (c) => {
            // prettier-ignore
            c.strokeStyle = pick("rgba(110,140,160,.18)", "rgba(140,190,220,.08)"); // tiles
            for (let x = 0; x < W; x += 60) c.beginPath(), c.moveTo(x, 0), c.lineTo(x, Z), c.stroke(); // prettier-ignore
            for (let y = Z; y > 0; y -= 60) c.beginPath(), c.moveTo(0, y), c.lineTo(W, y), c.stroke(); // prettier-ignore
            for (const x of [260, 1460]) {
              // windows
              box(c, x, 130, 420, 250, pick("#fafdff", "#16324a"));
              c.strokeStyle = pick("#b4c5d0", "#2c4658");
              c.lineWidth = 8;
              c.strokeRect(x, 130, 420, 250);
              c.lineWidth = 4;
              c.beginPath();
              c.moveTo(x + 210, 130);
              c.lineTo(x + 210, 380);
              c.moveTo(x, 250);
              c.lineTo(x + 420, 250);
              c.stroke();
              c.lineWidth = 1; // prettier-ignore
            }
          },
        ],
        [
          0.09,
          (c) => {
            // prettier-ignore
            const r = chance(19), wood = pick("#c3d0d9", "#22343f"); // prettier-ignore
            for (const [x, w] of [[760, 600], [1940, 380]]) for (const y of [240, 350, 460]) { box(c, x, y, w, 9, wood); let a = x + 16; while (a < x + w - 50) { const h = 34 + 40 * r(), s = 16 + 16 * r(), tint = ["95,170,200", "120,190,140", "215,150,90", "170,130,205"][floor(r() * 4)]; if (r() < 0.5) { c.fillStyle = pick("rgba(255,255,255,.75)", "rgba(255,255,255,.09)"); c.beginPath(); c.moveTo(a + s * 0.35, y - h); c.lineTo(a + s * 0.35, y - h * 0.6); c.lineTo(a, y); c.lineTo(a + s, y); c.lineTo(a + s * 0.65, y - h * 0.6); c.lineTo(a + s * 0.65, y - h); c.fill(); c.fillStyle = `rgba(${tint},${pick(0.45, 0.5)})`; c.beginPath(); c.moveTo(a + s * 0.16, y - h * 0.28); c.lineTo(a, y); c.lineTo(a + s, y); c.lineTo(a + s * 0.84, y - h * 0.28); c.fill(); } else { box(c, a, y - h, s, h, `rgba(${tint},${pick(0.28, 0.3)})`); box(c, a + 3, y - h * 0.65, s - 6, h * 0.3, pick("rgba(255,255,255,.8)", "rgba(255,255,255,.14)")); } a += s + 5 + 18 * r(); } } // prettier-ignore
          },
        ],
        [0.16, (c) => { box(c, 0, Z - 96, W, 14, pick("#b6c4ce", "#2b404d")); box(c, 0, Z - 82, W, 90, pick("#d6e0e6", "#182833")); for (let x = 0; x < W; x += 120) { c.strokeStyle = pick("#bccad3", "#2a3f4c"); c.strokeRect(x + 8, Z - 74, 104, 74); box(c, x + 48, Z - 62, 24, 5, pick("#9fb0bb", "#46606f")); } }], // prettier-ignore
      ],
      ground: () => pick(["#d3dce2", "#e8edf0"], ["#16232c", "#0a1116"]),
    },
    workshop: {
      name: "Workshop",
      sky: () => pick(["#f3ece0", "#efe5d5", "#eadcc8"], ["#15100b", "#1c150e", "#261b11"]), // prettier-ignore
      layers: () => [
        [
          0.05,
          (c) => {
            // prettier-ignore
            const r = chance(29); // a wall of bricks
            for (let y = Z - 22, k = 0; y > -22; y -= 22, k++) for (let x = (k % 2) * 30; x < W; x += 60) if (x + 57 <= W) box(c, x, y, 57, 19, pick(`rgba(${196 + 20 * r()},${150 + 20 * r()},${118 + 16 * r()},.28)`, `rgba(${130 + 30 * r()},${76 + 16 * r()},${50 + 10 * r()},.2)`)); // prettier-ignore
            for (const x of [420, 1300, 2050]) { glow(c, x, 150, 330, "255,220,150", pick(0.5, 0.4)); c.strokeStyle = pick("#8c7a62", "#4a3b2a"); c.lineWidth = 3; c.beginPath(); c.moveTo(x, 0); c.lineTo(x, 110); c.stroke(); c.fillStyle = pick("#9a8468", "#5b4730"); c.beginPath(); c.moveTo(x - 14, 108); c.lineTo(x + 14, 108); c.lineTo(x + 48, 146); c.lineTo(x - 48, 146); c.fill(); disc(c, x, 148, 11, "#fff3cf"); } // prettier-ignore
          },
        ],
        [
          0.09,
          (c) => {
            // prettier-ignore
            const ink = pick("#a4917a", "#57452f"), r = chance(39); // prettier-ignore
            for (const x0 of [560, 1500]) {
              box(c, x0, 250, 520, 230, pick("#dcc7a4", "#34281a"));
              c.strokeStyle = c.fillStyle = ink;
              for (let i = 0; i < 9; i++) {
                // tools on their hooks
                const x = x0 + 36 + i * 56,
                  l = 90 + 60 * r(),
                  k = i % 4;
                c.lineCap = "round";
                c.lineWidth = 9;
                c.beginPath();
                c.moveTo(x, 290);
                c.lineTo(x, 290 + l);
                c.stroke(); // prettier-ignore
                if (k === 0) { c.lineWidth = 8; c.beginPath(); c.arc(x, 280, 13, -0.8, 4); c.stroke(); } else if (k === 1) box(c, x - 24, 274, 48, 19, ink); else if (k === 2) box(c, x - 7, 290 + l * 0.5, 14, l * 0.6, pick("#c67a55", "#7a4128")); else { c.beginPath(); c.moveTo(x - 4, 290); c.lineTo(x + 30, 290 + l); c.lineTo(x - 4, 290 + l); c.fill(); } // prettier-ignore
              }
            }
          },
        ],
        [0.16, (c) => { box(c, 0, Z - 104, W, 20, pick("#bf9d70", "#4b3721")); for (let x = 40; x < W; x += 340) box(c, x, Z - 84, 26, 90, pick("#cbae85", "#3a2a19")); for (let x = 150; x < W - 200; x += 680) { box(c, x, Z - 142, 90, 38, pick("#c98f6f", "#6b3a24")); box(c, x + 30, Z - 150, 30, 8, pick("#94785c", "#3c2a1b")); } }], // prettier-ignore
      ],
      ground: () => pick(["#d8c4a6", "#efe4d2"], ["#251a10", "#100b07"]),
    },
  };
  // these have no ground: they go on in all directions
  const everywhere = {
    paper: {
      name: "Graph paper",
      sky: () => pick(["#fdfdfb", "#fdfdfb"], ["#0a0d12", "#0a0d12"]),
    },
    stars: {
      name: "Night sky",
      sky: () => pick(["#dfe4f1", "#ecedf6"], ["#03050f", "#0a1024"]),
      all: [[0.03, (c) => { stars(c, 101, 900, W, H, pick("90,105,150", "255,255,255")); const r = chance(3); for (let i = 0; i < 150; i++) { const x = (i / 150) * W; glow(c, x, 500 + 150 * sin((2 * PI * x) / W) + 90 * (r() - 0.5), 60 + 70 * r(), pick("165,170,215", "120,130,190"), 0.07); } }]], // prettier-ignore
    },
    space: {
      name: "Deep space",
      sky: () => pick(["#e4e2ef", "#eee9f2"], ["#04020c", "#090414"]),
      all: [
        [0.02, (c) => { const r = chance(17); for (let i = 0; i < 90; i++) glow(c, 200 + r() * (W - 400), 200 + r() * (H - 400), 90 + 190 * r(), ["150,70,190", "60,100,220", "220,90,130", "60,170,180"][i % 4], pick(0.07, 0.11)); stars(c, 111, 700, W, H, pick("95,85,140", "255,255,255")); }], // prettier-ignore
        [0.05, (c) => { stars(c, 112, 160, W, H, pick("80,80,140", "255,245,225")); const r = chance(5); for (const [x, y] of [[560, 260], [1750, 690]]) for (let i = 0; i < 520; i++) { const t = 5.5 * r(), s = 8 + 13 * t, a = t + (i % 2) * PI + (r() - 0.5) * 0.7; disc(c, x + s * cos(a), y + 0.45 * s * sin(a), 0.5 + r(), pick(`rgba(110,95,170,${0.7 - 0.1 * t})`, `rgba(${200 + 55 * r()},${190 + 40 * r()},255,${0.8 - 0.12 * t})`)); } }], // prettier-ignore
      ],
    },
    under: {
      name: "Under water",
      sky: () => pick(["#c8ebef", "#b4dfe8", "#9fcfdd"], ["#0b4a5e", "#062c40", "#02111f"]), // prettier-ignore
      all: [
        [0.03, (c) => { const r = chance(27); for (let i = 0; i < 26; i++) { const x = r() * W, w = 20 + 70 * r(); c.fillStyle = fade(c, 0, H * 0.8, `rgba(255,255,255,${pick(0.35, 0.09)})`, "rgba(255,255,255,0)"); c.beginPath(); c.moveTo(x, 0); c.lineTo(x + w * 0.5, 0); c.lineTo(x + w * 0.5 - 160, H); c.lineTo(x - w - 160, H); c.fill(); } }], // prettier-ignore
        [0.1, (c) => { const r = chance(37); for (let s = 0; s < 6; s++) { const x0 = 150 + r() * (W - 420), y0 = 160 + r() * 560, way = r() < 0.5 ? 1 : -1; for (let i = 0; i < 16; i++) { const x = x0 + 190 * r(), y = y0 + 90 * r(), l = 7 + 5 * r(); c.fillStyle = pick("rgba(70,130,150,.4)", "rgba(130,200,215,.22)"); c.beginPath(); c.ellipse(x, y, l, l * 0.38, 0, 0, 7); c.moveTo(x - way * l * 0.8, y); c.lineTo(x - way * l * 1.7, y - l * 0.45); c.lineTo(x - way * l * 1.7, y + l * 0.45); c.fill(); } } for (let i = 0; i < 90; i++) { c.strokeStyle = pick("rgba(255,255,255,.7)", "rgba(200,240,250,.2)"); c.beginPath(); c.arc(r() * W, r() * H, 1.5 + 5 * r(), 0, 7); c.stroke(); } }], // prettier-ignore
      ],
    },
  };
  const SCENES = { ...outdoors, ...everywhere };

  // ---------------------------------------------------------------- which one
  const GO = "as the example", KEY = "mechanics-backdrop"; // prettier-ignore
  /** the scene that suits an example, by what it is about; the first word that fits */
  const SUITS = [
    [/heat pump|states|solid, liquid|air pump|things that break|nitrogen/i, "lab"], // prettier-ignore
    [/lightning|storm/i, "mountains"],
    [/leaking|dam|canal|wave|boat|float/i, "sea"],
    [/wind|power|kite|sail/i, "meadow"],
    [/rover|robot/i, "mars"],
    [/engine|gear|crank|bridge|pulley|crane|spring|pendulum|cart/i, "workshop"],
    [/black hole|planet|orbit|star/i, "space"],
    [/prism|light|laser|lens|mirror|spectr|magnet|beam|charge|locking/i, "lab"],
    [/computer|chip|circuit|robot/i, "paper"],
    [/freez|ice|snow/i, "ice"],
    [/volcano|lava/i, "volcano"],
  ];
  let own = null, // a picture of the user's
    shown = "",
    canvas = null,
    made = new Map(),
    example = "";
  const kept = (() => {
    try {
      return JSON.parse(localStorage.getItem(KEY)) ?? {};
    } catch {
      return {};
    }
  })();
  const keep = () => {
    try {
      localStorage.setItem(KEY, JSON.stringify(kept));
    } catch {
      // then for this visit only
    }
  };
  /** the name of the one that is to be seen now */
  function current() {
    const want = kept.scene ?? GO;
    if (want !== GO) return want === "own" && !own ? "none" : want;
    // the gravity of the Moon or of Mars tells where one is
    const pull =
      typeof g === "undefined"
        ? typeof Page === "undefined"
          ? 9.81
          : (Page.doc.g ?? 9.81)
        : g;
    if (abs(pull - 1.62) < 0.01) return "moon";
    if (abs(pull - 3.72) < 0.02) return "mars";
    return example ? (SUITS.find(([w]) => w.test(example))?.[1] ?? "none") : "none"; // prettier-ignore
  }
  const layersOf = (name) => {
    const key = name + (dark() ? "/n" : "/d");
    let l = made.get(key);
    if (!l) {
      const S = SCENES[name];
      l = (S.layers?.() ?? S.all ?? []).map(([k, paint]) => {
        const c = document.createElement("canvas");
        c.width = W;
        c.height = H;
        paint(c.getContext("2d"));
        return [k, c];
      });
      if (made.size > 3) made.clear();
      made.set(key, l);
    }
    return l;
  };
  /** in every picture; paints again only when something has changed */
  function frame() {
    const name = current(),
      w = calcHost.clientWidth,
      h = calcHost.clientHeight,
      far = kept.strength ?? 0.8;
    if (name === "none" || !w) {
      if (shown) {
        shown = "";
        canvas.style.display = "none";
        calcHost.style.mixBlendMode = "";
      }
      return;
    }
    const [X, Y] = toPx(0, 0),
      per = toPx(1, 0)[0] - X,
      key = [name, w, h, X | 0, Y | 0, per.toFixed(1), dark(), far, own?.src.length].join(); // prettier-ignore
    if (key === shown) return;
    if (!canvas) {
      canvas = document.createElement("canvas");
      canvas.id = "backdrop";
      canvas.style.cssText = "position:absolute;inset:0;width:100%;height:100%;pointer-events:none"; // prettier-ignore
      calcHost.before(canvas);
    }
    canvas.style.display = "";
    // the calculator's own paper is white: what is white there lets the scene through
    calcHost.style.mixBlendMode = dark() ? "screen" : "multiply";
    if (canvas.width !== w || canvas.height !== h) {
      canvas.width = w;
      canvas.height = h;
    }
    const c = canvas.getContext("2d"),
      paperTone = pick("#fff", "#000");
    c.globalAlpha = 1;
    box(c, 0, 0, w, h, paperTone);
    if (name === "own") {
      const k = max(w / own.width, h / own.height);
      c.globalAlpha = 0.75 * far;
      c.drawImage(own, (w - k * own.width) / 2, (h - k * own.height) / 2, k * own.width, k * own.height); // prettier-ignore
      c.globalAlpha = 1;
      return void (shown = key);
    }
    scene(c, w, h, name, X, Y, per);
    // laid under a veil of the paper's own tone, so that the ink is read
    c.globalAlpha = 1 - far;
    box(c, 0, 0, w, h, paperTone);
    c.globalAlpha = 1;
    shown = key;
  }
  /** a scene whose place (0, 0) lies at X, Y; `all`: how far every layer goes along, else each its own */
  function scene(c, w, h, name, X, Y, per, all) {
    const S = SCENES[name],
      G = c.createLinearGradient(0, 0, 0, S.ground ? max(80, min(Y, 1.6 * h)) : h); // prettier-ignore
    S.sky().forEach((s, i, all) => G.addColorStop(i / (all.length - 1), s));
    c.fillStyle = G;
    c.fillRect(0, 0, w, h);
    if (name === "paper") squares(c, w, h, X, Y, per);
    for (const [k, pic] of layersOf(name)) {
      let x = (w - W) / 2 + (((X - w / 2) * (all ?? k)) % W);
      while (x > 0) x -= W;
      const y = S.ground
        ? Y - Z
        : (h - H) / 2 + (((Y - h / 2) * (all ? 0.3 : k)) % 200);
      for (; x < w; x += W) if (x + W > 0) c.drawImage(pic, x, y, W + 0.5, H);
    }
    if (S.ground && Y < h) {
      const F = c.createLinearGradient(0, Y, 0, Y + 260);
      S.ground().forEach((s, i) => F.addColorStop(i, s));
      c.fillStyle = F;
      c.fillRect(0, Y, w, h - Y);
    }
  }
  /**
   * the same all round a camera (the 3D workshop): one third of a turn sees the whole of it. Gives the
   * picture and the colour of its ground, or nothing.
   */
  let far0 = null,
    was0 = "";
  const key = () => `${current()} ${kept.strength ?? 0.8} ${own?.src.length ?? 0}`; // prettier-ignore
  function round(w, h, cam, isDark) {
    night = isDark;
    const name = current();
    if (name === "none") return null;
    const k = w > 1200 ? 0.5 : 1,
      far = kept.strength ?? 0.8,
      say = [name, w, h, cam.a.toFixed(4), cam.e.toFixed(4), cam.fov, cam.lift, isDark, far, own?.src.length].join(); // prettier-ignore
    far0 ??= document.createElement("canvas");
    if (say !== was0) {
      was0 = far0.dataset.mark = say;
      far0.width = w * k;
      far0.height = h * k;
      const c = far0.getContext("2d"),
        [a, b] = [far0.width, far0.height],
        Y =
          b / 2 -
          (Math.tan(cam.e) * (cam.lift ?? 1) * b) /
            2 /
            Math.tan((cam.fov ?? 0.62) / 2);
      c.scale(a / 1300, a / 1300);
      const [w1, h1] = [1300, (b * 1300) / a],
        tone = pick("#f2f0e8", "#1b1d25");
      box(c, 0, 0, w1, h1, tone);
      if (name === "own") {
        const z = max(w1 / own.width, h1 / own.height);
        c.globalAlpha = 0.75 * far;
        c.drawImage(own, (w1 - z * own.width) / 2, (h1 - z * own.height) / 2, z * own.width, z * own.height); // prettier-ignore
      } else {
        scene(c, w1, h1, name, w1 / 2 + (cam.a / 2 / PI) * 3 * W, max(-1e4, min(1e4, (Y * 1300) / a)), 60, 1); // prettier-ignore
        c.globalAlpha = 1 - far;
        box(c, 0, 0, w1, h1, tone);
      }
      c.globalAlpha = 1;
    }
    const g0 = SCENES[name]?.ground?.()[0] ?? SCENES[name]?.sky().at(-1),
      hex = g0 && (g0.length === 4 ? [1, 2, 3].map((i) => parseInt(g0[i] + g0[i], 16)) : [1, 3, 5].map((i) => parseInt(g0.slice(i, i + 2), 16))), // prettier-ignore
      paper = pick([242, 240, 232], [27, 29, 37]);
    return { canvas: far0, mark: was0, ground: hex?.map((v, i) => (far * v + (1 - far) * paper[i]) / 255) }; // prettier-ignore
  }
  function squares(c, w, h, X, Y, per) {
    let step = 0.1;
    while (step * per < 9) step *= step.toExponential()[0] === "2" ? 2.5 : 2;
    const px = step * per;
    for (const [n, a] of [
      [1, 0.28],
      [5, 0.62],
    ]) {
      // prettier-ignore
      c.strokeStyle = pick(`rgba(125,170,205,${a})`, `rgba(80,130,175,${0.7 * a})`); // prettier-ignore
      c.lineWidth = 1;
      c.beginPath();
      for (let x = X % (n * px); x < w; x += n * px) c.moveTo(x | 0, 0), c.lineTo(x | 0, h); // prettier-ignore
      for (let y = Y % (n * px); y < h; y += n * px) c.moveTo(0, y | 0), c.lineTo(w, y | 0); // prettier-ignore
      c.stroke();
    }
  }

  // ---------------------------------------------------------------- the menu
  const list = [[GO, "Goes with the example"], ["none", "Plain"], ...Object.entries(SCENES).map(([k, s]) => [k, s.name]), ["own", "My own picture…"]]; // prettier-ignore
  function menu() {
    const pop = document.getElementById("g")?.closest(".pop > div");
    if (!pop) return;
    const el = document.createElement("div");
    el.id = "backdrops";
    el.innerHTML = `<label><span>background</span><select id="scene"></select></label><label><span>how strong</span><input type="range" id="sceneStrength" min="0.2" max="1" step="0.05"></label><input type="file" id="sceneFile" accept="image/*" hidden>`; // prettier-ignore
    pop.append(el);
    const [sel, how, file] = ["scene", "sceneStrength", "sceneFile"].map((i) => el.querySelector("#" + i)); // prettier-ignore
    for (const [k, n] of list) sel.append(new Option(n, k));
    sel.value = kept.scene === "own" ? "none" : (kept.scene ?? GO);
    how.value = kept.strength ?? 0.8;
    sel.onchange = () => {
      if (sel.value === "own" && !own) return file.click();
      choose(sel.value);
    };
    file.onchange = () => {
      const f = file.files[0];
      file.value = "";
      if (!f) return (sel.value = kept.scene ?? GO);
      const im = new Image();
      im.onload = () => {
        own = im;
        choose("own");
      };
      im.onerror = () => (typeof Page === "undefined" ? toast : Page.toast)("That file is not a picture this page can show."); // prettier-ignore
      im.src = URL.createObjectURL(f);
    };
    how.oninput = () => {
      kept.strength = +how.value;
      keep();
    };
  }
  function choose(name) {
    kept.scene = name;
    keep();
    const sel = document.getElementById("scene");
    if (sel) sel.value = name;
  }
  return { frame, menu, round, key, choose, current, list, SCENES, show: (name) => (example = name ?? "") }; // prettier-ignore
})();
window.Backdrop = Backdrop; // pages that may be without it ask there
