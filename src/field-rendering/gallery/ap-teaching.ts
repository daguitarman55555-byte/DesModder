/** Six AP demonstrations using existing scenes, probes, clocks, and demo modes. */
import { renameIdentifier } from "../identifiers";
import { probeArrows2D, probeArrows3D, type ProbeArrow } from "./probe";
import type {
  GalleryPreset,
  GalleryVariable,
  SceneItem,
  ColorMeaning,
} from "./types";
const { raw } = String;
const par = (s: string) => raw`\left(${s}\right)`;
const mul = (...s: string[]) => s.map(par).join(raw`\cdot`);
const sq = (s: string) => `${par(s)}^{2}`;
const frac = (a: string, b: string) => raw`\frac{${a}}{${b}}`;
const sin = (s: string) => raw`\sin${par(s)}`,
  cos = (s: string) => raw`\cos${par(s)}`;
const point = (s: string[]) => par(s.join(","));
const only = (s: string) => raw`\left\{${s}\right\}`;
const guard = (s: string, f: string) => raw`\left\{${s}:${f},0\right\}`;
const variable = (
  name: string,
  value: number,
  min: number,
  max: number,
  step = 0.1
): GalleryVariable => ({ name, value, min, max, step });
const toggle = (
  name: string,
  value: number,
  label: string
): GalleryVariable => ({ ...variable(name, value, 0, 1, 1), toggle: label });
const obj = (
  key: string,
  latex: string,
  extra: Partial<SceneItem> = {}
): SceneItem => ({ key, latex, color: "#394555", ...extra });
const curve = (
  key: string,
  xyz: string[],
  domain: readonly [string, string],
  extra: Partial<SceneItem> = {}
) => obj(key, point(xyz), { domain, lineWidth: 2, ...extra });
const surface = (
  key: string,
  xyz: string[],
  u: readonly [string, string],
  v: readonly [string, string],
  extra: Partial<SceneItem> = {}
) =>
  obj(key, point(xyz), {
    domainU: u,
    domainV: v,
    fill: true,
    fillOpacity: 1,
    ...extra,
  });
const atProbe = (s: string) =>
  ["x", "y", "z"].reduce((v, a) => renameIdentifier(v, a, `p_{${a}}`), s);
interface Demo {
  field: string[];
  tint: string;
  scale: number;
  vars: GalleryVariable[];
  scene: SceneItem[];
  label: string;
  valid: string;
  seed: string;
  clock?: boolean;
  extra?: ProbeArrow[];
  stream?: string;
}
function model(id: string, dim: 2 | 3): Demo {
  const z = dim === 3 ? "z" : "0",
    r2 = `x^{2}+y^{2}+${sq(z)}`,
    rho = "x^{2}+y^{2}";
  const m: Demo = {
    field: ["0", "0", "0"],
    tint: "0",
    scale: 3,
    vars: [],
    scene: [],
    label: "v",
    valid: "1>0",
    seed: "1",
  };
  if (id === "ap-projectile") {
    m.vars = [
      variable("g", 2, 0.5, 4),
      variable("u", 3, 1, 5),
      variable("v", 3, 1, 5),
      variable("h", 0, 0, 2),
      ...(dim === 3 ? [variable("w", 0.5, -1, 1)] : []),
    ];
    m.field = ["0", "-g", "0"];
    m.tint = "gy";
    m.label = "g";
    m.valid = "y>0";
    m.clock = true;
    // A single exact flight, clamped at its first impact. Reset launches again.
    const flight = frac(raw`v+\sqrt{v^{2}+2gh}`, "g");
    const time = raw`\min${par(`T_{scene},${flight}`)}`;
    const position = (t: string) => [
      `${mul("u", t)}-4`,
      `h+${mul("v", t)}-${mul("g/2", sq(t))}`,
      ...(dim === 3 ? [mul("w", t)] : []),
    ];
    m.scene.push(
      curve("trajectory", position("t"), ["0", flight], {
        explains: true,
        lineStyle: "DASHED",
      }),
      obj("projectile", point(position(time)), {
        points: true,
        pointSize: dim === 2 ? 14 : 5,
        color: "#c37229",
      })
    );
    if (dim === 2) m.scene.push(obj("ground", "y=0", { lineWidth: 3 }));
    else
      m.scene.push(
        surface("ground", ["u", "0", "v"], ["-5", "5"], ["-3", "3"], {
          color: "#697477",
        })
      );
    const body = {
      at: point(position(time)),
      gain: "s_{gain}",
      names: "s_{names}",
      damp: "s_{damp}",
      reach: dim === 2 ? 4 : 2.5,
      valid: `T_{scene}<${flight}`,
      dimensions: dim,
      arrows: [
        {
          key: "projectileVelocity",
          vector: point([
            "u",
            `v-${mul("g", time)}`,
            ...(dim === 3 ? ["w"] : []),
          ]),
          toggle: "s_{extra}",
          name: raw`\vec{v}`,
          color: "#a55222",
          nameColor: "#a55222",
        },
      ],
    };
    m.scene.push(
      ...(dim === 2 ? probeArrows2D(body) : probeArrows3D(body)).map((s) => ({
        ...s,
        explains: true,
      }))
    );
    m.vars.push(toggle("s_{extra}", 1, "Projectile velocity"));
  } else if (id === "ap-shm") {
    m.vars = [
      variable("k", 1, 0.25, 3),
      variable("m", 1, 0.5, 3),
      variable("A", 2, 0.5, 3),
    ];
    m.clock = true;
    const omega = raw`\sqrt{\frac{k}{m}}`;
    m.scene.push(
      obj(
        "oscillator",
        point([
          mul("A", cos(mul(omega, "T_{scene}"))),
          mul("-A", omega, sin(mul(omega, "T_{scene}"))),
          ...(dim === 3 ? ["0"] : []),
        ]),
        { points: true, pointSize: dim === 2 ? 12 : 4, color: "#c37229" }
      )
    );
    // x is displacement; y is velocity. z is an inert display coordinate, not position.
    m.field = ["y", "-kx/m", "0"];
    m.tint = "my^{2}/2+kx^{2}/2";
    m.scale = 8;
    m.seed = dim === 3 ? "e^{-30z^{2}}" : "1";
    m.stream = m.tint;
    m.label = "s";
    if (dim === 3)
      m.scene.push(
        surface("phaseplane", ["u", "v", "0"], ["-4", "4"], ["-4", "4"], {
          explains: true,
          fillOpacity: 0.08,
        })
      );
  } else if (id === "ap-circular") {
    m.vars = [
      variable("w", 0.7, -1.5, 1.5),
      variable("R", 2.5, 1, 4),
      toggle("s_{extra}", 1, "Centripetal acceleration"),
    ];
    m.field = ["-wy", "wx", "0"];
    m.tint = `w^{2}${par(rho)}/2`;
    m.scale = 4;
    m.clock = true;
    m.seed = mul(
      `e^{-2${sq(raw`\sqrt{${rho}}-R`)}}`,
      dim === 3 ? "e^{-8z^{2}}" : "1"
    );
    m.stream = rho;
    m.extra = [
      {
        key: "centripetal",
        vector: point([
          "-w^{2}p_{x}",
          "-w^{2}p_{y}",
          ...(dim === 3 ? ["0"] : []),
        ]),
        toggle: "s_{extra}",
        name: raw`\vec{a}`,
        color: "#a55222",
        nameColor: "#a55222",
      },
    ];
    m.scene.push(
      curve(
        "orbit",
        [mul("R", cos("t")), mul("R", sin("t")), ...(dim === 3 ? ["0"] : [])],
        ["0", raw`2\pi`],
        { explains: true }
      ),
      obj(
        "marker",
        point([
          mul("R", cos("wT_{scene}")),
          mul("R", sin("wT_{scene}")),
          ...(dim === 3 ? ["0"] : []),
        ]),
        { points: true, pointSize: dim === 2 ? 12 : 4, color: "#c37229" }
      )
    );
  } else if (id === "ap-nozzle") {
    m.vars = [
      variable("U", 1, 0.3, 2),
      variable("a", 0.12, 0.03, 0.2, 0.01),
      variable("H", dim === 2 ? 1.7 : 1.4, 1, 2),
      variable("d", 1, 0.5, 2),
    ];
    const f = "1+ax",
      den = dim === 2 ? "1" : "2";
    m.field = [mul("U", f), `-${frac("Uay", den)}`, dim === 3 ? "-Uaz/2" : "0"];
    const width = dim === 2 ? frac("H", f) : frac("H", raw`\sqrt{${f}}`);
    m.valid = raw`\max${par(`\\left|x\\right|/4,${frac(raw`\sqrt{y^{2}+${sq(z)}}`, width)}`)}<1`;
    m.tint = `1+${mul("d/2", `U^{2}-${par(m.field.map(sq).join("+"))}`)}`;
    m.scale = 2;
    m.stream = mul("U", f, "y");
    if (dim === 2)
      for (const s of [-1, 1])
        m.scene.push(
          curve(
            "wall" + (s > 0 ? "p" : "m"),
            ["t", mul(String(s), frac("H", "1+at"))],
            ["-4", "4"],
            { lineWidth: 4, color: "#6a7980" }
          )
        );
    else
      m.scene.push(
        surface(
          "wall",
          [
            "u",
            mul(frac("H", raw`\sqrt{1+au}`), cos("v")),
            mul(frac("H", raw`\sqrt{1+au}`), sin("v")),
          ],
          ["-4", "4"],
          [raw`\pi`, raw`2\pi`],
          { color: "#6a7980" }
        )
      );
  } else if (id === "ap-conductor") {
    m.vars = [variable("E", 1, -2, 2), variable("R", 1.3, 0.6, 2)];
    m.valid = `${r2}>R^{2}`;
    m.label = "E";
    m.field = [
      mul(
        "E",
        `1-${frac("R^{3}", `${par(r2)}^{1.5}`)}+${frac("3R^{3}x^{2}", `${par(r2)}^{2.5}`)}`
      ),
      frac("3ER^{3}xy", `${par(r2)}^{2.5}`),
      frac(mul("3ER^{3}x", z), `${par(r2)}^{2.5}`),
    ];
    m.tint = mul("-Ex", `1-${frac("R^{3}", `${par(r2)}^{1.5}`)}`);
    m.scale = 3;
    m.stream = mul(
      "0.5",
      "y^{2}",
      `1+${frac("2R^{3}", `${par("x^{2}+y^{2}")}^{1.5}`)}`
    );
    m.scene.push(
      dim === 2
        ? obj("sphere", "x^{2}+y^{2}\\le R^{2}", {
            fill: true,
            fillOpacity: 1,
            color: "#7c8b94",
          })
        : surface(
            "sphere",
            [
              mul("R", cos("u"), sin("v")),
              mul("R", sin("u"), sin("v")),
              mul("R", cos("v")),
            ],
            ["0", raw`2\pi`],
            ["0", raw`\pi`],
            { color: "#7c8b94" }
          )
    );
  } else if (id === "ap-induction") {
    m.vars = [
      variable("B", 1, 0.2, 2),
      variable("w", 0.6, 0.2, 1.5),
      variable("R", 2, 1, 3),
    ];
    m.clock = true;
    m.label = "E";
    m.scale = 0.6;
    const derivative = mul("Bw", cos("wT_{scene}"));
    const factor = raw`\left\{${rho}<R^{2}:1,${frac("R^{2}", rho)}\right\}`;
    m.field = [
      mul(".5", derivative, factor, "y"),
      mul("-.5", derivative, factor, "x"),
      "0",
    ];
    m.valid = `${rho}>0`;
    m.tint = mul("-.5", derivative, factor, raw`\sqrt{${rho}}`);
    m.stream = rho;
    m.seed = dim === 3 ? "e^{-0.3z^{2}}" : "1";
    m.scene.push(
      curve(
        "fluxboundary",
        [mul("R", cos("t")), mul("R", sin("t")), ...(dim === 3 ? ["0"] : [])],
        ["0", raw`2\pi`],
        { color: "#8b7a58", lineWidth: 3 }
      )
    );
    const B = mul("B", sin("wT_{scene}"));
    if (dim === 3)
      m.scene.push(
        obj(
          "Bvector",
          raw`\operatorname{vector}${par(point(["0", "0", "0"]) + "," + point(["0", "0", B]))}`,
          { explains: true, color: "#a55222" }
        )
      );
    else {
      m.scene.push(
        obj("Bdot", point(["0", "0"]) + only(`${B}>0`), {
          explains: true,
          points: true,
          pointSize: 9,
          color: "#a55222",
        })
      );
      for (const s of [-1, 1])
        m.scene.push(
          curve(
            "Bcross" + (s > 0 ? "p" : "m"),
            [".2t", mul(String(s * 0.2), "t")],
            ["-1", "1"],
            {
              explains: true,
              color: "#a55222",
              lineWidth: 3,
              latex: point([".2t", mul(String(s * 0.2), "t")]) + only(`${B}<0`),
            }
          )
        );
    }
  }
  return m;
}
const descriptions: Record<string, [string, string, ColorMeaning]> = {
  "ap-projectile": [
    "Projectile: velocity and gravity",
    "An exact uniform-gravity flight; reset launches again. Flow is the acceleration field, not a cloud of projectile trajectories. Drag launch parameters with sliders; 3D adds lateral velocity.",
    {
      quantity: "Gravitational potential per mass gy",
      low: "below launch level",
      zero: "ground level",
      high: "higher gravitational potential",
    },
  ],
  "ap-shm": [
    "Oscillator phase portrait",
    "x is displacement, y is velocity. Flow is the state derivative (v,−kx/m), not motion in physical space. In 3D this same phase plane remains at z≈0; height is not another physical variable.",
    {
      quantity: "Oscillator energy (mv²+kx²)/2",
      low: "low energy",
      high: "high energy",
      half: "upper",
    },
  ],
  "ap-circular": [
    "Circular motion: velocity and acceleration",
    "A rigid-rotation velocity field. Tangential velocity and inward centripetal acceleration differ even at constant speed. Colour is kinetic energy per unit mass, not force.",
    {
      quantity: "Kinetic energy per mass ω²r²/2",
      low: "low energy near axis",
      high: "higher energy farther out",
      half: "upper",
    },
  ],
  "ap-nozzle": [
    "Continuity and Bernoulli",
    "Exact steady incompressible potential flow in a curved streamtube. The 3D wall is a cutaway. This is an analytic inviscid solution, not a viscous nozzle simulation or uniform pressure across each section.",
    {
      quantity: "Gauge pressure from Bernoulli",
      low: "below reference",
      zero: "zero gauge pressure",
      high: "above reference",
    },
  ],
  "ap-conductor": [
    "Conductor in a uniform field",
    "Exact exterior field of a neutral conducting sphere in uniform E; zero inside and constant surface potential. 2D is a meridional section of a sphere, not an infinite cylinder.",
    {
      quantity: "Electric potential",
      low: "negative",
      zero: "conductor potential",
      high: "positive",
    },
  ],
  "ap-induction": [
    "Changing flux: induced electric field",
    "Quasistatic infinite-solenoid model: Bz=B sin(ωt) inside radius R, zero outside. The flow is induced E; colour is its signed azimuthal component. This is not a radiating Maxwell solution.",
    {
      quantity: "Signed azimuthal electric field Eφ",
      low: "clockwise",
      zero: "no induced E",
      high: "counterclockwise",
    },
  ],
};
function preset(id: string): GalleryPreset {
  const create = (dim: 2 | 3) => {
    const m = model(id, dim),
      coords = dim === 2 ? ["x", "y"] : ["x", "y", "z"];
    const vars = [
      ...m.vars,
      ...(m.clock ? [variable("T_{scene}", 0, 0, 1000, 0.01)] : []),
      variable("p_{x}", id === "ap-conductor" ? 2.4 : 1, -5, 5, 0.05),
      variable("p_{y}", id === "ap-nozzle" ? 0.3 : 1, -5, 5, 0.05),
      ...(dim === 3
        ? [variable("p_{z}", id === "ap-shm" ? 0 : 0.3, -4, 4, 0.05)]
        : []),
      variable("s_{gain}", 1, 0, 5),
      toggle("s_{net}", 1, "Field arrow"),
      toggle("s_{names}", 0, "Vector names"),
      toggle("s_{damp}", 1, "Damped arrow lengths"),
    ];
    const probe = point(coords.map((s) => `p_{${s}}`));
    const setup = {
      at: probe,
      gain: "s_{gain}",
      names: "s_{names}",
      damp: "s_{damp}",
      reach: dim === 2 ? 5 : 2.5,
      valid: atProbe(m.valid),
      dimensions: dim,
      arrows: [
        {
          key: id.replace(/-/g, "") + "net",
          vector: point(m.field.slice(0, dim).map(atProbe)),
          toggle: "s_{net}",
          name: raw`\vec{${m.label}}`,
          color: "#244779",
          nameColor: "#244779",
        },
        ...(m.extra ?? []),
      ],
    };
    m.scene.push(
      obj("probe", probe, {
        explains: true,
        points: true,
        pointSize: dim === 2 ? 10 : 4,
        ...(dim === 3 ? { drag3d: ["p_{x}", "p_{y}", "p_{z}"] as const } : {}),
      }),
      ...(dim === 2 ? probeArrows2D(setup) : probeArrows3D(setup)).map((s) => ({
        ...s,
        explains: true,
      }))
    );
    if (dim === 2 && m.stream) {
      vars.push(
        toggle(
          "s_{lines}",
          1,
          id === "ap-shm" ? "Energy contours" : "Exact field lines"
        )
      );
      m.scene.push(
        obj(
          "lines",
          `${sin(mul(id === "ap-shm" ? ".08" : id === "ap-conductor" ? ".12" : ".5", raw`\pi`, m.stream))}=0${only(m.valid)}${only("s_{lines}=1")}${id === "ap-conductor" ? only(raw`\left|y\right|>0.025`) : ""}`,
          {
            explains: true,
            lineOpacity:
              id === "ap-conductor"
                ? raw`\left\{\left|E\right|>0:0.65,0\right\}`
                : 0.65,
            lineWidth: 1,
          }
        )
      );
    }
    const gpu = (s: string) => renameIdentifier(s, "T_{scene}", "t");
    return {
      m,
      vars,
      field: m.field.map((f) => gpu(guard(m.valid, f))),
      tint: gpu(guard(m.valid, m.tint)),
      seed: guard(m.valid, m.seed),
    };
  };
  const a = create(2),
    b = create(3),
    [name, blurb, meaning] = descriptions[id];
  return {
    id,
    name,
    blurb,
    meaning,
    category: "fields",
    onPaper: true,
    palette: "charge",
    majesticPalette: "charge-glow",
    extent: 6,
    xLatex: a.field[0],
    yLatex: a.field[1],
    seedLatex: a.seed,
    variables: a.vars,
    scene: a.m.scene,
    tint: { latex: a.tint, latex3d: b.tint, scale: a.m.scale },
    ...(a.m.clock ? { sceneTime: "T_{scene}" } : {}),
    flow: {
      particleCount: 6000,
      speed: 0.15,
      trailPersistence: 0.82,
      dropRate: 0.04,
      opacity: 0.45,
      pointSize: 1.5,
      glow: 0,
      normalizeSpeed: false,
    },
    space: {
      blurb,
      xLatex: b.field[0],
      yLatex: b.field[1],
      zLatex: b.field[2],
      seedLatex: b.seed,
      variables: b.vars,
      scene: b.m.scene,
      look: {
        particles: 12000,
        speed: 0.1,
        trail: 12,
        lifetime: 1.2,
        opacity: 0.5,
        glow: 0,
        normalizeSpeed: false,
        absorb: false,
        palette: "charge",
      },
    },
  };
}
export const AP_TEACHING: readonly GalleryPreset[] =
  Object.keys(descriptions).map(preset);
