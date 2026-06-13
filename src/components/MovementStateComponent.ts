import { defineComponent } from '../ecs/types';
import type { Vector3 } from './math';

/**
 * MovementStateComponent — player only.
 * Captures the full locomotion state of the player character each tick.
 */
export interface MovementStateComponent {
  isCrouching: boolean;
  isSliding: boolean;
  /** Countdown from 0.8 s tracking how long the slide lasts. */
  slideTimer: number;
  isClimbing: boolean;
  /**
   * True while the player is executing a vault arc (Bezier animation over
   * 0.5 s). Physics is disabled during this time; position is driven by
   * MovementSystem.getVaultPosition().
   */
  isVaulting: boolean;
  /** Camera-origin lateral offset in metres; range –0.25 to +0.25 (lean left/right). */
  leanOffset: number;
  isGrounded: boolean;
  velocity: Vector3;
}

/** ComponentType symbol used to key the ComponentStore for MovementStateComponent. */
export const MovementStateComponent = defineComponent<MovementStateComponent>();
