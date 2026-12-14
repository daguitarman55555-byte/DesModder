/**
 * What the page sends SymPy and what comes back (public/cas/cas.py holds the
 * other side). Trees are JSON in the extension's own function names:
 * ["n", "3/4"] a number, ["s", "x"] a symbol, ["f", name, ...args] a call,
 * ["+", ...], ["*", ...], ["^", a, b], ["-", a], ["!", a].
 */
export type SympyTree =
  | ["n", string]
  | ["s", string]
  | ["f", string, ...SympyTree[]]
  | ["+" | "*", ...SympyTree[]]
  | ["^", SympyTree, SympyTree]
  | ["-" | "!", SympyTree];

export type SympyRequest =
  | {
      op: "integrate";
      expr: SympyTree;
      var: string;
      lower?: SympyTree;
      upper?: SympyTree;
    }
  | {
      op: "limit";
      expr: SympyTree;
      var: string;
      to: SympyTree;
      side?: "+" | "-" | "+-";
    }
  | {
      op: "sum";
      expr: SympyTree;
      var: string;
      lower: SympyTree;
      upper: SympyTree;
    }
  | {
      op: "dsolve";
      expr: SympyTree;
      var: string;
      order: number;
      initial?: SympyTree[];
      at?: SympyTree;
    }
  | { op: "ping" };

export type SympyAnswer =
  | { ok: true; answer: SympyTree }
  | { ok: false; error: string };
