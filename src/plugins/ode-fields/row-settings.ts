/**
 * One row's own settings: what the pencil beside the row changes.
 *
 * The plugin's settings stay the defaults. A row stores only what it
 * changed, in the graph's `dsm-metadata` note under the row's id, so the
 * settings are saved, shared and duplicated with the graph and undone with
 * Desmos's undo. Reset deletes them, rather than copying today's defaults
 * in, so a row that was never changed follows the defaults when they change.
 *
 * What comes back from a saved graph is checked here, as anything typed
 * into a shared note could be anything: a number out of range is pulled
 * into it, a word that is not one of the choices is dropped.
 */
import type { Settings } from "./config";
import { config } from "./config";

export interface RowSettings {
  /** First-order ODEs and systems: the field, the curves, or both. */
  show?: "both" | "curves" | "field";
  marks?: Settings["marks"];
  spacing?: number;
  length?: number;
  opacity?: number;
  lineWidth?: number;
  curveWidth?: number;
  speedLength?: boolean;
  speedColor?: boolean;
  tolerance?: number;
  slopeLimit?: number;
  throughVertical?: boolean;
  /** Curves are traced over this x range instead of a screen past each edge. */
  xFrom?: number;
  xTo?: number;
  /** The row line's view, such as Phase plane or x–t heatmap. */
  view?: string;
  /** PDE colours: by what is on screen, or held between lo and hi. */
  scale?: "auto" | "pinned";
  lo?: number;
  hi?: number;
  /** PDE colours centred on 0, whether automatic or pinned. */
  symmetric?: boolean;
  /** PDE colours' opacity. */
  heatOpacity?: number;
  /** A PDE on a line: the start, u(x, 0), dashed or hidden. */
  start?: "dashed" | "hidden";
}

export type Resolved = Settings &
  Required<
    Pick<
      RowSettings,
      "show" | "curveWidth" | "heatOpacity" | "scale" | "symmetric" | "start"
    >
  > &
  Pick<RowSettings, "xFrom" | "xTo" | "lo" | "hi" | "view">;

/** The settings a row adds to the plugin's, and their defaults. */
export const ROW_DEFAULTS = {
  show: "both",
  curveWidth: 2.5,
  heatOpacity: 0.85,
  scale: "auto",
  symmetric: false,
  start: "dashed",
} as const;

export const CURVE_WIDTH = { min: 0.5, max: 8, step: 0.5 };
export const HEAT_OPACITY = { min: 0.2, max: 1, step: 0.05 };

const CHOICES: Partial<Record<keyof RowSettings, readonly string[]>> = {
  show: ["both", "curves", "field"],
  marks: ["slope", "arrows"],
  scale: ["auto", "pinned"],
  start: ["dashed", "hidden"],
};

/** Ranges from the plugin's own settings, so the two never disagree. */
function rangeOf(key: keyof RowSettings) {
  if (key === "curveWidth") return CURVE_WIDTH;
  if (key === "heatOpacity") return HEAT_OPACITY;
  const item = config.find((c) => c.key === key);
  return item && item.type === "number"
    ? { min: item.min, max: item.max, step: item.step }
    : undefined;
}

/** A saved row's settings, checked: anything not understood is dropped. */
export function validRowSettings(raw: unknown): RowSettings {
  const out: Record<string, unknown> = {};
  if (!raw || typeof raw !== "object") return out;
  for (const [key, value] of Object.entries(raw as Record<string, unknown>)) {
    const k = key as keyof RowSettings;
    const choices = CHOICES[k];
    if (choices) {
      if (typeof value === "string" && choices.includes(value)) out[k] = value;
      continue;
    }
    switch (k) {
      case "speedLength":
      case "speedColor":
      case "throughVertical":
      case "symmetric":
        if (typeof value === "boolean") out[k] = value;
        break;
      case "view":
        if (typeof value === "string" && value.length < 40) out[k] = value;
        break;
      case "xFrom":
      case "xTo":
      case "lo":
      case "hi":
        if (typeof value === "number" && Number.isFinite(value)) out[k] = value;
        break;
      default: {
        const range = rangeOf(k);
        if (range && typeof value === "number" && Number.isFinite(value))
          out[k] = Math.min(range.max, Math.max(range.min, value));
      }
    }
  }
  // A range the wrong way round, or empty, is no range.
  if (
    typeof out.xFrom === "number" &&
    typeof out.xTo === "number" &&
    !(out.xFrom < out.xTo)
  ) {
    delete out.xFrom;
    delete out.xTo;
  }
  if (
    typeof out.lo === "number" &&
    typeof out.hi === "number" &&
    !(out.lo < out.hi)
  ) {
    delete out.lo;
    delete out.hi;
  }
  return out as RowSettings;
}

/** The plugin's settings with a row's own on top. */
export function resolve(global: Settings, row: RowSettings): Resolved {
  return { ...global, ...ROW_DEFAULTS, ...row };
}

/**
 * `over` changed by `change`: a value equal to the default it would fall
 * back to is removed, so the row keeps only what really differs.
 */
export function withChange(
  global: Settings,
  over: RowSettings,
  change: RowSettings
): RowSettings {
  const next: Record<string, unknown> = { ...over };
  const defaults: Record<string, unknown> = { ...global, ...ROW_DEFAULTS };
  for (const [key, value] of Object.entries(change)) {
    // eslint-disable-next-line @typescript-eslint/no-dynamic-delete
    if (value === undefined || value === defaults[key]) delete next[key];
    else next[key] = value;
  }
  return validRowSettings(next);
}

/**
 * The colour range for values from lo to hi on screen: held at the row's
 * own when pinned, then centred on 0 when symmetric. The two are separate:
 * a pinned range can be symmetric or not.
 */
export function colourRange(
  s: Pick<Resolved, "scale" | "lo" | "hi" | "symmetric">,
  lo: number,
  hi: number
): [number, number] {
  let [a, b] =
    s.scale === "pinned" && s.lo !== undefined && s.hi !== undefined
      ? [s.lo, s.hi]
      : [lo, hi];
  if (s.symmetric) {
    const m = Math.max(Math.abs(a), Math.abs(b));
    [a, b] = [-m, m];
  }
  if (!(b > a)) b = a + 1;
  return [a, b];
}
