// Feature: saigon-fps-game, Property 6: Stamina bounds and sprint gating

/**
 * Property 6: Stamina always within [0, maxStamina]; sprint rejected when
 * stamina is 0; sprint re-enabled only at ≥25 units.
 *
 * Validates: Requirements 2.2, 2.3, 2.4
 *
 * These tests model the pure stamina logic extracted from MovementSystem:
 *   - Drain  20 u/s while sprinting
 *   - Recover 10 u/s while not sprinting
 *   - Sprint lockout: set when stamina reaches 0; cleared only at stamina ≥ 25
 * No Babylon.js scene is required — all logic is self-contained.
 */

import { describe, it } from 'vitest';
import * as fc from 'fast-check';

// ---------------------------------------------------------------------------
// Pure stamina model (mirrors MovementSystem logic exactly)
// ---------------------------------------------------------------------------

const STAMINA_DRAIN_RATE     = 20;   // u/s
const STAMINA_RECOVERY_RATE  = 10;   // u/s
const STAMINA_SPRINT_UNLOCK  = 25;   // threshold to clear lockout

interface StaminaState {
  stamina:      number;
  maxStamina:   number;
  isSprinting:  boolean;
  sprintLocked: boolean;
}

/**
 * Advance stamina state by one fixed-step tick of `dt` seconds.
 *
 * Mirrors the relevant portions of MovementSystem._processEntity:
 *   1. Evaluate lockout flag
 *   2. Apply or deny sprint request
 *   3. Drain / recover stamina and clamp to [0, maxStamina]
 */
function staminaTick(
  state: StaminaState,
  wantSprint: boolean,
  dt: number,
): StaminaState {
  let { stamina, maxStamina, isSprinting, sprintLocked } = state;

  // --- Sprint lockout flag update (mirrors MovementSystem step 4) ---
  if (stamina <= 0) {
    sprintLocked = true;
  } else if (stamina >= STAMINA_SPRINT_UNLOCK) {
    sprintLocked = false;
  }

  // --- Resolve actual sprinting state ---
  const canSprint = wantSprint && !sprintLocked;
  if (canSprint && !isSprinting) {
    isSprinting = true;
  } else if (!canSprint && isSprinting) {
    isSprinting = false;
  }

  // --- Stamina update (mirrors MovementSystem step 5) ---
  if (isSprinting) {
    stamina = Math.max(0, stamina - STAMINA_DRAIN_RATE * dt);
  } else {
    stamina = Math.min(maxStamina, stamina + STAMINA_RECOVERY_RATE * dt);
  }

  return { stamina, maxStamina, isSprinting, sprintLocked };
}

/**
 * Run a sequence of (wantSprint, dt) events through the stamina model,
 * starting from the given initial state.
 */
function runSequence(
  initial: StaminaState,
  events: Array<{ wantSprint: boolean; dt: number }>,
): StaminaState {
  return events.reduce(
    (state, { wantSprint, dt }) => staminaTick(state, wantSprint, dt),
    initial,
  );
}

// ---------------------------------------------------------------------------
// Arbitraries
// fc.float requires 32-bit float bounds — use Math.fround() on literals.
// ---------------------------------------------------------------------------

const F = Math.fround;

/** A valid maxStamina value (1 – 200). */
const arbMaxStamina = fc.integer({ min: 1, max: 200 });

/** Initial stamina in [0, maxStamina]. Stamina stored as float. */
const arbInitialState = arbMaxStamina.chain((maxStamina) =>
  fc.record({
    stamina:      fc.float({ min: F(0), max: F(maxStamina), noNaN: true }),
    maxStamina:   fc.constant(maxStamina),
    isSprinting:  fc.boolean(),
    sprintLocked: fc.boolean(),
  }),
);

/** A single tick timestep: small positive value in (0, 0.1]. */
const arbDt = fc.float({ min: F(0.001), max: F(0.1), noNaN: true });

/** A single tick event: sprint intent + positive timestep. */
const arbEvent = fc.record({
  wantSprint: fc.boolean(),
  dt:         arbDt,
});

/** A non-empty sequence of tick events (1 – 200 ticks). */
const arbEvents = fc.array(arbEvent, { minLength: 1, maxLength: 200 });

// ---------------------------------------------------------------------------
// Property 6a — Stamina always within [0, maxStamina]
// ---------------------------------------------------------------------------

describe('Property 6: Stamina bounds and sprint gating', () => {
  it('6a: stamina always stays within [0, maxStamina] after any sequence of events', () => {
    fc.assert(
      fc.property(arbInitialState, arbEvents, (initial, events) => {
        const final = runSequence(initial, events);
        return final.stamina >= 0 && final.stamina <= final.maxStamina;
      }),
    );
  });

  // -------------------------------------------------------------------------
  // Property 6b — Sprint rejected when stamina === 0
  // -------------------------------------------------------------------------

  it('6b: sprint is rejected (isSprinting = false) when stamina is exactly 0', () => {
    fc.assert(
      fc.property(
        arbMaxStamina,
        arbDt,
        (maxStamina, dt) => {
          // Start with stamina fully depleted; lockout already active
          const state: StaminaState = {
            stamina:      0,
            maxStamina,
            isSprinting:  false,
            sprintLocked: true,
          };

          // Even if wantSprint = true, sprint must remain denied because
          // stamina is 0 and the lockout threshold (25) has not been reached.
          const next = staminaTick(state, true, dt);

          // Sprint must NOT be active: stamina started at 0, sprintLocked = true,
          // and after one recovery tick stamina is at most 10 × 0.1 = 1 < 25
          // so the lockout flag is never cleared in a single tick here.
          return !next.isSprinting;
        },
      ),
    );
  });

  // -------------------------------------------------------------------------
  // Property 6c — Sprint re-enabled only at stamina ≥ 25
  // -------------------------------------------------------------------------

  it('6c: sprint lockout is only cleared once stamina reaches ≥ 25 units', () => {
    fc.assert(
      fc.property(
        // maxStamina must be large enough to reach 25+
        fc.integer({ min: 26, max: 200 }),
        // Recovery ticks — each tick brings stamina up by 10 × dt
        fc.array(arbDt, { minLength: 1, maxLength: 500 }),
        (maxStamina, dts) => {
          // Begin fully locked out with stamina = 0
          let state: StaminaState = {
            stamina:      0,
            maxStamina,
            isSprinting:  false,
            sprintLocked: true,
          };

          for (const dt of dts) {
            const prev = { ...state };
            // wantSprint = true so the system tries to start sprinting
            state = staminaTick(state, true, dt);

            // Invariant: sprint must never start while sprintLocked is still
            // active unless the lockout was cleared THIS tick because
            // prev.stamina >= STAMINA_SPRINT_UNLOCK.
            if (prev.sprintLocked && state.isSprinting) {
              // Lockout was cleared and sprint started simultaneously.
              // This is only valid if stamina was already ≥ 25 at tick start.
              if (prev.stamina < STAMINA_SPRINT_UNLOCK) {
                return false;
              }
            }
          }
          return true;
        },
      ),
    );
  });

  // -------------------------------------------------------------------------
  // Property 6c (direct) — lockout not cleared below threshold
  // -------------------------------------------------------------------------

  it('6c-direct: sprint lockout is not cleared when stamina is below 25 units', () => {
    fc.assert(
      fc.property(
        // Stamina strictly between 0 and 25 (exclusive)
        fc.float({ min: F(0.001), max: F(24.999), noNaN: true }),
        fc.integer({ min: 26, max: 200 }),          // maxStamina
        arbDt,                                       // dt
        (belowThreshold, maxStamina, dt) => {
          // Lockout is active, stamina is below the 25-unit threshold
          const state: StaminaState = {
            stamina:      belowThreshold,
            maxStamina,
            isSprinting:  false,
            sprintLocked: true,
          };

          // Attempt to sprint — must be denied because the lockout flag is
          // not cleared until stamina >= 25, and belowThreshold < 25.
          const next = staminaTick(state, true, dt);

          return next.sprintLocked === true && !next.isSprinting;
        },
      ),
    );
  });
});
