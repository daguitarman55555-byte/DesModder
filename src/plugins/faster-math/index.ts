import { PluginController } from "../PluginController";

/**
 * Finds long sums and products by exact shortcuts. All of it happens where
 * Desmos compiles a function: see faster-math.replacements, optimizeLoops.ts,
 * and src/preload/script.ts, which leaves it out when the plugin is off.
 */
export default class FasterMath extends PluginController {
  static id = "faster-math" as const;
  static enabledByDefault = true;
}
