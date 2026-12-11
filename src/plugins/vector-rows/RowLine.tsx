/**
 * One line under a vector row: what it is, its components and length, and
 * where it is drawn from. Its settings (how it is written, its tail, which
 * way an attached vector points and how long it is, arrows or flow) are
 * behind the pencil at the end of the line (row-menu.ts), each defaulting
 * to what was typed. A field keeps Arrows and Flow on the line as well, as
 * the ODE rows keep their views.
 */
import { jsx } from "#DCGView";
import { If } from "../../components/desmosComponents";
import StaticMathquillView from "../../components/StaticMathQuillView";
import type VectorRows from ".";
import { plainMath } from "../../symbolic/plainMath";
import { toTextbook } from "../../symbolic/variableSubscripts";
import type { ArrowStyle, Direction, Length } from "./placement";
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
  /** A field drawn as arrows: how they show the vector's size. */
  arrows?: Required<ArrowStyle>;
  /** A matrix row whose transform is moving the graph. */
  on?: boolean;
  /** A 2×2 matrix worked out, its four entries as LaTeX, row by row. */
  matrix?: string[];
  /** LaTeX after the matrix: its determinant. */
  after?: string;
  /** Up to two buttons: switch a matrix on or off, slide again, apply J(p). */
  chips?: { action: ChipAction; label: string; title: string; on: boolean }[];
}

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
                <StaticMathquillView
                  // Desmos's MathQuill has no \ldots and shows nothing for
                  // a series that ends in one; its own lists write "...".
                  latex={() =>
                    toTextbook(info()?.exact ?? "").replace(/\\ldots/g, "...")
                  }
                  config={() => plugin.answerConfig()}
                />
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
            {() => (
              <span class="dsm-vr-note">
                {() => plainMath(info()?.note ?? "")}
              </span>
            )}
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
              <span
                class={() => ({
                  "dsm-ode-pencil": true,
                  "dsm-ode-pencil-open": plugin.menuOpenFor(id()),
                })}
                data-vr-pencil={id}
                role="button"
                tabindex="0"
                title="This row's own settings: how it is written, where it is drawn from, arrows or flow"
                aria-label={() => `Settings for row ${plugin.rowNumber(id())}`}
                aria-haspopup="dialog"
                aria-expanded={() => String(plugin.menuOpenFor(id()))}
                onTap={(e: Event) => {
                  const pencil = (e.target as Element | null)?.closest?.(
                    "[data-vr-pencil]"
                  );
                  if (pencil instanceof HTMLElement)
                    plugin.toggleMenu(id(), pencil);
                }}
              >
                ✎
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
              </span>
            )}
          </If>
        </div>
      )}
    </If>
  );
}
