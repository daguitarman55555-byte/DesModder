// Bundles the matrix-rows mock-up's engine (the real parser, differentiator and
// emitter) for index.html.
//   node docs/mockups/matrix-rows/build.mjs
import esbuild from "esbuild";
import { fileURLToPath } from "url";
import path from "path";

const here = path.dirname(fileURLToPath(import.meta.url));

await esbuild.build({
  entryPoints: [path.join(here, "engine.ts")],
  bundle: true,
  format: "iife",
  globalName: "MatrixEngine",
  outfile: path.join(here, "engine.js"),
  target: "es2022",
  legalComments: "none",
  logLevel: "info",
});
