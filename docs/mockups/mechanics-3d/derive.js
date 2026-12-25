/*
 * The equations of motion of bodies in space, written with letters. The algebra (exact fractions,
 * sines and cosines of sums) and the printing are the flat builder's own, from its engine.js.
 *
 * Position gives speed, speed gives T, height gives V, and Lagrange does the rest:
 *     d/dt ∂T/∂q' − ∂T/∂q + ∂V/∂q = 0.
 * A ball joint is written in Euler's angles φ, θ, ψ (about z, then x, then z), as books do. Those
 * fail where θ = 0, so the motion on the screen is worked out with quaternions instead; both
 * must agree everywhere else, and check-derive.mjs asks them.
 */
const Derive = ((E) => {
  const { sym, num, add, mul, sub, neg, sq, scale, d } = E,
    zero = () => num(0),
    AX = ["x", "y", "z"],
    vadd = (a, b) => a.map((x, i) => add(x, b[i])),
    rot = (R, v) => R.map((r) => add(...r.map((x, k) => mul(x, v[k])))),
    turnBack = (R, v) =>
      [0, 1, 2].map((k) => add(...R.map((r, i) => mul(r[k], v[i])))),
    times = (A, B) =>
      A.map((r) =>
        [0, 1, 2].map((k) => add(...r.map((x, i) => mul(x, B[i][k]))))
      );
  /** a turn by the angle named q about an axis given by three expressions */
  function turn(axis, q) {
    const c = E.cos(q),
      s = E.sin(q),
      one = sub(num(1), c),
      [x, y, z] = axis,
      k = [
        [zero(), neg(z), y],
        [z, zero(), neg(x)],
        [neg(y), x, zero()],
      ];
    return k.map((r, i) =>
      r.map((e, j) =>
        add(mul(axis[i], axis[j], one), mul(e, s), i === j ? c : zero())
      )
    );
  }
  const unitAxis = (k) => AX.map((_, i) => num(i === k ? 1 : 0));

  /** bodies as in bodies.js; returns the energies, one equation for each coordinate, and values */
  function derive(bodies) {
    const alone = bodies.length === 1,
      values = new Map(), // symbol -> { value, unit, says }
      coords = [],
      letter = (name, i, axis = "") => {
        const low = axis + (alone ? "" : i + 1);
        return low ? `${name}_{${low}}` : name;
      },
      give = (s, value, unit, says) => (
        values.set(s, { value, unit, says }), sym(s)
      ),
      coord = (name, i, says, angle = true) => {
        const q = letter(name, i),
          low = q.slice(name.length);
        const c = {
          q,
          w: `\\dot{${name}}${low}`,
          z: `\\ddot{${name}}${low}`,
          angle,
          part: String(i),
          slot: name,
          label: says,
        };
        coords.push(c);
        return c;
      },
      /** a fixed arrow: a letter for each part of it that is not nothing */
      arrow = (v, name, i, says) => {
        const some = v.map((x) => Math.abs(x) > 1e-12),
          one = some.filter(Boolean).length === 1;
        return v.map((x, k) => {
          if (!some[k]) return zero();
          const e = give(
            letter(name, i, one ? "" : AX[k]),
            Math.abs(x),
            "m",
            one ? says : `${says}, along ${AX[k]}`
          );
          return x < 0 ? neg(e) : e;
        });
      };
    const g = sym("g");
    const T = [],
      V = [],
      at = [];
    bodies.forEach((b, i) => {
      const who = alone ? "the body" : `body ${i + 1}`,
        p = b.parent < 0 ? null : at[b.parent];
      let o,
        R = p ? p.R : [0, 1, 2].map(unitAxis),
        // the turning rate, in the axes of the body itself
        w = p ? p.w : [zero(), zero(), zero()];
      const by = (axis, c) => {
        const Q = turn(axis, c.q);
        R = times(R, Q);
        w = vadd(
          turnBack(Q, w),
          axis.map((x) => mul(x, sym(c.w)))
        );
      };
      if (b.joint === "free")
        o = AX.map((x) => sym(coord(x, i, `middle of ${who}`, false).q));
      else if (p)
        o = vadd(
          p.o,
          rot(
            p.R,
            arrow(
              b.at,
              "l",
              i,
              `from the joint of body ${b.parent + 1} to the joint of ${who}`
            )
          )
        );
      else o = [zero(), zero(), zero()]; // a fixed point: where it is changes no equation
      if (b.joint === "hinge") {
        const n = Math.hypot(...b.axis),
          k = b.axis.findIndex((x) => Math.abs(Math.abs(x) / n - 1) < 1e-12),
          axis =
            k >= 0
              ? unitAxis(k).map((e) => (b.axis[k] < 0 ? neg(e) : e))
              : b.axis.map((x, j) =>
                  x
                    ? give(
                        letter("n", i, AX[j]),
                        x / n,
                        "",
                        `axis of the hinge of ${who}`
                      )
                    : zero()
                );
        by(axis, coord("\\theta", i, `angle of the hinge of ${who}`));
      } else {
        by(
          unitAxis(2),
          coord("\\phi", i, `${who}: the way it leans, about the vertical`)
        );
        by(unitAxis(0), coord("\\theta", i, `${who}: how far it leans`));
        by(
          unitAxis(2),
          coord("\\psi", i, `${who}: turning about its own axis`)
        );
      }
      at.push({ R, w, o });
      const c =
          b.joint === "free"
            ? o
            : vadd(
                o,
                rot(
                  R,
                  arrow(
                    b.mid,
                    "c",
                    i,
                    `from its joint to the middle of mass of ${who}`
                  )
                )
              ),
        m = give(letter("m", i), b.m, "kg", `mass of ${who}`),
        // moments that are the same get the same letter, or nothing would cancel
        same = (x, y) => Math.abs(x - y) <= 1e-12 * Math.max(...b.I),
        I = b.I.map((x, k) => {
          if (x === 0) return zero();
          const twin = b.I.findIndex((y, j) => j !== k && same(x, y));
          const all = b.I.every((y) => same(x, y));
          return give(
            letter("I", i, all ? "" : twin >= 0 ? "\\perp " : AX[k]),
            x,
            "kg·m²",
            `moment of ${who} ${all ? "about any axis" : twin >= 0 ? "across its axis" : `about its ${AX[k]} axis`}, through its middle`
          );
        });
      const v = c.map((e) => E.dt(e, coords));
      T.push(scale(mul(m, add(...v.map(sq))), E.fr(1, 2)));
      T.push(scale(add(...w.map((x, k) => mul(I[k], sq(x)))), E.fr(1, 2)));
      V.push(mul(m, g, c[2]));
    });
    const kinetic = add(...T),
      height = add(...V),
      motion = coords.map((c) =>
        add(E.dt(d(kinetic, c.w), coords), neg(d(kinetic, c.q)), d(height, c.q))
      ),
      rank = new Map(),
      order = new Map();
    [...values.keys(), "g"].forEach(
      (s, i) => (rank.set(s, 0), order.set(s, i))
    );
    coords.forEach((c, i) =>
      [c.q, c.w, c.z].forEach((s, r) => (rank.set(s, r + 1), order.set(s, i)))
    );
    const printer = {
        rank: (s) => rank.get(s) ?? 0,
        order: (s) => order.get(s) ?? 0,
      },
      print = (e) =>
        E.latex(e, printer, { orderByAcc: coords.map((c) => c.z) });
    return { coords, values, T: kinetic, V: height, motion, print };
  }
  /**
   * One free body: Newton for its middle, and Euler's equations for its turning, in the axes of
   * the body. In angles the same would fill pages.
   */
  function thrown(b, g = 9.81) {
    const values = new Map([["m", { value: b.m, unit: "kg", says: "mass" }]]),
      I = b.I.map((x, k) => {
        values.set(`I_{${AX[k]}}`, {
          value: x,
          unit: "kg·m²",
          says: `moment about its own ${AX[k]} axis`,
        });
        return sym(`I_{${AX[k]}}`);
      }),
      w = AX.map((x) => `\\omega_{${x}}`),
      dw = AX.map((x) => `\\dot{\\omega}_{${x}}`),
      motion = [
        ...AX.map((x, k) =>
          add(
            mul(sym("m"), sym(`\\ddot{${x}}`)),
            k === 2 && g ? mul(sym("m"), sym("g")) : zero()
          )
        ),
        ...I.map((e, k) => {
          const [i, j] = [(k + 1) % 3, (k + 2) % 3];
          return add(
            mul(e, sym(dw[k])),
            mul(sub(I[j], I[i]), sym(w[i]), sym(w[j]))
          );
        }),
      ],
      acc = [...AX.map((x) => `\\ddot{${x}}`), ...dw],
      rank = (s) => (acc.includes(s) ? 3 : w.includes(s) ? 2 : 0),
      order = (s) => [...values.keys(), "g", ...w, ...acc].indexOf(s);
    return {
      coords: [],
      values,
      motion,
      print: (e) => E.latex(e, { rank, order }, { orderByAcc: acc }),
    };
  }
  /** the number an expression has when every letter has one */
  const value = (e, at) =>
    e.terms.reduce((s, t) => {
      let x = t.c[0] / t.c[1];
      for (const k of Object.keys(t.m)) x *= at.get(k) ** t.m[k];
      if (t.k !== "1") {
        const a = Object.keys(t.f).reduce((u, k) => u + t.f[k] * at.get(k), 0);
        x *= t.k === "c" ? Math.cos(a) : Math.sin(a);
      }
      return s + x;
    }, 0);
  return { derive, thrown, value };
})(typeof MechEngine !== "undefined" ? MechEngine : globalThis.MechEngine);
if (typeof module !== "undefined") module.exports = Derive;
