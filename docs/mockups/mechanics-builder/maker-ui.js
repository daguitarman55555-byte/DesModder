/*
 * “Make a part”: say what a new electrical part does, and it is there. maker.js finds the gates;
 * this is the window, and the drawing of them into a chip that can be opened like any other.
 */
const MakerUI = (() => {
  const EXAMPLES = {
    logic: [
      ["8-bit adder", "8-bit adder"],
      ["Counter to 9", "counter to 9"],
      ["7 segments", "seven segments"],
      ["Traffic light", "traffic light"],
      ["Vote of three", "vote of three"],
      [
        "Lock with a code",
        "# opens when the four switches say 1011, and stays open\nin K[4], shut\nout open\nopen <= shut ? 0 : open | K == 0b1011",
      ],
    ],
    law: [
      [
        "Tunnel diode",
        "i = 0.001*(v/0.065)*exp(1 - v/0.065) + 1e-9*exp(v/0.026)",
      ],
      ["Varistor", "i = 1e-3*(v/12)*abs(v/12)^24"],
      ["Current limiter", "i = 0.02*tanh(v/0.5)"],
      ["Ripple on a resistor", "i = v/1000 + 0.001*sin(2*pi*3*t)"],
      [
        "From measured points",
        "# volts  amperes\n-1    0\n0     0\n0.6   0.001\n0.7   0.02\n0.8   0.12\n1     0.6",
      ],
    ],
  };
  const HELP = {
    logic: `Write it in words (<i>8-bit adder</i>), as formulas, or as a table.
      <pre>in A[4], B[4], sub
out S[4], carry
{carry, S} = A + (sub ? ~B : B) + sub

A B | Q        a table: 0, 1, or x for either
0 x | 0
1 x | 1</pre>
      <code>&amp; | ^ ~</code> and, or, either, not · <code>+ - * == &lt; &gt;</code> with numbers · <code>c ? a : b</code> if, else · <code>A[3]</code>, <code>A[7:4]</code> bits, counted from 0 · <code>keep N[4]</code> and <code>N &lt;= N + 1</code>: remembered, and changed when the clock goes up.`,
    law: `The current <i>i</i> in amperes that it lets through, from the voltage <i>v</i> across it and the time <i>t</i> in seconds: a formula, or measured points, volts and amperes on each line.`,
  };
  let box = null,
    kind = "logic",
    old = null;
  const kept = { logic: "", law: "" };
  const el = (tag, set = {}, ...kids) => {
    const e = Object.assign(document.createElement(tag), set);
    e.append(...kids);
    return e;
  };
  /** what the text means now: { net, plan, name, text } or { law } or { error, line } */
  function think(text) {
    if (!text.trim()) return { empty: true };
    try {
      if (kind === "law") {
        const law = Maker.law(text);
        return { law, text, V: reach(law.f) };
      }
      const w = Maker.words(text),
        said = w ? w[1] : text;
      if (!w && !/[=|]/.test(text))
        return {
          error: `I do not know “${text.trim().split("\n")[0]}” by name. Say what each output is, like Q = A & B, or pick an example.`,
        };
      const net = Maker.read(said);
      if (net.gates + net.keeps.length > 1500)
        return {
          error: "That takes more than 1500 gates. Make it from smaller parts.",
        };
      return { net, text: said, name: w?.[0], words: !!w };
    } catch (e) {
      if (!(e instanceof Maker.Oops)) throw e;
      return { error: e.message, line: e.line };
    }
  }
  /** a voltage up to which its curve has something to show */
  function reach(f) {
    const at = (v) => Math.max(Math.abs(f(v, 0)), Math.abs(f(-v, 0))) || 0;
    let V = 1;
    while (V < 1000 && at(V) < 1e-6) V *= 2;
    while (V > 0.05 && at(V) > 100 * at(V / 2)) V /= 1.25;
    return V;
  }
  const free = (name) => {
    if (!ckt.defs.has(name)) return name;
    let i = 2;
    while (ckt.defs.has(`${name} ${i}`)) i++;
    return `${name} ${i}`;
  };
  /** the chip itself, drawn from what was thought */
  function build(name, r) {
    let def;
    if (r.law)
      def = defineChip(
        name,
        ["+"],
        ["−"],
        [
          pinIn("+", -8, 0),
          ["x", "law", 0, 0, { says: r.text }],
          pinOut("−", 8, 0),
        ],
        [
          ["+.0", "x.0"],
          ["x.1", "−.0"],
        ]
      );
    else {
      const p = Maker.plan(r.net);
      def = defineChip(name, p.left, p.right, p.list, p.wires);
    }
    def.says = r.text;
    def.kit = def.fast = def.look = undefined;
    // copies that are there already lose the wires to pins that are gone
    const n = def.ports.length;
    for (const s of [ckt, ...ckt.defs.values()]) {
      const mine = new Set(
        s.comps.filter((c) => c.props.def === def).map((c) => c.id)
      );
      if (mine.size)
        s.wires = s.wires.filter((W) =>
          [W[0], W[1]].every(([id, k]) => !mine.has(id) || k < n)
        );
      for (const c of s.comps) if (mine.has(c.id)) c.S = undefined;
    }
    return def;
  }
  function make(r) {
    const said = box.querySelector("#mkName").value.trim();
    const name =
      old && (!said || said === old.name)
        ? old.name
        : free(said || r.name || (r.law ? "My component" : "My part"));
    remember();
    build(name, r);
    const again = !!old;
    kept[kind] = "";
    close();
    if (again) {
      rewire();
      chipPalette();
      renderPanel();
      toast(`Every “${name}” now does this.`);
    } else {
      chipPalette();
      const [x, y] = clear();
      placeCircuit("chip:" + name, { x, y });
      toast(
        `“${name}” is under “Your chips” now. Double-click it to look inside.`
      );
    }
    keepChips();
  }
  /** the middle of the view, or beside what is there */
  function clear() {
    const cx = (view[0] + view[1]) / 2,
      cy = (view[2] + view[3]) / 2,
      d = 8 * ckt.u;
    for (let r = 0; r < 9; r++)
      for (let k = 0; k < Math.max(1, 8 * r); k++) {
        const a = (2 * Math.PI * k) / Math.max(1, 8 * r),
          x = cx + r * d * Math.cos(a),
          y = cy + r * d * Math.sin(a);
        if (
          !sheet().comps.some((c) => {
            const [hx, hy] = sizeOf(c);
            return (
              Math.abs(c.x - x) < (hx + 4) * ckt.u &&
              Math.abs(c.y - y) < (hy + 4) * ckt.u
            );
          })
        )
          return [x, y];
      }
    return [cx, cy];
  }

  // ---------------------------------------------------------------- the window
  function picture(cv, r) {
    const g = cv.getContext("2d"),
      W = cv.width,
      H = cv.height;
    g.clearRect(0, 0, W, H);
    g.lineWidth = 2;
    g.strokeStyle = g.fillStyle = INK;
    g.font = "20px system-ui";
    g.textBaseline = "middle";
    if (r.law) {
      // its curve: volts across, amperes up
      const pts = r.law.points,
        V = pts ? 1 : r.V,
        lo = pts ? Math.min(0, pts[0][0]) : -V,
        hi = pts ? Math.max(0, pts.at(-1)[0]) : V,
        ys = Array.from({ length: 201 }, (_, i) =>
          r.law.f(lo + ((hi - lo) * i) / 200, 0)
        ),
        sorted = ys
          .map(Math.abs)
          .filter(Number.isFinite)
          .sort((a, b) => a - b),
        // a curve that shoots up at its end is cut off, or nothing else could be seen
        top = Math.min(sorted.at(-1), 12 * (sorted[140] || sorted.at(-1))) || 1,
        X = (v) => 20 + ((v - lo) / (hi - lo)) * (W - 40),
        Y = (i) =>
          H / 2 - (Math.max(-1.1, Math.min(1.1, i / top)) * (H - 50)) / 2;
      g.strokeStyle = "#b8c2cc";
      g.beginPath();
      g.moveTo(10, Y(0));
      g.lineTo(W - 10, Y(0));
      g.moveTo(X(0), 10);
      g.lineTo(X(0), H - 10);
      g.stroke();
      g.strokeStyle = "#c2410c";
      g.lineWidth = 3;
      g.beginPath();
      ys.forEach((y, i) =>
        g[i ? "lineTo" : "moveTo"](X(lo + ((hi - lo) * i) / 200), Y(y))
      );
      g.stroke();
      g.textAlign = "right";
      g.fillText(`${short(hi, "V")}`, W - 12, Y(0) + 16);
      g.textAlign = "left";
      g.fillText(`${short(top, "A")}`, X(0) + 8, 18);
      return;
    }
    // the chip with its pins; numbers of many bits as one thick line
    const group = (names) => {
      const m = new Map();
      for (const n of names) {
        const b = /^(.*?)(\d+)$/.exec(n),
          k = b && names.includes(b[1] + "0") ? b[1] : n;
        m.set(k, (m.get(k) ?? 0) + 1);
      }
      return [...m];
    };
    const L = group(r.net.ins),
      R = group(r.net.outs),
      n = Math.max(L.length, R.length, 1),
      s = Math.min(34, (H - 30) / n),
      x0 = W / 2 - 75,
      h = s * n + 10;
    g.strokeRect(x0, (H - h) / 2, 150, h);
    g.font = `${Math.min(20, s * 0.7)}px system-ui`;
    for (const [list, side] of [
      [L, -1],
      [R, 1],
    ])
      list.forEach(([name, bits], i) => {
        const y = H / 2 + (i - (list.length - 1) / 2) * s,
          x = W / 2 + 75 * side;
        g.lineWidth = bits > 1 ? 5 : 2;
        g.beginPath();
        g.moveTo(x, y);
        g.lineTo(x + 26 * side, y);
        g.stroke();
        g.textAlign = side < 0 ? "left" : "right";
        g.fillText(name, x - 8 * side, y);
        if (bits > 1) {
          g.textAlign = side < 0 ? "right" : "left";
          g.fillText(`${bits} bits`, x + 34 * side, y);
        }
      });
  }
  function table(host, net) {
    host.replaceChildren();
    if (!net || net.keeps.length || net.ins.length > 4 || net.outs.length > 8)
      return;
    const t = el("table", { className: "truth" }),
      row = (cells, tag) =>
        t.append(
          el(
            "tr",
            {},
            ...cells.map((x, i) =>
              el(tag, {
                textContent: x,
                className:
                  (i === net.ins.length ? "first " : "") +
                  (x === 1 ? "on" : ""),
              })
            )
          )
        );
    row([...net.ins, ...net.outs], "th");
    for (let r = 0; r < 2 ** net.ins.length; r++) {
      const b = net.ins.map((_, i) => (r >> (net.ins.length - 1 - i)) & 1),
        o = Maker.run(
          net,
          Object.fromEntries(net.ins.map((n, i) => [n, b[i]]))
        );
      row([...b, ...net.outs.map((n) => o[n])], "td");
    }
    host.append(t);
  }
  let now = {};
  function look() {
    const T = box.querySelector("#mkText"),
      say = box.querySelector("#mkSay"),
      cv = box.querySelector("canvas"),
      go = box.querySelector("#mkGo");
    kept[kind] = T.value;
    const r = (now = think(T.value));
    go.disabled = !(r.net || r.law);
    say.classList.toggle("bad", !!r.error);
    cv.hidden = go.disabled;
    if (!go.disabled) picture(cv, r);
    table(box.querySelector("#mkTable"), r.net);
    const code = box.querySelector("#mkCode");
    code.hidden = !r.words;
    code.textContent = r.words ? r.text : "";
    const many = (n, s) => `${n} ${s}${n === 1 ? "" : "s"}`;
    say.textContent = r.empty
      ? "Its picture appears here while you write."
      : r.error
        ? r.error
        : r.law
          ? r.law.points
            ? `${r.law.points.length} points, joined by straight lines.`
            : `Its current for ${short(-r.V, "V")} to ${short(r.V, "V")}` +
              (r.law.time ? ", at t = 0." : ".")
          : `${many(r.net.gates, "gate")}${r.net.keeps.length ? ` and ${many(r.net.keeps.length, "bit")} of memory` : ""}; a signal passes at most ${r.net.delay}.`;
  }
  function show(k) {
    kind = k;
    for (const b of box.querySelectorAll("[data-kind]"))
      b.setAttribute("aria-pressed", b.dataset.kind === k);
    box.querySelector("#mkText").value = kept[k];
    box.querySelector("#mkText").placeholder =
      k === "law" ? "i = 0.02*tanh(v/0.5)" : "8-bit adder";
    box.querySelector("#mkHelp").innerHTML = HELP[k];
    box.querySelector("#mkEx").replaceChildren(
      ...EXAMPLES[k].map(([name, text]) =>
        el("button", {
          type: "button",
          textContent: name,
          onclick: () => {
            box.querySelector("#mkText").value = text;
            if (!old)
              box.querySelector("#mkName").value =
                k === "law" || text.includes("=") ? name : "";
            look();
          },
        })
      )
    );
    look();
  }
  function open(def = null) {
    if (box) close();
    old = def;
    box = el("dialog", { id: "maker" });
    box.innerHTML = `
      <form method="dialog">
        <h2>${def ? `Change “<span></span>”` : "Make a part"}</h2>
        <div class="mkKinds" ${def ? "hidden" : ""}>
          <button type="button" data-kind="logic">Works with on and off</button>
          <button type="button" data-kind="law">Conducts by a rule</button>
        </div>
        <label>What it does
          <textarea id="mkText" rows="7" spellcheck="false"></textarea></label>
        <div id="mkEx" aria-label="Examples"></div>
        <pre id="mkCode" hidden></pre>
        <canvas width="560" height="220" hidden></canvas>
        <p id="mkSay" role="status"></p>
        <div id="mkTable"></div>
        <details><summary>How to write it</summary><div id="mkHelp"></div></details>
        <div class="mkEnd">
          <input id="mkName" placeholder="Name (optional)" aria-label="Name" maxlength="30">
          <button type="button" id="mkNo">Cancel</button>
          <button type="button" id="mkGo" class="primary">${def ? "Change it" : "Make it"}</button>
        </div>
      </form>`;
    if (def) box.querySelector("h2 span").textContent = def.name;
    document.body.append(box);
    box.querySelector("#mkText").oninput = look;
    for (const b of box.querySelectorAll("[data-kind]"))
      b.onclick = () => show(b.dataset.kind);
    box.querySelector("#mkNo").onclick = close;
    box.querySelector("#mkGo").onclick = () => make(now);
    box.querySelector("form").onsubmit = (e) => e.preventDefault();
    box.addEventListener("close", close);
    // keys written here are not shortcuts of the page behind
    box.addEventListener("keydown", (e) => {
      if (e.key !== "Escape") e.stopPropagation();
      if (e.key === "Enter" && (e.ctrlKey || e.metaKey) && (now.net || now.law))
        make(now);
    });
    const k = def
      ? def.comps.some((c) => c.type === "law")
        ? "law"
        : "logic"
      : kind;
    if (def) kept[k] = def.says;
    box.showModal();
    show(k);
    if (def) box.querySelector("#mkName").value = def.name;
    box.querySelector("#mkText").focus();
  }
  function close() {
    const b = box;
    box = null;
    b?.remove();
  }
  const button = () => {
    const b = el("button", {
      id: "makepart",
      className: "newchip",
      textContent: "Make a part…",
      title: "Say what it does, and its circuit is found and drawn",
      onclick: () => open(),
    });
    return b;
  };
  return {
    open,
    button,
    build,
    think: (t, k = "logic") => ((kind = k), think(t)),
  };
})();
/** the rule of a part, read once for each text */
Maker.lawOf = (() => {
  const known = new Map();
  return (text) => {
    if (!known.has(text)) {
      let f = () => 0;
      try {
        f = Maker.law(text).f;
      } catch {
        // half written: it lets nothing through
      }
      known.set(text, f);
    }
    return known.get(text);
  };
})();
SYM.law = (g) => {
  line(g, -2, 0, -1.2, 0);
  line(g, 1.2, 0, 2, 0);
  g.rect(-1.2, -0.7, 2.4, 1.4);
  g.moveTo(-0.9, -0.4);
  g.bezierCurveTo(0.2, -0.4, -0.1, 0.4, 0.9, 0.45);
};
