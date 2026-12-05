import "../../../src/tests/run_calc_for_tests";
import { read } from "./read";
const calc = window.Desmos.GraphingCalculator(
  document.getElementById("graph-container")!
);
const run = (rows: string[]) =>
  read(
    window.Desmos as never,
    calc as never,
    rows.map((latex, i) => ({ id: String(i), latex }))
  );
test("planar rows and starting point", () =>
  expect(run(["x'=y", "y'=-x", String.raw`\left(2,0\right)`])).toMatchObject({
    kind: "system",
    starts: [[2, 0]],
  }));
test("3D rows and starting point", () =>
  expect(
    run([
      "x'=10(y-x)",
      "y'=x(28-z)-y",
      "z'=xy-8z/3",
      String.raw`\left(1,1,1\right)`,
    ])
  ).toMatchObject({ kind: "system", starts: [[1, 1, 1]] }));
test("PDE with inline data", () =>
  expect(run([String.raw`u_t+uu_x=0\left\{e^{-x^2}\right\}`])).toMatchObject({
    kind: "pde",
    conservation: true,
  }));
test("textbook PDE partials", () =>
  expect(
    run([
      String.raw`\frac{\partial u}{\partial t}+u\frac{\partial u}{\partial x}=0\left\{e^{-x^2}\right\}`,
    ])
  ).toMatchObject({ kind: "pde" }));
test("gradient of a defined scalar", () =>
  expect(
    run([String.raw`f\left(x,y,z\right)=x^2+y^2+z^2`, "∇f"])
  ).toMatchObject({ gradient: true }));
test("partial of a defined scalar", () =>
  expect(
    run([
      String.raw`f\left(x,y\right)=x^2+y^2`,
      String.raw`\frac{\partial f}{\partial x}`,
    ])
  ).toMatchObject({ kind: "scalar" }));
