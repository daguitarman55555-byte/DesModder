/*
 * SymPy for the extension: boots Pyodide (node_modules/pyodide, copied to
 * py/ by the build) with its own standard library, unpacks the SymPy and
 * mpmath wheels from PyPI (wheels/, fetched and hash-checked by
 * scripts/vendor-sympy.mjs), then answers requests through cas.py. Runs in a
 * dedicated worker, started by the offscreen document in Chrome and by the
 * background page in Firefox.
 */
/* eslint-disable */
importScripts("py/pyodide.js");

const base = new URL("./", self.location.href).href;
const WHEELS = [
  "mpmath-1.3.0-py3-none-any.whl",
  "sympy-1.14.0-py3-none-any.whl",
];

async function bytes(url) {
  const r = await fetch(base + url);
  if (!r.ok) throw new Error(url + " " + r.status);
  return r.arrayBuffer();
}

let py = null;
async function boot() {
  py = await loadPyodide({ indexURL: base + "py/" });
  for (const wheel of WHEELS)
    py.unpackArchive(await bytes("wheels/" + wheel), "wheel");
  py.FS.writeFile(
    "/home/pyodide/cas.py",
    await (await fetch(base + "cas.py")).text()
  );
  py.runPython('import sys; sys.path.insert(0, "/home/pyodide"); import cas');
  postMessage({ type: "ready" });
}

const booting = boot().catch((e) => {
  postMessage({ type: "fatal", error: String((e && e.message) || e) });
  throw e;
});

onmessage = async (event) => {
  const { id, request } = event.data;
  let answer;
  try {
    await booting;
    answer = JSON.parse(py.globals.get("cas").run(JSON.stringify(request)));
  } catch (e) {
    answer = { ok: false, error: String((e && e.message) || e).slice(0, 200) };
  }
  postMessage({ type: "answer", id, answer });
};
