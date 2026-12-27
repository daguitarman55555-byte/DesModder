/*
 * The library of materials: every one with its values, what they make it do, and its atoms.
 * The numbers are in matter.ts and stuff.ts, the places of the atoms in atoms.ts.
 */
const Library = (() => {
  const A = MechEngine.Atoms,
    css = document.createElement("style");
  css.textContent = `
    #lib{position:fixed;inset:48px 24px 24px;z-index:50;background:#fff;border:1px solid #cbd5e0;border-radius:12px;
      box-shadow:0 18px 60px rgba(0,0,0,.28);display:grid;grid-template-columns:250px 1fr;overflow:hidden;font-size:14px}
    #lib[hidden]{display:none}
    #lib .left{display:flex;flex-direction:column;border-right:1px solid #e2e8f0;min-height:0}
    #lib .left input{margin:10px;padding:8px 10px;border:1px solid #cbd5e0;border-radius:7px;font:inherit}
    #lib .list{overflow:auto;flex:1;padding:0 6px 10px}
    #lib .list h4{margin:12px 6px 4px;font-size:11px;letter-spacing:.06em;text-transform:uppercase;color:#718096}
    #lib .list button{display:flex;gap:8px;align-items:center;width:100%;border:0;background:none;padding:5px 7px;border-radius:6px;font:inherit;text-align:left;cursor:pointer}
    #lib .list button:hover{background:#f1f5f9} #lib .list button.on{background:#ebf4ff}
    #lib .list i{flex:none;width:15px;height:15px;border-radius:50%;border:1px solid rgba(0,0,0,.25)}
    #lib .right{overflow:auto;padding:16px 20px;display:grid;grid-template-columns:minmax(300px,1fr) minmax(300px,1fr);gap:18px;align-content:start}
    #lib h2{margin:0;font-size:21px;text-transform:none;letter-spacing:0;color:#1a202c} #lib .top{grid-column:1/-1;display:flex;align-items:center;gap:10px;flex-wrap:wrap}
    #lib .top button{padding:7px 12px;border:1px solid #cbd5e0;border-radius:7px;background:#fff;font:inherit;cursor:pointer}
    #lib .top button.main{background:#2563eb;border-color:#2563eb;color:#fff} #lib .top .x{margin-left:auto}
    #lib canvas{width:100%;aspect-ratio:1.15;border:1px solid #e2e8f0;border-radius:10px;cursor:grab;touch-action:none;background:#fbfcfe}
    #lib table{width:100%;border-collapse:collapse} #lib td{padding:4px 0;border-bottom:1px solid #edf2f7;vertical-align:top}
    #lib td:last-child{text-align:right;white-space:nowrap} #lib p{margin:8px 0;line-height:1.45;color:#4a5568}
    #lib .key{display:flex;gap:12px;flex-wrap:wrap;margin-top:6px;color:#4a5568} #lib .key i{display:inline-block;width:11px;height:11px;border-radius:50%;margin-right:4px;border:1px solid rgba(0,0,0,.3)}
    @media(max-width:900px){#lib{inset:0;border-radius:0;grid-template-columns:1fr;grid-template-rows:34% 1fr}#lib .right{grid-template-columns:1fr}}`;
  document.head.append(css);
  const box = document.createElement("div");
  box.id = "lib";
  box.hidden = true;
  box.innerHTML = `<div class="left"><input placeholder="Search ${Object.keys(STUFF).length - 4} materials" /><div class="list"></div></div><div class="right"></div>`;
  document.body.append(box);
  const find = box.querySelector("input"),
    list = box.querySelector(".list"),
    page = box.querySelector(".right");
  let now = "ndfeb",
    T = 293.15;
  // one substance has one place in the list; its temperature says whether it is ice, water or gas
  const COLD = {
      N2: ["ln2", 77.36],
      O2: ["lox", 90.19],
      He: ["lhe", 4.222],
      pure: ["ice", 273.15],
    },
    WHOLE = Object.fromEntries(
      Object.entries(COLD).map(([k, [c, t]]) => [c, [k, t]])
    ),
    /** the values that hold for k at the temperature T */
    asAt = (k) => {
      const base = WHOLE[k]?.[0] ?? k,
        c = COLD[base];
      return c && T < c[1] ? c[0] : base;
    };

  // ------------------------------------------------------------ colours and sizes of atoms
  // the usual colours of models (Corey, Pauling, Koltun; Jmol for the metals)
  /* prettier-ignore */
  const TINT = { H: "#f7f7f7", He: "#d9ffff", Li: "#cc80ff", Be: "#a8d800", B: "#ffb5b5", C: "#4a4a4a", N: "#3050f8", O: "#e33", F: "#70c040", Ne: "#9fd8e8", Na: "#ab5cf2", Mg: "#5fbf2a", Al: "#bfa6a6", Si: "#e0b98a", P: "#ff8000", S: "#e8d020", Cl: "#1fd01f", Ar: "#80d1e3", K: "#8f40d4", Ca: "#3dd700", Ti: "#a5a8ad", V: "#a6a6ab", Cr: "#8a99c7", Mn: "#9c7ac7", Fe: "#e06633", Co: "#e87f94", Ni: "#4fc04f", Cu: "#c88033", Zn: "#7d80b0", Ga: "#c28f8f", Ge: "#668f8f", As: "#bd80e3", Br: "#a62929", Kr: "#5cb8d1", Sr: "#00c800", Zr: "#80c8c8", Nb: "#73c2c9", Mo: "#54b5b5", Rh: "#0a7d8c", Pd: "#006985", Ag: "#b5b5b5", Cd: "#d9c070", In: "#a67573", Sn: "#668080", Xe: "#429eb0", Ba: "#00a900", Nd: "#7fc8a0", Sm: "#60c890", Ta: "#4da6ff", W: "#2194d6", Re: "#267dab", Ir: "#175487", Pt: "#a8a8b8", Au: "#e8b923", Hg: "#a0a0b8", Pb: "#575961", Bi: "#9e4fb5", U: "#008fff" };
  /* prettier-ignore */
  const SIZE = { H: 0.31, C: 0.73, N: 0.71, O: 0.66, F: 0.57, B: 0.84, Si: 1.11, P: 1.07, S: 1.05, Cl: 1.02, Br: 1.2, Be: 0.96 };
  const size = (el) => SIZE[el] ?? 1.32;

  // ------------------------------------------------------------ the picture of the atoms
  const canvas = document.createElement("canvas"),
    pen = canvas.getContext("2d");
  let scene = null,
    yaw = 0.5,
    tip = 0.32,
    zoom = 1,
    grab = null;
  const memo = new Map();
  /** atoms and the lines between them, in å round the middle */
  function build(k) {
    if (memo.has(k)) return memo.get(k);
    const key = A.LIKE[k] ?? k;
    let s = null;
    if (A.CELLS[key]) s = crystal(A.CELLS[key], key);
    else if (A.GLASSY.has(k)) s = net();
    else if (A.SMILES[k]) {
      const t = A.SMILES[k],
        chain = t.startsWith("*"),
        one = A.read(t, 1).el.length;
      s = {
        ...A.fold(
          t,
          chain ? Math.max(2, Math.min(8, Math.round(36 / one))) : 1
        ),
        kind: chain
          ? "a piece of one chain"
          : /^\[[A-Z][a-z]\]$/.test(t)
            ? "single atoms"
            : "one molecule",
      };
      s.long = chain;
      if (STUFF[k].kind !== "solid" && !chain) crowd(s, STUFF[k], k);
    }
    memo.set(k, s);
    return s;
  }
  function crystal(c, key) {
    let h = 11;
    const rnd = () => (h = (h * 48271) % 2147483647) / 2147483647;
    const big = Math.max(...c.edges.map((e) => Math.hypot(...e))),
      n = c.atoms.length > 24 ? 1 : big < 4.2 ? 2 : c.atoms.length < 9 ? 2 : 1,
      atoms = [];
    const e = 1e-4;
    for (let a = 0; a <= n; a++)
      for (let b = 0; b <= n; b++)
        for (let d = 0; d <= n; d++)
          for (const p of c.atoms) {
            const f = [p.at[0] + a, p.at[1] + b, p.at[2] + d];
            // the atoms on the far faces belong to the picture too
            if (f.some((x) => x > n + e)) continue;
            let el = p.el;
            for (const [other, share] of c.mix?.[el] ?? []) {
              if (rnd() < share) {
                el = other;
                break;
              }
            }
            atoms.push({ el, at: A.inSpace(c, f), was: p.el });
          }
    const near = A.closest(c),
      bonds = [];
    const covalent = !["metal", "alloy"].includes(STUFF[key].kind);
    for (let i = 0; i < atoms.length; i++)
      for (let j = i + 1; j < atoms.length; j++) {
        const [p, q] = [atoms[i], atoms[j]],
          r = Math.hypot(...p.at.map((x, k) => x - q.at[k]));
        // hydrogen bonds of ice are 2.76 long; elsewhere, the sum of the radii
        const reach =
          key === "ice"
            ? 2.95
            : covalent && p.el !== q.el
              ? (size(p.el) + size(q.el)) * 1.18
              : near * 1.06;
        if (
          r < reach &&
          (r < 3.2 || !covalent) &&
          (p.el !== q.el || r < near * 1.06)
        )
          bonds.push([i, j, key === "ice" ? 0.5 : 1]);
      }
    const mid = A.inSpace(c, [n / 2, n / 2, n / 2]);
    for (const p of atoms) p.at = p.at.map((x, i) => x - mid[i]);
    const corner = (x, y, z) =>
        A.inSpace(c, [x, y, z]).map((v, i) => v - mid[i]),
      frame = [];
    for (const [a, b] of [
      [0, 1],
      [0, 2],
      [0, 4],
      [1, 3],
      [1, 5],
      [2, 3],
      [2, 6],
      [3, 7],
      [4, 5],
      [4, 6],
      [5, 7],
      [6, 7],
    ])
      frame.push([
        corner(a & 1, (a >> 1) & 1, a >> 2),
        corner(b & 1, (b >> 1) & 1, b >> 2),
      ]);
    return {
      atoms,
      bonds: atoms.length > 260 ? [] : bonds,
      frame,
      kind: c.name,
      cell: c,
      near,
    };
  }
  /** a net of SiO₄ without order: silicons kept 3.1 apart, an oxygen between neighbours */
  function net() {
    let h = 5;
    const rnd = () => (h = (h * 48271) % 2147483647) / 2147483647,
      Si = Array.from({ length: 34 }, () =>
        [0, 1, 2].map(() => (rnd() - 0.5) * 12)
      );
    let links = [];
    for (let it = 0; it < 900; it++) {
      if (it % 30 === 0) {
        // four neighbours each, the nearest pairs first
        const all = [];
        Si.forEach((p, i) =>
          Si.forEach(
            (q, j) =>
              j > i &&
              all.push([Math.hypot(...p.map((x, k) => x - q[k])), i, j])
          )
        );
        all.sort((a, b) => a[0] - b[0]);
        const n = Si.map(() => 0);
        links = all
          .filter(
            ([r, i, j]) => r < 5 && n[i] < 4 && n[j] < 4 && ++n[i] && ++n[j]
          )
          .map(([, i, j]) => [i, j]);
      }
      const f = Si.map((p) => p.map((x) => -0.002 * x)),
        joined = new Set(links.map(([i, j]) => i * 99 + j));
      Si.forEach((p, i) =>
        Si.forEach((q, j) => {
          if (j <= i) return;
          const d = p.map((x, k) => x - q[k]),
            r = Math.hypot(...d) || 0.01,
            // tetrahedra: silicons that share a neighbour sit 5 apart
            s = joined.has(i * 99 + j)
              ? 0.2 * (3.08 - r)
              : r < 4.9
                ? 0.09 * (4.9 - r)
                : 0;
          d.forEach((x, k) => {
            f[i][k] += (s * x) / r;
            f[j][k] -= (s * x) / r;
          });
        })
      );
      Si.forEach((p, i) => p.forEach((_, k) => (p[k] += f[i][k])));
    }
    const atoms = Si.map((at) => ({ el: "Si", at })),
      bonds = [];
    for (const [i, j] of links) {
      const d = Si[i].map((x, k) => Si[j][k] - x),
        r = Math.hypot(...d);
      if (r > 3.7) continue;
      // Si–O–Si bends to about 145°
      const u = [d[1], -d[0], rnd() - 0.5],
        L = Math.hypot(...u) || 1,
        at = Si[i].map((x, k) => x + d[k] / 2 + (0.48 * u[k]) / L);
      bonds.push([i, atoms.length, 1], [j, atoms.length, 1]);
      atoms.push({ el: "O", at });
    }
    return { atoms, bonds, kind: "a net without order" };
  }
  /** a liquid or a gas: the same molecule many times, as far apart as its density says */
  function crowd(s, a, k) {
    const M = a.Mw ?? A.molarMass(A.SMILES[k]) ?? 0,
      mass =
        /^\[/.test(A.SMILES[k]) && !M ? A.WEIGHT[A.SMILES[k].slice(1, -1)] : M;
    s.apart = ((mass * 1.66054e-27) / a.rho) ** (1 / 3) * 1e10;
  }
  function draw() {
    if (box.hidden || !canvas.isConnected) return;
    requestAnimationFrame(draw);
    const w = canvas.clientWidth,
      h = canvas.clientHeight,
      d = devicePixelRatio || 1;
    if (!w) return;
    if (canvas.width !== Math.round(w * d)) {
      canvas.width = Math.round(w * d);
      canvas.height = Math.round(h * d);
    }
    // a chain lies across the page and turns about itself
    if (!grab) scene?.long ? (tip += 0.004) : (yaw += 0.0025);
    pen.setTransform(d, 0, 0, d, 0, 0);
    pen.clearRect(0, 0, w, h);
    if (!scene) {
      pen.fillStyle = "#718096";
      pen.textAlign = "center";
      pen.font = "14px system-ui";
      pen.fillText(
        "A mixture of several things: no one arrangement.",
        w / 2,
        h / 2
      );
      return;
    }
    const reach = (scene.reach ??= Math.max(
        1.6,
        ...scene.atoms.map((p) => Math.hypot(...p.at) + size(p.el) * 0.5)
      )),
      S = ((Math.min(w, h) / 2 - 14) / reach) * zoom,
      [cy, sy, cp, sp] = [
        Math.cos(yaw),
        Math.sin(yaw),
        Math.cos(tip),
        Math.sin(tip),
      ],
      eye = reach * 5;
    // z of the crystal points up
    const at = ([x, y, z]) => {
      const X = x * cy - y * sy,
        Y = x * sy + y * cy,
        depth = Y * cp - z * sp,
        up = z * cp + Y * sp,
        k = eye / (eye + depth);
      return [w / 2 + X * S * k, h / 2 - up * S * k, depth, k];
    };
    if (scene.frame) {
      pen.strokeStyle = "rgba(74,85,104,.55)";
      pen.lineWidth = 1.2;
      pen.beginPath();
      for (const [a, b] of scene.frame) {
        const p = at(a),
          q = at(b);
        pen.moveTo(p[0], p[1]);
        pen.lineTo(q[0], q[1]);
      }
      pen.stroke();
    }
    const P = scene.atoms.map((p) => at(p.at)),
      items = [
        ...P.map((p, i) => [p[2], i, null]),
        ...scene.bonds.map((b) => [
          (P[b[0]][2] + P[b[1]][2]) / 2 + 0.01,
          -1,
          b,
        ]),
      ].sort((a, b) => b[0] - a[0]);
    const small = scene.atoms.length > 120 ? 0.34 : 0.42;
    for (const [z, i, b] of items) {
      const fade = Math.max(0.45, Math.min(1, 0.8 - (0.3 * z) / reach));
      pen.globalAlpha = fade;
      if (b) {
        const [p, q] = [P[b[0]], P[b[1]]],
          lines = b[2] === 2 || b[2] === 1.5 ? 2 : b[2] === 3 ? 3 : 1,
          L = Math.hypot(q[0] - p[0], q[1] - p[1]) || 1,
          nx = -(q[1] - p[1]) / L,
          ny = (q[0] - p[0]) / L;
        pen.strokeStyle = "#8a94a3";
        pen.lineWidth = Math.max(1, S * 0.1);
        pen.setLineDash(b[2] === 0.5 ? [3, 4] : []);
        for (let n = 0; n < lines; n++) {
          const o = (n - (lines - 1) / 2) * S * 0.17;
          if (n && b[2] === 1.5) pen.setLineDash([S * 0.12, S * 0.1]);
          pen.beginPath();
          pen.moveTo(p[0] + nx * o, p[1] + ny * o);
          pen.lineTo(q[0] + nx * o, q[1] + ny * o);
          pen.stroke();
        }
        pen.setLineDash([]);
        continue;
      }
      const [x, y, , k] = P[i],
        el = scene.atoms[i].el,
        r = Math.max(1.5, size(el) * small * S * k);
      pen.globalAlpha = 1;
      const g = pen.createRadialGradient(
        x - r * 0.35,
        y - r * 0.4,
        r * 0.1,
        x,
        y,
        r
      );
      g.addColorStop(0, Look.own("#fff"));
      g.addColorStop(0.35, Look.own(TINT[el] ?? "#999"));
      g.addColorStop(1, Look.own(TINT[el] ?? "#999"));
      pen.fillStyle = g;
      pen.beginPath();
      pen.arc(x, y, r, 0, 7);
      pen.fill();
      // far ones fade into the page
      pen.fillStyle = `rgba(251,252,254,${0.75 * (1 - fade)})`;
      pen.fill();
      pen.strokeStyle = "rgba(0,0,0,.35)";
      pen.lineWidth = 0.8;
      pen.stroke();
    }
    pen.globalAlpha = 1;
  }
  canvas.onpointerdown = (e) => {
    grab = [e.clientX, e.clientY];
    canvas.setPointerCapture(e.pointerId);
  };
  canvas.onpointermove = (e) => {
    if (!grab) return;
    yaw += (e.clientX - grab[0]) * 0.01;
    tip = Math.max(-1.5, Math.min(1.5, tip + (e.clientY - grab[1]) * 0.01));
    grab = [e.clientX, e.clientY];
  };
  canvas.onpointerup = canvas.onpointercancel = () => (grab = null);
  canvas.addEventListener("wheel", (e) => {
    e.preventDefault();
    zoom = Math.max(0.5, Math.min(5, zoom * Math.exp(-e.deltaY * 0.001)));
  });

  // ------------------------------------------------------------ what it does, from its numbers
  const f = (x) =>
      Math.abs(x) >= 1e5 || Math.abs(x) < 1e-3
        ? x.toExponential(1).replace("e+", "e")
        : String(+x.toPrecision(4)),
    ten = (x) =>
      f(x).replace(
        /^(.*)e(-?)(\d+)$/,
        (_, a, s, n) => `${a}·10<sup>${s ? "−" : ""}${n}</sup>`
      );
  function state(a, T) {
    const melts = a.Tf ?? a.Tm,
      boils = a.Tb;
    if (boils && T > boils) return "a gas";
    if (["Plastics and rubber", "Wood and living things"].includes(a.grp))
      return T > a.Tm
        ? a.grp[0] === "W"
          ? "charred"
          : "soft or molten"
        : "solid";
    if (T > melts)
      return a.kind === "gas" && boils < melts ? "a gas" : "liquid";
    return "solid";
  }
  function rows(a) {
    const out = [
      ["density", `${ten(a.rho)} kg/m³`],
      [
        a.kind === "liquid" || a.kind === "gas"
          ? "stiffness (bulk)"
          : "stiffness (Young)",
        `${ten(a.E)} GPa`,
      ],
    ];
    if (a.st)
      out.push(
        ["tensile strength of 1 cm³", `${f(a.st)} MPa`],
        ["toughness", `${f(a.K)} MPa√m`]
      );
    else if (a.Y) out.push(["yields at", `${f(a.Y)} MPa`]);
    if (a.kind !== "gas") out.push(["resistivity", `${ten(a.re)} Ω·m`]);
    out.push(
      ["heat conductivity", `${f(a.k)} W/(m·K)`],
      ["heat capacity", `${f(a.c)} J/(kg·K)`]
    );
    const C = (x) => `${f(x)} K (${(x - 273.15).toFixed(0)} °C)`;
    if (a.Tf) out.push(["freezes at", C(a.Tf)], ["boils at", C(a.Tb)]);
    else
      out.push([
        ["Wood and living things"].includes(a.grp) && !a.Lf
          ? "chars at"
          : a.Lf
            ? "melts at"
            : "softens or melts at",
        C(a.Tm),
      ]);
    if (a.ex) out.push(["a metre grows, each kelvin", `${f(a.ex * 1e6)} µm`]);
    if (a.eta) out.push(["viscosity", `${ten(a.eta * 1e3)} mPa·s`]);
    if (a.Br)
      out.push(
        ["field left in it", `${a.Br} T`],
        ["undone by a field of", `${a.Hc} kA/m`]
      );
    if (a.mur > 1.5) out.push(["relative permeability", f(a.mur)]);
    if (a.Bs) out.push(["saturates at", `${a.Bs} T`]);
    if (a.Tc) out.push(["loses its magnetism at", C(a.Tc)]);
    if (a.Tsc)
      out.push(
        ["superconducts below", C(a.Tsc)],
        ["  in fields up to", `${a.Bsc} T`]
      );
    if (a.chi && !a.mur)
      out.push([
        "susceptibility",
        `${ten(a.chi)}·10<sup>−6</sup>`.replace(
          "<sup>−6</sup>",
          "<sup>−6</sup>"
        ),
      ]);
    return out;
  }
  function does(k, a) {
    const say = [];
    if (a.Br) say.push("A permanent magnet.");
    else if (a.mur > 2) say.push("A magnet pulls it strongly.");
    else if (a.chi > 300) say.push("A strong magnet pulls it, weakly.");
    else if (a.chi < -100) say.push("A magnet pushes it away, weakly.");
    if (a.st && a.kind !== "gas") {
      const R = 0.05,
        v = MT.breakSpeed(a, STUFF.concrete, 2 * R, MT.ballMass(a, R), R);
      say.push(
        `A 10 cm ball of it shatters on concrete above ${f(+v.toPrecision(2))} m/s, a fall of ${f(+((v * v) / 19.62).toPrecision(2))} m.`
      );
    } else if (a.Y) say.push("It dents or bends before it breaks.");
    if (a.kind === "gas")
      say.push(
        a.rho < STUFF.air.rho
          ? "A balloon of it rises in air."
          : k === "air"
            ? ""
            : "A balloon of it sinks in air."
      );
    if (a.kind !== "gas" && a.re < 1e-5)
      say.push("It conducts, so a moving magnet slows it (eddy currents).");
    if (a.kind === "solid" && a.rho < 998) say.push("It floats on water.");
    return say.filter(Boolean).join(" ");
  }
  const button = (into, text, act, cls = "") => {
    const b = document.createElement("button");
    b.textContent = text;
    b.className = cls;
    b.onclick = act;
    into.append(b);
    return b;
  };
  function show(k) {
    now = k;
    // asked for as a liquid or as ice: then it is as cold as that
    if (asAt(k) !== k) T = WHOLE[k] ? 0.98 * WHOLE[k][1] : 293.15;
    const a = STUFF[k];
    scene = build(k);
    zoom = 1;
    yaw = scene?.long ? 0 : 0.5;
    tip = 0.32;
    page.replaceChildren();
    const top = document.createElement("div");
    top.className = "top";
    const h = document.createElement("h2");
    h.textContent = WHOLE[k]
      ? `${STUFF[WHOLE[k][0]].name}, ${k === "ice" ? "frozen (ice)" : "liquid"}`
      : a.name;
    top.append(h);
    if (a.kind !== "liquid")
      button(
        top,
        a.kind === "gas" ? "Add a balloon of it" : "Add a ball of it",
        () => {
          close();
          const c = [(view[0] + view[1]) / 2, (view[2] + view[3]) / 2];
          const p = addPart("ball", {
            mat: k,
            props: { R: a.kind === "gas" ? 0.15 : 0.1 },
          });
          weigh(p);
          state_(p.id, c);
        },
        "main"
      );
    if (a.eta)
      button(top, "Fill the world with it", () => (close(), fillWorld(k)));
    const chosen = parts.find((p) => p.id === selected);
    if (
      chosen &&
      (chosen.type === "ball" || isBob(chosen)) &&
      a.kind !== "liquid"
    )
      button(top, "Make the chosen part of it", () => {
        chosen.mat = k;
        weigh(chosen);
        edited();
        close();
      });
    button(top, "×", close, "x").title = "close";
    const L = document.createElement("div"),
      R = document.createElement("div");
    L.append(canvas);
    if (scene) {
      const kinds = [...new Set(scene.atoms.map((p) => p.el))],
        key = document.createElement("div");
      key.className = "key";
      key.innerHTML = kinds
        .map(
          (e) =>
            `<span><i style="background:${TINT[e] ?? "#999"}"></i>${e}</span>`
        )
        .join("");
      L.append(key);
      const t = document.createElement("p");
      let s = `<b>${scene.kind.replace(/^[a-z]/, (c) => c.toUpperCase())}.</b> `;
      if (scene.cell) {
        const d = A.cellDensity(scene.cell, k === "ice" ? 2 : 0);
        s += `Nearest atoms: ${scene.near.toFixed(2)} Å. The masses and places of these atoms give a density of ${d.toFixed(0)} kg/m³; measured: ${a.rho}. `;
      }
      if (scene.apart)
        s += `Molecules are about ${scene.apart.toFixed(1)} Å apart. `;
      t.innerHTML = s + (A.REMARK[k] ?? "");
      L.append(t);
    }
    const table = document.createElement("table");
    table.innerHTML = rows(a)
      .map(([n, v]) => `<tr><td>${n}</td><td>${v}</td></tr>`)
      .join("");
    const p = document.createElement("p");
    p.textContent = does(k, a);
    const heat = document.createElement("p"),
      word = document.createElement("span"),
      slide = Object.assign(document.createElement("input"), {
        type: "range",
        min: 0,
        max: 1,
        step: 0.001,
      });
    slide.style.width = "100%";
    slide.value = Math.log(T / 2) / Math.log(2000);
    const tell = () => {
      T = 2 * 2000 ** +slide.value;
      const left = MT.stillMagnetic(a, T);
      word.innerHTML = `At <b>${T.toFixed(T < 20 ? 1 : 0)} K</b> (${(T - 273.15).toFixed(0)} °C) it is <b>${state(a, T)}</b>${a.Br || a.Tc ? `, with ${left > 0 ? (100 * left).toFixed(0) + " %" : "none"} of its room-temperature magnetism` : ""}.`;
    };
    slide.oninput = tell;
    slide.onchange = () => asAt(now) !== now && show(asAt(now));
    tell();
    heat.append(word, slide);
    const note = document.createElement("p");
    note.style.fontSize = "12px";
    note.textContent =
      "Handbook values near 20 °C. Strengths differ between samples by tens of per cent.";
    R.append(p, table, heat, note);
    page.append(top, L, R);
    for (const b of list.querySelectorAll("button"))
      b.classList.toggle("on", b.dataset.k === (WHOLE[k]?.[0] ?? k));
    requestAnimationFrame(draw);
  }
  function state_(id, [x, y]) {
    rebuild();
    q[coordIndex(id, "x")] = x;
    q[coordIndex(id, "y")] = y;
    selected = id;
    edited();
  }
  function shelve() {
    const words = find.value.toLowerCase().split(/\s+/).filter(Boolean);
    list.replaceChildren();
    let shelf = "";
    for (const [k, a] of Object.entries(STUFF).sort(
      (p, q) =>
        ORDER.indexOf(p[1].grp) - ORDER.indexOf(q[1].grp) ||
        p[1].name.localeCompare(q[1].name)
    )) {
      if (WHOLE[k]) continue;
      const cold = COLD[k] && STUFF[COLD[k][0]].name;
      if (
        !words.every((w) =>
          `${a.name} ${cold ?? ""} ${a.grp} ${k}`.toLowerCase().includes(w)
        )
      )
        continue;
      if (a.grp !== shelf)
        list.append(
          Object.assign(document.createElement("h4"), {
            textContent: (shelf = a.grp),
          })
        );
      const b = button(
        list,
        "",
        () => show(asAt(k)),
        asAt(k) === now ? "on" : ""
      );
      b.dataset.k = k;
      b.innerHTML = `<i style="background:${a.tint}"></i>${a.name}`;
    }
  }
  const ORDER = [
    "Metals",
    "Alloys",
    "Magnets",
    "Superconductors",
    "Glass and ceramics",
    "Crystals and semiconductors",
    "Stone and earth",
    "Plastics and rubber",
    "Wood and living things",
    "Liquids",
    "Gases",
  ];
  find.oninput = shelve;
  find.onkeydown = (e) => {
    if (e.key === "Enter") list.querySelector("button")?.click();
  };
  const open = (k = now) => {
    box.hidden = false;
    shelve();
    show(k);
    list.querySelector(".on")?.scrollIntoView({ block: "center" });
  };
  const close = () => (box.hidden = true);
  window.addEventListener(
    "keydown",
    (e) => {
      if (box.hidden) return;
      if (e.key === "Escape") close();
      if (!/INPUT/.test(e.target.tagName)) e.stopImmediatePropagation();
    },
    true
  );

  // ------------------------------------------------------------ what fills the world
  const air = document.getElementById("air"),
    fill = document.createElement("select"),
    lab = document.createElement("label");
  lab.innerHTML = "<span>filled with</span>";
  fill.append(new Option("nothing", ""), new Option("typed below", "own"));
  for (const kind of ["gas", "liquid"]) {
    const g = document.createElement("optgroup");
    g.label = kind === "gas" ? "Gases" : "Liquids";
    for (const [k, a] of Object.entries(STUFF))
      if (a.kind === kind && a.eta) g.append(new Option(a.name, k));
    fill.append(g);
  }
  lab.append(fill, document.createElement("i"));
  air.closest("label").before(lab);
  function fillWorld(k) {
    const a = STUFF[k];
    if (!a) return setAirNow(0);
    setAirNow(a.rho, a.eta, k);
    toast(`The world is filled with ${a.name.toLowerCase()}: ${a.rho} kg/m³.`);
  }
  function setAirNow(rho, eta, k) {
    air.value = rho;
    air.dispatchEvent(new Event("change", { bubbles: true }));
    env.eta = eta;
    env.fill = k;
    edited();
    sync();
  }
  const sync = () => (fill.value = env.fill ?? (env.air > 0 ? "own" : ""));
  fill.onchange = () =>
    fill.value !== "own" && (fill.value ? fillWorld(fill.value) : setAirNow(0));
  // a density typed or set by an example is air again, thinner or thicker
  air.addEventListener("change", () => {
    env.eta = env.fill = undefined;
    sync();
  });
  const plain = setAir;
  setAir = (rho, wind) => {
    plain(rho, wind);
    env.eta = env.fill = undefined;
    sync();
  };

  const go = document.createElement("button");
  go.textContent = "Materials";
  go.onclick = () => open();
  document.querySelector("#bar details.pop").before(go);
  return { open, close, show, fillWorld, build, does, state };
})();

/** examples of what materials do */
Object.assign(PRESETS, {
  "Magnets, iron and what they ignore"() {
    const row = (mat, x, y, R, more = {}) => {
      const p = addPart("ball", { mat, props: { R } });
      weigh(p);
      state[`${p.id}:x`] = { q: x, w: 0 };
      state[`${p.id}:y`] = { q: y, w: 0 };
      if (more.turn !== undefined)
        state[`${p.id}:turn`] = { q: more.turn, w: 0 };
      return p;
    };
    addPart("ground", { mat: "ptfe", props: { y: 0 } });
    row("ndfeb", -0.35, 0.08, 0.08, { turn: 0.6 });
    row("Fe", -0.62, 0.06, 0.06);
    row("ndfeb", 0.12, 0.08, 0.08, { turn: 2 });
    row("Cu", 0.75, 0.08, 0.08);
    row("glass", 1.1, 0.08, 0.08);
    presetNote = {
      title: "Magnets, iron and what they ignore",
      html: `Each ball acts from its material's own numbers. The magnets turn to face each other, snap together and pull the iron in. Copper and glass stay. The floor is Teflon, so that little holds them back.
        <ul><li>Throw the copper ball past a magnet: currents in it slow it down.</li><li>Drop a magnet from 5 m on a steel floor: it is brittle, and breaks.</li><li>Open <b>Materials</b> to see the atoms of each.</li></ul>`,
    };
    return [-1.7, 1.7, -0.5, 1.5];
  },
  "What breaks when it falls"() {
    addPart("ground", { mat: "steel", props: { y: 0 } });
    ["glass", "tempered", "ndfeb", "Cu", "rubber", "castiron", "ice"].forEach(
      (mat, i) => {
        const p = addPart("ball", { mat, props: { R: 0.16 } });
        weigh(p);
        state[`${p.id}:x`] = { q: (i - 3) * 1.05, w: 0 };
        state[`${p.id}:y`] = { q: 6, w: 0 };
      }
    );
    presetNote = {
      title: "What breaks when it falls",
      html: `Seven balls fall 6 m on steel. Each one's strength, toughness and stiffness decide the rest: some shatter, copper dents, rubber bounces.
        <ul><li>Click a ball for the speed that breaks it.</li><li>Change the ground to oak or rubber and Reset: softer ground saves some of them.</li></ul>`,
    };
    return [-4.6, 4.6, -0.8, 7];
  },
  "Balloons of six gases"() {
    env.lent = [env.air, env.wind];
    setAir(STUFF.air.rho, 0);
    addPart("ground", { mat: "oak", props: { y: 0 } });
    ["H2", "He", "CH4", "N2", "CO2", "SF6"].forEach((mat, i) => {
      const p = addPart("ball", { mat, props: { R: 0.15 } });
      weigh(p);
      state[`${p.id}:x`] = { q: (i - 2.5) * 0.7, w: 0 };
      state[`${p.id}:y`] = { q: 1.6, w: 0 };
    });
    presetNote = {
      title: "Balloons of six gases",
      html: `Same size, same rubber, same air. A gas lighter than air by more than the rubber weighs goes up.
        <ul><li>In <b>World</b>, fill the room with sulfur hexafluoride: now all but one rise.</li><li>Then with helium: all of them fall.</li></ul>`,
    };
    return [-2.8, 2.8, -0.4, 3.8];
  },
});
{
  // their own group in the list of examples
  const into = document.createElement("details");
  into.innerHTML = "<summary>What things are made of</summary>";
  for (const name of [
    "Magnets, iron and what they ignore",
    "What breaks when it falls",
    "Balloons of six gases",
    "Three balloons of hydrogen",
    "Filled until it bursts",
    "One sets off the next",
  ]) {
    const b = document.createElement("button");
    b.textContent = name;
    b.onclick = () => loadPreset(name);
    into.append(b);
  }
  document.getElementById("presets").append(into);
}
