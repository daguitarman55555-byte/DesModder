/*
 * What may be typed where a number is asked for: 5,2 and 5.2, 1e-3, 4.7k, 20 cm in a box of metres,
 * 3/4, 2π. A unit is read by what it measures, so any unit of the same kind is changed into the one of
 * the box, and a second in a box of kilograms is refused with a reason. It is a listener for the whole
 * page, so every box has it, also those that other files make.
 */
const Typing = (() => {
  // what a unit measures, as powers of kg, m, s, A and K, and how many of the plain unit it is
  const U = (k, kg = 0, m = 0, s = 0, A = 0, K = 0) => ({
    k,
    d: [kg, m, s, A, K],
  });
  const ATOMS = {
    m: U(1, 0, 1),
    g: U(1e-3, 1),
    s: U(1, 0, 0, 1),
    A: U(1, 0, 0, 0, 1),
    K: U(1, 0, 0, 0, 0, 1),
    N: U(1, 1, 1, -2),
    J: U(1, 1, 2, -2),
    W: U(1, 1, 2, -3),
    Pa: U(1, 1, -1, -2),
    V: U(1, 1, 2, -3, -1),
    Ω: U(1, 1, 2, -3, -2),
    S: U(1, -1, -2, 3, 2),
    F: U(1, -1, -2, 4, 2),
    H: U(1, 1, 2, -2, -2),
    C: U(1, 0, 0, 1, 1),
    T: U(1, 1, 0, -2, -1),
    Wb: U(1, 1, 2, -2, -1),
    Hz: U(1, 0, 0, -1),
    L: U(1e-3, 0, 3),
    l: U(1e-3, 0, 3),
    bar: U(1e5, 1, -1, -2),
    atm: U(101325, 1, -1, -2),
    eV: U(1.602176634e-19, 1, 2, -2),
    t: U(1e3, 1),
    min: U(60, 0, 0, 1),
    h: U(3600, 0, 0, 1),
    rad: U(1),
    "°": U(Math.PI / 180),
    deg: U(Math.PI / 180),
    "%": U(0.01),
    Nm: U(1, 1, 2, -2),
    Wh: U(3600, 1, 2, -2),
    in: U(0.0254, 0, 1),
    inch: U(0.0254, 0, 1),
    ft: U(0.3048, 0, 1),
    lb: U(0.45359237, 1),
    mph: U(0.44704, 0, 1, -1),
    ohm: U(1, 1, 2, -3, -2),
    ohms: U(1, 1, 2, -3, -2),
  };
  const PRE = {
    f: 1e-15,
    p: 1e-12,
    n: 1e-9,
    µ: 1e-6,
    u: 1e-6,
    m: 1e-3,
    c: 1e-2,
    d: 1e-1,
    k: 1e3,
    M: 1e6,
    G: 1e9,
    T: 1e12,
  };
  const own = (o, k) => Object.prototype.hasOwnProperty.call(o, k);
  const RAISED = { "²": 2, "³": 3, "⁴": 4, "¹": 1 };
  /** kilo, milli… before a unit; the unit's own name comes first, so min is a minute */
  function atom(name) {
    if (own(ATOMS, name)) return ATOMS[name];
    const [p, ...rest] = name,
      base = rest.join("");
    if (
      own(PRE, p) &&
      own(ATOMS, base) &&
      !/^(min|h|°|%|in|inch|ft|lb)$/.test(base)
    )
      return { k: PRE[p] * ATOMS[base].k, d: ATOMS[base].d };
    return null;
  }
  /** a unit such as N·s/m or kg/m³, or null where it is none */
  function unit(text) {
    const t = text
      .replace(/\s+/g, "")
      .replace(/[μ]/g, "µ")
      .replace(/Ω/g, "Ω") // the ohm sign, which is a letter of its own
      .replace(/⁻/g, "-");
    const out = { k: 1, d: [0, 0, 0, 0, 0] };
    if (!t) return null;
    let sign = 1;
    for (const bit of t.split(/([·*/])/)) {
      if (bit === "/") sign = -1;
      else if (bit === "·" || bit === "*") continue;
      else {
        if (bit === "1") continue;
        const m = /^([^\d^²³⁴¹-]+)(?:\^?(-?\d+)|([-]?)([²³⁴¹]))?$/.exec(bit),
          a = m && atom(m[1]);
        if (!a) return null;
        const n =
          sign * (m[2] ? +m[2] : m[4] ? (m[3] ? -1 : 1) * RAISED[m[4]] : 1);
        out.k *= a.k ** n;
        a.d.forEach((x, i) => (out.d[i] += n * x));
      }
    }
    return out;
  }
  const alike = (a, b) => a.d.every((x, i) => x === b.d[i]);

  /** the number at the start of the text, with + − × / ^ ( ) and π, and what stands behind it */
  function sum(text) {
    let i = 0;
    const gap = () => {
        while (/\s/.test(text[i] ?? "")) i++;
      },
      sees = (c) => (gap(), c.includes(text[i] ?? "\n"));
    const one = () => {
      gap();
      if (sees("+-")) return text[i++] === "-" ? -power() : power();
      if (sees("(")) {
        i++;
        const v = add();
        if (!sees(")")) throw Error("bracket");
        i++;
        return v;
      }
      const pi = /^(π|pi\b)/.exec(text.slice(i));
      if (pi) return (i += pi[0].length), Math.PI;
      const m = /^(\d+\.?\d*|\.\d+)([eE][+-]?\d+)?/.exec(text.slice(i));
      if (!m) throw Error("number");
      i += m[0].length;
      return +m[0];
    };
    const power = () => {
      const a = one();
      if (!sees("^")) return a;
      i++;
      return a ** power();
    };
    const times = () => {
      let a = power();
      for (;;) {
        if (sees("*×·")) i++, (a *= power());
        // 1/2, but not the stroke of a unit
        else if (sees("/") && /^\/\s*[-+\d.(π]/.test(text.slice(i)))
          i++, (a /= power());
        else if (sees("(π") || /^pi\b/.test(text.slice(i))) a *= power();
        else return a;
      }
    };
    const add = () => {
      let a = times();
      while (sees("+-")) a += text[i++] === "-" ? -times() : times();
      return a;
    };
    const v = add();
    gap();
    return [v, text.slice(i).trim()];
  }

  /** commas: 5,2 is a decimal, 12,000 and 1,234.5 are thousands */
  function plain(text) {
    return (
      text
        .trim()
        .replace(/[−–]/g, "-")
        // 2x10^3: here the x is a times, and the sum below does the rest
        .replace(/(\d)\s*x\s*(?=10\b)/g, "$1*")
        .replace(/(?<![\d.,])\d{1,3}(?:,\d{3})+(?![\d,])/g, (m) =>
          /^0/.test(m) ? m : m.replaceAll(",", "")
        )
        .replace(/(\d),(\d)/g, "$1.$2")
    );
  }
  const KINDS = { "°C": 273.15, "℃": 273.15 };
  /** the value of what was typed, in the unit of the box: { v } or { why } */
  function read(text, of = "") {
    const got = turned(text, of);
    return "v" in got && !Number.isFinite(got.v)
      ? { why: `“${text.trim()}” is too large to be worked with` }
      : got;
  }
  function turned(text, of) {
    let v, rest;
    try {
      [v, rest] = sum(plain(text));
    } catch {
      return { why: `“${text.trim()}” is not a number` };
    }
    if (!Number.isFinite(v)) return { why: `“${text.trim()}” has no value` };
    of = of.trim();
    if (/^[\d.]/.test(rest)) return { why: `“${text.trim()}” is not a number` };
    if (!rest || rest === of) return { v };
    const no = {
      why: of
        ? `“${rest}” cannot be turned into ${of}`
        : `“${rest}” is not needed here: this is a plain number`,
    };
    // temperatures begin at another nought
    const warm = (t, u) =>
        own(KINDS, u)
          ? t + KINDS[u]
          : u === "K"
            ? t
            : u === "°F" || u === "F"
              ? ((t - 32) * 5) / 9 + 273.15
              : u === "C"
                ? t + 273.15
                : null,
      cool = own(KINDS, of) ? -273.15 : of === "K" ? 0 : null;
    if (cool !== null) {
      const t = warm(v, rest);
      return t === null ? no : { v: +(t + cool).toPrecision(15) };
    }
    const to = unit(of),
      from = unit(rest);
    if (from && to && alike(from, to))
      return { v: +((v * from.k) / to.k).toPrecision(15) };
    // 4.7k in a box of ohms; 4.7k in a box of kilohms too
    // (but m alone beside seconds or kilograms could be minutes, or metres)
    if (/^[fpnµukMG]$/.test(rest) || (rest === "m" && !/^(s|k?g)$/.test(of))) {
      const mine = to && own(PRE, of[0]) && !own(ATOMS, of) ? PRE[of[0]] : 1;
      return { v: +((v * PRE[rest]) / mine).toPrecision(15) };
    }
    return no;
  }

  // ---------------------------------------------------------------- in the page
  if (typeof document === "undefined") return { read };
  const isNum = (e) =>
    e?.tagName === "INPUT" && (e.type === "number" || "num" in e.dataset);
  /** the unit that stands beside a box */
  const unitOf = (e) =>
    (
      e.closest("tr")?.querySelector("td.unit") ??
      e.closest("label")?.querySelector("i")
    )?.textContent ?? "";
  /** a number box takes no k and no cm, and says nothing about it: a box for text does */
  function open(el) {
    if (el?.tagName !== "INPUT" || el.type !== "number" || el.disabled) return;
    el.dataset.num = el.value;
    el.type = "text";
    el.inputMode = "decimal";
    return true;
  }
  // the first press marks the whole number, to be typed over; the next one puts the cursor. The
  // page does it itself: a box whose kind changes under the mouse is not given the keys by the press.
  // Leaving another box may write the panel anew, so the box is then found by its place
  let taken = false;
  addEventListener(
    "pointerdown",
    (e) => {
      const el = e.target;
      taken =
        e.button === 0 &&
        isNum(el) &&
        !el.disabled &&
        el !== document.activeElement;
      if (!taken) return;
      const i = panel.contains(el) ? stops().indexOf(el) : -1;
      el.focus({ preventScroll: true });
      const to = el.isConnected ? el : stops()[i];
      if (!isNum(to)) return;
      to.focus({ preventScroll: true });
      to.select();
    },
    true
  );
  addEventListener("mousedown", (e) => taken && e.preventDefault(), true);
  addEventListener("focusin", (e) => open(e.target) && e.target.select());
  const close = (el) => {
    if (!("num" in (el?.dataset ?? {}))) return;
    delete el.dataset.num;
    el.type = "number";
  };
  addEventListener("focusout", (e) => close(e.target));
  // its kind changes while the mouse is on its way: changed by the press itself, the press is lost
  addEventListener("pointerover", (e) => open(e.target));
  addEventListener("pointerout", (e) => {
    if (e.target !== document.activeElement) close(e.target);
  });
  addEventListener(
    "change",
    (e) => {
      const el = e.target;
      if (!("num" in (el.dataset ?? {}))) return;
      const was = el.dataset.num,
        got = el.value.trim() ? read(el.value, unitOf(el)) : { why: "" };
      if (got.why === undefined) {
        el.value = String(got.v);
        el.dataset.num = el.value;
        return;
      }
      el.value = was;
      e.stopImmediatePropagation();
      if (got.why) toast(`${got.why}.${was ? ` It stays ${was}.` : ""}`);
    },
    true
  );
  const press = (el) => {
    if (el.value !== el.dataset.num)
      el.dispatchEvent(new Event("change", { bubbles: true }));
  };
  const panel = document.getElementById("panel"),
    stops = () =>
      [
        ...panel.querySelectorAll("input, select, button, textarea, summary"),
      ].filter((x) => !x.disabled && x.offsetParent);
  addEventListener(
    "keydown",
    (e) => {
      const el = e.target;
      if (!isNum(el)) return;
      if (e.key === "Enter") {
        // taken; and the keys are the page's again
        e.preventDefault();
        el.blur();
      } else if (e.key === "Escape") {
        el.value = el.dataset.num ?? el.value;
        el.blur();
        e.stopImmediatePropagation();
      } else if (e.key === "ArrowUp" || e.key === "ArrowDown") {
        const got = read(el.value, unitOf(el));
        if (got.why !== undefined) return;
        const own = parseFloat(el.step),
          step =
            own > 0
              ? own
              : got.v
                ? 10 ** (Math.floor(Math.log10(Math.abs(got.v)) + 1e-9) - 1)
                : 0.1,
          to =
            got.v +
            (e.key === "ArrowUp" ? 1 : -1) * step * (e.shiftKey ? 10 : 1);
        e.preventDefault();
        el.value = String(+to.toPrecision(10));
        press(el);
      } else if (e.key === "Tab" && panel.contains(el)) {
        // the panel is written anew when a value is taken: the next box is found by its place
        const at = stops().indexOf(el) + (e.shiftKey ? -1 : 1);
        if (el.value === el.dataset.num || !stops()[at]) return;
        e.preventDefault();
        press(el);
        const to = stops()[at];
        to?.focus();
        to?.select?.();
      }
    },
    true
  );
  /** the panel written anew keeps its place and the box one is in */
  {
    const draw = renderPanel,
      title = () => panel.querySelector("h3")?.textContent;
    renderPanel = () => {
      const a = document.activeElement,
        i = panel.contains(a) ? stops().indexOf(a) : -1,
        name = title(),
        top = panel.scrollTop;
      draw();
      if (title() !== name) return;
      if (top) panel.scrollTop = top;
      if (i < 0 || document.activeElement !== document.body) return;
      const to = stops()[i];
      if (to?.tagName !== a.tagName) return;
      to.focus({ preventScroll: true });
      if (isNum(to)) to.select();
    };
  }
  return { read, isNum };
})();
if (typeof module !== "undefined") module.exports = Typing;
