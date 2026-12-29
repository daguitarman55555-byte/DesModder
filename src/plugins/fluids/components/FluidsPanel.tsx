import type Fluids from "..";
import { TABS } from "..";
import { Component, jsx } from "#DCGView";
import { Button, If, IfElse, SegmentedControl, SwitchUnion } from "#components";
import { format } from "#i18n";
import { SPEEDS } from "../water/Player";
import { SCENES, sceneOf } from "../water/scenes";
import type { Detail } from "../water/WaterSession";
import "./FluidsPanel.less";

const SPEED_NAMES = ["Real time", "1/2", "1/4", "1/8", "1/16", "1/32", "1/64"];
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
  if (fluids.cc.is3dProduct())
    return (
      <p class="dsm-fluids-hint">
        This runs on the 2D graphing calculator and on geometry, not in 3D yet.
      </p>
    );
  const config = () => water.config;
  return (
    <div class="dsm-fluids-water">
      {chips(
        "Scene",
        () => (water.running ? config().scene : undefined),
        SCENES.map(({ id, label }) => ({ value: id, label })),
        (scene) => water.start(scene)
      )}
      <p class="dsm-fluids-hint dsm-fluids-about">
        {() =>
          water.running
            ? `${sceneOf(config().scene).about} Drag in the tank to push the water.`
            : "Pick a scene to fill the tank. It stands on your graph, and the water bends what is behind it."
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
          ...SPEEDS.map((speed, i) => ({
            value: String(speed),
            label: SPEED_NAMES[i],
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
