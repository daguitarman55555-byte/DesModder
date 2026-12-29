/**
 * Machines made of parts: their Lagrangian and every equation that follows from it, a compiled program
 * that moves them, contacts and friction, and what things are made of.
 *
 * It belongs to no plugin and knows nothing of Desmos. The mechanics builder's mock-up
 * (docs/mockups/mechanics-builder) is built from these same files, so its checks hold for both.
 */
export * from "./engine";
export * from "./program";
export * as DD from "./dd";
export * from "./contact";
export * from "./stiff";
export * from "./pulley";
export * from "./gears";
export * from "./curve";
export * from "./circuit";
export * from "./frame";
export * from "./frames";
export * from "./frame-rows";
export * from "./circuit-rows";
export * as Matter from "./matter";
export * from "./desmos-rows";
