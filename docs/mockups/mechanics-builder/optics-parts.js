/*
 * The optical bench: what its parts are called, how they look, what the panel says
 * about them, and the examples. optics.js does the light itself.
 */
{
  const n = (label, unit, def, min, max) => ({
      label,
      unit,
      def,
      min: min ?? -1e9,
      max,
    }),
    deg = n("aimed", "°", 0),
    h = (v = 1) => n("height", "m", v, 0.05),
    two = [
      [-2, 0],
      [2, 0],
    ],
    part = (name, group, props, pins = []) => ({ name, pins, group, props }),
    LIGHT = "Light sources",
    GLASS = "Lenses and glass",
    MIRROR = "Mirrors",
    WAVE = "Waves and polarisation";
  Object.assign(Circuit.PARTS, {
    laser: part("Laser", LIGHT, {
      nm: n("wavelength", "nm", 632.8, 100),
      P: n("power", "mW", 5, 0),
      w: n("beam's width", "m", 0, 0),
      pol: n("electric field, from the page", "°", 0),
      Lc: n("stays in step over", "m", 5, 1e-6),
      deg,
    }),
    laserd: part(
      "Laser diode",
      LIGHT,
      {
        nm: n("wavelength", "nm", 650, 200),
        I: n("rated current", "A", 0.03, 1e-6),
        Ith: n("threshold", "mA", 10, 0),
        slope: n("light past it", "W/A", 0.6, 0),
        deg,
      },
      [
        [-2, -1],
        [-2, 1],
      ]
    ),
    sunslit: part("Sunlight through a slit", LIGHT, {
      w: n("slit", "m", 0.05, 0.001),
      deg,
    }),
    bulb: part("Point of light", LIGHT, {
      nm: n("wavelength (0: white)", "nm", 589.3, 0),
      P: n("power", "W", 1, 0),
      n: n("rays drawn", "", 48, 1),
      fan: n("spreads over", "°", 360, 1),
      deg,
    }),
    collim: part("Lamp collimator", LIGHT, {
      w: n("beam's width", "m", 0.05, 0.001),
      deg,
    }),
    lens: part("Lens", GLASS, {
      R1: n("first curve's radius", "m", 2),
      R2: n("second curve's radius", "m", -2),
      h: h(),
      t: n("thinnest place", "m", 0.03, 0.005),
      deg,
    }),
    // a lens whose radii have the other signs: old files have it, the shelf has one lens
    concave: Object.assign(
      part("Hollow lens", GLASS, {
        R1: n("first curve's radius", "m", -2),
        R2: n("second curve's radius", "m", 2),
        h: h(),
        t: n("thinnest place", "m", 0.05, 0.005),
        deg,
      }),
      { hidden: true }
    ),
    achromat: part("Achromatic pair", GLASS, {
      f: n("focal length", "m", 2),
      h: h(0.8),
      deg,
    }),
    thinlens: part("Ideal thin lens", GLASS, {
      f: n("focal length", "m", 1.5),
      h: h(),
      deg,
    }),
    ballens: part("Drop or ball", GLASS, {
      d: n("diameter", "m", 1, 0.05),
      deg,
    }),
    prism: part("Prism", GLASS, {
      a: n("side", "m", 1, 0.1),
      apex: n("top angle", "°", 60, 5, 170),
      deg,
    }),
    block: part("Block of glass", GLASS, {
      w: n("width", "m", 1, 0.02),
      h: h(0.6),
      deg,
    }),
    guide: part("Light guide", GLASS, {
      R: n("radius of the bend", "m", 1.5, 0.2),
      w: n("thickness", "m", 0.15, 0.01),
      deg,
    }),
    mirror: part("Mirror", MIRROR, {
      h: h(0.75),
      R: n("turns back", "", 1, 0, 1),
      nm: n("pushed back by", "nm", 0),
      deg,
    }),
    cmirror: part("Curved mirror", MIRROR, {
      Rc: n("radius (+: hollow)", "m", 3),
      h: h(),
      R: n("turns back", "", 1, 0, 1),
      deg,
    }),
    dish: part("Parabolic mirror", MIRROR, {
      f: n("focal length", "m", 1),
      h: h(1.5),
      R: n("turns back", "", 1, 0, 1),
      deg,
    }),
    corner: part("Corner reflector", MIRROR, {
      h: h(),
      R: n("turns back", "", 1, 0, 1),
      deg,
    }),
    splitter: part("Beam splitter", MIRROR, {
      h: h(0.75),
      R: n("turns back", "", 0.5, 0, 1),
      deg: n("aimed", "°", -45),
    }),
    piezo: part(
      "Mirror on a crystal",
      MIRROR,
      {
        h: h(0.75),
        R: n("turns back", "", 1, 0, 1),
        k: n("moves", "nm/V", 50),
        deg,
      },
      two.map(([x]) => [2, x / 2])
    ),
    polariser: part("Polariser", WAVE, {
      ax: n("lets through, from the page", "°", 0),
      h: h(0.6),
      deg,
    }),
    plate: part("Wave plate", WAVE, {
      nm: n("slow wave falls behind", "nm", 158.2),
      ax: n("slow axis, from the page", "°", 45),
      h: h(0.6),
      deg,
    }),
    pockels: part(
      "Pockels cell",
      WAVE,
      { Vpi: n("half-wave voltage", "V", 100, 0.01), h: h(0.5), deg },
      [
        [0, -2],
        [0, 2],
      ]
    ),
    faraday: part("Faraday rotator", WAVE, {
      B: n("field along the light", "T", 1),
      l: n("glass inside", "m", 0.0112, 0),
      V: n("Verdet constant", "°/(T·m)", 4011),
      h: h(0.5),
      deg,
    }),
    filter: part("Colour filter", WAVE, {
      nm: n("middle", "nm", 550, 100),
      wide: n("width", "nm", 40, 0.1),
      h: h(0.6),
      deg,
    }),
    grating: part("Diffraction grating", WAVE, {
      lines: n("lines", "/mm", 600, 1),
      open: n("open part of each line", "", 0.5, 0.01, 1),
      h: h(0.6),
      deg,
    }),
    slits: part("Slits", WAVE, {
      n: n("how many", "", 2, 1),
      a: n("each is wide", "µm", 4, 0.1),
      d: n("from one to the next", "µm", 20, 0.1),
      h: h(0.6),
      deg,
    }),
    soap: part("Soap film", WAVE, {
      nm: n("thickness", "nm", 300, 0),
      n: n("refractive index", "", 1.33, 1),
      h: h(0.6),
      deg,
    }),
    etalon: part("Fabry–Pérot plates", WAVE, {
      gap: n("gap", "µm", 10, 0),
      R: n("each turns back", "", 0.9, 0, 1),
      h: h(0.6),
      deg,
    }),
    iris: part("Opening", WAVE, {
      gap: n("hole", "m", 0.2, 0),
      h: h(),
      deg,
    }),
    catcher: part("Screen for light", WAVE, { h: h(2), deg }),
  });
  Optics.KINDS.concave = Optics.KINDS.lens;
}
const LENSES = ["lens", "concave"],
  GLASSY = [...LENSES, "ballens", "prism", "block", "guide"];
/** the box round a part, along the page, in grid steps */
function opticBox(c) {
  const [a, b] = Optics.KINDS[c.type].size(c.props),
    t = Optics.angle(c),
    x = Math.abs(Math.cos(t)),
    y = Math.abs(Math.sin(t));
  return [(a * x + b * y) / ckt.u, (a * y + b * x) / ckt.u];
}
/** a point in the part's own axes, in metres */
function opticAt(c, x, y) {
  const t = Optics.angle(c),
    dx = x - c.x,
    dy = y - c.y;
  return [
    dx * Math.cos(t) + dy * Math.sin(t),
    -dx * Math.sin(t) + dy * Math.cos(t),
  ];
}
/** where the handle that aims it sits, along its own x */
const aimAt = (c) => Optics.KINDS[c.type].size(c.props)[0] + 0.35;
function insideOptic(c, at) {
  const [x, y] = opticAt(c, ...at),
    [a, b] = Optics.KINDS[c.type].size(c.props);
  if (ckt.sel.has(c.id) && Math.hypot(x - aimAt(c), y) < 0.14) return true;
  return Math.abs(x) <= Math.max(a, 0.1) && Math.abs(y) <= b + 0.03;
}
function grabOptic(c, m) {
  if (!Optics.has(c) || !ckt.sel.has(c.id)) return false;
  const [x, y] = opticAt(c, m.x, m.y);
  if (Math.hypot(x - aimAt(c), y) > 0.16) return false;
  remember();
  return true;
}
function moveOptic(c, m, fine) {
  let a = (Math.atan2(m.y - c.y, m.x - c.x) * 180) / Math.PI;
  a -= (c.r ?? 0) * 90;
  const step = fine ? 0.1 : 1;
  c.props.deg = +(
    Math.round(((((a % 360) + 540) % 360) - 180) / step) * step
  ).toFixed(1);
  const box = document.querySelector('#panel input[data-k="deg"]');
  if (box) box.value = c.props.deg;
  return true;
}
// ---------------------------------------------------------------- how they look
const PANE = "rgba(150,196,226,0.34)",
  PANE_EDGE = "#4a7fa5";
function drawOptic(c, X, Y, m) {
  const o = octx,
    z = m.scale,
    p = c.props,
    t = Optics.angle(c),
    K = Optics.KINDS[c.type],
    [a, b] = K.size(p),
    on = ckt.sel.has(c.id),
    px = 1 / z;
  o.save();
  o.transform(
    z * Math.cos(t),
    -z * Math.sin(t),
    -z * Math.sin(t),
    -z * Math.cos(t),
    X,
    Y
  );
  // in metres now, x along the light and y up across it
  opticShape(o, c, a, b, px, on);
  if (on) {
    o.strokeStyle = SEL;
    o.lineWidth = 1.2 * px;
    o.setLineDash([4 * px, 3 * px]);
    o.strokeRect(-a - 0.05, -b - 0.05, 2 * a + 0.1, 2 * b + 0.1);
    o.setLineDash([]);
    const x = aimAt(c);
    o.beginPath();
    o.moveTo(a + 0.05, 0);
    o.lineTo(x, 0);
    o.stroke();
    o.beginPath();
    o.arc(x, 0, 6 * px, 0, 7);
    o.fillStyle = "#fff";
    o.fill();
    o.stroke();
    // its foci: where light that comes in along the axis meets, or seems to come from
    const F = Optics.foci(c);
    for (const x of F ? [F.near, F.far] : []) {
      if (!Number.isFinite(x)) continue;
      const s = 5 * px;
      o.beginPath();
      o.moveTo(x - s, -s);
      o.lineTo(x + s, s);
      o.moveTo(x - s, s);
      o.lineTo(x + s, -s);
      o.stroke();
      o.save();
      o.translate(x, 0);
      o.rotate(-t);
      o.scale(px, -px);
      o.font = `italic 15px ${FACE_MATH}`;
      o.textAlign = "center";
      o.textBaseline = "bottom";
      o.fillStyle = SEL;
      o.fillText("F", 0, -8);
      o.restore();
    }
  }
  o.restore();
  if (c.type === "catcher") drawCaught(c, X, Y, m, t);
  if (layers.labels && z > 34) {
    const text = opticWord(c);
    if (text) {
      const [, hy] = opticBox(c);
      o.font = "12px system-ui";
      o.textAlign = "center";
      o.textBaseline = "top";
      o.fillStyle = "#4a5568";
      o.fillText(text, X, Y + hy * ckt.u * z + 6);
    }
  }
}
/** a mirror's silver, with hatching on the back */
function silver(o, pts, px, back = 1) {
  o.beginPath();
  pts.forEach((p, i) => (i ? o.lineTo(...p) : o.moveTo(...p)));
  o.strokeStyle = "#8fa3b5";
  o.lineWidth = 0.05;
  o.save();
  o.translate(0.03 * back, 0);
  o.stroke();
  o.restore();
  o.strokeStyle = "#2d3748";
  o.lineWidth = 2 * px;
  o.stroke();
}
const curve = (R, h, n = 24) =>
  Array.from({ length: n + 1 }, (_, i) => {
    const y = h * ((2 * i) / n - 1);
    return [Optics.sag(R, h) === 0 ? 0 : Optics.sag(R, y), y];
  });
function glassy(o, pts, px) {
  o.beginPath();
  pts.forEach((p, i) => (i ? o.lineTo(...p) : o.moveTo(...p)));
  o.closePath();
  o.fillStyle = PANE;
  o.fill();
  o.strokeStyle = PANE_EDGE;
  o.lineWidth = 1.5 * px;
  o.stroke();
}
function slab(o, w, h, fill, px, edge = "#2d3748") {
  o.beginPath();
  o.rect(-w / 2, -h / 2, w, h);
  o.fillStyle = fill;
  o.fill();
  o.strokeStyle = edge;
  o.lineWidth = 1.3 * px;
  o.stroke();
}
const rounded = (o, x, y, w, h, r) => {
  o.beginPath();
  o.roundRect(x, y, w, h, r);
};
function housing(o, x, y, w, h, px, fill = ["#5a6679", "#2d3748"]) {
  const g = o.createLinearGradient(0, y + h, 0, y);
  g.addColorStop(0, fill[0]);
  g.addColorStop(1, fill[1]);
  rounded(o, x, y, w, h, 0.04);
  o.fillStyle = g;
  o.fill();
  o.strokeStyle = "#1a202c";
  o.lineWidth = 1.2 * px;
  o.stroke();
}
const beamInk = (nm) => Optics.ink(Optics.eye(nm)) ?? "#d69e2e";
/** turned axes for what is written on a plate: an axis at `ax` degrees from the page */
function axisMark(o, ax, y, px, both) {
  // the page's own direction is along the plate; out of the page is drawn as a dot
  const t = (ax * Math.PI) / 180,
    r = 0.1;
  o.beginPath();
  o.arc(0, y, r, 0, 7);
  o.fillStyle = "#fff";
  o.fill();
  o.strokeStyle = "#4a5568";
  o.lineWidth = 1 * px;
  o.stroke();
  o.beginPath();
  o.moveTo(-r * Math.sin(t), y - r * Math.cos(t));
  o.lineTo(r * Math.sin(t), y + r * Math.cos(t));
  o.strokeStyle = both ? "#805ad5" : "#c05621";
  o.lineWidth = 2 * px;
  o.stroke();
}
function opticShape(o, c, a, b, px, on) {
  const p = c.props,
    pins = Circuit.PARTS[c.type].pins;
  o.lineCap = o.lineJoin = "round";
  if (pins.length) {
    // pins turn with r only; the leads run to them in the part's own axes
    const d = -((p.deg ?? 0) * Math.PI) / 180;
    o.strokeStyle = INK;
    o.lineWidth = Math.max(1.4 * px, 0.02);
    for (const [x, y] of pins) {
      const X = x * ckt.u,
        Y = y * ckt.u;
      o.beginPath();
      o.moveTo(
        X * Math.cos(d) - Y * Math.sin(d),
        X * Math.sin(d) + Y * Math.cos(d)
      );
      if (c.type === "laserd") o.lineTo(-0.3, Math.sign(y) * 0.1);
      else if (c.type === "piezo") o.lineTo(0.3, Math.sign(y) * 0.1);
      else o.lineTo(0, Math.sign(y) * (b - 0.02));
      o.stroke();
    }
  }
  switch (c.type) {
    case "laser":
    case "laserd": {
      housing(o, -a, -b + 0.02, 2 * a, 2 * b - 0.04, px);
      const lit = c.type === "laser" ? p.P > 0 : Optics.diodeLight(c) > 0;
      o.fillStyle = lit ? beamInk(p.nm) : "#a0aec0";
      o.fillRect(a - 0.03, -0.04 - p.w / 2 || -0.04, 0.05, 0.08 + (p.w || 0));
      o.fillStyle = "rgba(255,255,255,0.22)";
      o.fillRect(-a + 0.05, b - 0.08, 2 * a - 0.14, 0.03);
      break;
    }
    case "sunslit": {
      o.strokeStyle = "#2d3748";
      o.lineWidth = 0.06;
      o.lineCap = "butt";
      o.beginPath();
      o.moveTo(0, p.w / 2);
      o.lineTo(0, b);
      o.moveTo(0, -p.w / 2);
      o.lineTo(0, -b);
      o.stroke();
      const g = o.createLinearGradient(-0.9, 0, 0, 0);
      g.addColorStop(0, "rgba(246,196,70,0)");
      g.addColorStop(1, "rgba(246,196,70,0.4)");
      o.fillStyle = g;
      o.fillRect(-0.9, -b * 0.9, 0.87, b * 1.8);
      break;
    }
    case "bulb": {
      const col = p.nm > 0 ? beamInk(p.nm) : "#f6c446",
        g = o.createRadialGradient(0, 0, 0, 0, 0, 0.2);
      g.addColorStop(0, "#fff");
      g.addColorStop(0.4, col);
      g.addColorStop(1, "rgba(255,255,255,0)");
      o.fillStyle = g;
      o.beginPath();
      o.arc(0, 0, 0.2, 0, 7);
      o.fill();
      o.fillStyle = col;
      o.beginPath();
      o.arc(0, 0, 0.05, 0, 7);
      o.fill();
      break;
    }
    case "collim": {
      housing(o, -a, -b, 2 * a, 2 * b, px, ["#718096", "#4a5568"]);
      glassy(
        o,
        [...curve(0.25, b - 0.03).map(([x, y]) => [a - 0.07 + x * -0.4, y])],
        px
      );
      o.fillStyle = "#1a202c";
      o.fillRect(-a - 0.02, -0.025, 0.05, 0.05);
      break;
    }
    case "lens":
    case "concave": {
      const L = Optics.lensShape(p),
        one = curve(L.R1, L.h).map(([x, y]) => [x + L.x1, y]),
        two = curve(L.R2, L.h).map(([x, y]) => [x + L.x2, y]);
      glassy(o, [...one, ...two.reverse()], px);
      break;
    }
    case "achromat": {
      const D = Optics.doublet(p),
        { x1, x3 } = D,
        s = (R, x) => curve(R, b).map(([u, y]) => [u + x, y]);
      glassy(o, [...s(D.R1, x1), ...s(D.R2, 0).reverse()], px);
      o.save();
      glassy(o, [...s(D.R2, 0), ...s(D.R3, x3).reverse()], px);
      o.fillStyle = "rgba(74,127,165,0.25)";
      o.fill();
      o.restore();
      break;
    }
    case "thinlens": {
      const s = Math.sign(p.f) * 0.08;
      o.strokeStyle = PANE_EDGE;
      o.lineWidth = 2.2 * px;
      o.beginPath();
      o.moveTo(0, -b);
      o.lineTo(0, b);
      for (const e of [-1, 1]) {
        o.moveTo(-0.07, e * (b - s));
        o.lineTo(0, e * b);
        o.lineTo(0.07, e * (b - s));
      }
      o.stroke();
      o.fillStyle = PANE_EDGE;
      for (const e of [-1, 1]) {
        o.beginPath();
        o.arc(e * p.f, 0, 2.5 * px, 0, 7);
        o.fill();
      }
      break;
    }
    case "ballens": {
      const g = o.createRadialGradient(-a * 0.35, a * 0.35, 0, 0, 0, a);
      g.addColorStop(0, "rgba(235,248,255,0.75)");
      g.addColorStop(1, "rgba(140,190,222,0.45)");
      o.beginPath();
      o.arc(0, 0, a, 0, 7);
      o.fillStyle = g;
      o.fill();
      o.strokeStyle = PANE_EDGE;
      o.lineWidth = 1.5 * px;
      o.stroke();
      break;
    }
    case "prism":
      glassy(o, Optics.prismPoints(p), px);
      break;
    case "block":
      glassy(o, Optics.boxPoints(p), px);
      break;
    case "guide":
      glassy(o, Optics.guidePoints(p), px);
      break;
    case "mirror":
      silver(
        o,
        [
          [0, -b],
          [0, b],
        ],
        px
      );
      break;
    case "piezo": {
      const mv = Math.max(-0.05, Math.min(0.05, Optics.volts(c) * 0.004));
      housing(o, 0.12, -0.17, 0.2, 0.34, px, ["#d6bc7a", "#a8894a"]);
      o.strokeStyle = "#6b5626";
      o.lineWidth = 1 * px;
      for (let i = 1; i < 4; i++) {
        o.beginPath();
        o.moveTo(0.12 + i * 0.05, -0.17);
        o.lineTo(0.12 + i * 0.05, 0.17);
        o.stroke();
      }
      o.fillStyle = "#4a5568";
      o.fillRect(0.05 + mv, -0.05, 0.08 - mv, 0.1);
      silver(
        o,
        [
          [mv, -p.h / 2],
          [mv, p.h / 2],
        ],
        px
      );
      break;
    }
    case "cmirror":
      silver(o, curve(-Optics.hollow(p), b), px, 1);
      break;
    case "dish":
      silver(
        o,
        Array.from({ length: 33 }, (_, i) => {
          const y = b * (i / 16 - 1);
          return [p.f ? (-y * y) / (4 * p.f) : 0, y];
        }),
        px
      );
      break;
    case "corner":
      silver(
        o,
        [
          [-p.h / 4, b],
          [p.h / 4, 0],
          [-p.h / 4, -b],
        ],
        px
      );
      break;
    case "splitter":
      slab(o, 0.05, 2 * b, "rgba(160,174,192,0.35)", px, "#4a5568");
      o.setLineDash([5 * px, 4 * px]);
      o.beginPath();
      o.moveTo(0, -b);
      o.lineTo(0, b);
      o.strokeStyle = "#2d3748";
      o.stroke();
      o.setLineDash([]);
      break;
    case "polariser":
      slab(o, 0.05, 2 * b, "rgba(74,85,104,0.45)", px);
      axisMark(o, p.ax, b + 0.13, px);
      break;
    case "plate":
      slab(o, 0.06, 2 * b, "rgba(183,148,244,0.4)", px, "#6b46c1");
      axisMark(o, p.ax, b + 0.13, px, true);
      break;
    case "pockels":
      slab(o, 0.6, p.h, "rgba(183,148,244,0.28)", px, "#6b46c1");
      o.fillStyle = "#b7791f";
      o.fillRect(-0.3, p.h / 2 - 0.03, 0.6, 0.05);
      o.fillRect(-0.3, -p.h / 2 - 0.02, 0.6, 0.05);
      break;
    case "faraday":
      slab(o, 0.7, 2 * b, "rgba(144,205,244,0.3)", px, "#2b6cb0");
      o.strokeStyle = "#2b6cb0";
      o.lineWidth = 1.6 * px;
      o.beginPath();
      for (let i = 0; i < 7; i++) {
        const x = -0.3 + i * 0.1;
        o.moveTo(x - 0.03, -b);
        o.lineTo(x + 0.03, b);
      }
      o.stroke();
      break;
    case "filter": {
      slab(o, 0.07, 2 * b, "#fff", px);
      o.globalAlpha = 0.6;
      o.fillStyle = beamInk(p.nm);
      o.fillRect(-0.035, -b, 0.07, 2 * b);
      o.globalAlpha = 1;
      break;
    }
    case "grating":
      slab(o, 0.05, 2 * b, "rgba(190,227,248,0.5)", px, "#2c5282");
      o.beginPath();
      for (let y = -b + 0.03; y < b; y += 0.045) {
        o.moveTo(-0.025, y);
        o.lineTo(0.025, y);
      }
      o.strokeStyle = "#2c5282";
      o.lineWidth = 1 * px;
      o.stroke();
      break;
    case "slits": {
      // drawn far larger than they are, or they could not be seen
      const N = Math.min(9, Math.max(1, Math.round(p.n))),
        gap = 0.05,
        w = 0.022;
      o.fillStyle = "#2d3748";
      let y = -b;
      for (let i = 0; i <= N; i++) {
        const top = i === N ? b : (i - (N - 1) / 2) * gap - w / 2;
        o.fillRect(-0.025, y, 0.05, top - y);
        y = top + w;
      }
      break;
    }
    case "soap": {
      const g = o.createLinearGradient(0, -b, 0, b);
      ["#f687b3", "#90cdf4", "#9ae6b4", "#fbd38d", "#d6bcfa"].forEach((x, i) =>
        g.addColorStop(i / 4, x)
      );
      o.globalAlpha = 0.75;
      o.fillStyle = g;
      o.fillRect(-0.02, -b, 0.04, 2 * b);
      o.globalAlpha = 1;
      o.fillStyle = "#4a5568";
      o.fillRect(-0.04, b - 0.02, 0.08, 0.05);
      o.fillRect(-0.04, -b - 0.03, 0.08, 0.05);
      break;
    }
    case "etalon":
      for (const x of [-0.07, 0.03]) {
        o.beginPath();
        o.rect(x, -b, 0.04, 2 * b);
        o.fillStyle = PANE;
        o.fill();
        o.strokeStyle = PANE_EDGE;
        o.lineWidth = 1.3 * px;
        o.stroke();
      }
      break;
    case "iris":
      o.fillStyle = "#2d3748";
      if (p.gap < p.h) {
        o.fillRect(-0.03, p.gap / 2, 0.06, b - p.gap / 2);
        o.fillRect(-0.03, -b, 0.06, b - p.gap / 2);
      } else slab(o, 0.02, 2 * b, "#e2e8f0", px);
      break;
    case "catcher":
      slab(o, 0.06, 2 * b, "#1a202c", px);
      break;
  }
}
const FACE_MATH =
  '"STIX Two Text", "Cambria Math", Cambria, "Times New Roman", serif';
/** the pattern on a screen, with its brightness beside it */
function drawCaught(c, X, Y, m, t) {
  const seen = Optics.now.screens.get(c);
  if (!seen) return;
  const o = octx,
    z = m.scale,
    N = Optics.BINS,
    h = c.props.h,
    top = Math.max(...seen.P);
  if (!(top > 0)) return;
  let hi = 0;
  for (let i = 0; i < N; i++) hi = Math.max(hi, seen.xyz[3 * i + 1]);
  o.save();
  o.transform(
    z * Math.cos(t),
    -z * Math.sin(t),
    -z * Math.sin(t),
    -z * Math.cos(t),
    X,
    Y
  );
  o.fillStyle = Look.own("#14171f");
  o.fillRect(-0.03, -h / 2, 0.17, h);
  // exposed for its brightest place
  for (let i = 0; i < N; i++) {
    if (seen.P[i] < 1e-4 * top) continue;
    const q = [seen.xyz[3 * i], seen.xyz[3 * i + 1], seen.xyz[3 * i + 2]],
      dim = hi > 0 ? Math.min(1, Math.pow(q[1] / hi, 0.8) + 0.02) : 0.4,
      col =
        q[0] + q[1] + q[2] > 1e-5 * top ? Optics.rgb(q) : [0.55, 0.45, 0.75],
      k = Math.max(dim, 0.9 * Math.min(1, seen.P[i] / top) * 0.6);
    o.fillStyle = Look.own(
      `rgb(${col.map((v) => Math.round(255 * Optics.gamma(v * k))).join()})`
    );
    o.fillRect(-0.03, (i / N - 0.5) * h, 0.17, (1.15 * h) / N);
  }
  o.strokeStyle = "#2d3748";
  o.lineWidth = 1 / z;
  o.strokeRect(-0.03, -h / 2, 0.17, h);
  // the plot stands behind the screen
  o.beginPath();
  o.moveTo(0.22, -h / 2);
  for (let i = 0; i < N; i++)
    o.lineTo(0.22 + (0.75 * seen.P[i]) / top, ((i + 0.5) / N - 0.5) * h);
  o.lineTo(0.22, h / 2);
  o.closePath();
  o.fillStyle = "rgba(43,108,176,0.12)";
  o.fill();
  o.strokeStyle = "#2b6cb0";
  o.lineWidth = 1.3 / z;
  o.stroke();
  o.restore();
}
// ---------------------------------------------------------------- the panel
function opticWord(c) {
  const p = c.props,
    len = (x) => `${+x.toPrecision(3)} m`;
  switch (c.type) {
    case "laser":
    case "laserd":
      return `${p.nm} nm`;
    case "lens":
    case "concave":
      return `f = ${len(Optics.focal(p))}`;
    case "thinlens":
    case "achromat":
    case "dish":
    case "cmirror": {
      const F = Optics.foci(c);
      return F ? `f = ${len(F.f)}` : "flat";
    }
    case "catcher": {
      const s = Optics.now.screens.get(c),
        M = s && Optics.measure(s, p.h);
      return M?.gap
        ? `bright lines ${short(M.gap, "m")} apart`
        : M?.wide
          ? `${short(M.wide, "m")} wide`
          : "";
    }
    case "grating":
      return `${p.lines} /mm`;
    case "polariser":
      return `${p.ax}°`;
    case "filter":
      return `${p.nm} nm`;
    case "etalon":
      return `gap ${p.gap} µm`;
    case "soap":
      return `${p.nm} nm thick`;
    case "slits":
      return `${Math.round(p.n)} × ${p.a} µm`;
  }
  return "";
}
function opticPanel(c, box, button, row) {
  if (!Optics.has(c)) return;
  if (GLASSY.includes(c.type)) {
    const el = document.createElement("select"),
      first = { ballens: "H2O", prism: "SF10" }[c.type] ?? "BK7";
    for (const [k, G] of Object.entries(Optics.GLASS))
      el.append(new Option(G.name, k, false, k === (c.props.mat ?? first)));
    el.onchange = () => {
      remember();
      c.props.mat = el.value;
      renderPanel();
    };
    row("made of", el);
  }
  if (Circuit.PARTS[c.type].group !== "Light sources" && Optics.loose(c))
    button(box, "Put it on the beam", () => {
      const at = Optics.beamAt(c.x, c.y, c);
      if (!at) return toast("There is no beam yet: switch a light on first.");
      remember();
      c.x = at.x;
      c.y = at.y;
      const a = (at.a * 180) / Math.PI - (c.r ?? 0) * 90;
      c.props.deg = +((((a % 360) + 540) % 360) - 180).toFixed(3);
      editedCircuit();
      renderPanel();
    });
  if (c.type === "collim") {
    const o = Optics.lampOf(c);
    if (o?.type === "gastube")
      button(box, "Go to its atoms", () => window.goLevel("atom"));
  }
}
function opticLive(c, lines) {
  if (!Optics.has(c)) {
    const s = Optics.now.seen.get(c.id);
    if (s) lines.push(`beams    ${short(s.W, "W")} of light on it`);
    return;
  }
  const p = c.props,
    G = Optics,
    mat = p.mat ?? { ballens: "H2O", prism: "SF10" }[c.type] ?? "BK7",
    yellow = 587.56e-9,
    d = 180 / Math.PI,
    f = (x, k = 3) => +x.toPrecision(k);
  if (GLASSY.includes(c.type)) {
    const n = G.index(mat, yellow);
    lines.push(
      `index    ${n.toFixed(4)} (yellow)`,
      `red–blue ${G.index(mat, 656.27e-9).toFixed(4)} to ${G.index(mat, 486.13e-9).toFixed(4)}`,
      `total reflection past ${(Math.asin(1 / n) * d).toFixed(1)}° inside`,
      `Brewster ${(Math.atan(n) * d).toFixed(1)}° outside`
    );
    if (LENSES.includes(c.type))
      lines.push(
        `f        ${f(G.focal(p), 4)} m yellow`,
        `         ${f(G.focal(p, 656.27e-9), 4)} m red, ${f(G.focal(p, 486.13e-9), 4)} m blue`
      );
    if (c.type === "prism") {
      const A = p.apex / d,
        s = n * Math.sin(A / 2);
      lines.push(
        s < 1
          ? `bends by ${((2 * Math.asin(s) - A) * d).toFixed(2)}° at least`
          : "nothing gets through both sides"
      );
    }
    if (c.type === "ballens" && mat === "H2O") {
      const ci = Math.sqrt((n * n - 1) / 3),
        i = Math.acos(ci),
        r = Math.asin(Math.sin(i) / n);
      lines.push(
        `rainbow  ${((4 * r - 2 * i) * d).toFixed(2)}° from the sun's line`
      );
    }
  }
  const F = G.foci(c),
    m = (x) => `${f(Math.abs(x), 4)} m`;
  if (F) {
    if (c.type === "achromat")
      lines.push(
        `f        ${f(F.f, 4)} m${Math.abs(F.f - p.f) > 1e-3 * Math.abs(p.f) ? ", the shortest at this height" : ""}`,
        `red, blue meet ${f(G.foci(c, 656.27e-9).far, 5)}, ${f(G.foci(c, 486.13e-9).far, 5)} m from its middle`
      );
    lines.push(
      F.far === undefined
        ? `focus F  ${m(F.near)} ${F.near < 0 ? "before" : "behind"} it`
        : `focus F  ${m(F.far)} ${F.far > 0 ? "past" : "before"} its middle`
    );
  }
  if (c.type === "laserd") {
    lines.push(`light    ${short(G.diodeLight(c), "W")}`);
  }
  if (c.type === "collim") {
    const o = G.lampOf(c);
    lines.push(
      o
        ? `looks at ${Circuit.PARTS[o.type].name.toLowerCase()}`
        : "put it near a lamp, an LED or a gas tube"
    );
  }
  if (c.type === "grating") {
    const lam = G.now.src[0]?.light[0][0] ?? yellow;
    for (let m = 1; m < 4; m++) {
      const s = m * lam * p.lines * 1e3;
      if (s < 1)
        lines.push(
          `order ${m}  ${(Math.asin(s) * d).toFixed(2)}° for ${(lam * 1e9).toFixed(1)} nm`
        );
    }
  }
  if (c.type === "slits") {
    const lam = G.now.src[0]?.light[0][0] ?? yellow;
    lines.push(
      p.n < 1.5
        ? "one slit: no fringes, only its own hump"
        : `fringes  ${((lam / (Math.max(p.a, p.d) * 1e-6)) * d).toFixed(3)}° apart`,
      `envelope dark at ${(Math.asin(Math.min(1, lam / (p.a * 1e-6))) * d).toFixed(2)}°`,
      `far away past ${short((Math.max(p.a, (p.n - 1) * p.d) * 1e-6) ** 2 / lam, "m")}`
    );
  }
  if (c.type === "etalon")
    lines.push(
      `finesse  ${((Math.PI * Math.sqrt(p.R)) / (1 - p.R)).toFixed(1)}`,
      `peaks    ${f((550 * 550) / (2 * p.gap * 1e3))} nm apart near 550 nm`
    );
  if (c.type === "faraday")
    lines.push(`turns    ${(p.V * p.B * p.l).toFixed(1)}° each way`);
  if (c.type === "pockels")
    lines.push(`half waves ${(G.volts(c) / p.Vpi).toFixed(3)}`);
  if (c.type === "piezo")
    lines.push(`moved    ${(p.k * G.volts(c)).toFixed(1)} nm`);
  if (c.type === "catcher") {
    const s = G.now.screens.get(c);
    lines.push(`caught   ${s ? short(s.W, "W") : "nothing"}`);
    if (s) {
      let sum = 0,
        at = 0,
        a2 = 0;
      s.P.forEach((v, i) => {
        const y = ((i + 0.5) / G.BINS - 0.5) * p.h;
        sum += v;
        at += v * y;
        a2 += v * y * y;
      });
      at /= sum;
      lines.push(
        `middle   ${at.toFixed(3)} m`,
        `spread   ${Math.sqrt(Math.max(0, a2 / sum - at * at)).toFixed(3)} m`
      );
      const M = G.measure(s, p.h);
      if (M?.gap) lines.push(`lines    ${short(M.gap, "m")} apart`);
      if (M?.wide) lines.push(`width    ${short(M.wide, "m")} at half height`);
    }
  }
}
// ---------------------------------------------------------------- icons, help, laws
{
  const icon = (type, scale = 1.5, fix = {}) =>
    (SYM[type] = (c, o) => {
      const p = {
          ...Object.fromEntries(
            Object.entries(Circuit.PARTS[type].props).map(([k, v]) => [
              k,
              v.def,
            ])
          ),
          ...fix,
        },
        [a, b] = Optics.KINDS[type].size(p);
      c.save();
      c.scale(scale, scale);
      const keep = c.lineWidth;
      opticShape(c, { type, props: p, id: "icon" }, a, b, 0.055, false);
      c.restore();
      c.lineWidth = keep;
      c.beginPath();
    });
  const S = {
    laser: 2.4,
    laserd: 2.2,
    sunslit: 3,
    bulb: 5,
    collim: 2.4,
    lens: 2.6,
    concave: 2.6,
    achromat: 3,
    thinlens: 2.6,
    ballens: 2.6,
    prism: 2.8,
    block: 2.2,
    guide: 1.6,
    mirror: 3.4,
    cmirror: 2.6,
    dish: 1.8,
    corner: 2.6,
    splitter: 3.4,
    piezo: 2.8,
    polariser: 3,
    plate: 3,
    pockels: 2.6,
    faraday: 3,
    filter: 3.6,
    grating: 3.6,
    slits: 3.6,
    soap: 3.6,
    etalon: 3.6,
    iris: 2.6,
    catcher: 1.3,
  };
  for (const [k, s] of Object.entries(S)) icon(k, s);
}
Object.assign(CKT_HELP, {
  laser:
    "One colour, all in step. Click it, then drag the round handle to aim it; Shift aims finely. Give it a width to see what a lens does to a whole beam.",
  laserd:
    "Its light is set by your circuit: nothing until the threshold, then in proportion to the current. The upper pin is −, the lower +. Give it a resistor, like an LED.",
  sunslit:
    "White light, thirty-six colours of it, in the shares a body at 5772 K gives.",
  bulb: "Light in every direction, or in a fan.",
  collim:
    "Makes a narrow beam out of a lamp, an LED or a gas tube beside it. With the gas tube, the beam holds exactly the lines the atoms on the Atoms level give.",
  lens: "Real glass, traced through both faces, so you can see that rays far from the middle miss the focus, and that blue bends more than red.",
  concave: "Thinner in the middle: it spreads light.",
  achromat:
    "Crown and flint glass cemented together. One undoes the colours of the other, and red and blue meet.",
  thinlens:
    "The lens of the textbooks: no thickness, no errors. The dots are its foci.",
  ballens: "A ball of water makes the rainbow. Try glass or diamond.",
  prism:
    "Blue bends more than red. The faint rays are what each face reflects.",
  block: "Shifts a slanted ray sideways without turning it.",
  guide: "Light that meets the wall at a slant cannot leave.",
  mirror:
    "Push it by nanometres: nothing moves on the page, but in an interferometer the light changes.",
  cmirror: "A ball's inside. Rays far from the middle miss the focus.",
  dish: "Every ray along its axis meets at one point.",
  corner: "Sends light back the way it came, however it is turned.",
  splitter: "Half goes through and half turns back.",
  piezo: "A crystal that swells with voltage moves the mirror by nanometres.",
  polariser:
    "Lets one direction of the electric field through. 0° lies in the page, 90° points out of it.",
  plate:
    "One direction of the field falls behind the other. A quarter of a wave (158 nm for a red laser) at 45° turns straight light into circular.",
  pockels:
    "A crystal between two metal plates. The voltage makes it a wave plate, its axes at 45°. Between crossed polarisers it is a shutter without moving parts.",
  faraday:
    "Turns the field in the same sense both ways, so light that comes back is turned twice. With two polarisers it is a valve for light.",
  filter: "Lets one band of colours through.",
  grating: "Each colour leaves at its own angles.",
  slits:
    "Drawn far larger than they are. The pattern is the one far away, where every path is a straight line.",
  soap: "Light from its front and its back add or cancel, colour by colour.",
  etalon: "Two half-mirrors. Only waves that fit between them get through.",
  iris: "Lets the middle of a beam through.",
  catcher:
    "Shows what lands on it, as bright as its brightest place, with the strength plotted behind.",
});
Object.assign(MATTER_EQS, {
  prism: [
    [
      "Bending at each face (Snell)",
      String.raw`n_{1}\sin\theta_{1}=n_{2}\sin\theta_{2}`,
    ],
    [
      "The glass answers each colour its own way (Sellmeier)",
      String.raw`n\left(\lambda\right)^{2}=1+\sum_{i}\frac{B_{i}\lambda^{2}}{\lambda^{2}-C_{i}}`,
    ],
    [
      "How much turns back at a face (Fresnel), for the field out of the page and in it",
      String.raw`r_{s}=\frac{n_{1}\cos\theta_{1}-n_{2}\cos\theta_{2}}{n_{1}\cos\theta_{1}+n_{2}\cos\theta_{2}},\qquad r_{p}=\frac{n_{2}\cos\theta_{1}-n_{1}\cos\theta_{2}}{n_{2}\cos\theta_{1}+n_{1}\cos\theta_{2}}`,
    ],
    [
      "The least it can turn light",
      String.raw`\delta_{\text{min}}=2\arcsin\left(n\sin\frac{A}{2}\right)-A`,
    ],
  ],
  lens: [
    [
      "Bending at each face (Snell)",
      String.raw`n_{1}\sin\theta_{1}=n_{2}\sin\theta_{2}`,
    ],
    [
      "Its focal length, thickness included",
      String.raw`\frac{1}{f}=\left(n-1\right)\left[\frac{1}{R_{1}}-\frac{1}{R_{2}}+\frac{\left(n-1\right)d}{nR_{1}R_{2}}\right]`,
    ],
    [
      "Where an image forms",
      String.raw`\frac{1}{f}=\frac{1}{s_{o}}+\frac{1}{s_{i}}`,
    ],
  ],
  thinlens: [
    [
      "Where an image forms",
      String.raw`\frac{1}{f}=\frac{1}{s_{o}}+\frac{1}{s_{i}}`,
    ],
    ["How large it is", String.raw`M=-\frac{s_{i}}{s_{o}}`],
  ],
  achromat: [
    [
      "The two glasses cancel each other's colours (thin ones: thickness shifts the shares a little)",
      String.raw`\frac{\phi_{1}}{V_{1}}+\frac{\phi_{2}}{V_{2}}=0,\qquad V=\frac{n_{d}-1}{n_{F}-n_{C}}`,
    ],
    ["and share the bending", String.raw`\phi_{1}+\phi_{2}=\frac{1}{f}`],
  ],
  ballens: [
    [
      "The rainbow is where the light that turns back once bunches up",
      String.raw`\cos\theta_{i}=\sqrt{\frac{n^{2}-1}{3}},\qquad \alpha=4\theta_{r}-2\theta_{i}`,
    ],
  ],
  block: [
    [
      "It moves a ray sideways",
      String.raw`\Delta=w\,\frac{\sin\left(\theta_{1}-\theta_{2}\right)}{\cos\theta_{2}}`,
    ],
  ],
  guide: [
    [
      "Past this angle nothing leaves",
      String.raw`\sin\theta_{c}=\frac{n_{2}}{n_{1}}`,
    ],
  ],
  mirror: [
    ["Turning back", String.raw`\theta_{r}=\theta_{i}`],
    [
      "Waves that meet: the difference of their paths decides",
      String.raw`I=I_{1}+I_{2}+2\sqrt{I_{1}I_{2}}\cos\left(\frac{2\pi\,\Delta L}{\lambda}\right)`,
    ],
  ],
  cmirror: [["Its focal length", String.raw`f=\frac{R}{2}`]],
  dish: [["Its shape", String.raw`y^{2}=4fx`]],
  splitter: [
    [
      "What it does to the two waves that enter it",
      String.raw`\begin{pmatrix}E_{3}\\E_{4}\end{pmatrix}=\begin{pmatrix}i\sqrt{T}&-\sqrt{R}\\-\sqrt{R}&i\sqrt{T}\end{pmatrix}\begin{pmatrix}E_{1}\\E_{2}\end{pmatrix}`,
    ],
  ],
  polariser: [["What gets through (Malus)", String.raw`I=I_{0}\cos^{2}\theta`]],
  plate: [
    [
      "How far one direction falls behind",
      String.raw`\Gamma=\frac{2\pi\,\Delta n\,d}{\lambda}`,
    ],
  ],
  pockels: [
    [
      "Between crossed polarisers",
      String.raw`I=I_{0}\sin^{2}\left(\frac{\pi V}{2V_{\pi}}\right)`,
    ],
  ],
  faraday: [["How far it turns the field", String.raw`\beta=\mathcal{V}B\ell`]],
  grating: [
    [
      "Where each order goes",
      String.raw`d\left(\sin\theta_{m}-\sin\theta_{i}\right)=m\lambda`,
    ],
  ],
  slits: [
    [
      "Many slits, far away",
      String.raw`I=I_{0}\left(\frac{\sin\beta}{\beta}\right)^{2}\left(\frac{\sin N\gamma}{N\sin\gamma}\right)^{2}`,
    ],
    [
      "with",
      String.raw`\beta=\frac{\pi a\sin\theta}{\lambda},\qquad \gamma=\frac{\pi d\sin\theta}{\lambda}`,
    ],
  ],
  soap: [
    [
      "All the echoes between its two faces, added",
      String.raw`r=\frac{r_{1}\left(1-e^{i\delta}\right)}{1-r_{1}^{2}e^{i\delta}},\qquad \delta=\frac{4\pi nd\cos\theta}{\lambda}`,
    ],
  ],
  etalon: [
    [
      "What gets through (Airy)",
      String.raw`T=\frac{1}{1+\frac{4R}{\left(1-R\right)^{2}}\sin^{2}\frac{\delta}{2}},\qquad \delta=\frac{4\pi d\cos\theta}{\lambda}`,
    ],
  ],
  laserd: [
    [
      "Light past the threshold",
      String.raw`P=\eta\left(I-I_{\text{th}}\right)`,
    ],
  ],
});
const PHOTONS = [
    "It comes in photons",
    String.raw`E=\frac{hc}{\lambda},\qquad \frac{dN}{dt}=\frac{P\lambda}{hc}`,
  ],
  GLOW = [
    "How its power is shared among the colours (Planck)",
    String.raw`B_{\lambda}=\frac{2hc^{2}}{\lambda^{5}}\frac{1}{e^{\frac{hc}{\lambda k_{B}T}}-1}`,
  ];
Object.assign(MATTER_EQS, {
  concave: MATTER_EQS.lens,
  laser: [
    [
      "Its wave",
      String.raw`\vec{E}=\vec{E}_{0}\cos\left(\frac{2\pi x}{\lambda}-\omega t\right),\qquad \omega=\frac{2\pi c}{\lambda}`,
    ],
    PHOTONS,
  ],
  sunslit: [GLOW],
  bulb: [PHOTONS, GLOW],
  collim: [PHOTONS],
  corner: [
    [
      "Two mirrors at a right angle turn any ray by half a turn",
      String.raw`\vec{k}'=-\vec{k}`,
    ],
  ],
  filter: [
    [
      "The share it lets through",
      String.raw`T=e^{-4\ln 2\left(\frac{\lambda-\lambda_{0}}{\Delta\lambda}\right)^{2}}`,
    ],
  ],
});
MATTER_EQS.piezo = MATTER_EQS.mirror;
// ---------------------------------------------------------------- into the circuit
{
  const tube = circuitEnv.photons,
    lamps = circuitEnv.light;
  circuitEnv.photons = (c) =>
    tube(c) + (c.scope ? 0 : (Optics.now.seen.get(c.id)?.n ?? 0));
  // a light-dependent resistor is about a square centimetre
  circuitEnv.light = (c) =>
    lamps(c) +
    (c.type === "ldr" && !c.scope
      ? (Optics.now.seen.get(c.id)?.W ?? 0) / 1e-4
      : 0);
}
// ---------------------------------------------------------------- examples
{
  const tell = (title, html) => (presetNote = { title, html });
  Object.assign(CIRCUIT_PRESETS, {
    "A prism splits sunlight"() {
      ckt.sun = 0;
      drawing(
        [
          ["s", "sunslit", -13, -4, { deg: 30, w: 0.03 }],
          ["p", "prism", -5, 0, { a: 1.2 }],
          ["w", "catcher", 14, -10, { h: 2, deg: -30 }],
        ],
        []
      );
      tell(
        "A prism splits sunlight",
        `Every ray goes through the real shape of the glass, with its measured refractive index for each of 36 colours.
        <ul><li>Click the prism and choose another glass: diamond bends more, crown glass spreads the colours less.</li>
        <li>Drag the round handle to turn it. There is one angle that bends the light least.</li></ul>`
      );
      return [-4, 5.2, -4.4, 1.8];
    },
    "The rainbow in one drop"() {
      ckt.sun = 0;
      drawing(
        [
          ["s", "sunslit", -14, 3.4, { w: 0.24 }],
          ["d", "ballens", 0, 0, { d: 2 }],
          ["w", "catcher", -13, -10, { h: 2.4, deg: 222 }],
        ],
        []
      );
      tell(
        "The rainbow in one drop",
        "Sunlight enters a drop, turns back once inside, and leaves about 42° from the line of the sun: red outside, violet inside. Nothing here knows that number; it comes from water's refractive index and the shape of a circle."
      );
      return [-4.4, 3.4, -3.8, 2.2];
    },
    "Red and blue miss each other's focus"() {
      ckt.sun = 0;
      const one = { R1: 2.25, R2: -2.25, h: 0.8 };
      drawing(
        [
          ["a", "laser", -14, 7, { nm: 656, w: 0.7 }],
          ["l0", "lens", -9, 7, { ...one, mat: "SF10", R1: 3.2, R2: -3.2 }],
          ["b", "sunslit", -14, -1, { w: 0.6 }],
          ["l", "lens", -9, -1, { ...one, mat: "SF10", R1: 3.2, R2: -3.2 }],
          ["b2", "sunslit", -14, -9, { w: 0.6 }],
          ["l2", "achromat", -9, -9, { f: 2.4, h: 0.8 }],
        ],
        []
      );
      tell(
        "Red and blue miss each other's focus",
        `<b>Top:</b> one colour, but the edge of the lens bends too much, so the rays do not all meet.
        <br><b>Middle:</b> white light through the same lens. Blue meets first, red last.
        <br><b>Bottom:</b> crown and flint glass cemented together. The colours meet again: this is what a camera lens does.`
      );
      return [-4, 3.6, -3.4, 2.8];
    },
    "A telescope"() {
      ckt.sun = 0;
      drawing(
        [
          ["a", "laser", -18, 0, { nm: 532, w: 0.8, deg: 0 }],
          ["o", "thinlens", -10, 0, { f: 3, h: 1.1 }],
          ["e", "thinlens", 5, 0, { f: 0.75, h: 0.8 }],
          ["w", "catcher", 14, 0, { h: 1.6 }],
        ],
        []
      );
      tell(
        "A telescope",
        `The large lens gathers the light and the small one makes it parallel again, four times narrower, so sixteen times brighter. It also turns angles four times larger: aim the laser by 1° and see how much the light behind tilts.`
      );
      return [-5, 4.4, -2.6, 2.6];
    },
    "Two slits"() {
      ckt.sun = 0;
      drawing(
        [
          ["a", "laser", -14, 0, { nm: 632.8 }],
          ["s", "slits", -8, 0, { n: 2, a: 3, d: 12 }],
          ["w", "catcher", 8, 0, { h: 3.4 }],
        ],
        []
      );
      tell(
        "Two slits",
        `The bright and dark lines are where light from the two slits arrives in step or out of step.
        <ul><li>Set the number of slits to 1: the lines go and the wide hump stays. Set it to 8: they sharpen into a grating's.</li>
        <li>Change the laser's colour: blue lines are closer together.</li></ul>`
      );
      return [-4.2, 3.6, -2.6, 2.6];
    },
    "An interferometer that a circuit moves"() {
      ckt.sun = 0;
      drawing(
        [
          ["a", "laser", -12, 0, { nm: 632.8 }],
          ["b", "splitter", 0, 0, { deg: -45 }],
          ["u", "mirror", 0, 8, { deg: 90 }],
          ["m", "piezo", 8, 0, { k: 50 }],
          ["g", "ac", 15, 0, { eps: 8, f: 0.25 }, { r: 1 }],
          ["j1", "label", 15, 4],
          ["j2", "label", 15, -4],
          ["j3", "label", 10, 4],
          ["j4", "label", 10, -4],
          ["d", "photodiode", 0, -8, {}, {}],
          ["r", "resistor", 5, -11, { R: 300 }],
          ["v", "voltmeter", 5, -14],
          ["k1", "label", -4, -8],
          ["k2", "label", -4, -11],
          ["k3", "label", 9, -8],
          ["k4", "label", 9, -11],
          ["k5", "label", -4, -14],
          ["k6", "label", 9, -14],
        ],
        [
          ["g.0", "j2"],
          ["g.1", "j1"],
          ["j1", "j3"],
          ["j2", "j4"],
          ["j3", "m.1"],
          ["j4", "m.0"],
          ["d.0", "k1"],
          ["k1", "k2"],
          ["k2", "r.0"],
          ["d.1", "k3"],
          ["k3", "k4"],
          ["k4", "r.1"],
          ["k2", "k5"],
          ["k5", "v.0"],
          ["k4", "k6"],
          ["k6", "v.1"],
        ]
      );
      tell(
        "An interferometer that a circuit moves",
        `One laser beam is split in two and joined again. The crystal moves one mirror by a few hundred nanometres, less than a wave of light, and the light on the photodiode goes from full to dark. This is how gravitational waves are measured.
        <ul><li>Click the voltmeter and watch it swing.</li><li>Click the upper mirror and push it back by 158 nm, a quarter of a wave: where it was bright it is now dark.</li></ul>`
      );
      return [-4.2, 4.8, -4.2, 3];
    },
    "Reading hydrogen's light"() {
      ckt.sun = 0;
      drawing(
        [
          ["b", "battery", -14, 6, { eps: 30, r: 1 }],
          ["t", "gastube", -14, 0],
          ["j1", "label", -18, 6],
          ["j2", "label", -10, 6],
          ["j3", "label", -18, 0],
          ["j4", "label", -10, 0],
          ["c", "collim", -7, -3, {}],
          ["g", "grating", -1, -3, { lines: 600 }],
          ["l", "thinlens", 1, -3, { f: 2, h: 3 }],
          ["w", "catcher", 9, -3, { h: 4 }],
        ],
        [
          ["b.0", "j1"],
          ["j1", "j3"],
          ["j3", "t.0"],
          ["b.1", "j2"],
          ["j2", "j4"],
          ["j4", "t.1"],
        ]
      );
      whenLevels((L) => {
        const A = L.atom;
        A.clear();
        for (let i = 0; i < 6; i++) A.place("H", (i - 2.5) * 8e-10, 0);
      });
      tell(
        "Reading hydrogen's light",
        `The battery drives electrons through the tube, where they hit the atoms on the <b>Atoms</b> level. The grating sorts the light they give: red 656 nm, blue-green 486 nm, violet 434 nm.
        <ul><li>Go to the atoms, take the hydrogen away and put in helium ions: other lines appear here.</li></ul>`
      );
      return [-5.2, 4.4, -3.4, 2.6];
    },
    "A shutter made of voltage"() {
      ckt.sun = 0;
      drawing(
        [
          ["a", "laser", -14, 0, { nm: 532 }],
          ["p", "polariser", -8, 0, { ax: 0 }],
          ["k", "pockels", -2, 0, {}],
          ["q", "polariser", 4, 0, { ax: 90 }],
          ["d", "photodiode", 10, 0, {}, { r: 1 }],
          ["g", "ac", -2, 8, { eps: 100, f: 0.2 }],
          ["j1", "label", -7, 8],
          ["j2", "label", 3, 8],
          ["j3", "label", -2, 5],
          ["j4", "label", 3, -5],
          ["j5", "label", -2, -5],
          ["j6", "label", -7, 5],
          ["r", "resistor", 15, 0, { R: 300 }, { r: 1 }],
          ["n1", "label", 10, 4],
          ["n2", "label", 15, 4],
          ["n3", "label", 10, -4],
          ["n4", "label", 15, -4],
        ],
        [
          ["g.0", "j1"],
          ["j1", "j6"],
          ["j6", "j3"],
          ["j3", "k.1"],
          ["g.1", "j2"],
          ["j2", "j4"],
          ["j4", "j5"],
          ["j5", "k.0"],
          ["d.1", "n1"],
          ["n1", "n2"],
          ["n2", "r.1"],
          ["d.0", "n3"],
          ["n3", "n4"],
          ["n4", "r.0"],
        ]
      );
      tell(
        "A shutter made of voltage",
        "Two polarisers at right angles stop all light. The crystal between them turns the light's electric field by as much as the voltage tells it, and the light comes through. This is how data gets into an optical fibre."
      );
      return [-4.2, 4.8, -2.4, 3];
    },
    "A pendulum cuts a beam"() {
      ckt.sun = 0;
      const a = addPart("anchor", { props: { x: 0, y: 3.2 } }),
        b = addPart("rod", { parent: a.id, props: { l: 1.7, m: 1 } });
      state[`${b.id}:th`] = { q: 0.6, w: 0 };
      drawing(
        [
          ["l", "laser", -10, 6, { nm: 650 }],
          ["d", "photodiode", 9, 6, { cells: 8 }, { r: 3 }],
          ["r", "resistor", 13, 6, { R: 20000 }, { r: 3 }],
          ["q", "nmos", 17, 8],
          ["n1", "label", 9, 8],
          ["n2", "label", 13, 8],
          ["e", "ground", 13, 2],
          ["e1", "ground", 9, 2],
          ["e2", "ground", 17, 2],
          ["m", "lamp", 17, 14, { P: 6, V: 12 }, { r: 1 }],
          ["b", "battery", 23, 14, { eps: 12 }, { r: 3 }],
          ["n3", "label", 23, 18],
          ["n4", "label", 17, 18],
          ["e3", "ground", 23, 2],
        ],
        [
          ["d.0", "n1"],
          ["n1", "n2"],
          ["n2", "r.0"],
          ["n2", "q.0"],
          ["d.1", "e1"],
          ["r.1", "e"],
          ["q.2", "e2"],
          ["q.1", "m.0"],
          ["m.1", "n4"],
          ["n4", "n3"],
          ["n3", "b.0"],
          ["b.1", "e3"],
        ]
      );
      tell(
        "A pendulum cuts a beam",
        "The laser keeps the photodiode's voltage up, which keeps the transistor open and the lamp lit. Each time the bob crosses the beam, the lamp goes out: a clock that counts swings, as in a physics lab."
      );
      return [-3.4, 6.8, -0.2, 5];
    },
    "Light bent by glass alone"() {
      ckt.sun = 0;
      drawing(
        [
          ["a", "laser", -14, -3, { nm: 532, deg: 0 }],
          ["g", "guide", 0, 0, { R: 1.5, w: 0.2 }],
          ["b", "laser", -14, 14, { nm: 650, deg: -32 }],
          ["k", "block", -5, 9, { w: 1.6, h: 0.5 }],
        ],
        []
      );
      tell(
        "Light bent by glass alone",
        "Inside glass, light that meets the wall at more than 41° from straight on cannot leave. So it follows the bend. The red ray shows a flat plate: it goes in and comes out in the same direction, only shifted, and each face sends a little back."
      );
      return [-4.4, 4.4, -2.2, 4.4];
    },
  });
}
