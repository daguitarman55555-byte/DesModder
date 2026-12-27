/*
 * The workshop's parts along the top, laid out as in the 2D builder (Rafael, 2026-12-26: "remodel so it
 * has the same kind of menu layout as 2d"): a tab for each kind, its parts in named groups side by side,
 * each a picture with its name; a group without room folds into one tile that opens downwards; examples
 * are pictures in a gallery; one search goes through everything. A part that is clicked hangs on the
 * pointer, and the next click sets it down there.
 */
const Shelf = (() => {
  const $ = (id) => document.getElementById(id),
    { min, max, hypot, PI, cos, sin } = Math;
  const el = (tag, cls, text) => {
    const e = document.createElement(tag);
    if (cls) e.className = cls;
    if (text !== undefined) e.textContent = text;
    return e;
  };
  const HOLD = "workshop-ribbon",
    bar = $("ribbon"),
    tabs = $("rtabs"),
    shelf = $("shelf"),
    gallery = $("gallery"),
    find = $("type");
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

  // ---------------------------------------------------------------- pictures of the parts
  /** the parts seen from the front right and above, their triangles from far to near */
  function portrait(cv, list, colourOf) {
    const k = devicePixelRatio > 1 ? 2 : 1.5,
      [w, h] = [cv.width, cv.height].map((x) => x);
    cv.style.width = w + "px";
    cv.style.height = h + "px";
    cv.width = w * k;
    cv.height = h * k;
    const [a, e] = [0.75, 0.5],
      d = [cos(a) * cos(e), sin(a) * cos(e), sin(e)],
      s = [-sin(a), cos(a), 0],
      u = [-cos(a) * sin(e), -sin(a) * sin(e), cos(e)],
      dot = (p, q) => p[0] * q[0] + p[1] * q[1] + p[2] * q[2],
      sun = [0.36, 0.72, 0.6];
    const all = [];
    let [x0, x1, y0, y1] = [1e9, -1e9, 1e9, -1e9];
    for (const p of list) {
      const S = Machine.solid(p),
        col = colourOf(p);
      for (const q of S.skin) {
        const pts = q.p.map((v) => Mat.at(p.m, v)),
          n = Mat.to(p.m, q.n[0] ?? q.n);
        // what looks away is not seen
        const g = [0, 1, 2].map((i) => pts[1][i] - pts[0][i]),
          f = [0, 1, 2].map((i) => pts[2][i] - pts[0][i]),
          c = [g[1] * f[2] - g[2] * f[1], g[2] * f[0] - g[0] * f[2], g[0] * f[1] - g[1] * f[0]], // prettier-ignore
          l = hypot(...c) || 1,
          face = c.map((v) => v / l);
        if (dot(face, d) <= 0) continue;
        const flat = pts.map((v) => [dot(v, s), -dot(v, u)]);
        for (const [x, y] of flat) (x0 = min(x0, x)), (x1 = max(x1, x)), (y0 = min(y0, y)), (y1 = max(y1, y)); // prettier-ignore
        const N = Number.isFinite(n?.[0]) ? n : face,
          light = 0.5 + 0.55 * max(0, dot(N, sun)) + 0.1 * max(0, N[2]);
        all.push([pts.reduce((m, v) => m + dot(v, d), 0) / pts.length, flat, col.map((v) => min(255, 255 * v * light) | 0)]); // prettier-ignore
      }
    }
    if (!all.length) return;
    all.sort((p, q) => p[0] - q[0]);
    const c = cv.getContext("2d"),
      z = min((cv.width - 3 * k) / (x1 - x0 || 1), (cv.height - 3 * k) / (y1 - y0 || 1)), // prettier-ignore
      X = (x) => cv.width / 2 + (x - (x0 + x1) / 2) * z,
      Y = (y) => cv.height / 2 + (y - (y0 + y1) / 2) * z;
    c.lineWidth = 0.7;
    c.lineJoin = "round";
    for (const [, flat, col] of all) {
      c.fillStyle = c.strokeStyle = `rgb(${col.join()})`;
      c.beginPath();
      for (const [x, y] of flat) c.lineTo(X(x), Y(y));
      c.closePath();
      c.fill();
      c.stroke(); // so that no gap shows between two that touch
    }
  }
  const tone = (p) => {
    const c = p.colour ?? Machine.STUFF[p.stuff]?.c ?? Machine.STUFF.steel.c;
    // a black tyre on a dark page and a white one on a light page: neither may vanish
    return c.slice(0, 3).map((v) => 0.16 + 0.76 * v);
  };
  // pictures come one after another, when nothing else is to be done
  const later = [],
    idle = window.requestIdleCallback ?? ((f) => setTimeout(f, 30));
  function work() {
    const f = later.shift();
    if (!f) return;
    try {
      f();
    } catch (e) {
      console.warn(e);
    }
    if (later.length) idle(work, { timeout: 120 });
  }
  const soon = (f) => {
    if (later.push(f) === 1) idle(work, { timeout: 120 });
  };
  const whole = (p) => ({ id: "x", names: {}, stuff: "steel", m: Mat.id(), ...p }); // prettier-ignore
  const picture = (w, h, make) => {
    const cv = el("canvas");
    cv.width = w;
    cv.height = h;
    cv.style.width = w + "px";
    cv.style.height = h + "px";
    soon(() => portrait(cv, make(), tone));
    return cv;
  };
  const drawn = (path, extra = "") => {
    const s = el("span");
    s.innerHTML = `<svg width="40" height="32" viewBox="0 0 40 32" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linejoin="round" stroke-linecap="round" ${extra}>${path}</svg>`;
    return s.firstChild;
  };

  // ---------------------------------------------------------------- tiles
  /** o: { name, tip, pic, part: () => what is put down, act: () => what is done at once } */
  function tile(o) {
    const t = el("div", "part");
    t.append(o.pic(), el("div", "tn", o.short ?? o.name));
    t.dataset.name = o.name;
    if (o.id) t.dataset.part = o.id;
    t.title = o.tip ? `${o.name}: ${o.tip}` : o.name;
    t.tabIndex = 0;
    t.setAttribute("role", "button");
    t.setAttribute("aria-label", t.title);
    t.of = o;
    t.onpointerdown = (e) => {
      if (o.part && !e.button) grab = { t, x: e.clientX, y: e.clientY };
    };
    t.onclick = (e) => {
      if (t.dataset.dragged) return;
      if (!o.part) return o.act();
      // a key or a script has no place to point at, and a double click means the middle
      if (!e.isTrusted || !e.detail || e.detail > 1) {
        letGo();
        return Page.put(o.part());
      }
      take(t, e);
    };
    return t;
  }
  const SHORT = {
    "Plate with four holes": "Plate, four holes",
    "Shaft with a shoulder": "Shaft, shoulder",
    "Crankshaft, one throw": "Crankshaft",
    "Cylinder with cooling fins": "Finned cylinder",
    "Cylinder head with a plug": "Head with plug",
    "Wheel with a tyre": "Wheel, tyre",
  };
  const ready = (r) => {
    const names = Ready.L[r.id][5] ?? {};
    return {
      id: r.id,
      name: r.name,
      short: SHORT[r.name],
      group: r.group,
      tip: Object.values(names).join(", "),
      pic: () => picture(46, 32, () => [whole(Ready.make(r.id))]),
      part: () => Ready.make(r.id),
    };
  };
  const DRAW = [
    ["box", "Rectangle", '<path d="M7 8h26v16H7z"/>'],
    ["circle", "Circle", '<circle cx="20" cy="16" r="11"/>'],
    ["pts", "Lines", '<path d="M7 25 12 7l12 5 9-4-3 17z"/>'],
    ["slot", "Long hole", '<rect x="5" y="9" width="30" height="14" rx="7"/>'],
    ["gear", "Gear", '<circle cx="20" cy="16" r="4"/><circle cx="20" cy="16" r="10.500" stroke-dasharray="4 2.600" stroke-width="4"/>'], // prettier-ignore
  ].map(([k, name, path]) => ({
    name,
    group: "Draw an outline",
    tip: "draw it on the floor or on the chosen part, then push it out or turn it round",
    pic: () => drawn(path),
    act: () => Page.startSketch("top", undefined, k),
  }));
  const FILES = [
    {
      name: "Open a CAD file",
      short: "CAD file",
      group: "Bring in",
      tip: "STEP, STL, OBJ or 3MF; it can also be dropped on the page",
      pic: () => drawn('<path d="M12 4h12l6 6v18H12zM24 4v6h6M21 14v9m-4-4 4 4 4-4"/>'), // prettier-ignore
      act: () => $("file").click(),
    },
  ];
  const stuffs = () =>
    Object.keys(Machine.STUFF).map((k) => ({
      name: k[0].toUpperCase() + k.slice(1),
      group: /oak|pine|wood|concrete|brick|glass/.test(k)
        ? "Wood, stone, glass"
        : /plastic|nylon|acrylic|rubber/.test(k)
          ? "Plastics and rubber"
          : "Metals",
      tip: `${Machine.STUFF[k].rho} kg/m³. Click it to make the chosen parts of it`, // prettier-ignore
      pic: () =>
        picture(34, 32, () => [whole({ stuff: k, steps: [{ id: "s", do: "push", at: "top", draw: [{ box: [-10, -10, 10, 10], r: 3 }], h: 14 }] })]), // prettier-ignore
      act: () => Page.paintWith(k),
    }));
  const JOIN = [
    ["weld", "Fixed", '<path d="M5 20h30v7H5zM13 8h14v12H13zM10 20l3-4M30 20l-3-4"/>'],
    ["hinge", "Hinge", '<circle cx="20" cy="16" r="4"/><path d="M4 12h12M4 20h12M24 12h12v8H24"/>'],
    ["slide", "Slide", '<path d="M4 22h32M12 12h16v10H12zM8 6h24m-4-3 4 3-4 3M12 3 8 6l4 3"/>'],
    ["both", "Slide and turn", '<path d="M4 16h32M13 9h14v14H13zM31 6a8 8 0 0 1 0 20"/>'],
    ["ball", "Ball joint", '<circle cx="20" cy="15" r="7"/><path d="M9 18a11 11 0 0 0 22 0M20 8V2"/>'],
  ].map(([k, name, path]) => ({
    name,
    group: "Between the two chosen",
    tip: "choose two parts first, the second with Shift",
    pic: () => drawn(path),
    act: () => Page.joinAs(k),
  })); // prettier-ignore
  const FIND = [
    {
      name: "Find the joints",
      group: "By itself",
      tip: "looks at all parts that touch and joins them as they fit",
      pic: () => drawn('<circle cx="17" cy="14" r="9"/><path d="m24 21 9 8M13 14h8M17 10v8"/>'), // prettier-ignore
      act: () => Page.findJoints(),
    },
    {
      name: "Put together",
      group: "By itself",
      tip: "brings the two chosen parts to where they fit (J)",
      pic: () => drawn('<path d="M4 9h12v14H4zM24 9h12v14H24zM19 16h2m-9-3 4 3-4 3m16-6-4 3 4 3"/>'), // prettier-ignore
      act: () => Page.together(),
    },
  ];

  // ---------------------------------------------------------------- the shelf
  const pages = new Map(); // name → { b, page, groups }
  function groupBox(name, list) {
    const g = el("div", "rg"),
      tiles = el("div", "tiles"),
      more = el("button", "fold");
    tiles.append(...list.map(tile));
    g.append(tiles, more, el("b", "", name));
    more.setAttribute("aria-label", `${name}: show its parts`);
    more.onclick = () => (g.classList.contains("open") ? shut() : drop(g));
    Object.assign(g, { tiles, more });
    return g;
  }
  function drop(g) {
    shut();
    const r = g.getBoundingClientRect();
    g.classList.add("open");
    g.tiles.style.left = max(8, min(r.left, innerWidth - g.tiles.offsetWidth - 8)) + "px"; // prettier-ignore
    g.tiles.style.top = r.bottom - 2 + "px";
  }
  function shut() {
    for (const g of shelf.querySelectorAll(".rg.open")) g.classList.remove("open"); // prettier-ignore
  }
  let at = null;
  function fit() {
    const P = pages.get(at);
    if (!P?.page || shelf.hidden) return;
    shut();
    for (const g of P.groups) g.classList.remove("folded");
    for (const g of P.groups
      .toReversed()
      .filter((g) => g.tiles.children.length > 2)) {
      // prettier-ignore
      if (P.page.scrollWidth <= P.page.clientWidth) break;
      const some = el("span", "few");
      for (const t of [...g.tiles.children].slice(0, 4)) {
        const pic = t.firstElementChild,
          copy = pic.cloneNode(true);
        if (copy.tagName === "CANVAS") copy.getContext("2d").drawImage(pic, 0, 0); // prettier-ignore
        some.append(copy);
      }
      g.more.replaceChildren(some, el("span", "tn", `${g.tiles.children.length} parts ▾`)); // prettier-ignore
      g.classList.add("folded");
    }
  }
  const folded = () => bar.classList.contains("small");
  function show(on) {
    shelf.hidden = !on;
    fit();
  }
  function pick(name, open = true) {
    shut();
    at = name;
    for (const [k, p] of pages) {
      p.b.setAttribute("aria-selected", k === name);
      if (p.page) p.page.hidden = k !== name;
    }
    showGallery(false);
    keep({ at });
    if (open) show(true);
  }
  function add(name, groups) {
    let P = pages.get(name);
    if (!P) {
      const b = el("button", "", name);
      b.setAttribute("role", "tab");
      tabs.append(b);
      pages.set(name, (P = { b }));
      if (groups) {
        P.page = el("div", "rpage");
        P.page.setAttribute("role", "tabpanel");
        shelf.append(P.page);
      }
      b.onclick = () => {
        if (!groups) return showGallery(gallery.hidden);
        if (folded() && at === name && !shelf.hidden && gallery.hidden) return show(false); // prettier-ignore
        pick(name);
      };
    }
    if (!groups) return;
    P.groups = groups
      .filter(([, l]) => l.length)
      .map(([n, l]) => groupBox(n, l));
    P.page.replaceChildren(
      ...(P.groups.length
        ? P.groups
        : [el("p", "note", "Nothing yet. Choose a part and press “To my shelf” in its panel: it is kept here for every machine.")]) // prettier-ignore
    );
    if (at === name) fit();
  }
  const by = (list) => Object.entries(Object.groupBy(list, (o) => o.group));
  const chevron = $("rfold");
  function setFold(small) {
    bar.classList.toggle("small", small);
    chevron.textContent = small ? "▾" : "▴";
    chevron.title = small ? "Keep the parts in sight" : "Fold the parts away";
    chevron.setAttribute("aria-expanded", !small);
    show(!small);
    keep({ small });
  }
  chevron.onclick = () => setFold(!folded());

  // ---------------------------------------------------------------- examples and the search
  let current = null;
  function card(key) {
    const b = el("button", "card"),
      pic = el("div", "shot");
    b.dataset.example = key;
    const cv = picture(192, 108, () => Machine.read(structuredClone(Demos[key])).parts); // prettier-ignore
    cv.style.width = "100%";
    pic.append(cv);
    soon(() => ((cv.style.width = "100%"), (cv.style.height = "auto")));
    b.append(pic, el("span", "", Demos[key].name));
    b.classList.toggle("on", key === current);
    b.onclick = () => {
      Page.load(Machine.read(structuredClone(Demos[key])));
      current = key;
      window.Backdrop?.show(Demos[key].name);
      showGallery(false);
    };
    return b;
  }
  const cards = new Map(),
    cardOf = (k) => {
      if (!cards.has(k)) cards.set(k, card(k));
      cards.get(k).classList.toggle("on", k === current);
      return cards.get(k);
    };
  function showGallery(on, words = "") {
    gallery.hidden = !on;
    pages.get("Examples")?.b.setAttribute("aria-selected", on && !words);
    if (at) pages.get(at).b.setAttribute("aria-selected", !on);
    if (!on) return;
    shut();
    gallery.replaceChildren();
    if (words) return found(words);
    const row = el("div", "cards"),
      sets = el("div", "sets"),
      empty = el("button", "empty", "Empty floor");
    empty.onclick = () => $("new").click();
    sets.append(empty);
    row.append(...Object.keys(Demos).map(cardOf));
    gallery.append(sets, row);
  }
  function found(text) {
    const words = text.toLowerCase().match(/[a-z]{2,}/g) ?? [],
      hits = (name) => words.filter((w) => name.toLowerCase().includes(w)).length; // prettier-ignore
    const sized = Ready.words(text),
      best = [...shelf.querySelectorAll(".part")]
        .map((t) => [hits(t.title + " " + (t.of.group ?? "")), t])
        .filter((x) => x[0])
        .sort((a, b) => b[0] - a[0])
        .slice(0, 20)
        .map((x) => tile(x[1].of));
    if (sized) {
      const { id, ...p } = sized,
        row = el("div", "tiles");
      row.append(tile({ name: Object.entries(p.names).slice(0, 3).map(([k, v]) => `${Ready.L[id][5]?.[k]?.split(" ")[0] ?? k} ${v}`).join(", "), tip: `${p.name}, ${p.stuff}, as you typed it (Enter)`, pic: () => picture(46, 32, () => [whole(p)]), part: () => structuredClone(p) })); // prettier-ignore
      gallery.append(el("b", "", `As you typed it: ${p.name}, ${p.stuff}`), row); // prettier-ignore
    }
    if (best.length) {
      const row = el("div", "tiles");
      row.append(...best);
      gallery.append(el("b", "", "Parts"), row);
    }
    const ex = Object.keys(Demos).filter((k) => hits(Demos[k].name));
    if (ex.length) {
      const row = el("div", "cards");
      row.append(...ex.map(cardOf));
      gallery.append(el("b", "", "Examples"), row);
    }
    if (!gallery.children.length) gallery.append(el("p", "note", `Nothing is called “${text}”. Draw it: the tab Draw.`)); // prettier-ignore
  }
  find.oninput = () => showGallery(!!find.value.trim(), find.value.trim());
  function endFind() {
    find.value = "";
    find.blur();
    showGallery(false);
  }

  // ---------------------------------------------------------------- a part in the hand
  let hand = null,
    grab = null; // a tile pressed on: moved away from, it is dragged
  function letGo() {
    if (!hand) return;
    hand.pic.remove();
    hand.t.classList.remove("held");
    hand = null;
  }
  function take(t, e) {
    letGo();
    document.activeElement?.blur();
    const pic = el("div", "inhand"),
      of = t.firstElementChild,
      copy = of.cloneNode(true);
    if (copy.tagName === "CANVAS") copy.getContext("2d").drawImage(of, 0, 0);
    pic.append(copy);
    document.body.append(pic);
    hand = { t, pic };
    t.classList.add("held");
    shut();
    if (!gallery.hidden) endFind();
    if (folded()) show(false);
    follow(e);
    Page.toast(`${t.of.name}: click where it goes. Shift keeps it in the hand, Esc puts it back.`); // prettier-ignore
  }
  function follow(e) {
    hand.pic.style.transform = `translate(${e.clientX}px,${e.clientY}px) translate(-50%,-50%)`;
    hand.pic.classList.toggle("off", e.target.id !== "view");
  }
  addEventListener(
    "pointermove",
    (e) => {
      if (
        grab &&
        !hand &&
        Math.hypot(e.clientX - grab.x, e.clientY - grab.y) > 6
      ) {
        // prettier-ignore
        take(grab.t, e);
        grab.away = true;
      } else if (hand) follow(e);
    },
    true
  );
  addEventListener(
    "pointerup",
    (e) => {
      const was = grab;
      grab = null;
      if (!was?.away || !hand) return;
      const r = $("view").getBoundingClientRect(),
        p = hand.t.of.part;
      letGo();
      if (document.elementFromPoint(e.clientX, e.clientY)?.id === "view")
        Page.put(p(), { at: Page.floorAt(e.clientX - r.left, e.clientY - r.top) }); // prettier-ignore
      // the click that a browser makes of it is none
      was.t.dataset.dragged = 1;
      setTimeout(() => delete was.t.dataset.dragged);
    },
    true
  );
  let down = false;
  addEventListener(
    "pointerdown",
    (e) => {
      down = false;
      if (!e.target.closest?.("#ribbon")) {
        shut();
        if (!gallery.hidden) endFind();
        if (folded() && !hand) show(false);
      } else if (!e.target.closest(".rg.open")) shut();
      if (!hand || e.target.closest?.("#ribbon")) return;
      if (e.button || e.target.id !== "view") return letGo();
      e.preventDefault();
      e.stopImmediatePropagation();
      down = true;
      const p = hand.t.of.part(),
        r = e.target.getBoundingClientRect();
      if (!e.shiftKey) letGo();
      Page.put(p, { at: Page.floorAt(e.clientX - r.left, e.clientY - r.top) }); // prettier-ignore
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
      if (e.key.toLowerCase() === "k" && (e.ctrlKey || e.metaKey)) {
        e.preventDefault();
        find.focus();
        find.select();
      } else if (e.key === "Escape") {
        const open = hand || !gallery.hidden || shelf.querySelector(".rg.open");
        letGo();
        shut();
        if (!gallery.hidden) endFind();
        if (open) e.stopImmediatePropagation();
      }
    },
    true
  );
  bar.addEventListener("keydown", (e) => {
    const t = e.target.closest?.(".part, .fold");
    if (!t || t !== document.activeElement) return;
    const all = [...t.closest(".rg.open > .tiles, .rpage, #gallery").querySelectorAll(".part, .fold")].filter((x) => x.getClientRects().length), // prettier-ignore
      i = all.indexOf(t),
      to = { ArrowRight: i + 1, ArrowLeft: i - 1, Home: 0, End: all.length - 1 }[e.key]; // prettier-ignore
    if (to !== undefined) all[(to + all.length) % all.length].focus();
    else if (e.key === "Enter" || e.key === " ") {
      t.click();
      t.blur();
    } else return;
    e.preventDefault();
    e.stopPropagation();
  });

  /** what the user has kept, again when it changes */
  function mine(list) {
    add("My parts", [
      ["Kept by you", list.map((p) => ({ name: p.name, tip: "from your shelf", pic: () => picture(46, 32, () => [whole(structuredClone(p))]), part: () => structuredClone(p) }))], // prettier-ignore
    ]);
  }
  const all = Ready.NAMES.map(ready),
    of = (...g) => all.filter((r) => g.includes(r.group));
  add("Draw", [...by(DRAW), ...by(FILES)]);
  add("Parts", [["Blocks and plates", of("Blocks")], ["Shafts and bolts", of("Shafts")], ["Bars and links", of("Links")]]); // prettier-ignore
  add("Machines", [["Engine", of("Engine")], ["Wheels and gears", of("Turning")]]); // prettier-ignore
  add("Joints", [...by(FIND), ...by(JOIN)]);
  add("Materials", by(stuffs()));
  mine(Page.kept());
  add("Examples");
  pick(pages.get(kept.at)?.page ? kept.at : "Parts");
  if (kept.small) setFold(true);
  new ResizeObserver(fit).observe(shelf);
  Backdrop.menu();
  // pressed elsewhere, World and Show close
  addEventListener("pointerdown", (e) => {
    for (const d of document.querySelectorAll(".pop[open]")) if (!d.contains(e.target)) d.open = false; // prettier-ignore
  });
  // when all is painted, folded groups show what is in them
  soon(fit);
  return { mine, pick, showGallery, endFind, get at() { return at; } }; // prettier-ignore
})();
