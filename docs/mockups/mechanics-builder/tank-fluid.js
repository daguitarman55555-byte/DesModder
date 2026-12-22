/* FLIP water in a tank that turns and accelerates: used by tank-worker.js. */
class TankFluid extends FlipFluid {
  updateSolids() {
    this.s.set(this.wallS);
    const { h, fNumX, fNumY } = this;
    const n = fNumY;
    for (const o of this.obstacles ?? []) {
      const reach = o.r + h;
      const i0 = Math.max(1, Math.floor((o.x - reach) / h)),
        i1 = Math.min(fNumX - 2, Math.ceil((o.x + reach) / h));
      const j0 = Math.max(1, Math.floor((o.y - reach) / h)),
        j1 = Math.min(fNumY - 2, Math.ceil((o.y + reach) / h));
      for (let i = i0; i <= i1; i++)
        for (let j = j0; j <= j1; j++) {
          const dx = (i + 0.5) * h - o.x,
            dy = (j + 0.5) * h - o.y;
          if (dx * dx + dy * dy < o.r * o.r) {
            const c = i * n + j;
            this.s[c] = 0;
            this.u[c] = o.vx;
            this.u[c + n] = o.vx;
            this.v[c] = o.vy;
            this.v[c + 1] = o.vy;
          }
        }
    }
  }
  handleParticleCollisions() {
    const list = this.obstacles ?? [];
    if (!list.length) {
      this.obstacle.active = false;
      return super.handleParticleCollisions();
    }
    for (const o of list) {
      this.obstacle = { ...o, active: true };
      super.handleParticleCollisions();
    }
  }
  integrateParticles(dt, gx, gy, move = true) {
    const { pos, vel } = this;
    const F = this.frame;
    let max2 = 0;
    for (let i = 0; i < this.numParticles; i++) {
      const rx = pos[2 * i] + F.ox,
        ry = pos[2 * i + 1] + F.oy;
      const vx = vel[2 * i],
        vy = vel[2 * i + 1];
      const ax = F.gx + F.al * ry + F.om * F.om * rx + 2 * F.om * vy;
      const ay = F.gy - F.al * rx + F.om * F.om * ry - 2 * F.om * vx;
      vel[2 * i] += dt * ax;
      vel[2 * i + 1] += dt * ay;
      if (move) {
        pos[2 * i] += vel[2 * i] * dt;
        pos[2 * i + 1] += vel[2 * i + 1] * dt;
      }
      const s2 = vel[2 * i] ** 2 + vel[2 * i + 1] ** 2;
      if (s2 > max2) max2 = s2;
    }
    this.maxSpeed = Math.sqrt(max2);
  }
}
