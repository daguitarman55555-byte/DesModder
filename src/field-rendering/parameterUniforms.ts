import { glslParamName } from "./latexToGLSL";

/**
 * Which uniform each of a field's parameters goes to, worked out once per
 * linked program rather than by building every name again each frame. Safe to
 * keep because neither side changes after linking; the values, which do, are
 * looked up every time. Weakly keyed, so a deleted program's plan goes with it.
 */
interface BindingPlan {
  params: readonly string[];
  names: string[];
  locations: WebGLUniformLocation[];
}
const plans = new WeakMap<
  Record<string, WebGLUniformLocation | null>,
  BindingPlan
>();

export function uploadParameterList(
  gl: WebGL2RenderingContext,
  uniforms: Record<string, WebGLUniformLocation | null>,
  params: readonly string[] | undefined,
  values: ReadonlyMap<string, number>
) {
  if (params === undefined || params.length === 0) return;
  let plan = plans.get(uniforms);
  if (plan === undefined || plan.params !== params) {
    const names: string[] = [];
    const locations: WebGLUniformLocation[] = [];
    for (const name of params) {
      const location = uniforms[glslParamName(name)];
      if (location === null || location === undefined) continue;
      names.push(name);
      locations.push(location);
    }
    plan = { params, names, locations };
    plans.set(uniforms, plan);
  }
  const { names, locations } = plan;
  for (let i = 0; i < names.length; i++) {
    const value = values.get(names[i]);
    gl.uniform1f(
      locations[i],
      value === undefined || !Number.isFinite(value) ? 0 : value
    );
  }
}

export function uploadClock(
  gl: WebGL2RenderingContext,
  uniforms: Record<string, WebGLUniformLocation | null>,
  time: number
) {
  const location = uniforms.u_time;
  if (location !== null && location !== undefined) {
    gl.uniform1f(location, Number.isFinite(time) ? time : 0);
  }
}
