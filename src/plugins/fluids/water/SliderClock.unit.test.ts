import { SliderClock } from "./SliderClock";

test("sliders go at the water's speed, and never leap when it changes", () => {
  const seen: number[] = [];
  class Controller {
    _tickSliders(time: number) {
      seen.push(time);
    }
  }
  const controller = new Controller();
  let speed = 1;
  const clock = new SliderClock(controller, () => speed);
  clock.attach();
  controller._tickSliders(100);
  controller._tickSliders(116);
  speed = 0.25;
  controller._tickSliders(132);
  controller._tickSliders(148);
  speed = 1;
  controller._tickSliders(164);
  expect(seen).toEqual([100, 116, 120, 124, 140]);
  clock.detach();
  controller._tickSliders(180);
  expect(seen.at(-1)).toBe(180);
});
