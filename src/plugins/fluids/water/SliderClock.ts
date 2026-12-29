/**
 * Playing sliders, and Desmos's ticker, by the water's time instead of the
 * wall's. Where the water runs in slow motion a shape on a slider went on at
 * full speed, and hit the water as many times too fast.
 */
type Tick = (time: number) => void;

/** Desmos's controller hands each of these the time of a frame. */
export interface Ticking {
  _tickSliders?: Tick;
  tickTicker?: Tick;
}
const TICKS = ["_tickSliders", "tickTicker"] as const;

export class SliderClock {
  private behind = 0;
  private last?: number;
  private attached = false;

  constructor(
    private readonly controller: Ticking,
    /** How fast sliders go now: 1 is as Desmos has them. */
    private readonly speed: () => number
  ) {}

  /** Once there it stays: taken off, every slider would leap ahead. */
  attach() {
    if (this.attached) return;
    this.attached = true;
    for (const name of TICKS) {
      const plain = this.controller[name];
      if (typeof plain !== "function") continue;
      this.controller[name] = (time) =>
        plain.call(this.controller, this.at(time));
    }
  }

  detach() {
    // The controller's own are on its prototype.
    if (this.attached)
      for (const name of TICKS) Reflect.deleteProperty(this.controller, name);
    this.attached = false;
    this.last = undefined;
    this.behind = 0;
  }

  private at(time: number) {
    if (this.last !== undefined && time > this.last)
      this.behind += (time - this.last) * (1 - this.speed());
    this.last = time;
    return time - this.behind;
  }
}
