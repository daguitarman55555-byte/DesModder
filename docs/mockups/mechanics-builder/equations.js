/*
 * The equations, for one's own use: of the whole sheet, of the parts that are chosen as they move in
 * it, or of those parts alone. Each can be copied as LaTeX, and all of them together as LaTeX or as
 * rows for Desmos, where they run.
 */
const Eqs = (() => {
  const el = (tag, cls, text) => {
    const e = document.createElement(tag);
    if (cls) e.className = cls;
    if (text !== undefined) e.textContent = text;
    return e;
  };
  /** what is asked for when parts are chosen: "in" the sheet, "alone", or the "all" of it */
  let how = "in";

  // ---------------------------------------------------------------- to the clipboard
  async function send(text, said) {
    try {
      await navigator.clipboard.writeText(text);
    } catch {
      // a page that may not write to it by itself still can through a selection
      const a = el("textarea");
      a.value = text;
      a.style.cssText = "position:fixed;opacity:0";
      document.body.append(a);
      a.select();
      const ok = document.execCommand("copy");
      a.remove();
      if (!ok) return toast("The browser did not allow copying.");
    }
    Eqs.last = text;
    toast(said);
  }
  /** the LaTeX of an equation that is on the page, whoever wrote it there */
  const latexOf = (box) =>
    box._latex ??
    [...box.querySelectorAll('annotation[encoding="application/x-tex"]')]
      .map((a) => a.textContent.replace(/^\\displaystyle (\{\})?/, ""))
      .join("");
  // one button, which goes to the equation the pointer is on
  const one = el("button", "copyone", "Copy");
  one.title = "copy this equation as LaTeX";
  let at = null;
  one.onclick = (e) => {
    e.stopPropagation();
    if (at) send(latexOf(at), "Copied as LaTeX.");
  };
  const panel = document.getElementById("panel");
  const show = (box) => {
    if (box === at && one.isConnected) return;
    at = box;
    one.remove();
    if (!box) return;
    const r = box.getBoundingClientRect(),
      p = panel.getBoundingClientRect();
    one.style.top = `${r.top - p.top + panel.scrollTop + 1}px`;
    panel.append(one);
  };
  panel.addEventListener("pointerover", (e) => {
    if (e.target === one) return;
    show(e.target.closest?.(".eq") ?? null);
  });
  panel.addEventListener("pointerleave", () => show(null));
  // chosen with the mouse and Ctrl+C: LaTeX, not the pieces a formula is drawn from
  document.addEventListener("copy", (e) => {
    const s = getSelection();
    if (!s.rangeCount || s.isCollapsed) return;
    const r = s.getRangeAt(0),
      list = [...panel.querySelectorAll(".eq")].filter((b) =>
        r.intersectsNode(b)
      );
    if (!list.length) return;
    e.clipboardData.setData("text/plain", list.map(latexOf).join("\n"));
    e.preventDefault();
    toast("Copied as LaTeX.");
  });

  // ---------------------------------------------------------------- whose equations
  /** the machine parts that are chosen */
  const chosen = () => new Set(Many.machines().map((p) => p.id));
  /** the coordinates of these parts; for one without any, those whose equation it is in */
  function rowsOf(S, ids) {
    const own = S.coords.flatMap((c, i) => (ids.has(c.part) ? [i] : []));
    if (own.length) return { own, borrowed: false };
    const keys = new Set(
      S.params.filter((p) => ids.has(p.part)).map((p) => p.key)
    );
    // what hangs from a pivot, or is carried by the part
    const kids = new Set(
      parts
        .filter((p) => ids.has(String(p.parent).split(":")[0]))
        .map((p) => p.id)
    );
    return {
      own: S.coords.flatMap((c, i) =>
        kids.has(c.part) ||
        S.EL[i].terms.some((t) => Object.keys(t.m).some((k) => keys.has(k))) ||
        [...keys].some((k) => S.forceLatex[i].includes(k))
          ? [i]
          : []
      ),
      borrowed: true,
    };
  }
  /** {S, own, how, ids}: the system to write out and which of its rows, or why there is none */
  function view() {
    const ids = chosen();
    if (!ids.size || how === "all")
      return { S: sys, own: sys.coords.map((_, i) => i), how: "all", ids };
    if (how === "alone") {
      const a = isolate(ids);
      if (a)
        return {
          S: a.sys,
          run: a,
          own: a.sys.coords.map((_, i) => i),
          how,
          ids,
        };
      return { S: sys, own: [], how, ids };
    }
    return { S: sys, ...rowsOf(sys, ids), how, ids };
  }

  // ---------------------------------------------------------------- LaTeX
  const motion = (S, i) =>
    `${E.latex(S.EL[i], S.printer, { orderByAcc: S.coords.map((c) => c.z) })}${S.opaqueLatex[i].map((s) => "+" + s).join("")}=${S.forceLatex[i]}`;
  /** one under the other, the equals signs in line: it can go straight into a document */
  const latex = ({ S, own }) =>
    own.length === 1
      ? motion(S, own[0])
      : `\\begin{aligned}\n${own
          .map((i) => {
            const s = motion(S, i),
              k = s.lastIndexOf("=");
            return `${s.slice(0, k)}&${s.slice(k)}`;
          })
          .join("\\\\\n")}\n\\end{aligned}`;

  // ---------------------------------------------------------------- Desmos
  const number = (v) => {
    const s = String(v),
      k = s.indexOf("e");
    return k < 0 ? s : `${s.slice(0, k)}\\cdot10^{${+s.slice(k + 1)}}`;
  };
  /** what a set of rows cannot hold, and why */
  const beyond = (S) =>
    [
      S.opaque.some((o) => o.kind === "rope") &&
        "a rope that can go slack: its length runs round wheels",
      S.winches.length && "a rope that has come off its pulley",
      tangled(S) &&
        "dry friction at two places of one machine: which of them holds has to be found by trial",
      S.magnetic.length &&
        "iron or loose magnets that are magnetised as they move",
      S === sys &&
        ckt.machines?.some((c) => c.at) &&
        "a motor that a circuit drives",
    ].filter(Boolean);
  /** do two that rub hang together? One friction force then changes what the other has to hold */
  const tangled = (S) =>
    S.dry.length > 1 &&
    blocksOf(S.M).some(
      (at) => S.dry.filter((d) => at.includes(d.i)).length > 1
    );
  /**
   * The largest rate in the motion about here, 1/s: the spectral radius ρ of its linear part, as the
   * limit of ‖Jᵏ‖^{1/k} (Gelfand). A swing at ω counts ω, a damping c/m counts c/m.
   */
  function fastest(P, qs, ws) {
    const n = qs.length,
      z = [new Float64Array(n), new Float64Array(n)],
      y = [...qs, ...ws];
    let J = y.map(() => new Float64Array(2 * n));
    for (let j = 0; j < 2 * n; j++) {
      const h = 1e-5 * Math.max(1, Math.abs(y[j]));
      for (const k of [0, 1]) {
        const x = Float64Array.from(y);
        x[j] += k ? h : -h;
        P.accel(x.subarray(0, n), x.subarray(n), z[k]);
      }
      for (let i = 0; i < n; i++) {
        J[i][j] = j === n + i ? 1 : 0;
        J[n + i][j] = (z[1][i] - z[0][i]) / (2 * h);
      }
    }
    let log = 0; // of what has been divided out
    const K = 7;
    for (let k = 0; k <= K; k++) {
      const size = Math.max(...J.map((r) => Math.hypot(...r)));
      if (!(size > 0)) return 0;
      log += Math.log(size) / 2 ** k;
      if (k === K) break;
      J = J.map((r) => r.map((x) => x / size));
      J = J.map((r) => {
        const o = new Float64Array(2 * n);
        r.forEach((x, m) => {
          if (x) for (let j = 0; j < 2 * n; j++) o[j] += x * J[m][j];
        });
        return o;
      });
    }
    return Math.exp(log);
  }
  /** one figure, rounded down: 0.0013 → 0.001 */
  const plain1 = (x) => {
    const e = 10 ** Math.floor(Math.log10(x));
    return +(Math.floor(x / e) * e).toPrecision(1);
  };
  /**
   * Rows for Desmos: the values, where everything is now, the accelerations solved for one after
   * another (elimination, as by hand: the mass matrix is symmetric and never singular), and a step
   * in time to press. Desmos has no dots over letters, so the velocity of θ₁ is written v_{θ1}.
   *
   * The step uses the acceleration now and the one before it, b, so its error falls with h² and not
   * with h:  v → v + ½h(3a − b),  q → q + hv + ⅙h²(4a − b).
   * Dry friction is an impulse in each step: never more than hμN, and it stops a slip but does not turn it.
   */
  function rows(v) {
    const { S } = v,
      run = v.run?.P ?? P,
      qs = v.run?.q ?? q,
      ws = v.run?.w ?? w,
      n = S.coords.length,
      taken = new Set(),
      names = new Map(),
      /** a name that Desmos takes: one letter, then letters and digits below it */
      fresh = (letter, below) => {
        let s = below ? `${letter}_{${below}}` : letter;
        for (let k = 2; taken.has(s); k++) s = `${letter}_{${below}n${k}}`;
        taken.add(s);
        return s;
      },
      GREEK = { varepsilon: "epsilon", varphi: "phi" },
      parse = (key) => {
        const m = /^(\\?[a-zA-Z]+)(?:_\{(.*)\})?$/.exec(key),
          head = m[1].replace("\\", ""),
          word = GREEK[head] ?? head;
        return [
          word === "ell" ? "l" : word.length > 1 ? `\\${word}` : word,
          (m[2] ?? "").replace(/[^a-zA-Z0-9]/g, ""),
        ];
      };
    for (const p of S.params) names.set(p.key, fresh(...parse(p.key)));
    for (const c of S.coords) names.set(c.q, fresh(...parse(c.q)));
    S.coords.forEach((c) => {
      const [a, b] = parse(c.q),
        below = `${a.replace("\\", "")}${b}`;
      names.set(c.w, fresh("v", below));
      names.set(c.z, fresh("a", below));
    });
    const keys = [...names.keys()]
        .sort((a, b) => b.length - a.length)
        .map((s) => s.replace(/[\\{}^$.*+?()[\]|]/g, "\\$&")),
      any = new RegExp(`(${keys.join("|")})|\\\\[a-zA-Z]+|.`, "g"),
      // Desmos reads sin θv² as sin(θv²): each angle gets its brackets
      bare = new RegExp(`(\\\\(?:sin|cos)) (${keys.join("|")})`, "g"),
      seen = new Set(),
      /** LaTeX with the sheet's names, in the names of the rows */
      named = (text) =>
        text.replace(bare, "$1\\left($2\\right)").replace(any, (s, key) => {
          if (!key) return s;
          seen.add(key);
          return names.get(key);
        }),
      say = (e) => named(E.latex(e, S.printer));
    const work = [],
      row = (letter, below, text) => {
        const s = fresh(letter, below);
        work.push(`${s}=${text}`);
        return s;
      };
    const A = S.M.map((r, i) =>
        r.map((e, j) =>
          j < i || e.isZero() ? null : row("A", `${i + 1}k${j + 1}`, say(e))
        )
      ),
      more = acting(S, row, say, named),
      f = S.rest.map((e, i) =>
        e.isZero() && !more[i].length
          ? null
          : row(
              "F",
              `${i + 1}`,
              `${e.isZero() ? "" : `-\\left(${say(e)}\\right)`}${more[i].join("")}`
            )
      );
    // an open switch: no current, now or later
    for (const i of S.locked) {
      for (let j = 0; j < n; j++) if (j > i) A[i][j] = null;
      for (let j = 0; j < i; j++) A[j][i] = null;
      A[i][i] = "1";
      f[i] = null;
    }
    const L = A.map(() => []); // the factors, for a second right-hand side
    for (let k = 0; k < n; k++)
      for (let i = k + 1; i < n; i++) {
        if (!A[k][i]) continue;
        const l = row(
          "C",
          `${i + 1}k${k + 1}`,
          `\\frac{${A[k][i]}}{${A[k][k]}}`
        );
        L[i][k] = l;
        for (let j = i; j < n; j++)
          if (A[k][j])
            A[i][j] = row(
              "A",
              `${i + 1}k${j + 1}`,
              `${A[i][j] ?? ""}-${l}${A[k][j]}`
            );
        if (f[k]) f[i] = row("F", `${i + 1}`, `${f[i] ?? ""}-${l}${f[k]}`);
        if (work.length > 400) return null;
      }
    const z = S.coords.map((c) => names.get(c.z));
    for (let k = n - 1; k >= 0; k--) {
      const top = [
        f[k] ?? "",
        ...z.flatMap((s, j) => (j > k && A[k][j] ? [`-${A[k][j]}${s}`] : [])),
      ].join("");
      work.push(`${z[k]}=\\frac{${top || "0"}}{${A[k][k]}}`);
    }
    const t = fresh("t", "ime"),
      h = fresh("h", "step"),
      prev = S.coords.map((c) => {
        const [a, b] = parse(c.q);
        return fresh("b", `${a.replace("\\", "")}${b}`);
      }),
      /** what friction adds to each velocity in one step */
      kick = S.coords.map(() => "");
    for (const s of S.dry) {
      // what a unit impulse on that coordinate does to every velocity: a column of M⁻¹
      const e = S.coords.map((_, i) => (i === s.i ? "1" : null));
      for (let k = 0; k < n; k++)
        for (let i = k + 1; i < n; i++)
          if (L[i][k] && e[k])
            e[i] = row(
              "E",
              `${s.i + 1}k${i + 1}`,
              `${e[i] ?? ""}-${L[i][k]}${e[k] === "1" ? "" : e[k]}`
            );
      const u = [];
      for (let k = n - 1; k >= 0; k--) {
        const top = [
          e[k] ?? "",
          ...u.flatMap((x, j) => (x && A[k][j] ? [`-${A[k][j]}${x}`] : [])),
        ].join("");
        if (top)
          u[k] = row("U", `${s.i + 1}k${k + 1}`, `\\frac{${top}}{${A[k][k]}}`);
      }
      const own = names.get(S.coords[s.i].w),
        no = `${s.i + 1}`,
        gkey = S.params.some((p) => p.key === "g") ? named("g") : number(s.g),
        tilt = `\\left(${s.tilt.map((j) => names.get(S.coords[j].q)).join("+") || "0"}\\right)`,
        /** the most that friction can do to this velocity in a step, when it slips at v */
        most = (v) => {
          const press = s.torque
              ? number(s.torque)
              : s.steep
                ? `\\left|${number(s.m)}\\cdot ${gkey}\\sin${tilt}\\right|`
                : s.tilt.length
                  ? `\\max\\left(0,${number(s.m)}\\cdot ${gkey}\\cos${tilt}${s.curve ? `+${number(s.m * s.curve)}${v}^{2}` : ""}\\right)`
                  : `${number(s.m)}\\cdot ${gkey}`,
            mu =
              s.mus === s.muk
                ? number(s.muk)
                : `\\left(${number(s.muk)}+\\frac{${number(+(s.mus - s.muk).toPrecision(12))}}{1+${number(+(400 * s.reach ** 2).toPrecision(12))}${v}^{2}}\\right)`;
          return row(
            "R",
            no,
            `${h}${u[s.i]}\\cdot ${number(s.reach)}\\cdot ${mu}\\cdot ${press}`
          );
        },
        W = row(
          "W",
          no,
          `\\frac{${h}}{2}\\left(3${z[s.i]}-${prev[s.i]}\\right)`
        ),
        /**
         * The velocity after a step. While it slips one way, friction takes `B`. Where it would turn
         * round within the step, that share of the step is left in which it holds, or slips back.
         */
        after = (B) => {
          const V = row(
            "V",
            no,
            `${own}+${W}-\\operatorname{sign}\\left(${own}\\right)${B}`
          );
          return row(
            "V",
            no,
            `\\left\\{\\operatorname{sign}\\left(${own}\\right)${V}>0:${V},\\frac{\\left|${V}\\right|}{\\left|${own}\\right|+\\left|${V}\\right|+10^{-30}}\\left(${W}-\\max\\left(-${B},\\min\\left(${B},${W}\\right)\\right)\\right)\\right\\}`
          );
        };
      let end = after(most(own));
      // what depends on the speed is taken in the middle of the step
      if (s.mus !== s.muk || s.curve)
        end = after(most(row("V", no, `\\frac{${own}+${end}}{2}`)));
      const J = row("J", no, `\\frac{${own}+${W}-${end}}{${u[s.i]}}`);
      u.forEach((x, k) => (kick[k] += `-${J}${x}`));
    }
    // where the parts are, with a line from each to what it hangs from
    const spot = (id) => {
        const p = S.pos.get(id);
        return p && `\\left(${say(p[0])},${say(p[1])}\\right)`;
      },
      where = new Map(),
      draw = [];
    for (const p of v.run?.parts ?? parts) {
      if (!v.ids.size || v.how === "all" || v.ids.has(p.id)) {
        const s = spot(p.id);
        if (!s || p.type === "anchor" || p.props.fixed) continue;
        const name = fresh("P", `${S.number.get(p.id) ?? 0}`);
        where.set(p.id, name);
        draw.push(`${name}=${s}`);
        const up = where.get(p.parent) ?? spot(p.parent);
        if (isBob(p) && up)
          draw.push(`\\operatorname{polygon}\\left(${up},${name}\\right)`);
      }
    }
    // what stands still and acts from there
    for (const o of S.opaque)
      for (const id of [o.a, o.b])
        if (!where.has(id) && spot(id)) {
          const name = fresh("P", `${S.number.get(id) ?? 0}`);
          where.set(id, name);
          draw.push(`${name}=${spot(id)}`);
        }
    const drive = new Map(S.drives.map((d) => [d.key, d])),
      values = S.params
        .filter((p) => seen.has(p.key))
        .map((p) => {
          const d = drive.get(p.key);
          return `${names.get(p.key)}=${
            d
              ? `${number(d.amp)}\\cos\\left(2\\pi\\cdot${number(d.f)}${t}\\right)`
              : number(p.value)
          }`;
        }),
      now = S.coords.flatMap((c, i) => [
        `${names.get(c.q)}=${number(+qs[i].toPrecision(12))}`,
        `${names.get(c.w)}=${number(+ws[i].toPrecision(12))}`,
      ]),
      smooth = S.dry.length ? E.program({ ...S, dry: [] }) : run,
      before = new Float64Array(n),
      clock = run.clock.t,
      step = [
        ...S.coords.flatMap((c, i) => {
          const [a, b, d] = [c.q, c.w, c.z].map((s) => names.get(s));
          return [
            `${b}\\to ${b}+\\frac{${h}}{2}\\left(3${d}-${prev[i]}\\right)${kick[i]}`,
            `${a}\\to ${a}+${h}${b}+\\frac{${h}^{2}}{6}\\left(4${d}-${prev[i]}\\right)${kick[i] && `+\\frac{${h}}{2}\\left(${kick[i]}\\right)`}`,
            `${prev[i]}\\to ${d}`,
          ];
        }),
        `${t}\\to ${t}+${h}`,
      ].join(",");
    if (smooth !== run) smooth.setTime(clock);
    smooth.accel(Float64Array.from(qs), Float64Array.from(ws), before);
    const every = plain1(
      Math.min(
        0.002,
        0.1 / Math.max(1, fastest(smooth, qs, ws)),
        ...S.drives.map((d) => 0.02 / d.f)
      )
    );
    return {
      h: every,
      list: [
        ...values,
        `${h}=${number(every)}`,
        // a supply that alternates goes on where it is now
        `${t}=${S.drives.length ? number(+clock.toPrecision(12)) : 0}`,
        ...now,
        ...prev.map((s, i) => `${s}=${number(+before[i].toPrecision(12))}`),
        ...work,
        ...draw,
        `${fresh("S", "tep")}=${step}`,
      ],
      names,
    };
  }

  /**
   * The forces that stand in the equations as named potentials or not at all, written out: charges,
   * paired magnets and the air. For each coordinate the terms that join its right-hand side.
   */
  function acting(S, row, say, named) {
    const out = S.coords.map(() => []),
      /** ∂(b − a)/∂q, or nothing */
      slope = (e, i) => {
        const [a, b] = e.map((x) => (x ? E.d(x, S.coords[i].q) : null)),
          one = b && !b.isZero() ? say(b) : "",
          two = a && !a.isZero() ? `-\\left(${say(a)}\\right)` : "";
        return one + two;
      },
      /** −(X ∂x/∂q + Y ∂y/∂q) on every coordinate that moves this place */
      push = (deps, [x, y], X, Y, k = "") => {
        for (const i of deps) {
          const parts = [
            [X, slope(x, i)],
            [Y, slope(y, i)],
          ].filter((p) => p[1]);
          if (parts.length)
            out[i].push(
              `-${k}\\left(${parts.map(([F, d]) => `${F}\\left(${d}\\right)`).join("+")}\\right)`
            );
        }
      };
    S.opaque.forEach((o, m) => {
      if (o.kind === "rope") return;
      const no = `${m + 1}`,
        A = S.pos.get(o.a),
        B = S.pos.get(o.b),
        apart = [0, 1].map((k) => [A[k], B[k]]),
        [X, Y] = apart.map(([a, b], k) =>
          row("XY"[k], no, `${say(b)}-\\left(${say(a)}\\right)`)
        ),
        // a source is not a point: 5 cm, as in the motion here
        D = row("D", no, `${X}^{2}+${Y}^{2}+0.05^{2}`);
      if (o.kind === "coulomb") {
        const both = o.latex
          .match(/q_\{\d+\}/g)
          .slice(0, 2)
          .join("");
        const K = row(
          "K",
          no,
          `8.9875517923\\cdot10^{9}\\frac{${named(both)}}{${D}^{1.5}}`
        );
        push(o.deps, apart, X, Y, `\\left(-${K}\\right)`);
        return;
      }
      const [ta, tb] = [o.angA, o.angB].map((l) =>
          l.length ? l.map((i) => named(S.coords[i].q)).join("+") : "0"
        ),
        [ax, ay, bx, by] = [
          ["\\cos", ta],
          ["\\sin", ta],
          ["\\cos", tb],
          ["\\sin", tb],
        ].map(([f, x], k) =>
          row("M", `${no}k${k + 1}`, `${f}\\left(${x}\\right)`)
        ),
        K = row(
          "K",
          no,
          `\\frac{10^{-7}\\cdot ${number(o.mu[0])}\\cdot ${o.mu[1] < 0 ? `\\left(${number(o.mu[1])}\\right)` : number(o.mu[1])}}{${D}^{2.5}}`
        ),
        a = row("G", `${no}k1`, `${ax}${X}+${ay}${Y}`),
        b = row("G", `${no}k2`, `${bx}${X}+${by}${Y}`),
        c = row("G", `${no}k3`, `${ax}${bx}+${ay}${by}`),
        s = row("G", `${no}k4`, `${ax}${by}-${ay}${bx}`),
        U = row(
          "G",
          `${no}k5`,
          `\\frac{5\\left(${c}${D}-3${a}${b}\\right)}{${D}}`
        ),
        [GX, GY] = [
          [X, ax, bx],
          [Y, ay, by],
        ].map(([d, u, w], k) =>
          row(
            "H",
            `${no}k${k + 1}`,
            `${K}\\left(2${c}${d}-3\\left(${u}${b}+${w}${a}\\right)-${U}${d}\\right)`
          )
        );
      push(o.deps, apart, GX, GY);
      for (const i of o.angA)
        out[i].push(
          `-${K}\\left(${s}${D}-3${b}\\left(${ax}${Y}-${ay}${X}\\right)\\right)`
        );
      for (const i of o.angB)
        out[i].push(
          `+${K}\\left(${s}${D}+3${a}\\left(${bx}${Y}-${by}${X}\\right)\\right)`
        );
    });
    S.air.forEach((s, m) => {
      const no = `air${m + 1}`,
        at = [
          [null, s.dx],
          [null, s.dy],
        ],
        [X, Y] = at.map((e, k) =>
          row(
            "V",
            `${no}k${k + 1}`,
            (s.deps
              .map((i) => [slope(e, i), named(S.coords[i].w)])
              .filter((p) => p[0])
              .map(([d, w]) => `\\left(${d}\\right)${w}`)
              .join("+") || "0") +
              (!k && s.wind ? `-\\left(${number(s.wind)}\\right)` : "")
          )
        ),
        K = row(
          "K",
          no,
          `${number(s.lin)}+${number(s.quad)}\\sqrt{${X}^{2}+${Y}^{2}}`
        );
      push(s.deps, at, X, Y, K);
    });
    return out;
  }

  // ---------------------------------------------------------------- the panel
  function bar(section, v) {
    const s = section("Equations of these parts"),
      many = v.ids.size;
    s.querySelector("h3").textContent = many
      ? [...v.ids]
          .slice(0, 4)
          .map((id) => Scope.whose({ kind: "part", id }))
          .join(", ") + (many > 4 ? ` and ${many - 4} more` : "")
      : "The whole system";
    s.classList.add("eqbar");
    s.dataset.tab = "eq";
    if (many) {
      s.append(
        choice([
          ["in", "In the system", "their own rows, with all that acts on them"],
          ["alone", "On their own", "as if nothing else were on the sheet"],
          ["all", "Whole system", "every equation"],
        ])
      );
    }
    if (v.own.length) {
      const r = el("div", "row"),
        a = el("button", "primary", "Copy as LaTeX"),
        d = el("button", "", "Copy for Desmos"),
        no = beyond(v.S);
      a.title = "the equations of motion shown here, one under the other";
      a.onclick = () =>
        send(
          latex(v),
          `Copied ${v.own.length} equation${v.own.length === 1 ? "" : "s"} as LaTeX.`
        );
      // those rows need all that moves with these parts
      const whole = v.own.length === v.S.coords.length;
      d.disabled = !!no.length || !whole;
      d.title = no.length
        ? `Desmos rows cannot hold ${no.join("; ")}`
        : whole
          ? "rows that run: paste them into an empty line of a Desmos graph"
          : "Desmos needs all that moves together: “On their own”, or “Whole system”";
      d.onclick = () => {
        const R = rows(v);
        if (!R)
          return toast(
            "Too many moving parts for Desmos rows: choose fewer of them."
          );
        send(
          R.list.join("\n"),
          `Copied ${R.list.length} rows. Paste them into Desmos, and press the arrow on the last one: ${R.h * 1000} ms a press. For a film, add a ticker that runs it.`
        );
      };
      r.append(a, d);
      s.append(r);
      if (d.disabled) s.append(el("p", "note", `${d.title}.`));
      else if (v.S.contacts.length)
        s.append(
          el(
            "p",
            "note",
            "Hits are not in the Desmos rows: there, things go through each other and through the ground."
          )
        );
    }
    const p = el(
      "p",
      "note",
      many
        ? v.borrowed
          ? v.own.length
            ? "What is chosen has no motion of its own. These are the equations it is in."
            : "What is chosen is in none of the equations."
          : v.how === "alone" && !v.own.length
            ? "Nothing here can move on its own."
            : v.how === "alone"
              ? "What they hung from is held still where it is now."
              : ""
        : "Choose a part, or several with Shift, and only their equations are shown."
    );
    if (p.textContent) s.append(p);
  }
  /** whose equations: one button of a few is pressed */
  function choice(list) {
    const pick = el("div", "seg"),
      now = list.some((x) => x[0] === how) ? how : list[0][0];
    for (const [k, name, title = ""] of list) {
      const b = el("button", now === k ? "on" : "", name);
      b.title = title;
      b.onclick = () => {
        how = k;
        renderPanel();
      };
      pick.append(b);
    }
    return pick;
  }
  /** to the equations of what is chosen */
  function open() {
    if (how === "all") how = "in";
    Side.pick("eq");
    renderPanel();
  }
  return {
    open,
    choice,
    send,
    view,
    bar,
    latex,
    rows,
    latexOf,
    beyond,
    last: "",
    get how() {
      return how;
    },
    set how(k) {
      how = k;
    },
  };
})();
