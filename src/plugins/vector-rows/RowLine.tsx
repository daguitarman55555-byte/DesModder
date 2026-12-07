/**
 * One line under a vector row: what it is, its components and length, and
 * where it is drawn from. Attached to a curve, it says where, and offers
 * which way the vector points (as typed, along the tangent, along the
 * normal) and how long it is (as typed, one unit, as long as the
 * derivative), with a way off the curve. The trade-offs are the user's, so
 * they are choices on the row, each defaulting to what was typed.
 */
import { jsx } from "#DCGView";
import { If } from "../../components/desmosComponents";
import StaticMathquillView from "../../components/StaticMathQuillView";
import type VectorRows from ".";
import type { Direction, Length } from "./placement";
import type { Form } from "./syntax";
import type { ChipAction } from "./matrix";

export interface LineInfo {
  label: string;
  /** Why the row draws nothing yet. */
  error?: string;
  /** The value worked out symbolically, as LaTeX: ⟨1, −a, ab⟩. */
  exact?: string;
  /** ⟨a, b⟩ and its length. */
  values?: string;
  /** Where a free vector's tail is, when not the origin. */
  tail?: string;
  /** Where on which curve, when attached. */
  attached?: string;
  direction?: Direction;
  length?: Length;
  /** Why a derivative or antiderivative is right, or why there is none. */
  note?: string;
  /** How the row writes its vectors; offered on every row that has one. */
  form?: Form;
  /** A field row on the graphing calculator: drawn as arrows or as flow. */
  draw?: "arrows" | "flow";
  /** A matrix row whose transform is moving the graph. */
  on?: boolean;
  /** A 2×2 matrix worked out, its four entries as LaTeX, row by row. */
  matrix?: string[];
  /** LaTeX after the matrix: its determinant. */
  after?: string;
  /** Up to two buttons: switch a matrix on or off, slide again, apply J(p). */
  chips?: { action: ChipAction; label: string; title: string; on: boolean }[];
}

const FORMS: [Form, string, string][] = [
  ["angles", "⟨ ⟩", "Write it as ⟨a, b, c⟩"],
  ["matrix", "Row [ ]", "Write it as a one-row matrix [a b c]"],
  [
    "column",
    "Column [ ]",
    "Write it as a one-column matrix, a above b above c",
  ],
  ["hats", "î ĵ k̂", "Write it as a sum of unit vectors: a î + b ĵ + c k̂"],
];

const DIRECTIONS: [Direction, string, string][] = [
  ["typed", "As typed", "Points the way its components say"],
  ["tangent", "Tangent", "Along the curve, the way it runs"],
  ["normal", "Normal", "Across the curve, a quarter turn left of the tangent"],
  [
    "acceleration",
    "Acceleration",
    "The curve's second derivative there: how its velocity is changing",
  ],
];
const LENGTHS: [Length, string, string][] = [
  ["typed", "Typed length", "As long as the vector typed"],
  ["unit", "Unit", "One unit long"],
  [
    "derivative",
    "Derivative",
    "As long as the derivative it comes from: the velocity, or the acceleration",
  ],
];

export function RowLine(plugin: VectorRows, id: () => string) {
  const info = () => plugin.lineFor(id());
  const chip = (
    on: () => boolean,
    label: string,
    title: string,
    tap: () => void
  ) => (
    <span
      class={() => ({ "dsm-vr-chip": true, "dsm-vr-chip-on": on() })}
      role="button"
      tabindex="0"
      title={title}
      aria-pressed={() => String(on())}
      onTap={tap}
    >
      {label}
    </span>
  );
  const direction = (i: number) => {
    const [d, label, title] = DIRECTIONS[i];
    return chip(
      () => info()?.direction === d,
      label,
      title,
      () => plugin.setDirection(id(), d)
    );
  };
  const length = (i: number) => {
    const [l, label, title] = LENGTHS[i];
    return chip(
      () => info()?.length === l,
      label,
      title,
      () => plugin.setLength(id(), l)
    );
  };
  const form = (i: number) => {
    const [f, label, title] = FORMS[i];
    return chip(
      () => info()?.form === f,
      label,
      title,
      () => plugin.setForm(id(), f)
    );
  };
  const draw = (d: "arrows" | "flow", label: string, title: string) =>
    chip(
      () => info()?.draw === d,
      label,
      title,
      () => plugin.setDraw(id(), d)
    );
  const entry = (i: number) => (
    <StaticMathquillView latex={() => info()?.matrix?.[i] ?? ""} />
  );
  // Labels change as a matrix is switched on and off: read on every render.
  const action = (i: number) => (
    <If predicate={() => info()?.chips?.[i] !== undefined}>
      {() => (
        <span
          class={() => ({
            "dsm-vr-chip": true,
            "dsm-vr-chip-on": info()?.chips?.[i]?.on === true,
          })}
          role="button"
          tabindex="0"
          title={() => info()?.chips?.[i]?.title ?? ""}
          onTap={() => {
            const c = info()?.chips?.[i];
            if (c) plugin.matrixChip(id(), c.action);
          }}
        >
          {() => info()?.chips?.[i]?.label ?? ""}
        </span>
      )}
    </If>
  );
  return (
    <If predicate={() => info() !== undefined}>
      {() => (
        <div class="dsm-vr-line dsm-stay-edit-list-mode">
          <span
            class={() => ({
              "dsm-vr-badge": true,
              "dsm-vr-badge-error": info()?.error !== undefined,
              "dsm-vr-badge-on": info()?.on === true,
            })}
          >
            {() => info()?.label ?? ""}
          </span>
          <If predicate={() => info()?.error !== undefined}>
            {() => <span>{() => info()?.error ?? ""}</span>}
          </If>
          <If predicate={() => info()?.exact !== undefined}>
            {() => (
              <span
                class="dsm-vr-exact"
                title="Worked out from the components typed"
              >
                <span>=</span>
                <StaticMathquillView latex={() => info()?.exact ?? ""} />
              </span>
            )}
          </If>
          <If predicate={() => info()?.matrix !== undefined}>
            {() => (
              <span class="dsm-vr-exact">
                <span>=</span>
                <span class="dsm-vr-matrix">
                  {entry(0)}
                  {entry(1)}
                  {entry(2)}
                  {entry(3)}
                </span>
              </span>
            )}
          </If>
          <If predicate={() => info()?.after !== undefined}>
            {() => (
              <span class="dsm-vr-exact">
                <StaticMathquillView latex={() => info()?.after ?? ""} />
              </span>
            )}
          </If>
          <If predicate={() => info()?.note !== undefined}>
            {() => <span class="dsm-vr-note">{() => info()?.note ?? ""}</span>}
          </If>
          <If predicate={() => info()?.values !== undefined}>
            {() => (
              <span class="dsm-vr-math">{() => info()?.values ?? ""}</span>
            )}
          </If>
          <If predicate={() => info()?.tail !== undefined}>
            {() => <span>{() => info()?.tail ?? ""}</span>}
          </If>
          <If predicate={() => info()?.chips !== undefined}>
            {() => (
              <span class="dsm-vr-chips">
                {action(0)}
                {action(1)}
              </span>
            )}
          </If>
          <If predicate={() => info()?.form !== undefined}>
            {() => (
              <span class="dsm-vr-chips dsm-vr-forms">
                {form(0)}
                {form(1)}
                {form(2)}
                {form(3)}
              </span>
            )}
          </If>
          <If predicate={() => info()?.draw !== undefined}>
            {() => (
              <span class="dsm-vr-chips">
                {draw("arrows", "Arrows", "Draw the field as arrows")}
                {draw(
                  "flow",
                  "Flow",
                  "Draw the field as particles flowing along it. One field flows at a time: choosing it here gives any other its arrows back"
                )}
              </span>
            )}
          </If>
          <If predicate={() => info()?.attached !== undefined}>
            {() => (
              <span class="dsm-vr-attached">
                <span>{() => info()?.attached ?? ""}</span>
                <span class="dsm-vr-chips">
                  {direction(0)}
                  {direction(1)}
                  {direction(2)}
                  {direction(3)}
                </span>
                <If
                  predicate={() => (info()?.direction ?? "typed") !== "typed"}
                >
                  {() => (
                    <span class="dsm-vr-chips">
                      {length(0)}
                      {length(1)}
                      {length(2)}
                    </span>
                  )}
                </If>
                <span
                  class="dsm-vr-button"
                  role="button"
                  tabindex="0"
                  title="Take the vector off the curve, its tail staying put"
                  onTap={() => plugin.detach(id())}
                >
                  Detach
                </span>
              </span>
            )}
          </If>
        </div>
      )}
    </If>
  );
}
