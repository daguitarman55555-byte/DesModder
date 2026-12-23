/*
 * The final-exam cart, complete: every coordinate of Part I of Rafael's own
 * solution (18 mechanical ones and the charge, 38 states), built from the same
 * pieces as everything else on the shelf: a cart, five sliding masses (one of them
 * a tank), three springs between them, a motor, a pair of gears, two springs with
 * magnets on them. There is no drawing of it anywhere.
 *
 * The places follow the exam's own picture, with straight walls and with room
 * between things that could touch; check-clear.mjs measures that room while it runs.
 * The exam gives no numbers, so masses, springs and damping are chosen so that every
 * part visibly moves. Places are in metres from the middle of the cart's body.
 */
function examCart(add, state) {
  const g0 = 9.81;
  const put = (p, start) => {
    for (const [slot, v] of Object.entries(start))
      state[`${p.id}:${slot}`] = { q: v, w: 0 };
    return p;
  };
  const cart = put(
    add("cart", {
      props: {
        Rb: 10.05,
        rw: 0.77,
        w: 14.4,
        h: 5.4,
        M: 60,
        b: 60,
        ka: 2400,
        ba: 45,
        h0: 4.25,
        wb: 9,
        mw: 5,
        cx: 0,
        cy: 10.05,
      },
    }),
    { phi: -0.2, h: 3.97, psi: 0.02 }
  );
  /** a sprung mass whose rest place is where the drawing shows it, sag included */
  const mass = (m, k, c, ky, cy, [ox, oy], dir, bw, bh, more = {}, load = m) =>
    add("slider", {
      parent: cart.id,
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
    mass(30, 1300, 14, 2400, 18, [-3.95, -0.25], 2, 1.7, 1.357),
    { u: 0.03, v: sag(30, 2400) }
  );
  const mc = put(
    mass(5, 0, 1.5, 0, 0, [0.3, 0], 0, 0.53, 0.256, {
      p: 10,
      every: 8,
    }),
    {
      u: 0.1,
    }
  );
  // the kick comes from real decays (leak.js); 10¹⁹ or so would not be felt
  if (typeof setRecoil === "function") setRecoil(mc, "Po-210", 1e20);
  const carrier = put(mass(6.5, 1000, 7, 0, 0, [-0.65, -2.05], 1, 1.02, 0.06), {
    u: sag(6.5, 1000) - 0.03,
  });
  const tank = put(
    mass(22, 600, 8, 1300, 14, [4.3, -0.1], 2, 2.08, 1.19, {
      level: 1.02,
    }),
    { u: 0.05, v: sag(22, 1300) }
  );
  const support = put(mass(1.5, 240, 3, 0, 0, [4.2, 2.2], 0, 0.12, 0.12), {
    u: 0,
  });
  const link = (a, b, k, c) =>
    add("link", {
      parent: a.id,
      other: b.id,
      props: { k, c },
    });
  link(housing, support, 130, 1);
  link(housing, mc, 90, 0.6);
  link(mc, tank, 90, 0.6);
  const motor = put(
    add("motor", {
      parent: housing.id,
      props: {
        eps: 30,
        f: 0.155,
        Lm: 0.4,
        Rm: 1.5,
        Cm: 0.6,
        K: 3,
        // of the housing's 30 kg; as wide as it is drawn
        mr: 2.35,
        rr: 0.714,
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
  const wet = { tank: tank.id };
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
