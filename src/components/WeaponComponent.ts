import { defineComponent } from '../ecs/types';

// ---------------------------------------------------------------------------
// Supporting types
// ---------------------------------------------------------------------------

/** Identifies which weapon is currently equipped. */
export enum WeaponType {
  PISTOL = 'PISTOL',
  SMG = 'SMG',
  SHOTGUN = 'SHOTGUN',
  ASSAULT_RIFLE = 'ASSAULT_RIFLE',
  BATON = 'BATON',
}

/**
 * Per-weapon recoil characteristics applied to camera pitch/yaw on each shot.
 * All values are in radians per shot.
 */
export interface RecoilProfile {
  /** Upward kick per shot. */
  up: number;
  /** Maximum lateral spread per shot (applied as ±random). */
  lateral: number;
  /** Speed at which the camera drifts back to its pre-shot angle (rad/s). */
  recovery: number;
}

// ---------------------------------------------------------------------------
// Component interface
// ---------------------------------------------------------------------------

/**
 * WeaponComponent — current weapon state for an entity carrying a weapon.
 */
export interface WeaponComponent {
  type: WeaponType;
  /** Rounds currently in the magazine. */
  magazine: number;
  /** Maximum magazine capacity for this weapon. */
  magazineSize: number;
  /** Rounds held in reserve (outside the active magazine). */
  reserveAmmo: number;
  isReloading: boolean;
  /** Countdown timer tracking remaining reload time (seconds). */
  reloadTimer: number;
  /** Total duration of a reload animation (seconds). */
  reloadDuration: number;
  recoilProfile: RecoilProfile;
  /** Half-angle of the accuracy spread cone in radians (while ADS). */
  spreadCone: number;
}

/** ComponentType symbol used to key the ComponentStore for WeaponComponent. */
export const WeaponComponent = defineComponent<WeaponComponent>();
