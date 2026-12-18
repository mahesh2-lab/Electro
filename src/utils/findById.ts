// Canvas rows subscribe independently to store collections. Cache an id index
// per immutable collection snapshot so each row lookup is O(1), not a repeated
// linear scan of the entire parts/wires/notes array.
const collectionIndexes = new WeakMap<object, Map<string, unknown>>();
const idSets = new WeakMap<object, Set<string>>();

export function findById<T extends { id: string }>(
  items: readonly T[],
  id: string
): T | undefined {
  let index = collectionIndexes.get(items);
  if (!index) {
    index = new Map(items.map((item) => [item.id, item]));
    collectionIndexes.set(items, index);
  }
  return index.get(id) as T | undefined;
}

export function hasId(ids: readonly string[], id: string): boolean {
  let index = idSets.get(ids);
  if (!index) {
    index = new Set(ids);
    idSets.set(ids, index);
  }
  return index.has(id);
}

const idsByCollection = new WeakMap<readonly { id: string }[], string[]>();

export function collectionIds(items: readonly { id: string }[]): string[] {
  const cached = idsByCollection.get(items);
  if (cached) return cached;
  const ids = items.map(item => item.id);
  idsByCollection.set(items, ids);
  return ids;
}
