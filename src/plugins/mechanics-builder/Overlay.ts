/**
 * The canvas over the graph paper, and the pointer on it. It draws when it is asked to and at no other
 * time: a machine at rest costs nothing.
 */
import type { Calc } from "#globals";
import type { View } from "./drawing";
import type { Point } from "./model";

const CANVAS_ID = "dsm-mechanics-builder-canvas";
const PAPER = "canvas.dcg-graph-inner";
const BOUNDS = "graphpaperBounds.dsm-mechanics-builder";

export interface Hands {
  /** a press on the paper: true where it is ours, and Desmos is to know nothing of it */
  press: (at: Point) => boolean;
  drag: (at: Point) => void;
  release: () => void;
  /** the pointer passes with nothing pressed: whether there is something to take hold of */
  over: (at: Point) => boolean;
}

export class Overlay {
  private canvas?: HTMLCanvasElement;
  private context?: CanvasRenderingContext2D;
  private parent?: HTMLElement;
  private frame?: number;
  private sizes?: ResizeObserver;
  private pointer?: number;
  private box = { width: 0, height: 0 };

  constructor(
    private readonly calc: Calc,
    private readonly paint: (c: CanvasRenderingContext2D, view: View) => void,
    private readonly hands: Hands
  ) {}

  /** false where there is no paper to draw on (the 3D calculator, for one) */
  start(): boolean {
    if (this.canvas) return true;
    const paper = document.querySelector<HTMLCanvasElement>(PAPER);
    const parent = paper?.parentElement;
    if (!paper || !parent) return false;
    document.getElementById(CANVAS_ID)?.remove();
    const canvas = document.createElement("canvas");
    const context = canvas.getContext("2d");
    if (!context) return false;
    canvas.id = CANVAS_ID;
    canvas.setAttribute("aria-hidden", "true");
    Object.assign(canvas.style, {
      position: "absolute",
      left: "0",
      top: "0",
      width: "100%",
      height: "100%",
      pointerEvents: "none",
    });
    paper.after(canvas);
    this.canvas = canvas;
    this.context = context;
    // the layer that hears the pointer lies beside this canvas, not under it
    this.parent = parent.closest<HTMLElement>(".dcg-grapher") ?? parent;
    const { parent: paperBox } = this;
    this.measure();
    this.sizes = new ResizeObserver(() => {
      this.measure();
      this.request();
    });
    this.sizes.observe(canvas);
    this.calc.observe(BOUNDS, () => this.request());
    // before Desmos hears of it, or a press on a part would move the paper as well
    paperBox.addEventListener("pointerdown", this.onDown, true);
    paperBox.addEventListener("mousedown", this.onOther, true);
    paperBox.addEventListener("touchstart", this.onOther, true);
    paperBox.addEventListener("pointermove", this.onHover);
    return true;
  }

  stop() {
    if (this.frame !== undefined) cancelAnimationFrame(this.frame);
    this.frame = undefined;
    this.sizes?.disconnect();
    this.endPress();
    const { parent } = this;
    if (parent) {
      this.calc.unobserve(BOUNDS);
      parent.removeEventListener("pointerdown", this.onDown, true);
      parent.removeEventListener("mousedown", this.onOther, true);
      parent.removeEventListener("touchstart", this.onOther, true);
      parent.removeEventListener("pointermove", this.onHover);
      parent.style.cursor = "";
    }
    this.canvas?.remove();
    this.canvas = this.context = this.parent = undefined;
  }

  get view(): View {
    const { left, right, bottom, top } =
      this.calc.graphpaperBounds.mathCoordinates;
    return { left, right, bottom, top, ...this.box };
  }

  private measure() {
    const { canvas } = this;
    if (!canvas) return;
    const { width, height } = canvas.getBoundingClientRect();
    const fine = window.devicePixelRatio || 1;
    this.box = { width, height };
    canvas.width = Math.round(width * fine);
    canvas.height = Math.round(height * fine);
  }

  /** one picture, at the next chance; many wishes make one */
  request() {
    if (this.frame !== undefined || !this.canvas) return;
    this.frame = requestAnimationFrame(() => {
      this.frame = undefined;
      this.drawNow();
    });
  }
  drawNow() {
    const { canvas, context } = this;
    if (!canvas || !context || !(this.box.width > 0)) return;
    context.setTransform(1, 0, 0, 1, 0, 0);
    context.clearRect(0, 0, canvas.width, canvas.height);
    context.scale(
      canvas.width / this.box.width,
      canvas.height / this.box.height
    );
    this.paint(context, this.view);
  }

  private at(e: PointerEvent): Point {
    const r = this.canvas!.getBoundingClientRect();
    const v = this.view;
    return [
      v.left + ((e.clientX - r.left) / r.width) * (v.right - v.left),
      v.top - ((e.clientY - r.top) / r.height) * (v.top - v.bottom),
    ];
  }
  private readonly onDown = (e: PointerEvent) => {
    if (e.button !== 0 || this.pointer !== undefined) return;
    // buttons and labels of Desmos over the paper are its own
    if (!(e.target instanceof Element) || !e.target.closest(".dcg-graph-outer"))
      return;
    if (!this.hands.press(this.at(e))) return;
    this.pointer = e.pointerId;
    e.stopPropagation();
    e.preventDefault();
    window.addEventListener("pointermove", this.onMove, true);
    window.addEventListener("pointerup", this.onUp, true);
    window.addEventListener("pointercancel", this.onUp, true);
  };
  /** the mouse and touch events that follow a press of ours */
  private readonly onOther = (e: Event) => {
    if (this.pointer === undefined) return;
    e.stopPropagation();
    if (e.cancelable) e.preventDefault();
  };
  private readonly onMove = (e: PointerEvent) => {
    if (e.pointerId !== this.pointer) return;
    e.stopPropagation();
    this.hands.drag(this.at(e));
  };
  private readonly onUp = (e: PointerEvent) => {
    if (e.pointerId !== this.pointer) return;
    e.stopPropagation();
    this.endPress();
    this.hands.release();
  };
  private endPress() {
    this.pointer = undefined;
    window.removeEventListener("pointermove", this.onMove, true);
    window.removeEventListener("pointerup", this.onUp, true);
    window.removeEventListener("pointercancel", this.onUp, true);
  }
  private readonly onHover = (e: PointerEvent) => {
    if (this.pointer !== undefined || !this.parent) return;
    this.parent.style.cursor = this.hands.over(this.at(e)) ? "grab" : "";
  };
}
