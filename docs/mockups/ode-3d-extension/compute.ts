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
import { characteristicSurface, shockSurface } from "./surface";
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
    // The overlays take a fine grid, for a smooth sheet; native rows keep
    // the coarse one, as every triangle there is text Desmos must parse.
    const native = j.mode === "native" || j.mode === "hybrid";
    const f = compileExpressionTree(q.tree, ["x", "y", "z"], j.degreeMode),
      n = native ? j.resolution : Math.max(100, j.resolution);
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
  const native = j.mode === "native" || j.mode === "hybrid";
  if (j.fold === "fold") {
    // Match equal signed characteristic steps; never extend a stopped curve.
    const max = Math.max(...sol.chars.map((c) => c.points.length - c.origin));
    scene.triangles = gridTriangles(sol.chars.length, max, (i, k) => {
      const c = sol.chars[i],
        p = c.points[c.origin + k];
      return p ? [p.h, p.v, p.u] : undefined;
    }).tris;
    scene.profile = foldProfile(sol, j.time).map((a) => a.map(point));
    // Native rows: the fold as Desmos's own smooth formula surface, where
    // the PDE is a conservation law with data along a time row.
    if (native && pde.speed && q.fixed === 1) {
      const formula = characteristicSurface(
        {
          g: data.g,
          speed: pde.speed,
          profile: () => ({ u: [] }),
          shocksAt: () => [],
        },
        view.left,
        view.right,
        data.at,
        view.top,
        false
      );
      if (formula) {
        scene.formula = formula;
        scene.triangles = [];
      }
    }
  } else {
    const ent = entropy(pde, data, view);
    if (failed(ent)) throw Error(ent.error);
    // Smooth sheets between shocks, cut exactly at them, with the cliff
    // walls apart. WebGL takes a fine mesh. Canvas 2D fills and sorts every
    // triangle each frame, so it gets a middle mesh: the fine one cost it
    // 40-60 ms a frame.
    const canvas = j.mode === "canvas";
    // Native rows, where no formula surface applies, take squarish
    // triangles: 60 x 80 is about 9 500, one list, in one setState of about
    // 50 ms (measured 2026-12-05).
    const rowsUp = native
      ? Math.max(60, 2 * n)
      : canvas
        ? Math.max(30, n)
        : Math.max(60, 2 * n);
    const across =
      native || canvas ? Math.max(80, 3 * n) : Math.max(160, 5 * n);
    // The profile at the time bar is drawn as finely as the surface.
    const xs = Array.from(
      { length: across },
      (_, i) => view.left + ((view.right - view.left) * i) / (across - 1)
    );
    const bottom = Math.max(data.at, view.bottom);
    // Native rows: the sheets as Desmos's own smooth formula surface, each
    // characteristic ending where it meets a shock; the walls stay
    // triangles. Not where it cannot be the solution (a fan, or a check
    // that fails): then the triangles go.
    const formula =
      native && pde.speed && q.fixed === 1
        ? characteristicSurface(
            {
              g: data.g,
              speed: pde.speed,
              profile: (v, hs) => ent.profile(v, hs, true),
              shocksAt: ent.shocksAt,
            },
            view.left,
            view.right,
            bottom,
            view.top,
            true
          )
        : undefined;
    if (native && pde.speed && q.fixed === 1 && !formula)
      scene.findings.push(
        "Drawn as triangles: a formula surface along characteristics would not be this solution here."
      );
    const surface = shockSurface(
      { profile: (v, hs) => ent.profile(v, hs, true), shocksAt: ent.shocksAt },
      view.left,
      view.right,
      Array.from(
        { length: rowsUp },
        (_, i) => bottom + ((view.top - bottom) * i) / (rowsUp - 1)
      ),
      // With a formula surface only the walls are kept, and they need the
      // shocks, not a fine sheet: a coarse pass, much cheaper.
      formula ? 24 : across
    );
    scene.triangles = formula ? [] : surface.sheets;
    scene.walls = surface.walls;
    if (formula) scene.formula = formula;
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
