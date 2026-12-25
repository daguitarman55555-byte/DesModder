/*
 * What currents, magnets and charges in one kind of part do to those in another. The machines, the
 * circuits, the levitation benches and the vacuum chambers each have their own equations; the fields they
 * make are on one plane, so each feels the others' here, and pushes back.
 *
 * - Coils with magnets, iron and each other, and domes with charges: circuit-fields.js.
 * - The benches of levitate.js: their magnet feels the field of all that is outside, and what floats and
 *   what holds it pull on the machines' magnets.
 * - Charges in a glass chamber push the charges of the machines.
 *
 * A bench is a few centimetres wide and a chamber 40, only drawn larger. All distances here are the true
 * ones: from the middle of the bench or chamber on, a centimetre in it is a centimetre.
 */
const Mutual = (() => {
  // ---------------------------------------------------------------- benches, domes, chambers
  const benches = () => ckt.comps.filter((c) => c.type.startsWith("lev"));
  /** the moment of all that is magnetic on a bench, in its own axes: x, into the page, up */
  function whole(B) {
    const W = B.W,
      s = W.s,
      k = 1 + W.mirror * (W.slab?.top ? 2 : 1),
      up = 1 - W.mirror * (W.slab?.top ? 2 : 1),
      m = [k * W.m * s[6], k * W.m * s[7], up * W.m * s[8]];
    for (const [, , a, I] of W.loops) m[2] += I * Math.PI * a * a;
    if (W.servo) m[2] += W.servo.N * W.i * Math.PI * W.servo.R ** 2;
    const f = W.slab?.kind === "pinned" && !W.slab.warm && W.frozen;
    if (f) {
      m[0] -= W.m * f[6];
      m[1] -= W.m * f[7];
      m[2] += W.m * f[8];
    }
    // a thick sheet of copper answers what moves over it, and no more
    return m;
  }
  /** what else than the machines and the even fields makes a field on the plane */
  function sources(but) {
    const out = { charges: [], domes: [], magnets: [], ends: [] };
    for (const c of ckt.comps) {
      if (c === but) continue;
      if (c.type === "dome" && c.S?.Q) out.domes.push([c.x, c.y, c.S.Q]);
      else if (c.type.startsWith("lev") && levs.has(c.id)) {
        const m = whole(levs.get(c.id)),
          up = c.props.flip ? -1 : 1;
        out.magnets.push({ r: [c.x, c.y], m: [m[0], up * m[2]], bench: c });
        if (m[1]) out.ends.push([c.x, c.y, -up * m[1]]);
      } else if (c.type === "bm") {
        const S = Vacuum.sources(c, but);
        out.charges.push(...S.charges);
        out.ends.push(...S.ends);
      }
    }
    return out;
  }
  /** the field of all the rest at a bench, in its own axes, with its slopes xx, yy, zz, xz */
  function atBench(c) {
    const S = Fields.sources(c),
      up = c.props.flip ? -1 : 1,
      h = 1e-3,
      at = (x, y) => Fields.sum(S, c.x + x, c.y + y),
      o = at(0, 0),
      a = at(h, 0),
      b = at(-h, 0),
      d = at(0, h),
      e = at(0, -h),
      xx = (a[2] - b[2]) / 2 / h,
      zz = (d[3] - e[3]) / 2 / h;
    return {
      B: [o[2], -up * o[4], up * o[3]],
      G: [xx, -xx - zz, zz, (a[3] - b[3] + d[2] - e[2]) / 4 / h],
    };
  }
  /** once a frame: the benches feel the plane, and the machines feel benches, domes and chambers */
  function step(dt) {
    const L = benches();
    for (const c of L) if (levs.has(c.id)) levs.get(c.id).W.outer = atBench(c);
    if (!(dt > 0) || !N.n) return;
    const J = new Float64Array(N.n);
    let any = false;
    const give = (id, x, y) => {
      if (!(Math.abs(x) + Math.abs(y) > 1e-12)) return;
      pushOn(id, x, y, dt).forEach((v, k) => (J[k] += v));
      any = true;
    };
    const S = sources();
    if (S.charges.length)
      for (const p of parts)
        if (p.type === "charge" && p.props.q) {
          const at = posOf(p.parent);
          if (!at) continue;
          const [x, y] = Fields.sum({ charges: S.charges }, ...at);
          give(p.parent, p.props.q * x, p.props.q * y);
        }
    if (S.magnets.length && sys.magnetic.length) {
      const M = P.moments(q),
        h = 1e-3;
      sys.magnetic.forEach((s, n) => {
        const {
            r: [x, y],
            m,
          } = M[n],
          f = (a, b) => {
            const o = Fields.sum({ magnets: S.magnets }, a, b);
            return m[0] * o[2] + m[1] * o[3];
          };
        give(
          s.id,
          (f(x + h, y) - f(x - h, y)) / 2 / h,
          (f(x, y + h) - f(x, y - h)) / 2 / h
        );
        if (s.ang.length) {
          const o = Fields.sum({ magnets: S.magnets }, x, y);
          for (const k of s.ang) J[k] += dt * (m[0] * o[3] - m[1] * o[2]);
        }
      });
    }
    if (!any) return;
    const before = energyNow();
    blow(J);
    Win += energyNow() - before;
  }
  return { sources, step, whole, atBench };
})();
