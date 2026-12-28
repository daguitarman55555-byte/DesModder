/*
 * The workshop's page. The machine is one value, `doc`, that is never changed in place: every edit makes
 * a new one, so that undoing is going back to the one before. While it runs, only places change.
 */
const Page = (() => {
  const { abs, min, max, round, hypot, PI, tan, sin, cos } = Math,
    $ = (id) => document.getElementById(id),
    { dot, cross, sub, unit } = Cut,
    add = (a, b, k = 1) => [a[0] + k * b[0], a[1] + k * b[1], a[2] + k * b[2]],
    view = $("view"),
    over = $("over"),
    pen = over.getContext("2d"),
    scene = Scene.make(view),
    dpr = Math.min(2, devicePixelRatio || 1);
  const empty = () => ({
    name: "Workshop",
    floor: 0,
    g: 9.81,
    parts: [],
    joints: [],
  });
  let doc = empty(),
    sel = [], // ids of what is selected, the last one last
    face = null, // the name of the chosen face of the last one
    step = null, // the id of the chosen step
    tab = "Part",
    W = null, // the machine in motion
    playing = false,
    live = null, // places while it moves
    past = [],
    next = [],
    sketch = null,
    hold = null, // what the mouse holds
    hot = null,
    to2d = () => null;
  const cam = { a: 0.8, e: 0.42, d: 420, to: [0, 0, 20], fov: 0.62 };
  let aim = null; // where the camera is going
  const part = (id) => doc.parts.find((p) => p.id === id),
    last = () => part(sel.at(-1));

  // ---------------------------------------------------------------- words
  let hush;
  function toast(text, ...buttons) {
    const t = $("toast");
    t.textContent = text;
    for (const [name, f] of buttons) {
      const b = document.createElement("button");
      b.textContent = name;
      b.onclick = () => (f(), t.classList.remove("on"));
      t.append(b);
    }
    t.style.pointerEvents = buttons.length ? "auto" : "none";
    t.classList.add("on");
    clearTimeout(hush);
    hush = setTimeout(
      () => t.classList.remove("on"),
      buttons.length ? 12000 : 4500
    );
  }
  const el = (tag, o = {}, ...kids) => {
    const e = Object.assign(document.createElement(tag), o);
    e.append(...kids.filter((k) => k != null));
    return e;
  };
  const btn = (text, onclick, o = {}) =>
    el("button", { textContent: text, onclick, ...o });

  // ---------------------------------------------------------------- changing the machine
  function commit(d, keep) {
    if (W) stop();
    if (!keep) {
      past.push(doc);
      if (past.length > 200) past.shift();
      next = [];
    }
    const was = doc.parts;
    doc = d;
    sel = sel.filter(part);
    draw();
    if (!keep) heard(was);
  }
  /** what a hand feels of a part, for its sound: half its size in m, its mass in kg */
  const felt = (p) => {
    const { box: b, mass } = Machine.solid(p);
    return b && { stuff: p.stuff, mass, size: [0, 1, 2].map((k) => (b[k + 3] - b[k]) / 2000) }; // prettier-ignore
  };
  /** what a change is heard as: a part put down, taken away, or, quieter, one that was worked on */
  function heard(was) {
    if (!window.LabSound?.active) return;
    const old = new Map(was.map((p) => [p.id, p])),
      now = doc.parts.find((p) => old.get(p.id) !== p),
      p = now ?? was.find((p) => !part(p.id)),
      f = p && felt(p);
    if (f) LabSound.set(f, !now ? 0.7 : old.has(p.id) ? 0.6 : 1);
  }
  const set = (id, o, keep) =>
    commit(
      {
        ...doc,
        parts: doc.parts.map((p) => (p.id === id ? { ...p, ...o } : p)),
      },
      keep
    );
  function back() {
    if (!past.length) return;
    next.push(doc);
    stop();
    doc = past.pop();
    sel = sel.filter(part);
    draw();
  }
  function forth() {
    if (!next.length) return;
    past.push(doc);
    stop();
    doc = next.pop();
    draw();
  }
  const newId = (list, name) => {
    let i = 1;
    while (list.some((s) => s.id === name + i)) i++;
    return name + i;
  };
  /** moved to where there is room, near the middle of the view or where it already is, and stood on what is there to build on */
  function stand(q, { here = false, at = null } = {}) {
    const b = Machine.box(q),
      c = at ?? (here ? [(b[0] + b[3]) / 2, (b[1] + b[4]) / 2] : cam.to),
      // the bed that is held still, where there is one under it: it is what one builds on
      bed = doc.parts
        .map((p) => [p, p.fixed && Machine.box(p)])
        .filter(
          ([, d]) =>
            d &&
            d[3] - d[0] > 2 * (b[3] - b[0]) &&
            d[4] - d[1] > 2 * (b[4] - b[1]) &&
            c[0] > d[0] &&
            c[0] < d[3] &&
            c[1] > d[1] &&
            c[1] < d[4]
        )
        .sort(([, c], [, d]) => d[5] - c[5])[0],
      m = Mat.mul(
        Mat.move(
          c[0] - (b[0] + b[3]) / 2,
          c[1] - (b[1] + b[4]) / 2,
          (bed ? bed[1][5] : (doc.floor ?? 0)) - b[2]
        ),
        q.m
      );
    return Machine.free({ ...q, m }, bed ? doc.parts.filter((p) => p !== bed[0]) : doc.parts); // prettier-ignore
  }
  /** two parts are heard as they meet */
  function meet({ a, b, kind }) {
    const [p, q] = [a, b].map((id) => part(id)).map((x) => x && felt(x));
    if (p || q) window.LabSound?.join(p ?? q, q ?? p, kind === "weld");
  }
  /** a new part, put where there is room and on the floor */
  function put(p, { place = true, here = false, at = null } = {}) {
    const q = {
      id: newId(doc.parts, "p"),
      names: {},
      stuff: "steel",
      m: Mat.id(),
      ...p,
    };
    const S = Machine.solid(q);
    if (place && S.box) q.m = stand(q, { here, at });
    commit({ ...doc, parts: [...doc.parts, q] });
    if (!S.box) toast("With these sizes there is nothing left of it.");
    choose(q.id);
    return q;
  }
  const whole = (id) => Machine.stuck(doc.joints, id);
  /** what goes along when this is moved: all that is fixed to it, but not the bed it stands on */
  const joined = (id) =>
    part(id)?.fixed
      ? whole(id)
      : Machine.stuck(
          doc.joints.filter((j) => !part(j.a)?.fixed && !part(j.b)?.fixed),
          id
        );
  /** parts put elsewhere: joints to what stays are made anew from what fits now */
  function moved(ids, m, keep) {
    const s = new Set(ids),
      parts = doc.parts.map((p) =>
        s.has(p.id) ? { ...p, m: Mat.mul(m, p.m) } : p
      ),
      joints = doc.joints.map((j) =>
        s.has(j.a) && (s.has(j.b) || j.b == null)
          ? {
              ...j,
              ...(j.o && { o: Mat.at(m, j.o) }),
              ...(j.ob && { ob: Mat.at(m, j.ob) }),
              ...(j.n && { n: Mat.to(m, j.n) }),
              ...(j.t && { t: Mat.to(m, j.t) }),
            }
          : j
      );
    commit({ ...doc, parts, joints }, keep);
  }
  /** `passing`: a number was typed or it was turned, so what it only happens to touch is not fixed to it */
  function rejoin(ids, passing = false) {
    const s = new Set(ids),
      old = doc.joints.filter((j) => s.has(j.a) !== s.has(j.b)),
      rest = doc.joints.filter((j) => s.has(j.a) === s.has(j.b)),
      stay = doc.parts.filter((p) => !s.has(p.id)),
      made = [];
    for (const id of ids)
      for (const j of Machine.joints(part(id), stay, [...rest, ...made])) {
        // a belt still runs: it only gets longer or shorter
        const was = old.find(
          (o) => (o.a === j.a && o.b === j.b) || (o.a === j.b && o.b === j.a)
        );
        if (passing && !was && j.kind === "weld" && !part(j.a)?.fixed && !part(j.b)?.fixed) continue; // prettier-ignore
        // a joint that was there keeps its motor and its kind; only its place is new
        made.push(
          was && was.kind !== "weld" && j.kind !== "gears"
            ? { ...was, o: j.o, n: j.n, a: j.a, b: j.b }
            : { ...j, id: newId([...rest, ...made], "j") }
        );
      }
    for (const j of old)
      if (j.kind === "belt") {
        const b = Machine.belt(part(j.a), part(j.b));
        if (b) made.push({ ...b, id: j.id });
      }
    doc = { ...doc, joints: [...rest, ...made] };
    if (made.length) {
      meet(made[0]);
      const name = (j) => `${part(j.a)?.name} and ${part(j.b)?.name}`;
      toast(
        `${Machine.JOINTS[made[0].kind]}: ${name(made[0])}${made.length > 1 ? `, and ${made.length - 1} more` : ""}`
      );
    }
    draw();
  }
  const touched = new Map(); // by part: the face it was last chosen by
  const touchedAt = new Map(); // and the place on it
  function choose(id, more) {
    face = null;
    step = null;
    sel =
      id == null
        ? []
        : more
          ? sel.includes(id)
            ? sel.filter((x) => x !== id)
            : [...sel, id]
          : [id];
    draw();
  }

  // ---------------------------------------------------------------- the camera
  const eyes = () => {
    const d = [cos(cam.a) * cos(cam.e), sin(cam.a) * cos(cam.e), sin(cam.e)],
      s = unit(cross([0, 0, 1], d));
    return { d, s, u: cross(d, s), at: add(cam.to, d, cam.d) };
  };
  function ray(x, y) {
    const { d, s, u, at } = eyes(),
      h = tan(cam.fov / 2),
      W0 = over.clientWidth,
      H0 = over.clientHeight,
      a = ((2 * x) / W0 - 1) * h * (W0 / H0),
      b = (1 - (2 * y) / H0) * h;
    return {
      from: at,
      way: unit([0, 1, 2].map((k) => -d[k] + a * s[k] + b * u[k])),
    };
  }
  const onPlane = (r, o, n) => {
    const c = dot(r.way, n);
    if (abs(c) < 1e-6) return null;
    const t = dot(sub(o, r.from), n) / c;
    return t > 0 ? add(r.from, r.way, t) : null;
  };
  /** the place on the floor, or on the bed one builds on, that lies under a place on the screen */
  function floorAt(x, y) {
    const r = ray(x, y),
      hit = pick(x, y),
      z = hit?.p?.fixed ? hit.v?.[2] : undefined,
      v = onPlane(r, [0, 0, z ?? doc.floor ?? 0], [0, 0, 1]);
    // near the horizon the floor is very far away: then it goes where one looks
    return v && hypot(...sub(v, cam.to)) < 4 * cam.d ? v.slice(0, 2) : null;
  }
  const mm = () => (2 * cam.d * tan(cam.fov / 2)) / (over.clientHeight || 1); // a pixel, at the middle
  /** what lies under the mouse: { p, f: face, v } */
  // what is cut away, and what is left faint: only the picture knows of it
  const seen = { way: null, at: 0.5, alone: false };
  /** the saw's plane: [the way it faces, how far along], or null */
  function sawn() {
    // while one draws on a face, what stands before it is out of the way
    if (sketch)
      return sketch.id || sketch.on
        ? { n: sketch.F.z, at: dot(sketch.F.o, sketch.F.z) + 0.05 }
        : null;
    if (seen.way === null || !doc.parts.length) return null;
    const k = seen.way,
      B = doc.parts.map(Machine.box).filter((b) => b.every(Number.isFinite));
    if (!B.length) return null;
    const lo = min(...B.map((b) => b[k])),
      hi = max(...B.map((b) => b[k + 3])),
      // never exactly in a face: what lies in the plane would flicker
      at = lo + (hi - lo) * seen.at + 0.013;
    return { n: [0, 1, 2].map((i) => +(i === k)), at };
  }
  /** a part of which only a hint is left */
  const faint = (p) =>
    p.hide || (seen.alone && sel.length && !sel.includes(p.id));
  function pick(x, y) {
    const r = ray(x, y),
      saw = sawn();
    // nothing in front of the cut is there to be taken hold of
    if (saw) {
      const over = dot(r.from, saw.n) - saw.at,
        by = dot(r.way, saw.n);
      if (over > 0) {
        if (by >= 0) return null;
        r.from = add(r.from, r.way, -over / by);
      }
    }
    let best = null;
    for (const p of doc.parts) {
      const S = Machine.solid(p);
      if (!S.box) continue;
      const m = live?.get(p.id) ?? p.m,
        B = Mat.back(m),
        from = Mat.at(B, r.from),
        way = Mat.to(B, r.way);
      let [a, b] = [0, Infinity];
      for (let k = 0; k < 3; k++) {
        const [t0, t1] = [
          (S.box[k] - 0.1 - from[k]) / way[k],
          (S.box[k + 3] + 0.1 - from[k]) / way[k],
        ];
        a = max(a, min(t0, t1));
        b = min(b, max(t0, t1));
      }
      if (a > b || (best && a > best.t)) continue;
      const h = Cut.shot(S.skin, from, way);
      if (h && (!best || h.t < best.t))
        best = { t: h.t, p, f: S.faces[h.q.f], v: add(r.from, r.way, h.t) };
    }
    return best;
  }
  function frameAll(ids = doc.parts.map((p) => p.id)) {
    const b = [Infinity, Infinity, Infinity, -Infinity, -Infinity, -Infinity];
    for (const id of ids) {
      const c = part(id) && Machine.box(part(id));
      if (c)
        for (let k = 0; k < 3; k++)
          (b[k] = min(b[k], c[k])), (b[k + 3] = max(b[k + 3], c[k + 3]));
    }
    if (!(b[3] > b[0]))
      return void (aim = { a: 0.8, e: 0.42, d: 420, to: [0, 0, 20] });
    aim = {
      a: cam.a,
      e: cam.e,
      to: [0, 1, 2].map((k) => (b[k] + b[k + 3]) / 2),
      d: max(60, 1.9 * hypot(b[3] - b[0], b[4] - b[1], b[5] - b[2])),
    };
  }

  // ---------------------------------------------------------------- drawing outlines on a plane
  const TOOLS = {
    box: "Rectangle",
    circle: "Circle",
    pts: "Lines",
    slot: "Long hole",
    gear: "Gear",
  };
  /** a free place for what is about to be drawn, so that nothing is in the way of the drawing */
  const room = () => {
    const m = stand({
      id: "",
      names: {},
      stuff: "steel",
      m: Mat.id(),
      steps: [{ id: "s", do: "push", at: "top", draw: [{ box: [-60, -60, 60, 60] }], h: 10 }], // prettier-ignore
    });
    return Mat.move(round(m[12]), round(m[13]), m[14]);
  };
  function startSketch(at, id, tool = "box") {
    if (W) stop();
    const p = id && part(id),
      F = Shape.frame(at, p ? Machine.solid(p).faces : []),
      // a new part is drawn on top of the chosen one, and stands there
      under = !p && last() && Machine.box(last()),
      m =
        p?.m ??
        (under
          ? Mat.move(
              round((under[0] + under[3]) / 2),
              round((under[1] + under[4]) / 2),
              under[5]
            )
          : room());
    face = hot = null;
    sketch = {
      at,
      id,
      m,
      on: !!under,
      draw: [],
      tool,
      pts: null,
      F: {
        o: Mat.at(m, F.o),
        x: Mat.to(m, F.x),
        y: Mat.to(m, F.y),
        z: Mat.to(m, F.z),
      },
    };
    const z = sketch.F.z,
      e = max(-1.5, min(1.5, Math.asin(max(-1, min(1, z[2])))));
    // the outline's x points to the right
    const a =
      abs(z[2]) > 0.95
        ? Math.atan2(-sketch.F.x[0], sketch.F.x[1])
        : Math.atan2(z[1], z[0]);
    aim = {
      a,
      e: abs(z[2]) > 0.95 ? Math.sign(z[2]) * 1.5 : e,
      to: sketch.F.o,
      d: max(160, cam.d * 0.8),
    };
    tools();
  }
  function tools() {
    const t = $("tools");
    t.hidden = !sketch;
    if (!sketch) return void ($("hint").textContent = "");
    const full = sketch.draw.length > 0;
    t.replaceChildren(
      ...Object.entries(TOOLS).map(([k, n]) =>
        btn(n, () => ((sketch.tool = k), (sketch.pts = null), tools()), {
          className: sketch.tool === k ? "on" : "",
        })
      ),
      btn("Push out", () => endSketch("push"), {
        disabled: !full,
        className: full ? "main" : "",
      }),
      ...(sketch.id
        ? [btn("Cut in", () => endSketch("cut"), { disabled: !full })]
        : []),
      btn("Turn round", () => endSketch("turn"), {
        disabled: !full,
        title: "Round the dashed line",
      }),
      btn("Stop", () => endSketch())
    );
    $("hint").textContent =
      sketch.tool === "pts"
        ? "Click the corners; click the first one again to close."
        : "Press and drag. One outline inside another is a hole.";
  }
  const inPlane = (x, y) => {
    const v = onPlane(ray(x, y), sketch.F.o, sketch.F.z);
    if (!v) return null;
    const d = sub(v, sketch.F.o),
      g = [0.5, 1, 2, 5, 10].find((s) => s / mm() > 7) ?? 10;
    return [dot(d, sketch.F.x), dot(d, sketch.F.y)].map(
      (c) => round(c / g) * g
    );
  };
  function loopFrom(a, b) {
    const r = hypot(b[0] - a[0], b[1] - a[1]);
    if (r < 0.4) return null;
    if (sketch.tool === "circle")
      return { circle: [...a, Machine.neat(+r.toFixed(2))] };
    if (sketch.tool === "gear")
      return { gear: { z: max(6, round(r)), m: 2, at: a } };
    if (sketch.tool === "slot")
      return { slot: [...a, ...b, max(1, round(r / 6))] };
    if (abs(a[0] - b[0]) < 0.4 || abs(a[1] - b[1]) < 0.4) return null;
    return {
      box: [min(a[0], b[0]), min(a[1], b[1]), max(a[0], b[0]), max(a[1], b[1])],
    };
  }
  function endSketch(how) {
    const s = sketch;
    sketch = null;
    tools();
    if (!how) return draw();
    const p = s.id && part(s.id),
      id = newId(p?.steps ?? [], "s"),
      size = max(
        ...s.draw.flatMap((l) =>
          l.circle ? [l.circle[2]] : l.box ? [(l.box[2] - l.box[0]) / 2] : [12]
        )
      ),
      o =
        how === "turn"
          ? // what is turned for itself stands on its foot
            { id, do: "turn", at: p ? s.at : "front", draw: s.draw }
          : how === "cut"
            ? {
                id,
                do: "push",
                at: s.at,
                draw: s.draw,
                h: -through(p, s),
                how: "cut",
              }
            : {
                id,
                do: "push",
                at: s.at,
                draw: s.draw,
                h: max(2, round(size / 2)),
              };
    if (p) set(p.id, { steps: [...p.steps, o] });
    else {
      const q = put(
        { name: "My part", steps: [o], m: s.m },
        { place: !s.on && s.at === "top", here: true }
      );
      if (s.on) rejoin([q.id]);
    }
    const now = last();
    step = id;
    face = null;
    const bad = now && Machine.solid(now).bad.find((b) => b.id === id);
    if (bad) toast(bad.says);
    aim = { a: 0.8, e: 0.42, d: cam.d, to: cam.to };
    draw();
  }
  /** how deep a hole must be to come out on the other side */
  function through(p, s) {
    const S = Machine.solid(p),
      B = Mat.to(Mat.back(p.m), s.F.z),
      o = Mat.at(Mat.back(p.m), s.F.o);
    let low = 0;
    for (const q of S.skin)
      for (const v of q.p) low = min(low, dot(sub(v, o), B));
    return Machine.neat(+(-low + 1).toFixed(2));
  }

  // ---------------------------------------------------------------- running
  function start() {
    if (!doc.parts.length)
      return toast(
        "There is nothing to run yet. Take a part from the shelf or draw one."
      );
    try {
      W ??= Machine.run(doc);
    } catch (e) {
      return toast(e.message);
    }
    if (!W.now.t) {
      if (W.open > 2e-4)
        toast(
          `Some joints cannot close: they stand ${(W.open * 1e3).toFixed(1)} mm open.`
        );
      for (const [j, w] of Object.entries(doc.start ?? {})) W.spin(j, w);
      W.throttle.u = +$("gas").value;
    }
    playing = true;
    head();
  }
  function stop() {
    playing = false;
    W = live = null;
    head();
  }
  let shift0 = null,
    ticks = 0;
  function frame(dt) {
    if (playing && W) {
      const k = 10 ** +$("speed").value,
        want = min(dt, 0.05) * k,
        went = W.run(want, 24);
      Page.pace += (went / want - Page.pace) * 0.1;
      live = W.places();
      // where it cannot keep up, it goes slower and says how fast it does go
      if (++ticks % 20 === 0) speed();
      const f = doc.follow && live.get(doc.follow);
      if (f) {
        const o = [f[12], f[13], 0];
        if (shift0) cam.to = add(cam.to, sub(o, shift0));
        shift0 = o;
      }
    } else if (!W) shift0 = null;
    if (aim) {
      const k = 1 - Math.exp(-dt * 9);
      let far = 0;
      const da = ((((aim.a - cam.a + PI) % (2 * PI)) + 2 * PI) % (2 * PI)) - PI;
      cam.a += da * k;
      cam.e += (aim.e - cam.e) * k;
      cam.d *= (aim.d / cam.d) ** k;
      cam.to = cam.to.map((x, i) => x + (aim.to[i] - x) * k);
      far =
        abs(da) +
        abs(aim.e - cam.e) +
        abs(Math.log(aim.d / cam.d)) +
        hypot(...sub(aim.to, cam.to)) / cam.d;
      if (far < 1e-3) aim = null;
    }
    paint();
  }

  // ---------------------------------------------------------------- the picture
  const system = matchMedia("(prefers-color-scheme: dark)"),
    kept = (k) => localStorage.getItem(`workshop-${k}`),
    // light or dark: as the computer has it, until it is chosen here
    DARK = {
      theme: kept("theme"),
      get matches() {
        return this.theme ? this.theme === "dark" : system.matches;
      },
    },
    sky = () => (DARK.matches ? [0.105, 0.115, 0.14] : [0.95, 0.94, 0.91]),
    flat = (P) => ({ P, N: P.map(() => [0, 0, 1]), E: [] }),
    quad = (a, b, c, d, z = 0) => [
      [a, b, z],
      [c, b, z],
      [c, d, z],
      [a, b, z],
      [c, d, z],
      [a, d, z],
    ],
    ground = flat(quad(-6000, -6000, 6000, 6000)),
    lines = flat(
      Array.from({ length: 41 }, (_, i) => (i - 20) * 50).flatMap((x) => [
        ...quad(x - 0.35, -1000, x + 0.35, 1000),
        ...quad(-1000, x - 0.35, 1000, x + 0.35),
      ])
    ),
    bold = flat(
      [-1000, -750, -500, -250, 0, 250, 500, 750, 1000].flatMap((x) => [
        ...quad(x - 0.6, -1000, x + 0.6, 1000),
        ...quad(-1000, x - 0.6, 1000, x + 0.6),
      ])
    ),
    glowing = new Map(),
    belts = new Map(),
    shown = new Map();
  function faceMesh(p, name) {
    const S = Machine.solid(p),
      i = S.faces.findIndex((f) => f.name === name),
      key = S.mesh;
    let m = glowing.get(key);
    if (!m) glowing.set(key, (m = new Map()));
    if (!m.has(name))
      m.set(
        name,
        Cut.mesh(
          S.skin
            .filter((q) => q.f === i)
            .map((q) => ({ ...q, p: q.p.map((v, k) => add(v, q.n[k], 0.12)) }))
        )
      );
    return m.get(name);
  }
  function paint() {
    const w = view.clientWidth * dpr,
      h = view.clientHeight * dpr;
    if (!w || !h) return;
    if (view.width !== round(w) || view.height !== round(h))
      for (const c of [view, over]) (c.width = round(w)), (c.height = round(h));
    if (still(w, h)) return;
    const items = [],
      using = new Set(),
      saw = sawn();
    for (const p of doc.parts) {
      const S = Machine.solid(p),
        m = live?.get(p.id) ?? p.m,
        k = Machine.STUFF[p.stuff] ?? Machine.STUFF.steel,
        R = seen.real && (Machine.REAL[p.stuff] ?? Machine.REAL.steel),
        // paint covers the grain: what is seen is the paint
        c = R
          ? p.colour
            ? [...p.colour.map((v) => v ** 2.2), 0, 0.28]
            : R
          : p.colour
            ? [...p.colour, k.c[3] * 0.4, k.c[4]]
            : k.c,
        turned = R && !p.colour && R[5] === 1 ? Machine.lathe(S) : null,
        on = sel.includes(p.id) && !W;
      if (!S.mesh.P.length) continue;
      using.add(S.mesh);
      items.push({
        mesh: S.mesh,
        m,
        grain: R ? (p.colour ? 8 : R[5]) : 0,
        axis: turned?.[0],
        mid: turned?.[1],
        colour:
          on && !R
            ? [
                c[0] * 0.7 + 0.1,
                c[1] * 0.7 + 0.24,
                c[2] * 0.7 + 0.32,
                c[3] * 0.5,
                c[4],
              ]
            : c,
        alpha: faint(p) ? 0.12 : (k.alpha ?? 1),
        chosen: on,
        saw: sketch?.id === p.id ? undefined : saw?.at,
      });
      if (on && face && p === last()) {
        const f = faceMesh(p, face);
        using.add(f);
        if (f.P.length)
          items.push({
            mesh: f,
            m,
            colour: [1, 0.6, 0.12, 0, 0.5],
            glow: 0.35,
          });
      }
      if (hot && hot.p === p && !hold && !W && hot.f) {
        const f = faceMesh(p, hot.f.name);
        using.add(f);
        if (f.P.length)
          items.push({
            mesh: f,
            m,
            colour: [1, 0.75, 0.35, 0, 0.5],
            alpha: 0.45,
          });
      }
    }
    // where the part in hand would go, were it let go a little nearer
    if (hold?.ghost)
      for (const id of hold.ghost.ids) {
        const p = part(id),
          S = p && Machine.solid(p);
        if (!S?.mesh.P.length) continue;
        using.add(S.mesh);
        items.push({
          mesh: S.mesh,
          m: Mat.mul(hold.ghost.m, p.m),
          colour: [0.2, 0.62, 0.78, 0, 0.6],
          alpha: 0.32,
        });
      }
    // from below one looks through the floor
    if (doc.floor !== null && !sketch && eyes().at[2] > doc.floor) {
      const g = [50 * round(cam.to[0] / 50), 50 * round(cam.to[1] / 50)];
      items.push({
        mesh: ground,
        m: Mat.move(...g, doc.floor - 0.4),
        colour: [1, 1, 1, 0, 1],
        road: 2,
      });
      items.push({
        mesh: lines,
        m: Mat.move(...g, doc.floor - 0.35),
        colour: DARK.matches
          ? [0.2, 0.215, 0.25, 0, 1]
          : [0.83, 0.815, 0.77, 0, 1],
        road: 3,
      });
      items.push({
        mesh: bold,
        m: Mat.move(
          250 * round(cam.to[0] / 250),
          250 * round(cam.to[1] / 250),
          doc.floor - 0.3
        ),
        colour: DARK.matches
          ? [0.3, 0.32, 0.37, 0, 1]
          : [0.72, 0.705, 0.665, 0, 1],
        road: 3,
      });
    }
    for (const j of doc.joints) {
      if (j.kind !== "belt" || !j.ob || !part(j.a) || !part(j.b)) continue;
      // it hangs on the two axes, wherever they now are
      const now = (id, v) =>
          live?.get(id)
            ? Mat.at(live.get(id), Mat.at(Mat.back(part(id).m), v))
            : v,
        o = now(j.a, j.o),
        to = now(j.b, j.ob),
        z = unit(sub(now(j.a, add(j.o, j.n)), o)),
        x = unit(sub(to, o)),
        y = cross(z, x),
        d = hypot(...sub(to, o)),
        key = `${j.ra} ${j.rb} ${j.w} ${d.toFixed(2)}`;
      if (!belts.has(key)) {
        const { pts } = Machine.band(j, d);
        belts.set(
          key,
          Machine.solid({
            stuff: "rubber",
            names: {},
            m: Mat.id(),
            steps: [
              {
                id: "s",
                do: "push",
                mid: true,
                draw: pts.map((p) => ({ pts: p })),
                h: j.w,
              },
            ],
          }).mesh
        );
      }
      const mesh = belts.get(key);
      using.add(mesh);
      items.push({
        mesh,
        m: [...x, 0, ...y, 0, ...z, 0, ...o, 1],
        colour: seen.real ? Machine.REAL.rubber : Machine.STUFF.rubber.c,
        grain: seen.real ? 6 : 0,
        saw: saw?.at,
      });
    }
    // what is no longer drawn gives its memory back
    for (const m of shown.keys())
      if (!using.has(m) && performance.now() - shown.get(m) > 8000)
        scene.drop(m), shown.delete(m);
    for (const m of using) shown.set(m, performance.now());
    const back = window.Backdrop?.round(w, h, { ...cam, lift: doc.floor === null ? 0.3 : 1 }, DARK.matches); // prettier-ignore
    to2d = scene.draw(
      items,
      { ...cam, near: max(1, cam.d * 0.05) },
      {
        reach: max(150, cam.d * 0.9),
        sky: back?.ground ?? sky(),
        back: back?.canvas,
        across: saw?.n,
        nook: cam.d * 0.045,
        real: seen.real ? 1 : 0,
        ink: seen.real ? 0 : 1,
        pen: DARK.matches ? [0.36, 0.78, 0.92] : [0.07, 0.42, 0.56],
      }
    );
    pen.setTransform(dpr, 0, 0, dpr, 0, 0);
    pen.clearRect(0, 0, w, h);
    if (sketch) paintSketch();
    else if (!W) paintHandles();
    else if (hold?.pull) {
      const a = to2d(hold.at);
      if (a) line2([a, [hold.x, hold.y]], "#d9541e", 2);
    }
    if (!sketch && !film) paintAxes();
  }
  /** which way is x, y and z, small in the corner */
  function paintAxes() {
    const { d, s, u } = eyes(),
      o = [46, over.clientHeight - 74];
    for (const [n, c, name] of AX.map((a, i) => [...a, "xyz"[i]]).sort(
      (a, b) => dot(a[0], d) - dot(b[0], d)
    )) {
      const v = [dot(n, s), -dot(n, u)],
        to = [o[0] + 26 * v[0], o[1] + 26 * v[1]];
      line2([o, to], c, 2.4);
      pen.font = "600 12px system-ui";
      pen.textAlign = "center";
      pen.textBaseline = "middle";
      pen.lineWidth = 3;
      pen.strokeStyle = DARK.matches ? "#1b1d22" : "#f2f0e8";
      const at = [o[0] + 36 * v[0], o[1] + 36 * v[1]];
      pen.strokeText(name, ...at);
      pen.fillStyle = c;
      pen.fillText(name, ...at);
      pen.textAlign = "start";
      pen.textBaseline = "alphabetic";
    }
  }
  const film = new URLSearchParams(location.search).has("film");
  let before = [];
  /** whether the last picture is still right: nothing that it is made of has changed */
  function still(w, h) {
    const now =
      [w, h, doc, live, W, face, hot?.p, hot?.f, tab, jointOpen, step, DARK.matches, sel.join(), window.Backdrop?.key()] // prettier-ignore
        .concat(cam.a, cam.e, cam.d, cam.fov, cam.to, Object.values(seen));
    const same =
      !hold &&
      !sketch &&
      now.length === before.length &&
      now.every((x, i) => x === before[i]);
    before = hold || sketch ? [] : now;
    return same;
  }
  /** the colour of what helps to place things, readable on either ground */
  const TEAL = () => (DARK.matches ? "#58b8d6" : "#1f6f8b");
  const line2 = (P, c, w = 1.5, dash = []) => {
    pen.beginPath();
    P.forEach((p, i) => p && (i ? pen.lineTo(...p) : pen.moveTo(...p)));
    pen.strokeStyle = c;
    pen.lineWidth = w;
    pen.setLineDash(dash);
    pen.stroke();
    pen.setLineDash([]);
  };
  const label = (p, text, c = null) => {
    if (!p) return;
    pen.font = "600 13px system-ui";
    pen.lineWidth = 4;
    pen.strokeStyle = DARK.matches ? "#1b1d22" : "#f2f0e8";
    pen.strokeText(text, p[0] + 8, p[1] - 8);
    pen.fillStyle = c ?? (DARK.matches ? "#e6e4de" : "#22252b");
    pen.fillText(text, p[0] + 8, p[1] - 8);
  };
  function paintSketch() {
    const { F, draw: D } = sketch,
      up = (p) => to2d(add(add(F.o, F.x, p[0]), F.y, p[1])),
      show = (l, c) => {
        let V;
        try {
          V = Shape.outline(Shape.numbers(l, part(sketch.id)?.names ?? {})).V;
        } catch {
          return;
        }
        line2([...V, V[0]].map(up), c, 2.5);
      };
    const R = max(60, cam.d * 0.28);
    line2([up([0, -R]), up([0, R])], TEAL(), 1.2, [7, 5]);
    line2([up([-R, 0]), up([R, 0])], "#b9b3a5", 1);
    for (const l of D) show(l, "#d9541e");
    if (sketch.now && sketch.from) {
      const l = loopFrom(sketch.from, sketch.now);
      if (l) {
        show(l, TEAL());
        const [a, b] = [sketch.from, sketch.now];
        label(
          up(b),
          l.circle
            ? `radius ${l.circle[2]}`
            : l.gear
              ? `${l.gear.z} teeth`
              : l.slot
                ? `${Machine.neat(+hypot(b[0] - a[0], b[1] - a[1]).toFixed(1))} long`
                : `${abs(b[0] - a[0])} × ${abs(b[1] - a[1])}`
        );
      }
    }
    if (sketch.pts) {
      line2(
        [...sketch.pts, ...(sketch.now ? [sketch.now] : [])].map(up),
        TEAL(),
        2.5
      );
      const q = sketch.pts.at(-1);
      if (sketch.now)
        label(
          up(sketch.now),
          `${+hypot(sketch.now[0] - q[0], sketch.now[1] - q[1]).toFixed(1)}`
        );
    }
    if (sketch.now) {
      const p = up(sketch.now);
      if (p)
        (pen.fillStyle = TEAL()),
          pen.beginPath(),
          pen.arc(...p, 3.5, 0, 7),
          pen.fill();
    }
  }
  const AX = [
    [[1, 0, 0], "#c8372d"],
    [[0, 1, 0], "#3a8a3a"],
    [[0, 0, 1], "#2b62b8"],
  ];
  /** what can be taken hold of: arrows that move the part, and the arrow of the chosen step's height */
  function handles() {
    const p = last();
    if (!p || W || sketch || sel.length > 1) return [];
    const S = Machine.solid(p);
    if (!S.box) return [];
    const o = Mat.at(
        p.m,
        [0, 1, 2].map((k) => (S.box[k] + S.box[k + 3]) / 2)
      ),
      l = 85 * mm(),
      out = [];
    const s = step && p.steps.find((x) => x.id === step);
    if (s?.do === "push" && typeof s.h === "number") {
      const f = S.faces.find(
        (x) => x.name === `${s.id}/end` || x.name === `${s.id}/start`
      );
      try {
        const F = Shape.frame(s.at, S.faces),
          L = Shape.outline(Shape.numbers(s.draw[0], p.names)).V,
          c = L.reduce(
            (a, v) => [a[0] + v[0] / L.length, a[1] + v[1] / L.length],
            [0, 0]
          ),
          top = add(
            add(add(F.o, F.x, c[0]), F.y, c[1]),
            F.z,
            (s.from ?? 0) + (s.mid ? s.h / 2 : s.h)
          ),
          n = Mat.to(p.m, F.z),
          a = Mat.at(p.m, f && f.kind === "flat" ? top : top);
        const d = Math.sign(s.h) || 1;
        return [
          { kind: "h", a, b: add(a, n, d * l * 0.7), n, c: "#d9541e", s, p },
        ];
      } catch {
        return [];
      }
    }
    for (const [n, c] of AX)
      out.push({ kind: "move", a: o, b: add(o, n, l), n, c, p });
    return out;
  }
  function paintHandles() {
    for (const j of doc.joints) {
      if (
        j.kind === "weld" ||
        !j.o ||
        !(tab === "Joints" || sel.includes(j.a) || sel.includes(j.b))
      )
        continue;
      const p = to2d(j.o);
      if (!p) continue;
      const on = jointOpen === j.id && tab === "Joints";
      if (j.n && j.kind !== "gears")
        line2(
          [
            to2d(add(j.o, unit(j.n), -22 * mm())),
            to2d(add(j.o, unit(j.n), 22 * mm())),
          ],
          on ? "#d9541e" : TEAL(),
          on ? 3 : 1.6
        );
      pen.fillStyle = on ? "#d9541e" : j.motor ? "#c8372d" : TEAL();
      pen.beginPath();
      pen.arc(...p, on ? 6 : 4, 0, 7);
      pen.fill();
      if (on || j.motor)
        label(p, j.motor ? "motor" : Machine.JOINTS[j.kind].toLowerCase());
    }
    for (const h of handles()) {
      const [a, b] = [to2d(h.a), to2d(h.b)];
      if (!a || !b) continue;
      h.pa = a;
      line2([a, b], h.c, 3);
      const d = unit([b[0] - a[0], b[1] - a[1], 0]);
      pen.fillStyle = h.c;
      pen.beginPath();
      pen.moveTo(b[0] + d[0] * 11, b[1] + d[1] * 11);
      pen.lineTo(b[0] - d[1] * 6, b[1] + d[0] * 6);
      pen.lineTo(b[0] + d[1] * 6, b[1] - d[0] * 6);
      pen.fill();
      if (h.kind === "h") label(b, `${h.s.h} mm`);
    }
    if (hold?.along) line2(hold.along.map(to2d), TEAL(), 1.6, [9, 4, 2, 4]);
    if (hold?.ghost && !hold.fit)
      label([hold.x, hold.y], `${hold.ghost.far} mm away`, TEAL());
    if (hold?.fit)
      label(
        [hold.x, hold.y],
        { pin: "in line", flat: "flush", gear: "in mesh" }[hold.fit],
        TEAL()
      );
  }

  // ---------------------------------------------------------------- the mouse
  const xy = (e) => {
    const r = over.getBoundingClientRect();
    return [e.clientX - r.left, e.clientY - r.top];
  };
  /** how far along an axis the mouse now is */
  const along = (h, x, y) => {
    const r = ray(x, y),
      n = h.n,
      w = sub(h.a, r.from),
      c = dot(n, r.way),
      den = 1 - c * c;
    return den < 1e-4 ? 0 : (c * dot(w, r.way) - dot(w, n)) / den;
  };
  view.addEventListener("pointerdown", (e) => {
    view.setPointerCapture(e.pointerId);
    const [x, y] = xy(e);
    aim = null;
    if (e.button || e.altKey)
      return void (hold = {
        pan: e.button === 1 || e.shiftKey,
        turn: true,
        x,
        y,
        far: 0,
      });
    if (sketch) {
      const p = inPlane(x, y);
      if (!p) return;
      if (sketch.tool === "pts") {
        const f = sketch.pts?.[0];
        if (
          f &&
          sketch.pts.length > 2 &&
          hypot(p[0] - f[0], p[1] - f[1]) < 9 * mm()
        ) {
          sketch.draw.push({ pts: sketch.pts });
          sketch.pts = null;
        } else (sketch.pts ??= []).push(p);
        return tools();
      }
      sketch.from = p;
      hold = { sketch: true };
      return;
    }
    if (W) {
      const h = pick(x, y);
      if (h && W.grab(h.p.id, h.v))
        hold = { pull: true, at: h.v, x, y, n: eyes().d };
      else hold = { turn: true, x, y, far: 0 };
      return;
    }
    for (const h of e.shiftKey ? [] : handles()) {
      const [a, b] = [to2d(h.a), to2d(h.b)];
      if (!a || !b) continue;
      const d = [b[0] - a[0], b[1] - a[1]],
        t = max(
          0.25,
          min(
            1.1,
            ((x - a[0]) * d[0] + (y - a[1]) * d[1]) /
              (d[0] ** 2 + d[1] ** 2 || 1)
          )
        );
      if (hypot(a[0] + t * d[0] - x, a[1] + t * d[1] - y) < 9) {
        hold = { handle: h, from: along(h, x, y), x, y, x0: x, y0: y, doc, h0: h.s?.h }; // prettier-ignore
        return;
      }
    }
    const h = pick(x, y);
    if (h && sel.includes(h.p.id) && !e.shiftKey)
      hold = { drag: h, x, y, x0: x, y0: y, doc, far: 0 };
    else
      hold = {
        click: h,
        turn: true,
        pan: e.shiftKey && !h,
        x,
        y,
        far: 0,
        more: e.shiftKey || e.ctrlKey,
      };
  });
  view.addEventListener("pointermove", (e) => {
    const [x, y] = xy(e);
    if (sketch) sketch.now = inPlane(x, y);
    if (!hold) {
      if (!W && !sketch) hot = pick(x, y);
      view.style.cursor = sketch ? "crosshair" : hot ? "pointer" : "grab";
      return;
    }
    const [dx, dy] = [x - hold.x, y - hold.y];
    if (hold.sketch) return;
    if (hold.pull) {
      const v = onPlane(ray(x, y), hold.at, hold.n);
      if (v) W.pull(v);
      Object.assign(hold, { x, y });
      return;
    }
    if (hold.handle) {
      // a hand that only trembles does not pull
      if (!hold.did && hypot(x - hold.x0, y - hold.y0) < 4) return;
      const h = hold.handle,
        by = along(h, x, y) - hold.from;
      if (h.kind === "h") {
        let v = round(hold.h0 + by);
        if (!v) v = Math.sign(hold.h0) || 1;
        doc = hold.doc;
        const steps = h.p.steps.map((s) =>
          s.id === h.s.id ? { ...s, h: v } : s
        );
        doc = {
          ...doc,
          parts: doc.parts.map((p) => (p.id === h.p.id ? { ...p, steps } : p)),
        };
      } else shift(h.n.map((k) => k * round(by)));
      hold.x = x;
      hold.y = y;
      hold.did = true;
      return;
    }
    hold.far = (hold.far ?? 0) + hypot(dx, dy);
    if (hold.drag) {
      if (hold.far < 5) return;
      // over the floor when seen from above, else in the plane that faces the eye
      const { d } = eyes(),
        n = d[2] > 0.25 ? [0, 0, 1] : unit([d[0], d[1], 0]),
        v = onPlane(ray(x, y), hold.drag.v, n);
      if (v) shift(sub(v, hold.drag.v).map((k) => round(k)));
      hold.did = true;
    } else if (hold.pan) {
      const { s, u } = eyes(),
        k = mm();
      cam.to = add(add(cam.to, s, -dx * k), u, dy * k);
    } else if (hold.turn && hold.far > 3) {
      cam.a -= dx * 0.008;
      cam.e = max(-1.5, min(1.5, cam.e + dy * 0.008));
    }
    hold.x = x;
    hold.y = y;
  });
  /** the held part moved by v from where it was, and into the nearest fit */
  function shift(v) {
    doc = hold.doc;
    const ids = joined(sel.at(-1)),
      s = new Set(ids);
    let m = Mat.move(...v);
    const trial = { ...part(sel.at(-1)), m: Mat.mul(m, part(sel.at(-1)).m) },
      fit = Machine.snap(
        trial,
        doc.parts.filter((p) => !s.has(p.id)),
        11 * mm()
      );
    if (fit) {
      m = Mat.mul(fit.m, m);
      if (fit.kind === "gear") {
        const f = Shape.moved([fit.f], fit.m)[0];
        m = Mat.mul(Mat.turn(f.n, Machine.phase(f, fit.g), f.o), m);
      }
    }
    hold.fit = fit?.kind;
    hold.along = hold.ghost = null;
    // still too far to jump there: show where it would go
    const soon =
      fit ??
      Machine.snap(
        trial,
        doc.parts.filter((p) => !s.has(p.id)),
        40 * mm()
      );
    if (soon && soon.g.kind !== "flat") {
      // the line both turn about, or the one between the middles of two gears
      const { o, n, h = 0 } = soon.g,
        l = abs(h) / 2 + 45 * mm(),
        mid = add(o, n, h / 2);
      hold.along = [add(mid, n, -l), add(mid, n, l)];
    }
    if (soon && !fit)
      hold.ghost = {
        ids,
        m: soon.m,
        far: +hypot(...sub(Mat.at(soon.m, soon.f.o), soon.f.o)).toPrecision(2),
      };
    moved(ids, m, true);
  }
  view.addEventListener("pointerup", (e) => {
    let h = hold;
    hold = null;
    if (!h) return;
    // an arrow that is clicked and not pulled is no more than in the way
    if (h.handle && !h.did) {
      const click = pick(h.x0, h.y0);
      if (!click) return draw();
      h = { turn: true, far: 0, click };
    }
    if (h.sketch) {
      const l = sketch.now && loopFrom(sketch.from, sketch.now);
      sketch.from = null;
      if (l) sketch.draw.push(l);
      return tools();
    }
    if (h.pull) return W?.drop();
    if (h.did) {
      past.push(h.doc);
      next = [];
      if (h.drag || h.handle.kind === "move") rejoin(joined(sel.at(-1)));
      return draw();
    }
    if (h.drag) {
      // a click on one of several chosen parts means that one
      if (sel.length > 1) choose(h.drag.p.id);
      face = h.drag.f?.name ?? null;
      touched.set(h.drag.p.id, face);
      touchedAt.set(h.drag.p.id, h.drag.v);
      step = null;
      return draw();
    }
    if (h.turn && h.far <= 5 && !e.button) {
      if (!h.click) return choose(null);
      choose(h.click.p.id, h.more);
      touched.set(h.click.p.id, h.click.f?.name);
      touchedAt.set(h.click.p.id, h.click.v);
      if (!h.more) face = h.click.f?.name ?? null;
      draw();
    }
  });
  view.addEventListener(
    "wheel",
    (e) => {
      e.preventDefault();
      aim = null;
      const k = Math.exp(e.deltaY * 0.0012),
        [x, y] = xy(e),
        v = onPlane(ray(x, y), cam.to, eyes().d);
      cam.d = max(8, min(20000, cam.d * k));
      if (v) cam.to = add(cam.to, sub(v, cam.to), 1 - k);
    },
    { passive: false }
  );
  view.addEventListener("contextmenu", (e) => e.preventDefault());

  // ---------------------------------------------------------------- the panel
  let jointOpen = null;
  const say = (x) =>
    x == null ? "" : typeof x === "number" ? String(+x.toFixed(4)) : x;
  /** a box that takes a number, or a sum of named sizes */
  function box(name, v, put, unit0 = "mm", names = {}) {
    const i = el("input", { value: say(v), spellcheck: false });
    i.setAttribute("aria-label", name);
    i.onchange = () => {
      const t = i.value.trim(),
        n = /^[-+]?(\d+\.?\d*|\.\d+)$/.test(t) ? +t : t;
      try {
        Shape.value(n, names);
        i.classList.remove("wrong");
        put(n);
      } catch (e) {
        i.classList.add("wrong");
        toast(e.message);
      }
    };
    return el(
      "div",
      { className: "row" },
      el("span", { textContent: name }),
      i,
      el("i", { textContent: unit0 })
    );
  }
  const SIZES = {
      L: "Length",
      W: "Width",
      T: "Thickness",
      H: "Height",
      D: "Diameter",
      R: "Radius",
      B: "Bore",
      Z: "Teeth",
      M: "Tooth size",
      N: "Number",
      P: "Pin",
      S: "Size",
      A: "Length A",
      E: "Edge",
      F: "Fin",
      G: "Gap",
      X: "x",
      Y: "y",
      t: "Wall",
    },
    WORDS = {
      h: "Height",
      from: "Starts at",
      rim: "Soft edge",
      hollow: "Wall, if hollow",
      deg: "Angle",
      n: "How many",
      r: "Radius",
      inner: "Hole inside",
      bend: "Bend radius",
      wire: "Wire radius",
      turns: "Turns",
      scale: "Scale",
    },
    LOOP = {
      circle: ["Middle x", "Middle y", "Radius"],
      box: ["Left", "Bottom", "Right", "Top"],
      slot: ["From x", "From y", "To x", "To y", "Radius"],
    },
    DOES = {
      push: "Pushed out",
      turn: "Turned round",
      pipe: "Pipe",
      coil: "Coil",
      skin: "Skin over ribs",
      ring: "Repeated in a ring",
      line: "Repeated in a line",
      mirror: "Mirrored",
      part: "Another part",
      file: "From a file",
    };
  function stepCard(p, s, bad) {
    const change = (o) =>
        set(p.id, {
          steps: p.steps.map((x) => (x.id === s.id ? { ...x, ...o } : x)),
        }),
      d = el("details", {
        className: `step${bad ? " bad" : ""}`,
        open: step === s.id,
      }),
      rows = [];
    d.append(
      el(
        "summary",
        {},
        `${DOES[s.do]}${s.how === "cut" ? ", cut away" : s.how === "keep" ? ", keep what both have" : ""}`,
        el("small", { textContent: s.id })
      )
    );
    d.ontoggle = () => {
      if (d.open && step !== s.id)
        (step = s.id),
          d.parentNode
            ?.querySelectorAll("details")
            .forEach((o) => o !== d && (o.open = false));
    };
    if (bad) d.append(el("small", { className: "why", textContent: bad.says }));
    for (const k of [
      "h",
      "from",
      "hollow",
      "rim",
      "deg",
      "n",
      "r",
      "inner",
      "bend",
      "wire",
      "turns",
      "scale",
    ]) {
      const wants =
        {
          push: ["h", "from", "hollow", "rim"],
          turn: ["deg"],
          ring: ["n", "deg"],
          line: ["n"],
          pipe: ["r", "inner", "bend"],
          coil: ["r", "h", "wire", "turns"],
          file: ["scale"],
          skin: ["hollow"],
        }[s.do] ?? [];
      if (wants.includes(k))
        rows.push(
          box(
            WORDS[k],
            s[k] ?? { deg: 360, scale: 1 }[k] ?? 0,
            (v) => change({ [k]: v }),
            k === "deg" ? "°" : ["n", "turns", "scale"].includes(k) ? "" : "mm",
            p.names
          )
        );
    }
    if (s.by)
      ["x", "y", "z"].forEach((n, i) =>
        rows.push(
          box(
            `Each further ${n}`,
            s.by[i],
            (v) => change({ by: s.by.map((b, j) => (j === i ? v : b)) }),
            "mm",
            p.names
          )
        )
      );
    (s.draw ?? []).forEach((l, i) => {
      const put = (o) =>
          change({
            draw: s.draw.map((x, j) => (j === i ? { ...x, ...o } : x)),
          }),
        kind = Object.keys(LOOP).find((k) => l[k]);
      if (s.draw.length > 1 || kind || l.gear)
        rows.push(
          el("h3", {
            textContent: kind
              ? { circle: "Circle", box: "Rectangle", slot: "Long hole" }[kind]
              : l.gear
                ? "Gear"
                : `Outline of ${(l.pts ?? l.curve).length} corners`,
          })
        );
      if (kind)
        l[kind].forEach((v, k) =>
          rows.push(
            box(
              LOOP[kind][k],
              v,
              (n) => put({ [kind]: l[kind].map((x, j) => (j === k ? n : x)) }),
              "mm",
              p.names
            )
          )
        );
      if (kind === "box")
        rows.push(
          box("Round corners", l.r ?? 0, (r) => put({ r }), "mm", p.names)
        );
      if (l.gear)
        for (const [k, n, u] of [
          ["z", "Teeth", ""],
          ["m", "Tooth size", "mm"],
        ])
          rows.push(
            box(
              n,
              l.gear[k],
              (v) => put({ gear: { ...l.gear, [k]: v } }),
              u,
              p.names
            )
          );
    });
    const i = p.steps.indexOf(s),
      swap = (j) => {
        const a = [...p.steps];
        [a[i], a[j]] = [a[j], a[i]];
        set(p.id, { steps: a });
      };
    rows.push(
      el(
        "div",
        { className: "row" },
        s.do === "push" ||
          s.do === "turn" ||
          s.do === "part" ||
          s.do === "pipe" ||
          s.do === "coil" ||
          s.do === "file"
          ? btn(
              s.how === "cut" ? "Add instead" : "Cut instead",
              () => change({ how: s.how === "cut" ? "add" : "cut" }),
              { disabled: !i }
            )
          : null,
        btn(s.off ? "Use" : "Leave out", () => change({ off: !s.off })),
        btn("Up", () => swap(i - 1), { disabled: !i }),
        btn("Down", () => swap(i + 1), { disabled: i === p.steps.length - 1 }),
        btn(
          "Delete",
          () => set(p.id, { steps: p.steps.filter((x) => x !== s) }),
          { disabled: p.steps.length < 2 }
        )
      )
    );
    d.append(...rows);
    return d;
  }
  const weight = (kg) =>
    kg < 1 ? `${+(kg * 1000).toPrecision(4)} g` : `${+kg.toPrecision(4)} kg`;
  const PAINT = [
    ["No paint", null],
    ["Red", [0.76, 0.16, 0.13]],
    ["Orange", [0.9, 0.45, 0.1]],
    ["Yellow", [0.93, 0.74, 0.15]],
    ["Green", [0.2, 0.5, 0.27]],
    ["Blue", [0.13, 0.33, 0.62]],
    ["White", [0.9, 0.9, 0.87]],
    ["Black", [0.09, 0.095, 0.11]],
  ];
  function partTab(P) {
    if (sel.length > 1) return pairTab(P);
    const p = last();
    if (!p) {
      const m = doc.parts.reduce((s, q) => s + Machine.solid(q).mass, 0);
      P.append(
        el("p", {
          textContent:
            doc.says ??
            "Take a part from the shelf, type one, draw one, or drop a CAD file here. Drag parts together: pins jump into holes, flat faces lie flush, gears mesh.",
        }),
        ...(doc.parts.length
          ? [
              el("small", {
                textContent: `${doc.parts.length} parts, ${weight(m)}`,
              }),
              el("h3", { textContent: "Parts" }),
              ...doc.parts.map((q) =>
                btn(q.name, () => choose(q.id), { style: "margin:2px" })
              ),
            ]
          : [])
      );
      return;
    }
    const S = Machine.solid(p),
      name = el("input", {
        value: p.name,
        style: "width:100%;font-weight:600",
      });
    name.onchange = () => set(p.id, { name: name.value.trim() || p.name });
    const stuff = el(
      "select",
      {},
      ...Object.keys(Machine.STUFF).map((k) =>
        el("option", {
          value: k,
          textContent: k[0].toUpperCase() + k.slice(1),
          selected: k === p.stuff,
        })
      )
    );
    stuff.onchange = () => set(p.id, { stuff: stuff.value });
    // paint over it, or none
    const paints = el(
      "div",
      { className: "row paints" },
      el("span", { textContent: "Paint" }),
      ...PAINT.map(([name, c]) =>
        btn("", () => set(p.id, { colour: c ?? undefined }), {
          title: name,
          ariaLabel: name,
          className:
            String(c ?? "") === String(p.colour ?? "") ? "paint on" : "paint",
          style: c
            ? `background:rgb(${c.map((v) => round(v * 255))})`
            : "background:linear-gradient(135deg,transparent 46%,#c8372d 46% 54%,transparent 54%)",
        })
      )
    );
    const fix = el("input", { type: "checkbox", checked: !!p.fixed });
    fix.onchange = () => set(p.id, { fixed: fix.checked });
    P.append(
      name,
      el(
        "div",
        { className: "row" },
        el("span", { textContent: weight(S.mass) }),
        stuff
      ),
      paints,
      el("label", {}, fix, "Held still")
    );
    const ties = doc.joints.filter(
      (j) => (j.a === p.id || j.b === p.id) && part(j.a) && part(j.b)
    );
    if (ties.length)
      P.append(
        el("h3", { textContent: "Joined to" }),
        ...ties.map((j) => {
          const name = part(j.a === p.id ? j.b : j.a).name;
          return el(
            "div",
            { className: "row" },
            el("span", { textContent: name }),
            kindOf(j)
          );
        })
      );
    const names = Object.entries(p.names ?? {});
    if (names.length) {
      P.append(el("h3", { textContent: "Sizes" }));
      const words =
        Object.values(Ready.L).find((l) => l[1] === p.name)?.[5] ?? {};
      for (const [k, v] of names) {
        const w = (words[k] ?? "").split(" ")[0];
        P.append(
          box(
            w ? w[0].toUpperCase() + w.slice(1) : (SIZES[k] ?? k),
            v,
            (n) => set(p.id, { names: { ...p.names, [k]: n } }),
            ["Z", "N"].includes(k) ? "" : "mm",
            { ...p.names, [k]: 0 }
          )
        );
      }
    }
    if (face) {
      const f = S.faces.find((x) => x.name === face);
      if (f) {
        P.append(
          el("h3", {
            textContent:
              {
                flat: "Flat face",
                round: `Round face, radius ${+f.r?.toFixed(3)} mm`,
                gear: `Teeth: ${f.z}`,
                cone: "Cone",
                ball: "Ball",
              }[f.kind] ?? "Free-form face",
          })
        );
        if (f.kind === "flat")
          P.append(
            el(
              "div",
              { className: "row" },
              btn("Draw on this face", () => startSketch({ face }, p.id), {
                className: "main",
              })
            )
          );
      }
    }
    P.append(
      el("h3", { textContent: "Steps" }),
      ...p.steps.map((s) =>
        stepCard(
          p,
          s,
          S.bad.find((b) => b.id === s.id)
        )
      )
    );
    const more = (o) => {
      const id = newId(p.steps, o.do);
      step = id;
      set(p.id, { steps: [...p.steps, { id, ...o }] });
    };
    P.append(
      el(
        "div",
        { className: "row" },
        btn("Repeat in a ring", () => more({ do: "ring", n: 6 })),
        btn("In a line", () => more({ do: "line", n: 3, by: [20, 0, 0] })),
        btn("Mirror", () => more({ do: "mirror", at: "side" }))
      ),
      el("h3", { textContent: "Place" }),
      el(
        "div",
        { className: "row three" },
        ...[12, 13, 14].map((k, i) => {
          const b = el("input", { value: say(p.m[k]) });
          b.setAttribute("aria-label", "xyz"[i]);
          b.onchange = () =>
            Number.isFinite(+b.value) &&
            (moved(
              joined(p.id),
              Mat.move(
                ...[0, 1, 2].map((j) => (j === i ? +b.value - p.m[k] : 0))
              )
            ),
            rejoin(joined(p.id), true));
          return b;
        }),
        el("i", { textContent: "mm" })
      ),
      el(
        "div",
        { className: "row" },
        ...AX.map(([n], i) =>
          btn(
            `Turn ${"xyz"[i]}`,
            (e) => {
              const c = [0, 1, 2].map((k) => (S.box[k] + S.box[k + 3]) / 2);
              moved(
                joined(p.id),
                Mat.turn(n, ((e.shiftKey ? 15 : 90) * PI) / 180, Mat.at(p.m, c))
              );
              rejoin(joined(p.id), true);
            },
            { title: "A quarter turn; with Shift 15°" }
          )
        )
      ),
      el(
        "div",
        { className: "row" },
        btn("Copy it", copy, { title: "Ctrl+D" }),
        btn("Drill for this pin", () => drill(p), {
          disabled: !S.faces.some((f) => f.kind === "round" && f.out),
          title: "Cuts its hole in all it passes through, and joins them",
        }),
        btn("To my shelf", () => shelve(p)),
        btn("Delete", remove, { title: "Delete" })
      )
    );
  }
  const SAY = { flat: "flat face", round: "round face", gear: "teeth", cone: "cone", ball: "ball" }; // prettier-ignore
  /** the last two parts chosen, and the faces of them that go together */
  function pair() {
    const [p, q] = [part(sel.at(-2)), last()],
      l = p && q ? Machine.pairOf(p, touched.get(p.id), q, touched.get(q.id)) : null; // prettier-ignore
    const at = q && touchedAt.get(q.id);
    if (l?.[1].wide && at) {
      l[0].beside = true;
      l[1].c = at.map(Math.round);
      l[1].c = add(l[1].c, l[1].n, dot(sub(l[1].o, l[1].c), l[1].n));
    }
    return [
      { p, f: l?.[0] },
      { p: q, f: l?.[1] },
    ];
  }
  /** the part chosen first goes to the other, face to face */
  function together() {
    let [a, b] = pair();
    if (!a.p) return toast("Choose a part, then with Shift the face of another that it goes to."); // prettier-ignore
    const fixed = (p) => whole(p.id).some((id) => part(id).fixed);
    if ((fixed(a.p) && !fixed(b.p)) || (a.p.fixed && !b.p.fixed))
      [a, b] = [b, a];
    if (joined(a.p.id).includes(b.p.id))
      return toast("These two are fixed to each other already.");
    const m = a.f && b.f && Machine.meet(a.f, b.f);
    if (!m)
      return toast(
        "These faces cannot meet. Choose two round faces, two flat ones, or the teeth of two gears."
      );
    const ids = joined(a.p.id),
      held = doc.joints.some(
        (j) => j.kind !== "weld" && ids.includes(j.a) !== ids.includes(j.b)
      );
    if (
      doc.joints.some(
        (j) =>
          j.kind === "gears" &&
          [j.a, j.b].includes(a.p.id) &&
          [j.a, j.b].includes(b.p.id)
      )
    ) {
      // they stand right already: only the teeth are put between the teeth
      moved(ids, Mat.turn(a.f.n, Machine.phase(a.f, b.f), a.f.o));
      toast("Their teeth are in mesh.");
      return draw();
    }
    if (!held) {
      moved(ids, m);
      sel = [a.p.id]; // what comes next is to put it right along its axis
      return rejoin(ids);
    }
    // it hangs on something already: all of that gives way together
    const go = Machine.settle(doc, a.p.id, a.f, b.p.id, b.f);
    if (!go) {
      // what only lies on something was fixed to it by itself: it is picked up from there
      const its = (p) => doc.joints.filter((j) => [j.a, j.b].includes(p.id)),
        lies = (p) => !p.fixed && its(p).every((j) => j.kind === "weld");
      for (const [x, y] of [[a, b], [b, a]]) // prettier-ignore
        if (lies(x.p) && its(x.p).length) {
          moved([x.p.id], Machine.meet(x.f, y.f));
          sel = [x.p.id];
          return rejoin([x.p.id]);
        }
      const mine = its(a.p);
      const holds = mine
        .filter((j) => j.kind !== "weld")
        .map((j) => `${part(j.a === a.p.id ? j.b : j.a).name} (${Machine.JOINTS[j.kind].toLowerCase()})`); // prettier-ignore
      return toast(
        `They cannot reach each other: ${a.p.name} is held by ${holds.join(", ") || "what it is fixed to"}.`
      );
    }
    const to = (id) => go.get(id) ?? Mat.id();
    commit({
      ...doc,
      parts: doc.parts.map((p) =>
        go.has(p.id) ? { ...p, m: Mat.mul(go.get(p.id), p.m) } : p
      ),
      joints: doc.joints.map((j) => ({
        ...j,
        ...(j.o && { o: Mat.at(to(j.a), j.o) }),
        ...(j.ob && { ob: Mat.at(to(j.b), j.ob) }),
        ...(j.n && { n: Mat.to(to(j.a), j.n) }),
        ...(j.t && { t: Mat.to(to(j.a), j.t) }),
      })),
    });
    // where gears touch lies between their middles, whichever way they have turned
    doc = {
      ...doc,
      joints: doc.joints.map((j) =>
        j.kind === "gears" ? { ...j, ...Machine.touching(j, doc.parts) } : j
      ),
    };
    sel = [a.p.id];
    const j = Machine.joints(part(a.p.id), [part(b.p.id)], doc.joints)[0];
    if (!j) return;
    doc = {
      ...doc,
      joints: [...doc.joints, { ...j, id: newId(doc.joints, "j") }],
    };
    meet(j);
    toast(`${Machine.JOINTS[j.kind]}: ${a.p.name} and ${b.p.name}`);
    draw();
  }
  let joiner = null; // joins the two chosen parts, as pairTab says
  const joinAs = (kind) => {
    if (sel.length < 2) return toast("Choose two parts first: click one, then the other with Shift."); // prettier-ignore
    pairTab(el("div"));
    joiner(kind);
  };
  /** the chosen parts are made of it */
  function paintWith(stuff) {
    if (!sel.length) return toast(`Choose a part first; then click ${stuff} to make it of that.`); // prettier-ignore
    const s = new Set(sel);
    commit({ ...doc, parts: doc.parts.map((p) => (s.has(p.id) ? { ...p, stuff, colour: undefined } : p)) }); // prettier-ignore
    const p = last();
    window.LabSound?.heard?.(p);
    toast(`${sel.length > 1 ? `${sel.length} parts are` : `${p.name} is`} of ${stuff} now: ${weight(sel.reduce((m, id) => m + Machine.solid(part(id)).mass, 0))}.`); // prettier-ignore
  }
  function pairTab(P) {
    const [a, b] = [part(sel.at(-2)), last()],
      two = pair();
    P.append(
      el("p", {
        textContent:
          sel.length > 2 ? `${sel.length} parts` : `${a.name} and ${b.name}`,
      })
    );
    const join = (kind) => {
      const have = doc.joints.filter(
        (j) =>
          !((j.a === a.id && j.b === b.id) || (j.a === b.id && j.b === a.id))
      );
      let j = Machine.joints(b, [a])[0];
      const f = Machine.faces(b).find((x) => x.name === touched.get(b.id)),
        at = f?.kind === "flat" ? { ...f, c: Machine.middle(b, f) } : f;
      if (kind === "ball" && at)
        // it turns every way about the middle of the face that was chosen
        // or, for a pin, about the end of it that is nearer to the other part
        j = {
          o:
            at.kind === "flat"
              ? at.c
              : at.kind === "round" && at.out
                ? nearer(a, at)
                : add(at.o, at.n, (at.h ?? 0) / 2),
          n: at.n ?? [0, 0, 1],
        };
      else if (!j || (kind !== "weld" && j.kind === "weld")) {
        const f = Machine.faces(b)
          .filter((x) => x.kind === "round")
          .sort(
            (x, y) => (Machine.box(a) && !insideBox(a, x)) - !insideBox(a, y)
          )[0];
        if (!f && kind !== "weld" && kind !== "ball")
          return toast("There is no round face to join them by.");
        j = f
          ? { o: add(f.o, f.n, f.h / 2), n: f.n }
          : { o: Mat.at(b.m, Machine.solid(b).c), n: [0, 0, 1] };
      }
      commit({
        ...doc,
        joints: [
          ...have,
          { ...j, kind, a: a.id, b: b.id, id: newId(doc.joints, "j") },
        ],
      });
      toast(`${Machine.JOINTS[kind]}: ${a.name} and ${b.name}`);
    };
    joiner = join;
    const nearer = (q, f) => {
      const { skin } = Machine.solid(q),
        far = (x) => {
          const v = Mat.at(Mat.back(q.m), x);
          return min(
            ...skin.map((s) => {
              const d = dot(s.w, v) - s.w[3],
                y = add(v, s.w, -d),
                over = [0, 1, 2].every(
                  (k) =>
                    y[k] > min(...s.p.map((c) => c[k])) - 0.01 &&
                    y[k] < max(...s.p.map((c) => c[k])) + 0.01
                );
              return over
                ? abs(d)
                : min(...s.p.map((c) => hypot(...sub(c, v))));
            })
          );
        };
      return [f.o, add(f.o, f.n, f.h)].sort((x, y) => far(x) - far(y))[0];
    };
    const insideBox = (q, f) => {
      const c = Machine.box(q),
        v = add(f.o, f.n, f.h / 2);
      return [0, 1, 2].every((k) => v[k] > c[k] - 0.1 && v[k] < c[k + 3] + 0.1);
    };
    const into = (how) => {
      const steps = [
          ...b.steps,
          {
            id: newId(b.steps, "part"),
            do: "part",
            how,
            m: Mat.mul(Mat.back(b.m), a.m),
            steps: a.steps.map((s) => Shape.numbers(s, a.names)),
          },
        ],
        rest = how === "add" ? doc.parts.filter((q) => q !== a) : doc.parts;
      commit({
        ...doc,
        parts: rest.map((q) => (q === b ? { ...b, steps } : q)),
        joints:
          how === "add"
            ? doc.joints.filter((j) => j.a !== a.id && j.b !== a.id)
            : doc.joints,
      });
    };
    if (two[0].f && two[1].f)
      P.append(
        btn("Bring them together", together, {
          className: "main",
          title: "J",
        }),
        el("small", {
          textContent: ` J: the ${SAY[two[0].f.kind] ?? "face"} of the first goes to the ${SAY[two[1].f.kind] ?? "face"} of the second`,
        })
      );
    P.append(
      el("h3", { textContent: "Join them" }),
      el(
        "div",
        { className: "row" },
        ...["weld", "hinge", "slide", "both", "ball"].map((k) =>
          btn(Machine.JOINTS[k], () => join(k))
        ),
        btn("Belt", () => {
          const j = Machine.belt(a, b);
          if (!j)
            return toast(
              "A belt needs two round rims side by side, in one plane."
            );
          commit({
            ...doc,
            joints: [...doc.joints, { ...j, id: newId(doc.joints, "j") }],
          });
          toast(`Belt: ${a.name} and ${b.name}`);
        })
      ),
      el("h3", { textContent: "Shape" }),
      el(
        "div",
        { className: "row" },
        btn(`Cut ${a.name.toLowerCase()} out of ${b.name.toLowerCase()}`, () =>
          into("cut")
        ),
        btn("Make them one part", () => into("add"))
      ),
      el("div", { className: "row" }, btn("Delete", remove))
    );
  }
  /** a list to choose from how a joint lets its two parts move */
  function kindOf(j) {
    const s = el(
      "select",
      {},
      ...Object.entries(Machine.JOINTS)
        .filter(([k]) => (k !== "gears" && k !== "belt") || k === j.kind)
        .map(([k, n]) =>
          el("option", { value: k, textContent: n, selected: k === j.kind })
        )
    );
    s.onchange = () =>
      commit({
        ...doc,
        joints: doc.joints.map((x) =>
          x.id === j.id ? { ...x, kind: s.value } : x
        ),
      });
    return s;
  }
  function jointsTab(P) {
    P.append(
      el(
        "div",
        { className: "row" },
        btn("Find the joints", findJoints, {
          className: "main",
          title:
            "Every pin in a hole turns, teeth that meet roll, flat faces that touch are fixed",
        })
      ),
      ...(doc.joints.length
        ? []
        : [
            el("p", {
              textContent:
                "Nothing is joined yet. Joints are made when parts are dragged together, or choose two parts with Shift.",
            }),
          ])
    );
    // those of what is chosen stand first
    const mine = doc.joints.filter(
        (j) => sel.includes(j.a) || sel.includes(j.b)
      ),
      others = doc.joints.filter((j) => !mine.includes(j));
    for (const j of [...mine, ...others]) {
      if (mine.length && j === mine[0])
        P.append(el("h3", { textContent: "Of the chosen parts" }));
      if (mine.length && j === others[0])
        P.append(el("h3", { textContent: "The others" }));
      const d = el("details", { className: "step", open: jointOpen === j.id }),
        change = (o) =>
          commit({
            ...doc,
            joints: doc.joints.map((x) => (x.id === j.id ? { ...x, ...o } : x)),
          }),
        kind = kindOf(j);
      d.append(
        el(
          "summary",
          {},
          `${part(j.a)?.name ?? "Ground"} – ${part(j.b)?.name ?? "Ground"}`,
          el("small", {
            textContent: j.motor
              ? "Motor"
              : j.gas
                ? "Burning gas"
                : Machine.JOINTS[j.kind],
          })
        )
      );
      d.ontoggle = () =>
        d.open &&
        jointOpen !== j.id &&
        ((jointOpen = j.id),
        P.querySelectorAll("details").forEach(
          (o) => o !== d && (o.open = false)
        ));
      d.append(
        el(
          "div",
          { className: "row" },
          el("span", { textContent: "Kind" }),
          kind
        )
      );
      const turns = j.kind === "hinge" || j.kind === "both",
        slides = j.kind === "slide" || j.kind === "both";
      if (turns)
        d.append(
          box(
            "Motor torque",
            j.motor?.torque ?? 0,
            (torque) =>
              change({
                motor: torque ? { rpm: 120, ...j.motor, torque } : undefined,
              }),
            "N·m"
          ),
          ...(j.motor
            ? [
                box(
                  "Top speed",
                  j.motor.rpm,
                  (rpm) => change({ motor: { ...j.motor, rpm } }),
                  "rpm"
                ),
                el(
                  "div",
                  { className: "row" },
                  btn("Turn the other way", () =>
                    change({
                      motor: { ...j.motor, sign: -(j.motor.sign ?? 1) },
                    })
                  )
                ),
              ]
            : [])
        );
      if (turns)
        d.append(
          box(
            "Turns at the start",
            ((doc.start?.[j.id] ?? 0) * 30) / PI,
            (rpm) =>
              commit({
                ...doc,
                start: { ...doc.start, [j.id]: (rpm * PI) / 30 },
              }),
            "rpm"
          ),
          box(
            "Air holds back",
            j.fan ?? 0,
            (fan) => change({ fan: fan || undefined }),
            "N·m·s²"
          )
        );
      if (slides && !j.gas) {
        const gas = burning(j);
        if (gas)
          d.append(
            el(
              "div",
              { className: "row" },
              btn("Burn petrol over it", () => change({ gas }), {
                title: `Four strokes over a piston ${gas.bore} mm across`,
              })
            )
          );
      }
      if (turns || slides) {
        d.append(
          box(
            "Friction",
            j.rub ?? 0,
            (rub) => change({ rub }),
            slides ? "N" : "N·m"
          ),
          box(
            "Spring",
            j.spring?.k ?? 0,
            (k) =>
              change({
                spring: k ? { c: 0, rest: 0, ...j.spring, k } : undefined,
              }),
            slides ? "N/m" : "N·m/rad"
          ),
          ...(j.spring
            ? [
                box(
                  "Damping",
                  j.spring.c,
                  (c) => change({ spring: { ...j.spring, c } }),
                  ""
                ),
                box(
                  "At rest at",
                  j.spring.rest,
                  (rest) => change({ spring: { ...j.spring, rest } }),
                  slides ? "mm" : "°"
                ),
              ]
            : [])
        );
      }
      if (j.gas)
        d.append(
          box("Bore", j.gas.bore, (bore) =>
            change({ gas: { ...j.gas, bore } })
          ),
          box(
            "Compression",
            j.gas.squeeze,
            (squeeze) => change({ gas: { ...j.gas, squeeze } }),
            ""
          )
        );
      d.append(
        el(
          "div",
          { className: "row" },
          btn("Take apart", () =>
            commit({ ...doc, joints: doc.joints.filter((x) => x.id !== j.id) })
          )
        )
      );
      P.append(d);
    }
  }
  /** a piston in its bore that drives a crank by a rod: what petrol over it needs to know, or null */
  function burning(j) {
    const lump = (id) => new Set(whole(id)),
      from = lump(j.b),
      to = lump(j.a),
      turning = doc.joints.filter((h) => h.kind === "hinge" && h.b != null);
    let edge = [{ at: from, way: [] }];
    // from the piston from hinge to hinge, back to what holds the bore: the last hinge is the crank's
    for (let n = 0; n < 4; n++) {
      const more = [];
      for (const { at, way } of edge)
        for (const h of turning) {
          if (way.includes(h)) continue;
          const other = at.has(h.a) ? h.b : at.has(h.b) ? h.a : null;
          if (other == null) continue;
          const l = lump(other);
          if (l.has(to.values().next().value) && way.length > 1)
            return crank(h.id);
          more.push({ at: l, way: [...way, h] });
        }
      edge = more;
    }
    return null;
    function crank(id) {
      const f = [...from]
        .flatMap((p) => Machine.faces(part(p)))
        .filter(
          (g) => g.kind === "round" && g.out && abs(dot(g.n, unit(j.n))) > 0.999
        )
        .sort((a, b) => b.r - a.r)[0];
      return f && { bore: +(2 * round(f.r)).toFixed(1), squeeze: 9, crank: id };
    }
  }
  function findJoints() {
    const made = [];
    doc.parts.forEach((p, i) =>
      made.push(...Machine.joints(p, doc.parts.slice(0, i), doc.joints))
    );
    commit({
      ...doc,
      joints: [
        ...doc.joints,
        ...made.map((j, i) => ({ ...j, id: `f${doc.joints.length + i}` })),
      ],
    });
    toast(
      made.length ? `${made.length} joints found` : "No faces fit each other."
    );
  }
  function drill(p) {
    const r = Machine.drill(p, doc.parts);
    if (!r.parts.length) return toast("It does not pass through anything.");
    const at = new Map(r.parts.map(([q, s]) => [q.id, s])),
      hit = (j) =>
        (j.a === p.id && at.has(j.b)) || (j.b === p.id && at.has(j.a));
    commit({
      ...doc,
      parts: doc.parts.map((q) =>
        at.has(q.id) ? { ...q, steps: [...q.steps, at.get(q.id)] } : q
      ),
      joints: [
        ...doc.joints.filter((j) => !hit(j)),
        ...r.joints.map((j, i) => ({ ...j, id: `d${doc.joints.length + i}` })),
      ],
    });
    toast(
      `${r.parts.length === 1 ? "One hole" : `${r.parts.length} holes`}. It is fixed in ${r.parts[0][0].name.toLowerCase()}${r.parts.length > 1 ? " and turns in the rest" : ""}.`
    );
  }
  const eqBox = (tex) => {
    const d = el("div", { className: "eq" });
    if (window.katex)
      katex.render(tex, d, { displayMode: true, throwOnError: false });
    else d.textContent = tex;
    return d;
  };
  function graph(read, S, name, turns = 1) {
    const c = el("canvas", { width: 576, height: 260 }),
      g = c.getContext("2d"),
      lift = read[0][1] - Equations.at(S, 0), // V counts from where it stands now
      v = read.map(([, y]) => y),
      [lo, hi] = [min(0, ...v), max(...v) || 1],
      end = 2 * PI * turns,
      X = (t) => 50 + (t / end) * 510,
      Y = (y) => 225 - ((y - lo) / (hi - lo || 1)) * 190,
      ink = getComputedStyle(document.body).color;
    g.font = "20px system-ui";
    g.fillStyle = g.strokeStyle = ink;
    g.globalAlpha = 0.35;
    for (const t of [0, end / 2, end]) g.fillRect(X(t), 30, 1, 200);
    g.fillRect(50, Y(0), 510, 1);
    g.globalAlpha = 1;
    ["0", `${turns > 1 ? turns : ""}π`, `${2 * turns}π`].forEach((s, i) =>
      g.fillText(s, X((i * end) / 2) - 8, 252)
    );
    g.fillText(name, 56, 22);
    g.strokeStyle = "#58a6c8";
    g.lineWidth = 5;
    g.beginPath();
    for (let i = 0; i <= 510; i++) {
      const t = (end * i) / 510,
        y = Y(Equations.at(S, t) + lift);
      i ? g.lineTo(X(t), y) : g.moveTo(X(t), y);
    }
    g.stroke();
    return c;
  }
  let eqs = null;
  function equationsTab(P) {
    if (!doc.parts.length)
      return P.append(el("p", { textContent: "Build something first." }));
    if (eqs?.doc !== doc) {
      try {
        eqs = { doc, ...Equations.of(doc) };
      } catch (e) {
        return P.append(el("p", { textContent: e.message }));
      }
    }
    P.append(
      el("table", {
        innerHTML: `<tr><td>Bodies that move</td><td>${eqs.bodies}</td></tr><tr><td>Coordinates</td><td>${eqs.coords}</td></tr><tr><td>Loops and gears that tie them</td><td>${eqs.loops}</td></tr><tr><td><b>Ways it can move</b></td><td><b>${eqs.ways}</b></td></tr>`,
      })
    );
    if (eqs.one) {
      const { one } = eqs;
      P.append(
        el("p", {
          textContent: `One angle θ, of “${part(one.joint.b)?.name}”, says where everything is:`,
        }),
        eqBox(
          "I\\left(\\theta\\right)\\ddot{\\theta}+\\frac{1}{2}I'\\left(\\theta\\right)\\dot{\\theta}^{2}+V'\\left(\\theta\\right)=\\tau"
        ),
        eqBox(one.latex.I),
        graph(
          one.read.map((r) => [r.th, r.I]),
          one.I,
          "I(θ), kg·m²",
          one.turns
        ),
        eqBox(one.latex.V),
        graph(
          one.read.map((r) => [r.th, r.V - one.read[0].V]),
          one.V,
          "V(θ), J",
          one.turns
        ),
        el("small", {
          textContent: `${one.turns > 1 ? `The gears bring it back to the same after ${one.turns} turns. ` : ""}θ is counted from where it stands now. The series follows I(θ) to ${(one.off * 100).toPrecision(1)} %.`,
        }),
        el(
          "div",
          { className: "row" },
          btn("Copy for Desmos", async () => {
            await navigator.clipboard.writeText(one.desmos.join("\n"));
            toast(
              "Copied: paste it into Desmos. A₀(t, w, T) is the angular acceleration."
            );
          })
        )
      );
    } else
      P.append(
        eqBox(
          "\\mathbf{M}\\left(q\\right)\\dot{u}=\\mathbf{Q}\\left(q,u\\right)+\\mathbf{J}^{\\mathsf{T}}\\lambda"
        ),
        eqBox("\\mathbf{J}\\left(q\\right)u=0"),
        el("small", {
          textContent:
            (eqs.never
              ? "Its gears do not bring it back to the same within 24 turns, so no short equation holds for good. "
              : "") +
            "M: how heavy each way of moving is. Q: weight, motors, springs and what turning adds. λ: the forces in the loops. For a machine with one way to move, its own equation is written out here.",
        })
      );
  }
  function recipeTab(P) {
    const t = el("textarea", {
      value: Machine.write(doc, false),
      spellcheck: false,
    });
    P.append(
      el("p", {
        textContent:
          "The whole machine as text. An assistant can write one too: copy, ask for a change, and paste the answer back.",
      }),
      t,
      el(
        "div",
        { className: "row" },
        btn(
          "Copy",
          async () => (
            await navigator.clipboard.writeText(`${GUIDE}\n\n${t.value}`),
            toast("Copied, with a short guide on top.")
          )
        ),
        btn(
          "Use this text",
          () => {
            try {
              load(Machine.read(t.value));
            } catch (e) {
              toast(e.message);
            }
          },
          { className: "main" }
        )
      )
    );
  }
  const GUIDE = `This is a recipe for a 3D machine: JSON with parts and joints. Lengths are mm, x right, y back, z up.
A part: {id, name, stuff, at:[x,y,z], turn:["x",90], fixed, names:{R:20}, steps:[...]} or {id, ready:"gear", names:{Z:40,M:2,T:8,B:10}, at}.
Ready parts: ${Ready.NAMES.map((n) => n.id).join(", ")}. Materials: ${Object.keys(Machine.STUFF).join(", ")}.
A step: {id, do:"push", at:"top"|"front"|"side"|{face:"s1/end"}|{o:[..],z:[..],x:[..]}, draw:[outlines], h, how:"add"|"cut"|"keep", rim, hollow}.
Outlines: {circle:[x,y,r]}, {box:[x0,y0,x1,y1],r}, {pts:[[x,y,r],...]}, {slot:[x0,y0,x1,y1,r]}, {gear:{z,m}}. One inside another is a hole.
Other steps: {do:"turn",draw} round the plane's y axis; {do:"pipe",path,r}; {do:"coil",r,h,wire,turns}; {do:"ring",n}; {do:"line",n,by:[x,y,z]}; {do:"mirror",at}. Numbers may be sums of names: "R/2+3".
A joint: {kind:"weld"|"hinge"|"slide"|"both"|"ball"|"gears", a, b, o:[point], n:[axis], motor:{torque,rpm}, spring:{k,c,rest}, rub}. Gears find their own point. Every loop is closed exactly, so points must fit.`;
  function head() {
    $("title").textContent = doc.name;
    $("run").textContent = playing ? "Pause" : W ? "Go on" : "Run";
    let r = $("reset");
    if (W && !r) $("run").after(btn("Back to start", stop, { id: "reset" }));
    else if (!W) r?.remove();
    $("undo").disabled = !past.length;
    $("redo").disabled = !next.length;
    $("floor").checked = doc.floor !== null;
    if (document.activeElement !== $("g")) $("g").value = doc.g ?? 9.81;
    $("gasbox").hidden = !doc.joints.some((j) => j.motor || j.gas);
  }
  function draw() {
    if (hold && !hold.click) return;
    head();
    $("tabs").replaceChildren(
      ...["Part", "Joints", "Equations", "Recipe"].map((t) =>
        btn(t, () => ((tab = t), draw()), { className: tab === t ? "on" : "" })
      )
    );
    const P = $("panel"),
      y = P.scrollTop;
    // taken away while it is typed in, a field tells its value and all is drawn from within: first that
    if (P.contains(document.activeElement)) document.activeElement.blur();
    P.replaceChildren();
    ({
      Part: partTab,
      Joints: jointsTab,
      Equations: equationsTab,
      Recipe: recipeTab,
    })[tab](P);
    P.scrollTop = y;
  }

  // ---------------------------------------------------------------- shelf, files, keys
  const mine = () => JSON.parse(localStorage.getItem("workshop-shelf") ?? "[]");
  function shelve(p) {
    try {
      localStorage.setItem(
        "workshop-shelf",
        JSON.stringify([
          ...mine(),
          { name: p.name, stuff: p.stuff, names: p.names, steps: p.steps },
        ])
      );
      toast(`${p.name} is on your shelf.`);
    } catch {
      toast("It is too large for the shelf. Save it as a file.");
    }
    shelf();
  }
  function shelf() {
    Shelf.mine(mine());
  }
  function copy() {
    const l = sel.map(part).filter(Boolean),
      made = [],
      ids = new Map(),
      all = [...doc.parts];
    for (const p of l) {
      const q = { ...p, id: newId(all, "p") };
      ids.set(p.id, q.id);
      all.push(q);
      made.push(q);
    }
    if (!made.length) return;
    // the whole group goes to one free place
    const b = made
        .map(Machine.box)
        .reduce((a, c) =>
          a.map((x, k) => (k < 3 ? min(x, c[k]) : max(x, c[k])))
        ),
      size = [0, 1, 2].map((k) => b[k + 3] - b[k]),
      ghost = {
        stuff: "steel",
        names: {},
        m: Mat.move(b[0], b[1], b[2]),
        steps: [
          {
            id: "s",
            do: "push",
            draw: [{ box: [0, 0, size[0], size[1]] }],
            h: size[2],
          },
        ],
      },
      g = Mat.mul(Machine.free(ghost, doc.parts), Mat.back(ghost.m)),
      js = doc.joints
        .filter((j) => ids.has(j.a) && ids.has(j.b))
        .map((j, i) => ({
          ...j,
          id: `c${doc.joints.length + i}`,
          a: ids.get(j.a),
          b: ids.get(j.b),
          ...(j.c && { c: ids.get(j.c) }),
          ...(j.o && { o: Mat.at(g, j.o) }),
          ...(j.ob && { ob: Mat.at(g, j.ob) }),
          ...(j.n && { n: Mat.to(g, j.n) }),
          ...(j.t && { t: Mat.to(g, j.t) }),
        }));
    commit({
      ...doc,
      parts: [...doc.parts, ...made.map((q) => ({ ...q, m: Mat.mul(g, q.m) }))],
      joints: [...doc.joints, ...js],
    });
    sel = made.map((q) => q.id);
    draw();
  }
  function remove() {
    const s = new Set(sel);
    commit({
      ...doc,
      parts: doc.parts.filter((p) => !s.has(p.id)),
      joints: doc.joints.filter((j) => !s.has(j.a) && !s.has(j.b)),
    });
  }
  function load(d) {
    if (W) stop();
    past.push(doc);
    next = [];
    doc = d;
    sel = [];
    face = step = null;
    $("gas").value = d.throttle ?? 1;
    $("speed").value = Math.log10(d.slow ?? 1);
    speed();
    draw();
    if (d.cam) aim = { ...d.cam };
    else frameAll();
  }
  async function openFiles(files) {
    for (const f of files) {
      try {
        if (/\.json$/i.test(f.name)) {
          load(Machine.read(await f.text()));
          continue;
        }
        const t = performance.now(),
          r = await Files.read(f.name, await f.arrayBuffer());
        if (!r.parts.length)
          throw new Error(r.notes[0] ?? "there is no solid in it");
        const all = [...doc.parts],
          made = r.parts.map((p) => {
            const q = {
              id: newId(all, "p"),
              name: p.name || "Part",
              stuff: "steel",
              names: {},
              ...(p.colour && { colour: p.colour }),
              m: Mat.id(),
              steps: [
                {
                  id: "file",
                  do: "file",
                  solid: { skin: p.skin, faces: p.faces },
                },
              ],
            };
            all.push(q);
            return q;
          });
        const b = made
            .map(Machine.box)
            .reduce((a, c) =>
              a.map((x, k) => (k < 3 ? min(x, c[k]) : max(x, c[k])))
            ),
          old = doc.parts.map(Machine.box).filter(Boolean),
          x = old.length
            ? max(...old.map((c) => c[3])) + 20 - b[0]
            : -(b[0] + b[3]) / 2,
          g = Mat.move(x, -(b[1] + b[4]) / 2, (doc.floor ?? 0) - b[2]);
        for (const q of made) q.m = g;
        commit({ ...doc, parts: [...doc.parts, ...made] });
        sel = made.length === 1 ? [made[0].id] : [];
        frameAll();
        const scale = (k) => () => {
            const ids = new Set(made.map((q) => q.id));
            commit({
              ...doc,
              parts: doc.parts.map((q) =>
                ids.has(q.id)
                  ? {
                      ...q,
                      steps: q.steps.map((s) =>
                        s.id === "file" ? { ...s, scale: k } : s
                      ),
                    }
                  : q
              ),
            });
            frameAll();
          },
          said = `${f.name}: ${made.length} part${made.length > 1 ? "s" : ""} in ${((performance.now() - t) / 1000).toFixed(1)} s. `;
        if (r.unitless)
          toast(
            `${said}It does not say its unit. Read as mm; is it`,
            ["cm", scale(10)],
            ["m", scale(1000)],
            ["inches", scale(25.4)]
          );
        else if (r.notes.length) toast(said + r.notes[0]);
        else if (made.length > 1) toast(said, ["Find the joints", findJoints]);
        else toast(said);
        draw();
      } catch (e) {
        toast(`${f.name}: ${e.message}`);
      }
    }
  }
  const give = (name, data) => {
    const a = el("a", {
      download: name,
      href: URL.createObjectURL(new Blob([data])),
    });
    a.click();
    setTimeout(() => URL.revokeObjectURL(a.href), 1e4);
  };
  const speed = () => {
    const k = playing && Page.pace < 0.95 ? Page.pace : 1;
    $("speedis").textContent =
      `${+(10 ** +$("speed").value * k).toPrecision(2)}×`;
    $("speedis").title = k < 1 ? "As fast as this computer works it out" : "";
  };
  $("speed").oninput = speed;
  $("gas").oninput = () => W && (W.throttle.u = +$("gas").value);
  $("gas").value = 1;
  $("run").onclick = () => (playing ? ((playing = false), head()) : start());
  $("undo").onclick = back;
  $("redo").onclick = forth;
  $("new").onclick = () => load(empty());
  $("open").onclick = () => $("file").click();
  $("file").onchange = (e) => (
    openFiles([...e.target.files]), (e.target.value = "")
  );
  $("save").onclick = () => {
    const l = (sel.length ? sel.map(part) : doc.parts).filter(Boolean);
    toast(
      "Save",
      ["the machine", () => give(`${doc.name}.json`, Machine.write(doc))],
      [
        sel.length ? "chosen parts as STL" : "all parts as STL",
        () =>
          give(
            `${sel.length ? last().name : doc.name}.stl`,
            Files.write(l.map((p) => ({ skin: Machine.solid(p).skin, m: p.m })))
          ),
      ]
    );
  };
  $("floor").onchange = (e) =>
    commit({ ...doc, floor: e.target.checked ? 0 : null });
  $("g").onchange = (e) => commit({ ...doc, g: Math.max(0, +e.target.value || 0) }); // prettier-ignore
  $("cutway").onchange = (e) => {
    seen.way = e.target.value === "" ? null : +e.target.value;
    $("cutat").hidden = seen.way === null;
  };
  $("cutat").oninput = (e) => (seen.at = +e.target.value);
  $("real").checked = seen.real = kept("real") === "1";
  $("real").onchange = (e) => {
    seen.real = e.target.checked;
    localStorage.setItem("workshop-real", seen.real ? "1" : "0");
  };
  const theme = () => {
    document.documentElement.style.colorScheme = DARK.theme ?? "";
    $("theme").textContent = DARK.matches ? "☀ Light" : "☾ Dark";
  };
  $("theme").onclick = () => {
    DARK.theme = DARK.matches ? "light" : "dark";
    localStorage.setItem("workshop-theme", DARK.theme);
    theme();
  };
  theme();
  $("alone").onchange = (e) => (seen.alone = e.target.checked);
  $("type").onkeydown = (e) => {
    if (e.key !== "Enter") return;
    const p = Ready.words(e.target.value);
    if (!p) return toast(`No ready part is called “${e.target.value}”.`);
    const { id, ...q } = p;
    put(q);
    Shelf.endFind(); // the keys work on the part now
  };
  for (const t of ["dragover", "drop"])
    addEventListener(t, (e) => {
      e.preventDefault();
      if (t === "drop") openFiles([...e.dataTransfer.files]);
    });
  addEventListener("keydown", (e) => {
    // boxes and sliders have no use for letters
    const t = e.target,
      ticks = t.type === "checkbox" || t.type === "range";
    if (/INPUT|TEXTAREA|SELECT/.test(t.tagName) && !(ticks && e.key !== " "))
      return;
    const k = e.key.toLowerCase(),
      c = e.ctrlKey || e.metaKey;
    if (c && k === "z") (e.shiftKey ? forth : back)();
    else if (c && k === "y") forth();
    else if (c && k === "d") copy();
    else if (k === "delete" || k === "backspace") remove();
    else if (k === "escape") sketch ? endSketch() : choose(null);
    else if (k === " " && e.target.tagName !== "BUTTON") $("run").click();
    else if (k === "/") $("type").focus();
    else if (k === "j" && sel.length > 1) together();
    else if (k === "f") frameAll(sel.length ? sel : undefined);
    else return;
    e.preventDefault();
  });
  let was = 0;
  $("look").hidden = film;
  const tick = (t) => {
    frame(min(0.1, (t - was) / 1000));
    if (!film)
      window.LabSound?.workshop(W, doc, playing, 10 ** +$("speed").value);
    was = t;
    requestAnimationFrame(tick);
  };
  speed();
  const want = new URLSearchParams(location.search).get("demo");
  load(
    want && Demos[want] ? Machine.read(structuredClone(Demos[want])) : empty()
  );
  past = [];
  draw();
  view.addEventListener("webglcontextrestored", () => (before = [])); // drawn again
  if (!film) requestAnimationFrame(tick);
  return {
    pace: 1,
    frame,
    load,
    put,
    set,
    choose,
    start,
    stop,
    findJoints,
    together,
    joinAs,
    paintWith,
    kept: mine,
    floorAt,
    toast,
    drill,
    openFiles,
    frameAll,
    startSketch,
    endSketch,
    rejoin,
    moved,
    commit,
    copy,
    cam,
    get doc() {
      return doc;
    },
    get W() {
      return W;
    },
    get sel() {
      return sel;
    },
    get sketch() {
      return sketch;
    },
    seen,
    get hot() {
      return hot;
    },
    get held() {
      return hold;
    },
    aim: (o) => (aim = { a: cam.a, e: cam.e, d: cam.d, to: cam.to, ...o }),
    tab: (t) => ((tab = t), draw()),
    to2d: (p) => to2d(p),
    pick,
  };
})();
