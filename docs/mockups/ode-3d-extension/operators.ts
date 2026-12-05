/** A deliberately bounded notation adapter, not a second expression parser.
 * Unsupported partial notation is refused, never silently treated as a product.
 */
export function partialsToSubscripts(latex: string): string {
  const result = latex
    .replace(/∂/g, String.raw`\partial `)
    .replace(
      /\\frac\{\\partial\s*([a-zA-Z])\}\{\\partial\s*([a-zA-Z])\}/g,
      (_, dependent: string, variable: string) => `${dependent}_{${variable}}`
    );
  if (/\\partial|∂/.test(result))
    throw Error(
      "This prototype reads first partials written as a fraction, such as ∂u/∂x."
    );
  return result;
}

/** Native derivatives hold the other coordinates constant. The operand is
 * parenthesized so a sum cannot escape the derivative's scope. */
export function nativePartial(operand: string, variables: string[]): string {
  if (!variables.length || variables.some((v) => !/^[xyz]$/.test(v)))
    throw Error("Choose x, y, or z for each partial derivative.");
  return variables.reduce(
    (body, v) => `\\frac{d}{d${v}}\\left(${body}\\right)`,
    operand
  );
}
export function nativeGradient(operand: string): [string, string, string] {
  return [
    nativePartial(operand, ["x"]),
    nativePartial(operand, ["y"]),
    nativePartial(operand, ["z"]),
  ];
}
