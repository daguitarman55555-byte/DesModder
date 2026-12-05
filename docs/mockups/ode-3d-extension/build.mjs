import esbuild from "esbuild";
import { fileURLToPath } from "node:url";
import path from "node:path";
import { mkdir, copyFile, writeFile } from "node:fs/promises";
const here = path.dirname(fileURLToPath(import.meta.url)),
  out = path.join(here, "extension");
await mkdir(out, { recursive: true });
await esbuild.build({
  entryPoints: [path.join(here, "main.ts"), path.join(here, "worker.ts")],
  bundle: true,
  platform: "browser",
  format: "iife",
  target: "es2022",
  outdir: out,
  logLevel: "info",
});
await copyFile(path.join(here, "content.js"), path.join(out, "content.js"));
await writeFile(
  path.join(out, "manifest.json"),
  JSON.stringify(
    {
      manifest_version: 3,
      name: "ODE PDE 3D research mock-up",
      version: "0.1.0",
      description: "Local ODE/PDE renderer comparison on Desmos 3D",
      content_scripts: [
        {
          matches: ["https://www.desmos.com/3d*"],
          js: ["content.js"],
          run_at: "document_idle",
        },
      ],
      web_accessible_resources: [
        {
          resources: ["main.js", "worker.js"],
          matches: ["https://www.desmos.com/*"],
        },
      ],
    },
    null,
    2
  )
);
