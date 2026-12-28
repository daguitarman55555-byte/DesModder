import { uploadFieldParameters, type FlowField } from "./field";
import { sameField3D, uploadField3DParameters, type Field3D } from "./field3d";
import { glslParamName } from "./latexToGLSL";

const params = ["a_{1}", "b", "c", "d", "unused"];
const field: Field3D = {
  p: "p.x",
  q: "p.y",
  r: "p.z",
  params,
  helpers: [{ name: "h", glsl: "float h(vec3 p) { return p.x; }" }],
  usesTime: true,
};

describe("allocation-free field identity", () => {
  test("same reference and equivalent separately compiled fields", () => {
    expect(sameField3D(field, field)).toBe(true);
    expect(
      sameField3D(field, {
        ...field,
        params: [...params],
        helpers: field.helpers.map((h) => ({ ...h })),
      })
    ).toBe(true);
    expect(sameField3D(undefined, undefined)).toBe(true);
    expect(sameField3D(undefined, field)).toBe(false);
  });
  test("every shader-relevant change is noticed", () => {
    for (const changed of [
      { p: "0.0" },
      { q: "0.0" },
      { r: "0.0" },
      { seed: "0.0" },
      { tint: "0.0" },
      { usesTime: false },
      { params: [...params].reverse() },
      { helpers: [{ name: "h", glsl: "float h(vec3 p) { return p.y; }" }] },
    ]) {
      expect(sameField3D(field, { ...field, ...changed })).toBe(false);
    }
  });
});
describe("compiled uniform names", () => {
  test("current values, current program locations, missing/nonfinite and time are preserved", () => {
    const uniform1f = jest.fn();
    const gl = { uniform1f } as unknown as WebGL2RenderingContext;
    const locations = Object.fromEntries(
      params.slice(0, 4).map((p, i) => [glslParamName(p), { i }])
    );
    const uniforms = { ...locations, u_time: { i: 5 } };
    const u = uniforms as Record<string, WebGLUniformLocation>;
    const values = new Map([
      ["a_{1}", 2.5],
      ["b", Infinity],
      ["c", NaN],
    ]);
    const two: FlowField = {
      kind: "components",
      p: "p.x",
      q: "p.y",
      params,
      usesTime: true,
    };
    uploadFieldParameters(gl, u, two, values, 7);
    expect(uniform1f.mock.calls.map((c) => c[1])).toEqual([2.5, 0, 0, 0, 7]);
    uniform1f.mockClear();
    values.set("a_{1}", -4);
    values.set("d", 3);
    const second = { ...u, [glslParamName("a_{1}")]: {} };
    uploadField3DParameters(gl, second, field, values, NaN);
    expect(uniform1f.mock.calls.map((c) => c[1])).toEqual([-4, 0, 0, 3, 0]);
    expect(uniform1f.mock.calls[0][0]).toBe(second[glslParamName("a_{1}")]);
  });
  test("ripple-only field uploads its clock", () => {
    const uniform1f = jest.fn();
    const gl = { uniform1f } as unknown as WebGL2RenderingContext;
    const time: WebGLUniformLocation = {};
    uploadFieldParameters(
      gl,
      { u_time: time },
      { kind: "components", p: "0.0", q: "0.0", disturbances: { ripples: 1 } },
      new Map(),
      9
    );
    expect(uniform1f).toHaveBeenCalledWith(time, 9);
  });
});
