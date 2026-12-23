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
  /*
   * One particle is somewhere: in the box, or absorbed at an edge or inside. So the wave and the
   * three shares absorbed never add up to more than 1; and with a record of measurements, neither
   * do the share still followed times that sum, and what became of the other runs. Less than 1 is
   * let through (an empty box is 0): nothing is made up to fill it. A wave of seven digits, as old
   * files have, is off by some 10⁻⁷, and a million steps by less: hence the 10⁻⁶.
   */
  const MOST_OF_ONE = 1 + 1e-6;
  const SHARES = ["w", "L", "R", "M", "other"];
  function balance(norm, B) {
    const here = norm + (B.absL ?? 0) + (B.absR ?? 0) + (B.absM ?? 0),
      l = B.led;
    if (here > MOST_OF_ONE)
      return "its wave and what was absorbed are more than one particle";
    if (l && l.w * here + l.L + l.R + l.M + l.other > MOST_OF_ONE)
      return "its measurements add up to more than one particle";
    return "";
  }
  function bond(top, all, old) {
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
      if (!(total <= MOST_OF_ONE))
        return "its wave holds more than one particle";
    }
    // owed is part of one step, and the steps left out were counted
    if (top.owe !== undefined && Math.floor(top.owe + 1e-9) !== 0)
      return "its clock is damaged";
    if (
      top.left !== undefined &&
      !(Number.isInteger(top.left) && top.left >= 0)
    )
      return "its clock is damaged";
    const share = (x) => number(x) && x > -1e-9 && x <= MOST_OF_ONE;
    if (
      ![top.absL, top.absR, top.absM].every((x) => x === undefined || share(x))
    )
      return "what it counted is damaged";
    let led = get("led") ?? null;
    if (led) {
      led = led.o;
      if (
        !plain(led) ||
        !SHARES.every((k) => share(led[k])) ||
        !(Number.isInteger(led.times) && led.times > 0)
      )
        return "its record of measurements is damaged";
    }
    // before files had a version a measurement did not start the counters anew: see bond.js
    return old ? "" : balance(total, { ...top, led });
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
    for (const k of ["t", "owe"])
      if (typeof top[k] === "number" ? !number(top[k]) : top[k]?.n)
        if (top[k].n !== "-0") bad ||= "its clock is damaged";
    if (top.owe < 0 || top.pace < 0 || top.pace > 1)
      bad ||= "its clock is damaged";
    return bad || (key === "bond" ? bond(top, all, d.v === undefined) : "");
  }
  return { VERSION, version, wrong, balance };
})();
