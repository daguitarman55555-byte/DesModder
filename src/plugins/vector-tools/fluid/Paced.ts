/**
 * Work that nobody needs every frame, held to a share of the time.
 *
 * What it costs is not ours to know beforehand: asking Desmos to redraw its
 * panel or take a new value is a few milliseconds in a small graph on a fast
 * machine, and a tenth of a second in a large one on an old laptop. At a fixed
 * four times a second the second machine spent most of its time on that. So
 * each run is timed, and the next waits until the last is no more than
 * `share` of the time since.
 */
export class Paced {
  private next = -Infinity;

  constructor(
    private readonly intervalMs: number,
    private readonly share = 0.1,
    private readonly clock: () => number = () => performance.now()
  ) {}

  /** Runs `work` if it is due, and says whether it did. */
  run(work: () => void) {
    const start = this.clock();
    if (start < this.next) return false;
    work();
    const cost = this.clock() - start;
    this.next = start + Math.max(this.intervalMs, cost / this.share);
    return true;
  }
}
