/**
 * ₚF_q as Desmos definitions, the same two methods as hypergeometric.ts so
 * a graph and the panel agree:
 *
 * - the series, each term through logarithms of |Γ| and a sign count, so
 *   neither zᵏ nor the Pochhammer symbols overflow, used while its largest
 *   term is under 10⁶ times the sum;
 * - beyond, for negative z, DLMF 16.11's algebraic part H (each series
 *   stopped at its smallest term) and its exponential part E, with the
 *   coefficients cₖ of 16.11.4–5 found by recursion, and the convergent
 *   form for p = q + 1 below z = −1.
 *
 * Every helper takes the parameters as two lists, so one set of
 * definitions serves every p and q; `hyp_{pq}` only gathers them.
 */

const L = (s: string) => `\\left(${s}\\right)`;
const total = (s: string) => `\\operatorname{total}${L(s)}`;
const len = (s: string) => `\\operatorname{length}${L(s)}`;
const abs = (s: string) => `\\left|${s}\\right|`;
const list = (s: string) => `\\left[${s}\\right]`;

/** How many series terms Desmos sums: 1F1 at z = 700 needs about 900. */
export const DESMOS_SERIES_TERMS = 1000;
/** Terms of each H series before the smallest is picked. */
const H_TERMS = 40;
/** Terms of H when it converges (p = q + 1, |z| > 1); p of them under
 * Desmos's 10,000 list items. */
const H_CONVERGENT_TERMS = 2000;
/** Terms of E. */
const E_TERMS = 12;

// Parameter names nobody's graph is likely to use.
const A = "a_{hy}";
const B = "b_{hy}";
const Z = "z_{hy}";
const X = "x_{hy}";
const K = "k_{hy}";
const M = "m_{hy}";
const J = "j_{hy}";
const I = "i_{hy}";
const V = "v_{hy}";
const R = "r_{hy}";
const N = "n_{hy}";

const kappa = L(`${len(B)}-${len(A)}+1`);
const nu = L(`${total(A)}-${total(B)}+\\frac{${len(B)}-${len(A)}}{2}`);

/** The shared helpers, in dependency order. */
export function hypergeometricHelpers(): string[] {
  const s = `s_{hyp}${L(X)}=\\left\\{${X}<100:\\ln${L(abs(`${L(`${X}-1`)}!`))},${L(`${X}-\\frac{1}{2}`)}\\ln${L(X)}-${X}+0.9189385332046728+\\frac{1}{12${X}}-\\frac{1}{360${X}^{3}}+\\frac{1}{1260${X}^{5}}\\right\\}`;
  // ln|Γ(x)| on the whole line, by reflection below ½.
  const l = `l_{hyp}${L(X)}=\\left\\{${X}<\\frac{1}{2}:\\ln${L(`\\frac{\\pi}{${abs(`\\sin${L(`\\pi ${X}`)}`)}}`)}-s_{hyp}${L(`1-${X}`)},s_{hyp}${L(X)}\\right\\}`;
  // 1 where Γ(x) is negative, else 0.
  const n = `n_{hyp}${L(X)}=\\left\\{${X}>0:0,\\operatorname{mod}${L(`\\operatorname{ceil}${L(`-${X}`)},2`)}\\right\\}`;
  // The product of a list, sign and all, 1 for the empty list.
  const P = `P_{hyp}${L(V)}=\\left\\{${total(`\\left\\{${V}=0:1,0\\right\\}`)}>0:0,${L("-1")}^{${total(`\\left\\{${V}<0:1,0\\right\\}`)}}e^{${total(`\\ln${L(abs(V))}`)}}\\right\\}`;
  // Γ(a₁)…Γ(a_p)/Γ(b₁)…Γ(b_q).
  const G = `G_{hyp}${L(`${A},${B}`)}=${L("-1")}^{${total(`n_{hyp}${L(A)}`)}+${total(`n_{hyp}${L(B)}`)}}e^{${total(`l_{hyp}${L(A)}`)}-${total(`l_{hyp}${L(B)}`)}}`;
  // Everything below that depends on the parameters alone (the Γ values
  // of every term) is a list of its own, without z in it: Desmos then
  // works it out once per curve, and each point is a few list operations.
  // Per term, a ₁F₂ curve took 27 s to draw (measured 2026-12-14).
  const sumOver = (f: (v: string) => string) =>
    `${total(f(`${A}+${K}`))}-${total(f(A))}-${total(f(`${B}+${K}`))}+${total(f(B))}`;
  // ln|coefficient of zᵏ| and its sign, k = 0…N.
  const Y = `Y_{hyp}${L(`${A},${B}`)}=${list(`${sumOver((v) => `l_{hyp}${L(v)}`)}-s_{hyp}${L(`${K}+1`)}\\operatorname{for}${K}=${list(`0...${DESMOS_SERIES_TERMS}`)}`)}`;
  const y = `y_{hyp}${L(`${A},${B}`)}=${list(`${L("-1")}^{${sumOver((v) => `n_{hyp}${L(v)}`)}}\\operatorname{for}${K}=${list(`0...${DESMOS_SERIES_TERMS}`)}`)}`;
  // The first N + 1 terms; F asks for as many as its z needs.
  const n1 = list(`1...${N}+1`);
  const ks = list(`0...${N}`);
  const series = `T_{hyp}${L(`${A},${B},${Z},${N}`)}=y_{hyp}${L(`${A},${B}`)}${n1}${L("-1")}^{${ks}\\left\\{${Z}<0:1,0\\right\\}}e^{Y_{hyp}${L(`${A},${B}`)}${n1}+${ks}\\ln${L(abs(Z))}}`;
  // H's m-th series at x > 0 (DLMF 16.11.2): the k-th coefficient's
  // ln|·| and sign count, all m one after another, KH terms each.
  const others = `${A}${list(`\\left\\{${list(`1...${len(A)}`)}=${M}:0,1\\right\\}=1`)}`;
  const am = `${A}${list(M)}`;
  const u = `u_{hyp}${L(`${A},${B},${M},${K}`)}=l_{hyp}${L(`${am}+${K}`)}-s_{hyp}${L(`${K}+1`)}+${total(`l_{hyp}${L(`${others}-${am}-${K}`)}`)}-${total(`l_{hyp}${L(`${B}-${am}-${K}`)}`)}`;
  const o = `o_{hyp}${L(`${A},${B},${M},${K}`)}=${K}+n_{hyp}${L(`${am}+${K}`)}+${total(`n_{hyp}${L(`${others}-${am}-${K}`)}`)}+${total(`n_{hyp}${L(`${B}-${am}-${K}`)}`)}`;
  const KH = `\\left\\{${len(A)}=${len(B)}+1:${H_CONVERGENT_TERMS},${H_TERMS}\\right\\}`;
  const mk = `\\operatorname{floor}${L(`\\frac{${I}}{${KH}}`)}+1,\\operatorname{mod}${L(`${I},${KH}`)}`;
  const every = `\\operatorname{for}${I}=${list(`0...${len(A)}${KH}-1`)}`;
  const h = `h_{hyp}${L(`${A},${B}`)}=${list(`u_{hyp}${L(`${A},${B},${mk}`)}${every}`)}`;
  const g = `g_{hyp}${L(`${A},${B}`)}=${list(`${L("-1")}^{o_{hyp}${L(`${A},${B},${mk}`)}}${every}`)}`;
  // The m-th series' terms at x.
  const slice = list(`${L(`${M}-1`)}${KH}+1...${M}${KH}`);
  const r = `r_{hyp}${L(`${A},${B},${X},${M}`)}=g_{hyp}${L(`${A},${B}`)}${slice}e^{h_{hyp}${L(`${A},${B}`)}${slice}-${L(`${am}+${list(`0...${KH}-1`)}`)}\\ln${L(X)}}`;
  // A divergent series summed to its smallest term.
  const idx = list(`0...${len(V)}-1`);
  const q = `q_{hyp}${L(V)}=${total(`${V}${list(`${idx}\\le ${idx}${list(`${abs(V)}=\\min${L(abs(V))}`)}${list("1")}`)}`)}`;
  const H = `H_{hyp}${L(`${A},${B},${X}`)}=\\left\\{${len(A)}=0:0,${total(list(`q_{hyp}${L(`r_{hyp}${L(`${A},${B},${X},${M}`)}`)}\\operatorname{for}${M}=${list(`1...${len(A)}`)}`))}\\right\\}`;
  const Hc = `C_{hyp}${L(`${A},${B},${X}`)}=\\left\\{${len(A)}=0:0,${total(list(`${total(`r_{hyp}${L(`${A},${B},${X},${M}`)}`)}\\operatorname{for}${M}=${list(`1...${len(A)}`)}`))}\\right\\}`;
  // e_{k,m} of DLMF 16.11.5, b_{q+1} = 1.
  const bb = `\\operatorname{join}${L(`${B},1`)}`;
  const bj = `${bb}${list(J)}`;
  const poch = (x: string, count: string) =>
    // Bracketed: Desmos's ∏ runs on over whatever follows it.
    L(`\\prod_{${I}=0}^{${count}-1}${L(`${x}+${I}`)}`);
  const e = `e_{hyp}${L(`${A},${B},${K},${M}`)}=${total(list(`${poch(`1-${nu}-${kappa}${bj}+${M}`, `${kappa}+${K}-${M}`)}\\frac{P_{hyp}${L(`${A}-${bj}`)}}{P_{hyp}${L(`${bb}${list(`\\left\\{${list(`1...${len(bb)}`)}=${J}:0,1\\right\\}=1`)}-${bj}`)}}\\operatorname{for}${J}=${list(`1...${len(bb)}`)}`))}`;
  // c₀…cₖ as a list, one step at a time. It depends on the parameters
  // only, so Desmos works it out once per curve; anything of z's in it (a
  // gate, say) and it is rebuilt at every point, 1 s each (measured
  // 2026-12-14).
  const c = `D_{hyp}${L(`${A},${B},${V},${K}`)}=\\operatorname{join}${L(`${V},-\\frac{${total(`${V}\\cdot${list(`e_{hyp}${L(`${A},${B},${K},${M}`)}\\operatorname{for}${M}=${list(`0...${K}-1`)}`)}`)}}{${K}${kappa}^{${kappa}}}`)}`;
  let chain = list("1");
  for (let k = 1; k < E_TERMS; k += 1)
    chain = `D_{hyp}${L(`${A},${B},${chain},${k}`)}`;
  // 2·Re E_{p,q}(x e^{−iπ}), R = κx^{1/κ}, θ = −π/κ, summed to the smallest term.
  const theta = `\\frac{-\\pi}{${kappa}}`;
  const Rx = `${kappa}${X}^{\\frac{1}{${kappa}}}`;
  const w = `w_{hyp}${L(`${A},${B},${R},${V}`)}=${total(`${V}${list(`${idx}\\le ${idx}${list(`${abs(`${V}${R}^{-${idx}}`)}=\\min${L(abs(`${V}${R}^{-${idx}}`))}`)}${list("1")}`)}${R}^{${nu}-${idx}}\\cos${L(`${R}\\sin${L(theta)}+${L(`${nu}-${idx}`)}${theta}`)}`)}`;
  const E = `E_{hyp}${L(`${A},${B},${X}`)}=2${L("2\\pi")}^{\\frac{${len(A)}-${len(B)}}{2}}${kappa}^{-${nu}-\\frac{1}{2}}e^{${Rx}\\cos${L(theta)}}w_{hyp}${L(`${A},${B},${Rx},${chain}`)}`;
  // The series where it holds, else the expansion (z < 0).
  // Where the series is sure to lose more than e³⁰ to cancellation (its
  // biggest term grows like e^{κ|z|^{1/κ}}, the answer like the
  // oscillation's e^{κ|z|^{1/κ}cos(π/κ)}), it is not summed at all: summing
  // 1000 terms only to throw them away kept a curve from drawing.
  const hopeless = `${kappa}\\max${L(`0,-${Z}`)}^{\\frac{1}{${kappa}}}\\left\\{${kappa}=1:1,1-\\cos${L(`\\frac{\\pi}{${kappa}}`)}\\right\\}>30`;
  const far = `\\left\\{${hopeless}:1,${Z}<0:\\left\\{\\max${L(abs(V))}<10^{6}${abs(total(V))}:0,1\\right\\},0\\right\\}`;
  const S = `S_{hyp}${L(`${A},${B},${Z},${V}`)}=\\left\\{${len(A)}=${len(B)}+1:\\left\\{${abs(Z)}<1:${total(V)},${Z}<-1:\\frac{C_{hyp}${L(`${A},${B},-${Z}`)}}{G_{hyp}${L(`${A},${B}`)}}\\right\\},${far}=0:${total(V)},\\frac{H_{hyp}${L(`${A},${B},-${Z}`)}+\\left\\{${len(A)}<${len(B)}:E_{hyp}${L(`${A},${B},-${Z}`)},0\\right\\}}{G_{hyp}${L(`${A},${B}`)}}\\right\\}`;
  const terms = `\\left\\{${len(A)}=${len(B)}+1:\\left\\{${abs(Z)}<1:${DESMOS_SERIES_TERMS},0\\right\\},${hopeless}:0,\\min${L(`${DESMOS_SERIES_TERMS},\\operatorname{ceil}${L(`4${abs(Z)}^{\\frac{1}{${kappa}}}`)}+40`)}\\right\\}`;
  const F = `F_{hyp}${L(`${A},${B},${Z}`)}=\\left\\{${Z}=0:1,${len(A)}>${len(B)}+1:0/0,S_{hyp}${L(`${A},${B},${Z},T_{hyp}${L(`${A},${B},${Z},${terms}`)}`)}\\right\\}`;
  return [
    s,
    l,
    n,
    P,
    G,
    Y,
    y,
    series,
    u,
    o,
    h,
    g,
    r,
    q,
    H,
    Hc,
    e,
    c,
    w,
    E,
    S,
    F,
  ];
}

/** `hyp_{pq}(a…, b…, z)` gathering its arguments into the helpers' lists. */
export function hypergeometricWrapper(p: number, q: number): string {
  const as = Array.from({ length: p }, (_, i) => `a_{${i + 1}}`);
  const bs = Array.from({ length: q }, (_, i) => `b_{${i + 1}}`);
  const params = [...as, ...bs, "z"].join(",");
  return `\\operatorname{hyp}_{${p}${q}}${L(params)}=F_{hyp}${L(`${list(as.join(","))},${list(bs.join(","))},z`)}`;
}
