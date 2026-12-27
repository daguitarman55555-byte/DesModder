/*
 * All parts on a shelf along the top: a tab for each kind, its parts in named groups side by
 * side, each a picture with its name (words beat pictures alone, and both together beat words).
 * One kind shows at a time, always in the same place, so hands learn where things are. A group
 * that finds no room folds into one tile that opens downwards; nothing scrolls away unseen.
 * Examples are pictures in a gallery, and the search looks through everything.
 */
const Ribbon = (() => {
  const $ = (id) => document.getElementById(id);
  const el = (tag, cls, text) => {
    const e = document.createElement(tag);
    if (cls) e.className = cls;
    if (text !== undefined) e.textContent = text;
    return e;
  };
  const HOLD = "mech-ribbon";
  const PAGES = [
    [
      "Machines",
      ["Things that move", "anchor cart slider tank ball ground"],
      ["Hung and sprung", "rod elastic spring link rope"],
      ["Wheels and drives", "pulley idler gears gearbox motor"],
      ["Charges and fields", "magnet charge efield bfield"],
    ],
    ["Structures", ["Bars, ropes and soft things", null]],
    [
      "Circuits",
      ["Sources", null],
      ["Basic", null],
      ["Control", null],
      ["Electronics", null],
      ["Machines", null, "Motors and wheels"],
    ],
    ["Chips", ["Your chips", null], ["Logic (5 V)", null]],
    ["Water", ["Water and pipes", null]],
    [
      "Light",
      ["Light sources", null, "Sources"],
      ["Lenses and glass", null],
      ["Mirrors", null],
      ["Waves and polarisation", null],
    ],
    [
      "Beams",
      ["Beams: chamber", null, "Chamber"],
      ["Beams: sources", null, "Sources"],
      ["Beams: fields", null, "Fields and traps"],
      ["Beams: what stops them", null, "What stops them"],
      ["Beams: ions", null, "Ions"],
      ["Beams: ready made", null, "Ready made"],
    ],
    [
      "Matter",
      ["Heat, air and substances", null, "Substances, heat and air"],
      ["Materials", null, "Materials and heat"],
      ["Lightning", null],
      ["Between levels", null, "Beams and detectors"],
    ],
    [
      "Robots",
      ["Robots, ready made", null, "Ready made"],
      ["Robots: body, joints, motors", null, "Body and motors"],
      ["Robots: power, computer, sensors", null, "Power and senses"],
      ["Things for robots", null, "Things to handle"],
      ["Robots", null, "For circuits"],
    ],
  ];
  /** a name that fits under a picture; the whole one is in the tip */
  const SHORT = {
    "Spring between two masses on a cart": "Spring, two masses",
    "Gear train to the wheels": "Gear train",
    "Capacitor plates (uniform E)": "Plates, E field",
    "Coil (uniform B)": "Coil, B field",
    "DC motor + circuit": "DC motor",
    "Memory bit (D flip-flop)": "Memory bit",
    "Bus driver (3-state)": "Bus driver",
    "Program memory (ROM)": "ROM",
    "Memory (RAM)": "RAM",
    "Arrow keys and buttons": "Arrow keys",
    "Intake (put it in a tub)": "Intake",
    "Gear pump and motor": "Gear pump",
    "Glass tube, open on top": "Open tube",
    "Nuclear heat generator": "Nuclear heat",
    "Ram that pushes and pulls": "Ram",
    "Crank with a motor": "Crank",
    "Beam that bends": "Bending beam",
    "Walking machine, one motor": "Walking machine",
    "Colour and metal eye": "Colour eye",
    "Sunlight through a slit": "Sunlight",
    "Mirror on a crystal": "Crystal mirror",
    "Track with runners": "Track, runners",
    "Floor, wall or ramp": "Floor or ramp",
    "Knob (0 to 5 V)": "Knob",
    "Range finder (0 to 5 V)": "Range finder",
    "Motor / generator": "Motor",
    "Colour on the floor": "Floor colour",
    "Bolt to the ground": "Ground bolt",
    "Transistor MOSFET": "MOSFET",
    "Transistor NPN": "NPN transistor",
    "Rover with an arm": "Rover, arm",
    "Range finder": "Range finder",
  };
  const bar = $("ribbon"),
    tabs = $("rtabs"),
    shelf = $("shelf"),
    gallery = $("gallery"),
    find = $("find");
  let kept = {};
  try {
    kept = JSON.parse(localStorage.getItem(HOLD)) ?? {};
  } catch {
    // nothing kept
  }
  const keep = (more) => {
    Object.assign(kept, more);
    try {
      localStorage.setItem(HOLD, JSON.stringify(kept));
    } catch {
      // it works without
    }
  };

  // ---------------------------------------------------------------- tiles
  const sayName = (t) => {
    const d = t.lastElementChild,
      small = d.querySelector("small"),
      name = [...d.childNodes].find((n) => n.nodeType === 3)?.data ?? "";
    t.dataset.name ||= name;
    t.title =
      t.dataset.name +
      (small
        ? `: ${small.textContent}`
        : CKT_HELP[t.dataset.part]
          ? `: ${CKT_HELP[t.dataset.part]}`
          : "");
    small?.remove();
    // a tile is a button for a keyboard and for a screen reader too
    t.tabIndex = 0;
    t.setAttribute("role", "button");
    t.setAttribute("aria-label", t.title);
    d.className = "tn";
    d.textContent = SHORT[t.dataset.name] ?? t.dataset.name;
  };
  /** the middle of the page, or the nearest place to it where nothing stands yet */
  function middle() {
    const X = (view[0] + view[1]) / 2,
      Y = (view[2] + view[3]) / 2,
      w = (view[1] - view[0]) / 9,
      there = [
        ...parts.map((p) => posOf(p.id)).filter(Boolean),
        ...sheet().comps.map((c) => [c.x, c.y]),
      ];
    for (let ring = 0; ring < 4; ring++)
      for (let i = 0; i < (6 * ring || 1); i++) {
        const a = (i / (6 * ring || 1)) * 2 * Math.PI,
          x = X + ring * w * Math.cos(a),
          y = Y + ring * w * 0.8 * Math.sin(a);
        if (there.every((p) => Math.hypot(p[0] - x, p[1] - y) > 0.8 * w))
          return { x, y, free: true };
      }
    return { x: X, y: Y, free: true };
  }
  /** the same tile once more, for a search or a build: it can be dragged and pressed too */
  function twin(t) {
    const g = t.cloneNode(true),
      cv = t.querySelector("canvas");
    if (cv) g.querySelector("canvas").getContext("2d").drawImage(cv, 0, 0);
    wire(g);
    g.addEventListener("dragstart", (e) =>
      e.dataTransfer.setData(
        "text/plain",
        (g.classList.contains("cpart") ? "c:" : "") + g.dataset.part
      )
    );
    if (g.classList.contains("cpart"))
      g.addEventListener("click", () => placeCircuit(g.dataset.part, middle()));
    return g;
  }
  function wire(t) {
    if (t.classList.contains("cpart")) return;
    t.addEventListener("click", () =>
      t.dataset.part === "rope" ? startRope() : place(t.dataset.part, middle())
    );
  }

  // ---------------------------------------------------------------- the shelf
  const pages = new Map(); // tab name → { b, page, groups }
  function groupBox(name) {
    const g = el("div", "rg"),
      tiles = el("div", "tiles"),
      more = el("button", "fold");
    g.append(tiles, more, el("b", "", name));
    more.setAttribute("aria-label", `${name}: show its parts`);
    more.onclick = () => (g.classList.contains("open") ? shut() : drop(g));
    g.tiles = tiles;
    g.more = more;
    return g;
  }
  /** a folded group opens downwards, under its tile */
  function drop(g) {
    shut();
    const r = g.getBoundingClientRect();
    g.classList.add("open");
    const w = g.tiles.offsetWidth;
    g.tiles.style.left =
      Math.max(8, Math.min(r.left, innerWidth - w - 8)) + "px";
    g.tiles.style.top = r.bottom - 2 + "px";
  }
  function shut() {
    for (const g of shelf.querySelectorAll(".rg.open"))
      g.classList.remove("open");
  }
  let at = null;
  function fit() {
    const P = pages.get(at);
    if (!P?.groups || shelf.hidden) return;
    shut();
    for (const g of P.groups) g.classList.remove("folded");
    // the last ones fold first; groups of two only when that is not enough, and after them it scrolls
    const back = P.groups.toReversed(),
      size = (g) => g.tiles.children.length;
    for (const g of [
      ...back.filter((g) => size(g) > 2),
      ...back.filter((g) => size(g) === 2),
    ]) {
      if (P.page.scrollWidth <= P.page.clientWidth) break;
      if (!g.tiles.querySelector(".part")) continue;
      // four of its pictures, small: one sees what is in it
      const some = el("span", "few");
      for (const t of [...g.tiles.querySelectorAll(".part")].slice(0, 4)) {
        const pic = t.firstElementChild,
          copy = pic.cloneNode(true);
        if (copy.tagName === "CANVAS") copy.getContext("2d").drawImage(pic, 0, 0); // prettier-ignore
        some.append(copy);
      }
      g.more.replaceChildren(
        some,
        el("span", "tn", `${g.tiles.querySelectorAll(".part").length} parts ▾`)
      );
      g.classList.add("folded");
    }
  }
  function pick(name, { open = true } = {}) {
    shut();
    const P = pages.get(name);
    at = name;
    for (const [k, p] of pages) {
      p.b.setAttribute("aria-selected", k === name);
      if (p.page) p.page.hidden = k !== name;
    }
    if (open) show(true);
    if (P.page) {
      showGallery(false);
      keep({ at });
    }
    fit();
  }
  /** folded away, a tab lets the shelf down over the page, until something is taken from it */
  const folded = () => bar.classList.contains("small");
  function show(on) {
    const was = shelf.hidden;
    shelf.hidden = !on;
    if (was !== shelf.hidden) fit();
  }
  const chevron = $("rfold");
  function setFold(small) {
    // the page keeps its middle and its scale when its height changes
    const v = [...view],
      h = calcHost.clientHeight;
    bar.classList.toggle("small", small);
    chevron.textContent = small ? "▾" : "▴";
    chevron.title = small ? "Keep the parts in sight" : "Fold the parts away";
    chevron.setAttribute("aria-expanded", !small);
    show(!small);
    keep({ small });
    requestAnimationFrame(() => {
      const k = calcHost.clientHeight / h,
        c = (v[2] + v[3]) / 2,
        r = ((v[3] - v[2]) / 2) * k;
      calc.resize();
      if (h) fitBounds([v[0], v[1], c - r, c + r]);
    });
  }
  chevron.onclick = () => setFold(!folded());

  function fill() {
    const byName = new Map();
    for (const d of $("cparts").querySelectorAll("details"))
      byName.set(d.querySelector("summary").textContent, d);
    const machine = (type) => $("parts").querySelector(`[data-part="${type}"]`);
    for (const [name, ...list] of PAGES) {
      const page = el("div", "rpage"),
        groups = [];
      page.setAttribute("role", "tabpanel");
      for (const [from, types, said] of list) {
        const g = groupBox(said ?? from);
        if (types)
          for (const t of types.split(" ")) {
            const e = machine(t);
            wire(e);
            g.tiles.append(e);
          }
        else {
          const d = byName.get(from);
          if (!d) continue;
          byName.delete(from);
          g.tiles.append(...d.querySelectorAll(".part, #newchip"));
          if (d.id) {
            d.removeAttribute("id");
            g.tiles.id = "chipGroup";
          }
        }
        groups.push(g);
        page.append(g);
      }
      add(name, page, groups);
    }
    // a kind that a new file brings and that is not in the list above
    const rest = pages.get("Matter");
    for (const [name, d] of byName) {
      const g = groupBox(name);
      g.tiles.append(...d.querySelectorAll(".part"));
      rest.groups.push(g);
      rest.page.append(g);
    }
    // what makes new parts stands first among the chips
    const chips = pages.get("Chips"),
      g = groupBox("New");
    g.tiles.append($("makepart"), $("newchip"));
    g.classList.add("makers");
    chips.groups.unshift(g);
    chips.page.prepend(g);
    for (const t of shelf.querySelectorAll(".part")) sayName(t);
    add("Examples");
  }
  function add(name, page, groups) {
    const b = el("button", "", name);
    b.setAttribute("role", "tab");
    tabs.append(b);
    pages.set(name, { b, page, groups });
    if (page) shelf.append(page);
    b.onclick = () => {
      if (!page) return showGallery(gallery.hidden);
      // the open tab folds the shelf away again, if it only came down for a moment
      if (folded() && at === name && !shelf.hidden && gallery.hidden)
        return show(false);
      pick(name);
    };
  }
  {
    // the list of chips is written anew when one is made
    const old = chipPalette;
    chipPalette = () => {
      const new0 = $("newchip"),
        home = new0?.parentNode;
      old();
      const d = $("chipGroup");
      if (!d) return;
      // its button stays where the makers are
      if (home && home !== d) {
        d.querySelector("#newchip")?.remove();
        if (!new0.isConnected) home.append(new0);
      }
      for (const t of d.querySelectorAll(".part")) sayName(t);
      if (at === "Chips") fit();
    };
  }

  // ---------------------------------------------------------------- examples, as pictures
  const slug = (n) =>
    n
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, "-")
      .replace(/^-|-$/g, "");
  const SETS = [...$("presets").querySelectorAll("details")].map((d) => [
    d.querySelector("summary").textContent,
    [...d.querySelectorAll("button")].map((b) => b.textContent),
  ]);
  {
    // an example that a later file brings, and no set has
    const all = new Set(SETS.flatMap((s) => s[1]));
    for (const n of Object.keys(PRESETS).filter((n) => !all.has(n)))
      SETS.find(
        (s) => s[0] === (Scope.HOME[n] ?? "Matter, water and wind")
      )[1].push(n);
  }
  let current = null;
  function card(name) {
    const b = el("button", "card"),
      img = el("img");
    b.dataset.example = name;
    img.loading = "lazy";
    img.alt = "";
    img.width = 192;
    img.height = 108;
    img.onerror = () => img.remove();
    img.src = `thumbs/${slug(name)}.webp`;
    b.append(img, el("span", "", name));
    b.classList.toggle("on", name === current);
    b.onclick = () => {
      find.value = ""; // found
      loadPreset(name);
    };
    return b;
  }
  let set = kept.set ?? SETS[0][0];
  function showGallery(on, words = "") {
    const P = pages.get("Examples");
    gallery.hidden = !on;
    P.b.setAttribute("aria-selected", on && !words);
    if (at && !on) pages.get(at).b.setAttribute("aria-selected", true);
    else if (at) pages.get(at).b.setAttribute("aria-selected", false);
    if (!on) return;
    shut();
    gallery.replaceChildren();
    if (words) return found(words);
    const chips = el("div", "sets"),
      cards = el("div", "cards");
    if (!SETS.some((s) => s[0] === set)) set = SETS[0][0];
    for (const [name, list] of SETS) {
      const b = el("button", name === set ? "on" : "");
      b.append(name, el("i", "", ` ${list.length}`));
      b.onclick = () => {
        set = name;
        keep({ set });
        showGallery(true);
      };
      chips.append(b);
      if (name === set) cards.append(...list.map(card));
    }
    const empty = el("button", "empty", "Empty plane");
    empty.onclick = () => {
      emptyPlane();
      current = null;
      showGallery(false);
    };
    chips.append(empty);
    gallery.append(chips, cards);
  }
  {
    const load = loadPreset;
    loadPreset = (name) => {
      Side.fresh();
      load(name);
      current = name;
      showGallery(false);
      if (folded()) show(false);
    };
  }

  // ---------------------------------------------------------------- the search
  const nameOf = (t) =>
    (t.classList.contains("cpart") ? "c:" : "") + t.dataset.part;
  /** what was placed last comes first, without its other copies; six are enough */
  let lately = Array.isArray(kept.lately) ? kept.lately : [];
  const used = (name) => {
    lately = [name, ...lately.filter((x) => x !== name)].slice(0, 6);
    keep({ lately });
  };
  {
    const one = place,
      two = placeCircuit;
    place = (type, m) => {
      used(type);
      return one(type, m);
    };
    placeCircuit = (type, m, dropped) => {
      used("c:" + type);
      return two(type, m, dropped);
    };
  }
  /** nothing typed yet: what was used lately, and what can be joined to the part that is chosen */
  function start() {
    const tiles = [...shelf.querySelectorAll(".part")],
      host = selected && parts.find((p) => p.id === selected),
      row = (words, list) => {
        if (!list.length) return;
        const r = el("div", "tiles");
        r.append(...list.map(twin));
        gallery.append(el("b", "", words), r);
      };
    gallery.hidden = false;
    gallery.replaceChildren();
    row(
      "Used lately",
      lately.map((n) => tiles.find((t) => nameOf(t) === n)).filter(Boolean)
    );
    // a charge, a field or a motor has no place of its own to join things to
    if (host && posOf(host.id))
      row(
        `Can be joined to ${Scope.whose({ kind: "part", id: host.id })}`,
        tiles.filter(
          (t) =>
            !t.classList.contains("cpart") &&
            Joints.find(
              t.dataset.part,
              posOf(host.id),
              (h) => h === host
            )?.on.includes(host)
        )
      );
    if (!gallery.children.length) gallery.hidden = true;
  }
  find.onfocus = () => find.value.trim() || start();
  /** the view glides to a part that is on the sheet, and the part is chosen */
  function goTo(x) {
    endFind();
    const m = x.machine && posOf(x.id),
      at = m || [x.c.x, x.c.y],
      [l, r, b, t] = view,
      // as near as before, but never so far off that the part is lost
      w = Math.min((r - l) / 2, 8),
      h = (w * (t - b)) / (r - l);
    Many.none();
    Many.choose(x.machine ? [x.id] : []);
    ckt.sel = new Set(x.machine ? [] : [x.id]);
    renderPanel();
    Side.pick("part");
    Chips.glide([at[0] - w, at[0] + w, at[1] - h, at[1] + h], 0.6);
  }
  /** all that stands on the sheet, with what its panel calls it and what is written beside it */
  function onSheet() {
    const all = [
      ...parts
        .filter((p) => posOf(p.id))
        .map((p) => ({
          id: p.id,
          machine: true,
          name: Scope.whose({ kind: "part", id: p.id }),
          more: p.type,
        })),
      ...sheet().comps.map((c) => ({
        id: c.id,
        c,
        name: Scope.whose({ kind: "comp", id: c.id }),
        more: shortValue(c, c.S) || "",
      })),
    ];
    // many of one name: numbered row by row, as one reads
    const same = new Map();
    for (const x of all)
      if (x.c) same.set(x.name, [...(same.get(x.name) ?? []), x]);
    for (const L of same.values())
      if (L.length > 1)
        L.sort((a, b) => b.c.y - a.c.y || a.c.x - b.c.x).forEach(
          (x, k) => (x.name += ` ${k + 1}`)
        );
    return all;
  }
  function found(text) {
    const words = text.toLowerCase().split(/\s+/).filter(Boolean),
      best = (list, name, group) =>
        list
          .map((x) => [Ease.score(name(x), group(x), words), x])
          .filter((x) => x[0] > 0)
          .sort((a, b) => b[0] - a[0])
          .map((x) => x[1]);
    const tiles = best(
        [...shelf.querySelectorAll(".part")],
        (t) => t.dataset.name,
        (t) =>
          `${t.title} ${t.closest(".rg").lastElementChild.textContent} ${ALSO[nameOf(t)] ?? ""}`
      ).slice(0, 24),
      ex = best(
        SETS.flatMap(([s, l]) => l.map((n) => [n, s])),
        (x) => x[0],
        (x) => x[1]
      ).slice(0, 12);
    if (tiles.length) {
      const row = el("div", "tiles");
      row.append(...tiles.map(twin));
      gallery.append(el("b", "", "Parts"), row);
    }
    const here = best(
      onSheet(),
      (x) => `${x.name} ${x.more}`,
      () => ""
    );
    if (here.length) {
      const row = el("div", "there");
      row.append(
        ...here.slice(0, 16).map((x) => {
          const b = el("button", "", x.name);
          if (!x.machine && x.more) b.append(el("small", "", ` ${x.more}`));
          b.onclick = () => goTo(x);
          return b;
        })
      );
      if (here.length > 16)
        row.append(el("span", "note", `and ${here.length - 16} more`));
      gallery.append(el("b", "", "On this sheet"), row);
    }
    if (ex.length) {
      const row = el("div", "cards");
      row.append(...ex.map((x) => card(x[0])));
      gallery.append(el("b", "", "Examples"), row);
    }
    if (!tiles.length && !ex.length && !here.length) {
      const b = el("button", "primary", "Make a part…");
      b.onclick = () => {
        endFind();
        MakerUI.open();
      };
      gallery.append(
        el("p", "note", `Nothing is called “${text}”. You can make it:`),
        b
      );
    }
  }
  function endFind() {
    find.value = "";
    find.blur();
    showGallery(false);
  }
  find.oninput = () => {
    const words = find.value.trim();
    showGallery(!!words, words);
    if (!words) start();
  };
  find.onkeydown = (e) => {
    if (e.key === "Escape") endFind();
    else if (e.key === "Enter") {
      if (find.value.trim())
        gallery.querySelector(".part, .there button, .card, .primary")?.click();
      endFind();
    } else if (e.key === "ArrowDown") {
      gallery.querySelector(".part, .there button, .card, .primary")?.focus();
      e.preventDefault();
    }
  };
  addEventListener("keydown", (e) => {
    if (e.key === "Escape") {
      shut();
      if (!gallery.hidden) endFind();
      if (folded()) show(false);
    } else if (e.key.toLowerCase() === "k" && (e.ctrlKey || e.metaKey)) {
      e.preventDefault();
      find.focus();
      find.select();
    }
  });
  // pressed elsewhere: what came down goes up again
  addEventListener("pointerdown", (e) => {
    if (e.target.closest?.("#ribbon")) {
      if (!e.target.closest(".rg.open")) shut();
      return;
    }
    shut();
    if (!gallery.hidden) endFind();
    if (folded()) show(false);
  });
  // a part on its way: the page must be seen under it
  document.addEventListener("dragstart", (e) => {
    if (!e.target.closest?.("#ribbon")) return;
    setTimeout(() => bar.classList.add("carry"));
  });
  document.addEventListener("dragend", () => {
    if (!bar.classList.contains("carry")) return;
    bar.classList.remove("carry");
    shut();
    if (!gallery.hidden) endFind();
    if (folded()) show(false);
  });
  // ---------------------------------------------------------------- a part in the hand
  /*
   * Clicked with the mouse, a part hangs on the pointer and the next click sets it down there; with
   * Shift it stays in the hand for another. So nobody has to look for it in the middle of the sheet and
   * carry it off, nor to keep a button pressed all the way. A double click still puts it in the middle,
   * and so does the keyboard, which has no pointer.
   */
  let hand = null; // { t: its tile, pic: what hangs on the pointer, one: [type, is it a circuit's] }
  function letGo() {
    if (!hand) return;
    hand.pic.remove();
    hand.t.classList.remove("held");
    Joints.hold(null);
    hand = null;
    bar.classList.remove("carry");
  }
  function take(t, e) {
    letGo();
    document.activeElement?.blur(); // the keys are for what is in the hand
    const pic = el("div", "inhand");
    pic.append(t.firstElementChild.cloneNode(true));
    if (pic.firstChild.tagName === "CANVAS")
      pic.firstChild.getContext("2d").drawImage(t.firstElementChild, 0, 0);
    document.body.append(pic);
    hand = { t, pic, one: [t.dataset.part, t.classList.contains("cpart")] };
    t.classList.add("held");
    shut();
    if (!gallery.hidden) endFind();
    if (folded()) show(false);
    follow(e);
    toast(`${t.dataset.name}: click where it goes. Shift keeps it in the hand, Esc puts it back.`); // prettier-ignore
  }
  function follow(e) {
    hand.pic.style.transform = `translate(${e.clientX}px,${e.clientY}px) translate(-50%,-50%)`;
    const [type, wired] = hand.one,
      over = calcHost.contains(e.target);
    hand.pic.classList.toggle("off", !over);
    if (wired) return;
    const m = toMath(e);
    Joints.hold(type === "tank" ? "slider" : type, over ? [m.x, m.y] : null);
  }
  bar.addEventListener(
    "click",
    (e) => {
      const t = e.target.closest?.(".part[data-part]");
      // a key or a script has no place to point at; a rope asks for its places itself
      if (!t || !e.isTrusted || !e.detail || t.dataset.part === "rope") return;
      if (e.detail === 1) {
        e.stopPropagation();
        take(t, e);
      } else letGo(); // the second click of two: to the middle, as the tile itself does it
    },
    true
  );
  addEventListener("pointermove", (e) => hand && follow(e), true);
  let down = false; // the press that set it down, so that its release does nothing more
  addEventListener(
    "pointerdown",
    (e) => {
      down = false;
      if (!hand || e.target.closest?.("#ribbon")) return;
      if (e.button || !calcHost.contains(e.target)) return letGo();
      e.preventDefault();
      e.stopImmediatePropagation();
      down = true;
      const [type, wired] = hand.one,
        m = toMath(e);
      if (!e.shiftKey) letGo();
      if (wired) placeCircuit(type, m, true);
      else place(type, m);
    },
    true
  );
  for (const k of ["mousedown", "pointerup", "mouseup", "click"])
    addEventListener(
      k,
      (e) => {
        if (!down) return;
        if (k === "click") down = false;
        e.preventDefault();
        e.stopImmediatePropagation();
      },
      true
    );
  addEventListener(
    "keydown",
    (e) => {
      if (e.key !== "Escape" || !hand) return;
      letGo();
      e.stopImmediatePropagation();
    },
    true
  );

  // the shelf by keyboard: arrows go from tile to tile, Enter or Space takes one
  bar.addEventListener("keydown", (e) => {
    const t = e.target.closest?.(".part, .fold");
    if (!t || t !== document.activeElement) return;
    const box = t.closest(".rg.open > .tiles, .rpage, #gallery"),
      all = [...box.querySelectorAll(".part, .fold")].filter(
        (x) => x.offsetParent || x.getClientRects().length
      ),
      i = all.indexOf(t),
      to = {
        ArrowRight: i + 1,
        ArrowLeft: i - 1,
        Home: 0,
        End: all.length - 1,
      }[e.key];
    if (to !== undefined) {
      all[(to + all.length) % all.length].focus();
      all[(to + all.length) % all.length].scrollIntoView({
        block: "nearest",
        inline: "nearest",
      });
    } else if (e.key === "Enter" || e.key === " ") {
      t.click();
      const g = t.closest(".rg");
      if (t.classList.contains("fold"))
        g.querySelector(".tiles .part")?.focus();
      // what was placed is chosen: the arrows now move it
      else {
        t.blur();
        shut();
      }
    } else return;
    e.preventDefault();
    e.stopPropagation();
  });
  tabs.addEventListener("keydown", (e) => {
    const d = { ArrowRight: 1, ArrowLeft: -1 }[e.key],
      all = [...tabs.children],
      i = all.indexOf(document.activeElement);
    if (!d || i < 0) return;
    e.preventDefault();
    all[(i + d + all.length) % all.length].focus();
  });

  /** brings a part's tile into sight and gives the element that is seen */
  function reveal(what) {
    const t =
      typeof what === "string"
        ? shelf.querySelector(`.part[data-part="${CSS.escape(what)}"]`)
        : what;
    const page = t?.closest(".rpage");
    if (!page) return t;
    for (const [k, p] of pages)
      if (p.page === page && (at !== k || shelf.hidden || !gallery.hidden))
        pick(k);
    const g = t.closest(".rg");
    if (g.classList.contains("folded") && !g.classList.contains("open"))
      drop(g);
    return t;
  }

  fill();
  pick(pages.get(kept.at)?.page ? kept.at : "Machines");
  if (kept.small) setFold(true);
  new ResizeObserver(fit).observe(shelf);
  document.fonts?.ready.then(fit);
  // the clock and its settings stand beside the levels when there is room, which is measured:
  // the words are not equally long in both modes, nor in every font
  const settle = () => {
    const bar = $("bar"),
      levels = $("levelbar"),
      last = [...levels.children].filter((x) => x !== bar).at(-1),
      need = [...bar.children].reduce((s, x) => s + x.offsetWidth + 6, 24),
      room =
        levels.getBoundingClientRect().right -
        last.getBoundingClientRect().right;
    const up = need <= room;
    if (up !== (bar.parentNode === levels))
      up ? levels.append(bar) : $("graph").prepend(bar);
  };
  addEventListener("resize", settle);
  $("levelbar").addEventListener("click", () => setTimeout(settle));
  document.fonts?.ready.then(settle);
  addEventListener("load", settle); // files after this one add their buttons too
  settle();
  return { reveal, middle, pick, shut, slug, fold: setFold, SETS };
})();
