/* eslint-disable no-console */
/*
 * Fetches the SymPy and mpmath wheels the CAS worker loads (src/cas,
 * public/cas/worker.js) into vendor/sympy/wheels, straight from PyPI, and
 * refuses any file whose SHA-256 is not the one PyPI publishes for that
 * release. Pyodide itself comes from npm (the exact "pyodide" devDependency),
 * which package-lock.json checks the same way.
 *
 * The build runs this when a wheel is missing; run it by hand with
 * `node scripts/vendor-sympy.mjs`. To move to newer releases, change the
 * versions and hashes below, copying the hashes from
 * https://pypi.org/pypi/<name>/<version>/json, never from a download.
 */
import { createHash } from "crypto";
import { promises as fs } from "fs";
import path from "path";
import { fileURLToPath } from "url";

export const WHEELS = [
  {
    file: "sympy-1.14.0-py3-none-any.whl",
    url: "https://files.pythonhosted.org/packages/a2/09/77d55d46fd61b4a135c444fc97158ef34a095e5681d0a6c10b75bf356191/sympy-1.14.0-py3-none-any.whl",
    sha256: "e091cc3e99d2141a0ba2847328f5479b05d94a6635cb96148ccb3f34671bd8f5",
  },
  {
    file: "mpmath-1.3.0-py3-none-any.whl",
    url: "https://files.pythonhosted.org/packages/43/e3/7d92a15f894aa0c9c4b49b8ee9ac9850d6e63b03c9c32c0367a13ae62209/mpmath-1.3.0-py3-none-any.whl",
    sha256: "a0b2b9fe80bbcd81a6647ff13108738cfb482d481d826cc0e02f5b35e5c88d2c",
  },
];

const root = path.join(path.dirname(fileURLToPath(import.meta.url)), "..");
export const wheelDir = path.join(root, "vendor", "sympy", "wheels");

const sha256 = (bytes) => createHash("sha256").update(bytes).digest("hex");

async function hashOf(file) {
  try {
    return sha256(await fs.readFile(file));
  } catch {
    return null;
  }
}

/** True when every wheel is on disk with the pinned hash. */
export async function wheelsReady() {
  for (const w of WHEELS)
    if ((await hashOf(path.join(wheelDir, w.file))) !== w.sha256) return false;
  return true;
}

export async function vendorSympy() {
  await fs.mkdir(wheelDir, { recursive: true });
  for (const w of WHEELS) {
    const target = path.join(wheelDir, w.file);
    if ((await hashOf(target)) === w.sha256) continue;
    console.log(`Downloading ${w.file}`);
    const response = await fetch(w.url);
    if (!response.ok)
      throw new Error(`${w.file}: HTTP ${response.status} from ${w.url}`);
    const bytes = Buffer.from(await response.arrayBuffer());
    const got = sha256(bytes);
    if (got !== w.sha256)
      throw new Error(
        `${w.file}: SHA-256 ${got} is not the published ${w.sha256}; not saved`
      );
    await fs.writeFile(target, bytes);
  }
  // Anything else in the folder (an older release, a stray file) would be
  // shipped by the build, so it goes.
  const keep = new Set(WHEELS.map((w) => w.file));
  for (const name of await fs.readdir(wheelDir))
    if (!keep.has(name))
      await fs.rm(path.join(wheelDir, name), { force: true });
  console.log("SymPy wheels ready in", path.relative(root, wheelDir));
}

if (process.argv[1] === fileURLToPath(import.meta.url))
  vendorSympy().catch((e) => {
    console.error(String(e?.message ?? e));
    process.exit(1);
  });
