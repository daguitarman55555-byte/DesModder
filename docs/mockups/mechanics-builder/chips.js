/*
 * Building in layers: gates wired on a sheet become a chip, chips become a bigger chip, and so on
 * up to a computer (Rafael, 2026-12-22). What the well-known ones do, and this does too:
 * - marked pins for what goes in and what comes out (Digital Logic Sim, Turing Complete);
 * - a truth table as the proof that it works (NandGame, Nand to Tetris);
 * - one drawing for all copies, which can be opened while it runs (Logisim);
 * and one thing of its own: there is no other window. Zoom in on a chip and its inside appears;
 * zoom further and you are in it; zoom out and it closes into a chip again.
 */
window.Chips = (() => {
  const clamp = (x, a = 0, b = 1) => Math.max(a, Math.min(b, x));

  // ---------------------------------------------------------------- where a sheet lies in its chip
  /** a sheet's own size; one with little on it still counts as a page */
  function pageOf(def) {
    const b = circuitBox(def),
      any = Number.isFinite(b[0]),
      cx = any ? (b[0] + b[1]) / 2 : 0,
      cy = any ? (b[2] + b[3]) / 2 : 0,
      w = Math.max(any ? b[1] - b[0] : 0, 22 * ckt.u),
      h = Math.max(any ? b[3] - b[2] : 0, 12 * ckt.u);
    return { cx, cy, w, h };
  }
  /** the sheet's page, and how much smaller it is drawn inside the chip's outline */
  function fitOf(chip) {
    const p = pageOf(chip.props.def),
      [hx, hy] = sizeOf(chip);
    return {
      ...p,
      s: 0.86 * Math.min((2 * hx * ckt.u) / p.w, (2 * hy * ckt.u) / p.h),
    };
  }
  const within = (m, c, f) => ({
    px: (x, y) => m.px(c.x + (x - f.cx) * f.s, c.y + (y - f.cy) * f.s),
    scale: m.scale * f.s,
    dt: m.dt,
  });
  const around = (m, c, f) => ({
    px: (x, y) => m.px(f.cx + (x - c.x) / f.s, f.cy + (y - c.y) / f.s),
    scale: m.scale / f.s,
    dt: m.dt,
  });
  /** how much of the window a page fills */
  const cover = (f, scale) =>
    Math.max(
      (f.w * scale) / calcHost.clientWidth,
      (f.h * scale) / calcHost.clientHeight
    );

  /** the wires and parts of the open sheet, without charges and machines */
  function drawSheet(m) {
    const s = sheet(),
      k = ckt.u * m.scale,
      B = ckt.board,
      looks = [[], [], []];
    for (const W of s.wires) {
      const path = wirePath(W, s);
      if (!path) continue;
      const net = B ? netOf(W[0]) : 0;
      looks[net && B.plain[net] ? (B.lv[net] ? 2 : 1) : 0].push(path);
    }
    const lw = Math.max(0.5, Math.min(2, k * 0.1));
    [INK, LOW, HIGH].forEach((colour, i) => {
      octx.beginPath();
      for (const p of looks[i])
        p.forEach((q, j) => octx[j ? "lineTo" : "moveTo"](...m.px(...q)));
      octx.strokeStyle = colour;
      octx.lineWidth = lw;
      octx.stroke();
    });
    for (const c of s.comps) drawComp(m, c, k);
  }
  /** near enough, a chip shows what is in it */
  function drawInside(m, c) {
    const [hx, hy] = sizeOf(c),
      wide = 2 * Math.max(hx, hy) * ckt.u * m.scale;
    if (wide < 90 || !c.props.def.comps.length) return;
    const f = fitOf(c),
      // a chip with a picture on it keeps it until one is close
      late = c.props.def.view ? 0.4 : 0.14,
      a = clamp((cover(f, m.scale * f.s) - late) / 0.12);
    if (!a) return;
    const [x, y] = m.px(c.x - hx * ckt.u, c.y + hy * ckt.u);
    octx.save();
    octx.globalAlpha *= a;
    octx.fillStyle = "#fffefb";
    octx.fillRect(
      x + 2,
      y + 2,
      2 * hx * ckt.u * m.scale - 4,
      2 * hy * ckt.u * m.scale - 4
    );
    ckt.path.push({ chip: c });
    try {
      drawSheet(within(m, c, f));
    } finally {
      ckt.path.pop();
      octx.restore();
    }
  }
  /** what is around the open sheet: its chip's outline, and beyond that the sheet it stands on */
  function drawAround(m) {
    const { chip } = ckt.path.at(-1);
    // shown being built, a sheet has no chip round it yet
    if (!chip.id) {
      octx.fillStyle = "#fffefb";
      octx.fillRect(0, 0, calcHost.clientWidth, calcHost.clientHeight);
      return;
    }
    const f = fitOf(chip),
      far = clamp((0.8 - cover(f, m.scale)) / 0.16),
      M = around(m, chip, f);
    const paper = (a) => {
      octx.save();
      octx.globalAlpha = a;
      octx.fillStyle = "#fffefb";
      octx.fillRect(0, 0, calcHost.clientWidth, calcHost.clientHeight);
      octx.restore();
    };
    if (far) {
      if (ckt.path.length > 1) paper(1);
      const p = ckt.path.pop();
      try {
        drawSheet(M);
      } finally {
        ckt.path.push(p);
      }
    }
    paper(1 - far);
    const [hx, hy] = sizeOf(chip),
      [x, y] = M.px(chip.x - hx * ckt.u, chip.y + hy * ckt.u),
      w = 2 * hx * ckt.u * M.scale,
      h = 2 * hy * ckt.u * M.scale;
    octx.fillStyle = "#fffefb";
    octx.strokeStyle = "#a0aec0";
    octx.lineWidth = 2;
    octx.beginPath();
    octx.roundRect(x, y, w, h, 8);
    octx.fill();
    octx.stroke();
  }
  /** the machines behind an open sheet, where they really are */
  function world(m) {
    if (ckt.path.length !== 1 || !ckt.path[0].chip.id || show) return m;
    const { chip } = ckt.path[0],
      f = fitOf(chip);
    return cover(f, m.scale) < 0.8
      ? { ...around(m, chip, f), M: m.M, far: true }
      : m;
  }

  // ---------------------------------------------------------------- going in and out
  let move = null;
  /** the same window, in the sheet's own measure */
  const inwards = (v, c, f) => [
    f.cx + (v[0] - c.x) / f.s,
    f.cx + (v[1] - c.x) / f.s,
    f.cy + (v[2] - c.y) / f.s,
    f.cy + (v[3] - c.y) / f.s,
  ];
  const outwards = (v, c, f) => [
    c.x + (v[0] - f.cx) * f.s,
    c.x + (v[1] - f.cx) * f.s,
    c.y + (v[2] - f.cy) * f.s,
    c.y + (v[3] - f.cy) * f.s,
  ];
  /** the window that shows a whole page, clear of the buttons */
  function whole(def) {
    const p = pageOf(def),
      a = calcHost.clientWidth / calcHost.clientHeight,
      w = Math.max(p.w * 1.14, p.h * 1.3 * a);
    return [
      p.cx - w / 2,
      p.cx + w / 2,
      p.cy - w / a / 2 - p.h * 0.03,
      p.cy + w / a / 2 - p.h * 0.03,
    ];
  }
  const glide = (to, secs = 0.6) => {
    move = { from: [...view], to, t: 0, secs };
  };
  /** does opening this change what has to be worked out? */
  const matters = (chip) =>
    chip.props.def.fast ||
    chip.S?.live ||
    ckt.at?.has(prefix().replace(/\/$/, "") + "/=") ||
    (ckt.path.length === 1 && loose(chip).length);
  function enter(chip) {
    const f = fitOf(chip);
    ckt.path.push({ chip, view: [...view] });
    ckt.sel.clear();
    ckt.selWire = null;
    fitBounds(inwards(view, chip, f));
    document.getElementById("hint").style.display = "none";
    if (matters(chip)) rewire();
    bar();
    renderPanel();
  }
  function leave() {
    const p = ckt.path.pop();
    if (!ckt.path.length) document.getElementById("hint").style.display = "";
    refreshChip(p.chip.props.def);
    rewire();
    ckt.sel = new Set([p.chip.id]);
    fitBounds(outwards(view, p.chip, fitOf(p.chip)));
    keepChips();
    chipPalette();
    bar();
    renderPanel();
    return p;
  }
  /** the same chips open again, once undo has put back the parts they were */
  function reopen(path) {
    for (const p of path) {
      const chip = sheet().comps.find(
        (c) => c.type === "chip" && c.id === p.chip.id
      );
      if (!chip) {
        // it is gone, or not there yet: back to the sheet it was on
        fitBounds(p.view);
        break;
      }
      ckt.path.push({ chip, view: p.view });
    }
    if (!ckt.path.length) document.getElementById("hint").style.display = "";
    bar();
  }
  openChip = (chip) => {
    enter(chip);
    glide(whole(chip.props.def));
  };
  closeChip = () => {
    if (!ckt.path.length) return;
    const p = leave();
    glide(p.view, 0.7);
  };
  function step(real) {
    if (move) {
      const { from: a, to: b } = move;
      move.t += real;
      const u = Math.min(1, move.t / move.secs),
        e = u * u * (3 - 2 * u),
        wa = a[1] - a[0],
        wb = b[1] - b[0],
        w = wa * (wb / wa) ** e,
        // the point that stays put while the window grows is the same all the way
        r = Math.abs(wa / wb - 1) > 1e-3 ? (w - wb) / (wa - wb) : 1 - e,
        h = (w * calcHost.clientHeight) / calcHost.clientWidth,
        x = (b[0] + b[1]) / 2 + ((a[0] + a[1] - b[0] - b[1]) / 2) * r,
        y = (b[2] + b[3]) / 2 + ((a[2] + a[3] - b[2] - b[3]) / 2) * r;
      fitBounds([x - w / 2, x + w / 2, y - h / 2, y + h / 2]);
      if (u === 1) move = null;
      return;
    }
    if (cdrag || show || window.Assemble?.on) return;
    const px = calcHost.clientWidth / (view[1] - view[0]);
    if (ckt.path.length) {
      const { chip } = ckt.path.at(-1);
      if (!chip.id) return;
      if (cover(pageOf(chip.props.def), px) < 0.42) return leave();
    }
    into(px);
  }
  /** the chip that fills most of the window, once its inside is large enough to work in */
  function into(px) {
    for (const c of sheet().comps) {
      if (c.type !== "chip") continue;
      const [hx, hy] = sizeOf(c),
        seen = (a, b, x, h) =>
          Math.min(b, x + h * ckt.u) - Math.max(a, x - h * ckt.u),
        w = seen(view[0], view[1], c.x, hx),
        h = seen(view[2], view[3], c.y, hy);
      if (
        w <= 0 ||
        h <= 0 ||
        w * h < 0.3 * (view[1] - view[0]) * (view[3] - view[2])
      )
        continue;
      const f = fitOf(c);
      if (cover(f, px * f.s) > 0.62) return enter(c);
    }
  }

  // Desmos pulls its zoom towards the origin, which means nothing on a sheet
  window.addEventListener(
    "wheel",
    (e) => {
      if (!calcHost.contains(e.target)) return;
      const m = toMath(e);
      if (show) return;
      // the open sheet zooms faster than the way into a chip, about the pointer and not the origin
      const open =
        !ckt.path.length &&
        !ckt.comps.some((c) => c.type === "chip" && inside(c, [m.x, m.y]));
      e.preventDefault();
      e.stopPropagation();
      if (move) return;
      if (open && e.deltaY > 0 && view[1] - view[0] > 4000) return;
      const d = e.deltaMode ? e.deltaY * 30 : e.deltaY,
        k = Math.exp(clamp(d, -240, 240) * (open ? 0.0019 : 0.0012)),
        about = (x, o) => o + (x - o) * k;
      fitBounds([
        about(view[0], m.x),
        about(view[1], m.x),
        about(view[2], m.y),
        about(view[3], m.y),
      ]);
    },
    { capture: true, passive: false }
  );

  // ---------------------------------------------------------------- pins, and trying a chip out
  const portsIn = (def) => Circuit.chipPorts(def);
  const pinAtPort = (def, p) => def.comps.find((c) => c.id === p.at[0]);
  const isIn = (def, p) => {
    const L = pinAtPort(def, p);
    return L?.props.pin ? L.props.pin === "in" : p.side < 0;
  };
  /** the pins that nothing outside drives: the ones you can switch by hand */
  function loose(chip) {
    const { def } = chip.props;
    return portsIn(def)
      .map((p, k) => ({ p, k }))
      .filter(
        ({ p, k }) =>
          pinAtPort(def, p)?.props.pin === "in" &&
          !ckt.wires.some((W) =>
            [W[0], W[1]].some((e) => e[0] === chip.id && e[1] === k)
          )
      );
  }
  /** hands for those pins, for the board (circuit.js, rewire) */
  function hands() {
    const chip = ckt.path[0]?.chip,
      out = { comps: [], wires: [] };
    if (!chip?.id || !ckt.comps.includes(chip)) return out;
    for (const { p, k } of loose(chip)) {
      const id = `_hand${k}`;
      out.comps.push({
        id,
        type: "hand",
        props: { on: chip.tests?.[p.name] ?? 0 },
      });
      out.wires.push([
        [id, 0],
        [chip.id, k],
      ]);
    }
    return out;
  }
  function setPins(vals) {
    const chip = ckt.path[0].chip;
    chip.tests = { ...chip.tests, ...vals };
    for (const { p, k } of loose(chip)) {
      const h = ckt.at.get(`_hand${k}`);
      if (!h) continue;
      h.props.on = chip.tests[p.name] ?? 0;
      ckt.board.wake(h);
    }
    ckt.board.changed();
    if (!playing) ckt.board.logic(4000);
  }
  /** a click on an input pin */
  function toggle(c) {
    const chip = ckt.path[0]?.chip;
    if (!chip) return;
    const name = c.props.name;
    if (ckt.path.length > 1 || !loose(chip).some(({ p }) => p.name === name))
      return toast(`“${name}” gets its signal from outside this chip.`);
    setPins({ [name]: chip.tests?.[name] ? 0 : 1 });
  }
  const NAMES = {
    in: [..."ABCDEFGH"],
    out: [..."QRSTUVW"],
  };
  function addPin(kind, m) {
    const s = sheet(),
      had = new Set(s.comps.map((c) => c.props.name)),
      name =
        NAMES[kind].find((x) => !had.has(x)) ??
        upTo(99, (i) => (kind === "in" ? "I" : "O") + i).find(
          (x) => !had.has(x)
        );
    if (!m) {
      const p = pageOf(s),
        mine = s.comps.filter((c) => c.props.pin === kind),
        far = kind === "in" ? -1 : 1;
      m = {
        x: mine[0]?.x ?? p.cx + far * (p.w / 2 - 3 * ckt.u),
        y: mine.length
          ? Math.min(...mine.map((c) => c.y)) - 3 * ckt.u
          : p.cy + (kind === "in" ? 2 * ckt.u : 0),
      };
    }
    return addComp("label", snap(m.x), snap(m.y), {
      name,
      pin: kind,
      side: kind === "in" ? -1 : 1,
    });
  }
  /** a group that becomes a chip: what nothing in it drives goes in, the rest comes out */
  function direct(def) {
    const comps = def.comps.map((c) => ({ ...c, S: undefined })),
      B = new Circuit.Board(comps, def.wires, {
        raw: true,
        sun: 0,
        light: () => 0,
        touched: () => false,
      }),
      had = new Set(def.comps.map((c) => c.props.name));
    for (const c of def.comps) {
      const name = c.type === "label" && c.props.name;
      if (!name || name[0] === "_" || c.props.pin) continue;
      const net = B.comps.find((o) => o.id === c.id).n[0],
        kind = B.drive[net].length ? "out" : "in";
      // a wire that several drive is a bus: it goes both ways
      if (B.drive[net].length > 1 && B.fan[net].length) continue;
      Object.assign(c.props, { pin: kind, side: kind === "in" ? -1 : 1 });
      if (!/^p\d+$/.test(name)) continue;
      const next = NAMES[kind].find((x) => !had.has(x));
      if (next) had.add((c.props.name = next));
    }
  }
  /** a pin as a tag that points the way its signal goes; lit when it is on */
  function drawPin(m, c, k) {
    const [x, y] = m.px(c.x, c.y),
      net = ckt.board && netOf([c.id, 0]),
      on = net && ckt.board.V[net] > 2.5,
      dir = c.props.pin === "in" ? -1 : 1,
      w = Math.max(1.7, 0.55 * c.props.name.length + 0.9) * k,
      h = 0.75 * k,
      a = x + dir * 0.35 * k;
    octx.beginPath();
    octx.moveTo(x, y);
    octx.lineTo(a, y);
    octx.strokeStyle = on ? HIGH : LOW;
    octx.lineWidth = Math.max(0.6, Math.min(2.4, k * 0.12));
    octx.stroke();
    octx.beginPath();
    if (dir < 0) {
      // in: its point is at the wire
      octx.moveTo(a, y);
      octx.lineTo(a - 0.6 * k, y - h);
      octx.lineTo(a - w - 0.6 * k, y - h);
      octx.lineTo(a - w - 0.6 * k, y + h);
      octx.lineTo(a - 0.6 * k, y + h);
    } else {
      octx.moveTo(a, y - h);
      octx.lineTo(a + w, y - h);
      octx.lineTo(a + w + 0.6 * k, y);
      octx.lineTo(a + w, y + h);
      octx.lineTo(a, y + h);
    }
    octx.closePath();
    octx.fillStyle = on ? "#ff7a5c" : "#eef2f6";
    octx.fill();
    octx.strokeStyle = ckt.sel.has(c.id) ? SEL : INK;
    octx.lineWidth = Math.max(0.6, Math.min(2, k * 0.09));
    octx.stroke();
    if (k < 5) return;
    octx.fillStyle = INK;
    octx.font = `600 ${Math.min(17, 0.95 * k)}px system-ui`;
    octx.textAlign = "center";
    octx.textBaseline = "middle";
    octx.fillText(
      c.props.name,
      a + dir * (w / 2 + (dir < 0 ? 0.6 * k : 0)),
      y + 0.05 * k
    );
  }

  // ---------------------------------------------------------------- what a chip does, as a table
  const GATES = {
    10: "not",
    "01": "buffer",
    "0001": "and",
    "0111": "or",
    1110: "nand",
    1000: "nor",
    "0110": "xor",
  };
  const size = (def) =>
    def.comps.reduce(
      (n, c) => n + (c.type === "chip" ? size(c.props.def) : 1),
      0
    );
  const text = (def) =>
    JSON.stringify([
      def.comps.map((c) => [
        c.id,
        c.type,
        c.type === "chip" ? text(c.props.def) : c.props,
      ]),
      def.wires,
    ]);
  const plainOf = (def) => ({
    ...def,
    fast: undefined,
    comps: def.comps.map(({ S, n, ins, vin, ...c }) => c),
  });
  /**
   * Every combination of the inputs, tried on a copy of its own: up the list and down again. If
   * an output depends on which way, the chip remembers something, and no table can say it.
   */
  function table(def) {
    const ports = portsIn(def),
      ins = ports.filter((p) => isIn(def, p)),
      outs = ports.filter((p) => !isIn(def, p));
    if (!ins.length || !outs.length || ins.length > 4 || size(def) > 400)
      return null;
    if (ports.some((p) => !pinAtPort(def, p)?.props.pin)) return null;
    const key = text(def);
    if (def.tab?.key === key) return def.tab;
    const comps = [
        { id: "x", type: "chip", props: { def: plainOf(def) } },
        ...ins.map((p, i) => ({ id: "h" + i, type: "hand", props: { on: 0 } })),
      ],
      B = new Circuit.Board(
        comps,
        ins.map((p, i) => [
          ["h" + i, 0],
          ["x", ports.indexOf(p)],
        ]),
        { sun: 0, light: () => 0, touched: () => false }
      ),
      nets = outs.map((p) => {
        const [id, k] = B.deep(["x", ports.indexOf(p)]);
        return B.comps.find((c) => c.id === id).n[k];
      }),
      n = 2 ** ins.length;
    let unclear = false;
    const row = (r) => {
      ins.forEach((p, i) => {
        const h = comps[i + 1];
        h.props.on = (r >> (ins.length - 1 - i)) & 1;
        B.wake(h);
      });
      B.changed();
      B.logic(4000);
      if (B.solved.length)
        for (let i = 0; i < 6; i++) {
          B.step(1e-4);
          B.logic(4000);
        }
      return nets.map((net) => {
        const v = B.V[net];
        if (v > 1.5 && v < 3.5) unclear = true;
        return v > 2.5 ? 1 : 0;
      });
    };
    const up = upTo(n, row),
      down = upTo(n, (i) => row(n - 1 - i)).reverse(),
      memory = up.some((o, i) => o.join() !== down[i].join());
    def.tab = {
      key,
      ins: ins.map((p) => p.name),
      outs: outs.map((p) => p.name),
      rows: up,
      memory,
      unclear,
      same:
        !memory && outs.length === 1 && ins.length < 3
          ? GATES[up.map((o) => o[0]).join("")]
          : undefined,
    };
    return def.tab;
  }
  const analog = (def) =>
    def.comps.some((c) =>
      c.type === "chip"
        ? analog(c.props.def)
        : ["nmos", "npn", "resistor", "diode"].includes(c.type)
    );
  /** the names already say which gate; "a" or "an" before it */
  const called = (g) =>
    (/^(and|or|xor)$/.test(g) ? "an " : "a ") + g.toUpperCase();
  function panel(c, def, para, button) {
    if (def.says && !def.kit) {
      const pre = document.createElement("pre");
      pre.className = "says";
      pre.textContent = def.says;
      c.append(pre);
      button(c, "Change what it does…", () => MakerUI.open(def));
    }
    // a rule for currents has no rows of 0 and 1, and a clocked part has more than one row can say
    if (def.comps.some((k) => k.type === "law")) return;
    const T = def.comps.some((k) => k.type === "dff")
      ? { memory: true }
      : table(def);
    if (!T) return;
    if (T.memory) {
      c.append(
        para(
          "It remembers: the same inputs can give different outputs, depending on what came before. So it has no truth table."
        )
      );
      return;
    }
    const el = document.createElement("table");
    el.className = "truth";
    const tr = (cells, tag) => {
      const r = document.createElement("tr");
      cells.forEach((x, i) => {
        const d = document.createElement(tag);
        d.textContent = x;
        if (i === T.ins.length) d.className = "first";
        if (x === 1) d.classList.add("on");
        r.append(d);
      });
      el.append(r);
      return r;
    };
    tr([...T.ins, ...T.outs], "th");
    T.rows.forEach((o, r) => {
      const bits = T.ins.map((_, i) => (r >> (T.ins.length - 1 - i)) & 1),
        q = tr([...bits, ...o], "td");
      q.dataset.row = r;
      q.title = "Set the inputs to this row";
      q.onclick = () =>
        ckt.path.length === 1 &&
        setPins(Object.fromEntries(T.ins.map((x, i) => [x, bits[i]])));
    });
    c.append(el);
    if (T.unclear)
      c.append(
        para("In some rows an output is between 0 and 1: check its wiring.")
      );
    else if (T.same && T.same !== "buffer") {
      c.append(para(`This does what ${called(T.same)} gate does.`));
      if (def.look !== T.same)
        button(c, `Draw it as ${called(T.same)}`, () => {
          remember();
          def.look = T.same;
          changed();
        });
    }
    if (analog(def) && !T.unclear) {
      const l = document.createElement("label"),
        b = document.createElement("input");
      l.className = "inline";
      b.type = "checkbox";
      b.checked = !!def.fast;
      b.onchange = () => {
        remember();
        def.fast = b.checked ? fastOf(T) : undefined;
        changed();
      };
      l.append(b, " Work it out from this table, so thousands can run");
      c.append(l);
      c.append(
        para(
          "Its transistors still run in the copy you look into. Leave this off if it drives a motor or a lamp: the table knows on and off, not how much current it can give."
        )
      );
    }
  }
  const fastOf = (T) =>
    T.same && T.same !== "buffer"
      ? { type: T.same }
      : {
          type: "table",
          n: T.ins.length,
          rows: T.rows,
        };
  const changed = () => {
    rewire();
    chipPalette();
    keepChips();
    renderPanel();
  };
  /** the row the open chip is in now */
  function lightRow() {
    const el = document.querySelector("table.truth");
    if (!el) return;
    const def = ckt.path.length ? sheet() : compBy([...ckt.sel][0])?.props.def,
      T = def?.tab;
    if (!T) return;
    let r = 0;
    for (const p of portsIn(def).filter((q) => isIn(def, q))) {
      const pre = ckt.path.length ? prefix() : [...ckt.sel][0] + "/",
        net = ckt.at?.get(pre + p.at[0])?.n?.[0];
      r = 2 * r + (net && ckt.board.V[net] > 2.5 ? 1 : 0);
    }
    for (const q of el.querySelectorAll("tr[data-row]"))
      q.classList.toggle("now", +q.dataset.row === r);
  }

  // ---------------------------------------------------------------- a new chip, and its sheet's own bar
  /** the nearest place to a point where a chip covers nothing */
  function free(x, y) {
    const d = 9 * ckt.u,
      taken = (X, Y) =>
        sheet().comps.some((c) => {
          const [hx, hy] = sizeOf(c);
          return (
            Math.abs(c.x - X) < (hx + 3.5) * ckt.u &&
            Math.abs(c.y - Y) < (hy + 3) * ckt.u
          );
        });
    for (let r = 0; r < 8; r++)
      for (let k = 0; k < Math.max(1, 8 * r); k++) {
        const a = (2 * Math.PI * k) / Math.max(1, 8 * r),
          X = x + r * d * Math.cos(a),
          Y = y + r * d * Math.sin(a);
        if (!taken(X, Y)) return [X, Y];
      }
    return [x, y];
  }
  function make(name) {
    let i = 1;
    while (!name || ckt.defs.has(name)) name = `Chip ${i++}`;
    remember();
    const def = { name, comps: [], wires: [], ports: [] };
    ckt.defs.set(name, def);
    // in the middle, or beside what is there already
    const [X, Y] = free((view[0] + view[1]) / 2, (view[2] + view[3]) / 2),
      c = addComp("chip", snap(X), snap(Y), { def });
    ckt.path.push({ chip: c, view: [...view] });
    addPin("in", { x: -8 * ckt.u, y: 2 * ckt.u });
    addPin("in", { x: -8 * ckt.u, y: -2 * ckt.u });
    addPin("out", { x: 8 * ckt.u, y: 0 });
    ckt.path.pop();
    def.ports = portsOf(def);
    selected = null;
    rewire();
    chipPalette();
    if (!playing) {
      playing = true;
      syncPlay();
    }
    openChip(c);
    return c;
  }
  function rename(def, name) {
    if (!name || name === def.name) return;
    if (ckt.defs.has(name)) return toast(`There is a chip “${name}” already.`);
    remember();
    const all = [...ckt.defs];
    ckt.defs.clear();
    for (const [k, d] of all) ckt.defs.set(d === def ? name : k, d);
    def.name = name;
    changed();
  }
  const css = document.createElement("style");
  css.textContent = `
    #sheetbar{position:absolute;left:50%;bottom:16px;transform:translateX(-50%);z-index:29;display:flex;align-items:center;
      gap:8px;max-width:96%;padding:7px 9px;border-radius:10px;background:#fff;border:1px solid #cbd5e0;
      font:500 14px/1.3 system-ui,sans-serif;box-shadow:0 4px 16px rgba(26,32,44,.16)}
    #sheetbar button{border:1px solid #cbd5e0;border-radius:6px;background:#fff;padding:5px 9px;font:inherit;cursor:pointer;white-space:nowrap}
    #sheetbar button:hover{background:#f1f5f9} #sheetbar button.main{background:#2563eb;border-color:#2563eb;color:#fff}
    #sheetbar .crumb{border:0;padding:5px 2px;color:#2b6cb0} #sheetbar input{width:120px;padding:5px 7px;border:1px solid #cbd5e0;border-radius:6px;font:600 14px system-ui}
    #sheetbar i{color:#a0aec0;font-style:normal}
    #newchip{grid-column:1/-1;width:100%;padding:8px;border:1px dashed #90a4c0;border-radius:8px;background:#f7faff;color:#2b6cb0;font:600 13px system-ui;cursor:pointer}
    #newchip:hover{background:#ebf4ff}
    #makepart{grid-column:1/-1;width:100%;margin:4px 0 8px;padding:9px;border:0;border-radius:8px;background:#2563eb;color:#fff;font:600 13px system-ui;cursor:pointer}
    #makepart:hover{background:#1d4ed8}
    pre.says{margin:6px 0;padding:8px;background:#f5f7fa;border-radius:6px;font:12px/1.45 ui-monospace,Consolas,monospace;white-space:pre-wrap;max-height:220px;overflow:auto}
    #maker{width:min(640px,94vw);max-height:92vh;padding:20px;border:0;border-radius:14px;box-shadow:0 20px 60px rgba(20,30,50,.3);font:14px/1.45 system-ui;color:#1a202c}
    #maker::backdrop{background:rgba(20,30,50,.35)}
    #maker h2{margin:0 0 12px;font-size:18px}
    #maker button{padding:7px 12px;border:1px solid #cbd5e0;border-radius:8px;background:#fff;color:#1a202c;font:inherit;cursor:pointer}
    #maker button:hover{background:#f1f5f9}
    #maker button.primary{background:#2563eb;border-color:#2563eb;color:#fff;font-weight:600}
    #maker button:disabled{opacity:.45;cursor:default}
    #maker .mkKinds{display:grid;grid-template-columns:1fr 1fr;gap:8px;margin-bottom:12px}
    #maker .mkKinds[hidden]{display:none}
    #maker [aria-pressed=true]{border-color:#2563eb;background:#eff6ff;font-weight:600}
    #maker textarea,#maker pre{display:block;box-sizing:border-box;width:100%;margin:4px 0 8px;padding:10px;border:1px solid #cbd5e0;border-radius:8px;font:13px/1.5 ui-monospace,Consolas,monospace;resize:vertical}
    #maker pre{background:#f5f7fa;border:0;white-space:pre-wrap;max-height:150px;overflow:auto}
    #maker pre[hidden],#maker canvas[hidden]{display:none}
    #mkEx{display:flex;flex-wrap:wrap;gap:6px;margin-bottom:8px}
    #maker #mkEx button{padding:4px 10px;font-size:12.5px;border-radius:999px}
    #maker canvas{display:block;width:min(100%,460px);margin:8px auto}
    #mkSay{margin:6px 0;color:#4a5568}
    #mkSay.bad{color:#b42318}
    .mkEnd{display:flex;gap:8px;margin-top:14px}
    .mkEnd input{flex:1;min-width:0;padding:8px 10px;border:1px solid #cbd5e0;border-radius:8px;font:inherit}
    table.truth{border-collapse:collapse;margin:6px 0 8px;font:600 14px ui-monospace,Consolas,monospace}
    table.truth th,table.truth td{min-width:26px;padding:3px 9px;text-align:center;border-bottom:1px solid #edf2f7}
    table.truth th{color:#4a5568} table.truth td{color:#718096;cursor:pointer} table.truth td.on{color:#d9452b}
    table.truth .first{border-left:2px solid #cbd5e0} table.truth tr.now td{background:#fff3e6}`;
  document.head.append(css);
  function bar() {
    document.getElementById("sheetbar")?.remove();
    if (!ckt.path.length || !ckt.path[0].chip.id || show) return;
    const el = document.createElement("div");
    el.id = "sheetbar";
    const btn = (words, title, f, cls = "") => {
      const b = document.createElement("button");
      b.textContent = words;
      b.title = title;
      b.className = cls;
      b.onclick = f;
      el.append(b);
      return b;
    };
    const upTo = (n) => {
      while (ckt.path.length > n + 1) leave();
      if (ckt.path.length > n) closeChip();
    };
    [
      "Main",
      ...ckt.path.slice(0, -1).map((p) => p.chip.props.def.name),
    ].forEach((name, i) => {
      btn(name, "go back out to here", () => upTo(i), "crumb");
      el.append(
        Object.assign(document.createElement("i"), { textContent: "›" })
      );
    });
    const def = sheet(),
      name = document.createElement("input");
    name.value = def.name;
    name.title = "the chip's name";
    name.onchange = () => {
      rename(def, name.value.trim());
      name.value = def.name;
    };
    // braces: a handler that returns false would cancel the key
    name.onkeydown = (e) => {
      if (e.key === "Enter") name.blur();
    };
    el.append(name);
    for (const kind of ["in", "out"])
      btn(
        kind === "in" ? "+ In" : "+ Out",
        kind === "in"
          ? "a pin that takes a signal in"
          : "a pin that gives one out",
        () => {
          remember();
          const c = addPin(kind);
          ckt.sel = new Set([c.id]);
          editedCircuit();
          renderPanel();
        }
      );
    btn("Done", "zoom out: it closes into a chip", closeChip, "main");
    graphEl.append(el);
  }
  function button() {
    const b = document.createElement("button");
    b.id = "newchip";
    b.textContent = "+ New chip";
    b.title = "an empty sheet with pins in and out; zoom out and it is a chip";
    b.onclick = () => {
      if (ckt.path.length > 6) return;
      make();
    };
    return b;
  }

  // ---------------------------------------------------------------- shown being built: sheet → chip → tray
  const SLOT = 62;
  /** the chips made so far, along the bottom */
  function slots(n) {
    const w = calcHost.clientWidth - 40,
      fit = Math.floor(w / SLOT),
      from = Math.max(0, n - fit);
    return (i) => [
      calcHost.clientWidth / 2 + (i - from - (Math.min(n, fit) - 1) / 2) * SLOT,
      calcHost.clientHeight - 102,
      i >= from,
    ];
  }
  const model = (def) => ({
    id: "",
    type: "chip",
    x: 0,
    y: 0,
    r: 0,
    props: { def },
  });
  const small = (c) => {
    const [hx, hy] = sizeOf(c);
    return Math.min(7, 40 / (2 * hy), 44 / (2 * hx));
  };
  function drawAt(c, x, y, k) {
    const scale = k / ckt.u;
    drawComp({ px: (a, b) => [x + a * scale, y - b * scale], scale }, c, k);
  }
  function drawTray(done) {
    const at = slots(done.length + (show.out > 0 ? 1 : 0)),
      path = ckt.path;
    ckt.path = [];
    done.forEach((def, i) => {
      const [x, y, seen] = at(i),
        c = model(def);
      if (seen) drawAt(c, x, y, small(c));
    });
    if (show.out > 0) {
      // the finished sheet shrinks into its chip and joins them
      const def = path[0].chip.props.def,
        c = model(def),
        f = fitOf(c),
        m = mapper(),
        [x1, y1] = at(done.length),
        [x0, y0] = m.px(f.cx, f.cy),
        k0 = (m.scale / f.s) * ckt.u,
        k1 = small(c),
        u = clamp(show.out),
        e = u * u * (3 - 2 * u),
        k = k0 * (k1 / k0) ** e,
        r = (k - k1) / (k0 - k1);
      octx.fillStyle = "rgba(255,254,251,.9)";
      drawAt(c, x1 + (x0 - x1) * r, y1 + (y0 - y1) * r, k);
    }
    ckt.path = path;
  }

  return {
    step(real) {
      step(real);
      lightRow();
    },
    drawInside,
    drawAround,
    drawPin,
    drawTray,
    world,
    hands,
    toggle,
    addPin,
    direct,
    setPins,
    table,
    fastOf,
    panel,
    make,
    reopen,
    rename,
    bar,
    button,
    glide,
    get moving() {
      return !!move;
    },
  };
})();
