/**
 * EventBus — typed publish/subscribe for cross-system communication.
 *
 * Covers the game events defined in GameEvents:
 *   - 'entity:died'               — an entity's health reached zero
 *   - 'entity:arrestEligible'     — an entity's health is below 20 %
 *   - 'enemy:arrested'            — an enemy was successfully arrested
 *   - 'alarm:activated'           — the mission alarm has been triggered
 *   - 'mission:objectiveUpdated'  — a mission objective changed state
 *
 * Usage:
 *   const bus = new EventBus();
 *   const unsub = bus.on('entity:died', ({ entityId }) => { ... });
 *   bus.emit('entity:died', { entityId: 42, source: null });
 *   bus.off('entity:died', handler);   // or call the returned unsub()
 *
 * Requirement: 1.5
 */

import type { EntityId } from '../ecs/types';

// ---------------------------------------------------------------------------
// Typed event map
// ---------------------------------------------------------------------------

export interface GameEvents {
  /** An entity's health reached zero. */
  'entity:died': { entityId: EntityId; source: EntityId | null };

  /** An entity's health dropped below 20 % — arrest is now possible. */
  'entity:arrestEligible': { entityId: EntityId };

  /** An enemy was successfully arrested by the player. */
  'enemy:arrested': { entityId: EntityId };

  /** The mission alarm has been triggered (no payload). */
  'alarm:activated': Record<string, never>;

  /** A mission objective was completed or reset. */
  'mission:objectiveUpdated': { objectiveId: string; isCompleted: boolean };
}

// ---------------------------------------------------------------------------
// Handler type helpers
// ---------------------------------------------------------------------------

export type GameEventKey = keyof GameEvents;
export type GameEventHandler<K extends GameEventKey> = (payload: GameEvents[K]) => void;

// ---------------------------------------------------------------------------
// EventBus implementation
// ---------------------------------------------------------------------------

export class EventBus {
  /**
   * Internal handler registry.
   * Each entry is a Set so that duplicate registrations are silently ignored
   * and removal is O(1).
   */
  private handlers = new Map<GameEventKey, Set<GameEventHandler<GameEventKey>>>();

  /**
   * Subscribe to an event.
   *
   * @param event    The event key to listen for.
   * @param handler  Callback invoked with the typed payload.
   * @returns        An `off` function for convenient one-shot unsubscription.
   */
  on<K extends GameEventKey>(event: K, handler: GameEventHandler<K>): () => void {
    let bucket = this.handlers.get(event);
    if (!bucket) {
      bucket = new Set();
      this.handlers.set(event, bucket);
    }
    // Cast is safe: the bucket for key K only contains handlers for K.
    bucket.add(handler as GameEventHandler<GameEventKey>);

    return () => this.off(event, handler);
  }

  /**
   * Unsubscribe a previously registered handler.
   * Has no effect if the handler is not registered for that event.
   *
   * @param event    The event key.
   * @param handler  The exact handler reference passed to `on`.
   */
  off<K extends GameEventKey>(event: K, handler: GameEventHandler<K>): void {
    this.handlers.get(event)?.delete(handler as GameEventHandler<GameEventKey>);
  }

  /**
   * Publish an event to all registered handlers.
   *
   * @param event    The event key to emit.
   * @param payload  The typed payload for the event.
   */
  emit<K extends GameEventKey>(event: K, payload: GameEvents[K]): void {
    const bucket = this.handlers.get(event);
    if (!bucket) return;

    for (const handler of bucket) {
      (handler as GameEventHandler<K>)(payload);
    }
  }

  /**
   * Remove all handlers for every event.
   * Useful when tearing down a mission or the game session.
   */
  clear(): void {
    this.handlers.clear();
  }
}
