import { add, call, evaluate, multiply, number, power, id } from ".";
import { pythagorean } from "./pythagorean";
import { nodeCount, type Node } from "./tree";

const t = id("t");
const sin2 = power(call("sin", t), number(2));
const cos2 = power(call("cos", t), number(2));

const valueAt = (node: Node, v: number) => evaluate(node, { t: v });

describe("Pythagorean normal form", () => {
  test("sin²t + cos²t + 1 is 2", () => {
    const out = pythagorean(add(add(sin2, cos2), number(1)));
    expect(out).toEqual(number(2));
  });

  test("√(sin²t + cos²t + 1) is √2, inside a function", () => {
    const out = pythagorean(call("sqrt", add(add(sin2, cos2), number(1))));
    expect(valueAt(out, 0.3)).toBeCloseTo(Math.SQRT2, 12);
    expect(JSON.stringify(out)).not.toContain('"t"');
  });

  test("4sin²t + 4cos²t is 4", () => {
    const out = pythagorean(
      add(multiply(number(4), sin2), multiply(number(4), cos2))
    );
    expect(out).toEqual(number(4));
  });

  test("cosh²t − sinh²t is 1", () => {
    const out = pythagorean(
      add(
        power(call("cosh", t), number(2)),
        multiply(number(-1), power(call("sinh", t), number(2)))
      )
    );
    expect(out).toEqual(number(1));
  });

  test("sin²t alone is left as it is, not 1 − cos²t", () => {
    const input = add(sin2, t);
    const out = pythagorean(input);
    expect(nodeCount(out)).toBeLessThanOrEqual(nodeCount(input));
    expect(valueAt(out, 0.7)).toBeCloseTo(valueAt(input, 0.7), 12);
  });
});
