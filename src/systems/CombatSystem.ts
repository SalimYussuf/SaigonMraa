/**
 * CombatSystem.ts
 *
 * Damage pipeline, armor absorption, headshots, health regen, and
 * death/arrest eligibility events.
 *
 * Requirements: 5.2, 5.4, 5.5, 5.6, 5.7, 5.8
 */

import type { System, EntityId } from '../ecs/types';
import type { World } from '../ecs/World';
import type { EventBus } from '../utils/EventBus';
import { HealthComponent } from '../components/HealthComponent';
import { AIComponent } from '../components/AIComponent';

// ---------------------------------------------------------------------------
// ScoreAccumulator
// ---------------------------------------------------------------------------

export interface ScoreAccumulator {
  shotsHit: number;
  shotsFired: number;
  enemiesArrested: number;
  enemiesKilled: number;
  civiliansKilled: number;
  civiliansSaved: number;
  evidenceCollected: number;
  elapsedTime: number;
  alarmTriggered: boolean;
}

// ---------------------------------------------------------------------------
// Constants
// ---------------------------------------------------------------------------

/** Headshot damage multiplier. */
const HEADSHOT_MULTIPLIER = 2.5;

/** Health threshold (fraction of maxHealth) below which arrest is eligible. */
const ARREST_ELIGIBLE_THRESHOLD = 0.2;

/** Health level below which regen can activate. */
const REGEN_HEALTH_CAP = 25;

/** Regen rate in health units per second. */
const REGEN_RATE = 5;

/** Seconds of no-damage required before regen starts. */
const REGEN_COOLDOWN = 8;

/** Stagger duration applied on non-lethal hits (seconds). */
const STAGGER_DURATION = 0.4;

// ---------------------------------------------------------------------------
// CombatSystem
// ---------------------------------------------------------------------------

export class CombatSystem implements System {
  private readonly world: World;
  private readonly eventBus: EventBus;
  private readonly score: ScoreAccumulator;

  /** Running game time in seconds — incremented in update(). */
  private currentTime = 0;

  constructor(world: World, eventBus: EventBus, score: ScoreAccumulator) {
    this.world = world;
    this.eventBus = eventBus;
    this.score = score;
  }

  // ---------------------------------------------------------------------------
  // System interface
  // ---------------------------------------------------------------------------

  update(dt: number): void {
    this.currentTime += dt;
    this.score.elapsedTime = this.currentTime;

    // Regen tick: for every entity with health <= 25 and enough time since last damage
    for (const [, health] of this.world.query(HealthComponent)) {
      if (!health.isAlive) continue;
      if (health.health > REGEN_HEALTH_CAP) continue;
      if (this.currentTime - health.lastDamageTime < REGEN_COOLDOWN) continue;

      health.health = Math.min(REGEN_HEALTH_CAP, health.health + REGEN_RATE * dt);
    }
  }

  // ---------------------------------------------------------------------------
  // Public API
  // ---------------------------------------------------------------------------

  /**
   * Apply damage to an entity.
   *
   * Damage pipeline:
   *   1. Headshot multiplier
   *   2. Armor absorption
   *   3. Health subtraction
   *   4. Death / arrest eligibility events
   *   5. AI stagger (if entity has AIComponent)
   */
  applyDamage(
    entityId: EntityId,
    rawDamage: number,
    hitBox: 'HEAD' | 'BODY',
    source: EntityId | null,
  ): void {
    const health = this.world.getComponent(entityId, HealthComponent);
    if (!health || !health.isAlive) return;

    // 1. Headshot multiplier
    if (hitBox === 'HEAD') {
      rawDamage *= HEADSHOT_MULTIPLIER;
    }

    // 2. Armor absorption
    // armorDamage = min(armor, rawDamage*2)
    // armor absorbs half of rawDamage (armor acts as a buffer: two armor = one hp)
    if (health.armor > 0) {
      const armorDamage = Math.min(health.armor, rawDamage * 2);
      health.armor -= armorDamage;
      rawDamage -= armorDamage / 2;
    }
    rawDamage = Math.max(0, rawDamage);

    // 3. Apply damage
    health.health = Math.max(0, health.health - rawDamage);
    health.lastDamageTime = this.currentTime;

    // 4a. Death
    if (health.health <= 0) {
      health.isAlive = false;
      this.score.enemiesKilled += 1;
      this.eventBus.emit('entity:died', { entityId, source });
    } else {
      // 4b. Arrest eligibility
      if (health.health / health.maxHealth < ARREST_ELIGIBLE_THRESHOLD) {
        this.eventBus.emit('entity:arrestEligible', { entityId });
      }

      // 5. AI stagger
      const ai = this.world.getComponent(entityId, AIComponent);
      if (ai) {
        ai.staggerTimer = STAGGER_DURATION;
      }
    }
  }

  /** Expose current time for WeaponSystem and others that need a timestamp. */
  getCurrentTime(): number {
    return this.currentTime;
  }
}
