/*
 * What is felt at one point of the plane: the electric field of the charges, the magnetic field of
 * the magnets, the air. The same sums the motion uses, with the same small core around each
 * source, so a charge q put there feels q(E⃗ + v⃗ × B⃗).
 */
const Fields = (() => {
  const KE = 8.9875517923e9, // N·m²/C², as in program.ts
    CORE2 = 0.05 ** 2; // m²: a source is not a point, here or in the motion
  /**
   * [Ex, Ey, Bz] of plates or a coil, u: {x0, x1, y0, y1, Ex, Ey, Bz}. Even in the box; outside, the
   * potential is that at the nearest edge, less by 1/(1 + d²/L²), d away and L half the gap: far off
   * E dies as 1/d³, as a dipole's does. The same as edgeTerms in program.ts.
   */
  function even({ x0, x1, y0, y1, Ex = 0, Ey = 0, Bz = 0 }, x, y) {
    const past = (v, a, b) => (v < a ? v - a : v > b ? v - b : 0),
      dx = past(x, x0, x1),
      dy = past(y, y0, y1);
    if (!dx && !dy) return [Ex, Ey, Bz];
    const L = Math.abs(Ex) > Math.abs(Ey) ? (x1 - x0) / 2 : (y1 - y0) / 2,
      k = 1 / (1 + (dx * dx + dy * dy) / (L * L)),
      phi = -Ex * (x - dx - (x0 + x1) / 2) - Ey * (y - dy - (y0 + y1) / 2),
      dk = (-2 * k * k) / (L * L);
    return [
      (dx ? 0 : Ex * k) - phi * dk * dx,
      (dy ? 0 : Ey * k) - phi * dk * dy,
      Bz * k * Math.sqrt(k),
    ];
  }
  /**
   * charges: [x, y, q] · magnets: {r: [x, y], m: [mx, my]} · even: [Ex, Ey, Bz], the same everywhere.
   * boxes: plates and coils whose even field fills a box and dies outside it.
   * coils: a function that gives their [Bx, By] at a place; ends: [x, y, m], magnets that stand upright
   * in the page, seen end-on.
   * Gives [Ex, Ey, Bx, By, Bz]; magnets and coils lie in the plane, so theirs has no part out of it.
   */
  function sum(
    {
      charges = [],
      magnets = [],
      ends = [],
      even: same = [0, 0, 0],
      boxes = [],
      coils,
    },
    x,
    y
  ) {
    let [Ex, Ey, Bz] = same,
      [Bx, By] = coils?.(x, y) ?? [0, 0];
    for (const u of boxes) {
      const [a, b, c] = even(u, x, y);
      Ex += a;
      Ey += b;
      Bz += c;
    }
    for (const [a, b, c] of charges) {
      const dx = x - a,
        dy = y - b,
        s = dx * dx + dy * dy + CORE2,
        k = (KE * c) / (s * Math.sqrt(s));
      Ex += k * dx;
      Ey += k * dy;
    }
    for (const { r, m } of magnets) {
      const dx = x - r[0],
        dy = y - r[1],
        s = dx * dx + dy * dy + CORE2,
        k = 1e-7 / (s * s * Math.sqrt(s)),
        along = 3 * (m[0] * dx + m[1] * dy);
      Bx += k * (along * dx - m[0] * s);
      By += k * (along * dy - m[1] * s);
    }
    for (const [a, b, m] of ends) {
      const s = (x - a) ** 2 + (y - b) ** 2 + CORE2;
      Bz -= (1e-7 * m) / (s * Math.sqrt(s));
    }
    return [Ex, Ey, Bx, By, Bz];
  }
  /** bobs that are magnets by themselves, magnet pairs, and what they make of iron */
  const magnetsNow = () =>
      (N.n ? fieldSources().dip : Locking.dips()).map(({ r, m }) => ({ r, m })),
    coilsNow = () =>
      CoilFields.coils.some((K) => K.c.S.y) ? CoilFields.at : null;
  /** what there is on the sheet now to make a field; `but`: a part that is left out, for what it feels itself */
  function sources(but) {
    const boxes = [],
      charges = [];
    for (const p of parts)
      if (p.type === "efield" || p.type === "bfield") boxes.push(p.props);
      else if (p.type === "charge") {
        const r = posOf(p.parent);
        if (r) charges.push([...r, p.props.q]);
      }
    // the levitation benches, domes and vacuum chambers (mutual.js). Coils are not points: their
    // field is added as it is
    const more = Mutual.sources(but);
    return {
      charges: [...charges, ...more.charges, ...more.domes],
      boxes,
      magnets: [...magnetsNow(), ...more.magnets],
      ends: more.ends,
      coils: coilsNow(),
    };
  }
  /** a tank of water or a tub of any liquid: {walls, top, rho} */
  function vessel(c) {
    if (c.type === "wtank") {
      const T = Hydro.tankOf(c);
      return { ...T, rho: Hydro.RHO };
    }
    if (c.type !== "tub") return null;
    const T = tubOf(c);
    return { ...T, rho: T.level > 0 ? T.kg / (T.W * T.deep * T.level) : 0 };
  }
  /** the one whose walls that place is within */
  const tankAt = (x, y) =>
    ckt.comps.find((c) => {
      const T = vessel(c);
      return T && x > T.x0 && x < T.x0 + T.W && y > T.y0 && y < T.y0 + T.H;
    });
  const depth = (c, y) =>
    ckt.comps.includes(c) ? Math.max(0, vessel(c).top - y) : NaN;
  /** everything a probe standing at x, y can read: [key, name, unit, read, how] */
  function offers(x, y) {
    const S = sources(),
      at = (f) => () => f(sum(sources(), x, y)),
      out = [],
      tank = tankAt(x, y);
    if (tank)
      out.push(
        [
          "pw",
          "pressure of the liquid",
          "Pa",
          () => g * depth(tank, y) * (vessel(tank)?.rho ?? NaN),
        ],
        ["dw", "depth under the surface", "m", () => depth(tank, y)]
      );
    if (S.charges.length || S.boxes.some((u) => u.Ex || u.Ey))
      out.push(
        ["E", "electric field", "V/m", at((v) => Math.hypot(v[0], v[1]))],
        ["Ex", "electric field x", "V/m", at((v) => v[0])],
        ["Ey", "electric field y", "V/m", at((v) => v[1])]
      );
    const lying = S.magnets.length || CoilFields.coils.length;
    const upright = S.ends.length || S.boxes.some((u) => u.Bz);
    if (lying || upright)
      out.push([
        "B",
        "magnetic field",
        "T",
        at((v) => Math.hypot(v[2], v[3], v[4])),
      ]);
    if (lying)
      out.push(
        ["Bx", "magnetic field x", "T", at((v) => v[2])],
        ["By", "magnetic field y", "T", at((v) => v[3])]
      );
    if (upright)
      out.push(["Bz", "magnetic field out of the page", "T", at((v) => v[4])]);
    const wind = () => {
      const [u, v] = Room.flow(x, y);
      return [u + env.wind, v];
    };
    out.push(
      ["Ta", "air temperature", "K", () => Room.temp(x, y), "picture"],
      ["wa", "air speed", "m/s", () => Math.hypot(...wind()), "picture"],
      ["pa", "air pressure", "Pa", () => Room.press(), "picture"]
    );
    return out;
  }
  /** the fields as arrows at that point, for the page: [x, y, colour] with the length left out */
  function arrows(x, y) {
    const [Ex, Ey, Bx, By] = sum(sources(), x, y);
    return [
      [Ex, Ey, "#c0392b"],
      [Bx, By, "#2c5aa0"],
    ].filter(([a, b]) => Math.hypot(a, b) > 0);
  }
  return { sum, even, sources, offers, arrows };
})();
if (typeof module !== "undefined") module.exports = Fields;
