import type { PaletteID } from "../palettes";

/**
 * The drawing settings a gallery entry may carry.
 *
 * A subset, and deliberately a small one: every name here means the same thing
 * in both plugins' own settings, so each can spread it into its own without a
 * translation table. Anything that exists in only one of them is that plugin's
 * business and does not belong in a shared list of pictures.
 */
export interface GalleryLook {
  particleCount: number;
  speed: number;
  trailPersistence: number;
  dropRate: number;
  opacity: number;
  pointSize: number;
  glow: number;
  normalizeSpeed: boolean;
}

/**
 * The shelves the presets window groups them on: what kind of picture each
 * is, which is how someone browsing for one thinks of it. The physics is
 * shelved by AP course, since that is how a physics teacher looks for it.
 */
export type GalleryCategory = "space" | "fluids" | "chaos" | "ap2";

export const GALLERY_CATEGORIES: readonly {
  id: GalleryCategory;
  label: string;
}[] = [
  { id: "space", label: "Space" },
  { id: "fluids", label: "Fluids" },
  { id: "chaos", label: "Chaos" },
  { id: "ap2", label: "AP Physics 2" },
];

/**
 * A number a preset's field is written in terms of — a charge, a current, a
 * distance — loaded into the graph as a slider, so the field can be set to a
 * problem's numbers and redrawn as they change. A name the graph already
 * defines is left as the graph has it.
 */
export interface GalleryVariable {
  /** Desmos LaTeX: a letter, optionally subscripted, e.g. `q_{1}`. */
  name: string;
  value: number;
  min: number;
  max: number;
  step?: number;
  /**
   * A switch rather than a quantity: 0 or 1, shown as a checkbox with this
   * label, for what the preset's objects show — an arrow, the names.
   */
  toggle?: string;
  /**
   * Listed in the presets window only while another of the preset's
   * variables is at least this: the sliders of a charge the count leaves
   * out stay in the graph, where the field reads them, but out of the way.
   */
  shownWhen?: { name: string; atLeast: number };
  /** The `SceneGroup` whose folder the slider goes in. */
  group?: string;
}

/**
 * One part of a preset's picture, as a folder of its own in the expression
 * list: the charges, the probe, the field lines. Its folder's icon shows and
 * hides that part, and is kept in step with `toggle`, the switch the presets
 * window shows for it, so the two never disagree (Rafael, 2026-11-09: "so
 * you can interact with individual parts better without having to look at
 * the technical side"). A preset's hidden helpers go in a folded folder of
 * their own at the end.
 */
export interface SceneGroup {
  id: string;
  title: string;
  /** The 0/1 variable that switches this part on: its folder's icon. */
  toggle?: string;
  /** Folded when written: a long list of sliders. */
  collapsed?: boolean;
}

/**
 * One of the Desmos objects a preset draws with its field: a charge, a probe
 * and its arrows, exact field lines. Desmos draws these, so they are crisp,
 * shaded, editable and shareable; the field's particles flow round them.
 * Written in the preset's variables, and hidden helpers alongside.
 */
export interface SceneItem {
  /** Unique in the preset; the end of the item's id in the graph. */
  key: string;
  /**
   * Part of the explanation rather than the scene: a probe, its arrows and
   * names, exact field lines, equipotentials. Majestic mode hides these and
   * keeps the rest, the solids that make the field.
   */
  explains?: boolean;
  /** The `SceneGroup` whose folder it goes in; a hidden helper's default. */
  group?: string;
  latex: string;
  /** A row of words instead of an object: what the preset does, on the graph. */
  note?: string;
  color?: string;
  /** A named colour the graph defines, e.g. one that follows a sign. */
  colorLatex?: string;
  hidden?: boolean;
  lines?: boolean;
  points?: boolean;
  lineWidth?: number;
  lineOpacity?: number | string;
  lineStyle?: "SOLID" | "DASHED" | "DOTTED";
  /** A number, or Desmos LaTeX for one. */
  pointSize?: number | string;
  /** Which ways a point drags, where Desmos's own guess is not the one. */
  dragMode?: "X" | "Y" | "XY";
  /** The action a click on it runs, in Desmos LaTeX. */
  click?: string;
  /** A number, or Desmos LaTeX for one, e.g. a handle that hides itself. */
  pointOpacity?: number | string;
  fill?: boolean;
  fillOpacity?: number;
  /** A label at the point, Desmos LaTeX between backticks for maths. */
  label?: string;
  labelSize?: number;
  /** Where the label sits from its point; Desmos's own placement if absent. */
  labelOrientation?: "above" | "above_right" | "right" | "below" | "center";
  /** The range of t, for a curve in t. */
  domain?: readonly [string, string];
  /** The ranges of u and v, for a surface in u and v on Desmos 3D. */
  domainU?: readonly [string, string];
  domainV?: readonly [string, string];
  /**
   * On Desmos 3D, which draws no labels: a name the plugin draws itself at
   * this item's point, a definition `N=(…)`, undefined while hidden.
   */
  name3d?: { label: string; color: string };
  /**
   * On Desmos 3D, where points cannot be dragged: the three sliders this
   * point is made of, which dragging it moves.
   */
  drag3d?: readonly [string, string, string];
  /** Draggable only while this variable is at least this, e.g. a count. */
  drag3dWhen?: { name: string; atLeast: number };
  /**
   * The colour in Majestic, where the paper is dark: ink that reads on
   * paper (a grey ground, a dark wall) disappears there.
   */
  majesticColor?: string;
}

/**
 * Numbers a preset's field reads that move with the clock — where its
 * bodies are, how fast they go — worked out on the CPU once a frame and
 * handed to the shader as uniforms, like a slider's value.
 *
 * For anything whose motion is a function of t alone: written into the
 * field as a formula in t instead, every particle would work it out again
 * in every term (see gallery/orbits.ts for what that cost).
 */
export interface ClockParameters {
  /** Desmos names: a letter with a subscript, e.g. `S_{x1}`. */
  names: readonly string[];
  /**
   * Their values at time t, in the order of `names`. `read` gives a slider of
   * the preset's own its value now.
   */
  at: (t: number, read: (name: string) => number) => readonly number[];
  /**
   * Worked out from the sliders alone, so the clock need not run for them:
   * what is too much for the shader to work out at every particle.
   */
  still?: boolean;
}

/** The graph's ticker, for a preset whose rows act by themselves. */
export interface PresetTicker {
  handlerLatex: string;
  minStepLatex: string;
  /** A name only this preset defines, which tells its ticker from another's. */
  owner: string;
}

export interface GalleryPreset {
  /** Owned native scene scalar advanced by the plugin clock (no graph ticker). */
  sceneTime?: string;
  id: string;
  name: string;
  category: GalleryCategory;
  /**
   * For an AP preset, the unit of its course's CED it teaches: its order on
   * the shelf, which follows the course.
   */
  apUnit?: number;
  /** What it is, in one line, under the name. */
  blurb: string;
  /**
   * What it is for: the one idea someone should leave with. Every preset
   * has one (see takeaways.ts), shown while it is loaded.
   */
  takeaway?: string;
  xLatex: string;
  yLatex: string;
  palette: PaletteID;
  /** Applied over whatever the caller's defaults are. */
  flow?: Partial<GalleryLook>;
  /** Half-width of the square the field is framed in. */
  extent?: number;
  /** How fast the clock runs, for the ones that move. */
  timeSpeed?: number;
  /** The dark it is drawn on. Defaults to a near-black blue. */
  backdrop?: string;
  /**
   * Where the 2D flow's particles are born, a chance from 0 to 1 over x and
   * y: the matter the field carries. Designed for Desmos's default view,
   * about ±10. Absent, they are born everywhere.
   */
  seedLatex?: string;
  /** A black hole at the origin, with this horizon radius. */
  lensHorizon?: number;
  /** The numbers the field is written in, loaded as sliders. */
  variables?: readonly GalleryVariable[];
  /** The Desmos objects drawn with the field, loaded beside its variables. */
  scene?: readonly SceneItem[];
  /**
   * The folders the variables and the scene go in, in order. Absent, all
   * go in one folder, the field's variables.
   */
  groups?: readonly SceneGroup[];
  /** The title of the folder of its Desmos arrows, if not the usual. */
  arrowsTitle?: string;
  /**
   * The same field and tint as Desmos works them out quickest, for the arrows
   * it draws itself. The shader's form writes out every charge there could be;
   * Desmos sums a list of the ones there are. 2D only.
   */
  desmosForm?: { xLatex: string; yLatex: string; latex: string };
  /**
   * Drawn on the graph paper, as a textbook figure is: no dark backdrop, and
   * the flow faint and under Desmos's objects, which carry the picture.
   */
  onPaper?: boolean;
  /**
   * Field lines of the point charges (`point-charges.ts`), traced by the
   * plugin as the charges move and written into the scene's `linesx` and
   * `linesy` lists; see `charge-lines.ts`. 2D only.
   */
  chargeLines?: { radius: number; extent: number };
  /** Numbers that move with the clock, worked out each frame. */
  clockParameters?: ClockParameters;
  /** What its rows do by themselves, on the 2D calculator. */
  ticker?: PresetTicker;
  /**
   * Its rows draw the field, so in Explanatory mode the plugin draws none
   * over them, and writes no arrows of its own to the graph. 2D only.
   */
  drawsField?: boolean;
  /**
   * The part of the paper it is laid out on, shown when it is loaded, without
   * axes or grid: a preset with buttons on the graph needs them in sight.
   */
  view?: { x: number; y: number; halfWidth: number; halfHeight: number };
  /**
   * Other versions of this preset, one of which is shown at a time: the
   * three-body crash plays a different crash each time it is chosen
   * (Rafael, 2026-11-08). `build` is called when a version is first
   * chosen, so none is worked out before it is wanted.
   */
  variants?: {
    count: number;
    build: (index: number) => Partial<GalleryPreset>;
  };
  /** The speed the 2D colour ramp spans, where Auto's would not suit. */
  colorScale?: number;
  /** One colour rather than a ramp, for the 2D flow. */
  fixedColor?: string;
  /**
   * What the particles are coloured by instead of their speed: a formula,
   * such as the charges' potential, through the palette from its negative
   * end to its positive, `scale` three quarters of the way out. `latex3d` is
   * the same quantity on Desmos 3D.
   */
  tint?: { latex: string; latex3d: string; scale: number };
  /**
   * What the flow's colour means, for the legend: the quantity, and what its
   * two ends (and, for a signed one, its middle) stand for. Every preset has
   * one, so no colour is decoration.
   */
  meaning?: ColorMeaning;
  /**
   * The palette in Majestic mode, on the dark, where the explanatory one is
   * for the graph paper: the same quantity, coloured to glow.
   */
  majesticPalette?: PaletteID;
  /**
   * The same picture on Desmos 3D: the field with a third component, and
   * what is different about it in a box. Every preset has one, so loading a
   * preset on /3d never gives a field that lies flat by accident.
   */
  space: {
    blurb: string;
    xLatex: string;
    yLatex: string;
    zLatex: string;
    /**
     * Where the flow's particles are born, a chance from 0 to 1: the matter
     * the field carries. A disk is a thin seed in a rotating field, not a
     * field that happens to look thin; absent, they are born everywhere.
     */
    seedLatex?: string;
    /** A black hole at the origin bending light, with this horizon radius. */
    lensHorizon?: number;
    /** The numbers the 3D field is written in, where they differ. */
    variables?: readonly GalleryVariable[];
    /** The Desmos 3D objects drawn with the field. */
    scene?: readonly SceneItem[];
    /** Their folders on Desmos 3D, where they differ. */
    groups?: readonly SceneGroup[];
    /** Numbers that move with the clock, for the 3D field. */
    clockParameters?: ClockParameters;
    /** How the 3D flow is drawn, over the caller's defaults. */
    look?: Partial<SpaceLook>;
  };
}

/**
 * The 3D flow's drawing settings a gallery entry may carry. Designed for
 * Desmos 3D's default box, ±5 on each axis, which is where a preset is
 * loaded unless the user has moved it.
 */
export interface SpaceLook {
  /** The 3D picture's own palette, where it differs from the 2D one. */
  palette: PaletteID;
  particles: number;
  /** Box half-widths per second. */
  speed: number;
  trail: number;
  lifetime: number;
  opacity: number;
  glow: number;
  normalizeSpeed: boolean;
  absorb: boolean;
  colorMode: "speed" | "fixed";
  fixedColor: string;
  backdrop: string;
  backdropOpacity: number;
  /**
   * The field strength the flow's speed and colours are measured against,
   * where Auto's would not suit. A particle moves at speed × |F| / scale
   * box half-widths a second, so a scale of (the box's half-width × speed)
   * runs the particles on the same clock as `t`: what a picture needs whose
   * matter rides along with something the clock moves.
   */
  scale: number;
}

/** The dark these are drawn on where a preset does not name its own. */
export const GALLERY_DEFAULT_BACKDROP = "#0d1020";

/** What a preset's colour stands for, read by the legend. */
export interface ColorMeaning {
  quantity: string;
  low: string;
  high: string;
  /** For a signed quantity coloured both ways from zero: what zero is. */
  zero?: string;
  /**
   * For a tint of one sign only, the half of the palette it uses: a field's
   * strength is never negative, a gravitational potential never positive.
   */
  half?: "upper" | "lower";
}

/**
 * How presets are shown: Majestic, the field as a moving picture on the
 * dark with its solids; Explanatory, the textbook figure on graph paper,
 * with its probe, arrows and exact lines.
 */
export type DemoMode = "majestic" | "explanatory";
