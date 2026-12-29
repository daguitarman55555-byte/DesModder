/*
 * The bench's "Real water" view: a clear tank seen through its front glass.
 *
 *   surface   particles splatted twice: broad, for a smooth surface, and
 *             narrow, for jets and drops the broad one would lose
 *   light     a fan of rays from above bent at the surface by Snell's law and
 *             drawn as strips as bright as they are narrow: caustics, exactly
 *   body      the grid behind, bent by the surface's slope and tinted by the
 *             tank's breadth of water, as light is really taken up
 *   foam      air beaten in: a particle at the surface whose speed is changed
 *             much faster than gravity can carries white for about a second
 *
 * makeWaterLook(gl) returns { draw(snap, canvas) }, or null without float
 * targets. Used by index.html after flip.js.
 */
"use strict";
(function (root) {
  const RAYS = 768;
  const HEAD = `#version 300 es
precision highp float;
precision highp sampler2D;
uniform vec2 uDomain, uGrid; // the tank in metres, the field in texels
uniform float uH, uS;        // solver cell, field texel
uniform vec4 uObstacle;
uniform sampler2D uField;
vec4 raw(vec2 p) { return texture(uField, p / uS / uGrid); }
// What a particle spills into a wall or the disc is given back, so water
// meets them flush, as flip.js foldDensity does for the solver.
vec4 field(vec2 p) {
  vec2 m = vec2(p.x < 0.5 * uDomain.x ? 2. * uH - p.x : 2. * (uDomain.x - uH) - p.x, 2. * uH - p.y);
  bool x = p.x > uH && p.x < uDomain.x - uH && abs(m.x - p.x) < 4. * uH, y = p.y > uH && m.y > -uH;
  vec4 f = raw(p);
  if (x) f += raw(vec2(m.x, p.y));
  if (y) f += raw(vec2(p.x, m.y));
  if (x && y) f += raw(m);
  if (uObstacle.w > 0.) f.rgb /= mix(0.42, 1., smoothstep(-0.3, 1.5, (length(p - uObstacle.xy) - uObstacle.z) / uH));
  return f;
}
// Over 0.5 in water: the smooth surface, or a jet or drop too thin for it.
float water(vec4 f) { return max(f.r, f.g - 0.28); }
float level(vec2 p) { return water(field(p)); }
vec2 slope(vec2 p, float e) {
  return vec2(field(p + vec2(e, 0.)).r - field(p - vec2(e, 0.)).r,
              field(p + vec2(0., e)).r - field(p - vec2(0., e)).r) / (2. * e);
}
`;
  const VS_FULL = `#version 300 es
out vec2 uv;
void main() {
  vec2 p = vec2(gl_VertexID == 1 ? 3. : -1., gl_VertexID == 2 ? 3. : -1.);
  uv = 0.5 * p + 0.5;
  gl_Position = vec4(p, 0., 1.);
}`;
  const VS_SPLAT = `#version 300 es
in vec2 aPos; in vec2 aFoam; // foam, and how much to swell a lone drop
uniform vec2 uGrid; uniform float uS, uWide;
flat out vec2 vAt; flat out vec2 vFoam;
void main() {
  vAt = aPos / uS; vFoam = aFoam;
  gl_Position = vec4(vAt / uGrid * 2. - 1., 0., 1.);
  gl_PointSize = 2. * ceil(uWide / uS) + 2.;
}`;
  const FS_SPLAT = `#version 300 es
precision highp float;
flat in vec2 vAt; flat in vec2 vFoam; out vec4 o;
uniform float uS, uWide, uThin; uniform vec2 uNorm;
float k(vec2 d, float R) { float q = 1. - dot(d, d) / (R * R); return q > 0. ? q * q : 0.; }
void main() {
  vec2 d = (gl_FragCoord.xy - vAt) * uS;
  float w = k(d, uWide) * uNorm.x;
  if (w <= 0.) discard;
  o = vec4(w, k(d, uThin) * uNorm.y * vFoam.y, w * vFoam.x, 1.);
}`;
  // One texel a ray: where it meets the water, and its direction below.
  const FS_RAYS =
    HEAD +
    `
uniform vec2 uSun;
out vec4 o;
void main() {
  float x = uH + (uDomain.x - 2. * uH) * gl_FragCoord.x / ${RAYS}.;
  vec2 p = vec2(x, uDomain.y);
  float step = uDomain.y / 160.;
  for (int k = 0; k < 160 && level(p) < 0.5; k++) p.y -= step;
  float lo = 0., hi = step;
  for (int k = 0; k < 6; k++) { float m = 0.5 * (lo + hi); if (level(p + vec2(0., m)) > 0.5) lo = m; else hi = m; }
  p.y += lo;
  vec2 n = -slope(p, 1.6 * uH) - slope(p + vec2(1.2 * uH, 0.), 1.6 * uH) - slope(p - vec2(1.2 * uH, 0.), 1.6 * uH);
  n = length(n) > 1e-4 ? normalize(n) : vec2(0., 1.);
  if (n.y < 0.35) n = normalize(vec2(sign(n.x) * 0.94, 0.35));
  vec2 d = refract(normalize(uSun), n, 1. / 1.333);
  o = vec4(p, d.y < -0.2 ? d : vec2(0., -1.));
}`;
  // The strip of light between each ray and the next, down to the floor.
  const VS_LIGHT = `#version 300 es
precision highp float;
uniform sampler2D uRays; uniform vec2 uDomain;
out vec2 vSides; // where this strip's two rays are, across
out float vDeep;
void main() {
  int strip = gl_VertexID / 6, c = gl_VertexID % 6;
  int side = c == 1 || c == 3 || c == 4 ? 1 : 0;
  bool foot = c == 2 || c >= 4;
  if (c == 5) side = 0;
  vec4 a = texelFetch(uRays, ivec2(strip, 0), 0), b = texelFetch(uRays, ivec2(strip + 1, 0), 0);
  float y = foot ? 0. : max(a.y, b.y);
  float xa = a.x + a.z / a.w * (y - a.y), xb = b.x + b.z / b.w * (y - b.y);
  vSides = vec2(xa, xb);
  vDeep = max(a.y, b.y) - y;
  gl_Position = vec4(vec2(side == 0 ? xa : xb, y) / uDomain * 2. - 1., 0., 1.);
}`;
  const FS_LIGHT = `#version 300 es
precision highp float;
in vec2 vSides; in float vDeep; out vec4 o;
uniform vec2 uDomain; uniform float uH;
void main() {
  float even = (uDomain.x - 2. * uH) / ${RAYS}.;
  // The sun is half a degree wide, and small ripples below a cell blur it more.
  float wide = abs(vSides.y - vSides.x) + 0.3 * even + 0.02 * vDeep * even / uH;
  o = vec4(min(even / wide, 4.), 0., 0., 1.);
}`;
  const FS_BLUR = `#version 300 es
precision highp float;
in vec2 uv; out vec4 o;
uniform sampler2D uTex; uniform vec2 uStep;
void main() {
  o = 0.375 * texture(uTex, uv) + 0.25 * (texture(uTex, uv + uStep) + texture(uTex, uv - uStep))
    + 0.0625 * (texture(uTex, uv + 2. * uStep) + texture(uTex, uv - 2. * uStep));
}`;
  const FS_VIEW =
    HEAD +
    `
in vec2 uv; out vec4 o;
uniform sampler2D uLight;
uniform vec2 uSun;
vec3 behind(vec2 p) {
  vec3 base = mix(vec3(0.83, 0.86, 0.88), vec3(0.95, 0.96, 0.965), smoothstep(0., 1., p.y / uDomain.y));
  vec2 g1 = abs(fract(p / 0.02 + 0.5) - 0.5) * 0.02, g2 = abs(fract(p / 0.1 + 0.5) - 0.5) * 0.1;
  float px = uDomain.x / 900.;
  vec3 c = mix(base, base * 0.93, 1. - smoothstep(0., px, min(g1.x, g1.y)));
  return mix(c, base * 0.78, (1. - smoothstep(0., px * 1.5, min(g2.x, g2.y))) * 0.9);
}
float hash(vec2 p) { return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); }
// Bubbles: a froth of rings two sizes, as many as the foam is thick.
float froth(vec2 p, float thick) {
  float white = 0.;
  for (int k = 0; k < 2; k++) {
    float s = k == 0 ? 0.0045 : 0.0025;
    vec2 q = p / s + float(k) * 17.3, c = floor(q);
    float best = 0.;
    for (int i = -1; i <= 1; i++) for (int j = -1; j <= 1; j++) {
      vec2 b = c + vec2(i, j);
      float r = 0.25 + 0.4 * hash(b + 3.1);
      float d = length(q - b - 0.2 - 0.6 * vec2(hash(b), hash(b + 9.7)));
      if (hash(b + 5.5) < 1.5 * thick) best = max(best, (1. - smoothstep(r * 0.8, r, d)) * (0.55 + 0.45 * smoothstep(0.2 * r, r, d)));
    }
    white = max(white, best);
  }
  return white;
}
void main() {
  vec2 p = uv * uDomain;
  float px = uDomain.x / 900.;
  if (p.x < uH || p.x > uDomain.x - uH || p.y < uH) {
    float lit = p.y < uH ? min(texture(uLight, vec2(uv.x, 1.5 * uH / uDomain.y)).r, 3.) : 1.;
    o = vec4(vec3(0.36, 0.41, 0.44) * (0.75 + 0.25 * lit), 1.);
    return;
  }
  vec4 f = field(p);
  vec2 s = slope(p, 0.8 * uH);
  float w = water(f);
  float g = max(length(vec2(dFdx(w), dFdy(w))), 1e-4);
  float inside = clamp((w - 0.5) / g + 0.5, 0., 1.);
  vec3 air = behind(p);
  if (inside <= 0.) { o = vec4(air, 1.); return; }
  // How far inside the surface, in cells: flat faces read 0.5 at the surface.
  float deep = clamp((w - 0.5) / max(length(s) * uH, 0.15), 0., 4.);
  float bend = exp(-1.4 * deep);
  vec3 back = behind(p + s * uH * 0.055 * bend);
  // Light taken up over the tank's breadth (30 cm) and the depth above it.
  float above = 0.;
  for (int k = 1; k <= 12; k++) above += smoothstep(0.3, 0.7, level(p + vec2(0., 0.035 * float(k)))) * 0.035;
  float path = 0.32 + 0.9 * above;
  vec3 c = back * exp(-vec3(0.95, 0.30, 0.20) * path);
  // Clear water hardly shows a beam from the side: only the floor gets it whole.
  float sun = mix(1., min(texture(uLight, uv).r, 3.), 0.045);
  if (uObstacle.w > 0.) { // the disc's shadow
    vec2 d = refract(normalize(uSun), vec2(0., 1.), 1. / 1.333), q = p - uObstacle.xy;
    if (dot(q, d) > 0.) sun *= mix(0.88, 1., smoothstep(-0.7 * uH, 0.7 * uH, abs(q.x * d.y - q.y * d.x) - uObstacle.z));
  }
  c *= 0.74 + 0.30 * min(sun, 3.);
  c += vec3(0.006, 0.030, 0.040) * (0.5 + 0.5 * min(sun, 2.5));
  // The meniscus: a dark line where light is bent away, a bright one above.
  vec2 n = length(s) > 1e-3 ? -normalize(s) : vec2(0., 1.);
  float up = 0.5 + 0.5 * n.y;
  float line = exp(-pow((deep - 0.55) / 0.28, 2.));
  float lip = exp(-pow(deep / 0.24, 2.));
  c *= 1. - 0.34 * line;
  c = mix(c, vec3(0.97, 0.99, 1.), lip * (0.18 + 0.62 * up));
  float glint = pow(max(dot(n, normalize(vec2(-0.55, 0.83))), 0.), 24.) * exp(-pow((deep - 0.25) / 0.25, 2.));
  c += 0.35 * glint;
  float thick = clamp(f.b / max(f.r, 0.15), 0., 1.);
  float white = froth(p, thick) * smoothstep(0.03, 0.3, thick);
  white = max(white, 0.75 * smoothstep(0.35, 1., thick));
  c = mix(c, vec3(0.95, 0.975, 0.985) * (0.86 + 0.1 * min(sun, 1.4)), 0.92 * white);
  if (uObstacle.w > 0.) {
    float d = length(p - uObstacle.xy) - uObstacle.z;
    c *= 1. - 0.25 * exp(-max(d, 0.) / (0.8 * uH));
  }
  o = vec4(mix(air, c, inside), 1.);
}`;

  root.makeWaterLook = function (gl) {
    if (
      !gl.getExtension("EXT_color_buffer_float") &&
      !gl.getExtension("EXT_color_buffer_half_float")
    )
      return null;
    const build = (vs, fs) => {
      const p = gl.createProgram();
      for (const [type, src] of [
        [gl.VERTEX_SHADER, vs],
        [gl.FRAGMENT_SHADER, fs],
      ]) {
        const s = gl.createShader(type);
        gl.shaderSource(s, src);
        gl.compileShader(s);
        if (!gl.getShaderParameter(s, gl.COMPILE_STATUS))
          throw new Error(gl.getShaderInfoLog(s));
        gl.attachShader(p, s);
      }
      gl.linkProgram(p);
      if (!gl.getProgramParameter(p, gl.LINK_STATUS))
        throw new Error(gl.getProgramInfoLog(p));
      const u = {};
      for (let i = 0; i < gl.getProgramParameter(p, gl.ACTIVE_UNIFORMS); i++) {
        const name = gl.getActiveUniform(p, i).name;
        u[name] = gl.getUniformLocation(p, name);
      }
      return { p, u };
    };
    const splat = build(VS_SPLAT, FS_SPLAT),
      rays = build(VS_FULL, FS_RAYS),
      light = build(VS_LIGHT, FS_LIGHT),
      blur = build(VS_FULL, FS_BLUR),
      view = build(VS_FULL, FS_VIEW);
    const target = () => ({
      tex: gl.createTexture(),
      fbo: gl.createFramebuffer(),
      w: 0,
      h: 0,
    });
    const size = (t, w, h) => {
      if (t.w === w && t.h === h) return;
      Object.assign(t, { w, h });
      gl.bindTexture(gl.TEXTURE_2D, t.tex);
      gl.texImage2D(
        gl.TEXTURE_2D,
        0,
        gl.RGBA16F,
        w,
        h,
        0,
        gl.RGBA,
        gl.HALF_FLOAT,
        null
      );
      for (const k of [gl.TEXTURE_MIN_FILTER, gl.TEXTURE_MAG_FILTER])
        gl.texParameteri(gl.TEXTURE_2D, k, gl.LINEAR);
      for (const k of [gl.TEXTURE_WRAP_S, gl.TEXTURE_WRAP_T])
        gl.texParameteri(gl.TEXTURE_2D, k, gl.CLAMP_TO_EDGE);
      gl.bindFramebuffer(gl.FRAMEBUFFER, t.fbo);
      gl.framebufferTexture2D(
        gl.FRAMEBUFFER,
        gl.COLOR_ATTACHMENT0,
        gl.TEXTURE_2D,
        t.tex,
        0
      );
    };
    const into = (t) => {
      gl.bindFramebuffer(gl.FRAMEBUFFER, t.fbo);
      gl.viewport(0, 0, t.w, t.h);
    };
    const field = target(),
      fan = target(),
      lit = target(),
      litTmp = target();
    const posBuf = gl.createBuffer(),
      foamBuf = gl.createBuffer(),
      empty = gl.createVertexArray(),
      points = gl.createVertexArray();
    gl.bindVertexArray(points);
    for (const [name, buf, n] of [
      ["aPos", posBuf, 2],
      ["aFoam", foamBuf, 2],
    ]) {
      const at = gl.getAttribLocation(splat.p, name);
      gl.bindBuffer(gl.ARRAY_BUFFER, buf);
      gl.enableVertexAttribArray(at);
      gl.vertexAttribPointer(at, n, gl.FLOAT, false, 0, 0);
    }
    gl.bindVertexArray(null);

    // Air beaten in, a number per particle, kept from frame to frame.
    let foam = new Float32Array(0),
      lastVel = new Float32Array(0),
      lastTime = -1,
      generation = -1;
    function stir(f) {
      const n = f.numParticles;
      if (foam.length < n || f.generation !== generation || f.time < lastTime) {
        foam = new Float32Array(2 * n + 1024);
        lastVel = new Float32Array(2 * foam.length);
        lastVel.set(f.vel.subarray(0, 2 * n));
        generation = f.generation;
        lastTime = f.time;
        return;
      }
      const dt = f.time - lastTime;
      if (dt < 1 / 200) return;
      // Pictures blended between two solved ones have the same velocities.
      let same = true;
      for (let i = 0; i < n && same; i += 1 + (n >> 4))
        same = f.vel[2 * i + 1] === lastVel[2 * i + 1];
      if (same) return;
      lastTime = f.time;
      const keep = Math.exp(-dt / 0.9),
        { cellType, fNumX: nx, fNumY: ny } = f,
        inv = 1 / f.h;
      for (let i = 0; i < n; i++) {
        const vx = f.vel[2 * i],
          vy = f.vel[2 * i + 1];
        const jolt =
          Math.hypot(vx - lastVel[2 * i], vy - lastVel[2 * i + 1]) / dt - 30;
        lastVel[2 * i] = vx;
        lastVel[2 * i + 1] = vy;
        foam[i] *= keep;
        if (jolt <= 0) continue;
        // Only where there is air to beat in: open cells within two.
        const a = Math.floor(f.pos[2 * i] * inv),
          b = Math.floor(f.pos[2 * i + 1] * inv);
        let open = 0;
        for (let x = -2; x <= 2; x++)
          for (let y = -2; y <= 2; y++) {
            const ii = a + x,
              jj = b + y;
            if (ii > 0 && jj > 0 && ii < nx - 1 && jj < ny - 1)
              open += cellType[ii * ny + jj] === 1 ? 1 : 0;
          }
        if (open > 5)
          foam[i] = Math.min(1, foam[i] + (jolt * dt * (open - 5)) / 22);
      }
    }

    // A particle with few others within a cell or so is a drop or a thread of
    // water: drawn at its own size, where the shared field would lose it.
    let count = new Float32Array(0),
      fullest = new Float32Array(0),
      sent = new Float32Array(0);
    function perParticle(f) {
      const { fNumX: nx, fNumY: ny, numParticles: n, pos } = f,
        inv = 1 / f.h,
        full = (0.85 * f.h * f.h) / (f.seedDx * f.seedDy);
      if (count.length !== nx * ny) {
        count = new Float32Array(nx * ny);
        fullest = new Float32Array(nx * ny);
      }
      count.fill(0);
      if (sent.length < 2 * n) sent = new Float32Array(4 * n);
      // How crowded it is around each: shared out over four cells and read
      // back the same way, so it changes smoothly as a drop crosses cells.
      // The fullest cell near by, not its own: the skin of deep water is as
      // sparse as a thin stream, but has full cells beside it.
      for (let pass = 0; pass < 2; pass++) {
        if (pass)
          for (let c = ny + 1; c < (nx - 1) * ny - 1; c++) {
            let m = 0;
            for (let a = c - ny; a <= c + ny; a += ny)
              m = Math.max(m, count[a - 1], count[a], count[a + 1]);
            fullest[c] = m;
          }
        for (let i = 0; i < n; i++) {
          const x = Math.min(nx - 1.001, Math.max(0, pos[2 * i] * inv - 0.5)),
            y = Math.min(ny - 1.001, Math.max(0, pos[2 * i + 1] * inv - 0.5)),
            a = x | 0,
            b = y | 0,
            tx = x - a,
            ty = y - b,
            c = a * ny + b,
            w0 = (1 - tx) * (1 - ty),
            w1 = tx * (1 - ty),
            w2 = (1 - tx) * ty,
            w3 = tx * ty;
          if (pass === 0) {
            count[c] += w0;
            count[c + ny] += w1;
            count[c + 1] += w2;
            count[c + ny + 1] += w3;
          } else {
            const near =
              w0 * fullest[c] +
              w1 * fullest[c + ny] +
              w2 * fullest[c + 1] +
              w3 * fullest[c + ny + 1];
            sent[2 * i] = foam[i];
            sent[2 * i + 1] = Math.min(4.2, Math.max(1, full / near) ** 1.6);
          }
        }
      }
      return sent;
    }

    const sun = [0.28, -1];
    function uniforms(prog, f, extra) {
      gl.useProgram(prog.p);
      const o = f.obstacle,
        all = {
          uDomain: [f.width, f.height],
          uGrid: [field.w, field.h],
          uH: [f.h],
          uS: [f.h / 3],
          uObstacle: [o.x, o.y, o.r, o.active ? 1 : 0],
          uSun: sun,
          ...extra,
        };
      for (const name in prog.u) {
        const v = all[name];
        if (typeof v === "number") gl.uniform1i(prog.u[name], v);
        else gl[`uniform${v.length}fv`](prog.u[name], v);
      }
    }
    const bind = (unit, t) => {
      gl.activeTexture(gl.TEXTURE0 + unit);
      gl.bindTexture(gl.TEXTURE_2D, t.tex);
    };

    return {
      draw(f, canvas) {
        const n = f.numParticles,
          s = f.h / 3;
        stir(f);
        gl.activeTexture(gl.TEXTURE0);
        size(field, Math.ceil(f.width / s), Math.ceil(f.height / s));
        const lw = Math.min(1024, canvas.width),
          lh = Math.round((lw * f.height) / f.width / 2);
        size(lit, lw, lh);
        size(litTmp, lw, lh);
        size(fan, RAYS, 1);

        gl.bindBuffer(gl.ARRAY_BUFFER, posBuf);
        gl.bufferData(
          gl.ARRAY_BUFFER,
          f.pos.subarray(0, 2 * n),
          gl.DYNAMIC_DRAW
        );
        gl.bindBuffer(gl.ARRAY_BUFFER, foamBuf);
        gl.bufferData(
          gl.ARRAY_BUFFER,
          perParticle(f).subarray(0, 2 * n),
          gl.DYNAMIC_DRAW
        );
        const wide = 1.9 * f.h,
          thin = 1.15 * f.h,
          norm = (R) => (3 * f.seedDx * f.seedDy) / (Math.PI * R * R);
        into(field);
        gl.clearColor(0, 0, 0, 0);
        gl.clear(gl.COLOR_BUFFER_BIT);
        gl.enable(gl.BLEND);
        gl.blendFunc(gl.ONE, gl.ONE);
        gl.bindTexture(gl.TEXTURE_2D, null);
        uniforms(splat, f, {
          uWide: [wide],
          uThin: [thin],
          uNorm: [norm(wide), norm(thin)],
        });
        gl.bindVertexArray(points);
        gl.drawArrays(gl.POINTS, 0, n);

        gl.bindVertexArray(empty);
        gl.disable(gl.BLEND);
        bind(0, field);
        into(fan);
        uniforms(rays, f, { uField: 0 });
        gl.drawArrays(gl.TRIANGLES, 0, 3);
        gl.enable(gl.BLEND);
        bind(0, fan);
        into(lit);
        gl.clear(gl.COLOR_BUFFER_BIT);
        uniforms(light, f, { uRays: 0 });
        gl.drawArrays(gl.TRIANGLES, 0, 6 * (RAYS - 1));
        gl.disable(gl.BLEND);
        for (const [from, to, step] of [
          [lit, litTmp, [1.2 / lw, 0]],
          [litTmp, lit, [0, 1.2 / lh]],
        ]) {
          bind(0, from);
          into(to);
          uniforms(blur, f, { uTex: 0, uStep: step });
          gl.drawArrays(gl.TRIANGLES, 0, 3);
        }

        gl.bindFramebuffer(gl.FRAMEBUFFER, null);
        gl.viewport(0, 0, canvas.width, canvas.height);
        bind(0, field);
        bind(1, lit);
        uniforms(view, f, { uField: 0, uLight: 1 });
        gl.drawArrays(gl.TRIANGLES, 0, 3);
        gl.activeTexture(gl.TEXTURE0);
      },
    };
  };
})(typeof globalThis !== "undefined" ? globalThis : this);
