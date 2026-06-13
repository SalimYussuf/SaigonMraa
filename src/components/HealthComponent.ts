import { defineComponent } from '../ecs/types';

/**
 * HealthComponent — attached to the player and all enemies.
 * Tracks hit points, armor, and damage timing for regen cooldown.
 */
export interface HealthComponent {
  /** Current hit points. */
  health: number;
  maxHealth: number;
  /** Current armor points. */
  armor: number;
  maxArmor: number;
  isAlive: boolean;
  /** Timestamp (seconds) of the last damage event; used for regen cooldown. */
  lastDamageTime: number;
}

/** ComponentType symbol used to key the ComponentStore for HealthComponent. */
export const HealthComponent = defineComponent<HealthComponent>();
