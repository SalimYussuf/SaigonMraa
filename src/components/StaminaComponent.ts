import { defineComponent } from '../ecs/types';

/**
 * StaminaComponent — player only.
 * Tracks the sprint/slide stamina pool (0–100).
 */
export interface StaminaComponent {
  /** Current stamina value in the range 0–100. */
  stamina: number;
  maxStamina: number;
  isSprinting: boolean;
}

/** ComponentType symbol used to key the ComponentStore for StaminaComponent. */
export const StaminaComponent = defineComponent<StaminaComponent>();
