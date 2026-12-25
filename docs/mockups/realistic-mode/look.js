/*
 * One layer that draws the same things in two ways: ink on paper, or lit materials.
 * A thing is a shape given by its distance to the edge; that one number makes the outline,
 * the rounded rim that catches the light, and the shadow.
 */
const $ = (id) => document.getElementById(id),
  cv = $("view"),
  gl = cv.getContext("webgl2", { antialias: false, alpha: false });
if (!gl) document.body.textContent = "This browser has no WebGL 2.";

const VS = `#version 300 es
uniform vec4 at;      // middle x, y and half sizes of the square that is drawn, in metres
uniform vec3 cam;     // middle x, y and half height of the view
uniform float wide;
out vec2 X;
void main(){
  vec2 k = vec2(gl_VertexID & 1, gl_VertexID >> 1) * 2. - 1.;
  X = at.xy + k * at.zw;
  gl_Position = vec4((X - cam.xy) / cam.z / vec2(wide, 1.), 0., 1.);
}`;
const FS = `#version 300 es
precision highp float;
in vec2 X; out vec4 O;
uniform vec4 body;    // x, y, cos, sin
uniform vec4 size;    // what it means depends on the shape
uniform int shape, kind, pass;
uniform vec3 colour; uniform float metal, rough, seed, px, ink, chosen, dark;
uniform vec3 sun, glow;
float hash(vec2 p){ uvec2 q = uvec2(ivec2(floor(p)) + 20000) * uvec2(1597334673u, 3812015801u);
  uint n = (q.x ^ q.y) * 1597334673u; n ^= n >> 15; return float(n * 2246822519u) / 4294967295.; }
float noise(vec2 p){ vec2 i = floor(p), f = p - i; f = f*f*f*(f*(f*6.-15.)+10.);
  return mix(mix(hash(i), hash(i+vec2(1,0)), f.x), mix(hash(i+vec2(0,1)), hash(i+vec2(1,1)), f.x), f.y); }
// detail smaller than a pixel is left out, or it glitters when a thing moves
float fbm(vec2 p, float per){ float s = 0., a = .5, w = per;
  for(int i = 0; i < 5; i++){ s += a * mix(.5, noise(p), clamp(1.5 - w*2., 0., 1.)); p = p*2.03 + 17.; a *= .5; w *= 2.03; } return s; }
float box(vec2 p, vec2 b, float r){ vec2 q = abs(p) - b + r; return length(max(q, 0.)) + min(max(q.x, q.y), 0.) - r; }
float edge(vec2 p){
  if (shape == 0) return length(p) - size.x;
  if (shape == 1) return box(p, size.xy, size.z);
  if (shape == 2) { // a wheel: rim, five spokes, hub
    float r = length(p), rim = abs(r - size.x*.86) - size.x*.14, hub = r - size.x*.2;
    float a = atan(p.y, p.x), s = 6.2831853/5.; a = mod(a + s*.5, s) - s*.5;
    vec2 q = r * vec2(cos(a), sin(a));
    float sp = box(q - vec2(size.x*.5, 0.), vec2(size.x*.38, size.x*.055), size.x*.03);
    return min(min(rim, hub), sp);
  }
  if (shape == 3) { // a gear with size.y teeth
    float r = length(p), a = atan(p.y, p.x) * size.y;
    float t = size.x + size.z * clamp(cos(a) * 1.6, -1., 1.);
    return max(max((r - t) * .72, r - size.x - size.z), size.x*.16 - r);
  }
  // a coil spring of length 2 size.x, half width size.y, size.z the wire, size.w turns
  float k = 3.14159265 * size.w / size.x, y = size.y * sin(k * p.x), g = size.y * k * cos(k * p.x);
  float d = abs(p.y - y) / sqrt(1. + g*g);
  return max(max(d - size.z, abs(p.y) - size.y - size.z), abs(p.x) - size.x);
}
vec3 sky(vec3 d, float ro){ // a room: grey walls, one long soft window where the light stands
  float up = d.y*.5 + .5;
  vec3 c = mix(vec3(.05,.048,.045), vec3(.62,.66,.72), smoothstep(0., 1., up));
  float w = smoothstep(.93 - ro*.75, 1.02 + ro*.05, dot(d, normalize(sun + vec3(0,0,.35))));
  return c + vec3(1.,.97,.92) * w * mix(2.6, .55, ro);
}
void main(){
  vec2 r = X - body.xy, p = vec2(body.z*r.x + body.w*r.y, -body.w*r.x + body.z*r.y);
  if (pass == 1) { // the shadow: further from the light, softer
    vec2 o = -sun.xy * .10, s = r - o; s = vec2(body.z*s.x + body.w*s.y, -body.w*s.x + body.z*s.y);
    O = vec4(0,0,0, (1.-ink) * .42 * smoothstep(.09, -.05, edge(s))); return;
  }
  float d = edge(p), cover = clamp(.5 - d/px, 0., 1.);
  if (ink > .5) {
    float line = clamp(1.1 - abs(d + px*1.1)/px, 0., 1.);
    float h = abs(fract((p.x + p.y) * 7.) - .5) / 7.;
    float hatch = metal > .5 ? .22 * clamp(1. - h/px, 0., 1.) : 0.;
    vec3 paper = dark > .5 ? vec3(.13,.14,.16) : vec3(.985,.975,.95), pen = dark > .5 ? vec3(.88) : vec3(.12,.13,.17);
    if (chosen > .5) pen = vec3(.15,.4,.75);
    O = vec4(mix(paper, pen, max(line, hatch)), clamp(.5 - d/px, 0., 1.)); return;
  }
  if (cover <= 0. && chosen < .5) discard;
  // the rim is round: how steep it is there comes from the distance
  float e = px, bev = shape == 4 ? size.z : min(.055, max(size.x, size.y)*.3);
  vec2 g = vec2(edge(p + vec2(e,0)) - edge(p - vec2(e,0)), edge(p + vec2(0,e)) - edge(p - vec2(0,e)));
  g = length(g) > 1e-9 ? normalize(g) : vec2(0);
  float t = clamp(1. + d/bev, 0., 1.), tilt = t*t*.93;
  vec3 c = colour; float ro = rough, me = metal, along = 0.;
  vec2 q = p + seed*7.3, rel = vec2(0);
  if (kind == 1) { // brushed: round things in circles, the others along
    vec2 u = shape == 0 || shape == 2 || shape == 3 ? vec2(length(p)*190., atan(p.y,p.x)*3.) : vec2(p.y*190., p.x*3.);
    float f = px*190.; along = (mix(.5, noise(u + seed), clamp(1.4 - f, 0., 1.)) - .5);
    c *= 1. + along*.22; ro += along*.18;
  } else if (kind == 2) { float a = fbm(q*30., px*30.), b = fbm((q+vec2(.008,0))*30., px*30.), v = fbm((q+vec2(0,.008))*30., px*30.);
    rel = vec2(a-b, a-v)*.8; c *= .75 + .5*a;
  } else if (kind == 3) { // a board cut from a trunk: rings, bent by slow noise, and short pores
    vec2 w = vec2(q.x*.35, q.y) + .10*vec2(fbm(q*vec2(.7,2.), px*2.), fbm(q*vec2(.8,2.4)+9., px*2.4));
    float ring = fract(length(w - vec2(.2,-1.7))*15.); ring = smoothstep(0.,.75,ring)*(1.-smoothstep(.86,1.,ring));
    float pore = mix(.5, noise(q*vec2(9.,230.)), clamp(1.4 - px*230., 0., 1.));
    c *= mix(1.25, .62, ring) * (.84 + .3*pore); ro += .12*pore;
  } else if (kind == 4) { float a = fbm(q*9., px*9.), s = noise(q*60.);
    c *= .72 + .55*a; float hole = smoothstep(.70,.76, .75*noise(q*31.) + .25*noise(q*83.))*clamp(1.5-px*62.,0.,1.); c *= 1. - .3*hole; c *= .94 + .12*s;
  } else if (kind == 5) { vec2 b = p/vec2(.30,.10); b.x += .5*mod(floor(b.y),2.); vec2 f = abs(fract(b)-.5)*vec2(.30,.10);
    float m = max(smoothstep(.138,.143,f.x), smoothstep(.040,.045,f.y));
    c *= .7 + .6*hash(b + 3.) ; c *= .75 + .5*fbm(q*30., px*30.); c = mix(c, vec3(.42,.40,.37)*(.8+.4*fbm(q*40.,px*40.)), m);
  } else if (kind == 6) { c *= .8 + .5*fbm(q*50., px*50.); }
  else if (kind == 7) { float a = fbm(q*5., px*5.) + .35*fbm(q*28., px*28.), m = smoothstep(.60,.74,a);
    c = mix(c, mix(vec3(.30,.085,.02), vec3(.12,.035,.015), fbm(q*60.,px*60.)), m); me = 1. - m; ro = mix(ro, .95, m); }
  vec2 n2 = g*tilt + rel; n2 = vec2(body.z*n2.x - body.w*n2.y, body.w*n2.x + body.z*n2.y);
  vec3 N = normalize(vec3(n2, sqrt(max(.02, 1. - dot(n2,n2))))), V = vec3(0,0,1), L = normalize(sun), H = normalize(L+V);
  ro = clamp(ro, .08, 1.);
  float a2 = ro*ro*ro*ro, nh = max(dot(N,H),0.), nl = max(dot(N,L),0.), nv = max(N.z,.05), vh = max(dot(V,H),0.);
  float D = a2/(3.14159*pow(nh*nh*(a2-1.)+1.,2.)), kk = ro*ro/2.;
  float G = 1./((nl*(1.-kk)+kk)*(nv*(1.-kk)+kk)*4.);
  vec3 F0 = mix(vec3(.04), c, me), F = F0 + (1.-F0)*pow(1.-vh,5.), Fe = F0 + (max(vec3(1.-ro),F0)-F0)*pow(1.-nv,5.);
  vec3 lit = (c*(1.-me)/3.14159*(1.-F) + D*G*F) * nl * 2.6;
  vec3 R = reflect(-V, N);
  // brushed metal smears the window across its grain, so a round face shows two bright fans
  if (kind == 1) { vec2 gr = shape == 1 || shape == 4 ? vec2(0,1) : normalize(p + 1e-6);
    gr = vec2(body.z*gr.x - body.w*gr.y, body.w*gr.x + body.z*gr.y);
    float x = abs(dot(gr, normalize(L.xy + 1e-6))); lit += c * (shape == 1 ? .10 : .75) * pow(x, 10.) * (1. + along); }
  lit += sky(R, ro) * Fe * .85 + sky(N, 1.) * c * (1.-me) * .75;
  lit *= mix(1., .72, smoothstep(.75, 1., t)*.6);
  lit = lit*.42 + glow;
  lit = lit*(2.51*lit+.03)/(lit*(2.43*lit+.59)+.14); // film curve, so that highlights keep their colour
  vec3 s = mix(12.92*lit, 1.055*pow(max(lit,0.), vec3(1./2.4)) - .055, step(.0031308, lit));
  float halo = chosen * clamp(1.4 - abs(d - 3.*px)/px, 0., 1.);
  O = vec4(mix(s, vec3(.2,.5,1.), halo), max(cover, halo));
}`;

const prog = gl.createProgram();
for (const [t, s] of [
  [gl.VERTEX_SHADER, VS],
  [gl.FRAGMENT_SHADER, FS],
]) {
  const sh = gl.createShader(t);
  gl.shaderSource(sh, s);
  gl.compileShader(sh);
  if (!gl.getShaderParameter(sh, gl.COMPILE_STATUS))
    throw new Error(gl.getShaderInfoLog(sh));
  gl.attachShader(prog, sh);
}
gl.linkProgram(prog);
if (!gl.getProgramParameter(prog, gl.LINK_STATUS))
  throw new Error(gl.getProgramInfoLog(prog));
gl.useProgram(prog);
gl.bindVertexArray(gl.createVertexArray());
gl.enable(gl.BLEND);
gl.blendFunc(gl.SRC_ALPHA, gl.ONE_MINUS_SRC_ALPHA);
const U = {};
for (let i = 0; i < gl.getProgramParameter(prog, gl.ACTIVE_UNIFORMS); i++) {
  const { name } = gl.getActiveUniform(prog, i);
  U[name] = gl.getUniformLocation(prog, name);
}

/*
 * What a hot solid sends out, as linear screen colour: Planck's law through the eye's three
 * curves (the fits of Wyman, Sloan and Shirley, 2013). The brightness is squeezed, because it
 * grows a million times between the first red glow and white heat and no screen can show that.
 */
const glowOf = (() => {
  const made = new Map(),
    bell = (x, m, a, b) => Math.exp(-0.5 * ((x - m) * (x < m ? a : b)) ** 2);
  return (T) => {
    if (T < 700) return [0, 0, 0];
    if (made.has(T)) return made.get(T);
    let x = 0,
      y = 0,
      z = 0;
    for (let l = 380; l <= 780; l += 5) {
      const B = 1 / (l / 500) ** 5 / (Math.exp(1.438777e7 / (l * T)) - 1);
      x +=
        B *
        (0.362 * bell(l, 442, 0.0624, 0.0374) +
          1.056 * bell(l, 599.8, 0.0264, 0.0323) -
          0.065 * bell(l, 501.1, 0.049, 0.0382));
      y +=
        B *
        (0.821 * bell(l, 568.8, 0.0213, 0.0247) +
          0.286 * bell(l, 530.9, 0.0613, 0.0322));
      z +=
        B *
        (1.217 * bell(l, 437, 0.0845, 0.0278) +
          0.681 * bell(l, 459, 0.0385, 0.0725));
    }
    const rgb = [
        3.2406 * x - 1.5372 * y - 0.4986 * z,
        -0.9689 * x + 1.8758 * y + 0.0415 * z,
        0.0557 * x - 0.204 * y + 1.057 * z,
      ].map((v) => Math.max(0, v)),
      top = Math.max(...rgb),
      bright = 3 * Math.min(1, Math.max(0, (T - 700) / 1000)) ** 1.5,
      out = rgb.map((v) => (v / top) * bright);
    made.set(T, out);
    return out;
  };
})();

// ---------------------------------------------------------------- the scene
const thing = (name, shape, size, mat, at = {}) => ({
  name,
  shape,
  size,
  mat,
  T: 293,
  x: 0,
  y: 0,
  a: 0,
  seed: Math.abs(Math.sin(name.length * 91.7 + size[0] * 13)) * 9,
  ...at,
});
const ground = thing("the ground", 1, [6, 0.3, 0.02], "Concrete", { y: -1.8 }),
  wall = thing("the wall", 1, [0.25, 1.1, 0.02], "Brick", { x: -3.3, y: -0.4 }),
  beam = thing("the beam", 1, [1.25, 0.09, 0.02], "Oak", { x: -0.2, y: 1.55 }),
  rod = thing("the rod", 1, [0.6, 0.045, 0.045], "Steel"),
  bob = thing("the bob", 0, [0.27], "Copper"),
  spring = thing("the spring", 4, [0.6, 0.11, 0.022, 7], "Steel"),
  block = thing("the block", 1, [0.32, 0.26, 0.04], "Pine"),
  g1 = thing("the large gear", 3, [0.52, 20, 0.052], "Cast iron", {
    x: 2.2,
    y: 0.7,
  }),
  g2 = thing("the small gear", 3, [0.26, 10, 0.052], "Gold", {
    x: 2.98,
    y: 0.7,
  }),
  wheel = thing("the wheel", 2, [0.45], "Aluminium", { y: -1.05 }),
  tyre = thing("the rusty plate", 1, [0.3, 0.3, 0.03], "Rusty iron", {
    x: 3.35,
    y: -1.2,
  });
const things = [
  ground,
  wall,
  beam,
  spring,
  block,
  rod,
  bob,
  g1,
  g2,
  wheel,
  tyre,
];
let sel = bob,
  look = 0,
  t = 0;
const pend = { a: 0.5, w: 0 };
const L = 1.2,
  k = 60, // N/m, on 1.5 kg
  m = 1.5;
function move(dt) {
  // the pendulum: classical Runge and Kutta; the others are known in closed form
  const f = (a) => (-9.81 / L) * Math.sin(a);
  for (let i = 0; i < 4; i++) {
    const h = dt / 4,
      { a, w } = pend,
      k1 = f(a),
      k2 = f(a + (h / 2) * w),
      k3 = f(a + (h / 2) * w + ((h * h) / 4) * k1),
      k4 = f(a + h * w + ((h * h) / 2) * k2);
    pend.a += h * w + ((h * h) / 6) * (k1 + k2 + k3);
    pend.w += (h / 6) * (k1 + 2 * k2 + 2 * k3 + k4);
  }
  t += dt;
}
function place() {
  const s = Math.sin(pend.a),
    c = Math.cos(pend.a),
    top = [0.65, 1.46];
  Object.assign(rod, {
    x: top[0] + (L / 2) * s,
    y: top[1] - (L / 2) * c,
    a: pend.a - Math.PI / 2,
  });
  Object.assign(bob, { x: top[0] + L * s, y: top[1] - L * c, a: pend.a });
  // the block hangs m g / k below the spring's own length and swings about that
  const long = 0.75 + (m * 9.81) / k + 0.16 * Math.cos(Math.sqrt(k / m) * t);
  spring.size[0] = long / 2;
  Object.assign(spring, { x: -1.1, y: 1.46 - long / 2, a: Math.PI / 2 });
  Object.assign(block, { x: -1.1, y: 1.46 - long - 0.26 });
  g1.a = 0.8 * t;
  g2.a = Math.PI + Math.PI / 10 - 1.6 * t; // a tooth meets a gap
  // to and fro without slipping: the angle is the way over the radius
  wheel.x = 0.9 + 1.3 * Math.sin(0.9 * t);
  wheel.a = -(wheel.x - 0.9) / 0.45;
}
const extra = Array.from({ length: 200 }, (_, i) =>
  thing(
    `thing ${i + 1}`,
    i % 4,
    [[0.07], [0.09, 0.06, 0.012], [0.09], [0.07, 10, 0.012]][i % 4],
    Object.keys(MATERIALS)[i % 13],
    { x: -3.4 + 0.36 * (i % 20), y: 1.9 - 0.36 * Math.floor(i / 20), seed: i }
  )
);
const reach = (b) =>
  b.shape === 1 || b.shape === 4
    ? Math.hypot(b.size[0], b.size[1])
    : b.size[0] * 1.2;

const cam = { x: 0, y: 0, h: 2.15 };
function draw() {
  const r = devicePixelRatio || 1,
    W = Math.round(cv.clientWidth * r),
    H = Math.round(cv.clientHeight * r);
  if (cv.width !== W || cv.height !== H) {
    cv.width = W;
    cv.height = H;
  }
  cam.h = Math.max(2.15, (3.8 * H) / W);
  gl.viewport(0, 0, W, H);
  const dark = $("dark").checked,
    bg = look
      ? dark
        ? [0.13, 0.14, 0.16]
        : [0.985, 0.975, 0.95]
      : dark
        ? [0.16, 0.17, 0.19]
        : [0.8, 0.81, 0.82];
  gl.clearColor(...bg, 1);
  gl.clear(gl.COLOR_BUFFER_BIT);
  const al = (+$("light").value * Math.PI) / 180;
  gl.uniform3f(U.cam, cam.x, cam.y, cam.h);
  gl.uniform1f(U.wide, W / H);
  gl.uniform1f(U.px, (2 * cam.h) / H);
  gl.uniform1f(U.ink, look);
  gl.uniform1f(U.dark, dark ? 1 : 0);
  gl.uniform3f(U.sun, 0.72 * Math.cos(al), 0.72 * Math.sin(al), 0.7);
  for (const b of [...things, ...extra.slice(0, +$("many").value)]) {
    const M = MATERIALS[b.mat],
      R = reach(b) + 0.22;
    gl.uniform4f(U.at, b.x, b.y, R, R);
    gl.uniform4f(U.body, b.x, b.y, Math.cos(b.a), Math.sin(b.a));
    gl.uniform4f(U.size, ...b.size, ...[0, 0, 0].slice(b.size.length - 1));
    gl.uniform1i(U.shape, b.shape);
    gl.uniform1i(U.kind, M.kind);
    gl.uniform3f(U.colour, ...M.c);
    gl.uniform1f(U.metal, M.metal);
    gl.uniform1f(U.rough, M.rough);
    gl.uniform1f(U.seed, b.seed);
    gl.uniform1f(U.chosen, b === sel ? 1 : 0);
    gl.uniform3f(U.glow, ...glowOf(b.T));
    for (const pass of look ? [0] : [1, 0]) {
      gl.uniform1i(U.pass, pass);
      gl.drawArrays(gl.TRIANGLE_STRIP, 0, 4);
    }
  }
}

// ---------------------------------------------------------------- the panel
for (const name of Object.keys(MATERIALS)) $("mat").add(new Option(name));
const show = () => {
  $("which").textContent = sel.name;
  $("mat").value = sel.mat;
  $("heat").max = MATERIALS[sel.mat].melts;
  sel.T = Math.min(sel.T, MATERIALS[sel.mat].melts);
  $("heat").value = sel.T;
  $("heatV").textContent = `${Math.round(sel.T)} K`;
  $("lightV").textContent = `${$("light").value}°`;
  $("manyV").textContent = $("many").value;
  $("ink").classList.toggle("on", look === 1);
  $("real").classList.toggle("on", look === 0);
  document.body.classList.toggle("dark", $("dark").checked);
};
$("mat").onchange = () => ((sel.mat = $("mat").value), show());
$("heat").oninput = () => ((sel.T = +$("heat").value), show());
for (const id of ["light", "many", "dark"]) $(id).oninput = show;
$("ink").onclick = () => ((look = 1), show());
$("real").onclick = () => ((look = 0), show());
cv.onclick = (e) => {
  const b = cv.getBoundingClientRect(),
    s = (2 * cam.h) / b.height,
    x = cam.x + (e.clientX - b.left - b.width / 2) * s,
    y = cam.y - (e.clientY - b.top - b.height / 2) * s,
    hit = [...things, ...extra.slice(0, +$("many").value)].filter((o) => {
      const dx = x - o.x,
        dy = y - o.y,
        u = Math.cos(o.a) * dx + Math.sin(o.a) * dy,
        v = -Math.sin(o.a) * dx + Math.cos(o.a) * dy;
      return o.shape === 1 || o.shape === 4
        ? Math.abs(u) <= o.size[0] && Math.abs(v) <= Math.max(o.size[1], 0.06)
        : Math.hypot(u, v) <= o.size[0];
    });
  if (hit.length) sel = hit.at(-1);
  show();
};
let was = performance.now(),
  n = 0,
  since = was;
function frame(now) {
  const dt = Math.min(0.05, (now - was) / 1000);
  was = now;
  if ($("run").checked) move(dt);
  place();
  draw();
  if (++n === 60) {
    $("cost").textContent =
      `${(60000 / (now - since)).toFixed(0)} pictures a second, ${things.length + +$("many").value} things`;
    n = 0;
    since = now;
  }
  requestAnimationFrame(frame);
}
show();
requestAnimationFrame(frame);
