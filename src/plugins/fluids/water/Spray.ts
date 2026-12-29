/**
 * What each particle looks like, apart from where it is: how much air has
 * been beaten into it, and how far it is swollen to be seen as a lone drop.
 * Worked out in the solver's worker, once for every picture it solves.
 */
export interface Moving {
  h: number;
  seedDx: number;
  seedDy: number;
  fNumX: number;
  fNumY: number;
  time: number;
  numParticles: number;
  pos: Float32Array;
  vel: Float32Array;
  cellType: Int32Array;
}

const AIR = 1;

export class Spray {
  private foam = new Float32Array(0);
  private lastVel = new Float32Array(0);
  private lastTime = 0;
  private count = new Float32Array(0);
  private fullest = new Float32Array(0);

  /** Two numbers a particle: its foam, 0 to 1, and its swelling, from 1. */
  of(f: Moving): Float32Array<ArrayBuffer> {
    this.stir(f);
    return this.swell(f);
  }

  /**
   * Air beaten in: a particle at the surface whose speed changes much faster
   * than gravity can carries white for about a second.
   */
  private stir(f: Moving) {
    const n = f.numParticles;
    if (this.foam.length < n) {
      const foam = new Float32Array(2 * n + 1024);
      const vel = new Float32Array(2 * foam.length);
      // Particles just poured in come with the speed they have.
      vel.set(f.vel.subarray(0, 2 * n));
      vel.set(this.lastVel.subarray(0, 2 * this.known));
      foam.set(this.foam.subarray(0, this.known));
      this.foam = foam;
      this.lastVel = vel;
    }
    for (let i = 2 * this.known; i < 2 * n; i++) this.lastVel[i] = f.vel[i];
    this.known = n;
    const dt = f.time - this.lastTime;
    if (dt < 1 / 200) return;
    this.lastTime = f.time;
    const { foam, lastVel } = this;
    const { cellType, fNumX: nx, fNumY: ny } = f;
    const keep = Math.exp(-dt / 0.9);
    const inv = 1 / f.h;
    for (let i = 0; i < n; i++) {
      const vx = f.vel[2 * i];
      const vy = f.vel[2 * i + 1];
      const jolt =
        Math.hypot(vx - lastVel[2 * i], vy - lastVel[2 * i + 1]) / dt - 30;
      lastVel[2 * i] = vx;
      lastVel[2 * i + 1] = vy;
      foam[i] *= keep;
      if (jolt <= 0) continue;
      // Only where there is air to beat in: open cells within two.
      const a = Math.floor(f.pos[2 * i] * inv);
      const b = Math.floor(f.pos[2 * i + 1] * inv);
      let open = 0;
      for (let x = a - 2; x <= a + 2; x++)
        for (let y = b - 2; y <= b + 2; y++)
          if (x > 0 && y > 0 && x < nx - 1 && y < ny - 1)
            open += cellType[x * ny + y] === AIR ? 1 : 0;
      if (open > 5)
        foam[i] = Math.min(1, foam[i] + (jolt * dt * (open - 5)) / 22);
    }
  }
  private known = 0;

  /**
   * A particle with few others within a cell or so is a drop or a thread of
   * water, drawn at its own size where the shared surface would lose it. How
   * crowded it is around each is shared out over four cells and read back the
   * same way, so it changes smoothly as a drop crosses cells. It is the
   * fullest cell near by that counts: the skin of deep water is as sparse as a
   * thin stream, but has full cells beside it.
   */
  private swell(f: Moving) {
    const { fNumX: nx, fNumY: ny, numParticles: n, pos } = f;
    const inv = 1 / f.h;
    const full = (0.85 * f.h * f.h) / (f.seedDx * f.seedDy);
    if (this.count.length !== nx * ny) {
      this.count = new Float32Array(nx * ny);
      this.fullest = new Float32Array(nx * ny);
    }
    const { count, fullest, foam } = this;
    count.fill(0);
    const out = new Float32Array(2 * n);
    for (let pass = 0; pass < 2; pass++) {
      if (pass === 1)
        for (let c = ny + 1; c < (nx - 1) * ny - 1; c++) {
          let most = 0;
          for (let a = c - ny; a <= c + ny; a += ny)
            most = Math.max(most, count[a - 1], count[a], count[a + 1]);
          fullest[c] = most;
        }
      for (let i = 0; i < n; i++) {
        const x = Math.min(nx - 1.001, Math.max(0, pos[2 * i] * inv - 0.5));
        const y = Math.min(ny - 1.001, Math.max(0, pos[2 * i + 1] * inv - 0.5));
        const a = Math.floor(x);
        const b = Math.floor(y);
        const tx = x - a;
        const ty = y - b;
        const c = a * ny + b;
        const w0 = (1 - tx) * (1 - ty);
        const w1 = tx * (1 - ty);
        const w2 = (1 - tx) * ty;
        const w3 = tx * ty;
        if (pass === 0) {
          count[c] += w0;
          count[c + ny] += w1;
          count[c + 1] += w2;
          count[c + ny + 1] += w3;
        } else {
          const near =
            w0 * fullest[c] +
            w1 * fullest[c + ny] +
            w2 * fullest[c + 1] +
            w3 * fullest[c + ny + 1];
          out[2 * i] = foam[i];
          out[2 * i + 1] = Math.min(4.2, Math.max(1, full / near) ** 1.6);
        }
      }
    }
    return out;
  }
}
