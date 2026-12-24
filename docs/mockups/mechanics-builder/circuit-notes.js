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
    asked = 0;
  const name = (c) => Circuit.PARTS[c.type].name.toLowerCase();
  /** every step: how long has a source lost all its voltage inside itself? */
  function step(h) {
    const B = ckt.board;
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
    const out = [...new Set(found.map((x) => x[2]))]
      .slice(0, 4)
      .map((s) => `circuit  ${s}`);
    if (ckt.board && performance.now() - slow < 3000) {
      const f = short(quick.f, "Hz"),
        two = quick.who
          ?.filter((w) => w[1] > 0.1)
          .slice(0, 2)
          .map((w) => name(w[0]));
      out.push(
        quick.source
          ? `circuit  the source swings ${f}, too quick to be followed at this speed: what you see is not its true shape. Slow motion helps`
          : `circuit  ${two.join(" and ")} swing at ${f}, too quick to be followed at this speed: here the swing dies out sooner than it should. Slow motion helps`
      );
    }
    return out;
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
      octx.fillText(word, up ? X - 1.4 * k : X, up ? Y : Y - 1.7 * k);
      octx.restore();
    }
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
  return { step, lines, draw, onto, insert };
})();
