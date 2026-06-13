/**
 * CameraSystem.ts
 *
 * Pointer-lock mouse-look, lean, and ADS for the player camera.
 *
 * Requirements: 3.1, 3.2, 3.3, 3.4, 3.5, 3.6
 */

import type { System, EntityId } from '../ecs/types';
import type { World } from '../ecs/World';
import { UniversalCamera } from '@babylonjs/core/Cameras/universalCamera';
import { Tools } from '@babylonjs/core/Misc/tools';
import { MovementStateComponent } from '../components/MovementStateComponent';
import { TransformComponent } from '../components/TransformComponent';

// ---------------------------------------------------------------------------
// Constants
// ---------------------------------------------------------------------------

const DEFAULT_SENSITIVITY = 0.002;
const PITCH_MIN = Tools.ToRadians(-80);
const PITCH_MAX = Tools.ToRadians(80);

/** Eye-height above the capsule base-centre (metres). */
const EYE_HEIGHT = 1.7;

/** Default FOV in radians. */
const FOV_DEFAULT = Tools.ToRadians(75);
/** ADS FOV in radians. */
const FOV_ADS = Tools.ToRadians(55);
/** ADS lerp duration in seconds. */
const ADS_DURATION = 0.12;

// ---------------------------------------------------------------------------
// CameraSystem
// ---------------------------------------------------------------------------

export class CameraSystem implements System {
  private readonly camera: UniversalCamera;
  private readonly canvas: HTMLCanvasElement;
  private readonly world: World;
  private readonly playerEntityId: EntityId;
  private readonly onPause?: () => void;

  /** Yaw (radians) — rotation around Y. Positive = clockwise when viewed from above. */
  private yaw = 0;
  /** Pitch (radians) — rotation around X. */
  private pitch = 0;

  /** Pending mouse delta accumulated from mousemove events before being consumed in update(). */
  private pendingDx = 0;
  private pendingDy = 0;

  private isPointerLocked = false;

  /**
   * Pending recoil to apply this frame, injected by WeaponSystem.
   * Consumed once in update().
   */
  private recoilPitchPending = 0;
  private recoilYawPending = 0;

  /** ADS state. */
  private adsActive = false;
  /** 0 = default FOV, 1 = ADS FOV. */
  private adsFovT = 0;

  constructor(
    camera: UniversalCamera,
    canvas: HTMLCanvasElement,
    world: World,
    playerEntityId: EntityId,
    onPause?: () => void,
  ) {
    this.camera = camera;
    this.canvas = canvas;
    this.world = world;
    this.playerEntityId = playerEntityId;
    this.onPause = onPause;

    this._bindInputListeners();
  }

  // ---------------------------------------------------------------------------
  // Public API
  // ---------------------------------------------------------------------------

  /** Returns the current camera yaw in radians. Used by MovementSystem. */
  getYaw(): number {
    return this.yaw;
  }

  /**
   * Inject recoil from WeaponSystem.
   * Values are accumulated and applied once in the next update() call.
   */
  addRecoil(pitchKick: number, yawKick: number): void {
    this.recoilPitchPending += pitchKick;
    this.recoilYawPending += yawKick;
  }

  // ---------------------------------------------------------------------------
  // System interface
  // ---------------------------------------------------------------------------

  update(dt: number): void {
    // --- Apply pending mouse delta ---
    if (this.isPointerLocked) {
      this.yaw += this.pendingDx * DEFAULT_SENSITIVITY;
      this.pitch += this.pendingDy * DEFAULT_SENSITIVITY;
    }
    this.pendingDx = 0;
    this.pendingDy = 0;

    // --- Apply recoil ---
    this.pitch -= this.recoilPitchPending;   // recoil pushes pitch up (negative direction)
    this.yaw += this.recoilYawPending;
    this.recoilPitchPending = 0;
    this.recoilYawPending = 0;

    // Clamp pitch
    this.pitch = Math.max(PITCH_MIN, Math.min(PITCH_MAX, this.pitch));

    // --- ADS FOV lerp ---
    const adsTarget = this.adsActive ? 1 : 0;
    const adsSpeed = dt / ADS_DURATION;
    this.adsFovT += (adsTarget - this.adsFovT) * Math.min(adsSpeed, 1);
    this.camera.fov = FOV_DEFAULT + (FOV_ADS - FOV_DEFAULT) * this.adsFovT;

    // --- Sync position from ECS transform + eye height + lean ---
    const movement = this.world.getComponent(this.playerEntityId, MovementStateComponent);
    const leanOffset = movement?.leanOffset ?? 0;

    // Camera position = capsule-base position + eye height.
    // We read the camera's own x/z since the capsule sync happens in main.ts render loop
    // before runner.tick, so transform already reflects the new physics position.
    const transform = this._getTransform();
    if (transform) {
      // Compute the lateral lean vector (perpendicular to forward direction, in XZ plane).
      // Right vector: (cos(yaw), 0, -sin(yaw))
      const leanX = Math.cos(this.yaw) * leanOffset;
      const leanZ = -Math.sin(this.yaw) * leanOffset;

      this.camera.position.x = transform.position.x + leanX;
      this.camera.position.y = transform.position.y + EYE_HEIGHT + (movement?.isCrouching ? -0.4 : 0);
      this.camera.position.z = transform.position.z + leanZ;
    }

    // --- Apply yaw/pitch to Babylon camera rotation ---
    // TargetCamera.rotation: x = pitch, y = yaw, z = roll
    this.camera.rotation.x = this.pitch;
    this.camera.rotation.y = this.yaw;
    this.camera.rotation.z = 0;
  }

  // ---------------------------------------------------------------------------
  // Private helpers
  // ---------------------------------------------------------------------------

  private _getTransform() {
    return this.world.getComponent(this.playerEntityId, TransformComponent);
  }

  private _bindInputListeners(): void {
    // Pointer lock on canvas click
    this.canvas.addEventListener('click', this._onCanvasClick);
    // Mouse look
    document.addEventListener('mousemove', this._onMouseMove);
    // Pointer lock change / escape
    document.addEventListener('pointerlockchange', this._onPointerLockChange);
    document.addEventListener('mozpointerlockchange', this._onPointerLockChange);
    // Right-mouse-button for ADS
    this.canvas.addEventListener('mousedown', this._onMouseDown);
    this.canvas.addEventListener('mouseup', this._onMouseUp);
    this.canvas.addEventListener('contextmenu', this._onContextMenu);
  }

  dispose(): void {
    this.canvas.removeEventListener('click', this._onCanvasClick);
    document.removeEventListener('mousemove', this._onMouseMove);
    document.removeEventListener('pointerlockchange', this._onPointerLockChange);
    document.removeEventListener('mozpointerlockchange', this._onPointerLockChange);
    this.canvas.removeEventListener('mousedown', this._onMouseDown);
    this.canvas.removeEventListener('mouseup', this._onMouseUp);
    this.canvas.removeEventListener('contextmenu', this._onContextMenu);
  }

  // ---------------------------------------------------------------------------
  // Event handlers
  // ---------------------------------------------------------------------------

  private readonly _onCanvasClick = (): void => {
    if (!this.isPointerLocked) {
      this.canvas.requestPointerLock();
    }
  };

  private readonly _onMouseMove = (e: MouseEvent): void => {
    if (!this.isPointerLocked) return;
    this.pendingDx += e.movementX;
    this.pendingDy += e.movementY;
  };

  private readonly _onPointerLockChange = (): void => {
    const locked =
      document.pointerLockElement === (this.canvas as unknown as Element) ||
      // eslint-disable-next-line @typescript-eslint/no-explicit-any
      (document as any).mozPointerLockElement === this.canvas;
    this.isPointerLocked = locked;
    if (!locked) {
      // Pointer lock released (Escape key or programmatic)
      this.onPause?.();
    }
  };

  private readonly _onMouseDown = (e: MouseEvent): void => {
    if (e.button === 2) {
      this.adsActive = true;
    }
  };

  private readonly _onMouseUp = (e: MouseEvent): void => {
    if (e.button === 2) {
      this.adsActive = false;
    }
  };

  private readonly _onContextMenu = (e: Event): void => {
    // Prevent right-click context menu while in game
    e.preventDefault();
  };
}
