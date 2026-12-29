/**
 * Puts particles near each other in the tank near each other in memory.
 *
 * They begin that way and drift apart as the water is stirred. After some
 * minutes every particle had to fetch its corner of the grid from afar, and a
 * step cost twice what it had. All of them at once would take as much memory
 * again, so it is done a lot at a time, by counting: how many there are in every
 * 2 by 2 by 2 cells, where each such block's begin, and then each to its place.
 */
const WGSL = /* wgsl */ `
struct P { x: vec4<f32>, v: vec4<f32>, a: vec4<f32>, b: vec4<f32>, c: vec4<f32> };
struct U { n: vec3<i32>, keys: u32, wide: f32, from_: u32, many: u32, no: u32 };
@group(0) @binding(0) var<uniform> u: U;
@group(0) @binding(1) var<storage, read_write> part: array<P>;
@group(0) @binding(2) var<storage, read_write> to: array<P>;
@group(0) @binding(3) var<storage, read_write> tally: array<atomic<u32>>; // of every block, then of every 256
fn key(x: vec3<f32>) -> u32 {
  let c = clamp(vec3<i32>(x / u.wide), vec3<i32>(0), u.n - 1);
  return u32(c.x + u.n.x * (c.y + u.n.y * c.z));
}
@compute @workgroup_size(256) fn wipe(@builtin(global_invocation_id) g: vec3<u32>) {
  if (g.x < u.keys) { atomicStore(&tally[g.x], 0u); }
}
@compute @workgroup_size(64) fn count(@builtin(global_invocation_id) g: vec3<u32>) {
  if (g.x < u.many) { atomicAdd(&tally[key(part[u.from_ + g.x].x.xyz)], 1u); }
}
// A block's number becomes how many come before it of its 256.
@compute @workgroup_size(1) fn sum(@builtin(workgroup_id) g: vec3<u32>) {
  var t = 0u;
  for (var k = 256u * g.x; k < min(256u * (g.x + 1u), u.keys); k++) {
    let own = atomicLoad(&tally[k]);
    atomicStore(&tally[k], t);
    t += own;
  }
  atomicStore(&tally[u.keys + g.x], t);
}
@compute @workgroup_size(1) fn sums() {
  var t = 0u;
  for (var k = u.keys; k < u.keys + (u.keys + 255u) / 256u; k++) {
    let own = atomicLoad(&tally[k]);
    atomicStore(&tally[k], t);
    t += own;
  }
}
@compute @workgroup_size(64) fn place(@builtin(global_invocation_id) g: vec3<u32>) {
  if (g.x >= u.many) { return; }
  let q = part[u.from_ + g.x];
  let k = key(q.x.xyz);
  to[atomicLoad(&tally[u.keys + k / 256u]) + atomicAdd(&tally[k], 1u)] = q;
}
`;

const PARTICLE = 80; // bytes
/** As many at once. */
const LOT = 1 << 19;

export class Order {
  /** `tally` is only borrowed: it is overwritten. */
  constructor(device, { size, cell, tally }) {
    this.device = device;
    this.blocks = size.map((n) => Math.ceil(n / 2));
    this.keys = this.blocks.reduce((a, b) => a * b, 1);
    this.wide = 2 * cell;
    this.tally = tally;
    this.next = 0;
    this.uniform = device.createBuffer({
      size: 32,
      usage: GPUBufferUsage.UNIFORM | GPUBufferUsage.COPY_DST,
    });
  }

  async build() {
    const { device } = this;
    const module = device.createShaderModule({ code: WGSL });
    this.layout = device.createBindGroupLayout({
      entries: ["uniform", "storage", "storage", "storage"].map(
        (type, binding) => ({
          binding,
          visibility: GPUShaderStage.COMPUTE,
          buffer: { type },
        })
      ),
    });
    const layout = device.createPipelineLayout({
      bindGroupLayouts: [this.layout],
    });
    this.pipes = await Promise.all(
      ["wipe", "count", "sum", "sums", "place"].map((entryPoint) =>
        device.createComputePipelineAsync({
          layout,
          compute: { module, entryPoint },
        })
      )
    );
  }

  /** Room to put a lot of these particles down in. */
  bind(particles) {
    const { device } = this;
    this.particles = particles;
    const size = Math.min(LOT * PARTICLE, particles.size);
    if (this.aside?.size !== size) {
      const before = this.aside;
      // What is under way may still be using the old one.
      if (before)
        device.queue.onSubmittedWorkDone().then(() => before.destroy());
      this.aside = device.createBuffer({
        size,
        usage: GPUBufferUsage.STORAGE | GPUBufferUsage.COPY_SRC,
      });
    }
    this.group = device.createBindGroup({
      layout: this.layout,
      entries: [this.uniform, particles, this.aside, this.tally].map(
        (buffer, binding) => ({ binding, resource: { buffer } })
      ),
    });
  }

  /** Orders the next lot of `count` particles; one call to an encoder. */
  run(encoder, count) {
    if (count === 0) return;
    if (this.next >= count) this.next = 0;
    const from = this.next;
    // The last lot is a whole one too, or a few would have the tank to themselves.
    const start = Math.max(0, Math.min(from, count - LOT));
    const many = Math.min(LOT, count - start);
    this.next = from + LOT;
    const { keys, wide } = this;
    const data = new ArrayBuffer(32);
    new Int32Array(data).set([...this.blocks, keys]);
    new Float32Array(data, 16, 1)[0] = wide;
    new Uint32Array(data, 20).set([start, many, 0]);
    this.device.queue.writeBuffer(this.uniform, 0, data);
    const pass = encoder.beginComputePass();
    pass.setBindGroup(0, this.group);
    const [lots, sums] = [Math.ceil(many / 64), Math.ceil(keys / 256)];
    [sums, lots, sums, 1, lots].forEach((groups, k) => {
      pass.setPipeline(this.pipes[k]);
      pass.dispatchWorkgroups(groups);
    });
    pass.end();
    encoder.copyBufferToBuffer(
      this.aside,
      0,
      this.particles,
      start * PARTICLE,
      many * PARTICLE
    );
  }

  destroy() {
    this.uniform.destroy();
    this.aside?.destroy();
  }
}
