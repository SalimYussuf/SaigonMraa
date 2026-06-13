/**
 * ECS core type definitions.
 *
 * EntityId  — unique auto-incremented number assigned to every entity
 * ComponentType<T> — branded symbol used as a key into ComponentStore
 * System    — interface all ECS systems must implement
 */

// ---------------------------------------------------------------------------
// EntityId
// ---------------------------------------------------------------------------

/** Unique identifier for an entity. Assigned by World.createEntity(). */
export type EntityId = number;

// ---------------------------------------------------------------------------
// ComponentType<T>
// ---------------------------------------------------------------------------

/**
 * A branded symbol that carries the component's data type at compile time.
 * Using a branded type prevents accidentally using an unrelated symbol as a
 * component key, while still erasing to a plain symbol at runtime.
 *
 * Example:
 *   const HealthComponent = defineComponent<HealthData>();
 *   world.addComponent(id, HealthComponent, { health: 100, maxHealth: 100 });
 */
export type ComponentType<T> = symbol & { readonly __component: T };

/**
 * Factory that creates a new, unique ComponentType<T>.
 * Call once per component kind at module level.
 *
 * @example
 *   export const HealthComponent = defineComponent<HealthData>();
 */
export function defineComponent<T>(): ComponentType<T> {
  return Symbol() as ComponentType<T>;
}

// ---------------------------------------------------------------------------
// System
// ---------------------------------------------------------------------------

/**
 * Base interface for all ECS systems.
 *
 * - `update`      is called every variable-rate render frame (dt in seconds).
 * - `fixedUpdate` is called at a fixed timestep (default 60 Hz, dt = 1/60 s)
 *                 for physics and AI that require deterministic integration.
 *                 Systems that do not need a fixed tick can omit this method.
 */
export interface System {
  update(dt: number): void;
  fixedUpdate?(dt: number): void;
}
