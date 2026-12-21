// Bundles the mechanics builder mock-up's engine for index.html.
//   node docs/mockups/mechanics-builder/build.mjs
import esbuild from "esbuild";
import { fileURLToPath } from "url";
import path from "path";

const here = path.dirname(fileURLToPath(import.meta.url));

await esbuild.build({
  entryPoints: [path.join(here, "engine.ts")],
  bundle: true,
  format: "iife",
  globalName: "MechEngine",
  outfile: path.join(here, "engine.js"),
  target: "es2022",
  legalComments: "none",
  logLevel: "info",
});
