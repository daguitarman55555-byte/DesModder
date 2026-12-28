/*
 * The equations, for one's own use: of the whole sheet, of the parts that are chosen as they move in
 * it, or of those parts alone. Each can be copied as LaTeX, and all of them together as LaTeX or as
 * rows for Desmos, where they run.
 */
const Eqs = (() => {
  const el = (tag, cls, text) => {
    const e = document.createElement(tag);
    if (cls) e.className = cls;
    if (text !== undefined) e.textContent = text;
    return e;
  };
  /** what is asked for when parts are chosen: "in" the sheet, "alone", or the "all" of it */
  let how = "in";

  // ---------------------------------------------------------------- to the clipboard
  async function send(text, said) {
    try {
      await navigator.clipboard.writeText(text);
    } catch {
      // a page that may not write to it by itself still can through a selection
      const a = el("textarea");
      a.value = text;
      a.style.cssText = "position:fixed;opacity:0";
      document.body.append(a);
      a.select();
      const ok = document.execCommand("copy");
      a.remove();
      if (!ok) return toast("The browser did not allow copying.");
    }
    Eqs.last = text;
    toast(said);
  }
  /** the LaTeX of an equation that is on the page, whoever wrote it there */
  const latexOf = (box) =>
    box._latex ??
    [...box.querySelectorAll('annotation[encoding="application/x-tex"]')]
      .map((a) => a.textContent.replace(/^\\displaystyle (\{\})?/, ""))
      .join("");
  // one button, which goes to the equation the pointer is on
  const one = el("button", "copyone", "Copy");
  one.title = "copy this equation as LaTeX";
  let at = null;
  one.onclick = (e) => {
    e.stopPropagation();
    if (at) send(latexOf(at), "Copied as LaTeX.");
  };
  const panel = document.getElementById("panel");
  const show = (box) => {
    if (box === at && one.isConnected) return;
    at = box;
    one.remove();
    if (!box) return;
    const r = box.getBoundingClientRect(),
      p = panel.getBoundingClientRect();
    one.style.top = `${r.top - p.top + panel.scrollTop + 1}px`;
    panel.append(one);
  };
  panel.addEventListener("pointerover", (e) => {
    if (e.target === one) return;
    show(e.target.closest?.(".eq") ?? null);
  });
  panel.addEventListener("pointerleave", () => show(null));
  // chosen with the mouse and Ctrl+C: LaTeX, not the pieces a formula is drawn from
  document.addEventListener("copy", (e) => {
    const s = getSelection();
    if (!s.rangeCount || s.isCollapsed) return;
    const r = s.getRangeAt(0),
      list = [...panel.querySelectorAll(".eq")].filter((b) =>
        r.intersectsNode(b)
      );
    if (!list.length) return;
    e.clipboardData.setData("text/plain", list.map(latexOf).join("\n"));
    e.preventDefault();
    toast("Copied as LaTeX.");
  });

  // ---------------------------------------------------------------- whose equations
  /** the machine parts that are chosen */
  const chosen = () => new Set(Many.machines().map((p) => p.id));
  /** the coordinates of these parts; for one without any, those whose equation it is in */
  function rowsOf(S, ids) {
    const own = S.coords.flatMap((c, i) => (ids.has(c.part) ? [i] : []));
    if (own.length) return { own, borrowed: false };
    const keys = new Set(
      S.params.filter((p) => ids.has(p.part)).map((p) => p.key)
    );
    // what hangs from a pivot, or is carried by the part
    const kids = new Set(
      parts
        .filter((p) => ids.has(String(p.parent).split(":")[0]))
        .map((p) => p.id)
    );
    return {
      own: S.coords.flatMap((c, i) =>
        kids.has(c.part) ||
        S.EL[i].terms.some((t) => Object.keys(t.m).some((k) => keys.has(k))) ||
        [...keys].some((k) => S.forceLatex[i].includes(k))
          ? [i]
          : []
      ),
      borrowed: true,
    };
  }
  /** {S, own, how, ids}: the system to write out and which of its rows, or why there is none */
  function view() {
    const ids = chosen();
    if (!ids.size || how === "all")
      return { S: sys, own: sys.coords.map((_, i) => i), how: "all", ids };
    if (how === "alone") {
      const a = isolate(ids);
      if (a)
        return {
          S: a.sys,
          run: a,
          own: a.sys.coords.map((_, i) => i),
          how,
          ids,
        };
      return { S: sys, own: [], how, ids };
    }
    return { S: sys, ...rowsOf(sys, ids), how, ids };
  }

  // ---------------------------------------------------------------- LaTeX
  const motion = (S, i) =>
    `${E.latex(S.EL[i], S.printer, { orderByAcc: S.coords.map((c) => c.z) })}${S.opaqueLatex[i].map((s) => "+" + s).join("")}=${S.forceLatex[i]}`;
  /** one under the other, the equals signs in line: it can go straight into a document */
  const latex = ({ S, own }) =>
    own.length === 1
      ? motion(S, own[0])
      : `\\begin{aligned}\n${own
          .map((i) => {
            const s = motion(S, i),
              k = s.lastIndexOf("=");
            return `${s.slice(0, k)}&${s.slice(k)}`;
          })
          .join("\\\\\n")}\n\\end{aligned}`;

  // ---------------------------------------------------------------- Desmos
  /** what a set of rows cannot hold, and why */
  const beyond = (S) =>
    [
      S.opaque.some((o) => o.kind === "rope") &&
        "a rope that can go slack: its length runs round wheels",
      S.winches.length && "a rope that has come off its pulley",
      tangled(S) &&
        "dry friction at two places of one machine: which of them holds has to be found by trial",
      S.magnetic.length &&
        "iron or loose magnets that are magnetised as they move",
      S === sys &&
        ckt.machines?.some((c) => c.at) &&
        "a motor that a circuit drives",
    ].filter(Boolean);
  /** do two that rub hang together? One friction force then changes what the other has to hold */
  const tangled = (S) =>
    S.dry.length > 1 &&
    blocksOf(S.M).some(
      (at) => S.dry.filter((d) => at.includes(d.i)).length > 1
    );
  /** they are written by the engine (src/mechanics/desmos-rows.ts), for the extension as well */
  const rows = (v) =>
    E.desmosRows({
      sys: v.S,
      program: v.run?.P ?? P,
      q: v.run?.q ?? q,
      w: v.run?.w ?? w,
      parts: (v.run?.parts ?? parts).filter(
        (p) => !v.ids.size || v.how === "all" || v.ids.has(p.id)
      ),
    });

  // ---------------------------------------------------------------- the panel
  function bar(section, v) {
    const s = section("Equations of these parts"),
      many = v.ids.size;
    s.querySelector("h3").textContent = many
      ? [...v.ids]
          .slice(0, 4)
          .map((id) => Scope.whose({ kind: "part", id }))
          .join(", ") + (many > 4 ? ` and ${many - 4} more` : "")
      : "The whole system";
    s.classList.add("eqbar");
    s.dataset.tab = "eq";
    if (many) {
      s.append(
        choice([
          ["in", "In the system", "their own rows, with all that acts on them"],
          ["alone", "On their own", "as if nothing else were on the sheet"],
          ["all", "Whole system", "every equation"],
        ])
      );
    }
    if (v.own.length) {
      const r = el("div", "row"),
        a = el("button", "primary", "Copy as LaTeX"),
        d = el("button", "", "Copy for Desmos"),
        no = beyond(v.S);
      a.title = "the equations of motion shown here, one under the other";
      a.onclick = () =>
        send(
          latex(v),
          `Copied ${v.own.length} equation${v.own.length === 1 ? "" : "s"} as LaTeX.`
        );
      // those rows need all that moves with these parts
      const whole = v.own.length === v.S.coords.length;
      d.disabled = !!no.length || !whole;
      d.title = no.length
        ? `Desmos rows cannot hold ${no.join("; ")}`
        : whole
          ? "rows that run: paste them into an empty line of a Desmos graph"
          : "Desmos needs all that moves together: “On their own”, or “Whole system”";
      d.onclick = () => {
        const R = rows(v);
        if (!R)
          return toast(
            "Too many moving parts for Desmos rows: choose fewer of them."
          );
        send(
          R.list.join("\n"),
          `Copied ${R.list.length} rows. Paste them into Desmos, and press the arrow on the last one: ${R.h * 1000} ms a press. For a film, add a ticker that runs it.`
        );
      };
      r.append(a, d);
      s.append(r);
      if (d.disabled) s.append(el("p", "note", `${d.title}.`));
      else if (v.S.contacts.length)
        s.append(
          el(
            "p",
            "note",
            "Hits are not in the Desmos rows: there, things go through each other and through the ground."
          )
        );
    }
    const p = el(
      "p",
      "note",
      many
        ? v.borrowed
          ? v.own.length
            ? "What is chosen has no motion of its own. These are the equations it is in."
            : "What is chosen is in none of the equations."
          : v.how === "alone" && !v.own.length
            ? "Nothing here can move on its own."
            : v.how === "alone"
              ? "What they hung from is held still where it is now."
              : ""
        : "Choose a part, or several with Shift, and only their equations are shown."
    );
    if (p.textContent) s.append(p);
  }
  /** whose equations: one button of a few is pressed */
  function choice(list) {
    const pick = el("div", "seg"),
      now = list.some((x) => x[0] === how) ? how : list[0][0];
    for (const [k, name, title = ""] of list) {
      const b = el("button", now === k ? "on" : "", name);
      b.title = title;
      b.onclick = () => {
        how = k;
        renderPanel();
      };
      pick.append(b);
    }
    return pick;
  }
  /** to the equations of what is chosen */
  function open() {
    if (how === "all") how = "in";
    Side.pick("eq");
    renderPanel();
  }
  return {
    open,
    choice,
    send,
    view,
    bar,
    latex,
    rows,
    latexOf,
    beyond,
    last: "",
    get how() {
      return how;
    },
    set how(k) {
      how = k;
    },
  };
})();
