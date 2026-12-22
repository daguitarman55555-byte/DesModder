/*
 * The water of every tank, off the page's thread: FLIP takes some 10 ms a
 * step, and the graph must not wait for it. The page sends each tank's motion
 * (its frame's gravity and turning, and the bobs in it); the particles come
 * back when they are ready, in the tank's own frame, and are drawn wherever
 * the tank is by then.
 */
importScripts("../flip-bench/flip.js", "tank-fluid.js");
const tanks = new Map();
onmessage = ({ data }) => {
  const { id, key, w, h: depth, open, dt, frame, obstacles } = data;
  let T = tanks.get(id);
  if (!T || T.key !== key) {
    const h = Math.max(0.045, w / 44);
    const fl = new TankFluid({
      width: w + 2 * h,
      height: depth + open + 2 * h,
      h,
      maxParticles: 9000,
    });
    fl.fill(h, h, w + h, depth + h);
    T = { key, fl, h };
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
  const pos = fl.pos.slice(0, 2 * fl.numParticles);
  for (let i = 0; i < pos.length; i++) pos[i] -= h;
  postMessage({ id, key, pos, r: fl.r }, [pos.buffer]);
};
