/*
 * The equations of the circuit that is on the sheet, with its own parts in them: at each joint the
 * currents that leave add up to nothing, and each part ties its current to the voltages at its ends.
 * They are the ones circuit-core.js solves, term by term.
 */
const CircuitEqs = (() => {
  const MOST = 24; // joints that are written out; a computer has thousands
  const LETTER = {
    battery: "\\mathcal{E}",
    ac: "\\mathcal{E}",
    capacitor: "C",
    inductor: "L",
    coil: "L",
    relay: "K",
    motor: "M",
    turbine: "M",
    windmill: "M",
    pump: "M",
    diode: "D",
    led: "D",
    laserd: "D",
    npn: "Q",
    nmos: "Q",
    lamp: "B",
    fuse: "F",
    switch: "S",
    button: "S",
    touch: "S",
    bimetal: "S",
    ammeter: "A",
    voltmeter: "V",
  };
  /** those that only carry current in proportion to their voltage */
  const OHMIC = new Set(
    "resistor rod lamp fuse switch button touch bimetal ammeter voltmeter ldr bar bcoil flowcell trapcoil".split(
      " "
    )
  );
  const COILS = new Set(
    "inductor coil relay motor turbine windmill pump".split(" ")
  );

  /**
   * joints: [{n, eq, who}], parts: [{c, name, title, eqs}], values: [[symbol, number, unit]],
   * now: what each other symbol is at this moment, for whoever wants to check
   */
  function write(picked) {
    const B = ckt.board,
      out = { joints: [], parts: [], values: [], now: new Map(), left: 0 };
    if (!B) return out;
    // numbered row by row, as the search numbers them
    const wired = new Set([...B.rest, ...B.gates]),
      all = sheet()
        .comps.map((c) => {
          if (Hydro.has(c)) return null;
          const b = ckt.at?.get(prefix() + c.id);
          if (b) return b.n?.length && wired.has(b) ? [c, b] : null;
          // a closed chip has pins and no currents that are written
          return c.type === "chip"
            ? [
                c,
                {
                  S: {},
                  n: Circuit.pinsOf(c).map((_, i) => netOf([c.id, i]) ?? 0),
                },
              ]
            : null;
        })
        .filter(Boolean)
        .sort(([a], [b]) => b.y - a.y || a.x - b.x),
      many = new Map(),
      net = new Map([[0, 0]]),
      touch = new Map(),
      V = (k) => `V_{${k}}`,
      /** the voltage from one joint to another; the ground is nought */
      diff = (a, b) =>
        a === b ? "0" : a && b ? `${V(a)}-${V(b)}` : a ? V(a) : `-${V(b)}`,
      value = (key, x, unit) => {
        out.values.push([key, x, unit]);
        out.now.set(key, x);
        return key;
      };
    // coils by their number, for the flux that they send each other
    const coilNo = new Map(
      all
        .filter(([c]) => LETTER[c.type] === "L")
        .map(([, b], i) => [b.id, `L${i + 1}`])
    );
    for (const [c, b] of all) {
      const letter = LETTER[c.type] ?? (OHMIC.has(c.type) ? "R" : "X"),
        k = (many.get(letter) ?? 0) + 1;
      many.set(letter, k);
      const at = b.n.map((n) => {
          if (!net.has(n)) net.set(n, net.size);
          return net.get(n);
        }),
        id =
          letter === "R" || letter.startsWith("\\")
            ? `${k}`
            : `${letter === "X" ? "x" : letter}${k}`,
        name = `${letter === "X" ? "x" : letter}_{${k}}`,
        p = c.props,
        eqs = [],
        /** what leaves the joint at each pin and goes into the part */
        flow = [],
        [A, Z] = at,
        both = (there, back) => flow.push([A, there], [Z, back]),
        I = `I_{${id}}`;
      at.forEach((a, i) => a && out.now.set(V(a), B.V[b.n[i]]));
      if (c.type === "battery" || c.type === "ac") {
        const r = value(`r_{${id}}`, p.r, "Ω");
        let e = value(name, p.eps, "V");
        if (c.type === "ac") {
          const f = value(`f_{${id}}`, p.f, "Hz");
          eqs.push(`${e}\\left(t\\right)=${e}\\sin\\left(2\\pi ${f}t\\right)`);
          e += "\\left(t\\right)";
          out.now.set(e, B.emf(b, B.t));
        }
        both(
          `\\frac{${diff(A, Z)}-${e}}{${r}}`,
          `\\frac{${diff(Z, A)}+${e}}{${r}}`
        );
      } else if (OHMIC.has(c.type)) {
        const g = B.conduct(b);
        if (g < 1e-8) {
          eqs.push(`${I}=0`);
          out.now.set(I, g * B.v(b));
        } else {
          const R = value(
            letter === "R" ? name : `R_{${id}}`,
            c.type === "resistor" || c.type === "rod" ? p.R : 1 / g,
            "Ω"
          );
          // a bar that is warmer at one end pushes current by itself (Seebeck)
          let there = diff(A, Z),
            back = diff(Z, A);
          if (c.type === "bar" && B.seebeck(b)) {
            const { Ta, Tb } = b.S,
              S = value(`S_{${id}}`, B.seebeck(b) / (Ta - Tb), "V/K"),
              [a, z] = [`T_{${id}a}`, `T_{${id}b}`];
            out.now.set(a, Ta).set(z, Tb);
            there += `+${S}\\left(${a}-${z}\\right)`;
            back += `+${S}\\left(${z}-${a}\\right)`;
          }
          both(`\\frac{${there}}{${R}}`, `\\frac{${back}}{${R}}`);
          if (c.type === "lamp") {
            const T = `T_{${id}}`;
            out.now.set(T, b.S.T);
            eqs.push(
              `${R}=${short0(p.V ** 2 / p.P)}\\left(\\frac{${T}}{2700}\\right)^{1.2}`
            );
          }
        }
      } else if (c.type === "capacitor") {
        const C = value(name, p.C, "F"),
          v = `V_{C${k}}`;
        both(`${C}\\dot{V}_{C${k}}`, `-${C}\\dot{V}_{C${k}}`);
        eqs.push(`${v}=${diff(A, Z)}`);
        out.now.set(v, B.v(b)).set(`\\dot{V}_{C${k}}`, b.S.f);
      } else if (COILS.has(c.type)) {
        const turns = "K" in p,
          L = value(`L_{${turns ? id : k}}`, p.L ?? b.S.L, "H"),
          R = value(`R_{${id}}`, p.R ?? p.r, "Ω"),
          i = `I_{${id}}`,
          w = `\\omega_{${k}}`;
        both(i, `-${i}`);
        out.now.set(i, b.S.y).set(`\\dot{I}_{${id}}`, b.S.f);
        const K = turns && value(`K_{${id}}`, p.K, "V·s");
        let others = "";
        for (const [far, M] of CoilFields.partners(b.id)) {
          const j = coilNo.get(far);
          if (!j) continue;
          // the same number seen from either coil
          const m = `M_{${[id, j].sort((a, b) => a.localeCompare(b, "en", { numeric: true })).join("")}}`;
          if (!out.now.has(m)) value(m, M, "H");
          others += `+${m}\\dot{I}_{${j}}`;
          out.now.set(`\\dot{I}_{${j}}`, ckt.at.get(far)?.S.f ?? 0);
        }
        let magnet = "";
        if (b.S.emf) {
          magnet = `-\\dot{\\Phi}_{${id}}`;
          out.now.set(`\\dot{\\Phi}_{${id}}`, b.S.emf);
        }
        eqs.push(
          `${L}\\dot{I}_{${id}}${others}=${diff(A, Z)}-${R}${i}${turns ? `-${K}${w}` : ""}${magnet}`
        );
        if (c.type === "relay") {
          // its contact: the common pin lies on one of the other two
          const [from, to] = [at[2], at[b.S.on ? 3 : 4]],
            Rc = value(`R_{c${k}}`, 1e-3, "Ω");
          flow.push(
            [from, `\\frac{${diff(from, to)}}{${Rc}}`],
            [to, `\\frac{${diff(to, from)}}{${Rc}}`]
          );
        }
        if (turns) {
          out.now.set(w, b.S.om ?? 0);
          if (!b.at && c.type === "motor")
            eqs.push(
              `${value(`J_{${id}}`, Circuit.inertia(c), "kg·m²")}\\dot{\\omega}_{${k}}=${K}${i}-${value(`b_{${id}}`, p.b, "N·m·s")}${w}`
            );
        }
      } else if (["diode", "led", "laserd"].includes(c.type)) {
        const Is = value(`I_{s${k}}`, B.sat(b), "A"),
          n = value(`n_{${id}}`, B.nvt(b) / 0.025852, ""),
          r = value(
            `r_{${id}}`,
            c.type === "diode" ? 0.02 : c.type === "led" ? 5 : p.r,
            "Ω"
          );
        both(I, `-${I}`);
        out.now.set(I, b.S.ij ?? 0).set("V_{T}", 0.025852);
        eqs.push(
          `${I}=${Is}\\left(e^{\\frac{${diff(A, Z)}-${r}${I}}{${n}V_{T}}}-1\\right)`
        );
      } else if (c.type === "npn") {
        const [a, col, e] = at,
          Is = value(`I_{s${id}}`, p.Is, "A"),
          beta = value(`\\beta_{${k}}`, p.beta, ""),
          ib = `I_{B${k}}`,
          ic = `I_{C${k}}`,
          f = `e^{\\frac{${diff(a, e)}}{V_{T}}}`,
          g = `e^{\\frac{${diff(a, col)}}{V_{T}}}`;
        flow.push([a, ib], [col, ic], [e, `-${ib}`], [e, `-${ic}`]);
        out.now
          .set(ib, b.S.ib ?? 0)
          .set(ic, b.S.ic ?? 0)
          .set("V_{T}", 0.025852);
        eqs.push(
          `${ic}=${Is}\\left(${f}-${g}\\right)-${Is}\\left(${g}-1\\right)`,
          `${ib}=\\frac{${Is}}{${beta}}\\left(${f}-1\\right)+${Is}\\left(${g}-1\\right)`
        );
      } else if (c.type === "nmos") {
        const [a, dr, s] = at,
          kk = value(`k_{${id}}`, p.k, "A/V²"),
          vt = value(`V_{t${k}}`, p.Vt, "V"),
          i = `I_{Q${k}}`,
          u = `V_{ov${k}}`,
          d = `V_{DS${k}}`;
        flow.push([dr, i], [s, `-${i}`]);
        out.now
          .set(i, b.S.ic ?? 0)
          .set(u, B.V[b.n[0]] - B.V[b.n[2]] - p.Vt)
          .set(d, B.V[b.n[1]] - B.V[b.n[2]]);
        eqs.push(
          `${u}=${diff(a, s)}-${vt},\\qquad ${d}=${diff(dr, s)}`,
          `${i}=\\begin{cases}0&${u}\\le 0\\\\${kk}\\left(${u}${d}-\\frac{1}{2}${d}^{2}\\right)&0\\le ${d}<${u}\\\\\\frac{1}{2}${kk}${u}^{2}&${d}\\ge ${u}\\end{cases}`
        );
      } else
        at.forEach((a, i) =>
          flow.push([a, `I_{${id}${at.length > 1 ? `,${i + 1}` : ""}}`])
        );
      for (const [a, text] of flow) {
        if (!a) continue;
        if (!touch.has(a)) touch.set(a, []);
        touch.get(a).push([c, text]);
      }
      out.parts.push({
        c,
        name,
        at,
        eqs,
        title:
          c.props.name ||
          c.props.def?.name ||
          (Vacuum.called(c) ?? Circuit.PARTS[c.type].name),
      });
    }
    const mine = picked && new Set(picked);
    if (mine) out.parts = out.parts.filter((x) => mine.has(x.c));
    const near = new Set(out.parts.flatMap((x) => x.at));
    for (const [n, list] of [...touch].sort((a, b) => a[0] - b[0])) {
      if (list.length < 2 || !near.has(n)) continue;
      // between gates there is only a yes or a no
      if (list.every(([, t]) => t.startsWith("I_{x"))) continue;
      if (out.joints.length === MOST) {
        out.left++;
        continue;
      }
      out.joints.push({
        n,
        who: new Set(list.map((x) => x[0])),
        eq: `${list
          .map(([, s], i) => (i && !s.startsWith("-") ? "+" : "") + s)
          .join("")}=0`,
      });
    }
    return out;
  }
  /** the parts a line is about light up on the sheet while the mouse is on it */
  function points(e, comps) {
    const show = (set) => {
      ckt.hot = set;
      drawFrame();
    };
    e.classList.add("points");
    e.onmouseenter = () => show(new Set(comps));
    e.onmouseleave = () => show(null);
    return e;
  }
  /** four figures and a power of ten */
  const short0 = (x) => {
    const [m, e] = x.toExponential(3).split("e");
    return Math.abs(+e) < 4 && +e > -3
      ? String(+x.toPrecision(4))
      : `${+m}\\cdot 10^{${+e}}`;
  };

  /** a part of the board, as it is called on this page */
  function called(all) {
    const at = new Map(all.parts.map((p) => [prefix() + p.c.id, p]));
    return (b, turns) => {
      const p = at.get(b.id);
      return p && [p, turns ? p.name.replace("M", "\\omega") : p.name];
    };
  }
  const say = (x, unit) =>
    `${short0(x)}\\ \\mathrm{${unit.replace("Ω", "\\Omega")}}`;
  /**
   * Its own swings and time constants, and what each swinging source feels: [text, formula, parts].
   * Worked out by circuit-modes.js from the solver's own matrix.
   */
  function answers(all = write(null)) {
    const B = ckt.board;
    if (!B?.solved.length) return [];
    const M = CircuitModes.modes(B),
      word = called(all),
      out = [];
    if (!M)
      return [
        [
          "Too much is held in this circuit to list its ways to change here.",
          null,
          [],
        ],
      ];
    for (const m of M.list) {
      const who = m.who
        .filter((w) => w[1] > 0.1)
        .slice(0, 4)
        .map(([b, part, turns]) => [word(b, turns), part, b])
        .filter((x) => x[0]);
      if (!who.length) continue; // inside a chip that is closed
      // a coil in a line that is open: only the trace of current that an open switch lets by
      const [top] = who;
      if (!m.im && top[1] > 0.999 && top[2].props.L && !m.who[0][2])
        if (top[2].props.L * Math.abs(m.re) > 1e7) continue;
      const names = who.map((x) => `$${x[0][1]}$`).join(", "),
        comps = who.map((x) => x[0][0].c),
        a = Math.abs(m.re),
        away = m.re > 0 ? "grows" : "dies out";
      if (m.im) {
        const w0 = Math.hypot(m.re, m.im);
        out.push([
          `${names}: a swing that ${a < 1e-9 * w0 ? "goes on" : away}`,
          `f=${say(m.im / (2 * Math.PI), "Hz")}${a < 1e-9 * w0 ? "" : `,\\quad \\tau=${say(1 / a, "s")},\\quad Q=${short0(w0 / (2 * a))}`}`,
          comps,
        ]);
        continue;
      }
      const [[[p], share, b]] = who,
        t = 1 / a,
        one = share > 0.999 && m.re < 0;
      // held by one part alone: the rest of the circuit is a single resistance to it
      const how = !one
        ? ""
        : b.type === "capacitor"
          ? `=R_{\\mathrm{th}}${p.name},\\quad R_{\\mathrm{th}}=${say(t / b.props.C, "Ω")}`
          : b.props.L && !m.who[0][2]
            ? `=\\frac{L}{R_{\\mathrm{th}}},\\quad R_{\\mathrm{th}}=${say(b.props.L / t, "Ω")}`
            : "";
      out.push([
        `${names}: ${m.re > 0 ? "runs away" : "settles"}`,
        `\\tau=${say(t, "s")}${how}`,
        comps,
      ]);
    }
    for (const b of B.comps) {
      if (b.type !== "ac") continue;
      const p = word(b)?.[0],
        I = B.solved.find((q) => q.comps.includes(b));
      // a part that bends the current makes other swings of one: no impedance then
      if (!p || !I || I.live) continue;
      const s = CircuitModes.swings(B, b);
      if (!s || !Number.isFinite(s.Z[0])) continue;
      const [R, X] = s.Z,
        Z = Math.hypot(R, X),
        k = p.name.match(/\d+/)[0],
        turn = (Math.atan2(X, R) * 180) / Math.PI,
        rms = b.props.eps / Z / Math.SQRT2;
      out.push([
        `$${p.name}$ at ${short(b.props.f, "Hz")} feels, once all has settled, a resistance and what coils and capacitors add`,
        `Z_{${k}}=${short0(R)}${X < 0 ? "-" : "+"}${short0(Math.abs(X))}\\,i\\ \\Omega,\\quad \\left|Z_{${k}}\\right|=${say(Z, "Ω")}`,
        [p.c],
      ]);
      out.push([
        Math.abs(turn) < 0.05
          ? "Its current swings in step with its voltage"
          : `Its current is ${Math.abs(turn).toFixed(1)}° ${turn > 0 ? "late" : "early"}. The current, and the mean power:`,
        `I_{\\mathrm{rms}}=\\frac{${p.name}}{\\sqrt{2}\\left|Z_{${k}}\\right|}=${say(rms, "A")}`,
        [p.c],
      ]);
      out.push([
        "",
        `P=I_{\\mathrm{rms}}^{2}\\operatorname{Re}Z_{${k}}=${say(rms * rms * R, "W")}`,
        [p.c],
      ]);
      // the parts by themselves at this beat
      for (const { c, turns } of s.states) {
        const q = !turns && word(c);
        if (!q || !I.comps.includes(c) || "K" in c.props) continue;
        const w = 2 * Math.PI * b.props.f;
        out.push([
          `${q[0].title} $${q[1]}$ at that beat`,
          c.type === "capacitor"
            ? `\\left|Z\\right|=\\frac{1}{2\\pi f${q[1]}}=${say(1 / (w * c.props.C), "Ω")}`
            : `\\left|Z\\right|=\\sqrt{R^{2}+\\left(2\\pi fL\\right)^{2}}=${say(Math.hypot(c.props.R ?? c.props.r, w * c.props.L), "Ω")}`,
          [q[0].c],
        ]);
      }
    }
    if (M.still)
      out.push([
        `${M.still === 1 ? "One charge, current or turning keeps what it has" : `${M.still} charges, currents or turnings keep what they have`}: nothing here lets it go.`,
        null,
        [],
      ]);
    if (out.length && B.solved.some((I) => I.live))
      out.push([
        "Diodes, lights and transistors are taken as they conduct now: these numbers are for small changes from here.",
        null,
        [],
      ]);
    return out;
  }

  /** the top of a source's current against its frequency, both on scales of tens */
  function beats(c) {
    const B = ckt.board,
      b = ckt.at.get(prefix() + c.id),
      I = b && B.solved.find((q) => q.comps.includes(b));
    if (!I || I.live || !(c.props.f > 0) || !(c.props.eps > 0)) return null;
    if (!I.comps.some((q) => q.S.y !== undefined)) return null; // the same at every beat
    const go = CircuitModes.sweep(B, b),
      swing = CircuitModes.modes(B)?.list.filter((m) => m.im > Math.abs(m.re));
    if (!go) return null;
    // two tens to each side of now, and as far as its own swings lie
    const f0 = Math.log10(c.props.f),
      own = (swing ?? [])
        .filter((m) => m.who.some(([q]) => I.comps.includes(q)))
        .map((m) => Math.log10(m.im / (2 * Math.PI)))
        .filter((x) => Math.abs(x - f0) < 6),
      lo = Math.floor(Math.min(f0, ...own) - 1.5),
      hi = Math.ceil(Math.max(f0, ...own) + 1.5),
      xs = Array.from({ length: 361 }, (_, k) => lo + ((hi - lo) * k) / 360);
    // a sharp top lies between two of these: its own place is asked for too
    for (const m of swing ?? [])
      for (let k = -20; k <= 20; k++) {
        const f = (m.im + (k / 5) * m.re) / (2 * Math.PI),
          x = Math.log10(f);
        if (x > lo && x < hi) xs.push(x);
      }
    xs.push(f0);
    xs.sort((a, b) => a - b);
    const top = (x) => {
        const s = go(10 ** x);
        return s ? Math.log10(Math.hypot(...s.I)) : NaN;
      },
      ys = xs.map(top);
    if (!ys.every(Number.isFinite)) return null;
    let y0 = Math.min(...ys),
      y1 = Math.max(...ys);
    y0 = Math.max(y0, y1 - 6);
    const mid = Math.max(0, 0.8 - (y1 - y0)) / 2;
    y0 -= mid + 0.08;
    y1 += mid + 0.08;
    const [w, h, L, Bm] = [336, 170, 46, 24],
      X = (x) => L + ((x - lo) / (hi - lo)) * (w - L - 18),
      Y = (y) => 8 + ((y1 - y) / (y1 - y0)) * (h - 8 - Bm),
      parts = [];
    for (let k = lo, n = Math.ceil((hi - lo) / 6); k <= hi; k += n)
      parts.push(
        `<line x1="${X(k)}" x2="${X(k)}" y1="8" y2="${h - Bm}" class="g"/><text x="${X(k)}" y="${h - 8}" text-anchor="middle">${short(10 ** k, "Hz")}</text>`
      );
    // a line for each ten, or for 1, 2 and 5 where there is less than that to see
    const marks = [];
    for (let k = Math.floor(y0); k <= Math.ceil(y1); k++)
      for (const m of y1 - y0 < 2 ? [1, 2, 5] : [1])
        marks.push(k + Math.log10(m));
    const seen = marks.filter((y) => y > y0 && y < y1),
      every = Math.ceil(seen.length / 6);
    seen.forEach((y, i) => {
      if (i % every) return;
      parts.push(
        `<line x1="${L}" x2="${w - 18}" y1="${Y(y)}" y2="${Y(y)}" class="g"/><text x="${L - 5}" y="${Y(y) + 3.5}" text-anchor="end">${short(10 ** y, "A")}</text>`
      );
    });
    const line = xs
      .map(
        (x, i) =>
          `${i ? "L" : "M"}${X(x).toFixed(1)} ${Y(Math.max(ys[i], y0)).toFixed(1)}`
      )
      .join("");
    const e = document.createElement("div");
    e.className = "beats";
    e.innerHTML = `<svg viewBox="0 0 ${w} ${h}" width="100%" role="img" aria-label="current against frequency"><style>.beats text{font:10px system-ui;fill:currentColor;opacity:.75}.beats .g{stroke:currentColor;opacity:.15}</style>${parts.join("")}<line x1="${X(f0)}" x2="${X(f0)}" y1="8" y2="${h - Bm}" stroke="#e0a030" stroke-dasharray="4 3"/><path d="${line}" fill="none" stroke="#58a6d8" stroke-width="2.2" stroke-linejoin="round"/><circle cx="${X(f0)}" cy="${Y(top(f0))}" r="4" fill="#e0a030"/></svg>`;
    return e;
  }

  const latex = (W) => {
    const all = [
      ...W.joints.map((j) => j.eq),
      ...W.parts.flatMap((p) => p.eqs),
    ].filter((s) => !s.includes("\\begin"));
    return all.length === 1
      ? all[0]
      : `\\begin{aligned}\n${all
          .map((s) => s.replace("=", "&="))
          .join("\\\\\n")}\n\\end{aligned}`;
  };

  function panel(section, para) {
    const chosen = ckt.comps.length
        ? sheet().comps.filter((c) => ckt.sel.has(c.id))
        : [],
      some = chosen.length > 0 && Eqs.how !== "all",
      W = write(some ? chosen : null);
    const full = W.parts.filter((p) => p.eqs.length);
    if (!W.joints.length && !full.length) return false;
    ckt.hot = null;
    const s = section("Equations of the circuit"),
      names = new Map(W.parts.map((p) => [p.c, p.name]));
    s.dataset.tab = "eq";
    s.classList.add("eqbar");
    if (chosen.length)
      s.append(
        Eqs.choice([
          ["in", chosen.length > 1 ? "The chosen parts" : "The chosen part"],
          ["all", "Whole circuit"],
        ])
      );
    const r = document.createElement("div"),
      b = document.createElement("button");
    r.className = "row";
    b.className = "primary";
    b.textContent = "Copy as LaTeX";
    b.onclick = () => Eqs.send(latex(W), "Copied as LaTeX.");
    r.append(b);
    s.append(r);
    if (W.joints.length)
      s.append(
        para(
          "At each joint the currents that leave add up to nothing (Kirchhoff). The ground is at 0 V."
        )
      );
    for (const j of W.joints) {
      const h = para(
        `Joint ${j.n}, $V_{${j.n}}$: ${[...j.who]
          .map((c) => names.get(c) ?? all().get(c))
          .filter(Boolean)
          .map((x) => `$${x}$`)
          .join(", ")}`
      );
      s.append(points(h, j.who), tex(j.eq));
    }
    if (W.left)
      s.append(
        para(`${W.left} more joints: choose a few parts to read theirs.`)
      );
    const ways = answers(some ? undefined : W).filter(
      (x) => !some || x[2].some((c) => chosen.includes(c))
    );
    if (ways.length) {
      const t = section("How it answers in time");
      t.dataset.tab = "eq";
      t.append(
        para(
          "After any change each of these dies out as $e^{-t/\\tau}$: to a third in one $\\tau$, to less than a hundredth in five."
        )
      );
      for (const [text, eq, who] of ways.slice(0, MOST)) {
        if (text) t.append(who.length ? points(para(text), who) : para(text));
        if (eq) t.append(tex(eq));
      }
      for (const c of some ? chosen : sheet().comps)
        if (c.type === "ac") {
          const g = beats(c);
          if (g)
            t.append(
              para(
                `The current of $${called(some ? write(null) : W)(ckt.at.get(prefix() + c.id))[1]}$ at other beats, with its voltage kept as it is. The line is where it is now.`
              ),
              g
            );
        }
    }
    const with0 = full.slice(0, MOST);
    if (with0.length) {
      const t = section("Each part's own");
      t.dataset.tab = "eq";
      for (const p of with0) {
        t.append(points(para(`${p.title}, $${p.name}$`), [p.c]));
        for (const e of p.eqs) t.append(tex(e));
      }
    }
    if (W.values.length) {
      const t = section("Their values");
      t.dataset.tab = "eq";
      const list = document.createElement("div");
      list.className = "values";
      for (const [k, x, unit] of W.values.slice(0, 60)) {
        const e = document.createElement("span");
        e.innerHTML = setTex(
          `${k}=${short0(x)}${unit ? `\\ \\mathrm{${unit.replace("Ω", "\\Omega").replace("²", "^{2}").replaceAll("·", "\\cdot ")}}` : ""}`
        );
        list.append(e);
      }
      t.append(list);
    }
    // what is not of wires: heat, light, water
    const other = new Set(
      (some ? chosen : sheet().comps).filter((c) => !names.has(c))
    );
    if (other.size) circuitLaws(section("Other laws in it"), [...other], false);
    return true;
    function all() {
      return (all.map ??= new Map(write(null).parts.map((p) => [p.c, p.name])));
    }
  }
  return { write, answers, beats, latex, panel };
})();
