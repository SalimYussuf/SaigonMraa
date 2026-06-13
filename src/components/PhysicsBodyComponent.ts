import { defineComponent } from '../ecs/types';

// ---------------------------------------------------------------------------
// Supporting enum
// ---------------------------------------------------------------------------

/** Shape used for the physics collision impostor. */
export enum ImpostorType {
  CAPSULE = 'CAPSULE',
  BOX = 'BOX',
  SPHERE = 'SPHERE',
  CYLINDER = 'CYLINDER',
}

// ---------------------------------------------------------------------------
// Component interface
// ---------------------------------------------------------------------------

/**
 * PhysicsBodyComponent — describes the collision shape and material
 * properties for an entity participating in physics simulation.
 */
export interface PhysicsBodyComponent {
  impostorType: ImpostorType;
  /** Mass in kilograms; 0 makes the body static. */
  mass: number;
  /** Coefficient of restitution (bounciness) in [0, 1]. */
  restitution: number;
  /** Coefficient of friction in [0, 1]. */
  friction: number;
  /** When true the body acts as a trigger volume (no collision response). */
  isTrigger: boolean;
}

/** ComponentType symbol used to key the ComponentStore for PhysicsBodyComponent. */
export const PhysicsBodyComponent = defineComponent<PhysicsBodyComponent>();
