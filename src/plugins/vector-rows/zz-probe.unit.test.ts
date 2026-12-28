import "../../tests/run_calc_for_tests";
import { buildConfigFromGlobals } from "../../../text-mode-core";
import { definitionsOf, readCalculusRow, workOutCalculus } from "./calculus";

const calc = window.Desmos.GraphingCalculator(
  document.getElementById("graph-container")!
);
const cfg = buildConfigFromGlobals(window.Desmos, calc);
const rows: string[] = process.env.ROWS ? JSON.parse(require("fs").readFileSync(process.env.ROWS, "utf8")) : [];
test("probe", () => {
  for (const r of rows) {
    const t = Date.now();
    const row = readCalculusRow(r);
    let out: unknown = "unread";
    try { out = row && workOutCalculus(row, definitionsOf([]), cfg); } catch (e) { out = String(e); }
    console.log(r, "\n  ", Date.now() - t, "ms", JSON.stringify(row)?.slice(0, 200), "\n  ", JSON.stringify(out)?.slice(0, 400));
  }
});
