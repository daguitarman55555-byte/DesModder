import type { ConfigItem } from "..";
import { PluginController } from "../PluginController";
import { PanelFunc } from "./Panel";
import { Session } from "./Session";

interface Settings {
  /** the machine on the sheet, as JSON; empty: none yet */
  machine: string;
}
const POPOVER = "dsm-mechanics-popover";
const BUTTON = "dsm-mechanics-menu";

/**
 * Machines built from parts on the graph paper: they move by the equations that follow from their
 * Lagrangian, which the panel shows. See docs/MECHANICS_BUILDER_SPEC.md.
 */
export default class MechanicsBuilder extends PluginController<Settings> {
  static id = "mechanics-builder" as const;
  static enabledByDefault = true;
  static config = [
    {
      type: "string",
      variant: "text",
      default: "",
      key: "machine",
      shouldShow: () => false,
    },
  ] satisfies readonly ConfigItem[];

  private current?: Session;
  private panel?: HTMLElement;

  /** made when the panel is first opened: where nobody opens it, it costs nothing */
  get session() {
    this.current ??= new Session({
      calc: this.calc,
      load: () => this.settings.machine,
      hidden: () => {
        const paper = document.querySelector("canvas.dcg-graph-inner");
        if (!this.panel || !paper) return 0;
        const { right } = paper.getBoundingClientRect();
        return Math.max(0, right - this.panel.getBoundingClientRect().left);
      },
      save: (text) =>
        this.dsm.setPluginSetting("mechanics-builder", "machine", text),
    });
    return this.current;
  }

  afterEnable() {
    this.dsm.pillboxMenus?.addPillboxButton({
      id: BUTTON,
      tooltip: "mechanics-builder-name",
      iconClass: "dsm-icon-mechanics",
      popup: () => PanelFunc(this),
    });
  }
  afterDisable() {
    this.detachPanel();
    this.current?.destroy();
    this.current = undefined;
    this.dsm.pillboxMenus?.removePillboxButton(BUTTON);
  }

  attachPanel(element: HTMLElement) {
    this.panel = element;
    window.addEventListener("pointerdown", this.onPress, true);
    element.closest(".dsm-pillbox-popover")?.classList.add(POPOVER);
  }
  detachPanel() {
    this.panel?.closest(`.${POPOVER}`)?.classList.remove(POPOVER);
    this.panel = undefined;
    window.removeEventListener("pointerdown", this.onPress, true);
  }

  /**
   * Desmos closes a panel when anything beside it is pressed. This one is worked with on the paper, so
   * a press there is let through with the panel pinned, and no longer than that.
   */
  private readonly onPress = (e: PointerEvent) => {
    const menus = this.dsm.pillboxMenus;
    const paper = document.querySelector(".dcg-grapher");
    if (!menus || menus.pillboxMenuPinned) return;
    if (!(e.target instanceof Node) || !paper?.contains(e.target)) return;
    if (this.panel?.contains(e.target)) return;
    menus.pillboxMenuPinned = true;
    const free = () => {
      window.removeEventListener("pointerup", free, true);
      window.removeEventListener("pointercancel", free, true);
      // the click that comes of it is still to be told
      setTimeout(() => {
        menus.pillboxMenuPinned = false;
      }, 50);
    };
    window.addEventListener("pointerup", free, true);
    window.addEventListener("pointercancel", free, true);
  };
}
