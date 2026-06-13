import { defineComponent } from '../ecs/types';

// ---------------------------------------------------------------------------
// Supporting enum
// ---------------------------------------------------------------------------

/** Whether this objective is required to complete the mission. */
export enum ObjectiveType {
  PRIMARY = 'PRIMARY',
  SECONDARY = 'SECONDARY',
}

// ---------------------------------------------------------------------------
// Component interface
// ---------------------------------------------------------------------------

/**
 * MissionObjectiveComponent — attached to objective trigger volumes.
 * The MissionSystem queries these each tick to evaluate completion conditions.
 */
export interface MissionObjectiveComponent {
  /** Unique identifier matching the objective definition in MissionConfig. */
  objectiveId: string;
  type: ObjectiveType;
  isCompleted: boolean;
  /** Convenience flag mirroring type === ObjectiveType.PRIMARY. */
  isPrimary: boolean;
  /** Human-readable text shown in the HUD objective list. */
  description: string;
}

/** ComponentType symbol used to key the ComponentStore for MissionObjectiveComponent. */
export const MissionObjectiveComponent = defineComponent<MissionObjectiveComponent>();
