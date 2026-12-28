import { Bake, PACK_GLSL, UNPACK_GLSL } from "./Bake";

/** A sheet of floats, with a GPU that finishes when told to. */
function device(items: number[]) {
  const state = { done: false, runs: 0, written: undefined as unknown };
  const methods: Record<string, unknown> = {
    drawArrays: () => state.runs++,
    getProgramParameter: () => true,
    getActiveUniform: () => null,
    getShaderParameter: () => true,
    getSyncParameter: () => (state.done ? "SIGNALED" : "WAITING"),
    getBufferSubData: (_t: number, _o: number, into: Float32Array) =>
      into.set(items.slice(0, into.length)),
    texSubImage2D: (...a: unknown[]) => {
      state.written = [...(a[8] as Float32Array)];
    },
  };
  const gl = new Proxy(
    {},
    {
      get: (_, name: string) =>
        methods[name] ?? (/^[A-Z][A-Z0-9_]+$/.test(name) ? name : () => ({})),
    }
  ) as unknown as WebGL2RenderingContext;
  return { gl, state };
}

const FOUR = [1, 1, 1, 7, 2, 2, 2, -1, 3, 3, 3, 0, 4, 4, 4, -1];

test("works out again only when what it stands for changes", () => {
  const { gl, state } = device([]);
  const bake = new Bake(gl, "", 1);
  expect(bake.run(4, "a", () => {})).toBe(true);
  expect(bake.run(4, "a", () => {})).toBe(false);
  expect(bake.run(4, "b", () => {})).toBe(true);
  expect(state.runs).toBe(2);
  expect(bake.holding("b")).toBe(0);
  expect(bake.holding("a")).toBeUndefined();
});

test("puts the items that are there first, without waiting for the GPU", () => {
  const { gl, state } = device(FOUR);
  const bake = new Bake(gl, "", 1);
  bake.run(4, "a", () => {});
  expect(bake.packed()).toBe(4);
  expect(bake.packed()).toBe(4);
  state.done = true;
  expect(bake.packed()).toBe(2);
  expect(state.written).toEqual([1, 1, 1, 7, 3, 3, 3, 0]);
  expect(bake.packed()).toBe(2);
  // Worked out again, they are all in question again.
  state.done = false;
  bake.run(4, "b", () => {});
  expect(bake.packed()).toBe(4);
});

test("none there is none to draw", () => {
  const { gl, state } = device([0, 0, 0, -1]);
  const bake = new Bake(gl, "", 1);
  bake.run(1, "a", () => {});
  bake.packed();
  state.done = true;
  expect(bake.packed()).toBe(0);
  expect(bake.packed()).toBe(0);
});

test("a packed colour is told from none by its sign", () => {
  expect(PACK_GLSL).toContain("float vtPack(vec3");
  expect(UNPACK_GLSL).toContain("packed_ < 0.0");
});
