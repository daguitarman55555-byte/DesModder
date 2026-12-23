/*
 * The mechanics builder's second round (Rafael, 2026-12-21): a precise mode,
 * fields, live water, subsystem analysis and new parts. Loaded before the
 * page's own script; everything here reads the page's globals (sys, P, q, w,
 * parts, calc …) only when called.
 */

// ================================================================ precise mode
let precise = null; // last result, cleared on every rebuild
let preciseWorker = null;
let preciseBusy = false;

/** the machine has changed: a question about the old one is dropped at once */
function preciseStop() {
  precise = null;
  if (!preciseBusy) return;
  preciseWorker?.terminate();
  preciseWorker = null;
  preciseBusy = false;
}

function preciseCall(message, onDone, onProgress) {
  preciseWorker?.terminate();
  const mine = (preciseWorker = new Worker(`precise-worker.js?${Date.now()}`)),
    asked = sys; // the machine the question is about
  // an answer to an older question, or about a machine that has changed since, is not shown
  const old = () => {
    if (mine === preciseWorker && asked === sys) return false;
    mine.terminate();
    if (mine === preciseWorker) preciseBusy = false;
    return true;
  };
  preciseBusy = true;
  preciseWorker.onmessage = ({ data }) => {
    if (old()) return;
    if (data.kind === "progress") return onProgress?.(data.share);
    preciseBusy = false;
    onDone(data);
  };
  preciseWorker.onerror = (e) => {
    if (old()) return;
    preciseBusy = false;
    onDone({ kind: "error", message: e.message || "a file did not load" });
  };
  preciseWorker.postMessage(message);
}

function coordName(c) {
  return c.q
    .replace(/\\varphi/, "φ")
    .replace(/\\theta/, "θ")
    .replace(/_\{(\d+)\}/, (_, d) =>
      [...d].map((x) => "₀₁₂₃₄₅₆₇₈₉"[x]).join("")
    )
    .replace(/[\\{}]/g, "");
}

function renderPrecise(sec, para, tex) {
  sec.append(
    para(
      "The live motion uses ordinary 16-digit numbers. Here the same equations run in double-double arithmetic (about 32 digits) with Gragg–Bulirsch–Stoer extrapolation, twice, with tolerances 1000× apart and different steps. “Places” are the decimal places on which the two runs agree. That is strong evidence, not a proof. Values you typed are read as exact decimals, but the start is the live motion's state, taken as exactly the 16-digit numbers it holds now: the answer is precise for that start."
    )
  );
  if (!sys?.coords.length) return;
  const row = document.createElement("div");
  row.className = "precise-row";
  row.innerHTML = `<label>for <input type="number" id="pr-T" value="${precise?.T ?? 1}" min="0.05" step="0.25"> s</label>
    <button id="pr-run">Run precisely from now</button>
    <button id="pr-modes">Rest state + modes</button>`;
  sec.append(row);
  const out = document.createElement("div");
  out.className = "precise-out";
  sec.append(out);
  const bar = (share) =>
    (out.innerHTML = `<div class="bar"><i style="width:${(share * 100).toFixed(0)}%"></i></div><p class="note">working… the graph keeps running meanwhile</p>`);

  const show = () => {
    if (!precise) return;
    if (precise.kind === "error") {
      out.innerHTML = `<p class="note">Stopped: ${precise.message}</p>`;
      return;
    }
    if (precise.kind === "run") {
      const lines = sys.coords.map((c, i) => {
        const d = precise.digits[i];
        const live = precise.live
          ? Math.abs(precise.live[i] - precise.qNum[i])
          : null;
        const liveDigits =
          live === null
            ? ""
            : live === 0
              ? "16+"
              : Math.max(0, Math.floor(-Math.log10(live)));
        return `<tr><td>${coordName(c)}</td><td class="num">${precise.q[i]}</td><td>${d}</td><td>${liveDigits}</td></tr>`;
      });
      out.innerHTML = `<table class="precise"><tr><th></th><th>at t = ${precise.T} s</th><th>places</th><th>live</th></tr>${lines.join("")}</table>
        <p class="note">H = ${precise.energy} J · in ${precise.workIn} J · lost ${precise.workLost} J · balance ${precise.balance} J · ${precise.steps} steps, ${precise.evals} evaluations. “live”: decimal places the 16-digit RK4 (2880 steps/s) got right over the same time.</p>
        <button id="pr-jump">Put the graph at this state</button>`;
      out.querySelector("#pr-jump").onclick = () => {
        precise.qNum.forEach((v, i) => (q[i] = v));
        precise.wNum.forEach((v, i) => (w[i] = v));
        saveState();
        resetEnergy();
        drawFrame();
      };
    } else if (precise.kind === "modes") {
      if (!precise.ok) {
        out.innerHTML = `<p class="note">No rest state to 24 digits: a source keeps it moving, or it has none near here.</p>`;
        return;
      }
      const rows = sys.coords.map(
        (c, i) =>
          `<tr><td>${coordName(c)}*</td><td class="num">${precise.q[i]}</td></tr>`
      );
      const om = precise.omega.map(
        (o, i) =>
          `<tr><td>ω${"₀₁₂₃₄₅₆₇₈₉"[(i + 1) % 10]}</td><td class="num">${o.startsWith("-") ? "unstable, rate " + o.slice(1) : o === "0" ? "0 (free)" : o + " rad/s"}</td></tr>`
      );
      out.innerHTML = `<table class="precise">${rows.join("")}${om.join("")}</table>
        <p class="note">Rest state by Newton's method in double-double (residual ${precise.residual.toExponential(1)}); stiffness from the exact derivatives of the equations, magnets by Richardson-extrapolated differences.</p>`;
    }
  };
  show();
  row.querySelector("#pr-run").onclick = () => {
    const T = Math.max(0.05, Number(row.querySelector("#pr-T").value) || 1);
    const q0 = Array.from(q),
      w0 = Array.from(w);
    const t0 = P.clock.t;
    bar(0);
    preciseCall(
      { kind: "run", parts: leakedParts(), env, g, q: q0, w: w0, T, t0 },
      (data) => {
        precise = data;
        show();
      },
      bar
    );
  };
  row.querySelector("#pr-modes").onclick = () => {
    const start = modesInfo?.ok ? Array.from(modesInfo.q) : Array.from(q);
    bar(0.5);
    preciseCall(
      { kind: "modes", parts: leakedParts(), env, g, q: start },
      (data) => {
        precise = data;
        show();
      }
    );
  };
}
