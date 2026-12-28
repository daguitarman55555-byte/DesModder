/*
 * Closed spaces (Rafael, 2026-12-26: "build a box, click inside, and remove the air"). There is no
 * chamber to be taken from a shelf: walls, floors and bars that stand on the plane enclose a space, or
 * they do not. Click in one, and its air can be taken out, let in again, or cooled.
 *
 * What encloses a point is found from the lines alone: they are cut where they meet (ends that all but
 * touch count as one), and the smallest loop of them round the point is its space. So walls may be moved
 * while time runs: a gap lets the air in at once, and the shape follows its walls.
 */
window.Spaces = (() => {
  const { sqrt, abs, min, max, atan2, PI } = Math;
  /** √(a² + b² + c²): Math.hypot guards against numbers there are none of here, and takes seven times as long */
  const hypot = (a, b, c = 0) => sqrt(a * a + b * b + c * c);
  /** every line that air does not get through: [ax, ay, bx, by, part] */
  function lines() {
    const out = [];
    for (const c of ckt.comps) {
      if (Frames.deck(c)) {
        const [x, y] = Frames.spot(c),
          a = (c.props.deg * PI) / 180,
          u = (Math.cos(a) * c.props.w) / 2,
          v = (Math.sin(a) * c.props.w) / 2;
        out.push([x - u, y - v, x + u, y + v, c]);
      } else if (
        ["link", "beam", "actuator", "crank"].includes(c.type) &&
        !c.S?.broken
      ) {
        const l = Frames.path(c);
        for (let i = 1; i < l.length; i++) out.push([...l[i - 1], ...l[i], c]);
      } else if (c.type === "rfloor") {
        const a = ((c.props.deg ?? 0) * PI) / 180,
          u = (Math.cos(a) * c.props.w) / 2,
          v = (Math.sin(a) * c.props.w) / 2;
        out.push([c.x - u, c.y - v, c.x + u, c.y + v, c]);
      }
    }
    for (const p of parts)
      if (p.type === "ground") out.push([-500, p.props.y, 500, p.props.y, p]);
    return out;
  }
  const area = (P) =>
    P.reduce((s, [x, y], i) => {
      const [u, v] = P[(i + 1) % P.length];
      return s + (x * v - u * y) / 2;
    }, 0);
  const holds = (P, x, y) => {
    let odd = false;
    for (let i = 0, j = P.length - 1; i < P.length; j = i++)
      if (
        P[i][1] > y !== P[j][1] > y &&
        x <
          ((P[j][0] - P[i][0]) * (y - P[i][1])) / (P[j][1] - P[i][1]) + P[i][0]
      )
        odd = !odd;
    return odd;
  };
  let key = null,
    loops = [];
  /** all closed loops, smallest first: {P, A, on: the parts it is made of} */
  function all() {
    const L = lines(),
      now = L.map(
        (l) => l.slice(0, 4).map((v) => v.toFixed(5)) + l[4].id
      ).join();
    if (now === key) return loops;
    key = now;
    loops = [];
    const tol = 0.35 * ckt.u,
      pts = [];
    /** a corner: the one that is there already, if it all but is */
    const at = (x, y) => {
      let k = pts.findIndex((p) => hypot(p[0] - x, p[1] - y) < tol);
      if (k < 0) k = pts.push([x, y]) - 1;
      return k;
    };
    const cuts = L.map(() => [0, 1]);
    for (let i = 0; i < L.length; i++)
      for (let j = i + 1; j < L.length; j++) {
        const [a, b, c, d] = L[i],
          [e, f, g, h] = L[j],
          [ux, uy, vx, vy] = [c - a, d - b, g - e, h - f],
          D = ux * vy - uy * vx,
          [lu, lv] = [hypot(ux, uy), hypot(vx, vy)];
        if (!lu || !lv || abs(D) < 1e-9 * lu * lv) {
          continue;
        }
        const s = ((e - a) * vy - (f - b) * vx) / D,
          r = ((e - a) * uy - (f - b) * ux) / D;
        // a little past an end still meets: walls have thickness
        if (
          s < -tol / lu ||
          s > 1 + tol / lu ||
          r < -tol / lv ||
          r > 1 + tol / lv
        )
          continue;
        cuts[i].push(s);
        cuts[j].push(r);
        at(a + s * ux, b + s * uy); // where two lines cross is the corner, not where one of them ends
      }
    const edges = new Map(); // corner → [corner, part]
    const join = (a, b, c) => {
      if (a === b) return;
      for (const [p, q] of [
        [a, b],
        [b, a],
      ]) {
        const l = edges.get(p) ?? edges.set(p, []).get(p);
        if (!l.some((e) => e[0] === q)) l.push([q, c]);
      }
    };
    L.forEach(([a, b, c, d, who], i) => {
      const s = [...new Set(cuts[i])].sort((x, y) => x - y),
        k = s.map((t) => at(a + t * (c - a), b + t * (d - b)));
      for (let n = 1; n < k.length; n++) join(k[n - 1], k[n], who);
    });
    // what ends in nothing encloses nothing
    for (let gone = true; gone; ) {
      gone = false;
      for (const [p, l] of edges)
        if (l.length < 2) {
          for (const [q] of l)
            edges.set(
              q,
              edges.get(q).filter((e) => e[0] !== p)
            );
          edges.delete(p);
          gone = true;
        }
    }
    const seen = new Set();
    for (const [p, l] of edges)
      for (const [q] of l) {
        if (seen.has(`${p},${q}`)) continue;
        const P = [],
          on = new Set();
        let [a, b] = [p, q];
        for (let n = 0; n < 2000 && !seen.has(`${a},${b}`); n++) {
          seen.add(`${a},${b}`);
          P.push(pts[a]);
          const next = edges.get(b),
            back = atan2(pts[a][1] - pts[b][1], pts[a][0] - pts[b][0]);
          on.add(edges.get(a).find((e) => e[0] === b)[1]);
          // the first way to the right of where it came from: so the loop has its space on the left
          let best = null,
            turn = Infinity;
          for (const [c] of next) {
            const d =
                (back -
                  atan2(pts[c][1] - pts[b][1], pts[c][0] - pts[b][0]) +
                  4 * PI) %
                (2 * PI),
              w = c === a ? 2 * PI : d;
            if (w < turn) [turn, best] = [w, c];
          }
          [a, b] = [b, best];
        }
        const A = area(P);
        if (A > 4 * tol * tol) loops.push({ P, A, on: [...on] });
      }
    loops.sort((a, b) => a.A - b.A);
    return loops;
  }
  /** the closed space round a point, or null */
  const round = (x, y) => all().find((s) => holds(s.P, x, y)) ?? null;
  /** the middle of a space, or where in it there is the most room when that lies outside */
  function middle(S) {
    let [X, Y] = [0, 0];
    S.P.forEach(([x, y], i) => {
      const [u, v] = S.P[(i + 1) % S.P.length],
        k = (x * v - u * y) / (6 * S.A);
      X += (x + u) * k;
      Y += (y + v) * k;
    });
    return holds(S.P, X, Y) ? [X, Y] : null;
  }
  /** four walls round (x, y): pieces like any others */
  function box(x, y, w, h, mat = "steel") {
    const t = 0.1,
      wall = (dx, dy, len, deg) =>
        addComp("wall", +(x + dx).toFixed(4), +(y + dy).toFixed(4), {
          w: +len.toFixed(4),
          deg,
          mat,
          thick: t * 100,
        });
    const out = [
      wall(0, -h / 2, w + t, 0),
      wall(0, h / 2, w + t, 0),
      wall(-w / 2, 0, h, 90),
      wall(w / 2, 0, h, 90),
    ];
    Frames.wire();
    return out;
  }

  // ---------------------------------------------------------------- a click in one
  let down = null;
  window.addEventListener(
    "pointerdown",
    (e) => {
      if (!calcHost.contains(e.target)) return;
      down =
        e.button || ropeDraft || ckt.path.length
          ? null
          : [e.clientX, e.clientY];
    },
    true
  );
  window.addEventListener(
    "pointerup",
    (e) => {
      const d = down;
      down = null;
      if (!d || hypot(e.clientX - d[0], e.clientY - d[1]) > 4) return tidy();
      if (
        e.shiftKey ||
        cdrag ||
        drag ||
        Many.on ||
        document.querySelector(".inhand")
      )
        return;
      const m = toMath(e);
      // something was hit after all
      if (
        hit(e) ||
        ckt.comps.some((c) => c.type !== "vacuum" && inside(c, [m.x, m.y]))
      )
        return;
      choose(m);
    },
    true
  );
  /** the space at a point is chosen: a part of its own from then on, which can be given values */
  function choose(m) {
    const S = round(m.x, m.y);
    if (!S) return tidy();
    let c = ckt.comps.find((c) => c.type === "vacuum" && holds(S.P, c.x, c.y));
    if (!c) {
      const [x, y] = middle(S) ?? [m.x, m.y];
      c = addComp("vacuum", x, y, { P: 101325, free: true });
      c.fresh = true;
    }
    Many.choose([]);
    ckt.sel = new Set([c.id]);
    selected = null;
    tidy();
    renderPanel();
    return c;
  }
  /** a space that was only looked at is a space like any other again */
  function tidy() {
    const gone = ckt.comps.filter(
      (c) =>
        c.fresh &&
        !ckt.sel.has(c.id) &&
        c.props.P === 101325 &&
        !c.props.cool &&
        !Vacuum.contents(c).length
    );
    if (gone.length) ckt.comps = ckt.comps.filter((c) => !gone.includes(c));
  }
  return { all, round, holds, middle, box, choose, lines };
})();
