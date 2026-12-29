import { addSolid, restriction, sameSolid, type Branch3D } from "./surfaces";

const N = 33;
const cell = 1 / (N - 1);
const lattice = { nodes: [N, N, N], cell };
/** The box -5 to 5, and the tank a metre wide in it. */
const place = { min: [-5, -5, -5], metre: [10, 10, 10] };
const read = (branch: Branch3D) => {
  const out = new Float32Array(N ** 3).fill(1);
  const known = addSolid(out, branch, place, lattice);
  /** How far off a point of the graph is, in metres. */
  const at = (x: number, y: number, z: number) => {
    const [i, k, j] = [x, y, z].map((c) => Math.round((c + 5) / 10 / cell));
    return out[i + N * (j + N * k)];
  };
  return { known, at };
};
const code = (args: string, source: string) => ({
  args: args.split(""),
  source: `return ${source};`,
});

test("z = f(x, y) is solid below, and as far off as it is", () => {
  const { known, at } = read({ branchMode: 106, compiled: code("xy", "x-1") });
  expect(known).toBe(true);
  // One unit above a slope of one, a tenth of a metre over the root of two.
  expect(at(0, 0, 0)).toBeCloseTo(0.1 / Math.SQRT2, 5);
  expect(at(0, 2.5, -2.5)).toBeCloseTo(-0.15 / Math.SQRT2, 5);
});

test("x = f(y, z) and y = f(x, z) are solid on the lesser side", () => {
  const x = read({ branchMode: 107, compiled: code("yz", "y-z") });
  expect(x.at(0, 0, 0)).toBeCloseTo(0, 6);
  expect(x.at(0, 1.25, 0)).toBeLessThan(0);
  expect(x.at(0, 0, 1.25)).toBeCloseTo(0.125 / Math.sqrt(3), 5);
  const y = read({ branchMode: 108, compiled: code("xz", "BuiltIn.sin(0*x)") });
  expect(y.at(2.5, 1.25, 2.5)).toBeCloseTo(0.125, 6);
  expect(y.at(2.5, -1.25, -2.5)).toBeCloseTo(-0.125, 6);
});

test("a sphere, an equation and an inequality of it are the same solid", () => {
  const F = "((x)**2)+((y)**2)+((z)**2)-(4)";
  const all = [
    read({ branchMode: 118, position: [0, 0, 0], radius: [2, 2, 2] }),
    read({ branchMode: 112, compiled: code("xyz", F) }),
    read({ branchMode: 113, compiled: code("xyz", `-(${F})`) }),
  ];
  for (const { at } of all) {
    expect(at(0, 0, 0)).toBeLessThan(0);
    expect(at(2.5, 0, 0)).toBeCloseTo(0.045, 3);
    expect(at(5, 5, 5)).toBe(0.25);
  }
});

test("where a function is not defined nothing stands", () => {
  const { at } = read({
    branchMode: 106,
    compiled: code("xy", "Math.sqrt(x)"),
  });
  expect(at(-2.5, 0, -5)).toBeGreaterThan(0);
  expect(at(2.5, 0, 0)).toBeLessThan(0);
});

test("a function not known here is read from its mesh", () => {
  const { known, at } = read({
    branchMode: 106,
    compiled: code("xy", "BuiltIn.unheard(x)"),
    meshData: {
      positions: [-5, -5, 1, 5, -5, 1, 5, 5, 1, -5, 5, 1],
      normals: [0, 0, 1, 0, 0, 1, 0, 0, 1, 0, 0, 1],
      faces: [0, 1, 2, 0, 2, 3],
    },
  });
  expect(known).toBe(true);
  expect(at(1.25, 2.5, 0)).toBeCloseTo(-0.1, 6);
  expect(at(-5, 5, 2.5)).toBeCloseTo(0.15, 6);
});

test("a restriction cuts the solid off, and one not known is refused", () => {
  const cut = {
    branchMode: 106,
    compiled: code("xy", "0"),
    restrictionShader: { source: "return (dcg_greater(x,(0.0)));" },
  };
  // Cut off, it is a sheet, and water gets under it.
  const { at } = read(cut);
  expect(at(2.5, 0, 0)).toBeCloseTo(-0.75 * cell, 5);
  expect(at(2.5, 0, -2.5)).toBeGreaterThan(0);
  expect(at(-1.25, 0, 0)).toBeCloseTo(0.125, 5);
  expect(restriction("return dcg_unheard(x);")).toBeUndefined();
  const either = restriction(
    "return (((dcg_ln(x))<(2.0))||(((max(x,y))<=(dcg_oddpow(y,(3.0))))));"
  );
  expect(either).toBe(
    "return (Math.min((((BuiltIn.log(x)))-((2))),(((Math.max(x,y)))-(((y)**(3))))));"
  );
});

test("a parametric surface stands as a plate", () => {
  const positions: number[] = [];
  const normals: number[] = [];
  for (let u = -5; u <= 5; u += 0.15)
    for (let v = -5; v <= 5; v += 0.15) {
      positions.push(u, v, 0);
      normals.push(0, 0, 1);
    }
  const { known, at } = read({
    branchMode: 103,
    meshData: { positions, normals, faces: [] },
  });
  expect(known).toBe(true);
  expect(at(0, 0, 0)).toBeCloseTo(-0.75 * cell, 5);
  expect(at(0, 0, 0.625)).toBeCloseTo(1.25 * cell, 5);
  expect(at(0, 0, 5)).toBeGreaterThan(0);
});

test("a part of the plane, which has no code, is a sheet", () => {
  const { known, at } = read({
    branchMode: 106,
    meshData: {
      positions: [-5, -5, 0, 5, -5, 0, 5, 5, 0, -5, 5, 0],
      normals: [0, 0, 1, 0, 0, 1, 0, 0, 1, 0, 0, 1],
      faces: [0, 1, 2, 0, 2, 3],
    },
    restrictionShader: {
      source: "return (dcg_greaterEqual((((-1.0)-x)),(0.0)));",
    },
  });
  expect(known).toBe(true);
  expect(at(-2.5, 0, 0)).toBeLessThan(0);
  expect(at(-2.5, 0, 2.5)).toBeGreaterThan(0);
  expect(at(2.5, 0, 0)).toBeGreaterThan(0);
});

test("a restriction moves with its slider", () => {
  const cut = (a: number) => ({
    branchMode: 106,
    compiled: code("xy", "0"),
    restrictionShader: {
      source: "return (dcg_greaterEqual(((x-(_DCG_SC_0))),(0.0)));",
      shaderUniforms: [a],
    },
  });
  expect(read(cut(1)).at(0, 0, 0)).toBeGreaterThan(0);
  expect(read(cut(-1)).at(0, 0, 0)).toBeLessThan(0);
  expect(sameSolid(cut(1), cut(1))).toBe(true);
  expect(sameSolid(cut(1), cut(-1))).toBe(false);
});

test("a parametric surface ends where its restriction does", () => {
  const positions: number[] = [];
  const normals: number[] = [];
  const uvs: number[] = [];
  for (let u = -5; u <= 5; u += 0.15)
    for (let v = -5; v <= 5; v += 0.15) {
      positions.push(u, v, 0);
      normals.push(0, 0, 1);
      uvs.push(u, v);
    }
  const { known, at } = read({
    branchMode: 103,
    meshData: { positions, normals, uvs, faces: [] },
    restrictionShader: { source: "return ((u<(1.0))&&(x>(-3.0)));" },
  });
  expect(known).toBe(true);
  expect(at(0, 0, 0)).toBeLessThan(0);
  expect(at(3, 0, 0)).toBeGreaterThan(0);
  expect(at(-4, 0, 0)).toBeGreaterThan(0);
});

test("a solid is another when its numbers are", () => {
  const a = { branchMode: 106, compiled: code("xy", "1") };
  expect(sameSolid(a, { ...a, compiled: code("xy", "1") })).toBe(true);
  expect(sameSolid(a, { ...a, compiled: code("xy", "2") })).toBe(false);
});
