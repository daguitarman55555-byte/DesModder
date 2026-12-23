/* One background thread of the chemistry level; chem.js hands out the jobs. */
/* global importScripts, DFTMol, DFTFree */
importScripts("dft-atom.js", "dft-mol.js");
try {
  importScripts("dft-free.js");
} catch {
  // the table has not been built (build-free.mjs): each free atom is solved when needed
}
const FINE = { nr: 65, na: 16, L: 8 };
// a free atom, as rough or as fine as the molecule it is compared with (build-free.mjs)
const free = new Map();
const freeAtom = (Z, fine) => {
  if (typeof DFTFree !== "undefined") return DFTFree[Z][+fine];
  const key = `${Z}${fine}`;
  if (!free.has(key)) free.set(key, DFTMol.free(Z, fine ? FINE : {}, fine));
  return free.get(key);
};
const JOBS = {
  /** the electrons at fixed places */
  solve({ atoms, charge, start, fine, map }) {
    const opt = { charge, ...(fine ? FINE : {}), tol: fine ? 1e-7 : 1e-6 };
    if (start && start.nb) opt.start = start;
    let R = DFTMol.solve(atoms, opt);
    // a start that leads nowhere: once more from free atoms
    if (R.steps === undefined && opt.start)
      R = DFTMol.solve(atoms, { ...opt, start: null });
    const p = DFTMol.props(R),
      out = {
        E: R.E + (fine ? DFTMol.gradients(R) : 0),
        ok: R.steps !== undefined,
        pack: DFTMol.pack(R),
        q: p.q,
        mu: p.mu,
        spin: p.spin,
        order: p.order,
        homo: p.homo,
        lumo: p.lumo,
        basis: R.M.nb,
        points: R.M.np,
        levels: p.levels.filter((l) => l[0] > -1.5 && l[0] < 0.2).slice(0, 80),
      };
    out.free = atoms.reduce((s, a) => s + freeAtom(a[0], !!fine), 0);
    if (map) out.map = JOBS.map({ R, ...map });
    return out;
  },
  /** the change of the electrons, summed along the line of sight, and the potential */
  map({ R, x0, y0, d, nx, ny, turn }) {
    const pts = [],
      nz = 24,
      dz = 0.42,
      [e1, e2, e3] = turn,
      at = (x, y, z) => [
        x * e1[0] + y * e2[0] + z * e3[0],
        x * e1[1] + y * e2[1] + z * e3[1],
        x * e1[2] + y * e2[2] + z * e3[2],
      ];
    for (let j = 0; j < ny; j++)
      for (let i = 0; i < nx; i++)
        for (let k = 0; k < nz; k++)
          pts.push(at(x0 + i * d, y0 + j * d, (k - nz / 2 + 0.5) * dz));
    const g = DFTMol.gathered(R, pts),
      sum = new Float32Array(nx * ny),
      pot = new Float32Array(nx * ny);
    for (let p = 0; p < sum.length; p++) {
      for (let k = 0; k < nz; k++) sum[p] += g[p * nz + k] * dz;
      const i = p % nx,
        j = (p - i) / nx;
      pot[p] = DFTMol.potential(R.M, ...at(x0 + i * d, y0 + j * d, 0));
    }
    return { x0, y0, d, nx, ny, sum, pot };
  },
  /** energies a little to either side, for some of the coordinates */
  pull({ atoms, pack, jobs, h }) {
    return jobs.map(([a, i]) => {
      const e = [1, -1].map((s) => {
        const X = atoms.map((x) => [...x]);
        X[a][i + 1] += s * h;
        return DFTMol.carried(pack, X, {});
      });
      return (e[1] - e[0]) / (2 * h);
    });
  },
  /** forces with one atom moved: a column of the vibrations' matrix */
  column({ atoms, start }) {
    let R = DFTMol.solve(atoms, { start, tol: 1e-9 });
    // the last digits can stay restless; the forces need only these
    if (R.steps === undefined) R = DFTMol.solve(atoms, { start, tol: 1e-7 });
    return DFTMol.forces(R, { flat: false });
  },
  ion({ atoms, charge }) {
    // a bare proton: energies count from the plain atom's, so it stands that much up
    if (atoms.length === 1 && atoms[0][0] === charge)
      return -DFTMol.element(charge).E;
    const R = DFTMol.solve(atoms, { charge, tol: 1e-6 });
    return R.steps === undefined ? null : R.E; // not settled: no answer, not a wrong one
  },
};
self.onmessage = ({ data }) => {
  try {
    self.postMessage({ id: data.id, out: JOBS[data.job](data) });
  } catch (e) {
    self.postMessage({ id: data.id, error: String(e.message ?? e) });
  }
};
