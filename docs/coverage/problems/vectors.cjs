/* eslint-disable @typescript-eslint/no-require-imports */
// Vectors: fifty distinct operations, identities and vector-calculus
// results, typed with the plugin's own row syntax (⟨…⟩, \overrightarrow,
// ∇). A constant vector is checked component by component; a field or a
// vector function at sample points. Every `ref` is computed independently
// here, by hand-derived formulas, and validate.cjs re-derives each one that
// has a `numeric` twin by differences or quadrature.
const L = String.raw;
const { sqrt, exp, sin, cos, PI, hypot } = Math;
const vec = (ref, vars = [], domain) => ({ kind: "vec", vars, ref, ...(domain && { domain }) });
const value = (v, tol) => ({ kind: "const", value: v, ...(tol && { tol }) });
const fn = (ref, vars, domain) => ({ kind: "fn", vars, ref, ...(domain && { domain }) });
const A = (name, parts) => L`\overrightarrow{${name}}=\left\langle ${parts}\right\rangle`;
const F3 = (parts) => L`\overrightarrow{F}\left(x,y,z\right)=\left\langle ${parts}\right\rangle`;
const F2 = (parts) => L`\overrightarrow{F}\left(x,y\right)=\left\langle ${parts}\right\rangle`;
const R = (parts) => L`\overrightarrow{r}\left(t\right)=\left\langle ${parts}\right\rangle`;
const u = A("u", "1,2,3");
const v = A("v", "4,-5,6");
const w = A("w", "-2,1,1");
const XYZ = ["x", "y", "z"];
const cross = ([a, b, c], [d, e, f]) => [b * f - c * e, c * d - a * f, a * e - b * d];
const dot = (p, q) => p.reduce((s, x, i) => s + x * q[i], 0);
const U = [1, 2, 3], V = [4, -5, 6], W = [-2, 1, 1];

const problems = [
  { id: "vec-01", case: "cross product in space", rows: [u, v, L`\overrightarrow{u}\times\overrightarrow{v}`], check: vec(() => cross(U, V)) },
  { id: "vec-02", case: "scalar triple product", rows: [u, v, w, L`\overrightarrow{u}\cdot\left(\overrightarrow{v}\times\overrightarrow{w}\right)`], check: value(dot(U, cross(V, W))) },
  { id: "vec-03", case: "vector triple product", rows: [u, v, w, L`\overrightarrow{u}\times\left(\overrightarrow{v}\times\overrightarrow{w}\right)`], check: vec(() => cross(U, cross(V, W))) },
  { id: "vec-04", case: "vector projection with a fraction", rows: [u, v, L`\operatorname{proj}\left(\overrightarrow{u},\overrightarrow{v}\right)`], check: vec(() => V.map((c) => (c * dot(U, V)) / dot(V, V))) },
  { id: "vec-05", case: "scalar component (signed length of the projection)", rows: [u, v, L`\frac{\overrightarrow{u}\cdot\overrightarrow{v}}{\left|\overrightarrow{v}\right|}`], check: value(dot(U, V) / hypot(...V)) },
  { id: "vec-06", case: "exact angle between 3D vectors", rows: [A("p", "1,0,1"), A("q", "0,1,1"), L`\operatorname{angle}\left(\overrightarrow{p},\overrightarrow{q}\right)`], check: value(PI / 3) },
  { id: "vec-07", case: "unit vector with a surd norm", rows: [A("p", "1,1,1"), L`\operatorname{unit}\left(\overrightarrow{p}\right)`], check: vec(() => [1, 1, 1].map((c) => c / sqrt(3))) },
  { id: "vec-08", case: "triangle area from three points", rows: [L`A=\left(1,0,0\right)`, L`B=\left(0,2,0\right)`, L`C=\left(0,0,3\right)`, L`\frac{1}{2}\left|\overrightarrow{AB}\times\overrightarrow{AC}\right|`], check: value(hypot(6, 3, 2) / 2) },
  { id: "vec-09", case: "parallelepiped volume", rows: [u, v, w, L`\left|\overrightarrow{u}\cdot\left(\overrightarrow{v}\times\overrightarrow{w}\right)\right|`], check: value(Math.abs(dot(U, cross(V, W)))) },
  { id: "vec-10", case: "distance from a point to a line in space", rows: [L`P=\left(1,1,1\right)`, L`Q=\left(0,0,0\right)`, A("d", "1,2,2"), L`\frac{\left|\overrightarrow{QP}\times\overrightarrow{d}\right|}{\left|\overrightarrow{d}\right|}`], check: value(hypot(...cross([1, 1, 1], [1, 2, 2])) / 3) },
  { id: "vec-11", case: "gradient of a scalar field in space", rows: [L`f\left(x,y,z\right)=x^{2}y+yz^{3}`, L`∇f`], check: vec((x, y, z) => [2 * x * y, x * x + z ** 3, 3 * y * z * z], XYZ) },
  { id: "vec-12", case: "divergence in space", rows: [F3(L`x^{2}y,yz,zx^{2}`), L`∇\cdot\overrightarrow{F}`], check: fn((x, y, z) => 2 * x * y + z + x * x, XYZ) },
  { id: "vec-13", case: "curl of a non-conservative field", rows: [F3(L`-yz,xz,xyz`), L`∇\times\overrightarrow{F}`], check: vec((x, y, z) => [x * z - x, -y - y * z, 2 * z], XYZ) },
  { id: "vec-14", case: "Laplacian in space", rows: [L`f\left(x,y,z\right)=x^{2}y+z^{3}`, L`∇^{2}f`], check: fn((x, y, z) => 2 * y + 6 * z, XYZ) },
  { id: "vec-15", case: "scalar curl in the plane", rows: [F2(L`x^{2}y,xy^{2}`), L`∇\times\overrightarrow{F}`], check: fn((x, y) => y * y - x * x, ["x", "y"]) },
  { id: "vec-16", case: "divergence in the plane with composite components", rows: [F2(L`e^{x}y,\sin\left(xy\right)`), L`∇\cdot\overrightarrow{F}`], check: fn((x, y) => exp(x) * y + x * cos(x * y), ["x", "y"]) },
  { id: "vec-17", case: "directional derivative at a point", rows: [L`f\left(x,y,z\right)=x^{2}+y^{2}z`, L`∇f\left(1,2,3\right)\cdot\operatorname{unit}\left(\left\langle 1,2,2\right\rangle\right)`], check: value(34 / 3) },
  { id: "vec-18", case: "gradient evaluated at a point", rows: [L`f\left(x,y\right)=x^{2}y-\ln\left(y\right)`, L`∇f\left(2,1\right)`], check: vec(() => [4, 3]) },
  { id: "vec-19", case: "circulation of a rotation field around a circle", rows: [F2(L`-y,x`), R(L`\cos t,\sin t`), L`\int_{0}^{2\pi}\overrightarrow{F}\left(\overrightarrow{r}\left(t\right)\right)\cdot\overrightarrow{r}'\left(t\right)dt`], check: value(2 * PI) },
  { id: "vec-20", case: "work of a conservative field (path independence)", rows: [F3(L`yz,xz,xy`), R(L`t,2t^{2},3t^{3}`), L`\int_{0}^{1}\overrightarrow{F}\left(\overrightarrow{r}\left(t\right)\right)\cdot\overrightarrow{r}'\left(t\right)dt`], check: value(6) },
  { id: "vec-21", case: "arc length of a helix", rows: [R(L`\cos t,\sin t,t`), L`\int_{0}^{2\pi}\left|\overrightarrow{r}'\left(t\right)\right|dt`], check: value(2 * PI * sqrt(2)) },
  { id: "vec-22", case: "curvature of a twisted cubic", rows: [R(L`t,t^{2},t^{3}`), L`\frac{\left|\overrightarrow{r}'\left(t\right)\times\overrightarrow{r}''\left(t\right)\right|}{\left|\overrightarrow{r}'\left(t\right)\right|^{3}}`], check: fn((t) => hypot(...cross([1, 2 * t, 3 * t * t], [0, 2, 6 * t])) / hypot(1, 2 * t, 3 * t * t) ** 3, ["t"]) },
  { id: "vec-23", case: "unit tangent of a helix", rows: [R(L`\cos t,\sin t,t`), L`\operatorname{unit}\left(\overrightarrow{r}'\left(t\right)\right)`], check: vec((t) => [-sin(t), cos(t), 1].map((c) => c / sqrt(2)), ["t"]) },
  { id: "vec-24", case: "velocity of a conical spiral", rows: [R(L`e^{t}\cos t,e^{t}\sin t,e^{t}`), L`\overrightarrow{r}'\left(t\right)`], check: vec((t) => [exp(t) * (cos(t) - sin(t)), exp(t) * (sin(t) + cos(t)), exp(t)], ["t"]) },
  { id: "vec-25", case: "definite integral of a vector function", rows: [R(L`t^{2},e^{t},\sin\left(\pi t\right)`), L`\int_{0}^{1}\overrightarrow{r}\left(t\right)dt`], check: vec(() => [1 / 3, Math.E - 1, 2 / PI]) },
  { id: "vec-26", case: "derivative of a dot product of vector functions", rows: [A(L`a\left(t\right)`, L`t,t^{2},1`), A(L`b\left(t\right)`, L`\sin t,1,t`), L`\frac{d}{dt}\left(\overrightarrow{a}\left(t\right)\cdot\overrightarrow{b}\left(t\right)\right)`], check: fn((t) => sin(t) + t * cos(t) + 2 * t + 1, ["t"]) },
  { id: "vec-27", case: "tangential acceleration", rows: [R(L`t,t^{2}`), L`\frac{\overrightarrow{r}'\left(t\right)\cdot\overrightarrow{r}''\left(t\right)}{\left|\overrightarrow{r}'\left(t\right)\right|}`], check: fn((t) => (4 * t) / sqrt(1 + 4 * t * t), ["t"]) },
  { id: "vec-28", case: "symbolic components in a cross product", rows: [A("p", "a,b,c"), A("q", "1,0,0"), L`\overrightarrow{p}\times\overrightarrow{q}`], check: vec((a, b, c) => [0, c, -b], ["a", "b", "c"]) },
  { id: "vec-29", case: "speed simplified symbolically", rows: [R(L`\cos t,\sin t,t`), L`\left|\overrightarrow{r}\left(t\right)\right|`], check: fn((t) => sqrt(1 + t * t), ["t"]) },
  { id: "vec-30", case: "derivative of a magnitude", rows: [R(L`t,t^{2}`), L`\frac{d}{dt}\left|\overrightarrow{r}\left(t\right)\right|`], check: fn((t) => (t + 2 * t ** 3) / hypot(t, t * t), ["t"]) },
  { id: "vec-31", case: "identity: curl of a gradient is zero", rows: [L`f\left(x,y,z\right)=x^{2}yz+\sin\left(xz\right)`, L`∇\times∇f`], check: vec(() => [0, 0, 0], XYZ) },
  { id: "vec-32", case: "identity: divergence of a curl is zero", rows: [F3(L`xy^{2},yz^{2},zx^{2}`), L`∇\cdot\left(∇\times\overrightarrow{F}\right)`], check: fn(() => 0, XYZ) },
  { id: "vec-33", case: "vector Laplacian, component by component", rows: [F3(L`x^{2}y,y^{2}z,z^{2}x`), L`∇^{2}\overrightarrow{F}`], check: vec((x, y, z) => [2 * y, 2 * z, 2 * x], XYZ) },
  { id: "vec-34", case: "gradient of a log in the plane", rows: [L`f\left(x,y\right)=\ln\left(x^{2}+y^{2}\right)`, L`∇f`], check: vec((x, y) => [(2 * x) / (x * x + y * y), (2 * y) / (x * x + y * y)], ["x", "y"]) },
  { id: "vec-35", case: "divergence of the inverse-square field", rows: [F3(L`\frac{x}{\left(x^{2}+y^{2}+z^{2}\right)^{\frac{3}{2}}},\frac{y}{\left(x^{2}+y^{2}+z^{2}\right)^{\frac{3}{2}}},\frac{z}{\left(x^{2}+y^{2}+z^{2}\right)^{\frac{3}{2}}}`), L`∇\cdot\overrightarrow{F}`], check: fn(() => 0, XYZ) },
  { id: "vec-36", case: "curl of a cyclic quadratic field", rows: [F3(L`y^{2},z^{2},x^{2}`), L`∇\times\overrightarrow{F}`], check: vec((x, y, z) => [-2 * z, -2 * x, -2 * y], XYZ) },
  { id: "vec-37", case: "harmonic function: Laplacian zero", rows: [L`f\left(x,y\right)=e^{x}\cos y`, L`∇^{2}f`], check: fn(() => 0, ["x", "y"]) },
  { id: "vec-38", case: "gradient of 1/|r|", rows: [L`f\left(x,y,z\right)=\frac{1}{\sqrt{x^{2}+y^{2}+z^{2}}}`, L`∇f`], check: vec((x, y, z) => { const r3 = hypot(x, y, z) ** 3; return [-x / r3, -y / r3, -z / r3]; }, XYZ) },
  { id: "vec-39", case: "divergence with every component composite", rows: [F3(L`\sin\left(xy\right),\cos\left(yz\right),e^{xz}`), L`∇\cdot\overrightarrow{F}`], check: fn((x, y, z) => y * cos(x * y) - z * sin(y * z) + x * exp(x * z), XYZ) },
  { id: "vec-40", case: "line integral of a non-conservative field along a helix", rows: [F3(L`y,z,x`), R(L`\cos t,\sin t,t`), L`\int_{0}^{2\pi}\overrightarrow{F}\left(\overrightarrow{r}\left(t\right)\right)\cdot\overrightarrow{r}'\left(t\right)dt`], check: value(-PI) },
  { id: "vec-41", case: "scalar line integral ∫ f ds", rows: [L`f\left(x,y\right)=xy`, R(L`t,2t`), L`\int_{0}^{1}f\left(\overrightarrow{r}\left(t\right)\right)\left|\overrightarrow{r}'\left(t\right)\right|dt`], check: value((2 * sqrt(5)) / 3) },
  { id: "vec-42", case: "area by Green's theorem (ellipse)", rows: [F2(L`-\frac{y}{2},\frac{x}{2}`), R(L`2\cos t,3\sin t`), L`\int_{0}^{2\pi}\overrightarrow{F}\left(\overrightarrow{r}\left(t\right)\right)\cdot\overrightarrow{r}'\left(t\right)dt`], check: value(6 * PI) },
  { id: "vec-43", case: "planar cross product (a scalar)", rows: [A("p", "1,2"), A("q", "3,4"), L`\overrightarrow{p}\times\overrightarrow{q}`], check: value(-2) },
  { id: "vec-44", case: "reflection across a line through 0", rows: [A("p", "3,1"), A("n", "1,1"), L`2\operatorname{proj}\left(\overrightarrow{p},\overrightarrow{n}\right)-\overrightarrow{p}`], check: vec(() => [1, 3]) },
  { id: "vec-45", case: "distance from a point to a plane", rows: [A("n", "2,-1,2"), L`P=\left(3,1,4\right)`, L`Q=\left(1,0,0\right)`, L`\frac{\left|\overrightarrow{n}\cdot\overrightarrow{QP}\right|}{\left|\overrightarrow{n}\right|}`], check: value(Math.abs(2 * 2 - 1 + 8) / 3) },
  { id: "vec-46", case: "vector between named points", rows: [L`A=\left(1,2,3\right)`, L`B=\left(4,0,-1\right)`, L`\overrightarrow{AB}`], check: vec(() => [3, -2, -4]) },
  { id: "vec-47", case: "unit normal of a circle", rows: [R(L`\cos t,\sin t`), L`\operatorname{unit}\left(\overrightarrow{r}''\left(t\right)\right)`], check: vec((t) => [-cos(t), -sin(t)], ["t"]) },
  { id: "vec-48", case: "speed of a cusp curve", rows: [R(L`t^{2},t^{3}`), L`\left|\overrightarrow{r}'\left(t\right)\right|`], check: fn((t) => t * sqrt(4 + 9 * t * t), ["t"]) },
  { id: "vec-49", case: "derivative of r × r′ is r × r″", rows: [R(L`\cos t,\sin t,t^{2}`), L`\frac{d}{dt}\left(\overrightarrow{r}\left(t\right)\times\overrightarrow{r}'\left(t\right)\right)`], check: vec((t) => cross([cos(t), sin(t), t * t], [-cos(t), -sin(t), 2]), ["t"]) },
  { id: "vec-51", case: "work written ∫_C F⃗·dr⃗ over a curve row (Green's area)", rows: [F2(L`-\frac{y}{2},\frac{x}{2}`), R(L`2\cos t,3\sin t`), L`\int_{\overrightarrow{r}}^{}\overrightarrow{F}\cdot d\overrightarrow{r}`], check: value(6 * PI) },
  { id: "vec-52", case: "outward flux ∫_C F⃗·n̂ ds across an ellipse", rows: [F2(L`x,y`), R(L`2\cos t,3\sin t`), L`\int_{\overrightarrow{r}}^{}\overrightarrow{F}\cdot\hat{n}ds`], check: value(12 * PI) },
  { id: "vec-53", case: "scalar line integral written ∫_C f ds", rows: [R(L`\cos t,\sin t`), L`\int_{\overrightarrow{r}}^{}x^{2}ds`], check: value(PI) },
  { id: "vec-50", case: "gradient of a radial power rⁿ (n a slider)", rows: [L`n=3`, L`f\left(x,y,z\right)=\left(x^{2}+y^{2}+z^{2}\right)^{\frac{n}{2}}`, L`∇f`], check: vec((x, y, z) => { const r = hypot(x, y, z); return [3 * r * x, 3 * r * y, 3 * r * z]; }, XYZ) },
];

// Problems in three coordinates run on Desmos 3D, where the plugin works in
// space: a field in x, y, z, a vector or point with three components.
const POINT3 = /\\left\(-?\d+,-?\d+,-?\d+\\right\)/;
const inSpace = (row) =>
  row.includes("x,y,z") ||
  POINT3.test(row) ||
  // ⟨…⟩ with three components: two commas outside any group.
  [...row.matchAll(/\\left\\langle (.*?)\\right\\rangle/g)].some(([, inner]) => {
    let depth = 0;
    let commas = 0;
    for (let i = 0; i < inner.length; i++) {
      if (inner.startsWith("\\left", i)) depth++;
      else if (inner.startsWith("\\right", i)) depth--;
      else if (inner[i] === "{") depth++;
      else if (inner[i] === "}") depth--;
      else if (inner[i] === "," && depth === 0) commas++;
    }
    return commas === 2;
  });
module.exports = problems.map((p) => ({ ...p, space: p.rows.some(inSpace) }));
