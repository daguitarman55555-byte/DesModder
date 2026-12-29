// Solids read from a graph, on the graphics card: how far each corner of a cell
// is from the nearest of them, in metres, less than nought inside. Held at two
// moments, so that what moves is met where it is at every step between them.

const MOST_SHEETS = 8;

const FILL = /* wgsl */ `
struct F { n: vec3<u32>, cell: f32, sheets: u32, full: u32, a: u32, b: u32, axes: array<vec4<u32>, 2> };
@group(0) @binding(0) var<uniform> f: F;
@group(0) @binding(1) var<storage, read> full: array<f32>;
@group(0) @binding(2) var<storage, read> flat_: array<vec2<f32>>;
@group(0) @binding(3) var to: texture_storage_3d<rgba16float, write>;
fn whole(x: f32) -> bool { return abs(x) < 1e30; }
// surfaces.ts distances(): a level over how steep it is.
fn off(g: vec3<u32>) -> f32 {
  let i = g.x + f.n.x * (g.y + f.n.y * g.z);
  let v = full[i];
  // Where it is not defined nothing stands.
  if (!(v < 1e30)) { return 0.25; }
  let steps = vec3<u32>(1u, f.n.x, f.n.x * f.n.y);
  var steep = 0.0;
  for (var a = 0; a < 3; a++) {
    var lo = v;
    var hi = v;
    var wide = 2.0;
    if (g[a] > 0u) { lo = full[i - steps[a]]; } else { wide = 1.0; }
    if (g[a] + 1u < f.n[a]) { hi = full[i + steps[a]]; } else { wide = 1.0; }
    if (!whole(lo)) { lo = v; wide = 1.0; }
    if (!whole(hi)) { hi = v; wide = 1.0; }
    let s = (hi - lo) / (wide * f.cell);
    steep += s * s;
  }
  return clamp(v / max(sqrt(steep), 1e-9), -0.25, 0.25);
}
@compute @workgroup_size(4, 4, 4) fn fill(@builtin(global_invocation_id) g: vec3<u32>) {
  if (any(g >= f.n)) { return; }
  var d = 0.25;
  if (f.full == 1u) { d = full[g.x + f.n.x * (g.y + f.n.y * g.z)]; }
  if (f.full == 2u) { d = off(g); }
  for (var k = 0u; k < f.sheets; k++) {
    let axis = f.axes[k / 4u][k % 4u];
    var at = vec2<u32>(g.y, g.z);
    var wide = f.n.y;
    if (axis == 1u) { at = vec2<u32>(g.x, g.z); wide = f.n.x; }
    if (axis == 2u) { at = vec2<u32>(g.x, g.y); wide = f.n.x; }
    let long = max(f.n.x, max(f.n.y, f.n.z));
    let s = flat_[k * long * long + at.x + wide * at.y];
    d = min(d, (f32(g[axis]) * f.cell - s.x) * s.y);
  }
  textureStore(to, g, vec4<f32>(max(d, -0.25)));
}`;

/** As many equations as the card is given at once. */
const MOST_EQUATIONS = 48;
/**
 * What equations are written with (lattice.ts onCard): Desmos's numbers may be
 * without end or not numbers at all, and the card promises nothing of those. So
 * 1e15 stands for no end here, and 1e35 for what is not a number.
 */
const ARITHMETIC = /* wgsl */ `
const NOT = 1e35;
fn is(x: f32) -> bool { return abs(x) < 1e24; }
fn at(i: u32) -> f32 { return tab[i]; }
fn over(a: f32, b: f32) -> f32 {
  if (!is(a) || !is(b)) { return NOT; }
  if (b == 0.0) { return select(sign(a) * 1e15, NOT, a == 0.0); }
  return a / b;
}
fn ln_(x: f32) -> f32 {
  if (!is(x) || x < 0.0) { return NOT; }
  if (x == 0.0) { return -1e15; }
  return log(x);
}
fn sqrt_(x: f32) -> f32 {
  if (!is(x) || x < 0.0) { return NOT; }
  return sqrt(x);
}
fn exp_(x: f32) -> f32 {
  if (!is(x)) { return NOT; }
  return exp(min(x, 34.0));
}
${["sin", "cos", "tan", "atan", "tanh"]
  .map(
    (f) => `fn ${f}_(x: f32) -> f32 {
  if (!is(x)) { return NOT; }
  return ${f}(x);
}`
  )
  .join("\n")}`;
/** surfaces.ts distances() of one level: that over how steep it is. */
const OFF = (name, cell) => /* wgsl */ `
fn ${name}_off(g: vec3<u32>) -> f32 {
  let v = ${name}(g);
  // Where it is not defined nothing stands.
  if (!is(v)) { return 0.25; }
  if (abs(v) > 1e12) { return 0.25 * sign(v); }
  var steep = 0.0;
  for (var a = 0; a < 3; a++) {
    var lo = v;
    var hi = v;
    var wide = 2.0;
    var there = g;
    if (g[a] > 0u) { there[a] = g[a] - 1u; lo = ${name}(there); } else { wide = 1.0; }
    if (g[a] + 1u < N[a]) { there[a] = g[a] + 1u; hi = ${name}(there); } else { wide = 1.0; }
    if (!(abs(lo) < 1e12)) { lo = v; wide = 1.0; }
    if (!(abs(hi) < 1e12)) { hi = v; wide = 1.0; }
    let s = (hi - lo) / (wide * ${cell});
    steep += s * s;
  }
  return clamp(v / max(sqrt(steep), 1e-9), -0.25, 0.25);
}`;
/**
 * One equation, worked out where it is wanted: the nearer of it and what is in
 * `near` already. Where it is cut off, it is as far as the further of the two;
 * `thin`, it is a plate.
 */
const EQUATION = ({ code, limit, thin }, n, cell) => /* wgsl */ `
@group(0) @binding(0) var<storage, read_write> near: array<f32>;
@group(0) @binding(1) var<storage, read> tab: array<f32>;
const N = vec3<u32>(${n.map((k) => `${k}u`).join()});
${ARITHMETIC}
fn level(g: vec3<u32>) -> f32 { return tab[1] * (${code}); }
${OFF("level", cell)}
${limit ? `fn limit(g: vec3<u32>) -> f32 { return ${limit}; }${OFF("limit", cell)}` : ""}
@compute @workgroup_size(4, 4, 4) fn main(@builtin(global_invocation_id) g: vec3<u32>) {
  if (any(g >= N)) { return; }
  var d = level_off(g);
  ${thin ? `d = abs(d) - 0.75 * ${cell};` : ""}
  ${limit ? "d = max(d, limit_off(g));" : ""}
  let i = g.x + N.x * (g.y + N.y * g.z);
  near[i] = select(min(near[i], d), d, tab[0] > 0.0);
}`;

/**
 * Plates, as plate() in surfaces.ts: each corner is as far off as the nearest
 * point of the plate says. How near that is and what it says are one number, so
 * that the least of all is found without asking twice.
 */
const PLATE = (n, cell) => /* wgsl */ `
@group(0) @binding(0) var<storage, read_write> near: array<f32>;
@group(0) @binding(1) var<storage, read> points: array<f32>;
@group(0) @binding(2) var<storage, read_write> best: array<atomic<u32>>;
@group(0) @binding(3) var<uniform> say: vec4<u32>;
const N = vec3<i32>(${n.join()});
const REACH = 3.0;
@compute @workgroup_size(64) fn splat(@builtin(global_invocation_id) id: vec3<u32>) {
  if (id.x >= say.x) { return; }
  let q = 6u * id.x;
  let x = vec3<f32>(points[q], points[q + 1u], points[q + 2u]);
  let n = vec3<f32>(points[q + 3u], points[q + 4u], points[q + 5u]);
  if (any(x < vec3<f32>(-REACH)) || any(x > vec3<f32>(N) + REACH)) { return; }
  let lo = max(vec3<i32>(ceil(x - REACH)), vec3<i32>(0));
  let hi = min(vec3<i32>(floor(x + REACH)), N - 1);
  for (var k = lo.z; k <= hi.z; k++) {
    for (var j = lo.y; j <= hi.y; j++) {
      for (var i = lo.x; i <= hi.x; i++) {
        let r = vec3<f32>(f32(i), f32(j), f32(k)) - x;
        let d2 = dot(r, r);
        let along = abs(dot(r, n));
        let aside = sqrt(max(0.0, d2 - along * along));
        // Past the sheet's rim it is as far as its last point.
        let off = select(along, sqrt(d2), aside > 1.6);
        let both = (u32(d2 * 2400.0) << 16u) | u32(off * 12000.0);
        atomicMin(&best[i + N.x * (j + N.y * k)], both);
      }
    }
  }
}
@compute @workgroup_size(4, 4, 4) fn lay(@builtin(global_invocation_id) g: vec3<u32>) {
  if (any(vec3<i32>(g) >= N)) { return; }
  let i = g.x + u32(N.x) * (g.y + u32(N.y) * g.z);
  let b = atomicExchange(&best[i], 0xffffffffu);
  var d = REACH;
  if (b != 0xffffffffu) { d = f32(b & 0xffffu) / 12000.0 - 0.75; }
  d *= ${cell};
  near[i] = select(min(near[i], d), d, say.y == 1u);
}`;

const compiled = new WeakMap();

export class DrawnSolid {
  drawn = true;
  /** What each equation is handed. */
  tabs = [];
  says = [];

  constructor(device, size, cell) {
    this.device = device;
    this.cell = cell;
    /** The programs of equations by their code: the next tank's too. */
    if (!compiled.has(device)) compiled.set(device, new Map());
    this.programs = compiled.get(device);
    this.nodes = size.map((n) => n + 1);
    const [nx, ny, nz] = this.nodes;
    this.long = Math.max(nx, ny, nz);
    this.values = new Float32Array(nx * ny * nz).fill(0.25);
    this.textures = [0, 1].map(() =>
      device.createTexture({
        size: this.nodes,
        dimension: "3d",
        format: "rgba16float",
        usage:
          GPUTextureUsage.STORAGE_BINDING | GPUTextureUsage.TEXTURE_BINDING,
      })
    );
    const views = this.textures.map((t) => t.createView());
    const buffer = (bytes, usage) =>
      device.createBuffer({
        size: bytes,
        usage: usage | GPUBufferUsage.COPY_DST,
      });
    this.uniform = buffer(16, GPUBufferUsage.UNIFORM);
    this.full = buffer(4 * nx * ny * nz, GPUBufferUsage.STORAGE);
    this.flat = buffer(
      8 * MOST_SHEETS * this.long * this.long,
      GPUBufferUsage.STORAGE
    );
    this.said = buffer(64, GPUBufferUsage.UNIFORM);
    const module = device.createShaderModule({ code: FILL });
    this.filler = device.createComputePipeline({
      layout: "auto",
      compute: { module, entryPoint: "fill" },
    });
    this.fills = views.map((view) =>
      device.createBindGroup({
        layout: this.filler.getBindGroupLayout(0),
        entries: [
          ...[this.said, this.full, this.flat].map((b, binding) => ({
            binding,
            resource: { buffer: b },
          })),
          { binding: 3, resource: view },
        ],
      })
    );
    const seen = GPUShaderStage.COMPUTE | GPUShaderStage.FRAGMENT;
    this.layout = device.createBindGroupLayout({
      entries: [
        { binding: 0, visibility: seen, texture: { viewDimension: "3d" } },
        { binding: 1, visibility: seen, texture: { viewDimension: "3d" } },
        { binding: 2, visibility: seen, sampler: {} },
        { binding: 3, visibility: seen, buffer: {} },
      ],
    });
    const sampler = device.createSampler({
      magFilter: "linear",
      minFilter: "linear",
    });
    this.groups = [0, 1].map((from) =>
      device.createBindGroup({
        layout: this.layout,
        entries: [
          { binding: 0, resource: views[from] },
          { binding: 1, resource: views[1 - from] },
          { binding: 2, resource: sampler },
          { binding: 3, resource: { buffer: this.uniform } },
        ],
      })
    );
    this.from = 0;
    const plates = device.createShaderModule({
      code: PLATE(this.nodes, this.cell),
    });
    const bound = device.createBindGroupLayout({
      entries: ["storage", "read-only-storage", "storage", "uniform"].map(
        (type, binding) => ({
          binding,
          visibility: GPUShaderStage.COMPUTE,
          buffer: { type },
        })
      ),
    });
    const layout = device.createPipelineLayout({ bindGroupLayouts: [bound] });
    Promise.all(
      ["splat", "lay"].map((entryPoint) =>
        device.createComputePipelineAsync({
          layout,
          compute: { module: plates, entryPoint },
        })
      )
    ).then(
      ([splat, lay]) => {
        if (this.gone) return;
        this.best = buffer(4 * nx * ny * nz, GPUBufferUsage.STORAGE);
        const none = new Uint32Array(nx * ny * nz).fill(0xffffffff);
        device.queue.writeBuffer(this.best, 0, none);
        this.plates = { splat, lay, bound };
      },
      () => {}
    );
  }

  /**
   * Whether an equation can be worked out on the card now. Asked for the first
   * time it is compiled in the background, and can be a moment later.
   */
  knows(equation) {
    const { programs, device } = this;
    const code = this.named(equation);
    if (!programs.has(code)) {
      programs.set(code, undefined);
      const module = device.createShaderModule({
        code: EQUATION(equation, this.nodes, this.cell),
      });
      device
        .createComputePipelineAsync({
          layout: "auto",
          compute: { module, entryPoint: "main" },
        })
        .then(
          (made) => programs.set(code, made),
          () => {}
        );
    }
    return programs.get(code) !== undefined;
  }

  named({ code, limit, thin }) {
    return [this.nodes, code, limit, thin].join("|");
  }
  destroy() {
    const { uniform, full, flat, said, best, tabs, says, textures } = this;
    for (const o of [uniform, full, flat, said, best, ...tabs, ...says])
      o?.destroy();
    for (const t of textures) t.destroy();
    this.gone = true;
  }

  /** The buffer the k-th equation's numbers go in. */
  tabFor(k, bytes) {
    if (!(this.tabs[k]?.size >= bytes)) {
      this.tabs[k]?.destroy();
      this.tabs[k] = this.device.createBuffer({
        size: Math.max(bytes, 8192),
        usage: GPUBufferUsage.STORAGE | GPUBufferUsage.COPY_DST,
      });
    }
    return this.tabs[k];
  }

  get group() {
    return this.groups[this.from];
  }

  /**
   * From where it is now to `shape`, over the next `seconds` of water. A shape
   * has how far off each corner is, as `values`, sheets, and equations the card
   * knows; or for the first, one equation's `level` there.
   */
  move(shape, seconds) {
    this.changes = (this.changes ?? 0) + 1;
    this.from = 1 - this.from;
    this.write(shape, [1 - this.from]);
    this.when(seconds);
  }
  /** There at once, as if it had always been. */
  put(shape) {
    this.changes = (this.changes ?? 0) + 1;
    this.write(shape, [0, 1]);
    this.when(1);
  }

  when(seconds) {
    this.device.queue.writeBuffer(
      this.uniform,
      0,
      new Float32Array([this.cell, seconds, 0, 0])
    );
  }

  write({ values, level, sheets = [], equations = [], plates = [] }, which) {
    const { queue } = this.device;
    if (values) {
      this.values = values;
      queue.writeBuffer(this.full, 0, values);
    }
    if (level)
      // The card may take a NaN for any number: nothing stands there.
      queue.writeBuffer(this.full, 0, level);
    sheets.forEach(({ columns }, k) =>
      queue.writeBuffer(this.flat, 8 * k * this.long * this.long, columns)
    );
    const said = new Uint32Array(16);
    said.set(this.nodes);
    new Float32Array(said.buffer)[3] = this.cell;
    const full = values || equations.length + plates.length > 0;
    said.set([sheets.length, level ? 2 : full ? 1 : 0], 4);
    said.set(
      sheets.map(({ axis }) => axis),
      8
    );
    queue.writeBuffer(this.said, 0, said);
    const encoder = this.device.createCommandEncoder();
    const pass = encoder.beginComputePass();
    const all = this.nodes.map((n) => Math.ceil(n / 4));
    equations.forEach((equation, k) => {
      const { tab, above } = equation;
      tab[0] = k === 0 && !values ? 1 : 0;
      tab[1] = above ? -1 : 1;
      const buffer = this.tabFor(k, tab.byteLength);
      queue.writeBuffer(buffer, 0, tab);
      const program = this.programs.get(this.named(equation));
      pass.setPipeline(program);
      pass.setBindGroup(
        0,
        this.device.createBindGroup({
          layout: program.getBindGroupLayout(0),
          entries: [this.full, buffer].map((b, binding) => ({
            binding,
            resource: { buffer: b },
          })),
        })
      );
      pass.dispatchWorkgroups(...all);
    });
    plates.forEach((points, k) => {
      const buffer = this.tabFor(equations.length + k, points.byteLength);
      queue.writeBuffer(buffer, 0, points);
      const count = points.length / 6;
      const said = (this.says[k] ??= this.device.createBuffer({
        size: 16,
        usage: GPUBufferUsage.UNIFORM | GPUBufferUsage.COPY_DST,
      }));
      const first = k === 0 && !values && equations.length === 0 ? 1 : 0;
      queue.writeBuffer(said, 0, new Uint32Array([count, first, 0, 0]));
      const { splat, lay, bound } = this.plates;
      pass.setBindGroup(
        0,
        this.device.createBindGroup({
          layout: bound,
          entries: [this.full, buffer, this.best, said].map((b, binding) => ({
            binding,
            resource: { buffer: b },
          })),
        })
      );
      pass.setPipeline(splat);
      pass.dispatchWorkgroups(Math.ceil(count / 64));
      pass.setPipeline(lay);
      pass.dispatchWorkgroups(...all);
    });
    pass.setPipeline(this.filler);
    for (const k of which) {
      pass.setBindGroup(0, this.fills[k]);
      pass.dispatchWorkgroups(...all);
    }
    pass.end();
    queue.submit([encoder.finish()]);
  }

  /** How far off here is, from the nearest corner, as last sent in full. */
  at(x, y, z) {
    const [nx, ny] = this.nodes;
    const { cell } = this;
    const i = Math.round(x / cell);
    const j = Math.round(y / cell);
    const k = Math.round(z / cell);
    return this.values[i + nx * (j + ny * k)];
  }
}
DrawnSolid.MOST_SHEETS = MOST_SHEETS;
DrawnSolid.MOST_EQUATIONS = MOST_EQUATIONS;
