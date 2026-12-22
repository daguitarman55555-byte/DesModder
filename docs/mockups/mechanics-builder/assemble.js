/*
 * Watch any system being put together: its parts go on one at a time, each from its place in
 * the palette to its place in the system, with its numbers in the panel. The parts are really
 * taken away and really put back, so every step is a system that could be played as it stands.
 * Chips are drawn first, from the gates up, each on its own sheet (circuit.js, startShow).
 */
window.Assemble = (() => {
  let run = null;
  const nameOf = (c) =>
    c.type === "chip" ? c.props.def.name : Circuit.PARTS[c.type].name;

  /** chips in the order they can be made: what a chip is made of comes before it */
  function chips() {
    const seen = new Map();
    const go = (comps) => {
      for (const c of comps) {
        const def = c.type === "chip" && c.props.def;
        if (!def || seen.has(def.name)) continue;
        seen.set(def.name, null);
        go(def.comps);
        // a Map keeps the order in which its keys last came in
        seen.delete(def.name);
        seen.set(def.name, def);
      }
    };
    go(ckt.comps);
    return [...seen.values()];
  }
  const DOES = {
    NAND: "Two transistors in a row: NAND, off only when both are on",
    NOT: "A NAND with its inputs joined turns a signal round",
    AND: "A NAND, turned round, is an AND",
    OR: "Turn both inputs round first, and it is an OR",
    NOR: "An OR, turned round",
    XOR: "Four NANDs: on when just one input is on",
    Latch: "Two NANDs hold each other: this remembers one bit",
    "Flip-flop": "Two latches take the bit exactly when the clock goes up",
    "Full adder": "Five gates add two bits and a carry",
    Adder: "Eight full adders in a row; flipping B's bits subtracts",
    "Memory cell": "A flip-flop that keeps its bit until told to load",
    "Counter bit": "A cell that can also flip: one bit of a counter",
    "Program counter": "Four of those bits count through the program",
    "Address register": "Four cells hold the address the memory looks at",
    RAM: "The memory: 16 bytes, with the program in them",
    "Instruction register": "Eight cells hold the instruction being done",
    "Register A": "Eight cells, with drivers that put them on the bus",
    "Register B": "Eight cells feed the adder's other side",
    Output: "The output: a register, a table of digits and a display",
    Counter: "A small counter for the steps of one instruction",
    Control: "Control: a table turns every instruction into steps",
    Flags: "Two cells remember a carry and a zero, for jumps",
    CPU: "Counter, registers, adder and control on one bus: the CPU",
    "Machine port": "A register whose bits switch machines",
    "Count to 256": "Eight counter bits: numbers for the 64 dots",
    "Count to 16": "Four counter bits step through the kernel",
    "Count to 4": "Two counter bits take turns between four lanes",
    Dispatcher: "The dispatcher hands out dots four at a time",
    Kernel: "The kernel: one short program for every dot",
    Scheduler: "The scheduler reads one instruction every tick",
    "Operand select": "Gates pick what an instruction works with",
    "Gate 8": "Eight ANDs: a byte let through, or not",
    Multiplier: "Rows of ANDs and adders multiply two bytes",
    "Bus driver 8": "Eight drivers put a byte on a shared bus",
    Lane: "One lane: selector, adder, multiplier, registers",
    "Choose 16": "Sixteen switches: one number or the other goes on",
    "Register 16": "Sixteen flip-flops hold a number until told to load",
    Decoder: "What each bit of an instruction switches on",
    "ALU 16": "Adds or ANDs two numbers, each turned round if asked",
    "Counter 16": "Counts through the program, or jumps",
    "Processor 16": "Together: a processor, one instruction every tick",
    "Memory switch": "Which part of memory an address means",
    "Screen control": "Writes a letter to the screen in eight lines",
    "Colour mixer": "The letter's dots in one colour, the rest in another",
    "Column picker": "Wakes one of 24 columns",
    "Row picker": "Wakes one of 18 rows",
    Dot: "One dot of the screen: three bits, three coloured LEDs",
    "Line picker": "Which of a tile's eight lines is written",
    "Tile of 64 dots": "64 dots make a tile, as large as one letter",
    Glass: "24 × 18 tiles: 27 648 dots of glass",
    Screen: "Glass, letters and control: a colour screen",
    "Memory controller": "The memory controller writes one dot a tick",
  };
  const chipSheets = () =>
    chips().map((def) => [
      def.name,
      DOES[def.name] ?? def.name,
      // about ten things a second, and time to look
      Math.min(9, 3.8 + 0.06 * (def.comps.length + def.wires.length)),
    ]);

  /** what goes on in each step: {part} or {comp, wires, more} */
  function plan() {
    const out = parts.map((p) => ({ part: p }));
    for (const [c, W, ends] of buildOrder(ckt)) {
      if (c) out.push({ comp: c, wires: [], more: [] });
      else {
        const s = out.at(-1);
        s.wires.push(W);
        s.more.push(...ends);
      }
    }
    // names and dots nothing leads to
    const had = new Set(out.flatMap((s) => [s.comp?.id, ...(s.more ?? [])]));
    const rest = ckt.comps.filter((c) => !had.has(c.id)).map((c) => c.id);
    out
      .filter((s) => s.comp)
      .at(-1)
      ?.more.push(...rest);
    return out;
  }
  const can = () => parts.length + ckt.comps.length > 1;

  function start() {
    if (!can() || run) return;
    if (CartBuild.can()) return CartBuild.start();
    const sheets = chipSheets();
    if (!sheets.length) return begin();
    startShow(sheets);
    show.then = begin;
  }
  function begin() {
    const words = presetNote?.steps ?? [];
    run = {
      steps: plan(),
      words,
      at: -1,
      t: 0,
      hold: false,
      parts: [...parts],
      comps: [...ckt.comps],
      wires: [...ckt.wires],
      state: JSON.stringify(state),
      note: presetNote,
      view: [...view],
      near: presetNote?.near,
    };
    ckt.path = [];
    playing = false;
    syncPlay();
    presetNote = null;
    const n = run.steps.length;
    run.secs = words.length ? 3.6 : n > 30 ? 1.5 : 2.4;
    bar();
    put(0);
  }
  /** the first k+1 steps stand; the rest are not there */
  function put(k) {
    const { steps } = run;
    run.at = k;
    run.t = 0;
    const on = steps.slice(0, k + 1),
      s = steps[k];
    // a part is in the hand until it is on: only then does the system have it
    run.held = s.part && k > 0 ? s.part : null;
    parts = on.filter((x) => x.part && x.part !== run.held).map((x) => x.part);
    state = JSON.parse(run.state);
    const ids = new Set(on.flatMap((x) => [x.comp?.id, ...(x.more ?? [])]));
    ckt.comps = run.comps.filter((c) => ids.has(c.id));
    ckt.wires = on.flatMap((x) => x.wires ?? []);
    ckt.grow = new Map((s.wires ?? []).map((W) => [W, 0.001]));
    playing = false;
    syncPlay();
    selected = run.held ? null : (s.part?.id ?? null);
    run.joints = null;
    Joints.clear();
    ckt.sel.clear();
    if (s.comp) ckt.sel.add(s.comp.id);
    rebuild();
    resetCircuit();
    resetEnergy();
    renderPanel();
    const name = s.part ? E.PARTS[s.part.type].name : nameOf(s.comp);
    run.text.textContent = run.words[k] ?? DOES[name] ?? name;
    run.count.textContent = `${k + 1} / ${steps.length}`;
    // small things are put together close by
    const v = run.near && k >= run.near[0] ? run.near[1] : run.view;
    if (v.some((x, i) => x !== (run.seen ?? run.view)[i])) {
      fitBounds(v);
      run.seen = v;
    }
    // where it will be, and what will hold it there
    if (run.held) {
      const less = parts;
      parts = [...less, s.part];
      rebuild();
      run.to = placeOf(s);
      run.joints = Joints.of(s.part);
      parts = less;
      rebuild();
    }
    fly(s);
  }
  /** it is let go: from here on the system has it */
  function join() {
    const p = run.held;
    run.held = null;
    parts = [...parts, p];
    state = { ...JSON.parse(run.state), ...state };
    selected = p.id;
    rebuild();
    resetEnergy();
    renderPanel();
    Joints.made(p);
  }
  /** the places it goes to, and the part held between them */
  function draw(m) {
    if (!run?.held || !run.joints?.length) return;
    const e = Math.min(1, run.t / FLY),
      pts = run.joints.map((r) => m.px(...r));
    for (const p of pts) Joints.socket(octx, p, e >= 1);
    if (e < 1) return;
    // hooked at one end, and drawn out from there to where it ends
    const u = Math.min(1, (run.t - FLY) / PULL),
      f = u * u * (3 - 2 * u),
      out = (a, b) => [a[0] + (b[0] - a[0]) * f, a[1] + (b[1] - a[1]) * f],
      [a, b] = pts;
    Joints.preview(
      octx,
      run.held.type,
      b ? [a, out(a, b)] : pts,
      out(a, run.to ? m.px(...run.to) : a)
    );
  }
  // ---------------------------------------------------------------- the part on its way
  const placeOf = (s) => {
    const p = s.part,
      c = s.comp;
    if (p) {
      const at = posOf(p.id);
      if (at?.every(Number.isFinite)) return at;
      const { x, y, ox, oy } = p.props;
      if (Number.isFinite(x) && Number.isFinite(y)) return [x, y];
      const host = p.parent && posOf(p.parent);
      if (host) return [host[0] + (ox ?? 0), host[1] + (oy ?? 0)];
      // the ground, a field and a rope have no one place
      return [(view[0] + view[1]) / 2, y ?? (view[2] + view[3]) / 2];
    }
    const ends = [c.a, c.b].map((id) => run.comps.find((k) => k.id === id));
    if (ends[0] && ends[1])
      return [(ends[0].x + ends[1].x) / 2, (ends[0].y + ends[1].y) / 2];
    return [c.x, c.y];
  };
  function fly(s) {
    run.ghost?.remove();
    run.ghost = null;
    const key = s.part
        ? s.part.type
        : s.comp.type === "chip"
          ? "chip:" + s.comp.props.def.name
          : s.comp.type,
      item = document.querySelector(`.part[data-part="${CSS.escape(key)}"]`),
      to = run.joints?.[0] ?? run.to ?? placeOf(s);
    if (!item || !to) return;
    const box = item.closest("details");
    if (box) box.open = true;
    item.scrollIntoView({ block: "center" });
    const a = item.getBoundingClientRect(),
      h = calcHost.getBoundingClientRect(),
      z = calc.mathToPixels({ x: to[0], y: to[1] }),
      g = item.cloneNode(true);
    if (item instanceof HTMLElement && item.querySelector("canvas"))
      g.querySelector("canvas")
        .getContext("2d")
        .drawImage(item.querySelector("canvas"), 0, 0);
    g.className += " flying";
    Object.assign(g.style, {
      left: a.left + "px",
      top: a.top + "px",
      width: a.width + "px",
    });
    document.body.append(g);
    item.classList.add("picked");
    run.item?.classList.remove("picked");
    run.item = item;
    run.ghost = g;
    run.way = [
      h.left + z.x - (a.left + a.width / 2),
      h.top + z.y - (a.top + a.height / 2),
    ];
  }
  const FLY = 0.9,
    PULL = 0.5; // s, drawn out from its first joint
  function step(real) {
    CartBuild.step(real);
    if (!run) return;
    if (!run.hold || run.t < FLY + PULL + 0.3) run.t += real;
    const u = Math.min(1, run.t / FLY),
      e = u * u * (3 - 2 * u);
    if (run.ghost) {
      run.ghost.style.transform = `translate(${run.way[0] * e}px,${run.way[1] * e}px) scale(${1 - 0.35 * e})`;
      run.ghost.style.opacity = u < 1 ? 0.95 : 0;
    }
    if (run.held && run.t > FLY + (run.joints?.length ? PULL : 0)) join();
    const n = ckt.grow.size,
      p = Math.min(1, Math.max(0, (run.t - FLY) / 0.7)) * n;
    let i = 0;
    for (const W of ckt.grow.keys())
      ckt.grow.set(W, Math.max(0.001, Math.min(1, p - i++)));
    // a half-made system can be played too; the next step waits for it
    if (run.hold || playing) return;
    const last = run.at === run.steps.length - 1;
    if (run.t > run.secs + 0.03 * n) last ? stop(true) : put(run.at + 1);
  }
  /** everything is back, exactly as it was before */
  function stop(play = false) {
    CartBuild.stop(play);
    if (!run) return;
    const r = run;
    run = null;
    r.ghost?.remove();
    r.item?.classList.remove("picked");
    r.bar.remove();
    parts = r.parts;
    state = JSON.parse(r.state);
    ckt.comps = r.comps;
    ckt.wires = r.wires;
    ckt.grow = null;
    Joints.clear();
    ckt.sel.clear();
    selected = null;
    presetNote = r.note;
    if (r.seen) fitBounds(r.view);
    rebuild();
    resetCircuit();
    takeSnapshot();
    resetEnergy();
    renderPanel();
    playing = play;
    syncPlay();
  }
  // ---------------------------------------------------------------- its controls
  document.head.append(
    Object.assign(document.createElement("style"), {
      textContent: `
      .part.flying{position:fixed;z-index:60;margin:0;pointer-events:none;background:#fff;
        box-shadow:0 6px 20px rgba(26,32,44,.22);transform-origin:center}
      .part.picked{outline:2px solid #2b6cb0;outline-offset:-1px}
      #assemble{position:absolute;left:50%;bottom:16px;transform:translateX(-50%);z-index:30;
        display:flex;align-items:center;gap:8px;width:max-content;max-width:94%;padding:8px 10px;border-radius:10px;
        background:#1a202c;color:#fff;font:500 15px/1.35 system-ui,sans-serif;
        box-shadow:0 4px 16px rgba(26,32,44,.25)}
      #assemble span.n{color:#cbd5e0;font-variant-numeric:tabular-nums;white-space:nowrap}
      #assemble button{border:0;border-radius:6px;padding:5px 9px;background:#2d3748;color:#fff;
        font:inherit;cursor:pointer;white-space:nowrap}
      #assemble button:hover{background:#4a5568}`,
    })
  );
  function bar() {
    const el = document.createElement("div");
    el.id = "assemble";
    const btn = (text, title, f) => {
      const b = document.createElement("button");
      b.textContent = text;
      b.title = title;
      b.onclick = () => f(b);
      return b;
    };
    run.count = Object.assign(document.createElement("span"), {
      className: "n",
    });
    run.text = document.createElement("span");
    const turn = (d) => {
      const k = run.at + d;
      if (k >= 0 && k < run.steps.length) put(k);
      else if (d > 0) stop(true);
    };
    el.append(
      run.count,
      run.text,
      btn("Back", "one step back", () => turn(-1)),
      btn("Wait", "stay at this step", (b) => {
        run.hold = !run.hold;
        b.textContent = run.hold ? "Go on" : "Wait";
      }),
      btn("Next", "the next step", () => turn(1)),
      btn("Finish", "put everything back and play", () => stop(true))
    );
    graphEl.append(el);
    run.bar = el;
  }
  window.addEventListener(
    "keydown",
    (e) => {
      if ((run || CartBuild.on) && e.key === "Escape") stop(true);
    },
    true
  );
  {
    // another system, or Play, ends it
    const load = loadPreset;
    loadPreset = (name) => {
      stop();
      load(name);
    };
  }
  return {
    draw,
    start,
    stop,
    step,
    can,
    chipSheets,
    get on() {
      return !!run || CartBuild.on;
    },
    get run() {
      return run;
    },
  };
})();
renderPanel(); // the first system was up before this file
