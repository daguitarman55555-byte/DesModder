// The page: a list of equations with what each does, the things, and the sheet they move on.
const $ = (id) => document.getElementById(id);
const el = (tag, o = {}, ...kids) => {
  const { on, ...rest } = o,
    e = document.createElement(tag);
  for (const [k, v] of Object.entries(rest))
    if (k in e && k !== "list") e[k] = v;
    else e.setAttribute(k, v);
  for (const [k, f] of Object.entries(on ?? {})) e.addEventListener(k, f);
  e.append(...kids.filter((k) => k !== null && k !== undefined));
  return e;
};
const math = (latex, e = el("span")) => {
  if (window.katex) katex.render(latex, e, { throwOnError: false });
  else e.textContent = latex;
  return e;
};
const SHELF = { r: 0.3, w: 0.8, h: 0.5, m: 1, vx: 0, vy: 0, angle: 0, spin: 0 };
const INKS = ["#1f5fbf", "#c0392b", "#2e7d4f", "#7b4bb3", "#b9770e", "#0f7c8a"];
const INKS_DARK = [
  "#7fb0ff",
  "#ff8a7a",
  "#7fd6a0",
  "#c4a0f5",
  "#f0bd62",
  "#6fd3e0",
];

let scene, world, playing = false, choice = null, base, view; // prettier-ignore
const FOLLOW = "Open a Desmos graph and use its equations";
let follows = false;
let nextId = 1,
  trial = null; // the curve that is being typed
let trails = new Map(),
  graph = [],
  slow = false,
  strongest = 1; // N: the largest force drawn so far, which sets how long an arrow is

// --------------------------------------------------------------------- scene
function open(i) {
  const x = structuredClone(EXAMPLES[i]);
  scene = {
    rows: x.rows.map((r) => ({ id: `r${nextId++}`, ...r })),
    things: x.things,
    sliders: {},
    settings: { g: 9.81, mu: 0.3, e: 0.4, wind: 0 },
    about: x.about,
  };
  base = [...x.view];
  view = [...x.view];
  choice = null;
  follows = false;
  $("follow").textContent = FOLLOW;
  [...$("examples").children].forEach((b, j) =>
    b.setAttribute("aria-pressed", String(i === j))
  );
  $("about").textContent = x.about;
  build();
  fillAll();
  [$("plotThing").value, $("plotWhat").value] = x.plot;
  play(true);
}
/** the world of the scene; keep: the things go on from where they are */
function build(keep) {
  const old = keep && world;
  world = new EquationWorld.World(scene);
  if (old) {
    world.t = old.t;
    for (const b of world.bodies) {
      const o = old.bodies.find((q) => q.id === b.id);
      if (!o) continue;
      b.p = [...o.p];
      b.v = [...o.v];
    }
    for (const q of world.quantities) {
      const o = old.quantities.find(
        (p) => p.name === q.name && p.row === q.row
      );
      if (o) q.value = o.value;
    }
    for (const b of world.bodies) world.snap(b);
  } else {
    trails = new Map();
    graph = [];
    strongest = 1;
  }
  for (const b of world.bodies) world.freely(b);
  for (const c of world.curves) c.side = backOf(c);
  errors();
  sliders();
  note();
}
const colour = (id) => {
  const i = scene.rows.findIndex((r) => r.id === id);
  return (dark() ? INKS_DARK : INKS)[Math.max(0, i) % INKS.length];
};
function play(on) {
  playing = on;
  $("play").textContent = on ? "Pause" : "Play";
}

// --------------------------------------------------------------- the equations
const ROLES = [
  ["draw", "just drawn"],
  ["ground", "ground or wall"],
  ["force", "force on a thing"],
  ["speed", "speed or motion of a thing"],
  ["rate", "a rate of change, d/dt"],
  ["setting", "value of a setting"],
];
const pickList = (list, value, change, label) => {
  const s = el("select", {
    "aria-label": label,
    on: { change: () => change(s.value) },
  });
  for (const [v, t] of list)
    s.append(el("option", { value: v, textContent: t }));
  s.value = value;
  return s;
};
const number = (label, value, change, o = {}) => {
  const i = el("input", {
    type: "number",
    step: "any",
    value: +(+value).toPrecision(6),
    ...o,
    on: {
      change: () => {
        let v = i.valueAsNumber;
        if (!Number.isFinite(v)) return void (i.value = value);
        if (o.min !== undefined) v = Math.max(+o.min, v);
        if (o.max !== undefined) v = Math.min(+o.max, v);
        i.value = v;
        change(v);
      },
    },
  });
  return el("label", { className: "num" }, label, i);
};
/** what the row now means, as a sentence with its formula */
function says(r) {
  let q;
  try {
    q = Equation.row(r.text);
  } catch {
    return null;
  }
  const val = () => (q.shape === "point" ? null : Equation.show(q.tree)),
    who = r.target ?? "",
    out = el("div", { className: "says" });
  const write = (a, latex, b = "") => {
    out.append(a);
    if (latex) out.append(math(latex));
    out.append(b);
    return out;
  };
  const axis = { x: "x", y: "y", turn: "\\theta" }[r.part ?? "x"];
  if (r.role === "ground")
    return write(
      q.shape === "point" && q.of === "t"
        ? "Solid on both sides. t runs along it, as in Desmos; write u for that, and t is the time."
        : "Solid on both sides."
    );
  if (r.role === "draw") return write("Only drawn. Nothing touches it.");
  if (r.role === "force")
    return q.shape === "point"
      ? write(
          "",
          `\\vec F=\\left(${Equation.show(q.X)},\\ ${Equation.show(q.Y)}\\right)`,
          ` N on ${who}`
        )
      : r.part === "turn"
        ? write("", `\\tau=${val()}`, ` N·m on ${who}`)
        : write(
            "",
            `F_{${axis}}=${val()}`,
            ` N on ${who}, besides the other forces`
          );
  if (r.role === "speed") {
    if (q.shape === "point")
      return r.of === "place"
        ? write(
            "",
            `\\left(x,y\\right)=\\left(${Equation.show(q.X)},\\ ${Equation.show(q.Y)}\\right)`,
            ` for ${who}, whatever is in the way`
          )
        : write(
            "",
            `\\left(v_{x},v_{y}\\right)=\\left(${Equation.show(q.X)},\\ ${Equation.show(q.Y)}\\right)`,
            ` for ${who}`
          );
    return r.of === "place"
      ? write("", `${axis}=${val()}`, ` for ${who}, whatever is in the way`)
      : write(
          "",
          `${r.part === "turn" ? "\\omega" : `v_{${axis}}`}=${val()}`,
          ` for ${who}, whatever is in the way`
        );
  }
  if (r.role === "setting") {
    const s = {
      g: ["g", "m/s²"],
      k: ["k", "N/m, for every spring"],
      wind: ["v_{\\text{wind}}", "m/s, along x"],
    }[r.part ?? "g"];
    return write("", `${s[0]}=${val()}`, ` ${s[1]}`);
  }
  if (r.part === "own") {
    const n = Equation.name(q.name ?? "q");
    return write(
      "",
      `\\frac{d${n}}{dt}=${val()}`,
      ". The other equations may use it."
    );
  }
  const top =
    r.of === "v" ? (r.part === "turn" ? "\\omega" : `v_{${axis}}`) : axis;
  return write(
    "",
    `\\frac{d${top}}{dt}=${val()}`,
    r.of === "v"
      ? ` for ${who}, in place of its weight and pushes`
      : ` for ${who}`
  );
}
/** what a new job of a row needs before it can do it */
function ready(r) {
  const first = scene.things[0]?.id;
  if (
    ["force", "speed"].includes(r.role) ||
    (r.role === "rate" && r.part !== "own")
  )
    r.target ??= first;
  if (r.role === "force") r.part = PART3.has(r.part) ? r.part : "x";
  if (r.role === "speed") {
    r.part = PART3.has(r.part) ? r.part : "x";
    r.of = r.of === "place" ? "place" : "speed";
  }
  if (r.role === "rate" && !r.rated) {
    r.rated = true;
    r.part = "own";
    r.start ??= 1;
  }
  if (r.role !== "rate") delete r.rated;
  if (r.role === "setting" && !["g", "k", "wind"].includes(r.part))
    r.part = "g";
  if (r.role === "ground") {
    r.mu ??= 0.5;
    r.e ??= 0.4;
  }
}
const low = (a, b) =>
  el("span", {}, el("i", { textContent: a }), el("sub", { textContent: b }));
const PART3 = new Set(["x", "y", "turn"]);
function rowCard(r) {
  const card = el("div", { className: "row", id: `card-${r.id}` });
  const again = () => {
    ready(r);
    build(true);
    fill();
  };
  const fill = () => {
    card.className = `row ${r.role === "ground" ? "ground" : r.role === "draw" ? "" : "acts"}`;
    let shown;
    try {
      shown = Equation.showRow(Equation.row(r.text));
    } catch {
      shown = null;
    }
    const show = el("button", {
      className: "show",
      title: "Click to edit",
      on: { click: () => edit() },
    });
    show.style.color = colour(r.id);
    // a long one is set smaller
    if (shown?.length > 90) show.style.fontSize = "12px";
    if (shown) math(shown, show);
    else show.textContent = r.text || "Type an equation";
    const top = el(
      "div",
      { className: "top" },
      show,
      el("button", {
        className: "kill",
        textContent: "✕",
        title: "Delete this equation",
        on: {
          click: () => {
            scene.rows = scene.rows.filter((q) => q !== r);
            build(true);
            fillRows();
          },
        },
      })
    );
    function edit() {
      const type = el("input", {
        className: "type",
        value: r.text,
        spellcheck: false,
        "aria-label": "Equation",
      });
      let gone = false,
        keep = false;
      const was = r.text;
      const close = () => {
        if (gone) return;
        gone = true;
        trial = null;
        r.text = keep ? was : type.value;
        // typed by hand here, it no longer follows the Desmos row it came from
        if (r.text !== was) delete r.from;
        again();
      };
      type.addEventListener("input", () => {
        // shown while it is typed, and put to work when it is finished: y = 4 on the way to
        // y = 4 sin(x) must not throw the balls about
        trial = new EquationWorld.World({
          rows: [{ id: r.id, text: type.value, role: "draw" }],
          sliders: scene.sliders,
          settings: scene.settings,
        });
        trial.t = world.t;
        card.querySelector(".error").textContent = trial.errors[r.id] ?? "";
      });
      type.addEventListener("blur", close);
      type.addEventListener("keydown", (e) => {
        // Escape: as it was
        keep = e.key === "Escape";
        if (e.key === "Enter" || keep) type.blur();
      });
      show.replaceWith(type);
      type.focus();
      type.select();
    }
    card.edit = edit;
    const does = el(
      "div",
      { className: "does" },
      pickList(
        ROLES,
        r.role,
        (v) => {
          r.role = v;
          again();
        },
        "What it does"
      )
    );
    const whose = () => scene.things.map((t) => [t.id, t.id]);
    if (r.role === "ground")
      does.append(
        number("friction μ", r.mu, (v) => ((r.mu = v), build(true)), {
          min: 0,
          step: 0.1,
        }),
        number("bounce e", r.e, (v) => ((r.e = v), build(true)), {
          min: 0,
          max: 1,
          step: 0.1,
        })
      );
    if (r.role === "force" || r.role === "speed") {
      does.append(
        pickList(
          whose(),
          r.target,
          (v) => ((r.target = v), again()),
          "Which thing"
        )
      );
      const list =
        r.role === "force"
          ? [
              ["x", "along x"],
              ["y", "along y"],
              ["turn", "a torque"],
            ]
          : [
              ["speed:x", "speed along x"],
              ["speed:y", "speed along y"],
              ["speed:turn", "speed of turning ω"],
              ["place:x", "place x"],
              ["place:y", "place y"],
              ["place:turn", "angle θ"],
            ];
      does.append(
        pickList(
          list,
          r.role === "force" ? r.part : `${r.of}:${r.part}`,
          (v) => {
            if (r.role === "force") r.part = v;
            else [r.of, r.part] = v.split(":");
            again();
          },
          "Which way"
        )
      );
    }
    if (r.role === "rate") {
      const list = [["own", "of a letter of its own"]];
      for (const t of scene.things)
        for (const [k, n] of [
          ["v:x", "speed along x"],
          ["v:y", "speed along y"],
          ["v:turn", "turning ω"],
          ["p:x", "x"],
          ["p:y", "y"],
          ["p:turn", "angle θ"],
        ])
          list.push([`${k}:${t.id}`, `of ${n} of ${t.id}`]);
      does.append(
        pickList(
          list,
          r.part === "own" ? "own" : `${r.of}:${r.part}:${r.target}`,
          (v) => {
            if (v === "own") r.part = "own";
            else {
              const [of, part, ...id] = v.split(":");
              Object.assign(r, { of, part, target: id.join(":") });
            }
            again();
          },
          "The rate of what"
        )
      );
      if (r.part === "own")
        does.append(
          number("at the start", r.start, (v) => ((r.start = v), restart()))
        );
    }
    if (r.role === "setting")
      does.append(
        pickList(
          [
            ["g", "gravity g"],
            ["k", "spring stiffness k"],
            ["wind", "wind along x"],
          ],
          r.part,
          (v) => ((r.part = v), again()),
          "Which setting"
        )
      );
    card.replaceChildren(
      top,
      does,
      ...[says(r)].filter(Boolean),
      el("div", { className: "error" })
    );
    errors();
  };
  fill();
  return card;
}
function errors() {
  for (const r of scene.rows) {
    const card = $(`card-${r.id}`),
      e = world.errors[r.id];
    if (!card) continue;
    card.classList.toggle("wrong", !!e);
    const box = card.querySelector(".error");
    if (box) box.textContent = e ?? "";
  }
}
let shownSliders = "";
function sliders() {
  const names = [...world.free].sort();
  if (names.join() === shownSliders) return;
  shownSliders = names.join();
  $("sliders").replaceChildren(
    ...names.map((n) => {
      const v = (scene.sliders[n] ??= 1),
        label = math(`${Equation.name(n)}=${v}`),
        s = el("input", {
          type: "range",
          min: -10,
          max: 10,
          step: 0.1,
          value: v,
          "aria-label": n,
        });
      s.addEventListener("input", () => {
        scene.sliders[n] = +s.value;
        math(`${Equation.name(n)}=${s.value}`, label);
        build(true);
      });
      return el("div", { className: "slider" }, label, s);
    })
  );
}

// ------------------------------------------------------------------ the things
/** changes what a thing is at the start, and the thing itself */
function alter(t, k, v) {
  t[k] = v;
  if (["x", "y", "vx", "vy", "angle", "spin"].includes(k)) {
    if (world.t === 0) restart();
    else note("This is how it starts: press Reset to see it.");
  } else build(world.t > 0);
}
function thingCard(t) {
  const card = el("div", { className: "thing", id: `thing-${t.id}` });
  const f = (label, k, o) =>
    number(label, t[k] ?? SHELF[k] ?? 0, (v) => alter(t, k, v), o);
  const size = { min: 0.05, max: 5, step: 0.1 };
  const fields = el(
    "div",
    { className: "fields" },
    f("x", "x"),
    f("y", "y"),
    f(low("v", "x"), "vx"),
    f(low("v", "y"), "vy"),
    ...(t.kind === "ball"
      ? [f("radius", "r", size)]
      : [f("width", "w", size), f("height", "h", size), f("angle", "angle")]),
    f("turning", "spin"),
    f("mass, kg", "m", { min: 0.01 })
  );
  const spring = el("input", { type: "checkbox", checked: !!t.spring });
  spring.addEventListener("change", () => {
    if (spring.checked) t.spring = { x: t.x, y: t.y + 2, L: 1.5, k: 20 };
    else delete t.spring;
    build(world.t > 0);
    fillThings();
  });
  const rail = el("input", { type: "checkbox", checked: !!t.rail });
  rail.addEventListener("change", () => {
    t.rail = rail.checked;
    restart();
  });
  fields.append(
    el("label", { className: "num" }, spring, "on a spring"),
    el("label", { className: "num" }, rail, "on a rail along x")
  );
  if (t.spring)
    for (const [l, k] of [
      ["k, N/m", "k"],
      ["length", "L"],
      ["hook x", "x"],
      ["hook y", "y"],
    ])
      fields.append(
        number(
          l,
          t.spring[k],
          (v) => ((t.spring[k] = v), build(world.t > 0)),
          k === "k" || k === "L" ? { min: 0 } : {}
        )
      );
  card.append(
    el(
      "div",
      { className: "top" },
      el("b", { textContent: t.id }),
      el("span", {
        className: "says",
        textContent: t.kind,
        style: "flex:1;margin:0",
      }),
      el("button", {
        className: "kill",
        textContent: "✕",
        title: `Delete ${t.id}`,
        on: {
          click: () => {
            scene.things = scene.things.filter((q) => q !== t);
            for (const r of scene.rows)
              if (r.target === t.id) r.target = undefined; // said in red until another is chosen
            build(true);
            fillAll();
          },
        },
      })
    ),
    fields
  );
  return card;
}
function newThing(kind) {
  const word = kind === "ball" ? "Ball" : "Box";
  let n = 1;
  while (scene.things.some((t) => t.id === `${word} ${n}`)) n++;
  const y = view[1] + view[2] * 0.6,
    x = view[0] + ((n * 0.618) % 1) * 2 - 1;
  scene.things.push({
    id: `${word} ${n}`,
    kind,
    ...SHELF,
    x: +x.toFixed(2),
    y: +y.toFixed(2),
  });
  build(true);
  fillAll();
}
const fillRows = () => $("rows").replaceChildren(...scene.rows.map(rowCard));
function fillThings() {
  $("things").replaceChildren(...scene.things.map(thingCard));
  const was = $("plotThing").value;
  $("plotThing").replaceChildren(
    ...scene.things.map((t) => el("option", { value: t.id, textContent: t.id }))
  );
  if (scene.things.some((t) => t.id === was)) $("plotThing").value = was;
  choose(choice);
}
function fillSettings() {
  const f = (label, k, o) =>
    number(
      label,
      scene.settings[k],
      (v) => ((scene.settings[k] = v), build(true)),
      o
    );
  $("settings").replaceChildren(
    f("g, m/s²", "g"),
    f("friction between things μ", "mu", { min: 0, step: 0.1 }),
    f("bounce between things e", "e", { min: 0, max: 1, step: 0.1 })
  );
}
function fillAll() {
  fillRows();
  fillThings();
  fillSettings();
  shownSliders = "?";
  sliders();
}
function choose(id) {
  choice = id;
  for (const t of scene.things)
    $(`thing-${t.id}`)?.classList.toggle("chosen", t.id === id);
}
let told = "";
const note = (s = "") => (told = s);
function restart() {
  build();
  errors();
}

// ------------------------------------------------------------------- the sheet
const sheet = $("sheet"),
  pen = sheet.getContext("2d");
const dark = () => document.documentElement.classList.contains("dark");
let W = 1, Hpx = 1, S = 1; // prettier-ignore
const X = (x) => W / 2 + (x - view[0]) * S,
  Y = (y) => Hpx / 2 - (y - view[1]) * S,
  toX = (px) => view[0] + (px - W / 2) / S,
  toY = (py) => view[1] - (py - Hpx / 2) / S;
function fit(canvas, c) {
  const d = devicePixelRatio || 1,
    w = canvas.clientWidth,
    h = canvas.clientHeight;
  if (
    canvas.width !== Math.round(w * d) ||
    canvas.height !== Math.round(h * d)
  ) {
    canvas.width = Math.round(w * d);
    canvas.height = Math.round(h * d);
  }
  c.setTransform(d, 0, 0, d, 0, 0);
  c.clearRect(0, 0, w, h);
  return [w, h];
}
/** the curve now, as strokes of points [x, y] in metres */
function strokes(c, world) {
  const e = world.env,
    out = [];
  world.time();
  let line = [];
  const end = () => {
    if (line.length > 1) out.push(line);
    line = [];
  };
  if (c.F) {
    // squares of 9 px: the curve crosses the sides where F changes sign
    const q = 9,
      nx = Math.ceil(W / q) + 1,
      ny = Math.ceil(Hpx / q) + 1,
      v = new Float64Array(nx * ny);
    for (let i = 0; i < nx; i++)
      for (let j = 0; j < ny; j++) {
        e[2] = toX(i * q);
        e[3] = toY(j * q);
        v[i * ny + j] = c.F[0](e);
      }
    for (let i = 0; i + 1 < nx; i++)
      for (let j = 0; j + 1 < ny; j++) {
        const hit = [];
        for (const [a, b, p, r] of [
          [0, 0, 1, 0],
          [1, 0, 1, 1],
          [1, 1, 0, 1],
          [0, 1, 0, 0],
        ]) {
          const f = v[(i + a) * ny + j + b],
            g = v[(i + p) * ny + j + r];
          if (f < 0 === g < 0 || !Number.isFinite(f + g)) continue;
          const k = f / (f - g),
            at = world.onCurve(
              c,
              toX((i + a + (p - a) * k) * q),
              toY((j + b + (r - b) * k) * q)
            );
          if (at && world.kept(c, ...at)) hit.push(at);
        }
        for (let k = 0; k + 1 < hit.length; k += 2)
          if (
            Math.hypot(hit[k][0] - hit[k + 1][0], hit[k][1] - hit[k + 1][1]) *
              S <
            3 * q
          )
            out.push([hit[k], hit[k + 1]]);
      }
    return joined(out);
  }
  let [lo, hi] = [c.lo(e), c.hi(e)],
    n = 600;
  if (c.along === "y")
    [lo, hi] = [Math.max(lo, toX(-20)), Math.min(hi, toX(W + 20))];
  if (c.along === "x")
    [lo, hi] = [Math.max(lo, toY(Hpx + 20)), Math.min(hi, toY(-20))];
  if (c.along !== "point") n = Math.max(60, Math.ceil(((hi - lo) * S) / 2));
  if (!(hi > lo)) return out;
  let was = null;
  for (let i = 0; i <= n; i++) {
    e[0] = lo + ((hi - lo) * i) / n;
    const p = [c.X[0](e), c.Y[0](e)];
    const far = was && Math.hypot(p[0] - was[0], p[1] - was[1]) * S > 3 * Hpx;
    if (!Number.isFinite(p[0] + p[1]) || far || !world.kept(c, ...p)) end();
    else line.push(p);
    was = p;
  }
  end();
  return out;
}
/** short pieces put end to end, so that hatches are evenly spaced */
function joined(bits) {
  const key = (p) => `${Math.round(p[0] * S * 4)},${Math.round(p[1] * S * 4)}`,
    ends = new Map();
  for (const b of bits)
    for (const p of b) {
      const k = key(p);
      if (!ends.has(k)) ends.set(k, []);
      ends.get(k).push(b);
    }
  const used = new Set(),
    out = [];
  for (const b of bits) {
    if (used.has(b)) continue;
    used.add(b);
    const line = [...b];
    for (const front of [false, true])
      for (;;) {
        const p = front ? line[0] : line.at(-1),
          n = ends.get(key(p))?.find((q) => !used.has(q));
        if (!n) break;
        used.add(n);
        const o = key(n[0]) === key(p) ? n[1] : n[0];
        if (front) line.unshift(o);
        else line.push(o);
      }
    out.push(line);
  }
  return out;
}
/** on which side of a curve the hatches go: away from the nearest thing. +1: left of its direction */
function backOf(c) {
  if (c.only) return 0;
  world.time();
  let best = null;
  for (const b of world.bodies)
    for (const f of world.feet(c, b.p[0], b.p[1], 30, null)) {
      const dx = b.p[0] - f.p.px,
        dy = b.p[1] - f.p.py,
        d = Math.hypot(dx, dy);
      if (!best || d < best[0]) best = [d, dx, dy, f.p];
    }
  if (!best) return c.F ? 0 : -1;
  const [, dx, dy, p] = best;
  if (c.F) {
    // for F = 0 the side is that of the sign of F
    const e = world.env;
    e[2] = p.px;
    e[3] = p.py;
    return c.F[1](e) * dx + c.F[2](e) * dy > 0 ? -2 : 2;
  }
  return p.sx * dy - p.sy * dx > 0 ? -1 : 1;
}
function drawCurve(c, of = world) {
  const lines = strokes(c, of);
  pen.strokeStyle = colour(c.row);
  pen.lineWidth = c.only ? 1.6 : 2.6;
  pen.lineJoin = "round";
  pen.setLineDash(c.only ? [7, 5] : []);
  for (const l of lines) {
    pen.beginPath();
    l.forEach((p, i) => pen[i ? "lineTo" : "moveTo"](X(p[0]), Y(p[1])));
    pen.stroke();
  }
  pen.setLineDash([]);
  if (c.only || !c.side) return;
  // hatches, as a textbook marks what is solid
  pen.lineWidth = 1;
  pen.beginPath();
  for (const l of lines) {
    let left = 7;
    for (let i = 1; i < l.length; i++) {
      const ax = X(l[i - 1][0]), ay = Y(l[i - 1][1]); // prettier-ignore
      const dx = X(l[i][0]) - ax, dy = Y(l[i][1]) - ay, d = Math.hypot(dx, dy); // prettier-ignore
      if (!d) continue;
      let at = left;
      for (; at < d; at += 13) {
        const px = ax + (dx * at) / d,
          py = ay + (dy * at) / d;
        if (px < -20 || px > W + 20 || py < -20 || py > Hpx + 20) continue;
        // left of the direction of travel, on a sheet whose y runs down
        let nx = dy / d,
          ny = -dx / d;
        if (Math.abs(c.side) === 2) {
          const e = world.env;
          e[2] = toX(px + 2 * nx);
          e[3] = toY(py + 2 * ny);
          if (c.F[0](e) > 0 !== c.side > 0) [nx, ny] = [-nx, -ny];
        } else if (c.side < 0) [nx, ny] = [-nx, -ny];
        pen.moveTo(px, py);
        pen.lineTo(px + 8 * nx - (5 * dx) / d, py + 8 * ny - (5 * dy) / d);
      }
      left = at - d;
    }
  }
  pen.stroke();
}
function arrow(x, y, dx, dy, colour, label) {
  const d = Math.hypot(dx, dy);
  if (d < 3) return;
  const [ux, uy] = [dx / d, dy / d],
    h = Math.min(9, d);
  pen.strokeStyle = pen.fillStyle = colour;
  pen.lineWidth = 1.8;
  pen.beginPath();
  pen.moveTo(x, y);
  pen.lineTo(x + dx - ux * h, y + dy - uy * h);
  pen.stroke();
  pen.beginPath();
  pen.moveTo(x + dx, y + dy);
  pen.lineTo(x + dx - ux * h - uy * 3.6, y + dy - uy * h + ux * 3.6);
  pen.lineTo(x + dx - ux * h + uy * 3.6, y + dy - uy * h - ux * 3.6);
  pen.fill();
  if (!label || d < 14) return;
  pen.font = "italic 13px Georgia, 'Times New Roman', serif";
  pen.fillText(
    label,
    x + dx + ux * 9 + (ux < -0.5 ? -pen.measureText(label).width : 0) + 3,
    y + dy + uy * 9 + 4
  );
}
function drawSpring(b, ink) {
  const s = b.spring,
    [ax, ay, bx, by] = [X(s.x), Y(s.y), X(b.p[0]), Y(b.p[1])];
  const d = Math.hypot(bx - ax, by - ay) || 1,
    [ux, uy] = [(bx - ax) / d, (by - ay) / d],
    // it ends at the side of the thing
    cut = b.ball
      ? b.round * S
      : Math.min(
          b.half[0] / Math.max(1e-9, Math.abs(ux)),
          b.half[1] / Math.max(1e-9, Math.abs(uy))
        ) * S,
    L = Math.max(4, d - cut),
    lead = Math.min(12, L * 0.12);
  pen.strokeStyle = ink;
  pen.lineWidth = 1.8;
  pen.beginPath();
  pen.moveTo(ax, ay);
  const N = 14;
  for (let i = 0; i <= N * 8; i++) {
    const k = i / (N * 8),
      a = k * N * 2 * Math.PI,
      // a looped coil, seen a little from the side
      along = lead + (L - 2 * lead) * k + 0.3 * (L / N) * (1 - Math.cos(a)),
      off = 8 * Math.sin(a);
    pen.lineTo(ax + ux * along - uy * off, ay + uy * along + ux * off);
  }
  pen.lineTo(ax + ux * L, ay + uy * L);
  pen.stroke();
  // the hook, on a wall
  pen.beginPath();
  pen.moveTo(ax - uy * 16, ay + ux * 16);
  pen.lineTo(ax + uy * 16, ay - ux * 16);
  for (let i = -14; i <= 14; i += 7) {
    pen.moveTo(ax - uy * i, ay + ux * i);
    pen.lineTo(ax - uy * i - ux * 7 - uy * 4, ay + ux * i - uy * 7 + ux * 4);
  }
  pen.stroke();
}
function draw() {
  [W, Hpx] = fit(sheet, pen);
  S = Math.min(Hpx, W * 0.8) / (2 * view[2]);
  const css = getComputedStyle(document.documentElement),
    ink = css.getPropertyValue("--ink").trim(),
    quiet = css.getPropertyValue("--quiet").trim(),
    line = css.getPropertyValue("--line").trim(),
    paper = css.getPropertyValue("--paper").trim();
  // the squares of the graph paper, one metre or a round number of them
  const rough = 70 / S,
    ten = 10 ** Math.floor(Math.log10(rough)),
    gap = [1, 2, 5, 10].find((k) => k * ten >= rough) * ten;
  pen.font = "11px system-ui, sans-serif";
  const places = Math.max(0, -Math.floor(Math.log10(gap)));
  for (let k = Math.ceil(toX(0) / gap); k * gap < toX(W); k++) {
    pen.strokeStyle = k ? line : quiet;
    pen.lineWidth = 1;
    pen.beginPath();
    pen.moveTo(X(k * gap), 0);
    pen.lineTo(X(k * gap), Hpx);
    pen.stroke();
    pen.fillStyle = quiet;
    if (k)
      pen.fillText(
        (k * gap).toFixed(places).replace("-", "−"),
        X(k * gap) + 3,
        Math.min(Hpx - 5, Math.max(70, Y(0) + 13))
      );
  }
  for (let k = Math.ceil(toY(Hpx) / gap); k * gap < toY(0); k++) {
    pen.strokeStyle = k ? line : quiet;
    pen.beginPath();
    pen.moveTo(0, Y(k * gap));
    pen.lineTo(W, Y(k * gap));
    pen.stroke();
    pen.fillStyle = quiet;
    if (k)
      pen.fillText(
        (k * gap).toFixed(places).replace("-", "−"),
        Math.min(W - 26, Math.max(4, X(0) + 4)),
        Y(k * gap) - 3
      );
  }
  for (const c of world.curves) drawCurve(c);
  if (trial)
    try {
      for (const c of trial.curves) drawCurve(c, trial);
    } catch {
      // half typed: nothing to draw yet
    }
  if ($("trails").checked)
    for (const [id, l] of trails) {
      const b = world.bodies.find((q) => q.id === id);
      if (!b) continue;
      pen.strokeStyle = quiet;
      pen.lineWidth = 1.2;
      pen.beginPath();
      l.forEach((p, i) => pen[i ? "lineTo" : "moveTo"](X(p[0]), Y(p[1])));
      pen.stroke();
    }
  for (const b of world.bodies) {
    if (b.rail) {
      pen.strokeStyle = quiet;
      pen.lineWidth = 1;
      const y = Y(b.p[1]) + (b.ball ? b.round : b.half[1]) * S + 2;
      pen.beginPath();
      pen.moveTo(0, y);
      pen.lineTo(W, y);
      pen.stroke();
    }
    if (b.spring) drawSpring(b, ink);
  }
  for (const b of world.bodies) {
    pen.save();
    pen.translate(X(b.p[0]), Y(b.p[1]));
    pen.rotate(-b.p[2]);
    pen.lineWidth = b.id === choice ? 3 : 2;
    pen.strokeStyle = b.id === choice ? css.getPropertyValue("--blue") : ink;
    pen.fillStyle = dark() ? "#4b4f57" : "#d4d4d4";
    pen.beginPath();
    if (b.ball) pen.arc(0, 0, b.round * S, 0, 7);
    else
      pen.roundRect(
        -b.half[0] * S,
        -b.half[1] * S,
        2 * b.half[0] * S,
        2 * b.half[1] * S,
        b.round * S
      );
    pen.fill();
    pen.stroke();
    if (b.ball) {
      // a mark that shows it turn
      pen.beginPath();
      pen.moveTo(0, 0);
      pen.lineTo(b.round * S, 0);
      pen.stroke();
    }
    pen.restore();
  }
  if ($("forces").checked) {
    const drives = (b) => b.path[0] || b.path[1] || b.speed[0] || b.speed[1];
    for (const b of world.bodies)
      if (!drives(b))
        for (const [what, x, y] of b.forces ?? [])
          if (!(b.rail && what === "weight"))
            strongest = Math.max(strongest, Math.hypot(x, y));
    const k = 62 / strongest,
      // names stand on the arrows of the chosen thing, or of all while they are few
      named = (b) => (choice ? b?.id === choice : world.bodies.length < 3),
      long = (x, y) => {
        // a blow far above the weights is cut, not drawn across the sheet
        const d = Math.hypot(x, y) * k;
        return d > 170 ? (k * 170) / d : k;
      };
    const C = dark()
      ? {
          weight: "#ffffff",
          spring: "#c4a0f5",
          wind: "#6fd3e0",
          F: "#ff8a7a",
          N: "#7fd6a0",
          f: "#f0bd62",
        }
      : {
          weight: "#1a1a1a",
          spring: "#7b4bb3",
          wind: "#0f7c8a",
          F: "#c0392b",
          N: "#2e7d4f",
          f: "#b9770e",
        };
    const NAME = { weight: "mg", spring: "kx", wind: "wind", F: "F" };
    for (const b of world.bodies)
      for (const [what, x, y] of b.forces ?? []) {
        if (b.rail && what === "weight") continue;
        if (drives(b)) continue;
        const q = long(x, y);
        arrow(
          X(b.p[0]),
          Y(b.p[1]),
          x * q,
          -y * q,
          C[what],
          named(b) && NAME[what]
        );
      }
    for (const c of world.list) {
      const one = (s) => {
        let q = long(c.pn, 0);
        arrow(
          X(c.x),
          Y(c.y),
          s * c.nx * c.pn * q,
          -s * c.ny * c.pn * q,
          C.N,
          named(s > 0 ? c.a : c.b) && "N"
        );
        q = long(c.pt, 0);
        arrow(
          X(c.x),
          Y(c.y),
          -s * c.ny * c.pt * q,
          -s * c.nx * c.pt * q,
          C.f,
          named(s > 0 ? c.a : c.b) && "f"
        );
      };
      one(1);
      if (c.b) one(-1);
    }
  }
  if ($("forces").checked) {
    // what the colours of the arrows mean
    let x = 14;
    pen.font = "12px system-ui, sans-serif";
    const D = dark();
    for (const [c, t] of [
      [D ? "#ffffff" : "#1a1a1a", "weight", scene.things.some((o) => !o.rail)],
      [
        D ? "#7fd6a0" : "#2e7d4f",
        "push N",
        scene.rows.some((o) => o.role === "ground") || scene.things.length > 1,
      ],
      [
        D ? "#f0bd62" : "#b9770e",
        "friction f",
        scene.rows.some((o) => o.role === "ground" && o.mu > 0) ||
          scene.things.length > 1,
      ],
      [D ? "#c4a0f5" : "#7b4bb3", "spring", scene.things.some((o) => o.spring)],
      [
        D ? "#ff8a7a" : "#c0392b",
        "your F",
        scene.rows.some((o) => o.role === "force"),
      ],
      [D ? "#6fd3e0" : "#0f7c8a", "wind", !!world.value("wind")],
    ].filter((l) => l[2])) {
      arrow(x, Hpx - 14, 20, 0, c);
      pen.fillText(t, x + 25, Hpx - 10);
      x += 38 + pen.measureText(t).width;
    }
  }
  const wind = world.value("wind");
  if (wind) {
    pen.globalAlpha = 0.7;
    for (let i = 0; i < 5; i++)
      arrow(
        W * 0.12 + i * W * 0.17,
        84 + (i % 2) * 22,
        wind * 9,
        0,
        dark() ? "#6fd3e0" : "#0f7c8a",
        i ? "" : "wind"
      );
    pen.globalAlpha = 1;
  }
  pen.fillStyle = paper;
  const lost = world.bodies
    .filter(
      (b) => Math.hypot(b.p[0] - base[0], b.p[1] - base[1]) > 12 * base[2]
    )
    .map((b) => b.id);
  $("live").textContent = [
    `t      ${world.t.toFixed(2)} s`,
    `energy ${world.energy().toFixed(4)} J`,
    `g      ${world.value("g").toFixed(2)} m/s²`,
    ...world.quantities.map((q) => `${q.name.padEnd(6)} ${q.value.toFixed(4)}`),
    ...(lost.length ? [`far away: ${lost.join(", ")}`] : []),
    ...(slow ? ["slower than real time"] : []),
    ...(told ? [told] : []),
  ].join("\n");
}
function sample() {
  for (const b of world.bodies) {
    if (!trails.has(b.id)) trails.set(b.id, []);
    const l = trails.get(b.id);
    l.push([b.p[0], b.p[1]]);
    if (l.length > 900) l.shift();
  }
  graph.push({
    t: world.t,
    E: world.energy(),
    by: Object.fromEntries(
      world.bodies.map((b) => [b.id, [b.p[0], b.p[1], b.v[0], b.v[1], b.v[2]]])
    ),
  });
  if (graph.length > 1200) graph.shift();
}
const plot = $("plot"),
  plotPen = plot.getContext("2d");
function drawGraph() {
  const c = plotPen,
    [w, h] = fit(plot, c),
    what = $("plotWhat").value,
    who = $("plotThing").value,
    i = ["x", "y", "v_x", "v_y", "omega"].indexOf(what),
    now = world.t,
    span = 10,
    from = Math.max(0, now - span);
  const pts = graph
    .filter((g) => g.t >= from)
    .map((g) => [g.t, i < 0 ? g.E : g.by[who]?.[i]])
    .filter((p) => Number.isFinite(p[1]));
  const css = getComputedStyle(document.documentElement),
    quiet = css.getPropertyValue("--quiet");
  let lo = Math.min(...pts.map((p) => p[1])),
    hi = Math.max(...pts.map((p) => p[1]));
  if (!pts.length) [lo, hi] = [-1, 1];
  // a line that hardly moves is drawn flat, not magnified until its last digits show
  const least = Math.max(0.2, 0.02 * Math.max(Math.abs(lo), Math.abs(hi)));
  if (hi - lo < least)
    [lo, hi] = [(lo + hi - least) / 2, (lo + hi + least) / 2];
  const px = (t) => 42 + ((t - from) / span) * (w - 52),
    py = (v) => h - 18 - ((v - lo) / (hi - lo)) * (h - 30);
  c.font = "11px system-ui, sans-serif";
  c.fillStyle = c.strokeStyle = quiet;
  c.lineWidth = 1;
  c.beginPath();
  c.moveTo(42, 6);
  c.lineTo(42, h - 18);
  c.lineTo(w - 8, h - 18);
  if (lo < 0 && hi > 0) {
    c.moveTo(42, py(0));
    c.lineTo(w - 8, py(0));
  }
  c.stroke();
  c.fillText(hi.toFixed(2).replace("-", "−"), 2, 15);
  c.fillText(lo.toFixed(2).replace("-", "−"), 2, h - 18);
  for (let t = Math.ceil(from / 2) * 2; t <= from + span; t += 2)
    c.fillText(`${t}`, px(t) - 3, h - 4);
  c.fillText("t, s", w - 26, h - 22);
  c.strokeStyle = css.getPropertyValue("--blue");
  c.lineWidth = 2.4;
  c.lineJoin = "round";
  c.beginPath();
  pts.forEach((p, k) => c[k ? "lineTo" : "moveTo"](px(p[0]), py(p[1])));
  c.stroke();
}
let last = 0;
function go(T) {
  const began = performance.now(),
    went = world.advance(T, () => performance.now() - began > 14);
  sample();
  return went;
}
function frame(now) {
  const dt = Math.min(0.05, (now - last) / 1000);
  last = now;
  if (playing && !grab?.body && dt > 0) {
    const T = dt * +$("speed").value;
    try {
      slow = go(T) < 0.9 * T;
    } catch (e) {
      play(false);
      note(`Stopped: ${e.message}`);
    }
  }
  draw();
  drawGraph();
  window.LabSound?.world(world, playing && !grab?.body, view);
  requestAnimationFrame(frame);
}

// ----------------------------------------------------------------- by the mouse
let grab = null;
const under = (x, y) =>
  [...world.bodies].reverse().find((b) => {
    const dx = x - b.p[0],
      dy = y - b.p[1];
    if (b.ball) return Math.hypot(dx, dy) < b.round + 4 / S;
    const c = Math.cos(b.p[2]),
      s = Math.sin(b.p[2]);
    return (
      Math.abs(c * dx + s * dy) < b.half[0] + 4 / S &&
      Math.abs(c * dy - s * dx) < b.half[1] + 4 / S
    );
  });
sheet.addEventListener("pointerdown", (e) => {
  const b = under(toX(e.offsetX), toY(e.offsetY));
  sheet.setPointerCapture(e.pointerId);
  grab = {
    body: b?.id,
    x: e.offsetX,
    y: e.offsetY,
    view: [...view],
    dx: b ? toX(e.offsetX) - b.p[0] : 0,
    dy: b ? toY(e.offsetY) - b.p[1] : 0,
  };
  choose(b?.id ?? null);
  if (b) $(`thing-${b.id}`)?.scrollIntoView({ block: "nearest" });
});
sheet.addEventListener("pointermove", (e) => {
  if (!grab) {
    sheet.style.cursor = under(toX(e.offsetX), toY(e.offsetY))
      ? "grab"
      : "default";
    return;
  }
  if (!grab.body) {
    view = [
      grab.view[0] - (e.offsetX - grab.x) / S,
      grab.view[1] + (e.offsetY - grab.y) / S,
      grab.view[2],
    ];
    return;
  }
  if (Math.hypot(e.offsetX - grab.x, e.offsetY - grab.y) < 3 && !grab.moved)
    return;
  grab.moved = true;
  const b = world.bodies.find((q) => q.id === grab.body),
    t = scene.things.find((q) => q.id === grab.body);
  b.p[0] = toX(e.offsetX) - grab.dx;
  if (!b.rail) b.p[1] = toY(e.offsetY) - grab.dy;
  b.v = [0, 0, 0];
  world.list = [];
  world.snap(b);
  world.freely(b);
  if (world.t === 0) {
    t.x = +b.p[0].toFixed(3);
    t.y = +b.p[1].toFixed(3);
  }
});
const drop = () => {
  if (grab?.moved && world.t === 0) {
    fillThings();
    restart();
  }
  // it may have been put on the other side of a curve
  if (grab?.moved) for (const c of world.curves) c.side = backOf(c);
  grab = null;
};
sheet.addEventListener("pointerup", drop);
sheet.addEventListener("pointercancel", drop);
sheet.addEventListener(
  "wheel",
  (e) => {
    e.preventDefault();
    const [x, y] = [toX(e.offsetX), toY(e.offsetY)],
      k = Math.exp(e.deltaY * 0.0012),
      r = Math.min(500, Math.max(0.05, view[2] * k)),
      q = r / view[2];
    view = [x + (view[0] - x) * q, y + (view[1] - y) * q, r];
  },
  { passive: false }
);

// ---------------------------------------------------------------------- buttons
$("play").onclick = () => play(!playing);
$("step").onclick = () => {
  play(false);
  go(1 / 60);
};
$("reset").onclick = () => restart();
$("home").onclick = () => (view = [...base]);
$("addRow").onclick = () => {
  const r = { id: `r${nextId++}`, text: "", role: "draw" };
  scene.rows.push(r);
  build(true);
  fillRows();
  $(`card-${r.id}`).edit();
};
$("addBall").onclick = () => newThing("ball");
$("addBox").onclick = () => newThing("box");
addEventListener("keydown", (e) => {
  if (e.target.closest?.("input, select, button, summary")) return;
  if (e.key === " ") {
    e.preventDefault();
    play(!playing);
  }
});
$("measure").onclick = async () => {
  const b = $("measure");
  b.disabled = true;
  b.textContent = "Measuring…";
  const was = playing;
  play(false);
  try {
    const m = await DesmosRead.measure($("calc"));
    window.measured = m;
    const ms = (v) => (v < 0.1 ? v.toFixed(3) : v.toFixed(1));
    const rows = m.rows.map((r) =>
      el(
        "tr",
        {},
        ...[r.how, ms(r.first), ms(r.again), r.off.toExponential(0)].map((t) =>
          el("td", { textContent: t })
        )
      )
    );
    $("measured").replaceChildren(
      el(
        "table",
        {},
        el(
          "tr",
          {},
          ...["", "first, ms", "again, ms", "off by"].map((t) =>
            el("th", { textContent: t })
          )
        ),
        ...rows
      ),
      el("p", {
        textContent:
          "“First” is making the helper, or reading the text. “Again” is one more set of values after a slider moved.",
      })
    );
  } catch (e) {
    $("measured").textContent = e.message;
  }
  b.disabled = false;
  b.textContent = "Measure again";
  play(was);
};
/** the rows of the real Desmos graph below, in the list above, until an example is opened */
function follow(calc) {
  if (!follows || $("measure").disabled) return;
  const seen = calc
    .getExpressions()
    .filter((e) => e.latex && e.type !== "table")
    .map((e) => ({ from: e.id, text: e.latex }));
  let fresh = false;
  scene.rows = scene.rows.filter((r) => {
    const here = !r.from || seen.some((s) => s.from === r.from);
    fresh ||= !here;
    return here;
  });
  for (const s of seen) {
    const r = scene.rows.find((q) => q.from === s.from);
    if (r?.text === s.text) continue;
    if (r) r.text = s.text;
    else {
      const curve = /x|y/.test(s.text);
      scene.rows.push({
        id: `r${nextId++}`,
        ...s,
        role: curve ? "ground" : "draw",
        mu: 0.5,
        e: 0.4,
      });
    }
    fresh = true;
  }
  if (!fresh) return;
  build(true);
  fillRows();
}
$("follow").onclick = async () => {
  try {
    const calc = await DesmosRead.load($("calc"));
    if (!calc.getExpressions().some((e) => e.latex))
      calc.setExpressions([
        { id: "1", latex: "a=2" },
        { id: "2", latex: "y=a\\sin\\left(x\\right)+\\frac{x^{2}}{10}" },
      ]);
    if (!follows) {
      scene.rows = [];
      if (!calc.heard) calc.observeEvent("change", () => follow(calc));
      calc.heard = true;
    }
    follows = true;
    follow(calc);
    $("follow").textContent = "Following it: edit the graph below";
  } catch (e) {
    $("measured").textContent = e.message;
  }
};
const KEY = "mechanics-look"; // the same switch as the builder's
const look = (d, keep) => {
  document.documentElement.classList.toggle("dark", d);
  $("look").textContent = d ? "☀ Light" : "☾ Dark";
  if (keep)
    try {
      localStorage.setItem(KEY, d ? "dark" : "light");
    } catch {
      // for this visit only
    }
  if (scene)
    for (const r of scene.rows) {
      const s = $(`card-${r.id}`)?.querySelector(".show");
      if (s) s.style.color = colour(r.id);
    }
};
$("look").onclick = () => look(!dark(), true);
let kept = null;
try {
  kept = localStorage.getItem(KEY);
} catch {
  // nothing kept
}
look(
  kept ? kept === "dark" : matchMedia("(prefers-color-scheme: dark)").matches
);
$("examples").append(
  ...EXAMPLES.map((x, i) =>
    el("button", {
      textContent: x.name,
      "aria-pressed": "false",
      on: { click: () => open(i) },
    })
  )
);
open(0);
requestAnimationFrame((t) => {
  last = t;
  frame(t);
});
