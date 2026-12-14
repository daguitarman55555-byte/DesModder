import { testWithPageAndOpts, type Driver } from "#tests";
import type { Calc as CalcType } from "#globals";
import {
  compileFieldComponentToGLSL,
  GLSL_PRELUDE,
  type FieldEnvironment,
} from "./latexToGLSL";
import { compileExpression } from "./sim/strictEvaluate";
import { emitExpressionGLSL, STRICT_GLSL_PRELUDE } from "./sim/strictGLSL";
import { parseStrictExpression } from "./sim/strictParse";
import { specialFunction } from "../symbolic";

declare let Calc: CalcType;

/**
 * Every Desmos function the field compiler learned on 2026-11-07, held to
 * live Desmos: Desmos evaluates `F(x, y) = …` at a few points, and the
 * compiled GLSL runs on the GPU at the same points. A string comparison of
 * the GLSL would prove nothing about precedence, list handling or the
 * numerical derivatives; the GPU's own numbers do.
 */

const R = String.raw;
/** A definition the graph provides, for `g'` and `g''`. */
const DEFINITIONS: [string, string[], string][] = [
  ["g", ["a"], R`a^{3}+\sin\left(a\right)`],
];
const env: FieldEnvironment = {
  functions: new Map(
    DEFINITIONS.map(([name, params, latex]) => [name, { params, latex }])
  ),
  scalars: new Set(),
};

const POINTS: [number, number][] = [
  [0.7, 1.3],
  [-1.2, 0.4],
  [2.1, -0.6],
];

/** [LaTeX, relative tolerance]: derivatives and integrals are approximate. */
const CASES: [string, number][] = [
  [R`\left(x+1\right)!`, 1e-4],
  [R`\operatorname{median}\left(x,y,2\right)`, 1e-6],
  [R`\operatorname{sgn}\left(x\right)`, 1e-6],
  [R`\operatorname{erf}\left(x\right)`, 1e-5],
  [
    R`\operatorname{gcd}\left(12,18\right)+\operatorname{lcm}\left(4,6\right)+x`,
    1e-6,
  ],
  [
    R`\operatorname{nCr}\left(7,3\right)+\operatorname{nPr}\left(5,2\right)x`,
    1e-6,
  ],
  [R`\operatorname{nCr}\left(x+3,2\right)`, 1e-4],
  [R`\operatorname{round}\left(3x,1\right)`, 1e-5],
  [R`\min\left(x,y,1,2,3,-4\right)+\max\left(x,y,0.5,0.1,0.2\right)`, 1e-6],
  [
    R`\operatorname{total}\left(\left[x,y,1\right]\right)+\operatorname{mean}\left(\left[x,y\right]\right)`,
    1e-6,
  ],
  [R`\operatorname{median}\left(\left[x,y,0.3,2\right]\right)`, 1e-6],
  [R`\operatorname{median}\left(\left[x,y,0.3\right]\right)`, 1e-6],
  [R`\operatorname{stdev}\left(\left[x,y,1\right]\right)`, 1e-5],
  [R`\operatorname{length}\left(\left[x,y,1\right]\right)x`, 1e-6],
  [R`\left[x,y,3\right]\left[2\right]`, 1e-6],
  [R`\log_{2}\left(x^{2}+1\right)`, 1e-5],
  [R`\sin^{2}\left(x\right)+\cos^{2}\left(y\right)`, 1e-5],
  // 10⁻⁴: GLSL leaves asin's accuracy to the driver (see strictSemantics).
  [R`\sin^{-1}\left(\frac{x}{3}\right)`, 1e-4],
  [R`\operatorname{arsinh}\left(y\right)`, 1e-5],
  [R`50\%\operatorname{of}x`, 1e-6],
  [R`\frac{d}{dx}\left(x^{3}y\right)`, 1e-3],
  [R`\frac{d}{dy}\sin\left(xy\right)`, 1e-3],
  [R`\int_{0}^{x}t^{2}\ dt`, 1e-4],
  [R`g'\left(x\right)`, 1e-3],
  [R`g''\left(y\right)`, 1e-2],
];

async function desmosValues(driver: Driver): Promise<number[][]> {
  return await driver.page.evaluate(
    async (
      cases: string[],
      points: [number, number][],
      definitions: [string, string[], string][]
    ) => {
      Calc.setBlank();
      Calc.setExpressions(
        definitions.map(([name, params, latex], i) => ({
          id: `def${i}`,
          latex: `${name}\\left(${params.join(",")}\\right)=${latex}`,
        }))
      );
      const read = async (latex: string) =>
        await new Promise<number>((resolve) => {
          const helper = Calc.HelperExpression({ latex }) as unknown as {
            numericValue: number;
            observe: (e: string, f: () => void) => void;
            unobserve: (e: string) => void;
          };
          let done = false;
          const finish = () => {
            if (done) return;
            done = true;
            helper.unobserve("numericValue");
            resolve(helper.numericValue);
          };
          helper.observe("numericValue", () => setTimeout(finish, 20));
          setTimeout(finish, 4000);
        });
      const out: number[][] = [];
      for (const [i, latex] of cases.entries()) {
        Calc.setExpression({
          id: `F${i}`,
          latex: `F_{${i}}\\left(x,y\\right)=${latex}`,
        });
        const row: number[] = [];
        for (const [x, y] of points)
          row.push(await read(`F_{${i}}\\left(${x},${y}\\right)`));
        out.push(row);
      }
      return out;
    },
    CASES.map(([latex]) => latex),
    POINTS,
    DEFINITIONS
  );
}

/**
 * Runs one compiled component at every point, one pixel each. `value` is
 * the GLSL for the value at `p`; a strict one sets `ok`, and an undefined
 * value reads back as NaN.
 */
async function gpuValues(
  driver: Driver,
  glsl: string,
  helpers: string,
  prelude = GLSL_PRELUDE
): Promise<number[] | { error: string }> {
  const source = `#version 300 es
precision highp float;
precision highp int;
uniform float u_time;
out vec4 outColor;
${prelude}
${helpers}
void main() {
  vec2 points[${POINTS.length}] = vec2[](${POINTS.map(([x, y]) => `vec2(${x.toFixed(6)}, ${y.toFixed(6)})`).join(", ")});
  vec2 p = points[int(gl_FragCoord.x)];
  bool ok = true;
  float v = ${glsl};
  outColor = vec4(ok ? v : uintBitsToFloat(0x7fc00000u), 0.0, 0.0, 1.0);
}`;
  return await driver.page.evaluate(
    (source: string, width: number) => {
      const canvas = document.createElement("canvas");
      const gl = canvas.getContext("webgl2");
      if (!gl) return { error: "no WebGL2" };
      if (!gl.getExtension("EXT_color_buffer_float"))
        return { error: "no EXT_color_buffer_float" };
      const compile = (type: number, text: string) => {
        const shader = gl.createShader(type)!;
        gl.shaderSource(shader, text);
        gl.compileShader(shader);
        if (!gl.getShaderParameter(shader, gl.COMPILE_STATUS))
          throw new Error(gl.getShaderInfoLog(shader) ?? "compile failed");
        return shader;
      };
      try {
        const program = gl.createProgram();
        gl.attachShader(
          program,
          compile(
            gl.VERTEX_SHADER,
            `#version 300 es
void main() {
  vec2 corner = vec2(float((gl_VertexID << 1) & 2), float(gl_VertexID & 2));
  gl_Position = vec4(corner * 2.0 - 1.0, 0.0, 1.0);
}`
          )
        );
        gl.attachShader(program, compile(gl.FRAGMENT_SHADER, source));
        gl.linkProgram(program);
        if (!gl.getProgramParameter(program, gl.LINK_STATUS))
          return { error: gl.getProgramInfoLog(program) ?? "link failed" };
        const texture = gl.createTexture();
        gl.bindTexture(gl.TEXTURE_2D, texture);
        gl.texStorage2D(gl.TEXTURE_2D, 1, gl.RGBA32F, width, 1);
        const framebuffer = gl.createFramebuffer();
        gl.bindFramebuffer(gl.FRAMEBUFFER, framebuffer);
        gl.framebufferTexture2D(
          gl.FRAMEBUFFER,
          gl.COLOR_ATTACHMENT0,
          gl.TEXTURE_2D,
          texture,
          0
        );
        gl.viewport(0, 0, width, 1);
        gl.useProgram(program);
        gl.drawArrays(gl.TRIANGLES, 0, 3);
        const pixels = new Float32Array(width * 4);
        gl.readPixels(0, 0, width, 1, gl.RGBA, gl.FLOAT, pixels);
        gl.getExtension("WEBGL_lose_context")?.loseContext();
        return Array.from({ length: width }, (_, i) => pixels[i * 4]);
      } catch (error) {
        return { error: String(error) };
      }
    },
    source,
    POINTS.length
  );
}

testWithPageAndOpts(
  "the field compiler draws every Desmos function it accepts as Desmos computes it",
  { timeout: 240000 },
  async (driver) => {
    const desmos = await desmosValues(driver);
    const mismatches: string[] = [];
    for (const [i, [latex, tolerance]] of CASES.entries()) {
      const compiled = compileFieldComponentToGLSL(latex, env);
      if (!compiled.ok) {
        mismatches.push(`${latex}: refused, ${compiled.error}`);
        continue;
      }
      const gpu = await gpuValues(
        driver,
        compiled.glsl,
        compiled.helpers.map((h) => h.glsl).join("\n")
      );
      if (!Array.isArray(gpu)) {
        mismatches.push(`${latex}: GPU ${gpu.error}`);
        continue;
      }
      gpu.forEach((value, k) => {
        const expected = desmos[i][k];
        if (
          !(
            Math.abs(value - expected) <=
            tolerance * Math.max(1, Math.abs(expected))
          )
        )
          mismatches.push(
            `${latex} at (${POINTS[k].join(", ")}): Desmos ${expected}, GPU ${value}`
          );
      });
    }
    expect(mismatches).toEqual([]);
  }
);

/** The cases a fluid's solid can use: everything but calculus. */
const STRICT_CASES = CASES.map(([latex], i) => [latex, i] as const).filter(
  ([latex]) => !/\\frac\{d\}|\\int|'|!/.test(latex)
);

testWithPageAndOpts(
  "a fluid's solids read the same Desmos functions, on the CPU and the GPU",
  { timeout: 240000 },
  async (driver) => {
    const desmos = await desmosValues(driver);
    const mismatches: string[] = [];
    for (const [latex, i] of STRICT_CASES) {
      const parsed = parseStrictExpression(latex, env);
      if (!parsed.ok) {
        mismatches.push(`${latex}: refused, ${parsed.error}`);
        continue;
      }
      const cpu = compileExpression(parsed.expr, parsed.program, {
        degreeMode: false,
      });
      const fn = emitExpressionGLSL(
        parsed.expr,
        parsed.program,
        { degreeMode: false },
        "solid"
      );
      const gpu = await gpuValues(
        driver,
        "solid(p, ok)",
        fn,
        STRICT_GLSL_PRELUDE
      );
      if (!Array.isArray(gpu)) {
        mismatches.push(`${latex}: GPU ${gpu.error}`);
        continue;
      }
      POINTS.forEach(([x, y], k) => {
        const expected = desmos[i][k];
        const onCpu = cpu({ x, y, time: 0, params: new Map() }, []);
        if (
          !(
            Math.abs(onCpu - expected) <=
            1e-9 * Math.max(1, Math.abs(expected))
          )
        )
          mismatches.push(
            `${latex} at (${x}, ${y}): Desmos ${expected}, CPU ${onCpu}`
          );
        if (
          !(
            Math.abs(gpu[k] - expected) <=
            1e-4 * Math.max(1, Math.abs(expected))
          )
        )
          mismatches.push(
            `${latex} at (${x}, ${y}): Desmos ${expected}, GPU ${gpu[k]}`
          );
      });
    }
    expect(mismatches).toEqual([]);
  }
);

/**
 * The special functions Desmos lacks, held to the JavaScript in
 * src/symbolic/special.ts rather than to Desmos: in the graph each is a
 * definition in a locked folder, and in a field it is native GLSL
 * (specialGLSL.ts). [LaTeX, symbol, arguments at (x, y), tolerance].
 */
const SPECIAL_CASES: [
  string,
  string,
  (x: number, y: number) => number[],
  number,
][] = [
  [R`\Gamma\left(x+1.5\right)`, "Gamma", (x) => [x + 1.5], 1e-4],
  [R`\Gamma_{r}\left(x\right)`, "Gamma_r", (x) => [x], 1e-4],
  [
    R`\operatorname{Beta}\left(x+2,y+1\right)`,
    "Beta",
    (x, y) => [x + 2, y + 1],
    1e-4,
  ],
  [R`\psi\left(x\right)`, "psi", (x) => [x], 1e-4],
  [R`\zeta\left(x+2.5\right)`, "zeta", (x) => [x + 2.5], 1e-4],
  [R`\zeta\left(x-1\right)`, "zeta", (x) => [x - 1], 1e-4],
  [R`\operatorname{erfc}\left(x\right)`, "erfc", (x) => [x], 1e-5],
  [R`\operatorname{erfi}\left(y\right)`, "erfi", (_, y) => [y], 1e-5],
  [R`\operatorname{Si}\left(5x\right)`, "Si", (x) => [5 * x], 1e-4],
  [R`\operatorname{Si}\left(10x\right)`, "Si", (x) => [10 * x], 1e-4],
  [R`\operatorname{Ci}\left(x+2\right)`, "Ci", (x) => [x + 2], 1e-4],
  [R`\operatorname{Ci}\left(10x+15\right)`, "Ci", (x) => [10 * x + 15], 1e-4],
  [R`\operatorname{Shi}\left(2x\right)`, "Shi", (x) => [2 * x], 1e-5],
  [R`\operatorname{Chi}\left(x+2\right)`, "Chi", (x) => [x + 2], 1e-5],
  [R`\operatorname{Ei}\left(3x\right)`, "Ei", (x) => [3 * x], 1e-5],
  [R`\operatorname{Ei}\left(y\right)`, "Ei", (_, y) => [y], 1e-5],
  [R`\operatorname{li}\left(x+2\right)`, "li", (x) => [x + 2], 1e-5],
  // Not x - 1.1: at x = 2.1 that is 1 + 2e-16 in a double and just over 1,
  // where Li2 is undefined, in a float.
  [R`\operatorname{Li}_{2}\left(x-1.2\right)`, "Li_2", (x) => [x - 1.2], 1e-5],
  [
    R`\operatorname{Li}_{2}\left(y-0.5\right)`,
    "Li_2",
    (_, y) => [y - 0.5],
    1e-5,
  ],
  // Beyond the old Simpson's-rule ranges (16 for Si and Ci, 4 for Fresnel),
  // where the continued fractions now take over.
  [R`\operatorname{Si}\left(20x+5\right)`, "Si", (x) => [20 * x + 5], 1e-5],
  [R`\operatorname{Ci}\left(20x+25\right)`, "Ci", (x) => [20 * x + 25], 1e-5],
  [R`\operatorname{FresnelS}\left(2x\right)`, "FresnelS", (x) => [2 * x], 1e-4],
  [R`\operatorname{FresnelC}\left(x\right)`, "FresnelC", (x) => [x], 1e-4],
  [
    R`\operatorname{FresnelC}\left(4x+3\right)`,
    "FresnelC",
    (x) => [4 * x + 3],
    1e-5,
  ],
  [
    R`\operatorname{BesselJ}\left(5,10y\right)`,
    "BesselJ",
    (_, y) => [5, 10 * y],
    1e-5,
  ],
  [
    R`\operatorname{BesselJ}\left(2,3x\right)`,
    "BesselJ",
    (x) => [2, 3 * x],
    1e-4,
  ],
  [R`W_{0}\left(x+0.9\right)`, "W_0", (x) => [x + 0.9], 1e-5],
  [R`W_{0}\left(5y+2.9\right)`, "W_0", (_, y) => [5 * y + 2.9], 1e-5],
  [
    R`\operatorname{EllipticK}\left(\frac{y}{2}\right)`,
    "EllipticK",
    (_, y) => [y / 2],
    1e-5,
  ],
  [R`E_{ML}\left(0.5,1,x\right)`, "E_ML", (x) => [0.5, 1, x], 1e-4],
  // 2026-11-24 review: J_32(0) came out 1 (the trapezoid rule aliased), and
  // E_{1,1}(-30) came out -1521480 (the series cancelled in a float).
  [
    R`\operatorname{BesselJ}\left(32,x-0.7\right)`,
    "BesselJ",
    (x) => [32, x - 0.7],
    1e-5,
  ],
  [
    R`\operatorname{BesselJ}\left(5,30y\right)`,
    "BesselJ",
    (_, y) => [5, 30 * y],
    1e-5,
  ],
  [R`E_{ML}\left(1,1,10x-37\right)`, "E_ML", (x) => [1, 1, 10 * x - 37], 1e-5],
  [
    R`E_{ML}\left(1.5,1,-30-10y\right)`,
    "E_ML",
    (_, y) => [1.5, 1, -30 - 10 * y],
    1e-4,
  ],
  [
    R`E_{ML}\left(0.5,1,3x-6.5\right)`,
    "E_ML",
    (x) => [0.5, 1, 3 * x - 6.5],
    1e-4,
  ],
  [R`E_{ML}\left(1,2,y\right)`, "E_ML", (_, y) => [1, 2, y], 1e-4],
  // The subscripted families (familyGLSL.ts), typed as a course writes them.
  [R`J_{2}\left(3x+4\right)`, "BesselJ", (x) => [2, 3 * x + 4], 1e-4],
  [R`J_{1.5}\left(x+2\right)`, "BesselJ", (x) => [1.5, x + 2], 1e-4],
  [R`J_{-0.3}\left(5x+7\right)`, "BesselJ", (x) => [-0.3, 5 * x + 7], 1e-4],
  [R`Y_{0}\left(x+2\right)`, "BesselY", (x) => [0, x + 2], 1e-4],
  [R`Y_{2.5}\left(4x+6\right)`, "BesselY", (x) => [2.5, 4 * x + 6], 1e-4],
  [R`I_{1}\left(2x\right)`, "BesselI", (x) => [1, 2 * x], 1e-4],
  [R`I_{0.5}\left(x+2\right)`, "BesselI", (x) => [0.5, x + 2], 1e-4],
  [R`K_{0}\left(x+2\right)`, "BesselK", (x) => [0, x + 2], 1e-4],
  [R`K_{1.3}\left(x+1.5\right)`, "BesselK", (x) => [1.3, x + 1.5], 1e-4],
  [R`j_{2}\left(4x\right)`, "SphJ", (x) => [2, 4 * x], 1e-4],
  [R`j_{6}\left(3x+4\right)`, "SphJ", (x) => [6, 3 * x + 4], 1e-4],
  [R`y_{1}\left(x+2\right)`, "SphY", (x) => [1, x + 2], 1e-4],
  [R`i_{2}\left(x\right)`, "SphI", (x) => [2, x], 1e-4],
  [R`k_{2}\left(x+2\right)`, "SphK", (x) => [2, x + 2], 1e-4],
  [R`Q_{3}\left(\frac{x}{3}\right)`, "LegendreQ", (x) => [3, x / 3], 1e-4],
  [
    R`P_{4}^{2}\left(\frac{x}{3}\right)`,
    "AssocLegendre",
    (x) => [4, 2, x / 3],
    1e-4,
  ],
  [
    R`P_{3}^{\left(0.5,1.5\right)}\left(\frac{x}{3}\right)`,
    "JacobiP",
    (x) => [3, 0.5, 1.5, x / 3],
    1e-4,
  ],
  [R`T_{2.5}\left(\frac{x}{3}\right)`, "ChebyshevT", (x) => [2.5, x / 3], 1e-4],
  [R`U_{3}\left(x\right)`, "ChebyshevU", (x) => [3, x], 1e-4],
  [R`D_{3}\left(x\right)`, "ParabolicD", (x) => [3, x], 1e-4],
  [
    R`\operatorname{Li}_{2}\left(\frac{x}{3}\right)`,
    "PolyLog",
    (x) => [2, x / 3],
    1e-4,
  ],
  [
    R`\operatorname{Li}_{3}\left(\frac{y}{1.3}\right)`,
    "Li_3",
    (_, y) => [y / 1.3],
    1e-4,
  ],
  [
    R`\operatorname{Ti}_{2}\left(\frac{x}{3}\right)`,
    "Ti_2",
    (x) => [x / 3],
    1e-4,
  ],
  [R`\chi_{2}\left(\frac{x}{3}\right)`, "LegendreChi", (x) => [2, x / 3], 1e-4],
  [R`\zeta\left(3,x+2\right)`, "HurwitzZeta", (x) => [3, x + 2], 1e-4],
  [
    R`\psi^{\left(1\right)}\left(x+2\right)`,
    "Polygamma",
    (x) => [1, x + 2],
    1e-4,
  ],
  [
    R`W_{-1}\left(-\frac{0.2}{\left(x+2\right)^{2}}\right)`,
    "LambertW",
    (x) => [-1, -0.2 / (x + 2) ** 2],
    1e-4,
  ],
  [R`\theta_{3}\left(x,0.4\right)`, "JacobiTheta", (x) => [3, x, 0.4], 1e-4],
  [R`\operatorname{sn}\left(x,0.7\right)`, "sn", (x) => [x, 0.7], 1e-4],
  [R`\operatorname{dn}\left(x,0.3\right)`, "dn", (x) => [x, 0.3], 1e-4],
  [R`\operatorname{Ai}\left(2x\right)`, "Ai", (x) => [2 * x], 1e-4],
  [R`\operatorname{Ai}\left(4x\right)`, "Ai", (x) => [4 * x], 1e-4],
  [R`\operatorname{Bi}\left(3x\right)`, "Bi", (x) => [3 * x], 1e-4],
  [R`H_{4}\left(x\right)`, "HermiteH", (x) => [4, x], 1e-4],
  [R`L_{3}^{0.5}\left(x\right)`, "LaguerreL", (x) => [3, 0.5, x], 1e-4],
  [
    R`C_{3}^{\left(1.5\right)}\left(\frac{x}{3}\right)`,
    "GegenbauerC",
    (x) => [3, 1.5, x / 3],
    1e-4,
  ],
  [R`B_{5}\left(x\right)`, "BernoulliB", (x) => [5, x], 1e-4],
  [R`C_{x+5.3}`, "Catalan", (x) => [x + 5.3], 1e-4],
  [R`H_{x+3}`, "Harmonic", (x) => [x + 3], 1e-4],
  [R`L_{x+3}`, "Lucas", (x) => [x + 3], 1e-4],
  [R`F_{x+3}`, "Fib", (x) => [x + 3], 1e-4],
  [R`E_{2}\left(x+1.5\right)`, "ExpIntE", (x) => [2, x + 1.5], 1e-4],
  [
    R`\operatorname{Struve}_{0}\left(3x+4\right)`,
    "StruveH",
    (x) => [0, 3 * x + 4],
    1e-4,
  ],
  [
    R`\operatorname{Struve}_{0.5}\left(x+1.5\right)`,
    "StruveH",
    (x) => [0.5, x + 1.5],
    1e-4,
  ],
  [
    R`\operatorname{StruveL}_{1}\left(x+1.5\right)`,
    "StruveL",
    (x) => [1, x + 1.5],
    1e-4,
  ],
];

/**
 * Inputs from the 2026-11-24 review's sweep, against its 70-digit mpmath
 * references, held relatively: Beta(20,20) and erfc(5) are tiny, and an
 * absolute floor of 1e-5 passed them at 100% relative error.
 * [LaTeX, reference, relative tolerance].
 */
const REVIEW_CASES: [string, number, number][] = [
  [R`\operatorname{erfc}\left(5\right)`, 1.537459794428035e-12, 1e-4],
  [R`\operatorname{erfc}\left(2\right)`, 0.004677734981047266, 1e-4],
  [R`\operatorname{erfc}\left(1.2\right)`, 0.08968602177036462, 1e-4],
  [R`\operatorname{Beta}\left(20,20\right)`, 7.254444551924844e-13, 1e-4],
  [R`\psi\left(-1.5\right)`, 0.7031566406452432, 1e-4],
  [R`\operatorname{li}\left(0.9999\right)`, -8.63317470749144, 1e-4],
  [R`\operatorname{FresnelC}\left(1024\right)`, 0.4999999999056373, 1e-5],
  [R`\operatorname{FresnelS}\left(1024\right)`, 0.4996891505017737, 1e-5],
  [R`\operatorname{erfi}\left(9.5\right)`, 9.358770288532334e37, 1e-4],
  [R`\operatorname{BesselJ}\left(32,0\right)`, 0, 0],
  [R`\operatorname{BesselJ}\left(0,120\right)`, 0.07182341582915613, 1e-4],
  [R`E_{ML}\left(1,1,-30\right)`, 9.357622968840175e-14, 1e-4],
];

testWithPageAndOpts(
  "the special functions hold relatively where the review found them failing",
  { timeout: 120000 },
  async (driver) => {
    const mismatches: string[] = [];
    for (const [latex, reference, tolerance] of REVIEW_CASES) {
      const compiled = compileFieldComponentToGLSL(latex, env);
      if (!compiled.ok) {
        mismatches.push(`${latex}: refused, ${compiled.error}`);
        continue;
      }
      const gpu = await gpuValues(
        driver,
        compiled.glsl,
        compiled.helpers.map((h) => h.glsl).join("\n")
      );
      if (!Array.isArray(gpu)) {
        mismatches.push(`${latex}: GPU ${gpu.error}`);
        continue;
      }
      const [value] = gpu;
      const error =
        reference === 0
          ? Math.abs(value)
          : Math.abs(value - reference) / Math.abs(reference);
      if (!(error <= tolerance))
        mismatches.push(`${latex}: reference ${reference}, GPU ${value}`);
    }
    // A fractional order is no longer refused (2026-12-14): Schläfli's
    // integral draws it, here against J_{1/2}(x) = sqrt(2/(pi x)) sin x,
    // and undefined for x < 0.
    const half = compileFieldComponentToGLSL(
      R`\operatorname{BesselJ}\left(0.5,x\right)`,
      env
    );
    if (!half.ok) mismatches.push(`BesselJ(0.5, x): refused`);
    else {
      const gpu = await gpuValues(
        driver,
        half.glsl,
        half.helpers.map((h) => h.glsl).join("\n")
      );
      POINTS.forEach(([x], k) => {
        const exact =
          x > 0 ? Math.sqrt(2 / (Math.PI * x)) * Math.sin(x) : undefined;
        const value = Array.isArray(gpu) ? gpu[k] : NaN;
        const ok =
          exact === undefined
            ? !Number.isFinite(value)
            : Math.abs(value - exact) < 1e-5;
        if (!ok) mismatches.push(`BesselJ(0.5, ${x}): ${value}, not ${exact}`);
      });
    }
    expect(mismatches).toEqual([]);
  }
);

testWithPageAndOpts(
  "the field compiler draws the special functions Desmos lacks as special.ts computes them",
  { timeout: 240000 },
  async (driver) => {
    const mismatches: string[] = [];
    for (const [latex, symbol, args, tolerance] of SPECIAL_CASES) {
      const compiled = compileFieldComponentToGLSL(latex, env);
      if (!compiled.ok) {
        mismatches.push(`${latex}: refused, ${compiled.error}`);
        continue;
      }
      const gpu = await gpuValues(
        driver,
        compiled.glsl,
        compiled.helpers.map((h) => h.glsl).join("\n")
      );
      if (!Array.isArray(gpu)) {
        mismatches.push(`${latex}: GPU ${gpu.error}`);
        continue;
      }
      // A fluid's solid reads the same call through the strict compiler:
      // special.ts itself on the CPU, the same GLSL with a validity flag
      // on the GPU.
      const parsed = parseStrictExpression(latex, env);
      if (!parsed.ok) {
        mismatches.push(`${latex}: solid refused, ${parsed.error}`);
        continue;
      }
      const cpu = compileExpression(parsed.expr, parsed.program, {
        degreeMode: false,
      });
      const strict = await gpuValues(
        driver,
        "solid(p, ok)",
        emitExpressionGLSL(
          parsed.expr,
          parsed.program,
          { degreeMode: false },
          "solid"
        ),
        STRICT_GLSL_PRELUDE
      );
      if (!Array.isArray(strict)) {
        mismatches.push(`${latex}: solid GPU ${strict.error}`);
        continue;
      }
      const f = specialFunction(symbol)!;
      const close = (value: number, expected: number, tol: number) =>
        (Number.isNaN(expected) && Number.isNaN(value)) ||
        Math.abs(value - expected) <= tol * Math.max(1, Math.abs(expected));
      POINTS.forEach(([x, y], k) => {
        const expected = f.evaluate(...args(x, y));
        const at = `${latex} at (${x}, ${y}): special.ts ${expected}`;
        if (!close(gpu[k], expected, tolerance))
          mismatches.push(`${at}, GPU ${gpu[k]}`);
        if (!close(strict[k], expected, tolerance))
          mismatches.push(`${at}, solid GPU ${strict[k]}`);
        const onCpu = cpu({ x, y, time: 0, params: new Map() }, []);
        if (!close(onCpu, expected, 1e-12))
          mismatches.push(`${at}, solid CPU ${onCpu}`);
      });
    }
    expect(mismatches).toEqual([]);
  }
);
