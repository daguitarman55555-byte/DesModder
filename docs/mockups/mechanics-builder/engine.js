"use strict";
var MechEngine = (() => {
  var __defProp = Object.defineProperty;
  var __getOwnPropDesc = Object.getOwnPropertyDescriptor;
  var __getOwnPropNames = Object.getOwnPropertyNames;
  var __hasOwnProp = Object.prototype.hasOwnProperty;
  var __export = (target, all) => {
    for (var name in all)
      __defProp(target, name, { get: all[name], enumerable: true });
  };
  var __copyProps = (to, from, except, desc) => {
    if ((from && typeof from === "object") || typeof from === "function") {
      for (let key of __getOwnPropNames(from))
        if (!__hasOwnProp.call(to, key) && key !== except)
          __defProp(to, key, {
            get: () => from[key],
            enumerable:
              !(desc = __getOwnPropDesc(from, key)) || desc.enumerable,
          });
    }
    return to;
  };
  var __toCommonJS = (mod) =>
    __copyProps(__defProp({}, "__esModule", { value: true }), mod);

  // engine.ts
  var engine_exports = {};
  __export(engine_exports, {
    Expr: () => Expr,
    PARTS: () => PARTS,
    accel: () => accel,
    add: () => add,
    compile: () => compile,
    cos: () => cos,
    d: () => d,
    derive: () => derive,
    dt: () => dt,
    fr: () => fr,
    impulse: () => impulse,
    latex: () => latex,
    modes: () => modes,
    mul: () => mul,
    neg: () => neg,
    num: () => num,
    numeric: () => numeric,
    rk4: () => rk4,
    scale: () => scale,
    sin: () => sin,
    solve: () => solve,
    sq: () => sq,
    sub: () => sub,
    sym: () => sym,
  });
  var gcd = (a, b) => {
    a = Math.abs(a);
    b = Math.abs(b);
    while (b) [a, b] = [b, a % b];
    return a || 1;
  };
  var fr = (n, d2 = 1) => {
    if (d2 < 0) [n, d2] = [-n, -d2];
    const g = gcd(n, d2);
    return [n / g, d2 / g];
  };
  var fadd = (a, b) => fr(a[0] * b[1] + b[0] * a[1], a[1] * b[1]);
  var fmul = (a, b) => fr(a[0] * b[0], a[1] * b[1]);
  var fval = (a) => a[0] / a[1];
  var fromFloat = (x) => fr(Math.round(x * 1e3), 1e3);
  var monoKey = (m) =>
    Object.keys(m)
      .sort()
      .map((s) => `${s}^${m[s]}`)
      .join("*");
  var trigKey = (k, f) =>
    k === "1"
      ? "1"
      : `${k}:${Object.keys(f)
          .sort()
          .map((s) => `${s}*${f[s]}`)
          .join("+")}`;
  var Expr = class {
    constructor() {
      this.t = /* @__PURE__ */ new Map();
    }
    get terms() {
      return [...this.t.values()];
    }
    isZero() {
      return this.t.size === 0;
    }
  };
  function put(e, term) {
    if (term.c[0] === 0) return;
    const key = `${monoKey(term.m)}|${trigKey(term.k, term.f)}`;
    const old = e.t.get(key);
    if (!old) {
      e.t.set(key, term);
      return;
    }
    const c = fadd(old.c, term.c);
    if (c[0] === 0) e.t.delete(key);
    else e.t.set(key, { ...old, c });
  }
  function normTrig(k, f) {
    if (k === "1") return { k, f: {}, sign: 1 };
    const keys = Object.keys(f)
      .filter((s) => f[s] !== 0)
      .sort();
    if (keys.length === 0) return k === "c" ? { k: "1", f: {}, sign: 1 } : null;
    const flip = f[keys[0]] < 0 ? -1 : 1;
    const out = {};
    for (const s of keys) out[s] = flip * f[s];
    return { k, f: out, sign: k === "s" ? flip : 1 };
  }
  function combine(a, b, s) {
    const out = { ...a };
    for (const key of Object.keys(b)) out[key] = (out[key] ?? 0) + s * b[key];
    return out;
  }
  function trigMul(a, b) {
    if (a.k === "1") return [{ c: fr(1), k: b.k, f: b.f }];
    if (b.k === "1") return [{ c: fr(1), k: a.k, f: a.f }];
    const plus = combine(a.f, b.f, 1);
    const minus = combine(a.f, b.f, -1);
    const h = fr(1, 2);
    const nh = fr(-1, 2);
    if (a.k === "c" && b.k === "c")
      return [
        { c: h, k: "c", f: minus },
        { c: h, k: "c", f: plus },
      ];
    if (a.k === "s" && b.k === "s")
      return [
        { c: h, k: "c", f: minus },
        { c: nh, k: "c", f: plus },
      ];
    if (a.k === "s")
      return [
        { c: h, k: "s", f: plus },
        { c: h, k: "s", f: minus },
      ];
    return [
      { c: h, k: "s", f: plus },
      { c: nh, k: "s", f: minus },
    ];
  }
  function putTrig(e, c, m, k, f) {
    const n = normTrig(k, f);
    if (!n) return;
    put(e, { c: fmul(c, fr(n.sign)), m, k: n.k, f: n.f });
  }
  var num = (n) => {
    const e = new Expr();
    put(e, {
      c: typeof n === "number" ? fromFloat(n) : n,
      m: {},
      k: "1",
      f: {},
    });
    return e;
  };
  var sym = (s, power = 1) => {
    const e = new Expr();
    put(e, { c: fr(1), m: { [s]: power }, k: "1", f: {} });
    return e;
  };
  var cos = (angle) => {
    const e = new Expr();
    put(e, { c: fr(1), m: {}, k: "c", f: { [angle]: 1 } });
    return e;
  };
  var sin = (angle) => {
    const e = new Expr();
    put(e, { c: fr(1), m: {}, k: "s", f: { [angle]: 1 } });
    return e;
  };
  function add(...xs) {
    const e = new Expr();
    for (const x of xs) for (const t of x.terms) put(e, t);
    return e;
  }
  function scale(x, c) {
    const k = typeof c === "number" ? fromFloat(c) : c;
    const e = new Expr();
    for (const t of x.terms) put(e, { ...t, c: fmul(t.c, k) });
    return e;
  }
  var neg = (x) => scale(x, fr(-1));
  var sub = (a, b) => add(a, neg(b));
  function mul(...xs) {
    let acc = num(1);
    for (const x of xs) {
      const e = new Expr();
      for (const a of acc.terms)
        for (const b of x.terms) {
          const m = { ...a.m };
          for (const s of Object.keys(b.m)) {
            m[s] = (m[s] ?? 0) + b.m[s];
            if (m[s] === 0) delete m[s];
          }
          for (const p of trigMul(a, b))
            putTrig(e, fmul(fmul(a.c, b.c), p.c), m, p.k, p.f);
        }
      acc = e;
    }
    return acc;
  }
  var sq = (x) => mul(x, x);
  function d(e, s) {
    const out = new Expr();
    for (const t of e.terms) {
      const p = t.m[s];
      if (p) {
        const m = { ...t.m, [s]: p - 1 };
        if (m[s] === 0) delete m[s];
        put(out, { ...t, c: fmul(t.c, fr(p)), m });
      }
      const n = t.f[s];
      if (n && t.k !== "1") {
        putTrig(
          out,
          fmul(t.c, fr(t.k === "c" ? -n : n)),
          { ...t.m },
          t.k === "c" ? "s" : "c",
          { ...t.f }
        );
      }
    }
    return out;
  }
  function dt(e, coords) {
    const parts = [];
    for (const c of coords) {
      parts.push(mul(d(e, c.q), sym(c.w)));
      parts.push(mul(d(e, c.w), sym(c.z)));
    }
    return add(...parts);
  }
  function dropConstants(e, coords) {
    const names = new Set(coords.flatMap((c) => [c.q, c.w, c.z]));
    const out = new Expr();
    for (const t of e.terms)
      if (Object.keys(t.m).some((s) => names.has(s)) || Object.keys(t.f).length)
        put(out, t);
    return out;
  }
  function withoutSymbols(e, names) {
    const out = new Expr();
    for (const t of e.terms)
      if (!Object.keys(t.m).some((s) => names.has(s))) put(out, t);
    return out;
  }
  function sortSyms(ss, P) {
    return ss.sort((a, b) => P.rank(a) - P.rank(b) || P.order(a) - P.order(b));
  }
  function powLatex(s, p) {
    if (p === 1) return s;
    const base = s.includes("\\dot") || s.includes("\\ddot") ? `{${s}}` : s;
    return `${base}^{${p}}`;
  }
  function trigLatex(k, f, P) {
    if (k === "1") return "";
    const keys = sortSyms(Object.keys(f), P);
    let arg = "";
    keys.forEach((s, i) => {
      const n = f[s];
      const sign = n < 0 ? "-" : i ? "+" : "";
      const mag = Math.abs(n) === 1 ? "" : String(Math.abs(n));
      arg += `${sign}${mag}${s}`;
    });
    const single = keys.length === 1 && Math.abs(f[keys[0]]) === 1;
    return `\\${k === "c" ? "cos" : "sin"}${single ? " " + arg : `\\left(${arg}\\right)`}`;
  }
  function monoLatex(c, m, P, tail = "") {
    const upNames = sortSyms(
      Object.keys(m).filter((s) => m[s] > 0),
      P
    );
    const downNames = sortSyms(
      Object.keys(m).filter((s) => m[s] < 0),
      P
    );
    const up = upNames.map((s) => powLatex(s, m[s])).join("");
    const down = downNames.map((s) => powLatex(s, -m[s])).join("");
    const [n, dd] = c;
    const sign = n < 0 ? "-" : "";
    const top = `${Math.abs(n) === 1 && (up || tail) ? "" : Math.abs(n)}${up}`;
    if (!down && dd === 1) return `${sign}${top}${tail}`;
    const bottom = `${dd === 1 ? "" : dd}${down}`;
    return `${sign}\\frac{${top || "1"}}{${bottom}}${tail}`;
  }
  function commonFactor(ts) {
    let n = 0;
    let dd = 1;
    for (const t of ts) {
      n = gcd(n, t.c[0]);
      dd = (dd * t.c[1]) / gcd(dd, t.c[1]);
    }
    const lead = ts[0].c[0] < 0 ? -1 : 1;
    const m = {};
    for (const s of Object.keys(ts[0].m)) {
      let p = ts[0].m[s];
      let everywhere = true;
      for (const t of ts) {
        const q = t.m[s];
        if (q === void 0 || Math.sign(q) !== Math.sign(p)) {
          everywhere = false;
          break;
        }
        p = p > 0 ? Math.min(p, q) : Math.max(p, q);
      }
      if (everywhere) m[s] = p;
    }
    return { c: fr(lead * n, dd), m };
  }
  function latex(e, P, opts = {}) {
    if (e.isZero()) return "0";
    const groups = /* @__PURE__ */ new Map();
    for (const t of e.terms) {
      const kin = {};
      const rest = {};
      for (const s of Object.keys(t.m))
        (P.rank(s) >= 2 ? kin : rest)[s] = t.m[s];
      const key = `${monoKey(kin)}|${trigKey(t.k, t.f)}`;
      let g = groups.get(key);
      if (!g) groups.set(key, (g = { kin, k: t.k, f: t.f, ts: [] }));
      g.ts.push({ c: t.c, m: rest, k: "1", f: {} });
    }
    const acc = opts.orderByAcc ?? [];
    const score = (g) => {
      const ks = Object.keys(g.kin);
      const a = ks.find((s) => P.rank(s) === 3);
      if (a) return acc.indexOf(a) + (g.k === "1" ? 0 : 0.5);
      if (ks.length) return 100 + Math.min(...ks.map((s) => P.order(s))) / 1e3;
      return 200 + (g.k === "1" ? 0 : 1);
    };
    const list = [...groups.values()].sort((a, b) => score(a) - score(b));
    let out = "";
    list.forEach((g, i) => {
      const ts = g.ts.sort((a, b) => {
        const ra = Math.max(-1, ...Object.keys(a.m).map((s) => P.rank(s)));
        const rb = Math.max(-1, ...Object.keys(b.m).map((s) => P.rank(s)));
        return rb - ra || Object.keys(b.m).length - Object.keys(a.m).length;
      });
      const tail =
        trigLatex(g.k, g.f, P) +
        sortSyms(Object.keys(g.kin), P)
          .map((s) => powLatex(s, g.kin[s]))
          .join("");
      let piece;
      if (ts.length === 1) piece = monoLatex(ts[0].c, ts[0].m, P, tail);
      else {
        const cf = commonFactor(ts);
        const inner = ts
          .map((t, j) => {
            const m = { ...t.m };
            for (const s2 of Object.keys(cf.m)) {
              m[s2] -= cf.m[s2];
              if (m[s2] === 0) delete m[s2];
            }
            const c = fr(t.c[0] * cf.c[1], t.c[1] * cf.c[0]);
            const s = monoLatex(c, m, P);
            return j && !s.startsWith("-") ? `+${s}` : s;
          })
          .join("");
        piece = monoLatex(cf.c, cf.m, P, `\\left(${inner}\\right)${tail}`);
      }
      out += i && !piece.startsWith("-") ? `+${piece}` : piece;
    });
    return out;
  }
  function compile(e, sys) {
    const where = /* @__PURE__ */ new Map();
    sys.coords.forEach((c, i) => {
      where.set(c.q, `q[${i}]`);
      where.set(c.w, `w[${i}]`);
      where.set(c.z, `z[${i}]`);
    });
    sys.params.forEach((p, i) => where.set(p.key, `p[${i}]`));
    const at = (s) => {
      const v = where.get(s);
      if (!v) throw new Error(`unbound symbol ${s}`);
      return v;
    };
    const code = e.terms
      .map((t) => {
        const f = [String(fval(t.c))];
        for (const s of Object.keys(t.m))
          f.push(t.m[s] === 1 ? at(s) : `Math.pow(${at(s)},${t.m[s]})`);
        if (t.k !== "1")
          f.push(
            `Math.${t.k === "c" ? "cos" : "sin"}(${Object.keys(t.f)
              .map((s) => `${t.f[s]}*${at(s)}`)
              .join("+")})`
          );
        return f.join("*");
      })
      .join("+");
    return new Function("q", "w", "z", "p", `return ${code || "0"};`);
  }
  var geo = (label, def, min) => ({
    label,
    unit: "m",
    sym: () => "",
    def,
    min,
    draw: true,
  });
  var mount = {
    ox: { ...geo("mount x on the cart", 0), sym: (n) => `\\xi_{${n}}` },
    oy: { ...geo("mount y on the cart", 0), sym: (n) => `\\eta_{${n}}` },
  };
  var fluid = {
    beta: {
      label: "displaced water mass",
      unit: "kg",
      sym: (n) => `\\beta_{${n}}`,
      def: 0,
      structural: true,
      min: 0,
    },
    mA: {
      label: "added mass",
      unit: "kg",
      sym: (n) => `m_{A${n}}`,
      def: 0,
      structural: true,
      min: 0,
    },
    bf: {
      label: "water drag",
      unit: "N\xB7s/m",
      sym: (n) => `b_{f${n}}`,
      def: 0,
      structural: true,
      min: 0,
    },
  };
  var PARTS = {
    anchor: { name: "Pivot", props: {} },
    cart: {
      name: "Cart",
      props: {
        M: {
          label: "mass",
          unit: "kg",
          sym: (n) => `M_{${n}}`,
          def: 2,
          min: 0.01,
        },
        b: {
          label: "rolling friction",
          unit: "N\xB7s/m",
          sym: (n) => `b_{${n}}`,
          def: 0,
          structural: true,
        },
        w: geo("width", 1.1, 0.2),
        h: geo("height", 0.5, 0.1),
        rw: geo("wheel radius", 0.13, 0.03),
        Rb: {
          label: "bowl radius (0 = flat track)",
          unit: "m",
          sym: () => "",
          def: 0,
          structural: true,
          min: 0,
          draw: true,
        },
        y: { ...geo("track height", 0), hidden: true },
        cx: { ...geo("bowl centre x", 0), hidden: true },
        cy: { ...geo("bowl centre y", 0), hidden: true },
        wx0: { ...geo("water", 0), hidden: true },
        wx1: { ...geo("water", 0), hidden: true },
        wy0: { ...geo("water", 0), hidden: true },
        wy1: { ...geo("water", 0), hidden: true },
      },
    },
    slider: {
      name: "Sliding mass",
      props: {
        m: {
          label: "mass",
          unit: "kg",
          sym: (n) => `m_{${n}}`,
          def: 1,
          min: 0.01,
        },
        k: {
          label: "mount stiffness",
          unit: "N/m",
          sym: (n) => `k_{${n}}`,
          def: 40,
          min: 0,
        },
        c: {
          label: "mount damping",
          unit: "N\xB7s/m",
          sym: (n) => `c_{${n}}`,
          def: 0,
          structural: true,
          min: 0,
        },
        dir: {
          label: "slides along (0 = cart's x, 1 = cart's y)",
          unit: "",
          sym: () => "",
          def: 0,
          structural: true,
          draw: true,
        },
        p: {
          label: "recoil impulse",
          unit: "N\xB7s",
          sym: () => "",
          def: 4,
          draw: true,
        },
        ...mount,
      },
    },
    rod: {
      name: "Rod + bob",
      props: {
        l: {
          label: "length",
          unit: "m",
          sym: (n) => `l_{${n}}`,
          def: 1.5,
          min: 0.05,
        },
        m: {
          label: "bob mass",
          unit: "kg",
          sym: (n) => `m_{${n}}`,
          def: 1,
          min: 0,
        },
        mr: {
          label: "rod mass (uniform)",
          unit: "kg",
          sym: (n) => `\\mu_{${n}}`,
          def: 0,
          structural: true,
        },
        b: {
          label: "pivot friction",
          unit: "N\xB7m\xB7s",
          sym: (n) => `b_{${n}}`,
          def: 0,
          structural: true,
        },
        ...fluid,
        ...mount,
      },
    },
    elastic: {
      name: "Spring + bob",
      props: {
        l0: {
          label: "rest length",
          unit: "m",
          sym: (n) => `\\ell_{${n}}`,
          def: 1.5,
          min: 0,
        },
        k: {
          label: "stiffness",
          unit: "N/m",
          sym: (n) => `k_{${n}}`,
          def: 40,
          min: 0.01,
        },
        m: {
          label: "bob mass",
          unit: "kg",
          sym: (n) => `m_{${n}}`,
          def: 1,
          min: 0.01,
        },
        c: {
          label: "spring damping",
          unit: "N\xB7s/m",
          sym: (n) => `c_{${n}}`,
          def: 0,
          structural: true,
        },
        ...fluid,
        ...mount,
      },
    },
    spring: {
      name: "Spring\u2013damper",
      props: {
        k: {
          label: "stiffness",
          unit: "N/m",
          sym: (n) => `k_{${n}}`,
          def: 10,
          min: 0,
        },
        c: {
          label: "damping",
          unit: "N\xB7s/m",
          sym: (n) => `c_{${n}}`,
          def: 0,
          structural: true,
        },
        s: {
          label: "rest length",
          unit: "m",
          sym: (n) => `s_{${n}}`,
          def: 2,
          min: 0,
        },
        d: {
          label: "wall position",
          unit: "m",
          sym: (n) => `d_{${n}}`,
          def: -4,
        },
      },
    },
    magnet: {
      name: "Magnet pair",
      props: {
        mu1: {
          label: "first magnet's moment",
          unit: "A\xB7m\xB2",
          sym: () => "",
          def: 2e3,
          draw: true,
        },
        mu2: {
          label: "second magnet's moment",
          unit: "A\xB7m\xB2",
          sym: () => "",
          def: 2e3,
          draw: true,
        },
      },
    },
    motor: {
      name: "DC motor + circuit",
      props: {
        eps: {
          label: "supply voltage",
          unit: "V",
          sym: (n) => `\\varepsilon_{${n}}`,
          def: 12,
        },
        Lm: {
          label: "inductance",
          unit: "H",
          sym: (n) => `L_{${n}}`,
          def: 0.05,
          min: 1e-3,
        },
        Rm: {
          label: "resistance",
          unit: "\u03A9",
          sym: (n) => `R_{${n}}`,
          def: 1,
          structural: true,
          min: 0,
        },
        Cm: {
          label: "series capacitor (0 = none)",
          unit: "F",
          sym: (n) => `C_{${n}}`,
          def: 0,
          structural: true,
          min: 0,
        },
        K: {
          label: "motor constant",
          unit: "N\xB7m/A",
          sym: (n) => `K_{${n}}`,
          def: 0.5,
        },
        rho: {
          label: "wheel radius",
          unit: "m",
          sym: (n) => `\\rho_{${n}}`,
          def: 0.1,
          min: 0.01,
        },
        ...mount,
      },
    },
  };
  var half = fr(1, 2);
  function derive(parts, g) {
    const coords = [];
    const params = [];
    const number = /* @__PURE__ */ new Map();
    const pos = /* @__PURE__ */ new Map();
    const frames = /* @__PURE__ */ new Map();
    const T = [];
    const V = [];
    const Vg = [];
    const Dp = [];
    const extra = [];
    const Vpieces = [];
    const Dpieces = [];
    const Lextra = [];
    const Tnotes = [];
    const opaque = [];
    const forces = /* @__PURE__ */ new Map();
    let n = 0;
    for (const part of parts)
      if (part.type !== "anchor") number.set(part.id, ++n);
    params.push({ key: "g", value: g, part: "", prop: "g", label: "gravity" });
    const P = (part, prop) => {
      const spec = PARTS[part.type].props[prop];
      const key = spec.sym(number.get(part.id));
      if (!params.some((p2) => p2.key === key))
        params.push({
          key,
          value: part.props[prop],
          part: part.id,
          prop,
          label: spec.label,
        });
      return sym(key);
    };
    const derived = (part, key, value, label, how) => {
      if (!params.some((p2) => p2.key === key))
        params.push({
          key,
          value,
          part: part.id,
          prop: key,
          label,
          derived: how,
        });
      return sym(key);
    };
    const coord = (part, slot, letter, angle, label) => {
      const k = number.get(part.id);
      const c = {
        q: `${letter}_{${k}}`,
        w: `\\dot{${letter}}_{${k}}`,
        z: `\\ddot{${letter}}_{${k}}`,
        angle,
        part: part.id,
        slot,
        label,
      };
      coords.push(c);
      return c;
    };
    const vel = (x) => dt(x, coords);
    const ke = (mass, at) =>
      mul(num(half), mass, add(sq(vel(at[0])), sq(vel(at[1]))));
    const gsym = sym("g");
    const angleOf = /* @__PURE__ */ new Map();
    const attach = (parentId, ox, oy) => {
      const f = frames.get(parentId);
      const base = f?.r ?? pos.get(parentId);
      if (!f) return base;
      if (!f.angle) return [add(base[0], ox), add(base[1], oy)];
      const a = f.angle.q;
      return [
        add(base[0], mul(ox, cos(a)), neg(mul(oy, sin(a)))),
        add(base[1], mul(ox, sin(a)), mul(oy, cos(a))),
      ];
    };
    const offset = (part, prop) => {
      const v = part.props[prop] ?? 0;
      if (!v) return num(0);
      const k = number.get(part.id);
      const key = prop === "ox" ? `\\xi_{${k}}` : `\\eta_{${k}}`;
      if (!params.some((p2) => p2.key === key))
        params.push({
          key,
          value: v,
          part: part.id,
          prop,
          label: prop === "ox" ? "mount x on the cart" : "mount y on the cart",
        });
      return sym(key);
    };
    const mountOf = (part) => {
      const host = parts.find((p2) => p2.id === part.parent);
      const onBody = host && (host.type === "cart" || host.type === "slider");
      return onBody
        ? attach(part.parent, offset(part, "ox"), offset(part, "oy"))
        : attach(part.parent, num(0), num(0));
    };
    const carrierOf = (id) => {
      if (!id) return null;
      const f = frames.get(id);
      if (f) return f.carrier;
      const p2 = parts.find((q) => q.id === id);
      return p2 ? carrierOf(p2.parent) : null;
    };
    for (const part of parts) {
      const k = number.get(part.id);
      switch (part.type) {
        case "anchor":
          pos.set(part.id, [num(part.props.x), num(part.props.y)]);
          break;
        case "cart": {
          const M2 = P(part, "M");
          const { w: W, h: Hh, rw, Rb } = part.props;
          if (Rb > 0) {
            const ph = coord(
              part,
              "phi",
              "\\varphi",
              true,
              "position in the bowl"
            );
            const clear = (W * W) / (8 * Rb) + 0.1;
            const a = derived(
              part,
              `a_{${k}}`,
              Rb - rw - Hh / 2 - clear,
              "bowl centre to cart centre",
              "R \u2212 r_w \u2212 h/2 \u2212 (w\xB2/8R + 0.1)"
            );
            const at = [
              add(num(part.props.cx), mul(a, sin(ph.q))),
              sub(num(part.props.cy), mul(a, cos(ph.q))),
            ];
            pos.set(part.id, at);
            frames.set(part.id, { r: at, angle: ph, carrier: part.id });
            T.push(ke(M2, at));
            const I = derived(
              part,
              `I_{${k}}`,
              (part.props.M * (W * W + Hh * Hh)) / 12,
              "chassis moment of inertia",
              "M(w\xB2 + h\xB2)/12, from its outline"
            );
            T.push(mul(num(half), I, sq(sym(ph.w))));
            Tnotes.push(
              `I_{${k}}=\\tfrac{1}{12}M_{${k}}\\left(w^{2}+h^{2}\\right)\\text{ from the chassis outline}`
            );
            V.push(mul(M2, gsym, at[1]));
            Vg.push(mul(M2, gsym, at[1]));
            if (part.props.b) {
              Dp.push(mul(num(half), P(part, "b"), sq(sym(ph.w))));
              Dpieces.push({
                part: part.id,
                latex: `\\frac{1}{2}b_{${k}}{${ph.w}}^{2}`,
              });
            }
          } else {
            const x = coord(part, "x", "x", false, "cart position");
            const at = [sym(x.q), num(part.props.y)];
            pos.set(part.id, at);
            frames.set(part.id, { r: at, angle: null, carrier: part.id });
            T.push(mul(num(half), M2, sq(sym(x.w))));
            if (part.props.b) {
              Dp.push(mul(num(half), P(part, "b"), sq(sym(x.w))));
              Dpieces.push({
                part: part.id,
                latex: `\\frac{1}{2}b_{${k}}\\dot{x}_{${k}}^{2}`,
              });
            }
          }
          break;
        }
        case "slider": {
          const host = frames.get(part.parent);
          if (!host) break;
          const u = coord(part, "u", "u", false, "slide on its mount");
          const along = part.props.dir === 1;
          const ox = add(offset(part, "ox"), along ? num(0) : sym(u.q));
          const oy = add(offset(part, "oy"), along ? sym(u.q) : num(0));
          const at = attach(part.parent, ox, oy);
          pos.set(part.id, at);
          frames.set(part.id, {
            r: at,
            angle: host.angle,
            carrier: host.carrier,
          });
          const m = P(part, "m");
          T.push(ke(m, at));
          V.push(mul(m, gsym, at[1]));
          Vg.push(mul(m, gsym, at[1]));
          V.push(mul(num(half), P(part, "k"), sq(sym(u.q))));
          Vpieces.push({
            part: part.id,
            latex: `\\frac{1}{2}k_{${k}}u_{${k}}^{2}`,
          });
          if (part.props.c) {
            Dp.push(mul(num(half), P(part, "c"), sq(sym(u.w))));
            Dpieces.push({
              part: part.id,
              latex: `\\frac{1}{2}c_{${k}}\\dot{u}_{${k}}^{2}`,
            });
          }
          break;
        }
        case "rod":
        case "elastic": {
          const base = mountOf(part);
          const th = coord(part, "th", "\\theta", true, "angle from vertical");
          angleOf.set(part.id, th);
          let len;
          let r;
          if (part.type === "rod") len = P(part, "l");
          else {
            r = coord(part, "r", "r", false, "spring length");
            len = sym(r.q);
          }
          const bob = [
            add(base[0], mul(len, sin(th.q))),
            sub(base[1], mul(len, cos(th.q))),
          ];
          pos.set(part.id, bob);
          const m = P(part, "m");
          T.push(ke(m, bob));
          const weight = part.props.beta ? sub(m, P(part, "beta")) : m;
          V.push(mul(weight, gsym, bob[1]));
          Vg.push(mul(weight, gsym, bob[1]));
          if (part.props.mA || part.props.bf) {
            const cid = carrierOf(part.parent);
            const cf = cid ? frames.get(cid) : null;
            let vf = [num(0), num(0)];
            if (cf) {
              const chiDot = cf.angle ? sym(cf.angle.w) : num(0);
              vf = [
                sub(vel(cf.r[0]), mul(chiDot, sub(bob[1], cf.r[1]))),
                add(vel(cf.r[1]), mul(chiDot, sub(bob[0], cf.r[0]))),
              ];
            }
            const rel2 = add(
              sq(sub(vel(bob[0]), vf[0])),
              sq(sub(vel(bob[1]), vf[1]))
            );
            if (part.props.mA) {
              T.push(mul(num(half), P(part, "mA"), rel2));
              Tnotes.push(
                `\\tfrac{1}{2}m_{A${k}}\\left|\\dot{\\mathbf r}_{${k}}-\\mathbf v_{f}\\right|^{2}\\text{: water dragged along by bob ${k}}`
              );
            }
            if (part.props.bf) {
              Dp.push(mul(num(half), P(part, "bf"), rel2));
              Dpieces.push({
                part: part.id,
                latex: `\\frac{1}{2}b_{f${k}}\\left|\\dot{\\mathbf r}_{${k}}-\\mathbf v_{f}\\right|^{2}`,
              });
            }
          }
          if (part.type === "rod" && part.props.mr) {
            const mu = P(part, "mr");
            const centre = [
              add(base[0], mul(num(half), len, sin(th.q))),
              sub(base[1], mul(num(half), len, cos(th.q))),
            ];
            T.push(ke(mu, centre));
            T.push(mul(num(fr(1, 24)), mu, sq(len), sq(sym(th.w))));
            V.push(mul(mu, gsym, centre[1]));
            Vg.push(mul(mu, gsym, centre[1]));
          }
          if (part.type === "rod" && part.props.b) {
            const parentAngle = angleOf.get(part.parent);
            const rel = parentAngle
              ? sub(sym(th.w), sym(parentAngle.w))
              : sym(th.w);
            Dp.push(mul(num(half), P(part, "b"), sq(rel)));
            Dpieces.push({
              part: part.id,
              latex: parentAngle
                ? `\\frac{1}{2}b_{${k}}\\left(${th.w}-${parentAngle.w}\\right)^{2}`
                : `\\frac{1}{2}b_{${k}}${th.w}^{2}`,
            });
          }
          if (r) {
            const stretch = sub(sym(r.q), P(part, "l0"));
            V.push(mul(num(half), P(part, "k"), sq(stretch)));
            Vpieces.push({
              part: part.id,
              latex: `\\frac{1}{2}k_{${k}}\\left(r_{${k}}-\\ell_{${k}}\\right)^{2}`,
            });
            if (part.props.c) {
              Dp.push(mul(num(half), P(part, "c"), sq(sym(r.w))));
              Dpieces.push({
                part: part.id,
                latex: `\\frac{1}{2}c_{${k}}\\dot{r}_{${k}}^{2}`,
              });
            }
          }
          break;
        }
        case "spring": {
          const a = coords.find(
            (c) => c.part === part.parent && c.slot === "x"
          );
          if (!a) break;
          const other = part.other
            ? coords.find((c) => c.part === part.other && c.slot === "x")
            : void 0;
          if (part.other && !other) break;
          const left = other ? sym(a.q) : P(part, "d");
          const right = other ? sym(other.q) : sym(a.q);
          const wallRight = !other && part.props.side === 1;
          const ext = wallRight
            ? sub(sub(P(part, "d"), sym(a.q)), P(part, "s"))
            : sub(sub(right, left), P(part, "s"));
          V.push(mul(num(half), P(part, "k"), sq(ext)));
          const extLatex = other
            ? `${other.q}-${a.q}-s_{${k}}`
            : wallRight
              ? `d_{${k}}-${a.q}-s_{${k}}`
              : `${a.q}-d_{${k}}-s_{${k}}`;
          Vpieces.push({
            part: part.id,
            latex: `\\frac{1}{2}k_{${k}}\\left(${extLatex}\\right)^{2}`,
          });
          if (part.props.c) {
            const rel = other ? sub(sym(other.w), sym(a.w)) : sym(a.w);
            Dp.push(mul(num(half), P(part, "c"), sq(rel)));
            Dpieces.push({
              part: part.id,
              latex: other
                ? `\\frac{1}{2}c_{${k}}\\left(${other.w}-${a.w}\\right)^{2}`
                : `\\frac{1}{2}c_{${k}}${a.w}^{2}`,
            });
          }
          break;
        }
        case "magnet": {
          if (!pos.get(part.parent) || !part.other || !pos.get(part.other))
            break;
          const cid = carrierOf(part.parent);
          const ang = cid ? frames.get(cid).angle : null;
          const names = /* @__PURE__ */ new Set();
          for (const e of [...pos.get(part.parent), ...pos.get(part.other)])
            for (const t of e.terms)
              for (const s of [...Object.keys(t.m), ...Object.keys(t.f)])
                names.add(s);
          if (ang) names.add(ang.q);
          const deps = coords
            .map((c, i) => (names.has(c.q) ? i : -1))
            .filter((i) => i >= 0);
          const na = number.get(part.parent);
          const nb = number.get(part.other);
          opaque.push({
            part: part.id,
            a: part.parent,
            b: part.other,
            angle: ang ? coords.indexOf(ang) : -1,
            mu: [part.props.mu1, part.props.mu2],
            deps,
            latex: `U_{B${k}}=\\frac{\\mu_{0}}{4\\pi d^{3}}\\left[\\boldsymbol\\mu_{${na}}\\cdot\\boldsymbol\\mu_{${nb}}-3\\left(\\boldsymbol\\mu_{${na}}\\cdot\\hat{\\mathbf d}\\right)\\left(\\boldsymbol\\mu_{${nb}}\\cdot\\hat{\\mathbf d}\\right)\\right],\\quad \\mathbf d=\\mathbf r_{${nb}}-\\mathbf r_{${na}}`,
          });
          Vpieces.push({ part: part.id, latex: `U_{B${k}}` });
          break;
        }
        case "motor": {
          const host = parts.find((p2) => p2.id === part.parent);
          const cart = coords.find(
            (c) =>
              c.part === part.parent && (c.slot === "x" || c.slot === "phi")
          );
          if (!host || !cart) break;
          const Q = coord(part, "Q", "Q", false, "charge through the motor");
          T.push(mul(num(half), P(part, "Lm"), sq(sym(Q.w))));
          if (part.props.Cm) {
            V.push(mul(num(half), sym(`C_{${k}}`, -1), sq(sym(Q.q))));
            P(part, "Cm");
            Vpieces.push({
              part: part.id,
              latex: `\\frac{${Q.q}^{2}}{2C_{${k}}}`,
            });
          }
          if (cart.slot === "x") {
            extra.push(
              mul(P(part, "K"), sym(`\\rho_{${k}}`, -1), sym(cart.q), sym(Q.w))
            );
            P(part, "rho");
            Lextra.push({
              part: part.id,
              latex: `\\frac{K_{${k}}}{\\rho_{${k}}}${cart.q}${Q.w}`,
            });
          } else {
            const nu = derived(
              part,
              `\\nu_{${k}}`,
              host.props.Rb / host.props.rw,
              "wheel turns per radian of bowl",
              "R/r_w"
            );
            extra.push(mul(P(part, "K"), nu, sym(cart.q), sym(Q.w)));
            Lextra.push({
              part: part.id,
              latex: `K_{${k}}\\nu_{${k}}${cart.q}${Q.w}`,
            });
          }
          if (part.props.Rm) {
            Dp.push(mul(num(half), P(part, "Rm"), sq(sym(Q.w))));
            Dpieces.push({
              part: part.id,
              latex: `\\frac{1}{2}R_{${k}}${Q.w}^{2}`,
            });
          }
          forces.set(Q.q, { e: P(part, "eps"), latex: `\\varepsilon_{${k}}` });
          break;
        }
      }
    }
    const rank = /* @__PURE__ */ new Map();
    const order = /* @__PURE__ */ new Map();
    params.forEach((p2, i) => {
      rank.set(p2.key, 0);
      order.set(p2.key, i);
    });
    coords.forEach((c, i) => {
      rank.set(c.q, 1);
      rank.set(c.w, 2);
      rank.set(c.z, 3);
      for (const s of [c.q, c.w, c.z]) order.set(s, i);
    });
    const printer = {
      rank: (s) => rank.get(s) ?? 0,
      order: (s) => order.get(s) ?? 99,
    };
    const Te = dropConstants(add(...T), coords);
    const Ve = dropConstants(add(...V), coords);
    const De = add(...Dp);
    const Le = add(Te, neg(Ve), ...extra);
    const force = coords.map((c) => forces.get(c.q)?.e ?? num(0));
    const forceLatex = coords.map((c) => forces.get(c.q)?.latex ?? "0");
    const p = coords.map((c) => d(Le, c.w));
    const EL = coords.map((c, i) =>
      add(dt(p[i], coords), neg(d(Le, c.q)), d(De, c.w))
    );
    const opaqueLatex = coords.map((c, i) =>
      opaque
        .filter((o) => o.deps.includes(i))
        .map(
          (o) =>
            `\\frac{\\partial U_{B${number.get(o.part)}}}{\\partial ${c.q}}`
        )
    );
    const zs = new Set(coords.map((c) => c.z));
    const M = EL.map((e) => coords.map((c) => d(e, c.z)));
    const rest = EL.map((e, i) => sub(withoutSymbols(e, zs), force[i]));
    const H = sub(add(...coords.map((c, i) => mul(sym(c.w), p[i]))), Le);
    const Hmatches = sub(H, add(Te, Ve)).isZero();
    const cyclic = coords
      .map((c, i) =>
        d(Le, c.q).isZero() &&
        d(De, c.w).isZero() &&
        force[i].isZero() &&
        !opaqueLatex[i].length
          ? i
          : -1
      )
      .filter((i) => i >= 0);
    const frameAngle = /* @__PURE__ */ new Map();
    for (const [id, f] of frames)
      frameAngle.set(id, f.angle ? coords.indexOf(f.angle) : -1);
    return {
      coords,
      params,
      number,
      T: Te,
      V: Ve,
      Vgrav: dropConstants(add(...Vg), coords),
      D: De,
      L: Le,
      Vpieces,
      Dpieces,
      Lextra,
      Tnotes,
      force,
      forceLatex,
      p,
      EL,
      opaqueLatex,
      opaque,
      M,
      rest,
      H,
      Hmatches,
      cyclic,
      pos,
      frameAngle,
      printer,
    };
  }
  function numeric(sys) {
    const c = (e) => compile(e, sys);
    const pos = /* @__PURE__ */ new Map();
    for (const [id, [x, y]] of sys.pos) pos.set(id, [c(x), c(y)]);
    const p = Float64Array.from(sys.params.map((pp) => pp.value));
    const W0 = new Float64Array(sys.coords.length);
    const U = (q) => {
      let total = 0;
      for (const o of sys.opaque) {
        const [ax, ay] = pos.get(o.a);
        const [bx, by] = pos.get(o.b);
        const dx = bx(q, W0, W0, p) - ax(q, W0, W0, p);
        const dy = by(q, W0, W0, p) - ay(q, W0, W0, p);
        const dd = Math.max(Math.hypot(dx, dy), 0.05);
        const chi = o.angle >= 0 ? q[o.angle] : 0;
        const ux = Math.cos(chi),
          uy = Math.sin(chi);
        const dhat = (ux * dx + uy * dy) / dd;
        total +=
          (1e-7 * o.mu[0] * o.mu[1] * (1 - 3 * dhat * dhat)) / (dd * dd * dd);
      }
      return total;
    };
    const gradU = (q, i) => {
      const h = 1e-6;
      const a = Float64Array.from(q);
      const b = Float64Array.from(q);
      a[i] += h;
      b[i] -= h;
      return (U(a) - U(b)) / (2 * h);
    };
    const baseRest = sys.rest.map(c);
    const rest = baseRest.map((f, i) =>
      sys.opaque.some((o) => o.deps.includes(i))
        ? (q, w, z, pp) => f(q, w, z, pp) + gradU(q, i)
        : f
    );
    const E0 = c(add(sys.T, sys.V));
    return {
      n: sys.coords.length,
      M: sys.M.map((row) => row.map(c)),
      rest,
      E: sys.opaque.length ? (q, w, z, pp) => E0(q, w, z, pp) + U(q) : E0,
      D: c(sys.D),
      force: sys.force.map(c),
      pos,
      p,
    };
  }
  function impulse(N, q, w, i, size) {
    const A = N.M.map((row) => row.map((f) => f(q, w, Z0, N.p)));
    const J = A.map((_, j) => (j === i ? size : 0));
    const dv = solve(A, J);
    if (dv) for (let j = 0; j < N.n; j++) w[j] += dv[j];
  }
  var Z0 = new Float64Array(64);
  function solve(A, b) {
    const n = b.length;
    for (let i = 0; i < n; i++) {
      let piv = i;
      for (let r = i + 1; r < n; r++)
        if (Math.abs(A[r][i]) > Math.abs(A[piv][i])) piv = r;
      if (Math.abs(A[piv][i]) < 1e-12) return null;
      [A[i], A[piv]] = [A[piv], A[i]];
      [b[i], b[piv]] = [b[piv], b[i]];
      for (let r = i + 1; r < n; r++) {
        const f = A[r][i] / A[i][i];
        for (let c = i; c < n; c++) A[r][c] -= f * A[i][c];
        b[r] -= f * b[i];
      }
    }
    const x = new Array(n).fill(0);
    for (let i = n - 1; i >= 0; i--) {
      let s = b[i];
      for (let c = i + 1; c < n; c++) s -= A[i][c] * x[c];
      x[i] = s / A[i][i];
    }
    return x;
  }
  function accel(N, q, w) {
    const A = N.M.map((row) => row.map((f) => f(q, w, Z0, N.p)));
    const b = N.rest.map((f) => -f(q, w, Z0, N.p));
    const x = solve(A, b);
    return Float64Array.from(x ?? b.map(() => 0));
  }
  function rk4(N, q, w, h) {
    const n = N.n;
    const k = (qq, ww) => ({ dq: Float64Array.from(ww), dw: accel(N, qq, ww) });
    const shift = (base, dd, s) => base.map((v, i) => v + s * dd[i]);
    const power = (qq, ww) => {
      let pin = 0;
      for (let i = 0; i < n; i++) pin += N.force[i](qq, ww, Z0, N.p) * ww[i];
      return { pin, loss: 2 * N.D(qq, ww, Z0, N.p) };
    };
    const P1 = power(q, w);
    const k1 = k(q, w);
    const k2 = k(shift(q, k1.dq, h / 2), shift(w, k1.dw, h / 2));
    const k3 = k(shift(q, k2.dq, h / 2), shift(w, k2.dw, h / 2));
    const k4 = k(shift(q, k3.dq, h), shift(w, k3.dw, h));
    for (let i = 0; i < n; i++) {
      q[i] += (h / 6) * (k1.dq[i] + 2 * k2.dq[i] + 2 * k3.dq[i] + k4.dq[i]);
      w[i] += (h / 6) * (k1.dw[i] + 2 * k2.dw[i] + 2 * k3.dw[i] + k4.dw[i]);
    }
    const P2 = power(q, w);
    return {
      win: (h / 2) * (P1.pin + P2.pin),
      wloss: (h / 2) * (P1.loss + P2.loss),
    };
  }
  function modes(N, q0) {
    const n = N.n;
    if (!n) return { ok: false, why: "nothing moves" };
    const q = Float64Array.from(q0);
    const W = new Float64Array(n);
    const r = (qq) => N.rest.map((f) => f(qq, W, Z0, N.p));
    const jac = (qq) => {
      const base = r(qq);
      const J = base.map(() => new Array(n).fill(0));
      for (let j = 0; j < n; j++) {
        const h = 1e-6;
        const qq2 = Float64Array.from(qq);
        qq2[j] += h;
        const b2 = r(qq2);
        for (let i = 0; i < n; i++) J[i][j] = (b2[i] - base[i]) / h;
      }
      return { base, J };
    };
    let res = Infinity;
    for (let it = 0; it < 60; it++) {
      const { base, J } = jac(q);
      res = Math.max(...base.map(Math.abs));
      if (res < 1e-10) break;
      const JtJ = J[0].map((_, a) =>
        J[0].map(
          (_2, b) =>
            J.reduce((s, row) => s + row[a] * row[b], 0) + (a === b ? 1e-9 : 0)
        )
      );
      const Jtr = J[0].map(
        (_, a) => -J.reduce((s, row, i) => s + row[a] * base[i], 0)
      );
      const step = solve(JtJ, Jtr);
      if (!step) break;
      for (let i = 0; i < n; i++) q[i] += step[i];
    }
    if (res > 1e-7)
      return { ok: false, why: "no rest state: a source keeps it moving" };
    const { J: K } = jac(q);
    const M = N.M.map((row) => row.map((f) => f(q, W, Z0, N.p)));
    const L = M.map(() => new Array(n).fill(0));
    for (let i = 0; i < n; i++)
      for (let j = 0; j <= i; j++) {
        let s = M[i][j];
        for (let k = 0; k < j; k++) s -= L[i][k] * L[j][k];
        if (i === j) {
          if (s <= 0) return { ok: false, why: "the mass matrix is singular" };
          L[i][i] = Math.sqrt(s);
        } else L[i][j] = s / L[j][j];
      }
    const Linv = L.map(() => new Array(n).fill(0));
    for (let c = 0; c < n; c++)
      for (let i = 0; i < n; i++) {
        let s = i === c ? 1 : 0;
        for (let k = 0; k < i; k++) s -= L[i][k] * Linv[k][c];
        Linv[i][c] = s / L[i][i];
      }
    const tmp = Linv.map((row) =>
      K[0].map((_, j) => row.reduce((s, v, k) => s + v * K[k][j], 0))
    );
    const S = tmp.map((row) =>
      Linv.map((lrow) => row.reduce((s, v, k) => s + v * lrow[k], 0))
    );
    for (let i = 0; i < n; i++)
      for (let j = 0; j < i; j++) S[i][j] = S[j][i] = (S[i][j] + S[j][i]) / 2;
    for (let sweep = 0; sweep < 80; sweep++) {
      let off = 0;
      for (let i = 0; i < n; i++)
        for (let j = i + 1; j < n; j++) off += S[i][j] ** 2;
      if (off < 1e-20) break;
      for (let p = 0; p < n; p++)
        for (let qq = p + 1; qq < n; qq++) {
          if (Math.abs(S[p][qq]) < 1e-15) continue;
          const th = (S[qq][qq] - S[p][p]) / (2 * S[p][qq]);
          const t =
            Math.sign(th || 1) / (Math.abs(th) + Math.sqrt(th * th + 1));
          const c = 1 / Math.sqrt(t * t + 1);
          const s = t * c;
          for (let k = 0; k < n; k++) {
            const a = S[k][p];
            const b = S[k][qq];
            S[k][p] = c * a - s * b;
            S[k][qq] = s * a + c * b;
          }
          for (let k = 0; k < n; k++) {
            const a = S[p][k];
            const b = S[qq][k];
            S[p][k] = c * a - s * b;
            S[qq][k] = s * a + c * b;
          }
        }
    }
    const omega2 = S.map((row, i) => row[i]).sort((a, b) => a - b);
    return { ok: true, q, omega2 };
  }
  return __toCommonJS(engine_exports);
})();
