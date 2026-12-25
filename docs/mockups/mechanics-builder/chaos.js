/*
 * How sensitive a motion is to its start, and what it looks like cut through once a round: the largest
 * Lyapunov exponent and a Poincaré section. `chaosRun` works off the page, in precise-worker.js; the
 * rest shows it. `node check-chaos.mjs` compares it with cases that can be worked out.
 */

/**
 * Two runs of the same machine, the second a hair beside the first. After every twentieth of a second
 * the distance is noted and set back to a hair, so it stays small (Benettin). The sum of the logarithms
 * is how often what was there at the start has been multiplied.
 *   make: () => a new program; plane: {i, at, angle} the coordinate whose rising pass is a cut, or
 *   {f} for a cut in every period of a supply.
 */
function chaosRun(make, { q, w, t0 = 0, T, rate, plane }, tell = () => {}) {
  const n = q.length,
    HAIR = 1e-7,
    // a whole number of steps in each period
    h = plane?.f ? 1 / plane.f / Math.ceil(rate / plane.f) : 1 / rate,
    N = Math.round(T / h),
    every = Math.max(1, Math.round(0.05 / h)),
    period = plane?.f ? Math.round(1 / plane.f / h) : 0;
  const run = () => {
    const P = make();
    P.clock.t = t0;
    P.setTime(t0);
    return { P, q: Float64Array.from(q), w: Float64Array.from(w) };
  };
  const a = run(),
    b = run(),
    // no direction of its own: every one has a share of the fastest
    way = Array.from({ length: 2 * n }, (_, i) => Math.cos(1 + 2.4 * i)),
    size = Math.hypot(...way);
  for (let i = 0; i < n; i++) {
    b.q[i] += (HAIR * way[i]) / size;
    b.w[i] += (HAIR * way[n + i]) / size;
  }
  const gap = () => {
    let s = 0;
    for (let i = 0; i < n; i++)
      s += (b.q[i] - a.q[i]) ** 2 + (b.w[i] - a.w[i]) ** 2;
    return Math.sqrt(s);
  };
  const logs = [], // [time, the logarithm of the growth until then]
    cuts = [],
    from = [new Float64Array(n), new Float64Array(n)],
    round = 2 * Math.PI,
    off = (x) => {
      const d = x - plane.at;
      return plane.angle ? d - round * Math.round(d / round) : d;
    };
  let grown = 0,
    d0 = gap(),
    ok = true;
  for (let k = 1; k <= N; k++) {
    from[0].set(a.q);
    from[1].set(a.w);
    a.P.rk4(a.q, a.w, h);
    b.P.rk4(b.q, b.w, h);
    if (period) {
      if (k % period === 0) cuts.push([k * h, [...a.q], [...a.w]]);
    } else if (plane) {
      const x0 = off(from[0][plane.i]),
        x1 = off(a.q[plane.i]);
      if (x0 < 0 && x1 >= 0 && (!plane.angle || x1 - x0 < 1)) {
        // the cubic through both places with both speeds, and when it passes
        const at = (i, s) => {
          const p = from[0][i],
            d = a.q[i] - p,
            u = h * from[1][i],
            v = h * a.w[i];
          return [
            p + s * (u + s * (3 * d - 2 * u - v + s * (u + v - 2 * d))),
            (u + s * (2 * (3 * d - 2 * u - v) + 3 * s * (u + v - 2 * d))) / h,
          ];
        };
        let s = x0 / (x0 - x1);
        for (let j = 0; j < 4; j++) {
          const [x, v] = at(plane.i, s);
          if (v) s = Math.min(1, Math.max(0, s - off(x) / (v * h)));
        }
        const all = Array.from({ length: n }, (_, i) => at(i, s));
        cuts.push([
          (k - 1 + s) * h,
          all.map((x) => x[0]),
          all.map((x) => x[1]),
        ]);
      }
    }
    if (k % every === 0 || k === N) {
      const d = gap();
      if (!(d > 0 && d < Infinity)) {
        // the two have met to the last bit, or the motion has left the numbers
        ok = d === 0;
        break;
      }
      grown += Math.log(d / d0);
      logs.push([k * h, grown]);
      for (let i = 0; i < n; i++) {
        b.q[i] = a.q[i] + ((b.q[i] - a.q[i]) * HAIR) / d;
        b.w[i] = a.w[i] + ((b.w[i] - a.w[i]) * HAIR) / d;
      }
      d0 = gap(); // what the rounding left of it
      tell(k / N);
    }
  }
  return { ok, met: ok && logs.at(-1)?.[0] < T - 0.1, cuts, logs };
}

/**
 * The exponent from the second half, when the direction has turned to the fastest, with one standard
 * error from eight pieces of it. In a motion that is not chaotic a difference grows in step with the
 * time at most, so it no more than about doubles in the second half: only far more than that is told
 * as growth, and only far less than nothing as dying away.
 */
function chaosSays(logs) {
  if (logs.length < 32) return null;
  const half = logs.length >> 1,
    L = (k) => logs[Math.round(half + ((logs.length - 1 - half) * k) / 8)],
    grown = L(8)[1] - L(0)[1],
    rate = grown / (L(8)[0] - L(0)[0]),
    each = Array.from(
      { length: 8 },
      (_, k) => (L(k + 1)[1] - L(k)[1]) / (L(k + 1)[0] - L(k)[0])
    ),
    off = Math.sqrt(each.reduce((s, x) => s + (x - rate) ** 2, 0) / 7 / 8),
    sure = Math.abs(rate) > 3 * off && Math.abs(grown) > Math.log(100);
  return {
    rate,
    off,
    grown,
    kind: !sure ? "none" : rate > 0 ? "grows" : "dies",
  };
}

let chaosSeen = null; // the last answer, and the machine it was about
function renderChaos(sec, para) {
  sec.append(
    para(
      "Runs the machine from now on beside the page, twice: once as it is and once started a ten-millionth away. How fast the two part tells how far ahead the motion can be known."
    )
  );
  if (!sys?.coords.length) return;
  const cs = sys.coords,
    one = new Set(sys.drives.map((d) => d.f)),
    row = document.createElement("div"),
    out = document.createElement("div");
  row.className = "precise-row";
  row.innerHTML = `<label>for <input type="number" value="${chaosSeen?.T ?? 60}" min="1" max="1000" step="10"> s</label>
    <button>Compare two starts</button><button hidden>Stop</button>`;
  out.className = "precise-out";
  sec.append(row, out);
  const [go, stop] = row.querySelectorAll("button");
  const show = () => {
    const d = chaosSeen;
    if (!d || d.sys !== sys) return;
    const note = (text) => {
      const p = document.createElement("p");
      p.className = "note";
      p.textContent = text;
      out.append(p);
    };
    out.replaceChildren();
    if (d.kind === "error") return note(`Stopped: ${d.message}`);
    if (!d.ok)
      return note(
        "The motion left the numbers: these steps are too large, or a part has no mass."
      );
    const s = d.met ? null : chaosSays(d.logs);
    if (d.met)
      note(
        "Both came to the same motion, to the last digit: the start is forgotten."
      );
    else if (!s) note("Too short to tell. Give it more time.");
    else {
      const num = (x) => `${+x.toPrecision(3)}`.replace("-", "−"),
        places = Math.min(
          12,
          Math.max(0, 1 - Math.floor(Math.log10(s.off || 1e-9)))
        ),
        λ = `λ = ${s.rate.toFixed(places).replace("-", "−")} ± ${s.off.toFixed(places)} per second`;
      note(
        s.kind === "grows"
          ? `A small difference grows tenfold about every ${num(Math.LN10 / s.rate)} s (${λ}). Each further digit of the start buys only that much more time. A motion that does this and keeps coming back near where it was is chaotic.`
          : s.kind === "dies"
            ? `A small difference shrinks to a tenth about every ${num(Math.LN10 / -s.rate)} s (${λ}). The start is forgotten, and the motion can be known far ahead.`
            : `No sign of chaos in ${d.T} s (${λ}): a small difference grows no faster than in step with the time. A slow growth would need a longer run to be seen.`
      );
    }
    if (!d.plane) return;
    const pick = document.createElement("div"),
      cv = document.createElement("canvas");
    pick.className = "precise-row";
    const which = document.createElement("select");
    cs.forEach((c, i) => {
      if (i !== d.plane.i) which.append(new Option(coordName(c), i));
    });
    if (d.cuts.length < 3)
      return note("It passed too seldom for a picture of its rounds.");
    which.value = d.shown ?? which.options[0].value;
    which.setAttribute("aria-label", "the coordinate in the picture");
    pick.append("picture of ", which);
    cv.style.cssText = "display:block;width:100%;height:240px";
    out.append(pick, cv);
    const draw = () => {
      const i = +which.value,
        c = cs[i],
        turn = 2 * Math.PI,
        pts = d.cuts.map(([, q, w]) => [
          c.angle ? q[i] - turn * Math.round(q[i] / turn) : q[i],
          w[i],
        ]);
      d.shown = i;
      const W = cv.clientWidth || 300,
        H = 240,
        k = devicePixelRatio || 1,
        x = cv.getContext("2d");
      cv.width = W * k;
      cv.height = H * k;
      x.scale(k, k);
      const range = (j) => {
          let lo = Math.min(...pts.map((p) => p[j])),
            hi = Math.max(...pts.map((p) => p[j]));
          const pad = 0.08 * (hi - lo) || 0.05 * Math.abs(hi) || 1;
          return [lo - pad, hi + pad];
        },
        [x0, x1] = range(0),
        [y0, y1] = range(1),
        X = (v) => 52 + ((v - x0) / (x1 - x0)) * (W - 60),
        Y = (v) => H - 24 - ((v - y0) / (y1 - y0)) * (H - 48),
        css = getComputedStyle(out),
        steps = (lo, hi, many) => {
          const raw = (hi - lo) / many,
            ten = 10 ** Math.floor(Math.log10(raw)),
            by = [1, 2, 5, 10].map((m) => m * ten).find((m) => m >= raw),
            at = [];
          for (let v = Math.ceil(lo / by); v * by <= hi; v++)
            at.push(+(v * by).toPrecision(6));
          return at;
        },
        text = (v) => String(v).replace("-", "−");
      x.font = "12px system-ui, sans-serif";
      x.fillStyle = css.color;
      x.strokeStyle = css.color;
      const line = (...p) => {
        x.beginPath();
        x.moveTo(p[0], p[1]);
        x.lineTo(p[2], p[3]);
        x.stroke();
      };
      x.textAlign = "center";
      for (const v of steps(x0, x1, W / 90)) {
        x.globalAlpha = 0.15;
        line(X(v), 24, X(v), H - 24);
        x.globalAlpha = 0.8;
        x.fillText(text(v), X(v), H - 8);
      }
      x.textAlign = "right";
      for (const v of steps(y0, y1, 5)) {
        x.globalAlpha = 0.15;
        line(52, Y(v), W - 8, Y(v));
        x.globalAlpha = 0.8;
        x.fillText(text(v), 46, Y(v) + 4);
      }
      x.globalAlpha = 1;
      const unit = c.angle ? "rad" : c.slot === "Q" ? "C" : "m";
      x.textAlign = "left";
      x.fillText(
        `↑ rate of ${coordName(c)} (${unit === "C" ? "A" : `${unit}/s`})`,
        4,
        14
      );
      x.textAlign = "right";
      x.fillText(`${coordName(c)} (${unit}) →`, W - 8, 14);
      x.fillStyle = Look.dark ? Look.own("#58c4dd") : "#1c758a";
      for (const [u, v] of pts) {
        x.beginPath();
        x.arc(X(u), Y(v), pts.length > 400 ? 1.2 : 2, 0, 7);
        x.fill();
      }
    };
    which.onchange = draw;
    requestAnimationFrame(draw);
    note(
      `${d.cuts.length} points, one ${d.plane.f ? "in every period of the supply" : `each time ${coordName(cs[d.plane.i])} passes ${+d.plane.at.toPrecision(3)}${d.plane.angle ? " rad" : ""} upwards`} (a Poincaré section). ${
        cs.length < 3
          ? "A motion that repeats gives a few points, one made of two steady tones a line, a chaotic one fills an area."
          : "A motion that repeats gives a few points. With three coordinates or more a motion that is not chaotic can fill an area too: go by the number above."
      }`
    );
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
        1000,
        Math.max(1, Number(row.querySelector("input").value) || 60)
      ),
      rest = modesInfo?.ok ? modesInfo.q : null,
      last = cs.length - 1;
    let plane = null;
    if (sys.drives.length && one.size === 1 && [...one][0] > 0)
      plane = { f: [...one][0] };
    else if (!sys.drives.length && cs.length > 1)
      plane = { i: last, at: rest ? rest[last] : 0, angle: !!cs[last].angle };
    const asked = sys;
    go.disabled = true;
    stop.hidden = false;
    out.innerHTML = '<p class="note">0 %</p>';
    preciseCall(
      {
        kind: "chaos",
        parts: leakedParts(),
        env,
        g,
        q: Array.from(q),
        w: Array.from(w),
        T,
        t0: P.clock.t,
        rate: stepRate,
        plane,
      },
      (data) => {
        chaosSeen = { ...data, T, plane, sys: asked };
        go.disabled = false;
        stop.hidden = true;
        show();
      },
      (share) =>
        (out.innerHTML = `<p class="note">${Math.round(100 * share)} %</p>`)
    );
  };
}
