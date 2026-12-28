/**
 * The long list of materials (Rafael, 2026-12-22: 100+, each with its correct
 * values). matter.ts holds the short first list and the formulas; this adds the
 * rest and, for all of them, what group they are in, how magnetic they are, when
 * they melt and boil, and where their atoms sit.
 *
 * Measured handbook values near 20 °C and 1 atm. Strength, hardness and the like
 * differ from sample to sample by tens of per cent. stuff.test.mjs checks the
 * table against laws that tie its columns together: density from the crystal's
 * cell, density of a gas from its molecule, heat capacity (Dulong and Petit),
 * and heat against electric conduction (Wiedemann and Franz).
 */
import type { Material } from "./matter";

const base = { e0: 0.9, mu: 0.4, al: 0 };
type R = (string | number | undefined)[];
type More = Partial<Material>;

/** name, ρ, E, ν, yield MPa, 10⁻⁸ Ω·m, 10⁻³/K, k, c, melts K, kJ/kg, colour */
const metal = (kind: "metal" | "alloy", r: R, more: More = {}): Material => {
  const [name, rho, E, nu, Y, re, al, k, c, Tm, Lf, tint] = r as any[];
  return {
    ...base,
    name,
    kind,
    rho,
    E,
    nu,
    Y,
    re: re * 1e-8,
    al: al * 1e-3,
    k,
    c,
    Tm,
    Lf: Lf * 1e3,
    tint,
    e0: 0.95,
    ...more,
  };
};
/** name, ρ, E, ν, tensile MPa of 1 cm³, K MPa√m, Ω·m, k, c, melts or softens K, colour */
const brittle = (r: R, more: More = {}): Material => {
  const [name, rho, E, nu, st, K, re, k, c, Tm, tint] = r as any[];
  return {
    ...base,
    name,
    kind: "solid",
    rho,
    E,
    nu,
    st,
    K,
    re,
    k,
    c,
    Tm,
    tint,
    ...more,
  };
};
/** name, ρ, E, ν, yield MPa, Ω·m, k, c, melts, softens or chars K, colour */
const tough = (r: R, more: More = {}): Material => {
  const [name, rho, E, nu, Y, re, k, c, Tm, tint] = r as any[];
  return {
    ...base,
    e0: 0.7,
    name,
    kind: "solid",
    rho,
    E,
    nu,
    Y,
    re,
    k,
    c,
    Tm,
    tint,
    ...more,
  };
};
/** name, ρ, bulk modulus GPa, Ω·m, k, c, freezes K, boils K, kJ/kg to boil, mPa·s, colour */
const liquid = (r: R, more: More = {}): Material => {
  const [name, rho, E, re, k, c, Tf, Tb, Lf, eta, tint] = r as any[];
  return {
    ...base,
    e0: 0,
    mu: 0,
    name,
    kind: "liquid",
    rho,
    E,
    nu: 0.5,
    re,
    k,
    c,
    Tm: Tb,
    Tf,
    Tb,
    Lf: Lf * 1e3,
    eta: eta * 1e-3,
    tint,
    ...more,
  };
};
/** name, g/mol, µPa·s, mW/(m·K), c_p, γ, freezes K, boils K, kJ/kg to boil, colour */
const gas = (r: R, more: More = {}): Material => {
  const [name, Mw, eta, k, c, gam, Tf, Tb, Lf, tint] = r as any[];
  const rho = (101325 * Mw * 1e-3) / (8.314462618 * 293.15);
  return {
    ...base,
    e0: 0,
    mu: 0,
    name,
    kind: "gas",
    rho: +rho.toPrecision(4),
    Mw,
    gam,
    // how hard it is to squeeze quickly: γp
    E: (gam * 101325) / 1e9,
    nu: 0.5,
    re: 1e15,
    k: k * 1e-3,
    c,
    Tm: Tb,
    Tf,
    Tb,
    Lf: Lf * 1e3,
    eta: eta * 1e-6,
    tint,
    ...more,
  };
};
const m = (r: R, more?: More) => metal("metal", r, more);
const a = (r: R, more?: More) => metal("alloy", r, more);

/* prettier-ignore */
export const MORE: Record<string, Record<string, Material>> = {
  Metals: {
    Li: m(["Lithium", 534, 4.9, 0.36, 0.6, 9.28, 4.35, 85, 3582, 453.7, 432, "#c9ccd0"], { chi: 14 }),
    Be: m(["Beryllium", 1848, 287, 0.032, 240, 3.56, 8.4, 200, 1825, 1560, 1350, "#a9adb0"], { chi: -23 }),
    Na: m(["Sodium", 968, 10, 0.34, 0.5, 4.77, 4.7, 142, 1228, 370.9, 113, "#d8d6cf"], { chi: 8.5 }),
    K: m(["Potassium", 862, 3.5, 0.35, 0.4, 7.2, 5.7, 102.5, 757, 336.5, 59.6, "#d3d5dc"], { chi: 5.7 }),
    Ca: m(["Calcium", 1550, 20, 0.31, 14, 3.36, 4.1, 201, 647, 1115, 213, "#cfcdc2"], { chi: 19 }),
    V: m(["Vanadium", 6110, 128, 0.37, 310, 19.7, 3.6, 30.7, 489, 2183, 422, "#9aa0a8"], { chi: 384 }),
    Cr: m(["Chromium", 7190, 279, 0.21, 360, 12.5, 2.5, 93.9, 449, 2180, 404, "#c2cad2"], { chi: 313 }),
    Zr: m(["Zirconium", 6520, 88, 0.34, 230, 42.1, 4.2, 22.6, 278, 2128, 230, "#b4b5b3"], { chi: 109 }),
    Nb: m(["Niobium", 8570, 105, 0.4, 105, 15.2, 3.5, 53.7, 265, 2750, 323, "#a5a9b5"], { chi: 237 }),
    Mo: m(["Molybdenum", 10280, 329, 0.31, 415, 5.34, 4.6, 138, 251, 2896, 390, "#9ba1a8"], { chi: 123 }),
    Rh: m(["Rhodium", 12410, 380, 0.26, 70, 4.33, 4.5, 150, 243, 2237, 258, "#d6d4d4"], { chi: 168 }),
    Pd: m(["Palladium", 12023, 121, 0.39, 50, 10.5, 3.8, 71.8, 244, 1828, 157, "#cfcbc4"], { chi: 806, S: -10.7 }),
    Cd: m(["Cadmium", 8650, 50, 0.3, 10, 7.1, 4.2, 96.6, 232, 594.2, 55, "#c3c8cf"], { chi: -19 }),
    In: m(["Indium", 7310, 11, 0.45, 1.5, 8.4, 4.9, 81.8, 233, 429.7, 28.5, "#cdd0d6"], { chi: -51 }),
    Ga: m(["Gallium", 5910, 9.8, 0.47, 15, 14, 4, 40.6, 371, 302.9, 80, "#bcc6d4"], { chi: -23 }),
    Ta: m(["Tantalum", 16650, 186, 0.34, 170, 13.1, 3.6, 57.5, 140, 3290, 202, "#8f959f"], { chi: 178 }),
    Re: m(["Rhenium", 21020, 463, 0.3, 290, 18.4, 3.9, 48, 137, 3459, 325, "#a7aab0"], { chi: 94 }),
    Ir: m(["Iridium", 22560, 528, 0.26, 230, 4.7, 4.3, 147, 131, 2719, 214, "#d9dadb"], { chi: 38 }),
    Nd: m(["Neodymium (pure)", 7010, 41, 0.28, 71, 64, 1.6, 16.5, 190, 1297, 49, "#b9b49f"], { chi: 3430 }),
    U: m(["Uranium", 19050, 208, 0.23, 190, 28, 2.1, 27.5, 116, 1405, 38, "#777a78"], { chi: 409 }),
    Bi: m(["Bismuth", 9780, 32, 0.33, 0, 129, 4.5, 7.97, 122, 544.6, 53, "#c9b6b4"], { Y: undefined, st: 9, K: 1, chi: -166, S: -72, e0: 0.8 }),
  },
  Alloys: {
    al6061: a(["Aluminium 6061", 2700, 68.9, 0.33, 276, 3.99, 3.9, 167, 896, 855, 380, "#c3c9d0"], { chi: 20 }),
    dural: a(["Duralumin (2024)", 2780, 73, 0.33, 324, 5.82, 3, 121, 875, 775, 380, "#b9c0c8"], { chi: 20 }),
    ti64: a(["Titanium 6Al-4V", 4430, 113.8, 0.34, 880, 171, 0.4, 6.7, 526, 1877, 290, "#9a9fa7"], { chi: 180 }),
    inconel: a(["Inconel 718", 8190, 200, 0.29, 1030, 125, 0.1, 11.4, 435, 1533, 270, "#9b9a94"], { mur: 1.001 }),
    monel: a(["Monel 400", 8800, 180, 0.32, 240, 51, 1.1, 21.8, 427, 1573, 280, "#aeaaa0"], { mur: 1.1 }),
    invar: a(["Invar", 8050, 141, 0.29, 275, 82, 1.1, 10.2, 515, 1700, 270, "#a1a29c"], { mur: 1800, Bs: 1.3, Tc: 503 }),
    permalloy: a(["Permalloy (Ni80Fe20)", 8700, 200, 0.31, 250, 16, 4, 35, 450, 1720, 300, "#a7a493"], { mur: 8000, Bs: 1.08, Tc: 833 }),
    maraging: a(["Maraging steel", 8000, 190, 0.3, 1900, 60, 1.5, 25, 460, 1686, 250, "#717985"], { mur: 100, Bs: 1.9, Tc: 1000 }),
    becu: a(["Beryllium copper", 8250, 131, 0.3, 1000, 7.7, 1, 105, 420, 1139, 200, "#c98b52"], { chi: -8 }),
    cupronickel: a(["Cupronickel (coins)", 8900, 135, 0.33, 150, 37, 0.4, 29, 380, 1443, 230, "#bdb8ae"], { mur: 1.001 }),
    manganin: a(["Manganin", 8400, 125, 0.33, 250, 48.2, 0.01, 22, 406, 1233, 220, "#b88f72"], { chi: 50 }),
    sterling: a(["Sterling silver", 10360, 75, 0.37, 124, 1.9, 3.8, 361, 245, 1075, 110, "#d8dbdf"], { chi: -22 }),
    gold18: a(["18-carat gold", 15450, 85, 0.4, 200, 12, 1, 120, 170, 1163, 80, "#d9b354"], { chi: -28 }),
    solder: a(["Solder (Sn63Pb37)", 8400, 32, 0.4, 27, 14.7, 4, 50, 176, 456, 45, "#b4b8bd"], { chi: -5 }),
    pewter: a(["Pewter", 7300, 53, 0.36, 40, 15, 4, 50, 230, 510, 60, "#a8adb0"], { chi: 2 }),
    nitinol: a(["Nitinol", 6450, 75, 0.33, 400, 82, 0.5, 18, 500, 1583, 300, "#8f9297"], { chi: 250 }),
    castiron: brittle(["Grey cast iron", 7200, 110, 0.26, 200, 15, 1e-6, 50, 490, 1450, "#5e6268"], { kind: "alloy", mur: 300, Bs: 1.5, Tc: 1010, e0: 0.85 }),
  },
  Magnets: {
    ndfeb: brittle(["Neodymium magnet (N42)", 7500, 160, 0.24, 80, 3, 1.4e-6, 9, 450, 1455, "#b7bcc6"], { mur: 1.05, Br: 1.3, Hc: 955, Tc: 585, e0: 0.8 }),
    smco: brittle(["Samarium–cobalt magnet", 8400, 157, 0.27, 40, 2, 5.5e-7, 11, 370, 1595, "#8d8f98"], { mur: 1.05, Br: 0.95, Hc: 1500, Tc: 1020, e0: 0.8 }),
    alnico: brittle(["Alnico 5 magnet", 7300, 150, 0.3, 37, 5, 4.7e-7, 12, 460, 1700, "#7f7c78"], { mur: 4, Br: 1.27, Hc: 51, Tc: 1133, e0: 0.8 }),
    hexa: brittle(["Fridge magnet (hard ferrite)", 4900, 180, 0.28, 34, 1.5, 1e4, 4, 750, 1720, "#3b3c42"], { mur: 1.05, Br: 0.4, Hc: 250, Tc: 733, e0: 0.8 }),
    magnetite: brittle(["Magnetite", 5170, 175, 0.26, 30, 1, 1e-4, 5.1, 650, 1870, "#33343a"], { mur: 10, Bs: 0.6, Tc: 858, e0: 0.8 }),
  },
  "Glass and ceramics": {
    silica: brittle(["Fused silica", 2203, 72.7, 0.17, 50, 0.75, 1e16, 1.38, 740, 1900, "#dcebf0"], { chi: -11, e0: 0.95 }),
    pyrex: brittle(["Borosilicate glass", 2230, 63, 0.2, 45, 0.75, 1e13, 1.14, 800, 1093, "#cfe3e4"], { chi: -11, e0: 0.95 }),
    tempered: brittle(["Tempered glass", 2500, 70, 0.22, 150, 0.75, 1e11, 1, 840, 1000, "#9fd0cf"], { chi: -13, e0: 0.95 }),
    crystal: brittle(["Lead crystal", 3100, 57, 0.23, 35, 0.65, 1e13, 0.8, 600, 900, "#d9dcef"], { chi: -13, e0: 0.95 }),
    porcelain: brittle(["Porcelain", 2400, 70, 0.2, 40, 1.2, 1e11, 1.5, 1000, 1500, "#f4f2ee"], { chi: -12 }),
    brick: brittle(["Brick", 1900, 15, 0.2, 2.5, 0.5, 1e7, 0.7, 840, 1400, "#b0603f"], { Y: 60, e0: 0.7, mu: 0.6 }),
    zirconia: brittle(["Zirconia", 6050, 205, 0.31, 500, 9, 1e10, 2.5, 450, 2950, "#eeeae2"], { chi: -8, e0: 0.95 }),
    sic: brittle(["Silicon carbide", 3210, 410, 0.14, 300, 4, 1e3, 120, 670, 3000, "#4d555c"], { chi: -13, e0: 0.95 }),
    si3n4: brittle(["Silicon nitride", 3200, 310, 0.27, 600, 6, 1e12, 30, 700, 2170, "#6b6d70"], { chi: -9, e0: 0.95 }),
    b4c: brittle(["Boron carbide", 2520, 460, 0.17, 250, 3, 0.1, 30, 950, 2720, "#3e4043"], { e0: 0.95 }),
    wc: brittle(["Tungsten carbide", 14900, 630, 0.22, 900, 12, 2e-7, 85, 210, 3060, "#6e747b"], { mur: 1.02, e0: 0.95 }),
    mgo: brittle(["Magnesia", 3580, 290, 0.18, 100, 2, 1e12, 45, 930, 3125, "#efefe8"], { chi: -11 }),
    batio: brittle(["Barium titanate", 6020, 110, 0.3, 50, 1, 1e10, 4, 430, 1898, "#e5dcc6"], {}),
  },
  Superconductors: {
    ybco: brittle(["YBCO superconductor", 6300, 150, 0.3, 30, 1.5, 1e-5, 5, 400, 1290, "#26282c"], { chi: 10, Tsc: 92, Bsc: 25, pins: true, Jc: 2e7, e0: 0.7 }),
    bscco: brittle(["BSCCO superconductor", 6500, 100, 0.25, 30, 1.2, 1e-5, 2, 400, 1160, "#2e2b2b"], { chi: 10, Tsc: 108, Bsc: 8, pins: true, Jc: 2e7, e0: 0.7 }),
    mgb2: brittle(["Magnesium diboride", 2570, 150, 0.18, 60, 2, 1e-7, 40, 700, 1100, "#33363c"], { chi: 5, Tsc: 39, Bsc: 14, pins: true, Jc: 1e9, e0: 0.8 }),
    nbti: a(["Niobium–titanium", 6000, 82, 0.33, 480, 60, 0.6, 8, 420, 2100, 200, "#8b8f98"], { chi: 150, Tsc: 9.5, Bsc: 14, pins: true, Jc: 1e9 }),
  },
  "Crystals and semiconductors": {
    pyro: brittle(["Pyrolytic graphite", 2200, 25, 0.2, 60, 1, 4e-6, 400, 710, 3900, "#33353a"], { chi: -400, e0: 0.7, mu: 0.15 }),
    Si: brittle(["Silicon", 2329, 160, 0.27, 120, 0.9, 2300, 149, 712, 1687, "#6d7682"], { Lf: 1.79e6, chi: -4, e0: 0.95 }),
    Ge: brittle(["Germanium", 5323, 103, 0.26, 90, 0.6, 0.46, 60, 320, 1211, "#7f8288"], { Lf: 5.09e5, chi: -7, e0: 0.95 }),
    gaas: brittle(["Gallium arsenide", 5317, 86, 0.31, 65, 0.46, 3.3e6, 50, 330, 1511, "#5c5b63"], { chi: -16 }),
    diamond: brittle(["Diamond", 3515, 1050, 0.1, 2800, 5, 1e13, 2200, 509, 3900, "#e3f1f7"], { chi: -22, e0: 0.98, mu: 0.1 }),
    quartz: brittle(["Quartz", 2650, 97, 0.08, 60, 1, 1e12, 8, 740, 1943, "#e7e3ec"], { chi: -14, e0: 0.95 }),
    sapphire: brittle(["Sapphire", 3980, 400, 0.27, 400, 2, 1e14, 38, 760, 2323, "#5b7fc7"], { chi: -18, e0: 0.95 }),
    salt: brittle(["Rock salt", 2165, 40, 0.25, 5, 0.2, 1e10, 6, 864, 1074, "#f1ece8"], { Lf: 4.8e5, chi: -14, e0: 0.8 }),
    fluorite: brittle(["Fluorite", 3180, 76, 0.28, 35, 0.35, 1e12, 9.7, 854, 1691, "#b79fd6"], { chi: -14 }),
    calcite: brittle(["Calcite", 2711, 80, 0.3, 10, 0.2, 1e12, 3.6, 820, 1100, "#f2eee2"], { chi: -13 }),
  },
  "Stone and earth": {
    marble: brittle(["Marble", 2700, 55, 0.25, 8, 1, 1e8, 2.8, 880, 1100, "#e8e6e3"], { Y: 1000, e0: 0.8, mu: 0.5, chi: -13 }),
    limestone: brittle(["Limestone", 2500, 40, 0.25, 6, 0.8, 1e6, 1.8, 900, 1100, "#d8d0b9"], { Y: 700, e0: 0.75, mu: 0.6 }),
    sandstone: brittle(["Sandstone", 2300, 20, 0.2, 5, 0.7, 1e5, 2.3, 920, 1800, "#cda873"], { Y: 500, e0: 0.7, mu: 0.6 }),
    basalt: brittle(["Basalt", 2950, 80, 0.25, 13, 2, 1e5, 1.7, 840, 1450, "#55565a"], { Y: 2000, e0: 0.85, mu: 0.6, mur: 1.02 }),
    obsidian: brittle(["Obsidian", 2400, 70, 0.2, 40, 0.8, 1e10, 1.3, 850, 1200, "#1f2024"], {}),
    slate: brittle(["Slate", 2750, 60, 0.2, 10, 1.5, 1e6, 2, 760, 1500, "#5f6b75"], { Y: 1000, mu: 0.5 }),
  },
  "Plastics and rubber": {
    ptfe: tough(["Teflon (PTFE)", 2200, 0.5, 0.46, 23, 1e16, 0.25, 1000, 600, "#f7f7f4"], { mu: 0.05, chi: -10 }),
    pp: tough(["Polypropylene", 905, 1.4, 0.42, 33, 1e14, 0.2, 1800, 438, "#e9ece8"], { mu: 0.3, chi: -9 }),
    pvc: tough(["PVC", 1400, 3, 0.38, 50, 1e14, 0.19, 1000, 480, "#d9dde2"], { chi: -10 }),
    ps: brittle(["Polystyrene", 1050, 3.2, 0.34, 45, 1, 1e15, 0.13, 1300, 373, "#eef1f3"], { chi: -8, e0: 0.85 }),
    pmma: brittle(["Acrylic (PMMA)", 1180, 3, 0.37, 65, 1.2, 1e14, 0.19, 1450, 378, "#dff0f5"], { chi: -9, e0: 0.85 }),
    pc: tough(["Polycarbonate", 1200, 2.4, 0.37, 62, 1e14, 0.2, 1200, 420, "#d8e4ec"], { chi: -9 }),
    pa: tough(["Nylon 6,6", 1140, 2.9, 0.39, 75, 1e12, 0.25, 1700, 535, "#ece6d6"], { mu: 0.25, chi: -9 }),
    pet: tough(["PET", 1380, 3, 0.39, 60, 1e14, 0.2, 1100, 528, "#dde8ea"], { chi: -9 }),
    abs: tough(["ABS", 1050, 2.3, 0.39, 43, 1e14, 0.17, 1400, 378, "#ddd7c8"], { chi: -8 }),
    epoxy: brittle(["Epoxy", 1200, 3, 0.35, 60, 0.7, 1e13, 0.2, 1100, 400, "#e0cf9a"], { chi: -9 }),
    kevlar: tough(["Kevlar fibre", 1440, 112, 0.36, 3600, 1e13, 0.04, 1420, 770, "#dcbf52"], { chi: -9 }),
    silicone: tough(["Silicone rubber", 1100, 0.005, 0.49, undefined, 1e13, 0.2, 1300, 520, "#c9cfd6"], { e0: 0.75, mu: 0.9, chi: -8 }),
    foam: tough(["Polystyrene foam", 25, 0.005, 0.1, 0.1, 1e15, 0.035, 1300, 373, "#fafafa"], { e0: 0.5, mu: 0.5 }),
    cfrp: tough(["Carbon fibre composite", 1600, 135, 0.3, 1500, 1e-4, 7, 900, 450, "#2f3337"], { e0: 0.85, mu: 0.3 }),
  },
  "Wood and living things": {
    pine: tough(["Pine", 500, 10, 0.35, 40, 1e14, 0.12, 1700, 570, "#dcb982"], { mu: 0.45 }),
    balsa: tough(["Balsa", 160, 3.4, 0.3, 14, 1e14, 0.05, 1700, 570, "#ecd9b2"], { mu: 0.45 }),
    ebony: tough(["Ebony", 1120, 17, 0.35, 90, 1e13, 0.2, 1700, 570, "#3a2d28"], { mu: 0.4 }),
    bamboo: tough(["Bamboo", 700, 18, 0.3, 120, 1e13, 0.17, 1700, 570, "#cdbb6a"], { mu: 0.4 }),
    cork: tough(["Cork", 200, 0.02, 0.05, 1, 1e12, 0.045, 1900, 520, "#c49a68"], { e0: 0.6, mu: 0.6 }),
    bone: brittle(["Bone", 1900, 18, 0.3, 130, 4, 50, 0.5, 1300, 500, "#efe6cf"], { e0: 0.7, chi: -9 }),
    enamel: brittle(["Tooth enamel", 2900, 84, 0.3, 20, 0.8, 1e4, 0.9, 750, 1500, "#f7f3e6"], {}),
    wax: tough(["Beeswax", 960, 0.05, 0.4, 0.5, 1e13, 0.25, 2500, 336, "#e8c65b"], { Lf: 1.77e5, e0: 0.4 }),
  },
  Liquids: {
    ethanol: liquid(["Ethanol", 789, 0.9, 1e7, 0.17, 2440, 159, 351.4, 846, 1.2, "#e4eef7"], { chi: -7.2 }),
    methanol: liquid(["Methanol", 792, 0.82, 1e6, 0.2, 2530, 175.6, 337.8, 1100, 0.59, "#e2edf5"], { chi: -6.7 }),
    acetone: liquid(["Acetone", 784, 0.8, 1e6, 0.16, 2160, 178.5, 329.2, 518, 0.32, "#eaf1f4"], { chi: -5.8 }),
    glycerol: liquid(["Glycerol", 1261, 4.35, 1e7, 0.29, 2430, 291, 563, 662, 1410, "#eee9dc"], { chi: -9.8 }),
    benzene: liquid(["Benzene", 877, 1.05, 1e12, 0.14, 1740, 278.7, 353.2, 394, 0.65, "#eef0dc"], { chi: -7.7 }),
    hexane: liquid(["Hexane", 659, 0.65, 1e13, 0.12, 2260, 178, 341.9, 335, 0.31, "#f1f4f0"], { chi: -7.1 }),
    ccl4: liquid(["Carbon tetrachloride", 1594, 0.95, 1e13, 0.1, 850, 250.3, 349.9, 194, 0.97, "#e9efe9"], { chi: -8.6 }),
    petrol: liquid(["Petrol", 740, 1, 1e11, 0.14, 2200, 215, 370, 350, 0.6, "#ecd58a"], { chi: -8 }),
    olive: liquid(["Olive oil", 911, 1.6, 1e10, 0.17, 1970, 267, 570, 250, 84, "#cfc04a"], { chi: -8 }),
    honey: liquid(["Honey", 1420, 5, 1e3, 0.5, 2500, 230, 385, 1500, 10000, "#d99a2b"], { chi: -9 }),
    acid: liquid(["Sulfuric acid (98%)", 1830, 3, 0.1, 0.33, 1420, 283.5, 610, 511, 26.7, "#e8e3cf"], { chi: -10 }),
    bromine: liquid(["Bromine", 3103, 1.9, 1e10, 0.12, 474, 265.8, 332, 188, 0.94, "#8c2f17"], { chi: -13.8 }),
    galinstan: liquid(["Galinstan", 6440, 40, 2.89e-7, 16.5, 296, 254, 1573, 3000, 2.4, "#c6ccd4"], {}),
    ln2: liquid(["Liquid nitrogen (77 K)", 807, 0.3, 1e13, 0.145, 2040, 63.2, 77.4, 199, 0.16, "#dbe9f5"], { chi: -5, T: 77.4 }),
    lox: liquid(["Liquid oxygen (90 K)", 1141, 0.9, 1e13, 0.15, 1700, 54.4, 90.2, 213, 0.19, "#a9c8ee"], { chi: 3450, T: 90.2 }),
    lhe: liquid(["Liquid helium (4.2 K)", 125, 0.005, 1e13, 0.019, 5300, 1, 4.22, 20.7, 0.0033, "#f0e9f7"], { chi: -0.8, T: 4.22 }),
  },
  Gases: {
    H2: gas(["Hydrogen", 2.016, 8.8, 182, 14300, 1.41, 14, 20.3, 446, "#dfe8f7"], { chi: -0.0021 }),
    He: gas(["Helium", 4.0026, 19.6, 151, 5193, 1.667, 1, 4.22, 20.7, "#f3e3ee"], { chi: -0.001 }),
    CH4: gas(["Methane", 16.043, 11, 33, 2220, 1.31, 90.7, 111.7, 511, "#e0ecdc"], { chi: -0.009 }),
    NH3: gas(["Ammonia", 17.031, 9.9, 24.5, 2130, 1.31, 195.4, 239.8, 1370, "#dcefe9"], { chi: -0.01 }),
    Ne: gas(["Neon", 20.18, 31.3, 48.5, 1030, 1.667, 24.6, 27.1, 85, "#f7ddd2"], { chi: -0.0038 }),
    CO: gas(["Carbon monoxide", 28.01, 17.5, 25, 1040, 1.4, 68, 81.6, 216, "#e6e6e6"], { chi: -0.005 }),
    N2: gas(["Nitrogen", 28.014, 17.6, 25.5, 1040, 1.4, 63.2, 77.4, 199, "#e2eaf4"], { chi: -0.0067 }),
    air: gas(["Air", 28.965, 18.1, 25.7, 1006, 1.4, 58, 78.8, 205, "#eaf1f8"], { chi: 0.37 }),
    O2: gas(["Oxygen", 31.998, 20.3, 26.2, 918, 1.4, 54.4, 90.2, 213, "#d5e3f7"], { chi: 1.9 }),
    Ar: gas(["Argon", 39.95, 22.3, 17.5, 520, 1.667, 83.8, 87.3, 161, "#e7def5"], { chi: -0.011 }),
    CO2: gas(["Carbon dioxide", 44.009, 14.7, 16.3, 844, 1.3, 216.6, 194.7, 571, "#e8e8ea"], { chi: -0.012 }),
    C3H8: gas(["Propane", 44.097, 8, 17.7, 1670, 1.13, 85.5, 231, 426, "#ecebd9"], { chi: -0.02 }),
    Cl2: gas(["Chlorine", 70.9, 13.3, 8.8, 479, 1.33, 171.6, 239.1, 288, "#d6e39a"], { chi: -0.021 }),
    Kr: gas(["Krypton", 83.798, 25, 9.4, 248, 1.667, 115.8, 119.9, 108, "#e4f0ea"], { chi: -0.016 }),
    Xe: gas(["Xenon", 131.29, 22.8, 5.5, 158, 1.667, 161.4, 165, 96, "#d9e2f2"], { chi: -0.025 }),
    SF6: gas(["Sulfur hexafluoride", 146.06, 15.2, 12.9, 664, 1.1, 222.3, 209.3, 153, "#e9e6db"], { chi: -0.023 }),
  },
};

/** the first list: groups, magnetism (volume susceptibility in 10⁻⁶), Curie points */
/* prettier-ignore */
const OLD: Record<string, [string, More?]> = {
  Al: ["Metals", { chi: 20.7, Tsc: 1.18, Bsc: 0.0105 }], Cu: ["Metals", { chi: -9.6 }], Ag: ["Metals", { chi: -24 }], Au: ["Metals", { chi: -34 }],
  Fe: ["Metals", { Tc: 1043 }], Ni: ["Metals", { Tc: 627 }], Co: ["Metals", { Tc: 1388 }], Ti: ["Metals", { chi: 181 }],
  W: ["Metals", { chi: 78 }], Pt: ["Metals", { chi: 279 }], Pb: ["Metals", { chi: -16, Tsc: 7.2, Bsc: 0.0803 }], Sn: ["Metals", { chi: 2.4, Tsc: 3.72, Bsc: 0.0305 }],
  Zn: ["Metals", { chi: -16 }], Mg: ["Metals", { chi: 12 }],
  steel: ["Alloys", { Tc: 1043 }], hard: ["Alloys", { Tc: 1033 }], inox: ["Alloys"], sife: ["Alloys", { Tc: 1010 }],
  brass: ["Alloys", { chi: -8 }], bronze: ["Alloys", { chi: -8 }], nichrome: ["Alloys", { chi: 400 }],
  chromel: ["Alloys", { chi: 400 }], constantan: ["Alloys", { chi: 400 }],
  glass: ["Glass and ceramics", { chi: -13 }], alumina: ["Glass and ceramics", { chi: -18 }],
  ferrite: ["Magnets", { Tc: 500, name: "Soft ferrite (coil cores)" }],
  graphite: ["Crystals and semiconductors", { chi: -170 }],
  granite: ["Stone and earth"], concrete: ["Stone and earth"], ice: ["Crystals and semiconductors", { chi: -9 }],
  oak: ["Wood and living things"], rubber: ["Plastics and rubber", { chi: -8 }], poly: ["Plastics and rubber", { chi: -9 }],
  pure: ["Liquids", { chi: -9.05, eta: 1.002e-3, Tf: 273.15, Tb: 373.15 }],
  tap: ["Liquids", { chi: -9.05, eta: 1.002e-3, Tf: 273.15, Tb: 373.15 }],
  sea: ["Liquids", { chi: -9, eta: 1.08e-3, Tf: 271.2, Tb: 374 }],
  oil: ["Liquids", { chi: -8, eta: 0.02, Tf: 223, Tb: 570 }],
  Hg: ["Liquids", { chi: -28, eta: 1.55e-3, Tf: 234.3, Tb: 629.9 }],
};
export function fillIn(list: Record<string, Material>) {
  for (const [k, [grp, more]] of Object.entries(OLD))
    Object.assign(list[k], { grp }, more);
  for (const [grp, rows] of Object.entries(MORE))
    for (const [k, v] of Object.entries(rows)) {
      if (list[k]) throw new Error(`two materials called ${k}`);
      list[k] = { ...v, grp };
    }
  for (const [k, x] of Object.entries(SWELL)) {
    if (!list[k]) throw new Error(`no material called ${k}`);
    list[k].ex = x * 1e-6;
  }
}

/**
 * How much longer each kelvin makes a length of it, in 10⁻⁶ (along the grain of wood; the mean of a
 * crystal's directions). Left out where samples do not agree.
 */
/* prettier-ignore */
const SWELL: Record<string, number> = {
  Al: 23.1, Cu: 16.5, Ag: 18.9, Au: 14.2, Fe: 11.8, Ni: 13.4, Co: 13, Ti: 8.6, W: 4.5, Pt: 8.8, Pb: 28.9, Sn: 22, Zn: 30.2, Mg: 24.8,
  steel: 11.7, hard: 11.5, inox: 17.3, sife: 12, brass: 19, bronze: 18, nichrome: 13.4, chromel: 13.1, constantan: 14.9,
  glass: 9, alumina: 7, ferrite: 10, graphite: 4, granite: 8, concrete: 11, ice: 51, oak: 5, rubber: 220, poly: 150,
  Li: 46, Be: 11.3, Na: 71, K: 83.3, Ca: 22.3, V: 8.4, Cr: 4.9, Zr: 5.7, Nb: 7.3, Mo: 4.8, Rh: 8.2, Pd: 11.8, Cd: 30.8, In: 32.1,
  Ga: 18, Ta: 6.3, Re: 6.2, Ir: 6.4, Nd: 9.6, U: 13.9, Bi: 13.4,
  al6061: 23.6, dural: 23.2, ti64: 8.6, inconel: 13, monel: 13.9, invar: 1.2, maraging: 10.1, becu: 17.5, cupronickel: 16.2,
  manganin: 18, sterling: 19, solder: 24.7, nitinol: 11, castiron: 10.5, smco: 10, alnico: 11.5, hexa: 10,
  silica: 0.55, pyrex: 3.3, tempered: 9, crystal: 9, porcelain: 6, brick: 5.5, zirconia: 10.5, sic: 4, si3n4: 3, b4c: 5, wc: 5.5, mgo: 10.8,
  Si: 2.6, Ge: 5.9, gaas: 5.7, diamond: 1.1, quartz: 11.6, sapphire: 5.6, salt: 40, fluorite: 18.9,
  marble: 8, limestone: 6, sandstone: 11, basalt: 6, slate: 9,
  ptfe: 125, pp: 100, pvc: 60, ps: 70, pmma: 72, pc: 67, pa: 80, pet: 65, abs: 80, epoxy: 55, silicone: 270, foam: 70,
  pine: 5, bamboo: 4,
};

// --------------------------------------------------------------- magnetism
const MU0 = 4e-7 * Math.PI;
/** relative permeability of anything: iron's, or 1 + χ of the rest */
export const mur = (a: Material) => a.mur ?? 1 + (a.chi ?? 0) * 1e-6;
/** moment (A·m²) of a ball made into a permanent magnet: Br V/μ₀ */
export const moment = (a: Material, r: number) =>
  ((a.Br ?? 0) * (4 / 3) * Math.PI * r ** 3) / MU0;
/** a ball in a field B gets the moment αB (up to its saturation) */
export const pull = (a: Material, r: number) => {
  const u = mur(a);
  return {
    alpha: ((4 * Math.PI * r ** 3) / MU0) * ((u - 1) / (u + 2)),
    most: a.Bs ? (a.Bs * (4 / 3) * Math.PI * r ** 3) / MU0 : Infinity,
    /** field inside it for a unit field outside */
    inside: (3 * u) / (u + 2),
  };
};
/**
 * The share of its magnetism left at temperature T: the mean field of spin ½,
 * m = tanh(m T_c/T), against its value at 20 °C.
 */
export function stillMagnetic(a: Material, T: number): number {
  if (!a.Tc) return a.Br || a.Bs ? 1 : 0; // eslint-disable-line @typescript-eslint/prefer-nullish-coalescing
  const at = (t: number) => {
    if (t >= a.Tc!) return 0;
    let m = 1;
    for (let i = 0; i < 200; i++) m = Math.tanh((m * a.Tc!) / t);
    return m;
  };
  return at(T) / at(293.15);
}
