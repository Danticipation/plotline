/** Materials waiting for a specific billboard texture key (plant id / URL). */
export class KeyedMaterialWaits<T> {
  private readonly byKey = new Map<string, Set<T>>();

  add(key: string, item: T): void {
    let set = this.byKey.get(key);
    if (!set) {
      set = new Set();
      this.byKey.set(key, set);
    }
    set.add(item);
  }

  resolve(key: string, apply: (item: T) => void): void {
    const set = this.byKey.get(key);
    if (!set) return;
    for (const item of set) apply(item);
    this.byKey.delete(key);
  }

  clear(): void {
    this.byKey.clear();
  }

  /** Apply to pending materials without removing them (e.g. unbind a disposed map mid-fallthrough). */
  forEach(key: string, apply: (item: T) => void): void {
    const set = this.byKey.get(key);
    if (!set) return;
    for (const item of set) apply(item);
  }

  /** Drop pending materials for a key, optionally clearing state before the load retry. */
  discard(key: string, cleanup?: (item: T) => void): void {
    const set = this.byKey.get(key);
    if (!set) return;
    if (cleanup) {
      for (const item of set) cleanup(item);
    }
    this.byKey.delete(key);
  }

  pendingCount(key: string): number {
    return this.byKey.get(key)?.size ?? 0;
  }
}