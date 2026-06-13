import { EntityId, ComponentType } from './types';
import { ComponentStore } from './ComponentStore';

/**
 * World
 *
 * Central registry for all entities and their components.
 *
 * - `createEntity()`    — allocates a new unique EntityId
 * - `addComponent()`    — attaches a component value to an entity
 * - `getComponent()`    — reads a component value from an entity
 * - `query()`           — iterates all [EntityId, T] pairs for a component type
 * - `destroyEntity()`   — removes all components belonging to an entity
 */
export class World {
  private nextId: EntityId = 0;
  private readonly store = new ComponentStore();

  /** Allocate and return a new unique entity identifier. */
  createEntity(): EntityId {
    return this.nextId++;
  }

  /** Attach (or overwrite) a component value on an entity. */
  addComponent<T>(id: EntityId, type: ComponentType<T>, value: T): void {
    this.store.set(id, type, value);
  }

  /** Return the component value for an entity, or `undefined` if absent. */
  getComponent<T>(id: EntityId, type: ComponentType<T>): T | undefined {
    return this.store.get(id, type);
  }

  /**
   * Return an iterable of `[EntityId, T]` pairs for all entities that
   * have the given component type. Suitable for use in `for…of` loops.
   *
   * @example
   *   for (const [id, ai] of world.query(AIComponent)) { … }
   */
  query<T>(type: ComponentType<T>): Iterable<[EntityId, T]> {
    return this.store.entries(type);
  }

  /**
   * Remove all components belonging to the given entity, effectively
   * reclaiming it from every component bucket.
   */
  destroyEntity(id: EntityId): void {
    this.store.deleteAll(id);
  }
}
