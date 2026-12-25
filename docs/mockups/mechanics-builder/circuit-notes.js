/*
 * What a circuit wants said about it, in plain words and only while it is so: a source that is
 * shorted, two sources that fight, a light that gets more than it can bear, a swing too quick to be
 * followed. And a part that is let go on a wire goes into the wire.
 */
const CircuitNotes = (() => {
  const LONG = 0.2, // seconds that it has to last: a capacitor that fills is a short for a moment
    TUNGSTEN = 3695; // K, where it melts
  const SOURCES = new Set(["battery", "ac"]);
  let found = [],
    slow = -1e9, // when a swing was last too quick, and which
    quick = null,
    asked = 0,
    of = null;
  const name = (c) =>
    (Vacuum.called(c) ?? Circuit.PARTS[c.type].name).toLowerCase();
  /** every step: how long has a source lost all its voltage inside itself? */
  function step(h) {
    const B = ckt.board;
    if (of !== B) [of, slow] = [B, -1e9]; // another circuit
    if (B.behind && performance.now() - asked > 300) {
      asked = performance.now();
      const q = CircuitModes.tooQuick(B, B.finest);
      if (q) [slow, quick] = [asked, q];
    }
    ckt.sources ??= B.comps.filter((c) => SOURCES.has(c.type));
    for (const c of ckt.sources) {
      const e = Math.abs(B.emf(c, B.t)),
        { S } = c;
      if (!e || e < 0.3 * Math.abs(c.props.eps)) continue; // a swing that passes through nought
      S.shorted = Math.abs(B.v(c)) < 0.05 * e ? (S.shorted ?? 0) + h : 0;
    }
  }
  let start = 0, // what was held when it was wired as it is now, less what had gone by then
    fights = new Map();
  const gone = (B) => (B.W ? B.W[0] - B.W[1] - B.W[2] : 0);
  /** a part put in or changed brings its own energy: the books go on from there */
  function rewired() {
    const B = ckt.board;
    fights = new Map();
    start = B ? B.stored() - gone(B) : 0;
  }
  /** where the energy of the sources went */
  function books(B) {
    if (!B.W) return [];
    const [src, heat, shaft] = B.W,
      held = B.stored(),
      most = Math.max(Math.abs(src), Math.abs(heat), held);
    if (!(most > 1e-6)) return [];
    const off = held - gone(B) - start;
    // what comes in stands on the left, what it became on the right
    const come = [],
      became = [`${short(heat, "J")} heat`],
      put = (x, from, to) => {
        if (Math.abs(x) < 1e-4 * most) return;
        if (x > 0) came(come, x, from);
        else came(became, -x, to);
      },
      came = (list, x, what) => list.push(`${short(x, "J")} ${what}`);
    put(src, "from the sources", "back into the sources");
    put(-shaft, "from what moves", "to what moves");
    put(start - held, "that was stored", "stored");
    return [
      `circuit  ${come.join(" + ") || "0 J"} = ${became.join(" + ")}${
        Math.abs(off) > 1e-3 * most ? `, off by ${short(off, "J")}` : ""
      }`,
    ];
  }
  /** outputs of gates that pull one wire two ways, and keep doing so */
  function pulled(B) {
    const out = [];
    if (B.gates.length > 2000) return out; // a computer's buses change hands all the time
    for (let net = 1; net < B.nets; net++) {
      const d = B.drive[net];
      if (d.length < 2) continue;
      const on = d.some(([S, k]) => S.out[k] === 1),
        off = d.some(([S, k]) => S.out[k] === 0),
        n = on && off ? (fights.get(net) ?? 0) + 1 : 0;
      fights.set(net, n);
      if (n < 4) continue;
      const c = B.gates.find((c) => c.nout.includes(net));
      out.push([
        c,
        "two outputs fight",
        `two outputs are on one wire, one says 5 V and the other 0: it stays at ${short(B.V[net], "V")}. Bus drivers take turns on a wire`,
      ]);
    }
    return out;
  }
  /** [part of the board, a word at it, the whole sentence] */
  function look() {
    const B = ckt.board,
      out = [];
    if (!B || !ckt.sources) return out;
    for (const c of ckt.sources) {
      if (!(c.S.shorted > LONG)) continue;
      const i = Math.abs(B.current(c));
      out.push([
        c,
        "short circuit",
        `short circuit: ${short(i, "A")} through the ${name(c)}, and ${short(i * i * c.props.r, "W")} of heat inside it`,
      ]);
    }
    const seen = new Map();
    for (const c of ckt.sources) {
      const [a, b] = c.n,
        key = a < b ? `${a},${b}` : `${b},${a}`,
        o = seen.get(key);
      if (a === b) continue;
      if (!o) {
        seen.set(key, c);
        continue;
      }
      const e = (x) => B.emf(x, B.t) * (x.n[0] < x.n[1] ? 1 : -1),
        off = Math.abs(e(c) - e(o)),
        i = off / (c.props.r + o.props.r);
      if (off > 0.05 * Math.max(Math.abs(e(c)), Math.abs(e(o))))
        out.push([
          c,
          "two sources fight",
          `two sources side by side want ${short(off, "V")} apart: ${short(i, "A")} goes round between them`,
        ]);
    }
    for (const c of B.rest)
      if (c.type === "led" && (c.S.ij ?? 0) > 3 * c.props.I)
        out.push([
          c,
          "too much current",
          `an LED carries ${short(c.S.ij, "A")}, made for ${short(c.props.I, "A")}: a real one would burn out. Put a resistor in line`,
        ]);
      else if (c.type === "lamp" && c.S.T > TUNGSTEN)
        out.push([
          c,
          "too hot",
          `a lamp's thread is at some ${100 * Math.round(c.S.T / 100)} K, and tungsten melts at ${TUNGSTEN} K: a real one would burn out`,
        ]);
    return out;
  }
  /** for the readout beside the sheet */
  function lines() {
    found = look();
    if (!ckt.board) return [];
    found.push(...pulled(ckt.board));
    const out = [...new Set(found.map((x) => x[2]))]
      .slice(0, 4)
      .map((s) => `circuit  ${s}`);
    if (ckt.board && performance.now() - slow < 3000) {
      const f = short(quick.f, "Hz"),
        two = [
          ...new Set(
            quick.who
              ?.filter((w) => w[1] > 0.1)
              .slice(0, 2)
              .map((w) => (w[2] ? "its wheel" : name(w[0])))
          ),
        ].sort((a, b) => (a === "its wheel") - (b === "its wheel"));
      out.push(
        quick.source
          ? `circuit  the source swings ${f}, too quick to be followed at this speed: what you see is not its true shape. Slow motion helps`
          : `circuit  ${two.join(" and ")} ${two[1] ? "swing" : "swings"} at ${f}, too quick to be followed at this speed: here the swing dies out sooner than it should. Slow motion helps`
      );
    }
    return [...books(ckt.board), ...out];
  }
  function draw(m, k) {
    if (k < 5) return;
    for (const [b, word] of found) {
      const c =
        ckt.at?.get(b.id) === b &&
        sheet().comps.find((x) => prefix() + x.id === b.id);
      if (!c) continue;
      const [X, Y] = m.px(c.x, c.y),
        up = (c.r ?? 0) % 2;
      octx.save();
      octx.font = `600 ${Math.max(11, Math.min(15, 0.8 * k))}px system-ui`;
      octx.fillStyle = HIGH;
      octx.textBaseline = "middle";
      // on the side where its value is not written
      octx.textAlign = up ? "right" : "center";
      // clear of the wires that it lies over
      octx.lineWidth = 5;
      octx.lineJoin = "round";
      octx.strokeStyle = "#ffffff";
      octx.strokeText(word, up ? X - 1.4 * k : X, up ? Y : Y - 1.7 * k);
      octx.fillText(word, up ? X - 1.4 * k : X, up ? Y : Y - 1.7 * k);
      octx.restore();
    }
  }

  // ---------------------------------------------------------------- a part by itself
  const PINS = {
    npn: ["base", "collector", "emitter"],
    nmos: ["gate", "drain", "source"],
    relay: ["coil", "coil", "contact", "pulled", "at rest"],
  };
  /** what a cell in this light can do: {open V, shorted A, best W}; dP/dI = 0 between the two */
  function best(b) {
    const B = ckt.board,
      nv = B.nvt(b),
      Is = B.sat(b),
      IL = B.photo(b),
      { r } = b.props,
      v = (i) => nv * Math.log((IL - i) / Is + 1) - i * r;
    if (!(IL > 0)) return null;
    // shorted: v(i) = 0, and v falls all the way
    let [lo, hi] = [0, IL];
    for (let k = 0; k < 80; k++) {
      const m = (lo + hi) / 2;
      v(m) > 0 ? (lo = m) : (hi = m);
    }
    const isc = lo;
    [lo, hi] = [0, isc];
    for (let k = 0; k < 80; k++) {
      const m = (lo + hi) / 2;
      v(m) - m * (nv / (IL - m + Is) + r) > 0 ? (lo = m) : (hi = m);
    }
    return { open: v(0), shorted: isc, most: lo * v(lo) };
  }
  /** more lines for the part that is chosen; v and i of a part with two ends */
  function more(b, v, i) {
    const { S, props: p, type } = b,
      B = ckt.board,
      row = (what, x) => `${what.padEnd(8)} ${x}`;
    switch (type) {
      case "battery":
      case "ac": {
        const e = B.emf(b, B.t),
          out = -e * i;
        return [
          row(out < 0 ? "takes in" : "makes", short(Math.abs(out), "W")),
          row("lost in", `${short(i * i * p.r, "W")} in its own resistance`),
        ];
      }
      case "capacitor":
        return [
          row("charge", short(p.C * v, "C")),
          row("holds", short(0.5 * p.C * v * v, "J")),
        ];
      case "coil":
      case "inductor":
        return [
          row("holds", short(0.5 * p.L * i * i, "J")),
          ...CoilFields.partners(b.id).map(([id, M, k]) =>
            row(
              "shares",
              `${(100 * k).toFixed(1)} % of its flux with the ${name(ckt.at.get(id))}, M = ${short(M, "H")}`
            )
          ),
          ...(S.emf
            ? [row("magnet", `${short(S.emf, "V")} from one that moves by`)]
            : []),
        ];
      case "fuse":
        return [
          S.blown
            ? "melted: reset to have it whole again"
            : row(
                "its wire",
                `${(100 * S.hot).toFixed(0)} % of the way to melting`
              ),
        ];
      case "solar": {
        const q = best(b);
        return q
          ? [
              row("open", short(q.open, "V")),
              row("shorted", short(q.shorted, "A")),
              row(
                "at best",
                `${short(q.most, "W")}, fill factor ${(q.most / (q.open * q.shorted)).toFixed(2)}`
              ),
            ]
          : ["no light on it"];
      }
      case "motor":
      case "turbine":
      case "windmill": {
        const own = p.K * S.om,
          shaft = own * i,
          in_ = v * i,
          out = [row("its own", `${short(own, "V")} from turning`)];
        if (shaft > 0 && in_ > 1e-9)
          out.push(
            row(
              "works as",
              `a motor, ${((100 * shaft) / in_).toFixed(0)} % to the shaft`
            )
          );
        else if (shaft < -1e-9 && in_ < 0)
          out.push(
            row(
              "works as",
              `a generator, ${((100 * in_) / shaft).toFixed(0)} % to the wires`
            )
          );
        else if (shaft < -1e-9)
          out.push(row("works as", "a brake: both sides make heat"));
        return out;
      }
      case "npn": {
        const on = S.be > 0.4,
          full = on && S.bc > 0.4;
        return [
          !(S.ic > 1e-7)
            ? "shut: no current is let through"
            : full
              ? `full on: ${short(B.V[b.n[1]] - B.V[b.n[2]], "V")} left across it, and more at the base changes little`
              : `amplifies: ${(S.ic / S.ib).toFixed(0)} times the base's current`,
        ];
      }
      case "nmos": {
        const over = (S.vds >= 0 ? S.vgs : S.vgs - S.vds) - p.Vt;
        return [
          over <= 0
            ? `shut: the gate is ${short(-over, "V")} below its threshold`
            : Math.abs(S.vds) < over
              ? `open like a resistance of ${short(1 / (p.k * (over - Math.abs(S.vds) / 2)), "Ω")}`
              : "full: the gate alone sets the current, whatever the drain's voltage",
        ];
      }
      case "relay":
        return [
          `its coil ${S.on ? "holds the contact" : "lets the contact rest"}`,
        ];
    }
    return [];
  }

  // ---------------------------------------------------------------- into a wire
  /**
   * The wire a part would go into where it lies: {W, x, y, r, near, far}, or null. Only a part with
   * two ends that no wire holds yet, on a straight stretch that has room for it.
   */
  function onto(c) {
    const s = sheet(),
      pins = Circuit.pinsOf(c);
    if (pins.length !== 2 || c.type === "chip" || Hydro.has(c)) return null;
    if (pins[0][1] || pins[1][1] || pins[0][0] !== -pins[1][0]) return null;
    if (s.wires.some((W) => W[0][0] === c.id || W[1][0] === c.id)) return null;
    const half = Math.abs(pins[0][0]) * ckt.u;
    let best = null,
      bd = 0.8 * ckt.u;
    for (const W of s.wires) {
      if (Hydro.net.hoses.has(W)) continue;
      const path = wirePath(W);
      if (!path) continue;
      for (let i = 1; i < path.length; i++) {
        const [ax, ay] = path[i - 1],
          [bx, by] = path[i],
          L = Math.hypot(bx - ax, by - ay);
        if (L < 2 * half - 1e-6) continue;
        const [ex, ey] = [(bx - ax) / L, (by - ay) / L],
          at = (c.x - ax) * ex + (c.y - ay) * ey,
          off = Math.abs((c.x - ax) * ey - (c.y - ay) * ex);
        if (off >= bd || at < 0 || at > L) continue;
        const d = Math.max(half, Math.min(L - half, at));
        bd = off;
        best = { W, x: ax + d * ex, y: ay + d * ey, ex, ey };
      }
    }
    if (!best) return null;
    // turned along the wire, as little as it takes
    for (const more of [0, 3, 1, 2]) {
      const r = ((c.r ?? 0) + more) % 4,
        [px, py] = turned({ ...c, r }, pins[1]),
        along = px * best.ex + py * best.ey;
      if (Math.abs(along) < Math.hypot(px, py) - 1e-6) continue;
      return { ...best, r, far: along > 0 ? 1 : 0 };
    }
    return null;
  }
  /** puts it in; true if there was a wire */
  function insert(c) {
    const t = onto(c);
    if (!t) return false;
    const { wires } = sheet(),
      { W, far } = t;
    Object.assign(c, { x: t.x, y: t.y, r: t.r });
    wires.splice(
      wires.indexOf(W),
      1,
      [W[0], [c.id, 1 - far]],
      [[c.id, far], W[1]]
    );
    return true;
  }
  return { PINS, more, best, step, lines, rewired, draw, onto, insert };
})();
