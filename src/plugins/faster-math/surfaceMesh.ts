/**
 * The mesh of a surface z = f(x, y), or of one given by u and v.
 *
 * Desmos samples a grid and looks at every edge and corner for jumps, creases
 * and places where f stops, since a triangle must not be drawn across those.
 * All of that is kept in objects and small arrays, some twenty for each
 * corner, and making those takes far longer than working out f.
 *
 * Here the grid is kept in flat blocks of numbers. The questions are the same,
 * worked out by the same steps in the same order. A triangle where every
 * answer is "nothing here", which is nearly all of them, is passed on
 * directly. Any other goes to Desmos's own code, on Desmos's own object. So
 * the mesh is the same to the last digit.
 */

type Vec = number[];
interface Vertex {
  uv: Vec;
  f: any;
  normal: Vec;
  dfEast: any;
  dfNorth: any;
}
/** What Desmos found on an edge. */
interface Feature {
  type: string;
  pos?: number;
  left?: number;
  right?: number;
}
interface Range {
  min: number;
  max: number;
  width: number;
}

/** Desmos's object for one surface: its own names, read from its bundle. */
export interface Surface {
  /** f of two numbers, added by the replacement. */
  dsmRaw: (u: number, v: number) => any;
  resolution: number;
  uRange: Range;
  vRange: Range;
  du: number;
  dv: number;
  extraAttrCount: number;
  /** A gap until Desmos's code asks for that corner. */
  vertices: (Vertex | undefined)[];
  normalDirHints: (Vec[] | undefined)[];
  isVertexAtCreaseCache: (boolean | undefined)[];
  triangles: number[];
  pushTriangles: (a: number, b: number, c: number) => void;
  /** A corner at u and v, with its slopes and normal. */
  fn: (uv: Vec) => Vertex;
  addVertex: (v: Vertex) => number;
  /** The two sides of a jump, by edge. */
  edgeVertices: Map<number, [number, number] | null>;
  edgeNormalVertices: Map<number, Feature | null>;
  edgeNormalFeature: (a: number, b: number) => Feature | null;
  getVertex: (id: number) => Vec | undefined;
  getNormal: (id: number) => Vec;
  getUV: (id: number) => Vec;
  hintedNormal: (id: number, hint: Vec[]) => Vec;
  getExtraAttr: (id: number, k: number) => number;
  // For z = f(x, y) only.
  paddedOutputDomain?: Range;
  jumpTolerance?: number;
  perm0?: number;
  perm1?: number;
  perm2?: number;
  // For u and v only.
  distThresh?: number;
  xmin?: number;
  xmax?: number;
  ymin?: number;
  ymax?: number;
  zmin?: number;
  zmax?: number;
}

/** From Desmos: how far along a side the first look is, off the middle. */
const OFF = (Math.sqrt(5) - 1) / 2;
const FLAT = 0.99;
const STRAIGHT = 0.9999;

export function between(a: number, b: number, t: number) {
  if (a > 0 === b > 0) return t === 1 ? b : a + t * (b - a);
  return a * (1 - t) + b * t;
}
const off = (a: number, b: number) =>
  a > 0 === b > 0 ? a + OFF * (b - a) : (1 - OFF) * a + OFF * b;

/** A place between two others that suits both large and tiny numbers. */
function middle(a: number, b: number) {
  if (Math.abs(a) > 0.01 || Math.abs(b) > 0.01) return off(a, b);
  if (a === 0) return b * Math.abs(b);
  if (b === 0) return a * Math.abs(a);
  if (a > 0 !== b > 0) return 0;
  const s = a > 0 ? Math.sqrt(a * b) : -Math.sqrt(a * b);
  return s >= Math.min(a, b) && Math.max(a, b) >= s ? s : off(a, b);
}

/** What a search along an edge says. */
const NOTHING = 1;
/** One extra point, where the surface bends most. */
const POINT = 2;
/** Anything else, which Desmos's own code then deals with. */
const OTHER = 3;
const CREASE = -2;

/**
 * The corners, by the number Desmos gives them. Those that its own code makes
 * are objects in `s.vertices` and leave a gap here.
 */
abstract class Grid {
  protected readonly n: number;
  protected readonly f: Surface["dsmRaw"];
  protected readonly du: number;
  protected readonly dv: number;
  protected room: number;
  U: Float64Array;
  V: Float64Array;
  /** The normal at each corner. */
  N: Float64Array;
  private inside: Uint8Array;
  /** Of each corner: 0 not asked yet, 1 no crease, 2 a crease. */
  private bent: Uint8Array;
  /** For each edge of the grid, what was found there. */
  private readonly jumps: Uint8Array;
  private readonly bends: Uint8Array;
  /** The extra point on a bent edge. */
  private readonly extras: Int32Array;
  private readonly ids: Int32Array;
  /** Where `normalAt` leaves its answer. */
  protected nx = 0;
  protected ny = 0;
  protected nz = 0;
  protected jump0 = 0;
  protected jump1 = 0;

  constructor(protected readonly s: Surface) {
    const n = (this.n = s.resolution);
    this.f = s.dsmRaw;
    this.du = s.du;
    this.dv = s.dv;
    this.room = 2 * n * n;
    this.U = new Float64Array(this.room);
    this.V = new Float64Array(this.room);
    this.N = new Float64Array(3 * this.room);
    this.inside = new Uint8Array(this.room);
    this.bent = new Uint8Array(this.room);
    this.jumps = new Uint8Array(3 * n * n);
    this.bends = new Uint8Array(3 * n * n);
    this.extras = new Int32Array(3 * n * n);
    this.ids = new Int32Array(n * n);
  }

  /** Works out f, both slopes and the normal of corner k. True if inside. */
  protected abstract sample(k: number, u: number, v: number): boolean;
  protected abstract crease(k: number): boolean;
  /**
   * Is there no jump on the way from corner a to corner b? If there is, its
   * two sides are left in jump0 and jump1, or 0 where f ends.
   */
  protected abstract smooth(a: number, b: number): boolean;
  protected abstract normalAt(u: number, v: number): void;
  protected abstract vertex(k: number): Vertex;
  protected abstract tooSmall(a: number, b: number, c: number): boolean;
  abstract position(k: number, out: Float64Array, at: number): void;
  abstract extra(k: number, j: number): number;

  protected grow() {
    this.room *= 2;
    this.U = longer(this.U, this.room);
    this.V = longer(this.V, this.room);
    this.N = longer(this.N, 3 * this.room);
    this.inside = longer(this.inside, this.room);
    this.bent = longer(this.bent, this.room);
  }

  private add(u: number, v: number) {
    const { s } = this;
    const k = s.vertices.length;
    while (k >= this.room) this.grow();
    this.U[k] = u;
    this.V[k] = v;
    this.inside[k] = this.sample(k, u, v) ? 1 : 0;
    s.vertices.push(undefined);
    s.normalDirHints.push(undefined);
    s.isVertexAtCreaseCache.push(undefined);
    return k;
  }

  /** Desmos's `triangulate`, in the same order. */
  run() {
    const { n, s, ids } = this;
    const [us, vs] = [s.uRange, s.vRange].map((r) =>
      Float64Array.from({ length: n }, (_, i) =>
        between(r.min, r.max, i / (n - 1))
      )
    );
    ids[0] = this.add(us[0], vs[0]);
    for (let i = 1; i < n; i++) {
      ids[i] = this.add(us[i], vs[0]);
      ids[n * i] = this.add(us[0], vs[i]);
    }
    for (let i = 1; i < n; i++)
      for (let j = 1; j < n; j++) {
        const at = (j - 1) * n + (i - 1);
        const p = ids[at];
        const d = ids[at + n];
        const m = ids[at + 1];
        const f = (ids[at + n + 1] = this.add(us[i], vs[j]));
        // The edges: up and right from p, the diagonal, and the far two.
        const left = 3 * at;
        const below = left + 1;
        const across = left + 2;
        const above = 3 * (at + n) + 1;
        const right = 3 * (at + 1);
        if ((i + j) % 2 === 0) {
          this.triangle(p, f, d, across, above, left);
          this.triangle(p, m, f, below, right, across);
        } else {
          this.triangle(p, m, d, below, across, left);
          this.triangle(m, f, d, right, above, across);
        }
      }
  }

  /** The edges are a–b, b–c and c–a. */
  private triangle(
    a: number,
    b: number,
    c: number,
    ab: number,
    bc: number,
    ca: number
  ) {
    const { inside, s } = this;
    const all = inside[a] + inside[b] + inside[c];
    if (all === 0) return;
    if (all === 3) {
      const jumps =
        (this.noJump(a, b, ab) ? 0 : 1) +
        (this.noJump(b, c, bc) ? 0 : 2) +
        (this.noJump(c, a, ca) ? 0 : 4);
      if (jumps !== 7) {
        const [p, q, r] = [
          this.noCrease(a),
          this.noCrease(b),
          this.noCrease(c),
        ];
        const plain = jumps === 0 && p && q && r;
        // What Desmos's own code would ask next, so that it finds it known.
        const m = p && q && !(jumps & 1) ? this.bend(a, b, ab) : NOTHING;
        const f = q && r && !(jumps & 2) ? this.bend(b, c, bc) : NOTHING;
        const g = r && p && !(jumps & 4) ? this.bend(c, a, ca) : NOTHING;
        if (plain && m !== OTHER && f !== OTHER && g !== OTHER) {
          if (m + f + g === 3 * NOTHING) this.push(a, b, c);
          else this.withPoints(a, b, c, m, f, g, ab, bc, ca);
          return;
        }
      }
    }
    this.give(a);
    this.give(b);
    this.give(c);
    this.tell(a, b, ab);
    this.tell(b, c, bc);
    this.tell(c, a, ca);
    s.pushTriangles(a, b, c);
  }

  /** Lets Desmos's own code know what was found on an edge it will ask for. */
  private tell(a: number, b: number, e: number) {
    const { s } = this;
    const [low, high] = a < b ? [a, b] : [b, a];
    const key = high * high + low;
    if (this.jumps[e] === NOTHING && !s.edgeVertices.has(key))
      s.edgeVertices.set(key, null);
    if (this.bends[e] === POINT && !s.edgeNormalVertices.has(key)) {
      const pos = this.extras[e];
      this.give(pos);
      s.edgeNormalVertices.set(key, { type: "high-curvature", pos });
    }
  }

  /** The way Desmos cuts a triangle with extra points on its edges. */
  private withPoints(
    a: number,
    b: number,
    c: number,
    m: number,
    f: number,
    g: number,
    ab: number,
    bc: number,
    ca: number
  ) {
    const M = m === POINT ? this.extras[ab] : -1;
    const F = f === POINT ? this.extras[bc] : -1;
    const G = g === POINT ? this.extras[ca] : -1;
    if (M >= 0 && F >= 0 && G >= 0) {
      this.push(M, G, a);
      this.push(M, F, G);
      this.push(M, b, F);
      this.push(F, c, G);
    } else if (M >= 0 && F >= 0) this.two(a, b, c, M, F);
    else if (F >= 0 && G >= 0) this.two(b, c, a, F, G);
    else if (G >= 0 && M >= 0) this.two(c, a, b, G, M);
    else if (M >= 0) this.one(a, b, c, M);
    else if (F >= 0) this.one(b, c, a, F);
    else this.one(c, a, b, G);
  }
  private one(a: number, b: number, c: number, p: number) {
    this.push(p, c, a);
    this.push(p, b, c);
  }
  private two(a: number, b: number, c: number, p: number, q: number) {
    this.push(p, c, a);
    this.push(p, q, c);
    this.push(p, b, q);
  }

  private push(a: number, b: number, c: number) {
    if (!this.tooSmall(a, b, c)) this.s.triangles.push(a, b, c);
  }

  /** A crease between the first two places, or the last two. */
  private fold(a: number, b: number, c: number, first: boolean, near: number) {
    this.sides(a, b, c, first);
    if (this.jump0 < near || this.jump1 > 1 - near) return 0;
    this.jump0 = Math.max(this.jump0 - near, 1e-8);
    this.jump1 = Math.min(this.jump1 + near, 1 - 1e-8);
    return CREASE;
  }

  /** The jump is between the first two places, or the last two. */
  protected sides(a: number, b: number, c: number, first: boolean) {
    this.jump0 = first ? a : b;
    this.jump1 = first ? b : c;
    return false;
  }

  /** Lets Desmos's own code see a corner. */
  private give(k: number) {
    this.s.vertices[k] ??= this.vertex(k);
  }

  /** Takes over a corner that Desmos's own code made. */
  private learn(k: number) {
    while (k >= this.room) this.grow();
    const [u, v] = this.s.vertices[k]!.uv;
    this.U[k] = u;
    this.V[k] = v;
    this.inside[k] = this.sample(k, u, v) ? 1 : 0;
  }

  private noJump(a: number, b: number, e: number) {
    if (this.jumps[e] !== 0) return this.jumps[e] === NOTHING;
    // Searched from the corner that was made first.
    const [low, high] = a < b ? [a, b] : [b, a];
    const { s } = this;
    const key = high * high + low;
    const none = this.smooth(low, high);
    this.jumps[e] = none ? NOTHING : OTHER;
    // Next to where f ends, Desmos's own code searches again.
    if (!none && this.jump1 > 0 && !s.edgeVertices.has(key)) {
      const { jump0, jump1 } = this;
      s.edgeVertices.set(key, [
        this.addBetween(low, high, between(jump0, 0, 1e-5)),
        this.addBetween(low, high, between(jump1, 1, 1e-5)),
      ]);
    }
    return none;
  }

  /** Has Desmos make a corner part of the way from a to b. */
  private addBetween(a: number, b: number, t: number) {
    const { s, U, V } = this;
    const uv = [between(U[a], U[b], t), between(V[a], V[b], t)];
    return s.addVertex(s.fn(uv));
  }

  private noCrease(k: number) {
    if (this.bent[k] === 0) {
      const yes = this.crease(k);
      this.bent[k] = yes ? 2 : 1;
      this.s.isVertexAtCreaseCache[k] = yes;
    }
    return this.bent[k] === 1;
  }

  private bend(a: number, b: number, e: number) {
    if (this.bends[e] !== 0) return this.bends[e];
    const { N } = this;
    const [p, q] = [3 * a, 3 * b];
    let found = NOTHING;
    if (N[p] * N[q] + N[p + 1] * N[q + 1] + N[p + 2] * N[q + 2] < FLAT) {
      const [low, high] = a < b ? [a, b] : [b, a];
      const { U, V, s } = this;
      const key = high * high + low;
      // Desmos's own code may have been here, for a triangle next to this.
      const all = s.edgeNormalVertices;
      const known = all.size === 0 ? undefined : all.get(key);
      const at = known === undefined ? this.bentAt(low, high) : -1;
      if (at > 0) {
        found = POINT;
        const pos = this.add(
          between(U[low], U[high], at),
          between(V[low], V[high], at)
        );
        this.extras[e] = pos;
      } else if (at === CREASE) {
        found = OTHER;
        s.edgeNormalVertices.set(key, {
          type: "crease",
          left: this.addBetween(low, high, this.jump0),
          right: this.addBetween(low, high, this.jump1),
        });
      } else if (at < 0) {
        this.give(a);
        this.give(b);
        const feature = s.edgeNormalFeature(a, b);
        if (feature?.type === "high-curvature") {
          found = POINT;
          this.extras[e] = feature.pos!;
          this.learn(feature.pos!);
        } else if (feature) found = OTHER;
      }
    }
    return (this.bends[e] = found);
  }

  /**
   * Where the normal turns most between a and b. 0 if Desmos would add
   * nothing, −1 if it should look for itself, or CREASE with its two sides in
   * jump0 and jump1.
   */
  private bentAt(a: number, b: number): number {
    const { N, U, V } = this;
    const [u0, v0, u1, v1] = [U[a], V[a], U[b], V[b]];
    let [tx, ty, tz] = [N[3 * a], N[3 * a + 1], N[3 * a + 2]];
    let [nx, ny, nz] = [N[3 * b], N[3 * b + 1], N[3 * b + 2]];
    if (!isFinite(tx) || !isFinite(ty) || !isFinite(tz)) return 0;
    if (!isFinite(nx) || !isFinite(ny) || !isFinite(nz)) return 0;
    const [l, p] = [u1 - u0, v1 - v0];
    const near =
      (Math.abs(this.du * l) + Math.abs(this.dv * p)) / (l * l + p * p);
    const least = 2 * near;
    const most = 0.01 * 0.01;
    let e = 0;
    let r = 1;
    let c = middle(e, r);
    this.normalAt(between(u0, u1, c), between(v0, v1, c));
    let [ux, uy, uz] = [this.nx, this.ny, this.nz];
    if (away(tx, ty, tz, nx, ny, nz, ux, uy, uz) <= most) return 0;
    let q = middle(e, c);
    this.normalAt(between(u0, u1, q), between(v0, v1, q));
    let [dx, dy, dz] = [this.nx, this.ny, this.nz];
    for (;;) {
      const m = away(tx, ty, tz, ux, uy, uz, dx, dy, dz);
      const f = away(nx, ny, nz, dx, dy, dz, ux, uy, uz);
      if (m <= most && f <= most)
        return !(r - e < 0.9) || q < near || q > 1 - near ? 0 : q;
      if (m > f) {
        r = c;
        nx = ux;
        ny = uy;
        nz = uz;
        c = q;
        ux = dx;
        uy = dy;
        uz = dz;
        q = middle(e, c);
        this.normalAt(between(u0, u1, q), between(v0, v1, q));
        dx = this.nx;
        dy = this.ny;
        dz = this.nz;
        if (q === e || c - q <= least)
          return this.fold(
            e,
            c,
            r,
            turn(ux, uy, uz, tx, ty, tz, nx, ny, nz),
            near
          );
        if (!isFinite(dx) || !isFinite(dy) || !isFinite(dz)) return -1;
      } else {
        e = q;
        tx = dx;
        ty = dy;
        tz = dz;
        q = c;
        dx = ux;
        dy = uy;
        dz = uz;
        c = middle(r, c);
        this.normalAt(between(u0, u1, c), between(v0, v1, c));
        ux = this.nx;
        uy = this.ny;
        uz = this.nz;
        if (c === r || c - q <= least)
          return this.fold(
            e,
            q,
            r,
            turn(dx, dy, dz, tx, ty, tz, nx, ny, nz),
            near
          );
        if (!isFinite(ux) || !isFinite(uy) || !isFinite(uz)) return -1;
      }
    }
  }
}

/** How far r is from the place `OFF` along from e to t, squared. */
function away(
  ex: number,
  ey: number,
  ez: number,
  tx: number,
  ty: number,
  tz: number,
  rx: number,
  ry: number,
  rz: number
) {
  const n = ex * (1 - OFF) + tx * OFF - rx;
  const o = ey * (1 - OFF) + ty * OFF - ry;
  const i = ez * (1 - OFF) + tz * OFF - rz;
  return n * n + o * o + i * i;
}

/** z = f(x, y), or the same with the letters changed about. */
class Heights extends Grid {
  private F: Float64Array;
  private E: Float64Array;
  private S: Float64Array;
  private readonly low: number;
  private readonly high: number;
  private readonly perm: [number, number, number];
  private readonly duSquared: number;
  private readonly dvSquared: number;

  constructor(s: Surface) {
    super(s);
    this.F = new Float64Array(this.room);
    this.E = new Float64Array(this.room);
    this.S = new Float64Array(this.room);
    this.low = s.paddedOutputDomain!.min;
    this.high = s.paddedOutputDomain!.max;
    this.perm = [s.perm0!, s.perm1!, s.perm2!];
    this.duSquared = this.du * this.du;
    this.dvSquared = this.dv * this.dv;
  }

  protected grow() {
    super.grow();
    this.F = longer(this.F, this.room);
    this.E = longer(this.E, this.room);
    this.S = longer(this.S, this.room);
  }

  private normal(east: number, north: number) {
    // (du, 0, east) × (0, dv, north)
    const { du, dv, perm } = this;
    const r = 0 * north - east * dv;
    const n = east * 0 - du * north;
    const o = du * dv - 0 * 0;
    const i = Math.sqrt(r * r + n * n + o * o);
    const [x, y, z] = [r / i, n / i, o / i];
    this.nx = perm[0] === 0 ? x : perm[0] === 1 ? y : z;
    this.ny = perm[1] === 0 ? x : perm[1] === 1 ? y : z;
    this.nz = perm[2] === 0 ? x : perm[2] === 1 ? y : z;
  }

  protected normalAt(u: number, v: number) {
    const { f } = this;
    const z = f(u, v);
    this.normal(f(u + this.du, v + 0) - z, f(u + 0, v + this.dv) - z);
  }

  protected sample(k: number, u: number, v: number) {
    const { f, N } = this;
    const z = f(u, v);
    const east = f(u + this.du, v + 0) - z;
    const north = f(u + 0, v + this.dv) - z;
    this.F[k] = z;
    this.E[k] = east;
    this.S[k] = north;
    this.normal(east, north);
    N[3 * k] = this.nx;
    N[3 * k + 1] = this.ny;
    N[3 * k + 2] = this.nz;
    return this.low < z && z < this.high;
  }

  protected crease(k: number) {
    const [u, v] = [this.U[k], this.V[k]];
    const { f, duSquared: a, dvSquared: b } = this;
    const [z, east, north] = [this.F[k], this.E[k], this.S[k]];
    const west = f(u + -this.du, v + 0) - z;
    if (
      (-a + west * east) / Math.sqrt((a + west * west) * (a + east * east)) >
      -STRAIGHT
    )
      return true;
    const south = f(u + 0, v + -this.dv) - z;
    return (
      (-b + north * south) /
        Math.sqrt((b + north * north) * (b + south * south)) >
      -STRAIGHT
    );
  }

  protected smooth(a: number, b: number) {
    const { U, V } = this;
    const [u0, v0, u1, v1] = [U[a], V[a], U[b], V[b]];
    const { f } = this;
    const most = this.s.jumpTolerance!;
    let e = 0;
    let t = this.F[a];
    let r = 1;
    let n = this.F[b];
    let s = middle(e, r);
    let p = f(between(u0, u1, s), between(v0, v1, s));
    if (Math.abs(p - off(t, n)) <= most) return true;
    let c = middle(e, s);
    let q = f(between(u0, u1, c), between(v0, v1, c));
    for (;;) {
      const l = Math.abs(q - off(t, p));
      const m = Math.abs(p - off(n, q));
      if (l <= most && m <= most) return true;
      if (l > m) {
        r = s;
        n = p;
        s = c;
        p = q;
        c = middle(e, s);
        q = f(between(u0, u1, c), between(v0, v1, c));
        if (c === e || c === s)
          return this.sides(e, s, r, Math.abs(p - t) > Math.abs(n - p));
        if (!isFinite(q)) return this.sides(0, 0, 0, true);
      } else {
        e = c;
        t = q;
        c = s;
        q = p;
        s = middle(r, s);
        p = f(between(u0, u1, s), between(v0, v1, s));
        if (s === r || s === c)
          return this.sides(e, c, r, Math.abs(q - t) > Math.abs(n - q));
        if (!isFinite(p)) return this.sides(0, 0, 0, true);
      }
    }
  }

  protected vertex(k: number): Vertex {
    const { N } = this;
    return {
      uv: [this.U[k], this.V[k]],
      f: this.F[k],
      normal: [N[3 * k], N[3 * k + 1], N[3 * k + 2]],
      dfEast: this.E[k],
      dfNorth: this.S[k],
    };
  }

  protected tooSmall(a: number, b: number, c: number) {
    return this.close(a, b) || this.close(b, c) || this.close(c, a);
  }
  private close(a: number, b: number) {
    const { U, V, s } = this;
    return (
      Math.abs(U[a] - U[b]) < s.uRange.width * 1e-6 &&
      Math.abs(V[a] - V[b]) < s.vRange.width * 1e-6
    );
  }

  position(k: number, out: Float64Array, at: number) {
    const { perm } = this;
    const [u, v, z] = [this.U[k], this.V[k], this.F[k]];
    out[at] = perm[0] === 0 ? u : perm[0] === 1 ? v : z;
    out[at + 1] = perm[1] === 0 ? u : perm[1] === 1 ? v : z;
    out[at + 2] = perm[2] === 0 ? u : perm[2] === 1 ? v : z;
  }

  extra() {
    return 0;
  }
}

/** A surface given by u and v, or by angles. */
class Points extends Grid {
  private readonly F: Vec[] = [];
  private P: Float64Array;
  private E: Float64Array;
  private S: Float64Array;

  constructor(s: Surface) {
    super(s);
    const size = 3 * this.room;
    this.P = new Float64Array(size);
    this.E = new Float64Array(size);
    this.S = new Float64Array(size);
  }

  protected grow() {
    super.grow();
    this.P = longer(this.P, 3 * this.room);
    this.E = longer(this.E, 3 * this.room);
    this.S = longer(this.S, 3 * this.room);
  }

  private normal(
    ax: number,
    ay: number,
    az: number,
    bx: number,
    by: number,
    bz: number
  ) {
    const r = ay * bz - az * by;
    const n = az * bx - ax * bz;
    const o = ax * by - ay * bx;
    const i = Math.sqrt(r * r + n * n + o * o);
    this.nx = r / i;
    this.ny = n / i;
    this.nz = o / i;
  }

  protected normalAt(u: number, v: number) {
    const { f } = this;
    const p = f(u, v);
    const e = f(u + this.du, v + 0);
    const s = f(u + 0, v + this.dv);
    this.normal(
      e[0] - p[0],
      e[1] - p[1],
      e[2] - p[2],
      s[0] - p[0],
      s[1] - p[1],
      s[2] - p[2]
    );
  }

  protected sample(k: number, u: number, v: number) {
    const { f, s, N, P, E, S } = this;
    const p = f(u, v);
    const e = f(u + this.du, v + 0);
    const w = f(u + 0, v + this.dv);
    this.F[k] = p;
    const at = 3 * k;
    for (let i = 0; i < 3; i++) {
      P[at + i] = p[i];
      E[at + i] = e[i] - p[i];
      S[at + i] = w[i] - p[i];
    }
    this.normal(E[at], E[at + 1], E[at + 2], S[at], S[at + 1], S[at + 2]);
    N[at] = this.nx;
    N[at + 1] = this.ny;
    N[at + 2] = this.nz;
    return (
      s.zmin! <= p[2] &&
      p[2] <= s.zmax! &&
      s.ymin! <= p[1] &&
      p[1] <= s.ymax! &&
      s.xmin! <= p[0] &&
      p[0] <= s.xmax!
    );
  }

  protected crease(k: number) {
    const [u, v] = [this.U[k], this.V[k]];
    const p = this.F[k];
    const west = this.f(u + -this.du, v + 0);
    if (turns(west, p, this.E, 3 * k)) return true;
    return turns(this.f(u + 0, v + -this.dv), p, this.S, 3 * k);
  }

  protected smooth(a: number, b: number) {
    const { U, V } = this;
    const [u0, v0, u1, v1] = [U[a], V[a], U[b], V[b]];
    const { f, s } = this;
    const apart = (s.xmax! - s.xmin!) * 1e-6;
    const most = apart * apart;
    let t = this.F[a];
    let n = this.F[b];
    let e = 0;
    let r = 1;
    let c = middle(e, r);
    let u = f(between(u0, u1, c), between(v0, v1, c));
    const far = (x: Vec, y: Vec, z: Vec) =>
      away(x[0], x[1], x[2], y[0], y[1], y[2], z[0], z[1], z[2]);
    if (far(t, n, u) <= most) return true;
    let p = middle(e, c);
    let d = f(between(u0, u1, p), between(v0, v1, p));
    for (;;) {
      const m = far(t, u, d);
      const g = far(n, d, u);
      // Also where Desmos returns a single place: it asks for r − e < 0.
      if (m <= most && g <= most) return true;
      if (m > g) {
        r = c;
        n = u;
        c = p;
        u = d;
        p = middle(e, c);
        d = f(between(u0, u1, p), between(v0, v1, p));
        if (p === e || c - p <= 0)
          return this.sides(e, c, r, gap(u, t) > gap(n, u));
        if (!isFinite(d[0]) || !isFinite(d[1]) || !isFinite(d[2]))
          return this.sides(0, 0, 0, true);
      } else {
        e = p;
        t = d;
        p = c;
        d = u;
        c = middle(r, c);
        u = f(between(u0, u1, c), between(v0, v1, c));
        if (c === r || c - p <= 0)
          return this.sides(e, p, r, gap(d, t) > gap(n, d));
        if (!isFinite(u[0]) || !isFinite(u[1]) || !isFinite(u[2]))
          return this.sides(0, 0, 0, true);
      }
    }
  }

  protected vertex(k: number): Vertex {
    const { N, E, S } = this;
    const three = (a: Float64Array) => [a[3 * k], a[3 * k + 1], a[3 * k + 2]];
    return {
      uv: [this.U[k], this.V[k]],
      f: this.F[k],
      normal: three(N),
      dfEast: three(E),
      dfNorth: three(S),
    };
  }

  protected tooSmall(a: number, b: number, c: number) {
    const most = this.s.distThresh!;
    return (
      this.apart(a, b) < most ||
      this.apart(b, c) < most ||
      this.apart(a, c) < most
    );
  }
  private apart(a: number, b: number) {
    const { P } = this;
    const x = P[3 * a] - P[3 * b];
    const y = P[3 * a + 1] - P[3 * b + 1];
    const z = P[3 * a + 2] - P[3 * b + 2];
    return x * x + y * y + z * z;
  }

  position(k: number, out: Float64Array, at: number) {
    out[at] = this.P[3 * k];
    out[at + 1] = this.P[3 * k + 1];
    out[at + 2] = this.P[3 * k + 2];
  }

  extra(k: number, j: number) {
    return this.F[k][3 + j];
  }
}

/** Is m further from a than from b? */
function turn(
  mx: number,
  my: number,
  mz: number,
  ax: number,
  ay: number,
  az: number,
  bx: number,
  by: number,
  bz: number
) {
  const [x, y, z] = [mx - ax, my - ay, mz - az];
  const [u, v, w] = [bx - mx, by - my, bz - mz];
  return x * x + y * y + z * z > u * u + v * v + w * w;
}

function gap(a: Vec, b: Vec) {
  const [x, y, z] = [a[0] - b[0], a[1] - b[1], a[2] - b[2]];
  return x * x + y * y + z * z;
}

/** Is the way to `back` from p not the opposite of the one kept in `on`? */
function turns(back: Vec, p: Vec, on: Float64Array, at: number) {
  const [ax, ay, az] = [back[0] - p[0], back[1] - p[1], back[2] - p[2]];
  const [bx, by, bz] = [on[at], on[at + 1], on[at + 2]];
  return (
    (ax * bx + ay * by + az * bz) /
      Math.sqrt((ax * ax + ay * ay + az * az) * (bx * bx + by * by + bz * bz)) >
    -STRAIGHT
  );
}

/** The corners in use, numbered by when a triangle first needs them. */
function collect(s: Surface, grid: Grid) {
  const { triangles, vertices, extraAttrCount: extras } = s;
  const { U, V, N } = grid;
  const most = vertices.length;
  const place = new Int32Array(most).fill(-1);
  const faces = new Uint32Array(triangles.length);
  const P = new Float64Array(3 * most);
  const M = new Float64Array(3 * most);
  const uvs = new Float64Array(2 * most);
  const more = new Float64Array(extras * most);
  let count = 0;
  let used = 0;

  /** The number of a corner, or −2 if it is outside. */
  const corner = (id: number) => {
    if (place[id] !== -1) return place[id];
    const at = 3 * count;
    if (!vertices[id]) {
      grid.position(id, P, at);
      uvs[2 * count] = U[id];
      uvs[2 * count + 1] = V[id];
      for (let j = 0; j < 3; j++) M[at + j] = N[3 * id + j];
      for (let j = 0; j < extras; j++)
        more[extras * count + j] = grid.extra(id, j);
    } else {
      const p = s.getVertex(id);
      if (!p) return (place[id] = -2);
      const hint = s.normalDirHints[id];
      const normal = hint ? s.hintedNormal(id, hint) : s.getNormal(id);
      for (let j = 0; j < 3; j++) {
        P[at + j] = p[j];
        M[at + j] = normal[j];
      }
      const uv = s.getUV(id);
      for (let j = 0; j < 2; j++) uvs[2 * count + j] = uv[j];
      for (let j = 0; j < extras; j++)
        more[extras * count + j] = s.getExtraAttr(id, j);
    }
    return (place[id] = count++);
  };
  for (let h = 0; h < triangles.length; h += 3) {
    const a = corner(triangles[h]);
    const b = corner(triangles[h + 1]);
    const c = corner(triangles[h + 2]);
    if (a < 0 || b < 0 || c < 0) continue;
    faces[used] = a;
    faces[used + 1] = b;
    faces[used + 2] = c;
    used += 3;
  }

  return finish(P, M, uvs, more, extras, faces.subarray(0, used), count, 0);
}

/**
 * Gives a triangle corners of its own if it faces away from its corners'
 * normals by more than `least`, or if those disagree. Then all is cut to size.
 */
export function finish(
  P: Float64Array,
  M: Float64Array,
  uvs: Float64Array,
  more: Float64Array,
  extras: number,
  faces: Uint32Array,
  count: number,
  least: number
) {
  const split: number[] = [];
  const own: number[] = [];
  for (let h = 0; h < faces.length; h += 3) {
    const a = 3 * faces[h];
    const b = 3 * faces[h + 1];
    const c = 3 * faces[h + 2];
    const mx = P[c] - P[a];
    const my = P[c + 1] - P[a + 1];
    const mz = P[c + 2] - P[a + 2];
    const fx = P[a] - P[b];
    const fy = P[a + 1] - P[b + 1];
    const fz = P[a + 2] - P[b + 2];
    let x = my * fz - mz * fy;
    let y = mz * fx - mx * fz;
    let z = mx * fy - my * fx;
    const one = 1 / Math.sqrt(x * x + y * y + z * z);
    x *= one;
    y *= one;
    z *= one;
    if (
      !(
        M[a] * x + M[a + 1] * y + M[a + 2] * z > least &&
        M[b] * x + M[b + 1] * y + M[b + 2] * z > least &&
        M[c] * x + M[c + 1] * y + M[c + 2] * z > least
      ) ||
      M[a] * M[b] + M[a + 1] * M[b + 1] + M[a + 2] * M[b + 2] < 0 ||
      M[a] * M[c] + M[a + 1] * M[c + 1] + M[a + 2] * M[c + 2] < 0 ||
      M[b] * M[c] + M[b + 1] * M[c + 1] + M[b + 2] * M[c + 2] < 0
    ) {
      split.push(h);
      own.push(x, y, z);
    }
  }
  const total = count + 3 * split.length;
  if (3 * total > P.length) {
    P = longer(P, 3 * total);
    M = longer(M, 3 * total);
    uvs = longer(uvs, 2 * total);
    more = longer(more, extras * total);
  }
  for (let q = 0; q < split.length; q++)
    for (let j = 0; j < 3; j++) {
      const from = faces[split[q] + j];
      for (let i = 0; i < 3; i++) {
        P[3 * count + i] = P[3 * from + i];
        M[3 * count + i] = own[3 * q + i];
      }
      uvs[2 * count] = uvs[2 * from];
      uvs[2 * count + 1] = uvs[2 * from + 1];
      for (let i = 0; i < extras; i++)
        more[extras * count + i] = more[extras * from + i];
      faces[split[q] + j] = count++;
    }
  return {
    positions: P.subarray(0, 3 * count),
    normals: M.subarray(0, 3 * count),
    faces,
    uvs: uvs.subarray(0, 2 * count),
    resolved: true,
    extraAttrs: more.subarray(0, extras * count),
  };
}

export function longer<
  T extends Float64Array | Uint8Array | Int32Array | Uint32Array,
>(a: T, length: number): T {
  const out = new (a.constructor as new (n: number) => T)(length);
  out.set(a);
  return out;
}

/** The mesh of `s`, or undefined to leave it to Desmos. */
export function surfaceMesh(s: Surface) {
  if (typeof s.dsmRaw !== "function" || !(s.resolution >= 3)) return undefined;
  const grid = s.jumpTolerance === undefined ? new Points(s) : new Heights(s);
  grid.run();
  return collect(s, grid);
}
