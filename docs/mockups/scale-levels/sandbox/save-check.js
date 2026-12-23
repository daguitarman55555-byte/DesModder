/*
 * Is a level from a file whole? Asked before anything on the page is touched, by the levels' page
 * and by the builder. LevelFile.wrong(key, d) says what is wrong with it, or "".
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

  function wrong(d) {
    if (!plain(d)) return "it is not a level";
    if (d.v !== undefined && !(d.v <= VERSION))
      return "it is from a newer version";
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
    return bad;
  }
  return { VERSION, wrong };
})();
