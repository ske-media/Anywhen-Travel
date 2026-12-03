import { insertAndPrune, type Criteria } from "./pareto";

export interface Label<P> extends Criteria {
  node: string;
  /** Priorité : coût + borne inférieure restante + α·durée. */
  f: number;
  parent: Label<P> | null;
  via: P | null;
  /** Retiré de son ensemble de Pareto après coup : ignoré à la sortie de la file. */
  dead?: boolean;
}

export interface EdgeOut<P> {
  to: string;
  cost: number;
  duration: number;
  discomfort: number;
  payload: P;
}

export interface LabelSearchInput<P> {
  source: string;
  sink: string;
  /** Arêtes sortantes déjà filtrées par les contraintes (elles peuvent dépendre du label). */
  outgoing: (label: Label<P>) => Iterable<EdgeOut<P>>;
  /** Coût minimal connu du nœud jusqu'au puits ; Infinity = puits inatteignable. 0 désactive l'élagage. */
  lowerBound: (node: string) => number;
  maxExpansions: number;
  /** Nombre de résultats gardés avant re-classement. */
  k: number;
  /** Poids de la durée (centimes par minute) dans la priorité. */
  alpha?: number;
  /** Budget : un label plus cher est abandonné. */
  maxCost?: number;
}

export interface LabelSearchOutput<P> {
  /** Labels arrivés au puits, par coût croissant, K au maximum. */
  results: Label<P>[];
  expansions: number;
  pruned: number;
  truncated: boolean;
}

class MinHeap<T extends { f: number }> {
  private a: T[] = [];
  get size() {
    return this.a.length;
  }
  push(x: T) {
    const a = this.a;
    a.push(x);
    let i = a.length - 1;
    while (i > 0) {
      const p = (i - 1) >> 1;
      if ((a[p] as T).f <= x.f) break;
      a[i] = a[p] as T;
      i = p;
    }
    a[i] = x;
  }
  pop(): T | undefined {
    const a = this.a;
    const top = a[0];
    const last = a.pop();
    if (a.length && last) {
      let i = 0;
      const n = a.length;
      for (;;) {
        let c = 2 * i + 1;
        if (c >= n) break;
        if (c + 1 < n && (a[c + 1] as T).f < (a[c] as T).f) c++;
        if ((a[c] as T).f >= last.f) break;
        a[i] = a[c] as T;
        i = c;
      }
      a[i] = last;
    }
    return top;
  }
}

/**
 * Recherche multi-critères par étiquettes (label-setting, §9.9) : ensembles de Pareto par nœud,
 * élagage par borne inférieure dès que K résultats sont connus.
 */
export function labelSearch<P>(input: LabelSearchInput<P>): LabelSearchOutput<P> {
  const { source, sink, outgoing, lowerBound, maxExpansions, k } = input;
  const alpha = input.alpha ?? 0;
  const maxCost = input.maxCost ?? Infinity;
  const frontier = new MinHeap<Label<P>>();
  const bags = new Map<string, Label<P>[]>();
  const results: Label<P>[] = [];
  let expansions = 0;
  let pruned = 0;
  let truncated = false;

  frontier.push({ node: source, cost: 0, duration: 0, discomfort: 0, f: lowerBound(source), parent: null, via: null });

  const kill = (l: Label<P>) => {
    l.dead = true;
  };
  const worstKept = () => (results.length >= k ? (results[k - 1] as Label<P>).cost : Infinity);

  while (frontier.size > 0) {
    if (expansions >= maxExpansions) {
      truncated = true;
      break;
    }
    const L = frontier.pop() as Label<P>;
    if (L.dead) continue;
    if (L.node === sink) {
      // Insertion triée par coût, K gardés.
      let i = results.length;
      while (i > 0 && (results[i - 1] as Label<P>).cost > L.cost) i--;
      if (i < k) {
        results.splice(i, 0, L);
        if (results.length > k) results.pop();
      }
      continue;
    }
    if (L.cost + lowerBound(L.node) > worstKept()) {
      pruned++;
      continue;
    }
    expansions++;
    for (const e of outgoing(L)) {
      const cost = L.cost + e.cost;
      if (cost > maxCost) continue;
      const lb = lowerBound(e.to);
      if (lb === Infinity || cost + lb > worstKept()) {
        pruned++;
        continue;
      }
      const duration = L.duration + e.duration;
      const next: Label<P> = {
        node: e.to,
        cost,
        duration,
        discomfort: L.discomfort + e.discomfort,
        f: cost + lb + alpha * duration,
        parent: L,
        via: e.payload,
      };
      if (e.to !== sink) {
        let bag = bags.get(e.to);
        if (!bag) bags.set(e.to, (bag = []));
        if (!insertAndPrune(bag, next, kill)) continue;
      }
      frontier.push(next);
    }
  }
  return { results, expansions, pruned, truncated };
}

/** Chemin (charges utiles des arêtes) de la source jusqu'au label. */
export function pathOf<P>(label: Label<P>): P[] {
  const out: P[] = [];
  for (let l: Label<P> | null = label; l && l.via !== null; l = l.parent) out.push(l.via);
  return out.reverse();
}
