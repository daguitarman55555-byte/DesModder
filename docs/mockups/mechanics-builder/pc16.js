/*
 * A 16-bit computer with a colour screen, from gates up, and the solitaire it plays.
 *
 * The processor is the Hack machine of nand2tetris (see pc16-core.js). Its chips are not drawn by
 * hand: each is a few lines in the part maker's language, and the maker finds and draws the gates.
 * The screen starts at one dot: three flip-flops, three resistors and a red, a green and a blue
 * LED. 64 dots and a line picker are a tile, 24 × 18 tiles are the glass, and a control chip
 * writes a letter into it line by line, as an active-matrix panel is written.
 *
 * 27 648 dots are 82 944 flip-flops: while nobody looks into the glass it is worked out as one
 * memory, and so is each tile and each dot. Opening one puts its real parts in their place, with
 * the same picture in them, since all three share that memory.
 */
Object.assign(
  PC16,
  (() => {
    const { COLS, ROWS } = PC16,
      W = COLS * 8,
      H = ROWS * 8,
      { PARTS, DEV } = Circuit;

    // ---------------------------------------------------------------- parts
    const lamps = (v, i) => v[i] | (v[8 + i] << 1) | (v[16 + i] << 2);
    /** which wire of a row of them is high, or -1 */
    const which = (v, from, n) => {
      for (let i = 0; i < n; i++) if (v[from + i]) return i;
      return -1;
    };
    /** the chips of one kind inside another, in the order they were placed */
    const kidsOf = (S, kids, name, f) =>
      kids
        .filter((k) => k.props.def?.name === name)
        .forEach((k, i) => {
          k.S.fast ??= Circuit.fresh({
            type: k.props.def.fast.type,
            props: {},
          });
          f(k.S.fast, i);
        });
    const own = (S) => (S.mem ??= new Uint8Array(W * H));
    Object.assign(DEV, {
      // pins: R0–7, G0–7, B0–7, line L0–2, columns X, rows Y
      glass: {
        ins: () => 27 + COLS + ROWS,
        hears: () => Array.from({ length: COLS + ROWS }, (_, i) => 27 + i),
        run(S, v) {
          const x = which(v, 27, COLS),
            y = x < 0 ? -1 : which(v, 27 + COLS, ROWS),
            on = y >= 0;
          if (on && !S.at) {
            const m = own(S);
            let i = (8 * y + (v[24] | (v[25] << 1) | (v[26] << 2))) * W + 8 * x;
            for (let k = 0; k < 8; k++) m[i++] = lamps(v, k);
            S.fresh = true;
          }
          S.at = on;
          return [];
        },
        open: (S, kids) =>
          kidsOf(S, kids, "Tile of 64 dots", (s, i) =>
            Object.assign(s, {
              mem: own(S.fast),
              top: S.fast,
              i0: Math.floor(i / COLS) * 8 * W + (i % COLS) * 8,
            })
          ),
      },
      dots: {
        ins: () => 29,
        hears: () => [27, 28],
        run(S, v) {
          const on = v[27] & v[28];
          if (on && !S.at) {
            const m = (S.mem ??= new Uint8Array(W * 8));
            let i = (S.i0 ?? 0) + (v[24] | (v[25] << 1) | (v[26] << 2)) * W;
            for (let k = 0; k < 8; k++) m[i++] = lamps(v, k);
            (S.top ?? S).fresh = true;
          }
          S.at = on;
          return [];
        },
        open: (S, kids) =>
          kidsOf(S, kids, "Dot", (s, i) =>
            Object.assign(s, {
              mem: (S.fast.mem ??= new Uint8Array(W * 8)),
              top: S.fast.top ?? S.fast,
              i0: (S.fast.i0 ?? 0) + Math.floor(i / 8) * W + (i % 8),
            })
          ),
      },
      dot: {
        ins: () => 4,
        hears: () => [3],
        run(S, v) {
          if (v[3] && !S.at) {
            (S.mem ??= new Uint8Array(1))[S.i0 ?? 0] =
              v[0] | (v[1] << 1) | (v[2] << 2);
            (S.top ?? S).fresh = true;
          }
          S.at = v[3];
          return [];
        },
        // what it shows goes into its three flip-flops, and back when it is closed
        open(S, kids) {
          if (S.lit) return;
          const x = S.fast.mem?.[S.fast.i0 ?? 0] ?? 0;
          for (const k of kids)
            if (k.type === "dff") {
              k.S.q = (x >> "rgb".indexOf(k.tag)) & 1;
            }
          S.lit = kids.filter((k) => k.type === "dff").map((k) => k.S);
        },
        close(S) {
          if (!S.lit) return;
          (S.fast.mem ??= new Uint8Array(1))[S.fast.i0 ?? 0] = S.lit.reduce(
            (a, s, i) => a | (s.q << i),
            0
          );
          (S.fast.top ?? S.fast).fresh = true;
          S.lit = null;
        },
      },
      keys: {
        ins: () => 0,
        run: (S) => [0, 1, 2].map((i) => ((S.key ?? 0) >> i) & 1),
      },
      finger: {
        ins: () => 0,
        run: (S) => upTo(10, (i) => ((S.place ?? 0) >> i) & 1),
      },
    });
    const pinsIn = (n) => () => upTo(n, (i) => [i, 0]);
    Object.assign(PARTS, {
      glass: { pins: pinsIn(27 + COLS + ROWS), props: {}, hidden: true },
      dots: { pins: pinsIn(29), props: {}, hidden: true },
      dot: { pins: pinsIn(4), props: {}, hidden: true },
      keys: {
        name: "Arrow keys and buttons",
        pins: [
          [4, 1],
          [4, 0],
          [4, -1],
        ],
        names: ["K0", "K1", "K2"],
        group: "Logic (5 V)",
        props: {},
      },
      finger: {
        name: "Touch sheet",
        pins: upTo(10, (i) => [4, 4.5 - i]),
        names: nums("T", 10),
        group: "Logic (5 V)",
        props: {},
      },
    });

    // ---------------------------------------------------------------- its chips
    /** a chip from lines in the maker's language */
    const made = (name, text, more = {}) => {
      const p = Maker.plan(Maker.read(text));
      return Object.assign(
        defineChip(name, p.left, p.right, p.list, p.wires),
        { says: text },
        more
      );
    };
    const bus = (a, p, b, q, n, lane = 0, i0 = 0, j0 = 0) =>
      upTo(n, (i) => [
        `${a}.${p}${i + i0}`,
        `${b}.${q}${i + j0}`,
        ...(lane ? [[lane + 0.5 * i]] : []),
      ]);
    const ins = (names, x, top, gap = 1.6) =>
        names.map((n, i) => pinIn(n, x, top - gap * i)),
      outs = (names, x, top, gap = 1.6) =>
        names.map((n, i) => pinOut(n, x, top - gap * i));
    const SAYS = {
      "ALU 16": `# adds or ANDs two numbers; each can first be made zero or turned round
in X[16], Y[16], zx, nx, zy, ny, add, no
out O[16], zero, neg
x0 = zx ? 0 : X
a = nx ? ~x0 : x0
y0 = zy ? 0 : Y
b = ny ? ~y0 : y0
r = add ? a + b : a & b
O = no ? ~r : r
zero = O == 0
neg = O[15]`,
      "Register 16": `in D[16], load
out Q[16]
Q <= load ? D : Q`,
      "Counter 16": `# which instruction is next
in A[16], jump, reset
out N[16]
N <= reset ? 0 : jump ? A : N + 1`,
      "Choose 16": `in A[16], B[16], pick
out Q[16]
Q = pick ? A : B`,
      Decoder: `# what each bit of an instruction switches on
in I[16], zero, neg
out number, fromM, zx, nx, zy, ny, add, no, loadA, loadD, write, jump
number = !I[15]
fromM = I[12]
{zx, nx, zy, ny, add, no} = I[11:6]
loadA = !I[15] | I[5]
loadD = I[15] & I[4]
write = I[15] & I[3]
jump = I[15] & ((I[2] & neg) | (I[1] & zero) | (I[0] & !neg & !zero))`,
      "Memory switch": `# which part of memory an address means
in A13, A14, A0, write, R[16], K[3], T[10]
out ram, screen, M[16]
ram = write & !A13 & !A14
screen = write & A14
M = A13 ? (A0 ? T : K) : R`,
      "Screen control": `# keeps the place and the letter, then counts through its 8 lines
in A[10], D[13], write
out L[3], busy, strobe, x[5], y[5], glyph[7], ink[3], paper[3]
keep n[4]
start = write & !busy
{y, x} <= start ? A : {y, x}
{paper, ink, glyph} <= start ? D : {paper, ink, glyph}
busy <= busy ? n != 15 : write
n <= busy ? n + 1 : 0
L = n[3:1]
strobe = busy & !n[0] & !clk`,
      "Colour mixer": `# a dot of the letter takes the ink's colour, any other the paper's
in g[8], ink[3], paper[3]
out R[8], G[8], B[8]
R = ink[0] ? (paper[0] ? 255 : g) : paper[0] ? ~g : 0
G = ink[1] ? (paper[1] ? 255 : g) : paper[1] ? ~g : 0
B = ink[2] ? (paper[2] ? 255 : g) : paper[2] ? ~g : 0`,
      "Column picker": `in x[5], on
out X[${COLS}]
X = on << x`,
      "Row picker": `in y[5], on
out Y[${ROWS}]
Y = on << y`,
      "Line picker": `in L[3], X, Y
out w[8]
w = (X & Y) << L`,
    };
    const NAMES = {
      A16: nums("A", 16),
      I: nums("I", 16),
      M: nums("M", 16),
      O: nums("O", 16),
      RGB: [...nums("R", 8), ...nums("G", 8), ...nums("B", 8)],
      L: nums("L", 3),
    };
    function dotChip() {
      const list = [],
        wires = [];
      ["r", "g", "b"].forEach((n, i) => {
        const y = 7 - 7 * i;
        list.push(
          pinIn(n, -12, y + 1),
          ["m" + n, "dff", -3, y, {}, { tag: n }],
          ["o" + n, "resistor", 4, y + 0.75, { R: 150 }],
          ["l" + n, "led", 9, y + 0.75, { nm: [630, 525, 465][i], I: 0.01 }],
          ["e" + n, "ground", 13, y - 0.5]
        );
        wires.push(
          [n + ".0", `m${n}.0`],
          [`m${n}.2`, `o${n}.0`],
          [`o${n}.1`, `l${n}.0`],
          [`l${n}.1`, `e${n}.0`],
          ["w.0", `m${n}.1`, [2]]
        );
      });
      list.push(pinIn("w", -12, -10));
      Object.assign(defineChip("Dot", ["r", "g", "b", "w"], [], list, wires), {
        fast: { type: "dot" },
        view: "dot",
      });
    }
    function tileChip() {
      const list = [
          ...ins([...NAMES.RGB, ...NAMES.L, "X", "Y"], -30, 24),
          ["p", "!Line picker", -20, -18],
        ],
        wires = [
          ...upTo(3, (i) => ["#L" + i, "p.L" + i, 1]),
          ["#X", "p.X", 1],
          ["#Y", "p.Y", 1],
          ...upTo(8, (l) => ["p.w" + l, "#_w" + l, 1]),
        ];
      for (let l = 0; l < 8; l++)
        for (let c = 0; c < 8; c++) {
          const d = "d" + (8 * l + c);
          list.push([d, "!Dot", -12 + 10 * c, 24.5 - 7 * l]);
          wires.push(["#_w" + l, d + ".w", 1]);
          ["r", "g", "b"].forEach((n, i) =>
            wires.push(
              l
                ? [`d${8 * l + c - 8}.${n}`, `${d}.${n}`, [-0.5 - 0.4 * i]]
                : ["#" + n.toUpperCase() + c, `${d}.${n}`, 1]
            )
          );
        }
      Object.assign(
        defineChip(
          "Tile of 64 dots",
          [...NAMES.RGB, ...NAMES.L, "X", "Y"],
          [],
          list,
          wires
        ),
        { fast: { type: "dots" }, view: "tile", kit: "pc16", half: 14 }
      );
    }
    function glassChip() {
      const left = [...NAMES.RGB, ...NAMES.L],
        X = nums("X", COLS),
        Y = nums("Y", ROWS),
        list = [
          ...ins(left, -34, 14, 1),
          ...X.map((n, x) => pinIn(n, 34 * x - 18, 26)),
          ...Y.map((n, y) => pinIn(n, -34, -15 - 33 * y)),
        ],
        wires = [];
      for (let y = 0; y < ROWS; y++)
        for (let x = 0; x < COLS; x++) {
          const t = "t" + (y * COLS + x);
          list.push([t, "!Tile of 64 dots", 34 * x, -33 * y]);
          // the lines of a row run on behind its tiles
          for (const n of left)
            wires.push(
              x
                ? [`t${y * COLS + x - 1}.${n}`, `${t}.${n}`]
                : y
                  ? [
                      `t${(y - 1) * COLS}.${n}`,
                      `${t}.${n}`,
                      [-1.5 - 0.35 * left.indexOf(n)],
                    ]
                  : [n + ".0", `${t}.${n}`]
            );
          wires.push(
            y
              ? [`t${(y - 1) * COLS + x}.X`, t + ".X", [-1]]
              : ["X" + x + ".0", t + ".X", [2.5]],
            x ? [`t${y * COLS + x - 1}.Y`, t + ".Y"] : [`Y${y}.0`, t + ".Y"]
          );
        }
      Object.assign(defineChip("Glass", left, [...X, ...Y], list, wires), {
        fast: { type: "glass" },
        view: "glass",
        kit: "pc16",
        half: 26,
      });
      // its columns and rows come in from the right
      const def = ckt.defs.get("Glass");
      for (const c of def.comps)
        if (/^[XY]\d/.test(c.props.name ?? "")) c.props.side = 1;
      def.ports = portsOf(def);
    }
    function screenChip() {
      const A = nums("A", 10),
        D = nums("D", 13),
        T = nums("T", 10),
        list = [
          ...ins([...A, ...D, "write", "clk"], -46, 21),
          ["sc", "!Screen control", -34, 6],
          ["f", "rom", -20, 14, { A: 10, D: 8, data: PC16.FONT }],
          ["h", "high", -26, 24],
          ["mx", "!Colour mixer", -8, 10],
          ["cx", "!Column picker", 74, 13],
          ["cy", "!Row picker", 74, -12],
          ["g", "!Glass", 34, 0],
          ["t", "finger", 34, -32],
          ...outs(T, 92, 21),
          pinOut("busy", 92, 3),
        ],
        wires = [
          ...upTo(10, (i) => [`A${i}.0`, `sc.A${i}`, [2 + 0.4 * i]]),
          ...upTo(13, (i) => [`D${i}.0`, `sc.D${i}`, [6 + 0.2 * i]]),
          ["write.0", "sc.write"],
          ["clk.0", "sc.clk"],
          ...upTo(3, (i) => ["sc.L" + i, "f.A" + i, [1 + 0.4 * i]]),
          ...upTo(7, (i) => [`sc.glyph${i}`, `f.A${i + 3}`, [3 + 0.4 * i]]),
          ["h.0", "f.on"],
          ...upTo(8, (i) => ["f.D" + i, "mx.g" + i, [1 + 0.4 * i]]),
          ...upTo(3, (i) => [`sc.ink${i}`, `#_ink${i}`, 1]),
          ...upTo(3, (i) => [`sc.paper${i}`, `#_paper${i}`, 1]),
          ...upTo(3, (i) => [`#_ink${i}`, `mx.ink${i}`, 1]),
          ...upTo(3, (i) => [`#_paper${i}`, `mx.paper${i}`, 1]),
          ...NAMES.RGB.map((n, i) => [`mx.${n}`, `g.${n}`, [0.8 + 0.35 * i]]),
          ...NAMES.L.flatMap((n) => [
            ["sc." + n, "#_" + n, 1],
            ["#_" + n, "g." + n, 1],
          ]),
          ...upTo(5, (i) => ["sc.x" + i, "#_x" + i, 1]),
          ...upTo(5, (i) => ["sc.y" + i, "#_y" + i, 1]),
          ...upTo(5, (i) => ["#_x" + i, "cx.x" + i, 1]),
          ...upTo(5, (i) => ["#_y" + i, "cy.y" + i, 1]),
          ["sc.strobe", "#_strobe", 1],
          ["#_strobe", "cx.on", 1],
          ["#_strobe", "cy.on", 1],
          ...upTo(COLS, (i) => ["cx.X" + i, "#_X" + i, 1]),
          ...upTo(ROWS, (i) => ["cy.Y" + i, "#_Y" + i, 1]),
          ...upTo(COLS, (i) => ["#_X" + i, "g.X" + i, 1]),
          ...upTo(ROWS, (i) => ["#_Y" + i, "g.Y" + i, 1]),
          ["sc.busy", "#busy", 1],
          ...upTo(10, (i) => ["t.T" + i, "#T" + i, 1]),
        ];
      Object.assign(
        defineChip(
          "Screen",
          [...A, ...D, "write", "clk"],
          [...T, "busy"],
          list,
          wires
        ),
        { view: "glass", at: "g", half: 29, tall: 21 }
      );
    }
    function cpuChip() {
      const A = nums("A", 15),
        PC = nums("PC", 13),
        list = [
          ...ins([...NAMES.I, ...NAMES.M, "clk", "wait", "reset"], -58, 30),
          ["dec", "!Decoder", -40, -34],
          ["ca", "!Choose 16", -30, 8],
          ["ra", "!Register 16", -12, 8],
          ["cy", "!Choose 16", 10, 0],
          ["rd", "!Register 16", 10, 28],
          ["alu", "!ALU 16", 38, 6],
          ["pc", "!Counter 16", 10, -36],
          ["ck", "or", -50, -52],
          ...outs([...A, ...NAMES.O, "write", ...PC, "tick"], 62, 38),
        ],
        flags = ["zx", "nx", "zy", "ny", "add", "no"],
        name = (s) => (/^(I|M|O|A|PC)\d+$/.test(s) ? "#" + s : "#_" + s),
        say = (pin, n) => [name(n), pin, 1],
        wires = [
          ...upTo(16, (i) => say("dec.I" + i, "I" + i)),
          ...["zero", "neg"].flatMap((n) => [
            say("alu." + n, n),
            say("dec." + n, n),
          ]),
          ...["number", "fromM", ...flags, "loadA", "loadD", "jump"].map((n) =>
            say("dec." + n, n)
          ),
          ["dec.write", "#write", 1],
          ...flags.map((n) => say("alu." + n, n)),
          // A takes a number from the instruction, or what was worked out
          ...upTo(16, (i) => say("ca.A" + i, "I" + i)),
          ...upTo(16, (i) => say("ca.B" + i, "O" + i)),
          say("ca.pick", "number"),
          ...bus("ca", "Q", "ra", "D", 16, 1),
          say("ra.load", "loadA"),
          ...bus("ra", "Q", "cy", "B", 16, 1),
          ...upTo(16, (i) => say("cy.A" + i, "M" + i)),
          say("cy.pick", "fromM"),
          ...upTo(16, (i) => say("rd.D" + i, "O" + i)),
          say("rd.load", "loadD"),
          ...bus("rd", "Q", "alu", "X", 16, 10),
          ...bus("cy", "Q", "alu", "Y", 16, 1),
          ...upTo(16, (i) => say("alu.O" + i, "O" + i)),
          ...upTo(15, (i) => say("ra.Q" + i, "A" + i)),
          ...bus("ra", "Q", "pc", "A", 16, 9.2),
          say("pc.jump", "jump"),
          ["#reset", "pc.reset", 1],
          ...upTo(13, (i) => ["pc.N" + i, "#PC" + i, 1]),
          // while the screen writes, the clock is held up
          ["#clk", "ck.0", 1],
          ["#wait", "ck.1", 1],
          ["ck.2", "#tick", 1],
          ...["ra", "rd", "pc"].map((c) => ["#tick", c + ".clk", 1]),
        ];
      Object.assign(
        defineChip(
          "Processor 16",
          [...NAMES.I, ...NAMES.M, "clk", "wait", "reset"],
          [...A, ...NAMES.O, "write", ...PC, "tick"],
          list,
          wires
        ),
        { half: 5 }
      );
    }
    /** all its chips, made once */
    function chips() {
      if (ckt.defs.has("Processor 16") && ckt.defs.has("Glass")) return;
      for (const [n, t] of Object.entries(SAYS)) made(n, t);
      dotChip();
      tileChip();
      glassChip();
      screenChip();
      cpuChip();
    }
    /** those chips too large to be written down each time something is changed */
    const kit = () => {
      if (!ckt.defs.has("Line picker"))
        made("Line picker", SAYS["Line picker"]);
      dotChip();
      tileChip();
      glassChip();
    };
    // ---------------------------------------------------------------- the machine
    const build = (text) => PC16.compile(RobotLang.parse(text));
    function sheet(f = 200000, text = PC16.SOLITAIRE) {
      const { code } = build(text),
        A = (i) => "A" + i;
      return [
        [
          ["rom", "rom", -46, 26, { A: 13, D: 16, data: code, src: text }],
          ["h", "high", -54, 11],
          ["cpu", "!Processor 16", -24, 4],
          ["ram", "ram", 6, 25, { A: 11, D: 16 }],
          ["h2", "high", -5, 42],
          ["ms", "!Memory switch", 6, -22],
          ["scr", "!Screen", 50, 18],
          ["key", "keys", 50, -12],
          ["ck", "clock", -46, -16, { f }],
          ["v", "high", -58, -28],
          ["b", "button", -52, -28],
          ["r", "resistor", -46, -33, { R: 10000 }, { r: 1 }],
          ["e", "ground", -46, -38],
        ],
        [
          // the instruction comes from the program memory
          ...bus("rom", "D", "cpu", "I", 16, 1),
          ...upTo(13, (i) => ["cpu.PC" + i, "#PC" + i, 1]),
          ...upTo(13, (i) => ["#PC" + i, "rom.A" + i, 1]),
          ["h.0", "rom.on"],
          // address and number go to the memory and to the screen
          ...upTo(11, (i) => ["cpu." + A(i), "ram." + A(i), [1 + 0.4 * i]]),
          ...bus("cpu", "O", "ram", "I", 16, 6),
          ...upTo(10, (i) => ["ram." + A(i), "#" + A(i), 1]),
          ...upTo(10, (i) => ["#" + A(i), "scr." + A(i), 1]),
          ...upTo(13, (i) => ["ram.I" + i, "#O" + i, 1]),
          ...upTo(13, (i) => ["#O" + i, "scr.D" + i, 1]),
          ["h2.0", "ram.on"],
          // what is read comes back through the switch
          ...upTo(16, (i) => ["ram.D" + i, "#R" + i, 1]),
          ...upTo(16, (i) => ["#R" + i, "ms.R" + i, 1]),
          ...upTo(16, (i) => ["ms.M" + i, "#M" + i, 1]),
          ...upTo(16, (i) => ["#M" + i, "cpu.M" + i, 1]),
          ["#A0", "ms.A0", 1],
          ...[13, 14].flatMap((i) => [
            ["cpu.A" + i, "#A" + i, 1],
            ["#A" + i, "ms.A" + i, 1],
          ]),
          ["cpu.write", "#write", 1],
          ["#write", "ms.write", 1],
          ["ms.ram", "#ram", 1],
          ["#ram", "ram.write", 1],
          ["ms.screen", "#screen", 1],
          ["#screen", "scr.write", 1],
          // keys and finger
          ...upTo(3, (i) => ["key.K" + i, "#K" + i, 1]),
          ...upTo(3, (i) => ["#K" + i, "ms.K" + i, 1]),
          ...upTo(10, (i) => ["scr.T" + i, "#T" + i, 1]),
          ...upTo(10, (i) => ["#T" + i, "ms.T" + i, 1]),
          // the clock, held up while the screen is busy
          ["ck.0", "#clk", 1],
          ["#clk", "cpu.clk", 1],
          ["#clk", "scr.clk", 1],
          ["scr.busy", "#busy", 1],
          ["#busy", "cpu.wait", 1],
          ["cpu.tick", "#tick", 1],
          ["#tick", "ram.clk", 1],
          ["v.0", "b.0"],
          ["b.1", "r.1"],
          ["r.0", "e.0"],
          ["r.1", "#reset", 1],
          ["#reset", "cpu.reset", 1],
        ],
      ];
    }

    // ---------------------------------------------------------------- what is seen
    const RGB = [0, 1, 2, 3, 4, 5, 6, 7].map((c) => [
      c & 1 ? 255 : 18,
      c & 2 ? 235 : 20,
      c & 4 ? 255 : 26,
    ]);
    // green alone is the cloth of the table, and blue alone the back of a card
    RGB[2] = [16, 122, 66];
    RGB[4] = [44, 82, 190];
    RGB[7] = [250, 250, 252];
    RGB[1] = [206, 28, 40];
    /** the picture in a memory, as a small canvas that is painted again when it has changed */
    function paint(S) {
      if (!S.cv) {
        S.cv = document.createElement("canvas");
        S.cv.width = W;
        S.cv.height = H;
        S.fresh = true;
      }
      if (S.fresh) {
        const g = S.cv.getContext("2d"),
          im = (S.im ??= g.createImageData(W, H)),
          m = own(S);
        for (let i = 0, j = 0; i < m.length; i++, j += 4) {
          const c = RGB[m[i]];
          im.data[j] = c[0];
          im.data[j + 1] = c[1];
          im.data[j + 2] = c[2];
          im.data[j + 3] = 255;
        }
        g.putImageData(im, 0, 0);
        S.fresh = false;
      }
      return S.cv;
    }
    /** where on a chip's front its picture lies: [left, top, width, height] in grid steps */
    function frame(c) {
      const [hx, hy] = sizeOf(c),
        s = Math.min((2 * hx - 3.4) / COLS, (2 * hy - 1) / ROWS);
      return [(-s * COLS) / 2, (s * ROWS) / 2, s * COLS, s * ROWS];
    }
    const glassOf = (c, S) => {
      const at = c.props.def.at;
      if (!at) return S;
      const kid = c.props.def.comps.find((k) => k.props.def?.view === "glass");
      return kid && S?.in?.get(kid.id);
    };
    /** draws a chip's picture; true if there is one */
    function face(c, S, X, Y, k) {
      const v = c.props.def.view;
      if (!v) return false;
      const [hx, hy] = sizeOf(c);
      if (v === "glass") {
        const F = glassOf(c, S)?.fast,
          [x, y, w, h] = frame(c);
        octx.fillStyle = Look.own("#12141a");
        octx.fillRect(
          X + (x - 0.4) * k,
          Y - (y + 0.4) * k,
          (w + 0.8) * k,
          (h + 0.8) * k
        );
        if (F) {
          octx.imageSmoothingEnabled = w * k < W;
          Look.picture(octx, () =>
            octx.drawImage(paint(F), X + x * k, Y - y * k, w * k, h * k)
          );
          octx.imageSmoothingEnabled = true;
        }
        return true;
      }
      const F = S?.fast,
        i0 = F?.i0 ?? 0;
      if (v === "tile") {
        const s = Math.min(2 * hx - 4, 2 * hy - 1);
        octx.fillStyle = Look.own("#12141a");
        octx.fillRect(X - (s / 2) * k, Y - (s / 2) * k, s * k, s * k);
        if (F?.top || F?.mem) {
          const top = F.top;
          octx.imageSmoothingEnabled = false;
          if (top?.mem?.length === W * H)
            Look.picture(octx, () =>
              octx.drawImage(
                paint(top),
                i0 % W,
                Math.floor(i0 / W),
                8,
                8,
                X - (s / 2) * k,
                Y - (s / 2) * k,
                s * k,
                s * k
              )
            );
          else
            for (let j = 0; j < 64; j++) {
              octx.fillStyle = Look.own(
                `rgb(${RGB[F.mem[(j >> 3) * W + (j & 7)] ?? 0]})`
              );
              octx.fillRect(
                X + ((j & 7) / 8 - 0.5) * s * k,
                Y + ((j >> 3) / 8 - 0.5) * s * k,
                (s * k) / 8,
                (s * k) / 8
              );
            }
          octx.imageSmoothingEnabled = true;
        }
        return true;
      }
      // one dot
      const q = S?.lit
        ? S.lit.reduce((a, s, i) => a | (s.q << i), 0)
        : (F?.mem?.[i0] ?? 0);
      octx.fillStyle = `rgb(${RGB[q]})`;
      octx.beginPath();
      octx.arc(X + 0.5 * k, Y, 1.3 * k, 0, 7);
      octx.fill();
      return true;
    }

    // ---------------------------------------------------------------- keys and the finger
    const KEYS = [
      [1, "◀", -2.6, 0],
      [2, "▶", -0.2, 0],
      [3, "▲", -1.4, 1.1],
      [4, "▼", -1.4, -1.1],
      [5, "OK", 1.5, 0.75],
      [6, "D", 1.5, -0.85],
    ];
    const HOLD = 90; // ms: a quick tap is still seen by a program that is busy
    let down = null, // { S, k, key, since, up }
      after = null;
    const tell = (d, x) => {
      d.S[d.k] = x;
      const c = ckt.board?.gates.find((g) => g.S === d.S);
      if (c) ckt.board.wake(c);
    };
    function press(S, k, x) {
      // the next waits until the last was let go
      if (down) {
        after = { S, k, x };
        down.up = true;
        return;
      }
      down = { S, k, since: performance.now() };
      tell(down, x);
    }
    const release = () => down && (down.up = true);
    /** each picture: lets go of what was pressed long enough */
    function frameOver() {
      if (!down?.up || performance.now() - down.since < HOLD) return;
      const at = performance.now();
      if (!down.off) {
        tell(down, 0);
        down.off = at;
        return;
      }
      if (at - down.off < 60) return;
      down = null;
      if (after) {
        const a = after;
        after = null;
        press(a.S, a.k, a.x);
        down.up = true;
      }
    }
    /** a finger at m on part c: true if it pressed something */
    function touch(c, m) {
      const S = stateOf(c),
        x = (m.x - c.x) / ckt.u,
        y = (m.y - c.y) / ckt.u;
      if (!S || !playing) return false;
      if (c.type === "keys") {
        const k = KEYS.find(
          ([, , a, b]) => Math.abs(x - a) < 1.1 && Math.abs(y - b) < 0.75
        );
        if (!k) return false;
        press(S, "key", k[0]);
        return true;
      }
      if (c.type !== "chip" || c.props.def.view !== "glass" || !c.props.def.at)
        return false;
      const [l, t, w, h] = frame(c),
        i = Math.floor(((x - l) / w) * COLS),
        j = Math.floor(((t - y) / h) * ROWS),
        f = c.props.def.comps.find((k) => k.type === "finger"),
        T = f && S.in?.get(f.id);
      if (i < 0 || j < 0 || i >= COLS || j >= ROWS || !T) return false;
      press(T, "place", 32 * j + i + 1);
      return true;
    }
    const CODE = {
      ArrowLeft: 1,
      ArrowRight: 2,
      ArrowUp: 3,
      ArrowDown: 4,
      Enter: 5,
      " ": 5,
      d: 6,
      D: 6,
    };
    /** the keypad that hears the keyboard: when nothing else is chosen */
    const pad = () => {
      if (!playing || ckt.path.length) return null;
      const p = ckt.comps.find((c) => c.type === "keys");
      if (!p?.S) return null;
      const s = [...ckt.sel].map((id) => compBy(id));
      return !selected &&
        s.every((c) => c === p || c?.props.def?.view === "glass")
        ? p
        : null;
    };
    addEventListener(
      "keydown",
      (e) => {
        if (
          !CODE[e.key] ||
          e.ctrlKey ||
          e.metaKey ||
          e.altKey ||
          /^(INPUT|TEXTAREA|SELECT|BUTTON)$/.test(e.target.tagName) ||
          e.target.isContentEditable
        )
          return;
        const p = pad();
        if (!p) return;
        e.preventDefault();
        e.stopImmediatePropagation();
        if (!e.repeat) press(p.S, "key", CODE[e.key]);
      },
      true
    );
    addEventListener("keyup", (e) => CODE[e.key] && release(), true);
    addEventListener("pointerup", release, true);
    SYM.keys = (g, c, S) => {
      g.rect(-3.5, -2.1, 6.6, 4.2);
      for (const y of [1, 0, -1]) line(g, 3.1, y, 4, y);
      for (const [n, , x, y] of KEYS) {
        g.moveTo(x + 1, y - 0.6);
        g.rect(x - 1, y - 0.6, 2, 1.2);
        if (S?.key === n) {
          g.save();
          g.fillStyle = "#ffd24a";
          g.fillRect(x - 1, y - 0.6, 2, 1.2);
          g.restore();
        }
      }
    };
    SYM.finger = (g) => {
      g.rect(-3, -5, 6, 10);
      for (let i = 0; i < 10; i++) line(g, 3, 4.5 - i, 4, 4.5 - i);
      g.moveTo(1, 0);
      g.arc(0, 0, 1, 0, 7);
      g.moveTo(1.9, 0);
      g.arc(0, 0, 1.9, 0, 7);
    };
    const size = { keys: [3.5, 2.1], finger: [3, 5] };
    function words(c, X, Y, k) {
      if (c.type !== "keys" || k < 5) return;
      octx.fillStyle = INK;
      octx.textAlign = "center";
      octx.textBaseline = "middle";
      octx.font = `600 ${Math.min(15, 0.7 * k)}px system-ui`;
      for (const [, t, x, y] of KEYS) octx.fillText(t, X + x * k, Y - y * k);
    }

    // ---------------------------------------------------------------- its program, as text
    function panel(c, box, button, para) {
      if (c.type !== "rom" || c.props.src === undefined) return false;
      const el = document.createElement("textarea"),
        say = document.createElement("div");
      el.id = "pcsrc";
      el.rows = 18;
      el.spellcheck = false;
      el.style.cssText =
        "width:100%;font:12px/1.45 ui-monospace,Consolas,monospace;white-space:pre;overflow:auto;tab-size:4";
      el.value = c.props.src;
      say.className = "note";
      say.setAttribute("role", "status");
      const tellSize = () =>
        (say.textContent = `${c.props.data.length} instructions of 16 bits; 8192 fit.`);
      tellSize();
      el.onkeydown = (e) => {
        if (e.key !== "Tab" || e.shiftKey) return;
        e.preventDefault();
        el.setRangeText("    ", el.selectionStart, el.selectionEnd, "end");
      };
      box.append(
        para(
          "The program of this computer, in the same language as the robots'. It is turned into the 16-bit words this memory holds."
        ),
        el,
        say
      );
      const go = () => {
        try {
          const { code } = build(el.value);
          remember();
          c.props.src = el.value;
          c.props.data = code;
          restart();
          editedCircuit();
          tellSize();
          toast("The computer runs the new program.");
        } catch (e) {
          const l = e.line;
          say.textContent = (l ? `Line ${l}: ` : "") + e.message;
          if (l) {
            const rows = el.value.split("\n"),
              at = rows.slice(0, l - 1).join("\n").length + (l > 1);
            el.focus();
            el.setSelectionRange(at, at + rows[l - 1].length);
            el.scrollTop = Math.max(0, (l - 4) * 17);
          }
        }
      };
      button(box, "Put it in the computer", go);
      const pick = document.createElement("select");
      pick.append(new Option("Another program…", ""));
      for (const n of Object.keys(PROGRAMS)) pick.append(new Option(n, n));
      pick.onchange = () => {
        if (pick.value) {
          el.value = PROGRAMS[pick.value];
          go();
        }
        pick.value = "";
      };
      box.append(pick);
      return true;
    }
    /** every memory empty and every counter at 0, as when the power comes on */
    function restart() {
      for (const c of ckt.comps) c.S = undefined;
      rewire();
    }
    const PROGRAMS = {
      Solitaire: PC16.SOLITAIRE,
      "Draw with a finger": `# a finger draws; the keys choose a colour, D wipes the glass
ink = 1

def wipe():
    for y in range(18):
        for x in range(24):
            screen[32 * y + x] = 32 + 128 * 56

wipe()
while True:
    k = key()
    t = touch()
    if k == 6:
        wipe()
    elif k > 0:
        ink = k
    if t > 0:
        screen[t - 1] = 8 + 128 * ink
    screen[0] = 8 + 128 * ink
`,
      "Prime numbers": `# works out prime numbers and writes them
WHITE = 128 * 7
at = 0
n = 1

def write(n):
    # digit by digit, by taking away tens
    for p in range(3):
        d = 48
        while n >= ten[p]:
            n -= ten[p]
            d += 1
        screen[at + p] = d + WHITE
    screen[at + 3] = n + 48 + WHITE

ten = [1000, 100, 10]
while True:
    n += 1
    prime = 1
    k = 2
    while k * k <= n:
        if n % k == 0:
            prime = 0
            break
        k += 1
    if prime:
        write(n)
        at += 5
        if at % 32 > 20:
            at = at - at % 32 + 32
        if at >= 576:
            at = 0
`,
    };
    CIRCUIT_PRESETS["A computer that plays solitaire"] = () => {
      chips();
      drawing(...sheet());
      presetNote = {
        title: "A computer that plays solitaire",
        html: `A 16-bit computer and its colour screen, both made from gates, running a card game written for it.
          <ul><li><b>Play:</b> tap a card and then the place it should go; tap it twice to send it home. Or use the arrow keys, Enter, and D for a new deal.</li>
          <li><b>Processor:</b> one instruction a tick, after the Hack machine of <i>nand2tetris</i>. Double-click it, then the ALU inside.</li>
          <li><b>Screen:</b> 192 × 144 dots. Double-click it, then the glass, a tile and a dot: three flip-flops, each with its LED.</li>
          <li><b>Program:</b> click the program memory (ROM) to read the game or write another.</li></ul>`,
      };
      const u = ckt.u;
      return [-62 * u, 86 * u, -43 * u, 46 * u];
    };
    /** where the solitaire keeps things, by name */
    const placesOf = () => build(PC16.SOLITAIRE).places;
    return {
      placesOf,
      frame,
      chips,
      kit,
      sheet,
      build,
      face,
      touch,
      frameOver,
      panel,
      words,
      size,
      restart,
      press,
      release,
      PROGRAMS,
      SAYS,
      W,
      H,
    };
  })()
);
