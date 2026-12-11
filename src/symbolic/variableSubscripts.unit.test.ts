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
      "\\frac{20\\left(x\\right)^{3}-12\\left(x\\right)}{8}",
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
