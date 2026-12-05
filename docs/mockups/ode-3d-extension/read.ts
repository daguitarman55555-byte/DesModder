import { differentiate } from "../../../src/symbolic";
import {
  buildConfigFromGlobals,
  parseRootLatex,
  parseLatex,
} from "../../../text-mode-core";
import {
  expandDefinitions,
  compileExpression,
  type Definitions,
} from "../../../src/plugins/ode-fields/equation";
import { DERIVATIVE } from "../ode-systems/engine.ts";
import * as PDE from "../pde-characteristics/engine.ts";
import {
  splitStarts,
  topLevelParts,
} from "../../../src/plugins/ode-fields/starts";
import { partialsToSubscripts } from "./operators";
export function read(
  desmos: never,
  calc: never,
  rows: { id: string; latex: string }[]
) {
  const cfg = buildConfigFromGlobals(desmos, calc);
  PDE.init(desmos, calc);
  const definitions: Definitions = new Map();
  for (const r of rows) {
    try {
      const n = parseRootLatex(cfg, r.latex);
      if (
        n.type === "Assignment" &&
        !["x", "y", "z", "t"].includes(n.left.symbol)
      )
        definitions.set(n.left.symbol, { args: [], body: n.right });
      else if (n.type === "FunctionDefinition")
        definitions.set(n.symbol.symbol, {
          args: n.argSymbols.map((a) => a.symbol),
          body: n.definition,
        });
    } catch {}
  }
  const tree = (s: string, vars: string[]) =>
    expandDefinitions(parseLatex(cfg, s), definitions, new Set(vars));
  const num = (s: string) => {
    const n = compileExpression(s, cfg, [], definitions)({});
    if (!Number.isFinite(n))
      throw Error("Starting coordinates must be finite.");
    return n;
  };
  const partial = rows
    .map((r) => ({
      r,
      m:
        r.latex.includes("partial") || r.latex.includes("∂")
          ? /^([a-zA-Z])_\{([xyz])\}$/.exec(partialsToSubscripts(r.latex))
          : null,
    }))
    .find((v) => v.m);
  if (partial) {
    const { r, m } = partial;
    const def = definitions.get(m![1]);
    if (!def) throw Error("Define the differentiated scalar function first.");
    const n = tree(m![1] + "\\left(" + def.args.join(",") + "\\right)", [
      "x",
      "y",
      "z",
    ]);
    return {
      kind: "scalar",
      owned: [r.id],
      tree: differentiate(n, m![2]),
      slice: 0,
    };
  }
  const grad = rows.find((r) => /^(?:∇|\\nabla)\s*/.test(r.latex));
  if (grad) {
    let operand = grad.latex.replace(/^(?:∇|\\nabla)\s*/, "");
    if (definitions.has(operand)) {
      const d = definitions.get(operand)!;
      operand = operand + "\\left(" + d.args.join(",") + "\\right)";
    }
    const n = tree(operand, ["x", "y", "z"]);
    return {
      kind: "system",
      gradient: true,
      owned: [grad.id],
      names: ["x", "y", "z"],
      trees: ["x", "y", "z"].map((v) => differentiate(n, v)),
      starts: [],
      autonomous: true,
    };
  }
  const converted = rows.map((r) => partialsToSubscripts(r.latex));
  if (converted.some((s) => /_[{]?[xt]/.test(s) && s.includes("="))) {
    const result = PDE.read(converted);
    if (result.error || !result.pde || !result.data)
      throw Error(result.error ?? "Missing PDE data");
    const p = result.pde,
      d = result.data,
      [h, v] = p.names,
      u = p.unknown;
    const sides = topLevelParts(p.latex.replace("=", ","));
    if (sides.length !== 2) throw Error("PDE needs one equality.");
    return {
      kind: "pde",
      owned: rows
        .filter(
          (_, i) =>
            result.rows[i].kind.startsWith("PDE") ||
            result.rows[i].kind === "data"
        )
        .map((r) => r.id),
      names: p.names,
      unknown: u,
      pdeKind: p.kind,
      conservation: !!p.speed,
      fixed: d.fixed,
      at: d.at,
      residual: tree(`\\left(${sides[0]}\\right)-\\left(${sides[1]}\\right)`, [
        h,
        v,
        u,
        `${u}_${h}`,
        `${u}_${v}`,
      ]),
      data: tree(d.latex, [p.names[1 - d.fixed]]),
    };
  }
  const derivatives: {
    name: string;
    rhs: string;
    id: string;
    starts: string[][];
  }[] = [];
  for (const r of rows) {
    const s = splitStarts(r.latex);
    for (const re of DERIVATIVE) {
      const m = re.exec(s.latex);
      if (m) {
        derivatives.push({ name: m[1], rhs: m[2], id: r.id, starts: s.starts });
        break;
      }
    }
  }
  if (derivatives.length !== 2 && derivatives.length !== 3)
    throw Error("Type two or three derivative rows and a starting point.");
  const names = derivatives.map((d) => d.name);
  if (new Set(names).size !== names.length)
    throw Error("State variables must be distinct.");
  const starts = derivatives.flatMap((d) => d.starts).map((s) => s.map(num));
  for (const r of rows) {
    if (r.latex.startsWith("\\left(") && r.latex.endsWith("\\right)")) {
      const s = topLevelParts(r.latex.slice(6, -7));
      if (s.length === names.length) starts.push(s.map(num));
    }
  }
  if (starts.some((s) => s.length !== names.length))
    throw Error("Each start needs one coordinate per state variable.");
  if (!starts.length)
    throw Error(
      "Type a starting point row, or coordinates in braces after an ODE."
    );
  return {
    kind: "system",
    owned: derivatives.map((d) => d.id),
    names,
    starts,
    trees: derivatives.map((d) => tree(d.rhs, [...names, "t"])),
    autonomous: !derivatives.some((d) =>
      /(^|[^a-zA-Z\\])t([^a-zA-Z]|$)/.test(d.rhs)
    ),
  };
}
