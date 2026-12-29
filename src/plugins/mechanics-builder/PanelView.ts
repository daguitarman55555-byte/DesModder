/**
 * What is in the panel. Written as plain elements that are kept and only given new numbers while time
 * runs; the parts and the equations are written again when what is on the sheet changes.
 */
import { DStaticMathquillView } from "#components";
import { mountToNode, unmountFromNode } from "#DCGView";
import {
  BARS,
  COMPS,
  JOINT_PROPS,
  PARTS,
  STOCK,
  halfSize,
  isHold,
  isStock,
  isStuffed,
  latex,
  type FrameProp,
  type Hold,
  type Part,
} from "../../mechanics";
import {
  CIRCUIT_KINDS,
  CIRCUIT_NAMES,
  CIRCUIT_SHELF,
  circuitSample,
  type CircuitKind,
  type CircuitShelf,
} from "./circuitKinds";
import { circuitEquations } from "./circuitEquations";
import { centreOf, draw } from "./drawing";
import {
  FRAME_KINDS,
  FRAME_NAMES,
  FRAME_SHELF,
  frameSample,
  type FrameKind,
  type FrameShelf,
} from "./frameKinds";
import { letterOf } from "./frameDrawing";
import { frameEquations } from "./frameEquations";
import { canCrank, isFrameId, jointNames } from "./frameModel";
import { KINDS, frameOf, sample, type Kind } from "./kinds";
import {
  FOREVER,
  SEEN,
  SHELF,
  canTurn,
  isBody,
  isFree,
  isGuide,
  namesOf,
  trailOf,
  type ShelfType,
} from "./model";
import { PRESETS } from "./presets";
import { amount } from "./symbols";
import { LOCKED, Simulation } from "./Simulation";
import { tracers } from "./trails";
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
  gear: "Gear",
  ground: "Ground",
};
/** for parts that are not on the shelf's paper yet: water, bowls */
const LATER = new Set(["beta", "mA", "bf", "Rb", "ka", "ba", "h0", "wb", "p"]);
/** what a block has no use for that is on nothing */
const MOUNTED = new Set(["k", "c", "dir", "mus", "muk", "ox", "oy"]);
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
  text
    .replace(/\\ddot\{((?:[^{}]|\{[^{}]*\})*)\}/g, "\\dot{\\dot{$1}}")
    // these leave the whole line blank, and \\, comes out as a comma
    .replace(/\\text\{([^{}]*)\}/g, (_, words: string) =>
      words.replace(/[a-zA-Z]+/g, "\\mathrm{$&}").replace(/ /g, "\\ ")
    )
    .replace(/\\ell(?![a-zA-Z])/g, "ℓ")
    .replace(/\\partial(?![a-zA-Z])/g, "∂")
    .replace(/\^\{\\circ\}/g, "°")
    .replace(/\\quad(?![a-zA-Z])/g, "\\ \\ \\ ")
    .replace(/\\,/g, "\\ ");
function pairDots(box: HTMLElement) {
  for (const outer of box.querySelectorAll(DOT)) {
    const inner = outer.parentElement?.querySelectorAll(DOT)[1];
    if (!inner) continue;
    outer.textContent = "";
    inner.textContent = "¨";
  }
}
const DOT = ".dcg-mq-dot-recurring";

/** the small pictures of the kinds, CSS pixels. Each is drawn once, when it is first looked for */
const PICTURE = { width: 104, height: 72 };
type AnyKind = Kind | CircuitKind | FrameKind;
const pictures = new Map<AnyKind, HTMLCanvasElement>();
function pictureOf(kind: AnyKind) {
  let canvas = pictures.get(kind);
  if (canvas) return canvas;
  canvas = el("canvas");
  pictures.set(kind, canvas);
  const { width, height } = PICTURE;
  const fine = Math.max(2, window.devicePixelRatio || 1);
  canvas.width = width * fine;
  canvas.height = height * fine;
  const c = canvas.getContext("2d");
  if (!c) return canvas;
  // drawn twice as large and made smaller, so that its lines are half as wide
  const k = 2;
  c.scale(fine / k, fine / k);
  const [x, y, across] =
    "comp" in kind
      ? [0, 0, 1.35]
      : "frame" in kind
        ? [0, 0, 1.75]
        : frameOf(kind);
  const machine =
    "comp" in kind
      ? circuitSample(kind)
      : "frame" in kind
        ? frameSample(kind)
        : sample(kind);
  const up = (across * height) / width;
  draw(
    c,
    new Simulation(machine),
    {
      left: x - across / 2,
      right: x + across / 2,
      bottom: y - up / 2,
      top: y + up / 2,
      width: width * k,
      height: height * k,
    },
    { chosen: null, angles: false, trails: new Map(), plain: true }
  );
  return canvas;
}

type Shelved = ShelfType | CircuitShelf | FrameShelf;
const HOLDS: Record<Hold, string> = {
  free: "free",
  pin: "held fast",
  slide: "on a rail",
};
const isFrame = (type: Shelved): type is FrameShelf => type in FRAME_KINDS;
const isCircuit = (type: Shelved): type is CircuitShelf =>
  type in CIRCUIT_KINDS;
const nameOf = (type: Shelved) =>
  isCircuit(type)
    ? CIRCUIT_NAMES[type]
    : isFrame(type)
      ? FRAME_NAMES[type]
      : NAMES[type];

export class PanelView {
  private readonly play = button("Play", () => this.session.toggle(), "main");
  private readonly undo = button("Undo", () => this.session.undo());
  private readonly told = el("p", "dsm-mechanics-told");
  private readonly shelf = new Map<Shelved, HTMLButtonElement>();
  private readonly numbers = el("dl", "dsm-mechanics-numbers");
  private readonly part = el("section");
  private readonly place = el("p", "dsm-mechanics-place");
  private readonly choice = el("div", "dsm-mechanics-choice");
  /** the button whose kinds are shown */
  private showing: Shelved | null = null;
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
    window.removeEventListener("pointerdown", this.onOutside, true);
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

    const shelfOf = (types: readonly Shelved[]) => {
      const shelf = el("div", "dsm-mechanics-shelf");
      for (const type of types) {
        const b = button(nameOf(type), () => {
          // the button of what is in hand puts it down
          if (this.inHand(type)) this.putDown();
          else this.offer(this.showing === type ? null : type);
        });
        b.setAttribute("aria-pressed", "false");
        b.setAttribute("aria-haspopup", "dialog");
        b.setAttribute("aria-expanded", "false");
        this.shelf.set(type, b);
        shelf.append(b);
      }
      return shelf;
    };
    this.choice.setAttribute("role", "dialog");
    this.choice.hidden = true;
    this.choice.addEventListener("keydown", (e) => {
      if (e.key !== "Escape") return;
      e.stopPropagation();
      const from = this.showing && this.shelf.get(this.showing);
      this.offer(null);
      if (from) from.focus();
    });
    window.addEventListener("pointerdown", this.onOutside, true);
    const parts = el("div", "dsm-mechanics-parts");
    parts.append(
      shelfOf(SHELF),
      el("h3", "", "Bars and joints"),
      shelfOf(FRAME_SHELF),
      el("h3", "", "Circuits and motors"),
      shelfOf(CIRCUIT_SHELF),
      this.choice
    );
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
    const angles = this.check("Show angles", session.angles, (on) =>
      session.setAngles(on)
    );

    this.root.append(
      examples,
      run,
      el("h3", "", "Add a part"),
      parts,
      this.told,
      this.part,
      this.numbers,
      world,
      angles,
      this.place,
      this.equations
    );
  }

  // ---------------------------------------------------------------- the kinds of each part
  private readonly onOutside = (e: PointerEvent) => {
    if (!this.showing || !(e.target instanceof Node)) return;
    if (this.choice.contains(e.target)) return;
    // the button of the shelf closes it by itself
    if (this.shelf.get(this.showing)?.contains(e.target)) return;
    this.offer(null);
  };
  private inHand(type: Shelved) {
    const { kind, electric, framing } = this.session;
    if (isFrame(type))
      return framing !== null && FRAME_KINDS[type].includes(framing);
    return isCircuit(type)
      ? electric !== null && CIRCUIT_KINDS[type].includes(electric)
      : kind !== null && KINDS[type].includes(kind);
  }
  private putDown() {
    if (this.session.kind) this.session.take(null);
    if (this.session.electric) this.session.takeElectric(null);
    if (this.session.framing) this.session.takeFrame(null);
  }
  /** shows every kind of a part with its picture, below the button; null: none */
  private offer(type: Shelved | null) {
    this.showing = type;
    for (const [t, b] of this.shelf)
      b.setAttribute("aria-expanded", String(t === type));
    this.choice.hidden = type === null;
    if (type === null) {
      this.choice.replaceChildren();
      return;
    }
    this.putDown();
    const kinds: readonly AnyKind[] = isCircuit(type)
      ? CIRCUIT_KINDS[type]
      : isFrame(type)
        ? FRAME_KINDS[type]
        : KINDS[type];
    const cards = kinds.map((kind) => {
      const card = button(
        "",
        () => {
          this.offer(null);
          if ("comp" in kind) this.session.takeElectric(kind);
          else if ("frame" in kind) this.session.takeFrame(kind);
          else this.session.take(kind);
        },
        "card"
      );
      const picture = pictureOf(kind);
      Object.assign(picture.style, {
        width: `${PICTURE.width}px`,
        height: `${PICTURE.height}px`,
      });
      picture.setAttribute("aria-hidden", "true");
      card.append(picture, el("span", "", kind.name));
      return card;
    });
    this.choice.setAttribute("aria-label", nameOf(type));
    this.choice.replaceChildren(...cards);
    const from = this.shelf.get(type)!;
    this.choice.style.top = `${from.offsetTop + from.offsetHeight + 4}px`;
    this.choice.scrollIntoView({ block: "nearest" });
    cards[0].focus({ preventScroll: true });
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
    this.play.disabled = session.isEmpty;
    this.undo.disabled = !session.canUndo;
    if (this.told.textContent !== session.told)
      this.told.textContent = session.told;
    for (const [type, b] of this.shelf)
      b.setAttribute("aria-pressed", String(this.inHand(type)));
    // numbers that change faster than ten times a second cannot be read
    const now = performance.now();
    if (shape || !session.playing || now - this.lastNumbers > 100) {
      this.lastNumbers = now;
      this.writeNumbers();
      this.writePlace();
    }
    if (shape) this.writePart();
    if (shape || !session.playing) for (const show of this.refresh) show();
    // the equations follow from the parts, and not from where they are
    if (this.written !== this.key() && !session.moving) this.writeEquations();
  }

  private writeNumbers() {
    const { sim } = this.session;
    const rows: [string, string][] = [["Time", `${sim.t.toFixed(2)} s`]];
    if (!sim.still) {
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
    const gear = sim.part(chosen)?.type === "gear";
    if (gear && !sim.isLocked(chosen!)) {
      const { angle, speed } = sim.gearOf(chosen!);
      rows.push([
        "angle",
        `${angle.toFixed(3)} rad, ${speed.toFixed(3)} rad/s`,
      ]);
    }
    sim.sys.coords.forEach((c, i) => {
      if (c.part !== chosen || c.slot === "psi") return;
      const unit = c.angle ? "rad" : "m";
      rows.push([
        c.label,
        `${sim.q[i].toFixed(3)} ${unit}, ${sim.w[i].toFixed(3)} ${unit}/s`,
      ]);
    });
    rows.push(...this.electricNumbers(), ...this.frameNumbers());
    this.numbers.replaceChildren(
      ...rows.flatMap(([a, b]) => [el("dt", "", a), el("dd", "", b)])
    );
  }

  /** what the chosen part of the circuit does now */
  private electricNumbers(): [string, string][] {
    const { sim, chosen, currentIn } = this.session;
    const wire = sim.machine.wires.some((w) => w.id === chosen);
    if (wire) return [["Current", amount(Math.abs(currentIn(chosen!)), "A")]];
    const c = sim.comp(chosen);
    const e = c && sim.board.byId.get(c.id);
    if (!c || !e || c.type === "joint" || c.type === "earth") return [];
    const { board } = sim;
    const watts = COMPS[c.type].pins.reduce(
      (sum, _, k) => sum + board.into(e)[k] * board.V[e.n[k]],
      0
    );
    const rows: [string, string][] = [];
    if (c.type === "npn" || c.type === "nmos") {
      const [first, second] = c.type === "npn" ? ["Base", "Collector"] : ["Gate", "Drain"]; // prettier-ignore
      rows.push(
        [`${first} voltage`, amount(board.v(e, 0, 2), "V")],
        [`${second} voltage`, amount(board.v(e, 1, 2), "V")],
        [`${first} current`, amount(e.base, "A")],
        [`${second} current`, amount(e.i, "A")]
      );
    } else {
      // a source's current is the one that it sends out of its +
      const source = c.type === "battery" || c.type === "ac";
      rows.push(
        ["Voltage", amount(board.v(e), "V")],
        ["Current", amount((source ? -1 : 1) * board.current(e), "A")]
      );
    }
    rows.push(
      watts < -1e-12
        ? ["Gives", amount(-watts, "W")]
        : ["Takes", amount(watts, "W")]
    );
    if (c.type === "capacitor")
      rows.push(["Charge", amount(c.props.C * board.v(e), "C")]);
    if (c.type === "lamp") rows.push(["Filament", `${Math.round(e.T)} K`]);
    if (c.type === "fuse" && e.blown) rows.push(["Fuse", "melted"]);
    if (c.type === "motor")
      rows.push(
        ["Turns at", `${short(e.om)} rad/s`],
        ["Torque of the current", `${short(board.torque(e))} N·m`]
      );
    return rows;
  }
  private nameOfComp(id: string) {
    const c = this.session.sim.comp(id);
    if (!c) return "Wire";
    const n = namesOf(this.session.machine.comps).get(id)?.[1];
    return `${COMPS[c.type].name}${n === undefined ? "" : ` ${n}`}`;
  }

  /** a joint by its letter, a bar by those of its two ends */
  private nameOfFrame(id: string) {
    const { sim } = this.session;
    const names = jointNames(sim.machine.joints);
    const letter = (j: string) => letterOf(names.get(j)!);
    const bar = sim.bar(id);
    return bar
      ? `${BARS[bar.type].name} ${letter(bar.a)}${letter(bar.b)}`
      : `Joint ${letter(id)}`;
  }
  private frameNumbers(): [string, string][] {
    const { sim, chosen } = this.session;
    if (chosen === null || !isFrameId(chosen)) return [];
    const { frames } = sim;
    const rows: [string, string][] = [];
    const joint = sim.joint(chosen);
    const bar = sim.bar(chosen);
    if (joint) {
      const [vx, vy] = frames.speedOf(joint.id)!;
      if (joint.hold !== "free") {
        const [x, y, turn] = frames.supportOf(joint.id, sim.machine.g)!;
        const size = Math.hypot(x, y);
        const way = Math.round((Math.atan2(y, x) * 180) / Math.PI);
        rows.push(["Held with", `${amount(size, "N")}${size > 1e-9 ? ` at ${way}°` : ""}`]); // prettier-ignore
        if (Math.abs(turn) > 1e-9)
          rows.push(["and turned with", `${short(turn)} N·m`]);
      }
      if (joint.hold !== "pin")
        rows.push(["Speed", `${Math.hypot(vx, vy).toFixed(3)} m/s`]);
    }
    if (bar) {
      const N = frames.forceIn(bar.id);
      const way = frames.wayOf(bar);
      const long = way.reduce((s, p, i) => (i ? s + Math.hypot(p[0] - way[i - 1][0], p[1] - way[i - 1][1]) : 0), 0); // prettier-ignore
      rows.push(
        [N < 0 ? "Pushed with" : "Pulled with", amount(Math.abs(N), "N")],
        ["Its length now", `${long.toFixed(4)} m`]
      );
      if (isStuffed(bar)) {
        const load = 100 * frames.strain(bar);
        rows.push(
          ["Its mass", amount(1000 * frames.massOf(bar), "g")],
          [
            "Of what it bears",
            load < 0.01 ? "below 0.01 %" : `${short(Number(load.toPrecision(3)))} %`,
          ]
        ); // prettier-ignore
      }
      if (canCrank(sim.machine, bar))
        rows.push(["Turns at", `${frames.speedAt(bar.id).toFixed(3)} rad/s`]);
    }
    const body = frames.bodyOf(chosen);
    if (body && body.n < 160) {
      const { ways } = body.freedom();
      rows.push([
        "The frame can move in",
        ways ? `${ways} way${ways === 1 ? "" : "s"}` : "no way: it is rigid",
      ]);
    }
    return rows;
  }

  /** where the middle of the chosen part is, above the equations */
  private writePlace() {
    const { sim, chosen } = this.session;
    const p = sim.part(chosen);
    const at = ([x, y]: readonly number[]) =>
      `(${[x, y]
        .map((v) =>
          v
            .toFixed(3)
            .replace(/^-(0\.0+)$/, "$1")
            .replace("-", "−")
        )
        .join(", ")}) m`;
    let text = "";
    if (p?.line)
      text = `From ${at(p.line[0])} to ${at(p.line[p.line.length - 1])}`;
    else if (p?.type === "ground") text = `Height: y = ${short(p.props.y)} m`;
    else if (p?.type === "rope") {
      const segs = sim.ropes().get(p.id)?.segs;
      if (segs)
        text = `Ends: ${at(segs[0][0])} and ${at(segs[segs.length - 1][1])}`;
    } else if (p) {
      const centre = centreOf(sim, p);
      if (centre) text = `Centre: ${at(centre)}`;
    }
    const c = sim.comp(chosen);
    if (c) text = `Centre: ${at([c.x, c.y])}`;
    const bar = sim.bar(chosen);
    const joint = sim.joint(chosen);
    if (bar) text = `Centre: ${at(sim.middleOf(bar))}`;
    if (joint) text = `Centre: ${at(sim.frames.posOf(joint.id)!)}`;
    const name = p
      ? this.nameOf(p)
      : c
        ? this.nameOfComp(c.id)
        : (bar ?? joint) && this.nameOfFrame((bar ?? joint)!.id);
    this.place.replaceChildren(
      ...(name && text ? [el("b", "", name), ` ${text}`] : [])
    );
  }
  private nameOf(p: Part) {
    const n = this.session.sim.sys.number.get(p.id);
    return `${isGuide(p) ? "Channel" : NAMES[p.type as ShelfType]}${n === undefined ? "" : ` ${n}`}`;
  }

  private writePart() {
    const { session } = this;
    // the fields of the world stay, those of the part go
    this.refresh.length = 3;
    const p = session.sim.part(session.chosen);
    if (!p) {
      const { chosen } = session;
      this.part.replaceChildren(
        ...(chosen !== null && isFrameId(chosen)
          ? this.framePart(chosen)
          : this.electricPart())
      );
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
      if (onBody && !isBody(host) && host?.type !== "gear") continue;
      if (isGuide(p) && key !== "w" && key !== "h") continue;
      if (key === "d" && (p.other != null || p.path)) continue;
      if (p.line && key === "y") continue;
      if (p.type === "cart" && key === (isFree(p) ? "crr" : "mw")) continue;
      if (p.type === "slider" && isFree(p) && MOUNTED.has(key)) continue;
      if ((key === "ky" || key === "cy") && p.props.dir !== 2) continue;
      const field = this.field(
        spec.label
          .replace(/\s*[(:].*$/, "")
          .replace(/\$[^$]*\$/g, "")
          .replace("the cart", host?.type === "gear" ? "the gear" : "$&"),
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
    if (p.type === "slider" && isFree(p))
      ["width", "height"].forEach((name, i) =>
        fields.append(
          this.field(
            name,
            "m",
            () => +(2 * halfSize(session.sim.part(p.id) ?? p)[i]).toFixed(4),
            (v) => session.setProp(p.id, i ? "bh" : "bw", Math.max(0.04, v / 2))
          )
        )
      );
    if (p.line)
      for (const [key, name] of [
        ["before", "Goes on for ever from its start"],
        ["after", "Goes on for ever from its end"],
      ])
        fields.append(
          this.check(name, p.props[key] > 0, (on) =>
            session.setProp(p.id, key, on ? 1 : 0)
          )
        );
    const head = el("div", "dsm-mechanics-row");
    const remove = button("Remove", () => session.remove());
    remove.title = "Backspace";
    head.append(el("h3", "", this.nameOf(p)), remove);
    this.part.replaceChildren(head, fields);
    if (p.type === "rope") {
      const fit = button("Make it as long as drawn", () => session.fitRope());
      const row = el("div", "dsm-mechanics-row");
      row.append(fit);
      this.part.append(row);
    }
    if (rest.childElementCount) this.part.append(more);
    if (tracers(session.sim, p).length)
      this.part.append(this.trailOf(p.id, () => trailOf(session.machine, p)));
  }
  /** the values of the chosen part of the circuit, and what can be done with it */
  private electricPart(): HTMLElement[] {
    const { session } = this;
    const id = session.chosen;
    const c = session.sim.comp(id);
    if (id === null) return [];
    const head = el("div", "dsm-mechanics-row");
    const remove = button("Remove", () => session.remove());
    remove.title = "Backspace";
    head.append(el("h3", "", this.nameOfComp(id)));
    if (c && c.type !== "joint") {
      const turn = button("Turn", () => session.turn());
      turn.title = "R";
      head.append(turn);
    }
    head.append(remove);
    if (!c) return [head];
    const fields = el("div", "dsm-mechanics-fields");
    if (c.type === "motor") fields.append(this.drivesOf(c.id));
    for (const [key, spec] of Object.entries(COMPS[c.type].props)) {
      // nothing is geared to a flywheel of its own
      if (key === "ratio" && c.drives === undefined) continue;
      fields.append(
        this.field(
          spec.label,
          spec.unit,
          () => session.sim.comp(c.id)?.props[key] ?? 0,
          (v) => session.setComp(c.id, key, Math.max(spec.min ?? -Infinity, v))
        )
      );
    }
    if (c.type === "switch")
      fields.append(
        this.check("Closed", session.isClosed(c.id), (on) =>
          session.pressSwitch(c.id, on)
        )
      );
    return [head, fields];
  }
  private select<T extends string>(
    label: string,
    options: readonly (readonly [T, string])[],
    now: T,
    set: (value: string) => void
  ) {
    const row = el("label", "dsm-mechanics-field wide");
    const select = el("select");
    for (const [value, text] of options) select.append(new Option(text, value));
    select.value = now;
    select.addEventListener("change", () => set(select.value));
    row.append(el("span", "", label), select);
    return row;
  }
  /** the values of the chosen joint or bar */
  private framePart(id: string): HTMLElement[] {
    const { session } = this;
    const { sim } = session;
    const joint = sim.joint(id);
    const bar = sim.bar(id);
    if (!joint && !bar) return [];
    const head = el("div", "dsm-mechanics-row");
    const remove = button("Remove", () => session.remove());
    remove.title = "Backspace";
    head.append(el("h3", "", this.nameOfFrame(id)), remove);
    const fields = el("div", "dsm-mechanics-fields");
    const values = (specs: Record<string, FrameProp>, not: string[] = []) => {
      for (const [key, { label, unit, min, max }] of Object.entries(specs)) {
        if (not.includes(key)) continue;
        fields.append(
          this.field(
            label,
            unit,
            () => (sim.joint(id) ?? sim.bar(id))?.props[key] ?? 0,
            (v) => session.setFrame(id, key, Math.min(max, Math.max(min, v)))
          )
        );
      }
    };
    if (bar) {
      const own = sim.machine.comps.some((c) => c.drives === id);
      if (isStuffed(bar))
        fields.append(
          this.select(
            "Made of",
            Object.entries(STOCK).map(([k, s]) => [k, s.name] as const),
            bar.stock,
            (v) => {
              if (isStock(v)) session.edit(() => (bar.stock = v));
            }
          )
        );
      values(BARS[bar.type].props, own ? ["rps", "T"] : []);
      if (own)
        fields.append(
          el("p", "dsm-mechanics-note", "A motor of the circuit turns it.")
        );
      return [head, fields];
    }
    if (!joint) return [];
    fields.append(
      this.select(
        "Is",
        (["free", "pin", "slide"] as const).map((h) => [h, HOLDS[h]] as const),
        joint.hold,
        (v) => {
          if (isHold(v)) session.setHold(id, v);
        }
      )
    );
    values(JOINT_PROPS, joint.hold === "slide" ? [] : ["ang"]);
    fields.append(
      this.check(
        "Stiff: its bars keep their angles",
        joint.stiff === true,
        (on) => session.setStiff(id, on)
      )
    );
    return [
      head,
      fields,
      this.trailOf(id, () => session.machine.trails[id] ?? 0),
    ];
  }
  private drivesOf(id: string) {
    const { session } = this;
    const row = el("label", "dsm-mechanics-field wide");
    const select = el("select");
    select.append(new Option("a flywheel of its own", ""));
    for (const p of session.machine.parts)
      if (canTurn(p)) select.append(new Option(this.nameOf(p), p.id));
    for (const b of session.machine.bars)
      if (canCrank(session.machine, b))
        select.append(new Option(this.nameOfFrame(b.id), b.id));
    select.value = session.sim.comp(id)?.drives ?? "";
    select.addEventListener("change", () =>
      session.setDrives(id, select.value || undefined)
    );
    row.append(el("span", "", "Turns"), select);
    return row;
  }
  /** whether it leaves a trail, and how long that is seen */
  private trailOf(id: string, read: () => number) {
    const { session } = this;
    const lasts = read();
    const box = el("div", "dsm-mechanics-fields dsm-mechanics-trail");
    box.append(
      this.check("Leaves a trail", lasts !== 0, (on) =>
        session.setTrail(id, on ? SEEN : 0)
      )
    );
    if (!lasts) return box;
    if (lasts !== FOREVER)
      box.append(
        this.field("Trail disappears after", "s", read, (v) =>
          session.setTrail(id, Math.max(0.1, v))
        )
      );
    box.append(
      this.check("Trail never disappears", lasts === FOREVER, (on) =>
        session.setTrail(id, on ? FOREVER : SEEN)
      )
    );
    return box;
  }
  private check(name: string, on: boolean, set: (on: boolean) => void) {
    const row = el("label", "dsm-mechanics-check");
    const box = el("input");
    box.type = "checkbox";
    box.checked = on;
    box.addEventListener("change", () => set(box.checked));
    row.append(box, name);
    return row;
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
    if (!this.open) return undefined;
    const { sim } = this.session;
    // what a switch or a fuse opens changes them too
    const now = [...frameEquations(sim), ...circuitEquations(sim)].join("\n");
    if (this.seen?.sys !== sim.sys || this.seen.now !== now)
      this.seen = { sys: sim.sys, now };
    return this.seen;
  }
  private seen?: { sys: unknown; now: string };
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
    if (this.session.sim.still) {
      this.equations.append(
        el(
          "p",
          "dsm-mechanics-note",
          "Add something that moves, and its equations appear here."
        )
      );
      return;
    }
    this.writeLines();
    if (!sys.coords.length) return;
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
    if (sys.geared.length) {
      title("Gears in mesh");
      const locked = sys.geared.filter((g) => !g.lead);
      for (const g of sys.geared)
        if (g.lead) this.equations.append(this.tex(`${g.q}=${L(g.law)}`));
      if (locked.length) say(LOCKED);
    }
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
    if (sys.cyclic.length && sys.contacts.length)
      say("While nothing touches it:");
    for (const i of sys.cyclic)
      this.equations.append(
        this.tex(`p_{${sys.coords[i].q}}=${L(sys.p[i])}=\\text{constant}`)
      );
  }

  private writeLines() {
    const { sim } = this.session;
    const lines = [...frameEquations(sim), ...circuitEquations(sim)];
    if (!lines.length) return;
    for (const line of lines)
      this.equations.append(
        line.startsWith("#")
          ? el("h4", "", line.slice(1))
          : line.startsWith("'")
            ? el("p", "dsm-mechanics-note", line.slice(1))
            : this.tex(line)
      );
  }
}
