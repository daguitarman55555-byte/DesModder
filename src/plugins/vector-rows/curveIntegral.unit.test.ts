import {
  rewriteCurveIntegral,
  substituteCoordinates,
  type CurveRange,
} from "./curveIntegral";

const L = String.raw;
const curves = new Map<string, CurveRange>([
  [
    "r",
    { parameter: "t", parts: [L`\cos t`, L`\sin t`], lo: "0", hi: L`2\pi` },
  ],
]);

describe("integrals over a curve row", () => {
  test("coordinates are replaced, command names and xy products read right", () => {
    expect(
      substituteCoordinates(L`xy+\exp\left(x\right)+a_{x}`, { x: "A", y: "B" })
    ).toBe(
      L`\left(A\right)\left(B\right)+\exp\left(\left(A\right)\right)+a_{x}`
    );
  });

  test("∫ f ds is ∫ f(r⃗(t))|r⃗′(t)| dt over the row's range", () => {
    expect(
      rewriteCurveIntegral(L`\int_{\overrightarrow{r}}^{}xy\ ds`, curves)
    ).toBe(
      L`\int_{0}^{2\pi}\left(\left(\cos t\right)\left(\sin t\right)\right)\left|\overrightarrow{r}'\left(t\right)\right|dt`
    );
  });

  test("work, and flux, of a named field", () => {
    expect(
      rewriteCurveIntegral(
        L`\int_{\overrightarrow{r}}\overrightarrow{F}\cdot d\overrightarrow{r}`,
        curves
      )
    ).toBe(
      L`\int_{0}^{2\pi}\overrightarrow{F}\left(\left(\cos t\right),\left(\sin t\right)\right)\cdot\overrightarrow{r}'\left(t\right)dt`
    );
    expect(
      rewriteCurveIntegral(
        L`\int_{\overrightarrow{r}}^{}\overrightarrow{F}\cdot\hat{n}ds`,
        curves
      )
    ).toBe(
      L`\int_{0}^{2\pi}\overrightarrow{F}\left(\left(\cos t\right),\left(\sin t\right)\right)\cdot\left\langle\frac{d}{dt}\left(\sin t\right),-\frac{d}{dt}\left(\cos t\right)\right\rangle dt`
    );
  });

  test("an unknown curve, or an ordinary integral, is left alone", () => {
    expect(
      rewriteCurveIntegral(L`\int_{\overrightarrow{c}}^{}x ds`, curves)
    ).toBeUndefined();
    expect(rewriteCurveIntegral(L`\int_{0}^{1}x dx`, curves)).toBeUndefined();
  });
});
