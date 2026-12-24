/*
 * Where a robot is programmed: blocks to drag together, the same program as text, and the
 * machine code the chip runs. All three are views of one text, kept with the robot.
 */
const RobotEdit = (() => {
  const Lang = RobotLang,
    $ = (tag, cls, text) => {
      const e = document.createElement(tag);
      if (cls) e.className = cls;
      if (text !== undefined) e.textContent = text;
      return e;
    };
  document.head.append(
    Object.assign($("style"), {
      textContent: `
      #rbEd{position:fixed;right:0;top:40px;bottom:0;width:min(660px,100%);z-index:45;background:#fff;border-left:1px solid #a0aec0;
        display:none;flex-direction:column;font:14px system-ui;color:#1a202c}
      #rbEd.on{display:flex}
      @media (min-width:1101px){body.rbOn #app{grid-template-columns:1fr 660px}}
      #rbEd header{display:flex;flex-wrap:wrap;align-items:center;gap:6px;padding:8px 12px;border-bottom:1px solid #e2e8f0}
      #rbEd header b{margin-right:auto;font-size:15px}
      #rbEd button{font:inherit;font-size:13px;border:1px solid #cbd5e0;background:#fff;border-radius:6px;padding:5px 10px;cursor:pointer;color:inherit}
      #rbEd button.go{background:#1a202c;border-color:#1a202c;color:#fff}
      #rbEd .tabs{display:flex;gap:16px;padding:0 12px;border-bottom:1px solid #e2e8f0}
      #rbEd .tabs button{border:0;border-radius:0;padding:8px 0;border-bottom:2px solid transparent;color:#4a5568}
      #rbEd .tabs button.on{color:#1a202c;font-weight:600;border-bottom-color:#1a202c}
      #rbEd .body{flex:1;min-height:0;display:flex}
      #rbEd .shelf{width:204px;flex:none;overflow:auto;padding:8px;border-right:1px solid #e2e8f0;background:#fbfbfa}
      #rbEd .shelf h4{margin:10px 0 5px;font:600 12px system-ui;color:#4a5568}
      #rbEd .shelf>div{margin-bottom:6px;touch-action:pan-y}
      #rbEd .sheet{flex:1;overflow:auto;padding:12px 12px 80px;position:relative}
      #rbEd .foot{border-top:1px solid #e2e8f0;display:flex;height:128px;flex:none}
      #rbEd .foot pre{margin:0;padding:8px 12px;overflow:auto;flex:1;font:12px/1.5 ui-monospace,Consolas,monospace;white-space:pre-wrap}
      #rbEd .foot pre+pre{border-left:1px solid #e2e8f0}
      #rbEd .err{padding:7px 12px;background:#fff5f5;color:#9b2c2c;border-top:1px solid #feb2b2;font-size:13px}
      #rbEd .err:empty{display:none}
      .rb{--c:#4a7fc1;display:block;width:max-content;margin:0 0 3px;border-radius:6px;background:var(--c);color:#fff;font:13.5px system-ui;
        cursor:grab;user-select:none;-webkit-user-select:none}
      .rb>.h{display:flex;flex-wrap:wrap;align-items:center;gap:5px;padding:5px 9px;min-height:21px;touch-action:none}
      .shelf .rb>.h{touch-action:pan-y;pointer-events:none}
      .rb.in>.m{margin:0 0 0 12px;padding:4px 0 4px 5px;background:#fff;border-radius:6px 0 0 6px;min-height:20px;min-width:110px}
      .rb.in{padding-bottom:7px}
      .rb.run>.h{box-shadow:inset 0 0 0 2px #ffe08a;border-radius:6px}
      .rb.sel{outline:2px solid #1a202c;outline-offset:1px}
      .rb.bad{outline:2px solid #e53e3e}
      .rb.note{background:none;color:#718096;font-style:italic}
      .rv{display:inline-flex;align-items:center;gap:4px;background:var(--c);color:#fff;border-radius:11px;padding:2px 8px;font:13px system-ui;
        box-shadow:0 0 0 1px rgba(255,255,255,.55);cursor:pointer;min-height:18px}
      .rv.over,.rn.over{box-shadow:0 0 0 3px #1a202c}
      .rn{border:0;border-radius:11px;padding:3px 8px;font:13px system-ui;text-align:center;background:#fff;color:#1a202c;min-width:34px;box-sizing:content-box}
      .rb select,.rv select{border:0;border-radius:5px;background:rgba(255,255,255,.92);color:#1a202c;font:13px system-ui;padding:2px}
      .rb .nm{background:rgba(255,255,255,.92);color:#1a202c;border:0;border-radius:5px;padding:3px 6px;font:13px system-ui;box-sizing:content-box}
      #rbDrop{position:absolute;height:4px;border-radius:2px;background:#1a202c;pointer-events:none;display:none;z-index:3}
      #rbGhost{position:fixed;pointer-events:none;opacity:.8;z-index:99}
      #rbEd .code{position:relative;min-height:100%;font:13.5px/21px ui-monospace,Consolas,monospace;display:grid;grid-template-columns:34px 1fr}
      #rbEd .code .n{color:#a0aec0;text-align:right;padding-right:10px;user-select:none;white-space:pre}
      #rbEd .code .n i{font-style:normal;display:block}
      #rbEd .code .n i.run{color:#1a202c;font-weight:700;background:#ffe9a8}
      #rbEd .code .n i.bad{color:#fff;background:#e53e3e}
      #rbEd .code .w{position:relative}
      #rbEd .code textarea,#rbEd .code pre{margin:0;border:0;padding:0;font:inherit;white-space:pre;tab-size:4;width:100%;min-height:100%;box-sizing:border-box}
      #rbEd .code textarea{position:absolute;inset:0;background:none;color:transparent;caret-color:#1a202c;resize:none;outline:none;overflow:hidden}
      #rbEd .asm{font:12px/18px ui-monospace,Consolas,monospace;white-space:pre}
      #rbEd .asm div.run{background:#ffe9a8}
      #rbEd .asm .l{color:#2f855a;margin-top:6px}
      #rbEd .asm span{color:#a0aec0}
      @media (max-width:760px){#rbEd{top:auto;height:62vh;border-left:0;border-top:1px solid #a0aec0}#rbEd .shelf{width:150px}#rbEd .foot{height:84px}}`,
    })
  );
  const C = {
    move: "#4a7fc1",
    sense: "#2f8f83",
    flow: "#c98a1b",
    sum: "#5b9a4b",
    name: "#cf6a3a",
    own: "#8a5bb0",
    say: "#6b7280",
  };
  /** the words on a block; % is a place for a value, with what stands there first */
  const WORDS = {
    wait: ["flow", "wait % seconds", ["1"]],
    drive: ["move", "drive at % %%", ["50"]],
    motor: ["move", "wheel motor % at % %%", ["1", "50"]],
    slide: ["move", "slide % to % metres", ["1", "0.05"]],
    foot: ["move", "put foot % at %, %", ["1", "0", "-0.32"]],
    joint: ["move", "turn joint % to % degrees", ["1", "90"]],
    move_hand: ["move", "move hand to %, %", ["0.6", "0.3"]],
    grip: ["move", "grip with % newtons", ["60"]],
    magnet: ["move", "magnet %", ["True"]],
    lamp: ["move", "lamp %", ["True"]],
    write: ["move", "set D% to %", ["0", "1"]],
    read: ["sense", "volts on A%", ["0"]],
    time: ["sense", "time", []],
    distance: ["sense", "distance ahead", []],
    distance_back: ["sense", "distance behind", []],
    look: ["sense", "distance by eye %", ["1"]],
    colour_at: ["sense", "colour by eye %", ["1"]],
    slid: ["sense", "slide % is at", ["1"]],
    speed: ["sense", "speed", []],
    travelled: ["sense", "distance travelled", []],
    tilt: ["sense", "tilt", []],
    tilt_rate: ["sense", "tilt a second", []],
    bumped: ["sense", "bumped", []],
    colour: ["sense", "colour below", []],
    light: ["sense", "light", []],
    temperature: ["sense", "air temperature", []],
    battery: ["sense", "battery volts", []],
    current: ["sense", "battery amps", []],
    hand_x: ["sense", "hand x", []],
    hand_y: ["sense", "hand y", []],
    holding: ["sense", "force held", []],
    weight: ["sense", "weight held", []],
    iron: ["sense", "iron below", []],
    angle: ["sense", "angle of joint %", ["1"]],
    foot_down: ["sense", "foot % is down", ["1"]],
    random: ["sum", "random from % to %", ["0", "10"]],
    len: ["name", "length of %", ["a"]],
    append: ["name", "add to % the value %", ["a", "0"]],
    abs: ["sum", "size of %", ["-1"]],
    sqrt: ["sum", "root of %", ["9"]],
    min: ["sum", "smaller of %, %", ["1", "2"]],
    max: ["sum", "larger of %, %", ["1", "2"]],
    round: ["sum", "round %", ["1.5"]],
    int: ["sum", "whole part of %", ["1.5"]],
    sin: ["sum", "sin %", ["30"]],
    cos: ["sum", "cos %", ["30"]],
    tan: ["sum", "tan %", ["45"]],
    atan2: ["sum", "angle of up %, along %", ["1", "1"]],
  };
  const DOES = new Set(
    "wait drive motor slide foot joint move_hand grip magnet lamp write append".split(
      " "
    )
  );

  // ---------------------------------------------------------------- the panel itself
  const ed = $("section");
  ed.id = "rbEd";
  document.body.append(ed);
  const title = $("b"),
    button = (to, text, fn, cls) => {
      const b = $("button", cls, text);
      b.onclick = fn;
      to.append(b);
      return b;
    },
    head = $("header"),
    tabs = $("div", "tabs"),
    body = $("div", "body"),
    err = $("div", "err"),
    foot = $("div", "foot"),
    out = $("pre"),
    names = $("pre");
  head.append(title);
  const go = button(
    head,
    "Run",
    () => {
      Robots.load(of);
      if (!playing) {
        playing = true;
        syncPlay();
      }
    },
    "go"
  );
  button(head, "Stop", () => {
    if (of.S?.chip) of.S.chip.state = "off";
    of.S?.bot?.motors.forEach((M) => (M.duty = 0));
  });
  const home = button(head, "Back to start", () => (of.S = undefined));
  button(head, "Close", close);
  const TABS = [
    ["blocks", "Blocks"],
    ["text", "Text"],
    ["asm", "Machine code"],
  ];
  for (const [k, t] of TABS)
    button(tabs, t, () => ((tab = k), render())).dataset.k = k;
  foot.append(out, names);
  ed.append(head, tabs, body, err, foot);
  for (const t of ["pointerdown", "keydown", "wheel"])
    ed.addEventListener(t, (e) => e.stopPropagation());

  let of = null, // the part being programmed
    tab = "blocks",
    shown = null, // the text these views were drawn from
    tree = [],
    sel = null,
    byLine = new Map(),
    slotted = null;
  const text = () => Robots.codeOf(of);
  function open(c) {
    of = c;
    title.textContent =
      c.type === "mcu" ? "Small computer: program" : "Robot: program";
    home.style.display = c.type === "mcu" ? "none" : "";
    ed.classList.add("on");
    document.body.classList.add("rbOn");
    Robots.sync();
    if (!c.S?.chip && !c.S?.wrong) Robots.load(c);
    render();
    tick();
  }
  function close() {
    ed.classList.remove("on");
    document.body.classList.remove("rbOn");
    of = null;
  }
  /** a new text: kept, compiled, and run from its start */
  function keep(t, redraw = true) {
    if (t === text()) return redraw && render();
    remember();
    of.props.code = t;
    Robots.load(of);
    if (redraw) render();
    else shown = t;
    trouble();
  }
  const commit = () => keep(Lang.print(tree));
  function trouble() {
    const w = of.S?.wrong ?? of.S?.chip?.error;
    const t = w ? `Line ${w.line}: ${w.text}` : "";
    if (err.textContent !== t) err.textContent = t;
    return w;
  }
  function render() {
    for (const b of tabs.children)
      b.classList.toggle("on", b.dataset.k === tab);
    const top = body.querySelector(".sheet")?.scrollTop ?? 0;
    shown = text();
    body.replaceChildren();
    if (tab === "blocks") {
      try {
        tree = Lang.parse(shown);
        drawBlocks();
      } catch (e) {
        if (!(e instanceof Lang.Oops)) throw e;
        const s = $("div", "sheet");
        s.append(
          $(
            "p",
            "",
            `Line ${e.line} cannot be read yet, so there are no blocks to show. ${e.message}`
          )
        );
        button(s, "Fix it in the text", () => ((tab = "text"), render()), "go");
        body.append(s);
      }
    } else if (tab === "text") drawText();
    else drawAsm();
    const s = body.querySelector(".sheet");
    if (s) s.scrollTop = top;
    trouble();
  }

  // ---------------------------------------------------------------- blocks
  const expr = (t) => {
    const R = new Lang.Reader(Lang.tokens(t, 1), 1),
      e = R.expr();
    R.end();
    return e;
  };
  const sort = (f) => WORDS[f]?.[0] ?? "own";
  /** words with places in them → pieces of a block */
  function fill(to, f, args, set) {
    const w = WORDS[f],
      say = w ? w[1] : `${f} ${args.map(() => "%").join(", ")}`;
    let i = 0;
    for (const p of say.split(/(%%|%)/)) {
      if (p === "%%") to.append("%");
      else if (p === "%") {
        const k = i++;
        if (args[k]) to.append(slot(args[k], (e) => set(k, e)));
      } else if (p.trim()) to.append($("span", "", p.trim()));
    }
  }
  /** a value: a number to type, or a round block that holds others */
  function slot(e, set) {
    let el;
    if (e.t === "num" && !e.word) {
      el = $("input", "rn");
      el.value = e.s ?? e.v;
      el.inputMode = "text";
      const wide = () =>
        (el.style.width = `${Math.max(2, el.value.length) + 0.5}ch`);
      wide();
      el.oninput = wide;
      el.onchange = () => typed(el.value, set);
      el.onkeydown = (k) => k.key === "Enter" && el.blur();
    } else {
      el = $("span", "rv");
      const kids = (x, put) => el.append(slot(x, put));
      if (e.t === "bin") {
        el.style.setProperty("--c", C.sum);
        kids(e.a, (v) => set({ ...e, a: v }));
        const s = $("select");
        for (const [v, n] of OPS) s.append(new Option(n, v, false, v === e.op));
        s.style.width = `${OPS.find((q) => q[0] === e.op)[1].length + 3.6}ch`;
        s.onchange = () => set({ ...e, op: s.value });
        el.append(s);
        kids(e.b, (v) => set({ ...e, b: v }));
      } else if (e.t === "not" || e.t === "neg") {
        el.style.setProperty("--c", C.sum);
        el.append(e.t === "not" ? "not" : "−");
        kids(e.a, (v) => set({ ...e, a: v }));
      } else if (e.t === "call") {
        el.style.setProperty("--c", C[sort(e.f)]);
        fill(el, e.f, e.a, (k, v) => {
          const a = e.a.slice();
          a[k] = v;
          set({ ...e, a });
        });
      } else if (e.t === "idx") {
        el.style.setProperty("--c", C.name);
        kids(e.a, (v) => set({ ...e, a: v }));
        el.append("item");
        kids(e.i, (v) => set({ ...e, i: v }));
      } else {
        el.style.setProperty(
          "--c",
          e.t === "str"
            ? C.say
            : e.t === "num" || e.v in Lang.CONST
              ? C.sum
              : C.name
        );
        el.append(
          e.word === "True"
            ? "on"
            : e.word === "False"
              ? "off"
              : e.v in Lang.CONST
                ? String(e.v).toLowerCase()
                : e.t === "str"
                  ? `“${e.v}”`
                  : Lang.show(e)
        );
      }
      // a click on it turns it into text
      el.addEventListener("click", (k) => {
        if (k.target.closest("input,select") || k.target.closest(".rv") !== el)
          return;
        k.stopPropagation();
        const i = $("input", "rn");
        i.value = Lang.show(e);
        i.style.width = `${i.value.length + 2}ch`;
        el.replaceWith(i);
        i.focus();
        i.select();
        i.onkeydown = (q) => q.key === "Enter" && i.blur();
        i.onblur = () =>
          i.value === Lang.show(e) ? render() : typed(i.value, set);
      });
    }
    el.rbSet = set;
    return el;
  }
  const OPS = [
    ["+", "+"],
    ["-", "−"],
    ["*", "×"],
    ["/", "÷"],
    ["//", "÷ whole"],
    ["%", "remainder"],
    ["**", "to the power"],
    ["<", "<"],
    ["<=", "≤"],
    [">", ">"],
    [">=", "≥"],
    ["==", "="],
    ["!=", "≠"],
    ["and", "and"],
    ["or", "or"],
  ];
  function typed(t, set) {
    try {
      set(expr(t));
    } catch (e) {
      if (!(e instanceof Lang.Oops)) throw e;
      toast(e.message);
      render();
    }
  }
  const nameBox = (v, put) => {
    const i = $("input", "nm");
    i.value = v;
    i.style.width = `${Math.max(3, v.length + 1)}ch`;
    i.onchange = () => {
      const n = i.value.trim();
      if (/^[A-Za-z_]\w*$/.test(n)) {
        put(n);
        commit();
      } else {
        toast("A name is letters and numbers, with no spaces.");
        render();
      }
    };
    return i;
  };
  /** a statement as a block; list and i say where it hangs */
  function block(s, list, i) {
    const b = $("div", "rb"),
      h = $("div", "h"),
      colour = (c) => b.style.setProperty("--c", C[c]),
      say = (t) => h.append($("span", "", t)),
      put = (k) => (e) => {
        s[k] = e;
        commit();
      },
      mouth = (l) => {
        const m = $("div", "m");
        m.rbList = l;
        l.forEach((q, j) => q.t !== "pass" && m.append(block(q, l, j)));
        b.classList.add("in");
        return m;
      };
    b.rbAt = [list, i];
    if (s.line) byLine.set(s.line, b);
    b.append(h);
    switch (s.t) {
      case "note":
        b.classList.add("note");
        say(`# ${s.text}`);
        break;
      case "set":
        colour("name");
        say("set");
        h.append(nameBox(s.name, (n) => (s.name = n)));
        say("to");
        h.append(slot(s.e, put("e")));
        break;
      case "aug":
        colour("name");
        say(
          { "+": "add to", "-": "take from", "*": "multiply", "/": "divide" }[
            s.op
          ] ?? s.op
        );
        h.append(nameBox(s.name, (n) => (s.name = n)));
        say(s.op === "*" || s.op === "/" ? "by" : ":");
        h.append(slot(s.e, put("e")));
        break;
      case "put":
        colour("name");
        say("set in");
        h.append(slot(s.a, put("a")));
        say("item");
        h.append(slot(s.i, put("i")));
        say("to");
        h.append(slot(s.e, put("e")));
        break;
      case "do": {
        const f = s.e.f;
        colour(f === "print" ? "say" : sort(f));
        if (f === "print") {
          say("say");
          s.e.a.forEach((x, k) =>
            h.append(
              slot(x, (e) => {
                s.e.a[k] = e;
                commit();
              })
            )
          );
        } else
          fill(h, f, s.e.a, (k, e) => {
            s.e.a[k] = e;
            commit();
          });
        break;
      }
      case "if":
        colour("flow");
        s.arms.forEach((a, k) => {
          const g = k ? $("div", "h") : h;
          g.append($("span", "", k ? "or if" : "if"));
          g.append(
            slot(a.c, (e) => {
              a.c = e;
              commit();
            })
          );
          if (k) b.append(g);
          b.append(mouth(a.body));
        });
        if (s.no) {
          const g = $("div", "h");
          g.append($("span", "", "otherwise"));
          b.append(g, mouth(s.no));
        }
        break;
      case "while":
        colour("flow");
        if (s.c.t === "num" && s.c.v) say("forever");
        else {
          say("while");
          h.append(slot(s.c, put("c")));
        }
        b.append(mouth(s.body));
        break;
      case "for": {
        colour("flow");
        const plain = s.a.t === "num" && s.a.v === 0 && !s.c;
        if (plain) {
          say("repeat");
          h.append(slot(s.b, put("b")));
          say("times, counting in");
          h.append(nameBox(s.name, (n) => (s.name = n)));
        } else {
          say("count");
          h.append(nameBox(s.name, (n) => (s.name = n)));
          say("from");
          h.append(slot(s.a, put("a")));
          say("up to, not with,");
          h.append(slot(s.b, put("b")));
          if (s.c) {
            say("by");
            h.append(slot(s.c, put("c")));
          }
        }
        b.append(mouth(s.body));
        break;
      }
      case "def":
        colour("own");
        say("to do");
        h.append(nameBox(s.name, (n) => (s.name = n)));
        if (s.args.length) say(`with ${s.args.join(", ")}`);
        b.append(mouth(s.body));
        break;
      case "return":
        colour("own");
        say(s.e ? "give back" : "leave this");
        if (s.e) h.append(slot(s.e, put("e")));
        break;
      case "global":
        colour("own");
        say(`share ${s.names.join(", ")}`);
        break;
      default:
        colour("flow");
        say(
          {
            break: "leave the loop",
            continue: "next round",
            pass: "do nothing",
          }[s.t]
        );
    }
    if (sel && sel[0] === list && sel[1] === i) b.classList.add("sel");
    return b;
  }
  const one = (t) => Lang.parse(t)[0];
  /** what the shelf offers this part: [heading, [text of a line, or of a value]] */
  function shelf() {
    const api = Robots.apiOf(of).map((a) => a[0]),
      call = (f) => `${f}(${WORDS[f][2].join(", ")})`,
      pick = (k) =>
        api
          .filter((f) => WORDS[f]?.[0] === k)
          .map((f) => [call(f), !DOES.has(f)]);
    const known = new Set(),
      defs = [];
    const walk = (l) =>
      l.forEach((s) => {
        if (s.t === "set" || s.t === "for") known.add(s.name);
        if (s.t === "def") defs.push(s);
        s.arms?.forEach((a) => walk(a.body));
        if (s.body) walk(s.body);
        if (s.no) walk(s.no);
      });
    walk(tree);
    const near = api.includes("distance") ? "distance() < 0.4" : "time() > 5";
    return [
      ["Do", pick("move")],
      ["Sensors", pick("sense")],
      [
        "Order",
        [
          ["wait(1)"],
          ["while True:\n    pass"],
          [`if ${near}:\n    pass`],
          [`if ${near}:\n    pass\nelse:\n    pass`],
          ["for i in range(10):\n    pass"],
          [`while not ${near}:\n    wait(0.02)`],
          ["break"],
        ],
      ],
      [
        "Sums",
        [
          ["1 + 1", true],
          ["1 < 2", true],
          ["True and True", true],
          ["not True", true],
          ["True", true],
          ...(api.includes("colour")
            ? [
                ["RED", true],
                ["GREEN", true],
                ["BLUE", true],
              ]
            : []),
          ...["random", "abs", "min", "max", "round", "sqrt", "sin", "cos"].map(
            (f) => [call(f), true]
          ),
        ],
      ],
      [
        "Names",
        [
          ["n = 0"],
          ["n += 1"],
          ...[...known].slice(0, 12).map((n) => [n, true]),
          ["a = [1, 2, 3]"],
          ["a[0]", true],
          ["a.append(1)"],
          ["len(a)", true],
        ],
      ],
      [
        "Your own",
        [
          ["def my_move():\n    pass"],
          ...defs.map((d) => [`${d.name}(${d.args.map(() => 0).join(", ")})`]),
          ['print("hello")'],
          ["print(time())"],
        ],
      ],
    ].filter((g) => g[1].length);
  }
  let sheet = null,
    bar = null;
  function drawBlocks() {
    byLine = new Map();
    const side = $("div", "shelf");
    for (const [name, list] of shelf()) {
      side.append($("h4", "", name));
      for (const [t, value] of list) {
        const w = $("div");
        if (value) w.append(slot(expr(t), () => {}));
        else w.append(block(one(t), [], 0));
        w.querySelectorAll("input,select").forEach((x) => (x.tabIndex = -1));
        for (const x of w.querySelectorAll("*")) x.style.pointerEvents = "none";
        w.style.cursor = "grab";
        w.addEventListener("pointerdown", (e) => lift(e, w, { t, value }));
        side.append(w);
      }
    }
    sheet = $("div", "sheet");
    sheet.rbList = tree;
    tree.forEach((s, i) => sheet.append(block(s, tree, i)));
    bar = $("div");
    bar.id = "rbDrop";
    sheet.append(bar);
    sheet.addEventListener("pointerdown", (e) => {
      if (e.target.closest("input,select")) return;
      const b = e.target.closest(".rb");
      if (!b) return void ((sel = null), mark());
      lift(e, b, { from: b.rbAt });
    });
    body.append(side, sheet);
  }
  const mark = () =>
    sheet
      ?.querySelectorAll(".rb")
      .forEach((b) =>
        b.classList.toggle(
          "sel",
          !!sel && b.rbAt[0] === sel[0] && b.rbAt[1] === sel[1]
        )
      );
  /** picks a block up; a tap on the shelf adds it after the chosen one */
  function lift(e, el, what) {
    if (e.button) return;
    const x0 = e.clientX,
      y0 = e.clientY,
      r = el.getBoundingClientRect();
    let ghost = null,
      to = null;
    const move = (q) => {
      if (!ghost) {
        if (Math.hypot(q.clientX - x0, q.clientY - y0) < 6) return;
        // a finger that goes up or down on the shelf is scrolling it
        if (
          q.pointerType === "touch" &&
          what.t &&
          Math.abs(q.clientY - y0) > Math.abs(q.clientX - x0)
        )
          return end();
        ghost = el.cloneNode(true);
        ghost.id = "rbGhost";
        ghost.style.width = "max-content";
        document.body.append(ghost);
        if (what.from) el.style.opacity = 0.35;
      }
      ghost.style.left = `${r.left + q.clientX - x0}px`;
      ghost.style.top = `${r.top + q.clientY - y0}px`;
      to = aim(q.clientX, q.clientY, what, el, r.top + q.clientY - y0);
    };
    const end = () => {
      removeEventListener("pointermove", move);
      removeEventListener("pointerup", up);
      removeEventListener("pointercancel", end);
      ghost?.remove();
      el.style.opacity = "";
      if (bar) bar.style.display = "none";
      ed.querySelectorAll(".over").forEach((x) => x.classList.remove("over"));
    };
    const up = () => {
      const moved = ghost;
      end();
      if (!moved) {
        if (what.from) {
          sel = what.from;
          return mark();
        }
        if (what.value)
          return toast("Drag it onto a number in a block, or type it there.");
        // a tap: into the chosen block, or after it, or at the end
        const [l, i] = sel && find(sel) ? sel : [tree, tree.length - 1];
        drop(l, i + 1, one(what.t));
        return;
      }
      if (!to) return;
      if (to.set) return to.set(expr(what.t));
      const s = what.t ? one(what.t) : what.from[0][what.from[1]];
      if (to.bin) {
        if (what.from) {
          what.from[0].splice(what.from[1], 1);
          sel = null;
          commit();
        }
        return;
      }
      let k = to.i;
      if (what.from) {
        what.from[0].splice(what.from[1], 1);
        if (what.from[0] === to.list && what.from[1] < k) k--;
      }
      drop(to.list, k, s);
    };
    addEventListener("pointermove", move);
    addEventListener("pointerup", up);
    addEventListener("pointercancel", end);
  }
  const find = ([l, i]) => i < l.length;
  function drop(list, i, s) {
    // what only held the place goes
    if (list.length === 1 && list[0].t === "pass") {
      list.length = 0;
      i = 0;
    }
    list.splice(i, 0, s);
    sel = null;
    commit();
  }
  /** where a block let go here would land */
  function aim(x, y, what, el, top) {
    ed.querySelectorAll(".over").forEach((q) => q.classList.remove("over"));
    bar.style.display = "none";
    const R = body.getBoundingClientRect();
    if (x < R.left || x > R.right || y < R.top || y > R.bottom) return null;
    if (x < sheet.getBoundingClientRect().left) return { bin: true };
    if (what.value) {
      const s = document
        .elementsFromPoint(x, y)
        .find((q) => q.rbSet && sheet.contains(q));
      if (!s) return null;
      s.classList.add("over");
      return { set: s.rbSet };
    }
    // every gap between blocks, the nearest one, and among those the deepest
    let best = null;
    const T = sheet.getBoundingClientRect();
    for (const L of [sheet, ...sheet.querySelectorAll(".m")]) {
      if (what.from && el.contains(L)) continue;
      const kids = [...L.children].filter((q) => q.rbAt),
        b = L.getBoundingClientRect(),
        gap = (i, py) => {
          const d =
            Math.abs(py - top) +
            (x < b.left - 8 ? 30 : 0) +
            0.15 * Math.max(0, x - b.left);
          if (!best || d < best.d)
            best = {
              d,
              list: L.rbList,
              i,
              y: py,
              x: b.left + (L === sheet ? 12 : 5),
            };
        };
      if (!kids.length) gap(0, L === sheet ? T.top + 12 : b.top + 4);
      kids.forEach((q) => gap(q.rbAt[1], q.getBoundingClientRect().top - 2));
      if (kids.length) {
        const q = kids.at(-1);
        gap(q.rbAt[1] + 1, q.getBoundingClientRect().bottom + 2);
      }
    }
    Object.assign(bar.style, {
      display: "block",
      left: `${best.x - T.left + sheet.scrollLeft}px`,
      top: `${best.y - T.top + sheet.scrollTop - 2}px`,
      width: "150px",
    });
    return best;
  }
  addEventListener(
    "keydown",
    (e) => {
      if (
        !of ||
        tab !== "blocks" ||
        !sel ||
        e.target.closest?.("input,select,textarea")
      )
        return;
      if (e.key !== "Delete" && e.key !== "Backspace") return;
      e.preventDefault();
      e.stopImmediatePropagation();
      if (find(sel)) sel[0].splice(sel[1], 1);
      sel = null;
      commit();
    },
    true
  );

  // ---------------------------------------------------------------- text
  const esc = (s) => s.replace(/&/g, "&amp;").replace(/</g, "&lt;");
  const KEY =
    /^(if|elif|else|while|for|in|range|def|return|break|continue|pass|global|and|or|not|True|False)$/;
  const paint = (t) =>
    t.replace(
      /(#.*)|("[^"\n]*"?|'[^'\n]*'?)|([A-Za-z_]\w*)|(\d+\.?\d*|\.\d+)|([&<])/g,
      (m, note, str, w, n, x) =>
        note
          ? `<span style="color:#718096">${esc(m)}</span>`
          : str
            ? `<span style="color:#9b4d16">${esc(m)}</span>`
            : w
              ? KEY.test(w)
                ? `<span style="color:#a05a00;font-weight:600">${w}</span>`
                : WORDS[w] || w === "print"
                  ? `<span style="color:#2b6cb0">${w}</span>`
                  : w
              : n
                ? `<span style="color:#2f7d4f">${n}</span>`
                : x
                  ? esc(m)
                  : m
    );
  let wait = 0;
  function drawText() {
    const s = $("div", "sheet"),
      box = $("div", "code"),
      n = $("div", "n"),
      w = $("div", "w"),
      pre = $("pre"),
      ta = $("textarea");
    ta.spellcheck = false;
    ta.value = shown;
    ta.setAttribute("aria-label", "The program as text");
    const look = () => {
      pre.innerHTML = paint(ta.value) + "\n\n";
      const c = ta.value.split("\n").length;
      if (n.children.length !== c)
        n.replaceChildren(
          ...Array.from({ length: c }, (_, i) => $("i", "", i + 1))
        );
    };
    ta.oninput = () => {
      look();
      clearTimeout(wait);
      wait = setTimeout(() => of && keep(ta.value, false), 500);
    };
    ta.onkeydown = (e) => {
      const [a, b] = [ta.selectionStart, ta.selectionEnd],
        put = (t) => document.execCommand("insertText", false, t);
      if (e.key === "Tab") {
        e.preventDefault();
        put("    ");
      } else if (e.key === "Enter" && a === b) {
        e.preventDefault();
        const line = ta.value.slice(ta.value.lastIndexOf("\n", a - 1) + 1, a);
        put(
          "\n" + /^ */.exec(line)[0] + (/:\s*(#.*)?$/.test(line) ? "    " : "")
        );
      } else if (e.key === "Backspace" && a === b) {
        const line = ta.value.slice(ta.value.lastIndexOf("\n", a - 1) + 1, a);
        if (line && !line.trim() && line.length % 4 === 0) {
          e.preventDefault();
          ta.setSelectionRange(a - 4, a);
          put("");
          document.execCommand("delete");
        }
      }
    };
    look();
    w.append(pre, ta);
    box.append(n, w);
    s.append(box);
    s.append(help());
    body.append(s);
  }
  function help() {
    const d = $("details");
    d.style.marginTop = "18px";
    d.append($("summary", "", "What it can be told"));
    const p = $("div");
    p.style.cssText = "font:13px/1.7 system-ui;color:#4a5568";
    for (const [f] of Robots.apiOf(of)) {
      const row = $("div");
      row.append(
        Object.assign($("code"), {
          textContent: `${f}(${WORDS[f][2].join(", ")})`,
        }),
        ` ${UNITS[f] ?? ""}`
      );
      p.append(row);
    }
    p.append(
      $(
        "div",
        "",
        "Angles are in degrees. Also: sin cos tan atan2 sqrt abs min max round int random len print, and lists."
      )
    );
    d.append(p);
    return d;
  }
  const UNITS = {
    wait: "seconds",
    time: "seconds since the program began",
    motor: "which one, then −100 to 100 % of the battery",
    slide: "which one, then metres from where it was drawn",
    look: "metres, by one of the range finders",
    colour_at: "RED, GREEN…, by one of the colour eyes",
    slid: "metres",
    lamp: "True or False",
    temperature: "°C of the air around it",
    light: "W/m² from lamps and LEDs near it",
    battery: "volts",
    current: "amps from the battery",
    drive: "−100 to 100 % of the battery's voltage",
    speed: "m/s, from the turning of its front wheel",
    travelled: "m, counted by that wheel",
    distance: "m to what is ahead, 4 at most; takes 1 ms",
    distance_back: "m to what is behind",
    tilt: "degrees; more than 0 is leaning forwards",
    tilt_rate: "degrees a second",
    bumped: "something presses on a bumper",
    colour: "RED, GREEN, BLUE, YELLOW, BLACK or NONE",
    move_hand: "x, y in m; goes on when it is there",
    hand_x: "m",
    hand_y: "m",
    grip: "newtons, 150 at most; 0 opens",
    magnet: "True or False",
    holding: "newtons with which it holds something",
    weight:
      "kg of what it holds; hold still first, or it feels the start and stop too",
    iron: "a magnet would lift what is under the hand",
    joint: "number and degrees; does not wait",
    angle: "degrees between a joint's two parts",
    foot: "leg 1 to 4, then m from its hip",
    foot_down: "that foot is on the ground",
    read: "A0 to A3, 0 to 5 volts",
    write: "D0 to D7, then a share from 0 to 1",
  };

  // ---------------------------------------------------------------- machine code
  let asm = null;
  function drawAsm() {
    const s = $("div", "sheet"),
      chip = of.S?.chip;
    asm = null;
    if (!chip)
      s.append(
        $("p", "", "There is no machine code until the program can be read.")
      );
    else {
      const P = chip.prog,
        lines = shown.split("\n"),
        a = $("div", "asm"),
        n = Math.min(P.code.length, 3000);
      s.append(
        $(
          "p",
          "",
          `${P.code.length} RISC-V instructions, ${P.code.length * 4} bytes. ecall asks a sensor, a motor or the maths library.`
        )
      );
      asm = [];
      let was = 0;
      for (let i = 0; i < n; i++) {
        if (P.lineOf[i] !== was) {
          was = P.lineOf[i];
          a.append($("div", "l", `${was}  ${lines[was - 1]?.trim() ?? ""}`));
        }
        const d = $("div");
        d.innerHTML = `<span>${String(i * 4).padStart(5)}  ${P.code[i].toString(16).padStart(8, "0")}</span>  ${esc(Lang.dis(P.code[i], i * 4))}`;
        a.append(d);
        asm.push(d);
      }
      s.append(a);
    }
    body.append(s);
  }

  // ---------------------------------------------------------------- while it runs
  let lit = null,
    beat = 0;
  function tick() {
    if (!of) return;
    requestAnimationFrame(tick);
    if (!ckt.comps.includes(of)) {
      // undone, or another example: the same part under its number, or none
      const again = ckt.comps.find((c) => c.id === of.id && c.type === of.type);
      if (!again) return close();
      of = again;
    }
    const busy =
      ed.contains(document.activeElement) &&
      document.activeElement.matches("input,textarea,select");
    if (text() !== shown && !busy) render();
    const chip = of.S?.chip,
      line = chip && playing && chip.state === "run" ? chip.line : 0;
    let el = null;
    if (tab === "blocks") el = byLine.get(line);
    else if (tab === "text")
      el = body.querySelector(`.n i:nth-child(${line || 9999})`);
    else el = asm?.[chip?.pc >> 2];
    if (el !== lit) {
      lit?.classList.remove("run");
      el?.classList.add("run");
      lit = el;
    }
    if (++beat % 8) return;
    const w = trouble();
    if (tab === "text")
      body
        .querySelectorAll(".n i")
        .forEach((x, i) => x.classList.toggle("bad", w?.line === i + 1));
    if (tab === "blocks")
      for (const [l, b] of byLine) b.classList.toggle("bad", w?.line === l);
    const said = (chip?.out ?? []).slice(-30).join("\n");
    if (out.textContent !== said) {
      out.textContent = said || "";
      out.scrollTop = 1e6;
    }
    const v = chip
      ? chip
          .vars()
          .map(
            ([n, x]) =>
              `${n} = ${chip.isList(x) ? "[" + [...chip.dv.subarray((x >> 3) + 1, (x >> 3) + 1 + Math.min(12, chip.w[x >> 2]))].map(Lang.tidy).join(", ") + "]" : Lang.tidy(x)}`
          )
      : [];
    if (chip)
      v.push(
        "",
        `${chip.state === "run" ? "running" : chip.state === "off" ? "stopped" : chip.state === "done" ? "ended" : "stopped by a mistake"}, ${Robots.steps(chip)}`
      );
    const t = v.join("\n");
    if (names.textContent !== t) names.textContent = t;
    go.textContent = chip?.state === "run" ? "Run again" : "Run";
  }
  return {
    open,
    close,
    get of() {
      return of;
    },
    WORDS,
  };
})();
