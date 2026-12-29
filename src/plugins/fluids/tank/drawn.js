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

export class DrawnSolid {
  drawn = true;

  constructor(device, size, cell) {
    this.device = device;
    this.cell = cell;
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
  }

  get group() {
    return this.groups[this.from];
  }

  /**
   * From where it is now to `shape`, over the next `seconds` of water. A shape
   * has how far off each corner is, as `values`, or sheets, or both; or for
   * the first, one equation's `level` there.
   */
  move(shape, seconds) {
    this.from = 1 - this.from;
    this.write(shape, [1 - this.from]);
    this.when(seconds);
  }
  /** There at once, as if it had always been. */
  put(shape) {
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

  write({ values, level, sheets = [] }, which) {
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
    said.set([sheets.length, level ? 2 : values ? 1 : 0], 4);
    said.set(
      sheets.map(({ axis }) => axis),
      8
    );
    queue.writeBuffer(this.said, 0, said);
    const encoder = this.device.createCommandEncoder();
    const pass = encoder.beginComputePass();
    pass.setPipeline(this.filler);
    for (const k of which) {
      pass.setBindGroup(0, this.fills[k]);
      pass.dispatchWorkgroups(...this.nodes.map((n) => Math.ceil(n / 4)));
    }
    pass.end();
    queue.submit([encoder.finish()]);
  }

  /** How far off here is, from the nearest corner, as last sent in full. */
  at(x, y, z) {
    const [nx, ny] = this.nodes;
    const [i, j, k] = [x, y, z].map((c) => Math.round(c / this.cell));
    return this.values[i + nx * (j + ny * k)];
  }
}
DrawnSolid.MOST_SHEETS = MOST_SHEETS;
