/**
 * What things are made of (Rafael, 2026-12-21: materials should break, short
 * circuits, and carry heat, current and magnetism).
 *
 * The numbers are measured handbook values near 20 °C, rounded to what samples
 * of the material share: bulk strength and resistance depend on grain, purity
 * and working, and are not predicted from the atoms up. Everything made from
 * them below is a textbook formula.
 */
import { fillIn } from "./stuff";

export interface Material {
  name: string;
  kind: "metal" | "alloy" | "solid" | "liquid" | "gas";
  /** the shelf it stands on */
  grp?: string;
  /** kg/m³ */
  rho: number;
  /** Young's modulus, GPa, and Poisson's ratio */
  E: number;
  nu: number;
  /** yields, or is crushed, at this stress, MPa (none: it breaks first) */
  Y?: number;
  /** tensile strength of 1 cm³, MPa, and toughness, MPa√m: only if it shatters */
  st?: number;
  K?: number;
  /** the bounciest it gets, and its friction against itself */
  e0: number;
  mu: number;
  /** resistivity Ω·m at 20 °C and its change per kelvin */
  re: number;
  al: number;
  /** heat conductivity W/(m·K), specific heat J/(kg·K) */
  k: number;
  c: number;
  /** melts (or boils, softens, chars) at, K; heat it takes to melt, J/kg */
  Tm: number;
  Lf?: number;
  /** how much longer a kelvin makes it, 1/K; none where samples do not agree */
  ex?: number;
  /** relative permeability and the field it saturates at, T */
  mur?: number;
  Bs?: number;
  /** absolute Seebeck coefficient, µV/K */
  S?: number;
  /** volume susceptibility in 10⁻⁶: drawn to a magnet (+) or pushed away (−) */
  chi?: number;
  /** permanent magnets: the field left in them, T, and what undoes it, kA/m */
  Br?: number;
  Hc?: number;
  /** no longer a ferromagnet above this, K */
  Tc?: number;
  /** superconducts below, K, in fields up to `Bsc` T (near 0 K); `pins`: it holds the flux it had then */
  Tsc?: number;
  Bsc?: number;
  pins?: boolean;
  /** the current that the pinned flux can hold, A/m² */
  Jc?: number;
  /** freezes and boils at, K; viscosity, Pa·s */
  Tf?: number;
  Tb?: number;
  eta?: number;
  /** gases: g/mol, and c_p/c_v */
  Mw?: number;
  gam?: number;
  /** measured at this temperature, K, when not 293 */
  T?: number;
  tint: string;
}
type Row = [
  string,
  number, // rho
  number, // E
  number, // nu
  number, // Y
  number, // re, in 1e-8 Ω·m
  number, // al, in 1e-3 /K
  number, // k
  number, // c
  number, // Tm
  number, // Lf, in kJ/kg
  number | undefined, // S
  string,
  number?, // mur
  number?, // Bs
];
const metal = (
  kind: "metal" | "alloy",
  [name, rho, E, nu, Y, re, al, k, c, Tm, Lf, S, tint, mur, Bs]: Row
): Material => ({
  name,
  kind,
  rho,
  E,
  nu,
  Y,
  e0: 0.95,
  mu: 0.4,
  re: re * 1e-8,
  al: al * 1e-3,
  k,
  c,
  Tm,
  Lf: Lf * 1e3,
  S,
  tint,
  mur,
  Bs,
});
const M = (r: Row) => metal("metal", r);
const A = (r: Row) => metal("alloy", r);
// Y is what a dent needs: the yield strength of a metal, and a third of the
// indentation hardness of a rock (its crushing strength is far lower, but under
// a ball the rock around holds it together)
/* prettier-ignore */
export const MATERIALS: Record<string, Material> = {
  Al: M(["Aluminium", 2700, 70, 0.33, 95, 2.65, 4.3, 237, 897, 933, 397, -1.7, "#c9ced6"]),
  Cu: M(["Copper", 8960, 125, 0.34, 200, 1.68, 3.93, 401, 385, 1358, 205, 1.84, "#c77b4f"]),
  Ag: M(["Silver", 10490, 83, 0.37, 55, 1.59, 3.8, 429, 235, 1235, 105, 1.51, "#dcdfe4"]),
  Au: M(["Gold", 19300, 79, 0.42, 120, 2.21, 3.7, 318, 129, 1337, 63, 1.94, "#e0b94a"]),
  Fe: M(["Iron", 7874, 211, 0.29, 130, 9.7, 6, 80, 449, 1811, 247, 15, "#8f959e", 5000, 2.15]),
  Ni: M(["Nickel", 8908, 200, 0.31, 140, 7, 6, 91, 444, 1728, 297, -19.5, "#a9a99c", 600, 0.61]),
  Co: M(["Cobalt", 8900, 209, 0.31, 225, 6.2, 6, 100, 421, 1768, 263, -30.8, "#8d95a5", 250, 1.79]),
  Ti: M(["Titanium", 4506, 116, 0.32, 275, 42, 3.8, 21.9, 523, 1941, 295, undefined, "#a3a7ad"]),
  W: M(["Tungsten", 19250, 411, 0.28, 750, 5.3, 4.5, 173, 132, 3695, 192, undefined, "#7c8088"]),
  Pt: M(["Platinum", 21450, 168, 0.38, 125, 10.6, 3.92, 72, 133, 2041, 113, -5.3, "#d5d6d2"]),
  Pb: M(["Lead", 11340, 16, 0.44, 12, 20.8, 4.2, 35, 129, 600.6, 23, -1.05, "#6f7480"]),
  Sn: M(["Tin", 7265, 50, 0.36, 11, 11.5, 4.5, 67, 228, 505, 59, -1, "#c4c8cc"]),
  Zn: M(["Zinc", 7134, 108, 0.25, 100, 5.9, 4.2, 116, 388, 692.7, 112, 2.4, "#aeb6bf"]),
  Mg: M(["Magnesium", 1738, 45, 0.29, 90, 4.4, 4.1, 156, 1023, 923, 349, -1.5, "#c9cbc6"]),
  steel: A(["Carbon steel", 7850, 205, 0.29, 350, 14.3, 4, 50, 490, 1700, 247, undefined, "#7d8590", 100, 2]),
  hard: A(["Hard steel", 7810, 208, 0.3, 1900, 21.5, 3, 46, 475, 1690, 247, undefined, "#6d7683", 60, 1.9]),
  inox: A(["Stainless steel", 8000, 193, 0.29, 215, 72, 0.94, 16.2, 500, 1673, 260, undefined, "#a5adb6", 1.02]),
  sife: A(["Silicon steel", 7650, 200, 0.29, 300, 47, 1, 27, 460, 1750, 247, undefined, "#818891", 4000, 2]),
  brass: A(["Brass", 8530, 110, 0.35, 200, 6.2, 1.5, 120, 375, 1188, 170, undefined, "#d1ab4e"]),
  bronze: A(["Bronze", 8800, 110, 0.34, 150, 12, 1, 65, 380, 1223, 190, undefined, "#b5803f"]),
  nichrome: A(["Nichrome", 8400, 220, 0.3, 350, 110, 0.17, 11.3, 450, 1673, 300, undefined, "#9a9184"]),
  chromel: A(["Chromel", 8730, 186, 0.3, 250, 70.6, 0.32, 19, 448, 1693, 300, 21.5, "#aaa79e"]),
  constantan: A(["Constantan", 8900, 162, 0.33, 200, 49, 0.03, 20, 395, 1500, 230, -38.9, "#b9977c"]),
  glass: { name: "Glass", kind: "solid", rho: 2500, E: 70, nu: 0.22, st: 50, K: 0.75, e0: 0.95, mu: 0.5, re: 1e11, al: 0, k: 1, c: 840, Tm: 1000, tint: "#a9d3dc" },
  alumina: { name: "Ceramic (alumina)", kind: "solid", rho: 3900, E: 370, nu: 0.22, st: 300, K: 4, e0: 0.95, mu: 0.5, re: 1e12, al: 0, k: 30, c: 880, Tm: 2345, Lf: 1.07e6, tint: "#f0ede4" },
  ferrite: { name: "Ferrite", kind: "solid", rho: 4800, E: 124, nu: 0.28, st: 40, K: 1, e0: 0.9, mu: 0.4, re: 5, al: 0, k: 4, c: 750, Tm: 1600, mur: 2000, Bs: 0.45, tint: "#4a4c52" },
  graphite: { name: "Graphite", kind: "solid", rho: 1800, E: 11, nu: 0.2, st: 28, K: 1, Y: 70, e0: 0.7, mu: 0.15, re: 1e-5, al: -5e-4, k: 120, c: 710, Tm: 3900, tint: "#3c3f45" },
  granite: { name: "Granite", kind: "solid", rho: 2650, E: 55, nu: 0.25, st: 12, K: 1.5, Y: 2000, e0: 0.85, mu: 0.6, re: 1e6, al: 0, k: 2.8, c: 790, Tm: 1500, tint: "#a79c98" },
  concrete: { name: "Concrete", kind: "solid", rho: 2400, E: 30, nu: 0.2, st: 4, K: 1, Y: 200, e0: 0.8, mu: 0.6, re: 100, al: 0, k: 1.5, c: 880, Tm: 1450, tint: "#b8b6b0" },
  ice: { name: "Ice", kind: "solid", rho: 917, E: 9.3, nu: 0.33, st: 1.5, K: 0.11, Y: 10, e0: 0.8, mu: 0.05, re: 1e7, al: 0, k: 2.2, c: 2050, Tm: 273.15, Lf: 3.34e5, tint: "#cfe6f5" },
  oak: { name: "Oak", kind: "solid", rho: 700, E: 11, nu: 0.35, Y: 50, e0: 0.6, mu: 0.5, re: 1e14, al: 0, k: 0.17, c: 2000, Tm: 570, tint: "#b98d5a" },
  rubber: { name: "Rubber", kind: "solid", rho: 930, E: 0.003, nu: 0.499, e0: 0.83, mu: 1, re: 1e13, al: 0, k: 0.14, c: 1900, Tm: 470, tint: "#50484a" },
  poly: { name: "Polyethylene", kind: "solid", rho: 950, E: 1, nu: 0.42, Y: 26, e0: 0.75, mu: 0.25, re: 1e15, al: 0, k: 0.48, c: 1900, Tm: 403, Lf: 1.9e5, tint: "#e6e9ec" },
  pure: { name: "Pure water", kind: "liquid", rho: 998, E: 2.2, nu: 0.5, e0: 0, mu: 0, re: 1.82e5, al: 0, k: 0.6, c: 4184, Tm: 373.15, Lf: 2.256e6, tint: "#a7cdeb" },
  tap: { name: "Tap water", kind: "liquid", rho: 998, E: 2.2, nu: 0.5, e0: 0, mu: 0, re: 20, al: 0, k: 0.6, c: 4184, Tm: 373.15, Lf: 2.256e6, tint: "#8fbfe4" },
  sea: { name: "Sea water", kind: "liquid", rho: 1025, E: 2.3, nu: 0.5, e0: 0, mu: 0, re: 0.21, al: 0, k: 0.6, c: 3990, Tm: 374, Lf: 2.256e6, tint: "#6fb0c4" },
  oil: { name: "Transformer oil", kind: "liquid", rho: 870, E: 1.6, nu: 0.5, e0: 0, mu: 0, re: 1e11, al: 0, k: 0.12, c: 1900, Tm: 570, Lf: 2.5e5, tint: "#e3cd7c" },
  Hg: { name: "Mercury", kind: "liquid", rho: 13534, E: 25, nu: 0.5, e0: 0, mu: 0, re: 9.6e-7, al: 9e-4, k: 8.3, c: 140, Tm: 629.9, Lf: 2.95e5, tint: "#b9bfc6" },
};
fillIn(MATERIALS);
export const need = (id: string): Material => {
  const m = MATERIALS[id];
  if (!m) throw new Error(`no material called ${id}`);
  return m;
};

// ------------------------------------------------------------------- impact
/** 1/E* = (1 − ν₁²)/E₁ + (1 − ν₂²)/E₂, in pascals */
export const contactModulus = (a: Material, b: Material) =>
  1e9 / ((1 - a.nu ** 2) / a.E + (1 - b.nu ** 2) / b.E);

/** Hertz's impact: greatest squeeze δ and force F, and how long it lasts */
export function hertz(m: number, R: number, Es: number, v: number) {
  const k = (4 / 3) * Es * Math.sqrt(R);
  const U = 0.5 * m * v * v;
  const depth = ((5 * U) / (2 * k)) ** 0.4;
  return { k, depth, F: k * depth ** 1.5, time: v ? (2.94 * depth) / v : 0 };
}
/** ½ m V_Y² = 53 R³Y⁵/E*⁴: slower hits leave no dent (Johnson) */
export const yieldSpeed = (m: number, R: number, Es: number, Y: number) =>
  Math.sqrt((106 * R ** 3 * (Y * 1e6) ** 5) / (Es ** 4 * m));
/** the share of its speed a denting hit keeps (Thornton) */
export function restitution(
  a: Material,
  b: Material,
  m: number,
  R: number,
  v: number
): number {
  const top = Math.min(a.e0, b.e0);
  const Y = Math.min(a.Y ?? Infinity, b.Y ?? Infinity);
  if (!Number.isFinite(Y) || !(v > 0)) return top;
  const r = yieldSpeed(m, R, contactModulus(a, b), Y) / v;
  if (r >= 1) return top;
  return (
    top *
    Math.sqrt((6 * Math.sqrt(3)) / 5) *
    Math.sqrt(1 - (r * r) / 6) *
    (r / (r + 2 * Math.sqrt(1.2 - (r * r) / 5))) ** 0.25
  );
}
/** friction of a pair: the slippery one matters most */
export const friction = (a: Material, b: Material) => Math.sqrt(a.mu * b.mu);

/** Weibull: a bigger piece holds a worse flaw, σ = σ₁(V₁/V)^{1/10} */
export const strength = (a: Material, d: number) =>
  a.st ? a.st * 1e6 * (1e-6 / ((Math.PI / 6) * d ** 3)) ** 0.1 : Infinity;
/**
 * The speed that breaks a ball of diameter d. Squeezed by F between two
 * points it is torn from inside by σ = 2.8F/(πd²) (Hiramatsu and Oka).
 */
export function breakSpeed(
  a: Material,
  b: Material,
  d: number,
  m: number,
  R: number
): number {
  if (!a.st) return Infinity;
  const { k } = hertz(m, R, contactModulus(a, b), 1);
  const F = (strength(a, d) * Math.PI * d * d) / 2.8;
  const U = ((2 * k) / 5) * (F / k) ** (5 / 3);
  return Math.sqrt((2 * U) / m);
}
/** energy to open a square metre of crack: G = K²(1 − ν²)/E */
export const crackEnergy = (a: Material) =>
  (((a.K ?? 0) * 1e6) ** 2 * (1 - a.nu ** 2)) / (a.E * 1e9);
/** Grady: pieces of size (√20 K/(ρ c ε̇))^{2/3}, with ε̇ = v/d */
export function pieceSize(a: Material, d: number, v: number): number {
  const c = Math.sqrt((a.E * 1e9) / a.rho);
  const s =
    ((Math.sqrt(20) * (a.K ?? 1) * 1e6) / ((a.rho * c * v) / d)) ** (2 / 3);
  return Math.min(d / 1.6, s);
}
/** crack area when a ball of diameter d falls into pieces of size s */
export const crackArea = (d: number, s: number) =>
  3 * (Math.PI / 6) * d ** 3 * Math.max(0, 1 / s - 1 / d);
/** a ball of gas is a balloon: 13 µm of rubber around it, kg/m² */
const SKIN = 930 * 13e-6;
export const ballMass = (a: Material, R: number) =>
  a.rho * (4 / 3) * Math.PI * R ** 3 +
  (a.kind === "gas" ? 4 * Math.PI * R * R * SKIN : 0);
export function ballRadius(a: Material, m: number) {
  let R = ((3 * m) / (4 * Math.PI * a.rho)) ** (1 / 3);
  if (a.kind === "gas")
    for (let i = 0; i < 60; i++)
      R -=
        (ballMass(a, R) - m) /
        (4 * Math.PI * R * R * a.rho + 8 * Math.PI * R * SKIN);
  return R;
}
/** what touches others: of a balloon, its rubber */
const outside = (id: string) =>
  need(id).kind === "gas" ? need("rubber") : need(id);

/** how two parts made of `a` and `b` meet: [bounce at speed v, friction] */
export const meeting = (a: string, b: string, m: number, R: number) => ({
  e: (v: number) => restitution(outside(a), outside(b), m, R, v),
  mu: friction(outside(a), outside(b)),
});

// --------------------------------------------------------- current and field
/** as a vapour: kg/mol, heat capacity J/(kg·K), and how fast it spreads through air, m²/s */
const WATER = [0.018015, 1900, 2.5e-5];
const VAPOUR: Record<string, number[]> = {
  pure: WATER,
  tap: WATER,
  sea: WATER,
  ethanol: [0.04607, 1600, 1.2e-5],
  methanol: [0.03204, 1400, 1.6e-5],
  acetone: [0.05808, 1300, 1.1e-5],
  benzene: [0.07811, 1050, 9e-6],
  hexane: [0.08618, 1660, 8e-6],
  ccl4: [0.1538, 540, 8e-6],
  bromine: [0.1598, 225, 1e-5],
};
/**
 * A liquid's open surface in dry air of pressure P (Pa) that takes h W/(m²·K) from it: the vapour
 * pressure (Clausius–Clapeyron, its heat growing as it is colder by Kirchhoff's law), the heat it
 * takes to leave (J/kg) and what leaves (kg/(m²·s)). Vapour is carried off the way heat is
 * (Chilton and Colburn 1934), with Stefan's logarithm for the wind it makes itself.
 */
export function evaporation(id: string, T: number, P: number, h: number) {
  const V = VAPOUR[id];
  if (!V || !(P > 0) || !(T > 0)) return undefined;
  const a = MATERIALS[id];
  const [M, cv, D] = V;
  const dc = a.c - cv;
  const A = a.Lf! + dc * a.Tm;
  const p =
    101325 *
    Math.exp(
      (-M / 8.314463) * (A * (1 / T - 1 / a.Tm) + dc * Math.log(T / a.Tm))
    );
  const share = Math.min(0.99, p / P);
  return {
    p,
    L: A - dc * T,
    rate: ((M * h) / (29.1 * (2.14e-5 / D) ** (2 / 3))) * -Math.log(1 - share),
  };
}
/**
 * Boils where its vapour presses as hard as the air on it, K, and takes this much heat, J/kg.
 * Never below its freezing point; as its table says where the vapour is not known.
 */
export function boiling(id: string, P: number): [number, number] {
  const a = MATERIALS[id];
  const ice = a.Tf ?? 273.15;
  if (!VAPOUR[id]) return [a.Tm, a.Lf ?? Infinity];
  let [lo, hi] = [ice, Math.max(1.6 * a.Tm, ice)];
  for (let i = 0; i < 50; i++) {
    const T = (lo + hi) / 2;
    if (evaporation(id, T, 1, 0)!.p < P) lo = T;
    else hi = T;
  }
  return [lo, evaporation(id, lo, 1, 0)!.L];
}
/** resistivity at temperature T (K) */
export const resistivity = (a: Material, T: number) =>
  a.re * Math.max(0.05, 1 + a.al * (T - 293.15));
/**
 * Two strips of the same thickness, stuck together and held at one end: how far the other end moves
 * sideways for each kelvin (Timoshenko 1925). κ = 6 Δα ΔT (1 + m)² / (h [3(1 + m)² + (1 + mn)(m² +
 * 1/(mn))]) with m = 1 here and n the ratio of their stiffnesses; the tip goes κL²/2 towards the
 * one that grows less.
 */
export function bimetal(a: Material, b: Material, L: number, h: number) {
  const n = a.E / b.E;
  const bend = 24 / (h * (12 + (1 + n) * (1 + 1 / n)));
  return (((a.ex ?? 0) - (b.ex ?? 0)) * bend * L * L) / 2;
}
/**
 * Light going past a black hole, in the plane it travels in; lengths in Schwarzschild radii. It comes
 * from far off, aimed to miss the middle by b. With u = r_s/r: u″ = −u + 3u²/2 (Schwarzschild), from
 * u = 0 and u′ = 1/b. Gives the way it takes, [x, y] with the light coming from −x, and the angle it
 * is turned by, or null if it falls in.
 */
export function lightPast(b: number, step = 0.01) {
  const side = Math.sign(b) || 1;
  const way: [number, number][] = [];
  const bend = (u: number) => 1.5 * u * u - u;
  let u = 0;
  let v = 1 / Math.max(Math.abs(b), 1e-9);
  let turn: number | null = null;
  for (let k = 0; k * step < 60; k++) {
    const h = step;
    const [a1, b1] = [v, bend(u)];
    const [a2, b2] = [v + (h / 2) * b1, bend(u + (h / 2) * a1)];
    const [a3, b3] = [v + (h / 2) * b2, bend(u + (h / 2) * a2)];
    const [a4, b4] = [v + h * b3, bend(u + h * a3)];
    const w = u + (h / 6) * (a1 + 2 * a2 + 2 * a3 + a4);
    const f = (k + 1) * h;
    if (w <= 0) {
      // out again: where u is 0, by the slope
      turn = k * h - u / v - Math.PI;
      break;
    }
    if (w >= 1) {
      const at = k * h + (h * (1 - u)) / (w - u);
      way.push([-Math.cos(at), side * Math.sin(at)]);
      break;
    }
    u = w;
    v += (h / 6) * (b1 + 2 * b2 + 2 * b3 + b4);
    way.push([-Math.cos(f) / u, (side * Math.sin(f)) / u]);
  }
  return { way, turn };
}
/** how far a rod of length l and width d weakens its own magnetisation */
export function demagnetising(l: number, d: number): number {
  const x = l / d;
  if (Math.abs(x - 1) < 1e-3) return 1 / 3;
  if (x > 1) {
    const s = Math.sqrt(x * x - 1);
    return ((x / s) * Math.log(x + s) - 1) / (x * x - 1);
  }
  const s = Math.sqrt(1 - x * x);
  return (1 / (s * s)) * (1 - (x / s) * Math.acos(x));
}
/** a coil from its shape: N turns on a rod of length l and width d, wire w wide */
export function windCoil(
  N: number,
  l: number,
  d: number,
  w: number,
  wire: Material,
  core: Material | null
) {
  const mur = core?.mur ?? 1;
  const mu = mur / (1 + demagnetising(l, d) * (mur - 1));
  const area = (Math.PI * d * d) / 4;
  const L = (4e-7 * Math.PI * N * N * area * mu) / (l + 0.45 * d);
  return {
    mu,
    L,
    r: (wire.re * N * Math.PI * d) / ((Math.PI * w * w) / 4),
    /** field in the middle for each ampere */
    B1: (4e-7 * Math.PI * N * mu) / (l + 0.45 * d),
  };
}

/**
 * A liquid between bare wires. Its current obeys ∇·(σ∇φ) = 0 with no flow
 * through the walls or the surface, solved on a grid of step h; a wire of
 * radius a is much thinner than a cell, which adds ln(0.208 h/a)/2π to its
 * resistance (Peaceman). Returns, in units of ρ/depth, the conductance between
 * every pair of wires and the field each wire makes.
 */
export function bath(
  nx: number,
  ny: number,
  h: number,
  pins: [number, number][],
  a: number
): { g: number[][]; maps: Float64Array[] } {
  const n = pins.length;
  const size = nx * ny;
  const at = pins.map(([i, j]) => j * nx + i);
  const maps: Float64Array[] = [];
  const apply = (x: Float64Array, y: Float64Array) => {
    for (let j = 0; j < ny; j++)
      for (let i = 0; i < nx; i++) {
        const p = j * nx + i;
        // links along an edge are half as wide
        const wx = j === 0 || j === ny - 1 ? 0.5 : 1;
        const wy = i === 0 || i === nx - 1 ? 0.5 : 1;
        let s = 0;
        if (i > 0) s += wx * (x[p] - x[p - 1]);
        if (i < nx - 1) s += wx * (x[p] - x[p + 1]);
        if (j > 0) s += wy * (x[p] - x[p - nx]);
        if (j < ny - 1) s += wy * (x[p] - x[p + nx]);
        y[p] = s;
      }
  };
  // current in at wire k, out at wire 0
  for (let k = 1; k < n; k++) {
    const x = new Float64Array(size);
    const r = new Float64Array(size);
    const y = new Float64Array(size);
    r[at[k]] += 1;
    r[at[0]] -= 1;
    const p = r.slice();
    let rr = 2;
    for (let it = 0; it < 6 * (nx + ny) && rr > 1e-16; it++) {
      apply(p, y);
      let py = 0;
      for (let i = 0; i < size; i++) py += p[i] * y[i];
      if (!(py > 0)) break;
      const al = rr / py;
      let next = 0;
      for (let i = 0; i < size; i++) {
        x[i] += al * p[i];
        r[i] -= al * y[i];
        next += r[i] * r[i];
      }
      const be = next / rr;
      rr = next;
      for (let i = 0; i < size; i++) p[i] = r[i] + be * p[i];
    }
    maps.push(x);
  }
  const well = Math.log((0.2079 * h) / a) / (2 * Math.PI);
  const m = n - 1;
  const Z = Array.from({ length: m }, (_, i) =>
    Array.from(
      { length: m },
      (_, j) =>
        maps[i][at[j + 1]] - maps[i][at[0]] + well + (i === j ? well : 0)
    )
  );
  // G = Z⁻¹ by Gauss and Jordan
  const G = Z.map((row, i) => [...row, ...row.map((_, j) => +(i === j))]);
  for (let c = 0; c < m; c++) {
    let b = c;
    for (let i = c; i < m; i++)
      if (Math.abs(G[i][c]) > Math.abs(G[b][c])) b = i;
    [G[c], G[b]] = [G[b], G[c]];
    const d = G[c][c];
    for (let j = 0; j < 2 * m; j++) G[c][j] /= d;
    for (let i = 0; i < m; i++)
      if (i !== c && G[i][c]) {
        const f = G[i][c];
        for (let j = 0; j < 2 * m; j++) G[i][j] -= f * G[c][j];
      }
  }
  const g = Array.from({ length: n }, () => new Array(n).fill(0));
  for (let i = 0; i < m; i++) {
    let sum = 0;
    for (let j = 0; j < m; j++) {
      const v = G[i][j + m];
      sum += v;
      if (i !== j) g[i + 1][j + 1] = Math.max(0, -v);
    }
    g[i + 1][0] = g[0][i + 1] = Math.max(0, sum);
  }
  return { g, maps };
}

export * from "./stuff";
