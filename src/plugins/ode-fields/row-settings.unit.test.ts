import type { Settings } from "./config";
import { changeExprInMetadata, getBlankMetadata } from "#metadata/manage.ts";
import {
  colourRange,
  resolve,
  validRowSettings,
  withChange,
} from "./row-settings";

const global: Settings = {
  spacing: 32,
  length: 16,
  opacity: 0.6,
  lineWidth: 1.5,
  tolerance: 7,
  slopeLimit: 32,
  throughVertical: true,
  marks: "slope",
  speedLength: false,
  speedColor: false,
  curveWidth: 2.5,
  show: "both",
  heatOpacity: 0.85,
  scale: "auto",
  symmetric: false,
  start: "dashed",
  solver: "auto",
};

describe("a row's own settings", () => {
  test("anything a shared note could hold is checked", () => {
    expect(
      validRowSettings({
        spacing: 9999,
        tolerance: -3,
        show: "everything",
        marks: "arrows",
        speedColor: "yes",
        xFrom: Infinity,
        lo: 2,
        hi: 1,
        curveWidth: 3,
        stray: 1,
      })
    ).toEqual({ spacing: 80, tolerance: 4, marks: "arrows", curveWidth: 3 });
    expect(validRowSettings("nonsense")).toEqual({});
    expect(validRowSettings(undefined)).toEqual({});
  });

  test("one end of a range alone is kept; two in the wrong order are not", () => {
    expect(validRowSettings({ xFrom: -1 })).toEqual({ xFrom: -1 });
    expect(validRowSettings({ xFrom: 3, xTo: -3 })).toEqual({});
    expect(validRowSettings({ xFrom: -3, xTo: 3 })).toEqual({
      xFrom: -3,
      xTo: 3,
    });
  });

  test("only what differs from the defaults is stored", () => {
    let over = withChange(global, {}, { spacing: 20, show: "curves" });
    expect(over).toEqual({ spacing: 20, show: "curves" });
    // Back to the default value, or undefined, removes it.
    over = withChange(global, over, { spacing: 32, show: undefined });
    expect(over).toEqual({});
    // The row follows the defaults where it has nothing of its own.
    expect(resolve({ ...global, spacing: 40 }, { lineWidth: 3 })).toMatchObject(
      { spacing: 40, lineWidth: 3, show: "both", curveWidth: 2.5 }
    );
  });

  test("the row's choices and ranges are the plugin settings'", () => {
    // Every setting a row can have is a plugin setting too, except where
    // its own curves run, its pinned colours and its view.
    expect(validRowSettings({ show: "field", start: "hidden" })).toEqual({
      show: "field",
      start: "hidden",
    });
    expect(validRowSettings({ curveWidth: 99, heatOpacity: 0 })).toEqual({
      curveWidth: 8,
      heatOpacity: 0.2,
    });
  });

  test("pinned and symmetric colour ranges are separate choices", () => {
    const auto = { scale: "auto" as const, symmetric: false };
    expect(colourRange(auto, -1, 3)).toEqual([-1, 3]);
    expect(colourRange({ ...auto, symmetric: true }, -1, 3)).toEqual([-3, 3]);
    const pinned = { scale: "pinned" as const, lo: 0, hi: 2 };
    expect(colourRange({ ...pinned, symmetric: false }, -5, 5)).toEqual([0, 2]);
    expect(colourRange({ ...pinned, symmetric: true }, -5, 5)).toEqual([-2, 2]);
    // Pinned with one end missing falls back to what is on screen.
    expect(
      colourRange({ scale: "pinned", lo: 0, symmetric: false }, -5, 5)
    ).toEqual([-5, 5]);
    // A flat picture still has a range.
    expect(colourRange(auto, 2, 2)).toEqual([2, 3]);
  });

  test("saved in dsm-metadata beside the other plugins' keys, and removed whole", () => {
    const metadata = getBlankMetadata();
    changeExprInMetadata(metadata, "3", { pinned: true });
    changeExprInMetadata(metadata, "3", { odeFields: { spacing: 20 } });
    expect(metadata.expressions["3"]).toEqual({
      pinned: true,
      odeFields: { spacing: 20 },
    });
    // Through JSON, as the note stores it.
    const back = JSON.parse(JSON.stringify(metadata));
    expect(validRowSettings(back.expressions["3"].odeFields)).toEqual({
      spacing: 20,
    });
    changeExprInMetadata(metadata, "3", { odeFields: undefined });
    expect(metadata.expressions["3"]).toEqual({ pinned: true });
  });
});
