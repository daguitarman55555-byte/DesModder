import { ArrowRenderer, DEFAULT_ARROW_OPTIONS } from "./ArrowRenderer";
import { ArrowStream, streamReadGLSL } from "./arrowMotion";

test("each renderer reads the stream in its own dimension", () => {
  expect(streamReadGLSL(2)).toContain("out vec2 p");
  expect(streamReadGLSL(2)).toContain("place.xy;");
  expect(streamReadGLSL(3)).toContain("out vec3 p");
  expect(streamReadGLSL(3)).toContain("place.xyz;");
});

test("without float targets it says that still arrows work", () => {
  const gl = { getExtension: () => null } as unknown as WebGL2RenderingContext;
  expect(() => new ArrowStream(gl, { dimension: 2, glsl: "" })).toThrow(
    "Still arrows work"
  );
});

test("arrows are still unless asked to move", () => {
  expect(DEFAULT_ARROW_OPTIONS.moveSpeed ?? 0).toBe(0);
  expect(ArrowRenderer).toBeDefined();
});
