import { clipPrimitive } from "./clip";
import {
  cameraFromRedrawResult,
  mathToClip,
  projectToScreen,
} from "../../../src/field-rendering/camera3d";
import { program } from "../vector-3d-arrows/gl";
import {
  curve,
  arrows,
  characteristicRows,
  colourMap,
  colouredSurface,
  point,
} from "../../../src/plugins/ode-fields/desmos3d";
import { COLOR_STOPS, colorAt, vertexNormals, type P3 } from "./surface";

// The surface shader: u is the height, blended through the colour map per
// pixel, and lit by an interpolated normal, so neither the colour nor the
// light steps from triangle to triangle. Lit from both sides, as the
// camera may look from under the sheet. Pixels outside the box are dropped,
// as Desmos drops its own surfaces there.
const SURFACE_VERTEX = `#version 300 es
in vec3 p;in vec3 n;uniform mat4 m;
out vec3 world;out vec3 normal;
void main(){world=p;normal=n;gl_Position=m*vec4(p,1.);}`;
const SURFACE_FRAGMENT = `#version 300 es
precision highp float;
in vec3 world;in vec3 normal;
uniform vec2 range;uniform vec3 stops[${COLOR_STOPS.length}];
uniform vec3 lo;uniform vec3 hi;
out vec4 c;
void main(){
  if(any(lessThan(world,lo))||any(greaterThan(world,hi)))discard;
  float t=clamp((world.z-range.x)/max(range.y-range.x,1e-12),0.,1.)*${COLOR_STOPS.length - 1}.;
  int i=min(int(floor(t)),${COLOR_STOPS.length - 2});
  vec3 col=mix(stops[i],stops[i+1],t-float(i));
  float light=0.55+0.45*abs(dot(normalize(normal),normalize(vec3(0.35,0.45,1.))));
  c=vec4(col*light,1.);
}`;
/** A colour as #rrggbb, darkened by `light` (1 is unchanged). */
function hex(rgb: P3, light = 1) {
  return (
    "#" +
    rgb
      .map((v) =>
        Math.round(Math.min(1, Math.max(0, v * light)) * 255)
          .toString(16)
          .padStart(2, "0")
      )
      .join("")
  );
}
/** The same light as the shader, from the up component of a unit normal. */
function shade(nz: number) {
  return 0.55 + 0.45 * nz;
}
export const PREFIX =
  "odemock" + Math.random().toString(36).slice(2).replace(/[0-9]/g, "a");
export function* nativeRows(scene: any): Generator<any> {
  for (const [i, p] of (scene.markers ?? []).entries())
    yield {
      id: PREFIX + "eq" + i,
      latex: point(p),
      secret: true,
      color: "#000000",
      pointSize: "9",
    };
  for (const [i, c] of scene.curves.entries()) {
    for (let k = 0; k < c.points.length - 1; k += 119)
      // Grey characteristics are guides over a surface: thin, so they do
      // not hide it, as the default tubes did.
      yield* curve(`${PREFIX}c${i}n${k}`, c.points.slice(k, k + 120), {
        color: c.color,
        width: c.color === "#555555" ? 1 : undefined,
      });
    const pairs = [];
    for (let k = 100; k < c.points.length; k += 100)
      pairs.push([c.points[Math.max(0, k - 4)], c.points[k]]);
    if (pairs.length)
      yield* arrows(
        `${PREFIX}h${i}`,
        pairs.map((a) => a[0]),
        pairs.map((a) => a[1]),
        { color: c.color }
      );
  }
  for (const [i, p] of (scene.profile ?? []).entries())
    for (let k = 0; k < p.length - 1; k += 119)
      yield* curve(`${PREFIX}p${i}n${k}`, p.slice(k, k + 120), {
        color: "#000000",
        width: 4,
      });
  for (let i = 0; i < scene.arrows.length; i += 120) {
    const a = scene.arrows.slice(i, i + 120);
    yield* arrows(
      PREFIX + "a" + i,
      a.map((a: any) => a[0]),
      a.map((a: any) => a[1]),
      { color: "#888888" }
    );
  }
  const tris = [...scene.triangles, ...(scene.walls ?? [])];
  const f = scene.formula;
  if (tris.length || f) {
    let lo = Infinity,
      hi = -Infinity;
    for (const t of tris)
      for (const p of t) {
        lo = Math.min(lo, p[2]);
        hi = Math.max(hi, p[2]);
      }
    for (const u of f?.g ?? []) {
      lo = Math.min(lo, u);
      hi = Math.max(hi, u);
    }
    // Coloured by height at every pixel by Desmos, through the same map as
    // the overlays. These rows carry colorLatex, so main.ts writes them
    // with setState (SURFACE_KEY).
    if (f) {
      const map = colourMap(SURFACE_KEY + "f", lo, hi);
      yield map.row;
      yield* characteristicRows(SURFACE_KEY + "f", f, map.name);
    }
    if (tris.length) yield* colouredSurface(SURFACE_KEY + "w", tris, lo, hi);
  }
}
/** Ids of the native surface's rows start with this. */
export const SURFACE_KEY = PREFIX + "s";
export class Renderer {
  canvas: HTMLCanvasElement;
  private camera: any;
  private original: any;
  private wrapper: any;
  private ctx: any;
  private gl: any;
  private shader: any;
  private buffer: any;
  // The smooth surface: its own program, and buffers built once per scene.
  private surfaceShader: any;
  private surfaceBuffers: any;
  private surfaceOf: any;
  private flat: any[] = [];
  private flatOf: any;
  scene: any;
  mode = "canvas";
  time = 0;
  frames: number[] = [];
  redrawIntervals: number[] = [];
  private lastRedraw = 0;
  constructor(private calc: any) {
    const g = calc.controller.grapher3d,
      node = g.webglCanvas;
    if (!node) throw Error("Desmos 3D canvas unavailable");
    this.canvas = document.createElement("canvas");
    this.canvas.id = PREFIX + "overlay";
    node.after(this.canvas);
    Object.assign(this.canvas.style, {
      position: "absolute",
      pointerEvents: "none",
    });
    this.original = g.onRedraw3dResults;
    const self = this;
    this.wrapper = function (this: any, ...args: any[]) {
      const now = performance.now();
      if (self.lastRedraw && now - self.lastRedraw < 500) {
        self.redrawIntervals.push(now - self.lastRedraw);
        if (self.redrawIntervals.length > 120) self.redrawIntervals.shift();
      }
      self.lastRedraw = now;
      const out = self.original.apply(this, args);
      self.camera = cameraFromRedrawResult(args[0]);
      self.draw();
      return out;
    };
    g.onRedraw3dResults = this.wrapper;
    this.camera = cameraFromRedrawResult(g.redrawResult);
  }
  setMode(mode: string) {
    if (this.mode === mode && (this.ctx || this.gl)) return;
    this.gl?.deleteBuffer(this.buffer);
    this.gl?.deleteProgram(this.shader);
    this.dropSurface();
    this.gl?.deleteProgram(this.surfaceShader);
    this.surfaceShader = undefined;
    this.gl?.getExtension("WEBGL_lose_context")?.loseContext();
    this.frames = [];
    this.redrawIntervals = [];
    this.mode = mode;
    const replacement = this.canvas.cloneNode() as HTMLCanvasElement;
    this.canvas.replaceWith(replacement);
    this.canvas = replacement;
    this.canvas.addEventListener("webglcontextlost", (e) => e.preventDefault());
    this.canvas.addEventListener("webglcontextrestored", () => {
      this.gl = undefined;
      this.ctx = undefined;
      this.setMode(this.mode);
    });
    this.ctx = undefined;
    this.gl = undefined;
    if (mode === "webgl") {
      const gl = (this.gl = this.canvas.getContext("webgl2", { alpha: true }));
      if (!gl) throw Error("WebGL2 unavailable");
      this.shader = program(
        gl,
        `#version 300 es\nin vec3 p;uniform mat4 m;void main(){gl_Position=m*vec4(p,1.);gl_PointSize=8.;}`,
        `#version 300 es\nprecision highp float;uniform vec4 color;out vec4 c;void main(){c=color;}`
      );
      this.buffer = gl.createBuffer();
      this.surfaceShader = program(gl, SURFACE_VERTEX, SURFACE_FRAGMENT);
    } else this.ctx = this.canvas.getContext("2d");
    this.draw();
  }
  private dropSurface() {
    for (const b of this.surfaceBuffers?.buffers ?? [])
      this.gl?.deleteBuffer(b);
    this.surfaceBuffers = undefined;
    this.surfaceOf = undefined;
  }
  /**
   * Positions, values and normals of the sheets and walls, uploaded once
   * per scene. Sheets and walls get their normals apart, so a cliff's
   * shading never bleeds into the sheet along its top edge.
   */
  private surfaceMesh(gl: WebGL2RenderingContext) {
    if (this.surfaceOf === this.scene && this.surfaceBuffers)
      return this.surfaceBuffers;
    this.dropSurface();
    const box = this.scene.box;
    const scale: P3 = [
      box.xmax - box.xmin || 1,
      box.ymax - box.ymin || 1,
      box.zmax - box.zmin || 1,
    ];
    const groups = [this.scene.triangles, this.scene.walls ?? []];
    const position: number[] = [];
    let normal: number[] = [];
    for (const g of groups) {
      for (const t of g) for (const p of t) position.push(p[0], p[1], p[2]);
      // concat, not push(...): a fine sheet has more normals than a call
      // may take arguments.
      normal = normal.concat(vertexNormals(g, scale));
    }
    const upload = (data: number[]) => {
      const b = gl.createBuffer();
      gl.bindBuffer(gl.ARRAY_BUFFER, b);
      gl.bufferData(gl.ARRAY_BUFFER, new Float32Array(data), gl.STATIC_DRAW);
      return b;
    };
    let lo = Infinity;
    let hi = -Infinity;
    for (let i = 2; i < position.length; i += 3) {
      lo = Math.min(lo, position[i]);
      hi = Math.max(hi, position[i]);
    }
    const buffers = [upload(position), upload(normal)];
    this.surfaceBuffers = {
      buffers,
      count: position.length / 3,
      lo,
      hi,
      scale,
    };
    this.surfaceOf = this.scene;
    return this.surfaceBuffers;
  }
  private drawSurface(gl: WebGL2RenderingContext, matrix: number[]) {
    if (!this.scene.triangles.length) return;
    const mesh = this.surfaceMesh(gl);
    const s = this.surfaceShader;
    gl.useProgram(s);
    const u = (name: string) => gl.getUniformLocation(s, name);
    gl.uniformMatrix4fv(u("m"), false, new Float32Array(matrix));
    gl.uniform2f(u("range"), mesh.lo, mesh.hi);
    gl.uniform3fv(u("scale"), mesh.scale);
    gl.uniform3fv(u("stops"), COLOR_STOPS.flat());
    // Keep only what lies in the box, as Desmos shows it.
    const v =
      this.calc.controller.grapher3d.viewportController?.getViewport?.() ??
      this.scene.box;
    gl.uniform3f(u("lo"), v.xmin, v.ymin, v.zmin);
    gl.uniform3f(u("hi"), v.xmax, v.ymax, v.zmax);
    [
      ["p", mesh.buffers[0]],
      ["n", mesh.buffers[1]],
    ].forEach(([name, b]) => {
      const at = gl.getAttribLocation(s, name);
      gl.bindBuffer(gl.ARRAY_BUFFER, b);
      gl.enableVertexAttribArray(at);
      gl.vertexAttribPointer(at, 3, gl.FLOAT, false, 0, 0);
    });
    gl.drawArrays(gl.TRIANGLES, 0, mesh.count);
    for (const name of ["p", "n"])
      gl.disableVertexAttribArray(gl.getAttribLocation(s, name));
  }
  /** Canvas 2D's surface: coloured, shaded triangles, made once a scene. */
  private flatSurface(): any[] {
    if (this.flatOf === this.scene) return this.flat;
    const box = this.scene.box;
    const scale: P3 = [
      box.xmax - box.xmin || 1,
      box.ymax - box.ymin || 1,
      box.zmax - box.zmin || 1,
    ];
    let lo = Infinity,
      hi = -Infinity;
    for (const g of [this.scene.triangles, this.scene.walls ?? []])
      for (const t of g)
        for (const p of t) {
          lo = Math.min(lo, p[2]);
          hi = Math.max(hi, p[2]);
        }
    this.flat = [];
    // Sheets and walls normalled apart, as in WebGL.
    for (const g of [this.scene.triangles, this.scene.walls ?? []]) {
      const normals = vertexNormals(g, scale);
      g.forEach((t: any, f: number) => {
        const value = t.reduce((s: number, p: any) => s + p[2], 0) / 3;
        const nz = Math.abs(
          (normals[9 * f + 2] + normals[9 * f + 5] + normals[9 * f + 8]) / 3
        );
        this.flat.push({
          p: t,
          color: hex(colorAt((value - lo) / (hi - lo || 1)), shade(nz)),
          surface: true,
        });
      });
    }
    this.flatOf = this.scene;
    return this.flat;
  }
  draw() {
    if (!this.camera || !this.scene || this.mode === "native") {
      this.ctx?.clearRect(0, 0, this.canvas.width, this.canvas.height);
      if (this.gl) {
        this.gl.clearColor(0, 0, 0, 0);
        this.gl.clear(this.gl.COLOR_BUFFER_BIT | this.gl.DEPTH_BUFFER_BIT);
      }
      return;
    }
    const begin = performance.now(),
      cam = this.camera,
      g = this.calc.controller.grapher3d,
      node = g.webglCanvas,
      r = node.getBoundingClientRect(),
      parent = node.parentElement.getBoundingClientRect();
    const dpr = devicePixelRatio;
    Object.assign(this.canvas.style, {
      left: r.left - parent.left + "px",
      top: r.top - parent.top + "px",
      width: r.width + "px",
      height: r.height + "px",
    });
    if (
      this.canvas.width !== Math.round(r.width * dpr) ||
      this.canvas.height !== Math.round(r.height * dpr)
    ) {
      this.canvas.width = Math.round(r.width * dpr);
      this.canvas.height = Math.round(r.height * dpr);
    }
    let primitives: any[] = [];
    if (this.mode !== "hybrid") {
      for (const c of this.scene.curves)
        for (let i = 1; i < c.points.length; i++)
          primitives.push({
            p: [c.points[i - 1], c.points[i]],
            color: c.color,
            arrow: i % 100 === 0,
          });
      for (const a of this.scene.arrows)
        primitives.push({ p: a, color: "#888888", arrow: true });
      // WebGL draws the surface itself, smoothly (drawSurface). Canvas 2D
      // fills each triangle with the colour map at its mean u, lit by its
      // own slope: on the fine mesh the steps are too small to see.
      if (!this.gl) primitives = primitives.concat(this.flatSurface());
    }
    for (const p of this.scene.profile ?? [])
      for (let i = 1; i < p.length; i++)
        primitives.push({ p: [p[i - 1], p[i]], color: "#000000" });
    for (const p of this.scene.markers ?? [])
      primitives.push({ p: [p], color: "#000000" });
    for (const dots of this.scene.dots) {
      const p =
        dots[
          Math.min(dots.length - 1, Math.max(0, Math.round(this.time * 60)))
        ];
      if (p && this.time <= dots[dots.length - 1].t)
        primitives.push({ p: [[p.x, p.y, p.z]], color: "#000000" });
    }
    for (const a of [...primitives])
      if (a.arrow) {
        const p = a.p[0],
          q = a.p[1],
          d = q.map((v: number, i: number) => v - p[i]),
          len = Math.hypot(...d);
        if (len > 0) {
          const u = d.map((v: number) => v / len);
          let v = [-u[1], u[0], 0];
          let norm = Math.hypot(...v);
          if (norm < 1e-6) {
            v = [1, 0, 0];
            norm = 1;
          }
          const size = Math.min(len * 0.5, 0.3);
          for (const sign of [-1, 1])
            primitives.push({
              p: [
                q,
                q.map(
                  (x: number, i: number) =>
                    x - size * u[i] + (sign * size * 0.4 * v[i]) / norm
                ),
              ],
              color: a.color,
            });
        }
      }
    primitives = primitives.flatMap((p) =>
      clipPrimitive(
        p.p,
        this.calc.controller.grapher3d.viewportController?.getViewport?.() ??
          this.scene.box
      ).map((points) => ({ ...p, p: points }))
    );
    const matrix = mathToClip(cam);
    if (this.gl) {
      if (this.gl.isContextLost()) return;
      const gl = this.gl;
      gl.viewport(0, 0, this.canvas.width, this.canvas.height);
      gl.clearColor(0, 0, 0, 0);
      gl.clear(gl.COLOR_BUFFER_BIT | gl.DEPTH_BUFFER_BIT);
      gl.enable(gl.DEPTH_TEST);
      if (this.mode !== "hybrid") this.drawSurface(gl, matrix);
      gl.useProgram(this.shader);
      gl.uniformMatrix4fv(
        gl.getUniformLocation(this.shader, "m"),
        false,
        new Float32Array(matrix)
      );
      gl.bindBuffer(gl.ARRAY_BUFFER, this.buffer);
      const pos = gl.getAttribLocation(this.shader, "p");
      gl.enableVertexAttribArray(pos);
      gl.vertexAttribPointer(pos, 3, gl.FLOAT, false, 0, 0);
      // Batch by primitive and colour: no shader compilation per frame.
      const batches = new Map<string, any>();
      for (const p of primitives) {
        const key = p.p.length + ":" + p.color;
        if (!batches.has(key)) batches.set(key, { ...p, vertices: [] });
        batches.get(key).vertices.push(...p.p.flat());
      }
      for (const b of batches.values()) {
        const rgb = b.color
          .match(/[0-9a-f]{2}/gi)
          .map((v: string) => parseInt(v, 16) / 255);
        gl.uniform4f(gl.getUniformLocation(this.shader, "color"), ...rgb, 1);
        gl.bufferData(
          gl.ARRAY_BUFFER,
          new Float32Array(b.vertices),
          gl.DYNAMIC_DRAW
        );
        gl.drawArrays(
          b.p.length === 3
            ? gl.TRIANGLES
            : b.p.length === 2
              ? gl.LINES
              : gl.POINTS,
          0,
          b.vertices.length / 3
        );
      }
    } else {
      const ctx = this.ctx;
      if (!ctx) return;
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
      ctx.clearRect(0, 0, r.width, r.height);
      const projected = primitives
        .map((p) => ({
          ...p,
          q: p.p.map((v: any) =>
            projectToScreen(cam, v[0], v[1], v[2], matrix)
          ),
        }))
        .filter((p) => p.q.every(Boolean));
      projected.sort(
        (a, b) =>
          b.q.reduce((s: number, p: any) => s + p.depth, 0) / b.q.length -
          a.q.reduce((s: number, p: any) => s + p.depth, 0) / a.q.length
      );
      for (const p of projected) {
        ctx.strokeStyle = ctx.fillStyle = p.color;
        ctx.lineWidth = 1.5;
        ctx.beginPath();
        ctx.moveTo(p.q[0].x, p.q[0].y);
        for (const q of p.q.slice(1)) ctx.lineTo(q.x, q.y);
        if (p.q.length === 3) {
          ctx.closePath();
          ctx.fill();
          // Stroked in its own colour, thinly: covers the hairline seams
          // antialiasing leaves between neighbouring fills.
          if (p.surface) {
            ctx.lineWidth = 0.75;
            ctx.stroke();
          }
        } else if (p.q.length === 1) {
          ctx.arc(p.q[0].x, p.q[0].y, 4, 0, 2 * Math.PI);
          ctx.fill();
        } else {
          ctx.stroke();
          if (p.arrow) {
            const [a, b] = p.q,
              theta = Math.atan2(b.y - a.y, b.x - a.x);
            ctx.beginPath();
            ctx.moveTo(
              b.x - 6 * Math.cos(theta - 0.5),
              b.y - 6 * Math.sin(theta - 0.5)
            );
            ctx.lineTo(b.x, b.y);
            ctx.lineTo(
              b.x - 6 * Math.cos(theta + 0.5),
              b.y - 6 * Math.sin(theta + 0.5)
            );
            ctx.stroke();
          }
        }
      }
    }
    this.frames.push(performance.now() - begin);
    if (this.frames.length > 300) this.frames.shift();
  }
  destroy() {
    const g = this.calc.controller.grapher3d;
    if (g.onRedraw3dResults === this.wrapper)
      g.onRedraw3dResults = this.original;
    this.gl?.deleteBuffer(this.buffer);
    this.gl?.deleteProgram(this.shader);
    this.dropSurface();
    this.gl?.deleteProgram(this.surfaceShader);
    this.canvas.remove();
  }
}
