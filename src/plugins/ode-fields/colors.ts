import { BANDS } from "./desmos3d";

const STOPS = BANDS.map((hex) =>
  [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16))
);

/**
 * A value in [0, 1] as the cool-to-warm colour the 3D surfaces use (BANDS),
 * smoothly: blue low, grey middle, red high. One scale for the heatmap, the
 * characteristics' colour and the 3D bands, so the three pictures agree.
 */
export function heatColor(w: number): [number, number, number] {
  const p =
    Math.max(0, Math.min(1, Number.isFinite(w) ? w : 0.5)) * (STOPS.length - 1);
  const i = Math.min(STOPS.length - 2, Math.floor(p));
  const f = p - i;
  const [a, b] = [STOPS[i], STOPS[i + 1]];
  return [0, 1, 2].map((k) => Math.round(a[k] + f * (b[k] - a[k]))) as [
    number,
    number,
    number,
  ];
}

export const css = ([r, g, b]: [number, number, number]) =>
  `rgb(${r},${g},${b})`;
