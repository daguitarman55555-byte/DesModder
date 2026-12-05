import { compileExpressionTree } from "../../../src/plugins/ode-fields/equation";
import {
  trajectory3,
  atEqualTimes,
  equilibria3,
  lyapunov,
} from "../../../src/plugins/ode-fields/system3";
import {
  solve,
  entropy,
  failed,
  foldProfile,
  shockCurves,
} from "../../../src/plugins/ode-fields/characteristics";
import { gridTriangles } from "../../../src/plugins/ode-fields/desmos3d";
// Messages cross a browser boundary. Reader validation happens before sending;
// computations below still refuse non-finite geometry before rendering.
export function compute(j: any, emit: (v: any) => void) {
  const begin = performance.now(),
    q = j.input;
  const scene: any = {
    curves: [],
    triangles: [],
    dots: [],
    arrows: [],
    findings: [],
    profiles: [],
    box: j.box,
  };
  const add = (points: any[], color = "#2d70b3") => {
    scene.curves.push({ points, color });
  };
  if (q.kind === "scalar") {
    const f = compileExpressionTree(q.tree, ["x", "y", "z"], j.degreeMode),
      n = j.resolution;
    scene.triangles = gridTriangles(n, n, (i, k) => {
      const x = j.box.xmin + ((j.box.xmax - j.box.xmin) * i) / (n - 1),
        y = j.box.ymin + ((j.box.ymax - j.box.ymin) * k) / (n - 1),
        z = f({ x, y, z: 0 });
      return Number.isFinite(z) ? [x, y, z] : undefined;
    }).tris;
    scene.findings.push(
      "Partial derivative surface; any original z coordinate is held at z=0."
    );
    emit({ id: j.id, scene, milliseconds: performance.now() - begin });
    return;
  }
  if (q.kind === "system") {
    const planar = q.names.length === 2;
    const fs = q.trees.map((n: any) =>
      compileExpressionTree(n, [...q.names, "t"], j.degreeMode)
    );
    const sys: any = {
      names: planar ? [...q.names, "qtime"] : q.names,
      autonomous: !planar && q.autonomous,
      f(x: number, y: number, z: number, t: number) {
        const e: any = { [q.names[0]]: x, [q.names[1]]: y, t };
        if (!planar) e[q.names[2]] = z;
        return planar ? [fs[0](e), fs[1](e), 1] : fs.map((f: any) => f(e));
      },
    };
    for (const p of q.starts.slice(0, j.density)) {
      const c = trajectory3(
        sys,
        planar ? [p[0], p[1], 0] : p,
        0,
        j.box,
        j.duration,
        0
      );
      add(
        c.forward.map((p) => [p.x, p.y, p.z]),
        scene.curves.length ? "#c74440" : "#2d70b3"
      );
      scene.dots.push(atEqualTimes(c.forward, 1 / 60));
      if (planar)
        add(
          c.forward.map((p) => [p.x, p.y, 0]),
          "#cccccc"
        );
      if (c.forwardEnd !== "complete")
        scene.findings.push(`Trace stopped: ${c.forwardEnd}`);
    }
    const b = j.box,
      n = q.gradient ? Math.max(4, j.arrows) : j.arrows;
    if (n > 1)
      for (let a = 0; a < n; a++)
        for (let c = 0; c < n; c++)
          for (let d = 0; d < n; d++) {
            const p = [
              b.xmin + ((b.xmax - b.xmin) * a) / (n - 1),
              b.ymin + ((b.ymax - b.ymin) * c) / (n - 1),
              b.zmin + ((b.zmax - b.zmin) * d) / (n - 1),
            ];
            const f = sys.f(...p, j.time),
              m = Math.hypot(...f);
            if (!Number.isFinite(m) || m === 0) continue;
            const length =
              Math.min(b.xmax - b.xmin, b.ymax - b.ymin, b.zmax - b.zmin) /
              (n * 2);
            scene.arrows.push([p, p.map((v, i) => v + (f[i] * length) / m)]);
          }
    emit({ id: j.id, scene, milliseconds: performance.now() - begin });
    if (!planar && q.autonomous && q.starts.length) {
      const eq = equilibria3(sys, j.box);
      const exponent = lyapunov(sys, q.starts[0]);
      emit({
        id: j.id,
        analysis: {
          equilibria: eq,
          exponent,
          message: Number.isFinite(exponent)
            ? `Finite-time largest exponent ${exponent.toPrecision(4)}: ${exponent > 0 ? "sensitive separation observed; not a proof of chaos" : "no positive exponent detected; not proof of non-chaos"}`
            : "Exponent unavailable",
        },
      });
    }
    return;
  }
  const [h, v] = q.names,
    u = q.unknown;
  const F = compileExpressionTree(q.residual, [
    h,
    v,
    u,
    `${u}_${h}`,
    `${u}_${v}`,
  ]);
  const G = compileExpressionTree(q.data, [q.names[1 - q.fixed]]);
  const abc = (H: number, V: number, U: number): [number, number, number] => {
    const e: any = {
      [h]: H,
      [v]: V,
      [u]: U,
      [`${u}_${h}`]: 0,
      [`${u}_${v}`]: 0,
    };
    const f = F(e);
    e[`${u}_${h}`] = 1;
    const a = F(e) - f;
    e[`${u}_${h}`] = 0;
    e[`${u}_${v}`] = 1;
    return [a, F(e) - f, -f];
  };
  const pde: any = {
    unknown: u,
    names: q.names,
    abc,
    kind: q.pdeKind,
    latex: "",
    speed: q.conservation
      ? (U: number) => {
          const [a, b] = abc(0, 0, U);
          return a / b;
        }
      : undefined,
  };
  const data: any = {
    fixed: q.fixed,
    at: q.at,
    g: (s: number) => G({ [q.names[1 - q.fixed]]: s }),
    latex: "",
  };
  const view = {
    left: j.box.xmin,
    right: j.box.xmax,
    bottom: j.box.ymin,
    top: j.box.ymax,
  };
  const sol = solve(pde, data, view, 1 / j.density);
  if (sol.error) throw Error(sol.error);
  const point = (p: any) => [p.h, p.v, p.u];
  for (const c of sol.chars) add(c.points.map(point), "#555555");
  scene.findings.push(
    sol.breaking
      ? `Breaking near (${sol.breaking.h}, ${sol.breaking.v})`
      : "No breaking found in sampled region"
  );
  scene.breaking = sol.breaking;
  if (sol.breaking) {
    const b = sol.breaking;
    const candidates = foldProfile(sol, b.v).flat();
    let nearest = candidates[0];
    for (const p of candidates)
      if (!nearest || Math.abs(p.h - b.h) < Math.abs(nearest.h - b.h))
        nearest = p;
    if (nearest) {
      scene.markers = [[b.h, b.v, nearest.u]];
      scene.findings.push(
        "Breaking marker height is sampled from the characteristic profile."
      );
    }
  }

  const n = j.resolution;
  if (j.fold === "fold") {
    // Match equal signed characteristic steps; never extend a stopped curve.
    const max = Math.max(...sol.chars.map((c) => c.points.length - c.origin));
    scene.triangles = gridTriangles(sol.chars.length, max, (i, k) => {
      const c = sol.chars[i],
        p = c.points[c.origin + k];
      return p ? [p.h, p.v, p.u] : undefined;
    }).tris;
    scene.profile = foldProfile(sol, j.time).map((a) => a.map(point));
  } else {
    const ent = entropy(pde, data, view);
    if (failed(ent)) throw Error(ent.error);
    const xs = Array.from(
      { length: n },
      (_, i) => view.left + ((view.right - view.left) * i) / (n - 1)
    );
    const levels = Array.from(
      { length: n },
      (_, i) =>
        Math.max(data.at, view.bottom) +
        ((view.top - Math.max(data.at, view.bottom)) * i) / (n - 1)
    );
    const profiles = levels.map((t) => ent.profile(t, xs, true));
    const shocks = levels.map((t) => ent.shocksAt(t, xs));
    scene.triangles = gridTriangles(
      n,
      n,
      (i, k) => [xs[i], levels[k], profiles[k].u[i]],
      undefined,
      (a, b) => {
        const k = Math.max(
          0,
          Math.min(
            n - 1,
            Math.round(
              (((a[1] + b[1]) / 2 - levels[0]) / (levels[n - 1] - levels[0])) *
                (n - 1)
            )
          )
        );
        return shocks[k].some(
          (s) => Math.min(a[0], b[0]) <= s.h && s.h <= Math.max(a[0], b[0])
        );
      }
    ).tris;
    scene.shocks = shockCurves(
      ent,
      data,
      view,
      sol.breaking,
      Math.min(n, 60),
      n
    );
    const pr = ent.profile(j.time, xs, true),
      cuts = ent.shocksAt(j.time, xs);
    scene.profile = [];
    let piece: any[] = [];
    xs.forEach((x, i) => {
      if (i && cuts.some((s) => xs[i - 1] <= s.h && s.h <= x)) {
        scene.profile.push(piece);
        piece = [];
      }
      piece.push([x, j.time, pr.u[i]]);
    });
    scene.profile.push(piece);
    scene.findings.push(
      "Grey characteristics show the continuing fold, not entropy trajectories after breaking."
    );
    // A cliff is a separate wall at the shock location, never a stretched
    // cell of the smooth surface. Do not bridge topology changes.
    for (let k = 1; k < shocks.length; k++)
      for (const a of shocks[k - 1]) {
        const candidates = shocks[k].filter(
          (b) => Math.abs(b.h - a.h) < (4 * (view.right - view.left)) / (n - 1)
        );
        if (candidates.length !== 1) continue;
        const b = candidates[0];
        const A = [a.h, levels[k - 1], a.left],
          B = [a.h, levels[k - 1], a.right],
          C = [b.h, levels[k], b.right],
          D = [b.h, levels[k], b.left];
        scene.triangles.push([A, B, C], [A, C, D]);
      }
    scene.findings.push(
      "Shock walls visualize the discontinuity; their interior is not a classical PDE solution."
    );
    scene.findings.push(
      ...cuts.map((s) => {
        const n = 64,
          du = (s.right - s.left) / n;
        let integral = 0;
        for (let k = 0; k <= n; k++)
          integral +=
            (k === 0 || k === n ? 1 : k % 2 ? 4 : 2) *
            pde.speed(s.left + k * du);
        const speed = (integral * du) / 3 / (s.right - s.left);
        return `Shock at x=${s.h}; left=${s.left}, right=${s.right}; Rankine–Hugoniot speed ≈ ${speed} (flux quadrature).`;
      })
    );
  }
  emit({ id: j.id, scene, milliseconds: performance.now() - begin });
}
