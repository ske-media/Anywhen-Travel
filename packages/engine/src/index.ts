// Moteur pur (SPEC.md §9) : aucune E/S, aucune horloge implicite. Phase 1 : mode « known », leviers L01, L02, L04.
export * from "./freshness";
export * from "./deal";
export * from "./ground";
export type * from "./snapshot";
export * from "./search";
export * from "./dealScore";
export * from "./pareto";
export * from "./labelSearch";
export * from "./mmr";
export { stableHash, formatChf, formatDurationFr } from "./util";
