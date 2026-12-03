/** SPEC.md §20.2 */
export const CLUSTERS = [{ id: "gva", name: "Genève et environs", home_iata: "GVA" }];

export const CLUSTER_AIRPORTS = ["GVA", "LYS", "BSL", "ZRH", "MXP", "TRN", "BRN"].map((iata) => ({
  cluster_id: "gva",
  iata,
}));

/**
 * SPEC.md §20.3 : durées APPROXIMATIVES reprises telles quelles de la spec, à confirmer avant la prod.
 * price_cents = null → estimation au km dans le moteur, signalée « estimation » dans l'interface.
 */
const LINKS: [to: string, mode: "train" | "bus" | "car" | "shuttle", durationMin: number][] = [
  ["LYS", "bus", 120],
  ["LYS", "car", 120],
  ["ZRH", "train", 165],
  ["BSL", "train", 180], // train + bus
  ["MXP", "train", 240], // via Milan
  ["MXP", "car", 240],
  ["TRN", "car", 180],
  ["BRN", "train", 120],
];

export const GROUND_LINKS = LINKS.flatMap(([to, mode, duration_min]) => [
  { from_code: "GVA", to_code: to, mode, duration_min, price_cents: null, currency: "CHF", source: "seed" },
  { from_code: to, to_code: "GVA", mode, duration_min, price_cents: null, currency: "CHF", source: "seed" },
]);
