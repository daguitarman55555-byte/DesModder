// The equation of a machine with one way to move against the machine itself.
//   node docs/mockups/workshop-3d/check-equations.mjs
import fs from "fs";
import vm from "vm";
const names = "mat cut shape files motion ready machine demos equations".split(
  " "
);
const solids = fs.readFileSync(
  new URL("../engine-3d/solids.js", import.meta.url),
  "utf8"
);
const { Machine, Demos, Equations } = vm.runInThisContext(
  `${solids};${names.map((n) => fs.readFileSync(new URL(`${n}.js`, import.meta.url), "utf8")).join(";")};({ Machine, Demos, Equations })`
);
let bad = 0;
// a belt and a pair of gears between a crank and a weight out of true: the same again after four turns
Demos.geared = {
  parts: [
    { id: "g1", ready: "gear", names: { Z: 12, M: 2, T: 8, B: 8 }, at: [0, 0, 0] }, // prettier-ignore
    { id: "g2", ready: "gear", names: { Z: 48, M: 2, T: 8, B: 8 }, at: [60, 0, 0] }, // prettier-ignore
    {
      id: "w",
      ready: "block",
      names: { L: 30, W: 10, T: 10 },
      at: [80, 0, 10],
    },
  ].map((p) => ({ ...p, turn: ["x", 90] })),
  joints: [
    { kind: "hinge", b: "g1", o: [0, 0, 0], n: [0, 1, 0] },
    { kind: "hinge", b: "g2", o: [60, 0, 0], n: [0, 1, 0] },
    { kind: "weld", a: "g2", b: "w", o: [80, 0, 10] },
    { kind: "gears", a: "g1", b: "g2" },
  ],
};
for (const name of ["engine", "planets", "geared"]) {
  const doc = Machine.read(structuredClone(Demos[name]));
  // nothing but weight and what turning adds
  doc.joints = doc.joints.map(
    ({ motor, gas, rub, fan, spring, clutch, ...j }) => j
  );
  const E = Equations.of(doc).one,
    { I, V } = E,
    [K, F] = [I, V].map(Equations.slope),
    W = Machine.run(doc),
    j = E.joint.id;
  W.spin(j, 30);
  let [th, w] = [0, 30];
  const start = W.read(j).x,
    a = (t, w) =>
      -(Equations.at(K, t) * w * w * 0.5 + Equations.at(F, t)) /
      Equations.at(I, t),
    h = 1e-4;
  for (let i = 0; i < 5000; i++) {
    const k1 = a(th, w),
      k2 = a(th + (h * w) / 2, w + (h * k1) / 2),
      k3 = a(th + (h * w) / 2 + (h * h * k1) / 4, w + (h * k2) / 2),
      k4 = a(th + h * w + (h * h * k2) / 2, w + h * k3);
    th += h * w + ((h * h) / 6) * (k1 + k2 + k3);
    w += (h / 6) * (k1 + 2 * k2 + 2 * k3 + k4);
  }
  W.run(0.5);
  const got = W.read(j),
    off = Math.abs(got.x - start - th),
    ok = off < 1e-3 && Math.abs(got.v - w) < 0.02;
  if (!ok) bad++;
  console.log(
    `${ok ? "ok " : "BAD"} ${name}: after half a second the equation says ${th.toFixed(5)} rad at ${w.toFixed(4)}, the machine ${(got.x - start).toFixed(5)} at ${got.v.toFixed(4)}`
  );
}
process.exitCode = bad ? 1 : 0;
