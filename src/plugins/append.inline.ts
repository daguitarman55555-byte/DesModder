import { compileGLesmos } from "#plugins/GLesmos/exportAsGLesmos.ts";
import { faster } from "#plugins/faster-math/hook.ts";

(self as any).dsm_compileGLesmos = compileGLesmos as any;
(self as any).dsm_faster = faster;

export default "";
