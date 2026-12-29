"use strict";
var MechEngine = (() => {
  var __defProp = Object.defineProperty;
  var __getOwnPropDesc = Object.getOwnPropertyDescriptor;
  var __getOwnPropNames = Object.getOwnPropertyNames;
  var __hasOwnProp = Object.prototype.hasOwnProperty;
  var __export = (target, all) => {
    for (var name in all)
      __defProp(target, name, { get: all[name], enumerable: true });
  };
  var __copyProps = (to, from, except, desc) => {
    if ((from && typeof from === "object") || typeof from === "function") {
      for (let key of __getOwnPropNames(from))
        if (!__hasOwnProp.call(to, key) && key !== except)
          __defProp(to, key, {
            get: () => from[key],
            enumerable:
              !(desc = __getOwnPropDesc(from, key)) || desc.enumerable,
          });
    }
    return to;
  };
  var __toCommonJS = (mod) =>
    __copyProps(__defProp({}, "__esModule", { value: true }), mod);

  // docs/mockups/mechanics-builder/index.ts
  var mechanics_builder_exports = {};
  __export(mechanics_builder_exports, {
    Atoms: () => atoms_exports,
    BARS: () => BARS,
    Board: () => Board,
    COMPS: () => COMPS,
    DD: () => dd_exports,
    Element: () => Element,
    Expr: () => Expr,
    FAR: () => FAR,
    FrameBody: () => FrameBody,
    Frames: () => Frames,
    JOINT_PROPS: () => JOINT_PROPS,
    MAG_CORE: () => MAG_CORE,
    MESH: () => MESH,
    Matter: () => matter_exports,
    OMEGA: () => OMEGA,
    PARTS: () => PARTS,
    PulleyWatch: () => PulleyWatch,
    ROPE_K: () => ROPE_K,
    STILL: () => STILL,
    STOCK: () => STOCK,
    accel: () => accel,
    add: () => add2,
    airTerms: () => airTerms,
    axleEnd: () => axleEnd,
    ballOf: () => ballOf,
    beyondDesmos: () => beyondDesmos,
    beyondFrames: () => beyondFrames,
    beyondLinear: () => beyondLinear,
    blockSize: () => blockSize,
    bobSize: () => bobSize,
    circuitStep: () => circuitStep,
    closest: () => closest,
    compile: () => compile,
    contactNumbers: () => contactNumbers,
    contactTerms: () => contactTerms,
    cos: () => cos,
    curveOf: () => curveOf,
    d: () => d,
    ddCholeskySolve: () => ddCholeskySolve,
    ddGBS: () => ddGBS,
    ddModes: () => ddModes,
    ddRest: () => ddRest,
    derive: () => derive,
    desmosRows: () => desmosRows,
    dq: () => dq,
    dryForces: () => dryForces,
    dryNumbers: () => dryNumbers,
    dryRoom: () => dryRoom,
    dt: () => dt,
    fastest: () => fastest,
    fitStroke: () => fitStroke,
    fr: () => fr,
    frameRows: () => frameRows,
    gapOf: () => gapOf,
    gearTrains: () => gearTrains,
    halfSize: () => halfSize,
    hang: () => hang,
    heading: () => heading,
    heightAt: () => heightAt,
    hitDamping: () => hitDamping,
    impact: () => impact,
    impulse: () => impulse,
    independent: () => independent,
    isBarType: () => isBarType,
    isCompType: () => isCompType,
    isHold: () => isHold,
    isStock: () => isStock,
    isStuffed: () => isStuffed,
    joiner: () => joiner,
    junction: () => junction,
    keepWound: () => keepWound,
    latex: () => latex,
    lossFor: () => lossFor,
    modes: () => modes,
    mul: () => mul2,
    near: () => near,
    neg: () => neg2,
    num: () => num,
    numeric: () => numeric,
    piecesOf: () => piecesOf,
    pressed: () => pressed,
    program: () => program,
    pulleyRange: () => pulleyRange,
    regear: () => regear,
    rk4: () => rk4,
    rotorInertia: () => rotorInertia,
    scale: () => scale,
    seatGear: () => seatGear,
    sin: () => sin,
    slip: () => slip,
    solidOf: () => solidOf,
    solve: () => solve,
    sq: () => sq,
    stepsFor: () => stepsFor,
    stretches: () => stretches,
    sub: () => sub2,
    sym: () => sym,
    teethOf: () => teethOf,
    toothAngles: () => toothAngles,
    trace: () => trace,
    trainOf: () => trainOf,
    triangular: () => triangular,
    winchTerms: () => winchTerms,
    within: () => within,
  });

  // src/mechanics/curve.ts
  var FAR = 1e5;
  var FLAT = 1e-5;
  var minus = (a2, b) => [a2[0] - b[0], a2[1] - b[1]];
  var dot = (a2, b) => a2[0] * b[0] + a2[1] * b[1];
  var unit = (a2) => {
    const l = Math.hypot(a2[0], a2[1]) || 1;
    return [a2[0] / l, a2[1] / l];
  };
  var around = (a2, b) => ({
    mid: [(a2[0] + b[0]) / 2, (a2[1] + b[1]) / 2],
    reach: Math.hypot(b[0] - a2[0], b[1] - a2[1]) / 2 + 1e-9,
  });
  var straight = (a2, b) => {
    const d2 = minus(b, a2);
    return {
      ...{ a: a2, b, r: 0, u: unit(d2), length: Math.hypot(...d2) },
      ...{ c: a2, from: 0, turn: 0, corner: false, ...around(a2, b) },
    };
  };
  function arc(p, t, q) {
    const s = minus(q, p);
    const n = [-t[1], t[0]];
    const far = dot(s, s);
    const side = dot(n, s);
    if (Math.abs(side) < 4 * FLAT && dot(t, s) > 0) return straight(p, q);
    const k = (2 * side) / far;
    const c = [p[0] + n[0] / k, p[1] + n[1] / k];
    const turn = 2 * Math.atan2(side, dot(t, s));
    return {
      ...{ a: p, b: q, r: Math.abs(1 / k), c, turn, corner: false },
      ...{ u: t, length: Math.abs(turn / k) },
      from: Math.atan2(p[1] - c[1], p[0] - c[0]),
      ...(Math.abs(turn) < Math.PI
        ? around(p, q)
        : { mid: c, reach: Math.abs(1 / k) + 1e-9 }),
    };
  }
  var reversed = (s) =>
    s.r
      ? { ...s, a: s.b, b: s.a, from: s.from + s.turn, turn: -s.turn }
      : straight(s.b, s.a);
  function pair(p, t, q, u) {
    const v = minus(q, p);
    const bend = 2 * (1 - dot(t, u));
    const along = dot(v, t) + dot(v, u);
    const d2 =
      bend < 1e-9
        ? dot(v, v) / (2 * along)
        : (Math.sqrt(along * along + bend * dot(v, v)) - along) / bend;
    if (!(d2 > 0) || !Number.isFinite(d2)) return [straight(p, q)];
    const m2 = [
      (p[0] + q[0] + d2 * (t[0] - u[0])) / 2,
      (p[1] + q[1] + d2 * (t[1] - u[1])) / 2,
    ];
    const out = [arc(p, t, m2), reversed(arc(q, [-u[0], -u[1]], m2))];
    return out.every((s) => !s.r) &&
      Math.abs(dot([-t[1], t[0]], v)) < 4 * FLAT &&
      dot(t, v) > 0
      ? [straight(p, q)]
      : out;
  }
  function through(points) {
    const n = points.length;
    if (n === 2) return [straight(points[0], points[1])];
    const t = points.map((_, i) =>
      unit(minus(points[Math.min(n - 1, i + 1)], points[Math.max(0, i - 1)]))
    );
    const mirror = (a2, b, u) => {
      const w = unit(minus(b, a2));
      const k = 2 * dot(w, u);
      return unit([k * w[0] - u[0], k * w[1] - u[1]]);
    };
    t[0] = mirror(points[0], points[1], t[1]);
    t[n - 1] = mirror(points[n - 2], points[n - 1], t[n - 2]);
    return points
      .slice(1)
      .flatMap((q, i) => pair(points[i], t[i], q, t[i + 1]));
  }
  function heading(s, end) {
    if (!s.r) return s.u;
    const a2 = s.from + (end ? s.turn : 0);
    const k = Math.sign(s.turn);
    return [-k * Math.sin(a2), k * Math.cos(a2)];
  }
  var known = /* @__PURE__ */ new WeakMap();
  function curveOf(line, before = false, after = false) {
    const key = `${before}${after}`;
    const was = known.get(line);
    if (was?.key === key) return was.arcs;
    const arcs = [];
    let part = [];
    const close = () => {
      if (part.length > 1)
        through(part).forEach((s, i) =>
          arcs.push(i ? s : { ...s, corner: arcs.length > 0 })
        );
    };
    for (const p of line) {
      const last = part[part.length - 1];
      if (part.length && last[0] === p[0] && last[1] === p[1]) {
        close();
        part = [];
      }
      part.push(p);
    }
    close();
    if (arcs.length && before) {
      const u = heading(arcs[0], false);
      const [{ a: a2 }] = arcs;
      arcs.unshift(straight([a2[0] - FAR * u[0], a2[1] - FAR * u[1]], a2));
    }
    if (arcs.length && after) {
      const { b } = arcs[arcs.length - 1];
      const u = heading(arcs[arcs.length - 1], true);
      arcs.push(straight(b, [b[0] + FAR * u[0], b[1] + FAR * u[1]]));
    }
    known.set(line, { key, arcs });
    return arcs;
  }
  function stretches(curve, R) {
    const out = [];
    let run = [];
    const next = () => {
      if (run.length) out.push(run);
      run = [];
    };
    for (const s of curve) {
      if (s.corner) next();
      if (s.r > 0 && s.r < 1.1 * R) {
        const half2 = s.turn / 2;
        const m2 = at(s, half2);
        run.push({ ...s, b: m2, turn: half2, length: s.length / 2 });
        next();
        run.push({
          ...{ ...s, a: m2, from: s.from + half2 },
          ...{ turn: half2, length: s.length / 2 },
        });
      } else run.push(s);
    }
    next();
    return out;
  }
  var at = (s, turn) => [
    s.c[0] + s.r * Math.cos(s.from + turn),
    s.c[1] + s.r * Math.sin(s.from + turn),
  ];
  var TAU = 2 * Math.PI;
  function within(from, turn, a2) {
    let d2 = turn > 0 ? a2 - from : from - a2;
    d2 -= TAU * Math.floor(d2 / TAU);
    return d2 <= Math.abs(turn);
  }
  var near = {
    wall: false,
    x: 0,
    y: 0,
    o: 0,
    r: 0,
    inside: false,
    d: 0,
  };
  function closest(run, x, y) {
    near.d = Infinity;
    const end = (p) => {
      const d2 = Math.hypot(x - p[0], y - p[1]);
      if (d2 >= near.d) return;
      near.d = d2;
      near.wall = near.inside = false;
      [near.x, near.y] = p;
      near.r = 0;
    };
    for (const s of run) {
      const mx = x - s.mid[0];
      const my = y - s.mid[1];
      if (Math.sqrt(mx * mx + my * my) - s.reach > near.d) continue;
      if (!s.r) {
        const [ux, uy] = s.u;
        const dx2 = x - s.a[0];
        const dy2 = y - s.a[1];
        const t = dx2 * ux + dy2 * uy;
        if (t < 0) end(s.a);
        else if (t > s.length) end(s.b);
        else {
          const side = dy2 * ux - dx2 * uy;
          const d2 = Math.abs(side);
          if (d2 >= near.d) continue;
          const k = side < 0 ? -1 : 1;
          near.d = d2;
          near.wall = true;
          near.x = -k * uy;
          near.y = k * ux;
          near.o = near.x * s.a[0] + near.y * s.a[1];
        }
        continue;
      }
      const dx = x - s.c[0];
      const dy = y - s.c[1];
      if (within(s.from, s.turn, Math.atan2(dy, dx))) {
        const far = Math.hypot(dx, dy);
        const d2 = Math.abs(far - s.r);
        if (d2 >= near.d) continue;
        near.d = d2;
        near.wall = false;
        [near.x, near.y] = s.c;
        near.r = s.r;
        near.inside = far < s.r;
      } else {
        end(s.a);
        end(s.b);
      }
    }
    return near;
  }
  function heightAt(curve, x, y) {
    let best = -Infinity;
    const put2 = (h) => {
      if (h <= y && h > best) best = h;
    };
    for (const s of curve) {
      if (!s.r) {
        const t = (x - s.a[0]) / (s.b[0] - s.a[0]);
        if (t >= 0 && t <= 1)
          put2(
            Math.abs(s.u[1]) < 1e-15 ? s.a[1] : s.a[1] + t * (s.b[1] - s.a[1])
          );
        continue;
      }
      const dx = x - s.c[0];
      if (Math.abs(dx) > s.r) continue;
      const h = Math.sqrt(s.r * s.r - dx * dx);
      for (const dy of [h, -h])
        if (within(s.from, s.turn, Math.atan2(dy, dx))) put2(s.c[1] + dy);
    }
    return best;
  }
  function trace(curve, most = 0.12) {
    const out = [];
    for (const s of curve) {
      const steps = s.r ? Math.max(1, Math.ceil(Math.abs(s.turn) / most)) : 1;
      if (!out.length) out.push([s.a]);
      const line = out[out.length - 1];
      for (let i = 1; i < steps; i++) line.push(at(s, (s.turn * i) / steps));
      line.push(s.b);
    }
    return out;
  }
  function off(p, a2, b) {
    const u = minus(b, a2);
    const l2 = dot(u, u);
    const t = l2 ? Math.min(1, Math.max(0, dot(minus(p, a2), u) / l2)) : 0;
    return Math.hypot(p[0] - a2[0] - t * u[0], p[1] - a2[1] - t * u[1]);
  }
  function fewer(points, eps) {
    const [a2] = points;
    const b = points[points.length - 1];
    let far = 0;
    let k = 0;
    for (let i = 1; i < points.length - 1; i++) {
      const d2 = off(points[i], a2, b);
      if (d2 > far) [far, k] = [d2, i];
    }
    if (far <= eps) return [a2, b];
    return [
      ...fewer(points.slice(0, k + 1), eps).slice(0, -1),
      ...fewer(points.slice(k), eps),
    ];
  }
  function follow(line, eps) {
    const kept = new Set(fewer(line, 0.5 * eps));
    for (let pass = 0; pass < 12; pass++) {
      const curve = curveOf(line.filter((p) => kept.has(p)));
      let worst = 0.7 * eps;
      let add3;
      const before = kept.size;
      for (const p of line) {
        if (kept.has(p)) {
          if (add3) kept.add(add3);
          [worst, add3] = [0.7 * eps, void 0];
          continue;
        }
        const { d: d2 } = closest(curve, p[0], p[1]);
        if (d2 > worst) [worst, add3] = [d2, p];
      }
      if (kept.size === before) break;
    }
    return line.filter((p) => kept.has(p));
  }
  function evenly(points, step) {
    const out = [points[0]];
    let [[px, py]] = points;
    let left = step;
    for (const [x, y] of points.slice(1)) {
      let d2 = Math.hypot(x - px, y - py);
      while (d2 >= left && d2 > 0) {
        px += ((x - px) * left) / d2;
        py += ((y - py) * left) / d2;
        out.push([px, py]);
        d2 = Math.hypot(x - px, y - py);
        left = step;
      }
      left -= d2;
      [px, py] = [x, y];
    }
    const last = points[points.length - 1];
    const end = out[out.length - 1];
    if (Math.hypot(last[0] - end[0], last[1] - end[1]) > step / 2 || !out[1])
      out.push([last[0], last[1]]);
    else out[out.length - 1] = [last[0], last[1]];
    return out;
  }
  function fitStroke(stroke, eps) {
    if (stroke.length < 2) return void 0;
    const p = evenly(stroke, eps);
    const n = p.length;
    if (n < 5) return void 0;
    const W = 5;
    const bend = p.map((_, i) => {
      if (i < 3 || i > n - 4) return 0;
      const a2 = unit(minus(p[i], p[Math.max(0, i - W)]));
      const b = unit(minus(p[Math.min(n - 1, i + W)], p[i]));
      return Math.acos(Math.min(1, Math.max(-1, dot(a2, b))));
    });
    const corners = [0];
    for (let i = 1; i < n - 1; i++) {
      if (bend[i] < 0.96 || i - corners[corners.length - 1] < 3) continue;
      let top = true;
      for (let j = Math.max(0, i - W); j <= Math.min(n - 1, i + W); j++)
        if (bend[j] > bend[i] || (bend[j] === bend[i] && j < i)) top = false;
      if (top) corners.push(i);
    }
    corners.push(n - 1);
    return corners.slice(1).flatMap((to, k) => {
      let part = p.slice(corners[k], to + 1);
      for (let pass = 0; pass < 6; pass++)
        part = part.map((q, i) =>
          i && i < part.length - 1
            ? [
                (part[i - 1][0] + 2 * q[0] + part[i + 1][0]) / 4,
                (part[i - 1][1] + 2 * q[1] + part[i + 1][1]) / 4,
              ]
            : q
        );
      return follow(part, eps);
    });
  }

  // src/mechanics/contact.ts
  var OMEGA = 600;
  var STICK = 2e3;
  var P0 = 2e-5;
  var ROPE_K = 6e4;
  var solved = /* @__PURE__ */ new Map();
  var asked = NaN;
  var told = 0;
  function hitDamping(e) {
    return e === asked ? told : (told = findDamping((asked = e)));
  }
  function findDamping(e) {
    if (e >= 1) return 0;
    e = Math.max(0.01, e);
    let a2 = solved.get(e);
    if (a2 !== void 0) return a2;
    let lo = 1e-9;
    let hi = 1 / e - 1e-12;
    for (let i = 0; i < 100; i++) {
      a2 = (lo + hi) / 2;
      const f = a2 - Math.log1p(a2) + e * a2 + Math.log1p(-e * a2);
      if (f > 0) lo = a2;
      else hi = a2;
    }
    solved.set(e, a2);
    return a2;
  }
  var dampOf = (e, v0, pen, omega) =>
    Math.min(hitDamping(e) / Math.max(V_REST, v0), 8 / (omega * pen));
  var LYING = 1e-3;
  var lying = (s) => (s.sector ? 0.04 : LYING);
  var round = 0;
  function enter(s, gap2, closing) {
    s.armed = true;
    s.sunk = gap2;
    const { joint } = s;
    const { by } = joint ?? {};
    if (closing !== null) s.v0 = Math.max(0, closing);
    if (!by || by === s || round - joint.at > 1) return;
    if (Math.abs(gap2 - joint.g) > 0.01) return;
    s.sunk = joint.sunk;
    s.v0 = by.v0;
    s.hit = joint.hit && { ...joint.hit };
  }
  function note(s, joint, gap2) {
    joint.by = s;
    joint.sunk = s.sunk ?? 0;
    joint.g = gap2 + joint.sunk;
    joint.at = round;
    joint.hit = s.hit;
  }
  var rise = (s, gap2) => (s.sunk = Math.min(0, Math.max(s.sunk, gap2)));
  var faces = (s, x, y) =>
    within(s.sector.from, s.sector.sweep, Math.atan2(-y, -x) + (s.tilt ?? 0));
  var HIT = 3e-4;
  function pastEnd(s, x, y, gap2) {
    const { from, sweep, open } = s.sector;
    if (!open || !s.hit || gap2 - (s.sunk ?? 0) > -HIT) return false;
    const a2 = Math.atan2(-y, -x) + (s.tilt ?? 0);
    let d2 = sweep > 0 ? a2 - from : from - a2;
    d2 -= 2 * Math.PI * Math.floor(d2 / (2 * Math.PI));
    const over = d2 - Math.abs(sweep);
    const under = 2 * Math.PI - d2;
    return Math.min(over, under) < 0.3 && open[under < over ? 0 : 1];
  }
  var V_REST = 0.05;
  function normal(A2, gap2, rate, m2, e, v0, omega = OMEGA) {
    const pen = A2.sub(A2.c(0), gap2);
    const spring = A2.mul(A2.c(m2 * omega * omega), pen);
    let N = A2.mul(
      spring,
      A2.sub(A2.c(1), A2.mul(A2.c(dampOf(e, v0, A2.n(pen), omega)), rate))
    );
    if (A2.n(N) < 0) N = A2.c(0);
    return [
      N,
      A2.mul(A2.c(0.5), A2.mul(spring, pen)),
      A2.mul(A2.sub(spring, N), rate),
    ];
  }
  var rub = (A2, mu, N, v, m2) => {
    const F2 = A2.mul(A2.c(mu), N);
    const vs = A2.add(A2.div(F2, A2.c(m2 * STICK)), A2.c(1e-6));
    return A2.mul(F2, A2.div(v, A2.sqrt(A2.add(A2.mul(v, v), A2.mul(vs, vs)))));
  };
  var impact = {
    /** of the last step: the time its substeps did not reach (index.html goes on from there) */
    left: 0,
    h: 1 / 2880,
    near: false,
    firm: false,
    /** something moves so fast that a step could carry it past a surface */
    fast: false,
    /** the longest next step that lands no fast body deep inside another, s */
    most: Infinity,
    /** what has just hit, for whoever wants to know (the graphs); null: nobody does */
    log: null,
    /** the same for the sound of it (acoustics.js); it only listens */
    heard: null,
  };
  var deepest = (s) => {
    const size = s.R + (s.box ? Math.min(s.box[0], s.box[1]) : 0);
    return size > 0 ? Math.min(0.08, 0.4 * size) : 0.04;
  };
  var stiffness = (s) => Math.max(s.hard ?? OMEGA, (s.v0 ?? 0) / deepest(s));
  var approach = (s, gap2, closing) => {
    const d2 = deepest(s);
    if (closing > OMEGA * d2)
      impact.most = Math.min(
        impact.most,
        Math.max(0.9 * gap2, 0.05 * d2) / closing
      );
  };
  var soon = (gap2, closing) => {
    if (Math.abs(closing) > V_REST && gap2 < 3 * Math.abs(closing) * impact.h)
      impact.near = true;
  };
  function gapOf(s, dx, dy, tilt = s.tilt) {
    if (s.run) return closest(s.run, dx, dy).d - s.R;
    if (s.sector) {
      const { from, sweep } = s.sector;
      const l = Math.hypot(dx, dy);
      const a2 = Math.atan2(-dy, -dx) + (tilt ?? 0);
      const end = (b) =>
        Math.sqrt(
          Math.max(0, l * l + s.R * s.R - 2 * l * s.R * Math.cos(a2 - b))
        );
      return (
        (within(from, sweep, a2)
          ? Math.abs(l - s.R)
          : Math.min(end(from), end(from + sweep))) - Math.hypot(...s.box)
      );
    }
    if (s.long) dy = dy > 0 ? dy : Math.min(0, dy + s.span);
    if (s.box) {
      dx = Math.sign(dx) * Math.max(0, Math.abs(dx) - s.box[0]);
      dy = Math.sign(dy) * Math.max(0, Math.abs(dy) - s.box[1]);
    }
    if (s.n) return s.n[0] * dx + s.n[1] * dy - s.R;
    const g = Math.sqrt(dx * dx + dy * dy) - s.R;
    return s.inside ? -g : g;
  }
  function contactTerms(A2, list, vals, w, rest, places, need2) {
    round++;
    let U = A2.c(0);
    let lost = A2.c(0);
    let off2 = 0;
    for (let k = 0; k < list.length; k++) {
      const s = list[k];
      const at2 = places ? places[k] : off2;
      off2 += 2 + 2 * s.deps.length;
      let dx = vals[at2];
      let dy = vals[at2 + 1];
      let nx, ny, gap2;
      let wall = s.n;
      let { R } = s;
      let { inside } = s;
      if (s.run) {
        const f = closest(s.run, A2.n(dx), A2.n(dy));
        if (f.wall) {
          wall = [f.x, f.y];
          R += f.o;
        } else {
          dx = A2.sub(dx, A2.c(f.x));
          dy = A2.sub(dy, A2.c(f.y));
          ({ inside } = f);
          R = f.inside ? f.r - R : f.r + R;
        }
      }
      const outside2 = !s.sector || A2.n(dx) ** 2 + A2.n(dy) ** 2 > R * R;
      if (s.solid) {
        const [x, y] = [A2.n(dx), A2.n(dy)];
        const [a2, b] = s.box;
        const [u2, v] = [a2 - Math.abs(x), b - Math.abs(y)];
        if (u2 >= 0 && v >= 0) {
          wall = u2 < v ? [x < 0 ? -1 : 1, 0] : [0, y < 0 ? -1 : 1];
          R += u2 < v ? a2 : b;
        }
      }
      if (s.box && !wall) {
        const near2 = (x, h) => {
          const v = A2.n(x);
          return v > h
            ? A2.sub(x, A2.c(h))
            : v < -h
              ? A2.add(x, A2.c(h))
              : A2.mul(x, A2.c(0));
        };
        dx = near2(dx, s.box[0]);
        dy = near2(dy, s.box[1]);
        if (A2.n(dx) === 0 && A2.n(dy) === 0) {
          s.armed = false;
          continue;
        }
      }
      let past = false;
      let far;
      if (s.long) {
        const y = A2.n(dy);
        past = y > 0 || y < -s.span;
        if (!past) dy = A2.mul(dy, A2.c(0));
        else if (y < 0) {
          dy = A2.add(dy, A2.c(s.span));
          far = s.ends;
        }
      }
      if (s.inside && A2.n(dy) > 0) continue;
      if (wall) {
        nx = A2.c(wall[0]);
        ny = A2.c(wall[1]);
        gap2 = A2.sub(A2.add(A2.mul(nx, dx), A2.mul(ny, dy)), A2.c(R));
      } else {
        const d2 = A2.sqrt(A2.add(A2.mul(dx, dx), A2.mul(dy, dy)));
        nx = A2.n(d2) ? A2.div(dx, d2) : A2.c(1);
        ny = A2.n(d2) ? A2.div(dy, d2) : A2.c(0);
        gap2 = A2.sub(d2, A2.c(R));
        if (inside) {
          nx = A2.sub(A2.c(0), nx);
          ny = A2.sub(A2.c(0), ny);
          gap2 = A2.sub(A2.c(0), gap2);
        }
      }
      if (
        s.sector &&
        !faces(s, A2.n(nx), A2.n(ny)) &&
        !pastEnd(s, A2.n(nx), A2.n(ny), A2.n(gap2))
      ) {
        s.armed = void 0;
        s.sunk = 0;
        if (rest) s.hit = null;
        continue;
      }
      if (s.sunk) gap2 = A2.sub(gap2, A2.c(rise(s, A2.n(gap2))));
      const g = A2.n(gap2);
      if (g > 0.25) {
        s.armed = true;
        if (!impact.fast) continue;
      }
      need2?.(k);
      let vx = A2.c(0);
      let vy = A2.c(0);
      if (w)
        s.deps.forEach((j, i) => {
          vx = A2.add(vx, A2.mul(vals[at2 + 2 + 2 * i], w[j]));
          vy = A2.add(vy, A2.mul(vals[at2 + 3 + 2 * i], w[j]));
        });
      if (w && far)
        for (const [i, c] of far)
          vy = A2.add(vy, A2.mul(A2.c(c), w[s.deps[i]]));
      const vn = A2.add(A2.mul(nx, vx), A2.mul(ny, vy));
      approach(s, g, -A2.n(vn));
      if (g > 0.25) continue;
      soon(g, A2.n(vn));
      if (s.hard && g < 2e-3) impact.firm = true;
      if (g >= 0 || (past && s.open && !s.hit)) {
        s.armed = g >= 0;
        if (w) s.v0 = Math.max(0, -A2.n(vn));
        if (rest) s.hit = null;
        continue;
      }
      if (s.armed === void 0 && g > -lying(s) && outside2) {
        s.armed = true;
        if (s.sector) {
          enter(s, g, w && -A2.n(vn));
          if (s.sunk) gap2 = A2.sub(gap2, A2.c(s.sunk));
          if (A2.n(gap2) >= 0) continue;
        }
      }
      if (!s.armed || g < -0.12) {
        s.armed = false;
        continue;
      }
      let vt = A2.sub(A2.mul(nx, vy), A2.mul(ny, vx));
      if (w && s.rolls)
        for (const [j, R2] of s.rolls) vt = A2.sub(vt, A2.mul(A2.c(R2), w[j]));
      if (rest && !s.hit) {
        const v = s.v0 ?? 0;
        const e = s.law
          ? Math.round(1e3 * s.law(Math.max(v, V_REST))) / 1e3
          : s.e;
        s.hit = { v, e, n: [A2.n(nx), A2.n(ny)], p: 0 };
        if (v > V_REST) {
          impact.log?.push(s);
          impact.heard?.(s, v);
        }
      }
      if (rest) s.hit.p = -A2.n(gap2);
      if (s.joint) note(s, s.joint, A2.n(gap2));
      const om = stiffness(s);
      if (om > OMEGA) {
        impact.most = Math.min(impact.most, 0.05 / om);
        if (rest && Math.abs(A2.n(vn)) < V_REST && -A2.n(gap2) * om * om < 50)
          s.v0 = 0;
      }
      const [N, u, l] = normal(
        A2,
        gap2,
        vn,
        s.m,
        s.hit?.e ?? s.e,
        s.v0 ?? 0,
        om
      );
      const F2 = rub(A2, s.mu, N, vt, s.along ?? s.m);
      U = A2.add(U, u);
      lost = A2.add(lost, A2.add(l, A2.mul(F2, vt)));
      if (!rest) continue;
      const fx = A2.add(A2.mul(N, nx), A2.mul(F2, ny));
      const fy = A2.sub(A2.mul(N, ny), A2.mul(F2, nx));
      s.deps.forEach((j, i) => {
        rest[j] = A2.sub(
          rest[j],
          A2.add(
            A2.mul(fx, vals[at2 + 2 + 2 * i]),
            A2.mul(fy, vals[at2 + 3 + 2 * i])
          )
        );
      });
      if (far)
        for (const [i, c] of far)
          rest[s.deps[i]] = A2.sub(rest[s.deps[i]], A2.mul(fy, A2.c(c)));
      if (s.rolls)
        for (const [j, R2] of s.rolls)
          rest[j] = A2.sub(rest[j], A2.mul(F2, A2.c(R2)));
    }
    return [U, lost];
  }
  var pressed = {
    U: 0,
    lost: 0,
    /** while set: told of every touch, its push (x, y), its friction (x, y) and the heat of it, W */
    told: null,
  };
  function contactNumbers(list, vals, w, rest, places, need2) {
    round++;
    let U = 0;
    let lost = 0;
    for (let k = 0; k < list.length; k++) {
      const s = list[k];
      const at2 = places[k];
      const { deps } = s;
      let dx = vals[at2];
      let dy = vals[at2 + 1];
      let wall = s.n;
      let { R } = s;
      let { inside } = s;
      if (s.run) {
        closest(s.run, dx, dy);
        if (near.wall) {
          wall = [near.x, near.y];
          R += near.o;
        } else {
          dx -= near.x;
          dy -= near.y;
          ({ inside } = near);
          R = inside ? near.r - R : near.r + R;
        }
      }
      const outside2 = !s.sector || dx * dx + dy * dy > R * R;
      if (s.solid) {
        const [a2, b] = s.box;
        const u = a2 - Math.abs(dx);
        const v = b - Math.abs(dy);
        if (u >= 0 && v >= 0) {
          wall = u < v ? [dx < 0 ? -1 : 1, 0] : [0, dy < 0 ? -1 : 1];
          R += u < v ? a2 : b;
        }
      }
      if (s.box && !wall) {
        const [a2, b] = s.box;
        dx = dx > a2 ? dx - a2 : dx < -a2 ? dx + a2 : dx * 0;
        dy = dy > b ? dy - b : dy < -b ? dy + b : dy * 0;
        if (dx === 0 && dy === 0) {
          s.armed = false;
          continue;
        }
      }
      let past = false;
      let far;
      if (s.long) {
        past = dy > 0 || dy < -s.span;
        if (!past) dy = 0;
        else if (dy < 0) {
          dy += s.span;
          far = s.ends;
        }
      }
      if (s.inside && dy > 0) continue;
      let nx, ny, gap2;
      if (wall) {
        nx = wall[0];
        ny = wall[1];
        gap2 = nx * dx + ny * dy - R;
      } else {
        const d2 = Math.sqrt(dx * dx + dy * dy);
        nx = d2 ? dx / d2 : 1;
        ny = d2 ? dy / d2 : 0;
        gap2 = d2 - R;
        if (inside) {
          nx = 0 - nx;
          ny = 0 - ny;
          gap2 = 0 - gap2;
        }
      }
      if (s.sector && !faces(s, nx, ny) && !pastEnd(s, nx, ny, gap2)) {
        s.armed = void 0;
        s.sunk = 0;
        if (rest) s.hit = null;
        continue;
      }
      if (s.sunk) gap2 -= rise(s, gap2);
      if (gap2 > 0.25) {
        s.armed = true;
        if (!impact.fast) continue;
      }
      need2?.(k);
      let vx = 0;
      let vy = 0;
      if (w)
        for (let i = 0; i < deps.length; i++) {
          const v = w[deps[i]];
          vx += vals[at2 + 2 + 2 * i] * v;
          vy += vals[at2 + 3 + 2 * i] * v;
        }
      if (w && far) for (const [i, c] of far) vy += c * w[deps[i]];
      const vn = nx * vx + ny * vy;
      approach(s, gap2, -vn);
      if (gap2 > 0.25) continue;
      soon(gap2, vn);
      if (s.hard && gap2 < 2e-3) impact.firm = true;
      if (gap2 >= 0 || (past && s.open && !s.hit)) {
        s.armed = gap2 >= 0;
        if (w) s.v0 = Math.max(0, -vn);
        if (rest) s.hit = null;
        continue;
      }
      if (s.armed === void 0 && gap2 > -lying(s) && outside2) {
        s.armed = true;
        if (s.sector) {
          enter(s, gap2, w && -vn);
          gap2 -= s.sunk;
          if (gap2 >= 0) continue;
        }
      }
      if (!s.armed || gap2 < -0.12) {
        s.armed = false;
        continue;
      }
      let vt = nx * vy - ny * vx;
      if (w && s.rolls) for (const [j, R2] of s.rolls) vt -= R2 * w[j];
      if (rest) {
        if (!s.hit) {
          const v = s.v0 ?? 0;
          const e = s.law
            ? Math.round(1e3 * s.law(Math.max(v, V_REST))) / 1e3
            : s.e;
          s.hit = { v, e, n: [nx, ny], p: 0 };
          if (v > V_REST) {
            impact.log?.push(s);
            impact.heard?.(s, v);
          }
        }
        s.hit.p = -gap2;
      }
      if (s.joint) note(s, s.joint, gap2);
      const om = stiffness(s);
      if (om > OMEGA) {
        impact.most = Math.min(impact.most, 0.05 / om);
        if (rest && Math.abs(vn) < V_REST && -gap2 * om * om < 50) s.v0 = 0;
      }
      const pen = 0 - gap2;
      const spring = s.m * om * om * pen;
      let N = spring * (1 - dampOf(s.hit?.e ?? s.e, s.v0 ?? 0, pen, om) * vn);
      if (N < 0) N = 0;
      const most = s.mu * N;
      const vs = most / ((s.along ?? s.m) * STICK) + 1e-6;
      const F2 = most * (vt / Math.sqrt(vt * vt + vs * vs));
      U += 0.5 * (spring * pen);
      lost += (spring - N) * vn + F2 * vt;
      pressed.told?.(s, N * nx, N * ny, F2 * ny, -F2 * nx, F2 * vt);
      if (!rest) continue;
      const fx = N * nx + F2 * ny;
      const fy = N * ny - F2 * nx;
      for (let i = 0; i < deps.length; i++)
        rest[deps[i]] -=
          fx * vals[at2 + 2 + 2 * i] + fy * vals[at2 + 3 + 2 * i];
      if (far) for (const [i, c] of far) rest[deps[i]] -= fy * c;
      if (s.rolls) for (const [j, R2] of s.rolls) rest[j] -= F2 * R2;
    }
    pressed.U = U;
    pressed.lost = lost;
  }
  function tanh(A2, x) {
    if (A2.n(x) > 30) return A2.c(1);
    const y = A2.div(x, A2.c(512));
    let term = A2.c(1);
    let e = A2.c(1);
    for (let i = 1; i < 16; i++) {
      term = A2.div(A2.mul(term, y), A2.c(i));
      e = A2.add(e, term);
    }
    for (let i = 0; i < 10; i++) e = A2.mul(e, e);
    return A2.div(A2.sub(e, A2.c(1)), A2.add(e, A2.c(1)));
  }
  function winchTerms(A2, s, q, w, rest, view) {
    const zero = A2.c(0);
    const neg3 = (x) => A2.sub(zero, x);
    const V = (i) => (w && i >= 0 ? w[i] : zero);
    const push = (i, f) => {
      if (rest) rest[i] = A2.sub(rest[i], f);
    };
    const R = A2.c(s.R);
    const om = V(s.th);
    let U = zero;
    let lost = zero;
    const side = (ix, iy, key) => {
      const x = A2.sub(q[ix], A2.c(s.X));
      const y = A2.sub(q[iy], A2.c(s.Y));
      const d2 = A2.add(A2.mul(x, x), A2.mul(y, y));
      const d3 = A2.sqrt(d2);
      let f = A2.atan2(y, x);
      const turns = Math.round((s.loose[key] - A2.n(f)) / (2 * Math.PI));
      if (turns) {
        const right = A2.atan2(A2.c(1), zero);
        f = A2.add(f, A2.mul(A2.c(4 * turns), right));
      }
      if (rest) s.loose[key] = A2.n(f);
      const t2 = A2.sub(d2, A2.mul(R, R));
      const l = A2.n(t2) > 0 ? A2.sqrt(t2) : zero;
      return { x, y, d: d3, f, l, a: A2.atan2(l, R) };
    };
    const a2 = side(s.xa, s.ya, "fa");
    const b = side(s.xb, s.yb, "fb");
    const wrap2 = A2.sub(A2.sub(A2.sub(a2.f, b.f), a2.a), b.a);
    const on = A2.n(wrap2) > 0;
    let ax, ay, bx, by, L;
    const ta = A2.sub(a2.f, a2.a);
    const tb = A2.add(b.f, b.a);
    if (on) {
      const [sa, ca] = A2.sincos(ta);
      const [sb, cb] = A2.sincos(tb);
      ax = neg3(sa);
      ay = ca;
      bx = sb;
      by = neg3(cb);
      L = A2.add(A2.add(a2.l, b.l), A2.mul(R, wrap2));
    } else {
      const dx = A2.sub(a2.x, b.x);
      const dy = A2.sub(a2.y, b.y);
      L = A2.sqrt(A2.add(A2.mul(dx, dx), A2.mul(dy, dy)));
      ax = A2.div(dx, L);
      ay = A2.div(dy, L);
      bx = neg3(ax);
      by = neg3(ay);
    }
    const va = A2.add(A2.mul(ax, V(s.xa)), A2.mul(ay, V(s.ya)));
    const vb = A2.add(A2.mul(bx, V(s.xb)), A2.mul(by, V(s.yb)));
    const Ld = A2.add(va, vb);
    const st = A2.sub(L, A2.c(s.loose.L0));
    soon(Math.abs(A2.n(st)), A2.n(Ld));
    let Te = zero;
    if (A2.n(st) > 0) {
      const me = (s.ma * s.mb) / (s.ma + s.mb);
      const c = A2.div(
        A2.mul(A2.c(2 * 0.3 * Math.sqrt(ROPE_K * me)), st),
        A2.add(st, A2.c(P0))
      );
      const el = A2.mul(A2.c(ROPE_K), st);
      Te = A2.add(el, A2.mul(c, Ld));
      if (A2.n(Te) < 0) Te = zero;
      U = A2.mul(A2.c(0.5), A2.mul(el, st));
      lost = A2.mul(A2.sub(Te, el), Ld);
      let half2 = zero;
      if (on && s.Mp > 0) {
        const slip2 = A2.sub(A2.mul(A2.c(0.5), A2.sub(va, vb)), A2.mul(R, om));
        const most = A2.mul(
          A2.mul(A2.c(2), Te),
          tanh(A2, A2.mul(A2.c(s.mu / 2), wrap2))
        );
        if (A2.n(most) > 0) {
          const x = A2.div(
            A2.mul(A2.c(450 * Math.min(s.Mp, 2 * s.ma, 2 * s.mb)), slip2),
            most
          );
          const f = A2.div(
            A2.mul(most, x),
            A2.sqrt(A2.add(A2.c(1), A2.mul(x, x)))
          );
          half2 = A2.mul(A2.c(0.5), f);
          push(s.th, A2.mul(f, R));
          lost = A2.add(lost, A2.mul(f, slip2));
        }
      }
      const Ta = A2.add(Te, half2);
      const Tb = A2.sub(Te, half2);
      push(s.xa, neg3(A2.mul(Ta, ax)));
      push(s.ya, neg3(A2.mul(Ta, ay)));
      push(s.xb, neg3(A2.mul(Tb, bx)));
      push(s.yb, neg3(A2.mul(Tb, by)));
    }
    const v0 = (s.v0 ??= [0, 0, 0]);
    const off2 = (s.off ??= [true, true, true]);
    for (const [o, r, m2, ix, iy, hit] of [
      [a2, s.ra, s.ma, s.xa, s.ya, 0],
      [b, s.rb, s.mb, s.xb, s.yb, 1],
    ]) {
      const gap2 = A2.sub(o.d, A2.c(s.R + r));
      if (!s.collide) break;
      if (A2.n(gap2) >= -1e-3) off2[hit] = false;
      if (off2[hit] || A2.n(gap2) > 0.25) continue;
      const nx = A2.div(o.x, o.d);
      const ny = A2.div(o.y, o.d);
      const vn = A2.add(A2.mul(nx, V(ix)), A2.mul(ny, V(iy)));
      const vt = A2.sub(
        A2.sub(A2.mul(nx, V(iy)), A2.mul(ny, V(ix))),
        A2.mul(R, om)
      );
      soon(A2.n(gap2), A2.n(vn));
      if (A2.n(gap2) >= 0) {
        if (w) v0[hit] = Math.max(0, -A2.n(vn));
        continue;
      }
      const [N, u, l] = normal(A2, gap2, vn, m2, s.e, v0[hit]);
      const F2 = rub(A2, s.mu, N, vt, m2);
      U = A2.add(U, u);
      lost = A2.add(lost, A2.add(l, A2.mul(F2, vt)));
      push(ix, A2.add(A2.mul(N, nx), A2.mul(F2, ny)));
      push(iy, A2.sub(A2.mul(N, ny), A2.mul(F2, nx)));
      if (s.Mp > 0) push(s.th, A2.mul(F2, R));
    }
    {
      const dx = A2.sub(a2.x, b.x);
      const dy = A2.sub(a2.y, b.y);
      const d2 = A2.sqrt(A2.add(A2.mul(dx, dx), A2.mul(dy, dy)));
      const gap2 = A2.sub(d2, A2.c(s.ra + s.rb));
      if (A2.n(gap2) >= -1e-3) off2[2] = false;
      if (s.collide && !off2[2] && A2.n(gap2) < 0.25) {
        const nx = A2.div(dx, d2);
        const ny = A2.div(dy, d2);
        const ux = A2.sub(V(s.xa), V(s.xb));
        const uy = A2.sub(V(s.ya), V(s.yb));
        const vn = A2.add(A2.mul(nx, ux), A2.mul(ny, uy));
        const vt = A2.sub(A2.mul(nx, uy), A2.mul(ny, ux));
        soon(A2.n(gap2), A2.n(vn));
        if (A2.n(gap2) >= 0) {
          if (w) v0[2] = Math.max(0, -A2.n(vn));
        } else {
          const m2 = (s.ma * s.mb) / (s.ma + s.mb);
          const [N, u, l] = normal(A2, gap2, vn, m2, s.e, v0[2]);
          const F2 = rub(A2, s.mu, N, vt, m2);
          U = A2.add(U, u);
          lost = A2.add(lost, A2.add(l, A2.mul(F2, vt)));
          const fx = A2.add(A2.mul(N, nx), A2.mul(F2, ny));
          const fy = A2.sub(A2.mul(N, ny), A2.mul(F2, nx));
          push(s.xa, fx);
          push(s.ya, fy);
          push(s.xb, neg3(fx));
          push(s.yb, neg3(fy));
        }
      }
    }
    if (view)
      Object.assign(view, {
        part: s.part,
        slack: Math.max(0, -A2.n(st)),
        tension: A2.n(Te),
        on,
        ta: A2.n(ta),
        tb: A2.n(tb),
      });
    return [U, lost];
  }
  var STILL = { collide: true, air: 0, wind: 0 };
  function slip(A2, s, w) {
    let v = w[s.i];
    for (const j of s.minus)
      v = A2.sub(v, s.share === void 0 ? w[j] : A2.mul(A2.c(s.share), w[j]));
    return A2.mul(A2.c(s.reach), v);
  }
  var gripAt = (A2, s, v) => {
    const x = A2.mul(v, A2.c(20));
    return A2.add(
      A2.c(s.muk),
      A2.div(A2.c(s.mus - s.muk), A2.add(A2.c(1), A2.mul(x, x)))
    );
  };
  function small(A2, M2, b) {
    const n = b.length;
    const x = new Array(n).fill(A2.c(0));
    const dead = [];
    const size = Math.max(...M2.map((r, i) => Math.abs(A2.n(r[i]))));
    for (let i = 0; i < n; i++) {
      let p = i;
      for (let r = i + 1; r < n; r++)
        if (Math.abs(A2.n(M2[r][i])) > Math.abs(A2.n(M2[p][i]))) p = r;
      [M2[i], M2[p]] = [M2[p], M2[i]];
      [b[i], b[p]] = [b[p], b[i]];
      if ((dead[i] = !(Math.abs(A2.n(M2[i][i])) > 1e-13 * size))) continue;
      for (let r = i + 1; r < n; r++) {
        const f = A2.div(M2[r][i], M2[i][i]);
        for (let c = i; c < n; c++)
          M2[r][c] = A2.sub(M2[r][c], A2.mul(f, M2[i][c]));
        b[r] = A2.sub(b[r], A2.mul(f, b[i]));
      }
    }
    for (let i = n - 1; i >= 0; i--) {
      if (dead[i]) continue;
      let s = b[i];
      for (let c = i + 1; c < n; c++) s = A2.sub(s, A2.mul(M2[i][c], x[c]));
      x[i] = A2.div(s, M2[i][i]);
    }
    return x;
  }
  function dryForces(A2, dry, mode, loads, Y, z, w) {
    const zero = A2.c(0);
    const along = (s, x) => slip(A2, s, x);
    const press = (k, x) => {
      let N2 = zero;
      for (let j = 1; j < loads[k].length; j++)
        N2 = A2.add(N2, A2.mul(loads[k][j], x[j - 1]));
      return N2;
    };
    const mu = dry.map((s, k) =>
      gripAt(A2, s, mode[k] ? slip(A2, s, w) : zero)
    );
    const N0 = dry.map((s, k) =>
      s.torque ? A2.c(s.torque) : A2.add(loads[k][0], press(k, z))
    );
    const share = dry.map((s, k) =>
      Y.map((y) => (s.torque ? zero : press(k, y)))
    );
    const side = N0.map((N2) => (A2.n(N2) < 0 ? -1 : 1));
    let F2 = [];
    let N = [];
    for (let go = 0; go < 8; go++) {
      const M2 = dry.map((s, k) =>
        Y.map((y, l) => {
          if (!mode[k]) return along(s, y);
          const own = A2.c(k === l ? 1 : 0);
          if (side[k] < 0 && !dry[k].both) return own;
          return A2.add(
            own,
            A2.mul(A2.mul(A2.c(mode[k] * side[k]), mu[k]), share[k][l])
          );
        })
      );
      const b = dry.map((s, k) =>
        !mode[k]
          ? along(s, z)
          : side[k] < 0 && !s.both
            ? zero
            : A2.mul(A2.mul(A2.c(mode[k] * side[k]), mu[k]), N0[k])
      );
      F2 = small(A2, M2, b);
      N = N0.map((x, k) =>
        F2.reduce((s, f, l) => A2.sub(s, A2.mul(share[k][l], f)), x)
      );
      let same = true;
      N.forEach((x, k) => {
        const now = A2.n(x) < 0 ? -1 : 1;
        if (now !== side[k]) same = false;
        side[k] = now;
      });
      if (same) break;
    }
    for (let i = 0; i < z.length; i++)
      for (let l = 0; l < F2.length; l++)
        z[i] = A2.sub(z[i], A2.mul(Y[l][i], F2[l]));
    return dry.map((s, k) => {
      const n = side[k] < 0 ? (s.both ? A2.sub(zero, N[k]) : zero) : N[k];
      return [F2[k], A2.mul(mu[k], n), n];
    });
  }
  var dryRoom = (k) => ({
    mu: new Float64Array(k),
    N0: new Float64Array(k),
    share: new Float64Array(k * k),
    side: new Float64Array(k),
    M: new Float64Array(k * k),
    b: new Float64Array(k),
    F: new Float64Array(k),
    N: new Float64Array(k),
    dead: new Uint8Array(k),
  });
  function dryNumbers(dry, mode, loads, at2, Y, z, w, room) {
    const K = dry.length;
    const n = z.length;
    const { mu, N0, share, side, M: M2, b, F: F2, N, dead } = room;
    for (let k = 0; k < K; k++) {
      const s = dry[k];
      const o = at2[k] + 1;
      let v = 0;
      if (mode[k]) {
        v = w[s.i];
        for (let i = 0; i < s.minus.length; i++)
          v -= (s.share ?? 1) * w[s.minus[i]];
        v *= s.reach;
      }
      v *= 20;
      mu[k] = s.muk + (s.mus - s.muk) / (1 + v * v);
      if (s.torque) {
        N0[k] = s.torque;
        for (let l = 0; l < K; l++) share[k * K + l] = 0;
      } else {
        let sum = 0;
        if (s.load) for (let j = 0; j < n; j++) sum += loads[o + j] * z[j];
        N0[k] = loads[o - 1] + sum;
        for (let l = 0; l < K; l++) {
          const y = Y[l];
          sum = 0;
          if (s.load) for (let j = 0; j < n; j++) sum += loads[o + j] * y[j];
          share[k * K + l] = sum;
        }
      }
      side[k] = N0[k] < 0 ? -1 : 1;
    }
    for (let go = 0; go < 8; go++) {
      for (let k = 0; k < K; k++) {
        const s = dry[k];
        if (!mode[k]) {
          for (let l = 0; l <= K; l++) {
            const x = l < K ? Y[l] : z;
            let v = x[s.i];
            for (let i = 0; i < s.minus.length; i++)
              v -= (s.share ?? 1) * x[s.minus[i]];
            v *= s.reach;
            if (l < K) M2[k * K + l] = v;
            else b[k] = v;
          }
        } else {
          const off2 = side[k] < 0 && !s.both;
          const c = mode[k] * side[k] * mu[k];
          for (let l = 0; l < K; l++)
            M2[k * K + l] =
              (k === l ? 1 : 0) + (off2 ? 0 : c * share[k * K + l]);
          b[k] = off2 ? 0 : c * N0[k];
        }
      }
      let size = 0;
      for (let i = 0; i < K; i++)
        size = Math.max(size, Math.abs(M2[i * K + i]));
      for (let i = 0; i < K; i++) {
        let top = i;
        for (let r = i + 1; r < K; r++)
          if (Math.abs(M2[r * K + i]) > Math.abs(M2[top * K + i])) top = r;
        if (top !== i) {
          for (let c = 0; c < K; c++) {
            const x2 = M2[i * K + c];
            M2[i * K + c] = M2[top * K + c];
            M2[top * K + c] = x2;
          }
          const x = b[i];
          b[i] = b[top];
          b[top] = x;
        }
        dead[i] = Math.abs(M2[i * K + i]) > 1e-13 * size ? 0 : 1;
        if (dead[i]) continue;
        for (let r = i + 1; r < K; r++) {
          const f = M2[r * K + i] / M2[i * K + i];
          for (let c = i; c < K; c++) M2[r * K + c] -= f * M2[i * K + c];
          b[r] -= f * b[i];
        }
      }
      for (let i = K - 1; i >= 0; i--) {
        let x = 0;
        if (!dead[i]) {
          x = b[i];
          for (let c = i + 1; c < K; c++) x -= M2[i * K + c] * F2[c];
          x /= M2[i * K + i];
        }
        F2[i] = x;
      }
      let same = true;
      for (let k = 0; k < K; k++) {
        let x = N0[k];
        for (let l = 0; l < K; l++) x -= share[k * K + l] * F2[l];
        N[k] = x;
        const now = x < 0 ? -1 : 1;
        if (now !== side[k]) same = false;
        side[k] = now;
      }
      if (same) break;
    }
    for (let i = 0; i < n; i++)
      for (let l = 0; l < K; l++) z[i] -= Y[l][i] * F2[l];
    const out = [];
    for (let k = 0; k < K; k++) {
      const x = side[k] < 0 ? (dry[k].both ? 0 - N[k] : 0) : N[k];
      out.push([F2[k], mu[k] * x, x]);
    }
    return out;
  }
  function airTerms(A2, air, vals, w, rest) {
    const zero = A2.c(0);
    let lost = zero;
    let given = zero;
    let at2 = 0;
    for (const s of air) {
      let vx = zero;
      let vy = zero;
      s.deps.forEach((j, k2) => {
        vx = A2.add(vx, A2.mul(vals[at2 + 2 * k2], w[j]));
        vy = A2.add(vy, A2.mul(vals[at2 + 2 * k2 + 1], w[j]));
      });
      const rx = A2.sub(vx, A2.c(s.wind + (s.gust?.[0] ?? 0)));
      const ry = A2.sub(vy, A2.c(s.gust?.[1] ?? 0));
      const sp = A2.sqrt(
        A2.add(A2.add(A2.mul(rx, rx), A2.mul(ry, ry)), A2.c(1e-30))
      );
      const on = s.share ?? 1;
      const k = A2.add(A2.c(on * s.lin), A2.mul(A2.c(on * s.quad), sp));
      const fx = A2.mul(k, rx);
      const fy = A2.mul(k, ry);
      lost = A2.add(lost, A2.add(A2.mul(fx, rx), A2.mul(fy, ry)));
      given = A2.sub(
        given,
        A2.add(A2.mul(fx, A2.sub(vx, rx)), A2.mul(fy, A2.sub(vy, ry)))
      );
      if (rest)
        s.deps.forEach((j, i) => {
          rest[j] = A2.add(
            rest[j],
            A2.add(
              A2.mul(fx, vals[at2 + 2 * i]),
              A2.mul(fy, vals[at2 + 2 * i + 1])
            )
          );
        });
      at2 += 2 * s.deps.length;
    }
    return [lost, given];
  }

  // src/mechanics/gears.ts
  var MESH = 1e-3;
  var gap = (a2, b) =>
    Math.hypot(a2.props.x - b.props.x, a2.props.y - b.props.y) -
    a2.props.r -
    b.props.r;
  function gearTrains(parts) {
    const all = parts.filter((p) => p.type === "gear");
    const seen = /* @__PURE__ */ new Set();
    return all.flatMap((first) => {
      if (seen.has(first.id)) return [];
      seen.add(first.id);
      const train = {
        gears: [first],
        way: /* @__PURE__ */ new Map([[first.id, 1]]),
        from: /* @__PURE__ */ new Map(),
        locked: false,
      };
      for (const a2 of train.gears)
        for (const b of all) {
          if (a2 === b || Math.abs(gap(a2, b)) > MESH) continue;
          const way = train.way.get(a2.id) === 1 ? -1 : 1;
          const known2 = train.way.get(b.id);
          if (known2 !== void 0) train.locked ||= known2 !== way;
          else {
            seen.add(b.id);
            train.way.set(b.id, way);
            train.from.set(b.id, a2);
            train.gears.push(b);
          }
        }
      return [train];
    });
  }
  var trainOf = (trains, id) => trains.find((t) => t.way.has(id));
  function seatGear(others, r, at2, reach) {
    const far = (p, o) => Math.hypot(p[0] - o.props.x, p[1] - o.props.y);
    const free = (p) =>
      others.every((o) => far(p, o) - r - o.props.r > -MESH / 2);
    const near2 = others.filter((o) => far(at2, o) - r - o.props.r < reach);
    if (!near2.length) return at2;
    const off2 = (p) => Math.hypot(p[0] - at2[0], p[1] - at2[1]);
    const best = (list) =>
      list
        .filter(free)
        .sort((a2, b) => off2(a2) - off2(b))
        .shift();
    const corners = near2.flatMap((a2, i) =>
      near2.slice(i + 1).flatMap((b) => {
        const [ra, rb] = [a2.props.r + r, b.props.r + r];
        const [dx, dy] = [b.props.x - a2.props.x, b.props.y - a2.props.y];
        const d2 = Math.hypot(dx, dy);
        const s = (ra * ra - rb * rb + d2 * d2) / (2 * d2);
        const h2 = ra * ra - s * s;
        if (!(d2 > 0) || h2 < 0) return [];
        const h = Math.sqrt(h2);
        const [ux, uy] = [dx / d2, dy / d2];
        return [1, -1].map((k) => [
          a2.props.x + s * ux - k * h * uy,
          a2.props.y + s * uy + k * h * ux,
        ]);
      })
    );
    const corner = best(corners);
    if (corner && off2(corner) < reach) return corner;
    const rims = near2.map((o) => {
      const d2 = far(at2, o);
      const k = (o.props.r + r) / (d2 || 1);
      return d2
        ? [
            o.props.x + k * (at2[0] - o.props.x),
            o.props.y + k * (at2[1] - o.props.y),
          ]
        : [o.props.x + o.props.r + r, o.props.y];
    });
    return best(rims) ?? corner;
  }
  function regear(before, id) {
    const train = trainOf(before, id);
    if (!train) return;
    const start = train.gears.find((g) => g.id === id);
    const links = new Map(train.gears.map((g) => [g, []]));
    for (const g of train.gears) {
      const up = train.from.get(g.id);
      if (!up) continue;
      links.get(up).push(g);
      links.get(g).push(up);
    }
    const old = new Map(train.gears.map((g) => [g, [g.props.x, g.props.y]]));
    const done = /* @__PURE__ */ new Set([start]);
    for (const a2 of done)
      for (const b of links.get(a2)) {
        if (done.has(b)) continue;
        done.add(b);
        const [dx, dy] = [0, 1].map((i) => old.get(b)[i] - old.get(a2)[i]);
        const k = (a2.props.r + b.props.r) / (Math.hypot(dx, dy) || 1);
        b.props.x = a2.props.x + k * dx;
        b.props.y = a2.props.y + k * dy;
      }
  }
  var teethOf = (r) => Math.max(6, Math.round(r / 0.025));
  function toothAngles(train, first) {
    const at2 = /* @__PURE__ */ new Map([[train.gears[0].id, first]]);
    for (const b of train.gears.slice(1)) {
      const a2 = train.from.get(b.id);
      const to = Math.atan2(b.props.y - a2.props.y, b.props.x - a2.props.x);
      const [sa, sb] = [a2, b].map((g) => (2 * Math.PI) / teethOf(g.props.r));
      const past = (to - at2.get(a2.id)) / sa;
      at2.set(b.id, to + Math.PI - sb * (0.5 - (past - Math.floor(past))));
    }
    return at2;
  }

  // src/mechanics/matter.ts
  var matter_exports = {};
  __export(matter_exports, {
    MATERIALS: () => MATERIALS,
    MORE: () => MORE,
    ballMass: () => ballMass,
    ballRadius: () => ballRadius,
    bath: () => bath,
    bimetal: () => bimetal,
    boiling: () => boiling,
    breakSpeed: () => breakSpeed,
    contactModulus: () => contactModulus,
    crackArea: () => crackArea,
    crackEnergy: () => crackEnergy,
    demagnetising: () => demagnetising,
    evaporation: () => evaporation,
    fillIn: () => fillIn,
    friction: () => friction,
    hertz: () => hertz,
    lightPast: () => lightPast,
    meeting: () => meeting,
    moment: () => moment,
    mur: () => mur,
    need: () => need,
    pieceSize: () => pieceSize,
    pull: () => pull,
    resistivity: () => resistivity,
    restitution: () => restitution,
    stillMagnetic: () => stillMagnetic,
    strength: () => strength,
    windCoil: () => windCoil,
    yieldSpeed: () => yieldSpeed,
  });

  // src/mechanics/stuff.ts
  var base = { e0: 0.9, mu: 0.4, al: 0 };
  var metal = (kind, r, more = {}) => {
    const [name, rho, E, nu, Y, re, al, k, c, Tm, Lf, tint] = r;
    return {
      ...base,
      name,
      kind,
      rho,
      E,
      nu,
      Y,
      re: re * 1e-8,
      al: al * 1e-3,
      k,
      c,
      Tm,
      Lf: Lf * 1e3,
      tint,
      e0: 0.95,
      ...more,
    };
  };
  var brittle = (r, more = {}) => {
    const [name, rho, E, nu, st, K, re, k, c, Tm, tint] = r;
    return {
      ...base,
      name,
      kind: "solid",
      rho,
      E,
      nu,
      st,
      K,
      re,
      k,
      c,
      Tm,
      tint,
      ...more,
    };
  };
  var tough = (r, more = {}) => {
    const [name, rho, E, nu, Y, re, k, c, Tm, tint] = r;
    return {
      ...base,
      e0: 0.7,
      name,
      kind: "solid",
      rho,
      E,
      nu,
      Y,
      re,
      k,
      c,
      Tm,
      tint,
      ...more,
    };
  };
  var liquid = (r, more = {}) => {
    const [name, rho, E, re, k, c, Tf, Tb, Lf, eta, tint] = r;
    return {
      ...base,
      e0: 0,
      mu: 0,
      name,
      kind: "liquid",
      rho,
      E,
      nu: 0.5,
      re,
      k,
      c,
      Tm: Tb,
      Tf,
      Tb,
      Lf: Lf * 1e3,
      eta: eta * 1e-3,
      tint,
      ...more,
    };
  };
  var gas = (r, more = {}) => {
    const [name, Mw, eta, k, c, gam, Tf, Tb, Lf, tint] = r;
    const rho = (101325 * Mw * 1e-3) / (8.314462618 * 293.15);
    return {
      ...base,
      e0: 0,
      mu: 0,
      name,
      kind: "gas",
      rho: +rho.toPrecision(4),
      Mw,
      gam,
      // how hard it is to squeeze quickly: γp
      E: (gam * 101325) / 1e9,
      nu: 0.5,
      re: 1e15,
      k: k * 1e-3,
      c,
      Tm: Tb,
      Tf,
      Tb,
      Lf: Lf * 1e3,
      eta: eta * 1e-6,
      tint,
      ...more,
    };
  };
  var m = (r, more) => metal("metal", r, more);
  var a = (r, more) => metal("alloy", r, more);
  var MORE = {
    Metals: {
      Li: m(
        [
          "Lithium",
          534,
          4.9,
          0.36,
          0.6,
          9.28,
          4.35,
          85,
          3582,
          453.7,
          432,
          "#c9ccd0",
        ],
        { chi: 14 }
      ),
      Be: m(
        [
          "Beryllium",
          1848,
          287,
          0.032,
          240,
          3.56,
          8.4,
          200,
          1825,
          1560,
          1350,
          "#a9adb0",
        ],
        { chi: -23 }
      ),
      Na: m(
        [
          "Sodium",
          968,
          10,
          0.34,
          0.5,
          4.77,
          4.7,
          142,
          1228,
          370.9,
          113,
          "#d8d6cf",
        ],
        { chi: 8.5 }
      ),
      K: m(
        [
          "Potassium",
          862,
          3.5,
          0.35,
          0.4,
          7.2,
          5.7,
          102.5,
          757,
          336.5,
          59.6,
          "#d3d5dc",
        ],
        { chi: 5.7 }
      ),
      Ca: m(
        [
          "Calcium",
          1550,
          20,
          0.31,
          14,
          3.36,
          4.1,
          201,
          647,
          1115,
          213,
          "#cfcdc2",
        ],
        { chi: 19 }
      ),
      V: m(
        [
          "Vanadium",
          6110,
          128,
          0.37,
          310,
          19.7,
          3.6,
          30.7,
          489,
          2183,
          422,
          "#9aa0a8",
        ],
        { chi: 384 }
      ),
      Cr: m(
        [
          "Chromium",
          7190,
          279,
          0.21,
          360,
          12.5,
          2.5,
          93.9,
          449,
          2180,
          404,
          "#c2cad2",
        ],
        { chi: 313 }
      ),
      Zr: m(
        [
          "Zirconium",
          6520,
          88,
          0.34,
          230,
          42.1,
          4.2,
          22.6,
          278,
          2128,
          230,
          "#b4b5b3",
        ],
        { chi: 109 }
      ),
      Nb: m(
        [
          "Niobium",
          8570,
          105,
          0.4,
          105,
          15.2,
          3.5,
          53.7,
          265,
          2750,
          323,
          "#a5a9b5",
        ],
        { chi: 237 }
      ),
      Mo: m(
        [
          "Molybdenum",
          10280,
          329,
          0.31,
          415,
          5.34,
          4.6,
          138,
          251,
          2896,
          390,
          "#9ba1a8",
        ],
        { chi: 123 }
      ),
      Rh: m(
        [
          "Rhodium",
          12410,
          380,
          0.26,
          70,
          4.33,
          4.5,
          150,
          243,
          2237,
          258,
          "#d6d4d4",
        ],
        { chi: 168 }
      ),
      Pd: m(
        [
          "Palladium",
          12023,
          121,
          0.39,
          50,
          10.5,
          3.8,
          71.8,
          244,
          1828,
          157,
          "#cfcbc4",
        ],
        { chi: 806, S: -10.7 }
      ),
      Cd: m(
        [
          "Cadmium",
          8650,
          50,
          0.3,
          10,
          7.1,
          4.2,
          96.6,
          232,
          594.2,
          55,
          "#c3c8cf",
        ],
        { chi: -19 }
      ),
      In: m(
        [
          "Indium",
          7310,
          11,
          0.45,
          1.5,
          8.4,
          4.9,
          81.8,
          233,
          429.7,
          28.5,
          "#cdd0d6",
        ],
        { chi: -51 }
      ),
      Ga: m(
        [
          "Gallium",
          5910,
          9.8,
          0.47,
          15,
          14,
          4,
          40.6,
          371,
          302.9,
          80,
          "#bcc6d4",
        ],
        { chi: -23 }
      ),
      Ta: m(
        [
          "Tantalum",
          16650,
          186,
          0.34,
          170,
          13.1,
          3.6,
          57.5,
          140,
          3290,
          202,
          "#8f959f",
        ],
        { chi: 178 }
      ),
      Re: m(
        [
          "Rhenium",
          21020,
          463,
          0.3,
          290,
          18.4,
          3.9,
          48,
          137,
          3459,
          325,
          "#a7aab0",
        ],
        { chi: 94 }
      ),
      Ir: m(
        [
          "Iridium",
          22560,
          528,
          0.26,
          230,
          4.7,
          4.3,
          147,
          131,
          2719,
          214,
          "#d9dadb",
        ],
        { chi: 38 }
      ),
      Nd: m(
        [
          "Neodymium (pure)",
          7010,
          41,
          0.28,
          71,
          64,
          1.6,
          16.5,
          190,
          1297,
          49,
          "#b9b49f",
        ],
        { chi: 3430 }
      ),
      U: m(
        [
          "Uranium",
          19050,
          208,
          0.23,
          190,
          28,
          2.1,
          27.5,
          116,
          1405,
          38,
          "#777a78",
        ],
        { chi: 409 }
      ),
      Bi: m(
        [
          "Bismuth",
          9780,
          32,
          0.33,
          0,
          129,
          4.5,
          7.97,
          122,
          544.6,
          53,
          "#c9b6b4",
        ],
        { Y: void 0, st: 9, K: 1, chi: -166, S: -72, e0: 0.8 }
      ),
    },
    Alloys: {
      al6061: a(
        [
          "Aluminium 6061",
          2700,
          68.9,
          0.33,
          276,
          3.99,
          3.9,
          167,
          896,
          855,
          380,
          "#c3c9d0",
        ],
        { chi: 20 }
      ),
      dural: a(
        [
          "Duralumin (2024)",
          2780,
          73,
          0.33,
          324,
          5.82,
          3,
          121,
          875,
          775,
          380,
          "#b9c0c8",
        ],
        { chi: 20 }
      ),
      ti64: a(
        [
          "Titanium 6Al-4V",
          4430,
          113.8,
          0.34,
          880,
          171,
          0.4,
          6.7,
          526,
          1877,
          290,
          "#9a9fa7",
        ],
        { chi: 180 }
      ),
      inconel: a(
        [
          "Inconel 718",
          8190,
          200,
          0.29,
          1030,
          125,
          0.1,
          11.4,
          435,
          1533,
          270,
          "#9b9a94",
        ],
        { mur: 1.001 }
      ),
      monel: a(
        [
          "Monel 400",
          8800,
          180,
          0.32,
          240,
          51,
          1.1,
          21.8,
          427,
          1573,
          280,
          "#aeaaa0",
        ],
        { mur: 1.1 }
      ),
      invar: a(
        [
          "Invar",
          8050,
          141,
          0.29,
          275,
          82,
          1.1,
          10.2,
          515,
          1700,
          270,
          "#a1a29c",
        ],
        { mur: 1800, Bs: 1.3, Tc: 503 }
      ),
      permalloy: a(
        [
          "Permalloy (Ni80Fe20)",
          8700,
          200,
          0.31,
          250,
          16,
          4,
          35,
          450,
          1720,
          300,
          "#a7a493",
        ],
        { mur: 8e3, Bs: 1.08, Tc: 833 }
      ),
      maraging: a(
        [
          "Maraging steel",
          8e3,
          190,
          0.3,
          1900,
          60,
          1.5,
          25,
          460,
          1686,
          250,
          "#717985",
        ],
        { mur: 100, Bs: 1.9, Tc: 1e3 }
      ),
      becu: a(
        [
          "Beryllium copper",
          8250,
          131,
          0.3,
          1e3,
          7.7,
          1,
          105,
          420,
          1139,
          200,
          "#c98b52",
        ],
        { chi: -8 }
      ),
      cupronickel: a(
        [
          "Cupronickel (coins)",
          8900,
          135,
          0.33,
          150,
          37,
          0.4,
          29,
          380,
          1443,
          230,
          "#bdb8ae",
        ],
        { mur: 1.001 }
      ),
      manganin: a(
        [
          "Manganin",
          8400,
          125,
          0.33,
          250,
          48.2,
          0.01,
          22,
          406,
          1233,
          220,
          "#b88f72",
        ],
        { chi: 50 }
      ),
      sterling: a(
        [
          "Sterling silver",
          10360,
          75,
          0.37,
          124,
          1.9,
          3.8,
          361,
          245,
          1075,
          110,
          "#d8dbdf",
        ],
        { chi: -22 }
      ),
      gold18: a(
        [
          "18-carat gold",
          15450,
          85,
          0.4,
          200,
          12,
          1,
          120,
          170,
          1163,
          80,
          "#d9b354",
        ],
        { chi: -28 }
      ),
      solder: a(
        [
          "Solder (Sn63Pb37)",
          8400,
          32,
          0.4,
          27,
          14.7,
          4,
          50,
          176,
          456,
          45,
          "#b4b8bd",
        ],
        { chi: -5 }
      ),
      pewter: a(
        ["Pewter", 7300, 53, 0.36, 40, 15, 4, 50, 230, 510, 60, "#a8adb0"],
        { chi: 2 }
      ),
      nitinol: a(
        [
          "Nitinol",
          6450,
          75,
          0.33,
          400,
          82,
          0.5,
          18,
          500,
          1583,
          300,
          "#8f9297",
        ],
        { chi: 250 }
      ),
      castiron: brittle(
        [
          "Grey cast iron",
          7200,
          110,
          0.26,
          200,
          15,
          1e-6,
          50,
          490,
          1450,
          "#5e6268",
        ],
        { kind: "alloy", mur: 300, Bs: 1.5, Tc: 1010, e0: 0.85 }
      ),
    },
    Magnets: {
      ndfeb: brittle(
        [
          "Neodymium magnet (N42)",
          7500,
          160,
          0.24,
          80,
          3,
          14e-7,
          9,
          450,
          1455,
          "#b7bcc6",
        ],
        { mur: 1.05, Br: 1.3, Hc: 955, Tc: 585, e0: 0.8 }
      ),
      smco: brittle(
        [
          "Samarium\u2013cobalt magnet",
          8400,
          157,
          0.27,
          40,
          2,
          55e-8,
          11,
          370,
          1595,
          "#8d8f98",
        ],
        { mur: 1.05, Br: 0.95, Hc: 1500, Tc: 1020, e0: 0.8 }
      ),
      alnico: brittle(
        [
          "Alnico 5 magnet",
          7300,
          150,
          0.3,
          37,
          5,
          47e-8,
          12,
          460,
          1700,
          "#7f7c78",
        ],
        { mur: 4, Br: 1.27, Hc: 51, Tc: 1133, e0: 0.8 }
      ),
      hexa: brittle(
        [
          "Fridge magnet (hard ferrite)",
          4900,
          180,
          0.28,
          34,
          1.5,
          1e4,
          4,
          750,
          1720,
          "#3b3c42",
        ],
        { mur: 1.05, Br: 0.4, Hc: 250, Tc: 733, e0: 0.8 }
      ),
      magnetite: brittle(
        ["Magnetite", 5170, 175, 0.26, 30, 1, 1e-4, 5.1, 650, 1870, "#33343a"],
        { mur: 10, Bs: 0.6, Tc: 858, e0: 0.8 }
      ),
    },
    "Glass and ceramics": {
      silica: brittle(
        [
          "Fused silica",
          2203,
          72.7,
          0.17,
          50,
          0.75,
          1e16,
          1.38,
          740,
          1900,
          "#dcebf0",
        ],
        { chi: -11, e0: 0.95 }
      ),
      pyrex: brittle(
        [
          "Borosilicate glass",
          2230,
          63,
          0.2,
          45,
          0.75,
          1e13,
          1.14,
          800,
          1093,
          "#cfe3e4",
        ],
        { chi: -11, e0: 0.95 }
      ),
      tempered: brittle(
        [
          "Tempered glass",
          2500,
          70,
          0.22,
          150,
          0.75,
          1e11,
          1,
          840,
          1e3,
          "#9fd0cf",
        ],
        { chi: -13, e0: 0.95 }
      ),
      crystal: brittle(
        [
          "Lead crystal",
          3100,
          57,
          0.23,
          35,
          0.65,
          1e13,
          0.8,
          600,
          900,
          "#d9dcef",
        ],
        { chi: -13, e0: 0.95 }
      ),
      porcelain: brittle(
        ["Porcelain", 2400, 70, 0.2, 40, 1.2, 1e11, 1.5, 1e3, 1500, "#f4f2ee"],
        { chi: -12 }
      ),
      brick: brittle(
        ["Brick", 1900, 15, 0.2, 2.5, 0.5, 1e7, 0.7, 840, 1400, "#b0603f"],
        { Y: 60, e0: 0.7, mu: 0.6 }
      ),
      zirconia: brittle(
        ["Zirconia", 6050, 205, 0.31, 500, 9, 1e10, 2.5, 450, 2950, "#eeeae2"],
        { chi: -8, e0: 0.95 }
      ),
      sic: brittle(
        [
          "Silicon carbide",
          3210,
          410,
          0.14,
          300,
          4,
          1e3,
          120,
          670,
          3e3,
          "#4d555c",
        ],
        { chi: -13, e0: 0.95 }
      ),
      si3n4: brittle(
        [
          "Silicon nitride",
          3200,
          310,
          0.27,
          600,
          6,
          1e12,
          30,
          700,
          2170,
          "#6b6d70",
        ],
        { chi: -9, e0: 0.95 }
      ),
      b4c: brittle(
        [
          "Boron carbide",
          2520,
          460,
          0.17,
          250,
          3,
          0.1,
          30,
          950,
          2720,
          "#3e4043",
        ],
        { e0: 0.95 }
      ),
      wc: brittle(
        [
          "Tungsten carbide",
          14900,
          630,
          0.22,
          900,
          12,
          2e-7,
          85,
          210,
          3060,
          "#6e747b",
        ],
        { mur: 1.02, e0: 0.95 }
      ),
      mgo: brittle(
        ["Magnesia", 3580, 290, 0.18, 100, 2, 1e12, 45, 930, 3125, "#efefe8"],
        { chi: -11 }
      ),
      batio: brittle(
        [
          "Barium titanate",
          6020,
          110,
          0.3,
          50,
          1,
          1e10,
          4,
          430,
          1898,
          "#e5dcc6",
        ],
        {}
      ),
    },
    Superconductors: {
      ybco: brittle(
        [
          "YBCO superconductor",
          6300,
          150,
          0.3,
          30,
          1.5,
          1e-5,
          5,
          400,
          1290,
          "#26282c",
        ],
        { chi: 10, Tsc: 92, Bsc: 25, pins: true, Jc: 2e7, e0: 0.7 }
      ),
      bscco: brittle(
        [
          "BSCCO superconductor",
          6500,
          100,
          0.25,
          30,
          1.2,
          1e-5,
          2,
          400,
          1160,
          "#2e2b2b",
        ],
        { chi: 10, Tsc: 108, Bsc: 8, pins: true, Jc: 2e7, e0: 0.7 }
      ),
      mgb2: brittle(
        [
          "Magnesium diboride",
          2570,
          150,
          0.18,
          60,
          2,
          1e-7,
          40,
          700,
          1100,
          "#33363c",
        ],
        { chi: 5, Tsc: 39, Bsc: 14, pins: true, Jc: 1e9, e0: 0.8 }
      ),
      nbti: a(
        [
          "Niobium\u2013titanium",
          6e3,
          82,
          0.33,
          480,
          60,
          0.6,
          8,
          420,
          2100,
          200,
          "#8b8f98",
        ],
        { chi: 150, Tsc: 9.5, Bsc: 14, pins: true, Jc: 1e9 }
      ),
    },
    "Crystals and semiconductors": {
      pyro: brittle(
        [
          "Pyrolytic graphite",
          2200,
          25,
          0.2,
          60,
          1,
          4e-6,
          400,
          710,
          3900,
          "#33353a",
        ],
        { chi: -400, e0: 0.7, mu: 0.15 }
      ),
      Si: brittle(
        ["Silicon", 2329, 160, 0.27, 120, 0.9, 2300, 149, 712, 1687, "#6d7682"],
        { Lf: 179e4, chi: -4, e0: 0.95 }
      ),
      Ge: brittle(
        ["Germanium", 5323, 103, 0.26, 90, 0.6, 0.46, 60, 320, 1211, "#7f8288"],
        { Lf: 509e3, chi: -7, e0: 0.95 }
      ),
      gaas: brittle(
        [
          "Gallium arsenide",
          5317,
          86,
          0.31,
          65,
          0.46,
          33e5,
          50,
          330,
          1511,
          "#5c5b63",
        ],
        { chi: -16 }
      ),
      diamond: brittle(
        ["Diamond", 3515, 1050, 0.1, 2800, 5, 1e13, 2200, 509, 3900, "#e3f1f7"],
        { chi: -22, e0: 0.98, mu: 0.1 }
      ),
      quartz: brittle(
        ["Quartz", 2650, 97, 0.08, 60, 1, 1e12, 8, 740, 1943, "#e7e3ec"],
        { chi: -14, e0: 0.95 }
      ),
      sapphire: brittle(
        ["Sapphire", 3980, 400, 0.27, 400, 2, 1e14, 38, 760, 2323, "#5b7fc7"],
        { chi: -18, e0: 0.95 }
      ),
      salt: brittle(
        ["Rock salt", 2165, 40, 0.25, 5, 0.2, 1e10, 6, 864, 1074, "#f1ece8"],
        { Lf: 48e4, chi: -14, e0: 0.8 }
      ),
      fluorite: brittle(
        ["Fluorite", 3180, 76, 0.28, 35, 0.35, 1e12, 9.7, 854, 1691, "#b79fd6"],
        { chi: -14 }
      ),
      calcite: brittle(
        ["Calcite", 2711, 80, 0.3, 10, 0.2, 1e12, 3.6, 820, 1100, "#f2eee2"],
        { chi: -13 }
      ),
    },
    "Stone and earth": {
      marble: brittle(
        ["Marble", 2700, 55, 0.25, 8, 1, 1e8, 2.8, 880, 1100, "#e8e6e3"],
        { Y: 1e3, e0: 0.8, mu: 0.5, chi: -13 }
      ),
      limestone: brittle(
        ["Limestone", 2500, 40, 0.25, 6, 0.8, 1e6, 1.8, 900, 1100, "#d8d0b9"],
        { Y: 700, e0: 0.75, mu: 0.6 }
      ),
      sandstone: brittle(
        ["Sandstone", 2300, 20, 0.2, 5, 0.7, 1e5, 2.3, 920, 1800, "#cda873"],
        { Y: 500, e0: 0.7, mu: 0.6 }
      ),
      basalt: brittle(
        ["Basalt", 2950, 80, 0.25, 13, 2, 1e5, 1.7, 840, 1450, "#55565a"],
        { Y: 2e3, e0: 0.85, mu: 0.6, mur: 1.02 }
      ),
      obsidian: brittle(
        ["Obsidian", 2400, 70, 0.2, 40, 0.8, 1e10, 1.3, 850, 1200, "#1f2024"],
        {}
      ),
      slate: brittle(
        ["Slate", 2750, 60, 0.2, 10, 1.5, 1e6, 2, 760, 1500, "#5f6b75"],
        { Y: 1e3, mu: 0.5 }
      ),
    },
    "Plastics and rubber": {
      ptfe: tough(
        ["Teflon (PTFE)", 2200, 0.5, 0.46, 23, 1e16, 0.25, 1e3, 600, "#f7f7f4"],
        { mu: 0.05, chi: -10 }
      ),
      pp: tough(
        ["Polypropylene", 905, 1.4, 0.42, 33, 1e14, 0.2, 1800, 438, "#e9ece8"],
        { mu: 0.3, chi: -9 }
      ),
      pvc: tough(["PVC", 1400, 3, 0.38, 50, 1e14, 0.19, 1e3, 480, "#d9dde2"], {
        chi: -10,
      }),
      ps: brittle(
        [
          "Polystyrene",
          1050,
          3.2,
          0.34,
          45,
          1,
          1e15,
          0.13,
          1300,
          373,
          "#eef1f3",
        ],
        { chi: -8, e0: 0.85 }
      ),
      pmma: brittle(
        [
          "Acrylic (PMMA)",
          1180,
          3,
          0.37,
          65,
          1.2,
          1e14,
          0.19,
          1450,
          378,
          "#dff0f5",
        ],
        { chi: -9, e0: 0.85 }
      ),
      pc: tough(
        ["Polycarbonate", 1200, 2.4, 0.37, 62, 1e14, 0.2, 1200, 420, "#d8e4ec"],
        { chi: -9 }
      ),
      pa: tough(
        ["Nylon 6,6", 1140, 2.9, 0.39, 75, 1e12, 0.25, 1700, 535, "#ece6d6"],
        { mu: 0.25, chi: -9 }
      ),
      pet: tough(["PET", 1380, 3, 0.39, 60, 1e14, 0.2, 1100, 528, "#dde8ea"], {
        chi: -9,
      }),
      abs: tough(
        ["ABS", 1050, 2.3, 0.39, 43, 1e14, 0.17, 1400, 378, "#ddd7c8"],
        { chi: -8 }
      ),
      epoxy: brittle(
        ["Epoxy", 1200, 3, 0.35, 60, 0.7, 1e13, 0.2, 1100, 400, "#e0cf9a"],
        { chi: -9 }
      ),
      kevlar: tough(
        [
          "Kevlar fibre",
          1440,
          112,
          0.36,
          3600,
          1e13,
          0.04,
          1420,
          770,
          "#dcbf52",
        ],
        { chi: -9 }
      ),
      silicone: tough(
        [
          "Silicone rubber",
          1100,
          5e-3,
          0.49,
          void 0,
          1e13,
          0.2,
          1300,
          520,
          "#c9cfd6",
        ],
        { e0: 0.75, mu: 0.9, chi: -8 }
      ),
      foam: tough(
        [
          "Polystyrene foam",
          25,
          5e-3,
          0.1,
          0.1,
          1e15,
          0.035,
          1300,
          373,
          "#fafafa",
        ],
        { e0: 0.5, mu: 0.5 }
      ),
      cfrp: tough(
        [
          "Carbon fibre composite",
          1600,
          135,
          0.3,
          1500,
          1e-4,
          7,
          900,
          450,
          "#2f3337",
        ],
        { e0: 0.85, mu: 0.3 }
      ),
    },
    "Wood and living things": {
      pine: tough(
        ["Pine", 500, 10, 0.35, 40, 1e14, 0.12, 1700, 570, "#dcb982"],
        { mu: 0.45 }
      ),
      balsa: tough(
        ["Balsa", 160, 3.4, 0.3, 14, 1e14, 0.05, 1700, 570, "#ecd9b2"],
        { mu: 0.45 }
      ),
      ebony: tough(
        ["Ebony", 1120, 17, 0.35, 90, 1e13, 0.2, 1700, 570, "#3a2d28"],
        { mu: 0.4 }
      ),
      bamboo: tough(
        ["Bamboo", 700, 18, 0.3, 120, 1e13, 0.17, 1700, 570, "#cdbb6a"],
        { mu: 0.4 }
      ),
      cork: tough(
        ["Cork", 200, 0.02, 0.05, 1, 1e12, 0.045, 1900, 520, "#c49a68"],
        { e0: 0.6, mu: 0.6 }
      ),
      bone: brittle(
        ["Bone", 1900, 18, 0.3, 130, 4, 50, 0.5, 1300, 500, "#efe6cf"],
        { e0: 0.7, chi: -9 }
      ),
      enamel: brittle(
        [
          "Tooth enamel",
          2900,
          84,
          0.3,
          20,
          0.8,
          1e4,
          0.9,
          750,
          1500,
          "#f7f3e6",
        ],
        {}
      ),
      wax: tough(
        ["Beeswax", 960, 0.05, 0.4, 0.5, 1e13, 0.25, 2500, 336, "#e8c65b"],
        { Lf: 177e3, e0: 0.4 }
      ),
    },
    Liquids: {
      ethanol: liquid(
        ["Ethanol", 789, 0.9, 1e7, 0.17, 2440, 159, 351.4, 846, 1.2, "#e4eef7"],
        { chi: -7.2 }
      ),
      methanol: liquid(
        [
          "Methanol",
          792,
          0.82,
          1e6,
          0.2,
          2530,
          175.6,
          337.8,
          1100,
          0.59,
          "#e2edf5",
        ],
        { chi: -6.7 }
      ),
      acetone: liquid(
        [
          "Acetone",
          784,
          0.8,
          1e6,
          0.16,
          2160,
          178.5,
          329.2,
          518,
          0.32,
          "#eaf1f4",
        ],
        { chi: -5.8 }
      ),
      glycerol: liquid(
        [
          "Glycerol",
          1261,
          4.35,
          1e7,
          0.29,
          2430,
          291,
          563,
          662,
          1410,
          "#eee9dc",
        ],
        { chi: -9.8 }
      ),
      benzene: liquid(
        [
          "Benzene",
          877,
          1.05,
          1e12,
          0.14,
          1740,
          278.7,
          353.2,
          394,
          0.65,
          "#eef0dc",
        ],
        { chi: -7.7 }
      ),
      hexane: liquid(
        [
          "Hexane",
          659,
          0.65,
          1e13,
          0.12,
          2260,
          178,
          341.9,
          335,
          0.31,
          "#f1f4f0",
        ],
        { chi: -7.1 }
      ),
      ccl4: liquid(
        [
          "Carbon tetrachloride",
          1594,
          0.95,
          1e13,
          0.1,
          850,
          250.3,
          349.9,
          194,
          0.97,
          "#e9efe9",
        ],
        { chi: -8.6 }
      ),
      petrol: liquid(
        ["Petrol", 740, 1, 1e11, 0.14, 2200, 215, 370, 350, 0.6, "#ecd58a"],
        { chi: -8 }
      ),
      olive: liquid(
        ["Olive oil", 911, 1.6, 1e10, 0.17, 1970, 267, 570, 250, 84, "#cfc04a"],
        { chi: -8 }
      ),
      honey: liquid(
        ["Honey", 1420, 5, 1e3, 0.5, 2500, 230, 385, 1500, 1e4, "#d99a2b"],
        { chi: -9 }
      ),
      acid: liquid(
        [
          "Sulfuric acid (98%)",
          1830,
          3,
          0.1,
          0.33,
          1420,
          283.5,
          610,
          511,
          26.7,
          "#e8e3cf",
        ],
        { chi: -10 }
      ),
      bromine: liquid(
        [
          "Bromine",
          3103,
          1.9,
          1e10,
          0.12,
          474,
          265.8,
          332,
          188,
          0.94,
          "#8c2f17",
        ],
        { chi: -13.8 }
      ),
      galinstan: liquid(
        [
          "Galinstan",
          6440,
          40,
          289e-9,
          16.5,
          296,
          254,
          1573,
          3e3,
          2.4,
          "#c6ccd4",
        ],
        {}
      ),
      ln2: liquid(
        [
          "Liquid nitrogen (77 K)",
          807,
          0.3,
          1e13,
          0.145,
          2040,
          63.2,
          77.4,
          199,
          0.16,
          "#dbe9f5",
        ],
        { chi: -5, T: 77.4 }
      ),
      lox: liquid(
        [
          "Liquid oxygen (90 K)",
          1141,
          0.9,
          1e13,
          0.15,
          1700,
          54.4,
          90.2,
          213,
          0.19,
          "#a9c8ee",
        ],
        { chi: 3450, T: 90.2 }
      ),
      lhe: liquid(
        [
          "Liquid helium (4.2 K)",
          125,
          5e-3,
          1e13,
          0.019,
          5300,
          1,
          4.22,
          20.7,
          33e-4,
          "#f0e9f7",
        ],
        { chi: -0.8, T: 4.22 }
      ),
    },
    Gases: {
      H2: gas(
        ["Hydrogen", 2.016, 8.8, 182, 14300, 1.41, 14, 20.3, 446, "#dfe8f7"],
        { chi: -21e-4 }
      ),
      He: gas(
        ["Helium", 4.0026, 19.6, 151, 5193, 1.667, 1, 4.22, 20.7, "#f3e3ee"],
        { chi: -1e-3 }
      ),
      CH4: gas(
        ["Methane", 16.043, 11, 33, 2220, 1.31, 90.7, 111.7, 511, "#e0ecdc"],
        { chi: -9e-3 }
      ),
      NH3: gas(
        [
          "Ammonia",
          17.031,
          9.9,
          24.5,
          2130,
          1.31,
          195.4,
          239.8,
          1370,
          "#dcefe9",
        ],
        { chi: -0.01 }
      ),
      Ne: gas(
        ["Neon", 20.18, 31.3, 48.5, 1030, 1.667, 24.6, 27.1, 85, "#f7ddd2"],
        { chi: -38e-4 }
      ),
      CO: gas(
        [
          "Carbon monoxide",
          28.01,
          17.5,
          25,
          1040,
          1.4,
          68,
          81.6,
          216,
          "#e6e6e6",
        ],
        { chi: -5e-3 }
      ),
      N2: gas(
        ["Nitrogen", 28.014, 17.6, 25.5, 1040, 1.4, 63.2, 77.4, 199, "#e2eaf4"],
        { chi: -67e-4 }
      ),
      air: gas(
        ["Air", 28.965, 18.1, 25.7, 1006, 1.4, 58, 78.8, 205, "#eaf1f8"],
        { chi: 0.37 }
      ),
      O2: gas(
        ["Oxygen", 31.998, 20.3, 26.2, 918, 1.4, 54.4, 90.2, 213, "#d5e3f7"],
        { chi: 1.9 }
      ),
      Ar: gas(
        ["Argon", 39.95, 22.3, 17.5, 520, 1.667, 83.8, 87.3, 161, "#e7def5"],
        { chi: -0.011 }
      ),
      CO2: gas(
        [
          "Carbon dioxide",
          44.009,
          14.7,
          16.3,
          844,
          1.3,
          216.6,
          194.7,
          571,
          "#e8e8ea",
        ],
        { chi: -0.012 }
      ),
      C3H8: gas(
        ["Propane", 44.097, 8, 17.7, 1670, 1.13, 85.5, 231, 426, "#ecebd9"],
        { chi: -0.02 }
      ),
      Cl2: gas(
        ["Chlorine", 70.9, 13.3, 8.8, 479, 1.33, 171.6, 239.1, 288, "#d6e39a"],
        { chi: -0.021 }
      ),
      Kr: gas(
        ["Krypton", 83.798, 25, 9.4, 248, 1.667, 115.8, 119.9, 108, "#e4f0ea"],
        { chi: -0.016 }
      ),
      Xe: gas(
        ["Xenon", 131.29, 22.8, 5.5, 158, 1.667, 161.4, 165, 96, "#d9e2f2"],
        { chi: -0.025 }
      ),
      SF6: gas(
        [
          "Sulfur hexafluoride",
          146.06,
          15.2,
          12.9,
          664,
          1.1,
          222.3,
          209.3,
          153,
          "#e9e6db",
        ],
        { chi: -0.023 }
      ),
    },
  };
  var OLD = {
    Al: ["Metals", { chi: 20.7, Tsc: 1.18, Bsc: 0.0105 }],
    Cu: ["Metals", { chi: -9.6 }],
    Ag: ["Metals", { chi: -24 }],
    Au: ["Metals", { chi: -34 }],
    Fe: ["Metals", { Tc: 1043 }],
    Ni: ["Metals", { Tc: 627 }],
    Co: ["Metals", { Tc: 1388 }],
    Ti: ["Metals", { chi: 181 }],
    W: ["Metals", { chi: 78 }],
    Pt: ["Metals", { chi: 279 }],
    Pb: ["Metals", { chi: -16, Tsc: 7.2, Bsc: 0.0803 }],
    Sn: ["Metals", { chi: 2.4, Tsc: 3.72, Bsc: 0.0305 }],
    Zn: ["Metals", { chi: -16 }],
    Mg: ["Metals", { chi: 12 }],
    steel: ["Alloys", { Tc: 1043 }],
    hard: ["Alloys", { Tc: 1033 }],
    inox: ["Alloys"],
    sife: ["Alloys", { Tc: 1010 }],
    brass: ["Alloys", { chi: -8 }],
    bronze: ["Alloys", { chi: -8 }],
    nichrome: ["Alloys", { chi: 400 }],
    chromel: ["Alloys", { chi: 400 }],
    constantan: ["Alloys", { chi: 400 }],
    glass: ["Glass and ceramics", { chi: -13 }],
    alumina: ["Glass and ceramics", { chi: -18 }],
    ferrite: ["Magnets", { Tc: 500, name: "Soft ferrite (coil cores)" }],
    graphite: ["Crystals and semiconductors", { chi: -170 }],
    granite: ["Stone and earth"],
    concrete: ["Stone and earth"],
    ice: ["Crystals and semiconductors", { chi: -9 }],
    oak: ["Wood and living things"],
    rubber: ["Plastics and rubber", { chi: -8 }],
    poly: ["Plastics and rubber", { chi: -9 }],
    pure: ["Liquids", { chi: -9.05, eta: 1002e-6, Tf: 273.15, Tb: 373.15 }],
    tap: ["Liquids", { chi: -9.05, eta: 1002e-6, Tf: 273.15, Tb: 373.15 }],
    sea: ["Liquids", { chi: -9, eta: 108e-5, Tf: 271.2, Tb: 374 }],
    oil: ["Liquids", { chi: -8, eta: 0.02, Tf: 223, Tb: 570 }],
    Hg: ["Liquids", { chi: -28, eta: 155e-5, Tf: 234.3, Tb: 629.9 }],
  };
  function fillIn(list) {
    for (const [k, [grp, more]] of Object.entries(OLD))
      Object.assign(list[k], { grp }, more);
    for (const [grp, rows] of Object.entries(MORE))
      for (const [k, v] of Object.entries(rows)) {
        if (list[k]) throw new Error(`two materials called ${k}`);
        list[k] = { ...v, grp };
      }
    for (const [k, x] of Object.entries(SWELL)) {
      if (!list[k]) throw new Error(`no material called ${k}`);
      list[k].ex = x * 1e-6;
    }
  }
  var SWELL = {
    Al: 23.1,
    Cu: 16.5,
    Ag: 18.9,
    Au: 14.2,
    Fe: 11.8,
    Ni: 13.4,
    Co: 13,
    Ti: 8.6,
    W: 4.5,
    Pt: 8.8,
    Pb: 28.9,
    Sn: 22,
    Zn: 30.2,
    Mg: 24.8,
    steel: 11.7,
    hard: 11.5,
    inox: 17.3,
    sife: 12,
    brass: 19,
    bronze: 18,
    nichrome: 13.4,
    chromel: 13.1,
    constantan: 14.9,
    glass: 9,
    alumina: 7,
    ferrite: 10,
    graphite: 4,
    granite: 8,
    concrete: 11,
    ice: 51,
    oak: 5,
    rubber: 220,
    poly: 150,
    Li: 46,
    Be: 11.3,
    Na: 71,
    K: 83.3,
    Ca: 22.3,
    V: 8.4,
    Cr: 4.9,
    Zr: 5.7,
    Nb: 7.3,
    Mo: 4.8,
    Rh: 8.2,
    Pd: 11.8,
    Cd: 30.8,
    In: 32.1,
    Ga: 18,
    Ta: 6.3,
    Re: 6.2,
    Ir: 6.4,
    Nd: 9.6,
    U: 13.9,
    Bi: 13.4,
    al6061: 23.6,
    dural: 23.2,
    ti64: 8.6,
    inconel: 13,
    monel: 13.9,
    invar: 1.2,
    maraging: 10.1,
    becu: 17.5,
    cupronickel: 16.2,
    manganin: 18,
    sterling: 19,
    solder: 24.7,
    nitinol: 11,
    castiron: 10.5,
    smco: 10,
    alnico: 11.5,
    hexa: 10,
    silica: 0.55,
    pyrex: 3.3,
    tempered: 9,
    crystal: 9,
    porcelain: 6,
    brick: 5.5,
    zirconia: 10.5,
    sic: 4,
    si3n4: 3,
    b4c: 5,
    wc: 5.5,
    mgo: 10.8,
    Si: 2.6,
    Ge: 5.9,
    gaas: 5.7,
    diamond: 1.1,
    quartz: 11.6,
    sapphire: 5.6,
    salt: 40,
    fluorite: 18.9,
    marble: 8,
    limestone: 6,
    sandstone: 11,
    basalt: 6,
    slate: 9,
    ptfe: 125,
    pp: 100,
    pvc: 60,
    ps: 70,
    pmma: 72,
    pc: 67,
    pa: 80,
    pet: 65,
    abs: 80,
    epoxy: 55,
    silicone: 270,
    foam: 70,
    pine: 5,
    bamboo: 4,
  };
  var MU0 = 4e-7 * Math.PI;
  var mur = (a2) => a2.mur ?? 1 + (a2.chi ?? 0) * 1e-6;
  var moment = (a2, r) => ((a2.Br ?? 0) * (4 / 3) * Math.PI * r ** 3) / MU0;
  var pull = (a2, r) => {
    const u = mur(a2);
    return {
      alpha: ((4 * Math.PI * r ** 3) / MU0) * ((u - 1) / (u + 2)),
      most: a2.Bs ? (a2.Bs * (4 / 3) * Math.PI * r ** 3) / MU0 : Infinity,
      /** field inside it for a unit field outside */
      inside: (3 * u) / (u + 2),
    };
  };
  function stillMagnetic(a2, T) {
    if (!a2.Tc) return a2.Br || a2.Bs ? 1 : 0;
    const at2 = (t) => {
      if (t >= a2.Tc) return 0;
      let m2 = 1;
      for (let i = 0; i < 200; i++) m2 = Math.tanh((m2 * a2.Tc) / t);
      return m2;
    };
    return at2(T) / at2(293.15);
  }

  // src/mechanics/matter.ts
  var metal2 = (
    kind,
    [name, rho, E, nu, Y, re, al, k, c, Tm, Lf, S, tint, mur2, Bs]
  ) => ({
    name,
    kind,
    rho,
    E,
    nu,
    Y,
    e0: 0.95,
    mu: 0.4,
    re: re * 1e-8,
    al: al * 1e-3,
    k,
    c,
    Tm,
    Lf: Lf * 1e3,
    S,
    tint,
    mur: mur2,
    Bs,
  });
  var M = (r) => metal2("metal", r);
  var A = (r) => metal2("alloy", r);
  var MATERIALS = {
    Al: M([
      "Aluminium",
      2700,
      70,
      0.33,
      95,
      2.65,
      4.3,
      237,
      897,
      933,
      397,
      -1.7,
      "#c9ced6",
    ]),
    Cu: M([
      "Copper",
      8960,
      125,
      0.34,
      200,
      1.68,
      3.93,
      401,
      385,
      1358,
      205,
      1.84,
      "#c77b4f",
    ]),
    Ag: M([
      "Silver",
      10490,
      83,
      0.37,
      55,
      1.59,
      3.8,
      429,
      235,
      1235,
      105,
      1.51,
      "#dcdfe4",
    ]),
    Au: M([
      "Gold",
      19300,
      79,
      0.42,
      120,
      2.21,
      3.7,
      318,
      129,
      1337,
      63,
      1.94,
      "#e0b94a",
    ]),
    Fe: M([
      "Iron",
      7874,
      211,
      0.29,
      130,
      9.7,
      6,
      80,
      449,
      1811,
      247,
      15,
      "#8f959e",
      5e3,
      2.15,
    ]),
    Ni: M([
      "Nickel",
      8908,
      200,
      0.31,
      140,
      7,
      6,
      91,
      444,
      1728,
      297,
      -19.5,
      "#a9a99c",
      600,
      0.61,
    ]),
    Co: M([
      "Cobalt",
      8900,
      209,
      0.31,
      225,
      6.2,
      6,
      100,
      421,
      1768,
      263,
      -30.8,
      "#8d95a5",
      250,
      1.79,
    ]),
    Ti: M([
      "Titanium",
      4506,
      116,
      0.32,
      275,
      42,
      3.8,
      21.9,
      523,
      1941,
      295,
      void 0,
      "#a3a7ad",
    ]),
    W: M([
      "Tungsten",
      19250,
      411,
      0.28,
      750,
      5.3,
      4.5,
      173,
      132,
      3695,
      192,
      void 0,
      "#7c8088",
    ]),
    Pt: M([
      "Platinum",
      21450,
      168,
      0.38,
      125,
      10.6,
      3.92,
      72,
      133,
      2041,
      113,
      -5.3,
      "#d5d6d2",
    ]),
    Pb: M([
      "Lead",
      11340,
      16,
      0.44,
      12,
      20.8,
      4.2,
      35,
      129,
      600.6,
      23,
      -1.05,
      "#6f7480",
    ]),
    Sn: M([
      "Tin",
      7265,
      50,
      0.36,
      11,
      11.5,
      4.5,
      67,
      228,
      505,
      59,
      -1,
      "#c4c8cc",
    ]),
    Zn: M([
      "Zinc",
      7134,
      108,
      0.25,
      100,
      5.9,
      4.2,
      116,
      388,
      692.7,
      112,
      2.4,
      "#aeb6bf",
    ]),
    Mg: M([
      "Magnesium",
      1738,
      45,
      0.29,
      90,
      4.4,
      4.1,
      156,
      1023,
      923,
      349,
      -1.5,
      "#c9cbc6",
    ]),
    steel: A([
      "Carbon steel",
      7850,
      205,
      0.29,
      350,
      14.3,
      4,
      50,
      490,
      1700,
      247,
      void 0,
      "#7d8590",
      100,
      2,
    ]),
    hard: A([
      "Hard steel",
      7810,
      208,
      0.3,
      1900,
      21.5,
      3,
      46,
      475,
      1690,
      247,
      void 0,
      "#6d7683",
      60,
      1.9,
    ]),
    inox: A([
      "Stainless steel",
      8e3,
      193,
      0.29,
      215,
      72,
      0.94,
      16.2,
      500,
      1673,
      260,
      void 0,
      "#a5adb6",
      1.02,
    ]),
    sife: A([
      "Silicon steel",
      7650,
      200,
      0.29,
      300,
      47,
      1,
      27,
      460,
      1750,
      247,
      void 0,
      "#818891",
      4e3,
      2,
    ]),
    brass: A([
      "Brass",
      8530,
      110,
      0.35,
      200,
      6.2,
      1.5,
      120,
      375,
      1188,
      170,
      void 0,
      "#d1ab4e",
    ]),
    bronze: A([
      "Bronze",
      8800,
      110,
      0.34,
      150,
      12,
      1,
      65,
      380,
      1223,
      190,
      void 0,
      "#b5803f",
    ]),
    nichrome: A([
      "Nichrome",
      8400,
      220,
      0.3,
      350,
      110,
      0.17,
      11.3,
      450,
      1673,
      300,
      void 0,
      "#9a9184",
    ]),
    chromel: A([
      "Chromel",
      8730,
      186,
      0.3,
      250,
      70.6,
      0.32,
      19,
      448,
      1693,
      300,
      21.5,
      "#aaa79e",
    ]),
    constantan: A([
      "Constantan",
      8900,
      162,
      0.33,
      200,
      49,
      0.03,
      20,
      395,
      1500,
      230,
      -38.9,
      "#b9977c",
    ]),
    glass: {
      name: "Glass",
      kind: "solid",
      rho: 2500,
      E: 70,
      nu: 0.22,
      st: 50,
      K: 0.75,
      e0: 0.95,
      mu: 0.5,
      re: 1e11,
      al: 0,
      k: 1,
      c: 840,
      Tm: 1e3,
      tint: "#a9d3dc",
    },
    alumina: {
      name: "Ceramic (alumina)",
      kind: "solid",
      rho: 3900,
      E: 370,
      nu: 0.22,
      st: 300,
      K: 4,
      e0: 0.95,
      mu: 0.5,
      re: 1e12,
      al: 0,
      k: 30,
      c: 880,
      Tm: 2345,
      Lf: 107e4,
      tint: "#f0ede4",
    },
    ferrite: {
      name: "Ferrite",
      kind: "solid",
      rho: 4800,
      E: 124,
      nu: 0.28,
      st: 40,
      K: 1,
      e0: 0.9,
      mu: 0.4,
      re: 5,
      al: 0,
      k: 4,
      c: 750,
      Tm: 1600,
      mur: 2e3,
      Bs: 0.45,
      tint: "#4a4c52",
    },
    graphite: {
      name: "Graphite",
      kind: "solid",
      rho: 1800,
      E: 11,
      nu: 0.2,
      st: 28,
      K: 1,
      Y: 70,
      e0: 0.7,
      mu: 0.15,
      re: 1e-5,
      al: -5e-4,
      k: 120,
      c: 710,
      Tm: 3900,
      tint: "#3c3f45",
    },
    granite: {
      name: "Granite",
      kind: "solid",
      rho: 2650,
      E: 55,
      nu: 0.25,
      st: 12,
      K: 1.5,
      Y: 2e3,
      e0: 0.85,
      mu: 0.6,
      re: 1e6,
      al: 0,
      k: 2.8,
      c: 790,
      Tm: 1500,
      tint: "#a79c98",
    },
    concrete: {
      name: "Concrete",
      kind: "solid",
      rho: 2400,
      E: 30,
      nu: 0.2,
      st: 4,
      K: 1,
      Y: 200,
      e0: 0.8,
      mu: 0.6,
      re: 100,
      al: 0,
      k: 1.5,
      c: 880,
      Tm: 1450,
      tint: "#b8b6b0",
    },
    ice: {
      name: "Ice",
      kind: "solid",
      rho: 917,
      E: 9.3,
      nu: 0.33,
      st: 1.5,
      K: 0.11,
      Y: 10,
      e0: 0.8,
      mu: 0.05,
      re: 1e7,
      al: 0,
      k: 2.2,
      c: 2050,
      Tm: 273.15,
      Lf: 334e3,
      tint: "#cfe6f5",
    },
    oak: {
      name: "Oak",
      kind: "solid",
      rho: 700,
      E: 11,
      nu: 0.35,
      Y: 50,
      e0: 0.6,
      mu: 0.5,
      re: 1e14,
      al: 0,
      k: 0.17,
      c: 2e3,
      Tm: 570,
      tint: "#b98d5a",
    },
    rubber: {
      name: "Rubber",
      kind: "solid",
      rho: 930,
      E: 3e-3,
      nu: 0.499,
      e0: 0.83,
      mu: 1,
      re: 1e13,
      al: 0,
      k: 0.14,
      c: 1900,
      Tm: 470,
      tint: "#50484a",
    },
    poly: {
      name: "Polyethylene",
      kind: "solid",
      rho: 950,
      E: 1,
      nu: 0.42,
      Y: 26,
      e0: 0.75,
      mu: 0.25,
      re: 1e15,
      al: 0,
      k: 0.48,
      c: 1900,
      Tm: 403,
      Lf: 19e4,
      tint: "#e6e9ec",
    },
    pure: {
      name: "Pure water",
      kind: "liquid",
      rho: 998,
      E: 2.2,
      nu: 0.5,
      e0: 0,
      mu: 0,
      re: 182e3,
      al: 0,
      k: 0.6,
      c: 4184,
      Tm: 373.15,
      Lf: 2256e3,
      tint: "#a7cdeb",
    },
    tap: {
      name: "Tap water",
      kind: "liquid",
      rho: 998,
      E: 2.2,
      nu: 0.5,
      e0: 0,
      mu: 0,
      re: 20,
      al: 0,
      k: 0.6,
      c: 4184,
      Tm: 373.15,
      Lf: 2256e3,
      tint: "#8fbfe4",
    },
    sea: {
      name: "Sea water",
      kind: "liquid",
      rho: 1025,
      E: 2.3,
      nu: 0.5,
      e0: 0,
      mu: 0,
      re: 0.21,
      al: 0,
      k: 0.6,
      c: 3990,
      Tm: 374,
      Lf: 2256e3,
      tint: "#6fb0c4",
    },
    oil: {
      name: "Transformer oil",
      kind: "liquid",
      rho: 870,
      E: 1.6,
      nu: 0.5,
      e0: 0,
      mu: 0,
      re: 1e11,
      al: 0,
      k: 0.12,
      c: 1900,
      Tm: 570,
      Lf: 25e4,
      tint: "#e3cd7c",
    },
    Hg: {
      name: "Mercury",
      kind: "liquid",
      rho: 13534,
      E: 25,
      nu: 0.5,
      e0: 0,
      mu: 0,
      re: 96e-8,
      al: 9e-4,
      k: 8.3,
      c: 140,
      Tm: 629.9,
      Lf: 295e3,
      tint: "#b9bfc6",
    },
  };
  fillIn(MATERIALS);
  var need = (id) => {
    const m2 = MATERIALS[id];
    if (!m2) throw new Error(`no material called ${id}`);
    return m2;
  };
  var contactModulus = (a2, b) =>
    1e9 / ((1 - a2.nu ** 2) / a2.E + (1 - b.nu ** 2) / b.E);
  function hertz(m2, R, Es, v) {
    const k = (4 / 3) * Es * Math.sqrt(R);
    const U = 0.5 * m2 * v * v;
    const depth = ((5 * U) / (2 * k)) ** 0.4;
    return { k, depth, F: k * depth ** 1.5, time: v ? (2.94 * depth) / v : 0 };
  }
  var yieldSpeed = (m2, R, Es, Y) =>
    Math.sqrt((106 * R ** 3 * (Y * 1e6) ** 5) / (Es ** 4 * m2));
  function restitution(a2, b, m2, R, v) {
    const top = Math.min(a2.e0, b.e0);
    const Y = Math.min(a2.Y ?? Infinity, b.Y ?? Infinity);
    if (!Number.isFinite(Y) || !(v > 0)) return top;
    const r = yieldSpeed(m2, R, contactModulus(a2, b), Y) / v;
    if (r >= 1) return top;
    return (
      top *
      Math.sqrt((6 * Math.sqrt(3)) / 5) *
      Math.sqrt(1 - (r * r) / 6) *
      (r / (r + 2 * Math.sqrt(1.2 - (r * r) / 5))) ** 0.25
    );
  }
  var friction = (a2, b) => Math.sqrt(a2.mu * b.mu);
  var strength = (a2, d2) =>
    a2.st ? a2.st * 1e6 * (1e-6 / ((Math.PI / 6) * d2 ** 3)) ** 0.1 : Infinity;
  function breakSpeed(a2, b, d2, m2, R) {
    if (!a2.st) return Infinity;
    const { k } = hertz(m2, R, contactModulus(a2, b), 1);
    const F2 = (strength(a2, d2) * Math.PI * d2 * d2) / 2.8;
    const U = ((2 * k) / 5) * (F2 / k) ** (5 / 3);
    return Math.sqrt((2 * U) / m2);
  }
  var crackEnergy = (a2) =>
    (((a2.K ?? 0) * 1e6) ** 2 * (1 - a2.nu ** 2)) / (a2.E * 1e9);
  function pieceSize(a2, d2, v) {
    const c = Math.sqrt((a2.E * 1e9) / a2.rho);
    const s =
      ((Math.sqrt(20) * (a2.K ?? 1) * 1e6) / ((a2.rho * c * v) / d2)) **
      (2 / 3);
    return Math.min(d2 / 1.6, s);
  }
  var crackArea = (d2, s) =>
    3 * (Math.PI / 6) * d2 ** 3 * Math.max(0, 1 / s - 1 / d2);
  var SKIN = 930 * 13e-6;
  var ballMass = (a2, R) =>
    a2.rho * (4 / 3) * Math.PI * R ** 3 +
    (a2.kind === "gas" ? 4 * Math.PI * R * R * SKIN : 0);
  function ballRadius(a2, m2) {
    let R = ((3 * m2) / (4 * Math.PI * a2.rho)) ** (1 / 3);
    if (a2.kind === "gas")
      for (let i = 0; i < 60; i++)
        R -=
          (ballMass(a2, R) - m2) /
          (4 * Math.PI * R * R * a2.rho + 8 * Math.PI * R * SKIN);
    return R;
  }
  var outside = (id) => (need(id).kind === "gas" ? need("rubber") : need(id));
  var meeting = (a2, b, m2, R) => ({
    e: (v) => restitution(outside(a2), outside(b), m2, R, v),
    mu: friction(outside(a2), outside(b)),
  });
  var WATER = [0.018015, 1900, 25e-6];
  var VAPOUR = {
    pure: WATER,
    tap: WATER,
    sea: WATER,
    ethanol: [0.04607, 1600, 12e-6],
    methanol: [0.03204, 1400, 16e-6],
    acetone: [0.05808, 1300, 11e-6],
    benzene: [0.07811, 1050, 9e-6],
    hexane: [0.08618, 1660, 8e-6],
    ccl4: [0.1538, 540, 8e-6],
    bromine: [0.1598, 225, 1e-5],
  };
  function evaporation(id, T, P2, h) {
    const V = VAPOUR[id];
    if (!V || !(P2 > 0) || !(T > 0)) return void 0;
    const a2 = MATERIALS[id];
    const [M2, cv, D2] = V;
    const dc = a2.c - cv;
    const A2 = a2.Lf + dc * a2.Tm;
    const p =
      101325 *
      Math.exp(
        (-M2 / 8.314463) * (A2 * (1 / T - 1 / a2.Tm) + dc * Math.log(T / a2.Tm))
      );
    const share = Math.min(0.99, p / P2);
    return {
      p,
      L: A2 - dc * T,
      rate:
        ((M2 * h) / (29.1 * (214e-7 / D2) ** (2 / 3))) * -Math.log(1 - share),
    };
  }
  function boiling(id, P2) {
    const a2 = MATERIALS[id];
    const ice = a2.Tf ?? 273.15;
    if (!VAPOUR[id]) return [a2.Tm, a2.Lf ?? Infinity];
    let [lo, hi] = [ice, Math.max(1.6 * a2.Tm, ice)];
    for (let i = 0; i < 50; i++) {
      const T = (lo + hi) / 2;
      if (evaporation(id, T, 1, 0).p < P2) lo = T;
      else hi = T;
    }
    return [lo, evaporation(id, lo, 1, 0).L];
  }
  var resistivity = (a2, T) => a2.re * Math.max(0.05, 1 + a2.al * (T - 293.15));
  function bimetal(a2, b, L, h) {
    const n = a2.E / b.E;
    const bend = 24 / (h * (12 + (1 + n) * (1 + 1 / n)));
    return (((a2.ex ?? 0) - (b.ex ?? 0)) * bend * L * L) / 2;
  }
  function lightPast(b, step = 0.01) {
    const side = Math.sign(b) || 1;
    const way = [];
    const bend = (u2) => 1.5 * u2 * u2 - u2;
    let u = 0;
    let v = 1 / Math.max(Math.abs(b), 1e-9);
    let turn = null;
    for (let k = 0; k * step < 60; k++) {
      const h = step;
      const [a1, b1] = [v, bend(u)];
      const [a2, b2] = [v + (h / 2) * b1, bend(u + (h / 2) * a1)];
      const [a3, b3] = [v + (h / 2) * b2, bend(u + (h / 2) * a2)];
      const [a4, b4] = [v + h * b3, bend(u + h * a3)];
      const w = u + (h / 6) * (a1 + 2 * a2 + 2 * a3 + a4);
      const f = (k + 1) * h;
      if (w <= 0) {
        turn = k * h - u / v - Math.PI;
        break;
      }
      if (w >= 1) {
        const at2 = k * h + (h * (1 - u)) / (w - u);
        way.push([-Math.cos(at2), side * Math.sin(at2)]);
        break;
      }
      u = w;
      v += (h / 6) * (b1 + 2 * b2 + 2 * b3 + b4);
      way.push([-Math.cos(f) / u, (side * Math.sin(f)) / u]);
    }
    return { way, turn };
  }
  function demagnetising(l, d2) {
    const x = l / d2;
    if (Math.abs(x - 1) < 1e-3) return 1 / 3;
    if (x > 1) {
      const s2 = Math.sqrt(x * x - 1);
      return ((x / s2) * Math.log(x + s2) - 1) / (x * x - 1);
    }
    const s = Math.sqrt(1 - x * x);
    return (1 / (s * s)) * (1 - (x / s) * Math.acos(x));
  }
  function windCoil(N, l, d2, w, wire, core) {
    const mur2 = core?.mur ?? 1;
    const mu = mur2 / (1 + demagnetising(l, d2) * (mur2 - 1));
    const area = (Math.PI * d2 * d2) / 4;
    const L = (4e-7 * Math.PI * N * N * area * mu) / (l + 0.45 * d2);
    return {
      mu,
      L,
      r: (wire.re * N * Math.PI * d2) / ((Math.PI * w * w) / 4),
      /** field in the middle for each ampere */
      B1: (4e-7 * Math.PI * N * mu) / (l + 0.45 * d2),
    };
  }
  function bath(nx, ny, h, pins, a2) {
    const n = pins.length;
    const size = nx * ny;
    const at2 = pins.map(([i, j]) => j * nx + i);
    const maps = [];
    const apply = (x, y) => {
      for (let j = 0; j < ny; j++)
        for (let i = 0; i < nx; i++) {
          const p = j * nx + i;
          const wx = j === 0 || j === ny - 1 ? 0.5 : 1;
          const wy = i === 0 || i === nx - 1 ? 0.5 : 1;
          let s = 0;
          if (i > 0) s += wx * (x[p] - x[p - 1]);
          if (i < nx - 1) s += wx * (x[p] - x[p + 1]);
          if (j > 0) s += wy * (x[p] - x[p - nx]);
          if (j < ny - 1) s += wy * (x[p] - x[p + nx]);
          y[p] = s;
        }
    };
    for (let k = 1; k < n; k++) {
      const x = new Float64Array(size);
      const r = new Float64Array(size);
      const y = new Float64Array(size);
      r[at2[k]] += 1;
      r[at2[0]] -= 1;
      const p = r.slice();
      let rr = 2;
      for (let it = 0; it < 6 * (nx + ny) && rr > 1e-16; it++) {
        apply(p, y);
        let py = 0;
        for (let i = 0; i < size; i++) py += p[i] * y[i];
        if (!(py > 0)) break;
        const al = rr / py;
        let next = 0;
        for (let i = 0; i < size; i++) {
          x[i] += al * p[i];
          r[i] -= al * y[i];
          next += r[i] * r[i];
        }
        const be = next / rr;
        rr = next;
        for (let i = 0; i < size; i++) p[i] = r[i] + be * p[i];
      }
      maps.push(x);
    }
    const well = Math.log((0.2079 * h) / a2) / (2 * Math.PI);
    const m2 = n - 1;
    const Z = Array.from({ length: m2 }, (_, i) =>
      Array.from(
        { length: m2 },
        (_2, j) =>
          maps[i][at2[j + 1]] - maps[i][at2[0]] + well + (i === j ? well : 0)
      )
    );
    const G = Z.map((row, i) => [...row, ...row.map((_, j) => +(i === j))]);
    for (let c = 0; c < m2; c++) {
      let b = c;
      for (let i = c; i < m2; i++)
        if (Math.abs(G[i][c]) > Math.abs(G[b][c])) b = i;
      [G[c], G[b]] = [G[b], G[c]];
      const d2 = G[c][c];
      for (let j = 0; j < 2 * m2; j++) G[c][j] /= d2;
      for (let i = 0; i < m2; i++)
        if (i !== c && G[i][c]) {
          const f = G[i][c];
          for (let j = 0; j < 2 * m2; j++) G[i][j] -= f * G[c][j];
        }
    }
    const g = Array.from({ length: n }, () => new Array(n).fill(0));
    for (let i = 0; i < m2; i++) {
      let sum = 0;
      for (let j = 0; j < m2; j++) {
        const v = G[i][j + m2];
        sum += v;
        if (i !== j) g[i + 1][j + 1] = Math.max(0, -v);
      }
      g[i + 1][0] = g[0][i + 1] = Math.max(0, sum);
    }
    return { g, maps };
  }

  // src/mechanics/dd.ts
  var dd_exports = {};
  __export(dd_exports, {
    ONE: () => ONE,
    PI: () => PI,
    ZERO: () => ZERO,
    abs: () => abs,
    add: () => add,
    atan2: () => atan2,
    dd: () => dd,
    div: () => div,
    frac: () => frac,
    fromDecimal: () => fromDecimal,
    mul: () => mul,
    mulN: () => mulN,
    neg: () => neg,
    powi: () => powi,
    sincos: () => sincos,
    sqrt: () => sqrt,
    sub: () => sub,
    toNumber: () => toNumber,
    toString: () => toString,
  });
  var SPLIT = 134217729;
  function twoSum(a2, b) {
    const s = a2 + b;
    const bb = s - a2;
    return [s, a2 - (s - bb) + (b - bb)];
  }
  function quickTwoSum(a2, b) {
    const s = a2 + b;
    return [s, b - (s - a2)];
  }
  function twoProd(a2, b) {
    const p = a2 * b;
    let t = SPLIT * a2;
    const ah = t - (t - a2);
    const al = a2 - ah;
    t = SPLIT * b;
    const bh = t - (t - b);
    const bl = b - bh;
    return [p, ah * bh - p + ah * bl + al * bh + al * bl];
  }
  var dd = (x) => [x, 0];
  var ZERO = [0, 0];
  var ONE = [1, 0];
  function add(a2, b) {
    const [s, e] = twoSum(a2[0], b[0]);
    const [t, f] = twoSum(a2[1], b[1]);
    const [s2, e2] = quickTwoSum(s, e + t);
    return quickTwoSum(s2, e2 + f);
  }
  var neg = (a2) => [-a2[0], -a2[1]];
  var sub = (a2, b) => add(a2, neg(b));
  function mul(a2, b) {
    const [p, e] = twoProd(a2[0], b[0]);
    return quickTwoSum(p, e + a2[0] * b[1] + a2[1] * b[0]);
  }
  function mulN(a2, b) {
    const [p, e] = twoProd(a2[0], b);
    return quickTwoSum(p, e + a2[1] * b);
  }
  function div(a2, b) {
    const q1 = a2[0] / b[0];
    let r = sub(a2, mulN(b, q1));
    const q2 = r[0] / b[0];
    r = sub(r, mulN(b, q2));
    const q3 = r[0] / b[0];
    return add(quickTwoSum(q1, q2), [q3, 0]);
  }
  function sqrt(a2) {
    if (a2[0] <= 0) return ZERO;
    const y = Math.sqrt(a2[0]);
    const yy = twoProd(y, y);
    const r = sub(a2, yy);
    return add([y, 0], [r[0] / (2 * y), 0]);
  }
  function powi(a2, n) {
    if (n === 0) return ONE;
    if (n < 0) return div(ONE, powi(a2, -n));
    let r = ONE;
    let b = a2;
    while (n) {
      if (n & 1) r = mul(r, b);
      b = mul(b, b);
      n >>= 1;
    }
    return r;
  }
  var abs = (a2) => (a2[0] < 0 ? neg(a2) : a2);
  var toNumber = (a2) => a2[0] + a2[1];
  var frac = (p, q) => div([p, 0], [q, 0]);
  function fromDecimal(x) {
    if (!Number.isFinite(x) || Number.isInteger(x)) return [x, 0];
    const m2 = /^(-?)(\d+)(?:\.(\d+))?(?:e([+-]?\d+))?$/.exec(String(x));
    if (!m2) return [x, 0];
    const fracDigits = m2[3] ?? "";
    const exp = Number(m2[4] ?? 0) - fracDigits.length;
    let v = [Number(m2[2] + fracDigits), 0];
    v = exp >= 0 ? mul(v, powi([10, 0], exp)) : div(v, powi([10, 0], -exp));
    return m2[1] ? neg(v) : v;
  }
  var PI = [3.141592653589793, 12246467991473532e-32];
  var HALF_PI = [1.5707963267948966, 6123233995736766e-32];
  function sincos(a2) {
    const k = Math.round(toNumber(div(a2, HALF_PI)));
    const r = sub(a2, mulN(HALF_PI, k));
    const r2 = r;
    const x2 = mul(r2, r2);
    let s = r2;
    let c = ONE;
    let ts = r2;
    let tc = ONE;
    for (let n = 1; n < 40; n++) {
      ts = div(mul(ts, neg(x2)), [2 * n * (2 * n + 1), 0]);
      tc = div(mul(tc, neg(x2)), [(2 * n - 1) * (2 * n), 0]);
      s = add(s, ts);
      c = add(c, tc);
      if (Math.abs(ts[0]) < 1e-34 && Math.abs(tc[0]) < 1e-34) break;
    }
    switch (((k % 4) + 4) % 4) {
      case 0:
        return [s, c];
      case 1:
        return [c, neg(s)];
      case 2:
        return [neg(s), neg(c)];
      default:
        return [neg(c), s];
    }
  }
  function toString(a2, digits = 22) {
    if (a2[0] === 0) return "0";
    if (!Number.isFinite(a2[0])) return String(a2[0]);
    const negative = a2[0] < 0;
    let x = abs(a2);
    let e = Math.floor(Math.log10(x[0]));
    x = e >= 0 ? div(x, powi([10, 0], e)) : mul(x, powi([10, 0], -e));
    if (x[0] >= 10) {
      x = div(x, [10, 0]);
      e++;
    }
    if (x[0] < 1) {
      x = mulN(x, 10);
      e--;
    }
    let out = "";
    for (let i = 0; i < digits; i++) {
      let dgt = Math.floor(x[0]);
      if (toNumber(sub(x, [dgt, 0])) < 0) dgt--;
      dgt = Math.max(0, Math.min(9, dgt));
      out += dgt;
      x = mulN(sub(x, [dgt, 0]), 10);
    }
    const mant = `${out[0]}.${out.slice(1)}`;
    const body = e === 0 ? mant : `${mant}e${e}`;
    return negative ? `-${body}` : body;
  }
  function atan2(y, x) {
    const t0 = [Math.atan2(toNumber(y), toNumber(x)), 0];
    const [s, c] = sincos(t0);
    const num4 = sub(mul(y, c), mul(x, s));
    const den = add(mul(x, c), mul(y, s));
    return add(t0, div(num4, den));
  }

  // src/mechanics/engine.ts
  var gcd = (a2, b) => {
    a2 = Math.abs(a2);
    b = Math.abs(b);
    while (b) [a2, b] = [b, a2 % b];
    return a2 || 1;
  };
  var fr = (n, d2 = 1) => {
    if (d2 < 0) [n, d2] = [-n, -d2];
    const g = gcd(n, d2);
    return [n / g, d2 / g];
  };
  var fadd = (a2, b) => fr(a2[0] * b[1] + b[0] * a2[1], a2[1] * b[1]);
  var fmul = (a2, b) => fr(a2[0] * b[0], a2[1] * b[1]);
  var fval = (a2) => a2[0] / a2[1];
  var fromFloat = (x) => fr(Math.round(x * 1e3), 1e3);
  var monoKey = (m2) =>
    Object.keys(m2)
      .sort()
      .map((s) => `${s}^${m2[s]}`)
      .join("*");
  var trigKey = (k, f) =>
    k === "1"
      ? "1"
      : `${k}:${Object.keys(f)
          .sort()
          .map((s) => `${s}*${f[s]}`)
          .join("+")}`;
  var Expr = class {
    constructor() {
      this.t = /* @__PURE__ */ new Map();
    }
    get terms() {
      return [...this.t.values()];
    }
    isZero() {
      return this.t.size === 0;
    }
  };
  function put(e, term) {
    if (term.c[0] === 0) return;
    const key = `${monoKey(term.m)}|${trigKey(term.k, term.f)}`;
    const old = e.t.get(key);
    if (!old) {
      e.t.set(key, term);
      return;
    }
    const c = fadd(old.c, term.c);
    if (c[0] === 0) e.t.delete(key);
    else e.t.set(key, { ...old, c });
  }
  var wide = /* @__PURE__ */ new Map();
  var inOrder = (s) => {
    let w = wide.get(s);
    if (w === void 0)
      wide.set(s, (w = s.replace(/\d+/g, (d2) => d2.padStart(6, "0"))));
    return w;
  };
  var byName = (a2, b) => {
    const x = inOrder(a2);
    const y = inOrder(b);
    return x < y ? -1 : x > y ? 1 : 0;
  };
  function normTrig(k, f) {
    if (k === "1") return { k, f: {}, sign: 1 };
    const keys = Object.keys(f)
      .filter((s) => f[s] !== 0)
      .sort(byName);
    if (keys.length === 0) return k === "c" ? { k: "1", f: {}, sign: 1 } : null;
    const flip = f[keys[0]] < 0 ? -1 : 1;
    const out = {};
    for (const s of keys) out[s] = flip * f[s];
    return { k, f: out, sign: k === "s" ? flip : 1 };
  }
  function combine(a2, b, s) {
    const out = { ...a2 };
    for (const key of Object.keys(b)) out[key] = (out[key] ?? 0) + s * b[key];
    return out;
  }
  function trigMul(a2, b) {
    if (a2.k === "1") return [{ c: fr(1), k: b.k, f: b.f }];
    if (b.k === "1") return [{ c: fr(1), k: a2.k, f: a2.f }];
    const plus = combine(a2.f, b.f, 1);
    const minus2 = combine(a2.f, b.f, -1);
    const h = fr(1, 2);
    const nh = fr(-1, 2);
    if (a2.k === "c" && b.k === "c")
      return [
        { c: h, k: "c", f: minus2 },
        { c: h, k: "c", f: plus },
      ];
    if (a2.k === "s" && b.k === "s")
      return [
        { c: h, k: "c", f: minus2 },
        { c: nh, k: "c", f: plus },
      ];
    if (a2.k === "s")
      return [
        { c: h, k: "s", f: plus },
        { c: h, k: "s", f: minus2 },
      ];
    return [
      { c: h, k: "s", f: plus },
      { c: nh, k: "s", f: minus2 },
    ];
  }
  function putTrig(e, c, m2, k, f) {
    const n = normTrig(k, f);
    if (!n) return;
    put(e, { c: fmul(c, fr(n.sign)), m: m2, k: n.k, f: n.f });
  }
  var num = (n) => {
    const e = new Expr();
    put(e, {
      c: typeof n === "number" ? fromFloat(n) : n,
      m: {},
      k: "1",
      f: {},
    });
    return e;
  };
  var sym = (s, power = 1) => {
    const e = new Expr();
    put(e, { c: fr(1), m: { [s]: power }, k: "1", f: {} });
    return e;
  };
  var cos = (angle2) => {
    const e = new Expr();
    put(e, { c: fr(1), m: {}, k: "c", f: { [angle2]: 1 } });
    return e;
  };
  var sin = (angle2) => {
    const e = new Expr();
    put(e, { c: fr(1), m: {}, k: "s", f: { [angle2]: 1 } });
    return e;
  };
  function add2(...xs) {
    const e = new Expr();
    for (const x of xs) for (const t of x.terms) put(e, t);
    return e;
  }
  function scale(x, c) {
    const k = typeof c === "number" ? fromFloat(c) : c;
    const e = new Expr();
    for (const t of x.terms) put(e, { ...t, c: fmul(t.c, k) });
    return e;
  }
  var neg2 = (x) => scale(x, fr(-1));
  var sub2 = (a2, b) => add2(a2, neg2(b));
  function mul2(...xs) {
    let acc = num(1);
    for (const x of xs) {
      const e = new Expr();
      for (const a2 of acc.terms)
        for (const b of x.terms) {
          const m2 = { ...a2.m };
          for (const s of Object.keys(b.m)) {
            m2[s] = (m2[s] ?? 0) + b.m[s];
            if (m2[s] === 0) delete m2[s];
          }
          for (const p of trigMul(a2, b))
            putTrig(e, fmul(fmul(a2.c, b.c), p.c), m2, p.k, p.f);
        }
      acc = e;
    }
    return acc;
  }
  var sq = (x) => mul2(x, x);
  function d(e, s) {
    const out = new Expr();
    for (const t of e.terms) {
      const p = t.m[s];
      if (p) {
        const m2 = { ...t.m, [s]: p - 1 };
        if (m2[s] === 0) delete m2[s];
        put(out, { ...t, c: fmul(t.c, fr(p)), m: m2 });
      }
      const n = t.f[s];
      if (n && t.k !== "1") {
        putTrig(
          out,
          fmul(t.c, fr(t.k === "c" ? -n : n)),
          { ...t.m },
          t.k === "c" ? "s" : "c",
          { ...t.f }
        );
      }
    }
    return out;
  }
  var dq = (e, c) =>
    c.geared?.length
      ? add2(d(e, c.q), ...c.geared.map((g) => mul2(d(e, g.q), g.ratio)))
      : d(e, c.q);
  var goesWith = (names, c) =>
    names.has(c.q) || (c.geared?.some((g) => names.has(g.q)) ?? false);
  function dt(e, coords) {
    const parts = [];
    for (const c of coords) {
      parts.push(mul2(dq(e, c), sym(c.w)));
      parts.push(mul2(d(e, c.w), sym(c.z)));
    }
    return add2(...parts);
  }
  function dropConstants(e, coords) {
    const names = new Set(coords.flatMap((c) => [c.q, c.w, c.z]));
    const out = new Expr();
    for (const t of e.terms)
      if (Object.keys(t.m).some((s) => names.has(s)) || Object.keys(t.f).length)
        put(out, t);
    return out;
  }
  function withoutSymbols(e, names) {
    const out = new Expr();
    for (const t of e.terms)
      if (!Object.keys(t.m).some((s) => names.has(s))) put(out, t);
    return out;
  }
  function sortSyms(ss, P2) {
    return ss.sort(
      (a2, b) => P2.rank(a2) - P2.rank(b) || P2.order(a2) - P2.order(b)
    );
  }
  function powLatex(s, p) {
    if (p === 1) return s;
    const base2 = s.includes("\\dot") || s.includes("\\ddot") ? `{${s}}` : s;
    return `${base2}^{${p}}`;
  }
  function trigLatex(k, f, P2) {
    if (k === "1") return "";
    const keys = sortSyms(Object.keys(f), P2);
    let arg = "";
    keys.forEach((s, i) => {
      const n = f[s];
      const sign = n < 0 ? "-" : i ? "+" : "";
      const mag = Math.abs(n) === 1 ? "" : String(Math.abs(n));
      arg += `${sign}${mag}${s}`;
    });
    const single = keys.length === 1 && Math.abs(f[keys[0]]) === 1;
    return `\\${k === "c" ? "cos" : "sin"}${single ? " " + arg : `\\left(${arg}\\right)`}`;
  }
  function monoLatex(c, m2, P2, tail = "") {
    const upNames = sortSyms(
      Object.keys(m2).filter((s) => m2[s] > 0),
      P2
    );
    const downNames = sortSyms(
      Object.keys(m2).filter((s) => m2[s] < 0),
      P2
    );
    const up = upNames.map((s) => powLatex(s, m2[s])).join("");
    const down = downNames.map((s) => powLatex(s, -m2[s])).join("");
    const [n, dd2] = c;
    const sign = n < 0 ? "-" : "";
    const top = `${Math.abs(n) === 1 && (up || tail) ? "" : Math.abs(n)}${up}`;
    if (!down && dd2 === 1) return `${sign}${top}${tail}`;
    const bottom = `${dd2 === 1 ? "" : dd2}${down}`;
    return `${sign}\\frac{${top || "1"}}{${bottom}}${tail}`;
  }
  function commonFactor(ts) {
    let n = 0;
    let dd2 = 1;
    for (const t of ts) {
      n = gcd(n, t.c[0]);
      dd2 = (dd2 * t.c[1]) / gcd(dd2, t.c[1]);
    }
    const lead = ts[0].c[0] < 0 ? -1 : 1;
    const m2 = {};
    for (const s of Object.keys(ts[0].m)) {
      let p = ts[0].m[s];
      let everywhere = true;
      for (const t of ts) {
        const q = t.m[s];
        if (q === void 0 || Math.sign(q) !== Math.sign(p)) {
          everywhere = false;
          break;
        }
        p = p > 0 ? Math.min(p, q) : Math.max(p, q);
      }
      if (everywhere) m2[s] = p;
    }
    return { c: fr(lead * n, dd2), m: m2 };
  }
  function latex(e, P2, opts = {}) {
    if (e.isZero()) return "0";
    const groups = /* @__PURE__ */ new Map();
    for (const t of e.terms) {
      const kin = {};
      const rest = {};
      for (const s of Object.keys(t.m))
        (P2.rank(s) >= 2 ? kin : rest)[s] = t.m[s];
      const key = `${monoKey(kin)}|${trigKey(t.k, t.f)}`;
      let g = groups.get(key);
      if (!g) groups.set(key, (g = { kin, k: t.k, f: t.f, ts: [] }));
      g.ts.push({ c: t.c, m: rest, k: "1", f: {} });
    }
    const acc = opts.orderByAcc ?? [];
    const score = (g) => {
      const ks = Object.keys(g.kin);
      const a2 = ks.find((s) => P2.rank(s) === 3);
      if (a2) return acc.indexOf(a2) + (g.k === "1" ? 0 : 0.5);
      if (ks.length) return 100 + Math.min(...ks.map((s) => P2.order(s))) / 1e3;
      return 200 + (g.k === "1" ? 0 : 1);
    };
    const list = [...groups.values()].sort((a2, b) => score(a2) - score(b));
    let out = "";
    list.forEach((g, i) => {
      const ts = g.ts.sort((a2, b) => {
        const ra = Math.max(-1, ...Object.keys(a2.m).map((s) => P2.rank(s)));
        const rb = Math.max(-1, ...Object.keys(b.m).map((s) => P2.rank(s)));
        return rb - ra || Object.keys(b.m).length - Object.keys(a2.m).length;
      });
      const tail =
        sortSyms(Object.keys(g.kin), P2)
          .map((s) => powLatex(s, g.kin[s]))
          .join("") + trigLatex(g.k, g.f, P2);
      let piece;
      if (ts.length === 1) piece = monoLatex(ts[0].c, ts[0].m, P2, tail);
      else {
        const cf = commonFactor(ts);
        const inner = ts
          .map((t, j) => {
            const m2 = { ...t.m };
            for (const s2 of Object.keys(cf.m)) {
              m2[s2] -= cf.m[s2];
              if (m2[s2] === 0) delete m2[s2];
            }
            const c = fr(t.c[0] * cf.c[1], t.c[1] * cf.c[0]);
            const s = monoLatex(c, m2, P2);
            return j && !s.startsWith("-") ? `+${s}` : s;
          })
          .join("");
        piece = monoLatex(cf.c, cf.m, P2, `\\left(${inner}\\right)${tail}`);
      }
      out += i && !piece.startsWith("-") ? `+${piece}` : piece;
    });
    return out;
  }
  function compile(e, sys) {
    const where = /* @__PURE__ */ new Map();
    sys.coords.forEach((c, i) => {
      where.set(c.q, `q[${i}]`);
      where.set(c.w, `w[${i}]`);
      where.set(c.z, `z[${i}]`);
    });
    sys.params.forEach((p, i) => where.set(p.key, `p[${i}]`));
    for (const g of sys.geared ?? [])
      where.set(
        g.q,
        `(${g.lead ? `${g.gain}*${where.get(g.lead.q)}` : 0}+${g.at})`
      );
    const at2 = (s) => {
      const v = where.get(s);
      if (!v) throw new Error(`unbound symbol ${s}`);
      return v;
    };
    const code = e.terms
      .map((t) => {
        const f = [String(fval(t.c))];
        for (const s of Object.keys(t.m))
          f.push(t.m[s] === 1 ? at2(s) : `Math.pow(${at2(s)},${t.m[s]})`);
        if (t.k !== "1")
          f.push(
            `Math.${t.k === "c" ? "cos" : "sin"}(${Object.keys(t.f)
              .map((s) => `${t.f[s]}*${at2(s)}`)
              .join("+")})`
          );
        return f.join("*");
      })
      .join("+");
    return new Function("q", "w", "z", "p", `return ${code || "0"};`);
  }
  function keepWound(from, to) {
    for (const { part, rope } of to.opaque) {
      const old = from.opaque.find((o) => o.part === part)?.rope;
      if (!rope || old?.nodes.length !== rope.nodes.length) continue;
      rope.nodes.forEach((nd, i) => (nd.turn = old.nodes[i].turn));
    }
  }
  var geo = (label, def, min3) => ({
    label,
    unit: "m",
    sym: () => "",
    def,
    min: min3,
    draw: true,
  });
  var mount = {
    ox: { ...geo("mount x on the cart", 0), sym: (n) => `\\xi_{${n}}` },
    oy: { ...geo("mount y on the cart", 0), sym: (n) => `\\eta_{${n}}` },
  };
  var fluid = {
    beta: {
      label: "displaced water mass",
      unit: "kg",
      sym: (n) => `\\beta_{${n}}`,
      def: 0,
      structural: true,
      min: 0,
    },
    mA: {
      label: "added mass",
      unit: "kg",
      sym: (n) => `m_{A${n}}`,
      def: 0,
      structural: true,
      min: 0,
    },
    bf: {
      label: "water drag",
      unit: "N\xB7s/m",
      sym: (n) => `b_{f${n}}`,
      def: 0,
      structural: true,
      min: 0,
    },
  };
  var PARTS = {
    anchor: { name: "Pivot", props: {} },
    cart: {
      name: "Cart",
      props: {
        M: {
          label: "mass",
          unit: "kg",
          sym: (n) => `M_{${n}}`,
          def: 2,
          min: 0.01,
        },
        b: {
          label: "rolling friction, viscous",
          unit: "N\xB7s/m",
          min: 0,
          sym: (n) => `b_{${n}}`,
          def: 0,
          structural: true,
        },
        crr: {
          label: "rolling resistance C_rr (steel 0.002, tyre 0.01)",
          unit: "",
          sym: () => "",
          def: 0,
          min: 0,
          draw: true,
        },
        w: geo("width", 1.1, 0.2),
        h: geo("height", 0.5, 0.1),
        rw: geo("wheel radius", 0.13, 0.03),
        Rb: {
          label: "bowl radius (0 = flat track)",
          unit: "m",
          sym: () => "",
          def: 0,
          structural: true,
          min: 0,
          draw: true,
        },
        ka: {
          label: "suspension stiffness, each strut (0 = rigid)",
          unit: "N/m",
          sym: (n) => `k_{a${n}}`,
          def: 0,
          structural: true,
          min: 0,
        },
        ba: {
          label: "suspension damping, each strut",
          unit: "N\xB7s/m",
          sym: (n) => `b_{a${n}}`,
          def: 0,
          structural: true,
          min: 0,
        },
        h0: {
          label: "strut free length",
          unit: "m",
          sym: (n) => `h_{0${n}}`,
          def: 1,
        },
        wb: {
          label: "wheelbase",
          unit: "m",
          sym: (n) => `d_{${n}}`,
          def: 4,
          min: 0.1,
        },
        mw: {
          label: "mass of each wheel (a disk)",
          unit: "kg",
          sym: (n) => `m_{w${n}}`,
          def: 0,
          structural: true,
          min: 0,
        },
        y: { ...geo("track height", 0), hidden: true },
        // 1: it is on no rail, and goes where its wheels and its weight take it
        free: { ...geo("free", 0), structural: true, hidden: true },
        cx: { ...geo("bowl centre x", 0), hidden: true },
        cy: { ...geo("bowl centre y", 0), hidden: true },
        wx0: { ...geo("water", 0), hidden: true },
        wx1: { ...geo("water", 0), hidden: true },
        wy0: { ...geo("water", 0), hidden: true },
        wy1: { ...geo("water", 0), hidden: true },
      },
    },
    slider: {
      name: "Sliding mass",
      props: {
        m: {
          label: "mass",
          unit: "kg",
          sym: (n) => `m_{${n}}`,
          def: 1,
          min: 0.01,
        },
        k: {
          label: "mount stiffness",
          unit: "N/m",
          sym: (n) => `k_{${n}}`,
          def: 40,
          min: 0,
        },
        c: {
          label: "mount damping",
          unit: "N\xB7s/m",
          sym: (n) => `c_{${n}}`,
          def: 0,
          structural: true,
          min: 0,
        },
        dir: {
          label: "slides along (0 = cart's x, 1 = cart's y, 2 = both)",
          unit: "",
          sym: () => "",
          def: 0,
          structural: true,
          draw: true,
        },
        ky: {
          label: "mount stiffness along y (when both)",
          unit: "N/m",
          sym: (n) => `k_{y${n}}`,
          def: 0,
          min: 0,
        },
        cy: {
          label: "mount damping along y (when both)",
          unit: "N\xB7s/m",
          sym: (n) => `c_{y${n}}`,
          def: 0,
          structural: true,
          min: 0,
        },
        mus: {
          label: "static friction \u03BCs on its guide",
          unit: "",
          sym: () => "",
          def: 0,
          min: 0,
          max: 10,
          draw: true,
        },
        muk: {
          label: "sliding friction \u03BCk on its guide",
          unit: "",
          sym: () => "",
          def: 0,
          min: 0,
          max: 10,
          draw: true,
        },
        p: {
          label: "recoil impulse",
          unit: "N\xB7s",
          sym: () => "",
          def: 4,
          draw: true,
        },
        ...mount,
      },
    },
    rod: {
      name: "Rod + bob",
      props: {
        l: {
          label: "length",
          unit: "m",
          sym: (n) => `l_{${n}}`,
          def: 1.5,
          min: 0.05,
        },
        m: {
          label: "bob mass",
          unit: "kg",
          sym: (n) => `m_{${n}}`,
          def: 1,
          min: 0,
        },
        mr: {
          label: "rod mass (uniform)",
          unit: "kg",
          sym: (n) => `\\mu_{${n}}`,
          def: 0,
          structural: true,
        },
        b: {
          label: "pivot friction",
          unit: "N\xB7m\xB7s",
          min: 0,
          sym: (n) => `b_{${n}}`,
          def: 0,
          structural: true,
        },
        R: {
          label:
            "disk radius (0: a point bob; a disk turns, $I=\\frac{1}{2}mR^{2}$)",
          unit: "m",
          sym: (n) => `R_{${n}}`,
          def: 0,
          min: 0,
          structural: true,
        },
        Tc: {
          label: "dry bearing torque",
          unit: "N\xB7m",
          sym: () => "",
          def: 0,
          min: 0,
          draw: true,
        },
        ...fluid,
        ...mount,
      },
    },
    elastic: {
      name: "Spring + bob",
      props: {
        l0: {
          label: "rest length",
          unit: "m",
          sym: (n) => `\\ell_{${n}}`,
          def: 1.5,
          min: 0,
        },
        k: {
          label: "stiffness",
          unit: "N/m",
          sym: (n) => `k_{${n}}`,
          def: 40,
          min: 0.01,
        },
        m: {
          label: "bob mass",
          unit: "kg",
          sym: (n) => `m_{${n}}`,
          def: 1,
          min: 0.01,
        },
        c: {
          label: "spring damping",
          unit: "N\xB7s/m",
          min: 0,
          sym: (n) => `c_{${n}}`,
          def: 0,
          structural: true,
        },
        R: {
          label:
            "disk radius (0: a point bob; a disk turns, $I=\\frac{1}{2}mR^{2}$)",
          unit: "m",
          sym: (n) => `R_{${n}}`,
          def: 0,
          min: 0,
          structural: true,
        },
        Tc: {
          label: "dry bearing torque",
          unit: "N\xB7m",
          sym: () => "",
          def: 0,
          min: 0,
          draw: true,
        },
        ...fluid,
        ...mount,
      },
    },
    spring: {
      name: "Spring\u2013damper",
      props: {
        k: {
          label: "stiffness",
          unit: "N/m",
          sym: (n) => `k_{${n}}`,
          def: 10,
          min: 0,
        },
        c: {
          label: "damping",
          unit: "N\xB7s/m",
          min: 0,
          sym: (n) => `c_{${n}}`,
          def: 0,
          structural: true,
        },
        s: {
          label: "rest length",
          unit: "m",
          sym: (n) => `s_{${n}}`,
          def: 2,
          min: 0,
        },
        d: {
          label: "wall position",
          unit: "m",
          sym: (n) => `d_{${n}}`,
          def: -4,
        },
      },
    },
    magnet: {
      name: "Magnet pair",
      props: {
        mu1: {
          label: "first magnet's moment",
          unit: "A\xB7m\xB2",
          sym: () => "",
          def: 2e3,
          draw: true,
        },
        mu2: {
          label: "second magnet's moment",
          unit: "A\xB7m\xB2",
          sym: () => "",
          def: 2e3,
          draw: true,
        },
        r1: {
          label: "first magnet turns: its radius (0 = held level)",
          unit: "m",
          sym: () => "",
          def: 0,
          structural: true,
          min: 0,
        },
        r2: {
          label: "second magnet turns: its radius (0 = held level)",
          unit: "m",
          sym: () => "",
          def: 0,
          structural: true,
          min: 0,
        },
        bz: {
          label: "drag on their turning",
          unit: "N\xB7m\xB7s",
          sym: (n) => `b_{\\zeta ${n}}`,
          def: 0,
          structural: true,
          min: 0,
        },
      },
    },
    motor: {
      name: "DC motor + circuit",
      props: {
        eps: {
          label: "supply voltage",
          unit: "V",
          sym: (n) => `\\varepsilon_{${n}}`,
          def: 12,
        },
        Lm: {
          label: "inductance",
          unit: "H",
          sym: (n) => `L_{${n}}`,
          def: 0.05,
          min: 1e-3,
        },
        Rm: {
          label: "resistance",
          unit: "\u03A9",
          sym: (n) => `R_{${n}}`,
          def: 1,
          structural: true,
          min: 0,
        },
        Cm: {
          label: "series capacitor (0 = none)",
          unit: "F",
          sym: (n) => `C_{${n}}`,
          def: 0,
          structural: true,
          min: 0,
        },
        K: {
          label: "motor constant",
          unit: "N\xB7m/A",
          sym: (n) => `K_{${n}}`,
          def: 0.5,
        },
        mr: {
          label:
            "rotor's mass, part of what carries it (0 = geared straight to the wheels)",
          unit: "kg",
          sym: () => "",
          def: 0,
          structural: true,
          min: 0,
        },
        rr: {
          label: "rotor's radius",
          unit: "m",
          sym: () => "",
          def: 0.28,
          structural: true,
          min: 0,
        },
        bm: {
          label: "bearing drag",
          unit: "N\xB7m\xB7s",
          sym: (n) => `b_{${n}}`,
          def: 0,
          structural: true,
          min: 0,
        },
        f: {
          label: "supply frequency (0 = steady)",
          unit: "Hz",
          sym: () => "",
          def: 0,
          structural: true,
          min: 0,
        },
        open: {
          label: "switch open (1 = open)",
          unit: "",
          sym: () => "",
          def: 0,
          structural: true,
          min: 0,
        },
        rho: {
          label: "wheel radius",
          unit: "m",
          sym: (n) => `\\rho_{${n}}`,
          def: 0.1,
          min: 0.01,
        },
        ...mount,
      },
    },
    pulley: {
      name: "Pulley + rope",
      props: {
        R: { ...geo("pulley radius", 0.4, 0.05), sym: (n) => `R_{${n}}` },
        Mp: {
          label: "pulley mass (a disk: $I=\\frac{1}{2}MR^{2}$)",
          unit: "kg",
          sym: (n) => `M_{${n}}`,
          def: 1,
          min: 0,
        },
        m1: {
          label: "left mass",
          unit: "kg",
          sym: (n) => `m_{${n}a}`,
          def: 2,
          min: 0.01,
        },
        m2: {
          label: "right mass",
          unit: "kg",
          sym: (n) => `m_{${n}b}`,
          def: 1.5,
          min: 0.01,
        },
        l1: {
          ...geo("left rope, hanging", 1.6, 0.1),
          sym: (n) => `\\ell_{${n}a}`,
        },
        l2: {
          ...geo("right rope, hanging", 1.6, 0.1),
          sym: (n) => `\\ell_{${n}b}`,
        },
        b: {
          label: "bearing friction",
          unit: "N\xB7s/m",
          sym: (n) => `b_{${n}}`,
          def: 0,
          min: 0,
          structural: true,
        },
        Tc: {
          label: "dry bearing torque",
          unit: "N\xB7m",
          sym: () => "",
          def: 0,
          min: 0,
          draw: true,
        },
        mu: {
          label: "grip of rope and blocks on the pulley, \u03BC",
          unit: "",
          sym: () => "",
          def: 0.4,
          min: 0,
          draw: true,
        },
        x: { ...geo("x", 0), hidden: true },
        y: { ...geo("y", 3), hidden: true },
      },
    },
    gears: {
      name: "Gear pair",
      props: {
        r1: {
          ...geo("driving gear radius", 0.5, 0.1),
          sym: (n) => `r_{${n}a}`,
        },
        r2: { ...geo("driven gear radius", 0.8, 0.1), sym: (n) => `r_{${n}b}` },
        m1: {
          label: "driving gear mass (a disk)",
          unit: "kg",
          sym: (n) => `m_{${n}a}`,
          def: 1,
          min: 0,
        },
        m2: {
          label: "driven gear mass (a disk)",
          unit: "kg",
          sym: (n) => `m_{${n}b}`,
          def: 2,
          min: 0.01,
        },
        k: {
          label: "torsion spring on the driven gear",
          unit: "N\xB7m/rad",
          sym: (n) => `\\kappa_{${n}}`,
          def: 6,
          min: 0,
          structural: true,
        },
        b: {
          label: "bearing friction",
          unit: "N\xB7m\xB7s",
          sym: (n) => `b_{${n}}`,
          def: 0,
          min: 0,
          structural: true,
        },
        x: { ...geo("x", 0), hidden: true },
        y: { ...geo("y", 2), hidden: true },
      },
    },
    gear: {
      name: "Gear",
      props: {
        r: { ...geo("radius", 0.5, 0.1), sym: (n) => `r_{${n}}` },
        m: {
          label: "mass (a disk: $I=\\frac{1}{2}mr^{2}$)",
          unit: "kg",
          sym: (n) => `m_{${n}}`,
          def: 1,
          min: 0.01,
        },
        k: {
          label: "torsion spring on its axle",
          unit: "N\xB7m/rad",
          sym: (n) => `\\kappa_{${n}}`,
          def: 0,
          min: 0,
          structural: true,
        },
        b: {
          label: "bearing friction",
          unit: "N\xB7m\xB7s",
          sym: (n) => `b_{${n}}`,
          def: 0,
          min: 0,
          structural: true,
        },
        x: { ...geo("x", 0), hidden: true },
        y: { ...geo("y", 2), hidden: true },
        // how far each gear of a train was turned at one and the same time: how their teeth are engaged
        a: { ...geo("turned", 0), unit: "rad", hidden: true },
      },
    },
    link: {
      name: "Spring between two masses on a cart",
      props: {
        k: {
          label: "stiffness",
          unit: "N/m",
          sym: (n) => `k_{${n}}`,
          def: 200,
          min: 0,
        },
        c: {
          label: "damping",
          unit: "N\xB7s/m",
          sym: (n) => `c_{${n}}`,
          def: 0,
          structural: true,
          min: 0,
        },
      },
    },
    gearbox: {
      name: "Gear train to the wheels",
      props: {
        r1: { ...geo("input gear radius", 0.16, 0.02) },
        r2: { ...geo("output gear radius", 0.24, 0.02) },
        m1: {
          label: "input gear mass (a disk)",
          unit: "kg",
          sym: () => "",
          def: 1,
          min: 0.01,
          structural: true,
        },
        m2: {
          label: "output gear mass (a disk)",
          unit: "kg",
          sym: () => "",
          def: 2,
          min: 0.01,
          structural: true,
        },
        kt: {
          label: "torsion spring to the rotor",
          unit: "N\xB7m/rad",
          sym: (n) => `k_{\\tau ${n}}`,
          def: 40,
          min: 0,
        },
        bt: {
          label: "its damping",
          unit: "N\xB7m\xB7s",
          sym: (n) => `b_{\\tau ${n}}`,
          def: 0,
          structural: true,
          min: 0,
        },
        kd: {
          label: "drive-shaft stiffness",
          unit: "N\xB7m/rad",
          sym: (n) => `k_{d${n}}`,
          def: 200,
          min: 0,
        },
        bd: {
          label: "drive-shaft damping",
          unit: "N\xB7m\xB7s",
          sym: (n) => `b_{d${n}}`,
          def: 0,
          structural: true,
          min: 0,
        },
      },
    },
    charge: {
      name: "Point charge",
      props: {
        q: { label: "charge", unit: "C", sym: (n) => `q_{${n}}`, def: 2e-5 },
      },
    },
    efield: {
      name: "Capacitor plates (uniform E)",
      props: {
        Ex: {
          label: "field, x",
          unit: "N/C",
          sym: (n) => `E_{x${n}}`,
          def: 0,
          structural: true,
        },
        Ey: {
          label: "field, y",
          unit: "N/C",
          sym: (n) => `E_{y${n}}`,
          def: 2e5,
          structural: true,
        },
        x0: { ...geo("left", -2), hidden: true },
        x1: { ...geo("right", 2), hidden: true },
        y0: { ...geo("bottom", -1), hidden: true },
        y1: { ...geo("top", 3), hidden: true },
      },
    },
    bfield: {
      name: "Coil (uniform B)",
      props: {
        Bz: {
          label: "field out of the page",
          unit: "T",
          sym: (n) => `B_{${n}}`,
          def: 2e4,
          structural: true,
        },
        x0: { ...geo("left", -2), hidden: true },
        x1: { ...geo("right", 2), hidden: true },
        y0: { ...geo("bottom", -1), hidden: true },
        y1: { ...geo("top", 3), hidden: true },
      },
    },
    ball: {
      name: "Ball",
      props: {
        m: {
          label: "mass",
          unit: "kg",
          sym: (n) => `m_{${n}}`,
          def: 1,
          min: 1e-3,
        },
        R: { ...geo("radius", 0.1, 5e-3), sym: (n) => `R_{${n}}` },
      },
    },
    ground: {
      name: "Ground",
      props: {
        y: geo("height", 0),
        // a line of its own: whether it goes on for ever where it begins, and where it ends
        before: { ...geo("goes on where it begins", 0), hidden: true },
        after: { ...geo("goes on where it ends", 0), hidden: true },
        mu: {
          label: "friction \u03BC",
          unit: "",
          sym: () => "",
          def: 0.5,
          min: 0,
          max: 10,
          draw: true,
        },
        e: {
          label: "bounce (0.01 or less = dead, 1 = perfect)",
          unit: "",
          sym: () => "",
          def: 0.2,
          min: 0,
          max: 1,
          draw: true,
        },
      },
    },
    idler: {
      name: "Guide pulley",
      props: {
        r: { ...geo("radius", 0.15, 0.02), sym: (n) => `r_{${n}}` },
        ...mount,
      },
    },
    rope: {
      name: "Rope",
      props: {
        EA: {
          label: "rope stiffness $EA$ (a steel cable: about $10^{6}$ N)",
          unit: "N",
          sym: (n) => `EA_{${n}}`,
          def: 2e4,
          min: 1,
        },
        c: {
          label: "rope damping",
          unit: "N\xB7s/m",
          sym: (n) => `c_{S${n}}`,
          def: 20,
          min: 0,
        },
        L0: {
          label: "unstretched length",
          unit: "m",
          sym: (n) => `L_{${n}}`,
          def: 1,
          min: 0.01,
        },
      },
    },
  };
  var half = fr(1, 2);
  var blockSize = (m2) => 0.22 + 0.12 * Math.sqrt(m2);
  var bobSize = (p) =>
    p.props.R || 0.06 + 0.035 * Math.sqrt(Math.max(p.props.m, 0.05));
  var halfSize = (p) => {
    const s = 0.22 + 0.08 * Math.sqrt(p.props.m);
    return [p.props.bw ?? s, p.props.bh ?? s * 0.75];
  };
  var trigSum = (k, angles) => {
    const e = new Expr();
    if (!angles.length) return k === "c" ? num(1) : num(0);
    putTrig(e, fr(1), {}, k, Object.fromEntries(angles.map((a2) => [a2.q, 1])));
    return e;
  };
  var rateSum = (angles) =>
    add2(
      ...angles.map((a2) => {
        if (!("ratio" in a2)) return sym(a2.w);
        const { ratio, lead } = a2;
        return lead ? mul2(ratio, sym(lead.w)) : num(0);
      })
    );
  function derive(parts, g, env = STILL, names) {
    return build(parts, g, env, names, null);
  }
  var LIFT = { q: "\\delta", w: "\\dot{\\delta}", z: "\\ddot{\\delta}" };
  function build(parts, g, env, names, lifted) {
    const coords = [];
    const lift = (part) => (part.id === lifted ? sym(LIFT.q) : num(0));
    if (lifted)
      coords.push({ ...LIFT, angle: false, part: "", slot: "lift", label: "" });
    const params = [];
    const number2 = /* @__PURE__ */ new Map();
    const pos = /* @__PURE__ */ new Map();
    const frames = /* @__PURE__ */ new Map();
    const T = [];
    const V = [];
    const Vg = [];
    const Dp = [];
    const extra = [];
    const shares = [];
    const Vpieces = [];
    const Dpieces = [];
    const Lextra = [];
    const Tnotes = [];
    const opaque = [];
    const drives = [];
    const locked = [];
    const geared = [];
    const trains = gearTrains(parts);
    const contacts = [];
    const winches = [];
    const dry = [];
    const air = [];
    const forces = /* @__PURE__ */ new Map();
    const rotors = [];
    let n = 0;
    for (const part of parts)
      if (
        part.type !== "anchor" &&
        part.type !== "ground" &&
        !(part.type === "cart" && part.props.fixed)
      )
        number2.set(part.id, names?.get(part.id) ?? ++n);
    params.push({ key: "g", value: g, part: "", prop: "g", label: "gravity" });
    const P2 = (part, prop) => {
      const spec = PARTS[part.type].props[prop];
      const key = spec.sym(number2.get(part.id));
      if (!params.some((p2) => p2.key === key))
        params.push({
          key,
          value: part.props[prop],
          part: part.id,
          prop,
          label: spec.label,
        });
      return sym(key);
    };
    const derived = (part, key, value, label, how, exact) => {
      if (!params.some((p2) => p2.key === key))
        params.push({
          key,
          value,
          part: part.id,
          prop: key,
          label,
          derived: how,
          exact,
        });
      return sym(key);
    };
    const disk = (part, key, m2, r, label) =>
      derived(
        part,
        key,
        (m2 * r * r) / 2,
        label,
        "$\\frac{1}{2}mr^{2}$",
        () => {
          const x = (v) => fromDecimal(v);
          return mulN(mul(x(m2), mul(x(r), x(r))), 0.5);
        }
      );
    const coord = (part, slot, letter, angle2, label) => {
      const k = number2.get(part.id);
      const c = {
        q: `${letter}_{${k}}`,
        w: `\\dot{${letter}}_{${k}}`,
        z: `\\ddot{${letter}}_{${k}}`,
        angle: angle2,
        part: part.id,
        slot,
        label,
      };
      coords.push(c);
      return c;
    };
    const vel = (x) => dt(x, coords);
    const ke = (mass, at2) =>
      mul2(num(half), mass, add2(sq(vel(at2[0])), sq(vel(at2[1]))));
    const placeOf = (part, mass) => {
      if (!part.carried) return [num(part.props.x), num(part.props.y)];
      const at2 = [
        sym(coord(part, "bx", "X", false, "carried, across").q),
        sym(coord(part, "by", "Y", false, "carried, up").q),
      ];
      T.push(ke(num(mass), at2));
      return at2;
    };
    const gsym = sym("g");
    const angleOf = /* @__PURE__ */ new Map();
    const immerse = (part, at2) => {
      if (!(env.air > 0)) return;
      const k = number2.get(part.id);
      const mf = derived(
        part,
        `m_{f${k}}`,
        env.air * (4 / 3) * Math.PI * bobSize(part) ** 3,
        "mass of air it pushes aside",
        "$\\frac{4}{3}\\pi\\rho_{\\mathrm{air}}R^{3}$"
      );
      V.push(neg2(mul2(mf, gsym, at2[1])));
      Vpieces.push({
        part: part.id,
        latex: `-m_{f${k}}\\,g\\,y_{${k}}`,
      });
      T.push(mul2(num(half), ke(mf, at2)));
      Tnotes.push(
        `\\frac{1}{4}m_{f${k}}\\left|\\dot{\\vec{r}}_{${k}}\\right|^{2}\\text{: air dragged along by ball ${k}}`
      );
    };
    const attach = (parentId, ox, oy) => {
      const f = frames.get(parentId);
      const base2 = f?.r ?? pos.get(parentId);
      if (!f) return base2;
      if (!f.angle.length) return [add2(base2[0], ox), add2(base2[1], oy)];
      const c = trigSum("c", f.angle);
      const s = trigSum("s", f.angle);
      return [
        add2(base2[0], mul2(ox, c), neg2(mul2(oy, s))),
        add2(base2[1], mul2(ox, s), mul2(oy, c)),
      ];
    };
    const offset = (part, prop) => {
      const v = part.props[prop] ?? 0;
      if (!v) return num(0);
      const k = number2.get(part.id);
      const key = prop === "ox" ? `\\xi_{${k}}` : `\\eta_{${k}}`;
      if (!params.some((p2) => p2.key === key))
        params.push({
          key,
          value: v,
          part: part.id,
          prop,
          label: prop === "ox" ? "mount x on the cart" : "mount y on the cart",
        });
      return sym(key);
    };
    const mountOf = (part) => {
      const host = parts.find((p2) => p2.id === part.parent);
      const onBody = host && (host.type === "cart" || host.type === "slider");
      return onBody || host?.type === "gears" || host?.type === "gear"
        ? attach(part.parent, offset(part, "ox"), offset(part, "oy"))
        : attach(part.parent, num(0), num(0));
    };
    const holds = (part) => {
      const up = angleOf.get(part.parent);
      return up ? [up] : (frames.get(part.parent)?.angle ?? []);
    };
    const carrierOf = (id) => {
      if (!id) return null;
      const f = frames.get(id);
      if (f) return f.carrier;
      const p2 = parts.find((q) => q.id === id);
      return p2 ? carrierOf(p2.parent) : null;
    };
    const hubs = [];
    const loosely = (part, m2, w, h, name) => {
      const k = number2.get(part.id);
      const at2 = [
        sym(coord(part, "x", "x", false, `${name}, across`).q),
        sym(coord(part, "y", "y", false, `${name}, up`).q),
      ];
      const th = coord(part, "th", "\\theta", true, `${name} tilted`);
      pos.set(part.id, at2);
      frames.set(part.id, { r: at2, angle: [th], carrier: part.id });
      const mass = part.type === "cart" ? part.props.M : part.props.m;
      const I2 = derived(
        part,
        `I_{${k}}`,
        (mass * (w * w + h * h)) / 12,
        `${name}'s moment of inertia`,
        "$\\frac{1}{12}m\\left(w^{2}+h^{2}\\right)$, from its outline",
        () => {
          const x = (v) => fromDecimal(v);
          const s = add(mul(x(w), x(w)), mul(x(h), x(h)));
          return div(mul(x(mass), s), [12, 0]);
        }
      );
      T.push(ke(m2, at2), mul2(num(half), I2, sq(sym(th.w))));
      V.push(mul2(m2, gsym, at2[1]));
      Vg.push(mul2(m2, gsym, at2[1]));
      return th;
    };
    for (const part of parts) {
      const k = number2.get(part.id);
      const had = [T.length, V.length];
      switch (part.type) {
        case "anchor":
          pos.set(part.id, placeOf(part, 1));
          break;
        case "cart": {
          if (part.props.fixed) {
            const at2 = [num(part.props.fx), num(part.props.fy)];
            pos.set(part.id, at2);
            frames.set(part.id, { r: at2, angle: [], carrier: part.id });
            break;
          }
          const M3 = P2(part, "M");
          const { w: W, h: Hh, rw, Rb } = part.props;
          if (Rb > 0 && part.props.ka > 0) {
            const ph = coord(
              part,
              "phi",
              "\\varphi",
              true,
              "position in the bowl"
            );
            const hh = coord(part, "h", "h", false, "suspension height");
            const ps = coord(part, "psi", "\\psi", true, "chassis pitch");
            const d2 = P2(part, "wb");
            const { wb } = part.props;
            const a2 = derived(
              part,
              `a_{${k}}`,
              Math.sqrt((Rb - rw) ** 2 - (wb * wb) / 4),
              "bowl centre to axle midpoint",
              "$\\sqrt{\\left(R-r_{w}\\right)^{2}-\\frac{d^{2}}{4}}$",
              () => {
                const x = (v) => fromDecimal(v);
                const r = sub(x(Rb), x(rw));
                return sqrt(sub(mul(r, r), mulN(mul(x(wb), x(wb)), 0.25)));
              }
            );
            const rim = sub2(a2, lift(part));
            const reach = sub2(rim, sym(hh.q));
            const at2 = [
              add2(num(part.props.cx), mul2(reach, sin(ph.q))),
              sub2(num(part.props.cy), mul2(reach, cos(ph.q))),
            ];
            pos.set(part.id, at2);
            pos.set(`${part.id}:axle`, [
              add2(num(part.props.cx), mul2(rim, sin(ph.q))),
              sub2(num(part.props.cy), mul2(rim, cos(ph.q))),
            ]);
            frames.set(part.id, { r: at2, angle: [ph, ps], carrier: part.id });
            T.push(ke(M3, at2));
            const I2 = derived(
              part,
              `I_{${k}}`,
              (part.props.M * (W * W + Hh * Hh)) / 12,
              "chassis moment of inertia",
              "$\\frac{1}{12}M\\left(w^{2}+h^{2}\\right)$, from its outline",
              () => {
                const x = (v) => fromDecimal(v);
                const s = add(mul(x(W), x(W)), mul(x(Hh), x(Hh)));
                return div(mul(x(part.props.M), s), [12, 0]);
              }
            );
            T.push(mul2(num(half), I2, sq(rateSum([ph, ps]))));
            V.push(mul2(M3, gsym, at2[1]));
            Vg.push(mul2(M3, gsym, at2[1]));
            if (part.props.mw) {
              const Iw = derived(
                part,
                `J_{w${k}}`,
                3 * part.props.mw * (Rb - rw) ** 2,
                "both wheels, rolling in the bowl",
                "$2\\cdot\\frac{3}{2}m_{w}\\left(R-r_{w}\\right)^{2}$",
                () => {
                  const x = (v) => fromDecimal(v);
                  const r = sub(x(Rb), x(rw));
                  return mulN(mul(x(part.props.mw), mul(r, r)), 3);
                }
              );
              T.push(mul2(num(half), Iw, sq(sym(ph.w))));
              const y = sub2(num(part.props.cy), mul2(rim, cos(ph.q)));
              if (part.id === lifted)
                T.push(
                  mul2(
                    P2(part, "mw"),
                    sub2(
                      sq(sub2(num(Rb - rw), lift(part))),
                      num((Rb - rw) ** 2)
                    ),
                    sq(sym(ph.w))
                  )
                );
              V.push(mul2(num(2), P2(part, "mw"), gsym, y));
              Vg.push(mul2(num(2), P2(part, "mw"), gsym, y));
            }
            for (const side of [1, -1]) {
              const e = add2(
                sub2(sym(hh.q), P2(part, "h0")),
                scale(mul2(d2, sin(ps.q)), fr(side, 2))
              );
              V.push(mul2(num(half), P2(part, "ka"), sq(e)));
              if (part.props.ba)
                Dp.push(mul2(num(half), P2(part, "ba"), sq(vel(e))));
            }
            const strut = `h_{${k}}-h_{0${k}}\\pm\\frac{d_{${k}}}{2}\\sin\\psi_{${k}}`;
            Vpieces.push({
              part: part.id,
              latex: `\\frac{1}{2}k_{a${k}}\\sum_{\\pm}\\left(${strut}\\right)^{2}`,
            });
            if (part.props.ba)
              Dpieces.push({
                part: part.id,
                latex: `\\frac{1}{2}b_{a${k}}\\sum_{\\pm}\\left(\\frac{d}{dt}\\left[${strut}\\right]\\right)^{2}`,
              });
            if (part.props.b) {
              Dp.push(mul2(num(half), P2(part, "b"), sq(sym(ph.w))));
              Dpieces.push({
                part: part.id,
                latex: `\\frac{1}{2}b_{${k}}{${ph.w}}^{2}`,
              });
            }
          } else if (Rb > 0) {
            const ph = coord(
              part,
              "phi",
              "\\varphi",
              true,
              "position in the bowl"
            );
            const clear = (W * W) / (8 * Rb) + 0.1;
            const a2 = derived(
              part,
              `a_{${k}}`,
              Rb - rw - Hh / 2 - clear,
              "bowl centre to cart centre",
              "$R-r_{w}-\\frac{h}{2}-\\left(\\frac{w^{2}}{8R}+0.1\\right)$",
              () => {
                const x = (v) => fromDecimal(v);
                const w2 = mul(x(W), x(W));
                const clr = add(div(w2, mulN(x(Rb), 8)), x(0.1));
                return sub(sub(sub(x(Rb), x(rw)), mulN(x(Hh), 0.5)), clr);
              }
            );
            const rim = sub2(a2, lift(part));
            const at2 = [
              add2(num(part.props.cx), mul2(rim, sin(ph.q))),
              sub2(num(part.props.cy), mul2(rim, cos(ph.q))),
            ];
            pos.set(part.id, at2);
            frames.set(part.id, { r: at2, angle: [ph], carrier: part.id });
            T.push(ke(M3, at2));
            const I2 = derived(
              part,
              `I_{${k}}`,
              (part.props.M * (W * W + Hh * Hh)) / 12,
              "chassis moment of inertia",
              "$\\frac{1}{12}M\\left(w^{2}+h^{2}\\right)$, from its outline",
              () => {
                const x = (v) => fromDecimal(v);
                const s = add(mul(x(W), x(W)), mul(x(Hh), x(Hh)));
                return div(mul(x(part.props.M), s), [12, 0]);
              }
            );
            T.push(mul2(num(half), I2, sq(sym(ph.w))));
            Tnotes.push(
              `I_{${k}}=\\frac{1}{12}M_{${k}}\\left(w^{2}+h^{2}\\right)\\text{ from the chassis outline}`
            );
            V.push(mul2(M3, gsym, at2[1]));
            Vg.push(mul2(M3, gsym, at2[1]));
            if (part.props.b) {
              Dp.push(mul2(num(half), P2(part, "b"), sq(sym(ph.w))));
              Dpieces.push({
                part: part.id,
                latex: `\\frac{1}{2}b_{${k}}{${ph.w}}^{2}`,
              });
            }
          } else if (part.props.free) {
            const { mw, b } = part.props;
            const th = loosely(part, M3, W, Hh, "cart");
            const wheel = {
              x: derived(
                part,
                `a_{${k}}`,
                0.32 * W,
                "middle to each wheel, along",
                "$0.32w$",
                () => mul(fromDecimal(W), fromDecimal(0.32))
              ),
              y: derived(
                part,
                `e_{${k}}`,
                Hh / 2 + rw,
                "middle down to the axles",
                "$\\frac{h}{2}+r_{w}$",
                () => add(mulN(fromDecimal(Hh), 0.5), fromDecimal(rw))
              ),
            };
            const J = disk(part, `J_{${k}}`, mw, rw, "each wheel's inertia");
            const c = b
              ? derived(
                  part,
                  `c_{${k}}`,
                  (b * rw * rw) / 2,
                  "friction in each wheel's bearing",
                  "$\\frac{1}{2}br_{w}^{2}$",
                  () => {
                    const r = fromDecimal(rw);
                    return mulN(mul(fromDecimal(b), mul(r, r)), 0.5);
                  }
                )
              : null;
            for (const [slot, side] of [
              ["wa", -1],
              ["wb", 1],
            ]) {
              const hub = attach(
                part.id,
                mul2(num(side), wheel.x),
                neg2(wheel.y)
              );
              const ph = coord(part, slot, "\\varphi", true, "wheel turned");
              for (const key of ["q", "w", "z"])
                ph[key] = ph[key].replace(`{${k}}`, `{${k}${slot[1]}}`);
              const m2 = P2(part, "mw");
              T.push(ke(m2, hub), mul2(num(half), J, sq(sym(ph.w))));
              V.push(mul2(m2, gsym, hub[1]));
              Vg.push(mul2(m2, gsym, hub[1]));
              hubs.push({ part: part.id, at: hub, i: coords.indexOf(ph) });
              if (!c) continue;
              Dp.push(mul2(num(half), c, sq(sub2(sym(ph.w), sym(th.w)))));
              Dpieces.push({
                part: part.id,
                latex: `\\frac{1}{2}c_{${k}}\\left(${ph.w}-${th.w}\\right)^{2}`,
              });
            }
          } else {
            const x = coord(part, "x", "x", false, "cart position");
            const at2 = [sym(x.q), add2(num(part.props.y), lift(part))];
            pos.set(part.id, at2);
            frames.set(part.id, { r: at2, angle: [], carrier: part.id });
            T.push(ke(M3, at2));
            if (part.id === lifted) V.push(mul2(M3, gsym, at2[1]));
            if (part.props.b) {
              Dp.push(mul2(num(half), P2(part, "b"), sq(sym(x.w))));
              Dpieces.push({
                part: part.id,
                latex: `\\frac{1}{2}b_{${k}}\\dot{x}_{${k}}^{2}`,
              });
            }
          }
          break;
        }
        case "slider": {
          if (part.parent === void 0) {
            const [bw, bh] = halfSize(part);
            loosely(part, P2(part, "m"), 2 * bw, 2 * bh, "block");
            break;
          }
          const host = frames.get(part.parent);
          if (!host) break;
          const u = coord(part, "u", "u", false, "slide on its mount");
          const along = part.props.dir === 1;
          const both = part.props.dir === 2;
          const v = both
            ? coord(part, "v", "v", false, "bounce on its mount")
            : null;
          const ox = add2(offset(part, "ox"), along ? lift(part) : sym(u.q));
          const oy = add2(
            offset(part, "oy"),
            along ? sym(u.q) : v ? sym(v.q) : lift(part)
          );
          const at2 = attach(part.parent, ox, oy);
          pos.set(part.id, at2);
          frames.set(part.id, {
            r: at2,
            angle: host.angle,
            carrier: host.carrier,
          });
          const m2 = P2(part, "m");
          T.push(ke(m2, at2));
          V.push(mul2(m2, gsym, at2[1]));
          Vg.push(mul2(m2, gsym, at2[1]));
          if (v) {
            V.push(mul2(num(half), P2(part, "ky"), sq(sym(v.q))));
            Vpieces.push({
              part: part.id,
              latex: `\\frac{1}{2}k_{y${k}}v_{${k}}^{2}`,
            });
            if (part.props.cy) {
              Dp.push(mul2(num(half), P2(part, "cy"), sq(sym(v.w))));
              Dpieces.push({
                part: part.id,
                latex: `\\frac{1}{2}c_{y${k}}\\dot{v}_{${k}}^{2}`,
              });
            }
          }
          if (part.props.k) {
            V.push(mul2(num(half), P2(part, "k"), sq(sym(u.q))));
            Vpieces.push({
              part: part.id,
              latex: `\\frac{1}{2}k_{${k}}u_{${k}}^{2}`,
            });
          }
          if (part.props.c) {
            Dp.push(mul2(num(half), P2(part, "c"), sq(sym(u.w))));
            Dpieces.push({
              part: part.id,
              latex: `\\frac{1}{2}c_{${k}}\\dot{u}_{${k}}^{2}`,
            });
          }
          break;
        }
        case "ball": {
          const at2 = [
            sym(coord(part, "x", "x", false, "ball, across").q),
            sym(coord(part, "y", "y", false, "ball, up").q),
          ];
          pos.set(part.id, at2);
          const m2 = P2(part, "m");
          T.push(ke(m2, at2));
          V.push(mul2(m2, gsym, at2[1]));
          Vg.push(mul2(m2, gsym, at2[1]));
          immerse(part, at2);
          const magnet = part.mat && need(part.mat).Br;
          const solid = !part.mat || need(part.mat).kind !== "gas";
          if (magnet || (env.collide && solid)) {
            const ph = coord(
              part,
              "turn",
              "\\varphi",
              true,
              magnet ? "its north turned" : "ball turned"
            );
            T.push(mul2(num(fr(1, 5)), m2, sq(P2(part, "R")), sq(sym(ph.w))));
            if (magnet) angleOf.set(part.id, ph);
          }
          break;
        }
        case "rod":
        case "elastic": {
          const base2 = mountOf(part);
          const th = coord(part, "th", "\\theta", true, "angle from vertical");
          angleOf.set(part.id, th);
          let len;
          let r;
          if (part.type === "rod") len = P2(part, "l");
          else {
            r = coord(part, "r", "r", false, "spring length");
            len = sym(r.q);
          }
          const bob = [
            add2(base2[0], mul2(len, sin(th.q))),
            sub2(base2[1], mul2(len, cos(th.q))),
          ];
          pos.set(part.id, bob);
          const m2 = P2(part, "m");
          T.push(ke(m2, bob));
          const weight = part.props.beta ? sub2(m2, P2(part, "beta")) : m2;
          V.push(mul2(weight, gsym, bob[1]));
          Vg.push(mul2(weight, gsym, bob[1]));
          if (part.mat && !part.props.beta) immerse(part, bob);
          if (part.props.mA || part.props.bf) {
            const cid = part.tank ?? carrierOf(part.parent);
            const cf = cid ? frames.get(cid) : null;
            let vf = [num(0), num(0)];
            if (cf) {
              const chiDot = rateSum(cf.angle);
              vf = [
                sub2(vel(cf.r[0]), mul2(chiDot, sub2(bob[1], cf.r[1]))),
                add2(vel(cf.r[1]), mul2(chiDot, sub2(bob[0], cf.r[0]))),
              ];
            }
            const rel2 = add2(
              sq(sub2(vel(bob[0]), vf[0])),
              sq(sub2(vel(bob[1]), vf[1]))
            );
            if (part.tank && part.props.beta) {
              const bt = P2(part, "beta");
              T.push(neg2(ke(bt, bob)), mul2(num(half), bt, rel2));
            }
            if (part.props.mA) {
              T.push(mul2(num(half), P2(part, "mA"), rel2));
              Tnotes.push(
                `\\frac{1}{2}m_{A${k}}\\left|\\dot{\\vec{r}}_{${k}}-\\vec{v}_{f}\\right|^{2}\\text{: water dragged along by bob ${k}}`
              );
            }
            if (part.props.bf) {
              Dp.push(mul2(num(half), P2(part, "bf"), rel2));
              Dpieces.push({
                part: part.id,
                latex: `\\frac{1}{2}b_{f${k}}\\left|\\dot{\\vec{r}}_{${k}}-\\vec{v}_{f}\\right|^{2}`,
              });
            }
          }
          if (part.props.R) {
            const ph = coord(part, "phi", "\\varphi", true, "disk turned");
            T.push(mul2(num(fr(1, 4)), m2, sq(P2(part, "R")), sq(sym(ph.w))));
            Tnotes.push(
              `\\frac{1}{2}\\cdot\\frac{1}{2}m_{${k}}R_{${k}}^{2}\\dot{\\varphi}_{${k}}^{2}\\text{: disk ${k} turning}`
            );
          }
          if (part.type === "rod" && part.props.mr) {
            const mu = P2(part, "mr");
            const centre = [
              add2(base2[0], mul2(num(half), len, sin(th.q))),
              sub2(base2[1], mul2(num(half), len, cos(th.q))),
            ];
            pos.set(`${part.id}:rod`, centre);
            T.push(ke(mu, centre));
            T.push(mul2(num(fr(1, 24)), mu, sq(len), sq(sym(th.w))));
            V.push(mul2(mu, gsym, centre[1]));
            Vg.push(mul2(mu, gsym, centre[1]));
          }
          if (part.type === "rod" && part.props.b) {
            const own = holds(part);
            Dp.push(
              mul2(num(half), P2(part, "b"), sq(sub2(sym(th.w), rateSum(own))))
            );
            Dpieces.push({
              part: part.id,
              latex: own.length
                ? `\\frac{1}{2}b_{${k}}\\left(${th.w}${own.map((c) => `-${c.w}`).join("")}\\right)^{2}`
                : `\\frac{1}{2}b_{${k}}${th.w}^{2}`,
            });
          }
          if (r) {
            const stretch = sub2(sym(r.q), P2(part, "l0"));
            V.push(mul2(num(half), P2(part, "k"), sq(stretch)));
            Vpieces.push({
              part: part.id,
              latex: `\\frac{1}{2}k_{${k}}\\left(r_{${k}}-\\ell_{${k}}\\right)^{2}`,
            });
            if (part.props.c) {
              Dp.push(mul2(num(half), P2(part, "c"), sq(sym(r.w))));
              Dpieces.push({
                part: part.id,
                latex: `\\frac{1}{2}c_{${k}}\\dot{r}_{${k}}^{2}`,
              });
            }
          }
          break;
        }
        case "spring": {
          const a2 = coords.find(
            (c) => c.part === part.parent && c.slot === "x"
          );
          if (!a2) break;
          const other = part.other
            ? coords.find((c) => c.part === part.other && c.slot === "x")
            : void 0;
          if (part.other && !other) break;
          const left = other ? sym(a2.q) : P2(part, "d");
          const right = other ? sym(other.q) : sym(a2.q);
          const wallRight = !other && part.props.side === 1;
          const ext = wallRight
            ? sub2(sub2(P2(part, "d"), sym(a2.q)), P2(part, "s"))
            : sub2(sub2(right, left), P2(part, "s"));
          V.push(mul2(num(half), P2(part, "k"), sq(ext)));
          const extLatex = other
            ? `${other.q}-${a2.q}-s_{${k}}`
            : wallRight
              ? `d_{${k}}-${a2.q}-s_{${k}}`
              : `${a2.q}-d_{${k}}-s_{${k}}`;
          Vpieces.push({
            part: part.id,
            latex: `\\frac{1}{2}k_{${k}}\\left(${extLatex}\\right)^{2}`,
          });
          if (part.props.c) {
            const rel = other ? sub2(sym(other.w), sym(a2.w)) : sym(a2.w);
            Dp.push(mul2(num(half), P2(part, "c"), sq(rel)));
            Dpieces.push({
              part: part.id,
              latex: other
                ? `\\frac{1}{2}c_{${k}}\\left(${other.w}-${a2.w}\\right)^{2}`
                : `\\frac{1}{2}c_{${k}}${a2.w}^{2}`,
            });
          }
          break;
        }
        case "pulley": {
          if (part.loose) {
            const { x, y, R: R2, Mp, m1, m2 } = part.props;
            const c5 = [
              coord(part, "xa", "x", false, "left block, across"),
              coord(part, "ya", "y", false, "left block, up"),
              coord(part, "xb", "x", false, "right block, across"),
              coord(part, "yb", "y", false, "right block, up"),
            ];
            c5.forEach((c, i) => {
              for (const key of ["q", "w", "z"])
                c[key] = c[key].replace(`{${k}}`, `{${k}${i < 2 ? "a" : "b"}}`);
            });
            const A2 = [sym(c5[0].q), sym(c5[1].q)];
            const B = [sym(c5[2].q), sym(c5[3].q)];
            pos.set(part.id, [num(x), num(y)]);
            pos.set(`${part.id}:a`, A2);
            pos.set(`${part.id}:b`, B);
            const ma2 = P2(part, "m1");
            const mb2 = P2(part, "m2");
            T.push(ke(ma2, A2), ke(mb2, B));
            V.push(mul2(ma2, gsym, A2[1]), mul2(mb2, gsym, B[1]));
            Vg.push(mul2(ma2, gsym, A2[1]), mul2(mb2, gsym, B[1]));
            let th = -1;
            if (Mp > 0) {
              const tc = coord(part, "turn", "\\theta", true, "pulley turned");
              th = coords.indexOf(tc);
              T.push(
                mul2(
                  num(fr(1, 4)),
                  P2(part, "Mp"),
                  sq(P2(part, "R")),
                  sq(sym(tc.w))
                )
              );
              if (part.props.b)
                Dp.push(
                  mul2(
                    num(half),
                    P2(part, "b"),
                    sq(P2(part, "R")),
                    sq(sym(tc.w))
                  )
                );
            }
            winches.push({
              part: part.id,
              X: x,
              Y: y,
              R: R2,
              xa: coords.indexOf(c5[0]),
              ya: coords.indexOf(c5[1]),
              xb: coords.indexOf(c5[2]),
              yb: coords.indexOf(c5[3]),
              th,
              ma: m1,
              mb: m2,
              ra: blockSize(m1) / 2,
              rb: blockSize(m2) / 2,
              Mp,
              mu: part.props.mu ?? 0.4,
              e: 0.2,
              loose: part.loose,
              collide: env.collide,
            });
            break;
          }
          const sc = coord(part, "s", "s", false, "rope run (left side down)");
          const { R } = part.props;
          const axle = placeOf(part, 1 + part.props.Mp);
          const left = [
            sub2(axle[0], num(R)),
            sub2(sub2(axle[1], P2(part, "l1")), sym(sc.q)),
          ];
          const right = [
            add2(axle[0], num(R)),
            add2(sub2(axle[1], P2(part, "l2")), sym(sc.q)),
          ];
          pos.set(part.id, axle);
          pos.set(`${part.id}:a`, left);
          pos.set(`${part.id}:b`, right);
          const ma = P2(part, "m1");
          const mb = P2(part, "m2");
          T.push(ke(ma, left), ke(mb, right));
          if (part.props.Mp) {
            T.push(mul2(num(fr(1, 4)), P2(part, "Mp"), sq(sym(sc.w))));
            Tnotes.push(
              `\\frac{1}{2}\\left(\\frac{1}{2}M_{${k}}R_{${k}}^{2}\\right)\\left(\\frac{${sc.w}}{R_{${k}}}\\right)^{2}=\\frac{1}{4}M_{${k}}${sc.w}^{2}\\text{: the pulley, a disk}`
            );
          }
          V.push(mul2(ma, gsym, left[1]), mul2(mb, gsym, right[1]));
          Vg.push(mul2(ma, gsym, left[1]), mul2(mb, gsym, right[1]));
          if (part.props.b) {
            Dp.push(mul2(num(half), P2(part, "b"), sq(sym(sc.w))));
            Dpieces.push({
              part: part.id,
              latex: `\\frac{1}{2}b_{${k}}{${sc.w}}^{2}`,
            });
          }
          break;
        }
        case "gears": {
          const ps = coord(part, "psi", "\\psi", true, "driven gear's angle");
          const { r1, r2 } = part.props;
          const axle = placeOf(part, 1 + part.props.m1 + part.props.m2);
          const rb = P2(part, "r2");
          const ma = P2(part, "m1");
          const mb = P2(part, "m2");
          T.push(mul2(num(fr(1, 4)), add2(ma, mb), sq(rb), sq(sym(ps.w))));
          Tnotes.push(
            `\\frac{1}{2}\\left(\\frac{1}{2}m_{${k}a}r_{${k}a}^{2}\\right)\\left(\\frac{r_{${k}b}}{r_{${k}a}}${ps.w}\\right)^{2}+\\frac{1}{2}\\left(\\frac{1}{2}m_{${k}b}r_{${k}b}^{2}\\right)${ps.w}^{2}\\text{: the gears, disks}`
          );
          const centre = [add2(axle[0], num(r1 + r2)), axle[1]];
          pos.set(part.id, centre);
          frames.set(part.id, { r: centre, angle: [ps], carrier: null });
          if (part.props.k) {
            V.push(mul2(num(half), P2(part, "k"), sq(sym(ps.q))));
            Vpieces.push({
              part: part.id,
              latex: `\\frac{1}{2}\\kappa_{${k}}${ps.q}^{2}`,
            });
          }
          if (part.props.b) {
            Dp.push(mul2(num(half), P2(part, "b"), sq(sym(ps.w))));
            Dpieces.push({
              part: part.id,
              latex: `\\frac{1}{2}b_{${k}}{${ps.w}}^{2}`,
            });
          }
          break;
        }
        case "gear": {
          const train = trainOf(trains, part.id);
          const { gears } = train;
          if (gears[0] !== part) break;
          const held = gears.find((x) => x.carried);
          const hub =
            held && placeOf(held, 1 + gears.reduce((s, x) => s + x.props.m, 0));
          const lead = train.locked
            ? null
            : coord(part, "psi", "\\psi", true, "angle");
          const r1 = P2(part, "r");
          if (lead)
            T.push(
              mul2(
                num(fr(1, 4)),
                add2(...gears.map((x) => P2(x, "m"))),
                sq(r1),
                sq(sym(lead.w))
              )
            );
          for (const x of gears) {
            const no = number2.get(x.id);
            let own = x === part && lead ? lead : void 0;
            let turned = sym(`\\psi_{${no}}`);
            if (!own) {
              const way = train.way.get(x.id);
              const gain = lead ? (way * part.props.r) / x.props.r : 0;
              const ratio = lead
                ? mul2(num(way), r1, sym(`r_{${no}}`, -1))
                : num(0);
              P2(x, "r");
              const past = (x.props.a ?? 0) - gain * (part.props.a ?? 0);
              const at3 = Math.abs(past) < 1e-9 ? 0 : past;
              turned = add2(
                lead ? mul2(ratio, sym(lead.q)) : num(0),
                at3
                  ? derived(
                      x,
                      `\\beta_{${no}}`,
                      at3,
                      "its angle where the first gear's is 0",
                      "how the teeth are engaged"
                    )
                  : num(0)
              );
              const g2 = {
                q: `\\psi_{${no}}`,
                w: `\\dot{\\psi}_{${no}}`,
                z: `\\ddot{\\psi}_{${no}}`,
                angle: true,
                part: x.id,
                slot: "psi",
                label: "angle",
                lead,
                ratio,
                law: turned,
                gain,
                at: at3,
                exact: () =>
                  lead
                    ? mulN(
                        div(fromDecimal(part.props.r), fromDecimal(x.props.r)),
                        way
                      )
                    : [0, 0],
              };
              geared.push(g2);
              if (lead) (lead.geared ??= []).push(g2);
              own = g2;
            }
            const at2 = hub
              ? [
                  add2(hub[0], num(x.props.x - held.props.x)),
                  add2(hub[1], num(x.props.y - held.props.y)),
                ]
              : [num(x.props.x), num(x.props.y)];
            pos.set(x.id, at2);
            frames.set(x.id, { r: at2, angle: [own], carrier: null });
            if (!lead) continue;
            if (x.props.k) {
              V.push(mul2(num(half), P2(x, "k"), sq(turned)));
              Vpieces.push({
                part: x.id,
                latex: `\\frac{1}{2}\\kappa_{${no}}${own.q}^{2}`,
              });
            }
            if (x.props.b) {
              Dp.push(mul2(num(half), P2(x, "b"), sq(rateSum([own]))));
              Dpieces.push({
                part: x.id,
                latex: `\\frac{1}{2}b_{${no}}{${own.w}}^{2}`,
              });
            }
          }
          break;
        }
        case "link": {
          const at2 = (id) =>
            coords.find((c) => c.part === id && c.slot === "u");
          const a2 = at2(part.parent);
          const b = at2(part.other);
          if (!a2 || !b) break;
          const e = sub2(sym(b.q), sym(a2.q));
          V.push(mul2(num(half), P2(part, "k"), sq(e)));
          Vpieces.push({
            part: part.id,
            latex: `\\frac{1}{2}k_{${k}}\\left(${b.q}-${a2.q}\\right)^{2}`,
          });
          if (part.props.c) {
            Dp.push(mul2(num(half), P2(part, "c"), sq(vel(e))));
            Dpieces.push({
              part: part.id,
              latex: `\\frac{1}{2}c_{${k}}\\left(${b.w}-${a2.w}\\right)^{2}`,
            });
          }
          break;
        }
        case "gearbox": {
          const f = frames.get(part.parent);
          const cart = parts.find((q) => q.id === f?.carrier);
          const al = coords.find(
            (c) => c.part === part.other && c.slot === "al"
          );
          if (!f || !cart || !(cart.props.Rb > 0)) break;
          const ph = coords.find((c) => c.part === cart.id && c.slot === "phi");
          const { r1, r2, m1, m2 } = part.props;
          const ga = coord(part, "ga", "\\gamma", true, "input gear turned");
          const x = (v) => fromDecimal(v);
          const nn = derived(
            part,
            `n_{${k}}`,
            r1 / r2,
            "gear ratio",
            "$\\frac{r_{1}}{r_{2}}$",
            () => div(x(r1), x(r2))
          );
          const Ia = derived(
            part,
            `I_{${k}a}`,
            (m1 * r1 * r1) / 2,
            "input gear inertia",
            "$\\frac{1}{2}m_{1}r_{1}^{2}$",
            () => mulN(mul(x(m1), mul(x(r1), x(r1))), 0.5)
          );
          const Ib = derived(
            part,
            `I_{${k}b}`,
            (m2 * r2 * r2) / 2,
            "output gear inertia",
            "$\\frac{1}{2}m_{2}r_{2}^{2}$",
            () => mulN(mul(x(m2), mul(x(r2), x(r2))), 0.5)
          );
          const cw = derived(
            part,
            `c_{w${k}}`,
            (cart.props.Rb - cart.props.rw) / cart.props.rw,
            "wheel turns per radian of bowl",
            "$\\frac{R-r_{w}}{r_{w}}$",
            () => div(sub(x(cart.props.Rb), x(cart.props.rw)), x(cart.props.rw))
          );
          const chi = rateSum(f.angle);
          T.push(
            mul2(num(half), Ia, sq(add2(chi, sym(ga.w)))),
            mul2(num(half), Ib, sq(sub2(chi, mul2(nn, sym(ga.w)))))
          );
          Tnotes.push(
            `\\frac{1}{2}I_{${k}a}\\left(\\dot{\\chi}+${ga.w}\\right)^{2}+\\frac{1}{2}I_{${k}b}\\left(\\dot{\\chi}-n_{${k}}${ga.w}\\right)^{2}\\text{: the gears, disks}`
          );
          const twist = (label, e, kk, bb) => {
            V.push(mul2(num(half), P2(part, kk), sq(e)));
            Vpieces.push({
              part: part.id,
              latex: `\\frac{1}{2}${PARTS.gearbox.props[kk].sym(k)}\\left(${label}\\right)^{2}`,
            });
            if (part.props[bb]) {
              Dp.push(mul2(num(half), P2(part, bb), sq(vel(e))));
              Dpieces.push({
                part: part.id,
                latex: `\\frac{1}{2}${PARTS.gearbox.props[bb].sym(k)}\\left(\\frac{d}{dt}\\left[${label}\\right]\\right)^{2}`,
              });
            }
          };
          if (al)
            twist(`${al.q}-${ga.q}`, sub2(sym(al.q), sym(ga.q)), "kt", "bt");
          const chiQ = add2(...f.angle.map((c) => sym(c.q)));
          twist(
            `n_{${k}}${ga.q}-c_{w${k}}${ph.q}-\\chi`,
            sub2(sub2(mul2(nn, sym(ga.q)), mul2(cw, sym(ph.q))), chiQ),
            "kd",
            "bd"
          );
          break;
        }
        case "idler":
          pos.set(part.id, mountOf(part));
          break;
        case "rope":
        case "charge":
        case "efield":
        case "bfield":
          break;
        case "magnet": {
          if (!pos.get(part.parent) || !part.other || !pos.get(part.other))
            break;
          const cid = carrierOf(part.parent);
          const ang = cid ? frames.get(cid).angle : [];
          const own = (slot, tag, r, on) => {
            const R = part.props[r] ?? 0;
            const m2 = parts.find((p2) => p2.id === on)?.props.m ?? 0;
            if (!(R > 0 && m2 > 0)) return [];
            const I2 = disk(
              part,
              `I_{${k}${tag}}`,
              m2,
              R,
              `magnet ${tag}'s inertia`
            );
            const zc = coord(
              part,
              slot,
              "\\zeta",
              true,
              `magnet ${tag} turned`
            );
            for (const key of ["q", "w", "z"])
              zc[key] = zc[key].replace(`{${k}}`, `{${k}${tag}}`);
            T.push(mul2(num(half), I2, sq(add2(rateSum(ang), sym(zc.w)))));
            if (part.props.bz)
              Dp.push(mul2(num(half), P2(part, "bz"), sq(sym(zc.w))));
            return [zc];
          };
          const angA = [...ang, ...own("z1", "a", "r1", part.parent)];
          const angB = [...ang, ...own("z2", "b", "r2", part.other)];
          if (angA.length + angB.length > 2 * ang.length) {
            Tnotes.push(
              `\\frac{1}{2}I_{${k}a}\\left(\\dot{\\chi}+\\dot{\\zeta}_{${k}a}\\right)^{2}+\\frac{1}{2}I_{${k}b}\\left(\\dot{\\chi}+\\dot{\\zeta}_{${k}b}\\right)^{2}\\text{: the magnets turning}`
            );
            if (part.props.bz)
              Dpieces.push({
                part: part.id,
                latex: `\\frac{1}{2}b_{\\zeta ${k}}\\left(\\dot{\\zeta}_{${k}a}^{2}+\\dot{\\zeta}_{${k}b}^{2}\\right)`,
              });
          }
          const names2 = /* @__PURE__ */ new Set();
          for (const e of [...pos.get(part.parent), ...pos.get(part.other)])
            for (const t of e.terms)
              for (const s of [...Object.keys(t.m), ...Object.keys(t.f)])
                names2.add(s);
          for (const c of [...angA, ...angB]) names2.add(c.q);
          const deps = coords
            .map((c, i) => (goesWith(names2, c) ? i : -1))
            .filter((i) => i >= 0);
          const na = number2.get(part.parent);
          const nb = number2.get(part.other);
          opaque.push({
            part: part.id,
            kind: "dipole",
            a: part.parent,
            b: part.other,
            angA: angA.map((c) => coords.indexOf(c)),
            angB: angB.map((c) => coords.indexOf(c)),
            mu: [part.props.mu1, part.props.mu2],
            deps,
            latex: `U_{B${k}}=\\frac{\\mu_{0}}{4\\pi d^{3}}\\left[\\vec{\\mu}_{${na}}\\cdot\\vec{\\mu}_{${nb}}-3\\left(\\vec{\\mu}_{${na}}\\cdot\\hat{d}\\right)\\left(\\vec{\\mu}_{${nb}}\\cdot\\hat{d}\\right)\\right],\\quad \\vec{d}=\\vec{r}_{${nb}}-\\vec{r}_{${na}}`,
          });
          Vpieces.push({ part: part.id, latex: `U_{B${k}}` });
          break;
        }
        case "motor": {
          const host = parts.find((p2) => p2.id === part.parent);
          const mr = Math.min(part.props.mr ?? 0, host?.props.m ?? Infinity);
          const rotor = mr > 0 && part.props.rr > 0 && frames.has(part.parent);
          const cart = coords.find(
            (c) =>
              c.part === part.parent && (c.slot === "x" || c.slot === "phi")
          );
          if (!host || !(cart || rotor)) break;
          const Q = coord(part, "Q", "Q", false, "charge through the motor");
          T.push(mul2(num(half), P2(part, "Lm"), sq(sym(Q.w))));
          if (part.props.Cm) {
            V.push(mul2(num(half), sym(`C_{${k}}`, -1), sq(sym(Q.q))));
            P2(part, "Cm");
            Vpieces.push({
              part: part.id,
              latex: `\\frac{${Q.q}^{2}}{2C_{${k}}}`,
            });
          }
          if (rotor) {
            const al = coord(part, "al", "\\alpha", true, "rotor turned");
            T.push(
              mul2(
                num(half),
                disk(part, `I_{${k}}`, mr, part.props.rr, "rotor's inertia"),
                sq(add2(rateSum(frames.get(part.parent).angle), sym(al.w)))
              )
            );
            Tnotes.push(
              `\\frac{1}{2}I_{${k}}\\left(\\dot{\\chi}+${al.w}\\right)^{2}\\text{: the rotor}`
            );
            if (part.props.bm) {
              Dp.push(mul2(num(half), P2(part, "bm"), sq(sym(al.w))));
              Dpieces.push({
                part: part.id,
                latex: `\\frac{1}{2}b_{${k}}${al.w}^{2}`,
              });
            }
            extra.push(mul2(P2(part, "K"), sym(al.q), sym(Q.w)));
            Lextra.push({ part: part.id, latex: `K_{${k}}${al.q}${Q.w}` });
          } else if (cart.slot === "x") {
            extra.push(
              mul2(
                P2(part, "K"),
                sym(`\\rho_{${k}}`, -1),
                sym(cart.q),
                sym(Q.w)
              )
            );
            P2(part, "rho");
            Lextra.push({
              part: part.id,
              latex: `\\frac{K_{${k}}}{\\rho_{${k}}}${cart.q}${Q.w}`,
            });
          } else {
            const nu = derived(
              part,
              `\\nu_{${k}}`,
              host.props.Rb / host.props.rw,
              "wheel turns per radian of bowl",
              "R/r_w",
              () => div(fromDecimal(host.props.Rb), fromDecimal(host.props.rw))
            );
            extra.push(mul2(P2(part, "K"), nu, sym(cart.q), sym(Q.w)));
            Lextra.push({
              part: part.id,
              latex: `K_{${k}}\\nu_{${k}}${cart.q}${Q.w}`,
            });
          }
          if (part.props.Rm) {
            Dp.push(mul2(num(half), P2(part, "Rm"), sq(sym(Q.w))));
            Dpieces.push({
              part: part.id,
              latex: `\\frac{1}{2}R_{${k}}${Q.w}^{2}`,
            });
          }
          const eps = P2(part, "eps");
          forces.set(Q.q, {
            e: eps,
            latex: part.props.f
              ? `\\varepsilon_{${k}}\\cos\\left(2\\pi\\cdot${part.props.f}\\,t\\right)`
              : `\\varepsilon_{${k}}`,
          });
          if (part.props.f)
            drives.push({
              key: PARTS.motor.props.eps.sym(k),
              amp: part.props.eps,
              f: part.props.f,
            });
          if (part.props.open) locked.push(coords.indexOf(Q));
          break;
        }
      }
      if (T.length > had[0] || V.length > had[1])
        shares.push({
          part: part.id,
          T: add2(...T.slice(had[0])),
          V: add2(...V.slice(had[1])),
        });
    }
    const turning = (part) => {
      const at2 = (slot) =>
        coords.find((c) => c.part === part.id && c.slot === slot);
      const none = num(0);
      switch (part.type) {
        case "gear": {
          const f = frames.get(part.id);
          return f && { rate: rateSum(f.angle), holder: none, per: 1, back: 1 };
        }
        case "pulley": {
          const free = at2("turn");
          const run = free ?? at2("s");
          return (
            run && {
              rate: sym(run.w),
              holder: none,
              per: free ? 1 : 1 / part.props.R,
              back: 1,
            }
          );
        }
        case "cart": {
          const [a2, b, th] = [at2("wa"), at2("wb"), at2("th")];
          if (a2 && b && th)
            return {
              rate: sub2(sym(th.w), mul2(num(half), add2(sym(a2.w), sym(b.w)))),
              holder: sym(th.w),
              per: 1,
              back: -1,
            };
          const x = at2("x");
          return (
            x && {
              rate: sym(x.w),
              holder: none,
              per: 1 / part.props.rw,
              back: -1,
            }
          );
        }
        case "rod":
        case "elastic": {
          const th = at2("th");
          const holder = rateSum(holds(part));
          return (
            th && { rate: sub2(sym(th.w), holder), holder, per: 1, back: 1 }
          );
        }
        default:
          return void 0;
      }
    };
    for (const m2 of env.rotors ?? []) {
      const part = parts.find((p2) => p2.id === m2.on);
      const t = part && turning(part);
      if (!part || !t || t.rate.isZero()) continue;
      const own = { ...part, id: m2.id };
      const gear = m2.ratio * t.per;
      const rate =
        gear === 1
          ? t.rate
          : mul2(
              derived(
                own,
                `n_{${m2.name}}`,
                gear,
                "how much faster the motor turns than what it drives",
                t.per === 1 ? "as chosen" : "turns for each metre"
              ),
              t.rate
            );
      const J = disk(own, `J_{${m2.name}}`, m2.m, m2.r, "the motor's inertia");
      const spin = add2(t.holder, t.back < 0 ? neg2(rate) : rate);
      const energy = mul2(num(half), J, sq(spin));
      T.push(energy);
      shares.push({ part: m2.id, T: energy, V: num(0) });
      const value = (key, v, label) =>
        derived(own, `${key}_{${m2.name}}`, v, label, "as chosen");
      if (m2.b) {
        const b = value("b", m2.b, "friction in the motor's bearing");
        Dp.push(mul2(num(half), b, sq(rate)));
        Dpieces.push({
          part: m2.id,
          latex: `\\frac{1}{2}b_{${m2.name}}\\omega_{${m2.name}}^{2}`,
        });
      }
      const push = mul2(
        value("K", m2.K, "motor constant"),
        value("i", 0, "current through the motor")
      );
      const values = new Map(params.map((p2) => [p2.key, p2.value]));
      rotors.push({
        id: m2.id,
        current: `i_{${m2.name}}`,
        rate,
        gains: coords.flatMap((c, k) => {
          const by = d(rate, c.w);
          if (by.isZero()) return [];
          const was = forces.get(c.q);
          const e = mul2(push, by);
          forces.set(c.q, { e: was ? add2(was.e, e) : e, latex: "" });
          const gain = by.terms.reduce(
            (sum, term) =>
              sum +
              Object.entries(term.m).reduce(
                (x, [key, power]) => x * values.get(key) ** power,
                term.c[0] / term.c[1]
              ),
            0
          );
          return [[k, gain]];
        }),
      });
    }
    if (lifted) {
      const Lg = add2(...T, neg2(add2(...V)), ...extra);
      const row = add2(
        dt(d(Lg, LIFT.w), coords),
        neg2(d(Lg, LIFT.q)),
        d(add2(...Dp), LIFT.w)
      );
      const flat = withoutSymbols(
        row,
        /* @__PURE__ */ new Set([LIFT.q, LIFT.w, LIFT.z])
      );
      return {
        row: (cs) => cs.map((c) => d(flat, c.z)),
        rest: withoutSymbols(flat, new Set(coords.map((c) => c.z))),
      };
    }
    const rank = /* @__PURE__ */ new Map();
    const order = /* @__PURE__ */ new Map();
    params.forEach((p2, i) => {
      rank.set(p2.key, 0);
      order.set(p2.key, i);
    });
    coords.forEach((c, i) => {
      rank.set(c.q, 1);
      rank.set(c.w, 2);
      rank.set(c.z, 3);
      for (const s of [c.q, c.w, c.z]) order.set(s, i);
    });
    geared.forEach((g2, i) => {
      rank.set(g2.q, 1);
      order.set(g2.q, coords.length + i);
    });
    const printer = {
      rank: (s) => rank.get(s) ?? 0,
      order: (s) => order.get(s) ?? 99,
    };
    {
      const mags = /* @__PURE__ */ new Map();
      const met = /* @__PURE__ */ new Set();
      for (const o of opaque) {
        if (o.kind !== "dipole") continue;
        if (!mags.has(o.a)) mags.set(o.a, { ang: o.angA, mu: o.mu[0] });
        if (!mags.has(o.b)) mags.set(o.b, { ang: o.angB, mu: o.mu[1] });
        met.add([o.a, o.b].sort().join("|"));
      }
      const ids = [...mags.keys()];
      const first = opaque.find((o) => o.kind === "dipole");
      for (let i = 0; i < ids.length; i++)
        for (let j = i + 1; j < ids.length; j++) {
          const [a2, b] = [ids[i], ids[j]];
          if (met.has([a2, b].sort().join("|"))) continue;
          const A2 = mags.get(a2);
          const B = mags.get(b);
          const names2 = /* @__PURE__ */ new Set();
          for (const e of [...pos.get(a2), ...pos.get(b)])
            for (const t of e.terms)
              for (const s of [...Object.keys(t.m), ...Object.keys(t.f)])
                names2.add(s);
          for (const k of [...A2.ang, ...B.ang]) names2.add(coords[k].q);
          const deps = coords
            .map((c, k) => (goesWith(names2, c) ? k : -1))
            .filter((k) => k >= 0);
          if (!deps.length) continue;
          const na = number2.get(a2) ?? 0;
          const nb = number2.get(b) ?? 0;
          opaque.push({
            part: first.part,
            kind: "dipole",
            cross: true,
            a: a2,
            b,
            angA: A2.ang,
            angB: B.ang,
            mu: [A2.mu, B.mu],
            deps,
            latex: `U_{B${na},${nb}}=\\frac{\\mu_{0}}{4\\pi d^{3}}\\left[\\vec{\\mu}_{${na}}\\cdot\\vec{\\mu}_{${nb}}-3\\left(\\vec{\\mu}_{${na}}\\cdot\\hat{d}\\right)\\left(\\vec{\\mu}_{${nb}}\\cdot\\hat{d}\\right)\\right]`,
          });
          Vpieces.push({ part: first.part, latex: `U_{B${na},${nb}}` });
        }
    }
    const magnetic = [];
    {
      for (const o of opaque)
        if (o.kind === "dipole") {
          for (const [id, mu, ang] of [
            [o.a, o.mu[0], o.angA],
            [o.b, o.mu[1], o.angB],
          ])
            if (!magnetic.some((b) => b.id === id))
              magnetic.push({
                id,
                mu,
                ang,
                alpha: 0,
                most: 0,
                eddy: 0,
                inside: 1,
                paired: true,
                deps: [],
              });
        }
      let made = 0;
      for (const p2 of parts) {
        if (!p2.mat || !(p2.props.m > 0) || !pos.has(p2.id)) continue;
        if (p2.type !== "ball" && p2.type !== "rod" && p2.type !== "elastic")
          continue;
        const a2 = need(p2.mat);
        const R = bobSize(p2);
        const mu = moment(a2, R);
        const { alpha, most, inside } = pull(a2, R);
        if (!mu && Math.abs(mur(a2) - 1) < 1e-7 && a2.re > 1) continue;
        magnetic.push({
          id: p2.id,
          mu,
          ang: mu ? [coords.indexOf(angleOf.get(p2.id))] : [],
          alpha: mu ? 0 : alpha,
          most,
          eddy: (((2 * Math.PI) / 15) * R ** 5) / a2.re,
          inside,
          paired: false,
          deps: [],
        });
        made++;
      }
      if (!made || !magnetic.some((b) => b.mu)) magnetic.length = 0;
      for (const b of magnetic) {
        const names2 = /* @__PURE__ */ new Set();
        for (const e of pos.get(b.id))
          for (const t of e.terms)
            for (const s of [...Object.keys(t.m), ...Object.keys(t.f)])
              names2.add(s);
        b.deps = coords
          .map((c, k) => (goesWith(names2, c) ? k : -1))
          .filter((k) => k >= 0);
      }
      if (magnetic.length)
        Vpieces.push({
          part: magnetic.find((b) => !b.paired).id,
          latex: "U_{B}",
        });
    }
    const charges = parts.filter(
      (p2) => p2.type === "charge" && p2.parent && pos.get(p2.parent)
    );
    const depsOf = (exprs) => {
      const names2 = /* @__PURE__ */ new Set();
      for (const e of exprs)
        for (const t of e.terms)
          for (const s2 of [...Object.keys(t.m), ...Object.keys(t.f)])
            names2.add(s2);
      return coords
        .map((c, i) => (goesWith(names2, c) ? i : -1))
        .filter((i) => i >= 0);
    };
    for (const c of charges) P2(c, "q");
    for (let i = 0; i < charges.length; i++)
      for (let j = i + 1; j < charges.length; j++) {
        const a2 = charges[i];
        const b = charges[j];
        const deps = depsOf([...pos.get(a2.parent), ...pos.get(b.parent)]);
        if (!deps.length) continue;
        const na = number2.get(a2.id);
        const nb = number2.get(b.id);
        opaque.push({
          part: a2.id,
          kind: "coulomb",
          a: a2.parent,
          b: b.parent,
          angA: [],
          angB: [],
          mu: [a2.props.q, b.props.q],
          deps,
          latex: `U_{E${na}${nb}}=\\frac{1}{4\\pi\\varepsilon_{0}}\\frac{q_{${na}}q_{${nb}}}{\\left|\\vec{r}_{${nb}}-\\vec{r}_{${na}}\\right|}`,
        });
        Vpieces.push({ part: a2.id, latex: `U_{E${na}${nb}}` });
      }
    const edges = [];
    for (const f of parts)
      if (f.type === "efield" || f.type === "bfield")
        for (const c of charges) {
          const r = pos.get(c.parent);
          const deps = depsOf([...r]);
          const { x0, x1, y0, y1, Ex = 0, Ey = 0, Bz = 0 } = f.props;
          if (deps.length && (Ex || Ey || Bz))
            edges.push({
              r: [r[0], r[1]],
              deps,
              q: c.props.q,
              E: f.type === "efield" ? [Ex, Ey] : [0, 0],
              B: f.type === "bfield" ? Bz : 0,
              box: [x0, x1, y0, y1],
            });
        }
    for (const f of parts.filter((p2) => p2.type === "efield"))
      for (const c of charges) {
        const r = pos.get(c.parent);
        const nc = number2.get(c.id);
        const nf = number2.get(f.id);
        const terms = [];
        if (f.props.Ex) terms.push(mul2(P2(f, "Ex"), r[0]));
        if (f.props.Ey) terms.push(mul2(P2(f, "Ey"), r[1]));
        if (!terms.length) continue;
        V.push(neg2(mul2(sym(`q_{${nc}}`), add2(...terms))));
        Vpieces.push({
          part: f.id,
          latex: `-q_{${nc}}\\,\\vec{E}_{${nf}}\\cdot\\vec{r}_{${nc}}`,
        });
      }
    for (const f of parts.filter((p2) => p2.type === "bfield"))
      for (const c of charges) {
        if (!f.props.Bz) continue;
        const r = pos.get(c.parent);
        const nc = number2.get(c.id);
        const nf = number2.get(f.id);
        extra.push(
          mul2(
            num(half),
            sym(`q_{${nc}}`),
            P2(f, "Bz"),
            sub2(mul2(r[0], vel(r[1])), mul2(r[1], vel(r[0])))
          )
        );
        Lextra.push({
          part: f.id,
          latex: `\\frac{1}{2}q_{${nc}}B_{${nf}}\\left(x_{${nc}}\\dot{y}_{${nc}}-y_{${nc}}\\dot{x}_{${nc}}\\right)`,
        });
      }
    for (const r of parts.filter(
      (p2) => (p2.type === "rope" || p2.type === "spring") && p2.path?.length
    )) {
      const spring = r.type === "spring";
      const kR = number2.get(r.id);
      const stops = r.path;
      const nodes = [];
      let ok = true;
      stops.forEach((st, i) => {
        const host = parts.find((p2) => p2.id === st.id);
        const at2 = pos.get(st.id);
        if (!host || !at2) return void (ok = false);
        const R = host.props.R ?? 0;
        const phi = coords.findIndex(
          (c) => c.part === st.id && c.slot === "phi"
        );
        const last = i === stops.length - 1;
        if (st.rim !== void 0 && R && (i === 0 || !last || !st.s)) {
          const cg = Math.cos(st.rim);
          const sg = Math.sin(st.rim);
          const c = phi >= 0 ? cos(coords[phi].q) : num(1);
          const s2 = phi >= 0 ? sin(coords[phi].q) : num(0);
          nodes.push({
            x: add2(
              at2[0],
              mul2(num(R), sub2(mul2(num(cg), c), mul2(num(sg), s2)))
            ),
            y: add2(
              at2[1],
              mul2(num(R), add2(mul2(num(sg), c), mul2(num(cg), s2)))
            ),
            rho: 0,
            angle: -1,
            gamma0: 0,
            end: false,
          });
          return;
        }
        const radius2 = host.type === "idler" ? host.props.r : R;
        const turn = i === 0 || (last && st.rim === void 0) ? 0 : (st.s ?? 1);
        const point =
          st.ox || st.oy
            ? attach(st.id, num(st.ox ?? 0), num(st.oy ?? 0))
            : at2;
        nodes.push({
          x: point[0],
          y: point[1],
          rho: turn * radius2,
          angle: last && st.rim !== void 0 ? phi : -1,
          gamma0: st.rim ?? 0,
          end: last && st.rim !== void 0,
          ...(st.wrap !== void 0 && { turn: st.wrap, wrap: st.wrap }),
        });
      });
      if (!ok || nodes.length < 2) continue;
      const deps = [
        .../* @__PURE__ */ new Set([
          ...depsOf(nodes.flatMap((nd) => [nd.x, nd.y])),
          ...nodes.map((nd) => nd.angle).filter((a2) => a2 >= 0),
        ]),
      ].sort((a2, b) => a2 - b);
      if (!deps.length) continue;
      opaque.push({
        part: r.id,
        kind: "rope",
        a: stops[0].id,
        b: stops[stops.length - 1].id,
        angA: [],
        angB: [],
        mu: [0, 0],
        deps,
        latex: spring
          ? `U_{S${kR}}=\\frac{1}{2}k_{${kR}}\\left(\\ell_{${kR}}\\left(\\vec{q}\\right)-s_{${kR}}\\right)^{2}`
          : `U_{S${kR}}=\\frac{1}{2}\\frac{EA_{${kR}}}{L_{${kR}}}\\left\\langle \\ell_{${kR}}\\left(\\vec{q}\\right)-L_{${kR}}\\right\\rangle_{+}^{2}`,
        rope: spring
          ? { nodes, EA: 0, c: r.props.c, L0: r.props.s, k: r.props.k }
          : { nodes, EA: r.props.EA, c: r.props.c, L0: r.props.L0 },
      });
      Vpieces.push({ part: r.id, latex: `U_{S${kR}}` });
      if (r.props.c)
        Dpieces.push({
          part: r.id,
          latex: `\\frac{1}{2}c_{S${kR}}\\dot{\\ell}_{${kR}}^{2}`,
        });
    }
    {
      const touch = (
        part,
        d2,
        R,
        n2,
        m2,
        mu,
        e,
        { spin = [], light = 0, ...more } = {}
      ) => {
        const deps = depsOf(more.long ? [...d2, more.long] : d2);
        if (!env.collide || !deps.length || !(m2 > 0)) return;
        const spec = {
          part,
          dx: d2[0],
          dy: d2[1],
          R,
          n: n2,
          m: m2,
          mu,
          e,
          deps,
          ...more,
        };
        if (spec.long)
          spec.ends = deps.flatMap((j, i) => {
            const c = dq(spec.long, coords[j]).terms[0]?.c;
            return c ? [[i, c[0] / c[1]]] : [];
          });
        const one = parts.find((p2) => p2.id === part)?.mat;
        const two = parts.find((p2) => p2.id === spec.other)?.mat;
        if (one && two && !spec.long) {
          const r = size.get(part) ?? 0;
          const r2 = size.get(spec.other) ?? 0;
          const law = meeting(
            one,
            two,
            m2,
            r && r2 ? (r * r2) / (r + r2) : r || r2
          );
          spec.mu = law.mu;
          spec.law = law.e;
          const A2 = need(one);
          const B = need(two);
          const pullOn = (a2, b, ra, rb) => {
            const mu2 = moment(a2, ra);
            const F3 = (2e-7 * mu2) / R ** 3;
            const { alpha, most } = pull(b, rb);
            return (
              ((3 * F3) / R) *
              (moment(b, rb) || Math.min(most, Math.abs(alpha) * F3))
            );
          };
          const F2 = Math.max(pullOn(A2, B, r, r2), pullOn(B, A2, r2, r));
          const hard = Math.sqrt((250 * F2) / (R * m2));
          if (r && r2 && hard > 600) spec.hard = Math.min(4e3, hard);
        }
        const rolls = [...spin];
        let give = 1 / m2 + light;
        for (const id of [part, spec.other]) {
          const b = parts.find((p2) => p2.id === id);
          const j = coords.findIndex((c) => c.part === id && c.slot === "turn");
          if (j < 0 || (b?.type !== "ball" && b?.type !== "pulley")) continue;
          rolls.push([j, b.props.R]);
          give +=
            (b.type === "ball" ? 5 / 2 : 2) /
            (b.type === "ball" ? b.props.m : b.props.Mp);
        }
        const train = trainOf(trains, spec.other ?? "");
        if (train && !train.locked) {
          const [lead] = train.gears;
          rolls.push([
            coords.findIndex((c) => c.part === lead.id && c.slot === "psi"),
            train.way.get(spec.other) * lead.props.r,
          ]);
          give += 2 / train.gears.reduce((s, x) => s + x.props.m, 0);
        }
        if (spec.box || spec.long)
          for (const j of spec.way?.turn ?? []) rolls.push([j, -R]);
        if (rolls.length) {
          spec.rolls = rolls;
          spec.along = 1 / give;
        }
        contacts.push(spec);
      };
      const size = /* @__PURE__ */ new Map();
      const less = (a2, b) => [sub2(a2[0], b[0]), sub2(a2[1], b[1])];
      const at2 = (x, y) => [num(x), num(y)];
      const loose = [];
      for (const b of parts) {
        if (
          (b.type === "rod" || b.type === "elastic" || b.type === "ball") &&
          b.props.m > 0
        ) {
          loose.push({ id: b.id, r: bobSize(b), m: b.props.m });
          size.set(b.id, bobSize(b));
        }
        if (b.type === "pulley")
          for (const [s, m2] of [
            ["a", b.props.m1],
            ["b", b.props.m2],
          ])
            loose.push({ id: `${b.id}:${s}`, r: blockSize(m2) / 2, m: m2 });
      }
      const grounds = parts.filter((p2) => p2.type === "ground");
      const curves = new Map(
        grounds.flatMap((f) =>
          f.line
            ? [[f.id, curveOf(f.line, !!f.props.before, !!f.props.after)]]
            : []
        )
      );
      const onGround = (f, id, r, R, m2, more = {}) => {
        const { mu = 0.5, e = 0.2 } = f.props;
        const curve = curves.get(f.id);
        const all = { ...more, other: f.id };
        if (!curve)
          touch(id, less(r, at2(0, f.props.y)), R, [0, 1], m2, mu, e, all);
        else
          stretches(curve, R).forEach((run2, i) =>
            touch(id, r, R, null, m2, mu, e, {
              ...all,
              run: run2,
              tag: `${more.tag ?? ""}/${i}`,
            })
          );
      };
      for (const f of grounds)
        for (const b of loose) {
          const r = pos.get(b.id);
          const ideal = parts.some(
            (p2) =>
              p2.type === "pulley" && !p2.loose && b.id.startsWith(`${p2.id}:`)
          );
          if (r && !ideal) onGround(f, b.id, r, b.r, b.m);
        }
      for (const pu of parts.filter((p2) => p2.type === "pulley"))
        for (const b of loose) {
          let up = parts.find((p2) => p2.id === b.id);
          while (up && (up.type === "rod" || up.type === "elastic")) {
            if (up.parent?.startsWith(`${pu.id}:`)) {
              touch(
                b.id,
                less(pos.get(b.id), pos.get(pu.id)),
                pu.props.R + b.r,
                null,
                b.m,
                0.3,
                0.3
              );
              break;
            }
            const next = up.parent;
            up = parts.find((p2) => p2.id === next);
          }
        }
      const under = (id, top) => {
        let p2 = parts.find((x) => x.id === id);
        while (p2) {
          const up = p2.parent;
          if (up === top) return true;
          p2 = parts.find((x) => x.id === up);
        }
        return false;
      };
      const bobs = loose.filter((b) => pos.has(b.id) && !b.id.includes(":"));
      bobs.forEach((a2, i) => {
        for (const b of bobs.slice(i + 1))
          if (!under(a2.id, b.id) && !under(b.id, a2.id))
            touch(
              a2.id,
              less(pos.get(b.id), pos.get(a2.id)),
              a2.r + b.r,
              null,
              (a2.m * b.m) / (a2.m + b.m),
              0.1,
              0.95,
              // steel on steel
              { other: b.id, way: { sign: -1, on: b.id } }
            );
      });
      for (const o of parts) {
        let from, long;
        let turn = [];
        let quarter = 0;
        let c;
        let s;
        const wide3 = o.type === "rod" ? 0.02 : o.props.c ? 0.19 : 0.1;
        if (o.type === "rod" || o.type === "elastic") {
          const th = angleOf.get(o.id);
          const stretch = coords.find((x) => x.part === o.id && x.slot === "r");
          from = mountOf(o);
          long = stretch ? sym(stretch.q) : P2(o, "l");
          turn = [coords.indexOf(th)];
          [c, s] = [cos(th.q), sin(th.q)];
        } else if (o.type === "spring") {
          const A2 = parts.find((p2) => p2.id === o.parent);
          const B = parts.find((p2) => p2.id === o.other);
          const a2 = A2 && pos.get(A2.id);
          if (!a2 || A2.type !== "cart" || (o.other && !B)) continue;
          const half2 = (p2) => num(p2.props.w / 2);
          const right = B || o.props.side === 1;
          const x0 = right ? add2(a2[0], half2(A2)) : num(o.props.d);
          const x1 = B
            ? sub2(pos.get(B.id)[0], half2(B))
            : right
              ? num(o.props.d)
              : sub2(a2[0], half2(A2));
          from = [x0, a2[1]];
          long = sub2(x1, x0);
          quarter = 1;
          [c, s] = [num(0), num(1)];
        } else continue;
        for (const b of bobs) {
          if (b.id === o.id || under(b.id, o.id) || under(o.id, b.id)) continue;
          const [dx, dy] = less(pos.get(b.id), from);
          const mo = o.props.m || o.props.mr;
          const m2 = mo > 0 ? (b.m * mo) / (b.m + mo) : b.m;
          const grip = o.type === "rod" ? 0.3 : 0;
          const more = { other: o.id };
          touch(
            b.id,
            [add2(mul2(dx, c), mul2(dy, s)), sub2(mul2(dy, c), mul2(dx, s))],
            b.r + wide3,
            null,
            m2,
            grip,
            0.5,
            {
              ...more,
              long,
              open: o.type === "spring",
              way: { turn, quarter, ...(o.type !== "spring" && { on: o.id }) },
            }
          );
          if (o.type !== "spring" && !bobs.some((x) => x.id === o.parent))
            touch(b.id, [dx, dy], b.r + wide3, null, b.m, grip, 0.5, more);
        }
      }
      for (const b of bobs) {
        if (parts.find((p2) => p2.id === b.id)?.type !== "ball") continue;
        const here = pos.get(b.id);
        for (const o of parts) {
          const f = frames.get(o.id);
          if ((o.type === "idler" || o.type === "gear") && pos.has(o.id))
            touch(
              b.id,
              less(here, pos.get(o.id)),
              o.props.r + b.r,
              null,
              b.m,
              0.3,
              0.3,
              { other: o.id, way: { on: o.id } }
            );
          if (o.type === "pulley") {
            touch(
              b.id,
              less(here, pos.get(o.id)),
              o.props.R + b.r,
              null,
              b.m,
              0.3,
              0.3,
              { other: o.id }
            );
            for (const [s2, m3] of [
              ["a", o.props.m1],
              ["b", o.props.m2],
            ]) {
              const h = blockSize(m3) / 2;
              touch(
                b.id,
                less(here, pos.get(`${o.id}:${s2}`)),
                b.r,
                null,
                (b.m * m3) / (b.m + m3),
                0.3,
                0.4,
                {
                  other: `${o.id}:${s2}`,
                  box: [h, h],
                  way: { on: `${o.id}:${s2}` },
                }
              );
            }
          }
          if (!f || (o.type !== "cart" && o.type !== "slider")) continue;
          const M3 = o.type === "cart" ? o.props.M : o.props.m;
          const m2 = o.props.fixed ? b.m : (b.m * M3) / (b.m + M3);
          const [dx, dy] = less(here, f.r);
          const c = f.angle.length ? trigSum("c", f.angle) : num(1);
          const s = f.angle.length ? trigSum("s", f.angle) : num(0);
          const own = [
            add2(mul2(dx, c), mul2(dy, s)),
            sub2(mul2(dy, c), mul2(dx, s)),
          ];
          let hw, hh;
          if (o.type === "cart") {
            hw = o.props.w / 2;
            hh = o.props.h / 2 + o.props.rw / 2;
            own[1] = add2(own[1], num(o.props.rw / 2));
          } else {
            hw = o.props.bw ?? 0.22 + 0.08 * Math.sqrt(o.props.m);
            hh = o.props.bh ?? hw * 0.75;
          }
          touch(b.id, own, b.r, null, m2, 0.4, 0.4, {
            other: o.id,
            box: [hw, hh],
            way: { turn: f.angle.map((x) => coords.indexOf(x)), on: o.id },
          });
          if (o.type === "cart" && o.props.Rb > 0)
            touch(
              b.id,
              less(here, at2(o.props.cx, o.props.cy)),
              o.props.Rb - b.r,
              null,
              b.m,
              0.3,
              0.4,
              { inside: true }
            );
        }
      }
      const boxes = parts.flatMap((p2) => {
        const f = frames.get(p2.id);
        if (
          !f ||
          p2.props.fixed ||
          (p2.type !== "cart" && p2.type !== "slider")
        )
          return [];
        const cart = p2.type === "cart";
        const [hw, hh] = cart ? [p2.props.w / 2, p2.props.h / 2] : halfSize(p2);
        const free = cart ? !!p2.props.free : p2.parent === void 0;
        const mw = cart && free ? p2.props.mw : 0;
        const m2 = cart ? p2.props.M : p2.props.m;
        return [{ p: p2, f, hw, hh, free, m: m2 + 2 * mw, mw }];
      });
      const indexed = (f) => f.angle.map((x) => coords.indexOf(x));
      const seen = (f, r) => {
        const [dx, dy] = less(r, f.r);
        if (!f.angle.length) return [dx, dy];
        const [c, s] = [trigSum("c", f.angle), trigSum("s", f.angle)];
        return [add2(mul2(dx, c), mul2(dy, s)), sub2(mul2(dy, c), mul2(dx, s))];
      };
      const probes = (o) => {
        const e = Math.min(0.02, 0.2 * o.hh);
        const spin = indexed(o.f).map((j) => [j, e]);
        const corner = [
          [-1, -1],
          [1, -1],
          [1, 1],
          [-1, 1],
        ].map(([x, y], i) => ({
          r: attach(o.p.id, num(x * (o.hw - e)), num(y * (o.hh - e))),
          R: e,
          // ¼ of a box of m(w² + h²)/12
          m: o.free ? o.m / 4 : o.m,
          more: { spin, tag: `c${i}`, flat: !o.mw },
        }));
        const { rw } = o.p.props;
        const I2 = (o.m * (4 * o.hw ** 2 + 4 * o.hh ** 2)) / 12;
        const arm = (0.64 * o.hw) ** 2 + (o.hh + rw) ** 2;
        const wheels = hubs
          .filter((h) => h.part === o.p.id)
          .map((h, i) => ({
            r: h.at,
            R: rw,
            m: 1 / (1 / o.m + arm / I2),
            more: {
              spin: [[h.i, rw]],
              light: 2 / o.mw,
              tag: `w${i}`,
              flat: false,
            },
          }));
        return [...corner, ...wheels];
      };
      const both = (a2, b) => (a2 * b) / (a2 + b);
      const meets = (o, id, r, R, m2, more = {}, [mu, e] = [0.4, 0.3]) =>
        touch(id, seen(o.f, r), R, null, m2, mu, e, {
          ...more,
          other: o.p.id,
          box: [o.hw, o.hh],
          solid: true,
          way: { turn: indexed(o.f), on: o.p.id },
        });
      for (const o of boxes.filter((b) => b.free)) {
        const { id } = o.p;
        const mine = probes(o);
        for (const f of grounds) {
          for (const x of mine) onGround(f, id, x.r, x.R, x.m, x.more);
          const { mu = 0.5, e = 0.2 } = f.props;
          const bump = (r, R, more) =>
            meets(o, f.id, at2(...r), R, o.m / 2, { flat: !o.mw, ...more }, [
              mu,
              e,
            ]);
          const curve = curves.get(f.id) ?? [];
          const turn = add2(...o.f.angle.map((x) => sym(x.q)));
          const joint = { g: 0, at: -9, sunk: 0 };
          const bent = (s) =>
            s?.r && (o.hw + o.hh) ** 2 / (2 * s.r) > 5e-4
              ? Math.sign(s.turn)
              : 0;
          curve.forEach((s, i) => {
            if (!i || s.corner) bump(s.a, 2e-3, { tag: `p${i}` });
            if (i === curve.length - 1) bump(s.b, 2e-3, { tag: "end" });
            const way = bent(s);
            const next = curve[i + 1];
            if (way)
              bump(s.c, s.r, {
                tag: `r${i}`,
                sector: {
                  turn,
                  from: s.from,
                  sweep: s.turn,
                  open: [
                    !!s.corner || bent(curve[i - 1]) !== way,
                    !!next?.corner || bent(next) !== way,
                  ],
                },
                joint,
              });
          });
        }
        for (const a2 of boxes) {
          if (a2 === o || under(a2.p.id, id) || under(id, a2.p.id)) continue;
          for (const x of mine)
            meets(
              a2,
              id,
              x.r,
              x.R,
              both(x.m, a2.free ? a2.m / 2 : a2.m),
              x.more
            );
          if (!a2.free)
            for (const x of probes(a2))
              meets(o, a2.p.id, x.r, x.R, both(o.m / 2, x.m), x.more);
        }
        for (const b of bobs)
          if (
            parts.find((p2) => p2.id === b.id)?.type !== "ball" &&
            !under(b.id, id)
          )
            meets(o, b.id, pos.get(b.id), b.r, both(b.m, o.m / 2));
        const round2 = (w, R, m2, more = {}) => {
          const r = pos.get(w);
          if (!r || under(w.split(":")[0], id)) return;
          meets(o, w, r, R, m2, more);
          for (const x of mine)
            if (x.more.tag.startsWith("w"))
              touch(
                id,
                less(x.r, r),
                x.R + R,
                null,
                both(x.m, 2 * m2),
                0.4,
                0.3,
                {
                  ...x.more,
                  other: w,
                }
              );
        };
        for (const w of parts)
          if (w.type === "gear") {
            const train = trainOf(trains, w.id);
            const [lead] = train.gears;
            const i = coords.findIndex(
              (c) => c.part === lead.id && c.slot === "psi"
            );
            round2(
              w.id,
              w.props.r,
              o.m / 2,
              i < 0
                ? {}
                : {
                    spin: [[i, train.way.get(w.id) * lead.props.r]],
                    light: 2 / train.gears.reduce((s, x) => s + x.props.m, 0),
                  }
            );
          } else if (w.type === "idler") round2(w.id, w.props.r, o.m / 2);
          else if (w.type === "pulley") {
            round2(w.id, w.props.R, o.m / 2);
            for (const [s, m2] of [
              ["a", w.props.m1],
              ["b", w.props.m2],
            ])
              round2(`${w.id}:${s}`, blockSize(m2) / 2, both(m2, o.m / 2));
          }
      }
      for (const b of bobs) {
        const wet = parts.find((p2) => p2.id === b.id)?.tank;
        const tank = parts.find((t) => t.id === wet && t.type === "slider");
        const f = tank && frames.get(tank.id);
        if (!tank || !f) continue;
        const [dx, dy] = less(pos.get(b.id), f.r);
        const c = f.angle.length ? trigSum("c", f.angle) : num(1);
        const s = f.angle.length ? trigSum("s", f.angle) : num(0);
        const own = [
          add2(mul2(dx, c), mul2(dy, s)),
          sub2(mul2(dy, c), mul2(dx, s)),
        ];
        const { bw, bh } = tank.props;
        for (const [n2, R] of [
          [[1, 0], -bw + 0.1 + b.r],
          [[-1, 0], -bw + 0.1 + b.r],
          [[0, 1], -bh + 0.1 + b.r],
        ])
          touch(b.id, own, R, n2, b.m, 0.2, 0.3, {
            way: { turn: f.angle.map((x) => coords.indexOf(x)), on: tank.id },
          });
      }
      const riders = parts.filter(
        (p2) =>
          p2.type === "slider" &&
          p2.parent !== void 0 &&
          !p2.props.dir &&
          coords.some((c) => c.part === p2.id)
      );
      const wide2 = (p2) => p2.props.bw ?? 0.22 + 0.08 * Math.sqrt(p2.props.m);
      const run = (p2) =>
        add2(
          sym(coords.find((c) => c.part === p2.id && c.slot === "u").q),
          num(p2.props.ox ?? 0)
        );
      const tilt = (p2) =>
        (frames.get(p2.id)?.angle ?? []).map((c) => coords.indexOf(c));
      const tall = (p2) => p2.props.bh ?? wide2(p2) * 0.75;
      const level = (a2, b) =>
        Math.abs((a2.props.oy ?? 0) - (b.props.oy ?? 0)) < tall(a2) + tall(b);
      for (const a2 of riders)
        for (const b of riders)
          if (a2 !== b && a2.parent === b.parent && level(a2, b))
            touch(
              a2.id,
              [sub2(run(b), run(a2)), num(0)],
              wide2(a2) + wide2(b),
              [1, 0],
              (a2.props.m * b.props.m) / (a2.props.m + b.props.m),
              0,
              0.5,
              { way: { sign: -1, turn: tilt(a2), on: b.id } }
            );
      const flat = parts.filter(
        (p2) =>
          p2.type === "cart" &&
          !(p2.props.Rb || p2.props.fixed || p2.props.free) &&
          pos.has(p2.id)
      );
      for (const a2 of flat)
        for (const b of flat)
          if (
            a2 !== b &&
            Math.abs(a2.props.y - b.props.y) < (a2.props.h + b.props.h) / 2
          ) {
            touch(
              a2.id,
              less(pos.get(b.id), pos.get(a2.id)),
              (a2.props.w + b.props.w) / 2,
              [1, 0],
              (a2.props.M * b.props.M) / (a2.props.M + b.props.M),
              0,
              0.6,
              { way: { sign: -1, on: b.id } }
            );
          }
      for (const s of parts)
        if (s.type === "spring" && !s.other) {
          const c = flat.find((p2) => p2.id === s.parent);
          if (!c) continue;
          const right = s.props.side === 1;
          touch(
            c.id,
            less(pos.get(c.id), at2(s.props.d, 0)),
            c.props.w / 2,
            [right ? -1 : 1, 0],
            c.props.M,
            0,
            0.6
          );
        }
      const against = (m2, id) => {
        const o = parts.find((p2) => p2.id === id?.split(":")[0]);
        if (!o || o.props.fixed) return m2;
        const M3 =
          o.type === "cart"
            ? o.props.M
            : o.type === "pulley"
              ? id.endsWith(":b")
                ? o.props.m2
                : o.props.m1
              : o.props.m || (o.props.mr ?? 0) / 3;
        return M3 > 0 ? (m2 * M3) / (m2 + M3) : m2;
      };
      for (const s of parts) {
        if (s.type !== "slider" || s.props.dir === 2 || !pos.has(s.id))
          continue;
        const size2 = 0.22 + 0.08 * Math.sqrt(s.props.m);
        const bw = s.props.bw ?? size2;
        const bh = s.props.bh ?? size2 * 0.75;
        const host = parts.find((p2) => p2.id === s.parent);
        const uc = coords.find((c) => c.part === s.id && c.slot === "u");
        if (!host || !uc) continue;
        const own = add2(
          sym(uc.q),
          num(s.props.dir === 1 ? (s.props.oy ?? 0) : (s.props.ox ?? 0))
        );
        const stop = (n2, limit) =>
          touch(
            s.id,
            [mul2(num(n2), own), num(0)],
            n2 * limit,
            [1, 0],
            against(s.props.m, host.id),
            0,
            0.4,
            {
              way: {
                sign: n2,
                turn: tilt(s),
                quarter: s.props.dir === 1 ? 1 : 0,
                on: host.id,
              },
            }
          );
        if (host.type === "slider") {
          if (s.props.dir) continue;
          const ch = parts.find((p2) => p2.id === host.parent);
          const uh = coords.find((c) => c.part === host.id && c.slot === "u");
          if (ch?.props.fixed && ch.props.channel && uh && !host.props.dir) {
            const both2 = add2(own, sym(uh.q), num(host.props.ox ?? 0));
            const room2 = ch.props.w / 2 - bw;
            for (const n2 of [1, -1])
              touch(
                s.id,
                [mul2(num(n2), both2), num(0)],
                -room2,
                [1, 0],
                s.props.m,
                0,
                0.4,
                { way: { sign: n2, turn: tilt(s), on: ch.id } }
              );
          }
          const hw = host.props.bw ?? 0.22 + 0.08 * Math.sqrt(host.props.m);
          const side = (s.props.ox ?? 0) > 0 ? 1 : -1;
          if (Math.abs(s.props.ox ?? 0) > hw) stop(side, side * (hw + bw));
          continue;
        }
        if (host.type !== "cart") continue;
        const along = s.props.dir === 1;
        const room =
          (along ? host.props.h : host.props.w) / 2 - (along ? bh : bw);
        if (room > 0.01 && (host.props.fixed ? host.props.channel : true)) {
          stop(1, -room);
          stop(-1, room);
        }
      }
      for (const e of parts)
        if (e.type === "elastic" && e.props.l0 > 0) {
          const rc = coords.find((c) => c.part === e.id && c.slot === "r");
          if (rc)
            touch(
              e.id,
              [sym(rc.q), num(0)],
              // a bob on a spring under another bob meets that bob first
              Math.max(
                0.15 * e.props.l0,
                ...bobs
                  .filter((b) => b.id === e.parent)
                  .map((b) => b.r + bobSize(e))
              ),
              [1, 0],
              against(e.props.m, e.parent),
              0,
              0.4,
              {
                way: {
                  turn: [coords.indexOf(angleOf.get(e.id))],
                  quarter: -1,
                  on: e.parent,
                },
              }
            );
        }
      for (const rp of parts.filter(
        (p2) => p2.type === "rope" && p2.path?.length
      )) {
        const st = rp.path;
        const wheels = parts.filter(
          (p2) => p2.type === "idler" && st.some((x) => x.id === p2.id)
        );
        for (const [end, wheel] of [st[0], st[st.length - 1]].flatMap((end2) =>
          wheels.map((wheel2) => [end2, wheel2])
        )) {
          const host = parts.find((p2) => p2.id === end?.id);
          if (!host || end.rim !== void 0 || host.type === "ball") continue;
          if (host === wheel) continue;
          const r =
            end.ox || end.oy
              ? attach(end.id, num(end.ox ?? 0), num(end.oy ?? 0))
              : pos.get(end.id);
          if (r && pos.get(wheel.id))
            touch(
              rp.id,
              less(r, pos.get(wheel.id)),
              wheel.props.r + 0.02,
              null,
              host.props.m ?? host.props.M ?? 1,
              0.3,
              0.2,
              { way: { id: end.id, on: wheel.id } }
            );
        }
      }
    }
    {
      const at2 = (id, slot) =>
        coords.findIndex((c) => c.part === id && c.slot === slot);
      for (const p2 of parts) {
        const kp = number2.get(p2.id);
        const add1 = (i, spec, latex2) => {
          if (i < 0) return;
          if (!spec.torque) {
            const l = build(parts, g, env, number2, p2.id);
            spec.load = { row: l.row(coords), rest: l.rest };
          }
          dry.push({
            part: p2.id,
            i,
            minus: [],
            reach: 1,
            both: false,
            ...spec,
          });
          Dpieces.push({ part: p2.id, latex: latex2 });
        };
        if (
          p2.type === "cart" &&
          p2.props.crr > 0 &&
          !(p2.props.fixed || p2.props.free)
        ) {
          const c = { mus: p2.props.crr, muk: p2.props.crr };
          if (p2.props.Rb > 0)
            add1(
              at2(p2.id, "phi"),
              { ...c, reach: p2.props.Rb - p2.props.rw },
              `C_{r${kp}}N_{${kp}}\\left|v_{${kp}}\\right|`
            );
          else
            add1(
              at2(p2.id, "x"),
              c,
              `C_{r${kp}}N_{${kp}}\\left|\\dot{x}_{${kp}}\\right|`
            );
        }
        if (
          p2.type === "slider" &&
          p2.parent !== void 0 &&
          p2.props.dir !== 2 &&
          (p2.props.mus > 0 || p2.props.muk > 0)
        )
          add1(
            at2(p2.id, "u"),
            {
              muk: p2.props.muk ?? 0,
              mus: Math.max(p2.props.mus ?? 0, p2.props.muk ?? 0),
              both: true,
            },
            `\\mu_{k${kp}}\\left|N_{${kp}}\\right|\\left|\\dot{u}_{${kp}}\\right|`
          );
        if (p2.props.Tc > 0) {
          const pulley = p2.type === "pulley";
          const own = pulley ? [] : holds(p2);
          const i = at2(p2.id, pulley ? (p2.loose ? "turn" : "s") : "th");
          if (i < 0) continue;
          add1(
            i,
            // a dry bearing needs about a quarter more to start than to turn
            {
              torque: p2.props.Tc,
              mus: 1.25,
              muk: 1,
              reach: pulley && !p2.loose ? 1 / p2.props.R : 1,
              ...(own.some((c) => "ratio" in c)
                ? {
                    minus: own.flatMap((c) =>
                      c.lead ? [coords.indexOf(c.lead)] : []
                    ),
                    share: own[0].gain,
                  }
                : { minus: own.map((c) => coords.indexOf(c)) }),
            },
            `T_{c${kp}}\\left|${[coords[i], ...own].map((c) => c.w).join("-")}\\right|`
          );
        }
      }
      if (env.air > 0) {
        const blow = (id, cd, area, r) => {
          const e = pos.get(id);
          if (!e) return;
          const deps = depsOf(e);
          if (deps.length)
            air.push({
              part: id,
              dx: e[0],
              dy: e[1],
              deps,
              quad: 0.5 * env.air * cd * area,
              // air's viscosity, 1.81×10⁻⁵ Pa·s, scaled with its density
              lin: 6 * Math.PI * (env.eta ?? 181e-7 * (env.air / 1.204)) * r,
              wind: env.wind,
            });
        };
        for (const p2 of parts) {
          if (
            (p2.type === "rod" ||
              p2.type === "elastic" ||
              p2.type === "ball") &&
            p2.props.m > 0 &&
            !p2.tank
          ) {
            const r = bobSize(p2);
            blow(p2.id, 0.47, Math.PI * r * r, r);
          }
          if (p2.type === "pulley")
            for (const [s, m2] of [
              ["a", p2.props.m1],
              ["b", p2.props.m2],
            ])
              blow(`${p2.id}:${s}`, 1.05, blockSize(m2) ** 2, 0);
          if (p2.type === "cart" && !p2.props.fixed)
            blow(p2.id, 1.05, p2.props.h ** 2, 0);
          if (p2.type === "slider" && p2.parent === void 0)
            blow(p2.id, 1.05, 4 * halfSize(p2)[1] ** 2, 0);
        }
        if (air.length)
          Dpieces.push({
            part: "",
            latex: `\\frac{1}{6}\\rho_{a}\\sum_{i}C_{d,i}A_{i}\\left|\\vec{v}_{i}-\\vec{v}_{w}\\right|^{3}`,
          });
      }
    }
    const Te = dropConstants(add2(...T), coords);
    const Ve = dropConstants(add2(...V), coords);
    const De = add2(...Dp);
    const Le = add2(Te, neg2(Ve), ...extra);
    const force = coords.map((c) => forces.get(c.q)?.e ?? num(0));
    const forceLatex = coords.map((c) => {
      const f = forces.get(c.q);
      return f ? f.latex || latex(f.e, printer) : "0";
    });
    const p = coords.map((c) => d(Le, c.w));
    const EL = coords.map((c, i) =>
      add2(dt(p[i], coords), neg2(dq(Le, c)), d(De, c.w))
    );
    const opaqueLatex = coords.map((c, i) =>
      opaque
        .filter((o) => o.deps.includes(i))
        .map((o) =>
          o.kind === "rope"
            ? `\\frac{\\partial U_{S${number2.get(o.part)}}}{\\partial ${c.q}}`
            : o.kind === "coulomb"
              ? `\\frac{\\partial U_{E}}{\\partial ${c.q}}`
              : `\\frac{\\partial U_{B${number2.get(o.part)}}}{\\partial ${c.q}}`
        )
    );
    const zs = new Set(coords.map((c) => c.z));
    const M2 = EL.map((e) => coords.map((c) => d(e, c.z)));
    const rest = EL.map((e, i) => sub2(withoutSymbols(e, zs), force[i]));
    const H = sub2(add2(...coords.map((c, i) => mul2(sym(c.w), p[i]))), Le);
    const Hmatches = sub2(H, add2(Te, Ve)).isZero();
    const cyclic = coords
      .map((c, i) =>
        dq(Le, c).isZero() &&
        d(De, c.w).isZero() &&
        force[i].isZero() &&
        !opaqueLatex[i].length
          ? i
          : -1
      )
      .filter((i) => i >= 0);
    const frameAngle = /* @__PURE__ */ new Map();
    for (const [id, f] of frames)
      frameAngle.set(
        id,
        f.angle.map((c) => coords.indexOf(c)).filter((i) => i >= 0)
      );
    return {
      coords,
      params,
      number: number2,
      T: Te,
      V: Ve,
      shares: shares.map((s) => ({ ...s, V: dropConstants(s.V, coords) })),
      Vgrav: dropConstants(add2(...Vg), coords),
      D: De,
      L: Le,
      Vpieces,
      Dpieces,
      Lextra,
      Tnotes,
      force,
      forceLatex,
      p,
      EL,
      opaqueLatex,
      opaque,
      edges,
      M: M2,
      rest,
      H,
      Hmatches,
      cyclic,
      pos,
      frameAngle,
      geared,
      drives,
      rotors,
      locked,
      contacts,
      winches,
      dry,
      air,
      magnetic,
      printer,
    };
  }
  var MAG_CORE = 0.05;
  var massOf = (N, q, w) => {
    const A2 = N.massAll?.(q, w);
    return N.M.map((row, i) =>
      row.map((f, j) => (A2 ? A2[i * N.n + j] : f(q, w, Z0, N.p)))
    );
  };
  function numeric(sys) {
    const c = (e) => {
      let f = null;
      return (q, w, z, pp) => (f ??= compile(e, sys))(q, w, z, pp);
    };
    const pos = /* @__PURE__ */ new Map();
    for (const [id, [x, y]] of sys.pos) pos.set(id, [c(x), c(y)]);
    const rate = (e) => {
      let f = null;
      return (q, w, z, pp) =>
        (f ??= compile(dt(e, sys.coords), sys))(q, w, z, pp);
    };
    const vel = /* @__PURE__ */ new Map();
    for (const [id, [x, y]] of sys.pos) vel.set(id, [rate(x), rate(y)]);
    const p = Float64Array.from(sys.params.map((pp) => pp.value));
    const W0 = new Float64Array(sys.coords.length);
    const U = (q) => {
      let total = 0;
      for (const o of sys.opaque) {
        if (o.kind !== "dipole") continue;
        const [ax, ay] = pos.get(o.a);
        const [bx, by] = pos.get(o.b);
        const dx = bx(q, W0, W0, p) - ax(q, W0, W0, p);
        const dy = by(q, W0, W0, p) - ay(q, W0, W0, p);
        const s = dx * dx + dy * dy + MAG_CORE * MAG_CORE;
        const tilt = (list) => list.reduce((s2, i) => s2 + q[i], 0);
        const ta = tilt(o.angA);
        const tb = tilt(o.angB);
        const da = Math.cos(ta) * dx + Math.sin(ta) * dy;
        const db = Math.cos(tb) * dx + Math.sin(tb) * dy;
        total +=
          (1e-7 * o.mu[0] * o.mu[1] * (Math.cos(ta - tb) * s - 3 * da * db)) /
          s ** 2.5;
      }
      return total;
    };
    const gradU = (q, i) => {
      const h = 1e-6;
      const a2 = Float64Array.from(q);
      const b = Float64Array.from(q);
      a2[i] += h;
      b[i] -= h;
      return (U(a2) - U(b)) / (2 * h);
    };
    const baseRest = sys.rest.map(c);
    const rest = baseRest.map((f, i) =>
      sys.opaque.some((o) => o.deps.includes(i))
        ? (q, w, z, pp) => f(q, w, z, pp) + gradU(q, i)
        : f
    );
    const E0 = c(add2(sys.T, sys.V));
    return {
      n: sys.coords.length,
      M: sys.M.map((row) => row.map(c)),
      rest,
      E: sys.opaque.length ? (q, w, z, pp) => E0(q, w, z, pp) + U(q) : E0,
      D: c(sys.D),
      force: sys.force.map(c),
      pos,
      vel,
      p,
    };
  }
  function impulse(N, q, w, i, size) {
    const A2 = massOf(N, q, w);
    const J = A2.map((_, j) => (j === i ? size : 0));
    const dv = solve(A2, J);
    if (dv) for (let j = 0; j < N.n; j++) w[j] += dv[j];
  }
  var Z0 = new Float64Array(64);
  function solve(A2, b) {
    const n = b.length;
    for (let i = 0; i < n; i++) {
      let piv = i;
      for (let r = i + 1; r < n; r++)
        if (Math.abs(A2[r][i]) > Math.abs(A2[piv][i])) piv = r;
      if (Math.abs(A2[piv][i]) < 1e-12) return null;
      [A2[i], A2[piv]] = [A2[piv], A2[i]];
      [b[i], b[piv]] = [b[piv], b[i]];
      for (let r = i + 1; r < n; r++) {
        const f = A2[r][i] / A2[i][i];
        if (f === 0) continue;
        for (let c = i; c < n; c++) A2[r][c] -= f * A2[i][c];
        b[r] -= f * b[i];
      }
    }
    const x = new Array(n).fill(0);
    for (let i = n - 1; i >= 0; i--) {
      let s = b[i];
      for (let c = i + 1; c < n; c++) s -= A2[i][c] * x[c];
      x[i] = s / A2[i][i];
    }
    return x;
  }
  function accel(N, q, w) {
    const A2 = massOf(N, q, w);
    const b = N.restAll
      ? Array.from(N.restAll(q, w), (x2) => -x2)
      : N.rest.map((f) => -f(q, w, Z0, N.p));
    const x = solve(A2, b);
    return Float64Array.from(x ?? b.map(() => 0));
  }
  function rk4(N, q, w, h) {
    const { n } = N;
    const k = (qq, ww) => ({
      dq: Float64Array.from(ww),
      dw: accel(N, qq, ww),
    });
    const shift = (base2, dd2, s) => base2.map((v, i) => v + s * dd2[i]);
    const power = (qq, ww) => {
      let pin = 0;
      for (let i = 0; i < n; i++) pin += N.force[i](qq, ww, Z0, N.p) * ww[i];
      return { pin, loss: 2 * N.D(qq, ww, Z0, N.p) };
    };
    const P1 = power(q, w);
    const k1 = k(q, w);
    const k2 = k(shift(q, k1.dq, h / 2), shift(w, k1.dw, h / 2));
    const k3 = k(shift(q, k2.dq, h / 2), shift(w, k2.dw, h / 2));
    const k4 = k(shift(q, k3.dq, h), shift(w, k3.dw, h));
    for (let i = 0; i < n; i++) {
      q[i] += (h / 6) * (k1.dq[i] + 2 * k2.dq[i] + 2 * k3.dq[i] + k4.dq[i]);
      w[i] += (h / 6) * (k1.dw[i] + 2 * k2.dw[i] + 2 * k3.dw[i] + k4.dw[i]);
    }
    const P2 = power(q, w);
    return {
      win: (h / 2) * (P1.pin + P2.pin),
      wloss: (h / 2) * (P1.loss + P2.loss),
    };
  }
  function modes(N, q0) {
    const { n } = N;
    if (!n) return { ok: false, why: "nothing moves" };
    const q = Float64Array.from(q0);
    const W = new Float64Array(n);
    const r = (qq) =>
      N.restAll
        ? Array.from(N.restAll(qq, W))
        : N.rest.map((f) => f(qq, W, Z0, N.p));
    const jac = (qq) => {
      const base2 = r(qq);
      const J = base2.map(() => new Array(n).fill(0));
      for (let j = 0; j < n; j++) {
        const h = 1e-6;
        const qq2 = Float64Array.from(qq);
        qq2[j] += h;
        const b2 = r(qq2);
        for (let i = 0; i < n; i++) J[i][j] = (b2[i] - base2[i]) / h;
      }
      return { base: base2, J };
    };
    let res = Infinity;
    let best = Infinity;
    let since = 0;
    for (let it = 0; it < 60; it++) {
      const { base: base2, J } = jac(q);
      res = Math.max(...base2.map(Math.abs));
      if (res < 1e-10) break;
      if (res < 0.99 * best) {
        best = res;
        since = it;
      } else if (n > 12 && it - since > 10) break;
      const JtJ = base2.map((_, a2) => {
        const row = new Array(n).fill(0);
        row[a2] = 1e-9;
        return row;
      });
      const Jtr = new Array(n).fill(0);
      J.forEach((row, i) => {
        const at2 = [];
        for (let a2 = 0; a2 < n; a2++) if (row[a2] !== 0) at2.push(a2);
        for (const a2 of at2) {
          Jtr[a2] -= row[a2] * base2[i];
          for (const b of at2) JtJ[a2][b] += row[a2] * row[b];
        }
      });
      const step = solve(JtJ, Jtr);
      if (!step) break;
      for (let i = 0; i < n; i++) q[i] += step[i];
    }
    if (res > 1e-7)
      return { ok: false, why: "no rest state: a source keeps it moving" };
    const { J: K } = jac(q);
    const M2 = massOf(N, q, W);
    const L = M2.map(() => new Array(n).fill(0));
    for (let i = 0; i < n; i++)
      for (let j = 0; j <= i; j++) {
        let s = M2[i][j];
        for (let k = 0; k < j; k++) s -= L[i][k] * L[j][k];
        if (i === j) {
          if (s <= 0) return { ok: false, why: "the mass matrix is singular" };
          L[i][i] = Math.sqrt(s);
        } else L[i][j] = s / L[j][j];
      }
    const Linv = L.map(() => new Array(n).fill(0));
    for (let c = 0; c < n; c++)
      for (let i = 0; i < n; i++) {
        let s = i === c ? 1 : 0;
        for (let k = 0; k < i; k++) s -= L[i][k] * Linv[k][c];
        Linv[i][c] = s / L[i][i];
      }
    const tmp = Linv.map((row) =>
      K[0].map((_, j) => row.reduce((s, v, k) => s + v * K[k][j], 0))
    );
    const S = tmp.map((row) =>
      Linv.map((lrow) => row.reduce((s, v, k) => s + v * lrow[k], 0))
    );
    for (let i = 0; i < n; i++)
      for (let j = 0; j < i; j++) S[i][j] = S[j][i] = (S[i][j] + S[j][i]) / 2;
    for (let sweep = 0; sweep < 80; sweep++) {
      let off2 = 0;
      for (let i = 0; i < n; i++)
        for (let j = i + 1; j < n; j++) off2 += S[i][j] ** 2;
      if (off2 < 1e-20) break;
      for (let p = 0; p < n; p++)
        for (let qq = p + 1; qq < n; qq++) {
          if (Math.abs(S[p][qq]) < 1e-15) continue;
          const th = (S[qq][qq] - S[p][p]) / (2 * S[p][qq]);
          const t =
            Math.sign(th || 1) / (Math.abs(th) + Math.sqrt(th * th + 1));
          const c = 1 / Math.sqrt(t * t + 1);
          const s = t * c;
          for (let k = 0; k < n; k++) {
            const a2 = S[k][p];
            const b = S[k][qq];
            S[k][p] = c * a2 - s * b;
            S[k][qq] = s * a2 + c * b;
          }
          for (let k = 0; k < n; k++) {
            const a2 = S[p][k];
            const b = S[qq][k];
            S[p][k] = c * a2 - s * b;
            S[qq][k] = s * a2 + c * b;
          }
        }
    }
    const omega2 = S.map((row, i) => row[i]).sort((a2, b) => a2 - b);
    return { ok: true, q, omega2 };
  }

  // src/mechanics/program.ts
  var termsOf = (e) => e.terms;
  var KE = 89875517923e-1;
  var FA = {
    add: (a2, b) => a2 + b,
    sub: (a2, b) => a2 - b,
    mul: (a2, b) => a2 * b,
    div: (a2, b) => a2 / b,
    sqrt: Math.sqrt,
    atan2: Math.atan2,
    sincos: (a2) => [Math.sin(a2), Math.cos(a2)],
    c: (x) => x,
    n: (a2) => a2,
  };
  var DA = {
    add,
    sub,
    mul,
    div,
    sqrt,
    atan2,
    sincos,
    c: (x) => fromDecimal(x),
    n: toNumber,
  };
  function ropeShape(A2, nodes, draw) {
    const m2 = nodes.length;
    const end = nodes[m2 - 1];
    const twoPi = A2 === DA ? mulN(PI, 2) : A2.c(2 * Math.PI);
    const tangent = (a2, b) => {
      const dx = A2.sub(b.x, a2.x);
      const dy = A2.sub(b.y, a2.y);
      const far = A2.sqrt(A2.add(A2.mul(dx, dx), A2.mul(dy, dy)));
      const ex = A2.div(dx, far);
      const ey = A2.div(dy, far);
      const c = A2.div(A2.c(a2.rho - b.rho), far);
      const h2 = A2.sub(A2.c(1), A2.mul(c, c));
      const h = A2.n(h2) > 0 ? A2.sqrt(h2) : A2.c(0);
      const nx = A2.sub(A2.mul(c, ex), A2.mul(h, ey));
      const ny = A2.add(A2.mul(c, ey), A2.mul(h, ex));
      return { nx, ny, length: A2.mul(far, h) };
    };
    const wrapOf = (nd, bin, bout) => {
      const w = nd.rho > 0 ? A2.sub(bin, bout) : A2.sub(bout, bin);
      const n = A2.n(w);
      const { turn } = nd.mem;
      const k =
        turn === void 0
          ? Math.floor((n + Math.PI / 2) / (2 * Math.PI))
          : Math.round((n - turn) / (2 * Math.PI));
      nd.mem.turn = n - 2 * Math.PI * k;
      return k ? A2.sub(w, A2.mul(A2.c(k), twoPi)) : w;
    };
    const angle2 = (l) => A2.atan2(l.ny, l.nx);
    const landing = (l) => {
      const s = A2.c(Math.sign(end.rho));
      return A2.atan2(A2.mul(s, l.ny), A2.mul(s, l.nx));
    };
    const wound = end.gamma !== void 0 && end.rho !== 0;
    let knot = end;
    let sg = A2.c(0);
    let cg = A2.c(0);
    if (wound) {
      [sg, cg] = A2.sincos(end.gamma);
      const R = A2.c(Math.abs(end.rho));
      knot = {
        x: A2.add(end.x, A2.mul(R, cg)),
        y: A2.add(end.y, A2.mul(R, sg)),
        rho: 0,
        mem: {},
      };
    }
    const off2 = nodes.map((nd) => nd.rho !== 0 && (nd.mem.turn ?? 0) < 0);
    off2[0] = false;
    if (!wound) off2[m2 - 1] = false;
    const left = /* @__PURE__ */ new Set();
    let on = [];
    let lines = [];
    let wraps = [];
    const at2 = (i) => (i === m2 - 1 && off2[i] ? knot : nodes[i]);
    for (let again = true; again; ) {
      again = false;
      on = nodes.flatMap((_, i) => (off2[i] && i < m2 - 1 ? [] : [i]));
      lines = on.slice(1).map((i, k2) => tangent(at2(on[k2]), at2(i)));
      wraps = on.map((i, k2) => {
        const nd = nodes[i];
        if (!k2 || !nd.rho || off2[i]) return null;
        if (i < m2 - 1)
          return wrapOf(nd, angle2(lines[k2 - 1]), angle2(lines[k2]));
        return wound ? wrapOf(nd, landing(lines[k2 - 1]), end.gamma) : null;
      });
      const k = wraps.findIndex((x) => x !== null && A2.n(x) < 0);
      if (k >= 0) {
        off2[on[k]] = again = true;
        left.add(on[k]);
        continue;
      }
      for (let i = 1; i < m2 && !again; i++) {
        if (!off2[i] || left.has(i)) continue;
        const before = at2(on.filter((j) => j < i).pop());
        const into = tangent(before, nodes[i]);
        const w =
          i === m2 - 1
            ? wrapOf(end, landing(into), end.gamma)
            : wrapOf(
                nodes[i],
                angle2(into),
                angle2(tangent(nodes[i], at2(on.find((j) => j > i))))
              );
        if (A2.n(w) >= 0) {
          off2[i] = false;
          left.add(i);
          again = true;
        }
      }
    }
    let L = A2.c(0);
    const gx = nodes.map(() => A2.c(0));
    const gy = nodes.map(() => A2.c(0));
    lines.forEach((l, k) => {
      const [i, j] = [on[k], on[k + 1]];
      L = A2.add(L, l.length);
      gx[i] = A2.sub(gx[i], l.ny);
      gy[i] = A2.add(gy[i], l.nx);
      gx[j] = A2.add(gx[j], l.ny);
      gy[j] = A2.sub(gy[j], l.nx);
      if (!draw) return;
      const [a2, b] = [at2(i), at2(j)];
      const [X, Y] = [A2.n(l.nx), A2.n(l.ny)];
      draw.segs.push([
        [A2.n(a2.x) + a2.rho * X, A2.n(a2.y) + a2.rho * Y],
        [A2.n(b.x) + b.rho * X, A2.n(b.y) + b.rho * Y],
      ]);
    });
    wraps.forEach((w, k) => {
      if (w === null) return;
      const nd = nodes[on[k]];
      L = A2.add(L, A2.mul(A2.c(Math.abs(nd.rho)), w));
      if (!draw) return;
      const a0 = A2.n(angle2(lines[k - 1])) + (nd.rho > 0 ? 0 : Math.PI);
      draw.arcs.push({
        cx: A2.n(nd.x),
        cy: A2.n(nd.y),
        r: Math.abs(nd.rho),
        a0,
        a1: a0 - Math.sign(nd.rho) * A2.n(w),
      });
    });
    let dGamma = A2.c(0);
    if (wound)
      dGamma = off2[m2 - 1]
        ? A2.mul(
            A2.c(Math.abs(end.rho)),
            A2.sub(A2.mul(cg, gy[m2 - 1]), A2.mul(sg, gx[m2 - 1]))
          )
        : A2.c(-end.rho);
    return { L, gx, gy, dGamma };
  }
  function layout(sys, exprs) {
    const where = /* @__PURE__ */ new Map();
    const n = sys.coords.length;
    sys.coords.forEach((c, i) => {
      where.set(c.q, i);
      where.set(c.w, n + i);
      where.set(c.z, 2 * n + i);
    });
    sys.params.forEach((p, i) => where.set(p.key, 3 * n + i));
    const at2 = (s) => {
      const v = where.get(s);
      if (v === void 0) throw new Error(`unbound symbol ${s}`);
      return v;
    };
    const geared = new Map(sys.geared.map((g) => [g.q, g]));
    const harmonics = [];
    const hIndex = /* @__PURE__ */ new Map();
    const harm = (k, f) => {
      let past = 0;
      const combo = Object.keys(f)
        .flatMap((s) => {
          const g = geared.get(s);
          if (!g) return [[at2(s), f[s]]];
          past += f[s] * g.at;
          return g.lead ? [[at2(g.lead.q), f[s] * g.gain, g.exact()]] : [];
        })
        .sort((a2, b) => a2[0] - b[0]);
      const key = `${k}:${combo.map(([i2, x]) => `${i2}*${x}`).join("+")}+${past}`;
      let i = hIndex.get(key);
      if (i === void 0) {
        i = harmonics.length;
        harmonics.push({ kind: k, combo, past, key });
        hIndex.set(key, i);
      }
      return i;
    };
    const lists = exprs.map((e) =>
      termsOf(e).map((t) => ({
        c: t.c,
        m: Object.keys(t.m).map((s) => [at2(s), t.m[s]]),
        h: t.k === "1" ? -1 : harm(t.k, t.f),
      }))
    );
    return { harmonics, lists };
  }
  function source(list, name) {
    if (!list.length) return ["0"];
    return list.map((t) => {
      const f = [];
      const c = t.c[0] / t.c[1];
      if (c !== 1) f.push(String(c));
      for (const [i, pw] of t.m) {
        const v = name(i);
        if (pw === 1) f.push(v);
        else if (pw === -1) f.push(`(1/${v})`);
        else if (pw > 0) f.push(Array(pw).fill(v).join("*"));
        else f.push(`(1/(${Array(-pw).fill(v).join("*")}))`);
      }
      if (t.h >= 0) f.push(`h${t.h}`);
      return f.length ? f.join("*") : "1";
    });
  }
  function compileMany(sys, exprs, args, assign) {
    const n = sys.coords.length;
    const { harmonics, lists } = layout(sys, exprs);
    const name = (i) =>
      i < n
        ? `q[${i}]`
        : i < 2 * n
          ? `w[${i - n}]`
          : i < 3 * n
            ? "0"
            : `p[${i - 3 * n}]`;
    const lines = harmonics.map(
      (h, i) =>
        `const h${i}=Math.${h.kind === "c" ? "cos" : "sin"}(${h.combo
          .map(([s, k]) => (k === 1 ? name(s) : `${k}*${name(s)}`))
          .concat(h.past || !h.combo.length ? [String(h.past)] : [])
          .join("+")});`
    );
    const sums = lists.map((l) => source(l, name));
    const size =
      lines.reduce((sum, l) => sum + l.length, 0) +
      sums.reduce((sum, l) => sum + l.join("+").length, 0);
    sums.forEach((terms, i) => {
      const to = assign(i);
      if (size < 6e3) return lines.push(`${to}=${terms.join("+")};`);
      const so = to.split("=").pop();
      let part = "";
      let begun = false;
      const put2 = () => {
        if (part) lines.push(`${to}=${begun ? `${so}+` : ""}${part};`);
        begun = true;
        part = "";
      };
      for (const t of terms) {
        part += part ? `+${t}` : t;
        if (part.length > 1200) put2();
      }
      put2();
    });
    if (size < 6e3) return new Function(args, lines.join("\n"));
    const pieces = [];
    let piece = "";
    for (const l of lines) {
      piece += l.replace(/^const /, "").replace(/\bh(\d+)\b/g, "H[$1]") + "\n";
      if (piece.length > 2500) {
        pieces.push(piece);
        piece = "";
      }
    }
    if (piece) pieces.push(piece);
    return new Function(
      `const H=new Float64Array(${harmonics.length});
${pieces.map((c, i) => `function f${i}(${args}){${c}}`).join("\n")}
return (${args})=>{${pieces.map((_, i) => `f${i}(${args});`).join("")}};`
    )();
  }
  function ddMany(sys, exprs, pdd) {
    const n = sys.coords.length;
    const { harmonics, lists } = layout(sys, exprs);
    const coef = lists.map((l) => l.map((t) => frac(t.c[0], t.c[1])));
    return (q, w) => {
      const val = (i) =>
        i < n ? q[i] : i < 2 * n ? w[i - n] : i < 3 * n ? ZERO : pdd[i - 3 * n];
      const hv = harmonics.map((h) => {
        let arg = h.past ? fromDecimal(h.past) : ZERO;
        for (const [s2, k, ratio] of h.combo)
          arg = add(
            arg,
            ratio
              ? mul(mulN(val(s2), Math.round(k / ratio[0])), ratio)
              : mulN(val(s2), k)
          );
        const [s, c] = sincos(arg);
        return h.kind === "c" ? c : s;
      });
      return lists.map((l, li) => {
        let acc = ZERO;
        l.forEach((t, ti) => {
          let v = coef[li][ti];
          for (const [s, pw] of t.m) v = mul(v, powi(val(s), pw));
          if (t.h >= 0) v = mul(v, hv[t.h]);
          acc = add(acc, v);
        });
        return acc;
      });
    };
  }
  function program(sys) {
    const n = sys.coords.length;
    const p = Float64Array.from(sys.params.map((pp) => pp.value));
    const pdd = sys.params.map((pp) => pp.exact?.() ?? fromDecimal(pp.value));
    const mags = sys.opaque
      .filter((o) => o.kind !== "rope")
      .map((o) => {
        const [ax, ay] = sys.pos.get(o.a);
        const [bx, by] = sys.pos.get(o.b);
        const dx = sub2(bx, ax);
        const dy = sub2(by, ay);
        return {
          o,
          exprs: [
            dx,
            dy,
            ...o.deps.flatMap((i) => [
              dq(dx, sys.coords[i]),
              dq(dy, sys.coords[i]),
            ]),
          ],
          k: (o.kind === "coulomb" ? KE : 1e-7) * o.mu[0] * o.mu[1],
        };
      });
    const magExprs = mags.flatMap((m2) => m2.exprs);
    const magFn = compileMany(sys, magExprs, "q,w,p,out", (i) => `out[${i}]`);
    const magOut = new Float64Array(magExprs.length || 1);
    function pairTerms(A2, vals, k, q, g) {
      let U = A2.c(0);
      let off2 = 0;
      const core2 = A2.mul(A2.c(MAG_CORE), A2.c(MAG_CORE));
      mags.forEach((m2, mi) => {
        const dx = vals[off2];
        const dy = vals[off2 + 1];
        const s = A2.add(A2.add(A2.mul(dx, dx), A2.mul(dy, dy)), core2);
        const rs = A2.sqrt(s);
        let gx, gy;
        if (m2.o.kind === "coulomb") {
          U = A2.add(U, A2.div(k[mi], rs));
          const c = A2.div(k[mi], A2.mul(s, rs));
          gx = A2.sub(A2.c(0), A2.mul(c, dx));
          gy = A2.sub(A2.c(0), A2.mul(c, dy));
        } else {
          const tilt = (list) =>
            A2.sincos(list.reduce((t, i) => A2.add(t, q[i]), A2.c(0)));
          const [ay, ax] = tilt(m2.o.angA);
          const [by, bx] = tilt(m2.o.angB);
          const da = A2.add(A2.mul(ax, dx), A2.mul(ay, dy));
          const db = A2.add(A2.mul(bx, dx), A2.mul(by, dy));
          const cab = A2.add(A2.mul(ax, bx), A2.mul(ay, by));
          const sab = A2.sub(A2.mul(ax, by), A2.mul(ay, bx));
          const three = A2.c(3);
          const top = A2.sub(A2.mul(cab, s), A2.mul(three, A2.mul(da, db)));
          const c1 = A2.div(k[mi], A2.mul(A2.mul(s, s), rs));
          U = A2.add(U, A2.mul(c1, top));
          const c2 = A2.div(A2.mul(A2.c(5), A2.mul(c1, top)), s);
          const grad = (d2, u, v) =>
            A2.sub(
              A2.mul(
                c1,
                A2.sub(
                  A2.mul(A2.c(2), A2.mul(cab, d2)),
                  A2.mul(three, A2.add(A2.mul(u, db), A2.mul(v, da)))
                )
              ),
              A2.mul(c2, d2)
            );
          gx = grad(dx, ax, bx);
          gy = grad(dy, ay, by);
          if (g) {
            const ap = A2.sub(A2.mul(ax, dy), A2.mul(ay, dx));
            const bp = A2.sub(A2.mul(bx, dy), A2.mul(by, dx));
            const ga = A2.mul(
              c1,
              A2.sub(A2.mul(sab, s), A2.mul(three, A2.mul(ap, db)))
            );
            const gb = A2.mul(
              c1,
              A2.sub(
                A2.sub(A2.c(0), A2.mul(sab, s)),
                A2.mul(three, A2.mul(da, bp))
              )
            );
            for (const i of m2.o.angA) g[i] = A2.add(g[i], ga);
            for (const i of m2.o.angB) g[i] = A2.add(g[i], gb);
          }
        }
        if (g)
          m2.o.deps.forEach((i, j) => {
            g[i] = A2.add(
              g[i],
              A2.add(
                A2.mul(gx, vals[off2 + 2 + 2 * j]),
                A2.mul(gy, vals[off2 + 3 + 2 * j])
              )
            );
          });
        off2 += m2.exprs.length;
      });
      return U;
    }
    const magK = mags.map((m2) => m2.k);
    const magnets = (q, g) => {
      if (!mags.length) return 0;
      magFn(q, q, p, magOut);
      return pairTerms(FA, magOut, magK, q, g);
    };
    const { edges } = sys;
    const edgeExprs = edges.flatMap((e) => [
      ...e.r,
      ...e.deps.flatMap((i) => e.r.map((x) => dq(x, sys.coords[i]))),
    ]);
    const edgeFn = compileMany(sys, edgeExprs, "q,w,p,out", (i) => `out[${i}]`);
    const edgeOut = new Float64Array(edgeExprs.length || 1);
    function edgeTerms(A2, vals, w, g) {
      let U = A2.c(0);
      let off2 = 0;
      const zero = A2.c(0);
      const one = A2.c(1);
      for (const e of edges) {
        const at2 = off2;
        const [x, y] = [vals[at2], vals[at2 + 1]];
        const [x0, x1, y0, y1] = e.box;
        off2 += 2 + 2 * e.deps.length;
        const past = (v, a2, b) =>
          A2.n(v) < a2
            ? A2.sub(v, A2.c(a2))
            : A2.n(v) > b
              ? A2.sub(v, A2.c(b))
              : zero;
        const dx = past(x, x0, x1);
        const dy = past(y, y0, y1);
        if (!A2.n(dx) && !A2.n(dy)) continue;
        const L2 =
          Math.abs(e.E[0]) > Math.abs(e.E[1]) ? (x1 - x0) / 2 : (y1 - y0) / 2;
        const L22 = A2.c(L2 * L2);
        const s = A2.add(A2.mul(dx, dx), A2.mul(dy, dy));
        const k = A2.div(one, A2.add(one, A2.div(s, L22)));
        const q = A2.c(e.q);
        let gx = zero;
        let gy = zero;
        if (e.B) {
          if (!w || !g) continue;
          const b = A2.mul(
            q,
            A2.mul(A2.c(e.B), A2.sub(A2.mul(k, A2.sqrt(k)), one))
          );
          let vx = zero;
          let vy = zero;
          e.deps.forEach((i, j) => {
            vx = A2.add(vx, A2.mul(vals[at2 + 2 + 2 * j], w[i]));
            vy = A2.add(vy, A2.mul(vals[at2 + 3 + 2 * j], w[i]));
          });
          gx = A2.sub(zero, A2.mul(b, vy));
          gy = A2.mul(b, vx);
        } else {
          const Ex = A2.c(e.E[0]);
          const Ey = A2.c(e.E[1]);
          const rx = A2.sub(x, A2.c((x0 + x1) / 2));
          const ry = A2.sub(y, A2.c((y0 + y1) / 2));
          const full = A2.sub(zero, A2.add(A2.mul(Ex, rx), A2.mul(Ey, ry)));
          const edge = A2.add(full, A2.add(A2.mul(Ex, dx), A2.mul(Ey, dy)));
          const dk = A2.div(A2.mul(A2.c(-2), A2.mul(k, k)), L22);
          U = A2.add(U, A2.mul(q, A2.sub(A2.mul(edge, k), full)));
          const slope = (E2, d2) =>
            A2.mul(
              q,
              A2.add(
                A2.add(A2.mul(A2.mul(edge, dk), d2), E2),
                A2.n(d2) ? zero : A2.sub(zero, A2.mul(E2, k))
              )
            );
          gx = slope(Ex, dx);
          gy = slope(Ey, dy);
        }
        if (g)
          e.deps.forEach((i, j) => {
            g[i] = A2.add(
              g[i],
              A2.add(
                A2.mul(gx, vals[at2 + 2 + 2 * j]),
                A2.mul(gy, vals[at2 + 3 + 2 * j])
              )
            );
          });
      }
      return U;
    }
    const edgesF = (q, w, g) => {
      edgeFn(q, q, p, edgeOut);
      return edgeTerms(FA, edgeOut, w, g);
    };
    const body = sys.magnetic;
    const bodyExprs = body.flatMap((b) => {
      const e = sys.pos.get(b.id);
      return [
        ...e,
        ...b.deps.flatMap((i) => e.map((x) => dq(x, sys.coords[i]))),
      ];
    });
    const bodyFn = compileMany(sys, bodyExprs, "q,w,p,out", (i) => `out[${i}]`);
    const bodyOut = new Float64Array(bodyExprs.length || 1);
    const bodyAt = [];
    body.reduce((s, b) => (bodyAt.push(s), s + 2 + 2 * b.deps.length), 0);
    const Gx = new Float64Array(n);
    const Gy = new Float64Array(n);
    const touched = body.map((b, i) => {
      const all = new Set(b.deps);
      body.forEach((s, j) => {
        if (s.mu && !(j !== i && s.paired && b.paired))
          for (const k of [...s.deps, ...s.ang]) all.add(k);
      });
      return [...all];
    });
    const move = (at2, deps, xx, xy, yy) => {
      const o = bodyOut;
      for (let m2 = 0; m2 < deps.length; m2++) {
        const dx = o[at2 + 2 + 2 * m2];
        const dy = o[at2 + 3 + 2 * m2];
        Gx[deps[m2]] += xx * dx + xy * dy;
        Gy[deps[m2]] += xy * dx + yy * dy;
      }
    };
    const feels = body.map((b, i) =>
      body.flatMap((s, j) =>
        j === i || !s.mu || (s.paired && b.paired) ? [] : [j]
      )
    );
    const cosAt = new Float64Array(body.length);
    const sinAt = new Float64Array(body.length);
    const point = (q) => {
      for (let j = 0; j < body.length; j++) {
        const s = body[j];
        if (!s.mu) continue;
        let th = 0;
        for (const k of s.ang) th += q[k];
        cosAt[j] = Math.cos(th);
        sinAt[j] = Math.sin(th);
      }
    };
    let fx = 0;
    let fy = 0;
    const fieldAt = (i, slopes) => {
      const o = bodyOut;
      const a2 = bodyAt[i];
      const mine = body[i].deps;
      let bx = 0;
      let by = 0;
      if (slopes) {
        Gx.fill(0);
        Gy.fill(0);
      }
      for (const j of feels[i]) {
        const s = body[j];
        const c = 1e-7 * s.mu;
        const mx = c * cosAt[j];
        const my = c * sinAt[j];
        const b = bodyAt[j];
        const x = o[a2] - o[b];
        const y = o[a2 + 1] - o[b + 1];
        const r2 = x * x + y * y + 1e-8;
        const r3 = r2 * Math.sqrt(r2);
        const u = 3 / (r2 * r3);
        const md = mx * x + my * y;
        bx += u * x * md - mx / r3;
        by += u * y * md - my / r3;
        if (!slopes) continue;
        const k5 = (5 * md) / r2;
        const xx = u * (md + 2 * x * mx - k5 * x * x);
        const xy = u * (x * my + y * mx - k5 * x * y);
        const yy = u * (md + 2 * y * my - k5 * y * y);
        move(a2, mine, xx, xy, yy);
        move(b, s.deps, -xx, -xy, -yy);
        const mt = my * x - mx * y;
        for (const k of s.ang) {
          Gx[k] += -u * x * mt + my / r3;
          Gy[k] += -u * y * mt - mx / r3;
        }
      }
      fx = bx;
      fy = by;
    };
    const bodies = (q, w, g) => {
      let U = 0;
      let lost = 0;
      bodyFn(q, q, p, bodyOut);
      point(q);
      body.forEach((s, i) => {
        if (!s.mu && !s.alpha && !s.eddy) return;
        fieldAt(i, !!g || !!(s.eddy && w));
        const bx = fx;
        const by = fy;
        const B = Math.hypot(bx, by);
        let full = false;
        if (s.mu) {
          const mx = s.mu * cosAt[i];
          const my = s.mu * sinAt[i];
          U -= (mx * bx + my * by) / 2;
          if (g) {
            for (const k of touched[i]) g[k] -= (mx * Gx[k] + my * Gy[k]) / 2;
            for (const k of s.ang) g[k] -= (mx * by - my * bx) / 2;
          }
        } else if (s.alpha && B > 0) {
          full = Math.abs(s.alpha) * B > s.most;
          const m2 = full ? s.most : s.alpha * B;
          U -= full ? s.most * B - s.most ** 2 / (2 * s.alpha) : (m2 * B) / 2;
          if (g)
            for (const k of touched[i])
              g[k] -= (m2 / B) * (bx * Gx[k] + by * Gy[k]);
        }
        if (!s.eddy || !w) return;
        for (const k of s.ang) {
          Gx[k] += by;
          Gy[k] -= bx;
        }
        let vx = 0;
        let vy = 0;
        for (const k of touched[i]) {
          vx += Gx[k] * w[k];
          vy += Gy[k] * w[k];
        }
        const c = s.eddy * (full ? 1 : s.inside ** 2);
        lost += c * (vx * vx + vy * vy);
        if (g)
          for (const k of touched[i]) g[k] += c * (vx * Gx[k] + vy * Gy[k]);
      });
      return [U, lost];
    };
    const moments = (q) => {
      if (!body.length) return [];
      bodyFn(q, q, p, bodyOut);
      point(q);
      return body.map((s, i) => {
        const at2 = [bodyOut[bodyAt[i]], bodyOut[bodyAt[i] + 1]];
        if (s.mu)
          return {
            id: s.id,
            r: at2,
            m: [s.mu * cosAt[i], s.mu * sinAt[i]],
          };
        fieldAt(i, false);
        const bx = fx;
        const by = fy;
        const B = Math.hypot(bx, by) || 1;
        const m2 = Math.min(s.most, Math.abs(s.alpha) * B) * Math.sign(s.alpha);
        return { id: s.id, r: at2, m: [(m2 * bx) / B, (m2 * by) / B], B };
      });
    };
    const ropeList = sys.opaque
      .filter((o) => o.kind === "rope")
      .map((o) => {
        const R = o.rope;
        const exprs = R.nodes.flatMap((nd) => [nd.x, nd.y]);
        for (const i of o.deps)
          for (const nd of R.nodes)
            exprs.push(dq(nd.x, sys.coords[i]), dq(nd.y, sys.coords[i]));
        return { o, R, exprs };
      });
    const ropeExprs = ropeList.flatMap((r) => r.exprs);
    const ropeFn = compileMany(sys, ropeExprs, "q,w,p,out", (i) => `out[${i}]`);
    const ropeOut = new Float64Array(ropeExprs.length || 1);
    function ropeTerms(A2, vals, q, w, g, draw) {
      let U = A2.c(0);
      let Dr = A2.c(0);
      let off2 = 0;
      for (const r of ropeList) {
        const m2 = r.R.nodes.length;
        const nodes = r.R.nodes.map((nd, i) => ({
          x: vals[off2 + 2 * i],
          y: vals[off2 + 2 * i + 1],
          rho: nd.rho,
          mem: nd,
          gamma: nd.end
            ? nd.angle >= 0
              ? A2.add(q[nd.angle], A2.c(nd.gamma0))
              : A2.c(nd.gamma0)
            : void 0,
        }));
        const pic = draw
          ? { segs: [], arcs: [], length: 0, tension: 0, pull: [] }
          : null;
        const { L: L2, gx, gy, dGamma } = ropeShape(A2, nodes, pic);
        const dL = r.o.deps.map((j, jj) => {
          let s = A2.c(0);
          const base2 = off2 + 2 * m2 + jj * 2 * m2;
          for (let i = 0; i < m2; i++)
            s = A2.add(
              s,
              A2.add(
                A2.mul(gx[i], vals[base2 + 2 * i]),
                A2.mul(gy[i], vals[base2 + 2 * i + 1])
              )
            );
          if (nodes[m2 - 1].gamma !== void 0 && r.R.nodes[m2 - 1].angle === j)
            s = A2.add(s, dGamma);
          return s;
        });
        const L0 = A2.c(r.R.L0);
        const spring = r.R.k !== void 0;
        const k = spring ? A2.c(r.R.k) : A2.div(A2.c(r.R.EA), L0);
        const e = A2.sub(L2, L0);
        let T = A2.c(0);
        if (spring || A2.n(e) > 0) {
          U = A2.add(U, A2.mul(A2.c(0.5), A2.mul(k, A2.mul(e, e))));
          T = A2.mul(k, e);
          if (w && r.R.c) {
            let Ld = A2.c(0);
            r.o.deps.forEach(
              (j, jj) => (Ld = A2.add(Ld, A2.mul(dL[jj], w[j])))
            );
            const el = T;
            T = A2.add(T, A2.mul(A2.c(r.R.c), Ld));
            if (!spring && A2.n(T) < 0) T = A2.c(0);
            Dr = A2.add(Dr, A2.mul(A2.c(0.5), A2.mul(A2.sub(T, el), Ld)));
          }
          if (g)
            r.o.deps.forEach((j, jj) => {
              g[j] = A2.add(g[j], A2.mul(T, dL[jj]));
            });
        }
        if (pic && draw) {
          pic.length = A2.n(L2);
          pic.tension = A2.n(T);
          pic.pull = gx.map((x, i) => [
            -A2.n(T) * A2.n(x),
            -A2.n(T) * A2.n(gy[i]),
          ]);
          draw.push(pic);
        }
        off2 += r.exprs.length;
      }
      return [U, Dr];
    }
    const ropesF = (q, w, g, draw = null) => {
      if (!ropeList.length) return [0, 0];
      ropeFn(q, q, p, ropeOut);
      return ropeTerms(FA, ropeOut, q, w, g, draw);
    };
    const touch = sys.contacts;
    const { winches } = sys;
    const anyTouch = touch.length + winches.length > 0;
    const touchOf = (s) => [
      s.dx,
      s.dy,
      ...s.deps.flatMap((i) => [
        dq(s.dx, sys.coords[i]),
        dq(s.dy, sys.coords[i]),
      ]),
    ];
    const places = [];
    let room = 0;
    for (const s of touch) {
      places.push(room);
      room += 2 + 2 * s.deps.length;
    }
    const touchOut = new Float64Array(room || 1);
    const whereFn = compileMany(
      sys,
      touch.flatMap((s) => [s.dx, s.dy]),
      "q,w,p,out",
      (i) => `out[${places[i >> 1] + (i & 1)}]`
    );
    const fills = [];
    const fill2 = (i, q) =>
      (fills[i] ??= compileMany(
        sys,
        touchOf(touch[i]),
        "q,w,p,out",
        (k) => `out[${places[i] + k}]`
      ))(q, q, p, touchOut);
    const none = () => ({ list: [], at: [], i: [] });
    const take = (a2, i) => {
      a2.list.push(touch[i]);
      a2.at.push(places[i]);
      a2.i.push(i);
    };
    const apart = (s) => {
      s.armed = s.sector ? void 0 : true;
      s.sunk = 0;
      s.hit = null;
    };
    const longs = touch.filter((s) => s.long ?? s.sector);
    const longOut = new Float64Array(longs.length || 1);
    const longFn = compileMany(
      sys,
      longs.map((s) => s.long ?? s.sector.turn),
      "q,w,p,out",
      (i) => `out[${i}]`
    );
    const measure = (q) => {
      if (!longs.length) return;
      longFn(q, q, p, longOut);
      longs.forEach((s, i) => {
        if (s.long) s.span = longOut[i];
        else s.tilt = longOut[i];
      });
    };
    const gap2 = (i, tilt = touch[i].tilt) =>
      gapOf(touch[i], touchOut[places[i]], touchOut[places[i] + 1], tilt);
    const sectors = touch.flatMap((s, i) => (s.sector ? [i] : []));
    const tilts = new Float64Array(touch.length);
    const gaps = new Float64Array(touch.length);
    const wasAt = new Float64Array(2 * touch.length);
    let awake = null;
    const NEAR = 0.02;
    const ahead = new Float64Array(n);
    const scan = {
      left: 0,
      w: 0,
      ids: [],
      q: new Float64Array(n).fill(NaN),
    };
    const REST2 = 1e-3;
    const CREEP = 5e-3;
    const calm = {
      /** which body, or bodies that hang together, each coordinate is of */
      of: [],
      /** the bodies that can come to rest so, with their coordinates */
      can: /* @__PURE__ */ new Map(),
      /** the one body a contact is of; -1 where two that move meet */
      one: [],
      time: /* @__PURE__ */ new Map(),
      /** the bodies that stand and do not roll */
      flat: /* @__PURE__ */ new Set(),
      /** the last of its motion, in J, that went when it was laid to rest */
      lost: 0,
      /** those asleep, with what pulled at them when they went */
      down: /* @__PURE__ */ new Map(),
      held: [],
      p: new Float64Array(p.length),
      M: new Float64Array(n * n),
      r: new Float64Array(n),
      ready: false,
    };
    const calmly = () => {
      calm.ready = true;
      const up = Array.from({ length: n }, (_, i) => i);
      const top = (i) => (up[i] === i ? i : (up[i] = top(up[i])));
      for (const k of some) up[top(upIdx[k][0])] = top(upIdx[k][1]);
      sys.coords.forEach((c, i) =>
        sys.coords.forEach((d2, j) => {
          if (j < i && c.part === d2.part) up[top(i)] = top(j);
        })
      );
      calm.of = up.map((_, i) => top(i));
      calm.one = touch.map((s) => {
        const all = new Set(s.deps.map((i) => calm.of[i]));
        return all.size === 1 ? [...all][0] : -1;
      });
      const never = /* @__PURE__ */ new Set();
      for (const s of dry) for (const i of [s.i, ...s.minus]) never.add(top(i));
      for (const i of sys.locked) never.add(top(i));
      for (const s of winches)
        sys.coords.forEach((c, i) => c.part === s.part && never.add(top(i)));
      for (const b of new Set(calm.one))
        if (touch.every((s, i) => calm.one[i] !== b || (s.flat && s.mu > 0)))
          calm.flat.add(b);
      for (const b of new Set(calm.one))
        if (b >= 0 && !never.has(b))
          calm.can.set(
            b,
            calm.of.flatMap((c, i) => (c === b ? [i] : []))
          );
    };
    const pulls = (q, w) => {
      const was2 = quiet.on;
      quiet.on = true;
      dyn(q, w, calm.M, calm.r);
      quiet.on = was2;
      return calm.r;
    };
    const wake = (q, w, h) => {
      awake = null;
      calm.held = [];
      if (!touch.length) return;
      if (!calm.ready) calmly();
      if (touch.length < 4 && !calm.can.size) return;
      let look = false;
      let top = 0;
      let moved = false;
      for (let i = 0; i < n; i++) {
        top = Math.max(top, Math.abs(w[i]));
        if (scan.q[i] !== q[i]) moved = true;
        ahead[i] = q[i] + h * w[i];
      }
      if (sectors.length) {
        measure(ahead);
        for (const i of sectors) tilts[i] = touch[i].tilt;
      }
      measure(q);
      if (moved || !(h <= scan.left) || top > 2 * scan.w + 0.1) {
        look = true;
        scan.left = 8 * h;
        scan.w = top;
        whereFn(q, q, p, touchOut);
        for (let i = 0; i < touch.length; i++) {
          gaps[i] = gap2(i);
          wasAt[2 * i] = touchOut[places[i]];
          wasAt[2 * i + 1] = touchOut[places[i] + 1];
        }
        whereFn(ahead, ahead, p, touchOut);
        let far = 0;
        for (let i = 0; i < touch.length; i++) {
          const x = touchOut[places[i]] - wasAt[2 * i];
          const y = touchOut[places[i] + 1] - wasAt[2 * i + 1];
          if (!touch[i].sector) far = Math.max(far, x * x + y * y);
        }
        for (const i of sectors) {
          const { tilt, box } = touch[i];
          const [c, s] = [Math.cos(tilt), Math.sin(tilt)];
          const [c2, s2] = [Math.cos(tilts[i]), Math.sin(tilts[i])];
          const [x, y] = [wasAt[2 * i], wasAt[2 * i + 1]];
          const [x2, y2] = [touchOut[places[i]], touchOut[places[i] + 1]];
          const d2 =
            Math.hypot(c2 * x2 - s2 * y2 - c * x + s * y, s2 * x2 + c2 * y2 - s * x - c * y) + // prettier-ignore
            Math.abs(tilts[i] - tilt) * Math.hypot(...box);
          far = Math.max(far, d2 * d2);
        }
        const reach = 2 * NEAR + 8 * 4 * Math.sqrt(far);
        scan.ids = [];
        for (let i = 0; i < touch.length; i++)
          if (gaps[i] > reach) apart(touch[i]);
          else scan.ids.push(i);
      }
      scan.left -= h;
      const now = none();
      const met = /* @__PURE__ */ new Set();
      const on = /* @__PURE__ */ new Set();
      if (look && calm.down.size) {
        const r = pulls(q, w);
        const other = p.some((x, i) => x !== calm.p[i]);
        for (const [b, r0] of calm.down)
          if (
            other ||
            calm.can
              .get(b)
              .some(
                (i, k) =>
                  scan.q[i] !== q[i] ||
                  !(Math.abs(r[i] - r0[k]) <= 1e-4 * Math.abs(r0[k]) + 1e-7)
              )
          )
            calm.down.delete(b);
      }
      for (const b of calm.down.keys())
        if (calm.can.get(b).some((i) => w[i] !== 0)) calm.down.delete(b);
      for (const i of scan.ids) {
        if (calm.down.has(calm.one[i])) continue;
        fill2(i, q);
        gaps[i] = gap2(i);
        fill2(i, ahead);
        const then = touch[i].sector ? gap2(i, tilts[i]) : gap2(i);
        if (gaps[i] > NEAR + 4 * Math.abs(then - gaps[i])) apart(touch[i]);
        else {
          take(now, i);
          if (calm.one[i] >= 0) on.add(calm.one[i]);
          else for (const j of touch[i].deps) met.add(calm.of[j]);
        }
      }
      for (const b of met)
        if (calm.down.delete(b)) {
          for (const i of scan.ids)
            if (calm.one[i] === b) {
              fill2(i, q);
              take(now, i);
            }
        }
      for (const [b, mine] of calm.can) {
        if (calm.down.has(b)) continue;
        let fast = 0;
        for (const i of mine)
          fast = Math.max(
            fast,
            Math.abs(w[i]) * (sys.coords[i].angle ? 0.1 : 1)
          );
        const slow = calm.flat.has(b) ? CREEP : REST2;
        if (!on.has(b) || met.has(b) || fast > slow) {
          calm.time.set(b, 0);
          continue;
        }
        const t = (calm.time.get(b) ?? 0) + h;
        calm.time.set(b, t);
        if (t < 0.25) continue;
        const r = pulls(q, w);
        for (const i of mine)
          for (const j of mine)
            calm.lost += (calm.M[i * n + j] * w[i] * w[j]) / 2;
        calm.p.set(p);
        calm.down.set(
          b,
          Float64Array.from(mine, (i) => r[i])
        );
        calm.time.set(b, 0);
        for (const i of mine) w[i] = 0;
        for (let k = now.i.length - 1; k >= 0; k--)
          if (calm.one[now.i[k]] === b)
            for (const l of [now.list, now.at, now.i]) l.splice(k, 1);
      }
      for (const b of calm.down.keys()) calm.held.push(...calm.can.get(b));
      awake = now;
    };
    const about = { q: new Float64Array(n).fill(NaN), pairs: none() };
    const around2 = (q) => {
      let same = true;
      for (let i = 0; same && i < n; i++)
        same = Math.abs(q[i] - about.q[i]) <= 1e-4;
      if (same) return about.pairs;
      about.q.set(q);
      about.pairs = none();
      measure(q);
      whereFn(q, q, p, touchOut);
      for (let i = 0; i < touch.length; i++)
        if (gap2(i) > 0.05) apart(touch[i]);
        else take(about.pairs, i);
      return about.pairs;
    };
    function touchTerms(A2, [U, lost], q, w, g) {
      for (const s of winches) {
        const [u, l] = winchTerms(A2, s, q, w, g, null);
        U = A2.add(U, u);
        lost = A2.add(lost, l);
      }
      return [U, lost];
    }
    const anyResist = sys.air.length > 0;
    const { dry } = sys;
    const mode = dry.map(() => void 0);
    const loadAt = dry.map(() => 0);
    const loadExprs = dry.flatMap((s, k) => {
      loadAt[k] = k ? loadAt[k - 1] + (dry[k - 1].load ? n + 1 : 0) : 0;
      return s.load ? [s.load.rest, ...s.load.row] : [];
    });
    const loadFn = compileMany(sys, loadExprs, "q,w,p,out", (i) => `out[${i}]`);
    const loadOut = new Float64Array(loadExprs.length || 1);
    const loadsOf = (vals) =>
      dry.map((s, k) =>
        s.load
          ? Array.from({ length: n + 1 }, (_, j) => vals[loadAt[k] + j])
          : []
      );
    const airExprs = sys.air.flatMap((s) =>
      s.deps.flatMap((i) => [dq(s.dx, sys.coords[i]), dq(s.dy, sys.coords[i])])
    );
    const airFn = compileMany(sys, airExprs, "q,w,p,out", (i) => `out[${i}]`);
    const airOut = new Float64Array(airExprs.length || 1);
    const resistF = (q, w, g) => {
      airFn(q, q, p, airOut);
      const r = g;
      return airTerms(FA, sys.air, airOut, w, r);
    };
    const held = {
      may: false,
      on: false,
      q: new Float64Array(n),
      w: new Float64Array(n),
      g: new Float64Array(n),
      U: 0,
      lost: 0,
    };
    const touchF = (q, w, g) => {
      if (held.on && w) {
        let same = true;
        for (let i = 0; same && i < n; i++)
          same = held.q[i] === q[i] && held.w[i] === w[i];
        if (same) {
          if (g) for (let i = 0; i < n; i++) g[i] += held.g[i];
          return [held.U, held.lost];
        }
      }
      const to = g;
      if (g) {
        held.on = false;
        g = held.g.fill(0);
      }
      const r = g;
      measure(q);
      let hit = [0, 0];
      if (impact.fast && !awake) {
        whereFn(q, q, p, touchOut);
        contactNumbers(touch, touchOut, w, g, places, (i) => fill2(i, q));
        hit = [pressed.U, pressed.lost];
      } else if (touch.length) {
        const near2 = awake ?? around2(q);
        if (near2.list.length) {
          for (const i of near2.i) fill2(i, q);
          contactNumbers(near2.list, touchOut, w, g, near2.at);
          hit = [pressed.U, pressed.lost];
        }
      }
      const all = touchTerms(FA, hit, q, w, r);
      if (to && w) {
        for (let i = 0; i < n; i++) to[i] += held.g[i];
        held.q.set(q);
        held.w.set(w);
        [held.U, held.lost] = all;
        held.on = held.may;
      }
      return all;
    };
    const touchPress = (q) => {
      const near2 = around2(q);
      for (const i of near2.i) fill2(i, q);
      contactNumbers(near2.list, touchOut, null, null, near2.at);
      return pressed.U;
    };
    const upper = [];
    const upIdx = [];
    for (let i = 0; i < n; i++)
      for (let j = i; j < n; j++) {
        upper.push(sys.M[i][j]);
        upIdx.push([i, j]);
      }
    const some = upper.flatMap((e, k) => (termsOf(e).length ? [k] : []));
    const dynFn = compileMany(
      sys,
      [...some.map((k) => upper[k]), ...sys.rest],
      "q,w,p,M,r",
      (i) => {
        if (i >= some.length) return `r[${i - some.length}]`;
        const [a2, b] = upIdx[some[i]];
        return `M[${a2 * n + b}]=M[${b * n + a2}]`;
      }
    );
    const triangles = triangular(
      n,
      some.map((k) => upIdx[k]),
      dry.length > 0
    );
    const E = add2(sys.T, sys.V);
    const pin = add2(...sys.force.map((f, i) => mul2(f, sym(sys.coords[i].w))));
    const lossFn = compileMany(
      sys,
      [sys.D, pin],
      "q,w,p,out",
      (i) => `out[${i + 1}]`
    );
    const auxFn = compileMany(
      sys,
      [E, sys.D, pin],
      "q,w,p,out",
      (i) => `out[${i}]`
    );
    let shareFn = null;
    const shareOut = new Float64Array(2 * sys.shares.length);
    const shares = (q, w) => {
      shareFn ??= compileMany(
        sys,
        sys.shares.flatMap((s) => [s.T, s.V]),
        "q,w,p,out",
        (i) => `out[${i}]`
      );
      shareFn(q, w, p, shareOut);
      return shareOut;
    };
    const forceFn = compileMany(
      sys,
      sys.force,
      "q,w,p,out",
      (i) => `out[${i}]`
    );
    const M2 = new Float64Array(n * n);
    const rest = new Float64Array(n);
    const L = new Float64Array(n * n);
    const drives = sys.drives.map((d2) => ({
      ...d2,
      i: sys.params.findIndex((pp) => pp.key === d2.key),
    }));
    const clock = { t: 0 };
    const setTime = (t) => {
      for (const d2 of drives)
        p[d2.i] = d2.amp * Math.cos(2 * Math.PI * d2.f * t);
    };
    const ddSetTime = (t) => {
      for (const d2 of drives)
        pdd[d2.i] = mul(
          fromDecimal(d2.amp),
          sincos(mul(mulN(mul(PI, t), 2), fromDecimal(d2.f)))[1]
        );
    };
    const lock = (M3, r, which = sys.locked) => {
      for (const i of which) {
        for (let j = 0; j < n; j++)
          M3[i * n + j] = M3[j * n + i] = i === j ? 1 : 0;
        r[i] = 0;
      }
    };
    const ext = {
      on: false,
      stuck: false,
      // no acceleration could be found: something that moves has no mass
      f: new Float64Array(n),
      m: new Float64Array(n),
      b: new Float64Array(n),
    };
    let hands = [];
    const hold = (list, q, w) => {
      hands = [];
      if (!list.length) return hands;
      const MM = new Float64Array(n * n || 1);
      const r = new Float64Array(n || 1);
      dyn(q, w, MM, r);
      for (const { on, to } of list) {
        const at2 =
          typeof on === "number"
            ? [sym(sys.coords[on].q)]
            : [...(sys.pos.get(on) ?? [])];
        const deps = sys.coords
          .map((_, i) => i)
          .filter(
            (i) =>
              !sys.locked.includes(i) &&
              at2.some((x) => dq(x, sys.coords[i]).terms.length)
          );
        if (!deps.length) continue;
        const exprs = [
          ...at2,
          ...deps.flatMap((i) => at2.map((x) => dq(x, sys.coords[i]))),
        ];
        const h = {
          on,
          fn: compileMany(sys, exprs, "q,w,p,out", (i) => `out[${i}]`),
          // prettier-ignore
          out: new Float64Array(exprs.length),
          deps,
          to,
          k: 0,
          c: 0,
        };
        h.fn(q, w, p, h.out);
        let ease = 0;
        at2.forEach((_, a2) => {
          const J = new Float64Array(n);
          const z = new Float64Array(n);
          deps.forEach((i, j) => (J[i] = -h.out[at2.length * (1 + j) + a2]));
          if (gaussian(MM.slice(), J, z, n))
            ease = Math.max(ease, -z.reduce((s, v, i) => s + v * J[i], 0));
        });
        if (!(ease > 0)) continue;
        h.k = (30 * 30) / ease;
        h.c = (2 * 30) / ease;
        hands.push(h);
      }
      return hands;
    };
    const handle = (q, w, r, tell) => {
      let power = 0;
      for (const h of hands) {
        const m2 = h.to.length;
        h.fn(q, w, p, h.out);
        const far = Math.hypot(...h.to.map((x, a2) => x - h.out[a2]));
        const near2 = far > 0.2 ? 0.2 / far : 1;
        for (let a2 = 0; a2 < m2; a2++) {
          let v = 0;
          h.deps.forEach((i, j) => (v += h.out[m2 * (1 + j) + a2] * w[i]));
          const F2 = h.k * (h.to[a2] - h.out[a2]) * near2 - h.c * v;
          power += F2 * v;
          tell?.(h, a2, F2);
          if (r)
            h.deps.forEach((i, j) => (r[i] -= h.out[m2 * (1 + j) + a2] * F2));
        }
      }
      return power;
    };
    const quiet = { on: false, touch: false };
    const dyn = (q, w, MM, r) => {
      MM.fill(0);
      dynFn(q, w, p, MM, r);
      if (ext.on)
        for (let i = 0; i < n; i++) {
          MM[i * n + i] += ext.m[i];
          r[i] += ext.b[i] * w[i] - ext.f[i];
        }
      if (mags.length) magnets(q, r);
      if (edges.length) edgesF(q, w, r);
      if (hands.length) handle(q, w, r);
      if (body.length) bodies(q, w, r);
      if (ropeList.length && !quiet.on) ropesF(q, w, r);
      if (anyTouch && !quiet.on && !quiet.touch) touchF(q, w, r);
      if (anyResist) resistF(q, w, r);
    };
    let whole = false;
    const solveFor = (b, z) => {
      if (whole) return gaussian(M2, b, z, n);
      for (const t of triangles) t.solve(M2, b, z, L);
      return true;
    };
    const accel2 = (q, w, z) => {
      dyn(q, w, M2, rest);
      if (sys.locked.length) lock(M2, rest);
      if (awake && calm.held.length) lock(M2, rest, calm.held);
      whole = false;
      for (const t of triangles)
        if (!t.both(M2, rest, z, L)) {
          whole = true;
          if (!gaussian(M2, rest, z, n)) return !(ext.stuck = true);
          break;
        }
      if (dry.length && !quiet.on) rub2(q, w, z);
      return true;
    };
    const rubbed = {
      q: new Float64Array(n).fill(NaN),
      w: new Float64Array(n),
      F: [],
      mode: [],
      z: new Float64Array(n),
    };
    const ways2 = dry.map((s) => {
      const a2 = new Float64Array(n);
      a2[s.i] -= s.reach;
      for (const j of s.minus) a2[j] += s.reach * (s.share ?? 1);
      for (const i of sys.locked) a2[i] = 0;
      return a2;
    });
    const swept = dry.map(() => new Float64Array(n));
    const modeOf = (k, w) => mode[k] ?? restOr(slip(FA, dry[k], w), 1e-7);
    const restOr = (v, still) => (Math.abs(v) <= still ? 0 : Math.sign(v));
    const dryScratch = dryRoom(dry.length);
    const modes2 = new Float64Array(dry.length);
    const rub2 = (q, w, z) => {
      dry.forEach((_, k) => solveFor(ways2[k], swept[k]));
      loadFn(q, w, p, loadOut);
      for (let k = 0; k < dry.length; k++) modes2[k] = modeOf(k, w);
      rubbed.F = dryNumbers(
        dry,
        modes2,
        loadOut,
        loadAt,
        swept,
        z,
        w,
        dryScratch
      );
      rubbed.q.set(q);
      rubbed.w.set(w);
      rubbed.z.set(z);
      rubbed.mode = mode.slice();
    };
    const rubLoss = (q, w) => {
      if (!dry.length) return 0;
      let same = true;
      for (let i = 0; same && i < n; i++)
        same = rubbed.q[i] === q[i] && rubbed.w[i] === w[i];
      if (!same || mode.some((m2, k) => m2 !== rubbed.mode[k]))
        accel2(q, w, scratch);
      return rubbed.F.reduce(
        (s, [F2], k) => s + (modeOf(k, w) ? F2 * slip(FA, dry[k], w) : 0),
        0
      );
    };
    const scratch = new Float64Array(n);
    const settle = (q, w) => {
      dry.forEach((s, k) => {
        const v = slip(FA, s, w);
        const m2 = mode[k];
        if (m2 === void 0) mode[k] = restOr(v, 1e-7);
        else if (m2 === 0 || m2 * v < -1e-5) mode[k] = restOr(v, 1e-5);
      });
      const tried = /* @__PURE__ */ new Set();
      for (let go = 0; go < 2 * dry.length + 2; go++) {
        if (!accel2(q, w, scratch)) return;
        let worst = -1;
        let over = 1e-10;
        rubbed.F.forEach(([F2, most], k) => {
          if (mode[k] || !(Math.abs(F2) - most > over * (most + 1e-9))) return;
          over = (Math.abs(F2) - most) / (most + 1e-9);
          worst = k;
        });
        if (worst >= 0) {
          mode[worst] = Math.sign(rubbed.F[worst][0]);
          continue;
        }
        const back = dry.findIndex(
          (s, k) =>
            mode[k] &&
            !tried.has(k) &&
            Math.abs(slip(FA, s, w)) < 1e-9 &&
            mode[k] * slip(FA, s, scratch) < -1e-9
        );
        if (back < 0) return;
        tried.add(back);
        mode[back] = 0;
      }
    };
    const stop = (k, w) => {
      const s = dry[k];
      w[s.i] -= slip(FA, s, w) / s.reach;
    };
    const was = { q: new Float64Array(n), w: new Float64Array(n) };
    const glide = (q, w, h) => {
      if (!dry.length) return step(q, w, h);
      let left = h;
      let gain = 0;
      let lost = 0;
      for (let cut = 0; left > 1e-9 * h; cut++) {
        settle(q, w);
        mode.forEach((m3, k) => m3 === 0 && stop(k, w));
        const t0 = clock.t;
        was.q.set(q);
        was.w.set(w);
        const again = (d2) => {
          q.set(was.q);
          w.set(was.w);
          clock.t = t0;
          return step(q, w, d2);
        };
        let [a2, b] = step(q, w, left);
        let first = -1;
        let when = left;
        dry.forEach((s2, k) => {
          const m3 = mode[k];
          if (!m3) return;
          const v0 = m3 * slip(FA, s2, was.w);
          const v1 = m3 * slip(FA, s2, w);
          if (v1 >= 0) return;
          const at2 = v0 > 0 ? (left * v0) / (v0 - v1) : 0;
          if (first < 0 || at2 < when) {
            first = k;
            when = at2;
          }
        });
        if (first < 0 || cut > 40) return [gain + a2, lost + b];
        const s = dry[first];
        const m2 = mode[first];
        const speed = () => m2 * slip(FA, s, w);
        let lo = 0;
        let hi = left;
        let flo = m2 * slip(FA, s, was.w);
        let fhi = speed();
        if (flo > 1e-9) {
          for (let i = 0; i < 40; i++) {
            when = (lo * fhi - hi * flo) / (fhi - flo);
            [a2, b] = again(when);
            const f = speed();
            if (Math.abs(f) < 1e-12 || hi - lo < 1e-15) break;
            if (f > 0) {
              lo = when;
              flo = f;
              fhi /= 2;
            } else {
              hi = when;
              fhi = f;
              flo /= 2;
            }
          }
          stop(first, w);
          mode[first] = 0;
          gain += a2;
          lost += b;
          left -= when;
        } else {
          q.set(was.q);
          w.set(was.w);
          clock.t = t0;
          stop(first, w);
          mode[first] = 0;
          const d2 = Math.min(left, h / 16);
          [a2, b] = step(q, w, d2);
          gain += a2;
          lost += b;
          left -= d2;
        }
      }
      return [gain, lost];
    };
    const auxOut = new Float64Array(3);
    const aux = (q, w, out, energy = true) => {
      if (energy) auxFn(q, w, p, out);
      else lossFn(q, w, p, out);
      if (ext.on)
        for (let i = 0; i < n; i++) {
          out[0] += (ext.m[i] * w[i] * w[i]) / 2;
          out[1] += (ext.b[i] * w[i] * w[i]) / 2;
          out[2] += ext.f[i] * w[i];
        }
      if (hands.length) out[2] += handle(q, w, null);
      if (energy && mags.length) out[0] += magnets(q, null);
      if (energy && edges.length) out[0] += edgesF(q, null, null);
      if (body.length) {
        const [U, lost] = bodies(q, w, null);
        out[0] += U;
        out[1] += lost / 2;
      }
      if (ropeList.length) {
        const [U, Dr] = ropesF(q, w, null);
        out[0] += U;
        out[1] += Dr;
      }
      if (anyTouch) {
        const [U, lost] = touchF(q, w, null);
        out[0] += U;
        out[1] += lost / 2;
      }
      if (anyResist) {
        const [heat, wind] = resistF(q, w, null);
        out[1] += heat / 2;
        out[2] += wind;
      }
      if (dry.length) out[1] += rubLoss(q, w) / 2;
    };
    const q0 = new Float64Array(n);
    const k1q = new Float64Array(n);
    const k1w = new Float64Array(n);
    const k2q = new Float64Array(n);
    const k2w = new Float64Array(n);
    const k3q = new Float64Array(n);
    const k3w = new Float64Array(n);
    const k4w = new Float64Array(n);
    const tq = new Float64Array(n);
    const tw = new Float64Array(n);
    const rk42 = (q, w, h) => {
      impact.left = 0;
      if (!anyTouch) return glide(q, w, h);
      const k = Math.max(
        1,
        Math.ceil(
          2880 *
            h *
            (impact.near ? (touch.length > 60 ? 8 : 12) : impact.firm ? 4 : 0) -
            1e-6
        )
      );
      impact.near = impact.firm = false;
      impact.h = h;
      let gain = 0;
      let loss = 0;
      calm.lost = 0;
      impact.fast = false;
      for (let i = 0; i < n; i++) if (Math.abs(w[i]) > 60) impact.fast = true;
      if (impact.fast) {
        impact.most = Infinity;
        touchF(q, w, null);
      }
      if (!impact.fast) wake(q, w, h);
      else scan.left = 0;
      held.on = false;
      held.may = true;
      if (impact.most === Infinity)
        for (let i = 0; i < k; i++) {
          const [a2, b] = glide(q, w, h / k);
          gain += a2;
          loss += b;
        }
      else {
        let left = h;
        for (let i = 0; left > 1e-9 * h && i < 4e3; i++) {
          const d2 = Math.min(left, h / k, impact.most);
          impact.most = Infinity;
          const [a2, b] = glide(q, w, d2);
          gain += a2;
          loss += b;
          left -= d2;
        }
        if (left > 1e-9 * h) impact.left = left;
      }
      awake = null;
      scan.q.set(q);
      impact.fast = false;
      held.may = held.on = false;
      return [gain, loss + calm.lost];
    };
    const smooth = !anyTouch && !anyResist && !dry.length && !ropeList.length;
    const end = {
      t: NaN,
      pin: 0,
      loss: 0,
      q: new Float64Array(n),
      w: new Float64Array(n),
      k: new Float64Array(n),
      p: new Float64Array(p.length),
    };
    const known2 = (q, w, t) => {
      if (end.t !== t || ext.on || hands.length || sys.locked.length)
        return false;
      for (let i = 0; i < n; i++)
        if (end.q[i] !== q[i] || end.w[i] !== w[i]) return false;
      for (let i = 0; i < p.length; i++) if (end.p[i] !== p[i]) return false;
      return true;
    };
    const step = (q, w, h) => {
      const t0 = clock.t;
      setTime(t0);
      const again = smooth && known2(q, w, t0);
      q0.set(q);
      k1q.set(w);
      if (again) k1w.set(end.k);
      else {
        accel2(q, w, k1w);
        aux(q, w, auxOut, false);
        end.pin = auxOut[2];
        end.loss = 2 * auxOut[1];
      }
      const pin1 = end.pin;
      const loss1 = end.loss;
      for (let i = 0; i < n; i++) {
        tq[i] = q[i] + (h / 2) * w[i];
        tw[i] = w[i] + (h / 2) * k1w[i];
      }
      k2q.set(tw);
      setTime(t0 + h / 2);
      accel2(tq, tw, k2w);
      for (let i = 0; i < n; i++) {
        tq[i] = q[i] + (h / 2) * k2q[i];
        tw[i] = w[i] + (h / 2) * k2w[i];
      }
      k3q.set(tw);
      accel2(tq, tw, k3w);
      for (let i = 0; i < n; i++) {
        tq[i] = q[i] + h * k3q[i];
        tw[i] = w[i] + h * k3w[i];
      }
      clock.t = t0 + h;
      setTime(clock.t);
      accel2(tq, tw, k4w);
      for (let i = 0; i < n; i++) {
        q[i] += (h / 6) * (k1q[i] + 2 * k2q[i] + 2 * k3q[i] + tw[i]);
        w[i] += (h / 6) * (k1w[i] + 2 * k2w[i] + 2 * k3w[i] + k4w[i]);
      }
      accel2(q, w, k4w);
      aux(q, w, auxOut, false);
      const pin2 = auxOut[2];
      const loss2 = 2 * auxOut[1];
      end.t = NaN;
      if (smooth && !ext.on && !hands.length && !sys.locked.length) {
        end.t = clock.t;
        end.q.set(q);
        end.w.set(w);
        end.p.set(p);
        end.k.set(k4w);
      }
      end.pin = pin2;
      end.loss = loss2;
      for (let i = 0; i < n; i++) {
        tq[i] = (q0[i] + q[i]) / 2 + (h / 8) * (k1q[i] - w[i]);
        tw[i] = (k1q[i] + w[i]) / 2 + (h / 8) * (k1w[i] - k4w[i]);
      }
      setTime(t0 + h / 2);
      aux(tq, tw, auxOut, false);
      setTime(clock.t);
      return [
        (h / 6) * (pin1 + 4 * auxOut[2] + pin2),
        (h / 6) * (loss1 + 8 * auxOut[1] + loss2),
      ];
    };
    const later = (make) => {
      let f = null;
      return (q, w) => (f ??= make())(q, w);
    };
    const ddDynFn = later(() =>
      ddMany(sys, [...upper, ...sys.rest, ...sys.force], pdd)
    );
    const ddAuxFn = later(() => ddMany(sys, [E, sys.D, pin], pdd));
    const ddMagFn = later(() => ddMany(sys, magExprs, pdd));
    const ddEdgeFn = later(() => ddMany(sys, edgeExprs, pdd));
    const ddRopeFn = later(() => ddMany(sys, ropeExprs, pdd));
    const ropesD = (q, w, g) => {
      if (!ropeList.length) return [ZERO, ZERO];
      return ropeTerms(DA, ddRopeFn(q, q), q, w, g, null);
    };
    const ddTouchFn = later(() => ddMany(sys, touch.flatMap(touchOf), pdd));
    const ddAirFn = later(() => ddMany(sys, airExprs, pdd));
    const resistD = (q, w, g) => airTerms(DA, sys.air, ddAirFn(q, q), w, g);
    const ddLoadFn = later(() => ddMany(sys, loadExprs, pdd));
    const ddRub = (q, w, z, solve2) =>
      dryForces(
        DA,
        dry,
        dry.map((_, k) => mode[k] ?? 0),
        loadsOf(loadExprs.length ? ddLoadFn(q, w) : []),
        ways2.map((a2) => solve2(Array.from(a2, (x) => [-x, 0]))),
        z,
        w
      );
    const ddDry = {
      any: dry.length > 0,
      settle,
      act: (q, w, z, solve2) =>
        ddRub(q, w, z, solve2).reduce(
          (s, [F2], k) => (mode[k] ? add(s, mul(F2, slip(DA, dry[k], w))) : s),
          ZERO
        ),
      room: (q, w, z, solve2) =>
        ddRub(q, w, z, solve2).map(([F2, most], k) =>
          mode[k] ? mulN(slip(DA, dry[k], w), mode[k]) : sub(most, abs(F2))
        ),
      turn(k, w) {
        if (!mode[k]) {
          mode[k] = Math.sign(rubbed.F[k][0]) || 1;
          return;
        }
        mode[k] = 0;
        const s = dry[k];
        w[s.i] = s.minus.reduce(
          (v, j) => add(v, mul(fromDecimal(s.share ?? 1), w[j])),
          ZERO
        );
      },
    };
    const touchD = (q, w, g) => {
      measure(Float64Array.from(q, (x) => x[0]));
      return touchTerms(
        DA,
        contactTerms(DA, touch, touch.length ? ddTouchFn(q, q) : [], w, g),
        q,
        w,
        g
      );
    };
    const magKD = mags.map((m2) =>
      mul(
        mul(
          m2.o.kind === "coulomb" ? fromDecimal(KE) : frac(1, 1e7),
          fromDecimal(m2.o.mu[0])
        ),
        fromDecimal(m2.o.mu[1])
      )
    );
    const ddMagnets = (q, g) =>
      mags.length ? pairTerms(DA, ddMagFn(q, q), magKD, q, g) : ZERO;
    const ddEdges = (q, w, g) =>
      edges.length ? edgeTerms(DA, ddEdgeFn(q, q), w, g) : ZERO;
    const ddDyn = (q, w) => {
      const out = ddDynFn(q, w);
      const MM = Array.from({ length: n }, () => new Array(n));
      upIdx.forEach(([i, j], k) => (MM[i][j] = MM[j][i] = out[k]));
      const r = out.slice(upper.length, upper.length + n);
      const force = out.slice(upper.length + n);
      if (mags.length) ddMagnets(q, r);
      if (edges.length) ddEdges(q, w, r);
      if (ropeList.length) ropesD(q, w, r);
      if (anyTouch) touchD(q, w, r);
      if (anyResist) resistD(q, w, r);
      for (const i of sys.locked) {
        for (let j = 0; j < n; j++) MM[i][j] = MM[j][i] = i === j ? ONE : ZERO;
        r[i] = ZERO;
      }
      return { M: MM, rest: r, force };
    };
    const ddAux = (q, w) => {
      const [EE, DDv, P2] = ddAuxFn(q, w);
      let [Ur, Dr] = ropesD(q, w, null);
      if (anyTouch) {
        const [U, lost] = touchD(q, w, null);
        Ur = add(Ur, U);
        Dr = add(Dr, mulN(lost, 0.5));
      }
      let put2 = P2;
      if (anyResist) {
        const [heat, wind] = resistD(q, w, null);
        Dr = add(Dr, mulN(heat, 0.5));
        put2 = add(put2, wind);
      }
      return {
        E: add(
          add(mags.length ? add(EE, ddMagnets(q, null)) : EE, Ur),
          ddEdges(q, null, null)
        ),
        D: add(DDv, Dr),
        pin: put2,
      };
    };
    let jacFn = null;
    const ddRestJac = (q) => {
      if (!jacFn)
        jacFn = ddMany(
          sys,
          sys.rest.flatMap((r) => sys.coords.map((c) => dq(r, c))),
          pdd
        );
      const W = q.map(() => ZERO);
      const flat = jacFn(q, W);
      const J = Array.from({ length: n }, (_, i) =>
        flat.slice(i * n, i * n + n)
      );
      if (mags.length || edges.length || ropeList.length || anyTouch) {
        const grad = (qq) => {
          const g = qq.map(() => ZERO);
          if (mags.length) ddMagnets(qq, g);
          if (edges.length) ddEdges(qq, null, g);
          if (ropeList.length) ropesD(qq, null, g);
          if (anyTouch) touchD(qq, null, g);
          return g;
        };
        const deps = new Set(
          [
            ...mags.flatMap((m2) => [...m2.o.deps, ...m2.o.angA, ...m2.o.angB]),
            ...edges.flatMap((e) => e.deps),
            ...ropeList.flatMap((r) => r.o.deps),
            ...touch.flatMap((s) => s.deps),
            ...winches.flatMap((s) => [s.xa, s.ya, s.xb, s.yb, s.th]),
          ].filter((i) => i >= 0)
        );
        for (const j of deps) {
          const cd = (h2) => {
            const a2 = q.slice();
            const b = q.slice();
            a2[j] = add(a2[j], [h2, 0]);
            b[j] = sub(b[j], [h2, 0]);
            const ga = grad(a2);
            const gb = grad(b);
            return ga.map((v, i) => div(sub(v, gb[i]), [2 * h2, 0]));
          };
          const h = 1e-4;
          const A2 = cd(h);
          const B = cd(h / 2);
          const C = cd(h / 4);
          for (let i = 0; i < n; i++) {
            const R1 = div(sub(mulN(B[i], 4), A2[i]), [3, 0]);
            const R2 = div(sub(mulN(C[i], 4), B[i]), [3, 0]);
            const R = div(sub(mulN(R2, 16), R1), [15, 0]);
            J[i][j] = add(J[i][j], R);
          }
        }
      }
      return J;
    };
    return {
      n,
      np: p.length,
      dyn,
      aux,
      forces: (q, w, out) => forceFn(q, w, p, out),
      magnetU: (q) => magnets(q, null),
      moments,
      ropes: (q, w) => {
        const out = [];
        ropesF(q, w, null, out);
        return out;
      },
      winches: (q, w) =>
        winches.map((s) => {
          const v = {};
          winchTerms(FA, s, q, w, null, v);
          return v;
        }),
      shares,
      accel(q, w, z) {
        if (dry.length) settle(q, w);
        return accel2(q, w, z);
      },
      rubs(q, w) {
        if (!dry.length) return [];
        settle(q, w);
        accel2(q, w, scratch);
        return dry.map((s, k) => ({
          part: s.part,
          F: rubbed.F[k][0],
          most: rubbed.F[k][1],
          N: s.load ? rubbed.F[k][2] : NaN,
          holds: !mode[k],
        }));
      },
      slides(q, w) {
        const out = [];
        const { near: close, firm, most } = impact;
        const { U, lost } = pressed;
        if (touch.length) {
          pressed.told = (s, _x, _y, fx2, fy2, W) => {
            const F2 = Math.hypot(fx2, fy2);
            if (F2 > 0 && W > 0)
              out.push({
                part: s.part,
                on: s.way?.on ?? s.other,
                v: W / F2,
                W,
              });
          };
          const near2 = around2(q);
          for (const i of near2.i) fill2(i, q);
          contactNumbers(near2.list, touchOut, w, null, near2.at);
          pressed.told = null;
        }
        if (dry.length) {
          const was2 = mode.slice();
          settle(q, w);
          accel2(q, w, scratch);
          dry.forEach((s, k) => {
            const v = Math.abs(slip(FA, s, w));
            const W = Math.abs(rubbed.F[k][0]) * v;
            if (mode[k] && W > 0) out.push({ part: s.part, v, W });
          });
          was2.forEach((m2, k) => (mode[k] = m2));
        }
        Object.assign(impact, { near: close, firm, most });
        Object.assign(pressed, { U, lost });
        return out;
      },
      loosen() {
        mode.fill(void 0);
        for (const r of ropeList) for (const nd of r.R.nodes) nd.turn = nd.wrap;
      },
      pushes(q, w) {
        const out = [];
        if (touch.length) {
          pressed.told = (s, x, y, fx2, fy2) => {
            const { way = {} } = s;
            const id = way.id ?? s.part;
            const a2 =
              (way.turn ?? []).reduce((t, i) => t + q[i], 0) +
              ((way.quarter ?? 0) * Math.PI) / 2;
            const [si, co] = [Math.sin(a2), Math.cos(a2)];
            const k = way.sign ?? 1;
            for (const [kind, X, Y] of [
              ["touch", x, y],
              ["grip", fx2, fy2],
            ]) {
              if (!X && !Y) continue;
              const F2 = [k * (co * X - si * Y), k * (si * X + co * Y)];
              out.push({ id, kind, with: way.on ?? s.other, F: F2 });
              if (way.on)
                out.push({ id: way.on, kind, with: id, F: [-F2[0], -F2[1]] });
            }
          };
          const near2 = around2(q);
          for (const i of near2.i) fill2(i, q);
          contactNumbers(near2.list, touchOut, w, null, near2.at);
          pressed.told = null;
        }
        if (sys.air.length) {
          airFn(q, q, p, airOut);
          let at2 = 0;
          for (const s of sys.air) {
            let vx = 0;
            let vy = 0;
            s.deps.forEach((j, k) => {
              vx += airOut[at2 + 2 * k] * w[j];
              vy += airOut[at2 + 2 * k + 1] * w[j];
            });
            at2 += 2 * s.deps.length;
            vx -= s.wind + (s.gust?.[0] ?? 0);
            vy -= s.gust?.[1] ?? 0;
            const c = (s.share ?? 1) * (s.lin + s.quad * Math.hypot(vx, vy));
            out.push({ id: s.part, kind: "air", F: [-c * vx, -c * vy] });
          }
        }
        return out;
      },
      rk4: rk42,
      p,
      pdd,
      sys,
      touching: (q) => touch.length > 0 && touchPress(q) > 0,
      clock,
      ext,
      hold,
      grips(q, w) {
        if (!hands.length) return [];
        const out = hands.map((h) => ({ on: h.on, F: h.to.map(() => 0) }));
        handle(q, w, null, (h, a2, F2) => (out[hands.indexOf(h)].F[a2] = F2));
        return out;
      },
      setTime,
      quiet,
      smooth,
      ddSetTime,
      ddDyn,
      ddAux,
      ddDry,
      ddRestJac,
    };
  }
  function triangular(n, places, keep) {
    const near2 = Array.from({ length: n }, () => /* @__PURE__ */ new Set());
    for (const [a2, b] of places) {
      near2[a2].add(b);
      near2[b].add(a2);
    }
    const seen = /* @__PURE__ */ new Set();
    const out = [];
    let made = [];
    let long = 0;
    const args = ["M", "b", "z", "L"];
    const flush = () => {
      if (!made.length) return;
      const [both, solve2] = [0, 1].map((k) =>
        made.map((m2) => `{${m2[k]}}`).join("\n")
      );
      out.push({
        both: new Function(
          ...args,
          `${both}
return true;`
        ),
        solve: new Function(...args, solve2),
      });
      made = [];
      long = 0;
    };
    for (let i = 0; i < n; i++) {
      if (seen.has(i)) continue;
      const mine = [i];
      seen.add(i);
      for (const a2 of mine)
        for (const b of near2[a2])
          if (!seen.has(b)) {
            seen.add(b);
            mine.push(b);
          }
      mine.sort((a2, b) => a2 - b);
      if (mine.length > WRITTEN) {
        out.push(looped(n, mine));
        continue;
      }
      const code = writtenOut(n, mine, near2, keep);
      if (long && long + code[0].length > 6e3) flush();
      made.push(code);
      long += code[0].length;
    }
    flush();
    return out;
  }
  var WRITTEN = 24;
  function writtenOut(n, of, near2, keep) {
    const m2 = of.length;
    const full = of.map((a2) => of.map((b) => near2[a2].has(b)));
    for (let k = 0; k < m2; k++)
      for (let i = k + 1; i < m2; i++)
        if (full[i][k]) {
          for (let j = k + 1; j < i; j++) if (full[j][k]) full[i][j] = true;
        }
    const factor = [];
    for (let i = 0; i < m2; i++) {
      for (let j = 0; j < i; j++) {
        if (!full[i][j]) continue;
        let sum2 = near2[of[i]].has(of[j]) ? `M[${of[i] * n + of[j]}]` : "0";
        for (let k = 0; k < j; k++)
          if (full[i][k] && full[j][k]) sum2 += `-u${i}_${k}*l${j}_${k}`;
        factor.push(`const u${i}_${j}=${sum2},l${i}_${j}=u${i}_${j}*d${j};`);
        if (keep) factor.push(`L[${of[i] * n + of[j]}]=l${i}_${j};`);
      }
      let sum = `M[${of[i] * n + of[i]}]`;
      for (let k = 0; k < i; k++)
        if (full[i][k]) sum += `-u${i}_${k}*l${i}_${k}`;
      factor.push(
        `const p${i}=${sum};if(!(p${i}>0))return false;const d${i}=1/p${i};`
      );
      if (keep) factor.push(`L[${of[i] * n + of[i]}]=d${i};`);
    }
    const back = (l, d2) => {
      const lines = [];
      for (let i = 0; i < m2; i++) {
        let sum = `-b[${of[i]}]`;
        for (let k = 0; k < i; k++) if (full[i][k]) sum += `-${l(i, k)}*y${k}`;
        lines.push(`const y${i}=${sum};`);
      }
      for (let i = m2 - 1; i >= 0; i--) {
        let sum = `y${i}*${d2(i)}`;
        for (let k = i + 1; k < m2; k++)
          if (full[k][i]) sum += `-${l(k, i)}*x${k}`;
        lines.push(`const x${i}=${sum};z[${of[i]}]=x${i};`);
      }
      return lines;
    };
    return [
      [
        ...factor,
        ...back(
          (i, j) => `l${i}_${j}`,
          (i) => `d${i}`
        ),
      ].join(""),
      back(
        (i, j) => `L[${of[i] * n + of[j]}]`,
        (i) => `L[${of[i] * n + of[i]}]`
      ).join(""),
    ];
  }
  function looped(n, of) {
    const m2 = of.length;
    const y = new Float64Array(m2);
    const solve2 = (_M, b, z, L) => {
      for (let i = 0; i < m2; i++) {
        let s = -b[of[i]];
        for (let k = 0; k < i; k++) s -= L[of[i] * n + of[k]] * y[k];
        y[i] = s / L[of[i] * n + of[i]];
      }
      for (let i = m2 - 1; i >= 0; i--) {
        const s = (y[i] /= L[of[i] * n + of[i]]);
        for (let k = 0; k < i; k++) y[k] -= L[of[i] * n + of[k]] * s;
        z[of[i]] = s;
      }
    };
    return {
      solve: solve2,
      both(M2, b, z, L) {
        for (let i = 0; i < m2; i++)
          for (let j = 0; j <= i; j++) {
            let s = M2[of[i] * n + of[j]];
            for (let k = 0; k < j; k++)
              s -= L[of[i] * n + of[k]] * L[of[j] * n + of[k]];
            if (i > j) L[of[i] * n + of[j]] = s / L[of[j] * n + of[j]];
            else if (s > 0) L[of[i] * n + of[i]] = Math.sqrt(s);
            else return false;
          }
        solve2(M2, b, z, L);
        return true;
      },
    };
  }
  function gaussian(M2, rest, z, n) {
    const A2 = Array.from({ length: n }, (_, i) =>
      Array.from(M2.subarray(i * n, i * n + n))
    );
    const b = Array.from(rest, (v) => -v);
    for (let i = 0; i < n; i++) {
      let piv = i;
      for (let r = i + 1; r < n; r++)
        if (Math.abs(A2[r][i]) > Math.abs(A2[piv][i])) piv = r;
      if (Math.abs(A2[piv][i]) < 1e-14) {
        z.fill(0);
        return false;
      }
      [A2[i], A2[piv]] = [A2[piv], A2[i]];
      [b[i], b[piv]] = [b[piv], b[i]];
      for (let r = i + 1; r < n; r++) {
        const f = A2[r][i] / A2[i][i];
        for (let c = i; c < n; c++) A2[r][c] -= f * A2[i][c];
        b[r] -= f * b[i];
      }
    }
    for (let i = n - 1; i >= 0; i--) {
      let s = b[i];
      for (let c = i + 1; c < n; c++) s -= A2[i][c] * z[c];
      z[i] = s / A2[i][i];
    }
    return true;
  }
  var ddCholeskySolve = (A2, b) => ddFactor(A2)?.(b) ?? null;
  function ddFactor(A2) {
    const n = A2.length;
    const L = Array.from({ length: n }, () => new Array(n).fill(ZERO));
    for (let i = 0; i < n; i++)
      for (let j = 0; j <= i; j++) {
        let s = A2[i][j];
        for (let k = 0; k < j; k++) s = sub(s, mul(L[i][k], L[j][k]));
        if (i === j) {
          if (!(s[0] > 0)) return null;
          L[i][i] = sqrt(s);
        } else L[i][j] = div(s, L[j][j]);
      }
    return (b) => {
      const y = new Array(n);
      for (let i = 0; i < n; i++) {
        let s = b[i];
        for (let k = 0; k < i; k++) s = sub(s, mul(L[i][k], y[k]));
        y[i] = div(s, L[i][i]);
      }
      const x = new Array(n);
      for (let i = n - 1; i >= 0; i--) {
        let s = y[i];
        for (let k = i + 1; k < n; k++) s = sub(s, mul(L[k][i], x[k]));
        x[i] = div(s, L[i][i]);
      }
      return x;
    };
  }
  function ddField(P2) {
    const { n } = P2;
    return (y) => {
      const q = y.slice(0, n);
      const w = y.slice(n, 2 * n);
      if (y.length > 2 * n + 2) P2.ddSetTime(y[2 * n + 2]);
      const { M: M2, rest } = P2.ddDyn(q, w);
      const solve2 = ddFactor(M2);
      const z = solve2?.(rest.map(neg));
      if (!z)
        throw new Error(
          "some coordinate has no mass to move here, so its acceleration has no value. Give the part some mass."
        );
      const { D: Dv, pin } = P2.ddAux(q, w);
      let lost = mulN(Dv, 2);
      if (P2.ddDry.any) lost = add(lost, P2.ddDry.act(q, w, z, solve2));
      const out = [...w, ...z, pin, lost];
      if (y.length > 2 * n + 2) out.push(ONE);
      return out;
    };
  }
  function ddGBS(P2, y0, T, tol, onProgress, H0 = 0.02) {
    const f = ddField(P2);
    const seq = [2, 4, 6, 8, 10, 12, 14, 16];
    const K = seq.length - 1;
    let y = y0.slice();
    let t = ZERO;
    const TT = [T, 0];
    let H = Math.min(H0, T);
    let steps = 0;
    let evals = 0;
    const m2 = y.length;
    const large = (Hdd) => {
      const tab = [];
      const f0 = f(y);
      evals++;
      for (let k = 0; k <= K; k++) {
        const nk = seq[k];
        const h = div(Hdd, [nk, 0]);
        let zPrev = y.slice();
        let zCur = y.map((v, i) => add(v, mul(h, f0[i])));
        for (let j = 1; j < nk; j++) {
          const fz = f(zCur);
          evals++;
          const zNext = zPrev.map((v, i) => add(v, mulN(mul(h, fz[i]), 2)));
          zPrev = zCur;
          zCur = zNext;
        }
        const fe = f(zCur);
        evals++;
        const row = [
          zCur.map((v, i) => mulN(add(add(v, zPrev[i]), mul(h, fe[i])), 0.5)),
        ];
        for (let j = 1; j <= k; j++) {
          const ratio = (seq[k] / seq[k - j]) ** 2 - 1;
          const above = tab[k - 1][j - 1];
          row.push(
            row[j - 1].map((v, i) => add(v, div(sub(v, above[i]), [ratio, 0])))
          );
        }
        tab.push(row);
      }
      const a2 = tab[K][K];
      const b = tab[K][K - 1];
      let err = 0;
      for (let i = 0; i < m2; i++) {
        const scale2 = Math.max(1, Math.abs(a2[i][0]));
        err = Math.max(err, Math.abs(toNumber(sub(a2[i], b[i]))) / scale2);
      }
      return { a: a2, err };
    };
    const { n } = P2;
    const dry = P2.ddDry;
    const parted = (y2) => [y2.slice(0, n), y2.slice(n, 2 * n)];
    const room = (y2) => {
      const [q, w] = parted(y2);
      const { M: M2, rest } = P2.ddDyn(q, w);
      const solve2 = ddFactor(M2);
      return dry.room(q, w, solve2(rest.map(neg)), solve2);
    };
    const settle = () => {
      const [q, w] = parted(y);
      dry.settle(
        Float64Array.from(q, toNumber),
        Float64Array.from(w, toNumber)
      );
    };
    if (dry.any) {
      P2.loosen();
      settle();
    }
    const corner = (Hdd, end) => {
      const r0 = room(y).map(toNumber);
      const r1 = room(end).map(toNumber);
      let k = -1;
      let soonest = Infinity;
      r1.forEach((v, i) => {
        const at3 = Math.max(0, r0[i]) / (Math.max(0, r0[i]) - v);
        if (v < -1e-24 && at3 < soonest) [k, soonest] = [i, at3];
      });
      if (k < 0) return null;
      let lo = ZERO;
      let hi = Hdd;
      let flo = room(y)[k];
      let fhi = room(end)[k];
      let at2 = Hdd;
      let s = end;
      if (!(flo[0] > 1e-24)) return null;
      for (let i = 0; i < 60; i++) {
        at2 = div(sub(mul(lo, fhi), mul(hi, flo)), sub(fhi, flo));
        s = large(at2).a;
        const v = room(s)[k];
        if (Math.abs(v[0]) < 1e-27 || sub(hi, lo)[0] < 1e-29) break;
        if (v[0] > 0) {
          lo = at2;
          flo = v;
          fhi = mulN(fhi, 0.5);
        } else {
          hi = at2;
          fhi = v;
          flo = mulN(flo, 0.5);
        }
      }
      return [at2, s, k];
    };
    while (sub(TT, t)[0] > 0) {
      const left = sub(TT, t);
      const last = H >= toNumber(left);
      const Hdd = last ? left : [H, 0];
      const { a: a2, err } = large(Hdd);
      const grow = Math.min(
        2,
        Math.max(
          0.2,
          0.85 * Math.pow(tol / Math.max(err, 1e-300), 1 / (2 * K + 1))
        )
      );
      if (err <= tol) {
        const cut = dry.any && corner(Hdd, a2);
        if (cut) {
          y = cut[1];
          const w = y.slice(n, 2 * n);
          dry.turn(cut[2], w);
          w.forEach((v, i) => (y[n + i] = v));
          t = add(t, cut[0]);
          steps++;
          settle();
          continue;
        }
        y = a2;
        t = last ? TT : add(t, Hdd);
        steps++;
      }
      H = toNumber(Hdd) * grow;
      if (onProgress) onProgress(toNumber(t));
      if (H < 1e-9)
        throw new Error(
          `at ${toNumber(t).toFixed(4)} s something is hit or lets go. The force has a corner there, and no method this precise can step across one. Run a shorter time to end just before it.`
        );
    }
    return { y, steps, evals };
  }
  function ddRest(P2, q0) {
    const { n } = P2;
    let q = Array.from(q0, (v) => [v, 0]);
    const W = q.map(() => ZERO);
    let residual = Infinity;
    for (let it = 0; it < 12; it++) {
      const r = P2.ddDyn(q, W).rest;
      residual = Math.max(...r.map((v) => Math.abs(toNumber(v))));
      if (residual < 1e-30) break;
      const J = P2.ddRestJac(q);
      const JtJ = Array.from({ length: n }, (_, a2) =>
        Array.from({ length: n }, (_2, b) => {
          let s = a2 === b ? [1e-40, 0] : ZERO;
          for (let i = 0; i < n; i++) s = add(s, mul(J[i][a2], J[i][b]));
          return s;
        })
      );
      const Jtr = Array.from({ length: n }, (_, a2) => {
        let s = ZERO;
        for (let i = 0; i < n; i++) s = sub(s, mul(J[i][a2], r[i]));
        return s;
      });
      const step = ddCholeskySolve(JtJ, Jtr);
      if (!step) return null;
      q = q.map((v, i) => add(v, step[i]));
    }
    return residual < 1e-24 ? { q, residual } : null;
  }
  function ddModes(P2, q) {
    const { n } = P2;
    const W = q.map(() => ZERO);
    const { M: M2 } = P2.ddDyn(q, W);
    const K = P2.ddRestJac(q);
    const L = Array.from({ length: n }, () => new Array(n).fill(ZERO));
    for (let i = 0; i < n; i++)
      for (let j = 0; j <= i; j++) {
        let s = M2[i][j];
        for (let k = 0; k < j; k++) s = sub(s, mul(L[i][k], L[j][k]));
        if (i === j) {
          if (!(s[0] > 0)) return null;
          L[i][i] = sqrt(s);
        } else L[i][j] = div(s, L[j][j]);
      }
    const Li = Array.from({ length: n }, () => new Array(n).fill(ZERO));
    for (let c = 0; c < n; c++)
      for (let i = 0; i < n; i++) {
        let s = i === c ? ONE : ZERO;
        for (let k = 0; k < i; k++) s = sub(s, mul(L[i][k], Li[k][c]));
        Li[i][c] = div(s, L[i][i]);
      }
    const mm = (A2, B) =>
      A2.map((row) =>
        B[0].map((_, j) =>
          row.reduce((s, v, k) => add(s, mul(v, B[k][j])), ZERO)
        )
      );
    const LiT = Li[0].map((_, j) => Li.map((row) => row[j]));
    const S = mm(mm(Li, K), LiT);
    for (let i = 0; i < n; i++)
      for (let j = 0; j < i; j++)
        S[i][j] = S[j][i] = mulN(add(S[i][j], S[j][i]), 0.5);
    for (let sweep = 0; sweep < 60; sweep++) {
      let off2 = 0;
      for (let i = 0; i < n; i++)
        for (let j = i + 1; j < n; j++) off2 += S[i][j][0] ** 2;
      if (off2 < 1e-64) break;
      for (let a2 = 0; a2 < n; a2++)
        for (let b = a2 + 1; b < n; b++) {
          if (Math.abs(S[a2][b][0]) < 1e-40) continue;
          const th = div(sub(S[b][b], S[a2][a2]), mulN(S[a2][b], 2));
          const t = div(
            [Math.sign(th[0] || 1), 0],
            add(abs(th), sqrt(add(mul(th, th), ONE)))
          );
          const c = div(ONE, sqrt(add(mul(t, t), ONE)));
          const s = mul(t, c);
          for (let k = 0; k < n; k++) {
            const x = S[k][a2];
            const y = S[k][b];
            S[k][a2] = sub(mul(c, x), mul(s, y));
            S[k][b] = add(mul(s, x), mul(c, y));
          }
          for (let k = 0; k < n; k++) {
            const x = S[a2][k];
            const y = S[b][k];
            S[a2][k] = sub(mul(c, x), mul(s, y));
            S[b][k] = add(mul(s, x), mul(c, y));
          }
        }
    }
    return S.map((row, i) => row[i]).sort((x, y) => toNumber(sub(x, y)));
  }

  // src/mechanics/stiff.ts
  function fastest(P2, q, w) {
    const J = jacobian(P2, q, w);
    return J ? radius(J) : NaN;
  }
  function stepsFor(P2, q, w) {
    const slack = tighten(P2, q, w);
    const steps = stepsHere(P2, q, w);
    slack();
    return steps;
  }
  function tighten(P2, q, w) {
    const undo = [];
    const ropes = P2.sys.opaque.flatMap((o) => (o.rope ? [o.rope] : []));
    if (ropes.length)
      P2.ropes(q, w).forEach(({ length }, i) => {
        const r = ropes[i];
        const { L0, EA } = r;
        if (r.k !== void 0 || !(length > 0) || length > L0 + 1e-5) return;
        r.L0 = length * (1 - 1e-5) - 1e-5;
        if (!(r.L0 > 0)) r.L0 = L0;
        else r.EA = (EA * r.L0) / L0;
        undo.push(() => Object.assign(r, { L0, EA }));
      });
    if (P2.sys.winches.length)
      P2.winches(q, w).forEach(({ slack }, i) => {
        const { loose } = P2.sys.winches[i];
        const { L0 } = loose;
        if (!(slack > 0)) return;
        loose.L0 = L0 - slack - 1e-5;
        undo.push(() => (loose.L0 = L0));
      });
    return () => undo.forEach((f) => f());
  }
  function stepsHere(P2, q, w) {
    P2.quiet.touch = !P2.smooth && P2.touching(q);
    const J = jacobian(P2, q, w);
    const { n } = P2;
    P2.quiet.touch = false;
    if (!J) return NaN;
    const lasting = (J2) => {
      const swing = Math.sqrt(radius(J2.slice(n).map((r) => r.slice(0, n))));
      return swing * ((swing * 60) / 72e-4) ** 0.2;
    };
    if (P2.smooth) return Math.max(12 * radius(J), lasting(J));
    P2.quiet.on = true;
    const free = jacobian(P2, q, w);
    P2.quiet.on = false;
    return Math.max(6 * radius(J), free ? lasting(free) : NaN);
  }
  function jacobian(P2, q, w) {
    const { n } = P2;
    const m2 = 2 * n;
    const A2 = Array.from({ length: m2 }, () => new Float64Array(m2));
    for (let i = 0; i < n; i++) A2[i][n + i] = 1;
    const up = new Float64Array(n);
    const down = new Float64Array(n);
    const h = 1e-6;
    for (let j = 0; j < m2; j++) {
      const x = [q.slice(), w.slice()];
      const at2 = x[j < n ? 0 : 1];
      const k = j % n;
      const v = at2[k];
      const d2 = Math.max(h, 64 * Number.EPSILON * Math.abs(v));
      const hi = v + d2;
      const lo = v - d2;
      at2[k] = hi;
      if (!P2.accel(x[0], x[1], up)) return null;
      at2[k] = lo;
      if (!P2.accel(x[0], x[1], down)) return null;
      for (let i = 0; i < n; i++) A2[n + i][j] = (up[i] - down[i]) / (hi - lo);
    }
    return A2;
  }
  function radius(A2) {
    const m2 = A2.length;
    if (!m2) return 0;
    let log = 0;
    for (let k = 1; ; k *= 2) {
      const size = Math.max(
        ...A2.map((r) => r.reduce((s, x) => s + Math.abs(x), 0))
      );
      if (!(size > 0)) return size === 0 ? 0 : NaN;
      log += Math.log(size) / k;
      if (k >= 256) return Math.exp(log);
      const B = A2.map((r) => r.map((x) => x / size));
      A2 = B.map((r) => {
        const o = new Float64Array(m2);
        r.forEach((x, i) => {
          if (x) for (let j = 0; j < m2; j++) o[j] += x * B[i][j];
        });
        return o;
      });
    }
  }

  // src/mechanics/pulley.ts
  var nearRim = (R, r) => Math.sqrt((R + r) ** 2 - R * R);
  function pulleyRange(p, ground, y = p.props.y, x = p.props.x) {
    const { R, l1, l2, m1, m2 } = p.props;
    const ra = blockSize(m1) / 2;
    const rb = blockSize(m2) / 2;
    const under = (side) =>
      typeof ground === "function"
        ? ground(x + side, y)
        : (ground ?? -Infinity);
    return [
      Math.max(nearRim(R, ra) - l1, under(R) + rb - y + l2),
      // left up, right down
      Math.min(l2 - nearRim(R, rb), y - l1 - ra - under(-R)),
    ];
  }
  var REST = new Float64Array(0);
  var PulleyWatch = class {
    constructor(sys, parts, P2, N, ground, env) {
      this.sys = sys;
      this.parts = parts;
      this.P = P2;
      this.N = N;
      this.ground = ground;
      this.env = env;
      this.seen = false;
      const index = (id, slot) =>
        sys.coords.findIndex((c) => c.part === id && c.slot === slot);
      this.list = parts
        .filter((p) => p.type === "pulley" && !p.loose)
        .map((part) => ({
          part,
          at: index(part.id, "s"),
          carried: part.carried
            ? [index(part.id, "bx"), index(part.id, "by")]
            : null,
          sides: [this.side(part, "a"), this.side(part, "b")],
          was: 0,
          T: 0,
        }));
    }
    get any() {
      return this.list.length > 0;
    }
    /** how hard the left and the right side of this pulley's rope pull */
    tension(id) {
      return this.list.find((p) => p.part.id === id)?.ends;
    }
    /** null where something hangs on it whose pull is not known here */
    side(p, slot) {
      const block = `${p.id}:${slot}`;
      const ids = /* @__PURE__ */ new Set([block]);
      const m2 = slot === "a" ? p.props.m1 : p.props.m2;
      const masses = [[m2, block]];
      let weight = m2 * this.env.g;
      for (let grew = true; grew; ) {
        grew = false;
        for (const x of this.parts) {
          if (ids.has(x.id) || !ids.has(x.parent ?? "")) continue;
          const { m: own = 0, mr = 0, beta, mA } = x.props;
          const plain = x.type === "rod" || x.type === "elastic";
          if (!plain || beta || mA || x.tank) return null;
          ids.add(x.id);
          masses.push([own + mr / 2, x.id], [mr / 2, x.parent]);
          weight += (own + mr) * this.env.g;
          grew = true;
        }
      }
      const tied = this.parts.some(
        (x) =>
          ids.has(x.other ?? "") || (x.path ?? []).some((st) => ids.has(st.id))
      );
      if (tied || this.sys.magnetic.some((x) => ids.has(x.id))) return null;
      const met =
        this.sys.air.some((s) => ids.has(s.part)) ||
        this.sys.contacts.some(
          (c) => ids.has(c.part) || ids.has(c.other ?? "")
        );
      return { ids, masses, weight, met, py: 0, F: 0 };
    }
    /** what pushes it up from outside; `pushes` are those of the contacts and the air */
    pushed(side, pushes, q, w) {
      let F2 = 0;
      for (const x of pushes) if (side.ids.has(x.id)) F2 += x.F[1];
      for (const x of this.P.grips(q, w))
        if (typeof x.on === "string" && side.ids.has(x.on)) F2 += x.F[1];
      return F2;
    }
    step(q, w, h) {
      const { P: P2, N } = this;
      let pushes;
      let out = null;
      for (const p of this.list) {
        const s = q[p.at];
        const v = w[p.at];
        const { Mp, b, R, Tc = 0 } = p.part.props;
        const T = p.sides.map((side) => {
          if (!side) return void 0;
          let py = 0;
          for (const [m2, id] of side.masses)
            if (m2) py += m2 * N.vel.get(id)[1](q, w, REST, N.p);
          if (side.met) pushes ??= P2.pushes(q, w);
          const F2 = this.pushed(side, side.met ? pushes : [], q, w);
          const pull2 = (py - side.py) / h + side.weight - (F2 + side.F) / 2;
          const clear =
            Math.abs(F2 - side.F) <=
            0.2 * Math.max(Math.abs(F2), Math.abs(side.F)) + 1e-3 * side.weight;
          side.py = py;
          side.F = F2;
          return this.seen && clear ? pull2 : void 0;
        });
        const a2 = (v - p.was) / h;
        p.was = v;
        const turn = (Mp / 2) * a2 + b * v + (Tc / R) * Math.sign(v);
        const Ta = T[0] ?? (T[1] === void 0 ? void 0 : T[1] + turn);
        const Tb = T[1] ?? (T[0] === void 0 ? void 0 : T[0] - turn);
        if (Ta !== void 0 && Tb !== void 0) {
          p.T = (Ta + Tb) / 2;
          p.ends = [Ta, Tb];
        }
        if (out) continue;
        const near2 = 2 * Math.abs(v) * h + 1e-5;
        const y = p.carried ? q[p.carried[1]] : p.part.props.y;
        const x = p.carried ? q[p.carried[0]] : p.part.props.x;
        const [lo, hi] = pulleyRange(p.part, this.ground, y, x);
        const hit =
          this.env.collide &&
          ((s >= hi - near2 && v > 0) || (s <= lo + near2 && v < 0));
        if (hit) out = this.letGo(p, "hit", q, w);
        else if (
          Math.min(Ta ?? 0, Tb ?? 0) <
          -1e-9 * (1 + p.part.props.m1 + p.part.props.m2)
        )
          out = this.letGo(p, "slack", q, w);
      }
      this.seen = true;
      return out;
    }
    /** the same instant, told by free blocks instead of the run s */
    letGo({ part, at: at2, carried, T }, why, q, w) {
      const { R, l1, l2 } = part.props;
      const s = q[at2];
      const v = w[at2];
      const axle = carried
        ? {
            x: q[carried[0]],
            y: q[carried[1]],
            vx: w[carried[0]],
            vy: w[carried[1]],
          }
        : { x: part.props.x, y: part.props.y, vx: 0, vy: 0 };
      const { x, y, vx, vy } = axle;
      return {
        part,
        why,
        axle,
        start: {
          xa: { q: x - R, w: vx },
          ya: { q: y - l1 - s, w: vy - v },
          xb: { q: x + R, w: vx },
          yb: { q: y - l2 + s, w: vy + v },
          turn: { q: s / R, w: v / R },
        },
        // stretched as far as it pulled just now
        loose: {
          L0: l1 + l2 + Math.PI * R - Math.max(0, T) / ROPE_K,
          fa: Math.PI,
          fb: 0,
        },
      };
    }
  };

  // src/mechanics/circuit.ts
  var GAMMA = 2 - Math.SQRT2;
  var D = GAMMA / 2;
  var B0 = Math.SQRT2 / 4;
  var LEFT = (3 * GAMMA * GAMMA - 4 * GAMMA + 2) / (6 * (2 - GAMMA));
  var ERR = 5e-6;
  var FINEST = 12;
  var AFTER_SWITCH = 7;
  var VT = 0.025852;
  var ROOM = 300;
  var HOT = 2700;
  var CLOSED = 1e3;
  var OPEN = 1e-12;
  var BREAKS = 3e3;
  var ARC = 25;
  var DIES = 0.05;
  var num2 = (label, unit2, def, min3 = 0) => ({
    label,
    unit: unit2,
    def,
    min: min3,
  });
  var TWO = [
    [-2, 0],
    [2, 0],
  ];
  var THREE = [
    [-2, 0],
    [0, 2],
    [0, -2],
  ];
  var COMPS = {
    battery: {
      name: "Battery",
      pins: TWO,
      letter: "\u03B5",
      props: {
        eps: num2("voltage", "V", 9, -1e6),
        r: num2("internal resistance", "\u03A9", 0.2, 1e-3),
      },
    },
    ac: {
      name: "AC source",
      pins: TWO,
      letter: "\u03B5",
      props: {
        eps: num2("peak voltage", "V", 9),
        f: num2("frequency", "Hz", 1),
        r: num2("internal resistance", "\u03A9", 0.2, 1e-3),
      },
    },
    resistor: {
      name: "Resistor",
      pins: TWO,
      letter: "R",
      props: { R: num2("resistance", "\u03A9", 10, 1e-3) },
    },
    lamp: {
      name: "Lamp",
      pins: TWO,
      letter: "H",
      props: {
        P: num2("rated power", "W", 5, 1e-3),
        V: num2("rated voltage", "V", 9, 0.01),
      },
    },
    fuse: {
      name: "Fuse",
      pins: TWO,
      letter: "F",
      props: { I: num2("rated current", "A", 2, 1e-6) },
    },
    capacitor: {
      name: "Capacitor",
      pins: TWO,
      letter: "C",
      props: {
        C: num2("capacitance", "F", 0.05, 1e-12),
        v0: num2("starting voltage", "V", 0, -1e6),
      },
    },
    inductor: {
      name: "Coil",
      pins: TWO,
      letter: "L",
      props: {
        L: num2("inductance", "H", 1, 1e-9),
        r: num2("wire resistance", "\u03A9", 0.1),
      },
    },
    switch: { name: "Switch", pins: TWO, letter: "S", props: {} },
    button: { name: "Push button", pins: TWO, letter: "S", props: {} },
    relay: {
      name: "Relay",
      // its coil, then the arm, where the arm rests on when pulled, and where it rests otherwise
      pins: [
        [-2, 1],
        [-2, -1],
        [2, 0],
        [2, 1],
        [2, -1],
      ],
      letter: "K",
      props: {
        R: num2("coil resistance", "\u03A9", 50, 1e-3),
        L: num2("coil inductance", "H", 0.5, 1e-9),
        on: num2("pulls in at", "A", 0.05, 1e-9),
        off: num2("lets go at", "A", 0.02),
      },
    },
    diode: {
      name: "Diode",
      pins: TWO,
      letter: "D",
      props: {
        Is: num2("saturation current", "A", 1e-12, 1e-30),
        n: num2("ideality", "", 1, 0.5),
      },
    },
    led: {
      name: "LED",
      pins: TWO,
      letter: "D",
      props: {
        nm: num2("wavelength", "nm", 625, 200),
        I: num2("rated current", "A", 0.02, 1e-6),
      },
    },
    npn: {
      name: "NPN transistor",
      pins: THREE,
      letter: "Q",
      props: {
        beta: num2("current gain", "", 150, 1),
        Is: num2("saturation current", "A", 1e-14, 1e-30),
      },
    },
    nmos: {
      name: "MOSFET",
      pins: THREE,
      letter: "Q",
      props: {
        Vt: num2("threshold", "V", 2, -100),
        k: num2("strength", "A/V\xB2", 0.5, 1e-9),
      },
    },
    ammeter: { name: "Ammeter", pins: TWO, letter: "A", props: {} },
    voltmeter: { name: "Voltmeter", pins: TWO, letter: "V", props: {} },
    motor: {
      name: "Motor",
      pins: TWO,
      letter: "M",
      props: {
        K: num2("motor constant K", "N\xB7m/A", 0.3),
        R: num2("winding resistance", "\u03A9", 1, 1e-3),
        L: num2("winding inductance", "H", 0.01, 1e-9),
        ratio: num2("turns per turn of what it drives", "", 1, -1e4),
        mf: num2("rotor and flywheel: mass", "kg", 0.5, 1e-6),
        rf: num2("rotor and flywheel: radius", "m", 0.1, 1e-4),
        b: num2("bearing friction", "N\xB7m\xB7s", 5e-4),
      },
    },
    earth: { name: "Earth", pins: [[0, 1]], letter: "", props: {} },
    joint: { name: "Joint", pins: [[0, 0]], letter: "", props: {} },
  };
  var isCompType = (type) => Object.prototype.hasOwnProperty.call(COMPS, type);
  var rotorInertia = ({ props }) => (props.mf * props.rf ** 2) / 2;
  var LARGEST = 1e3;
  var Matrix = class {
    constructor(n) {
      this.n = n;
      this.swapped = false;
      this.a = new Float64Array(n * n);
      this.lu = new Float64Array(n * n);
      this.s = new Float64Array(n);
      this.sum = new Float64Array(n);
      this.swap = new Int32Array(n);
    }
    clear() {
      this.a.fill(0);
      this.s.fill(0);
    }
    /** false where there is no answer */
    factor() {
      this.swapped = !this.plainly();
      return !this.swapped || this.swapping();
    }
    plainly() {
      const { n, a: a2, lu, s, sum } = this;
      lu.set(a2);
      sum.set(s);
      for (let i = 0; i < n; i++) {
        const at2 = i * n;
        for (let k = 0; k < i; k++) {
          if (!lu[at2 + k]) continue;
          const f = (lu[at2 + k] /= lu[k * n + k]);
          if (!(Math.abs(f) <= LARGEST)) return false;
          for (let j = k + 1; j < n; j++) lu[at2 + j] -= f * lu[k * n + j];
          sum[i] -= f * sum[k];
        }
        let plain = sum[i] >= 0;
        let pivot = sum[i];
        for (let j = i + 1; j < n; j++) {
          if (lu[at2 + j] > 0) plain = false;
          pivot -= lu[at2 + j];
        }
        if (plain) lu[at2 + i] = pivot;
        if (!(Math.abs(lu[at2 + i]) > 1e-300)) return false;
      }
      return true;
    }
    swapping() {
      const { n, a: a2, lu, swap } = this;
      lu.set(a2);
      for (let k = 0; k < n; k++) {
        let r = k;
        for (let i = k + 1; i < n; i++)
          if (Math.abs(lu[i * n + k]) > Math.abs(lu[r * n + k])) r = i;
        swap[k] = r;
        if (r !== k)
          for (let j = 0; j < n; j++) {
            const t = lu[k * n + j];
            lu[k * n + j] = lu[r * n + j];
            lu[r * n + j] = t;
          }
        const d2 = lu[k * n + k];
        if (!(Math.abs(d2) > 1e-300)) return false;
        for (let i = k + 1; i < n; i++) {
          const f = (lu[i * n + k] /= d2);
          if (f)
            for (let j = k + 1; j < n; j++) lu[i * n + j] -= f * lu[k * n + j];
        }
      }
      return true;
    }
    solve(x) {
      const { n, lu, swap } = this;
      if (this.swapped)
        for (let k = 0; k < n; k++) {
          const t = x[k];
          x[k] = x[swap[k]];
          x[swap[k]] = t;
        }
      for (let i = 1; i < n; i++)
        for (let j = 0; j < i; j++) x[i] -= lu[i * n + j] * x[j];
      for (let i = n - 1; i >= 0; i--) {
        for (let j = i + 1; j < n; j++) x[i] -= lu[i * n + j] * x[j];
        x[i] /= lu[i * n + i];
      }
    }
  };
  var expo = (x) => (x > 80 ? Math.exp(80) * (x - 79) : Math.exp(x));
  function soft(v, old, nvt, Is) {
    const vc = nvt * Math.log(nvt / (Math.SQRT2 * Is));
    if (!(v > vc) || Math.abs(v - old) <= 2 * nvt) return v;
    return old > 0
      ? old + nvt * Math.log(Math.max(1e-3, 1 + (v - old) / nvt))
      : nvt * Math.log(Math.max(v / nvt, 1.0001));
  }
  function fetGate(v, old, Vt) {
    const hi = Math.abs(2 * (old - Vt)) + 2;
    const lo = hi / 2 + 2;
    const far = Vt + 3.5;
    const d2 = v - old;
    if (old >= Vt) {
      if (old >= far) {
        if (d2 > 0) return Math.min(v, old + hi);
        return v >= far ? Math.max(v, old - lo) : Math.max(v, Vt + 2);
      }
      return d2 <= 0 ? Math.max(v, Vt - 0.5) : Math.min(v, Vt + 4);
    }
    if (d2 <= 0) return Math.max(v, old - hi);
    return v <= Vt + 0.5 ? Math.min(v, old + lo) : Vt + 0.5;
  }
  function fetDrain(v, old) {
    if (old >= 3.5) {
      if (v > old) return Math.min(v, 3 * old + 2);
      return v < 3.5 ? Math.max(v, 2) : v;
    }
    return v > old ? Math.min(v, 4) : Math.max(v, -0.5);
  }
  var Element = class {
    constructor(c) {
      this.c = c;
      /** the nets of its pins; 0 is earth */
      this.n = [];
      /** capacitor: its voltage. coil, relay, motor: its current. And how fast that changes */
      this.y = 0;
      this.f = 0;
      /** motor: how fast it turns, rad/s, and how far it has */
      this.om = 0;
      this.turned = 0;
      /** motor: another shaft than its own flywheel, for as long as it drives something */
      this.shaft = null;
      /** its mean current over the last step */
      this.mean = 0;
      /** lamp: its filament, K, and the light and warmth it sheds, W */
      this.T = ROOM;
      this.glow = 0;
      /** fuse */
      this.hot = 0;
      this.blown = false;
      /** an open contact that a coil's current jumps across */
      this.arc = false;
      this.carries = 0;
      this.high = 0;
      /** diode, transistors: the current that was solved, from its first pin */
      this.i = 0;
      this.base = 0;
      /** where Newton's method stands: junction voltages */
      this.u = 0;
      this.u2 = 0;
      // within a step
      this.y0 = 0;
      this.ym = 0;
      this.fm = 0;
      this.yn = 0;
      this.fn = 0;
      this.w0 = 0;
      this.wm = 0;
      this.wn = 0;
      this.sum = 0;
      /** the most it has held lately: what a step leaves out is told as a share of this */
      this.top = 0;
      this.isMotor = c.type === "motor";
      this.holds =
        this.isMotor || ["capacitor", "inductor", "relay"].includes(c.type);
      this.closed = c.closed ?? false;
      if (c.type === "capacitor") this.y = c.props.v0;
    }
    /** goes on from what the same part was, where it was one before */
    carryOn(was) {
      for (const key of [
        ...["y", "f", "om", "turned", "T", "glow", "hot", "carries"],
        ...["i", "base", "u", "u2", "top", "mean"],
      ])
        this[key] = was[key];
      this.closed = was.closed;
      this.blown = was.blown;
      this.arc = was.arc;
    }
  };
  var ways = ({ c, n }) => {
    if (c.type === "relay")
      return [
        [n[0], n[1]],
        [n[2], n[3]],
        [n[2], n[4]],
      ];
    if (n.length === 3)
      return [
        [n[0], n[2]],
        [n[1], n[2]],
        [n[0], n[1]],
      ];
    return n.length === 2 ? [[n[0], n[1]]] : [];
  };
  var LIVE = /* @__PURE__ */ new Set(["diode", "led", "npn", "nmos"]);
  var SOURCES = /* @__PURE__ */ new Set(["battery", "ac"]);
  function joiner(n) {
    const up = Array.from({ length: n }, (_, i) => i);
    const find = (i) => {
      while (up[i] !== i) i = up[i] = up[up[i]];
      return i;
    };
    return { find, join: (a2, b) => (up[find(a2)] = find(b)) };
  }
  var Board = class {
    constructor(comps, wires, before) {
      this.t = 0;
      /** J that the sources gave, and J that became heat and light */
      this.given = 0;
      this.heat = 0;
      /** how often the step is halved now, and the most it has been in the last step */
      this.level = AFTER_SWITCH;
      /** a swing here is quicker than it can be followed */
      this.behind = false;
      this.calm = 0;
      this.jump = true;
      this.islands = [];
      this.settled = true;
      /** the powers [from the sources, into heat] where the last step ended */
      this.P = [0, 0];
      this.middle = [0, 0];
      this.parts = comps.map((c) => new Element(c));
      this.byId = new Map(this.parts.map((e) => [e.c.id, e]));
      for (const e of this.parts) {
        const was = before?.byId.get(e.c.id);
        if (was) e.carryOn(was);
      }
      if (before) {
        this.t = before.t;
        this.given = before.given;
        this.heat = before.heat;
      }
      this.held = this.parts.filter((e) => e.holds);
      this.warm = this.parts.filter((e) => e.c.type === "lamp");
      this.contacts = this.parts.filter((e) =>
        ["switch", "button", "fuse", "relay"].includes(e.c.type)
      );
      this.wire(wires);
    }
    get empty() {
      return !this.parts.some((e) => e.n.length > 1);
    }
    /** nets from wires, and islands from what joins the nets */
    wire(wires) {
      const first = /* @__PURE__ */ new Map();
      let count = 0;
      for (const { c } of this.parts) {
        first.set(c.id, count);
        count += COMPS[c.type].pins.length;
      }
      const { find, join } = joiner(count);
      const at2 = ([id, k]) => first.get(id) + k;
      for (const { a: a2, b } of wires)
        if (first.has(a2[0]) && first.has(b[0])) join(at2(a2), at2(b));
      const names = /* @__PURE__ */ new Map();
      for (const { c } of this.parts)
        if (c.type === "earth") names.set(find(at2([c.id, 0])), 0);
      let next = 1;
      for (const e of this.parts)
        e.n = COMPS[e.c.type].pins.map((_, k) => {
          const r = find(at2([e.c.id, k]));
          if (!names.has(r)) names.set(r, next++);
          return names.get(r);
        });
      this.V = new Float64Array(next);
      const near2 = joiner(next);
      const earthed = /* @__PURE__ */ new Set();
      for (const e of this.parts)
        for (const [a2, b] of ways(e)) if (a2 && b) near2.join(a2, b);
      for (const e of this.parts)
        for (const [a2, b] of ways(e))
          if (!a2 !== !b) earthed.add(near2.find(a2 || b));
      const zero = /* @__PURE__ */ new Map();
      for (const { c, n } of this.parts)
        if (SOURCES.has(c.type) && n[1]) {
          const r = near2.find(n[1]);
          if (!zero.has(r)) zero.set(r, n[1]);
        }
      const isles = /* @__PURE__ */ new Map();
      this.home = new Int32Array(next).fill(-1);
      this.place = new Int32Array(next).fill(-1);
      for (let i = 1; i < next; i++) {
        const r = near2.find(i);
        if (!earthed.has(r)) {
          if (!zero.has(r)) zero.set(r, i);
          if (zero.get(r) === i) continue;
        }
        if (!isles.has(r)) isles.set(r, []);
        isles.get(r).push(i);
      }
      this.islands = [...isles.values()].map((nets, k) => {
        nets.forEach((net, i) => {
          this.home[net] = k;
          this.place[net] = i;
        });
        const parts = this.parts.filter(
          (e) => e.n.length > 1 && e.n.some((net) => this.home[net] === k)
        );
        return {
          nets,
          parts,
          M: new Matrix(nets.length),
          x: new Float64Array(nets.length),
          live: parts.some((e) => LIVE.has(e.c.type)),
          dirty: true,
          dh: 0,
          ready: false,
        };
      });
    }
    // ---------------------------------------------------------------- reading it
    /** the voltage from one pin of a part to another */
    v({ n }, a2 = 0, b = 1) {
      return this.V[n[a2]] - this.V[n[b]];
    }
    emf({ c }, t = this.t) {
      const { eps, f } = c.props;
      return c.type === "ac" ? eps * Math.sin(2 * Math.PI * f * t) : eps;
    }
    /** the current through a part, from its first pin to its second */
    current(e) {
      const { c } = e;
      switch (c.type) {
        case "battery":
        case "ac":
          return (this.v(e) - this.emf(e)) / c.props.r;
        case "capacitor":
          return c.props.C * e.f;
        case "inductor":
        case "relay":
        case "motor":
          return e.y;
        case "diode":
        case "led":
          return e.i;
        case "npn":
        case "nmos":
          return e.i;
        default:
          return e.n.length === 2 ? this.conducts(e) * this.v(e) : 0;
      }
    }
    /** the current into every pin */
    into(e) {
      const { c } = e;
      if (e.n.length < 2) return [0];
      if (c.type === "npn" || c.type === "nmos")
        return [e.base, e.i, -e.base - e.i];
      if (c.type === "relay") {
        const [a2, b] = this.arms(e).map((g, k) => g * this.v(e, 2, 3 + k));
        return [e.y, -e.y, a2 + b, -a2, -b];
      }
      const i = this.current(e);
      return [i, -i];
    }
    /** what a motor's shaft takes now, N·m */
    torque(e) {
      return e.c.props.K * e.y;
    }
    /** J held in capacitors, coils and flywheels of their own */
    get stored() {
      let E = 0;
      for (const e of this.held) {
        E += 0.5 * worth(e) * e.y ** 2;
        if (e.isMotor && !e.shaft) E += 0.5 * rotorInertia(e.c) * e.om ** 2;
      }
      return E;
    }
    /** nets that are zero volts by themselves: earth, and one of each circuit without it */
    isZero(net) {
      return this.home[net] === -1;
    }
    conductance(e) {
      return this.conducts(e);
    }
    /** siemens of a part that is only a resistance */
    conducts(e) {
      const { type, props } = e.c;
      switch (type) {
        case "resistor":
          return 1 / props.R;
        case "lamp":
          return 1 / this.filament(e);
        case "fuse":
          return e.blown ? this.gap(e) : 100;
        case "ammeter":
          return CLOSED;
        case "voltmeter":
          return 1e-7;
        case "switch":
        case "button":
          return e.closed ? CLOSED : this.gap(e);
        default:
          return 0;
      }
    }
    gap(e) {
      return e.arc ? e.carries / ARC : OPEN;
    }
    /** tungsten: R ∝ T^1.2, and the rated point is at 2700 K */
    filament({ c, T }) {
      return (c.props.V ** 2 / c.props.P) * (T / HOT) ** 1.2;
    }
    isOpen(e) {
      if (e.c.type === "relay") return false;
      return e.c.type === "fuse" ? e.blown : !e.closed;
    }
    /** siemens from a relay's arm to where it is pulled, and to where it rests */
    arms(e) {
      return e.closed ? [CLOSED, OPEN] : [OPEN, CLOSED];
    }
    // ---------------------------------------------------------------- by hand
    /** a switch or a button is pressed */
    press(id, closed) {
      const e = this.byId.get(id);
      if (!e || e.closed === closed) return;
      e.closed = closed;
      e.arc = false;
      this.changed();
    }
    /** something switched: the slopes from before no longer hold */
    changed() {
      this.jump = true;
    }
    // ---------------------------------------------------------------- time
    /** Moves everything on by h. Each motor's mean current over it is in `mean` */
    step(h) {
      if (!(h > 0)) return;
      for (const e of this.held) e.sum = 0;
      let least = 0;
      for (const { c } of this.parts)
        if (c.type === "ac" && c.props.f > 0)
          least = Math.max(least, Math.ceil(Math.log2(24 * c.props.f * h)));
      least = Math.min(FINEST, least);
      this.behind = false;
      const whole = 2 ** FINEST;
      for (let at2 = 0; at2 < whole; ) {
        this.level = Math.max(this.level, least);
        if (this.jump) this.level = Math.max(this.level, AFTER_SWITCH);
        const piece = 2 ** (FINEST - this.level);
        const d2 = (h * piece) / whole;
        const first = this.jump;
        const off2 = this.attempt(d2, first) / ERR;
        if (off2 > 8 && this.level < FINEST) {
          this.level = Math.min(
            FINEST,
            this.level + Math.max(1, Math.round(Math.log2(off2) / 3))
          );
          continue;
        }
        if (off2 > 8) this.behind = true;
        this.accept(d2, first, off2 > 8);
        at2 += piece;
        this.calm = off2 < 1 / 16 ? this.calm + 1 : 0;
        if (this.calm > 3 && this.level > least && at2 % (2 * piece) === 0) {
          this.level--;
          this.calm = 2;
        }
      }
      for (const e of this.held) e.mean = e.sum / h;
    }
    shaftOf(e) {
      return e.shaft ?? { J: rotorInertia(e.c), T: 0, b: e.c.props.b };
    }
    /** one step tried, and what it left out, as a share of the whole. Nothing is changed for good */
    attempt(h, first) {
      const { held } = this;
      this.settled = true;
      if (this.warm.length || first)
        for (const I2 of this.islands) I2.dirty = true;
      if (first) {
        for (const e of held) {
          e.y0 = e.y;
          e.w0 = e.om;
        }
        this.stage(h, this.t + h);
        let sparks = false;
        for (const e of this.contacts)
          if (
            this.isOpen(e) &&
            !e.arc &&
            e.carries > DIES &&
            Math.abs(this.v(e)) > BREAKS
          )
            e.arc = sparks = true;
        if (sparks) {
          this.settled = true;
          for (const I2 of this.islands) I2.dirty = true;
          this.stage(h, this.t + h);
        }
        return this.settled ? 0 : Infinity;
      }
      const d2 = D * h;
      for (const e of held) {
        e.y0 = e.y + d2 * e.f;
        if (!e.isMotor) continue;
        const { J, T, b } = this.shaftOf(e);
        e.w0 = e.om + (d2 * (e.c.props.K * e.y + T - b * e.om)) / J;
      }
      this.stage(d2, this.t + GAMMA * h);
      this.middle = this.power(this.t + GAMMA * h);
      const k1 = 1 / (GAMMA * (2 - GAMMA));
      const k0 = k1 * (1 - GAMMA) ** 2;
      for (const e of held) {
        e.ym = e.yn;
        e.fm = e.fn;
        e.wm = e.wn;
        e.y0 = k1 * e.yn - k0 * e.y;
        e.w0 = k1 * e.wn - k0 * e.om;
      }
      this.stage(d2, this.t + h);
      if (!this.settled) return Infinity;
      let most = 0;
      for (const e of held) {
        const least = e.c.type === "capacitor" ? 1e-3 : 1e-6;
        const size = Math.max(Math.abs(e.yn), Math.abs(e.y), e.top, least);
        const bend =
          e.f / GAMMA - e.fm / (GAMMA * (1 - GAMMA)) + e.fn / (1 - GAMMA);
        most = Math.max(most, (LEFT * h * Math.abs(bend)) / size);
      }
      return most;
    }
    accept(h, first, rough) {
      this.t += h;
      let rush = 0;
      if (first || rough)
        for (const e of this.held) {
          const E = worth(e);
          rush -= (E * (e.yn ** 2 - e.y ** 2)) / 2;
          rush += first
            ? E * h * e.yn * e.fn
            : E * h * (B0 * (e.y * e.f + e.ym * e.fm) + D * e.yn * e.fn);
          if (first && e.isMotor && !e.shaft)
            rush += (rotorInertia(e.c) * (e.wn - e.om) ** 2) / 2;
        }
      for (const e of this.held) {
        e.sum += h * (first ? e.yn : B0 * (e.y + e.ym) + D * e.yn);
        e.turned += h * (first ? e.wn : B0 * (e.om + e.wm) + D * e.wn);
        e.top = Math.max(Math.abs(e.yn), e.top * (1 - Math.min(1, h)));
        e.y = e.yn;
        e.f = e.fn;
        e.om = e.wn;
      }
      const end = this.power(this.t);
      const add3 = (k) =>
        h * (first ? end[k] : B0 * (this.P[k] + this.middle[k]) + D * end[k]);
      this.given += add3(0);
      this.heat += add3(1) + rush;
      this.jump = false;
      if (first) for (const I2 of this.islands) I2.dirty = true;
      this.after(h);
      this.P = end;
    }
    /** one implicit stage: y = y₀ + dh·f(y) for all that hold something */
    stage(dh, t) {
      for (const I2 of this.islands)
        if (!this.solve(I2, dh, t)) this.settled = false;
      for (const e of this.held) {
        const { props, type } = e.c;
        if (type === "capacitor") e.yn = this.v(e);
        else {
          const [w0, s] = this.turns(e, dh);
          const K = e.isMotor ? props.K : 0;
          const R = (props.R ?? props.r) + K * K * s;
          e.yn =
            (e.y0 + (dh * (this.v(e) - K * w0)) / props.L) /
            (1 + (dh * R) / props.L);
          e.wn = w0 + s * K * e.yn;
        }
        e.fn = (e.yn - e.y0) / dh;
      }
    }
    /** a motor's speed as ω₀ + s·Ki at the end of a stage: its shaft answers within the step */
    turns(e, dh) {
      if (!e.isMotor) return [0, 0];
      const { J, T, b } = this.shaftOf(e);
      const s = dh / (J + dh * b);
      return [s * ((J * e.w0) / dh + T), s];
    }
    solve(I2, dh, t) {
      const { nets, M: M2, x } = I2;
      const { V, home, place } = this;
      const k = home[nets[0]];
      const n = nets.length;
      let mats = true;
      const G = (a2, b, g, s) => {
        const i = home[a2] === k ? place[a2] : -1;
        const j = home[b] === k ? place[b] : -1;
        if (i === j) return;
        if (mats) {
          if (i >= 0) M2.a[i * n + i] += g;
          if (j >= 0) M2.a[j * n + j] += g;
          if (i >= 0 && j >= 0) {
            M2.a[i * n + j] -= g;
            M2.a[j * n + i] -= g;
          } else M2.s[i >= 0 ? i : j] += g;
        }
        if (i >= 0) x[i] -= s;
        if (j >= 0) x[j] += s;
      };
      const steer = (a2, b, c, d2, g) => {
        if (!mats) return;
        for (const [r, way] of [
          [a2, 1],
          [b, -1],
        ]) {
          if (home[r] !== k) continue;
          const i = place[r];
          for (const [from, sign] of [
            [c, way],
            [d2, -way],
          ])
            if (home[from] === k) {
              M2.a[i * n + place[from]] += sign * g;
              M2.s[i] += sign * g;
            }
        }
      };
      for (let tries = 0; tries < 60; tries++) {
        const near2 = tries < 6 ? 1e-9 : 1e-7;
        x.fill(0);
        mats = I2.dirty || I2.live || I2.dh !== dh;
        if (mats) M2.clear();
        let still = true;
        for (const e of I2.parts) {
          const { type, props } = e.c;
          const [a2, b, c] = e.n;
          switch (type) {
            case "battery":
            case "ac":
              G(a2, b, 1 / props.r, -this.emf(e, t) / props.r);
              break;
            case "capacitor":
              G(a2, b, props.C / dh, (-props.C / dh) * e.y0);
              break;
            case "relay":
            case "inductor":
            case "motor": {
              const [w0, s] = this.turns(e, dh);
              const K = e.isMotor ? props.K : 0;
              const { L } = props;
              const u = 1 + (dh * ((props.R ?? props.r) + K * K * s)) / L;
              G(a2, b, dh / L / u, (e.y0 - (dh * K * w0) / L) / u);
              if (type === "relay")
                this.arms(e).forEach((g, i) => G(c, e.n[3 + i], g, 0));
              break;
            }
            case "diode":
            case "led": {
              const { nvt, Is, rs } = junction(e.c);
              const v = V[a2] - V[b];
              let { u } = e;
              for (let j = 0; j < 40; j++) {
                const ex2 = expo(u / nvt);
                const f = u + rs * Is * (ex2 - 1) - v;
                const next = soft(
                  u - f / (1 + (rs * Is * ex2) / nvt),
                  u,
                  nvt,
                  Is
                );
                const moved = Math.abs(next - u);
                u = next;
                if (moved < 1e-13) break;
              }
              const ex = expo(u / nvt);
              const gd = (Is * ex) / nvt + 1e-12;
              const g = gd / (1 + rs * gd);
              if (Math.abs(u - e.u) > near2) still = false;
              e.u = u;
              e.i = Is * (ex - 1) + 1e-12 * u;
              G(a2, b, g, e.i - g * v);
              break;
            }
            case "npn": {
              const { beta, Is } = props;
              const be = soft(V[a2] - V[c], e.u, VT, Is);
              const bc = soft(V[a2] - V[b], e.u2, VT, Is);
              if (Math.abs(be - e.u) > near2 || Math.abs(bc - e.u2) > near2)
                still = false;
              e.u = be;
              e.u2 = bc;
              const f = expo(be / VT);
              const r = expo(bc / VT);
              const gf = (Is * f) / VT;
              const gr = (Is * r) / VT;
              const i1 = (Is * (f - 1)) / beta;
              const i2 = Is * (r - 1);
              const over = Is * (f - r);
              G(a2, c, gf / beta + 1e-12, i1 - (gf / beta) * be);
              G(a2, b, gr + 1e-12, i2 - gr * bc);
              steer(b, c, a2, c, gf);
              steer(b, c, a2, b, -gr);
              G(b, c, 0, over - gf * be + gr * bc);
              e.i = over - i2;
              e.base = i1 + i2;
              break;
            }
            case "nmos": {
              const { Vt, k: strong } = props;
              const g1 = V[a2] - V[c];
              const d1 = V[b] - V[c];
              let gs;
              let ds;
              if (e.u2 >= 0) {
                gs = fetGate(g1, e.u, Vt);
                ds = fetDrain(gs - (g1 - d1), e.u2);
              } else {
                const gd2 = fetGate(g1 - d1, e.u - e.u2, Vt);
                ds = -fetDrain(gd2 - g1, -e.u2);
                gs = gd2 + ds;
              }
              if (Math.abs(gs - g1) + Math.abs(ds - d1) > near2) still = false;
              e.u = gs;
              e.u2 = ds;
              const [dr, so] = ds >= 0 ? [b, c] : [c, b];
              const gate = ds >= 0 ? gs : gs - ds;
              const vg = gate - Vt;
              const vd = Math.abs(ds);
              let [i, gm, gd] = [0, 0, 1e-12];
              if (vg > 0 && vd < vg) {
                i = strong * (vg * vd - (vd * vd) / 2);
                gm = strong * vd;
                gd += strong * (vg - vd);
              } else if (vg > 0) {
                i = (strong * vg * vg) / 2;
                gm = strong * vg;
              }
              const now = dr === b ? i : -i;
              if (Math.abs(now - e.i) > 1e-10 + 1e-9 * Math.abs(i))
                still = false;
              e.i = now;
              G(a2, c, 1e-9, 0);
              steer(dr, so, a2, so, gm);
              G(dr, so, gd, i - gm * gate - gd * vd);
              break;
            }
            default:
              G(a2, b, this.conducts(e), 0);
          }
        }
        if (mats) {
          for (let i = 0; i < n; i++) {
            M2.a[i * n + i] += 1e-15;
            M2.s[i] += 1e-15;
          }
          I2.ready = M2.factor();
          I2.dirty = false;
          I2.dh = dh;
        }
        if (!I2.ready) return false;
        M2.solve(x);
        let move = 0;
        for (let i = 0; i < n; i++) {
          move = Math.max(move, Math.abs(x[i] - V[nets[i]]));
          V[nets[i]] = x[i];
        }
        if (!(move < Infinity)) return false;
        if (!I2.live || (still && move < near2)) return true;
      }
      return false;
    }
    /** [from the sources, into heat and light], W, with what was solved last */
    power(t) {
      let src = 0;
      let heat = 0;
      for (const e of this.parts) {
        if (e.n.length < 2) continue;
        const { type, props } = e.c;
        switch (type) {
          case "battery":
          case "ac": {
            const E = this.emf(e, t);
            const i = (this.v(e) - E) / props.r;
            src -= E * i;
            heat += props.r * i * i;
            break;
          }
          case "capacitor":
            break;
          case "inductor":
          case "relay":
          case "motor":
            heat += (props.R ?? props.r) * e.yn ** 2;
            if (e.isMotor && !e.shaft) heat += props.b * e.wn ** 2;
            if (type === "relay")
              this.arms(e).forEach(
                (g, k) => (heat += g * this.v(e, 2, 3 + k) ** 2)
              );
            break;
          case "diode":
          case "led":
            heat += this.v(e) * e.i;
            break;
          case "npn":
          case "nmos":
            heat += e.i * this.v(e, 1, 2) + e.base * this.v(e, 0, 2);
            break;
          default:
            heat += this.conducts(e) * this.v(e) ** 2;
        }
      }
      return [src, heat];
    }
    /** what heat and contacts do after a step */
    after(h) {
      for (const e of this.warm) {
        const { P: P2 } = e.c.props;
        const A2 = P2 / (HOT ** 4 - ROOM ** 4);
        const W = this.v(e) ** 2 / this.filament(e);
        const k = h / (P2 * 5e-5);
        let { T } = e;
        for (let i = 0; i < 6; i++)
          T -=
            (T - e.T - k * (W - A2 * (T ** 4 - ROOM ** 4))) /
            (1 + 4 * k * A2 * T ** 3);
        e.T = Math.max(ROOM, Math.min(6e3, T));
        e.glow = A2 * (e.T ** 4 - ROOM ** 4);
      }
      for (const e of this.contacts) {
        if (e.c.type === "relay") {
          const i2 = Math.abs(e.y);
          const on = e.closed ? i2 > e.c.props.off : i2 > e.c.props.on;
          if (on !== e.closed) {
            e.closed = on;
            this.changed();
          }
          continue;
        }
        const i = Math.abs(this.current(e));
        if (!this.isOpen(e)) e.carries = Math.max(DIES, i);
        if (e.c.type === "fuse" && !e.blown) {
          e.hot += h * 4 * ((i / e.c.props.I) ** 2 / 4 - e.hot);
          if (e.hot > 1) {
            e.blown = true;
            this.changed();
          }
          continue;
        }
        if (e.closed) continue;
        if (e.arc) {
          e.carries = Math.max(DIES, i);
          for (const I2 of this.islands) I2.dirty = true;
          if (i > DIES) continue;
          e.arc = false;
          this.changed();
          continue;
        }
        e.high = Math.abs(this.v(e)) > BREAKS ? e.high + 1 : 0;
        if (e.high < 20) continue;
        e.high = 0;
        e.arc = true;
        e.carries = DIES;
        this.changed();
      }
    }
  };
  var worth = ({ c }) => (c.type === "capacitor" ? c.props.C : c.props.L);
  function junction({ type, props }) {
    if (type === "diode") return { nvt: props.n * VT, Is: props.Is, rs: 0.02 };
    const nvt = 2 * VT;
    return {
      nvt,
      Is: props.I * Math.exp(-(1239.84 / props.nm - 0.15) / nvt),
      rs: 5,
    };
  }

  // src/mechanics/frame.ts
  var { max, min, sqrt: sqrt2, abs: abs2 } = Math;
  var hypot = (a2, b) => sqrt2(a2 * a2 + b * b);
  var LEAST = 0.1;
  function lossFor(e) {
    if (e >= 1) return 0;
    const s = max(e, LEAST);
    let [lo, hi] = [0, 1 / s];
    for (let i = 0; i < 60; i++) {
      const d2 = (lo + hi) / 2;
      if (Math.log(1 + d2) - Math.log(1 - d2 * s) < d2 * (1 + s)) lo = d2;
      else hi = d2;
    }
    return lo;
  }
  var FIRM = 25e4;
  var GENTLE = 0.05;
  var REACH = 0.02;
  var THROUGH = 0.3;
  var FrameBody = class {
    constructor(nodes, sticks, bends) {
      this.nodes = nodes;
      this.bends = bends;
      this.t = 0;
      /** joules that motors and hands put in, and that friction and the air took out */
      this.given = 0;
      this.lost = 0;
      this.keep = [];
      // prettier-ignore
      this.touches = [];
      this.known = /* @__PURE__ */ new Map();
      /** how far each place still has to go before it can meet each ground */
      this.room = new Float64Array(0);
      this.seen = [];
      this.round = 0;
      /** the step that the matrix was last solved for, s */
      this.solved = 0;
      /** what the ground stores now, J */
      this.pressed = 0;
      const n = nodes.length;
      this.sticks = sticks.map((s) => ({
        ...s,
        ...{ N: 0, l0: s.L, L0: s.L, L1: s.L, lp: s.L, ex: 1, ey: 0 },
        ...{ px: 0, py: 1, om0: 0, way: 0, less: 0, rise: 0 },
      }));
      const next = nodes.map(() => /* @__PURE__ */ new Set());
      const tie = (l) => {
        for (const i of l) for (const j of l) if (i !== j) next[i].add(j);
      };
      for (const s of sticks) tie([s.a, s.b]);
      for (const b2 of bends) tie(b2.w.map(([i]) => i));
      const order = numbering(next);
      this.d = new Int32Array(2 * n).fill(-1);
      this.e = new Float64Array(4 * n);
      let k = 0;
      for (const i of order) {
        const p = nodes[i];
        const a2 = p.hold === 1 ? p.ang : 0;
        const [c, s] = [Math.cos(a2), Math.sin(a2)];
        this.e.set([c, s, -s, c], 4 * i);
        if (p.hold !== 2) this.d[2 * i] = k++;
        if (!p.hold) this.d[2 * i + 1] = k++;
      }
      this.n = k;
      this.far = Int32Array.from({ length: k }, (_, i) => i);
      let b = 1;
      nodes.forEach((_, i) => {
        for (const j of [i, ...next[i]])
          for (const p of [2 * i, 2 * i + 1])
            for (const q of [2 * j, 2 * j + 1]) {
              const [I2, J] = [this.d[p], this.d[q]];
              if (I2 < 0 || J < 0) continue;
              b = max(b, abs2(I2 - J));
              this.far[I2] = max(this.far[I2], J);
            }
      });
      for (let i = 0; i < k; i++)
        for (let j = i + 1; j <= this.far[i]; j++)
          this.far[j] = max(this.far[j], this.far[i]);
      this.b = b;
      this.w = 2 * b + 1;
      this.A = new Float64Array(k * this.w);
      this.M = new Float64Array(k * this.w);
      this.r = new Float64Array(k);
      this.u = new Float64Array(k);
      const all = () => new Float64Array(2 * n);
      [this.x0, this.x, this.v, this.acc] = [all(), all(), all(), all()];
      [this.f, this.steady, this.wind] = [all(), all(), all()];
      this.mass = Float64Array.from(nodes, (p) => p.m);
      nodes.forEach((p, i) => {
        const m2 = p.m + (p.extra ?? 0);
        this.addK(this.M, i, i, m2, 0, 0, m2);
      });
      for (const s of sticks) {
        const m2 = s.m / 3;
        this.addK(this.M, s.a, s.a, m2, 0, 0, m2);
        this.addK(this.M, s.b, s.b, m2, 0, 0, m2);
        this.addK(this.M, s.a, s.b, m2 / 2, 0, 0, m2 / 2);
        this.addK(this.M, s.b, s.a, m2 / 2, 0, 0, m2 / 2);
        this.mass[s.a] += s.m / 2;
        this.mass[s.b] += s.m / 2;
      }
      this.heavy = this.mass.reduce((x, y) => x + y, 0);
      let wide2 = 0;
      for (let i = 0; i < k; i++)
        for (let c = 0; c < this.w; c++)
          if (this.M[i * this.w + c]) wide2 = max(wide2, abs2(c - b));
      this.wideM = wide2;
      nodes.forEach((p, i) => {
        this.x.set([p.x, p.y], 2 * i);
        if (p.hold === 2) return;
        const [vx, vy] = [p.vx ?? 0, p.vy ?? 0];
        if (p.hold === 0) this.v.set([vx, vy], 2 * i);
        else {
          const [c, s] = [this.e[4 * i], this.e[4 * i + 1]];
          const along = c * vx + s * vy;
          this.v.set([c * along, s * along], 2 * i);
        }
      });
    }
    // ---------------------------------------------------------------- the matrix
    /** a 2×2 block, turned into the two places' free directions */
    addK(A2, i, j, xx, xy, yx, yy) {
      const { d: d2, e, w, b } = this;
      if (e[4 * i] === 1 && e[4 * j] === 1) {
        const I2 = d2[2 * i];
        const J = d2[2 * j];
        const I22 = d2[2 * i + 1];
        const J2 = d2[2 * j + 1];
        if (I2 >= 0) {
          const at2 = I2 * w + b - I2;
          if (J >= 0) A2[at2 + J] += xx;
          if (J2 >= 0) A2[at2 + J2] += xy;
        }
        if (I22 >= 0) {
          const at2 = I22 * w + b - I22;
          if (J >= 0) A2[at2 + J] += yx;
          if (J2 >= 0) A2[at2 + J2] += yy;
        }
        return;
      }
      for (let p = 0; p < 2; p++) {
        const I2 = d2[2 * i + p];
        if (I2 < 0) continue;
        const a2 = e[4 * i + 2 * p];
        const c = e[4 * i + 2 * p + 1];
        const u = a2 * xx + c * yx;
        const v = a2 * xy + c * yy;
        for (let q = 0; q < 2; q++) {
          const J = d2[2 * j + q];
          if (J >= 0)
            A2[I2 * w + J - I2 + b] +=
              u * e[4 * j + 2 * q] + v * e[4 * j + 2 * q + 1];
        }
      }
    }
    /** a pair of ends pulled apart: +K on the diagonal, −K beside it */
    addPair(a2, b, xx, xy, yx, yy) {
      const { A: A2 } = this;
      this.addK(A2, a2, a2, xx, xy, yx, yy);
      this.addK(A2, b, b, xx, xy, yx, yy);
      this.addK(A2, a2, b, -xx, -xy, -yx, -yy);
      this.addK(A2, b, a2, -xx, -xy, -yx, -yy);
    }
    /** solves A x = r in place, by elimination inside the band; what it divides by is kept in A */
    solve() {
      const { A: A2, r, n, w, b, far } = this;
      for (let i = 0; i < n; i++) {
        const row = i * w + b;
        const p = 1 / A2[row];
        const top = far[i] + 1;
        const wide2 = top - i;
        for (let j = i + 1; j < top; j++) {
          const at2 = j * w + i - j + b;
          let f = A2[at2];
          if (f === 0) continue;
          f *= p;
          A2[at2] = f;
          for (let c = 1; c < wide2; c++) A2[at2 + c] -= f * A2[row + c];
          r[j] -= f * r[i];
        }
      }
      this.back();
    }
    /** the same with a matrix that `solve` has worked through already */
    again() {
      const { A: A2, r, n, w, b, far } = this;
      for (let i = 0; i < n; i++)
        for (let j = i + 1; j <= far[i]; j++)
          r[j] -= A2[j * w + i - j + b] * r[i];
      this.back();
    }
    back() {
      const { A: A2, r, n, w, b, far } = this;
      for (let i = n - 1; i >= 0; i--) {
        const row = i * w + b;
        let s = r[i];
        for (let c = 1, e = far[i] - i; c <= e; c++)
          s -= A2[row + c] * r[i + c];
        r[i] = s / A2[row];
      }
    }
    /** a force on every place, as one on every free direction */
    inward(f) {
      const { d: d2, e, r } = this;
      for (let k = 0; k < d2.length; k++)
        if (d2[k] >= 0) {
          const i = k >> 1;
          r[d2[k]] = e[2 * k] * f[2 * i] + e[2 * k + 1] * f[2 * i + 1];
        }
    }
    /** how far the answer moves place i */
    outward(i, k) {
      const { d: d2, e, r } = this;
      let s = 0;
      for (let p = 0; p < 2; p++) {
        const I2 = d2[2 * i + p];
        if (I2 >= 0) s += e[4 * i + 2 * p + k] * r[I2];
      }
      return s;
    }
    // ---------------------------------------------------------------- what pushes
    /** its own weight, and the air that its bars and balls move through */
    loads({ g, air }, h) {
      const { steady: G, wind: W, mass, v, x: X, nodes } = this;
      for (let i = 0; i < mass.length; i++) {
        G[2 * i] = 0;
        G[2 * i + 1] = -mass[i] * g;
      }
      if (!(air > 0)) return;
      W.fill(0);
      for (const s of this.sticks) {
        if (!s.wide) continue;
        const dx = X[2 * s.b] - X[2 * s.a];
        const dy = X[2 * s.b + 1] - X[2 * s.a + 1];
        const l = hypot(dx, dy) || 1;
        for (const i of [s.a, s.b]) {
          const un = (v[2 * i] * dy - v[2 * i + 1] * dx) / l;
          const c = 0.5 * air * 1.1 * s.wide * 0.5 * l * abs2(un);
          const F2 = (c * un) / (1 + (c * h) / mass[i]);
          W[2 * i] -= (F2 * dy) / l;
          W[2 * i + 1] += (F2 * dx) / l;
        }
      }
      nodes.forEach(({ R }, i) => {
        if (!R) return;
        const c =
          0.5 * air * 0.47 * Math.PI * R * R * hypot(v[2 * i], v[2 * i + 1]);
        const k = c / (1 + (c * h) / mass[i]);
        W[2 * i] -= k * v[2 * i];
        W[2 * i + 1] -= k * v[2 * i + 1];
      });
      for (let q = 0; q < G.length; q++) G[q] += W[q];
    }
    /** N as the stretch at mid-step asks for, and how it grows with l₁ */
    law(s, l1, h) {
      const { k, l0 } = s;
      const L = (s.L0 + s.L1) / 2;
      if (s.slack && (l0 < s.L0 || l1 < s.L1)) {
        const a2 = max(0, l0 - s.L0);
        const c = max(0, l1 - s.L1);
        const D2 = l1 - l0;
        if (!a2 && !c) return [0, 0];
        let N2 = k * ((a2 + c) / 2);
        let K = k / 2;
        if (abs2(D2) > 1e-9 * s.L) {
          N2 = (0.5 * k * (c * c - a2 * a2)) / D2;
          K = (k * c - N2) / D2;
        }
        const F2 = (s.c * (c - a2)) / h;
        return N2 + F2 > 0 ? [N2 + F2, c ? K + s.c / h : K] : [0, 0];
      }
      const N = k * ((l0 + l1) / 2 - L) + (s.c * (l1 - s.L1 - (l0 - s.L0))) / h;
      return s.slack && N < 0 ? [0, 0] : [N, k / 2 + s.c / h];
    }
    stick(s, h) {
      const { x0, x: x1, f } = this;
      const { a: a2, b } = s;
      const rx = x1[2 * b] - x1[2 * a2];
      const ry = x1[2 * b + 1] - x1[2 * a2 + 1];
      const l1 = hypot(rx, ry) || 1e-12;
      const sum = s.l0 + l1;
      const ux = (rx + x0[2 * b] - x0[2 * a2]) / sum;
      const uy = (ry + x0[2 * b + 1] - x0[2 * a2 + 1]) / sum;
      const ex = rx / l1;
      const ey = ry / l1;
      const [want, K] = this.law(s, l1, h);
      const N = s.slack ? want : s.N;
      s.ex = ex;
      s.ey = ey;
      s.lp = l1;
      f[2 * a2] += want * ux;
      f[2 * a2 + 1] += want * uy;
      f[2 * b] -= want * ux;
      f[2 * b + 1] -= want * uy;
      const t = N / sum;
      this.addPair(
        a2,
        b,
        K * ux * ex + t * (1 - ux * ex),
        K * ux * ey - t * ux * ey,
        K * uy * ex - t * uy * ex,
        K * uy * ey + t * (1 - uy * ey)
      );
      if (!s.spin) return;
      const vx = (rx - x0[2 * b] + x0[2 * a2]) / h;
      const vy = (ry - x0[2 * b + 1] + x0[2 * a2 + 1]) / h;
      const om = (vx * s.px + vy * s.py) / s.l0;
      const S = s.spin;
      let T = S.T - S.b * om;
      let D2 = S.b;
      if (S.om !== void 0) {
        const most = S.max ?? 0;
        const less = S.om - (2 * om - s.om0);
        const size = hypot(less, 0.02 * abs2(S.om) + 0.02);
        const w = less / size;
        const dual = this.round
          ? max(-1, min(1, s.way + s.rise * (less - s.less)))
          : 0;
        s.way = w;
        s.less = less;
        s.rise = max(0, 1 - dual * w) / size;
        T = most * w;
        D2 = 2 * most * s.rise;
      }
      S.now = T;
      S.is = om;
      const F2 = T / s.l0;
      f[2 * b] += F2 * s.px;
      f[2 * b + 1] += F2 * s.py;
      f[2 * a2] -= F2 * s.px;
      f[2 * a2 + 1] -= F2 * s.py;
      const q = D2 / (s.l0 * s.l0 * h);
      if (q)
        this.addPair(
          a2,
          b,
          q * s.px * s.px,
          q * s.px * s.py,
          q * s.px * s.py,
          q * s.py * s.py
        );
    }
    /** the bar's force after the places have moved: a straight-line guess from the last */
    tension(s, h) {
      const { x } = this;
      const rx = x[2 * s.b] - x[2 * s.a];
      const ry = x[2 * s.b + 1] - x[2 * s.a + 1];
      if (s.slack) {
        [s.N] = this.law(s, hypot(rx, ry), h);
        return;
      }
      const [N, K] = this.law(s, s.lp, h);
      s.N = N + K * ((rx - s.lp * s.ex) * s.ex + (ry - s.lp * s.ey) * s.ey);
    }
    bend({ c, tau, tx, ty, w }, h) {
      const { x0, x: x1, f, A: A2 } = this;
      const D2 = (c * tau) / h;
      let [X, Y, U, V] = [-tx, -ty, 0, 0];
      for (const [i, a2, b] of w) {
        const mx = (x0[2 * i] + x1[2 * i]) / 2;
        const my = (x0[2 * i + 1] + x1[2 * i + 1]) / 2;
        const dx = x1[2 * i] - x0[2 * i];
        const dy = x1[2 * i + 1] - x0[2 * i + 1];
        X += a2 * mx - b * my;
        Y += b * mx + a2 * my;
        U += a2 * dx - b * dy;
        V += b * dx + a2 * dy;
      }
      const Fx = c * X + D2 * U;
      const Fy = c * Y + D2 * V;
      const K = c / 2 + D2;
      for (const [i, a2, b] of w) {
        f[2 * i] -= a2 * Fx + b * Fy;
        f[2 * i + 1] -= a2 * Fy - b * Fx;
        for (const [j, p, s] of w) {
          const u = K * (a2 * p + b * s);
          const z = K * (b * p - a2 * s);
          this.addK(A2, i, j, u, z, -z, u);
        }
      }
    }
    // ---------------------------------------------------------------- the ground
    /** which places can meet the ground in this step, and what the ground is like there */
    look(grounds, h) {
      const { nodes, x, v, known: known2 } = this;
      const G = grounds.length;
      if (grounds !== this.seen) {
        this.seen = grounds;
        this.room = new Float64Array(G * nodes.length);
        known2.clear();
        this.pressed = 0;
      }
      this.touches = [];
      if (!G) return;
      const { room } = this;
      nodes.forEach((p, i) => {
        if (p.hold === 2) return;
        const [px, py] = [x[2 * i], x[2 * i + 1]];
        const go = 1.5 * h * hypot(v[2 * i], v[2 * i + 1]) + 1e-4;
        grounds.forEach(({ curve, mu, e }, k) => {
          const at2 = k * nodes.length + i;
          room[at2] -= go;
          if (room[at2] > 0) return;
          const { d: d2 } = closest(curve, px, py);
          const free = d2 - p.R - REACH - go;
          const was = known2.get(at2);
          if (free > 0) {
            room[at2] = free;
            known2.delete(at2);
            return;
          }
          room[at2] = 0;
          const away = hypot(px - near.x, py - near.y);
          const s = near.inside ? -1 : 1;
          let [nx, ny] = near.wall
            ? [near.x, near.y]
            : away > 1e-12
              ? [(s * (px - near.x)) / away, (s * (py - near.y)) / away]
              : [0, 1];
          const gone = was
            ? nx * was.nx + ny * was.ny < 0
            : d2 < 1e-6 && ny < 0;
          if (gone && d2 > THROUGH) known2.delete(at2);
          const back = gone && d2 <= THROUGH;
          if (back) [nx, ny] = [-nx, -ny];
          const tip = !near.wall && !near.r;
          const T = (d2 <= THROUGH ? was : void 0) ?? {
            i,
            mu,
            ...{ loss: lossOf(e), way: 0, slip: 0, rise: 0, on: false },
            k: FIRM * max(this.mass[i], this.heavy / 8),
            ...{ nx, ny, round: false, o: 0, cx: 0, cy: 0, r: 0, side: 1 },
            ...{ fx: 0, fy: 0, U: 0, U0: 0, fresh: true },
          };
          known2.set(at2, T);
          T.nx = nx;
          T.ny = ny;
          T.round = !near.wall && !(tip && back);
          if (T.round) {
            T.cx = near.x;
            T.cy = near.y;
            T.r = near.r;
            T.side = back ? -s : s;
          } else
            T.o = near.wall
              ? back
                ? -near.o
                : near.o
              : nx * near.x + ny * near.y;
          if (!T.on)
            T.loss =
              lossOf(e) / max(GENTLE, -(nx * v[2 * i] + ny * v[2 * i + 1]));
          T.fresh = true;
          this.touches.push(T);
        });
      });
    }
    floor(T, h) {
      const { x0, x: x1, f, A: A2, nodes } = this;
      const { i, k, mu } = T;
      const { R } = nodes[i];
      const [ax, ay] = [x0[2 * i], x0[2 * i + 1]];
      const [bx, by] = [x1[2 * i], x1[2 * i + 1]];
      let ux = T.nx;
      let uy = T.ny;
      let g0 = 0;
      let g1 = 0;
      let [ex, ey] = [ux, uy];
      if (T.round) {
        const [px, py] = [ax - T.cx, ay - T.cy];
        const [qx, qy] = [bx - T.cx, by - T.cy];
        const l0 = hypot(px, py);
        const l1 = hypot(qx, qy) || 1e-12;
        g0 = T.side * (l0 - T.r) - R;
        g1 = T.side * (l1 - T.r) - R;
        ux = (T.side * (px + qx)) / (l0 + l1);
        uy = (T.side * (py + qy)) / (l0 + l1);
        ex = (T.side * qx) / l1;
        ey = (T.side * qy) / l1;
      } else {
        g0 = ux * ax + uy * ay - T.o - R;
        g1 = ux * bx + uy * by - T.o - R;
      }
      const a2 = max(0, -g0);
      const z = max(0, -g1);
      T.U0 = 0.5 * k * a2 * a2;
      T.U = 0.5 * k * z * z;
      T.on = false;
      T.fx = T.fy = 0;
      if (!a2 && !z) return;
      const D2 = g1 - g0;
      let N = (k * (a2 + z)) / 2;
      let K = k / 2;
      if (abs2(D2) > 1e-12) {
        N = (-0.5 * k * (z * z - a2 * a2)) / D2;
        K = (N - k * z) / D2;
      }
      const more = 1 - (T.loss * D2) / h;
      K = K * more + (T.loss * N) / h;
      N *= more;
      T.on = true;
      if (N <= 0) return;
      const vt = (-uy * (bx - ax) + ux * (by - ay)) / h;
      const slip2 = hypot(vt, 2e-3);
      const w = vt / slip2;
      const s1 = mu * w;
      const dual =
        this.round && !T.fresh
          ? max(-1, min(1, T.way + T.rise * (vt - T.slip)))
          : 0;
      const rise2 = max(0, 1 - dual * w) / slip2;
      const Q = (mu * N * rise2) / h;
      const tx = -uy;
      const ty = ux;
      T.way = w;
      T.slip = vt;
      T.rise = rise2;
      T.fresh = false;
      T.fx = N * (ux - s1 * tx);
      T.fy = N * (uy - s1 * ty);
      f[2 * i] += T.fx;
      f[2 * i + 1] += T.fy;
      this.addK(
        A2,
        i,
        i,
        K * (ux - s1 * tx) * ex + Q * tx * tx,
        K * (ux - s1 * tx) * ey + Q * tx * ty,
        K * (uy - s1 * ty) * ex + Q * ty * tx,
        K * (uy - s1 * ty) * ey + Q * ty * ty
      );
    }
    // ---------------------------------------------------------------- one step
    /** goes on by h; false where it cannot be followed, however short the steps */
    step(h, world, deep = 0) {
      const { x, v, sticks } = this;
      const K = (this.keep[deep] ??= {
        x: new Float64Array(x.length),
        v: new Float64Array(x.length),
        s: new Float64Array(2 * sticks.length),
      });
      K.x.set(x);
      K.v.set(v);
      sticks.forEach((s, i) => {
        K.s[2 * i] = s.L1;
        K.s[2 * i + 1] = s.N;
      });
      if (this.once(h, world)) return true;
      x.set(K.x);
      v.set(K.v);
      sticks.forEach((s, i) => {
        s.L1 = K.s[2 * i];
        s.N = K.s[2 * i + 1];
      });
      return (
        deep < 6 &&
        this.step(h / 2, world, deep + 1) &&
        this.step(h / 2, world, deep + 1)
      );
    }
    once(h, world) {
      const { x0, x: x1, v, f, A: A2, M: M2, nodes } = this;
      const carried = nodes.some((p) => p.to);
      const before = carried
        ? this.energy(world.g) - this.given + this.lost
        : 0;
      this.loads(world, h);
      x0.set(x1);
      if (this.n) this.look(world.grounds, h);
      nodes.forEach((p, i) => {
        if (p.hold !== 2) {
          x1[2 * i] += h * v[2 * i];
          x1[2 * i + 1] += h * v[2 * i + 1];
        } else if (p.to) {
          const dx = p.to[0] - x0[2 * i];
          const dy = p.to[1] - x0[2 * i + 1];
          const q = min(1, (3 * h) / (hypot(dx, dy) || 1));
          x1[2 * i] += q * dx;
          x1[2 * i + 1] += q * dy;
        }
      });
      for (const s of this.sticks) {
        const dx = x0[2 * s.b] - x0[2 * s.a];
        const dy = x0[2 * s.b + 1] - x0[2 * s.a + 1];
        s.l0 = hypot(dx, dy) || 1e-12;
        s.L0 = s.L1;
        s.L1 = lengthAt(s, this.t + h);
        if (!s.spin) continue;
        const mx = dx + (h / 2) * (v[2 * s.b] - v[2 * s.a]);
        const my = dy + (h / 2) * (v[2 * s.b + 1] - v[2 * s.a + 1]);
        const l = hypot(mx, my) || 1;
        s.px = -my / l;
        s.py = mx / l;
        s.om0 =
          (-dy * (v[2 * s.b] - v[2 * s.a]) +
            dx * (v[2 * s.b + 1] - v[2 * s.a + 1])) /
          (s.l0 * s.l0);
      }
      const mh = 2 / (h * h);
      let last = Infinity;
      for (let it = 0; it < 14 && last > 0; it++) {
        this.round = it;
        for (let i = 0; i < A2.length; i++) A2[i] = mh * M2[i];
        f.set(this.steady);
        for (const s of this.sticks) this.stick(s, h);
        for (const q of this.bends) this.bend(q, h);
        for (const T of this.touches) this.floor(T, h);
        this.hand(h);
        this.inward(f);
        this.inertia(h);
        this.solve();
        let big = 0;
        for (let i = 0; i < nodes.length; i++) {
          const dx = this.outward(i, 0);
          const dy = this.outward(i, 1);
          x1[2 * i] += dx;
          x1[2 * i + 1] += dy;
          big = max(big, abs2(dx), abs2(dy));
        }
        if (!(big < 1e6)) return false;
        for (const s of this.sticks) this.tension(s, h);
        last = big < 1e-11 || (big < 1e-9 && big > last / 4) ? 0 : big;
      }
      if (last > 1e-7) return false;
      this.solved = h;
      for (let i = 0; i < v.length; i++) {
        const is =
          nodes[i >> 1].hold === 2 ? 0 : (2 * (x1[i] - x0[i])) / h - v[i];
        this.acc[i] = (is - v[i]) / h;
        v[i] = is;
      }
      this.books(h, world.air > 0);
      this.t += h;
      if (carried)
        this.given += this.energy(world.g) - this.given + this.lost - before;
      return true;
    }
    /** r −= M (2/h²)(x₁ − x₀ − h v₀), row by row of the band */
    inertia(h) {
      const { M: M2, r, n, w, b, d: d2, e, x0, x: x1, v, u, wideM: m2 } = this;
      const q = 2 / (h * h);
      for (let k = 0; k < d2.length; k++) {
        if (d2[k] < 0) continue;
        const i = k >> 1;
        const dx = x1[2 * i] - x0[2 * i] - h * v[2 * i];
        const dy = x1[2 * i + 1] - x0[2 * i + 1] - h * v[2 * i + 1];
        u[d2[k]] = q * (e[2 * k] * dx + e[2 * k + 1] * dy);
      }
      for (let i = 0; i < n; i++) {
        let s = 0;
        for (let j = max(0, i - m2), t = min(n - 1, i + m2); j <= t; j++)
          s += M2[i * w + j - i + b] * u[j];
        r[i] -= s;
      }
    }
    /** strong enough to lift all of it, and not so strong as to smash it */
    grip({ i, x, y }) {
      const { x0, mass, heavy } = this;
      const full = mass[i] * 900 + 40;
      const most = 30 * heavy + 20;
      const far = hypot(x0[2 * i] - x, x0[2 * i + 1] - y);
      return {
        k: full * min(1, most / (full * far + 1e-12)),
        c: 2 * sqrt2(full * mass[i]),
      };
    }
    /** what the hand pulls with along x or y */
    drawn(q, to, k, c, h) {
      const { x0, x: x1 } = this;
      return -k * ((x0[q] + x1[q]) / 2 - to) - (c * (x1[q] - x0[q])) / h;
    }
    hand(h) {
      const { pull: pull2, f } = this;
      if (!pull2) return;
      const { i, x, y } = pull2;
      const { k, c } = this.grip(pull2);
      f[2 * i] += this.drawn(2 * i, x, k, c, h);
      f[2 * i + 1] += this.drawn(2 * i + 1, y, k, c, h);
      const kk = k / 2 + c / h;
      this.addK(this.A, i, i, kk, 0, 0, kk);
    }
    /** what drives put in, what damping takes out */
    books(h, windy) {
      const { x0, x: x1, wind, pull: pull2 } = this;
      const moved = (q) => x1[q] - x0[q];
      if (windy)
        for (let q = 0; q < x1.length; q++) this.lost -= wind[q] * moved(q);
      if (pull2) {
        const { i, x, y } = pull2;
        const { k, c } = this.grip(pull2);
        this.given +=
          this.drawn(2 * i, x, k, c, h) * moved(2 * i) +
          this.drawn(2 * i + 1, y, k, c, h) * moved(2 * i + 1);
      }
      for (const s of this.sticks) {
        if (s.beat) this.given -= s.N * (s.L1 - s.L0);
        if (s.slack && s.c) {
          const was2 = max(0, s.l0 - s.L0);
          const is = max(0, s.lp - s.L1);
          this.lost +=
            s.N * (s.lp - s.l0) - (s.k * (is * is - was2 * was2)) / 2;
        } else if (s.c)
          this.lost += (s.c * (s.lp - s.L1 - (s.l0 - s.L0)) ** 2) / h;
        if (!s.spin) continue;
        const { spin } = s;
        if (spin.om !== void 0) this.given += spin.now * spin.is * h;
        else this.lost += spin.b * spin.is ** 2 * h;
      }
      for (const { c, tau, w } of this.bends) {
        if (!tau) continue;
        let [U, V] = [0, 0];
        for (const [i, a2, b] of w) {
          U += a2 * moved(2 * i) - b * moved(2 * i + 1);
          V += b * moved(2 * i) + a2 * moved(2 * i + 1);
        }
        this.lost += (c * tau * (U * U + V * V)) / h;
      }
      let held = 0;
      let was = 0;
      for (const { i, fx, fy, U, U0 } of this.touches) {
        this.lost -= fx * moved(2 * i) + fy * moved(2 * i + 1) + U - U0;
        held += U;
        was += U0;
      }
      this.lost += this.pressed - was;
      this.pressed = held;
    }
    // ---------------------------------------------------------------- reading it
    energy(g) {
      const { x: X, v, nodes, mass } = this;
      let E = this.pressed;
      nodes.forEach((p, i) => {
        const m2 = p.m + (p.extra ?? 0);
        E += 0.5 * m2 * (v[2 * i] ** 2 + v[2 * i + 1] ** 2);
        E += mass[i] * g * X[2 * i + 1];
      });
      for (const s of this.sticks) {
        for (const q of [0, 1]) {
          const p = v[2 * s.a + q];
          const r = v[2 * s.b + q];
          E += (s.m / 6) * (p * p + p * r + r * r);
        }
        const x = this.lengthOf(s) - s.L1;
        E += 0.5 * s.k * (s.slack ? max(0, x) : x) ** 2;
      }
      for (const { c, tx, ty, w } of this.bends) {
        let [x, y] = [-tx, -ty];
        for (const [i, a2, b] of w) {
          x += a2 * X[2 * i] - b * X[2 * i + 1];
          y += b * X[2 * i] + a2 * X[2 * i + 1];
        }
        E += 0.5 * c * (x * x + y * y);
      }
      return E;
    }
    lengthOf({ a: a2, b }) {
      const { x } = this;
      return hypot(x[2 * b] - x[2 * a2], x[2 * b + 1] - x[2 * a2 + 1]);
    }
    /** how fast a stick turns now, rad/s */
    turning({ a: a2, b }) {
      const { x, v } = this;
      const dx = x[2 * b] - x[2 * a2];
      const dy = x[2 * b + 1] - x[2 * a2 + 1];
      const u = v[2 * b] - v[2 * a2];
      const w = v[2 * b + 1] - v[2 * a2 + 1];
      return (dx * w - dy * u) / max(dx * dx + dy * dy, 1e-24);
    }
    /**
     * The inertia that a motor on this stick feels, kg·m²: the last step solved A δx = F, A = 2M/h² + K, and
     * makes δv = 2 δx/h of it. The bars that hang on it are in A, so it is that of the whole mechanism.
     */
    inertiaAt(s, world) {
      if (!this.solved) this.rehearse(world);
      const { f, x, solved: h } = this;
      if (!h) return 1;
      const dx = x[2 * s.b] - x[2 * s.a];
      const dy = x[2 * s.b + 1] - x[2 * s.a + 1];
      const l2 = max(dx * dx + dy * dy, 1e-24);
      f.fill(0);
      f.set([dy / l2, -dx / l2], 2 * s.a);
      f.set([-dy / l2, dx / l2], 2 * s.b);
      this.inward(f);
      this.again();
      const u = this.outward(s.b, 0) - this.outward(s.a, 0);
      const w = this.outward(s.b, 1) - this.outward(s.a, 1);
      const turns = (dx * w - dy * u) / l2;
      return turns > 0 ? (h * h) / (2 * turns) : 1;
    }
    /** a step that is taken back: it leaves only its matrix */
    rehearse(world) {
      const { t, given, lost, pressed: pressed2 } = this;
      const x = this.x.slice();
      const v = this.v.slice();
      const acc = this.acc.slice();
      const s = this.sticks.map(({ N, L1, spin }) => ({
        N,
        L1,
        spin: spin && { ...spin },
      }));
      this.once(1e-3, { ...world, grounds: [] });
      this.x.set(x);
      this.v.set(v);
      this.acc.set(acc);
      this.sticks.forEach((q, i) => Object.assign(q, s[i]));
      Object.assign(this, { t, given, lost, pressed: pressed2 });
      this.seen = [];
    }
    /**
     * What holds a place there: the force of a pin or a rail on it, and how hard a clamp turns it, from
     * Newton's law for that place. All that pulls on it counts.
     */
    support(i, g) {
      const { x: X, nodes, acc } = this;
      const k = 2 * i;
      const G = this.t > 0 ? this.steady : [];
      let x = -(G[k] ?? 0);
      let y = -(G[k + 1] ?? -this.mass[i] * g);
      let turn = 0;
      x += nodes[i].m * acc[k];
      y += nodes[i].m * acc[k + 1];
      for (const s of this.sticks) {
        if (s.a !== i && s.b !== i) continue;
        const o = 2 * (s.a === i ? s.b : s.a);
        const dx = X[o] - X[k];
        const dy = X[o + 1] - X[k + 1];
        const l = hypot(dx, dy) || 1;
        x -= (s.N * dx) / l;
        y -= (s.N * dy) / l;
        x += s.m * (acc[k] / 3 + acc[o] / 6);
        y += s.m * (acc[k + 1] / 3 + acc[o + 1] / 6);
        if (!s.spin) continue;
        const F2 = ((s.a === i ? 1 : -1) * s.spin.now) / l;
        x += F2 * s.px;
        y += F2 * s.py;
      }
      for (const q of this.bends) {
        const at2 = q.w.find(([j]) => j === i);
        if (!at2) continue;
        let [bx, by] = [-q.tx, -q.ty];
        for (const [j, a2, b] of q.w) {
          bx += a2 * X[2 * j] - b * X[2 * j + 1];
          by += b * X[2 * j] + a2 * X[2 * j + 1];
        }
        x += q.c * (at2[1] * bx + at2[2] * by);
        y += q.c * (at2[1] * by - at2[2] * bx);
        if (q.w.length === 2 && q.w[0][0] === i)
          turn += q.c * ((bx + q.tx) * q.ty - (by + q.ty) * q.tx);
      }
      if (nodes[i].hold === 1) {
        const [nx, ny] = this.e.subarray(4 * i + 2, 4 * i + 4);
        const N = x * nx + y * ny;
        [x, y] = [N * nx, N * ny];
      }
      const least = 1e-7 * (abs2(x) + abs2(y));
      return [abs2(x) < least ? 0 : x, abs2(y) < least ? 0 : y, turn];
    }
    /** it lets itself down to where it rests: Newton on the forces, no motion. False where it cannot */
    settle(world) {
      const { x: x1, x0, A: A2, n, nodes, f } = this;
      const kept = x1.slice();
      this.v.fill(0);
      this.loads({ g: world.g, air: 0 }, 1);
      const slow = 1e30;
      for (let it = 0; it < 60; it++) {
        A2.fill(0);
        f.set(this.steady);
        x0.set(x1);
        for (const s of this.sticks) {
          s.l0 = this.lengthOf(s) || 1e-12;
          s.L0 = s.L1 = lengthAt(s, 0);
          [s.N] = this.law(s, s.l0, slow);
          this.stick(s, slow);
        }
        for (const q2 of this.bends) this.bend(q2, slow);
        for (let i = 0; i < A2.length; i++) A2[i] *= 2;
        this.inward(f);
        this.solve();
        let big = 0;
        for (let i = 0; i < n; i++) big = max(big, abs2(this.r[i]));
        if (!(big < 1e3)) break;
        const q = min(1, 0.05 / big);
        nodes.forEach((_, i) => {
          x1[2 * i] += q * this.outward(i, 0);
          x1[2 * i + 1] += q * this.outward(i, 1);
        });
        if (big < 1e-10) return true;
      }
      x1.set(kept);
      for (const s of this.sticks) s.N = 0;
      return false;
    }
    /**
     * How many ways it can move with every bar as long as it is and every angle that is kept as it is, and
     * how many of those conditions the others already hold: that many bars could go.
     */
    freedom() {
      const rows = [];
      const { d: d2, e, x: X, n } = this;
      const row = (l) => {
        const R = new Float64Array(n);
        for (const [i, x, y] of l)
          for (let p = 0; p < 2; p++) {
            const I2 = d2[2 * i + p];
            if (I2 >= 0)
              R[I2] += e[4 * i + 2 * p] * x + e[4 * i + 2 * p + 1] * y;
          }
        rows.push(R);
      };
      const way = (i, j) => {
        const x = X[2 * j] - X[2 * i];
        const y = X[2 * j + 1] - X[2 * i + 1];
        const l = hypot(x, y) || 1;
        return [x / l, y / l];
      };
      for (const s of this.sticks) {
        if (s.slack === true || s.soft === true) continue;
        const [x, y] = way(s.a, s.b);
        row([
          [s.a, -x, -y],
          [s.b, x, y],
        ]);
      }
      for (const { w } of this.bends) {
        const [x, y] = way(w[0][0], w[w.length - 1][0]);
        row(w.map(([k, a2, b]) => [k, b * x - a2 * y, a2 * x + b * y]));
      }
      const rank = independent(rows).length;
      return { ways: n - rank, spare: rows.length - rank };
    }
  };
  function independent(rows) {
    const kept = [];
    const out = [];
    rows.forEach((R, i) => {
      for (const { row, at: at3 } of kept) {
        const f = R[at3] / row[at3];
        if (f) for (let j = 0; j < R.length; j++) R[j] -= f * row[j];
      }
      let at2 = 0;
      for (let j = 1; j < R.length; j++) if (abs2(R[j]) > abs2(R[at2])) at2 = j;
      if (!(abs2(R[at2]) > 1e-7)) return;
      kept.push({ row: R, at: at2 });
      out.push(i);
    });
    return out;
  }
  var lengthAt = ({ L, beat }, t) =>
    beat ? L * (1 + beat.A * Math.sin(2 * Math.PI * beat.f * t + beat.ph)) : L;
  var losses = /* @__PURE__ */ new Map();
  function lossOf(e) {
    let d2 = losses.get(e);
    if (d2 === void 0) losses.set(e, (d2 = lossFor(e)));
    return d2;
  }
  function numbering(next) {
    const order = [];
    const seen = /* @__PURE__ */ new Set();
    const spread = (from) => {
      const list = [from];
      const mark = new Set(list);
      for (const i of list)
        for (const j of [...next[i]].sort(
          (a2, b) => next[a2].size - next[b].size
        ))
          if (!mark.has(j)) {
            mark.add(j);
            list.push(j);
          }
      return list;
    };
    next.forEach((_, i) => {
      if (seen.has(i)) return;
      const there = spread(i);
      for (const j of spread(there[there.length - 1])) {
        seen.add(j);
        order.push(j);
      }
    });
    return order;
  }

  // src/mechanics/frames.ts
  var stock = (name, E, rho, pull2, push = pull2) => ({
    name,
    E,
    rho,
    pull: pull2,
    push,
  });
  var STOCK = {
    steel: stock("steel", 2e11, 7850, 4e8),
    alu: stock("aluminium", 69e9, 2700, 27e7),
    ti: stock("titanium", 114e9, 4430, 88e7),
    oak: stock("oak, along the grain", 12e9, 720, 9e7, 5e7),
    concrete: stock("concrete", 3e10, 2400, 3e6, 3e7),
    cfrp: stock("carbon fibre", 135e9, 1600, 15e8, 12e8),
    nylon: stock("nylon", 3e9, 1140, 75e6),
    rubber: stock("rubber", 5e6, 1100, 15e6),
  };
  var isStock = (name) =>
    typeof name === "string" &&
    Object.prototype.hasOwnProperty.call(STOCK, name);
  var num3 = (label, unit2, def, min3 = 0, max3 = 1e6) => ({
    label,
    unit: unit2,
    def,
    min: min3,
    max: max3,
  });
  var isHold = (x) => x === "free" || x === "pin" || x === "slide";
  var JOINT_PROPS = {
    m: num3("extra mass on it", "kg", 0),
    ang: num3("tilt of the rail", "\xB0", 0, -180, 180),
  };
  var ballOf = ({ props: { m: m2 } }) =>
    m2 > 0 ? min2(0.25, max2(0.06, 0.075 * Math.cbrt(m2))) : 0;
  var thick = (def) => num3("thickness", "mm", def, 0.1, 1e3);
  var BARS = {
    link: { name: "Bar", props: { d: thick(20) } },
    beam: { name: "Beam", props: { d: thick(20) } },
    cord: {
      name: "Hanging rope",
      props: { d: thick(6), L: num3("length", "m", 1, 0.01, 1e4) },
    },
    coil: {
      name: "Coil spring",
      props: {
        k: num3("stiffness", "N/m", 400),
        c: num3("damping", "N\xB7s/m", 0.5),
        L: num3("length at rest", "m", 1, 0.01, 1e4),
      },
    },
    ram: {
      name: "Ram",
      props: {
        d: thick(20),
        A: num3("stroke, each way", "% of its length", 15, 0, 90),
        f: num3("strokes a second", "Hz", 0.5, 0, 100),
        ph: num3("starts at", "\xB0", 0, -360, 360),
      },
    },
    crank: {
      name: "Crank",
      props: {
        d: thick(20),
        rps: num3("turns a second (\u2212 is clockwise)", "", 0.5, -100, 100),
        T: num3("most torque", "N\xB7m", 200),
      },
    },
  };
  var isBarType = (type) =>
    typeof type === "string" &&
    Object.prototype.hasOwnProperty.call(BARS, type);
  var isStuffed = ({ type }) => type !== "coil";
  var { max: max2, min: min2, PI: PI2 } = Math;
  function solidOf({ props, stock: stock2 }) {
    const s = STOCK[stock2];
    const r = props.d / 2e3;
    return { ...s, r, A: PI2 * r * r, I: (PI2 * r ** 4) / 4 };
  }
  var PIECES = { beam: 12, cord: 16 };
  var piecesOf = ({ type }) => PIECES[type] ?? 1;
  var PIN = 5e-3;
  var LATE = 2e-4;
  var QUIET = 0.03;
  function axleEnd(bar, joints) {
    const held = [bar.a, bar.b].map(
      (id) => joints.find((j) => j.id === id)?.hold === "pin"
    );
    return held[0] === held[1] ? -1 : held[0] ? 0 : 1;
  }
  var Frames = class _Frames {
    /** `was`: those that these come from; what is still there goes on as it was, but for `not` */
    constructor(drawn, was, not) {
      this.drawn = drawn;
      this.bodies = [];
      /** where each place is: joints by their id, and the places within a bar as "b3#5" */
      this.spots = /* @__PURE__ */ new Map();
      /** the sticks of each bar, from its first end to its second */
      this.sticks = /* @__PURE__ */ new Map();
      /** what each body is owed, s */
      this.owed = /* @__PURE__ */ new Map();
      /** how long each has lain still, s */
      this.calm = /* @__PURE__ */ new Map();
      this.build((key) =>
        not?.has(key.split("#")[0]) ? void 0 : was?.spots.get(key)
      );
    }
    get empty() {
      return !this.bodies.length;
    }
    // ---------------------------------------------------------------- putting it together
    build(was) {
      const { joints, bars, rotors = [], g } = this.drawn;
      const nodes = [];
      const keys = [];
      const sticks = [];
      const owner = [];
      const bends = [];
      const index = /* @__PURE__ */ new Map();
      const node = (key, p) => {
        const old = was(key);
        if (old) {
          const { x, v } = old.body;
          const k = 2 * old.i;
          [p.x, p.y, p.vx, p.vy] = [x[k], x[k + 1], v[k], v[k + 1]];
        }
        index.set(key, nodes.length);
        keys.push(key);
        return nodes.push(p) - 1;
      };
      const HOLDS = { free: 0, slide: 1, pin: 2 };
      for (const j of joints)
        node(j.id, {
          ...{ x: j.x, y: j.y, m: j.props.m, hold: HOLDS[j.hold] },
          ang: (j.props.ang * PI2) / 180,
          R: ballOf(j),
        });
      const byId = new Map(joints.map((j) => [j.id, j]));
      const meets = /* @__PURE__ */ new Map();
      for (const c of bars) {
        const [A2, B] = [byId.get(c.a), byId.get(c.b)];
        const { props: p, type } = c;
        const n = piecesOf(c);
        const D2 = max2(1e-6, Math.hypot(B.x - A2.x, B.y - A2.y));
        const L = p.L ?? D2;
        const l = L / n;
        const q = isStuffed(c) ? solidOf(c) : null;
        const list = [index.get(c.a)];
        const sag =
          type === "cord" && L > D2 * (1 + 1e-9)
            ? hang([A2.x, A2.y], [B.x, B.y], n, l)
            : null;
        for (let i = 1; i < n; i++) {
          const [x, y] = sag?.[i] ?? [
            A2.x + (i / n) * (B.x - A2.x),
            A2.y + (i / n) * (B.y - A2.y),
          ];
          list.push(
            node(`${c.id}#${i}`, { x, y, m: 0, hold: 0, ang: 0, R: q?.r ?? 0 })
          );
        }
        list.push(index.get(c.b));
        const m2 = q ? q.rho * q.A * l : 0;
        const k = q ? (q.E * q.A) / l : p.k;
        for (let i = 0; i < n; i++) {
          const s = {
            ...{ a: list[i], b: list[i + 1], L: l, m: m2, k },
            c: q ? 2 * QUIET * Math.sqrt(k * m2) : p.c,
            slack: type === "cord",
            soft: type === "coil",
            wide: q ? 2 * q.r : 0,
          };
          if (type === "ram") {
            const [amp, ph] = [p.A / 100, (p.ph * PI2) / 180];
            s.beat = { A: amp, f: p.f, ph };
            s.L = l / (1 + amp * Math.sin(ph));
          }
          sticks.push(s);
          owner.push(c.id);
        }
        const rotor = rotors.find((r) => r.bar === c.id);
        const stick = sticks[sticks.length - 1];
        if (rotor) {
          if (axleEnd(c, joints) === 1) [stick.a, stick.b] = [stick.b, stick.a];
          const spin = { T: 0, b: rotor.b, now: 0, is: 0 };
          stick.spin = spin;
          const at2 = nodes[stick.b];
          at2.extra = (at2.extra ?? 0) + rotor.J / D2 ** 2;
        } else if (type === "crank")
          stick.spin = {
            ...{ om: 2 * PI2 * p.rps, max: p.T },
            ...{ T: 0, b: 0, now: 0, is: 0 },
          };
        if (type === "beam" && q) {
          const w = 1 / l;
          for (let i = 1; i < n; i++)
            bends.push({
              ...{ c: (q.E * q.I) / l, tau: LATE, tx: 0, ty: 0 },
              w: [
                [list[i - 1], w, 0],
                [list[i], -2 * w, 0],
                [list[i + 1], w, 0],
              ],
            });
        }
        if (!q || type === "cord") continue;
        const firm = ((type === "beam" ? 2 : 3) * q.E * q.I) / l;
        for (const [J, i, j, far] of [
          [A2, list[0], list[1], B],
          [B, list[n], list[n - 1], A2],
        ]) {
          if (!J.stiff) continue;
          const [x, y] = [(far.x - J.x) / D2, (far.y - J.y) / D2];
          meets.set(J, [...(meets.get(J) ?? []), { i, j, x, y, l, k: firm }]);
        }
      }
      for (const [J, list] of meets)
        bends.push(...welds(list, J.hold === "pin"));
      this.lighten(nodes, sticks);
      const up = nodes.map((_, i) => i);
      const root = (i) => (up[i] === i ? i : (up[i] = root(up[i])));
      for (const s of sticks) up[root(s.a)] = root(s.b);
      for (const { w } of bends)
        for (const [i] of w) up[root(i)] = root(w[0][0]);
      const sets = /* @__PURE__ */ new Map();
      const place = nodes.map((_, i) => {
        const r = root(i);
        const set = sets.get(r) ?? { n: [], s: [], b: [] };
        sets.set(r, set);
        return set.n.push(i) - 1;
      });
      sticks.forEach((s, i) => sets.get(root(s.a)).s.push(i));
      for (const b of bends) sets.get(root(b.w[0][0])).b.push(b);
      for (const { n, s, b } of sets.values()) {
        const body = new FrameBody(
          n.map((i) => nodes[i]),
          s.map((i) => ({
            ...sticks[i],
            a: place[sticks[i].a],
            b: place[sticks[i].b],
          })),
          b.map((q) => ({
            ...q,
            w: q.w.map(([i, x, y]) => [place[i], x, y]),
          }))
        );
        this.bodies.push(body);
        n.forEach((i, k) => this.spots.set(keys[i], { body, i: k }));
        s.forEach((i, k) => {
          const list = this.sticks.get(owner[i]) ?? [];
          list.push({ body, stick: body.sticks[k] });
          this.sticks.set(owner[i], list);
        });
        const old = n.map((i) => was(keys[i])?.body).find(Boolean);
        if (old) body.t = old.t;
        const still =
          !old &&
          body.n > 0 &&
          body.n < 120 &&
          !body.sticks.some((q) => q.slack ?? false) &&
          !body.sticks.some((q) => q.beat ?? q.spin) &&
          !s.some(
            (i) => bars.find((c) => c.id === owner[i])?.type === "beam"
          ) &&
          body.freedom().ways === 0;
        if (still) body.settle({ g });
      }
    }
    /** what would weigh nothing gets the pin that it has */
    lighten(nodes, sticks) {
      const heavy = new Set(sticks.flatMap((s) => (s.m ? [s.a, s.b] : [])));
      nodes.forEach((p, i) => {
        if (!heavy.has(i) && !(p.m > 0) && !p.extra) p.m = PIN;
      });
    }
    static {
      // ---------------------------------------------------------------- moving
      /** how long a step of it may be, s: a small frame is worked out finer, as it costs nothing */
      this.fine = ({ n }) => 1 / (n > 150 ? 240 : n > 40 ? 480 : 960);
    }
    /** the longest step that no body here has to divide */
    get span() {
      return (
        this.bodies.reduce((h, B) => max2(h, _Frames.fine(B)), 0) || 1 / 960
      );
    }
    /**
     * All go on by h. What is due may wait until it is worth a step; `now`: nothing waits. False where a bar
     * is pulled harder than can be followed.
     */
    step(h, world, now) {
      for (const B of this.bodies) {
        if (!B.n && !B.nodes.some((p) => p.to)) continue;
        if (this.rests(B, h)) continue;
        const due = (this.owed.get(B) ?? 0) + h;
        const most = _Frames.fine(B) * (1 + 1e-9);
        if (!now && due < most / (1 + 1e-6)) {
          this.owed.set(B, due);
          continue;
        }
        this.owed.set(B, 0);
        const n = Math.ceil(due / most - 1e-9);
        for (let i = 0; i < n; i++) if (!B.step(due / n, world)) return false;
      }
      return true;
    }
    /** what has come to rest is left alone until something about it changes */
    rests(B, h) {
      if (B.pull ?? B.nodes.some((p) => p.to))
        return this.calm.delete(B) && false;
      if (B.sticks.some((s) => s.beat ?? s.spin)) return false;
      const since = this.calm.get(B) ?? 0;
      if (since > 0.3) return true;
      let top = 0;
      for (const x of B.v) top = max2(top, Math.abs(x));
      this.calm.set(B, top < 2e-5 ? since + h : 0);
      return false;
    }
    /** something about the world is different: nothing rests */
    wake() {
      this.calm.clear();
    }
    // ---------------------------------------------------------------- reading it
    energy(g) {
      return this.bodies.reduce((s, B) => s + B.energy(g), 0);
    }
    get given() {
      return this.bodies.reduce((s, B) => s + B.given, 0);
    }
    get lost() {
      return this.bodies.reduce((s, B) => s + B.lost, 0);
    }
    forget() {
      for (const B of this.bodies) B.given = B.lost = 0;
    }
    read(key, of) {
      const spot = this.spots.get(key);
      if (!spot) return void 0;
      const list = spot.body[of];
      return [list[2 * spot.i], list[2 * spot.i + 1]];
    }
    posOf(key) {
      return this.read(key, "x");
    }
    speedOf(key) {
      return this.read(key, "v");
    }
    /** the places along a bar, from its first joint to its second */
    wayOf(bar) {
      const keys = [bar.a];
      for (let i = 1; i < piecesOf(bar); i++) keys.push(`${bar.id}#${i}`);
      return [...keys, bar.b].map((k) => this.posOf(k));
    }
    /** what pulls along a bar in its middle, N; below 0 it is pushed */
    forceIn(id) {
      const list = this.sticks.get(id) ?? [];
      const q = list[list.length >> 1];
      return q ? q.stick.N : 0;
    }
    /**
     * How near a bar is to giving way, 0…1: the stress from the pull along it, and from its bending at the
     * worst place, over what its stock bears
     */
    strain(bar) {
      if (!isStuffed(bar)) return 0;
      const { A: A2, E, r, pull: pull2, push } = solidOf(bar);
      const N = this.forceIn(bar.id);
      let bent = 0;
      if (bar.type === "beam") {
        const way = this.wayOf(bar);
        const l = Math.hypot(way[1][0] - way[0][0], way[1][1] - way[0][1]);
        for (let i = 1; i < way.length - 1; i++) {
          const [a2, b, c] = [way[i - 1], way[i], way[i + 1]];
          const k = Math.hypot(
            a2[0] - 2 * b[0] + c[0],
            a2[1] - 2 * b[1] + c[1]
          );
          bent = max2(bent, (E * r * k) / (l * l));
        }
      }
      return (Math.abs(N) / A2 + bent) / (N < 0 ? push : pull2);
    }
    massOf(bar) {
      return (this.sticks.get(bar.id) ?? []).reduce((s, q) => s + q.stick.m, 0);
    }
    /** what holds a joint there: across, up and turning */
    supportOf(id, g) {
      const spot = this.spots.get(id);
      return spot?.body.support(spot.i, g);
    }
    /** every joint and bar that hangs together with this one */
    bodyOf(id) {
      return this.spots.get(id)?.body ?? this.sticks.get(id)?.[0]?.body;
    }
    // ---------------------------------------------------------------- by hand
    /** takes hold of the place of this joint or bar that is nearest to `at` */
    grab(id, at2) {
      const keys = [...this.spots.keys()].filter(
        (k) => k === id || k.startsWith(`${id}#`)
      );
      const bar = this.drawn.bars.find((c) => c.id === id);
      if (bar) keys.push(bar.a, bar.b);
      const far = (k) => {
        const [x2, y2] = this.posOf(k);
        return Math.hypot(x2 - at2[0], y2 - at2[1]);
      };
      if (!keys.length) return false;
      const key = keys.reduce((a2, b) => (far(b) < far(a2) ? b : a2));
      const [x, y] = this.posOf(key);
      this.grip = { key, off: [x - at2[0], y - at2[1]] };
      this.pull(at2);
      return true;
    }
    pull(at2) {
      if (!this.grip) return;
      const { key, off: off2 } = this.grip;
      const { body, i } = this.spots.get(key);
      const to = [at2[0] + off2[0], at2[1] + off2[1]];
      if (body.nodes[i].hold === 2) body.nodes[i].to = to;
      else body.pull = { i, x: to[0], y: to[1] };
    }
    letGo() {
      if (!this.grip) return;
      const { body, i } = this.spots.get(this.grip.key);
      delete body.nodes[i].to;
      body.pull = void 0;
      this.grip = void 0;
    }
    /** what a hand has hold of, and where it pulls to */
    get held() {
      if (!this.grip) return void 0;
      const { body, i } = this.spots.get(this.grip.key);
      const { pull: pull2 } = body;
      const at2 = this.posOf(this.grip.key);
      return {
        at: at2,
        to: pull2 ? [pull2.x, pull2.y] : (body.nodes[i].to ?? at2),
      };
    }
    // ---------------------------------------------------------------- motors of the circuit
    turned(bar) {
      return this.sticks.get(bar)?.[0];
    }
    speedAt(bar) {
      const q = this.turned(bar);
      return q ? q.body.turning(q.stick) : 0;
    }
    inertiaAt(bar, world) {
      const q = this.turned(bar);
      return q ? q.body.inertiaAt(q.stick, world) : 1;
    }
    torqueAt(bar) {
      return this.turned(bar)?.stick.spin?.T ?? 0;
    }
    setTorque(bar, T) {
      const spin = this.turned(bar)?.stick.spin;
      if (spin) spin.T = T;
    }
    /** the work that the torque of the motor on this bar did in the last step of h, J */
    workAt(bar, h) {
      const spin = this.turned(bar)?.stick.spin;
      return spin ? spin.T * spin.is * h : 0;
    }
  };
  function welds(list, clamped) {
    if (clamped)
      return list.map(({ i, j, x, y, l, k }) => ({
        ...{ c: k, tau: LATE, tx: x, ty: y },
        w: [
          [i, -1 / l, 0],
          [j, 1 / l, 0],
        ],
      }));
    const [one] = list;
    return list.slice(1).map((two) => {
      const co = one.x * two.x + one.y * two.y;
      const si = one.x * two.y - one.y * two.x;
      return {
        ...{ c: 1 / (1 / one.k + 1 / two.k), tau: LATE, tx: 0, ty: 0 },
        w: [
          [one.i, co / one.l - 1 / two.l, si / one.l],
          [one.j, -co / one.l, -si / one.l],
          [two.j, 1 / two.l, 0],
        ],
      };
    });
  }
  function hang(A2, B, n, l) {
    const X = B[0] - A2[0];
    const Y = B[1] - A2[1];
    const f = X < 0 ? -1 : 1;
    let H = 0.3 * n;
    let V = -n / 2;
    const off2 = (h, v) => {
      let [x, y, a2, b, c] = [-X * f, -Y, 0, 0, 0];
      for (let i = 0; i < n; i++) {
        const w = v + i + 0.5;
        const r = Math.hypot(h, w);
        x += (l * h) / r;
        y += (l * w) / r;
        a2 += (l * w * w) / r ** 3;
        b -= (l * h * w) / r ** 3;
        c += (l * h * h) / r ** 3;
      }
      return [x, y, a2, b, c];
    };
    const miss = (h, v) => {
      const [x, y] = off2(h, v);
      return Math.hypot(x, y);
    };
    for (let k = 0; k < 80; k++) {
      const [x, y, a2, b, c] = off2(H, V);
      if (Math.hypot(x, y) < 1e-13) break;
      const d2 = a2 * c - b * b;
      const p = (c * x - b * y) / d2;
      const q = (a2 * y - b * x) / d2;
      let s = 1;
      while (
        s > 1e-6 &&
        (H - s * p <= 0 || miss(H - s * p, V - s * q) > Math.hypot(x, y))
      )
        s /= 2;
      H -= s * p;
      V -= s * q;
    }
    const out = [A2];
    for (let i = 0; i < n; i++) {
      const w = V + i + 0.5;
      const r = Math.hypot(H, w);
      const [x, y] = out[i];
      out.push([x + (f * l * H) / r, y + (l * w) / r]);
    }
    return out;
  }

  // src/mechanics/frame-rows.ts
  var SOFT = 1e8;
  var BACK = 40;
  var soleAxle = (bar, joints) =>
    joints.find((j) => j.id === bar.a)?.hold === "pin"
      ? 0
      : joints.find((j) => j.id === bar.b)?.hold === "pin"
        ? 1
        : -1;
  function beyondFrames({ joints, bars, air, frames }) {
    const out = /* @__PURE__ */ new Set();
    const place = (id) => frames.posOf(id);
    for (const c of bars) {
      if (c.type === "cord") out.add("a rope that can go slack");
      if (c.type === "beam") out.add("a beam that bends");
      if (isStuffed(c) && c.type !== "cord" && STOCK[c.stock].E < SOFT)
        out.add("a bar of rubber: it stretches");
      if (c.type === "crank") {
        const end = soleAxle(c, joints);
        const far = joints.find((j) => j.id === (end ? c.a : c.b));
        if (end < 0 || far?.hold !== "free" || far.stiff)
          out.add("a crank whose axle is not held fast");
      }
    }
    for (const j of joints) {
      if (!j.stiff || j.hold === "pin") continue;
      const ways2 = bars
        .filter((c) => isStuffed(c) && (c.a === j.id || c.b === j.id))
        .map((c) => {
          const [x, y] = place(c.a === j.id ? c.b : c.a);
          const [a2, b] = place(j.id);
          return Math.atan2(y - b, x - a2);
        });
      if (ways2.slice(1).some((a2) => Math.abs(Math.sin(a2 - ways2[0])) < 0.1))
        out.add("a stiff joint between two bars in one line");
    }
    if (air > 0 && bars.length) out.add("the air that bars push aside");
    return [...out];
  }
  function frameRows(sheet, tools) {
    const { frames, joints, bars, g, names, motors } = sheet;
    const { fresh, number: number2, t, now } = tools;
    const work = [];
    const draw = [];
    const free = [];
    const n6 = (x) => number2(+x.toPrecision(12));
    const sum = (terms) =>
      terms.filter(Boolean).join("+").replace(/\+-/g, "-") || "0";
    const single = (text) => /^\\?[a-zA-Z]+_\{\w+\}$/.test(text);
    const by = (k, text, size = 1) => {
      if (Math.abs(k) < 1e-13 * size || text === "0") return "";
      const factor = n6(k).replace(/^(-?)1$/, "$1");
      return factor + (single(text) ? text : `\\left(${text}\\right)`);
    };
    const minus2 = (a2, b) => {
      if (b === "0") return a2;
      const less = single(b) ? `-${b}` : `-\\left(${b}\\right)`;
      return a2 === "0" ? less : a2 + less;
    };
    const row = (letter, below, text) => {
      const s = fresh(letter, below);
      work.push(`${s}=${text}`);
      return s;
    };
    const passed = `\\left(${t}-${n6(now)}\\right)`;
    const clamped = new Set(
      joints.flatMap((j) =>
        j.stiff && j.hold === "pin"
          ? bars
              .filter((c) => isStuffed(c) && (c.a === j.id || c.b === j.id))
              .map((c) => (c.a === j.id ? c.b : c.a))
          : []
      )
    );
    for (const j of joints) {
      if (clamped.has(j.id)) continue;
      const body = frames.bodyOf(j.id);
      const mine = joints.filter((o) => frames.bodyOf(o.id) === body);
      const led = bars.some(
        (c) =>
          (c.type === "ram" || c.type === "crank") &&
          frames.bodyOf(c.a) === body
      );
      const stands = body && !led && body.freedom().ways === 0;
      for (const o of mine) if (stands) clamped.add(o.id);
    }
    const driven = /* @__PURE__ */ new Map();
    for (const c of bars)
      if (c.type === "crank" && !motors.some((m3) => m3.bar === c.id)) {
        const first = soleAxle(c, joints) === 0;
        driven.set(first ? c.b : c.a, { bar: c, axle: first ? c.a : c.b });
      }
    const spots = /* @__PURE__ */ new Map();
    const quick = [];
    for (const j of joints) {
      const name = names.get(j.id);
      const at2 = [...frames.posOf(j.id)];
      const v = [...frames.speedOf(j.id)];
      const still = { v: [0, 0], a: [0, 0], by: [] };
      const none = {
        speed: ["0", "0"],
        gain: ["0", "0"],
      };
      if (j.hold === "pin" || clamped.has(j.id)) {
        spots.set(j.id, {
          text: [n6(at2[0]), n6(at2[1])],
          ...none,
          at: at2,
          ...still,
        });
        continue;
      }
      const crank = driven.get(j.id);
      if (crank) {
        const [cx, cy] = frames.posOf(crank.axle);
        const [dx, dy] = [at2[0] - cx, at2[1] - cy];
        const L = Math.hypot(dx, dy);
        const om = 2 * Math.PI * crank.bar.props.rps;
        quick.push(Math.abs(om));
        const a2 = row(
          "\\theta",
          name,
          sum([n6(Math.atan2(dy, dx)), by(om, passed)])
        );
        const [X, Y] = [
          `${n6(L)}\\cos\\left(${a2}\\right)`,
          `${n6(L)}\\sin\\left(${a2}\\right)`,
        ];
        spots.set(j.id, {
          text: [`${n6(cx)}+${X}`, `${n6(cy)}+${Y}`],
          speed: [
            `-${n6(om)}\\cdot ${Y}`.replace("--", ""),
            `${n6(om)}\\cdot ${X}`,
          ],
          // prettier-ignore
          gain: [`-${n6(om * om)}\\cdot ${X}`, `-${n6(om * om)}\\cdot ${Y}`],
          at: at2,
          v: [-om * dy, om * dx],
          a: [-om * om * dx, -om * om * dy],
          by: [],
        });
        continue;
      }
      const add3 = (letter, q0, w0) => {
        const below = `${letter}${name}`;
        const f3 = {
          q: fresh(letter, name),
          w: fresh("v", below),
          z: fresh("a", below),
          at: q0,
          speed: w0,
          gain: 0,
        };
        return free.push(f3) - 1;
      };
      if (j.hold === "free") {
        const [i2, k] = [add3("x", at2[0], v[0]), add3("y", at2[1], v[1])];
        spots.set(j.id, {
          text: [free[i2].q, free[k].q],
          speed: [free[i2].w, free[k].w],
          gain: [free[i2].z, free[k].z],
          ...{ at: at2, v, a: [0, 0] },
          by: [
            [i2, 1, 0],
            [k, 0, 1],
          ],
        });
        continue;
      }
      const tilt = (j.props.ang * Math.PI) / 180;
      const [c, s] = [Math.cos(tilt), Math.sin(tilt)].map(
        (x) => +x.toFixed(12)
      );
      const i = add3("s", 0, c * v[0] + s * v[1]);
      const f2 = free[i];
      spots.set(j.id, {
        text: [sum([n6(at2[0]), by(c, f2.q)]), sum([n6(at2[1]), by(s, f2.q)])],
        speed: [sum([by(c, f2.w)]), sum([by(s, f2.w)])],
        gain: [sum([by(c, f2.z)]), sum([by(s, f2.z)])],
        ...{ at: at2, v, a: [0, 0], by: [[i, c, s]] },
      });
    }
    const n = free.length;
    const M2 = Array.from({ length: n }, () => new Array(n).fill(0));
    const steady = new Array(n).fill(0);
    const moving = [];
    const weigh = (a2, b, m3) => {
      for (const [i, x, y] of a2.by) {
        for (const [k, u, v] of b.by) M2[i][k] += m3 * (x * u + y * v);
        if (!b.by.length && (b.a[0] || b.a[1]))
          [x, y].forEach((e, c) => {
            if (!e) return;
            const k = free.map((_, r) => (r === i ? -m3 * e : 0));
            moving.push({ k, text: b.gain[c], now: b.a[c] });
          });
      }
    };
    const load = (p, X, Y) => {
      for (const [i, x, y] of p.by) steady[i] += x * X + y * Y;
    };
    const push = (p, c, sign, text, now2) => {
      const k = new Array(n).fill(0);
      for (const [i, ...e] of p.by) k[i] += sign * e[c];
      if (k.some(Boolean)) moving.push({ k, text, now: now2 });
    };
    for (const j of joints) {
      const p = spots.get(j.id);
      const stuffed = bars.some(
        (c) => isStuffed(c) && (c.a === j.id || c.b === j.id)
      );
      const m3 = j.props.m || (stuffed ? 0 : 5e-3);
      weigh(p, p, m3);
      load(p, 0, -m3 * g);
    }
    const ties = [];
    const apart = (a2, b, below) => {
      const d2 = [0, 1].map((c) =>
        row("XY"[c], below, minus2(b.text[c], a2.text[c]))
      );
      return { d: d2, dn: [0, 1].map((c) => b.at[c] - a2.at[c]) };
    };
    const rigid = { more: "", moren: 0, rate: "", raten: 0 };
    const shafts = /* @__PURE__ */ new Map();
    for (const c of bars) {
      const [a2, b] = [spots.get(c.a), spots.get(c.b)];
      const below = names.get(c.a) + names.get(c.b);
      const m3 = frames.massOf(c);
      if (m3) {
        for (const p of [a2, b]) {
          weigh(p, p, m3 / 3);
          load(p, 0, (-m3 * g) / 2);
        }
        weigh(a2, b, m3 / 6);
        weigh(b, a2, m3 / 6);
      }
      if (!a2.by.length && !b.by.length) continue;
      const { d: d2, dn } = apart(a2, b, below);
      const L = Math.hypot(dn[0], dn[1]);
      if (c.type === "coil") {
        const { k, c: loss, L: rest2 } = c.props;
        const D2 = row("D", below, `\\sqrt{${d2[0]}^{2}+${d2[1]}^{2}}`);
        const dv = [0, 1].map((i) => minus2(b.speed[i], a2.speed[i]));
        const rate = `\\frac{${n6(loss)}}{${D2}}\\left(${d2[0]}\\left(${dv[0]}\\right)+${d2[1]}\\left(${dv[1]}\\right)\\right)`;
        const K2 = row(
          "K",
          below,
          `\\frac{${n6(k)}\\left(${D2}-${n6(rest2)}\\right)${loss ? `+${rate}` : ""}}{${D2}}`
        );
        const run =
          (dn[0] * (b.v[0] - a2.v[0]) + dn[1] * (b.v[1] - a2.v[1])) / L;
        const Kn = (k * (L - rest2) + loss * run) / L;
        for (const i of [0, 1]) {
          push(a2, i, 1, `${K2}${d2[i]}`, Kn * dn[i]);
          push(b, i, -1, `${K2}${d2[i]}`, Kn * dn[i]);
        }
        const light = Math.min(
          ...[a2, b].flatMap((p) => p.by.map(([i]) => M2[i][i] || 5e-3))
        );
        quick.push(Math.sqrt(k / light), loss / light);
        continue;
      }
      const half2 = (L * L) / 2;
      if (c.type === "ram") {
        const { A: A2, f: f2, ph } = c.props;
        const amp = A2 / 100;
        const w = 2 * Math.PI * f2;
        const own = frames.bodyOf(c.id).t;
        const p0 = (ph * Math.PI) / 180 + w * own;
        const mid = L / (1 + amp * Math.sin(p0));
        const angle2 = `\\left(${n6(p0)}+${n6(w)}${passed}\\right)`;
        const l = row(
          "L",
          below,
          `${n6(mid)}\\left(1+${n6(amp)}\\sin${angle2}\\right)`
        );
        const l1 = row("L", `${below}d`, `${n6(mid * amp * w)}\\cos${angle2}`);
        const [r1, r2] = [
          mid * amp * w * Math.cos(p0),
          -mid * amp * w * w * Math.sin(p0),
        ];
        quick.push(w);
        ties.push({
          ...{ a: a2, b, d: d2, dn, L: `\\frac{${l}^{2}}{2}`, Ln: half2 },
          more: `${l1}^{2}-${n6(w * w)}${l}\\left(${l}-${n6(mid)}\\right)`,
          moren: r1 * r1 + L * r2,
          rate: `${l}${l1}`,
          raten: L * r1,
        });
        continue;
      }
      ties.push({
        ...{ a: a2, b, d: d2, dn, L: n6(half2), Ln: half2 },
        ...rigid,
      });
      const motor = motors.find((q) => q.bar === c.id);
      if (!motor) continue;
      const s = soleAxle(c, joints) === 0 ? 1 : -1;
      const end = s > 0 ? b : a2;
      weigh(end, end, motor.J / (L * L));
      const T = fresh("T", motor.name);
      const L2 = L * L;
      const turn = (of) =>
        row(
          of === "speed" ? "\\omega" : "\\alpha",
          `${motor.name}b`,
          `\\frac{${n6(motor.ratio)}\\left(${d2[0]}\\left(${b[of][1]}-\\left(${a2[of][1]}\\right)\\right)-${d2[1]}\\left(${b[of][0]}-\\left(${a2[of][0]}\\right)\\right)\\right)}{${n6(L2)}}`
        );
      const [speed, gain] = [turn("speed"), turn("gain")];
      const om = (dn[0] * (b.v[1] - a2.v[1]) - dn[1] * (b.v[0] - a2.v[0])) / L2;
      const { K, ratio } = motor;
      const current = frames.torqueAt(c.id) / (ratio * K || 1);
      const Tn = ratio * K * current - motor.b * om;
      const drag = motor.b
        ? `-\\frac{${n6(motor.b)}}{${n6(ratio)}}${speed}`
        : "";
      shafts.set(motor.id, {
        speed,
        gain,
        torque: (I2) => `${T}=${n6(ratio * K)}${I2}${drag}`,
      });
      push(end, 0, -s, `\\frac{${T}${d2[1]}}{${n6(L2)}}`, (Tn * dn[1]) / L2);
      push(end, 1, s, `\\frac{${T}${d2[0]}}{${n6(L2)}}`, (Tn * dn[0]) / L2);
    }
    for (const j of joints) {
      if (!j.stiff || j.hold === "pin") continue;
      const ends = bars
        .filter((c) => isStuffed(c) && (c.a === j.id || c.b === j.id))
        .map((c) => (c.a === j.id ? c.b : c.a));
      for (const o of ends.slice(1)) {
        const [a2, b] = [spots.get(ends[0]), spots.get(o)];
        if (!a2.by.length && !b.by.length) continue;
        const { d: d2, dn } = apart(
          a2,
          b,
          `${names.get(ends[0])}${names.get(o)}k`
        );
        const half2 = (dn[0] ** 2 + dn[1] ** 2) / 2;
        ties.push({
          ...{ a: a2, b, d: d2, dn, L: n6(half2), Ln: half2 },
          ...rigid,
        });
      }
    }
    const leverOf = ({ a: a2, b }) => {
      const J = [new Array(n).fill(0), new Array(n).fill(0)];
      for (const [p, s] of [
        [a2, -1],
        [b, 1],
      ])
        for (const [i, x, y] of p.by) {
          J[0][i] += s * x;
          J[1][i] += s * y;
        }
      return J;
    };
    const kept = independent(
      ties.map((q) => {
        const [X, Y] = leverOf(q);
        return Float64Array.from(
          X,
          (x, i) => (x * q.dn[0] + Y[i] * q.dn[1]) / Math.sqrt(2 * q.Ln)
        );
      })
    ).map((i) => ties[i]);
    const m2 = kept.length;
    if (m2 > 16) return null;
    const invert = (right2) =>
      solve(
        M2.map((r) => [...r]),
        [...right2]
      );
    const levers = kept.map(leverOf);
    const gives = levers.map((J) => J.map(invert));
    const rest = invert(steady);
    const pushes = moving.map((p) => ({ ...p, w: invert(p.k) }));
    if (
      !rest ||
      pushes.some((p) => !p.w) ||
      gives.some((p) => p.some((q) => !q))
    )
      return null;
    const loose = free.map((f2, i) =>
      row(
        "U",
        f2.z.replace(/^a_\{(.*)\}$/, "$1"),
        sum([
          Math.abs(rest[i]) > 1e-13 ? n6(rest[i]) : "",
          ...pushes.map((p) => by(p.w[i], p.text)),
        ])
      )
    );
    const loosen = free.map(
      (_, i) => rest[i] + pushes.reduce((s, p) => s + p.w[i] * p.now, 0)
    );
    const dotted = (k, l) =>
      [0, 1].map((x) =>
        [0, 1].map((y) =>
          levers[k][x].reduce((s, e, i) => s + e * gives[l][y][i], 0)
        )
      );
    const S = [];
    const Sn = [];
    kept.forEach((p, k) => {
      S.push([]);
      Sn.push([]);
      kept.forEach((q, l) => {
        const C = dotted(k, l);
        const size = Math.max(...C.flat().map(Math.abs));
        Sn[k][l] = C.reduce(
          (s, r, x) => s + r.reduce((u, c, y) => u + c * p.dn[x] * q.dn[y], 0),
          0
        );
        if (l < k || size < 1e-13) {
          S[k][l] = null;
          return;
        }
        const same =
          Math.abs(C[0][0] - C[1][1]) < 1e-12 * size &&
          Math.abs(C[0][1]) + Math.abs(C[1][0]) < 1e-12 * size;
        const [X, Y] = p.d;
        const [U, V] = q.d;
        const text = same
          ? by(C[0][0], `${X}${U}+${Y}${V}`)
          : sum([
              by(C[0][0], `${X}${U}`, size),
              by(C[0][1], `${X}${V}`, size),
              by(C[1][0], `${Y}${U}`, size),
              by(C[1][1], `${Y}${V}`, size),
            ]);
        S[k][l] = row("A", `s${k + 1}k${l + 1}`, text);
      });
    });
    const right = kept.map((p, k) => {
      const dv = [0, 1].map((c) =>
        row("VW"[c], `s${k + 1}`, minus2(p.b.speed[c], p.a.speed[c]))
      );
      const dvn = [0, 1].map((c) => p.b.v[c] - p.a.v[c]);
      const gain = [0, 1].map((c) =>
        sum([
          ...levers[k][c].map((e, i) => by(e, loose[i])),
          ...[[p.a, -1], [p.b, 1]].map(([o, s]) => o.by.length ? "" : by(s, o.gain[c])),
          // prettier-ignore
        ])
      );
      const gainn = [0, 1].map(
        (c) =>
          levers[k][c].reduce((s, e, i) => s + e * loosen[i], 0) +
          (p.b.by.length ? 0 : p.b.a[c]) -
          (p.a.by.length ? 0 : p.a.a[c])
      );
      const [X, Y] = p.d;
      const [x, y] = p.dn;
      const off2 = `${2 * BACK}\\left(${X}${dv[0]}+${Y}${dv[1]}${p.rate && `-${p.rate}`}\\right)+${BACK ** 2}\\left(\\frac{${X}^{2}+${Y}^{2}}{2}-${p.L}\\right)`;
      const text = row(
        "B",
        `s${k + 1}`,
        `-\\left(${X}\\left(${gain[0]}\\right)+${Y}\\left(${gain[1]}\\right)+${dv[0]}^{2}+${dv[1]}^{2}${p.more && `-\\left(${p.more}\\right)`}+${off2}\\right)`
      );
      const run = x * dvn[0] + y * dvn[1] - p.raten;
      return {
        text,
        now: -(x * gainn[0] + y * gainn[1] + dvn[0] ** 2 + dvn[1] ** 2 - p.moren + 2 * BACK * run),
        // prettier-ignore
      };
    });
    const f = right.map((r) => r.text);
    for (let k = 0; k < m2; k++)
      for (let i = k + 1; i < m2; i++) {
        const top = S[k][i];
        if (!top) continue;
        const l = row("C", `s${i + 1}k${k + 1}`, `\\frac{${top}}{${S[k][k]}}`);
        for (let j = i; j < m2; j++)
          if (S[k][j])
            S[i][j] = row(
              "A",
              `s${i + 1}k${j + 1}`,
              `${S[i][j] ?? ""}-${l}${S[k][j]}`
            );
        f[i] = row("B", `s${i + 1}`, `${f[i]}-${l}${f[k]}`);
        if (work.length > 400) return null;
      }
    const force = new Array(m2);
    for (let k = m2 - 1; k >= 0; k--) {
      const later = force.map((s, j) =>
        j > k && S[k][j] ? `-${S[k][j]}${s}` : ""
      );
      force[k] = row(
        "G",
        `s${k + 1}`,
        `\\frac{${f[k]}${later.join("")}}{${S[k][k]}}`
      );
    }
    const forces = m2
      ? solve(
          Sn.map((r) => [...r]),
          right.map((r) => r.now)
        )
      : [];
    if (!forces) return null;
    free.forEach((o, i) => {
      const size = Math.max(...gives.flat().map((w) => Math.abs(w[i])), 1e-300);
      work.push(
        `${o.z}=${sum([
          loose[i],
          ...kept.map((p, k) => {
            const inner = sum(
              [0, 1].map((c) => by(gives[k][c][i], p.d[c], size))
            );
            return inner === "0" ? "" : `${force[k]}\\left(${inner}\\right)`;
          }),
        ])}`
      );
      o.gain =
        loosen[i] +
        kept.reduce(
          (s, p, k) =>
            s +
            forces[k] * (gives[k][0][i] * p.dn[0] + gives[k][1][i] * p.dn[1]),
          0
        );
    });
    const point = /* @__PURE__ */ new Map();
    for (const j of joints) {
      const s = fresh("P", names.get(j.id));
      const [x, y] = spots.get(j.id).text;
      draw.push(`${s}=\\left(${x},${y}\\right)`);
      point.set(j.id, s);
    }
    for (const c of bars)
      draw.push(
        `\\operatorname{polygon}\\left(${point.get(c.a)},${point.get(c.b)}\\right)`
      );
    return { free, work, draw, shafts, beat: 0.1 / Math.max(1, ...quick) };
  }

  // src/mechanics/circuit-rows.ts
  var CURVED = {
    lamp: "a lamp: its filament's resistance goes with its heat",
    diode: "a diode",
    led: "an LED",
    npn: "a transistor",
    nmos: "a transistor",
    relay: "a relay",
  };
  function beyondLinear(board) {
    return [...new Set(board.parts.flatMap(({ c }) => CURVED[c.type] ?? []))];
  }
  var times = (A2, B) =>
    A2.map((row) => {
      const out = row.map(() => 0);
      row.forEach((x, k) => {
        if (x) B[k].forEach((y, j) => (out[j] += x * y));
      });
      return out;
    });
  function circuitStep(board, span) {
    const states = [];
    const at2 = /* @__PURE__ */ new Map();
    const add3 = (key, state) => {
      if (!at2.has(key)) at2.set(key, states.push(state) - 1);
    };
    const parts = board.parts.filter((e) => e.n.length === 2);
    for (const e of parts) {
      const { id, type } = e.c;
      if (type === "capacitor") add3(id, { of: "volts", id, now: e.y });
      if (type === "inductor" || e.isMotor)
        add3(id, { of: "amps", id, now: e.y });
      if (e.isMotor && !e.shaft) add3(`${id}w`, { of: "speed", id, now: e.om });
    }
    const held = states.length;
    for (const e of parts) {
      const { id, type, props } = e.c;
      if (type === "battery") add3("one", { of: "one" });
      if (type === "ac") {
        add3(`sin${props.f}`, { of: "sin", f: props.f });
        add3(`cos${props.f}`, { of: "cos", f: props.f });
      }
      if (e.isMotor && e.shaft) {
        add3(`${id}w`, { of: "shaft", id });
        add3(`${id}a`, { of: "gain", id });
      }
    }
    const size = states.length;
    const euler = (h2) => {
      const nets = board.V.length;
      const G = Array.from({ length: nets }, () => new Array(nets).fill(0));
      const branches = parts.map((e) => branchOf(e, h2));
      parts.forEach(({ n: [a2, b] }, k) => {
        const [g] = branches[k];
        G[a2][a2] += g;
        G[b][b] += g;
        G[a2][b] -= g;
        G[b][a2] -= g;
      });
      for (let i = 0; i < nets; i++) {
        if (!board.isZero(i)) {
          G[i][i] += 1e-15;
          continue;
        }
        G[i].fill(0);
        for (const row of G) row[i] = 0;
        G[i][i] = 1;
      }
      const columns = [];
      for (let j = 0; j < size; j++) {
        const right = new Array(nets).fill(0);
        parts.forEach(({ n: [a2, b] }, k) => {
          const s = branches[k][1].get(j) ?? 0;
          right[a2] -= s;
          right[b] += s;
        });
        for (let i = 0; i < nets; i++) if (board.isZero(i)) right[i] = 0;
        const V = solve(
          G.map((r) => [...r]),
          right
        );
        if (!V) return null;
        const column = new Array(size).fill(0);
        parts.forEach((e, k) => {
          const [a2, b] = e.n;
          const { id, type } = e.c;
          const own = at2.get(id);
          if (own === void 0) return;
          const [g, by] = branches[k];
          const v = V[a2] - V[b];
          const i = g * v + (by.get(j) ?? 0);
          column[own] = type === "capacitor" ? v : i;
          if (!e.isMotor || e.shaft) return;
          const [J, w] = [rotorInertia(e.c), at2.get(`${id}w`)];
          const before = j === w ? 1 : 0;
          column[w] =
            (J * before + h2 * e.c.props.K * i) / (J + h2 * e.c.props.b);
        });
        columns.push(column);
      }
      const out = Array.from({ length: size }, (_, i) =>
        Array.from({ length: size }, (_2, j) => columns[j][i])
      );
      states.forEach((s, i) => {
        if (s.of === "one" || s.of === "gain") out[i][i] = 1;
        if (s.of === "shaft") {
          out[i][i] = 1;
          out[i][at2.get(`${s.id}a`)] = h2;
        }
        if (s.of !== "sin" && s.of !== "cos") return;
        const turn = 2 * Math.PI * s.f * h2;
        out[i][i] = Math.cos(turn);
        const other = at2.get(`${s.of === "sin" ? "cos" : "sin"}${s.f}`);
        out[i][other] = s.of === "sin" ? Math.sin(turn) : -Math.sin(turn);
      });
      return out;
    };
    function branchOf(e, h2) {
      const { id, type, props } = e.c;
      const by = /* @__PURE__ */ new Map();
      const own = at2.get(id);
      switch (type) {
        case "battery":
          by.set(at2.get("one"), -props.eps / props.r);
          return [1 / props.r, by];
        case "ac": {
          const turn = 2 * Math.PI * props.f * h2;
          const top = -props.eps / props.r;
          by.set(at2.get(`sin${props.f}`), top * Math.cos(turn));
          by.set(at2.get(`cos${props.f}`), top * Math.sin(turn));
          return [1 / props.r, by];
        }
        case "capacitor":
          by.set(own, -props.C / h2);
          return [props.C / h2, by];
        case "inductor":
        case "motor": {
          const { K, L, b } = props;
          const R = props.R ?? props.r;
          if (!e.isMotor || e.shaft) {
            const u2 = 1 + (h2 * R) / L;
            by.set(own, 1 / u2);
            if (e.isMotor) {
              by.set(at2.get(`${id}w`), (-h2 * K) / L / u2);
              by.set(at2.get(`${id}a`), (-h2 * h2 * K) / L / u2);
            }
            return [h2 / L / u2, by];
          }
          const J = rotorInertia(e.c);
          const s = h2 / (J + h2 * b);
          const u = 1 + (h2 * (R + K * K * s)) / L;
          by.set(own, 1 / u);
          by.set(at2.get(`${id}w`), (-h2 * K * J) / (J + h2 * b) / L / u);
          return [h2 / L / u, by];
        }
        default:
          return [board.conductance(e), by];
      }
    }
    const DOUBLINGS = 14;
    const h = span / 2 ** DOUBLINGS;
    const [one, half2] = [euler(h), euler(h / 2)];
    if (!one || !half2) return null;
    let all = times(half2, half2).map((r, i) =>
      r.map((x, j) => 2 * x - one[i][j])
    );
    for (let k = 0; k < DOUBLINGS; k++) all = times(all, all);
    if (!all.every((r) => r.every(Number.isFinite))) return null;
    return { states, next: all.slice(0, held) };
  }

  // src/mechanics/desmos-rows.ts
  function beyondDesmos(S) {
    const out = [];
    if (S.opaque.some((o) => o.rope && o.rope.k === void 0))
      out.push("a rope that can go slack: its length runs round wheels");
    if (S.winches.length) out.push("a rope that has come off its pulley");
    if (
      blocksOf(S).some(
        (at2) => S.dry.filter((s) => at2.includes(s.i)).length > 1
      )
    )
      out.push(
        "dry friction at two places of one machine: which of them holds has to be found by trial"
      );
    if (S.magnetic.length)
      out.push("iron or loose magnets that are magnetised as they move");
    return out;
  }
  function blocksOf({ M: M2 }) {
    const seen = /* @__PURE__ */ new Set();
    const out = [];
    M2.forEach((_, i) => {
      if (seen.has(i)) return;
      const at2 = [i];
      seen.add(i);
      for (const a2 of at2)
        M2.forEach((_2, j) => {
          if (seen.has(j) || (M2[a2][j].isZero() && M2[j][a2].isZero())) return;
          seen.add(j);
          at2.push(j);
        });
      out.push(at2);
    });
    return out;
  }
  var number = (v) => {
    const s = String(v);
    const k = s.indexOf("e");
    return k < 0 ? s : `${s.slice(0, k)}\\cdot10^{${+s.slice(k + 1)}}`;
  };
  function fastest2(P2, qs, ws) {
    const n = qs.length;
    const z = [new Float64Array(n), new Float64Array(n)];
    const y = [...qs, ...ws];
    let J = y.map(() => new Float64Array(2 * n));
    for (let j = 0; j < 2 * n; j++) {
      const h = 1e-5 * Math.max(1, Math.abs(y[j]));
      for (const k of [0, 1]) {
        const x = Float64Array.from(y);
        x[j] += k ? h : -h;
        P2.accel(x.subarray(0, n), x.subarray(n), z[k]);
      }
      for (let i = 0; i < n; i++) {
        J[i][j] = j === n + i ? 1 : 0;
        J[n + i][j] = (z[1][i] - z[0][i]) / (2 * h);
      }
    }
    let log = 0;
    const K = 7;
    for (let k = 0; k <= K; k++) {
      const size = Math.max(...J.map((r) => Math.hypot(...r)));
      if (!(size > 0)) return 0;
      log += Math.log(size) / 2 ** k;
      if (k === K) break;
      J = J.map((r) => r.map((x) => x / size));
      J = J.map((r) => {
        const o = new Float64Array(2 * n);
        r.forEach((x, m2) => {
          if (x) for (let j = 0; j < 2 * n; j++) o[j] += x * J[m2][j];
        });
        return o;
      });
    }
    return Math.exp(log);
  }
  var byGear = (s) =>
    s.share === void 0 ? "" : `\\left(${number(s.share)}\\right)\\cdot `;
  var valueOf = (e, at2) =>
    e.terms.reduce((sum, t) => {
      let x = t.c[0] / t.c[1];
      for (const k in t.m) x *= at2.get(k) ** t.m[k];
      if (t.k !== "1") {
        let a2 = 0;
        for (const k in t.f) a2 += t.f[k] * at2.get(k);
        x *= t.k === "c" ? Math.cos(a2) : Math.sin(a2);
      }
      return sum + x;
    }, 0);
  var plain1 = (x) => {
    const e = 10 ** Math.floor(Math.log10(x));
    return +(Math.floor(x / e) * e).toPrecision(1);
  };
  function desmosRows({
    sys: S,
    program: run,
    q: qs,
    w: ws,
    parts,
    taken: others = [],
    circuit,
    frame,
  }) {
    const n = S.coords.length;
    const taken = new Set(others);
    const names = /* @__PURE__ */ new Map();
    const fresh = (letter, below = "") => {
      let s = below ? `${letter}_{${below}}` : letter;
      for (let k = 2; taken.has(s); k++) s = `${letter}_{${below}n${k}}`;
      taken.add(s);
      return s;
    };
    const GREEK = {
      varepsilon: "epsilon",
      varphi: "phi",
    };
    const parse = (key) => {
      const m2 = /^(\\?[a-zA-Z]+)(?:_\{(.*)\})?$/.exec(key);
      const head = m2[1].replace("\\", "");
      const word = GREEK[head] ?? head;
      return [
        word === "ell" ? "l" : word.length > 1 ? `\\${word}` : word,
        (m2[2] ?? "").replace(/[^a-zA-Z0-9]/g, ""),
      ];
    };
    for (const p of S.params) names.set(p.key, fresh(...parse(p.key)));
    for (const c of [...S.coords, ...S.geared])
      names.set(c.q, fresh(...parse(c.q)));
    S.coords.forEach((c) => {
      const [a2, b] = parse(c.q);
      const below = `${a2.replace("\\", "")}${b}`;
      names.set(c.w, fresh("v", below));
      names.set(c.z, fresh("a", below));
    });
    const keys = [...names.keys()]
      .sort((a2, b) => b.length - a2.length)
      .map((s) => s.replace(/[\\{}^$.*+?()[\]|]/g, "\\$&"));
    const any = new RegExp(`(${keys.join("|")})|\\\\[a-zA-Z]+|.`, "g");
    const bare = new RegExp(`(\\\\(?:sin|cos)) (${keys.join("|")})`, "g");
    const seen = /* @__PURE__ */ new Set();
    const named = (text) =>
      text.replace(bare, "$1\\left($2\\right)").replace(any, (s, key) => {
        if (!key) return s;
        seen.add(key);
        return names.get(key);
      });
    const say = (e) => named(latex(e, S.printer));
    const work = [];
    const row = (letter, below, text) => {
      const s = fresh(letter, below);
      work.push(`${s}=${text}`);
      return s;
    };
    for (const g of S.geared) work.push(`${names.get(g.q)}=${say(g.law)}`);
    const A2 = S.M.map((r, i) =>
      r.map((e, j) =>
        j < i || e.isZero() ? null : row("A", `${i + 1}k${j + 1}`, say(e))
      )
    );
    const more = acting(S, row, say, named);
    const f = S.rest.map((e, i) =>
      e.isZero() && !more[i].length
        ? null
        : row(
            "F",
            `${i + 1}`,
            `${e.isZero() ? "" : `-\\left(${say(e)}\\right)`}${more[i].join("")}`
          )
    );
    for (const i of S.locked) {
      for (let j = 0; j < n; j++) if (j > i) A2[i][j] = null;
      for (let j = 0; j < i; j++) A2[j][i] = null;
      A2[i][i] = "1";
      f[i] = null;
    }
    const L = A2.map(() => []);
    for (let k = 0; k < n; k++)
      for (let i = k + 1; i < n; i++) {
        if (!A2[k][i]) continue;
        const l = row(
          "C",
          `${i + 1}k${k + 1}`,
          `\\frac{${A2[k][i]}}{${A2[k][k]}}`
        );
        L[i][k] = l;
        for (let j = i; j < n; j++)
          if (A2[k][j])
            A2[i][j] = row(
              "A",
              `${i + 1}k${j + 1}`,
              `${A2[i][j] ?? ""}-${l}${A2[k][j]}`
            );
        if (f[k]) f[i] = row("F", `${i + 1}`, `${f[i] ?? ""}-${l}${f[k]}`);
        if (work.length > 400) return null;
      }
    const z = S.coords.map((c) => names.get(c.z));
    for (let k = n - 1; k >= 0; k--) {
      const top = [
        f[k] ?? "",
        ...z.flatMap((s, j) => (j > k && A2[k][j] ? [`-${A2[k][j]}${s}`] : [])),
      ].join("");
      work.push(`${z[k]}=\\frac{${top || "0"}}{${A2[k][k]}}`);
    }
    const t = fresh("t", "ime");
    const h = fresh("h", "step");
    const prev = S.coords.map((c) => {
      const [a2, b] = parse(c.q);
      return fresh("b", `${a2.replace("\\", "")}${b}`);
    });
    const kick = S.coords.map(() => "");
    const smooth = S.dry.length ? program({ ...S, dry: [] }) : run;
    const before = new Float64Array(n);
    const clock = run.clock.t;
    if (smooth !== run) smooth.setTime(clock);
    smooth.accel(Float64Array.from(qs), Float64Array.from(ws), before);
    const known2 = new Map([
      ...S.params.map((p) => [p.key, p.value]),
      ...S.coords.flatMap((c, i) => [
        [c.q, qs[i]],
        [c.w, ws[i]],
      ]),
    ]);
    for (const g of S.geared) known2.set(g.q, valueOf(g.law, known2));
    const worth2 = (x) => valueOf(x, known2);
    const push = (s) => {
      const M2 = new Float64Array(n * n);
      const r = new Float64Array(n);
      const a2 = S.coords.map(() => 0);
      smooth.dyn(Float64Array.from(qs), Float64Array.from(ws), M2, r);
      a2[s.i] = s.reach;
      for (const j of s.minus) a2[j] -= s.reach * (s.share ?? 1);
      for (const i of S.locked)
        for (let j = 0; j < n; j++) M2[i * n + j] = M2[j * n + i] = +(i === j);
      return solve(
        Array.from({ length: n }, (_, i) =>
          Array.from(M2.subarray(i * n, i * n + n))
        ),
        a2.map((x, i) => (S.locked.includes(i) ? 0 : x))
      );
    };
    const lag = [];
    const turns = S.M.some((r) =>
      r.some((x) =>
        x.terms.some((t2) =>
          [t2.m, t2.f].some((o) =>
            [...S.coords, ...S.geared].some((c) => c.q in o)
          )
        )
      )
    );
    for (const s of S.dry) {
      const no = `${s.i + 1}`;
      const along = (of) =>
        `\\left(${of(s.i)}${s.minus.map((j) => `-${byGear(s)}${of(j)}`).join("")}\\right)${s.reach === 1 ? "" : `\\cdot ${number(s.reach)}`}`;
      const e = S.coords.map((_, i) =>
        i === s.i
          ? row("E", `${no}k${i + 1}`, number(s.reach))
          : s.minus.includes(i)
            ? row("E", `${no}k${i + 1}`, `-${byGear(s)}${number(s.reach)}`)
            : null
      );
      for (let k = 0; k < n; k++)
        for (let i = k + 1; i < n; i++)
          if (L[i][k] && e[k])
            e[i] = row(
              "E",
              `${no}k${i + 1}`,
              `${e[i] ?? ""}-${L[i][k]}${e[k]}`
            );
      const here = [];
      for (let k = n - 1; k >= 0; k--) {
        const top = [
          e[k] ?? "",
          ...here.flatMap((x, j) =>
            x && A2[k][j] ? [`-${A2[k][j]}${x}`] : []
          ),
        ].join("");
        if (top)
          here[k] = row("U", `${no}k${k + 1}`, `\\frac{${top}}{${A2[k][k]}}`);
      }
      const middle = (letter, below, at2, now2) => {
        const old = fresh("b", `${letter}${below}`);
        lag.push([old, at2, now2]);
        return row(letter, below, `\\frac{3${at2}-${old}}{2}`);
      };
      const pushed = push(s) ?? S.coords.map(() => 0);
      const u = turns
        ? here.map((x, k) => x && middle("U", `${no}k${k + 1}`, x, pushed[k]))
        : here;
      const own = row(
        "G",
        no,
        along((i) => names.get(S.coords[i].w))
      );
      const gives = row(
        "U",
        no,
        along((i) => u[i] ?? "0")
      );
      const W = row(
        "W",
        no,
        `\\frac{${h}}{2}\\left(3${along((i) => z[i])}-${along((i) => prev[i])}\\right)`
      );
      const way = row(
        "S",
        no,
        `\\left\\{${own}=0:\\operatorname{sign}\\left(${W}\\right),\\operatorname{sign}\\left(${own}\\right)\\right\\}`
      );
      const press = (x) =>
        s.load.row.flatMap((r, j) =>
          r.isZero() || !x[j] ? [] : [`\\left(${say(r)}\\right)${x[j]}`]
        );
      let N;
      let share = null;
      if (!s.load) N = number(s.torque);
      else {
        const [rest, ...r] = [s.load.rest, ...s.load.row].map((x) => worth2(x));
        const near2 = r.reduce((a2, x, j) => a2 + x * before[j], rest);
        const of = press(here);
        N = middle(
          "N",
          no,
          row(
            "N",
            no,
            [
              ...(s.load.rest.isZero() ? [] : [say(s.load.rest)]),
              ...press(z),
            ].join("+") || "0"
          ),
          near2
        );
        if (of.length)
          share = middle(
            "Q",
            no,
            row("Q", no, of.join("+")),
            r.reduce((a2, x, j) => a2 + x * pushed[j], 0)
          );
      }
      const most = (v) => {
        const mu =
          s.mus === s.muk
            ? number(s.muk)
            : row(
                "M",
                no,
                `${number(s.muk)}+\\frac{${number(+(s.mus - s.muk).toPrecision(12))}}{1+400${v}^{2}}`
              );
        const side = s.both ? `\\operatorname{sign}\\left(${N}\\right)` : "";
        const load = !s.load
          ? N
          : s.both
            ? `\\left|${N}\\right|`
            : `\\max\\left(0,${N}\\right)`;
        return row(
          "R",
          no,
          `\\frac{${h}${gives}\\cdot ${mu}\\cdot ${load}}{${share ? `1+${way}${side}\\cdot ${mu}\\cdot ${share}` : "1"}}`
        );
      };
      const after = (B) => {
        const V = row("V", no, `${own}+${W}-${way}${B}`);
        return row(
          "V",
          no,
          `\\left\\{\\operatorname{sign}\\left(${own}\\right)${V}>0:${V},\\frac{\\left|${V}\\right|}{\\left|${own}\\right|+\\left|${V}\\right|+10^{-30}}\\left(${W}-\\max\\left(-${B},\\min\\left(${B},${W}\\right)\\right)\\right)\\right\\}`
        );
      };
      let end = after(most(own));
      if (s.mus !== s.muk)
        end = after(most(row("V", no, `\\frac{${own}+${end}}{2}`)));
      const J = row("J", no, `\\frac{${own}+${W}-${end}}{${gives}}`);
      u.forEach((x, k) => (kick[k] += `-${J}${x}`));
    }
    const spot = (id) => {
      const p = S.pos.get(id);
      return p && `\\left(${say(p[0])},${say(p[1])}\\right)`;
    };
    const where = /* @__PURE__ */ new Map();
    const draw = [];
    const ring = (at2, r) =>
      `\\left(x-${at2}.x\\right)^{2}+\\left(y-${at2}.y\\right)^{2}=${number(r)}^{2}`;
    const mount2 = (p) => {
      const { ox = 0, oy = 0 } = p.props;
      const gear = S.geared.find((g) => g.part === p.parent);
      const turn = S.frameAngle.get(p.parent ?? "");
      const at2 = where.get(p.parent ?? "") ?? spot(p.parent ?? "");
      if (!turn || !at2 || !(ox || oy)) return void 0;
      if (!turn.length && !gear)
        return `${at2}+\\left(${number(ox)},${number(oy)}\\right)`;
      const a2 = gear
        ? named(gear.q)
        : turn.map((i) => named(S.coords[i].q)).join("+");
      return `${at2}+${number(ox)}\\left(\\cos\\left(${a2}\\right),\\sin\\left(${a2}\\right)\\right)+${number(oy)}\\left(-\\sin\\left(${a2}\\right),\\cos\\left(${a2}\\right)\\right)`;
    };
    for (const p of parts) {
      const s = spot(p.id);
      if (!s || p.type === "anchor" || p.props.fixed) continue;
      const name = fresh("P", `${S.number.get(p.id) ?? 0}`);
      where.set(p.id, name);
      draw.push(`${name}=${s}`);
      if (p.type === "pulley") {
        const { R } = p.props;
        draw.push(ring(name, R));
        for (const [slot, side] of [
          ["a", "-"],
          ["b", "+"],
        ]) {
          const block = fresh("P", `${S.number.get(p.id)}${slot}`);
          where.set(`${p.id}:${slot}`, block);
          draw.push(
            `${block}=${spot(`${p.id}:${slot}`)}`,
            `\\operatorname{polygon}\\left(${name}${side}\\left(${number(R)},0\\right),${block}\\right)`
          );
        }
        continue;
      }
      if (p.type === "gear") {
        const { r } = p.props;
        const turned = S.geared.find((g) => g.part === p.id);
        const psi = named(turned?.q ?? S.coords[S.frameAngle.get(p.id)[0]].q);
        draw.push(
          ring(name, r),
          `\\operatorname{polygon}\\left(${name},${name}+${number(r)}\\left(\\cos\\left(${psi}\\right),\\sin\\left(${psi}\\right)\\right)\\right)`
        );
        continue;
      }
      if (p.type === "gears") {
        const { r1, r2 } = p.props;
        const psi = named(S.coords[S.frameAngle.get(p.id)[0]].q);
        const spoke = (at2, r, angle2) =>
          `\\operatorname{polygon}\\left(${at2},${at2}+${number(r)}\\left(\\cos\\left(${angle2}\\right),\\sin\\left(${angle2}\\right)\\right)\\right)`;
        const first = fresh("P", `${S.number.get(p.id)}a`);
        draw.push(
          `${first}=${name}-\\left(${number(+(r1 + r2).toPrecision(12))},0\\right)`,
          ring(name, r2),
          ring(first, r1),
          spoke(name, r2, psi),
          spoke(first, r1, `-\\frac{${number(r2)}}{${number(r1)}}${psi}`)
        );
        continue;
      }
      const tilt = S.frameAngle.get(p.id) ?? [];
      if ((p.type === "cart" || p.type === "slider") && tilt.length) {
        const [a2, b] =
          p.type === "cart" ? [p.props.w / 2, p.props.h / 2] : halfSize(p);
        const th = tilt.map((i) => named(S.coords[i].q)).join("+");
        const corner = ([x, y]) =>
          `${name}+\\left(${number(x)}\\cos\\left(${th}\\right)-\\left(${number(y)}\\right)\\sin\\left(${th}\\right),${number(x)}\\sin\\left(${th}\\right)+\\left(${number(y)}\\right)\\cos\\left(${th}\\right)\\right)`;
        const at2 = [
          [-a2, -b],
          [a2, -b],
          [a2, b],
          [-a2, b],
        ].map((c) => corner(c.map((v) => +v.toPrecision(12))));
        draw.push(`\\operatorname{polygon}\\left(${at2.join(",")}\\right)`);
        continue;
      }
      const up = mount2(p) ?? where.get(p.parent ?? "") ?? spot(p.parent ?? "");
      if ((p.type === "rod" || p.type === "elastic") && up)
        draw.push(`\\operatorname{polygon}\\left(${up},${name}\\right)`);
    }
    for (const o of S.opaque)
      if (o.rope)
        draw.push(
          `\\operatorname{polygon}\\left(${o.rope.nodes.map((nd) => `\\left(${say(nd.x)},${say(nd.y)}\\right)`).join(",")}\\right)`
        );
    for (const o of S.opaque)
      for (const id of o.rope ? [] : [o.a, o.b])
        if (!where.has(id) && spot(id)) {
          const name = fresh("P", `${S.number.get(id) ?? 0}`);
          where.set(id, name);
          draw.push(`${name}=${spot(id)}`);
        }
    const now = S.coords.flatMap((c, i) => [
      `${names.get(c.q)}=${number(+qs[i].toPrecision(12))}`,
      `${names.get(c.w)}=${number(+ws[i].toPrecision(12))}`,
    ]);
    const started =
      S.drives.length || circuit
        ? +(circuit ? circuit.board.t : clock).toPrecision(12)
        : 0;
    const linked =
      frame && frameRows(frame, { fresh, number, t, now: started });
    if (linked === null) return null;
    function electric({ board, names: called, lines, rings }, span) {
      const made = circuitStep(board, span);
      if (!made || made.next.length > 40) return null;
      const rotors = new Map(S.rotors.map((r) => [r.id, r]));
      const rows = [];
      const LETTER = { volts: "V", amps: "I", speed: "\\omega" };
      const held = [];
      const driven = /* @__PURE__ */ new Map();
      const all = made.states.map((s) => {
        const below = "id" in s ? called.get(s.id).join("") : "";
        switch (s.of) {
          case "one":
            return "";
          case "sin":
          case "cos":
            return `\\${s.of}\\left(2\\pi\\cdot${number(s.f)}${t}\\right)`;
          case "shaft":
          case "gain": {
            const bar = linked?.shafts.get(s.id);
            if (bar) return s.of === "shaft" ? bar.speed : bar.gain;
            const { gains } = rotors.get(s.id);
            const sum = gains
              .map(([k, x]) => {
                const { w, z: z2 } = S.coords[k];
                return `${number(x)}${names.get(s.of === "shaft" ? w : z2)}`;
              })
              .join("+")
              .replace(/\+-/g, "-");
            return `\\left(${sum}\\right)`;
          }
          default: {
            const name = fresh(LETTER[s.of], below);
            held.push(name);
            rows.push(`${name}=${number(+s.now.toPrecision(12))}`);
            const r = s.of === "amps" && rotors.get(s.id);
            if (r) driven.set(r.current, name);
            const bar = s.of === "amps" && linked?.shafts.get(s.id);
            if (bar) rows.push(bar.torque(name));
            return name;
          }
        }
      });
      const steps = made.next.map((row2, i) => {
        const most = Math.max(...row2.map(Math.abs));
        const sum = row2
          .flatMap((x, j) =>
            Math.abs(x) > 1e-15 * most
              ? [`${number(+x.toPrecision(13))}${all[j]}`]
              : []
          )
          .join("+")
          .replace(/\+-/g, "-");
        return `${held[i]}\\to ${sum || "0"}`;
      });
      const list = (of, k) =>
        `\\left[${of.map((l) => number(+l[k].toFixed(4))).join(",")}\\right]`;
      const along = (k) =>
        `\\left(1-t\\right)\\cdot${list(lines, k)}+t\\cdot${list(lines, k + 2)}`;
      const round2 = (k, f2) =>
        `${list(rings, k)}+${list(rings, 2)}\\cdot\\${f2}\\left(2\\pi t\\right)`;
      if (lines.length) rows.push(`\\left(${along(0)},${along(1)}\\right)`);
      if (rings.length)
        rows.push(`\\left(${round2(0, "cos")},${round2(1, "sin")}\\right)`);
      return { rows, steps, driven };
    }
    const every = plain1(
      Math.min(
        n || linked?.free.length ? 2e-3 : 0.01,
        linked?.beat ?? 1,
        0.1 / Math.max(1, fastest2(smooth, qs, ws)),
        ...S.drives.map((d2) => 0.02 / d2.f),
        ...(circuit ? beats(circuit.board) : [])
      )
    );
    const wired = circuit && electric(circuit, every);
    if (wired === null) return null;
    const later =
      linked?.free.map(({ z: z2 }) => fresh("b", z2.slice(3, -1))) ?? [];
    const step = [
      ...(linked?.free.flatMap(({ q, w, z: z2 }, i) => [
        `${w}\\to ${w}+\\frac{${h}}{2}\\left(3${z2}-${later[i]}\\right)`,
        `${q}\\to ${q}+${h}${w}+\\frac{${h}^{2}}{6}\\left(4${z2}-${later[i]}\\right)`,
        `${later[i]}\\to ${z2}`,
      ]) ?? []),
      ...(wired?.steps ?? []),
      ...S.coords.flatMap((c, i) => {
        const [a2, b, d2] = [c.q, c.w, c.z].map((s) => names.get(s));
        return [
          `${b}\\to ${b}+\\frac{${h}}{2}\\left(3${d2}-${prev[i]}\\right)${kick[i]}`,
          `${a2}\\to ${a2}+${h}${b}+\\frac{${h}^{2}}{6}\\left(4${d2}-${prev[i]}\\right)${kick[i] && `+\\frac{${h}}{2}\\left(${kick[i]}\\right)`}`,
          `${prev[i]}\\to ${d2}`,
        ];
      }),
      ...lag.map(([old, at2]) => `${old}\\to ${at2}`),
      `${t}\\to ${t}+${h}`,
    ].join(",");
    const drive = new Map(S.drives.map((d2) => [d2.key, d2]));
    const values = S.params
      .filter((p) => seen.has(p.key))
      .map((p) => {
        const d2 = drive.get(p.key);
        const current = wired?.driven.get(p.key);
        if (current) return `${names.get(p.key)}=${current}`;
        return `${names.get(p.key)}=${d2 ? `${number(d2.amp)}\\cos\\left(2\\pi\\cdot${number(d2.f)}${t}\\right)` : number(p.value)}`;
      });
    return {
      h: every,
      list: [
        ...values,
        `${h}=${number(every)}`,
        `${t}=${number(started)}`,
        ...now,
        ...(linked?.free.flatMap(({ q, w, at: at2, speed }) => [
          `${q}=${number(+at2.toPrecision(12))}`,
          `${w}=${number(+speed.toPrecision(12))}`,
        ]) ?? []),
        ...(wired?.rows ?? []),
        ...prev.map((s, i) => `${s}=${number(+before[i].toPrecision(12))}`),
        ...(linked?.free.map(
          ({ gain }, i) => `${later[i]}=${number(+gain.toPrecision(12))}`
        ) ?? []),
        ...lag.map(
          ([old, , now2]) => `${old}=${number(+now2.toPrecision(12))}`
        ),
        ...work,
        ...(linked?.work ?? []),
        ...draw,
        ...(linked?.draw ?? []),
        `${fresh("S", "tep")}=${step}`,
      ],
      names,
    };
  }
  function beats(board) {
    const all = board.parts.map((e) => e.c);
    const least = (key) =>
      Math.min(...all.flatMap((c) => (key in c.props ? [c.props[key]] : [])));
    const swing = Math.sqrt(least("L") * least("C"));
    return [
      ...all.flatMap((c) => (c.type === "ac" ? [0.02 / c.props.f] : [])),
      ...(swing < Infinity ? [0.1 * swing] : []),
      // a motor and what it turns settle at K²/RJ
      ...board.parts.flatMap(({ c, shaft }) =>
        shaft && c.props.K ? [(0.1 * c.props.R * shaft.J) / c.props.K ** 2] : []
      ),
    ];
  }
  function acting(S, row, say, named) {
    const out = S.coords.map(() => []);
    const slope = (e, i) => {
      const [a2, b] = e.map((x) => (x ? d(x, S.coords[i].q) : null));
      const one = b && !b.isZero() ? say(b) : "";
      const two = a2 && !a2.isZero() ? `-\\left(${say(a2)}\\right)` : "";
      return one + two;
    };
    const push = (deps, [x, y], X, Y, k = "") => {
      for (const i of deps) {
        const parts = [
          [X, slope(x, i)],
          [Y, slope(y, i)],
        ].filter((p) => p[1]);
        if (parts.length)
          out[i].push(
            `-${k}\\left(${parts.map(([F2, d2]) => `${F2}\\left(${d2}\\right)`).join("+")}\\right)`
          );
      }
    };
    S.opaque.forEach((o, m2) => {
      const no = `${m2 + 1}`;
      if (o.rope) {
        if (o.rope.k === void 0) return;
        const [a3, b2] = o.rope.nodes;
        const apart2 = [
          [a3.x, b2.x],
          [a3.y, b2.y],
        ];
        const [X2, Y2] = apart2.map(([a4, b3], k2) =>
          row("XY"[k2], no, `${say(b3)}-\\left(${say(a4)}\\right)`)
        );
        const D3 = row("D", no, `\\sqrt{${X2}^{2}+${Y2}^{2}}`);
        const { k, c: c2, L0 } = o.rope;
        const rate = o.deps.flatMap((i) => {
          const both = [
            [X2, slope(apart2[0], i)],
            [Y2, slope(apart2[1], i)],
          ].filter((p) => p[1]);
          return both.length
            ? [
                `${named(S.coords[i].w)}\\left(${both.map(([F2, d2]) => `${F2}\\left(${d2}\\right)`).join("+")}\\right)`,
              ]
            : [];
        });
        const pull2 = row(
          "K",
          no,
          `\\frac{${number(k)}\\left(${D3}-${number(L0)}\\right)${c2 && rate.length ? `+\\frac{${number(c2)}}{${D3}}\\left(${rate.join("+")}\\right)` : ""}}{${D3}}`
        );
        push(o.deps, apart2, X2, Y2, pull2);
        return;
      }
      const A2 = S.pos.get(o.a);
      const B = S.pos.get(o.b);
      const apart = [0, 1].map((k) => [A2[k], B[k]]);
      const [X, Y] = apart.map(([a3, b2], k) =>
        row("XY"[k], no, `${say(b2)}-\\left(${say(a3)}\\right)`)
      );
      const D2 = row("D", no, `${X}^{2}+${Y}^{2}+0.05^{2}`);
      if (o.kind === "coulomb") {
        const both = o.latex
          .match(/q_\{\d+\}/g)
          .slice(0, 2)
          .join("");
        const K2 = row(
          "K",
          no,
          `8.9875517923\\cdot10^{9}\\frac{${named(both)}}{${D2}^{1.5}}`
        );
        push(o.deps, apart, X, Y, `\\left(-${K2}\\right)`);
        return;
      }
      const [ta, tb] = [o.angA, o.angB].map((l) =>
        l.length ? l.map((i) => named(S.coords[i].q)).join("+") : "0"
      );
      const [ax, ay, bx, by] = [
        ["\\cos", ta],
        ["\\sin", ta],
        ["\\cos", tb],
        ["\\sin", tb],
      ].map(([f, x], k) =>
        row("M", `${no}k${k + 1}`, `${f}\\left(${x}\\right)`)
      );
      const K = row(
        "K",
        no,
        `\\frac{10^{-7}\\cdot ${number(o.mu[0])}\\cdot ${o.mu[1] < 0 ? `\\left(${number(o.mu[1])}\\right)` : number(o.mu[1])}}{${D2}^{2.5}}`
      );
      const a2 = row("G", `${no}k1`, `${ax}${X}+${ay}${Y}`);
      const b = row("G", `${no}k2`, `${bx}${X}+${by}${Y}`);
      const c = row("G", `${no}k3`, `${ax}${bx}+${ay}${by}`);
      const s = row("G", `${no}k4`, `${ax}${by}-${ay}${bx}`);
      const U = row(
        "G",
        `${no}k5`,
        `\\frac{5\\left(${c}${D2}-3${a2}${b}\\right)}{${D2}}`
      );
      const [GX, GY] = [
        [X, ax, bx],
        [Y, ay, by],
      ].map(([d2, u, w], k) =>
        row(
          "H",
          `${no}k${k + 1}`,
          `${K}\\left(2${c}${d2}-3\\left(${u}${b}+${w}${a2}\\right)-${U}${d2}\\right)`
        )
      );
      push(o.deps, apart, GX, GY);
      for (const i of o.angA)
        out[i].push(
          `-${K}\\left(${s}${D2}-3${b}\\left(${ax}${Y}-${ay}${X}\\right)\\right)`
        );
      for (const i of o.angB)
        out[i].push(
          `+${K}\\left(${s}${D2}+3${a2}\\left(${bx}${Y}-${by}${X}\\right)\\right)`
        );
    });
    S.air.forEach((s, m2) => {
      const no = `air${m2 + 1}`;
      const at2 = [
        [null, s.dx],
        [null, s.dy],
      ];
      const [X, Y] = at2.map((e, k) =>
        row(
          "V",
          `${no}k${k + 1}`,
          (s.deps
            .map((i) => [slope(e, i), named(S.coords[i].w)])
            .filter((p) => p[0])
            .map(([d2, w]) => `\\left(${d2}\\right)${w}`)
            .join("+") || "0") +
            (!k && s.wind ? `-\\left(${number(s.wind)}\\right)` : "")
        )
      );
      const K = row(
        "K",
        no,
        `${number(s.lin)}+${number(s.quad)}\\sqrt{${X}^{2}+${Y}^{2}}`
      );
      push(s.deps, at2, X, Y, K);
    });
    return out;
  }

  // docs/mockups/mechanics-builder/atoms.ts
  var atoms_exports = {};
  __export(atoms_exports, {
    CELLS: () => CELLS,
    GLASSY: () => GLASSY,
    LIKE: () => LIKE,
    REMARK: () => REMARK,
    SMILES: () => SMILES,
    WEIGHT: () => WEIGHT,
    bondLength: () => bondLength,
    cellDensity: () => cellDensity,
    closest: () => closest2,
    fold: () => fold,
    inSpace: () => inSpace,
    molarMass: () => molarMass,
    read: () => read,
  });
  var cubic = (a2) => [
    [a2, 0, 0],
    [0, a2, 0],
    [0, 0, a2],
  ];
  var tetra = (a2, c) => [
    [a2, 0, 0],
    [0, a2, 0],
    [0, 0, c],
  ];
  var ortho = (a2, b, c) => [
    [a2, 0, 0],
    [0, b, 0],
    [0, 0, c],
  ];
  var hexa = (a2, c) => [
    [a2, 0, 0],
    [-a2 / 2, (a2 * Math.sqrt(3)) / 2, 0],
    [0, 0, c],
  ];
  var wrap = (x) => {
    const y = x - Math.floor(x + 1e-6);
    return Math.abs(y) < 1e-6 ? 0 : y;
  };
  function orbit(ops, centre, at2) {
    const out = [];
    for (const op of ops.split(";")) {
      const p = op.split(",").map((e) => {
        let s = 0;
        for (const [, sign, num4, v] of e.matchAll(
          /([+-]?)(\d+\/\d+)?([xyz])?/g
        )) {
          if (!num4 && !v) continue;
          const k = sign === "-" ? -1 : 1;
          if (num4) s += (k * +num4.split("/")[0]) / +num4.split("/")[1];
          else s += k * at2["xyz".indexOf(v)];
        }
        return s;
      });
      for (const c of centre) {
        const q = p.map((x, i) => wrap(x + c[i]));
        const near2 = (o) =>
          o.every((x, i) => {
            const d2 = Math.abs(x - q[i]);
            return Math.min(d2, 1 - d2) < 1e-3;
          });
        if (!out.some(near2)) out.push(q);
      }
    }
    return out;
  }
  var P = [[0, 0, 0]];
  var I = [
    [0, 0, 0],
    [0.5, 0.5, 0.5],
  ];
  var F = [
    [0, 0, 0],
    [0, 0.5, 0.5],
    [0.5, 0, 0.5],
    [0.5, 0.5, 0],
  ];
  var RH = [
    [0, 0, 0],
    [2 / 3, 1 / 3, 1 / 3],
    [1 / 3, 2 / 3, 2 / 3],
  ];
  var fill = (edges, name, centre, sites, mix) => ({
    edges,
    name,
    mix,
    atoms: sites.flatMap(([el, at2, ops]) =>
      orbit(ops ?? "x,y,z", centre, at2).map((p) => ({ el, at: p }))
    ),
  });
  var fcc = (el, a2, mix) =>
    fill(cubic(a2), "face-centred cubic", F, [[el, [0, 0, 0]]], mix);
  var bcc = (el, a2, mix) =>
    fill(cubic(a2), "body-centred cubic", I, [[el, [0, 0, 0]]], mix);
  var hcp = (el, a2, c, mix) =>
    fill(
      hexa(a2, c),
      "hexagonal close-packed",
      P,
      [
        [el, [1 / 3, 2 / 3, 1 / 4]],
        [el, [2 / 3, 1 / 3, 3 / 4]],
      ],
      mix
    );
  var zinc = (A2, B, a2, name) =>
    fill(cubic(a2), name, F, [
      [A2, [0, 0, 0]],
      [B, [0.25, 0.25, 0.25]],
    ]);
  var rock = (A2, B, a2) =>
    fill(cubic(a2), "rock salt", F, [
      [A2, [0, 0, 0]],
      [B, [0.5, 0, 0]],
    ]);
  var R3C =
    "x,y,z;-y,x-y,z;y-x,-x,z;y,x,-z+1/2;x-y,-y,-z+1/2;-x,y-x,-z+1/2;-x,-y,-z;y,y-x,-z;x-y,x,-z;-y,-x,z+1/2;y-x,y,z+1/2;x,x-y,z+1/2";
  var P42MNM =
    "x,y,z;-x,-y,z;-y+1/2,x+1/2,z+1/2;y+1/2,-x+1/2,z+1/2;-x+1/2,y+1/2,-z+1/2;x+1/2,-y+1/2,-z+1/2;y,x,-z;-y,-x,-z;-x,-y,-z;x,y,-z;y+1/2,-x+1/2,-z+1/2;-y+1/2,x+1/2,-z+1/2;x+1/2,-y+1/2,z+1/2;-x+1/2,y+1/2,z+1/2;-y,-x,z;y,x,z";
  var P63MMC =
    "x,y,z;-y,x-y,z;y-x,-x,z;-x,-y,z+1/2;y,y-x,z+1/2;x-y,x,z+1/2;y,x,-z;x-y,-y,-z;-x,y-x,-z;-y,-x,-z+1/2;y-x,y,-z+1/2;x,x-y,-z+1/2;-x,-y,-z;y,y-x,-z;x-y,x,-z;x,y,-z+1/2;-y,x-y,-z+1/2;y-x,-x,-z+1/2;-y,-x,z;y-x,y,z;x,x-y,z;y,x,z+1/2;x-y,-y,z+1/2;-x,y-x,z+1/2";
  var spinel = (A2, B, a2, u) => {
    const c = fill(cubic(a2), "inverse spinel", F, [
      [A2, [1 / 8, 1 / 8, 1 / 8]],
      [A2, [7 / 8, 7 / 8, 7 / 8]],
      [B, [1 / 2, 1 / 2, 1 / 2]],
      [B, [1 / 2, 1 / 4, 1 / 4]],
      [B, [1 / 4, 1 / 2, 1 / 4]],
      [B, [1 / 4, 1 / 4, 1 / 2]],
    ]);
    const O = [
      [u, u, u],
      [u, 1 / 4 - u, 1 / 4 - u],
      [1 / 4 - u, u, 1 / 4 - u],
      [1 / 4 - u, 1 / 4 - u, u],
    ];
    for (const o of O)
      for (const s of [o, o.map((x) => -x)])
        for (const p of orbit("x,y,z", F, s)) c.atoms.push({ el: "O", at: p });
    return c;
  };
  var CELLS = {
    Li: bcc("Li", 3.51),
    Na: bcc("Na", 4.291),
    K: bcc("K", 5.328),
    V: bcc("V", 3.03),
    Cr: bcc("Cr", 2.885),
    Nb: bcc("Nb", 3.301),
    Mo: bcc("Mo", 3.147),
    Ta: bcc("Ta", 3.303),
    W: bcc("W", 3.165),
    Fe: bcc("Fe", 2.8665),
    Al: fcc("Al", 4.0495),
    Cu: fcc("Cu", 3.6149),
    Ag: fcc("Ag", 4.0853),
    Au: fcc("Au", 4.0782),
    Ni: fcc("Ni", 3.524),
    Pt: fcc("Pt", 3.9242),
    Pb: fcc("Pb", 4.9508),
    Pd: fcc("Pd", 3.8907),
    Rh: fcc("Rh", 3.8034),
    Ir: fcc("Ir", 3.8394),
    Ca: fcc("Ca", 5.5884),
    Ti: hcp("Ti", 2.9508, 4.6855),
    Mg: hcp("Mg", 3.2094, 5.2108),
    Zn: hcp("Zn", 2.6649, 4.9468),
    Co: hcp("Co", 2.5071, 4.0695),
    Zr: hcp("Zr", 3.232, 5.147),
    Be: hcp("Be", 2.2858, 3.5843),
    Cd: hcp("Cd", 2.9794, 5.6186),
    Re: hcp("Re", 2.761, 4.456),
    Nd: fill(hexa(3.658, 11.797), "double hexagonal", P, [
      ["Nd", [0, 0, 0]],
      ["Nd", [0, 0, 0.5]],
      ["Nd", [1 / 3, 2 / 3, 0.25]],
      ["Nd", [2 / 3, 1 / 3, 0.75]],
    ]),
    In: fill(tetra(3.253, 4.947), "body-centred tetragonal", I, [
      ["In", [0, 0, 0]],
    ]),
    Sn: fill(tetra(5.8318, 3.1819), "white tin", I, [
      ["Sn", [0, 0, 0]],
      ["Sn", [0, 0.5, 0.25]],
    ]),
    Ga: fill(
      ortho(4.5192, 7.6586, 4.5258),
      "pairs of atoms (\u03B1-gallium)",
      [
        [0, 0, 0],
        [0, 0.5, 0.5],
      ],
      [["Ga", [0, 0.1539, 0.081], "x,y,z;-x,-y,-z;x+1/2,-y,z;-x+1/2,y,-z"]]
    ),
    U: fill(
      ortho(2.854, 5.87, 4.955),
      "wavy sheets (\u03B1-uranium)",
      [
        [0, 0, 0],
        [0.5, 0.5, 0],
      ],
      [["U", [0, 0.1025, 0.25], "x,y,z;-x,-y,-z"]]
    ),
    Bi: fill(hexa(4.546, 11.862), "puckered layers", RH, [
      ["Bi", [0, 0, 0.2339], "x,y,z;-x,-y,-z"],
    ]),
    Si: zinc("Si", "Si", 5.431, "diamond"),
    Ge: zinc("Ge", "Ge", 5.6575, "diamond"),
    diamond: zinc("C", "C", 3.5668, "diamond"),
    gaas: zinc("Ga", "As", 5.6533, "zincblende"),
    sic: zinc("Si", "C", 4.3596, "zincblende"),
    salt: rock("Na", "Cl", 5.6402),
    mgo: rock("Mg", "O", 4.2117),
    fluorite: fill(cubic(5.4626), "fluorite", F, [
      ["Ca", [0, 0, 0]],
      ["F", [0.25, 0.25, 0.25]],
      ["F", [0.75, 0.75, 0.75]],
    ]),
    zirconia: fill(tetra(3.598, 5.185), "tetragonal zirconia", P, [
      ["Zr", [0, 0, 0]],
      ["Zr", [0.5, 0.5, 0.5]],
      ["O", [0, 0.5, 0.2045]],
      ["O", [0, 0.5, 0.7045]],
      ["O", [0.5, 0, 0.7955]],
      ["O", [0.5, 0, 0.2955]],
    ]),
    batio: fill(tetra(3.9945, 4.0335), "perovskite, titanium off centre", P, [
      ["Ba", [0, 0, 0]],
      ["Ti", [0.5, 0.5, 0.5215]],
      ["O", [0.5, 0.5, 0.9764]],
      ["O", [0.5, 0, 0.4857]],
      ["O", [0, 0.5, 0.4857]],
    ]),
    sapphire: fill(hexa(4.7591, 12.9894), "corundum", RH, [
      ["Al", [0, 0, 0.3522], R3C],
      ["O", [0.3063, 0, 0.25], R3C],
    ]),
    calcite: fill(hexa(4.9896, 17.061), "calcite", RH, [
      ["Ca", [0, 0, 0], R3C],
      ["C", [0, 0, 0.25], R3C],
      ["O", [0.2578, 0, 0.25], R3C],
    ]),
    quartz: fill(hexa(4.9134, 5.4052), "\u03B1-quartz", P, [
      ["Si", [0.4697, 0, 0], "x,y,z;-y,x-y,z+1/3;y-x,-x,z+2/3"],
      [
        "O",
        [0.4133, 0.2672, 0.1188],
        "x,y,z;-y,x-y,z+1/3;y-x,-x,z+2/3;y,x,-z;-x,y-x,-z+1/3;x-y,-y,-z+2/3",
      ],
    ]),
    graphite: fill(hexa(2.464, 6.711), "sheets of hexagons", P, [
      ["C", [0, 0, 0.25]],
      ["C", [0, 0, 0.75]],
      ["C", [1 / 3, 2 / 3, 0.25]],
      ["C", [2 / 3, 1 / 3, 0.75]],
    ]),
    ice: fill(
      hexa(4.511, 7.346),
      "hexagonal ice (each hydrogen in one of two places)",
      P,
      [["O", [1 / 3, 2 / 3, 0.0622], P63MMC]]
    ),
    wc: fill(hexa(2.906, 2.837), "tungsten carbide", P, [
      ["W", [0, 0, 0]],
      ["C", [1 / 3, 2 / 3, 0.5]],
    ]),
    si3n4: fill(hexa(7.608, 2.911), "\u03B2-silicon nitride", P, [
      [
        "Si",
        [0.1733, 0.7694, 0.25],
        "x,y,z;-y,x-y,z;y-x,-x,z;-x,-y,z+1/2;y,y-x,z+1/2;x-y,x,z+1/2",
      ],
      [
        "N",
        [0.3323, 0.0314, 0.25],
        "x,y,z;-y,x-y,z;y-x,-x,z;-x,-y,z+1/2;y,y-x,z+1/2;x-y,x,z+1/2",
      ],
      ["N", [1 / 3, 2 / 3, 0.25], "x,y,z;-x,-y,z+1/2"],
    ]),
    ndfeb: fill(tetra(8.8, 12.2), "Nd\u2082Fe\u2081\u2084B", P, [
      ["Nd", [0.268, 0.268, 0], P42MNM],
      ["Nd", [0.14, -0.14, 0], P42MNM],
      ["B", [0.371, -0.371, 0], P42MNM],
      ["Fe", [0.223, 0.567, 0.127], P42MNM],
      ["Fe", [0.037, 0.36, 0.176], P42MNM],
      ["Fe", [0.098, 0.098, 0.204], P42MNM],
      ["Fe", [0.317, 0.317, 0.246], P42MNM],
      ["Fe", [0.5, 0.5, 0.114], P42MNM],
      ["Fe", [0, 0.5, 0], P42MNM],
    ]),
    smco: fill(hexa(5.002, 3.964), "SmCo\u2085", P, [
      ["Sm", [0, 0, 0]],
      ["Co", [1 / 3, 2 / 3, 0]],
      ["Co", [2 / 3, 1 / 3, 0]],
      ["Co", [0.5, 0, 0.5]],
      ["Co", [0, 0.5, 0.5]],
      ["Co", [0.5, 0.5, 0.5]],
    ]),
    hexa: fill(hexa(5.884, 23.05), "SrFe\u2081\u2082O\u2081\u2089", P, [
      ["Sr", [1 / 3, 2 / 3, 0.75], P63MMC],
      ["Fe", [0, 0, 0], P63MMC],
      ["Fe", [0, 0, 0.25], P63MMC],
      ["Fe", [1 / 3, 2 / 3, 0.0272], P63MMC],
      ["Fe", [1 / 3, 2 / 3, 0.1903], P63MMC],
      ["Fe", [0.1689, 0.3378, -0.1082], P63MMC],
      ["O", [0, 0, 0.1508], P63MMC],
      ["O", [1 / 3, 2 / 3, -0.0552], P63MMC],
      ["O", [0.1818, 0.3636, 0.25], P63MMC],
      ["O", [0.1562, 0.3124, 0.0524], P63MMC],
      ["O", [0.5021, 1.0042, 0.1494], P63MMC],
    ]),
    magnetite: spinel("Fe", "Fe", 8.396, 0.2549),
    // alloys: the parent's lattice at the alloy's own spacing, sites shared at random
    brass: fcc("Cu", 3.685, { Cu: [["Zn", 0.3]] }),
    bronze: fcc("Cu", 3.65, { Cu: [["Sn", 0.055]] }),
    sterling: fcc("Ag", 4.063, { Ag: [["Cu", 0.12]] }),
    gold18: fcc("Au", 3.99, {
      Au: [
        ["Ag", 0.18],
        ["Cu", 0.27],
      ],
    }),
    nichrome: fcc("Ni", 3.55, { Ni: [["Cr", 0.22]] }),
    chromel: fcc("Ni", 3.54, { Ni: [["Cr", 0.11]] }),
    constantan: fcc("Cu", 3.59, { Cu: [["Ni", 0.47]] }),
    cupronickel: fcc("Cu", 3.585, { Cu: [["Ni", 0.265]] }),
    monel: fcc("Ni", 3.55, {
      Ni: [
        ["Cu", 0.31],
        ["Fe", 0.02],
      ],
    }),
    manganin: fcc("Cu", 3.63, {
      Cu: [
        ["Mn", 0.135],
        ["Ni", 0.02],
      ],
    }),
    becu: fcc("Cu", 3.58, { Cu: [["Be", 0.12]] }),
    inox: fcc("Fe", 3.59, {
      Fe: [
        ["Cr", 0.19],
        ["Ni", 0.09],
      ],
    }),
    invar: fcc("Fe", 3.595, { Fe: [["Ni", 0.35]] }),
    permalloy: fcc("Ni", 3.548, { Ni: [["Fe", 0.21]] }),
    inconel: fcc("Ni", 3.6, {
      Ni: [
        ["Cr", 0.21],
        ["Fe", 0.19],
        ["Nb", 0.03],
        ["Mo", 0.02],
      ],
    }),
    al6061: fcc("Al", 4.05, {
      Al: [
        ["Mg", 0.011],
        ["Si", 6e-3],
      ],
    }),
    dural: fcc("Al", 4.05, {
      Al: [
        ["Cu", 0.019],
        ["Mg", 0.017],
      ],
    }),
    steel: bcc("Fe", 2.867, { Fe: [["Mn", 8e-3]] }),
    hard: bcc("Fe", 2.87, { Fe: [["Cr", 0.016]] }),
    sife: bcc("Fe", 2.863, { Fe: [["Si", 0.062]] }),
    maraging: bcc("Fe", 2.88, {
      Fe: [
        ["Ni", 0.18],
        ["Co", 0.08],
        ["Mo", 0.03],
      ],
    }),
    castiron: bcc("Fe", 2.867, { Fe: [["Si", 0.04]] }),
    ti64: hcp("Ti", 2.925, 4.67, {
      Ti: [
        ["Al", 0.102],
        ["V", 0.036],
      ],
    }),
    alnico: bcc("Fe", 2.87, {
      Fe: [
        ["Co", 0.22],
        ["Al", 0.15],
        ["Ni", 0.13],
        ["Cu", 0.03],
      ],
    }),
    nitinol: fill(cubic(3.015), "caesium chloride", P, [
      ["Ni", [0, 0, 0]],
      ["Ti", [0.5, 0.5, 0.5]],
    ]),
  };
  var LIKE = {
    alumina: "sapphire",
    marble: "calcite",
    limestone: "calcite",
    sandstone: "quartz",
    chalk: "calcite",
  };
  var GLASSY = /* @__PURE__ */ new Set([
    "glass",
    "silica",
    "pyrex",
    "tempered",
    "crystal",
    "obsidian",
  ]);
  var SMILES = {
    pure: "O",
    tap: "O",
    sea: "O",
    H2: "[H][H]",
    He: "[He]",
    CH4: "C",
    NH3: "N",
    Ne: "[Ne]",
    CO: "[C-]#[O+]",
    N2: "N#N",
    air: "N#N",
    O2: "O=O",
    Ar: "[Ar]",
    CO2: "O=C=O",
    C3H8: "CCC",
    Cl2: "ClCl",
    Kr: "[Kr]",
    Xe: "[Xe]",
    SF6: "FS(F)(F)(F)(F)F",
    lhe: "[He]",
    ln2: "N#N",
    lox: "O=O",
    Hg: "[Hg]",
    bromine: "BrBr",
    ethanol: "CCO",
    methanol: "CO",
    acetone: "CC(=O)C",
    glycerol: "OCC(O)CO",
    benzene: "c1ccccc1",
    hexane: "CCCCCC",
    ccl4: "ClC(Cl)(Cl)Cl",
    petrol: "CC(C)CC(C)(C)C",
    olive: "CCCCCCCCC=CCCCCCCCC(=O)O",
    honey: "OCC1OC(O)C(O)C(O)C1O",
    acid: "OS(=O)(=O)O",
    oil: "CCCCCCCCCCCC",
    poly: "*CC*",
    ptfe: "*C(F)(F)C(F)(F)*",
    pp: "*CC(C)*",
    pvc: "*CC(Cl)*",
    ps: "*CC(c1ccccc1)*",
    foam: "*CC(c1ccccc1)*",
    pmma: "*CC(C)(C(=O)OC)*",
    pa: "*NCCCCCCNC(=O)CCCCC(=O)*",
    pet: "*OCCOC(=O)c1ccc(cc1)C(=O)*",
    kevlar: "*Nc1ccc(cc1)NC(=O)c1ccc(cc1)C(=O)*",
    rubber: "*CC(C)=CC*",
    silicone: "*O[Si](C)(C)*",
    pc: "*Oc1ccc(cc1)C(C)(C)c1ccc(cc1)OC(=O)*",
    abs: "*CC(C#N)CC=CC*",
    epoxy: "*Oc1ccc(cc1)C(C)(C)c1ccc(cc1)OCC(O)C*",
    oak: "*OC1C(CO)OC(C(O)C1O)*",
    pine: "*OC1C(CO)OC(C(O)C1O)*",
    balsa: "*OC1C(CO)OC(C(O)C1O)*",
    ebony: "*OC1C(CO)OC(C(O)C1O)*",
    bamboo: "*OC1C(CO)OC(C(O)C1O)*",
    cork: "*OC1C(CO)OC(C(O)C1O)*",
    wax: "CCCCCCCCCCCCCCCC(=O)OCCCCCC",
  };
  var REMARK = {
    steel:
      "About 1 atom in 50 is carbon: some of it squeezed between the iron atoms, most in thin plates of Fe\u2083C.",
    hard: "Carbon caught between the iron atoms (1 in 25) stretches the cube. That strain makes it hard.",
    castiron:
      "Flakes of graphite lie between the iron crystals. Cracks start at them.",
    alnico:
      "Needles rich in iron and cobalt in a matrix of nickel and aluminium. The needles hold the magnetism.",
    tap: "Dissolved ions (about 1 for 5000 molecules) carry its current.",
    sea: "One sodium and one chloride ion for about 110 molecules.",
    air: "78 % nitrogen, 21 % oxygen, 1 % argon.",
    olive: "Oleic acid: the oil carries three of these on a glycerol.",
    petrol: "Isooctane, one of about 150 molecules in it.",
    oil: "One of its chains.",
    honey: "Glucose, one of its sugars, with 17 % water.",
    wax: "A wax ester, drawn shorter than it is.",
    rubber: "Sulfur ties the chains together here and there.",
    alumina: "Many small crystals of this.",
    marble: "Interlocking crystals of calcite.",
    limestone: "Small crystals of calcite.",
    sandstone: "Grains of quartz, cemented.",
    foam: "Polystyrene, and 98 % air.",
    oak: "Cellulose, one chain. Lignin holds bundles of them together.",
    ice: "Only the oxygens are drawn.",
    glass: "Silica's net, cut open by sodium and calcium.",
    pyrex: "Silica's net with boron in some of the places.",
    tempered: "Glass whose skin is squeezed, so that cracks cannot open.",
    crystal: "Silica's net, cut open by lead.",
    obsidian: "A silica net with aluminium, sodium and potassium.",
    invar: "",
    zirconia:
      "Yttrium in some of the zirconium's places keeps this form at room temperature.",
    magnetite:
      "The iron in the small gaps points against the iron in the large ones. The difference is its magnetism.",
    lhe: "It does not freeze at 1 atm, however cold.",
  };
  var WEIGHT = {
    H: 1.008,
    He: 4.0026,
    Li: 6.94,
    Be: 9.0122,
    B: 10.81,
    C: 12.011,
    N: 14.007,
    O: 15.999,
    F: 18.998,
    Ne: 20.18,
    Na: 22.99,
    Mg: 24.305,
    Al: 26.982,
    Si: 28.085,
    P: 30.974,
    S: 32.06,
    Cl: 35.45,
    Ar: 39.95,
    K: 39.098,
    Ca: 40.078,
    Ti: 47.867,
    V: 50.942,
    Cr: 51.996,
    Mn: 54.938,
    Fe: 55.845,
    Co: 58.933,
    Ni: 58.693,
    Cu: 63.546,
    Zn: 65.38,
    Ga: 69.723,
    Ge: 72.63,
    As: 74.922,
    Br: 79.904,
    Kr: 83.798,
    Sr: 87.62,
    Zr: 91.224,
    Nb: 92.906,
    Mo: 95.95,
    Rh: 102.91,
    Pd: 106.42,
    Ag: 107.87,
    Cd: 112.41,
    In: 114.82,
    Sn: 118.71,
    Xe: 131.29,
    Ba: 137.33,
    Nd: 144.24,
    Sm: 150.36,
    Ta: 180.95,
    W: 183.84,
    Re: 186.21,
    Ir: 192.22,
    Pt: 195.08,
    Au: 196.97,
    Hg: 200.59,
    Pb: 207.2,
    Bi: 208.98,
    U: 238.03,
  };
  var det = ([a2, b, c]) =>
    a2[0] * (b[1] * c[2] - b[2] * c[1]) -
    a2[1] * (b[0] * c[2] - b[2] * c[0]) +
    a2[2] * (b[0] * c[1] - b[1] * c[0]);
  function cellDensity(c, hydrogens = 0) {
    let m2 = 0;
    for (const { el } of c.atoms) {
      let left = 1,
        w = 0;
      for (const [other, share] of c.mix?.[el] ?? []) {
        w += share * WEIGHT[other];
        left -= share;
      }
      m2 += w + left * WEIGHT[el] + hydrogens * WEIGHT.H;
    }
    return (m2 * 166053907e-35) / (det(c.edges) * 1e-30);
  }
  var inSpace = (c, f) =>
    [0, 1, 2].map(
      (i) => f[0] * c.edges[0][i] + f[1] * c.edges[1][i] + f[2] * c.edges[2][i]
    );
  function closest2(c) {
    let best = Infinity;
    c.atoms.forEach((p, i) =>
      c.atoms.forEach((q, j) => {
        for (let n = 0; n < 27; n++) {
          const s = [
            (n % 3) - 1,
            (Math.floor(n / 3) % 3) - 1,
            Math.floor(n / 9) - 1,
          ];
          if (i === j && n === 13) continue;
          const d2 = inSpace(
            c,
            [0, 1, 2].map((k) => q.at[k] - p.at[k] + s[k])
          );
          best = Math.min(best, Math.hypot(...d2));
        }
      })
    );
    return best;
  }
  var RADII = {
    H: [0.32],
    C: [0.75, 0.67, 0.6],
    N: [0.71, 0.6, 0.54],
    O: [0.63, 0.57, 0.53],
    F: [0.64],
    Si: [1.16, 1.07],
    P: [1.11, 1.02],
    S: [1.03, 0.94],
    Cl: [0.99],
    Br: [1.14],
    I: [1.33],
  };
  var LENGTH = {
    "H-H": 0.741,
    "C-H": 1.09,
    "O-H": 0.958,
    "N-H": 1.012,
    "C-C": 1.53,
    "C=C": 1.337,
    "C#C": 1.203,
    "C:C": 1.397,
    "C-N": 1.46,
    "C#N": 1.157,
    "C-O": 1.42,
    "C=O": 1.21,
    "C#O": 1.128,
    "C-F": 1.34,
    "C-Cl": 1.77,
    "N#N": 1.098,
    "O=O": 1.208,
    "F-S": 1.561,
    "O-S": 1.57,
    "O=S": 1.42,
    "Cl-Cl": 1.988,
    "Br-Br": 2.281,
    "O-Si": 1.63,
    "C-Si": 1.86,
  };
  function bondLength(a2, b, order) {
    const sign = { 1: "-", 1.5: ":", 2: "=", 3: "#" }[order] ?? "-",
      known2 = LENGTH[[a2, b].sort().join(sign)];
    if (known2) return known2;
    const k = Math.min(3, Math.floor(order)) - 1;
    const r = (e) => RADII[e]?.[k] ?? RADII[e]?.[0] ?? 1.2;
    return r(a2) + r(b);
  }
  var VALENCE = {
    H: [1],
    B: [3],
    C: [4],
    N: [3, 5],
    O: [2],
    F: [1],
    Si: [4],
    P: [3, 5],
    S: [2, 4, 6],
    Cl: [1],
    Br: [1],
    I: [1],
  };
  var OUTER = {
    H: 1,
    B: 3,
    C: 4,
    N: 5,
    O: 6,
    F: 7,
    Si: 4,
    P: 5,
    S: 6,
    Cl: 7,
    Br: 7,
    I: 7,
  };
  function read(text, times2 = 1) {
    const el = [],
      bonds = [],
      small2 = [],
      fixed = [],
      ends = [];
    let last = -1;
    const chain = text.startsWith("*"),
      body = chain ? text.slice(1, -1) : text;
    for (let n = 0; n < (chain ? times2 : 1); n++) {
      const stack = [],
        ring = /* @__PURE__ */ new Map();
      let order = 0;
      if (!chain) last = -1;
      let first = true;
      for (const [t] of body.matchAll(
        /\[[^\]]+\]|Cl|Br|[A-Z]|[a-z]|\d|[()=#]/g
      )) {
        if (t === "(") stack.push(last);
        else if (t === ")") last = stack.pop();
        else if (t === "=") order = 2;
        else if (t === "#") order = 3;
        else if (/\d/.test(t)) {
          const o = ring.get(t);
          if (o === void 0) ring.set(t, last);
          else {
            bonds.push([o, last, small2[o] && small2[last] ? 1.5 : order || 1]);
            ring.delete(t);
            order = 0;
          }
        } else {
          const name = t.replace(/[[\]+-]|H(?=.)/g, "") || "H",
            i = el.length;
          el.push(name[0].toUpperCase() + name.slice(1));
          small2.push(/^[a-z]/.test(t));
          fixed.push(t.startsWith("["));
          if (last >= 0)
            bonds.push([last, i, small2[last] && small2[i] ? 1.5 : order || 1]);
          else if (first && chain) ends.push(i);
          first = false;
          order = 0;
          last = i;
        }
      }
    }
    if (chain) ends.push(last);
    const heavy = el.length;
    for (let i = 0; i < heavy; i++) {
      if (fixed[i] && el[i] !== "Si") continue;
      const used = bonds.reduce(
          (s, [a2, b, o]) => s + (a2 === i || b === i ? o : 0),
          0
        ),
        room = (VALENCE[el[i]] ?? [0]).find((v) => v >= used - 0.01) ?? used;
      for (let h = Math.round(room - used); h > 0; h--) {
        bonds.push([i, el.length, 1]);
        el.push("H");
      }
    }
    return { el, bonds, ends };
  }
  function angle(g, i, orders) {
    const el = g.el[i],
      n = orders.length,
      used = orders.reduce((s, x) => s + x, 0),
      lone = Math.max(0, Math.floor(((OUTER[el] ?? 0) - used) / 2 + 0.01)),
      pairs = n + lone;
    if (pairs === 2) return 180;
    if (pairs === 3) return 120;
    if (el === "O" && n === 2)
      return orders.length &&
        g.bonds.filter(
          ([a2, b]) =>
            (a2 === i || b === i) && (g.el[a2] === "Si" || g.el[b] === "Si")
        ).length
        ? 145
        : g.bonds.every(
              ([a2, b]) =>
                (a2 !== i && b !== i) || g.el[a2] === "H" || g.el[b] === "H"
            )
          ? 104.5
          : 110;
    if (el === "N" && n === 3) return 107;
    return 109.471;
  }
  function fold(text, times2 = 1) {
    const g = read(text, times2),
      n = g.el.length,
      at2 = [];
    let seed = 7;
    const rnd = () => (seed = (seed * 16807) % 2147483647) / 2147483647 - 0.5;
    const near2 = Array.from({ length: n }, () => []);
    for (const [a2, b, o] of g.bonds) {
      near2[a2].push([b, o]);
      near2[b].push([a2, o]);
    }
    const chainy = g.ends.length === 2;
    for (let i = 0; i < n; i++) {
      const up = near2[i].map(([j]) => j).filter((j) => j < i)[0];
      if (up === void 0) at2.push([i * 1.2, 0, 0]);
      else
        at2.push([
          at2[up][0] + (chainy || i % 2 ? 1.1 : 0.7) + rnd() * 0.6,
          at2[up][1] + (i % 2 ? 0.8 : -0.8) + rnd(),
          at2[up][2] + rnd() * 1.6,
        ]);
    }
    const pull2 = [],
      seen = /* @__PURE__ */ new Set();
    for (const [a2, b, o] of g.bonds) {
      pull2.push([a2, b, bondLength(g.el[a2], g.el[b], o), 1]);
      seen.add(Math.min(a2, b) * n + Math.max(a2, b));
    }
    for (let i = 0; i < n; i++) {
      const N = near2[i],
        octa = N.length === 6;
      const th =
        (angle(
          g,
          i,
          N.map(([, o]) => o)
        ) *
          Math.PI) /
        180;
      for (let x = 0; x < N.length; x++)
        for (let y = x + 1; y < N.length; y++) {
          const [a2, oa] = N[x],
            [b, ob] = N[y],
            ra = bondLength(g.el[i], g.el[a2], oa),
            rb = bondLength(g.el[i], g.el[b], ob),
            t = octa ? (y - x === 3 ? Math.PI : Math.PI / 2) : th,
            key = Math.min(a2, b) * n + Math.max(a2, b);
          if (seen.has(key)) continue;
          seen.add(key);
          pull2.push([
            a2,
            b,
            Math.sqrt(ra * ra + rb * rb - 2 * ra * rb * Math.cos(t)),
            0.35,
          ]);
        }
    }
    const flat = [];
    for (let i = 0; i < n; i++)
      if (near2[i].length === 3 && near2[i].some(([, o]) => o > 1))
        flat.push([i, near2[i][0][0], near2[i][1][0], near2[i][2][0]]);
    const planes = [];
    for (const [a2, b, o] of g.bonds)
      if (o > 1 && o < 3) {
        for (const [c] of near2[a2])
          for (const [d2] of near2[b])
            if (c !== b && d2 !== a2 && c !== d2) planes.push([c, a2, b, d2]);
      }
    const f = Array.from({ length: n }, () => [0, 0, 0]),
      v = Array.from({ length: n }, () => [0, 0, 0]);
    const rounds = n > 60 ? 1500 : 3e3;
    for (let it = 0; it < rounds; it++) {
      const heat = it < rounds * 0.4 ? 1 - it / (rounds * 0.4) : 0;
      for (const q of f) q[0] = q[1] = q[2] = 0;
      const push = (i, j, k) => {
        for (let d2 = 0; d2 < 3; d2++) {
          const x = (at2[i][d2] - at2[j][d2]) * k;
          f[i][d2] += x;
          f[j][d2] -= x;
        }
      };
      for (const [a2, b, L, k] of pull2) {
        const r =
          Math.hypot(
            at2[a2][0] - at2[b][0],
            at2[a2][1] - at2[b][1],
            at2[a2][2] - at2[b][2]
          ) || 1e-3;
        push(a2, b, (-k * (r - L)) / r);
      }
      for (let i = 0; i < n; i++)
        for (let j = i + 1; j < n; j++) {
          if (seen.has(i * n + j)) continue;
          const dx = at2[i][0] - at2[j][0],
            dy = at2[i][1] - at2[j][1],
            dz = at2[i][2] - at2[j][2],
            r2 = dx * dx + dy * dy + dz * dz,
            want =
              g.el[i] === "H" && g.el[j] === "H"
                ? 2.4
                : g.el[i] === "H" || g.el[j] === "H"
                  ? 2.7
                  : 3.2;
          if (r2 < want * want) {
            const r = Math.sqrt(r2) || 1e-3;
            push(i, j, ((want - r) / r) * (it > rounds * 0.85 ? 4e-3 : 0.06));
          }
        }
      for (const [i, a2, b, c] of flat)
        for (let d2 = 0; d2 < 3; d2++) {
          const x = (at2[a2][d2] + at2[b][d2] + at2[c][d2]) / 3 - at2[i][d2];
          f[i][d2] += 0.3 * x;
          f[a2][d2] -= 0.1 * x;
          f[b][d2] -= 0.1 * x;
          f[c][d2] -= 0.1 * x;
        }
      for (const [c, a2, b, d2] of planes) {
        const s = (p, q) => [p[0] - q[0], p[1] - q[1], p[2] - q[2]],
          X = (p, q) => [
            p[1] * q[2] - p[2] * q[1],
            p[2] * q[0] - p[0] * q[2],
            p[0] * q[1] - p[1] * q[0],
          ],
          nn = X(s(at2[c], at2[a2]), s(at2[b], at2[a2])),
          L = Math.hypot(...nn) || 1,
          w = s(at2[d2], at2[b]),
          h = (nn[0] * w[0] + nn[1] * w[1] + nn[2] * w[2]) / L;
        for (let k = 0; k < 3; k++) {
          const x = (0.12 * h * nn[k]) / L;
          f[d2][k] -= x;
          f[b][k] += x;
        }
      }
      if (chainy)
        for (const [e, s] of [
          [g.ends[0], -1],
          [g.ends[1], 1],
        ])
          f[e][0] += s * 0.25 * (it < rounds * 0.85 ? 1 : 0.1);
      for (let i = 0; i < n; i++)
        for (let d2 = 0; d2 < 3; d2++) {
          v[i][d2] = 0.86 * v[i][d2] + 0.35 * f[i][d2] + heat * 0.05 * rnd();
          at2[i][d2] += Math.max(-0.3, Math.min(0.3, v[i][d2]));
        }
    }
    const mid = [0, 1, 2].map((d2) => at2.reduce((s, p) => s + p[d2], 0) / n);
    return {
      atoms: at2.map((p, i) => ({
        el: g.el[i],
        at: p.map((x, d2) => x - mid[d2]),
      })),
      bonds: g.bonds,
    };
  }
  function molarMass(text) {
    const g = read(text, 1);
    const w = g.el.reduce((s, e) => s + (WEIGHT[e] ?? 0), 0);
    return w - (text.startsWith("*") ? 2 * WEIGHT.H : 0);
  }
  return __toCommonJS(mechanics_builder_exports);
})();
