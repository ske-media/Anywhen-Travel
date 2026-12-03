/** Critères minimisés par la recherche (§9.9) : coût, durée, inconfort (escales en phase 1). */
export interface Criteria {
  cost: number;
  duration: number;
  discomfort: number;
}

/** `a` domine `b` s'il est au moins aussi bon sur tous les critères (égalité comprise : doublon inutile). */
export function dominates(a: Criteria, b: Criteria): boolean {
  return a.cost <= b.cost && a.duration <= b.duration && a.discomfort <= b.discomfort;
}

export function isDominated(candidate: Criteria, bag: readonly Criteria[]): boolean {
  for (const b of bag) if (dominates(b, candidate)) return true;
  return false;
}

/** Ajoute `candidate` à l'ensemble de Pareto et retire ceux qu'il domine. Renvoie false s'il est lui-même dominé. */
export function insertAndPrune<T extends Criteria>(bag: T[], candidate: T, onRemove?: (removed: T) => void): boolean {
  if (isDominated(candidate, bag)) return false;
  let w = 0;
  for (let i = 0; i < bag.length; i++) {
    const b = bag[i] as T;
    if (!dominates(candidate, b)) bag[w++] = b;
    else onRemove?.(b);
  }
  bag.length = w;
  bag.push(candidate);
  return true;
}
