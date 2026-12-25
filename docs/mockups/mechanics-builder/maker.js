/*
 * Makes a new electrical part from what it should do. You say it in a few words ("8-bit adder"),
 * as formulas, or as a table; this works out the gates, takes away those that are not needed and
 * draws the circuit. The result is a chip like any other: made of real gates, open to look into.
 *
 * As in Logisim's circuit analysis, a table is made as small as it can be by the method of Quine
 * and McCluskey; as in hardware languages, a line says what a wire is, and "<=" what a memory
 * takes in at the next tick of the clock.
 *
 *   in A[8], B[8], sub          pins, and how many bits wide
 *   out S[8], carry
 *   {carry, S} = A + (sub ? ~B : B) + sub
 *   keep N[4]                   bits that are remembered
 *   N <= go ? N + 1 : N
 *
 * This file has no drawing in it and runs in node as well (maker-ui.js is the panel).
 */
const Maker = (() => {
  class Oops extends Error {
    constructor(line, text) {
      super(line ? `Line ${line}: ${text}` : text);
      this.line = line;
    }
  }
  // ---------------------------------------------------------------- reading
  const RE =
    /\s*(?:(0x[0-9a-fA-F_]+|0b[01_]+|\d+)|([A-Za-z_]\w*)|(<=|>=|==|!=|<<|>>|[-+*~!&|^?:<>=()[\]{},]))/y;
  const WORDS = { and: "&", or: "|", xor: "^", not: "~" };
  function tokens(s, line) {
    const out = [];
    RE.lastIndex = 0;
    while (s.slice(RE.lastIndex).trim()) {
      const at = RE.lastIndex,
        m = RE.exec(s);
      if (!m) throw new Oops(line, `I cannot read “${s.slice(at).trim()}”.`);
      out.push(
        m[1]
          ? { k: "num", v: Number(m[1].replace(/_/g, "")) }
          : m[2]
            ? WORDS[m[2]]
              ? { k: WORDS[m[2]], v: m[2] }
              : { k: "name", v: m[2] }
            : { k: m[3], v: m[3] }
      );
    }
    return out;
  }
  // loosest first
  const LEVELS = [
    ["|"],
    ["^"],
    ["&"],
    ["==", "!=", "<", "<=", ">", ">="],
    ["<<", ">>"],
    ["+", "-"],
    ["*"],
  ];
  function reader(t, line) {
    let i = 0;
    const is = (k) => t[i]?.k === k,
      take = (k) => (is(k) ? t[i++] : null),
      need = (k) => {
        const x = take(k);
        if (!x)
          throw new Oops(
            line,
            t[i]
              ? `I expected ${k === "name" ? "a name" : `“${k}”`} but found “${t[i].v}”.`
              : `Something is missing at the end: I expected “${k}”.`
          );
        return x;
      };
    const pick = () => {
      const c = level(0);
      if (!take("?")) return c;
      const a = pick();
      need(":");
      return { t: "pick", c, a, b: pick() };
    };
    const level = (n) => {
      if (n === LEVELS.length) return unary();
      let a = level(n + 1);
      while (t[i] && LEVELS[n].includes(t[i].k))
        a = { t: "bin", op: t[i++].k, a, b: level(n + 1) };
      return a;
    };
    const unary = () => {
      if (take("~")) return { t: "not", a: unary() };
      if (take("!"))
        return { t: "bin", op: "==", a: unary(), b: { t: "num", v: 0 } };
      if (take("-"))
        return { t: "bin", op: "-", a: { t: "num", v: 0 }, b: unary() };
      return atom();
    };
    const atom = () => {
      let e;
      if (is("num")) e = { t: "num", v: t[i++].v };
      else if (is("name")) {
        const name = t[i++].v;
        if (take("(")) {
          e = { t: "call", f: name, a: pick() };
          need(")");
        } else e = { t: "name", v: name };
      } else if (take("(")) {
        e = pick();
        need(")");
      } else if (take("{")) e = { t: "join", a: list("}") };
      else
        throw new Oops(
          line,
          t[i]
            ? `I expected a name or a number, but found “${t[i].v}”.`
            : "Something is missing at the end."
        );
      while (take("[")) {
        const a = pick();
        e = take(":")
          ? { t: "part", a: e, hi: a, lo: pick() }
          : { t: "at", a: e, i: a };
        need("]");
      }
      return e;
    };
    const list = (end) => {
      const out = [];
      do out.push(pick());
      while (take(","));
      need(end);
      return out;
    };
    return {
      is,
      take,
      need,
      pick,
      list,
      get more() {
        return i < t.length;
      },
      get here() {
        return t[i]?.v;
      },
    };
  }
  /** "A B | Q" and rows of 0, 1 and x (does not matter) under it */
  function asTable(rows) {
    const cut = (s) => s.split("|").map((x) => x.trim().split(/[\s,]+/)),
      names = rows[0].s.split("|").length === 2 && cut(rows[0].s);
    if (
      !names ||
      rows.length < 2 ||
      !rows.slice(1).every((r) => /^[01xX\s,|]+$/.test(r.s))
    )
      return null;
    const [ins, outs] = names;
    if (ins.length > 8)
      throw new Oops(rows[0].line, "A table can have up to 8 inputs.");
    const val = outs.map(() => Array(2 ** ins.length).fill(2));
    for (const { s, line } of rows.slice(1)) {
      let [a, b] = cut(s);
      if (a.length === 1 && ins.length > 1) a = [...a[0]];
      if (b?.length === 1 && outs.length > 1) b = [...b[0]];
      if (a.length !== ins.length || b?.length !== outs.length)
        throw new Oops(
          line,
          `This row needs ${ins.length} values, a “|” and ${outs.length} more.`
        );
      for (let r = 0; r < 2 ** ins.length; r++)
        if (
          a.every(
            (x, i) => /x/i.test(x) || +x === ((r >> (ins.length - 1 - i)) & 1)
          )
        )
          b.forEach((x, k) => (val[k][r] = /x/i.test(x) ? 2 : +x));
    }
    return { ins, outs, val };
  }

  // ---------------------------------------------------------------- gates
  /** a net of gates that never holds the same gate twice, nor one that does nothing */
  function weave() {
    // 0 and 1 are the constants
    const G = [{ op: "0" }, { op: "1" }],
      known = new Map();
    const add = (op, a, b) => {
      if (b !== undefined && a > b) [a, b] = [b, a];
      const k = `${op},${a},${b}`;
      if (!known.has(k)) known.set(k, G.push({ op, a, b }) - 1);
      return known.get(k);
    };
    const not = (a) =>
      a < 2 ? 1 - a : G[a].op === "not" ? G[a].a : add("not", a);
    const other = (a, b) =>
      (G[a].op === "not" && G[a].a === b) ||
      (G[b].op === "not" && G[b].a === a);
    const and = (a, b) =>
      a === 0 || b === 0 || other(a, b)
        ? 0
        : a === 1
          ? b
          : b === 1 || a === b
            ? a
            : add("and", a, b);
    const or = (a, b) => {
      if (a === 1 || b === 1 || other(a, b)) return 1;
      if (a === 0 || a === b) return b;
      if (b === 0) return a;
      // both on or both off is "the same", and one on and the other off is XOR
      const p = G[a],
        q = G[b];
      if (
        p.op === "and" &&
        q.op === "and" &&
        ((other(p.a, q.a) && other(p.b, q.b)) ||
          (other(p.a, q.b) && other(p.b, q.a)))
      )
        return not(xor(p.a, p.b));
      return add("or", a, b);
    };
    const xor = (a, b) => {
      if (a === b) return 0;
      if (a < 2) return a ? not(b) : b;
      if (b < 2) return b ? not(a) : a;
      if (other(a, b)) return 1;
      // a NOT on the way in is a NOT on the way out
      const na = G[a].op === "not",
        nb = G[b].op === "not";
      if (na && nb) return xor(G[a].a, G[b].a);
      if (na) return not(xor(G[a].a, b));
      if (nb) return not(xor(a, G[b].a));
      return add("xor", a, b);
    };
    const pick = (c, a, b) => {
      if (a === b) return a;
      if (c < 2) return c ? a : b;
      if (a === 1) return or(c, b);
      if (b === 0) return and(c, a);
      if (a === 0) return and(not(c), b);
      if (b === 1) return or(not(c), a);
      return or(and(c, a), and(not(c), b));
    };
    /** many joined two by two: few gates one after another */
    const tree = (f, l, none) => {
      if (!l.length) return none;
      while (l.length > 1)
        l = l.reduce(
          (o, x, i) =>
            i % 2
              ? (o.push(f(l[i - 1], x)), o)
              : i === l.length - 1
                ? (o.push(x), o)
                : o,
          []
        );
      return l[0];
    };
    const sum = (a, b, c) => {
      const s = [];
      a.forEach((x, i) => {
        const p = xor(x, b[i]);
        s.push(xor(p, c));
        c = or(and(x, b[i]), and(p, c));
      });
      return [s, c];
    };
    return {
      G,
      not,
      and,
      or,
      xor,
      pick,
      tree,
      sum,
      leaf: (op, name) => G.push({ op, name }) - 1,
    };
  }
  /** the fewest products that make a column of a truth table (Quine and McCluskey) */
  function minimal(col, n) {
    const on = [],
      may = [];
    col.forEach((v, r) => (v === 1 ? on : v === 2 ? may : []).push(r));
    if (!on.length) return [];
    let now = new Map([...on, ...may].map((r) => [`${r},0`, [r, 0]])),
      primes = [];
    while (now.size) {
      const next = new Map(),
        used = new Set(),
        L = [...now];
      for (const [k, [v, m]] of L)
        for (let b = 1; b < 2 ** n; b *= 2) {
          if (m & b || v & b) continue;
          const o = `${v | b},${m}`;
          if (!now.has(o)) continue;
          used.add(k).add(o);
          next.set(`${v},${m | b}`, [v, m | b]);
        }
      primes.push(...L.filter(([k]) => !used.has(k)).map(([, x]) => x));
      now = next;
    }
    const covers = ([v, m], r) => (r & ~m) === v,
      take = [];
    let left = on;
    const use = (p) => {
      take.push(p);
      left = left.filter((r) => !covers(p, r));
    };
    // those that alone cover a row have to be in
    for (const r of on) {
      const c = primes.filter((p) => covers(p, r));
      if (c.length === 1 && left.includes(r)) use(c[0]);
    }
    primes = primes.filter((p) => !take.includes(p));
    // the rest: the smallest set, looked for in order of size, or greedily when there are many
    const some = primes.filter((p) => left.some((r) => covers(p, r)));
    const search = (k, from, rows) => {
      if (!rows.length) return [];
      if (!k) return null;
      for (let i = from; i < some.length; i++) {
        const r = search(
          k - 1,
          i + 1,
          rows.filter((x) => !covers(some[i], x))
        );
        if (r) return [some[i], ...r];
      }
      return null;
    };
    if (left.length && some.length <= 14)
      for (let k = 1; ; k++) {
        const r = search(k, 0, left);
        if (r) return [...take, ...r];
      }
    while (left.length)
      use(
        some.reduce((a, p) => {
          const c = (x) => left.filter((r) => covers(x, r)).length;
          return c(p) > c(a) ? p : a;
        })
      );
    return take;
  }
  const fromTable = (W, val, pins) => {
    const n = pins.length;
    return val.map((col) =>
      W.tree(
        W.or,
        minimal(col, n).map(([v, m]) =>
          W.tree(
            W.and,
            pins
              .map((p, i) => {
                const b = 1 << (n - 1 - i);
                return m & b ? 1 : v & b ? p : W.not(p);
              })
              .filter((x) => x !== 1),
            1
          )
        ),
        0
      )
    );
  };

  /** text → { ins, outs, G, out: {pin: gate}, keeps } with single bits for pins */
  function read(text) {
    const rows = text
      .split(/\r?\n/)
      .map((s, i) => ({ s: s.replace(/(#|\/\/).*/, "").trim(), line: i + 1 }))
      .filter((r) => r.s);
    if (!rows.length) throw new Oops(0, "Say first what it should do.");
    const T = asTable(rows);
    if (T) {
      const W = weave(),
        pins = T.ins.map((n) => W.leaf("in", n)),
        o = fromTable(W, T.val, pins);
      return finish({
        W,
        ins: T.ins,
        outs: T.outs,
        out: new Map(T.outs.map((n, i) => [n, o[i]])),
        keeps: [],
      });
    }
    const wide = new Map(), // name → bits
      kind = new Map(),
      says = new Map(); // name → { e, line, from, all }
    const declare = (R, k, line) => {
      do {
        const name = R.need("name").v;
        if (kind.has(name)) throw new Oops(line, `“${name}” is there already.`);
        let n = 1;
        if (R.take("[")) {
          n = R.need("num").v;
          R.need("]");
        }
        if (n < 1 || n > 64)
          throw new Oops(line, "Between 1 and 64 bits, please.");
        kind.set(name, k);
        wide.set(name, n);
      } while (R.take(","));
    };
    for (const { s, line } of rows) {
      const word = /^(in|out|keep)\s+(?=[A-Za-z_])/.exec(s);
      if (word) {
        const R = reader(tokens(s.slice(word[0].length), line), line);
        declare(R, word[1], line);
        if (R.more) throw new Oops(line, `I did not expect “${R.here}”.`);
        continue;
      }
      const t = tokens(s, line);
      // the first "=" or "<=" outside brackets
      let deep = 0,
        cut = -1;
      t.forEach((x, i) => {
        if ("([{".includes(x.k)) deep++;
        if (")]}".includes(x.k)) deep--;
        if (cut < 0 && !deep && (x.k === "=" || x.k === "<=")) cut = i;
      });
      if (cut < 1)
        throw new Oops(line, "A line says what something is: Q = A & B.");
      const later = t[cut].k === "<=",
        L = reader(t.slice(0, cut), line),
        R = reader(t.slice(cut + 1), line),
        names = L.take("{") ? L.list("}").map((e) => e.v) : [L.need("name").v];
      if (L.more || names.some((n) => !n))
        throw new Oops(line, "Only a name, or {names}, can stand on the left.");
      const e = R.pick();
      if (R.more) throw new Oops(line, `I did not expect “${R.here}”.`);
      const rec = { e, line, names };
      for (const n of names) {
        if (says.has(n)) throw new Oops(line, `“${n}” is said twice.`);
        if (kind.get(n) === "in")
          throw new Oops(line, `“${n}” comes from outside.`);
        if (later && !kind.has(n)) kind.set(n, "keep"), wide.set(n, 0);
        if (later && kind.get(n) === "out") kind.set(n, "keepout");
        if (later !== (kind.get(n) ?? "").startsWith("keep"))
          throw new Oops(
            line,
            later ? `“${n}”?` : `“${n}” is remembered: write “<=”.`
          );
        says.set(n, rec);
      }
    }
    // names that were never declared: used but not said are inputs, said but not used outputs
    const seen = new Set(),
      walk = (e) => {
        if (e.t === "name") seen.add(e.v);
        for (const k of ["a", "b", "c", "i", "hi", "lo"])
          if (Array.isArray(e[k])) e[k].forEach(walk);
          else if (e[k]?.t) walk(e[k]);
      };
    for (const r of new Set(says.values())) walk(r.e);
    const free =
      ![...kind.values()].includes("out") &&
      ![...kind.values()].includes("keepout");
    for (const n of seen)
      if (!kind.has(n) && !says.has(n)) kind.set(n, "in"), wide.set(n, 1);
    for (const [n] of says)
      if (free && !seen.has(n))
        kind.set(n, kind.get(n) === "keep" ? "keepout" : "out");
    // all of them used by one another: then all of them are shown
    if (![...kind.values()].some((k) => /out$/.test(k)))
      for (const [n] of says)
        kind.set(n, kind.get(n) === "keep" ? "keepout" : "out");
    for (const [n, k] of kind)
      if (k === "out" && !says.has(n))
        throw new Oops(0, `Nothing says what “${n}” is.`);
      else if (k.startsWith("keep") && !says.has(n))
        throw new Oops(
          0,
          `“${n}” is remembered, but nothing says what it takes in: ${n} <= …`
        );

    const W = weave(),
      vals = new Map(),
      busy = new Set();
    const width = (e) => {
      switch (e.t) {
        case "num":
          return Math.max(1, Math.floor(Math.log2(e.v || 1)) + 1);
        case "name":
          return widthOf(e.v);
        case "not":
          return width(e.a);
        case "pick":
          return Math.max(width(e.a), width(e.b));
        case "join":
          return e.a.reduce((s, x) => s + width(x), 0);
        case "at":
        case "call":
          return 1;
        case "part":
          return num(e.hi) - num(e.lo) + 1;
        case "bin":
          return LEVELS[3].includes(e.op)
            ? 1
            : e.op === "<<" && e.b.t === "num"
              ? width(e.a) + e.b.v
              : e.op === "*"
                ? width(e.a) + width(e.b)
                : e.op === "<<" || e.op === ">>"
                  ? width(e.a)
                  : Math.max(width(e.a), width(e.b));
      }
    };
    const asked = new Set();
    function widthOf(n) {
      if (wide.get(n)) return wide.get(n);
      if (!says.has(n)) return 1;
      if (asked.has(n)) return 1; // a memory that takes itself: as wide as the rest of it
      asked.add(n);
      const r = says.get(n),
        w = r.names.length === 1 ? width(r.e) : 1;
      asked.delete(n);
      if (!asked.size) wide.set(n, w);
      return w;
    }
    const num = (e) => {
      if (e.t !== "num") throw new Oops(line0, "Here it has to be a number.");
      return e.v;
    };
    let line0 = 0;
    const fit = (v, w) =>
      v.length >= w ? v : [...v, ...Array(w - v.length).fill(0)];
    const value = (n) => {
      if (vals.has(n)) return vals.get(n);
      const k = kind.get(n),
        w = widthOf(n);
      if (k === "in" || k?.startsWith("keep")) {
        const v = Array.from({ length: w }, (_, i) =>
          W.leaf(k === "in" ? "in" : "keep", w > 1 ? n + i : n)
        );
        vals.set(n, v);
        return v;
      }
      const r = says.get(n);
      if (!r) throw new Oops(line0, `I do not know “${n}”.`);
      if (busy.has(n))
        throw new Oops(
          r.line,
          `“${n}” depends on itself. What is to be remembered needs “keep ${n}” and “<=”.`
        );
      busy.add(n);
      give(r, vals);
      busy.delete(n);
      return vals.get(n);
    };
    const give = (r, into) => {
      const was = line0;
      line0 = r.line;
      const all = r.names.reduce((s, n) => s + widthOf(n), 0),
        v = fit(bits(r.e, all), all);
      line0 = was;
      // the first name in { } holds the highest bits
      let at = all;
      for (const n of r.names) {
        const w = widthOf(n);
        at -= w;
        into.set(n, v.slice(at, at + w));
      }
    };
    const any = (v) => W.tree(W.or, [...v], 0),
      every = (v) => W.tree(W.and, [...v], 1);
    function bits(e, w = width(e)) {
      switch (e.t) {
        case "num":
          return Array.from({ length: Math.max(w, width(e)) }, (_, i) =>
            i < 53 ? Math.floor(e.v / 2 ** i) % 2 : 0
          );
        case "name":
          return fit(value(e.v), w);
        case "not":
          return fit(bits(e.a, w), w).map(W.not);
        case "pick": {
          const c = any(bits(e.c)),
            a = fit(bits(e.a, w), w),
            b = fit(bits(e.b, w), w),
            n = Math.max(a.length, b.length);
          return fit(a, n).map((x, i) => W.pick(c, x, fit(b, n)[i]));
        }
        case "join":
          return fit(
            [...e.a].reverse().flatMap((x) => bits(x).slice(0, width(x))),
            w
          );
        case "part":
          return fit(bits(e.a).slice(num(e.lo), num(e.hi) + 1), w);
        case "at": {
          const a = bits(e.a);
          if (e.i.t === "num") {
            if (e.i.v >= a.length)
              throw new Oops(
                line0,
                `It has only ${a.length} bits, counted from 0.`
              );
            return fit([a[e.i.v]], w);
          }
          // the bit whose number is on some wires
          let v = a;
          bits(e.i).forEach((s, k) => {
            if (v.length < 2 && 2 ** k >= a.length) return;
            v = Array.from({ length: Math.ceil(v.length / 2) }, (_, i) =>
              W.pick(s, v[2 * i + 1] ?? 0, v[2 * i])
            );
          });
          return fit([v[0]], w);
        }
        case "call": {
          const a = bits(e.a),
            f = { any, all: every, odd: (v) => W.tree(W.xor, [...v], 0) }[e.f];
          if (!f)
            throw new Oops(
              line0,
              `I know any( ), all( ) and odd( ), not ${e.f}( ).`
            );
          return fit([f(a)], w);
        }
        case "bin": {
          const { op } = e;
          if (LEVELS[3].includes(op)) {
            const n = Math.max(width(e.a), width(e.b)),
              a = fit(bits(e.a, n), n),
              b = fit(bits(e.b, n), n);
            if (op === "==" || op === "!=") {
              const same = W.not(any(a.map((x, i) => W.xor(x, b[i]))));
              return fit([op === "==" ? same : W.not(same)], w);
            }
            // a ≥ b when a − b needs no loan
            const [p, r] = op === "<" || op === ">=" ? [a, b] : [b, a],
              ge = W.sum(p, r.map(W.not), 1)[1];
            return fit([op === ">=" || op === "<=" ? ge : W.not(ge)], w);
          }
          if (op === "<<" || op === ">>") {
            let v = fit(bits(e.a, w), w);
            const move = (u, k) =>
              u.map((_, i) => u[op === "<<" ? i - k : i + k] ?? 0);
            if (e.b.t === "num") return move(v, e.b.v);
            bits(e.b).forEach((s, k) => {
              const m = move(v, 2 ** k);
              v = v.map((x, i) => W.pick(s, m[i], x));
            });
            return v;
          }
          const a = fit(bits(e.a, w), w),
            b = fit(bits(e.b, w), w);
          if (op === "+" || op === "-") {
            // a carry that comes in costs no second row of adders
            if (
              op === "+" &&
              width(e.b) === 1 &&
              e.a.t === "bin" &&
              e.a.op === "+"
            )
              return W.sum(
                fit(bits(e.a.a, w), w),
                fit(bits(e.a.b, w), w),
                b[0]
              )[0];
            return op === "+"
              ? W.sum(a, b, 0)[0]
              : W.sum(a, b.map(W.not), 1)[0];
          }
          if (op === "*") {
            let s = Array(w).fill(0);
            b.forEach((y, k) => {
              if (y)
                s = W.sum(
                  s,
                  a.map((_, i) => W.and(a[i - k] ?? 0, y)),
                  0
                )[0];
            });
            return s;
          }
          return a.map((x, i) =>
            (op === "&" ? W.and : op === "|" ? W.or : W.xor)(x, b[i])
          );
        }
      }
    }
    const names = (n) =>
        widthOf(n) > 1
          ? Array.from({ length: widthOf(n) }, (_, i) => n + i)
          : [n],
      ins = [],
      outs = [],
      out = new Map(),
      keeps = [];
    for (const [n, k] of kind) if (k === "in") value(n), ins.push(...names(n));
    for (const [n, k] of kind) if (k.startsWith("keep")) value(n);
    const next = new Map();
    for (const r of new Set([...says.values()]))
      if (kind.get(r.names[0])?.startsWith("keep")) give(r, next);
    for (const [n, k] of kind) {
      if (k.startsWith("keep"))
        value(n).forEach((g, i) =>
          keeps.push({ q: g, d: next.get(n)[i], name: names(n)[i] })
        );
      if (k === "out" || k === "keepout")
        names(n).forEach((x, i) => (outs.push(x), out.set(x, value(n)[i])));
    }
    if (keeps.length && !ins.includes("clk")) ins.push("clk");
    let net = finish({ W, ins, outs, out, keeps });
    // small ones without memory: is its table, made as small as can be, any smaller?
    if (!keeps.length && ins.length <= 6 && ins.length) {
      const V = weave(),
        pins = ins.map((n) => V.leaf("in", n)),
        val = outs.map(() => []);
      for (let r = 0; r < 2 ** ins.length; r++) {
        const o = run(
          net,
          Object.fromEntries(
            ins.map((n, i) => [n, (r >> (ins.length - 1 - i)) & 1])
          )
        );
        outs.forEach((n, i) => val[i].push(o[n]));
      }
      const o = fromTable(V, val, pins),
        two = finish({
          W: V,
          ins,
          outs,
          out: new Map(outs.map((n, i) => [n, o[i]])),
          keeps: [],
        });
      if (two.gates < net.gates) net = two;
    }
    return net;
  }
  /** throws out what nothing uses, and turns "AND then NOT" into one NAND */
  function finish({ W, ins, outs, out, keeps }) {
    const G = W.G.map((g) => ({ ...g })),
      uses = Array(G.length).fill(0);
    const go = (g) => {
      if (uses[g]++ || G[g].a === undefined) return;
      go(G[g].a);
      if (G[g].b !== undefined) go(G[g].b);
    };
    for (const g of out.values()) go(g);
    for (const k of keeps) go(k.d);
    const AS = { and: "nand", or: "nor" };
    G.forEach((g, i) => {
      if (g.op !== "not" || !uses[i]) return;
      const a = G[g.a];
      if (uses[g.a] !== 1 || !AS[a.op]) return;
      uses[g.a] = 0;
      G[i] = { op: AS[a.op], a: a.a, b: a.b };
    });
    const deep = Array(G.length).fill(-1),
      level = (g) => {
        if (deep[g] < 0)
          deep[g] =
            G[g].a === undefined
              ? 0
              : 1 +
                Math.max(
                  level(G[g].a),
                  G[g].b === undefined ? 0 : level(G[g].b)
                );
        return deep[g];
      };
    G.forEach((g, i) => uses[i] && level(i));
    return {
      ins,
      outs,
      out,
      keeps,
      G,
      uses,
      deep,
      gates: G.filter((g, i) => uses[i] && g.a !== undefined).length,
      delay: Math.max(0, ...deep),
    };
  }
  /** what it gives, worked out from the gates; mem holds what it remembers */
  function run(net, vals, mem = {}) {
    const v = [],
      F = {
        0: () => 0,
        1: () => 1,
        in: (g) => vals[g.name] ?? 0,
        keep: (g) => mem[g.name] ?? 0,
        not: (g) => 1 - at(g.a),
        and: (g) => at(g.a) & at(g.b),
        or: (g) => at(g.a) | at(g.b),
        xor: (g) => at(g.a) ^ at(g.b),
        nand: (g) => 1 - (at(g.a) & at(g.b)),
        nor: (g) => 1 - (at(g.a) | at(g.b)),
      },
      at = (i) => (v[i] ??= F[net.G[i].op](net.G[i]));
    const o = Object.fromEntries(net.outs.map((n) => [n, at(net.out.get(n))]));
    o.next = Object.fromEntries(net.keeps.map((k) => [k.name, at(k.d)]));
    return o;
  }

  // ---------------------------------------------------------------- drawing it
  /**
   * Gates in columns, by how many come before them; each column is ordered so that its wires run
   * as level as they can (Sugiyama), and between two columns every wire has a lane of its own.
   * A wire that would pass more than three columns goes by its name instead.
   */
  function plan(net) {
    const { G, uses, deep } = net,
      FAR = 3,
      items = [], // { id, col, y, h, from: [[item, pin]] }
      made = new Map(), // gate → item
      wires = [],
      last = 1 + net.delay;
    const item = (id, col, h, comp) => {
      const o = { id, col, h, comp, y: 0, near: [] };
      items.push(o);
      return o;
    };
    // where a gate's signal comes out: [item, pin], or a name when it is a memory's
    const src = new Map();
    const nameOf = new Map();
    G.forEach((g, i) => {
      if (!uses[i] && g.op !== "in") return;
      if (g.op === "in") {
        const it = item("i" + i, 0, 2.2, (x, y) => [
          `i${i}`,
          "label",
          x + 2,
          y,
          { name: g.name, pin: "in", side: -1 },
        ]);
        src.set(i, [it, 0]);
        nameOf.set(i, g.name);
      } else if (g.op === "keep") nameOf.set(i, "_" + g.name);
      else if (g.op === "1" && uses[i]) {
        src.set(i, [item("one", 0, 2, (x, y) => ["one", "high", x + 1, y]), 0]);
        nameOf.set(i, "_one");
      } else if (g.op === "0" && uses[i]) {
        // nothing gives “off” but a turned-round “on”
        const h = item("one0", 0, 2, (x, y) => ["one0", "high", x + 1, y]),
          n = item("zero", 1, 2.4, (x, y) => ["zero", "not", x, y]);
        wires.push({ net: "one0", a: [h, 0], b: [n, 0] });
        src.set(i, [n, 1]);
        nameOf.set(i, "_zero");
      } else if (g.a !== undefined) {
        const it = item("g" + i, deep[i], 2.6, (x, y) => ["g" + i, g.op, x, y]);
        src.set(i, [it, g.b === undefined ? 1 : 2]);
        nameOf.set(i, "_" + i);
      }
    });
    if (
      net.ins.includes("clk") &&
      net.keeps.length &&
      !G.some((g) => g.op === "in" && g.name === "clk")
    )
      item("clk", 0, 2.2, (x, y) => [
        "clk",
        "label",
        x + 2,
        y,
        { name: "clk", pin: "in", side: -1 },
      ]);
    const labels = [], // a name beside a pin
      named = new Set();
    /** the net of gate g goes to pin k of an item */
    const join = (g, it, k) => {
      const s = src.get(g);
      if (!s || it.col - s[0].col > FAR) {
        labels.push([it, k, nameOf.get(g), -1]);
        if (s && G[g].op !== "in") named.add(g);
        return;
      }
      let at = s;
      for (let c = s[0].col + 1; c < it.col; c++) {
        const id = `j${g}_${c}`;
        let j = made.get(id);
        if (!j) {
          j = item(id, c, 1, (x, y) => [id, "label", x + 2, y, { name: "" }]);
          j.dot = true;
          made.set(id, j);
          wires.push({ net: g, a: at, b: [j, 0] });
        }
        at = [j, 0];
      }
      wires.push({ net: g, a: at, b: [it, k] });
    };
    for (const [i, s] of [...src]) {
      const g = G[i];
      if (g.a === undefined) continue;
      join(g.a, s[0], 0);
      if (g.b !== undefined) join(g.b, s[0], 1);
    }
    const colOf = (g) => src.get(g)?.[0].col ?? 0;
    net.keeps.forEach((k, i) => {
      const it = item("m" + i, 1 + colOf(k.d), 4.2, (x, y) => [
        "m" + i,
        "dff",
        x,
        y,
      ]);
      join(k.d, it, 0);
      labels.push([it, 1, "clk", -1]);
      if (net.outs.some((n) => net.out.get(n) === k.q) || uses[k.q])
        src.set(k.q, [it, 2]);
      if (uses[k.q]) named.add(k.q);
    });
    for (const n of net.outs) {
      const g = net.out.get(n),
        c = colOf(g),
        it = item(
          "o" + n,
          last - c <= FAR ? Math.max(last, c + 1) : c + 1,
          2.2,
          (x, y) => [
            "o" + n,
            "label",
            x - 2,
            y,
            { name: n, pin: "out", side: 1 },
          ]
        );
      it.right = true;
      join(g, it, 0);
    }
    for (const g of named) labels.push([...src.get(g), nameOf.get(g), 1]);
    // order: each item goes to where what it is joined to stands
    const cols = [];
    for (const it of items) (cols[it.col] ??= []).push(it);
    for (let c = 0; c < cols.length; c++) cols[c] ??= [];
    for (const { a, b } of wires) a[0].near.push(b[0]), b[0].near.push(a[0]);
    const settle = (col) => {
      let y = col.reduce((s, o) => s + o.h, 0) / 2;
      for (const o of col) {
        o.y = y - o.h / 2;
        y -= o.h;
      }
    };
    cols.forEach(settle);
    for (let k = 0; k < 24; k++) {
      const seq = k % 2 ? [...cols].reverse() : cols;
      for (const col of seq) {
        const want = new Map(
          col.map((o) => {
            const l = o.near.filter((n) =>
                k % 2 ? n.col > o.col : n.col < o.col
              ),
              u = l.length ? l : o.near;
            return [
              o,
              u.length ? u.reduce((s, n) => s + n.y, 0) / u.length : o.y,
            ];
          })
        );
        col.sort((p, q) => want.get(q) - want.get(p));
        // as near to that as their sizes let them: groups that touch share the difference
        const G2 = [];
        for (const o of col) {
          G2.push({ l: [o], w: want.get(o), h: o.h });
          for (;;) {
            const b = G2.at(-1),
              a = G2.at(-2);
            if (!a || a.w - a.h / 2 >= b.w + b.h / 2) break;
            const h = a.h + b.h;
            // the middle of the two together that moves both least
            const top =
              (a.l.length * (a.w + a.h / 2) +
                b.l.length * (b.w + b.h / 2 + a.h)) /
              (a.l.length + b.l.length);
            G2.splice(-2, 2, { l: [...a.l, ...b.l], w: top - h / 2, h });
          }
        }
        for (const g of G2) {
          let y = g.w + g.h / 2;
          for (const o of g.l) {
            o.y = y - o.h / 2;
            y -= o.h;
          }
        }
      }
    }
    // lanes between the columns, one for each net that has to change its height there
    const X = [0],
      lane = new Map();
    for (let c = 0; c + 1 < cols.length; c++) {
      const here = new Map();
      for (const w of wires)
        if (w.a[0].col === c) {
          const e = here.get(w.net) ?? { y: w.a[0].y, to: [] };
          e.to.push(w.b[0].y);
          here.set(w.net, e);
        }
      // those that go up furthest turn first, those that go down last
      const l = [...here].sort((p, q) => q[1].y - p[1].y);
      l.forEach(([n], i) => lane.set(`${c},${n}`, 0.8 + 0.5 * i));
      const names = labels.some(([it, , , s]) =>
        s < 0 ? it.col === c + 1 : it.col === c
      )
        ? 3
        : 0;
      X.push(X[c] + 4 + 1.6 + 0.5 * l.length + names);
    }
    const half = (o) => Math.round(2 * o.y) / 2 + (o.col % 2 ? 0.25 : 0),
      list = items.map((o) => o.comp(X[o.col], half(o))),
      out = wires.map((w) => [
        `${w.a[0].id}.${w.a[1]}`,
        `${w.b[0].id}.${w.b[1]}`,
        [lane.get(`${w.a[0].col},${w.net}`)],
      ]);
    for (const [it, k, name] of labels)
      out.push([`${it.id}.${k}`, "#" + name, 1]);
    return { left: net.ins, right: net.outs, list, wires: out };
  }

  // ---------------------------------------------------------------- said in words
  const up = (n) => Math.max(1, Math.ceil(Math.log2(n)));
  const KNOWN = [
    [
      "adder",
      8,
      (n) =>
        `in A[${n}], B[${n}], Cin\nout S[${n}], carry\n{carry, S} = A + B + Cin`,
    ],
    [
      "subtractor",
      8,
      (n) => `in A[${n}], B[${n}]\nout D[${n}], less\nD = A - B\nless = A < B`,
    ],
    ["multiplier", 4, (n) => `in A[${n}], B[${n}]\nout P[${2 * n}]\nP = A * B`],
    [
      "comparator",
      4,
      (n) =>
        `in A[${n}], B[${n}]\nout less, same, more\nless = A < B\nsame = A == B\nmore = A > B`,
    ],
    [
      "shift register",
      8,
      (n) =>
        `in D\nout Q[${n}]\nkeep Q0_\nQ <= {Q[${n - 2}:0], D}`.replace(
          "keep Q0_\n",
          ""
        ),
    ],
    ["register", 8, (n) => `in D[${n}], load\nout Q[${n}]\nQ <= load ? D : Q`],
    ["decoder", 3, (n) => `in N[${n}]\nout Y[${2 ** n}]\nY = 1 << N`],
    ["multiplexer", 4, (n) => `in D[${n}], pick[${up(n)}]\nout Q\nQ = D[pick]`],
    [
      "parity",
      8,
      (n) =>
        `in D[${n}]\nout odd\nodd = odd(D)`.replace(
          "out odd\nodd =",
          "out Q\nQ ="
        ),
    ],
    [
      "counter",
      4,
      (n, to) =>
        to
          ? `in go, reset\nout N[${up(to + 1)}], last\nlast = N == ${to}\nN <= reset ? 0 : go ? (last ? 0 : N + 1) : N`
          : `in go, reset\nout N[${n}]\nN <= reset ? 0 : go ? N + 1 : N`,
    ],
    [
      "random bits",
      8,
      () =>
        `out R[8]\n# a shift register that feeds itself (taps 8, 6, 5, 4)\nR <= {R[6:0], R[7] ^ R[5] ^ R[4] ^ R[3] ^ (R == 0)}`,
    ],
    [
      "traffic light",
      0,
      () =>
        `out red, yellow, green\nkeep N[3]\nN <= N + 1\nred = N < 4\ngreen = N > 3 & N < 7\nyellow = N == 7 | N == 3`,
    ],
    ["toggle", 0, () => `in press\nout on\non <= on ^ press`],
    [
      "vote of three",
      0,
      () =>
        `A B C | Q\n0 0 x | 0\n0 x 0 | 0\nx 0 0 | 0\n1 1 x | 1\n1 x 1 | 1\nx 1 1 | 1`,
    ],
    [
      "seven segments",
      0,
      () =>
        `A B C D | a b c d e f g\n` +
        [0x7e, 0x30, 0x6d, 0x79, 0x33, 0x5b, 0x5f, 0x70, 0x7f, 0x7b]
          .map(
            (s, i) =>
              `${i.toString(2).padStart(4, "0").split("").join(" ")} | ${s.toString(2).padStart(7, "0").split("").join(" ")}`
          )
          .join("\n"),
    ],
  ];
  const ALSO = {
    mux: "multiplexer",
    alu: "",
    "7 segments": "seven segments",
    "7-segment": "seven segments",
    "seven-segment": "seven segments",
    majority: "vote of three",
    random: "random bits",
    compare: "comparator",
  };
  /** "8-bit adder", "counter to 9" → [name, the text that says it], or null */
  function words(s) {
    let t = s
      .trim()
      .toLowerCase()
      .replace(/^(an?|the)\s+/, "");
    if (/[=|\n]/.test(t)) return null;
    for (const [a, b] of Object.entries(ALSO))
      if (b && t.includes(a) && !t.includes(b)) t = t.replace(a, b);
    const k = KNOWN.find(([n]) => t.includes(n));
    if (!k) return null;
    const said = /(\d+)[- ]*(?:bits?|inputs?|in\b)/.exec(t)?.[1],
      least = k[0] === "decoder" ? 1 : 2,
      most = k[0] === "decoder" ? 5 : k[0] === "multiplier" ? 8 : 32,
      upTo = /(?:up )?to (\d+)/.exec(t)?.[1];
    // another size than was asked for would be a surprise
    if (said !== undefined && k[1] && (+said < least || +said > most))
      throw new Oops(0, `A ${k[0]} can have ${least} to ${most} bits here.`);
    if (upTo !== undefined && !(+upTo > 0 && +upTo < 2 ** 32))
      throw new Oops(0, "It has to count to 1 at least, and to less than 2³².");
    const n = Math.min(32, Math.max(least, +(said ?? k[1]))),
      to = +(upTo ?? 0),
      many = k[1] && !to && k[0] !== "random bits";
    return [
      (many
        ? `${n}-${k[0] === "multiplexer" ? "way" : "bit"} ${k[0]}`
        : to
          ? `Counter to ${to}`
          : k[0]
      ).replace(/^[a-z]/, (c) => c.toUpperCase()),
      k[2](
        k[0] === "decoder"
          ? Math.min(5, n)
          : k[0] === "multiplier"
            ? Math.min(8, n)
            : n,
        to
      ),
    ];
  }

  // ---------------------------------------------------------------- parts that conduct as told
  const FN =
    "sin cos tan exp log ln sqrt abs min max tanh sinh cosh atan sign pi".split(
      " "
    );
  /**
   * What a two-pin part lets through: a formula for the current i in amperes, by the voltage v
   * and the time t; or measured points "volts amperes", one to a line, joined by straight lines.
   */
  function law(text) {
    const rows = text
      .split(/\r?\n/)
      .map((l) => l.replace(/#.*/, "").trim())
      .filter(Boolean);
    if (!rows.length)
      throw new Oops(0, "Give a formula for i, or measured points.");
    const nums = rows.map((l) => l.split(/[\s,;]+/).map(Number));
    if (
      rows.length > 1 &&
      nums.every((r) => r.length === 2 && r.every(Number.isFinite))
    ) {
      const p = nums.sort((a, b) => a[0] - b[0]);
      if (p.some((x, i) => i && x[0] === p[i - 1][0]))
        throw new Oops(0, `Two points have the same voltage.`);
      const f = (v) => {
        let k = 1;
        while (k < p.length - 1 && v > p[k][0]) k++;
        const [a, b] = [p[k - 1], p[k]];
        return a[1] + ((b[1] - a[1]) * (v - a[0])) / (b[0] - a[0]);
      };
      return { f, points: p };
    }
    if (rows.length > 1)
      throw new Oops(0, "One formula, or two numbers in every line.");
    const e = rows[0].replace(/^i\s*(\([^)]*\))?\s*=/, "").trim(),
      seen = {};
    // only numbers, these names and arithmetic
    const bad = e.replace(/[A-Za-z_]+(?![\d.])/g, (w, at) => {
      if (/^e$/i.test(w) && /[\d.]$/.test(e.slice(0, at))) return "";
      if (w === "v" || w === "t") return (seen[w] = 1), "";
      return FN.includes(w) ? "" : "§";
    });
    const strange =
      /[^-+*/^().,\d\s<>?:=]/.test(bad) ||
      /=(?!=)/.test(bad.replace(/[<>=]=/g, ""));
    // as it is written on paper: 0.001v^3, −v², 2 sin(100t), e^{v}
    const paper = () => {
      const F =
        typeof Formula === "undefined" ? require("./formula.js") : Formula;
      try {
        const { f } = F.read(
            e
              .replace(/\{/g, "(")
              .replace(/\}/g, ")")
              .replace(/\blog\b/g, "ln")
              .replace(/(^|[^a-z])v(?![a-z])/gi, "$1p1 ")
          ),
          g = (v, t) => f(t, () => v);
        if (/p\d/i.test(e) || !Number.isFinite(g(0.1, 0.1))) return null;
        return { f: g, time: /(^|[^a-z])t(?![a-z])/i.test(e) };
      } catch {
        return null;
      }
    };
    if (strange) {
      const read = paper();
      if (read) return read;
      throw new Oops(
        0,
        `Use v (volts), t (seconds), numbers and ${FN.slice(0, 9).join(", ")}.`
      );
    }
    let f;
    try {
      f = new Function(
        "v",
        "t",
        `"use strict";const {${FN.filter((x) => x !== "ln" && x !== "pi").join(",")}}=Math,ln=Math.log,pi=Math.PI;return +(${e.replace(/\^/g, "**")});`
      );
      if (!Number.isFinite(f(0.1, 0.1))) throw 0;
    } catch {
      const read = paper();
      if (read) return read;
      throw new Oops(0, "I cannot work this formula out.");
    }
    return { f, time: !!seen.t };
  }
  return { read, run, plan, words, law, minimal, KNOWN, Oops };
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
if (typeof module !== "undefined") module.exports = Maker;
