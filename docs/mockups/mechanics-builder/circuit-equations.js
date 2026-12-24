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
        eqs.push(
          `${L}\\dot{I}_{${id}}=${diff(A, Z)}-${R}${i}${turns ? `-${K}${w}` : ""}`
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
        title: c.props.name || c.props.def?.name || Circuit.PARTS[c.type].name,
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
  return { write, latex, panel };
})();
