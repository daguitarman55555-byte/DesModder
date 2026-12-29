/**
 * A shader program that is being compiled, asked for rather than waited for.
 *
 * Reading a program's link status makes the page wait until the graphics
 * driver has finished it. For a field of 37 vortices that was 28 to 55
 * seconds with the whole page standing still (2026-12-28). The browser
 * compiles on threads of its own and says when it is done, so the picture
 * goes on with the old field until then.
 */
export interface ProgramLink {
  /** Whether taking it now would keep nobody waiting. */
  readonly done: boolean;
  /** The program. Throws what `fail` makes of the driver's reason. */
  take: () => WebGLProgram;
  /** Lets go of one that is no longer wanted. */
  cancel: () => void;
}

export function startLink(
  gl: WebGL2RenderingContext,
  vertexSource: string,
  fragmentSource: string,
  fail: (log: string) => Error,
  beforeLink?: (program: WebGLProgram) => void
): ProgramLink {
  const parallel = gl.getExtension("KHR_parallel_shader_compile");
  const program = gl.createProgram();
  const shaders = [
    [gl.VERTEX_SHADER, vertexSource] as const,
    [gl.FRAGMENT_SHADER, fragmentSource] as const,
  ].map(([type, source]) => {
    const shader = gl.createShader(type);
    if (shader === null || program === null)
      throw fail("The browser made no shader.");
    gl.shaderSource(shader, source);
    gl.compileShader(shader);
    gl.attachShader(program, shader);
    return shader;
  });
  beforeLink?.(program);
  gl.linkProgram(program);
  const dropShaders = () => {
    for (const shader of shaders) gl.deleteShader(shader);
  };
  return {
    get done() {
      return (
        parallel === null ||
        gl.getProgramParameter(program, parallel.COMPLETION_STATUS_KHR) === true
      );
    },
    take() {
      if (gl.getProgramParameter(program, gl.LINK_STATUS) === true) {
        dropShaders();
        return program;
      }
      // The shaders' own status is read only now, because reading it waits too.
      const log = [
        ...shaders
          .filter((s) => gl.getShaderParameter(s, gl.COMPILE_STATUS) !== true)
          .map((s) => gl.getShaderInfoLog(s) ?? ""),
        gl.getProgramInfoLog(program) ?? "",
      ].join(" ");
      dropShaders();
      gl.deleteProgram(program);
      throw fail(log.trim());
    },
    cancel() {
      dropShaders();
      gl.deleteProgram(program);
    },
  };
}
