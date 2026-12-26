/*
 * Puts a built thing together step by step, then runs it. The steps come from Kit; what follows them
 * comes from `Engine`, which the page chose: the machine's equations, its driver, and the scenes in
 * which it runs. Nothing moves by itself: every motion is read from the state of the equations.
 */
const Show = (() => {
  const { PI, sin, cos, min, max, hypot, abs, exp } = Math,
    { mat, steps } = Kit,
    { move, turn, all } = mat,
    film = new URLSearchParams(location.search).has("film"),
    $ = (id) => document.getElementById(id),
    canvas = $("view"),
    ease = (x) => (
      (x = max(0, min(1, x))), x * x * x * (x * (6 * x - 15) + 10)
    );
  const paint = Scene.make(canvas),
    BUILD = steps.length,
    LAND = steps.findIndex((s) => s.lands),
    list = [...steps, ...Engine.scenes],
    long = (s) => s.time ?? 3.7 * (s.long ?? 1),
    start = [0];
  list.forEach((s, i) => start.push(start[i] + long(s)));
  const all0 = start.at(-1);
  let T = 0, // where the show is, in seconds
    now = -1, // the step it is in
    playing = true,
    E = Engine.make(),
    ran = BUILD, // the first scene that has not been run
    upTo = 0, // and how far the one before it has been
    turnBy = [0, 0, 1], // what the reader added to the view
    cam = null,
    from = null;

  const Z = Solids,
    floor = Z.push(Z.rect(-90000, -90000, 90000, 90000), -1, 0),
    trunk = Z.rod(140, 0, 1600, 10),
    crown = Z.join(
      Z.turned(
        [
          [0, 5200],
          [900, 3300],
          [500, 3400],
          [1300, 2000],
          [700, 2100],
          [1600, 900],
          [0, 900],
        ].reverse(),
        { n: 12 }
      )
    ),
    post = Z.join(Z.rod(45, 0, 900, 10)),
    band = Z.rod(47, 700, 800, 10);
  const flat = (m) => m;

  /** the body on its springs, about its middle of mass */
  const bodyAt = (E) =>
    E.z || E.pitch
      ? all(
          move(-600, 0, (E.z ?? 0) * 1000 + 160),
          turn(1, -(E.pitch ?? 0)),
          move(600, 0, -160)
        )
      : mat.id();

  function collect(i, t, E, scene) {
    const items = [],
      B = bodyAt(E),
      s = list[i],
      D = long(s),
      building = i < BUILD,
      // what is made up beside the rest, until the step that brings it home
      beside = Engine.bench ?? [0, 0, 260],
      off =
        LAND < 0 || i > LAND
          ? 0
          : i === LAND
            ? 1 - ease((t / D - 0.1) / 0.45)
            : 1,
      // the saw comes in from the left and stays at the middle
      saw = s.saw ? 420 * (1 - ease((t - 0.2) / 1.1)) : null;
    for (let k = 0; k <= min(i, BUILD - 1); k++) {
      if (scene?.hide?.(k, steps[k])) continue;
      for (const p of steps[k].parts) {
        if (scene?.skip?.(p)) continue;
        let near = 1;
        if (k === i) {
          near = ease((t / (D * 0.66) - 0.12 - p.late * 0.9) / 0.42);
          if (t / (D * 0.66) - 0.12 - p.late * 0.9 <= 0) continue;
        }
        const f = 1 - near,
          k0 = p.bench ? off : 0,
          away = move(
            ...(p.from ?? [0, 0, 0]).map((v, j) => v * f + beside[j] * k0)
          );
        let m = away;
        if (p.at)
          m = all(m, move(...p.at), turn(2, f * (p.spin ?? 0) * 2 * PI));
        if (p.go) m = mat.mul(m, p.go(E));
        if (p.on !== "axle") m = mat.mul(B, m);
        const ghost = scene?.ghost?.(k, p);
        items.push({
          mesh: p.mesh,
          m,
          colour: p.tint ? p.tint(E) : p.colour,
          two: p.two,
          glow: typeof p.glow === "function" ? p.glow(E) : p.glow,
          alpha: ghost ?? p.ghost ?? p.alpha,
          saw: saw !== null && p.cut ? saw : undefined,
          count:
            p.grow && k === i
              ? (n) => 3 * Math.floor((n / 3) * near)
              : undefined,
        });
      }
    }
    return items;
  }

  function scenery(items, E) {
    const x0 = (E.x ?? 0) * 1000,
      span = 180000;
    for (let k = 0; k < 44; k++) {
      const far = (k * 7919) % 13,
        y = (k % 2 ? 1 : -1) * (9500 + far * 1500) - 1750,
        x = (((((k * span) / 44 - x0) % span) + span) % span) - span / 2,
        h = 0.8 + ((k * 31) % 10) / 16,
        m = all(move(x, y, -300), mat.size(h));
      items.push({ mesh: trunk, m, colour: [0.36, 0.25, 0.17, 0, 0.9] });
      items.push({
        mesh: crown,
        m,
        colour: k % 3 ? [0.22, 0.42, 0.24, 0, 0.9] : [0.3, 0.48, 0.24, 0, 0.9],
      });
    }
    for (let k = 0; k < 24; k++)
      for (const y of [-6100, 2600]) {
        const x = ((((k * 10000 - x0) % 240000) + 240000) % 240000) - 120000;
        items.push({
          mesh: post,
          m: move(x, y, -300),
          colour: [0.93, 0.93, 0.93, 0, 0.6],
        });
        items.push({
          mesh: band,
          m: move(x, y, -300),
          colour: [0.8, 0.1, 0.1, 0, 0.6],
        });
      }
  }

  // a little further off and lower in the picture than what is aimed at: the words stand above it
  const lookOf = (l) => ({
      a: l[0],
      e: l[1],
      d: l[2] * 1090,
      to: [l[4] ?? 0, l[5] ?? 0, (l[3] ?? 0) + l[2] * 40],
    }),
    mix = (p, q, k) => ({
      a: p.a + (q.a - p.a) * k,
      e: p.e + (q.e - p.e) * k,
      d: p.d * (q.d / p.d) ** k,
      to: p.to.map((v, i) => v + (q.to[i] - v) * k),
    });

  /** the engine turned by hand, for the steps of the building */
  const still = Engine.make();
  function handed(i, t) {
    const s = list[i],
      done = steps.slice(0, i).reduce((a, q) => a + (q.hand ?? 0), 0);
    Object.assign(
      still,
      Engine.hand(
        done + (s.hand ?? 0) * ease((t / long(s) - 0.12) / 0.8),
        s,
        ease((t / long(s) - 0.3) / 0.65)
      )
    );
    return still;
  }

  function show(dt = 0) {
    let i = 0;
    while (i < list.length - 1 && T >= start[i + 1]) i++;
    const s = list[i],
      t = T - start[i];
    let state;
    if (i < BUILD) state = handed(i, t);
    else {
      if (i < ran - 1) {
        E = Engine.make();
        ran = BUILD;
      }
      // scenes that were jumped over are run without being drawn
      while (ran < i) {
        const q = list[ran];
        q.begin?.(E);
        Engine.run(E, long(q) * (q.rate ?? 1), true);
        ran++;
      }
      if (ran === i) {
        s.begin?.(E);
        ran = i + 1;
        upTo = 0;
      }
      // what a jump passed over is run at once; the picture's own share in full
      if (t < upTo) return seekAgain(i, t);
      if (t - dt > upTo + 1e-9)
        Engine.run(E, (t - dt - upTo) * (s.rate ?? 1), true);
      upTo = max(upTo, t - dt);
      if (t > upTo) Engine.run(E, (t - upTo) * (s.rate ?? 1));
      upTo = t;
      state = E;
    }
    if (i !== now) {
      from = cam;
      now = i;
      $("name").textContent = s.name;
      $("says").textContent = s.says;
      $("count").textContent = i < BUILD ? `${i + 1} of ${BUILD}` : "";
      document.body.classList.toggle("runs", i >= BUILD);
      Engine.enter?.(s);
    }
    const goal = s.cam ? s.cam(state, t) : lookOf(s.look);
    if (!s.cam) goal.a += 0.05 * (t - long(s) / 2) * 0.35;
    const want =
      from && !s.jump
        ? mix(from, goal, ease(t / min(1.5, long(s) * 0.45)))
        : goal;
    cam = want;
    const view = {
      ...want,
      a: want.a + turnBy[0],
      e: max(-1.3, min(1.45, want.e + turnBy[1])),
      d: want.d * turnBy[2],
      fov: 0.6,
    };
    const items = collect(i, t, state, i >= BUILD ? s : null);
    Engine.extra?.(items, state, i >= BUILD ? s : null, bodyAt(state));
    const first = steps.findIndex((q) => q.name === "Frame"),
      outside = i >= BUILD && !s.inside,
      ground = i >= first && !s.inside && view.e > 0.01;
    if (ground)
      items.push({
        mesh: floor,
        m: move(0, 0, -300),
        colour: [0.5, 0.5, 0.5, 0, 0.9],
        road: outside ? 1 : 2,
      });
    if (outside) scenery(items, state);
    paint.draw(items, view, {
      sky: outside ? [0.79, 0.87, 0.94] : [0.955, 0.945, 0.915],
      reach: i >= first && !s.inside ? 3200 : max(420, view.d * 0.55),
      go: ((state.x ?? 0) * 1000) % 18000,
      ink: 1,
    });
    Engine.gauges?.(state, i >= BUILD ? s : null, $);
    // films are made picture by picture, and have no sound
    if (!film)
      window.LabSound?.drive(
        state,
        playing && dt > 0 && T < all0 - 1e-6,
        typeof Electric !== "undefined",
        i < BUILD ? i : -1,
        s.rate ?? 1
      );
    const bar = $("bar");
    if (bar && document.activeElement !== bar) bar.value = (T / all0) * 1000;
    return { i, t, name: s.name };
  }
  /** back within a scene: everything from the start again */
  function seekAgain() {
    E = Engine.make();
    ran = BUILD;
    return show(0);
  }
  /** on by dt seconds */
  function frame(dt) {
    T = min(all0 - 1e-6, T + dt);
    return show(dt);
  }
  function seek(t) {
    T = max(0, min(all0 - 1e-6, t));
    now = -1;
    from = cam = null;
    return show(0);
  }
  function fit() {
    const k = film ? 1 : min(1.5, devicePixelRatio || 1);
    canvas.width = Math.round(canvas.clientWidth * k);
    canvas.height = Math.round(canvas.clientHeight * k);
  }
  addEventListener("resize", () => (fit(), film || show(0)));
  fit();
  if (!film) {
    let last = performance.now();
    const loop = (n) => {
      const dt = min(0.05, (n - last) / 1000);
      last = n;
      if (playing) frame(dt);
      else show(0);
      requestAnimationFrame(loop);
    };
    requestAnimationFrame(loop);
    const hop = (d) => seek(start[max(0, min(list.length - 1, now + d))]);
    $("back").onclick = () => hop(-1);
    $("next").onclick = () => hop(1);
    $("play").onclick = () => {
      playing = !playing;
      $("play").textContent = playing ? "Pause" : "Play";
    };
    $("bar").oninput = () => seek(($("bar").value / 1000) * all0);
    $("bar").onchange = () => $("bar").blur();
    let hold = null;
    canvas.onpointerdown = (e) => {
      hold = [e.clientX, e.clientY];
      canvas.setPointerCapture(e.pointerId);
    };
    canvas.onpointermove = (e) => {
      if (!hold) return;
      turnBy[0] -= (e.clientX - hold[0]) * 0.006;
      turnBy[1] += (e.clientY - hold[1]) * 0.005;
      hold = [e.clientX, e.clientY];
    };
    canvas.onpointerup = () => (hold = null);
    canvas.ondblclick = () => (turnBy = [0, 0, 1]);
    canvas.addEventListener(
      "wheel",
      (e) => {
        e.preventDefault();
        turnBy[2] = max(0.2, min(4, turnBy[2] * exp(e.deltaY * 0.001)));
      },
      { passive: false }
    );
  } else document.body.classList.add("film");
  return {
    frame,
    seek,
    start,
    list,
    all: all0,
    collect,
    state: () => E,
    BUILD,
  };
})();
