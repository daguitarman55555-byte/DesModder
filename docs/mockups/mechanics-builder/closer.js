/*
 * What a machine part is made of belongs on a smaller level, and only its effect shows on this
 * one. The way down from each part: the nuclei whose decays kick a mass, the copper in a motor's
 * windings, the iron of a magnet, the water in a tank.
 */
const Closer = (() => {
  const NUCLEI = {
    "Po-210": "Po210",
    "Rn-222": "Rn222",
    "Ra-226": "Ra226",
    "U-238": "U238",
    "Am-241": "Am241",
  };
  /** puts a sample on a level, unless something else was built there */
  const fill = (B, list, make) => {
    const mine = (x) => x.sample;
    if (list().some((x) => !mine(x)) && !B.untouched) return false;
    B.clear();
    make();
    for (const x of list()) x.sample = true;
    B.untouched = false;
    return true;
  };
  const nuclei = (N, name) => {
    const k = NUCLEI[name];
    for (let i = 0; i < 3; i++) N.add(k, (i - 1) * 45, 0);
  };
  const WAYS = {
    recoil: {
      level: "nucleus",
      words: "Go to its nuclei",
      set: (L, p) =>
        fill(
          L.nucleus,
          () => L.nucleus.b,
          () => {
            L.nucleus.view = 2e-13;
            nuclei(L.nucleus, p.recoil.name);
          }
        ),
    },
    copper: {
      level: "chem",
      words: "Go to its copper atoms",
      set: (L) => atoms(L.chem, ["Cu"]),
    },
    magnet: {
      level: "chem",
      words: "Go to its iron atoms",
      set: (L) => atoms(L.chem, ["Fe"]),
    },
    water: {
      level: "molecules",
      words: "Go to its water molecules",
      set: (L) =>
        fill(
          L.molecules,
          () => L.molecules.mols,
          () => {
            // as dense as water, 0.31 nm apart, held at the room's temperature
            const M = L.molecules,
              T = Room.still().T;
            M.view = 5e-9;
            M.o.T = Math.round(T);
            M.o.thermo = true;
            M.settle = M.t + 2;
            for (let x = -1.7; x <= 1.7; x += 0.31)
              for (let y = -1.7; y <= 1.7; y += 0.31)
                if (Math.hypot(x, y) < 1.7)
                  M.addMol("H2O", x, y, 0, 0, undefined, T);
          }
        ),
    },
  };
  const atoms = (B, list) =>
    fill(
      B,
      () => B.atoms,
      () => {
        B.view = 1.2e-9;
        list.forEach((k, i) =>
          B.place(k, (i - (list.length - 1) / 2) * 5e-10, 0)
        );
      }
    );
  /** what a part of a machine is, one level down */
  const wayOf = (p) =>
    p.recoil
      ? WAYS.recoil
      : p.type === "motor"
        ? WAYS.copper
        : p.type === "magnet"
          ? WAYS.magnet
          : p.type === "slider" && p.props.level > 0
            ? WAYS.water
            : null;
  function go(p) {
    const way = wayOf(p);
    if (!way) return;
    window.levelSB?.(true);
    whenLevels((L) => {
      // the examples each level opens with are nobody's work
      if (!seen.has(way.level))
        L[way.level].untouched = !window.levelSeen?.(way.level);
      seen.add(way.level);
      if (!way.set(L, p))
        toast("Something you built is there already, so it stays as it is.");
      window.goLevel(way.level);
    });
  }
  const seen = new Set();
  return {
    wayOf,
    go,
    button(p, box) {
      const way = wayOf(p);
      if (!way) return;
      const b = document.createElement("button");
      b.textContent = way.words;
      b.onclick = () => go(p);
      box.append(b);
    },
    /** a kick on this level is 10²⁰ decays; one of them is a nucleus of the sample down there */
    kicked(p) {
      const N = p.recoil && levelsNow()?.nucleus;
      if (!N) return;
      const k = NUCLEI[p.recoil.name],
        one = N.b.find((x) => x.sample && x.k === k);
      if (one) N.decay(one);
      else if (N.b.some((x) => x.sample) || N.wasSample) {
        N.b = N.b.filter((x) => !x.sample);
        if (N.b.length) return;
        nuclei(N, p.recoil.name);
        for (const x of N.b) x.sample = true;
        N.decay(N.b[1]);
      }
      N.wasSample = true;
    },
  };
})();
