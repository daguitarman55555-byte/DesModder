/*
 * The 16-bit computer: what its machine words mean, a compiler from the robots' language to those
 * words, the letters of its screen, and the solitaire it plays.
 *
 * The instruction set is the Hack machine of Nisan and Schocken ("The Elements of Computing
 * Systems", nand2tetris.org): two registers, A and D, and one instruction a tick. It was chosen
 * because it needs few gates. The wiring (pc16.js) is made of gates that do exactly this.
 *
 *   0vvvvvvvvvvvvvvv   A = v
 *   111acccccc ddd jjj   compute from D and A (or M, the memory at A), store, jump
 *
 * Memory: 0–2047 is RAM, 8192 the keys, 8193 the finger on the glass, 16384 on the screen.
 * Runs in node as well as in the page.
 */
const PC16 = (() => {
  const SCREEN = 16384,
    KEYS = 8192,
    TOUCH = 8193,
    COLS = 24,
    ROWS = 18;
  // ---------------------------------------------------------------- machine words
  const COMP = {
    0: 42,
    1: 63,
    "-1": 58,
    D: 12,
    A: 48,
    "!D": 13,
    "!A": 49,
    "-D": 15,
    "-A": 51,
    "D+1": 31,
    "A+1": 55,
    "D-1": 14,
    "A-1": 50,
    "D+A": 2,
    "D-A": 19,
    "A-D": 7,
    "D&A": 0,
    "D|A": 21,
  };
  for (const k of Object.keys(COMP))
    if (k.includes("A")) COMP[k.replace("A", "M")] = COMP[k] | 64;
  const JUMP = ["", "JGT", "JEQ", "JGE", "JLT", "JNE", "JLE", "JMP"];
  /** lines of assembly, with (labels), into words */
  function assemble(lines) {
    const at = new Map(),
      code = [];
    for (const l of lines)
      if (l[0] === "(") at.set(l.slice(1, -1), code.length);
      else code.push(l);
    return code.map((l) => {
      if (l[0] === "@") {
        const v = l.slice(1),
          n = /^\d+$/.test(v) ? +v : at.get(v);
        if (n === undefined || n > 32767) throw Error("no place called " + v);
        return n;
      }
      const m = /^(?:([AMD]+)=)?([^;]+)(?:;(\w+))?$/.exec(l),
        [, to = "", c, j = ""] = m;
      if (COMP[c] === undefined) throw Error("cannot do " + l);
      return (
        0xe000 |
        (COMP[c] << 6) |
        (to.includes("A") ? 32 : 0) |
        (to.includes("D") ? 16 : 0) |
        (to.includes("M") ? 8 : 0) |
        JUMP.indexOf(j)
      );
    });
  }

  // ---------------------------------------------------------------- the compiler
  class Oops extends Error {
    constructor(line, text) {
      super(text);
      this.line = line;
    }
  }
  const JUMPS = {
      "<": "JLT",
      "<=": "JLE",
      ">": "JGT",
      ">=": "JGE",
      "==": "JEQ",
      "!=": "JNE",
    },
    NOT = {
      JLT: "JGE",
      JGE: "JLT",
      JGT: "JLE",
      JLE: "JGT",
      JEQ: "JNE",
      JNE: "JEQ",
    };
  /**
   * Everything has its fixed place in memory: no stack, so a function cannot call itself. In
   * return a variable is one word away, which on this machine is half the work of any line.
   */
  function compile(tree) {
    const out = [],
      put = (...l) => out.push(...l),
      place = new Map(), // name in its function → address
      lists = new Map(), // name → { at, n }
      fixed = new Map(), // names that never change → number
      defs = new Map(),
      calls = new Map(),
      needs = new Set();
    let next = 0,
      labels = 0,
      fn = "",
      line = 0,
      loops = [];
    const label = (s = "L") => `${s}${labels++}`,
      room = (n) => {
        next += n;
        if (next > 2048)
          throw new Oops(line, "This does not fit in 2048 words of memory.");
        return next - n;
      };
    // ---- what never changes
    const times = new Map(),
      scan = (list, f) => {
        for (const s of list) {
          if (s.t === "set" || s.t === "aug" || s.t === "for") {
            const n = s.name;
            times.set(n, (times.get(n) ?? 0) + (s.t === "set" ? 1 : 2));
          }
          for (const b of [s.body, s.no, ...(s.arms ?? []).map((a) => a.body)])
            if (b) scan(b, f);
        }
      };
    scan(tree);
    const num = (e) => {
      if (e.t === "num") return Math.round(e.v);
      if (e.t === "name") return shadow(e.v) ? undefined : fixed.get(e.v);
      if (e.t === "neg") {
        const a = num(e.a);
        return a === undefined ? a : -a;
      }
      if (e.t !== "bin") return undefined;
      const a = num(e.a),
        b = num(e.b);
      if (a === undefined || b === undefined) return undefined;
      const F = {
        "+": a + b,
        "-": a - b,
        "*": a * b,
        "//": Math.floor(a / b),
        "%": ((a % b) + b) % b,
      };
      return F[e.op];
    };
    // ---- where things are
    const own = new Map(); // function → names of its own
    const shadow = (n) => fn && own.get(fn)?.has(n);
    const addr = (n) => {
      const k = shadow(n) ? `${fn}.${n}` : n;
      if (!place.has(k)) {
        if (!shadow(n) && !times.has(n))
          throw new Oops(line, `I do not know “${n}”.`);
        place.set(k, room(1));
      }
      return place.get(k);
    };
    let depth = 0;
    const temp = () => {
      const k = `${fn}.~${depth++}`;
      if (!place.has(k)) place.set(k, room(1));
      return place.get(k);
    };
    const load = (v) =>
      v === 0 || v === 1 || v === -1
        ? put(`D=${v}`)
        : v < 0
          ? put(`@${-v}`, "D=-A")
          : put(`@${v}`, "D=A");
    /** a thing that is one step away: "D=D+?" and the line that reaches it */
    const near = (e) => {
      const v = num(e);
      if (v !== undefined) return v >= 0 && v < 32768 ? [`@${v}`, "A"] : null;
      if (e.t === "name" && !lists.has(e.v)) return [`@${addr(e.v)}`, "M"];
      return null;
    };
    const store = (a) => put(`@${a}`, "M=D");
    /** the value goes into D */
    function value(e) {
      const v = num(e);
      if (v !== undefined) {
        if (Math.abs(v) > 32767)
          throw new Oops(line, "Numbers go from −32767 to 32767 here.");
        return load(v);
      }
      switch (e.t) {
        case "name":
          if (lists.has(e.v) && !shadow(e.v)) return load(lists.get(e.v).at);
          return put(`@${addr(e.v)}`, "D=M");
        case "neg":
          value(e.a);
          return put("D=-D");
        case "idx":
          reach(e);
          return put("D=M");
        case "call":
          return call(e);
        case "not":
          return truth(e);
        case "bin":
          if (JUMPS[e.op] || e.op === "and" || e.op === "or") return truth(e);
          return sum(e);
        case "str":
          throw new Oops(
            line,
            'Words can only be written: text(x, y, "HELLO", colour).'
          );
        default:
          throw new Oops(line, "This computer cannot do that.");
      }
    }
    function truth(e) {
      const no = label(),
        end = label();
      test(e, no, false);
      put("D=1", `@${end}`, "0;JMP", `(${no})`, "D=0", `(${end})`);
    }
    function sum(e) {
      const { op, a, b } = e;
      if (op === "*") return product(a, b);
      if (op === "//" || op === "%") return divide(op, a, b);
      if (op === "/")
        throw new Oops(line, "This computer has whole numbers only: use //.");
      if (op !== "+" && op !== "-")
        throw new Oops(line, `This computer cannot do ${op}.`);
      const n = near(b),
        one = num(b) === 1;
      if (one || n) {
        value(a);
        return one ? put(`D=D${op}1`) : put(n[0], `D=D${op}${n[1]}`);
      }
      const m = op === "+" && near(a);
      if (m) {
        value(b);
        return put(m[0], `D=D+${m[1]}`);
      }
      const was = depth,
        t = temp();
      value(b);
      store(t);
      value(a);
      put(`@${t}`, `D=D${op}M`);
      depth = was;
    }
    function product(a, b) {
      if (num(a) !== undefined) [a, b] = [b, a];
      const n = num(b);
      if (n > 0 && Number.isInteger(Math.log2(n))) {
        value(a);
        const was = depth,
          t = temp();
        for (let k = n; k > 1; k /= 2) put(`@${t}`, "M=D", "D=D+M");
        depth = was;
        return;
      }
      library("mul", a, b);
    }
    function divide(op, a, b) {
      library(op === "%" ? "mod" : "div", a, b);
    }
    /** a routine that comes with the machine, for two numbers */
    function library(f, a, b) {
      needs.add(f === "mod" ? "div" : f);
      const was = depth,
        t = temp();
      value(a);
      store(t);
      value(b);
      store(special("~b"));
      put(`@${t}`, "D=M");
      store(special("~a"));
      depth = was;
      jumpTo(f === "mod" ? "div" : f);
      if (f === "mod") put(`@${special("~a")}`, "D=M");
    }
    const special = (n) => {
      if (!place.has(n)) place.set(n, room(1));
      return place.get(n);
    };
    function jumpTo(f) {
      const back = label("R");
      put(
        `@${back}`,
        "D=A",
        `@${special("~ret " + f)}`,
        "M=D",
        `@F_${f}`,
        "0;JMP",
        `(${back})`
      );
    }
    /** A points at the thing in a list */
    function reach(e) {
      if (e.a.t !== "name")
        throw new Oops(line, "Lists inside lists do not fit in this computer.");
      const L = !shadow(e.a.v) && lists.get(e.a.v),
        i = num(e.i);
      if (L && i !== undefined) return put(`@${L.at + i}`);
      const base = L
        ? [`@${L.at}`, "A"]
        : e.a.v === "screen"
          ? [`@${SCREEN}`, "A"]
          : [`@${addr(e.a.v)}`, "M"];
      value(e.i);
      put(base[0], `A=D+${base[1]}`);
    }
    /** goes to `to` when the truth of e is `when`, and on otherwise */
    function test(e, to, when) {
      const v = num(e);
      if (v !== undefined) {
        if (!!v === when) put(`@${to}`, "0;JMP");
        return;
      }
      if (e.t === "not") return test(e.a, to, !when);
      if (e.t === "bin" && (e.op === "and" || e.op === "or")) {
        // both have to hold for “and” to be true; one is enough to be false
        if ((e.op === "or") === when) {
          test(e.a, to, when);
          test(e.b, to, when);
        } else {
          const skip = label();
          test(e.a, skip, !when);
          test(e.b, to, when);
          put(`(${skip})`);
        }
        return;
      }
      let j = "JNE";
      if (e.t === "bin" && JUMPS[e.op]) {
        j = JUMPS[e.op];
        if (num(e.b) === 0) value(e.a);
        else sum({ t: "bin", op: "-", a: e.a, b: e.b });
      } else value(e);
      put(`@${to}`, `D;${when ? j : NOT[j]}`);
    }
    function call(e) {
      const f = e.f,
        want = (n) => {
          if (e.a.length !== n)
            throw new Oops(
              line,
              `${f}( ) takes ${n} number${n === 1 ? "" : "s"}.`
            );
        };
      if (f === "key" || f === "touch") {
        want(0);
        return put(`@${f === "key" ? KEYS : TOUCH}`, "D=M");
      }
      if (f === "random") {
        want(1);
        needs.add("rnd").add("mul").add("div");
        jumpTo("rnd");
        const was = depth,
          t = temp();
        store(t);
        value(e.a[0]);
        store(special("~b"));
        put(`@${t}`, "D=M");
        store(special("~a"));
        depth = was;
        jumpTo("div");
        return put(`@${special("~a")}`, "D=M");
      }
      if (f === "stir") {
        // whatever number is at hand makes the next deal another one
        want(1);
        value(e.a[0]);
        return put(`@${special("~seed")}`, "MD=D+M");
      }
      if (f === "text") {
        if (e.a.length !== 4 || e.a[2].t !== "str")
          throw new Oops(line, 'Write it as: text(x, y, "HELLO", colour)');
        const was = depth,
          p = temp(),
          c = num(e.a[3]);
        if (c === undefined)
          throw new Oops(
            line,
            "The colour of a text has to be a fixed number."
          );
        sum({
          t: "bin",
          op: "+",
          a: { t: "bin", op: "*", a: e.a[1], b: { t: "num", v: 32 } },
          b: e.a[0],
        });
        put(`@${SCREEN}`, "D=D+A");
        store(p);
        for (const ch of e.a[2].v) {
          load(glyph(ch) + c);
          put(`@${p}`, "A=M", "M=D", `@${p}`, "M=M+1");
        }
        depth = was;
        return;
      }
      const d = defs.get(f);
      if (!d) throw new Oops(line, `This computer has no “${f}”.`);
      want(d.args.length);
      (calls.get(fn) ?? calls.set(fn, new Set()).get(fn)).add(f);
      const to = d.args.map((a) => special(`${f}.${a}`)),
        busy = (x) =>
          x.t === "call" || [x.a, x.b, x.i].flat().some((y) => y?.t && busy(y)),
        hard = e.a.some(busy);
      if (!hard) e.a.forEach((x, i) => (value(x), store(to[i])));
      else {
        // one of them calls something itself: all are worked out before any is handed over
        const was = depth,
          t = e.a.map(() => temp());
        e.a.forEach((x, i) => (value(x), store(t[i])));
        t.forEach((x, i) => (put(`@${x}`, "D=M"), store(to[i])));
        depth = was;
      }
      jumpTo(f);
    }
    // ---- statements
    const begin = (list) => list.forEach(one);
    function one(s) {
      line = s.line ?? line;
      depth = 0;
      switch (s.t) {
        case "note":
        case "pass":
        case "global":
        case "def":
          return;
        case "set": {
          if (!fn && fixed.has(s.name)) return;
          if (!fn && lists.has(s.name)) {
            if (s.e.t === "list")
              s.e.a.forEach((x, i) => {
                value(x);
                store(lists.get(s.name).at + i);
              });
            return;
          }
          value(s.e);
          return store(addr(s.name));
        }
        case "aug": {
          const n = num(s.e),
            a = addr(s.name);
          if ((s.op === "+" || s.op === "-") && n === 1)
            return put(`@${a}`, `M=M${s.op}1`);
          if (s.op === "+" || s.op === "-") {
            value(s.e);
            return put(`@${a}`, s.op === "+" ? "M=D+M" : "M=M-D");
          }
          value({ t: "bin", op: s.op, a: { t: "name", v: s.name }, b: s.e });
          return store(a);
        }
        case "put": {
          const L = s.a.t === "name" && !shadow(s.a.v) && lists.get(s.a.v),
            i = num(s.i);
          if (L && i !== undefined) {
            value(s.e);
            return store(L.at + i);
          }
          // a value that is one step away needs no second place for the address
          const t = temp();
          reach({ a: s.a, i: s.i });
          put("D=A");
          store(t);
          value(s.e);
          return put(`@${t}`, "A=M", "M=D");
        }
        case "do":
          return value(s.e);
        case "return":
          if (!fn) throw new Oops(line, "“return” belongs in a function.");
          if (s.e) value(s.e);
          return put(`@${special("~ret " + fn)}`, "A=M", "0;JMP");
        case "if": {
          const end = label();
          s.arms.forEach((a, k) => {
            const no = label();
            line = a.line;
            depth = 0;
            test(a.c, no, false);
            begin(a.body);
            if (k < s.arms.length - 1 || s.no) put(`@${end}`, "0;JMP");
            put(`(${no})`);
          });
          if (s.no) begin(s.no);
          return put(`(${end})`);
        }
        case "while": {
          const top = label(),
            end = label(),
            check = label();
          put(`@${check}`, "0;JMP", `(${top})`);
          loops.push([check, end]);
          begin(s.body);
          loops.pop();
          put(`(${check})`);
          line = s.line;
          depth = 0;
          test(s.c, top, true);
          return put(`(${end})`);
        }
        case "for": {
          const v = addr(s.name),
            by = s.c ? num(s.c) : 1;
          if (!by)
            throw new Oops(
              line,
              "The step of range( ) has to be a fixed number."
            );
          const top = label(),
            end = label(),
            more = label(),
            check = label(),
            last =
              num(s.b) === undefined ? special(`${fn}.~to${labels}`) : null;
          value(s.a);
          store(v);
          if (last !== null) {
            value(s.b);
            store(last);
          }
          put(`@${check}`, "0;JMP", `(${top})`);
          loops.push([more, end]);
          begin(s.body);
          loops.pop();
          put(`(${more})`);
          if (by === 1 || by === -1) put(`@${v}`, `M=M${by > 0 ? "+" : "-"}1`);
          else {
            load(by);
            put(`@${v}`, "M=D+M");
          }
          put(`(${check})`);
          if (last !== null) put(`@${last}`, "D=M");
          else load(num(s.b));
          put(`@${v}`, "D=M-D", `@${top}`, `D;${by > 0 ? "JLT" : "JGT"}`);
          return put(`(${end})`);
        }
        case "break":
        case "continue":
          if (!loops.length)
            throw new Oops(line, `“${s.t}” belongs in a loop.`);
          return put(`@${loops.at(-1)[s.t === "break" ? 1 : 0]}`, "0;JMP");
        default:
          throw new Oops(line, "This computer cannot do that.");
      }
    }
    // ---- all together
    for (const s of tree) {
      line = s.line;
      if (s.t === "def") {
        if (defs.has(s.name))
          throw new Oops(s.line, `“${s.name}” is there twice.`);
        defs.set(s.name, s);
        const mine = new Set(s.args),
          far = new Set(),
          look = (l) => {
            for (const x of l) {
              if (x.t === "global") x.names.forEach((n) => far.add(n));
              if (x.t === "set" || x.t === "aug" || x.t === "for")
                mine.add(x.name);
              for (const b of [
                x.body,
                x.no,
                ...(x.arms ?? []).map((a) => a.body),
              ])
                if (b) look(b);
            }
          };
        look(s.body);
        for (const n of far) mine.delete(n);
        own.set(s.name, mine);
      }
    }
    // a name counts as fixed when it is set once, outside every function, to a number
    for (const s of tree) {
      if (s.t !== "set") continue;
      line = s.line;
      if (s.e.t === "list")
        lists.set(s.name, { at: room(s.e.a.length), n: s.e.a.length });
      else if (s.e.t === "call" && s.e.f === "room") {
        const n = num(s.e.a[0]);
        if (!(n > 0)) throw new Oops(line, "room( ) needs a fixed number.");
        lists.set(s.name, { at: room(n), n });
      } else {
        const elsewhere = [...own].some(
            ([f, mine]) => !mine.has(s.name) && setsIn(defs.get(f).body, s.name)
          ),
          top = tree.filter((x) => x.t === "set" && x.name === s.name).length,
          nested = setsIn(
            tree.filter((x) => x.t !== "set" && x.t !== "def"),
            s.name
          );
        const v = top === 1 && !elsewhere && !nested ? num(s.e) : undefined;
        if (v !== undefined) fixed.set(s.name, v);
      }
    }
    function setsIn(l, n) {
      return l.some(
        (x) =>
          ((x.t === "set" || x.t === "aug" || x.t === "for") && x.name === n) ||
          [x.body, x.no, ...(x.arms ?? []).map((a) => a.body)].some(
            (b) => b && setsIn(b, n)
          )
      );
    }
    begin(tree);
    put("(END)", "@END", "0;JMP");
    for (const [name, d] of defs) {
      fn = name;
      put(`(F_${name})`);
      begin(d.body);
      put(`@${special("~ret " + name)}`, "A=M", "0;JMP");
    }
    // no function may end up in itself
    const visit = (f, path) => {
      for (const g of calls.get(f) ?? []) {
        if (path.includes(g))
          throw new Oops(
            defs.get(g).line,
            `“${g}” ends up calling itself. This computer keeps one place for each name, so it cannot.`
          );
        visit(g, [...path, g]);
      }
    };
    for (const f of defs.keys()) visit(f, [f]);
    const A = special("~a"),
      B = special("~b"),
      Q = special("~q"),
      R = special("~k"),
      home = (f) => put(`@${special("~ret " + f)}`, "A=M", "0;JMP");
    if (needs.has("mul")) {
      // adds and doubles, bit by bit, from the lowest: D = A·B in 16 bits
      const top = label(),
        no = label(),
        end = label();
      put("(F_mul)", `@${Q}`, "M=0", `@${R}`, "M=1", `(${top})`);
      put(
        `@${R}`,
        "D=M",
        `@${B}`,
        "D=D&M",
        `@${no}`,
        "D;JEQ",
        `@${A}`,
        "D=M",
        `@${Q}`,
        "M=D+M",
        `(${no})`
      );
      put(
        `@${A}`,
        "D=M",
        "M=D+M",
        `@${R}`,
        "D=M",
        "MD=D+M",
        `@${end}`,
        "D;JEQ"
      );
      // done as soon as no bits of B are left above
      put(
        `@${B}`,
        "D=M-D",
        `@${top}`,
        "D;JGE",
        `@${B}`,
        "D=M",
        `@${top}`,
        "D;JLT",
        `(${end})`
      );
      put(`@${Q}`, "D=M");
      home("mul");
    }
    if (needs.has("div")) {
      // takes away B, doubled as often as it fits; what is left stays in A
      const up = label(),
        go = label(),
        down = label(),
        less = label(),
        end = label();
      const L = special("~s");
      put(
        "(F_div)",
        `@${Q}`,
        "M=0",
        `@${R}`,
        "M=1",
        `@${B}`,
        "D=M",
        `@${L}`,
        "M=D"
      );
      put(
        `(${up})`,
        `@${B}`,
        "D=M",
        "D=D+M",
        `@${go}`,
        "D;JLE",
        `@${A}`,
        "D=M-D",
        `@${go}`,
        "D;JLT"
      );
      put(
        `@${B}`,
        "D=M",
        "M=D+M",
        `@${R}`,
        "D=M",
        "M=D+M",
        `@${up}`,
        "0;JMP",
        `(${go})`
      );
      put(`(${down})`, `@${B}`, "D=M", `@${A}`, "D=M-D", `@${less}`, "D;JLT");
      put(`@${A}`, "M=D", `@${R}`, "D=M", `@${Q}`, "M=D+M", `(${less})`);
      put(`@${L}`, "D=M", `@${B}`, "D=D-M", `@${end}`, "D;JGE");
      // halving is not something this machine can do: it doubles up again from the start
      const h = label(),
        hx = label();
      put(
        `@${special("~h")}`,
        "M=1",
        `@${L}`,
        "D=M",
        `@${special("~t")}`,
        "M=D",
        `(${h})`
      );
      put(
        `@${special("~t")}`,
        "D=M",
        "D=D+M",
        `@${B}`,
        "D=D-M",
        `@${hx}`,
        "D;JGE"
      );
      put(
        `@${special("~t")}`,
        "D=M",
        "M=D+M",
        `@${special("~h")}`,
        "D=M",
        "M=D+M",
        `@${h}`,
        "0;JMP",
        `(${hx})`
      );
      put(
        `@${special("~t")}`,
        "D=M",
        `@${B}`,
        "M=D",
        `@${special("~h")}`,
        "D=M",
        `@${R}`,
        "M=D",
        `@${down}`,
        "0;JMP"
      );
      put(`(${end})`, `@${Q}`, "D=M");
      home("div");
    }
    if (needs.has("rnd")) {
      // Lehmer's rule with a carry left out: x ← 25173 x + 13849 (mod 2¹⁶); the high bits are the good ones
      put(
        "(F_rnd)",
        `@${special("~seed")}`,
        "D=M",
        `@${A}`,
        "M=D",
        "@25173",
        "D=A",
        `@${B}`,
        "M=D"
      );
      jumpTo("mul");
      put("@13849", "D=D+A", `@${special("~seed")}`, "M=D");
      // its high byte, without the sign
      const l = label();
      put(
        "@32512",
        "D=D&A",
        `@${special("~n")}`,
        "M=0",
        `@${special("~t")}`,
        "M=D",
        `(${l})`
      );
      // its seven bits: 7 doublings that carry over into another word
      put(
        `@${special("~n")}`,
        "D=M",
        "M=D+M",
        `@${special("~t")}`,
        "D=M",
        "MD=D+M"
      );
      const no = label();
      put(`@${no}`, "D;JGE", `@${special("~n")}`, "M=M+1", `(${no})`);
      put(
        `@${special("~c")}`,
        "MD=M+1",
        "@7",
        "D=D-A",
        `@${l}`,
        "D;JLT",
        `@${special("~c")}`,
        "M=0",
        `@${special("~n")}`,
        "D=M"
      );
      home("rnd");
    }
    const code = assemble(out);
    if (code.length > 8192)
      throw new Oops(0, `This makes ${code.length} instructions; 8192 fit.`);
    const places = Object.fromEntries(place);
    for (const [k, v] of lists) places[k] = v.at;
    return { code, lines: out, words: next, places };
  }

  /** the same machine without gates, to try programs on */
  function emulator(code) {
    const M = new Int16Array(32768),
      m = { M, A: 0, D: 0, pc: 0, n: 0, wrote: 0 };
    m.run = (steps) => {
      let { A, D, pc } = m;
      for (let k = 0; k < steps; k++) {
        const w = code[pc++];
        if (!(w & 0x8000)) {
          A = w;
          continue;
        }
        const at = A & 32767;
        let x = w & 2048 ? 0 : D,
          y = w & 1024 ? 0 : 0;
        const c = w >> 6;
        x = c & 32 ? 0 : D;
        if (c & 16) x = ~x;
        y = c & 8 ? 0 : w & 4096 ? M[at] : A;
        if (c & 4) y = ~y;
        let o = c & 2 ? x + y : x & y;
        if (c & 1) o = ~o;
        o = (o << 16) >> 16;
        if (w & 8) {
          M[at] = o;
          if (at >= SCREEN) m.wrote++;
        }
        if (w & 32) A = o & 0xffff;
        if (w & 16) D = o;
        if ((w & 4 && o < 0) || (w & 2 && o === 0) || (w & 1 && o > 0)) pc = at;
      }
      Object.assign(m, { A, D, pc });
      m.n += steps;
    };
    return m;
  }

  // ---------------------------------------------------------------- letters
  // the usual 5 × 7 dots, one byte a column, from the space to the tilde
  const LETTERS =
    "0000000000 00005F0000 0007000700 147F147F14 242A7F2A12 2313086462 3649552250 0005030000 001C224100 0041221C00 14083E0814 08083E0808 0050300000 0808080808 0060600000 2010080402 3E5149453E 00427F4000 4261514946 2141454B31 1814127F10 2745454539 3C4A494930 0171090503 3649494936 064949291E 0036360000 0056360000 0814224100 1414141414 0041221408 0201510906 324979413E 7E1111117E 7F49494936 3E41414122 7F4141221C 7F49494941 7F09090901 3E4149497A 7F0808087F 00417F4100 2040413F01 7F08142241 7F40404040 7F020C027F 7F0408107F 3E4141413E 7F09090906 3E4151215E 7F09192946 4649494931 01017F0101 3F4040403F 1F2040201F 3F4038403F 6314081463 0708700807 6151494543 007F414100 0204081020 0041417F00 0402010204 4040404040 0001020400 2054545478 7F48444438 3844444420 384444487F 3854545418 087E090102 0C5252523E 7F08040478 00447D4000 2040443D00 7F10284400 00417F4000 7C04180478 7C08040478 3844444438 7C14141408 081414187C 7C08040408 4854545420 043F444020 3C4040207C 1C2040201C 3C4030403C 4428102844 0C5050503C 4464544C44 0008364100 00007F0000 0041360800 1008081008";
  /** what this screen adds: suits, a ten in one place, the back of a card, corners */
  const MORE = {
    1: "00 36 7F 7F 3E 1C 08 00", // heart
    2: "00 08 1C 3E 7F 3E 1C 08", // diamond
    3: "00 1C 1C 6B 7F 6B 08 1C", // club
    4: "00 08 1C 3E 7F 7F 2A 08", // spade
    5: "00 4C 52 52 52 52 4C 00", // 10
    6: "55 AA 55 AA 55 AA 55 AA", // a card's back
    7: "00 08 1C 3E 7F 1C 1C 00", // arrow
    8: "FF FF FF FF FF FF FF FF",
    9: "00 00 3C 24 24 3C 00 00", // an empty place
  };
  const FONT = new Array(1024).fill(0);
  LETTERS.split(" ").forEach((s, i) => {
    for (let c = 0; c < 5; c++) {
      const b = parseInt(s.slice(2 * c, 2 * c + 2), 16);
      // bit 0 is the dot on the left
      for (let r = 0; r < 7; r++)
        if ((b >> r) & 1) FONT[(32 + i) * 8 + r] |= 2 << c;
    }
  });
  for (const [k, s] of Object.entries(MORE))
    s.split(" ").forEach(
      (x, r) =>
        (FONT[k * 8 + r] = [
          ...parseInt(x, 16).toString(2).padStart(8, "0"),
        ].reduce((a, b, i) => a | (b << i), 0))
    );
  const SIGNS = "♥♦♣♠";
  const glyph = (ch) => {
    const i = SIGNS.indexOf(ch);
    return i >= 0 ? i + 1 : ch.charCodeAt(0) & 127;
  };

  // ---------------------------------------------------------------- the game
  const SOLITAIRE = `# Solitaire (Klondike), for the 16-bit computer
# arrows move, OK takes and lays down, D deals; or tap a card

# colours: what is written + 8 times the ground; 1 red, 2 green, 4 blue
BLACK = 128 * (0 + 8 * 7)
RED = 128 * (1 + 8 * 7)
BACK = 128 * (7 + 8 * 4)
TABLE = 128 * (0 + 8 * 2)
WORDS = 128 * (7 + 8 * 2)
AIM = 128 * 8 * 4      # taken from white, it leaves yellow
HELD = 128 * 8 * 1     # taken from white, it leaves cyan
BLANK = 32
HIDDEN = 6
EMPTY = 9

letter = [65, 50, 51, 52, 53, 54, 55, 56, 57, 5, 74, 81, 75]
row = room(18)         # where each line of the screen starts
seen = room(576)       # what the screen shows already
rank = room(52)
suit = room(52)
card = room(140)       # seven heaps of up to 20
start = room(7)
size = room(7)         # cards in a heap
under = room(7)        # how many of them lie face down
deck = room(52)
home = room(4)         # how far each suit has come
left = 0               # cards in stock and waste together
up = 0                 # how many of them are turned over
cx = 0                 # the hand: which heap, and which card
cy = 0
top = 0                # 1 on the upper row
fx = 0                 # where the cards in the hand come from
fy = 0
ftop = 0
hold = 0

def cell(at, word):
    if seen[at] != word:
        seen[at] = word
        screen[at] = word

def face(at, c, tint):
    ink = BLACK
    if suit[c] < 2:
        ink = RED
    ink -= tint
    cell(at, letter[rank[c]] + ink)
    cell(at + 1, suit[c] + 1 + ink)

def two(at, a, b):
    cell(at, a)
    cell(at + 1, b)

def heap(x):
    n = size[x]
    d = under[x]
    at = row[3] + 2 + 3 * x
    if n == 0:
        tint = 0
        if top == 0 and cx == x:
            tint = AIM - 128 * 8 * 5
        two(at, EMPTY + WORDS, EMPTY + WORDS)
        if tint != 0:
            two(at, EMPTY + BLACK - AIM, EMPTY + BLACK - AIM)
        at += 32
        lines = 1
    else:
        lines = n - d
        if d > 0:
            two(at, HIDDEN + BACK, 48 + d + BACK)
            at += 32
            lines += 1
        for i in range(d, n):
            tint = 0
            if hold and ftop == 0 and fx == x and i >= fy:
                tint = HELD
            if top == 0 and cx == x and cy == i:
                tint = AIM
            face(at, card[start[x] + i], tint)
            at += 32
        if lines < 13:
            # the last card can be seen whole
            two(at, BLANK + BLACK - tint, BLANK + BLACK - tint)
            at += 32
            lines += 1
    for i in range(lines, 14):
        two(at, BLANK + TABLE, BLANK + TABLE)
        at += 32

def upper():
    at = row[0] + 2
    for x in range(7):
        tint = 0
        if hold and ftop and fx == x:
            tint = HELD
        if top and cx == x:
            tint = AIM
        c = 0 - 1
        if x == 1 and up > 0:
            c = deck[up - 1]
        if x > 2:
            if home[x - 3] > 0:
                c = 13 * (x - 3) + home[x - 3] - 1
        if c >= 0:
            face(at, c, tint)
            two(at + 32, BLANK + BLACK - tint, BLANK + BLACK - tint)
        elif x == 0 and left > up:
            if tint:
                two(at, HIDDEN + BLACK - AIM, HIDDEN + BLACK - AIM)
                two(at + 32, HIDDEN + BLACK - AIM, HIDDEN + BLACK - AIM)
            else:
                two(at, HIDDEN + BACK, HIDDEN + BACK)
                two(at + 32, HIDDEN + BACK, HIDDEN + BACK)
        else:
            ink = WORDS
            if tint:
                ink = BLACK - AIM
            sign = EMPTY
            if x > 2:
                sign = x - 2
            if x == 2:
                sign = BLANK
            two(at, sign + ink, BLANK + ink)
            two(at + 32, BLANK + ink, BLANK + ink)
        at += 3

def all():
    upper()
    for i in range(7):
        heap(i)

def deal():
    global left, up, hold, cx, cy, top
    for i in range(52):
        deck[i] = i
    for i in range(51, 0, -1):
        j = random(i + 1)
        c = deck[i]
        deck[i] = deck[j]
        deck[j] = c
    k = 0
    for x in range(7):
        size[x] = x + 1
        under[x] = x
        for i in range(x + 1):
            card[start[x] + i] = deck[k]
            k += 1
    left = 24
    for i in range(24):
        deck[i] = deck[i + 28]
    up = 0
    hold = 0
    for i in range(4):
        home[i] = 0
    top = 0
    cx = 0
    cy = 0

# the card the hand holds: the first of them
def taken():
    if ftop:
        if fx == 1:
            return deck[up - 1]
        return 13 * (fx - 3) + home[fx - 3] - 1
    return card[start[fx] + fy]

# the cards in the hand leave where they were
def leave():
    global left, up
    if ftop:
        if fx == 1:
            for i in range(up, left):
                deck[i - 1] = deck[i]
            left -= 1
            up -= 1
        else:
            home[fx - 3] -= 1
        return
    size[fx] = fy
    if fy > 0 and under[fx] == fy:
        under[fx] = fy - 1

# lays them on heap x, if the rules let it
def lay(x):
    c = taken()
    n = size[x]
    if n == 0:
        if rank[c] != 12:
            return 0
    else:
        u = card[start[x] + n - 1]
        if rank[u] != rank[c] + 1:
            return 0
        if (suit[u] < 2) == (suit[c] < 2):
            return 0
    if ftop:
        card[start[x] + n] = c
        n += 1
    else:
        for i in range(fy, size[fx]):
            card[start[x] + n] = card[start[fx] + i]
            n += 1
    size[x] = n
    leave()
    return 1

# sends the card home, if it is the next of its suit
def send():
    if ftop == 0 and fy < size[fx] - 1:
        return 0
    c = taken()
    s = suit[c]
    if home[s] != rank[c]:
        return 0
    leave()
    home[s] = rank[c] + 1
    return 1

def act():
    global hold, up, fx, fy, ftop, cy, top
    if hold == 0:
        if top:
            if cx == 0:
                # the next card of the stock, or all over again
                if up < left:
                    up += 1
                else:
                    up = 0
                return
            if cx == 2 or (cx == 1 and up == 0):
                return
            if cx > 2:
                if home[cx - 3] == 0:
                    return
        elif size[cx] == 0:
            return
        hold = 1
        fx = cx
        fy = cy
        ftop = top
        return
    hold = 0
    if top == ftop and cx == fx:
        # the same place twice: home with it
        send()
    elif top:
        if cx > 2:
            send()
    else:
        lay(cx)
    if top == 0:
        cy = size[cx] - 1

def move(k):
    global cx, cy, top
    if k == 1:
        cx -= 1
    if k == 2:
        cx += 1
    if cx < 0:
        cx = 6
    if cx > 6:
        cx = 0
    if k == 3:
        if top == 0:
            cy -= 1
            if hold or cy < under[cx]:
                top = 1
    elif k == 4 and top:
        top = 0
        cy = under[cx]
        return
    elif k == 4:
        cy += 1
    if top == 0:
        if k < 3 or cy >= size[cx] or hold:
            cy = size[cx] - 1
        if cy < 0:
            cy = 0

# a finger on the glass, on place t, counted from 1
def tap(t):
    global cx, cy, top
    t -= 1
    y = t // 32
    x = (t % 32 - 2) // 3
    if x < 0 or x > 6 or t % 32 < 2:
        return
    if y < 2:
        top = 1
        cx = x
        act()
        return
    if y < 3 or y > 16:
        return
    top = 0
    cx = x
    d = under[x]
    cy = y - 3 + d
    if d > 0:
        cy -= 1
    if cy < d:
        cy = d
    if cy >= size[x]:
        cy = size[x] - 1
    if cy < 0:
        cy = 0
    act()

def clean():
    for y in range(18):
        at = row[y]
        for x in range(24):
            cell(at, BLANK + TABLE)
            at += 1

for i in range(18):
    row[i] = 32 * i
clean()
for i in range(7):
    start[i] = 20 * i
i = 0
for s in range(4):
    for r in range(13):
        rank[i] = r
        suit[i] = s
        i += 1
text(7, 7, "SOLITAIRE", WORDS)
text(6, 10, "♥ ♠ ♦ ♣  OK", WORDS)
k = 0
while k == 0:
    k = key() + touch()
    stir(1)
text(7, 7, "         ", TABLE)
text(6, 10, "           ", TABLE)
while True:
    deal()
    text(2, 17, "                      ", WORDS)
    all()
    won = 0
    while True:
        while key() or touch():
            pass
        k = 0
        t = 0
        while k == 0 and t == 0:
            k = key()
            t = touch()
            stir(1)
        if k == 6:
            break
        if won:
            continue
        was = cx
        if t:
            tap(t)
        elif k == 5:
            act()
        else:
            move(k)
        if t or k == 5:
            all()
        else:
            upper()
            heap(was)
            heap(cx)
        if home[0] + home[1] + home[2] + home[3] == 52:
            text(2, 17, "ALL HOME!  D FOR MORE", WORDS)
            won = 1
`;
  return {
    compile,
    assemble,
    emulator,
    FONT,
    glyph,
    SOLITAIRE,
    SCREEN,
    KEYS,
    TOUCH,
    COLS,
    ROWS,
    Oops,
  };
})();
if (typeof module !== "undefined") module.exports = PC16;
