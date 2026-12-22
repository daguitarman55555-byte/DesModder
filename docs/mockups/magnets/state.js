/**
 * The magnet simulator as a plain Desmos graph: every row here is ordinary
 * Desmos, so the graph works with no extension installed.
 *
 * Field. A magnet is a thin flat plate, magnetised along its own x. The
 * field outside comes from magnetic charge M·n on its edges, and each edge is
 * a line of charge. A line from P1 to P2, seen at distances r1 and r2, with
 * s = r1 + r2, has the exact field
 *
 *     B = 2 L λ / (s² − L²) · (r̂1 + r̂2),
 *
 * two square roots an edge, no logs or arctangents. Every shape is a list of
 * edges, so shapes, and magnets, simply join into one list.
 *
 * Lines. Traced by a recursive function, p(n, i) = step(p(n−1, i)), with
 * steps that grow with the distance from the nearest edge. North edges send
 * lines out and south edges are traced back, so a loop is met from both ends
 * and each needs half the steps.
 */
(function (root) {
  const R = String.raw;
  const MAX = 6;
  const CORNERS = 8;
  const ALL = Array.from({ length: MAX }, (_, i) => i + 1);
  const SHAPES = [
    "Bar",
    "Horseshoe",
    "Disc",
    "Ring",
    "Coil",
    "Polygon",
    "Dipole",
  ];
  const RED = R`\operatorname{rgb}\left(214,75,62\right)`;
  const BLUE = R`\operatorname{rgb}\left(52,113,184\right)`;

  const pt = (x, y) => R`\left(${x},${y}\right)`;
  const list = (xs) => R`\left[${xs.join(",")}\right]`;
  const join = (xs) => R`\operatorname{join}\left(${xs.join(",")}\right)`;
  const upTo = (n) => R`\left[1...${n}\right]`;
  const num = (x) => String(Math.round(x * 1e5) / 1e5);

  // ---- Shapes, in the magnet's own frame -----------------------------------
  // Desmos rescans the text of the whole graph whenever a slider moves, so the
  // shapes are formulas, not tables of numbers: as tables they were a third of
  // the graph.
  //
  // Each edge runs counterclockwise round the material, so its charge M·n·L
  // is simply how far it climbs in y. Shape 0 is a magnet not in use.
  const pick = (cases, other) =>
    R`\left\{${cases.map(([s, v]) => `s=${s}:${v}`).join(",")},${other}\right\}`;
  const at = (...ps) => list(ps.map(([x, y]) => pt(x, y)));
  const abs3 = "\\left(a,b,s\\right)";
  /** Rows [id, latex] that define the shapes. */
  function shapeRows() {
    const turn = (n) => R`\frac{\pi}{${n}}`;
    const circle = (t) =>
      R`\left(\cos\left(${t}\right),\sin\left(${t}\right)\right)`;
    // The horseshoe's half-height is 0.8a and its arms' width w_h; o_r is the
    // ring's hole.
    const inner = R`\left(0.8a-w_{h}\left(a,b\right)\right)`;
    const back = R`\left(0.2a,0\right)`;
    const hole = R`o_{r}\left(a,b\right)`;
    return [
      // No points. Not [1...0], which Desmos counts down: [1, 0].
      [
        "p0",
        R`p_{0}=\left[\left(0,0\right)\right]\left[\left[1\right]=0\right]`,
      ],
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
  function padRows() {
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
            [2, R`${half}+0\left(\left[1...8\right]\right)`],
            [3, R`\left[a\right]`],
            [4, R`\left[a\right]`],
            [6, join([R`\left[0.8\min\left(r_{l}\right)\right]`, "0.15r_{l}"])],
            [7, R`\left[0.3\right]`],
          ],
          R`b+0\left(\left[1...5\right]\right)`
        )}`,
      ],
    ];
  }
  const ALL_CORNERS = Array.from({ length: CORNERS }, (_, c) => `r_{${c + 1}}`);

  function magnetState(options = {}) {
    const rows = [];
    let folder;
    const open = (id, title, collapsed = true) => {
      folder = id;
      rows.push({ type: "folder", id, title, collapsed });
    };
    const push = (id, latex, extra = {}) =>
      rows.push({
        type: "expression",
        id,
        latex,
        hidden: true,
        color: "#2c3646",
        folderId: folder,
        ...extra,
      });
    const slider = (name, value, min, max, step) =>
      push(`v_${name.replace(/[^A-Za-z0-9]/g, "")}`, `${name}=${value}`, {
        slider: {
          hardMin: true,
          hardMax: true,
          min: String(min),
          max: String(max),
          ...(step ? { step: String(step) } : {}),
        },
      });
    const text = (t) =>
      rows.push({
        type: "text",
        id: `t${rows.length}`,
        text: t,
        ...(folder ? { folderId: folder } : {}),
      });
    /** One value a magnet, for those in use. */
    const each = (name) =>
      R`${list(ALL.map((i) => `${name}_{${i}}`))}\left[${upTo("N_{m}")}\right]`;

    const start = options.magnets ?? [
      { s: 1, x: -3.5, y: 0, t: 0, a: 1.6, b: 0.5 },
      { s: 1, x: 3.5, y: 0, t: 0, a: 1.6, b: 0.5 },
      { s: 2, x: 0, y: 5, t: 0, a: 1.6, b: 0.5 },
      { s: 3, x: 0, y: -5, t: 1.571, a: 1.1, b: 0.5 },
      { s: 5, x: -6.5, y: 5, t: 0, a: 1.6, b: 0.6 },
      { s: 7, x: 6.5, y: -5, t: 0, a: 1, b: 0.4 },
    ];
    const count = options.count ?? 1;

    text(
      "MAGNETS. Drag a magnet by its middle, turn it by the grey dot at its north end, and click its body to change its shape. Everything here is plain Desmos."
    );

    // ---- Controls ----------------------------------------------------------
    open("f_controls", "Controls: what is shown, and Dynamic or Frozen", false);
    slider("N_{m}", count, 1, MAX, 1);
    text(
      "Shapes: 1 bar, 2 horseshoe, 3 disc, 4 ring, 5 coil, 6 polygon, 7 dipole."
    );
    text("Show: 0 off, 1 dynamic, 2 frozen.");
    slider("M_{field}", options.field ?? 1, 0, 2, 1);
    slider("M_{lines}", options.lines ?? 1, 0, 2, 1);
    slider("M_{compass}", options.compass ?? 0, 0, 2, 1);
    slider("M_{force}", options.force ?? 0, 0, 2, 1);
    slider("M_{earth}", options.earth ?? 0, 0, 2, 1);
    text("Density of each, 1 to 9: also the three sliders on the graph.");
    slider("q_{field}", options.fieldDensity ?? 5, 1, 9, 1);
    slider("q_{lines}", options.lineDensity ?? 5, 1, 9, 1);
    slider("q_{compass}", options.compassDensity ?? 5, 1, 9, 1);
    text(
      "The magnets themselves: 1 dynamic (they move), 2 frozen (they stay)."
    );
    slider("M_{motion}", options.motion ?? 2, 1, 2, 1);

    // ---- Each magnet -------------------------------------------------------
    for (const i of ALL) {
      const m = start[i - 1];
      open(`f_m${i}`, `Magnet ${i}`, i > 1);
      slider(`S_{${i}}`, m.s, 1, SHAPES.length, 1);
      slider(`p_{${i}}`, m.p ?? 1, -3, 3, 0.1);
      slider(`X_{${i}}`, m.x, -15, 15);
      slider(`Y_{${i}}`, m.y, -15, 15);
      // One turn: with a wider range, Desmos answered a drag of the ring
      // with an angle dozens of turns away.
      slider(`T_{${i}}`, m.t, -3.1416, 3.1416);
      slider(`a_{${i}}`, m.a, 0.6, 4, 0.05);
      slider(`b_{${i}}`, m.b, 0.2, 1.5, 0.05);
      text("1 holds this magnet still while the others move.");
      slider(`h_{${i}}`, 0, 0, 1, 1);
    }

    open("f_extra", "Settings: lines, coil turns, polygon corners, Earth");
    slider("K_{steps}", 135, 40, 150, 1);
    slider("n_{turns}", 10, 1, 30, 1);
    slider("W_{field}", options.width ?? 14, 5, 25, 1);
    slider("E_{arth}", 0.15, 0, 1, 0.01);
    slider("A_{arth}", 1.571, -3.1416, 3.1416);
    slider("v_{speed}", 1, 0.1, 3, 0.1);
    slider("f_{riction}", 0.005, 0, 0.1, 0.001);
    const corners = [1.6, 1.3, 1, 1.3, 1.6, 1.3, 1, 1.3];
    corners.forEach((r, c) => slider(`r_{${c + 1}}`, r, 0.3, 4, 0.01));

    // ---- Engine ------------------------------------------------------------
    open("f_engine", "Engine: the shapes and the field");
    // Four steps of density halve the spacing, or double the lines.
    push("dF", R`D_{field}=2^{\frac{5-q_{field}}{4}}`);
    push("dC", R`D_{grid}=2\cdot2^{\frac{5-q_{compass}}{4}}`);
    push("dL", R`K_{lines}=14\cdot2^{\frac{q_{lines}-5}{4}}`);
    for (const [id, latex] of shapeRows()) push(id, latex);
    for (const n of ["S", "p", "X", "Y", "T", "a", "b", "h"])
      push(`l${n}`, R`${n}_{m}=${each(n)}`);
    // Desmos recompiles every row that reads a slider when it moves, and that,
    // not the arithmetic, is what a drag costs. So everything that does not
    // depend on where the magnets are is worked out in their own frames first,
    // and a moving magnet touches only the few rows that place it.
    push("lC", R`C_{m}=\cos\left(T_{m}\right)`);
    push("lS", R`D_{m}=\sin\left(T_{m}\right)`);
    const args = (i) => R`\left(a_{${i}},b_{${i}},g_{s${i}}\right)`;
    const all = (f) => join(ALL.map(f));
    for (const i of ALL)
      push(`gs${i}`, R`g_{s${i}}=\left\{N_{m}\ge${i}:S_{${i}},0\right\}`);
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
      R`R_{o}\left(q,o\right)=\left(q.xC_{m}\left[o\right]-q.yD_{m}\left[o\right]+X_{m}\left[o\right],q.xD_{m}\left[o\right]+q.yC_{m}\left[o\right]+Y_{m}\left[o\right]\right)`
    );
    push("P1", R`P_{1}=R_{o}\left(U_{1},O_{e}\right)`);
    push("P2", R`P_{2}=R_{o}\left(U_{2},O_{e}\right)`);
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
      R`s_{cp}=${COPY.map(([, name, live]) => R`${name}\to ${live}`).join(",")},w_{p}\to1`
    );

    // The edges the lines are drawn from: the magnets', or a snapshot.
    const SNAP = [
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

    // The field, in two steps, since Desmos takes no with inside a with: the
    // distances to every edge's ends, then the sum over the edges.
    push(
      "rd",
      R`r_{d}\left(x,y,P\right)=\sqrt{\left(x-P.x\right)^{2}+\left(y-P.y\right)^{2}}`
    );
    push(
      "Bk",
      R`B_{k}\left(x,y,P,Q,w,r,q\right)=\left(\operatorname{total}\left(w\left(\frac{x-P.x}{r}+\frac{x-Q.x}{q}\right)\right),\operatorname{total}\left(w\left(\frac{y-P.y}{r}+\frac{y-Q.y}{q}\right)\right)\right)`
    );
    push(
      "Bj",
      R`B_{j}\left(x,y,P,Q,G,L,r,q\right)=B_{k}\left(x,y,P,Q,\frac{G}{\left(r+q\right)^{2}-L},r,q\right)`
    );
    const field = (P1, P2, G, L2, E, soft = "") =>
      R`B_{j}\left(x,y,${P1},${P2},${G},${L2}${soft},r_{d}\left(x,y,${P1}\right),r_{d}\left(x,y,${P2}\right)\right)+${E}`;
    push(
      "B",
      R`B\left(x,y\right)=${field("P_{1}", "P_{2}", "G_{e}", "L_{2}", "B_{e}")}`
    );
    push(
      "near",
      R`d_{n}\left(x,y\right)=0.5\sqrt{\min\left(\left(\sqrt{\left(x-P_{1}.x\right)^{2}+\left(y-P_{1}.y\right)^{2}}+\sqrt{\left(x-P_{2}.x\right)^{2}+\left(y-P_{2}.y\right)^{2}}\right)^{2}-L_{2}\right)}`
    );

    // From the stored copy, for the compasses.
    push(
      "Bc",
      R`B_{c}\left(x,y\right)=${field("P_{1g}", "P_{2g}", "G_{g}", "L_{2g}", "B_{eg}")}`
    );

    // ---- The vector field --------------------------------------------------
    // B itself at every point of a grid: which way by the arrow, how strong by
    // its length and its colour. The field falls off as 1/r^3, so both go by
    // its logarithm: to scale, all but the arrows at the poles would be dots.
    // It reads a copy. Reading the magnets themselves, the arrows follow a
    // drag half as often again, but every other drag, with the field off or
    // frozen, is up to three times slower.
    open("f_field", "Engine: the vector field, B at every grid point");
    //
    // Its copy is its own: the other one changes with every step the magnets
    // take, and would wake these rows each time with the field off.
    const FIELD_COPY = [
      ["vfP1", "P_{1v}", "P_{1}", R`\left[\left(0,0\right)\right]`],
      ["vfP2", "P_{2v}", "P_{2}", R`\left[\left(0,0\right)\right]`],
      ["vfGe", "G_{v}", "G_{e}", R`\left[0\right]`],
      ["vfL2", "L_{2v}", "L_{2}", R`\left[1\right]`],
      ["vfX", "X_{v}", "X_{m}", R`\left[0\right]`],
      ["vfY", "Y_{v}", "Y_{m}", R`\left[0\right]`],
      ["vfT", "T_{v}", "T_{m}", R`\left[0\right]`],
      ["vfE", "B_{ev}", "B_{e}", R`\left(0,0\right)`],
      ["vfw", "w_{1}", "w_{s}", "-1"],
    ];
    for (const [id, name, , first] of FIELD_COPY) push(id, R`${name}=${first}`);
    push(
      "vfcp",
      R`s_{cv}=${FIELD_COPY.map(([, name, live]) => R`${name}\to ${live}`).join(",")}`
    );
    push(
      "vfB",
      R`B_{v}\left(x,y\right)=${field("P_{1v}", "P_{2v}", "G_{v}", "L_{2v}", "B_{ev}")}`
    );
    push(
      "vfG",
      R`A_{g}=\left[\left(x,y\right)\operatorname{for}x=D_{field}\cdot\left[-\operatorname{floor}\left(\frac{W_{field}}{D_{field}}\right)...\operatorname{floor}\left(\frac{W_{field}}{D_{field}}\right)\right],y=D_{field}\cdot\left[-\operatorname{floor}\left(\frac{9.5}{D_{field}}\right)...\operatorname{floor}\left(\frac{9.2}{D_{field}}\right)\right]\right]`
    );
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
    push(
      "vfL",
      R`A_{l}=\left[B_{v}\left(q.x,q.y\right)\left\{i_{o}\left(q.x-X_{v},q.y-Y_{v}\right)>0:0,1\right\}\operatorname{for}q=A_{g}\right]`
    );
    push("vfF", R`A_{f}=\left[\left(0,0\right)\right]`);
    push("vfS", R`A_{s}=\left\{M_{field}=2:A_{f},A_{l}\right\}`);
    push("vfN", R`A_{n}=\sqrt{A_{s}.x^{2}+A_{s}.y^{2}}+10^{-9}`);
    push(
      "vfU",
      R`A_{u}=\min\left(1,\max\left(0,\frac{\log\left(A_{n}\right)+2.7}{3}\right)\right)`
    );
    push("vfD", R`A_{d}=\frac{D_{field}}{A_{n}}A_{s}`);
    push("vfP", R`A_{p}=\left(-A_{d}.y,A_{d}.x\right)`);
    push("vfH", R`A_{h}=0.18+0.28A_{u}`);
    push(
      "vfC",
      R`A_{c}=\operatorname{rgb}\left(205-120A_{u},214-170A_{u},226-70A_{u}\right)`
    );
    push(
      "vfM",
      R`A_{m}=A_{g}\left[1...\operatorname{length}\left(A_{s}\right)\right]`
    );
    push(
      "vfA",
      (() => {
        const at = (along, across) => R`A_{m}+${along}A_{d}${across}A_{h}A_{p}`;
        const neck = R`0.25A_{h}`;
        return R`\operatorname{polygon}\left(${[
          at("-A_{h}", "-0.09"),
          at(neck, "-0.09"),
          at(neck, "-0.34"),
          "A_{m}+A_{h}A_{d}",
          at(neck, "+0.34"),
          at(neck, "+0.09"),
          at("-A_{h}", "+0.09"),
        ].join(",")}\right)`.replaceAll("+-", "-");
      })(),
      {
        hidden: false,
        fill: true,
        fillOpacity: "1",
        lines: false,
        colorLatex: "A_{c}",
      }
    );

    // ---- Field lines -------------------------------------------------------
    open("f_lines", "Engine: field lines");
    const src = (live, frozen) =>
      R`\left\{M_{lines}=2:${frozen},${live}\right\}`;
    push("lP1", R`Q_{1}=${src(...SNAP[0])}`);
    push("lP2", R`Q_{2}=${src(...SNAP[1])}`);
    push("lG", R`Q_{g}=${src(...SNAP[2])}`);
    push("lL", R`Q_{l}=${src(...SNAP[3])}`);
    push("lE", R`Q_{b}=${src("B_{e}", "B_{ef}")}`);
    push(
      "lB",
      R`B_{l}\left(x,y\right)=${field("Q_{1}", "Q_{2}", "Q_{g}", "Q_{l}", "Q_{b}")}`
    );
    push(
      "ln",
      R`d_{l}\left(x,y\right)=0.5\sqrt{\min\left(\left(\sqrt{\left(x-Q_{1}.x\right)^{2}+\left(y-Q_{1}.y\right)^{2}}+\sqrt{\left(x-Q_{2}.x\right)^{2}+\left(y-Q_{2}.y\right)^{2}}\right)^{2}-Q_{l}\right)}`
    );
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
      R`M_{t}=\left\{M_{lines}=0:0,\min\left(2\operatorname{floor}\left(\frac{9900}{K_{steps}+2}\right)\left(1-\frac{E_{0}}{2}\right),2\operatorname{round}\left(K_{lines}\frac{\operatorname{total}\left(c_{w}\right)}{4}\right)\right)\right\}`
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
    push(
      "gs",
      R`g_{n}=\operatorname{sign}\left(Q_{g}\left[i_{s}\right]\right)`
    );
    push(
      "z0",
      R`Z_{0}=Q_{1}\left[i_{s}\right]+f_{s}\left(Q_{2}\left[i_{s}\right]-Q_{1}\left[i_{s}\right]\right)+\frac{0.06}{\sqrt{Q_{l}\left[i_{s}\right]}}\left(Q_{2}\left[i_{s}\right].y-Q_{1}\left[i_{s}\right].y,Q_{1}\left[i_{s}\right].x-Q_{2}\left[i_{s}\right].x\right)`
    );
    push("un", R`u_{n}\left(v\right)=\frac{v}{\sqrt{v.x^{2}+v.y^{2}}}`);
    // Midpoint steps: short by the poles, short enough to look round in view,
    // long far out. None once it has arrived. Points of the finished list are
    // never read back to smooth it: measured, that cost two frames in three,
    // and more steps cost next to nothing.
    push(
      "sz",
      R`s_{z}\left(d\right)=\left\{d<0.05:0,\min\left(0.12d+0.02,0.35+0.35\max\left(0,d-9\right)\right)\right\}`
    );
    push(
      "mid",
      R`m_{d}\left(v,w,h\right)=v+hu_{n}\left(B_{l}\left(w.x,w.y\right)\right)`
    );
    push(
      "st1",
      R`s_{2}\left(v,h\right)=m_{d}\left(v,m_{d}\left(v,v,0.5h\right),h\right)`
    );
    push(
      "st",
      R`s_{t}\left(v,g\right)=s_{2}\left(v,g\cdot s_{z}\left(d_{l}\left(v.x,v.y\right)\right)\right)`
    );
    push(
      "p",
      R`p_{t}\left(n,i\right)=\left\{n=0:Z_{0}\left[i\right],s_{t}\left(p_{t}\left(n-1,i\right),g_{n}\left[i\right]\right)\right\}`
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
        lineWidth: "1.8",
        lineOpacity: "0.9",
      }
    );
    // An arrowhead on each line out of a north edge, pointing along B.
    push(
      "ai",
      R`a_{i}=\left(K_{steps}+2\right)\left(\left[1...\operatorname{length}\left(k_{s}\right)\right]\left[g_{n}\left[k_{s}\right]>0\right]-1\right)+21`
    );
    push("ah", R`a_{h}=L_{s}\left[a_{i}\right]`);
    push("ad", R`a_{d}=u_{n}\left(L_{s}\left[a_{i}+1\right]-a_{h}\right)`);
    push(
      "aw",
      R`\operatorname{polygon}\left(a_{h}+0.17a_{d},a_{h}-0.12a_{d}+0.1\left(-a_{d}.y,a_{d}.x\right),a_{h}-0.12a_{d}-0.1\left(-a_{d}.y,a_{d}.x\right)\right)`,
      {
        hidden: false,
        color: "#5a6b85",
        fill: true,
        fillOpacity: "1",
        lines: false,
      }
    );

    // ---- Compasses ---------------------------------------------------------
    open("f_compass", "Engine: compasses");
    push(
      "cg",
      R`C_{g}=\left[\left(x,y\right)\operatorname{for}x=\left[-10,-10+D_{grid}...10\right],y=\left[-8,-8+D_{grid}...8\right]\right]`
    );
    push(
      "cl",
      R`C_{l}=\left[\arctan\left(v.y,v.x\right)\operatorname{for}v=\left[B_{c}\left(q.x,q.y\right)\operatorname{for}q=C_{g}\right]\right]`
    );
    push("cf", R`C_{f}=\left[0\right]`);
    push("ca", R`C_{a}=\left\{M_{compass}=2:C_{f},C_{l}\right\}`);
    push(
      "cd",
      R`C_{d}=0.27D_{grid}\left(\cos\left(C_{a}\right),\sin\left(C_{a}\right)\right)`
    );
    push(
      "cc",
      R`C_{c}=C_{g}\left[1...\operatorname{length}\left(C_{a}\right)\right]`
    );
    const needle = (sign) =>
      R`\operatorname{polygon}\left(C_{c}${sign}C_{d},C_{c}+0.22\left(-C_{d}.y,C_{d}.x\right),C_{c}-0.22\left(-C_{d}.y,C_{d}.x\right)\right)\left\{M_{compass}>0\right\}`;
    for (const [id, sign, color] of [
      ["cN", "+", "#c83e30"],
      ["cS", "-", "#2c66ac"],
    ])
      push(id, needle(sign), {
        hidden: false,
        fill: true,
        fillOpacity: "0.4",
        lines: false,
        color,
      });

    // ---- Bodies ------------------------------------------------------------
    open("f_bodies", "Drawing: the magnets");
    // Clicking a body steps its magnet to the next shape.
    const nextShape = ALL.map(
      (i) =>
        R`S_{${i}}\to\left\{\operatorname{index}=${i}:\operatorname{mod}\left(S_{${i}},${SHAPES.length}\right)+1,S_{${i}}\right\}`
    ).join(",");
    for (const [id, part, sign] of [
      ["N", "n", ">"],
      ["S", "s", "<"],
    ]) {
      const own = (i) => R`b_{${part}}${args(i)}`;
      push(`b${id}l`, R`B_{l${part}}=${all(own)}`);
      push(`b${id}o`, R`B_{o${part}}=${all((i) => `0${own(i)}.x+${i}`)}`);
      push(
        `b${id}w`,
        R`B_{w${part}}=R_{o}\left(B_{l${part}},B_{o${part}}\right)`
      );
      push(
        `c${id}c`,
        R`c_{ol${part}}=\left\{p_{m}=0:\operatorname{rgb}\left(140,140,140\right),p_{m}${sign}0:${RED},${BLUE}\right\}`
      );
      push(
        `body${id}`,
        R`\left[\operatorname{polygon}\left(B_{w${part}}\left[B_{o${part}}=i\right]\right)\operatorname{for}i=${upTo("N_{m}")}\right]`,
        {
          hidden: false,
          fill: true,
          fillOpacity: "1",
          lines: true,
          lineWidth: "1.5",
          colorLatex: `c_{ol${part}}`,
          clickableInfo: { enabled: true, latex: nextShape },
        }
      );
    }
    // Windings over a coil.
    push(
      "wind",
      R`\left[R_{o}\left(\left(a_{m}\left[i\right]\left(2t-1\right),1.12b_{m}\left[i\right]\sin\left(2\pi n_{turns}t\right)\right),i\right)\operatorname{for}i=${upTo("N_{m}")}\left[S_{m}=5\right]\right]`,
      {
        hidden: false,
        color: "#c98a2b",
        lineWidth: "3",
        parametricDomain: { min: "0", max: "1" },
      }
    );
    // N on the half the field leaves, S on the other, swapped with p's sign.
    push("sg", R`s_{g}=\operatorname{sign}\left(p_{m}\right)`);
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
        R`\left[R_{o}\left(\left\{S_{m}\left[i\right]=2:\left(0.7a_{m}\left[i\right],${sign}s_{g}\left[i\right]t_{ip}\left[i\right]\right),\left(${sign}s_{g}\left[i\right]l_{x}\left[i\right],0\right)\right\},i\right)\operatorname{for}i=${upTo("N_{m}")}\left[\left\{S_{m}=5:0,S_{m}=7:0,p_{m}=0:0,1\right\}=1\right]\right]`,
        {
          hidden: false,
          color: "#ffffff",
          points: true,
          lines: false,
          pointSize: "0",
          showLabel: true,
          label: id,
          labelSize: "1.2",
          labelOrientation: "center",
        }
      );

    // ---- Forces ------------------------------------------------------------
    open("f_force", "Engine: force and torque");
    // Each edge at its two Gauss points, in the field of the other magnets.
    // Softened, so two poles that touch pull hard but not infinitely.
    push("Fi", R`F_{i}=${upTo(R`\operatorname{length}\left(O_{g}\right)`)}`);
    push(
      "Bx",
      R`B_{x}\left(x,y,o\right)=${field("P_{1g}", "P_{2g}", R`G_{g}\left\{O_{g}=o:0,1\right\}`, "L_{2g}", "B_{eg}", "-0.3")}`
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
        R`V_{${k}}=\left[\frac{G_{g}\left[i\right]}{4}B_{x}\left(J_{${k}}\left[i\right].x,J_{${k}}\left[i\right].y,O_{g}\left[i\right]\right)\operatorname{for}i=F_{i}\right]`
      );
    }
    push("Oi", R`O_{i}=O_{g}\left[F_{i}\right]`);
    push("Jn", R`N_{f}=${upTo("N_{m}")}`);
    const sumOver = (f) => R`\left[${f}\operatorname{for}i=N_{f}\right]`;
    push(
      "Fx",
      R`F_{x}=${sumOver(R`\operatorname{total}\left(\left(V_{1}.x+V_{2}.x\right)\left[O_{i}=i\right]\right)`)}`
    );
    push(
      "Fy",
      R`F_{y}=${sumOver(R`\operatorname{total}\left(\left(V_{1}.y+V_{2}.y\right)\left[O_{i}=i\right]\right)`)}`
    );
    const cross = (k) =>
      R`\left(J_{${k}}.x-X_{g}\left[O_{i}\right]\right)V_{${k}}.y-\left(J_{${k}}.y-Y_{g}\left[O_{i}\right]\right)V_{${k}}.x`;
    push("tq", R`t_{q}=${cross(1)}+${cross(2)}`);
    push(
      "Tq",
      R`T_{q}=${sumOver(R`\operatorname{total}\left(t_{q}\left[O_{i}=i\right]\right)`)}`
    );
    // Shown: live, or as it was when frozen.
    push("Fs", R`F_{sf}=\left[0\right]`);
    push("Fsy", R`F_{sg}=\left[0\right]`);
    push("Fst", R`F_{sh}=\left[0\right]`);
    push("Fc", R`F_{sc}=\left[\left(0,0\right)\right]`);
    const shown = (live, frozen) =>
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
      lineWidth: "4",
      parametricDomain: { min: "0", max: "1" },
    });
    push(
      "Fh",
      R`\operatorname{polygon}\left(H_{e}+0.3H_{d},H_{e}+0.18\left(-H_{d}.y,H_{d}.x\right),H_{e}-0.18\left(-H_{d}.y,H_{d}.x\right)\right)\left\{H_{n}>0.005\right\}${showForce}`,
      {
        hidden: false,
        color: "#111827",
        fill: true,
        fillOpacity: "1",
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
        lineWidth: "3.5",
        parametricDomain: { min: "0", max: "1" },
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
        fillOpacity: "1",
        lines: false,
      }
    );

    // ---- Motion ------------------------------------------------------------
    open("f_motion", "Engine: motion, on a table with friction");
    for (const [id, latex] of padRows()) push(id, latex);
    const run = R`M_{motion}=1`;
    for (const i of ALL) {
      push(`kg${i}`, R`k_{g${i}}=\left\{${run}:g_{s${i}},0\right\}`);
    }
    const pad = (i) => R`\left(a_{${i}},b_{${i}},k_{g${i}}\right)`;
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
      R`K_{r}=${all((i) => R`k_{r}\left(a_{${i}},b_{${i}},k_{g${i}}\right)`)}`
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
    const perMagnet = (f) => R`\left[${f}\operatorname{for}i=N_{f}\right]`;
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
    const clamp = (s, c) =>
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
    const step = (v, by, wrap = (to) => to) =>
      ALL.map(
        (i) =>
          R`${v}_{${i}}\to\left\{N_{m}\ge${i}:${wrap(R`${v}_{${i}}+${by}\left[${i}\right]`)},${v}_{${i}}\right\}`
      ).join(",");
    const turned = (to) => R`\operatorname{mod}\left(${to}+\pi,2\pi\right)-\pi`;
    push(
      "move",
      R`s_{im}=${step("X", "m_{x}")},${step("Y", "m_{y}")},${step("T", "m_{t}", turned)},w_{p}\to0`
    );
    push(
      "turn",
      R`s_{pin}=A_{arth}\to\operatorname{mod}\left(A_{arth}+0.01v_{speed}+\pi,2\pi\right)-\pi`
    );

    // ---- Freezing ----------------------------------------------------------
    // Frozen reads a snapshot, so what is frozen costs nothing to drag past.
    open("f_freeze", "Engine: the buttons");
    const snapLines = [
      ...SNAP.map(([live, f]) => R`${f}\to ${live}`),
      R`B_{ef}\to B_{e}`,
    ].join(",");
    const cycle = (m, snap) =>
      R`${m}\to\operatorname{mod}\left(${m}+1,3\right)${snap ? `,${snap}` : ""}`;
    push("btV", R`b_{t0}=${cycle("M_{field}", R`A_{f}\to A_{s}`)}`);
    push("btL", R`b_{t1}=${cycle("M_{lines}", snapLines)}`);
    // Its angles are only worked out while it is dynamic, so frozen keeps
    // the last ones.
    push("btC", R`b_{t2}=${cycle("M_{compass}", R`C_{f}\to C_{a}`)}`);
    push(
      "btF",
      R`b_{t3}=${cycle(
        "M_{force}",
        R`F_{sf}\to H_{x},F_{sg}\to H_{y},F_{sh}\to H_{t},F_{sc}\to H_{c}`
      )}`
    );
    push("btE", R`b_{t4}=${cycle("M_{earth}")}`);
    push("btM", R`b_{t5}=M_{motion}\to3-M_{motion}`);
    push("btP", R`b_{t6}=N_{m}\to\min\left(${MAX},N_{m}+1\right)`);
    push("btQ", R`b_{t7}=N_{m}\to\max\left(1,N_{m}-1\right)`);

    // ---- On the graph ------------------------------------------------------
    open("f_buttons", "Buttons on the graph");
    push(
      "strip",
      R`\operatorname{polygon}\left(\left(-60,9.75\right),\left(60,9.75\right),\left(60,60\right),\left(-60,60\right)\right)`,
      {
        hidden: false,
        color: "#f4f6f9",
        fill: true,
        fillOpacity: "1",
        lines: false,
      }
    );
    push("rule", R`y=9.75`, {
      hidden: false,
      color: "#c9d1dc",
      lineWidth: "1",
      lineOpacity: "1",
    });
    const button = (id, x, label, action, when, color, size = "0.9") =>
      push(id, R`\left(${x}\right)${when}`, {
        hidden: false,
        points: true,
        lines: false,
        pointSize: "0",
        showLabel: true,
        label,
        labelSize: size,
        labelOrientation: "above",
        color,
        clickableInfo: { enabled: true, latex: action },
      });
    const OFF = "#9a9a9a";
    const ON = "#1d7a46";
    const ICE = "#2c66ac";
    const three = (id, x, name, m, action) => {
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
      push(`d_t${k}`, R`\left(${x},11.9\right)`, {
        hidden: false,
        points: true,
        lines: false,
        pointSize: "0",
        showLabel: true,
        label: `${title} density`,
        labelSize: "0.9",
        labelOrientation: "right",
        color: "#4a5568",
      });
      push(`d_r${k}`, R`\left(${num(x + 3.75)}+2.4t,11.9\right)`, {
        hidden: false,
        color: "#b4bfcc",
        lineWidth: "4",
        lineOpacity: "1",
        parametricDomain: { min: "0", max: "1" },
      });
      push(`d_k${k}`, R`\left(${num(x + 3.45)}+0.3q_{${name}},11.9\right)`, {
        hidden: false,
        points: true,
        dragMode: "X",
        color: "#2c66ac",
        pointSize: "12",
        pointOpacity: on,
      });
    });

    // ---- Handles, last so they are on top ----------------------------------
    open("f_handles", "Handles");
    for (const i of ALL) {
      push(`h${i}`, R`\left(X_{${i}},Y_{${i}}\right)`, {
        hidden: false,
        points: true,
        dragMode: "XY",
        color: "#ffffff",
        pointSize: R`\left\{N_{m}\ge${i}:10,0\right\}`,
        pointOpacity: R`\left\{N_{m}\ge${i}:0.95,0\right\}`,
      });
      // The place and the length are read through the lists, so Desmos can only answer a
      // drag by turning T: measured 2026-12-21, written with X_i it moved
      // the magnet instead.
      push(
        `r${i}`,
        R`\left(\left(a_{m}\left[${i}\right]+0.55\right)\cos\left(T_{${i}}\right)+X_{m}\left[${i}\right],\left(a_{m}\left[${i}\right]+0.55\right)\sin\left(T_{${i}}\right)+Y_{m}\left[${i}\right]\right)`,
        {
          hidden: false,
          points: true,
          dragMode: "XY",
          color: "#8a97a8",
          pointSize: "8",
          pointOpacity: "0.9",
        }
      );
    }
    push(
      "ip",
      R`i_{p}=\left(${upTo("N_{m}")}\left[S_{m}=6\right]\right)\left[1\right]`
    );
    for (let c = 1; c <= CORNERS; c++) {
      const t = num((2 * Math.PI * (c - 1)) / CORNERS);
      push(
        `k${c}`,
        R`\left(r_{${c}}\cos\left(${t}+T_{m}\left[i_{p}\right]\right)+X_{m}\left[i_{p}\right],r_{${c}}\sin\left(${t}+T_{m}\left[i_{p}\right]\right)+Y_{m}\left[i_{p}\right]\right)`,
        {
          hidden: false,
          points: true,
          dragMode: "XY",
          color: "#e0a020",
          pointSize: "9",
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
      [R`M_{lines}>0`, NO_POINT, ["Ls", "z0", "ah", "ad"]],
      [R`M_{lines}>0`, NONE, ["cs", "qs", "is", "fs", "gs", "ai", "ks"]],
      [R`M_{field}=1`, NO_POINT, ["vfL"]],
      [R`M_{field}>0`, NO_POINT, ["vfS", "vfM", "vfD", "vfP"]],
      [R`M_{field}>0`, NONE, ["vfN", "vfU", "vfH"]],
      [R`M_{compass}=1`, NONE, ["cl"]],
      [R`M_{compass}>0`, NO_POINT, ["cd", "cc"]],
    ];
    for (const [when, none, ids] of gates)
      for (const id of ids) {
        const row = rows.find((r) => r.id === id);
        const [name, ...rest] = row.latex.split("=");
        row.latex = R`${name}=\left\{${when}:${rest.join("=")},${none}\right\}`;
      }

    return {
      version: 11,
      graph: {
        viewport: { xmin: -11, xmax: 11, ymin: -9.5, ymax: 12.5 },
        showGrid: false,
        showXAxis: false,
        showYAxis: false,
        squareAxes: true,
      },
      expressions: {
        list: rows,
        ticker: {
          // Moving: a fresh copy, then a step from it, by turns.
          handlerLatex: R`\left\{M_{motion}=1:\left\{w_{s}=w_{0}:s_{im},w_{p}=1:s_{im},s_{cp}\right\},M_{force}=1:\left\{\left|w_{s}-w_{0}\right|>0:s_{cp}\right\},M_{compass}=1:\left\{\left|w_{s}-w_{0}\right|>0:s_{cp}\right\}\right\},\left\{M_{field}=1:\left\{\left|w_{s}-w_{1}\right|>0:s_{cv}\right\}\right\},\left\{M_{earth}=1:s_{pin}\right\}`,
          minStepLatex: "30",
          open: true,
          playing: true,
        },
      },
    };
  }

  root.magnetState = magnetState;
})(typeof window === "undefined" ? globalThis : window);
