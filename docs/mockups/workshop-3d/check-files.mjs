/*
 * CAD files, written here by hand in the ways different programs write them, then read and weighed.
 * A round face may be one piece with a seam, one piece without, or two halves.
 */
import vm from "node:vm";
import { deflateRawSync } from "node:zlib";
import { readFileSync } from "node:fs";
const X = vm.createContext({
  console,
  Math,
  performance,
  TextDecoder,
  TextEncoder,
  DataView,
  Uint8Array,
  Blob,
  Response,
  DecompressionStream,
});
for (const [f, n] of [
  ["../engine-3d/solids.js", "Solids"],
  ["mat.js", "Mat"],
  ["cut.js", "Cut"],
  ["shape.js", "Shape"],
  ["files.js", "Files"],
])
  vm.runInContext(
    readFileSync(new URL(f, import.meta.url), "utf8") +
      `;globalThis.${n}=${n};`,
    X,
    { filename: f }
  );
const { Cut, Shape, Files } = X,
  { PI, cos, sin } = Math;
let right = 0,
  wrong = 0;
const is = (what, got, want, tol = 1e-9) => {
  const off = Math.abs(got - want) / Math.max(Math.abs(want), 1e-12),
    ok = want === 0 ? Math.abs(got) <= tol : off <= tol;
  ok ? right++ : wrong++;
  console.log(
    `${ok ? "ok " : "BAD"} ${what}: ${+got.toPrecision(8)}, answer ${+want.toPrecision(8)}`
  );
};
/** a STEP file being written */
function writer(unit = "(LENGTH_UNIT()NAMED_UNIT(*)SI_UNIT(.MILLI.,.METRE.))") {
  const L = [];
  const e = (s) => `#${L.push(s)}`,
    n = (x) => {
      const s = String(+x.toFixed(12));
      return /[.e]/.test(s) ? s : s + ".";
    },
    pt = (p) => e(`CARTESIAN_POINT('',(${p.map(n)}))`),
    dir = (p) => e(`DIRECTION('',(${p.map(n)}))`),
    ax = (o, z = [0, 0, 1], x = [1, 0, 0]) =>
      e(`AXIS2_PLACEMENT_3D('',${pt(o)},${dir(z)},${dir(x)})`),
    vx = (p) => e(`VERTEX_POINT('',${pt(p)})`),
    line = (a, b, A = vx(a), B = vx(b)) => {
      const d = b.map((x, i) => x - a[i]);
      return e(
        `EDGE_CURVE('',${A},${B},${e(`LINE('',${pt(a)},${e(`VECTOR('',${dir(d)},1.)`)})`)},.T.)`
      );
    },
    circle = (o, r, A, B = A, z, x) =>
      e(
        `EDGE_CURVE('',${A},${B},${e(`CIRCLE('',${ax(o, z, x)},${n(r)})`)},.T.)`
      ),
    loop = (...l) =>
      e(
        `EDGE_LOOP('',(${l.map(([c, s = 1]) => e(`ORIENTED_EDGE('',*,*,${c},${s ? ".T." : ".F."})`))}))`
      ),
    face = (srf, loops, same = 1) =>
      e(
        `ADVANCED_FACE('',(${loops.map((l, i) => e(`FACE_${i ? "" : "OUTER_"}BOUND('',${l},.T.)`))}),${srf},${same ? ".T." : ".F."})`
      ),
    plane = (o, z, x) => e(`PLANE('',${ax(o, z, x)})`),
    solid = (f, name = "") =>
      e(`MANIFOLD_SOLID_BREP('${name}',${e(`CLOSED_SHELL('',(${f}))`)})`),
    ctx = () =>
      e(
        `(GEOMETRIC_REPRESENTATION_CONTEXT(3)GLOBAL_UNIT_ASSIGNED_CONTEXT((${e(unit)}))REPRESENTATION_CONTEXT('',''))`
      ),
    text = () =>
      `ISO-10303-21;\nHEADER;ENDSEC;\nDATA;\n${L.map((s, i) => `#${i + 1}=${s};`).join("\n")}\nENDSEC;\nEND-ISO-10303-21;`;
  /** a block's six faces between shared corners, some with more loops in them */
  const block = ([a, b, c], [d, f, g], more = {}) => {
    const P = [
        [a, b, c],
        [d, b, c],
        [d, f, c],
        [a, f, c],
        [a, b, g],
        [d, b, g],
        [d, f, g],
        [a, f, g],
      ],
      V = P.map(vx),
      E = {};
    const ed = (i, j) =>
      E[`${i},${j}`]
        ? [E[`${i},${j}`]]
        : E[`${j},${i}`]
          ? [E[`${j},${i}`], 0]
          : [(E[`${i},${j}`] = line(P[i], P[j], V[i], V[j]))];
    const side = (k, o, z, x) =>
      face(plane(o, z, x), [
        loop(...k.map((i, h) => ed(i, k[(h + 1) % 4]))),
        ...(more[k] ?? []),
      ]);
    return [
      side([0, 3, 2, 1], P[0], [0, 0, -1], [1, 0, 0]),
      side([4, 5, 6, 7], P[4], [0, 0, 1], [1, 0, 0]),
      side([0, 1, 5, 4], P[0], [0, -1, 0], [1, 0, 0]),
      side([1, 2, 6, 5], P[1], [1, 0, 0], [0, 1, 0]),
      side([2, 3, 7, 6], P[2], [0, 1, 0], [1, 0, 0]),
      side([3, 0, 4, 7], P[3], [-1, 0, 0], [0, 1, 0]),
    ];
  };
  return {
    e,
    n,
    pt,
    dir,
    ax,
    vx,
    line,
    circle,
    loop,
    face,
    plane,
    solid,
    ctx,
    text,
    block,
  };
}
const V = (p) => Cut.weigh(p.skin).V,
  open = (p) => {
    const s = [0, 0, 0];
    let all = 0;
    for (const q of p.skin) {
      const c = Cut.cross(Cut.sub(q.p[1], q.p[0]), Cut.sub(q.p[2], q.p[0]));
      c.forEach((x, k) => (s[k] += x));
      all += Math.hypot(...c);
    }
    return Math.hypot(...s) / all;
  };
const say = (r) => r.notes.length && (wrong++, console.log("BAD", r.notes));
const poly = sin((2 * PI) / 72) / ((2 * PI) / 72); // a circle of 72 straight pieces
for (const style of ["with a seam", "without one", "in halves"]) {
  const w = writer(),
    o = [30, 30],
    r = 8,
    P = (z, s = 1) => [o[0] + s * r, o[1], z];
  const [a, b] = [w.vx(P(0)), w.vx(P(10))],
    cyl = () => w.e(`CYLINDRICAL_SURFACE('',${w.ax([30, 30, 0])},8.)`);
  let low, top, walls;
  if (style !== "in halves") {
    const c0 = w.circle([30, 30, 0], r, a),
      c1 = w.circle([30, 30, 10], r, b),
      s = w.line(P(0), P(10), a, b);
    low = w.loop([c0]);
    top = w.loop([c1, 0]);
    walls = [
      style === "with a seam"
        ? w.face(cyl(), [w.loop([c1], [s, 0], [c0, 0], [s])], 0)
        : w.face(cyl(), [w.loop([c1]), w.loop([c0, 0])], 0),
    ];
  } else {
    const c = w.vx(P(0, -1)),
      d = w.vx(P(10, -1)),
      h = [
        w.circle([30, 30, 0], r, a, c),
        w.circle([30, 30, 0], r, c, a),
        w.circle([30, 30, 10], r, b, d),
        w.circle([30, 30, 10], r, d, b),
      ],
      s = w.line(P(0), P(10), a, b),
      t = w.line(P(0, -1), P(10, -1), c, d);
    low = w.loop([h[0]], [h[1]]);
    top = w.loop([h[3], 0], [h[2], 0]);
    walls = [
      w.face(cyl(), [w.loop([h[2]], [t, 0], [h[0], 0], [s])], 0),
      w.face(cyl(), [w.loop([h[3]], [s, 0], [h[1], 0], [t])], 0),
    ];
  }
  w.solid(
    [
      ...w.block([0, 0, 0], [100, 60, 10], {
        "0,3,2,1": [low],
        "4,5,6,7": [top],
      }),
      ...walls,
    ],
    "plate"
  );
  const R = await Files.read("a.step", new TextEncoder().encode(w.text())),
    p = R.parts[0];
  say(R);
  is(`a plate with a hole, ${style}`, V(p), 60000 - PI * 640 * poly, 1e-9);
  is("  closed", open(p), 0, 1e-12);
  const f = p.faces.filter((g) => g.kind === "round");
  is("  its round face: radius", f[0].r, 8);
  is("  length", f[0].h, 10);
  is("  and it is a hole", +!f[0].out, 1);
}
{
  // balls, a ring, a cone, half a ball
  const w = writer();
  const ball = w.e(`SPHERICAL_SURFACE('',${w.ax([1, 2, 3])},20.)`);
  w.solid([w.face(ball, [w.e(`VERTEX_LOOP('',${w.vx([1, 2, 23])})`)])], "ball");
  w.solid(
    [
      w.face(w.e(`TOROIDAL_SURFACE('',${w.ax([0, 0, 0])},30.,5.)`), [
        w.e(`VERTEX_LOOP('',${w.vx([35, 0, 0])})`),
      ]),
    ],
    "ring"
  );
  const v = w.vx([10, 0, 0]),
    c = w.circle([0, 0, 0], 10, v),
    ang = Math.atan(10 / 30);
  w.solid(
    [
      w.face(w.plane([0, 0, 0], [0, 0, -1], [1, 0, 0]), [w.loop([c, 0])]),
      w.face(
        w.e(
          `CONICAL_SURFACE('',${w.ax([0, 0, 0], [0, 0, -1])},10.,${w.n(ang)})`
        ),
        [w.loop([c])]
      ),
    ],
    "cone"
  );
  const c2 = w.circle([0, 0, 0], 10, v);
  w.solid(
    [
      w.face(w.plane([0, 0, 0], [0, 0, -1], [1, 0, 0]), [w.loop([c2, 0])]),
      w.face(w.e(`SPHERICAL_SURFACE('',${w.ax([0, 0, 0])},10.)`), [
        w.loop([c2]),
      ]),
    ],
    "dome"
  );
  const R = await Files.read("b.stp", new TextEncoder().encode(w.text()));
  say(R);
  const by = Object.fromEntries(R.parts.map((p) => [p.name, p]));
  is("a whole ball", V(by.ball), (4 / 3) * PI * 8000, 4e-3);
  is("  closed", open(by.ball), 0, 1e-10);
  is("a ring", V(by.ring), 2 * PI * PI * 30 * 25, 8e-3);
  is("  closed", open(by.ring), 0, 1e-10);
  is("a cone to its tip", V(by.cone), PI * 1000 * poly, 1e-6);
  is("  closed", open(by.cone), 0, 1e-10);
  is("half a ball", V(by.dome), (2 / 3) * PI * 1000, 4e-3);
  is("  closed", open(by.dome), 0, 1e-10);
}
{
  // a quarter of a round bar whose bent side is a rational B-spline
  const w = writer(),
    r = 25,
    h = 40,
    s2 = Math.SQRT1_2,
    arc = (z, a, b) => {
      const p = [
        [r, 0, z],
        [r, r, z],
        [0, r, z],
      ].map(w.pt);
      return w.e(
        `EDGE_CURVE('',${a},${b},${w.e(`(BOUNDED_CURVE()B_SPLINE_CURVE(2,(${p}),.UNSPECIFIED.,.F.,.F.)B_SPLINE_CURVE_WITH_KNOTS((3,3),(0.,1.),.UNSPECIFIED.)CURVE()GEOMETRIC_REPRESENTATION_ITEM()RATIONAL_B_SPLINE_CURVE((1.,${s2},1.))REPRESENTATION_ITEM(''))`)},.T.)`
      );
    };
  const P = [
      [0, 0, 0],
      [r, 0, 0],
      [0, r, 0],
      [0, 0, h],
      [r, 0, h],
      [0, r, h],
    ],
    v = P.map(w.vx),
    L = (i, j) => w.line(P[i], P[j], v[i], v[j]);
  const a0 = arc(0, v[1], v[2]),
    a1 = arc(h, v[4], v[5]),
    [oa, ob, oh, pa, pb, ua, ub] = [
      L(0, 1),
      L(0, 2),
      L(0, 3),
      L(3, 4),
      L(3, 5),
      L(1, 4),
      L(2, 5),
    ];
  const net = [
      [r, 0],
      [r, r],
      [0, r],
    ].map(([x, y]) => `(${w.pt([x, y, 0])},${w.pt([x, y, h])})`),
    bs = w.e(
      `(BOUNDED_SURFACE()B_SPLINE_SURFACE(2,1,(${net}),.UNSPECIFIED.,.F.,.F.,.F.)B_SPLINE_SURFACE_WITH_KNOTS((3,3),(2,2),(0.,1.),(0.,1.),.UNSPECIFIED.)GEOMETRIC_REPRESENTATION_ITEM()RATIONAL_B_SPLINE_SURFACE(((1.,1.),(${s2},${s2}),(1.,1.)))REPRESENTATION_ITEM('')SURFACE())`
    );
  w.solid(
    [
      w.face(w.plane([0, 0, 0], [0, 0, -1], [1, 0, 0]), [
        w.loop([ob], [a0, 0], [oa, 0]),
      ]),
      w.face(w.plane([0, 0, h], [0, 0, 1], [1, 0, 0]), [
        w.loop([pa], [a1], [pb, 0]),
      ]),
      w.face(w.plane([0, 0, 0], [0, -1, 0], [1, 0, 0]), [
        w.loop([oa], [ua], [pa, 0], [oh, 0]),
      ]),
      w.face(w.plane([0, 0, 0], [-1, 0, 0], [0, 1, 0]), [
        w.loop([oh], [pb], [ub, 0], [ob, 0]),
      ]),
      w.face(bs, [w.loop([a0], [ub], [a1, 0], [ua, 0])]),
    ],
    "wedge"
  );
  const R = await Files.read("c.step", new TextEncoder().encode(w.text()));
  say(R);
  is(
    "a quarter bar with a free-form side",
    V(R.parts[0]),
    (PI / 4) * r * r * h,
    6e-3
  );
  is("  closed", open(R.parts[0]), 0, 1e-9);
}
{
  // an assembly in inches: one block used twice, moved and turned
  const w = writer(
    "(CONVERSION_BASED_UNIT('INCH',#999)LENGTH_UNIT()NAMED_UNIT(#998))"
  );
  const ctx = w.ctx(),
    S = w.solid(w.block([0, 0, 0], [2, 1, 1]), ""),
    org = w.ax([0, 0, 0]),
    rep = w.e(`ADVANCED_BREP_SHAPE_REPRESENTATION('',(${org},${S}),${ctx})`),
    pd = (name) => {
      const p = w.e(`PRODUCT('${name}','${name}','',(#1))`),
        f = w.e(`PRODUCT_DEFINITION_FORMATION('','',${p})`);
      return w.e(`PRODUCT_DEFINITION('design','',${f},#1)`);
    },
    A = pd("frame"),
    B = pd("brick"),
    sdr = (d, r) =>
      w.e(
        `SHAPE_DEFINITION_REPRESENTATION(${w.e(`PRODUCT_DEFINITION_SHAPE('','',${d})`)},${r})`
      );
  const t1 = w.ax([0, 0, 5]),
    t2 = w.ax([10, 0, 0], [0, 0, 1], [0, 1, 0]),
    top = w.e(`SHAPE_REPRESENTATION('',(${org},${t1},${t2}),${ctx})`);
  sdr(A, top);
  sdr(B, rep);
  for (const [t, name] of [
    [t1, "one"],
    [t2, "two"],
  ]) {
    const T = w.e(`ITEM_DEFINED_TRANSFORMATION('','',${org},${t})`),
      rel = w.e(
        `(REPRESENTATION_RELATIONSHIP('','',${rep},${top})REPRESENTATION_RELATIONSHIP_WITH_TRANSFORMATION(${T})SHAPE_REPRESENTATION_RELATIONSHIP())`
      ),
      use = w.e(
        `NEXT_ASSEMBLY_USAGE_OCCURRENCE('${name}','${name}','',${A},${B},$)`
      );
    w.e(
      `CONTEXT_DEPENDENT_SHAPE_REPRESENTATION(${rel},${w.e(`PRODUCT_DEFINITION_SHAPE('','',${use})`)})`
    );
  }
  const text = w
    .text()
    .replace(
      "ENDSEC;\nEND-ISO",
      "#998=DIMENSIONAL_EXPONENTS(1.,0.,0.,0.,0.,0.,0.);\n#999=LENGTH_MEASURE_WITH_UNIT(LENGTH_MEASURE(25.4),#1000);\n#1000=(LENGTH_UNIT()NAMED_UNIT(*)SI_UNIT(.MILLI.,.METRE.));\nENDSEC;\nEND-ISO"
    );
  const R = await Files.read("d.step", new TextEncoder().encode(text));
  say(R);
  is("an assembly in inches: parts", R.parts.length, 2);
  is("  each of 2 cubic inches", V(R.parts[0]), 2 * 25.4 ** 3);
  const c = Cut.weigh(R.parts[1].skin).c;
  is("  the turned one: x", c[0], 9.5 * 25.4);
  is("  y", c[1], 1 * 25.4);
  is("  the raised one: z", Cut.weigh(R.parts[0].skin).c[2], 5.5 * 25.4);
  is(`  its name is ${R.parts[0].name}`, +(R.parts[0].name === "brick"), 1);
}
{
  // out as STL, and in again: what was round is found to be round
  const s = Shape.make({
    steps: [
      { id: "a", do: "push", draw: [{ box: [0, 0, 80, 50] }], h: 12 },
      {
        id: "b",
        do: "push",
        draw: [{ circle: [25, 25, 9] }],
        h: 40,
        how: "add",
      },
      {
        id: "c",
        do: "push",
        draw: [{ circle: [60, 25, 6] }],
        h: 12,
        how: "cut",
      },
    ],
  });
  const b = Files.write([{ skin: s.skin }]),
    R = await Files.read("e.stl", b),
    p = R.parts[0],
    f = p.faces.filter((g) => g.kind === "round");
  is("an STL file keeps its volume", V(p), Cut.weigh(s.skin).V, 1e-6);
  is("  with no open side", p.open, 0);
  is("  round faces found", f.length, 2);
  is("  the pin's radius", f.find((g) => g.out)?.r ?? 0, 9, 5e-3);
  is("  the hole's radius", f.find((g) => !g.out)?.r ?? 0, 6, 5e-3);
  is("  flat faces found", p.faces.filter((g) => g.kind === "flat").length, 7);
  const cut = Cut.both(
    p.skin,
    Shape.make({
      steps: [{ id: "x", do: "push", draw: [{ circle: [40, 10, 3] }], h: 30 }],
    }).skin,
    "cut"
  );
  is("  and it can be drilled", Cut.weigh(cut).V, V(p) - PI * 9 * 12, 1e-5);
}
{
  // OBJ with four-sided faces, and 3MF, which is a zip
  const obj =
    "o cube\nv 0 0 0\nv 1 0 0\nv 1 1 0\nv 0 1 0\nv 0 0 1\nv 1 0 1\nv 1 1 1\nv 0 1 1\nf 4 3 2 1\nf 5 6 7 8\nf 1 2 6 5\nf 2/1 3/1 7/1 6/1\nf 3 4 8 7\nf -5 -8 -4 -1\n";
  is(
    "an OBJ cube",
    V((await Files.read("f.obj", new TextEncoder().encode(obj))).parts[0]),
    1
  );
  const F = [
      [3, 2, 1],
      [3, 1, 0],
      [4, 5, 6],
      [4, 6, 7],
      [0, 1, 5],
      [0, 5, 4],
      [1, 2, 6],
      [1, 6, 5],
      [2, 3, 7],
      [2, 7, 6],
      [3, 0, 4],
      [3, 4, 7],
    ],
    C = [
      [0, 0, 0],
      [1, 0, 0],
      [1, 1, 0],
      [0, 1, 0],
      [0, 0, 1],
      [1, 0, 1],
      [1, 1, 1],
      [0, 1, 1],
    ],
    xml = `<?xml version="1.0"?><model unit="centimeter"><resources><object id="1" name="die" type="model"><mesh><vertices>${C.map((c) => `<vertex x="${c[0]}" y="${c[1]}" z="${c[2]}"/>`).join("")}</vertices><triangles>${F.map((f) => `<triangle v1="${f[0]}" v2="${f[1]}" v3="${f[2]}"/>`).join("")}</triangles></mesh></object><object id="2"><components><component objectid="1" transform="1 0 0 0 1 0 0 0 1 5 0 0"/><component objectid="1"/></components></object></resources><build><item objectid="2" transform="2 0 0 0 2 0 0 0 2 0 0 0"/></build></model>`,
    raw = Buffer.from(xml),
    z = deflateRawSync(raw),
    name = Buffer.from("3D/3dmodel.model"),
    h = Buffer.alloc(30),
    d = Buffer.alloc(46),
    t = Buffer.alloc(22);
  h.writeUInt32LE(0x04034b50);
  h.writeUInt16LE(8, 8);
  h.writeUInt32LE(z.length, 18);
  h.writeUInt32LE(raw.length, 22);
  h.writeUInt16LE(name.length, 26);
  d.writeUInt32LE(0x02014b50);
  d.writeUInt16LE(8, 10);
  d.writeUInt32LE(z.length, 20);
  d.writeUInt32LE(raw.length, 24);
  d.writeUInt16LE(name.length, 28);
  t.writeUInt32LE(0x06054b50);
  t.writeUInt16LE(1, 10);
  t.writeUInt32LE(30 + name.length + z.length, 16);
  const R = await Files.read(
    "g.3mf",
    new Uint8Array(Buffer.concat([h, name, z, d, name, t]))
  );
  is("a 3MF file: things", R.parts.length, 2);
  is("  each a cube of 2 cm", V(R.parts[0]), 8000);
  is("  the first one's middle", Cut.weigh(R.parts[0].skin).c[0], 110);
}
for (const [n, t] of [
  ["x.f3d", "a"],
  ["x.step", "hello"],
  ["x.stl", "hello"],
]) {
  const says = await Files.read(n, new TextEncoder().encode(t)).then(
    () => "",
    (e) => e.message
  );
  is(`${n} with nonsense says: ${says}`, +!!says, 1);
}
console.log(`${right} right, ${wrong} wrong`);
process.exit(wrong ? 1 : 0);
