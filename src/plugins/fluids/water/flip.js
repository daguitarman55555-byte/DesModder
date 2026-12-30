/*
 * FLIP and APIC liquid in 2D on the CPU, carried over from the liquid bench,
 * docs/mockups/flip-bench, whose README says how it compares with experiments.
 *
 * The method and its structure follow Matthias Müller's Ten Minute Physics
 * "18-flip.html" (Copyright 2022 Matthias Müller, MIT License; the notice is
 * in LICENSE-MULLER.txt). Changes from his version, each for a reason the
 * bench measures:
 *
 * - The rest density is the seeding density, not the mean of the first step,
 *   which counts the thin surface cells and so lets the interior compress.
 * - What stands in the water is measured in solids.js, with faces partly
 *   open, instead of whole cells: the bench knows only a disc. It pushes
 *   particles out to its rim, so a fast one cannot leave any inside.
 * - Steps are sized by a CFL number, so the caller can trade speed for
 *   accuracy and the bench can say what each choice costs.
 * - It reports volume, the dam-break front and the surface height.
 *
 * Units are SI: metres, seconds, m/s. y points up. Cell (i, j) covers
 * [i h, (i+1) h] x [j h, (j+1) h]; u sits on its left face, v on its bottom
 * face. Columns 0 and fNumX-1 and row 0 are walls; the top is open.
 */
import { Solids, WALL_STEP } from "./solids.js";

const FLUID = 0;
const AIR = 1;
const SOLID = 2;
/**
 * Water shut in between solids with no air has nowhere to go: where it is to
 * spread out, or a wall comes in, its pressure has no solution. It is let give
 * this little, and the drift correction, which only shifts particles, more.
 */
const GIVE = 1e-6;
const DRIFT_GIVE = 1e-2;
/**
 * The furthest the drift correction moves a particle, in cells. In a sealed
 * pocket it threw some five cells, through a curve's wall of two.
 */
export const DRIFT_REACH = 0.25;
/** The most a solve's start is scaled up by, from a step of another length. */
export const WARMEST = 4;
/**
 * The fastest water goes between graphs, m/s: a curve that closes on water
 * with no way out drove some of it to 36. It falls the tank's height at 3.4,
 * and no graph moves faster than 3.
 */
export const SPURT = 6;
/** Water faster than this may cross more than a cell in a step, m/s. */
const FAST = 4;
/** Rubbing that spreads less than this a step, in cells squared, is left out. */
export const THIN = 3e-4;

export class FlipFluid {
  constructor({ width, height, h, maxParticles, density = 1000 }) {
    this.h = h;
    this.invH = 1 / h;
    this.fNumX = Math.round(width / h);
    this.fNumY = Math.round(height / h);
    this.width = this.fNumX * h;
    this.height = this.fNumY * h;
    this.density = density;
    const cells = this.fNumX * this.fNumY;
    this.fNumCells = cells;
    this.u = new Float32Array(cells);
    this.v = new Float32Array(cells);
    this.du = new Float32Array(cells);
    this.dv = new Float32Array(cells);
    this.prevU = new Float32Array(cells);
    this.prevV = new Float32Array(cells);
    this.p = new Float32Array(cells);
    this.s = new Float32Array(cells);
    this.wallS = new Float32Array(cells);
    this.cellType = new Int32Array(cells);
    this.particleDensity = new Float32Array(cells);

    // Hexagonal seeding two radii apart: this many particles per cell.
    this.r = 0.3 * h;
    this.seedDx = 2 * this.r;
    this.seedDy = Math.sqrt(3) * this.r;
    this.restDensity = (h * h) / (this.seedDx * this.seedDy);

    this.maxParticles = maxParticles;
    this.pos = new Float32Array(2 * maxParticles);
    this.vel = new Float32Array(2 * maxParticles);
    // APIC's affine velocity per particle: du/dx, du/dy, dv/dx, dv/dy.
    this.aff = new Float32Array(4 * maxParticles);
    // Whether the grid set the particle's velocity this step; spray it
    // could not reach moves by its own velocity, not the grid's.
    this.onGrid = new Uint8Array(maxParticles);
    this.numParticles = 0;

    this.pInvSpacing = 1 / (2.2 * this.r);
    this.pNumX = Math.floor(this.width * this.pInvSpacing) + 1;
    this.pNumY = Math.floor(this.height * this.pInvSpacing) + 1;
    this.pNumCells = this.pNumX * this.pNumY;
    this.numCellParticles = new Int32Array(this.pNumCells);
    this.firstCellParticle = new Int32Array(this.pNumCells + 1);
    this.cellParticleIds = new Int32Array(maxParticles);

    this.obstacle = { active: false, x: 0, y: 0, r: 0, vx: 0, vy: 0 };
    this.solids = new Solids(this.fNumX, this.fNumY, h);
    // Faces whose velocity a particle may take: beside liquid, or carried
    // on into a solid.
    this.goodU = new Uint8Array(cells);
    this.goodV = new Uint8Array(cells);
    this.slivers = new Int32Array(cells);
    this.time = 0;
    this.maxSpeed = 0;

    const n = this.fNumY;
    for (let i = 0; i < this.fNumX; i++)
      for (let j = 0; j < this.fNumY; j++)
        this.wallS[i * n + j] =
          i === 0 || i === this.fNumX - 1 || j === 0 || j === this.fNumY - 1
            ? 0
            : 1;
    this.s.set(this.wallS);
  }

  addParticle(x, y, vx = 0, vy = 0) {
    if (this.numParticles >= this.maxParticles) return false;
    const i = this.numParticles++;
    this.pos[2 * i] = x;
    this.pos[2 * i + 1] = y;
    this.vel[2 * i] = vx;
    this.vel[2 * i + 1] = vy;
    this.aff.fill(0, 4 * i, 4 * i + 4);
    this.onGrid[i] = 0;
    return true;
  }

  /** Seed the hexagonal lattice over a region; inside(x, y) may cut it. */
  fill(x0, y0, x1, y1, inside = () => true) {
    const { seedDx, seedDy, r } = this;
    let row = 0;
    for (let y = y0 + r; y <= y1 - r + 1e-9; y += seedDy, row++)
      for (let x = x0 + r + (row % 2) * r; x <= x1 - r + 1e-9; x += seedDx)
        if (inside(x, y)) this.addParticle(x, y);
  }

  /** The walls, the shapes and the disc: which cells and faces are open. */
  updateSolids(dt) {
    const { solids, s, wallS, fNumY: n } = this;
    const { version } = solids;
    solids.update(dt, this.obstacle);
    if (solids.version === version) return;
    s.set(wallS);
    if (!solids.active) return;
    const { wu, wv } = solids;
    for (let c = n; c < this.fNumCells - n; c++)
      if (wu[c] + wu[c + n] + wv[c] + wv[c + 1] === 0) s[c] = 0;
  }

  /** The graph's shapes, metres; `atOnce` also takes the water out of them. */
  setShapes(shapes, atOnce = false, over = undefined) {
    this.solids.aim(shapes, atOnce, over);
    if (!atOnce) return;
    this.updateSolids(1);
    const { pos, vel, r, solids } = this;
    if (!solids.active) return;
    const off = [0, 0];
    let kept = 0;
    for (let i = 0; i < this.numParticles; i++) {
      if (solids.at(pos[2 * i], pos[2 * i + 1], off) < r) continue;
      pos[2 * kept] = pos[2 * i];
      pos[2 * kept + 1] = pos[2 * i + 1];
      vel[2 * kept] = vel[2 * i];
      vel[2 * kept + 1] = vel[2 * i + 1];
      kept++;
    }
    this.numParticles = kept;
  }

  /** Gravity on every particle; with `move`, also move it by its own velocity. */
  integrateParticles(dt, gx, gy, move = true) {
    const { pos, vel } = this;
    let max2 = 0;
    for (let i = 0; i < this.numParticles; i++) {
      vel[2 * i] += dt * gx;
      vel[2 * i + 1] += dt * gy;
      if (move) {
        pos[2 * i] += vel[2 * i] * dt;
        pos[2 * i + 1] += vel[2 * i + 1] * dt;
      }
      const s2 = vel[2 * i] ** 2 + vel[2 * i + 1] ** 2;
      if (s2 > max2) max2 = s2;
    }
    this.maxSpeed = Math.sqrt(max2);
  }

  /**
   * Which way a particle goes that lies on the very spot of another: inwards,
   * since it is in the tank's corners that they come together. With nothing to
   * push along they were left so, moved as one for good, and a tank stirred for
   * hours had less and less in it.
   */
  parting(id) {
    const { pos, fNumX, fNumY, h } = this;
    const turn = 2.4 * (id % 1000);
    return [
      Math.abs(Math.cos(turn)) * (2 * pos[2 * id] < fNumX * h ? 1 : -1),
      Math.abs(Math.sin(turn)) * (2 * pos[2 * id + 1] < fNumY * h ? 1 : -1),
    ];
  }

  pushParticlesApart(numIters, scale = 1) {
    const { pos, pInvSpacing, pNumX, pNumY, numCellParticles } = this;
    const { firstCellParticle, cellParticleIds } = this;
    const np = this.numParticles;
    numCellParticles.fill(0);
    for (let i = 0; i < np; i++) {
      const xi = clamp(Math.floor(pos[2 * i] * pInvSpacing), 0, pNumX - 1);
      const yi = clamp(Math.floor(pos[2 * i + 1] * pInvSpacing), 0, pNumY - 1);
      numCellParticles[xi * pNumY + yi]++;
    }
    let first = 0;
    for (let c = 0; c < this.pNumCells; c++) {
      first += numCellParticles[c];
      firstCellParticle[c] = first;
    }
    firstCellParticle[this.pNumCells] = first;
    for (let i = 0; i < np; i++) {
      const xi = clamp(Math.floor(pos[2 * i] * pInvSpacing), 0, pNumX - 1);
      const yi = clamp(Math.floor(pos[2 * i + 1] * pInvSpacing), 0, pNumY - 1);
      const c = xi * pNumY + yi;
      firstCellParticle[c]--;
      cellParticleIds[firstCellParticle[c]] = i;
    }

    const minDist = 2 * this.r * scale;
    const minDist2 = minDist * minDist;
    for (let iter = 0; iter < numIters; iter++) {
      for (let i = 0; i < np; i++) {
        const px = pos[2 * i];
        const py = pos[2 * i + 1];
        const pxi = Math.floor(px * pInvSpacing);
        const pyi = Math.floor(py * pInvSpacing);
        const x0 = Math.max(pxi - 1, 0);
        const y0 = Math.max(pyi - 1, 0);
        const x1 = Math.min(pxi + 1, pNumX - 1);
        const y1 = Math.min(pyi + 1, pNumY - 1);
        for (let xi = x0; xi <= x1; xi++)
          for (let yi = y0; yi <= y1; yi++) {
            const c = xi * pNumY + yi;
            const end = firstCellParticle[c + 1];
            for (let k = firstCellParticle[c]; k < end; k++) {
              const id = cellParticleIds[k];
              if (id === i) continue;
              let dx = pos[2 * id] - pos[2 * i];
              let dy = pos[2 * id + 1] - pos[2 * i + 1];
              const d2 = dx * dx + dy * dy;
              if (d2 > minDist2) continue;
              if (d2 === 0) {
                const [x, y] = this.parting(id);
                pos[2 * id] += 0.5 * minDist * x;
                pos[2 * id + 1] += 0.5 * minDist * y;
                continue;
              }
              const d = Math.sqrt(d2);
              const s = (0.5 * (minDist - d)) / d;
              dx *= s;
              dy *= s;
              pos[2 * i] -= dx;
              pos[2 * i + 1] -= dy;
              pos[2 * id] += dx;
              pos[2 * id + 1] += dy;
            }
          }
      }
    }
  }

  /**
   * Wall friction by the log law, as the LBM's slip wall (Malaspinas &
   * Sagaut): for a particle a distance y from a wall, sliding along it at
   * u, the friction velocity u* solves u / u* = ln(y u* / nu) / kappa + B,
   * and the wall's stress rho u*^2 slows the cell-thick layer beside it by
   * u*^2 / h a second. Without it a dam-break jet climbed the far wall to
   * 2.96 times the column, against 2.1-2.3 measured (energy.cjs).
   */
  applyWallFriction(dt, nu = 1e-6) {
    const { pos, vel, h, fNumX } = this;
    const left = h;
    const right = (fNumX - 1) * h;
    const floor = h;
    const { solids } = this;
    const off = [0, 0];
    for (let i = 0; i < this.numParticles; i++) {
      const x = pos[2 * i];
      const y = pos[2 * i + 1];
      // Each wall within a cell: [distance, tangent x, tangent y, wall speed].
      if (x - left < h) this.rub(i, x - left, 0, 1, 0, dt, nu);
      if (right - x < h) this.rub(i, right - x, 0, 1, 0, dt, nu);
      if (y - floor < h) this.rub(i, y - floor, 1, 0, 0, dt, nu);
      if (solids.active) {
        const d = solids.at(x, y, off);
        if (d < h) {
          const [nx, ny] = off;
          solids.velocityAt(x, y, off);
          this.rub(i, d, -ny, nx, off[1] * nx - off[0] * ny, dt, nu);
        }
      }
    }
  }

  /**
   * Thick liquids: the stress 2 nu D over the liquid only, solved as it will be
   * at the end of the step, and what touches a solid goes with it. After the
   * pressure, or the walls would shear gravity itself; and the pressure once
   * more after it. The 3D tank does the same (../tank/solver.js). Returns how
   * far a step's rubbing spreads, in cells squared: 0 where it is too little
   * to solve for, as in water, whose walls rub by their own rule.
   */
  stir(dt, nu) {
    const k = (nu * dt) / (this.h * this.h);
    if (!(k > THIN)) return 0;
    const { u, v, cellType, solids, wallS, h, fNumY: n, fNumCells: N } = this;
    const { wu, wv, su, sv, active } = solids;
    const floats = () => new Float32Array(2 * N + 1);
    this.stirring ??= {
      row: new Int32Array(2 * N),
      face: new Int32Array(2 * N),
      to: new Int32Array(16 * N),
      by: new Float32Array(16 * N),
      all: floats(),
      mass: floats(),
      rest: floats(),
      go: floats(),
      does: floats(),
      off: floats(),
      p: new Float32Array(N),
      corner: new Float32Array(N + this.fNumY + 1),
    };
    const { row, face, to, by, all, mass, rest, go, does, off, corner } =
      this.stirring;
    const wet = (c) => cellType[c] === FLUID;
    // How much liquid is about each cell's lower left corner. A solid's part
    // counts as full: it is the liquid touching it that it shears.
    corner.fill(0);
    for (let c = n + 1; c < N; c++) {
      const a = cellType[c];
      const b = cellType[c - 1];
      const d = cellType[c - n];
      const e = cellType[c - n - 1];
      if (a !== FLUID && b !== FLUID && d !== FLUID && e !== FLUID) continue;
      corner[c] = ((a !== AIR) + (b !== AIR) + (d !== AIR) + (e !== AIR)) / 4;
    }
    // How far each face is from the graph's solids, in cells, and those shut
    // by a solid at its speed.
    const way = [0, 0];
    for (let a = 0; a < 2; a++) {
      const back = a === 0 ? n : 1;
      const side = a === 0 ? 1 : n;
      const [open, own, now] = a === 0 ? [wu, su, u] : [wv, sv, v];
      for (let c = 0; c < N; c++) {
        const f = c + a * N;
        row[f] = -1;
        off[f] = 1;
        if (c < back || wallS[c] === 0 || wallS[c - back] === 0) now[c] = 0;
        else if (active && (corner[c] > 0 || corner[c + side] > 0)) {
          const x = Math.floor(c / n) + 0.5 * a;
          const y = (c % n) + 0.5 * (1 - a);
          off[f] = solids.at(x * h, y * h, way) / h;
          if (open[c] > 0 && off[f] > 0) continue;
          off[f] = Math.min(off[f], 0);
          now[c] = own[c];
        }
      }
    }
    let rows = 0;
    for (let a = 0; a < 2; a++) {
      const back = a === 0 ? n : 1;
      const side = a === 0 ? 1 : n;
      const other = a === 0 ? N : 0;
      for (let c = back; c < N; c++) {
        const f = c + a * N;
        if (wallS[c] === 0 || wallS[c - back] === 0 || off[f] <= 0) continue;
        // Every cell with liquid in it has it about all its corners.
        if (corner[c] === 0 && corner[c + side] === 0) continue;
        const nearer = (g) =>
          off[g] <= 0 ? 1 / Math.max(off[f] / (off[f] - off[g]), 0.1) : 1;
        const start = 8 * rows;
        let e = start;
        let sum = 0;
        const put = (g, w) => {
          to[e] = g;
          by[e++] = w;
        };
        for (const d of [-back, back]) {
          const w = wet(d > 0 ? c : c - back) ? 2 * k * nearer(f + d) : 0;
          sum += w;
          put(f + d, w);
        }
        for (const d of [-side, side]) {
          const w = k * corner[d > 0 ? c + side : c];
          // The tank's own walls are half a cell off the faces along them.
          const close = w * (wallS[c + d] === 0 ? 2 : nearer(f + d));
          sum += close;
          put(f + d, close);
          const g = other + (d > 0 ? c + side : c);
          put(g, d > 0 ? w : -w);
          put(g - back, d > 0 ? -w : w);
        }
        mass[rows] = 0.5 * ((wet(c) ? 1 : 0) + (wet(c - back) ? 1 : 0));
        all[rows] = mass[rows] + sum;
        if (all[rows] < 1e-6) continue;
        face[rows] = f;
        row[f] = rows++;
      }
    }
    // Conjugate gradients, for what is to be added to the speeds there are.
    const speed = (f) => (f < N ? u[f] : v[f - N]);
    let left = 0;
    for (let r = 0; r < rows; r++) {
      let sum = (mass[r] - all[r]) * speed(face[r]);
      for (let e = 8 * r; e < 8 * r + 8; e++) sum += by[e] * speed(to[e]);
      rest[r] = sum;
      go[r] = sum / all[r];
      left += sum * go[r];
    }
    // From here on by row, and all that is held to a speed by one that adds none.
    go[rows] = 0;
    for (let e = 0; e < 8 * rows; e++) {
      const at = row[to[e]];
      to[e] = at < 0 ? rows : at;
    }
    const enough = 1e-8 * left;
    for (let round = 0; round < 150 && left > enough; round++) {
      let work = 0;
      for (let r = 0; r < rows; r++) {
        let sum = all[r] * go[r];
        for (let e = 8 * r; e < 8 * r + 8; e++) {
          sum -= by[e] * go[to[e]];
        }
        does[r] = sum;
        work += sum * go[r];
      }
      if (!(work > 0)) break;
      const far = left / work;
      let next = 0;
      for (let r = 0; r < rows; r++) {
        const f = face[r];
        if (f < N) u[f] += far * go[r];
        else v[f - N] += far * go[r];
        rest[r] -= far * does[r];
        next += (rest[r] * rest[r]) / all[r];
      }
      for (let r = 0; r < rows; r++)
        go[r] = rest[r] / all[r] + (next / left) * go[r];
      left = next;
    }
    this.projectPcg(u, v, this.stirring.p, dt, 0, 200, this.pcgTol, "after");
    return k;
  }

  rub(i, dist, tx, ty, wallSpeed, dt, nu) {
    const { vel, h } = this;
    const y = Math.min(Math.max(dist, 0.1 * h), h);
    const ut = vel[2 * i] * tx + vel[2 * i + 1] * ty - wallSpeed;
    const u = Math.abs(ut);
    if (u < 1e-6) return;
    // Fixed point for u*; the laminar sublayer (u* = sqrt(nu u / y)) floors it.
    let us = Math.sqrt((nu * u) / y);
    for (let k = 0; k < 6; k++) {
      const plus = (y * us) / nu;
      if (plus < 11) break;
      us = u / (Math.log(plus) / 0.41 + 5.2);
    }
    const slow = Math.min(((us * us) / h) * dt, u);
    const s = Math.sign(ut) * slow;
    vel[2 * i] -= s * tx;
    vel[2 * i + 1] -= s * ty;
  }

  handleParticleCollisions() {
    const { pos, vel, h, r, fNumX, fNumY } = this;
    const minX = h + r;
    const maxX = (fNumX - 1) * h - r;
    const minY = h + r;
    // The top row is a lid. It was open, but never pressure-solved, and its
    // neighbour above wrapped into the next column's floor; splash held
    // against it in the 5 mm paddle ran away to 27 m/s (trace.cjs).
    const maxY = (fNumY - 1) * h - r;
    const { solids } = this;
    const off = [0, 0];
    for (let i = 0; i < this.numParticles; i++) {
      let x = pos[2 * i];
      let y = pos[2 * i + 1];
      if (solids.active) {
        const d = solids.at(x, y, off);
        if (d < r) {
          const [nx, ny] = off;
          x += (r - d) * nx;
          y += (r - d) * ny;
          solids.velocityAt(x, y, off);
          const vn =
            (vel[2 * i] - off[0]) * nx + (vel[2 * i + 1] - off[1]) * ny;
          if (vn < 0 && !this.onGrid[i]) {
            vel[2 * i] -= vn * nx;
            vel[2 * i + 1] -= vn * ny;
          }
        }
      }
      // Walls move the particle back but keep its velocity: the grid's
      // solid faces stop the flow into the wall. Zeroing it here (Müller's
      // choice) disagrees with the FLIP update, which then hands the
      // particle the grid's cancelling of this step's gravity on top of
      // zero, so particles on the floor jumped at g dt, 14 cm/s (rest.cjs).
      if (x < minX) x = minX;
      if (x > maxX) x = maxX;
      if (y < minY) y = minY;
      if (y > maxY) y = maxY;
      pos[2 * i] = x;
      pos[2 * i + 1] = y;
    }
  }

  /**
   * Particle-to-grid (toGrid) or back. FLIP blends the grid's velocity
   * (PIC) with the particle's own plus the grid's change; APIC (Jiang et al.
   * 2015, SIGGRAPH) instead carries an affine velocity per particle, so the
   * grid hands back its local gradient as well as its value: little of the
   * damping of PIC and none of the noise of FLIP. For bilinear weights the
   * affine part is the gradient of the interpolated field.
   */
  transferVelocities(toGrid, flipRatio, apic = false) {
    const { fNumX, fNumY, h, invH, pos, vel, cellType, s, aff } = this;
    const { wu, wv, su, sv } = this.solids;
    const n = fNumY;
    const h2 = 0.5 * h;
    const np = this.numParticles;

    if (toGrid) {
      this.prevU.set(this.u);
      this.prevV.set(this.v);
      this.du.fill(0);
      this.dv.fill(0);
      this.u.fill(0);
      this.v.fill(0);
      for (let c = 0; c < this.fNumCells; c++)
        cellType[c] = s[c] === 0 ? SOLID : AIR;
      for (let i = 0; i < np; i++) {
        const xi = clamp(Math.floor(pos[2 * i] * invH), 0, fNumX - 1);
        const yi = clamp(Math.floor(pos[2 * i + 1] * invH), 0, fNumY - 1);
        const c = xi * n + yi;
        if (cellType[c] === AIR) cellType[c] = FLUID;
      }
    }

    for (let component = 0; component < 2; component++) {
      const dx = component === 0 ? 0 : h2;
      const dy = component === 0 ? h2 : 0;
      const f = component === 0 ? this.u : this.v;
      const prevF = component === 0 ? this.prevU : this.prevV;
      const d = component === 0 ? this.du : this.dv;
      const good = component === 0 ? this.goodU : this.goodV;

      for (let i = 0; i < np; i++) {
        const x = clamp(pos[2 * i], h, (fNumX - 1) * h);
        const y = clamp(pos[2 * i + 1], h, (fNumY - 1) * h);
        const x0 = Math.min(Math.floor((x - dx) * invH), fNumX - 2);
        const tx = (x - dx - x0 * h) * invH;
        const x1 = Math.min(x0 + 1, fNumX - 2);
        const y0 = Math.min(Math.floor((y - dy) * invH), fNumY - 2);
        const ty = (y - dy - y0 * h) * invH;
        const y1 = Math.min(y0 + 1, fNumY - 2);
        const sx = 1 - tx;
        const sy = 1 - ty;
        const d0 = sx * sy;
        const d1 = tx * sy;
        const d2 = tx * ty;
        const d3 = sx * ty;
        const nr0 = x0 * n + y0;
        const nr1 = x1 * n + y0;
        const nr2 = x1 * n + y1;
        const nr3 = x0 * n + y1;

        if (toGrid) {
          const pv = vel[2 * i + component];
          if (apic) {
            // Each face gets the particle's velocity at that face.
            const cx = aff[4 * i + 2 * component];
            const cy = aff[4 * i + 2 * component + 1];
            const fx0 = x0 * h + dx - x;
            const fx1 = x1 * h + dx - x;
            const fy0 = y0 * h + dy - y;
            const fy1 = y1 * h + dy - y;
            f[nr0] += (pv + cx * fx0 + cy * fy0) * d0;
            f[nr1] += (pv + cx * fx1 + cy * fy0) * d1;
            f[nr2] += (pv + cx * fx1 + cy * fy1) * d2;
            f[nr3] += (pv + cx * fx0 + cy * fy1) * d3;
          } else {
            f[nr0] += pv * d0;
            f[nr1] += pv * d1;
            f[nr2] += pv * d2;
            f[nr3] += pv * d3;
          }
          d[nr0] += d0;
          d[nr1] += d1;
          d[nr2] += d2;
          d[nr3] += d3;
        } else {
          // A face counts if it borders liquid and no solid. Müller also
          // counts solid faces, whose change over a step is zero; a particle
          // on the floor then never has its gravity cancelled (rest.cjs).
          const valid0 = good[nr0];
          const valid1 = good[nr1];
          const valid2 = good[nr2];
          const valid3 = good[nr3];
          const w = valid0 * d0 + valid1 * d1 + valid2 * d2 + valid3 * d3;
          if (component === 0) this.onGrid[i] = w > 0 ? 1 : 0;
          else if (w <= 0) this.onGrid[i] = 0;
          if (w > 0) {
            const pic =
              (valid0 * d0 * f[nr0] +
                valid1 * d1 * f[nr1] +
                valid2 * d2 * f[nr2] +
                valid3 * d3 * f[nr3]) /
              w;
            const corr =
              (valid0 * d0 * (f[nr0] - prevF[nr0]) +
                valid1 * d1 * (f[nr1] - prevF[nr1]) +
                valid2 * d2 * (f[nr2] - prevF[nr2]) +
                valid3 * d3 * (f[nr3] - prevF[nr3])) /
              w;
            if (apic) {
              vel[2 * i + component] = pic;
              // The gradient of the bilinear interpolant, where all four
              // faces count; next to a solid or open air, plain PIC.
              if (valid0 && valid1 && valid2 && valid3) {
                aff[4 * i + 2 * component] =
                  (sy * (f[nr1] - f[nr0]) + ty * (f[nr2] - f[nr3])) * invH;
                aff[4 * i + 2 * component + 1] =
                  (sx * (f[nr3] - f[nr0]) + tx * (f[nr2] - f[nr1])) * invH;
              } else {
                aff[4 * i + 2 * component] = 0;
                aff[4 * i + 2 * component + 1] = 0;
              }
            } else {
              const flip = vel[2 * i + component] + corr;
              vel[2 * i + component] = (1 - flipRatio) * pic + flipRatio * flip;
            }
          }
        }
      }

      if (toGrid) {
        for (let c = 0; c < this.fNumCells; c++) if (d[c] > 0) f[c] /= d[c];
        for (let i = 0; i < fNumX; i++)
          for (let j = 0; j < fNumY; j++) {
            const c = i * n + j;
            if (wu[c] === 0) this.u[c] = su[c];
            if (wv[c] === 0) this.v[c] = sv[c];
          }
      }
    }
  }

  updateParticleDensity() {
    const { fNumX, fNumY, h, invH, pos } = this;
    const n = fNumY;
    const h2 = 0.5 * h;
    const d = this.particleDensity;
    d.fill(0);
    for (let i = 0; i < this.numParticles; i++) {
      const x = clamp(pos[2 * i], h, (fNumX - 1) * h);
      const y = clamp(pos[2 * i + 1], h, (fNumY - 1) * h);
      const x0 = Math.floor((x - h2) * invH);
      const tx = (x - h2 - x0 * h) * invH;
      const x1 = Math.min(x0 + 1, fNumX - 2);
      const y0 = Math.floor((y - h2) * invH);
      const ty = (y - h2 - y0 * h) * invH;
      const y1 = Math.min(y0 + 1, fNumY - 2);
      const sx = 1 - tx;
      const sy = 1 - ty;
      if (x0 < fNumX && y0 < fNumY) d[x0 * n + y0] += sx * sy;
      if (x1 < fNumX && y0 < fNumY) d[x1 * n + y0] += tx * sy;
      if (x1 < fNumX && y1 < fNumY) d[x1 * n + y1] += tx * ty;
      if (x0 < fNumX && y1 < fNumY) d[x0 * n + y1] += sx * ty;
    }
    if (this.wallDensity) this.foldDensity(d);
  }

  /**
   * What a particle beside a wall gives the wall's cell belongs to the
   * liquid cell beside it. Left in the wall, a full cell read 7/8 full on a
   * wall and 49/64 in a corner, and the drift correction drew water in to
   * make it up: still water sank 3 mm and its surface roughened.
   */
  foldDensity(d) {
    const { fNumX, fNumY } = this;
    const n = fNumY;
    const last = (fNumX - 1) * n;
    for (let j = 0; j < n; j++) {
      d[n + j] += d[j];
      d[last - n + j] += d[last + j];
      d[j] = d[last + j] = 0;
    }
    for (let i = 0; i < fNumX; i++) {
      const c = i * n;
      d[c + 1] += d[c];
      d[c + n - 2] += d[c + n - 1];
      d[c] = d[c + n - 1] = 0;
    }
    // Solids take their share of the cells around them too.
    const { active, open } = this.solids;
    if (active) for (let c = 0; c < d.length; c++) d[c] /= open[c];
  }

  /**
   * Where the surface cuts the line from a liquid cell's centre to an air
   * cell's, as a share of the way. Under a flat surface x above the full
   * cell's centre the two densities are 1 - (1 - x)^2 / 2 and x^2 / 2 of a
   * full one, so their sum gives x itself. A line drawn between the two is
   * up to 0.07 of a cell out and its slope a quarter, which kept still water
   * moving and damped short waves.
   */
  surfaceCut(c, a) {
    const half = 0.5 * this.restDensity;
    const dc = this.particleDensity[c];
    const da = this.particleDensity[a];
    if (dc <= half) return 1; // a film or drop thinner than a cell
    const both = (Math.min(dc, 2 * half) + da) / (2 * half);
    return Math.min(1, Math.max(0.1, both - 0.5));
  }

  /**
   * The open sliver of a cell beside a solid often has no particle in it,
   * though the water around it is full. As air it held no pressure, and water
   * at rest streamed into it. It is water where most of its opening is to
   * water, asked twice as slivers lie side by side.
   */
  fillSlivers() {
    const { cellType, slivers, fNumY: n } = this;
    const { wu, wv, open } = this.solids;
    for (let pass = 0; pass < 2; pass++) {
      let count = 0;
      for (let c = n; c < this.fNumCells - n; c++) {
        if (open[c] === 1 || cellType[c] !== AIR) continue;
        let lean = 0;
        const look = (a, w) => {
          if (cellType[a] === FLUID) lean += w;
          else if (cellType[a] === AIR) lean -= w;
        };
        look(c - n, wu[c]);
        look(c + n, wu[c + n]);
        look(c - 1, wv[c]);
        look(c + 1, wv[c + 1]);
        if (lean > 0) slivers[count++] = c;
      }
      if (count === 0) return;
      for (let k = 0; k < count; k++) cellType[slivers[k]] = FLUID;
    }
  }

  /**
   * A cell the surface only dips into, its centre in the air, is air to the
   * pressure solve: the water below it reaches up to the surface by
   * surfaceCut. Only over two wet cells: a thinner jet or film stays liquid.
   */
  markSurface() {
    const { cellType, particleDensity: d, fNumX, fNumY } = this;
    const n = fNumY;
    const half = 0.5 * this.restDensity;
    const wet = (c) => cellType[c] !== SOLID && d[c] > half;
    const deep = (c, e) => wet(c + e) && wet(c + 2 * e);
    for (let i = 1; i < fNumX - 1; i++)
      for (let j = 1; j < fNumY - 1; j++) {
        const c = i * n + j;
        if (cellType[c] !== FLUID || d[c] > half) continue;
        if (deep(c, -n) || deep(c, n) || deep(c, -1) || deep(c, 1))
          cellType[c] = AIR;
      }
  }

  /** Gauss-Seidel pressure projection of (u, v): no divergence in liquid cells. */
  solveIncompressibility(numIters, dt, overRelaxation) {
    this.prevU.set(this.u);
    this.prevV.set(this.v);
    this.project(this.u, this.v, this.p, numIters, dt, overRelaxation, 0);
  }

  /**
   * Project (u, v) toward a divergence of driftScale * excess density in
   * each liquid cell (0: none). `this.solver` picks conjugate gradient
   * ("pcg", the default) or Müller's Gauss-Seidel ("gs"), where numIters is
   * the pass count. Gauss-Seidel needs more passes as cells shrink: still
   * water at 5 mm moved at 8.7 cm/s after 50 passes and 1.8 after 200, at
   * 52 ms a step (rest.cjs).
   */
  project(u, v, p, numIters, dt, overRelaxation, driftScale) {
    if (this.solver !== "gs")
      return this.projectPcg(
        u,
        v,
        p,
        dt,
        driftScale,
        this.pcgMaxIters ?? 200,
        this.pcgTol ?? 1e-4,
        driftScale > 0 ? "drift" : "main",
        driftScale === 0 && this.warmStart !== false
      );
    const { fNumX, fNumY, cellType } = this;
    const { wu, wv } = this.solids;
    const n = fNumY;
    p.fill(0);
    const cp = (this.density * this.h) / dt;
    const rest = this.restDensity;
    const compensateDrift = driftScale > 0;
    for (let iter = 0; iter < numIters; iter++) {
      for (let i = 1; i < fNumX - 1; i++)
        for (let j = 1; j < fNumY - 1; j++) {
          const c = i * n + j;
          if (cellType[c] !== FLUID) continue;
          const right = c + n;
          const top = c + 1;
          const sx0 = wu[c];
          const sx1 = wu[right];
          const sy0 = wv[c];
          const sy1 = wv[top];
          const ss = sx0 + sx1 + sy0 + sy1;
          if (ss === 0) continue;
          let div = this.outflow(u, v, c, compensateDrift);
          if (compensateDrift) {
            const compression = this.particleDensity[c] - rest;
            if (compression > 0) div -= driftScale * compression;
          }
          const pr = (-div / ss) * overRelaxation;
          p[c] += cp * pr;
          u[c] -= sx0 * pr;
          u[right] += sx1 * pr;
          v[c] -= sy0 * pr;
          v[top] += sy1 * pr;
        }
    }
  }

  /**
   * What leaves a cell: through the open part of its faces with the water,
   * and with whatever shuts the rest, which only moves things when `still`
   * is not set.
   */
  outflow(u, v, c, still) {
    const { wu, wv, su, sv, active } = this.solids;
    const a = c + this.fNumY;
    const b = c + 1;
    if (!active) return u[a] - u[c] + v[b] - v[c];
    const open = wu[a] * u[a] - wu[c] * u[c] + wv[b] * v[b] - wv[c] * v[c];
    if (still) return open;
    return (
      open +
      (1 - wu[a]) * su[a] -
      (1 - wu[c]) * su[c] +
      (1 - wv[b]) * sv[b] -
      (1 - wv[c]) * sv[c]
    );
  }

  /**
   * The same projection by conjugate gradient with the MIC(0)
   * preconditioner (Bridson, Fluid Simulation for Computer Graphics, 2nd
   * ed., ch. 5). The unknown q is pressure in velocity units, p dt/(rho h):
   * a face between cells a and b changes by q_a - q_b, air cells hold 0,
   * and solid faces do not move. Liquid cells solve A q = target - div.
   *
   * The main solve starts from the last step's pressure, rescaled to this
   * step's length (`warm`): pressure changes little between steps, so this
   * saves iterations. Each solve keeps its own workspace.
   */
  projectPcg(
    u,
    v,
    p,
    dt,
    driftScale,
    maxIters,
    relTol,
    key = "main",
    warm = false
  ) {
    const { fNumX, fNumY, cellType } = this;
    const { solids } = this;
    const { wu, wv } = solids;
    const n = fNumY;
    const N = this.fNumCells;
    if (!this.pcgWs) this.pcgWs = {};
    if (!this.pcgWs[key] || this.pcgWs[key].q.length !== N) {
      const a = () => new Float64Array(N);
      this.pcgWs[key] = {
        q: a(),
        r: a(),
        z: a(),
        d: a(),
        w: a(),
        precon: a(),
        diag: a(),
        ai: a(),
        aj: a(),
        cells: new Int32Array(N),
        prevQ: a(),
        dtPrev: 0,
      };
    }
    const ws = this.pcgWs[key];
    const { q, r, z, d, w, precon, diag, ai, aj } = ws;
    const list = ws.cells;
    let count = 0;
    const rest = this.restDensity;
    const cut = this.cutSurface && key !== "drift";
    const give = solids.active ? (key !== "drift" ? GIVE : DRIFT_GIVE) : 0;
    q.fill(0);
    r.fill(0);
    d.fill(0);
    diag.fill(0);
    ai.fill(0);
    aj.fill(0);
    let maxB = 0;
    for (let i = 1; i < fNumX - 1; i++)
      for (let j = 1; j < fNumY - 1; j++) {
        const c = i * n + j;
        if (cellType[c] !== FLUID) continue;
        const ss = wu[c] + wu[c + n] + wv[c] + wv[c + 1];
        if (ss === 0) continue;
        list[count++] = c;
        diag[c] = ss + give;
        if (cut) {
          const more = (a, w) => {
            if (w > 0 && cellType[a] === AIR)
              diag[c] += w * (1 / this.surfaceCut(c, a) - 1);
          };
          more(c - n, wu[c]);
          more(c + n, wu[c + n]);
          more(c - 1, wv[c]);
          more(c + 1, wv[c + 1]);
        }
        if (cellType[c + n] === FLUID) ai[c] = -wu[c + n];
        if (cellType[c + 1] === FLUID) aj[c] = -wv[c + 1];
        let div = this.outflow(u, v, c, driftScale > 0);
        if (driftScale > 0) {
          // Two cells deep in the water, correct both ways; nearer the
          // surface only push out. Pushing out alone ratchets: sloshing
          // water rose 18 mm in 6 s. Pulling in the cell just under the
          // surface, which reads light because its particles spread into
          // the half-empty cell above, acts like surface tension and damped
          // the sloshing 15 times too fast (slosh.cjs).
          // A dead band: cells within `driftBand` of rest density are
          // noise, and correcting them roughened still water's surface by
          // 2 mm as the displacement escaped through it (volume.cjs).
          const raw = this.particleDensity[c] - rest;
          const band = this.driftBand * rest;
          const excess = raw > band ? raw - band : raw < -band ? raw + band : 0;
          const inside = this.deepInside(c);
          if (inside || (excess > 0 && this.driftSurface))
            div -= driftScale * excess;
        }
        r[c] = -div;
        if (Math.abs(r[c]) > maxB) maxB = Math.abs(r[c]);
      }
    if (warm && ws.dtPrev > 0) {
      // Pressure in velocity units, p dt / (rho h), grows with the step;
      // the drift solve's unknown, a displacement over dt, shrinks with it.
      // Rescaling the drift start the main solve's way made 5 mm sloshing
      // blow up (slosh-energy.cjs).
      const scale = Math.min(
        WARMEST,
        key === "drift" ? ws.dtPrev / dt : dt / ws.dtPrev
      );
      for (let k = 0; k < count; k++) {
        const c = list[k];
        q[c] = ws.prevQ[c] * scale;
      }
      for (let k = 0; k < count; k++) {
        const c = list[k];
        r[c] -=
          diag[c] * q[c] +
          ai[c] * q[c + n] +
          ai[c - n] * q[c - n] +
          aj[c] * q[c + 1] +
          aj[c - 1] * q[c - 1];
      }
    }
    // A cell whose every neighbour is solid has diag 0 above and is left out.
    if (count && maxB > 1e-9) {
      // MIC(0): tau 0.97, safety 0.25, in increasing cell order.
      precon.fill(0);
      for (let k = 0; k < count; k++) {
        const c = list[k];
        const l = c - n;
        const b = c - 1;
        const pl = precon[l];
        const pb = precon[b];
        let e =
          diag[c] -
          (ai[l] * pl) ** 2 -
          (aj[b] * pb) ** 2 -
          0.97 * (ai[l] * aj[l] * pl * pl + aj[b] * ai[b] * pb * pb);
        if (e < 0.25 * diag[c]) e = diag[c];
        precon[c] = 1 / Math.sqrt(e);
      }
      const applyPrecon = () => {
        for (let k = 0; k < count; k++) {
          const c = list[k];
          const l = c - n;
          const b = c - 1;
          w[c] =
            (r[c] - ai[l] * precon[l] * w[l] - aj[b] * precon[b] * w[b]) *
            precon[c];
        }
        for (let k = count - 1; k >= 0; k--) {
          const c = list[k];
          z[c] =
            (w[c] -
              ai[c] * precon[c] * z[c + n] -
              aj[c] * precon[c] * z[c + 1]) *
            precon[c];
        }
      };
      w.fill(0);
      z.fill(0);
      applyPrecon();
      for (let k = 0; k < count; k++) {
        const c = list[k];
        d[c] = z[c];
      }
      let sigma = 0;
      for (let k = 0; k < count; k++) {
        const c = list[k];
        sigma += z[c] * r[c];
      }
      const tol = relTol * maxB;
      let iters = 0;
      for (; iters < maxIters; iters++) {
        let dz = 0;
        for (let k = 0; k < count; k++) {
          const c = list[k];
          const az =
            diag[c] * d[c] +
            ai[c] * d[c + n] +
            ai[c - n] * d[c - n] +
            aj[c] * d[c + 1] +
            aj[c - 1] * d[c - 1];
          z[c] = az;
          dz += az * d[c];
        }
        if (dz === 0) break;
        const alpha = sigma / dz;
        let maxR = 0;
        for (let k = 0; k < count; k++) {
          const c = list[k];
          q[c] += alpha * d[c];
          r[c] -= alpha * z[c];
          if (Math.abs(r[c]) > maxR) maxR = Math.abs(r[c]);
        }
        if (maxR <= tol) {
          iters++;
          break;
        }
        z.fill(0);
        w.fill(0);
        applyPrecon();
        let sigmaNew = 0;
        for (let k = 0; k < count; k++) {
          const c = list[k];
          sigmaNew += z[c] * r[c];
        }
        const beta = sigmaNew / sigma;
        sigma = sigmaNew;
        for (let k = 0; k < count; k++) {
          const c = list[k];
          d[c] = z[c] + beta * d[c];
        }
      }
      this.lastPcgIters = iters;
    }
    if (warm) {
      ws.prevQ.set(q);
      ws.dtPrev = dt;
    }
    // Faces: u[c] sits between c - n and c, v[c] between c - 1 and c.
    for (let i = 1; i < fNumX; i++)
      for (let j = 1; j < fNumY; j++) {
        const c = i * n + j;
        // Air holds no pressure at the surface, which may be nearer than
        // the air cell's centre: a steeper push.
        const across = (a) => {
          const step = q[a] - q[c];
          if (!cut) return step;
          if (cellType[c] === FLUID && cellType[a] === AIR)
            return step / this.surfaceCut(c, a);
          if (cellType[a] === FLUID && cellType[c] === AIR)
            return step / this.surfaceCut(a, c);
          return step;
        };
        if (wu[c] > 0) u[c] += across(c - n);
        if (wv[c] > 0) v[c] += across(c - 1);
      }
    const cp = (this.density * this.h) / dt;
    for (let c = 0; c < N; c++) p[c] = cp * q[c];
  }

  /**
   * Drift compensation, by position only. Particles bunch up where the
   * interpolated velocity is not quite divergence-free. Müller removes the
   * excess inside the main pressure solve, so the outflow becomes part of
   * the velocity FLIP keeps and adds energy every step: still water at 1 cm
   * cells bounced at 10-90 cm/s (rest.cjs). Here a second projection of a
   * zero field toward an outflow of driftK of each cell's excess this step,
   * k (excess / rest) h / dt, only moves the particles, the way Kugelstadt
   * et al. (2019) correct density by position.
   */
  correctDrift(dt, numIters, overRelaxation, driftK) {
    if (!this.cu) {
      this.cu = new Float32Array(this.fNumCells);
      this.cv = new Float32Array(this.fNumCells);
      this.cp = new Float32Array(this.fNumCells);
    }
    const { cu, cv } = this;
    cu.fill(0);
    cv.fill(0);
    const driftScale = (driftK * this.h) / (dt * this.restDensity);
    // Positions only, so a rough solve does: 1e-3 or 15 iterations.
    if (this.solver === "gs")
      this.project(cu, cv, this.cp, numIters, dt, overRelaxation, driftScale);
    else
      this.projectPcg(
        cu,
        cv,
        this.cp,
        dt,
        driftScale,
        15,
        1e-3,
        "drift",
        this.warmStart
      );
    const { pos } = this;
    for (let i = 0; i < this.numParticles; i++) {
      const x = pos[2 * i];
      const y = pos[2 * i + 1];
      const mx = dt * this.sampleFace(cu, 0, x, y);
      const my = dt * this.sampleFace(cv, 1, x, y);
      const k = this.solids.active
        ? Math.min(1, (DRIFT_REACH * this.h) / (Math.hypot(mx, my) + 1e-12))
        : 1;
      pos[2 * i] += k * mx;
      pos[2 * i + 1] += k * my;
    }
    this.handleParticleCollisions();
  }

  /** Whether every cell within two of c, across and up and down, is liquid or solid. */
  deepInside(c) {
    const { cellType, fNumX, fNumY } = this;
    const n = fNumY;
    const i = (c / n) | 0;
    const j = c - i * n;
    for (let di = -2; di <= 2; di++)
      for (let dj = -2; dj <= 2; dj++) {
        if (Math.abs(di) + Math.abs(dj) > 2) continue;
        const ii = i + di;
        const jj = j + dj;
        if (ii < 0 || jj < 0 || ii >= fNumX || jj >= fNumY) continue;
        if (cellType[ii * n + jj] === AIR) return false;
      }
    return true;
  }

  /**
   * Move particles through the last projected grid velocity, by RK2
   * (Bridson, ch. 7). Müller moves each particle by its own velocity, whose
   * FLIP noise is not divergence-free, so the water compresses unless a
   * strong drift correction undoes it. A particle with no liquid face near
   * it, spray in open air, keeps its own velocity.
   */
  advectThroughGrid(dt) {
    const { pos, vel, u, v } = this;
    if (!this.knownU) return; // no projected field yet
    const ku = this.knownU;
    const kv = this.knownV;
    for (let i = 0; i < this.numParticles; i++) {
      const x = pos[2 * i];
      const y = pos[2 * i + 1];
      // Spray the grid did not reach last step flies on its own velocity;
      // moving it with the grid's while gravity built up in its own held
      // it in place as its velocity ran away (trace.cjs).
      if (!this.onGrid[i]) {
        pos[2 * i] = x + dt * vel[2 * i];
        pos[2 * i + 1] = y + dt * vel[2 * i + 1];
        continue;
      }
      const u1 = this.sampleKnown(u, ku, 0, x, y, vel[2 * i]);
      const v1 = this.sampleKnown(v, kv, 1, x, y, vel[2 * i + 1]);
      const mx = x + 0.5 * dt * u1;
      const my = y + 0.5 * dt * v1;
      pos[2 * i] = x + dt * this.sampleKnown(u, ku, 0, mx, my, vel[2 * i]);
      pos[2 * i + 1] =
        y + dt * this.sampleKnown(v, kv, 1, mx, my, vel[2 * i + 1]);
    }
  }

  /** The open faces beside liquid, whose velocity the solve has set. */
  markGood() {
    const { cellType, fNumY: n, goodU, goodV } = this;
    const { wu, wv } = this.solids;
    for (let c = 0; c < this.fNumCells; c++) {
      const liquid = cellType[c] === FLUID;
      goodU[c] = wu[c] > 0 && (liquid || cellType[c - n] === FLUID) ? 1 : 0;
      goodV[c] = wv[c] > 0 && (liquid || cellType[c - 1] === FLUID) ? 1 : 0;
    }
  }

  /**
   * Carry the projected velocity two faces out into the air, each unknown
   * face taking the mean of its known neighbours (Bridson, ch. 4). Without
   * it a particle at the surface sampled only the faces below it, and still
   * water's surface stood 2-5 mm rough instead of 1 (the bench's still
   * scene).
   */
  extrapolateVelocity(layers = 2) {
    const { fNumX, fNumY, solids, wallS } = this;
    const n = fNumY;
    const N = this.fNumCells;
    if (!this.knownU) {
      this.knownU = new Uint8Array(N);
      this.knownV = new Uint8Array(N);
      this.knownTmp = new Uint8Array(N);
    }
    for (let component = 0; component < 2; component++) {
      const f = component === 0 ? this.u : this.v;
      const known = component === 0 ? this.knownU : this.knownV;
      const good = component === 0 ? this.goodU : this.goodV;
      const offset = component === 0 ? n : 1;
      for (let c = 0; c < N; c++) {
        // The tank's walls keep their own; other solids get the water's.
        const wall = wallS[c] === 0 || c < offset || wallS[c - offset] === 0;
        known[c] = wall || good[c] ? 1 : 0;
      }
      const tmp = this.knownTmp;
      for (let layer = 0; layer < layers; layer++) {
        tmp.set(known);
        for (let i = 1; i < fNumX - 1; i++)
          for (let j = 1; j < fNumY - 1; j++) {
            const c = i * n + j;
            if (known[c]) continue;
            let sum = 0;
            let count = 0;
            if (known[c - n]) (sum += f[c - n]), count++;
            if (known[c + n]) (sum += f[c + n]), count++;
            if (known[c - 1]) (sum += f[c - 1]), count++;
            if (known[c + 1]) (sum += f[c + 1]), count++;
            if (count) {
              f[c] = sum / count;
              tmp[c] = 1;
            }
          }
        known.set(tmp);
      }
    }
    if (solids.active) this.slideAlongSolids();
  }

  /**
   * The velocity carried into a solid keeps what runs along it and takes the
   * solid's own across it (Batty et al. 2007), so water beside a slope is
   * neither held nor led into it.
   */
  slideAlongSolids() {
    const { u, v, knownU, knownV, goodU, goodV, h, fNumX, fNumY } = this;
    const { wallS, solids } = this;
    const { wu, wv } = solids;
    const n = fNumY;
    const off = [0, 0];
    const own = [0, 0];
    const todo = [];
    const mean = (f, known, a, b, c, d) => {
      const k = known[a] + known[b] + known[c] + known[d];
      if (k === 0) return 0;
      return (
        (known[a] * f[a] +
          known[b] * f[b] +
          known[c] * f[c] +
          known[d] * f[d]) /
        k
      );
    };
    for (let i = 1; i < fNumX - 1; i++)
      for (let j = 1; j < fNumY - 1; j++) {
        const c = i * n + j;
        if (wu[c] === 0 && knownU[c] && wallS[c - n] > 0) {
          const x = i * h;
          const y = (j + 0.5) * h;
          const w = mean(v, knownV, c, c + 1, c - n, c - n + 1);
          solids.at(x, y, off);
          solids.velocityAt(x, y, own);
          const [nx, ny] = off;
          const across = (u[c] - own[0]) * nx + (w - own[1]) * ny;
          todo.push(0, c, u[c] - across * nx);
        }
        if (wv[c] === 0 && knownV[c] && wallS[c - 1] > 0) {
          const x = (i + 0.5) * h;
          const y = j * h;
          const w = mean(u, knownU, c, c + n, c - 1, c + n - 1);
          solids.at(x, y, off);
          solids.velocityAt(x, y, own);
          const [nx, ny] = off;
          const across = (w - own[0]) * nx + (v[c] - own[1]) * ny;
          todo.push(1, c, v[c] - across * ny);
        }
      }
    for (let k = 0; k < todo.length; k += 3) {
      const c = todo[k + 1];
      if (todo[k] === 0) {
        u[c] = todo[k + 2];
        goodU[c] = 1;
      } else {
        v[c] = todo[k + 2];
        goodV[c] = 1;
      }
    }
  }

  /** Bilinear sample over known faces; with none near, `fallback`. */
  sampleKnown(f, known, component, px, py, fallback) {
    const { fNumX, fNumY, h, invH } = this;
    const n = fNumY;
    const dx = component === 0 ? 0 : 0.5 * h;
    const dy = component === 0 ? 0.5 * h : 0;
    const x = clamp(px, h, (fNumX - 1) * h);
    const y = clamp(py, h, (fNumY - 1) * h);
    const x0 = Math.min(Math.floor((x - dx) * invH), fNumX - 2);
    const tx = (x - dx - x0 * h) * invH;
    const x1 = Math.min(x0 + 1, fNumX - 2);
    const y0 = Math.min(Math.floor((y - dy) * invH), fNumY - 2);
    const ty = (y - dy - y0 * h) * invH;
    const y1 = Math.min(y0 + 1, fNumY - 2);
    const c0 = x0 * n + y0;
    const c1 = x1 * n + y0;
    const c2 = x1 * n + y1;
    const c3 = x0 * n + y1;
    const k0 = known[c0] * (1 - tx) * (1 - ty);
    const k1 = known[c1] * tx * (1 - ty);
    const k2 = known[c2] * tx * ty;
    const k3 = known[c3] * (1 - tx) * ty;
    const w = k0 + k1 + k2 + k3;
    if (w < 0.999)
      return (
        fallback * (1 - w) +
        (w > 0 ? k0 * f[c0] + k1 * f[c1] + k2 * f[c2] + k3 * f[c3] : 0)
      );
    return k0 * f[c0] + k1 * f[c1] + k2 * f[c2] + k3 * f[c3];
  }

  /** Bilinear sample of a face field (0: u, 1: v) over faces next to liquid. */
  sampleFace(f, component, px, py, fallback = 0) {
    const { fNumX, fNumY, h, invH, cellType } = this;
    const n = fNumY;
    const dx = component === 0 ? 0 : 0.5 * h;
    const dy = component === 0 ? 0.5 * h : 0;
    const offset = component === 0 ? n : 1;
    const x = clamp(px, h, (fNumX - 1) * h);
    const y = clamp(py, h, (fNumY - 1) * h);
    const x0 = Math.min(Math.floor((x - dx) * invH), fNumX - 2);
    const tx = (x - dx - x0 * h) * invH;
    const x1 = Math.min(x0 + 1, fNumX - 2);
    const y0 = Math.min(Math.floor((y - dy) * invH), fNumY - 2);
    const ty = (y - dy - y0 * h) * invH;
    const y1 = Math.min(y0 + 1, fNumY - 2);
    const w0 = (1 - tx) * (1 - ty);
    const w1 = tx * (1 - ty);
    const w2 = tx * ty;
    const w3 = (1 - tx) * ty;
    const c0 = x0 * n + y0;
    const c1 = x1 * n + y0;
    const c2 = x1 * n + y1;
    const c3 = x0 * n + y1;
    const k0 = cellType[c0] !== AIR || cellType[c0 - offset] !== AIR ? w0 : 0;
    const k1 = cellType[c1] !== AIR || cellType[c1 - offset] !== AIR ? w1 : 0;
    const k2 = cellType[c2] !== AIR || cellType[c2 - offset] !== AIR ? w2 : 0;
    const k3 = cellType[c3] !== AIR || cellType[c3 - offset] !== AIR ? w3 : 0;
    const sum = k0 * f[c0] + k1 * f[c1] + k2 * f[c2] + k3 * f[c3];
    const wsum = k0 + k1 + k2 + k3;
    return wsum > 0 ? sum / wsum : fallback;
  }

  /** One step of length dt. */
  step(dt, o) {
    const iters = o.pressureIters ?? 50;
    const omega = o.overRelaxation ?? 1.9;
    this.solver = o.solver ?? "pcg";
    this.warmStart = o.warmStart !== false;
    this.pcgTol = o.pcgTol ?? 1e-4;
    this.driftSurface = o.driftSurface ?? true;
    this.driftBand = o.driftBand ?? 0;
    this.wallDensity = o.wallDensity !== false;
    this.cutSurface = o.cutSurface !== false && this.solver === "pcg";
    this.updateSolids(dt);
    const gridAdvect = o.advect === "grid";
    if (gridAdvect) this.advectThroughGrid(dt);
    this.integrateParticles(dt, o.gx ?? 0, o.gy ?? -9.81, !gridAdvect);
    if (o.separate !== false)
      this.pushParticlesApart(o.particleIters ?? 1, o.separation ?? 1);
    this.handleParticleCollisions();
    const apic = o.transfer === "apic";
    this.transferVelocities(true, 0, apic);
    this.updateParticleDensity();
    if (this.cutSurface) this.markSurface();
    if (this.solids.active) this.fillSlivers();
    this.solveIncompressibility(iters, dt, omega);
    if (this.solids.active)
      for (const face of [this.u, this.v])
        for (let c = 0; c < face.length; c++)
          face[c] = clamp(face[c], -SPURT, SPURT);
    const thick = this.stir(dt, o.viscosity ?? 1e-6);
    this.markGood();
    if (gridAdvect) this.extrapolateVelocity();
    this.transferVelocities(
      false,
      (o.flipRatio ?? 0.9) * Math.exp(-20 * thick),
      apic
    );
    if (o.wallFriction !== false && thick === 0)
      this.applyWallFriction(dt, o.viscosity);
    // Drift correction every `driftEvery` steps, at that many times the
    // strength (capped at all the excess), since drift builds up slowly.
    this.stepCount = (this.stepCount || 0) + 1;
    const every = o.driftEvery ?? 4;
    if (o.compensateDrift !== false && this.stepCount % every === 0)
      this.correctDrift(
        dt,
        o.driftIters ?? 20,
        omega,
        Math.min((o.driftK ?? 0.1) * every, 1)
      );
    this.time += dt;
  }

  /**
   * The next step's length: at most `left`, maxDt, and cfl cells of travel.
   * Bridson's bound counts the speed gravity can add over the step too, or
   * water at rest takes a full maxDt step and the projection turns that
   * step's gravity into a jet at the dam face.
   *
   * Past FAST the cells grow to twice as many: a dam let go on Jupiter keeps
   * its height and energy to 2%, in half the steps. Only drops rise less high.
   */
  nextDt(left, o) {
    const g = Math.hypot(o.gx ?? 0, o.gy ?? -9.81);
    const speed = Math.max(this.maxSpeed + Math.sqrt(5 * this.h * g), 1e-6);
    const wall = (0.99 * WALL_STEP * this.h) / Math.max(this.solids.pace, 1e-9);
    return Math.min(
      left,
      wall,
      o.maxDt ?? 1 / 60,
      (Math.max(o.cfl ?? 1, Math.min(speed / FAST, 2)) * this.h) / speed
    );
  }

  /**
   * Advance by `duration` in steps no longer than maxDt and, once the
   * water moves, no longer than cfl cells per step. Returns the step count.
   */
  advance(duration, o) {
    let left = duration;
    let steps = 0;
    while (left > 1e-9) {
      const dt = this.nextDt(left, o);
      this.step(dt, o);
      left -= dt;
      steps++;
      if (o.maxSteps && steps >= o.maxSteps) break;
    }
    return steps;
  }

  /** Liquid area in m², counting each cell as full up to rest density. */
  volume() {
    this.updateParticleDensity();
    let cells = 0;
    const rest = this.restDensity;
    for (let c = 0; c < this.fNumCells; c++)
      cells += Math.min(this.particleDensity[c] / rest, 1);
    return cells * this.h * this.h;
  }

  /**
   * The dam-break front: the right edge of the last cell below yMax that is
   * at least half full, as the LBM check reads it (phi >= 0.5). A lone
   * particle ahead of the water does not count.
   */
  front(yMax) {
    this.updateParticleDensity();
    const { h, fNumX, fNumY } = this;
    const n = fNumY;
    const rows = Math.max(1, Math.floor(yMax / h));
    const half = 0.5 * this.restDensity;
    for (let i = fNumX - 2; i >= 1; i--)
      for (let j = 1; j < Math.min(rows, fNumY); j++)
        if (this.particleDensity[i * n + j] >= half) return (i + 1) * h;
    return h;
  }

  /** Height of the surface over x, from where the density falls to half. */
  surfaceAt(x) {
    const { h, fNumY } = this;
    const n = fNumY;
    const i = clamp(Math.floor(x / h), 1, this.fNumX - 2);
    const half = 0.5 * this.restDensity;
    const d = this.particleDensity;
    for (let j = fNumY - 2; j >= 1; j--) {
      const below = d[i * n + j];
      if (below >= half) {
        const above = d[i * n + j + 1];
        const t = (below - half) / Math.max(below - above, 1e-9);
        return (j + 0.5 + Math.min(t, 1)) * h;
      }
    }
    return h;
  }
}

function clamp(x, lo, hi) {
  return x < lo ? lo : x > hi ? hi : x;
}

FlipFluid.FLUID = FLUID;
FlipFluid.AIR = AIR;
FlipFluid.SOLID = SOLID;
