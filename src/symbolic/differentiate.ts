/**
 * Symbolic differentiation over Desmos's own syntax tree.
 *
 * The plain one: a tree in, a tree out, no explanation. Physics Lab has a
 * second differentiator that produces a derivation a student can read, and the
 * two are not redundant -- one is a rewrite and the other is a lesson. This is
 * the rewrite, and it is here rather than in a plugin because two things
 * outside its original home need it. Vector Tools shows a partial derivative in
 * its panel, and the integrator needs derivatives to do a substitution at all:
 * recognising that an integrand is `g(u)*u'` means knowing what `u'` is.
 *
 * It needs no computer algebra system. Desmos's parser already produces a full
 * syntax tree through `text-mode-core`'s Aug layer, differentiation of that
 * tree is mechanical, and the same layer emits LaTeX back out. The result is
 * exact for everything it accepts, and it refuses everything else rather than
 * guessing -- an almost-right derivative is worse than none.
 *
 * Every identifier other than the one being differentiated by is held constant,
 * which is exactly what makes this a *partial* derivative: differentiating
 * `2xy` by `x` treats `y` as a constant and gives `2y`.
 */
import { Aug } from "../../text-mode-core";
import { fold as simplify } from "./fold";
import { familyDerivative } from "./familyDerivatives";
import {
  add,
  binop,
  call,
  dependsOn,
  divide,
  functionCall,
  id,
  multiply,
  negative,
  number,
  power,
  subtract,
  type Node,
} from "./tree";

/** Thrown for anything this cannot differentiate exactly. */
export class SymbolicError extends Error {}

/**
 * Derivatives of the named functions, as a factor to multiply the chain-rule
 * term by. Everything here is spelled with functions Desmos itself has, so the
 * emitted derivative is ordinary vanilla LaTeX.
 */
const FUNCTION_DERIVATIVES: Record<string, (arg: Node) => Node> = {
  sin: (u) => call("cos", u),
  cos: (u) => negative(call("sin", u)),
  // `sec^2` rather than `1/cos^2`, which is the same function and is what
  // every table prints. It also matters mechanically: the integrator finds a
  // substitution by dividing the integrand by `du`, and `tan^2 sec^2` divided
  // by `sec^2` cancels while the same thing divided by `1/cos^2` does not --
  // nothing here knows that `sec` and `cos` are reciprocals.
  tan: (u) => power(call("sec", u), number(2)),
  cot: (u) => negative(power(call("csc", u), number(2))),
  sec: (u) => multiply(call("sec", u), call("tan", u)),
  csc: (u) => negative(multiply(call("csc", u), call("cot", u))),
  exp: (u) => call("exp", u),
  ln: (u) => divide(number(1), u),
  log: (u) => divide(number(1), multiply(u, call("ln", number(10)))),
  sqrt: (u) => divide(number(1), multiply(number(2), call("sqrt", u))),
  arcsin: (u) =>
    divide(number(1), call("sqrt", subtract(number(1), square(u)))),
  arccos: (u) =>
    negative(divide(number(1), call("sqrt", subtract(number(1), square(u))))),
  arctan: (u) => divide(number(1), add(number(1), square(u))),
  sinh: (u) => call("cosh", u),
  cosh: (u) => call("sinh", u),
  tanh: (u) => divide(number(1), power(call("cosh", u), number(2))),
  sech: (u) => negative(multiply(call("sech", u), call("tanh", u))),
  csch: (u) => negative(multiply(call("csch", u), call("coth", u))),
  coth: (u) => negative(power(call("csch", u), number(2))),
  arcsinh: (u) => divide(number(1), call("sqrt", add(number(1), square(u)))),
  arccosh: (u) =>
    divide(number(1), call("sqrt", subtract(square(u), number(1)))),
  arctanh: (u) => divide(number(1), subtract(number(1), square(u))),
  abs: (u) => divide(u, call("abs", u)),
  // The special functions' derivatives are elementary: each is defined as
  // the integral of the expression here (special.ts).
  erf: (u) => multiply(twoOverRootPi(), call("exp", negative(square(u)))),
  erfi: (u) => multiply(twoOverRootPi(), call("exp", square(u))),
  erfc: (u) =>
    negative(multiply(twoOverRootPi(), call("exp", negative(square(u))))),
  Si: (u) => divide(call("sin", u), u),
  Ci: (u) => divide(call("cos", u), u),
  Shi: (u) => divide(call("sinh", u), u),
  Chi: (u) => divide(call("cosh", u), u),
  Ei: (u) => divide(call("exp", u), u),
  li: (u) => divide(number(1), call("ln", u)),
  Li_2: (u) => negative(divide(call("ln", subtract(number(1), u)), u)),
  Li_3: (u) => divide(call("Li_2", u), u),
  Li_4: (u) => divide(call("Li_3", u), u),
  Ti_2: (u) => divide(call("arctan", u), u),
  // From z = We^{W}: dz = (1 + W)e^{W} dW, and e^{W} = z/W.
  W_0: (u) =>
    divide(call("W_0", u), multiply(u, add(number(1), call("W_0", u)))),
  // Airy: Ai″ = z·Ai, so Ai′ is a function of its own and its derivative
  // is z·Ai again.
  Ai: (u) => call("Aip", u),
  Bi: (u) => call("Bip", u),
  Aip: (u) => multiply(u, call("Ai", u)),
  Bip: (u) => multiply(u, call("Bi", u)),
  FresnelS: (u) => call("sin", halfPiSquare(u)),
  FresnelC: (u) => call("cos", halfPiSquare(u)),
};

/** 2/√π, the front of erf′. */
function twoOverRootPi(): Node {
  return divide(number(2), call("sqrt", id("pi")));
}

/** πu²/2, the Fresnel integrals' phase. */
function halfPiSquare(u: Node): Node {
  return divide(multiply(id("pi"), square(u)), number(2));
}

/**
 * The partial derivative of `node` with respect to `variable`, simplified.
 *
 * Throws {@link SymbolicError} if the expression contains anything it cannot
 * differentiate exactly, including a call to a function it does not know.
 */
export function differentiate(node: Node, variable: string): Node {
  return simplify(derivative(node, variable));
}

function derivative(node: Node, variable: string): Node {
  switch (node.type) {
    case "Constant":
      return number(0);
    case "Identifier":
      // Every other name is a constant with respect to this variable, which is
      // precisely what makes the result a partial derivative.
      return number(node.symbol === variable ? 1 : 0);
    case "Negative":
      return negative(derivative(node.arg, variable));
    case "BinaryOperator":
      return binaryDerivative(node, variable);
    case "FunctionCall":
      // A call with no variable in it is a constant, whatever the function:
      // Γ(2−π) in a pasted sympy field has derivative 0, and refusing it
      // for not knowing Γ′ would refuse the whole field.
      // Not when the callee is the variable itself: x(y−1) is a product the
      // parser could not see, and is refused rather than guessed.
      if (
        node.callee.symbol !== variable &&
        !node.args.some((arg) => dependsOn(arg, variable))
      )
        return number(0);
      return functionCallDerivative(node, variable);
    case "Factorial":
      // z! is Γ(z+1), whose derivative needs the digamma function, which
      // Desmos does not have. A factorial of a constant is just a number,
      // and is what a series coefficient almost always is.
      if (!dependsOn(node.arg, variable)) return number(0);
      throw new SymbolicError(
        "The derivative of a factorial of the variable needs the digamma function, which Desmos does not have."
      );
    case "RepeatedOperator":
      // A finite sum is differentiated term by term; that is linearity and
      // needs nothing more. The bounds have to stay put, and an index that
      // shadows the variable leaves nothing inside depending on it.
      if (dependsOn(node.start, variable) || dependsOn(node.end, variable))
        throw new SymbolicError(
          "A sum or product whose bounds depend on the variable cannot be differentiated symbolically."
        );
      if (node.index.symbol === variable) return number(0);
      if (node.name === "Sum")
        // Simplified here because the folder does not reach inside a sum,
        // and the quotient rule leaves a `0·y` in every term otherwise.
        return {
          ...node,
          expression: simplify(derivative(node.expression, variable)),
        };
      if (!dependsOn(node.expression, variable)) return number(0);
      throw new SymbolicError(
        "A product of terms that depend on the variable cannot be differentiated symbolically."
      );
    default:
      throw new SymbolicError(
        `${describe(node)} cannot be differentiated symbolically.`
      );
  }
}

function binaryDerivative(node: Aug.Latex.BinaryOperator, variable: string) {
  const { left, right } = node;
  const dLeft = derivative(left, variable);
  const dRight = derivative(right, variable);
  switch (node.name) {
    case "Add":
      return add(dLeft, dRight);
    case "Subtract":
      return subtract(dLeft, dRight);
    case "Multiply":
    case "CrossMultiply":
      // Product rule.
      return add(multiply(dLeft, right), multiply(left, dRight));
    case "Divide":
      // Quotient rule.
      return divide(
        subtract(multiply(dLeft, right), multiply(left, dRight)),
        square(right)
      );
    case "Exponent":
      return exponentDerivative(left, right, dLeft, dRight, variable);
  }
}

/**
 * `u^v` splits into the two cases people actually write. A constant exponent
 * is the power rule; anything else needs the general form, which is only real
 * where `u > 0`.
 */
function exponentDerivative(
  base: Node,
  exponent: Node,
  dBase: Node,
  dExponent: Node,
  variable: string
): Node {
  if (!dependsOn(exponent, variable)) {
    return multiply(
      multiply(exponent, power(base, subtract(exponent, number(1)))),
      dBase
    );
  }
  if (!dependsOn(base, variable)) {
    // a^v: a^v * ln(a) * v'
    return multiply(
      multiply(power(base, exponent), call("ln", base)),
      dExponent
    );
  }
  // u^v: u^v * (v' ln u + v u' / u)
  return multiply(
    power(base, exponent),
    add(
      multiply(dExponent, call("ln", base)),
      divide(multiply(exponent, dBase), base)
    )
  );
}

function functionCallDerivative(
  node: Aug.Latex.FunctionCall,
  variable: string
) {
  // Γ(a, x) typed reaches here as Gamma_inc when the row was rewritten for
  // Desmos first (desmosNotation.ts).
  const name = node.callee.symbol.replace(/_inc$/, "");
  // The incomplete gamma functions in their second argument: Γ(a, u) and
  // γ(a, u) are integrals of t^{a−1}e^{−t} from u up and to u, so their
  // derivatives are ∓u^{a−1}e^{−u}. Not in the order a, which is not
  // elementary (it brings in Meijer G).
  if (
    node.args.length === 2 &&
    (name === "Gamma" || name === "gamma") &&
    !dependsOn(node.args[0], variable)
  ) {
    const [a, u] = node.args;
    const integrand = multiply(
      power(u, subtract(a, number(1))),
      call("exp", negative(u))
    );
    return multiply(
      name === "Gamma" ? negative(integrand) : integrand,
      derivative(u, variable)
    );
  }
  // J_n, P_n, Li_s and the rest in their last argument, the order fixed.
  const family = familyDerivative(name, node.args, (n) =>
    dependsOn(n, variable)
  );
  if (family) {
    const u = node.args[node.args.length - 1];
    return multiply(family.derivative(u), derivative(u, variable));
  }
  // ₚF_q in z, the parameters fixed: (Πa/Πb)·ₚF_q(a + 1; b + 1; z),
  // DLMF 16.3.1.
  const shape = /^hyp_(\d)(\d)$/.exec(name);
  if (shape) {
    const p = Number(shape[1]);
    const params = node.args.slice(0, -1);
    const z = node.args[node.args.length - 1];
    if (params.some((n) => dependsOn(n, variable)))
      throw new SymbolicError(
        `${name} is differentiated here in its last argument only.`
      );
    const product = (nodes: Node[]) =>
      nodes.reduce<Node>((acc, n) => multiply(acc, n), number(1));
    const shifted = functionCall(
      id(name),
      ...params.map((n) => add(n, number(1))),
      z
    );
    return multiply(
      multiply(
        divide(product(params.slice(0, p)), product(params.slice(p))),
        shifted
      ),
      derivative(z, variable)
    );
  }
  if (node.args.length !== 1) {
    throw new SymbolicError(
      `${name} takes more than one argument, so it cannot be differentiated here.`
    );
  }
  const rule = FUNCTION_DERIVATIVES[name];
  if (rule === undefined) {
    throw new SymbolicError(`The derivative of ${name} is not known.`);
  }
  const [arg] = node.args;
  // Chain rule.
  return multiply(rule(arg), derivative(arg, variable));
}

/**
 * `dy/dx` for an equation that defines y implicitly, like `x^2+y^2=25`.
 *
 * This is the implicit function theorem and nothing more: for `F(x,y)=0`,
 * `dy/dx = -F_x / F_y`. Both partials are already available, so implicit
 * differentiation costs almost nothing on top of the explicit kind.
 *
 * The result is undefined wherever `F_y` is zero — the points with a vertical
 * tangent — which is a property of the curve rather than a failure here.
 */
export function implicitDerivative(
  left: Node,
  right: Node,
  independent: string,
  dependent: string
): Node {
  const f = binop("Subtract", left, right);
  return simplify(
    negative(divide(derivative(f, independent), derivative(f, dependent)))
  );
}

function describe(node: Node) {
  switch (node.type) {
    case "Integral":
      return "An integral";
    case "Derivative":
    case "Prime":
      return "A derivative";
    case "List":
    case "Range":
    case "ListComprehension":
      return "A list";
    case "Piecewise":
      return "A piecewise";
    case "RepeatedOperator":
      return "A sum or product";
    default:
      return `\`${node.type}\``;
  }
}

// ---- small builders ------------------------------------------------------

function square(node: Node) {
  return power(node, number(2));
}
