/*
 * The way of each wire on a sheet. A wire that was given a way keeps it. Every other one goes straight, or with two
 * corners, if nothing is there; and if that would lead through a part, or on top of a wire that it is not joined to, the
 * cheapest way round is looked for (A* over the grid lines, every corner and every crossing costs something). Wires that
 * are joined may share their way.
 *
 * When something moves, only the wires near it are led anew, so the rest of a drawing stays as it is.
 */
const Wiring = (() => {
  const { abs, min, max, hypot } = Math;
  const MOST = 400; // a sheet with more wires than this was drawn by a program, with ways of its own
  const known = new WeakMap(); // sheet → {tick, boxes, ways}
  let tick = 0;
  const CORNER = 2.5,
    CROSS = 1.5,
    ON = 60, // a step along another wire
    CLOSE = 6, // or right beside it
    THROUGH = 200; // or through a part

  /** the box of a part that wires go round, in metres: [x0, x1, y0, y1]; null for what is no obstacle */
  function boxOf(c) {
    if (c.type === "label" || Vacuum.has(c) || Frames.has(c)) return null;
    if (!Circuit.pinsOf(c).length) return null;
    if (Hydro.has(c) && c.type !== "wtank") return null; // pipes are joined from above as well
    let [w, h] = sizeOf(c);
    if ((c.r ?? 0) % 2) [w, h] = [h, w];
    let b = [c.x - w * ckt.u, c.x + w * ckt.u, c.y - h * ckt.u, c.y + h * ckt.u]; // prettier-ignore
    const wide = [...b]; // and with its pins, which nothing should cross either
    // its pins stand free at the edge
    Circuit.pinsOf(c).forEach((_, k) => {
      const [x, y] = pinAt(c, k),
        way = pinWay(c, k),
        face = pinFace(c, k),
        e = 0.2 * ckt.u;
      wide[0] = min(wide[0], x);
      wide[1] = max(wide[1], x);
      wide[2] = min(wide[2], y);
      wide[3] = max(wide[3], y);
      if (way === 1 && face > 0) b[1] = min(b[1], x - e);
      if (way === 1 && face < 0) b[0] = max(b[0], x + e);
      if (way === 2 && face > 0) b[3] = min(b[3], y - e);
      if (way === 2 && face < 0) b[2] = max(b[2], y + e);
    });
    b.wide = wide;
    return b[0] < b[1] && b[2] < b[3] ? b : null;
  }
  /** does a straight piece go through the inside of a box? */
  const cuts = (p, q, b) =>
    min(p[0], q[0]) < b[1] - 1e-6 &&
    max(p[0], q[0]) > b[0] + 1e-6 &&
    min(p[1], q[1]) < b[3] - 1e-6 &&
    max(p[1], q[1]) > b[2] + 1e-6;
  /** do two straight pieces lie on each other, or nearly? */
  function lies(p, q, r, s, near) {
    for (const i of [0, 1]) {
      const j = 1 - i;
      if (abs(p[j] - q[j]) > 1e-6 || abs(r[j] - s[j]) > 1e-6) continue;
      if (abs(p[j] - r[j]) > near) continue;
      if (min(max(p[i], q[i]), max(r[i], s[i])) - max(min(p[i], q[i]), min(r[i], s[i])) > 1e-6) return true; // prettier-ignore
    }
    return false;
  }
  /** which wires are joined: a number for each net of the sheet */
  function nets(s) {
    const up = new Map(),
      top = (k) => {
        while (up.has(k)) k = up.get(k);
        return k;
      };
    for (const [a, b] of s.wires) {
      const A = top(a.join(".")),
        B = top(b.join("."));
      if (A !== B) up.set(A, B);
    }
    return (W) => top(W[0].join("."));
  }
  /** the cheapest way from a to b */
  function find(a, b, wa, wb, fa, fb, boxes, others) {
    const u = ckt.u,
      room = 5 * u;
    let x0 = min(a[0], b[0]) - room,
      x1 = max(a[0], b[0]) + room,
      y0 = min(a[1], b[1]) - room,
      y1 = max(a[1], b[1]) + room;
    for (const o of boxes)
      if (o[0] < x1 && o[1] > x0 && o[2] < y1 && o[3] > y0) {
        x0 = min(x0, o[0] - 2 * u);
        x1 = max(x1, o[1] + 2 * u);
        y0 = min(y0, o[2] - 2 * u);
        y1 = max(y1, o[3] + 2 * u);
      }
    const step = max(u, max(x1 - x0, y1 - y0) / 70);
    const lines = (lo, hi, own) => {
      const v = [...own];
      for (let x = Math.ceil(lo / step) * step; x <= hi; x += step)
        if (own.every((o) => abs(o - x) > 0.3 * step)) v.push(x);
      return Float64Array.from(v).sort();
    };
    const X = lines(x0, x1, a[0] === b[0] ? [a[0]] : [a[0], b[0]]),
      Y = lines(y0, y1, a[1] === b[1] ? [a[1]] : [a[1], b[1]]),
      n = X.length,
      m = Y.length;
    // what a step to the right (H) and one up (V) costs from each crossing of the lines
    const H = new Float64Array(n * m),
      V = new Float64Array(n * m),
      at = (i, j) => j * n + i;
    for (let j = 0; j < m; j++)
      for (let i = 0; i < n; i++) {
        H[at(i, j)] = i + 1 < n ? (X[i + 1] - X[i]) / u : Infinity;
        V[at(i, j)] = j + 1 < m ? (Y[j + 1] - Y[j]) / u : Infinity;
      }
    for (const o of boxes)
      for (let j = 0; j < m; j++)
        for (let i = 0; i < n; i++) {
          const p = [X[i], Y[j]];
          if (i + 1 < n && cuts(p, [X[i + 1], Y[j]], o)) H[at(i, j)] += THROUGH; // prettier-ignore
          else if (i + 1 < n && cuts(p, [X[i + 1], Y[j]], o.wide)) H[at(i, j)] += 9; // prettier-ignore
          else if (i + 1 < n && cuts(p, [X[i + 1], Y[j]], [o[0], o[1], o[2] - 0.7 * u, o[3] + 0.7 * u])) H[at(i, j)] += 3; // prettier-ignore
          if (j + 1 < m && cuts(p, [X[i], Y[j + 1]], o)) V[at(i, j)] += THROUGH; // prettier-ignore
          else if (j + 1 < m && cuts(p, [X[i], Y[j + 1]], o.wide)) V[at(i, j)] += 9; // prettier-ignore
          else if (j + 1 < m && cuts(p, [X[i], Y[j + 1]], [o[0] - 0.7 * u, o[1] + 0.7 * u, o[2], o[3]])) V[at(i, j)] += 3; // prettier-ignore
        }
    for (const [p, q] of others) {
      const flat = abs(p[1] - q[1]) < 1e-6,
        [A, B, C] = flat ? [min(p[0], q[0]), max(p[0], q[0]), p[1]] : [min(p[1], q[1]), max(p[1], q[1]), p[0]], // prettier-ignore
        [L, K] = flat ? [X, Y] : [Y, X],
        along = flat ? H : V,
        over = flat ? V : H,
        id = (l, k) => (flat ? at(l, k) : at(k, l));
      for (let k = 0; k < K.length; k++) {
        const d = abs(K[k] - C);
        if (d < 0.75 * u)
          for (let l = 0; l + 1 < L.length; l++)
            if (L[l] < B - 1e-6 && L[l + 1] > A + 1e-6)
              along[id(l, k)] += d < 0.35 * u ? ON : CLOSE;
        if (k + 1 < K.length && K[k] <= C && K[k + 1] > C)
          for (let l = 0; l < L.length; l++)
            if (L[l] >= A - 1e-6 && L[l] <= B + 1e-6)
              // a crossing right at its end or corner looks like a joint
              over[id(l, k)] += min(L[l] - A, B - L[l]) < 0.3 * u ? 12 : CROSS;
      }
    }
    // states: a crossing and the direction we came in: 0 right, 1 up, 2 left, 3 down
    const N = n * m * 4,
      cost = new Float64Array(N).fill(Infinity),
      from = new Int32Array(N).fill(-1),
      heap = [];
    const put = (c, s) => {
      let i = heap.push([c, s]) - 1;
      while (i) {
        const p = (i - 1) >> 1;
        if (heap[p][0] <= heap[i][0]) break;
        [heap[p], heap[i]] = [heap[i], heap[p]];
        i = p;
      }
    };
    const take = () => {
      const top = heap[0],
        last = heap.pop();
      if (heap.length) {
        heap[0] = last;
        for (let i = 0; ; ) {
          let c = 2 * i + 1;
          if (c >= heap.length) break;
          if (c + 1 < heap.length && heap[c + 1][0] < heap[c][0]) c++;
          if (heap[i][0] <= heap[c][0]) break;
          [heap[c], heap[i]] = [heap[i], heap[c]];
          i = c;
        }
      }
      return top;
    };
    const near = (L, v) => L.reduce((s, x, i) => (abs(x - v) < abs(L[s] - v) ? i : s), 0); // prettier-ignore
    const ia = near(X, a[0]),
      ja = near(Y, a[1]),
      ib = near(X, b[0]),
      jb = near(Y, b[1]),
      far = (i, j) => (abs(X[i] - X[ib]) + abs(Y[j] - Y[jb])) / u;
    /** what it costs to leave a pin, or to come to it, in a direction */
    const leave = (way, face, d) => {
      if (!way) return 0;
      if ((d % 2 === 0 ? 1 : 2) !== way) return 5;
      return face && face !== (d < 2 ? 1 : -1) ? 20 : 0;
    };
    for (let d = 0; d < 4; d++) {
      const s = at(ia, ja) * 4 + d;
      cost[s] = leave(wa, fa, d);
      put(cost[s] + far(ia, ja), s);
    }
    let end = -1;
    while (heap.length) {
      const [f, s] = take(),
        d = s % 4,
        v = (s - d) / 4,
        i = v % n,
        j = (v - i) / n;
      if (end >= 0 && f >= cost[end]) break;
      if (f > cost[s] + far(i, j) + 1e-9) continue;
      for (let e = 0; e < 4; e++) {
        if ((e + 2) % 4 === d) continue;
        const i2 = i + (e === 0) - (e === 2),
          j2 = j + (e === 1) - (e === 3);
        if (i2 < 0 || j2 < 0 || i2 >= n || j2 >= m) continue;
        if (e !== d && i === ia && j === ja) continue; // it left the pin another way
        let c = cost[s] + (e === d ? 0 : CORNER) + (e % 2 ? V[at(i, min(j, j2))] : H[at(min(i, i2), j)]); // prettier-ignore
        const last = i2 === ib && j2 === jb;
        if (last) c += leave(wb, fb, (e + 2) % 4);
        const t = at(i2, j2) * 4 + e;
        if (c >= cost[t] - 1e-9) continue;
        cost[t] = c;
        from[t] = s;
        if (last) {
          if (end < 0 || c < cost[end]) end = t;
        } else put(c + far(i2, j2), t);
      }
    }
    if (end < 0) return null;
    const out = [];
    for (let s = end; s >= 0; s = from[s]) {
      const v = s >> 2,
        i = v % n;
      out.push([X[i], Y[(v - i) / n]]);
    }
    out.reverse();
    out[0] = a;
    out[out.length - 1] = b;
    // only the corners
    return out.filter((p, i) => {
      if (!i || i === out.length - 1) return true;
      const o = out[i - 1],
        r = out[i + 1];
      return !((abs(o[0] - p[0]) < 1e-9 && abs(p[0] - r[0]) < 1e-9) || (abs(o[1] - p[1]) < 1e-9 && abs(p[1] - r[1]) < 1e-9)); // prettier-ignore
    });
  }
  const pieces = (way) => way.slice(1).map((q, i) => [way[i], q]);
  /** brings the ways of a sheet up to date with where its parts are */
  function look(s) {
    let K = known.get(s);
    if (K?.tick === tick && K.n === s.wires.length) return K;
    const was = K ?? { boxes: new Map(), ways: new Map() },
      boxes = new Map(),
      moved = [];
    K = { tick, n: s.wires.length, boxes, ways: new Map() };
    known.set(s, K);
    // a loose part in the hand may be meant to go into a wire: that one waits for it
    const held = typeof cdrag !== "undefined" ? cdrag?.c : null,
      loose = held && !s.wires.some((W) => W[0][0] === held.id || W[1][0] === held.id); // prettier-ignore
    for (const c of s.comps) {
      const b = loose && c === held ? null : boxOf(c);
      if (b) boxes.set(c.id, b);
      const o = was.boxes.get(c.id);
      if (o ? !b || b.some((v, i) => abs(v - o[i]) > 1e-9) : b)
        moved.push(...[o, b].filter(Boolean));
    }
    for (const [id, o] of was.boxes) if (!boxes.has(id)) moved.push(o);
    const all = [...boxes.values()],
      net = nets(s),
      todo = [],
      done = []; // {net, pieces}
    for (const W of s.wires) {
      const plain = straight(W, s);
      if (!plain) continue;
      if (W[2] !== undefined) {
        K.ways.set(W, plain);
        done.push([net(W), pieces(plain)]);
        continue;
      }
      const old = was.ways.get(W),
        a = plain[0],
        b = plain[plain.length - 1],
        still = (p, q) => hypot(p[0] - q[0], p[1] - q[1]) < 1e-9;
      if (old && still(old[0], a) && still(old[old.length - 1], b)) {
        const xs = old.map((p) => p[0]),
          ys = old.map((p) => p[1]),
          e = 1.5 * ckt.u,
          by = [min(...xs) - e, max(...xs) + e, min(...ys) - e, max(...ys) + e];
        if (
          !moved.some(
            (o) => o[0] < by[1] && o[1] > by[0] && o[2] < by[3] && o[3] > by[2]
          )
        ) {
          // prettier-ignore
          K.ways.set(W, old);
          done.push([net(W), pieces(old)]);
          continue;
        }
      }
      todo.push([W, plain, abs(a[0] - b[0]) + abs(a[1] - b[1])]);
    }
    todo.sort((p, q) => p[2] - q[2]);
    for (const [W, plain] of todo) {
      const mine = net(W),
        others = done.filter(([k]) => k !== mine).flatMap(([, p]) => p),
        ok = pieces(plain).every(
          ([p, q]) =>
            !all.some((b) => cuts(p, q, b.wide)) &&
            !others.some(([r, t]) => lies(p, q, r, t, 0.35 * ckt.u))
        );
      let way = plain;
      if (!ok) {
        const [a, b] = W,
          A = compBy(a[0], s),
          B = compBy(b[0], s);
        way = find(plain[0], plain[plain.length - 1], pinWay(A, a[1]), pinWay(B, b[1]), pinFace(A, a[1]), pinFace(B, b[1]), all, others) ?? plain; // prettier-ignore
      }
      K.ways.set(W, way);
      done.push([mine, pieces(way)]);
    }
    return K;
  }
  /** the way of a wire, or null where it has none of its own */
  function way(W, s) {
    if (s.kit || s.wires.length > MOST || W[2] !== undefined) return null;
    const p = look(s).ways.get(W);
    if (!p) return null;
    // something may have moved since the last picture
    const a = pinAt(compBy(W[0][0], s), W[0][1]),
      b = pinAt(compBy(W[1][0], s), W[1][1]),
      e = p[p.length - 1];
    return hypot(p[0][0] - a[0], p[0][1] - a[1]) + hypot(e[0] - b[0], e[1] - b[1]) < 1e-9 ? p : null; // prettier-ignore
  }
  return {
    way,
    next: () => tick++,
    boxOf,
    cuts,
    lies,
    nets,
    pieces,
    known,
  };
})();
