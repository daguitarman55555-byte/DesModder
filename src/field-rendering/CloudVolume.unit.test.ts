import { multiplyMat4 } from "./camera3d";
import { invertMat4 } from "./CloudVolume";

test("a matrix times its inverse is the identity, a zero on the diagonal or not", () => {
  // A perspective projection, whose last diagonal entry is zero.
  const m = [1.2, 0, 0, 0, 0.3, 2, 0, 0, 0, 0.1, -1.02, -1, 4, 0, -0.2, 0];
  multiplyMat4(m, invertMat4(m)).forEach((v, i) =>
    expect(v).toBeCloseTo(i % 5 === 0 ? 1 : 0, 10)
  );
});
