const fs = require("node:fs"),
  path = require("node:path"),
  crypto = require("node:crypto"),
  os = require("node:os"),
  { spawnSync } = require("node:child_process");
const root = path.resolve(__dirname, "../../..");
process.chdir(root);
const cached = path.join(
  root,
  "node_modules/.cache/desmos/calculator_desktop.js"
);
if (!fs.existsSync(cached))
  throw Error(
    "No cached Desmos build. Run the normal repository test setup online first."
  );
console.log(
  "Cached Desmos SHA-256:",
  crypto.createHash("sha256").update(fs.readFileSync(cached)).digest("hex")
);
const config = require(path.join(root, "jest-config/jest-unit.config.js"));
config.rootDir = root;
delete config.globalSetup;
const dir = fs.mkdtempSync(path.join(os.tmpdir(), "ode3d-tests-"));
const file = path.join(dir, "config.json");
fs.writeFileSync(file, JSON.stringify(config));
try {
  const result = spawnSync(
    process.execPath,
    [
      path.join(root, "node_modules/jest/bin/jest.js"),
      "--config",
      file,
      "--runInBand",
      "docs/mockups/ode-3d-extension",
      "src/plugins/ode-fields/worker-tree.unit.test.ts",
    ],
    { stdio: "inherit" }
  );
  process.exitCode = result.status ?? 1;
} finally {
  fs.rmSync(dir, { recursive: true, force: true });
}
