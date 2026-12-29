import type { ConfigItem } from "..";
import { PluginController } from "../PluginController";
import { FluidsPanelFunc } from "./components/FluidsPanel";
import { WaterSession } from "./water/WaterSession";

interface Settings {
  /** The water's scene, detail, speed and place, as JSON; empty: the defaults. */
  water: string;
  /** The section last looked at. */
  tab: string;
}

const BUTTON = "dsm-fluids-menu";
const POPOVER = "dsm-fluids-popover";

export const TABS = [
  { id: "water", label: "Water" },
  { id: "windTunnel", label: "Wind tunnel" },
  { id: "stirredBox", label: "Stirred box" },
] as const;
export type FluidsTab = (typeof TABS)[number]["id"];

/**
 * Water in a tank on the graph paper, and air blown round or stirred by what
 * is on the graph. The water is this plugin's own. The tunnel and the box are
 * Vector Tools' (docs/FLUID_TAB.md), since they run on its field and move its
 * arrows and particles: with it switched off, only the water is here.
 */
export default class Fluids extends PluginController<Settings> {
  static id = "fluids" as const;
  static enabledByDefault = true;
  static config = [
    {
      type: "string",
      variant: "text",
      default: "",
      key: "water",
      shouldShow: () => false,
    },
    {
      type: "string",
      variant: "text",
      default: "water",
      key: "tab",
      shouldShow: () => false,
    },
  ] satisfies readonly ConfigItem[];

  private current?: WaterSession;
  private panel?: HTMLElement;

  /** Made when first looked at: where nobody opens the panel, it costs nothing. */
  get water() {
    this.current ??= new WaterSession({
      calc: this.calc,
      paper: this.cc,
      load: () => this.settings.water,
      save: (text) => this.dsm.setPluginSetting("fluids", "water", text),
      changed: () => {
        if (this.panel) this.util.tick();
      },
      flat: () => !this.cc.is3dProduct(),
      // One fluid on the paper at a time.
      starting: () => {
        if (this.vectorTools?.getConfig().fluid.mode !== "off")
          this.vectorTools?.setFluid("mode", "off");
      },
      hidden: () => {
        const paper = document.querySelector("canvas.dcg-graph-inner");
        if (!this.panel || !paper) return 0;
        const { right } = paper.getBoundingClientRect();
        return Math.max(0, right - this.panel.getBoundingClientRect().left);
      },
      inverted: () => this.cc.graphSettings?.config?.invertedColors ?? false,
    });
    return this.current;
  }

  emptyTank() {
    if (this.current?.running) this.current.stop();
  }

  /** Vector Tools, if it is switched on. */
  get vectorTools() {
    return this.dsm.vectorTools;
  }

  get tab(): FluidsTab {
    return TABS.find(({ id }) => id === this.settings.tab)?.id ?? "water";
  }
  setTab(tab: FluidsTab) {
    this.dsm.setPluginSetting("fluids", "tab", tab);
    this.util.tick();
  }

  afterEnable() {
    this.dsm.pillboxMenus?.addPillboxButton({
      id: BUTTON,
      tooltip: "fluids-name",
      iconClass: "dsm-icon-fluids",
      popup: () => FluidsPanelFunc(this),
    });
  }
  afterDisable() {
    this.detachPanel();
    this.current?.dispose();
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
   * Desmos closes a panel when anything beside it is pressed. The water is
   * stirred on the paper, so a press there is let through with the panel
   * pinned, and no longer than that.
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
      // The click that comes of it is still to be told.
      setTimeout(() => {
        menus.pillboxMenuPinned = false;
      }, 50);
    };
    window.addEventListener("pointerup", free, true);
    window.addEventListener("pointercancel", free, true);
  };
}
