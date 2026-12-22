/*
 * The final-exam cart, drawn as its sheet draws it. Everything here reads the
 * state: nothing is animated for show. Points are given in the pixels of the
 * original drawing (J, 84 px to the metre) and carried by the body they belong
 * to, so each part moves exactly as its coordinates do.
 *
 * It paints on the overlay canvas, not as Desmos rows: some 60 rows of LaTeX
 * re-parsed every frame cost 60 ms, the same picture on a canvas costs 2.
 */
const EX_INK = "#1a1a1a",
  EX_BEAM = "#dcdcdc",
  EX_BODY = "#9d9d9d",
  EX_PALE = "#c9c9c9",
  EX_PINK = "#d53f8c";
let groundCache = null;
const labelSprites = new Map();
document.fonts?.addEventListener("loadingdone", () => labelSprites.clear());

/** the parts of an exam cart by role */
function examParts(cart) {
  const R = { cart };
  const mine = parts.filter((p) => p.look === "exam" && p !== cart);
  for (const p of mine) {
    if (p.role) R[p.role] = p;
    else if (p.type === "elastic") R[R.b1 ? "b2" : "b1"] = p;
    else R[p.type] = p;
  }
  return R;
}
const examWhole = (R) =>
  [
    "housing",
    "mc",
    "carrier",
    "tank",
    "support",
    "motor",
    "gearbox",
    "b1",
    "b2",
    "magnet",
    "ks",
    "kmc",
    "kc",
  ].every((k) => R[k]);

function drawExam(m, cart, dtSim) {
  const R = examParts(cart);
  if (!examWhole(R)) return false;
  const c = octx,
    S = m.scale;
  const val = (p, s) => q[coordIndex(p.id, s)],
    rate = (p, s) => w[coordIndex(p.id, s)];
  // a frame: its origin and tilt, once per picture
  const frameOf = ([x, y], a) => {
    const co = Math.cos(a),
      si = Math.sin(a);
    return (lx, ly) => m.px(x + co * lx - si * ly, y + si * lx + co * ly);
  };
  const phi = val(cart, "phi"),
    chi = chiOf(cart.id);
  const { cx, cy, Rb, rw, wb } = cart.props;
  const Cf = frameOf(posOf(cart.id), chi);
  const Wf = frameOf(posOf(`${cart.id}:axle`), phi);
  const World = (x, y) => m.px(x, y);
  // the body frames, addressed in the drawing's own pixels
  const on = (f, X0, Y0) => (X, Y) => f((X - X0) / PX, (Y0 - Y) / PX);
  const C = on(Cf, 883, 500);
  const H = on(frameOf(posOf(R.housing.id), chi), 550, 531);
  const MC = on(frameOf(posOf(R.mc.id), chi), 912, 540);
  const G = on(frameOf(posOf(R.carrier.id), chi), 828, 682);
  const T = on(frameOf(posOf(R.tank.id), chi), 1245, 497);
  const P0 = on(frameOf(posOf(R.support.id), chi), 1236, 306);
  const u = (n) => (n * S) / PX; // a length of the drawing, on the screen
  const tint = (p, col = EX_INK) =>
    selected === p.id || group.has(p.id) ? EX_PINK : col;
  /*
   * What happens inside a part shows when it is chosen, or from near by. From further off only
   * its effect does: the rotor turns, the mass is kicked.
   */
  const chosen = (...ps) =>
      ps.some((p) => p && (selected === p.id || group.has(p.id))),
    close = CartBuild.on
      ? CartBuild.uncovered
      : Math.max(0, Math.min(1, (S - 62) / 25)),
    inMotor = chosen(R.motor, R.housing) ? 1 : close,
    inMass = chosen(R.mc) ? 1 : close,
    inTank = chosen(R.tank, R.b1, R.b2, R.magnet, R.support) ? 1 : close,
    faded = (a, draw) => {
      if (a <= 0.01) return;
      c.save();
      c.globalAlpha = a;
      draw();
      c.restore();
    };

  // while it is being built each piece shows once it is on, or in the hand that brings it
  const piece = (name, at, draw) =>
      CartBuild.on ? CartBuild.piece(c, name, at, draw) : draw(),
    has = (name) => !CartBuild.on || CartBuild.has(name);

  // ---- pens
  const path = (P, close) => {
    c.beginPath();
    P.forEach((a, i) => (i ? c.lineTo(a[0], a[1]) : c.moveTo(a[0], a[1])));
    if (close) c.closePath();
  };
  const line = (P, wd = 1.5, col = EX_INK, dash, whole) => {
    path(CartBuild.on && !whole ? CartBuild.reach(P) : P);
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
    path(CartBuild.on && !close ? CartBuild.reach(P) : P, close);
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
    if (CartBuild.on) [a, b] = CartBuild.stretch(a, b);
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
    if (CartBuild.on) [a, b] = CartBuild.stretch(a, b);
    const at = (s, l) => {
      const dx = b[0] - a[0],
        dy = b[1] - a[1],
        L = Math.hypot(dx, dy) || 1e-6;
      return [a[0] + dx * s - (dy / L) * u(l), a[1] + dy * s + (dx / L) * u(l)];
    };
    line([a, at(0.5, 0)], 2, col, null, true);
    line([at(0.5, -8), at(0.5, 8)], 2.4, col, null, true);
    line(
      [at(0.32, -12), at(0.68, -12), at(0.68, 12), at(0.32, 12)],
      2,
      col,
      null,
      true
    );
    line([at(0.68, 0), b], 2, col, null, true);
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
  let tilt = 0, // labels on the cart lean with it, so none collide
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

  c.lineCap = "butt";
  c.lineJoin = "round";
  c.textAlign = "left";
  c.textBaseline = "alphabetic";

  // ---- the ground and the bowl
  piece("bowl", World(cx, cy - Rb), () => {
    drawGround(m, cart, u);
    drawPool(m, cart);
    {
      const arc = [];
      for (let i = 0; i <= 80; i++) {
        const a = -1.42 + (2.84 * i) / 80;
        arc.push(
          World(cx + (Rb + 0.09) * Math.sin(a), cy - (Rb + 0.09) * Math.cos(a))
        );
      }
      beam(arc, 15, tint(cart), false, EX_PALE);
    }
  });
  // O, φ and R
  const O = World(cx, cy),
    hub = posOf(`${cart.id}:axle`);
  piece("notes", O, () => {
    line([O, World(cx, cy - 1.95)], 1.6, EX_INK, [7, 5]);
    const ray = [cx + 1.95 * Math.sin(phi), cy - 1.95 * Math.cos(phi)];
    arrowTo(O, World(...ray), EX_INK, 1.6, [7, 5]);
    // the bowl's radius, to the wall beside the cart
    const rim = 1.34;
    arrowTo(
      O,
      World(cx + Rb * Math.sin(rim), cy - Rb * Math.cos(rim)),
      EX_INK,
      1.6,
      [7, 5]
    );
    text("R_bowl", World(cx + 4.4, cy - 0.68), 27);
    disk(O, 6, EX_INK);
    text("O", World(cx + 0.3, cy + 0.2), 26);
    {
      const P = [];
      for (let i = 0; i <= 20; i++)
        P.push(
          World(
            cx + 1.6 * Math.sin((phi * i) / 20),
            cy - 1.6 * Math.cos((phi * i) / 20)
          )
        );
      line(P, 1.8);
      if (Math.abs(phi) > 0.06) head(P[14], P[20], EX_INK);
      text(
        `φ = ${((phi * 180) / Math.PI).toFixed(1).replace("-", "−")}°`,
        World(cx + (phi < 0 ? 0.3 : -0.3), cy - 1.3),
        24,
        phi < 0 ? "left" : "right"
      );
    }
  });
  // axes and gravity
  const axes = (f, x, y, a, b) => {
    if (!layers.labels) return;
    const o = f(x, y);
    arrowTo(o, f(x + 78, y), EX_INK, 2);
    arrowTo(o, f(x, y - 78), EX_INK, 2);
    text(a, f(x + 98, y - 6), 28);
    text(b, f(x + 20, y - 84), 28);
  };
  piece("notes", O, () => {
    const Page = on((x, y) => World(cx + x, cy + y), 857, 88);
    axes(Page, 109, 153, "x", "y");
    if (layers.labels) arrowTo(Page(1649, 70), Page(1649, 145), EX_INK, 2);
    text("g", Page(1676, 105), 30);
  });
  // ---- wheels, axle and suspension (the wheels' own frame, at φ)
  const roll = (-(Rb - rw) / rw) * phi; // rolling without slipping
  const W = (x, y) => Wf(x, y);
  const hd = wb / 2,
    Sx = (X) => (X - 883) / PX;
  /*
   * How each piece is fixed to what is there already. Springs, shafts and wires are not listed:
   * they are held at their two ends. The bolts stay, and show from near by.
   */
  const bolts = (f, ...at) => at.map((p) => ["bolt", f(...p)]);
  const joints = {
    wheel1: [["pin", W(-hd, 0)]],
    wheel2: [["pin", W(hd, 0)]],
    mounts: bolts(C, [414, 706], [715, 718]),
    housing: [455, 566, 677].map((x) => ["hook", H(x, 645)]),
    pole1: bolts(H, [413, 458], [413, 552]),
    pole2: bolts(H, [687, 458], [687, 552]),
    armature: [["pin", H(565, 521)]],
    brushes: [["pin", H(565, 594)]],
    res: [["plug", C(387, 347)]],
    ind: [["plug", C(492, 347)]],
    carrier: bolts(C, [762, 731], [896, 731]),
    gear1: bolts(G, [774, 680]),
    gear2: [...bolts(G, [848, 680]), ["set", G(801, 634)]],
    diff: [989, 1093].map((X) => ["pin", W(Sx(X), 0)]),
    shelf: bolts(C, [819, 577], [1005, 577]),
    mc: [888, 938].map((x) => ["set", MC(x, 572)]),
    foil: [["set", MC(869, 540)]],
    arm: bolts(H, [640, 417]),
    mag1: [["hook", m.px(...posOf(R.b1.id))]],
    mag2: [["hook", m.px(...posOf(R.b2.id))]],
    lid: bolts(C, [308, 324], [610, 324], [610, 382], [308, 382]),
  };
  if (CartBuild.on) CartBuild.frame(joints, u);
  /** bolts of the pieces that are on */
  const fixings = () => {
    const s = Math.max(0.5, Math.min(1.5, u(1.1)));
    for (const [name, J] of Object.entries(joints)) {
      if (!has(name)) continue;
      const a = name !== "lid" ? close : CartBuild.on ? 1 : 1 - inMotor;
      if (a > 0.02)
        faded(a, () => {
          for (const [kind, p] of J)
            if (kind === "bolt") Joints.fasten(c, p, kind, 1, s);
        });
    }
  };
  piece("axle", W(0, -0.5), () => {
    beam(
      [W(-hd + 0.62, -0.5), W(hd - 0.62, -0.5)],
      11,
      tint(cart),
      false,
      EX_PALE
    );
  });

  tilt = chi; // from here on everything rides on the cart
  piece("notes", O, () =>
    faded(chosen(cart) ? 1 : close, () => axes(C, 1528, 455, "x′", "y′"))
  );

  // ---- the chassis
  const inkM = tint(cart);
  const hull = [
    C(252, 297),
    C(1474, 242),
    C(1502, 635),
    C(1385, 728),
    C(395, 728),
    C(280, 645),
  ];
  piece("hull", C(883, 500), () => {
    shape(hull, "#fdfdfc", inkM, 0); // lines of the bowl pass behind it
    beam(hull, 15, inkM, true);
    text("M", C(222, 443), 32, "center", inkM);
    beam([C(1022, 678), C(1440, 678)], 12, inkM);
    beam([C(1032, 684), C(1032, 721)], 14, inkM);
    line([C(1087, 262), C(1087, 332)], 5, inkM);
    line([C(1075, 332), C(1099, 332)], 4, inkM);
    beam([C(1412, 252), C(1412, 303), C(1372, 303)], 11, inkM);
  });
  // struts between chassis and axle, one pair at each end
  for (const [xk, xb] of [
    [650, 715],
    [1118, 1168],
  ]) {
    const foot = (X) => W((X - 883) / PX, -0.43);
    piece(xk < 883 ? "strut1" : "strut2", C((xk + xb) / 2, 735), () => {
      spring(C(xk, 735), foot(xk), 5, 9, inkM);
      damper(C(xb, 735), foot(xb), inkM);
      text("k_a", [foot(xk)[0], foot(xk)[1] + u(26)], 21);
      text("b_a", [foot(xb)[0], foot(xb)[1] + u(26)], 21);
    });
  }

  // drive shaft: gears → k_d → differential → wheels, turning with them
  const gb = R.gearbox,
    ga = val(gb, "ga"),
    n12 = gb.props.r1 / gb.props.r2;
  const inkG = tint(gb);
  piece("shaft", W(Sx(955), 0), () => {
    beam([W(-hd + 0.7, 0), W(Sx(925), 0)], 9, inkG);
    spring(W(Sx(925), 0), W(Sx(985), 0), 5, 13, inkG, n12 * ga);
    beam([W(Sx(1095), 0), W(hd - 0.7, 0)], 9, inkG);
    // a stripe on the shaft shows it turning
    if (has("shaft"))
      for (const [xa, xb, ang] of [
        [760, 920, n12 * ga],
        [1100, 1180, -roll],
      ]) {
        const y = 0.035 * Math.sin(ang);
        if (Math.cos(ang) > 0)
          line([W(Sx(xa), y), W(Sx(xb), y)], 1.6, "#555", null, true);
      }
  });
  piece("diff", W(Sx(1041), 0), () => {
    shape(
      [
        W(Sx(987), 0.36),
        W(Sx(1096), 0.36),
        W(Sx(1096), -0.36),
        W(Sx(987), -0.36),
      ],
      "#e9e9e9",
      inkG,
      2.4
    );
    text("Differential", W(Sx(1041), 0), 19, "center", inkG, true);
  });
  piece("shaft", W(Sx(955), 0), () => text("k_d", W(Sx(952), 0.33), 22));

  const vphi = rate(cart, "phi");
  for (const [side, name] of [
    [-1, "ω_wf"],
    [1, "ω_wr"],
  ]) {
    const p = W(side * hd, 0);
    piece(side < 0 ? "wheel1" : "wheel2", p, () => {
      disk(p, rw * PX, "#cfcfcf", inkM, 3.4);
      disk(p, rw * PX * 0.86, "#d9d9d9", "#777", 1);
      const a = -(roll + phi); // screen angles run clockwise
      for (let k = 0; k < 3; k++) {
        const s = a + (k * 2 * Math.PI) / 3 + 0.9;
        line(
          [p, [p[0] + u(54) * Math.cos(s), p[1] + u(54) * Math.sin(s)]],
          1.6,
          "#8a8a8a"
        );
        disk(
          [
            p[0] + u(38) * Math.cos(s + 1.05),
            p[1] + u(38) * Math.sin(s + 1.05),
          ],
          6,
          "#c3c3c3",
          "#8a8a8a",
          1.2
        );
      }
      // the radius is a dimension, so it stays put while the spokes turn
      const e = [p[0] + u(46), p[1] + u(45)];
      arrowTo(p, e, EX_INK, 2);
      disk(p, 6, EX_INK);
      halo = "rgba(217,217,217,.9)";
      text("r_w", [p[0] + u(36), p[1] + u(14)], 21);
      halo = null;
      // the turning arrow points the way it turns now, and grows with the speed
      const sp = Math.min(1.5, Math.abs(vphi) * 3.4);
      if (sp > 0.08) {
        const dir = vphi > 0 ? -1 : 1;
        turnArrow(
          p,
          44,
          -Math.PI / 2 - dir * sp * 0.6,
          -Math.PI / 2 + dir * sp * 0.6
        );
      }
      text(name, [p[0], p[1] - u(22)], 20);
    });
  }
  // the slope under the rear wheel, as the sheet marks its 16°
  piece("notes", O, () => {
    const slope = phi + Math.asin(hd / (Rb - rw));
    const at = [cx + Rb * Math.sin(slope), cy - Rb * Math.cos(slope)];
    line([World(...at), World(at[0] + 2.1, at[1])], 1.4, EX_INK, [6, 4]);
    // from the level up to the bowl, which rises as a chord of that angle
    const r = 1.65,
      end = slope + Math.asin(r / 2 / Rb),
      P = [];
    for (let i = 0; i <= 14; i++) {
      const a = (end * i) / 14;
      P.push(World(at[0] + r * Math.cos(a), at[1] + r * Math.sin(a)));
    }
    line(P, 1.6);
    head(P[12], P[14], EX_INK, 8);
    halo = "#fff";
    text(
      `${((slope * 180) / Math.PI).toFixed(0)}°`,
      World(
        at[0] + (r + 0.42) * Math.cos(end / 2),
        at[1] + (r + 0.42) * Math.sin(end / 2)
      ),
      24
    );
    halo = null;
  });

  // ---- the motor on its springs
  const mo = R.motor,
    al = val(mo, "al"),
    ia = rate(mo, "Q"),
    Qe = val(mo, "Q"),
    va = rate(mo, "al");
  const inkH = tint(R.housing),
    inkE = tint(mo);
  piece("mounts", C(566, 690), () => {
    shelf(C, 407, 725, 700);
    beam([C(715, 712), C(715, 724)], 12, inkM);
    for (const x of [455, 677]) {
      spring(H(x, 645), C(x, 700), 4, 11, inkH);
      text("k_m", [C(x + (x < 500 ? 36 : -30), 673)[0], C(x, 673)[1]], 22);
    }
    damper(H(566, 645), C(566, 700), inkH);
    text("b_m", C(600, 673), 22);
  });
  piece("housing", H(550, 531), () => {
    shape(
      [H(407, 417), H(693, 417), H(693, 645), H(407, 645)],
      "#fafafa",
      inkH,
      0
    );
  });
  // stator poles, and the field between them
  piece("pole1", H(445, 505), () => {
    shape(
      [
        H(419, 443),
        H(486, 443),
        H(468, 470),
        H(460, 504),
        H(468, 540),
        H(486, 566),
        H(419, 566),
      ],
      EX_PALE,
      inkE,
      1.6
    );
  });
  piece("pole2", H(665, 505), () => {
    shape(
      [
        H(682, 443),
        H(645, 443),
        H(662, 470),
        H(670, 504),
        H(662, 540),
        H(645, 566),
        H(682, 566),
      ],
      EX_PALE,
      inkE,
      1.6
    );
  });
  piece("pole1", H(445, 505), () => text("N", H(438, 506), 25));
  piece("pole2", H(665, 505), () => text("S", H(666, 506), 22));
  const ro = H(565, 521);
  piece("armature", ro, () => {
    disk(ro, 60, "#fff", inkE, 2.4);
    disk(ro, 54, "#fff", inkE, 1.4);
  });
  if (layers.B && has("wires")) {
    c.save();
    path([H(414, 424), H(686, 424), H(686, 638), H(414, 638)], true);
    c.clip();
    drawMotorField(c, (x, y) => H(565 + x, 521 + y), u, {
      al,
      i: ia,
      Lm: mo.props.Lm,
      K: mo.props.K,
      lift: 17,
    });
    c.restore();
  }
  piece("armature", ro, () => {
    // the armature: a loop with a winding on each long side, turned by α
    const a = al + chi;
    const A = (x, y) => [
      ro[0] + u(x) * Math.cos(a) - u(y) * Math.sin(a) * -1,
      ro[1] - u(x) * Math.sin(a) + u(y) * Math.cos(a),
    ];
    const hot = Math.min(1, Math.abs(ia) / 8);
    const wire = `rgb(${Math.round(26 + 190 * hot)},${Math.round(26 + 90 * hot)},26)`;
    line([A(-38, -30), A(38, -30)], 2, wire);
    line([A(-38, 30), A(38, 30)], 2, wire);
    spring(A(-38, -30), A(-38, 30), 6, 7, wire);
    spring(A(38, -30), A(38, 30), 6, 7, wire);
    arrowTo(ro, A(40, -8), EX_INK, 1.6, null, 8);
    disk(ro, 4.5, EX_INK);
    faded(inMotor, () => text("r_m", A(12, -15), 18));
    // the ends of the coil are magnet poles, and swap as its current does
    const pole = motorPoles(al, ia),
      show = Math.min(1, Math.abs(ia) / 4);
    if (layers.B && show > 0.08 && inMotor > 0.5) {
      halo = "rgba(255,255,255,.85)";
      const ink = `rgba(${B_COIL},${show})`;
      for (const x of [-22, 22]) {
        text(pole > 0 ? "N" : "S", A(x, 43), 14, "center", ink, "bold");
        text(pole > 0 ? "S" : "N", A(x, -43), 14, "center", ink, "bold");
      }
      halo = null;
    }
  });
  // commutator (two halves turning with the rotor) and brushes
  piece("brushes", H(565, 594), () => {
    const p = H(565, 594);
    disk(p, 14, "#fff", inkE, 1.8);
    for (const k of [0, Math.PI]) {
      c.beginPath();
      c.arc(
        p[0],
        p[1],
        u(10.5),
        -al - chi + k + 0.25,
        -al - chi + k + Math.PI - 0.25
      );
      c.lineWidth = u(5);
      c.strokeStyle = "#8d8d8d";
      c.stroke();
    }
    for (const [x0, xw] of [
      [534, 498],
      [582, 631],
    ]) {
      shape(
        [H(x0, 587), H(x0 + 15, 587), H(x0 + 15, 601), H(x0, 601)],
        EX_BODY,
        inkE,
        1.4
      );
      line([H(x0 + 7, 601), H(x0 + 4, 616), H(xw, 626)], 1.6, inkE);
      shape(
        [H(xw - 5, 625), H(xw + 5, 625), H(xw + 5, 636), H(xw - 5, 636)],
        EX_BODY,
        inkE,
        1.2
      );
    }
    faded(inMotor, () => {
      text("Brush", H(500, 586), 15, "right", EX_INK, true);
      text("Brush", H(612, 586), 15, "left", EX_INK, true);
      text("Commutator", H(565, 624), 15, "center", EX_INK, true);
      if (layers.labels) {
        arrowTo(H(503, 587), H(532, 591), EX_INK, 1.1, null, 6);
        arrowTo(H(610, 587), H(599, 591), EX_INK, 1.1, null, 6);
      }
    });
  });
  piece("housing", H(550, 531), () =>
    beam([H(412, 422), H(688, 422), H(688, 640), H(412, 640)], 11, inkH, true)
  );
  piece("notes", O, () => {
    const sp = Math.min(1.1, 0.12 + Math.abs(va) / 9),
      d = va > 0 ? -1 : 1;
    if (Math.abs(va) > 0.05)
      turnArrow(
        ro,
        76,
        -Math.PI / 2 - d * sp * 0.6,
        -Math.PI / 2 + d * sp * 0.6
      );
    text("ω_m", H(582, 433), 19);
    const st = Math.min(0.9, Math.abs(ia) / 9),
      e = ia > 0 ? -1 : 1;
    if (st > 0.04)
      turnArrow(
        ro,
        70,
        Math.PI - e * st * 0.6,
        Math.PI + e * st * 0.6,
        "#b7791f"
      );
    faded(inMotor, () => text("τ_m", H(480, 492), 19));
  });
  piece("notes", O, () =>
    faded(inMotor, () => {
      for (const [s, x, y] of [
        ["Stator", 374, 440],
        ["Armature", 374, 486],
        ["coil", 374, 505],
        ["(loop)", 374, 524],
      ])
        text(s, C(x, y), 16, "right", EX_INK, true);
      if (layers.labels)
        arrowTo(C(378, 440), H(405, 450), EX_INK, 1.1, null, 7);
      if (layers.labels) {
        // the leader dips under the N of the pole
        const a = C(378, 490),
          k = H(428, 545),
          b = H(504, 541),
          P = [];
        for (let i = 0; i <= 14; i++) {
          const t = i / 14,
            r = 1 - t;
          P.push([
            r * r * a[0] + 2 * r * t * k[0] + t * t * b[0],
            r * r * a[1] + 2 * r * t * k[1] + t * t * b[1],
          ]);
        }
        line(P, 1.1);
        head(P[12], P[14], EX_INK, 7);
      }
    })
  );

  // ---- the series circuit, in its box
  const lid = () => {
    shape(
      [C(296, 312), C(622, 312), C(622, 394), C(296, 394)],
      "#e6e6e6",
      inkE,
      2.4
    );
    for (const [X, Y] of [
      [308, 324],
      [610, 324],
      [308, 382],
      [610, 382],
    ])
      disk(C(X, Y), 4, "#fff", "#8a8a8a", 1.2);
    for (let k = 0; k < 5; k++)
      line([C(548, 336 + 8 * k), C(592, 336 + 8 * k)], 2, "#8a8a8a");
    text("Supply", C(440, 353), 20, "center", EX_INK, true);
    // two wires to the motor, and a lamp as bright as the current
    for (const x of [434, 466]) line([C(x, 394), H(x, 418)], 2.4, inkE);
    disk(
      C(338, 353),
      9,
      `rgba(214,137,16,${0.12 + 0.88 * Math.min(1, Math.abs(ia) / 6)})`,
      inkE,
      1.6
    );
  };
  {
    const box = [C(290, 306), C(628, 306), C(628, 400), C(290, 400)];
    if (!CartBuild.on) shape(box, inMotor < 1 ? "#f1f1f1" : null, inkE, 0);
    if (!CartBuild.on) faded(1 - inMotor, lid);
  }
  faded(inMotor, () => {
    const open = !!mo.props.open;
    const w0 = 2,
      joins = C(455, 392);
    piece("wires", joins, () =>
      line([C(317, 368), C(317, 347), C(354, 347)], w0, inkE)
    );
    piece("eps", C(317, 381), () => {
      if (mo.props.f) {
        const p = C(317, 381);
        disk(p, 13, "#fff", inkE, 2);
        const P = [];
        for (let i = 0; i <= 12; i++)
          P.push([
            p[0] + u(-8 + (16 * i) / 12),
            p[1] - u(5) * Math.sin((2 * Math.PI * i) / 12),
          ]);
        line(P, 1.6, inkE);
      } else {
        line([C(302, 377), C(332, 377)], 2, inkE);
        line([C(310, 385), C(324, 385)], 4, inkE);
      }
      text("ε", C(288, 380), 28);
    });
    piece("wires", joins, () =>
      line([C(317, 394), C(317, 407), H(434, 407), H(434, 418)], w0, inkE)
    );
    piece("switch", C(369, 347), () => {
      disk(C(354, 347), 3, "#fff", inkE, 1.6);
      disk(C(384, 347), 3, "#fff", inkE, 1.6);
      line([C(356, 346), open ? C(380, 330) : C(384, 346)], 2.4, inkE);
      text("S", C(370, 319), 23);
    });
    const Z = [C(387, 347), C(418, 347)];
    for (let i = 0; i < 6; i++) Z.push(C(422 + i * 8, i % 2 ? 355 : 339));
    Z.push(C(468, 347), C(492, 347));
    piece("res", C(445, 347), () => {
      line(Z, w0, inkE);
      text("R", C(441, 324), 23);
    });
    piece("ind", C(518, 347), () => {
      spring(C(492, 347), C(545, 347), 5, 7, inkE);
      text("L", C(517, 303), 23);
    });
    piece("wires", joins, () => line([C(545, 347), C(581, 347)], w0, inkE));
    // the plates blush with their charge
    const k = Math.min(1, Math.abs(Qe) / 2),
      plus = `rgb(${Math.round(26 + 180 * k)},26,26)`,
      minus = `rgb(26,26,${Math.round(26 + 180 * k)})`;
    piece("cap", C(587, 347), () => {
      line([C(582, 334), C(582, 360)], 3.4, Qe >= 0 ? plus : minus);
      line([C(592, 334), C(592, 360)], 3.4, Qe >= 0 ? minus : plus);
      text("C", C(587, 319), 23);
    });
    piece("wires", joins, () =>
      line(
        [C(592, 347), C(614, 347), C(614, 392), H(466, 392), H(466, 418)],
        w0,
        inkE
      )
    );
    if (has("wires")) {
      drawInductorField(c, C(492, 347), C(545, 347), ia, 8);
      drawCapacitorField(c, (x, y) => C(587 + x, 347 + y), u(1), Qe, 2);
    }
    if (layers.current && has("notes")) {
      const route = [
        [317, 407],
        [317, 347],
        [614, 347],
        [614, 392],
      ].map((p) => C(...p));
      route.unshift(H(434, 418), H(434, 407));
      route.push(H(466, 392), H(466, 418));
      const lens = route
        .slice(1)
        .map((p, i) => Math.hypot(p[0] - route[i][0], p[1] - route[i][1]));
      const total = lens.reduce((a, b) => a + b, 0);
      const ph = (currentPhase.get(mo.id) ?? 0) + ia * dtSim * 0.09;
      currentPhase.set(mo.id, ph);
      for (let j = 0; j < 16; j++) {
        let d = ((((ph + j / 16) % 1) + 1) % 1) * total,
          i = 0;
        while (i < lens.length - 1 && d > lens[i]) d -= lens[i++];
        const t = d / lens[i];
        disk(
          [
            route[i][0] + (route[i + 1][0] - route[i][0]) * t,
            route[i][1] + (route[i + 1][1] - route[i][1]) * t,
          ],
          3.6,
          "#d68910",
          EX_INK,
          0
        );
      }
    }
    if (Math.abs(ia) > 0.05 && has("notes"))
      arrowTo(
        C(ia > 0 ? 565 : 515, 392),
        C(ia > 0 ? 515 : 565, 392),
        "#8a5a00",
        2
      );
    if (!has("notes")) return;
    text(`i_a`, C(484, 404), 19, "left", "#8a5a00");
    text(
      `= ${ia.toFixed(1).replace("-", "−")} A`,
      C(502, 404),
      16,
      "left",
      "#8a5a00",
      true
    );
  });

  if (CartBuild.on)
    piece("lid", C(459, 353), () => {
      shape(
        [C(290, 306), C(628, 306), C(628, 400), C(290, 400)],
        "#f1f1f1",
        inkE,
        0
      );
      lid();
    });

  // ---- k_s, k_0 and the pendulum's support
  const inkS = tint(R.support);
  piece("arm", H(690, 340), () =>
    beam([H(640, 417), H(640, 321), H(790, 321)], 11, inkH)
  );
  piece("support", P0(1080, 313), () => {
    beam([P0(905, 321), P0(1072, 321), P0(1072, 306), P0(1236, 306)], 11, inkS);
    line([P0(1244, 303), P0(1262, 303)], 5, inkS);
  });
  piece("ks", C(848, 321), () => {
    spring(H(790, 321), P0(905, 321), 7, 12, tint(R.ks));
    text("k_s", C(848, 294), 25);
  });
  piece("k0", C(1318, 303), () => {
    spring(P0(1262, 303), C(1372, 303), 7, 11, inkS);
    text("k_0", C(1318, 277), 25);
  });

  // ---- the source on m_c: a thin foil whose nuclei decay, and what the kick does
  function drawSource() {
    const mc = R.mc,
      since = t - (mc.firedAt ?? -1e9),
      go = since >= 0 && since < 1.6 ? since / 1.6 : -1,
      hot = go >= 0 && go < 0.6;
    shape(
      [MC(866, 521), MC(873, 521), MC(873, 559), MC(866, 559)],
      hot ? "#f6ad55" : "#e6c34a",
      inkC,
      1.4
    );
    if (hot) {
      const s = Math.sign(mc.props.p) || 1,
        a = s > 0 ? 962 : 860;
      faded(1 - go / 0.6, () => {
        arrowTo(MC(a, 508), MC(a + 62 * s, 508), "#dd6b20", 4, null, 13);
        text("J_n", MC(a + 30 * s, 490), 23, "center", "#dd6b20");
      });
    }
    if (!mc.recoil) return;
    faded(inMass, () => {
      const d = decayOf(mc.recoil.name),
        [X, Y] = [861, 416];
      line([MC(869, 520), C(800, 462)], 1.2, "#8a8a8a", [4, 4]);
      line([MC(869, 520), C(922, 462)], 1.2, "#8a8a8a", [4, 4]);
      shape(
        [C(712, 366), C(1010, 366), C(1010, 462), C(712, 462)],
        "#fffdf5",
        "#8a8a8a",
        1.4
      );
      text(
        `one nucleus of ${sci(mc.recoil.count, 0)}`,
        C(X, 379),
        14,
        "center",
        "#555",
        true
      );
      // momenta equal and opposite: the light α covers more ground
      const e = go < 0 ? 0 : Math.min(1, go * 1.5);
      if (go < 0) {
        disk(C(X, Y), 17, "#f6d9ae", EX_INK, 1.6);
        text(mc.recoil.name, C(X, Y + 28), 14, "center", EX_INK, true);
      } else {
        const y = C(X - 40 * e, Y),
          al = C(X + 118 * e, Y);
        disk(y, 16, "#f6ad55", EX_INK, 1.6);
        disk(al, 6, "#f6ad55", EX_INK, 1.6);
        text(d.daughter, [y[0], y[1] + u(28)], 14, "center", EX_INK, true);
        text("α", [al[0], al[1] + u(18)], 16);
      }
      text(`Q = ${d.Q.toFixed(3)} MeV`, C(X - 90, Y - 16), 13);
    });
  }

  // ---- m_c between its two springs
  const inkC = tint(R.mc);
  const atMc = MC(912, 540);
  piece("shelf", C(912, 577), () => shelf(C, 812, 1012, 573, 7));
  piece("housing", H(550, 531), () =>
    beam([H(693, 542), H(722, 542)], 8, inkH)
  );
  piece("mc", atMc, () => {
    beam([MC(845, 542), MC(868, 542)], 8, inkC);
    beam([MC(957, 542), MC(975, 542)], 8, inkC);
  });
  piece("kmc", C(783, 542), () => {
    spring(H(722, 542), MC(845, 542), 7, 11, tint(R.kmc));
    text("k_mc", C(775, 514), 25);
  });
  piece("tank", T(1245, 497), () =>
    beam([T(1052, 542), T(1070, 542)], 8, tint(R.tank))
  );
  piece("kc", C(1014, 542), () => {
    spring(MC(975, 542), T(1052, 542), 6, 11, tint(R.kc));
    text("k_c", C(1022, 514), 25);
  });
  piece("mc", atMc, () => {
    for (const x of [888, 938]) disk(MC(x, 566), 6, "#fff", inkC, 2);
    shape(
      [MC(868, 519), MC(957, 519), MC(957, 561), MC(868, 561)],
      EX_BODY,
      inkC,
      2.4
    );
    text("m_c", MC(912, 538), 25);
  });
  piece("foil", MC(869, 540), drawSource);

  // ---- gears on their sprung carrier
  const inkK = tint(R.carrier);
  piece("carrier", G(828, 690), () => {
    shelf(C, 750, 908, 727, 8);
    for (const x of [782, 868]) spring(G(x, 688), C(x, 727), 4, 9, inkK);
    text("k_g", C(812, 708), 21);
    text("k_g", C(898, 708), 21);
  });
  piece("gear1", G(774, 637), () => line([G(774, 637), G(774, 676)], 5, inkG));
  piece("gear2", G(848, 628), () => line([G(848, 628), G(848, 676)], 5, inkG));
  piece("carrier", G(828, 690), () =>
    beam([G(742, 682), G(914, 682)], 11, inkK)
  );
  const teeth = (X, Y, r, N, a) => {
    const p = G(X, Y),
      rr = r * S,
      d = u(5);
    c.beginPath();
    for (let i = 0; i < N; i++)
      for (const [f, s] of [
        [-0.28, -1],
        [-0.16, 1],
        [0.16, 1],
        [0.28, -1],
      ]) {
        const g = -a - chi + ((i + f) * 2 * Math.PI) / N;
        const x = p[0] + (rr + s * d) * Math.cos(g),
          y = p[1] + (rr + s * d) * Math.sin(g);
        i || f !== -0.28 ? c.lineTo(x, y) : c.moveTo(x, y);
      }
    c.closePath();
    c.fillStyle = "#f3f3f3";
    c.fill();
    c.lineWidth = u(2);
    c.strokeStyle = inkG;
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
    const e = [
      p[0] + rr * 0.86 * Math.cos(-0.35 - chi),
      p[1] + rr * 0.86 * Math.sin(-0.35 - chi),
    ];
    arrowTo(p, e, EX_INK, 1.7, null, 8);
    disk(p, 4, EX_INK);
    return p;
  };
  // 13 and 22 teeth: 13/22 is within 0.3 % of r₁/r₂, so they stay in mesh
  const line12 = Math.atan2(9, 74);
  halo = "rgba(243,243,243,.9)";
  piece("gear1", G(774, 637), () => {
    const g1 = teeth(774, 637, gb.props.r1, 13, ga);
    text("r_1", [g1[0] - u(4), g1[1] + u(14)], 18);
  });
  piece("gear2", G(848, 628), () => {
    const g2 = teeth(
      848,
      628,
      gb.props.r2,
      22,
      -ga * (13 / 22) + line12 * (1 + 13 / 22) + Math.PI + Math.PI / 22
    );
    text("r_2", [g2[0], g2[1] - u(18)], 21);
  });
  halo = null;
  piece("ktau", C(722, 628), () => {
    spring(H(693, 622), G(746, 634), 5, 12, inkG, al);
    text("k_τ", C(722, 594), 23);
  });
  piece("shaft", W(Sx(955), 0), () =>
    line([G(848, 688), W(Sx(848), 0.06)], 1.4, "#777", [5, 4])
  );

  // ---- the tank on its four springs, with its water
  const inkT = tint(R.tank);
  piece("kt", C(1245, 330), () => {
    spring(C(1087, 332), T(1087, 397), 5, 10, inkT);
    spring(C(1400, 309), T(1400, 397), 6, 10, inkT);
    spring(T(1114, 598), C(1114, 672), 5, 10, inkT);
    spring(T(1378, 598), C(1378, 672), 5, 10, inkT);
    text("k_t", C(1058, 362), 23);
    text("k_t", C(1430, 356), 23);
    text("k_t", C(1086, 636), 23);
    text("k_t", C(1409, 636), 23);
  });
  piece("water", T(1245, 500), () => {
    if (layers.water) drawWater(m, dtSim, R.tank);
    else
      shape(
        [T(1080, 411), T(1410, 411), T(1410, 588), T(1080, 588)],
        "rgba(111,159,204,.3)",
        EX_INK,
        0
      );
  });
  piece("tank", T(1245, 497), () =>
    beam([T(1075, 397), T(1075, 592), T(1415, 592), T(1415, 397)], 11, inkT)
  );
  piece("water", T(1245, 500), () => {
    text("ρ_w", T(1385, 562), 25);
    // the drawing's level mark, riding on the live surface under it
    const X = 1112,
      rest = 497 - R.tank.props.level * PX,
      w = tanks.get(R.tank.id),
      box = tankBox(R.tank);
    let top = 0;
    if (layers.water && w?.pos) {
      const lx = ((X - 1080) / 330) * box.w;
      for (let i = 0; i < w.pos.length; i += 2)
        if (Math.abs(w.pos[i] - lx) < 0.12) top = Math.max(top, w.pos[i + 1]);
    }
    const now = top ? 588 - top * PX - 2 : rest;
    // eased, so one splashing drop does not make it jump
    R.tank.mark =
      top && R.tank.mark ? R.tank.mark + 0.15 * (now - R.tank.mark) : now;
    const Y = R.tank.mark;
    shape(
      [T(X - 9, Y - 16), T(X + 9, Y - 16), T(X, Y - 1)],
      "#fff",
      EX_INK,
      1.5
    );
    line([T(X - 14, Y), T(X + 14, Y)], 1.4);
    line([T(X - 8, Y + 5), T(X + 8, Y + 5)], 1.2);
  });
  tilt = 0; // the magnets hang by the world's vertical
  halo = "rgba(255,255,255,.7)";

  // ---- the pendulum of magnets
  const { b1, b2, magnet: mg } = R;
  const r0 = posOf(R.support.id),
    r1 = posOf(b1.id),
    r2 = posOf(b2.id);
  const p0 = m.px(...r0),
    p1 = m.px(...r1),
    p2 = m.px(...r2);
  for (const [b, a, z, i] of [
    [b1, r0, p0, 1],
    [b2, r1, p1, 2],
  ]) {
    if (inTank < 0.05 || !has("notes")) continue;
    const th = val(b, "th");
    c.save();
    c.globalAlpha = inTank;
    line([z, m.px(a[0], a[1] - (i === 1 ? 1.15 : 0.8))], 1.4, EX_INK, [6, 4]);
    const P = [];
    const r = i === 1 ? 0.85 : 0.55;
    for (let k = 0; k <= 10; k++)
      P.push(
        m.px(
          a[0] + r * Math.sin((th * k) / 10),
          a[1] - r * Math.cos((th * k) / 10)
        )
      );
    line(P, 1.5);
    text(
      `θ_${i}`,
      m.px(
        a[0] + (i === 1 ? -0.3 : 0.27) + r * Math.sin(th / 2),
        a[1] - (r + (i === 1 ? 0.2 : 0.06)) * Math.cos(th / 2)
      ),
      21
    );
    c.restore();
  }
  piece("b1", p0, () => spring(p0, p1, 11, 9, tint(b1)));
  piece("b2", p1, () => spring(p1, p2, 7, 9, tint(b2)));
  piece("support", P0(1080, 313), () => {
    disk(p0, 9, "#fff", inkS, 3);
    disk(p0, 2.5, EX_INK);
  });
  const side = (a, b, s, d) => {
    const dx = b[0] - a[0],
      dy = b[1] - a[1],
      L = Math.hypot(dx, dy) || 1;
    return [a[0] + dx * s - (dy / L) * u(d), a[1] + dy * s + (dx / L) * u(d)];
  };
  piece("b1", p0, () => text("k_1", side(p0, p1, 0.45, -30), 24));
  piece("b2", p1, () => text("k_2", side(p1, p2, 0.5, 30), 24));
  if (layers.B && has("mag2")) drawNearField(m);
  // the pull between the magnets, from the energy itself
  const FB = magnetPull(mg, r1, r2);
  for (const [b, r, z, i] of [
    [b1, r1, "z1", 1],
    [b2, r2, "z2", 2],
  ]) {
    const f = frameOf(r, chi + val(mg, z));
    const col = tint(b, tint(mg));
    piece("mag" + i, f(0, 0), () => {
      shape(
        [f(-0.36, -0.17), f(0.36, -0.17), f(0.36, 0.17), f(-0.36, 0.17)],
        EX_BODY,
        col,
        2.2
      );
      shape(
        [f(0, -0.17), f(0.36, -0.17), f(0.36, 0.17), f(0, 0.17)],
        "#c4c4c4",
        col,
        1.6
      );
      // the moment points from S to N
      const nx = 0.2 * Math.sign(i === 1 ? mg.props.mu1 : mg.props.mu2);
      text("S", f(-nx, 0), 20);
      text("N", f(nx, 0), 20);
      // beside the magnet, but never through the tank's wall
      const [tx, ty] = toLocal(R.tank.id, ...r);
      const lab = T(
        1245 + PX * Math.max(-1.7, tx - 1.1),
        497 - PX * (ty + 0.1)
      );
      text(`m_${i}`, lab, 25);
    });
    if (!has("notes")) continue;
    const up = [
      m.px(r[0] + 0.5, r[1] + 0.05),
      m.px(r[0] + 0.5, r[1] + 0.05 + 0.05 * b.props.beta * g),
    ];
    arrowTo(up[0], up[1], "#2c7fb8", 2);
    faded(inTank, () =>
      text(`F_b${i}`, m.px(r[0] + 0.85, r[1] + 0.4), 20, "center", "#1f5f8b")
    );
  }
  if (has("notes")) {
    const [tx] = toLocal(R.tank.id, (r1[0] + r2[0]) / 2, 0);
    const mid = [
        (r1[0] + r2[0]) / 2 - Math.min(0.75, Math.max(0.42, tx + 1.75)),
        (r1[1] + r2[1]) / 2,
      ],
      half = Math.min(0.55, 0.12 + FB / 60);
    arrowTo(
      m.px(mid[0], mid[1] - 0.02),
      m.px(mid[0], mid[1] + half),
      "#2c5aa0",
      2
    );
    arrowTo(
      m.px(mid[0], mid[1] + 0.02),
      m.px(mid[0], mid[1] - half),
      "#2c5aa0",
      2
    );
    faded(inTank, () =>
      text("F_B", m.px(mid[0] - 0.33, mid[1]), 22, "center", "#2c5aa0")
    );
  }
  halo = null;
  fixings();
  if (CartBuild.on) CartBuild.over(c);
  return true;
}

/** size of the force between the two dipoles, N: −∂U/∂d by the closed form */
function magnetPull(mg, a, b) {
  const o = sys.opaque.find((x) => x.kind === "dipole" && x.part === mg.id);
  if (!o) return 0;
  const tilt = (L) => L.reduce((s, i) => s + q[i], 0);
  const U = (dx, dy) => {
    const s = dx * dx + dy * dy + 0.0025,
      A = tilt(o.angA),
      B = tilt(o.angB);
    return (
      (1e-7 *
        o.mu[0] *
        o.mu[1] *
        (Math.cos(A - B) * s -
          3 *
            (Math.cos(A) * dx + Math.sin(A) * dy) *
            (Math.cos(B) * dx + Math.sin(B) * dy))) /
      (s * s * Math.sqrt(s))
    );
  };
  const dx = b[0] - a[0],
    dy = b[1] - a[1],
    h = 1e-4;
  return Math.hypot(
    (U(dx + h, dy) - U(dx - h, dy)) / (2 * h),
    (U(dx, dy + h) - U(dx, dy - h)) / (2 * h)
  );
}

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

/** which part of the exam cart a click lands on (null: none) */
function hitExam(cart, at) {
  const R = examParts(cart);
  if (!examWhole(R)) return null;
  const near = (p, r) => Math.hypot(at[0] - p[0], at[1] - p[1]) < r;
  for (const b of [R.b1, R.b2]) if (near(posOf(b.id), 0.3)) return b;
  if (near(posOf(R.support.id), 0.22)) return R.support;
  const inBox = (p, bw, bh, x = 0, y = 0) => {
    const [lx, ly] = toLocal(p.id, ...at);
    return Math.abs(lx - x) < bw && Math.abs(ly - y) < bh;
  };
  if (inBox(R.mc, 0.55, 0.32)) return R.mc;
  if (inBox(R.housing, 0.75, 0.75, 0.18, 0.1)) return R.motor;
  if (inBox(R.housing, 1.72, 1.38)) return R.housing;
  if (inBox(R.cart, 2, 0.6, -5, 1.55)) return R.motor; // its circuit
  if (inBox(R.carrier, 1, 0.55, 0, 0.62)) return R.gearbox;
  if (inBox(R.carrier, 1.05, 0.12)) return R.carrier;
  if (inBox(R.tank, 2.1, 1.25)) return R.tank;
  return null;
}
