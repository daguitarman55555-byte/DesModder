/*
 * The final-exam cart, complete: every coordinate of Part I of Rafael's own
 * solution (18 mechanical ones and the charge, 38 states), built from the same
 * parts as everything else. The exam gives no numbers, so the sizes are read
 * off its drawing (84 px to the metre) and the masses, springs and damping are
 * chosen so that every part visibly moves.
 */
const PX = 84;
/** a point of the exam's drawing, in the chassis frame */
const J = (X, Y) => [(X - 883) / PX, (500 - Y) / PX];

function examCart(add, state) {
  const g0 = 9.81;
  const put = (p, start) => {
    for (const [slot, v] of Object.entries(start))
      state[`${p.id}:${slot}`] = { q: v, w: 0 };
    return p;
  };
  const cart = put(
    add("cart", {
      look: "exam",
      props: {
        Rb: 10.05,
        rw: 0.77,
        w: 15,
        h: 6.2,
        M: 60,
        b: 60,
        ka: 2400,
        ba: 45,
        h0: 3.5,
        wb: 9,
        mw: 5,
        cx: 0,
        cy: 10.05,
      },
    }),
    { phi: -0.2, h: 3.22, psi: 0.02 }
  );
  /** a sprung mass whose rest place is where the drawing shows it, sag included */
  const mass = (
    role,
    m,
    k,
    c,
    ky,
    cy,
    [ox, oy],
    dir,
    bw,
    bh,
    more = {},
    load = m
  ) =>
    add("slider", {
      parent: cart.id,
      look: "exam",
      role,
      props: {
        m,
        k,
        c,
        ky,
        cy,
        ox,
        oy:
          oy + (dir === 2 ? (load * g0) / ky : dir === 1 ? (load * g0) / k : 0),
        dir,
        bw,
        bh,
        ...more,
      },
    });
  const sag = (m, k) => -(m * g0) / k;
  const housing = put(
    mass("housing", 30, 1300, 14, 2400, 18, J(550, 531), 2, 1.7, 1.357),
    { u: 0.03, v: sag(30, 2400) }
  );
  const mc = put(
    mass("mc", 5, 0, 1.5, 0, 0, J(912, 540), 0, 0.53, 0.256, {
      p: 10,
      every: 8,
    }),
    {
      u: 0.1,
    }
  );
  // the kick comes from real decays (leak.js); 10¹⁹ or so would not be felt
  if (typeof setRecoil === "function") setRecoil(mc, "Po-210", 1e20);
  const carrier = put(
    mass("carrier", 6.5, 1000, 7, 0, 0, J(828, 682), 1, 1.02, 0.06),
    { u: sag(6.5, 1000) - 0.03 }
  );
  const tank = put(
    mass("tank", 22, 600, 8, 1300, 14, J(1245, 497), 2, 2.08, 1.19, {
      level: 1.02,
    }),
    { u: 0.05, v: sag(22, 1300) }
  );
  const support = put(
    mass("support", 1.5, 240, 3, 0, 0, J(1236, 306), 0, 0.12, 0.12),
    { u: 0 }
  );
  const link = (role, a, b, k, c) =>
    add("link", {
      parent: a.id,
      other: b.id,
      look: "exam",
      role,
      props: { k, c },
    });
  link("ks", housing, support, 130, 1);
  link("kmc", housing, mc, 90, 0.6);
  link("kc", mc, tank, 90, 0.6);
  const motor = put(
    add("motor", {
      parent: housing.id,
      look: "exam",
      props: {
        eps: 30,
        f: 0.155,
        Lm: 0.4,
        Rm: 1.5,
        Cm: 0.6,
        K: 3,
        // 4.8 of the housing's 30 kg
        mr: 4.8,
        rr: 0.5,
        bm: 0.05,
        rho: 0.77,
        ox: 0,
        oy: 0,
      },
    }),
    { Q: 0, al: 0 }
  );
  const gearbox = put(
    add("gearbox", {
      parent: carrier.id,
      other: motor.id,
      look: "exam",
      props: {
        r1: 0.33,
        r2: 0.56,
        m1: 1.5,
        m2: 3,
        kt: 45,
        bt: 0.3,
        kd: 320,
        bd: 2,
      },
    }),
    { ga: 0 }
  );
  const wet = { tank: tank.id, look: "exam" };
  const fluid = { beta: 1.1, mA: 0.7, bf: 1.2 };
  const m1 = put(
    add("elastic", {
      parent: support.id,
      ...wet,
      props: { l0: 1.45, k: 170, m: 3, c: 0.6, ...fluid },
    }),
    { th: 0.38, r: 1.66 }
  );
  const m2 = put(
    add("elastic", {
      parent: m1.id,
      ...wet,
      props: { l0: 1.02, k: 170, m: 3, c: 0.6, ...fluid },
    }),
    { th: 0.5, r: 1.15 }
  );
  put(
    add("magnet", {
      parent: m1.id,
      other: m2.id,
      look: "exam",
      props: { mu1: -3500, mu2: -3500, r1: 0.245, r2: 0.245, bz: 0.02 },
    }),
    { z1: 0, z2: 0 }
  );
  // the drive shaft starts unwound, wherever on the bowl the cart starts
  const st = (s) => state[`${cart.id}:${s}`].q;
  const cw = (10.05 - 0.77) / 0.77;
  const turned = ((cw + 1) * st("phi") + st("psi")) / (0.33 / 0.56);
  state[`${motor.id}:al`].q = turned;
  state[`${gearbox.id}:ga`].q = turned;
  return cart;
}
if (typeof module !== "undefined") module.exports = { examCart };
