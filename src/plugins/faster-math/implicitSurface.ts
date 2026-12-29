/**
 * The surface where f(x, y, z) = 0, or the edge of where f > 0.
 *
 * Desmos cuts the box into 50 × 50 × 50 small cubes, works out f at their
 * corners and middles, 257,000 times in all, and cuts each cube into 12
 * pieces with four corners. Where f changes sign along an edge it looks for
 * the exact place, and joins those places to triangles.
 *
 * The same is done here, step for step and in the same order, so the surface
 * is the same to the last digit. Two things make it quicker. Blocks of cubes
 * in which f is proven to keep its sign are not looked into (certainSign.ts):
 * most of the box is empty. And all is kept in flat blocks of numbers instead
 * of small arrays and objects.
 */
import type { CertainSign3 } from "./certainSign";
import { between, finish, longer } from "./surfaceMesh";

type Fn = (x: number, y: number, z: number) => number;
interface Range {
  min: number;
  max: number;
  width: number;
}
interface Box {
  xmin: number;
  xmax: number;
  ymin: number;
  ymax: number;
  zmin: number;
  zmax: number;
}

/** Desmos's object for one such surface: its own names. */
export interface Surface {
  f: Fn;
  gradient?: (x: number, y: number, z: number) => number[];
  isInequality?: boolean;
  sampleBounds?: Box | null;
  x: Range;
  y: Range;
  z: Range;
  gridsize: number;
  size: { x: number; y: number; z: number };
}

/** The six edges of each of the 12 pieces of a cube. */
const PIECE_EDGES = Uint8Array.of(
  ...[1, 2, 4, 21, 20, 18],
  ...[0, 1, 3, 20, 19, 18],
  ...[2, 6, 7, 25, 21, 18],
  ...[5, 6, 8, 25, 22, 18],
  ...[5, 9, 11, 23, 22, 18],
  ...[0, 9, 10, 23, 19, 18],
  ...[10, 12, 14, 24, 23, 19],
  ...[3, 12, 13, 24, 20, 19],
  ...[4, 13, 15, 24, 21, 20],
  ...[15, 7, 16, 25, 24, 21],
  ...[11, 17, 14, 24, 23, 22],
  ...[17, 8, 16, 25, 24, 22]
);
/** The four corners of each piece. Corner 8 is the middle of the cube. */
const PIECE_CORNERS = Uint8Array.of(
  ...[0, 2, 3, 8, 0, 1, 2, 8, 0, 3, 7, 8, 0, 4, 7, 8],
  ...[0, 4, 5, 8, 0, 1, 5, 8, 1, 5, 6, 8, 1, 2, 6, 8],
  ...[2, 3, 6, 8, 3, 6, 7, 8, 4, 5, 6, 8, 4, 6, 7, 8]
);
/** The edges of a piece that end at its first, second, … corner. */
const AT_CORNER = [35, 21, 14, 56];
/** The two ends of each of the 26 edges. */
const ENDS = Uint8Array.of(
  ...[0, 1, 0, 2, 0, 3, 1, 2, 2, 3, 0, 4, 0, 7, 3, 7, 4, 7, 0, 5, 1, 5, 4, 5],
  ...[1, 6, 2, 6, 5, 6, 3, 6, 6, 7, 4, 6, 0, 8, 1, 8, 2, 8, 3, 8, 4, 8, 5, 8],
  ...[6, 8, 7, 8]
);
/** The two ends of each edge, as bits. */
const BOTH_ENDS = Int32Array.from(
  { length: 26 },
  (_, r) => (1 << ENDS[2 * r]) | (1 << ENDS[2 * r + 1])
);
const CORNERS = [
  ...[0, 0, 0, 0, 1, 0, 1, 1, 0, 1, 0, 0, 0, 0, 1, 0, 1, 1, 1, 1, 1, 1, 0, 1],
  ...[0.5, 0.5, 0.5],
];
/** How near 0 is near enough, of the smaller value at the ends … */
const SMALL = 2 ** -6;
/** … and how near the right place, of the edge. Desmos comes within 2^-8. */
const NEAR = 2 ** -9;
/** Blocks are halved down to this many cubes a side. */
const SMALLEST = 3;

/** Which cubes to look at, or undefined if it has no surface to look at. */
function cubesInside(s: Surface) {
  const n = s.gridsize;
  const b = s.sampleBounds;
  if (!b) return [0, n - 1, 0, n - 1, 0, n - 1];
  const out: number[] = [];
  const clamp = (v: number, a: number, c: number) =>
    Math.min(Math.max(v, a), c);
  for (const [low, high, r] of [
    [b.xmin, b.xmax, s.x],
    [b.ymin, b.ymax, s.y],
    [b.zmin, b.zmax, s.z],
  ] as const) {
    const w = r.width / n;
    if (!isFinite(low) || !isFinite(high) || !isFinite(w) || w <= 0) {
      out.push(0, n - 1);
      continue;
    }
    const [i, j] = [clamp(low, r.min, r.max), clamp(high, r.min, r.max)];
    if (i > j) return undefined;
    out.push(clamp(Math.floor((i - r.min) / w), 0, n - 1));
    out.push(clamp(Math.ceil((j - r.min) / w), 0, n - 1));
  }
  return out;
}

/** Corners to make room for: about as many as the last surface had. */
let room = 4096;

class Tracer {
  private readonly f: Fn;
  private readonly n: number;
  private readonly inequality: boolean;
  private readonly x0: number;
  private readonly y0: number;
  private readonly z0: number;
  private readonly sx: number;
  private readonly sy: number;
  private readonly sz: number;

  /** Corners found so far, numbered from 1. */
  private count = 0;
  private P = new Float64Array(3 * room);
  private M = new Float64Array(3 * room);
  private uvs = new Float64Array(2 * room);
  /** Whether each normal is the slope of f, not that of its triangles. */
  private own = new Uint8Array(room);
  private allOwn = true;
  private faces = new Uint32Array(6 * room);
  private used = 0;

  /** f at the 9 corners of a cube, and where they are. */
  private readonly F = new Float64Array(9);
  private readonly C = new Float64Array(27);
  /** What is on each edge: a change of sign, and an end of where f is. */
  private readonly signs = new Int32Array(26);
  private readonly ends = new Int32Array(26);
  /** The same for edges that the next cubes share. */
  private readonly face = new Int32Array(6);
  /** Which corners of a layer to work out f at. */
  private readonly need: Uint8Array;
  private readonly strip: Int32Array;
  private readonly sheet: Int32Array;
  /** Where a search ended. */
  private hx = 0;
  private hy = 0;
  private hz = 0;
  /** Corners of a piece's triangles. */
  private readonly one = new Int32Array(16);
  private readonly two = new Int32Array(16);

  constructor(private readonly s: Surface) {
    this.f = s.f;
    this.n = s.gridsize;
    this.inequality = !!s.isInequality;
    [this.x0, this.y0, this.z0] = [s.x.min, s.y.min, s.z.min];
    [this.sx, this.sy, this.sz] = [s.size.x, s.size.y, s.size.z];
    this.need = new Uint8Array((this.n + 1) * (this.n + 1));
    this.strip = new Int32Array(6 * (this.n + 2));
    this.sheet = new Int32Array(6 * (this.n + 2) * (this.n + 2));
  }

  /** Marks every cube that is not proven to be empty. */
  private open(certain: CertainSign3 | undefined, range: number[]) {
    const { n, x0, y0, z0, sx, sy, sz } = this;
    const live = new Uint8Array(n * n * n);
    if (!certain) return live.fill(1);
    // A little more than the block, for the rounding of its corners.
    const e = 1e-12;
    const [ex, ey, ez] = [this.s.x, this.s.y, this.s.z].map(
      (r) => e * (Math.abs(r.min) + Math.abs(r.max))
    );
    let asked = 0;
    let proven = 0;
    const look = (
      i0: number,
      i1: number,
      j0: number,
      j1: number,
      k0: number,
      k1: number
    ) => {
      // Where hardly any block is proven empty, asking on costs only time.
      const pays = ++asked < 400 || 12 * proven > asked;
      const sign = !pays
        ? 0
        : certain(
            x0 + i0 * sx - ex,
            x0 + i1 * sx + ex,
            y0 + j0 * sy - ey,
            y0 + j1 * sy + ey,
            z0 + k0 * sz - ez,
            z0 + k1 * sz + ez
          );
      if (sign !== 0) {
        proven++;
        return;
      }
      const [a, b, c] = [i1 - i0, j1 - j0, k1 - k0];
      const most = Math.max(a, b, c);
      if (most <= SMALLEST || !pays) {
        for (let k = k0; k < k1; k++)
          for (let j = j0; j < j1; j++) {
            const row = (k * n + j) * n;
            live.fill(1, row + i0, row + i1);
          }
        return;
      }
      if (a === most) {
        const m = (i0 + i1) >> 1;
        look(i0, m, j0, j1, k0, k1);
        look(m, i1, j0, j1, k0, k1);
      } else if (b === most) {
        const m = (j0 + j1) >> 1;
        look(i0, i1, j0, m, k0, k1);
        look(i0, i1, m, j1, k0, k1);
      } else {
        const m = (k0 + k1) >> 1;
        look(i0, i1, j0, j1, k0, m);
        look(i0, i1, j0, j1, m, k1);
      }
    };
    const [a, b, c, d, g, h] = range;
    look(a, b + 1, c, d + 1, g, h + 1);
    return live;
  }

  run(certain: CertainSign3 | undefined) {
    const range = cubesInside(this.s);
    if (range) this.look(range, this.open(certain, range));
    const { P, M, uvs, own, count } = this;
    if (!this.allOwn)
      for (let i = 0; i < count; i++) {
        if (own[i]) continue;
        const [x, y, z] = [M[3 * i], M[3 * i + 1], M[3 * i + 2]];
        const size = Math.sqrt(x * x + y * y + z * z);
        M[3 * i] = x / size;
        M[3 * i + 1] = y / size;
        M[3 * i + 2] = z / size;
      }
    room = Math.min(Math.max(4096, Math.ceil(1.1 * count)), 500_000);
    const faces = this.faces.subarray(0, this.used);
    return finish(P, M, uvs, new Float64Array(0), 0, faces, count, 0.7);
  }

  /** f on layer k of the corners, wherever a cube next to it is looked at. */
  private layer(
    k: number,
    range: number[],
    live: Uint8Array,
    to: Float64Array
  ) {
    const [i0, i1, j0, j1, k0, k1] = range;
    const { n, f, need, x0, y0, sx, sy } = this;
    const row = n + 1;
    need.fill(0);
    for (let c = Math.max(k - 1, k0); c <= Math.min(k, k1); c++)
      for (let j = j0; j <= j1; j++) {
        const cubes = (c * n + j) * n;
        const at = j * row;
        for (let i = i0; i <= i1; i++)
          if (live[cubes + i] !== 0)
            need[at + i] =
              need[at + i + 1] =
              need[at + i + row] =
              need[at + i + row + 1] =
                1;
      }
    const z = this.z0 + k * this.sz;
    for (let j = j0; j <= j1 + 1; j++) {
      const y = y0 + j * sy;
      for (let i = i0; i <= i1 + 1; i++)
        if (need[j * row + i] !== 0) to[j * row + i] = f(x0 + i * sx, y, z);
    }
  }

  private look(range: number[], live: Uint8Array) {
    const [i0, i1, j0, j1, k0, k1] = range;
    const { n, f, F, C, x0, y0, z0, sx, sy, sz } = this;
    const row = n + 1;
    const [cx, cy, cz] = [x0 + sx / 2, y0 + sy / 2, z0 + sz / 2];
    let below = new Float64Array(row * row);
    let above = new Float64Array(row * row);
    if (k0 <= k1) this.layer(k0, range, live, above);
    for (let k = k0; k <= k1; k++) {
      [below, above] = [above, below];
      this.layer(k + 1, range, live, above);
      for (let j = j0; j <= j1; j++)
        for (let i = i0; i <= i1; i++) {
          if (live[(k * n + j) * n + i] === 0) continue;
          const at = j * row + i;
          F[0] = below[at];
          F[1] = below[at + row];
          F[2] = below[at + row + 1];
          F[3] = below[at + 1];
          F[4] = above[at];
          F[5] = above[at + row];
          F[6] = above[at + row + 1];
          F[7] = above[at + 1];
          F[8] = f(cx + i * sx, cy + j * sy, cz + k * sz);
          let up = 0;
          let down = 0;
          let real = 0;
          for (let r = 0; r < 9; r++) {
            const v = F[r];
            if (v > 0) up |= 1 << r;
            else if (v < 0) down |= 1 << r;
            if (isFinite(v)) real |= 1 << r;
          }
          // Nothing is on any edge, also not on those that others share.
          if (up === 511 || down === 511 || real === 0) continue;
          let maybe = 0;
          for (let r = 0; r < 26; r++) {
            const both = BOTH_ENDS[r];
            if (
              (up & both) !== both &&
              (down & both) !== both &&
              (real & both) !== 0
            )
              maybe |= 1 << r;
          }
          if (maybe === 0) continue;
          for (let t = 0; t < 27; t += 3) {
            C[t] = x0 + (i + CORNERS[t]) * sx;
            C[t + 1] = y0 + (j + CORNERS[t + 1]) * sy;
            C[t + 2] = z0 + (k + CORNERS[t + 2]) * sz;
          }
          // Finite, and not above or below 0.
          const zero = (real & ~(up | down)) !== 0;
          const crosses = this.setEdges(i, j, k, maybe, range) || zero;
          this.saveEdges(i, j, k, range);
          if (crosses) this.triangles();
        }
    }
  }

  private setEdges(
    i: number,
    j: number,
    k: number,
    maybe: number,
    range: number[]
  ) {
    const [i0, , j0, , k0] = range;
    const { n, signs, ends, strip, sheet, face } = this;
    const s = 6 * (i * (n + 1) + j);
    const a = 6 * ((i + 1) * (n + 1) + j);
    const c = s + 6;
    let known = 0;
    const take = (l: number, from: Int32Array, at: number) => {
      signs[l] = from[at];
      ends[l] = from[at + 1];
      known |= 1 << l;
    };
    if (k > k0) {
      take(0, sheet, s);
      take(1, sheet, s + 2);
      take(2, sheet, s + 4);
      take(3, sheet, c + 4);
      take(4, sheet, a);
    }
    if (j > j0) {
      take(5, strip, 6 * i);
      take(6, strip, 6 * i + 2);
      take(7, strip, 6 * i + 6);
      take(8, strip, 6 * i + 4);
      if (k === k0) take(2, sheet, s + 4);
    }
    if (i > i0) {
      take(9, face, 0);
      take(10, face, 2);
      take(11, face, 4);
      if (k === k0) take(0, sheet, s);
      if (j === j0) take(5, strip, 6 * i);
    }
    let crosses = false;
    for (let l = 0; l < 26; l++) {
      if (((maybe >> l) & 1) === 0) signs[l] = ends[l] = 0;
      else {
        if (((known >> l) & 1) === 0) this.search(l);
        if (signs[l] !== 0 || ends[l] !== 0) crosses = true;
      }
    }
    return crosses;
  }

  private saveEdges(
    i: number,
    j: number,
    k: number,
    [, i1, j0, j1, k0, k1]: number[]
  ) {
    const { n, signs, ends, strip, sheet, face } = this;
    const s = 6 * (i * (n + 1) + j);
    const a = 6 * ((i + 1) * (n + 1) + j);
    const put = (to: Int32Array, at: number, l: number) => {
      to[at] = signs[l];
      to[at + 1] = ends[l];
    };
    if (k < k1) {
      put(sheet, s, 11);
      put(sheet, s + 2, 17);
      put(sheet, s + 4, 8);
    }
    if (j < j1) {
      put(strip, 6 * i, 10);
      put(strip, 6 * i + 2, 12);
      put(strip, 6 * i + 4, 14);
    }
    if (i < i1) {
      put(face, 0, 15);
      put(face, 2, 13);
      put(face, 4, 16);
    }
    if (k === k0) {
      put(sheet, s + 6 + 4, 3);
      put(sheet, a, 4);
    }
    if (j === j0) put(strip, 6 * i + 6, 7);
    if (j === j1) put(sheet, s + 6 + 4, 14);
    if (i === i1) {
      put(sheet, a, 16);
      put(strip, 6 * i + 6, 13);
    }
  }

  /** Looks along edge l for where f changes sign, or ends. */
  private search(l: number) {
    const { F, C, f, signs, ends } = this;
    signs[l] = ends[l] = 0;
    let [r, t] = [ENDS[2 * l], ENDS[2 * l + 1]];
    let [a, b] = [F[r], F[t]];
    if (a === 0 || b === 0) return;
    if (!isFinite(a)) {
      [a, b] = [b, a];
      [r, t] = [t, r];
    }
    // From a place where f has a value, a, to the other end.
    let px = C[3 * r];
    let py = C[3 * r + 1];
    let pz = C[3 * r + 2];
    let qx = C[3 * t];
    let qy = C[3 * t + 1];
    let qz = C[3 * t + 2];
    let left = 100;
    if (!isFinite(b))
      for (;;) {
        const x = between(px, qx, 0.5);
        const y = between(py, qy, 0.5);
        const z = between(pz, qz, 0.5);
        const v = f(x, y, z);
        if (v === 0) {
          signs[l] = this.addSloped(x, y, z);
          return;
        }
        if (!isFinite(v)) [qx, qy, qz] = [x, y, z];
        else if (a < 0 === v < 0) {
          [px, py, pz] = [x, y, z];
          a = v;
        } else if (!this.inequality || a > 0) {
          [qx, qy, qz] = [x, y, z];
          b = v;
          break;
        } else {
          // f goes from below 0 to above it, and then ends.
          const has = this.halve(x, y, z, px, py, pz, v, a, left);
          const [hx, hy, hz] = [this.hx, this.hy, this.hz];
          const ended = this.lastPlace(x, y, z, qx, qy, qz, left);
          const [ix, iy, iz] = [this.hx, this.hy, this.hz];
          if (has) signs[l] = this.addSloped(hx, hy, hz);
          if (ended) ends[l] = this.addPlain(ix, iy, iz);
          return;
        }
        left *= 0.5;
        if (left < 1) {
          if (this.inequality && a > 0)
            ends[l] = this.addPlain(
              between(px, qx, 0.5),
              between(py, qy, 0.5),
              between(pz, qz, 0.5)
            );
          return;
        }
      }
    const found =
      a > 0
        ? this.halve(px, py, pz, qx, qy, qz, a, b, left)
        : this.halve(qx, qy, qz, px, py, pz, b, a, left);
    if (found) signs[l] = this.addSloped(this.hx, this.hy, this.hz);
  }

  /**
   * The same place by drawing a line through two values of f and seeing where
   * that passes 0, up to four times. It is taken only where that comes nearer
   * than halving seven times, as Desmos does. A jump never comes near 0, so
   * it is refused.
   */
  private straight(
    px: number,
    py: number,
    pz: number,
    qx: number,
    qy: number,
    qz: number,
    a: number,
    b: number
  ) {
    const { f } = this;
    const small = SMALL * Math.min(a, -b);
    let [s, t, u, v] = [0, 1, a, b];
    let was = 0;
    let before = NaN;
    let fBefore = NaN;
    for (let tries = 0; tries < 4; tries++) {
      const m = s + ((t - s) * u) / (u - v);
      if (!(m > 0 && m < 1)) return false;
      this.hx = px + m * (qx - px);
      this.hy = py + m * (qy - py);
      this.hz = pz + m * (qz - pz);
      const w = f(this.hx, this.hy, this.hz);
      if (w === 0) return true;
      // How far off, going by how steep f is just here.
      const wrong = Math.abs((w * (m - before)) / (w - fBefore));
      if (Math.abs(w) <= small && wrong <= NEAR) return true;
      before = m;
      fBefore = w;
      // The Illinois way: an end that stays put twice counts for half.
      if (w > 0) {
        if (was > 0) v /= 2;
        s = m;
        u = w;
      } else if (w < 0) {
        if (was < 0) u /= 2;
        t = m;
        v = w;
      } else return false;
      was = w;
    }
    return false;
  }

  /** From p, where f is above 0, to q, where it is below. */
  private halve(
    px: number,
    py: number,
    pz: number,
    qx: number,
    qy: number,
    qz: number,
    a: number,
    b: number,
    left: number
  ) {
    if (this.straight(px, py, pz, qx, qy, qz, a, b)) return true;
    const { f } = this;
    const first = a - b;
    for (;;) {
      const x = between(px, qx, 0.5);
      const y = between(py, qy, 0.5);
      const z = between(pz, qz, 0.5);
      const v = f(x, y, z);
      if (v < 0) {
        qx = x;
        qy = y;
        qz = z;
        b = v;
      } else if (v > 0) {
        px = x;
        py = y;
        pz = z;
        a = v;
      } else {
        this.hx = x;
        this.hy = y;
        this.hz = z;
        return v === 0;
      }
      left *= 0.5;
      if (left < 1) {
        if (a - b < 0.1 * first) {
          this.hx = between(px, qx, 0.5);
          this.hy = between(py, qy, 0.5);
          this.hz = between(pz, qz, 0.5);
          return true;
        }
        // It jumps over 0.
        if (left < 1e-6) return false;
      }
    }
  }

  /** The last place from p to q where f has a value, if it stays above 0. */
  private lastPlace(
    px: number,
    py: number,
    pz: number,
    qx: number,
    qy: number,
    qz: number,
    left: number
  ) {
    for (;;) {
      this.hx = between(px, qx, 0.5);
      this.hy = between(py, qy, 0.5);
      this.hz = between(pz, qz, 0.5);
      const { hx, hy, hz } = this;
      const v = this.f(hx, hy, hz);
      if (!isFinite(v)) [qx, qy, qz] = [hx, hy, hz];
      else if (v >= 0) [px, py, pz] = [hx, hy, hz];
      else return false;
      left *= 0.5;
      if (left < 1) {
        this.hx = between(px, qx, 0.5);
        this.hy = between(py, qy, 0.5);
        this.hz = between(pz, qz, 0.5);
        return true;
      }
    }
  }

  private add(
    x: number,
    y: number,
    z: number,
    nx: number,
    ny: number,
    nz: number,
    own: 0 | 1
  ) {
    const k = this.count++;
    if (k >= this.own.length) {
      this.P = longer(this.P, 6 * k);
      this.M = longer(this.M, 6 * k);
      this.uvs = longer(this.uvs, 4 * k);
      this.own = longer(this.own, 2 * k);
    }
    const { P, M, uvs, s } = this;
    P[3 * k] = x;
    P[3 * k + 1] = y;
    P[3 * k + 2] = z;
    M[3 * k] = nx;
    M[3 * k + 1] = ny;
    M[3 * k + 2] = nz;
    uvs[2 * k] = (x - s.x.min) / s.x.width;
    uvs[2 * k + 1] = (y - s.y.min) / s.y.width;
    this.own[k] = own;
    return k + 1;
  }

  /** A corner whose normal is found from its triangles. */
  private addPlain(x: number, y: number, z: number) {
    if (!(isFinite(x) && isFinite(y) && isFinite(z))) return 0;
    this.allOwn = false;
    return this.add(x, y, z, 0, 0, 0, 0);
  }

  /** A corner whose normal is the slope of f. */
  private addSloped(x: number, y: number, z: number) {
    if (!(isFinite(x) && isFinite(y) && isFinite(z))) return 0;
    this.slope(x, y, z);
    const { hx, hy, hz } = this;
    const c = Math.sqrt(hx * hx + hy * hy + hz * hz);
    const nx = hx / -c;
    const ny = hy / -c;
    const nz = hz / -c;
    const [i, j, k] = [Math.fround(nx), Math.fround(ny), Math.fround(nz)];
    const size = Math.fround(i * i + j * j + k * k);
    // Eslint would have !==, but size may be NaN: both say no to that.
    if (!isFinite(size) || size === 0) return this.addPlain(x, y, z);
    return this.add(x, y, z, nx, ny, nz, 1);
  }

  /** Leaves the slope of f at a place in hx, hy and hz. */
  private slope(r: number, n: number, o: number) {
    const { f, s } = this;
    if (s.gradient) {
      const [i, j, k] = s.gradient(r, n, o);
      this.hx = i;
      this.hy = j;
      this.hz = k;
      if (isFinite(i) && isFinite(j) && isFinite(k)) return;
    } else this.hx = this.hy = this.hz = NaN;
    const c = 0.001 * Math.min(this.sx, this.sy, this.sz);
    const u = f(r, n, o);
    if (!isFinite(this.hx)) this.hx = (f(r + c, n, o) - u) / c;
    if (!isFinite(this.hx)) this.hx = (u - f(r - c, n, o)) / c;
    if (!isFinite(this.hy)) this.hy = (f(r, n + c, o) - u) / c;
    if (!isFinite(this.hy)) this.hy = (u - f(r, n - c, o)) / c;
    if (!isFinite(this.hz)) this.hz = (f(r, n, o + c) - u) / c;
    if (!isFinite(this.hz)) this.hz = (u - f(r, n, o - c)) / c;
    if (!isFinite(this.hx) || !isFinite(this.hy) || !isFinite(this.hz))
      this.slopeAside(r, n, o, u, c);
  }

  /** At the edge of where f is, by going two ways at once. */
  private slopeAside(r: number, n: number, o: number, u: number, c: number) {
    const { f } = this;
    const h = c / 2;
    const along = (x: number, y: number, z: number) => {
      const l = (f(r + x, n + y, o + z) - u) / c;
      return isFinite(l) ? l : (u - f(r - x, n - y, o - z)) / c;
    };
    if (!isFinite(this.hx) || !isFinite(this.hy)) {
      const [l, p] = [along(h, h, 0), along(h, -h, 0)];
      if (isFinite(l) && isFinite(p)) {
        if (!isFinite(this.hx)) this.hx = l + p;
        if (!isFinite(this.hy)) this.hy = l - p;
      }
    }
    if (!isFinite(this.hy) || !isFinite(this.hz)) {
      const [l, p] = [along(0, h, h), along(0, h, -h)];
      if (isFinite(l) && isFinite(p)) {
        if (!isFinite(this.hy)) this.hy = l + p;
        if (!isFinite(this.hz)) this.hz = l - p;
      }
    }
    if (!isFinite(this.hz) || !isFinite(this.hx)) {
      const [l, p] = [along(h, 0, h), along(-h, 0, h)];
      if (isFinite(l) && isFinite(p)) {
        if (!isFinite(this.hx)) this.hx = l - p;
        if (!isFinite(this.hz)) this.hz = l + p;
      }
    }
  }

  /** Joins what is on the edges of a cube to triangles, piece by piece. */
  private triangles() {
    const { F, C, signs, ends, inequality, one, two } = this;
    for (let r = 0; r < 12; r++) {
      const at = 4 * r;
      let most = 0;
      for (let x = 0; x < 4; x++) {
        const v = Math.abs(F[PIECE_CORNERS[at + x]]);
        if (v > most && isFinite(v)) most = v;
      }
      const tiny = most * Number.EPSILON * 32;
      // Corners where f is 0 count as crossings themselves.
      let count = 0;
      let skip = 0;
      for (let x = 0; x < 4; x++) {
        const c = PIECE_CORNERS[at + x];
        if (!(Math.abs(F[c]) <= tiny)) continue;
        skip |= AT_CORNER[x];
        one[count++] = this.addSloped(C[3 * c], C[3 * c + 1], C[3 * c + 2]);
      }
      if (count === 4) continue;
      const zeros = count;

      // A place where f is above 0, for the triangles to face away from.
      let found = false;
      let yx = 0;
      let yy = 0;
      let yz = 0;
      for (let x = 0; x < 4; x++) {
        const c = PIECE_CORNERS[at + x];
        if (!(F[c] > tiny)) continue;
        found = true;
        yx = C[3 * c];
        yy = C[3 * c + 1];
        yz = C[3 * c + 2];
        break;
      }
      if (!found && inequality)
        for (let x = 0; x < 6; x++) {
          if ((skip >> x) & 1) continue;
          const e = PIECE_EDGES[6 * r + x];
          const [b, t] = [3 * (signs[e] - 1), 3 * (ends[e] - 1)];
          if (b < 0 || t < 0) continue;
          const { P } = this;
          found = true;
          yx = between(P[b], P[t], 0.5);
          yy = between(P[b + 1], P[t + 1], 0.5);
          yz = between(P[b + 2], P[t + 2], 0.5);
          break;
        }
      if (!found)
        for (let x = 0; x < 4; x++) {
          const c = PIECE_CORNERS[at + x];
          if (isFinite(F[c])) continue;
          found = true;
          yx = C[3 * c];
          yy = C[3 * c + 1];
          yz = C[3 * c + 2];
          break;
        }
      if (!found && skip && zeros > 0)
        for (let x = 0; x < 4; x++) {
          const c = PIECE_CORNERS[at + x];
          if (!(F[c] < -tiny)) continue;
          const { P } = this;
          const t = 3 * (one[0] - 1);
          found = true;
          yx = between(C[3 * c], P[t], 2);
          yy = between(C[3 * c + 1], P[t + 1], 2);
          yz = between(C[3 * c + 2], P[t + 2], 2);
          break;
        }
      if (!found) continue;

      if (inequality) {
        // Both a change of sign and an end: two sheets, not one.
        let both = false;
        let a = 0;
        let b = 0;
        const first = zeros;
        for (let x = 0; x < 6; x++) {
          if ((skip >> x) & 1) continue;
          const e = PIECE_EDGES[6 * r + x];
          if (signs[e]) one[first + a++] = signs[e];
          if (ends[e]) two[b++] = ends[e];
          if (signs[e] && ends[e]) both = true;
        }
        if (both) {
          this.corners(two, b, yx, yy, yz);
          // Desmos puts the zeros last.
          const all = [
            ...one.subarray(first, first + a),
            ...one.subarray(0, zeros),
          ];
          one.set(all);
          this.corners(one, all.length, yx, yy, yz);
          continue;
        }
      }
      for (let x = 0; x < 6; x++) {
        if ((skip >> x) & 1) continue;
        const e = PIECE_EDGES[6 * r + x];
        const c = signs[e] || ends[e];
        if (c) one[count++] = c;
      }
      this.corners(one, count, yx, yy, yz);
    }
  }

  private corners(
    of: Int32Array,
    count: number,
    x: number,
    y: number,
    z: number
  ) {
    if (count >= 3) this.triangle(of[0] - 1, of[1] - 1, of[2] - 1, x, y, z);
    if (count === 4) this.triangle(of[0] - 1, of[2] - 1, of[3] - 1, x, y, z);
  }

  private triangle(
    r: number,
    n: number,
    o: number,
    yx: number,
    yy: number,
    yz: number
  ) {
    const { P, M, own } = this;
    // (o − r) × (r − n)
    const a = P[3 * o] - P[3 * r];
    const c = P[3 * o + 1] - P[3 * r + 1];
    const u = P[3 * o + 2] - P[3 * r + 2];
    const l = P[3 * r] - P[3 * n];
    const p = P[3 * r + 1] - P[3 * n + 1];
    const d = P[3 * r + 2] - P[3 * n + 2];
    const m = c * d - u * p;
    const f = u * l - a * d;
    const g = a * p - c * l;
    if (!this.allOwn && !(own[r] && own[n] && own[o])) {
      const side =
        m * (P[3 * r] - yx) + f * (P[3 * r + 1] - yy) + g * (P[3 * r + 2] - yz);
      const way = side < 0 ? -1 : 1;
      if (isFinite(m) && isFinite(f) && isFinite(g))
        for (const k of [r, n, o]) {
          if (own[k]) continue;
          M[3 * k] += way * m;
          M[3 * k + 1] += way * f;
          M[3 * k + 2] += way * g;
        }
    }
    const turned = m * M[3 * r] + f * M[3 * r + 1] + g * M[3 * r + 2] < 0;
    if (this.used + 3 > this.faces.length)
      this.faces = longer(this.faces, 2 * this.faces.length);
    this.faces[this.used++] = r;
    this.faces[this.used++] = turned ? o : n;
    this.faces[this.used++] = turned ? n : o;
  }
}

/** The mesh of `s`, or undefined to leave it to Desmos. */
export function implicitSurface(s: Surface, certain?: CertainSign3) {
  if (typeof s.f !== "function" || !(s.gridsize >= 1)) return undefined;
  return new Tracer(s).run(certain);
}
