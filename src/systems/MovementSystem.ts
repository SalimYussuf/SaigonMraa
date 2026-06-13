/**
 * MovementSystem
 *
 * Implements the player locomotion state machine, stamina management, and
 * WASD → velocity computation relative to camera yaw.
 *
 * State transitions (per fixed tick):
 *   STANDING  → CROUCHING  (C pressed while standing / not sprinting)
 *   CROUCHING → STANDING   (C pressed while crouching)
 *   STANDING  → SPRINTING  (Shift + any movement key, stamina > 0 or stamina >= 25)
 *   SPRINTING → CROUCHING  (C pressed while sprinting) via SLIDING (0.8 s)
 *   SLIDING   → CROUCHING  (slideTimer expires)
 *   ANY       → CLIMBING   (isNearClimbable callback returns true AND F held)
 *   CLIMBING  → STANDING   (isNearClimbable returns false OR F released)
 *
 * Speed table (m/s):
 *   STANDING:  4.5
 *   CROUCHING: 2.9
 *   SPRINTING: 7.2
 *   SLIDING:   8.5 → 0 (linear lerp over 0.8 s)
 *   CLIMBING:  2.0
 *
 * Stamina rules:
 *   - Drain 20 u/s while isSprinting
 *   - Recover 10 u/s while NOT sprinting
 *   - Sprint lockout: cannot begin sprinting at stamina = 0;
 *     sprint re-enabled only once stamina >= 25
 *
 * Lean rules (Q/E):
 *   - Q held → leanOffset decreases toward −0.25 m (lean left)
 *   - E held → leanOffset increases toward +0.25 m (lean right)
 *   - Neither held → leanOffset recovers toward 0
 *   - If obstruction detected, clamp further movement into obstruction
 *   - Capsule does NOT move; only camera origin shifts
 *
 * Vault rules (F key tap):
 *   - Cast checkVaultTarget; if returns a VaultTarget, begin Bezier arc
 *   - Physics disabled during 0.5 s arc (isVaulting = true)
 *   - Position follows quadratic Bezier: P(t) = (1-t)²·start + 2(1-t)t·peak + t²·land
 *
 * Climb rules (F key hold):
 *   - isClimbing active when F held AND isNearClimbable returns true
 *   - Vertical movement at 2.0 m/s driven by W/S
 *
 * Requirements: 2.1, 2.2, 2.3, 2.4, 2.5, 2.7, 2.8, 2.9, 2.10, 2.11
 */

import type { System, EntityId } from '../ecs/types';
import type { World } from '../ecs/World';
import type { MovementStateComponent as MovementStateData } from '../components/MovementStateComponent';
import type { StaminaComponent as StaminaData } from '../components/StaminaComponent';
import { MovementStateComponent } from '../components/MovementStateComponent';
import { StaminaComponent } from '../components/StaminaComponent';

// ---------------------------------------------------------------------------
// Speed table
// ---------------------------------------------------------------------------

/** Movement speed constants in metres per second. Exported for use in tests. */
export const MOVEMENT_SPEEDS = {
  STANDING: 4.5,
  CROUCHING: 2.9,
  SPRINTING: 7.2,
  /** Initial speed at the start of a slide. Decays linearly to 0. */
  SLIDING: 8.5,
  CLIMBING: 2.0,
} as const;

/** Duration of a slide in seconds. */
const SLIDE_DURATION = 0.8;

/** Stamina drain rate (u/s) while sprinting. */
const STAMINA_DRAIN_RATE = 20;

/** Stamina recovery rate (u/s) while not sprinting. */
const STAMINA_RECOVERY_RATE = 10;

/**
 * Stamina threshold required to START sprinting after a full lockout.
 * Sprint is locked when stamina hits 0 and only re-enabled at this value.
 */
const STAMINA_SPRINT_UNLOCK = 25;

// ---------------------------------------------------------------------------
// Lean constants
// ---------------------------------------------------------------------------

/** Maximum lateral lean offset in metres (±). */
const LEAN_MAX = 0.25;

/** Rate at which lean moves toward target or recovers to 0, in m/s. */
const LEAN_SPEED = 5.0;

// ---------------------------------------------------------------------------
// Vault constants
// ---------------------------------------------------------------------------

/** Total duration of a vault arc in seconds. */
const VAULT_DURATION = 0.5;

// ---------------------------------------------------------------------------
// VaultTarget type
// ---------------------------------------------------------------------------

/**
 * Describes the three control points for the Bezier vault arc.
 * Returned by the checkVaultTarget callback when a vaultable obstacle is
 * detected in front of the player.
 */
export interface VaultTarget {
  /** World position where the vault begins (typically current capsule position). */
  startPos: { x: number; y: number; z: number };
  /** Arc peak — the highest point of the parabolic trajectory. */
  arcPeak:  { x: number; y: number; z: number };
  /** Landing position on the far side of the obstacle. */
  landPos:  { x: number; y: number; z: number };
}

// ---------------------------------------------------------------------------
// Internal per-entity vault state (not stored in component — ephemeral)
// ---------------------------------------------------------------------------

interface VaultState {
  timer: number;
  start: { x: number; y: number; z: number };
  peak:  { x: number; y: number; z: number };
  land:  { x: number; y: number; z: number };
}

// ---------------------------------------------------------------------------
// Input key bindings
// ---------------------------------------------------------------------------

/** Keys that are tracked by the system. */
type TrackedKey =
  | 'KeyW' | 'KeyA' | 'KeyS' | 'KeyD'
  | 'ShiftLeft' | 'ShiftRight'
  | 'KeyC'
  | 'KeyQ' | 'KeyE'
  | 'KeyF';

// ---------------------------------------------------------------------------
// MovementSystem
// ---------------------------------------------------------------------------

export class MovementSystem implements System {
  private readonly world: World;
  /** Returns the current camera yaw in radians (rotation around Y axis). */
  private readonly getCameraYaw: () => number;
  /** Returns true when the entity is adjacent to a climbable surface. */
  private readonly isNearClimbable: (entityId: EntityId) => boolean;
  /**
   * Optional callback that checks whether leaning in a direction is obstructed.
   * direction: -1 = left (Q), +1 = right (E).
   * Returns true when obstructed.
   */
  private readonly checkLeanObstruction: ((entityId: EntityId, direction: number) => boolean) | undefined;
  /**
   * Optional callback that checks for a vaultable obstacle in front of the
   * player and returns the Bezier control points, or null if none.
   */
  private readonly checkVaultTarget: ((entityId: EntityId) => VaultTarget | null) | undefined;

  /** Current held-down state for each tracked key. */
  private readonly keys: Record<TrackedKey, boolean> = {
    KeyW: false, KeyA: false, KeyS: false, KeyD: false,
    ShiftLeft: false, ShiftRight: false,
    KeyC: false,
    KeyQ: false, KeyE: false,
    KeyF: false,
  };

  /**
   * When true, the player pressed C this tick and hasn't been processed yet.
   * Consumed once per fixedUpdate.
   */
  private crouchPressed = false;

  /**
   * When true, the player pressed F this tick (rising edge only).
   * Used to initiate vault on first press (not held).
   */
  private vaultPressed = false;

  /**
   * Sprint lockout flag. Set to true when stamina reaches 0.
   * Cleared when stamina climbs to >= STAMINA_SPRINT_UNLOCK.
   */
  private sprintLocked = false;

  /**
   * Per-entity vault state. Keyed by EntityId.
   * Present only while a vault arc is in progress.
   */
  private readonly vaultStates = new Map<EntityId, VaultState>();

  // -------------------------------------------------------------------------
  // Constructor
  // -------------------------------------------------------------------------

  /**
   * @param world                  The ECS World instance.
   * @param getCameraYaw           Callback returning current camera yaw in radians.
   * @param isNearClimbable        Callback that tests whether an entity is adjacent
   *                               to a climbable surface (ladder/drainpipe).
   * @param checkLeanObstruction   Optional callback; returns true if leaning in
   *                               `direction` (-1 left, +1 right) is obstructed.
   * @param checkVaultTarget       Optional callback; returns Bezier control points
   *                               for a vault arc, or null if no target found.
   */
  constructor(
    world: World,
    getCameraYaw: () => number,
    isNearClimbable: (entityId: EntityId) => boolean,
    checkLeanObstruction?: (entityId: EntityId, direction: number) => boolean,
    checkVaultTarget?: (entityId: EntityId) => VaultTarget | null,
  ) {
    this.world = world;
    this.getCameraYaw = getCameraYaw;
    this.isNearClimbable = isNearClimbable;
    this.checkLeanObstruction = checkLeanObstruction;
    this.checkVaultTarget = checkVaultTarget;

    this._bindInputListeners();
  }

  // -------------------------------------------------------------------------
  // System interface
  // -------------------------------------------------------------------------

  /** Variable-rate tick — nothing to do here; all logic runs in fixedUpdate. */
  update(_dt: number): void {
    // Intentionally empty — movement is driven at fixed rate.
  }

  /**
   * Fixed-rate tick (60 Hz). Reads components, runs the state machine,
   * computes velocity, and writes results back.
   *
   * @param dt Fixed timestep in seconds (≈ 1/60).
   */
  fixedUpdate(dt: number): void {
    // Consume latched single-press flags; reset after reading so they fire
    // exactly once per physical key press even if fixedUpdate runs multiple
    // times per frame.
    const crouchPressedThisTick = this.crouchPressed;
    this.crouchPressed = false;

    const vaultPressedThisTick = this.vaultPressed;
    this.vaultPressed = false;

    for (const [entityId, movement] of this.world.query(MovementStateComponent)) {
      const stamina = this.world.getComponent(entityId, StaminaComponent);
      if (!stamina) continue;

      this._processEntity(entityId, movement, stamina, dt, crouchPressedThisTick, vaultPressedThisTick);
    }
  }

  // -------------------------------------------------------------------------
  // Public getters
  // -------------------------------------------------------------------------

  /**
   * Returns the current Bezier-interpolated vault position for an entity, or
   * null if the entity is not currently vaulting.
   *
   * PhysicsSystem should read this each tick and override the capsule position
   * while the value is non-null.
   */
  getVaultPosition(entityId: EntityId): { x: number; y: number; z: number } | null {
    const vs = this.vaultStates.get(entityId);
    if (!vs) return null;
    return _bezier(vs.start, vs.peak, vs.land, vs.timer / VAULT_DURATION);
  }

  // -------------------------------------------------------------------------
  // Core per-entity logic
  // -------------------------------------------------------------------------

  private _processEntity(
    entityId: EntityId,
    m: MovementStateData,
    s: StaminaData,
    dt: number,
    crouchPressed: boolean,
    vaultPressed: boolean,
  ): void {
    const isMoving = this._isMoving();
    const shiftHeld = this.keys.ShiftLeft || this.keys.ShiftRight;

    // ------------------------------------------------------------------
    // 0. Vault tick (highest priority — physics disabled during arc)
    // ------------------------------------------------------------------
    const vs = this.vaultStates.get(entityId);
    if (vs) {
      vs.timer += dt;
      if (vs.timer >= VAULT_DURATION) {
        // Vault complete
        this.vaultStates.delete(entityId);
        m.isVaulting = false;
        // Ensure clean locomotion state after landing
        m.isClimbing = false;
        m.isSliding  = false;
      } else {
        m.isVaulting = true;
      }
      // During vault, do not process other locomotion — return early.
      // Velocity is zeroed; PhysicsSystem reads getVaultPosition() directly.
      m.velocity = { x: 0, y: 0, z: 0 };
      return;
    }

    // ------------------------------------------------------------------
    // 1. Climbing check (ANY → CLIMBING / CLIMBING → STANDING)
    //    Requires F to be held as the interact key.
    // ------------------------------------------------------------------
    const nearClimbable = this.isNearClimbable(entityId);
    const fHeld = this.keys.KeyF;

    if (nearClimbable && fHeld && !m.isClimbing) {
      // Transition ANY → CLIMBING
      m.isClimbing = true;
      m.isSliding  = false;
      m.isCrouching = false;
      s.isSprinting = false;
    } else if ((!nearClimbable || !fHeld) && m.isClimbing) {
      // Leave climbable surface or released F → STANDING
      m.isClimbing = false;
    }

    // ------------------------------------------------------------------
    // 1b. Vault initiation (F tap while NOT climbing and NOT already vaulting)
    // ------------------------------------------------------------------
    if (vaultPressed && !m.isClimbing && !m.isVaulting) {
      const target = this.checkVaultTarget ? this.checkVaultTarget(entityId) : null;
      if (target) {
        this.vaultStates.set(entityId, {
          timer: 0,
          start: target.startPos,
          peak:  target.arcPeak,
          land:  target.landPos,
        });
        m.isVaulting  = true;
        m.isSliding   = false;
        m.isCrouching = false;
        s.isSprinting = false;
        // Velocity zeroed; PhysicsSystem takes over position via getVaultPosition.
        m.velocity = { x: 0, y: 0, z: 0 };
        return;
      }
    }

    if (!m.isClimbing) {
      // ----------------------------------------------------------------
      // 2. Sliding tick
      // ----------------------------------------------------------------
      if (m.isSliding) {
        m.slideTimer -= dt;
        if (m.slideTimer <= 0) {
          // SLIDING → CROUCHING
          m.isSliding  = false;
          m.slideTimer = 0;
          m.isCrouching = true;
        }
      }

      // ----------------------------------------------------------------
      // 3. Crouch key transitions (only when not mid-slide)
      // ----------------------------------------------------------------
      if (crouchPressed && !m.isSliding) {
        if (s.isSprinting) {
          // SPRINTING + C → SLIDING (0.8s) → CROUCHING
          s.isSprinting = false;
          m.isSliding   = true;
          m.slideTimer  = SLIDE_DURATION;
          m.isCrouching = false;
        } else if (m.isCrouching) {
          // CROUCHING → STANDING
          m.isCrouching = false;
        } else {
          // STANDING → CROUCHING
          m.isCrouching = true;
        }
      }

      // ----------------------------------------------------------------
      // 4. Sprint transitions (only when standing and not sliding)
      // ----------------------------------------------------------------
      if (!m.isSliding && !m.isCrouching) {
        // Update sprint lockout flag based on stamina level
        if (s.stamina <= 0) {
          this.sprintLocked = true;
        } else if (s.stamina >= STAMINA_SPRINT_UNLOCK) {
          this.sprintLocked = false;
        }

        const wantSprint = shiftHeld && isMoving && !this.sprintLocked;

        if (wantSprint && !s.isSprinting) {
          s.isSprinting = true;
        } else if (!wantSprint && s.isSprinting) {
          s.isSprinting = false;
        }
      } else {
        // Cannot sprint while crouching or sliding
        s.isSprinting = false;
      }
    }

    // ------------------------------------------------------------------
    // 5. Stamina update
    // ------------------------------------------------------------------
    if (s.isSprinting) {
      s.stamina = Math.max(0, s.stamina - STAMINA_DRAIN_RATE * dt);
    } else {
      s.stamina = Math.min(s.maxStamina, s.stamina + STAMINA_RECOVERY_RATE * dt);
    }

    // ------------------------------------------------------------------
    // 6. Lean update (Q/E)
    // ------------------------------------------------------------------
    this._updateLean(entityId, m, dt);

    // ------------------------------------------------------------------
    // 7. Compute and write velocity
    // ------------------------------------------------------------------
    m.velocity = this._computeVelocity(m, s, dt);
  }

  // -------------------------------------------------------------------------
  // Lean logic
  // -------------------------------------------------------------------------

  /**
   * Updates `m.leanOffset` based on Q/E input and obstruction checks.
   *
   * - Q held → move leanOffset toward −LEAN_MAX (left)
   * - E held → move leanOffset toward +LEAN_MAX (right)
   * - Neither → recover toward 0
   * - Clamps further movement if the obstruction callback reports a block.
   */
  private _updateLean(entityId: EntityId, m: MovementStateData, dt: number): void {
    const qHeld = this.keys.KeyQ;
    const eHeld = this.keys.KeyE;

    const step = LEAN_SPEED * dt;

    if (qHeld && !eHeld) {
      // Want to lean left (negative direction)
      const obstructed =
        this.checkLeanObstruction
          ? this.checkLeanObstruction(entityId, -1)
          : false;

      if (!obstructed) {
        m.leanOffset = Math.max(-LEAN_MAX, m.leanOffset - step);
      }
      // If obstructed, do not move further left; do not clamp existing offset.
    } else if (eHeld && !qHeld) {
      // Want to lean right (positive direction)
      const obstructed =
        this.checkLeanObstruction
          ? this.checkLeanObstruction(entityId, +1)
          : false;

      if (!obstructed) {
        m.leanOffset = Math.min(LEAN_MAX, m.leanOffset + step);
      }
    } else {
      // Neither or both — recover toward 0
      if (m.leanOffset < 0) {
        m.leanOffset = Math.min(0, m.leanOffset + step);
      } else if (m.leanOffset > 0) {
        m.leanOffset = Math.max(0, m.leanOffset - step);
      }
    }
  }

  // -------------------------------------------------------------------------
  // Velocity computation
  // -------------------------------------------------------------------------

  private _computeVelocity(
    m: MovementStateData,
    s: StaminaData,
    dt: number,
  ): { x: number; y: number; z: number } {
    const speed = this._resolveSpeed(m, s, dt);

    if (m.isClimbing) {
      // Climbing: W/S drive vertical (Y) movement; A/D lateral.
      const vertical = (this.keys.KeyW ? 1 : 0) - (this.keys.KeyS ? 1 : 0);
      const lateral  = (this.keys.KeyD ? 1 : 0) - (this.keys.KeyA ? 1 : 0);
      return { x: lateral * speed, y: vertical * speed, z: 0 };
    }

    // Horizontal movement relative to camera yaw
    const fwd    = (this.keys.KeyW ? 1 : 0) - (this.keys.KeyS ? 1 : 0);
    const strafe = (this.keys.KeyD ? 1 : 0) - (this.keys.KeyA ? 1 : 0);

    if (fwd === 0 && strafe === 0) {
      // No horizontal input — preserve the Y component (gravity/jump handled
      // by PhysicsSystem) but zero out X/Z.
      return { x: 0, y: m.velocity.y, z: 0 };
    }

    // Normalise the 2D input vector so diagonal movement isn't faster.
    const len = Math.sqrt(fwd * fwd + strafe * strafe);
    const normFwd    = fwd    / len;
    const normStrafe = strafe / len;

    // Rotate by camera yaw: in Babylon.js, camera faces -Z by default and
    // yaw (rotation around Y) is measured so that:
    //   forward world direction  = ( sin(yaw),  0,  cos(yaw) )
    //   right   world direction  = ( cos(yaw),  0, -sin(yaw) )
    const yaw = this.getCameraYaw();
    const sinYaw = Math.sin(yaw);
    const cosYaw = Math.cos(yaw);

    const worldFwdX   =  sinYaw;   // forward X component
    const worldFwdZ   =  cosYaw;   // forward Z component
    const worldRightX =  cosYaw;   // right X component
    const worldRightZ = -sinYaw;   // right Z component

    return {
      x: (worldFwdX * normFwd + worldRightX * normStrafe) * speed,
      y: m.velocity.y, // preserve vertical (gravity / jump)
      z: (worldFwdZ * normFwd + worldRightZ * normStrafe) * speed,
    };
  }

  // -------------------------------------------------------------------------
  // Speed resolver
  // -------------------------------------------------------------------------

  /**
   * Returns the scalar horizontal speed (m/s) for the current movement state.
   *
   * During a slide the speed decays linearly from SLIDING (8.5 m/s) → 0 over
   * SLIDE_DURATION seconds; `slideTimer` counts down from SLIDE_DURATION to 0.
   */
  private _resolveSpeed(
    m: MovementStateData,
    s: StaminaData,
    _dt: number,
  ): number {
    if (m.isClimbing)  return MOVEMENT_SPEEDS.CLIMBING;
    if (m.isSliding) {
      // slideTimer: SLIDE_DURATION → 0  →  progress: 1 → 0
      const progress = m.slideTimer / SLIDE_DURATION;
      return MOVEMENT_SPEEDS.SLIDING * progress;
    }
    if (s.isSprinting) return MOVEMENT_SPEEDS.SPRINTING;
    if (m.isCrouching) return MOVEMENT_SPEEDS.CROUCHING;
    return MOVEMENT_SPEEDS.STANDING;
  }

  // -------------------------------------------------------------------------
  // Input helpers
  // -------------------------------------------------------------------------

  /** True when any WASD movement key is held. */
  private _isMoving(): boolean {
    return this.keys.KeyW || this.keys.KeyA || this.keys.KeyS || this.keys.KeyD;
  }

  // -------------------------------------------------------------------------
  // Input listeners
  // -------------------------------------------------------------------------

  private _bindInputListeners(): void {
    window.addEventListener('keydown', this._onKeyDown);
    window.addEventListener('keyup', this._onKeyUp);
  }

  /**
   * Removes DOM event listeners. Call when the system is torn down to avoid
   * memory leaks between mission loads.
   */
  dispose(): void {
    window.removeEventListener('keydown', this._onKeyDown);
    window.removeEventListener('keyup', this._onKeyUp);
  }

  private readonly _onKeyDown = (e: KeyboardEvent): void => {
    const code = e.code as TrackedKey;
    if (code in this.keys) {
      this.keys[code] = true;
    }
    // Latch C press so it fires exactly once per physical key press, even if
    // fixedUpdate runs multiple times before the next input event.
    if (e.code === 'KeyC' && !e.repeat) {
      this.crouchPressed = true;
    }
    // Latch F press (rising edge only) for vault initiation.
    if (e.code === 'KeyF' && !e.repeat) {
      this.vaultPressed = true;
    }
  };

  private readonly _onKeyUp = (e: KeyboardEvent): void => {
    const code = e.code as TrackedKey;
    if (code in this.keys) {
      this.keys[code] = false;
    }
  };
}

// ---------------------------------------------------------------------------
// Helpers
// ---------------------------------------------------------------------------

/**
 * Quadratic Bezier interpolation.
 * P(t) = (1-t)² · p0 + 2(1-t)t · p1 + t² · p2
 *
 * @param p0 Start point
 * @param p1 Arc peak (control point)
 * @param p2 End point
 * @param t  Normalised time in [0, 1]
 */
function _bezier(
  p0: { x: number; y: number; z: number },
  p1: { x: number; y: number; z: number },
  p2: { x: number; y: number; z: number },
  t: number,
): { x: number; y: number; z: number } {
  const mt  = 1 - t;
  const mt2 = mt * mt;
  const t2  = t * t;
  const c   = 2 * mt * t;
  return {
    x: mt2 * p0.x + c * p1.x + t2 * p2.x,
    y: mt2 * p0.y + c * p1.y + t2 * p2.y,
    z: mt2 * p0.z + c * p1.z + t2 * p2.z,
  };
}
