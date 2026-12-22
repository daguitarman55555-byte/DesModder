/*
 * Presets made of circuits: first the four ways to make power, all from the
 * same parts anyone can drag in.
 */
/**
 * Parts and wires by name, on whatever sheet is open. A part is [name, type, x,
 * y, props]; a wire joins "name.pin" to "name.pin", or to "#word", which puts
 * that word beside the pin as a named wire.
 */
function drawing(list, wires) {
  const at = {};
  for (const [id, type, x, y, props = {}, extra = {}] of list) {
    const def = type[0] === "!" && ckt.defs.get(type.slice(1));
    at[id] = addComp(
      def ? "chip" : type,
      x * ckt.u,
      y * ckt.u,
      def ? { def } : props,
      extra
    );
  }
  const end = (s) => {
    const i = s.indexOf("."),
      [id, k] = i < 0 ? [s, "0"] : [s.slice(0, i), s.slice(i + 1)],
      c = at[id];
    if (!c) throw Error(`no part ${id}`);
    const n = Circuit.namesOf(c).indexOf(k);
    return [c, n >= 0 ? n : +k];
  };
  const word = (name, [c, k], far = 1.5) => {
    const [px, py] = turned(c, Circuit.pinsOf(c)[k]),
      side = Math.abs(px) < 0.1 ? 0 : Math.sign(px);
    const L = addComp(
      "label",
      c.x + (px + side * far) * ckt.u,
      c.y + (py + (side ? 0 : Math.sign(py) * far)) * ckt.u,
      { name, side: side || -1 },
      { r: side < 0 ? 2 : side ? 0 : py > 0 ? 1 : 3 }
    );
    return [L, 0];
  };
  for (const [a, b, f] of wires)
    if (a[0] === "#") addWire(word(a.slice(1), end(b), f), end(b));
    else if (b[0] === "#") addWire(end(a), word(b.slice(1), end(a), f));
    else addWire(end(a), end(b), f);
  return at;
}
/** a chip drawn from a list; its pins on the left and right, top to bottom */
function defineChip(name, left, right, list, wires) {
  const def = ckt.defs.get(name) ?? {};
  Object.assign(def, {
    name,
    comps: [],
    wires: [],
    ports: [],
    order: [left, right],
  });
  delete def.shows;
  ckt.defs.set(name, def);
  const path = ckt.path;
  ckt.path = [{ chip: { id: "", props: { def } } }];
  try {
    drawing(list, wires);
  } finally {
    ckt.path = path;
  }
  def.ports = portsOf(def);
  return def;
}
const upTo = (n, f) => Array.from({ length: n }, (_, i) => f(i));
const nums = (s, n, from = 0) => upTo(n, (i) => s + (i + from));

// ---------------------------------------------------------------- the CPU
/*
 * An 8-bit computer on one bus, after Malvino's SAP-1 as Ben Eater builds it:
 * 16 bytes that hold program and data, registers A and B, an adder that also
 * subtracts, and a control store that turns each instruction into steps. Every
 * chip is gates and flip-flops down to the bottom, except the two memories.
 */
const SIG = "HLT MI RI RO IO II AI AO EO SU BI OI CE CO J FI END TI".split(" ");
const OPS = {
  NOP: 0,
  LDA: 1,
  ADD: 2,
  SUB: 3,
  STA: 4,
  LDI: 5,
  JMP: 6,
  JC: 7,
  JZ: 8,
  JI: 9,
  OTM: 10,
  OUT: 14,
  HLT: 15,
};
/** what each step of each instruction switches on */
function microcode() {
  const w = (s) => s.split(" ").reduce((a, x) => a | (1 << SIG.indexOf(x)), 0);
  const steps = {
    0: ["END"],
    1: ["IO MI", "RO AI END"],
    2: ["IO MI", "RO BI", "EO AI FI END"],
    3: ["IO MI", "RO BI", "EO SU AI FI END"],
    4: ["IO MI", "AO RI END"],
    5: ["IO AI END"],
    6: ["IO J END"],
    10: ["AO TI END"],
    14: ["AO OI END"],
    15: ["HLT"],
  };
  // address: op (4 bits), step (3), carry, zero, input
  return upTo(1024, (a) => {
    const op = a & 15,
      t = (a >> 4) & 7;
    if (t === 0) return w("CO MI");
    if (t === 1) return w("RO II CE");
    const flag = { 7: 7, 8: 8, 9: 9 }[op];
    if (flag) return w((a >> flag) & 1 ? "IO J END" : "END");
    const s = (steps[op] ?? ["END"])[t - 2];
    return s ? w(s) : 0;
  });
}
/** "LDA 14" and plain numbers into bytes */
const assemble = (text) =>
  text
    .split("\n")
    .map((l) => l.replace(/;.*/, "").trim())
    .filter(Boolean)
    .map((l) => {
      const [op, n = 0] = l.split(/\s+/);
      return op in OPS ? (OPS[op] << 4) | +n : +op;
    });

function gateChips() {
  defineChip(
    "Full adder",
    ["A", "B", "Cin"],
    ["S", "Cout"],
    [
      ["x", "xor", 0, 3],
      ["s", "xor", 7, 2],
      ["a", "and", 7, -2],
      ["b", "and", 0, -4],
      ["o", "or", 13, -3],
    ],
    [
      ["#A", "x.0", 3],
      ["#B", "x.1", 3],
      ["#A", "b.0"],
      ["#B", "b.1"],
      ["x.2", "s.0"],
      ["x.2", "a.0"],
      ["#Cin", "s.1"],
      ["#Cin", "a.1"],
      ["a.2", "o.0"],
      ["b.2", "o.1"],
      ["s.2", "#S", 7],
      ["o.2", "#Cout"],
    ]
  );
  defineChip(
    "Memory cell",
    ["D", "load", "clk"],
    ["Q"],
    [
      ["n", "not", 0, -3],
      ["a", "and", 6, 3],
      ["b", "and", 6, -2],
      ["o", "or", 12, 1],
      ["f", "dff", 18, 0],
    ],
    [
      ["#D", "a.0", 6],
      ["#load", "a.1", 6],
      ["#load", "n.0"],
      ["n.1", "b.1"],
      ["#Q", "b.0"],
      ["a.2", "o.0"],
      ["b.2", "o.1"],
      ["o.2", "f.0"],
      ["#clk", "f.1"],
      ["f.2", "#Q"],
    ]
  );
  defineChip(
    "Counter bit",
    ["D", "load", "T", "clk"],
    ["Q", "carry"],
    [
      ["x", "xor", 0, -3],
      ["n", "not", 0, 1],
      ["a", "and", 6, 4],
      ["b", "and", 6, -1],
      ["o", "or", 12, 2],
      ["f", "dff", 18, 1],
      ["c", "and", 18, -4],
    ],
    [
      ["#D", "a.0", 6],
      ["#load", "a.1", 6],
      ["#load", "n.0"],
      ["#Q", "x.0"],
      ["#T", "x.1"],
      ["n.1", "b.0"],
      ["x.2", "b.1"],
      ["a.2", "o.0"],
      ["b.2", "o.1"],
      ["o.2", "f.0"],
      ["#clk", "f.1"],
      ["f.2", "#Q"],
      ["#Q", "c.0"],
      ["#T", "c.1"],
      ["c.2", "#carry"],
    ]
  );
  // a register of n bits, its lights, and drivers that can put it on the bus
  const register = (name, n, left, right, out, outN = n) =>
    defineChip(
      name,
      left,
      right,
      upTo(n, (i) => [
        [`m${i}`, "!Memory cell", 0, -5 * i],
        [`l${i}`, "probe", 11, -5 * i + 2.5],
        ...(out && i < outN ? [[`t${i}`, "tri", 16, -5 * i]] : []),
      ]).flat(),
      upTo(n, (i) => [
        ["#D" + i, `m${i}.D`],
        i ? [`m${i - 1}.load`, `m${i}.load`, [-1.5]] : ["#load", "m0.load", 4],
        i ? [`m${i - 1}.clk`, `m${i}.clk`, [-0.8]] : ["#clk", "m0.clk", 4],
        [`m${i}.Q`, `l${i}.0`],
        ...(right.includes("Q" + i) || left.includes("Q" + i)
          ? [[`m${i}.Q`, "#Q" + i, 1.5]]
          : []),
        ...(out && i < outN
          ? [
              [`m${i}.Q`, `t${i}.0`, 0.8],
              ["#out", `t${i}.1`, 0.8],
              [`t${i}.2`, "#D" + i],
            ]
          : []),
      ]).flat()
    );
  register(
    "Register A",
    8,
    nums("D", 8),
    ["load", "out", "clk", ...nums("Q", 8)],
    true
  );
  register(
    "Register B",
    8,
    nums("D", 8),
    ["load", "clk", ...nums("Q", 8)],
    false
  );
  register(
    "Address register",
    4,
    nums("D", 4),
    ["load", "clk", ...nums("Q", 4)],
    false
  );
  register(
    "Instruction register",
    8,
    nums("D", 8),
    ["load", "out", "clk", ...nums("Q", 4, 4)],
    true,
    4
  );
  register(
    "Machine port",
    4,
    nums("D", 4),
    ["load", "clk", ...nums("Q", 4)],
    false
  );
  const counter = (name, n, left, right, out) =>
    defineChip(
      name,
      left,
      right,
      upTo(n, (i) => [
        [`m${i}`, "!Counter bit", 0, -6 * i],
        [`l${i}`, "probe", 11, -6 * i + 2.5],
        ...(out ? [[`t${i}`, "tri", 16, -6 * i + 0.5]] : []),
      ]).flat(),
      upTo(n, (i) => [
        ["#D" + i, `m${i}.D`],
        i ? [`m${i - 1}.load`, `m${i}.load`, [-1.5]] : ["#load", "m0.load", 4],
        i ? [`m${i - 1}.clk`, `m${i}.clk`, [-0.8]] : ["#clk", "m0.clk", 4],
        i ? ["#_c" + i, `m${i}.T`, 3] : ["#count", "m0.T", 4],
        ...(i < n - 1 ? [[`m${i}.carry`, "#_c" + (i + 1)]] : []),
        [`m${i}.Q`, `l${i}.0`],
        ...(out
          ? [
              [`m${i}.Q`, `t${i}.0`, 0.8],
              ["#out", `t${i}.1`, 0.8],
              [`t${i}.2`, "#D" + i],
            ]
          : [[`m${i}.Q`, "#Q" + i, 1.5]]),
      ]).flat()
    );
  counter(
    "Program counter",
    4,
    nums("D", 4),
    ["count", "load", "out", "clk"],
    true
  );
  counter("Counter", 3, ["load", "count", "clk"], nums("Q", 3), false);
  defineChip(
    "Adder",
    nums("D", 8),
    [...nums("A", 8), ...nums("B", 8), "sub", "out", "carry", "zero"],
    [
      ...upTo(8, (i) => [
        ["x" + i, "xor", -8, -6 * i - 1],
        ["f" + i, "!Full adder", 0, -6 * i],
        ["l" + i, "probe", 8, -6 * i + 2.2],
        ["t" + i, "tri", 13, -6 * i],
      ]).flat(),
      ...upTo(4, (i) => ["n" + i, "nor", 22, -6 * (2 * i + 0.5)]),
      ["p", "and", 29, -9],
      ["r", "and", 29, -33],
      ["z", "and", 36, -21],
    ],
    [
      ...upTo(8, (i) => [
        ["#A" + i, `f${i}.A`, 9],
        ["#B" + i, `x${i}.0`],
        ["#sub", `x${i}.1`],
        [`x${i}.2`, `f${i}.B`],
        i ? [`f${i - 1}.Cout`, `f${i}.Cin`, 0.5] : ["#sub", "f0.Cin", 1],
        [`f${i}.S`, `l${i}.0`],
        [`f${i}.S`, `t${i}.0`, 0.9],
        ["#out", `t${i}.1`, 0.8],
        [`t${i}.2`, "#D" + i],
        [`f${i}.S`, "#_S" + i, 3],
        ["#_S" + i, `n${i >> 1}.${i & 1}`],
      ]).flat(),
      ["f7.Cout", "#carry"],
      ["n0.2", "p.0"],
      ["n1.2", "p.1"],
      ["n2.2", "r.0"],
      ["n3.2", "r.1"],
      ["p.2", "z.0"],
      ["r.2", "z.1"],
      ["z.2", "#zero"],
    ]
  );
  defineChip(
    "Flags",
    ["carry", "zero", "load", "clk"],
    ["C", "Z"],
    [
      ["c", "!Memory cell", 0, 3],
      ["z", "!Memory cell", 0, -3],
      ["lc", "probe", 7, 5],
      ["lz", "probe", 7, -1],
    ],
    [
      ["#carry", "c.D"],
      ["#load", "c.load"],
      ["#clk", "c.clk"],
      ["c.Q", "lc.0"],
      ["c.Q", "#C"],
      ["#zero", "z.D"],
      ["#load", "z.load"],
      ["#clk", "z.clk"],
      ["z.Q", "lz.0"],
      ["z.Q", "#Z"],
    ]
  );
  defineChip(
    "Control",
    ["op0", "op1", "op2", "op3", "C", "Z", "In", "clk"],
    SIG,
    [
      ["n", "not", -16, 3],
      ["t", "!Counter", -8, 3],
      ["m", "rom", 4, 0, { A: 10, D: SIG.length, data: microcode() }],
      ["h", "high", -2, -11],
      ...SIG.map((s, i) => ["l" + i, "probe", 12, (SIG.length - 1) / 2 - i]),
    ],
    [
      ["#HLT", "n.0"],
      ["n.1", "t.count"],
      ["#END", "t.load"],
      ["#clk", "t.clk"],
      ...["op0", "op1", "op2", "op3"].map((s, i) => ["#" + s, "m.A" + i, 1.5]),
      ...upTo(3, (i) => ["t.Q" + i, `m.A${4 + i}`]),
      ["#C", "m.A7"],
      ["#Z", "m.A8"],
      ["#In", "m.A9"],
      ["h.0", "m.on"],
      ...SIG.flatMap((s, i) => [
        ["m.D" + i, `l${i}.0`],
        ["m.D" + i, "#" + s, 7],
      ]),
    ]
  );
}
function outputChip() {
  const bcd = upTo(
    256,
    (v) => v % 10 | (((v / 10) | 0) % 10 << 4) | (((v / 100) | 0) << 8)
  );
  defineChip(
    "Output",
    nums("D", 8),
    ["load", "clk"],
    [
      ["r", "!Register B", 0, 0],
      ["m", "rom", 13, 0, { A: 8, D: 12, data: bcd }],
      ["h", "high", 5, -8],
      ...upTo(3, (i) => ["x" + i, "hex", 25 + 6 * (2 - i), 0]),
    ],
    [
      ...upTo(8, (i) => ["#D" + i, "r.D" + i]),
      ["#load", "r.load"],
      ["#clk", "r.clk"],
      ...upTo(8, (i) => ["r.Q" + i, "m.A" + i]),
      ["h.0", "m.on"],
      ...upTo(12, (i) => ["m.D" + i, "#_d" + i]),
      ...upTo(12, (i) => ["#_d" + i, `x${i >> 2}.${1 << (i & 3)}`]),
    ]
  );
}
const ramChip = (program) =>
  defineChip(
    "RAM",
    nums("D", 8),
    [...nums("A", 4), "write", "read", "clk"],
    [["m", "ram", 0, 0, { A: 4, D: 8, data: assemble(program) }]],
    [
      ...upTo(4, (i) => ["#A" + i, "m.A" + i]),
      ...upTo(8, (i) => ["#D" + i, "m.I" + i]),
      ...upTo(8, (i) => ["m.D" + i, "#D" + i]),
      ["#write", "m.write"],
      ["#read", "m.on"],
      ["#clk", "m.clk"],
    ]
  );
/** the height of a part's pin on the sheet, in grid steps */
function pinHeight(type, pin, y, turn = 0) {
  const def = type[0] === "!" && ckt.defs.get(type.slice(1)),
    c = def
      ? { type: "chip", props: { def } }
      : {
          type,
          props: Object.fromEntries(
            Object.entries(Circuit.PARTS[type].props).map(([k, f]) => [
              k,
              f.def,
            ])
          ),
        },
    k = Circuit.namesOf(c).indexOf(pin);
  if (k < 0) throw Error(`no pin ${pin} on ${type}`);
  return y + (turn === 2 ? -1 : 1) * Circuit.pinsOf(c)[k][1];
}
/** upright lines one apart from x on; each is met by pins at their own height */
function busLines(list, wires, x, lines) {
  lines.forEach((meets, n) => {
    meets.sort((a, b) => b[1] - a[1]);
    meets.forEach(([pin, y], i) => {
      list.push([`j${n}_${i}`, "label", x + n, y, { name: "" }]);
      wires.push([pin, `j${n}_${i}`]);
      if (i) wires.push([`j${n}_${i - 1}`, `j${n}_${i}`]);
    });
  });
}
/**
 * The processor's sheet: modules either side of the bus, each joined to its
 * eight lines: name, chip, side, height and what its control pins hear.
 */
const CPU_MODULES = [
  ["pc", "!Program counter", -1, 26, { count: "CE", load: "J", out: "CO" }],
  ["mar", "!Address register", -1, 17, { load: "MI" }],
  ["ram", "!RAM", -1, 6, { write: "RI", read: "RO" }],
  [
    "ir",
    "!Instruction register",
    -1,
    -6,
    { load: "II", out: "IO", Q4: "op0", Q5: "op1", Q6: "op2", Q7: "op3" },
  ],
  ["a", "!Register A", 1, 24, { load: "AI", out: "AO" }],
  ["alu", "!Adder", 1, 6, { sub: "SU", out: "EO" }],
  ["b", "!Register B", 1, -12, { load: "BI" }],
  ["out", "!Output", 1, -25, { load: "OI" }],
];
/** `w` renames a signal, to keep it inside when the sheet becomes a chip */
function cpuSheet(modules, w = (s) => s) {
  const list = [],
    wires = [],
    lines = upTo(8, () => []);
  for (const [id, type, side, y, hears] of modules) {
    const turn = side < 0 ? 2 : 0,
      def = ckt.defs.get(type.slice(1));
    list.push([id, type, 12 * side, y, {}, { r: turn }]);
    for (const p of def.ports)
      if (p.side < 0)
        lines[+p.name.slice(1)].push([
          `${id}.${p.name}`,
          pinHeight(type, p.name, y, turn),
        ]);
    for (const [pin, sig] of Object.entries(hears))
      wires.push([`${id}.${pin}`, "#" + w(sig)]);
    if (def.ports.some((p) => p.name === "clk"))
      wires.push([`${id}.clk`, "#" + w("clk")]);
  }
  busLines(list, wires, -3.5, lines);
  list.push(["ctl", "!Control", -13, -24], ["fl", "!Flags", 33, -14]);
  for (const s of SIG) if (s !== "END") wires.push(["ctl." + s, "#" + w(s)]);
  for (const s of ["op0", "op1", "op2", "op3", "C", "Z", "In", "clk"])
    wires.push(["#" + w(s), "ctl." + s]);
  wires.push(
    ["alu.carry", "fl.carry", [13]],
    ["alu.zero", "fl.zero", [12]],
    ["fl.load", "#" + w("FI")],
    ["fl.clk", "#" + w("clk")],
    ["fl.C", "#" + w("C")],
    ["fl.Z", "#" + w("Z")],
    ...upTo(8, (i) => ["a.Q" + i, "alu.A" + i, [11 - i]]),
    ...upTo(8, (i) => ["b.Q" + i, "alu.B" + i, [4 + i]])
  );
  return [list, wires];
}
const FIBONACCI = `
LDI 1    ; 0
STA 14   ; 1   y = 1
LDI 0    ; 2   x = 0
OUT      ; 3   show x
ADD 14   ; 4
STA 15   ; 5   z = x + y
LDA 14   ; 6
STA 13   ; 7   x = y
LDA 15   ; 8
STA 14   ; 9   y = z
LDA 13   ; 10
JC 0     ; 11  past 255: start again
JMP 3    ; 12`;
// ---------------------------------------------------------------- the computer
/** the processor as one chip: what leaves it is the bus, addresses and strobes */
function cpuChip() {
  const out = ["RI", "RO", "OI", "TI", "In", "clk"];
  const [list, wires] = cpuSheet(
    CPU_MODULES.filter(([id]) => id !== "ram" && id !== "out"),
    (s) => (out.includes(s) ? s : "_" + s)
  );
  defineChip(
    "CPU",
    ["In", "clk"],
    [...nums("D", 8), ...nums("A", 4), "RI", "RO", "OI", "TI"],
    list,
    [
      ...wires,
      ...upTo(8, (i) => [`j${i}_0`, "#D" + i, 1.5]),
      ...upTo(4, (i) => [`mar.Q${i}`, "#A" + i]),
    ]
  );
}
const HOIST = `
LDA 14   ; 0   next dot
ADD 13   ; 1
STA 14   ; 2
OUT      ; 3   onto the screen
JI 6     ; 4   has a sensor closed?
JMP 0    ; 5
LDA 15   ; 6   then turn the motor round
ADD 12   ; 7
STA 15   ; 8
OTM      ; 9
JI 10    ; 10  wait until the load has left
JMP 0    ; 11
1        ; 12
9        ; 13
0        ; 14
0        ; 15`;

// ---------------------------------------------------------------- the GPU
/*
 * A small graphics processor after tiny-gpu: a dispatcher hands out the
 * screen in blocks of four dots, one scheduler steps through the kernel, and
 * four lanes run it in lockstep, each for its own dot. The memory controller
 * writes one dot a tick, so memory is what holds it up, as in real ones.
 */
const KOP = { LOAD: 0, ADD: 1, SUB: 2, MUL: 3 },
  KSRC = { X: 1, Y: 2, T: 3, R0: 4, R1: 5 };
/** "MUL R0 > R1": what to do with a, by what, and where to keep it too */
const kernel = (text) =>
  text
    .split("\n")
    .map((l) => l.replace(/;.*/, "").trim())
    .filter(Boolean)
    .map((l) => {
      if (l === "PLOT") return 1 << 11;
      const [op, b, , to] = l.split(/\s+/);
      return (
        (KSRC[b] ? KSRC[b] << 4 : +b & 15) |
        (KOP[op] << 7) |
        (to ? 1 << (to === "R0" ? 9 : 10) : 0)
      );
    });
const RINGS = `
LOAD X        ; a = x
MUL 2
SUB 7 > R0    ; from the middle: 2x − 7
MUL R0 > R1   ; squared
LOAD Y
MUL 2
SUB 7 > R0
MUL R0
ADD R1        ; the distance squared
SUB T         ; less the time: rings run outward
MUL 8         ; its bit 4 becomes the sign
PLOT          ; lit where negative`;
const KPINS = [...nums("n", 4), ...nums("s", 3), "op0", "op1", "st0", "st1"];

function gpuChips() {
  const D = nums("D", 8),
    A = nums("A", 8),
    B = nums("B", 8);
  const count = (name, n) =>
    defineChip(
      name,
      ["count", "load", "clk"],
      nums("Q", n),
      upTo(n, (i) => [
        [`m${i}`, "!Counter bit", 0, -6 * i],
        [`l${i}`, "probe", 11, -6 * i + 2.5],
      ]).flat(),
      upTo(n, (i) => [
        i ? [`m${i - 1}.load`, `m${i}.load`, [-1.5]] : ["#load", "m0.load", 4],
        i ? [`m${i - 1}.clk`, `m${i}.clk`, [-0.8]] : ["#clk", "m0.clk", 4],
        i ? ["#_c" + i, `m${i}.T`, 3] : ["#count", "m0.T", 4],
        ...(i < n - 1 ? [[`m${i}.carry`, "#_c" + (i + 1)]] : []),
        [`m${i}.Q`, `l${i}.0`],
        [`m${i}.Q`, "#Q" + i, 1.5],
      ]).flat()
    );
  count("Count to 4", 2);
  count("Count to 16", 4);
  count("Count to 256", 8);
  // a × b, low eight bits: rows of ANDs added up, as on paper
  {
    const list = [
        ["ga", "!Gate 8", -14, 0],
        ["gb", "!Gate 8", -14, -12],
      ],
      wires = [
        ["#on", "ga.on"],
        ["#on", "gb.on"],
      ];
    defineChip(
      "Gate 8",
      [...nums("A", 8), "on"],
      nums("Q", 8),
      upTo(8, (i) => ["g" + i, "and", 0, -3 * i]),
      upTo(8, (i) => [
        ["#A" + i, `g${i}.0`],
        ["#on", `g${i}.1`],
        [`g${i}.2`, "#Q" + i],
      ]).flat()
    );
    for (let i = 0; i < 8; i++)
      wires.push(
        ["#A" + i, "ga.A" + i],
        ["#B" + i, "gb.A" + i],
        [`ga.Q${i}`, "#_a" + i],
        [`gb.Q${i}`, "#_b" + i]
      );
    for (let r0 = 0; r0 < 8; r0++)
      for (let c = 0; c + r0 < 8; c++) {
        const x = 16 * r0,
          y = -8 * (c + r0),
          id = `${r0}_${c}`;
        list.push(["p" + id, "and", x, y + 3]);
        wires.push(["#_a" + c, `p${id}.0`], ["#_b" + r0, `p${id}.1`]);
        if (!r0) {
          wires.push([`p${id}.2`, "#_s" + id]);
          continue;
        }
        list.push(["f" + id, "!Full adder", x + 7, y]);
        wires.push(
          [`p${id}.2`, `f${id}.A`],
          ["#_s" + `${r0 - 1}_${c + 1}`, `f${id}.B`]
        );
        if (c) wires.push([`f${r0}_${c - 1}.Cout`, `f${id}.Cin`, 0.5]);
        wires.push([`f${id}.S`, "#_s" + id]);
      }
    for (let i = 0; i < 8; i++) {
      list.push(["t" + i, "tri", 134, -8 * i]);
      wires.push(
        [`#_s${i}_0`, `t${i}.0`],
        ["#on", `t${i}.1`, 1],
        [`t${i}.2`, "#D" + i]
      );
    }
    defineChip("Multiplier", [...A, ...B, "on"], D, list, wires);
  }
  defineChip(
    "Bus driver 8",
    [...B, "on"],
    D,
    upTo(8, (i) => ["t" + i, "tri", 0, -3 * i]),
    upTo(8, (i) => [
      ["#B" + i, `t${i}.0`],
      ["#on", `t${i}.1`, 0.8],
      [`t${i}.2`, "#D" + i],
    ]).flat()
  );
  // which number an instruction works with
  {
    const src = [
      ["n", 0, nums("n", 4)],
      ["x", 1, ["id0", "id1", "b0"]],
      ["y", 2, ["b1", "b2", "b3"]],
      ["t", 3, [null, null, ...nums("t", 4)]],
      ["r", 4, nums("r", 8)],
      ["u", 5, nums("u", 8)],
    ];
    const list = [
        ["i0", "not", -20, 0],
        ["i1", "not", -20, -3],
        ["i2", "not", -20, -6],
      ],
      wires = upTo(3, (i) => ["#s" + i, `i${i}.0`]);
    for (let i = 0; i < 3; i++) wires.push([`i${i}.1`, "#_z" + i]);
    src.forEach(([k, code], j) => {
      const pick = (b) => ((code >> b) & 1 ? "#s" : "#_z") + b;
      list.push(["e" + k, "and", -10, -4 * j], ["g" + k, "and", -4, -4 * j]);
      wires.push(
        [pick(0), `e${k}.0`],
        [pick(1), `e${k}.1`],
        [`e${k}.2`, `g${k}.0`],
        [pick(2), `g${k}.1`],
        [`g${k}.2`, "#_" + k]
      );
    });
    for (let b = 0; b < 8; b++) {
      const have = src.filter(([, , v]) => v[b]);
      let last = null;
      have.forEach(([k, , v], j) => {
        const id = `${b}${k}`;
        list.push(["a" + id, "and", 10 + 12 * j, -6 * b]);
        wires.push(["#" + v[b], `a${id}.0`], ["#_" + k, `a${id}.1`]);
        if (last) {
          list.push(["o" + id, "or", 16 + 12 * j, -6 * b + 1]);
          wires.push([last, `o${id}.0`, 0.5], [`a${id}.2`, `o${id}.1`]);
          last = `o${id}.2`;
        } else last = `a${id}.2`;
      });
      wires.push([last, "#B" + b, 90 - 12 * have.length]);
    }
    defineChip(
      "Operand select",
      [
        ...nums("n", 4),
        ...nums("s", 3),
        "id0",
        "id1",
        ...nums("b", 4),
        ...nums("t", 4),
      ],
      [...B, ...nums("r", 8), ...nums("u", 8)],
      list,
      wires
    );
  }
  const reg = "!Register B";
  defineChip(
    "Lane",
    [...nums("b", 4), ...nums("t", 4), ...KPINS, "run", "clk", "id0", "id1"],
    ["dot"],
    [
      ["sel", "!Operand select", 0, 0],
      ["add", "!Adder", 16, 14],
      ["mul", "!Multiplier", 16, -6],
      ["pass", "!Bus driver 8", 16, -24],
      ["a", reg, 36, 14],
      ["r0", reg, 36, 0],
      ["r1", reg, 36, -14],
      ["ld", "nor", -18, -20],
      ["as", "xor", -18, -24],
      ["mu", "and", -18, -28],
      ["w0", "and", -8, -20],
      ["w1", "and", -8, -24],
      ...upTo(8, (i) => ["l" + i, "probe", 46, 18 - 2 * i]),
    ],
    [
      ...[
        ...nums("n", 4),
        ...nums("s", 3),
        "id0",
        "id1",
        ...nums("b", 4),
        ...nums("t", 4),
      ].map((p) => ["#" + p, "sel." + p]),
      ...upTo(8, (i) => [
        ["#_d" + i, "add.D" + i],
        ["mul.D" + i, "#_d" + i],
        ["pass.D" + i, "#_d" + i],
        ["add.A" + i, "#_a" + i],
        ["add.B" + i, "#_v" + i],
        ["sel.B" + i, "#_v" + i],
        ["sel.r" + i, "#_r" + i],
        ["sel.u" + i, "#_u" + i],
        ["#_a" + i, "mul.A" + i],
        ["#_v" + i, "mul.B" + i],
        ["#_v" + i, "pass.B" + i],
        ["#_d" + i, "a.D" + i],
        ["#_d" + i, "r0.D" + i],
        ["#_d" + i, "r1.D" + i],
        ["a.Q" + i, "#_a" + i],
        ["r0.Q" + i, "#_r" + i],
        ["r1.Q" + i, "#_u" + i],
        ["#_a" + i, `l${i}.0`],
      ]).flat(),
      ["add.sub", "#op1"],
      ["add.out", "#_add"],
      ["#_mul", "mul.on"],
      ["#_load", "pass.on"],
      ...["ld", "as", "mu"].flatMap((g) => [
        ["#op0", g + ".0"],
        ["#op1", g + ".1"],
      ]),
      ["ld.2", "#_load"],
      ["as.2", "#_add"],
      ["mu.2", "#_mul"],
      ["#st0", "w0.0"],
      ["#run", "w0.1"],
      ["#st1", "w1.0"],
      ["#run", "w1.1"],
      ["w0.2", "#_w0"],
      ["w1.2", "#_w1"],
      ["a.load", "#run"],
      ["r0.load", "#_w0"],
      ["r1.load", "#_w1"],
      ["a.clk", "#clk"],
      ["r0.clk", "#clk"],
      ["r1.clk", "#clk"],
      ["a.Q7", "#dot", 6],
    ]
  );
  defineChip(
    "Scheduler",
    nums("pc", 4),
    ["plot", "last", "run", "next", "clk"],
    [
      ["n", "not", 0, 4],
      ["d", "and", 0, 0],
      ["c", "!Count to 16", 12, 0],
      ...upTo(4, (i) => ["l" + i, "probe", 24, 3 - 2 * i]),
    ],
    [
      ["#plot", "n.0"],
      ["n.1", "c.count"],
      ["n.1", "#run", 3],
      ["#plot", "d.0"],
      ["#last", "d.1"],
      ["d.2", "c.load"],
      ["d.2", "#next", 3],
      ["#clk", "c.clk"],
      ...upTo(4, (i) => ["c.Q" + i, "#pc" + i, 2]),
      ...upTo(4, (i) => ["#pc" + i, `l${i}.0`]),
    ]
  );
  defineChip(
    "Kernel",
    [...KPINS, "plot"],
    nums("A", 4),
    [
      ["m", "rom", 0, 0, { A: 4, D: 12, data: kernel(RINGS) }],
      ["h", "high", -7, -5],
    ],
    [
      ...upTo(4, (i) => ["#A" + i, "m.A" + i]),
      ["h.0", "m.on"],
      ...[...KPINS, "plot"].map((p, i) => ["m.D" + i, "#" + p]),
    ]
  );
  defineChip(
    "Dispatcher",
    ["next", "clk"],
    [...nums("b", 4), ...nums("t", 4)],
    [
      ["c", "!Count to 256", 0, 0],
      ...upTo(8, (i) => ["l" + i, "probe", 14, 7 - 2 * i]),
    ],
    [
      ["#next", "c.count"],
      ["#clk", "c.clk"],
      ...upTo(8, (i) => [
        "c.Q" + i,
        "#" + (i < 4 ? "b" + i : "t" + (i - 4)),
        2,
      ]),
      ...upTo(8, (i) => ["#" + (i < 4 ? "b" + i : "t" + (i - 4)), `l${i}.0`]),
    ]
  );
  defineChip(
    "Memory controller",
    [...nums("dot", 4), "plot", "clk", "last"],
    ["X0", "X1", "dot", "write"],
    [
      ["c", "!Count to 4", -14, -12],
      ["n0", "not", 0, -10],
      ["n1", "not", 0, -13],
      ["z", "and", 0, -17],
      ...upTo(4, (i) => [
        ["a" + i, "and", 10, -4 * i],
        ["g" + i, "and", 17, -4 * i - 1],
      ]).flat(),
      ["o0", "or", 25, -2],
      ["o1", "or", 25, -10],
      ["o", "or", 32, -6],
      ["lx", "probe", 6, -21],
      ["ly", "probe", 6, -23],
    ],
    [
      ["#plot", "c.count"],
      ["#clk", "c.clk"],
      ["c.Q0", "#X0", 2],
      ["c.Q1", "#X1", 2],
      ["#X0", "n0.0"],
      ["#X1", "n1.0"],
      ["n0.1", "#_z0"],
      ["n1.1", "#_z1"],
      ["#X0", "z.0"],
      ["#X1", "z.1"],
      ["z.2", "#last"],
      ...upTo(4, (i) => [
        [i & 1 ? "#X0" : "#_z0", `a${i}.0`],
        [i & 2 ? "#X1" : "#_z1", `a${i}.1`],
        [`a${i}.2`, `g${i}.0`],
        ["#dot" + i, `g${i}.1`],
      ]).flat(),
      ["g0.2", "o0.0"],
      ["g1.2", "o0.1"],
      ["g2.2", "o1.0"],
      ["g3.2", "o1.1"],
      ["o0.2", "o.0"],
      ["o1.2", "o.1"],
      ["o.2", "#dot"],
      ["#plot", "lx.0"],
      ["#last", "ly.0"],
      ["lx.0", "#write", 4],
    ]
  );
}
function gpuSheet(f = 700) {
  const LINES = [...nums("b", 4), ...nums("t", 4), ...KPINS, "run", "clk"],
    lines = LINES.map(() => []),
    list = [],
    wires = [];
  const put = (id, type, x, y, turn = 0, as = {}) => {
    list.push([id, type, x, y, {}, { r: turn }]);
    const names =
      type[0] === "!"
        ? ckt.defs.get(type.slice(1)).ports.map((p) => p.name)
        : Circuit.PARTS[type].names;
    for (const pin of typeof names === "function" ? Object.keys(as) : names) {
      const n = LINES.indexOf(as[pin] ?? pin);
      if (n >= 0)
        lines[n].push([`${id}.${pin}`, pinHeight(type, pin, y, turn)]);
    }
  };
  put("dis", "!Dispatcher", -19, 38);
  put("ker", "!Kernel", 19, 37);
  put("sch", "!Scheduler", 32, 37);
  upTo(4, (i) =>
    put("L" + i, "!Lane", i & 1 ? 19 : -19, i < 2 ? 14 : -14, i & 1 ? 0 : 2)
  );
  put("scr", "screen", 22, -38, 0, { X2: "b0", Y0: "b1", Y1: "b2", Y2: "b3" });
  list.push(
    ["mc", "!Memory controller", -19, -38],
    ["ck", "clock", -34, 28, { f }]
  );
  busLines(list, wires, -10, lines);
  // each lane's own number, from 0 to 3
  upTo(4, (i) => {
    for (const b of [0, 1])
      if ((i >> b) & 1) {
        const t = i & 1 ? 0 : 2,
          y = pinHeight("!Lane", "id" + b, i < 2 ? 14 : -14, t);
        list.push([`h${i}${b}`, "high", i & 1 ? 12.5 : -12.5, y, {}, { r: t }]);
        wires.push([`h${i}${b}.0`, `L${i}.id${b}`]);
      }
    wires.push([`L${i}.dot`, "#dot" + i], ["#dot" + i, "mc.dot" + i]);
  });
  wires.push(
    ...upTo(4, (i) => ["ker.A" + i, "sch.pc" + i]),
    ["ck.0", "#clk"],
    ["#clk", "dis.clk"],
    ["#next", "dis.next"],
    ["sch.next", "#next"],
    ["sch.clk", "#clk"],
    ["sch.run", "#run"],
    ["sch.last", "#last"],
    ["sch.plot", "#plot"],
    ["#plot", "mc.plot"],
    ["#clk", "mc.clk"],
    ["#last", "mc.last"],
    ["mc.X0", "scr.X0"],
    ["mc.X1", "scr.X1"],
    ["mc.dot", "scr.dot"],
    ["mc.write", "scr.write"]
  );
  // the lines that come by name
  const li = (s) => `j${LINES.indexOf(s)}_0`;
  wires.push(
    ["ker.plot", "#plot"],
    [li("run"), "#run", 1],
    [li("clk"), "#clk", 1],
    ["#clk", "scr.clk"]
  );
  return [list, wires];
}
// ---------------------------------------------------------------- everything from one gate
const pinIn = (name, x, y) => [
    name,
    "label",
    x,
    y,
    { name, pin: "in", side: -1 },
  ],
  pinOut = (name, x, y) => [name, "label", x, y, { name, pin: "out", side: 1 }];
/**
 * The ladder of Nand to Tetris: two transistors make a NAND, NANDs make every other gate and the
 * bit of memory. Each is drawn as the gate it is, and each NAND is worked out from its truth
 * table until someone looks into it: then its transistors run.
 */
function gateLadder() {
  const gate = (name, look, list, wires) => {
    const ins = list.filter((x) => x[4]?.pin === "in").map((x) => x[0]),
      outs = list.filter((x) => x[4]?.pin === "out").map((x) => x[0]);
    return Object.assign(defineChip(name, ins, outs, list, wires), { look });
  };
  gate(
    "NAND",
    "nand",
    [
      pinIn("A", -9, 0),
      pinIn("B", -9, -6),
      ["v", "high", 0, 10, {}, { r: 3 }],
      ["r", "resistor", 0, 6, { R: 1000 }, { r: 1 }],
      ["q1", "nmos", 0, 0],
      ["q2", "nmos", 0, -6],
      ["g", "ground", 0, -10],
      pinOut("Q", 8, 3),
    ],
    [
      ["v.0", "r.1"],
      ["r.0", "q1.1"],
      ["q1.2", "q2.1"],
      ["q2.2", "g.0"],
      ["A.0", "q1.0"],
      ["B.0", "q2.0"],
      ["q1.1", "Q.0"],
    ]
  ).fast = { type: "nand" };
  gate(
    "NOT",
    "not",
    [pinIn("A", -8, 0), ["n", "!NAND", 0, 0], pinOut("Q", 7, 0)],
    [
      ["A.0", "n.0"],
      ["A.0", "n.1"],
      ["n.2", "Q.0"],
    ]
  );
  gate(
    "AND",
    "and",
    [
      pinIn("A", -9, 2),
      pinIn("B", -9, -2),
      ["n", "!NAND", -1, 0],
      ["i", "!NOT", 6, 0],
      pinOut("Q", 12, 0),
    ],
    [
      ["A.0", "n.0"],
      ["B.0", "n.1"],
      ["n.2", "i.0"],
      ["i.1", "Q.0"],
    ]
  );
  gate(
    "OR",
    "or",
    [
      pinIn("A", -9, 3),
      pinIn("B", -9, -3),
      ["a", "!NOT", -2, 3],
      ["b", "!NOT", -2, -3],
      ["n", "!NAND", 6, 0],
      pinOut("Q", 12, 0),
    ],
    [
      ["A.0", "a.0"],
      ["B.0", "b.0"],
      ["a.1", "n.0"],
      ["b.1", "n.1"],
      ["n.2", "Q.0"],
    ]
  );
  gate(
    "NOR",
    "nor",
    [
      pinIn("A", -9, 2),
      pinIn("B", -9, -2),
      ["o", "!OR", -1, 0],
      ["i", "!NOT", 6, 0],
      pinOut("Q", 12, 0),
    ],
    [
      ["A.0", "o.0"],
      ["B.0", "o.1"],
      ["o.2", "i.0"],
      ["i.1", "Q.0"],
    ]
  );
  gate(
    "XOR",
    "xor",
    [
      pinIn("A", -14, 5),
      pinIn("B", -14, -5),
      ["n", "!NAND", -6, 0],
      ["a", "!NAND", 2, 4],
      ["b", "!NAND", 2, -4],
      ["o", "!NAND", 10, 0],
      pinOut("Q", 16, 0),
    ],
    [
      ["A.0", "n.0"],
      ["B.0", "n.1"],
      ["A.0", "a.0"],
      ["B.0", "b.1"],
      ["n.2", "a.1"],
      ["n.2", "b.0"],
      ["a.2", "o.0"],
      ["b.2", "o.1"],
      ["o.2", "Q.0"],
    ]
  );
  // two NANDs hold each other; two more let a new bit in while “open” is on
  gate(
    "Latch",
    "dff",
    [
      pinIn("D", -12, 4),
      pinIn("open", -12, -4),
      ["s", "!NAND", -4, 3],
      ["r", "!NAND", -4, -5],
      ["k", "!NAND", 6, -4],
      ["q", "!NAND", 6, 2],
      pinOut("Q", 14, 2),
      pinOut("Q̄", 14, -4),
    ],
    [
      ["D.0", "s.0"],
      ["open.0", "s.1"],
      ["s.2", "r.0", [1]],
      ["open.0", "r.1"],
      ["s.2", "q.0"],
      ["r.2", "k.1"],
      ["k.2", "q.1", [1]],
      ["q.2", "k.0", [1.8]],
      ["q.2", "Q.0"],
      ["k.2", "Q̄.0"],
    ]
  );
  gate(
    "Flip-flop",
    "dff",
    [
      pinIn("D", -12, 3),
      pinIn("clk", -12, -4),
      ["i", "!NOT", -6, -4],
      ["m", "!Latch", 0, 2],
      ["s", "!Latch", 9, 2],
      pinOut("Q", 15, 3),
      pinOut("Q̄", 15, 1),
    ],
    [
      ["D.0", "m.0"],
      ["clk.0", "i.0"],
      ["i.1", "m.1"],
      ["m.2", "s.0"],
      ["clk.0", "s.1", [2]],
      ["s.2", "Q.0"],
      ["s.3", "Q̄.0"],
    ]
  );
}
/** every ready-made gate in every chip becomes one from the ladder */
function fromLadder() {
  const mine = new Set([
      "NAND",
      "NOT",
      "AND",
      "OR",
      "NOR",
      "XOR",
      "Latch",
      "Flip-flop",
    ]),
    as = { dff: "Flip-flop" };
  for (const def of ckt.defs.values()) {
    if (mine.has(def.name)) continue;
    for (const c of def.comps) {
      const to = as[c.type] ?? c.type.toUpperCase();
      if (!mine.has(to)) continue;
      c.type = "chip";
      c.props = { def: ckt.defs.get(to) };
    }
  }
}

const CIRCUIT_PRESETS = {
  "Four ways to make power": () => {
    ckt.sun = 1000;
    // a falling weight turns a generator
    const p = addPart("pulley", {
      props: { x: -5.5, y: 4.6, m1: 6, m2: 1, l1: 1, l2: 3.2 },
    });
    addPart("ground", { props: { y: -1 } });
    state[`${p.id}:s`] = { q: 0, w: 0 };
    drawing(
      [
        [
          "g1",
          "motor",
          -14,
          17,
          { K: 1.2, ratio: 3, L: 0.02 },
          { link: `${p.id}:s` },
        ],
        ["l1", "lamp", -14, 12, { P: 6, V: 8 }],
        // falling water turns a wheel
        ["tap", "tap", 2, 21, { flow: 6 }],
        ["g2", "turbine", 0.8, 11, { K: 1.5, Rt: 0.45, J: 0.05 }],
        ["l2", "lamp", 0.8, 6, { P: 4, V: 8 }],
        // sunlight frees charge
        ["s", "solar", 13, 17, { area: 300 }],
        ["sw", "switch", 10, 12.5, {}, { r: 3 }],
        ["m", "motor", 13, 8, { K: 0.05, J: 0.002, R: 2 }],
        // plutonium's heat
        ["t", "teg", 13, 2, { life: 87.7 }],
        ["a", "ammeter", 9, -2],
        ["l4", "lamp", 15, -2, { P: 6, V: 4 }],
      ],
      [
        ["g1.0", "l1.0"],
        ["g1.1", "l1.1"],
        ["g2.0", "l2.0"],
        ["g2.1", "l2.1"],
        ["s.0", "sw.0"],
        ["sw.1", "m.0"],
        ["s.1", "m.1"],
        ["t.0", "a.0"],
        ["a.1", "l4.0"],
        ["l4.1", "t.1"],
      ]
    );
    return [-6.5, 6.5, -1.4, 6.2];
  },
  "A gate made of transistors": () => {
    ckt.sun = 0;
    drawing(
      [
        // falling water makes the power, a battery keeps it even
        ["tap", "tap", -19.2, 14, { flow: 6 }],
        ["g", "turbine", -18, 0, { K: 0.6, Rt: 0.45, J: 0.05 }, { r: 3 }],
        ["d", "diode", -14, 10],
        ["b", "battery", -9, 0, { eps: 5, r: 0.2 }, { r: 3 }],
        ["gn", "ground", -9, -12],
        // two transistors in a row pull the output down only together
        ["s1", "switch", -3, 2],
        ["s2", "switch", -3, -4],
        ["p1", "resistor", 1, -7, { R: 10000 }, { r: 1 }],
        ["p2", "resistor", 5.5, -7, { R: 10000 }, { r: 1 }],
        ["r", "resistor", 9, 7, { R: 220 }, { r: 1 }],
        ["q1", "nmos", 9, 2],
        ["q2", "nmos", 9, -4],
        ["led", "led", 14, 0, {}, { r: 3 }],
        // the same thing, ready made
        ["n", "nand", 20, 1],
        ["l", "probe", 24, 1],
      ],
      [
        ["g.0", "d.0"],
        ["d.1", "b.0"],
        ["g.1", "b.1"],
        ["b.1", "gn.0"],
        ["b.0", "s1.0"],
        ["b.0", "s2.0"],
        ["s1.1", "p1.1"],
        ["s2.1", "p2.1"],
        ["p1.0", "gn.0"],
        ["p2.0", "gn.0"],
        ["b.0", "r.1"],
        ["s1.1", "q1.0"],
        ["s2.1", "q2.0"],
        ["r.0", "q1.1"],
        ["q1.2", "q2.1"],
        ["q2.2", "gn.0"],
        ["q1.1", "led.0"],
        ["led.1", "gn.0"],
        ["s1.1", "#A"],
        ["s2.1", "#B"],
        ["#A", "n.0"],
        ["#B", "n.1"],
        ["n.2", "l.0"],
      ]
    );
    presetNote = {
      title: "A gate made of transistors",
      html: `Every chip here is made of gates, and this is what a gate is made of. The two transistors stand in a row, so they pull the output down only when both are on: that is NAND.
        <ul><li><b>Click the switches.</b> The LED goes out only when both are closed. The ready-made NAND beside it always agrees.</li>
        <li>Water turns the wheel, the wheel charges the battery through a diode, and the battery feeds the gate.</li></ul>
        In the CPU the gates are ready made, because it takes hundreds of them.`,
    };
    return [-8, 8.6, -5.4, 6];
  },
  "CPU made of gates (Fibonacci)": () => {
    gateChips();
    outputChip();
    ramChip(FIBONACCI);
    const [list, wires] = cpuSheet(CPU_MODULES);
    drawing(
      [...list, ["ck", "clock", -26, 29, { f: 20 }]],
      [
        ...wires,
        ["ck.0", "#clk"],
        ...upTo(4, (i) => [`mar.Q${i}`, `ram.A${i}`, [-7 + i]]),
      ]
    );
    presetNote = {
      title: "A CPU made of gates",
      html: `An 8-bit computer on one bus, after the SAP-1 that Ben Eater builds on breadboards. It works out Fibonacci numbers from a 13-instruction program in its RAM.
        <ul><li><b>Double-click any chip</b> to look inside while it runs: registers hold memory cells, those hold gates and a flip-flop.</li>
        <li>Every instruction starts with two steps: the program counter's address goes to the memory, then the byte there goes to the instruction register. The control chip does the rest.</li>
        <li>Slow it down: click the clock and set 2 Hz.</li>
        <li>Its program is in the RAM chip: look inside, click the memory, and edit the bytes.</li></ul>
        The two memories are ready-made parts, as they are on his boards; everything else is gates.`,
    };
    return [-9.5, 12.5, -11.4, 10.4];
  },
  "A computer from one gate (NAND)": () => {
    gateLadder();
    gateChips();
    outputChip();
    ramChip(FIBONACCI);
    fromLadder();
    const [list, wires] = cpuSheet(CPU_MODULES);
    drawing(
      [...list, ["ck", "clock", -26, 29, { f: 20 }]],
      [
        ...wires,
        ["ck.0", "#clk"],
        ...upTo(4, (i) => [`mar.Q${i}`, `ram.A${i}`, [-7 + i]]),
      ]
    );
    const count = (def) =>
        def.name === "NAND"
          ? 1
          : def.comps.reduce(
              (n, c) => n + (c.type === "chip" ? count(c.props.def) : 0),
              0
            ),
      all = ckt.comps.reduce(
        (n, c) => n + (c.type === "chip" ? count(c.props.def) : 0),
        0
      );
    presetNote = {
      title: "A computer from one gate",
      html: `Two transistors make a NAND. NANDs make every other gate, and a loop of them remembers a bit. Bits make registers, and registers and adders make a computer: ${all} NANDs, working out Fibonacci numbers.
        <ul><li><b>Zoom in on any chip</b> and go on zooming: chip, memory cell, flip-flop, latch, NAND, and the transistors.</li>
        <li>Zoom out, and each closes into a chip again.</li>
        <li><b>+ New chip</b>, at the bottom left, starts one of your own.</li></ul>
        The two memories and the drivers that share the bus are ready made. A NAND is worked out from its truth table until you look into it; then its transistors run.`,
    };
    return [-9.5, 12.5, -11.4, 10.4];
  },
  "Computer that runs a hoist": () => {
    gateChips();
    ramChip(HOIST);
    cpuChip();
    const px = 14.5,
      py = 3.4,
      p = addPart("pulley", {
        props: { x: px, y: py, m1: 2, m2: 2.5, l1: 1.2, l2: 3.2 },
      });
    state[`${p.id}:s`] = { q: 1, w: 0 };
    const sx = (px - p.props.R - 0.3) / ckt.u,
      list = [
        ["cpu", "!CPU", -14, 6],
        ["ck", "clock", -26, 12, { f: 400 }],
        ["ram", "!RAM", 14, 15],
        ["scr", "screen", 16, 2],
        ["port", "!Machine port", 14, -12],
        // the port's first bit switches a relay, which turns the motor round
        ["rb", "resistor", 22, -11.5, { R: 1000 }],
        ["q", "npn", 28, -11.5],
        ["g1", "ground", 28, -15.5],
        ["d", "diode", 28, -5.5, {}, { r: 1 }],
        ["rel", "relay", 35, -5],
        ["b1", "battery", 42, 0, { eps: 12 }],
        ["b2", "battery", 42, -10, { eps: 12 }, { r: 2 }],
        [
          "m",
          "motor",
          48,
          -5,
          { K: 0.3, ratio: 12, J: 0.002, R: 8 },
          { link: `${p.id}:s` },
        ],
        ["g2", "ground", 50, -12],
        // falling water keeps both batteries charged
        ["tap", "tap", 66.8, 10, { flow: 6 }],
        ["gen", "turbine", 68, -4, { K: 3, Rt: 0.45, J: 0.05 }, { r: 3 }],
        ["dg", "diode", 56, -16, {}, { r: 2 }],
        // sensors at both ends of the load's way, side by side in the circuit
        ["five", "battery", 34, 17, { eps: 5 }, { r: 2 }],
        ["g3", "ground", 38, 14],
        ["t1", "touch", sx - 2, (py - 1.2) / ckt.u, { reach: 0.8 }],
        ["t2", "touch", sx - 2, (py - 3.2) / ckt.u, { reach: 0.8 }],
        ["pd", "resistor", 28, 12, { R: 10000 }, { r: 1 }],
        ["g4", "ground", 28, 8],
      ],
      wires = [
        ["ck.0", "#clk"],
        ["#clk", "cpu.clk"],
        ["#In", "cpu.In"],
        ...["A0", "A1", "A2", "A3", "RI", "RO", "OI", "TI"].map((s) => [
          "cpu." + s,
          "#" + s,
        ]),
        ...nums("A", 4).map((s) => ["ram." + s, "#" + s]),
        ["ram.write", "#RI"],
        ["ram.read", "#RO"],
        ["ram.clk", "#clk"],
        ["#OI", "scr.write"],
        ["#clk", "scr.clk"],
        ["port.load", "#TI"],
        ["port.clk", "#clk"],
        ["port.Q0", "rb.0"],
        ["rb.1", "q.0"],
        ["q.2", "g1.0"],
        ["q.1", "d.0"],
        ["d.0", "rel.1"],
        ["d.1", "rel.0"],
        ["d.1", "b1.0"],
        ["b1.0", "rel.3"],
        ["b2.1", "rel.4"],
        ["b1.1", "b2.0", [1.5]],
        ["rel.2", "m.0"],
        ["m.1", "g2.0"],
        ["b2.0", "g2.0"],
        ["gen.0", "dg.0"],
        ["dg.1", "b1.0"],
        ["gen.1", "b2.1"],
        ["five.1", "g3.0"],
        ["five.0", "t1.0"],
        ["t1.0", "t2.0", [-1]],
        ["t1.1", "#In", 0.6],
        ["t2.1", "#In", 0.6],
        ["pd.1", "#In"],
        ["pd.0", "g4.0"],
      ],
      lines = upTo(8, (i) => [
        ["cpu.D" + i, pinHeight("!CPU", "D" + i, 6)],
        ["ram.D" + i, pinHeight("!RAM", "D" + i, 15)],
      ]);
    ["X0", "X1", "X2", "Y0", "Y1", "Y2", "dot"].forEach((s, i) =>
      lines[i].push(["scr." + s, pinHeight("screen", s, 2)])
    );
    upTo(4, (i) =>
      lines[i].push(["port.D" + i, pinHeight("!Machine port", "D" + i, -12)])
    );
    busLines(list, wires, -3.5, lines);
    drawing(list, wires);
    presetNote = {
      title: "A computer that runs a hoist",
      html: `The CPU made of gates, now one chip, with memory, a dot screen, two sensors and a machine to control. Its 16-byte program draws dots, watches the sensors, and turns the motor round whenever the load reaches one end.
        <ul><li>The port's first bit switches a transistor, that a relay, and that the motor's 12 V. A water wheel charges the batteries.</li>
        <li><b>Double-click the CPU</b> to look inside, and any chip in there again.</li>
        <li>Grab the load, or change its mass: the program copes, because it only looks at the sensors.</li></ul>`,
    };
    return [-8, 20, -5.4, 6.2];
  },
  "GPU made of gates (rings)": () => {
    gateChips();
    gpuChips();
    drawing(...gpuSheet());
    presetNote = {
      title: "A GPU made of gates",
      html: `After <i>tiny-gpu</i>. Four lanes run one short program, the kernel, in lockstep, each for its own dot of the screen; here it draws rings that run outward.
        <ul><li><b>Dispatcher:</b> hands out the 64 dots four at a time, and counts pictures.</li>
        <li><b>Scheduler and kernel:</b> one instruction a tick, the same for all four lanes.</li>
        <li><b>Lane:</b> an operand selector, adder, 8-bit multiplier and three registers.</li>
        <li><b>Memory controller:</b> writes one dot a tick, so the lanes wait for it: the memory bottleneck real GPUs have.</li></ul>
        <b>Double-click</b> any chip to look inside.`,
    };
    return [-11.5, 12, -14.6, 15.4];
  },
};
