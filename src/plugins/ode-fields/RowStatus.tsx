/**
 * One line under an ODE row: what ODE Fields made of it, as a badge.
 *
 * The status used to live in the expression action buttons, which Desmos
 * shows only in its Edit list mode (measured 2026-12-05: the buttons sit
 * beside duplicate and delete in that toolbar), so in ordinary use the row
 * said nothing and "Add the exact solution" could not be found. Rafael asked
 * for the transform rows to show only their verdict; this line does the same:
 * a short badge, the full sentence on hover and on tap. An error keeps its
 * sentence in view, since it says what to change.
 */
import { jsx } from "#DCGView";
import { If } from "../../components/desmosComponents";
import type ODEFields from ".";

export interface RowBadge {
  /** Exact, Numerical, or what the row is: Slope field, Initial value. */
  label: string;
  kind: "exact" | "numeric" | "info" | "error" | "pending";
  /** The whole status, for the tooltip and the toast. */
  text: string;
  /** Whether "Add exact solution" goes beside the badge. */
  canAdd: boolean;
  /**
   * For a value row whose decimal was recognised: the constant, such as e,
   * shown beside the badge. Recognised from the digits the integration
   * agrees on, not proved, so the badge still says Numerical.
   */
  constant?: string;
}

export function RowStatus(plugin: ODEFields, id: () => string) {
  const badge = () => plugin.badgeFor(id());
  return (
    <If predicate={() => badge() !== undefined}>
      {() => (
        <div class="dsm-ode-row-status dsm-stay-edit-list-mode">
          <span
            class={() => ({
              "dsm-ode-badge": true,
              [`dsm-ode-badge-${badge()?.kind ?? "info"}`]: true,
            })}
            role="button"
            tabindex="0"
            title={() => badge()?.text ?? ""}
            aria-label={() => badge()?.text ?? ""}
            onTap={() => plugin.showStatus(id())}
          >
            {() => badge()?.label ?? ""}
          </span>
          <If predicate={() => badge()?.constant !== undefined}>
            {() => (
              <span
                class="dsm-ode-row-constant"
                title={() => badge()?.text ?? ""}
              >
                {() => `= ${badge()?.constant ?? ""}`}
              </span>
            )}
          </If>
          <If predicate={() => plugin.menuKind(id()) !== undefined}>
            {() => (
              <span
                class={() => ({
                  "dsm-ode-pencil": true,
                  "dsm-ode-pencil-open": plugin.menuOpenFor(id()),
                  "dsm-ode-pencil-changed": Object.keys(
                    plugin.rowSettings(id())
                  ).some((k) => k !== "view"),
                })}
                data-ode-pencil={id}
                role="button"
                tabindex="0"
                title="This row's own settings"
                aria-label={() => `Settings for row ${plugin.rowNumber(id())}`}
                aria-haspopup="dialog"
                aria-expanded={() => String(plugin.menuOpenFor(id()))}
                onTap={(e: Event) => {
                  const pencil = (e.target as Element | null)?.closest?.(
                    "[data-ode-pencil]"
                  );
                  if (pencil instanceof HTMLElement)
                    plugin.toggleMenu(id(), pencil);
                }}
              >
                ✎
              </span>
            )}
          </If>
          <If predicate={() => badge()?.kind === "error"}>
            {() => (
              <span class="dsm-ode-row-message">
                {() => badge()?.text ?? ""}
              </span>
            )}
          </If>
          <If predicate={() => plugin.viewsFor(id()) !== undefined}>
            {() => (
              <span class="dsm-ode-views" role="group" aria-label="Draw as">
                {[0, 1].map((k) => {
                  // Every kind offers two views (VIEWS in index.ts).
                  const view = () => plugin.viewsFor(id())?.[k] ?? "";
                  return (
                    <span
                      class={() => ({
                        "dsm-ode-view": true,
                        "dsm-ode-view-active":
                          plugin.currentView(id()) === view(),
                      })}
                      role="button"
                      tabindex="0"
                      onTap={() => plugin.setView(id(), view())}
                    >
                      {view}
                    </span>
                  );
                })}
              </span>
            )}
          </If>
          <If predicate={() => plugin.wantsSlider(id())}>
            {() => (
              <span
                class="dsm-ode-add-button"
                role="button"
                tabindex="0"
                title="Add a slider for t, the time shown"
                onTap={() => plugin.addSlider()}
              >
                + Add t slider
              </span>
            )}
          </If>
          <If predicate={() => badge()?.canAdd === true}>
            {() => (
              <span
                class="dsm-ode-add-button"
                role="button"
                tabindex="0"
                title="Add the exact solution as its own row"
                onTap={() => plugin.addExactFor(id())}
              >
                + Add exact solution
              </span>
            )}
          </If>
        </div>
      )}
    </If>
  );
}
