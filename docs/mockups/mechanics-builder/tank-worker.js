/*
 * The water of every tank, off the page's thread: FLIP takes some 10 ms a
 * step, and the graph must not wait for it. The page sends each tank's motion
 * (its frame's gravity and turning, and the bobs in it); the particles come
 * back when they are ready, in the tank's own frame, and are drawn wherever
 * the tank is by then.
 */
importScripts("../flip-bench/flip.js", "tank-fluid.js");
const tanks = new Map();
/** takes particle i out: the last one moves into its place */
const drop = (fl, i) => {
  const j = --fl.numParticles;
  for (const [a, k] of [
    [fl.pos, 2],
    [fl.vel, 2],
    [fl.aff, 4],
    [fl.onGrid, 1],
  ])
    a.copyWithin(k * i, k * j, k * j + k);
};
onmessage = ({ data }) => {
  if (data.drop !== undefined) return void tanks.delete(data.drop);
  const {
    id,
    key,
    gen,
    want,
    rim,
    w,
    h: depth,
    open,
    dt,
    frame,
    obstacles,
  } = data;
  let T = tanks.get(id);
  if (!T || T.gen !== gen) {
    const h = Math.max(0.045, w / 44);
    const fl = new TankFluid({
      width: w + 2 * h,
      height: depth + open + 2 * h,
      h,
      maxParticles: 9000,
    });
    fl.fill(h, h, w + h, depth + h);
    T = { gen, fl, h };
    tanks.set(id, T);
  }
  const { fl, h } = T;
  // the fluid's origin sits one wall cell outside the tank's corner
  fl.frame = { ...frame, ox: frame.ox - h, oy: frame.oy - h };
  fl.obstacles = obstacles.map((o) => ({ ...o, x: o.x + h, y: o.y + h }));
  if (dt > 0)
    fl.advance(dt, {
      transfer: "apic",
      pressureIters: 40,
      cfl: 1,
      maxDt: 1 / 120,
      maxSteps: 6,
    });
  // over the rim: it leaves, and the page is told where and how fast
  const spill = [];
  for (let i = fl.numParticles - 1; i >= 0; i--) {
    const x = fl.pos[2 * i] - h,
      y = fl.pos[2 * i + 1] - h;
    if (y < rim || (x > 1.6 * h && x < w - 1.6 * h)) continue;
    const out = Math.max(0.35, Math.abs(fl.vel[2 * i]));
    spill.push([x, y, x < w / 2 ? -out : out, fl.vel[2 * i + 1]]);
    drop(fl, i);
  }
  // what ran out of the hole low in the left wall: the nearest particles go
  let extra = want === undefined ? 0 : fl.numParticles + spill.length - want;
  while (extra-- > 0 && fl.numParticles) {
    let best = 0,
      near = Infinity;
    for (let i = 0; i < fl.numParticles; i++) {
      const d = (fl.pos[2 * i] - h) ** 2 + (fl.pos[2 * i + 1] - h - 0.12) ** 2;
      if (d < near) (near = d), (best = i);
    }
    drop(fl, best);
  }
  const pos = fl.pos.slice(0, 2 * fl.numParticles);
  for (let i = 0; i < pos.length; i++) pos[i] -= h;
  postMessage({ id, gen, spill, pos, r: fl.r }, [pos.buffer]);
};
