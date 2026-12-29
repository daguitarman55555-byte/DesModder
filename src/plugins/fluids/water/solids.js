/**
 * What stands in the water: shapes from the graph and the disc, as one signed
 * distance on the corners of the solver's cells, metres, negative inside.
 * From it comes how much of each cell's face is open (Batty, Bertails &
 * Bridson 2007), so water runs along a slope instead of down its steps.
 *
 * A shape that changes moves there instead of jumping: every corner's
 * distance goes to its new value, and how fast it falls is how fast the
 * surface there comes on.
 */

import { Morph } from "./morph.js";

/** Distances further than this many cells are all the same to the water. */
const FAR = 8;
/** What is nearer to a surface than this, in cells, tells how it moves. */
const NEAR = 3;
/** Half of a curve's thickness as a wall, in cells: thinner ones leak. */
const HALF_WALL = 1;
/** How soon a shape is where the graph has it: a frame, in seconds of water. */
const CATCH_UP = 1 / 60;
/**
 * Nothing moves faster than this, metres a second. A slider plays by the
 * clock on the wall, and water in slow motion would take it for a bullet.
 */
const FASTEST = 3;
/** The furthest a wall is taken along whole, in cells; else it dissolves. */
const WHOLE = 4;
/**
 * The soonest a shape gets anywhere, seconds of water. Desmos rounds a slider,
 * and in slow motion a picture is half a millisecond after the last: a tenth
 * of a millimetre too far was 20 cm/s too fast, and drove jets of 5 m/s.
 */
export const SMOOTH = 1 / 240;
/** A face less open than this is shut. */
const SHUT = 0.01;
/**
 * The most a shape moves in a step, in cells. Under a wall's half, less the
 * half cell where a corner grid cannot tell its sides: at 0.8 it leaked at 5 mm.
 */
export const WALL_STEP = 0.5;
/** And a filled shape at least twice as thick, which nothing passes through. */
const FILL_STEP = 1;

/** Eight by eight places about a corner, and what each counts. */
const TENT_X = Float64Array.from({ length: 64 }, (_, k) => ((k & 7) - 3.5) / 4);
const TENT_Y = Float64Array.from(
  { length: 64 },
  (_, k) => ((k >> 3) - 3.5) / 4
);
const TENT = TENT_X.map(
  (x, k) => (1 - Math.abs(x)) * (1 - Math.abs(TENT_Y[k]))
);

export class Solids {
  constructor(fNumX, fNumY, h) {
    this.nx = fNumX;
    this.ny = fNumY;
    this.h = h;
    const cells = fNumX * fNumY;
    const field = () => new Float32Array(cells);
    /** The shapes' distance now, by corner: the nearer of the two below. */
    this.shape = field().fill(FAR * h);
    // Filled shapes and thin walls: where from, where to and where between.
    const pair = () => ({
      fill: field().fill(FAR * h),
      wall: field().fill(FAR * h),
    });
    this.from = pair();
    this.to = pair();
    this.now = pair();
    this.gone = 1;
    /** The time all of the way takes, seconds of water. */
    this.over = CATCH_UP;
    /** The number of the shapes come from, and of those gone to. */
    this.number = { from: 0, to: 0 };
    /** Counts the shapes' changes, for whoever draws them. */
    this.drawn = 0;
    this.far = { fill: 0, wall: 0 };
    /** The most a filled shape goes in a step, in cells. */
    this.stride = WALL_STEP;
    this.speed = field();
    this.hasShape = false;
    this.moving = false;
    /** With the disc: distance and velocity, by corner. */
    this.d = field();
    this.vx = field();
    this.vy = field();
    /** Open share of the face left of, and below, each cell. */
    this.wu = field();
    this.wv = field();
    /** Velocity of what shuts the rest of those faces. */
    this.su = field();
    this.sv = field();
    /** Open share of what the particles around spread over a cell. */
    this.open = field().fill(1);
    this.active = false;
    /** Whether faces are to be told of with nothing in the tank too. */
    this.always = false;
    this.version = 0;
    this.walls();
  }

  /** The tank alone. */
  walls() {
    const { nx, ny, wu, wv } = this;
    for (let i = 0; i < nx; i++)
      for (let j = 0; j < ny; j++) {
        const inside = i > 0 && j > 0 && i < nx - 1 && j < ny - 1;
        wu[i * ny + j] = inside && i > 1 ? 1 : 0;
        wv[i * ny + j] = inside && j > 1 ? 1 : 0;
      }
    this.su.fill(0);
    this.sv.fill(0);
    this.open.fill(1);
  }

  /**
   * Where the shapes are to be `over` seconds from now; `at once` for a
   * scene's start.
   */
  aim(shapes, atOnce = false, over = CATCH_UP) {
    const to = rasterize(shapes, this);
    let fresh = atOnce;
    // The same curve sampled again for another view of the paper is not. In
    // the same view the least move counts: saved up, it came as a blow.
    const view = String(shapes.seen);
    const least = view === this.view ? 1e-4 : 0.05;
    this.view = view;
    for (const kind of ["fill", "wall"])
      fresh ||=
        furthest(to[kind], this.to[kind], NEAR * this.h) > least * this.h;
    const { number = this.number.to } = shapes;
    if (atOnce) this.number.from = number;
    else if (fresh) this.number.from = this.reached;
    this.number.to = number;
    if (!fresh) return;
    const { from, now, h } = this;
    const begun = this.lines(this.gone);
    for (const kind of ["fill", "wall"]) {
      from[kind].set(atOnce ? to[kind] : now[kind]);
      this.far[kind] = furthest(to[kind], from[kind], NEAR * h);
    }
    this.to = to;
    this.over = Math.max(over, SMOOTH);
    const thick = shapes.fills.every((p) => thickness(p) > 2 * FILL_STEP * h);
    this.stride = thick ? FILL_STEP : WALL_STEP;
    this.shapes = shapes;
    const apart = Math.max(this.far.fill, this.far.wall);
    this.morph =
      atOnce || !begun
        ? undefined
        : Morph.between(begun, shapes, Math.max(2 * apart, 2 * h));
    this.still = undefined;
    /** What goes and what comes, where that is not all: by distance alone. */
    this.odd = undefined;
    if (this.morph) {
      const { still } = this.morph;
      if (still.fills.length + still.walls.length > 0)
        this.still = rasterize({ ...still, seen: shapes.seen }, this);
      const { leaves, comes } = this.morph;
      if (comes) this.odd = [leaves, comes].map((s) => rasterize(s, this));
    }
    this.gone = 0;
  }

  /** The shapes' own outlines this much of the way, if they are known. */
  lines(gone) {
    const { morph, shapes } = this;
    if (gone >= 1 || !shapes) return shapes;
    if (!morph) return undefined;
    const { fills, walls } = morph.at(gone);
    const { still } = morph;
    // In the order they come in, or none would find its own again.
    const order = (kind, moved) => {
      let m = 0;
      return shapes[kind].map((b) =>
        still[kind].includes(b) || morph.comes?.[kind].includes(b)
          ? b
          : moved[m++]
      );
    };
    return {
      fills: order("fills", fills),
      walls: order("walls", walls),
      names: shapes.names,
    };
  }

  /** Seconds until they are there. */
  get left() {
    return Math.max((1 - this.gone) * this.over, 1e-5);
  }

  /**
   * How fast they go, metres a second, for the longest step: as fast as a wall
   * that has to be watched as closely.
   */
  get pace() {
    if (this.gone >= 1) return 0;
    const { most, way } = this;
    return Math.min(most / this.over, (FASTEST * most) / way);
  }
  /** The furthest anything still goes, metres. */
  get way() {
    return Math.max(this.far.fill, this.far.wall, 1e-9);
  }
  /** The same, as far as a wall that takes as many steps. */
  get most() {
    const { fill, wall } = this.far;
    return Math.max((fill * WALL_STEP) / this.stride, wall, 1e-9);
  }

  /** The number of the shapes now, and between two on the way from one. */
  get reached() {
    const { from, to } = this.number;
    return from + (to - from) * Math.min(1, this.gone);
  }

  /** Both distances of every corner, for whoever draws the water. */
  both() {
    const { fill, wall } = this.now;
    const out = new Float32Array(2 * fill.length);
    for (let c = 0; c < fill.length; c++) {
      out[2 * c] = fill[c];
      out[2 * c + 1] = wall[c];
    }
    return out;
  }

  /** Moves everything on by dt and measures the faces, where any did move. */
  update(dt, disc) {
    let moved = false;
    if (this.gone < 1 || this.moving) {
      this.advance(dt);
      moved = true;
    }
    if (disc.active || this.hadDisc || this.always !== this.hadAlways)
      moved = true;
    this.hadAlways = this.always;
    this.hadDisc = disc.active;
    if (!moved) return;
    this.version++;
    const active = disc.active || this.hasShape || this.always;
    if (!active) {
      if (this.active) this.walls();
      this.active = false;
      return;
    }
    this.active = true;
    this.compose(disc);
    this.measure();
  }

  /** Takes the shapes a step nearer to where they are going. */
  advance(dt) {
    const { h, shape, speed, from, to, now, far, way } = this;
    this.moving = this.gone < 1;
    // Less than a wall's half a step (nextDt sees to it that this is enough),
    // or it passes over particles.
    const step = Math.min((WALL_STEP * h) / this.most, (FASTEST * dt) / way);
    this.gone = Math.min(1, this.gone + Math.min(dt / this.over, step));
    if (this.gone > 1 - 1e-6) this.gone = 1;
    const { gone } = this;
    const near = NEAR * h;
    let least = Infinity;
    let thin = 0;
    let a = from;
    let b = to;
    let mix = gone;
    if (this.morph && gone < 1) ({ a, b, mix } = this.between(way));
    else if (far.wall < WHOLE * h)
      // Half way between two places a thin wall is in neither: what the two
      // leave of it there is made up for.
      thin = Math.min(gone, 1 - gone) * far.wall;
    const [fillA, wallA, fillB, wallB] = [a.fill, a.wall, b.fill, b.wall];
    const [fills, walls, fill0, wall0] = [
      now.fill,
      now.wall,
      from.fill,
      from.wall,
    ];
    const { length } = shape;
    const morphs = this.morph !== undefined;
    for (let c = 0; c < length; c++) {
      const fill = fillA[c] + mix * (fillB[c] - fillA[c]);
      const wall = wallA[c] + mix * (wallB[c] - wallA[c]) - thin;
      fills[c] = fill;
      walls[c] = wall;
      const d = fill < wall ? fill : wall;
      // What was not there before did not come from anywhere: it has no speed.
      const came =
        fill0[c] < near || wall0[c] < near || (morphs && !this.isOdd(c, d));
      speed[c] = came ? (shape[c] - d) / dt : 0;
      shape[c] = d;
      if (d < least) least = d;
    }
    this.hasShape = least < 0;
    this.drawn++;
  }

  /** Whether what is nearest here is only just coming, or going. */
  isOdd(c, d) {
    const { odd, gone } = this;
    if (!odd) return false;
    const [a, b] = odd;
    const fill = a.fill[c] + gone * (b.fill[c] - a.fill[c]);
    const wall = a.wall[c] + gone * (b.wall[c] - a.wall[c]);
    return Math.min(fill, wall) <= d + 0.1 * this.h;
  }

  /**
   * The distances just before and after where a morph is now. Its outlines are
   * drawn only a cell of travel apart: between two so near, their distances
   * half mixed have their edge where the outline has, walls' too, being a cell
   * to either side. Drawn at every step it was most of what a step cost.
   */
  between(way) {
    const { from, to, gone, morph, still, odd, h } = this;
    const count = Math.ceil(way / h - 1e-6);
    const at = (k) => {
      if (k === 0) return from;
      if (k >= count) return to;
      const seen = this.shapes.seen;
      const drawn = rasterize({ ...morph.at(k / count), seen }, this, 1);
      if (still)
        for (let c = 0; c < drawn.fill.length; c++) {
          drawn.fill[c] = Math.min(drawn.fill[c], still.fill[c]);
          drawn.wall[c] = Math.min(drawn.wall[c], still.wall[c]);
        }
      if (odd)
        for (const kind of ["fill", "wall"]) {
          const [d, a, b] = [drawn[kind], odd[0][kind], odd[1][kind]];
          for (let c = 0; c < d.length; c++)
            d[c] = Math.min(d[c], a[c] + (k / count) * (b[c] - a[c]));
        }
      return drawn;
    };
    const k = Math.min(count - 1, Math.floor(gone * count));
    const had = this.stage?.morph === morph ? this.stage : undefined;
    if (had?.k !== k)
      this.stage = {
        morph,
        k,
        a: had?.k === k - 1 ? had.b : at(k),
        b: at(k + 1),
      };
    return { ...this.stage, mix: gone * count - k };
  }

  compose(disc) {
    const { nx, ny, h, shape, speed, d, vx, vy } = this;
    const cx = disc.x / h;
    const cy = disc.y / h;
    for (let i = 0; i < nx; i++)
      for (let j = 0; j < ny; j++) {
        const c = i * ny + j;
        d[c] = shape[c];
        vx[c] = vy[c] = 0;
        if (speed[c] !== 0) {
          const a = shape[i < nx - 1 ? c + ny : c] - shape[i > 0 ? c - ny : c];
          const b = shape[j < ny - 1 ? c + 1 : c] - shape[j > 0 ? c - 1 : c];
          const l = Math.sqrt(a * a + b * b);
          if (l > 0) {
            vx[c] = (speed[c] * a) / l;
            vy[c] = (speed[c] * b) / l;
          }
        }
        if (!disc.active) continue;
        const e = h * Math.sqrt((i - cx) ** 2 + (j - cy) ** 2) - disc.r;
        if (e >= d[c]) continue;
        d[c] = Math.max(e, -FAR * h);
        vx[c] = disc.vx;
        vy[c] = disc.vy;
      }
  }

  measure() {
    const { nx, ny, d, vx, vy, wu, wv, su, sv, open } = this;
    this.walls();
    const { h } = this;
    const reach = 1.5 * h;
    for (let i = 1; i < nx - 1; i++)
      for (let j = 1; j < ny - 1; j++) {
        const c = i * ny + j;
        // Corners: here, right, above, both.
        const a = d[c];
        const b = d[c + ny];
        const e = d[c + 1];
        const f = d[c + ny + 1];
        // Most of the tank: open, as walls() has left it.
        if (a > reach && b > reach && e > reach && f > reach) continue;
        if (i > 1) {
          wu[c] = share(a, e);
          su[c] = 0.5 * (vx[c] + vx[c + 1]);
        }
        if (j > 1) {
          wv[c] = share(a, b);
          sv[c] = 0.5 * (vy[c] + vy[c + ny]);
        }
        // foldDensity's share: the tent reaches half a cell past the cell.
        const mid = 0.25 * (a + b + e + f);
        if (mid > reach) continue;
        // As far in as this, all of it is.
        if (a < -reach && b < -reach && e < -reach && f < -reach) {
          open[c] = 0.3;
          continue;
        }
        const gx = 0.5 * (b + f - a - e);
        const gy = 0.5 * (e + f - a - b);
        let part = 0;
        for (let k = 0; k < 64; k++)
          if (mid + TENT_X[k] * gx + TENT_Y[k] * gy > 0) part += TENT[k];
        open[c] = Math.max(part / 16, 0.3);
      }
  }

  /** Distance to the nearest solid at a point, and in `out` the way off it. */
  at(x, y, out) {
    const { nx, ny, h, d } = this;
    const gx = Math.min(Math.max(x / h, 0), nx - 1.001);
    const gy = Math.min(Math.max(y / h, 0), ny - 1.001);
    const i = Math.floor(gx);
    const j = Math.floor(gy);
    const s = gx - i;
    const t = gy - j;
    const c = i * ny + j;
    const a = d[c];
    const b = d[c + ny];
    const e = d[c + 1];
    const f = d[c + ny + 1];
    const dx = (1 - t) * (b - a) + t * (f - e);
    const dy = (1 - s) * (e - a) + s * (f - b);
    const l = Math.hypot(dx, dy);
    out[0] = l > 0 ? dx / l : 0;
    out[1] = l > 0 ? dy / l : 1;
    return (1 - s) * ((1 - t) * a + t * e) + s * ((1 - t) * b + t * f);
  }

  /** Velocity of the nearest solid at a point, into `out`. */
  velocityAt(x, y, out) {
    const { nx, ny, h, vx, vy } = this;
    const i = Math.min(Math.max(Math.round(x / h), 0), nx - 1);
    const j = Math.min(Math.max(Math.round(y / h), 0), ny - 1);
    out[0] = vx[i * ny + j];
    out[1] = vy[i * ny + j];
  }
}

/** The part of an edge outside the solid, from the distances at its ends. */
function share(a, b) {
  if (a >= 0 && b >= 0) return 1;
  if (a < 0 && b < 0) return 0;
  const open = Math.max(a, b) / Math.abs(a - b);
  return open < SHUT ? 0 : open;
}

/**
 * The most a surface moves between two distances. Looked for near either:
 * further off they are rough, and cut short.
 */
function furthest(a, b, near) {
  let most = 0;
  const { length } = a;
  for (let c = 0; c < length; c++) {
    const [x, y] = [a[c], b[c]];
    const off = x > y ? x - y : y - x;
    if (off <= most) continue;
    if ((x > near || x < -near) && (y > near || y < -near)) continue;
    most = off;
  }
  return most;
}

/**
 * Signed distance on the corners of the grid from filled outlines, and from
 * curves, which stand as thin walls. Metres. What lies outside `seen`, the
 * part of the paper that the graph was sampled for, stays as it was. One round
 * is right to a few hundredths of a cell for two cells about an edge, which is
 * all that a place passed through on the way is asked for.
 */
export function rasterize(
  { fills: fine, walls: thin, seen },
  grid,
  rounds = 2
) {
  const { nx, ny, h } = grid;
  const fills = fine.map((p) => coarser(p, h));
  const walls = thin.map((p) => coarser(p, h));
  const far = FAR * h;
  const empty = () => new Float32Array(nx * ny).fill(far);
  let fill;
  let wall;
  if (fills.length > 0) {
    const inside = new Inside(fills, grid);
    fill = distances(pieces(fills, true, grid, inside), grid, rounds);
    for (let i = 0; i < nx; i++)
      for (let j = 0; j < ny; j++) {
        const c = i * ny + j;
        fill[c] = Math.min(far, fill[c]);
        if (inside.corner(i, j)) fill[c] = -fill[c];
      }
  } else fill = empty();
  if (walls.length > 0) {
    wall = distances(pieces(walls, false, grid), grid, rounds);
    for (let c = 0; c < wall.length; c++)
      wall[c] = Math.min(far, wall[c] - HALF_WALL * h);
  } else wall = empty();
  if (seen)
    for (let i = 0; i < nx; i++)
      for (let j = 0; j < ny; j++) {
        const x = i * h;
        const y = j * h;
        if (x >= seen[0] && y >= seen[1] && x <= seen[2] && y <= seen[3])
          continue;
        const c = i * ny + j;
        fill[c] = grid.to.fill[c];
        wall[c] = grid.to.wall[c];
      }
  return { fill, wall };
}

/**
 * An outline in as few points as the grid can tell apart. Desmos has some seven
 * to a cell, and each costs as much as a long piece. Points go that lie within
 * a two hundred and fiftieth of a cell of the way past them, in pieces up to two cells.
 */
export function coarser(p, h) {
  const count = p.length >> 1;
  const out = [];
  const longest = (2 * h) ** 2;
  const most = 0.004 * h;
  let x = NaN;
  let y = NaN;
  // The two ways out of the last point kept between which all since then are
  // passed near enough.
  let [lx, ly, rx, ry] = [0, 0, 0, 0];
  let open = true;
  for (let k = 0; k < count; k++) {
    const [px, py] = [p[2 * k], p[2 * k + 1]];
    if (k + 1 < count) {
      // NaN, on either side, compares as false, and the point stays.
      const vx = px - x;
      const vy = py - y;
      const ex = p[2 * k + 2] - x;
      const ey = p[2 * k + 3] - y;
      const l = ex * ex + ey * ey;
      const on = ex * vx + ey * vy;
      if (l < longest && on >= 0 && on <= l) {
        const long = Math.sqrt(vx * vx + vy * vy);
        if (long > most) {
          const [nx, ny] = [(-vy * most) / long, (vx * most) / long];
          const [ax, ay, bx, by] = [vx + nx, vy + ny, vx - nx, vy - ny];
          if (open || ax * ly - ay * lx > 0) [lx, ly] = [ax, ay];
          if (open || bx * ry - by * rx < 0) [rx, ry] = [bx, by];
          open = false;
        }
        if (open || (ex * ly - ey * lx >= 0 && ex * ry - ey * rx <= 0))
          continue;
      }
    }
    out.push(px, py);
    [x, y] = [px, py];
    open = true;
  }
  return out;
}

/** Where each outline of several in one list ends: NaN parts them. */
function ends(p) {
  const count = p.length >> 1;
  const next = new Int32Array(count);
  let first = 0;
  for (let k = 0; k < count; k++) {
    if (Number.isNaN(p[2 * k])) {
      next[k] = -1;
      first = k + 1;
    } else if (k + 1 < count && !Number.isNaN(p[2 * k + 2])) next[k] = k + 1;
    else next[k] = first;
  }
  return next;
}

/** Twice the area over the rim: a strip's thickness, and a disc's radius. */
function thickness(p) {
  const next = ends(p);
  let area = 0;
  let rim = 0;
  for (let k = 0; k < next.length; k++) {
    const l = next[k];
    if (l < 0) continue;
    area += p[2 * k] * p[2 * l + 1] - p[2 * l] * p[2 * k + 1];
    rim += Math.hypot(p[2 * l] - p[2 * k], p[2 * l + 1] - p[2 * k + 1]);
  }
  return rim > 0 ? Math.abs(area) / rim : 0;
}

/** Which points of a fine grid lie in any of some closed outlines. */
class Inside {
  constructor(fills, { nx, ny, h }) {
    // Outlines that touch are told from edges by looking on both sides.
    this.fine = fills.length > 1 ? 4 : 1;
    const { fine } = this;
    this.cols = nx * fine;
    this.rows = ny * fine;
    this.step = h / fine;
    this.mask = new Uint8Array(this.cols * this.rows);
    for (const outline of fills) this.add(outline);
  }
  add(p) {
    const { cols, rows, step, mask } = this;
    const count = p.length >> 1;
    const next = ends(p);
    let low = Infinity;
    let high = -Infinity;
    for (let k = 0; k < count; k++) {
      if (next[k] < 0) continue;
      low = Math.min(low, p[2 * k + 1]);
      high = Math.max(high, p[2 * k + 1]);
    }
    const first = Math.max(0, Math.ceil(low / step));
    const last = Math.min(rows - 1, Math.floor(high / step));
    if (!(first <= last)) return;
    const cuts = Array.from({ length: last - first + 1 }, () => []);
    for (let k = 0; k < count; k++) {
      const l = next[k];
      if (l < 0) continue;
      const y0 = p[2 * k + 1] / step;
      const y1 = p[2 * l + 1] / step;
      const x0 = p[2 * k] / step;
      const x1 = p[2 * l] / step;
      const from = Math.max(first, Math.ceil(Math.min(y0, y1)));
      const to = Math.min(last, Math.ceil(Math.max(y0, y1)) - 1);
      for (let j = from; j <= to; j++)
        cuts[j - first].push(x0 + ((j - y0) / (y1 - y0)) * (x1 - x0));
    }
    cuts.forEach((row, j) => {
      row.sort((a, b) => a - b);
      for (let k = 0; k + 1 < row.length; k += 2) {
        const from = Math.max(0, Math.ceil(row[k]));
        const to = Math.min(cols - 1, Math.floor(row[k + 1]));
        for (let i = from; i <= to; i++) mask[(j + first) * cols + i] = 1;
      }
    });
  }
  corner(i, j) {
    return this.mask[j * this.fine * this.cols + i * this.fine] === 1;
  }
  point(x, y) {
    const i = Math.round(x / this.step);
    const j = Math.round(y / this.step);
    return (
      i >= 0 &&
      j >= 0 &&
      i < this.cols &&
      j < this.rows &&
      this.mask[j * this.cols + i] === 1
    );
  }
}

/** The lines in short pieces near the tank: x0, y0, x1, y1 each. */
function pieces(lines, closed, { nx, ny, h }, inside) {
  const out = [];
  const margin = FAR * h;
  const right = nx * h + margin;
  const top = ny * h + margin;
  const longest = 4 * h;
  for (const p of lines) {
    const count = p.length >> 1;
    const next = ends(p);
    for (let k = 0; k < count; k++) {
      const l = next[k];
      // Going back is the closing side, which an open curve has not.
      if (l < 0 || (!closed && l <= k)) continue;
      let x0 = p[2 * k];
      let y0 = p[2 * k + 1];
      const dx = p[2 * l] - x0;
      const dy = p[2 * l + 1] - y0;
      // Only the part of it by the tank (Liang & Barsky).
      let from = 0;
      let to = 1;
      for (const [a, b] of [
        [-dx, x0 + margin],
        [dx, right - x0],
        [-dy, y0 + margin],
        [dy, top - y0],
      ]) {
        if (a === 0) {
          if (b < 0) to = -1;
        } else if (a < 0) from = Math.max(from, b / a);
        else to = Math.min(to, b / a);
      }
      if (!(from <= to)) continue;
      x0 += from * dx;
      y0 += from * dy;
      const ex = (to - from) * dx;
      const ey = (to - from) * dy;
      const length = Math.hypot(ex, ey);
      const parts = Math.max(1, Math.ceil(length / longest));
      for (let m = 0; m < parts; m++) {
        const a = m / parts;
        const b = (m + 1) / parts;
        if (inside?.fine > 1 && length > 0) {
          // An edge with solid on both sides is no edge.
          const x = x0 + 0.5 * (a + b) * ex;
          const y = y0 + 0.5 * (a + b) * ey;
          const sx = (-0.4 * h * ey) / length;
          const sy = (0.4 * h * ex) / length;
          if (inside.point(x + sx, y + sy) && inside.point(x - sx, y - sy))
            continue;
        }
        out.push(x0 + a * ex, y0 + a * ey, x0 + b * ex, y0 + b * ey);
      }
    }
  }
  return new Float32Array(out);
}

/**
 * Each corner's distance to the nearest piece: measured beside each piece, and
 * which piece is nearest handed from corner to corner (Danielsson 1980), as
 * far as FAR. In cells while it works.
 */
function distances(pieces, { nx, ny, h }, rounds) {
  const p = pieces.map((x) => x / h);
  const limit = (FAR + 1) ** 2;
  const best = new Float32Array(nx * ny).fill(limit);
  const near = new Int32Array(nx * ny).fill(-1);
  const count = p.length / 4;
  // Each piece's direction over its length squared, so that nothing divides.
  const along = new Float32Array(2 * count);
  for (let k = 0; k < count; k++) {
    const ex = p[4 * k + 2] - p[4 * k];
    const ey = p[4 * k + 3] - p[4 * k + 1];
    const l2 = ex * ex + ey * ey;
    along[2 * k] = l2 > 0 ? ex / l2 : 0;
    along[2 * k + 1] = l2 > 0 ? ey / l2 : 0;
  }
  const tryAt = (c, i, j, k) => {
    const x = i - p[4 * k];
    const y = j - p[4 * k + 1];
    let t = x * along[2 * k] + y * along[2 * k + 1];
    t = t < 0 ? 0 : t > 1 ? 1 : t;
    const dx = x - t * (p[4 * k + 2] - p[4 * k]);
    const dy = y - t * (p[4 * k + 3] - p[4 * k + 1]);
    const d2 = dx * dx + dy * dy;
    if (d2 < best[c]) {
      best[c] = d2;
      near[c] = k;
    }
  };
  let i0 = nx;
  let i1 = -1;
  let j0 = ny;
  let j1 = -1;
  for (let k = 0; k < count; k++) {
    const x0 = Math.min(p[4 * k], p[4 * k + 2]);
    const x1 = Math.max(p[4 * k], p[4 * k + 2]);
    const y0 = Math.min(p[4 * k + 1], p[4 * k + 3]);
    const y1 = Math.max(p[4 * k + 1], p[4 * k + 3]);
    const a0 = Math.max(0, Math.floor(x0) - 1);
    const a1 = Math.min(nx - 1, Math.ceil(x1) + 1);
    const b0 = Math.max(0, Math.floor(y0) - 1);
    const b1 = Math.min(ny - 1, Math.ceil(y1) + 1);
    if (a0 > a1 || b0 > b1) continue;
    for (let i = a0; i <= a1; i++)
      for (let j = b0; j <= b1; j++) tryAt(i * ny + j, i, j, k);
    i0 = Math.min(i0, a0);
    i1 = Math.max(i1, a1);
    j0 = Math.min(j0, b0);
    j1 = Math.max(j1, b1);
  }
  // Only the part of the tank that anything reaches.
  i0 = Math.max(1, i0 - FAR);
  j0 = Math.max(1, j0 - FAR);
  i1 = Math.min(nx - 2, i1 + FAR);
  j1 = Math.min(ny - 2, j1 + FAR);
  const sweep = (s) => {
    const di = s * ny;
    for (let a = 0; a <= i1 - i0; a++)
      for (let b = 0; b <= j1 - j0; b++) {
        const i = s > 0 ? i0 + a : i1 - a;
        const j = s > 0 ? j0 + b : j1 - b;
        const c = i * ny + j;
        // From the four corners the sweep has been to; most have no news.
        const k0 = near[c - di];
        const k1 = near[c - s];
        const k2 = near[c - di - s];
        const k3 = near[c - di + s];
        if (k0 >= 0 && k0 !== near[c]) tryAt(c, i, j, k0);
        if (k1 >= 0 && k1 !== near[c]) tryAt(c, i, j, k1);
        if (k2 >= 0 && k2 !== k0 && k2 !== near[c]) tryAt(c, i, j, k2);
        if (k3 >= 0 && k3 !== k0 && k3 !== near[c]) tryAt(c, i, j, k3);
      }
  };
  // The outermost corners, which the sweeps read but do not set.
  const rim = () => {
    const from = (i, j, a, b) => {
      const k = near[a * ny + b];
      if (k >= 0) tryAt(i * ny + j, i, j, k);
    };
    for (let i = 0; i < nx; i++) {
      const a = Math.min(nx - 2, Math.max(1, i));
      from(i, 0, a, 1);
      from(i, ny - 1, a, ny - 2);
    }
    for (let j = 0; j < ny; j++) {
      const b = Math.min(ny - 2, Math.max(1, j));
      from(0, j, 1, b);
      from(nx - 1, j, nx - 2, b);
    }
  };
  for (let round = 0; round < rounds && count > 0; round++) {
    sweep(1);
    sweep(-1);
    rim();
  }
  for (let c = 0; c < best.length; c++) best[c] = h * Math.sqrt(best[c]);
  return best;
}
