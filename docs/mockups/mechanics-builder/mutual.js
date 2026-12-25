/*
 * What currents, magnets and charges in one kind of part do to those in another. The machines, the
 * circuits, the levitation benches and the vacuum chambers each have their own equations; the fields they
 * make are on one plane, so each feels the others' here, and pushes back.
 *
 * - A coil and a magnet (or iron) on a machine. λ is the flux that the magnet sends through the coil's
 *   turns, b⃗ the coil's field for each ampere: λ = m⃗·b⃗(r⃗), the same number seen from either side. So the
 *   push on every coordinate is i ∂λ/∂q, and the voltage in the coil dλ/dt = Σ ∂λ/∂q · q̇. What one gives
 *   the other takes, to the last joule.
 * - The benches of levitate.js: their magnet feels the field of all that is outside, and what floats and
 *   what holds it pull on the machines' magnets.
 * - A charged dome, and charges in a glass chamber, push the charges of the machines.
 *
 * A bench is a few centimetres wide and a chamber 40, only drawn larger. All distances here are the true
 * ones: from the middle of the bench or chamber on, a centimetre in it is a centimetre.
 */
const Mutual = (() => {
  const MU0 = 4e-7 * Math.PI,
    KE = 8.9875517923e9;
  /** the two ends of a coil for each ampere: [x, y, A·m, half width]. A current the way it is drawn makes the first end north */
  function ends(c) {
    const p = c.props,
      W = Circuit.wind(c),
      l = p.l / 100,
      r = p.d / 200,
      // outside it a long coil is a bar magnet: N A i μ along it, so N A i μ/l at each end
      s = (p.N * Math.PI * r * r * W.mu) / l,
      [a, d] = TURN[(c.r ?? 0) % 4];
    return [1, -1].map((e) => [
      c.x + (e * a * l) / 2,
      c.y + (e * d * l) / 2,
      e * s,
      r,
    ]);
  }
  /** what flows in a coil of the main sheet */
  const coils = () =>
    ckt.comps
      .filter((c) => c.type === "coil")
      .map((c) => ({ c, b: ckt.at?.get(c.id) }))
      .filter((x) => x.b?.S);
  /** field, for an ampere, and its slopes at a point: [Bx, By, ∂xBx, ∂xBy, ∂yBy] */
  function per(poles, x, y) {
    const o = [0, 0, 0, 0, 0];
    for (const [a, b, m, r] of poles) {
      const dx = x - a,
        dy = y - b,
        s = dx * dx + dy * dy + r * r,
        k = (1e-7 * m) / (s * Math.sqrt(s)),
        t = 3 / s;
      o[0] += k * dx;
      o[1] += k * dy;
      o[2] += k * (1 - t * dx * dx);
      o[3] -= k * t * dx * dy;
      o[4] += k * (1 - t * dy * dy);
    }
    return o;
  }

  // ---------------------------------------------------------------- coils and machines
  let ran = null; // the machines whose coordinates were pushed by a coil
  /** iron that nothing magnetises for good; the engine lists it only beside a magnet */
  const irons = new WeakMap();
  function feelers() {
    let L = irons.get(sys);
    if (!L) {
      L = sys.magnetic.map((s) => ({ ...s }));
      for (const p of parts) {
        if (!p.mat || !(p.props.m > 0) || L.some((s) => s.id === p.id))
          continue;
        if (!["ball", "rod", "elastic"].includes(p.type)) continue;
        const M = E.Matter.MATERIALS[p.mat],
          { alpha, most } = E.Matter.pull(M, E.bobSize(p)),
          mu = E.Matter.moment(M, E.bobSize(p));
        // wood and glass feel a millionth of what iron does
        if (!mu && Math.abs(E.Matter.mur(M) - 1) < 1e-3) continue;
        // the engine left it out for there was no magnet, so it has no angle of its own to turn by
        if (!mu) L.push({ id: p.id, mu, ang: [], alpha, most });
      }
      irons.set(sys, L);
    }
    return L;
  }
  /** before the circuit's step: the voltage each magnet makes in each coil by moving */
  function induce(h) {
    list.length = 0;
    if (!N.n || !P?.ext) return;
    const K = coils();
    if (!K.length) return;
    const F = feelers();
    for (const { c, b } of K) {
      const S = b.S;
      let g = null, // ∂λ/∂q for the magnets, and ½ ∂L/∂q for the iron
        G = null,
        more = 0;
      if (F.length) {
        const poles = ends(c),
          i = S.y ?? 0;
        for (const s of F) {
          const at = posOf(s.id);
          if (!at) continue;
          const [bx, by, xx, xy, yy] = per(poles, ...at);
          let th = 0;
          for (const k of s.ang) th += q[k];
          if (s.mu) {
            const mx = s.mu * Math.cos(th),
              my = s.mu * Math.sin(th);
            g ??= new Float64Array(N.n);
            pushOn(s.id, mx * xx + my * xy, mx * xy + my * yy, 1).forEach(
              (v, k) => (g[k] += v)
            );
            for (const k of s.ang) g[k] += mx * by - my * bx;
          } else if (s.alpha) {
            // iron takes the moment α b i, up to what it can hold: the coil gains the inductance α b²
            const B = Math.hypot(bx, by),
              a =
                Math.min(
                  Math.abs(s.alpha),
                  s.most / (B * Math.abs(i) + 1e-30)
                ) * Math.sign(s.alpha);
            G ??= new Float64Array(N.n);
            pushOn(
              s.id,
              a * (bx * xx + by * xy),
              a * (bx * xy + by * yy),
              1
            ).forEach((v, k) => (G[k] += v));
            more += a * B * B;
          }
        }
      }
      let e = 0;
      for (let k = 0; k < N.n; k++)
        e += ((g?.[k] ?? 0) + 2 * i0(S) * (G?.[k] ?? 0)) * w[k];
      // the machines step after the circuit does: their speed half way through, from the last two steps
      const was = S.eWas ?? e;
      S.eWas = e;
      e += (e - was) / 2;
      g = ahead(S, "g", g);
      G = ahead(S, "G", G);
      // a coil with iron near it resists a change of its current a little more
      if (more && h > 0) e += (more * (i0(S) - (S.iWas ?? i0(S)))) / h;
      S.iWas = i0(S);
      // the solver starts from the slope of the current, which jumps with the voltage: L i′ = v − r i − λ′
      S.f -= (e - (S.emf ?? 0)) / b.props.L;
      S.emf = e;
      if (g || G) list.push({ S, g, G });
    }
  }
  /** the same half a step on, from what it was a step ago */
  function ahead(S, name, now) {
    const kept = (S.near ??= {}),
      was = kept[name];
    kept[name] = now;
    return now && was?.length === now.length
      ? now.map((v, k) => v + (v - was[k]) / 2)
      : now;
  }
  const i0 = (S) => S.y ?? 0,
    list = [];
  /** after the circuit's step: its mean current pushes the machines through theirs */
  function push() {
    if (!P?.ext) return;
    if (!list.length) {
      if (ran === P) {
        P.ext.on = ckt.machines.some((c) => c.at);
        P.ext.f.fill(0);
      }
      ran = null;
      return;
    }
    if (!ckt.machines.some((c) => c.at)) P.ext.f.fill(0);
    P.ext.on = true;
    ran = P;
    for (const { S, g, G } of list) {
      const i = S.bar ?? i0(S);
      for (let k = 0; k < N.n; k++)
        P.ext.f[k] += i * (g?.[k] ?? 0) + i * i * (G?.[k] ?? 0);
    }
  }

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
    const out = { charges: [], magnets: [], poles: [], ends: [] };
    for (const c of ckt.comps) {
      if (c === but) continue;
      if (c.type === "dome" && c.S?.Q) out.charges.push([c.x, c.y, c.S.Q]);
      else if (c.type === "coil") {
        const i = ckt.at?.get(c.id)?.S?.y;
        if (i)
          for (const [x, y, m, r] of ends(c)) out.poles.push([x, y, m * i, r]);
      } else if (c.type.startsWith("lev") && levs.has(c.id)) {
        const m = whole(levs.get(c.id)),
          up = c.props.flip ? -1 : 1;
        out.magnets.push({ r: [c.x, c.y], m: [m[0], up * m[2]], bench: c });
        if (m[1]) out.ends.push([c.x, c.y, -up * m[1]]);
      } else if (c.type === "vacuum") {
        const S = Vacuum.sources(c);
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
  return { sources, induce, push, step, per, ends, whole, atBench, MU0, KE };
})();
