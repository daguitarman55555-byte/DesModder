import { compileGLesmos } from "#plugins/GLesmos/exportAsGLesmos.ts";
import { fasterLoops } from "#plugins/faster-math/hook.ts";

(self as any).dsm_compileGLesmos = compileGLesmos as any;
(self as any).dsm_fasterLoops = fasterLoops;

export default "";
