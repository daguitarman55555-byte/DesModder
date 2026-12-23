/*
 * Graphs of what is measured. A probe is put on a part, a wire or the whole system and reads one
 * number of it. It is read after every step of the physics, with that step's own time, not once a
 * picture, so nothing between two pictures is missed and a slow page changes no graph. Reading
 * changes nothing in the system.
 * Machines and circuits step together and give the graphs their times. Bars and robots take steps
 * of their own just after: they are read there, and laid between those times on straight lines. What
 * is worked out once a picture (water, gas, heat outside a circuit) is read once a picture. Both say so.
 * Where nothing was read there is nothing: no value is made up before the first or across a gap.
 */
const Scope = (() => {
  const $ = (id) => document.getElementById(id);
  const el = (tag, cls = "", text = "") =>
    Object.assign(document.createElement(tag), {
      className: cls,
      textContent: text,
    });
  // neighbours in this order stay apart for the colour-blind too, on white and on black
  const COLOURS = [
      "#2563eb",
      "#c2410c",
      "#0f766e",
      "#b91c1c",
      "#9333ea",
      "#4d7c0f",
      "#c026a8",
      "#a16207",
    ],
    // the same hues as 3Blue1Brown has them
    ON_BLACK = [
      "#58c4dd",
      "#ff862f",
      "#5cd0b3",
      "#fc6255",
      "#caa3e8",
      "#83c167",
      "#d147bd",
      "#f4d345",
    ],
    hue = (p) => (Look.dark ? ON_BLACK[COLOURS.indexOf(p.colour)] : p.colour);
  const MOST = COLOURS.length,
    KEEP = 180000, // samples: at 2880 a second, a minute and two seconds
    SPANS = [0.01, 0.02, 0.05, 0.1, 0.2, 0.5, 1, 2, 5, 10, 20, 60];
  const COMP_STEPS = (c) =>
    Frames.motion(c) ? "frame" : Robots.motion(c) ? "robot" : null;
  let list = [], // the probes
    T = null, // the times, shared by all; a ring
    n = 0, // samples taken in this run
    last = -1,
    span = 5,
    still = false,
    pair = false,
    on = false,
    aim = null, // choosing where a probe goes
    xy = [0, 1], // which probe goes across, and which up, when one is drawn against another
    marks = null, // the times of the two cursors
    held = 0, // the one moved last
    seen = "", // what the last picture was of
    dirty = true,
    quiet = false, // nothing new since the picture before
    mouse = null;
  const len = () => Math.min(n, KEEP),
    slot = (i) => (n > KEEP ? (n + i) % KEEP : i); // the i-th oldest sample

  // ---------------------------------------------------------------- what can be measured
  const plain = (c) => plainName(c.q);
  const SLOT_UNIT = { Q: "C" };
  const has = (id) => !!N?.pos.get(id);
  const Z = new Float64Array(64);
  /** where a machine part is, and how fast it goes there: dr/dt = (∂r/∂q)·q̇, by formula */
  function motion(id) {
    const f = N.pos.get(id),
      u = N.vel.get(id);
    return {
      place: (k) => f[k](q, w, Z, N.p),
      speed: (k) => u[k](q, w, Z, N.p),
    };
  }
  // total and potential energy are asked for by several probes at one step: worked out once in it
  let era = 0;
  const once = (f) => {
    let when = -1,
      v = 0;
    return () => {
      if (when !== era) {
        v = f();
        when = era;
      }
      return v;
    };
  };
  const energy = once(() => (N.n ? N.E(q, w, w, N.p) : 0));
  let rest = null;
  /** the energy with everything stopped where it is */
  const potential = once(() => {
    if (!N.n) return 0;
    if (rest?.length !== w.length) rest = new Float64Array(w.length);
    return N.E(q, rest, rest, N.p);
  });
  const WHOLE = {
    H: ["total energy H", "J", energy],
    T: ["kinetic energy T", "J", () => energy() - potential()],
    V: ["potential energy V", "J", potential],
    lost: ["energy lost", "J", () => Wloss],
    in: ["energy put in", "J", () => Win],
    off: ["energy balance error", "J", () => energy() - E0 - Win + Wloss],
  };
  const shortUnit = (k) => (k === "speed" ? "m/s" : "m");
  /** everything a probe could read here: [key, name, unit, read] */
  function offers(of) {
    if (of.kind === "whole")
      return Object.entries(WHOLE).map(([k, v]) => [k, ...v]);
    if (of.kind === "part") {
      const p = byId(of.id);
      if (!p) return [];
      const out = [];
      const body = (id, tag = "") => {
        if (!has(id)) return;
        const m = motion(id);
        out.push(
          [`x${tag}`, `x${tag}`, "m", () => m.place(0)],
          [`y${tag}`, `y${tag}`, "m", () => m.place(1)],
          [
            `v${tag}`,
            `speed${tag && " " + tag}`,
            "m/s",
            () => Math.hypot(m.speed(0), m.speed(1)),
          ],
          [`vx${tag}`, `velocity x${tag}`, "m/s", () => m.speed(0)],
          [`vy${tag}`, `velocity y${tag}`, "m/s", () => m.speed(1)]
        );
      };
      if (p.type === "pulley")
        for (const s of ["a", "b"]) body(`${p.id}:${s}`, s === "a" ? "₁" : "₂");
      else if (!["anchor", "ground", "idler", "motor"].includes(p.type))
        body(p.id);
      sys.coords.forEach((c, i) => {
        if (c.part !== p.id || c.slot === "x") return;
        const u = SLOT_UNIT[c.slot] ?? (c.angle ? "rad" : "m");
        out.push(
          [`q:${c.slot}`, `${plain(c)}, ${c.label}`, u, () => q[i]],
          [
            `w:${c.slot}`,
            u === "C"
              ? `current in the ${c.part && "motor"}`
              : `rate of ${plain(c)}`,
            u === "C" ? "A" : `${u}/s`,
            () => w[i],
          ]
        );
      });
      if (p.type === "rope") {
        const k = sys.opaque
          .filter((o) => o.kind === "rope")
          .findIndex((o) => o.part === p.id);
        if (k >= 0)
          out.push([
            "F",
            "tension",
            "N",
            () => P.ropes(q, w)[k]?.tension ?? NaN,
          ]);
      }
      if (p.type === "spring") {
        const u = (id) => motion(id);
        if (p.parent && has(p.parent)) {
          const a = u(p.parent),
            b = p.other && has(p.other) ? u(p.other) : null;
          const L = () =>
            b
              ? Math.abs(b.place(0) - a.place(0))
              : Math.abs(a.place(0) - p.props.d);
          out.push(["L", "length", "m", L]);
        }
      }
      return out;
    }
    if (of.kind === "wire") {
      const net = () => ckt.at?.get(of.id)?.n?.[of.pin];
      return [
        [
          "V",
          "voltage to ground",
          "V",
          () => {
            const k = net();
            return k === undefined ? NaN : ckt.board.V[k];
          },
        ],
      ];
    }
    const c = comp(of.id);
    if (!c) return [];
    const live = () => ckt.at?.get(of.id),
      b = live(),
      out = [];
    if (b?.n && ckt.board && !Circuit.DEV[c.type] && b.n.length >= 2) {
      const i = () => {
          const x = live();
          return x?.n ? ckt.board.current(x) : NaN;
        },
        v = () => {
          const x = live();
          return x?.n ? ckt.board.v(x) : NaN;
        };
      out.push(
        ["V", "voltage across", "V", v],
        ["I", "current", "A", i],
        ["P", "power taken", "W", () => i() * v()]
      );
    } else if (b?.n && ckt.board)
      b.n.forEach((_, k) =>
        out.push([
          `V${k}`,
          `voltage at ${Circuit.namesOf?.(c)?.[k] ?? "pin " + (k + 1)}`,
          "V",
          () => ckt.board.V[live()?.n?.[k]] ?? NaN,
        ])
      );
    const S = () => live()?.S ?? c.S;
    if (typeof S()?.T === "number")
      out.push([
        "T",
        "temperature",
        "K",
        () => S()?.T ?? NaN,
        b?.n && ckt.board ? "step" : "picture",
      ]);
    if (Circuit.SPINS.has(c.type))
      out.push([
        "om",
        "turning",
        "rad/s",
        () => S()?.om ?? NaN,
        b?.n && ckt.board ? "step" : "picture",
      ]);
    const moves = (c) => Frames.motion(c) ?? Robots.motion(c);
    if (moves(c)) {
      const m = (k) => () => moves(c)?.[k] ?? NaN;
      out.push(
        ["x", "x", "m", m(0)],
        ["y", "y", "m", m(1)],
        [
          "v",
          "speed",
          "m/s",
          () => {
            const r = moves(c);
            return r ? Math.hypot(r[2], r[3]) : NaN;
          },
        ],
        ["vx", "velocity x", "m/s", m(2)],
        ["vy", "velocity y", "m/s", m(3)]
      );
      for (const o of out.slice(-5)) o[4] = COMP_STEPS(c);
    }
    return out;
  }
  const comp = (id) => {
    const pre = prefix();
    return id.startsWith(pre)
      ? sheet().comps.find((c) => pre + c.id === id)
      : null;
  };
  const same = (a, b) => a.kind === b.kind && a.id === b.id && a.pin === b.pin;
  /** what it is on, in words */
  function whose(of) {
    if (of.kind === "whole") return "all machines";
    if (of.kind === "wire") return "wire";
    if (of.kind === "part") {
      const p = byId(of.id);
      return p
        ? `${E.PARTS[p.type].name} ${sys.number?.get?.(p.id) ?? parts.indexOf(p) + 1}`
        : "";
    }
    const c = ckt.at?.get(of.id) ?? comp(of.id);
    return c?.props?.name || Circuit.PARTS[c?.type]?.name || "part";
  }

  // ---------------------------------------------------------------- probes
  function put(of, key, { quiet } = {}) {
    if (list.some((p) => p.key === key && same(p.of, of))) return;
    if (list.length >= MOST)
      return toast(`${MOST} probes are the most at one time.`);
    const o = offers(of).find((x) => x[0] === key);
    if (!o) return;
    const free = COLOURS.find((c) => !list.some((p) => p.colour === c));
    const d = new Float64Array(KEEP).fill(NaN);
    T ??= new Float64Array(KEEP);
    list.push({
      of,
      key,
      name: o[1],
      unit: o[2],
      read: o[3],
      how: o[4] ?? "step",
      k: n, // up to where it is read
      t: null,
      v: 0,
      whose: whose(of),
      colour: free,
      d,
      lo: new Float64Array(KEEP / BLOCK),
      hi: new Float64Array(KEEP / BLOCK),
      sum: new Float64Array(KEEP / BLOCK),
      sum2: new Float64Array(KEEP / BLOCK),
      b: 0, // blocks of them that are done
      was: null,
    });
    if (!quiet) show(true);
    drawList();
  }
  /** fewer probes: the two that are drawn one against the other stay those two */
  function stay(next) {
    const two = xy.map((i) => list[i]);
    list = next;
    const [across, up] = two.map((p) => list.indexOf(p));
    if (list.length < 2) {
      pair = false;
      xy = [0, 1];
      return;
    }
    const other = (k) => (k === 0 ? 1 : 0);
    xy = [
      across >= 0 ? across : other(up),
      up >= 0 ? up : other(across >= 0 ? across : other(up)),
    ];
    if (pair && (across < 0 || up < 0))
      toast(
        `Now ${list[xy[1]].name} against ${list[xy[0]].name}: what was drawn there is gone.`
      );
  }
  function drop(p) {
    stay(list.filter((x) => x !== p));
    drawList();
  }
  const forget = () => {
    dirty = true;
    n = 0;
    last = -1;
    for (const p of list) {
      p.k = p.b = 0;
      p.t = null;
      p.m = p.r = p.beat = null;
      if (p.row) p.row.textContent = "no reading";
    }
  };
  /** a new run: the one before stays, pale, behind it */
  function again() {
    if (n > 20)
      for (const p of list) {
        const t = [],
          v = [],
          step = Math.max(1, Math.ceil(len() / 4000));
        const keep = (i) => {
          t.push(T[slot(i)]);
          v.push(p.d[slot(i)]);
        };
        // of each stretch its lowest and its highest, as they came; a gap in it stays a gap
        for (let i = 0; i < len(); i += step) {
          let low = -1,
            high = -1,
            hole = -1;
          for (let j = i; j < Math.min(i + step, len()); j++) {
            const x = p.d[slot(j)];
            if (x !== x) {
              hole = j;
              continue;
            }
            if (low < 0 || x < p.d[slot(low)]) low = j;
            if (high < 0 || x > p.d[slot(high)]) high = j;
          }
          const some = new Set([low, high, hole]);
          some.delete(-1);
          for (const j of [...some].sort((x, y) => x - y)) keep(j);
        }
        p.was = { t, v };
      }
    forget();
  }
  /** the system was built anew: every probe finds its number again, or goes */
  function relink() {
    if (!list.length) return;
    const all = list.length;
    const left = list.filter((p) => {
      const o = offers(p.of).find((x) => x[0] === p.key);
      if (!o) return false;
      p.read = o[3];
      const how = o[4] ?? "step";
      // read another way from now on; what was read before stands
      if (how !== p.how) {
        p.k = n;
        p.t = null;
      }
      p.how = how;
      return true;
    });
    if (left.length === all) return;
    stay(left);
    drawList();
  }

  /** after each step of the physics, at that step's time */
  function step(t) {
    if (!list.length || !Number.isFinite(t)) return;
    if (t < last) again();
    // times only go up: a moment read twice keeps the later reading
    era++;
    const twice = n && t === last;
    if (twice) n--;
    last = t;
    const k = n % KEEP;
    T[k] = t;
    for (const p of list)
      if (p.how === "step") p.d[k] = value(p);
      else if (!twice) p.d[k] = NaN;
    n++;
  }
  /**
   * How a run starts, before its first step. A machine's place and speed are known then; a
   * circuit's voltages are not, until it has been solved once.
   */
  function first(t) {
    if (!list.length || (n && t >= last)) return;
    if (n) again();
    era++;
    last = t;
    T[0] = t;
    for (const p of list)
      p.d[0] = p.of.kind === "part" || p.of.kind === "whole" ? value(p) : NaN;
    n = 1;
  }
  function value(p) {
    try {
      const v = p.read();
      return Number.isFinite(v) ? v : NaN;
    } catch {
      return NaN; // what it was on is gone
    }
  }
  /** what steps by itself is `back` seconds before the last time of the graphs */
  function inner(how, back, body) {
    for (const p of list)
      if (
        p.how === how &&
        n &&
        (!body || Frames.bodyOf(comp(p.of.id) ?? {}) === body)
      )
        lay(p, last - back, value(p));
  }
  /**
   * A reading v at time t, put on the times of the graphs: at its own time it stands as it is, and
   * between two readings there is a straight line. Before the first one, and next to a missing one,
   * nothing is known and nothing is written.
   */
  function lay(p, t, v) {
    if (p.t !== null && t < p.t) return;
    p.k = Math.max(Math.min(p.k, n), n - KEEP);
    const line = p.t !== null && t > p.t && Number.isFinite(v - p.v);
    for (; p.k < n && T[p.k % KEEP] <= t + 1e-9; p.k++) {
      const s = T[p.k % KEEP];
      p.d[p.k % KEEP] =
        Math.abs(s - t) <= 1e-9
          ? v
          : line
            ? p.v + ((v - p.v) * (s - p.t)) / (t - p.t)
            : NaN;
    }
    p.t = t;
    p.v = v;
  }

  // ---------------------------------------------------------------- numbers out of a graph
  /** first sample at or after time t */
  function from(t) {
    let a = 0,
      b = len();
    while (a < b) {
      const m = (a + b) >> 1;
      if (T[slot(m)] < t) a = m + 1;
      else b = m;
    }
    return a;
  }
  /** the reading nearest to time t */
  function near(t) {
    const i = Math.min(len() - 1, from(t));
    return i && t - T[slot(i - 1)] < T[slot(i)] - t ? i - 1 : i;
  }
  /**
   * Over samples a…b, but only what lies from t0 to t1. The graph is straight between two readings
   * next to each other, and mean and effective value are its exact integrals, cut at t0 and t1.
   * Where a reading is missing nothing is counted; `part` is the share of the time shown that was
   * (the time before 0 was never there to be read). `now` is the last reading in the time shown, never one just past its end. The
   * frequency is that of the rises through the middle: from the first to the last in each unbroken
   * stretch, never across a gap. A wobble smaller than a tenth of the swing does not count.
   */
  function numbers(p, a, b, t0 = -Infinity, t1 = Infinity) {
    let low = Infinity, // of all readings, for the axis
      high = -Infinity,
      at = -1,
      min = Infinity, // of what is counted
      max = -Infinity,
      s = 0,
      s2 = 0,
      time = 0;
    const cut = (i) => {
      const ta = T[slot(i - 1)],
        tb = T[slot(i)],
        u = p.d[slot(i - 1)],
        v = p.d[slot(i)];
      l = Math.max(ta, t0);
      r = Math.min(tb, t1);
      whole = Number.isFinite(v - u) && tb > ta;
      if (!whole || !(r > l)) return false;
      A = l === ta ? u : u + ((v - u) * (l - ta)) / (tb - ta);
      B = r === tb ? v : u + ((v - u) * (r - ta)) / (tb - ta);
      return true;
    };
    let l, r, A, B, whole;
    // a block that starts at sample i, lies in the time shown and has no gap up to the next one:
    // its number, or −1
    if (p.sum) keepUp(p);
    const base = p.sum && n > KEEP ? n - KEEP : 0;
    const block = (i) => {
      if (!p.sum || (base + i) % BLOCK || i + BLOCK >= b) return -1;
      const s = (base + i) % KEEP,
        j = s / BLOCK;
      return (base + i) / BLOCK < p.b &&
        p.sum[j] === p.sum[j] &&
        T[s] >= t0 &&
        T[(s + BLOCK) % KEEP] <= t1
        ? j
        : -1;
    };
    for (let i = a; i < b; i++) {
      const v = p.d[slot(i)];
      if (Number.isFinite(v)) {
        if (v < low) low = v;
        if (v > high) high = v;
        const t = T[slot(i)];
        if (t >= t0 && t <= t1) at = i;
      }
      if (i > a && cut(i)) {
        const h = r - l;
        s += (h * (A + B)) / 2;
        s2 += (h * (A * A + A * B + B * B)) / 3;
        time += h;
        if (A < min) min = A;
        if (B < min) min = B;
        if (A > max) max = A;
        if (B > max) max = B;
      }
      for (let j; (j = block(i)) >= 0; i += BLOCK) {
        const e = slot(i + BLOCK),
          v = p.d[e],
          lo = Math.min(p.lo[j], v),
          hi = Math.max(p.hi[j], v);
        s += p.sum[j];
        s2 += p.sum2[j];
        time += T[e] - T[slot(i)];
        if (lo < low) low = lo;
        if (hi > high) high = hi;
        if (lo < min) min = lo;
        if (hi > max) max = hi;
        at = i + BLOCK;
      }
    }
    if (!(high >= low)) return null;
    const out = {
      now: at < 0 ? null : p.d[slot(at)],
      at: at < 0 ? null : T[slot(at)],
      low,
      high,
      min: null,
      max: null,
      mean: null,
      rms: null,
      f: null,
      last: null,
      part: 0,
    };
    if (!time) return out;
    const mid = (min + max) / 2,
      band = 0.05 * (max - min);
    let armed = false,
      first = null,
      end = null,
      rises = 0,
      cycles = 0,
      over = 0;
    const close = () => {
      if (rises > 1) {
        cycles += rises - 1;
        over += end - first;
      }
      armed = false;
      first = null;
      rises = 0;
    };
    if (max - min > 1e-9 * Math.max(Math.abs(min), Math.abs(max)))
      for (let i = a; i < b; i++) {
        if (i > a) {
          if (cut(i)) {
            if (A < mid - band || B < mid - band) armed = true;
            if (armed && A < mid && B >= mid) {
              end = l + ((r - l) * (mid - A)) / (B - A);
              first ??= end;
              rises++;
            }
            if (B > mid + band) armed = false;
          } else if (!whole) close();
        }
        // blocks that stay on one side of the middle have no rise in them
        for (let j; (j = block(i)) >= 0; i += BLOCK) {
          const v = p.d[slot(i + BLOCK)];
          if (Math.max(p.hi[j], v) < mid - band) armed = true;
          else if (Math.min(p.lo[j], v) > mid + band) armed = false;
          else break;
        }
      }
    close();
    const from = t0 === -Infinity ? T[slot(a)] : Math.max(t0, 0),
      to = t1 === Infinity ? T[slot(b - 1)] : t1;
    return Object.assign(out, {
      min,
      max,
      mean: s / time,
      rms: Math.sqrt(s2 / time),
      f: over > 0 ? cycles / over : null,
      last: end,
      part: Math.min(1, time / (to - from)),
    });
  }
  /*
   * The lowest and highest of every 8 readings, worked out once: the pictures ask for them many
   * times. NaN where one of the 8 is missing. Only readings that will not change any more are in.
   */
  const BLOCK = 8;
  function keepUp(p) {
    const sure = Math.min(n - 1, p.how === "step" ? n : p.k),
      gone = n > KEEP ? Math.ceil((n - KEEP) / BLOCK) : 0;
    p.b = Math.max(p.b, gone);
    for (; (p.b + 1) * BLOCK < sure; p.b++) {
      const s = (p.b * BLOCK) % KEEP;
      let low = p.d[s],
        high = low;
      for (let i = s + 1; i < s + BLOCK; i++) {
        const v = p.d[i];
        if (v !== v) low = NaN;
        if (v < low) low = v;
        if (v > high) high = v;
      }
      p.lo[s / BLOCK] = low;
      p.hi[s / BLOCK] = high;
      if (!p.sum) continue;
      // the integrals over it, as far as the first reading of the next one
      let one = 0,
        two = 0;
      for (let i = s; i < s + BLOCK; i++) {
        const j = (i + 1) % KEEP,
          h = T[j] - T[i],
          A = p.d[i],
          B = p.d[j];
        one += (h * (A + B)) / 2;
        two += (h * (A * A + A * B + B * B)) / 3;
      }
      p.sum[s / BLOCK] = one;
      p.sum2[s / BLOCK] = two;
    }
  }
  /** the lowest, the highest and the last reading of a…b, for the axis */
  function range(p, a, b) {
    keepUp(p);
    const first = n > KEEP ? n - KEEP : 0;
    let low = Infinity,
      high = -Infinity,
      end = -1;
    for (let i = a; i < b; i++) {
      const at = first + i,
        s = at % KEEP;
      let v = p.d[s],
        w = v;
      if (!(at % BLOCK) && at / BLOCK < p.b && i + BLOCK <= b) {
        const j = s / BLOCK;
        if (p.lo[j] === p.lo[j]) {
          v = p.lo[j];
          w = p.hi[j];
          i += BLOCK - 1;
        }
      }
      if (v < low) low = v;
      if (w > high) high = w;
      if (v === v) end = i;
    }
    return end < 0 ? null : { low, high, end };
  }
  let shown = null; // the times at the edges of the picture, for the cursors
  let turn = 0; // whose numbers are worked out in this picture
  const say = (v, unit) => {
    if (v === null || v === undefined || v !== v) return "—";
    const a = Math.abs(v);
    if (a && (a < 1e-3 || a >= 1e5)) {
      const [m, e] = v.toExponential(2).split("e");
      return `${m}×10${[...String(+e)].map((c) => "⁰¹²³⁴⁵⁶⁷⁸⁹"[c] ?? "⁻").join("")} ${unit}`;
    }
    return `${+v.toPrecision(4)} ${unit}`;
  };

  // ---------------------------------------------------------------- the box under the page
  // a robot or a bar is read at its own steps; what is known once a picture, once a picture
  const HOW = {
    step: "",
    robot: "read at its own steps, straight lines between",
    frame: "read at its own steps, straight lines between",
    picture: "read once a picture, straight lines between",
  };
  const box = el("section");
  box.id = "scope";
  box.hidden = true;
  box.setAttribute("aria-label", "Graphs");
  box.innerHTML = `<header><b>Graphs</b>
    <button data-do="add">+ Probe</button>
    <label>width <select data-do="span"></select></label>
    <label title="each sweep starts where the first probe's value rises through its middle, so a repeating curve stands still"><input type="checkbox" data-do="still"> hold still</label>
    <label title="a phase plot: one probe over another, instead of over time"><input type="checkbox" data-do="pair"> one against the other</label>
    <label data-xy>up <select data-do="up" aria-label="the probe that goes up"></select></label>
    <label data-xy>across <select data-do="across" aria-label="the probe that goes across"></select></label>
    <span></span>
    <button data-do="marks" aria-pressed="false" title="two times on the graph: how far apart they are, and how much each reading changed between them">Cursors</button>
    <button data-do="csv" title="save every reading still kept, for a spreadsheet. The newest 180,000 are; older ones are gone. Saving the system saves the probes, not their readings.">Save readings</button>
    <button data-do="wipe">Clear</button>
    <button data-do="shut" aria-label="Close the graphs">×</button></header>
    <div class="sbody"><canvas></canvas><div class="slist"></div></div>`;
  $("graph").append(box);
  const act = (k) => box.querySelector(`[data-do="${k}"]`),
    cv = box.querySelector("canvas"),
    c = cv.getContext("2d"),
    rows = box.querySelector(".slist");
  for (const s of SPANS)
    act("span").append(
      new Option(s < 1 ? `${+(s * 1000).toFixed(0)} ms` : `${s} s`, s)
    );
  act("span").value = span;
  act("span").onchange = (e) => ((span = +e.target.value), (dirty = true));
  act("still").onchange = (e) => ((still = e.target.checked), (dirty = true));
  act("pair").onchange = (e) => {
    pair = e.target.checked;
    drawList();
  };
  act("across").onchange = (e) => ((xy[0] = +e.target.value), (dirty = true));
  act("up").onchange = (e) => ((xy[1] = +e.target.value), (dirty = true));
  act("shut").onclick = () => show(false);
  act("wipe").onclick = () => {
    forget();
    marks = null;
    act("marks").classList.remove("on");
    act("marks").setAttribute("aria-pressed", false);
    for (const p of list) p.was = null;
  };
  act("add").onclick = () => {
    aim = aim ? null : { at: null };
    act("add").classList.toggle("on", !!aim);
    if (aim) toast("Press the part or the wire to measure. Esc: never mind.");
  };
  act("csv").onclick = async () => {
    if (!n || !list.length) return toast("Nothing has been measured yet.");
    const all = len(),
      told = `${all.toLocaleString("en")} readings, from ${short(+T[slot(0)].toFixed(3))} to ${short(+last.toFixed(3))} s${n > KEEP ? ". Older ones are gone" : ""}.`,
      parts = [],
      b = act("csv");
    b.disabled = true;
    try {
      // in pieces, so that no picture waits for it
      let since = performance.now();
      for (const piece of lines(true)) {
        // turned into bytes here: all of them at once would hold the page for a tenth of a second
        parts.push(new Blob([piece]));
        if (performance.now() - since < 6) continue;
        await new Promise((r) => setTimeout(r));
        since = performance.now();
      }
    } finally {
      b.disabled = false;
    }
    const a = el("a");
    a.href = URL.createObjectURL(new Blob(parts, { type: "text/csv" }));
    a.download = "graphs.csv";
    a.click();
    setTimeout(() => URL.revokeObjectURL(a.href), 1000);
    toast(told);
  };
  /** the table of all readings, some rows at a time; `own`: of a copy, as the graphs go on */
  function* lines(own) {
    const quote = (s) => `"${s.replace(/"/g, '""')}"`,
      many = len(),
      begin = slot(0),
      copy = (d) => (own ? d.slice(0, many) : d),
      times = copy(T),
      cols = list.map((p) => copy(p.d));
    yield [
      quote("time (s)"),
      ...list.map((p) =>
        quote(
          `${p.whose}: ${p.name} (${p.unit})${HOW[p.how] && `, ${HOW[p.how]}`}`
        )
      ),
    ].join(",");
    for (let i = 0; i < many; ) {
      let s = "";
      for (const to = Math.min(many, i + 500); i < to; i++) {
        const k = (begin + i) % KEEP;
        s += "\n" + times[k];
        for (const d of cols) s += d[k] === d[k] ? "," + d[k] : ",";
      }
      yield s;
    }
  }
  const csv = () => [...lines()].join("");
  let high = 236; // pixels
  function show(yes) {
    if (yes !== on) fit(yes, high);
  }
  function fit(yes, tall) {
    on = yes;
    high = Math.round(
      Math.max(120, Math.min(tall, $("graph").clientHeight - 160))
    );
    grip.setAttribute("aria-valuenow", high);
    box.hidden = !on;
    button.setAttribute("aria-pressed", on);
    // the page above it keeps its scale and its middle
    const h = calcHost.clientHeight,
      v = [...view];
    $("graph").style.setProperty("--dock", on ? `${high}px` : "0px");
    calcHost.style.bottom = on ? `${high}px` : "0";
    calc.resize();
    const k = calcHost.clientHeight / h,
      mid = (v[2] + v[3]) / 2,
      r = ((v[3] - v[2]) / 2) * k,
      u = (v[0] + v[1]) / 2,
      s = (v[1] - v[0]) / 2;
    // a smaller page shows as much as before
    fitBounds([u - s / k, u + s / k, mid - r / k, mid + r / k]);
    if (!on) aim = null;
    drawList();
  }
  // the edge between the page and the graphs: dragged, or moved with the arrow keys
  const grip = el("div", "sgrip");
  grip.tabIndex = 0;
  grip.title = "drag, or use the arrow keys, for taller or lower graphs";
  for (const [k, v] of Object.entries({
    role: "separator",
    "aria-orientation": "horizontal",
    "aria-label": "Height of the graphs",
    "aria-valuemin": 120,
  }))
    grip.setAttribute(k, v);
  box.prepend(grip);
  grip.addEventListener("pointerdown", (e) => {
    e.preventDefault();
    const y = e.clientY,
      was = high,
      move = (o) => fit(true, was + y - o.clientY),
      up = () => {
        grip.removeEventListener("pointermove", move);
        grip.removeEventListener("pointerup", up);
        grip.removeEventListener("pointercancel", up);
      };
    grip.setPointerCapture(e.pointerId);
    grip.addEventListener("pointermove", move);
    grip.addEventListener("pointerup", up);
    grip.addEventListener("pointercancel", up);
  });
  grip.addEventListener("keydown", (e) => {
    const by = { ArrowUp: 24, ArrowDown: -24 }[e.key];
    if (!by) return;
    e.preventDefault();
    e.stopPropagation();
    fit(true, high + by);
  });
  const button = el("button", "", "Graphs");
  button.id = "graphs";
  button.title = "measure parts and wires, and draw what they do over time";
  button.setAttribute("aria-pressed", false);
  button.onclick = () => show(!on);
  $("collide").after(button);

  function drawList() {
    dirty = true;
    rows.replaceChildren();
    act("pair").disabled = list.length < 2;
    act("pair").checked = pair;
    act("marks").disabled = pair || !list.length;
    for (const x of box.querySelectorAll("[data-xy]")) x.hidden = !pair;
    if (!list.length) {
      const p = el(
        "p",
        "note",
        "Press “+ Probe”, then a part or a wire. Or choose a part and look under “Measure” in its panel."
      );
      const e = el("button", "", "Energy of the machines");
      e.title =
        "of the parts moved by one set of equations: not circuits, water, gas, bars or robots";
      e.onclick = () =>
        ["H", "T", "V"].forEach((k) => put({ kind: "whole" }, k));
      rows.append(p);
      if (N?.n) rows.append(e);
      return;
    }
    list.forEach((p, i) => {
      const r = el("div", "probe"),
        dot = el("i"),
        name = el("b", "", `${p.whose}: ${p.name}`),
        x = el("button", "", "×"),
        num = el("small");
      dot.style.background = hue(p);
      dot.textContent = i + 1;
      x.setAttribute("aria-label", `take the probe off: ${p.name}`);
      x.onclick = () => drop(p);
      p.row = num;
      r.append(dot, name, x, num);
      rows.append(r);
    });
    if (Math.max(...xy) >= list.length || xy[0] === xy[1]) xy = [0, 1];
    for (const [k, i] of [
      ["across", 0],
      ["up", 1],
    ]) {
      act(k).replaceChildren(
        ...list.map((p, j) => new Option(`${j + 1}: ${p.name}`, j))
      );
      act(k).value = xy[i];
    }
  }

  // ---------------------------------------------------------------- the picture
  /** round numbers for an axis */
  function ticks(a, b, many) {
    const raw = (b - a) / many,
      e = 10 ** Math.floor(Math.log10(raw)),
      s = [1, 2, 5, 10].find((k) => k * e >= raw) * e,
      out = [];
    for (let i = Math.ceil(a / s - 1e-9); i * s <= b + 1e-9 * s; i++)
      out.push(+(i * s).toPrecision(12));
    return out;
  }
  const short = (v) =>
    v && (Math.abs(v) < 1e-3 || Math.abs(v) >= 1e5)
      ? v.toExponential(1)
      : String(+v.toPrecision(6));
  const room = (lo, hi) => {
    const d = hi - lo,
      least = 1e-6 * Math.max(Math.abs(lo), Math.abs(hi), 1e-9);
    return d > least
      ? [lo - 0.08 * d, hi + 0.08 * d]
      : [lo - 0.5 * (Math.abs(lo) || 1), hi + 0.5 * (Math.abs(hi) || 1)];
  };
  function size() {
    const W = cv.clientWidth,
      H = cv.clientHeight,
      k = devicePixelRatio || 1;
    if (cv.width !== Math.round(W * k) || cv.height !== Math.round(H * k)) {
      cv.width = Math.round(W * k);
      cv.height = Math.round(H * k);
    }
    c.setTransform(k, 0, 0, k, 0, 0);
    c.clearRect(0, 0, W, H);
    c.font = FONT;
    return [W, H];
  }
  function line(points, colour, wide, alpha = 1) {
    c.globalAlpha = alpha;
    c.strokeStyle = colour;
    c.lineWidth = wide;
    c.lineJoin = "round";
    c.beginPath();
    points();
    c.stroke();
    c.globalAlpha = 1;
  }
  /**
   * A graph of p over time, t0 at the left edge and k pixels a second: where many readings fall on
   * one half pixel, its lowest and highest. Blocks that lie on one of them whole go in one piece.
   */
  function curve(p, a, b, t0, k, Y) {
    keepUp(p);
    const { d, lo, hi } = p,
      first = n > KEEP ? n - KEEP : 0;
    let col = null, // the half pixel being gathered, and the time it ends
      until = -Infinity,
      low = 0,
      high = 0,
      end = 0,
      up = true;
    const flush = () => {
      if (col === null) return;
      const x = col / 2,
        y = Y(low);
      if (up) c.moveTo(x, y);
      c.lineTo(x, y);
      if (high !== low) c.lineTo(x, Y(high));
      c.lineTo(x, Y(end));
      up = false;
    };
    for (let i = first + a, to = first + b; i < to; i++) {
      const s = i % KEEP,
        t = T[s];
      let v = d[s],
        w = v;
      if (v !== v) {
        flush();
        col = null;
        until = -Infinity;
        up = true;
        continue;
      }
      if (t >= until) {
        flush();
        col = Math.round(2 * (L + (t - t0) * k));
        until = t0 + ((col + 0.5) / 2 - L) / k;
        low = high = v;
      }
      if (
        !(i % BLOCK) &&
        i / BLOCK < p.b &&
        i + BLOCK <= to && // nothing from after the time shown
        T[s + BLOCK - 1] < until
      ) {
        const j = s / BLOCK;
        if (lo[j] === lo[j]) {
          v = lo[j];
          w = hi[j];
          i += BLOCK - 1;
        }
      }
      if (v < low) low = v;
      if (w > high) high = w;
      end = d[i % KEEP];
    }
    flush();
  }
  /** two times and what changed between them, of the readings nearest to them */
  function between(p, [ta, tb]) {
    if (len() < 2) return null;
    if (Math.min(ta, tb) < T[slot(0)] || Math.max(ta, tb) > last) return null;
    const i = near(Math.min(ta, tb)),
      j = near(Math.max(ta, tb)),
      a = p.d[slot(i)],
      b = p.d[slot(j)],
      time = T[slot(j)] - T[slot(i)];
    let gap = false;
    for (let k = i; k <= j && !gap; k++) gap = p.d[slot(k)] !== p.d[slot(k)];
    return {
      a,
      b,
      time,
      change: b - a,
      get rate() {
        return time > 0 ? this.change / time : null;
      },
      gap,
    };
  }
  /** the unit of so much of `u` a second */
  const PER = {
    "m/s": "m/s²",
    "rad/s": "rad/s²",
    J: "W",
    C: "A",
  };
  const across = (p) => {
    const d = marks && !pair && between(p, marks);
    if (!d) return [];
    if (d.a !== d.a || d.b !== d.b) return ["A to B: no reading at a cursor"];
    // a few of the last places of a 16-digit number are its rounding: said so, not shown as motion
    if (d.time > 0 && Math.abs(d.change) <= 2e-15 * Math.abs(d.a))
      return [`A to B: no change in 15 digits`];
    return [
      `A to B: ${d.change > 0 ? "+" : ""}${say(d.change, p.unit)}`,
      ...(d.rate === null
        ? []
        : [`${say(d.rate, PER[p.unit] ?? `${p.unit}/s`)} on average`]),
      ...(d.gap ? ["readings are missing between"] : []),
    ];
  };
  function draw() {
    // at rest there is nothing to draw again; the first picture at rest has every number new
    const now = [
        n,
        last,
        cv.clientWidth,
        cv.clientHeight,
        devicePixelRatio,
        Look.dark,
        marks,
        mouse,
        ...list.map((p) => p.k),
      ].join(),
      was = seen.split(",", 1)[0];
    if (now === seen && !dirty && quiet) return;
    const rested = quiet && !dirty,
      all = dirty;
    quiet = was === String(n);
    seen = now;
    dirty = false;
    const [W, H] = size();
    INK = Look.dark ? BLACK : WHITE;
    if (!list.length || n < 2) {
      c.fillStyle = INK.number;
      c.fillText(
        list.length ? "Press Play: nothing has moved yet." : "No probes yet.",
        16,
        24
      );
      return;
    }
    // the lines are drawn anew each time; the numbers beside them of one probe at a time, each a few
    // times a second: enough to be read, and no picture has to wait for all of them
    turn = (turn + 1) % (list.length + 1);
    let end = T[slot(len() - 1)];
    if (still && !pair) {
      // the last whole sweep that starts with a rise of the first probe
      const p = list[0];
      if (turn === list.length || !p.beat || quiet)
        p.beat = numbers(
          p,
          Math.max(0, from(end - 3 * span) - 1),
          len(),
          end - 3 * span,
          end
        );
      const m = p.beat;
      if (m?.f) {
        const back = Math.ceil((m.last + span - end) * m.f - 1e-9) / m.f;
        const start = m.last - Math.max(0, back);
        if (start >= T[slot(0)]) end = start + span;
      }
    }
    const t0 = end - span,
      a = Math.max(0, from(t0) - 1),
      b = Math.min(len(), from(end) + 1);
    const fresh = quiet
      ? rested
        ? [] // only the pointer has moved
        : list
      : list.filter((p, i) => all || i === turn || !p.m);
    for (const p of list) p.r = range(p, a, b);
    for (const p of fresh) p.m = numbers(p, a, b, t0, end);
    if (pair) against(W, H, a, b, quiet);
    else {
      overTime(W, H, a, b, t0, end);
      if (marks) drawMarks(W, H, t0, end);
    }
    shown = { t0, end, W };
    for (const p of marks && quiet ? list : fresh) {
      const m = p.m;
      if (p.row)
        p.row.textContent = !m
          ? "no reading"
          : [
              m.now === null
                ? "no reading here"
                : `${last - m.at < 0.05 ? "now" : `at ${short(+m.at.toFixed(3))} s`} ${say(m.now, p.unit)}`,
              ...(m.mean === null
                ? []
                : [
                    `from ${say(m.min, "")}to ${say(m.max, p.unit)}`,
                    `mean ${say(m.mean, p.unit)}`,
                    `rms ${say(m.rms, p.unit)}`,
                  ]),
              ...(m.f ? [say(m.f, "Hz")] : []),
              ...(m.part < 0.995
                ? [`read for ${Math.floor(100 * m.part)} % of the time shown`]
                : []),
              ...(HOW[p.how] ? [HOW[p.how]] : []),
            ]
              .join(" · ")
              .concat(across(p).length ? `\n${across(p).join(" · ")}` : "")
              .replace(/-(?=\d)/g, "−");
    }
  }
  // the look of 3Blue1Brown's graphs: black paper, quiet axes, a few bright lines, book figures
  // on black; and the same drawing in dark ink on white
  const BLACK = {
      paper: "#000",
      grid: "rgba(41, 171, 202, 0.2)",
      axis: "#777",
      number: "#aaa",
      text: "#eee",
    },
    WHITE = {
      paper: "#fff",
      grid: "#e6eef2",
      axis: "#8a94a3",
      number: "#5b6676",
      text: "#1a202c",
    },
    FONT =
      '13px "STIX Two Text", "Cambria Math", Cambria, "Times New Roman", serif',
    sign = (text) => String(text).replace(/^-/, "−");
  let INK = WHITE;
  const L = 54,
    R = 18;
  /** the point where a line now is: a dot in a soft light of its own colour */
  function glow(x, y, colour) {
    c.fillStyle = colour;
    for (const [r, alpha] of [
      [11, 0.12],
      [7.5, 0.22],
      [4, 1],
    ]) {
      c.globalAlpha = alpha;
      c.beginPath();
      c.arc(x, y, r, 0, 7);
      c.fill();
    }
    c.globalAlpha = 1;
  }
  function overTime(W, H, a, b, t0, t1) {
    // one lane for each unit, so that metres and amperes never share an axis
    const units = [...new Set(list.map((p) => p.unit))],
      foot = 18,
      h = (H - foot - 4) / units.length,
      X = (t) => L + ((t - t0) / (t1 - t0)) * (W - L - R);
    c.textAlign = "center";
    for (const t of ticks(t0, t1, Math.max(3, W / 110))) {
      if (t < -1e-12) continue;
      c.fillStyle = INK.grid;
      c.fillRect(X(t), 4, 1, H - foot - 4);
      c.fillStyle = INK.number;
      c.fillText(`${sign(short(t))} s`, X(t), H - 5);
    }
    units.forEach((unit, k) => {
      const mine = list.filter((p) => p.unit === unit),
        top = 4 + k * h,
        ms = mine.map((p) => p.r).filter(Boolean);
      if (!ms.length) return;
      const [lo, hi] = room(
          Math.min(...ms.map((m) => m.low)),
          Math.max(...ms.map((m) => m.high))
        ),
        Y = (v) => top + h - 3 - ((v - lo) / (hi - lo)) * (h - 6);
      c.textAlign = "right";
      for (const v of ticks(lo, hi, Math.max(2, h / 34))) {
        c.fillStyle = v === 0 ? INK.axis : INK.grid;
        c.fillRect(L, Y(v), W - L - R, 1);
        c.fillStyle = INK.number;
        c.fillText(sign(short(v)), L - 7, Y(v) + 4);
      }
      c.textAlign = "left";
      c.fillStyle = INK.text;
      c.fillText(unit, 6, top + 13);
      c.fillStyle = INK.axis;
      c.fillRect(L, top + 3, 1, h - 6);
      c.save();
      c.beginPath();
      c.rect(L, top, W - L - R, h);
      c.clip();
      for (const p of mine)
        if (p.was)
          line(
            () => {
              let pen = false;
              p.was.t.forEach((t, i) => {
                const v = p.was.v[i],
                  see = v === v && t >= t0 - 1 && t <= t1 + 1;
                if (see) pen ? c.lineTo(X(t), Y(v)) : c.moveTo(X(t), Y(v));
                pen = see;
              });
            },
            hue(p),
            1.4,
            0.4
          );
      for (const p of mine)
        line(() => curve(p, a, b, t0, (W - L - R) / (t1 - t0), Y), hue(p), 2.4);
      c.restore();
      // where each of them is at the right edge, if it was read there
      const e = slot(Math.max(a, Math.min(len(), from(t1) + 1) - 1));
      for (const p of mine)
        if (p.d[e] === p.d[e] && T[e] >= t0 && T[e] <= t1)
          glow(X(T[e]), Y(p.d[e]), hue(p));
      // whose line it is, without the colours
      mine.forEach((p, j) => {
        const i = Math.max(
            a,
            Math.min(
              b - 1,
              from(t1 - ((t1 - t0) * (26 + 19 * j)) / (W - L - R))
            )
          ),
          v = p.d[slot(i)],
          x = X(T[slot(i)]);
        if (v !== v || x < L + 8 || x > W - R) return;
        c.fillStyle = INK.paper;
        c.beginPath();
        c.arc(x, Y(v), 9, 0, 7);
        c.fill();
        c.fillStyle = hue(p);
        c.beginPath();
        c.arc(x, Y(v), 7, 0, 7);
        c.fill();
        c.fillStyle = INK.paper;
        c.font = "bold 10px system-ui, sans-serif";
        c.textAlign = "center";
        c.fillText(list.indexOf(p) + 1, x, Y(v) + 3.5);
        c.font = FONT;
      });
      if (mouse && mouse[0] > L && mouse[0] < W - R) {
        const t = t0 + ((mouse[0] - L) / (W - L - R)) * (t1 - t0),
          i = Math.min(len() - 1, from(t)),
          s = slot(i);
        if (t <= T[slot(len() - 1)] && t >= T[slot(0)]) {
          c.fillStyle = INK.number;
          c.fillRect(X(T[s]), top, 1, h);
          mine.forEach((p, j) => {
            if (p.d[s] !== p.d[s]) return;
            c.fillStyle = hue(p);
            c.beginPath();
            c.arc(X(T[s]), Y(p.d[s]), 3.5, 0, 7);
            c.fill();
            const text = `${say(p.d[s], unit)}${k + j ? "" : `  at ${short(+T[s].toFixed(5))} s`}`,
              left = X(T[s]) > W - 170;
            c.textAlign = left ? "right" : "left";
            c.lineWidth = 4;
            c.strokeStyle = INK.paper;
            const x = X(T[s]) + (left ? -8 : 8),
              y = top + 14 + 14 * j;
            c.strokeText(text, x, y);
            c.fillText(text, x, y);
          });
        }
      }
    });
  }
  /** the two cursors, and the time between them */
  function drawMarks(W, H, t0, t1) {
    // they stand on readings, the ones the numbers beside are worked out from
    const X = (t) => L + ((t - t0) / (t1 - t0)) * (W - L - R),
      gone = Math.min(...marks) < T[slot(0)] || Math.max(...marks) > last,
      times = marks.map((t) => T[slot(near(t))]),
      [a, b] = [Math.min(...times), Math.max(...times)];
    if (!gone)
      for (const t of new Set(times)) {
        if (t < t0 || t > t1) continue;
        const name = a === b ? "A B" : t === a ? "A" : "B",
          wide = 8 * name.length + 8;
        c.fillStyle = INK.text;
        c.fillRect(X(t) - 0.5, 4, 1, H - 22);
        c.beginPath();
        c.roundRect(X(t) - wide / 2, H - 34, wide, 15, 3);
        c.fill();
        c.fillStyle = INK.paper;
        c.textAlign = "center";
        c.fillText(name, X(t), H - 23);
      }
    // as many places as tell one reading from the next
    const places = Math.max(
        0,
        Math.min(9, 1 - Math.floor(Math.log10((t1 - t0) / (W - L - R))))
      ),
      at = (t) => +t.toFixed(places);
    const text = gone
      ? "A cursor is outside the readings kept: press the graph to bring it back"
      : a === b
        ? `Same sample, at ${at(a)} s`
        : `A ${at(a)} s · B ${at(b)} s · Δt ${say(b - a, "s")} · 1/Δt ${say(1 / (b - a), "Hz")}`;
    c.textAlign = "center";
    c.lineWidth = 4;
    c.strokeStyle = INK.paper;
    c.strokeText(text, (L + W) / 2, 15);
    c.fillStyle = INK.text;
    c.fillText(text, (L + W) / 2, 15);
  }
  /** one probe over another: for a place and its speed, the phase portrait */
  function against(W, H, a, b, whole) {
    const [p, r] = xy.map((i) => list[i]),
      m = p.r,
      s = r.r;
    if (!m || !s) return;
    const [x0, x1] = room(m.low, m.high),
      [y0, y1] = room(s.low, s.high),
      X = (v) => L + ((v - x0) / (x1 - x0)) * (W - L - R),
      Y = (v) => H - 20 - ((v - y0) / (y1 - y0)) * (H - 26);
    c.textAlign = "center";
    for (const v of ticks(x0, x1, W / 110)) {
      c.fillStyle = v === 0 ? INK.axis : INK.grid;
      c.fillRect(X(v), 6, 1, H - 26);
      c.fillStyle = INK.number;
      c.fillText(sign(short(v)), X(v), H - 6);
    }
    c.textAlign = "right";
    for (const v of ticks(y0, y1, H / 40)) {
      c.fillStyle = v === 0 ? INK.axis : INK.grid;
      c.fillRect(L, Y(v), W - L - R, 1);
      c.fillStyle = INK.number;
      c.fillText(sign(short(v)), L - 7, Y(v) + 4);
    }
    // while it runs, some 6000 points; at rest, every reading. A stretch without a gap always has
    // its first and its last, and the line is broken wherever either reading is missing
    const every = whole ? 1 : Math.max(1, Math.floor((b - a) / 6000)),
      first = n > KEEP ? n - KEEP : 0,
      done = Math.min(p.b, r.b) * BLOCK; // range() has just brought the blocks up to date
    let joint = -1; // the last time both were read
    line(
      () => {
        let pen = false,
          drawn = -1;
        const point = (i) => {
          const j = slot(i);
          c[pen ? "lineTo" : "moveTo"](X(p.d[j]), Y(r.d[j]));
          pen = true;
          drawn = i;
        };
        const lift = () => {
          if (pen && drawn !== joint) point(joint);
          pen = false;
        };
        for (let i = a; i < b; ) {
          const j = slot(i),
            k = j / BLOCK;
          // eight at a time where none of them is missing
          if (
            every > 1 &&
            j % BLOCK === 0 &&
            i + BLOCK <= b &&
            first + i + BLOCK <= done &&
            p.lo[k] === p.lo[k] &&
            r.lo[k] === r.lo[k]
          ) {
            if (!pen) point(i);
            const next = i + ((every - ((i - a) % every)) % every);
            for (let l = next; l < i + BLOCK; l += every)
              if (l !== drawn) point(l);
            i += BLOCK;
            joint = i - 1;
            continue;
          }
          if (Number.isFinite(p.d[j] - r.d[j])) {
            joint = i;
            if (!pen || (i - a) % every === 0) point(i);
          } else lift();
          i++;
        }
        lift();
      },
      hue(r),
      2
    );
    if (joint >= 0) {
      const e = slot(joint);
      glow(X(p.d[e]), Y(r.d[e]), hue(r));
    }
    c.fillStyle = INK.text;
    c.fillText(`${p.name} (${p.unit}) →`, W - R - 4, H - 24);
    c.textAlign = "left";
    c.fillText(`↑ ${r.name} (${r.unit})`, L + 6, 16);
  }
  let drag = false;
  const timeAt = (x) =>
    Math.max(
      T[slot(0)],
      Math.min(
        last,
        shown.t0 + ((x - L) / (shown.W - L - R)) * (shown.end - shown.t0)
      )
    );
  cv.addEventListener("pointermove", (e) => {
    mouse = [e.offsetX, e.offsetY];
    if (drag && marks && shown && n) marks[held] = timeAt(e.offsetX);
  });
  cv.addEventListener("pointerdown", (e) => {
    if (!marks || pair || !shown || !n) return;
    // the nearer of the two comes to where it was pressed; one whose readings are gone, first
    const t = timeAt(e.offsetX),
      lost = marks.findIndex((m) => m < T[slot(0)] || m > last);
    held =
      lost >= 0
        ? lost
        : Math.abs(marks[0] - t) <= Math.abs(marks[1] - t)
          ? 0
          : 1;
    marks[held] = t;
    drag = true;
    cv.setPointerCapture(e.pointerId);
  });
  for (const k of ["pointerup", "pointercancel"])
    cv.addEventListener(k, () => (drag = false));
  cv.addEventListener("keydown", (e) => {
    const by = { ArrowLeft: -1, ArrowRight: 1 }[e.key];
    if (!by || !marks || pair || !shown || !n) return;
    e.preventDefault();
    e.stopPropagation();
    // a pixel further, and at least to the next reading
    const pixel = (shown.end - shown.t0) / (shown.W - L - R),
      i = near(marks[held]),
      next = T[slot(Math.max(0, Math.min(len() - 1, i + by)))],
      t = T[slot(i)] + by * pixel * (e.shiftKey ? 10 : 1);
    marks[held] = Math.max(
      T[slot(0)],
      Math.min(last, by > 0 ? Math.max(t, next) : Math.min(t, next))
    );
  });
  act("marks").onclick = () => {
    if (marks) marks = null;
    else {
      if (!shown || n < 2) return toast("Nothing has been measured yet.");
      const a = Math.max(shown.t0, T[slot(0)]),
        b = Math.min(shown.end, last);
      marks = [a + (b - a) / 3, a + (2 * (b - a)) / 3];
      cv.tabIndex = 0;
      toast("Drag A and B along the graph, or press the arrow keys on it.");
    }
    act("marks").setAttribute("aria-pressed", !!marks);
    act("marks").classList.toggle("on", !!marks);
    dirty = true;
  };
  cv.addEventListener("pointerleave", () => (mouse = null));

  // ---------------------------------------------------------------- on the page
  /** where a probe sits */
  function spot(of) {
    if (of.kind === "part") {
      const p = byId(of.id);
      return p && (posOf(p.id) ?? posOf(`${p.id}:a`) ?? posOf(p.parent));
    }
    if (of.kind === "wire") return of.at;
    const c0 = of.kind === "comp" && comp(of.id);
    return c0
      ? (Frames.motion(c0) ?? Robots.motion(c0) ?? [c0.x, c0.y]).slice(0, 2)
      : null;
  }
  function tags(m) {
    if (!on) return;
    // the probes of things at one place stand together, by their numbers
    const there = [];
    list.forEach((p, i) => {
      const at = spot(p.of);
      if (!at) return;
      const [x, y] = m.px(...at),
        g = there.find((g) => Math.hypot(g.x - x, g.y - y) < 14);
      if (g) g.of.push(i);
      else there.push({ x, y, of: [i] });
    });
    octx.save();
    octx.setLineDash([]);
    octx.lineWidth = 1.5;
    octx.font = "bold 10px system-ui, sans-serif";
    octx.textAlign = "center";
    octx.textBaseline = "middle";
    for (const { x, y, of } of there) {
      const X = x + 18,
        Y = y - 20,
        shown = of.length > 3 ? of.slice(0, 2) : of;
      octx.strokeStyle = octx.fillStyle = list[of[0]].colour;
      octx.beginPath();
      octx.moveTo(x, y);
      octx.lineTo(X - 6, Y + 6);
      octx.stroke();
      octx.beginPath();
      octx.arc(x, y, 2.5, 0, 7);
      octx.fill();
      shown.forEach((i, k) => {
        octx.fillStyle = list[i].colour;
        octx.beginPath();
        octx.arc(X + 17 * k, Y, 8, 0, 7);
        octx.fill();
        octx.fillStyle = "#fff";
        octx.fillText(i + 1, X + 17 * k, Y + 0.5);
      });
      if (shown.length === of.length) continue;
      octx.fillStyle = "#4a5568";
      octx.beginPath();
      octx.roundRect(X + 26, Y - 8, 24, 16, 8);
      octx.fill();
      octx.fillStyle = "#fff";
      octx.fillText(`+${of.length - 2}`, X + 38, Y + 0.5);
    }
    octx.restore();
  }
  /** what a new probe on this reads first */
  const FIRST = ["v", "I", "V", "w:th", "w:phi", "H", "F", "L"];
  function start(of) {
    const all = offers(of),
      k = FIRST.find((f) => all.some((o) => o[0] === f)) ?? all[0]?.[0];
    if (!k) return toast("Nothing here can be measured yet.");
    // a body's place says more than its speed
    put(of, all.some((o) => o[0] === "x") ? "x" : k);
  }
  function under(e) {
    const c0 = Ease.under(e);
    if (c0) return { kind: "comp", id: prefix() + c0.id };
    const p = !ckt.path.length && hit(e);
    if (p) return { kind: "part", id: p.id };
    const W = wireNear(e, 10);
    return W ? wireOf(W, toMath(e)) : null;
  }
  const wireOf = (W, m) => {
    // the wire's voltage is that of the pin at its end; a joint in the wire is one too
    const [id, pin] = W[0];
    return {
      kind: "wire",
      id: prefix() + id,
      pin,
      at: m ? [m.x, m.y] : null,
    };
  };
  calcHost.addEventListener(
    "pointerdown",
    (e) => {
      if (!aim) return;
      e.stopPropagation();
      e.preventDefault();
      const of = under(e);
      if (!of) return toast("There is nothing to measure there.");
      aim = null;
      act("add").classList.remove("on");
      start(of);
    },
    true
  );
  window.addEventListener(
    "keydown",
    (e) => {
      if (!aim || e.key !== "Escape") return;
      aim = null;
      act("add").classList.remove("on");
      e.stopImmediatePropagation();
    },
    true
  );
  /** what is chosen now, for its panel */
  function chosen() {
    if (selected && byId(selected)) return { kind: "part", id: selected };
    if (ckt.sel.size === 1)
      return { kind: "comp", id: prefix() + [...ckt.sel][0] };
    if (ckt.selWire) {
      const way = wirePath(ckt.selWire),
        at = way?.[way.length >> 1];
      return wireOf(ckt.selWire, at && { x: at[0], y: at[1] });
    }
    return null;
  }
  {
    const render = renderPanel;
    renderPanel = () => {
      render();
      const of = chosen();
      if (!of) return;
      const all = offers(of);
      if (!all.length) return;
      const s = el("section", "measure");
      s.append(el("h3", "", "Measure"));
      for (const [key, name, unit] of all) {
        const b = el("button", "", name.split(",")[0]),
          is = () => list.find((p) => p.key === key && same(p.of, of));
        b.title = `${name}, in ${unit}: draw it over time`;
        b.setAttribute("aria-pressed", !!is());
        b.onclick = () => {
          is() ? drop(is()) : put(of, key);
          b.setAttribute("aria-pressed", !!is());
        };
        s.append(b);
      }
      s.dataset.tab = "part";
      $("panel").append(s);
    };
    const build = rebuild;
    rebuild = (o) => {
      build(o);
      relink();
    };
    const clear = clearAll;
    clearAll = () => {
      clear();
      list = [];
      pair = false;
      marks = null;
      act("marks").classList.remove("on");
      act("marks").setAttribute("aria-pressed", false);
      forget();
      drawList();
    };
  }
  let skip = 0;
  // ---------------------------------------------------------------- two whose answers are known
  const HOME = {
    "A spring and its graphs": "Machines",
    "An oscilloscope on a filter": "Circuits and computers",
  };
  const later = (f) => queueMicrotask(f); // once the system stands
  Object.assign(PRESETS, {
    "A spring and its graphs": () => {
      const p = addPart("cart", { props: { M: 1, y: 0, b: 0 } });
      addPart("spring", { parent: p.id, props: { k: 4, c: 0, s: 3, d: -3 } });
      state[`${p.id}:x`] = { q: 1, w: 0 };
      presetNote = {
        title: "A spring and its graphs",
        html: String.raw`<ul><li>A mass of 1 kg on a spring of 4 N/m, let go 1 m from rest: $x=\cos 2t$, $v=-2\sin 2t$, and the energy stays 2 J</li><li>The place, the speed and the energies are read after every step of the motion</li><li>Tick “one against the other” to see the speed over the place: a closed ellipse, since nothing is lost</li><li>Give the spring some damping, and the ellipse winds in. The run before stays behind it, pale</li></ul>`,
      };
      later(() => {
        act("span").value = span = 10;
        act("still").checked = still = false;
        const of = { kind: "part", id: p.id };
        put(of, "x");
        put(of, "vx");
        for (const k of ["H", "T", "V"]) put({ kind: "whole" }, k);
      });
      return [-4, 4, -1.6, 2.4];
    },
    "An oscilloscope on a filter": () => {
      const c = drawing(
        [
          ["s", "ac", -6, 0, { eps: 5, f: 1 }, { r: 3 }],
          ["r", "resistor", 0, 5, { R: 1000 }],
          ["k", "capacitor", 6, 0, { C: 0.0004 }, { r: 3 }],
          ["g", "ground", 0, -7],
        ],
        [
          ["s.0", "r.0"],
          ["r.1", "k.0"],
          ["k.1", "g.0"],
          ["s.1", "g.0"],
        ]
      );
      presetNote = {
        title: "An oscilloscope on a filter",
        html: String.raw`<ul><li>The supply swings between $\pm 5\ \mathrm{V}$ once a second, through 1000 Ω into 400 µF</li><li>The capacitor's swing is smaller: $\frac{1}{\sqrt{1+\left(2\pi fRC\right)^{2}}}=0.370$ of the supply's, 1.85 V, and it comes later</li><li>The graphs hold still, as on an oscilloscope: each sweep starts where the supply rises through zero</li><li>Raise the frequency in the supply's panel, and less and less gets through: a low-pass filter</li></ul>`,
      };
      later(() => {
        put({ kind: "comp", id: c.s.id }, "V");
        put({ kind: "comp", id: c.k.id }, "V");
        put({ kind: "comp", id: c.k.id }, "I");
        act("span").value = span = 2;
        act("still").checked = still = true;
      });
      return [-3.6, 3.6, -2.6, 2.4];
    },
  });
  return {
    HOME,
    step,
    first,
    inner,
    start,
    put,
    /** each picture: the tags on the page, and the graphs every other one */
    frame(m) {
      if (n)
        for (const p of list)
          if (p.how === "picture" && p.t !== last) lay(p, last, value(p));
      tags(m);
      if (on && ++skip % 2) draw();
    },
    chosen,
    show,
    under,
    numbers: () => list.map((p) => numbers(p, 0, len())),
    csv,
    /** all of it as it is now; what comes back puts it there again */
    hold() {
      const was = { list, n, last, on, span, still, pair, xy, high, marks },
        times = T?.slice();
      return () => {
        ({ list, n, last, span, still, pair, xy, high, marks } = was);
        if (times) T = times;
        act("span").value = span;
        act("still").checked = still;
        relink();
        if (on !== was.on) fit(was.on, high);
        drawList();
      };
    },
    save: () =>
      list.length
        ? {
            on,
            span,
            still,
            pair,
            xy,
            high,
            list: list.map(({ of, key }) => ({ of, key })),
          }
        : undefined,
    open(d) {
      if (!d) return show(false);
      if (SPANS.includes(d.span)) act("span").value = span = d.span;
      act("still").checked = still = !!d.still;
      for (const p of Array.isArray(d.list) ? d.list : [])
        if (p?.of?.kind) put(p.of, p.key, { quiet: true });
      pair = !!d.pair && list.length > 1;
      if (
        Array.isArray(d.xy) &&
        d.xy.every((i) => Number.isInteger(i) && list[i])
      )
        xy = d.xy.slice(0, 2);
      if (Number.isFinite(d.high)) high = d.high;
      show(d.on !== false);
      drawList();
    },
    get list() {
      return list;
    },
  };
})();
