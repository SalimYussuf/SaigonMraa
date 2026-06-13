/**
 * main.ts — Saigon M.R.A.A. MVP entry point.
 *
 * Wires together engine, physics, ECS, systems, and a test room so the
 * player can walk around with mouse-look from a fresh `npm run dev`.
 *
 * Requirements: 1.1, 1.5, 1.6
 */

import { BabylonEngine } from './engine/BabylonEngine';
import { PhysicsAdapter } from './engine/PhysicsAdapter';
import { World } from './ecs/World';
import { SystemRunner } from './ecs/SystemRunner';
import { EventBus } from './utils/EventBus';
import { MovementSystem } from './systems/MovementSystem';
import { CameraSystem } from './systems/CameraSystem';
import { CombatSystem } from './systems/CombatSystem';
import { WeaponSystem } from './systems/WeaponSystem';
import { createTestScene } from './scenes/TestScene';

import { UniversalCamera } from '@babylonjs/core/Cameras/universalCamera';
import { Vector3 } from '@babylonjs/core/Maths/math.vector';
import { Color3 } from '@babylonjs/core/Maths/math.color';
import { Tools } from '@babylonjs/core/Misc/tools';
import { MeshBuilder } from '@babylonjs/core/Meshes/meshBuilder';
import { StandardMaterial } from '@babylonjs/core/Materials/standardMaterial';
import { PhysicsImpostor } from '@babylonjs/core/Physics/v1/physicsImpostor';
// Side-effect: augments Scene with enablePhysics() — already done by PhysicsAdapter
// but we need it here too for the cylinder impostor.
import '@babylonjs/core/Physics/v1/physicsEngineComponent';

import {
  TransformComponent,
  HealthComponent,
  StaminaComponent,
  MovementStateComponent,
  WeaponComponent,
  WeaponType,
} from './components';

// ---------------------------------------------------------------------------
// Bootstrap
// ---------------------------------------------------------------------------

async function main(): Promise<void> {
  const canvas = document.getElementById('render-canvas') as HTMLCanvasElement | null;
  if (!canvas) throw new Error('No #render-canvas found in DOM');

  // -------------------------------------------------------------------------
  // 1. Engine
  // -------------------------------------------------------------------------
  const engineWrapper = BabylonEngine.init(canvas);
  const scene = engineWrapper.createScene();

  // -------------------------------------------------------------------------
  // 2. Physics (async)
  // -------------------------------------------------------------------------
  const physicsAdapter = new PhysicsAdapter();
  await physicsAdapter.init(scene);

  // -------------------------------------------------------------------------
  // 3. Test scene geometry
  // -------------------------------------------------------------------------
  createTestScene(scene, physicsAdapter);

  // -------------------------------------------------------------------------
  // 4. ECS
  // -------------------------------------------------------------------------
  const world = new World();
  const eventBus = new EventBus();
  const runner = new SystemRunner();

  // -------------------------------------------------------------------------
  // 5. Player entity
  // -------------------------------------------------------------------------
  const playerId = world.createEntity();

  world.addComponent(playerId, TransformComponent, {
    position: { x: 0, y: 1.0, z: 0 },
    rotation: { x: 0, y: 0, z: 0, w: 1 },
    scale: { x: 1, y: 1, z: 1 },
  });
  world.addComponent(playerId, HealthComponent, {
    health: 100,
    maxHealth: 100,
    armor: 50,
    maxArmor: 100,
    isAlive: true,
    lastDamageTime: 0,
  });
  world.addComponent(playerId, StaminaComponent, {
    stamina: 100,
    maxStamina: 100,
    isSprinting: false,
  });
  world.addComponent(playerId, MovementStateComponent, {
    isCrouching: false,
    isSliding: false,
    slideTimer: 0,
    isClimbing: false,
    isVaulting: false,
    leanOffset: 0,
    isGrounded: true,
    velocity: { x: 0, y: 0, z: 0 },
  });
  world.addComponent(playerId, WeaponComponent, {
    type: WeaponType.PISTOL,
    magazine: 15,
    magazineSize: 15,
    reserveAmmo: 60,
    isReloading: false,
    reloadTimer: 0,
    reloadDuration: 1.8,
    recoilProfile: { up: 0.03, lateral: 0.01, recovery: 0.15 },
    spreadCone: 0.01,
  });

  // -------------------------------------------------------------------------
  // 6. Babylon camera — detach built-in controls; we drive it ourselves
  // -------------------------------------------------------------------------
  const camera = new UniversalCamera('playerCam', new Vector3(0, 1.7, 0), scene);
  camera.minZ = 0.1;
  camera.fov = Tools.ToRadians(75);
  camera.detachControl();

  // -------------------------------------------------------------------------
  // 7. Player physics capsule (v1 PhysicsImpostor — cylinder approximation)
  // -------------------------------------------------------------------------
  const playerMesh = MeshBuilder.CreateCylinder(
    'playerCapsule',
    { height: 1.8, diameter: 0.6, tessellation: 8 },
    scene,
  );
  playerMesh.position = new Vector3(0, 0.9, 0);
  playerMesh.isVisible = false;

  const physicsPlugin = scene.getPhysicsEngine();
  const usePhysics = physicsPlugin !== null;

  if (usePhysics) {
    playerMesh.physicsImpostor = new PhysicsImpostor(
      playerMesh,
      PhysicsImpostor.CylinderImpostor,
      { mass: 80, restitution: 0.0, friction: 0.8 },
      scene,
    );
    // Prevent the capsule from tipping over by zeroing angular velocity each frame.
    // We do this in the render loop rather than via constraints for simplicity.
  }

  // -------------------------------------------------------------------------
  // 8. Dummy enemy targets
  // -------------------------------------------------------------------------
  const enemyMat = new StandardMaterial('enemyMat', scene);
  enemyMat.diffuseColor = new Color3(0.9, 0.15, 0.15);
  enemyMat.emissiveColor = new Color3(0.3, 0.0, 0.0);

  interface EnemyDef { pos: Vector3 }
  const enemyDefs: EnemyDef[] = [
    { pos: new Vector3(5, 0.9, 8)  },
    { pos: new Vector3(-5, 0.9, 10) },
  ];

  for (const def of enemyDefs) {
    const enemyId = world.createEntity();

    world.addComponent(enemyId, HealthComponent, {
      health: 80,
      maxHealth: 80,
      armor: 20,
      maxArmor: 50,
      isAlive: true,
      lastDamageTime: 0,
    });

    const enemyMesh = MeshBuilder.CreateBox(
      `enemy_${enemyId}`,
      { width: 0.6, height: 1.8, depth: 0.6 },
      scene,
    );
    enemyMesh.position = def.pos.clone();
    enemyMesh.material = enemyMat;
    // Tag mesh so WeaponSystem ray-picks can look up the entity
    enemyMesh.metadata = { entityId: enemyId };

    // Hide mesh when entity dies
    eventBus.on('entity:died', ({ entityId }) => {
      if (entityId === enemyId) {
        enemyMesh.isVisible = false;
      }
    });
  }

  // -------------------------------------------------------------------------
  // 9. Systems
  // -------------------------------------------------------------------------
  const scoreAcc = {
    shotsFired: 0,
    shotsHit: 0,
    enemiesArrested: 0,
    enemiesKilled: 0,
    civiliansKilled: 0,
    civiliansSaved: 0,
    evidenceCollected: 0,
    elapsedTime: 0,
    alarmTriggered: false,
  };

  const combatSystem = new CombatSystem(world, eventBus, scoreAcc);

  const cameraSystem = new CameraSystem(camera, canvas, world, playerId, () => {
    console.log('[main] Paused (pointer lock released)');
  });

  const movementSystem = new MovementSystem(
    world,
    () => cameraSystem.getYaw(),
    (_entityId: number) => false, // isNearClimbable stub
  );

  const weaponSystem = new WeaponSystem(
    world,
    scene,
    camera,
    combatSystem,
    playerId,
  );
  // Wire recoil from WeaponSystem back into CameraSystem
  weaponSystem.setRecoilCallback((pitchKick, yawKick) => {
    cameraSystem.addRecoil(pitchKick, yawKick);
  });

  runner.addSystem(movementSystem);
  runner.addSystem(cameraSystem);
  runner.addSystem(combatSystem);
  runner.addSystem(weaponSystem);

  // -------------------------------------------------------------------------
  // 10. Render loop
  // -------------------------------------------------------------------------
  let lastTime = performance.now();

  engineWrapper.runRenderLoop(() => {
    const now = performance.now();
    const dtMs = Math.min(now - lastTime, 100); // cap at 100 ms to prevent spiral on tab resume
    lastTime = now;

    // --- Physics capsule → ECS transform sync ---
    const transform = world.getComponent(playerId, TransformComponent)!;
    transform.position.x = playerMesh.position.x;
    transform.position.y = playerMesh.position.y;
    transform.position.z = playerMesh.position.z;

    // --- ECS velocity → physics capsule ---
    const movement = world.getComponent(playerId, MovementStateComponent)!;
    if (usePhysics && playerMesh.physicsImpostor) {
      const currentY = playerMesh.physicsImpostor.getLinearVelocity()?.y ?? 0;
      playerMesh.physicsImpostor.setLinearVelocity(
        new Vector3(movement.velocity.x, currentY, movement.velocity.z),
      );
      // Lock rotation so the capsule stays upright
      playerMesh.physicsImpostor.setAngularVelocity(Vector3.Zero());
    } else if (!usePhysics) {
      // No physics — directly move the mesh
      playerMesh.position.x += movement.velocity.x * (dtMs / 1000);
      playerMesh.position.y = 0.9; // pin to ground
      playerMesh.position.z += movement.velocity.z * (dtMs / 1000);
    }

    // --- Tick all systems ---
    runner.tick(dtMs);

    // --- HUD updates ---
    const hp = world.getComponent(playerId, HealthComponent)!;
    const wpn = world.getComponent(playerId, WeaponComponent)!;
    const sta = world.getComponent(playerId, StaminaComponent)!;

    const healthEl = document.getElementById('health-bar-container');
    if (healthEl) {
      healthEl.textContent = `HP: ${Math.ceil(hp.health)} / ${hp.maxHealth}  AR: ${Math.ceil(hp.armor)}`;
    }

    const ammoEl = document.getElementById('ammo-display');
    if (ammoEl) {
      ammoEl.textContent = `${wpn.magazine} / ${wpn.reserveAmmo}${wpn.isReloading ? ' [RELOADING]' : ''}`;
    }

    const staminaEl = document.getElementById('stamina-warning');
    if (staminaEl) {
      staminaEl.style.display = sta.stamina < 25 ? 'block' : 'none';
      staminaEl.textContent = `STAMINA LOW: ${Math.ceil(sta.stamina)}`;
    }

    // Crosshair (rendered once)
    const crosshairEl = document.getElementById('crosshair');
    if (crosshairEl && !crosshairEl.innerHTML) {
      crosshairEl.innerHTML =
        '<svg width="20" height="20"><circle cx="10" cy="10" r="3" fill="white" opacity="0.8"/></svg>';
    }

    scene.render();
  });
}

main().catch(console.error);
