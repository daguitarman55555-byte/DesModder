import { clean, testWithPage, testWithPageAndOpts } from "#tests";

const LONG =
  "f(x)=\\sum_{i=1}^{x}\\left(\\sin\\left(x\\right)\\right)^{i}\\left(\\cos\\left(x\\right)\\right)^{i}";

/** The values of `rows` once Desmos has worked them all out. */
async function values(driver: any, rows: string[]): Promise<number[]> {
  await driver.evaluate((rows: string[]) => {
    (window as any).Calc.setExpressions(
      rows.map((latex, i) => ({ id: `r${i}`, latex }))
    );
  }, rows);
  await driver.waitForSync();
  return await driver.evaluate(
    (n: number) =>
      Array.from({ length: n }, (_, i) => {
        const a = (window as any).Calc.expressionAnalysis[`r${i}`];
        return a?.evaluation?.value;
      }),
    rows.length
  );
}

testWithPage("Long sums and products keep their values", async (driver) => {
  const got = await values(driver, [
    LONG,
    "f(50)",
    "f(1000)",
    "f(100000)",
    "f(10^{15})",
    "\\sum_{n=0}^{1000}\\frac{500^{n}}{n!}-e^{500}",
    "\\sum_{n=1}^{1000}\\frac{1}{n^{2}}",
    "\\sum_{n=0}^{80}\\frac{\\left(-1\\right)^{n}30^{2n}}{\\left(2n\\right)!}",
    "\\prod_{n=2}^{1000}\\left(1-\\frac{1}{n^{2}}\\right)",
  ]);
  // Read from desmos.com without the extension, 2026-12-29.
  expect(got[1]).toBeCloseTo(-0.20203183159084173, 14);
  expect(got[2]).toBeCloseTo(0.8692278904265777, 14);
  expect(got[3]).toBeCloseTo(-0.0344936299885396, 14);
  const u = Math.sin(1e15) * Math.cos(1e15);
  expect(got[4]).toBeCloseTo(u / (1 - u), 14);
  // Without it this is undefined: 500^n and n! both overflow.
  expect(Math.abs(got[5]) / Math.exp(500)).toBeLessThan(1e-13);
  expect(got[6]).toBeCloseTo(1.64393456668156, 14);
  expect(got[7]).toBeCloseTo(Math.cos(30), 14);
  expect(got[8]).toBeCloseTo(1001 / 2000, 13);

  await driver.clean();
  return clean;
});

testWithPage("Long sums without a formula are right", async (driver) => {
  const got = await values(driver, [
    "g(x)=\\sum_{n=1}^{1000000000}\\frac{1}{n+x^{2}}",
    "g(0)-\\ln\\left(10^{9}\\right)",
    "\\sum_{n=1}^{10^{12}}\\frac{\\sin\\left(n\\right)}{n}",
    "\\sum_{n=1}^{10^{12}}\\frac{\\left(-1\\right)^{n+1}}{n}",
    "h(x)=\\sum_{n=1}^{10^{12}}\\arctan\\left(\\frac{x}{n^{2}}\\right)",
    "h(1)",
  ]);
  // The second stops with a last wave of 10^−12 left.
  // Euler's constant, (π − 1)/2, ln 2, and π/4 − arctan(tanh(π/√2)/tan(π/√2)).
  expect(got[1]).toBeCloseTo(0.5772156649015329 + 5e-10, 13);
  expect(got[2]).toBeCloseTo((Math.PI - 1) / 2, 11);
  expect(got[3]).toBeCloseTo(Math.LN2, 12);
  const q = Math.PI / Math.SQRT2;
  const s = Math.PI / 4 - Math.atan(Math.tanh(q) / Math.tan(q)) - 1e-12;
  expect(got[5]).toBeCloseTo(s, 13);

  await driver.clean();
  return clean;
});

testWithPage("Sums and products run to infinity", async (driver) => {
  const got = await values(driver, [
    "f(x)=\\sum_{n=0}^{\\infty}\\frac{x^{n}}{n!}",
    "f(3)-e^{3}",
    "g(x)=\\sum_{n=1}^{\\infty}\\frac{\\sin\\left(nx\\right)}{n}",
    "g(1)",
    "g(7)",
    "\\prod_{n=1}^{\\infty}\\left(1+\\frac{1}{n^{2}}\\right)",
    "h(x)=\\sum_{n=1}^{\\infty}\\frac{1}{n^{x}}",
    "h(1.5)",
    "h(1)",
    "\\sum_{n=1}^{\\infty}\\frac{1}{n^{2}+\\sqrt{n}}",
  ]);
  expect(Math.abs(got[1])).toBeLessThan(1e-14);
  expect(got[3]).toBeCloseTo((Math.PI - 1) / 2, 14);
  expect(got[4]).toBeCloseTo((3 * Math.PI - 7) / 2, 14);
  expect(got[5]).toBeCloseTo(Math.sinh(Math.PI) / Math.PI, 14);
  expect(got[7]).toBeCloseTo(2.612375348685488, 14);
  // 1 + 1/2 + 1/3 + … has no total.
  expect(got[8]).toBeNull();
  await driver.clean();
  return clean;
});

testWithPage("A limit can define a function", async (driver) => {
  const got = await values(
    driver,
    ["f(x)=x^{3}+2x", "g(x)=\\lim_{h\\to0}\\frac{f(x+h)-f(x)}{h}", "g(2)"].map(
      (s) => s.replace(/\(/g, "\\left(").replace(/\)/g, "\\right)")
    )
  );
  expect(got[2]).toBe(14);
  await driver.clean();
  return clean;
});

testWithPage("Lists go past 10,000 and stop at a million", async (driver) => {
  const got = await values(driver, [
    "\\operatorname{length}\\left(\\left[1...20000\\right]\\right)",
    "\\operatorname{total}\\left(\\left[1...300000\\right]^{2}\\right)",
    "\\operatorname{length}\\left(\\left[1...10000000\\right]\\right)",
    "A=\\left[1...300000\\right]",
    "\\operatorname{length}\\left(\\operatorname{join}\\left(A,A\\right)\\right)",
  ]);
  expect(got[0]).toBe(20000);
  expect(got[1]).toBe((300000 * 300001 * 600001) / 6);
  expect(got[2]).toBeNull();
  expect(got[4]).toBe(600000);
  const message = await driver.evaluate(
    () => (window as any).Calc.expressionAnalysis.r2.errorMessage
  );
  expect(message).toBeTruthy();

  await driver.clean();
  return clean;
});

testWithPage("A field of arrows drawn as one list is right", async (driver) => {
  await values(driver, [
    "a=1",
    "X=\\left[1...12000\\right]",
    "\\left(\\frac{X}{1000}+t\\cos\\left(aX\\right),\\frac{X}{2000}+t\\sin\\left(aX\\right)\\right)",
  ]);
  // Moving the slider is what goes through the shortcuts again.
  await driver.evaluate(() => {
    (window as any).Calc.setExpression({ id: "r0", latex: "a=1.5" });
  });
  await driver.waitForSync();
  const drawn = await driver.evaluate(() => {
    const { branches } = (window as any).Calc.controller.grapher2d.graphSketches
      .r2;
    const at = [0, 1, 2, 500, 11999];
    return {
      count: branches.length as number,
      segments: at.map((i) => branches[i].segments as number[][]),
      middle: at.map((i) => branches[i].compiled.fn(0.5) as number[]),
    };
  });
  expect(drawn.count).toBe(12000);
  [0, 1, 2, 500, 11999].forEach((i, k) => {
    const X = i + 1;
    const [cos, sin] = [Math.cos(1.5 * X), Math.sin(1.5 * X)];
    const [line] = drawn.segments[k];
    expect(line).toHaveLength(4);
    expect(line[0]).toBeCloseTo(X / 1000, 13);
    expect(line[1]).toBeCloseTo(X / 2000, 13);
    expect(line[2]).toBeCloseTo(X / 1000 + cos, 13);
    expect(line[3]).toBeCloseTo(X / 2000 + sin, 13);
    expect(drawn.middle[k][0]).toBeCloseTo(X / 1000 + cos / 2, 13);
    expect(drawn.middle[k][1]).toBeCloseTo(X / 2000 + sin / 2, 13);
  });

  await driver.clean();
  return clean;
});

testWithPage("A dense implicit curve fills in at rest", async (driver) => {
  await driver.evaluate(() =>
    (window as any).Calc.setMathBounds({
      left: -10,
      right: 10,
      bottom: -7,
      top: 7,
    })
  );
  await values(driver, [
    "a=1",
    "\\sin\\left(x^{2}+y^{2}\\right)=\\cos\\left(axy\\right)",
  ]);
  const drawn = async () =>
    await driver.evaluate(() => {
      const [b] = (window as any).Calc.controller.grapher2d.graphSketches.r1
        .branches;
      return {
        resolved: b.resolved as boolean,
        points: (b.segments as number[][]).flatMap((s) => [...s]),
      };
    });
  // Moving the slider is what cuts it short.
  await driver.evaluate(async () => {
    for (let i = 1; i <= 8; i++) {
      (window as any).Calc.setExpression({ id: "r0", latex: `a=1.${i}` });
      await new Promise((resolve) => setTimeout(resolve, 60));
    }
  });
  await driver.evaluate(async () => {
    await new Promise((resolve) => setTimeout(resolve, 1500));
  });
  const { resolved, points } = await drawn();
  expect(resolved).toBe(true);
  let worst = 0;
  for (let i = 0; i < points.length; i += 2) {
    const [x, y] = [points[i], points[i + 1]];
    const f = Math.sin(x * x + y * y) - Math.cos(1.8 * x * y);
    worst = Math.max(worst, Math.abs(f));
  }
  expect(points.length).toBeGreaterThan(5000);
  expect(worst).toBeLessThan(0.05);

  await driver.clean();
  return clean;
});

testWithPage("Integrals up to x stay exact, jumps and all", async (driver) => {
  const got = await values(driver, [
    "a=100",
    "F\\left(x\\right)=\\int_{2}^{x}\\cos\\left(at\\right)dt",
    "G\\left(x\\right)=\\int_{0}^{x}\\operatorname{mod}\\left(t,1\\right)dt",
    "F\\left(9.3\\right)",
    "G\\left(7.3\\right)",
    "\\prod_{i=5}^{30}\\left(1+e^{-2i+1}\\right)",
    "y=F\\left(x\\right)",
    "y=G\\left(x\\right)",
  ]);
  expect(got[3]).toBeCloseTo((Math.sin(930) - Math.sin(200)) / 100, 13);
  expect(got[4]).toBeCloseTo(3.545, 12);
  expect(got[5]).toBeCloseTo(1.0001427280439554, 13);
  const worst = await driver.evaluate(() => {
    const { graphSketches } = (window as any).Calc.controller.grapher2d;
    const truth: Record<string, (x: number) => number> = {
      r6: (x) => (Math.sin(100 * x) - Math.sin(200)) / 100,
      r7: (x) => Math.floor(x) / 2 + (x - Math.floor(x)) ** 2 / 2,
    };
    return Object.entries(truth).map(([id, f]) => {
      const points = graphSketches[id].branches
        .flatMap((b: any) => b.segments)
        .flatMap((s: number[]) => [...s]) as number[];
      let most = points.length > 100 ? 0 : Infinity;
      for (let i = 0; i < points.length; i += 2)
        most = Math.max(most, Math.abs(points[i + 1] - f(points[i])));
      return most;
    });
  });
  for (const w of worst) expect(w).toBeLessThan(1e-9);

  await driver.clean();
  return clean;
});

testWithPageAndOpts(
  "3D surfaces lie where their formulas say",
  { path: "/3d", timeout: 60000 },
  async (driver) => {
    const rows = [
      "a=2",
      "z=\\sin\\left(ax+y\\right)",
      "\\left(\\cos\\left(u\\right)\\left(3+\\cos\\left(v\\right)\\right),\\sin\\left(u\\right)\\left(3+\\cos\\left(v\\right)\\right),\\sin\\left(v\\right)\\right)",
      "x^{4}+y^{4}+z^{4}=128a",
      "\\sin\\left(ax\\right)+\\sin\\left(y\\right)+\\sin\\left(z\\right)=0",
      "r=2+\\sin\\left(az\\right)",
    ];
    await values(driver, rows);
    const got = await driver.evaluate(() => {
      const { graphSketches } = (window as any).Calc.controller.grapher3d;
      const off: Record<string, (x: number, y: number, z: number) => number> = {
        r1: (x, y, z) => z - Math.sin(2 * x + y),
        r2: (x, y, z) => Math.hypot(Math.hypot(x, y) - 3, z) - 1,
        r3: (x, y, z) => (x ** 4 + y ** 4 + z ** 4) ** 0.25 - 4,
        r4: (x, y, z) => Math.sin(2 * x) + Math.sin(y) + Math.sin(z),
        r5: (x, y, z) => Math.hypot(x, y) - 2 - Math.sin(2 * z),
      };
      return Object.entries(off).map(([id, f]) => {
        const { positions: p, faces } = graphSketches[id].branches[0].meshData;
        let most = 0;
        for (let i = 0; i < p.length; i += 3)
          most = Math.max(most, Math.abs(f(p[i], p[i + 1], p[i + 2])));
        return { id, most, faces: faces.length / 3 };
      });
    });
    // A cell is 0.2 wide.
    for (const { most, faces } of got) {
      expect(faces).toBeGreaterThan(5000);
      expect(most).toBeLessThan(0.01);
    }

    await driver.clean();
    return clean;
  }
);

testWithPage(
  "Ordinary curves lie on their formulas, with their zeros and turns",
  async (driver) => {
    await values(driver, [
      "a=2",
      "y=\\sin\\left(ax\\right)",
      "y=\\frac{1}{x-a}",
      "r=\\sin\\left(3\\theta\\right)a",
      "\\left(a\\cos\\left(6.283t\\right),\\sin\\left(6.283t\\right)\\right)",
      "y=\\int_{0}^{x}\\sin\\left(\\left[1...50\\right]t\\right)dt",
    ]);
    const got = await driver.evaluate(() => {
      const { graphSketches } = (window as any).Calc.controller.grapher2d;
      const off: Record<string, (x: number, y: number) => number> = {
        r1: (x, y) => y - Math.sin(2 * x),
        r2: (x, y) => y * (x - 2) - 1,
        // Desmos keeps a polar curve as θ and r.
        r3: (x, y) => y - 2 * Math.sin(3 * x),
        r4: (x, y) => (x / 2) ** 2 + y ** 2 - 1,
      };
      const flat = (branch: any): number[] =>
        branch.segments.flatMap((s: number[]) => [...s]);
      const worst = Object.entries(off).map(([id, f]) => {
        const p = graphSketches[id].branches.flatMap(flat);
        let most = p.length > 40 ? 0 : Infinity;
        for (let i = 0; i < p.length; i += 2)
          most = Math.max(most, Math.abs(f(p[i], p[i + 1])));
        return most;
      });
      const wave = graphSketches.r1.branches[0].poi;
      const xs = (kind: any) =>
        Array.from(kind?.x ?? kind ?? []).map((v: any) => v?.x ?? v);
      const lists = graphSketches.r5.branches.map((branch: any, k: number) => {
        const p = flat(branch);
        let most = p.length > 4 ? 0 : Infinity;
        for (let i = 0; i < p.length; i += 2) {
          const x = p[i];
          const want = (1 - Math.cos(x * (k + 1))) / (k + 1);
          most = Math.max(most, Math.abs(p[i + 1] - want));
        }
        return most;
      });
      return {
        worst,
        parts: graphSketches.r2.branches[0].segments.length,
        zeros: xs(wave.zeros) as number[],
        extrema: xs(wave.extrema) as number[],
        lists,
      };
    });
    for (const w of got.worst) expect(w).toBeLessThan(1e-9);
    // The two sides of 1/(x − 2) are not joined.
    expect(got.parts).toBe(2);
    expect(got.zeros.length).toBeGreaterThan(5);
    for (const x of got.zeros)
      expect(Math.abs(Math.sin(2 * x))).toBeLessThan(1e-14);
    expect(got.extrema.length).toBeGreaterThan(5);
    for (const x of got.extrema)
      expect(Math.abs(Math.cos(2 * x))).toBeLessThan(1e-6);
    expect(got.lists).toHaveLength(50);
    for (const w of got.lists) expect(w).toBeLessThan(1e-9);

    await driver.clean();
    return clean;
  }
);

testWithPage("Integrals with x inside are exact, lists too", async (driver) => {
  const got = await values(driver, [
    "f(x)=\\int_{0}^{20}\\sin\\left(xt\\right)dt",
    "f(3)",
    "g(x)=\\int_{0}^{\\pi}\\cos\\left(3t-x\\sin\\left(t\\right)\\right)dt",
    "g(2)",
    "h(x)=\\int_{0}^{3}\\operatorname{floor}\\left(xt\\right)dt",
    "h(6.7)",
    "\\operatorname{total}\\left(\\int_{0}^{1}\\cos\\left(\\left[1...300\\right]t\\right)dt\\right)",
  ]);
  expect(got[1]).toBeCloseTo((1 - Math.cos(60)) / 3, 14);
  // π J₃(2)
  expect(got[3]).toBeCloseTo(Math.PI * 0.12894324947440206, 13);
  expect(got[5]).toBeCloseTo((190 + 0.1 * 20) / 6.7, 12);
  let total = 0;
  for (let k = 1; k <= 300; k++) total += Math.sin(k) / k;
  expect(got[6]).toBeCloseTo(total, 12);

  await driver.clean();
  return clean;
});

testWithPage(
  "Integrals to infinity and from a pole are exact",
  async (driver) => {
    const got = await values(driver, [
      "f(x)=\\int_{0}^{\\infty}\\frac{\\cos\\left(xt\\right)}{1+t^{2}}dt",
      "f(3)",
      "g(x)=\\int_{0}^{\\infty}t^{x-1}e^{-t}dt",
      "g(0.5)",
      "h(x)=\\int_{0}^{1}t^{x}dt",
      "h(-0.7)",
      "\\int_{-\\infty}^{\\infty}\\frac{\\cos\\left(2t\\right)}{1+t^{2}}dt",
    ]);
    expect(got[1]).toBeCloseTo((Math.PI / 2) * Math.exp(-3), 13);
    expect(got[3]).toBeCloseTo(Math.sqrt(Math.PI), 13);
    expect(got[5]).toBeCloseTo(1 / 0.3, 13);
    expect(got[6]).toBeCloseTo(Math.PI * Math.exp(-2), 13);

    await driver.clean();
    return clean;
  }
);

testWithPage("Known jumps and squares in waves are exact", async (driver) => {
  const got = await values(driver, [
    "f(x)=\\int_{0}^{5}\\operatorname{floor}\\left(xt\\right)dt",
    "f(200)",
    "\\operatorname{total}\\left(\\int_{0}^{1}\\operatorname{floor}\\left(\\left[1...40\\right]t\\right)dt\\right)",
    "g(x)=\\sum_{n=1}^{500}\\cos\\left(n^{2}x\\right)",
    "g(0.375)",
  ]);
  // Each of the 1,000 steps is 1/200 wide.
  expect(got[1]).toBeCloseTo((999 * 1000) / 2 / 200, 9);
  // ∫₀¹ floor(kt) dt is (k − 1)/2.
  expect(got[2]).toBeCloseTo(390, 10);
  let want = 0;
  for (let n = 1; n <= 500; n++) want += Math.cos(n * n * 0.375);
  expect(got[4]).toBeCloseTo(want, 11);

  await driver.clean();
  return clean;
});
