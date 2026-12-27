/*
 * Circuits on the graph: placing parts, dragging wires, chips, and the tie to
 * the machines (Rafael, 2026-12-21). circuit-core.js does the electricity.
 *
 * Building is meant to need no manual: drag a part in, drag from a pin to a
 * pin, click a switch. Letting go of a wire on another wire joins them, and on
 * empty space leaves a dot to carry on from. A group of parts becomes a chip:
 * its named wires are the chip's pins. Double-click looks inside a running one.
 *
 * Shares the page's globals: calc, calcHost, octx, parts, sys, P, q, w, posOf…
 */
const ckt = {
  comps: [],
  // [[id, pin], [id, pin], where it bends: from 0 to 1, or [steps from the start]]
  wires: [],
  defs: new Map(), // chips by name; every copy of a chip shares one drawing
  path: [], // chips opened, outermost first
  u: 0.25, // metres per grid step
  sun: 1000,
  sel: new Set(),
  selWire: null,
  board: null,
  drops: [],
  next: 1,
  undo: [],
  t: 0,
};
const HIGH = "#d9452b",
  LOW = "#6b7a8a",
  CHARGE = "#d68910";

// ---------------------------------------------------------------- the drawing
/** the sheet being looked at: the graph itself, or the inside of a chip */
const sheet = () =>
  ckt.path.length ? ckt.path[ckt.path.length - 1].chip.props.def : ckt;
const prefix = () => ckt.path.map((p) => p.chip.id + "/").join("");
const places = new WeakMap(); // for large sheets: where in its list each part is
const compBy = (id, s = sheet()) => {
  const L = s.comps;
  if (L.length < 40) return L.find((c) => c.id === id);
  let at = places.get(L);
  if (!at || at.size !== L.length || L[at.get(id)]?.id !== id) {
    at = new Map(L.map((c, i) => [c.id, i]));
    places.set(L, at);
  }
  return L[at.get(id)];
};
/** a part's memory: inside a chip it belongs to that one copy */
const stateOf = (c) => {
  if (!ckt.path.length) return c.S;
  let S = ckt.path[0].chip.S;
  for (const p of ckt.path.slice(1)) S = S?.in?.get(p.chip.id);
  return S?.in?.get(c.id);
};
const TURN = [
  [1, 0],
  [0, 1],
  [-1, 0],
  [0, -1],
];
const turned = (c, [x, y]) => {
  const [a, b] = TURN[(c.r ?? 0) % 4];
  return [a * x - b * y, b * x + a * y];
};
const pinAt = (c, k) => {
  const [x, y] = turned(c, Circuit.pinsOf(c)[k] ?? [0, 0]);
  return [c.x + x * ckt.u, c.y + y * ckt.u];
};
/** which way a wire leaves a pin: 1 sideways, 2 up or down, 0 any */
const pinWay = (c, k) => {
  if (c.type === "label") return 0;
  const [x, y] = Circuit.pinsOf(c)[k];
  const flat =
    c.type === "ground" || (Math.abs(x) < 0.1 && Math.abs(y) > 0.1) ? 2 : 1;
  return (c.r ?? 0) % 2 ? 3 - flat : flat;
};
/** the side a pin looks to, along the way its wire leaves: -1, 1, or 0 for none */
const pinFace = (c, k) =>
  Math.sign(turned(c, Circuit.pinsOf(c)[k])[pinWay(c, k) - 1] ?? 0);
function route(a, b, wa, wb, f = 0.5) {
  const [x0, y0] = a,
    [x1, y1] = b;
  if (Array.isArray(f)) {
    // out by so many steps, along, and back
    if (wa === 2)
      return [a, [x0, y0 + f[0] * ckt.u], [x1, y0 + f[0] * ckt.u], b];
    return [a, [x0 + f[0] * ckt.u, y0], [x0 + f[0] * ckt.u, y1], b];
  }
  if (Math.abs(x0 - x1) < 1e-6 || Math.abs(y0 - y1) < 1e-6) return [a, b];
  wa ||= wb ? 3 - wb : 1;
  wb ||= 3 - wa;
  if (wa === 1 && wb === 1) {
    const x = x0 + (x1 - x0) * f;
    return [a, [x, y0], [x, y1], b];
  }
  if (wa === 2 && wb === 2) {
    const y = y0 + (y1 - y0) * f;
    return [a, [x0, y], [x1, y], b];
  }
  return wa === 1 ? [a, [x1, y0], b] : [a, [x0, y1], b];
}
/** the way of a wire: round what stands there (wiring.js), or straight() */
const wirePath = (W, s = sheet()) => Wiring.way(W, s) ?? straight(W, s);
/** as if nothing were in its way */
const straight = (W, s = sheet()) => {
  const [a, b, f] = W,
    A = compBy(a[0], s),
    B = compBy(b[0], s);
  if (!A || !B) return null;
  const p = pinAt(A, a[1]),
    q = pinAt(B, b[1]),
    wa = pinWay(A, a[1]),
    wb = pinWay(B, b[1]);
  // two pins that look the same way: halfway would be back across one of their own parts
  const face = wa && wa === wb && f === undefined ? pinFace(A, a[1]) : 0;
  return route(
    p,
    q,
    wa,
    wb,
    face && face === pinFace(B, b[1])
      ? +(face * (q[wa - 1] - p[wa - 1]) > 0)
      : f
  );
};
/** half width and height of what is drawn, in grid steps, before turning */
function sizeOf(c) {
  if (c.type === "label") return c.props.pin ? [3, 0.8] : [0.35, 0.35];
  if (c.type === "chip" && Circuit.looksLike(c.props.def))
    return c.props.def.look === "dff" ? [1.4, 1.6] : [1.4, 1];
  if (Optics.has(c)) return opticBox(c);
  if (Frames.has(c)) return Frames.box(c);
  if (Extra.has(c)) return Extra.box(c);
  if (Robots.has(c)) return Robots.box(c);
  if (c.type === "mcu") return [3, 4.2];
  if (c.type === "driver") return [2, 2];
  if (c.type.startsWith("lev")) return LEV_BOX;
  if (Vacuum.has(c)) {
    const G = Vacuum.geo(c);
    return [(G.x1 - G.x0) / 2 / ckt.u, (G.y1 - G.y0) / 2 / ckt.u];
  }
  if (Vacuum.isPart(c)) return Vacuum.box(c);
  if (c.type === "gascyl") return [5, 5.2];
  if (Pumps.has(c)) return Pumps.box(c);
  if (Hydro.has(c)) return hydroBox(c) ?? [1.4, 1];
  if (c.type === "windmill") return [1.6, 5];
  if (c.type === "turbine") return [2, 1.2];
  if (c.type === "gastube") return [1.4, 1.35];
  if (c.type === "tub") return [c.props.w / 2, c.props.h / 2];
  if (c.type === "tap") return [0.8, 0.8];
  if (c.type === "cloud") return [2.7, 1.6];
  if (c.type === "spike") return [0.5, 1.8];
  if (c.type === "dome") return Array(2).fill(c.props.Rs / ckt.u);
  if (c.type === "probe") return [0.6, 0.5];
  if (c.type === "screen")
    return [4.6, Math.max(4, Circuit.pinsOf(c).length / 2)];
  const ys = Circuit.pinsOf(c).map((p) => Math.abs(p[1]));
  if (PC16.size[c.type]) return PC16.size[c.type];
  if (["chip", "rom", "ram"].includes(c.type))
    return [
      c.props.def?.half ?? 2.5,
      Math.max(...ys, 0.5, c.props.def?.tall ?? 0) + 0.7,
    ];
  if (c.type === "hex") return [1.6, 2];
  if (c.type === "relay") return [1.7, 1.5];
  if (c.type === "dff") return [1.4, 1.6];
  return [1.4, 1];
}
const inside = (c, at) => {
  if (c.type === "blob") return Pumps.over(c, at);
  if (Optics.has(c)) return insideOptic(c, at);
  if (Frames.has(c)) return Frames.inside(c, at);
  if (Robots.has(c)) return Robots.inside(c, at);
  if (Vacuum.isPart(c)) return Vacuum.over(c, at);
  if (Vacuum.has(c)) return false; // a space is chosen by a click in it: spaces.js
  const [hx, hy] = sizeOf(c),
    [a, b] = TURN[(c.r ?? 0) % 4],
    dx = (at[0] - c.x) / ckt.u,
    dy = (at[1] - c.y) / ckt.u;
  if (c.props.pin) {
    // its tag lies to one side of the pin
    const out = c.props.pin === "in" ? -dx : dx;
    return out > -0.3 && out < 3.2 && Math.abs(dy) <= hy;
  }
  return Math.abs(a * dx + b * dy) <= hx && Math.abs(a * dy - b * dx) <= hy;
};

// ---------------------------------------------------------------- chips
/** a chip's pins are the named wires on its sheet; "_name" stays inside */
function portsOf(def) {
  const seen = new Map();
  const box = [Infinity, -Infinity];
  for (const c of def.comps) {
    box[0] = Math.min(box[0], c.x);
    box[1] = Math.max(box[1], c.x);
  }
  for (const c of def.comps)
    if (c.type === "label" && c.props.name && c.props.name[0] !== "_") {
      const name = c.props.name;
      if (!seen.has(name) || c.props.pin)
        seen.set(name, {
          name,
          at: [c.id, 0],
          side: c.props.side ?? (c.x < (box[0] + box[1]) / 2 ? -1 : 1),
          y: c.y,
        });
    }
  // a chip can say its order; pins added later come after
  const [left, right] = def.order ?? [[], []],
    rank = (p) => {
      const i = left.indexOf(p.name),
        j = right.indexOf(p.name);
      if (i >= 0) p.side = -1;
      if (j >= 0) p.side = 1;
      return i >= 0 ? i : j >= 0 ? j : 1e3 - p.y;
    };
  return [...seen.values()]
    .map((p) => ({ k: rank(p), ...p }))
    .sort((a, b) => a.k - b.k)
    .map(({ name, at, side }) => ({ name, at, side }));
}
/** after a chip's drawing changed: its pins may have moved on every copy */
function refreshChip(def) {
  const before = Circuit.chipPorts(def).map((p) => p.name);
  def.ports = portsOf(def);
  delete def.shows;
  const after = Circuit.chipPorts(def).map((p) => p.name);
  if (before.join() === after.join()) return;
  const fix = (s) => {
    const mine = new Set(
      s.comps
        .filter((c) => c.type === "chip" && c.props.def === def)
        .map((c) => c.id)
    );
    if (mine.size)
      s.wires = s.wires.filter((W) =>
        [W[0], W[1]].every((e) => {
          if (!mine.has(e[0])) return true;
          e[1] = after.indexOf(before[e[1]]);
          return e[1] >= 0;
        })
      );
  };
  fix(ckt);
  for (const d of ckt.defs.values()) fix(d);
}
const contains = (def, other) =>
  def === other ||
  def.comps.some((c) => c.type === "chip" && contains(c.props.def, other));

/** the chosen parts become one chip, wired in where they were */
function makeChip(name) {
  const s = sheet(),
    mine = s.comps.filter((c) => ckt.sel.has(c.id));
  if (mine.length < 2) return;
  while (!name || ckt.defs.has(name)) name = (name || "Chip") + "′";
  remember();
  const has = (e) => ckt.sel.has(e[0]);
  const def = {
    name,
    comps: mine.map(({ S, ...c }) => c),
    wires: s.wires.filter((W) => has(W[0]) && has(W[1])),
    ports: [],
  };
  // a wire that crossed the edge of the group gets a pin
  const cut = s.wires.filter((W) => has(W[0]) !== has(W[1])),
    asPin = new Map();
  let n = 0;
  for (const W of cut) {
    const [e, far] = has(W[0]) ? [W[0], W[1]] : [W[1], W[0]],
      key = netOf(e) || e.join("."), // one pin a net, however many wires
      c = compBy(e[0], s);
    if (asPin.has(key)) {
      const L = asPin.get(key);
      if (!L.ends.some((o) => same(o, e))) {
        L.ends.push(e);
        def.wires.push([[L.id, 0], e]);
      }
    } else {
      if (c.type === "label" && c.props.name)
        asPin.set(key, { id: c.id, name: c.props.name, ends: [e] });
      else {
        const [x, y] = pinAt(c, e[1]),
          left = pinAt(compBy(far[0], s), far[1])[0] < x ? -1 : 1,
          L = {
            id: "c" + ckt.next++,
            type: "label",
            x: x + left * ckt.u * 2,
            y,
            r: 0,
            props: { name: "p" + ++n, side: left },
          };
        def.comps.push(L);
        def.wires.push([[L.id, 0], e]);
        asPin.set(key, { id: L.id, name: L.props.name, ends: [e] });
      }
    }
  }
  Chips.direct(def);
  for (const a of asPin.values())
    a.name = def.comps.find((c) => c.id === a.id).props.name;
  def.ports = portsOf(def);
  ckt.defs.set(name, def);
  const mid = (k) =>
    snap(
      (Math.min(...mine.map((c) => c[k])) +
        Math.max(...mine.map((c) => c[k]))) /
        2
    );
  s.comps = s.comps.filter((c) => !ckt.sel.has(c.id));
  const chip = {
    id: "c" + ckt.next++,
    type: "chip",
    x: mid("x"),
    y: mid("y"),
    r: 0,
    props: { def },
  };
  s.comps.push(chip);
  const names = Circuit.chipPorts(def).map((p) => p.name);
  s.wires = s.wires.filter((W) => !has(W[0]) && !has(W[1]));
  const done = new Set();
  for (const W of cut) {
    const [e, far] = has(W[0]) ? [W[0], W[1]] : [W[1], W[0]],
      k = names.indexOf(asPin.get(netOf(e) || e.join(".")).name),
      key = k + ">" + far.join(".");
    if (k < 0 || done.has(key)) continue;
    done.add(key);
    s.wires.push([[chip.id, k], far]);
  }
  ckt.sel = new Set([chip.id]);
  rewire();
  chipPalette();
  keepChips();
  renderPanel();
}
/** look inside a chip while it runs, and come back out: chips.js moves the view */
let openChip, closeChip;
function circuitBox(s = sheet()) {
  let b = [Infinity, -Infinity, Infinity, -Infinity];
  for (const c of s.comps) {
    const [hx, hy] = sizeOf(c),
      r = Math.max(hx, hy) * ckt.u;
    b = [
      Math.min(b[0], c.x - r),
      Math.max(b[1], c.x + r),
      Math.min(b[2], c.y - r),
      Math.max(b[3], c.y + r),
    ];
  }
  return b;
}
function fitCircuit() {
  const b = circuitBox();
  if (!Number.isFinite(b[0])) return;
  const pad = Math.max(0.5, (b[1] - b[0]) * 0.06);
  // clear of the buttons above and the words below
  const tall = Math.max(pad, (b[3] - b[2]) * 0.13);
  fitBounds([b[0] - pad, b[1] + pad, b[2] - tall, b[3] + tall]);
}

// ---------------------------------------------------------------- saving
/** the whole circuit as text; each chip's drawing once */
function pack(s = ckt) {
  const lean = (d) => ({
    comps: d.comps.map(
      ({ S, n, ins, vin, nin, nout, dev, scope, wet, ...c }) => ({
        ...c,
        closed: S?.closed || undefined,
        props: c.type === "chip" ? { def: c.props.def.name } : { ...c.props },
      })
    ),
    wires: d.wires,
  });
  return JSON.stringify({
    ...lean(s),
    defs: [...ckt.defs.values()].map((d) =>
      // a chip from a kit that nobody has changed is made again when it is needed
      d.kit
        ? { name: d.name, kit: d.kit }
        : {
            name: d.name,
            ports: d.ports,
            order: d.order,
            look: d.look,
            fast: d.fast,
            view: d.view,
            at: d.at,
            half: d.half,
            tall: d.tall,
            says: d.says,
            ...lean(d),
          }
    ),
  });
}
function unpack(text, onlyChips = false) {
  const o = JSON.parse(text);
  // each drawing keeps its identity, so opened chips stay open after an undo
  if (o.defs.some((d) => d.kit && !ckt.defs.get(d.name)?.kit)) PC16.kit();
  o.defs = o.defs.filter((d) => !d.kit);
  for (const d of o.defs) {
    const def = ckt.defs.get(d.name) ?? {};
    Object.assign(def, { look: undefined, fast: undefined, kit: undefined }, d);
    ckt.defs.set(d.name, def);
  }
  const link = (s) => {
    for (const c of s.comps) {
      Circuit.modern(c);
      Range.tidy(Circuit.PARTS[c.type]?.props, c.props);
      if (c.type === "chip") c.props = { def: ckt.defs.get(c.props.def) };
      const m = /^c(\d+)$/.exec(c.id);
      if (m) ckt.next = Math.max(ckt.next, +m[1] + 1);
    }
  };
  for (const d of o.defs) link(d);
  if (onlyChips) return;
  link(o);
  const was = new Map(ckt.comps.map((c) => [c.id, c]));
  for (const c of o.comps) {
    const old = was.get(c.id);
    if (old?.type === c.type) c.S = old.S;
    if (c.closed && !c.S) c.S = { ...Circuit.fresh(c), closed: true };
  }
  ckt.comps = o.comps;
  ckt.wires = o.wires;
}
function remember() {
  // a chip from a kit that is changed is one's own from then on
  const def = ckt.path.at(-1)?.chip.props.def;
  if (def?.kit) def.kit = def.ways = undefined;
  // one changed by hand is no longer what its description says
  if (def?.says) def.says = undefined;
  ckt.undo.push(pack());
  if (ckt.undo.length > 40) ckt.undo.shift();
}
function undoCircuit() {
  const last = ckt.undo.pop();
  if (!last) return;
  unpack(last);
  ckt.path = [];
  ckt.sel.clear();
  rewire();
  if (!playing) Frames.reset();
  chipPalette();
  renderPanel();
}
/** your own chips are there next time */
function keepChips() {
  try {
    localStorage.setItem("mech-chips", pack({ comps: [], wires: [] }));
  } catch {
    // private window: they last as long as the page
  }
}

// ---------------------------------------------------------------- running
function rewire() {
  const old = ckt.board;
  const live = ckt.comps.filter(
    (c) =>
      c.type !== "tap" && c.type !== "tub" && !Optics.loose(c) && !Hydro.only(c)
  );
  const every = new Set(ckt.comps.map((c) => c.id)),
    ids = new Set(live.map((c) => c.id));
  ckt.wires = ckt.wires.filter((W) => every.has(W[0][0]) && every.has(W[1][0]));
  Hydro.wire();
  Tunnel.sweep();
  const wet = soak(), // what a liquid joins
    hands = window.Chips?.hands() ?? { comps: [], wires: [] };
  circuitEnv.open = new Set(
    ckt.path.map((_, i, all) =>
      all
        .slice(0, i + 1)
        .map((p) => p.chip.id)
        .join("/")
    )
  );
  ckt.board = live.length
    ? new Circuit.Board(
        [...live, ...wet.comps, ...hands.comps],
        [
          ...ckt.wires.filter(
            (W) =>
              ids.has(W[0][0]) && ids.has(W[1][0]) && !Hydro.net.hoses.has(W)
          ),
          ...wet.wires,
          ...hands.wires,
        ],
        circuitEnv
      )
    : null;
  if (ckt.board) {
    ckt.board.t = old?.t ?? 0;
    ckt.board.meters = true;
    ckt.board.W = old?.W;
    ckt.at = new Map(ckt.board.comps.map((c) => [c.id, c]));
    ckt.machines = ckt.comps.filter((c) => Circuit.SPINS.has(c.type));
    ckt.spikes = ckt.board.comps.filter((c) => c.type === "spike");
    // a motor in a chip turns its own flywheel; nothing outside can hold it
    ckt.hidden = ckt.board.comps.filter(
      (c) => c.scope && Circuit.SPINS.has(c.type)
    );
  } else ckt.machines = ckt.spikes = ckt.hidden = [];
  ckt.levels = ckt.comps.filter(usesLevels);
  if (ckt.levels.length) window.levelSB?.(true);
  ckt.trees = ckt.sources = null;
  linkMachines();
  sights = new Map();
  CircuitNotes.rewired();
  Frames.wire();
}
const circuitEnv = {
  get sun() {
    return ckt.sun;
  },
  /** sunlight comes from above, where no roof is in the way */
  sunOn(c) {
    if (!ckt.sun || c.scope || c.x === undefined) return ckt.sun;
    return seenFrom(c).sky ? ckt.sun : 0;
  },
  /** light from the lamps, LEDs, flames and gas tubes around, falling off as 1/r² */
  light(c) {
    if (c.scope || c.x === undefined) return 0;
    let I = 0;
    for (const [o, share] of seenFrom(c).list) I += shineOf(o) * share;
    return I;
  },
  touched(c) {
    for (const p of parts)
      if (isBody(p) || isBob(p) || p.type === "ball") {
        const at = posOf(p.id);
        if (at && Math.hypot(at[0] - c.x, at[1] - c.y) < c.props.reach + 0.2)
          return true;
      } else if (p.type === "pulley")
        for (const slot of ["a", "b"]) {
          const at = posOf(`${p.id}:${slot}`);
          if (at && Math.hypot(at[0] - c.x, at[1] - c.y) < c.props.reach + 0.2)
            return true;
        }
    return Robots.near(c.x, c.y, c.props.reach);
  },
};
/**
 * What each part sees: the lights that nothing hides, and the sky. It is asked many times in a
 * step and things move little in one picture, so it is looked at once a picture.
 */
let sights = new Map();
function seenFrom(c) {
  const had = c.id && sights.get(c.id);
  if (had && had.x === c.x && had.y === c.y) return had;
  const list = [];
  for (const o of ckt.comps) {
    if (!SHINES.has(o.type) || o.id === c.id) continue;
    if (Rays.shaded(o.x, o.y, c.x, c.y, o, c)) continue;
    const d = Math.max(0.1, Math.hypot(o.x - c.x, o.y - c.y));
    list.push([o, 1 / (4 * Math.PI * d * d)]);
  }
  const now = {
    x: c.x,
    y: c.y,
    list,
    sky: !Rays.shaded(c.x, c.y, c.x, c.y + 50, c),
  };
  if (c.id) sights.set(c.id, now);
  return now;
}
const SHINES = new Set(["lamp", "led", "burner", "gastube"]);
/** what a part sends out all round, also what lenses are not asked about */
function shineOf(c) {
  if (c.type === "burner")
    // a fifth of a flame leaves as light, from soot at 1800 K: 6.6 % of it is short enough
    return c.S && !c.S.out ? 0.2 * 0.066 * c.props.P * (c.S.past ?? 1) : 0;
  if (c.type === "gastube")
    return c.S
      ? tubeLines(c).reduce(
          (s, [lam, n]) =>
            s + (lam > 380e-9 && lam < 1100e-9 ? (n * 1.98645e-25) / lam : 0),
          0
        )
      : 0;
  return lightOf(c);
}
/** watts of light that silicon can use */
function lightOf(c) {
  if (!c.S) return 0;
  if (c.type === "lamp") return 0.25 * (c.S.glow ?? 0);
  if (c.type === "led")
    return Math.max(0, (c.S.ij ?? 0) * (1239.84 / c.props.nm)) * 0.3;
  return 0;
}
/** what a motor can turn: anything in the machines that rotates or rolls */
function shafts() {
  if (!sys) return Frames.cranks();
  const out = [];
  sys.coords.forEach((k, i) => {
    const p = byId(k.part);
    if (!p) return;
    const nr = sys.number.get(p.id),
      name = `${E.PARTS[p.type].name}${nr ? " " + nr : ""}`;
    const add = (what, per) =>
      out.push({ key: `${k.part}:${k.slot}`, i, per, name: what });
    if (k.slot === "x" && p.props.rw) add(`${name}: wheels`, 1 / p.props.rw);
    else if (k.slot === "phi" && p.props.Rb && p.props.rw)
      add(`${name}: wheels`, p.props.Rb / p.props.rw);
    else if (k.slot === "s" && p.type === "pulley")
      add(`${name}: wheel`, 1 / p.props.R);
    // its rope is slack: the same wheel, now with an angle of its own
    else if (k.slot === "turn" && p.type === "pulley")
      out.push({ key: `${k.part}:s`, i, per: 1, name: `${name}: wheel` });
    else if (k.slot === "th" && isBob(p)) add(`${name}: pivot`, 1);
    else if (k.slot === "psi" && p.type === "gears")
      add(`${name}: big gear`, 1);
    else if (k.slot === "al") add(`${name}: rotor`, 1);
  });
  return [...out.filter((s) => Number.isFinite(s.per)), ...Frames.cranks()];
}
/** each linked motor's rotor and bearing join the equations of what it turns */
function linkMachines() {
  if (!P?.ext) return;
  ckt.linked = P;
  const x = P.ext,
    energy = () => (N?.n ? N.E(q, w, w, N.p) : 0),
    before = energy();
  x.f.fill(0);
  x.m.fill(0);
  x.b.fill(0);
  ckt.tied = false;
  const all = shafts();
  for (const c of ckt.machines ?? []) {
    const s = c.type === "motor" && all.find((k) => k.key === c.link);
    c.turns = !!s && s.i === undefined; // a crank, which is stepped with the bars
    c.at = s && !c.turns ? { i: s.i, n: (c.props.ratio || 1) * s.per } : null;
    if (!c.at) continue;
    ckt.tied = true;
    x.m[s.i] += Circuit.inertia(c) * c.at.n ** 2;
    x.b[s.i] += c.props.b * c.at.n ** 2;
  }
  x.on = ckt.tied;
  Win += energy() - before; // a shaft joined while it turns brings its flywheel up to speed
}
/** one step of the electricity, just before the machines take the same step */
function stepCircuit(h) {
  const B = ckt.board;
  if (!B) return;
  if (ckt.linked !== P) linkMachines(); // the machines were rebuilt
  for (const c of ckt.machines) {
    if (c.at) c.S.om = c.at.n * w[c.at.i];
    if (c.at || c.turns) c.S.own = undefined;
    else {
      // its own flywheel, turned by the solver together with its current
      if (c.type === "windmill") c.S.load = Blades.drive(c);
      const own = (c.S.own ??= {});
      own.J = Circuit.inertia(c);
      own.T = c.S.load ?? 0; // a pump's water pushes back
    }
  }
  for (const c of ckt.hidden) c.S.own ??= { J: Circuit.inertia(c), T: 0 };
  stepLevels(h);
  Robots.chips(h);
  if (ckt.spikes.length) feedRods(h);
  B.room = 0.2 / speed;
  const felt = CoilFields.pull(); // magnets that move past coils, charges by a dome
  B.step(h);
  CircuitNotes.step(h);
  Frames.withMotors(h);
  P.ext.on = ckt.tied || !!felt;
  if (P.ext.on) P.ext.f.fill(0);
  CoilFields.push(felt);
  for (const c of ckt.machines) {
    const S = c.S,
      p = c.props,
      M = p.K * (S.bar ?? 0);
    if (c.at) P.ext.f[c.at.i] += c.at.n * M;
    S.ang = (S.ang ?? 0) + S.om * h;
  }
}
/** water: taps let it fall, wheels take its swing around the axle */
function stepTaps(dt) {
  sights = new Map();
  if (ckt.board) stepRods(dt);
  driveAtoms();
  stepLightning(dt);
  Mutual.step(dt);
  stepLevitation(dt);
  Vacuum.step(dt);
  Pumps.step(dt);
  Phases.step(dt);
  stepGas(dt);
  if (!Frames.net.motors) Frames.step(dt);
  Extra.step(dt);
  Robots.step(dt);
  Locking.step(dt);
  Links.step(dt);
  if (Hydro.net.comps?.length) {
    const n = Math.max(1, Math.ceil(dt / 0.004));
    for (let i = 0; i < n; i++) Hydro.step(dt / n);
    Hydro.catches(dt);
  }
  for (const c of ckt.comps)
    if (c.type === "tap" && c.props.flow > 0) {
      c.owe = (c.owe ?? 0) + dt * 90;
      while (c.owe > 1) {
        c.owe--;
        ckt.drops.push({
          x: c.x + (Math.random() - 0.5) * 0.12,
          y: c.y - 0.7 * ckt.u,
          vx: 0,
          vy: -0.5,
          kg: c.props.flow / 90,
          of: c.props.liquid ?? "tap",
          age: 0,
        });
      }
    }
  ckt.dt = dt;
  stepLiquids(dt);
  const floor = view[2] - 1,
    ground = parts.find((p) => p.type === "ground")?.props.y ?? -Infinity;
  for (const d of ckt.drops) {
    if (d.y <= ground && d.vy <= 0 && d.y > ground - 0.5) {
      // it has landed: it runs along the ground, slower and slower
      d.vx *= Math.exp(-2 * dt);
      d.x += d.vx * dt;
      d.vy = 0;
      d.y = ground;
      d.age += dt;
      continue;
    }
    const above = d.y > ground;
    d.vy -= g * dt;
    d.x += d.vx * dt;
    d.y += d.vy * dt;
    if (above && d.y < ground) d.y = ground;
    d.age += dt;
  }
  if (ckt.drops.length)
    ckt.drops = ckt.drops.filter((d) => d.y > floor && d.age < 8);
  const wheels = (ckt.machines ?? []).filter((c) => c.type === "turbine");
  if (!wheels.length) return;
  for (const c of wheels) {
    hitWheel(c, ckt.drops);
    for (const p of parts) if (p.water) hitWheel(c, p.water.drops);
  }
}
function hitWheel(c, drops) {
  const R = c.props.Rt,
    S = c.S;
  for (const d of drops) {
    if (d.hit === c.id) continue;
    const rx = d.x - c.x,
      ry = d.y - c.y,
      r = Math.hypot(rx, ry);
    if (r > R || r < R * 0.3) continue;
    d.hit = c.id;
    // the bucket catches the drop: both end with the same speed round the axle
    const tx = -ry / r,
      ty = rx / r,
      vt = d.vx * tx + d.vy * ty,
      I = d.kg * r * r,
      J = Circuit.inertia(c),
      om = (J * S.om + I * (vt / r)) / (J + I);
    S.om = om;
    d.vx += (om * r - vt) * tx;
    d.vy += (om * r - vt) * ty;
  }
}
/** back to the start: charge, heat and memory gone, switches as they are */
function resetCircuit() {
  for (const c of ckt.comps) {
    const closed = c.S?.closed;
    delete c.S;
    if (closed) c.S = { ...Circuit.fresh(c), closed };
    delete c.wet;
  }
  ckt.drops = [];
  Frames.reset();
  resetLevitation();
  Vacuum.reset();
  Phases.reset();
  Locking.reset();
  if (ckt.board) ckt.board.t = 0;
  if (ckt.board) ckt.board.W = undefined;
  rewire();
}
function clearCircuit() {
  Object.assign(ckt, {
    comps: [],
    wires: [],
    path: [],
    drops: [],
    selWire: null,
    undo: [],
    board: null,
    sun: 1000,
  });
  Phases.reset();
  show = null;
  ckt.bolt = null;
  ckt.sel.clear();
  document.getElementById("hint").style.display = "";
  rewire();
  syncSun();
}
const syncSun = () => {
  const el = document.getElementById("sun");
  if (el) el.value = ckt.sun;
};

// ---------------------------------------------------------------- editing
const snap = (x) => (Math.round((2 * x) / ckt.u) * ckt.u) / 2;
function addComp(type, x, y, props = {}, extra = {}) {
  const def = Circuit.PARTS[type].props;
  const c = {
    id: "c" + ckt.next++,
    type,
    x,
    y,
    r: 0,
    props: {
      ...Object.fromEntries(Object.entries(def).map(([k, v]) => [k, v.def])),
      ...props,
    },
    ...extra,
  };
  sheet().comps.push(c);
  return c;
}
/** a wire between two pins given as [part, pin number or name] */
function addWire(a, b, f) {
  const end = ([c, k]) => {
    const i = typeof k === "string" ? Circuit.namesOf(c).indexOf(k) : k;
    if (!(i >= 0)) throw Error(`no pin ${k} on ${c.type}`);
    return [c.id, i];
  };
  sheet().wires.push(f === undefined ? [end(a), end(b)] : [end(a), end(b), f]);
}
function placeCircuit(type, m, dropped) {
  if (type.startsWith("bm:")) return Vacuum.put(type.slice(3), m);
  remember();
  let c;
  const raw = m;
  m = { x: snap(m.x), y: snap(m.y) };
  if (type.startsWith("pin:")) c = Chips.addPin(type.slice(4), m);
  else if (type.startsWith("chip:")) {
    const def = ckt.defs.get(type.slice(5));
    if (!def) return;
    if (ckt.path.some((p) => contains(def, p.chip.props.def))) {
      toast("A chip cannot hold itself.");
      return;
    }
    c = addComp("chip", m.x, m.y, { def });
  } else {
    if (Robots.has({ type }) && ckt.path.length) {
      toast("Robots do not fit in a chip: go back to the main sheet first.");
      return;
    }
    if (type === "wallbox") {
      // four walls, each a piece of its own
      const four = Spaces.box(m.x, m.y, 24 * ckt.u, 16 * ckt.u);
      ckt.sel = new Set(four.map((w) => w.id));
      ckt.selWire = null;
      selected = null;
      editedCircuit();
      renderPanel();
      return;
    }
    c = Frames.has({ type })
      ? Frames.put(type, m)
      : Robots.has({ type })
        ? Robots.put(type, raw)
        : addComp(type, m.x, m.y);
    if (type === "label") c.props.name = "";
    if (c.type === "chip" && !playing) syncPlay();
  }
  ckt.sel = new Set(
    type in Robots.KITS ? Robots.matesOf(c).map((o) => o.id) : [c.id]
  );
  ckt.selWire = null;
  selected = null;
  if (dropped) CircuitNotes.insert(c); // let go on a wire: into the wire
  editedCircuit();
  renderPanel();
}
/** one end for water and the other for current? */
const mixed = (a, b) => {
  const kind = ([id, k]) => {
    const c = compBy(id);
    return !c || c.type === "label" ? null : Hydro.waterPin(c, k);
  };
  const [p, q] = [kind(a), kind(b)];
  return p !== null && q !== null && p !== q;
};
const toPx = (x, y) => {
  const p = calc.mathToPixels({ x, y });
  return [p.x, p.y];
};
const evPx = (e) => {
  const r = calcHost.getBoundingClientRect();
  return [e.clientX - r.left, e.clientY - r.top];
};
function pinNear(e, max = 10) {
  const [X, Y] = evPx(e);
  let best = null,
    bd = max;
  for (const c of sheet().comps)
    Circuit.pinsOf(c).forEach((_, k) => {
      const [x, y] = toPx(...pinAt(c, k)),
        d = Math.hypot(x - X, y - Y);
      if (d < bd) [bd, best] = [d, [c.id, k]];
    });
  return best;
}
function wireNear(e, max = 6) {
  const [X, Y] = evPx(e);
  for (const W of sheet().wires) {
    const path = wirePath(W);
    if (!path) continue;
    for (let i = 1; i < path.length; i++) {
      const [ax, ay] = toPx(...path[i - 1]),
        [bx, by] = toPx(...path[i]),
        L = (bx - ax) ** 2 + (by - ay) ** 2 || 1,
        s = Math.max(
          0,
          Math.min(1, ((X - ax) * (bx - ax) + (Y - ay) * (by - ay)) / L)
        );
      if (Math.hypot(ax + s * (bx - ax) - X, ay + s * (by - ay) - Y) < max)
        return W;
    }
  }
  return null;
}
/** a dot in the middle of a wire, so another can join it there */
function splitWire(W, m) {
  const s = sheet(),
    J = addComp("label", snap(m.x), snap(m.y), { name: "" });
  s.wires.splice(s.wires.indexOf(W), 1);
  s.wires.push([W[0], [J.id, 0]], [[J.id, 0], W[1]]);
  return [J.id, 0];
}
function same(a, b) {
  return a[0] === b[0] && a[1] === b[1];
}
/** pins D0, D1, D2… of one side are one group, wired together with Shift */
function groupOf([id, k]) {
  const c = compBy(id),
    names = Circuit.namesOf(c),
    m = /^(.*?)(\d+)$/.exec(names[k] ?? "");
  if (!m) return [[id, k]];
  const out = [];
  for (let i = +m[2]; ; i++) {
    const j = names.indexOf(m[1] + i);
    if (j < 0) break;
    out.push([id, j]);
  }
  return out;
}
let cdrag = null;
/** the side of a named point where its word stands: the one it is turned to, or else one with no wire on it */
function freeSide(c) {
  const s = sheet(),
    own = TURN[(c.r ?? 0) % 4];
  if (s.wires.length > 400) return own;
  const taken = [];
  for (const W of s.wires) {
    const end = W[0][0] === c.id ? 0 : W[1][0] === c.id ? 1 : -1,
      way = end < 0 ? null : wirePath(W, s);
    if (!way || way.length < 2) continue;
    const [p, q] = end ? [way.at(-1), way.at(-2)] : way,
      dx = q[0] - p[0],
      dy = q[1] - p[1];
    taken.push(Math.abs(dx) > Math.abs(dy) ? [Math.sign(dx), 0] : [0, Math.sign(dy)]); // prettier-ignore
  }
  const [x, y] = own;
  return (
    [own, [-x, -y], [-y, x], [y, -x]].find(
      ([a, b]) => !taken.some((t) => t[0] === a && t[1] === b)
    ) ?? own
  );
}
/** things are put into these, and are chosen before them */
const HOLLOW = new Set(["tub", "wtank", "tunnel", "blob"]);
/** of a source and the field it stands in, the source */
function smallest(l) {
  const wide = (c) => {
      const [a, b] = Vacuum.box(c);
      return a * b;
    },
    mine = l.filter(Vacuum.isPart).sort((a, b) => wide(a) - wide(b));
  // other parts that stand in a field are taken before the field
  return l.some((c) => !HOLLOW.has(c.type) && !Vacuum.isPart(c))
    ? null
    : mine[0];
}
/** which of several parts under the pointer is meant: joints lie on their bars, and bars over what is wide */
const meantOf = (l, first) =>
  first ??
  l.find((c) => c.type === "joint") ??
  smallest(l) ??
  l.find(
    (c) =>
      !["jelly", "slope", "wall", "bm"].includes(c.type) && !HOLLOW.has(c.type)
  ) ??
  l.find((c) => c.type === "wall") ??
  l.find((c) => c.type === "bm") ??
  l.find((c) => HOLLOW.has(c.type)) ??
  l[0];
function circuitDown(e) {
  if (e.button || ropeDraft) return false;
  if (show) stopShow();
  const s = sheet();
  const boxing = e.shiftKey || Many.on;
  if (!s.comps.length && !boxing) return false;
  const m = toMath(e);
  const take = (d) => {
    e.stopPropagation();
    e.preventDefault();
    cdrag = { x: e.clientX, y: e.clientY, m0: m, moved: false, ...d };
    calcHost.setPointerCapture(e.pointerId);
    return true;
  };
  // a chosen bar of a robot is pulled by its ends
  if (ckt.sel.size === 1) {
    const c = compBy([...ckt.sel][0]),
      end = c && Robots.endAt(c, m);
    if (end) return take({ kind: "end", c, end });
  }
  const handle = Vacuum.grab(m);
  if (handle) return take(handle);
  const root = Frames.grabPlus(e);
  if (root) return take({ kind: "bar", root });
  const pin = pinNear(e);
  const joint = pin && compBy(pin[0]).type === "label";
  if (pin && !(joint && e.altKey))
    return take({ kind: "wire", from: pin, shift: e.shiftKey });
  const at = [m.x, m.y],
    under = Robots.touched(
      [...s.comps].reverse().filter((c) => inside(c, at)),
      at
    );
  const c = meantOf(under, Robots.topmost(under));
  // a ball in a tub is taken, and not the tub
  if (c && !(HOLLOW.has(c.type) && !ckt.path.length && hit(e))) {
    if (c.type === "button" && stateOf(c)) press(c, true);
    if (!e.altKey && !e.shiftKey && PC16.touch(c, m))
      return take({ kind: "tap", c });
    if (grabLev(c, m)) return take({ kind: "lev", c });
    if (grabGas(c, m)) return take({ kind: "gas", c });
    if (grabOptic(c, m)) return take({ kind: "aim", c });
    return take({ kind: "part", c, shift: e.shiftKey });
  }
  const W = wireNear(e);
  if (W) return take({ kind: "branch", W });
  // a machine under the pointer is chosen or moved, not boxed
  if (boxing && (ckt.path.length || !hit(e)))
    return take({ kind: "box", more: e.shiftKey });
  // a machine that was pressed may be one of those chosen, and takes these along
  if ((ckt.sel.size || ckt.selWire) && (ckt.path.length || !hit(e))) {
    ckt.sel.clear();
    ckt.selWire = null;
    renderPanel();
  }
  // inside a chip nothing behind it can be grabbed, only the paper moved
  return false;
}
function press(c, on) {
  const S = stateOf(c);
  S.closed = on;
  ckt.board?.changed();
}
function circuitMove(e) {
  if (!cdrag) return false;
  e.stopPropagation();
  const d = cdrag,
    m = toMath(e);
  if (!d.moved && Math.hypot(e.clientX - d.x, e.clientY - d.y) < 4) return true;
  if (!d.moved) {
    d.moved = true;
    // several at once while time runs: they are pulled, and all else answers (live-drag.js)
    const some =
      ckt.sel.size + Many.machines().length > 1 && ckt.sel.has(d.c?.id);
    if (
      d.kind === "part" &&
      playing &&
      !e.altKey &&
      some &&
      !d.c.lock &&
      !sheet().comps.some((c) => ckt.sel.has(c.id) && Robots.isPiece(c)) &&
      LiveDrag.start(Many.machines()[0] ?? null, d.m0)
    )
      d.kind = "all";
    if (
      d.kind === "part" &&
      Frames.has(d.c) &&
      playing &&
      !e.altKey &&
      ckt.sel.size < 2 &&
      Frames.grab(d.c, m)
    )
      d.kind = "pull";
    if (
      d.kind === "part" &&
      playing &&
      !e.altKey &&
      (ckt.sel.size < 2 || Robots.isPiece(d.c)) &&
      Robots.grab(d.c, m)
    )
      d.kind = "bot";
    if (d.kind === "part" && d.c.lock) {
      d.kind = "still";
      toast("It is locked in its place. L unlocks it.");
    }
    if (d.kind === "part") {
      if (d.c.type === "button") press(d.c, false); // it is moved, not pressed
      remember();
      // a robot moves as a whole; a piece that was chosen first moves alone
      if (!ckt.sel.has(d.c.id)) {
        Many.choose([]);
        ckt.sel = new Set(
          Robots.isPiece(d.c) ? Robots.matesOf(d.c).map((c) => c.id) : [d.c.id]
        );
      }
      // machines chosen with it come along
      if (Many.machines().length) d.with = Move.start(d.m0);
      for (const c of sheet().comps) if (ckt.sel.has(c.id)) Robots.lift(c);
      d.at = Frames.withEnds(sheet().comps.filter((c) => ckt.sel.has(c.id)))
        .filter((c) => !c.lock)
        .map((c) => [c, c.x, c.y]);
    }
    if (d.kind === "end") {
      remember();
      Robots.lift(d.c);
    }
    if (d.kind === "branch") {
      remember();
      d.from = splitWire(d.W, d.m0);
      d.kind = "wire";
      rewire();
    }
  }
  d.m = m;
  if (d.kind === "tap" || d.kind === "still") return true;
  if (d.kind === "lev") return moveLev(d.c, m);
  if (d.kind === "vac") return Vacuum.pull(d, m);
  if (d.kind === "gas") return moveGas(d.c, m);
  if (d.kind === "all") return LiveDrag.to(m), true;
  if (d.kind === "pull") return Frames.pull(m), true;
  if (d.kind === "bot") return Robots.pull(m), true;
  if (d.kind === "aim") return moveOptic(d.c, m, e.shiftKey);
  if (d.kind === "end") return Robots.stretch(d, m), true;
  // machines first: when the ground stops them, all stop
  if (
    d.with &&
    !Move.slide({
      x: d.m0.x + snap(m.x - d.m0.x),
      y: d.m0.y + snap(m.y - d.m0.y),
    })
  )
    return true;
  if (d.at) {
    // several keep their places to each other, also those that are off the grid: one step for all
    const by =
      d.at.every(([c]) => Robots.isPiece(c) || Vacuum.isPart(c)) && !d.with
        ? Robots.fine
        : d.at.length > 1 || d.with
          ? snap
          : null;
    for (const [c, x, y] of d.at) {
      const [dx, dy] = [m.x - d.m0.x, m.y - d.m0.y];
      c.x = by ? +(x + by(dx)).toFixed(6) : snap(x + dx);
      c.y = by ? +(y + by(dy)).toFixed(6) : snap(y + dy);
    }
  }
  d.onto = d.at?.length === 1 && !d.with ? CircuitNotes.onto(d.at[0][0]) : null;
  if (d.at?.some(([c]) => Frames.has(c)))
    Frames.wire(d.at.some(([c]) => !Frames.deck(c)));
  if (d.kind === "wire") d.over = pinNear(e, 14);
  return true;
}
function circuitUp(e) {
  if (!cdrag) return false;
  e.stopPropagation();
  const d = cdrag,
    s = sheet();
  cdrag = null;
  if (d.kind === "lev") dropLev(d.c);
  if (d.kind === "gas") gasState(d.c).hand = undefined;
  if (d.kind === "all") return LiveDrag.end(), renderPanel(), true;
  if (d.kind === "pull") return Frames.letGo(), true;
  if (d.kind === "bot") return Robots.letGo(), true;
  if (d.kind === "part" && d.c.type === "button") press(d.c, false);
  if (d.kind === "tap" || d.kind === "still") return true;
  if (!d.moved) {
    const c = d.kind === "wire" ? compBy(d.from[0]) : d.c;
    if (!e.shiftKey) Many.choose([]);
    ckt.selWire = d.W ?? null;
    if (d.kind === "box") {
      if (!e.shiftKey) ckt.sel.clear();
    } else if (c && e.shiftKey)
      ckt.sel.has(c.id) ? ckt.sel.delete(c.id) : ckt.sel.add(c.id);
    else ckt.sel = new Set(c ? [c.id] : []);
    // a second click soon after opens a chip; the first already chose it
    if (
      c?.type === "chip" &&
      ckt.last?.id === c.id &&
      e.timeStamp - ckt.last.t < 400
    ) {
      ckt.last = null;
      openChip(c);
      return true;
    }
    ckt.last = c && { id: c.id, t: e.timeStamp };
    if (c?.props.pin === "in") Chips.toggle(c);
    if (c?.type === "switch" && stateOf(c)) press(c, !stateOf(c).closed);
    if (c?.type === "valve") {
      remember();
      [c.props.open, c.props.was] =
        c.props.open > 0 ? [0, c.props.open] : [c.props.was ?? 100, 0];
    }
    renderPanel();
    return true;
  }
  if (d.kind === "vac" || d.kind === "lev") {
    // pulling something in a bench chooses the bench too
    ckt.sel = new Set([d.c.id]);
    selected = null;
    return renderPanel(), true;
  }
  if (d.kind === "end") return renderPanel(), true;
  if (d.at?.some(([c]) => Robots.isPiece(c)))
    Robots.settle(d.at.map(([c]) => c));
  if (d.kind === "wire") {
    remember();
    let to = pinNear(e, 14);
    const m = toMath(e);
    if (!to) {
      const W = wireNear(e, 10);
      to = W
        ? splitWire(W, m)
        : [addComp("label", snap(m.x), snap(m.y), { name: "" }).id, 0];
    }
    const A = d.shift ? groupOf(d.from) : [d.from],
      B = d.shift ? groupOf(to) : [to];
    for (let i = 0; i < Math.min(A.length, B.length); i++)
      if (mixed(A[i], B[i]))
        toast(
          "Water, air and current each go through their own: these cannot be joined."
        );
      else if (
        !same(A[i], B[i]) &&
        !s.wires.some(
          (W) =>
            (same(W[0], A[i]) && same(W[1], B[i])) ||
            (same(W[1], A[i]) && same(W[0], B[i]))
        )
      )
        s.wires.push([A[i], B[i]]);
    editedCircuit();
  } else if (d.kind === "box" && d.m) {
    const [x0, x1] = [d.m0.x, d.m.x].sort((a, b) => a - b),
      [y0, y1] = [d.m0.y, d.m.y].sort((a, b) => a - b);
    Many.box(x0, x1, y0, y1, d.more);
    renderPanel();
    drawFrame();
  } else if (d.kind === "bar") {
    Frames.draw1(d.root, toMath(e));
    editedCircuit();
    renderPanel();
  } else if (d.at) {
    Frames.dropped(d.at.map((x) => x[0]));
    if (d.with) Move.done();
    else if (d.at.length === 1 && CircuitNotes.insert(d.at[0][0]))
      editedCircuit();
    renderPanel();
  }
  return true;
}
/** the drawing changed: every copy of an open chip runs the new one */
function editedCircuit() {
  for (const p of ckt.path) refreshChip(p.chip.props.def);
  rewire();
}
function deleteChosen() {
  if (!ckt.sel.size && !ckt.selWire) return false;
  remember();
  const s = sheet();
  if (ckt.selWire) s.wires = s.wires.filter((W) => W !== ckt.selWire);
  s.comps = s.comps.filter(
    (c) => ![c.id, c.a, c.b].some((id) => id && ckt.sel.has(id))
  );
  s.wires = s.wires.filter(
    (W) => !ckt.sel.has(W[0][0]) && !ckt.sel.has(W[1][0])
  );
  // dots nothing leads to any more go too
  const used = new Set(s.wires.flatMap((W) => [W[0][0], W[1][0]]));
  s.comps = s.comps.filter(
    (c) => c.type !== "label" || c.props.name || used.has(c.id)
  );
  ckt.sel.clear();
  ckt.selWire = null;
  editedCircuit();
  renderPanel();
  return true;
}
function copyChosen() {
  const s = sheet(),
    mine = s.comps.filter((c) => ckt.sel.has(c.id));
  if (!mine.length) return;
  remember();
  const as = new Map();
  // a bar needs its joints
  for (const c of Frames.withEnds(mine)) if (!mine.includes(c)) mine.push(c);
  for (const { S, n, ins, vin, at, lock, ...c } of mine) {
    const id = "c" + ckt.next++;
    as.set(c.id, id);
    s.comps.push({
      ...c,
      id,
      x: c.x + 2 * ckt.u,
      y: c.y - 2 * ckt.u,
      props: { ...c.props },
    });
  }
  for (const [a, b, ...f] of [...s.wires])
    if (as.has(a[0]) && as.has(b[0]))
      s.wires.push([[as.get(a[0]), a[1]], [as.get(b[0]), b[1]], ...f]);
  Frames.relink(
    s.comps.filter((c) => [...as.values()].includes(c.id)),
    as
  );
  ckt.sel = new Set(as.values());
  editedCircuit();
  renderPanel();
}
function turnChosen() {
  Arrange.turn();
}
window.addEventListener("keydown", (e) => {
  if (/INPUT|TEXTAREA|SELECT/.test(e.target.tagName) || ropeDraft) return;
  const ctrl = e.ctrlKey || e.metaKey;
  if (show && e.key === "Escape") stopShow();
  else if (e.key === "Escape" && ckt.path.length) closeChip();
  else if ((e.key === "Delete" || e.key === "Backspace") && deleteChosen());
  else if (ctrl && e.key === "z" && ckt.undo.length) undoCircuit();
  else if (ctrl && e.key === "d" && ckt.sel.size) copyChosen();
  else if (!ctrl && e.key === "r" && ckt.sel.size) turnChosen();
  else return;
  e.preventDefault();
});

// ---------------------------------------------------------------- the picture
/** how much runs in each wire: the net is a tree, so what its pins take says it */
function buildTrees() {
  const s = sheet(),
    pre = prefix(),
    near = new Map();
  const key = (e) => e.join(".");
  s.wires.forEach((W, i) => {
    for (const [a, b, sgn] of [
      [W[0], W[1], 1],
      [W[1], W[0], -1],
    ]) {
      if (!near.has(key(a))) near.set(key(a), { end: a, to: [] });
      near.get(key(a)).to.push([key(b), i, sgn]);
    }
  });
  const order = [],
    seen = new Set();
  for (const root of near.keys()) {
    if (seen.has(root)) continue;
    seen.add(root);
    const list = [[root, -1, 0, -1]];
    for (let h = 0; h < list.length; h++)
      for (const [k, i, sgn] of near.get(list[h][0]).to)
        if (!seen.has(k)) {
          seen.add(k);
          list.push([k, i, sgn, h]);
        }
    order.push(
      list.map(([k, wire, sgn, up]) => ({
        id: near.get(k).end[0],
        pin: near.get(k).end[1],
        wire,
        sgn,
        up,
      }))
    );
  }
  return (ckt.trees = {
    of: s,
    n: s.wires.length,
    pre,
    order,
    flow: new Float64Array(s.wires.length),
    phase: new Float64Array(s.wires.length),
  });
}
function wireCurrents() {
  let T = ckt.trees;
  if (!T || T.of !== sheet() || T.n !== sheet().wires.length) T = buildTrees();
  const memo = new Map();
  const into = (id, k) => {
    const c = ckt.at?.get(T.pre + id);
    if (!T.pre) {
      const w = compBy(id);
      if (w && Hydro.waterPin(w, k)) return Hydro.into(w, k);
    }
    if (!c?.n) return 0;
    if (!memo.has(id)) memo.set(id, ckt.board.pinCurrents(c));
    return (memo.get(id)[k] ?? 0) + (T.pre ? 0 : leakAt(id, k));
  };
  for (const list of T.order) {
    const sum = list.map((e) => into(e.id, e.pin));
    for (let i = list.length - 1; i > 0; i--) {
      const e = list[i];
      T.flow[e.wire] = e.sgn * sum[i];
      sum[e.up] += sum[i];
    }
  }
  return T;
}
const netsOf = new WeakMap(); // wires → the net of each
/** the net a pin on this sheet belongs to */
function netOf([id, k]) {
  const c = ckt.at?.get(prefix() + id);
  if (c?.n) return c.n[k];
  const B = ckt.board,
    deep = B?.deep?.([prefix() + id, k]);
  return deep && ckt.at.get(deep[0])?.n?.[deep[1]];
}
function drawCircuit(m, dt) {
  Wiring.next();
  const s = sheet();
  if (ckt.path.length) {
    m = mapper();
    m.dt = dt;
    Chips.drawAround(m);
  }
  m.dt = dt;
  if (ckt.board) ckt.board.until = undefined;
  PC16.frameOver(); // a new picture, new time for quick clocks
  if (show?.out > 0) return Chips.drawTray(show.done);
  if (!ckt.path.length) drawTapWater(m);
  if (!ckt.path.length) {
    drawTubs(m, dt);
    drawWaterTanks(m);
  }
  if (!s.comps.length && !cdrag) return;
  const k = ckt.u * m.scale, // pixels a grid step
    B = ckt.board;
  octx.lineJoin = octx.lineCap = "round";
  Extra.drawAll(m, dt);
  Robots.drawAll(m);
  Locking.draw(m);
  Frames.drawAll(m);
  LiveDrag.draw(m);
  // wires, in one path a colour
  const T =
    (B || Hydro.net.hoses.size) && k > 3 && !show ? wireCurrents() : null;
  const hoses = [];
  const looks = { hi: [], lo: [], ink: [], sel: [] },
    live = [];
  // which net each wire is, looked up once for as long as nothing is changed
  let nets = netsOf.get(s.wires);
  if (
    nets?.B !== B ||
    nets.pre !== prefix() ||
    nets.of.length !== s.wires.length
  )
    netsOf.set(
      s.wires,
      (nets = {
        B,
        pre: prefix(),
        of: s.wires.map((W) => (B ? netOf(W[0]) : 0)),
      })
    );
  // a chip from a kit has thousands of wires that never move; from afar one in three is
  // enough to see that they are there
  const kept =
      s.kit && !cdrag ? (s.ways ??= s.wires.map((W) => wirePath(W, s))) : null,
    few = kept && k < 2.4 && s.wires.length > 3000;
  s.wires.forEach((W, i) => {
    if (few && W[0][1] % 3 && W !== ckt.selWire) return;
    const path = kept ? kept[i] : wirePath(W, s);
    if (!path || (show && !show.wires.has(W))) return;
    let pts = path.map((p) => m.px(...p));
    if (show) pts = partOf(pts, show.wires.get(W));
    else if (ckt.grow?.has(W)) pts = partOf(pts, ckt.grow.get(W));
    const net = B && !show ? nets.of[i] : 0;
    const plain = B && net && B.plain[net];
    if (W === ckt.selWire || W === cdrag?.onto?.W) looks.sel.push(pts);
    if (Hydro.net.hoses.has(W)) return hoses.push([pts, i]);
    looks[plain ? (B.lv[net] ? "hi" : "lo") : "ink"].push(pts);
    if (T && !plain && Math.abs(T.flow[i]) > 1e-6) live.push([pts, i]);
  });
  const stroke = (list, colour, wide) => {
    octx.beginPath();
    for (const p of list) {
      octx.moveTo(p[0][0], p[0][1]);
      for (let i = 1; i < p.length; i++) octx.lineTo(p[i][0], p[i][1]);
    }
    octx.strokeStyle = colour;
    octx.lineWidth = wide;
    octx.stroke();
  };
  const lw = Math.max(0.6, Math.min(2, k * 0.1));
  stroke(looks.sel, "rgba(213,63,140,0.35)", lw + 6);
  drawHoses(hoses, T, dt, k);
  stroke(looks.lo, LOW, lw);
  stroke(looks.ink, show ? LOW : INK, lw);
  stroke(looks.hi, HIGH, lw * 1.25);
  // charge: dots go the way current is counted, faster for more of it
  octx.fillStyle = CHARGE;
  for (const [pts, i] of live) {
    T.phase[i] += dt * 28 * Math.asinh(T.flow[i] * 30);
    const gap = Math.max(12, k * 1.2);
    let at = ((T.phase[i] % gap) + gap) % gap;
    for (let j = 1; j < pts.length; j++) {
      const [ax, ay] = pts[j - 1],
        dx = pts[j][0] - ax,
        dy = pts[j][1] - ay,
        L = Math.hypot(dx, dy);
      for (; at < L; at += gap)
        octx.fillRect(
          ax + (dx * at) / L - 1.7,
          ay + (dy * at) / L - 1.7,
          3.4,
          3.4
        );
      at -= L;
    }
  }
  for (const c of s.comps) if (!show || show.parts.has(c.id)) drawComp(m, c, k);
  if (!ckt.path.length && !show) {
    Optics.update();
    if (layers.light) Optics.drawLight(m);
  }
  drawPartFields(m, k);
  if (!show) CircuitNotes.draw(m, k);
  drawLinks(m, k);
  if (cdrag?.moved) drawDraft(m, k);
  if (show) {
    Chips.drawTray(show.done);
    drawCaption();
  }
}
function drawDraft(m, k) {
  const d = cdrag;
  if (d.kind === "box" && d.m) {
    const a = m.px(d.m0.x, d.m0.y),
      b = m.px(d.m.x, d.m.y);
    octx.strokeStyle = SEL;
    octx.lineWidth = 1;
    octx.setLineDash([4, 3]);
    octx.strokeRect(a[0], a[1], b[0] - a[0], b[1] - a[1]);
    octx.setLineDash([]);
  }
  if (d.kind === "bar" && d.m) {
    const to = Frames.jointNear([d.m.x, d.m.y], d.root);
    octx.strokeStyle = SEL;
    octx.lineWidth = 3;
    octx.beginPath();
    octx.moveTo(...m.px(...Frames.now(d.root)));
    octx.lineTo(...m.px(...(to ? Frames.now(to) : [d.m.x, d.m.y])));
    octx.stroke();
  }
  if (d.kind !== "wire" || !d.m) return;
  const A = d.shift ? groupOf(d.from) : [d.from],
    B0 = d.over ? (d.shift ? groupOf(d.over) : [d.over]) : null;
  octx.strokeStyle = SEL;
  octx.lineWidth = Math.max(1.4, k * 0.1);
  octx.beginPath();
  A.forEach((a, i) => {
    if (B0 && !B0[i]) return;
    const c = compBy(a[0]),
      from = pinAt(c, a[1]),
      to = B0
        ? pinAt(compBy(B0[i][0]), B0[i][1])
        : [d.m.x, d.m.y + (pinAt(c, a[1])[1] - pinAt(c, A[0][1])[1])];
    route(
      from,
      to,
      pinWay(c, a[1]),
      B0 ? pinWay(compBy(B0[i][0]), B0[i][1]) : 0
    ).forEach((p, j) => octx[j ? "lineTo" : "moveTo"](...m.px(...p)));
  });
  octx.stroke();
  if (d.over) {
    const [x, y] = m.px(...pinAt(compBy(d.over[0]), d.over[1]));
    octx.beginPath();
    octx.arc(x, y, 7, 0, 7);
    octx.stroke();
  }
}
function drawTapWater(m) {
  if (ckt.path.length || !ckt.drops.length) return;
  // each drop is drawn as far as it falls in a hundredth of a second, so a quick jet
  // is a smooth stream and a slow drip is round
  octx.lineCap = "round";
  const wide = Math.max(2.5, Math.min(6, 0.05 * m.scale)),
    all = new Path2D();
  for (const d of ckt.drops) {
    const [x, y] = m.px(d.x, d.y),
      [a, b] = m.px(d.x - 0.011 * d.vx, d.y - 0.011 * d.vy);
    all.moveTo(x, y);
    all.lineTo(a + 0.01, b);
  }
  octx.strokeStyle = "rgba(74,134,196,0.8)";
  octx.lineWidth = wide;
  octx.stroke(all);
  octx.strokeStyle = "rgba(205,229,248,0.9)";
  octx.lineWidth = wide * 0.35;
  octx.stroke(all);
}
/** a dashed belt from a motor to what it turns */
function drawLinks(m) {
  if (ckt.path.length) return;
  octx.setLineDash([5, 4]);
  octx.strokeStyle = "#5a6675";
  octx.lineWidth = 1.3;
  for (const c of ckt.machines ?? []) {
    if (!c.at) continue;
    const id = c.link.split(":")[0],
      p = byId(id),
      at = p.type === "pulley" ? [p.props.x, p.props.y] : posOf(id);
    if (!at) continue;
    octx.beginPath();
    octx.moveTo(...m.px(c.x, c.y));
    octx.lineTo(...m.px(...at));
    octx.stroke();
  }
  octx.setLineDash([]);
}

// ---------------------------------------------------------------- being built
/*
 * A circuit drawn from nothing: each chip's own sheet first, gate by gate and
 * wire by wire, then the sheet they all go on. Nothing is faked: it is the real
 * drawing, uncovered in the order it would be made, and switched on at the end.
 */
let show = null;
/** parts and wires in the order a person would add them */
function buildOrder(s) {
  const out = [],
    here = new Set(),
    words = new Set(s.comps.filter((c) => c.type === "label").map((c) => c.id)),
    left = new Set(s.wires);
  for (const c of s.comps) {
    if (words.has(c.id)) continue;
    here.add(c.id);
    out.push([c]);
    for (let more = true; more; ) {
      more = false;
      for (const W of left) {
        const [a, b] = [here.has(W[0][0]), here.has(W[1][0])];
        // dots and names come with the wire that leads to them
        if (
          !(a && b) &&
          !(a && words.has(W[1][0])) &&
          !(b && words.has(W[0][0]))
        )
          continue;
        left.delete(W);
        const ends = [];
        for (const e of [W[0], W[1]])
          if (!here.has(e[0])) {
            here.add(e[0]);
            ends.push(e[0]);
          }
        out.push([null, W, ends, b && !a]);
        more = true;
      }
    }
  }
  return out;
}
/** sheets: [chip name or null for the whole, words to show, seconds] */
function startShow(sheets) {
  const kept = [...view];
  playing = false;
  show = { sheets, t: 0, at: -1, view: kept, out: 0, done: [] };
  document.getElementById("hint").style.display = "none";
  showAt(0);
}
function stopShow() {
  if (!show) return;
  const v = show.view,
    { then } = show;
  show = null;
  ckt.path = [];
  document.getElementById("hint").style.display = "";
  fitBounds(v);
  resetCircuit();
  if (then) return then();
  playing = true;
  syncPlay();
}
function showAt(t) {
  show.t = t;
  let i = 0,
    from = 0;
  while (i < show.sheets.length && t >= from + show.sheets[i][2])
    from += show.sheets[i++][2];
  if (i >= show.sheets.length) return stopShow();
  const [name, , secs] = show.sheets[i];
  if (i !== show.at) {
    show.at = i;
    const def = name && ckt.defs.get(name);
    ckt.path = def ? [{ chip: { id: "", props: { def } } }] : [];
    ckt.sel.clear();
    if (def) fitCircuit();
    else fitBounds(show.view);
    show.order = buildOrder(sheet());
    show.done = show.sheets
      .slice(0, i)
      .map(([n]) => ckt.defs.get(n))
      .filter(Boolean);
  }
  // done, a sheet closes into its chip
  const close = name ? 1.1 : 0;
  show.out = close ? Math.max(0, (t - from - secs + close) / close) : 0;
  // the last bit of each sheet's time is for looking at it
  const n = show.order.length,
    p = Math.min(1, (t - from) / (secs - 1 - close)) * n;
  show.parts = new Set();
  show.wires = new Map();
  for (let k = 0; k < Math.min(n, Math.ceil(p)); k++) {
    const [c, W, ends, back] = show.order[k],
      f = Math.min(1, p - k);
    if (c) show.parts.add(c.id);
    else {
      show.wires.set(W, back ? -f : f);
      if (f === 1) for (const e of ends) show.parts.add(e);
    }
  }
}
/** the first part of a path, by length; a negative share starts at its end */
function partOf(pts, f) {
  if (f < 0) return partOf([...pts].reverse(), -f);
  if (f >= 1) return pts;
  const lens = pts
    .slice(1)
    .map((p, i) => Math.hypot(p[0] - pts[i][0], p[1] - pts[i][1]));
  let go = f * lens.reduce((a, b) => a + b, 0);
  const out = [pts[0]];
  for (let i = 0; i < lens.length; i++) {
    if (go >= lens[i]) out.push(pts[i + 1]);
    else {
      const k = go / (lens[i] || 1);
      out.push([
        pts[i][0] + k * (pts[i + 1][0] - pts[i][0]),
        pts[i][1] + k * (pts[i + 1][1] - pts[i][1]),
      ]);
      break;
    }
    go -= lens[i];
  }
  return out;
}
function drawCaption() {
  const words = `${show.at + 1} / ${show.sheets.length}   ${show.sheets[show.at][1]}`,
    r = calcHost.getBoundingClientRect();
  octx.font = "600 17px system-ui";
  octx.textAlign = "center";
  octx.textBaseline = "middle";
  const wide = octx.measureText(words).width + 32;
  octx.fillStyle = "#1a202c";
  octx.beginPath();
  octx.roundRect((r.width - wide) / 2, r.height - 58, wide, 40, 9);
  octx.fill();
  octx.fillStyle = "#fff";
  octx.fillText(words, r.width / 2, r.height - 37);
}

// ---------------------------------------------------------------- symbols
// drawn in grid steps with y up; each strokes or fills on its own
const line = (c, ...pts) => {
  c.moveTo(pts[0], pts[1]);
  for (let i = 2; i < pts.length; i += 2) c.lineTo(pts[i], pts[i + 1]);
};
const leads = (c, a) => line(c, -2, 0, -a, 0) ?? line(c, a, 0, 2, 0);
const ring = (c, r, x = 0, y = 0) => {
  c.moveTo(x + r, y);
  c.arc(x, y, r, 0, 2 * Math.PI);
};
const SYM = {
  battery(c) {
    leads(c, 0.2);
    line(c, -0.2, 0.9, -0.2, -0.9);
    line(c, 0.2, 0.45, 0.2, -0.45);
    line(c, -0.9, 0.7, -0.5, 0.7);
    line(c, -0.7, 0.9, -0.7, 0.5);
  },
  ac(c) {
    leads(c, 0.9);
    ring(c, 0.9);
    c.moveTo(-0.5, 0);
    c.bezierCurveTo(-0.25, 0.7, -0.05, 0.3, 0, 0);
    c.bezierCurveTo(0.05, -0.3, 0.25, -0.7, 0.5, 0);
  },
  solar(c) {
    leads(c, 1.2);
    c.rect(-1.2, -0.8, 2.4, 1.6);
    for (const x of [-0.6, 0, 0.6]) line(c, x, -0.8, x, 0.8);
    line(c, -1.2, 0, 1.2, 0);
  },
  teg(c, o, S) {
    leads(c, 1.2);
    c.rect(-1.2, -0.9, 2.4, 1.8);
    line(c, -1.2, 0.3, 1.2, 0.3);
    line(c, -1.2, -0.3, 1.2, -0.3);
    fillBox(c, -1.2, 0.3, 2.4, 0.6, heat(S?.T ?? 300, 300, 700));
  },
  resistor(c) {
    line(
      c,
      -2,
      0,
      -1,
      0,
      -0.83,
      0.4,
      -0.5,
      -0.4,
      -0.17,
      0.4,
      0.17,
      -0.4,
      0.5,
      0.4,
      0.83,
      -0.4,
      1,
      0,
      2,
      0
    );
  },
  capacitor(c) {
    leads(c, 0.2);
    line(c, -0.2, 0.8, -0.2, -0.8);
    line(c, 0.2, 0.8, 0.2, -0.8);
  },
  inductor(c) {
    leads(c, 1.2);
    for (let i = 0; i < 4; i++) {
      c.moveTo(-1.2 + 0.6 * i, 0);
      c.arc(-0.9 + 0.6 * i, 0, 0.3, Math.PI, 0, true);
    }
  },
  lamp(c, o, S) {
    const f = Math.min(1, (S?.glow ?? 0) / o.props.P);
    if (f > 0.01) glow(c, 2.6, `rgba(255,196,60,${0.75 * Math.min(1, f)})`);
    leads(c, 0.9);
    ring(c, 0.9);
    line(c, -0.64, 0.64, 0.64, -0.64);
    line(c, -0.64, -0.64, 0.64, 0.64);
  },
  fuse(c, o, S) {
    leads(c, 1);
    c.rect(-1, -0.4, 2, 0.8);
    if (!S?.blown) line(c, -1, 0, 1, 0);
    else {
      line(c, -1, 0, -0.35, 0.15);
      line(c, 1, 0, 0.35, -0.15);
    }
    if (S?.arc) spark(c, 0.35);
  },
  ammeter(c) {
    leads(c, 0.9);
    ring(c, 0.9);
  },
  voltmeter(c) {
    leads(c, 0.9);
    ring(c, 0.9);
  },
  ground(c) {
    line(c, 0, 1, 0, 0);
    line(c, -0.8, 0, 0.8, 0);
    line(c, -0.5, -0.3, 0.5, -0.3);
    line(c, -0.2, -0.6, 0.2, -0.6);
  },
  switch(c, o, S) {
    line(c, -2, 0, -1, 0);
    line(c, 1, 0, 2, 0);
    line(c, -1, 0, S?.closed ? 1 : 0.8, S?.closed ? 0.05 : 0.9);
    ring(c, 0.12, -1);
    ring(c, 0.12, 1);
    if (S?.arc) spark(c, 0.5);
  },
  button(c, o, S) {
    const y = S?.closed ? 0.12 : 0.45;
    line(c, -2, 0, -0.8, 0);
    line(c, 0.8, 0, 2, 0);
    line(c, -0.9, y, 0.9, y);
    line(c, 0, y, 0, y + 0.5);
    line(c, -0.35, y + 0.5, 0.35, y + 0.5);
    if (S?.arc) spark(c, 0.4);
  },
  touch(c, o, S) {
    SYM.switch(c, o, S);
    ring(c, 0.25, 0.8, S?.closed ? 0.25 : 1.1);
  },
  relay(c, o, S) {
    c.rect(-1.5, -0.6, 0.9, 1.2);
    line(c, -2, 1, -1.05, 1, -1.05, 0.6);
    line(c, -2, -1, -1.05, -1, -1.05, -0.6);
    line(c, 2, 0, 0.4, 0, 1.4, S?.on ? 0.85 : -0.85);
    line(c, 2, 1, 1.4, 1);
    line(c, 2, -1, 1.4, -1);
  },
  ldr(c) {
    SYM.resistor(c);
    ring(c, 1.1);
    rays(c, -1.5, 1.5, 1);
  },
  diode(c) {
    leads(c, 0.6);
    line(c, -0.6, 0.6, -0.6, -0.6, 0.6, 0, -0.6, 0.6);
    line(c, 0.6, 0.6, 0.6, -0.6);
  },
  led(c, o, S) {
    const f = Math.max(0, Math.min(1, (S?.ij ?? 0) / o.props.I));
    if (f > 0.02) glow(c, 2, spectrum(o.props.nm, 0.8 * Math.sqrt(f)));
    SYM.diode(c);
    rays(c, 0.4, 0.8, -1);
  },
  npn(c) {
    ring(c, 1.2);
    line(c, -2, 0, -0.5, 0);
    line(c, -0.5, 0.7, -0.5, -0.7);
    line(c, 0, 2, 0, 0.9, -0.5, 0.35);
    line(c, -0.5, -0.35, 0, -0.9, 0, -2);
    line(c, -0.35, -0.75, -0.02, -0.88, -0.1, -0.52);
  },
  nmos(c) {
    ring(c, 1.2);
    line(c, -2, 0, -0.7, 0);
    line(c, -0.7, 0.6, -0.7, -0.6);
    for (const y of [0.55, 0, -0.55]) line(c, -0.45, y - 0.2, -0.45, y + 0.2);
    line(c, 0, 2, 0, 0.55, -0.45, 0.55);
    line(c, 0, -2, 0, -0.55, -0.45, -0.55);
    line(c, -0.45, 0, 0, 0, 0, -0.55);
  },
  clock(c, o, S) {
    line(c, 1.1, 0, 2, 0);
    c.rect(-1.1, -0.9, 2.2, 1.8);
    line(c, -0.7, -0.4, -0.7, 0.4, 0, 0.4, 0, -0.4, 0.7, -0.4, 0.7, 0.4);
    if (S?.tick) fillBox(c, -1.1, -0.9, 2.2, 1.8, "rgba(217,69,43,0.18)");
  },
  not(c) {
    line(c, -2, 0, -0.9, 0);
    line(c, -0.9, 0.8, -0.9, -0.8, 0.7, 0, -0.9, 0.8);
    ring(c, 0.18, 0.88);
    line(c, 1.06, 0, 2, 0);
  },
  and(c, o, S, dot) {
    line(c, -2, 1, -1.5, 1, -1.5, 0.5, -1, 0.5);
    line(c, -2, -1, -1.5, -1, -1.5, -0.5, -1, -0.5);
    line(c, 0.2, 0.9, -1, 0.9, -1, -0.9, 0.2, -0.9);
    c.arc(0.2, 0, 0.9, -Math.PI / 2, Math.PI / 2);
    if (dot) ring(c, 0.18, 1.28);
    line(c, dot ? 1.46 : 1.1, 0, 2, 0);
  },
  nand: (c, o, S) => SYM.and(c, o, S, true),
  or(c, o, S, dot, back = -0.89) {
    line(c, -2, 1, -1.6, 1, -1.6, 0.5, back, 0.5);
    line(c, -2, -1, -1.6, -1, -1.6, -0.5, back, -0.5);
    c.moveTo(-1.1, 0.9);
    c.quadraticCurveTo(0.5, 0.95, 1.1, 0);
    c.quadraticCurveTo(0.5, -0.95, -1.1, -0.9);
    c.quadraticCurveTo(-0.5, 0, -1.1, 0.9);
    if (dot) ring(c, 0.18, 1.28);
    line(c, dot ? 1.46 : 1.1, 0, 2, 0);
  },
  nor: (c, o, S) => SYM.or(c, o, S, true),
  xor(c, o, S) {
    SYM.or(c, o, S, false, -1.19);
    c.moveTo(-1.4, 0.9);
    c.quadraticCurveTo(-0.8, 0, -1.4, -0.9);
  },
  dff(c, o, S) {
    c.rect(-1.4, -1.6, 2.8, 3.2);
    line(c, -2, 1, -1.4, 1);
    line(c, -2, -1, -1.4, -1);
    line(c, 1.4, 1, 2, 1);
    line(c, 1.4, -1, 2, -1);
    line(c, -1.4, -0.7, -1, -1, -1.4, -1.3);
    if (S?.q) fillBox(c, -1.4, -1.6, 2.8, 3.2, "rgba(217,69,43,0.22)");
  },
  tri(c) {
    line(c, -2, 0, -0.9, 0);
    line(c, -0.9, 0.8, -0.9, -0.8, 0.8, 0, -0.9, 0.8);
    line(c, 0.8, 0, 2, 0);
    line(c, 0, 1, 0, 0.38);
  },
  high(c, o) {
    // the bar stays on top, whichever way the pin points
    if ((o?.r ?? 0) % 2) return line(c, 1, 0, 0, 0), line(c, 0, -0.5, 0, 0.5);
    line(c, 1, 0, 0, 0, 0, 0.5);
    line(c, -0.5, 0.5, 0.5, 0.5);
  },
  probe(c, o, S, lit) {
    line(c, -1, 0, -0.45, 0);
    if (lit) glow(c, 1.1, "rgba(217,69,43,0.6)");
    fillRing(c, 0.45, lit ? "#ff5a3c" : "#e8ebee");
    ring(c, 0.45);
  },
  label(c, o) {
    if (!o.props.name) fillRing(c, 0.18, INK);
    else ring(c, 0.2);
  },
  hex(c) {
    c.rect(-1.6, -2, 3.2, 4);
    for (const y of [1.5, 0.5, -0.5, -1.5]) line(c, -2, y, -1.6, y);
  },
  motor(c, o, S) {
    leads(c, 1);
    ring(c, 1);
    const a = S?.ang ?? 0;
    for (let k = 0; k < 3; k++) {
      const t = a + (2 * Math.PI * k) / 3;
      line(
        c,
        0.65 * Math.cos(t),
        0.65 * Math.sin(t),
        0.95 * Math.cos(t),
        0.95 * Math.sin(t)
      );
    }
  },
  turbine(c, o, S) {
    leads(c, 0.35);
    ring(c, 0.35);
    const R = o.props.Rt / ckt.u,
      a = S?.ang ?? 0;
    for (let k = 0; k < 10; k++) {
      const t = a + (2 * Math.PI * k) / 10,
        [x, y] = [Math.cos(t), Math.sin(t)];
      line(c, 0.35 * x, 0.35 * y, 0.8 * R * x, 0.8 * R * y);
      c.moveTo(0.8 * R * x, 0.8 * R * y);
      c.arc(0.9 * R * x, 0.9 * R * y, 0.1 * R, t + Math.PI, t, true);
    }
  },
  tap(c) {
    line(c, -0.8, 0.5, 0.2, 0.5, 0.2, -0.6);
    line(c, -0.8, 0, -0.3, 0, -0.3, -0.6, 0.2, -0.6);
    line(c, -0.2, 0.5, -0.2, 0.8);
    line(c, -0.6, 0.8, 0.2, 0.8);
  },
};
function fillBox(c, x, y, a, b, colour) {
  c.stroke();
  c.fillStyle = colour;
  c.fillRect(x, y, a, b);
  c.beginPath();
}
function fillRing(c, r, colour) {
  c.stroke();
  c.beginPath();
  c.arc(0, 0, r, 0, 7);
  c.fillStyle = colour;
  c.fill();
  c.beginPath();
}
function glow(c, r, colour) {
  c.stroke();
  const G = c.createRadialGradient(0, 0, 0, 0, 0, r);
  G.addColorStop(0, Look.own(colour));
  G.addColorStop(1, Look.own("rgba(255,255,255,0)"));
  c.fillStyle = G;
  c.beginPath();
  c.arc(0, 0, r, 0, 7);
  c.fill();
  c.beginPath();
}
function rays(c, x, y, s) {
  for (const d of [0, 0.4]) {
    line(c, x + d, y, x + d + s * 0.45, y - 0.5 * s);
    ring(c, 0.05, x + d + s * 0.45, y - 0.5 * s);
  }
}
/** a jagged arc, new every frame */
function spark(c, r) {
  c.stroke();
  glow(c, 1.6, "rgba(150,170,255,0.9)");
  c.save();
  c.strokeStyle = "#5b6cff";
  c.beginPath();
  c.moveTo(-r, 0);
  for (let k = 1; k < 6; k++)
    c.lineTo(-r + (2 * r * k) / 6, (Math.random() - 0.5) * 0.5);
  c.lineTo(r, 0);
  c.stroke();
  c.restore();
  c.beginPath();
}
const heat = (T, lo, hi) =>
  `rgba(217,69,43,${Math.max(0, Math.min(0.8, (T - lo) / (hi - lo)))})`;
function spectrum(nm, a) {
  const [r, g0, b] =
    nm < 440
      ? [130, 0, 255]
      : nm < 490
        ? [0, 110, 255]
        : nm < 520
          ? [0, 220, 160]
          : nm < 565
            ? [40, 220, 30]
            : nm < 590
              ? [250, 210, 0]
              : nm < 620
                ? [255, 140, 0]
                : [255, 40, 20];
  return `rgba(${r},${g0},${b},${a})`;
}
const litPin = (c, k) => {
  const net = netOf([c.id, k]);
  return !!net && !!ckt.board?.lv[net];
};
function drawComp(m, c, k) {
  if (Vacuum.isPart(c)) return Vacuum.drawOpen(m, c, k);
  const [X, Y] = m.px(c.x, c.y),
    [hx, hy] = sizeOf(c),
    far = Math.max(hx, hy) * k + 40;
  if (
    X < -far ||
    Y < -far ||
    X > calcHost.clientWidth + far ||
    Y > calcHost.clientHeight + far
  )
    return;
  if (c.type === "tub" || c.type === "wtank") return; // drawn behind everything that stands in it
  if (c.type.startsWith("lev")) return drawLev(c, X, Y, k);
  if (Vacuum.has(c)) return Vacuum.draw(c, X, Y, k);
  if (c.type === "gascyl") return drawGas(c, X, Y, k);
  if (Optics.has(c)) return drawOptic(c, X, Y, m);
  if (Frames.has(c) || Extra.has(c) || Robots.has(c)) return; // drawn before the wires
  if (c.type === "tunnel") return Tunnel.draw(c, X, Y, k, m.dt ?? 0);
  if (c.props.pin) return Chips.drawPin(m, c, k);
  const S = stateOf(c),
    [a, b] = TURN[(c.r ?? 0) % 4],
    on = ckt.sel.has(c.id) || ckt.hot?.has(c),
    look = c.type === "chip" && Circuit.looksLike(c.props.def);
  if (c.type === "pgauge" && S) S.p = Hydro.pressure(c, 0);
  octx.save();
  octx.transform(a * k, -b * k, -b * k, -a * k, X, Y);
  octx.lineWidth = Math.min(Math.max(0.09, 0.8 / k), 2.4 / k);
  octx.strokeStyle = octx.fillStyle = on ? SEL : INK;
  octx.beginPath();
  if (!look && ["chip", "rom", "ram", "screen"].includes(c.type)) {
    octx.fillStyle = "#fff";
    octx.fillRect(-hx, -hy, 2 * hx, 2 * hy);
    octx.rect(-hx, -hy, 2 * hx, 2 * hy);
    if (k > 2.5)
      for (const [x, y] of Circuit.pinsOf(c))
        line(octx, x, y, Math.sign(x) * hx, y);
  } else {
    if (k < 1.5) octx.rect(-hx, -hy, 2 * hx, 2 * hy);
    else
      SYM[look ? c.props.def.look : c.type](
        octx,
        c,
        S,
        c.type === "probe" && litPin(c, 0)
      );
  }
  octx.stroke();
  octx.restore();
  if (c.type === "screen") return drawScreen(c, S, X, Y, k, hx, hy);
  PC16.words(c, X, Y, k);
  if (c.type === "chip") {
    if (!look) drawFace(c, S, X, Y, k, hy);
    Chips.drawInside(m, c);
  }
  if (k < 5 || look) return;
  words(m, c, S, X, Y, k, hx, hy);
}
/** words stay upright however the part is turned */
function words(m, c, S, X, Y, k, hx, hy) {
  octx.fillStyle = INK;
  octx.textBaseline = "middle";
  octx.textAlign = "center";
  const say = (text, x, y, size = 0.8) => {
    octx.font = `${Math.min(15, size * k)}px system-ui`;
    octx.fillText(text, x, y);
  };
  if (c.type === "ammeter") say("A", X, Y, 1);
  else if (c.type === "voltmeter") say("V", X, Y, 1);
  else if (c.type === "motor") say("M", X, Y, 0.8);
  else if (c.type === "dff") say("D", X - 0.95 * k, Y - k, 0.6);
  else if (c.type === "hex")
    say((S?.show ?? 0).toString(16).toUpperCase(), X, Y, 3);
  else if (c.type === "label" && c.props.name) {
    // turning it moves the word round the dot
    const [dx, dy] = freeSide(c);
    octx.textAlign = dx > 0 ? "left" : dx < 0 ? "right" : "center";
    say(c.props.name, X + 0.45 * dx * k, Y - 0.8 * dy * k, 0.7);
    octx.textAlign = "center";
  }
  if (
    ["chip", "rom", "ram", "mcu", "driver"].includes(c.type) &&
    k > 7 &&
    !(c.r % 2)
  ) {
    const names = Circuit.namesOf(c);
    Circuit.pinsOf(c).forEach(([x, y], i) => {
      const left = c.r ? x > 0 : x < 0;
      octx.textAlign = left ? "left" : "right";
      say(
        names[i],
        X + (left ? -hx + 0.2 : hx - 0.2) * k,
        Y - (c.r ? -y : y) * k,
        0.6
      );
    });
    octx.textAlign = "center";
  }
  if (c.type === "rom" || c.type === "ram")
    say(c.type.toUpperCase(), X, Y - (hy + 0.6) * k);
  if (!layers.labels) return;
  octx.fillStyle = "#4a5568";
  const t = shortValue(c, S);
  if (!t) return;
  if (
    c.type === "standpipe" ||
    c.type === "jack" ||
    (c.type === "pump" && (c.r ?? 0) % 2)
  ) {
    // tall things: the words go beside the water
    octx.textAlign = "left";
    say(
      t,
      X + (c.type === "standpipe" ? 0.5 : hx + 0.2) * k,
      Y - k * 0.5,
      0.65
    );
    octx.textAlign = "center";
  } else if ((c.r ?? 0) % 2 && Circuit.pinsOf(c).length === 2) {
    // a part standing up has its wire below it: the words go beside it
    octx.textAlign = "left";
    say(t, X + (hy + 0.3) * k, Y, 0.65);
    octx.textAlign = "center";
  } else say(t, X, Y + (((c.r ?? 0) % 2 ? hx : hy) + 0.55) * k, 0.65);
}
/** the name of a chip, and the lights and digits that are inside it */
function drawFace(c, S, X, Y, k, hy) {
  octx.fillStyle = INK;
  octx.textAlign = "center";
  octx.textBaseline = "middle";
  octx.font = `600 ${Math.max(7, Math.min(16, 0.85 * k))}px system-ui`;
  if (k > 1.6) octx.fillText(c.props.def.name, X, Y - (hy + 0.7) * k);
  const def = c.props.def;
  if (PC16.face(c, S, X, Y, k)) return;
  const show = (def.shows ??= def.comps
    .filter((o) => o.type === "probe" || o.type === "hex")
    .sort((a, b) => b.y - a.y || a.x - b.x));
  if (!show.length || !S?.in) return;
  const pre = prefix() + c.id + "/",
    probes = show.filter((o) => o.type === "probe"),
    digits = show.filter((o) => o.type === "hex");
  const gap = Math.min(1, (2 * hy - 0.6) / Math.max(1, probes.length)) * k;
  probes.forEach((o, i) => {
    const net = ckt.at?.get(pre + o.id)?.n?.[0],
      lit = net && ckt.board.lv[net];
    octx.beginPath();
    octx.arc(X, Y + (i - (probes.length - 1) / 2) * gap, gap * 0.36, 0, 7);
    octx.fillStyle = lit ? "#ff5a3c" : "#e3e7eb";
    octx.fill();
  });
  octx.fillStyle = HIGH;
  octx.font = `700 ${1.7 * k}px ui-monospace, Consolas, monospace`;
  if (digits.length)
    octx.fillText(
      digits
        .map((o) => (S.in.get(o.id)?.show ?? 0).toString(16).toUpperCase())
        .join(""),
      X,
      Y
    );
}
function drawScreen(c, S, X, Y, k, hx, hy) {
  const nx = 2 ** c.props.X,
    ny = 2 ** c.props.Y,
    s = (2 * hx * k - 0.8 * k) / Math.max(nx, ny),
    x0 = X - (s * nx) / 2,
    y0 = Y - (s * ny) / 2;
  octx.fillStyle = Look.own("#101418");
  octx.fillRect(x0, y0, s * nx, s * ny);
  octx.fillStyle = Look.own("#ffd24a");
  if (S?.mem)
    for (let j = 0; j < ny; j++)
      for (let i = 0; i < nx; i++)
        if (S.mem[i + j * nx])
          octx.fillRect(
            x0 + i * s + s * 0.06,
            y0 + j * s + s * 0.06,
            s * 0.88,
            s * 0.88
          );
}
const UNITS = [
  [1e9, "G"],
  [1e6, "M"],
  [1e3, "k"],
  [1, ""],
  [1e-3, "m"],
  [1e-6, "µ"],
  [1e-9, "n"],
  [1e-12, "p"],
];
const short = (x, unit) => {
  if (!Number.isFinite(x)) return "–";
  const a = Math.abs(x);
  if (a < 1e-12) return `0 ${unit}`;
  const [s, p] =
    UNITS.find(([s]) => a >= s * 0.9995) ?? UNITS[UNITS.length - 1];
  return `${+(x / s).toPrecision(3)} ${p}${unit}`;
};
function shortValue(c, S) {
  const p = c.props,
    B = ckt.board,
    b = ckt.at?.get(prefix() + c.id);
  if (Pumps.has(c)) return Pumps.word(c);
  if (Hydro.has(c)) return hydroWord(c);
  switch (c.type) {
    case "battery":
    case "ac":
      return short(p.eps, "V");
    case "resistor":
      return short(p.R, "Ω");
    case "capacitor":
      return short(p.C, "F");
    case "inductor":
      return short(p.L, "H");
    case "ammeter":
      return b?.n ? short(B.current(b), "A") : "";
    case "voltmeter":
      return b?.n ? short(B.v(b), "V") : "";
    case "motor":
    case "turbine":
      return S ? `${Math.abs((S.om * 60) / (2 * Math.PI)).toFixed(0)} rpm` : "";
    case "gastube":
      return b?.n ? short(B.v(b), "V") : "";
    case "geiger":
      return `${S?.count ?? 0} counts`;
    case "solar":
    case "teg":
      return b?.n ? short(-B.v(b) * B.current(b), "W") : "";
    case "clock":
      return short(p.f, "Hz");
  }
  return matterValue(c, S);
}

// ---------------------------------------------------------------- the panel
/** true when the panel shows circuit things, so the mechanics leave it alone */
function circuitPanel(section, para) {
  const s = sheet(),
    chosen = s.comps.filter((c) => ckt.sel.has(c.id));
  const button = (to, text, fn, main) => {
    const b = document.createElement("button");
    b.textContent = text;
    if (main) b.className = "primary";
    b.style.margin = "0 6px 6px 0";
    b.onclick = fn;
    to.append(b);
    return b;
  };
  if (ckt.selWire) {
    const c = section("Wire");
    button(c, "Delete", deleteChosen);
    c.append(para("Drag from anywhere on it to branch off another wire."));
    return true;
  }
  if (!chosen.length) {
    if (!ckt.path.length) return false;
    const c = section(`Inside ${sheet().name}`);
    c.append(
      para(
        "This is the copy you opened, running. What you change here changes in every copy. Click a pin on the left to switch it on or off."
      )
    );
    Chips.panel(c, sheet(), para, button);
    button(c, "Back out", closeChip, true);
    return true;
  }
  if (chosen.length > 1) {
    // a robot stands on the sheet with all its pieces chosen: its program is what one wants next
    const brain = chosen.find((o) => o.type === "brain"),
      whole = brain && Robots.robotOf(brain)?.comps.length === chosen.length;
    const c = section(whole ? "Robot" : `${chosen.length} parts`);
    if (brain) button(c, "Program", () => RobotEdit.open(brain), true);
    if (whole) c.append(document.createElement("br"));
    const name = document.createElement("input");
    name.type = "text";
    name.placeholder = "name of the chip";
    name.style.margin = "0 6px 6px 0";
    c.append(name);
    button(c, "Make a chip", () => makeChip(name.value.trim()), true);
    button(c, "Copy", copyChosen);
    button(c, "Turn", turnChosen);
    button(c, "Delete", () => Many.remove());
    Arrange.panel(c);
    Many.shared(c, [], chosen);
    c.append(
      para(
        "Named wires in the group become the chip's pins; so does every wire that leaves it."
      )
    );
    return true;
  }
  const c = chosen[0],
    spec = Circuit.PARTS[c.type],
    box = section(
      c.type === "chip"
        ? c.props.def.name
        : c.type === "label" && !c.props.name
          ? "Joint"
          : (Vacuum.called(c) ?? spec.name)
    );
  if (c.type === "chip") button(box, "Look inside", () => openChip(c), true);
  button(box, "Turn", turnChosen);
  button(box, "Copy", copyChosen);
  Arrange.lockButton(box, button);
  button(box, "Delete", () => Many.remove());
  if (c.type === "chip") Chips.panel(box, c.props.def, para, button);
  const table = document.createElement("table");
  table.className = "props";
  const row = (label, el, unit = "") => {
    const tr = document.createElement("tr");
    for (const x of [label, el, unit]) {
      const td = document.createElement("td");
      td.append(x);
      tr.append(td);
    }
    tr.lastChild.className = "unit";
    table.append(tr);
  };
  const input = (value, onChange, type = "number") => {
    const el = document.createElement("input");
    el.type = type;
    if (type === "number") el.step = "any";
    el.value = value;
    el.onchange = () => {
      remember();
      onChange(type === "number" ? parseFloat(el.value) : el.value.trim());
      editedCircuit();
    };
    return el;
  };
  for (const [k, f] of Object.entries(
    c.props.fuel ? { ...spec.props, ...spec.more } : spec.props
  )) {
    const el = input(c.props[k], (v) => {
      if (Number.isFinite(v)) c.props[k] = Range.typed(f, v);
      el.value = c.props[k];
    });
    el.dataset.k = k;
    row(f.label, el, f.unit);
  }
  if (c.type === "label")
    row(
      "name",
      input(
        c.props.name ?? "",
        (v) => ((c.props.name = v), renderPanel()),
        "text"
      )
    );
  if (c.type === "law") button(box, "Change its rule…", () => MakerUI.open(s));
  if (c.type === "motor" && !ckt.path.length) {
    const el = document.createElement("select");
    for (const o of [{ key: "", name: "its own flywheel" }, ...shafts()])
      el.append(new Option(o.name, o.key, false, o.key === (c.link ?? "")));
    el.onchange = () => {
      c.link = el.value || null;
      linkMachines();
      Frames.wire();
    };
    row("turns", el);
  }
  levelPanel(c, box, button, row);
  gasPanel(c, box, button, row);
  opticPanel(c, box, button, row);
  windPanel(c, row);
  Pumps.panel(c, box, button, row);
  if (Frames.has(c)) Frames.panel(c, box, button, row);
  if (Extra.has(c)) Extra.panel(c, box, button, row);
  Robots.panel(c, box, button, row);
  matterPanel(c, box, button, row);
  if (c.type.startsWith("lev")) levPanel(c, box, button);
  Vacuum.panel(c, box, button);
  box.append(table);
  if (PC16.panel(c, box, button, para));
  else if (c.type === "rom" || c.type === "ram") {
    const el = document.createElement("textarea"),
      w0 = Math.ceil(c.props.D / 4);
    el.rows = 8;
    el.style.cssText = "width:100%;font:12px ui-monospace,Consolas,monospace";
    el.value = Array.from({ length: 2 ** c.props.A }, (_, i) =>
      (c.props.data?.[i] ?? 0).toString(16).padStart(w0, "0")
    ).join(" ");
    el.onchange = () => {
      remember();
      c.props.data = el.value
        .split(/\s+/)
        .filter(Boolean)
        .map((x) => parseInt(x, 16) || 0);
      const S = stateOf(c);
      if (S) S.mem = undefined;
      editedCircuit();
    };
    box.append(
      para("What it holds from the start, in hexadecimal, word 0 first:"),
      el
    );
  }
  const live = document.createElement("div");
  live.className = "live";
  live.id = "cktLive";
  box.append(live);
  const help = CKT_HELP[c.type];
  if (help) box.append(para(help));
  if (c.type.startsWith("lev")) levEquations(c, box);
  Vacuum.equations(c, box);
  // what the chip does stays in sight while its parts are chosen and wired
  if (ckt.path.length && c.type !== "chip")
    Chips.panel(section(`Inside ${s.name}`), s, para, button);
  circuitLive();
  return true;
}
function circuitLive() {
  const el = document.getElementById("cktLive");
  if (!el || ckt.sel.size !== 1) return;
  const c = compBy([...ckt.sel][0]),
    b = ckt.board && ckt.at.get(prefix() + c?.id),
    S = c && stateOf(c);
  if (c?.type.startsWith("lev")) {
    el.textContent = levLive(c).filter(Boolean).join("\n");
    return;
  }
  if (c) Vacuum.live(c);
  if (!b?.n) {
    const lines = [];
    if (c) matterLive(c, S, lines);
    if (c) opticLive(c, lines);
    if (c) hydroLive(c, lines);
    if (c) windLive(c, lines);
    if (c) Pumps.live(c, lines);
    if (c) Frames.live(c, lines);
    if (c) Extra.live(c, lines);
    if (c) Robots.live(c, lines);
    el.textContent = lines.join("\n");
    return;
  }
  const B = ckt.board,
    lines = [];
  if (Circuit.DEV[c.type]) {
    const names = Circuit.namesOf(c);
    b.n.forEach((net, k) =>
      lines.push(
        `${(names[k] ?? "pin " + (k + 1)).padEnd(8)}${net ? short(B.V[net], "V") : "open"}`
      )
    );
  } else if (b.n.length === 2) {
    const v = B.v(b),
      i = B.current(b);
    lines.push(
      `voltage  ${short(v, "V")}`,
      `current  ${short(i, "A")}`,
      `power    ${short(v * i, "W")}`
    );
    lines.push(...CircuitNotes.more(b, v, i));
    if (S.T > 0) lines.push(`heat     ${S.T.toFixed(0)} K`);
    if (S.om !== undefined)
      lines.push(
        `turning  ${S.om.toFixed(2)} rad/s`,
        `torque   ${short(c.props.K * S.y, "N·m")}`
      );
    if (c.type === "solar" || c.type === "ldr")
      lines.push(`light    ${+B.light(b).toPrecision(3)} W/m²`);
  } else if (c.type === "label" || c.type === "ground")
    lines.push(`voltage  ${short(B.V[b.n[0]], "V")}`);
  else {
    const names = CircuitNotes.PINS[c.type];
    B.pinCurrents(b).forEach((i, k) =>
      lines.push(
        `${(names?.[k] ?? `pin ${k + 1}`).padEnd(10)}${short(B.V[b.n[k]], "V").padEnd(9)} ${short(i, "A")}`
      )
    );
    lines.push(...CircuitNotes.more(b));
  }
  Robots.live(c, lines);
  opticLive(c, lines);
  hydroLive(c, lines);
  windLive(c, lines);
  levelLive(c, S, lines);
  matterLive(c, S, lines);
  el.textContent = lines.join("\n");
}
const CKT_HELP = {
  keys: "four arrows and two buttons: 5 V on a pin while it is pressed",
  finger: "says in which cell a finger is, for a computer to read",
  rover: "two driven wheels, a battery and a computer to program",
  armrover: "a rover that carries an arm with a gripper",
  balancer: "stands on two wheels, and falls unless its program holds it up",
  robarm: "two motors in two joints, and a gripper",
  walker: "four legs, each with its own motors",
  strider: "legs of bars that one motor drives",
  battery: "The long line is +.",
  ac: "Its voltage swings from + to − and back, as many times a second as its frequency.",
  resistor:
    "Turns current into heat. The same voltage pushes half the current through twice the resistance.",
  capacitor:
    "Two plates that store charge. No charge crosses the gap, so a steady current stops.",
  inductor:
    "Its field stores energy, and keeps the current from changing at once. Cut the current and it makes a spark.",
  lamp: "Its thread glows from its own heat, and resists far more hot than cold.",
  fuse: "Carries its rated current for ever. Past twice that it melts after a moment, and saves the rest.",
  ammeter:
    "Shows the current through it. Put it in the line: it hardly resists.",
  voltmeter:
    "Shows the voltage between its ends. Put it across a part: it takes hardly any current.",
  ground: "Its wire is called 0 volts. All of them are one wire.",
  ldr: "Light frees charge in it: the brighter, the less it resists.",
  diode: "Lets current through one way, once some 0.6 V push it.",
  led: "A diode that gives light. It wants a resistor in line, or it takes too much.",
  clock: "Goes on and off by itself.",
  not: "On when its input is off.",
  and: "On when both inputs are on.",
  or: "On when at least one input is on.",
  nand: "Off only when both inputs are on. Every other gate can be built from it.",
  nor: "On only when both inputs are off.",
  xor: "On when just one input is on.",
  rom: "Gives the number stored at the address on its left pins.",
  ram: "Keeps numbers: it stores one when told to write, and gives back the one asked for.",
  hex: "Shows the number on its four pins as one digit, 0 to F.",
  screen: "Dots, a row for each number it is sent.",
  high: "Always on: 5 V.",
  solar:
    "The left pin is +. Set the sunlight on the left of the page; lamps nearby count too.",
  teg: "Plutonium's decay heat, turned into current by a thermocouple; what it cannot turn leaves as heat.",
  switch: "Click it to open and close it.",
  button: "On while you hold it.",
  touch: "Closes when a cart, mass or bob comes near.",
  relay:
    "A current through the coil on the left moves the contact on the right.",
  npn: "Left: base. Top: collector. Bottom: emitter.",
  nmos: "Left: gate. Top: drain. Bottom: source.",
  label:
    "Wires with the same name are joined, without a line between them. Inside a chip, a name is a pin.",
  motor: "Choose what it turns. Turned from outside it is a generator.",
  turbine:
    "Falling water pushes its buckets: put it under a tap or a leaking tank.",
  tri: "Drives its output only while “on” is high, so several parts can share one wire.",
  dff: "Top left: data. Bottom left: clock. It takes the data when the clock goes up.",
  probe:
    "Lit while its wire is high. It shows on the front of the chip it is in.",
};

// ---------------------------------------------------------------- the palette
function circuitPalette() {
  const host = document.getElementById("cparts");
  const groups = new Map();
  for (const [type, p] of Object.entries(Circuit.PARTS)) {
    if (type === "chip" || p.hidden) continue;
    if (!groups.has(p.group)) groups.set(p.group, []);
    groups.get(p.group).push([type, p.name]);
  }
  for (const [name, list] of groups) {
    const d = document.createElement("details");
    d.innerHTML = `<summary>${name}</summary>`;
    d.open = name === "Sources" || name === "Basic";
    for (const [type, label] of list) d.append(paletteItem(type, label));
    host.append(d);
  }
  for (const [name, list] of Vacuum.listed) {
    const d = document.createElement("details");
    d.innerHTML = `<summary>${name}</summary>`;
    d.append(...list.map((i) => paletteItem(`bm:${i[0]}`, i[1])));
    host.append(d);
  }
  host.prepend(MakerUI.button());
  const d = document.createElement("details");
  d.id = "chipGroup";
  d.innerHTML = "<summary>Your chips</summary>";
  d.open = true;
  host.append(d);
  try {
    const kept = localStorage.getItem("mech-chips");
    if (kept) unpack(kept, true);
  } catch {
    // an old or broken library: start without it
  }
  chipPalette();
}
function chipPalette() {
  const d = document.getElementById("chipGroup");
  if (!d) return;
  d.querySelectorAll(".part, #newchip").forEach((x) => x.remove());
  if (window.Chips) d.append(Chips.button());
  d.append(paletteItem("pin:in", "Pin in"), paletteItem("pin:out", "Pin out"));
  for (const name of ckt.defs.keys())
    d.append(paletteItem("chip:" + name, name));
}
function paletteItem(type, label) {
  const el = document.createElement("div");
  el.className = "part cpart";
  el.dataset.part = type;
  el.draggable = true;
  const cv = document.createElement("canvas");
  cv.width = 68;
  cv.height = 44;
  const c = cv.getContext("2d", { willReadFrequently: true });
  // drawn smaller until nothing of it touches the edge
  for (let k = 1; k > 0.3; k *= 0.85) {
    c.setTransform(1, 0, 0, 1, 0, 0);
    c.clearRect(0, 0, 68, 44);
    c.setTransform(13 * k, 0, 0, -13 * k, 34, 22);
    paletteDrawing(c, type, 0.13 / k);
    const d = c.getImageData(0, 0, 68, 44).data;
    let out = false;
    for (let x = 0; x < 68; x++)
      out ||= d[4 * x + 3] || d[4 * (43 * 68 + x) + 3];
    if (!out) break;
  }
  const name = document.createElement("div");
  name.textContent = label;
  el.append(cv, name);
  el.addEventListener("dragstart", (e) => {
    e.dataTransfer.setData("text/plain", "c:" + type);
    e.dataTransfer.effectAllowed = "copy";
  });
  // a click puts it in the middle, for those who cannot drag
  el.addEventListener("click", () => placeCircuit(type, Ribbon.middle()));
  return el;
}
function paletteDrawing(c, type, wide) {
  c.save();
  c.lineWidth = wide;
  c.strokeStyle = c.fillStyle = INK;
  c.lineJoin = c.lineCap = "round";
  c.beginPath();
  let kind = type.split(":")[0];
  const look = kind === "chip" && ckt.defs.get(type.slice(5));
  if (look && Circuit.looksLike(look)) kind = look.look;
  if (type === "turbine") {
    c.scale(0.8, 0.8);
    SYM.turbine(c, { props: { Rt: 1.6 * ckt.u } });
  } else if (kind === "pin") {
    const w = type === "pin:in" ? 1 : -1;
    line(c, 1.9 * w, 0, 1.2 * w, 0, 0.5 * w, 0.7, -1.6 * w, 0.7);
    line(c, 1.2 * w, 0, 0.5 * w, -0.7, -1.6 * w, -0.7, -1.6 * w, 0.7);
  } else if (kind === "bm")
    Vacuum.glyph(c, type.slice(3), Vacuum.colour(type.slice(3)));
  else if (SYM[kind]) SYM[kind](c, { props: { name: "x", P: 1, I: 1 } }, null);
  else {
    c.rect(-1.2, -1.1, 2.4, 2.2);
    for (const y of [-0.6, 0, 0.6])
      line(c, -1.8, y, -1.2, y) ?? line(c, 1.2, y, 1.8, y);
  }
  c.stroke();
  c.restore();
}
