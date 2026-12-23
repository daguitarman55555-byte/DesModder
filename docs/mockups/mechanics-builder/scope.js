/*
 * Graphs of what is measured. A probe is put on a part, a wire or the whole system and reads one
 * number of it. It is read after every step of the physics, with that step's own time, not once a
 * picture, so nothing between two pictures is missed and a slow page changes no graph. Reading
 * changes nothing in the system.
 * Machines and circuits step together and give the graphs their times. Bars and robots take steps
 * of their own just after: they are read there, and laid between those times on straight lines. What
 * is worked out once a picture (water, gas, heat outside a circuit) is read once a picture, and says so.
 */
const Scope = (() => {
  const $ = (id) => document.getElementById(id);
  const el = (tag, cls = "", text = "") =>
    Object.assign(document.createElement(tag), {
      className: cls,
      textContent: text,
    });
  const COLOURS = [
    "#2563eb",
    "#c2410c",
    "#0f766e",
    "#9333ea",
    "#b91c1c",
    "#4d7c0f",
    "#0369a1",
    "#a21caf",
  ];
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
    mouse = null;
  const len = () => Math.min(n, KEEP),
    slot = (i) => (n > KEEP ? (n + i) % KEEP : i); // the i-th oldest sample

  // ---------------------------------------------------------------- what can be measured
  const plain = (c) => plainName(c.q);
  const SLOT_UNIT = { Q: "C" };
  const has = (id) => !!N?.pos.get(id);
  const Z = new Float64Array(64);
  /** where a machine part is, and how fast it goes there: dr/dt = (∂r/∂q)·q̇ */
  function motion(id) {
    const f = N.pos.get(id);
    let a, b;
    const EPS = 1e-5;
    return {
      place: (k) => f[k](q, w, Z, N.p),
      speed(k) {
        if (a?.length !== q.length) {
          a = new Float64Array(q.length);
          b = new Float64Array(q.length);
        }
        // over a time so short that the difference is good to ten digits
        for (let i = 0; i < q.length; i++) {
          a[i] = q[i] + EPS * w[i];
          b[i] = q[i] - EPS * w[i];
        }
        return (f[k](a, w, Z, N.p) - f[k](b, w, Z, N.p)) / (2 * EPS);
      },
    };
  }
  const energy = () => (N.n ? N.E(q, w, w, N.p) : 0);
  let rest = null;
  /** the energy with everything stopped where it is */
  const potential = () => {
    if (!N.n) return 0;
    if (rest?.length !== w.length) rest = new Float64Array(w.length);
    return N.E(q, rest, rest, N.p);
  };
  const WHOLE = {
    H: ["total energy H", "J", energy],
    T: ["kinetic energy T", "J", () => energy() - potential()],
    V: ["potential energy V", "J", potential],
    lost: ["energy lost", "J", () => Wloss],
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
    if (of.kind === "whole") return "the whole system";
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
      was: null,
    });
    if (!quiet) show(true);
    drawList();
  }
  function drop(p) {
    list = list.filter((x) => x !== p);
    if (list.length < 2) pair = false;
    drawList();
  }
  const forget = () => {
    n = 0;
    last = -1;
    for (const p of list) {
      p.k = 0;
      p.t = null;
    }
  };
  /** a new run: the one before stays, pale, behind it */
  function again() {
    if (n > 20)
      for (const p of list) {
        const t = [],
          v = [],
          step = Math.max(1, Math.floor(len() / 4000));
        for (let i = 0; i < len(); i += step) {
          t.push(T[slot(i)]);
          v.push(p.d[slot(i)]);
        }
        p.was = { t, v };
      }
    forget();
  }
  /** the system was built anew: every probe finds its number again, or goes */
  function relink() {
    if (!list.length) return;
    const all = list.length;
    list = list.filter((p) => {
      const o = offers(p.of).find((x) => x[0] === p.key);
      if (!o) return false;
      p.read = o[3];
      p.how = o[4] ?? "step";
      return true;
    });
    if (list.length !== all) drawList();
  }

  /** after each step of the physics, at that step's time */
  function step(t) {
    if (!list.length) return;
    if (t < last) again();
    last = t;
    const k = n % KEEP;
    T[k] = t;
    for (const p of list) p.d[k] = p.how === "step" ? value(p) : NaN;
    n++;
  }
  function value(p) {
    try {
      return p.read();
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
  function lay(p, t, v) {
    if (p.t !== null && t < p.t) return;
    p.k = Math.max(p.k, n - KEEP);
    for (; p.k < n && T[p.k % KEEP] <= t + 1e-9; p.k++) {
      const s = T[p.k % KEEP];
      p.d[p.k % KEEP] =
        p.t === null || t - p.t < 1e-12
          ? v
          : p.v + ((v - p.v) * (s - p.t)) / (t - p.t);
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
  /**
   * Over samples a…b. Mean and effective value are integrals over time (trapezoids), since the
   * steps need not be equal. The frequency is that of its rises through the middle: from the first
   * to the last of them, each found between two samples; a wobble smaller than a tenth of the
   * swing does not count.
   */
  function numbers(p, a, b) {
    let min = Infinity,
      max = -Infinity;
    for (let i = a; i < b; i++) {
      const v = p.d[slot(i)];
      if (v < min) min = v;
      if (v > max) max = v;
    }
    if (!(max >= min)) return null;
    let s = 0,
      s2 = 0,
      time = 0;
    const mid = (min + max) / 2,
      band = 0.05 * (max - min);
    let armed = false,
      first = null,
      end = null,
      rises = -1;
    for (let i = a + 1; i < b; i++) {
      const u = p.d[slot(i - 1)],
        v = p.d[slot(i)],
        t0 = T[slot(i - 1)],
        h = T[slot(i)] - t0;
      if (u !== u || v !== v) continue;
      s += ((u + v) / 2) * h;
      s2 += ((u * u + u * v + v * v) / 3) * h;
      time += h;
      if (v < mid - band) armed = true;
      if (armed && u < mid && v >= mid) {
        const at = t0 + (h * (mid - u)) / (v - u);
        first ??= at;
        end = at;
        rises++;
      }
      if (v > mid + band) armed = false;
    }
    const size = Math.max(Math.abs(min), Math.abs(max));
    let now = b - 1; // the last steps may not be read yet
    while (now > a && p.d[slot(now)] !== p.d[slot(now)]) now--;
    return {
      now: p.d[slot(now)],
      end: now,
      min,
      max,
      mean: time ? s / time : min,
      rms: time ? Math.sqrt(s2 / time) : Math.abs(min),
      f: rises > 0 && max - min > 1e-9 * size ? rises / (end - first) : null,
      last: end,
    };
  }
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
  const box = el("section");
  box.id = "scope";
  box.hidden = true;
  box.setAttribute("aria-label", "Graphs");
  box.innerHTML = `<header><b>Graphs</b>
    <button data-do="add">+ Probe</button>
    <label>width <select data-do="span"></select></label>
    <label title="each sweep starts where the first probe's value rises through its middle, so a repeating curve stands still"><input type="checkbox" data-do="still"> hold still</label>
    <label title="the second probe over the first, instead of over time"><input type="checkbox" data-do="pair"> one against the other</label>
    <span></span>
    <button data-do="csv" title="every sample, for a spreadsheet">Save as CSV</button>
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
  act("span").onchange = (e) => (span = +e.target.value);
  act("still").onchange = (e) => (still = e.target.checked);
  act("pair").onchange = (e) => (pair = e.target.checked);
  act("shut").onclick = () => show(false);
  act("wipe").onclick = () => {
    forget();
    for (const p of list) p.was = null;
  };
  act("add").onclick = () => {
    aim = aim ? null : { at: null };
    act("add").classList.toggle("on", !!aim);
    if (aim) toast("Press the part or the wire to measure. Esc: never mind.");
  };
  act("csv").onclick = () => {
    if (!n || !list.length) return toast("Nothing has been measured yet.");
    const a = el("a");
    a.href = URL.createObjectURL(new Blob([csv()], { type: "text/csv" }));
    a.download = "graphs.csv";
    a.click();
    setTimeout(() => URL.revokeObjectURL(a.href), 1000);
  };
  function csv() {
    const quote = (s) => `"${s.replace(/"/g, '""')}"`,
      out = [
        [
          quote("time (s)"),
          ...list.map((p) => quote(`${p.whose}: ${p.name} (${p.unit})`)),
        ].join(","),
      ];
    for (let i = 0; i < len(); i++) {
      const k = slot(i);
      out.push(
        [T[k], ...list.map((p) => (p.d[k] === p.d[k] ? p.d[k] : ""))].join(",")
      );
    }
    return out.join("\n");
  }
  const HIGH = 236;
  function show(yes) {
    if (yes === on) return;
    on = yes;
    box.hidden = !on;
    button.setAttribute("aria-pressed", on);
    // the page above it keeps its scale and its middle
    const h = calcHost.clientHeight,
      v = [...view];
    $("graph").style.setProperty("--dock", on ? `${HIGH}px` : "0px");
    calcHost.style.bottom = on ? `${HIGH}px` : "0";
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
  const button = el("button", "", "Graphs");
  button.id = "graphs";
  button.title = "measure parts and wires, and draw what they do over time";
  button.setAttribute("aria-pressed", false);
  button.onclick = () => show(!on);
  $("collide").after(button);

  function drawList() {
    rows.replaceChildren();
    if (!list.length) {
      const p = el(
        "p",
        "note",
        "Press “+ Probe”, then a part or a wire. Or choose a part and look under “Measure” in its panel."
      );
      const e = el("button", "", "Energy of the whole system");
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
      dot.style.background = p.colour;
      dot.textContent = i + 1;
      x.setAttribute("aria-label", `take the probe off: ${p.name}`);
      x.onclick = () => drop(p);
      p.row = num;
      r.append(dot, name, x, num);
      rows.append(r);
    });
    act("pair").disabled = list.length < 2;
    act("pair").checked = pair;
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
    c.font = "11px system-ui, sans-serif";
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
  /** a graph of p over time: where many samples fall on one column, its lowest and highest */
  function curve(p, a, b, X, Y) {
    let col = -1,
      lo = 0,
      hi = 0,
      end = 0,
      up = true;
    const flush = () => {
      if (col < 0) return;
      const x = col / 2;
      if (up) c.moveTo(x, lo);
      c.lineTo(x, lo);
      if (hi !== lo) c.lineTo(x, hi);
      c.lineTo(x, end);
      up = false;
    };
    for (let i = a; i < b; i++) {
      const v = p.d[slot(i)];
      if (v !== v) {
        flush();
        col = -1;
        up = true;
        continue;
      }
      const x = Math.round(2 * X(T[slot(i)])),
        y = Y(v);
      if (x !== col) {
        flush();
        col = x;
        lo = hi = y;
      } else {
        lo = Math.min(lo, y);
        hi = Math.max(hi, y);
      }
      end = y;
    }
    flush();
  }
  function draw() {
    const [W, H] = size();
    if (!list.length || n < 2) {
      c.fillStyle = "#718096";
      c.fillText(
        list.length ? "Press Play: nothing has moved yet." : "No probes yet.",
        16,
        24
      );
      return;
    }
    let end = T[slot(len() - 1)];
    if (still && !pair) {
      // the last whole sweep that starts with a rise of the first probe
      const m = numbers(list[0], from(end - 3 * span), len());
      if (m?.f) {
        const back = Math.ceil((m.last + span - end) * m.f - 1e-9) / m.f;
        const start = m.last - Math.max(0, back);
        if (start >= T[slot(0)]) end = start + span;
      }
    }
    const t0 = end - span,
      a = Math.max(0, from(t0) - 1),
      b = Math.min(len(), from(end) + 1);
    if (pair) against(W, H, a, b);
    else overTime(W, H, a, b, t0, end);
    for (const p of list) {
      const m = numbers(p, a, b);
      if (p.row)
        p.row.textContent = m
          ? `${say(m.now, p.unit)} · from ${say(m.min, "")}to ${say(m.max, p.unit)} · mean ${say(m.mean, p.unit)} · rms ${say(m.rms, p.unit)}${m.f ? ` · ${say(m.f, "Hz")}` : ""}${p.how === "picture" ? " · read once a picture" : ""}`
          : "no reading";
    }
  }
  const L = 54,
    R = 10;
  function overTime(W, H, a, b, t0, t1) {
    // one lane for each unit, so that metres and amperes never share an axis
    const units = [...new Set(list.map((p) => p.unit))],
      foot = 18,
      h = (H - foot - 4) / units.length,
      X = (t) => L + ((t - t0) / (t1 - t0)) * (W - L - R);
    c.textAlign = "center";
    for (const t of ticks(t0, t1, Math.max(3, W / 110))) {
      if (t < -1e-12) continue;
      c.fillStyle = "#e8edf3";
      c.fillRect(X(t), 4, 1, H - foot - 4);
      c.fillStyle = "#718096";
      c.fillText(`${short(t)}${t1 - t0 < 0.5 ? "" : ""} s`, X(t), H - 5);
    }
    units.forEach((unit, k) => {
      const mine = list.filter((p) => p.unit === unit),
        top = 4 + k * h,
        ms = mine.map((p) => numbers(p, a, b)).filter(Boolean);
      if (!ms.length) return;
      const [lo, hi] = room(
          Math.min(...ms.map((m) => m.min)),
          Math.max(...ms.map((m) => m.max))
        ),
        Y = (v) => top + h - 3 - ((v - lo) / (hi - lo)) * (h - 6);
      c.textAlign = "right";
      for (const v of ticks(lo, hi, Math.max(2, h / 34))) {
        c.fillStyle = v === 0 ? "#cbd5e0" : "#edf1f6";
        c.fillRect(L, Y(v), W - L - R, 1);
        c.fillStyle = "#718096";
        c.fillText(short(v), L - 5, Y(v) + 4);
      }
      c.textAlign = "left";
      c.fillStyle = "#4a5568";
      c.fillText(unit, 4, top + 12);
      if (k) {
        c.fillStyle = "#cbd5e0";
        c.fillRect(0, top, W, 1);
      }
      c.save();
      c.beginPath();
      c.rect(L, top, W - L - R, h);
      c.clip();
      for (const p of mine)
        if (p.was)
          line(
            () =>
              p.was.t.forEach(
                (t, i) =>
                  t >= t0 - 1 && t <= t1 + 1 && c.lineTo(X(t), Y(p.was.v[i]))
              ),
            p.colour,
            1.2,
            0.28
          );
      for (const p of mine) line(() => curve(p, a, b, X, Y), p.colour, 1.8);
      c.restore();
      if (mouse && mouse[0] > L && mouse[0] < W - R) {
        const t = t0 + ((mouse[0] - L) / (W - L - R)) * (t1 - t0),
          i = Math.min(len() - 1, from(t)),
          s = slot(i);
        if (t <= T[slot(len() - 1)] && t >= T[slot(0)]) {
          c.fillStyle = "#4a5568";
          c.fillRect(X(T[s]), top, 1, h);
          mine.forEach((p, j) => {
            if (p.d[s] !== p.d[s]) return;
            c.fillStyle = p.colour;
            c.beginPath();
            c.arc(X(T[s]), Y(p.d[s]), 3.5, 0, 7);
            c.fill();
            const text = `${say(p.d[s], unit)}${k + j ? "" : `  at ${short(+T[s].toFixed(5))} s`}`,
              left = X(T[s]) > W - 170;
            c.textAlign = left ? "right" : "left";
            c.lineWidth = 3;
            c.strokeStyle = "#fff";
            const x = X(T[s]) + (left ? -8 : 8),
              y = top + 14 + 14 * j;
            c.strokeText(text, x, y);
            c.fillText(text, x, y);
          });
        }
      }
    });
  }
  /** one probe over another: for a place and its speed, the phase portrait */
  function against(W, H, a, b) {
    const [p, r] = list,
      m = numbers(p, a, b),
      s = numbers(r, a, b);
    if (!m || !s) return;
    const [x0, x1] = room(m.min, m.max),
      [y0, y1] = room(s.min, s.max),
      X = (v) => L + ((v - x0) / (x1 - x0)) * (W - L - R),
      Y = (v) => H - 20 - ((v - y0) / (y1 - y0)) * (H - 26);
    c.textAlign = "center";
    for (const v of ticks(x0, x1, W / 110)) {
      c.fillStyle = v === 0 ? "#cbd5e0" : "#edf1f6";
      c.fillRect(X(v), 6, 1, H - 26);
      c.fillStyle = "#718096";
      c.fillText(short(v), X(v), H - 6);
    }
    c.textAlign = "right";
    for (const v of ticks(y0, y1, H / 40)) {
      c.fillStyle = v === 0 ? "#cbd5e0" : "#edf1f6";
      c.fillRect(L, Y(v), W - L - R, 1);
      c.fillStyle = "#718096";
      c.fillText(short(v), L - 5, Y(v) + 4);
    }
    const every = Math.max(1, Math.floor((b - a) / 6000));
    line(
      () => {
        for (let i = a; i < b; i += every)
          if (p.d[slot(i)] - r.d[slot(i)] === p.d[slot(i)] - r.d[slot(i)])
            c.lineTo(X(p.d[slot(i)]), Y(r.d[slot(i)]));
      },
      r.colour,
      1.6
    );
    c.fillStyle = r.colour;
    c.beginPath();
    const e = slot(Math.min(m.end, s.end));
    c.arc(X(p.d[e]), Y(r.d[e]), 4.5, 0, 7);
    c.fill();
    c.fillStyle = "#4a5568";
    c.fillText(`${p.name} (${p.unit}) →`, W - R - 4, H - 24);
    c.textAlign = "left";
    c.fillText(`↑ ${r.name} (${r.unit})`, L + 6, 16);
  }
  cv.addEventListener("pointermove", (e) => (mouse = [e.offsetX, e.offsetY]));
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
    const many = new Map();
    list.forEach((p, i) => {
      const at = spot(p.of);
      if (!at) return;
      const key = p.of.kind + p.of.id + (p.of.pin ?? ""),
        k = many.get(key) ?? 0,
        [x, y] = m.px(...at);
      many.set(key, k + 1);
      const X = x + 18 + 17 * k,
        Y = y - 20;
      octx.save();
      octx.setLineDash([]);
      octx.strokeStyle = p.colour;
      octx.fillStyle = p.colour;
      octx.lineWidth = 1.5;
      if (!k) {
        octx.beginPath();
        octx.moveTo(x, y);
        octx.lineTo(X - 6, Y + 6);
        octx.stroke();
        octx.beginPath();
        octx.arc(x, y, 2.5, 0, 7);
        octx.fill();
      }
      octx.beginPath();
      octx.arc(X, Y, 8, 0, 7);
      octx.fill();
      octx.fillStyle = "#fff";
      octx.font = "bold 10px system-ui, sans-serif";
      octx.textAlign = "center";
      octx.textBaseline = "middle";
      octx.fillText(i + 1, X, Y + 0.5);
      octx.restore();
    });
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
    save: () =>
      list.length
        ? {
            on,
            span,
            still,
            pair,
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
      show(d.on !== false);
      drawList();
    },
    get list() {
      return list;
    },
  };
})();
