// The precise mode against answers known in closed form, through its own worker file.
//   node docs/mockups/mechanics-builder/check-precise.mjs
import fs from "fs";
import vm from "vm";
import { fileURLToPath } from "url";
const here = (f) => fileURLToPath(new URL(f, import.meta.url)),
  read = (f) => fs.readFileSync(here(f), "utf8");
let said;
const page = vm.createContext({
  console,
  postMessage: (d) => d.kind !== "progress" && (said = d),
});
page.importScripts = () =>
  vm.runInContext(
    read("engine.js").replace("var MechEngine", "globalThis.MechEngine"),
    page
  );
vm.runInContext(read("precise-worker.js"), page);
/** how many decimal places two written numbers share */
function places(a, b) {
  const big = (s) => {
    const [m, e = "0"] = String(s).split("e"),
      neg = m.startsWith("-"),
      [i, f = ""] = m.replace("-", "").split("."),
      digits = i + f,
      up = 40 - f.length + +e,
      v =
        up >= 0
          ? BigInt(digits) * 10n ** BigInt(up)
          : BigInt(digits) / 10n ** BigInt(-up);
    return neg ? -v : v;
  };
  const d = big(a) - big(b),
    t = String(d < 0n ? -d : d);
  return d === 0n ? 40 : 40 - t.length;
}
const env = { air: 0, wind: 0, collide: true };
let ok = 0,
  bad = 0;
function ask(name, parts, q, w, T, want, least) {
  page.onmessage({
    data: { kind: "run", rate: 2880, parts, env, g: 9.81, q, w, T },
  });
  if (said.kind === "error") {
    bad++;
    return console.log(`BAD ${name}: ${said.message}`);
  }
  const seen = [...said.q, ...said.w],
    right = want.map((v, i) => places(seen[i], v)),
    worst = Math.min(...right),
    claimed = Math.min(...said.digits),
    // the page's own integrator, over the same second
    off = Math.max(
      ...want.map((v, i) => Math.abs([...said.live, ...said.liveW][i] - v))
    ),
    good =
      worst >= least &&
      worst >= Math.min(claimed, 21) &&
      said.rate === 2880 &&
      off < 1e-10;
  good ? ok++ : bad++;
  console.log(
    `${good ? "ok " : "BAD"} ${name}: ${worst} places right, ${claimed} claimed; the page's own steps are off by ${off.toExponential(1)}`
  );
  if (!good) console.log(seen, want);
}
const cart = (M) => ({
    id: "c",
    type: "cart",
    props: { M, y: 0, b: 0, w: 1.6, h: 0.7, rw: 0.18 },
  }),
  spring = (k) => ({
    id: "s",
    type: "spring",
    parent: "c",
    props: { k, c: 0, s: 3, d: -3 },
  });
// m x″ = −k x from x = 1: x = cos 2t, v = −2 sin 2t
ask(
  "a mass on a spring, 1 s",
  [cart(1), spring(4)],
  [1],
  [0],
  1,
  [
    "-0.416146836547142386997568229500762189766",
    "-1.818594853651363390792039731823489685405",
  ],
  20
);
ask("the same, at rest", [cart(1), spring(4)], [0], [0], 1, ["0", "0"], 30);
ask("a cart that coasts", [cart(1)], [0.5], [0.25], 2, ["1", "0.25"], 25);
// a typed 0.1 is the decimal 0.1, not the nearest binary number: ω² = 0.4 / 0.1 = 4 exactly
ask(
  "typed values are decimals",
  [cart(0.1), spring(0.4)],
  [1],
  [0],
  1,
  ["-0.416146836547142386997568229500762189766"],
  20
);
// a pendulum from 1 rad: θ = 2 arcsin(k cd(ω₀t, k)), k = sin ½, ω₀² = 9.81
ask(
  "a pendulum from 1 rad, 1 s",
  [
    { id: "a", type: "anchor", props: { x: 0, y: 0 } },
    { id: "r", type: "rod", parent: "a", props: { l: 1, m: 1, mr: 0 } },
  ],
  [1],
  [0],
  1,
  [
    "-0.9800669929334048800506140089348029",
    "-0.571803720719660842911492624344",
  ],
  20
);
console.log(`${ok} right, ${bad} wrong`);
process.exit(bad ? 1 : 0);
