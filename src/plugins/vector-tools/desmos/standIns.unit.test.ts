import { FIELD_GALLERY } from "../../../field-rendering/gallery";
import { cloneDefaultConfig, PRESET_FIELD_ID } from "../model";
import { createVectorFieldPlan, parseComponentFromLatex } from "../generator";
import { standInsFor } from "./standIns";

const { raw } = String;
const scene = "scene_";
const charges = FIELD_GALLERY.find((p) => p.id === "charges")!;
const config = {
  ...cloneDefaultConfig(),
  id: PRESET_FIELD_ID,
  symbolToken: "e",
  components: { xLatex: charges.xLatex, yLatex: charges.yLatex, zLatex: "0" },
};
const plan = createVectorFieldPlan(config);
const rows = [
  ...charges.scene!.map((s) => ({ id: scene + s.key, latex: s.latex })),
  ...plan.expressions.map((e) => ({ id: e.id, latex: e.latex })),
];
const hiddenArrows = { namespace: plan.namespace, symbols: "v_{tfe" };
const off = new Set(["s_{parts}", "s_{force}", "s_{equi}"]);
const slider = (name: string) => (off.has(name) ? 0 : 1);
const count = `${plan.namespace}_n_arrows`;

test("what is off or hidden is not worked out, and nothing else changes", () => {
  const out = standInsFor(rows, { scene, slider, hiddenArrows, is3d: false });
  expect([...out.keys()].sort()).toEqual(
    [
      "scene_nativelines",
      "scene_lines1",
      "scene_equipotentials",
      "scene_FR",
      ...Array.from({ length: 10 }, (_, i) => `scene_E${i + 1}R`),
      count,
    ].sort()
  );
  expect(out.get("scene_E3R")).toBe(
    raw`R_{E3vt}=\left(\frac{0}{0},\frac{0}{0}\right)`
  );
  expect(out.get(count)).toBe("N_{arrows}=2");
});

test("switched on and shown, only the lines the plugin traces stand in", () => {
  const out = standInsFor(rows, { scene, slider: () => 1, is3d: false });
  expect([...out.keys()]).toEqual(["scene_nativelines", "scene_lines1"]);
});

test("the hidden arrows are all there for a row that reads them", () => {
  const mine = { id: "7", latex: raw`\max\left(v_{tfem}\right)` };
  const out = standInsFor([...rows, mine], {
    scene,
    slider,
    hiddenArrows,
    is3d: false,
  });
  expect(out.has(count)).toBe(false);
});

test("Desmos sums the charges there are, and the field stays the shader's", () => {
  const p = plan.expressions.find((e) => e.id.endsWith("_p_function"))!;
  expect(p.latex).toContain(raw`\operatorname{total}`);
  expect(p.latex).not.toContain("X_{q1}");
  expect(parseComponentFromLatex(config, "p", p.latex)).toBe(charges.xLatex);
  // Asked at each arrow apart, or Desmos pairs the arrows with the charges.
  expect(plan.expressions.find((e) => e.id.endsWith("_u"))!.latex).toContain(
    raw`\operatorname{for}x=`
  );
  // An edit is still an edit; and a save of one's own is written as it is.
  expect(
    parseComponentFromLatex(config, "p", raw`v_{tfep}\left(x,y\right)=x`)
  ).toBe("x");
  const saved = createVectorFieldPlan({ ...config, id: "mine" });
  expect(
    saved.expressions.find((e) => e.id.endsWith("_p_function"))!.latex
  ).toContain("X_{q1}");
});
