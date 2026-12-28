/**
 * A vector field on Desmos 3D, compiled: three GLSL expressions over `vec3 p`,
 * and what they read from the graph.
 *
 * The 3D sibling of `FlowField`, kept separate rather than widened, because
 * every 2D renderer, the generator and the simulation read `FlowField` as a
 * two-component field over `vec2 p`, and a third component threaded through
 * them would be a third component they all have to ignore.
 */
import { uploadParameterList, uploadClock } from "./parameterUniforms";
import {
  glslParamName,
  GLSL_PRELUDE,
  type CompiledHelper,
} from "./latexToGLSL";

export interface Field3D {
  p: string;
  q: string;
  r: string;
  helpers: readonly CompiledHelper[];
  /** Names the field reads from the graph; each is a uniform. */
  params: readonly string[];
  usesTime: boolean;
  /**
   * Where the flow's particles are born, as GLSL over `vec3 p`: a chance from
   * 0 to 1 at each point. Absent, they are born evenly through the box. It is
   * the matter the field carries — a disk, the arms of a galaxy, a curtain —
   * which a velocity field alone does not say, and which is most of what
   * makes a simulation's picture look like the thing simulated.
   */
  seed?: string;
  /** What the `scalar` colour mode colours by, as GLSL over `vec3 p`. */
  tint?: string;
}

/** Whether two compiled fields would build the same shader. */
export function sameField3D(a: Field3D | undefined, b: Field3D | undefined) {
  if (a === b) return true;
  if (a === undefined || b === undefined) return false;
  if (
    a.p !== b.p ||
    a.q !== b.q ||
    a.r !== b.r ||
    a.seed !== b.seed ||
    a.tint !== b.tint ||
    a.usesTime !== b.usesTime ||
    a.params.length !== b.params.length ||
    a.helpers.length !== b.helpers.length
  )
    return false;
  if (a.params !== b.params) {
    for (let i = 0; i < a.params.length; i++) {
      if (a.params[i] !== b.params[i]) return false;
    }
  }
  if (a.helpers !== b.helpers) {
    for (let i = 0; i < a.helpers.length; i++) {
      if (a.helpers[i].glsl !== b.helpers[i].glsl) return false;
    }
  }
  return true;
}

/**
 * `vtField(vec3 p)` and everything it needs, for any shader that evaluates the
 * field.
 *
 * Non-finite components collapse to zero, as in 2D (briefing §4.3), and a zero
 * vector draws nothing, so a pole draws no arrow at the pole itself.
 */
export function field3dFunctions(field: Field3D) {
  const uniforms = [
    ...field.params.map((name) => `uniform float ${glslParamName(name)};`),
    ...(field.usesTime ? ["uniform float u_time;"] : []),
  ].join("\n");
  return `
${GLSL_PRELUDE}
${uniforms}
${field.helpers.map((helper) => helper.glsl).join("\n")}
vec3 vtField(vec3 p) {
  vec3 v = vec3(${field.p}, ${field.q}, ${field.r});
  return any(isnan(v)) || any(isinf(v)) ? vec3(0.0) : v;
}
float vtSeed(vec3 p) {
  float s = ${field.seed ?? "1.0"};
  return isnan(s) || isinf(s) ? 0.0 : clamp(s, 0.0, 1.0);
}
float vtTint(vec3 p) {
  float s = ${field.tint ?? "0.0"};
  return isnan(s) ? 0.0 : s;
}
`;
}

/**
 * Uploads the values behind the names the field reads, and the clock.
 *
 * A name with no value yet uploads zero rather than being skipped, for the
 * reason `uploadFieldParameters` gives: a skipped uniform keeps last frame's
 * number, which looks like a real one.
 */
export function uploadField3DParameters(
  gl: WebGL2RenderingContext,
  uniforms: Record<string, WebGLUniformLocation | null>,
  field: Pick<Field3D, "params" | "usesTime">,
  values: ReadonlyMap<string, number>,
  time: number
) {
  uploadParameterList(gl, uniforms, field.params, values);
  if (field.usesTime) uploadClock(gl, uniforms, time);
}
