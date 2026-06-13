import { defineComponent } from '../ecs/types';
import type { EntityId } from '../ecs/types';
import type { Vector3 } from './math';

// ---------------------------------------------------------------------------
// Supporting enums
// ---------------------------------------------------------------------------

/** Behavioural template that determines an AI agent's tactics and stats. */
export enum AIArchetype {
  THUG = 'THUG',
  GUNNER = 'GUNNER',
  SNIPER = 'SNIPER',
  BOSS_HVT = 'BOSS_HVT',
  CIVILIAN = 'CIVILIAN',
}

/** Current state in the AI finite-state machine. */
export enum AIState {
  IDLE = 'IDLE',
  ALERT = 'ALERT',
  COMBAT = 'COMBAT',
  COWERING = 'COWERING',
  DEAD = 'DEAD',
  ARRESTED = 'ARRESTED',
}

// ---------------------------------------------------------------------------
// Component interface
// ---------------------------------------------------------------------------

/**
 * AIComponent — attached to enemies and civilians.
 * Drives the perception, state-machine, and tactical decision making.
 */
export interface AIComponent {
  archetype: AIArchetype;
  state: AIState;
  /** Maximum distance (metres) at which this agent can detect threats. */
  detectionRadius: number;
  /** Full field-of-view angle in radians (cone half-angle = fovAngle / 2). */
  fovAngle: number;
  /** Last confirmed world-space position of the player; null when unknown. */
  lastKnownPlayerPos: Vector3 | null;
  /** Seconds elapsed since the agent last had line-of-sight to the player. */
  lostSightTimer: number;
  /** Countdown (seconds) remaining in the ALERT state before reverting to IDLE. */
  alertTimer: number;
  /** EntityId of the cover node currently claimed by this agent; null if none. */
  coverNodeId: EntityId | null;
  /** Ordered waypoints defining the agent's patrol route. */
  patrolPath: Vector3[];
  /** Index into patrolPath for the next waypoint destination. */
  patrolIndex: number;
  /** Stagger countdown (seconds) set to 0.4 s when the agent takes non-lethal damage. */
  staggerTimer: number;
  /** True while the agent is blinded by a flashbang; cleared after blind duration expires. */
  isBlind: boolean;
}

/** ComponentType symbol used to key the ComponentStore for AIComponent. */
export const AIComponent = defineComponent<AIComponent>();
