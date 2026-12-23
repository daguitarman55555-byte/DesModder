/*
 * What rides on a cart, and a cart on springs in its bowl, drawn the way Rafael's exam sheet draws
 * them: hollow beams, coils, dampers, hatched shelves, spoked wheels, a motor one can see into.
 * Each piece is drawn from its own numbers, so the exam's cart is made of the same pieces as
 * anything dropped from the shelf, and everything here only reads the state.
 *
 * What is drawn is what is in the equations. A mass that slides along x is held by a spring and a
 * damper on its left or right, one that also moves along y by more of them underneath. Where
 * things could touch there is room between them: check-clear.mjs measures it.
 *
 * It paints on the overlay canvas: as Desmos rows the parts of one cart took 60 ms a frame.
 * Pens take widths in the sheet's own pixels, 84 to the metre.
 */
const EX_INK = "#1a1a1a",
  EX_BEAM = "#dcdcdc",
  EX_BODY = "#9d9d9d",
  EX_PALE = "#c9c9c9",
  EX_PINK = "#d53f8c",
  PX = 84;
let groundCache = null;
const labelSprites = new Map();
document.fonts?.addEventListener("loadingdone", () => labelSprites.clear());

const Rig = (() => {
  const FRAME = 11 / PX, // how thick the beams are that things are made of
    HULL = 15 / PX,
    ROTOR = 60 / PX; // the sheet's rotor: a motor is drawn as large as its own is
  const G9 = () => (typeof g === "number" ? g : 9.81);
  const isTank = (p) => p.type === "slider" && p.props.level !== undefined;
  const motorIn = (p) =>
    parts.find((o) => o.type === "motor" && o.parent === p.id);
  /** has this motor a rotor of its own, it is as large as that */
  const motorSize = (p) =>
    turnsAlone(p) ? Math.max(0.3, Math.min(2.5, p.props.rr / ROTOR)) : 1;
  /** half the width and half the height of a sliding mass; a motor's housing has room for it */
  function half(p) {
    const s = 0.22 + 0.08 * Math.sqrt(p.props.m),
      bw = p.props.bw ?? s,
      bh = p.props.bh ?? bw * 0.75,
      mo = motorIn(p),
      k = mo ? motorSize(mo) : 0;
    return [Math.max(bw, 1.7 * k), Math.max(bh, 1.36 * k)];
  }
  // ---------------------------------------------------------------- which pieces are drawn here
  const sprung = (p) => p.type === "cart" && p.props.Rb > 0 && p.props.ka > 0;
  const rides = (p) => {
    const h = p.type === "slider" && byId(p.parent);
    return !!h && h.type === "cart" && !h.props.channel;
  };
  const magnetOf = (p) =>
    parts.find(
      (o) => o.type === "magnet" && (o.parent === p.id || o.other === p.id)
    );
  function owns(p) {
    const on = byId(p.parent);
    switch (p.type) {
      case "cart":
        return sprung(p);
      case "slider":
        return rides(p);
      case "motor":
      case "link":
      case "gearbox":
        return !!on && rides(on);
      case "elastic":
        return !p.props.R && !!magnetOf(p);
      case "magnet":
        return true;
    }
    return false;
  }
  /** the circuit of a motor on a mass is seen from near by, or when it is chosen */
  const near = () => Math.max(0, Math.min(1, (mapper().scale - 66) / 8));

  // ---------------------------------------------------------------- where things are held
  const sagOf = ({ props: { dir, k, ky, m } }) => {
    const s = dir === 2 ? ky : dir === 1 ? k : 0;
    return s > 0 ? (m * G9()) / s : 0;
  };
  const restOf = (p) => (p.props.oy ?? 0) - sagOf(p);
  /**
   * What holds a sliding mass, in the frame of its cart: {x} to the left or right, {y} underneath.
   * `post` stands on the cart's floor or hangs from its roof when the wall is far away.
   */
  function mounts(p) {
    const { w: W, h: H } = byId(p.parent).props,
      { k, ky, dir, ox } = p.props,
      [bw, bh] = half(p),
      y = restOf(p),
      wx = W / 2 - HULL / 2,
      wy = H / 2 - HULL / 2,
      out = {};
    if (dir !== 1 && k > 0) {
      const hx = p.props.hx,
        s = hx === undefined ? (ox < 0 ? -1 : 1) : -Math.sign(hx),
        room = wx - s * ox - bw,
        // no floor to stand on where the body is cut away
        cut = sprung(byId(p.parent)) && s * ox + bw + 1.05 > W / 2 - W * 0.1;
      out.x =
        room > 0.45 && room < 1.7
          ? { s, at: s * wx, y }
          : { s, at: ox + s * (bw + 1.05), y, post: y > 0 || cut ? wy : -wy };
    }
    if ((dir === 1 && k > 0) || (dir === 2 && ky > 0)) {
      const room = y - bh + wy;
      out.y = room > 0.35 ? { at: -wy } : { at: y - bh - 0.7, shelf: true };
    }
    return out;
  }
  /** the shelf a free mass runs on, or under when something hangs from it: [y of its near face, side] */
  function rail(p) {
    if (p.props.dir) return null;
    const s = parts.some((o) => isBob(o) && o.parent === p.id) ? 1 : -1;
    return { s, y: (p.props.oy ?? 0) + s * (half(p)[1] + 0.14) };
  }
  const RAIL = 7 / PX;
  const gearsUp = (gb) => FRAME / 2 + gb.props.r2 + 0.13; // clear of what carries them
  /** where a link takes hold of each of its two masses, in their own frames, and by what arm */
  function linkEnds(p) {
    const A = byId(p.parent),
      B = byId(p.other),
      [l, r] = (A.props.ox ?? 0) < (B.props.ox ?? 0) ? [A, B] : [B, A],
      [lw, lh] = half(l),
      [rw, rh] = half(r),
      yl = restOf(l),
      yr = restOf(r),
      // level, at the middle of the lower one, or as high as the smaller
      y = lh < rh ? yl : yr,
      end = (s, w, h, y0) => {
        const inside = Math.abs(y - y0) < h - 0.06;
        return inside
          ? {
              path: [
                [s * w, y - y0],
                [s * (w + 0.18), y - y0],
              ],
            }
          : {
              path: [
                [s * w, Math.sign(y - y0) * (h - 0.35)],
                [s * (w + 0.42), Math.sign(y - y0) * (h - 0.35)],
                [s * (w + 0.42), y - y0],
                [s * (w + 0.75), y - y0],
              ],
            };
      };
    return { l, r, a: end(1, lw, lh, yl), z: end(-1, rw, rh, yr) };
  }
  /** the box of a motor's circuit: its middle in the cart's frame, and its scale */
  function supply(mo) {
    const box = byId(mo.parent),
      cart = byId(box.parent),
      [bw, bh] = half(box),
      k = motorSize(mo),
      roof = cart.props.h / 2 - HULL / 2,
      top = restOf(box) + bh,
      z = Math.min(k, (roof - top - 0.16) / 1.14);
    // in under the roof if there is room, else on top of the housing
    return z > 0.3 * k
      ? {
          z,
          x: Math.max(
            -cart.props.w / 2 + HULL + 2.02 * z,
            box.props.ox + bw - 0.05 - 2.02 * z
          ),
          y: roof - 0.03 - 0.57 * z,
        }
      : { z: k * 0.8, x: box.props.ox, y: top + 0.12 + 0.46 * k };
  }
  /** the corners of a cart's body: cut away below so that it clears the bowl */
  function hullOf({ props: { w, h } }) {
    const a = w / 2,
      b = h / 2,
      cx = w * 0.093,
      cy = h * 0.21;
    return [
      [-a, b],
      [a, b],
      [a, -b + cy],
      [a - cx, -b],
      [-a + cx, -b],
      [-a, -b + cy],
    ];
  }

  // ================================================================ painting
  function draw(m, dtSim) {
    const mine = parts.filter(owns);
    if (!mine.length) return;
    const c = octx,
      S = m.scale,
      u = (n) => (n * S) / PX,
      of = (type) => mine.filter((p) => p.type === type),
      val = (p, s) => q[coordIndex(p.id, s)] ?? 0,
      rate = (p, s) => w[coordIndex(p.id, s)] ?? 0,
      num = (p) => sys.number.get(p.id) ?? "";
    const tint = (p, col = EX_INK) =>
      selected === p.id || group.has(p.id) ? EX_PINK : col;
    const chosen = (...ps) =>
        ps.some((p) => p && (selected === p.id || group.has(p.id))),
      close = near(),
      faded = (a, f) => {
        if (a <= 0.01) return;
        c.save();
        c.globalAlpha = a;
        f();
        c.restore();
      };
    // a body's own frame, in metres
    const frame = (id) => {
      const [x, y] = posOf(id),
        a = chiOf(id),
        co = Math.cos(a),
        si = Math.sin(a);
      return (lx, ly) => m.px(x + co * lx - si * ly, y + si * lx + co * ly);
    };
    // ---- pens
    const path = (P, close) => {
      c.beginPath();
      P.forEach((a, i) => (i ? c.lineTo(a[0], a[1]) : c.moveTo(a[0], a[1])));
      if (close) c.closePath();
    };
    const line = (P, wd = 1.5, col = EX_INK, dash) => {
      path(P);
      c.lineWidth = u(wd);
      c.strokeStyle = col;
      if (dash) c.setLineDash(dash.map(u));
      c.stroke();
      if (dash) c.setLineDash([]);
    };
    const shape = (P, fillCol, col = EX_INK, wd = 2) => {
      path(P, true);
      if (fillCol) {
        c.fillStyle = fillCol;
        c.fill();
      }
      if (wd) {
        c.lineWidth = u(wd);
        c.strokeStyle = col;
        c.stroke();
      }
    };
    // a hollow bar: ink, then a paler and thinner stroke down its middle
    const beam = (P, wd = 12, col = EX_INK, close = false, inner = EX_BEAM) => {
      c.lineJoin = "miter";
      path(P, close);
      c.lineWidth = u(wd);
      c.strokeStyle = col;
      c.stroke();
      c.lineWidth = u(wd - 4);
      c.strokeStyle = inner;
      c.stroke();
      c.lineJoin = "round";
    };
    const disk = (p, r, fillCol, col = EX_INK, wd = 2) => {
      c.beginPath();
      c.arc(p[0], p[1], u(r), 0, 2 * Math.PI);
      if (fillCol) {
        c.fillStyle = fillCol;
        c.fill();
      }
      if (wd) {
        c.lineWidth = u(wd);
        c.strokeStyle = col;
        c.stroke();
      }
    };
    const head = (a, b, col, size = 9) => {
      const g = Math.atan2(b[1] - a[1], b[0] - a[0]),
        s = u(size);
      c.fillStyle = col;
      path(
        [
          b,
          [b[0] - s * Math.cos(g - 0.4), b[1] - s * Math.sin(g - 0.4)],
          [b[0] - s * Math.cos(g + 0.4), b[1] - s * Math.sin(g + 0.4)],
        ],
        true
      );
      c.fill();
    };
    const arrowTo = (a, b, col = EX_INK, wd = 1.8, dash, size) => {
      line([a, b], wd, col, dash);
      if (Math.hypot(b[0] - a[0], b[1] - a[1]) > 2) head(a, b, col, size);
    };
    /** an arc with a head at its end; angles as the screen measures them */
    const turnArrow = (p, r, a0, a1, col = EX_INK, wd = 1.8) => {
      const P = [];
      for (let i = 0; i <= 14; i++) {
        const a = a0 + ((a1 - a0) * i) / 14;
        P.push([p[0] + u(r) * Math.cos(a), p[1] + u(r) * Math.sin(a)]);
      }
      line(P, wd, col);
      head(P[11], P[14], col);
    };
    /** a coil from a to b; `turn` rolls it about its own axis */
    const spring = (a, b, loops = 6, r = 10, col = EX_INK, turn = 0) => {
      const dx = b[0] - a[0],
        dy = b[1] - a[1],
        L = Math.hypot(dx, dy) || 1e-6,
        ux = dx / L,
        uy = dy / L,
        rr = u(r),
        n = loops * 14;
      c.beginPath();
      c.moveTo(a[0], a[1]);
      for (let i = 0; i <= n; i++) {
        const s = i / n,
          ph = 2 * Math.PI * loops * s + turn;
        const env = Math.min(1, 8 * s, 8 * (1 - s));
        const al = L * s + env * rr * 0.45 * Math.sin(ph),
          la = env * rr * Math.cos(ph);
        c.lineTo(a[0] + ux * al - uy * la, a[1] + uy * al + ux * la);
      }
      c.lineTo(b[0], b[1]);
      c.lineWidth = u(2);
      c.strokeStyle = col;
      c.stroke();
    };
    const damper = (a, b, col = EX_INK) => {
      const at = (s, l) => {
        const dx = b[0] - a[0],
          dy = b[1] - a[1],
          L = Math.hypot(dx, dy) || 1e-6;
        return [
          a[0] + dx * s - (dy / L) * u(l),
          a[1] + dy * s + (dx / L) * u(l),
        ];
      };
      line([a, at(0.5, 0)], 2, col);
      line([at(0.5, -8), at(0.5, 8)], 2.4, col);
      line([at(0.32, -12), at(0.68, -12), at(0.68, 12), at(0.32, 12)], 2, col);
      line([at(0.68, 0), b], 2, col);
    };
    const shelf = (f, x0, x1, y, h = 12) => {
      shape([f(x0, y), f(x1, y), f(x1, y + h), f(x0, y + h)], "#fff");
      c.beginPath();
      for (let x = x0 + 4; x < x1; x += 11) {
        const a = f(x, y + h),
          b = f(Math.min(x + 9, x1), y);
        c.moveTo(a[0], a[1]);
        c.lineTo(b[0], b[1]);
      }
      c.lineWidth = u(1.2);
      c.strokeStyle = EX_INK;
      c.stroke();
    };
    /** "k_mc" → k with a subscript; sizes in the drawing's pixels */
    let tilt = 0, // labels on a cart lean with it, so none collide
      halo = null;
    const text = (s, p, size = 23, align = "center", col = EX_INK, roman) => {
      if (!layers.labels) return;
      if (tilt || halo) {
        if (u(size) < 4.5) return;
        const S = labelSprite(s, size, align, col, roman, halo);
        c.save();
        c.translate(p[0], p[1]);
        c.rotate(-tilt);
        c.drawImage(S.cv, -S.x, -S.y, S.w, S.h);
        c.restore();
      } else write(s, p, size, align, col, roman);
    };
    /** a label drawn once and kept: letters at a new angle each frame are slow */
    const labelSprite = (s, size, align, col, roman, glow) => {
      const res = 2 * (devicePixelRatio || 1),
        key = [s, u(size).toFixed(2), align, col, roman, glow, res].join("|");
      let S = labelSprites.get(key);
      if (S) return S;
      if (labelSprites.size > 600) labelSprites.clear(); // numbers that change
      const cv = document.createElement("canvas"),
        g = cv.getContext("2d"),
        px = u(size),
        pad = px * 0.7 + u(5);
      const half = s.length * px * 0.75 + pad; // never narrower than the text
      const x = align === "center" ? half : align === "right" ? 2 * half : pad;
      S = { cv, x, y: px + pad, w: 2 * half + pad, h: 2 * (px + pad) };
      cv.width = Math.ceil(S.w * res);
      cv.height = Math.ceil(S.h * res);
      S.w = cv.width / res;
      S.h = cv.height / res;
      g.scale(res, res);
      g.textBaseline = c.textBaseline;
      if (glow) {
        g.lineJoin = "round";
        g.strokeStyle = glow;
        g.lineWidth = u(5);
        write(s, [x, S.y], size, align, col, roman, true, g);
      }
      write(s, [x, S.y], size, align, col, roman, false, g);
      labelSprites.set(key, S);
      return S;
    };
    const write = (s, p, size, align, col, roman, outline, c = octx) => {
      const [main, sb] = String(s).split("_");
      const px = u(size);
      if (px < 4.5) return;
      const F = (z) =>
        `${roman === "bold" ? "bold " : roman ? "" : "italic "}${z}px "STIX Two Text","Cambria Math",Cambria,"Times New Roman",serif`;
      c.font = F(px);
      const w1 = c.measureText(main).width;
      let w2 = 0;
      if (sb) {
        c.font = F(px * 0.66);
        w2 = c.measureText(sb).width;
      }
      const x0 =
        align === "center"
          ? p[0] - (w1 + w2) / 2
          : align === "right"
            ? p[0] - w1 - w2
            : p[0];
      c.fillStyle = col;
      const put = (t, x, y) =>
        outline ? c.strokeText(t, x, y) : c.fillText(t, x, y);
      if (sb) put(sb, x0 + w1, p[1] + px * 0.52);
      c.font = F(px);
      put(main, x0, p[1] + px * 0.32);
    };

    c.save();
    c.lineCap = "butt";
    c.lineJoin = "round";
    c.textAlign = "left";
    c.textBaseline = "alphabetic";
    const bolt = (p) => {
      const s = Math.max(0.5, Math.min(1.5, u(1.1)));
      faded(close, () => Joints.fasten(c, p, "bolt", 1, s));
    };
    const along = (a, b, d) => {
      const L = Math.hypot(b[0] - a[0], b[1] - a[1]) || 1;
      return [a[0] + ((b[0] - a[0]) * d) / L, a[1] + ((b[1] - a[1]) * d) / L];
    };
    const beside = (a, b, s, d) => {
      const L = Math.hypot(b[0] - a[0], b[1] - a[1]) || 1;
      return [
        a[0] + (b[0] - a[0]) * s - ((b[1] - a[1]) / L) * u(d),
        a[1] + (b[1] - a[1]) * s + ((b[0] - a[0]) / L) * u(d),
      ];
    };
    /** a coil between two bodies; a long way is mostly a bar at each end, as on the sheet */
    const pull = (a, b, col, r = 11) => {
      const L = Math.hypot(b[0] - a[0], b[1] - a[1]),
        most = 1.75 * S,
        e = Math.max(0, (L - most) / 2);
      if (e > 2) {
        beam([a, along(a, b, e)], 8, col);
        beam([along(b, a, e), b], 8, col);
      }
      const loops = Math.max(
        3,
        Math.min(8, Math.round(Math.min(L, most) / S / 0.2))
      );
      spring(
        e > 2 ? along(a, b, e) : a,
        e > 2 ? along(b, a, e) : b,
        loops,
        r,
        col
      );
    };

    // ---- carts on springs, in their bowls
    for (const cart of of("cart")) {
      const { cx, cy, Rb, rw, wb, h } = cart.props,
        phi = val(cart, "phi"),
        chi = chiOf(cart.id),
        n = num(cart),
        ink = tint(cart),
        A = posOf(`${cart.id}:axle`),
        Wf = (x, y) =>
          m.px(
            A[0] + x * Math.cos(phi) - y * Math.sin(phi),
            A[1] + x * Math.sin(phi) + y * Math.cos(phi)
          ),
        C = frame(cart.id),
        World = (x, y) => m.px(x, y),
        hd = wb / 2,
        roll = (-(Rb - rw) / rw) * phi; // rolling without slipping
      drawGround(m, cart, u);
      drawPool(m, cart);
      {
        const arc = [];
        for (let i = 0; i <= 80; i++) {
          const a = -1.42 + (2.84 * i) / 80;
          arc.push(
            World(
              cx + (Rb + 0.09) * Math.sin(a),
              cy - (Rb + 0.09) * Math.cos(a)
            )
          );
        }
        beam(arc, 15, ink, false, EX_PALE);
      }
      // O, φ and R
      if (document.getElementById("angles").checked) {
        const O = World(cx, cy),
          // the angle is marked above the roof
          up = Math.hypot(
            ...[0, 1].map((i) => posOf(cart.id)[i] - [cx, cy][i])
          ),
          ray = Math.max(0.5, Math.min(1.95, up - h / 2 - 0.35));
        line([O, World(cx, cy - ray)], 1.6, EX_INK, [7, 5]);
        arrowTo(
          O,
          World(cx + ray * Math.sin(phi), cy - ray * Math.cos(phi)),
          EX_INK,
          1.6,
          [7, 5]
        );
        arrowTo(
          O,
          World(cx + Rb * Math.sin(1.34), cy - Rb * Math.cos(1.34)),
          EX_INK,
          1.6,
          [7, 5]
        );
        text("R_bowl", World(cx + 2.7, cy - 0.22), 27);
        disk(O, 6, EX_INK);
        text("O", World(cx + 0.3, cy + 0.2), 26);
        const P = [];
        for (let i = 0; i <= 20; i++)
          P.push(
            World(
              cx + ray * 0.8 * Math.sin((phi * i) / 20),
              cy - ray * 0.8 * Math.cos((phi * i) / 20)
            )
          );
        line(P, 1.8);
        if (Math.abs(phi) > 0.06) head(P[14], P[20], EX_INK);
        text(
          `φ = ${((phi * 180) / Math.PI).toFixed(1).replace("-", "−")}°`,
          World(cx + (phi < 0 ? 0.4 : -0.4), cy - ray * 0.62),
          24,
          phi < 0 ? "left" : "right"
        );
      }
      // the shaft between the wheels, and the frame that carries it and the springs
      const fy = 0.44,
        gb = of("gearbox").find((p) => byId(byId(p.parent).parent) === cart),
        n12 = gb ? gb.props.r1 / gb.props.r2 : 0,
        ga = gb ? val(gb, "ga") : 0,
        inkG = gb ? tint(gb) : ink,
        x0 = -hd + rw,
        dx = 1.3;
      beam(
        [Wf(x0 + 0.12, fy), Wf(hd - rw - 0.12, fy)],
        11,
        ink,
        false,
        EX_PALE
      );
      if (gb) {
        beam([Wf(x0 - 0.1, 0), Wf(dx - 1.1, 0)], 8, inkG);
        spring(Wf(dx - 1.1, 0), Wf(dx - 0.64, 0), 5, 12, inkG, n12 * ga);
        beam([Wf(dx + 0.64, 0), Wf(hd - rw + 0.1, 0)], 8, inkG);
        // a stripe on the shaft shows it turning
        for (const [a, b, turn] of [
          [x0 + 0.5, dx - 1.15, n12 * ga],
          [dx + 0.7, dx + 1.4, -roll],
        ]) {
          const y = 0.03 * Math.sin(turn);
          if (Math.cos(turn) > 0) line([Wf(a, y), Wf(b, y)], 1.6, "#555");
        }
        shape(
          [
            Wf(dx - 0.64, fy - FRAME / 2),
            Wf(dx + 0.64, fy - FRAME / 2),
            Wf(dx + 0.64, -0.34),
            Wf(dx - 0.64, -0.34),
          ],
          "#e9e9e9",
          inkG,
          2.4
        );
        tilt = phi;
        text("Differential", Wf(dx, 0.02), 18, "center", inkG, true);
        text(`k_d${num(gb)}`, Wf(dx - 0.88, -0.36), 21);
      } else beam([Wf(x0 - 0.1, 0), Wf(hd - rw + 0.1, 0)], 8, ink);
      // a bearing on each end of the frame holds the shaft
      for (const s of [-1, 1]) {
        const x = s * (hd - rw - 0.42);
        shape(
          [
            Wf(x - 0.15, fy - FRAME / 2),
            Wf(x + 0.15, fy - FRAME / 2),
            Wf(x + 0.15, -0.16),
            Wf(x - 0.15, -0.16),
          ],
          EX_BODY,
          ink,
          2
        );
        bolt(Wf(x, 0.2));
      }
      // the wheels
      for (const s of [-1, 1]) {
        const p = Wf(s * hd, 0),
          k = rw / 0.77;
        disk(p, rw * PX - 1.7, "#cfcfcf", ink, 3.4);
        disk(p, rw * PX * 0.86, "#d9d9d9", "#777", 1);
        const a = -(roll + phi); // screen angles run clockwise
        for (let j = 0; j < 3; j++) {
          const f = a + (j * 2 * Math.PI) / 3 + 0.9,
            at = (r, f) => [
              p[0] + u(r * k) * Math.cos(f),
              p[1] + u(r * k) * Math.sin(f),
            ];
          line([p, at(54, f)], 1.6, "#8a8a8a");
          disk(at(38, f + 1.05), 6 * k, "#c3c3c3", "#8a8a8a", 1.2);
        }
        // the radius is a dimension, so it stays put while the spokes turn
        arrowTo(p, [p[0] + u(46 * k), p[1] + u(45 * k)], EX_INK, 2);
        disk(p, 6 * k, EX_INK);
        halo = "rgba(217,217,217,.9)";
        tilt = phi;
        text(`r_w${n}`, [p[0] + u(34), p[1] + u(13)], 20);
        halo = null;
        const v = rate(cart, "phi"),
          sp = Math.min(1.5, Math.abs(v) * 3.4);
        if (sp > 0.08) {
          const d = v > 0 ? -1 : 1;
          turnArrow(
            p,
            44 * k,
            -Math.PI / 2 - d * sp * 0.6,
            -Math.PI / 2 + d * sp * 0.6
          );
        }
      }
      // the body
      tilt = chi;
      const hull = hullOf(cart).map((p) => C(...p));
      shape(hull, "#fdfdfc", ink, 0);
      beam(hull, 15, ink, true);
      text(`M_${n}`, C(-cart.props.w / 2 - 0.42, 0.6), 32, "center", ink);
      // two springs and two dampers carry it
      for (const s of [-1, 1])
        for (const [i, d] of [1.28, 1.9].entries()) {
          const x = s * (hd - d),
            a = C(x, -h / 2 - HULL / 2),
            b = Wf(x, fy + FRAME / 2);
          if (i) spring(a, b, 5, 9, ink);
          else if (cart.props.ba) damper(a, b, ink);
          else continue;
          text(
            `${i ? "k" : "b"}_a${n}`,
            beside(a, b, 0.5, s * (i ? 28 : -30)),
            20
          );
        }
    }

    // ---- shelves, rails, posts and what stands on them
    const shelfOn = (C, xa, xb, y, h) => {
      shape([C(xa, y), C(xb, y), C(xb, y + h), C(xa, y + h)], "#fff");
      c.beginPath();
      for (let x = xa + 0.05; x < xb - 0.02; x += 0.13) {
        c.moveTo(...C(x, y));
        c.lineTo(...C(Math.min(x + 0.107, xb), y + h));
      }
      c.lineWidth = u(1.2);
      c.strokeStyle = EX_INK;
      c.stroke();
      for (const x of [xa + 0.1, xb - 0.1]) bolt(C(x, y + h / 2));
    };
    const sliders = of("slider"),
      F = new Map(sliders.map((p) => [p.id, frame(p.id)]));
    for (const p of sliders) {
      const C = frame(p.parent),
        B = F.get(p.id),
        ink = tint(p),
        n = num(p),
        [bw, bh] = half(p),
        { dir, ox, c: cx, cy } = p.props,
        M = mounts(p),
        R = rail(p);
      tilt = chiOf(p.parent);
      if (R)
        shelfOn(
          C,
          ox - bw - 0.45,
          ox + bw + 0.45,
          R.s > 0 ? R.y : R.y - RAIL,
          RAIL
        );
      if (M.x) {
        const { s, at, y, post } = M.x,
          gap = !cx ? 0 : bh < 0.3 ? 0.1 : Math.min(0.3, bh * 0.55),
          low = bh < 0.3 ? 0.32 : gap,
          edge = bh < 0.3 ? bw + 0.16 : bw,
          x = post === undefined ? at : at - s * (FRAME / 2);
        if (post !== undefined)
          beam(
            [
              C(at, post),
              C(at, y - Math.sign(post) * ((post > 0 ? low : gap) + 0.12)),
            ],
            11,
            ink
          );
        if (edge > bw && cx) {
          beam([B(s * bw, 0), B(s * edge, 0)], 8, ink);
          beam([B(s * edge, gap + 0.07), B(s * edge, -low - 0.07)], 8, ink);
        }
        const a = B(s * (cx ? edge : bw), gap),
          b = C(x, y + gap);
        pull(a, b, ink, 10);
        if (post > 0) text(`k_${n}`, C(at + s * 0.32, y + gap - 0.05), 22);
        else text(`k_${n}`, beside(a, b, 0.5, -26 * s), 22);
        if (cx) {
          const a = B(s * edge, -low),
            b = C(x, y - low);
          damper(a, b, ink);
          text(`c_${n}`, beside(a, b, 0.5, 28 * s), 22);
        }
      }
      if (M.y) {
        const two = bw > 0.8,
          damped = dir === 1 ? cx : cy,
          name = dir === 1 ? "" : "y",
          base = M.y.at;
        if (M.y.shelf) shelfOn(C, ox - bw, ox + bw, base - RAIL, RAIL);
        // a wide one stands on two springs, each half as stiff, with the damper between them
        const wide = parts.some(
          (o) => o.type === "gearbox" && o.parent === p.id
        )
          ? 0.84
          : 0.62;
        for (const x of two
          ? [-wide * bw, wide * bw]
          : [damped ? -0.4 * bw : 0]) {
          const a = B(x, -bh),
            b = C(ox + x, base);
          spring(
            a,
            b,
            Math.max(4, Math.min(7, Math.round((restOf(p) - bh - base) / 0.2))),
            10,
            ink
          );
          text(
            `${two ? "½" : ""}k_${name}${n}`,
            beside(a, b, 0.5, x < 0 ? 38 : -38),
            21
          );
        }
        if (damped) {
          const x = two ? 0 : 0.4 * bw,
            a = B(x, -bh),
            b = C(ox + x, base);
          damper(a, b, ink);
          text(`c_${name}${n}`, beside(a, b, 0.5, wide > 0.8 ? 34 : -34), 21);
        }
      }
    }
    // ---- springs from one mass to another
    for (const p of of("link")) {
      const { l, r, a, z } = linkEnds(p),
        ink = tint(p),
        L = F.get(l.id),
        Z = F.get(r.id);
      tilt = chiOf(l.parent);
      for (const [f, e, who] of [
        [L, a, l],
        [Z, z, r],
      ])
        beam(
          e.path.map((k) => f(...k)),
          e.path.length > 2 ? 11 : 8,
          tint(who)
        );
      const A = L(...a.path.at(-1)),
        B = Z(...z.path.at(-1));
      pull(A, B, ink, 11);
      // under it where the roof is near
      const high =
        restOf(l) + a.path.at(-1)[1] > byId(l.parent).props.h / 2 - 0.8;
      text(`k_${num(p)}`, beside(A, B, high ? 0.8 : 0.5, high ? 26 : -30), 24);
    }

    // ---- the bodies themselves
    for (const p of sliders) {
      const B = F.get(p.id),
        ink = tint(p),
        n = num(p),
        [bw, bh] = half(p),
        e = FRAME / 2,
        mo = motorIn(p),
        R = rail(p),
        box = (i) => [
          B(-bw + i, -bh + i),
          B(bw - i, -bh + i),
          B(bw - i, bh - i),
          B(-bw + i, bh - i),
        ];
      tilt = chiOf(p.parent);
      if (isTank(p)) continue;
      if (R)
        for (const s of [-1, 1])
          disk(
            B(s * bw * 0.58, R.s * (bh + 0.07)),
            0.07 * PX - 1,
            "#fff",
            ink,
            2
          );
      if (mo) {
        shape(box(e), "#fafafa", ink, 0);
        drawMotor(p, mo, B, bw - 2 * e, bh - 2 * e);
        beam(box(e), 11, ink, true);
        tilt = chiOf(p.parent);
        halo = "rgba(253,253,252,.85)";
        text(`m_${n}`, B(-bw + 0.33, bh - 0.3), 22, "center", ink);
        halo = null;
        continue;
      }
      if (bh < 0.09) {
        beam([B(-bw, 0), B(bw, 0)], Math.max(6, 2 * bh * PX), ink);
        text(`m_${n}`, B(bw + 0.22, 0), 20, "center", ink);
        continue;
      }
      shape(box(0.012), EX_BODY, ink, 2.4);
      text(`m_${n}`, B(0, 0.02), Math.min(25, bh * 95), "center", ink);
      if (p.recoil || p.firedAt !== undefined) source(p, B, bw, bh);
      // the pin that something hangs from
      if (R?.s > 0) {
        disk(B(0, 0), Math.min(9, bh * 60), "#fff", ink, 3);
        disk(B(0, 0), 2.5, EX_INK);
      }
    }

    // ---- gears on what carries them
    for (const gb of of("gearbox")) {
      const K = byId(gb.parent),
        G = F.get(K.id),
        mo = byId(gb.other),
        box = mo && byId(mo.parent),
        { r1, r2 } = gb.props,
        ink = tint(gb),
        n = num(gb),
        ga = val(gb, "ga"),
        chi = chiOf(K.id),
        up = gearsUp(gb),
        cart = byId(K.parent),
        g1 = [-r1, up],
        g2 = [r2, up];
      tilt = chi;
      for (const [x, y] of [g1, g2]) line([G(x, 0.06), G(x, y)], 5, ink);
      // a shaft behind the larger gear goes down through the floor to a pair of bevel gears
      // on the axle's: it turns as that gear does, and slides in its sleeve as the springs give
      if (sprung(cart)) {
        const [a, b] = driveShaft(gb),
          A = m.px(...a),
          Z = m.px(...b),
          mid = m.px((a[0] + b[0]) / 2, (a[1] + b[1]) / 2),
          turn = Math.sin((r1 / r2) * ga);
        beam([A, Z], 8, ink);
        beam([mid, Z], 12, ink);
        if (Math.cos((r1 / r2) * ga) > 0)
          line(
            [
              beside(A, mid, 0.05, 1.6 * turn),
              beside(A, mid, 0.97, 1.6 * turn),
            ],
            1.4,
            "#555"
          );
        const f = val(cart, "phi"),
          D = (x, y) =>
            m.px(
              b[0] + x * Math.cos(f) - y * Math.sin(f),
              b[1] + x * Math.sin(f) + y * Math.cos(f)
            ),
          // where it passes the floor there is a bearing
          [fx] = toLocal(cart.id, ...a),
          [ex] = toLocal(cart.id, ...b),
          C = frame(cart.id),
          X = (fx + ex) / 2,
          F0 = -cart.props.h / 2;
        shape(
          [
            C(X - 0.17, F0 - 0.13),
            C(X + 0.17, F0 - 0.13),
            C(X + 0.17, F0 + 0.13),
            C(X - 0.17, F0 + 0.13),
          ],
          EX_BODY,
          ink,
          2
        );
        shape(
          [D(-0.2, -0.17), D(0.2, -0.17), D(0.2, 0.17), D(-0.2, 0.17)],
          "#e9e9e9",
          ink,
          2.2
        );
        // the two bevels inside it
        shape(
          [D(-0.13, 0.12), D(0.13, 0.12), D(0.05, 0.03), D(-0.05, 0.03)],
          EX_BODY,
          ink,
          1.2
        );
        shape(
          [D(0.14, 0.1), D(0.14, -0.13), D(0.06, -0.06), D(0.06, 0.02)],
          EX_BODY,
          ink,
          1.2
        );
      }
      // a gap of teeth meets a tooth, whatever their numbers
      const N2 = Math.max(8, Math.round(r2 * 39)),
        N1 = Math.max(6, Math.round((N2 * r1) / r2));
      const teeth = (at, r, N, a) => {
        const p = G(...at),
          rr = (r - 0.004) * S,
          d = Math.min(0.055, r * 0.12) * S;
        c.beginPath();
        for (let i = 0; i < N; i++)
          for (const [f, s] of [
            [-0.28, -1],
            [-0.15, 1],
            [0.15, 1],
            [0.28, -1],
          ]) {
            const g = -a - chi + ((i + f) * 2 * Math.PI) / N,
              x = p[0] + (rr + s * d) * Math.cos(g),
              y = p[1] + (rr + s * d) * Math.sin(g);
            i || f !== -0.28 ? c.lineTo(x, y) : c.moveTo(x, y);
          }
        c.closePath();
        c.fillStyle = "#f3f3f3";
        c.fill();
        c.lineWidth = u(2);
        c.strokeStyle = ink;
        c.stroke();
        // holes in the web show it turning; the radius stays put, as a dimension
        for (let k = 0; k < 3; k++) {
          const s = -a - chi + 0.6 + (k * 2 * Math.PI) / 3;
          disk(
            [p[0] + rr * 0.62 * Math.cos(s), p[1] + rr * 0.62 * Math.sin(s)],
            r * 6,
            "#dcdcdc",
            "#8a8a8a",
            1.1
          );
        }
        const s = -0.35 - chi;
        arrowTo(
          p,
          [p[0] + rr * 0.86 * Math.cos(s), p[1] + rr * 0.86 * Math.sin(s)],
          EX_INK,
          1.7,
          null,
          8
        );
        disk(p, 4, EX_INK);
        return p;
      };
      halo = "rgba(243,243,243,.9)";
      const p1 = teeth(g1, r1, N1, ga);
      text(`r_1`, [p1[0] - u(4), p1[1] + u(14)], 18);
      const p2 = teeth(g2, r2, N2, -(N1 / N2) * ga + Math.PI + Math.PI / N2);
      text(`r_2`, [p2[0], p2[1] - u(18)], 21);
      halo = null;
      // the soft shaft from the rotor comes out of the housing's side
      if (box) {
        const y = toLocal(box.id, ...local(K.id, ...g1))[1],
          [bw, bh] = half(box),
          a = F.get(box.id)(bw, Math.max(0.2 - bh, Math.min(bh - 0.2, y))),
          b = G(-2 * r1 - 0.05, up);
        spring(a, b, 5, 11, ink, val(mo, "al"));
        text(`k_τ${n}`, beside(a, b, 0.5, -27), 21);
      }
    }

    // ---- tanks: the water, then the walls
    for (const p of sliders.filter(isTank)) {
      const B = F.get(p.id),
        [bw, bh] = half(p),
        e = FRAME / 2,
        ink = tint(p);
      tilt = chiOf(p.parent);
      if (layers.water) drawWater(m, p);
      else
        shape(
          [
            B(-bw, -bh),
            B(bw, -bh),
            B(bw, p.props.level),
            B(-bw, p.props.level),
          ],
          "rgba(111,159,204,.3)",
          EX_INK,
          0
        );
      beam(
        [
          B(-bw + e, bh),
          B(-bw + e, -bh + e),
          B(bw - e, -bh + e),
          B(bw - e, bh),
        ],
        11,
        ink
      );
      text(`m_${num(p)}`, B(bw - 0.42, -bh + 0.36), 24, "center", ink);
    }

    // ---- what hangs on springs with magnets on them
    tilt = 0;
    halo = "rgba(255,255,255,.7)";
    const bobs = of("elastic"),
      pairs = of("magnet");
    for (const b of bobs) {
      const a = mountOf(b),
        at = posOf(b.id),
        A = m.px(...a),
        Z = m.px(...at),
        n = num(b);
      if (document.getElementById("angles").checked && close > 0.05) {
        const th = val(b, "th"),
          r = 0.4 * val(b, "r");
        faded(close, () => {
          line([A, m.px(a[0], a[1] - r * 1.3)], 1.4, EX_INK, [6, 4]);
          const P = [];
          for (let k = 0; k <= 10; k++)
            P.push(
              m.px(
                a[0] + r * Math.sin((th * k) / 10),
                a[1] - r * Math.cos((th * k) / 10)
              )
            );
          line(P, 1.5);
          text(
            `θ_${n}`,
            m.px(a[0] + 0.32 + Math.max(0, r * Math.sin(th)), a[1] - r),
            20
          );
        });
      }
      spring(
        A,
        Z,
        Math.max(5, Math.min(11, Math.round(val(b, "r") / 0.145))),
        9,
        tint(b)
      );
      text(`k_${n}`, beside(A, Z, 0.5, 30), 22);
    }
    if (layers.B && pairs.length && fieldNear(fieldSources())) drawNearField(m);
    for (const mg of pairs)
      for (const [id, z, mu] of [
        [mg.parent, "z1", mg.props.mu1],
        [mg.other, "z2", mg.props.mu2],
      ]) {
        const b = byId(id),
          r = b && posOf(id);
        if (!r) continue;
        const on = (function cartOf(x) {
            return !x || x.type === "cart" ? x : cartOf(byId(x.parent));
          })(b),
          a = (on ? chiOf(on.id) : 0) + val(mg, z),
          co = Math.cos(a),
          si = Math.sin(a),
          f = (x, y) => m.px(r[0] + co * x - si * y, r[1] + si * x + co * y),
          ink = tint(b, tint(mg)),
          [L, H] = MAGNET;
        shape([f(-L, -H), f(L, -H), f(L, H), f(-L, H)], EX_BODY, ink, 2.2);
        shape([f(0, -H), f(L, -H), f(L, H), f(0, H)], "#c4c4c4", ink, 1.6);
        // the moment points from S to N
        const nx = 0.2 * Math.sign(mu);
        text("S", f(-nx, 0), 20);
        text("N", f(nx, 0), 20);
        const tank = b.tank && byId(b.tank);
        text(
          `m_${num(b)}`,
          tank
            ? m.px(
                ...local(
                  tank.id,
                  -half(tank)[0] + 0.42,
                  toLocal(tank.id, ...r)[1]
                )
              )
            : m.px(r[0] - 0.62, r[1]),
          23
        );
        if (b.props.beta > 0)
          arrowTo(
            m.px(r[0] + 0.72, r[1] + 0.05),
            m.px(r[0] + 0.72, r[1] + 0.05 + 0.05 * b.props.beta * G9()),
            "#2c7fb8",
            2
          );
      }
    halo = null;
    c.restore();

    // ================================================================ the motor in its housing
    function drawMotor(box, mo, B, iw, ih) {
      const k = motorSize(mo),
        { ox = 0, oy = 0, Lm, K } = mo.props,
        // about the rotor's middle, x right and y down, in the sheet's pixels
        R = (x, y) => B(ox + (k * x) / PX, oy - (k * y) / PX),
        ink = tint(mo),
        al = val(mo, "al"),
        ia = rate(mo, "Q"),
        va = rate(mo, "al"),
        chi = chiOf(box.id),
        inside = chosen(mo, box) ? 1 : close,
        ro = R(0, 0),
        n = num(mo),
        wide = (iw * PX) / k - 2;
      for (const s of [-1, 1]) {
        shape(
          [
            [wide, -62],
            [80, -62],
            [97, -34],
            [105, 0],
            [97, 36],
            [80, 62],
            [wide, 62],
          ].map(([x, y]) => R(s * x, y)),
          EX_PALE,
          ink,
          1.6 * k
        );
        text(s < 0 ? "N" : "S", R(s * 118, 0), 24 * k);
      }
      disk(ro, 60 * k, "#fff", ink, 2.4 * k);
      disk(ro, 54 * k, "#fff", ink, 1.4 * k);
      if (layers.B) {
        c.save();
        path([B(-iw, -ih), B(iw, -ih), B(iw, ih), B(-iw, ih)], true);
        c.clip();
        drawMotorField(c, R, (x) => u(x) * k, { al, i: ia, Lm, K, lift: 0 });
        c.restore();
      }
      // the armature: a loop with a winding on each long side
      const a = al + chi,
        A = (x, y) => [
          ro[0] + u(k * x) * Math.cos(a) + u(k * y) * Math.sin(a),
          ro[1] - u(k * x) * Math.sin(a) + u(k * y) * Math.cos(a),
        ],
        hot = Math.min(1, Math.abs(ia) / 8),
        wire = `rgb(${Math.round(26 + 190 * hot)},${Math.round(26 + 90 * hot)},26)`;
      for (const y of [-30, 30]) line([A(-38, y), A(38, y)], 2 * k, wire);
      for (const x of [-38, 38]) spring(A(x, -30), A(x, 30), 6, 7 * k, wire);
      arrowTo(ro, A(40, -8), EX_INK, 1.6 * k, null, 8 * k);
      disk(ro, 4.5 * k, EX_INK);
      const show = Math.min(1, Math.abs(ia) / 4);
      if (layers.B && show > 0.08 && inside > 0.5) {
        const pole = motorPoles(al, ia),
          col = `rgba(${B_COIL},${show})`;
        halo = "rgba(255,255,255,.85)";
        for (const x of [-22, 22]) {
          text(pole > 0 ? "N" : "S", A(x, 43), 14 * k, "center", col, "bold");
          text(pole > 0 ? "S" : "N", A(x, -43), 14 * k, "center", col, "bold");
        }
        halo = null;
      }
      // commutator (two halves turning with the rotor) and brushes
      const p = R(0, 75),
        foot = Math.min(((ih + oy) * PX) / k - 1, 113);
      disk(p, 14 * k, "#fff", ink, 1.8 * k);
      for (const h of [0, Math.PI]) {
        c.beginPath();
        c.arc(p[0], p[1], u(10.5 * k), -a + h + 0.25, -a + h + Math.PI - 0.25);
        c.lineWidth = u(5 * k);
        c.strokeStyle = "#8d8d8d";
        c.stroke();
      }
      for (const s of [-1, 1]) {
        const X = (x, y) => R(s * x, y);
        shape(
          [X(16, 68), X(31, 68), X(31, 82), X(16, 82)],
          EX_BODY,
          ink,
          1.4 * k
        );
        line([X(24, 82), X(27, 94), X(66, foot - 9)], 1.6 * k, ink);
        shape(
          [X(61, foot - 10), X(71, foot - 10), X(71, foot), X(61, foot)],
          EX_BODY,
          ink,
          1.2 * k
        );
      }
      faded(inside, () => {
        text("brush", R(36, 74), 13 * k, "left", EX_INK, true);
        text("commutator", R(-36, 74), 11.5 * k, "right", EX_INK, true);
      });
      if (Math.abs(va) > 0.05) {
        const sp = Math.min(1.1, 0.12 + Math.abs(va) / 9),
          d = va > 0 ? -1 : 1,
          o = -Math.PI / 2;
        turnArrow(ro, 71 * k, o - d * sp * 0.6, o + d * sp * 0.6);
      }
      text(`α_${n}`, R(26, -84), 18 * k);
      circuit(box, mo, B, inside, ia);
    }

    // ================================================================ its circuit, behind a lid
    function circuit(box, mo, B, inside, ia) {
      const { x: bx, y: by, z } = supply(mo),
        Cf = frame(box.parent),
        // the sheet's own places for it, about the middle of the box
        C = (X, Y) => Cf(bx + (z * (X - 459)) / PX, by - (z * (Y - 353)) / PX),
        ink = tint(mo),
        n = num(mo),
        wd = 2 * z,
        // the wires leave it straight above the motor
        D = Math.max(-90, Math.min(110, ((box.props.ox - bx) * PX) / z)),
        Qe = val(mo, "Q"),
        top = half(box)[1],
        // two wires down to the housing
        ends = [-0.19, 0.19].map((x) => B(x * motorSize(mo), top));
      const rim = [C(290, 306), C(628, 306), C(628, 400), C(290, 400)];
      shape(rim, "#f1f1f1", ink, 0);
      faded(1 - inside, () => {
        shape(rim, "#e6e6e6", ink, 2.4 * z);
        for (const X of [302, 616])
          for (const Y of [318, 388])
            disk(C(X, Y), 4 * z, "#fff", "#8a8a8a", 1.2);
        for (let k = 0; k < 5; k++)
          line([C(548, 336 + 8 * k), C(592, 336 + 8 * k)], wd, "#8a8a8a");
        text("Supply", C(440, 353), 22 * z, "center", EX_INK, true);
        // a lamp as bright as the current
        disk(
          C(338, 353),
          9 * z,
          `rgba(214,137,16,${0.12 + 0.88 * Math.min(1, Math.abs(ia) / 6)})`,
          ink,
          1.6 * z
        );
      });
      line([C(434 + D, 400), ends[0]], 2.4 * z, ink);
      line([C(466 + D, 400), ends[1]], 2.4 * z, ink);
      const route = [
        [434 + D, 400],
        [434 + D, 392],
        [312, 392],
        [312, 347],
        [614, 347],
        [614, 392],
        [466 + D, 392],
        [466 + D, 400],
      ].map((p) => C(...p));
      currentPhase.set(
        mo.id,
        (currentPhase.get(mo.id) ?? 0) + ia * dtSim * 0.09
      );
      faded(inside, () => {
        line(rim.concat([rim[0]]), 1.2 * z, "#8a8a8a");
        line([route[0], route[1], route[2], C(312, 383)], wd, ink);
        line([C(312, 357), route[3], C(354, 347)], wd, ink);
        if (mo.props.f) {
          const p = C(312, 370);
          disk(p, 13 * z, "#fff", ink, wd);
          const P = [];
          for (let i = 0; i <= 12; i++)
            P.push([
              p[0] + u(z * (-8 + (16 * i) / 12)),
              p[1] - u(5 * z) * Math.sin((2 * Math.PI * i) / 12),
            ]);
          line(P, 1.6 * z, ink);
        } else {
          line([C(312, 357), C(312, 366)], wd, ink);
          line([C(297, 366), C(327, 366)], wd, ink);
          line([C(305, 374), C(319, 374)], 4 * z, ink);
          line([C(312, 374), C(312, 383)], wd, ink);
        }
        text(`ε_${n}`, C(346, 372), 22 * z);
        disk(C(354, 347), 3 * z, "#fff", ink, 1.6 * z);
        disk(C(384, 347), 3 * z, "#fff", ink, 1.6 * z);
        line(
          [C(356, 346), mo.props.open ? C(380, 330) : C(384, 346)],
          2.4 * z,
          ink
        );
        const Z = [C(387, 347), C(418, 347)];
        for (let i = 0; i < 6; i++) Z.push(C(422 + i * 8, i % 2 ? 355 : 339));
        Z.push(C(468, 347), C(492, 347));
        line(Z, wd, ink);
        text(`R_${n}`, C(445, 324), 20 * z);
        spring(C(492, 347), C(545, 347), 5, 7 * z, ink);
        text(`L_${n}`, C(484, 325), 20 * z);
        if (mo.props.Cm) {
          line([C(545, 347), C(581, 347)], wd, ink);
          // the plates blush with their charge
          const k = Math.min(1, Math.abs(Qe) / 2),
            plus = `rgb(${Math.round(26 + 180 * k)},26,26)`,
            minus = `rgb(26,26,${Math.round(26 + 180 * k)})`;
          line([C(582, 334), C(582, 360)], 3.4 * z, Qe >= 0 ? plus : minus);
          line([C(592, 334), C(592, 360)], 3.4 * z, Qe >= 0 ? minus : plus);
          text(`C_${n}`, C(608, 323), 20 * z);
          line([C(592, 347), route[4], route[5], route[6], route[7]], wd, ink);
          drawCapacitorField(c, (x, y) => C(587 + x, 347 + y), u(z), Qe, 2);
        } else line([C(545, 347), ...route.slice(4)], wd, ink);
        drawInductorField(c, C(492, 347), C(545, 347), ia, 8);
        if (layers.current) {
          const lens = route
              .slice(1)
              .map((p, i) =>
                Math.hypot(p[0] - route[i][0], p[1] - route[i][1])
              ),
            total = lens.reduce((a, b) => a + b, 0),
            ph = currentPhase.get(mo.id);
          for (let j = 0; j < 16; j++) {
            let d = ((((ph + j / 16) % 1) + 1) % 1) * total,
              i = 0;
            while (i < lens.length - 1 && d > lens[i]) d -= lens[i++];
            const s = d / lens[i];
            disk(
              [
                route[i][0] + (route[i + 1][0] - route[i][0]) * s,
                route[i][1] + (route[i + 1][1] - route[i][1]) * s,
              ],
              3.6 * z,
              "#d68910",
              EX_INK,
              0
            );
          }
        }
        text(
          `i = ${ia.toFixed(1).replace("-", "−")} A`,
          C(410, 375),
          17 * z,
          "center",
          "#8a5a00"
        );
      });
    }

    // ================================================================ a source whose decays kick a mass
    function source(mc, B, bw, bh) {
      const since = t - (mc.firedAt ?? -1e9),
        go = since >= 0 && since < 1.6 ? since / 1.6 : -1,
        hot = go >= 0 && go < 0.6,
        ink = tint(mc);
      shape(
        [
          B(-bw, -bh * 0.9),
          B(-bw + 0.08, -bh * 0.9),
          B(-bw + 0.08, bh * 0.9),
          B(-bw, bh * 0.9),
        ],
        hot ? "#f6ad55" : "#e6c34a",
        ink,
        1.4
      );
      if (hot) {
        const s = Math.sign(mc.props.p) || 1;
        faded(1 - go / 0.6, () => {
          arrowTo(
            B(s * (bw + 0.08), bh + 0.12),
            B(s * (bw + 0.82), bh + 0.12),
            "#dd6b20",
            4,
            null,
            13
          );
          text("J_n", B(s * (bw + 0.45), bh + 0.34), 23, "center", "#dd6b20");
        });
      }
      if (!mc.recoil) return;
      faded(chosen(mc) ? 1 : close, () => {
        const d = decayOf(mc.recoil.name),
          X = 0.05,
          Y = bh + 0.98,
          P = (x, y) => B(X + x / PX, Y - y / PX);
        line([B(-bw + 0.04, bh * 0.9), P(-60, 46)], 1.2, "#8a8a8a", [4, 4]);
        line([B(-bw + 0.04, bh * 0.9), P(60, 46)], 1.2, "#8a8a8a", [4, 4]);
        shape(
          [P(-140, -46), P(140, -46), P(140, 46), P(-140, 46)],
          "#fffdf5",
          "#8a8a8a",
          1.4
        );
        text(
          `one nucleus of ${sci(mc.recoil.count, 0)}`,
          P(0, -34),
          14,
          "center",
          "#555",
          true
        );
        // momenta equal and opposite: the light α covers more ground
        const e = go < 0 ? 0 : Math.min(1, go * 1.5);
        if (go < 0) {
          disk(P(0, 2), 16, "#f6d9ae", EX_INK, 1.6);
          text(mc.recoil.name, P(0, 31), 14, "center", EX_INK, true);
        } else {
          const y = P(-36 * e, 2),
            al = P(108 * e, 2);
          disk(y, 16, "#f6ad55", EX_INK, 1.6);
          disk(al, 6, "#f6ad55", EX_INK, 1.6);
          text(d.daughter, [y[0], y[1] + u(28)], 14, "center", EX_INK, true);
          text("α", [al[0], al[1] + u(18)], 16);
        }
        text(`Q = ${d.Q.toFixed(3)} MeV`, P(-82, -14), 13);
      });
    }
  }

  const MAGNET = [0.36, 0.17]; // half of a bar magnet, long and thick

  /** the magnets that ride on carts keep their field lines close (Rafael, 2026-12-21) */
  function fieldNear(src) {
    const list = parts.filter((p) => p.type === "magnet");
    const onCart = (id) => {
      for (let p = byId(id); p; p = byId(p.parent))
        if (p.type === "cart") return true;
      return false;
    };
    return (
      list.length > 0 &&
      src.dip.length <= 2 * list.length &&
      list.every((p) => onCart(p.parent))
    );
  }

  /** a pair of gears on a sprung cart: where the shaft down from the second begins and ends */
  function driveShaft(gb) {
    const K = byId(gb.parent),
      cart = byId(K.parent),
      a = local(K.id, gb.props.r2, gearsUp(gb)),
      A = posOf(`${cart.id}:axle`),
      f = q[coordIndex(cart.id, "phi")] ?? 0,
      x = toLocal(cart.id, ...a)[0];
    return [a, [A[0] + x * Math.cos(f), A[1] + x * Math.sin(f)]];
  }
  /**
   * Every solid thing on a sprung cart, as a path with a thickness, for check-clear.mjs, which
   * sees that no two of them ever meet. `on` names what a thing is fixed to.
   */
  function solids(cart) {
    const out = [],
      { h, wb, rw } = cart.props,
      hd = wb / 2,
      E = FRAME / 2,
      A = posOf(`${cart.id}:axle`),
      f = q[coordIndex(cart.id, "phi")] ?? 0,
      Wf = (x, y) => [
        A[0] + x * Math.cos(f) - y * Math.sin(f),
        A[1] + x * Math.sin(f) + y * Math.cos(f),
      ],
      add = (name, path, r = 0, closed = false, on = "") =>
        out.push({ name, path, r, closed, on }),
      box = (F, w, h, i = 0) =>
        [
          [-w + i, -h + i],
          [w - i, -h + i],
          [w - i, h - i],
          [-w + i, h - i],
        ].map((p) => F(...p)),
      C = (x, y) => local(cart.id, x, y);
    add(
      "body",
      hullOf(cart).map((p) => C(...p)),
      HULL / 2,
      true
    );
    add("wheel 1", [Wf(-hd, 0)], rw);
    add("wheel 2", [Wf(hd, 0)], rw);
    add("axle frame", [Wf(-hd + rw + 0.12, 0.44), Wf(hd - rw - 0.12, 0.44)], E);
    const riders = parts.filter((p) => rides(p) && p.parent === cart.id);
    for (const p of riders) {
      const B = (x, y) => local(p.id, x, y),
        [bw, bh] = half(p),
        R = rail(p),
        M = mounts(p),
        n = p.id;
      if (isTank(p)) {
        const b = box(B, bw, bh, E);
        add(n, [B(-bw + E, bh), b[0], b[1], B(bw - E, bh)], E);
      } else if (bh < 0.09) add(n, [B(-bw, 0), B(bw, 0)], E);
      else add(n, box(B, bw, bh), 0, true);
      if (R)
        add(
          `${n} rail`,
          [
            C(p.props.ox - bw - 0.45, R.y + (R.s * RAIL) / 2),
            C(p.props.ox + bw + 0.45, R.y + (R.s * RAIL) / 2),
          ],
          RAIL / 2
        );
      if (M.x?.post !== undefined)
        add(
          `${n} post`,
          [C(M.x.at, M.x.post), C(M.x.at, M.x.y - Math.sign(M.x.post) * 0.44)],
          E,
          false,
          "body"
        );
      const mo = motorIn(p);
      if (mo) {
        const s = supply(mo);
        add(
          `${n} supply`,
          box((x, y) => C(s.x + x, s.y + y), 2.01 * s.z, 0.56 * s.z),
          0,
          true
        );
      }
    }
    for (const p of parts) {
      if (p.type === "link" && riders.includes(byId(p.parent))) {
        const { l, r, a, z } = linkEnds(p);
        for (const [who, e] of [
          [l, a],
          [r, z],
        ])
          add(
            `${p.id} arm of ${who.id}`,
            e.path.map((k) => local(who.id, ...k)),
            e.path.length > 2 ? E : 4 / PX,
            false,
            who.id
          );
      }
      if (p.type === "gearbox" && riders.includes(byId(p.parent))) {
        const { r1, r2 } = p.props,
          y = gearsUp(p);
        add(
          `${p.id} gear 1`,
          [local(p.parent, -r1, y)],
          r1 * 1.12,
          false,
          `${p.id} gear 2`
        );
        add(
          `${p.id} gear 2`,
          [local(p.parent, r2, y)],
          r2 + 0.055,
          false,
          `${p.id} gear 1`
        );
      }
    }
    for (const mg of parts.filter((p) => p.type === "magnet"))
      for (const [id, z] of [
        [mg.parent, "z1"],
        [mg.other, "z2"],
      ]) {
        const r = posOf(id),
          a = chiOf(cart.id) + (q[coordIndex(mg.id, z)] ?? 0),
          F = (x, y) => [
            r[0] + Math.cos(a) * x - Math.sin(a) * y,
            r[1] + Math.sin(a) * x + Math.cos(a) * y,
          ];
        add(`magnet ${id}`, box(F, ...MAGNET), 0, true);
      }
    return out;
  }

  /** what a click lands on */
  function hit(at) {
    const mine = parts.filter(owns);
    for (const p of mine)
      if (p.type === "elastic") {
        const r = posOf(p.id);
        if (Math.hypot(at[0] - r[0], at[1] - r[1]) < 0.3) return p;
      }
    for (const p of mine)
      if (p.type === "gearbox") {
        const [x, y] = toLocal(p.parent, ...at),
          { r1, r2 } = p.props,
          up = gearsUp(p);
        if (Math.hypot(x + r1, y - up) < r1 || Math.hypot(x - r2, y - up) < r2)
          return p;
      }
    const size = (p) => half(p)[0] * half(p)[1];
    for (const p of mine
      .filter((p) => p.type === "slider")
      .sort((a, b) => size(a) - size(b))) {
      const [x, y] = toLocal(p.id, ...at),
        [bw, bh] = half(p),
        mo = motorIn(p);
      if (Math.abs(x) < bw && Math.abs(y) < Math.max(0.12, bh))
        return mo &&
          Math.hypot(x - mo.props.ox, y - mo.props.oy) < 1.25 * motorSize(mo)
          ? mo
          : p;
      if (mo) {
        const s = supply(mo),
          [X, Y] = toLocal(p.parent, ...at);
        if (Math.abs(X - s.x) < 2 * s.z && Math.abs(Y - s.y) < 0.55 * s.z)
          return mo;
      }
    }
    return null;
  }
  return {
    owns,
    half,
    isTank,
    draw,
    hit,
    fieldNear,
    sprung,
    solids,
  };
})();

/** the hatched ground does not move: kept as a picture until the view changes */
function drawGround(m, cart, u) {
  const { cx, cy, Rb } = cart.props;
  const W = calcHost.clientWidth,
    Hh = calcHost.clientHeight,
    dpr = window.devicePixelRatio || 1;
  if (!W || !Hh) return; // the page is still laying out
  const key = [
    m.M.left,
    m.M.right,
    m.M.top,
    m.M.bottom,
    W,
    Hh,
    dpr,
    cx,
    cy,
    Rb,
  ].join();
  if (groundCache?.key !== key) {
    const cv = groundCache?.cv ?? document.createElement("canvas");
    cv.width = Math.round(W * dpr);
    cv.height = Math.round(Hh * dpr);
    const k = cv.getContext("2d");
    k.setTransform(dpr, 0, 0, dpr, 0, 0);
    k.beginPath();
    const y0 = cy - Rb - 0.45,
      x1 = Rb + 0.75;
    const P = [
      [cx - x1, y0],
      [cx - x1, cy - Rb * Math.cos(1.42)],
    ];
    for (let i = 0; i <= 80; i++) {
      const a = -1.42 + (2.84 * i) / 80;
      P.push([cx + (Rb + 0.17) * Math.sin(a), cy - (Rb + 0.17) * Math.cos(a)]);
    }
    P.push([cx + x1, cy - Rb * Math.cos(1.42)], [cx + x1, y0]);
    P.forEach((p, i) => k[i ? "lineTo" : "moveTo"](...m.px(...p)));
    k.closePath();
    k.save();
    k.clip();
    k.beginPath();
    for (let s = -x1 - 12; s < x1; s += 0.23) {
      k.moveTo(...m.px(cx + s, y0));
      k.lineTo(...m.px(cx + s + 11, y0 + 11));
    }
    k.lineWidth = u(1.1);
    k.strokeStyle = "#8a8a8a";
    k.stroke();
    k.restore();
    k.beginPath();
    k.moveTo(...m.px(cx - x1, y0));
    k.lineTo(...m.px(cx + x1, y0));
    k.lineWidth = u(2);
    k.strokeStyle = "#1a1a1a";
    k.stroke();
    groundCache = { key, cv };
  }
  octx.drawImage(groundCache.cv, 0, 0, W, Hh);
}
