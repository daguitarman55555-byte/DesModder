import { ConfigItem } from "#plugins/index.ts";

export const configList = [
  {
    type: "boolean",
    key: "variableSubscripts",
    default: true,
  },
  {
    type: "boolean",
    key: "deltaNames",
    default: true,
  },
] satisfies readonly ConfigItem[];

export interface Config {
  /** a_n sequences, c_3 list entries, J_n(x) and the other families. */
  variableSubscripts: boolean;
  /** ΔT and Δσ as one name. */
  deltaNames: boolean;
}
