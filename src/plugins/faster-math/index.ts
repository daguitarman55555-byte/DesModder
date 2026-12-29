import { PluginController } from "../PluginController";
import { hookIntoFunction } from "#utils/listenerHelpers.ts";

/** How long nothing has to change before dense curves are drawn in full. */
const AT_REST = 300;

/**
 * Finds long sums and products by exact shortcuts, and draws lists and
 * implicit equations with less work. All of it happens inside Desmos's
 * worker: see faster-math.replacements, docs/FASTER_MATH.md, and
 * src/preload/script.ts, which leaves it out when the plugin is off.
 *
 * What is here is only the last step for dense implicit curves. While a
 * slider moves they get fewer squares (implicitCurves.ts); once nothing has
 * changed for a moment, this asks the worker for those curves again.
 */
export default class FasterMath extends PluginController {
  static id = "faster-math" as const;
  static enabledByDefault = true;

  /** Rows whose curves were cut short in the last answer. */
  private readonly unfinished = new Set<string>();
  /** Whether the next answer is the one asked for here. */
  private asked = false;
  private timer: ReturnType<typeof setTimeout> | undefined;
  private unhook: (() => void) | undefined;

  afterEnable() {
    this.unhook = hookIntoFunction(
      this.cc.evaluator,
      "reportEvaluatorResults",
      "faster-math-in-full",
      0,
      (_, { graphData }) => {
        const { addedGraphs = {}, removedGraphs = {} } = graphData ?? {};
        for (const id in removedGraphs) this.unfinished.delete(id);
        for (const id in addedGraphs)
          if (!this.asked && addedGraphs[id].some((g) => g.resolved === false))
            this.unfinished.add(id);
          else this.unfinished.delete(id);
        this.asked = false;
        this.wait();
      }
    );
  }

  afterDisable() {
    this.unhook?.();
    clearTimeout(this.timer);
    this.unfinished.clear();
  }

  private wait() {
    clearTimeout(this.timer);
    if (this.unfinished.size > 0)
      this.timer = setTimeout(() => this.askInFull(), AT_REST);
  }

  private askInFull() {
    const { evaluator } = this.cc;
    if (evaluator.hasJobInWorker() || evaluator.changeSets.hasPendingChanges())
      return; // Its answer starts the wait again.
    const ids = [...this.unfinished];
    this.unfinished.clear();
    this.asked = true;
    let first = true;
    evaluator.changeSets.applyToChangeSets((changeSet) => {
      // The other set is what a new worker would get, and is not a request.
      if (first) changeSet.dsmInFull = ids;
      first = false;
    });
  }
}
