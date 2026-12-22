/**
 * The Magnets preset on Desmos 3D: one bar magnet, a uniformly magnetised
 * rectangular prism along x, with its exact exterior field. The solid covers
 * the excluded inside; how thick the particles are is illustrative, while the
 * tint and the probe have stated units.
 */
import { renameIdentifier } from "../identifiers";
import {
  abs,
  atan,
  flow3D,
  frac,
  guard,
  inked,
  ln,
  mul,
  par,
  point,
  root,
  sq,
  toggle,
  variable,
} from "./kit";
import { probeArrows3D, type ProbeArrow } from "./probe";
import type { GalleryPreset, SceneItem } from "./types";

const { raw } = String;
const { obj, surface } = inked("#2c3646");

/** The six faces of a box from `lo` to `hi`. */
function box(
  key: string,
  lo: string[],
  hi: string[],
  colorLatex: string
): SceneItem[] {
  return [0, 1, 2].flatMap((a) =>
    [0, 1].map((side) => {
      const other = [0, 1, 2].filter((j) => j !== a);
      const p = ["", "", ""];
      p[a] = (side ? hi : lo)[a];
      p[other[0]] = "u";
      p[other[1]] = "v";
      return surface(
        key + a + side,
        p,
        [lo[other[0]], hi[other[0]]],
        [lo[other[1]], hi[other[1]]],
        { color: "#999999", colorLatex }
      );
    })
  );
}
const signColor = (q: string) =>
  raw`\left\{${q}>0:\operatorname{rgb}(189,75,50),${q}<0:\operatorname{rgb}(36,106,163),\operatorname{rgb}(119,119,119)\right\}`;
const atProbe = (s: string) =>
  ["x", "y", "z"].reduce((s, a) => renameIdentifier(s, a, `p_{${a}}`), s);

/** The field's three components, outside the magnet. */
function barField() {
  // Integrated charged-face exterior field of a uniformly magnetized rectangular prism.
  const face = (X: string, axis: number) =>
    [1, -1]
      .flatMap((j) =>
        [1, -1].map((k) => {
          const Y = `y+${j}b`;
          const Z = `z+${k}c`;
          const rr = root(`${sq(X)}+${sq(Y)}+${sq(Z)}`);
          const val =
            axis === 0
              ? atan(frac(mul(Y, Z), mul(X, rr)))
              : ln(`${axis === 1 ? Z : Y}+${rr}`);
          return mul(String((axis === 0 ? 1 : -1) * j * k), val);
        })
      )
      .join("+");
  // On the extension of an x face the normal face integral tends to zero outside its rectangle.
  const logPair = (h: string, lo: string, hi: string) =>
    raw`\left\{${h}=0:\operatorname{sign}${par(hi)}${ln(abs(frac(hi, lo)))},${ln(`${hi}+${root(`${h}+${sq(hi)}`)}`)}-${ln(`${lo}+${root(`${h}+${sq(lo)}`)}`)}\right\}`;
  const F = (X: string, axis: number) =>
    axis === 0
      ? raw`\left\{${X}=0:0,${face(X, axis)}\right\}`
      : [1, -1]
          .map((j) =>
            mul(
              String(-j),
              axis === 1
                ? logPair(`${sq(X)}+${sq(`y+${j}b`)}`, `z-c`, `z+c`)
                : logPair(`${sq(X)}+${sq(`z+${j}c`)}`, "y-b", "y+b")
            )
          )
          .join("+");
  return [0, 1, 2].map((a) => mul("p", `${F("x-a", a)}-${par(F("x+a", a))}`));
}

function build(): { space: GalleryPreset["space"]; tint: string } {
  const field = barField();
  const valid = raw`\max${par(`${frac(abs("x"), "a")},${frac(abs("y"), "b")},${frac(abs("z"), "c")}`)}>1`;
  const probe = point("p_{x}", "p_{y}", "p_{z}");
  const arrows: ProbeArrow[] = [
    {
      key: "barmagnetnet",
      vector: point(...field.map(atProbe)),
      toggle: "s_{net}",
      name: raw`\vec{B}`,
      color: "#243b7a",
      nameColor: "#243b7a",
    },
  ];
  const scene: SceneItem[] = [
    ...["-p", "p"].flatMap((pole, i) => {
      const color = `C_{bar${i}vt}`;
      return [
        obj(`color${i}`, `${color}=${signColor(pole)}`, { hidden: true }),
        ...box(
          `bar${i}`,
          [i === 0 ? "-a" : "0", "-b", "-c"],
          [i === 0 ? "0" : "a", "b", "c"],
          color
        ),
      ];
    }),
    obj("probe", probe, {
      points: true,
      pointSize: 4,
      color: "#222222",
      drag3d: ["p_{x}", "p_{y}", "p_{z}"],
      explains: true,
    }),
    ...probeArrows3D({
      at: probe,
      gain: "s_{arrow}",
      names: "s_{names}",
      damp: "s_{damp}",
      reach: 2.5,
      valid: atProbe(valid),
      dimensions: 3,
      arrows,
    }),
  ];
  return {
    tint: guard(valid, root(field.map(sq).join("+"))),
    space: {
      blurb:
        "One bar magnet, uniformly magnetised along x, and its exact field outside. Red is north and blue south, swapped by a negative p. Drag the probe to read the field.",
      xLatex: guard(valid, field[0]),
      yLatex: guard(valid, field[1]),
      zLatex: guard(valid, field[2]),
      variables: [
        variable("a", 1.5, 0.5, 3),
        variable("b", 0.4, 0.2, 0.8),
        variable("c", 0.4, 0.2, 0.8),
        variable("p", 1, -2, 2),
        variable("p_{x}", 2.5, -9, 9, 0.05),
        variable("p_{y}", 1.5, -9, 9, 0.05),
        variable("p_{z}", 0.6, -5, 5, 0.05),
        variable("s_{arrow}", 1, 0, 20),
        toggle("s_{net}", 1, "Field arrow"),
        toggle("s_{names}", 0, "Names"),
        toggle("s_{damp}", 1, "Damped lengths"),
      ],
      groups: [],
      scene,
      seedLatex: guard(valid, "1"),
      look: flow3D({ speed: 0.18, density: 0.4, normalize: true }),
    },
  };
}

export const BAR_MAGNET_3D = build();
