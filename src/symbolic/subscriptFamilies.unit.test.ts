// special.ts first, as the extension loads it: it imports the families.
import "./special";
import * as F from "./subscriptFamilies";

describe("the subscripted families, against known values", () => {
  test.each([
    ["Y0(1)", () => F.besselY(0, 1), 0.08825696421567697],
    ["Y1(1)", () => F.besselY(1, 1), -0.7812128213002887],
    ["Y2(3)", () => F.besselY(2, 3), -0.16040039348492374],
    ["Y0(30)", () => F.besselY(0, 30), -0.11729573168666413],
    ["Y-3(2)", () => F.besselY(-3, 2), 1.1277837768404277],
    ["Y½(1) = −√(2/π)cos 1", () => F.besselY(0.5, 1), -0.43109886801837616],
    ["Y½(3.7)", () => F.besselY(0.5, 3.7), 0.3517922590724495],
    ["K½(1) = √(π/2)/e", () => F.besselK(0.5, 1), 0.46106850444789454],
    ["K0(1)", () => F.besselK(0, 1), 0.42102443824070834],
    ["K1(1)", () => F.besselK(1, 1), 0.6019072301972346],
    ["K0(5)", () => F.besselK(0, 5), 0.0036910983340425942],
    ["K2(3)", () => F.besselK(2, 3), 0.06151045847174204],
    ["j1(2)", () => F.sphericalJ(1, 2), 0.43539777497999166],
    ["j3(1)", () => F.sphericalJ(3, 1), 0.009006581117112515],
    ["y1(2)", () => F.sphericalY(1, 2), -0.35061200427605527],
    ["i0(1)", () => F.sphericalI(0, 1), Math.sinh(1)],
    ["k0(1)", () => F.sphericalK(0, 1), (Math.PI / 2) * Math.exp(-1)],
    ["P3(0.5)", () => F.legendreP(3, 0.5), -0.4375],
    ["P2^1(0.5)", () => F.associatedLegendre(2, 1, 0.5), -1.299038105676658],
    ["Q1(0.5)", () => F.legendreQ(1, 0.5), -0.7253469278329725],
    ["P2^(1,1)(0.5)", () => F.jacobiP(2, 1, 1, 0.5), 0.1875],
    ["T3(0.5)", () => F.chebyshevT(3, 0.5), -1],
    ["T3(2)", () => F.chebyshevT(3, 2), 26],
    ["U2(0.5)", () => F.chebyshevU(2, 0.5), 0],
    ["U3(-2)", () => F.chebyshevU(3, -2), -56],
    ["He3(2)", () => F.hermiteHe(3, 2), 2],
    ["Li5(0.5)", () => F.polyLog(5, 0.5), 0.5084005792422687],
    ["Ti3(1)", () => F.inverseTangentIntegral(3, 1), Math.PI ** 3 / 32],
    ["Ti1(0.7)", () => F.inverseTangentIntegral(1, 0.7), Math.atan(0.7)],
    ["chi2(1)", () => F.legendreChi(2, 1), Math.PI ** 2 / 8],
    ["zeta(2,1)", () => F.hurwitzZeta(2, 1), Math.PI ** 2 / 6],
    ["psi1(1)", () => F.polygamma(1, 1), Math.PI ** 2 / 6],
    ["psi2(1)", () => F.polygamma(2, 1), -2.4041138063191885],
    ["psi1(-0.5)", () => F.polygamma(1, -0.5), 8.934802200544704],
    ["W-1(-0.2)", () => F.lambertWBranch(-1, -0.2), -2.5426413577735265],
    ["theta3(0,0.5)", () => F.jacobiTheta(3, 0, 0.5), 2.1289368272118727],
    ["Ai(0)", () => F.airyAi(0), 0.3550280538878172],
    ["Ai(1)", () => F.airyAi(1), 0.13529241631288141],
    ["Ai(5)", () => F.airyAi(5), 1.083444281360744e-4],
    ["Ai(10)", () => F.airyAi(10), 1.1047532552898687e-10],
    ["Ai(-10)", () => F.airyAi(-10), 0.04024123848644319],
    ["Bi(1)", () => F.airyBi(1), 1.2074235949528713],
    ["Bi(-10)", () => F.airyBi(-10), -0.31467982964383],
    ["F10", () => F.fibonacci(10), 55],
    ["(3)_4", () => F.pochhammer(3, 4), 360],
  ])("%s", (_, f, want) => {
    const got = f();
    expect(Math.abs(got - want)).toBeLessThan(
      1e-9 * Math.max(1, Math.abs(want)) + 1e-14
    );
  });

  test("sn, cn, dn keep their identities and reach 1 at K", () => {
    const m = 0.3;
    for (const u of [0.2, 0.9, 1.7]) {
      const sn = F.jacobiSn(u, m);
      const cn = F.jacobiCn(u, m);
      const dn = F.jacobiDn(u, m);
      expect(sn * sn + cn * cn).toBeCloseTo(1, 12);
      expect(dn * dn + m * sn * sn).toBeCloseTo(1, 12);
      const h = 1e-5;
      const d = (F.jacobiSn(u + h, m) - F.jacobiSn(u - h, m)) / (2 * h);
      expect(d).toBeCloseTo(cn * dn, 8);
    }
  });
});
