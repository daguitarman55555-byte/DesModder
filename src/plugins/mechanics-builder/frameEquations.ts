/**
 * The equations of bars and joints: the length of each bar as a condition on the places of its joints,
 * and Newton's law for each joint with the bars' pulls in it.
 */
import { axleEnd, isStuffed, type FrameBar } from "../../mechanics";
import { barsAt, jointNames } from "./frameModel";
import { namesOf } from "./model";
import type { Simulation } from "./Simulation";

/** more joints than this that move are not written out */
const MOST = 12;
const add = (terms: string[]) =>
  terms.filter(Boolean).join("+").replace(/\+-/g, "-") || "0";

/** lines of LaTeX; one that begins with # is a heading, and with ' a sentence */
export function frameEquations(sim: Simulation): string[] {
  const { joints, bars, comps } = sim.machine;
  const loose = joints.filter((j) => j.hold !== "pin");
  if (!loose.length) return [];
  const out = ["#Bars and joints"];
  if (loose.length > MOST)
    return [...out, `'It has ${loose.length} joints that move: too many to write out.`]; // prettier-ignore
  const names = jointNames(joints);
  const label = (id: string) => {
    const [a, n] = names.get(id)!;
    return a + (n || "");
  };
  const pair = (c: FrameBar) => label(c.a) + label(c.b);
  const at = (q: "x" | "y", id: string, dots = "") =>
    `${dots ? `\\${dots}{${q}}` : q}_{${label(id)}}`;
  const held = (id: string) =>
    joints.some((j) => j.id === id && j.hold === "pin");
  const one = (c: FrameBar) => c.type !== "cord" && c.type !== "beam";
  const long = (c: FrameBar) =>
    c.type === "coil" ? `d_{${pair(c)}}` : `\\ell_{${pair(c)}}`;
  const far = (c: FrameBar) =>
    `\\left(${at("x", c.b)}-${at("x", c.a)}\\right)^{2}+\\left(${at("y", c.b)}-${at("y", c.a)}\\right)^{2}`;
  const whole = bars.filter(one);

  if (whole.length) out.push("'Every bar keeps its length:");
  for (const c of whole) out.push(`${far(c)}=${long(c)}^{2}`);
  for (const c of whole) {
    const [p, L] = [pair(c), long(c)];
    if (c.type === "coil")
      out.push(
        `S_{${p}}=k_{${p}}\\left(d_{${p}}-s_{${p}}\\right)${c.props.c ? `+c_{${p}}\\dot{d}_{${p}}` : ""}`
      );
    if (c.type === "ram")
      out.push(`${L}=L_{${p}}\\left(1+${c.props.A / 100}\\sin\\left(2\\pi\\cdot ${c.props.f}t${c.props.ph ? `+${c.props.ph}^{\\circ}` : ""}\\right)\\right)`); // prettier-ignore
  }
  if (whole.some((c) => c.type === "coil"))
    out.push(
      "'A coil spring has no such length: d is how long it is now and s how long at rest."
    );
  const bent = bars.filter((c) => !one(c));
  if (bent.length)
    out.push(
      `'${bent.map(pair).join(", ")}: worked out as many short bars, each with the same equations. F is what it pulls its end with.`
    );
  if (bent.some((c) => c.type === "beam"))
    out.push("'A beam turns back by how much it is bent:", "M=EI\\kappa");

  // Newton for each joint
  out.push(
    `'Newton’s law for each joint that moves${[
      whole.length ? "S is the pull in a bar" : "",
      loose.some((j) => j.hold === "slide") ? "R the push of a rail" : "",
    ]
      .filter(Boolean)
      .map((t, i) => (i ? `, ${t}` : `. ${t}`))
      .join("")}:`
  );
  const motorOf = (c: FrameBar) => comps.find((m) => m.drives === c.id);
  const turned = (c: FrameBar) => c.type === "crank" || motorOf(c);
  for (const j of loose) {
    const mine = barsAt(sim.machine, j.id);
    const heavy = mine.filter((c) => one(c) && isStuffed(c));
    const own = j.props.m > 0 ? `m_{${label(j.id)}}` : "";
    const share = (k: string) =>
      add([own, ...heavy.map((c) => `\\frac{${k[0]}}{${k[1]}}m_{${pair(c)}}`)]);
    const several = (own ? 1 : 0) + heavy.length > 1;
    const wrap = (s: string) => (several ? `\\left(${s}\\right)` : s);
    for (const q of ["x", "y"] as const) {
      const left = add([
        share("13") === "0" ? "" : `${wrap(share("13"))}${at(q, j.id, "ddot")}`,
        ...heavy.flatMap((c) => {
          const o = c.a === j.id ? c.b : c.a;
          return held(o)
            ? []
            : [`\\frac{1}{6}m_{${pair(c)}}${at(q, o, "ddot")}`];
        }),
      ]);
      const right = add([
        ...mine.map((c) => {
          const o = c.a === j.id ? c.b : c.a;
          return one(c)
            ? `S_{${pair(c)}}\\frac{${at(q, o)}-${at(q, j.id)}}{${long(c)}}`
            : `F_{${pair(c)}${q}}`;
        }),
        ...mine.filter(turned).map((c) => {
          // a couple across the bar: + where this end is the one that goes ahead
          const o = c.a === j.id ? c.b : c.a;
          const p = q === "x" ? "y" : "x";
          const arm = q === "x" ? `${at(p, o)}-${at(p, j.id)}` : `${at(p, j.id)}-${at(p, o)}`; // prettier-ignore
          return `\\frac{M_{${pair(c)}}\\left(${arm}\\right)}{${long(c)}^{2}}`;
        }),
        j.hold === "slide" ? railed(q, j.props.ang, label(j.id)) : "",
        q === "y" && share("12") !== "0" ? `-${wrap(share("12"))}g` : "",
      ]);
      out.push(`${left}=${right}`);
    }
    if (j.hold === "slide") {
      const { ang } = j.props;
      if (ang === 0) out.push(`${at("y", j.id)}=\\text{constant}`);
      else if (Math.abs(ang) === 90) out.push(`${at("x", j.id)}=\\text{constant}`); // prettier-ignore
      else out.push(`${at("y", j.id)}\\cos ${ang}^{\\circ}-${at("x", j.id)}\\sin ${ang}^{\\circ}=\\text{constant}`.replace("--", "+")); // prettier-ignore
    }
  }
  const circuit = namesOf(comps);
  for (const c of bars) {
    const m = motorOf(c);
    const p = pair(c);
    if (m) {
      const [a, n] = circuit.get(m.id)!;
      out.push(
        `'Motor ${n} turns ${axleEnd(c, joints) === 1 ? label(c.a) : label(c.b)} about its pin, by its current:`,
        `M_{${p}}=${m.props.ratio === 1 ? "" : m.props.ratio}K_{${a}${n}}I_{${a}${n}}`
      );
    } else if (c.type === "crank")
      out.push(
        `'The motor of ${p} has as much torque as it takes to keep its speed, up to ${c.props.T} N·m:`,
        `\\omega_{${p}}\\approx 2\\pi\\cdot ${c.props.rps}`
      );
  }
  const stiff = joints.filter(
    (j) =>
      j.stiff && barsAt(sim.machine, j.id).some((c) => one(c) && isStuffed(c))
  );
  if (stiff.length)
    out.push(
      `'At ${stiff.map((j) => label(j.id)).join(", ")} the bars keep their angles. For that each bends a little, and turns its ends with 3EI/ℓ for each radian.`
    );
  return out;
}

/** the push of a rail across itself, along x or y */
function railed(q: "x" | "y", ang: number, name: string) {
  const R = `R_{${name}}`;
  if (ang === 0) return q === "y" ? R : "";
  if (Math.abs(ang) === 90) return q === "x" ? (ang > 0 ? `-${R}` : R) : "";
  return q === "x"
    ? `-${R}\\sin\\left(${ang}^{\\circ}\\right)`
    : `${R}\\cos\\left(${ang}^{\\circ}\\right)`;
}
