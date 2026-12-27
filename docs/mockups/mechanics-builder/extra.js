/*
 * Four things to watch on their own: a track with runners that roll, slide and fly off;
 * a body that spins in space; a tank of waves; and a solid that shows where it is strained.
 */
const Extra = (() => {
  const num = (label, unit, def, min, max) => ({
    label,
    unit,
    def,
    min: min ?? 0,
    max,
  });
  const { sin, cos, sqrt, hypot, PI, max, min, abs } = Math;

  // ---------------------------------------------------------------- a formula in x
  /** y = f(x) as typed: + − * / ^, brackets, sin cos tan exp ln sqrt abs, x, pi, e */
  function formula(text) {
    let i = 0;
    const s = text.replace(/\s|^y=/g, "").replace(/−/g, "-");
    const F = {
      sin,
      cos,
      tan: Math.tan,
      exp: Math.exp,
      ln: Math.log,
      sqrt,
      abs,
    };
    const fail = () => {
      throw Error("formula");
    };
    const sum = () => {
      let a = product();
      while (s[i] === "+" || s[i] === "-") {
        const [op, l] = [s[i++], a],
          r = product();
        a = op === "+" ? (x) => l(x) + r(x) : (x) => l(x) - r(x);
      }
      return a;
    };
    const product = () => {
      let a = unary();
      for (;;) {
        const l = a;
        if (s[i] === "*") {
          i++;
          const r = unary();
          a = (x) => l(x) * r(x);
        } else if (s[i] === "/") {
          i++;
          const r = unary();
          a = (x) => l(x) / r(x);
        } else if (i < s.length && /[a-z0-9.(]/.test(s[i])) {
          const r = power(); // 2x, x sin x
          a = (x) => l(x) * r(x);
        } else return a;
      }
    };
    const unary = () => {
      if (s[i] === "-") {
        i++;
        const r = unary();
        return (x) => -r(x);
      }
      return power();
    };
    const power = () => {
      const b = atom();
      if (s[i] !== "^") return b;
      i++;
      const r = unary();
      return (x) => b(x) ** r(x);
    };
    const atom = () => {
      if (s[i] === "(") {
        i++;
        const a = sum();
        if (s[i++] !== ")") fail();
        return a;
      }
      const n = /^\d*\.?\d+/.exec(s.slice(i));
      if (n) {
        i += n[0].length;
        return () => +n[0];
      }
      const w = /^(sin|cos|tan|exp|ln|sqrt|abs|pi|x|e)/.exec(s.slice(i));
      if (!w) fail();
      i += w[0].length;
      if (w[0] === "x") return (x) => x;
      if (w[0] === "pi") return () => PI;
      if (w[0] === "e") return () => Math.E;
      const a = atom();
      return (x) => F[w[0]](a(x));
    };
    const f = sum();
    if (i !== s.length) fail();
    return f;
  }

  // ---------------------------------------------------------------- the track
  const RUNNERS = {
    block: ["block that slides", 0, "#8a8a8a"],
    ball: ["solid ball", 2 / 5, "#3182ce"],
    disc: ["disc", 1 / 2, "#38a169"],
    shell: ["hollow ball", 2 / 3, "#dd6b20"],
    hoop: ["hoop", 1, "#d53f8c"],
  };
  const SHAPES = {
    straight: "straight down",
    fastest: "the fastest way down (cycloid)",
    circle: "quarter of a circle",
    loop: "ramp and loop",
    waves: "hills",
    own: "your own formula",
  };
  /** the way the runners' middles go, as r(p), and where p runs */
  function course(c) {
    const { w, h } = c.props,
      kind = c.props.shape ?? "straight";
    if (kind === "straight") return { r: (p) => [p * w, h * (1 - p)], end: 1 };
    if (kind === "fastest") {
      // (φ − sin φ)/(1 − cos φ) = w/h, by halving
      let a = 1e-6,
        b = 2 * PI - 1e-6;
      for (let i = 0; i < 60; i++) {
        const m = (a + b) / 2;
        (m - sin(m)) / (1 - cos(m)) < w / h ? (a = m) : (b = m);
      }
      const R = h / (1 - cos(a));
      return {
        r: (p) => [R * (p - sin(p)), h - R * (1 - cos(p))],
        from: 0.004,
        end: a,
      };
    }
    if (kind === "circle")
      return {
        r: (p) => [w * (1 - cos(p)), h * (1 - sin(p))],
        end: PI / 2,
      };
    if (kind === "loop") {
      const R = c.props.R,
        run = max(0.2, w - 2 * R),
        a = 0.72 * run,
        b = run - a;
      return {
        r(p) {
          if (p < 1) return [a * p, h * (1 - sin((PI / 2) * p))];
          if (p < 2) {
            const t = 2 * PI * (p - 1);
            return [a + R * sin(t) + 0.06 * R * (p - 1), R * (1 - cos(t))];
          }
          return [a + 0.06 * R + (b + R) * (p - 2), 0];
        },
        joins: [1, 2],
        end: 3,
      };
    }
    if (kind === "waves")
      return {
        r: (p) => [
          p * w,
          h * (1 - p) * 0.55 +
            0.45 * h * 0.5 * (1 + cos(4 * PI * p)) * (1 - 0.5 * p),
        ],
        end: 1,
      };
    let f;
    try {
      f = formula(c.props.f ?? "0.4(x-2)^2");
      if (!Number.isFinite(f(0) + f(w / 2) + f(w))) throw Error();
    } catch {
      return null;
    }
    return { r: (p) => [p, f(p)], end: w };
  }
  /** place, slope and curvature at p, by differences that do not cross a join */
  function around(K, p) {
    let e = 1e-4 * K.end;
    let a = p - e,
      b = p + e;
    for (const j of K.joins ?? []) {
      if (p < j && b > j) [a, b] = [j - 2 * e, j - 1e-12];
      if (p >= j && a < j) [a, b] = [j, j + 2 * e];
    }
    const m = (a + b) / 2;
    e = (b - a) / 2;
    const A = K.r(a),
      M = K.r(m),
      B = K.r(b),
      x2 = (A[0] - 2 * M[0] + B[0]) / (e * e),
      y2 = (A[1] - 2 * M[1] + B[1]) / (e * e),
      x1 = (B[0] - A[0]) / (2 * e) + x2 * (p - m),
      y1 = (B[1] - A[1]) / (2 * e) + y2 * (p - m),
      s = hypot(x1, y1) || 1e-12;
    return {
      at: K.r(p),
      s,
      tx: x1 / s,
      ty: y1 / s,
      k: (x1 * y2 - y1 * x2) / s ** 3,
    };
  }
  const track = {
    props: {
      w: num("across", "m", 4, 0.1),
      h: num("down", "m", 2, 0.01),
      R: num("radius of the loop", "m", 0.5, 0.05),
      r: num("radius of the runners", "m", 0.1, 0.01),
      mu: num("friction", "", 0.5, 0, 10),
    },
    fresh(c) {
      const K = course(c);
      return {
        K,
        t: 0,
        runs: (c.props.runs ?? "ball,hoop")
          .split(",")
          .filter((k) => RUNNERS[k])
          .map((k) => ({
            k,
            beta: RUNNERS[k][1],
            p: K?.from ?? 0,
            v: 0,
            om: 0,
            turn: 0,
            E: 0,
          })),
      };
    },
    step(c, S, dt) {
      if (!S.K) return;
      const n = Math.ceil(dt * 1920),
        h = dt / n;
      for (let i = 0; i < n; i++) {
        S.t += h;
        for (const q of S.runs) this.run(c, S.K, q, h, S.t);
      }
    },
    /**
     * One runner for h seconds. It holds, rolls or slips, and each of these has smooth equations of
     * its own; where one ends (it stops, its grip gives, it lets go of the track) is found, and
     * the next begins there.
     */
    run(c, K, q, h, t) {
      const { r, mu } = c.props;
      for (let i = 0; h > 0 && i < 50 && !q.done; i++) {
        if (q.fly) {
          h = this.flight(c, K, q, h);
          continue;
        }
        // it lies on the track, or on the back of it when it came down there (side −1)
        const side = (q.side ??= 1),
          A = around(K, q.p),
          N = side * (g * A.tx + A.k * q.v * q.v); // per kilogram
        if (N < 0) {
          Object.assign(q, {
            fly: true,
            beside: q.p,
            x: A.at[0],
            y: A.at[1],
            vx: q.v * A.tx,
            vy: q.v * A.ty,
          });
          continue;
        }
        const pull = -g * A.ty,
          slip = q.beta > 0 ? q.v - q.om * r : q.v,
          still = abs(slip) <= 1e-12 * (1 + abs(q.v)),
          // rolling, or holding, takes this much grip; past μN it slips
          need = q.beta > 0 ? (pull * q.beta) / (1 + q.beta) : pull,
          grips = still && abs(need) <= mu * N,
          way = still ? Math.sign(need) : Math.sign(slip);
        if (q.p <= 0 && q.v <= 0 && pull <= 0) {
          // it leans against the upper end
          q.p = q.v = q.om = 0;
          return;
        }
        if (grips && !q.beta) {
          q.v = 0;
          return;
        }
        const rate = ([p, v]) => {
          const a = around(K, p),
            G = -g * a.ty,
            F = way * mu * max(0, side * (g * a.tx + a.k * v * v));
          return grips
            ? [v / a.s, G / (1 + q.beta), G / (1 + q.beta) / r, v / r]
            : [v / a.s, G - F, q.beta ? F / q.beta / r : 0, 0];
        };
        const y0 = [q.p, q.v, q.om, q.turn],
          at = (e) => {
            const to = (k, f) => y0.map((x, i) => x + e * f * k[i]);
            const k1 = rate(y0);
            k1[3] = q.om;
            const y2 = to(k1, 0.5),
              k2 = rate(y2);
            k2[3] = y2[2];
            const y3 = to(k2, 0.5),
              k3 = rate(y3);
            k3[3] = y3[2];
            const y4 = to(k3, 1),
              k4 = rate(y4);
            k4[3] = y4[2];
            return y0.map(
              (x, i) => x + (e / 6) * (k1[i] + 2 * k2[i] + 2 * k3[i] + k4[i])
            );
          };
        const join = (K.joins ?? []).find((j) => q.p < j);
        /** which of the ends it is past, if any */
        const past = ([p, v, om]) => {
          if (p >= K.end) return "there";
          if (p < 0) return "back";
          if (join && p >= join) return "join";
          const a = around(K, p),
            push = side * (g * a.tx + a.k * v * v);
          if (push < 0) return "off";
          if (!grips) return way * (v - (q.beta ? om * r : 0)) < 0 && "grips";
          return (abs(g * a.ty) * q.beta) / (1 + q.beta) > mu * push && "slips";
        };
        let e = h,
          y = at(e),
          end = past(y);
        if (end) {
          let lo = 0;
          for (let n = 0; n < 48; n++) {
            const m = (lo + e) / 2,
              z = at(m),
              was = past(z);
            if (was) [e, y, end] = [m, z, was];
            else lo = m;
          }
        }
        [q.p, q.v, q.om, q.turn] = y;
        h -= e;
        if (end === "grips") {
          if (q.beta) q.om = q.v / r;
          else q.v = 0;
        }
        if (grips) q.om = q.v / r;
        if (end === "there") {
          q.p = K.end;
          q.done = true;
          q.time = t - h;
        }
        if (end === "back") q.p = q.v = 0;
      }
    },
    /** in the air for h seconds, or until it comes down on the track; gives what is left of h */
    flight(c, K, q, h) {
      const o = [q.x, q.y],
        at = (e) => [o[0] + e * q.vx, o[1] + e * q.vy - 0.5 * g * e * e],
        size = c.props.w + c.props.h;
      /** the place on the track beside it, and its height above the side it left */
      const beside = ([x, y], p) => {
        let a = around(K, p);
        for (let i = 0; i < 6; i++) {
          p += ((x - a.at[0]) * a.tx + (y - a.at[1]) * a.ty) / a.s;
          if (!(p > 0 && p < K.end)) return null;
          a = around(K, p);
        }
        const up = q.side * ((y - a.at[1]) * a.tx - (x - a.at[0]) * a.ty);
        return abs(up) < 0.01 * size ? { p, up } : null;
      };
      // just off the track, its height over the curve itself tells whether it is back; a tenth of
      // a micrometre is left for rounding
      const near = q.beside == null ? null : beside(at(h), q.beside);
      let hit = null;
      if (near && near.up < -1e-7) {
        let lo = 0,
          hi = h,
          b = near;
        for (let i = 0; i < 48; i++) {
          const m = (lo + hi) / 2,
            z = beside(at(m), q.beside);
          if (z && z.up < -1e-7) [hi, b] = [m, z];
          else lo = m;
        }
        hit = [b.p, hi / h, q.side];
      }
      q.beside = near?.p ?? null;
      // and any other piece of it by where the two cross
      hit ??= this.land(K, o, at(h), near?.p);
      const e = hit ? hit[1] * h : h;
      [q.x, q.y] = at(e);
      q.vy -= g * e;
      q.turn += q.om * e;
      if (hit) {
        const a = around(K, hit[0]);
        q.fly = false;
        q.p = hit[0];
        q.side = hit[2];
        q.v = q.vx * a.tx + q.vy * a.ty; // what went into the track is lost
      }
      if (q.y < -3 * c.props.h - 3) q.done = true;
      return h - e;
    },
    /**
     * where a flight from a to b meets the track, but not beside p: [place on it, share of the
     * flight, side], or null
     */
    land(K, a, b, but = NaN) {
      // so many pieces that none is farther from the curve than a few millionths of its size
      const n = 3000;
      K.fine ??= Array.from({ length: n + 1 }, (_, i) => K.r((i / n) * K.end));
      let o = K.fine[0];
      for (let i = 1; i <= n; i++) {
        const p = K.fine[i],
          d = (b[0] - a[0]) * (p[1] - o[1]) - (b[1] - a[1]) * (p[0] - o[0]);
        if (abs(d) > 1e-15 && !(abs(i - (n * but) / K.end) < n / 100)) {
          const u =
              ((o[0] - a[0]) * (p[1] - o[1]) - (o[1] - a[1]) * (p[0] - o[0])) /
              d,
            v =
              ((o[0] - a[0]) * (b[1] - a[1]) - (o[1] - a[1]) * (b[0] - a[0])) /
              d;
          if (u >= 0 && u <= 1 && v >= 0 && v <= 1)
            return [((i - 1 + v) / n) * K.end, u, d > 0 ? 1 : -1];
        }
        o = p;
      }
      return null;
    },
    draw(m, c, S) {
      const o = octx,
        { w, h, r } = c.props,
        X0 = c.x - w / 2,
        Y0 = c.y - h / 2,
        K = S.K;
      const px = (x, y) => m.px(X0 + x, Y0 + y);
      if (!K) {
        o.fillStyle = "#c53030";
        o.font = "13px system-ui";
        o.textAlign = "center";
        o.fillText("this formula cannot be read", ...px(w / 2, h / 2));
        return;
      }
      if (!S.rail) {
        S.rail = [];
        for (let i = 0; i <= 260; i++) {
          const p = (K.from ?? 0) + ((K.end - (K.from ?? 0)) * i) / 260,
            a = around(K, min(p, K.end));
          S.rail.push([a.at[0] + r * a.ty, a.at[1] - r * a.tx]);
        }
      }
      o.strokeStyle = ckt.sel.has(c.id) ? SEL : INK;
      o.lineWidth = 3;
      o.beginPath();
      S.rail.forEach((p, i) => o[i ? "lineTo" : "moveTo"](...px(...p)));
      o.stroke();
      for (const q of S.runs) {
        const A = q.fly ? null : around(K, min(q.p, K.end)),
          at = q.fly ? [q.x, q.y] : A.at,
          [X, Y] = px(...at),
          R = max(3, r * m.scale),
          col = RUNNERS[q.k][2];
        o.save();
        o.translate(X, Y);
        o.strokeStyle = INK;
        o.lineWidth = 1.4;
        o.fillStyle = col;
        if (q.k === "block") {
          o.rotate(A ? -Math.atan2(A.ty, A.tx) : 0);
          o.fillRect(-R, -R, 2 * R, 2 * R);
          o.strokeRect(-R, -R, 2 * R, 2 * R);
        } else {
          o.rotate(q.turn); // positive turns clockwise on the page: it rolls to the right
          o.beginPath();
          o.arc(0, 0, R, 0, 7);
          if (q.k === "hoop") {
            o.lineWidth = max(2, R * 0.24);
            o.strokeStyle = col;
          } else o.fill();
          o.stroke();
          o.strokeStyle = q.k === "hoop" ? col : "#fff";
          o.lineWidth = 1.8;
          o.beginPath();
          o.moveTo(0, 0);
          o.lineTo(R * 0.9, 0);
          o.stroke();
        }
        o.restore();
      }
    },
    live(c, S, out) {
      for (const q of S.runs) {
        const v2 = q.fly ? q.vx ** 2 + q.vy ** 2 : q.v ** 2;
        out.push(
          `${RUNNERS[q.k][0].padEnd(20)}${q.time ? `there in ${q.time.toFixed(4)} s` : q.fly ? "in the air" : `${sqrt(v2).toFixed(2)} m/s`}`
        );
        if (q.beta && !q.fly && !q.done && abs(q.v - q.om * c.props.r) > 1e-3)
          out.push("  it slips");
      }
    },
    panel(c, box, button, row) {
      choice(c, row, "shape", "shape", SHAPES, "straight");
      if (c.props.shape === "own") {
        const el = document.createElement("input");
        el.type = "text";
        el.value = c.props.f ?? "0.4(x-2)^2";
        el.onchange = () => {
          remember();
          c.props.f = el.value;
          restart(c);
        };
        row("y =", el);
      }
      const on = new Set((c.props.runs ?? "ball,hoop").split(","));
      for (const [k, [name]] of Object.entries(RUNNERS)) {
        const el = document.createElement("input");
        el.type = "checkbox";
        el.checked = on.has(k);
        el.onchange = () => {
          remember();
          el.checked ? on.add(k) : on.delete(k);
          c.props.runs = [...on].join(",");
          restart(c);
        };
        row(name, el);
      }
      button(box, "Start again", () => restart(c), true);
    },
  };

  // ---------------------------------------------------------------- a spinning body
  const turnBy = ([a, b, c, d], [x, y, z]) => {
    const tx = 2 * (c * z - d * y),
      ty = 2 * (d * x - b * z),
      tz = 2 * (b * y - c * x);
    return [
      x + a * tx + c * tz - d * ty,
      y + a * ty + d * tx - b * tz,
      z + a * tz + b * ty - c * tx,
    ];
  };
  const spinner = {
    props: {
      a: num("side a", "cm", 20, 0.1),
      b: num("side b", "cm", 10, 0.1),
      c: num("side c", "cm", 3, 0.1),
      m: num("mass", "kg", 1, 1e-3),
      wa: num("spin about a", "rad/s", 0.02, -1e4, 1e4),
      wb: num("spin about b", "rad/s", 7, -1e4, 1e4),
      wc: num("spin about c", "rad/s", 0, -1e4, 1e4),
      l: num("top: foot to middle", "cm", 6, 0),
      lean: num("top: leans by", "°", 25, 0),
    },
    /** principal moments about its middle, or about its foot */
    inertia({ a, b, c, m, l }, top) {
      const q = m * 1e-4;
      if (top) {
        // a disc of radius a/2 and thickness c, its axis along z, l above its foot
        const R = a / 2,
          t = q * ((R * R) / 4 + (c * c) / 12 + l * l);
        return [t, t, (q * R * R) / 2];
      }
      return [
        (q * (b * b + c * c)) / 12,
        (q * (a * a + c * c)) / 12,
        (q * (a * a + b * b)) / 12,
      ];
    },
    fresh(c) {
      const p = c.props,
        top = p.kind === "top",
        t = ((top ? p.lean : 0) * PI) / 360;
      return {
        q: top ? [cos(t), 0, sin(t), 0] : [1, 0, 0, 0],
        w: [p.wa, p.wb, p.wc],
        t: 0,
        path: [],
        I: this.inertia(p, top),
      };
    },
    rate(S, p, q, w) {
      const [A, B, C] = S.I,
        T = [0, 0, 0];
      if (p.kind === "top") {
        // weight at l along the body's z; down in the body's own frame
        const d = turnBy([q[0], -q[1], -q[2], -q[3]], [0, 0, -1]),
          k = p.m * g * p.l * 1e-2;
        T[0] = -k * d[1];
        T[1] = k * d[0];
      }
      return [
        [
          (-q[1] * w[0] - q[2] * w[1] - q[3] * w[2]) / 2,
          (q[0] * w[0] + q[2] * w[2] - q[3] * w[1]) / 2,
          (q[0] * w[1] + q[3] * w[0] - q[1] * w[2]) / 2,
          (q[0] * w[2] + q[1] * w[1] - q[2] * w[0]) / 2,
        ],
        [
          ((B - C) * w[1] * w[2] + T[0]) / A,
          ((C - A) * w[2] * w[0] + T[1]) / B,
          ((A - B) * w[0] * w[1] + T[2]) / C,
        ],
      ];
    },
    step(c, S, dt) {
      const p = c.props;
      if (S.down) return;
      const n = Math.ceil(dt * max(1000, 24 * hypot(...S.w))),
        h = dt / min(n, 400),
        add = (a, b, k) => a.map((x, i) => x + k * b[i]);
      for (let i = 0; i < min(n, 400); i++) {
        const [q1, w1] = this.rate(S, p, S.q, S.w),
          [q2, w2] = this.rate(S, p, add(S.q, q1, h / 2), add(S.w, w1, h / 2)),
          [q3, w3] = this.rate(S, p, add(S.q, q2, h / 2), add(S.w, w2, h / 2)),
          [q4, w4] = this.rate(S, p, add(S.q, q3, h), add(S.w, w3, h));
        S.q = S.q.map(
          (x, i) => x + (h / 6) * (q1[i] + 2 * q2[i] + 2 * q3[i] + q4[i])
        );
        S.w = S.w.map(
          (x, i) => x + (h / 6) * (w1[i] + 2 * w2[i] + 2 * w3[i] + w4[i])
        );
        const s = hypot(...S.q);
        S.q = S.q.map((x) => x / s);
      }
      S.t += dt;
      const e = turnBy(S.q, p.kind === "top" ? [0, 0, 1] : [0, 1, 0]);
      S.path.push(e);
      if (S.path.length > 420) S.path.shift();
      if (p.kind === "top") {
        // it falls once its rim would touch the table
        const R = p.a / 2,
          tilt = Math.acos(max(-1, min(1, e[2])));
        if (p.l * cos(tilt) - R * sin(tilt) < 0) S.down = true;
      }
    },
    numbers(c, S) {
      const Lb = S.I.map((x, i) => x * S.w[i]),
        L = turnBy(S.q, Lb),
        z = turnBy(S.q, [0, 0, 1])[2],
        E =
          0.5 * S.I.reduce((s, x, i) => s + x * S.w[i] ** 2, 0) +
          (c.props.kind === "top" ? c.props.m * g * c.props.l * 1e-2 * z : 0);
      return { L, E };
    },
    size: (p) =>
      (p.kind === "top" ? max(p.a, 2 * p.l) : hypot(p.a, p.b, p.c)) / 100,
    draw(m, c, S) {
      const o = octx,
        p = c.props,
        k = (1.7 * m.scale) / this.size(p) / 1, // drawn 1.7 m across, whatever its size
        [X, Y] = m.px(c.x, c.y),
        top = p.kind === "top";
      // seen from a little above: x to the right, z up
      const tip = 0.32,
        see = ([x, y, z]) => [
          X + k * x,
          Y - k * (z * cos(tip) + y * sin(tip)),
          y * cos(tip) - z * sin(tip),
        ];
      const G = (v) => see(turnBy(S.q, v)).slice(0, 3);
      const half = [p.a / 200, p.b / 200, p.c / 200];
      if (S.path.length > 2) {
        const R = top ? (p.l / 100) * 2 : half[1] * 1.5;
        o.strokeStyle = "rgba(213,63,140,0.6)";
        o.lineWidth = 1.5;
        o.beginPath();
        S.path.forEach((e, i) => {
          const q = see(e.map((x) => x * R));
          o[i ? "lineTo" : "moveTo"](q[0], q[1]);
        });
        o.stroke();
      }
      o.lineJoin = "round";
      o.strokeStyle = ckt.sel.has(c.id) ? SEL : INK;
      o.lineWidth = 1.5;
      const faces = [];
      if (top) {
        const R = p.a / 200,
          l = p.l / 100,
          z = p.c / 200,
          n = 28,
          rim = (h) =>
            Array.from({ length: n }, (_, i) =>
              G([R * cos((2 * PI * i) / n), R * sin((2 * PI * i) / n), l + h])
            );
        const A = rim(-z),
          B = rim(z);
        for (let i = 0; i < n; i++)
          faces.push([
            [A[i], A[(i + 1) % n], B[(i + 1) % n], B[i]],
            i % 7 ? "#7c93ad" : "#d53f8c",
          ]);
        faces.push([A, "#a3b5c9"], [B, "#cbd8e6"]);
        const foot = G([0, 0, 0]),
          head = G([0, 0, l * 1.7]);
        o.fillStyle = "#e2e8f0";
        o.beginPath();
        o.ellipse(X, Y, 0.95 * m.scale, 0.95 * m.scale * sin(tip), 0, 0, 7);
        o.fill();
        o.lineWidth = 4;
        o.beginPath();
        o.moveTo(foot[0], foot[1]);
        o.lineTo(head[0], head[1]);
        o.stroke();
        o.lineWidth = 1;
      } else {
        const V = (i, j, l) => G([i * half[0], j * half[1], l * half[2]]);
        for (const s of [-1, 1]) {
          faces.push([
            [V(s, -1, -1), V(s, 1, -1), V(s, 1, 1), V(s, -1, 1)],
            "#90cdf4",
          ]);
          faces.push([
            [V(-1, s, -1), V(1, s, -1), V(1, s, 1), V(-1, s, 1)],
            s > 0 ? "#f6ad55" : "#fbd38d",
          ]);
          faces.push([
            [V(-1, -1, s), V(1, -1, s), V(1, 1, s), V(-1, 1, s)],
            s > 0 ? "#9ae6b4" : "#c6f6d5",
          ]);
        }
      }
      const deep = ([q]) => q.reduce((s, v) => s + v[2], 0) / q.length;
      for (const [q, col] of faces.sort((a, b) => deep(b) - deep(a))) {
        o.fillStyle = col;
        o.beginPath();
        q.forEach((v, i) => o[i ? "lineTo" : "moveTo"](v[0], v[1]));
        o.closePath();
        o.fill();
        o.stroke();
      }
      // L and ω, each as long as the picture allows
      const { L } = this.numbers(c, S),
        w = turnBy(S.q, S.w);
      for (const [v, col, name] of [
        [L, "#2b6cb0", "L"],
        [w, "#c05621", "ω"],
      ]) {
        const s = hypot(...v);
        if (!(s > 0) || !layers.forces) continue;
        const e = see(v.map((x) => (x / s) * (0.95 / 1.7) * this.size(p)));
        o.strokeStyle = o.fillStyle = col;
        o.lineWidth = 2.4;
        o.beginPath();
        o.moveTo(X, Y);
        o.lineTo(e[0], e[1]);
        o.stroke();
        o.beginPath();
        o.arc(e[0], e[1], 3.4, 0, 7);
        o.fill();
        o.font = "italic 14px 'Times New Roman', serif";
        o.textAlign = "left";
        o.fillText(name, e[0] + 6, e[1] - 4);
      }
    },
    live(c, S, out) {
      const { L, E } = this.numbers(c, S);
      S.first ??= { L, E };
      out.push(
        `spin     ${S.w.map((x) => x.toFixed(2)).join(", ")} rad/s about a, b, c`,
        `L        ${hypot(...L).toPrecision(6)} kg·m²/s`,
        `energy   ${E.toPrecision(6)} J, drift ${((E - S.first.E) / (abs(E) || 1)).toExponential(1)}`
      );
      if (c.props.kind === "top") {
        const slow = (c.props.m * g * c.props.l * 1e-2) / (S.I[2] * S.w[2]);
        out.push(
          `goes round at ${slow.toFixed(3)} rad/s if it spins fast`,
          S.down ? "it fell over" : ""
        );
      }
    },
    panel(c, box, button, row) {
      choice(
        c,
        row,
        "kind",
        "is",
        { block: "a block in free space", top: "a top on its foot" },
        "block",
        () =>
          Object.assign(
            c.props,
            c.props.kind === "top"
              ? { wa: 0, wb: 0, wc: 150, c: 2, a: 10 }
              : { wa: 0.02, wb: 7, wc: 0, a: 20, b: 10, c: 3 }
          )
      );
      button(box, "Start again", () => restart(c), true);
    },
  };

  // ---------------------------------------------------------------- waves in a tank
  const SCENES = {
    one: "one source",
    two: "two sources in step",
    slit: "a wall with one slit",
    slits: "a wall with two slits",
    moving: "a source that moves",
    slab: "a slower layer",
    mirror: "a curved mirror",
  };
  const NX = 220,
    NY = 130,
    PAD = 16;
  const tank = {
    props: {
      w: num("width drawn", "m", 5, 0.5),
      lam: num("wavelengths across", "", 14, 1),
      f: num("pitch", "Hz", 1000, 0.01),
      c: num("speed of the wave", "m/s", 343, 1e-3),
      gap: num("slit, in wavelengths", "", 1, 0.1),
      sep: num("between slits or sources, in wavelengths", "", 4, 0.1),
      mach: num("moving source, times the wave's speed", "", 0.5, 0),
      n: num("layer slows it by", "", 1.5, 1),
    },
    fresh(c) {
      const p = c.props,
        kind = p.scene ?? "two",
        n = NX * NY,
        wall = new Uint8Array(n),
        sp = new Float32Array(n).fill(1),
        lam = NX / p.lam; // cells a wavelength
      const set = (i, j) =>
        i >= 0 && j >= 0 && i < NX && j < NY && (wall[j * NX + i] = 1);
      const X = Math.round(NX * 0.32);
      if (kind === "slit" || kind === "slits")
        for (let j = 0; j < NY; j++) {
          const y = j - NY / 2 + 0.5,
            half = (p.gap * lam) / 2,
            open =
              kind === "slit"
                ? abs(y) < half
                : abs(abs(y) - (p.sep * lam) / 2) < half;
          if (!open) for (let i = X; i < X + 3; i++) set(i, j);
        }
      if (kind === "slab")
        for (let j = 0; j < NY; j++)
          for (let i = 0; i < NX; i++)
            if (i - 0.45 * NX + (j - NY / 2) * 0.55 > 0)
              sp[j * NX + i] = 1 / p.n;
      if (kind === "mirror")
        for (let j = 6; j < NY - 6; j++) {
          const y = j - NY / 2 + 0.5,
            x = Math.round(NX * 0.86 - (y * y) / (4 * NX * 0.42));
          for (let i = x; i < x + 4; i++) set(i, j);
        }
      // edges that drink the wave: rougher the further in it goes
      const drag = new Float32Array(n);
      for (let j = 0; j < NY; j++)
        for (let i = 0; i < NX; i++) {
          const e = max(0, PAD - min(i, NX - 1 - i, j, NY - 1 - j)) / PAD;
          drag[j * NX + i] = 0.35 * e * e * e;
        }
      return {
        u: new Float32Array(n),
        v: new Float32Array(n),
        wall,
        sp,
        drag,
        t: 0,
        lam,
        seen: new Float32Array(n),
        kind,
      };
    },
    CFL: 0.5,
    sources(c, S) {
      const p = c.props,
        // the pitch at which a wave on this grid is exactly that long
        w = 2 * Math.asin(this.CFL * sin(PI / S.lam)),
        ramp = 1 - Math.exp(-S.t * w * 0.3),
        s = 1.1 * sin(w * S.t) * ramp;
      if (S.kind === "two") {
        const d = (p.sep * S.lam) / 2;
        return [
          [NX * 0.28, NY / 2 - d, s],
          [NX * 0.28, NY / 2 + d, s],
        ];
      }
      if (S.kind === "moving") {
        const span = NX * 0.7;
        return [[NX * 0.15 + ((p.mach * this.CFL * S.t) % span), NY / 2, s]];
      }
      if (S.kind === "one" || S.kind === "mirror")
        return [[NX * (S.kind === "one" ? 0.5 : 0.44), NY / 2, s]];
      // a flat wave from the left
      return [["flat", 0, s * 0.35]];
    },
    step(c, S, dt) {
      // a wave needs about four seconds of the page to cross
      S.owe = min(14, (S.owe ?? 0) + (dt * NX) / this.CFL / 4);
      while (S.owe >= 1) {
        S.owe--;
        S.t++;
        const { u, v, wall, sp, drag } = S,
          c2 = this.CFL ** 2;
        for (let j = 1; j < NY - 1; j++)
          for (let k = j * NX + 1, e = k + NX - 2; k < e; k++) {
            if (wall[k]) continue;
            // nine points: the same speed in every direction to fourth order
            const L =
                (4 * (u[k - 1] + u[k + 1] + u[k - NX] + u[k + NX]) +
                  u[k - NX - 1] +
                  u[k - NX + 1] +
                  u[k + NX - 1] +
                  u[k + NX + 1] -
                  20 * u[k]) /
                6,
              q = drag[k];
            v[k] =
              (2 * u[k] - (1 - q) * v[k] + c2 * sp[k] * sp[k] * L) / (1 + q);
          }
        S.u = v;
        S.v = u;
        for (const [x, y, s] of this.sources(c, S))
          if (x === "flat")
            for (let j = 1; j < NY - 1; j++) S.u[j * NX + PAD + 2] += s * 0.5;
          else {
            // a round spot a few cells wide, so that no ripple is finer than the grid
            const i = Math.round(x),
              j = Math.round(y);
            for (let b = -3; b <= 3; b++)
              for (let a = -3; a <= 3; a++)
                S.u[(j + b) * NX + i + a] +=
                  0.18 *
                  s *
                  Math.exp(-((i + a - x) ** 2 + (j + b - y) ** 2) / 1.8);
          }
        // how loud it is on average, for the far edge
        const { seen } = S,
          f = 1 / (6 * S.lam);
        const col = NX - PAD - 4;
        for (let j = 0; j < NY; j++) {
          const k = j * NX + col;
          seen[j] += f * (S.u[k] ** 2 - seen[j]);
        }
        S.dirty = true;
      }
    },
    draw(m, c, S) {
      const o = octx,
        w = c.props.w * m.scale,
        h = (w * (NY - 2 * PAD)) / (NX - 2 * PAD),
        [X, Y] = m.px(c.x, c.y);
      if (!S.cv) {
        S.cv = document.createElement("canvas");
        S.cv.width = NX;
        S.cv.height = NY;
        S.cx = S.cv.getContext("2d");
        S.im = S.cx.createImageData(NX, NY);
        S.dirty = true;
      }
      if (S.dirty) {
        const d = S.im.data,
          { u, wall, sp } = S;
        let top = 0;
        for (let k = 0; k < u.length; k += 7) top = max(top, abs(u[k]));
        S.top = max(
          0.12,
          (S.top ?? 1) + 0.05 * (min(1.2, top * 0.55) - (S.top ?? 1))
        );
        for (let k = 0, i = 0; k < u.length; k++, i += 4) {
          const a = max(-1, min(1, u[k] / S.top)),
            z = abs(a),
            t = sp[k] < 1 ? 0.93 : 1;
          if (wall[k]) {
            d[i] = 45;
            d[i + 1] = 55;
            d[i + 2] = 72;
          } else {
            d[i] = t * (a > 0 ? 247 - 45 * z : 247 - 215 * z);
            d[i + 1] = t * (a > 0 ? 250 - 175 * z : 250 - 140 * z);
            d[i + 2] = a > 0 ? 252 - 200 * z : 252 - 60 * z;
          }
          d[i + 3] = 255;
        }
        S.cx.putImageData(S.im, 0, 0);
        S.dirty = false;
      }
      o.imageSmoothingEnabled = true;
      o.imageSmoothingQuality = "high";
      o.drawImage(
        S.cv,
        PAD,
        PAD,
        NX - 2 * PAD,
        NY - 2 * PAD,
        X - w / 2,
        Y - h / 2,
        w,
        h
      );
      o.strokeStyle = ckt.sel.has(c.id) ? SEL : INK;
      o.lineWidth = 1.8;
      o.strokeRect(X - w / 2, Y - h / 2, w, h);
      if (S.kind !== "moving" && S.kind !== "one" && S.kind !== "mirror") {
        // how loud, along the far edge
        let big = 1e-9;
        for (const x of S.seen.subarray(0, NY)) big = max(big, x);
        o.strokeStyle = "#805ad5";
        o.lineWidth = 2;
        o.beginPath();
        for (let j = PAD; j < NY - PAD; j++) {
          const y = Y - h / 2 + ((j + 0.5 - PAD) / (NY - 2 * PAD)) * h,
            x = X + w / 2 + 4 + (0.12 * w * S.seen[j]) / big;
          o[j === PAD ? "moveTo" : "lineTo"](x, y);
        }
        o.stroke();
      }
    },
    /** how fast sound is here: typed, or in the gas on the Atoms level */
    speed(c) {
      if (!c.props.gas) return c.props.c;
      const M = levelsNow()?.molecules;
      const n = M?.mols.length;
      if (!n) return null;
      let kg = 0,
        cp = 0;
      for (const q of M.mols) {
        const one = LIGHT_GAS[q.k];
        if (!one) return null;
        kg += one[0] * 1.66053907e-27;
        cp += one[1];
      }
      const T = M.o.T,
        gam = cp / n / (cp / n - 1);
      return sqrt((gam * 1.380649e-23 * T) / (kg / n));
    },
    live(c, S, out) {
      const v = this.speed(c),
        p = c.props;
      if (v === null)
        return void out.push("no gas this knows on the Atoms level");
      const lam = v / p.f,
        real = p.w / (((NX - 2 * PAD) / NX) * p.lam); // what a drawn wavelength is on the page
      out.push(
        `speed    ${short(v, "m/s")}`,
        `length   ${short(lam, "m")} a wave`,
        `the page shows it ${(real / lam).toPrecision(3)} times as long`
      );
      if (S.kind === "moving")
        out.push(
          p.mach < 1
            ? `heard    ${short(p.f / (1 - p.mach), "Hz")} ahead, ${short(p.f / (1 + p.mach), "Hz")} behind`
            : `the cone opens ${((Math.asin(1 / p.mach) * 180) / PI).toFixed(1)}° each side`
        );
      if (S.kind === "slits" || S.kind === "two")
        out.push(
          `first bright beam beside the middle at ${p.sep > 1 ? ((Math.asin(1 / p.sep) * 180) / PI).toFixed(1) + "°" : "none"}`
        );
    },
    panel(c, box, button, row) {
      choice(c, row, "scene", "shows", SCENES, "two");
      const el = document.createElement("select");
      el.append(
        new Option("as typed", "", false, !c.props.gas),
        new Option("the gas on the Atoms level", "1", false, !!c.props.gas)
      );
      el.onchange = () => {
        remember();
        c.props.gas = el.value || undefined;
        if (el.value) window.levelSB?.(true);
      };
      row("speed of the wave", el);
      button(box, "Start again", () => restart(c), true);
      if (c.props.gas)
        button(box, "Go to its gas", () => window.goLevel("molecules"));
    },
  };
  // mass (u) and heat capacity at constant pressure in units of k, stiff molecules
  const LIGHT_GAS = {
    He: [4.0026, 2.5],
    Ne: [20.18, 2.5],
    Ar: [39.948, 2.5],
    Kr: [83.798, 2.5],
    Xe: [131.293, 2.5],
    N2: [28.014, 3.5],
    O2: [31.998, 3.5],
    H2: [2.016, 3.5],
    CO2: [44.01, 4.5],
    CH4: [16.043, 4.2],
  };

  // ---------------------------------------------------------------- a solid under load
  const FORMS = {
    hole: "a plate with a round hole",
    slot: "a plate with a flat hole",
    notch: "a plate with a notch",
    angle: "a bracket",
    bar: "a plain bar",
    arch: "an arch",
  };
  const solid = {
    props: {
      w: num("width", "m", 3, 0.1),
      h: num("height", "m", 1.5, 0.1),
      t: num("thickness", "mm", 10, 0.01),
      size: num("hole or notch, of the height", "%", 25, 1),
      F: num("load", "kN", 100, -1e9),
      show: num("bends drawn larger by", "times", 200, 0),
    },
    /** less than 0 inside the solid; x and y from −1 to 1 */
    shape(c, x, y) {
      const { w, h, size } = c.props,
        X = (x * w) / 2,
        Y = (y * h) / 2,
        r = (size / 200) * h;
      switch (c.props.form ?? "hole") {
        case "angle": {
          // the inner corner, rounded by r/2
          const k = 0.36 * min(w, h * 1.4),
            q = r / 2,
            u = X + w / 2 - k,
            v = h / 2 - k - Y;
          if (u < 0 || v < 0) return max(min(u, v), -9);
          return u < q && v < q ? q - hypot(q - u, q - v) : min(u, v);
        }
      }
      return -1;
    },
    fresh: () => ({ fe: null }),
    step() {},
    /** corners and four-sided pieces: rings about a hole or notch, else a grid */
    mesh(c) {
      const p = c.props,
        kind = p.form ?? "hole",
        x = [],
        y = [],
        quads = [];
      if (["hole", "slot", "notch", "arch"].includes(kind)) {
        const arch = kind === "arch",
          cut = kind === "notch" || arch,
          r = arch
            ? 0.68 * p.h
            : min(0.45 * (cut ? 2 : 1) * p.h, (p.size / 200) * p.h),
          a = arch ? 0.36 * p.w : kind === "slot" ? r / 2 : r,
          y0 = cut ? p.h / 2 : 0,
          M = 128,
          rings = 28;
        // the outline, from the right side of the cut round to its left
        const X = p.w / 2,
          Y = p.h / 2;
        const turns = cut
          ? [
              [X, Y],
              [X, -Y],
              [-X, -Y],
              [-X, Y],
            ]
          : [
              [X, 0],
              [X, -Y],
              [-X, -Y],
              [-X, Y],
              [X, Y],
              [X, 0],
            ];
        const far = [];
        for (let k = 1; k < turns.length; k++) {
          const [A, B] = [turns[k - 1], turns[k]],
            total = cut ? 2 * p.h + p.w : 2 * (p.h + p.w),
            n =
              2 *
              max(
                3,
                Math.round((M * hypot(B[0] - A[0], B[1] - A[1])) / total / 2)
              );
          for (let i = 0; i < n; i++)
            far.push([
              A[0] + ((B[0] - A[0]) * i) / n,
              A[1] + ((B[1] - A[1]) * i) / n,
            ]);
        }
        if (cut) far.push(turns.at(-1));
        const n = far.length;
        // even steps round the hole matter more there than on the outline
        const gap = min(X, Y) - r,
          first = arch ? 1 / rings : min(1 / rings, (0.05 * a) / gap);
        let q = 1.0;
        for (let k = 0; k < 60; k++) {
          const sum = q === 1 ? rings : (q ** rings - 1) / (q - 1);
          q *= (1 / first / sum) ** (1 / rings);
        }
        for (let k = 0; k <= rings; k++) {
          const t =
            abs(q - 1) < 1e-9
              ? k / rings
              : k === rings
                ? 1
                : (first * (q ** k - 1)) / (q - 1);
          for (const [u, v] of far) {
            const f = arch
              ? Math.atan2((v - y0) / r, u / a)
              : Math.atan2(v - y0, u);
            x.push((1 - t) * a * cos(f) + t * u);
            y.push(y0 + (1 - t) * r * sin(f) + t * (v - y0));
          }
        }
        for (let k = 0; k < rings; k++)
          for (let i = 0; i < (cut ? n - 1 : n); i++) {
            const o = (i + 1) % n;
            quads.push([
              k * n + o,
              (k + 1) * n + o,
              (k + 1) * n + i,
              k * n + i,
            ]);
          }
        if (arch) {
          // it was laid out hanging from the top
          for (let k = 0; k < y.length; k++) y[k] = -y[k];
          for (const o of quads) o.reverse();
        }
        return { x, y, quads };
      }
      const less = (r) => 2 * Math.round(max(12, 84 * r) / 2),
        nx = p.w >= p.h ? 84 : less(p.w / p.h),
        ny = p.w >= p.h ? min(64, less(p.h / p.w)) : 64,
        dx = p.w / nx,
        dy = p.h / ny,
        phi = (X, Y) => this.shape(c, (2 * X) / p.w, (2 * Y) / p.h),
        id = (i, j) => j * (nx + 1) + i;
      // corners that lie near a round edge are moved onto it
      for (let j = 0; j <= ny; j++)
        for (let i = 0; i <= nx; i++) {
          const X0 = -p.w / 2 + i * dx,
            Y0 = -p.h / 2 + j * dy;
          let [X, Y] = [X0, Y0];
          for (let k = 0; k < 12; k++) {
            const f = phi(X, Y),
              e = 1e-5 * p.h,
              a = (phi(X + e, Y) - phi(X - e, Y)) / (2 * e),
              b = (phi(X, Y + e) - phi(X, Y - e)) / (2 * e),
              q = a * a + b * b;
            if (!(q > 1e-9) || abs(f) > 0.8 * min(dx, dy)) break;
            X -= (f * a) / q;
            Y -= (f * b) / q;
          }
          const ok = abs(X - X0) < 0.5 * dx && abs(Y - Y0) < 0.5 * dy;
          x.push(ok && i && i < nx ? X : X0);
          y.push(ok && j && j < ny ? Y : Y0);
        }
      for (let j = 0; j < ny; j++)
        for (let i = 0; i < nx; i++) {
          const q = [id(i, j), id(i + 1, j), id(i + 1, j + 1), id(i, j + 1)];
          if (
            phi(
              q.reduce((s, k) => s + x[k], 0) / 4,
              q.reduce((s, k) => s + y[k], 0) / 4
            ) <= 0
          )
            quads.push(q);
        }
      return { x, y, quads };
    },
    /** the whole of it, in turns: it hands back the page every few milliseconds */
    *work(c) {
      const p = c.props,
        kind = p.form ?? "hole",
        { x, y, quads } = this.mesh(c),
        N = x.length;
      const el = [];
      const G = 1 / sqrt(3),
        m = Frames.STOCK[p.mat ?? "steel"],
        E = m[1],
        nu = 0.3,
        d0 = (E * p.t * 1e-3) / (1 - nu * nu),
        D = [d0, d0 * nu, (d0 * (1 - nu)) / 2];
      const grad = (q, u, v) => {
        const a = [-(1 - v), 1 - v, 1 + v, -(1 + v)].map((s) => s / 4),
          b = [-(1 - u), -(1 + u), 1 + u, 1 - u].map((s) => s / 4);
        let [J11, J12, J21, J22] = [0, 0, 0, 0];
        for (let k = 0; k < 4; k++) {
          J11 += a[k] * x[q[k]];
          J12 += a[k] * y[q[k]];
          J21 += b[k] * x[q[k]];
          J22 += b[k] * y[q[k]];
        }
        const J = J11 * J22 - J12 * J21;
        return [
          J,
          a.map((s, k) => (J22 * s - J12 * b[k]) / J),
          a.map((s, k) => (J11 * b[k] - J21 * s) / J),
        ];
      };
      const used = new Uint8Array(N);
      for (const q of quads) {
        const K = new Float64Array(64);
        let bad = false;
        // bending is taken with one point for shear, so thin parts are not too stiff
        const pts = [
          [-G, -G, 1, 0],
          [G, -G, 1, 0],
          [G, G, 1, 0],
          [-G, G, 1, 0],
          [0, 0, 0, 4],
        ];
        for (const [u, v, a, b] of pts) {
          const [J, gx, gy] = grad(q, u, v);
          if (!(J > 0)) {
            bad = true;
            break;
          }
          for (let r = 0; r < 4; r++)
            for (let s = 0; s < 4; s++) {
              const at = 16 * r + 2 * s;
              K[at] +=
                J * (a * D[0] * gx[r] * gx[s] + b * D[2] * gy[r] * gy[s]);
              K[at + 1] +=
                J * (a * D[1] * gx[r] * gy[s] + b * D[2] * gy[r] * gx[s]);
              K[at + 8] +=
                J * (a * D[1] * gy[r] * gx[s] + b * D[2] * gx[r] * gy[s]);
              K[at + 9] +=
                J * (a * D[0] * gy[r] * gy[s] + b * D[2] * gx[r] * gx[s]);
            }
        }
        if (bad) continue;
        el.push({ q, K });
        for (const k of q) used[k] = 1;
      }
      const held = new Uint8Array(2 * N).fill(1),
        f = new Float64Array(2 * N);
      for (let k = 0; k < N; k++)
        if (used[k]) held[2 * k] = held[2 * k + 1] = 0;
      const F = p.F * 1e3;
      // the load, shared along an edge as its pieces are long
      const e0 = 1e-9 * (p.w + p.h),
        side = {
          l: [x, -p.w / 2],
          r: [x, p.w / 2],
          b: [y, -p.h / 2],
          t: [y, p.h / 2],
        },
        on = (k, s) => abs(side[s][0][k] - side[s][1]) < e0;
      const edge = (s, ax, ay) => {
        const part = [];
        let L = 0;
        for (const { q } of el)
          for (let k = 0; k < 4; k++) {
            const [a, b] = [q[k], q[(k + 1) % 4]];
            if (!on(a, s) || !on(b, s)) continue;
            const l = hypot(x[a] - x[b], y[a] - y[b]);
            part.push([a, b, l]);
            L += l;
          }
        for (const [a, b, l] of part)
          for (const k of [a, b]) {
            f[2 * k] += (ax * l) / L / 2;
            f[2 * k + 1] += (ay * l) / L / 2;
          }
      };
      const hold = (s) => {
        for (let k = 0; k < N; k++)
          if (on(k, s)) held[2 * k] = held[2 * k + 1] = 1;
      };
      const middle = (s) => {
        let best = -1;
        for (let k = 0; k < N; k++)
          if (used[k] && on(k, s) && (best < 0 || abs(y[k]) < abs(y[best])))
            best = k;
        return best;
      };
      if (kind === "arch") {
        hold("b");
        edge("t", 0, -F);
      } else if (kind === "angle") {
        hold("b");
        edge("r", 0, -F);
      } else if (p.bend) {
        hold("l");
        edge("r", 0, -F);
      } else {
        // pulled at both ends; each may still grow thinner
        edge("r", F, 0);
        edge("l", -F, 0);
        const [a, b] = [middle("l"), middle("r")];
        held[2 * a] = held[2 * a + 1] = held[2 * b + 1] = 1;
      }
      const u = yield* this.solve(el, held, f, N);
      // stress at the corners: from the four points inside, spread and shared
      const S = new Float64Array(3 * N),
        W = new Float64Array(N),
        eps = E / (1 - nu * nu);
      for (const { q } of el) {
        const at = [
          [-1, -1],
          [1, -1],
          [1, 1],
          [-1, 1],
        ];
        const mid = grad(q, 0, 0);
        let g12 = 0;
        for (let k = 0; k < 4; k++)
          g12 += mid[2][k] * u[2 * q[k]] + mid[1][k] * u[2 * q[k] + 1];
        at.forEach(([a, b], c0) => {
          const [, gx, gy] = grad(q, a * G, b * G);
          let ex = 0,
            ey = 0;
          for (let k = 0; k < 4; k++) {
            ex += gx[k] * u[2 * q[k]];
            ey += gy[k] * u[2 * q[k] + 1];
          }
          at[c0].push(eps * (ex + nu * ey), eps * (ey + nu * ex));
        });
        for (let c0 = 0; c0 < 4; c0++) {
          let sx = 0,
            sy = 0;
          for (let k = 0; k < 4; k++) {
            // the straight-line growth out to the corner
            const s =
              (1 + sqrt(3) * at[c0][0] * at[k][0]) *
              (1 + sqrt(3) * at[c0][1] * at[k][1]) *
              0.25;
            sx += s * at[k][2];
            sy += s * at[k][3];
          }
          const n = q[c0];
          S[3 * n] += sx;
          S[3 * n + 1] += sy;
          S[3 * n + 2] += (E / 2 / (1 + nu)) * g12;
          W[n]++;
        }
      }
      const mises = new Float64Array(N);
      let top = 0,
        where = 0,
        most = 0;
      for (let k = 0; k < N; k++)
        if (W[k]) {
          const [a, b, t] = [
            S[3 * k] / W[k],
            S[3 * k + 1] / W[k],
            S[3 * k + 2] / W[k],
          ];
          mises[k] = sqrt(a * a - a * b + b * b + 3 * t * t);
          if (mises[k] > top) [top, where] = [mises[k], k];
          most = max(most, hypot(u[2 * k], u[2 * k + 1]));
        }
      const net =
        kind === "hole" || kind === "slot" || kind === "notch" || kind === "bar"
          ? abs(F) / (p.h * p.t * 1e-3)
          : 0;
      return {
        x,
        y,
        u,
        el,
        mises,
        top,
        where,
        most,
        far: p.bend ? 0 : net,
        limit: m[3],
      };
    },
    /** K u = f by conjugate gradients, each unknown scaled by its own stiffness */
    *solve(el, held, f, N) {
      const n = 2 * N,
        u = new Float64Array(n),
        r = new Float64Array(n),
        z = new Float64Array(n),
        p = new Float64Array(n),
        A = new Float64Array(n),
        d = new Float64Array(n);
      for (const { q, K } of el)
        for (let k = 0; k < 4; k++) {
          d[2 * q[k]] += K[18 * k];
          d[2 * q[k] + 1] += K[18 * k + 9];
        }
      let rz = 0;
      for (let i = 0; i < n; i++) {
        d[i] = held[i] || !d[i] ? 0 : 1 / d[i];
        r[i] = held[i] ? 0 : f[i];
        p[i] = z[i] = d[i] * r[i];
        rz += r[i] * z[i];
      }
      const stop = rz * 1e-18,
        v = new Float64Array(8);
      let t0 = performance.now();
      for (let it = 0; it < 4000 && rz > stop; it++) {
        if (it % 8 === 7 && performance.now() - t0 > 5) {
          yield;
          t0 = performance.now();
        }
        A.fill(0);
        for (const { q, K } of el) {
          for (let k = 0; k < 4; k++) {
            v[2 * k] = p[2 * q[k]];
            v[2 * k + 1] = p[2 * q[k] + 1];
          }
          for (let k = 0; k < 8; k++) {
            const o = 8 * k;
            A[2 * q[k >> 1] + (k & 1)] +=
              K[o] * v[0] +
              K[o + 1] * v[1] +
              K[o + 2] * v[2] +
              K[o + 3] * v[3] +
              K[o + 4] * v[4] +
              K[o + 5] * v[5] +
              K[o + 6] * v[6] +
              K[o + 7] * v[7];
          }
        }
        let pA = 0;
        for (let i = 0; i < n; i++) pA += held[i] ? 0 : p[i] * A[i];
        const a = rz / pA;
        let now = 0;
        for (let i = 0; i < n; i++) {
          if (held[i]) continue;
          u[i] += a * p[i];
          r[i] -= a * A[i];
          z[i] = d[i] * r[i];
          now += r[i] * z[i];
        }
        const b = now / rz;
        rz = now;
        for (let i = 0; i < n; i++) p[i] = z[i] + b * p[i];
      }
      return u;
    },
    draw(m, c, S) {
      const key = JSON.stringify(c.props);
      if (S.key !== key) {
        S.key = key;
        S.job = this.work(c);
      }
      if (S.job && this.turn !== frameNo) {
        // one turn a frame, shared by all solids: the last answer stays until the next is in
        this.turn = frameNo;
        const one = S.job.next();
        if (one.done) {
          S.fe = one.value;
          S.pic = S.job = null;
        }
      }
      if (!S.fe) return;
      const o = octx,
        F = S.fe,
        p = c.props,
        [X, Y] = m.px(c.x, c.y),
        k = min(3, max(0.05, m.scale / 90)); // redrawn only when the size on the page changes much
      if (!S.pic || abs(Math.log(S.k / k)) > 0.35) {
        const cv = document.createElement("canvas"),
          Z = 130 * k,
          pad = 0.35;
        cv.width = Math.ceil(p.w * (1 + 2 * pad) * Z);
        cv.height = Math.ceil(p.h * (1 + 2 * pad) * Z);
        const q = cv.getContext("2d"),
          at = (i) => [
            (p.w * (0.5 + pad) + F.x[i] + p.show * F.u[2 * i]) * Z,
            (p.h * (0.5 + pad) - F.y[i] - p.show * F.u[2 * i + 1]) * Z,
          ];
        for (const { q: e } of F.el) {
          const s =
            (F.mises[e[0]] + F.mises[e[1]] + F.mises[e[2]] + F.mises[e[3]]) /
            4 /
            (F.top || 1);
          q.fillStyle = q.strokeStyle = this.colour(s);
          q.lineWidth = 0.8;
          q.beginPath();
          e.forEach((i, n) => q[n ? "lineTo" : "moveTo"](...at(i)));
          q.closePath();
          q.fill();
          q.stroke();
        }
        Object.assign(S, {
          pic: cv,
          k,
          pad,
          hot: at(F.where).map((v) => v / Z),
        });
      }
      const W = p.w * (1 + 2 * S.pad) * m.scale,
        H = p.h * (1 + 2 * S.pad) * m.scale;
      o.drawImage(S.pic, X - W / 2, Y - H / 2, W, H);
      if (ckt.sel.has(c.id)) {
        o.strokeStyle = SEL;
        o.setLineDash([5, 4]);
        o.strokeRect(
          X - (p.w / 2) * m.scale,
          Y - (p.h / 2) * m.scale,
          p.w * m.scale,
          p.h * m.scale
        );
        o.setLineDash([]);
      }
      const hx = X - W / 2 + S.hot[0] * m.scale,
        hy = Y - H / 2 + S.hot[1] * m.scale;
      o.strokeStyle = INK;
      o.lineWidth = 1.6;
      o.beginPath();
      o.arc(hx, hy, 7, 0, 7);
      o.stroke();
      if (layers.labels) {
        o.fillStyle = INK;
        o.font = "12px system-ui";
        o.textAlign = "left";
        o.textBaseline = "middle";
        o.strokeStyle = "rgba(255,255,255,0.9)";
        o.lineWidth = 3.5;
        const T = `most: ${short(F.top, "Pa")}`;
        o.strokeText(T, hx + 12, hy - 10);
        o.fillText(T, hx + 12, hy - 10);
      }
    },
    colour(s) {
      // calm to strained: blue, green, yellow, red
      const C = [
          [49, 87, 164],
          [64, 160, 190],
          [122, 199, 122],
          [246, 214, 82],
          [214, 48, 49],
        ],
        x = max(0, min(0.9999, s)) * 4,
        i = Math.floor(x),
        f = x - i;
      return `rgb(${C[i].map((a, k) => Math.round(a + f * (C[i + 1][k] - a))).join()})`;
    },
    live(c, S, out) {
      const F = S.fe;
      if (!F) return;
      out.push(
        `most     ${short(F.top, "Pa")} (von Mises), where the ring is`,
        F.far
          ? `that is  ${(F.top / F.far).toFixed(2)} times what is far from it`
          : "",
        `bears    ${short(F.limit, "Pa")}: it ${F.top > F.limit ? "gives way" : F.top > 0 ? `holds, ${(F.limit / F.top).toFixed(1)} times over` : "holds"}`,
        `moves    ${short(F.most, "m")} at most`,
        `${F.el.length} pieces`
      );
    },
    panel(c, box, button, row) {
      choice(c, row, "form", "is", FORMS, "hole");
      choice(
        c,
        row,
        "mat",
        "made of",
        Object.fromEntries(
          Object.entries(Frames.STOCK).map(([k, v]) => [k, v[0]])
        ),
        "steel"
      );
      if (!["angle", "arch"].includes(c.props.form)) {
        const el = document.createElement("input");
        el.type = "checkbox";
        el.checked = !!c.props.bend;
        el.onchange = () => {
          remember();
          c.props.bend = el.checked;
          renderPanel();
        };
        row("held at the left, pushed down at the right", el);
      }
    },
  };

  const KINDS = { track, spinner, wavetank: tank, solid };
  function choice(c, row, key, words, list, first, then) {
    const el = document.createElement("select");
    for (const [v, n] of Object.entries(list))
      el.append(new Option(n, v, false, v === (c.props[key] ?? first)));
    el.onchange = () => {
      remember();
      c.props[key] = el.value;
      then?.();
      restart(c);
      renderPanel();
    };
    row(words, el);
  }
  let frameNo = 0;
  const restart = (c) => (c.S = undefined);
  const has = (c) => c.type in KINDS;
  function stateNow(c) {
    // a new number in its box starts it again
    const key = c.type === "solid" ? "" : JSON.stringify(c.props);
    if (!c.S?.own || c.S.of !== key)
      c.S = Object.assign(KINDS[c.type].fresh(c), { own: true, of: key });
    return c.S;
  }
  return {
    KINDS,
    has,
    formula,
    course,
    around,
    /**
     * The rail of a track as anything else meets it: rows of places on the sheet. A loop is passed by
     * on the near side, as its way in and its way out cross.
     */
    rails(c) {
      const K = course(c),
        { w, h, r } = c.props,
        n = 64,
        from = K?.from ?? 0,
        row = (a, b, n) =>
          Array.from({ length: n + 1 }, (_, i) => {
            const A = around(K, a + ((b - a) * i) / n);
            return [
              c.x - w / 2 + A.at[0] + r * A.ty,
              c.y - h / 2 + A.at[1] - r * A.tx,
            ];
          });
      if (!K) return [];
      return K.joins
        ? [row(0, 1 - 1e-9, n), row(2, K.end, 1)]
        : [row(from, K.end, n)];
    },
    box(c) {
      const p = c.props;
      if (c.type === "spinner") return [4, 4];
      if (c.type === "wavetank")
        return [
          p.w / 2 / ckt.u,
          (p.w * (NY - 2 * PAD)) / (NX - 2 * PAD) / 2 / ckt.u,
        ];
      return [p.w / 2 / ckt.u, p.h / 2 / ckt.u + 0.6];
    },
    step(dt) {
      for (const c of ckt.comps)
        if (has(c)) KINDS[c.type].step(c, stateNow(c), dt);
    },
    drawAll(m) {
      if (ckt.path.length) return;
      frameNo++;
      for (const c of ckt.comps)
        if (has(c)) KINDS[c.type].draw(m, c, stateNow(c));
    },
    panel: (c, ...a) => KINDS[c.type].panel(c, ...a),
    live(c, out) {
      if (has(c)) KINDS[c.type].live(c, stateNow(c), out);
    },
  };
})();
{
  const names = {
    track: "Track with runners",
    spinner: "Spinning body",
    wavetank: "Wave tank",
    solid: "Loaded solid",
  };
  for (const [k, name] of Object.entries(names)) {
    Hydro.PARTS[k] = {};
    if (Circuit.PARTS[k]) throw Error(`two parts are called ${k}`);
    Circuit.PARTS[k] = {
      name,
      props: Extra.KINDS[k].props,
      pins: [],
      group: "Tracks, spin, waves, strain",
      hidden: true, // each has a place of its own: only in examples
    };
  }
  const R = String.raw;
  Object.assign(MATTER_EQS, {
    track: [
      [
        "Rolling: some of the energy goes into the turn",
        R`\dot{v}=-\frac{g\sin\theta}{1+\beta},\qquad\beta=\frac{I}{mr^{2}}`,
      ],
      [
        "The track's push; at zero it lets go",
        R`\frac{N}{m}=g\cos\theta+\kappa v^{2}\ge0`,
      ],
      [
        "It rolls while its grip lasts",
        R`\frac{\beta}{1+\beta}\,mg\left|\sin\theta\right|\le\mu N`,
      ],
      [
        "The fastest way down",
        R`x=R\left(\varphi-\sin\varphi\right),\qquad y=-R\left(1-\cos\varphi\right)`,
      ],
    ],
    spinner: [
      [
        "Euler's equations, in the body's own axes",
        R`I_{a}\dot{\omega}_{a}-\left(I_{b}-I_{c}\right)\omega_{b}\omega_{c}=\tau_{a}`,
      ],
      ["Without a push this never changes", R`\vec{L}=\mathbf{I}\vec{\omega}`],
      [
        "The middle axis is unsteady",
        R`\ddot{\varepsilon}=\frac{\left(I_{b}-I_{c}\right)\left(I_{a}-I_{b}\right)}{I_{a}I_{c}}\,\omega_{b}^{2}\,\varepsilon`,
      ],
      [
        "How fast a quick top goes round",
        R`\Omega=\frac{mg\ell}{I_{c}\omega_{c}}`,
      ],
    ],
    wavetank: [
      [
        "The wave equation",
        R`\frac{\partial^{2}u}{\partial t^{2}}=c^{2}\nabla^{2}u`,
      ],
      ["Two slits: bright beams at", R`d\sin\theta=m\lambda`],
      [
        "A source that moves (Doppler), and its cone (Mach)",
        R`f'=\frac{f}{1\mp\frac{v}{c}},\qquad\sin\alpha=\frac{c}{v}`,
      ],
      ["Sound in a gas", R`c=\sqrt{\frac{\gamma k_{B}T}{m}}`],
    ],
    solid: [
      [
        "Every piece is at rest",
        R`\frac{\partial\sigma_{ij}}{\partial x_{j}}=0,\qquad\sigma_{ij}=\frac{E}{1-\nu^{2}}\left(\left(1-\nu\right)\varepsilon_{ij}+\nu\varepsilon_{kk}\delta_{ij}\right)`,
      ],
      [
        "What decides whether metal gives way (von Mises)",
        R`\sigma_{v}=\sqrt{\sigma_{x}^{2}-\sigma_{x}\sigma_{y}+\sigma_{y}^{2}+3\tau^{2}}`,
      ],
      ["Beside a small round hole (Kirsch)", R`\sigma_{\text{max}}=3\sigma`],
    ],
  });
  Object.assign(CKT_HELP, {
    track:
      "All runners start together from rest. Those that keep more of their weight near the rim are slower. Too little friction, and they slip.",
    spinner:
      "Blue is what keeps its direction, orange the axis it turns about now. A block turned about its middle axis flips over and over.",
    wavetank:
      "Red is up, blue is down. The line on the right shows how strong the wave is there on average.",
    solid:
      "Blue is calm, red is strained the most. A sharp corner gathers strain; a round one spreads it.",
  });
  Object.assign(SYM, {
    track(c) {
      c.moveTo(-1.5, 0.8);
      c.bezierCurveTo(-1, -1, 0.2, -0.8, 1.5, -0.7);
      c.moveTo(-0.85, 0.55);
      c.arc(-1.1, 0.55, 0.25, 0, 7);
    },
    spinner(c) {
      line(c, 0, -0.95, 0, 1);
      c.moveTo(1.1, 0.15);
      c.ellipse(0, 0.15, 1.1, 0.35, 0, 0, 7);
      c.moveTo(0, -0.95);
      c.lineTo(-1.1, 0.15);
      c.moveTo(0, -0.95);
      c.lineTo(1.1, 0.15);
    },
    wavetank(c) {
      for (const r of [0.35, 0.75, 1.15]) {
        c.moveTo(-0.9 + r * 0.7, -r * 0.7);
        c.arc(-0.9, 0, r, -0.8, 0.8);
      }
      line(c, 1.1, -0.9, 1.1, 0.9);
    },
    solid(c) {
      c.rect(-1.4, -0.7, 2.8, 1.4);
      c.moveTo(0.35, 0);
      c.arc(0, 0, 0.35, 0, 7);
    },
  });
}
