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

const coordName = (c) => plainName(c.q);

let stepsSeen = null; // the last answer, and the machine it was about
/**
 * What the step does to the answer: the motion from now on, with the page's step, half of it and a
 * quarter. RK4's error falls 16 times with each halving; only where the two differences show that
 * is an error given, 16/15 of the first. Elsewhere it says what was seen and no more.
 */
function renderSteps(sec, para) {
  sec.append(
    para(
      `The motion goes on in ${Math.round(stepRate)} steps a second. This runs it from now with that step, with half of it and with a quarter, beside the page, and compares them after every step. Nothing in the picture changes. It is about the machines: not circuits, water, or what breaks on the way.`
    )
  );
  if (!sys?.coords.length) return;
  const row = document.createElement("div"),
    out = document.createElement("div");
  row.className = "precise-row";
  row.innerHTML = `<label>for <input type="number" value="${stepsSeen?.T ?? 5}" min="0.1" max="60" step="1"> s</label>
    <button>Check the steps</button><button hidden>Stop</button>`;
  out.className = "precise-out";
  sec.append(row, out);
  const [go, stop] = row.querySelectorAll("button"),
    say = (x) => (x === 0 ? "0" : x.toExponential(1).replace("e", "×10^")),
    up = (x) =>
      say(x).replace(/\^([+-]?\d+)/, (_, e) =>
        [...String(+e)].map((c) => "⁰¹²³⁴⁵⁶⁷⁸⁹"[c] ?? "⁻").join("")
      );
  const show = () => {
    const d = stepsSeen;
    if (!d || d.sys !== sys) return;
    if (d.kind === "error" || !d.ok) {
      out.innerHTML = `<p class="note">${d.kind === "error" ? `Stopped: ${d.message}` : "The motion left the numbers in one of the three runs: these steps are too large, or a part has no mass."}</p>`;
      return;
    }
    let bad = 0;
    const lines = [];
    sys.coords.forEach((c, i) => {
      const unit = c.angle ? "rad" : c.slot === "Q" ? "C" : "m";
      for (const [s, name, u] of [
        ["q", coordName(c), unit],
        ["w", `rate of ${coordName(c)}`, unit === "C" ? "A" : `${unit}/s`],
      ]) {
        const [a, b, size] = d.far[s].map((x) => x[i]),
          floor = 1e-12 * Math.max(size, 1e-9),
          fall = a / b;
        let told;
        if (a <= floor)
          told = `${a > 0 ? `differs by ${up(a)} ${u}: ` : ""}too little to judge`;
        else if (!d.jumps && b > floor / 16 && fall > 11 && fall < 23)
          told = `error about ${up((a * 16) / 15)} ${u}`;
        else {
          told = `differs by ${up(a)} ${u}; no error can be given`;
          bad++;
        }
        lines.push(
          `<tr><td>${name}</td><td class="num">${told}</td><td>${a > floor && b > 0 ? fall.toFixed(1) : ""}</td></tr>`
        );
      }
    });
    out.innerHTML = `<table class="precise"><tr><th></th><th>largest in ${d.T} s, at ${Math.round(d.rate)} steps/s</th><th title="how many times smaller the difference gets when the step is halved; 16 for RK4">halving</th></tr>${lines.join("")}</table>
      <p class="note">${
        bad
          ? d.jumps
            ? `${d.touched === null ? "Something here slips or winds a rope" : `Something here touched or went slack, first at t = ${+d.touched.toFixed(3)} s`}. Forces jump there, the error need not fall 16 times with each halving, and only the difference between two runs is told.`
            : "Where the difference does not fall about 16 times with each halving, it is no measure of the error: the motion may be chaotic, or the step too large."
          : "The largest at any step, not only at the end. An estimate, not a bound. It is of the step alone, not of the model."
      }</p>`;
  };
  show();
  stop.onclick = () => {
    preciseStop();
    stop.hidden = true;
    go.disabled = false;
    out.innerHTML = '<p class="note">Stopped.</p>';
  };
  go.onclick = () => {
    const T = Math.min(
      60,
      Math.max(0.1, Number(row.querySelector("input").value) || 5)
    );
    go.disabled = true;
    stop.hidden = false;
    const bar = (share) =>
      (out.innerHTML = `<div class="bar"><i style="width:${(share * 100).toFixed(0)}%"></i></div>`);
    bar(0);
    preciseCall(
      {
        kind: "steps",
        parts: leakedParts(),
        env,
        g,
        q: Array.from(q),
        w: Array.from(w),
        T,
        t0: P.clock.t,
        rate: stepRate,
      },
      (data) => {
        stepsSeen = { T, ...data, sys };
        go.disabled = false;
        stop.hidden = true;
        show();
      },
      bar
    );
  };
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
      out.innerHTML = `<table class="precise"><tr><th></th><th>at t = ${precise.T} s</th><th>places</th><th title="how many decimal places the page's own method got right">page</th></tr>${lines.join("")}</table>
        <p class="note">H = ${precise.energy} J · in ${precise.workIn} J · lost ${precise.workLost} J · balance ${precise.balance} J · ${precise.steps} steps, ${precise.evals} evaluations. “page”: decimal places the page's own method, RK4 with 16 digits, got right over the same time in even steps, ${Math.round(precise.rate)} a second. The page itself fits its steps to each picture, so they are that long or a little shorter.</p>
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
      {
        kind: "run",
        parts: leakedParts(),
        env,
        g,
        q: q0,
        w: w0,
        T,
        t0,
        rate: stepRate,
      },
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
