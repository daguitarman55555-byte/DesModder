/**
 * The charges' field lines as Desmos traces them itself, for a graph opened
 * where the extension is not.
 *
 * With it, the plugin traces them finely (`charge-lines.ts`) and writes them
 * into two lists; without it nobody would, and dragging a charge left its old
 * lines behind. So the scene carries both, and one row says which is drawn:
 * `NATIVE_ON` is 1 in the graph, and the plugin hands the calculator 0 for it
 * while it runs (`nativeSwitch.ts`). Off, the lists here are two points long,
 * so they cost a drag nothing (Rafael: "only without the extension").
 *
 * Lines are traced out of one sign only, the one with more charge. The net
 * flux at infinity has that sign, so no line comes in from there: each one
 * that ends on the other sign began on this, and is drawn once.
 */
import { LISTS } from "./point-charges";
import type { SceneItem } from "./types";

const R = String.raw;

/** The key of the row that is the switch, and what it says in the graph. */
export const NATIVE_ON = {
  key: "nativelines",
  name: "n_{linesvt}",
  latex: "n_{linesvt}=1",
  /** What the plugin has the calculator read instead. */
  off: "n_{linesvt}=0",
  /** The key of the row that draws the lines, which then draws nothing. */
  drawn: "lines1",
} as const;

/** The points all lines share: under Desmos's 10,000 a list. */
const POINTS = 9900;
/** Lines in all, and the most steps one may take, when there are few. */
const LINES = 80;
const STEPS = 220;
/** As `charge-lines.ts` has it: ten lines a unit charge. */
const PER_UNIT = 10;

export function nativeChargeLines(
  radius: string,
  style: Partial<SceneItem>
): SceneItem[] {
  const { q, x, y } = LISTS;
  const row = (key: string, latex: string): SceneItem => ({
    key: `native${key}`,
    latex,
    hidden: true,
  });
  const far = R`\sqrt{\left(x-${x}\right)^{2}+\left(y-${y}\right)^{2}}`;
  return [
    { key: NATIVE_ON.key, latex: NATIVE_ON.latex, hidden: true },
    // The sign traced from, and how much of it each charge has.
    row(
      "sign",
      R`g_{nvt}=\left\{\operatorname{total}\left(${q}\right)<0:-1,1\right\}`
    ),
    row("weight", R`W_{nvt}=\max\left(0,g_{nvt}${q}\right)`),
    // Whole lines round each charge, in proportion to it.
    row(
      "count",
      R`M_{nvt}=\left\{n_{linesvt}s_{lines}=1:\operatorname{round}\left(W_{nvt}\min\left(${PER_UNIT},\frac{${LINES}}{\max\left(0.1,\operatorname{total}\left(W_{nvt}\right)\right)}\right)\right),0\right\}`
    ),
    row(
      "upto",
      R`S_{nvt}=\left[\operatorname{total}\left(M_{nvt}\left[1...i\right]\right)\operatorname{for}i=\left[1...\operatorname{length}\left(M_{nvt}\right)\right]\right]`
    ),
    // Each line's charge, and its angle round it.
    row(
      "each",
      R`J_{nvt}=\left[1...\min\left(${LINES},\operatorname{total}\left(M_{nvt}\right)\right)\right]`
    ),
    row(
      "from",
      R`I_{nvt}=\left[1+\operatorname{total}\left(\left\{S_{nvt}<j:1,0\right\}\right)\operatorname{for}j=J_{nvt}\right]`
    ),
    row(
      "angle",
      R`T_{nvt}=\frac{2\pi\left(J_{nvt}-S_{nvt}\left[I_{nvt}\right]-0.5\right)}{M_{nvt}\left[I_{nvt}\right]}`
    ),
    row(
      "start",
      R`Z_{nvt}=\left(${x}\left[I_{nvt}\right]+${radius}\cos\left(T_{nvt}\right),${y}\left[I_{nvt}\right]+${radius}\sin\left(T_{nvt}\right)\right)`
    ),
    // Midpoint steps along E, short by a charge and long far out; none once
    // the line has arrived in one.
    row(
      "unit",
      R`u_{nvt}\left(v\right)=\frac{g_{nvt}v}{\sqrt{v.x^{2}+v.y^{2}}}`
    ),
    row(
      "field",
      R`f_{nvt}\left(x,y,r\right)=\left(\operatorname{total}\left(\frac{${q}\left(x-${x}\right)}{r^{3}}\right),\operatorname{total}\left(\frac{${q}\left(y-${y}\right)}{r^{3}}\right)\right)`
    ),
    row(
      "at",
      R`e_{nvt}\left(x,y\right)=u_{nvt}\left(f_{nvt}\left(x,y,${far}\right)\right)`
    ),
    row(
      "length",
      R`h_{nvt}\left(d\right)=\left\{d<0.97\cdot${radius}:0,\min\left(0.12d+0.02,0.35+0.35\max\left(0,d-9\right)\right)\right\}`
    ),
    row("half", R`a_{nvt}\left(v,w,h\right)=v+he_{nvt}\left(w.x,w.y\right)`),
    row(
      "midpoint",
      R`b_{nvt}\left(v,r,h\right)=a_{nvt}\left(v,v+0.5hu_{nvt}\left(f_{nvt}\left(v.x,v.y,r\right)\right),h\right)`
    ),
    row(
      "near",
      R`c_{nvt}\left(v,r\right)=b_{nvt}\left(v,r,h_{nvt}\left(\min\left(r\right)\right)\right)`
    ),
    row(
      "step",
      R`d_{nvt}\left(v\right)=c_{nvt}\left(v,${far.replace(/\bx-/, "v.x-").replace(/\by-/, "v.y-")}\right)`
    ),
    row(
      "point",
      R`p_{nvt}\left(n,j\right)=\left\{n=0:Z_{nvt}\left[j\right],d_{nvt}\left(p_{nvt}\left(n-1,j\right)\right)\right\}`
    ),
    // A line by the axis loops far out and has a long way home: at 120 steps
    // it stopped short of the charge. Few lines may take more each.
    row(
      "steps",
      R`k_{nvt}=\min\left(${STEPS},\operatorname{floor}\left(\frac{${POINTS}}{\max\left(1,\operatorname{length}\left(J_{nvt}\right)\right)}\right)-2\right)`
    ),
    {
      ...style,
      key: "lines1",
      // Naming the switch is what keeps the window from listing a second
      // "Field lines" box beside it; the lists are already empty when off.
      latex: R`\left[\left\{n\le k_{nvt}:p_{nvt}\left(n,j\right)\right\}\operatorname{for}n=\left[0...k_{nvt}+1\right],j=J_{nvt}\left[M_{nvt}\left[I_{nvt}\right]>0\right]\right]\left\{s_{lines}=1\right\}`,
    },
  ];
}
