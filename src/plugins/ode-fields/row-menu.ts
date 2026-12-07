/**
 * The pencil's menu: one row's own settings, in tabs fitted to what the row
 * is (the mock-up in docs/mockups/edit-menu).
 *
 * It is a panel of its own beside the expression list, not part of the row:
 * the list clips and recycles its rows, and a menu inside one would be cut
 * off or vanish while scrolling. Every change is saved with the row at
 * once (ODEFields.changeRow) and redraws; a slider saves when let go, so
 * one drag is one step of undo.
 */
import type ODEFields from ".";
import { rangeOf, ROW_ONLY, type RowSettings } from "./row-settings";

export type MenuKind =
  | "ode"
  | "implicit"
  | "ode-higher"
  | "system"
  | "pde-line"
  | "pde-plane"
  | "pde-steady";

type Key = keyof RowSettings;
type Control =
  | {
      type: "seg";
      key: Key;
      label: string;
      options: [string | boolean, string][];
      hint?: string;
    }
  | {
      type: "range";
      key: Key;
      label: string;
      min: number;
      max: number;
      step: number;
      unit?: string;
      hint?: string;
    }
  | {
      type: "pair";
      keys: [Key, Key];
      label: string;
      placeholder: [string, string];
      hint?: string;
    };

const NAMES: Record<MenuKind, string> = {
  ode: "Slope field",
  implicit: "Implicit ODE",
  "ode-higher": "Higher-order ODE",
  system: "System",
  "pde-line": "PDE on a line",
  "pde-plane": "PDE in x and y",
  "pde-steady": "Steady PDE in x and y",
};

function slider(key: Key, label: string, unit?: string): Control {
  const r = rangeOf(key) ?? { min: 0, max: 1, step: 0.1 };
  return {
    type: "range",
    key,
    label,
    min: r.min,
    max: r.max,
    step: r.step,
    unit,
  };
}
const onOff = (key: Key, label: string, hint?: string): Control => ({
  type: "seg",
  key,
  label,
  options: [
    [true, "On"],
    [false, "Off"],
  ],
  hint,
});

/** The tabs for a kind of row, each a list of controls. */
function tabsFor(
  kind: MenuKind,
  s: RowSettings & { scale?: string }
): [string, Control[]][] {
  const marks: Control[] = [
    slider("spacing", "Spacing", " px"),
    slider("length", "Mark length", " px"),
    slider("lineWidth", "Mark width", " px"),
  ];
  const shading: Control[] = [
    slider("opacity", "Field opacity"),
    onOff("speedColor", "Shade by steepness", "Steeper marks darker."),
    onOff("speedLength", "Length by steepness", "Steeper marks longer."),
  ];
  const pinned: Control = {
    type: "pair",
    keys: ["lo", "hi"],
    label: "u from … to …",
    placeholder: ["low", "high"],
    hint: "Both ends, low first.",
  };
  const colours: Control[] = [
    {
      type: "seg",
      key: "scale",
      label: "Colour range",
      options: [
        ["auto", "Automatic"],
        ["pinned", "Pinned"],
      ],
      hint: "Pinned keeps the colours still while t moves.",
    },
    ...(s.scale === "pinned" ? [pinned] : []),
    onOff("symmetric", "Centre on 0", "The same reach above and below 0."),
    slider("heatOpacity", "Opacity"),
  ];
  const range: Control = {
    type: "pair",
    keys: ["xFrom", "xTo"],
    label: "Trace curves for x from … to …",
    placeholder: ["screen", "screen"],
    hint: "Empty: a screen past each edge of the view.",
  };
  const accuracy = slider("tolerance", "Accuracy", " digits");
  const solving: [string, Control[]] = [
    "Solving",
    [
      {
        type: "seg",
        key: "solver",
        label: "Time stepping",
        options: [
          ["auto", "Auto"],
          ["rk4", "RK4"],
          ["cn", "Crank–Nicolson"],
          ["etdrk4", "ETDRK4"],
          ["godunov", "Godunov"],
        ],
        hint: "Auto: Godunov for a row first order in space, where shocks form; otherwise RK4 unless the equation is stiff, then ETDRK4 if the stiff part is linear, or else Crank–Nicolson. The row's status line says which ran.",
      },
    ],
  ];
  switch (kind) {
    case "ode":
    case "implicit":
      return [
        [
          "Look",
          [
            {
              type: "seg",
              key: "show",
              label: "Show",
              options: [
                ["both", "Field and curves"],
                ["curves", "Curves only"],
                ["field", "Field only"],
              ],
              hint:
                kind === "implicit"
                  ? "Curves only skips the slope search in every cell."
                  : undefined,
            },
            ...marks,
            slider("curveWidth", "Curve width", " px"),
          ],
        ],
        ["Colour", shading],
        [
          "Curves",
          [
            range,
            accuracy,
            slider("slopeLimit", "Slopes searched within ±"),
            onOff(
              "throughVertical",
              "Follow through vertical tangents",
              "Past a vertical tangent the curve goes on as x(y)."
            ),
          ],
        ],
      ];
    case "ode-higher":
      return [
        ["Look", [slider("curveWidth", "Curve width", " px"), ...marks]],
        ["Curves", [range, accuracy]],
      ];
    case "system":
      return [
        [
          "Look",
          [
            {
              type: "seg",
              key: "show",
              label: "Show",
              options: [
                ["both", "Field and paths"],
                ["curves", "Paths only"],
                ["field", "Field only"],
              ],
            },
            {
              type: "seg",
              key: "marks",
              label: "Marks",
              options: [
                ["slope", "Slopes"],
                ["arrows", "Arrows"],
              ],
            },
            ...marks,
            slider("curveWidth", "Path width", " px"),
          ],
        ],
        [
          "Colour",
          shading.map((c) =>
            c.type === "seg" && c.key === "speedColor"
              ? { ...c, label: "Shade by speed", hint: "Faster darker." }
              : c.type === "seg" && c.key === "speedLength"
                ? { ...c, label: "Length by speed", hint: "Faster longer." }
                : c
          ),
        ],
        ["Paths", [accuracy]],
      ];
    case "pde-line":
      return [
        [
          "Look",
          [
            {
              type: "seg",
              key: "start",
              label: "The start, at t = 0",
              options: [
                ["dashed", "Dashed"],
                ["hidden", "Hidden"],
              ],
            },
            slider("curveWidth", "Curve width", " px"),
          ],
        ],
        ["Heatmap colours", colours],
        solving,
      ];
    case "pde-plane":
      return [["Colours", colours], solving];
    case "pde-steady":
      return [["Colours", colours]];
  }
}

export class RowMenu {
  private readonly root = document.createElement("div");
  private tab = 0;
  /** What the menu last showed, to show it again only when it changed. */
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
    if ((target as Element).closest?.(`[data-ode-pencil]`)) return;
    this.plugin.closeMenu();
  };
  private readonly onMove = () => this.position();

  constructor(
    private readonly plugin: ODEFields,
    readonly id: string,
    private anchor: HTMLElement
  ) {
    this.root.className = "dsm-ode-menu";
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
        `[data-ode-pencil="${CSS.escape(this.id)}"]`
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

  /** After the graph changed: close if the row is gone, else show anew. */
  refresh() {
    if (!this.plugin.menuKind(this.id)) {
      this.plugin.closeMenu();
      return;
    }
    // Only when what it shows changed: the graph changes on every tick
    // of a playing slider, and showing anew mid-drag would drop the drag.
    const now = JSON.stringify([
      this.plugin.menuKind(this.id),
      this.plugin.rowSettings(this.id),
      this.tab,
      this.plugin.rowNumber(this.id),
    ]);
    if (now === this.shown) return;
    // Not while typing in one of its boxes: that would lose the typing.
    if (
      this.root.contains(document.activeElement) &&
      document.activeElement instanceof HTMLInputElement &&
      document.activeElement.type !== "range"
    )
      return;
    this.render();
  }

  private render() {
    const kind = this.plugin.menuKind(this.id);
    if (!kind) return;
    const over = this.plugin.rowSettings(this.id);
    this.shown = JSON.stringify([
      kind,
      over,
      this.tab,
      this.plugin.rowNumber(this.id),
    ]);
    const s = this.plugin.settingsFor(this.id);
    const shown = { ...s, show: this.plugin.showOf(this.id) };
    const tabs = tabsFor(kind, s);
    this.tab = Math.min(this.tab, tabs.length - 1);
    const name = `Row ${this.plugin.rowNumber(this.id)} · ${NAMES[kind]}`;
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

    if (tabs.length > 1) {
      const bar = el("div", "dsm-ode-menu-tabs");
      bar.setAttribute("role", "tablist");
      tabs.forEach(([title], i) => {
        const b = el("button", i === this.tab ? "on" : "", title);
        b.setAttribute("role", "tab");
        b.setAttribute("aria-selected", String(i === this.tab));
        b.onclick = () => {
          this.tab = i;
          this.render();
        };
        bar.append(b);
      });
      this.root.append(bar);
    }

    const body = el("div", "dsm-ode-menu-body");
    for (const control of tabs[this.tab][1])
      body.append(this.control(control, shown, over));
    this.root.append(body);

    const foot = el("div", "dsm-ode-menu-foot");
    const changed = Object.keys(over).filter((k) => k !== "view").length;
    const reset = el(
      "button",
      "",
      changed
        ? "Reset this row to the plugin's settings"
        : "Uses the plugin's settings"
    );
    reset.disabled = !changed;
    reset.onclick = () => this.plugin.changeRow(this.id, {}, true);
    foot.append(reset);
    // Rafael, 2026-12-06: "Use for all" sets a new default. This row's
    // settings become the plugin's, which every row without its own follows,
    // in every graph; the rows that have their own keep them.
    const shared = Object.keys(over).filter(
      (k) => !(ROW_ONLY as readonly string[]).includes(k)
    );
    if (shared.length) {
      const all = el("button", "", "Use for all");
      all.title =
        "Make this row's settings the plugin's defaults: every row without its own follows them, in every graph";
      all.onclick = () => this.plugin.useAsDefaults(this.id);
      foot.append(all);
    }
    this.root.append(foot);
    this.position();
  }

  private control(
    c: Control,
    s: Record<string, unknown>,
    over: RowSettings
  ): HTMLElement {
    const field = el("div", "dsm-ode-menu-field");
    const keys = c.type === "pair" ? c.keys : [c.key];
    const changed = keys.some((k) => k in over);
    const label = el("label", changed ? "changed" : "", c.label);
    if (changed) label.title = "Changed for this row";
    field.append(label);
    const set = (change: RowSettings) =>
      c.type === "seg" && c.key === "show"
        ? this.plugin.setShow(this.id, change.show!)
        : this.plugin.changeRow(this.id, change);

    if (c.type === "seg") {
      const group = el("div", "dsm-ode-menu-seg");
      group.setAttribute("role", "radiogroup");
      group.setAttribute("aria-label", c.label);
      for (const [value, text] of c.options) {
        const b = el("button", s[c.key] === value ? "on" : "", text);
        b.setAttribute("role", "radio");
        b.setAttribute("aria-checked", String(s[c.key] === value));
        b.onclick = () => set(change([[c.key, value]]));
        group.append(b);
      }
      field.append(group);
    } else if (c.type === "range") {
      const value = Number(s[c.key]);
      const line = el("div", "dsm-ode-menu-range");
      const slider = document.createElement("input");
      slider.type = "range";
      const box = document.createElement("input");
      box.type = "number";
      for (const input of [slider, box]) {
        input.min = String(c.min);
        input.max = String(c.max);
        input.step = String(c.step);
        input.value = String(value);
        input.setAttribute("aria-label", c.label);
      }
      const unit = el("span", "", c.unit?.trim() ?? "");
      slider.oninput = () => (box.value = slider.value);
      // Saved when let go or typed: one drag, one step of undo.
      const commit = (input: HTMLInputElement) => {
        const v = Number(input.value);
        if (input.value !== "" && Number.isFinite(v))
          set(change([[c.key, Math.min(c.max, Math.max(c.min, v))]]));
      };
      slider.onchange = () => commit(slider);
      box.onchange = () => commit(box);
      line.append(slider, box, unit);
      field.append(line);
    } else {
      const line = el("div", "dsm-ode-menu-pair");
      c.keys.forEach((key, i) => {
        const box = document.createElement("input");
        box.type = "number";
        box.placeholder = c.placeholder[i];
        const v = s[key];
        box.value = typeof v === "number" ? String(v) : "";
        box.setAttribute("aria-label", `${c.label}: ${i ? "to" : "from"}`);
        // Empty puts the default back. One end alone holds that end only;
        // two ends the wrong way round are no range, and both are dropped.
        box.onchange = () => {
          const text = box.value.trim();
          const n = Number(text);
          if (text === "") set(change([[key, undefined]]));
          else if (Number.isFinite(n)) {
            const other = c.keys[1 - i];
            const o = s[other];
            set(
              change(
                typeof o === "number"
                  ? [
                      [key, n],
                      [other, o],
                    ]
                  : [[key, n]]
              )
            );
          }
        };
        if (i) line.append(el("span", "", "to"));
        line.append(box);
      });
      field.append(line);
    }
    if (c.hint) field.append(el("div", "dsm-ode-menu-hint", c.hint));
    return field;
  }
}

/** A change to some of a row's settings, by key. */
function change(entries: [Key, unknown][]): RowSettings {
  const out: Record<string, unknown> = {};
  for (const [key, value] of entries) out[key] = value;
  return out as RowSettings;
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
