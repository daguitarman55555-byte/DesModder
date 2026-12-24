/*
 * Draws the bodies of bodies.js as lit solids with an inked edge. Lengths are metres, z is up.
 * The solids are what the masses and moments come from, so what is seen is what moves.
 */
const $ = (id) => document.getElementById(id),
  { add, sub, mul, cross, unit, app } = Space;

// ---------------------------------------------------------------- solids
const box = (x, y, z, rho, at = [0, 0, 0]) => {
    const m = 8 * x * y * z * rho;
    return {
      kind: "box",
      r: [x, y, z],
      at,
      m,
      I: [
        (m * (y * y + z * z)) / 3,
        (m * (x * x + z * z)) / 3,
        (m * (x * x + y * y)) / 3,
      ],
    };
  },
  /** a cylinder of half length h along the axis `along` (0, 1 or 2) */
  cyl = (R, h, rho, along, at = [0, 0, 0]) => {
    const m = Math.PI * R * R * 2 * h * rho,
      side = (m * (3 * R * R + 4 * h * h)) / 12;
    return {
      kind: "cyl",
      r: [0, 1, 2].map((i) => (i === along ? h : R)),
      along,
      at,
      m,
      I: [0, 1, 2].map((i) => (i === along ? (m * R * R) / 2 : side)),
    };
  };
/** several solids as one body: middle, mass, and moments (they must lie along the axes) */
function body(parts, rest) {
  const m = parts.reduce((s, p) => s + p.m, 0),
    mid = [0, 1, 2].map(
      (i) => parts.reduce((s, p) => s + p.m * p.at[i], 0) / m
    ),
    I = [0, 0, 0],
    off = [0, 0, 0];
  for (const p of parts) {
    const d = sub(p.at, mid);
    for (let i = 0; i < 3; i++) {
      const [j, k] = [(i + 1) % 3, (i + 2) % 3];
      I[i] += p.I[i] + p.m * (d[j] ** 2 + d[k] ** 2);
      off[i] += p.m * d[j] * d[k];
    }
  }
  if (off.some((x) => Math.abs(x) > 1e-9 * Math.max(...I)))
    throw new Error("the moments of this body are not along its axes");
  return { parts, m, mid, I, ...rest };
}
const STEEL = 7850,
  BRASS = 8500,
  WOOD = 700;
const SCENES = {
  "The handle that flips": {
    says: "Thrown in free fall and turned about its middle axis. That turning is unstable: it flips over, again and again, while the blue arrow stands still.",
    g: 0,
    make: () => [
      body(
        [cyl(0.05, 0.42, STEEL, 0), cyl(0.05, 0.2, STEEL, 1, [0, 0.25, 0])],
        { parent: -1, joint: "free", at: [0, 0, 1.2] }
      ),
    ],
    start: (W) => W.u.set([0, 0, 0, 0.02, 6, 0.01]),
    mark: [0, [0, 0.45, 0]],
    eye: [1.2, 3],
  },
  "A spinning top": {
    says: "It leans and does not fall. Its weight turns the angular momentum sideways, so the top goes round, and it nods because it was let go from rest.",
    g: 9.81,
    make: () => [
      body(
        [
          cyl(0.02, 0.35, STEEL, 2, [0, 0, 0.35]),
          cyl(0.28, 0.05, BRASS, 2, [0, 0, 0.42]),
        ],
        { parent: -1, joint: "ball", at: [0, 0, 0.5] }
      ),
    ],
    start: (W) => {
      W.q.set(Space.about([0, 1, 0], 0.45));
      W.u.set(mul([Math.sin(0.45), 0, Math.cos(0.45)], 45));
    },
    mark: [0, [0, 0, 0.7]],
    stand: [[box(0.05, 0.05, 0.25, 1, [0, 0, 0.245])]],
    eye: [0.9, 2.6],
  },
  "Two rods, crossed hinges": {
    says: "The second hinge lies across the first, so the motion leaves the plane. Chaotic; watch the energy stay.",
    g: 9.81,
    make: () => [
      body(
        [
          box(0.05, 0.05, 0.4, WOOD, [0, 0, -0.4]),
          cyl(0.045, 0.12, STEEL, 0, [0, 0, -0.8]),
        ],
        { parent: -1, joint: "hinge", axis: [0, 1, 0], at: [0, 0, 1.75] }
      ),
      body(
        // a fork: its two sides swing past the first rod
        [
          box(0.02, 0.04, 0.32, STEEL, [0.09, 0, -0.32]),
          box(0.02, 0.04, 0.32, STEEL, [-0.09, 0, -0.32]),
        ],
        {
          parent: 0,
          joint: "hinge",
          axis: [1, 0, 0],
          at: [0, 0, -0.8],
        }
      ),
    ],
    start: (W) => {
      W.q.set([1.6, 0.9]);
      W.u.set([0, 2]);
    },
    mark: [1, [0, 0, -0.64]],
    stand: [[cyl(0.045, 0.16, 1, 1, [0, 0, 1.75])]],
    eye: [1.15, 4],
  },
};

// ---------------------------------------------------------------- drawing
const cv = $("view"),
  gl = cv.getContext("webgl2", { antialias: true, alpha: false });
if (!gl) document.body.textContent = "This browser has no WebGL 2.";
const compile = (vs, fs) => {
  const p = gl.createProgram();
  for (const [t, s] of [
    [gl.VERTEX_SHADER, vs],
    [gl.FRAGMENT_SHADER, fs],
  ]) {
    const h = gl.createShader(t);
    gl.shaderSource(h, "#version 300 es\nprecision highp float;\n" + s);
    gl.compileShader(h);
    if (!gl.getShaderParameter(h, gl.COMPILE_STATUS))
      throw new Error(gl.getShaderInfoLog(h));
    gl.attachShader(p, h);
  }
  gl.bindAttribLocation(p, 0, "P");
  gl.bindAttribLocation(p, 1, "N");
  gl.linkProgram(p);
  const at = {};
  for (let i = 0; i < gl.getProgramParameter(p, gl.ACTIVE_UNIFORMS); i++) {
    const n = gl.getActiveUniform(p, i).name;
    at[n] = gl.getUniformLocation(p, n);
  }
  return { p, at };
};
const solid = compile(
  `in vec3 P, N; uniform mat4 cam; uniform mat3 R; uniform vec3 at, r; uniform float flat_, puff;
   out vec3 n, x;
   void main(){ x = at + R*(P*r + N*puff); n = R*(N/r);
     if (flat_ > .5) { x.xy -= x.z*vec2(.35,.25); x.z = .002; }
     gl_Position = cam*vec4(x,1.); }`,
  `in vec3 n, x; out vec4 O; uniform vec3 colour, eye; uniform float flat_, puff;
   void main(){ if (flat_ > .5) { O = vec4(0,0,0,.16); return; }
     if (puff > 0.) { O = vec4(.13,.14,.17,1); return; }
     vec3 m = normalize(n), l = normalize(vec3(.45,.3,.85)), v = normalize(eye-x);
     float d = max(dot(m,l),0.), s = pow(max(dot(m,normalize(l+v)),0.),40.);
     O = vec4(colour*(.42 + .2*m.z + .55*d) + s*.35, 1.); }`
);
const line = compile(
  `in vec3 P; uniform mat4 cam; void main(){ gl_Position = cam*vec4(P,1.); }`,
  `out vec4 O; uniform vec4 colour; void main(){ O = colour; }`
);
const mesh = (P, N) => {
  const v = gl.createVertexArray();
  gl.bindVertexArray(v);
  [P, N].forEach((d, i) => {
    gl.bindBuffer(gl.ARRAY_BUFFER, gl.createBuffer());
    gl.bufferData(gl.ARRAY_BUFFER, new Float32Array(d.flat()), gl.STATIC_DRAW);
    gl.enableVertexAttribArray(i);
    gl.vertexAttribPointer(i, 3, gl.FLOAT, false, 0, 0);
  });
  return { v, n: P.length };
};
const MESH = (() => {
  const bP = [],
    bN = [];
  for (let i = 0; i < 3; i++)
    for (const s of [1, -1]) {
      const at = (a, b) => {
        const p = [0, 0, 0];
        p[i] = s;
        p[(i + 1) % 3] = a * s;
        p[(i + 2) % 3] = b;
        return p;
      };
      for (const [a, b] of [
        [-1, -1],
        [1, -1],
        [1, 1],
        [-1, -1],
        [1, 1],
        [-1, 1],
      ]) {
        bP.push(at(a, b));
        bN.push([0, 1, 2].map((k) => (k === i ? s : 0)));
      }
    }
  const made = { box: mesh(bP, bN) };
  for (let i = 0; i < 3; i++) {
    const P = [],
      N = [],
      pt = (a, z) => {
        const p = [0, 0, 0];
        p[i] = z;
        p[(i + 1) % 3] = Math.cos(a);
        p[(i + 2) % 3] = Math.sin(a);
        return p;
      };
    for (let k = 0; k < 48; k++) {
      const a = (k * Math.PI) / 24,
        b = ((k + 1) * Math.PI) / 24;
      for (const [t, z] of [
        [a, -1],
        [b, -1],
        [b, 1],
        [a, -1],
        [b, 1],
        [a, 1],
      ]) {
        P.push(pt(t, z));
        N.push(pt(t, 0));
      }
      for (const s of [1, -1]) {
        const o = [0, 0, 0];
        o[i] = s;
        P.push(o, pt(s > 0 ? a : b, s), pt(s > 0 ? b : a, s));
        N.push(o, o, o);
      }
    }
    made[`cyl${i}`] = mesh(P, N);
  }
  return made;
})();
const lineBuf = gl.createBuffer(),
  lineArr = gl.createVertexArray();
gl.bindVertexArray(lineArr);
gl.bindBuffer(gl.ARRAY_BUFFER, lineBuf);
gl.enableVertexAttribArray(0);
gl.vertexAttribPointer(0, 3, gl.FLOAT, false, 0, 0);

/** the equations of this scene, one under the other, each with a button that copies it */
let lines = [];
function write() {
  const free = W.bodies.length === 1 && W.bodies[0].joint === "free",
    S = free ? Derive.thrown(W.bodies[0], scene.g) : Derive.derive(W.bodies),
    tex = (at, s) => katex.render(s, at, { throwOnError: false }),
    ball = W.bodies.some((b) => b.joint === "ball");
  const used = new Set(
    S.motion.flatMap((e) => e.terms.flatMap((t) => Object.keys(t.m)))
  );
  lines = S.motion.map((e) => `${S.print(e)}=0`);
  $("how").textContent = free
    ? "Newton for the middle of mass; Euler for the turning, about the body's own axes."
    : "Derived from this scene by Lagrange, one for each coordinate." +
      (ball
        ? " The angles φ, θ, ψ fail where θ = 0; the motion itself is worked out with quaternions."
        : "");
  $("eqs").replaceChildren(
    ...lines.map((s) => {
      const row = document.createElement("div"),
        eq = document.createElement("div"),
        b = document.createElement("button");
      row.className = "eq";
      tex(eq, s);
      b.textContent = "Copy";
      b.onclick = () => copy(s);
      row.append(eq, b);
      return row;
    })
  );
  $("letters").replaceChildren(
    ...[
      ...S.coords.map((c) => [c.q, "", c.label]),
      ...[...S.values]
        .filter(([s]) => used.has(s))
        .map(([s, v]) => [s, `= ${+v.value.toPrecision(4)} ${v.unit}`, v.says]),
      ...(scene.g ? [["g", `= ${scene.g} m/s²`, "gravity"]] : []),
    ].map(([s, v, says]) => {
      const r = document.createElement("tr"),
        cells = [0, 1, 2].map(() => r.insertCell());
      tex(cells[0], s);
      cells[1].textContent = v;
      cells[2].textContent = says;
      return r;
    })
  );
}
async function copy(s) {
  try {
    await navigator.clipboard.writeText(s);
    $("copied").textContent = "Copied as LaTeX.";
  } catch {
    $("copied").textContent = "The browser did not allow copying.";
  }
  setTimeout(() => ($("copied").textContent = ""), 2000);
}

const eye = { a: 0.7, e: 0.35, d: 3.5, z: 1 };
let W,
  scene,
  trail,
  t,
  E0,
  playing = true;
function load(name) {
  scene = SCENES[name];
  W = Space.world(scene.make(), scene.g);
  scene.start(W);
  trail = [];
  t = 0;
  E0 = W.books().E;
  [eye.z, eye.d] = scene.eye;
  $("says").textContent = scene.says;
  write();
}
function draw() {
  const r = devicePixelRatio || 1,
    w = Math.round(cv.clientWidth * r),
    h = Math.round(cv.clientHeight * r);
  if (cv.width !== w || cv.height !== h) {
    cv.width = w;
    cv.height = h;
  }
  gl.viewport(0, 0, w, h);
  gl.clearColor(0.98, 0.972, 0.95, 1);
  gl.clear(gl.COLOR_BUFFER_BIT | gl.DEPTH_BUFFER_BIT);
  gl.enable(gl.DEPTH_TEST);
  gl.enable(gl.CULL_FACE);
  gl.enable(gl.BLEND);
  gl.blendFunc(gl.SRC_ALPHA, gl.ONE_MINUS_SRC_ALPHA);
  const from = [
      Math.cos(eye.e) * Math.cos(eye.a),
      Math.cos(eye.e) * Math.sin(eye.a),
      Math.sin(eye.e),
    ],
    at = add([0, 0, eye.z], mul(from, eye.d)),
    X = unit(cross([0, 0, 1], from)),
    Y = cross(from, X),
    f = 2.2,
    near = 0.05,
    far = 60,
    row = (v, k) => [v[0] * k, v[1] * k, v[2] * k, -Space.dot(v, at) * k],
    A = row(X, (f * h) / w),
    B = row(Y, f),
    C = row(from, 1),
    // with z the way in front of the eye, the depth is ((far + near) z − 2 far near) / (far − near)
    cam = [0, 1, 2, 3].flatMap((i) => [
      A[i],
      B[i],
      (-(far + near) * C[i] - (i === 3 ? 2 * far * near : 0)) / (far - near),
      -C[i],
    ]);
  const P = W.pose(),
    ink = (pts, colour, kind) => {
      if (pts.length < 2) return;
      gl.useProgram(line.p);
      gl.bindVertexArray(lineArr);
      gl.bindBuffer(gl.ARRAY_BUFFER, lineBuf);
      gl.bufferData(
        gl.ARRAY_BUFFER,
        new Float32Array(pts.flat()),
        gl.DYNAMIC_DRAW
      );
      gl.uniformMatrix4fv(line.at.cam, false, cam);
      gl.uniform4f(line.at.colour, ...colour);
      gl.drawArrays(kind, 0, pts.length);
    };
  const floor = [];
  for (let i = -8; i <= 8; i++)
    floor.push([i / 4, -2, 0], [i / 4, 2, 0], [-2, i / 4, 0], [2, i / 4, 0]);
  ink(floor, [0.3, 0.35, 0.45, 0.22], gl.LINES);
  const all = [];
  W.bodies.forEach((b, i) => {
    for (const p of b.parts)
      all.push([
        p,
        P[i].R,
        add(P[i].o, app(P[i].R, b.joint === "free" ? sub(p.at, b.own) : p.at)),
        i,
      ]);
  });
  for (const s of scene.stand ?? [])
    for (const p of s)
      all.push([
        p,
        [
          [1, 0, 0],
          [0, 1, 0],
          [0, 0, 1],
        ],
        p.at,
        -1,
      ]);
  gl.useProgram(solid.p);
  gl.uniformMatrix4fv(solid.at.cam, false, cam);
  gl.uniform3f(solid.at.eye, ...at);
  const COLOUR = [
    [0.72, 0.52, 0.3],
    [0.55, 0.6, 0.66],
  ];
  for (const pass of ["shadow", "edge", "solid"]) {
    gl.uniform1f(solid.at.flat_, pass === "shadow" ? 1 : 0);
    gl.uniform1f(solid.at.puff, pass === "edge" ? 0.0022 * eye.d : 0);
    gl.cullFace(pass === "edge" ? gl.FRONT : gl.BACK);
    gl.depthMask(pass !== "shadow");
    for (const [p, R, o, i] of all) {
      const M = MESH[p.kind === "box" ? "box" : `cyl${p.along}`];
      gl.bindVertexArray(M.v);
      gl.uniformMatrix3fv(
        solid.at.R,
        false,
        [0, 1, 2].flatMap((k) => [R[0][k], R[1][k], R[2][k]])
      );
      gl.uniform3f(solid.at.at, ...o);
      gl.uniform3f(solid.at.r, ...p.r);
      gl.uniform3f(
        solid.at.colour,
        ...(i < 0 ? [0.4, 0.42, 0.45] : COLOUR[i % 2])
      );
      gl.drawArrays(gl.TRIANGLES, 0, M.n);
    }
  }
  gl.cullFace(gl.BACK);
  ink(trail, [0.12, 0.45, 0.35, 0.8], gl.LINE_STRIP);
  if ($("arrows").checked) {
    const arrow = (o, v, len, colour) => {
      const k = Math.hypot(...v);
      if (k < 1e-9) return;
      const u = mul(v, 1 / k),
        e = add(o, mul(u, len)),
        // broad side to the eye
        s = unit(cross(u, sub(at, e))),
        a = add(o, mul(s, 0.008)),
        b = sub(o, mul(s, 0.008)),
        n = sub(e, mul(u, 0.1));
      gl.disable(gl.DEPTH_TEST);
      gl.disable(gl.CULL_FACE);
      ink(
        [
          a,
          b,
          add(n, mul(s, 0.008)),
          b,
          add(n, mul(s, 0.008)),
          sub(n, mul(s, 0.008)),
          add(n, mul(s, 0.035)),
          sub(n, mul(s, 0.035)),
          e,
        ],
        [...colour, 1],
        gl.TRIANGLES
      );
      gl.enable(gl.DEPTH_TEST);
    };
    const s = P.at(-1),
      b = W.bodies.at(-1),
      L = add(
        app(
          s.R,
          Space.back(s.R, s.w).map((x, k) => x * b.I[k])
        ),
        b.joint === "free" ? [0, 0, 0] : mul(cross(sub(s.c, s.o), s.vc), b.m)
      );
    arrow(s.c, L, 0.8, [0.12, 0.37, 0.66]);
    arrow(s.c, s.w, 0.6, [0.7, 0.15, 0.12]);
  }
}
const books = () => {
  const { E } = W.books(),
    s = W.pose().at(-1);
  const rows = [
    ["time", `${t.toFixed(2)} s`],
    ["energy", `${E.toFixed(6)} J`],
    ["energy lost by the steps", `${Math.abs(E - E0).toExponential(1)} J`],
    ["turning rate |ω|", `${Math.hypot(...s.w).toFixed(3)} rad/s`],
  ];
  $("books").innerHTML = rows
    .map(([a, b]) => `<tr><td>${a}</td><td>${b}</td></tr>`)
    .join("");
};

const H = 1 / 2880;
let was = performance.now(),
  owed = 0;
function frame(now) {
  const dt = Math.min(0.05, (now - was) / 1000);
  was = now;
  if (playing) {
    owed += dt * +$("speed").value;
    while (owed >= H) {
      if (!W.step(H)) break;
      owed -= H;
      t += H;
    }
    const [i, p] = scene.mark,
      s = W.pose()[i],
      b = W.bodies[i];
    trail.push(add(s.o, app(s.R, b.joint === "free" ? sub(p, b.own) : p)));
    if (trail.length > 900) trail.shift();
  }
  draw();
  books();
  requestAnimationFrame(frame);
}
for (const n of Object.keys(SCENES)) {
  $("scene").add(new Option(n));
  const make = SCENES[n].make;
  // a free body is followed by its middle of mass: remember where that is in its solids
  SCENES[n].make = () => make().map((b) => ({ ...b, own: b.mid }));
}
$("scene").onchange = () => load($("scene").value);
$("again").onclick = () => load($("scene").value);
$("copyall").onclick = () => copy(lines.join("\n"));
$("play").onclick = () => {
  playing = !playing;
  $("play").textContent = playing ? "Pause" : "Play";
};
$("speed").oninput = () => ($("speedV").textContent = `${$("speed").value} ×`);
$("speed").oninput();
cv.onpointermove = (e) => {
  if (!e.buttons) return;
  eye.a -= e.movementX * 0.008;
  eye.e = Math.max(-0.1, Math.min(1.5, eye.e + e.movementY * 0.008));
};
cv.onpointerdown = (e) => cv.setPointerCapture(e.pointerId);
cv.addEventListener(
  "wheel",
  (e) => {
    e.preventDefault();
    eye.d = Math.max(1, Math.min(12, eye.d * Math.exp(e.deltaY * 0.001)));
  },
  { passive: false }
);
load($("scene").value);
requestAnimationFrame(frame);
