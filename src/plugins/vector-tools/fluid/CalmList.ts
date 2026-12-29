import { Paced } from "./Paced";

/**
 * Keeps the expression list from holding up a drag while the fluid runs.
 *
 * Desmos redraws its whole page, two or three times over, for every move of a
 * dragged point: the list, every row's maths and the layout after it. On a
 * slow machine that was nine tenths of a drag, so a dragged solid moved at 7
 * frames a second with the fluid on or off. The graph paper has its own
 * redraw, which this leaves alone, so the solid and the flow still follow the
 * mouse at once. The list follows a few times a second, as often as a
 * twentieth of the time pays for, and always once more after the drag.
 */

/** What this reads of one of DCGView's views. */
interface View {
  update: () => void;
  _childViews?: unknown;
  _element?: unknown;
  thumbEl?: unknown;
  isDragging?: unknown;
}

export interface CalmListHost {
  /** Desmos's outermost view, whose `update` redraws the page. */
  view: () => View | undefined;
  /** What the mouse is dragging, while the fluid runs. */
  dragging: () => "point" | "slider" | undefined;
}

const LIST_INTERVAL_MS = 120;
const LIST_SHARE = 0.05;

export class CalmList {
  private view: View | undefined;
  private original: (() => void) | undefined;
  private wasOwn = false;
  private readonly pace = new Paced(LIST_INTERVAL_MS, LIST_SHARE);
  private late: ReturnType<typeof setTimeout> | undefined;
  private slider: View | undefined;

  constructor(private readonly host: CalmListHost) {}

  attach() {
    if (this.view !== undefined) return;
    const view = this.host.view();
    if (typeof view?.update !== "function") return;
    this.view = view;
    this.original = view.update;
    this.wasOwn = Object.prototype.hasOwnProperty.call(view, "update");
    view.update = this.update;
  }

  detach() {
    const { view, original } = this;
    if (view === undefined || original === undefined) return;
    clearTimeout(this.late);
    const waiting = this.late !== undefined;
    this.late = undefined;
    // Someone may have wrapped it since. Then this stays, and passes through.
    if (view.update === this.update) {
      if (this.wasOwn) view.update = original;
      else delete (view as Partial<View>).update;
    }
    this.view = undefined;
    if (waiting) original.call(view);
  }

  private readonly update = () => {
    const what = this.view === undefined ? undefined : this.host.dragging();
    if (what === undefined) {
      this.slider = undefined;
      this.redraw();
      return;
    }
    if (what === "slider") {
      if (this.slider?.isDragging !== true)
        this.slider = draggedSlider(this.view);
      // Without its thumb to move alone, the list has to follow every move.
      if (this.slider === undefined) {
        this.redraw();
        return;
      }
    }
    if (this.pace.run(() => this.redraw())) return;
    this.slider?.update();
    this.wait();
  };

  /** The last move of a drag may be one that was skipped. */
  private wait() {
    this.late ??= setTimeout(() => {
      this.late = undefined;
      this.view?.update();
    }, LIST_INTERVAL_MS);
  }

  private redraw() {
    clearTimeout(this.late);
    this.late = undefined;
    this.original?.call(this.view);
  }
}

/** The slider whose thumb the mouse holds, found by walking the views. */
export function draggedSlider(root: View | undefined): View | undefined {
  const waiting: unknown[] = [root];
  while (waiting.length > 0) {
    const view = waiting.pop() as View | undefined;
    if (view === undefined || view === null) continue;
    if (view.thumbEl !== undefined && view.isDragging === true) return view;
    if (Array.isArray(view._childViews)) waiting.push(...view._childViews);
    if (typeof view._element === "object") waiting.push(view._element);
  }
  return undefined;
}
