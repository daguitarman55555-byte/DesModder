import { certainSignCode, type CertainSign3 } from "./certainSign";
import { implicitSurface, type Surface } from "./implicitSurface";

type Fn = (x: number, y: number, z: number) => number;

function box(f: Fn, more: Partial<Surface> = {}): Surface {
  const r = { min: -5, max: 5, width: 10 };
  const gridsize = 20;
  const w = 10 / gridsize;
  const size = { x: w, y: w, z: w };
  return { f, x: r, y: r, z: r, gridsize, size, ...more };
}

function sign3(body: string) {
  const code = certainSignCode(
    `var fn = (function(x,y,z){"use strict"; return (${body});});`
  );
  // eslint-disable-next-line no-new-func, @typescript-eslint/no-implied-eval
  return new Function("BuiltIn", "_E", "_C", code!)(
    Math,
    0,
    []
  ) as CertainSign3;
}

/** How often each edge is used: 2 everywhere if there is no hole. */
function edgeCounts(mesh: NonNullable<ReturnType<typeof implicitSurface>>) {
  const { faces, positions } = mesh;
  const key = (k: number) =>
    [0, 1, 2].map((j) => positions[3 * k + j].toFixed(9)).join();
  const seen = new Map<string, number>();
  for (let i = 0; i < faces.length; i += 3) {
    const c = [0, 1, 2].map((j) => key(faces[i + j]));
    // A triangle without a surface of its own joins nothing.
    if (c[0] === c[1] || c[1] === c[2] || c[2] === c[0]) continue;
    for (let j = 0; j < 3; j++) {
      const e = [c[j], c[(j + 1) % 3]].sort().join("|");
      seen.set(e, (seen.get(e) ?? 0) + 1);
    }
  }
  return new Set(seen.values());
}

const SPHERE = "(((x)**2)+((y)**2)+((z)**2))-(9)";
const sphere: Fn = (x, y, z) => x * x + y * y + z * z - 9;

describe("a surface given by an equation", () => {
  test("lies on a sphere, faces outward or inward throughout, has no hole", () => {
    const mesh = implicitSurface(box(sphere))!;
    const { positions: p, normals: m } = mesh;
    expect(p.length).toBeGreaterThan(3000);
    let sum = 0;
    for (let i = 0; i < p.length; i += 3) {
      expect(Math.abs(Math.hypot(p[i], p[i + 1], p[i + 2]) - 3)).toBeLessThan(
        0.004
      );
      sum += Math.sign(m[i] * p[i] + m[i + 1] * p[i + 1] + m[i + 2] * p[i + 2]);
    }
    expect(Math.abs(sum)).toBe(p.length / 3);
    expect([...edgeCounts(mesh)]).toEqual([2]);
  });

  test("is the same with empty blocks skipped, for far fewer values", () => {
    const count = (certain?: CertainSign3) => {
      let n = 0;
      const f: Fn = (x, y, z) => {
        n++;
        return sphere(x, y, z);
      };
      return { mesh: implicitSurface(box(f), certain), n: () => n };
    };
    const all = count();
    const some = count(sign3(SPHERE));
    expect(some.mesh).toEqual(all.mesh);
    expect(some.n()).toBeLessThan(0.7 * all.n());
  });

  test("does not take a jump for a surface", () => {
    const f: Fn = (x) => (x > 0.1 ? 1 : -1);
    expect(implicitSurface(box(f))!.faces.length).toBe(0);
    expect(implicitSurface(box((x) => 1 / (x - 0.1)))!.faces.length).toBe(0);
  });

  test("ends an inequality where the function ends", () => {
    // Above 0 wherever it is defined: only the edge at x = 0.1 is drawn.
    const f: Fn = (x) => 1 + Math.sqrt(x - 0.1);
    const { positions: p } = implicitSurface(box(f, { isInequality: true }))!;
    expect(p.length).toBeGreaterThan(300);
    for (let i = 0; i < p.length; i += 3)
      expect(Math.abs(p[i] - 0.1)).toBeLessThan(0.005);
    expect(implicitSurface(box(f))!.faces.length).toBe(0);
  });

  test("a surface that only touches 0 is not skipped", () => {
    const sign = sign3("-((x)**2)");
    expect(sign(-1, 1, 0, 1, 0, 1)).toBe(0);
    expect(sign(1, 2, 0, 1, 0, 1)).toBe(-1);
    expect(sign3("Math.sqrt((x)-(9))")(0, 1, 0, 1, 0, 1)).toBe(-1);
    expect(sign3("(-(1))-(Math.sqrt(x))")(-1, 1, 0, 1, 0, 1)).toBe(0);
  });
});
