/**
 * The Magnets preset: up to six magnets, each a bar, horseshoe, disc, ring,
 * coil, polygon or dipole, dragged and turned by hand, with the field as
 * arrows, its lines, compasses, the forces and torques between them, and the
 * Earth's field. It replaced the bar magnet and the dipole (Rafael,
 * 2026-12-21).
 *
 * All of it is ordinary Desmos rows, so a saved graph works the same on a
 * calculator without this extension: the lines are traced, the forces summed
 * and the magnets moved by the calculator itself, and the buttons are labels
 * on the graph. That makes what Desmos charges for the thing to design round.
 * Measured (docs/mockups/magnets, where the rows were worked out):
 *
 * - Moving a slider compiles again every row that depends on it, once or
 *   twice each. So all that does not depend on where the magnets are is
 *   worked out in their own frames, and what need not follow at once reads a
 *   copy the ticker refreshes.
 * - A list behind a false condition is still worked out in full. Off has to
 *   mean a short list.
 * - Reading a named list by index inside a `for` works the whole list out
 *   again every time.
 * - Every named list of points is walked three times a frame, hidden or not.
 *   Lists of numbers are not.
 */
import {
  MAGNET_FIELD,
  MAGNET_PARAMETERS,
  MAX_CORNERS,
  MAX_MAGNETS,
  MAGNET_SHAPES,
} from "./magnet-field";
import { flow2D } from "./kit";
import type {
  GalleryPreset,
  GalleryVariable,
  SceneGroup,
  SceneItem,
} from "./types";

const R = String.raw;
const ALL = Array.from({ length: MAX_MAGNETS }, (_, i) => i + 1);

const RED = R`\operatorname{rgb}\left(214,75,62\right)`;
const BLUE = R`\operatorname{rgb}\left(52,113,184\right)`;

const pt = (x: string, y: string) => R`\left(${x},${y}\right)`;
const list = (xs: readonly string[]) => R`\left[${xs.join(",")}\right]`;
const join = (xs: readonly string[]) =>
  R`\operatorname{join}\left(${xs.join(",")}\right)`;
const upTo = (n: string) => R`\left[1...${n}\right]`;
const num = (x: number) => String(Math.round(x * 1e5) / 1e5);

// ---- Shapes, in the magnet's own frame -----------------------------------
// Desmos rescans the text of the whole graph whenever a slider moves, so the
// shapes are formulas, not tables of numbers: as tables they were a third of
// the graph.
//
// Each edge runs counterclockwise round the material, so its charge M·n·L
// is simply how far it climbs in y. Shape 0 is a magnet not in use.
const pick = (cases: readonly (readonly [number, string])[], other: string) =>
  R`\left\{${cases.map(([s, v]) => `s=${s}:${v}`).join(",")},${other}\right\}`;
const at = (...ps: [string, string][]) => list(ps.map(([x, y]) => pt(x, y)));
const abs3 = "\\left(a,b,s\\right)";
/** Rows [id, latex] that define the shapes. */
function shapeRows(): [string, string][] {
  const turn = (n: number) => R`\frac{\pi}{${n}}`;
  const circle = (t: string) =>
    R`\left(\cos\left(${t}\right),\sin\left(${t}\right)\right)`;
  // The horseshoe's half-height is 0.8a and its arms' width w_h; o_r is the
  // ring's hole.
  const inner = R`\left(0.8a-w_{h}\left(a,b\right)\right)`;
  const back = R`\left(0.2a,0\right)`;
  const hole = R`o_{r}\left(a,b\right)`;
  return [
    // No points. Not [1...0], which Desmos counts down: [1, 0].
    ["p0", R`p_{0}=\left[\left(0,0\right)\right]\left[\left[1\right]=0\right]`],
    ["wh", R`w_{h}\left(a,b\right)=\min\left(1.5b,0.5a\right)`],
    ["or", R`o_{r}\left(a,b\right)=\max\left(0.25a,a-1.4b\right)`],
    ["rl", R`r_{l}=${list(ALL_CORNERS)}`],
    ["cr", R`c_{r}=r_{l}${circle(R`\left[0...7\right]${turn(4)}`)}`],
    // Disc and ring: twelve sides, less the two that carry no charge.
    [
      "va",
      R`v_{a}=${circle(R`\left[0,1,2,4,5,6,7,8,10,11\right]${turn(6)}-${turn(12)}`)}`,
    ],
    [
      "vb",
      R`v_{b}=${circle(R`\left[0,1,2,4,5,6,7,8,10,11\right]${turn(6)}+${turn(12)}`)}`,
    ],
    [
      "e1",
      R`e_{1}${abs3}=${pick(
        [
          [0, "p_{0}"],
          [2, at(["a", inner], ["a", "-0.8a"])],
          [3, "av_{a}"],
          [4, join(["av_{a}", `${hole}v_{b}`])],
          [6, "c_{r}"],
          [7, R`0.12\cdot${at(["1", "-1"], ["-1", "1"])}`],
        ],
        at(["a", "-b"], ["-a", "b"])
      )}`,
    ],
    [
      "e2",
      R`e_{2}${abs3}=${pick(
        [
          [0, "p_{0}"],
          [2, at(["a", "0.8a"], ["a", `-${inner}`])],
          [3, "av_{b}"],
          [4, join(["av_{b}", `${hole}v_{a}`])],
          [6, R`c_{r}\left[2,3,4,5,6,7,8,1\right]`],
          [7, R`0.12\cdot${at(["1", "1"], ["-1", "-1"])}`],
        ],
        at(["a", "b"], ["-a", "-b"])
      )}`,
    ],
    // Outlines: half a turn, and the quarter turn of the horseshoe's back.
    ["zh", R`z_{h}=${circle(R`\left[-6...6\right]${turn(12)}`)}`],
    ["zq", R`z_{q}=${circle(R`\left[6...12\right]${turn(12)}`)}`],
    [
      "bn",
      R`b_{n}${abs3}=${pick(
        [
          [0, "p_{0}"],
          [
            2,
            join([
              at(["a", inner], ["a", "0.8a"]),
              `0.8az_{q}-${back}`,
              R`${inner}z_{q}\left[7,6,5,4,3,2,1\right]-${back}`,
            ]),
          ],
          [3, "az_{h}"],
          [4, join(["az_{h}", R`${hole}z_{h}\left[13,12...1\right]`])],
          [6, R`c_{r}\left[7,8,1,2,3\right]`],
          [
            7,
            at(
              ["0", "-0.17"],
              ["0.32", "-0.17"],
              ["0.32", "0.17"],
              ["0", "0.17"]
            ),
          ],
        ],
        at(["0", "-b"], ["a", "-b"], ["a", "b"], ["0", "b"])
      )}`,
    ],
    // South is north half a turn round, but for the horseshoe, whose arms
    // mirror each other, and the polygon, which has its own corners.
    [
      "bs",
      R`b_{s}${abs3}=${pick(
        [
          [
            2,
            R`\left(b_{n}\left(a,b,2\right).x,-b_{n}\left(a,b,2\right).y\right)`,
          ],
          [6, R`c_{r}\left[3,4,5,6,7\right]`],
        ],
        `-b_{n}${abs3}`
      )}`,
    ],
  ];
}

/** What touches: circles covering each shape, for the contact push. */
function padRows(): [string, string][] {
  const mid = R`\left(0.8a-0.5w_{h}\left(a,b\right)\right)`;
  const half = R`0.5w_{h}\left(a,b\right)`;
  const u = [`a-${half}`, "0.3a", "-0.35a", "-0.8a"];
  const one = R`\left[\left(0,0\right)\right]`;
  return [
    [
      "kf",
      R`k_{p}${abs3}=${pick(
        [
          [0, "p_{0}"],
          [
            2,
            R`\left(${list([...u, ...u])},${mid}\cdot\left[1,1,1,0.5,-1,-1,-1,-0.5\right]\right)`,
          ],
          [3, one],
          [4, one],
          [6, join([one, "0.85c_{r}"])],
          [7, one],
        ],
        R`\left(\left(a-b\right)\cdot\left[-1,-0.5,0,0.5,1\right],0\right)`
      )}`,
    ],
    [
      "kr",
      R`k_{r}${abs3}=${pick(
        [
          [2, R`${half}\cdot\left[1...8\right]^{0}`],
          [3, R`\left[a\right]`],
          [4, R`\left[a\right]`],
          [6, join([R`\left[0.8\min\left(r_{l}\right)\right]`, "0.15r_{l}"])],
          [7, R`\left[0.3\right]`],
        ],
        R`b\cdot\left[1...5\right]^{0}`
      )}`,
    ],
  ];
}
const ALL_CORNERS = Array.from(
  { length: MAX_CORNERS },
  (_, c) => `r_{m${c + 1}}`
);

/**
 * Where each magnet starts, and its shape: one bar in the middle of the
 * paper, and one of each other kind as they are added.
 */
const START = [
  { s: 1, x: -3.5, y: 0, t: 0, a: 1.6, b: 0.5 },
  { s: 1, x: 3.5, y: 0, t: 0, a: 1.6, b: 0.5 },
  { s: 2, x: 0, y: 5, t: 0, a: 1.6, b: 0.5 },
  { s: 3, x: 0, y: -5, t: 1.571, a: 1.1, b: 0.5 },
  { s: 5, x: -6.5, y: 5, t: 0, a: 1.6, b: 0.6 },
  { s: 7, x: 6.5, y: -5, t: 0, a: 1, b: 0.4 },
];

/** How an item is drawn, over a hidden helper's defaults. */
type Look = Partial<Omit<SceneItem, "key" | "latex" | "group">>;

function build() {
  const variables: GalleryVariable[] = [];
  const scene: SceneItem[] = [];
  const groups: SceneGroup[] = [];
  let folder = "";
  const open = (id: string, title: string, collapsed = true) => {
    folder = id;
    groups.push({ id, title, collapsed });
  };
  const push = (key: string, latex: string, look: Look = {}) => {
    scene.push({
      key: key.replace(/_/g, ""),
      latex,
      group: folder,
      hidden: true,
      color: "#2c3646",
      ...look,
    });
  };
  const slider = (
    name: string,
    value: number,
    min: number,
    max: number,
    step?: number,
    shownWhen?: GalleryVariable["shownWhen"]
  ) => {
    variables.push({
      name,
      value,
      min,
      max,
      ...(step === undefined ? {} : { step }),
      ...(shownWhen === undefined ? {} : { shownWhen }),
      group: folder,
    });
  };

  /** One value a magnet, for those in use. */
  const each = (name: string) =>
    R`${list(ALL.map((i) => `${name}_{m${i}}`))}\left[${upTo("N_{m}")}\right]`;

  // ---- Controls ------------------------------------------------------------
  open("about", "Magnets: how to use it", false);
  scene.push({
    key: "about",
    latex: "",
    group: folder,
    hidden: true,
    note: "Drag a magnet by its middle, turn it by the grey dot at its north end, and click its body to change its shape. The buttons at the top of the graph turn each part off, dynamic (it follows) or frozen (it stays as it is). Everything here is plain Desmos: it works without any extension.",
  });
  open("controls", "Controls: 0 off, 1 dynamic, 2 frozen", false);
  slider("N_{m}", 1, 1, MAX_MAGNETS, 1);
  slider("M_{field}", 1, 0, 2, 1);
  slider("M_{lines}", 1, 0, 2, 1);
  slider("M_{compass}", 0, 0, 2, 1);
  slider("M_{force}", 0, 0, 2, 1);
  slider("M_{earth}", 0, 0, 2, 1);
  slider("M_{motion}", 2, 1, 2, 1);
  slider("q_{field}", 5, 1, 9, 1);
  slider("q_{lines}", 5, 1, 9, 1);
  slider("q_{compass}", 5, 1, 9, 1);

  // ---- Each magnet ---------------------------------------------------------
  START.forEach((m, k) => {
    const i = k + 1;
    const when = i === 1 ? undefined : { name: "N_{m}", atLeast: i };
    open(`magnet${i}`, `Magnet ${i}`, i > 1);
    const own = (
      letter: string,
      value: number,
      min: number,
      max: number,
      step?: number
    ) => slider(`${letter}_{m${i}}`, value, min, max, step, when);
    own("S", m.s, 1, MAGNET_SHAPES.length, 1);
    own("p", 1, -3, 3, 0.1);
    own("X", m.x, -15, 15);
    own("Y", m.y, -15, 15);
    // One turn: with a wider range, Desmos answered a drag of the turning dot
    // with an angle dozens of turns away.
    own("T", m.t, -3.1416, 3.1416);
    own("a", m.a, 0.6, 4, 0.05);
    own("b", m.b, 0.2, 1.5, 0.05);
    own("h", 0, 0, 1, 1);
  });

  open("extra", "Settings: lines, coil turns, polygon corners, Earth");
  slider("K_{steps}", 135, 40, 150, 1);
  slider("n_{turns}", 10, 1, 30, 1);
  slider("W_{field}", 14, 5, 25, 1);
  slider("E_{arth}", 0.15, 0, 1, 0.01);
  slider("A_{arth}", 1.571, -3.1416, 3.1416);
  slider("v_{speed}", 1, 0.1, 3, 0.1);
  slider("f_{riction}", 0.005, 0, 0.1, 0.001);
  [1.6, 1.3, 1, 1.3, 1.6, 1.3, 1, 1.3].forEach((r, c) => {
    slider(`r_{m${c + 1}}`, r, 0.3, 4, 0.01);
  });

  // ---- Engine ------------------------------------------------------------
  open("engine", "Engine: the shapes and the field");
  // Four steps of density halve the spacing, or double the lines.
  push("dF", R`D_{field}=2^{\frac{5-q_{field}}{4}}`);
  push("dC", R`D_{grid}=2\cdot2^{\frac{5-q_{compass}}{4}}`);
  push("dL", R`K_{lines}=14\cdot2^{\frac{q_{lines}-5}{4}}`);
  // Points in all the lines together: Desmos takes 10000 in a list, and with
  // many magnets their number is what a drag costs. Fewer while the magnets
  // move by themselves, which has to keep up without a hand to wait for.
  push(
    "dP",
    R`K_{pts}=\min\left(9900,\left\{M_{motion}=1:3800,6300\right\}2^{\frac{q_{lines}-5}{4}}\right)`
  );
  for (const [id, latex] of shapeRows()) push(id, latex);
  for (const n of ["S", "p", "X", "Y", "T", "a", "b", "h"])
    push(`l${n}`, R`${n}_{m}=${each(n)}`);
  // Desmos recompiles every row that reads a slider when it moves, and that,
  // not the arithmetic, is what a drag costs. So everything that does not
  // depend on where the magnets are is worked out in their own frames first,
  // and a moving magnet touches only the few rows that place it.
  push("lC", R`C_{m}=\cos\left(T_{m}\right)`);
  push("lD", R`D_{m}=\sin\left(T_{m}\right)`);
  const args = (i: number) => R`\left(a_{m${i}},b_{m${i}},g_{s${i}}\right)`;
  const all = (f: (i: number) => string) => join(ALL.map(f));
  for (const i of ALL)
    push(`gs${i}`, R`g_{s${i}}=\left\{N_{m}\ge${i}:S_{m${i}},0\right\}`);
  push("U1", R`U_{1}=${all((i) => `e_{1}${args(i)}`)}`);
  push("U2", R`U_{2}=${all((i) => `e_{2}${args(i)}`)}`);
  push("Ow", R`O_{e}=${all((i) => `0e_{1}${args(i)}.x+${i}`)}`);
  // 2Lλ, an edge: its length cancels, leaving how far it climbs. A coil's
  // charge is its current times its turns; a dipole is a tiny strong bar;
  // the horseshoe's lower tip is magnetised the other way.
  push(
    "Gd",
    R`G_{e}=2p_{m}\left[O_{e}\right]\left(U_{2}.y-U_{1}.y\right)\left\{S_{e}=5:0.1n_{turns},S_{e}=7:25,S_{e}=2:\operatorname{sign}\left(U_{1}.y\right),1\right\}`
  );
  push("Se0", R`S_{e}=S_{m}\left[O_{e}\right]`);
  push(
    "L2",
    R`L_{2}=\left(U_{2}.x-U_{1}.x\right)^{2}+\left(U_{2}.y-U_{1}.y\right)^{2}`
  );
  // Local points on the graph, each with its owner.
  push(
    "rot",
    R`R_{o}\left(q,c,s,x,y\right)=\left(cq.x-sq.y+x,sq.x+cq.y+y\right)`
  );
  const placed = (q: string, i: string) =>
    R`R_{o}\left(${q},C_{m}\left[${i}\right],D_{m}\left[${i}\right],X_{m}\left[${i}\right],Y_{m}\left[${i}\right]\right)`;
  push("P1", R`P_{1}=${placed("U_{1}", "O_{e}")}`);
  push("P2", R`P_{2}=${placed("U_{2}", "O_{e}")}`);
  push(
    "Ea",
    R`B_{e}=\left\{M_{earth}>0:E_{arth},0\right\}\left(\cos\left(A_{arth}\right),\sin\left(A_{arth}\right)\right)`
  );

  // What the forces, the motion and the compasses read: a copy of the magnets,
  // brought up to date by the ticker while one of them is on and something
  // has moved. A row that reads a moving magnet is analysed again on every
  // frame of a drag even when a condition turns it off, and those three cost
  // half of every frame that way. Reading a copy nobody touches is free.
  const COPY = [
    ["P1g", "P_{1g}", "P_{1}", R`\left[\left(0,0\right)\right]`],
    ["P2g", "P_{2g}", "P_{2}", R`\left[\left(0,0\right)\right]`],
    ["Gg", "G_{g}", "G_{e}", R`\left[0\right]`],
    ["L2g", "L_{2g}", "L_{2}", R`\left[1\right]`],
    ["Og", "O_{g}", "O_{e}", R`\left[1\right]`],
    ["Xg", "X_{g}", "X_{m}", R`\left[0\right]`],
    ["Yg", "Y_{g}", "Y_{m}", R`\left[0\right]`],
    ["Tg", "T_{g}", "T_{m}", R`\left[0\right]`],
    ["Beg", "B_{eg}", "B_{e}", R`\left(0,0\right)`],
    ["w0", "w_{0}", "w_{s}", "-1"],
  ];
  for (const [id, name, , first] of COPY) push(id, R`${name}=${first}`);
  push("wp", R`w_{p}=0`);
  // One number that changes whenever a magnet does.
  push(
    "ws",
    R`w_{s}=\operatorname{total}\left(\sqrt{${upTo(R`\operatorname{length}\left(P_{1}\right)`)}}\left(P_{1}.x+1.3P_{1}.y+1.7P_{2}.x+2.1P_{2}.y+0.7G_{e}\right)\right)+2.3B_{e}.x+3.1B_{e}.y`
  );
  push(
    "copy",
    R`u_{cp}=${COPY.map(([, name, live]) => R`${name}\to ${live}`).join(",")},w_{p}\to1`
  );

  // The edges the lines are drawn from: the magnets', or a snapshot.
  const SNAP: [string, string][] = [
    ["P_{1}", "P_{1f}"],
    ["P_{2}", "P_{2f}"],
    ["G_{e}", "G_{ef}"],
    ["L_{2}", "L_{2f}"],
  ];
  push("P1f", R`P_{1f}=\left[\left(0,0\right)\right]`);
  push("P2f", R`P_{2f}=\left[\left(0,0\right)\right]`);
  push("Gf", R`G_{ef}=\left[0\right]`);
  push("Lf", R`L_{2f}=\left[1\right]`);
  push("Ef", R`B_{ef}=\left(0,0\right)`);

  // The field at v of the edges P to Q. Every function here is given the
  // edges instead of naming them: a function that names a moving magnet is
  // compiled again on every frame of a drag, once on its own row and once
  // more in each row that calls it. Totals over whole lists, never a sum over
  // k that reads P[k]: in a loop that costs the length of the list each time,
  // and six magnets took 0.7 s a frame.
  push(
    "Bn",
    R`B_{n}\left(a,b,G,L,r,q\right)=\operatorname{total}\left(\frac{G}{\left(r+q\right)^{2}-L}\left(\frac{a}{r}+\frac{b}{q}\right)\right)`
  );
  push(
    "Bm",
    R`B_{m}\left(a,b,G,L\right)=B_{n}\left(a,b,G,L,\left|a\right|,\left|b\right|\right)`
  );
  push("Bj", R`B_{j}\left(v,P,Q,G,L,E\right)=B_{m}\left(v-P,v-Q,G,L\right)+E`);
  push(
    "rd",
    R`r_{d}\left(x,y,P\right)=\sqrt{\left(x-P.x\right)^{2}+\left(y-P.y\right)^{2}}`
  );

  // The field where the magnets are now, for anyone to read or plot.
  push(
    "B",
    R`B\left(x,y\right)=B_{j}\left(\left(x,y\right),P_{1},P_{2},G_{e},L_{2},B_{e}\right)`
  );

  // ---- The vector field --------------------------------------------------
  // B itself at every point of a grid: which way by the arrow, how strong by
  // its length and its colour. The field falls off as 1/r^3, so both go by
  // its logarithm: to scale, all but the arrows at the poles would be dots.
  // It reads a copy. Reading the magnets themselves, the arrows follow a
  // drag half as often again, but every other drag, with the field off or
  // frozen, is up to three times slower.
  open("field", "Engine: the vector field, B at every grid point");
  // Its copy is its own: the other one changes with every step the magnets
  // take, and would wake these rows each time with the field off.
  const FIELD_COPY = [
    ["vfP1", "P_{1v}", "P_{1}", R`\left[\left(0,0\right)\right]`],
    ["vfP2", "P_{2v}", "P_{2}", R`\left[\left(0,0\right)\right]`],
    ["vfGe", "G_{v}", "G_{e}", R`\left[0\right]`],
    ["vfL2", "L_{2v}", "L_{2}", R`\left[1\right]`],
    ["vfX", "X_{v}", "X_{m}", R`\left[0\right]`],
    ["vfY", "Y_{v}", "Y_{m}", R`\left[0\right]`],
    ["vfTv", "T_{v}", "T_{m}", R`\left[0\right]`],
    ["vfEv", "B_{ev}", "B_{e}", R`\left(0,0\right)`],
    ["vfw", "w_{1}", "w_{s}", "-1"],
  ];
  for (const [id, name, , first] of FIELD_COPY) push(id, R`${name}=${first}`);
  push(
    "vfcp",
    R`u_{cv}=${FIELD_COPY.map(([, name, live]) => R`${name}\to ${live}`).join(",")}`
  );
  // Its places are lists of numbers, not of points: three times a frame the
  // calculator walks every point of every named list, hidden or not, for its
  // geometry tools. Numbers it leaves alone. Frozen, the spacing is the one
  // it was frozen at.
  push("vfDf", R`D_{af}=1`);
  push("vfDs", R`D_{a}=\left\{M_{field}=2:D_{af},D_{field}\right\}`);
  // Off, a list has to be short: behind a condition that is false, Desmos
  // works out every one of its values all the same. on says when it is not;
  // otherwise [1...0], which Desmos counts down, leaves two values a side.
  const along = (from: string, to: string, on: string) =>
    R`D_{a}\left(\left[1...\left\{${on}:1+\operatorname{floor}\left(\frac{${from}}{D_{a}}\right)+\operatorname{floor}\left(\frac{${to}}{D_{a}}\right),0\right\}\right]-1-\operatorname{floor}\left(\frac{${from}}{D_{a}}\right)\right)`;
  const grid = (each: string, on: string) =>
    R`\left[${each}\operatorname{for}x=${along("W_{field}", "W_{field}", on)},y=${along("9.5", "9.2", on)}\right]`;
  push("vfGx", R`A_{x}=${grid("x", "M_{field}>0")}`);
  push("vfGy", R`A_{y}=${grid("y", "M_{field}>0")}`);
  // How many magnets cover a point. The formula is for the field outside, so
  // an arrow that starts under a body would stick out of it the wrong way.
  // The gaps of a ring and a horseshoe are outside. The polygon counts as
  // the circle of its nearest corner.
  push(
    "vfI",
    R`i_{n}\left(u,v\right)=\operatorname{total}\left(\left\{S_{m}=2:\left\{0.8a_{m}-w_{h}\left(a_{m},b_{m}\right)\le\left\{u<-0.2a_{m}:\sqrt{\left(u+0.2a_{m}\right)^{2}+v^{2}},\left|v\right|\right\}\le0.8a_{m}:\left\{u\le a_{m}:1,0\right\},0\right\},S_{m}=3:\left\{u^{2}+v^{2}\le a_{m}^{2}:1,0\right\},S_{m}=4:\left\{o_{r}\left(a_{m},b_{m}\right)^{2}\le u^{2}+v^{2}\le a_{m}^{2}:1,0\right\},S_{m}=6:\left\{u^{2}+v^{2}\le\min\left(r_{l}\right)^{2}:1,0\right\},S_{m}=7:\left\{\max\left(\left|u\right|,2\left|v\right|\right)\le0.32:1,0\right\},\left\{\left|u\right|\le a_{m}:\left\{\left|v\right|\le b_{m}:1,0\right\},0\right\}\right\}\right)`
  );
  push(
    "vfO",
    R`i_{o}\left(x,y\right)=i_{n}\left(x\cos\left(T_{v}\right)+y\sin\left(T_{v}\right),y\cos\left(T_{v}\right)-x\sin\left(T_{v}\right)\right)`
  );
  // An arrow is one number, so that a frozen field is one list: a thousand
  // steps of strength in the tens, the direction (0 to 2 pi) in the rest.
  push(
    "vfU",
    R`a_{u}\left(b\right)=\operatorname{round}\left(1000\min\left(1,\max\left(0,\frac{\log\left(b+10^{-9}\right)+2.7}{3}\right)\right)\right)`
  );
  push(
    "vfE",
    R`a_{n}\left(b\right)=\left\{\left|b\right|>0:10a_{u}\left(\left|b\right|\right)+\arctan\left(b.y,b.x\right)+\pi,-1\right\}`
  );
  // Over the grid itself: reading A_x[i] in a for costs the square of its
  // length, a quarter of a second here.
  push(
    "vfL",
    R`A_{l}=${grid(R`\left\{i_{o}\left(x-X_{v},y-Y_{v}\right)=0:a_{n}\left(B_{j}\left(\left(x,y\right),P_{1v},P_{2v},G_{v},L_{2v},B_{ev}\right)\right),-1\right\}`, "M_{field}=1")}`
  );
  push("vfF", R`A_{f}=\left[0\right]`);
  push("vfS", R`A_{s}=\left\{M_{field}=2:A_{f},A_{l}\right\}`);
  push("vfT", R`A_{u}=\operatorname{floor}\left(\frac{A_{s}}{10}\right)`);
  push(
    "vfC",
    R`A_{c}=\operatorname{rgb}\left(205-0.12A_{u},214-0.17A_{u},226-0.07A_{u}\right)`
  );
  // From its middle p, along d and across w; h is half its length.
  push(
    "vfQ",
    R`a_{q}\left(p,d,w,h\right)=\operatorname{polygon}\left(${[
      "p-hd-0.09hw",
      "p+0.25hd-0.09hw",
      "p+0.25hd-0.34hw",
      "p+hd",
      "p+0.25hd+0.34hw",
      "p+0.25hd+0.09hw",
      "p-hd+0.09hw",
    ].join(",")}\right)`
  );
  push(
    "vfP",
    R`a_{p}\left(p,c,s,h\right)=a_{q}\left(p,D_{a}\left(-c,-s\right),D_{a}\left(s,-c\right),h\right)`
  );
  push(
    "vfA",
    R`a_{p}\left(\left(A_{x},A_{y}\right),\cos\left(A_{s}-10A_{u}\right),\sin\left(A_{s}-10A_{u}\right),\left\{A_{u}\ge0:0.18+0.00028A_{u}\right\}\right)`,
    {
      hidden: false,
      fill: true,
      fillOpacity: 1,
      lines: false,
      colorLatex: "A_{c}",
    }
  );

  // ---- Field lines -------------------------------------------------------
  open("lines", "Engine: field lines");
  const src = (live: string, frozen: string) =>
    R`\left\{M_{lines}=2:${frozen},${live}\right\}`;
  push("lP1", R`Q_{1}=${src(...SNAP[0])}`);
  push("lP2", R`Q_{2}=${src(...SNAP[1])}`);
  push("lG", R`Q_{g}=${src(...SNAP[2])}`);
  push("lL", R`Q_{l}=${src(...SNAP[3])}`);
  push("lE", R`Q_{b}=${src("B_{e}", "B_{ef}")}`);
  // Starts: spread along the edges so each stands for the same charge,
  // which is what makes a stronger magnet send out more lines.
  push("cw", R`c_{w}=\left|Q_{g}\right|`);
  push(
    "cs",
    R`c_{s}=\left[\operatorname{total}\left(c_{w}\left[1...i\right]\right)\operatorname{for}i=\left[1...\operatorname{length}\left(c_{w}\right)\right]\right]`
  );
  // No magnet has a net pole, so with no field but theirs every line out of a
  // north edge comes home to a south one: tracing those alone draws each
  // line once. Earth's field carries lines off and brings others in, so then
  // the south edges are traced too.
  push(
    "E0",
    R`E_{0}=\left\{\operatorname{distance}\left(Q_{b},\left(0,0\right)\right)>0:1,0\right\}`
  );
  push(
    "Mt",
    R`M_{t}=\left\{M_{lines}=0:0,\min\left(2\operatorname{floor}\left(\frac{K_{pts}}{K_{steps}+2}\right)\left(1-\frac{E_{0}}{2}\right),2\operatorname{round}\left(K_{lines}\frac{\operatorname{total}\left(c_{w}\right)}{4}\right)\right)\right\}`
  );
  push(
    "qs",
    R`q_{s}=\frac{\left[1...M_{t}\right]-0.5}{M_{t}}\operatorname{total}\left(c_{w}\right)`
  );
  push(
    "is",
    R`i_{s}=\left[1+\operatorname{total}\left(\left\{c_{s}<q:1,0\right\}\right)\operatorname{for}q=q_{s}\right]`
  );
  push(
    "fs",
    R`f_{s}=1-\frac{c_{s}\left[i_{s}\right]-q_{s}}{c_{w}\left[i_{s}\right]}`
  );
  push("gs", R`g_{n}=\operatorname{sign}\left(Q_{g}\left[i_{s}\right]\right)`);
  push(
    "z0",
    R`Z_{0}=Q_{1}\left[i_{s}\right]+f_{s}\left(Q_{2}\left[i_{s}\right]-Q_{1}\left[i_{s}\right]\right)+\frac{0.06}{\sqrt{Q_{l}\left[i_{s}\right]}}\left(Q_{2}\left[i_{s}\right].y-Q_{1}\left[i_{s}\right].y,Q_{1}\left[i_{s}\right].x-Q_{2}\left[i_{s}\right].x\right)`
  );
  push("un", R`u_{n}\left(v\right)=\frac{v}{\sqrt{v.x^{2}+v.y^{2}}}`);
  // Past 12, off the picture, they grow a third with the distance: at an
  // eighth the longest loops ran out of steps and stopped short of home.
  // Midpoint steps: short by the poles, short enough to look round in view,
  // long far out. None, and nothing worked out, once it has arrived. Points
  // of the finished list are never read back to smooth it: measured, that
  // cost two frames in three, and more steps cost next to nothing.
  push(
    "sz",
    R`u_{sz}\left(d\right)=\min\left(0.12d+0.02+0.23\max\left(0,d-12\right),0.35+0.35\max\left(0,d-9\right)\right)`
  );
  // The field again, but naming its edges, and as numbers. Handing the edges
  // down the recursion compiles in half the time for one magnet and runs
  // ten times slower for six; this form is the quickest at both.
  for (const [k, i] of [
    ["x", 1],
    ["y", 1],
    ["x", 2],
    ["y", 2],
  ])
    push(`lQ${k}${i}`, R`Q_{${k}${i}}=Q_{${i}}.${k}`);
  const far = (x: string, y: string, i: number) =>
    R`\sqrt{\left(${x}-Q_{x${i}}\right)^{2}+\left(${y}-Q_{y${i}}\right)^{2}}`;
  push(
    "lB2",
    R`B_{l2}\left(x,y,w,r,q\right)=\left(\operatorname{total}\left(w\left(\frac{x-Q_{x1}}{r}+\frac{x-Q_{x2}}{q}\right)\right),\operatorname{total}\left(w\left(\frac{y-Q_{y1}}{r}+\frac{y-Q_{y2}}{q}\right)\right)\right)+Q_{b}`
  );
  push(
    "lB1",
    R`B_{l1}\left(x,y,r,q\right)=B_{l2}\left(x,y,\frac{Q_{g}}{\left(r+q\right)^{2}-Q_{l}},r,q\right)`
  );
  push(
    "lB",
    R`B_{l}\left(x,y\right)=B_{l1}\left(x,y,${far("x", "y", 1)},${far("x", "y", 2)}\right)`
  );
  push(
    "mid",
    R`m_{d}\left(v,w,h\right)=v+hu_{n}\left(B_{l}\left(w.x,w.y\right)\right)`
  );
  // The distances from the ends of the edges give both the length of the
  // step, from the nearest edge, and the field it starts along.
  push(
    "st4",
    R`s_{4}\left(d\right)=\left\{d<0.05:0,u_{sz}\left(d\right)\right\}`
  );
  push(
    "st3",
    R`s_{3}\left(v,r,q,h\right)=m_{d}\left(v,v+0.5hu_{n}\left(B_{l1}\left(v.x,v.y,r,q\right)\right),h\right)`
  );
  push(
    "st2",
    R`s_{2}\left(v,r,q,g\right)=s_{3}\left(v,r,q,g\cdot s_{4}\left(0.5\sqrt{\min\left(\left(r+q\right)^{2}-Q_{l}\right)}\right)\right)`
  );
  push(
    "st1",
    R`s_{1}\left(v,g\right)=s_{2}\left(v,${far("v.x", "v.y", 1)},${far("v.x", "v.y", 2)},g\right)`
  );
  push(
    "p",
    R`p_{t}\left(n,i\right)=\left\{n=0:Z_{0}\left[i\right],s_{1}\left(p_{t}\left(n-1,i\right),g_{n}\left[i\right]\right)\right\}`
  );
  push("ks", R`k_{s}=\left[1...M_{t}\right]\left[g_{n}>-E_{0}-0.5\right]`);
  push(
    "Ls",
    R`L_{s}=\left[\left\{n\le K_{steps}:p_{t}\left(n,i\right)\right\}\operatorname{for}n=\left[0...K_{steps}+1\right],i=k_{s}\right]`,
    {
      hidden: false,
      points: false,
      lines: true,
      color: "#5a6b85",
      lineWidth: 1.8,
      lineOpacity: "0.9",
    }
  );
  // An arrowhead on each line out of a north edge, pointing along B. Indexed
  // by a list and not in a for, where Desmos works all of L_s out again.
  push(
    "ai",
    R`a_{i}=\left(K_{steps}+2\right)\left(\left[1...\operatorname{length}\left(k_{s}\right)\right]\left[g_{n}\left[k_{s}\right]>0\right]-1\right)+21`
  );
  push(
    "ah",
    R`a_{h}\left(p,d,w\right)=\operatorname{polygon}\left(p+0.17d,p-0.12d+0.1w,p-0.12d-0.1w\right)`
  );
  push(
    "ad",
    R`a_{d}\left(p,d\right)=a_{h}\left(p,d,\left(-d.y,d.x\right)\right)`
  );
  push(
    "aw",
    R`a_{d}\left(L_{s}\left[a_{i}\right],u_{n}\left(L_{s}\left[a_{i}+1\right]-L_{s}\left[a_{i}\right]\right)\right)`,
    {
      hidden: false,
      color: "#5a6b85",
      fill: true,
      fillOpacity: 1,
      lines: false,
    }
  );

  // ---- Compasses ---------------------------------------------------------
  open("compass", "Engine: compasses");
  push("cDf", R`D_{cf}=2`);
  push("cDs", R`D_{c}=\left\{M_{compass}=2:D_{cf},D_{grid}\right\}`);
  const every = (reach: number, on: string) =>
    R`-${reach}+D_{c}\left(\left[1...\left\{${on}:1+\operatorname{floor}\left(\frac{${2 * reach}}{D_{c}}\right),0\right\}\right]-1\right)`;
  const dots = (each: string, on: string) =>
    R`\left[${each}\operatorname{for}x=${every(10, on)},y=${every(8, on)}\right]`;
  push("cgx", R`C_{x}=${dots("x", "M_{compass}>0")}`);
  push("cgy", R`C_{y}=${dots("y", "M_{compass}>0")}`);
  push("ct", R`c_{t}\left(b\right)=\arctan\left(b.y,b.x\right)`);
  push(
    "cl",
    R`C_{l}=${dots(R`c_{t}\left(B_{j}\left(\left(x,y\right),P_{1g},P_{2g},G_{g},L_{2g},B_{eg}\right)\right)`, "M_{compass}=1")}`
  );
  push("cf", R`C_{f}=\left[0\right]`);
  push("ca", R`C_{a}=\left\{M_{compass}=2:C_{f},C_{l}\right\}`);
  push(
    "cn",
    R`c_{n}\left(p,d,w\right)=\operatorname{polygon}\left(p+d,p+0.22w,p-0.22w\right)`
  );
  push(
    "cm",
    R`c_{m}\left(p,c,s\right)=c_{n}\left(p,0.27D_{c}\left(c,s\right),0.27D_{c}\left(-s,c\right)\right)`
  );
  for (const [id, turn, color] of [
    ["cN", "", "#c83e30"],
    ["cS", R`+\pi`, "#2c66ac"],
  ])
    push(
      id,
      R`c_{m}\left(\left(C_{x},C_{y}\right),\cos\left(C_{a}${turn}\right),\sin\left(C_{a}${turn}\right)\right)`,
      {
        hidden: false,
        fill: true,
        fillOpacity: 0.4,
        lines: false,
        color,
      }
    );

  // ---- Bodies ------------------------------------------------------------
  open("bodies", "Drawing: the magnets");
  // Clicking a body steps its magnet to the next shape.
  const nextShape = ALL.map(
    (i) =>
      R`S_{m${i}}\to\left\{\operatorname{index}=${i}:\operatorname{mod}\left(S_{m${i}},${MAGNET_SHAPES.length}\right)+1,S_{m${i}}\right\}`
  ).join(",");
  for (const [id, part, sign] of [
    ["N", "n", ">"],
    ["S", "s", "<"],
  ]) {
    const own = (i: number) => R`b_{${part}}${args(i)}`;
    push(`b${id}l`, R`B_{l${part}}=${all(own)}`);
    push(`b${id}o`, R`B_{o${part}}=${all((i) => `0${own(i)}.x+${i}`)}`);
    push(
      `c${id}c`,
      R`c_{ol${part}}=\left\{p_{m}=0:\operatorname{rgb}\left(140,140,140\right),p_{m}${sign}0:${RED},${BLUE}\right\}`
    );
    push(
      `body${id}`,
      R`\left[\operatorname{polygon}\left(${placed(R`B_{l${part}}\left[B_{o${part}}=i\right]`, "i")}\right)\operatorname{for}i=${upTo("N_{m}")}\right]`,
      {
        hidden: false,
        fill: true,
        fillOpacity: 1,
        lines: true,
        lineWidth: 1.5,
        colorLatex: `c_{ol${part}}`,
        click: nextShape,
      }
    );
  }
  // Windings over a coil.
  push(
    "wind",
    R`\left[${placed(R`\left(a_{m}\left[i\right]\left(2t-1\right),1.12b_{m}\left[i\right]\sin\left(2\pi n_{turns}t\right)\right)`, "i")}\operatorname{for}i=${upTo("N_{m}")}\left[S_{m}=5\right]\right]`,
    {
      hidden: false,
      color: "#c98a2b",
      lineWidth: 3,
      domain: ["0", "1"],
    }
  );
  // N on the half the field leaves, S on the other, swapped with p's sign.
  push("sg", R`u_{g}=\operatorname{sign}\left(p_{m}\right)`);
  push("tip", R`t_{ip}=0.8a_{m}-0.5\min\left(1.5b_{m},0.5a_{m}\right)`);
  push(
    "lx",
    R`l_{x}=\left\{S_{m}=4:0.5\left(a_{m}+\max\left(0.25a_{m},a_{m}-1.4b_{m}\right)\right),0.55a_{m}\right\}`
  );
  for (const [id, sign] of [
    ["N", ""],
    ["S", "-"],
  ])
    push(
      `lab${id}`,
      R`\left[${placed(R`\left\{S_{m}\left[i\right]=2:\left(0.7a_{m}\left[i\right],${sign}u_{g}\left[i\right]t_{ip}\left[i\right]\right),\left(${sign}u_{g}\left[i\right]l_{x}\left[i\right],0\right)\right\}`, "i")}\operatorname{for}i=${upTo("N_{m}")}\left[\left\{S_{m}=5:0,S_{m}=7:0,p_{m}=0:0,1\right\}=1\right]\right]`,
      {
        hidden: false,
        color: "#ffffff",
        points: true,
        lines: false,
        pointSize: 0,

        label: id,
        labelSize: 1.2,
        labelOrientation: "center",
      }
    );

  // ---- Forces ------------------------------------------------------------
  open("force", "Engine: force and torque");
  // Each edge at its two Gauss points, in the field of the other magnets.
  // Softened, so two poles that touch pull hard but not infinitely.
  push(
    "Fi",
    R`F_{i}=${upTo(R`\left\{M_{force}=1:\operatorname{length}\left(O_{g}\right),M_{motion}=1:\operatorname{length}\left(O_{g}\right),0\right\}`)}`
  );
  push(
    "Bx",
    R`B_{x}\left(v,o\right)=B_{j}\left(v,P_{1g},P_{2g},G_{g}\left\{O_{g}=o:0,1\right\},L_{2g}-0.3,B_{eg}\right)`
  );
  for (const [k, w] of [
    [1, "0.21132"],
    [2, "0.78868"],
  ]) {
    push(
      `Fq${k}`,
      R`J_{${k}}=\left(P_{1g}+${w}\left(P_{2g}-P_{1g}\right)\right)\left[F_{i}\right]`
    );
    push(
      `Fv${k}`,
      R`V_{${k}}=\left[\frac{G_{g}\left[i\right]}{4}B_{x}\left(J_{${k}}\left[i\right],O_{g}\left[i\right]\right)\operatorname{for}i=F_{i}\right]`
    );
  }
  push("Oi", R`O_{i}=O_{g}\left[F_{i}\right]`);
  push("Jn", R`N_{f}=${upTo("N_{m}")}`);
  // One total a magnet, written out: in a for, Desmos works the whole list
  // it reads out again for every magnet.
  const sumOver = (of: string) =>
    R`\left[${ALL.map((i) => R`\operatorname{total}\left(${of}\left[O_{i}=${i}\right]\right)`).join(",")}\right]\left[N_{f}\right]`;
  push("Fx", R`F_{x}=${sumOver(R`\left(V_{1}.x+V_{2}.x\right)`)}`);
  push("Fy", R`F_{y}=${sumOver(R`\left(V_{1}.y+V_{2}.y\right)`)}`);
  const cross = (k: number) =>
    R`\left(J_{${k}}.x-X_{g}\left[O_{i}\right]\right)V_{${k}}.y-\left(J_{${k}}.y-Y_{g}\left[O_{i}\right]\right)V_{${k}}.x`;
  push("tq", R`t_{q}=${cross(1)}+${cross(2)}`);
  push("Tq", R`T_{q}=${sumOver("t_{q}")}`);
  // Shown: live, or as it was when frozen.
  push("Fs", R`F_{sf}=\left[0\right]`);
  push("Fsy", R`F_{sg}=\left[0\right]`);
  push("Fst", R`F_{sh}=\left[0\right]`);
  push("Fc", R`F_{sc}=\left[\left(0,0\right)\right]`);
  const shown = (live: string, frozen: string) =>
    R`\left\{M_{force}=2:${frozen},${live}\right\}`;
  push("Sx", R`H_{x}=${shown("F_{x}", "F_{sf}")}`);
  push("Sy", R`H_{y}=${shown("F_{y}", "F_{sg}")}`);
  push("St", R`H_{t}=${shown("T_{q}", "F_{sh}")}`);
  push("Sc", R`H_{c}=${shown(R`\left(X_{g},Y_{g}\right)`, "F_{sc}")}`);
  push("Sn", R`H_{n}=\sqrt{H_{x}^{2}+H_{y}^{2}}`);
  // Lengths grow with the size but level off, so a weak force shows and a
  // strong one fits.
  push(
    "Sl",
    R`H_{l}=\left\{H_{n}>0.005:0.9+\frac{3H_{n}}{H_{n}+0.6},0\right\}`
  );
  push(
    "Sd",
    R`H_{d}=\left(\frac{H_{x}}{H_{n}+10^{-9}},\frac{H_{y}}{H_{n}+10^{-9}}\right)`
  );
  push("Se", R`H_{e}=H_{c}+H_{l}H_{d}`);
  const showForce = R`\left\{M_{force}>0\right\}`;
  push("Fa", R`\left(1-t\right)H_{c}+tH_{e}${showForce}`, {
    hidden: false,
    color: "#111827",
    lineWidth: 4,
    domain: ["0", "1"],
  });
  push(
    "Fh",
    R`\operatorname{polygon}\left(H_{e}+0.3H_{d},H_{e}+0.18\left(-H_{d}.y,H_{d}.x\right),H_{e}-0.18\left(-H_{d}.y,H_{d}.x\right)\right)\left\{H_{n}>0.005\right\}${showForce}`,
    {
      hidden: false,
      color: "#111827",
      fill: true,
      fillOpacity: 1,
      lines: false,
    }
  );
  push(
    "Ta",
    R`T_{a}=\operatorname{sign}\left(H_{t}\right)\frac{4\left|H_{t}\right|}{\left|H_{t}\right|+0.6}`
  );
  push(
    "Tr",
    R`H_{c}+0.85\left(\cos\left(\frac{\pi}{2}+tT_{a}\right),\sin\left(\frac{\pi}{2}+tT_{a}\right)\right)${showForce}`,
    {
      hidden: false,
      color: "#8a4fc0",
      lineWidth: 3.5,
      domain: ["0", "1"],
    }
  );
  push("Te", R`T_{h}=\frac{\pi}{2}+T_{a}`);
  push(
    "Th",
    R`\operatorname{polygon}\left(H_{c}+0.85\left(\cos\left(T_{h}\right),\sin\left(T_{h}\right)\right)+0.28\operatorname{sign}\left(T_{a}\right)\left(-\sin\left(T_{h}\right),\cos\left(T_{h}\right)\right),H_{c}+1.0\left(\cos\left(T_{h}\right),\sin\left(T_{h}\right)\right),H_{c}+0.7\left(\cos\left(T_{h}\right),\sin\left(T_{h}\right)\right)\right)\left\{\left|H_{t}\right|>0.005\right\}${showForce}`,
    {
      hidden: false,
      color: "#8a4fc0",
      fill: true,
      fillOpacity: 1,
      lines: false,
    }
  );

  // ---- Motion ------------------------------------------------------------
  open("motion", "Engine: motion, on a table with friction");
  for (const [id, latex] of padRows()) push(id, latex);
  const run = R`M_{motion}=1`;
  for (const i of ALL) {
    push(`kg${i}`, R`k_{g${i}}=\left\{${run}:g_{s${i}},0\right\}`);
  }
  const pad = (i: number) => R`\left(a_{m${i}},b_{m${i}},k_{g${i}}\right)`;
  push("Kl", R`K_{l}=${all((i) => `k_{p}${pad(i)}`)}`);
  push("Ko", R`K_{o}=${all((i) => `0k_{r}${pad(i)}+${i}`)}`);
  push("Kn", R`K_{c0}=\cos\left(T_{g}\left[K_{o}\right]\right)`);
  push("Km", R`K_{s0}=\sin\left(T_{g}\left[K_{o}\right]\right)`);
  push(
    "Kp",
    R`K_{p}=\left(K_{l}.xK_{c0}-K_{l}.yK_{s0}+X_{g}\left[K_{o}\right],K_{l}.xK_{s0}+K_{l}.yK_{c0}+Y_{g}\left[K_{o}\right]\right)`
  );
  push(
    "Kr",
    R`K_{r}=${all((i) => R`k_{r}\left(a_{m${i}},b_{m${i}},k_{g${i}}\right)`)}`
  );
  // How deep circle (x, y, r) of magnet o sits in another's, and which way
  // out: a stiff push, limited by the step below.
  push(
    "Kd",
    R`K_{d}\left(x,y,z\right)=\left(\operatorname{total}\left(z\left(x-K_{p}.x\right)\right),\operatorname{total}\left(z\left(y-K_{p}.y\right)\right)\right)`
  );
  push(
    "Ke",
    R`K_{e}\left(d,r,o\right)=\frac{\left\{K_{o}=o:0,1\right\}\max\left(0,r+K_{r}+0.08-d\right)}{d+0.01}`
  );
  push(
    "Kc",
    R`K_{c}\left(x,y,r,o\right)=K_{d}\left(x,y,K_{e}\left(r_{d}\left(x,y,K_{p}\right),r,o\right)\right)`
  );
  push(
    "Kv",
    R`K_{v}=\left[K_{c}\left(K_{p}\left[j\right].x,K_{p}\left[j\right].y,K_{r}\left[j\right],K_{o}\left[j\right]\right)\operatorname{for}j=${upTo(R`\operatorname{length}\left(K_{o}\right)`)}\right]`
  );
  const perMagnet = (f: string) =>
    R`\left[${f}\operatorname{for}i=N_{f}\right]`;
  push(
    "Kx",
    R`K_{x}=${perMagnet(R`\operatorname{total}\left(K_{v}.x\left[K_{o}=i\right]\right)`)}`
  );
  push(
    "Ky",
    R`K_{y}=${perMagnet(R`\operatorname{total}\left(K_{v}.y\left[K_{o}=i\right]\right)`)}`
  );
  push(
    "kq",
    R`k_{q}=\left(K_{p}.x-X_{g}\left[K_{o}\right]\right)K_{v}.y-\left(K_{p}.y-Y_{g}\left[K_{o}\right]\right)K_{v}.x`
  );
  push(
    "Kt",
    R`K_{t}=${perMagnet(R`\operatorname{total}\left(k_{q}\left[K_{o}=i\right]\right)`)}`
  );
  // Each step: the pull, less the friction, never more than a little; then
  // half of any overlap undone. At full step two
  // poles crossed each other and back, and the force between them flipped
  // every time; t_o shortens the step as they close.
  // The gap from each magnet to the nearest other: steps shrink with it, so
  // two magnets settle against each other instead of bouncing.
  push(
    "Kg",
    R`K_{g}=\left[\min\left(r_{d}\left(K_{p}\left[j\right].x,K_{p}\left[j\right].y,K_{p}\right)-K_{r}-K_{r}\left[j\right]+\left\{K_{o}=K_{o}\left[j\right]:1000,0\right\}\right)\operatorname{for}j=${upTo(R`\operatorname{length}\left(K_{o}\right)`)}\right]`
  );
  push(
    "to",
    R`t_{o}=${perMagnet(R`\max\left(0.04,\min\left(1,\min\left(K_{g}\left[K_{o}=i\right]\right)\right)\right)`)}`
  );
  push("mF", R`f_{n}=\sqrt{F_{x}^{2}+F_{y}^{2}}+10^{-9}`);
  push(
    "ms",
    R`m_{s}=\left(1-h_{m}\right)t_{o}\frac{\min\left(0.12,1.5v_{speed}\max\left(0,f_{n}-f_{riction}\right)\right)}{f_{n}}`
  );
  const clamp = (s: string, c: string) =>
    R`\max\left(-${c},\min\left(${c},${s}\right)\right)`;
  push(
    "mx",
    R`m_{x}=m_{s}F_{x}+\left(1-h_{m}\right)${clamp("0.5K_{x}", "0.3")}`
  );
  push(
    "my",
    R`m_{y}=m_{s}F_{y}+\left(1-h_{m}\right)${clamp("0.5K_{y}", "0.3")}`
  );
  push(
    "mt",
    R`m_{t}=\left(1-h_{m}\right)\left(t_{o}\frac{${clamp(R`0.6v_{speed}\operatorname{sign}\left(T_{q}\right)\max\left(0,\left|T_{q}\right|-0.5f_{riction}\right)`, "0.12")}}{0.4+0.3a_{m}^{2}}+${clamp(R`\frac{0.3K_{t}}{a_{m}^{2}}`, "0.08")}\right)`
  );
  // Added on, not set, so a magnet in the hand stays there.
  const step = (v: string, by: string, wrap = (to: string) => to) =>
    ALL.map(
      (i) =>
        R`${v}_{m${i}}\to\left\{N_{m}\ge${i}:${wrap(R`${v}_{m${i}}+${by}\left[${i}\right]`)},${v}_{m${i}}\right\}`
    ).join(",");
  const turned = (to: string) =>
    R`\operatorname{mod}\left(${to}+\pi,2\pi\right)-\pi`;
  push(
    "move",
    R`u_{im}=${step("X", "m_{x}")},${step("Y", "m_{y}")},${step("T", "m_{t}", turned)},w_{p}\to0`
  );
  push(
    "turn",
    R`u_{pin}=A_{arth}\to\operatorname{mod}\left(A_{arth}+0.01v_{speed}+\pi,2\pi\right)-\pi`
  );

  // ---- Freezing ----------------------------------------------------------
  // Frozen reads a snapshot, so what is frozen costs nothing to drag past.
  open("freeze", "Engine: the buttons");
  const snapLines = [
    ...SNAP.map(([live, f]) => R`${f}\to ${live}`),
    R`B_{ef}\to B_{e}`,
  ].join(",");
  const cycle = (m: string, snap = "") =>
    R`${m}\to\operatorname{mod}\left(${m}+1,3\right)${snap ? `,${snap}` : ""}`;
  push(
    "btV",
    R`b_{t0}=${cycle("M_{field}", R`A_{f}\to A_{s},D_{af}\to D_{a}`)}`
  );
  push("btL", R`b_{t1}=${cycle("M_{lines}", snapLines)}`);
  // Its angles are only worked out while it is dynamic, so frozen keeps
  // the last ones.
  push(
    "btC",
    R`b_{t2}=${cycle("M_{compass}", R`C_{f}\to C_{a},D_{cf}\to D_{c}`)}`
  );
  push(
    "btF",
    R`b_{t3}=${cycle(
      "M_{force}",
      R`F_{sf}\to H_{x},F_{sg}\to H_{y},F_{sh}\to H_{t},F_{sc}\to H_{c}`
    )}`
  );
  push("btE", R`b_{t4}=${cycle("M_{earth}")}`);
  push("btM", R`b_{t5}=M_{motion}\to3-M_{motion}`);
  push("btP", R`b_{t6}=N_{m}\to\min\left(${MAX_MAGNETS},N_{m}+1\right)`);
  push("btQ", R`b_{t7}=N_{m}\to\max\left(1,N_{m}-1\right)`);

  // ---- On the graph ------------------------------------------------------
  open("buttons", "Buttons on the graph");
  push(
    "strip",
    R`\operatorname{polygon}\left(\left(-60,9.75\right),\left(60,9.75\right),\left(60,60\right),\left(-60,60\right)\right)`,
    {
      hidden: false,
      color: "#f4f6f9",
      fill: true,
      fillOpacity: 1,
      lines: false,
    }
  );
  push("rule", R`y=9.75`, {
    hidden: false,
    color: "#c9d1dc",
    lineWidth: 1,
    lineOpacity: "1",
  });
  const button = (
    id: string,
    x: string,
    label: string,
    action: string,
    when: string,
    color: string,
    size = 0.9
  ) =>
    push(id, R`\left(${x}\right)${when}`, {
      hidden: false,
      points: true,
      lines: false,
      pointSize: 0,
      label,
      labelSize: size,
      labelOrientation: "above",
      color,
      click: action,
    });
  const OFF = "#9a9a9a";
  const ON = "#1d7a46";
  const ICE = "#2c66ac";
  const three = (
    id: string,
    x: string,
    name: string,
    m: string,
    action: string
  ) => {
    const states = [
      ["off", OFF],
      ["dynamic", ON],
      ["frozen", ICE],
    ];
    states.forEach(([word, color], k) =>
      button(
        `${id}${k}`,
        x,
        `${name}: ${word}`,
        action,
        R`\left\{${m}=${k}\right\}`,
        color
      )
    );
  };
  button(
    "g_m1",
    "-7.8,10.65",
    "Magnets: dynamic",
    "b_{t5}",
    R`\left\{M_{motion}=1\right\}`,
    ON
  );
  button(
    "g_m2",
    "-7.8,10.65",
    "Magnets: frozen",
    "b_{t5}",
    R`\left\{M_{motion}=2\right\}`,
    ICE
  );
  three("g_v", "-3,10.65", "Field", "M_{field}", "b_{t0}");
  three("g_l", "1.7,10.65", "Lines", "M_{lines}", "b_{t1}");
  three("g_c", "7.2,10.65", "Compasses", "M_{compass}", "b_{t2}");
  three("g_f", "-7.8,9.85", "Forces", "M_{force}", "b_{t3}");
  three("g_e", "-3,9.85", "Earth", "M_{earth}", "b_{t4}");
  button("g_p", "1.7,9.85", "＋ magnet", "b_{t6}", "", "#222222");
  button("g_q", "7.2,9.85", "－ magnet", "b_{t7}", "", "#222222");

  // Density: a knob on a short track each. Grey while its layer is off.
  ["field", "lines", "compass"].forEach((name, k) => {
    const x = -10 + 6.8 * k;
    const title = ["Field", "Line", "Compass"][k];
    const on = R`\left\{M_{${name}}>0:1,0.35\right\}`;
    push(`d_t${k}`, R`\left(${num(x)},11.9\right)`, {
      hidden: false,
      points: true,
      lines: false,
      pointSize: 0,

      label: `${title} density`,
      labelSize: 0.9,
      labelOrientation: "right",
      color: "#4a5568",
    });
    push(`d_r${k}`, R`\left(${num(x + 3.75)}+2.4t,11.9\right)`, {
      hidden: false,
      color: "#b4bfcc",
      lineWidth: 4,
      lineOpacity: "1",
      domain: ["0", "1"],
    });
    push(`d_k${k}`, R`\left(${num(x + 3.45)}+0.3q_{${name}},11.9\right)`, {
      hidden: false,
      points: true,
      dragMode: "X",
      color: "#2c66ac",
      pointSize: 12,
      pointOpacity: on,
    });
  });

  // ---- Handles, last so they are on top ----------------------------------
  open("handles", "Handles");
  for (const i of ALL) {
    push(`h${i}`, R`H_{${i}}=\left(X_{m${i}},Y_{m${i}}\right)`, {
      hidden: false,
      points: true,
      dragMode: "XY",
      color: "#ffffff",
      pointSize: R`\left\{N_{m}\ge${i}:10,0\right\}`,
      pointOpacity: R`\left\{N_{m}\ge${i}:0.95,0\right\}`,
    });
    // The length is read through a list and the place through the point
    // above, so Desmos can only answer a drag by turning T: measured
    // 2026-12-21, written with X_i it moved the magnet instead.
    push(
      `r${i}`,
      R`\left(\left(a_{m}\left[${i}\right]+0.55\right)\cos\left(T_{m${i}}\right)+H_{${i}}.x,\left(a_{m}\left[${i}\right]+0.55\right)\sin\left(T_{m${i}}\right)+H_{${i}}.y\right)`,
      {
        hidden: false,
        points: true,
        dragMode: "XY",
        color: "#8a97a8",
        pointSize: 8,
        pointOpacity: "0.9",
      }
    );
  }
  push(
    "ip",
    R`i_{p}=\left(${upTo("N_{m}")}\left[S_{m}=6\right]\right)\left[1\right]`
  );
  for (let c = 1; c <= MAX_CORNERS; c++) {
    const t = num((2 * Math.PI * (c - 1)) / MAX_CORNERS);
    push(
      `k${c}`,
      R`\left(r_{m${c}}\cos\left(${t}+T_{m}\left[i_{p}\right]\right)+X_{m}\left[i_{p}\right],r_{m${c}}\sin\left(${t}+T_{m}\left[i_{p}\right]\right)+Y_{m}\left[i_{p}\right]\right)`,
      {
        hidden: false,
        points: true,
        dragMode: "XY",
        color: "#e0a020",
        pointSize: 9,
      }
    );
  }

  // Desmos works out every row, drawn or not, so a feature that is off would
  // cost as much as one that is on. Behind a condition that is false it is
  // dropped before it is compiled.
  const NO_POINT = "p_{0}";
  const NONE = R`\left[\right]`;
  const gates = [
    [R`M_{force}>0`, NO_POINT, ["Sc", "Sd", "Se"]],
    [R`M_{force}>0`, NONE, ["Sx", "Sy", "St", "Sn", "Sl", "Ta", "Te"]],
    [run, NO_POINT, ["Kl", "Kp", "Kv"]],
    [
      run,
      NONE,
      [
        "Kr",
        "Ko",
        "Kx",
        "Ky",
        "kq",
        "Kt",
        "Kg",
        "to",
        "mF",
        "ms",
        "mx",
        "my",
        "mt",
      ],
    ],
    [R`M_{lines}>0`, NO_POINT, ["Ls", "z0"]],
    [R`M_{lines}>0`, NONE, ["cs", "qs", "is", "fs", "gs", "ai", "ks"]],
    [R`M_{field}>0`, NONE, ["vfS", "vfT"]],
    [R`M_{compass}>0`, NONE, ["ca"]],
  ];
  for (const [when, none, keys] of gates)
    for (const key of keys) {
      const item = scene.find((x) => x.key === key)!;
      const at = item.latex.indexOf("=");
      item.latex = R`${item.latex.slice(0, at)}=\left\{${when}:${item.latex.slice(at + 1)},${none}\right\}`;
    }

  return named(variables, scene, groups);
}

/**
 * Drawn rows by the part they belong to, which names their checkbox in the
 * presets window (see `parts.ts`). In Majestic mode the magnets stay, with
 * their letters and handles, and the rest is hidden: the flow is the field.
 */
const PARTS: Readonly<Record<string, string>> = {
  vfA: "fieldarrows",
  Ls: "fieldlines1",
  aw: "fieldlines2",
  cN: "compass1",
  cS: "compass2",
  bodyN: "magnet1",
  bodyS: "magnet2",
  wind: "magnet3",
  labN: "magnet4",
  labS: "magnet5",
  Fa: "forces1",
  Fh: "forces2",
  Tr: "forces3",
  Th: "forces4",
  strip: "buttons1",
  rule: "buttons2",
};
const HANDLE = /^[hrk]\d$/;

/**
 * The rows with their keys and names as the graph gets them. The names they
 * define end in `vt`, as every preset's helpers do, so they cannot meet a
 * name of the user's: the calculator would refuse both.
 */
function named(
  variables: GalleryVariable[],
  scene: SceneItem[],
  groups: SceneGroup[]
) {
  const helpers = new Set(
    scene.flatMap((item) => {
      const defined = /^([A-Za-z]_\{\w+\})(?:\\left\([^=]*\\right\))?=/.exec(
        item.latex
      );
      return defined === null ? [] : [defined[1]];
    })
  );
  // Commands are matched too, to be stepped over: a name can follow another
  // letter with no gap, as in `av_{a}`, but never a command's.
  const own = (latex: string) =>
    latex
      .replace(/\\[A-Za-z]+|[A-Za-z]_\{\w+\}/g, (name) =>
        helpers.has(name) ? `${name.slice(0, -1)}vt}` : name
      )
      .replace(/(?<![A-Za-z\\])B(?=\\left\(x,y\\right\)=)/, "B_{mag}");
  const maybe = <T>(value: T) =>
    (typeof value === "string" ? own(value) : value) as T;
  return {
    variables,
    groups,
    scene: scene.map((item): SceneItem => {
      const drawn = item.hidden !== true;
      const key = PARTS[item.key] ?? item.key;
      const button =
        drawn && PARTS[item.key] === undefined && !HANDLE.test(key);
      return {
        ...item,
        key: button
          ? `buttons3${key}`
          : drawn && HANDLE.test(key)
            ? `handle${key}`
            : key,
        latex: own(item.latex),
        ...(item.colorLatex && { colorLatex: own(item.colorLatex) }),
        ...(item.click && { click: own(item.click) }),
        ...(item.pointSize !== undefined && {
          pointSize: maybe(item.pointSize),
        }),
        ...(item.pointOpacity !== undefined && {
          pointOpacity: maybe(item.pointOpacity),
        }),
        ...(drawn && !/^(handle|magnet)/.test(key) && !HANDLE.test(key)
          ? { explains: true }
          : {}),
      };
    }),
    /** Moving: a fresh copy, then a step from it, by turns. */
    ticker: {
      handlerLatex: own(
        R`\left\{M_{motion}=1:\left\{w_{s}=w_{0}:u_{im},w_{p}=1:u_{im},u_{cp}\right\},M_{force}=1:\left\{\left|w_{s}-w_{0}\right|>0:u_{cp}\right\},M_{compass}=1:\left\{\left|w_{s}-w_{0}\right|>0:u_{cp}\right\}\right\},\left\{M_{field}=1:\left\{\left|w_{s}-w_{1}\right|>0:u_{cv}\right\}\right\},\left\{M_{earth}=1:u_{pin}\right\}`
      ),
      minStepLatex: "30",
      owner: own("u_{cp}"),
    },
  };
}

/** The preset, but for its 3D form, which is a bar's (`bar-magnet-3d.ts`). */
export function magnets(space: GalleryPreset["space"]): GalleryPreset {
  const { variables, scene, groups, ticker } = build();
  return {
    id: "magnets",
    name: "Magnets",
    category: "ap2",
    apUnit: 12,
    blurb:
      "Up to six magnets to drag, turn and reshape: bar, horseshoe, disc, ring, coil, polygon or dipole. Their field as arrows and lines, compasses, the forces and torques between them, and the Earth's field, each on, off or frozen. On Desmos 3D, one bar magnet.",
    xLatex: MAGNET_FIELD.x,
    yLatex: MAGNET_FIELD.y,
    clockParameters: MAGNET_PARAMETERS,
    variables,
    scene,
    groups,
    ticker,
    drawsField: true,
    view: { x: 0, y: 1.5, halfWidth: 11, halfHeight: 11 },
    onPaper: true,
    palette: "plasma",
    // Fixed, and well below the poles' own: by those, all else is the one dark
    // colour.
    colorScale: 0.12,
    extent: 10,
    flow: flow2D({ speed: 0.35, normalize: true, opacity: 0.7 }),
    space,
  };
}
