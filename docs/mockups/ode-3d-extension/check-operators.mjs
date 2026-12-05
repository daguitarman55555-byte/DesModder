import { build } from "esbuild";
import assert from "node:assert/strict";
const bundle = await build({
  entryPoints: [new URL("./operators.ts", import.meta.url).pathname],
  bundle: true,
  format: "esm",
  write: false,
  platform: "node",
});
const { partialsToSubscripts, nativePartial, nativeGradient } = await import(
  "data:text/javascript;base64," +
    Buffer.from(bundle.outputFiles[0].text).toString("base64")
);
assert.equal(
  partialsToSubscripts(
    String.raw`\frac{\partial u}{\partial t}+u\frac{\partial u}{\partial x}=0`
  ),
  "u_{t}+uu_{x}=0"
);
assert.throws(() => partialsToSubscripts(String.raw`\partial^{2}f`));
assert.equal(
  nativePartial("x+y", ["x", "y"]),
  String.raw`\frac{d}{dy}\left(\frac{d}{dx}\left(x+y\right)\right)`
);
assert.equal(nativeGradient("f").length, 3);
assert.throws(() => nativePartial("f", ["t"]));
assert.equal(partialsToSubscripts("gradient+parabola"), "gradient+parabola");
console.log(
  "6 notation adapter checks passed; this does not test MathQuill or Desmos."
);
