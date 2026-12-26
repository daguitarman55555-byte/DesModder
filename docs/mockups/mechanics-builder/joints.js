/*
 * How things are joined, by hand and in every build that is watched. As in the building games
 * that do it well, the places a part can go to light up while it is held; the one it will take
 * pulls it in and shows it there before it is let go; and it is seen to be fastened: a bolt is
 * turned, a pin pushed through, a hook closed.
 *
 * `find` is the one rule for what a part takes hold of. index.html's `place` uses it too, so
 * what is shown is what happens.
 */
window.Joints = (() => {
  const OPEN = "#2b6cb0",
    TAKEN = "#2f855a",
    METAL = "#e2e8f0";
  const clamp = (u) => Math.max(0, Math.min(1, u)),
    ease = (u) => ((u = clamp(u)), u * u * (3 - 2 * u));
  let held = null; // {type, at} while a part is dragged from the palette
  const fresh = []; // joints just made: {p, kind, t}

  // ---------------------------------------------------------------- what takes hold of what
  const round = (x) => +x.toFixed(2);
  const HANGS = ["anchor", "rod", "elastic", "slider"];
  const flat = (p) => p.type === "cart" && !p.props.Rb;

  /** the corners, edges and middle of a cart draw a mount to them from near by */
  function onCart(cart, at) {
    const w = cart.props.w / 2,
      h = cart.props.h / 2;
    let [x, y] = toLocal(cart.id, ...at);
    x = Math.max(-w, Math.min(w, x));
    y = Math.max(-h, Math.min(h, y));
    const here = local(cart.id, x, y);
    let best = 14;
    for (const i of [-1, 0, 1])
      for (const j of [-1, 0, 1]) {
        const d = pxDist(local(cart.id, i * w, j * h), here);
        if (d < best) {
          best = d;
          x = i * w;
          y = j * h;
        }
      }
    return [round(x), round(y)];
  }

  /** what a part let go at `at` is joined to: {on, pts, …}, or null when nothing is near */
  function find(type, at, ok = () => true) {
    type = AS[type] ?? type;
    const mounted = (host, [ox, oy] = [0, 0], more) => ({
      on: [host],
      ox,
      oy,
      pts: [ox || oy ? local(host.id, ox, oy) : posOf(host.id)],
      ...more,
    });
    const pair = (list, far) => {
      const near = list
        .map((p) => ({ p, d: pxDist(posOf(p.id), at) }))
        .sort((u, v) => u.d - v.d);
      return near[0]?.d <= far ? near.map((x) => x.p) : [];
    };
    const both = (a, b) => ({
      on: [a, b],
      pts: [posOf(a.id), posOf(b.id)],
    });
    if (type === "rod" || type === "elastic") {
      const host =
        pulleyMassNear(at, 40) ??
        parts.find((p) => {
          // anywhere on the face of a driven gear
          if (p.type !== "gears" || !ok(p)) return false;
          const c = posOf(p.id);
          return Math.hypot(at[0] - c[0], at[1] - c[1]) < p.props.r2;
        }) ??
        nearest(at, (p) => p.type === "gears" && ok(p), 70) ??
        nearest(at, (p) => HANGS.includes(p.type) && ok(p), 60) ??
        cartAt(at) ??
        nearest(at, (p) => p.type === "cart", 140) ??
        // where one points is where the bob goes, a rod's length away
        nearest(at, (p) => HANGS.includes(p.type) && ok(p), 220);
      if (!host) return null;
      if (host.type === "cart") return mounted(host, onCart(host, at));
      if (host.type !== "gears") return mounted(host);
      // on the driven gear's face, turning with it
      const [x, y] = toLocal(host.id, ...at),
        k = Math.min(1, (host.props.r2 * 0.9) / (Math.hypot(x, y) || 1));
      return mounted(host, [round(x * k), round(y * k)]);
    }
    if (type === "slider" || type === "motor") {
      const bench =
        type === "motor" && nearest(at, (p) => p.type === "slider", 30);
      if (bench) return mounted(bench);
      const c =
        cartAt(at) ??
        (type === "motor" && nearest(at, (p) => p.type === "cart", 160));
      if (
        !c ||
        (type === "motor" &&
          parts.some((o) => o.type === "motor" && o.parent === c.id))
      )
        return null;
      return mounted(c, toLocal(c.id, ...at).map(round));
    }
    if (type === "charge" || type === "idler") {
      const host =
        type === "charge"
          ? (pulleyMassNear(at, 40) ??
            nearest(
              at,
              (p) => isBob(p) || p.type === "slider" || p.type === "anchor",
              40
            ) ??
            cartAt(at))
          : (nearest(
              at,
              (p) => p.type === "slider" || p.type === "anchor",
              45
            ) ?? cartAt(at));
      if (!host) return null;
      return type === "idler" && host.type !== "anchor"
        ? mounted(host, toLocal(host.id, ...at).map(round))
        : mounted(host);
    }
    if (type === "magnet") {
      const [a, b] = pair(parts.filter(isBob), 260);
      return b && pxDist(posOf(b.id), at) <= 260 ? both(a, b) : null;
    }
    if (type === "link") {
      const [a, ...rest] = pair(
          parts.filter((p) => p.type === "slider" && p.props.dir !== 1),
          260
        ),
        b = rest.find((p) => p.parent === a.parent);
      return b ? both(a, b) : null;
    }
    if (type === "gearbox") {
      const s = nearest(at, (p) => p.type === "slider", 80),
        mo = parts.find((p) => p.type === "motor" && turnsAlone(p));
      return s && mo && byId(s.parent)?.props.Rb > 0 ? both(s, mo) : null;
    }
    if (type === "spring") {
      const a = nearest(at, flat, 240);
      if (!a) return null;
      const ax = posOf(a.id)[0],
        right = at[0] > ax,
        gap = (c) => Math.abs(posOf(c.id)[0] - ax);
      const b = parts
        .filter(
          (c) =>
            c !== a &&
            flat(c) &&
            Math.abs(c.props.y - a.props.y) < 0.05 &&
            posOf(c.id)[0] > ax === right
        )
        .sort((u, v) => gap(u) - gap(v))[0];
      const s = right ? 1 : -1,
        from = [ax + (s * a.props.w) / 2, a.props.y];
      return b && gap(b) > Math.abs(at[0] - ax) - 0.01
        ? {
            on: [a, b],
            right,
            pts: [from, [posOf(b.id)[0] - (s * b.props.w) / 2, b.props.y]],
          }
        : { on: [a], right, pts: [from, [at[0], a.props.y]] };
    }
    return undefined; // it stands by itself
  }

  /** every place such a part could go to now */
  function mounts(type, ok = () => true) {
    const at = (f) =>
      parts
        .filter((p) => f(p) && ok(p))
        .map((p) => posOf(p.id))
        .filter((r) => r?.every(Number.isFinite));
    const frames = parts
      .filter((p) => p.type === "cart")
      .flatMap((c) =>
        [-1, 1].flatMap((i) =>
          [-1, 0, 1].map((j) =>
            local(c.id, (i * c.props.w) / 2, (j * c.props.h) / 2)
          )
        )
      );
    if (type === "rod" || type === "elastic")
      return [
        ...at((p) => HANGS.includes(p.type) || p.type === "gears"),
        ...at((p) => p.type === "cart"),
        ...frames,
      ];
    if (type === "slider") return at((p) => p.type === "cart");
    if (type === "motor")
      return at((p) => p.type === "cart" || p.type === "slider");
    if (type === "link" || type === "gearbox")
      return at((p) => p.type === "slider");
    if (type === "magnet") return at(isBob);
    if (type === "charge" || type === "idler")
      return at(
        (p) =>
          p.type === "anchor" ||
          p.type === "slider" ||
          (type === "charge" && isBob(p))
      );
    if (type === "spring")
      return parts
        .filter(flat)
        .flatMap((c) =>
          [-1, 1].map((s) => [posOf(c.id)[0] + (s * c.props.w) / 2, c.props.y])
        );
    return [];
  }

  const KIND = {
    rod: "pin",
    idler: "pin",
    elastic: "hook",
    spring: "hook",
    link: "hook",
    magnet: "hook",
    slider: "bolt",
    motor: "bolt",
    gearbox: "bolt",
    charge: "set",
  };
  const kindOf = (type) => KIND[type] ?? "set";
  /** where a part that is already there is held */
  function of(p) {
    const { ox = 0, oy = 0 } = p.props,
      out = [];
    const add = (id, x = 0, y = 0) => {
      const r = id && byId(id) && (x || y ? local(id, x, y) : posOf(id));
      if (r?.every(Number.isFinite)) out.push(r);
    };
    if (!KIND[p.type]) return out;
    if (p.type === "spring") {
      const a = byId(p.parent),
        b = byId(p.other);
      if (!a) return out;
      const s = (b ? posOf(b.id)[0] > posOf(a.id)[0] : p.props.side) ? 1 : -1;
      add(a.id, (s * a.props.w) / 2);
      if (b) add(b.id, (-s * b.props.w) / 2);
      else out.push([p.props.d, a.props.y]);
      return out;
    }
    add(p.parent, ox, oy);
    add(p.other);
    return out;
  }

  // ---------------------------------------------------------------- how it looks
  const ring = (c, [x, y], r, col, w = 2, a = 1) => {
    c.save();
    c.globalAlpha *= a;
    c.beginPath();
    c.arc(x, y, Math.max(0, r), 0, 2 * Math.PI);
    c.lineWidth = w;
    c.strokeStyle = col;
    c.stroke();
    c.restore();
  };
  /** a place something can be joined to; `near` when the part in the hand will take it */
  function socket(c, p, near = false) {
    const beat = 0.5 + 0.5 * Math.sin(performance.now() / 160),
      col = near ? TAKEN : OPEN;
    c.save();
    c.setLineDash([]);
    c.beginPath();
    c.arc(p[0], p[1], near ? 5 : 4, 0, 2 * Math.PI);
    c.fillStyle = "#fff";
    c.fill();
    ring(c, p, near ? 5 : 4, col, 2.2);
    ring(c, p, (near ? 9 : 7) + 3 * beat, col, 1.6, 0.7 - 0.5 * beat);
    c.restore();
  }
  /** from a place on the part to the place it goes to */
  function guide(c, a, b) {
    c.save();
    c.setLineDash([4, 4]);
    c.lineWidth = 1.5;
    c.strokeStyle = TAKEN;
    c.beginPath();
    c.moveTo(...a);
    c.lineTo(...b);
    c.stroke();
    c.restore();
  }
  /** a joint being made, u from 0 to 1; s is its size */
  function fasten(c, p, kind, u, s = 1) {
    if (u <= 0) return;
    const e = ease(u / 0.7),
      z = s * (1 + 1.5 * (1 - e));
    c.save();
    c.setLineDash([]);
    c.translate(...p);
    c.lineWidth = 1.6 * s;
    c.strokeStyle = "#2d3748";
    c.fillStyle = METAL;
    c.globalAlpha *= Math.min(1, 3 * u);
    if (kind === "bolt") {
      // turned clockwise as it goes in
      c.rotate(-5 * (1 - e));
      c.beginPath();
      for (let i = 0; i < 6; i++)
        c.lineTo(
          5.4 * z * Math.cos((i * Math.PI) / 3),
          5.4 * z * Math.sin((i * Math.PI) / 3)
        );
      c.closePath();
      c.fill();
      c.stroke();
      c.beginPath();
      c.moveTo(-2.6 * z, 0);
      c.lineTo(2.6 * z, 0);
      c.stroke();
    } else if (kind === "pin") {
      c.beginPath();
      c.arc(0, 0, 4.6 * z, 0, 2 * Math.PI);
      c.fill();
      c.stroke();
      c.beginPath();
      c.arc(0, 0, 1.5 * z, 0, 2 * Math.PI);
      c.fillStyle = "#2d3748";
      c.fill();
    } else if (kind === "hook") {
      c.beginPath();
      c.arc(0, 0, 4.6 * s, -Math.PI / 2, -Math.PI / 2 + 2 * Math.PI * e);
      c.lineWidth = 2.4 * s;
      c.stroke();
    } else if (kind === "plug") {
      c.beginPath();
      c.arc(0, 0, 3.4 * s * e, 0, 2 * Math.PI);
      c.fillStyle = "#d68910";
      c.fill();
    }
    c.restore();
    // it is on
    if (u > 0.6 && u < 1)
      ring(c, p, s * (6 + 34 * (u - 0.6)), TAKEN, 2.4, 2.5 * (1 - u));
  }
  /** a small coil between two places, for a spring that is still in the hand */
  function coil(c, a, b, col = "#1a1a1a", r = 6, n = 5) {
    const dx = b[0] - a[0],
      dy = b[1] - a[1],
      L = Math.hypot(dx, dy) || 1;
    c.save();
    c.setLineDash([]);
    c.lineWidth = 2;
    c.strokeStyle = col;
    c.beginPath();
    for (let i = 0; i <= n * 12; i++) {
      const s = i / (n * 12),
        k = Math.min(1, 8 * s, 8 * (1 - s)) * r * Math.sin(2 * Math.PI * n * s);
      c.lineTo(a[0] + dx * s - (dy / L) * k, a[1] + dy * s + (dx / L) * k);
    }
    c.stroke();
    c.restore();
  }
  /** what is in the hand, held by its mounts: `to` is where its other end is */
  function preview(c, type, pts, to) {
    c.save();
    c.globalAlpha *= 0.75;
    const [a, b] = pts;
    if (type === "rod" || type === "elastic") {
      const L = Math.hypot(to[0] - a[0], to[1] - a[1]);
      if (type === "elastic" && L > 12) coil(c, a, to, "#2b6cb0", 7, 8);
      else {
        c.lineWidth = 3;
        c.strokeStyle = "#2b6cb0";
        c.beginPath();
        c.moveTo(...a);
        c.lineTo(...to);
        c.stroke();
      }
      c.beginPath();
      c.arc(...to, 9, 0, 2 * Math.PI);
      c.fillStyle = "#bee3f8";
      c.fill();
      ring(c, to, 9, "#2b6cb0", 2);
    } else if (type === "spring" || type === "link") {
      if (b) coil(c, a, b, "#2b6cb0", 8, 8);
    } else if (type === "magnet" || type === "gearbox") {
      if (b) guide(c, a, b);
    } else if (Math.hypot(to[0] - a[0], to[1] - a[1]) > 14) guide(c, to, a);
    c.restore();
  }
  const px = (m) => (r) => m.px(...r);
  /** where a hanging part's end will be when it is let go at `at` (as `place` has it) */
  const endAt = (base, at) =>
    Math.hypot(at[0] - base[0], at[1] - base[1]) < 0.3
      ? [base[0] + 0.3, base[1] - 1.1]
      : at;

  function draw(m) {
    const c = octx,
      now = performance.now() / 1000,
      to = px(m);
    if (held?.at) {
      const got = find(held.type, held.at, held.ok);
      if (got !== undefined) {
        for (const p of mounts(held.type, held.ok)) socket(c, to(p));
        if (got) {
          preview(
            c,
            held.type,
            got.pts.map(to),
            to(endAt(got.pts[0], held.at))
          );
          for (const p of got.pts) socket(c, to(p), true);
        }
      }
    }
    if (ropeDraft) {
      // the rope so far, and where it would go next
      const way = ropeDraft.stops.map((s) => to(s.at));
      for (let i = 1; i < way.length; i++) guide(c, way[i - 1], way[i]);
      for (const s of ropeSpots()) socket(c, to(s.at));
      for (const p of way) socket(c, p, true);
      if (ropeDraft.to) {
        const p = to(ropeDraft.to);
        if (way.length) guide(c, way.at(-1), p);
        if (ropeDraft.spot >= 0) ring(c, p, 13, "#2563eb", 3);
      }
    }
    for (let i = fresh.length; i--; ) {
      const j = fresh[i],
        u = (now - j.t) / 0.45;
      if (u > 2) fresh.splice(i, 1);
      else if (u < 1) fasten(c, to(j.p), j.kind, u, 1.15);
      else {
        c.save();
        c.globalAlpha = 2 - u;
        fasten(c, to(j.p), j.kind, 1, 1.15);
        c.restore();
      }
    }
  }
  /** a part is on: its joints are fastened, one after the other */
  function made(p) {
    const t = performance.now() / 1000;
    of(p).forEach((r, i) =>
      fresh.push({ p: r, kind: kindOf(p.type), t: t + 0.18 * i })
    );
  }

  // ---------------------------------------------------------------- a part held over the plane
  document.addEventListener(
    "dragstart",
    (e) => {
      const type = e.target.closest?.(".part[data-part]")?.dataset.part;
      held =
        type && E.PARTS[AS[type] ?? type]
          ? { type: AS[type] ?? type, at: null }
          : null;
    },
    true
  );
  document.addEventListener("dragend", () => (held = null), true);
  const over = (e) => {
    if (!held) return;
    const m = toMath(e);
    held.at = [m.x, m.y];
  };
  calcHost.addEventListener("dragover", over, true);
  calcHost.addEventListener("dragleave", (e) => {
    if (held && !calcHost.contains(e.relatedTarget)) held.at = null;
  });

  /** something already there is held by its mount, looking for another */
  const hold = (type, at, ok) => (held = type ? { type, at, ok } : null);

  return {
    find,
    hold,
    mounts,
    of,
    made,
    draw,
    socket,
    guide,
    fasten,
    coil,
    preview,
    ring,
    kindOf,
    clear: () => (fresh.length = 0),
  };
})();
