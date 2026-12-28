/**
 * What a field gives each arrow or point, worked out once and kept.
 *
 * The renderers used to evaluate the field in the vertex shader that draws: an
 * arrow's 150 vertices worked out the same arrow 150 times, and a turn of the
 * view worked all of it out again though nothing had changed but the camera.
 * Here a fragment shader runs once for each item, a pixel each, into float
 * textures, and the drawing reads those.
 */
import { linkProgram3D, uniformsOf, type Uniforms } from "./program3d";

/**
 * A colour as one float, whole numbers to 2^24 being exact in it, and -1 for
 * none; and back.
 */
export const PACK_GLSL = `
float vtPack(vec3 rgb) {
  uvec3 c = uvec3(clamp(rgb, 0.0, 1.0) * 255.0 + 0.5);
  return float(c.r | (c.g << 8) | (c.b << 16));
}
`;
export const UNPACK_GLSL = `
vec4 vtUnpack(float packed_) {
  if (packed_ < 0.0) return vec4(0.0);
  uint c = uint(packed_);
  return vec4(vec3(uvec3(c, c >> 8, c >> 16) & 255u) / 255.0, 1.0);
}
`;

/** Which item a fragment is, in the shader that works them out. */
export const ITEM_GLSL = `
uniform int u_itemsAcross;
int vtItem() {
  ivec2 q = ivec2(gl_FragCoord.xy);
  return q.y * u_itemsAcross + q.x;
}
`;

export const FULLSCREEN_VERTEX = `#version 300 es
const vec2 P[3] = vec2[3](vec2(-1.0, -1.0), vec2(3.0, -1.0), vec2(-1.0, 3.0));
void main() { gl_Position = vec4(P[gl_VertexID], 0.0, 1.0); }
`;

interface Sheet {
  count: number;
  /** Its first texture on the way to the CPU, to be sorted. */
  coming?: { buffer: WebGLBuffer; fence: WebGLSync };
  framebuffer: WebGLFramebuffer;
  textures: WebGLTexture[];
  key: string;
}

export class Bake {
  private readonly program: WebGLProgram;
  private readonly uniforms: Uniforms;
  private sheets: Sheet[] = [];
  private size: [number, number] = [0, 0];

  constructor(
    private readonly gl: WebGL2RenderingContext,
    /** Its outputs are `layout(location = i) out vec4`, `outputs` of them. */
    fragment: string,
    private readonly outputs: number,
    /** Sheets to keep: more than one to work out ahead of drawing. */
    private readonly kept = 1
  ) {
    this.program = linkProgram3D(gl, FULLSCREEN_VERTEX, fragment);
    this.uniforms = uniformsOf(gl, this.program);
  }

  /** Items to a row of the textures, which are otherwise read by index. */
  get across() {
    return this.size[0];
  }

  /** The sheet that holds what `key` stands for, if one does. */
  holding(key: string) {
    const at = this.sheets.findIndex((s) => s.key === key);
    return at < 0 ? undefined : at;
  }

  /**
   * Works `count` items out into a sheet, unless it holds what `key`,
   * everything they depend on, stands for. Needs a vertex array without
   * attributes bound. Returns whether it did.
   */
  run(count: number, key: string, upload: (u: Uniforms) => void, into = 0) {
    const { gl } = this;
    const w = Math.max(1, Math.ceil(Math.sqrt(count)));
    const h = Math.max(1, Math.ceil(count / w));
    if (w !== this.size[0] || h !== this.size[1]) this.resize(w, h);
    const sheet = this.sheets[into];
    if (sheet.key === key) return false;
    sheet.key = key;
    sheet.count = count;
    this.stopWaiting(sheet);
    gl.disable(gl.BLEND);
    gl.disable(gl.DEPTH_TEST);
    gl.useProgram(this.program);
    upload(this.uniforms);
    gl.uniform1i(this.uniforms.u_itemsAcross, w);
    gl.bindFramebuffer(gl.FRAMEBUFFER, sheet.framebuffer);
    gl.viewport(0, 0, w, h);
    gl.drawArrays(gl.TRIANGLES, 0, 3);
    gl.bindFramebuffer(gl.FRAMEBUFFER, null);
    return true;
  }

  /**
   * How many items there are to draw, and a step towards there being fewer.
   *
   * Items whose fourth number is negative are not there, but each still costs
   * a read to find out. Once the GPU has finished with the sheet, without
   * waiting for it, the ones that are there are put first. For a sheet with
   * one output, called each time it is drawn.
   */
  packed(sheet = 0) {
    const { gl } = this;
    const s = this.sheets[sheet];
    const [w, h] = this.size;
    if (s.coming === undefined) {
      if (s.count < 0) return -s.count - 1;
      const buffer = gl.createBuffer();
      gl.bindBuffer(gl.PIXEL_PACK_BUFFER, buffer);
      gl.bufferData(gl.PIXEL_PACK_BUFFER, w * h * 16, gl.STREAM_READ);
      gl.bindFramebuffer(gl.FRAMEBUFFER, s.framebuffer);
      gl.readPixels(0, 0, w, h, gl.RGBA, gl.FLOAT, 0);
      gl.bindFramebuffer(gl.FRAMEBUFFER, null);
      gl.bindBuffer(gl.PIXEL_PACK_BUFFER, null);
      const fence = gl.fenceSync(gl.SYNC_GPU_COMMANDS_COMPLETE, 0);
      if (fence === null) gl.deleteBuffer(buffer);
      else s.coming = { buffer, fence };
      gl.flush();
      return s.count;
    }
    if (gl.getSyncParameter(s.coming.fence, gl.SYNC_STATUS) !== gl.SIGNALED)
      return s.count;
    const items = new Float32Array(w * h * 4);
    gl.bindBuffer(gl.PIXEL_PACK_BUFFER, s.coming.buffer);
    gl.getBufferSubData(gl.PIXEL_PACK_BUFFER, 0, items);
    gl.bindBuffer(gl.PIXEL_PACK_BUFFER, null);
    this.stopWaiting(s);
    let there = 0;
    for (let i = 0; i < s.count; i++)
      if (items[4 * i + 3] >= 0)
        items.copyWithin(4 * there++, 4 * i, 4 * i + 4);
    const rows = Math.ceil(there / w);
    gl.activeTexture(gl.TEXTURE0);
    gl.bindTexture(gl.TEXTURE_2D, s.textures[0]);
    if (rows > 0)
      gl.texSubImage2D(
        gl.TEXTURE_2D,
        0,
        0,
        0,
        w,
        rows,
        gl.RGBA,
        gl.FLOAT,
        items.subarray(0, 4 * w * rows)
      );
    // Marked as sorted by being negative; none at all is -1.
    s.count = -there - 1;
    return there;
  }

  private stopWaiting(sheet: Sheet) {
    if (sheet.coming === undefined) return;
    this.gl.deleteBuffer(sheet.coming.buffer);
    this.gl.deleteSync(sheet.coming.fence);
    sheet.coming = undefined;
  }

  /** Binds a sheet's textures from unit `first` on. */
  bind(sheet: number, first: number) {
    const { gl } = this;
    this.sheets[sheet].textures.forEach((t, i) => {
      gl.activeTexture(gl.TEXTURE0 + first + i);
      gl.bindTexture(gl.TEXTURE_2D, t);
    });
    gl.activeTexture(gl.TEXTURE0);
  }

  private resize(w: number, h: number) {
    const { gl } = this;
    this.forget();
    this.size = [w, h];
    this.sheets = Array.from({ length: this.kept }, () => {
      const framebuffer = gl.createFramebuffer();
      gl.bindFramebuffer(gl.FRAMEBUFFER, framebuffer);
      gl.activeTexture(gl.TEXTURE0);
      const textures = Array.from({ length: this.outputs }, (_, i) => {
        const t = gl.createTexture();
        gl.bindTexture(gl.TEXTURE_2D, t);
        gl.texStorage2D(gl.TEXTURE_2D, 1, gl.RGBA32F, w, h);
        gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.NEAREST);
        gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.NEAREST);
        gl.framebufferTexture2D(
          gl.FRAMEBUFFER,
          gl.COLOR_ATTACHMENT0 + i,
          gl.TEXTURE_2D,
          t,
          0
        );
        return t;
      });
      gl.drawBuffers(textures.map((_, i) => gl.COLOR_ATTACHMENT0 + i));
      return { framebuffer, textures, key: "", count: 0 };
    });
    gl.bindFramebuffer(gl.FRAMEBUFFER, null);
  }

  private forget() {
    for (const sheet of this.sheets) {
      const { framebuffer, textures } = sheet;
      this.stopWaiting(sheet);
      for (const t of textures) this.gl.deleteTexture(t);
      this.gl.deleteFramebuffer(framebuffer);
    }
    this.sheets = [];
  }

  dispose() {
    this.forget();
    this.gl.deleteProgram(this.program);
  }
}
