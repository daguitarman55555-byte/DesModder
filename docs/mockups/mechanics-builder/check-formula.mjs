// Formulas typed beside the graphs: do they mean what they say, and is anything else refused?
//   node docs/mockups/mechanics-builder/check-formula.mjs
import { createRequire } from "module";
const F = createRequire(import.meta.url)("./formula.js");
let ok = 0,
  bad = 0;
const is = (name, right, ...seen) => {
  if (right) ok++;
  else {
    bad++;
    console.log("BAD", name, ...seen);
  }
};
const { sin, cos, exp, PI, sqrt, abs, log, E } = Math,
  t = 0.7,
  p = (k) => 10 * k;
for (const [text, want] of [
  ["cos(2t)", cos(1.4)],
  ["cos 2t", cos(1.4)],
  ["cos 2t + 1", cos(1.4) + 1],
  ["-2 sin 2t", -2 * sin(1.4)],
  ["-t^2", -0.49],
  ["2^3^2", 512],
  ["2^-1", 0.5],
  ["1/2t", 0.35],
  ["3t(t+1)", 2.1 * 1.7],
  ["e^(-0.5t) cos(3t)", exp(-0.35) * cos(2.1)],
  ["2e^-t", 2 * exp(-0.7)],
  ["1e-3 t", 7e-4],
  ["1.5e3", 1500],
  ["sin^2 t + cos^2 t", 1],
  ["sin² t", sin(0.7) ** 2],
  ["sin t cos t", sin(0.7) * cos(0.7)],
  ["2 pi t", 1.4 * PI],
  ["2πt", 1.4 * PI],
  ["sin(2pi*50*t)", sin(70 * PI)],
  ["|t - 1|", 0.3],
  ["2|t - 1|", 0.6],
  ["√(t)", sqrt(0.7)],
  ["sqrt t", sqrt(0.7)],
  ["p1 - cos 2t", 10 - cos(1.4)],
  ["p2/p1", 2],
  ["2p1", 20],
  ["1 − t", 0.3],
  ["4.905 t^2", 4.905 * 0.49],
  ["ln e", 1],
  ["log 100", 2],
  ["abs(-t)", 0.7],
  ["1-2-3", -4],
  ["8/4/2", 1],
  ["cos -t", cos(0.7)],
  ["t t", 0.49],
  ["exp(-t/2)", exp(-0.35)],
  ["ln(t)/ln(2)", log(0.7) / log(2)],
  ["e", E],
]) {
  let got;
  try {
    got = F.read(text).f(t, p);
  } catch (e) {
    got = e.message;
  }
  is(text, abs(got - want) < 1e-12 * Math.max(1, abs(want)), got, "not", want);
}
for (const text of [
  "",
  "  ",
  "cos(",
  "cos(2t",
  "2t)",
  "+",
  "t+",
  "x",
  "alert(1)",
  "window",
  "constructor",
  "t=2",
  "t;t",
  "`${t}`",
  "[1]",
  "p",
  "|t",
  "this.t",
  "t.t",
  "(".repeat(200) + "t" + ")".repeat(200),
  "t+".repeat(200) + "t",
]) {
  let said = null;
  try {
    F.read(text);
  } catch (e) {
    said = e;
  }
  is(
    `refuses ${text.slice(0, 20)}`,
    said && !(said instanceof RangeError),
    said
  );
}
is(
  "new numbers",
  F.renumber("p1-2p3+exp(p1)", (k) => k + 1) === "p2-2p4+exp(p2)"
);
is("asks for", F.read("p1-2p3").probes.join() === "1,3");
console.log(ok, "right,", bad, "wrong");
process.exit(bad ? 1 : 0);
