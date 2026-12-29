import type { ConfigItem } from "..";
import { PluginController } from "../PluginController";
import { FluidsPanelFunc } from "./components/FluidsPanel";
import {
  chosenLiquid,
  findLiquid,
  gravityOf,
  placedLiquid,
  readLiquidConfig,
  type Liquid,
  type LiquidConfig,
} from "./liquids";
import { TankSession } from "./tank/TankSession";
import { WaterSession } from "./water/WaterSession";
import type { SceneId } from "./water/scenes";

interface Settings {
  /** The water's scene, detail, speed and place, as JSON; empty: the defaults. */
  water: string;
  /** The same of the tank in 3D. */
  tank: string;
  /** What is in them: the liquid, those made by the user, and gravity. */
  liquid: string;
  /** The section last looked at. */
  tab: string;
}

const BUTTON = "dsm-fluids-menu";
const POPOVER = "dsm-fluids-popover";

export const TABS = [
  { id: "water", label: "Liquids" },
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
      default: "",
      key: "tank",
      shouldShow: () => false,
    },
    {
      type: "string",
      variant: "text",
      default: "",
      key: "liquid",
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
      liquid: () => chosenLiquid(this.liquids),
      gravity: () => gravityOf(this.liquids),
      times: () => this.liquids.times,
      find: (id) => findLiquid(this.liquids, id),
      placing: () => this.placing,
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

  private deep?: TankSession;
  /** The tank in 3D, likewise. */
  get tank() {
    this.deep ??= new TankSession({
      calc: this.calc,
      controller: this.cc,
      grapher: () => this.cc.grapher3d,
      load: () => this.settings.tank,
      save: (text) => this.dsm.setPluginSetting("fluids", "tank", text),
      liquid: () => chosenLiquid(this.liquids),
      gravity: () => gravityOf(this.liquids),
      times: () => this.liquids.times,
      find: (id) => findLiquid(this.liquids, id),
      placing: () => this.placing,
      changed: () => {
        if (this.panel) this.util.tick();
      },
      inverted: () => this.cc.graphSettings?.config?.invertedColors ?? false,
    });
    return this.deep;
  }

  private read?: { text: string; config: LiquidConfig };
  get liquids() {
    const text = this.settings.liquid;
    if (this.read?.text !== text)
      this.read = { text, config: readLiquidConfig(text) };
    return this.read.config;
  }
  setLiquids(changes: Partial<LiquidConfig>) {
    this.dsm.setPluginSetting(
      "fluids",
      "liquid",
      JSON.stringify({ ...this.liquids, ...changes })
    );
    this.current?.pour();
    this.deep?.pour();
    // To place one there must be a tank, and it need not be a scene's.
    if (changes.drag === "place" || changes.placed !== undefined) {
      const session = this.cc.is3dProduct() ? this.tank : this.water;
      if (!session.running) session.start("empty");
    }
    this.util.tick();
  }
  /** Begins a scene. An empty tank is there to place something in. */
  begin(scene: string) {
    if (scene === "empty" && !this.placing) {
      const session = this.cc.is3dProduct() ? this.tank : this.water;
      if (session.running) session.stop();
      this.setLiquids({ drag: "place" });
    } else if (this.cc.is3dProduct()) this.tank.start(scene);
    else this.water.start(scene as SceneId);
  }
  /** What dragging in the tank places; nothing where it pushes. */
  get placing() {
    return this.liquids.drag === "place"
      ? placedLiquid(this.liquids)
      : undefined;
  }
  /** The liquid the panel is about: to place, or to fill the tank with. */
  get atHand() {
    return this.placing ?? chosenLiquid(this.liquids);
  }
  take(id: string) {
    this.setLiquids(this.placing ? { placed: id } : { chosen: id });
  }
  /** A liquid of the user's own, which begins as the one there now. */
  newLiquid() {
    const { custom } = this.liquids;
    const from = this.atHand;
    const numbers = custom.map(({ id }) => Number(id.slice(3)) || 0);
    const n = Math.max(0, ...numbers) + 1;
    const liquid = { ...from, id: `own${n}`, name: `My liquid ${n}` };
    this.setLiquids({ custom: [...custom, liquid] });
    this.take(liquid.id);
  }
  changeLiquid(id: string, changes: Partial<Liquid>) {
    this.setLiquids({
      custom: this.liquids.custom.map((liquid) =>
        liquid.id === id ? { ...liquid, ...changes } : liquid
      ),
    });
  }
  dropLiquid(id: string) {
    const { chosen, placed, custom } = this.liquids;
    this.setLiquids({
      custom: custom.filter((liquid) => liquid.id !== id),
      chosen: chosen === id ? "water" : chosen,
      placed: placed === id ? "honey" : placed,
    });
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
    this.deep?.dispose();
    this.deep = undefined;
    this.dsm.pillboxMenus?.removePillboxButton(BUTTON);
  }

  attachPanel(element: HTMLElement) {
    this.panel = element;
    if (this.tab === "water")
      (this.cc.is3dProduct() ? this.tank : this.water).warm();
    window.addEventListener("pointerdown", this.onPress, true);
    element.closest(".dsm-pillbox-popover")?.classList.add(POPOVER);
  }
  detachPanel() {
    this.panel?.closest(`.${POPOVER}`)?.classList.remove(POPOVER);
    this.panel = undefined;
    this.current?.cool();
    this.deep?.cool();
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
