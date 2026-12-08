/**
 * The pencil's menu for a vector or vector-field row: how it is written,
 * where it is drawn from, how it follows a curve, and for a field whether it
 * is drawn as arrows or as flow.
 *
 * The same panel as the ODE rows' pencil (ode-fields/row-menu.ts), and with
 * its look: rows are where these features now live (Rafael, 2026-12-07),
 * and every row's settings sit behind one pencil. It stands beside the
 * expression list rather than in the row, which the list clips and
 * recycles. Each choice is saved with the row at once, in its metadata.
 */
import type VectorRows from ".";
import type { LineInfo } from "./RowLine";
import type { ArrowColor, Direction, Length } from "./placement";
import type { Form } from "./syntax";

type Option<T> = [T, string, string];

export const FORMS: Option<Form>[] = [
  ["angles", "⟨ ⟩", "Write it as ⟨a, b, c⟩"],
  ["matrix", "Row [ ]", "Write it as a one-row matrix [a b c]"],
  [
    "column",
    "Column [ ]",
    "Write it as a one-column matrix, a above b above c",
  ],
  ["hats", "î ĵ k̂", "Write it as a sum of unit vectors: a î + b ĵ + c k̂"],
];

const DIRECTIONS: Option<Direction>[] = [
  ["typed", "As typed", "Points the way its components say"],
  ["tangent", "Tangent", "Along the curve, the way it runs"],
  ["normal", "Normal", "Across the curve, a quarter turn left of the tangent"],
  [
    "acceleration",
    "Acceleration",
    "The curve's second derivative there: how its velocity is changing",
  ],
];

const LENGTHS: Option<Length>[] = [
  ["typed", "Typed length", "As long as the vector typed"],
  ["unit", "Unit", "One unit long"],
  [
    "derivative",
    "Derivative",
    "As long as the derivative it comes from: the velocity, or the acceleration",
  ],
];

const DRAWS: Option<"arrows" | "flow">[] = [
  ["arrows", "Arrows", "Draw the field as arrows"],
  [
    "flow",
    "Flow",
    "Draw the field as particles flowing along it. One field flows at a time: choosing it here gives any other its arrows back",
  ],
];

const ARROW_LENGTHS: Option<"direction" | "magnitude">[] = [
  ["direction", "Direction", "Every arrow the same length: only the direction"],
  [
    "magnitude",
    "Magnitude",
    "As long as the vector, compressed logarithmically when lengths span orders of magnitude",
  ],
];

const ARROW_COLORS: Option<ArrowColor>[] = [
  ["row", "Row colour", "The row's own colour"],
  [
    "magnitude",
    "Magnitude",
    "Blue for the smallest vectors, red for the largest",
  ],
  [
    "direction",
    "Direction",
    "A hue for each direction, round the colour wheel",
  ],
];

const ARROW_OPACITIES: Option<"solid" | "magnitude">[] = [
  ["solid", "Solid", "Every arrow fully drawn"],
  ["magnitude", "Magnitude", "Small vectors fade, large ones stand out"],
];

export class VectorRowMenu {
  private readonly root = document.createElement("div");
  private shown = "";
  private readonly onKey = (e: KeyboardEvent) => {
    if (e.key === "Escape") {
      e.stopPropagation();
      this.plugin.closeMenu();
      this.pencil()?.focus();
    }
  };
  private readonly onPointer = (e: PointerEvent) => {
    const target = e.target as Node;
    if (this.root.contains(target)) return;
    if ((target as Element).closest?.(`[data-vr-pencil]`)) return;
    this.plugin.closeMenu();
  };
  private readonly onMove = () => this.position();

  constructor(
    private readonly plugin: VectorRows,
    readonly id: string,
    private anchor: HTMLElement
  ) {
    this.root.className = "dsm-ode-menu dsm-vr-menu";
    this.root.setAttribute("role", "dialog");
    document.body.appendChild(this.root);
    document.addEventListener("keydown", this.onKey, true);
    document.addEventListener("pointerdown", this.onPointer, true);
    window.addEventListener("resize", this.onMove);
    document.addEventListener("scroll", this.onMove, true);
    this.render();
    this.root.querySelector<HTMLElement>("button")?.focus();
  }

  destroy() {
    document.removeEventListener("keydown", this.onKey, true);
    document.removeEventListener("pointerdown", this.onPointer, true);
    window.removeEventListener("resize", this.onMove);
    document.removeEventListener("scroll", this.onMove, true);
    this.root.remove();
  }

  /** The row's pencil, which Desmos may have drawn anew since. */
  private pencil() {
    if (!this.anchor.isConnected) {
      const found = document.querySelector<HTMLElement>(
        `[data-vr-pencil="${CSS.escape(this.id)}"]`
      );
      if (found) this.anchor = found;
    }
    return this.anchor.isConnected ? this.anchor : undefined;
  }

  /** Beside the expression list, level with the row. */
  position() {
    const pencil = this.pencil();
    if (!pencil) return;
    const at = pencil.getBoundingClientRect();
    const panel = pencil
      .closest(".dcg-exppanel-outer, .dcg-exppanel")
      ?.getBoundingClientRect();
    const box = this.root.getBoundingClientRect();
    const left = Math.min(
      window.innerWidth - box.width - 8,
      (panel?.right ?? at.right) + 8
    );
    const top = Math.max(
      8,
      Math.min(window.innerHeight - box.height - 8, at.top - 40)
    );
    this.root.style.left = `${Math.max(8, left)}px`;
    this.root.style.top = `${top}px`;
  }

  /** After the graph changed: close if the row has no settings, else show anew. */
  refresh() {
    const info = this.plugin.lineFor(this.id);
    if (info?.form === undefined) {
      this.plugin.closeMenu();
      return;
    }
    // Not while typing a tail: showing anew would lose the typing.
    if (
      this.root.contains(document.activeElement) &&
      document.activeElement instanceof HTMLInputElement
    )
      return;
    if (this.signature(info) !== this.shown) this.render();
  }

  private signature(info: LineInfo) {
    return JSON.stringify([
      info.label,
      info.form,
      info.draw,
      info.arrows,
      info.attached,
      info.direction,
      info.length,
      this.plugin.tailOf(this.id),
      this.plugin.rowNumber(this.id),
    ]);
  }

  private render() {
    const info = this.plugin.lineFor(this.id);
    if (info?.form === undefined) return;
    this.shown = this.signature(info);
    const name = `Row ${this.plugin.rowNumber(this.id)} · ${info.label}`;
    this.root.setAttribute("aria-label", `${name} settings`);
    this.root.replaceChildren();

    const header = el("header", "dsm-ode-menu-head");
    header.append(el("span", "", name));
    const close = el("button", "dsm-ode-menu-close", "×");
    close.title = "Close";
    close.setAttribute("aria-label", "Close");
    close.onclick = () => {
      this.plugin.closeMenu();
      this.pencil()?.focus();
    };
    header.append(close);
    this.root.append(header);

    const body = el("div", "dsm-ode-menu-body");
    const { id } = this;
    if (info.draw !== undefined)
      body.append(
        seg("Draw as", DRAWS, info.draw, (d) => this.plugin.setDraw(id, d))
      );
    if (info.arrows !== undefined) {
      body.append(
        seg("Arrow length", ARROW_LENGTHS, info.arrows.length, (length) =>
          this.plugin.setArrows(id, { length })
        ),
        seg("Colour", ARROW_COLORS, info.arrows.color, (color) =>
          this.plugin.setArrows(id, { color })
        ),
        seg("Opacity", ARROW_OPACITIES, info.arrows.opacity, (opacity) =>
          this.plugin.setArrows(id, { opacity })
        )
      );
    }
    body.append(
      seg("Written as", FORMS, info.form, (f) => this.plugin.setForm(id, f))
    );
    if (info.attached !== undefined) {
      const on = el("div", "dsm-ode-menu-field");
      on.append(el("label", "", "Attached"));
      on.append(el("div", "dsm-ode-menu-hint", info.attached));
      const detach = el("button", "dsm-vr-menu-button", "Detach");
      detach.title = "Take the vector off the curve, its tail staying put";
      detach.onclick = () => this.plugin.detach(id);
      on.append(detach);
      body.append(on);
      body.append(
        seg("Points", DIRECTIONS, info.direction ?? "typed", (d) =>
          this.plugin.setDirection(id, d)
        )
      );
      if ((info.direction ?? "typed") !== "typed")
        body.append(
          seg("Length", LENGTHS, info.length ?? "typed", (l) =>
            this.plugin.setLength(id, l)
          )
        );
    } else if (info.label === "Vector") {
      body.append(this.tail());
    }
    this.root.append(body);
    this.position();
  }

  /** Where a free vector's tail is, typed; dragging it does the same. */
  private tail() {
    const field = el("div", "dsm-ode-menu-field");
    field.append(el("label", "", "Tail"));
    const line = el("div", "dsm-ode-menu-pair");
    const tail = this.plugin.tailOf(this.id);
    const axes = tail.length === 3 ? ["x", "y", "z"] : ["x", "y"];
    const boxes = axes.map((axis, i) => {
      const box = document.createElement("input");
      box.type = "number";
      box.step = "any";
      box.value = String(tail[i] ?? 0);
      box.setAttribute("aria-label", `Tail ${axis}`);
      return box;
    });
    // Saved when typed: an empty or unreadable box leaves the tail alone.
    const commit = () => {
      const values = boxes.map((b) => Number(b.value));
      if (
        boxes.every((b) => b.value.trim() !== "") &&
        values.every(Number.isFinite)
      )
        this.plugin.setTail(this.id, values);
    };
    boxes.forEach((box, i) => {
      box.onchange = commit;
      if (i) line.append(el("span", "", ","));
      line.append(box);
    });
    field.append(line);
    field.append(
      el("div", "dsm-ode-menu-hint", "Or drag the tail on the graph.")
    );
    return field;
  }
}

/** A labelled row of choices, one of them on. */
function seg<T>(
  label: string,
  options: Option<T>[],
  current: T,
  choose: (value: T) => void
) {
  const field = el("div", "dsm-ode-menu-field");
  field.append(el("label", "", label));
  const group = el("div", "dsm-ode-menu-seg");
  group.setAttribute("role", "radiogroup");
  group.setAttribute("aria-label", label);
  for (const [value, text, title] of options) {
    const b = el("button", value === current ? "on" : "", text);
    b.title = title;
    b.setAttribute("role", "radio");
    b.setAttribute("aria-checked", String(value === current));
    b.onclick = () => choose(value);
    group.append(b);
  }
  field.append(group);
  return field;
}

function el<K extends keyof HTMLElementTagNameMap>(
  tag: K,
  className: string,
  text?: string
): HTMLElementTagNameMap[K] {
  const node = document.createElement(tag);
  if (className) node.className = className;
  if (text !== undefined) node.textContent = text;
  return node;
}
