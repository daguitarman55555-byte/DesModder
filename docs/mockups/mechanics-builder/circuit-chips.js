/*
 * Presets made of circuits: first the four ways to make power, all from the
 * same parts anyone can drag in.
 */
/** parts and wires by name, on whatever sheet is open */
function drawing(list, wires) {
  const at = {};
  for (const [id, type, x, y, props = {}, extra = {}] of list)
    at[id] = addComp(type, x * ckt.u, y * ckt.u, props, extra);
  const end = (s) => {
    const [id, k] = s.split(".");
    return [at[id], /^\d+$/.test(k ?? "0") ? +(k ?? 0) : k];
  };
  for (const [a, b, f] of wires) addWire(end(a), end(b), f);
  return at;
}
const CIRCUIT_PRESETS = {
  "Four ways to make power": () => {
    ckt.sun = 1000;
    // a falling weight turns a generator
    const p = addPart("pulley", {
      props: { x: -5.5, y: 4.6, m1: 6, m2: 1, l1: 1, l2: 3.2 },
    });
    addPart("ground", { props: { y: -1 } });
    state[`${p.id}:s`] = { q: 0, w: 0 };
    drawing(
      [
        [
          "g1",
          "motor",
          -14,
          17,
          { K: 1.2, ratio: 3, L: 0.02 },
          { link: `${p.id}:s` },
        ],
        ["l1", "lamp", -14, 12, { P: 6, V: 8 }],
        // falling water turns a wheel
        ["tap", "tap", 2, 21, { flow: 6 }],
        ["g2", "turbine", 0.8, 11, { K: 1.5, Rt: 0.45, J: 0.05 }],
        ["l2", "lamp", 0.8, 6, { P: 4, V: 8 }],
        // sunlight frees charge
        ["s", "solar", 13, 17, { area: 300 }],
        ["sw", "switch", 10, 12.5, {}, { r: 3 }],
        ["m", "motor", 13, 8, { K: 0.05, J: 0.002, R: 2 }],
        // plutonium's heat
        ["t", "teg", 13, 2, { life: 87.7 }],
        ["a", "ammeter", 9, -2],
        ["l4", "lamp", 15, -2, { P: 6, V: 4 }],
      ],
      [
        ["g1.0", "l1.0"],
        ["g1.1", "l1.1"],
        ["g2.0", "l2.0"],
        ["g2.1", "l2.1"],
        ["s.0", "sw.0"],
        ["sw.1", "m.0"],
        ["s.1", "m.1"],
        ["t.0", "a.0"],
        ["a.1", "l4.0"],
        ["l4.1", "t.1"],
      ]
    );
    return [-6.5, 6.5, -1.4, 6.2];
  },
};
