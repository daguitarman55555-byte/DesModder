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
  new MutationObserver(sort).observe(panel, { childList: true });
  mark();
  return {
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
