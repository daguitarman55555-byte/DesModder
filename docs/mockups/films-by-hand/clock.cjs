/*
 * A film clock. A browser that is filmed as it runs drops pictures whenever it is busy, and what should be
 * a mouse on its way is a row of stills. So the time of the page is ours: it goes on by one picture, all
 * that was due then is done, the picture is taken, however long that takes, and only then comes the next.
 * The hands wait by the same clock. Nothing is skipped and nothing is left out; what the film does not
 * show is how fast the page is, which is measured beside it (record.cjs without a film).
 */
const real = (ms) => new Promise((r) => setTimeout(r, ms));

/** in the page, before anything of it runs: the clock, the timers and the pictures go by __tick */
function pageClock() {
  const now0 = performance.now.bind(performance),
    draw0 = window.requestAnimationFrame.bind(window),
    set0 = window.setTimeout.bind(window),
    clear0 = window.clearTimeout.bind(window),
    began = Date.now();
  let v = 0, // the time of the film, ms
    last = 0,
    from = now0(),
    id = 1e9;
  const timers = new Map(),
    seen = new WeakSet();
  let frames = new Map();
  // Within a picture the true time passes, so that work that is given some milliseconds comes to its
  // end; what the taking of the picture costs is not seen.
  performance.now = () => {
    const e = now0() - from;
    return (last = Math.max(last, v + Math.min(e, 30) + Math.max(0, e - 600)));
  };
  const D = Date;
  window.Date = class extends D {
    constructor(...a) {
      super(...(a.length ? a : [began + v]));
    }
    static now() {
      return Math.round(began + v);
    }
  };
  const put = (f, ms, args, again) => {
    timers.set(++id, { f, at: v + ms, args, again });
    return id;
  };
  // the shortest ones only cut long work in pieces: they need no clock
  window.setTimeout = (f, ms = 0, ...a) =>
    ms < 5 || typeof f !== "function" ? set0(f, ms, ...a) : put(f, +ms, a);
  window.setInterval = (f, ms = 0, ...a) =>
    put(f, Math.max(4, +ms), a, Math.max(4, +ms));
  window.clearTimeout = window.clearInterval = (k) =>
    timers.delete(k) || clear0(k);
  window.requestAnimationFrame = (f) => (frames.set(++id, f), id);
  window.cancelAnimationFrame = (k) => void frames.delete(k);
  const run = (f, ...a) => {
    try {
      f(...a);
    } catch (e) {
      set0(() => {
        throw e;
      });
    }
  };
  const go = (dt) => {
    v += dt;
    from = now0();
    for (;;) {
      let k = null;
      for (const [i, t] of timers)
        if (t.at <= v && (k === null || t.at < timers.get(k).at)) k = i;
      if (k === null) break;
      const t = timers.get(k);
      if (t.again) t.at += t.again;
      else timers.delete(k);
      run(t.f, ...t.args);
    }
    const now = frames;
    frames = new Map();
    for (const f of now.values()) run(f, v);
    for (const a of document.getAnimations?.() ?? []) {
      const end = a.effect?.getComputedTiming().endTime ?? 0;
      if (!seen.has(a)) seen.add(a), a.pause();
      else if ((a.currentTime ?? 0) + dt >= end) a.finish();
      else a.currentTime = (a.currentTime ?? 0) + dt;
    }
  };
  // until it is filmed the clock goes by itself
  let free = true;
  window.__tick = (dt) => {
    free = false;
    go(dt);
    return window.__tape?.splice(0); // what is to be heard (sound.cjs)
  };
  let was = now0();
  const self = () => {
    if (!free) return;
    const t = now0();
    go(t - was);
    was = t;
    draw0(self);
  };
  draw0(self);
}

const film = {
  /** ms of the film so far; null: no film, time goes by itself */
  at: null,
  due: [],
};
const wait = (ms) =>
  film.at === null
    ? real(ms)
    : new Promise((r) => film.due.push([film.at + ms, r]));
const stamp = () => film.at ?? Date.now();

/** films `page`; `fps` pictures for every second of the page, each `take`n by the caller */
function roll(page, fps, take) {
  const dt = 1000 / fps;
  let going = true;
  film.at = 0;
  const done = (async () => {
    while (going) {
      // the hand does what it had in mind, until it waits; or it waits for something in the page
      for (const t = Date.now(); !film.due.length && going && Date.now() - t < 150; ) await real(1); // prettier-ignore
      film.at += dt;
      const told = await Promise.all(
        page.frames().map((f) => f.evaluate((d) => window.__tick?.(d), dt).catch(() => {})) // prettier-ignore
      );
      await take(told.flatMap((x) => x ?? []));
      const now = film.due.filter(([t]) => t <= film.at + 1e-6);
      film.due = film.due.filter(([t]) => t > film.at + 1e-6);
      now.sort((a, b) => a[0] - b[0]).forEach(([, r]) => r());
    }
  })();
  return async () => {
    going = false;
    await done;
    film.at = null;
    film.due.splice(0).forEach(([, r]) => r());
  };
}
module.exports = { pageClock, roll, wait, stamp, real };
