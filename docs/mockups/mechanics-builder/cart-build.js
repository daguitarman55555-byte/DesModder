/*
 * The exam's cart put together by hand: forty-odd pieces, each carried from the palette to its place
 * in the one drawing the cart has from the first piece to the last (Rafael, 2026-12-22: "a
 * continuous video of you placing things"). Springs and wires are pulled from one end to the
 * other. exam-draw.js asks `piece` for each bit it draws. The whole system stands still behind
 * it, with every number it will have, and runs when the last piece is on.
 */
window.CartBuild = (() => {
  // name, where it is in the palette, what is said, and "pull" for what is drawn out between ends
  const PIECES = [
    ["bowl", "ground", "The bowl it will roll in"],
    ["axle", "rod", "The axle"],
    ["wheel1", "cart", "The front wheel, a solid disk"],
    ["wheel2", "cart", "The rear wheel"],
    ["hull", "cart", "The chassis, of mass M"],
    ["strut1", "spring", "A spring and a damper carry it at the front", "pull"],
    ["strut2", "spring", "And at the back", "pull"],
    ["mounts", "spring", "A shelf with springs, for the motor"],
    ["housing", "slider", "The motor's housing rides on them"],
    ["pole1", "magnet", "A north pole of the stator"],
    ["pole2", "magnet", "And a south pole: the field runs between them"],
    ["armature", "motor", "The armature: a coil that turns in that field"],
    ["brushes", "motor", "Commutator and brushes, to turn its current round"],
    ["eps", "battery", "The circuit: its source"],
    ["switch", "switch", "A switch"],
    ["res", "resistor", "A resistor"],
    ["ind", "inductor", "An inductor"],
    ["cap", "capacitor", "A capacitor"],
    ["wires", "label", "Wires, round the loop and down to the brushes", "pull"],
    ["carrier", "slider", "A sprung carrier for the gears"],
    ["gear1", "gears", "The small gear"],
    ["gear2", "gears", "The large gear meshes with it"],
    ["ktau", "elastic", "A springy shaft from the motor to the gears", "pull"],
    ["diff", "gearbox", "The differential on the axle"],
    [
      "shaft",
      "gearbox",
      "The drive shaft, from the gears to the wheels",
      "pull",
    ],
    ["shelf", "ground", "A shelf inside the chassis"],
    ["mc", "slider", "The mass m on its rollers"],
    ["kmc", "link", "A spring from the motor's housing to it", "pull"],
    [
      "foil",
      "slider",
      "A thin foil of a decaying nucleus: each decay kicks the mass",
    ],
    ["tank", "tub", "The water tank"],
    ["kt", "elastic", "Four springs hold it", "pull"],
    ["kc", "link", "A spring joins it to the mass", "pull"],
    ["water", "tap", "Water"],
    ["arm", "rod", "An arm up from the motor's housing"],
    ["support", "anchor", "The pendulum's support"],
    ["ks", "link", "A spring between them", "pull"],
    ["k0", "link", "And one to the chassis", "pull"],
    ["b1", "elastic", "The first spring of the pendulum", "pull"],
    ["mag1", "magnet", "A magnet hangs on it, in the water"],
    ["b2", "elastic", "The second spring", "pull"],
    ["mag2", "magnet", "And a second magnet, pulled by the first"],
    ["lid", "resistor", "A cover for the circuit: zoom in to look behind it"],
    ["notes", null, "Angles, axes and forces: it is complete"],
  ];
  const AT = new Map(PIECES.map((p, i) => [p[0], i]));
  // where to look, in the drawing's own pixels: centre and width
  const LOOK = {
    bowl: null,
    axle: [883, 640, 1650],
    mounts: [560, 580, 620],
    eps: [520, 480, 620],
    carrier: [760, 610, 640],
    diff: [883, 640, 1500],
    shelf: [860, 520, 760],
    tank: [1190, 480, 900],
    arm: [960, 420, 1100],
    b1: [1230, 460, 760],
    lid: [520, 480, 760],
    notes: null,
  };
  const GO = 0.45, // to the palette, s
    CARRY = 0.85,
    PULL = 0.55,
    REST = 0.4;
  const ease = (u) => ((u = Math.max(0, Math.min(1, u))), u * u * (3 - 2 * u));
  let run = null;

  const cartOf = () =>
    parts.find((p) => p.type === "cart" && p.look === "exam");
  const can = () => {
    const c = cartOf();
    return !!c && examWhole(examParts(c));
  };
  function start() {
    if (run || !can()) return;
    document.getElementById("reset").click(); // from rest, as it was set out
    run = {
      at: 0,
      t: 0,
      hold: false,
      state: JSON.stringify(state),
      view: [...view],
      time: t,
      from: null,
      now: { fly: 0, pull: 0 },
    };
    playing = false;
    syncPlay();
    selected = null;
    ckt.sel.clear();
    run.hand = document.createElement("div");
    run.hand.id = "hand";
    run.hand.innerHTML = `<svg width="26" height="30" viewBox="0 0 26 30"><path d="M3 2l0 21 5.4-4.8 3.6 8.6 4-1.7-3.6-8.4 7.4-.5z" fill="#fff" stroke="#1a202c" stroke-width="1.8" stroke-linejoin="round"/></svg>`;
    document.body.append(run.hand);
    bar();
    put(0);
  }
  function put(k) {
    run.at = k;
    run.t = 0;
    run.last = run.tip ?? run.last;
    run.target = null;
    const [name, type, words] = PIECES[k];
    run.text.textContent = words;
    run.count.textContent = `${k + 1} / ${PIECES.length}`;
    list(k);
    run.ghost?.remove();
    run.ghost = null;
    run.item?.classList.remove("picked");
    run.item =
      type && document.querySelector(`.part[data-part="${CSS.escape(type)}"]`);
    if (run.item) {
      const box = run.item.closest("details");
      if (box) box.open = true;
      run.item.scrollIntoView({ block: "center" });
    }
    // where the work is
    let look;
    for (let i = k; i >= 0 && look === undefined; i--)
      look = LOOK[PIECES[i][0]];
    const key = JSON.stringify(look);
    if (key !== run.look) {
      run.look = key;
      Chips.glide(look ? around(look) : run.view, 0.9);
    }
  }
  /** a window on the cart, from the drawing's pixels */
  function around([X, Y, w]) {
    const c = cartOf(),
      [x0, y0] = posOf(c.id),
      a = chiOf(c.id),
      dx = (X - 883) / PX,
      dy = (500 - Y) / PX,
      x = x0 + dx * Math.cos(a) - dy * Math.sin(a),
      y = y0 + dx * Math.sin(a) + dy * Math.cos(a),
      W = w / PX / 2,
      H = (W * calcHost.clientHeight) / calcHost.clientWidth;
    return [x - W, x + W, y - H * 1.08, y + H * 0.92];
  }
  const secsOf = (k) => {
    const [name, , , pull] = PIECES[k];
    if (name === "notes") return 2.2;
    return GO + CARRY + (pull ? (name === "wires" ? 1.3 : PULL) : 0) + REST;
  };
  function step(real) {
    if (!run) return;
    if (!run.hold || run.t < secsOf(run.at) - 0.05) run.t += real;
    const [name, , , pull] = PIECES[run.at],
      far = name === "wires" ? 1.3 : PULL;
    run.now = {
      fly: ease((run.t - GO) / CARRY),
      pull: pull ? ease((run.t - GO - CARRY) / far) : 1,
      seen: run.t > GO,
    };
    hand();
    if (!run.hold && run.t >= secsOf(run.at))
      run.at === PIECES.length - 1 ? stop(true) : put(run.at + 1);
  }
  /** the hand: to the palette, back with the piece, and along what it pulls */
  function hand() {
    const h = calcHost.getBoundingClientRect(),
      it = run.item?.getBoundingClientRect(),
      home = it
        ? [it.left + it.width / 2 - h.left, it.top + it.height / 2 - h.top]
        : [h.width / 2, h.height + 60];
    run.home = home;
    const mix = (a, b, e) => [
        a[0] + (b[0] - a[0]) * e,
        a[1] + (b[1] - a[1]) * e,
      ],
      go = ease(run.t / GO),
      to = run.target ?? home;
    let p = mix(run.last ?? [h.width / 2, h.height / 2], home, go);
    if (run.now.seen) p = mix(home, to, run.now.fly);
    if (run.now.fly === 1 && run.now.pull < 1 && run.end) p = run.end;
    run.tip = p;
    run.hand.style.transform = `translate(${h.left + p[0]}px,${h.top + p[1]}px)`;
    run.hand.style.opacity = PIECES[run.at][0] === "notes" ? 0 : 1;
    run.item?.classList.toggle("picked", go > 0.9 && run.now.fly < 1);
  }
  const has = (name) => {
    const i = AT.get(name);
    return (
      i < run.at || (i === run.at && run.now.fly === 1 && run.now.pull === 1)
    );
  };
  /** draws a piece where it is now: on the cart, in the hand, or not yet */
  function piece(c, name, at, draw) {
    const i = AT.get(name);
    if (i > run.at) return;
    if (i < run.at) return draw();
    c.save();
    if (name === "notes") {
      c.globalAlpha = ease((run.t - 0.2) / 0.9);
      draw();
    } else if (PIECES[i][3]) {
      run.target ??= at;
      if (run.now.fly === 1) {
        run.half = run.now.pull;
        draw();
        run.half = null;
      }
    } else {
      run.target = at;
      if (run.now.seen) {
        // small in the palette, its own size by the time it is over the drawing
        const e = run.now.fly,
          z = Math.min(1, 0.35 + 1.1 * e) + 0.05 * Math.sin(Math.PI * e),
          [x, y] = [
            run.home[0] + (at[0] - run.home[0]) * e,
            run.home[1] + (at[1] - run.home[1]) * e,
          ];
        c.translate(x, y);
        c.scale(z, z);
        c.translate(-at[0], -at[1]);
        if (e < 1) {
          c.shadowColor = "rgba(26,32,44,.28)";
          c.shadowBlur = 14;
          c.shadowOffsetY = 6;
        }
        draw();
      }
    }
    c.restore();
  }
  /** a line or a spring that is being pulled out, as far as the hand is */
  function reach(P) {
    if (!run || run.half == null || run.half === 1) return P;
    const Q = partOf(P, Math.max(0.001, run.half));
    run.end = Q.at(-1);
    return Q;
  }
  function stretch(a, b) {
    if (!run || run.half == null || run.half === 1) return [a, b];
    const f = Math.max(0.02, run.half);
    b = [a[0] + (b[0] - a[0]) * f, a[1] + (b[1] - a[1]) * f];
    run.end = b;
    return [a, b];
  }
  function stop(play = false) {
    if (!run) return;
    const r = run;
    run = null;
    r.hand.remove();
    r.bar.remove();
    r.item?.classList.remove("picked");
    state = JSON.parse(r.state);
    rebuild();
    takeSnapshot();
    resetEnergy();
    if (play) Chips.glide(r.view, 0.8);
    renderPanel();
    playing = play;
    syncPlay();
  }

  // ---------------------------------------------------------------- beside it
  document.head.append(
    Object.assign(document.createElement("style"), {
      textContent: `
      #hand{position:fixed;left:-3px;top:-2px;z-index:70;pointer-events:none;filter:drop-shadow(0 2px 3px rgba(0,0,0,.3))}
      #pieces{margin:6px 0;padding:0;list-style:none;font:500 14px/1.35 system-ui,sans-serif}
      #pieces li{padding:4px 8px 4px 24px;position:relative;color:#4a5568;border-radius:6px}
      #pieces li::before{content:"✓";position:absolute;left:7px;color:#38a169}
      #pieces li.now{background:#ebf4ff;color:#1a202c;font-weight:600} #pieces li.now::before{content:"›";color:#2b6cb0}`,
    })
  );
  function list(k) {
    const host = document.getElementById("panel");
    host.innerHTML = `<section><h2>Building the cart</h2><ul id="pieces"></ul></section>`;
    const ul = host.querySelector("ul");
    PIECES.slice(0, k + 1).forEach(([, , words], i) => {
      const li = document.createElement("li");
      li.textContent = words;
      if (i === k) li.className = "now";
      ul.append(li);
    });
    ul.lastChild.scrollIntoView({ block: "nearest" });
  }
  function bar() {
    const el = document.createElement("div");
    el.id = "assemble";
    const span = (cls) =>
      Object.assign(document.createElement("span"), { className: cls });
    run.count = span("n");
    run.text = span("");
    const btn = (text, title, f) => {
      const b = document.createElement("button");
      b.textContent = text;
      b.title = title;
      b.onclick = () => f(b);
      return b;
    };
    el.append(
      run.count,
      run.text,
      btn("Back", "one piece back", () => run.at && put(run.at - 1)),
      btn("Wait", "stay at this piece", (b) => {
        run.hold = !run.hold;
        b.textContent = run.hold ? "Go on" : "Wait";
      }),
      btn("Next", "the next piece", () =>
        run.at === PIECES.length - 1 ? stop(true) : put(run.at + 1)
      ),
      btn("Finish", "all of it, running", () => stop(true))
    );
    graphEl.append(el);
    run.bar = el;
  }
  return {
    can,
    start,
    stop,
    step,
    piece,
    has,
    reach,
    stretch,
    /** 1 while the circuit and the nuclei lie open, 0 once they are covered */
    get uncovered() {
      return run.at === PIECES.length - 1 ? 1 - ease(run.t / 0.8) : 1;
    },
    get on() {
      return !!run;
    },
  };
})();
