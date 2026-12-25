/*
 * The panel beside the page, in four tabs instead of one long list: what this is, the chosen
 * part, the equations, and the analysis. Choosing a part shows it; letting go of it shows what
 * was there before. Equations are only written out while somebody looks at them.
 */
const Side = (() => {
  const TABS = [
    ["about", "About"],
    ["part", "Part"],
    ["eq", "Equations"],
    ["more", "Analysis"],
  ];
  const EQ =
      /^(Generalized|Energies|Equations|The whole system|Euler|Mass matrix|Turned by a circuit|The rope is free)/,
    MORE =
      /^(Energy and what|Small oscillations|Precise mode|Are the steps|How far ahead|Analyze)/;
  const panel = document.getElementById("panel"),
    row = document.getElementById("ptabs");
  let now = "about",
    back = "about",
    had = false;
  const buttons = new Map();
  for (const [k, name] of TABS) {
    const b = document.createElement("button");
    b.textContent = name;
    b.setAttribute("role", "tab");
    b.onclick = () => pick(k);
    buttons.set(k, b);
    row.append(b);
  }
  const mark = () => {
    panel.dataset.show = now;
    for (const [k, b] of buttons) b.setAttribute("aria-selected", k === now);
  };
  function pick(k) {
    if (k === now) return;
    now = k;
    if (k !== "part") back = k;
    panel.scrollTop = 0;
    mark();
    renderPanel();
  }
  /** which tab each piece of the panel is on; what has no heading of its own is on every one */
  function sort() {
    for (const s of panel.children) {
      if (s.dataset.tab) continue;
      const t = s.querySelector("h3")?.textContent ?? "";
      s.dataset.tab = !t
        ? "all"
        : t === presetNote?.title
          ? "about"
          : EQ.test(t)
            ? "eq"
            : MORE.test(t)
              ? "more"
              : "part";
    }
    const chosen = !!(
      selected ||
      group.size ||
      ckt.sel.size ||
      ckt.selWire ||
      ckt.path.length
    );
    buttons.get("about").hidden = !presetNote;
    buttons.get("more").hidden = !sys?.coords.length;
    // whoever reads the equations goes on reading them: they are now those of the part
    if (chosen && !had && now !== "part" && now !== "eq") {
      had = chosen;
      return pick("part");
    }
    if (!chosen && had && now === "part") {
      had = chosen;
      return pick(back === "about" && !presetNote ? "part" : back);
    }
    had = chosen;
    if (buttons.get(now).hidden) pick("part");
  }

  // ---------------------------------------------------------------- an empty sheet
  const el = (tag, cls, text) =>
    Object.assign(document.createElement(tag), {
      className: cls,
      textContent: text,
    });
  /** three small things that show at once what can be done, and where the rest is */
  const FIRST = [
    [
      "A pendulum",
      "it swings; pull its bob, and read its equation",
      () => {
        const [X, Y] = [(view[0] + view[1]) / 2, (view[2] + view[3]) / 2],
          a = addPart("anchor", { props: { x: X, y: Y + 1.2 } }),
          r = addPart("rod", { parent: a.id, props: { l: 2, m: 1 } });
        state[`${r.id}:th`] = { q: 0.7, w: 0 };
      },
    ],
    [
      "A lamp on a battery",
      "with a switch; click it to open the circuit",
      () => {
        const { u } = ckt,
          X = snap((view[0] + view[1]) / 2),
          Y = snap((view[2] + view[3]) / 2),
          b = addComp("battery", X, Y - 3 * u),
          s = addComp("switch", X - 4 * u, Y + 3 * u),
          l = addComp("lamp", X + 4 * u, Y + 3 * u),
          right = Circuit.pinsOf(b)[0][0] > 0 ? 0 : 1;
        s.S = { ...Circuit.fresh(s), closed: true };
        addWire([b, 1 - right], [s, 0]);
        addWire([s, 1], [l, 0]);
        addWire([l, 1], [b, right]);
      },
    ],
    [
      "A cart on a spring",
      "it rolls to and fro; change its mass and see",
      () => {
        const [X, Y] = [(view[0] + view[1]) / 2, (view[2] + view[3]) / 2],
          c = addPart("cart", { props: { y: Y, M: 2 } });
        state[`${c.id}:x`] = { q: X + 1, w: 0 };
        addPart("spring", {
          parent: c.id,
          other: null,
          props: { k: 12, d: X - 3, s: 3, side: 0 },
        });
      },
    ],
  ];
  function start(section) {
    const s = section("Begin here");
    s.append(
      el(
        "p",
        "note",
        "Drag a part from the shelf above onto the sheet, or double-click the sheet and type its name. Or begin with one of these, and change it:"
      )
    );
    const list = el("div", "first");
    for (const [name, says, build] of FIRST) {
      const b = el("button", "", "");
      b.append(el("b", "", name), el("span", "", says));
      b.onclick = () => {
        saveState();
        build();
        rebuild();
        rewire();
        takeSnapshot();
        playing = true;
        syncPlay();
        const one = parts.at(-1);
        if (one && !ckt.comps.length)
          Many.choose([parts.find(isBob)?.id ?? parts[0].id]);
        renderPanel();
        Ease.mark();
      };
      list.append(b);
    }
    const more = el("button", "", "");
    more.append(
      el("b", "", "Examples"),
      el(
        "span",
        "",
        `${Object.keys(PRESETS).length} whole systems, with pictures`
      )
    );
    more.onclick = () => document.getElementById("rtabs").lastChild.click();
    list.append(more);
    s.append(list);
  }

  // ---------------------------------------------------------------- its width
  {
    const grip = document.getElementById("pgrip"),
      app = document.getElementById("app"),
      KEEP = "mech-side",
      least = 300,
      most = () => Math.max(least, Math.min(900, innerWidth - 420));
    let want = null; // as it was set by hand; a narrow window gives less for as long as it is narrow
    const put = () => {
        const w = want && Math.min(most(), Math.max(least, want));
        if (w) app.style.setProperty("--side", `${w}px`);
        else app.style.removeProperty("--side");
        grip.setAttribute("aria-valuenow", Math.round(panel.offsetWidth));
      },
      keep = () => {
        try {
          want
            ? localStorage.setItem(KEEP, want)
            : localStorage.removeItem(KEEP);
        } catch {
          // it works without
        }
      },
      /** the sheet keeps its scale and its left side */
      set = (w) => {
        const [l, r, b, t] = view,
          was = calcHost.clientWidth;
        want = w;
        put();
        calc.resize();
        if (was)
          fitBounds([l, l + ((r - l) * calcHost.clientWidth) / was, b, t]);
      };
    try {
      want = +localStorage.getItem(KEEP) || null;
    } catch {
      // nothing kept
    }
    put();
    addEventListener("resize", put);
    grip.onpointerdown = (e) => {
      if (e.button) return;
      grip.setPointerCapture(e.pointerId);
      const x = e.clientX,
        w = panel.offsetWidth;
      grip.onpointermove = (m) =>
        set(Math.max(least, Math.min(most(), w + x - m.clientX)));
      grip.onpointerup = grip.onpointercancel = () => {
        grip.onpointermove = grip.onpointerup = grip.onpointercancel = null;
        keep();
      };
      e.preventDefault();
    };
    grip.ondblclick = () => (set(null), keep());
    grip.onkeydown = (e) => {
      const d = { ArrowLeft: 20, ArrowRight: -20 }[e.key];
      if (!d) return;
      set(Math.max(least, Math.min(most(), panel.offsetWidth + d)));
      keep();
      e.preventDefault();
      e.stopPropagation();
    };
  }
  document.head.append(
    Object.assign(document.createElement("style"), {
      textContent: `
      .first{display:grid;gap:6px;margin-top:8px}
      .first button{display:grid;gap:1px;padding:8px 11px;text-align:left}
      .first span{color:var(--quiet);font-size:12px}`,
    })
  );
  new MutationObserver(sort).observe(panel, { childList: true });
  mark();
  return {
    start,
    /** is this tab's content needed? */
    want: (k) => now === k,
    pick,
    /** another system: what it is comes first */
    fresh() {
      had = false;
      now = back = "about";
      mark();
    },
    get now() {
      return now;
    },
  };
})();
