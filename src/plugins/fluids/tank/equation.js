// An equation in x, y, z and t as a solid: what is on the left less what is
// on the right is below nought inside it. So z = f(x, y, t) is solid beneath,
// and x^2 + y^2 + z^2 = 1 inside. As in Desmos z is up; the solver's up is y.

const CALLS = {
  sin: 1,
  cos: 1,
  tan: 1,
  tanh: 1,
  exp: 1,
  sqrt: 1,
  abs: 1,
  min: 2,
  max: 2,
};
const NAMES = { x: "p.x", y: "p.z", z: "p.y", t: "t", pi: "3.14159265" };

/** `text` as code for the graphics card, and as a function for this page. */
export function solidOf(text) {
  const tokens = text.match(/\d*\.?\d+|[a-z]+|\S/gi) ?? [];
  let at = 0;
  const next = (want) => {
    if (want && tokens[at] !== want)
      throw new Error(
        `${want} is missing${at ? ` after ${tokens[at - 1]}` : ""}`
      );
    return tokens[at++];
  };
  function atom() {
    const s = next();
    if (s === "(") {
      const inner = sum();
      next(")");
      return `(${inner})`;
    }
    if (/^[\d.]/.test(s ?? ""))
      return s.includes(".") ? `0${s}`.replace(/^0(\d)/, "$1") : `${s}.0`;
    if (Object.hasOwn(NAMES, s)) return NAMES[s];
    if (!Object.hasOwn(CALLS, s))
      throw new Error(`${s ?? "Something"} is not known here`);
    next("(");
    const parts = [sum()];
    while (parts.length < CALLS[s]) {
      next(",");
      parts.push(sum());
    }
    next(")");
    return `${s}(${parts.join(", ")})`;
  }
  function power() {
    const base = atom();
    if (tokens[at] !== "^") return base;
    next();
    // Multiplied out: the card's own power knows no negative numbers.
    const n = Number(next());
    if (!(n >= 1 && n <= 8 && n % 1 === 0))
      throw new Error("Powers here are whole, 1 to 8");
    return `(${Array(n).fill(base).join(" * ")})`;
  }
  function signed() {
    if (tokens[at] !== "-") return power();
    next();
    return `(-${signed()})`;
  }
  function product() {
    let out = signed();
    for (;;) {
      const s = tokens[at];
      if (s === "*" || s === "/") {
        next();
        out = `${out} ${s} ${signed()}`;
      } else if (s && /^[\d.a-z(]/i.test(s)) out = `${out} * ${power()}`;
      else return out;
    }
  }
  function sum() {
    let out = product();
    while (tokens[at] === "+" || tokens[at] === "-")
      out = `${out} ${next()} ${product()}`;
    return out;
  }
  const left = sum();
  next("=");
  const right = sum();
  if (at < tokens.length) throw new Error(`${tokens[at]} is one too many`);
  const code = `(${left}) - (${right})`;
  // A name not known was refused above, so this is arithmetic and no more.
  // eslint-disable-next-line @typescript-eslint/no-implied-eval, no-new-func
  const make = new Function(
    "p",
    "t",
    `const {${Object.keys(CALLS).join(",")}} = Math; return ${code};`
  );
  return {
    text,
    code,
    graph: left.trim() === "p.y" && !right.includes("p.y"),
    at: (x, y, z, t = 0) => make({ x, y, z }, t),
  };
}

// What was read of the graph (drawn.js): how far off it is at the corners of
// the cells, at two moments, and in between them on its way.
const DRAWN = /* wgsl */ `
@group(1) @binding(0) var shape_from: texture_3d<f32>;
@group(1) @binding(1) var shape_to: texture_3d<f32>;
@group(1) @binding(2) var shape_soft: sampler;
@group(1) @binding(3) var<uniform> shape: vec4<f32>; // a cell, how long it takes
fn level(p: vec3<f32>, t: f32) -> f32 {
  let at = (p / shape.x + 0.5) / vec3<f32>(textureDimensions(shape_from));
  let way = clamp(t / shape.y, 0.0, 1.0);
  return mix(textureSampleLevel(shape_from, shape_soft, at, 0.0).x, textureSampleLevel(shape_to, shape_soft, at, 0.0).x, way);
}`;

/** The same for both programs on the card: how far off, and which way out. */
export const SURFACE = (solid) => /* wgsl */ `
${solid?.drawn ? DRAWN : `fn level(p: vec3<f32>, t: f32) -> f32 { return ${solid?.code ?? "1e3"}; }`}
// The way out of the solid, and how far off its surface is. To first order,
// which is what is asked of it: it is used within a cell of the surface.
fn surface(p: vec3<f32>, t: f32) -> vec4<f32> {
  ${
    solid
      ? `let e = vec2<f32>(${solid.drawn ? "0.5 * shape.x" : "0.002"}, 0.0);
  let g = vec3<f32>(
    level(p + e.xyy, t) - level(p - e.xyy, t),
    level(p + e.yxy, t) - level(p - e.yxy, t),
    level(p + e.yyx, t) - level(p - e.yyx, t)) / (2.0 * e.x);
  let l = max(length(g), 1e-3);
  return vec4<f32>(g / l, level(p, t) / l);`
      : "return vec4<f32>(0.0, 1.0, 0.0, 1e3);"
  }
}`;
