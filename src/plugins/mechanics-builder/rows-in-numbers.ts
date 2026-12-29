/** Rows for the graph worked out in numbers, as Desmos does it: only for the tests. */
type Value = number;
type Scope = (name: string) => Value;

/** LaTeX as the rows have it: + − · \frac \sqrt \sin \cos, powers, and letters with what is below them */
export function evaluate(text: string, of: Scope): Value {
  const tokens =
    text
      .replace(/\\left|\\right/g, "")
      .match(/\\operatorname\{\w+\}|\\?[a-zA-Z]+?_\{\w+\}|\\[a-zA-Z]+|[\d.]+|\S/g) ?? []; // prettier-ignore
  let i = 0;
  const eat = (s: string) => {
    if (tokens[i] !== s) throw new Error(`${s} missing at ${tokens.slice(i, i + 5).join("")} of ${text}`); // prettier-ignore
    i++;
  };
  const inner = (open: string, close: string) => {
    eat(open);
    const v = sum();
    eat(close);
    return v;
  };
  const atom = (): Value => {
    const s = tokens[i];
    if (s === "(") return inner("(", ")");
    i++;
    if (s === "\\frac") return inner("{", "}") / inner("{", "}");
    if (s === "\\sqrt") return Math.sqrt(inner("{", "}"));
    if (s === "\\sin" || s === "\\cos") {
      if (tokens[i] !== "(") throw new Error(`bare ${s} in ${text}`);
      return s === "\\sin" ? Math.sin(atom()) : Math.cos(atom());
    }
    if (s === "\\pi") return Math.PI;
    return /^[\d.]+$/.test(s) ? Number(s) : of(s);
  };
  const power = (): Value => {
    const base = atom();
    if (tokens[i] !== "^") return base;
    i++;
    return base ** (tokens[i] === "{" ? inner("{", "}") : atom());
  };
  const product = (): Value => {
    let v = tokens[i] === "-" ? (i++, -1) : 1;
    do {
      if (tokens[i] === "\\cdot") i++;
      v *= tokens[i] === "-" ? (i++, -power()) : power();
    } while (i < tokens.length && !["+", "-", ")", "}", ","].includes(tokens[i])); // prettier-ignore
    return v;
  };
  const sum = (): Value => {
    let v = product();
    while (tokens[i] === "+" || tokens[i] === "-")
      v += tokens[i] === "+" ? (i++, product()) : product();
    return v;
  };
  const v = sum();
  if (i < tokens.length) throw new Error(`left over: ${tokens.slice(i).join("")} of ${text}`); // prettier-ignore
  return v;
}

/** runs the list on: `value` reads a row, `step` is one tick of the clock that a graph has */
export function machineOf(list: readonly string[]) {
  const rows = new Map<string, string>();
  for (const s of list) {
    const at = s.indexOf("=");
    if (s.startsWith("\\operatorname")) continue;
    const [name, text] = [s.slice(0, at), s.slice(at + 1)];
    rows.set(name, text);
    // a point goes by its two halves
    const halves = /^\\left\((.*)\\right\)$/.exec(text);
    const pair = halves ? parted(halves[1]) : [];
    if (pair.length === 2)
      pair.forEach((half, c) => rows.set(`${name}${"xy"[c]}`, half));
  }
  const state = new Map<string, number>();
  let known = new Map<string, number>();
  const value: Scope = (name) => {
    const now = state.get(name) ?? known.get(name);
    if (now !== undefined) return now;
    const text = rows.get(name);
    if (text === undefined) throw new Error(`no row ${name}`);
    const v = evaluate(text, value);
    known.set(name, v);
    return v;
  };
  const steps = parted(rows.get("S_{tep}")!).map((s) => s.split("\\to "));
  return {
    value,
    step() {
      const next = steps.map(([name, s]): [string, number] => [name.trim(), evaluate(s, value)]); // prettier-ignore
      for (const [name, v] of next) state.set(name, v);
      known = new Map();
    },
  };
}
/** at the commas that are not within brackets */
function parted(text: string) {
  const out = [""];
  let deep = 0;
  for (const c of text) {
    if ("({[".includes(c)) deep++;
    if (")}]".includes(c)) deep--;
    if (c === "," && !deep) out.push("");
    else out[out.length - 1] += c;
  }
  return out;
}
