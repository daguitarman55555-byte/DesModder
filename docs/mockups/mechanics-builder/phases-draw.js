/*
 * How loose matter looks (phases.js), in the ink of the other drawings: a liquid is one shape with a line
 * round it, ice and metal have facets, steam is soft and white, coloured vapours have their colour, plasma
 * shines. A gas that no eye can see is drawn as a faint breath, so that one can follow it.
 */
const PhasesDraw = (() => {
  const C = PhaseCore,
    { min, max, PI, hypot, cos, sin } = Math;
  /** soft tufts, uneven as smoke is, three of each colour, all on one sheet: so they are drawn at once */
  const SIZE = 96,
    ACROSS = 16,
    tufts = new Map();
  let sheet1 = null,
    paper = null;
  function tuft(colour, n) {
    // in steps, so that a flame that cools does not ask for a new one in every picture
    colour = colour.split(",").map((v) => 17 * Math.round(v / 17)).join(); // prettier-ignore
    const key = colour + "/" + n;
    let at = tufts.get(key);
    if (at) return at;
    if (!sheet1) {
      sheet1 = document.createElement("canvas");
      sheet1.width = sheet1.height = SIZE * ACROSS;
      paper = sheet1.getContext("2d");
    }
    if (tufts.size >= ACROSS * ACROSS) {
      tufts.clear();
      paper.clearRect(0, 0, sheet1.width, sheet1.height);
    }
    const k = tufts.size;
    at = [SIZE * (k % ACROSS), SIZE * Math.floor(k / ACROSS)];
    tufts.set(key, at);
    let seed = 7 + 13 * n;
    const r = () => (seed = (seed * 16807) % 2147483647) / 2147483647;
    paper.save();
    paper.translate(...at);
    paper.beginPath();
    paper.rect(1, 1, SIZE - 2, SIZE - 2);
    paper.clip();
    for (let i = 0; i < 11; i++) {
      const a = 2 * PI * r(),
        d = i ? 21 * Math.sqrt(r()) : 0,
        R = i ? 13 + 11 * r() : 32,
        x = 48 + d * cos(a),
        y = 48 + d * sin(a),
        G = paper.createRadialGradient(x, y, 0, x, y, R);
      G.addColorStop(0, `rgba(${colour},0.34)`);
      G.addColorStop(0.5, `rgba(${colour},0.15)`);
      G.addColorStop(1, `rgba(${colour},0)`);
      paper.fillStyle = G;
      paper.fillRect(0, 0, SIZE, SIZE);
    }
    paper.restore();
    return at;
  }
  function sprite(colour, n, x, y, r, alpha, on = octx) {
    if (alpha < 0.006) return;
    const [a, b] = tuft(colour, n);
    on.globalAlpha = min(1, alpha);
    on.drawImage(sheet1, a, b, SIZE, SIZE, x - r, y - r, 2 * r, 2 * r);
    on.globalAlpha = 1;
  }
  const rgb = (hex) => [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16)).join(); // prettier-ignore
  const own = (r, g, b) => {
    // the page turns its colours over in the dark: this one is to be seen as it is
    const s = window.Look?.own(`rgb(${r},${g},${b})`) ?? `rgb(${r},${g},${b})`;
    return s.startsWith("#")
      ? rgb(s)
      : s
          .match(/[\d.]+/g)
          .slice(0, 3)
          .join();
  };
  const dark = () => !!window.Look?.dark;

  /**
   * The line round many parcels: each fills its place softly, and the line runs where that comes to a certain
   * height (marching squares). So drops flow into one another, as real ones do.
   */
  let F = new Float32Array(0),
    TO = new Int32Array(0);
  function outline(l, m) {
    let [x0, y0, x1, y1, mean] = [Infinity, Infinity, -Infinity, -Infinity, 0];
    for (const p of l) {
      x0 = min(x0, p.x);
      x1 = max(x1, p.x);
      y0 = min(y0, p.y);
      y1 = max(y1, p.y);
      mean += p.d / l.length;
    }
    let h = 0.3 * mean;
    const pad = 3 * mean + 0.05;
    h = max(h, 1.5 / m.scale, Math.sqrt(((x1 - x0 + 2 * pad) * (y1 - y0 + 2 * pad)) / 9e4)); // prettier-ignore
    x0 -= pad;
    y0 -= pad;
    const nx = Math.ceil((x1 + pad - x0) / h) + 1,
      ny = Math.ceil((y1 + pad - y0) / h) + 1,
      n = nx * ny;
    if (F.length < n) {
      F = new Float32Array(2 * n);
      TO = new Int32Array(4 * n);
    }
    F.fill(0, 0, n);
    for (const p of l) {
      const R = max(1.25 * p.d, 2 * h),
        X = (p.x - x0) / h,
        Y = (p.y - y0) / h,
        r = R / h;
      for (let j = Math.ceil(Y - r); j <= Y + r; j++)
        for (let i = Math.ceil(X - r); i <= X + r; i++) {
          const q = 1 - ((i - X) ** 2 + (j - Y) ** 2) / (r * r);
          if (q > 0) F[i + nx * j] += q * q;
        }
    }
    // an edge of the grid is 2k (to the right of its point) or 2k + 1 (above it)
    const LEVEL = 0.72,
      starts = [];
    TO.fill(-1, 0, 2 * n);
    const put = (a, b) => {
      TO[a] = b;
      starts.push(a);
    };
    for (let j = 0; j < ny - 1; j++)
      for (let i = 0; i < nx - 1; i++) {
        const k = i + nx * j,
          c = (F[k] > LEVEL) | ((F[k + 1] > LEVEL) << 1) | ((F[k + nx + 1] > LEVEL) << 2) | ((F[k + nx] > LEVEL) << 3); // prettier-ignore
        if (!c || c === 15) continue;
        const S = 2 * k,
          E = 2 * (k + 1) + 1,
          N = 2 * (k + nx),
          W = 2 * k + 1;
        // the full side is on the left of the way
        switch (c) {
          case 1: put(S, W); break; // prettier-ignore
          case 2: put(E, S); break; // prettier-ignore
          case 3: put(E, W); break; // prettier-ignore
          case 4: put(N, E); break; // prettier-ignore
          case 5: put(S, W); put(N, E); break; // prettier-ignore
          case 6: put(N, S); break; // prettier-ignore
          case 7: put(N, W); break; // prettier-ignore
          case 8: put(W, N); break; // prettier-ignore
          case 9: put(S, N); break; // prettier-ignore
          case 10: put(W, N); put(E, S); break; // prettier-ignore
          case 11: put(E, N); break; // prettier-ignore
          case 12: put(W, E); break; // prettier-ignore
          case 13: put(S, E); break; // prettier-ignore
          case 14: put(W, S); break; // prettier-ignore
        }
      }
    const path = new Path2D(),
      at = (e) => {
        const k = e >> 1,
          o = e & 1 ? k + nx : k + 1,
          t = (LEVEL - F[k]) / (F[o] - F[k]),
          i = k % nx,
          j = (k - i) / nx;
        return m.px(x0 + h * (i + (e & 1 ? 0 : t)), y0 + h * (j + (e & 1 ? t : 0))); // prettier-ignore
      };
    for (const s of starts) {
      if (TO[s] < 0) continue;
      const loop = [];
      for (let e = s; e >= 0 && TO[e] >= 0; ) {
        loop.push(at(e));
        const next = TO[e];
        TO[e] = -1;
        e = next;
      }
      if (loop.length < 3) continue;
      // round, through the middles
      let [px, py] = loop.at(-1);
      path.moveTo((px + loop[0][0]) / 2, (py + loop[0][1]) / 2);
      for (let i = 0; i < loop.length; i++) {
        const [a, b] = loop[i],
          [c, d] = loop[(i + 1) % loop.length];
        path.quadraticCurveTo(a, b, (a + c) / 2, (b + d) / 2);
      }
      path.closePath();
    }
    return path;
  }
  /** liquids and solids */
  function dense(m) {
    Phases.follow();
    const o = octx,
      groups = new Map();
    for (const p of Phases.list) {
      if (p.gas) continue;
      const key = p.k + (p.solid ? "s" : "l");
      (groups.get(key) ?? groups.set(key, []).get(key)).push(p);
    }
    if (!groups.size) return;
    o.save();
    o.lineJoin = "round";
    for (const [key, l] of groups) {
      const solid = key.endsWith("s"),
        a = l[0].a,
        path = outline(l, m),
        wide = (l.reduce((s, p) => s + p.d, 0) / l.length) * m.scale;
      o.fillStyle = `rgb(${own(...rgb(solid ? a.solid : a.liquid).split(",").map(Number))})`; // prettier-ignore
      o.fill(path);
      o.save();
      o.clip(path);
      // lighter along its upper side: the light comes from there
      o.strokeStyle = `rgba(${own(255, 255, 255)},${solid ? 0.55 : 0.5})`;
      o.lineWidth = max(2, 0.3 * wide);
      o.save();
      o.translate(0, 0.16 * wide + 1);
      o.stroke(path);
      o.restore();
      if (solid && wide > 5) {
        // grains, turned with the piece
        o.strokeStyle = `rgba(${own(255, 255, 255)},0.4)`;
        o.lineWidth = max(1, 0.1 * wide);
        o.beginPath();
        for (const p of l) {
          if (p.turn % 1 > 0.45) continue;
          const [x, y] = m.px(p.x, p.y),
            r = p.d * m.scale;
          o.moveTo(x + 0.5 * r * cos(p.turn), y + 0.5 * r * sin(p.turn));
          o.lineTo(x - 0.3 * r * cos(p.turn + 1), y - 0.3 * r * sin(p.turn + 1)); // prettier-ignore
        }
        o.stroke();
      }
      // what is hot shines by its own light
      for (const p of l) {
        if (p.T < 780) continue;
        const [r, g, b, k] = C.glow(p.T),
          [x, y] = m.px(p.x, p.y),
          R = 1.5 * p.d * m.scale,
          col = own(r, g, b);
        sprite(col, (p.kind ??= (Math.random() * 3) | 0), x, y, R, 0.95 * k);
        sprite(col, 0, x, y, R, 0.6 * k);
      }
      o.restore();
      o.strokeStyle = INK;
      o.lineWidth = 1.6;
      o.stroke(path);
    }
    // bubbles where it boils
    o.strokeStyle = `rgba(${own(255, 255, 255)},0.95)`;
    o.lineWidth = 1.3;
    o.beginPath();
    for (const p of Phases.list)
      if (!p.gas && p.g > 0.004 && !p.solid) {
        const [x, y] = m.px(p.x, p.y),
          r = p.d * m.scale * (0.12 + 0.3 * min(1, 14 * p.g));
        for (const s of [0, 2.1]) {
          const X = x + 0.22 * p.d * m.scale * cos(p.turn + s),
            Y = y + 0.22 * p.d * m.scale * sin(p.turn + s);
          o.moveTo(X + 0.6 * r, Y);
          o.arc(X, Y, 0.6 * r, 0, 7);
        }
      }
    o.stroke();
    o.restore();
  }
  /**
   * Mist has a sheet of its own, half as fine, that is laid over the rest thinner than it is: however
   * much of it there is, one still sees what stands in it.
   */
  let veil = null;
  const THROUGH = 0.66;
  /** steam, vapours and plasma, in front of the machines */
  function gases(m, dt) {
    const o = octx;
    o.save();
    // light adds up: on a page that is turned over, that is ink on ink
    const V = (veil ??= document.createElement("canvas")).getContext("2d"),
      [vw, vh] = [o.canvas.width >> 1, o.canvas.height >> 1];
    if (veil.width !== vw || veil.height !== vh) [veil.width, veil.height] = [vw, vh]; // prettier-ignore
    let misty = false;
    const lit = []; // on white paper: the lit side of a cloud, over all of its shade
    const M = o.getTransform(),
      shine = dark() ? "multiply" : "source-over";
    for (const p of Phases.list) {
      if (!p.gas) continue;
      const [x, y] = m.px(p.x, p.y),
        R = max(15, 2.1 * p.r * m.scale);
      if (x < -R || y < -R || x > o.canvas.width + R || y > o.canvas.height + R)
        continue;
      p.spin ??= (Math.random() - 0.5) * 0.9;
      p.turn += p.spin * dt;
      const young = min(1, 0.25 + (p.age ?? 9) / 14),
        [i, j] = [cos(p.turn), sin(p.turn)],
        put = (colour, n, a, r = R, on = o, up = 0) => {
          if (a < 0.006) return;
          const k = on === o ? 1 : 0.5;
          if (on !== o && !misty) {
            misty = true;
            on.setTransform(1, 0, 0, 1, 0, 0);
            on.clearRect(0, 0, vw, vh);
          }
          on.setTransform(k * M.a * i, k * M.a * j, -k * M.a * j, k * M.a * i, k * (M.a * x + M.e), k * (M.a * (y + up) + M.f)); // prettier-ignore
          sprite(colour, n, 0, 0, r, a, on);
        },
        kind = (p.kind ??= (Math.random() * 3) | 0),
        // how much of it one looks through: thinned, it is fainter
        thick = min(1, 2.4 / Math.sqrt(p.f));
      if (p.T > 1400 || p.i > 0.003) {
        const [r, g, b, k] = C.glow(p.T),
          ion = min(1, 5 * p.i),
          G = rgb(p.a.glow).split(",").map(Number),
          col = [r, g, b].map((v, i) => Math.round((1 - ion) * v + ion * G[i])); // prettier-ignore
        o.globalCompositeOperation = shine;
        put(own(...col), kind, 1.1 * max(k * 0.6, ion) * young * max(0.35, thick), 1.35 * R); // prettier-ignore
        if (ion > 0.1) put(own(255, 250, 240), 0, 0.9 * ion * thick, 0.6 * R); // prettier-ignore
        o.globalCompositeOperation = "source-over";
        continue;
      }
      if (p.a.gas) {
        put(own(...rgb(p.a.gas).split(",").map(Number)), kind, 1.15 * young * thick); // prettier-ignore
        continue;
      }
      // mist: what the air here cannot hold as vapour
      // Light is lost to droplets of 5 µm: 3 w / (2 ρ r) for each metre, w being kg of them in 1 m³
      // The droplets of what is cold are those of the damp in the room's air
      const mist = 1 - Math.exp((-300 * p.m * (p.s + p.l)) / p.V),
        cold = 1 - Math.exp(-300 * Phases.fogs(p));
      const much = max(mist, 0.8 * cold);
      if (dark()) put(own(226, 236, 246), kind, 0.95 * young * much, R, V);
      else {
        // on white paper a cloud is white too, and one sees it by its shade, which is soft and below
        put("132,152,176", 0, 0.6 * young * much, 1.15 * R, V);
        lit.push(() => put("255,255,255", (kind + 1) % 3, young * much, 0.92 * R, V, -0.2 * R)); // prettier-ignore
      }
      put(dark() ? own(120, 160, 200) : "130,160,190", kind, 0.2 * young * thick * (1 - max(mist, cold))); // prettier-ignore
    }
    for (const draw of lit) draw();
    if (misty) {
      o.setTransform(1, 0, 0, 1, 0, 0);
      o.globalAlpha = dark() ? THROUGH : 0.85;
      o.drawImage(veil, 0, 0, o.canvas.width, o.canvas.height);
    }
    o.restore();
  }
  return { dense, gases, tuft, own, rgb };
})();
