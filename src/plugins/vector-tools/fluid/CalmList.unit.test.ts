import { CalmList } from "./CalmList";

function setup() {
  const drawn: string[] = [];
  const slider = {
    thumbEl: {},
    isDragging: true,
    update: () => {
      drawn.push("thumb");
    },
  };
  class Page {
    _childViews: unknown[] = [{ _element: { _childViews: [slider] } }];
    update() {
      drawn.push("page");
    }
  }
  const view = new Page();
  let dragging: "point" | "slider" | undefined;
  const calm = new CalmList({ view: () => view, dragging: () => dragging });
  calm.attach();
  return {
    drawn,
    view,
    slider,
    calm,
    drag: (what: typeof dragging) => (dragging = what),
  };
}

beforeEach(() => jest.useFakeTimers());
afterEach(() => jest.useRealTimers());

it("passes every redraw through when nothing is dragged", () => {
  const { drawn, view } = setup();
  for (let i = 0; i < 5; i++) view.update();
  expect(drawn).toHaveLength(5);
});

it("redraws the list a few times a second in a drag, and once after it", () => {
  const { drawn, view, drag } = setup();
  drag("point");
  for (let i = 0; i < 20; i++) view.update();
  expect(drawn).toEqual(["page"]);
  drag(undefined);
  jest.advanceTimersByTime(130);
  expect(drawn).toEqual(["page", "page"]);
  jest.advanceTimersByTime(1000);
  expect(drawn).toHaveLength(2);
});

it("moves a dragged slider's thumb every time", () => {
  const { drawn, view, drag } = setup();
  drag("slider");
  for (let i = 0; i < 4; i++) view.update();
  expect(drawn).toEqual(["page", "thumb", "thumb", "thumb"]);
});

it("redraws in full when it cannot find the thumb", () => {
  const { drawn, view, slider, drag } = setup();
  slider.isDragging = false;
  drag("slider");
  for (let i = 0; i < 4; i++) view.update();
  expect(drawn).toEqual(["page", "page", "page", "page"]);
});

it("gives the view back, with the redraw it owed", () => {
  const { drawn, view, calm, drag } = setup();
  drag("point");
  view.update();
  view.update();
  calm.detach();
  expect(drawn).toEqual(["page", "page"]);
  expect(Object.keys(view)).not.toContain("update");
});
