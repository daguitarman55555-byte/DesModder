/**
 * Names for an answer on its way into a graph that already has things in it.
 *
 * An answer brings arbitrary constants with it — the `+C` of an
 * antiderivative, the C₁ and C₂ of a second-order solution — and Desmos
 * resolves a name globally. Added beside a graph that already uses C (a
 * slider, an earlier antiderivative, the user's own C = 4), the new curve
 * would quietly share that C, or the answer's `C = 3` would redefine it and
 * break every line that already meant something else by it. So each
 * constant the answer introduces gets a name nothing in the graph uses yet,
 * C₁, then C₂, and so on, renamed consistently across every line the answer
 * adds.
 *
 * Definitions are the other half: a definition already in the graph, letter
 * for letter, is not added twice; one whose name the graph already uses for
 * something else is renamed rather than overwriting it.
 *
 * Every line also leaves here as Desmos accepts it: the panel shows ln|x|,
 * which Desmos refuses in a row without parentheses.
 */
import {
  canonicalIdentifier,
  identifierLatex,
  identifierNames,
  renameIdentifier,
} from "../../field-rendering/identifiers";
import { logBarsForDesmos } from "../../symbolic/latex";

/**
 * The constants the engine introduces: C, and K or D when the integrand
 * already says C, each maybe with a numeric subscript. A user's own capital
 * letter, reached through a definition in the graph, is not one of them.
 */
const CONSTANT = /^[CKD](?:_[0-9]+)?$/;

/**
 * Greek names, which the shared identifier scanner skips as commands. Here
 * they matter: with α = 3 in the graph, an answer that needs α = 2 dropped
 * its definition and left its curve bound to 3 (2026-11-24 review).
 */
const GREEK =
  "alpha|beta|gamma|delta|epsilon|varepsilon|zeta|eta|theta|vartheta|iota|kappa|lambda|mu|nu|xi|rho|sigma|tau|upsilon|phi|varphi|chi|psi|omega|Gamma|Delta|Theta|Lambda|Xi|Pi|Sigma|Upsilon|Phi|Psi|Omega";
const SUBSCRIPT = String.raw`(?:_(?:\{[A-Za-z0-9]*\}|[A-Za-z0-9]))?`;
const GREEK_NAME = new RegExp(
  String.raw`\\(?:${GREEK})(?![A-Za-z])${SUBSCRIPT}`,
  "g"
);

/** Canonical Greek names: `\alpha_{1}` as `\alpha_1`. */
function greekNames(latex: string): Set<string> {
  const out = new Set<string>();
  for (const match of latex.matchAll(GREEK_NAME))
    out.add(canonicalIdentifier(match[0]));
  return out;
}

function names(latex: string): Set<string> {
  return new Set([...identifierNames(latex), ...greekNames(latex)]);
}

const isGreek = (name: string) => name.startsWith("\\");

/** Every occurrence of one name replaced, Greek ones included. */
function rename(latex: string, from: string, to: string): string {
  if (!isGreek(from)) return renameIdentifier(latex, from, to);
  return latex.replace(GREEK_NAME, (found) =>
    canonicalIdentifier(found) === from ? to : found
  );
}

/**
 * The name a definition line defines, letter or Greek, with or without an
 * argument list, and only when an `=` follows the head: `f(x)+1` is not a
 * definition of f, though its head looks like one.
 */
function definedName(latex: string): string | undefined {
  const head = new RegExp(
    String.raw`^\s*([A-Za-z]${SUBSCRIPT}|\\(?:${GREEK})(?![A-Za-z])${SUBSCRIPT})\s*(?:\\left\([^=]*\\right\)|\([^=]*\))?\s*=`
  ).exec(latex);
  return head === null ? undefined : canonicalIdentifier(head[1]);
}

export interface PlacedAnswer {
  /** The answer's lines, renamed. */
  items: string[];
  /** The definitions still to add, renamed; those already present are gone. */
  definitions: string[];
  /** What was renamed, canonical old name to LaTeX new name. */
  renamed: Map<string, string>;
}

/**
 * @param items The lines the answer adds, curves and `C = value` alike.
 * @param existing Every expression's LaTeX already in the graph.
 * @param options.input What the user typed: a name it mentions is theirs,
 *   not one the answer introduced, and is never renamed.
 * @param options.definitions Supporting definitions the answer needs.
 */
export function placeAnswer(
  items: readonly string[],
  existing: readonly string[],
  options: { input?: string; definitions?: readonly string[] } = {}
): PlacedAnswer {
  const taken = new Set<string>();
  for (const latex of existing)
    for (const name of names(latex)) taken.add(name);
  const inInput = names(options.input ?? "");
  const inAnswer = new Set<string>();
  for (const latex of [...items, ...(options.definitions ?? [])])
    for (const name of names(latex)) inAnswer.add(name);

  const renamed = new Map<string, string>();
  const fresh = (name: string) => {
    // The name without its subscript: C for C_1, lpha for lpha_2.
    const base = name.replace(/_[A-Za-z0-9]+$/, "");
    for (let k = 1; ; k++) {
      const candidate = `${base}_${k}`;
      if (!taken.has(candidate) && !inAnswer.has(candidate)) {
        taken.add(candidate);
        inAnswer.add(candidate);
        return candidate;
      }
    }
  };

  const definitions: string[] = [];
  const existingSet = new Set(existing.map((latex) => latex.trim()));
  for (const shown of options.definitions ?? []) {
    // As a row holds it, so one added before is recognised.
    const definition = logBarsForDesmos(shown);
    if (existingSet.has(definition.trim())) continue;
    const name = definedName(definition);
    if (name === undefined) {
      // A Greek or command name: kept as it was, once.
      const head = definition.slice(0, definition.indexOf("=") + 1);
      if (head !== "" && existing.some((latex) => latex.startsWith(head)))
        continue;
    }
    if (name !== undefined && taken.has(name) && !inInput.has(name))
      renamed.set(name, identifierLatex(fresh(name)));
    definitions.push(definition);
  }

  // A snapshot: fresh() adds to inAnswer, and a Set's iterator visits what
  // is added during the loop, so C_1 would be renamed again, and so on.
  for (const name of [...inAnswer]) {
    if (renamed.has(name) || inInput.has(name)) continue;
    if (!CONSTANT.test(name) || !taken.has(name)) continue;
    renamed.set(name, identifierLatex(fresh(name)));
  }

  const apply = (latex: string) => {
    let out = logBarsForDesmos(latex);
    for (const [from, to] of renamed) out = rename(out, from, to);
    return out;
  };
  return {
    items: items.map(apply),
    definitions: definitions.map(apply),
    renamed,
  };
}
