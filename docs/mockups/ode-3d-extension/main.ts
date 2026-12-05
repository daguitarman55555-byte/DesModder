import { installTyping } from "./typing";
import { read } from "./read";
import { point } from "../../../src/plugins/ode-fields/desmos3d";
import { Renderer, nativeRows, PREFIX, SURFACE_KEY } from "./render";
import { examples } from "./examples";
import { EvaluatorBridge } from "../../../src/plugins/ode-fields/evaluator-bridge";
// MAIN-world entry; the isolated content script supplies only the worker URL.
const w = window as any;
async function start(workerURL: string) {
  while (!w.Calc?.controller?.grapher3d?.webglCanvas || !w.Desmos)
    await new Promise((r) => setTimeout(r, 200));
  if (w.ODE3DMock) return;
  const calc = w.Calc,
    cc = calc.controller,
    renderer = new Renderer(calc);
  let busy = false,
    lastTimeUpdate = 0;
  let worker: Worker | undefined,
    generation = 0,
    owned = new Set<string>(),
    added = new Set<string>(),
    scene: any,
    last = "",
    playing = false,
    time = 0,
    mode = "",
    fold = "fold",
    box = { xmin: -5, xmax: 5, ymin: -5, ymax: 5, zmin: -5, zmax: 5 },
    stopped = false;
  const panel = document.createElement("section");
  panel.id = "ode3d-panel";
  Object.assign(panel.style, {
    position: "fixed",
    right: "16px",
    top: "70px",
    width: "290px",
    maxHeight: "80vh",
    overflow: "auto",
    zIndex: "1000",
    background: "white",
    color: "#222",
    padding: "12px",
    border: "1px solid #bbb",
    borderRadius: "8px",
    font: "13px system-ui",
    boxShadow: "0 3px 16px #0003",
  });
  panel.innerHTML = `<b>ODE / PDE 3D · mock-up</b><p>Choose a renderer to begin. Equations stay in native rows.</p><label>Example <select id="o-example"><option value="">Your rows</option></select></label><p id="o-takeaway"></p><label>Renderer <select id="o-mode"><option value="">Choose…</option><option value="native">Native</option><option value="canvas">Canvas 2D</option><option value="webgl">WebGL</option><option value="hybrid">Hybrid</option></select></label><p><label>PDE <select id="o-fold"><option>fold</option><option>shock</option></select></label></p><label>Time <input id="o-time" type="range" min="0" max="40" step="0.0166667" value="0"></label><button id="o-play">Play</button><p><label>Duration <input id="o-duration" type="number" min="1" max="200" value="40"></label></p><p><label>Starts / characteristic density <input id="o-density" type="number" min="2" max="120" value="30"></label></p><p><label>Arrows per side <input id="o-arrows" type="number" min="0" max="12" value="0"></label></p><p><label>Surface resolution <input id="o-resolution" type="number" min="8" max="120" value="30"></label></p><button id="o-refresh">Recompute</button> <button id="o-remove">Remove mock-up</button><pre id="o-cost" style="white-space:pre-wrap"></pre><pre id="o-status" style="white-space:pre-wrap"></pre><p><label>Symbol entry <select id="o-typing"><option value="off">Off</option><option value="commands">Backslash commands + Space</option></select></label><button id="o-nabla">∇</button><button id="o-partial">∂</button></p><details><summary>Limitations</summary>Overlay geometry does not hide behind your own surfaces and is not exported. Native submission timings do not measure finished drawing. Native rows are secret; typesetting suppression must be measured. Symbol commands are experimental: choose command entry, then type backslash + grad or par + Space. Ordinary words are unchanged.</details>`;
  document.body.append(panel);
  const el = (id: string) =>
    panel.querySelector("#o-" + id) as HTMLInputElement;
  const status = (s: string) => {
    el("status").textContent = s;
  };
  const metric: any = {
    buildMs: null,
    maxSubmissionMs: 0,
    submittedRows: 0,
    drawn: false,
  };
  const typing = installTyping(calc, status);
  el("typing").onchange = () => typing.setMode(el("typing").value);
  el("nabla").onmousedown = (e) => {
    e.preventDefault();
    typing.insert("∇");
  };
  el("partial").onmousedown = (e) => {
    e.preventDefault();
    typing.insert("∂");
  };
  const wait = () => new Promise<void>((r) => setTimeout(r, 0));
  async function safe(f: () => void) {
    while (cc.dispatcher?.isDispatching?.() || cc.isDispatching?.())
      await wait();
    if (!stopped) f();
  }
  async function clear() {
    const ids = [...added];
    added.clear();
    for (const id of ids) await safe(() => calc.removeExpression({ id }));
  }
  const bridge = new EvaluatorBridge(
    cc.evaluator,
    (id) => owned.has(id),
    () => {}
  );
  let drawing = Promise.resolve();
  function enqueue(s: any, id: number) {
    drawing = drawing.then(() => apply(s, id)).catch((e) => status(String(e)));
    return drawing;
  }
  async function apply(s: any, id: number) {
    if (id !== generation) return;
    scene = s;
    renderer.scene = s;
    renderer.time = time;
    renderer.setMode(mode);
    await clear();
    if (mode === "native" || mode === "hybrid") {
      const surface: any[] = [];
      for (const r of nativeRows(s)) {
        if (stopped || id !== generation) return;
        // setExpression drops colorLatex: the surface goes in one setState.
        if (r.id.startsWith(SURFACE_KEY)) {
          surface.push(r);
          continue;
        }
        await safe(() => {
          const t = performance.now();
          calc.setExpression(r);
          metric.maxSubmissionMs = Math.max(
            metric.maxSubmissionMs,
            performance.now() - t
          );
        });
        added.add(r.id);
        metric.submittedRows++;
        await wait();
      }
      if (surface.length && !stopped && id === generation)
        await safe(() => {
          const t = performance.now();
          // The user's rows stay as they are, where they are; ours go after.
          const state = calc.getState();
          state.expressions.list.push(
            ...surface.map((r) => ({ type: "expression", ...r }))
          );
          calc.setState(state, { allowUndo: true });
          metric.maxSubmissionMs = Math.max(
            metric.maxSubmissionMs,
            performance.now() - t
          );
          for (const r of surface) added.add(r.id);
          metric.submittedRows += surface.length;
        });
    }
    renderer.draw();
    metric.ready = true;
    metric.drawn = mode === "canvas" || mode === "webgl";
    status(JSON.stringify(metric, null, 2) + "\n" + s.findings.join("\n"));
  }
  function recompute() {
    if (!mode || stopped) return;
    try {
      const rows = cc
        .getAllItemModels()
        .filter(
          (r: any) =>
            r.type === "expression" &&
            (!r.id.startsWith(PREFIX) || r.id.startsWith(PREFIX + "input")) &&
            !r.hidden
        )
        .map((r: any) => ({ id: r.id, latex: r.latex }));
      const input = read(w.Desmos as never, calc as never, rows);
      if (
        calc.getState().graph?.degreeMode &&
        (input.kind !== "system" || ("gradient" in input && input.gradient))
      )
        throw Error(
          "PDEs and symbolic operators currently require radian mode."
        );
      for (const [key, lo, hi] of [
        ["duration", 1, 200],
        ["density", 2, 120],
        ["arrows", 0, 12],
        ["resolution", 8, 120],
      ] as const) {
        const n = Number(el(key).value);
        if (!Number.isFinite(n) || n < lo || n > hi)
          throw Error(`${key} must be between ${lo} and ${hi}.`);
      }
      const prev = owned;
      owned = new Set(input.owned);
      bridge.resend(new Set([...prev, ...owned]));
      worker?.terminate();
      const id = ++generation;
      metric.ready = false;
      metric.analysisComplete =
        input.kind !== "system" ||
        !input.autonomous ||
        input.names.length === 2 ||
        input.starts.length === 0;
      metric.maxSubmissionMs = 0;
      metric.submittedRows = 0;
      metric.buildMs = null;
      metric.drawn = false;
      busy = true;
      // Fetch into a same-origin blob because Worker constructor rejects a
      // cross-origin chrome-extension URL from MAIN world.
      fetch(workerURL)
        .then((r) => {
          if (!r.ok) throw Error("Worker resource unavailable");
          return r.text();
        })
        .then((source) => {
          if (id !== generation) return;
          const url = URL.createObjectURL(
            new Blob([source], { type: "text/javascript" })
          );
          worker = new Worker(url);
          URL.revokeObjectURL(url);
          worker.onmessage = async (e) => {
            if (e.data.id !== generation) return;
            if (e.data.error) {
              busy = false;
              renderer.scene = undefined;
              void clear();
              status(e.data.error);
              return;
            }
            if (e.data.scene) {
              busy = false;
              metric.buildMs = e.data.milliseconds;
              await enqueue(e.data.scene, id);
            }
            if (e.data.analysis) {
              metric.analysisComplete = true;
              scene.markers = e.data.analysis.equilibria.map((p: any) => p.at);
              await enqueue(scene, id);
              status(
                el("status").textContent +
                  "\n" +
                  JSON.stringify(e.data.analysis, null, 2)
              );
            }
          };
          worker.onerror = (e) => status(e.message);
          worker.postMessage({
            id,
            input,
            box,
            duration: Number(el("duration").value),
            density: Number(el("density").value),
            arrows: Number(el("arrows").value),
            resolution: Number(el("resolution").value),
            time,
            fold,
            // How fine a surface to build: native rows are parsed as text.
            mode,
            degreeMode: !!calc.getState().graph?.degreeMode,
          });
        })
        .catch((e) => status(String(e)));
    } catch (e) {
      busy = false;
      const previous = owned;
      owned = new Set();
      bridge.resend(previous);
      worker?.terminate();
      generation++;
      renderer.scene = undefined;
      renderer.draw();
      void clear();
      status(String(e));
    }
  }
  examples.forEach((e, i) => {
    const opt = document.createElement("option");
    opt.value = String(i);
    opt.textContent = e.name;
    el("example").append(opt);
  });
  async function example(i: number) {
    const ex = examples[i];
    el("takeaway").textContent = ex.takeaway;
    const [xmin, xmax, ymin, ymax, zmin, zmax] = ex.box;
    box = { xmin, xmax, ymin, ymax, zmin, zmax };
    await safe(() => {
      const state = calc.getState();
      state.graph.viewport = box;
      state.graph.__v12ViewportLatexStash = Object.fromEntries(
        Object.entries(box).map(([k, v]) => [k, String(v)])
      );
      calc.setState(state);
    });
    // Example inputs are ours too, but kept separately from generated geometry.
    const ids = calc
      .getExpressions()
      .filter((r: any) => r.id.startsWith(PREFIX + "input"))
      .map((r: any) => r.id);
    for (const id of ids) await safe(() => calc.removeExpression({ id }));
    for (let k = 0; k < ex.rows.length; k++)
      await safe(() =>
        calc.setExpression({ id: PREFIX + "input" + k, latex: ex.rows[k] })
      );
    // Read example rows despite the ownership prefix; never rewrite user rows.
    last = "";
    recomputeExample();
  }
  function recomputeExample() {
    recompute();
  }
  el("example").onchange = () => {
    if (el("example").value !== "") void example(Number(el("example").value));
  };
  el("mode").onchange = () => {
    mode = el("mode").value;
    recomputeExample();
  };
  el("fold").onchange = () => {
    fold = el("fold").value;
    recomputeExample();
  };
  el("refresh").onclick = recomputeExample;
  el("time").oninput = () => {
    time = Number(el("time").value);
    renderer.time = time;
    renderer.draw();
  };
  el("time").onchange = () => {
    if (scene?.triangles.length) recomputeExample();
  };
  el("play").onclick = () => {
    playing = !playing;
    el("play").textContent = playing ? "Pause" : "Play";
  };
  let prev = performance.now();
  const tick = (now: number) => {
    if (stopped) return;
    if (playing) {
      time = Math.min(Number(el("duration").value), time + (now - prev) / 1000);
      el("time").value = String(time);
      renderer.time = time;
      renderer.draw();
      if (now - lastTimeUpdate > 150) {
        lastTimeUpdate = now;
        if (scene?.triangles.length && !busy) recomputeExample();
        if (mode === "native" && scene)
          for (const [i, dots] of scene.dots.entries()) {
            const p = dots[Math.min(dots.length - 1, Math.round(time * 60))];
            if (p && time <= dots[dots.length - 1].t) {
              const id = PREFIX + "dot" + i;
              added.add(id);
              void safe(() =>
                calc.setExpression({
                  id,
                  latex: point([p.x, p.y, p.z]),
                  secret: true,
                  color: "#000000",
                  pointSize: "9",
                })
              );
            }
          }
      }
      if (time >= Number(el("duration").value)) playing = false;
    }
    prev = now;
    requestAnimationFrame(tick);
  };
  requestAnimationFrame(tick);
  const timer = setInterval(() => {
    const dt = renderer.redrawIntervals;
    const draws = renderer.frames;
    metric.overlayMeanMs = draws.length
      ? draws.reduce((a, b) => a + b, 0) / draws.length
      : null;
    metric.recentRedrawFPS = dt.length
      ? (1000 * dt.length) / dt.reduce((a, b) => a + b, 0)
      : null;
    metric.worstRedrawIntervalMs = dt.length ? Math.max(...dt) : null;
    el("cost").textContent = JSON.stringify(
      {
        mode,
        workerBuildMs: metric.buildMs,
        maxSubmissionMs: metric.maxSubmissionMs,
        overlayMeanMs: metric.overlayMeanMs,
        recentRedrawFPS: metric.recentRedrawFPS,
        worstRedrawIntervalMs: metric.worstRedrawIntervalMs,
      },
      null,
      2
    );

    const signature = JSON.stringify(
      cc
        .getAllItemModels()
        .filter(
          (r: any) =>
            r.type === "expression" &&
            (!r.id.startsWith(PREFIX) || r.id.startsWith(PREFIX + "input"))
        )
        .map((r: any) => [r.id, r.latex, r.hidden])
    );
    if (signature !== last) {
      last = signature;
      recomputeExample();
    }
  }, 250);
  async function stop() {
    playing = false;
    worker?.terminate();
    generation++;
    clearInterval(timer);
    await clear();
    for (const r of calc.getExpressions())
      if (r.id.startsWith(PREFIX + "input"))
        await safe(() => calc.removeExpression({ id: r.id }));
    bridge.stop(owned);
    typing.stop();
    renderer.destroy();
    panel.remove();
    stopped = true;
    delete w.ODE3DMock;
  }
  el("remove").onclick = () => void stop();
  w.ODE3DMock = {
    example,
    examples: examples.map((e) => e.name),
    setMode(m: string) {
      mode = m;
      el("mode").value = m;
      recomputeExample();
    },
    setFold(f: string) {
      fold = f;
      el("fold").value = f;
      recomputeExample();
    },
    metrics: metric,
    renderer,
    stop,
    recompute: recomputeExample,
  };
}
window.addEventListener("ode3d-init", (e: any) => void start(e.detail));
