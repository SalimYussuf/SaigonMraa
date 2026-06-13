import { defineComponent } from '../ecs/types';

// ---------------------------------------------------------------------------
// Supporting enums
// ---------------------------------------------------------------------------

/** Category of destructible object in the environment. */
export enum DestructibleType {
  MOTORBIKE = 'MOTORBIKE',
  ELECTRICAL_BOX = 'ELECTRICAL_BOX',
  THIN_WALL = 'THIN_WALL',
  GLASS = 'GLASS',
  DOOR = 'DOOR',
  RADIO = 'RADIO',
}

/** Visual/gameplay effect triggered when the object is destroyed. */
export enum EffectType {
  EXPLOSION = 'EXPLOSION',
  STUN = 'STUN',
  SHATTER = 'SHATTER',
  OPEN = 'OPEN',
}

// ---------------------------------------------------------------------------
// Component interface
// ---------------------------------------------------------------------------

/**
 * DestructibleComponent — attached to environment objects that can be
 * damaged and destroyed during gameplay.
 */
export interface DestructibleComponent {
  type: DestructibleType;
  /** Current hit points; reaches 0 on destruction. */
  health: number;
  /** Blast radius in metres; 0 means no area-of-effect damage. */
  blastRadius: number;
  /** Effect that plays and is applied when the object is destroyed. */
  effectType: EffectType;
}

/** ComponentType symbol used to key the ComponentStore for DestructibleComponent. */
export const DestructibleComponent = defineComponent<DestructibleComponent>();
