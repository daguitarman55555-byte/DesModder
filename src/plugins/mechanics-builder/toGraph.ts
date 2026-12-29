/**
 * A machine as ordinary rows of the graph, in a folder of their own: they run in plain Desmos, for
 * anyone, without this extension.
 */
import {
  beyondDesmos,
  beyondFrames,
  beyondLinear,
  desmosRows,
  rotorInertia,
  type FrameSheet,
} from "../../mechanics";
import type { Calc } from "#globals";
import type { ItemState } from "graph-state/state";
import { isBarId, jointNames } from "./frameModel";
import { namesOf } from "./model";
import { outlineOf } from "./symbols";
import type { Simulation } from "./Simulation";

const FOLDER = "dsm-mechanics-builder";

/** the names the graph has already, spelt as the writer of the rows spells them */
export function namesIn(items: readonly ItemState[]): Set<string> {
  const names = new Set<string>();
  for (const item of items) {
    const latex = "latex" in item ? (item.latex ?? "") : "";
    const m =
      /^\s*(\\?[a-zA-Z]+)(?:_(?:\{([^}]*)\}|(\w)))?\s*(?:=|\\left\()/.exec(
        latex
      );
    if (!m) continue;
    const below = m[2] ?? m[3];
    names.add(below ? `${m[1]}_{${below}}` : m[1]);
  }
  return names;
}

/** the bars and joints, and the motors of the circuit that turn them */
export function sheetOf(sim: Simulation): FrameSheet | undefined {
  const { joints, bars, comps, g, air } = sim.machine;
  if (!joints.length) return undefined;
  const names = namesOf(comps);
  return {
    ...{ frames: sim.frames, joints, bars, g, air },
    names: new Map(
      [...jointNames(joints)].map(([id, [a, n]]) => [id, a + (n || "")])
    ),
    motors: comps.flatMap((c) => {
      const { drives: bar } = c;
      if (bar === undefined || !isBarId(bar)) return [];
      const { ratio, K, b } = c.props;
      const [J, name] = [rotorInertia(c), names.get(c.id)!.join("")];
      return [
        { id: c.id, name, bar, ratio, K, J: J * ratio ** 2, b: b * ratio ** 2 },
      ];
    }),
  };
}

/** Puts them there, in place of those it put there before. Returns what to tell */
export function sendToGraph(calc: Calc, sim: Simulation): string {
  if (sim.still) return "Nothing moves yet, so there is nothing to send.";
  const frame = sheetOf(sim);
  const beyond = [
    ...beyondDesmos(sim.sys),
    ...beyondLinear(sim.board),
    ...(frame ? beyondFrames(frame) : []),
  ];
  if (beyond.length) return `Desmos rows cannot hold ${beyond.join("; ")}.`;
  const state = calc.getState();
  const others = state.expressions.list.filter(
    (item) =>
      item.id !== FOLDER && !("folderId" in item && item.folderId === FOLDER)
  );
  const rows = desmosRows({
    sys: sim.sys,
    program: sim.P,
    q: sim.q,
    w: sim.w,
    parts: sim.machine.parts,
    taken: namesIn(others),
    frame,
    ...(!sim.board.empty && {
      circuit: {
        board: sim.board,
        names: namesOf(sim.machine.comps),
        ...outlineOf(sim),
      },
    }),
  });
  if (!rows) return "There are too many moving parts for Desmos rows.";
  const [step] = rows.list[rows.list.length - 1].split("=");
  state.expressions.list = [
    ...others,
    { type: "folder", id: FOLDER, title: "Mechanics", collapsed: false },
    ...rows.list.map(
      (latex, i): ItemState => ({
        type: "expression",
        id: `${FOLDER}-${i}`,
        folderId: FOLDER,
        latex,
        color: "#1a1a1a",
      })
    ),
  ];
  // the graph has one ticker. One that does something else already is left as it is
  const { ticker } = state.expressions;
  const mine =
    !ticker?.handlerLatex || ticker.handlerLatex.startsWith("S_{tep");
  if (mine)
    state.expressions.ticker = {
      handlerLatex: step,
      open: true,
      playing: false,
    };
  calc.setState(state, { allowUndo: true });
  const hits =
    sim.sys.contacts.length ||
    (frame !== undefined &&
      sim.machine.parts.some((p) => p.type === "ground")) ||
    sim.machine.parts.some((p) => p.type === "pulley")
      ? " Hits are not in them: there, things go through each other."
      : "";
  const steady = sim.machine.bars.some((b) => b.type === "crank")
    ? " A crank goes round evenly in them, however hard that is."
    : "";
  const fixed = sim.board.empty
    ? ""
    : " The circuit's values are worked into its numbers, with switches as they are now.";
  return `${
    mine
      ? `${rows.list.length} rows are in the folder “Mechanics”. The play button of the ticker, on top of the list, runs them in slow motion.${hits}`
      : `${rows.list.length} rows are in the folder “Mechanics”. Your graph has a ticker of its own, so press the arrow on the last row to go on.${hits}`
  }${steady}${fixed}`;
}
