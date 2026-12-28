import {
  contextOf,
  expandFixedOrders,
  setDeltaNames,
  setVariableSubscripts,
  toTextbook,
  translateRow,
} from "./variableSubscripts";

const rows = [
  "a_{0}=1",
  "a_{1}=1",
  "a_{n}=a_{n-1}+a_{n-2}",
  "b_{n}=\\frac{1}{n!}",
  "c=\\left[1,2,3\\right]",
  "T_{1}=300",
  "v_{x}=3",
  "E_{f}=5",
  "E_{i}=2",
  "\\Delta m=4",
];
const context = contextOf(rows);
const t = (latex: string) => translateRow(latex, context);

afterEach(() => {
  setVariableSubscripts(true);
  setDeltaNames(true);
});

describe("sequences, lists and names", () => {
  test("a recurrence is a function with its given terms first", () =>
    expect(t("a_{n}=a_{n-1}+a_{n-2}")).toBe(
      "a\\left(n\\right)=\\left\\{n=0:a_{0},n=1:a_{1},n>1:\\left\\{\\operatorname{mod}\\left(n,1\\right)=0:a\\left(n-1\\right)+a\\left(n-2\\right)\\right\\}\\right\\}"
    ));
  test("a formula is a function", () =>
    expect(t("b_{n}=\\frac{1}{n!}")).toBe("b\\left(n\\right)=\\frac{1}{n!}"));
  test("used as coefficients in a sum", () =>
    expect(t("y=\\sum_{n=0}^{5}b_{n}x^{n}")).toBe(
      "y=\\sum_{n=0}^{5}b\\left(n\\right)x^{n}"
    ));
  test("a given term stays the row's own name", () =>
    expect(t("a_{0}+a_{7}")).toBe("a_{0}+a\\left(7\\right)"));
  test("a list entry by Desmos's own index", () =>
    expect(t("c_{3}+c_{k+1}")).toBe("c\\left[3\\right]+c\\left[k+1\\right]"));
  test("a sequence beside a slider of its index letter", () => {
    const withSlider = contextOf([...rows, "n=2"]);
    expect(translateRow("a_{5}", withSlider)).toBe("a\\left(5\\right)");
  });
  test("v_x = 3 is a name, not a sequence", () => {
    expect(context.sequences.has("v")).toBe(false);
    expect(t("2v_{x}")).toBe("2v_{x}");
  });
  test("a name the graph defines wins over a family", () =>
    expect(t("T_{1}\\left(x\\right)")).toBe("T_{1}\\left(x\\right)"));
  // Pasted rows and Calc.setExpression keep plain brackets, which Desmos
  // reads as it reads \left( \right).
  test.each([
    ["F_{a}(x)=x^{2}", "F_{a}"],
    ["E_{x}\\left(x\\right)=x^{2}", "E_{x}"],
    ["H_{2}(x)=x^{2}", "H_{2}"],
  ])("a function the graph defines keeps its name: %s", (row, name) => {
    const own = contextOf([row]);
    expect(own.names.has(name)).toBe(true);
    expect(translateRow(row, own)).toBe(row);
    expect(translateRow(`${name}(3)`, own)).toBe(`${name}(3)`);
  });
  test.each(["f_{n}\\left(x\\right)=x^{n}", "f_{n}(x)=x^{n}"])(
    "a function whose subscript is a slider is no sequence: %s",
    (row) => {
      const own = contextOf([row, "n=2"]);
      expect(own.sequences.has("f")).toBe(false);
      expect(translateRow(row, own)).toBe(row);
      expect(translateRow("f_{n}\\left(3\\right)", own)).toBe(
        "f_{n}\\left(3\\right)"
      );
    }
  );
});

describe("families", () => {
  test.each([
    ["y=J_{2}\\left(x\\right)", "y=\\operatorname{BesselJ}\\left(2,x\\right)"],
    ["K_{n}\\left(x\\right)", "\\operatorname{BesselK}\\left(n,x\\right)"],
    ["j_{1}\\left(x\\right)", "\\operatorname{SphJ}\\left(1,x\\right)"],
    ["P_{n}\\left(x\\right)", "\\operatorname{LegendreP}\\left(n,x\\right)"],
    [
      "P_{n}^{m}\\left(x\\right)",
      "\\operatorname{AssocLegendre}\\left(n,m,x\\right)",
    ],
    [
      "P_{3}^{\\left(1,2\\right)}\\left(x\\right)",
      "\\operatorname{JacobiP}\\left(3,1,2,x\\right)",
    ],
    ["He_{4}\\left(x\\right)", "\\operatorname{HermiteHe}\\left(4,x\\right)"],
    [
      "\\operatorname{He}_{4}\\left(x\\right)",
      "\\operatorname{HermiteHe}\\left(4,x\\right)",
    ],
    [
      "J_{n}^{2}\\left(x\\right)",
      "\\left(\\operatorname{BesselJ}\\left(n,x\\right)\\right)^{2}",
    ],
    [
      "\\operatorname{Li}_{5}\\left(x\\right)",
      "\\operatorname{PolyLog}\\left(5,x\\right)",
    ],
    [
      "\\operatorname{Li}_{2}\\left(x\\right)",
      "\\operatorname{Li}_{2}\\left(x\\right)",
    ],
    ["W_{-1}\\left(x\\right)", "\\operatorname{LambertW}\\left(-1,x\\right)"],
    ["W_{0}\\left(x\\right)", "W_{0}\\left(x\\right)"],
    [
      "\\theta_{3}\\left(z,q\\right)",
      "\\operatorname{JacobiTheta}\\left(3,z,q\\right)",
    ],
    [
      "\\psi^{\\left(2\\right)}\\left(x\\right)",
      "\\operatorname{Polygamma}\\left(2,x\\right)",
    ],
    [
      "\\zeta\\left(2,x\\right)",
      "\\operatorname{HurwitzZeta}\\left(2,x\\right)",
    ],
    ["\\zeta\\left(2\\right)", "\\zeta\\left(2\\right)"],
    ["\\left(x\\right)_{3}", "\\operatorname{Poch}\\left(x,3\\right)"],
    ["F_{10}", "\\operatorname{Fib}\\left(10\\right)"],
    [
      "J_{n+1}\\left(J_{0}\\left(x\\right)\\right)",
      "\\operatorname{BesselJ}\\left(n+1,\\operatorname{BesselJ}\\left(0,x\\right)\\right)",
    ],
  ])("%s", (row, want) => expect(t(row)).toBe(want));
});

describe("families called with plain brackets", () => {
  test.each([
    ["y=J_{2}(x)", "y=\\operatorname{BesselJ}\\left(2,x\\right)"],
    ["E_{2}(x)", "\\operatorname{ExpIntE}\\left(2,x\\right)"],
    [
      "H_{3}((x+1)^{2})+1",
      "\\operatorname{HermiteH}\\left(3,(x+1)^{2}\\right)+1",
    ],
  ])("%s", (row, want) => expect(translateRow(row, contextOf([]))).toBe(want));
});

describe("ΔT as one name", () => {
  test("from its final and initial values", () =>
    expect(t("y=\\Delta E")).toBe("y=\\left(E_{f}-E_{i}\\right)"));
  test("as defined", () => expect(t("2\\Delta m")).toBe("2\\Delta_{m}"));
  test("a Greek letter", () =>
    expect(t("\\Delta\\sigma")).toBe("\\Delta_{sigma}"));
  test("not Δ applied to a bracket", () =>
    expect(t("\\Delta\\left(x\\right)")).toBe("\\Delta\\left(x\\right)"));
});

describe("switched off", () => {
  test("nothing translates", () => {
    setVariableSubscripts(false);
    setDeltaNames(false);
    expect(t("J_{2}\\left(x\\right)+\\Delta T")).toBe(
      "J_{2}\\left(x\\right)+\\Delta T"
    );
  });
});

describe("answers written back", () => {
  test("internal names as the textbook writes them", () =>
    expect(
      toTextbook(
        "x^{3}\\operatorname{BesselJ}\\left(3,\\operatorname{LegendreP}\\left(2,x\\right)\\right)+\\Delta_{sigma}"
      )
    ).toBe("x^{3}J_{3}\\left(P_{2}\\left(x\\right)\\right)+\\Delta \\sigma"));
});

describe("a whole-number order written out", () => {
  test.each([
    [
      "\\operatorname{LegendreP}\\left(3,x\\right)",
      "\\frac{5\\left(x\\right)^{3}-3\\left(x\\right)}{2}",
    ],
    [
      "\\operatorname{ChebyshevU}\\left(2,x\\right)",
      "\\left(4\\left(x\\right)^{2}-1\\right)",
    ],
    [
      "\\operatorname{HermiteHe}\\left(3,x\\right)",
      "\\left(\\left(x\\right)^{3}-3\\left(x\\right)\\right)",
    ],
    ["\\operatorname{Fib}\\left(10\\right)", "55"],
    [
      "\\operatorname{Poch}\\left(x,3\\right)",
      "\\left(x\\right)\\left(x+1\\right)\\left(x+2\\right)",
    ],
    [
      "\\operatorname{LegendreP}\\left(n,x\\right)",
      "\\operatorname{LegendreP}\\left(n,x\\right)",
    ],
  ])("%s", (row, want) => expect(expandFixedOrders(row)).toBe(want));
});

describe("shared letters, by shape", () => {
  test.each([
    ["H_{3}\\left(x\\right)", "\\operatorname{HermiteH}\\left(3,x\\right)"],
    ["H_{n}", "\\operatorname{Harmonic}\\left(n\\right)"],
    ["L_{n}\\left(x\\right)", "\\operatorname{LaguerreL}\\left(n,0,x\\right)"],
    [
      "L_{n}^{\\alpha}\\left(x\\right)",
      "\\operatorname{LaguerreL}\\left(n,\\alpha,x\\right)",
    ],
    ["L_{10}", "\\operatorname{Lucas}\\left(10\\right)"],
    ["E_{2}\\left(x\\right)", "\\operatorname{ExpIntE}\\left(2,x\\right)"],
    ["E_{6}", "\\operatorname{EulerNum}\\left(6\\right)"],
    [
      "C_{3}^{\\left(\\frac{1}{2}\\right)}\\left(x\\right)",
      "\\operatorname{GegenbauerC}\\left(3,\\frac{1}{2},x\\right)",
    ],
    ["C_{5}", "\\operatorname{Catalan}\\left(5\\right)"],
    ["B_{4}\\left(x\\right)", "\\operatorname{BernoulliB}\\left(4,x\\right)"],
    ["B_{4}", "\\operatorname{BernoulliNum}\\left(4\\right)"],
    ["F_{n}^{2}", "\\operatorname{Fib}\\left(n\\right)^{2}"],
  ])("%s", (row, want) => expect(t(row)).toBe(want));
  test.each([
    "F_{net}",
    "C_{max}",
    "H_{sfh}\\left[2\\right]",
    "E_{ML}\\left(x\\right)",
  ])("a word is a name: %s", (row) => expect(t(row)).toBe(row));
  test("the graph's own E_k wins", () => {
    const own = contextOf(["E_{k}=5"]);
    expect(translateRow("2E_{k}", own)).toBe("2E_{k}");
  });
});

describe("full names, typed", () => {
  test.each([
    [
      "\\operatorname{Hermite}_{3}\\left(x\\right)",
      "\\operatorname{HermiteH}\\left(3,x\\right)",
    ],
    ["\\operatorname{Catalan}_{n}", "\\operatorname{Catalan}\\left(n\\right)"],
    [
      "\\operatorname{BesselJ}_{2}\\left(x\\right)",
      "\\operatorname{BesselJ}\\left(2,x\\right)",
    ],
    [
      "\\operatorname{Struve}_{0}\\left(x\\right)",
      "\\operatorname{StruveH}\\left(0,x\\right)",
    ],
    [
      "\\operatorname{Laguerre}_{2}^{3}\\left(x\\right)",
      "\\operatorname{LaguerreL}\\left(2,3,x\\right)",
    ],
    [
      "\\operatorname{PolyLog}_{3}\\left(x\\right)",
      "\\operatorname{PolyLog}\\left(3,x\\right)",
    ],
  ])("%s", (row, want) => expect(t(row)).toBe(want));
  test("a full name beats the graph's own letter", () => {
    const own = contextOf(["H_{3}=2"]);
    expect(
      translateRow("\\operatorname{Hermite}_{3}\\left(x\\right)", own)
    ).toBe("\\operatorname{HermiteH}\\left(3,x\\right)");
  });
  test("Harmonic with a call is left alone", () =>
    expect(t("\\operatorname{Harmonic}_{3}\\left(x\\right)")).toBe(
      "\\operatorname{Harmonic}_{3}\\left(x\\right)"
    ));
});

describe("answers back in shared-letter notation", () => {
  test("Laguerre with α = 0 is plain L_n", () =>
    expect(toTextbook("\\operatorname{LaguerreL}\\left(n,0,x\\right)")).toBe(
      "L_{n}\\left(x\\right)"
    ));
  test("Gegenbauer keeps its parameter", () =>
    expect(toTextbook("\\operatorname{GegenbauerC}\\left(3,a,x\\right)")).toBe(
      "C_{3}^{\\left(a\\right)}\\left(x\\right)"
    ));
});

describe("fixed orders of the shared-letter families", () => {
  test.each([
    [
      "\\operatorname{HermiteH}\\left(3,x\\right)",
      "\\left(8\\left(x\\right)^{3}-12\\left(x\\right)\\right)",
    ],
    [
      "\\operatorname{LaguerreL}\\left(2,0,x\\right)",
      "\\frac{\\left(x\\right)^{2}-4\\left(x\\right)+2}{2}",
    ],
    [
      "\\operatorname{GegenbauerC}\\left(2,\\frac{1}{2},x\\right)",
      "\\frac{3\\left(x\\right)^{2}-1}{2}",
    ],
    [
      "\\operatorname{BernoulliB}\\left(2,x\\right)",
      "\\frac{6\\left(x\\right)^{2}-6\\left(x\\right)+1}{6}",
    ],
    ["\\operatorname{Catalan}\\left(10\\right)", "16796"],
    [
      "\\operatorname{Harmonic}\\left(3\\right)",
      "\\left(\\frac{11}{6}\\right)",
    ],
    [
      "\\operatorname{BernoulliNum}\\left(6\\right)",
      "\\left(\\frac{1}{42}\\right)",
    ],
    ["\\operatorname{EulerNum}\\left(6\\right)", "\\left(-61\\right)"],
    ["\\operatorname{Lucas}\\left(10\\right)", "123"],
    [
      "\\operatorname{LaguerreL}\\left(2,a,x\\right)",
      "\\operatorname{LaguerreL}\\left(2,a,x\\right)",
    ],
  ])("%s", (row, want) => expect(expandFixedOrders(row)).toBe(want));
});
