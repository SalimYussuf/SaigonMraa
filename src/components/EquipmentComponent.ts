import { defineComponent } from '../ecs/types';

// ---------------------------------------------------------------------------
// Supporting enum
// ---------------------------------------------------------------------------

/** All consumable / throwable equipment types available to the player. */
export enum EquipmentType {
  FLASHBANG = 'FLASHBANG',
  SMOKE_GRENADE = 'SMOKE_GRENADE',
  BREACH_CHARGE = 'BREACH_CHARGE',
  MEDKIT = 'MEDKIT',
  BODY_ARMOR = 'BODY_ARMOR',
}

// ---------------------------------------------------------------------------
// Component interface
// ---------------------------------------------------------------------------

/**
 * EquipmentComponent — player only.
 * Tracks the quantity of each equipment type carried and the per-type
 * carry limits defined by the active loadout.
 */
export interface EquipmentComponent {
  /** Current count of each equipment type in the player's inventory. */
  inventory: Map<EquipmentType, number>;
  /** Maximum number of each equipment type the player may carry. */
  maxCounts: Map<EquipmentType, number>;
}

/** ComponentType symbol used to key the ComponentStore for EquipmentComponent. */
export const EquipmentComponent = defineComponent<EquipmentComponent>();
