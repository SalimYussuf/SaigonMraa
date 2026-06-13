import { EntityId, ComponentType } from './types';

/**
 * ComponentStore
 *
 * Maintains a separate `Map<EntityId, T>` for every component type.
 * The outer map is keyed by `ComponentType<any>` (a branded symbol),
 * so each component kind gets its own isolated storage bucket.
 */
export class ComponentStore {
  private readonly store = new Map<ComponentType<any>, Map<EntityId, any>>();

  /** Return (or lazily create) the inner map for a given component type. */
  private bucket<T>(type: ComponentType<T>): Map<EntityId, T> {
    let map = this.store.get(type) as Map<EntityId, T> | undefined;
    if (!map) {
      map = new Map<EntityId, T>();
      this.store.set(type, map);
    }
    return map;
  }

  /** Store a component value for an entity. */
  set<T>(id: EntityId, type: ComponentType<T>, value: T): void {
    this.bucket(type).set(id, value);
  }

  /** Retrieve the component value for an entity, or `undefined` if absent. */
  get<T>(id: EntityId, type: ComponentType<T>): T | undefined {
    return this.bucket(type).get(id);
  }

  /** Remove one component type from a single entity. */
  delete<T>(id: EntityId, type: ComponentType<T>): void {
    this.bucket(type).delete(id);
  }

  /** Remove ALL component types for the given entity (used on entity destruction). */
  deleteAll(id: EntityId): void {
    for (const map of this.store.values()) {
      map.delete(id);
    }
  }

  /**
   * Iterate over all `[EntityId, T]` pairs for a given component type.
   * Returns an empty iterable if no entity has the component.
   */
  entries<T>(type: ComponentType<T>): Iterable<[EntityId, T]> {
    return this.bucket(type).entries();
  }
}
