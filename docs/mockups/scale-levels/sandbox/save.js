/*
 * What stands on a level, as text that can go into a file: every number, list and link between
 * things. A thing that is reached twice is written once, so a bond still holds the same two atoms
 * afterwards. Drawings, functions and what is only remembered for speed stay out.
 */
(() => {
  const SKIP = new Set([
    "items",
    "presets",
    "name",
    "o0",
    "more",
    "tray",
    "guests",
    "zones",
    "from",
    "fromC",
  ]);
  const LISTS = {
    Float64Array,
    Float32Array,
    Int8Array,
    Int32Array,
    Uint8Array,
    Uint16Array,
    Uint32Array,
    Int16Array,
    Uint8ClampedArray,
  };
  const to64 = (a) => {
    const b = new Uint8Array(a.buffer, a.byteOffset, a.byteLength);
    let s = "";
    for (let i = 0; i < b.length; i += 8192)
      s += String.fromCharCode(...b.subarray(i, i + 8192));
    return btoa(s);
  };
  const from64 = (s, K) => {
    const t = atob(s),
      b = new Uint8Array(t.length);
    for (let i = 0; i < b.length; i++) b[i] = t.charCodeAt(i);
    return new K(b.buffer);
  };
  const ofPage = (x) =>
    typeof x === "function" ||
    (typeof x === "object" &&
      x !== null &&
      (x instanceof Node ||
        x instanceof ImageData ||
        x instanceof Path2D ||
        x instanceof CanvasRenderingContext2D));
  /** v as [kind, …] or a plain value; seen: what is written already, in order */
  function write(v, seen, all) {
    if (v === undefined) return { u: 1 };
    if (typeof v === "number")
      return Number.isFinite(v) && !Object.is(v, -0)
        ? v
        : { n: String(v === 0 ? "-0" : v) };
    if (v === null || typeof v === "string" || typeof v === "boolean") return v;
    if (typeof v !== "object") return undefined;
    if (seen.has(v)) return { r: seen.get(v) };
    const kind = v.constructor?.name;
    const id = all.length;
    const keep = (x) => ((all[id] = x), { r: id });
    // what works by itself or holds a picture is part of the page, not of what was built
    if (!LISTS[kind] && Object.values(v).some(ofPage)) return undefined;
    if (LISTS[kind]) {
      seen.set(v, id);
      return keep({ t: kind, d: to64(v) });
    }
    const plain = Array.isArray(v) || v instanceof Map || v instanceof Set;
    if (!plain && kind !== "Object" && v.constructor !== undefined)
      return undefined;
    seen.set(v, id);
    all[id] = null;
    if (Array.isArray(v))
      return keep({
        a: v.map((x) => write(x, seen, all) ?? null),
        e: own(v, seen, all),
      });
    if (v instanceof Map)
      return keep({
        m: [...v]
          .map((q) => q.map((x) => write(x, seen, all)))
          .filter((q) => q[1] !== undefined),
      });
    if (v instanceof Set)
      return keep({ s: [...v].map((x) => write(x, seen, all) ?? null) });
    const o = {};
    for (const k of Object.keys(v)) {
      const d = Object.getOwnPropertyDescriptor(v, k);
      if (d.get) continue;
      const x = write(v[k], seen, all);
      if (x !== undefined) o[k] = x;
    }
    return keep({ o });
  }
  /** a list can carry named things too */
  function own(v, seen, all) {
    let e;
    for (const k of Object.keys(v))
      if (!/^\d+$/.test(k)) {
        const x = write(v[k], seen, all);
        if (x !== undefined) (e ??= {})[k] = x;
      }
    return e;
  }
  function read(all) {
    const made = all.map((x) =>
      x.t
        ? from64(x.d, LISTS[x.t])
        : x.a
          ? []
          : x.m
            ? new Map()
            : x.s
              ? new Set()
              : {}
    );
    const val = (x) =>
      x === null || typeof x !== "object"
        ? x
        : "r" in x
          ? made[x.r]
          : "n" in x
            ? Number(x.n)
            : undefined;
    all.forEach((x, i) => {
      const q = made[i];
      if (x.a) {
        for (const y of x.a) q.push(val(y));
        for (const k in x.e ?? {}) q[k] = val(x.e[k]);
      } else if (x.m) for (const [a, b] of x.m) q.set(val(a), val(b));
      else if (x.s) for (const y of x.s) q.add(val(y));
      else if (x.o)
        for (const k of Object.keys(x.o))
          if (k !== "__proto__") q[k] = val(x.o[k]);
    });
    return val;
  }
  const LEVELS = [
    "space",
    "beam",
    "cells",
    "cold",
    "molecules",
    "chem",
    "atom",
    "bond",
    "nucleus",
    "quark",
    // last: what of all this is shown together, and where (join.js)
    "micro",
    "atoms",
    "nuclei",
  ];
  /** one level as plain data */
  SB.pack = (key) => {
    if (SB[key].joint) return { v: LevelFile.VERSION, joint: SB[key].state() };
    const B = SB[key],
      all = [],
      seen = new Map(),
      top = {};
    for (const k of Object.keys(B)) {
      if (SKIP.has(k) || typeof B[k] === "function") continue;
      if (Object.getOwnPropertyDescriptor(B, k).get) continue;
      if (B.saving?.not.includes(k)) continue;
      const x = write(B[k], seen, all);
      if (x !== undefined) top[k] = x;
    }
    return { v: LevelFile.VERSION, all, top };
  };
  const kindOf = (x) =>
    typeof x === "number" && x !== x
      ? "nothing"
      : ArrayBuffer.isView(x)
        ? "numbers"
        : Array.isArray(x)
          ? "list"
          : x instanceof Map || x instanceof Set
            ? x.constructor.name
            : x === null
              ? "nothing"
              : typeof x;
  /*
   * What a level comes to have only while it runs. Together with what it has from the start these
   * are the names a file may set; any other name in a file is left out.
   */
  const LATER = {
    space: "E0 b disks g gw gwP heat hitAt note rays sel t view",
    beam: "cost decays fac flash nstep parts t things view",
    cells: "Wc boom dsum f lost p spill t touch why",
    cold: "E0 Nall Nc Twall V0 again struck bins closed count cv cx di dk dkey dots dr drops ei er fixl flip gun hits img key l left lost mask mkey moving nref ph t things tw vd vkey vort wantBins warmTop",
    molecules:
      "B E0 K U Uown a bound cnt count curvePts dt flashAt flashed kappa lookT met mols open owe pres sahaX settle t tick vh vsum walls",
    chem: "atoms held let mols redo seen t",
    atom: "atoms cache ev flashes spec t things view",
    bond: "L V W absL absM absR dt dx eig im kc kk ks launched led left owe pace pieces re side t vc view vs wa x",
    nucleus: "E0 b em esc flashes log pairs t tunnels view",
    quark: "E0 grab log lv note p pull s sel skipped t view",
  };
  const has = (key, k) => k in SB[key] || LATER[key]?.split(" ").includes(k);
  SB.known = has;
  function fill(key, d) {
    const B = SB[key],
      val = read(d.all);
    B.clear();
    for (const k of Object.keys(d.top)) {
      // only what this level has, so a file cannot replace how it works
      if (SKIP.has(k) || k === "__proto__" || typeof B[k] === "function")
        continue;
      if (!has(key, k) || Object.getOwnPropertyDescriptor(B, k)?.get) continue;
      let x = val(d.top[k]);
      // a setting that is newer than the file has its usual value
      if (k === "o" && B.o0 && kindOf(x) === "object")
        x = { ...JSON.parse(B.o0), ...x };
      if (B[k] != null && kindOf(x) !== kindOf(B[k])) {
        // nothing where the level starts with something: it keeps what it starts with
        if (kindOf(x) === "nothing" || x === undefined) continue;
        throw Error(`“${k}” is of another kind`);
      }
      // a wave on a line of another length does not fit this one
      if (FIXED[key]?.includes(k) && x.length !== B[k].length)
        throw Error(`“${k}” has another length`);
      // older files keep a wave in seven digits
      B[k] =
        B[k] instanceof Float64Array && !(x instanceof Float64Array)
          ? new Float64Array(x)
          : x;
    }
    B.opened?.(d.v === undefined);
    // one look at it: what cannot be worked with is found now, while the old one can still come back
    const t = B.t;
    B.step(0);
    // opening is not running: whoever owes whole steps has a damaged clock
    if (!Object.is(B.t, t)) throw Error("its clock is damaged");
    B.readout();
  }
  const FIXED = { bond: ["re", "im"] };
  /** all of it or nothing: when a level cannot be opened, what was there stands as before */
  SB.unpack = (key, d) => {
    if (!LEVELS.includes(key) || !SB[key]) return;
    const no = LevelFile.wrong(d, key);
    if (no) throw Error(no);
    if (!!d.joint !== !!SB[key].joint) throw Error("it is of another level");
    if (d.joint) return SB[key].restore(d.joint);
    const was = SB.pack(key);
    try {
      fill(key, d);
    } catch (e) {
      fill(key, was);
      throw e;
    }
  };
  SB.levels = LEVELS;
})();
