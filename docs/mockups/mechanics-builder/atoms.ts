/**
 * Where the atoms of a material sit. Crystals: the measured cell and its atoms,
 * from which the density follows (a check on both). Molecules and chains: a
 * formula written as bonds (SMILES), folded into shape from bond lengths and
 * the angles that electron pairs keep between them.
 */
type V3 = [number, number, number];
export interface Cell {
  /** å: the three edges, and the atoms in them as fractions of the edges */
  edges: [V3, V3, V3];
  atoms: { el: string; at: V3 }[];
  name: string;
  /** which share of the sites another element takes, at random (alloys) */
  mix?: Record<string, [string, number][]>;
}
export interface Shape {
  atoms: { el: string; at: V3 }[];
  bonds: [number, number, number][];
}

const cubic = (a: number): Cell["edges"] => [
  [a, 0, 0],
  [0, a, 0],
  [0, 0, a],
];
const tetra = (a: number, c: number): Cell["edges"] => [
  [a, 0, 0],
  [0, a, 0],
  [0, 0, c],
];
const ortho = (a: number, b: number, c: number): Cell["edges"] => [
  [a, 0, 0],
  [0, b, 0],
  [0, 0, c],
];
const hexa = (a: number, c: number): Cell["edges"] => [
  [a, 0, 0],
  [-a / 2, (a * Math.sqrt(3)) / 2, 0],
  [0, 0, c],
];
const wrap = (x: number) => {
  const y = x - Math.floor(x + 1e-6);
  return Math.abs(y) < 1e-6 ? 0 : y;
};
/** every place a list of operations "x,-y,z+1/2" sends an atom to, once each */
function orbit(ops: string, centre: V3[], at: V3): V3[] {
  const out: V3[] = [];
  for (const op of ops.split(";")) {
    const p = op.split(",").map((e) => {
      let s = 0;
      for (const [, sign, num, v] of e.matchAll(
        /([+-]?)(\d+\/\d+)?([xyz])?/g
      )) {
        if (!num && !v) continue;
        const k = sign === "-" ? -1 : 1;
        if (num) s += (k * +num.split("/")[0]) / +num.split("/")[1];
        else s += k * at["xyz".indexOf(v)];
      }
      return s;
    });
    for (const c of centre) {
      const q = p.map((x, i) => wrap(x + c[i])) as V3;
      const near = (o: V3) =>
        o.every((x, i) => {
          const d = Math.abs(x - q[i]);
          return Math.min(d, 1 - d) < 1e-3;
        });
      if (!out.some(near)) out.push(q);
    }
  }
  return out;
}
const P: V3[] = [[0, 0, 0]],
  I: V3[] = [
    [0, 0, 0],
    [0.5, 0.5, 0.5],
  ],
  F: V3[] = [
    [0, 0, 0],
    [0, 0.5, 0.5],
    [0.5, 0, 0.5],
    [0.5, 0.5, 0],
  ],
  RH: V3[] = [
    [0, 0, 0],
    [2 / 3, 1 / 3, 1 / 3],
    [1 / 3, 2 / 3, 2 / 3],
  ];
/** atoms from sites: element, place; every place repeated by the centring */
const fill = (
  edges: Cell["edges"],
  name: string,
  centre: V3[],
  sites: [string, V3, string?][],
  mix?: Cell["mix"]
): Cell => ({
  edges,
  name,
  mix,
  atoms: sites.flatMap(([el, at, ops]) =>
    orbit(ops ?? "x,y,z", centre, at).map((p) => ({ el, at: p }))
  ),
});
const fcc = (el: string, a: number, mix?: Cell["mix"]) =>
    fill(cubic(a), "face-centred cubic", F, [[el, [0, 0, 0]]], mix),
  bcc = (el: string, a: number, mix?: Cell["mix"]) =>
    fill(cubic(a), "body-centred cubic", I, [[el, [0, 0, 0]]], mix),
  hcp = (el: string, a: number, c: number, mix?: Cell["mix"]) =>
    fill(
      hexa(a, c),
      "hexagonal close-packed",
      P,
      [
        [el, [1 / 3, 2 / 3, 1 / 4]],
        [el, [2 / 3, 1 / 3, 3 / 4]],
      ],
      mix
    ),
  zinc = (A: string, B: string, a: number, name: string) =>
    fill(cubic(a), name, F, [
      [A, [0, 0, 0]],
      [B, [0.25, 0.25, 0.25]],
    ]),
  rock = (A: string, B: string, a: number) =>
    fill(cubic(a), "rock salt", F, [
      [A, [0, 0, 0]],
      [B, [0.5, 0, 0]],
    ]);
/** corundum, hematite, bismuth and calcite share the threefold axis of R-3c */
const R3C =
  "x,y,z;-y,x-y,z;y-x,-x,z;y,x,-z+1/2;x-y,-y,-z+1/2;-x,y-x,-z+1/2;-x,-y,-z;y,y-x,-z;x-y,x,-z;-y,-x,z+1/2;y-x,y,z+1/2;x,x-y,z+1/2";
const P42MNM =
  "x,y,z;-x,-y,z;-y+1/2,x+1/2,z+1/2;y+1/2,-x+1/2,z+1/2;-x+1/2,y+1/2,-z+1/2;x+1/2,-y+1/2,-z+1/2;y,x,-z;-y,-x,-z;-x,-y,-z;x,y,-z;y+1/2,-x+1/2,-z+1/2;-y+1/2,x+1/2,-z+1/2;x+1/2,-y+1/2,z+1/2;-x+1/2,y+1/2,z+1/2;-y,-x,z;y,x,z";
const P63MMC =
  "x,y,z;-y,x-y,z;y-x,-x,z;-x,-y,z+1/2;y,y-x,z+1/2;x-y,x,z+1/2;y,x,-z;x-y,-y,-z;-x,y-x,-z;-y,-x,-z+1/2;y-x,y,-z+1/2;x,x-y,-z+1/2;-x,-y,-z;y,y-x,-z;x-y,x,-z;x,y,-z+1/2;-y,x-y,-z+1/2;y-x,-x,-z+1/2;-y,-x,z;y-x,y,z;x,x-y,z;y,x,z+1/2;x-y,-y,z+1/2;-x,y-x,z+1/2";
/** the oxygens of spinel: 32 places from one number u */
const spinel = (A: string, B: string, a: number, u: number): Cell => {
  const c = fill(cubic(a), "inverse spinel", F, [
    [A, [1 / 8, 1 / 8, 1 / 8]],
    [A, [7 / 8, 7 / 8, 7 / 8]],
    [B, [1 / 2, 1 / 2, 1 / 2]],
    [B, [1 / 2, 1 / 4, 1 / 4]],
    [B, [1 / 4, 1 / 2, 1 / 4]],
    [B, [1 / 4, 1 / 4, 1 / 2]],
  ]);
  const O: V3[] = [
    [u, u, u],
    [u, 1 / 4 - u, 1 / 4 - u],
    [1 / 4 - u, u, 1 / 4 - u],
    [1 / 4 - u, 1 / 4 - u, u],
  ];
  for (const o of O)
    for (const s of [o, o.map((x) => -x) as V3])
      for (const p of orbit("x,y,z", F, s)) c.atoms.push({ el: "O", at: p });
  return c;
};

/* prettier-ignore */
export const CELLS: Record<string, Cell> = {
  Li: bcc("Li", 3.51), Na: bcc("Na", 4.291), K: bcc("K", 5.328), V: bcc("V", 3.03), Cr: bcc("Cr", 2.885), Nb: bcc("Nb", 3.301),
  Mo: bcc("Mo", 3.147), Ta: bcc("Ta", 3.303), W: bcc("W", 3.165), Fe: bcc("Fe", 2.8665),
  Al: fcc("Al", 4.0495), Cu: fcc("Cu", 3.6149), Ag: fcc("Ag", 4.0853), Au: fcc("Au", 4.0782), Ni: fcc("Ni", 3.524), Pt: fcc("Pt", 3.9242),
  Pb: fcc("Pb", 4.9508), Pd: fcc("Pd", 3.8907), Rh: fcc("Rh", 3.8034), Ir: fcc("Ir", 3.8394), Ca: fcc("Ca", 5.5884),
  Ti: hcp("Ti", 2.9508, 4.6855), Mg: hcp("Mg", 3.2094, 5.2108), Zn: hcp("Zn", 2.6649, 4.9468), Co: hcp("Co", 2.5071, 4.0695), Zr: hcp("Zr", 3.232, 5.147),
  Be: hcp("Be", 2.2858, 3.5843), Cd: hcp("Cd", 2.9794, 5.6186), Re: hcp("Re", 2.761, 4.456),
  Nd: fill(hexa(3.658, 11.797), "double hexagonal", P, [["Nd", [0, 0, 0]], ["Nd", [0, 0, 0.5]], ["Nd", [1 / 3, 2 / 3, 0.25]], ["Nd", [2 / 3, 1 / 3, 0.75]]]),
  In: fill(tetra(3.253, 4.947), "body-centred tetragonal", I, [["In", [0, 0, 0]]]),
  Sn: fill(tetra(5.8318, 3.1819), "white tin", I, [["Sn", [0, 0, 0]], ["Sn", [0, 0.5, 0.25]]]),
  Ga: fill(ortho(4.5192, 7.6586, 4.5258), "pairs of atoms (α-gallium)", [[0, 0, 0], [0, 0.5, 0.5]],
    [["Ga", [0, 0.1539, 0.081], "x,y,z;-x,-y,-z;x+1/2,-y,z;-x+1/2,y,-z"]]),
  U: fill(ortho(2.854, 5.87, 4.955), "wavy sheets (α-uranium)", [[0, 0, 0], [0.5, 0.5, 0]], [["U", [0, 0.1025, 0.25], "x,y,z;-x,-y,-z"]]),
  Bi: fill(hexa(4.546, 11.862), "puckered layers", RH, [["Bi", [0, 0, 0.2339], "x,y,z;-x,-y,-z"]]),
  Si: zinc("Si", "Si", 5.4310, "diamond"), Ge: zinc("Ge", "Ge", 5.6575, "diamond"), diamond: zinc("C", "C", 3.5668, "diamond"),
  gaas: zinc("Ga", "As", 5.6533, "zincblende"), sic: zinc("Si", "C", 4.3596, "zincblende"),
  salt: rock("Na", "Cl", 5.6402), mgo: rock("Mg", "O", 4.2117),
  fluorite: fill(cubic(5.4626), "fluorite", F, [["Ca", [0, 0, 0]], ["F", [0.25, 0.25, 0.25]], ["F", [0.75, 0.75, 0.75]]]),
  zirconia: fill(tetra(3.598, 5.185), "tetragonal zirconia", P, [["Zr", [0, 0, 0]], ["Zr", [0.5, 0.5, 0.5]], ["O", [0, 0.5, 0.2045]], ["O", [0, 0.5, 0.7045]], ["O", [0.5, 0, 0.7955]], ["O", [0.5, 0, 0.2955]]]),
  batio: fill(tetra(3.9945, 4.0335), "perovskite, titanium off centre", P, [["Ba", [0, 0, 0]], ["Ti", [0.5, 0.5, 0.5215]], ["O", [0.5, 0.5, 0.9764]], ["O", [0.5, 0, 0.4857]], ["O", [0, 0.5, 0.4857]]]),
  sapphire: fill(hexa(4.7591, 12.9894), "corundum", RH, [["Al", [0, 0, 0.3522], R3C], ["O", [0.3063, 0, 0.25], R3C]]),
  calcite: fill(hexa(4.9896, 17.061), "calcite", RH, [["Ca", [0, 0, 0], R3C], ["C", [0, 0, 0.25], R3C], ["O", [0.2578, 0, 0.25], R3C]]),
  quartz: fill(hexa(4.9134, 5.4052), "α-quartz", P, [
    ["Si", [0.4697, 0, 0], "x,y,z;-y,x-y,z+1/3;y-x,-x,z+2/3"],
    ["O", [0.4133, 0.2672, 0.1188], "x,y,z;-y,x-y,z+1/3;y-x,-x,z+2/3;y,x,-z;-x,y-x,-z+1/3;x-y,-y,-z+2/3"]]),
  graphite: fill(hexa(2.464, 6.711), "sheets of hexagons", P, [["C", [0, 0, 0.25]], ["C", [0, 0, 0.75]], ["C", [1 / 3, 2 / 3, 0.25]], ["C", [2 / 3, 1 / 3, 0.75]]]),
  ice: fill(hexa(4.511, 7.346), "hexagonal ice (each hydrogen in one of two places)", P, [["O", [1 / 3, 2 / 3, 0.0622], P63MMC]]),
  wc: fill(hexa(2.906, 2.837), "tungsten carbide", P, [["W", [0, 0, 0]], ["C", [1 / 3, 2 / 3, 0.5]]]),
  si3n4: fill(hexa(7.608, 2.911), "β-silicon nitride", P, [
    ["Si", [0.1733, 0.7694, 0.25], "x,y,z;-y,x-y,z;y-x,-x,z;-x,-y,z+1/2;y,y-x,z+1/2;x-y,x,z+1/2"],
    ["N", [0.3323, 0.0314, 0.25], "x,y,z;-y,x-y,z;y-x,-x,z;-x,-y,z+1/2;y,y-x,z+1/2;x-y,x,z+1/2"],
    ["N", [1 / 3, 2 / 3, 0.25], "x,y,z;-x,-y,z+1/2"]]),
  ndfeb: fill(tetra(8.8, 12.2), "Nd₂Fe₁₄B", P, [
    ["Nd", [0.268, 0.268, 0], P42MNM], ["Nd", [0.14, -0.14, 0], P42MNM], ["B", [0.371, -0.371, 0], P42MNM],
    ["Fe", [0.223, 0.567, 0.127], P42MNM], ["Fe", [0.037, 0.36, 0.176], P42MNM], ["Fe", [0.098, 0.098, 0.204], P42MNM],
    ["Fe", [0.317, 0.317, 0.246], P42MNM], ["Fe", [0.5, 0.5, 0.114], P42MNM], ["Fe", [0, 0.5, 0], P42MNM]]),
  smco: fill(hexa(5.002, 3.964), "SmCo₅", P, [["Sm", [0, 0, 0]], ["Co", [1 / 3, 2 / 3, 0]], ["Co", [2 / 3, 1 / 3, 0]], ["Co", [0.5, 0, 0.5]], ["Co", [0, 0.5, 0.5]], ["Co", [0.5, 0.5, 0.5]]]),
  hexa: fill(hexa(5.884, 23.05), "SrFe₁₂O₁₉", P, [
    ["Sr", [1 / 3, 2 / 3, 0.75], P63MMC], ["Fe", [0, 0, 0], P63MMC], ["Fe", [0, 0, 0.25], P63MMC], ["Fe", [1 / 3, 2 / 3, 0.0272], P63MMC],
    ["Fe", [1 / 3, 2 / 3, 0.1903], P63MMC], ["Fe", [0.1689, 0.3378, -0.1082], P63MMC], ["O", [0, 0, 0.1508], P63MMC],
    ["O", [1 / 3, 2 / 3, -0.0552], P63MMC], ["O", [0.1818, 0.3636, 0.25], P63MMC], ["O", [0.1562, 0.3124, 0.0524], P63MMC], ["O", [0.5021, 1.0042, 0.1494], P63MMC]]),
  magnetite: spinel("Fe", "Fe", 8.396, 0.2549),
  // alloys: the parent's lattice at the alloy's own spacing, sites shared at random
  brass: fcc("Cu", 3.685, { Cu: [["Zn", 0.3]] }), bronze: fcc("Cu", 3.65, { Cu: [["Sn", 0.055]] }), sterling: fcc("Ag", 4.063, { Ag: [["Cu", 0.12]] }),
  gold18: fcc("Au", 3.99, { Au: [["Ag", 0.18], ["Cu", 0.27]] }), nichrome: fcc("Ni", 3.55, { Ni: [["Cr", 0.22]] }), chromel: fcc("Ni", 3.54, { Ni: [["Cr", 0.11]] }),
  constantan: fcc("Cu", 3.59, { Cu: [["Ni", 0.47]] }), cupronickel: fcc("Cu", 3.585, { Cu: [["Ni", 0.265]] }), monel: fcc("Ni", 3.55, { Ni: [["Cu", 0.31], ["Fe", 0.02]] }),
  manganin: fcc("Cu", 3.63, { Cu: [["Mn", 0.135], ["Ni", 0.02]] }), becu: fcc("Cu", 3.58, { Cu: [["Be", 0.12]] }), inox: fcc("Fe", 3.59, { Fe: [["Cr", 0.19], ["Ni", 0.09]] }),
  invar: fcc("Fe", 3.595, { Fe: [["Ni", 0.35]] }), permalloy: fcc("Ni", 3.548, { Ni: [["Fe", 0.21]] }), inconel: fcc("Ni", 3.6, { Ni: [["Cr", 0.21], ["Fe", 0.19], ["Nb", 0.03], ["Mo", 0.02]] }),
  al6061: fcc("Al", 4.05, { Al: [["Mg", 0.011], ["Si", 0.006]] }), dural: fcc("Al", 4.05, { Al: [["Cu", 0.019], ["Mg", 0.017]] }),
  steel: bcc("Fe", 2.867, { Fe: [["Mn", 0.008]] }), hard: bcc("Fe", 2.87, { Fe: [["Cr", 0.016]] }), sife: bcc("Fe", 2.863, { Fe: [["Si", 0.062]] }), maraging: bcc("Fe", 2.88, { Fe: [["Ni", 0.18], ["Co", 0.08], ["Mo", 0.03]] }),
  castiron: bcc("Fe", 2.867, { Fe: [["Si", 0.04]] }), ti64: hcp("Ti", 2.925, 4.67, { Ti: [["Al", 0.102], ["V", 0.036]] }),
  alnico: bcc("Fe", 2.87, { Fe: [["Co", 0.22], ["Al", 0.15], ["Ni", 0.13], ["Cu", 0.03]] }),
  nitinol: fill(cubic(3.015), "caesium chloride", P, [["Ni", [0, 0, 0]], ["Ti", [0.5, 0.5, 0.5]]]),
};
/** the same atoms as another entry */
export const LIKE: Record<string, string> = {
  alumina: "sapphire",
  marble: "calcite",
  limestone: "calcite",
  sandstone: "quartz",
  chalk: "calcite",
};
/** no order beyond the next atom */
export const GLASSY = new Set([
  "glass",
  "silica",
  "pyrex",
  "tempered",
  "crystal",
  "obsidian",
]);
/** bonds of a molecule, or of the piece a chain repeats (between the two *) */
/* prettier-ignore */
export const SMILES: Record<string, string> = {
  pure: "O", tap: "O", sea: "O", H2: "[H][H]", He: "[He]", CH4: "C", NH3: "N", Ne: "[Ne]", CO: "[C-]#[O+]", N2: "N#N", air: "N#N", O2: "O=O", Ar: "[Ar]",
  CO2: "O=C=O", C3H8: "CCC", Cl2: "ClCl", Kr: "[Kr]", Xe: "[Xe]", SF6: "FS(F)(F)(F)(F)F", lhe: "[He]", ln2: "N#N", lox: "O=O", Hg: "[Hg]", bromine: "BrBr",
  ethanol: "CCO", methanol: "CO", acetone: "CC(=O)C", glycerol: "OCC(O)CO", benzene: "c1ccccc1", hexane: "CCCCCC", ccl4: "ClC(Cl)(Cl)Cl",
  petrol: "CC(C)CC(C)(C)C", olive: "CCCCCCCCC=CCCCCCCCC(=O)O", honey: "OCC1OC(O)C(O)C(O)C1O", acid: "OS(=O)(=O)O", oil: "CCCCCCCCCCCC",
  poly: "*CC*", ptfe: "*C(F)(F)C(F)(F)*", pp: "*CC(C)*", pvc: "*CC(Cl)*", ps: "*CC(c1ccccc1)*", foam: "*CC(c1ccccc1)*", pmma: "*CC(C)(C(=O)OC)*",
  pa: "*NCCCCCCNC(=O)CCCCC(=O)*", pet: "*OCCOC(=O)c1ccc(cc1)C(=O)*", kevlar: "*Nc1ccc(cc1)NC(=O)c1ccc(cc1)C(=O)*", rubber: "*CC(C)=CC*", silicone: "*O[Si](C)(C)*",
  pc: "*Oc1ccc(cc1)C(C)(C)c1ccc(cc1)OC(=O)*", abs: "*CC(C#N)CC=CC*", epoxy: "*Oc1ccc(cc1)C(C)(C)c1ccc(cc1)OCC(O)C*",
  oak: "*OC1C(CO)OC(C(O)C1O)*", pine: "*OC1C(CO)OC(C(O)C1O)*", balsa: "*OC1C(CO)OC(C(O)C1O)*", ebony: "*OC1C(CO)OC(C(O)C1O)*", bamboo: "*OC1C(CO)OC(C(O)C1O)*", cork: "*OC1C(CO)OC(C(O)C1O)*",
  wax: "CCCCCCCCCCCCCCCC(=O)OCCCCCC",
};
/** what the picture leaves out */
/* prettier-ignore */
export const REMARK: Record<string, string> = {
  steel: "About 1 atom in 50 is carbon: some of it squeezed between the iron atoms, most in thin plates of Fe₃C.",
  hard: "Carbon caught between the iron atoms (1 in 25) stretches the cube. That strain makes it hard.",
  castiron: "Flakes of graphite lie between the iron crystals. Cracks start at them.",
  alnico: "Needles rich in iron and cobalt in a matrix of nickel and aluminium. The needles hold the magnetism.",
  tap: "Dissolved ions (about 1 for 5000 molecules) carry its current.", sea: "One sodium and one chloride ion for about 110 molecules.",
  air: "78 % nitrogen, 21 % oxygen, 1 % argon.", olive: "Oleic acid: the oil carries three of these on a glycerol.", petrol: "Isooctane, one of about 150 molecules in it.",
  oil: "One of its chains.", honey: "Glucose, one of its sugars, with 17 % water.", wax: "A wax ester, drawn shorter than it is.", rubber: "Sulfur ties the chains together here and there.",
  alumina: "Many small crystals of this.", marble: "Interlocking crystals of calcite.", limestone: "Small crystals of calcite.", sandstone: "Grains of quartz, cemented.",
  foam: "Polystyrene, and 98 % air.", oak: "Cellulose, one chain. Lignin holds bundles of them together.", ice: "Only the oxygens are drawn.",
  glass: "Silica's net, cut open by sodium and calcium.", pyrex: "Silica's net with boron in some of the places.", tempered: "Glass whose skin is squeezed, so that cracks cannot open.",
  crystal: "Silica's net, cut open by lead.", obsidian: "A silica net with aluminium, sodium and potassium.", invar: "", zirconia: "Yttrium in some of the zirconium's places keeps this form at room temperature.",
  magnetite: "The iron in the small gaps points against the iron in the large ones. The difference is its magnetism.", lhe: "It does not freeze at 1 atm, however cold.",
};

/** standard atomic weights of what appears here */
/* prettier-ignore */
export const WEIGHT: Record<string, number> = { H: 1.008, He: 4.0026, Li: 6.94, Be: 9.0122, B: 10.81, C: 12.011, N: 14.007, O: 15.999, F: 18.998, Ne: 20.18, Na: 22.99, Mg: 24.305, Al: 26.982, Si: 28.085, P: 30.974, S: 32.06, Cl: 35.45, Ar: 39.95, K: 39.098, Ca: 40.078, Ti: 47.867, V: 50.942, Cr: 51.996, Mn: 54.938, Fe: 55.845, Co: 58.933, Ni: 58.693, Cu: 63.546, Zn: 65.38, Ga: 69.723, Ge: 72.63, As: 74.922, Br: 79.904, Kr: 83.798, Sr: 87.62, Zr: 91.224, Nb: 92.906, Mo: 95.95, Rh: 102.91, Pd: 106.42, Ag: 107.87, Cd: 112.41, In: 114.82, Sn: 118.71, Xe: 131.29, Ba: 137.33, Nd: 144.24, Sm: 150.36, Ta: 180.95, W: 183.84, Re: 186.21, Ir: 192.22, Pt: 195.08, Au: 196.97, Hg: 200.59, Pb: 207.2, Bi: 208.98, U: 238.03 };
const det = ([a, b, c]: Cell["edges"]) =>
  a[0] * (b[1] * c[2] - b[2] * c[1]) -
  a[1] * (b[0] * c[2] - b[2] * c[0]) +
  a[2] * (b[0] * c[1] - b[1] * c[0]);
/** kg/m³ of a perfect crystal; the oxygens of ice bring their hydrogens */
export function cellDensity(c: Cell, hydrogens = 0): number {
  let m = 0;
  for (const { el } of c.atoms) {
    let left = 1,
      w = 0;
    for (const [other, share] of c.mix?.[el] ?? []) {
      w += share * WEIGHT[other];
      left -= share;
    }
    m += w + left * WEIGHT[el] + hydrogens * WEIGHT.H;
  }
  return (m * 1.66053907e-27) / (det(c.edges) * 1e-30);
}
/** place in å */
export const inSpace = (c: Cell, f: V3): V3 =>
  [0, 1, 2].map(
    (i) => f[0] * c.edges[0][i] + f[1] * c.edges[1][i] + f[2] * c.edges[2][i]
  ) as V3;
/** the shortest way between two atoms, through the walls of the cell too */
export function closest(c: Cell): number {
  let best = Infinity;
  c.atoms.forEach((p, i) =>
    c.atoms.forEach((q, j) => {
      for (let n = 0; n < 27; n++) {
        const s = [
          (n % 3) - 1,
          (Math.floor(n / 3) % 3) - 1,
          Math.floor(n / 9) - 1,
        ];
        if (i === j && n === 13) continue;
        const d = inSpace(
          c,
          [0, 1, 2].map((k) => q.at[k] - p.at[k] + s[k]) as V3
        );
        best = Math.min(best, Math.hypot(...d));
      }
    })
  );
  return best;
}

// ------------------------------------------------------------- molecules
/** covalent radii for one, two and three shared pairs, å (Pyykkö and Atsumi) */
/* prettier-ignore */
const RADII: Record<string, [number, number?, number?]> = { H: [0.32], C: [0.75, 0.67, 0.6], N: [0.71, 0.6, 0.54], O: [0.63, 0.57, 0.53], F: [0.64], Si: [1.16, 1.07], P: [1.11, 1.02], S: [1.03, 0.94], Cl: [0.99], Br: [1.14], I: [1.33] };
/** the commonest bonds as measured, å */
/* prettier-ignore */
const LENGTH: Record<string, number> = { "H-H": 0.741, "C-H": 1.09, "O-H": 0.958, "N-H": 1.012, "C-C": 1.53, "C=C": 1.337, "C#C": 1.203, "C:C": 1.397, "C-N": 1.46, "C#N": 1.157, "C-O": 1.42, "C=O": 1.21, "C#O": 1.128, "C-F": 1.34, "C-Cl": 1.77, "N#N": 1.098, "O=O": 1.208, "F-S": 1.561, "O-S": 1.57, "O=S": 1.42, "Cl-Cl": 1.988, "Br-Br": 2.281, "O-Si": 1.63, "C-Si": 1.86 };
export function bondLength(a: string, b: string, order: number): number {
  const sign = { 1: "-", 1.5: ":", 2: "=", 3: "#" }[order as 1] ?? "-",
    known = LENGTH[[a, b].sort().join(sign)];
  if (known) return known;
  const k = Math.min(3, Math.floor(order)) - 1;
  const r = (e: string) => RADII[e]?.[k] ?? RADII[e]?.[0] ?? 1.2;
  return r(a) + r(b);
}
const VALENCE: Record<string, number[]> = {
  H: [1],
  B: [3],
  C: [4],
  N: [3, 5],
  O: [2],
  F: [1],
  Si: [4],
  P: [3, 5],
  S: [2, 4, 6],
  Cl: [1],
  Br: [1],
  I: [1],
};
const OUTER: Record<string, number> = {
  H: 1,
  B: 3,
  C: 4,
  N: 5,
  O: 6,
  F: 7,
  Si: 4,
  P: 5,
  S: 6,
  Cl: 7,
  Br: 7,
  I: 7,
};
export interface Graph {
  el: string[];
  bonds: [number, number, number][];
  ends: number[];
}
/** reads bonds written as text; a * is where the chain goes on */
export function read(text: string, times = 1): Graph {
  const el: string[] = [],
    bonds: [number, number, number][] = [],
    small: boolean[] = [],
    fixed: boolean[] = [],
    ends: number[] = [];
  let last = -1;
  const chain = text.startsWith("*"),
    body = chain ? text.slice(1, -1) : text;
  for (let n = 0; n < (chain ? times : 1); n++) {
    const stack: number[] = [],
      ring = new Map<string, number>();
    let order = 0;
    if (!chain) last = -1;
    let first = true;
    for (const [t] of body.matchAll(
      /\[[^\]]+\]|Cl|Br|[A-Z]|[a-z]|\d|[()=#]/g
    )) {
      if (t === "(") stack.push(last);
      else if (t === ")") last = stack.pop()!;
      else if (t === "=") order = 2;
      else if (t === "#") order = 3;
      else if (/\d/.test(t)) {
        const o = ring.get(t);
        if (o === undefined) ring.set(t, last);
        else {
          bonds.push([o, last, small[o] && small[last] ? 1.5 : order || 1]);
          ring.delete(t);
          order = 0;
        }
      } else {
        const name = t.replace(/[[\]+-]|H(?=.)/g, "") || "H",
          i = el.length;
        el.push(name[0].toUpperCase() + name.slice(1));
        small.push(/^[a-z]/.test(t));
        fixed.push(t.startsWith("["));
        if (last >= 0)
          bonds.push([last, i, small[last] && small[i] ? 1.5 : order || 1]);
        else if (first && chain) ends.push(i);
        first = false;
        order = 0;
        last = i;
      }
    }
  }
  if (chain) ends.push(last);
  // hydrogens fill what is left of each atom's bonds
  const heavy = el.length;
  for (let i = 0; i < heavy; i++) {
    if (fixed[i] && el[i] !== "Si") continue;
    const used = bonds.reduce(
        (s, [a, b, o]) => s + (a === i || b === i ? o : 0),
        0
      ),
      room = (VALENCE[el[i]] ?? [0]).find((v) => v >= used - 0.01) ?? used;
    for (let h = Math.round(room - used); h > 0; h--) {
      bonds.push([i, el.length, 1]);
      el.push("H");
    }
  }
  return { el, bonds, ends };
}
/** angle a central atom keeps: from its bonds and its lone pairs */
function angle(g: Graph, i: number, orders: number[]): number {
  const el = g.el[i],
    n = orders.length,
    used = orders.reduce((s, x) => s + x, 0),
    lone = Math.max(0, Math.floor(((OUTER[el] ?? 0) - used) / 2 + 0.01)),
    pairs = n + lone;
  if (pairs === 2) return 180;
  if (pairs === 3) return 120;
  if (el === "O" && n === 2)
    return orders.length &&
      g.bonds.filter(
        ([a, b]) =>
          (a === i || b === i) && (g.el[a] === "Si" || g.el[b] === "Si")
      ).length
      ? 145
      : g.bonds.every(
            ([a, b]) =>
              (a !== i && b !== i) || g.el[a] === "H" || g.el[b] === "H"
          )
        ? 104.5
        : 110;
  if (el === "N" && n === 3) return 107;
  return 109.471;
}
/** folds a molecule: springs for bonds and angles, everything else apart */
export function fold(text: string, times = 1): Shape {
  const g = read(text, times),
    n = g.el.length,
    at: V3[] = [];
  let seed = 7;
  const rnd = () => (seed = (seed * 16807) % 2147483647) / 2147483647 - 0.5;
  // start: walk along the bonds, heavy atoms in a zigzag
  const near: [number, number][][] = Array.from({ length: n }, () => []);
  for (const [a, b, o] of g.bonds) {
    near[a].push([b, o]);
    near[b].push([a, o]);
  }
  const chainy = g.ends.length === 2;
  for (let i = 0; i < n; i++) {
    const up = near[i].map(([j]) => j).filter((j) => j < i)[0];
    if (up === undefined) at.push([i * 1.2, 0, 0]);
    else
      at.push([
        at[up][0] + (chainy || i % 2 ? 1.1 : 0.7) + rnd() * 0.6,
        at[up][1] + (i % 2 ? 0.8 : -0.8) + rnd(),
        at[up][2] + rnd() * 1.6,
      ]);
  }
  const pull: [number, number, number, number][] = [],
    seen = new Set<number>();
  for (const [a, b, o] of g.bonds) {
    pull.push([a, b, bondLength(g.el[a], g.el[b], o), 1]);
    seen.add(Math.min(a, b) * n + Math.max(a, b));
  }
  for (let i = 0; i < n; i++) {
    const N = near[i],
      octa = N.length === 6;
    const th =
      (angle(
        g,
        i,
        N.map(([, o]) => o)
      ) *
        Math.PI) /
      180;
    for (let x = 0; x < N.length; x++)
      for (let y = x + 1; y < N.length; y++) {
        const [a, oa] = N[x],
          [b, ob] = N[y],
          ra = bondLength(g.el[i], g.el[a], oa),
          rb = bondLength(g.el[i], g.el[b], ob),
          t = octa ? (y - x === 3 ? Math.PI : Math.PI / 2) : th,
          key = Math.min(a, b) * n + Math.max(a, b);
        if (seen.has(key)) continue;
        seen.add(key);
        pull.push([
          a,
          b,
          Math.sqrt(ra * ra + rb * rb - 2 * ra * rb * Math.cos(t)),
          0.35,
        ]);
      }
  }
  // flat: the four neighbours of a double or ring bond stay in its plane
  const flat: [number, number, number, number][] = [];
  for (let i = 0; i < n; i++)
    if (near[i].length === 3 && near[i].some(([, o]) => o > 1))
      flat.push([i, near[i][0][0], near[i][1][0], near[i][2][0]]);
  const planes: [number, number, number, number][] = [];
  for (const [a, b, o] of g.bonds)
    if (o > 1 && o < 3)
      for (const [c] of near[a])
        for (const [d] of near[b])
          if (c !== b && d !== a && c !== d) planes.push([c, a, b, d]);
  const f = Array.from({ length: n }, () => [0, 0, 0]),
    v = Array.from({ length: n }, () => [0, 0, 0]);
  const rounds = n > 60 ? 1500 : 3000;
  for (let it = 0; it < rounds; it++) {
    const heat = it < rounds * 0.4 ? 1 - it / (rounds * 0.4) : 0;
    for (const q of f) q[0] = q[1] = q[2] = 0;
    const push = (i: number, j: number, k: number) => {
      for (let d = 0; d < 3; d++) {
        const x = (at[i][d] - at[j][d]) * k;
        f[i][d] += x;
        f[j][d] -= x;
      }
    };
    for (const [a, b, L, k] of pull) {
      const r =
        Math.hypot(
          at[a][0] - at[b][0],
          at[a][1] - at[b][1],
          at[a][2] - at[b][2]
        ) || 1e-3;
      push(a, b, (-k * (r - L)) / r);
    }
    for (let i = 0; i < n; i++)
      for (let j = i + 1; j < n; j++) {
        if (seen.has(i * n + j)) continue;
        const dx = at[i][0] - at[j][0],
          dy = at[i][1] - at[j][1],
          dz = at[i][2] - at[j][2],
          r2 = dx * dx + dy * dy + dz * dz,
          want =
            g.el[i] === "H" && g.el[j] === "H"
              ? 2.4
              : g.el[i] === "H" || g.el[j] === "H"
                ? 2.7
                : 3.2;
        // the last rounds leave it to the bonds: strangers only keep clear
        if (r2 < want * want) {
          const r = Math.sqrt(r2) || 1e-3;
          push(i, j, ((want - r) / r) * (it > rounds * 0.85 ? 0.004 : 0.06));
        }
      }
    // an atom with three neighbours in a plane: pushed into it
    for (const [i, a, b, c] of flat)
      for (let d = 0; d < 3; d++) {
        const x = (at[a][d] + at[b][d] + at[c][d]) / 3 - at[i][d];
        f[i][d] += 0.3 * x;
        f[a][d] -= 0.1 * x;
        f[b][d] -= 0.1 * x;
        f[c][d] -= 0.1 * x;
      }
    for (const [c, a, b, d] of planes) {
      const s = (p: V3, q: V3): V3 => [p[0] - q[0], p[1] - q[1], p[2] - q[2]],
        X = (p: V3, q: V3): V3 => [
          p[1] * q[2] - p[2] * q[1],
          p[2] * q[0] - p[0] * q[2],
          p[0] * q[1] - p[1] * q[0],
        ],
        nn = X(s(at[c], at[a]), s(at[b], at[a])),
        L = Math.hypot(...nn) || 1,
        w = s(at[d], at[b]),
        h = (nn[0] * w[0] + nn[1] * w[1] + nn[2] * w[2]) / L;
      for (let k = 0; k < 3; k++) {
        const x = (0.12 * h * nn[k]) / L;
        f[d][k] -= x;
        f[b][k] += x;
      }
    }
    if (chainy)
      for (const [e, s] of [
        [g.ends[0], -1],
        [g.ends[1], 1],
      ] as const)
        f[e][0] += s * 0.25 * (it < rounds * 0.85 ? 1 : 0.1);
    for (let i = 0; i < n; i++)
      for (let d = 0; d < 3; d++) {
        v[i][d] = 0.86 * v[i][d] + 0.35 * f[i][d] + heat * 0.05 * rnd();
        at[i][d] += Math.max(-0.3, Math.min(0.3, v[i][d]));
      }
  }
  const mid = [0, 1, 2].map((d) => at.reduce((s, p) => s + p[d], 0) / n);
  return {
    atoms: at.map((p, i) => ({
      el: g.el[i],
      at: p.map((x, d) => x - mid[d]) as V3,
    })),
    bonds: g.bonds,
  };
}
/** g/mol of a molecule, or of the piece a chain repeats */
export function molarMass(text: string): number {
  const g = read(text, 1);
  const w = g.el.reduce((s, e) => s + (WEIGHT[e] ?? 0), 0);
  // the two open ends of a chain were filled with hydrogens
  return w - (text.startsWith("*") ? 2 * WEIGHT.H : 0);
}
