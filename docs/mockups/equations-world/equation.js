// Reads an equation, typed plainly or as Desmos writes it (LaTeX), into a tree. The tree is differentiated
// by rule, so every slope and curvature is exact, and turned into plain functions by walking it. Text is
// never run as code.
const Equation = (() => {
  const FN = {
    sin: Math.sin,
    cos: Math.cos,
    tan: Math.tan,
    sec: (a) => 1 / Math.cos(a),
    csc: (a) => 1 / Math.sin(a),
    cot: (a) => 1 / Math.tan(a),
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
    ceil: Math.ceil,
  };
  const SAME = { asin: "arcsin", acos: "arccos", atan: "arctan", sgn: "sign" };
  const GREEK =
    "alpha beta gamma delta epsilon theta kappa lambda mu nu rho sigma tau phi omega".split(
      " "
    );
  const UNI = {
    α: "alpha",
    β: "beta",
    γ: "gamma",
    δ: "delta",
    θ: "theta",
    κ: "kappa",
    λ: "lambda",
    μ: "mu",
    ρ: "rho",
    σ: "sigma",
    τ: "tau",
    φ: "phi",
    ω: "omega",
  };
  const words = [...Object.keys(FN), ...Object.keys(SAME)].sort(
    (a, b) => b.length - a.length
  );
  const greek = [...GREEK].sort((a, b) => b.length - a.length);

  // ---------------------------------------------------------------- the tree
  const N = (v) => ({ k: "n", v }),
    V = (v) => ({ k: "v", v });
  const isN = (a, v) => a.k === "n" && (v === undefined || a.v === v);
  const add = (a, b) =>
    isN(a, 0)
      ? b
      : isN(b, 0)
        ? a
        : isN(a) && isN(b)
          ? N(a.v + b.v)
          : { k: "+", a, b };
  const neg = (a) => (isN(a) ? N(-a.v) : a.k === "neg" ? a.a : { k: "neg", a });
  const sub = (a, b) =>
    isN(b, 0)
      ? a
      : isN(a, 0)
        ? neg(b)
        : isN(a) && isN(b)
          ? N(a.v - b.v)
          : { k: "-", a, b };
  const mul = (a, b) =>
    isN(a, 0) || isN(b, 0)
      ? N(0)
      : isN(a, 1)
        ? b
        : isN(b, 1)
          ? a
          : isN(a) && isN(b)
            ? N(a.v * b.v)
            : a.k === "neg"
              ? neg(mul(a.a, b))
              : b.k === "neg"
                ? neg(mul(a, b.a))
                : isN(b)
                  ? { k: "*", a: b, b: a }
                  : { k: "*", a, b };
  const div = (a, b) =>
    isN(a, 0) && !isN(b, 0) ? N(0) : isN(b, 1) ? a : { k: "/", a, b };
  const pow = (a, b) => (isN(b, 1) ? a : isN(b, 0) ? N(1) : { k: "^", a, b });
  const fn = (f, a) => ({ k: "f", f, a });
  const pick = (tests, a, b) => ({ k: "if", tests, a, b });

  // --------------------------------------------------------------- the pieces
  function split(text) {
    if (text.length > 600) throw new Error("This equation is too long.");
    let s = text
      .replace(/[−–]/g, "-")
      .replace(/[·×⋅]/g, "*")
      .replace(/÷/g, "/")
      .replace(/²/g, "^2")
      .replace(/³/g, "^3")
      .replace(/≤/g, "<=")
      .replace(/≥/g, ">=")
      .replace(/√/g, "sqrt")
      .replace(/π/g, " pi ")
      .replace(/[′’]/g, "'")
      .replace(/\\(left|right|,|;|!|:|quad|displaystyle)(?![a-zA-Z])/g, " ")
      .replace(/\\[ ]/g, " ")
      .replace(/\\operatorname\s*\{([a-zA-Z]+)\}/g, "\\$1 ")
      .replace(/\\(?:mathrm|text)\s*\{([a-zA-Z]+)\}/g, "$1 ");
    const out = [];
    let i = 0;
    const put = (k, v) => out.push({ k, v });
    while (i < s.length) {
      const r = s.slice(i);
      let m;
      if ((m = /^\s+/.exec(r))) {
        i += m[0].length;
        continue;
      }
      if ((m = /^(\d+\.?\d*|\.\d+)(e[+-]?\d+(?![\w.]))?/i.exec(r))) {
        put("n", +m[0]);
      } else if ((m = /^\\([a-zA-Z]+)/.exec(r))) {
        const w = SAME[m[1]] ?? m[1];
        if (w === "frac" || w === "dfrac" || w === "tfrac") put("frac");
        else if (w === "cdot" || w === "times") put("*");
        else if (w === "div") put("/");
        else if (w === "le" || w === "leq") put("<=");
        else if (w === "ge" || w === "geq") put(">=");
        else if (w === "lt") put("<");
        else if (w === "gt") put(">");
        else if (w === "pi") put("n", Math.PI);
        else if (w === "dot") put("dot");
        else if (w === "varphi") put("v", "phi");
        else if (FN[w]) put("f", w);
        else if (GREEK.includes(w)) put("v", w);
        else throw new Error(`I do not know “\\${m[1]}”.`);
      } else if ((m = /^\\([{}|])/.exec(r))) {
        put(m[1] === "|" ? "|" : m[1] === "{" ? "set{" : "set}");
      } else if ((m = /^(<=|>=|[-+*/^_()[\]{}|<>=,:'])/.exec(r))) {
        put(m[0]);
      } else if (UNI[r[0]]) {
        put("v", UNI[r[0]]);
        m = [r[0]];
      } else if ((m = /^[a-zA-Z]+/.exec(r))) {
        const w = m[0],
          f = words.find((q) => w.startsWith(q)),
          h = greek.find((q) => w.startsWith(q));
        if (w.startsWith("pi")) {
          put("n", Math.PI);
          m = ["pi"];
        } else if (f) {
          put("f", SAME[f] ?? f);
          m = [f];
        } else if (h) {
          put("v", h);
          m = [h];
        } else {
          put("v", w[0]);
          m = [w[0]];
        }
      } else throw new Error(`I do not know “${r.slice(0, 10)}”.`);
      i += m[0].length;
    }
    // v_x and v_{x} are one name
    const joined = [];
    for (let j = 0; j < out.length; j++) {
      const a = out[j];
      if (a.k === "v" && out[j + 1]?.k === "_") {
        let q = j + 2,
          name = "";
        if (out[q]?.k === "{") {
          for (q++; out[q] && out[q].k !== "}"; q++) name += out[q].v ?? "";
          q++;
        } else name = String(out[q++]?.v ?? "");
        if (!name) throw new Error("Something is missing after “_”.");
        joined.push({ k: "v", v: `${a.v}_${name}` });
        j = q - 1;
      } else joined.push(a);
    }
    return joined;
  }

  // -------------------------------------------------------------- the reading
  /** functions: { f: { of: "x", tree } }, the ones the other rows define */
  function parser(s, functions) {
    let i = 0,
      bars = 0,
      deep = 0;
    const is = (k) => s[i]?.k === k;
    const need = (...k) => {
      if (!k.includes(s[i]?.k))
        throw new Error(
          k.includes(")") ? "A bracket is not closed." : "Something is missing."
        );
      return s[i++];
    };
    const starts = () =>
      i < s.length &&
      (["n", "v", "f", "(", "frac", "{", "set{", "["].includes(s[i].k) ||
        (is("|") && !bars));
    const inside = (...close) => {
      const was = bars;
      bars = 0;
      const x = sum();
      need(...close);
      bars = was;
      return x;
    };
    function sum() {
      if (++deep > 80) throw new Error("This equation is too deep.");
      let a = product();
      while (is("+") || is("-")) {
        const plus = s[i++].k === "+",
          r = product();
        a = plus ? add(a, r) : sub(a, r);
      }
      deep--;
      return a;
    }
    function product() {
      let a = signed();
      for (;;) {
        if (is("*") || is("/")) {
          const times = s[i++].k === "*",
            r = signed();
          a = times ? mul(a, r) : div(a, r);
        } else if (starts() && !restriction()) a = mul(a, power());
        else return a;
      }
    }
    /** a { … } that says where the curve is, not how much it is */
    function restriction() {
      if (!is("{") && !is("set{")) return false;
      let d = 0;
      for (let j = i; j < s.length; j++) {
        if (["{", "set{"].includes(s[j].k)) d++;
        else if (["}", "set}"].includes(s[j].k)) {
          if (--d === 0) return false;
        } else if (d === 1 && ["<", ">", "<=", ">="].includes(s[j].k))
          return true;
      }
      return false;
    }
    function signed() {
      if (is("+")) i++;
      if (!is("-")) return power();
      i++;
      return neg(signed());
    }
    function exponent() {
      // x^{2t}, x^-1, x^2
      if (is("{")) {
        i++;
        return inside("}");
      }
      return signed();
    }
    function power() {
      const b = atom();
      if (!is("^")) return b;
      i++;
      return pow(b, exponent());
    }
    function bare() {
      let a = signed();
      while (starts() && !is("f") && !restriction()) a = mul(a, power());
      return a;
    }
    function tests() {
      const out = [];
      let l = sum();
      while (["<", ">", "<=", ">="].includes(s[i]?.k)) {
        const op = s[i++].k,
          r = sum();
        out.push({ l, op, r });
        l = r;
      }
      if (!out.length)
        throw new Error("A condition such as 0 < x < 3 is missing.");
      return out;
    }
    /** {x<0: -x, x} */
    function pieces() {
      i++;
      const list = [];
      let last = null;
      for (;;) {
        const mark = i;
        let q = null;
        try {
          q = tests();
        } catch {
          i = mark;
        }
        if (q) {
          let v = N(1);
          if (is(":")) {
            i++;
            v = sum();
          }
          list.push([q, v]);
        } else last = sum();
        if (is(",") && !last) i++;
        else break;
      }
      need("}", "set}");
      return list.reduceRight((b, [q, a]) => pick(q, a, b), last ?? N(NaN));
    }
    function atom() {
      const a = s[i++];
      if (!a) throw new Error("Something is missing.");
      if (a.k === "n") return N(a.v);
      if (a.k === "frac") {
        need("{");
        const top = inside("}");
        need("{");
        return div(top, inside("}"));
      }
      if (a.k === "(") return inside(")");
      if (a.k === "[") return inside("]");
      if (a.k === "{" || a.k === "set{") {
        let q = i,
          d = 1;
        for (; q < s.length && d; q++) {
          if (["{", "set{"].includes(s[q].k)) d++;
          else if (["}", "set}"].includes(s[q].k)) d--;
          else if (d === 1 && s[q].k === ":") {
            i--;
            return pieces();
          }
        }
        return inside("}", "set}");
      }
      if (a.k === "|") {
        bars++;
        const x = sum();
        need("|");
        bars--;
        return fn("abs", x);
      }
      if (a.k === "v") {
        if (a.v === "e") return N(Math.E);
        const f = functions[a.v];
        if (f && is("'")) {
          // f'(2x): the derivative of f, taken at 2x
          let d = f.tree;
          for (; is("'"); i++) d = diff(d, f.of);
          need("(");
          return put(d, { [f.of]: inside(")") });
        }
        if (f && is("(")) {
          i++;
          return put(f.tree, { [f.of]: inside(")") });
        }
        return V(a.v);
      }
      if (a.k === "f") {
        let name = a.v,
          e = null,
          root = null;
        if (name === "sqrt" && is("[")) {
          i++;
          root = inside("]");
        }
        if (is("^")) {
          i++;
          e = exponent();
          if (isN(e, -1)) {
            const back = { sin: "arcsin", cos: "arccos", tan: "arctan" }[name];
            if (!back) throw new Error(`Write 1/${name}, or its own name.`);
            name = back;
            e = null;
          }
        }
        let of;
        if (is("(")) {
          i++;
          of = inside(")");
        } else if (is("{") && name === "sqrt") {
          i++;
          of = inside("}");
        } else of = bare();
        const x = root ? pow(of, div(N(1), root)) : fn(name, of);
        return e === null ? x : pow(x, e);
      }
      throw new Error(`“${a.k}” is not expected here.`);
    }
    return {
      sum,
      tests,
      is,
      need,
      get i() {
        return i;
      },
      set i(v) {
        i = v;
      },
      end: () => i >= s.length,
      restriction,
    };
  }

  /** the names a tree uses */
  function names(a, out = new Set()) {
    if (!a) return out;
    if (a.k === "v") out.add(a.v);
    if (a.a) names(a.a, out);
    if (a.b) names(a.b, out);
    for (const q of a.tests ?? []) {
      names(q.l, out);
      names(q.r, out);
    }
    return out;
  }
  /** the tree with other trees in place of some names */
  function put(a, by) {
    if (a.k === "n") return a;
    if (a.k === "v") return Object.hasOwn(by, a.v) ? by[a.v] : a;
    const p = a.a && put(a.a, by),
      q = a.b && put(a.b, by);
    if (a.k === "+") return add(p, q);
    if (a.k === "-") return sub(p, q);
    if (a.k === "*") return mul(p, q);
    if (a.k === "/") return div(p, q);
    if (a.k === "^") return pow(p, q);
    if (a.k === "neg") return neg(p);
    if (a.k === "f") return fn(a.f, p);
    return pick(
      a.tests.map((c) => ({ l: put(c.l, by), op: c.op, r: put(c.r, by) })),
      p,
      q
    );
  }

  /** the derivative of a by the name x, by the rules of calculus */
  function diff(a, x) {
    if (!names(a).has(x)) return N(0);
    switch (a.k) {
      case "v":
        return N(1);
      case "+":
        return add(diff(a.a, x), diff(a.b, x));
      case "-":
        return sub(diff(a.a, x), diff(a.b, x));
      case "neg":
        return neg(diff(a.a, x));
      case "*":
        return add(mul(diff(a.a, x), a.b), mul(a.a, diff(a.b, x)));
      case "/":
        return names(a.b).has(x)
          ? div(
              sub(mul(diff(a.a, x), a.b), mul(a.a, diff(a.b, x))),
              pow(a.b, N(2))
            )
          : div(diff(a.a, x), a.b);
      case "^": {
        if (!names(a.b).has(x)) {
          const less =
            a.b.k === "/" && isN(a.b.a) && isN(a.b.b)
              ? div(N(a.b.a.v - a.b.b.v), a.b.b)
              : sub(a.b, N(1));
          return mul(mul(a.b, pow(a.a, less)), diff(a.a, x));
        }
        const l = names(a.a).size ? fn("ln", a.a) : N(Math.log(a.a.v));
        if (!names(a.a).has(x))
          return mul(mul(a, isN(a.a) ? l : fn("ln", a.a)), diff(a.b, x));
        return mul(a, diff(mul(a.b, fn("ln", a.a)), x));
      }
      case "if":
        return pick(a.tests, diff(a.a, x), diff(a.b, x));
    }
    const u = a.a,
      one = N(1),
      two = N(2);
    const outer = {
      sin: () => fn("cos", u),
      cos: () => neg(fn("sin", u)),
      tan: () => div(one, pow(fn("cos", u), two)),
      sec: () => mul(fn("sec", u), fn("tan", u)),
      csc: () => neg(mul(fn("csc", u), fn("cot", u))),
      cot: () => neg(div(one, pow(fn("sin", u), two))),
      arcsin: () => div(one, fn("sqrt", sub(one, pow(u, two)))),
      arccos: () => neg(div(one, fn("sqrt", sub(one, pow(u, two))))),
      arctan: () => div(one, add(one, pow(u, two))),
      sinh: () => fn("cosh", u),
      cosh: () => fn("sinh", u),
      tanh: () => div(one, pow(fn("cosh", u), two)),
      exp: () => a,
      ln: () => div(one, u),
      log: () => div(N(1 / Math.LN10), u),
      sqrt: () => div(one, mul(two, a)),
      abs: () => fn("sign", u),
      sign: () => N(0),
      floor: () => N(0),
      ceil: () => N(0),
    }[a.f]();
    return mul(outer, diff(u, x));
  }

  // ------------------------------------------------------ to a plain function
  const odd = (v) => Number.isInteger(v) && Math.abs(v % 2) === 1;
  /** at(env): env is an array, slots says at which place of it each name stands */
  function compile(a, slots) {
    if (a.k === "n") {
      const v = a.v;
      return () => v;
    }
    if (a.k === "v") {
      const j = slots.get(a.v);
      if (j === undefined) throw new Error(`“${show(a)}” has no value.`);
      return (e) => e[j];
    }
    if (a.k === "if") {
      const all = a.tests.map(({ l, op, r }) => {
          const p = compile(l, slots),
            q = compile(r, slots);
          return op === "<"
            ? (e) => p(e) < q(e)
            : op === ">"
              ? (e) => p(e) > q(e)
              : op === "<="
                ? (e) => p(e) <= q(e)
                : (e) => p(e) >= q(e);
        }),
        x = compile(a.a, slots),
        y = compile(a.b, slots);
      return (e) => (all.every((c) => c(e)) ? x(e) : y(e));
    }
    const p = compile(a.a, slots);
    if (a.k === "neg") return (e) => -p(e);
    if (a.k === "f") {
      const f = FN[a.f];
      return (e) => f(p(e));
    }
    if (a.k === "^") {
      if (isN(a.b, 2))
        return (e) => {
          const v = p(e);
          return v * v;
        };
      if (isN(a.b, 3))
        return (e) => {
          const v = p(e);
          return v * v * v;
        };
      // the real root of a negative number, as Desmos draws x^(1/3)
      if (a.b.k === "/" && isN(a.b.a) && isN(a.b.b) && odd(a.b.b.v)) {
        const n = a.b.a.v / a.b.b.v,
          o = odd(a.b.a.v);
        return (e) => {
          const v = p(e);
          return v < 0 ? (o ? -1 : 1) * (-v) ** n : v ** n;
        };
      }
    }
    const q = compile(a.b, slots);
    if (a.k === "+") return (e) => p(e) + q(e);
    if (a.k === "-") return (e) => p(e) - q(e);
    if (a.k === "*") return (e) => p(e) * q(e);
    if (a.k === "/") return (e) => p(e) / q(e);
    return (e) => p(e) ** q(e);
  }

  // ------------------------------------------------------- as a textbook sets it
  const number = (v) => {
    if (v === Math.PI) return "\\pi";
    if (v === Math.E) return "e";
    const s = String(+v.toPrecision(6));
    const m = /^(.*)e([+-]\d+)$/.exec(s);
    return m ? `${m[1]}\\cdot10^{${+m[2]}}` : s;
  };
  const name = (v) => {
    const [a, b] = v.split("_"),
      l = GREEK.includes(a) ? `\\${a}` : a;
    return b ? `${l}_{${b}}` : l;
  };
  const RANK = { "+": 1, "-": 1, neg: 1, "*": 2, "/": 5, "^": 4 };
  const rank = (a) =>
    a.k === "n" ? (a.v < 0 ? 1 : 5) : a.k === "f" ? 3 : (RANK[a.k] ?? 5);
  const OPS = { "<=": "\\le ", ">=": "\\ge ", "<": "<", ">": ">" };
  const showTests = (q) =>
    show(q[0].l) + q.map((c) => OPS[c.op] + show(c.r)).join("");
  function show(a) {
    const br = (x, r) => (rank(x) < r ? `\\left(${show(x)}\\right)` : show(x));
    switch (a.k) {
      case "n":
        return number(a.v);
      case "v":
        return name(a.v);
      case "+":
        return `${show(a.a)}+${br(a.b, a.b.k === "neg" || isN(a.b) ? 2 : 1)}`;
      case "-":
        return `${show(a.a)}-${br(a.b, 2)}`;
      case "neg":
        return `-${br(a.a, 2)}`;
      case "*": {
        const l = br(a.a, 2),
          r = br(a.b, 2);
        return /^[\d.]/.test(r) || (a.a.k === "f" && a.b.k !== "f")
          ? `${l}\\cdot ${r}`
          : `${l}${/[a-z]$/i.test(l) && /^[a-z]/i.test(r) ? " " : ""}${r}`;
      }
      case "/":
        return `\\frac{${show(a.a)}}{${show(a.b)}}`;
      case "^":
        return a.a.k === "f" && a.a.f !== "sqrt" && a.a.f !== "abs"
          ? `\\left(${show(a.a)}\\right)^{${show(a.b)}}`
          : `${br(a.a, 5)}^{${show(a.b)}}`;
      case "if":
        return `\\left\\{${showTests(a.tests)}:${show(a.a)}${isN(a.b) && Number.isNaN(a.b.v) ? "" : `,\\ ${show(a.b)}`}\\right\\}`;
    }
    if (a.f === "sqrt") return `\\sqrt{${show(a.a)}}`;
    if (a.f === "abs") return `\\left|${show(a.a)}\\right|`;
    const f = ["sign", "ceil", "floor"].includes(a.f)
      ? `\\operatorname{${a.f}}`
      : `\\${a.f}`;
    return `${f}\\left(${show(a.a)}\\right)`;
  }

  // ------------------------------------------------------------- a whole row
  /**
   * What a row says. shape is
   *   "y"      y = f(x), or an expression of x      { tree }
   *   "x"      x = g(y)                             { tree }
   *   "point"  (X, Y)                               { X, Y, of: the name that runs along it }
   *   "F"      F(x, y) = 0                          { tree }
   *   "value"  name = expression                    { tree, name, rate: is it d name/dt }
   * where: the conditions in { }.
   */
  function row(text, functions = {}) {
    const s = split(text);
    if (!s.length) throw new Error("Type an equation.");
    let left = null,
      from = 0;
    // the equals sign outside every bracket
    let d = 0,
      eq = -1;
    s.forEach((q, j) => {
      if (["(", "{", "set{", "["].includes(q.k)) d++;
      else if ([")", "}", "set}", "]"].includes(q.k)) d--;
      else if (q.k === "=" && !d) {
        if (eq >= 0) throw new Error("There are two equals signs.");
        eq = j;
      }
    });
    let named = null,
      of = null,
      rate = false;
    if (eq === 0) throw new Error("Something is missing before “=”.");
    if (eq > 0) {
      const l = s.slice(0, eq),
        k = l.map((q) => q.k).join(" "),
        v = l.map((q) => q.v);
      from = eq + 1;
      if (k === "v") named = v[0];
      else if (k === "v ( v )") {
        named = v[0];
        of = v[2];
      } else if (k === "v ( v , v )") {
        named = v[0];
        of = v[2];
      } else if (k === "v '" || k === "v ' ( v )") {
        named = v[0];
        rate = true;
      } else if (k === "dot v" || k === "dot { v }") {
        named = v[k === "dot v" ? 1 : 2];
        rate = true;
      } else if (
        (k === "v v / v v" && v[0] === "d" && v[3] === "d" && v[4] === "t") ||
        (k === "frac { v v } { v v }" &&
          v[2] === "d" &&
          v[6] === "d" &&
          v[7] === "t")
      ) {
        named = k[0] === "v" ? v[1] : v[3];
        rate = true;
      } else left = l;
      // F(x, y) = 0 and x = y² + … with y on both sides are curves, not names
    }
    const p = parser(s.slice(from), functions);
    const where = [];
    const rest = () => {
      while (!p.end()) {
        if (!p.restriction()) throw new Error("There is something left over.");
        p.i++;
        where.push(...p.tests());
        p.need("}", "set}");
      }
    };
    // a point: ( … , … )
    const r = s.slice(from);
    if (r[0]?.k === "(") {
      let dd = 0,
        comma = -1,
        close = -1;
      for (let j = 0; j < r.length; j++) {
        if (["(", "{", "[", "set{"].includes(r[j].k)) dd++;
        else if ([")", "}", "]", "set}"].includes(r[j].k)) {
          if (--dd === 0) {
            close = j;
            break;
          }
        } else if (r[j].k === "," && dd === 1) comma = j;
      }
      if (comma > 0) {
        const X = whole(r.slice(1, comma), functions),
          Y = whole(r.slice(comma + 1, close), functions);
        p.i = close + 1;
        rest();
        const all = names(X);
        names(Y, all);
        // Desmos runs t along such a curve. With u in it, u runs along it and t is the time.
        return {
          shape: "point",
          X,
          Y,
          of: all.has("u") ? "u" : "t",
          named,
          where,
        };
      }
    }
    const tree = p.sum();
    rest();
    if (left)
      return { shape: "F", tree: sub(whole(left, functions), tree), where };
    const uses = names(tree);
    if (named === "y" && !of && !rate)
      return uses.has("y")
        ? { shape: "F", tree: sub(V("y"), tree), where }
        : { shape: "y", tree, where };
    if (named === "x" && !of && !rate)
      return uses.has("x")
        ? { shape: "F", tree: sub(V("x"), tree), where }
        : { shape: uses.has("y") || !uses.size ? "x" : "x", tree, where };
    if (named === null)
      return uses.has("y")
        ? { shape: "value", tree, name: null, where }
        : { shape: "y", tree, where, unnamed: true };
    if (of === "x" && !rate)
      return { shape: "y", tree, where, name: named, of };
    return { shape: "value", tree, name: named, of, rate, where };
  }
  function whole(s, functions) {
    const p = parser(s, functions),
      a = p.sum();
    if (!p.end()) throw new Error("There is something left over.");
    return a;
  }
  /** the row as a textbook sets it */
  function showRow(r) {
    // 0 < x and x < 3 that were typed as one are shown as one
    const chains = [];
    for (const c of r.where)
      if (chains.at(-1)?.at(-1).r === c.l) chains.at(-1).push(c);
      else chains.push([c]);
    const w = chains.length
      ? `\\ \\left\\{${chains.map((c) => showTests(c)).join(",\\ ")}\\right\\}`
      : "";
    if (r.shape === "point")
      return `${r.named ? `${name(r.named)}=` : ""}\\left(${show(r.X)},\\ ${show(r.Y)}\\right)${w}`;
    if (r.shape === "F") {
      const t = r.tree;
      return t.k === "-" ? `${show(t.a)}=${show(t.b)}${w}` : `${show(t)}=0${w}`;
    }
    const l =
      r.shape === "x"
        ? "x"
        : r.shape === "y"
          ? r.name
            ? `${name(r.name)}\\left(x\\right)`
            : "y"
          : r.rate
            ? `\\frac{d${name(r.name)}}{dt}`
            : r.name
              ? name(r.name) + (r.of ? `\\left(${name(r.of)}\\right)` : "")
              : "";
    return `${l ? `${l}=` : ""}${show(r.tree)}${w}`;
  }
  return {
    row,
    showRow,
    show,
    name,
    diff,
    compile,
    names,
    put,
    tree: { N, V, add, sub, mul, div, neg, isN },
  };
})();
if (typeof module !== "undefined") module.exports = Equation;
