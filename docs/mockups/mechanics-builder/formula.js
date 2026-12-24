// A formula of the time, typed to be drawn beside what was measured: "cos(2t)", "1.85 sin(2pi t - 1.19)",
// "p1 - cos 2t" for how far probe 1 is from it. It is read here and becomes plain functions: text that
// comes with an opened file is never run as code.
const Formula = (() => {
  const FN = {
    sin: Math.sin,
    cos: Math.cos,
    tan: Math.tan,
    asin: Math.asin,
    acos: Math.acos,
    atan: Math.atan,
    arcsin: Math.asin,
    arccos: Math.acos,
    arctan: Math.atan,
    sinh: Math.sinh,
    cosh: Math.cosh,
    tanh: Math.tanh,
    exp: Math.exp,
    ln: Math.log,
    log: Math.log10,
    sqrt: Math.sqrt,
    abs: Math.abs,
    sign: Math.sign,
    floor: Math.floor,
  };
  const names = Object.keys(FN).sort((a, b) => b.length - a.length),
    word = new RegExp(
      `^(?:(\\d+\\.?\\d*(?:e[+-]?\\d+(?![\\w.]))?|\\.\\d+(?:e[+-]?\\d+(?![\\w.]))?)|(${names.join("|")})(?![a-z])|(pi|π)|p(\\d+)|([te])(?![a-z]{2})|([-+*/^()|])|(√))`,
      "i"
    );
  /** the text in pieces: [kind, value, place] */
  function split(text) {
    if (text.length > 300) throw new Error("This formula is too long.");
    const out = [];
    let i = 0;
    const s = text
      .replace(/[−–]/g, "-")
      .replace(/[·×⋅]/g, "*")
      .replace(/÷/g, "/")
      .replace(/²/g, "^2")
      .replace(/³/g, "^3");
    while (i < s.length) {
      if (/\s/.test(s[i])) {
        i++;
        continue;
      }
      const m = word.exec(s.slice(i));
      if (!m) throw new Error(`I do not know “${s.slice(i, i + 12)}”.`);
      const [all, num, fn, pi, probe, letter, sign, root] = m;
      if (num) out.push(["n", +num]);
      else if (fn) out.push(["f", FN[fn.toLowerCase()]]);
      else if (root) out.push(["f", Math.sqrt]);
      else if (pi) out.push(["n", Math.PI]);
      else if (probe) out.push(["p", +probe]);
      else if (letter)
        out.push(letter.toLowerCase() === "t" ? ["t"] : ["n", Math.E]);
      else out.push([sign]);
      i += all.length;
    }
    return out;
  }
  /**
   * { f(t, read), probes }: read(k) is the value of probe k. Powers bind tightest and from the
   * right, −x² is −(x²), and a function without brackets takes what is multiplied after it, as
   * it is written: cos 2t is cos(2t).
   */
  function read(text) {
    const s = split(text),
      probes = new Set();
    let i = 0,
      bars = 0, // inside | |, where the next one closes
      deep = 0;
    const is = (k) => s[i]?.[0] === k;
    const starts = () =>
      i < s.length &&
      (["n", "t", "p", "f", "("].includes(s[i][0]) || (is("|") && !bars));
    const need = (k) => {
      if (!is(k))
        throw new Error(
          k === ")" ? "A bracket is not closed." : "Something is missing."
        );
      i++;
    };
    function sum() {
      if (++deep > 60) throw new Error("This formula is too deep.");
      let a = product();
      while (is("+") || is("-")) {
        const plus = s[i++][0] === "+",
          l = a,
          r = product();
        a = plus ? (t, p) => l(t, p) + r(t, p) : (t, p) => l(t, p) - r(t, p);
      }
      deep--;
      return a;
    }
    function product() {
      let a = signed();
      for (;;) {
        const l = a;
        if (is("*") || is("/")) {
          const times = s[i++][0] === "*",
            r = signed();
          a = times ? (t, p) => l(t, p) * r(t, p) : (t, p) => l(t, p) / r(t, p);
        } else if (starts()) {
          const r = power();
          a = (t, p) => l(t, p) * r(t, p);
        } else return a;
      }
    }
    function signed() {
      if (is("+")) i++;
      if (!is("-")) return power();
      i++;
      const x = signed();
      return (t, p) => -x(t, p);
    }
    function power() {
      const b = atom();
      if (!is("^")) return b;
      i++;
      const e = signed();
      return (t, p) => b(t, p) ** e(t, p);
    }
    /** what a function without brackets is taken of: 2t, ωt, not what is added */
    function bare() {
      let a = signed();
      while (starts() && !is("f")) {
        const l = a,
          r = power();
        a = (t, p) => l(t, p) * r(t, p);
      }
      return a;
    }
    /** up to the closing bracket; a | in there opens a new one */
    function inside() {
      const was = bars;
      bars = 0;
      const x = sum();
      need(")");
      bars = was;
      return x;
    }
    function atom() {
      const [k, v] = s[i++] ?? [];
      if (k === "n") return () => v;
      if (k === "t") return (t) => t;
      if (k === "p") {
        probes.add(v);
        return (t, p) => p(v);
      }
      if (k === "(") {
        const x = inside();
        return x;
      }
      if (k === "|") {
        bars++;
        const x = sum();
        need("|");
        bars--;
        return (t, p) => Math.abs(x(t, p));
      }
      if (k === "f") {
        let e = null;
        if (is("^")) {
          // sin² t; sin⁻¹ would mean something else, so it is not taken
          i++;
          const n = s[i++];
          if (n?.[0] !== "n") throw new Error("Write arcsin, or a bracket.");
          e = n[1];
        }
        const x = is("(") ? (i++, inside()) : null;
        const of = x ?? bare();
        return e === null ? (t, p) => v(of(t, p)) : (t, p) => v(of(t, p)) ** e;
      }
      throw new Error("Something is missing.");
    }
    if (!s.length) throw new Error("Type a formula of t.");
    const f = sum();
    if (i < s.length) throw new Error("There is something left over.");
    return { f, probes: [...probes] };
  }
  /** the same text when the probes have new numbers: `to(k)` is the new one of k */
  const renumber = (text, to) =>
    text.replace(/(^|[^a-z])p(\d+)/gi, (_, a, k) => `${a}p${to(+k)}`);
  return { read, renumber };
})();
if (typeof module !== "undefined") module.exports = Formula;
