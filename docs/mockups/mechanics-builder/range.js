/**
 * The values a property of a part may have. A specification gives its least (min), its greatest
 * (max) and whether it counts something (whole). Where it gives no greatest, its unit does: a
 * block a thousand kilometres long, or a memory of a million address bits, would only stop the page.
 */
const Range = (() => {
  const TOP = {
    m: 1e3,
    cm: 1e4,
    mm: 1e5,
    "°": 360,
    "%": 100,
    "grid steps": 100,
    steps: 100,
    "N·s/m": 1e5,
    "N·m·s": 1e5,
    "N·s": 1e5,
  };
  const of = (f) => [f.min ?? -1e40, f.max ?? TOP[f.unit] ?? 1e40];
  /** the nearest value to v that f may have */
  const near = (f, v) => {
    const [lo, hi] = of(f);
    return Math.min(hi, Math.max(lo, f.whole ? Math.round(v) : v));
  };
  const changed = [];
  const say = (x) =>
    Math.abs(x) >= 1e5 ? x.toExponential(0) : String(x).replace("-", "−");
  return {
    near,
    /** the same for a value that was typed; says so where it is not what was typed */
    typed(f, v) {
      const x = near(f, v);
      if (x !== v) {
        const [lo, hi] = of(f),
          name = `“${f.label}”`,
          unit = f.unit && !f.unit.startsWith("°") ? ` ${f.unit}` : f.unit;
        toast(
          v < lo
            ? `${name} is at least ${say(lo)}${unit}.`
            : v > hi
              ? `${name} is at most ${say(hi)}${unit}.`
              : `${name} is a whole number.`
        );
      }
      return x;
    },
    /** a part from a file */
    tidy(spec, props) {
      for (const k in spec)
        if (typeof props?.[k] === "number") {
          const was = props[k];
          props[k] = near(spec[k], was);
          if (props[k] !== was)
            changed.push(
              `${spec[k].label} ${say(was)} → ${say(props[k])}${spec[k].unit ? ` ${spec[k].unit}` : ""}`
            );
        }
    },
    /** what tidy had to change since it was last asked, in words */
    changes: () => changed.splice(0),
  };
})();
