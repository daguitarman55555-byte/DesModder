/*
 * The exam's cart put together by hand: forty-odd pieces, each carried from the palette to its place
 * in the one drawing the cart has from the first piece to the last (Rafael, 2026-12-22: "a
 * continuous video of you placing things"). A piece is held over the places it fixes to, clicks
 * in, and is bolted, pinned or plugged there; springs and wires are hooked at one end, pulled
 * out and hooked at the other, one at a time. exam-draw.js says where the joints are, and asks `piece` for each bit it draws. The whole system stands still behind
 * it, with every number it will have, and runs when the last piece is on.
 */
window.CartBuild = (() => {
  // name, where it is in the palette, what is said, and how many springs or wires are
  // drawn out between their two ends
  const PIECES = [
    ["bowl", "ground", "The bowl it will roll in"],
    ["axle", "rod", "The axle"],
    ["wheel1", "cart", "The front wheel, a solid disk"],
    ["wheel2", "cart", "The rear wheel"],
    ["hull", "cart", "The chassis, of mass M"],
    ["strut1", "spring", "A spring and a damper carry it at the front", 2],
    ["strut2", "spring", "And at the back", 2],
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
    ["wires", "label", "Wires, round the loop and down to the brushes", 4],
    ["carrier", "slider", "A sprung carrier for the gears"],
    ["gear1", "gears", "The small gear"],
    ["gear2", "gears", "The large gear meshes with it"],
    ["ktau", "elastic", "A springy shaft from the motor to the gears", 1],
    ["diff", "gearbox", "The differential on the axle"],
    ["shaft", "gearbox", "The drive shaft, from the gears to the wheels", 4],
    ["shelf", "ground", "A shelf inside the chassis"],
    ["mc", "slider", "The mass m on its rollers"],
    ["kmc", "link", "A spring from the motor's housing to it", 1],
    [
      "foil",
      "slider",
      "A thin foil of a decaying nucleus: each decay kicks the mass",
    ],
    ["tank", "tub", "The water tank"],
    ["kt", "elastic", "Four springs hold it", 4],
    ["kc", "link", "A spring joins it to the mass", 1],
    ["water", "tap", "Water"],
    ["arm", "rod", "An arm up from the motor's housing"],
    ["support", "anchor", "The pendulum's support"],
    ["ks", "link", "A spring between them", 1],
    ["k0", "link", "And one to the chassis", 1],
    ["b1", "elastic", "The first spring of the pendulum", 1],
    ["mag1", "magnet", "A magnet hangs on it, in the water"],
    ["b2", "elastic", "The second spring", 1],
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
  const GO = 0.4, // to the palette, s
    CARRY = 0.75, // to just off its place
    LOOKS = 0.22, // held there, over what it goes to
    SNAP = 0.14,
    FIX = 0.26, // each bolt, at most
    HOOK = 0.16,
    PULL = 0.42,
    MOVE = 0.16, // to the next spring
    POUR = 1.3,
    REST = 0.28;
  const STRAND = HOOK + PULL + HOOK + MOVE;
  const clamp = (u) => Math.max(0, Math.min(1, u));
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
      now: { fly: 0, snap: 0, after: -9 },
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
    run.target = run.first = run.end = null;
    run.now = { fly: 0, snap: 0, after: -9 };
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
  /** the joints of a piece, as exam-draw.js gives them this frame: [kind, place] */
  const jointsOf = (name) => run.plan?.[name] ?? [];
  const fixFor = (n) => Math.min(FIX, 1.2 / Math.max(1, n));
  const secsOf = (k) => {
    const [name, , , pulls] = PIECES[k];
    if (name === "notes") return 2.2;
    const n = jointsOf(name).length,
      on = GO + CARRY;
    if (pulls) return on + pulls * STRAND + REST;
    if (name === "water") return on + POUR + REST;
    return on + LOOKS + SNAP + n * fixFor(n) + REST;
  };
  function step(real) {
    if (!run) return;
    const whole = secsOf(run.at);
    if (!run.hold || run.t < whole - 0.05) run.t += real;
    const [name, , , pulls] = PIECES[run.at],
      t = run.t - GO - CARRY,
      snap = pulls ? 1 : clamp((t - LOOKS) / SNAP);
    run.now = {
      seen: run.t > GO,
      fly: ease((run.t - GO) / CARRY),
      // drawn in faster and faster, a little too far, and back
      snap: snap < 1 ? snap * snap : 1,
      after: t - (pulls ? 0 : LOOKS + SNAP), // s since it was on, or the first end hooked
      done: run.t >= whole - REST,
    };
    hand();
    if (!run.hold && run.t >= whole)
      run.at === PIECES.length - 1 ? stop(true) : put(run.at + 1);
  }
  const mix = (a, b, e) => [a[0] + (b[0] - a[0]) * e, a[1] + (b[1] - a[1]) * e];
  /** the hand: to the palette, back with the piece, and to each joint */
  function hand() {
    const h = calcHost.getBoundingClientRect(),
      it = run.item?.getBoundingClientRect(),
      home = it
        ? [it.left + it.width / 2 - h.left, it.top + it.height / 2 - h.top]
        : [h.width / 2, h.height + 60];
    run.home = home;
    const { seen, fly, after } = run.now,
      name = PIECES[run.at][0],
      go = ease(run.t / GO);
    let p = mix(run.last ?? [h.width / 2, h.height / 2], home, go);
    if (seen)
      p = PIECES[run.at][3] ? mix(home, run.first ?? home, fly) : held();
    if (fly === 1 && run.end) p = run.end;
    else if (after > 0 && name !== "water") {
      // from joint to joint
      const J = jointsOf(name),
        k = after / fixFor(J.length),
        i = Math.min(J.length - 1, Math.floor(k));
      if (J.length)
        p = mix(
          i ? J[i - 1][1] : (run.target ?? home),
          J[i][1],
          ease((k - i) * 3)
        );
    }
    run.tip = p;
    run.hand.style.transform = `translate(${h.left + p[0]}px,${h.top + p[1]}px)`;
    run.hand.style.opacity = name === "notes" ? 0 : 1;
    run.item?.classList.toggle("picked", go > 0.9 && fly < 1);
  }
  /** where a carried piece is: from the palette to just off its place, and in */
  function held() {
    const to = run.target ?? run.home,
      { fly, snap } = run.now,
      off = mix([0, 0], FROM[PIECES[run.at][0]] ?? [0, -46], 1 - snap);
    return mix(run.home, [to[0] + off[0], to[1] + off[1]], fly);
  }
  // the side a piece comes in from, on the screen; from above unless it says so
  const FROM = {
    wheel1: [-56, 0],
    wheel2: [56, 0],
    pole1: [46, 0],
    pole2: [-46, 0],
    foil: [-46, 0],
    carrier: [0, -56],
    ind: [30, -34],
    res: [30, -34],
  };
  const has = (name) => {
    const i = AT.get(name);
    return i < run.at || (i === run.at && run.now.done);
  };
  /** the start of a frame: where everything will be joined, and the size of a pixel */
  function frame(plan, u) {
    run.plan = plan;
    run.s = Math.max(0.6, Math.min(1.5, u(1.1)));
    run.strand = 0;
    run.marks = [];
    run.end = null;
  }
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
      // its ends are where the drawing puts them, so it is asked even before it is there
      run.half = true;
      draw();
      run.half = false;
    } else if (name === "water") {
      run.target = [at[0], at[1] - run.s * 175];
      if (run.now.fly === 1) {
        const e = run.now.done ? 1 : ease(pourOf()),
          top = at[1] + run.s * (100 - 220 * e);
        c.beginPath();
        c.rect(0, top, calcHost.clientWidth, calcHost.clientHeight);
        c.clip();
        draw();
      }
    } else {
      run.target = at;
      if (run.now.seen) {
        // small in the palette, its own size by the time it is over the drawing
        const e = run.now.fly,
          z = Math.min(1, 0.35 + 1.1 * e),
          [x, y] = held();
        c.translate(x, y);
        c.scale(z, z);
        c.translate(-at[0], -at[1]);
        if (run.now.snap < 1) {
          c.shadowColor = "rgba(26,32,44,.28)";
          c.shadowBlur = 14;
          c.shadowOffsetY = 6;
        }
        draw();
      }
    }
    c.restore();
  }
  const pourOf = () => clamp((run.t - GO - CARRY) / POUR);
  /** over the pieces: the places this one goes to, and its joints being made */
  function over(c) {
    const [name, , , pulls] = PIECES[run.at],
      { seen, fly, snap, after } = run.now;
    if (name === "notes") return;
    if (name === "water") return seen && pouring(c);
    if (pulls) {
      if (seen && fly < 1 && run.first)
        Joints.coil(
          c,
          [run.tip[0] - 16, run.tip[1]],
          [run.tip[0] + 16, run.tip[1]]
        );
      for (const [p, u, kind] of run.marks)
        u > 0
          ? Joints.fasten(c, p, kind, u, run.s)
          : seen && Joints.socket(c, p, fly === 1);
      return;
    }
    const J = jointsOf(name),
      off = run.target && mix(run.target, held(), 1);
    J.forEach(([kind, p], i) => {
      const u = after / fixFor(J.length) - i;
      if (after > 0 && u > 0)
        return Joints.fasten(c, p, kind, Math.min(1, u), run.s);
      if (!seen) return;
      if (fly > 0.75 && snap < 1)
        Joints.guide(
          c,
          [p[0] + off[0] - run.target[0], p[1] + off[1] - run.target[1]],
          p
        );
      Joints.socket(c, p, fly > 0.75);
    });
    // it clicks in
    if (after > 0 && after < 0.3 && run.target)
      for (const [, p] of J.length ? J : [[0, run.target]])
        Joints.ring(c, p, 8 + 70 * after, "#2f855a", 2.5, 1 - after / 0.3);
  }
  function pouring(c) {
    const [x, y] = held(),
      s = run.s,
      e = pourOf(),
      on = e > 0 && e < 1;
    if (e === 1) return;
    c.save();
    if (on) {
      c.fillStyle = "rgba(111,159,204,.75)";
      c.fillRect(x - 24 * s, y + 6 * s, 7 * s, (258 - 190 * ease(e)) * s);
    }
    c.translate(x, y);
    c.rotate(on ? -0.9 : 0);
    c.beginPath();
    c.moveTo(-20 * s, -18 * s);
    c.lineTo(20 * s, -18 * s);
    c.lineTo(15 * s, 18 * s);
    c.lineTo(-15 * s, 18 * s);
    c.closePath();
    c.fillStyle = "#cbd5e0";
    c.fill();
    c.lineWidth = 2;
    c.strokeStyle = "#1a1a1a";
    c.stroke();
    c.restore();
  }
  /** how far the next spring or wire is out, and its ends for the hand and the hooks */
  function strand(a, b) {
    const k = run.strand++,
      t = run.now.after - k * STRAND,
      f = run.now.fly < 1 ? 0 : ease((t - HOOK) / PULL),
      kind = PIECES[run.at][0] === "wires" ? "plug" : "hook";
    if (k === 0) run.first = a;
    const live = run.now.fly === 1 && t > 0;
    if (live) run.marks.push([a, clamp(t / HOOK), kind]);
    if (live || (k === 0 && run.now.seen))
      run.marks.push([b, clamp((t - HOOK - PULL) / HOOK), kind]);
    if (k === 0 && !live && run.now.seen) run.marks.push([a, 0, kind]);
    // on the way to the next one
    if (live) run.end = b;
    else if (run.now.fly === 1 && t > -MOVE)
      run.end = mix(run.end ?? a, a, ease((t + MOVE) / MOVE));
    octx.globalAlpha = live && f > 0 ? 1 : 0;
    return f;
  }
  /** a line or a spring that is being pulled out, as far as the hand is */
  function reach(P) {
    if (!run?.half) return P;
    const f = strand(P[0], P.at(-1));
    if (f <= 0 || f === 1) return P;
    const Q = partOf(P, Math.max(0.001, f));
    run.end = Q.at(-1);
    return Q;
  }
  function stretch(a, b) {
    if (!run?.half) return [a, b];
    const f = strand(a, b);
    if (f === 1) return [a, b];
    b = mix(a, b, Math.max(0.02, f));
    if (f > 0) run.end = b;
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
    frame,
    over,
    /** 1 while the circuit and the nuclei lie open, 0 once they are covered */
    get uncovered() {
      return run.at === PIECES.length - 1 ? 1 - ease(run.t / 0.8) : 1;
    },
    get on() {
      return !!run;
    },
  };
})();
