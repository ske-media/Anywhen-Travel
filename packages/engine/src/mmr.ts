import { ENGINE } from "@anywhen/config";

export interface MmrItem {
  /** Pertinence normalisée 0-1. */
  relevance: number;
  destCity: string;
  mainCarrier: string;
  departDay: number;
  returnDay: number | null;
}

/** §9.10 : « trop proche » = même destination + même compagnie principale + dates à ± 2 jours. */
export function similarity(a: MmrItem, b: MmrItem, windowDays: number = ENGINE.mmrDateWindowDays): number {
  if (a.destCity !== b.destCity || a.mainCarrier !== b.mainCarrier) return 0;
  if (Math.abs(a.departDay - b.departDay) > windowDays) return 0;
  if (a.returnDay !== null && b.returnDay !== null && Math.abs(a.returnDay - b.returnDay) > windowDays) return 0;
  return 1;
}

/**
 * Re-classement MMR (maximal marginal relevance) : à chaque tour, on prend l'élément qui maximise
 * λ·pertinence − (1−λ)·similarité max avec ceux déjà retenus. Renvoie les index, dans l'ordre retenu.
 */
export function mmrOrder(items: readonly MmrItem[], limit: number, lambda: number = ENGINE.mmrLambda): number[] {
  const n = items.length;
  const remaining = new Set<number>(items.map((_, i) => i));
  const maxSim = new Array<number>(n).fill(0);
  const order: number[] = [];
  while (order.length < limit && remaining.size > 0) {
    let best = -1;
    let bestScore = -Infinity;
    for (const i of remaining) {
      const score = lambda * (items[i] as MmrItem).relevance - (1 - lambda) * (maxSim[i] as number);
      if (score > bestScore || (score === bestScore && i < best)) {
        bestScore = score;
        best = i;
      }
    }
    remaining.delete(best);
    order.push(best);
    const chosen = items[best] as MmrItem;
    for (const i of remaining) {
      const s = similarity(chosen, items[i] as MmrItem);
      if (s > (maxSim[i] as number)) maxSim[i] = s;
    }
  }
  return order;
}
