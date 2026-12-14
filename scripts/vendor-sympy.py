"""
Puts Pyodide, SymPy and mpmath where the build copies them (vendor/sympy),
from a CalcForge archive (Rafael's app, which bundles Pyodide 0.27.7 with
SymPy 1.14.0 as source): python scripts/vendor-sympy.py <CalcForge.zip>

Only Pyodide's own files and the standard library, SymPy and mpmath
bundles are taken; CalcForge's engine stays out. About 38 MB unpacked.
"""

import json
import os
import shutil
import sys
import zipfile

KEEP_PY = ["pyodide.js", "pyodide.asm.js", "pyodide.asm.wasm", "pyodide-lock.json"]
KEEP_BUNDLES = ["stdlib", "sympy", "mpmath"]


def main(archive, out="vendor/sympy"):
    if os.path.isdir(out):
        shutil.rmtree(out)
    os.makedirs(os.path.join(out, "py"))
    os.makedirs(os.path.join(out, "bundles"))
    with zipfile.ZipFile(archive) as z:
        manifest = json.loads(z.read("bundles/manifest.json"))
        kept = {name: manifest[name] for name in KEEP_BUNDLES}
        for name in KEEP_PY:
            with open(os.path.join(out, "py", name), "wb") as f:
                f.write(z.read("py/" + name))
        for files in kept.values():
            for path in files:
                with open(os.path.join(out, path), "wb") as f:
                    f.write(z.read(path))
    with open(os.path.join(out, "bundles", "manifest.json"), "w") as f:
        json.dump(kept, f, indent=1)
    print("vendored into", out)


if __name__ == "__main__":
    main(*sys.argv[1:])
