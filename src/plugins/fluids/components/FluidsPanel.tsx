import type Fluids from "..";
import { TABS } from "..";
import { Component, jsx } from "#DCGView";
import {
  Button,
  For,
  If,
  IfElse,
  SegmentedControl,
  SwitchUnion,
} from "#components";
import { format } from "#i18n";
import {
  GRAVITIES,
  LIQUIDS,
  SIZES,
  within,
  type Liquid,
  type Measure,
} from "../liquids";
import { TANK_SCENES, TANK_SPEEDS } from "../tank/TankSession";
import { SPEEDS } from "../water/Player";
import { SCENES, sceneOf } from "../water/scenes";
import type { Detail } from "../water/WaterSession";
import "./FluidsPanel.less";

/** 3/4 and so on; the first is as fast as real water. */
const speedName = (speed: number) => {
  if (speed === 1) return "Real time";
  if (speed > 1) return `${speed} times as fast`;
  const under = [2, 4, 8, 16, 32, 64].find((n) => (speed * n) % 1 === 0)!;
  return `${speed * under}/${under}`;
};
const DETAILS: readonly { value: Detail; label: string }[] = [
  { value: "normal", label: "Normal" },
  { value: "fine", label: "Fine" },
];

export class FluidsPanel extends Component<{ fluids: () => Fluids }> {
  template() {
    const fluids = this.props.fluids();
    return (
      <div
        class="dcg-popover-interior dsm-fluids-menu"
        didMount={(element: HTMLElement) => fluids.attachPanel(element)}
        willUnmount={() => fluids.detachPanel()}
      >
        <div class="dcg-popover-title">{format("fluids-name")}</div>
        <div class="dsm-fluids-tabs">
          <SegmentedControl
            ariaGroupLabel="Fluid"
            names={() => TABS.map(({ label }) => label)}
            selectedIndex={() => TABS.findIndex(({ id }) => id === fluids.tab)}
            setSelectedIndex={(index: number) => fluids.setTab(TABS[index].id)}
          />
        </div>
        <div class="dsm-fluids-body">
          {SwitchUnion(() => fluids.tab, {
            water: () => waterTab(fluids),
            windTunnel: () => airTab(fluids, "windTunnel"),
            stirredBox: () => airTab(fluids, "stirredBox"),
          })}
        </div>
      </div>
    );
  }
}

/** The tunnel and the box, which Vector Tools shows and runs. */
function airTab(fluids: Fluids, mode: "windTunnel" | "stirredBox") {
  const usable = () =>
    fluids.vectorTools !== undefined && !fluids.vectorTools.is3d;
  return IfElse(usable, {
    true: () => fluids.vectorTools!.fluidPanel(mode, () => fluids.emptyTank()),
    false: () => (
      <div>
        <p class="dsm-fluids-hint">
          {() =>
            fluids.vectorTools === undefined
              ? "This runs on Vector Tools, which is switched off."
              : "This runs on the 2D graphing calculator only."
          }
        </p>
        <If predicate={() => fluids.vectorTools === undefined}>
          {() => (
            <Button
              color="blue"
              class="dsm-fluids-vector-tools"
              onTap={() => fluids.dsm.enablePlugin("vector-tools")}
            >
              Switch on Vector Tools
            </Button>
          )}
        </If>
      </div>
    ),
  });
}

function waterTab(fluids: Fluids) {
  const { water } = fluids;
  if (fluids.cc.is3dProduct()) return tankTab(fluids);
  const config = () => water.config;
  return (
    <div class="dsm-fluids-water">
      {chips(
        "Scene",
        () => (water.running ? config().scene : undefined),
        SCENES.map(({ id, label }) => ({ value: id, label })),
        (scene) => fluids.begin(scene)
      )}
      <p class="dsm-fluids-hint dsm-fluids-about">
        {() =>
          water.running
            ? sceneOf(config().scene).about
            : "Pick a scene to fill the tank, or choose Place a liquid below and pour your own. It stands on your graph, and the water bends what is behind it."
        }
      </p>
      <If predicate={() => water.message !== ""}>
        {() => <p class="dsm-fluids-message">{() => water.message}</p>}
      </If>
      <If predicate={() => water.running}>
        {() => (
          <div>
            <div class="dsm-fluids-buttons">
              <Button
                color="blue"
                class="dsm-fluids-play"
                onTap={() => water.setPlaying(!water.playing)}
              >
                {() => (water.playing ? "Pause" : "Play")}
              </Button>
              <Button
                color="light-gray"
                class="dsm-fluids-restart"
                onTap={() => water.start()}
              >
                Restart
              </Button>
              <Button
                color="light-gray"
                class="dsm-fluids-fit"
                onTap={() => water.fitToView()}
              >
                Fit to view
              </Button>
              <Button
                color="light-gray"
                class="dsm-fluids-stop"
                onTap={() => water.stop()}
              >
                Empty the tank
              </Button>
            </div>
            <p class="dsm-fluids-readout">{() => readout(fluids)}</p>
          </div>
        )}
      </If>
      {liquidPart(fluids)}
      {chips(
        "Graphs in the tank",
        () => (config().solid ? "solid" : "ghost"),
        [
          { value: "solid", label: "Solid" },
          { value: "ghost", label: "Water goes through" },
        ],
        (value) => water.setSolid(value === "solid")
      )}
      <p class="dsm-fluids-hint">
        Curves stand in the water as thin walls and shaded regions as solids:
        try y = x², x² + y² &lt; 1 or a slider. They push the water as they
        move, and a playing slider keeps to the water's own time.
      </p>
      {chips(
        "Speed",
        () => String(config().speed),
        [
          { value: "auto", label: "Auto" },
          ...SPEEDS.map((speed) => ({
            value: String(speed),
            label: speedName(speed),
          })),
        ],
        (speed) => water.setSpeed(speed === "auto" ? speed : Number(speed))
      )}
      <p class="dsm-fluids-hint">
        Auto shows it in real time where this computer can, and otherwise in the
        fastest slow motion that never stutters.
      </p>
      {chips(
        "Detail",
        () => config().detail,
        DETAILS,
        (detail) => water.setDetail(detail)
      )}
      <p class="dsm-fluids-hint">
        Fine follows thinner jets and smaller drops, in cells of 5 mm instead of
        1 cm. It begins the scene again.
      </p>
    </div>
  );
}

/** The same in 3D, where the graph's own box is the tank. */
function tankTab(fluids: Fluids) {
  const { tank } = fluids;
  const config = () => tank.config;
  const about = () =>
    TANK_SCENES.find(({ id }) => id === config().scene)!.about;
  return (
    <div class="dsm-fluids-water">
      {chips(
        "Scene",
        () => (tank.running ? config().scene : undefined),
        TANK_SCENES.map(({ id, label }) => ({ value: id, label })),
        (scene) => fluids.begin(scene)
      )}
      <p class="dsm-fluids-hint dsm-fluids-about">
        {() =>
          tank.running
            ? about()
            : "Pick a scene to fill the graph's box, which is a tank a metre wide, or choose Place a liquid below and pour your own."
        }
      </p>
      <If predicate={() => tank.message !== ""}>
        {() => <p class="dsm-fluids-message">{() => tank.message}</p>}
      </If>
      <If predicate={() => tank.running}>
        {() => (
          <div>
            <div class="dsm-fluids-buttons">
              <Button
                color="blue"
                class="dsm-fluids-play"
                onTap={() => tank.setPlaying(!tank.playing)}
              >
                {() => (tank.playing ? "Pause" : "Play")}
              </Button>
              <Button
                color="light-gray"
                class="dsm-fluids-restart"
                onTap={() => tank.start()}
              >
                Restart
              </Button>
              <Button
                color="light-gray"
                class="dsm-fluids-stop"
                onTap={() => tank.stop()}
              >
                Empty the tank
              </Button>
            </div>
            <p class="dsm-fluids-readout">{() => tankReadout(fluids)}</p>
          </div>
        )}
      </If>
      {liquidPart(fluids)}
      {chips(
        "Surfaces in the tank",
        () => (config().solid ? "solid" : "ghost"),
        [
          { value: "solid", label: "Solid" },
          { value: "ghost", label: "Goes through" },
        ],
        (value) => tank.setSolid(value === "solid")
      )}
      <p class="dsm-fluids-hint">
        z = f(x, y) is solid below, and x² + y² + z² = 4 inside. Give them a
        slider, as in z = sin(x + k), and they push as they move.
      </p>
      {chips(
        "Speed",
        () => String(config().speed),
        TANK_SPEEDS.map((speed) => ({
          value: String(speed),
          label: speedName(speed),
        })),
        (speed) => tank.setSpeed(Number(speed))
      )}
      {chips(
        "Detail",
        () => config().detail,
        DETAILS,
        (detail) => tank.setDetail(detail)
      )}
      <p class="dsm-fluids-hint">
        Normal has cells of 16 mm, Fine of 10 mm. It begins the scene again.
      </p>
    </div>
  );
}

function tankReadout({ tank }: Fluids) {
  if (tank.starting) return "Filling the tank…";
  const pace =
    tank.pace > 0.93 && tank.pace < 1.07
      ? "in real time"
      : `at ${Math.round(100 * tank.pace)}% of real speed`;
  return `${tank.time.toFixed(2)} s, ${pace}. ${tank.frameCost.toFixed(1)} ms of the page a frame.`;
}

const MEASURES: readonly { key: Measure; label: string; step: number }[] = [
  { key: "viscosity", label: "Viscosity, mPa·s (water is 1)", step: 1 },
  { key: "density", label: "Density, kg/m³ (water is 998)", step: 10 },
  { key: "clarity", label: "Clarity, 0 to 1", step: 0.05 },
  { key: "bend", label: "Refractive index (water is 1.333)", step: 0.01 },
];

function liquidPart(fluids: Fluids) {
  const liquid = () => fluids.atHand;
  const own = () => fluids.liquids.custom.some(({ id }) => id === liquid().id);
  return (
    <div class="dsm-fluids-liquid">
      {chips(
        "Drag in the tank to",
        () => fluids.liquids.drag,
        [
          {
            value: "push",
            label: fluids.cc.is3dProduct() ? "Turn the graph" : "Push",
          },
          { value: "place", label: "Place a liquid" },
        ],
        (drag) => fluids.setLiquids({ drag })
      )}
      <p class="dsm-fluids-hint">
        {() =>
          fluids.placing
            ? "Drag in the tank to pour this one in beside what is there; hold still to go on pouring. Heavy ones sink and light ones float. Oil, mercury and lava keep apart from water; the others mix."
            : "This one fills the whole tank."
        }
      </p>
      {chips(
        "Liquid",
        () => liquid().id,
        LIQUIDS.map(({ id, name }) => ({ value: id, label: name })),
        (id) => fluids.take(id)
      )}
      <div class="dsm-fluids-chip-row dsm-fluids-own">
        <For each={() => fluids.liquids.custom} key={({ id }: Liquid) => id}>
          {(getOwn: () => Liquid) => (
            <span
              role="button"
              tabIndex={0}
              data-value={() => getOwn().id}
              class={() => ({
                "dsm-fluids-chip": true,
                "dsm-fluids-chip-selected": liquid().id === getOwn().id,
              })}
              onTap={() => fluids.take(getOwn().id)}
            >
              {() => getOwn().name}
            </span>
          )}
        </For>
        <span
          role="button"
          tabIndex={0}
          class="dsm-fluids-chip dsm-fluids-new-liquid"
          onTap={() => fluids.newLiquid()}
        >
          + New liquid
        </span>
      </div>
      <p class="dsm-fluids-hint">{() => aboutLiquid(liquid())}</p>
      <If predicate={own}>
        {() => (
          <div class="dsm-fluids-editor">
            <label>
              Name
              <input
                type="text"
                maxlength="40"
                data-key="name"
                value={() => liquid().name}
                onChange={(e: Event) =>
                  fluids.changeLiquid(liquid().id, {
                    name:
                      (e.target as HTMLInputElement).value.trim() ||
                      liquid().name,
                  })
                }
              />
            </label>
            <label>
              Colour
              <input
                type="color"
                data-key="colour"
                value={() => liquid().colour}
                onInput={(e: Event) =>
                  fluids.changeLiquid(liquid().id, {
                    colour: (e.target as HTMLInputElement).value,
                  })
                }
              />
            </label>
            {MEASURES.map(({ key, label, step }) => (
              <label>
                {label}
                <input
                  type="number"
                  min="0"
                  step={String(step)}
                  data-key={key}
                  value={() => String(liquid()[key])}
                  onChange={(e: Event) => {
                    const input = e.target as HTMLInputElement;
                    const typed = parseFloat(input.value);
                    const value = Number.isFinite(typed)
                      ? within(key, typed)
                      : liquid()[key];
                    input.value = String(value);
                    fluids.changeLiquid(liquid().id, { [key]: value });
                  }}
                />
              </label>
            ))}
            <label>
              Mixes with water
              <input
                type="checkbox"
                data-key="mixes"
                checked={() => liquid().apart !== true}
                onChange={(e: Event) =>
                  fluids.changeLiquid(liquid().id, {
                    apart: !(e.target as HTMLInputElement).checked,
                  })
                }
              />
            </label>
            <Button
              color="light-gray"
              class="dsm-fluids-drop-liquid"
              onTap={() => fluids.dropLiquid(liquid().id)}
            >
              Delete this liquid
            </Button>
          </div>
        )}
      </If>
      {chips(
        "Gravity",
        () => fluids.liquids.gravity,
        GRAVITIES.map(({ id, label }) => ({ value: id, label })),
        (gravity) => fluids.setLiquids({ gravity })
      )}
      {chips(
        "The tank stands for one this wide",
        () => String(fluids.liquids.times),
        SIZES.map(({ times, label }) => ({ value: String(times), label })),
        (times) => fluids.setLiquids({ times: Number(times) })
      )}
      <p class="dsm-fluids-hint">
        So much water moves as slowly as it truly would: a wave takes ten times
        as long to cross a tank a hundred times as wide. It costs no more.
      </p>
    </div>
  );
}

function aboutLiquid({ viscosity, density }: Liquid) {
  const times = viscosity / 1.002;
  const thick =
    times > 1.5
      ? `${Number(times.toPrecision(2)).toLocaleString("en")} times as thick as water`
      : times < 0.67
        ? "Thinner than water"
        : "As thin as water";
  return `${thick}, and ${(density / 998).toFixed(2)} times as heavy. How it moves goes by the one over the other.`;
}

function readout({ water }: Fluids) {
  const { speed } = water;
  const pace =
    speed === 1 ? "in real time" : `${Math.round(1 / speed)} times slowed down`;
  const drawing = `Drawing takes ${water.frameCost.toFixed(1)} ms a frame.`;
  return `${water.time.toFixed(2)} s of water, ${pace}. ${drawing}`;
}

function chips<T extends string>(
  label: string,
  value: () => T | undefined,
  choices: readonly { value: T; label: string }[],
  choose: (value: T) => void
) {
  return (
    <div class="dsm-fluids-chips" role="group" aria-label={label}>
      <div class="dsm-fluids-label">{label}</div>
      <div class="dsm-fluids-chip-row">
        {choices.map((choice) => (
          <span
            role="button"
            tabIndex={0}
            data-value={choice.value}
            class={() => ({
              "dsm-fluids-chip": true,
              "dsm-fluids-chip-selected": value() === choice.value,
            })}
            aria-pressed={() => (value() === choice.value ? "true" : "false")}
            onTap={() => choose(choice.value)}
          >
            {choice.label}
          </span>
        ))}
      </div>
    </div>
  );
}

export function FluidsPanelFunc(fluids: Fluids) {
  return <FluidsPanel fluids={() => fluids} />;
}
