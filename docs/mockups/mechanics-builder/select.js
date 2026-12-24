/*
 * Many things at once: machines and circuit parts, chosen together with a box or with Shift, then
 * moved, copied, deleted, or given one value for a property they share.
 */
const Many = (() => {
  const el = (tag, cls, text) => {
    const e = document.createElement(tag);
    if (cls) e.className = cls;
    if (text !== undefined) e.textContent = text;
    return e;
  };
  let on = false; // the box tool: a drag over empty paper chooses instead of moving the paper
  const held = (id) => String(id ?? "").split(":")[0];
  const machines = () =>
    [...(group.size ? group : selected ? [selected] : [])]
      .map(byId)
      .filter(Boolean);
  const comps = () => sheet().comps.filter((c) => ckt.sel.has(c.id));
  const count = () => machines().length + comps().length;

  /** these machine parts are the ones that are chosen */
  function choose(ids) {
    group.clear();
    const list = [...ids].filter(byId);
    selected = list[0] ?? null;
    if (list.length > 1) for (const id of list) group.add(id);
  }
  const none = () => {
    choose([]);
    ckt.sel.clear();
    ckt.selWire = null;
  };
  /** one more, or one less (Shift) */
  function flip(id) {
    const ids = new Set(machines().map((p) => p.id));
    ids.has(id) ? ids.delete(id) : ids.add(id);
    choose(ids);
  }
  /** all that lies in a box; `more` keeps what was chosen before */
  function box(x0, x1, y0, y1, more) {
    const holds = (r) => r[0] >= x0 && r[0] <= x1 && r[1] >= y0 && r[1] <= y1,
      ids = new Set(more ? machines().map((p) => p.id) : []),
      cs = new Set(more ? ckt.sel : []);
    for (const c of sheet().comps) if (holds([c.x, c.y])) cs.add(c.id);
    if (!ckt.path.length) {
      for (const p of parts) {
        if (p.type === "ground" || p.other || p.path) continue;
        const o = p.props,
          up = p.parent && posOf(p.parent),
          at =
            "x0" in o
              ? null
              : p.type === "motor" || p.type === "idler" || p.type === "charge"
                ? up
                : Move.walled(p)
                  ? up && holds(up) && [o.d, up[1]]
                  : posOf(p.id);
        if (at ? holds(at) : "x0" in o && holds([o.x0, o.y0]))
          if (at || holds([o.x1, o.y1])) ids.add(p.id);
      }
      // what joins two things comes with both of them
      for (const p of parts)
        if (
          (p.other && ids.has(held(p.parent)) && ids.has(held(p.other))) ||
          p.path?.every((s) => ids.has(held(s.id)))
        )
          ids.add(p.id);
    }
    ckt.sel = cs;
    ckt.selWire = null;
    choose(ids);
  }
  function all() {
    ckt.sel = new Set(sheet().comps.map((c) => c.id));
    choose(
      ckt.path.length
        ? []
        : parts.filter((p) => p.type !== "ground").map((p) => p.id)
    );
  }
  function remove() {
    const kept = [...machines(), ...comps()].filter((x) => x.lock);
    if (kept.length) {
      toast(
        `${kept.length === 1 ? "One part is" : `${kept.length} parts are`} locked and stay${kept.length === 1 ? "s" : ""}. L unlocks.`
      );
      choose(
        machines()
          .filter((p) => !p.lock)
          .map((p) => p.id)
      );
      for (const c of kept) ckt.sel.delete(c.id);
    }
    const ids = machines().map((p) => p.id),
      any = deleteChosen();
    if (ids.length) removePart(ids);
    choose([]);
    if (ids.length) {
      renderPanel();
      drawFrame();
    }
    return any || ids.length > 0;
  }

  // ---------------------------------------------------------------- the tool
  const b = el("button", "", "Select");
  b.id = "boxtool";
  b.title = "drag a box around parts to choose them (S, or hold Shift)";
  b.onclick = () => tool(!on);
  document.getElementById("collide").before(b);
  function tool(x) {
    on = x;
    b.classList.toggle("on", on);
    b.setAttribute("aria-pressed", on);
    calcHost.style.cursor = on ? "crosshair" : "";
  }

  // ---------------------------------------------------------------- the panel
  /** the properties that two or more of these have, each with one box for all of them */
  function shared(to, ps = machines(), cs = comps()) {
    const rows = new Map(),
      add = (thing, key, spec, circuit) => {
        const k = `${spec.label}|${spec.unit}`;
        if (!rows.has(k)) rows.set(k, { spec, list: [] });
        rows.get(k).list.push({ thing, key, spec, circuit });
      };
    for (const p of ps)
      for (const [key, spec] of Object.entries(E.PARTS[p.type].props))
        if (!spec.hidden && !/^(x|y|ox|oy|cx|cy|d)$/.test(key))
          add(p, key, spec, false);
    for (const c of cs)
      for (const [key, spec] of Object.entries(
        Circuit.PARTS[c.type].props ?? {}
      ))
        if (typeof c.props[key] === "number") add(c, key, spec, true);
    const table = el("table", "props");
    for (const { spec, list } of rows.values()) {
      if (list.length < 2) continue;
      const tr = el("tr"),
        name = el("td"),
        cell = el("td"),
        unit = el("td", "unit", spec.unit),
        inp = el("input"),
        seen = list.map((x) => x.thing.props[x.key]),
        lo = Math.min(...seen),
        hi = Math.max(...seen);
      name.innerHTML = mathIn(spec.label);
      name.append(el("small", "", ` × ${list.length}`));
      inp.type = "number";
      inp.step = "any";
      if (lo === hi) inp.value = +lo.toPrecision(6);
      else inp.placeholder = `${+lo.toPrecision(3)} to ${+hi.toPrecision(3)}`;
      inp.addEventListener("change", () => {
        const v = parseFloat(inp.value);
        if (!Number.isFinite(v)) return;
        saveState();
        for (const x of list) {
          const to = Range.typed(x.spec, v);
          x.thing.props[x.key] = to;
          if (x.circuit) continue;
          if (Holes.set(x.thing, x.key, to));
          else if (x.key === "R") weigh(x.thing);
        }
        if (list.some((x) => x.circuit)) editedCircuit();
        if (list.some((x) => !x.circuit)) edited();
        else renderPanel();
      });
      cell.append(inp);
      tr.append(name, cell, unit);
      table.append(tr);
    }
    if (table.children.length) to.append(table);
  }
  /** true when it has shown several things: the panels of single ones stay away */
  function panel(section, para) {
    const ps = machines(),
      cs = comps();
    if (!ps.length || ps.length + cs.length < 2) return false;
    const s = section(`${ps.length + cs.length} things chosen`),
      names = [
        ...ps.map((p) => Scope.whose({ kind: "part", id: p.id })),
        ...cs.map((c) => Scope.whose({ kind: "comp", id: c.id })),
      ],
      r = el("div", "row"),
      button = (text, f, main) => {
        const q = el("button", main ? "primary" : "", text);
        q.onclick = f;
        r.append(q);
      };
    r.style.margin = "6px 0";
    s.append(
      para(
        names.slice(0, 10).join(", ") +
          (names.length > 10 ? ` and ${names.length - 10} more.` : ".")
      )
    );
    button("Their equations", () => Eqs.open(), true);
    button("Copy beside", () => Ease.beside());
    button("Delete", remove);
    if (cs.length) button("Turn", Arrange.turn);
    button("Let go", () => {
      none();
      renderPanel();
      drawFrame();
    });
    s.append(r);
    Arrange.panel(s);
    shared(s, ps, cs);
    s.append(
      para("Drag any of them and all move. A value typed here goes to each.")
    );
    return true;
  }
  return {
    machines,
    comps,
    count,
    choose,
    none,
    flip,
    box,
    all,
    remove,
    tool,
    shared,
    panel,
    get on() {
      return on;
    },
  };
})();
