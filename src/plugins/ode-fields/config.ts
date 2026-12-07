import type { ConfigItem } from "..";
export interface Settings {
  spacing: number;
  length: number;
  opacity: number;
  lineWidth: number;
  tolerance: number;
  slopeLimit: number;
  throughVertical: boolean;
  marks: "slope" | "arrows";
  speedLength: boolean;
  speedColor: boolean;
  // Also each row's own, through its pencil (row-settings.ts); a row's
  // "Use for all" makes its settings these defaults.
  curveWidth: number;
  show: "both" | "curves" | "field";
  heatOpacity: number;
  scale: "auto" | "pinned";
  symmetric: boolean;
  start: "dashed" | "hidden";
  solver: "auto" | "rk4" | "cn" | "etdrk4" | "godunov";
}
export const config = [
  {
    type: "number",
    key: "spacing",
    default: 32,
    // Down to 4 px, a mark every few pixels, for a field as dense as a
    // texture (Rafael, 2026-12-05). The draw keeps its time budget; past it
    // the row says so.
    min: 4,
    max: 80,
    step: 1,
    variant: "range",
  },
  {
    type: "number",
    key: "length",
    default: 16,
    min: 4,
    max: 32,
    step: 1,
    variant: "range",
  },
  {
    type: "number",
    key: "opacity",
    default: 0.6,
    min: 0.1,
    max: 1,
    step: 0.05,
    variant: "range",
  },
  {
    type: "number",
    key: "lineWidth",
    default: 1.5,
    min: 0.5,
    max: 4,
    step: 0.5,
    variant: "range",
  },
  {
    type: "number",
    key: "tolerance",
    default: 7,
    min: 4,
    max: 10,
    step: 1,
    variant: "range",
  },
  {
    type: "number",
    key: "slopeLimit",
    default: 32,
    min: 4,
    max: 256,
    step: 4,
    variant: "number",
  },
  {
    type: "boolean",
    key: "throughVertical",
    default: true,
  },
  {
    key: "marks",
    type: "segmented-options",
    options: [
      { name: "slope", i18nKey: "ode-fields-opt-marks-slope" },
      { name: "arrows", i18nKey: "ode-fields-opt-marks-arrows" },
    ],
    default: "slope",
  },
  {
    type: "boolean",
    key: "speedLength",
    default: false,
  },
  {
    type: "boolean",
    key: "speedColor",
    default: false,
  },
  {
    type: "number",
    key: "curveWidth",
    default: 2.5,
    min: 0.5,
    max: 8,
    step: 0.5,
    variant: "range",
  },
  {
    key: "show",
    type: "segmented-options",
    options: [
      { name: "both", i18nKey: "ode-fields-opt-show-both" },
      { name: "curves", i18nKey: "ode-fields-opt-show-curves" },
      { name: "field", i18nKey: "ode-fields-opt-show-field" },
    ],
    default: "both",
  },
  {
    type: "number",
    key: "heatOpacity",
    default: 0.85,
    min: 0.2,
    max: 1,
    step: 0.05,
    variant: "range",
  },
  {
    key: "scale",
    type: "segmented-options",
    options: [
      { name: "auto", i18nKey: "ode-fields-opt-scale-auto" },
      { name: "pinned", i18nKey: "ode-fields-opt-scale-pinned" },
    ],
    default: "auto",
  },
  {
    type: "boolean",
    key: "symmetric",
    default: false,
  },
  {
    key: "start",
    type: "segmented-options",
    options: [
      { name: "dashed", i18nKey: "ode-fields-opt-start-dashed" },
      { name: "hidden", i18nKey: "ode-fields-opt-start-hidden" },
    ],
    default: "dashed",
  },
  {
    key: "solver",
    type: "segmented-options",
    options: [
      { name: "auto", i18nKey: "ode-fields-opt-solver-auto" },
      { name: "rk4", i18nKey: "ode-fields-opt-solver-rk4" },
      { name: "cn", i18nKey: "ode-fields-opt-solver-cn" },
      { name: "etdrk4", i18nKey: "ode-fields-opt-solver-etdrk4" },
      { name: "godunov", i18nKey: "ode-fields-opt-solver-godunov" },
    ],
    default: "auto",
  },
] satisfies ConfigItem[];
