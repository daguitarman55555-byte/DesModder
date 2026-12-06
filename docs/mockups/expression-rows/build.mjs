// Bundles the calculus mock-up's engine (Physics Lab's real derivative and
// integral code from src/) for this mock-up's rows.
//   node docs/mockups/expression-rows/build.mjs
import esbuild from "esbuild";
import { fileURLToPath } from "url";
import path from "path";

const here = path.dirname(fileURLToPath(import.meta.url));

await esbuild.build({
  entryPoints: [path.join(here, "../calculus-tab/engine.ts")],
  bundle: true,
  format: "iife",
  globalName: "CalcEngine",
  outfile: path.join(here, "engine.js"),
  target: "es2022",
  legalComments: "none",
  logLevel: "info",
});
