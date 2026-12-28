import { Component, jsx } from "#DCGView";
import { format } from "#i18n";
import type MechanicsBuilder from ".";
import { PanelView } from "./PanelView";
import "./Panel.less";

/** The frame of the panel. What is in it is written by PanelView, as in Audio Lab and for its reasons. */
export class Panel extends Component<{ plugin: () => MechanicsBuilder }> {
  template() {
    let view: PanelView | undefined;
    return (
      <div
        class="dcg-popover-interior dsm-mechanics-menu"
        didMount={(element: HTMLElement) => {
          const plugin = this.props.plugin();
          plugin.attachPanel(element);
          view = new PanelView(
            element.querySelector<HTMLElement>(".dsm-mechanics-body")!,
            plugin.session
          );
        }}
        willUnmount={() => {
          view?.destroy();
          this.props.plugin().detachPanel();
        }}
      >
        <div class="dcg-popover-title">{format("mechanics-builder-name")}</div>
        <div class="dsm-mechanics-body" />
      </div>
    );
  }
}

export function PanelFunc(plugin: MechanicsBuilder) {
  return <Panel plugin={() => plugin} />;
}
