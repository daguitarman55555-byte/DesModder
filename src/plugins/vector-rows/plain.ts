/**
 * Whether a row is nothing to Vector Rows, whatever the other rows say: no
 * vector, matrix, ∇, curve integral or calculus to work out, and nothing to
 * rewrite as typed. Each reader is asked itself, so what counts stays theirs.
 */
import { toDesmosNotation } from "../../symbolic/desmosNotation";
import { isNumberList, rememberByText } from "../../symbolic/remember";
import { readCalculusRow } from "./calculus";
import { isLinearAlgebraRow, linearDefinitions } from "./linear-algebra";
import { readMatrixRow } from "./matrix";
import { arrowAfterNabla, readNablaRow } from "./notation";
import { readRow, rewriteTyped } from "./syntax";

const NOTHING = linearDefinitions([]);

const readsPlain = rememberByText(
  (latex) =>
    // What another row's meaning can hang on, or a row's own on another's.
    !/bmatrix|\\overrightarrow|\\vec|\\langle|\\det|\{det\}|∇|∂/.test(latex) &&
    rewriteTyped(latex) === latex &&
    arrowAfterNabla(latex) === latex &&
    toDesmosNotation(latex) === latex &&
    readNablaRow(latex) === undefined &&
    readMatrixRow(latex) === undefined &&
    !isLinearAlgebraRow(latex, NOTHING) &&
    readRow(latex, 2) === undefined &&
    readRow(latex, 3) === undefined &&
    readCalculusRow(latex) === undefined
);

export const isPlainRow = (latex: string) =>
  isNumberList(latex) || readsPlain(latex);
