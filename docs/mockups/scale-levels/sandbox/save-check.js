/*
 * Is a level from a file whole? Asked before anything on the page is touched, by the levels' page
 * and by the builder. LevelFile.wrong(d, key) says what is wrong with it, or "".
 */
var LevelFile = (() => {
  const VERSION = 1;
  const BYTES = {
    Float64Array: 8,
    Float32Array: 4,
    Int8Array: 1,
    Int32Array: 4,
    Uint8Array: 1,
    Uint16Array: 2,
    Uint32Array: 4,
    Int16Array: 2,
    Uint8ClampedArray: 1,
  };
  const MOST = 2e6; // things in one level
  const plain = (x) => typeof x === "object" && x !== null && !Array.isArray(x);
  const number = (x) => typeof x === "number" && Number.isFinite(x);
  const pair = (x) => Array.isArray(x) && x.length === 2 && x.every(number);

  /** what several engines shown together write: which are on, and where */
  function joint(j) {
    if (!plain(j)) return "its layout is missing";
    if (!Array.isArray(j.on) || j.on.some((k) => typeof k !== "string"))
      return "its list of parts is damaged";
    if (!pair(j.mid) || !number(j.view) || j.view <= 0 || !number(j.home))
      return "its view is damaged";
    if (!plain(j.at) || !Object.values(j.at).every(pair))
      return "a place in it is damaged";
    return "";
  }

  /** files had no version at first; since then it is a whole number from 1 on */
  const version = (v, top = VERSION) =>
    v === undefined || (Number.isInteger(v) && v >= 1 && v <= top)
      ? ""
      : Number.isInteger(v) && v > top
        ? "it is from a newer version"
        : "its version is damaged";
  const KIND = { Float64Array, Float32Array };
  const list = (x) => {
    if (!KIND[x.t]) return null;
    const s = atob(x.d),
      b = new Uint8Array(s.length);
    for (let i = 0; i < b.length; i++) b[i] = s.charCodeAt(i);
    return new KIND[x.t](b.buffer);
  };

  /*
   * The quantum line. Its wave means something only together with its grid: 2048 cells of a box as
   * wide as the view. A changed cell width would change every probability and leave the wave
   * looking the same, so a file whose parts disagree is refused; nothing is scaled to make it fit.
   */
  const CELLS = 2048,
    BOHR = 5.29177210903e-11; // m
  function bond(top, all) {
    const get = (k) =>
        plain(top[k]) && "r" in top[k] ? all[top[k].r] : top[k],
      near = (a, b) => number(a) && Math.abs(a - b) <= 1e-9 * Math.abs(b);
    if (!number(top.view) || top.view <= 0)
      return "the width of its box is damaged";
    const L = top.view / BOHR,
      dx = L / CELLS;
    if (top.L !== undefined && !near(top.L, L))
      return "the width of its box does not fit its view";
    if (top.dx !== undefined && !near(top.dx, dx))
      return "its cells do not fill its box";
    const line = (k) => {
      const x = get(k);
      return plain(x) && KIND[x.t] ? list(x) : null;
    };
    if (top.x !== undefined) {
      const x = line("x");
      if (
        x?.length !== CELLS ||
        !x.every((v, i) => Math.abs(v + L / 2 - (i + 0.5) * dx) < 1e-6 * L)
      )
        return "its points do not lie along its box";
    }
    let total = 0;
    if (top.re !== undefined || top.im !== undefined) {
      const re = line("re"),
        im = line("im");
      if (re?.length !== CELLS || im?.length !== CELLS)
        return "its wave has another length";
      for (let i = 0; i < CELLS; i++) total += re[i] ** 2 + im[i] ** 2;
      total *= dx;
      // less than 1 is right: some of it was absorbed. More than that cannot be
      if (!(total <= 1.001)) return "its wave holds more than one particle";
    }
    for (const k of ["t", "owe", "left"])
      if (top[k] !== undefined && !number(top[k]))
        return "its clock is damaged";
    const share = (x) =>
      x === undefined || (number(x) && x > -1e-9 && x < 1.001);
    if (![top.absL, top.absR, top.absM].every(share))
      return "what it counted is damaged";
    const led = get("led");
    if (led?.o && !["w", "L", "R", "M", "other"].every((k) => share(led.o[k])))
      return "its record of measurements is damaged";
    return "";
  }

  function wrong(d, key) {
    if (!plain(d)) return "it is not a level";
    const no = version(d.v);
    if (no) return no;
    if ("joint" in d) return joint(d.joint);
    const { all, top } = d;
    if (!Array.isArray(all) || !plain(top)) return "its contents are missing";
    if (all.length > MOST) return "it is too large";
    let bad = "";
    // a value: plain, a number JSON cannot write, nothing, or a link to one of the things
    const value = (x) => {
      if (x === null || typeof x !== "object") return;
      if ("r" in x) {
        if (!Number.isInteger(x.r) || x.r < 0 || x.r >= all.length)
          bad ||= "it points to a thing that is not in it";
      } else if ("n" in x) {
        if (!["NaN", "Infinity", "-Infinity", "-0"].includes(x.n))
          bad ||= "a number in it is damaged";
      } else if (!("u" in x)) bad ||= "a value in it is damaged";
    };
    const values = (o) => {
      if (plain(o)) Object.values(o).forEach(value);
      else bad ||= "a thing in it is damaged";
    };
    for (const x of all) {
      if (!plain(x)) return "a thing in it is missing";
      if ("t" in x) {
        const n = Object.hasOwn(BYTES, x.t) ? BYTES[x.t] : 0;
        let bytes = -1;
        try {
          if (typeof x.d === "string") bytes = atob(x.d).length;
        } catch {
          // not text of that kind: bytes stays −1
        }
        if (!n || bytes < 0 || bytes % n) return "a list of numbers is damaged";
        // no level ever keeps such a one in a list
        if (list(x)?.some((v) => !Number.isFinite(v)))
          return "a list has something in it that is not a number";
      } else if ("a" in x) {
        if (!Array.isArray(x.a)) return "a list in it is damaged";
        x.a.forEach(value);
        if (x.e !== undefined) values(x.e);
      } else if ("m" in x) {
        if (
          !Array.isArray(x.m) ||
          x.m.some((q) => !Array.isArray(q) || q.length !== 2)
        )
          return "a table in it is damaged";
        x.m.flat().forEach(value);
      } else if ("s" in x) {
        if (!Array.isArray(x.s)) return "a set in it is damaged";
        x.s.forEach(value);
      } else if ("o" in x) values(x.o);
      else return "a thing in it is of an unknown kind";
      if (bad) return bad;
    }
    values(top);
    return bad || (key === "bond" ? bond(top, all) : "");
  }
  return { VERSION, version, wrong };
})();
