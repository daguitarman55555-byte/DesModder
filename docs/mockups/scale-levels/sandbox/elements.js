/*
 * Measured facts about the elements, and what follows from them at once for any pair:
 * the kind of bond, how unevenly it shares its electrons, its length and strength, and
 * the compounds whose charges balance. No pair is listed. chem.js then solves for the
 * electrons, which is slower and surer; the panel shows the two side by side.
 */
/* exported Elements */
var Elements = (() => {
  // symbol, electronegativity (Pauling), first ionisation energy (eV), electron affinity (eV; 0: it cannot hold one more; -: not known),
  // single-bond radius (pm; Pyykkö and Atsumi 2009), melts, boils (K), usual oxidation states,
  // strength of the single bond to its own kind (kJ/mol) where one is known
  /* prettier-ignore */
  const TEXT = `
H 2.20 13.598 0.754 32 14.0 20.3 1,-1 436
He - 24.587 0 46 - 4.2 -
Li 0.98 5.392 0.618 133 453.7 1603 1 105
Be 1.57 9.323 0 102 1560 2742 2
B 2.04 8.298 0.280 85 2349 4200 3 293
C 2.55 11.260 1.262 75 - 3915 4,2,-4 346
N 3.04 14.534 0 71 63.2 77.4 5,4,3,2,1,-3 160
O 3.44 13.618 1.461 63 54.4 90.2 -2,-1 146
F 3.98 17.423 3.401 64 53.5 85.0 -1 158
Ne - 21.565 0 67 24.6 27.1 -
Na 0.93 5.139 0.548 155 370.9 1156 1 73
Mg 1.31 7.646 0 139 923 1363 2
Al 1.61 5.986 0.433 126 933.5 2743 3
Si 1.90 8.152 1.390 116 1687 3538 4,-4 222
P 2.19 10.487 0.746 111 317.3 553.7 5,3,-3 201
S 2.58 10.360 2.077 103 388.4 717.8 6,4,2,-2 226
Cl 3.16 12.968 3.613 99 171.6 239.1 -1,1,3,5,7 242
Ar - 15.760 0 96 83.8 87.3 -
K 0.82 4.341 0.501 196 336.7 1032 1 50
Ca 1.00 6.113 0.025 171 1115 1757 2
Sc 1.36 6.561 0.188 148 1814 3109 3
Ti 1.54 6.828 0.084 136 1941 3560 4,3,2
V 1.63 6.746 0.525 134 2183 3680 5,4,3,2
Cr 1.66 6.767 0.666 122 2180 2944 3,6,2
Mn 1.55 7.434 0 119 1519 2334 2,4,7,3
Fe 1.83 7.902 0.151 116 1811 3134 3,2
Co 1.88 7.881 0.662 111 1768 3200 2,3
Ni 1.91 7.640 1.156 110 1728 3186 2
Cu 1.90 7.726 1.235 112 1357.8 2835 2,1
Zn 1.65 9.394 0 118 692.7 1180 2
Ga 1.81 5.999 0.301 124 302.9 2673 3
Ge 2.01 7.899 1.233 121 1211 3106 4,2 188
As 2.18 9.789 0.804 121 - 887 5,3,-3 146
Se 2.55 9.752 2.021 116 494 958 4,6,-2 172
Br 2.96 11.814 3.364 114 265.8 332 -1,1,5 193
Kr 3.00 14.000 0 117 115.8 119.9 2
Rb 0.82 4.177 0.486 210 312.5 961 1 46
Sr 0.95 5.695 0.052 185 1050 1650 2
Y 1.22 6.217 0.311 163 1799 3203 3
Zr 1.33 6.634 0.433 154 2128 4650 4
Nb 1.6 6.759 0.917 147 2750 5017 5,4
Mo 2.16 7.092 0.747 138 2896 4912 6,4
Tc 1.9 7.119 0.55 128 2430 4538 7,4
Ru 2.2 7.361 1.046 125 2607 4423 4,3,8
Rh 2.28 7.459 1.143 125 2237 3968 3
Pd 2.20 8.337 0.562 120 1828 3236 2,4
Ag 1.93 7.576 1.304 128 1234.9 2435 1
Cd 1.69 8.994 0 136 594.2 1040 2
In 1.78 5.786 0.384 142 429.7 2345 3,1
Sn 1.96 7.344 1.112 140 505.1 2875 4,2 146
Sb 2.05 8.608 1.047 140 903.8 1860 5,3,-3 121
Te 2.1 9.010 1.971 136 722.7 1261 4,6,-2 126
I 2.66 10.451 3.059 133 386.9 457.4 -1,1,5,7 151
Xe 2.60 12.130 0 131 161.4 165 2,4,6
Cs 0.79 3.894 0.472 232 301.6 944 1 44
Ba 0.89 5.212 0.145 196 1000 2170 2
La 1.10 5.577 0.557 180 1193 3737 3
Ce 1.12 5.539 0.6 163 1068 3716 4,3
Pr 1.13 5.470 0.109 176 1208 3793 3
Nd 1.14 5.525 0.097 174 1297 3347 3
Pm 1.13 5.582 0.13 173 1315 3273 3
Sm 1.17 5.644 0.16 172 1345 2067 3,2
Eu 1.2 5.670 0.116 168 1099 1802 3,2
Gd 1.20 6.150 0.21 169 1585 3546 3
Tb 1.1 5.864 0.131 168 1629 3503 3,4
Dy 1.22 5.939 0.02 167 1680 2840 3
Ho 1.23 6.022 0.34 166 1734 2993 3
Er 1.24 6.108 0.31 165 1802 3141 3
Tm 1.25 6.184 1.03 164 1818 2223 3
Yb 1.1 6.254 0 170 1097 1469 3,2
Lu 1.27 5.426 0.24 162 1925 3675 3
Hf 1.3 6.825 0.18 152 2506 4876 4
Ta 1.5 7.550 0.329 146 3290 5731 5
W 2.36 7.864 0.816 137 3695 6203 6,4
Re 1.9 7.834 0.060 131 3459 5869 7,4
Os 2.2 8.438 1.077 129 3306 5285 4,8
Ir 2.20 8.967 1.564 122 2719 4403 4,3
Pt 2.28 8.959 2.125 123 2041.4 4098 4,2
Au 2.54 9.226 2.309 124 1337.3 3243 3,1 226
Hg 2.00 10.438 0 133 234.3 629.9 2,1
Tl 1.62 6.108 0.320 144 577 1746 1,3
Pb 2.33 7.417 0.357 144 600.6 2022 2,4
Bi 2.02 7.286 0.942 151 544.6 1837 3,5
Po 2.0 8.414 1.40 145 527 1235 4,2,-2
At 2.2 9.318 2.416 147 575 610 -1,1
Rn 2.2 10.749 0 142 202 211.5 2
Fr 0.79 4.073 0.486 223 300 950 1
Ra 0.9 5.278 0.10 201 973 2010 2
Ac 1.1 5.380 0.35 186 1323 3471 3
Th 1.3 6.307 0.61 175 2023 5061 4
Pa 1.5 5.89 0.55 169 1841 4300 5,4
U 1.38 6.194 0.31 170 1405 4404 6,4
Np 1.36 6.266 0.48 171 917 4273 5,4
Pu 1.28 6.026 - 172 912.5 3501 4,3
Am 1.13 5.974 0.10 166 1449 2880 3
Cm 1.28 5.991 0.28 166 1613 3383 3
Bk 1.3 6.198 - 168 1259 2900 3,4
Cf 1.3 6.282 - 168 1173 1743 3
Es 1.3 6.368 - 165 1133 1269 3
Fm 1.3 6.50 0.35 167 1800 - 3
Md 1.3 6.58 0.98 173 1100 - 3,2
No 1.3 6.66 - 176 1100 - 2,3
Lr 1.3 4.96 0.47 161 1900 - 3`;
  const num = (t) => (t === undefined || t === "-" ? null : +t),
    T = TEXT.trim()
      .split("\n")
      .map((l) => {
        const [k, en, ie, ea, r, melt, boil, ox, D] = l.trim().split(/\s+/);
        return {
          k,
          en: num(en),
          ie: +ie,
          ea: num(ea),
          r: +r,
          melt: num(melt),
          boil: num(boil),
          ox: ox === "-" ? [] : ox.split(",").map(Number),
          D: num(D),
        };
      });
  const gcd = (a, b) => (b ? gcd(b, a % b) : a);
  /** what can be said of a bond between elements a and b (atomic numbers) at once */
  function pair(a, b) {
    const A = T[a - 1],
      B = T[b - 1];
    if (!A.en || !B.en)
      return {
        kind: "none",
        say: "The full shell of a noble gas shares nothing: they only cling when very cold.",
      };
    const d = Math.abs(A.en - B.en),
      mean = (A.en + B.en) / 2,
      // Pauling's share of ionic character
      ionic = 1 - Math.exp(-(d * d) / 4),
      out = { d, mean, ionic, minus: A.en > B.en ? A.k : B.k };
    // the triangle of van Arkel and Ketelaar: how much, and how unevenly, the two pull
    out.kind =
      d > Math.max(1.2, 1.55 + 1.6 * (mean - 2.6))
        ? "ionic"
        : mean < 1.95 && d < 1
          ? "metallic"
          : d < 0.45
            ? "covalent"
            : "polar covalent";
    // Schomaker and Stevenson: unlike atoms pull each other a little closer
    out.length = (A.r + B.r) / 100 - (out.kind === "ionic" ? 0 : 0.03 * d);
    // Pauling (1932): the mean of the two like bonds, and more the more they differ. Good for
    // shared bonds; a bond that is mostly charge is beyond it
    if (A.D && B.D && out.kind !== "ionic")
      out.energy = Math.sqrt(A.D * B.D) + 96.485 * d * d;
    out.compounds = compounds(a, b);
    return out;
  }
  /** formulas in which the usual oxidation states add up to nothing: [n of a, n of b, states] */
  function compounds(a, b) {
    const A = T[a - 1],
      B = T[b - 1];
    if (a === b || !A.en || !B.en) return [];
    const [P, N, flip] = A.en < B.en ? [A, B, false] : [B, A, true],
      out = [];
    for (const p of P.ox)
      for (const n of N.ox) {
        if (p <= 0 || n >= 0) continue;
        // peroxides are the exception, not the rule
        if (N.k === "O" && n === -1) continue;
        const g = gcd(p, -n),
          c = [-n / g, p / g];
        if (!out.some((o) => o.p === c[0] && o.n === c[1]))
          out.push({ p: c[0], n: c[1], state: p, of: flip ? [c[1], c[0]] : c });
      }
    return out;
  }
  return { T, pair, compounds, of: (Z) => T[Z - 1] };
})();
if (typeof module !== "undefined") module.exports = Elements;
