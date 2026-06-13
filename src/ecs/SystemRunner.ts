/**
 * SystemRunner — fixed/variable tick dispatcher for ECS systems.
 *
 * Fixed step runs at 60 Hz (FIXED_STEP_MS ≈ 16.67 ms).
 * On each call to `tick(dtMs)`:
 *   1. Accumulates dtMs into `fixedAccumulator`.
 *   2. Drains the accumulator in FIXED_STEP_MS chunks, calling
 *      `system.fixedUpdate(FIXED_STEP_MS / 1000)` on every system
 *      that implements it.
 *   3. Calls `system.update(dtMs / 1000)` on every registered system.
 *
 * Requirement: 1.5
 */

import type { System } from './types';

/** Fixed timestep in milliseconds (1000 / 60). */
const FIXED_STEP_MS = 1000 / 60;

export class SystemRunner {
  private systems: System[] = [];
  private fixedAccumulator = 0;

  /**
   * Register a system. Systems are ticked in registration order.
   */
  addSystem(system: System): void {
    this.systems.push(system);
  }

  /**
   * Remove a previously registered system.
   * Has no effect if the system is not registered.
   */
  removeSystem(system: System): void {
    const idx = this.systems.indexOf(system);
    if (idx !== -1) {
      this.systems.splice(idx, 1);
    }
  }

  /**
   * Drive all systems for one frame.
   *
   * @param dtMs  Wall-clock milliseconds elapsed since the previous frame.
   */
  tick(dtMs: number): void {
    // --- fixed-rate pass ---
    this.fixedAccumulator += dtMs;

    while (this.fixedAccumulator >= FIXED_STEP_MS) {
      const fixedDtSec = FIXED_STEP_MS / 1000;
      for (const system of this.systems) {
        system.fixedUpdate?.(fixedDtSec);
      }
      this.fixedAccumulator -= FIXED_STEP_MS;
    }

    // --- variable-rate pass ---
    const dtSec = dtMs / 1000;
    for (const system of this.systems) {
      system.update(dtSec);
    }
  }

  /** Read-only snapshot of registered systems (for inspection / testing). */
  getSystems(): readonly System[] {
    return this.systems;
  }
}
