/*
 * The robots' language, and the processor that runs it.
 *
 * The text is a small part of Python: numbers, lists, if, while, for, functions. Blocks are
 * another way to draw the same program: both are views of one tree (parse and print below).
 *
 * The program is compiled to real RISC-V machine code (32-bit base and double-precision
 * instructions), and the chip runs those words from its own 256 KB of memory, one at a
 * time. Sensors, motors and the maths library are reached through `ecall`, as a program
 * reaches its system on a real one.
 *
 * Runs in the page and in node.
 */
const RobotLang = (() => {
  class Oops extends Error {
    constructor(line, text) {
      super(text);
      this.line = line;
    }
  }

  // ---------------------------------------------------------------- reading
  const WORDS = new Set(
    "and or not if elif else while for in range def return break continue pass global True False".split(
      " "
    )
  );
  /** signs of other languages, and what to write here */
  const FOREIGN = {
    "&&": "For “both”, write the word: and",
    "||": "For “one or the other”, write the word: or",
    "!": "For “not”, write the word: not. For “is not equal to”: !=",
    ";": "Put each thing on a line of its own, without “;”.",
    "{": "No curly brackets here: end the line above with a colon “:” and push in what belongs inside by four spaces.",
    "}": "No curly brackets here: what belongs inside is pushed in by four spaces.",
    '"': 'The words in quotes do not end: put a “"” after them.',
    "'": "The words in quotes do not end: put a “'” after them.",
    "×": "To multiply, write: *",
    "·": "To multiply, write: *",
    "÷": "To divide, write: /",
    "^": "For “to the power”, write: **",
    "≤": "Write it as: <=",
    "≥": "Write it as: >=",
    "≠": "Write it as: !=",
  };
  function tokens(text, line) {
    text = text.replace(/−/g, "-"); // the minus of a text editor
    const out = [],
      re =
        /\s*(?:(#.*)|(\d+\.?\d*(?:[eE][+-]?\d+)?|\.\d+)|([A-Za-z_]\w*)|("[^"]*"|'[^']*'|“[^”]*”)|(\*\*|\/\/|[<>=!]=|[-+*/%]=|[-+*/%<>=()[\],:.]))/y;
    let i = 0;
    while (i < text.length) {
      if (!text.slice(i).trim()) break;
      re.lastIndex = i;
      const m = re.exec(text);
      if (!m) {
        const rest = text.slice(i).trim(),
          two = rest.slice(0, 2);
        throw new Oops(
          line,
          FOREIGN[two] ?? FOREIGN[rest[0]] ?? `I cannot read “${rest[0]}” here.`
        );
      }
      i = re.lastIndex;
      if (m[1] !== undefined) {
        out.note = m[1].slice(1).trim();
        break;
      }
      out.push(
        m[2] !== undefined
          ? { k: "num", v: +m[2], s: m[2] }
          : m[3] !== undefined
            ? { k: WORDS.has(m[3]) ? m[3] : "name", v: m[3] }
            : m[4] !== undefined
              ? { k: "str", v: m[4].slice(1, -1) }
              : { k: m[5], v: m[5] }
      );
    }
    return out;
  }
  const PREC = {
    or: 1,
    and: 2,
    "==": 4,
    "!=": 4,
    "<": 4,
    "<=": 4,
    ">": 4,
    ">=": 4,
    "+": 5,
    "-": 5,
    "*": 6,
    "/": 6,
    "//": 6,
    "%": 6,
    "**": 8,
  };
  class Reader {
    constructor(toks, line) {
      this.t = toks;
      this.i = 0;
      this.line = line;
    }
    get k() {
      return this.t[this.i]?.k;
    }
    take(k) {
      if (this.k === k) return this.t[this.i++];
      return null;
    }
    need(k, what = `“${k}”`) {
      const x = this.take(k);
      if (!x && k === ":" && this.k === "=")
        throw new Oops(
          this.line,
          "To ask whether two things are the same, write two of them: “==”."
        );
      if (!x)
        throw new Oops(
          this.line,
          this.t[this.i]
            ? `I expected ${what} but found “${this.t[this.i].v}”.`
            : `Something is missing at the end: I expected ${what}.`
        );
      return x;
    }
    end() {
      if (this.i >= this.t.length) return;
      const [was, now] = [this.t[this.i - 1], this.t[this.i]];
      throw new Oops(
        this.line,
        was?.k === "num" && now.k === "name"
          ? `To multiply, write a “*” between them: ${was.s} * ${now.v}`
          : now.k === ","
            ? "Do one thing on each line: I did not expect a comma here."
            : `I did not expect “${now.s ?? now.v}” here.`
      );
    }
    expr(p = 0) {
      let a;
      if (p <= 3 && this.take("not")) a = { t: "not", a: this.expr(3) };
      else if (this.take("-")) {
        const b = this.expr(7);
        a =
          b.t === "num" && !b.word
            ? { t: "num", v: -b.v, s: "-" + (b.s ?? b.v) }
            : { t: "neg", a: b };
      } else if (this.take("+")) a = this.expr(7);
      else a = this.atom();
      for (;;) {
        const op = this.k,
          q = PREC[op];
        if (!q || q < p) return a;
        this.i++;
        // comparisons do not chain; ** groups from the right
        const b = this.expr(op === "**" ? q - 1 : q + 1);
        a = { t: "bin", op, a, b };
        if (q === 4 && PREC[this.k] === 4)
          throw new Oops(
            this.line,
            "Compare two things at a time, and join them with “and”."
          );
      }
    }
    atom() {
      const x = this.t[this.i];
      if (!x)
        throw new Oops(
          this.line,
          "Something is missing at the end of this line."
        );
      this.i++;
      let e;
      if (x.k === "num") e = { t: "num", v: x.v, s: x.s };
      else if (x.k === "True") e = { t: "num", v: 1, word: "True" };
      else if (x.k === "False") e = { t: "num", v: 0, word: "False" };
      else if (x.k === "str") e = { t: "str", v: x.v };
      else if (x.k === "(") {
        e = this.expr();
        this.need(")");
      } else if (x.k === "[") {
        e = { t: "list", a: this.list("]") };
      } else if (x.k === "name" || x.k === "range") {
        if (this.take("(")) e = { t: "call", f: x.v, a: this.list(")") };
        else e = { t: "name", v: x.v };
      } else
        throw new Oops(
          this.line,
          `I expected a number, a name or a bracket, but found “${x.v}”.`
        );
      for (;;) {
        if (this.take("[")) {
          e = { t: "idx", a: e, i: this.expr() };
          this.need("]");
        } else if (this.take(".")) {
          const f = this.need("name", "append");
          if (f.v !== "append")
            throw new Oops(
              this.line,
              f.v === "sleep"
                ? "To let time pass, write: wait(1)"
                : `Lists have .append( ), not .${f.v}.`
            );
          this.need("(");
          e = { t: "call", f: "append", a: [e, ...this.list(")")], dot: true };
        } else return e;
      }
    }
    list(close) {
      const out = [];
      while (!this.take(close)) {
        out.push(this.expr());
        if (!this.take(",")) {
          this.need(close);
          break;
        }
      }
      return out;
    }
  }
  /** a line that is a value and nothing else: what was probably meant */
  function idle(e, R) {
    if (e.t === "bin" && e.op === "==" && e.a.t === "name")
      return `To give ${e.a.v} a value, write one “=”: ${show(e.a)} = ${show(e.b)}`;
    const next = R.t[R.i];
    if (e.t === "name" && next)
      return next.k === ","
        ? `Give one name its value on each line: ${e.v} = 0`
        : ["num", "str", "name", "True", "False"].includes(next.k)
          ? `What it works with goes in brackets: ${e.v}(${next.k === "str" ? `"${next.v}"` : (next.s ?? next.v)})`
          : `I did not expect “${next.v}” here.`;
    if (e.t === "name")
      return `“${e.v}” alone does nothing. To do it, write brackets: ${e.v}( ). To give it a value: ${e.v} = 0`;
    return "This line works something out and then does nothing with it.";
  }
  /** how other languages begin a line */
  function strange(t, line) {
    const [a, b, c] = t,
      no = (text) => {
        throw new Oops(line, text);
      };
    if (a?.k === "else" && b?.k === "if")
      no("Write “else if” as one word: elif");
    if (b?.k === "+" && c?.k === "+" && t.length === 3)
      no(`To add one, write: ${a.v} += 1`);
    if (b?.k === "-" && c?.k === "-" && t.length === 3)
      no(`To take one away, write: ${a.v} -= 1`);
    if (a?.k !== "name" || !b || b.k === "=" || b.k === "(") return;
    if (a.v === "import" || a.v === "from")
      no("Nothing has to be imported: take this line out.");
    if (["elseif", "elsif"].includes(a.v)) no("Write it as: elif");
    if (["repeat", "loop", "forever"].includes(a.v))
      no(
        a.v === "forever" || b.k === ":"
          ? "To go on for ever, write: while True:"
          : `To repeat, write: for i in range(${b.k === "num" ? b.s : 10}):`
      );
    if (["function", "func", "void"].includes(a.v) && b.k === "name")
      no(`To make something of your own to do, write: def ${b.v}():`);
    if (
      ["var", "let", "const", "int", "float", "double", "bool", "set"].includes(
        a.v
      ) &&
      b.k === "name"
    )
      no(`Only the name and its value: ${b.v} = 0`);
  }
  /** text → a list of statements; every one knows its line, counted from 1 */
  function parse(text) {
    const rows = [];
    let gap = false;
    text
      .replace(/\t/g, "    ")
      .split(/\r?\n/)
      .forEach((s, i) => {
        if (!s.trim()) return void (gap = rows.length > 0);
        rows.push({ in: s.search(/\S/), s: s.trim(), line: i + 1, gap });
        gap = false;
      });
    let at = 0;
    const block = (depth) => {
      const out = [];
      while (at < rows.length) {
        const r = rows[at];
        if (r.s[0] === "#") {
          // a note belongs where the next real line stands
          let n = at;
          while (rows[n]?.s[0] === "#") n++;
          if (rows[n] && rows[n].in < depth) return out;
          at++;
          out.push({
            t: "note",
            text: r.s.slice(1).trim(),
            line: r.line,
            gap: r.gap,
          });
          continue;
        }
        if (r.in < depth) return out;
        if (r.in > depth)
          throw new Oops(
            r.line,
            "This line is pushed in further than the one above."
          );
        at++;
        out.push(one(r, out));
      }
      return out;
    };
    const body = (r, R) => {
      R.need(":", "a colon “:”");
      if (R.i < R.t.length) {
        const s = simple(R, r);
        R.end();
        return [s];
      }
      let n = at;
      while (rows[n]?.s[0] === "#") n++;
      const next = rows[n];
      if (!next || next.in <= r.in)
        throw new Oops(
          r.line,
          "What belongs inside goes on the next line, pushed in by four spaces."
        );
      return block(next.in);
    };
    const simple = (R, r) => {
      const line = r.line;
      if (R.take("pass")) return { t: "pass", line };
      if (R.take("break")) return { t: "break", line };
      if (R.take("continue")) return { t: "continue", line };
      if (R.take("return"))
        return { t: "return", e: R.i < R.t.length ? R.expr() : null, line };
      if (R.take("global")) {
        const names = [R.need("name", "a name").v];
        while (R.take(",")) names.push(R.need("name", "a name").v);
        return { t: "global", names, line };
      }
      const e = R.expr();
      const op = ["=", "+=", "-=", "*=", "/=", "%="].find((o) => R.k === o);
      if (op) {
        R.i++;
        const v = R.expr();
        if (e.t === "name")
          return op === "="
            ? { t: "set", name: e.v, e: v, line }
            : { t: "aug", name: e.v, op: op[0], e: v, line };
        if (e.t === "idx")
          return {
            t: "put",
            a: e.a,
            i: e.i,
            e: op === "=" ? v : { t: "bin", op: op[0], a: e, b: v },
            line,
          };
        throw new Oops(line, "Only a name can stand left of “=”.");
      }
      if (e.t !== "call") throw new Oops(line, idle(e, R));
      return { t: "do", e, line };
    };
    const one = (r, before) => {
      const toks = tokens(r.s, r.line),
        R = new Reader(toks, r.line),
        line = r.line,
        // notes may stand between an if and its else: they end what is above them
        above = (word) => {
          const notes = [];
          while (before.at(-1)?.t === "note") notes.unshift(before.pop());
          const p = before.at(-1);
          if (p?.t !== "if" || p.no)
            throw new Oops(line, `“${word}” needs an “if” above it.`);
          p.arms.at(-1).body.push(...notes);
          return p;
        };
      strange(toks, line);
      let s;
      if (R.take("if"))
        s = {
          t: "if",
          arms: [{ c: R.expr(), body: body(r, R), line, side: toks.note }],
          line,
        };
      else if (R.take("elif")) {
        const p = above("elif");
        p.arms.push({ c: R.expr(), body: body(r, R), line, side: toks.note });
        before.pop();
        return p;
      } else if (R.take("else")) {
        const p = above("else");
        p.no = body(r, R);
        p.noLine = line;
        p.noSide = toks.note;
        before.pop();
        return p;
      } else if (R.take("while"))
        s = { t: "while", c: R.expr(), body: body(r, R), line };
      else if (R.take("for")) {
        const name = R.need("name", "a name").v;
        R.need("in", "“in”");
        const e = R.expr();
        if (e.t !== "call" || e.f !== "range" || !e.a.length || e.a.length > 3)
          throw new Oops(line, "Write it as: for i in range(10):");
        const [a, b, c] = e.a.length === 1 ? [{ t: "num", v: 0 }, e.a[0]] : e.a;
        s = { t: "for", name, a, b, c: c ?? null, body: body(r, R), line };
      } else if (R.take("def")) {
        const name = R.need("name", "a name").v,
          args = [];
        R.need("(");
        while (!R.take(")")) {
          const a = R.need("name", "a name").v;
          if (args.includes(a))
            throw new Oops(line, `Two values of ${name} are both called ${a}.`);
          args.push(a);
          if (!R.take(",")) {
            R.need(")");
            break;
          }
        }
        s = { t: "def", name, args, body: body(r, R), line };
      } else s = simple(R, r);
      R.end();
      if (toks.note && s.t !== "if") s.side = toks.note;
      if (r.gap) s.gap = true;
      return s;
    };
    const first = rows.find((r) => r.s[0] !== "#");
    const tree = block(first?.in ?? 0);
    if (at < rows.length)
      throw new Oops(
        rows[at].line,
        "This line starts further left than the first one."
      );
    return tree;
  }

  // ---------------------------------------------------------------- writing
  const show = (e, p = 0) => {
    const wrap = (s, q) => (q < p ? `(${s})` : s);
    switch (e.t) {
      case "num":
        // −3 inside a power needs its brackets: -3 ** 2 is −9
        return e.word ?? wrap(e.s ?? String(e.v), e.v < 0 ? 7 : 9);
      case "str":
        return e.v.includes('"') ? `'${e.v}'` : `"${e.v}"`;
      case "name":
        return e.v;
      case "not":
        return wrap(`not ${show(e.a, 3)}`, 3);
      case "neg":
        return wrap(`-${show(e.a, 7)}`, 7);
      case "bin": {
        const q = PREC[e.op];
        return wrap(
          e.op === "**"
            ? `${show(e.a, q + 1)} ** ${show(e.b, q - 1)}`
            : `${show(e.a, q === 4 ? 5 : q)} ${e.op} ${show(e.b, q + 1)}`,
          q
        );
      }
      case "call":
        return e.dot
          ? `${show(e.a[0], 9)}.append(${show(e.a[1])})`
          : `${e.f}(${e.a.map((x) => show(x)).join(", ")})`;
      case "list":
        return `[${e.a.map((x) => show(x)).join(", ")}]`;
      case "idx":
        return `${show(e.a, 9)}[${show(e.i)}]`;
      case "hole":
        return "0";
    }
  };
  function print(tree, pad = "") {
    const out = [],
      deep = pad + "    ",
      inner = (b) =>
        out.push(
          print(b.some((s) => s.t !== "note") ? b : [...b, { t: "pass" }], deep)
        ),
      // a note at the end of a line stays there
      side = (t) => (t ? `  # ${t}` : ""),
      air = () => out.length && out.at(-1) !== "" && out.push("");
    tree.forEach((s, i) => {
      if (s.gap) air();
      switch (s.t) {
        case "note":
          out.push(`${pad}# ${s.text}`);
          break;
        case "set":
          out.push(`${pad}${s.name} = ${show(s.e)}`);
          break;
        case "aug":
          out.push(`${pad}${s.name} ${s.op}= ${show(s.e)}`);
          break;
        case "put":
          out.push(`${pad}${show(s.a, 9)}[${show(s.i)}] = ${show(s.e)}`);
          break;
        case "do":
          out.push(pad + show(s.e));
          break;
        case "return":
          out.push(`${pad}return${s.e ? " " + show(s.e) : ""}`);
          break;
        case "global":
          out.push(`${pad}global ${s.names.join(", ")}`);
          break;
        case "if":
          s.arms.forEach((a, k) => {
            out.push(`${pad}${k ? "elif" : "if"} ${show(a.c)}:${side(a.side)}`);
            inner(a.body);
          });
          if (s.no) {
            out.push(`${pad}else:${side(s.noSide)}`);
            inner(s.no);
          }
          break;
        case "while":
          out.push(`${pad}while ${show(s.c)}:${side(s.side)}`);
          inner(s.body);
          break;
        case "for": {
          const zero = s.a.t === "num" && s.a.v === 0 && !s.c;
          out.push(
            `${pad}for ${s.name} in range(${zero ? "" : show(s.a) + ", "}${show(s.b)}${s.c ? ", " + show(s.c) : ""}):${side(s.side)}`
          );
          inner(s.body);
          break;
        }
        case "def":
          if (i && !pad && tree[i - 1].t !== "note") air();
          out.push(`${pad}def ${s.name}(${s.args.join(", ")}):${side(s.side)}`);
          inner(s.body);
          if (!pad && tree[i + 1] && tree[i + 1].t !== "def") air();
          break;
        default:
          out.push(pad + s.t);
      }
      if (s.side && !s.body) out.push(out.pop() + side(s.side));
    });
    return out.join("\n");
  }

  // ---------------------------------------------------------------- machine code
  const MEM = 1 << 18,
    DATA = 0x10000; // code below, numbers and variables here, then lists; the stack comes down from the top
  const enc = {
    R: (f7, b, a, f3, d, op) =>
      ((f7 << 25) | (b << 20) | (a << 15) | (f3 << 12) | (d << 7) | op) >>> 0,
    I: (imm, a, f3, d, op) =>
      (((imm & 0xfff) << 20) | (a << 15) | (f3 << 12) | (d << 7) | op) >>> 0,
    S: (imm, b, a, f3, op) =>
      ((((imm >> 5) & 0x7f) << 25) |
        (b << 20) |
        (a << 15) |
        (f3 << 12) |
        ((imm & 31) << 7) |
        op) >>>
      0,
    B: (imm, b, a, f3) =>
      ((((imm >> 12) & 1) << 31) |
        (((imm >> 5) & 0x3f) << 25) |
        (b << 20) |
        (a << 15) |
        (f3 << 12) |
        (((imm >> 1) & 15) << 8) |
        (((imm >> 11) & 1) << 7) |
        0x63) >>>
      0,
    U: (imm, d, op) => ((imm & 0xfffff000) | (d << 7) | op) >>> 0,
    J: (imm, d) =>
      ((((imm >> 20) & 1) << 31) |
        (((imm >> 1) & 0x3ff) << 21) |
        (((imm >> 11) & 1) << 20) |
        (((imm >> 12) & 0xff) << 12) |
        (d << 7) |
        0x6f) >>>
      0,
  };
  const RA = 1,
    SP = 2,
    GP = 3,
    T0 = 5,
    A0 = 10,
    A7 = 17,
    FA = 10;
  // where the parts of a sum wait: registers a call may overwrite
  const TMP = [0, 1, 2, 3, 4, 5, 6, 7, 28, 29, 30, 31];
  /** maths the chip has in its library; f(args) */
  const rad = Math.PI / 180;
  const MATHS = {
    sin: [1, (x) => Math.sin(x * rad)],
    cos: [1, (x) => Math.cos(x * rad)],
    tan: [1, (x) => Math.tan(x * rad)],
    asin: [1, (x) => Math.asin(Math.max(-1, Math.min(1, x))) / rad],
    acos: [1, (x) => Math.acos(Math.max(-1, Math.min(1, x))) / rad],
    atan2: [2, (y, x) => Math.atan2(y, x) / rad],
    exp: [1, Math.exp],
    log: [1, Math.log],
    round: [
      1,
      (x) =>
        2 * Math.round(x / 2) === x
          ? x
          : Math.abs(x % 1) === 0.5
            ? 2 * Math.round(x / 2)
            : Math.round(x),
    ],
    pow: [2, Math.pow],
    // what sums need and nobody calls by name; as Python works them out
    _trunc: [1, Math.trunc],
    _div: [
      2,
      (a, b) => {
        const m = a % b,
          q = (a - m) / b;
        return Math.round(m && m < 0 !== b < 0 ? q - 1 : q);
      },
    ],
    _mod: [
      2,
      (a, b) => {
        const m = a % b;
        return m && m < 0 !== b < 0 ? m + b : m;
      },
    ],
    _round: [
      2,
      (x, n) => {
        n = Math.max(0, Math.min(15, Math.round(n)));
        const t = x * 10 ** n;
        // a tie goes to the even one, as in Python
        return Math.abs(t % 1) === 0.5 && t / 10 ** n === x
          ? (2 * Math.round(t / 2)) / 10 ** n
          : +x.toFixed(n);
      },
    ],
  };
  /** what cannot be worked out, said plainly; else nothing */
  const cannot = (name, x, y, r) => {
    if (r === r && Math.abs(r) !== Infinity) return null;
    if (x !== x || y !== y || Math.abs(x) === Infinity) return null;
    if (name === "log")
      return `log( ) only works for numbers above 0, and this is ${tidy(x)}.`;
    if (name === "pow" && r !== r)
      return `(${tidy(x)}) ** ${tidy(y)} is not a real number: below 0, only whole powers work.`;
    if (name === "pow" && x === 0)
      return "This is 0 to a power below 0, and that divides by 0.";
    return "This number is too large to write down.";
  };
  const INLINE = { abs: 1, sqrt: 1, min: 2, max: 2, int: 1 };
  const SYS = {
    print: 1,
    printText: 2,
    newline: 3,
    list: 4,
    get: 5,
    put: 6,
    len: 7,
    append: 8,
    done: 9,
    random: 10,
    zero: 11,
    root: 12,
    still: 13,
  };
  const OWN = 32; // the maths library starts here, the robot's own functions at 64
  const BUILTIN = {
    print: null,
    len: 1,
    append: 2,
    random: 2,
    ...INLINE,
    ...Object.fromEntries(
      Object.entries(MATHS)
        .filter(([k]) => k[0] !== "_")
        .map(([k, v]) => [k, v[0]])
    ),
  };
  const MATH = Object.keys(MATHS),
    LEAST = Number.MIN_VALUE;
  /** what the names in capitals stand for */
  const CONST = { RED: 1, GREEN: 2, BLUE: 3, YELLOW: 4, BLACK: 5, NONE: 0 };
  /**
   * tree → machine code. api: [[name, number of arguments], …] of the robot, in order.
   */
  function compile(tree, api = []) {
    const code = [],
      lineOf = [],
      fix = [],
      pool = new Map(),
      strings = [],
      globals = new Map(),
      funcs = new Map(),
      mathId = Object.keys(MATHS),
      own = new Map(api.map(([n, a], i) => [n, [a, 64 + i]]));
    const again = new Set(); // instructions that only go back to the top of a loop
    const frames = []; // which names live on the stack, and where, while a def is at work
    let line = 0,
      F = null; // the function being written
    const emit = (w) => {
      lineOf.push(line);
      return code.push(w) - 1;
    };
    const label = () => ({ at: -1 });
    const mark = (L) => (L.at = code.length);
    const jump = (L, d = 0) => fix.push([emit(0), "J", L, d]);
    const bail = (text) => {
      throw new Oops(line, text);
    };
    const temp = (d) =>
      TMP[d] ?? bail("This sum is too long for one line. Split it in two.");
    const gAddr = (name) => {
      if (!globals.has(name)) globals.set(name, globals.size);
      return globals.get(name);
    };
    // variables: 8 bytes each. gp sits 2048 into them, so 512 are in reach
    const store = (name, f) => {
      if (name in CONST) bail(`${name} is a fixed name.`);
      if (F && F.has.has(name))
        emit(enc.S(F.has.get(name) * 8, f, SP, 3, 0x27));
      else emit(enc.S(gAddr(name) * 8 - 2048, f, GP, 3, 0x27));
    };
    const load = (name, f) => {
      if (F && F.has.has(name))
        emit(enc.I(F.has.get(name) * 8, SP, 3, f, 0x07));
      else if (name in CONST) number(CONST[name], f);
      else {
        if (!known.has(name))
          bail(
            funcs.has(name) || own.has(name) || name in BUILTIN
              ? `${name} is something to do: write ${name}( ).`
              : (ELSEWHERE[name] ??
                  `I do not know “${name}”. ${likely(name, [...known, ...(F?.has.keys() ?? [])]) || `Give it a value first: ${name} = 0`}`)
          );
        emit(enc.I(gAddr(name) * 8 - 2048, GP, 3, f, 0x07));
      }
    };
    const number = (v, f) => {
      if (Number.isInteger(v) && Math.abs(v) < 2048 && !Object.is(v, -0)) {
        emit(enc.I(v, 0, 0, T0, 0x13));
        emit(enc.R(0x69, 0, T0, 0, f, 0x53));
      } else {
        if (!pool.has(v)) pool.set(v, pool.size);
        const a = DATA + 4096 + pool.get(v) * 8,
          hi = (a + 0x800) & 0xfffff000;
        emit(enc.U(hi, T0, 0x37));
        emit(enc.I(a - hi, T0, 3, f, 0x07));
      }
    };
    const move = (a, b) => a !== b && emit(enc.R(0x11, a, a, 0, b, 0x53));
    const li = (v, r) => emit(enc.I(v, 0, 0, r, 0x13));
    const sys = (n) => {
      li(n, A7);
      emit(0x73);
    };
    /** goes on only if whole number register r is not 0; else the program stops there and says why */
    const must = (r, why) => {
      emit(enc.B(12, 0, r, 1));
      sys(why);
    };
    // a register no sum uses
    const SPARE = 17;
    /** f is about to divide */
    const notZero = (e, f) => {
      if (e.t === "num" && e.v) return;
      emit(enc.R(0x69, 0, 0, 0, SPARE, 0x53));
      emit(enc.R(0x51, SPARE, f, 2, T0, 0x53)); // 1 when it is 0
      emit(enc.I(-1, T0, 0, T0, 0x13));
      must(T0, SYS.zero);
    };
    // what waits in registers goes to the stack while something is called
    const spill = (d, back) => {
      for (let i = 0; i < d; i++)
        emit(
          back
            ? enc.I(F.spill + i * 8, SP, 3, TMP[i], 0x07)
            : enc.S(F.spill + i * 8, TMP[i], SP, 3, 0x27)
        );
    };
    const args = (list, d) => {
      list.forEach((a, i) => value(a, d + i));
      spill(d);
      list.forEach((_, i) => move(temp(d + i), FA + i));
    };
    const finish = (d) => {
      spill(d, true);
      move(FA, temp(d));
    };
    const count = (n, a) => (n === 1 ? `1 value` : `${n} values`);
    function call(e, d) {
      const { f, a } = e;
      if (f === "round" && a.length === 2) {
        args(a, d);
        sys(OWN + mathId.indexOf("_round"));
        return finish(d);
      }
      const check = (n) => {
        if (a.length !== n)
          bail(
            `${f}( ) takes ${n ? count(n) : "nothing"} in its brackets, not ${a.length}.`
          );
      };
      for (const x of a)
        if (x.t === "str" && f !== "print")
          bail("Words in quotes only go inside print( ).");
      if (funcs.has(f)) {
        check(funcs.get(f).args.length);
        args(a, d);
        jump(funcs.get(f).L, RA);
        return finish(d);
      }
      if (own.has(f)) {
        const [n, id] = own.get(f);
        check(n);
        args(a, d);
        sys(id);
        return finish(d);
      }
      if (f === "print") {
        spill(d);
        a.forEach((x) => {
          if (x.t === "str") {
            li(strings.push(x.v) - 1, A0);
            sys(SYS.printText);
          } else {
            value(x, 0);
            move(TMP[0], FA);
            sys(SYS.print);
          }
        });
        sys(SYS.newline);
        spill(d, true);
        number(0, temp(d));
        return;
      }
      if (!(f in BUILTIN))
        bail(
          known.has(f)
            ? `${f} is a value, not something to do.`
            : `This one cannot do “${f}”. ${near(f)}`.trim()
        );
      check(BUILTIN[f]);
      const x = () => temp(d),
        y = () => temp(d + 1);
      if (f in INLINE) {
        a.forEach((q, i) => value(q, d + i));
        if (f === "abs") emit(enc.R(0x11, x(), x(), 2, x(), 0x53));
        if (f === "sqrt") {
          emit(enc.R(0x69, 0, 0, 0, SPARE, 0x53));
          emit(enc.R(0x51, x(), SPARE, 0, T0, 0x53)); // 0 ≤ x
          must(T0, SYS.root);
          emit(enc.R(0x2d, 0, x(), 7, x(), 0x53));
        }
        if (f === "min") emit(enc.R(0x15, y(), x(), 0, x(), 0x53));
        if (f === "max") emit(enc.R(0x15, y(), x(), 1, x(), 0x53));
        if (f === "int") lib("_trunc", d);
        return;
      }
      args(a, d);
      sys(SYS[f] ?? OWN + mathId.indexOf(f));
      finish(d);
    }
    const near = (f) => {
      const all = [...own.keys(), ...Object.keys(BUILTIN), ...funcs.keys()],
        same = (SAME[f.toLowerCase()] ?? []).find((n) => all.includes(n)),
        hit = same ?? all.find((n) => n === f.toLowerCase());
      return hit ? `Did you mean ${hit}( )?` : likely(f, all, "( )");
    };
    /** a function of the maths library on what is in temp(d), temp(d + 1)… */
    const lib = (name, d) => {
      spill(d);
      for (let i = 0; i < MATHS[name][0]; i++) move(temp(d + i), FA + i);
      sys(OWN + mathId.indexOf(name));
      finish(d);
    };
    const CMP = {
      "==": [2, 0],
      "<": [1, 0],
      "<=": [0, 0],
      ">": [1, 1],
      ">=": [0, 1],
    };
    /** the value of e into temp(d) */
    function value(e, d) {
      const f = temp(d);
      switch (e.t) {
        case "num":
          return number(e.v, f);
        case "name":
          return load(e.v, f);
        case "str":
          return bail("Words in quotes only go inside print( ).");
        case "neg":
          value(e.a, d);
          return emit(enc.R(0x11, f, f, 1, f, 0x53));
        case "call":
          return void call(e, d);
        case "list": {
          if (e.a.length > 500) bail("That list is too long to write out.");
          spill(d);
          li(e.a.length, A0);
          sys(SYS.list);
          spill(d, true);
          move(FA, f);
          e.a.forEach((x, i) => {
            value(x, d + 1);
            spill(d + 1);
            move(temp(d + 1), FA + 2);
            move(f, FA);
            number(i, FA + 1);
            sys(SYS.put);
            spill(d + 1, true);
          });
          return;
        }
        case "idx":
          args([e.a, e.i], d);
          sys(SYS.get);
          return finish(d);
        case "bin": {
          if (e.op === "and" || e.op === "or" || e.op in CMP || e.op === "!=")
            break;
          if (e.op === "**") {
            if (e.b.t === "num" && e.b.v === 2) {
              value(e.a, d);
              return emit(enc.R(0x09, f, f, 7, f, 0x53));
            }
            args([e.a, e.b], d);
            sys(OWN + mathId.indexOf("pow"));
            return finish(d);
          }
          if (e.a.t === "list" || e.b.t === "list")
            bail(
              "Lists cannot be used in sums. To put one more in a list: a.append(5)"
            );
          value(e.a, d);
          value(e.b, d + 1);
          const g = temp(d + 1);
          if (["/", "//", "%"].includes(e.op)) notZero(e.b, g);
          if (e.op === "+") return emit(enc.R(0x01, g, f, 7, f, 0x53));
          if (e.op === "-") return emit(enc.R(0x05, g, f, 7, f, 0x53));
          if (e.op === "*") return emit(enc.R(0x09, g, f, 7, f, 0x53));
          if (e.op === "/") return emit(enc.R(0x0d, g, f, 7, f, 0x53));
          return lib(e.op === "//" ? "_div" : "_mod", d);
        }
      }
      // a yes or no as a number, 1 or 0
      const no = label(),
        end = label();
      unless(e, no, d);
      number(1, f);
      jump(end);
      mark(no);
      number(0, f);
      mark(end);
    }
    /** goes to L when e is not so */
    function unless(e, L, d = 0) {
      if (e.t === "num") return void (e.v || jump(L));
      if (e.t === "not") {
        const yes = label();
        unless(e.a, yes, d);
        jump(L);
        return mark(yes);
      }
      if (e.t === "bin" && e.op === "and") {
        unless(e.a, L, d);
        return unless(e.b, L, d);
      }
      if (e.t === "bin" && e.op === "or") {
        const next = label(),
          yes = label();
        unless(e.a, next, d);
        jump(yes);
        mark(next);
        unless(e.b, L, d);
        return mark(yes);
      }
      const f = temp(d);
      let skip = 1; // skip the jump when the test gives this
      if (e.t === "bin" && (e.op in CMP || e.op === "!=")) {
        value(e.a, d);
        value(e.b, d + 1);
        const [f3, swap] = CMP[e.op] ?? CMP["=="],
          g = temp(d + 1);
        emit(enc.R(0x51, swap ? f : g, swap ? g : f, f3, T0, 0x53));
        if (e.op === "!=") skip = 0;
      } else {
        value(e, d);
        emit(enc.R(0x69, 0, 0, 0, temp(d + 1), 0x53));
        emit(enc.R(0x51, temp(d + 1), f, 2, T0, 0x53));
        skip = 0;
      }
      emit(enc.B(8, 0, T0, skip ? 1 : 0));
      jump(L);
    }
    const loops = [];
    function body(list) {
      for (const s of list) {
        line = s.line ?? line;
        switch (s.t) {
          case "note":
          case "global":
          case "def":
            break;
          case "pass":
            emit(0x13); // nop
            break;
          case "set":
            value(s.e, 0);
            store(s.name, TMP[0]);
            break;
          case "aug":
            value(
              { t: "bin", op: s.op, a: { t: "name", v: s.name }, b: s.e },
              0
            );
            store(s.name, TMP[0]);
            break;
          case "put":
            args([s.a, s.i, s.e], 0);
            sys(SYS.put);
            break;
          case "do":
            call(s.e, 0);
            break;
          case "if": {
            const end = label();
            s.arms.forEach((a, i) => {
              const next = label();
              line = a.line ?? line;
              unless(a.c, next);
              body(a.body);
              if (i < s.arms.length - 1 || s.no) jump(end);
              mark(next);
            });
            if (s.no) body(s.no);
            mark(end);
            break;
          }
          case "while": {
            const top = label(),
              end = label();
            mark(top);
            unless(s.c, end);
            loops.push([top, end]);
            body(s.body);
            loops.pop();
            line = s.line ?? line;
            again.add(code.length);
            jump(top);
            mark(end);
            break;
          }
          case "for": {
            // the end and the step are worked out once, as Python does
            const top = label(),
              step = label(),
              end = label(),
              k = F.loops++;
            const [now, last, by] = [0, 1, 2].map(
              (i) => F.own + (3 * k + i) * 8
            );
            const put = (at, f) => emit(enc.S(at, f, SP, 3, 0x27)),
              get = (at, f) => emit(enc.I(at, SP, 3, f, 0x07));
            value(s.a, 0);
            put(now, TMP[0]);
            value(s.b, 0);
            put(last, TMP[0]);
            if (s.c) {
              value(s.c, 0);
              if (s.c.t !== "num" || !s.c.v) {
                emit(enc.R(0x69, 0, 0, 0, SPARE, 0x53));
                emit(enc.R(0x51, SPARE, TMP[0], 2, T0, 0x53));
                emit(enc.I(-1, T0, 0, T0, 0x13));
                must(T0, SYS.still);
              }
            } else number(1, TMP[0]);
            put(by, TMP[0]);
            mark(top);
            // go on while (last − now)·by > 0
            get(now, TMP[0]);
            get(last, TMP[1]);
            get(by, TMP[2]);
            emit(enc.R(0x05, TMP[0], TMP[1], 7, TMP[1], 0x53));
            emit(enc.R(0x09, TMP[2], TMP[1], 7, TMP[1], 0x53));
            emit(enc.R(0x69, 0, 0, 0, TMP[2], 0x53));
            emit(enc.R(0x51, TMP[1], TMP[2], 1, T0, 0x53));
            emit(enc.B(8, 0, T0, 1));
            jump(end);
            store(s.name, TMP[0]);
            loops.push([step, end]);
            body(s.body);
            loops.pop();
            line = s.line ?? line;
            mark(step);
            get(now, TMP[0]);
            get(by, TMP[1]);
            emit(enc.R(0x01, TMP[1], TMP[0], 7, TMP[0], 0x53));
            put(now, TMP[0]);
            for (let i = step.at; i <= code.length; i++) again.add(i);
            jump(top);
            mark(end);
            break;
          }
          case "break":
          case "continue": {
            const L = loops.at(-1);
            if (!L) bail(`“${s.t}” only means something inside a loop.`);
            jump(L[s.t === "break" ? 1 : 0]);
            break;
          }
          case "return":
            if (!F.name) bail("“return” belongs inside a def.");
            if (s.e) value(s.e, 0);
            else number(0, TMP[0]);
            move(TMP[0], FA);
            jump(F.end);
            break;
        }
      }
    }
    // names given a value anywhere, and what each function keeps to itself
    const walk = (list, f) =>
      list.forEach((s) => {
        f(s);
        if (s.t === "if") s.arms.forEach((a) => walk(a.body, f));
        if (s.no) walk(s.no, f);
        if (s.body && s.t !== "def") walk(s.body, f);
      });
    const known = new Set(Object.keys(CONST)),
      outside = new Set();
    walk(tree, (s) => {
      line = s.line ?? line;
      if (["set", "for", "aug"].includes(s.t)) {
        known.add(s.name);
        outside.add(s.name);
      }
      if (s.t === "def") {
        if (funcs.has(s.name)) bail(`There are two called ${s.name}.`);
        if (own.has(s.name) || s.name in BUILTIN)
          bail(`${s.name} is already the name of something the robot can do.`);
        if (s.args.length > 8)
          bail("Eight values are the most a def can take.");
        funcs.set(s.name, { ...s, L: label() });
      }
    });
    for (const fn of funcs.values())
      walk(fn.body, (s) => {
        if (s.t === "def") {
          line = s.line;
          bail("A def cannot stand inside another.");
        }
        if (s.t === "global") s.names.forEach((n) => known.add(n));
      });
    /** one function, or the program itself: a frame on the stack, the body, and back */
    const write = (fn) => {
      const has = new Map(),
        shared = new Set();
      let fors = 0;
      if (fn.name) fn.args.forEach((a) => has.set(a, has.size));
      walk(fn.body, (s) => {
        if (s.t === "for") fors++;
        if (s.t === "global") s.names.forEach((n) => shared.add(n));
      });
      if (fn.name)
        walk(fn.body, (s) => {
          if (
            ["set", "for", "aug"].includes(s.t) &&
            !shared.has(s.name) &&
            !has.has(s.name)
          )
            has.set(s.name, has.size);
        });
      const own = has.size * 8,
        spillAt = own + fors * 24,
        size = (spillAt + TMP.length * 8 + 8 + 15) & ~15;
      if (size > 2000) bail("That is too many names in one def.");
      F = { name: fn.name, has, own, spill: spillAt, loops: 0, end: label() };
      if (fn.name) ownNames(fn, has);
      line = fn.line ?? 1;
      emit(enc.I(-size, SP, 0, SP, 0x13));
      emit(enc.S(size - 4, RA, SP, 2, 0x23));
      if (fn.name)
        fn.args.forEach((a, i) =>
          emit(enc.S(has.get(a) * 8, FA + i, SP, 3, 0x27))
        );
      // a def's own names start at 0, not at what an earlier call left there
      if (has.size > (fn.args?.length ?? 0)) {
        number(0, TMP[0]);
        for (const [n, i] of has)
          if (!fn.args.includes(n)) emit(enc.S(i * 8, TMP[0], SP, 3, 0x27));
      }
      const ready = code.length;
      body(fn.body);
      if (fn.name) number(0, FA);
      mark(F.end);
      if (!fn.name) sys(SYS.done);
      emit(enc.I(size - 4, SP, 2, RA, 0x03));
      emit(enc.I(size, SP, 0, SP, 0x13));
      // from the first line of the body to the last its names are in place
      if (fn.name)
        frames.push({ name: fn.name, from: ready, to: code.length, has });
      emit(0x8067); // ret
    };
    /** inside a def, a name that is given a value there is another one than outside: said before it surprises */
    const ownNames = (fn, has) => {
      const set = new Set(fn.args),
        reads = (e) => {
          if (!e) return;
          if (
            e.t === "name" &&
            has.has(e.v) &&
            !set.has(e.v) &&
            outside.has(e.v)
          )
            bail(
              `Inside a def, “${e.v}” is a new name, not the one outside. To use that one, begin the def with: global ${e.v}`
            );
          for (const k of [e.a, e.b, e.i])
            Array.isArray(k)
              ? k.forEach(reads)
              : typeof k === "object" && reads(k);
        },
        look = (list) =>
          list.forEach((s) => {
            line = s.line ?? line;
            if (s.t === "aug") {
              reads({ t: "name", v: s.name });
              if (has.has(s.name) && !set.has(s.name))
                bail(
                  `“${s.name}” has no value here yet. Give it one first: ${s.name} = 0`
                );
            }
            if (s.t === "if")
              s.arms.forEach((a) => {
                line = a.line ?? line;
                reads(a.c);
                look(a.body);
              });
            for (const e of [s.e, s.c, s.a, s.b, s.i])
              if (e && typeof e === "object") reads(e);
            if (s.t === "set" || s.t === "for") set.add(s.name);
            if (s.no) look(s.no);
            if (s.body) look(s.body);
          });
      look(fn.body);
    };
    write({ name: null, body: tree, args: [] });
    for (const fn of funcs.values()) {
      mark(fn.L);
      write(fn);
    }
    if (code.length * 4 > DATA)
      throw new Oops(1, "The program is too long for the chip.");
    if (globals.size > 500) throw new Oops(1, "That is more than 500 names.");
    for (const [i, , L, d] of fix) code[i] = enc.J((L.at - i) * 4, d);
    return {
      code: Uint32Array.from(code),
      lineOf,
      pool: [...pool.keys()],
      strings,
      globals: [...globals.keys()],
      api: api.map((a) => a[0]),
      frames,
      again,
    };
  }
  /** words of other languages and robots → what this one may call it, best first */
  const SAME = Object.fromEntries(
    [
      ["forward forwards go move run steer", "drive motor"],
      ["sleep delay pause", "wait"],
      ["turn rotate servo set_angle setangle", "joint motor"],
      ["range sonar ultrasonic get_distance", "distance look"],
      ["color getcolor get_color", "colour colour_at"],
      ["touch touched touching bump pressed", "bumped"],
      ["led light_on", "lamp"],
      ["millis clock now seconds", "time"],
      ["analogread analog_read", "read"],
      ["analogwrite digitalwrite digital_write", "write"],
      ["lean gyro angle_x", "tilt"],
      ["open release", "grip magnet"],
      ["close grab hold", "grip magnet"],
      ["say echo console printf println log_text", "print"],
      ["floor trunc", "int"],
      ["fabs size", "abs"],
      ["root", "sqrt"],
      ["randint rand uniform", "random"],
      ["length count", "len"],
      ["encoder odometer position", "travelled angle"],
    ].flatMap(([from, to]) => from.split(" ").map((w) => [w, to.split(" ")]))
  );
  const ELSEWHERE = {
    true: "Write True with a capital T.",
    TRUE: "Write it as: True",
    false: "Write False with a capital F.",
    FALSE: "Write it as: False",
    None: "There is no None here: use 0.",
    null: "There is no null here: use 0.",
    pi: "Angles are in degrees here. If you need π: 3.14159265",
  };
  /** how many letters have to change to make one word of the other */
  const apart = (a, b) => {
    let row = [...b, 0].map((_, i) => i);
    for (let i = 1; i <= a.length; i++) {
      const next = [i];
      for (let j = 1; j <= b.length; j++)
        next[j] = Math.min(
          row[j] + 1,
          next[j - 1] + 1,
          row[j - 1] + (a[i - 1] === b[j - 1] ? 0 : 1)
        );
      row = next;
    }
    return row[b.length];
  };
  const likely = (word, all, after = "") => {
    if (word.length < 3) return "";
    const w = word.toLowerCase();
    let best = null,
      least = Math.max(1, Math.floor(word.length / 3)) + 0.5;
    for (const n of all) {
      const d = Math.min(
        apart(w, n.toLowerCase()),
        w.length > 3 && n.length > 3 && (n.startsWith(w) || w.startsWith(n))
          ? 1
          : 9
      );
      if (d < least) [best, least] = [n, d];
    }
    return best ? `Did you mean ${best}${after}?` : "";
  };

  // ---------------------------------------------------------------- the processor
  const RT = [
    "zero",
    "ra",
    "sp",
    "gp",
    "tp",
    "t0",
    "t1",
    "t2",
    "s0",
    "s1",
  ].concat(
    [..."01234567"].map((i) => "a" + i),
    [2, 3, 4, 5, 6, 7, 8, 9, 10, 11].map((i) => "s" + i),
    ["t3", "t4", "t5", "t6"]
  );
  const FT = [0, 1, 2, 3, 4, 5, 6, 7]
    .map((i) => "ft" + i)
    .concat(
      ["fs0", "fs1"],
      [..."01234567"].map((i) => "fa" + i),
      [2, 3, 4, 5, 6, 7, 8, 9, 10, 11].map((i) => "fs" + i),
      ["ft8", "ft9", "ft10", "ft11"]
    );
  const OPS =
    "? addi sw lw fld fsd lui jal jalr beq bne ecall fadd.d fsub.d fmul.d fdiv.d fsqrt.d fsgnj.d fsgnjn.d fsgnjx.d fmin.d fmax.d feq.d flt.d fle.d fcvt.w.d fcvt.d.w".split(
      " "
    );
  const OP = Object.fromEntries(OPS.map((n, i) => [n, i]));
  /** one word → [which instruction, d, a, b, number] */
  function decode(w) {
    const op = w & 0x7f,
      d = (w >>> 7) & 31,
      f3 = (w >>> 12) & 7,
      a = (w >>> 15) & 31,
      b = (w >>> 20) & 31,
      f7 = w >>> 25,
      I = (w | 0) >> 20,
      S = (((w | 0) >> 25) << 5) | d;
    if (op === 0x13 && f3 === 0) return [OP.addi, d, a, 0, I];
    if (op === 0x03 && f3 === 2) return [OP.lw, d, a, 0, I];
    if (op === 0x23 && f3 === 2) return [OP.sw, 0, a, b, S];
    if (op === 0x07 && f3 === 3) return [OP.fld, d, a, 0, I];
    if (op === 0x27 && f3 === 3) return [OP.fsd, 0, a, b, S];
    if (op === 0x37) return [OP.lui, d, 0, 0, w & 0xfffff000];
    if (op === 0x6f)
      return [
        OP.jal,
        d,
        0,
        0,
        (((w | 0) >> 31) << 20) |
          (w & 0xff000) |
          (((w >>> 20) & 1) << 11) |
          (((w >>> 21) & 0x3ff) << 1),
      ];
    if (op === 0x67) return [OP.jalr, d, a, 0, I];
    if (op === 0x63 && f3 < 2)
      return [
        f3 ? OP.bne : OP.beq,
        0,
        a,
        b,
        (((w | 0) >> 31) << 12) |
          (((w >>> 7) & 1) << 11) |
          (((w >>> 25) & 0x3f) << 5) |
          (((w >>> 8) & 15) << 1),
      ];
    if (w === 0x73) return [OP.ecall, 0, 0, 0, 0];
    if (op === 0x53) {
      const k = {
        0x01: "fadd.d",
        0x05: "fsub.d",
        0x09: "fmul.d",
        0x0d: "fdiv.d",
        0x2d: "fsqrt.d",
        0x11: ["fsgnj.d", "fsgnjn.d", "fsgnjx.d"][f3],
        0x15: ["fmin.d", "fmax.d"][f3],
        0x51: ["fle.d", "flt.d", "feq.d"][f3],
        0x61: "fcvt.w.d",
        0x69: "fcvt.d.w",
      }[f7];
      if (k) return [OP[k], d, a, b, f3];
    }
    return [0, 0, 0, 0, 0];
  }
  function dis(w, pc) {
    const [o, d, a, b, n] = decode(w),
      N = OPS[o];
    if (w === 0x13) return "nop";
    if (w === 0x8067) return "ret";
    switch (N) {
      case "?":
        return ".word";
      case "addi":
        return a ? `addi ${RT[d]}, ${RT[a]}, ${n}` : `li   ${RT[d]}, ${n}`;
      case "lw":
        return `lw   ${RT[d]}, ${n}(${RT[a]})`;
      case "sw":
        return `sw   ${RT[b]}, ${n}(${RT[a]})`;
      case "fld":
        return `fld  ${FT[d]}, ${n}(${RT[a]})`;
      case "fsd":
        return `fsd  ${FT[b]}, ${n}(${RT[a]})`;
      case "lui":
        return `lui  ${RT[d]}, 0x${(n >>> 12).toString(16)}`;
      case "jal":
        return d ? `call ${pc + n}` : `j    ${pc + n}`;
      case "jalr":
        return `jalr ${RT[d]}, ${n}(${RT[a]})`;
      case "beq":
      case "bne":
        return `${N}  ${RT[a]}, ${RT[b]}, ${pc + n}`;
      case "ecall":
        return N;
      case "fsqrt.d":
        return `${N} ${FT[d]}, ${FT[a]}`;
      case "fcvt.w.d":
        return `${N} ${RT[d]}, ${FT[a]}, ${["rne", "rtz", "rdn"][n]}`;
      case "fcvt.d.w":
        return `${N} ${FT[d]}, ${RT[a]}`;
      case "fsgnj.d":
        if (a === b) return `fmv.d ${FT[d]}, ${FT[a]}`;
      // falls through
      default:
        return `${N} ${["feq.d", "flt.d", "fle.d"].includes(N) ? RT[d] : FT[d]}, ${FT[a]}, ${FT[b]}`;
    }
  }
  /**
   * The chip. run(t, dt) works for dt seconds at `hz` instructions a second, unless the
   * program waits. host(name, args) answers for sensors and motors.
   */
  class Chip {
    constructor(prog, host, hz = 16e6) {
      this.prog = prog;
      this.host = host;
      this.hz = hz;
      const n = prog.code.length;
      this.buf = new ArrayBuffer(MEM);
      this.w = new Int32Array(this.buf);
      this.dv = new Float64Array(this.buf);
      this.w.set(prog.code);
      prog.pool.forEach((v, i) => (this.dv[(DATA + 4096) / 8 + i] = v));
      this.O = new Uint8Array(n);
      this.D = new Uint8Array(n);
      this.A = new Uint8Array(n);
      this.B = new Uint8Array(n);
      this.N = new Int32Array(n);
      for (let i = 0; i < n; i++)
        [this.O[i], this.D[i], this.A[i], this.B[i], this.N[i]] = decode(
          this.w[i] >>> 0
        );
      this.x = new Int32Array(32);
      this.f = new Float64Array(32);
      this.x[SP] = MEM;
      this.x[GP] = DATA + 2048;
      this.free = this.first = DATA + 4096 + prog.pool.length * 8;
      this.lists = new Set();
      this.pc = 0;
      this.count = 0;
      this.until = 0;
      this.owe = 0;
      this.out = [""];
      this.state = "run";
      this.t = 0;
      this.seed = 12345;
    }
    get line() {
      return this.prog.lineOf[this.pc >> 2] ?? 0;
    }
    fail(text) {
      this.state = "stopped";
      this.error = { line: this.line, text };
    }
    vars() {
      return this.prog.globals.map((n, i) => [n, this.dv[DATA / 8 + i]]);
    }
    /** the def that is at work, and the names it has to itself; null outside one */
    inner() {
      const at = this.pc >> 2,
        fn = this.prog.frames?.find((f) => at >= f.from && at < f.to);
      return (
        fn && {
          name: fn.name,
          vars: [...fn.has].map(([n, i]) => [
            n,
            this.dv[(this.x[SP] >> 3) + i],
          ]),
        }
      );
    }
    /*
     * A list lives in memory as: how many, how much room, then the numbers. A name holds where it is,
     * as a multiple of the smallest number there is: no sum ever gives such a number, so a list is never
     * taken for one, nor a number for a list.
     */
    isList(v) {
      return v > 0 && v < 1e-300 && this.lists.has(v / LEAST);
    }
    /** the numbers of a list, or null */
    items(v) {
      if (!this.isList(v)) return null;
      const p = v / LEAST;
      return this.dv.subarray((p >> 3) + 1, (p >> 3) + 1 + this.w[p >> 2]);
    }
    /** a value as it is written: a number, or a list with what is in it */
    write(v, deep = 0, most = 1e9) {
      const L = this.items(v);
      if (!L) return tidy(v);
      if (deep > 3) return "[…]";
      const say = [...L.subarray(0, most)].map((x) =>
        this.write(x, deep + 1, most)
      );
      return `[${say.join(", ")}${L.length > most ? ", …" : ""}]`;
    }
    room(n) {
      const size = 8 + 8 * n,
        top = () => this.x[SP] - 4096;
      if (this.free + size > top()) this.tidyUp();
      if (this.free + size > top()) {
        this.fail("The memory is full: the lists have grown too long.");
        return 0;
      }
      const p = this.free;
      this.free += size;
      this.lists.add(p);
      return p;
    }
    /** lists that no name holds any more are thrown away, and the others moved together */
    tidyUp() {
      const { dv, w, lists, f } = this,
        keep = new Set(),
        todo = [],
        see = (v) => {
          if (!this.isList(v) || keep.has(v / LEAST)) return;
          keep.add(v / LEAST);
          todo.push(v);
        },
        each = (from, to, g) => {
          for (let i = from >> 3; i < to >> 3; i++) dv[i] = g(dv[i]);
        },
        look = (v) => (see(v), v);
      each(DATA, DATA + 4096, look);
      each(this.x[SP], MEM, look);
      f.forEach(look);
      while (todo.length) this.items(todo.pop()).forEach(look);
      const to = new Map();
      let free = this.first;
      for (const p of [...keep].sort((a, b) => a - b)) {
        const size = 8 + 8 * w[(p >> 2) + 1];
        dv.copyWithin(free >> 3, p >> 3, (p + size) >> 3);
        to.set(p * LEAST, free * LEAST);
        free += size;
      }
      const move = (v) => to.get(v) ?? v;
      lists.clear();
      for (const v of to.values()) lists.add(v / LEAST);
      for (const p of lists) each(p + 8, p + 8 + 8 * w[p >> 2], move);
      each(DATA, DATA + 4096, move);
      each(this.x[SP], MEM, move);
      f.forEach((v, i) => (f[i] = move(v)));
      this.owe -= (this.free - DATA) / 8; // it takes its time, too
      this.free = free;
    }
    ecall() {
      const n = this.x[A7],
        f = this.f,
        x = f[FA];
      if (n >= 64) {
        const name = this.prog.api[n - 64],
          r = this.host(name, [f[10], f[11], f[12], f[13]], this);
        f[FA] = typeof r === "number" ? r : r ? 1 : 0;
        return;
      }
      if (n >= OWN) {
        const name = MATH[n - OWN],
          [k, g] = MATHS[name],
          y = k === 1 ? 0 : f[FA + 1],
          r = g(x, y),
          why = cannot(name, x, y, r);
        if (why) return this.fail(why);
        f[FA] = r;
        this.owe -= 40; // about what a small library takes
        return;
      }
      const say = (s) => {
        this.out[this.out.length - 1] += (this.out.at(-1) ? " " : "") + s;
      };
      const at = (p, i, what) => {
        if (!this.isList(p)) return this.fail(notList(p)), -1;
        p /= LEAST;
        const len = this.w[p >> 2],
          k = Math.floor(i) + (i < 0 ? len : 0);
        if (!(k >= 0 && k < len))
          return (
            this.fail(
              `The list has ${len} thing${len === 1 ? "" : "s"}, counted from 0: there is no number ${Math.floor(i)}.`
            ),
            -1
          );
        return (p >> 3) + 1 + k;
      };
      switch (n) {
        case SYS.print:
          say(this.write(x));
          break;
        case SYS.printText:
          say(this.prog.strings[this.x[A0]]);
          break;
        case SYS.newline:
          this.out.push("");
          if (this.out.length > 60) this.out.shift();
          this.owe -= 2000; // a line at the speed of a serial wire
          break;
        case SYS.list: {
          const len = this.x[A0],
            cap = Math.max(4, len),
            p = this.room(cap);
          if (!p) return;
          this.w[p >> 2] = len;
          this.w[(p >> 2) + 1] = cap;
          // empty until it is filled: what lay there before is no part of it
          this.dv.fill(0, (p >> 3) + 1, (p >> 3) + 1 + cap);
          f[FA] = p * LEAST;
          break;
        }
        case SYS.get: {
          const k = at(x, f[FA + 1]);
          if (k >= 0) f[FA] = this.dv[k];
          break;
        }
        case SYS.put: {
          const k = at(x, f[FA + 1]);
          if (k >= 0) this.dv[k] = f[FA + 2];
          break;
        }
        case SYS.len:
          if (!this.isList(x)) return this.fail(notList(x));
          f[FA] = this.items(x).length;
          break;
        case SYS.append: {
          if (!this.isList(x)) return this.fail(notList(x));
          const q = (x / LEAST) >> 2,
            len = this.w[q];
          if (len === this.w[q + 1]) return this.grow();
          this.dv[(q >> 1) + 1 + len] = f[FA + 1];
          this.w[q]++;
          break;
        }
        case SYS.random: {
          this.seed = (Math.imul(this.seed, 1103515245) + 12345) & 0x7fffffff;
          f[FA] = x + (f[FA + 1] - x) * (this.seed / 0x7fffffff);
          break;
        }
        case SYS.zero:
          return this.fail(
            "This divides by 0. If that can happen, ask first: if x != 0:"
          );
        case SYS.root:
          return this.fail(
            "This is the root of a number below 0, which there is not. sqrt(max(0, x)) is safe."
          );
        case SYS.still:
          return this.fail("range( ) cannot count in steps of 0.");
        case SYS.done:
          this.state = "done";
          break;
      }
    }
    /** a full list, in fa0, moves to twice the room, and every name that held it follows */
    grow() {
      const { f, dv, w, lists } = this;
      let p = f[FA] / LEAST;
      const len = w[p >> 2],
        q = this.room(2 * len);
      if (!q) return;
      p = f[FA] / LEAST; // making room may have moved it
      dv.copyWithin((q >> 3) + 1, (p >> 3) + 1, (p >> 3) + 1 + len);
      w[q >> 2] = len + 1;
      w[(q >> 2) + 1] = 2 * len;
      dv[(q >> 3) + 1 + len] = f[FA + 1];
      lists.delete(p);
      const was = p * LEAST,
        now = q * LEAST;
      for (let i = DATA >> 3; i < MEM >> 3; i++) if (dv[i] === was) dv[i] = now;
      for (let i = 0; i < 32; i++) if (f[i] === was) f[i] = now;
    }
    /** sleeps until time t */
    sleep(s) {
      this.until = this.t + Math.max(0, s || 0);
      this.asleep = true;
    }
    /**
     * The next line, and no more: run( ) then stops as soon as the program comes to another line, or round
     * to the top of its loop, and calls back. Waiting takes the time it takes.
     */
    oneLine(then) {
      this.single = { then, line: this.line };
    }
    run(t, dt) {
      this.t = t;
      if (!(this.began <= t)) this.began = t;
      if (this.state !== "run") return;
      if (this.hold) {
        if (!this.hold()) return;
        this.hold = null;
      }
      if (this.asleep) {
        if (t + 1e-12 < this.until) return;
        this.asleep = false;
      }
      this.owe = Math.min(this.owe, 0) + this.hz * dt;
      if (!this.single) return this.work();
      const S = this.single;
      while (
        this.owe > 0 &&
        this.state === "run" &&
        !this.asleep &&
        !this.hold
      ) {
        const all = this.owe,
          one = Math.min(all, 1);
        this.owe = one;
        this.work();
        this.owe += all - one;
        // on the way back to the top of a loop is no place to stop
        if (this.prog.again.has(this.pc >> 2)) S.round = true;
        else if (S.round || this.line !== S.line) break;
      }
      if (
        this.state !== "run" ||
        (!this.asleep && !this.hold && this.owe > 0)
      ) {
        this.single = null;
        this.owe = 0;
        S.then();
      }
    }
    /** instructions, one after another, as long as there is time owed */
    work() {
      const { O, D: Dd, A, B, N, x, f, w, dv } = this,
        end = O.length;
      let pc = this.pc >> 2,
        left = this.owe;
      const from = left;
      while (left > 0) {
        if (pc >= end || pc < 0) {
          this.fail("The program ran off its end.");
          break;
        }
        left--;
        const d = Dd[pc],
          a = A[pc],
          b = B[pc],
          n = N[pc];
        switch (O[pc]) {
          case 1:
            if (d) x[d] = x[a] + n;
            break;
          case 2:
            w[(x[a] + n) >> 2] = x[b];
            break;
          case 3:
            if (d) x[d] = w[(x[a] + n) >> 2];
            break;
          case 4:
            f[d] = dv[(x[a] + n) >> 3];
            break;
          case 5:
            dv[(x[a] + n) >> 3] = f[b];
            break;
          case 6:
            x[d] = n;
            break;
          case 7:
            if (d) x[d] = (pc + 1) << 2;
            pc += n >> 2;
            // a call that goes too deep would write over the lists
            if (d && x[SP] < this.free + 4096) {
              this.pc = this.x[d] - 4;
              this.fail("A def calls itself too many times.");
              pc = this.pc >> 2;
              left = 0;
            }
            continue;
          case 8: {
            const to = x[a] + n;
            if (d) x[d] = (pc + 1) << 2;
            pc = to >> 2;
            continue;
          }
          case 9:
            if (x[a] === x[b]) {
              pc += n >> 2;
              continue;
            }
            break;
          case 10:
            if (x[a] !== x[b]) {
              pc += n >> 2;
              continue;
            }
            break;
          case 11:
            this.pc = pc << 2;
            this.owe = left;
            this.ecall();
            left = this.owe;
            if (this.state !== "run" || this.asleep || this.hold) {
              if (this.state !== "stopped") pc++;
              this.count += from - Math.max(0, left);
              this.pc = pc << 2;
              this.owe = 0;
              return;
            }
            break;
          case 12:
            f[d] = f[a] + f[b];
            break;
          case 13:
            f[d] = f[a] - f[b];
            break;
          case 14:
            f[d] = f[a] * f[b];
            break;
          case 15:
            f[d] = f[a] / f[b];
            left -= 15;
            break;
          case 16:
            f[d] = Math.sqrt(f[a]);
            left -= 15;
            break;
          case 17:
            f[d] = f[a]; // only ever used with b = a: a move
            break;
          case 18:
            f[d] = -f[a];
            break;
          case 19:
            f[d] = Math.abs(f[a]);
            break;
          case 20:
            f[d] = Math.min(f[a], f[b]);
            break;
          case 21:
            f[d] = Math.max(f[a], f[b]);
            break;
          case 22:
            x[d] = f[a] === f[b] ? 1 : 0;
            break;
          case 23:
            x[d] = f[a] < f[b] ? 1 : 0;
            break;
          case 24:
            x[d] = f[a] <= f[b] ? 1 : 0;
            break;
          case 25: {
            const v = n === 2 ? Math.floor(f[a]) : Math.trunc(f[a]);
            x[d] =
              v >= 2147483647 || v !== v
                ? 2147483647
                : v <= -2147483648
                  ? -2147483648
                  : v;
            break;
          }
          case 26:
            f[d] = x[a];
            break;
          default:
            this.fail("That is not an instruction.");
            left = 0;
            continue;
        }
        pc++;
      }
      this.count += from - left;
      this.pc = pc << 2;
      this.owe = left;
    }
  }
  /** six figures, and never fewer than the whole part has */
  const tidy = (v) =>
    Number.isInteger(v)
      ? String(v)
      : String(Math.abs(v) >= 1e5 ? +v.toFixed(1) : +v.toPrecision(6));
  const notList = (v) =>
    `This is the number ${tidy(v)}, not a list. A list is made with: a = [1, 2, 3]`;
  return {
    Oops,
    parse,
    print,
    show,
    tokens,
    Reader,
    compile,
    Chip,
    decode,
    dis,
    enc,
    BUILTIN,
    CONST,
    PREC,
    tidy,
  };
})();
if (typeof module !== "undefined") module.exports = RobotLang;
