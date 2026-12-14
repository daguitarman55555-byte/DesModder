/*
 * SymPy for the extension: boots Pyodide with SymPy and mpmath from the
 * extension's own files (vendor/sympy, see scripts/vendor-sympy.py), then
 * answers requests through cas.py. Runs in a dedicated worker, started by
 * the offscreen document in Chrome and by the background page in Firefox.
 *
 * The boot is CalcForge's (Rafael's app): Pyodide wants its standard library
 * as a zip, so the bundled files are written into one, stored, in memory.
 */
/* eslint-disable */
importScripts("py/pyodide.js");

const base = new URL("./", self.location.href).href;
const enc = new TextEncoder();

const CRC = (() => {
  const t = new Uint32Array(256);
  for (let n = 0; n < 256; n++) {
    let c = n;
    for (let k = 0; k < 8; k++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1;
    t[n] = c >>> 0;
  }
  return t;
})();
function crc32(b) {
  let c = 0xffffffff;
  for (let i = 0; i < b.length; i++) c = CRC[(c ^ b[i]) & 255] ^ (c >>> 8);
  return (c ^ 0xffffffff) >>> 0;
}
function makeZip(files) {
  const chunks = [];
  const central = [];
  let off = 0;
  for (const [name, text] of Object.entries(files)) {
    const nb = enc.encode(name);
    const data = enc.encode(text);
    const crc = crc32(data);
    const h = new DataView(new ArrayBuffer(30));
    h.setUint32(0, 0x04034b50, true);
    h.setUint16(4, 20, true);
    h.setUint32(14, crc, true);
    h.setUint32(18, data.length, true);
    h.setUint32(22, data.length, true);
    h.setUint16(26, nb.length, true);
    chunks.push(new Uint8Array(h.buffer), nb, data);
    const c = new DataView(new ArrayBuffer(46));
    c.setUint32(0, 0x02014b50, true);
    c.setUint16(4, 20, true);
    c.setUint16(6, 20, true);
    c.setUint32(16, crc, true);
    c.setUint32(20, data.length, true);
    c.setUint32(24, data.length, true);
    c.setUint16(28, nb.length, true);
    c.setUint32(42, off, true);
    central.push(new Uint8Array(c.buffer), nb);
    off += 30 + nb.length + data.length;
  }
  const size = central.reduce((s, a) => s + a.length, 0);
  const count = Object.keys(files).length;
  const e = new DataView(new ArrayBuffer(22));
  e.setUint32(0, 0x06054b50, true);
  e.setUint16(8, count, true);
  e.setUint16(10, count, true);
  e.setUint32(12, size, true);
  e.setUint32(16, off, true);
  return new Blob([...chunks, ...central, new Uint8Array(e.buffer)], {
    type: "application/zip",
  });
}
async function loadBundle(urls) {
  const parts = await Promise.all(
    urls.map((u) =>
      fetch(base + u).then((r) => {
        if (!r.ok) throw new Error(u + " " + r.status);
        return r.json();
      })
    )
  );
  return Object.assign({}, ...parts);
}

let py = null;
async function boot() {
  const manifest = await (await fetch(base + "bundles/manifest.json")).json();
  const stdlib = await loadBundle(manifest.stdlib);
  py = await loadPyodide({
    indexURL: base + "py/",
    stdLibURL: URL.createObjectURL(makeZip(stdlib)),
  });
  const site = py.runPython("import site; site.getsitepackages()[0]");
  for (const name of ["mpmath", "sympy"]) {
    const files = await loadBundle(manifest[name]);
    for (const [path, text] of Object.entries(files)) {
      const full = site + "/" + path;
      py.FS.mkdirTree(full.slice(0, full.lastIndexOf("/")));
      py.FS.writeFile(full, text);
    }
  }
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
