/**
 * WeaponSystem.ts
 *
 * Hitscan fire, reload, and recoil for the player weapon.
 *
 * Requirements: 4.1, 4.2, 4.4, 4.5, 4.6, 4.7, 4.8
 */

import type { System, EntityId } from '../ecs/types';
import type { World } from '../ecs/World';
import type { Scene } from '@babylonjs/core/scene';
import { UniversalCamera } from '@babylonjs/core/Cameras/universalCamera';
import { Vector3 } from '@babylonjs/core/Maths/math.vector';
import { Ray } from '@babylonjs/core/Culling/ray';
import type { CombatSystem } from './CombatSystem';
import type { AudioAdapter } from '../engine/AudioAdapter';
import { WeaponComponent } from '../components/WeaponComponent';

// ---------------------------------------------------------------------------
// Weapon definitions
// ---------------------------------------------------------------------------

interface WeaponDef {
  magazineSize: number;
  reserveAmmo: number;
  damage: number;
  reloadDuration: number;
  recoilProfile: { up: number; lateral: number; recovery: number };
  spreadCone: number;
}

const WEAPON_DEFS: Record<string, WeaponDef> = {
  PISTOL: {
    magazineSize: 15,
    reserveAmmo: 60,
    damage: 25,
    reloadDuration: 1.8,
    recoilProfile: { up: 0.03, lateral: 0.01, recovery: 0.15 },
    spreadCone: 0.01,
  },
};

// ---------------------------------------------------------------------------
// WeaponSystem
// ---------------------------------------------------------------------------

export class WeaponSystem implements System {
  private readonly world: World;
  private readonly scene: Scene;
  private readonly camera: UniversalCamera;
  private readonly combatSystem: CombatSystem;
  private readonly playerEntityId: EntityId;
  /** Optional callback to feed recoil back to CameraSystem.
   * Set via setRecoilCallback() after construction.
   */
  private recoilCallback?: (pitchKick: number, yawKick: number) => void;

  constructor(
    world: World,
    scene: Scene,
    camera: UniversalCamera,
    combatSystem: CombatSystem,
    playerEntityId: EntityId,
    _audioAdapter?: AudioAdapter,
  ) {
    this.world = world;
    this.scene = scene;
    this.camera = camera;
    this.combatSystem = combatSystem;
    this.playerEntityId = playerEntityId;
    // audioAdapter reserved for future sound effects (fire, reload, dry-fire)

    this._bindInputListeners();
  }

  // ---------------------------------------------------------------------------
  // Public API
  // ---------------------------------------------------------------------------

  /** Wire in the CameraSystem recoil method after both systems are constructed. */
  setRecoilCallback(cb: (pitchKick: number, yawKick: number) => void): void {
    this.recoilCallback = cb;
  }

  // ---------------------------------------------------------------------------
  // System interface
  // ---------------------------------------------------------------------------

  update(dt: number): void {
    const weapon = this.world.getComponent(this.playerEntityId, WeaponComponent);
    if (!weapon) return;

    // Tick reload timer
    if (weapon.isReloading) {
      weapon.reloadTimer -= dt;
      if (weapon.reloadTimer <= 0) {
        // Replenish ammo
        const needed = weapon.magazineSize - weapon.magazine;
        const replenish = Math.min(needed, weapon.reserveAmmo);
        weapon.magazine += replenish;
        weapon.reserveAmmo -= replenish;
        weapon.isReloading = false;
        weapon.reloadTimer = 0;
      }
    }
  }

  dispose(): void {
    window.removeEventListener('keydown', this._onKeyDown);
    window.removeEventListener('mousedown', this._onMouseDown);
  }

  // ---------------------------------------------------------------------------
  // Fire
  // ---------------------------------------------------------------------------

  private fire(): void {
    const weapon = this.world.getComponent(this.playerEntityId, WeaponComponent);
    if (!weapon) return;
    if (weapon.isReloading) return;

    if (weapon.magazine <= 0) {
      // Dry-fire
      console.log('[WeaponSystem] Dry fire — no ammo in magazine.');
      if (weapon.reserveAmmo > 0) {
        this.reload();
      }
      return;
    }

    // Decrement magazine
    weapon.magazine -= 1;
    this.combatSystem['score'].shotsFired += 1;

    // Determine weapon def for damage value
    const def = WEAPON_DEFS[weapon.type] ?? WEAPON_DEFS['PISTOL'];

    // Cast ray from camera
    const origin = this.camera.position.clone();
    const forward = this._getCameraForward();

    // Apply spread cone
    if (weapon.spreadCone > 0) {
      const spread = weapon.spreadCone;
      forward.x += (Math.random() - 0.5) * spread * 2;
      forward.y += (Math.random() - 0.5) * spread * 2;
      forward.z += (Math.random() - 0.5) * spread * 2;
      forward.normalize();
    }

    const ray = new Ray(origin, forward, 1000);
    const hit = this.scene.pickWithRay(ray);

    if (hit?.hit && hit.pickedMesh) {
      const meta = hit.pickedMesh.metadata as { entityId?: EntityId } | null;
      if (meta?.entityId !== undefined) {
        this.combatSystem.applyDamage(meta.entityId, def.damage, 'BODY', this.playerEntityId);
        this.combatSystem['score'].shotsHit += 1;
      }
    }

    // Apply recoil
    const pitchKick = def.recoilProfile.up;
    const yawKick = (Math.random() - 0.5) * def.recoilProfile.lateral * 2;
    this.recoilCallback?.(pitchKick, yawKick);

    console.log(
      `[WeaponSystem] Fire — mag: ${weapon.magazine}/${weapon.magazineSize}  reserve: ${weapon.reserveAmmo}`,
    );
  }

  // ---------------------------------------------------------------------------
  // Reload
  // ---------------------------------------------------------------------------

  private reload(): void {
    const weapon = this.world.getComponent(this.playerEntityId, WeaponComponent);
    if (!weapon) return;
    if (weapon.isReloading) return;
    if (weapon.magazine >= weapon.magazineSize) return;
    if (weapon.reserveAmmo <= 0) return;

    weapon.isReloading = true;
    weapon.reloadTimer = weapon.reloadDuration;
    console.log('[WeaponSystem] Reloading…');
  }

  // ---------------------------------------------------------------------------
  // Helpers
  // ---------------------------------------------------------------------------

  /** Returns the camera's world-space forward direction as a normalised Vector3. */
  private _getCameraForward(): Vector3 {
    // camera.rotation: x=pitch, y=yaw, z=roll
    const pitch = this.camera.rotation.x;
    const yaw = this.camera.rotation.y;

    // Forward in a right-handed system with +Y up:
    //   forward.x =  sin(yaw) * cos(pitch)
    //   forward.y = -sin(pitch)
    //   forward.z =  cos(yaw) * cos(pitch)
    const cosPitch = Math.cos(pitch);
    return new Vector3(
      Math.sin(yaw) * cosPitch,
      -Math.sin(pitch),
      Math.cos(yaw) * cosPitch,
    );
  }

  // ---------------------------------------------------------------------------
  // Input listeners
  // ---------------------------------------------------------------------------

  private _bindInputListeners(): void {
    window.addEventListener('mousedown', this._onMouseDown);
    window.addEventListener('keydown', this._onKeyDown);
  }

  private readonly _onMouseDown = (e: MouseEvent): void => {
    if (e.button === 0) {
      this.fire();
    }
  };

  private readonly _onKeyDown = (e: KeyboardEvent): void => {
    if (e.code === 'KeyR' && !e.repeat) {
      this.reload();
    }
  };
}
