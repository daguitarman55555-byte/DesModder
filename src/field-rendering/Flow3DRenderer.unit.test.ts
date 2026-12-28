import type { Camera3D } from "./camera3d";
import type { Field3D } from "./field3d";
import {
  autoFlowParticles3D,
  boxRect,
  DEFAULT_FLOW_3D_OPTIONS,
  Flow3DRenderer,
  MAX_FLOW_PARTICLES_3D,
  trailSpacing,
} from "./Flow3DRenderer";
import { fakeCanvas, fakeGL } from "./glTestDouble";

const identity = [1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1];
const flat: Camera3D = {
  world: identity,
  view: identity,
  projection: identity,
  orthographic: true,
  width: 800,
  height: 600,
};
const box = { min: [-5, -5, -5], max: [5, 5, 5] } as const;
const swirl: Field3D = {
  p: "-p.y",
  q: "p.x",
  r: "0.3",
  helpers: [],
  params: [],
  usesTime: false,
};

/** Lets the renderer's real-time step see time pass between frames. */
function advance(ms: number) {
  const now = performance.now();
  jest.spyOn(performance, "now").mockReturnValue(now + ms);
}

afterEach(() => jest.restoreAllMocks());

describe("the part of the picture the box is in", () => {
  const small = { min: [-0.5, -0.5, -0.5], max: [0.5, 0.25, 0.5] } as const;

  test("is measured from the bottom left, in the picture's own pixels", () => {
    // Half the width, and three eighths of the height from a quarter up.
    expect(boxRect(flat, small, 1600, 1200)).toEqual([396, 296, 808, 458]);
  });

  test("stops at the picture's edges", () => {
    expect(boxRect(flat, box, 800, 600)).toEqual([0, 0, 800, 600]);
  });

  test("is all of it when the box reaches behind the camera", () => {
    const behind = [1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1, -1, 0, 0, 0, 0];
    expect(
      boxRect({ ...flat, projection: behind }, box, 800, 600)
    ).toBeUndefined();
  });
});

describe("the 3D flow", () => {
  test("Auto fills the box by its size on screen, within bounds", () => {
    expect(autoFlowParticles3D(570)).toBe(10_830);
    expect(autoFlowParticles3D(50)).toBe(4_000);
    expect(autoFlowParticles3D(5000)).toBe(40_000);
  });

  test("draws one trail and one head per particle, and never more than the most there is storage for", () => {
    const gl = fakeGL();
    const renderer = new Flow3DRenderer(fakeCanvas(gl));
    renderer.setField(swirl);
    renderer.resize(800, 600, 1);
    renderer.setOptions({
      ...DEFAULT_FLOW_3D_OPTIONS,
      particles: 5000,
      margin: 0,
    });
    renderer.draw(flat, box);
    expect(gl.counts.instancesDrawn).toBe(5000);
    // 5,000 heads, and the colour scale's 1,000-sample measurement.
    expect(gl.counts.pointsDrawn).toBe(5000 + 1000);
    renderer.setOptions({ ...DEFAULT_FLOW_3D_OPTIONS, particles: 9_999_999 });
    renderer.draw(flat, box);
    expect(renderer.last?.particles).toBe(MAX_FLOW_PARTICLES_3D);
  });

  test("a margin past the box holds as many more particles as its volume, while the box clips", () => {
    const gl = fakeGL();
    const renderer = new Flow3DRenderer(fakeCanvas(gl));
    renderer.setField(swirl);
    renderer.resize(800, 600, 1);
    renderer.setOptions({
      ...DEFAULT_FLOW_3D_OPTIONS,
      particles: 5000,
      margin: 0.1,
    });
    renderer.draw(flat, box);
    expect(renderer.last?.particles).toBe(Math.round(5000 * 1.2 ** 3));
    // Unclipped, particles past the box would be seen: no margin.
    renderer.setOptions({
      ...DEFAULT_FLOW_3D_OPTIONS,
      particles: 5000,
      margin: 0.1,
      clip: false,
    });
    renderer.draw(flat, box);
    expect(renderer.last?.particles).toBe(5000);
  });

  test("steps by real time: a second draw in the same instant does not step again", () => {
    // The same instant, held: a loaded machine can take longer than the
    // 4 ms the step waits for between two draws.
    jest.spyOn(performance, "now").mockReturnValue(1000);
    const renderer = new Flow3DRenderer(fakeCanvas(fakeGL()));
    renderer.setField(swirl);
    renderer.resize(800, 600, 1);
    renderer.setOptions({ ...DEFAULT_FLOW_3D_OPTIONS, particles: 100 });
    renderer.draw(flat, box);
    const first = renderer.last!.steps;
    // Desmos's redraw and the animation loop landing together.
    renderer.draw(flat, box);
    expect(renderer.last!.steps).toBe(first);
    advance(16);
    renderer.draw(flat, box);
    expect(renderer.last!.steps).toBe(first + 1);
  });

  test("a flow is always animating, so the overlay keeps drawing it", () => {
    expect(new Flow3DRenderer(fakeCanvas(fakeGL())).animating).toBe(true);
  });

  test("a longer trail is a new ring, a slider drag of the count is not", () => {
    const gl = fakeGL();
    const renderer = new Flow3DRenderer(fakeCanvas(gl));
    renderer.setField(swirl);
    renderer.resize(800, 600, 1);
    renderer.setOptions({
      ...DEFAULT_FLOW_3D_OPTIONS,
      particles: 1000,
      margin: 0,
    });
    renderer.draw(flat, box);
    const textures = gl.counts.createTexture;
    // 1000 and 1010 share a power-of-two state texture.
    renderer.setOptions({
      ...DEFAULT_FLOW_3D_OPTIONS,
      particles: 1010,
      margin: 0,
    });
    renderer.draw(flat, box);
    expect(gl.counts.createTexture).toBe(textures);
    renderer.setOptions({
      ...DEFAULT_FLOW_3D_OPTIONS,
      particles: 1010,
      margin: 0,
      trail: 40,
    });
    renderer.draw(flat, box);
    expect(gl.counts.createTexture).toBeGreaterThan(textures);
  });
});

describe("a million particles", () => {
  /** Every texture's bytes, from the storage calls the renderer makes. */
  function bytesOf(particles: number) {
    let bytes = 0;
    const gl = fakeGL();
    const size = (format: number) => (format === gl.RGBA32F ? 16 : 8);
    const spied = new Proxy(gl, {
      get(target, name) {
        if (name === "texStorage2D")
          return (_t: number, _l: number, f: number, w: number, h: number) =>
            (bytes += size(f) * w * h);
        if (name === "texStorage3D")
          return (...a: number[]) => (bytes += size(a[2]) * a[3] * a[4] * a[5]);
        return target[name as string];
      },
    });
    const renderer = new Flow3DRenderer(fakeCanvas(spied));
    renderer.setField(swirl);
    renderer.setOptions({ ...DEFAULT_FLOW_3D_OPTIONS, particles, margin: 0 });
    renderer.draw(flat, box);
    return bytes;
  }

  test("keeps every fourth step of a trail, so two million fit in 400 MB", () => {
    expect(trailSpacing(200_000)).toBe(1);
    expect(trailSpacing(1_000_000)).toBe(4);
    expect(bytesOf(1_000_000)).toBeLessThan(200e6);
    expect(bytesOf(MAX_FLOW_PARTICLES_3D)).toBeLessThan(400e6);
  });

  test("moves only the rows with particles in them", () => {
    const gl = fakeGL();
    const renderer = new Flow3DRenderer(fakeCanvas(gl));
    renderer.setField(swirl);
    renderer.setOptions({
      ...DEFAULT_FLOW_3D_OPTIONS,
      particles: 600_000,
      margin: 0,
    });
    renderer.draw(flat, box);
    // 1024 across, so 586 rows of the 1024 allocated.
    expect(gl.counts.viewports).toContainEqual([0, 0, 1024, 586]);
  });
});

describe("a dense flow", () => {
  test("turning, draws no more trails for two million than for half that", () => {
    const drawn = (particles: number) => {
      let trails = 0;
      const gl = fakeGL();
      const spied = new Proxy(gl, {
        get: (target, name) =>
          name === "drawArraysInstanced"
            ? (_m: number, _f: number, _v: number, n: number) => (trails += n)
            : target[name as string],
      });
      const renderer = new Flow3DRenderer(fakeCanvas(spied));
      renderer.setField(swirl);
      renderer.setOptions({
        ...DEFAULT_FLOW_3D_OPTIONS,
        particles,
        margin: 0,
        incremental: false,
      });
      renderer.draw(flat, box);
      return trails;
    };
    expect(drawn(1000)).toBe(1000);
    expect(drawn(2_000_000)).toBe(drawn(1_000_000));
    expect(drawn(2_000_000)).toBeLessThan(400_000);
  });

  test("still, adds every strand and half the haze each step, in turn", () => {
    const lines: number[] = [];
    const gl = fakeGL();
    const spied = new Proxy(gl, {
      get: (target, name) =>
        name === "drawArrays"
          ? (mode: number, _first: number, n: number) =>
              mode === gl.LINES && lines.push(n / 2)
          : target[name as string],
    });
    const renderer = new Flow3DRenderer(fakeCanvas(spied));
    renderer.setField(swirl);
    renderer.setOptions({
      ...DEFAULT_FLOW_3D_OPTIONS,
      particles: 1_000_000,
      margin: 0,
    });
    let now = 1000;
    jest.spyOn(performance, "now").mockImplementation(() => now);
    for (let i = 0; i < 3; i++) {
      now += 16;
      renderer.draw(flat, box);
    }
    const sum = lines.reduce((a, b) => a + b, 0);
    const strands = Math.min(...lines);
    // Two steps: the strands twice, and each half of the haze once.
    expect(sum).toBe(1_000_000 + strands);
  });
});

describe("turning the view", () => {
  test("draws a quarter of each trail's points, then all once it settles", () => {
    const strips: number[] = [];
    const gl = fakeGL();
    const spied = new Proxy(gl, {
      get: (target, name) =>
        name === "drawArraysInstanced"
          ? (_mode: number, _first: number, vertices: number) =>
              strips.push(vertices)
          : target[name as string],
    });
    const renderer = new Flow3DRenderer(fakeCanvas(spied));
    renderer.setField(swirl);
    renderer.setOptions({ ...DEFAULT_FLOW_3D_OPTIONS, particles: 1000 });
    let now = 1000;
    jest.spyOn(performance, "now").mockImplementation(() => now);
    const draw = (camera: Camera3D) => {
      now += 16;
      renderer.draw(camera, box);
    };
    draw(flat);
    expect(strips).toEqual([25]);
    const turned = { ...flat, view: [...identity] };
    turned.view[12] = 0.1;
    draw(turned);
    expect(strips).toEqual([25, 7]);
    for (let i = 0; i < 20; i++) draw(turned);
    // Once, and not again: a still view only adds to its picture.
    expect(strips).toEqual([25, 7, 25]);
  });
});

describe("the black hole's lens", () => {
  test("draws two passes: every main image, then the second images of what is behind; the shadow in the depth buffer hides the rest", () => {
    const gl = fakeGL();
    const renderer = new Flow3DRenderer(fakeCanvas(gl));
    renderer.setField(swirl);
    renderer.resize(800, 600, 1);
    renderer.setOptions({
      ...DEFAULT_FLOW_3D_OPTIONS,
      particles: 1000,
      margin: 0,
      lens: true,
      horizon: 0.5,
    });
    const before = gl.counts.instancesDrawn;
    // A camera looking at the hole from in front, so it is not behind us.
    const facing: Camera3D = {
      ...flat,
      view: [1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1, 0, 0, 0, -20, 1],
    };
    renderer.draw(facing, box);
    expect(gl.counts.instancesDrawn - before).toBe(2 * 1000);
  });

  test("with no lens, one pass", () => {
    const gl = fakeGL();
    const renderer = new Flow3DRenderer(fakeCanvas(gl));
    renderer.setField(swirl);
    renderer.resize(800, 600, 1);
    renderer.setOptions({
      ...DEFAULT_FLOW_3D_OPTIONS,
      particles: 1000,
      margin: 0,
    });
    renderer.draw(flat, box);
    expect(gl.counts.instancesDrawn).toBe(1000);
  });
});

describe("trails kept as a picture while the view is still", () => {
  test("a still view adds only the newest segments; a moved one redraws them whole", () => {
    const gl = fakeGL();
    const renderer = new Flow3DRenderer(fakeCanvas(gl));
    renderer.setField(swirl);
    renderer.resize(800, 600, 1);
    renderer.setOptions({
      ...DEFAULT_FLOW_3D_OPTIONS,
      particles: 1000,
      margin: 0,
    });
    renderer.draw(flat, box);
    expect(renderer.lastRedrewTrails).toBe(true);
    advance(16);
    renderer.draw(flat, box);
    expect(renderer.lastRedrewTrails).toBe(false);
    // The camera turned: the kept picture was of another view.
    const turned: Camera3D = {
      ...flat,
      view: [0, 0, 1, 0, 0, 1, 0, 0, -1, 0, 0, 0, 0, 0, 0, 1],
    };
    advance(32);
    renderer.draw(turned, box);
    expect(renderer.lastRedrewTrails).toBe(true);
  });

  test("asked to, it redraws them whole every frame", () => {
    const renderer = new Flow3DRenderer(fakeCanvas(fakeGL()));
    renderer.setField(swirl);
    renderer.resize(800, 600, 1);
    renderer.setOptions({
      ...DEFAULT_FLOW_3D_OPTIONS,
      particles: 1000,
      margin: 0,
      incremental: false,
    });
    renderer.draw(flat, box);
    advance(16);
    renderer.draw(flat, box);
    expect(renderer.lastRedrewTrails).toBe(true);
  });
});
