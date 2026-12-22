import { FIELD_GALLERY } from "./index";
import { NATIVE_ON } from "./native-charge-lines";

const { scene } = FIELD_GALLERY.find((p) => p.id === "charges")!;
const row = (key: string) => scene!.find((item) => item.key === key)!;

test("the graph says to trace its own lines, and both kinds ask it", () => {
  expect(row(NATIVE_ON.key).latex).toBe(NATIVE_ON.latex);
  // The plugin's are drawn on what it hands over instead, never beside them.
  expect(row("lines").latex).toContain(NATIVE_ON.off);
  // Both under the one switch, or the window lists the lines twice.
  expect(row("lines1").latex).toContain("s_{lines}=1");
  expect(row("nativecount").latex).toContain(`${NATIVE_ON.name}s_{lines}=1`);
});

test("its lists fit Desmos's 10,000 points, however few the lines", () => {
  const steps = row("nativesteps").latex;
  const most = Number(/\\min\\left\((\d+)/.exec(steps)![1]);
  const points = Number(/\\frac\{(\d+)\}/.exec(steps)![1]);
  const lines = Number(/\\min\\left\((\d+)/.exec(row("nativeeach").latex)![1]);
  for (let n = 1; n <= lines; n++) {
    const each = Math.min(most, Math.floor(points / n) - 2);
    // A point a step, the start, and the gap after.
    expect((each + 2) * n).toBeLessThan(10_000);
    expect(each).toBeGreaterThan(100);
  }
});
