// Two ways to read an equation out of a real Desmos calculator, measured on the calculator itself:
//  by values: a helper expression f([x₁, …, xₙ]) whose listValue Desmos works out;
//  by text:   the LaTeX of the row, read by equation.js.
const DesmosRead = (() => {
  // the key of the public Desmos examples, as the mechanics builder uses it
  const SRC =
    "https://www.desmos.com/api/v1.13/calculator.js?apiKey=dcb31709b452b1cf9dc26972add0fda6";
  let calc = null;
  function load(host) {
    if (calc) return Promise.resolve(calc);
    return new Promise((done, no) => {
      const s = document.createElement("script");
      s.src = SRC;
      s.onload = () => {
        host.classList.add("on");
        calc = Desmos.GraphingCalculator(host, {
          settingsMenu: false,
          keypad: false,
        });
        done(calc);
      };
      s.onerror = () =>
        no(new Error("Desmos did not load. Is there a connection?"));
      document.head.append(s);
    });
  }
  const middle = (a) => a.sort((p, q) => p - q)[a.length >> 1];
  /** sets something and waits until the helper has a new value that passes ok */
  const wait = (h, kind, change, ok) =>
    new Promise((done, no) => {
      const t0 = performance.now();
      const late = setTimeout(() => {
        h.unobserve(kind);
        no(new Error("no answer in 8 s"));
      }, 8000);
      h.observe(kind, () => {
        const v = h[kind];
        if (v === undefined || !ok(v)) return;
        clearTimeout(late);
        h.unobserve(kind);
        done([performance.now() - t0, v]);
      });
      change();
    });
  async function measure(host) {
    const c = await load(host);
    const out = [];
    const text =
      "f_{m}\\left(x\\right)=4\\sin\\left(x-a_{m}\\right)+\\frac{x^{2}}{10}";
    // on its own rows, taken away at the end
    c.setExpression({ id: "a", latex: "a_{m}=1" });
    c.setExpression({ id: "f", latex: text });
    const truth = (x, a) => 4 * Math.sin(x - a) + (x * x) / 10,
      slope = (x, a) => 4 * Math.cos(x - a) + x / 5;
    const { compile, row, diff } = Equation,
      slots = new Map([
        ["x", 0],
        ["a_m", 1],
      ]);
    // by values
    for (const n of [1, 100, 1000, 10000])
      for (const [what, name, exact] of [
        ["f", "f_{m}", truth],
        ["f′", "f_{m}'", slope],
      ]) {
        if (what === "f′" && n !== 1000) continue;
        const xs = Array.from(
          { length: n },
          (_, i) => -10 + (20 * (i + 0.5)) / n
        );
        const list = `${name}\\left(\\left[${xs.map((x) => x.toFixed(6)).join(",")}\\right]\\right)`;
        const nums = xs.map((x) => +x.toFixed(6));
        const t0 = performance.now(),
          h = c.HelperExpression({ latex: list });
        const [first, v0] = await wait(
          h,
          "listValue",
          () => {},
          (v) => v.length === n
        );
        const made = performance.now() - t0;
        // then the slider moves: how long until the new values are here
        const later = [];
        let v = v0,
          a = 1;
        for (let k = 0; k < 9; k++) {
          a = 1 + (k + 1) / 8;
          const want = exact(nums[0], a);
          const [ms, got] = await wait(
            h,
            "listValue",
            () => c.setExpression({ id: "a", latex: `a_{m}=${a}` }),
            (q) => Math.abs(q[0] - want) < 1e-6
          );
          later.push(ms);
          v = got;
        }
        const off = Math.max(
          ...nums.map((x, i) => Math.abs(v[i] - exact(x, a)))
        );
        out.push({
          how: `Desmos, ${what} at ${n} ${n > 1 ? "places" : "place"}`,
          first: Math.max(first, made),
          again: middle(later),
          worst: Math.max(...later),
          off,
          n,
        });
        h.latex = "0";
        c.setExpression({ id: "a", latex: "a_{m}=1" });
        await new Promise((r) => setTimeout(r, 60));
      }
    // by text: what Desmos keeps of the row is read here
    const kept = c.getExpressions().find((e) => e.id === "f").latex;
    const reads = [];
    let f, d;
    for (let k = 0; k < 50; k++) {
      const t0 = performance.now(),
        r = row(kept);
      f = compile(r.tree, slots);
      d = compile(diff(r.tree, "x"), slots);
      reads.push(performance.now() - t0);
    }
    for (const n of [1000, 10000]) {
      const xs = Array.from(
          { length: n },
          (_, i) => -10 + (20 * (i + 0.5)) / n
        ),
        ts = [];
      let off = 0;
      for (let k = 0; k < 30; k++) {
        const t0 = performance.now();
        let s = 0;
        for (const x of xs) s += f([x, 1.5]) + d([x, 1.5]);
        ts.push(performance.now() - t0 + 0 * s);
      }
      for (const x of xs)
        off = Math.max(
          off,
          Math.abs(f([x, 1.5]) - truth(x, 1.5)),
          Math.abs(d([x, 1.5]) - slope(x, 1.5))
        );
      out.push({
        how: `Read here, f and f′ at ${n} places`,
        first: Math.max(...reads),
        again: middle(ts),
        worst: Math.max(...ts),
        off,
        n,
      });
    }
    for (const id of ["f", "a"]) c.removeExpression({ id });
    return { kept, rows: out };
  }
  return { measure, load };
})();
