/*
 * Making it quick to use: add a part where you point, a menu on the right button, keys,
 * undo and redo for everything, numbers you drag, values when you hover, and systems
 * that are kept in the browser or in a file.
 */
const Ease = (() => {
  const $ = (id) => document.getElementById(id);
  const el = (tag, cls, text) => {
    const e = document.createElement(tag);
    if (cls) e.className = cls;
    if (text !== undefined) e.textContent = text;
    return e;
  };
  document.head.append(
    Object.assign(el("style"), {
      textContent: `
      .ezbox{position:fixed;z-index:60;background:#fff;border:1px solid #cbd5e0;border-radius:8px;
        box-shadow:0 8px 28px rgba(0,0,0,.18);font-size:13px;padding:5px;min-width:190px;max-height:calc(100vh - 12px);overflow:auto}
      .ezbox input{width:100%;box-sizing:border-box;padding:7px 9px;border:1px solid #cbd5e0;border-radius:6px;font:inherit;margin-bottom:4px}
      .ezbox button{display:flex;justify-content:space-between;gap:18px;width:100%;border:0;background:none;padding:6px 9px;
        border-radius:5px;font:inherit;text-align:left;cursor:pointer;color:#1a202c}
      .ezbox button:hover,.ezbox button.on{background:#ebf4ff}
      .ezbox button:disabled{color:#a0aec0;background:none;cursor:default}
      .ezbox i{font-style:normal;color:var(--quiet);font-size:12px}
      .ezbox hr{border:0;border-top:1px solid #edf2f7;margin:4px 0}
      #ezTip{position:absolute;pointer-events:none;z-index:8;background:rgba(26,32,44,.92);color:#fff;border-radius:6px;
        padding:4px 8px;font-size:12px;line-height:1.45;white-space:pre;display:none}
      table.props td.drag{cursor:ew-resize;user-select:none;touch-action:none}
      table.props td.drag:hover{color:#2b6cb0}
      .ezhelp{width:min(760px,calc(100vw - 20px));max-height:calc(100vh - 80px);padding:14px 20px;columns:2 300px;column-gap:28px}
      .ezhelp section{break-inside:avoid;border:0;padding:0 0 12px}
      .ezhelp div{display:grid;grid-template-columns:132px 1fr;gap:10px;padding:3px 0;line-height:1.35}
      .ezhelp b{font-weight:600}.ezhelp span{color:var(--quiet)}
      .ezhelp>button{position:absolute;top:6px;right:8px;width:auto;padding:2px 9px;font-size:17px}
      #ezFile .saved{display:flex;gap:4px}
      #ezFile .saved button:first-child{flex:1;text-align:left}`,
    })
  );

  // ---------------------------------------------------------------- what a system is
  // these change by themselves while time runs: they are not the design. A rope that came off its
  // pulley while it ran (loose) has the coordinates of that moment, which the start does not know
  const FLOW = new Set(["sigma", "water", "mark", "firedAt", "loose"]);
  const partsText = () =>
    JSON.stringify(parts, (k, v) => (FLOW.has(k) ? undefined : v));
  const design = () => ({ parts: partsText(), ckt: pack() });
  const same = (a, b) => a.parts === b.parts && a.ckt === b.ckt;
  const start = () => JSON.stringify(snapshot ?? {});

  const looseNow = () =>
    new Map(parts.filter((p) => p.loose).map((p) => [p.id, p.loose]));
  const loosen = (was) => {
    for (const p of parts) if (was.has(p.id)) p.loose = was.get(p.id);
  };
  function putBack(d) {
    const machine = d.parts !== partsText();
    if (machine) {
      saveState();
      const off = looseNow();
      parts = modern(JSON.parse(d.parts));
      if (playing) loosen(off); // it goes on as it hangs; stopped, it starts again
      state = { ...JSON.parse(d.state), ...(playing ? state : {}) };
      const ids = new Set(parts.map((p) => p.id));
      for (const k of Object.keys(state))
        if (!ids.has(k.split(":")[0])) delete state[k];
      selected = null;
      rebuild();
      takeSnapshot();
    }
    if (d.ckt !== pack()) {
      const open = ckt.path;
      ckt.path = [];
      ckt.sel.clear();
      ckt.selWire = null;
      unpack(d.ckt);
      Chips.reopen(open);
      rewire();
      if (!playing) Frames.reset();
      chipPalette();
    }
    renderPanel();
  }

  // ---------------------------------------------------------------- undo and redo
  let now = null;
  const past = [],
    next = [];
  /** called after anything a person did: a step back is kept if the design is another one */
  function mark() {
    if (Assemble.on) return;
    const d = design();
    if (now && same(now, d)) return;
    if (now) {
      past.push(now);
      let size = past.reduce((s, x) => s + x.parts.length + x.ckt.length, 0);
      while (past.length > 200 || (size > 3e7 && past.length > 2)) {
        const x = past.shift();
        size -= x.parts.length + x.ckt.length;
      }
      next.length = 0;
    }
    now = { ...d, state: start() };
    keepLast();
  }
  // an example or a file takes the place of what was built: the last step back returns to that
  let gone = null;
  const setAside = () => {
    // only what a person did counts, not what the running machine changed by itself
    return past.length && !Assemble.on ? hold() : null;
  };
  const wasHere = (back, quiet) => {
    if (!back) return;
    gone = back;
    if (!quiet) toast("Ctrl+Z brings back what was here.");
  };
  function step(from, to, word) {
    mark();
    if (from === past && !past.length && gone) {
      const back = gone;
      gone = null;
      back();
      return toast("Back to what was here before.");
    }
    const d = from.pop();
    if (!d) return toast(`Nothing to ${word}.`);
    to.push(now);
    now = d;
    putBack(d);
    // what is there now, as it reads after being put back
    now = { ...design(), state: d.state };
    keepLast();
  }
  const undo = () => step(past, next, "undo"),
    redo = () => step(next, past, "redo");
  // the circuits' own list is not needed beside this one
  remember = () => {};
  undoCircuit = undo;
  {
    const load = loadPreset;
    loadPreset = (name) => {
      const back = setAside();
      load(name);
      now = null;
      past.length = next.length = 0;
      later();
      wasHere(back);
    };
  }
  let wait = 0,
    pullNum = null;
  const later = () => {
    clearTimeout(wait);
    // a number being dragged is one change, however many it passes through
    wait = setTimeout(() => (pullNum ? later() : mark()), 60);
  };
  for (const kind of ["pointerup", "change", "drop", "keyup"])
    window.addEventListener(kind, later, true);

  // ---------------------------------------------------------------- keeping systems
  const KEY = "mech-systems";
  const kept = () => {
    try {
      return JSON.parse(localStorage.getItem(KEY)) ?? {};
    } catch {
      return {};
    }
  };
  const store = (k, v) => {
    try {
      localStorage.setItem(k, v);
      return true;
    } catch {
      return false;
    }
  };
  /** the other levels, those that were ever looked at or that something here uses */
  function levelsNowSaved() {
    const L = levelsNow();
    if (!L?.pack) return levelsWait ?? undefined;
    const out = {};
    for (const k of L.levels)
      if (k === "beam") continue;
      else if (levelSeen(k) || ckt.levels.length || L[k]?.opened1)
        out[k] = L.pack(k);
    return Object.keys(out).length ? out : undefined;
  }
  let levelsWait = null; // from a file, until the levels' page has loaded
  function openLevels(d, back) {
    levelsWait = d ?? null;
    if (!d) return;
    window.levelSB(true);
    whenLevels((L) => {
      if (levelsWait !== d) return;
      levelsWait = null;
      for (const k of L.levels)
        if (d[k] && k !== "beam") {
          try {
            L.unpack(k, d[k]);
          } catch (e) {
            console.warn("level:", k, e);
            if (back) {
              back();
              toast("A level in this file is damaged, so nothing was changed.");
              return;
            }
            L[k].clear?.();
            toast("One of the levels is damaged: it opens empty.");
          }
          L[k].opened1 = true;
        }
      // files from before the vacuum chamber: a beam that works with this circuit gets one
      if (
        d.beam &&
        ckt.comps.some((c) => c.type === "bcoil" || c.type === "cup") &&
        !ckt.comps.some(Vacuum.has)
      ) {
        L.unpack("beam", d.beam);
        Vacuum.adopt(L.beam);
        rewire();
        renderPanel();
      }
    });
  }
  const whole = () => ({
    is: "mechanics-builder",
    version: 1,
    ...design(),
    state: start(),
    nextId,
    env: {
      g,
      air: env.air,
      wind: env.wind,
      collide: env.collide,
      fill: env.fill,
    },
    room: Room.save(),
    levels: levelsNowSaved(),
    sun: ckt.sun,
    view: [...view],
    note: presetNote,
    graphs: Scope.save(),
  });
  /** back: what puts everything as it was, should one of the levels turn out damaged */
  function open(d, back) {
    if (d?.is !== "mechanics-builder" || !d.parts || !d.ckt)
      throw Error("not a system of this builder");
    if (env.lent) setAir(...env.lent);
    env.lent = null;
    clearAll();
    tanks.clear();
    // the machine that was here must not write its places over those that are opened: setting
    // gravity keeps them first, and its parts are called p1, p2, … too
    sys = null;
    state = JSON.parse(d.state);
    parts = modern(JSON.parse(d.parts), state);
    nextId = d.nextId;
    presetNote = d.note ?? null;
    const G = $("g");
    G.value = d.env.g;
    G.onchange({ target: G });
    setAir(d.env.air, d.env.wind);
    if (d.env.fill) Library.fillWorld(d.env.fill, d.env.wind);
    if (env.collide !== d.env.collide) $("collide").click();
    unpack(d.ckt);
    ckt.sun = d.sun;
    Room.open(d.room);
    rebuild();
    rewire();
    syncSun();
    chipPalette();
    takeSnapshot();
    Scope.open(d.graphs);
    fitBounds(d.view);
    renderPanel();
    openLevels(d.levels, back);
    now = null;
    past.length = next.length = 0;
    mark();
    playing = false;
    syncPlay();
    const other = Range.changes();
    if (other.length)
      toast(
        `Opened, but these were outside what a part can have: ${other.slice(0, 3).join("; ")}${other.length > 3 ? `; and ${other.length - 3} more` : ""}.`
      );
  }
  /** files from when a rotor's or a magnet's inertia was typed: a disk of the same inertia */
  function modern(list, state = {}) {
    // the exam's cart had a drawing of its own once, whose parts went through each other and the
    // bowl; now it is made of the same pieces as all else, and they are moved to where there is room
    const by = {
      housing: [0.014, 0.119],
      mc: [-0.045, 0.476],
      carrier: [0.005, 0.117],
      tank: [-0.01, -0.136],
      support: [-0.002, -0.11],
    };
    for (const p of list) {
      if (p.look === "exam" && p.type === "cart") {
        const { props } = p;
        props.w -= 0.6;
        props.h -= 0.8;
        props.h0 += 0.75;
        if (state[`${p.id}:h`]) state[`${p.id}:h`].q += 0.75;
      }
      if (p.look === "exam" && by[p.role]) {
        p.props.ox += by[p.role][0];
        p.props.oy += by[p.role][1];
      }
      // the same inertia in a rotor as wide as it was drawn
      if (p.look === "exam" && p.type === "motor" && p.props.rr > 0) {
        p.props.mr *= (p.props.rr / 0.714) ** 2;
        p.props.rr = 0.714;
      }
      delete p.look;
      delete p.role;
    }
    const radius = (I, m) => (I > 0 && m > 0 ? Math.sqrt((2 * I) / m) : 0),
      massOf = (id) => list.find((q) => q.id === id)?.props.m;
    for (const { type, parent, other, props: p } of list) {
      Range.tidy(E.PARTS[type].props, p);
      if (type === "motor" && "Im" in p) {
        p.mr = p.Im > 0 ? 0.5 * (massOf(parent) ?? 0) : 0;
        p.rr = radius(p.Im, p.mr) || 0.28;
        delete p.Im;
      }
      if (type === "magnet" && "I1" in p) {
        p.r1 = radius(p.I1, massOf(parent));
        p.r2 = radius(p.I2, massOf(other));
        delete p.I1;
        delete p.I2;
      }
    }
    return list;
  }
  /** is everything in this file something the builder knows? If not, what is wrong with it */
  function wrong(d) {
    if (d?.is !== "mechanics-builder" || !d.parts || !d.ckt)
      return "This file is not a system of this builder.";
    const old = LevelFile.version(d.version, 1);
    if (old) return `This file cannot be opened: ${old}.`;
    const number = (x) => typeof x === "number" && Number.isFinite(x),
      ps = JSON.parse(d.parts),
      c = JSON.parse(d.ckt),
      sheets = [c, ...(c.defs ?? []).filter((q) => !q.kit)];
    if (!Array.isArray(ps) || sheets.some((s) => !Array.isArray(s.comps)))
      return "This file is damaged.";
    for (const p of ps) {
      const known = E.PARTS[p?.type]?.props;
      if (!known)
        return `This file has a part that is not known here: ${p?.type}.`;
      for (const [k, v] of Object.entries(p.props ?? {}))
        if (known[k] && typeof known[k].def === "number" && !number(v))
          return `This file is damaged: “${known[k].label}” is not a number.`;
    }
    for (const s of sheets)
      for (const q of s.comps)
        if (!Circuit.PARTS[q?.type])
          return `This file has a part that is not known here: ${q?.type}.`;
    for (const [k, l] of Object.entries(d.levels ?? {})) {
      const no = l && LevelFile.wrong(l, k);
      if (no) return `This file is damaged at the level “${k}”: ${no}.`;
    }
    // what holds it together: a place for each thing named, and equations that can be written
    const host = (id) => String(id).split(":")[0], // “p2:a” is the block on side a of the pulley p2
      ids = new Set(ps.map((p) => p.id)),
      st = JSON.parse(d.state);
    if (ids.size !== ps.length || ps.some((p) => typeof p.id !== "string"))
      return "This file is damaged: two of its parts have one name.";
    for (const p of ps)
      for (const o of [p.parent, p.other])
        if (o && !ids.has(host(o)))
          return "This file is damaged: a part hangs on one that is not in it.";
    // each hangs on another, and the last on none
    const by = new Map(ps.map((q) => [q.id, q]));
    for (const p of ps) {
      let n = 0;
      for (let q = p; q; q = q.parent && by.get(host(q.parent)))
        if (++n > ps.length)
          return "This file is damaged: parts hang on one another in a ring.";
    }
    for (const s of Object.values(st))
      if (!number(s?.q) || !number(s?.w))
        return "This file is damaged: a place or a speed is not a number.";
    if (!["g", "air", "wind"].every((k) => number(d.env?.[k])))
      return "This file is damaged: its surroundings are not whole.";
    if (d.view?.length !== 4 || !d.view.every(number) || !number(d.nextId))
      return "This file is damaged.";
    for (const s of sheets) {
      const has = new Set(s.comps.map((q) => q.id));
      if (has.size !== s.comps.length)
        return "This file is damaged: two of its parts have one name.";
      if (
        !Array.isArray(s.wires) ||
        s.wires.some((W) => !has.has(W?.[0]?.[0]) || !has.has(W?.[1]?.[0]))
      )
        return "This file is damaged: a wire ends at nothing.";
      // a wire to a pin that is not there would be left out of the sums without a word
      const kind = new Map(s.comps.map((q) => [q.id, q]));
      for (const [id, k] of s.wires.flatMap((W) => W.slice(0, 2))) {
        const q = kind.get(id),
          pins = q.type === "chip" ? null : Circuit.pinsOf(q);
        if (!Number.isInteger(k) || k < 0 || (pins && k >= pins.length))
          return `This file is damaged: a wire goes to pin ${k}, which “${Circuit.PARTS[q.type].name}” does not have.`;
      }
      for (const q of s.comps) {
        const known = Circuit.PARTS[q.type].props ?? {};
        for (const [k, v] of Object.entries(q.props ?? {}))
          if (known[k] && typeof known[k].def === "number" && !number(v))
            return `This file is damaged: “${known[k].label}” is not a number.`;
        if (!number(q.x) || !number(q.y))
          return "This file is damaged: a place is not a number.";
      }
    }
    E.program(E.derive(modern(ps), d.env.g, { ...env, ...d.env }));
    return "";
  }
  /**
   * The running session, by hand: the motion as it is this moment, its clock and books, what was
   * measured, and the steps back. What comes back puts the system there again, for when a file
   * turns out damaged after the page was already cleared.
   */
  function hold() {
    const text = JSON.stringify(whole()),
      live = [q, w].map((x) => Float64Array.from(x)),
      off = looseNow(),
      books = [t, E0, Win, Wloss],
      mem = new Map(ckt.comps.map((c) => [c.id, c.S])),
      clock = ckt.board?.t,
      steps = [past.slice(), next.slice(), now],
      graphs = Scope.hold(),
      was = { playing, selected, sel: [...ckt.sel] };
    return () => {
      open(JSON.parse(text));
      if (off.size) {
        loosen(off);
        rebuild(); // with the coordinates it had then
      }
      live.forEach((x, i) => (i ? w : q).set(x));
      [t, E0, Win, Wloss] = books;
      P.clock.t = t;
      P.setTime(t);
      for (const c of ckt.comps) if (mem.get(c.id)) c.S = mem.get(c.id);
      rewire();
      if (ckt.board && clock) ckt.board.t = clock;
      past.splice(0, Infinity, ...steps[0]);
      next.splice(0, Infinity, ...steps[1]);
      now = steps[2];
      selected = was.selected;
      for (const id of was.sel) ckt.sel.add(id);
      graphs();
      playing = was.playing;
      syncPlay();
      renderPanel();
    };
  }
  const tryOpen = (text) => {
    let back = null;
    try {
      const d = JSON.parse(text),
        no = wrong(d);
      if (no) return toast(no);
      const built = setAside();
      back = hold();
      open(d, back);
      wasHere(built, Range.changes().length);
    } catch (e) {
      console.warn("open:", e);
      toast("This file could not be opened as a system.");
      // what was on the sheet comes back
      back?.();
    }
  };
  let lastWait = 0;
  function keepLast() {
    clearTimeout(lastWait);
    lastWait = setTimeout(keepNow, 1500);
  }
  function keepNow() {
    if (Assemble.on) return; // half a system, on its way to a whole one
    const d = whole();
    if (!parts.length && !ckt.comps.length && !d.levels) return;
    // a browser keeps about 5 MB: without the other levels if they do not fit
    if (!store("mech-last", JSON.stringify(d)))
      store("mech-last", JSON.stringify({ ...d, levels: undefined }));
  }
  window.addEventListener("pagehide", keepNow);
  const before = (() => {
    try {
      return localStorage.getItem("mech-last");
    } catch {
      return null;
    }
  })();
  const fileBox = el("details", "pop");
  fileBox.innerHTML = `<summary>File</summary><div id="ezFile"></div>`;
  $("bar").append(fileBox);
  function drawFile() {
    const box = $("ezFile"),
      list = kept();
    box.replaceChildren();
    const btn = (into, text, f, title = "") => {
      const b = el("button", "", text);
      b.title = title;
      b.onclick = f;
      into.append(b);
      return b;
    };
    const name = el("input");
    name.placeholder = "name of this system";
    const save = () => {
      const n = name.value.trim();
      if (!n) return name.focus();
      const old = kept(),
        again = Object.hasOwn(old, n),
        all = { ...old, [n]: whole() };
      toast(
        store(KEY, JSON.stringify(all))
          ? `Saved “${n}” in this browser${again ? ", in place of the older one" : ""}.`
          : "This browser has no room left for it. Download it as a file instead."
      );
      drawFile();
    };
    // braces: a handler that returns false would cancel the key
    name.onkeydown = (e) => {
      if (e.key === "Enter") save();
    };
    box.append(name);
    btn(box, "Save in this browser", save);
    btn(box, "New: an empty sheet", () => {
      fileBox.open = false;
      emptyPlane();
    });
    for (const n of Object.keys(list)) {
      const r = el("div", "saved");
      btn(r, n, () => {
        fileBox.open = false;
        tryOpen(JSON.stringify(list[n]));
      });
      // it cannot be undone, so it is asked: the second press does it
      const x = btn(
        r,
        "×",
        () => {
          if (x.textContent === "×") {
            x.textContent = "Forget it?";
            x.onblur = () => (x.textContent = "×");
            return;
          }
          const all = kept();
          delete all[n];
          store(KEY, JSON.stringify(all));
          drawFile();
        },
        `forget “${n}”`
      );
      x.setAttribute("aria-label", `forget “${n}”`);
      box.append(r);
    }
    box.append(el("hr"));
    if (before)
      btn(box, "Go on with last time's", () => {
        fileBox.open = false;
        tryOpen(before);
      });
    btn(box, "Download as a file", () => {
      const a = el("a");
      a.href = URL.createObjectURL(
        new Blob([JSON.stringify(whole())], { type: "application/json" })
      );
      a.download = `${name.value.trim() || "system"}.mech.json`;
      a.click();
      setTimeout(() => URL.revokeObjectURL(a.href), 1000);
    });
    btn(box, "Open a file…", () => {
      const f = Object.assign(el("input"), { type: "file", accept: ".json" });
      f.onchange = async () => {
        if (!f.files[0]) return;
        fileBox.open = false;
        tryOpen(await f.files[0].text());
      };
      f.click();
    });
  }
  fileBox.addEventListener("toggle", () => fileBox.open && drawFile());

  // ---------------------------------------------------------------- small boxes on the page
  let box = null;
  const shut = () => {
    box?.remove();
    box = null;
  };
  function openBox(x, y) {
    shut();
    box = el("div", "ezbox");
    document.body.append(box);
    box.at = [x, y];
    return box;
  }
  const settle = () => {
    const r = box.getBoundingClientRect(),
      [x, y] = box.at;
    box.style.left = Math.max(4, Math.min(x, innerWidth - r.width - 6)) + "px";
    box.style.top = Math.max(4, Math.min(y, innerHeight - r.height - 6)) + "px";
  };
  window.addEventListener(
    "pointerdown",
    (e) => box && !box.contains(e.target) && shut(),
    true
  );

  // ---------------------------------------------------------------- add where you point
  const recent = [],
    // two parts can have one name (a machine stands on a Ground, a circuit is earthed by one)
    key = (t) => `${t[0]}\n${t[1]}`;
  /** of two with one name, first what was taken last, then what goes with most of the sheet */
  function kin(t) {
    const k = recent.indexOf(key(t));
    if (k >= 0) return 10 - k;
    const wires = sheet().comps.length > parts.length;
    return (t[1] !== "machine") === wires ? 1 : 0;
  }
  function things() {
    const out = [];
    for (const [k, v] of Object.entries(E.PARTS))
      out.push([v.name, "machine", (m) => place(k, m), ALSO[k]]);
    for (const [k, v] of Object.entries(Circuit.PARTS))
      if (v.group && v.name && !v.hidden && k !== "chip")
        out.push([
          v.name,
          v.group,
          (m) => placeCircuit(k, m),
          ALSO["c:" + k],
          k,
        ]);
    for (const [g, list] of Vacuum.listed)
      for (const [k, n, what] of list)
        out.push([n, g, (m) => placeCircuit("bm:" + k, m), what]);
    for (const n of ckt.defs.keys())
      out.push([n, "your chips", (m) => placeCircuit("chip:" + n, m)]);
    for (const n of Object.keys(PRESETS))
      out.push([n, "example", () => loadPreset(n)]);
    return out;
  }
  /** how well a name answers what was typed: all words, best at the start of a word */
  const plain = (t) => t.toLowerCase().replace(/[‐-―−]/g, "-");
  function score(name, group, words) {
    const n = plain(name);
    let s = 0;
    for (const w of words.map(plain)) {
      const i = n.indexOf(w);
      if (i === 0) s += 4;
      else if (i > 0) s += /\W/.test(n[i - 1]) ? 3 : 1;
      else if (group.toLowerCase().includes(w)) s += 0.5;
      else return 0;
    }
    // a robot's motor or lamp comes after the plain one, unless there is a robot to put it on
    const apart = /^Robots/.test(group) && !sheet().comps.some(Robots.isPiece);
    return s - n.length / 1000 - (group === "example" ? 0.9 : apart ? 0.3 : 0);
  }
  const TIMES = { G: 1e9, M: 1e6, k: 1e3, m: 1e-3, u: 1e-6, µ: 1e-6, n: 1e-9, p: 1e-12 }; // prettier-ignore
  /** a part and its value typed together, “resistor 4.7k”: the words, and the number after them */
  function withValue(text) {
    const m = text.match(
      /^(.*\D)\s+(-?\d*\.?\d+(?:e-?\d+)?)\s?([GMkmuµnp]?)[a-zA-ZΩ°/²]*\s*$/
    );
    return m ? [m[1], +(m[2] * (TIMES[m[3]] ?? 1)).toPrecision(12)] : null;
  }
  /** what a number typed after a part's name sets: its first value */
  function mainOf(k) {
    const p = Object.entries(Circuit.PARTS[k]?.props ?? {}).find(
      ([, f]) => typeof f.def === "number"
    );
    return p && !Robots.has({ type: k }) ? p : null;
  }
  function add(x, y) {
    const r = calcHost.getBoundingClientRect(),
      m = calc.pixelsToMath({ x: x - r.left, y: y - r.top }),
      b = openBox(x, y),
      inp = el("input"),
      list = el("div"),
      all = things();
    inp.placeholder = "Add a part… (type a few letters)";
    b.append(inp, list);
    let at = 0,
      shown = [];
    const look = (text) => {
      const words = text.toLowerCase().split(/\s+/).filter(Boolean);
      return words.length
        ? all
            .map((t) => [
              score(t[0], t[3] ? `${t[1]} ${t[3]}` : t[1], words),
              t,
            ])
            .filter((t) => t[0] > 0)
            .sort((p, q) => q[0] - p[0] || kin(q[1]) - kin(p[1]))
            .slice(0, 9)
            .map((t) => t[1])
        : [
            ...recent.map((n) => all.find((t) => key(t) === n)).filter(Boolean),
            ...["Joint", "Bar", "Battery", "Cart", "Track with runners"]
              .filter((n) => !recent.some((k) => k.startsWith(`${n}\n`)))
              .map((n) => all.find((t) => t[0] === n))
              .filter(Boolean),
          ].slice(0, 9);
    };
    let value = null, // a number typed after the name
      wire = null; // “=bus”: a wire of that name
    const draw = () => {
      value = null;
      wire = inp.value.match(/^\s*=\s*(\S.*?)\s*$/)?.[1] ?? null;
      shown = wire ? all.filter((t) => t[4] === "label") : look(inp.value);
      const two = !shown.length && withValue(inp.value);
      if (two) {
        shown = look(two[0]).filter((t) => t[4] && mainOf(t[4]));
        value = two[1];
      }
      at = Math.min(at, Math.max(0, shown.length - 1));
      list.replaceChildren(
        ...shown.map(([n, g, , , k], i) => {
          const q = el("button", i === at ? "on" : ""),
            full = parts.length || sheet().comps.length;
          q.append(
            el("span", "", n),
            el(
              "i",
              "",
              wire
                ? `“${wire}”: joined to every wire of that name`
                : value !== null
                  ? `${mainOf(k)[1].label} ${short(value, mainOf(k)[1].unit)}`
                  : g === "example" && full
                    ? "example, in place of this"
                    : ["Sources", "Basic", "Control", "Electronics"].includes(g)
                      ? `circuit: ${g.toLowerCase()}`
                      : g
            )
          );
          q.onclick = () => put(i);
          return q;
        })
      );
      if (!shown.length) list.append(el("i", "", " nothing by that name"));
      settle();
    };
    const put = (i) => {
      const t = shown[i];
      if (!t) return;
      shut();
      if (t[1] !== "example") {
        const k = recent.indexOf(key(t));
        if (k >= 0) recent.splice(k, 1);
        recent.unshift(key(t));
        recent.length = Math.min(recent.length, 5);
      }
      t[2](m);
      const c = sheet().comps.find((c) => ckt.sel.has(c.id) && c.type === t[4]);
      if (c && (wire || value !== null)) {
        if (wire) c.props.name = wire;
        else {
          const [key, f] = mainOf(t[4]);
          c.props[key] = Math.max(f.min ?? -Infinity, Math.min(f.max ?? Infinity, value)); // prettier-ignore
        }
        editedCircuit();
        renderPanel();
      }
      later();
    };
    inp.oninput = () => ((at = 0), draw());
    inp.onkeydown = (e) => {
      if (e.key === "ArrowDown") at = Math.min(shown.length - 1, at + 1);
      else if (e.key === "ArrowUp") at = Math.max(0, at - 1);
      else if (e.key === "Enter") put(at);
      else if (e.key === "Escape") shut();
      else return;
      e.preventDefault();
      if (box) draw();
    };
    draw();
    inp.focus();
  }
  const mouse = { x: innerWidth / 2, y: innerHeight / 2 };
  window.addEventListener("pointermove", (e) => {
    mouse.x = e.clientX;
    mouse.y = e.clientY;
  });
  // what is chosen with the mouse is chosen: the keys go back to the sheet. Who came with Tab stays
  let byHand = null;
  window.addEventListener("pointerdown", (e) => (byHand = e.target), true);
  const free = (e) => {
    const t = e.target;
    if (t === byHand && t.closest("#side, details.pop"))
      requestAnimationFrame(() => t.blur());
  };
  window.addEventListener("change", (e) => {
    if (e.target.matches('[type="checkbox"]')) free(e);
  });
  window.addEventListener("keydown", (e) => {
    if (e.key === "Enter" && e.target.matches?.('input:not([type="checkbox"])'))
      free(e);
  });
  /** the circuit's part under the pointer, the one that a press would take */
  function under(e) {
    const m = toMath(e),
      at = [m.x, m.y],
      l = [...sheet().comps].reverse().filter((c) => inside(c, at));
    return meantOf(Robots.touched(l, at));
  }
  calcHost.addEventListener(
    "dblclick",
    (e) => {
      e.stopPropagation();
      e.preventDefault();
      // things go into a tub, a tank and a tunnel, so inside them there is room for a new part
      const on = under(e);
      if (on && !HOLLOW.has(on.type)) return;
      if (ropeDraft || pinNear(e) || wireNear(e)) return;
      if (!ckt.path.length && hit(e)) return;
      add(e.clientX, e.clientY);
    },
    true
  );

  // ---------------------------------------------------------------- copy and paste
  let clip = null;
  function copy() {
    const s = sheet(),
      mine = s.comps.filter((c) => ckt.sel.has(c.id));
    if (!mine.length) return false;
    for (const c of Frames.withEnds(mine)) if (!mine.includes(c)) mine.push(c);
    const ids = new Set(mine.map((c) => c.id));
    clip = {
      comps: mine.map(({ S, n, ins, vin, at, scope, wet, lock, ...c }) => ({
        ...c,
        props: { ...c.props },
      })),
      wires: s.wires.filter((W) => ids.has(W[0][0]) && ids.has(W[1][0])),
    };
    return true;
  }
  function paste(m, exactly) {
    if (!clip) return toast("Nothing was copied yet.");
    const s = sheet(),
      as = new Map(),
      free = clip.comps.filter((c) => !c.a),
      X = free.reduce((q, c) => q + c.x, 0) / (free.length || 1),
      Y = free.reduce((q, c) => q + c.y, 0) / (free.length || 1),
      dx = snap(m.x - X),
      dy = snap(m.y - Y),
      made = [];
    for (const c of clip.comps) {
      const id = "c" + ckt.next++;
      as.set(c.id, id);
      made.push({ ...c, id, x: c.x + dx, y: c.y + dy, props: { ...c.props } });
    }
    s.comps.push(...made);
    // robots stay on their floor: Robots.beside finds them room there
    if (!exactly && !made.some(Robots.isPiece)) {
      const [x, y] = Arrange.clear(
        new Set(made.map((c) => c.id)),
        [0, 0],
        ckt.u / 2
      );
      for (const c of made) {
        c.x += x;
        c.y += y;
      }
    }
    Robots.beside(made);
    for (const [a, b, ...f] of clip.wires)
      s.wires.push([[as.get(a[0]), a[1]], [as.get(b[0]), b[1]], ...f]);
    Frames.relink(made, as);
    ckt.sel = new Set(as.values());
    selected = null;
    editedCircuit();
    renderPanel();
  }
  const remove = () => Many.remove();
  /** machines and circuit parts together, to one clipboard */
  function copyAll() {
    const a = Many.machines().length > 0 && Move.copy(),
      b = copy();
    if (!a && !b) return false;
    if (!a) Move.forget();
    if (!b) clip = null;
    return true;
  }
  /** both kinds keep their places to each other; without a place, beside the first ones */
  function pasteAll(m) {
    if (!Move.has)
      return clip ? paste(m ?? near()) : toast("Nothing was copied yet.");
    if (!clip) return Move.paste(m && [m.x, m.y]);
    const c = near(0),
      from = Move.clip.c,
      by = m ? [m.x - from[0], m.y - from[1]] : [2 * ckt.u, -2 * ckt.u],
      step = by.map(snap);
    // both are put in first, then moved together to where they are free
    paste({ x: c.x + step[0], y: c.y + step[1] }, true);
    const sel = ckt.sel;
    Move.paste([from[0] + step[0], from[1] + step[1]], true);
    const ids = new Set([...sel, ...Move.as.values()]),
      [x, y] = Arrange.clear(ids, [0, 0], ckt.u / 2);
    if (
      (x || y) &&
      !ckt.comps.some((k) => sel.has(k.id) && Robots.isPiece(k))
    ) {
      for (const k of ckt.comps)
        if (sel.has(k.id)) {
          k.x += x;
          k.y += y;
        }
      for (const id of Move.as.values()) {
        const p = byId(id);
        if (!p.parent || Move.walled(p)) Move.shift(p, x, y);
      }
      saveState();
      rebuild();
      takeSnapshot();
    }
    ckt.sel = sel;
    // a motor that turned a copied machine turns the copy
    let linked = false;
    for (const x of ckt.comps)
      if (sel.has(x.id) && x.link) {
        const [head, ...rest] = x.link.split(":"),
          to = Move.as.get(head);
        if (to) (x.link = [to, ...rest].join(":")), (linked = true);
      }
    if (linked) linkMachines();
    renderPanel();
  }
  /** the middle of the circuit parts that were copied, or a little beside it */
  const near = (k = 2) => {
    const l = clip.comps.filter((c) => !c.a),
      mid = (f) => l.reduce((q, c) => q + f(c), 0) / (l.length || 1);
    return { x: mid((c) => c.x) + k * ckt.u, y: mid((c) => c.y) - k * ckt.u };
  };
  const beside = () => copyAll() && pasteAll();
  function fit() {
    const b = ckt.comps.length ? circuitBox() : [1e9, -1e9, 1e9, -1e9];
    for (const p of parts) {
      const at = posOf(p.id);
      if (!at) continue;
      const r = Math.max(0.4, p.props.Rb ?? 0, p.props.R ?? 0);
      b[0] = Math.min(b[0], at[0] - r);
      b[1] = Math.max(b[1], at[0] + r);
      b[2] = Math.min(b[2], at[1] - r);
      b[3] = Math.max(b[3], at[1] + r);
    }
    if (!(b[1] > b[0])) return;
    const pad = 0.08 * Math.max(b[1] - b[0], b[3] - b[2]) + 0.2;
    fitBounds([b[0] - pad, b[1] + pad, b[2] - pad, b[3] + pad]);
  }
  const everything = () => {
    Many.all();
    renderPanel();
    drawFrame();
  };

  // ---------------------------------------------------------------- the menu
  calcHost.addEventListener(
    "contextmenu",
    (e) => {
      e.preventDefault();
      e.stopPropagation();
      const c = under(e),
        p = !c && !ckt.path.length ? hit(e) : null,
        W = !c && !p ? wireNear(e) : null,
        m = toMath(e),
        b = openBox(e.clientX, e.clientY);
      if (c && !ckt.sel.has(c.id)) {
        ckt.sel = new Set([c.id]);
        Many.choose([]);
      }
      if (W) Many.choose([]);
      if (W) {
        ckt.sel.clear();
        ckt.selWire = W;
      }
      if (p && !Many.machines().includes(p)) {
        ckt.sel.clear();
        Many.choose([p.id]);
      }
      renderPanel();
      const line = (text, key, f, off = false) => {
        const q = el("button");
        q.append(el("span", "", text), el("i", "", key));
        q.disabled = off;
        q.onclick = () => {
          shut();
          f();
          later();
        };
        b.append(q);
      };
      if (c) {
        line("Copy", "Ctrl+C", copyAll);
        line("Copy beside it", "Ctrl+D", beside);
        line("Turn", "R", turnChosen);
        if (Many.count() > 1) line("Mirror", "M", Arrange.mirror);
        if (c.type === "chip") line("Look inside", "", () => openChip(c));
      }
      if (p) {
        line("Copy", "Ctrl+C", copyAll);
        line("Copy beside it", "Ctrl+D", beside);
        line(Many.count() > 1 ? "Their equations" : "Its equations", "E", () =>
          Eqs.open()
        );
      }
      if (c || p || W)
        line("Measure it", "", () => Scope.start(Scope.chosen()));
      if (c || p)
        line(
          Arrange.locked() ? "Unlock" : "Lock in its place",
          "L",
          Arrange.lock
        );
      if (c || p || W) {
        line("Delete", "Del", remove);
        b.append(el("hr"));
      }
      line("Add a part here…", "/", () => add(e.clientX, e.clientY));
      line("Paste here", "Ctrl+V", () => pasteAll(m), !clip && !Move.has);
      b.append(el("hr"));
      line("Undo", "Ctrl+Z", undo, !past.length && !gone);
      line("Redo", "Ctrl+Y", redo, !next.length);
      line(playing ? "Pause" : "Play", "Space", () => $("play").click());
      line("Fit to the page", "F", fit);
      settle();
    },
    true
  );

  // ---------------------------------------------------------------- keys
  const KEYS = [
    ["Put things on the sheet"],
    ["Double-click, or /", "add a part where you point"],
    [
      "battery 12",
      "typed there: a part and its value; <b>=bus</b> is a wire called bus",
    ],
    ["Ctrl+K", "search all parts, examples and this sheet"],
    ["Right-click", "what you can do with it"],
    ["Choose"],
    ["Click", "one part; Shift+click takes more, or lets one go"],
    ["Shift+drag, or S", "all that is in a box"],
    ["Ctrl+A, Esc", "everything, nothing"],
    ["Change"],
    ["Drag, or arrows", "move what is chosen; Shift+arrows, five steps"],
    ["R, M", "turn by a quarter, mirror: several as one"],
    ["L", "lock it in its place, or unlock it"],
    ["Delete", "take away what is chosen"],
    ["Ctrl+C, X, V", "copy, cut, paste"],
    ["Ctrl+D", "a copy beside it"],
    ["Ctrl+Z, Ctrl+Y", "undo, redo: machines and circuits"],
    ["Alt+drag", "a rod's length; a mass's place; a joint while time runs"],
    ["Drag a rod by its top", "hang it on something else"],
    ["Numbers"],
    ["Type 20 cm, 4.7k, 3/4", "units and sums are worked out"],
    ["Drag a number's name", "change it; with Shift, finely"],
    [
      "Up, Down in its box",
      "a little more, a little less; Shift, ten times that",
    ],
    ["Look"],
    ["Space", "play or pause"],
    [".", "one small step of 10 ms"],
    ["F", "fit to the page"],
    ["E", "the equations of what is chosen"],
    ["?", "this list"],
  ];
  function help() {
    if (box?.classList.contains("ezhelp")) return shut();
    const b = openBox(innerWidth / 2 - 380, 60),
      close = el("button", "", "×");
    b.classList.add("ezhelp");
    b.setAttribute("role", "dialog");
    b.setAttribute("aria-label", "Keys and mouse");
    close.setAttribute("aria-label", "Close");
    close.onclick = shut;
    let part;
    for (const [k, t] of KEYS) {
      if (!t) {
        b.append((part = el("section")));
        part.append(el("h3", "", k));
        continue;
      }
      const q = el("div");
      q.append(el("b", "", k), el("span", "", t));
      part.append(q);
    }
    b.append(close);
    settle();
    close.focus();
  }
  window.addEventListener(
    "keydown",
    (e) => {
      // a part hangs on the pointer: Esc puts that back, and nothing else
      if (e.key === "Escape" && document.querySelector(".inhand")) return;
      if (/INPUT|TEXTAREA|SELECT/.test(e.target.tagName) || ropeDraft) {
        // in a box where nothing was typed yet, Undo is still the page's
        const el = e.target,
          free =
            /^(checkbox|range)$/.test(el.type) ||
            (Typing.isNum(el) && el.value === el.dataset.num);
        if (
          ropeDraft ||
          !free ||
          !(e.ctrlKey || e.metaKey) ||
          !/^[zy]$/i.test(e.key)
        )
          return;
      }
      if (window.levelHidden && !window.levelHidden()) return;
      // a button reached by keyboard answers to these keys itself
      if (
        /^(Enter| |Arrow.*|Home|End)$/.test(e.key) &&
        e.target.matches?.(":is(button, summary, .part, #pgrip):focus-visible")
      )
        return;
      const ctrl = e.ctrlKey || e.metaKey,
        k = e.key.toLowerCase(),
        arrow = {
          arrowleft: [-1, 0],
          arrowright: [1, 0],
          arrowup: [0, 1],
          arrowdown: [0, -1],
        }[k];
      if (box && k === "escape") shut();
      else if (ctrl && k === "z") (e.shiftKey ? redo : undo)();
      else if (ctrl && k === "y") redo();
      else if (ctrl && k === "c") {
        // words that are marked, in the panel for one, are copied as words
        if (!getSelection().isCollapsed || !copyAll()) return;
      } else if (ctrl && k === "x") copyAll() && remove();
      else if (ctrl && k === "v" && (Move.has || clip))
        pasteAll(toMath({ clientX: mouse.x, clientY: mouse.y }));
      else if (ctrl && k === "d" && Many.count()) beside();
      else if (ctrl && k === "a" && (parts.length || sheet().comps.length))
        everything();
      else if (k === "escape" && (Many.on || Many.count())) {
        if (Many.on) Many.tool(false);
        else Many.none();
        renderPanel();
        drawFrame();
      } else if (ctrl || e.altKey) return;
      else if (k === " ") $("play").click();
      else if (k === ".") $("step").click();
      else if (k === "/") add(mouse.x, mouse.y);
      else if (k === "?") return help(), e.preventDefault();
      else if (k === "f") fit();
      else if (k === "s") Many.tool(!Many.on);
      else if (k === "e") Eqs.open();
      else if (k === "r" && Many.count())
        for (let i = e.shiftKey ? 3 : 1; i--; ) Arrange.turn();
      else if (k === "m" && Many.count()) Arrange.mirror();
      else if (k === "l" && Many.count()) Arrange.lock();
      else if (k === "delete" || k === "backspace") {
        if (!remove()) return;
      } else if (arrow && ckt.sel.size) {
        const s = ckt.u * (e.shiftKey ? 5 : 1),
          l = Frames.withEnds(Many.comps()).filter((c) => !c.lock);
        for (const c of l) {
          // one alone goes to the grid; several keep their places to each other
          const on = l.length > 1 ? (v) => +v.toFixed(6) : snap;
          c.x = on(c.x + arrow[0] * s);
          c.y = on(c.y + arrow[1] * s);
        }
        if (l.some(Frames.has)) Frames.wire(l.some((c) => !Frames.deck(c)));
        ckt.trees = null;
        if (Many.machines().length) Move.nudge(arrow[0] * s, arrow[1] * s);
      } else if (
        arrow &&
        Move.nudge(...arrow.map((a) => a * (e.shiftKey ? 0.5 : 0.1)))
      );
      else return;
      e.preventDefault();
      e.stopImmediatePropagation();
    },
    true
  );

  // ---------------------------------------------------------------- numbers you drag

  const numberOf = (td) =>
    td?.parentNode.querySelector(
      "input[type=number]:not(:disabled), input[data-num]:not(:disabled)"
    );
  $("panel").addEventListener("pointerover", (e) => {
    const td = e.target.closest?.("table.props td:first-child");
    if (td && numberOf(td)) {
      td.classList.add("drag");
      td.title = "drag sideways to change it";
    }
  });
  $("panel").addEventListener("pointerdown", (e) => {
    const td = e.target.closest?.("table.props td:first-child"),
      inp = numberOf(td);
    if (!inp || e.button) return;
    const rows = [...$("panel").querySelectorAll("table.props tr")];
    pullNum = {
      row: rows.indexOf(td.parentNode),
      x: e.clientX,
      v: parseFloat(inp.value) || 0,
    };
    $("panel").setPointerCapture(e.pointerId);
    e.preventDefault();
  });
  const setNum = () => {
    const p = pullNum;
    if (!p || p.to === undefined) return;
    p.due = 0;
    // the panel may have been drawn anew: the row is found by its place
    const tr = $("panel").querySelectorAll("table.props tr")[p.row],
      inp = tr && numberOf(tr.firstChild);
    if (!inp || +inp.value === p.to) return;
    inp.value = p.to;
    inp.dispatchEvent(new Event("change"));
  };
  $("panel").addEventListener("pointermove", (e) => {
    const p = pullNum;
    if (!p) return;
    const d = (e.clientX - p.x) * (e.shiftKey ? 0.1 : 1);
    if (Math.abs(d) < 2 && p.to === undefined) return;
    // a hundred points to the right: about twice as much. From nought: tenths
    const size = Math.abs(p.v) || 1,
      to = p.v ? p.v + size * (d > 0 ? 2 ** (d / 100) - 1 : d / 100) : d / 20;
    p.to = +to.toPrecision(3);
    p.due ||= setTimeout(setNum, 40);
  });
  $("panel").addEventListener("pointerup", () => {
    clearTimeout(pullNum?.due);
    setNum();
    pullNum = null;
  });

  // ---------------------------------------------------------------- values as you hover
  const tip = el("div");
  tip.id = "ezTip";
  $("graph").append(tip);
  let over = null;
  function describe(c) {
    const out = [Vacuum.called(c) ?? Circuit.PARTS[c.type].name],
      b = ckt.board && ckt.at?.get(prefix() + c.id);
    if (c.type === "chip") out[0] = c.props.def.name;
    if (b?.n && Circuit.pinsOf(c).length === 2) {
      const v = ckt.board.v(b),
        i = ckt.board.current(b);
      if (Number.isFinite(v)) out.push(short(v, "V"));
      if (Number.isFinite(i)) out.push(short(i, "A"));
    } else if (Frames.has(c) || Extra.has(c) || Robots.has(c)) {
      const l = [];
      (Frames.has(c) ? Frames : Extra.has(c) ? Extra : Robots).live(c, l);
      out.push(...l.filter(Boolean).slice(0, 3));
    }
    return out.join("\n");
  }
  calcHost.addEventListener("pointermove", (e) => {
    over = e.buttons || e.pointerType === "touch" ? null : e;
  });
  calcHost.addEventListener("pointerleave", () => (over = null));
  setInterval(() => {
    const c =
      over && !box && !ropeDraft && ckt.comps.length ? under(over) : null;
    // nothing over a screen: it is there to be looked at
    if (
      !c ||
      c.type === "label" ||
      (c.type === "chip" && c.props.def.view === "glass")
    ) {
      if (tip.style.display !== "none") tip.style.display = "none";
      return;
    }
    let text;
    try {
      text = describe(c);
    } catch {
      text = Vacuum.called(c) ?? Circuit.PARTS[c.type].name;
    }
    if (tip.textContent !== text) tip.textContent = text;
    const r = $("graph").getBoundingClientRect();
    tip.style.display = "block";
    tip.style.left =
      Math.min(over.clientX - r.left + 16, r.width - tip.offsetWidth - 6) +
      "px";
    tip.style.top =
      Math.min(over.clientY - r.top + 18, r.height - tip.offsetHeight - 6) +
      "px";
  }, 120);

  $("hint").innerHTML =
    "Double-click to add a part · drag to move it · right-click for more · <b>?</b> for keys";
  later();
  return {
    undo,
    redo,
    mark,
    add,
    open,
    whole,
    wrong,
    fit,
    copy: copyAll,
    paste: pasteAll,
    beside,
    KEYS,
    score,
    under,
    past,
    next,
  };
})();
