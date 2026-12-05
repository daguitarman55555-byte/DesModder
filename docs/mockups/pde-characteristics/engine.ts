/**
 * The first-order PDE mock-up's engine. Bundled by build.mjs into engine.js.
 *
 * The mathematics is the plugin's own, `src/plugins/ode-fields/characteristics.ts`,
 * tested against closed forms. This file only reads the mock-up's rows: the
 * PDE, its data, and sliders, using Desmos's parser.
 */
import {
  buildConfigFromGlobals,
  parseRootLatex,
  type Config,
} from "../../../text-mode-core";
import type { Definitions } from "../../../src/plugins/ode-fields/equation";
import {
  failed,
  inlineData,
  readData,
  readPDE,
  type Data,
  type PDE,
} from "../../../src/plugins/ode-fields/characteristics";

export {
  entropy,
  failed,
  foldProfile,
  shockCurves,
  solve,
} from "../../../src/plugins/ode-fields/characteristics";

let cfg: Config | undefined;
export function init(desmos: never, calc: never) {
  cfg = buildConfigFromGlobals(desmos, calc);
}
const config = () => {
  if (!cfg) throw Error("Call init first.");
  return cfg;
};

export interface Read {
  pde?: PDE;
  data?: Data;
  /** Per row: what it was read as, or why it was not. */
  rows: { kind: string; error?: string }[];
  error?: string;
}

const PARTIAL = /^[a-zA-Z]+_[a-zA-Z]$/;

export function read(latexes: string[]): Read {
  const rows: Read["rows"] = latexes.map(() => ({ kind: "" }));
  const definitions: Definitions = new Map();
  // Sliders and functions first, as the plugin reads them.
  latexes.forEach((latex, i) => {
    if (!latex.trim()) return;
    try {
      const node = parseRootLatex(config(), latex);
      if (node.type === "Assignment" && !PARTIAL.test(node.left.symbol)) {
        definitions.set(node.left.symbol, { args: [], body: node.right });
        rows[i].kind = "slider";
      } else if (node.type === "FunctionDefinition") {
        definitions.set(node.symbol.symbol, {
          args: node.argSymbols.map((a) => a.symbol),
          body: node.definition,
        });
        rows[i].kind = "function";
      }
    } catch {
      /* Not a definition. */
    }
  });
  let pde: (PDE & { inline?: string }) | undefined;
  let pdeRow = -1;
  let firstError: string | undefined;
  latexes.forEach((latex, i) => {
    if (pde || rows[i].kind || !latex.includes("_")) return;
    const r = readPDE(latex, config(), definitions);
    if (failed(r)) {
      if (!/No partial derivative|Not an equation/.test(r.error)) {
        rows[i] = { kind: "PDE", error: r.error };
        firstError ??= r.error;
      }
      return;
    }
    pde = r;
    pdeRow = i;
    rows[i].kind = `PDE, ${r.kind}`;
  });
  if (!pde)
    return {
      rows,
      error:
        firstError ??
        "Type a first-order PDE such as u_t + u u_x = 0 in a row.",
    };
  let data: Data | undefined;
  if (pde.inline !== undefined) {
    const d = inlineData(pde, pde.inline, config(), definitions);
    if (failed(d)) rows[pdeRow].error = d.error;
    else {
      data = d;
      rows[pdeRow].kind += `, data on ${pde.names[1]} = 0`;
    }
  }
  latexes.forEach((latex, i) => {
    if (i === pdeRow || rows[i].kind || !latex.trim()) return;
    const d = readData(latex, pde!, config(), definitions);
    if (!d) {
      rows[i] = { kind: "other", error: "Not read as part of the PDE." };
      return;
    }
    if (failed(d)) {
      rows[i] = { kind: "data", error: d.error };
      return;
    }
    if (data) {
      rows[i] = { kind: "data", error: "The PDE already has its data." };
      return;
    }
    data = d;
    rows[i].kind =
      `data on ${d.fixed === 1 ? pde!.names[1] : pde!.names[0]} = ${d.at}`;
  });
  if (!data)
    return {
      pde,
      rows,
      error: `Give ${pde.unknown} on a line: type {g(${pde.names[0]})} after the equation, or a row ${pde.unknown}(${pde.names[0]}, 0) = g(${pde.names[0]}).`,
    };
  return { pde, data, rows };
}
