/**
 * What is in the panel. Written as plain elements that are kept and only given new numbers while time
 * runs; the parts and the equations are written again when what is on the sheet changes.
 */
import { DStaticMathquillView } from "#components";
import { mountToNode, unmountFromNode } from "#DCGView";
import { PARTS, latex } from "../../mechanics";
import { SHELF, isBody, isGuide, type ShelfType } from "./model";
import { PRESETS } from "./presets";
import type { Session } from "./Session";

const NAMES: Record<ShelfType, string> = {
  anchor: "Pivot",
  rod: "Rod and bob",
  elastic: "Spring and bob",
  cart: "Cart",
  slider: "Sliding block",
  spring: "Spring",
  ball: "Ball",
  pulley: "Pulley and blocks",
  idler: "Guide pulley",
  rope: "Rope",
  gears: "Pair of gears",
  ground: "Ground",
};
/** for parts that are not on the shelf's paper yet: water, bowls */
const LATER = new Set(["beta", "mA", "bf", "Rb", "ka", "ba", "h0", "wb", "p"]);
/** longer equations than this are not typeset: MathQuill would take seconds */
const LONG = 6000;

function el<K extends keyof HTMLElementTagNameMap>(
  tag: K,
  className = "",
  text = ""
): HTMLElementTagNameMap[K] {
  const e = document.createElement(tag);
  if (className) e.className = className;
  if (text) e.textContent = text;
  return e;
}
const button = (text: string, press: () => void, className = "") => {
  const b = el("button", `dsm-mechanics-button ${className}`, text);
  b.type = "button";
  b.addEventListener("click", press);
  return b;
};
const short = (x: number) =>
  Math.abs(x) < 5e-13 ? "0" : String(Number(x.toPrecision(5)));

/** an error: its size says enough */
const tiny = (x: number) => {
  const size = Math.abs(x);
  if (size < 1e-9) return "below 10⁻⁹ J";
  const power = Math.floor(Math.log10(size));
  return power < -3
    ? `about 10⁻${"⁰¹²³⁴⁵⁶⁷⁸⁹"[-power]} J`
    : `${short(Number(size.toPrecision(2)))} J`;
};

/**
 * Desmos's typesetter draws one dot over a letter and nothing for two (`\\ddot` comes out blank). So a
 * second derivative goes in as a dot over a dot, and the two become one pair of dots.
 */
const forDesmos = (text: string) =>
  text.replace(/\\ddot\{((?:[^{}]|\{[^{}]*\})*)\}/g, "\\dot{\\dot{$1}}");
function pairDots(box: HTMLElement) {
  for (const outer of box.querySelectorAll(DOT)) {
    const inner = outer.parentElement?.querySelectorAll(DOT)[1];
    if (!inner) continue;
    outer.textContent = "";
    inner.textContent = "¨";
  }
}
const DOT = ".dcg-mq-dot-recurring";

export class PanelView {
  private readonly play = button("Play", () => this.session.toggle(), "main");
  private readonly undo = button("Undo", () => this.session.undo());
  private readonly told = el("p", "dsm-mechanics-told");
  private readonly shelf = new Map<ShelfType, HTMLButtonElement>();
  private readonly numbers = el("dl", "dsm-mechanics-numbers");
  private readonly part = el("section");
  private readonly equations = el("section");
  private readonly math = new Set<HTMLElement>();
  private open = false;
  /** the system whose equations are written; null: nothing has been yet */
  private written: unknown = null;
  private lastNumbers = 0;

  constructor(
    private readonly root: HTMLElement,
    private readonly session: Session
  ) {
    this.build();
    session.listener = (shape) => this.update(shape);
    session.show();
    this.update(true);
  }

  destroy() {
    this.session.listener = undefined;
    this.session.take(null);
    this.forgetMath();
    this.root.replaceChildren();
  }

  private build() {
    const { session } = this;
    const examples = el("select", "dsm-mechanics-examples");
    examples.setAttribute("aria-label", "Open an example");
    examples.append(new Option("Open an example…", ""));
    PRESETS.forEach((p, i) => examples.append(new Option(p.name, String(i))));
    examples.addEventListener("change", () => {
      const preset = PRESETS[Number(examples.value)];
      if (examples.value !== "" && preset) session.open(preset.make());
      examples.value = "";
    });

    const run = el("div", "dsm-mechanics-row");
    run.append(
      this.play,
      button("Reset", () => session.reset()),
      this.undo,
      button("Clear", () => session.clear())
    );

    const shelf = el("div", "dsm-mechanics-shelf");
    for (const type of SHELF) {
      const b = button(NAMES[type], () => session.take(type));
      b.setAttribute("aria-pressed", "false");
      this.shelf.set(type, b);
      shelf.append(b);
    }
    this.told.setAttribute("role", "status");

    const world = el("section", "dsm-mechanics-fields");
    world.append(
      this.field(
        "Gravity",
        "m/s²",
        () => session.machine.g,
        (v) => session.setWorld("g", v)
      ),
      this.field(
        "Air density",
        "kg/m³",
        () => session.machine.air,
        (v) => session.setWorld("air", Math.max(0, v))
      ),
      this.field(
        "Speed",
        "× real time",
        () => session.machine.speed,
        (v) => session.setWorld("speed", Math.min(4, Math.max(0.05, v)))
      )
    );
    const angles = el("label", "dsm-mechanics-check");
    const box = el("input");
    box.type = "checkbox";
    box.checked = session.angles;
    box.addEventListener("change", () => session.setAngles(box.checked));
    angles.append(box, "Show angles");

    this.root.append(
      examples,
      run,
      el("h3", "", "Add a part"),
      shelf,
      this.told,
      this.part,
      this.numbers,
      world,
      angles,
      this.equations
    );
  }

  private readonly refresh: (() => void)[] = [];
  private field(
    label: string,
    unit: string,
    read: () => number,
    write: (v: number) => void
  ) {
    const row = el("label", "dsm-mechanics-field");
    const input = el("input");
    input.type = "text";
    input.inputMode = "decimal";
    const show = () => {
      if (document.activeElement !== input) input.value = String(read());
    };
    show();
    this.refresh.push(show);
    input.addEventListener("change", () => {
      const v = Number(input.value.trim().replace(",", ".").replace("−", "-"));
      if (input.value.trim() !== "" && Number.isFinite(v)) write(v);
      input.value = String(read());
    });
    // the calculator listens to keys everywhere, and must not take these
    for (const type of ["keydown", "keypress", "keyup"])
      input.addEventListener(type, (e) => {
        if ((e as KeyboardEvent).key === "Enter" && type === "keydown")
          input.blur();
        e.stopPropagation();
      });
    row.append(el("span", "", label), input, el("small", "", unit));
    return row;
  }

  // ---------------------------------------------------------------- keeping it true
  private update(shape: boolean) {
    const { session } = this;
    this.play.textContent = session.playing ? "Pause" : "Play";
    this.play.disabled = !session.machine.parts.length;
    this.undo.disabled = !session.canUndo;
    if (this.told.textContent !== session.told)
      this.told.textContent = session.told;
    for (const [type, b] of this.shelf)
      b.setAttribute("aria-pressed", String(session.tool === type));
    // numbers that change faster than ten times a second cannot be read
    const now = performance.now();
    if (shape || !session.playing || now - this.lastNumbers > 100) {
      this.lastNumbers = now;
      this.writeNumbers();
    }
    if (shape) this.writePart();
    if (shape || !session.playing) for (const show of this.refresh) show();
    // the equations follow from the parts, and not from where they are
    if (this.written !== this.key() && !session.moving) this.writeEquations();
  }

  private writeNumbers() {
    const { sim } = this.session;
    const rows: [string, string][] = [["Time", `${sim.t.toFixed(2)} s`]];
    if (sim.sys.coords.length) {
      rows.push(["Energy", `${short(sim.energy)} J`]);
      if (sim.spent > 1e-9)
        rows.push(["Turned to heat", `${short(sim.spent)} J`]);
      rows.push(["Energy out of balance", tiny(sim.balance)]);
    }
    if (this.session.playing && sim.pace < 0.97)
      rows.push(["Going at", `${Math.round(100 * sim.pace)} % of its speed`]);
    const { chosen } = this.session;
    const rope = chosen === null ? undefined : sim.ropes().get(chosen);
    if (rope)
      rows.push(
        ["Pull in the rope", `${rope.tension.toFixed(1)} N`],
        ["Its length now", `${rope.length.toFixed(3)} m`]
      );
    const pull = chosen === null ? undefined : sim.pullOf(chosen);
    if (pull)
      rows.push([
        "Pull in the rope, left and right",
        pull.map((x) => `${Math.max(0, x).toFixed(1)} N`).join(", "),
      ]);
    sim.sys.coords.forEach((c, i) => {
      if (c.part !== chosen) return;
      const unit = c.angle ? "rad" : "m";
      rows.push([
        c.label,
        `${sim.q[i].toFixed(3)} ${unit}, ${sim.w[i].toFixed(3)} ${unit}/s`,
      ]);
    });
    this.numbers.replaceChildren(
      ...rows.flatMap(([a, b]) => [el("dt", "", a), el("dd", "", b)])
    );
  }

  private writePart() {
    const { session } = this;
    // the fields of the world stay, those of the part go
    this.refresh.length = 3;
    const p = session.sim.part(session.chosen);
    if (!p) {
      this.part.replaceChildren();
      return;
    }
    const fields = el("div", "dsm-mechanics-fields");
    const more = el("details");
    const rest = el("div", "dsm-mechanics-fields");
    more.append(el("summary", "", "More"), rest);
    const host = session.sim.part(p.parent);
    for (const [key, spec] of Object.entries(PARTS[p.type].props)) {
      if (spec.hidden === true || LATER.has(key)) continue;
      // where on a cart it hangs says nothing for what hangs from a pivot
      const onBody = ["ox", "oy"].includes(key);
      if (onBody && !isBody(host) && host?.type !== "gears") continue;
      if (isGuide(p) && key !== "w" && key !== "h") continue;
      if (key === "d" && p.other != null) continue;
      if ((key === "ky" || key === "cy") && p.props.dir !== 2) continue;
      const field = this.field(
        spec.label
          .replace(/\s*[(:].*$/, "")
          .replace(/\$[^$]*\$/g, "")
          .replace("the cart", host?.type === "gears" ? "the gear" : "$&"),
        spec.unit,
        () => session.sim.part(p.id)?.props[key] ?? 0,
        (v) =>
          session.setProp(
            p.id,
            key,
            Math.min(spec.max ?? Infinity, Math.max(spec.min ?? -Infinity, v))
          )
      );
      field.title = spec.label;
      (fields.childElementCount < 4 ? fields : rest).append(field);
    }
    const head = el("div", "dsm-mechanics-row");
    const n = session.sim.sys.number.get(p.id);
    head.append(
      el(
        "h3",
        "",
        `${isGuide(p) ? "Channel" : NAMES[p.type as ShelfType]}${n === undefined ? "" : ` ${n}`}`
      ),
      button("Remove", () => session.remove())
    );
    this.part.replaceChildren(head, fields);
    if (p.type === "rope") {
      const fit = button("Make it as long as drawn", () => session.fitRope());
      const row = el("div", "dsm-mechanics-row");
      row.append(fit);
      this.part.append(row);
    }
    if (rest.childElementCount) this.part.append(more);
  }

  // ---------------------------------------------------------------- equations
  private forgetMath() {
    for (const e of this.math) unmountFromNode(e);
    this.math.clear();
  }
  private tex(text: string) {
    const box = el("div", "dsm-mechanics-math");
    if (text.length > LONG) {
      box.textContent = "Too long to write out here; Copy has it whole.";
    } else {
      const math = el("div");
      mountToNode(DStaticMathquillView, math, {
        latex: () => forDesmos(text),
        config: () => ({}),
      });
      this.math.add(math);
      pairDots(math);
      box.append(math);
    }
    const copy = button(
      "Copy",
      () => {
        navigator.clipboard.writeText(text).then(
          () => (copy.textContent = "Copied"),
          () => (copy.textContent = "Not allowed")
        );
        setTimeout(() => (copy.textContent = "Copy"), 1200);
      },
      "small"
    );
    copy.title = "Copy this equation as LaTeX";
    box.append(copy);
    return box;
  }
  /** what the equations hang on: they are written anew when this is another */
  private key() {
    return this.open ? this.session.sim.sys : undefined;
  }
  private writeEquations() {
    this.written = this.key();
    this.forgetMath();
    const head = el("div", "dsm-mechanics-row");
    head.append(
      el("h3", "", "Equations"),
      button(this.open ? "Hide" : "Show", () => {
        this.open = !this.open;
        this.writeEquations();
      }),
      button("Send to graph", () => this.session.send())
    );
    this.equations.replaceChildren(head);
    if (!this.open) return;
    const { sys } = this.session.sim;
    if (!sys.coords.length) {
      this.equations.append(
        el(
          "p",
          "dsm-mechanics-note",
          "Hang a rod from a pivot, or add a cart, and its equations appear here."
        )
      );
      return;
    }
    const L = (
      ...[e, o]: [Parameters<typeof latex>[0], Parameters<typeof latex>[2]?]
    ) => latex(e, sys.printer, o);
    const title = (text: string) => this.equations.append(el("h4", "", text));
    const say = (text: string) =>
      this.equations.append(el("p", "dsm-mechanics-note", text));
    const join = (terms: string[]) =>
      terms.filter(Boolean).join("+").replace(/\+-/g, "-") || "0";

    const { sim } = this.session;
    if (sim.sys.winches.length)
      say(
        "A pulley's rope hangs free, so its two blocks move in x and y by themselves. The rope's pull and the touches are not in these equations; Reset brings back the pulley's own."
      );
    title("Energies");
    this.equations.append(this.tex(`T=${L(sys.T)}`));
    this.equations.append(
      this.tex(
        `V=${join([sys.Vgrav.isZero() ? "" : L(sys.Vgrav), ...sys.Vpieces.map((p) => p.latex)])}`
      )
    );
    if (sys.Dpieces.length)
      this.equations.append(
        this.tex(`D=${join(sys.Dpieces.map((p) => p.latex))}`)
      );

    title("Equations of motion, by Euler and Lagrange");
    const order = { orderByAcc: sys.coords.map((c) => c.z) };
    sys.coords.forEach((c, i) => {
      const n = sys.number.get(c.part);
      const type = this.session.sim.part(c.part)?.type as ShelfType;
      say(`${NAMES[type]} ${n}, ${c.label}:`);
      const more = sys.opaqueLatex[i].map((s) => `+${s}`).join("");
      this.equations.append(
        this.tex(`${L(sys.EL[i], order)}${more}=${sys.forceLatex[i]}`)
      );
    });

    title("Conserved");
    const steady =
      sys.forceLatex.every((f) => f === "0") &&
      !sys.Dpieces.length &&
      !sys.dry.length &&
      !sys.air.length;
    if (steady && !sys.contacts.length)
      say("Nothing is lost, so the energy stays the same.");
    else if (steady) say("The energy stays the same between hits.");
    else say("Energy is lost to friction, damping or the air.");
    for (const i of sys.cyclic)
      this.equations.append(
        this.tex(`p_{${sys.coords[i].q}}=${L(sys.p[i])}=\\text{constant}`)
      );
  }
}
