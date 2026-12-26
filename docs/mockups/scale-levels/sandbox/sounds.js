/**
 * What the small and the huge scales would sound like. Nothing here can really be heard: space is empty,
 * and what is smaller than a grain of dust moves far too fast and far too little for an ear. So this is a
 * translation, and it says so. One rule for every level:
 *   a thing has a tone of its own, the heavier the lower, f ∝ m^(−1/6);
 *   a sudden change of its velocity strikes it, the louder the greater the change;
 *   what appears or vanishes strikes its own tone; light and what shoots out are high and short.
 * It only looks at the lists each level keeps. Nothing is written to them.
 */
SB.sounds = (() => {
  let lab = null;
  // in the builder's window its own sound is used, so that there is one button and one volume
  let over = null; // the builder's page, when this one lies in it
  try {
    if (window.parent !== window) {
      lab = window.parent.LabSound ?? null;
      if (lab) over = window.parent.document.body;
    }
  } catch {
    // another origin (files opened by hand): a sound of its own
  }
  if (!lab) {
    const at = document.currentScript.src.replace(/scale-levels\/.*/, "");
    for (const f of ["-core", "-voices", "-takes", ""]) {
      const s = document.createElement("script");
      s.src = `${at}acoustics${f}.js`;
      s.async = false;
      s.onload = () => (lab = window.LabSound ?? null);
      document.head.append(s);
    }
  }
  const { hypot, min, max, log10 } = Math;
  const HUSH = "(translated: no ear could hear it)";
  // the mass, in the level's own unit, that sounds at 440 Hz; and how its things are called
  const REF = {
      space: [5.97e24, "Something in space"],
      cells: [1, "A cell is pushed"],
      cold: [1, "Cold gas"],
      beam: [1, "A particle"],
      molecules: [30, "Molecules meet"],
      chem: [8, "Atoms meet"],
      atom: [8, "An atom"],
      bond: [1, "An electron"],
      nucleus: [4, "Nuclei meet"],
      quark: [0.94, "Hadrons meet"],
    },
    // lists that say how the level is set, not what is in it
    NOT = new Set(["items", "presets", "walls", "spec", "curvePts", "pres", "mid", "range", "eng", "on", "log", "pairs", "mols", "rays"]), // prettier-ignore
    seen = new WeakMap(),
    levels = new WeakMap();
  /** how heavy a thing is, by whatever its level says about it */
  function heavy(o, key) {
    if (key === "cells") return ((o.a ?? 5e-7) / 5e-7) ** 3;
    if (key === "molecules") return Molar(o.t ?? o.k);
    return o.m > 0 && key !== "atom" ? o.m : (o.A ?? o.Z ?? Z[o.sp] ?? (o.a > 0 ? o.a : 1)); // prettier-ignore
  }
  const Z = { H: 1, He: 2, Li: 3, C: 6, N: 7, O: 8, Na: 11, Ne: 10, K: 19, Rb: 37, Hg: 80 }, // prettier-ignore
    SOME = { H: 1, He: 4, C: 12, N: 14, O: 16, Ne: 20, Na: 23, Cl: 35, Ar: 40, Kr: 84, Xe: 131, Fe: 56, Cu: 64, Au: 197 }, // prettier-ignore
    Molar = (t) => SOME[t] ?? SOME[`${t}`.match(/^[A-Z][a-z]?/)?.[0]] ?? 30;
  const tone = (m, ref) => min(5200, max(55, 440 * (m / ref) ** (-1 / 6)));
  /** a short ring at f with one overtone; `long` in s */
  const bell = (f, long, over = 2.76) => ({
    tau: 4e-4,
    thump: 0.05,
    grit: 0.05,
    ring: [
      { f, amp: 0.7, die: long },
      { f: over * f, amp: 0.2, die: long / 3 },
    ],
  });
  let turn = 0;

  function listen(B, key, dt, half) {
    const [ref, name] = REF[key] ?? [1, "Something small"],
      L = levels.get(B) ?? { n: {}, fast: 0, last: 0 },
      first = !levels.has(B),
      now = performance.now() / 1000;
    levels.set(B, L);
    const events = [],
      mid = B.mid ?? [0, 0];
    let sum = 0,
      count = 0;
    for (const f in B) {
      const list = B[f];
      if (NOT.has(f) || !Array.isArray(list)) continue;
      const was = L.n[f];
      L.n[f] = list.length;
      const fleeting = f === "flashes" || f === "em",
        // a whole example put there at once is not so many events
        flood = first || was === undefined || abs(list.length - was) > 6;
      if (!flood && list.length < was && !fleeting)
        events.push({ loud: 0.35, f: L.tone ?? 440, x: mid[0], long: 0.12, name: "Something is gone" }); // prettier-ignore
      for (const o of list.length > 600 ? list.slice(0, 600) : list) {
        if (!o || typeof o !== "object") continue;
        const { x, y } = o;
        if (typeof x !== "number" || typeof y !== "number") continue;
        const old = seen.get(o),
          m = heavy(o, key),
          pitch = tone(m, ref);
        if (!old) {
          seen.set(o, { x, y, vx: NaN, vy: 0, t: now });
          if (!flood)
            events.push(
              fleeting
                ? { loud: o.kind === "boom" ? 0.8 : 0.3, f: o.kind === "boom" ? 110 : 1760, x, long: o.kind === "boom" ? 0.6 : 0.09, name: o.kind === "boom" ? "A nucleus gives off energy" : "Something flies out" } // prettier-ignore
                : { loud: 0.4, f: pitch, x, long: 0.25, name: "Something new" }
            );
          continue;
        }
        if (fleeting || !(dt > 0)) continue;
        // its velocity: its own number, else its momentum over its mass, else how far it came
        const vx = o.vx ?? (o.px !== undefined ? o.px / m : (x - old.x) / dt),
          vy = o.vy ?? (o.py !== undefined ? o.py / m : (y - old.y) / dt),
          v = hypot(vx, vy);
        if (v > 0) {
          sum += v;
          count++;
        }
        const kick = hypot(vx - old.vx, vy - old.vy);
        if (L.fast > 0 && kick > 0.6 * L.fast)
          events.push({ loud: min(0.7, 0.16 * (kick / L.fast) ** 0.7), f: pitch, x, long: 0.12, name }); // prettier-ignore
        old.x = x;
        old.y = y;
        old.vx = vx;
        old.vy = vy;
      }
    }
    if (count) L.fast = L.fast ? 0.95 * L.fast + (0.05 * sum) / count : sum / count; // prettier-ignore
    // of many at once the loudest are heard; a gas is a patter, not a wall of noise
    events.sort((a, b) => b.loud - a.loud);
    const crowd = max(1, events.length / 4);
    for (const e of events.slice(0, 3)) {
      if (e.loud < 0.3 && now - L.last < 0.03 * crowd) continue;
      L.last = now;
      L.tone = e.f;
      lab.strike(`l${key}${turn++ % 12}`, `${e.name} ${HUSH}`, e.loud, bell(e.f, e.long), way((e.x - mid[0]) / half)); // prettier-ignore
    }
    going(B, key, L);
  }
  const abs = Math.abs;
  const way = (side = 0) => ({ gain: 1, pan: min(0.9, max(-0.9, side || 0)), shift: 1, late: 0, dull: Infinity }); // prettier-ignore
  /** what goes on without an end: each level's own number sets one quiet tone */
  function going(B, key, L) {
    const hum = (name, f, a, over = [1, 0.3], beat = 0) =>
      lab.hum(key, `${name} ${HUSH}`, min(1500, max(50, f)), a, way(), over, 0, beat); // prettier-ignore
    if (key === "cold")
      // the bowl that holds it swings at w, in the level's own unit; vortices make it rough
      hum("Cold gas in its bowl", 70 * (B.w || 1), 0.07, [1, 0.4, 0.1], min(1, 0.2 * (B.vort?.length ?? 0))); // prettier-ignore
    else if (key === "beam") {
      const n = (B.fly ?? B.ps ?? B.b ?? []).length ?? 0;
      hum("A beam", 160 + 40 * log10(1 + n), 0.05, [1, 0.5, 0.3, 0.2], 0.5);
    } else if (key === "bond") {
      hum("An electron's wave", 220, 0.06, [1, 0.2], 0.6);
      // each fiftieth of the wave that leaves or is taken up
      const out = Math.floor(50 * ((B.absM || 0) + (B.absR || 0) + (B.absL || 0))); // prettier-ignore
      if (L.out !== undefined && out > L.out)
        lab.strike("lout", `A part of the wave leaves ${HUSH}`, 0.3, bell(880, 0.15), way(B.absR > B.absL ? 0.7 : -0.7)); // prettier-ignore
      L.out = out;
    } else if (key === "cells")
      lab.voice(key, `Water jostles the cells ${HUSH}`, "wind", { f: 420, q: 1.2 }, 0.05, way()); // prettier-ignore
  }

  /** after each picture: the level that is open, its sandbox if it has one, and the time that went by */
  function frame(L, B, paused, dt, half) {
    // unseen behind the builder's sheet it has nothing to say
    if (!lab?.active || (over && !over.classList.contains("away"))) return;
    lab.update(B ?? L, !paused, () => {
      if (B?.joint)
        for (const e of B.on) listen(e.E, e.k, dt, (e.E.view || 1) / 2); // prettier-ignore
      else if (B) listen(B, L.key, dt, half ?? (B.view || 1) / 2);
      else listen(L, L.key, dt, (L.width || 1) / 2);
    });
  }
  return { frame, tone, REF, get lab() { return lab; } }; // prettier-ignore
})();
