// Balls and boxes in a world made of equations. A curve is a thin solid line with two sides. Its slope,
// curvature and velocity come from the exact derivatives of the equation, so a contact is a constraint
// with a known acceleration, not a stiff spring:
//   gap g = |q − p| − r,  g' = n·(q' − p'),  g'' = n·(q'' − p'') + |w_t|²/|q − p|,  w = q' − p',
// p being the closest point of the curve to q. Between events the motion is integrated by the
// fourth-order Runge–Kutta rule; the instant of a touch, or of slipping turning into rolling, is searched
// for inside the step, so a fast ball does not pass through.
const EquationWorld = (() => {
  const Q = typeof module !== "undefined" ? require("./equation.js") : Equation;
  const { N, V, add, mul } = Q.tree;
  const TOUCH = 1e-7, // m: this close is touching
    CROWD = 4, // contacts held at once; with more, short plain steps are taken
    EVENT = 1e-9, // m, or m/s for slip: how exactly an instant is found
    REST = 0.01, // m/s: slower arrivals do not bounce
    SLOW = 1e-3, // m/s
    STICK = 1e-5, // m/s: slower than this is not slipping
    H = 1 / 240; // s: the longest step
  const THING = ["x", "y", "v_x", "v_y", "theta", "omega"];
  const PARTS = { x: 0, y: 1, turn: 2 };

  /** what the equation of a curve gives at one of its points: p and its derivatives by s and t */
  const jet = () => ({
    px: 0, py: 0, sx: 0, sy: 0, ssx: 0, ssy: 0,
    tx: 0, ty: 0, stx: 0, sty: 0, ttx: 0, tty: 0,
  }); // prettier-ignore

  class World {
    /**
     * things: [{ id, kind: "ball"|"box", x, y, vx, vy, angle, spin, m, r | w, h, rail, spring, drag }]
     * rows:   [{ id, text, role, target, part, mu, e, start }]
     *   role: draw | ground | force | speed | rate | setting
     * sliders: { a: 1 }, settings: { g, k, wind, mu, e }
     */
    constructor({ things = [], rows = [], sliders = {}, settings = {} }) {
      this.t = 0;
      this.settings = { g: 9.81, wind: 0, mu: 0.5, e: 0.5, ...settings };
      this.slots = new Map(["u", "t", ...THING].map((n, i) => [n, i]));
      this.env = new Float64Array(96);
      this.stats = {
        steps: 0,
        events: 0,
        stuck: 0,
        heaps: 0,
        hits: 0,
        feet: 0,
      };
      this.errors = {}; // by row
      this.free = new Set(); // names that need a slider
      this.curves = [];
      this.quantities = []; // { name, value, at }
      this.set = {}; // settings given by an equation
      this.bodies = things.map((d) => this.body(d));
      this.list = []; // the contacts of now
      this.readRows(rows, sliders);
      for (const b of this.bodies) this.snap(b);
    }
    slot(name) {
      if (!this.slots.has(name)) {
        if (this.slots.size > 90) throw new Error("Too many names.");
        this.slots.set(name, this.slots.size);
      }
      return this.slots.get(name);
    }
    body(d) {
      const ball = d.kind !== "box",
        m = d.m ?? 1,
        I = ball ? (m * d.r * d.r) / 2 : (m * (d.w ** 2 + d.h ** 2)) / 12;
      const b = {
        ...d,
        ball,
        m,
        I,
        p: [d.x, d.y, d.angle ?? 0],
        v: [d.vx ?? 0, d.vy ?? 0, d.spin ?? 0],
        inv: d.rail ? [1 / m, 0, 0] : [1 / m, 1 / m, 1 / I],
        a: [0, 0, 0],
        force: [[], [], []],
        rate: [null, null, null],
        speed: [null, null, null],
        path: [null, null, null],
      };
      if (ball) {
        b.corners = [[0, 0]];
        b.round = d.r;
        b.reach = d.r;
      } else {
        const [hx, hy] = [d.w / 2, d.h / 2];
        b.half = [hx, hy];
        b.round = 0.15 * Math.min(hx, hy); // the corners are a little round
        const [cx, cy] = [hx - b.round, hy - b.round];
        b.core = [cx, cy];
        b.corners = [[cx, cy], [-cx, cy], [-cx, -cy], [cx, -cy]]; // prettier-ignore
        b.reach = Math.hypot(hx, hy);
      }
      return b;
    }

    // -------------------------------------------------------- the equations
    readRows(rows, sliders) {
      const read = [],
        functions = {},
        known = new Map(); // constants typed as rows: a = 3
      const fail = (r, e) => (this.errors[r.id] = e.message);
      // functions first: f(x) = … may be used by any row
      for (let turn = 0; turn < 3; turn++)
        for (const r of rows)
          try {
            const q = Q.row(r.text, functions);
            if (
              q.of &&
              q.name &&
              q.tree &&
              !q.rate &&
              !["F", "v"].includes(q.name[0])
            )
              functions[q.name] = { of: q.of, tree: q.tree };
          } catch {
            // said below, once
          }
      for (const r of rows)
        try {
          read.push([r, Q.row(r.text, functions)]);
        } catch (e) {
          fail(r, e);
        }
      // quantities that change in time, and plain constants
      const rates = {};
      for (const [r, q] of read) {
        if (r.role === "rate" && r.part === "own") {
          const n = q.name ?? "q";
          if (THING.includes(n) || n === "t") {
            fail(
              r,
              new Error(`Choose whose ${n} it is, or use another letter.`)
            );
            continue;
          }
          if (rates[n]) {
            fail(r, new Error("Its rate is already given by another row."));
            continue;
          }
          rates[n] = q.tree;
          this.quantities.push({
            name: n,
            value: +(r.start ?? 1),
            row: r.id,
            slot: this.slot(n),
          });
        } else if (
          r.role === "draw" &&
          q.shape === "value" &&
          q.name &&
          !q.rate &&
          !q.of &&
          !Q.names(q.tree).size
        )
          known.set(q.name, Q.compile(q.tree, this.slots)([]));
      }
      this.known = known;
      this.rates = rates;
      const give = (tree, may) => {
        for (const n of Q.names(tree)) {
          if (may.includes(n) || rates[n]) continue;
          if (THING.includes(n))
            throw new Error(
              `${n === "x" || n === "y" ? n : `“${n}”`} means nothing here: this may use ${may.filter((m) => m !== "u").join(", ") || "numbers only"}.`
            );
          if (known.has(n)) {
            this.env[this.slot(n)] = known.get(n);
            continue;
          }
          this.free.add(n);
          this.env[this.slot(n)] = sliders[n] ?? 1;
        }
        return tree;
      };
      const make = (tree) => Q.compile(tree, this.slots);
      for (const q of this.quantities)
        try {
          q.at = make(give(rates[q.name], ["t"]));
        } catch (e) {
          this.errors[q.row] = e.message;
          q.at = () => 0;
          rates[q.name] = N(0);
        }
      /** the whole derivative by time: ∂/∂t, and through every quantity that itself changes */
      const dt = (tree, more = {}) => {
        let s = Q.diff(tree, "t");
        for (const [n, rate] of Object.entries({ ...rates, ...more }))
          s = add(s, mul(Q.diff(tree, n), rate));
        return s;
      };
      for (const [r, q] of read) {
        try {
          if (r.role === "ground") this.curve(r, q, give, make, dt);
          else if (r.role === "draw") {
            if (q.shape !== "value") this.curve(r, q, give, make, dt, true);
          } else if (r.role === "setting") {
            const n = r.part ?? "g";
            this.set[n] = make(give(this.one(q), ["t"]));
          } else if (r.role !== "rate" || r.part !== "own") {
            const b = this.bodies.find((o) => o.id === r.target);
            if (!b) throw new Error("Choose a thing.");
            this.act(b, r, q, give, make, dt);
          }
        } catch (e) {
          fail(r, e);
        }
      }
    }
    one(q) {
      if (q.shape === "F")
        throw new Error(
          "This curve has no single value: write it as something = …."
        );
      if (q.shape === "point")
        throw new Error("One value is needed here, not a point.");
      return q.tree;
    }
    /** an equation that acts on one thing */
    act(b, r, q, give, make, dt) {
      const pairs =
        q.shape === "point"
          ? [["x", q.X], ["y", q.Y]] // prettier-ignore
          : [[r.part ?? "x", this.one(q)]];
      for (const [part, tree] of pairs) {
        const i = PARTS[part] ?? 0;
        const taken = (l) => {
          if (l[i])
            throw new Error(
              `Another row already does this to ${b.name ?? b.id}.`
            );
        };
        if (b.rail && i) throw new Error("It is on a rail along x: choose x.");
        if (r.role === "force")
          b.force[i].push(make(give(tree, ["t", ...THING])));
        else if (r.role === "rate" && r.of === "v") {
          taken(b.rate);
          b.rate[i] = make(give(tree, ["t", ...THING]));
        } else if (
          r.role === "rate" ||
          (r.role === "speed" && r.of !== "place")
        ) {
          taken(b.speed);
          give(tree, ["t", "x", "y", "theta"]);
          b.speed[i] = {
            v: make(tree),
            a: make(dt(tree, { x: V("v_x"), y: V("v_y"), theta: V("omega") })),
          };
          b.inv[i] = 0;
        } else {
          taken(b.path);
          give(tree, ["t"]);
          const v = dt(tree);
          b.path[i] = { p: make(tree), v: make(v), a: make(dt(v)) };
          b.inv[i] = 0;
        }
      }
    }
    /** an equation that is a curve */
    curve(r, q, give, make, dt, only) {
      const c = {
        row: r.id,
        only,
        mu: r.mu ?? this.settings.mu,
        e: r.e ?? this.settings.e,
        lo: () => -Infinity,
        hi: () => Infinity,
        keep: [],
      };
      const tests = (list, by, may) => {
        for (const w of list) {
          const l = Q.put(w.l, by),
            h = Q.put(w.r, by),
            less = w.op[0] === "<",
            isU = (a) => a.k === "v" && a.v === "u",
            has = (a) => ["u", "x", "y"].some((n) => Q.names(a).has(n));
          give(l, may);
          give(h, may);
          if (isU(l) && !has(h)) bound(less ? "hi" : "lo", make(h));
          else if (isU(h) && !has(l)) bound(less ? "lo" : "hi", make(l));
          else {
            const a = make(l),
              b = make(h);
            c.keep.push(less ? (e) => a(e) <= b(e) : (e) => a(e) >= b(e));
          }
        }
      };
      const bound = (k, f) => {
        const was = c[k];
        c[k] =
          k === "lo"
            ? (e) => Math.max(was(e), f(e))
            : (e) => Math.min(was(e), f(e));
      };
      if (q.shape === "F" || q.shape === "value") {
        if (q.shape === "value")
          throw new Error("This is a number, not a curve.");
        const F = give(q.tree, ["x", "y", "t"]),
          Fx = Q.diff(F, "x"),
          Fy = Q.diff(F, "y"),
          Ft = dt(F);
        c.F = [F, Fx, Fy, Q.diff(Fx, "x"), Q.diff(Fx, "y"), Q.diff(Fy, "y"), Ft,
          Q.diff(Ft, "x"), Q.diff(Ft, "y"), dt(Ft)].map(make); // prettier-ignore
        c.moves = !Q.tree.isN(Ft, 0);
        tests(q.where, {}, ["x", "y", "t"]);
      } else {
        const u = V("u");
        let X, Y, by;
        if (q.shape === "y") {
          by = { x: u };
          [X, Y] = [u, Q.put(q.tree, by)];
        } else if (q.shape === "x") {
          by = { y: u };
          [X, Y] = [Q.put(q.tree, by), u];
        } else {
          by = q.of === "t" ? { t: u } : {};
          [X, Y] = [Q.put(q.X, by), Q.put(q.Y, by)];
          for (const n of ["x", "y"])
            if (Q.names(X).has(n) || Q.names(Y).has(n))
              throw new Error(
                `A point (…, …) runs with ${q.of}, not with ${n}.`
              );
        }
        give(X, ["u", "t"]);
        give(Y, ["u", "t"]);
        c.along = q.shape;
        const d = (e) => {
          const s = Q.diff(e, "u"),
            t = dt(e);
          return [e, s, Q.diff(s, "u"), t, Q.diff(t, "u"), dt(t)];
        };
        const [a, b] = [d(X), d(Y)];
        c.moves = !Q.tree.isN(a[3], 0) || !Q.tree.isN(b[3], 0);
        // y = 2 or x = 5: whether it is near is seen at once
        const [flat] = q.shape === "y" ? [b] : [a];
        if (q.shape !== "point" && !Q.names(flat[0]).has("u"))
          c.flat = make(flat[0]);
        c.X = a.map(make);
        c.Y = b.map(make);
        tests(q.where, by, ["u", "x", "y", "t"]);
        if (q.shape === "point") {
          // the domain Desmos gives such a curve unless another is typed
          const none = !q.where.length;
          if (none) {
            bound("lo", () => 0);
            bound("hi", () => 1);
          }
          c.limits = [c.lo(this.env), c.hi(this.env)];
          if (!c.limits.every(Number.isFinite))
            throw new Error(
              "Say from where to where it runs, such as {0 < t < 6.28}."
            );
        }
      }
      this.curves.push(c);
    }

    // ----------------------------------------------------- points of a curve
    at(c, s, o) {
      const e = this.env;
      e[0] = s;
      const [X, Y] = [c.X, c.Y];
      o.px = X[0](e);
      o.py = Y[0](e);
      o.sx = X[1](e);
      o.sy = Y[1](e);
      return o;
    }
    more(c, s, o) {
      const e = this.env;
      e[0] = s;
      const [X, Y] = [c.X, c.Y];
      o.ssx = X[2](e);
      o.ssy = Y[2](e);
      if (c.moves) {
        o.tx = X[3](e);
        o.ty = Y[3](e);
        o.stx = X[4](e);
        o.sty = Y[4](e);
        o.ttx = X[5](e);
        o.tty = Y[5](e);
      }
      return o;
    }
    /** the same for F(x, y) = 0, with s the length along the curve from here */
    implicitJet(c, x, y, o) {
      const e = this.env;
      e[2] = x;
      e[3] = y;
      const F = c.F,
        m = c.moves,
        fx = F[1](e),
        fy = F[2](e),
        fxx = F[3](e),
        fxy = F[4](e),
        fyy = F[5](e),
        ft = m ? F[6](e) : 0,
        fxt = m ? F[7](e) : 0,
        fyt = m ? F[8](e) : 0,
        ftt = m ? F[9](e) : 0;
      const G = Math.hypot(fx, fy),
        nx = fx / G,
        ny = fy / G,
        h = (ax, ay, bx, by) =>
          fxx * ax * bx + fxy * (ax * by + ay * bx) + fyy * ay * by;
      o.px = x;
      o.py = y;
      const sx = (o.sx = -ny),
        sy = (o.sy = nx),
        ss = -h(sx, sy, sx, sy) / G,
        v = -ft / G,
        [tx, ty] = [v * nx, v * ny],
        st = -(h(sx, sy, tx, ty) + fxt * sx + fyt * sy) / G,
        tt = -(h(tx, ty, tx, ty) + 2 * (fxt * tx + fyt * ty) + ftt) / G;
      o.ssx = ss * nx;
      o.ssy = ss * ny;
      o.tx = tx;
      o.ty = ty;
      o.stx = st * nx;
      o.sty = st * ny;
      o.ttx = tt * nx;
      o.tty = tt * ny;
      return o;
    }
    onCurve(c, x, y) {
      // straight to F = 0 along its slope
      const e = this.env;
      for (let i = 0; i < 12; i++) {
        e[2] = x;
        e[3] = y;
        const f = c.F[0](e),
          gx = c.F[1](e),
          gy = c.F[2](e),
          k = f / (gx * gx + gy * gy);
        if (!Number.isFinite(k)) return null;
        x -= k * gx;
        y -= k * gy;
        if (
          Math.abs(k) * Math.hypot(gx, gy) <
          1e-15 * (1 + Math.abs(x) + Math.abs(y))
        )
          break;
      }
      return [x, y];
    }
    kept(c, x, y) {
      if (!c.keep.length) return true;
      const e = this.env;
      e[2] = x;
      e[3] = y;
      return c.keep.every((f) => f(e));
    }

    /**
     * Where the curve is nearest: to a point q (dir null), or furthest into a side of a box whose
     * outward direction is dir. Every local nearest place within R of q is returned, so a ball in a
     * valley has two. Between two samples where the slope of the distance goes from − to + there is
     * one: Newton finds it, halving where Newton would leave the interval.
     */
    feet(c, qx, qy, R, dir) {
      const out = [],
        e = this.env,
        o = this._o ?? (this._o = jet());
      this.stats.feet++;
      const slope = (p) =>
        dir
          ? dir[0] * p.sx + dir[1] * p.sy
          : (p.px - qx) * p.sx + (p.py - qy) * p.sy;
      const take = (s, fixed) => {
        const p = this.at(c, s, jet());
        if (!(Math.hypot(p.px - qx, p.py - qy) <= R)) return;
        if (!this.kept(c, p.px, p.py)) return;
        if (out.some((q) => Math.hypot(q.p.px - p.px, q.p.py - p.py) < 1e-7))
          return;
        this.more(c, s, p);
        out.push({ s, fixed, p });
      };
      if (c.F) {
        const K = 10,
          w = (2 * R) / K,
          v = [];
        for (let i = 0; i <= K; i++)
          for (let j = 0; j <= K; j++) {
            e[2] = qx - R + i * w;
            e[3] = qy - R + j * w;
            v.push(c.F[0](e));
          }
        const tried = [];
        const from = (x, y) => {
          if (tried.some((p) => Math.hypot(p[0] - x, p[1] - y) < 0.7 * w))
            return;
          tried.push([x, y]);
          const f = this.nearF(c, x, y, qx, qy, R, dir);
          if (
            !f ||
            Math.hypot(f.px - qx, f.py - qy) > R ||
            !this.kept(c, f.px, f.py)
          )
            return;
          if (out.some((q) => Math.hypot(q.p.px - f.px, q.p.py - f.py) < 1e-6))
            return;
          out.push({ s: 0, fixed: false, p: f });
        };
        for (let i = 0; i <= K; i++)
          for (let j = 0; j <= K; j++) {
            const a = v[i * (K + 1) + j],
              x = qx - R + i * w,
              y = qy - R + j * w;
            if (i < K) {
              const b = v[(i + 1) * (K + 1) + j];
              if (a <= 0 !== b <= 0) from(x + (w * a) / (a - b), y);
            }
            if (j < K) {
              const b = v[i * (K + 1) + j + 1];
              if (a <= 0 !== b <= 0) from(x, y + (w * a) / (a - b));
            }
          }
        return out;
      }
      let lo = c.lo(e),
        hi = c.hi(e),
        // a window much smaller than a ball holds little of a curve
        K = R < 0.06 ? 4 : R < 0.2 ? 8 : 16;
      const ends = [lo, hi];
      if (
        c.flat !== undefined &&
        Math.abs((c.along === "y" ? qy : qx) - c.flat(e)) > R
      )
        return out;
      if (c.along !== "point") {
        const m = c.along === "y" ? qx : qy;
        lo = Math.max(lo, m - R);
        hi = Math.min(hi, m + R);
      } else K = 128;
      if (!(hi > lo)) return out;
      const w = (hi - lo) / K,
        closed = c.along === "point" && this.closed(c, lo, hi);
      if (c.along === "point") {
        // places along it, kept while it stands still, tell which parts are near enough to look at
        const key = c.moves || c.lo(e) !== c.limits[0] ? this.t : -1;
        if (c.key !== key || c.moves) {
          c.key = key;
          c.px = new Float64Array(K + 1);
          c.py = new Float64Array(K + 1);
          for (let i = 0; i <= K; i++) {
            this.at(c, i === K ? hi : lo + i * w, o);
            c.px[i] = o.px;
            c.py[i] = o.py;
          }
          // all of it is in this rectangle, but for what bulges out between two places
          let long = 0;
          for (let i = 0; i < K; i++)
            long = Math.max(
              long,
              Math.hypot(c.px[i + 1] - c.px[i], c.py[i + 1] - c.py[i])
            );
          c.box = [Math.min(...c.px) - long, Math.max(...c.px) + long,
            Math.min(...c.py) - long, Math.max(...c.py) + long]; // prettier-ignore
        }
        const [l, h, d, u] = c.box;
        if (qx < l - R || qx > h + R || qy < d - R || qy > u + R) return out;
        const ok = (v) => !Number.isNaN(v);
        for (let i = 0; i < K; i++) {
          const [x0, y0, x1, y1] = [c.px[i], c.py[i], c.px[i + 1], c.py[i + 1]];
          const bits = ok(x0 + y0 + x1 + y1);
          if (
            bits &&
            Math.min(
              Math.hypot(x0 - qx, y0 - qy),
              Math.hypot(x1 - qx, y1 - qy)
            ) >
              R + Math.hypot(x1 - x0, y1 - y0)
          )
            continue;
          const a = lo + i * w,
            b = i === K - 1 ? hi : a + w;
          if (i === 0 && !closed && slope(this.at(c, a, o)) >= 0) take(a, true);
          this.between(c, a, b, qx, qy, dir, slope, take);
          if (i === K - 1 && !closed && slope(this.at(c, b, o)) <= 0)
            take(b, true);
        }
        return out;
      }
      let s0 = lo,
        g0 = slope(this.at(c, lo, o));
      if (lo === ends[0] && !closed && g0 >= 0) take(lo, true);
      for (let i = 1; i <= K; i++) {
        const s1 = i === K ? hi : lo + i * w,
          g1 = slope(this.at(c, s1, o));
        this.between(c, s0, s1, qx, qy, dir, slope, take, g0, g1);
        [s0, g0] = [s1, g1];
      }
      if (hi === ends[1] && !closed && g0 <= 0) take(hi, true);
      return out;
    }
    /** looks for a nearest place between s0 and s1, where the slope of the distance is g0 and g1 */
    between(c, s0, s1, qx, qy, dir, slope, take, g0, g1) {
      const o = this._b ?? (this._b = jet());
      g0 ??= slope(this.at(c, s0, o));
      g1 ??= slope(this.at(c, s1, o));
      if (g0 < 0 && g1 >= 0) this.foot(c, s0, s1, qx, qy, dir, slope, take);
      if (Number.isNaN(g0) === Number.isNaN(g1)) return;
      // the curve ends where its formula has no value: that end is a point of it
      const good = Number.isNaN(g0) ? s1 : s0;
      let [a, b] = Number.isNaN(g0) ? [s1, s0] : [s0, s1];
      for (let k = 0; k < 60; k++) {
        const m = (a + b) / 2;
        if (Number.isNaN(slope(this.at(c, m, o)))) b = m;
        else a = m;
      }
      const g = slope(this.at(c, a, o));
      if (a < b ? g <= 0 : g >= 0) take(a, true);
      else {
        // a nearest place between the last good sample and that end
        const [l, h] = [Math.min(good, a), Math.max(good, a)];
        if (slope(this.at(c, l, o)) < 0 && slope(this.at(c, h, o)) >= 0)
          this.foot(c, l, h, qx, qy, dir, slope, take);
      }
    }
    closed(c, lo, hi) {
      const a = this.at(c, lo, jet()),
        b = this.at(c, hi, jet()),
        k = 1e-3 * (1 + Math.hypot(a.px, a.py));
      return (
        Math.hypot(a.px - b.px, a.py - b.py) < k &&
        a.sx * b.sx + a.sy * b.sy > 0
      );
    }
    foot(c, a, b, qx, qy, dir, slope, take) {
      const o = jet();
      let s = (a + b) / 2,
        g = 0;
      const [a0, b0] = [a, b];
      for (let i = 0; i < 80; i++) {
        g = slope(this.at(c, s, o));
        if (g === 0) break;
        if (g < 0) a = s;
        else b = s;
        this.more(c, s, o);
        const d = dir
          ? dir[0] * o.ssx + dir[1] * o.ssy
          : o.sx ** 2 + o.sy ** 2 + (o.px - qx) * o.ssx + (o.py - qy) * o.ssy;
        let n = s - g / d;
        if (!(n > a && n < b) || i > 12) n = (a + b) / 2;
        const done = Math.abs(n - s) <= 3e-15 * (1 + Math.abs(s));
        s = n;
        if (done || b - a <= 1e-15 * (1 + Math.abs(s))) break;
      }
      // where the slope jumps instead of passing 0 there is a corner of the curve
      const size =
          Math.hypot(o.sx, o.sy) *
          (dir ? 1 : Math.hypot(o.px - qx, o.py - qy) + 1e-9),
        jump = Math.abs(slope(this.at(c, s, o))) > 1e-6 * size;
      if (dir && !jump) {
        this.more(c, s, o);
        // a straight side on straight ground is held by its corners
        if (dir[0] * o.ssx + dir[1] * o.ssy < 1e-6 * (o.sx ** 2 + o.sy ** 2))
          return;
      }
      if (jump) {
        const e = 1e-12 * (1 + Math.abs(s));
        take(Math.max(a0, s - e), true);
        take(Math.min(b0, s + e), true);
      } else take(s, false);
    }
    /** along F = 0 to the nearest place, by Newton on the length walked */
    nearF(c, x, y, qx, qy, R, dir) {
      const o = jet();
      let p = this.onCurve(c, x, y),
        far = 0.3 * R,
        was = 0;
      for (let i = 0; i < 60 && p; i++) {
        this.implicitJet(c, p[0], p[1], o);
        if (!Number.isFinite(o.ssx)) return null;
        const g = dir
            ? dir[0] * o.sx + dir[1] * o.sy
            : (p[0] - qx) * o.sx + (p[1] - qy) * o.sy,
          d = dir
            ? dir[0] * o.ssx + dir[1] * o.ssy
            : 1 + (p[0] - qx) * o.ssx + (p[1] - qy) * o.ssy;
        // downhill, never up to a place that is furthest away
        let k = d > 1e-9 ? -g / d : -Math.sign(g) * far;
        // past the place and back again: walk half as far
        if (g * was < 0 && Math.abs(k) >= far / 2) far /= 2;
        was = g;
        k = Math.max(-far, Math.min(far, k));
        if (Math.abs(k) < 1e-15 * (1 + Math.abs(p[0]) + Math.abs(p[1])))
          return d > (dir ? 1e-6 : 0) ? o : null;
        p = this.onCurve(c, p[0] + k * o.sx, p[1] + k * o.sy);
      }
      if (!p) return null;
      this.implicitJet(c, p[0], p[1], o);
      const g = dir
        ? dir[0] * o.sx + dir[1] * o.sy
        : (p[0] - qx) * o.sx + (p[1] - qy) * o.sy;
      return Math.abs(g) < 1e-9 ? o : null;
    }

    // ------------------------------------------------------------- contacts
    /** a point fixed in a body: place and arm */
    pointOf(b, k) {
      const [cx, cy] = b.corners[k];
      if (!cx && !cy) return [b.p[0], b.p[1], 0, 0];
      const c = Math.cos(b.p[2]),
        s = Math.sin(b.p[2]),
        ox = c * cx - s * cy,
        oy = s * cx + c * cy;
      return [b.p[0] + ox, b.p[1] + oy, ox, oy];
    }
    /** the outward direction of side k of a box: 0 right, 1 up, 2 left, 3 down */
    side(b, k) {
      const a = b.p[2] + (k * Math.PI) / 2;
      return [Math.cos(a), Math.sin(a), b.half[k % 2], b.core[(k + 1) % 2]];
    }
    /**
     * Fills in a contact from the state now: n (from the other to a), gap and its rate, slip, and what
     * their second derivatives are apart from the accelerations of the bodies.
     */
    measure(c) {
      const a = c.a,
        b = c.b;
      let ndx, ndy, xdx, xdy, bn;
      let ux = 0,
        uy = 0,
        udx = 0,
        udy = 0;
      if (c.kind === "point-curve" || c.kind === "side-curve") {
        const p = c.foot.p;
        let sd = 0;
        if (c.kind === "point-curve") {
          const [qx, qy, ox, oy] = this.pointOf(a, c.k),
            w = a.v[2],
            qvx = a.v[0] - w * oy,
            qvy = a.v[1] + w * ox;
          let dx = qx - p.px,
            dy = qy - p.py,
            d = Math.hypot(dx, dy);
          if (d < 1e-12) {
            d = Math.hypot(p.sx, p.sy);
            [dx, dy] = [-p.sy, p.sx];
          }
          c.nx = dx / d;
          c.ny = dy / d;
          if (!c.foot.fixed)
            sd =
              (qvx * p.sx +
                qvy * p.sy +
                dx * p.stx +
                dy * p.sty -
                (p.tx * p.sx + p.ty * p.sy)) /
              (p.sx ** 2 + p.sy ** 2 - dx * p.ssx - dy * p.ssy);
          xdx = p.sx * sd + p.tx;
          xdy = p.sy * sd + p.ty;
          const wx = qvx - xdx,
            wy = qvy - xdy,
            wn = wx * c.nx + wy * c.ny;
          ndx = (wx - wn * c.nx) / d;
          ndy = (wy - wn * c.ny) / d;
          c.gap = d - a.round;
          c.rate = wn;
          const ax = p.ssx * sd * sd + 2 * p.stx * sd + p.ttx,
            ay = p.ssy * sd * sd + 2 * p.sty * sd + p.tty;
          bn =
            -w * w * (c.nx * ox + c.ny * oy) +
            (wx * wx + wy * wy - wn * wn) / d -
            (c.nx * ax + c.ny * ay);
        } else {
          const [ex, ey, half] = this.side(a, c.k),
            w = a.v[2],
            edx = -w * ey,
            edy = w * ex,
            Lx = p.px - a.p[0],
            Ly = p.py - a.p[1];
          if (!c.foot.fixed)
            sd =
              -(edx * p.sx + edy * p.sy + ex * p.stx + ey * p.sty) /
              (ex * p.ssx + ey * p.ssy);
          xdx = p.sx * sd + p.tx;
          xdy = p.sy * sd + p.ty;
          c.nx = -ex;
          c.ny = -ey;
          ndx = -edx;
          ndy = -edy;
          c.gap = ex * Lx + ey * Ly - half;
          c.rate =
            ex * (xdx - a.v[0]) + ey * (xdy - a.v[1]) + edx * Lx + edy * Ly;
          bn =
            ex * (p.ssx * sd * sd + 2 * p.stx * sd + p.ttx) +
            ey * (p.ssy * sd * sd + 2 * p.sty * sd + p.tty) +
            2 * (edx * (xdx - a.v[0]) + edy * (xdy - a.v[1])) -
            w * w * (ex * Lx + ey * Ly);
        }
        c.x = p.px;
        c.y = p.py;
        // what the curve is made of at this place: its point of the same s
        ux = p.tx;
        uy = p.ty;
        if (c.curve.F) {
          // F(x, y, t) = 0 says only how the curve moves across itself, so it does not move along itself
          const k = -(-ndy * ux + ndx * uy);
          udx = -c.ny * k;
          udy = c.nx * k;
        } else {
          udx = p.ttx + p.stx * sd;
          udy = p.tty + p.sty * sd;
        }
      } else {
        const [qx, qy, ox, oy] = this.pointOf(a, c.k),
          w = a.v[2],
          qvx = a.v[0] - w * oy,
          qvy = a.v[1] + w * ox,
          W = b.v[2];
        if (c.kind === "point-point") {
          const [kx, ky, rx, ry] = this.pointOf(b, c.j),
            wx = qvx - (b.v[0] - W * ry),
            wy = qvy - (b.v[1] + W * rx),
            dx = qx - kx,
            dy = qy - ky,
            d = Math.hypot(dx, dy) || 1e-12;
          c.nx = dx / d;
          c.ny = dy / d;
          const wn = wx * c.nx + wy * c.ny;
          ndx = (wx - wn * c.nx) / d;
          ndy = (wy - wn * c.ny) / d;
          c.gap = d - a.round - b.round;
          c.rate = wn;
          bn =
            (wx * wx + wy * wy - wn * wn) / d +
            c.nx * (W * W * rx - w * w * ox) +
            c.ny * (W * W * ry - w * w * oy);
        } else {
          const [ex, ey, half] = this.side(b, c.j),
            Lx = qx - b.p[0],
            Ly = qy - b.p[1];
          c.nx = ex;
          c.ny = ey;
          ndx = -W * ey;
          ndy = W * ex;
          c.gap = ex * Lx + ey * Ly - half - a.round;
          c.rate =
            ex * (qvx - b.v[0]) + ey * (qvy - b.v[1]) + ndx * Lx + ndy * Ly;
          bn =
            2 * (ndx * (qvx - b.v[0]) + ndy * (qvy - b.v[1])) -
            W * W * (ex * Lx + ey * Ly) -
            w * w * (ex * ox + ey * oy);
        }
        c.x = qx - a.round * c.nx;
        c.y = qy - a.round * c.ny;
        xdx = qvx - a.round * ndx;
        xdy = qvy - a.round * ndy;
      }
      const tx = -c.ny,
        ty = c.nx,
        Lx = c.x - a.p[0],
        Ly = c.y - a.p[1],
        w = a.v[2];
      let sx = a.v[0] - w * Ly,
        sy = a.v[1] + w * Lx,
        dx = -w * (xdy - a.v[1]),
        dy = w * (xdx - a.v[0]);
      c.an = Lx * c.ny - Ly * c.nx;
      c.at = Lx * ty - Ly * tx;
      if (b) {
        const Mx = c.x - b.p[0],
          My = c.y - b.p[1],
          W = b.v[2];
        sx -= b.v[0] - W * My;
        sy -= b.v[1] + W * Mx;
        dx += W * (xdy - b.v[1]);
        dy -= W * (xdx - b.v[0]);
        c.bn = Mx * c.ny - My * c.nx;
        c.bt = Mx * ty - My * tx;
      } else {
        sx -= ux;
        sy -= uy;
        dx -= udx;
        dy -= udy;
      }
      c.slip = sx * tx + sy * ty;
      c.accN = bn;
      c.accT = -ndy * sx + ndx * sy + tx * dx + ty * dy;
      const i = a.inv,
        j = b?.inv;
      const mass = (ux, uy, l, m) =>
        ux * ux * i[0] + uy * uy * i[1] + l * l * i[2] +
        (b ? ux * ux * j[0] + uy * uy * j[1] + m * m * j[2] : 0); // prettier-ignore
      c.mn = mass(c.nx, c.ny, c.an, c.bn);
      c.mt = mass(tx, ty, c.at, c.bt);
      return c;
    }
    /** follows a contact to where its point is now */
    refresh(c) {
      if (!c.curve) return this.measure(c);
      const f = c.foot,
        [qx, qy, dir] = this.asks(c);
      if (c.curve.F) {
        const p = this.nearF(c.curve, f.p.px, f.p.py, qx, qy, c.a.reach, dir);
        if (p) f.p = p;
      } else {
        const o = f.p;
        this.at(c.curve, f.s, o);
        this.more(c.curve, f.s, o);
        for (let i = 0; i < 8 && !f.fixed; i++) {
          const g = dir
              ? dir[0] * o.sx + dir[1] * o.sy
              : (o.px - qx) * o.sx + (o.py - qy) * o.sy,
            d = dir
              ? dir[0] * o.ssx + dir[1] * o.ssy
              : o.sx ** 2 +
                o.sy ** 2 +
                (o.px - qx) * o.ssx +
                (o.py - qy) * o.ssy;
          if (!(d > 0)) break;
          const s = f.s - g / d;
          if (
            !Number.isFinite(s) ||
            Math.abs(s - f.s) * Math.hypot(o.sx, o.sy) > c.a.reach
          )
            break;
          const done = Math.abs(s - f.s) <= 4e-16 * (1 + Math.abs(s));
          f.s = s;
          this.at(c.curve, s, o);
          this.more(c.curve, s, o);
          if (done) break;
        }
      }
      return this.measure(c);
    }
    asks(c) {
      if (c.kind === "side-curve") {
        const e = this.side(c.a, c.k);
        return [c.a.p[0] + e[0] * e[2], c.a.p[1] + e[1] * e[2], e];
      }
      const q = this.pointOf(c.a, c.k);
      return [q[0], q[1], null];
    }
    /** every contact whose gap is less than far(body) */
    detect(far) {
      const out = [];
      const see = (c, R) => {
        c.pn = 0;
        c.pt = 0;
        this.measure(c);
        if (c.gap < R) out.push(c);
      };
      this.time();
      for (const a of this.bodies) {
        const R = far(a);
        for (const curve of this.curves) {
          if (curve.only) continue;
          const { mu, e } = curve;
          // eight places of a box are looked at only when the whole of it is near
          if (
            !a.ball &&
            !this.feet(curve, a.p[0], a.p[1], a.reach + R, null).length
          )
            continue;
          for (let k = 0; k < a.corners.length; k++) {
            const [qx, qy, ox, oy] = this.pointOf(a, k);
            for (const foot of this.feet(curve, qx, qy, a.round + R, null)) {
              if (!a.ball) {
                // only what lies outside the corner: the sides see the rest
                const dx = foot.p.px - qx,
                  dy = foot.p.py - qy,
                  d = Math.hypot(dx, dy) * 1e-3,
                  c = Math.cos(a.p[2]),
                  s = Math.sin(a.p[2]),
                  [cx, cy] = a.corners[k];
                if (
                  (c * dx + s * dy) * Math.sign(cx) < -d ||
                  (c * dy - s * dx) * Math.sign(cy) < -d
                )
                  continue;
              }
              see(
                { kind: "point-curve", a, b: null, k, curve, foot, mu, e },
                R
              );
            }
          }
          if (a.ball) continue;
          for (let k = 0; k < 4; k++) {
            const [ex, ey, half, len] = this.side(a, k),
              qx = a.p[0] + ex * half,
              qy = a.p[1] + ey * half;
            for (const foot of this.feet(curve, qx, qy, len + R, [ex, ey])) {
              const dx = foot.p.px - qx,
                dy = foot.p.py - qy;
              if (
                Math.abs(ex * dy - ey * dx) > len ||
                ex * dx + ey * dy < -0.5 * half
              )
                continue;
              see({ kind: "side-curve", a, b: null, k, curve, foot, mu, e }, R);
            }
          }
        }
      }
      const { mu, e } = this.settings;
      const B = this.bodies;
      for (let i = 0; i < B.length; i++)
        for (let j = i + 1; j < B.length; j++) {
          const R = far(B[i]) + far(B[j]);
          if (
            Math.hypot(B[i].p[0] - B[j].p[0], B[i].p[1] - B[j].p[1]) >
            B[i].reach + B[j].reach + R
          )
            continue;
          if (B[i].ball && B[j].ball) {
            see(
              { kind: "point-point", a: B[i], b: B[j], k: 0, j: 0, mu, e },
              R
            );
            continue;
          }
          for (const [a, b] of [
            [B[i], B[j]],
            [B[j], B[i]],
          ]) {
            // the points of a against the box b
            if (b.ball) continue;
            const c = Math.cos(b.p[2]),
              s = Math.sin(b.p[2]);
            for (let k = 0; k < a.corners.length; k++) {
              const [qx, qy] = this.pointOf(a, k),
                dx = qx - b.p[0],
                dy = qy - b.p[1],
                lx = c * dx + s * dy,
                ly = c * dy - s * dx,
                ox = Math.abs(lx) - b.core[0],
                oy = Math.abs(ly) - b.core[1];
              if (ox > 0 && oy > 0) {
                const n = lx > 0 ? (ly > 0 ? 0 : 3) : ly > 0 ? 1 : 2;
                see({ kind: "point-point", a, b, k, j: n, mu, e }, R);
              } else {
                const n = ox > oy ? (lx > 0 ? 0 : 2) : ly > 0 ? 1 : 3;
                see({ kind: "point-side", a, b, k, j: n, mu, e }, R);
              }
            }
          }
        }
      return out;
    }

    // ------------------------------------------------------------ the forces
    time() {
      this.env[1] = this.t;
      for (const q of this.quantities) this.env[q.slot] = q.value;
    }
    own(b) {
      const e = this.env;
      e[2] = b.p[0];
      e[3] = b.p[1];
      e[4] = b.v[0];
      e[5] = b.v[1];
      e[6] = b.p[2];
      e[7] = b.v[2];
      return e;
    }
    value(name) {
      this.time();
      return this.set[name] ? this.set[name](this.env) : this.settings[name];
    }
    /** a body whose place or speed an equation gives is put there */
    snap(b) {
      this.time();
      for (let i = 0; i < 3; i++) {
        if (b.path[i]) {
          b.p[i] = b.path[i].p(this.env);
          b.v[i] = b.path[i].v(this.env);
        }
        if (b.speed[i]) b.v[i] = b.speed[i].v(this.own(b));
      }
    }
    /** the acceleration of b with nothing touching it; the forces are kept to be drawn */
    freely(b) {
      const g = this.value("g"),
        e = this.own(b);
      const F = [0, -b.m * g, 0];
      b.forces = [["weight", 0, -b.m * g]];
      const push = (what, x, y) => {
        F[0] += x;
        F[1] += y;
        b.forces.push([what, x, y]);
      };
      if (b.spring) {
        const s = b.spring,
          k = this.set.k ? this.set.k(e) : s.k,
          dx = b.p[0] - s.x,
          dy = b.p[1] - s.y,
          d = Math.hypot(dx, dy) || 1e-12,
          along = (dx * b.v[0] + dy * b.v[1]) / d,
          f = -(k * (d - s.L) + (s.c ?? 0) * along);
        push("spring", (f * dx) / d, (f * dy) / d);
      }
      const wind = this.set.wind ? this.set.wind(e) : this.settings.wind;
      if (this.set.wind || wind) {
        // the push of air on what stands in it: ½ρ(C_d A)·|w|w, ρ = 1.2 kg/m³
        const wx = wind - b.v[0],
          wy = -b.v[1],
          k = 0.6 * (b.drag ?? 0.3) * Math.hypot(wx, wy);
        push("wind", k * wx, k * wy);
      }
      const put = [0, 1, 2].map((i) =>
        b.force[i].reduce((s, f) => s + f(e), 0)
      );
      if (put[0] || put[1] || b.force[0].length || b.force[1].length)
        push("F", put[0], put[1]);
      F[2] += put[2];
      for (let i = 0; i < 3; i++)
        b.a[i] = b.path[i]
          ? b.path[i].a(e)
          : b.speed[i]
            ? b.speed[i].a(e)
            : b.rate[i]
              ? b.rate[i](e)
              : F[i] * b.inv[i];
    }
    /**
     * The pushes of the contacts, all at once: none pulls, and friction is at most μ times the push
     * (Coulomb). move(b) is the acceleration, or the change of velocity, that they add to; c.N and c.T
     * are what is there without it. A few sweeps, one contact after another, tell which contacts push
     * and which stick; for those the equations are linear and are solved exactly. The answer is taken
     * only if it keeps every one of the conditions, else the sweeps go on.
     */
    solve(list, move, sliding) {
      const n = list.length,
        m = 2 * n;
      // rows 2i: the push of contact i; 2i + 1: its friction
      const J = [];
      for (const c of list) {
        J.push([c.a, c.b, c.nx, c.ny, c.an, c.bn ?? 0]);
        J.push([c.a, c.b, -c.ny, c.nx, c.at, c.bt ?? 0]);
      }
      const A = new Float64Array(m * m),
        q = new Float64Array(m),
        z = new Float64Array(m);
      for (let r = 0; r < m; r++) {
        const [a, b, x, y, la, lb] = J[r],
          u = move(a),
          c = list[r >> 1];
        q[r] = x * u[0] + y * u[1] + la * u[2] + (r % 2 ? c.T : c.N);
        if (b) {
          const v = move(b);
          q[r] -= x * v[0] + y * v[1] + lb * v[2];
        }
        z[r] = r % 2 ? c.pt : c.pn;
        for (let s = 0; s <= r; s++) {
          const [d, e, X, Y, ld, le] = J[s];
          let k = 0;
          if (a === d)
            k += x * X * a.inv[0] + y * Y * a.inv[1] + la * ld * a.inv[2];
          if (b && b === e)
            k += x * X * b.inv[0] + y * Y * b.inv[1] + lb * le * b.inv[2];
          if (e && a === e)
            k -= x * X * a.inv[0] + y * Y * a.inv[1] + la * le * a.inv[2];
          if (b && b === d)
            k -= x * X * b.inv[0] + y * Y * b.inv[1] + lb * ld * b.inv[2];
          A[r * m + s] = A[s * m + r] = k;
        }
      }
      const left = (r, w) => {
        let v = q[r];
        for (let s = 0; s < m; s++) v += A[r * m + s] * w[s];
        return v;
      };
      let size = 0;
      for (const v of q) size = Math.max(size, Math.abs(v));
      const tol = 1e-10 * size + 1e-15;
      const sweep = () => {
        let most = 0;
        for (let i = 0; i < n; i++) {
          const r = 2 * i,
            c = list[i],
            k = A[r * m + r],
            l = A[(r + 1) * m + r + 1];
          if (!(k > 0)) continue;
          const pn = Math.max(0, z[r] - left(r, z) / k);
          most = Math.max(most, Math.abs(pn - z[r]) * k);
          z[r] = pn;
          const max = c.mu * pn;
          let pt = 0;
          if (sliding && c.way) pt = -c.way * max;
          else if (l > 0)
            pt = Math.max(-max, Math.min(max, z[r + 1] - left(r + 1, z) / l));
          most = Math.max(most, Math.abs(pt - z[r + 1]) * l);
          z[r + 1] = pt;
        }
        return most;
      };
      const exact = () => {
        // the unknown ones, and how friction at its limit follows its push
        const free = [],
          tied = new Float64Array(n);
        for (let i = 0; i < n; i++) {
          if (!(z[2 * i] > 0)) continue;
          free.push(2 * i);
          const max = list[i].mu * z[2 * i],
            pt = z[2 * i + 1];
          if (sliding && list[i].way) tied[i] = -list[i].way * list[i].mu;
          else if (max > 0 && Math.abs(pt) < max * (1 - 1e-9))
            free.push(2 * i + 1);
          else if (max > 0) tied[i] = Math.sign(pt) * list[i].mu;
        }
        const k = free.length,
          w = Float64Array.from(z);
        for (let i = 0; i < n; i++)
          if (tied[i]) w[2 * i + 1] = tied[i] * w[2 * i];
        if (k) {
          const M = free.map((r) => {
            const row = free.map((s) => {
              let v = A[r * m + s];
              if (!(s % 2) && tied[s >> 1])
                v += A[r * m + s + 1] * tied[s >> 1];
              return v;
            });
            row.push(-left(r, w));
            return row;
          });
          // two corners and a wall can share a load in many ways: the share the sweeps found stays
          for (let i = 0; i < k; i++)
            M[i][i] += 1e-11 * A[free[i] * m + free[i]];
          for (let i = 0; i < k; i++) {
            let p = i;
            for (let j = i + 1; j < k; j++)
              if (Math.abs(M[j][i]) > Math.abs(M[p][i])) p = j;
            [M[i], M[p]] = [M[p], M[i]];
            if (!M[i][i]) return false;
            for (let j = i + 1; j < k; j++) {
              const f = M[j][i] / M[i][i];
              if (f) for (let l = i; l <= k; l++) M[j][l] -= f * M[i][l];
            }
          }
          for (let i = k - 1; i >= 0; i--) {
            let v = M[i][k];
            for (let j = i + 1; j < k; j++) v -= M[i][j] * M[j][k];
            M[i][k] = v / M[i][i];
          }
          free.forEach((r, i) => (w[r] += M[i][k]));
          for (let i = 0; i < n; i++)
            if (tied[i]) w[2 * i + 1] = tied[i] * w[2 * i];
        }
        for (let i = 0; i < n; i++) {
          const r = 2 * i,
            N = left(r, w),
            T = left(r + 1, w),
            k = A[r * m + r],
            l = A[(r + 1) * m + r + 1];
          if (!(k > 0)) continue;
          if (!(w[r] * k >= -tol) || !(N >= -tol) || (w[r] > 0 && N > tol))
            return false;
          if (sliding && list[i].way) continue;
          const max = list[i].mu * w[r];
          if (Math.abs(w[r + 1]) * l > max * l + tol) return false;
          if (tied[i] && T * Math.sign(tied[i]) > tol) return false;
          if (!tied[i] && l > 0 && w[r] > 0 && max > 0 && Math.abs(T) > tol)
            return false;
        }
        z.set(w);
        return true;
      };
      for (let turn = 0; turn < 25; turn++) {
        let most = 0;
        for (let i = 0; i < 6; i++) most = sweep();
        if (exact() || most <= tol) break;
      }
      for (let r = 0; r < m; r++) {
        const [a, b, x, y, la, lb] = J[r],
          p = r % 2 ? z[r] : Math.max(0, z[r]);
        if (r % 2) list[r >> 1].pt = p;
        else list[r >> 1].pn = p;
        const u = move(a);
        u[0] += p * x * a.inv[0];
        u[1] += p * y * a.inv[1];
        u[2] += p * la * a.inv[2];
        if (!b) continue;
        const v = move(b);
        v[0] -= p * x * b.inv[0];
        v[1] -= p * y * b.inv[1];
        v[2] -= p * lb * b.inv[2];
      }
    }
    /** the rates of everything, with these contacts held */
    rates_(active) {
      this.time();
      for (const b of this.bodies) this.freely(b);
      this.time();
      for (const c of active) {
        this.refresh(c);
        c.N = c.accN;
        c.T = c.accT + 20 * c.slip;
      }
      if (active.length) this.solve(active, (b) => b.a, true);
      const out = [];
      for (const b of this.bodies) out.push(...b.v, ...b.a);
      this.time();
      for (const q of this.quantities) out.push(q.at(this.env));
      return out;
    }
    save() {
      const s = [this.t];
      for (const b of this.bodies) s.push(...b.p, ...b.v);
      for (const q of this.quantities) s.push(q.value);
      return s;
    }
    load(s, d, h = 0) {
      this.t = s[0] + h;
      let i = 1;
      const v = () => {
        const x = s[i] + (d ? d[i - 1] * h : 0);
        i++;
        return x;
      };
      for (const b of this.bodies) {
        for (let k = 0; k < 3; k++) b.p[k] = v();
        for (let k = 0; k < 3; k++) b.v[k] = v();
      }
      for (const q of this.quantities) q.value = v();
    }
    /** one Runge–Kutta step from the saved state s */
    runge(s, h, active) {
      this.load(s);
      const k1 = this.rates_(active);
      this.load(s, k1, h / 2);
      const k2 = this.rates_(active);
      this.load(s, k2, h / 2);
      const k3 = this.rates_(active);
      this.load(s, k3, h);
      const k4 = this.rates_(active);
      this.load(
        s,
        k1.map((a, i) => (a + 2 * k2[i] + 2 * k3[i] + k4[i]) / 6),
        h
      );
      for (const b of this.bodies) this.snap(b);
    }

    // ------------------------------------------------------------- the steps
    bounce(list) {
      // in the plain steps of a heap, what is let go for one step comes back at about g·h: no blow
      const rest = this.loose ? 0.05 : REST;
      if (!list.some((c) => c.rate < -1e-13)) return;
      for (const c of list) {
        c.pn = c.pt = 0;
        c.N = c.rate < -rest ? c.rate * (1 + c.e) : c.rate;
        c.T = c.slip;
        if (c.rate < -rest) {
          this.stats.hits++;
          this.heard?.(c, -c.rate); // for the sound of it (acoustics.js only listens)
        }
      }
      for (const b of this.bodies) b.dv = [0, 0, 0];
      this.solve(list, (b) => b.dv, false);
      for (const b of this.bodies)
        for (let i = 0; i < 3; i++) b.v[i] += b.dv[i];
      for (const c of list) this.measure(c);
    }
    same(c, d) {
      return (
        c.kind === d.kind && c.a === d.a && c.b === d.b && c.k === d.k && c.j === d.j &&
        c.curve === d.curve && Math.hypot(c.x - d.x, c.y - d.y) < 0.3 * c.a.round + 0.01 &&
        c.nx * d.nx + c.ny * d.ny > 0.9
      ); // prettier-ignore
    }
    /** the fastest a curve moves near a body */
    swift(b, c, R) {
      if (!c.moves) return 0;
      const e = this.env;
      let most = 0;
      this.time();
      if (c.F) {
        for (let i = -1; i <= 1; i++)
          for (let j = -1; j <= 1; j++) {
            e[2] = b.p[0] + i * R;
            e[3] = b.p[1] + j * R;
            const v = Math.abs(c.F[6](e)) / Math.hypot(c.F[1](e), c.F[2](e));
            if (v < 1e3) most = Math.max(most, v);
          }
        return most;
      }
      let lo = c.lo(e),
        hi = c.hi(e);
      if (c.along !== "point") {
        const m = b.p[c.along === "y" ? 0 : 1];
        lo = Math.max(lo, m - R);
        hi = Math.min(hi, m + R);
      }
      for (let i = 0; i <= 12; i++) {
        e[0] = lo + ((hi - lo) * i) / 12;
        const v = Math.hypot(c.X[3](e), c.Y[3](e));
        if (v < 1e4) most = Math.max(most, v);
      }
      return most;
    }
    /** goes on by at most h; returns how far it went */
    step(h) {
      this.stats.steps++;
      // short steps only where something is near enough to be reached
      const g = Math.abs(this.value("g")),
        speed = new Map();
      for (const b of this.bodies) {
        const own =
          Math.hypot(b.v[0], b.v[1]) +
          Math.abs(b.v[2]) * (b.ball ? 0 : b.reach) +
          (g + Math.hypot(b.a[0], b.a[1])) * h;
        // a curve that strikes it sends it off at up to twice its own speed
        let most = 0;
        for (const c of this.curves)
          if (!c.only)
            most = Math.max(most, this.swift(b, c, b.reach + own * h));
        speed.set(b, own + 2 * most);
      }
      const near = this.detect((b) => speed.get(b) * h + 0.05 * b.round);
      // what is touching now, and the blows
      const list = near.filter((c) => c.gap <= (this.loose ? 1e-5 : TOUCH));
      this.bounce(list);
      // one that parts more slowly than SLOW is still held: whether it is pushed or let go is for the
      // forces to say. Else things in a heap would tap each other a million times a second.
      const active = list.filter((c) => c.rate <= SLOW);
      for (const c of active) {
        c.pn = c.pt = 0;
        // which way it slips, for this step: the step ends where that changes
        c.way = Math.abs(c.slip) > STICK ? Math.sign(c.slip) : 0;
      }
      for (const c of near) {
        if (active.includes(c)) continue;
        const v = speed.get(c.a) + (c.b ? speed.get(c.b) : 0),
          r = Math.min(c.a.round, c.b?.round ?? Infinity);
        h = Math.min(h, (0.4 * r) / v);
      }
      this.loose = active.length > CROWD || this.t < (this.plain ?? 0);
      if (this.loose) return this.heap(Math.min(h, H / 2), active);
      const s = this.save(),
        first = active.map((c) => c.foot && { ...c.foot, p: { ...c.foot.p } });
      let seen = [];
      const run = (d) => {
        active.forEach((c, i) => {
          if (c.foot) c.foot = { ...first[i], p: { ...first[i].p } };
          c.pn = c.pt = 0;
        });
        this.runge(s, d, active);
        this.time();
        for (const c of active) this.refresh(c);
        seen = this.detect((b) => 0.01 * b.round);
        let low = Infinity;
        for (const c of seen) {
          const held = active.find((q) => this.same(c, q));
          if (held && (held.pn > 0 || c.gap > -EVENT)) continue;
          low = Math.min(low, c.gap);
        }
        for (const c of active)
          if (c.way && c.pn > 0) low = Math.min(low, c.slip * c.way);
        return low;
      };
      let went = h;
      if (run(h) < -EVENT) {
        this.stats.events++;
        // a dozen instants within 0.1 s is chatter: plain steps for the next 0.1 s
        const last = (this.instants ??= []);
        last.push(this.t);
        if (last.length > 12 && last.shift() > this.t - 0.1) {
          this.plain = this.t + 0.1;
          this.instants = [];
        }
        let lo = 0,
          hi = h,
          glo = null,
          ghi = null;
        for (let i = 0; i < 60; i++) {
          let m = (lo + hi) / 2;
          if (glo !== null && ghi !== null && i % 3) {
            const k = lo + ((hi - lo) * glo) / (glo - ghi);
            if (k > lo && k < hi) m = k;
          }
          const v = run(m);
          went = m;
          if (v < -EVENT) {
            hi = m;
            ghi = v;
          } else {
            lo = m;
            glo = v;
            if (v <= EVENT || hi - lo < 1e-13) break;
          }
        }
        if (went !== lo) run((went = lo));
        if (went < 1e-11) {
          // several things at one instant that cannot be told apart: go on, and put right after
          this.stats.stuck++;
          went = Math.min(h, 2e-4);
          run(went);
        }
      }
      this.settle(active, seen);
      this.list = active.filter((c) => c.pn > 0);
      return went;
    }
    /**
     * A heap has many small slips a second, and to look for the instant of each is wasted. With more than
     * CROWD contacts held, or after a dozen instants within 0.1 s, one short step of h with the blows that keep every contact is taken instead:
     * right to first order in h, where the search above is right to fourth.
     */
    heap(h, active) {
      this.stats.heaps++;
      this.time();
      for (const b of this.bodies) {
        this.freely(b);
        b.dv = b.a.map((a) => a * h);
      }
      this.time();
      for (const c of active) {
        this.refresh(c);
        c.N = c.rate + c.accN * h;
        c.T = c.slip + c.accT * h;
      }
      this.solve(active, (b) => b.dv, false);
      const rates = this.quantities.map((q) => q.at(this.env));
      for (const b of this.bodies)
        for (let i = 0; i < 3; i++) {
          b.p[i] += h * (b.v[i] + b.dv[i] / 2);
          b.v[i] += b.dv[i];
        }
      this.quantities.forEach((q, i) => (q.value += h * rates[i]));
      this.t += h;
      for (const b of this.bodies) this.snap(b);
      this.time();
      for (const c of active) this.refresh(c);
      this.settle(
        active,
        this.detect((b) => 0.01 * b.round)
      );
      // blows to forces, to be drawn
      for (const c of active) {
        c.pn /= h;
        c.pt /= h;
      }
      this.list = active.filter((c) => c.pn > 0);
      return h;
    }
    /** takes out what the step left over: a gap of 1e-10 m, a speed into the ground of 1e-12 m/s */
    settle(active, seen) {
      const held = active.filter((c) => c.pn > 0 && Math.abs(c.gap) < 1e-3),
        deep = seen.filter(
          (c) => c.gap < -EVENT && !held.some((d) => this.same(c, d))
        );
      // one after another disturbs the ones before, so round again until all are right
      const all = [...held, ...deep];
      this.time();
      for (let turn = 0; turn < 12; turn++) {
        let most = 0;
        for (const c of all) {
          if (turn) this.refresh(c);
          if (!(c.mn > 0) || (turn && c.gap > 0 && !held.includes(c))) continue;
          most = Math.max(most, Math.abs(c.gap));
          const k = -c.gap / c.mn;
          for (const [b, s, l] of [
            [c.a, 1, c.an],
            [c.b, -1, c.bn],
          ]) {
            if (!b) continue;
            b.p[0] += s * k * b.inv[0] * c.nx;
            b.p[1] += s * k * b.inv[1] * c.ny;
            b.p[2] += s * k * b.inv[2] * l;
          }
        }
        if (all.length < 2 || most < 1e-10) break;
      }
      // something heavy on something light: such rounds hardly move it, so all at once
      for (const c of all) this.refresh(c);
      if (all.some((c) => c.gap < -EVENT)) {
        for (const b of this.bodies) b.dv = [0, 0, 0];
        this.solve(
          all.map((c) => ({ ...c, mu: 0, T: 0, N: c.gap, pn: 0, pt: 0 })),
          (b) => b.dv,
          false
        );
        for (const b of this.bodies)
          for (let i = 0; i < 3; i++) b.p[i] += b.dv[i];
      }
      this.time();
      if (held.length > 1) {
        // the same for their speeds: one after another, the last would spoil the first
        for (const c of held) this.refresh(c);
        for (const b of this.bodies) b.dv = [0, 0, 0];
        this.solve(
          held.map((c) => ({ ...c, mu: 0, T: 0, N: c.rate, pn: 0, pt: 0 })),
          (b) => b.dv,
          false
        );
        for (const b of this.bodies)
          for (let i = 0; i < 3; i++) b.v[i] += b.dv[i];
        for (const c of held) this.measure(c);
        return;
      }
      for (const c of held) {
        this.refresh(c);
        if (!(c.mn > 0)) continue;
        const k = -c.rate / c.mn;
        for (const [b, s, l] of [
          [c.a, 1, c.an],
          [c.b, -1, c.bn],
        ]) {
          if (!b) continue;
          b.v[0] += s * k * b.inv[0] * c.nx;
          b.v[1] += s * k * b.inv[1] * c.ny;
          b.v[2] += s * k * b.inv[2] * l;
        }
      }
    }
    /** goes on by T; enough(): stop early, to keep a page alive. Returns how far it went. */
    advance(T, enough) {
      let left = T;
      while (left > 1e-12) {
        left -= this.step(Math.min(left, H));
        if (enough?.()) break;
      }
      return T - left;
    }
    energy() {
      let E = 0;
      const g = this.value("g");
      for (const b of this.bodies) {
        E += (b.m * (b.v[0] ** 2 + b.v[1] ** 2) + b.I * b.v[2] ** 2) / 2;
        if (!b.rail) E += b.m * g * b.p[1];
        if (b.spring) {
          const k = this.set.k ? this.set.k(this.own(b)) : b.spring.k;
          E +=
            (k *
              (Math.hypot(b.p[0] - b.spring.x, b.p[1] - b.spring.y) -
                b.spring.L) **
                2) /
            2;
        }
      }
      return E;
    }
  }
  return { World };
})();
if (typeof module !== "undefined") module.exports = EquationWorld;
