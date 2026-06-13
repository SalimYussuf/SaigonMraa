# Design Document: Saigon FPS — M.R.A.A. Tactical Operations

## Overview

Saigon FPS is a single-player, browser-based first-person shooter built on Babylon.js (WebGL 2.0). The player controls an officer of the Saigon Mobile Rapid Action Unit across 10–15 escalating missions set in the urban districts of Ho Chi Minh City. The game runs entirely in the browser, loads under 30 MB initially, and targets a minimum of 30 FPS on baseline hardware.

The design centers on four pillars:
- **Tactical combat** — weapon handling, cover usage, non-lethal arrests
- **Atmospheric world** — Saigon-specific visuals, positional audio, day/night cycles
- **Performance discipline** — LOD, texture streaming, Draco compression, <30 MB first load
- **Extensibility** — component/ECS architecture that makes adding missions, weapons, and AI archetypes straightforward

### Technology Stack Summary

| Layer | Choice |
|---|---|
| 3D Engine | Babylon.js 6.x (WebGL 2.0) |
| Physics | Havok via `@babylonjs/havok`, fallback to `cannon-es` |
| Audio | Howler.js 2.x (positional audio) |
| UI / HUD | HTML + CSS overlay (no canvas for 2D UI) |
| Build | Vite 5.x + TypeScript 5.x |
| Asset Pipeline | Blender → glTF/glb (Draco), KTX2/BasisU textures |
| Networking (stretch) | WebSocket (native browser API), authoritative-host model |

---

## Architecture

### High-Level System Diagram

```
┌──────────────────────────────────────────────────────────────────────┐
│                          Browser Tab                                  │
│                                                                        │
│  ┌─────────────┐   ┌──────────────────────────────────────────────┐  │
│  │  HTML / CSS  │   │                Game Engine                   │  │
│  │  UI Overlay  │   │                                              │  │
│  │  (HUD, Menus)│   │  ┌──────────┐  ┌──────────┐  ┌──────────┐  │  │
│  └──────┬───────┘   │  │ Scene Mgr│  │ Asset Mgr│  │ Audio Mgr│  │  │
│         │ DOM events│  └────┬─────┘  └────┬─────┘  └────┬─────┘  │  │
│         │           │       │              │              │         │  │
│         │           │  ┌────▼─────────────▼──────────────▼─────┐  │  │
│         │           │  │           World / ECS Core             │  │  │
│         │           │  │  Systems: Movement, Combat, AI, Phys.  │  │  │
│         │           │  └────────────────┬───────────────────────┘  │  │
│         │           │                   │                           │  │
│         │           │  ┌────────────────▼───────────────────────┐  │  │
│         │           │  │           Babylon.js Layer              │  │  │
│         │           │  │  Engine · Scene · Meshes · Materials    │  │  │
│         │           │  │  PhysicsPlugin · PostProcess            │  │  │
│         │           │  └────────────────────────────────────────┘  │  │
│         └───────────┘                                               │  │
└──────────────────────────────────────────────────────────────────────┘
```

### Layered Architecture

The codebase is split into four layers, each depending only on layers below it:

```
Layer 4:  Game Logic      — Mission, Campaign, Score, Save
Layer 3:  Systems         — Movement, Combat, AI, Physics, Audio, HUD
Layer 2:  ECS Core        — World, Entity, ComponentStore, SystemRunner
Layer 1:  Engine Adapters — BabylonEngine, PhysicsAdapter, AudioAdapter
```

### Module Structure

```
src/
  engine/
    BabylonEngine.ts          # Canvas init, WebGL detection, render loop
    PhysicsAdapter.ts         # Havok / Cannon-es plugin selection
    AudioAdapter.ts           # Howler.js wrapper
    AssetManager.ts           # glTF streaming, KTX2 loading, LOD builder
  ecs/
    World.ts                  # Entity creation/destruction, component registry
    ComponentStore.ts         # Typed component arrays per component type
    SystemRunner.ts           # Fixed/variable tick dispatch
    types.ts                  # EntityId, Component interface
  systems/
    MovementSystem.ts
    CameraSystem.ts
    WeaponSystem.ts
    CombatSystem.ts
    AISystem.ts
    AlarmSystem.ts
    PhysicsSystem.ts
    AudioSystem.ts
    HUDSystem.ts
    MissionSystem.ts
    ScoreSystem.ts
    SaveSystem.ts
  components/
    TransformComponent.ts
    PhysicsBodyComponent.ts
    HealthComponent.ts
    WeaponComponent.ts
    AIComponent.ts
    AudioEmitterComponent.ts
    LODComponent.ts
    DestructibleComponent.ts
    EquipmentComponent.ts
    CivilianComponent.ts
    MissionObjectiveComponent.ts
  missions/
    MissionLoader.ts
    MissionConfig.ts          # Typed mission definition interface
    missions/                 # Per-mission JSON/TS configs (mission01.ts … mission15.ts)
  ui/
    HUDController.ts
    MenuController.ts
    BriefingController.ts
    DebriefController.ts
  utils/
    MathUtils.ts
    NavMesh.ts
    EventBus.ts
    Logger.ts
  main.ts                     # Entry point; bootstraps engine + campaign
```

### Entity-Component-System (ECS) Architecture

The game uses a lightweight ECS to keep systems decoupled from entity data. The design deliberately avoids a "full" archetype ECS (which adds complexity) and instead uses a component-map approach sufficient for a single-player browser game.

**Core concepts:**

- `EntityId` — unique number (auto-incremented counter)
- `Component` — plain TypeScript class/struct holding only data
- `System` — class with `update(dt: number)` that queries components via `World`
- `World` — owns the `ComponentStore` and exposes `query<T>()` to systems
- `EventBus` — publish/subscribe for cross-system communication (damage dealt, enemy died, etc.)

```typescript
// ECS types sketch
type EntityId = number;

interface System {
  update(dt: number): void;
}

class World {
  private nextId = 0;
  private store = new ComponentStore();

  createEntity(): EntityId { return this.nextId++; }
  addComponent<T>(id: EntityId, comp: T): void { this.store.set(id, comp); }
  getComponent<T>(id: EntityId, type: ComponentType<T>): T | undefined;
  query<T>(type: ComponentType<T>): Iterable<[EntityId, T]>;
  destroyEntity(id: EntityId): void { this.store.deleteAll(id); }
}
```

### Game Loop

The main loop runs via Babylon.js `Engine.runRenderLoop`. Fixed-step physics and AI run at 60 Hz; rendering runs as fast as possible (capped at 60 fps via engine settings). Variable-tick systems (HUD, audio) run in the render loop.

```
onEachFrame(dt_ms):
  fixedAccumulator += dt_ms
  WHILE fixedAccumulator >= FIXED_STEP_MS (16.67 ms):
    physicsSystem.fixedUpdate(FIXED_STEP_MS)
    movementSystem.fixedUpdate(FIXED_STEP_MS)
    aiSystem.fixedUpdate(FIXED_STEP_MS)
    alarmSystem.fixedUpdate(FIXED_STEP_MS)
    fixedAccumulator -= FIXED_STEP_MS
  cameraSystem.update(dt_ms)
  weaponSystem.update(dt_ms)
  combatSystem.update(dt_ms)
  audioSystem.update(dt_ms)
  hudSystem.update(dt_ms)
  missionSystem.update(dt_ms)
  babylon.scene.render()
```

---

## Components and Interfaces

### Core Component Definitions

```typescript
// TransformComponent — owned by every spatial entity
interface TransformComponent {
  position: Vector3;     // world position
  rotation: Quaternion;  // world rotation
  scale: Vector3;
}

// HealthComponent — player and enemies
interface HealthComponent {
  health: number;        // current HP
  maxHealth: number;
  armor: number;         // current armor
  maxArmor: number;
  isAlive: boolean;
  lastDamageTime: number; // timestamp for regen cooldown
}

// WeaponComponent — current weapon state
interface WeaponComponent {
  type: WeaponType;      // PISTOL | SMG | SHOTGUN | ASSAULT_RIFLE | BATON
  magazine: number;
  magazineSize: number;
  reserveAmmo: number;
  isReloading: boolean;
  reloadTimer: number;
  reloadDuration: number;
  recoilProfile: RecoilProfile;
  spreadCone: number;    // radians; for Shotgun pellet spread
}

// StaminaComponent — player only
interface StaminaComponent {
  stamina: number;       // 0–100
  maxStamina: number;
  isSprinting: boolean;
}

// MovementStateComponent — player only
interface MovementStateComponent {
  isCrouching: boolean;
  isSliding: boolean;
  slideTimer: number;    // countdown from 0.8s
  isClimbing: boolean;
  leanOffset: number;    // –25cm to +25cm
  isGrounded: boolean;
  velocity: Vector3;
}

// AIComponent — enemies and civilians
interface AIComponent {
  archetype: AIArchetype; // THUG | GUNNER | SNIPER | BOSS_HVT | CIVILIAN
  state: AIState;         // IDLE | ALERT | COMBAT | COWERING | DEAD | ARRESTED
  detectionRadius: number;
  fovAngle: number;       // radians
  lastKnownPlayerPos: Vector3 | null;
  lostSightTimer: number;
  alertTimer: number;
  coverNodeId: EntityId | null;
  patrolPath: Vector3[];
  patrolIndex: number;
}

// PhysicsBodyComponent
interface PhysicsBodyComponent {
  impostorType: ImpostorType; // CAPSULE | BOX | SPHERE | CYLINDER
  mass: number;
  restitution: number;
  friction: number;
  isTrigger: boolean;
}

// AudioEmitterComponent
interface AudioEmitterComponent {
  soundKey: string;      // key into AudioAdapter sound map
  radius: number;        // max audible distance (m)
  volume: number;
  loop: boolean;
  isPlaying: boolean;
}

// DestructibleComponent
interface DestructibleComponent {
  type: DestructibleType; // MOTORBIKE | ELECTRICAL_BOX | THIN_WALL | GLASS | DOOR
  health: number;
  blastRadius: number;    // m; 0 = no blast
  effectType: EffectType; // EXPLOSION | STUN | SHATTER | OPEN
}

// EquipmentComponent — player only
interface EquipmentComponent {
  inventory: Map<EquipmentType, number>; // type → count
  maxCounts: Map<EquipmentType, number>;
}

// MissionObjectiveComponent — attached to objective trigger volumes
interface MissionObjectiveComponent {
  objectiveId: string;
  type: ObjectiveType;   // PRIMARY | SECONDARY
  isCompleted: boolean;
  isPrimary: boolean;
  description: string;
}

// LODComponent — meshes with distance-based detail reduction
interface LODComponent {
  meshIds: string[];      // Babylon mesh names per LOD level
  distances: number[];    // distances at which each level activates
  currentLOD: number;
}
```

### Key Interfaces

```typescript
// MissionConfig — the typed definition of one mission
interface MissionConfig {
  id: string;
  title: string;
  location: string;
  narrative: string;
  timeLimit: number;          // seconds
  dayNight: 'day' | 'night';
  glbPath: string;            // mission geometry
  navMeshPath: string;
  primaryObjectives: ObjectiveDef[];
  secondaryObjectives: ObjectiveDef[];
  enemySpawns: EnemySpawnDef[];
  reinforcementSpawns: ReinforcementSpawnDef[];
  destructibleObjects: DestructibleDef[];
  hvtEntityId?: string;       // present only if mission requires arrest
  maxCivilianCasualties: number;
  equipmentLoadout: Record<EquipmentType, number>;
  stealthBonusEligible: boolean;
}

// SaveData — persisted to local storage
interface SaveData {
  version: number;            // schema version for migration
  cumulativeScore: number;
  rank: Rank;
  completedMissions: string[];
  unlockedWeapons: WeaponType[];
  unlockedEquipment: EquipmentType[];
}

// ScoreAccumulator — live during a mission
interface ScoreAccumulator {
  elapsedTime: number;
  shotsFired: number;
  shotsHit: number;
  enemiesArrested: number;
  enemiesKilled: number;
  civiliansKilled: number;
  civiliansSaved: number;
  evidenceCollected: number;
  alarmTriggered: boolean;
}
```

---

## Data Models

### Weapon Definitions

Weapon stats are stored in a static configuration map rather than components (they don't change per-entity):

```typescript
const WEAPON_DEFS: Record<WeaponType, WeaponDef> = {
  PISTOL: {
    magazineSize: 15,
    reserveAmmo: 60,
    damage: 25,
    fireMode: 'semi',
    fireRate: 0,          // semi-auto — no rate limit beyond input
    reloadDuration: 1.8,
    recoilProfile: { up: 0.03, lateral: 0.01, recovery: 0.15 },
    hitScan: true,
    range: 80,            // metres
    spreadCone: 0.01,     // radians (while ADS)
    movingSpreadMult: 2.5,
  },
  SMG: {
    magazineSize: 30, reserveAmmo: 150, damage: 18, fireMode: 'auto',
    fireRate: 700,        // rounds per minute
    reloadDuration: 2.0,
    recoilProfile: { up: 0.025, lateral: 0.015, recovery: 0.10 },
    hitScan: true, range: 50, spreadCone: 0.02, movingSpreadMult: 3.0,
  },
  SHOTGUN: {
    magazineSize: 6, reserveAmmo: 30, damage: 15, /* per pellet */
    fireMode: 'pump', fireRate: 0, reloadDuration: 3.5,
    recoilProfile: { up: 0.12, lateral: 0.04, recovery: 0.40 },
    hitScan: false,       // 8 projectiles per shot
    pellets: 8, spreadCone: 0.08, range: 25, movingSpreadMult: 1.5,
  },
  ASSAULT_RIFLE: {
    magazineSize: 30, reserveAmmo: 120, damage: 30, fireMode: 'auto',
    fireRate: 600, reloadDuration: 2.4,
    recoilProfile: { up: 0.05, lateral: 0.02, recovery: 0.20 },
    hitScan: true, range: 150, spreadCone: 0.015, movingSpreadMult: 2.0,
  },
  BATON: {
    magazineSize: 0, reserveAmmo: 0, damage: 35, fireMode: 'melee',
    fireRate: 0, reloadDuration: 0,
    recoilProfile: { up: 0, lateral: 0, recovery: 0 },
    hitScan: false, range: 1.5, spreadCone: 0, movingSpreadMult: 1,
  },
};
```

### AI Archetype Definitions

```typescript
const AI_DEFS: Record<AIArchetype, AIArchetypeDef> = {
  THUG: {
    health: 60, armor: 0, detectionRadius: 15, fovAngle: Math.PI * 0.6,
    tactics: ['RUSH', 'MELEE_CLOSE'],
    weaponType: WeaponType.PISTOL,
    movementSpeed: 3.5,
  },
  GUNNER: {
    health: 80, armor: 20, detectionRadius: 25, fovAngle: Math.PI * 0.7,
    tactics: ['TAKE_COVER', 'SUPPRESS', 'FLANK'],
    weaponType: WeaponType.SMG,
    movementSpeed: 3.0,
  },
  SNIPER: {
    health: 60, armor: 0, detectionRadius: 60, fovAngle: Math.PI * 0.2,
    tactics: ['HOLD_POSITION', 'LASER_SIGHT'],
    weaponType: WeaponType.ASSAULT_RIFLE,
    movementSpeed: 1.5,
  },
  BOSS_HVT: {
    health: 200, armor: 80, detectionRadius: 30, fovAngle: Math.PI * 0.8,
    tactics: ['TAKE_COVER', 'GRENADE', 'CALL_REINFORCEMENTS'],
    weaponType: WeaponType.ASSAULT_RIFLE,
    movementSpeed: 2.8,
  },
};
```

### Score Formula

```typescript
function computeMissionScore(acc: ScoreAccumulator, config: MissionConfig): number {
  const accuracy = acc.shotsFired > 0
    ? Math.min(100, (acc.shotsHit / acc.shotsFired) * 100)
    : 100;

  const timeBonus = Math.max(0, config.timeLimit - acc.elapsedTime) * 2;
  const accuracyBonus = Math.floor(accuracy * 10);
  const arrestBonus = acc.enemiesArrested * 150;
  const civilianBonus = acc.civiliansSaved * 50;
  const evidenceBonus = acc.evidenceCollected * 100;
  const stealthBonus = !acc.alarmTriggered ? 300 : 0;
  const nonLethalBonus = acc.enemiesKilled === 0 ? 500 : 0;
  const civilianPenalty = acc.civiliansKilled * 200;

  const baseScore = 1000; // completing the mission
  return (
    baseScore + timeBonus + accuracyBonus + arrestBonus +
    civilianBonus + evidenceBonus + stealthBonus + nonLethalBonus -
    civilianPenalty
  );
}
```

### Save Data Schema (versioned JSON)

```json
{
  "version": 1,
  "cumulativeScore": 12450,
  "rank": "DETECTIVE",
  "completedMissions": ["mission01", "mission02", "mission03"],
  "unlockedWeapons": ["PISTOL", "SMG"],
  "unlockedEquipment": ["FLASHBANG", "SMOKE_GRENADE"]
}
```

Migration strategy: on load, compare `version` field; if lower than current schema version, run sequential migration functions `migrate_v1_to_v2()`, etc.

---

## Key Algorithms and System Designs

### Movement System

The `MovementSystem` owns the character physics capsule and translates input intent into velocity applied to the Havok capsule controller.

```
State machine:
  STANDING → (C pressed)    → CROUCHING
  STANDING → (Shift + move) → SPRINTING
  SPRINTING → (C pressed)   → SLIDING (0.8s) → CROUCHING
  CROUCHING → (C pressed)   → STANDING
  ANY → (near climbable)    → CLIMBING
  CLIMBING → (leave surface)→ STANDING

Speed table (m/s):
  STANDING:  4.5
  CROUCHING: 2.9   (35% reduction)
  SPRINTING: 7.2   (60% increase over standing)
  SLIDING:   8.5   (initial burst, decays to 0 over 0.8s via lerp)
  CLIMBING:  2.0

Lean logic:
  Q/E translates camera origin by ±0.25 m on the right axis.
  The character's capsule does NOT move. Collision of the lean
  endpoint is checked via a short ray; lean is clamped if obstructed.

Vault logic:
  On F key:
  1. Cast a ray forward from chest height.
  2. If ray hits geometry tagged "vaultable" and obstacle
     height ∈ [0.5, 1.2] m, depth < 0.8 m → start vault animation.
  3. Use a Bezier arc (start, arc_peak, land) to animate capsule
     over 0.5 seconds; disable physics during animation.
```

### Camera System

```
Pointer lock mouse delta → yaw += dx * sensitivity
                        → pitch = clamp(pitch + dy * sensitivity, -80°, +80°)
Camera transform = Player position + Vector3(0, eyeHeight, 0)
                 + leanOffset (right axis)
                 + slideOffset (lower eye height during slide)

ADS:
  isADS toggle on right-click.
  fov lerps: normalFOV (75°) → adsFOV (55°) over 120ms.
  sensitivity multiplied by (adsFOV / normalFOV) while ADS.
```

### Weapon System — Hitscan and Projectile

```
FIRE event (input):
  1. If reloading → reject.
  2. If magazine == 0 → play dryfire sound, reject.
  3. Decrement magazine.
  4. Compute spread cone from current weapon spread + movement spread mult.
  5. If hitscan:
       origin = camera world position
       dir    = camera forward + random offset in spread cone
       ray = scene.pickWithRay(origin, dir, range)
       if ray.hit → combatSystem.applyDamage(ray.pickedMesh.entityId, damage)
  6. If shotgun:
       for i in 0..7:
         spawn ShotgunPellet projectile entity with velocity = dir * speed
  7. Apply recoil: camera pitch += recoil.up + random(0, recoil.up*0.3)
                   camera yaw   += random(-recoil.lateral, recoil.lateral)
  8. AudioAdapter.play(weapon.fireSound, position, radius)
  9. Emit muzzle flash particle system.

RELOAD:
  If !isReloading && magazine < magazineSize && reserveAmmo > 0:
    isReloading = true; reloadTimer = reloadDuration
    on timer complete: replenish = min(magazineSize - magazine, reserveAmmo)
                       magazine += replenish; reserveAmmo -= replenish
                       isReloading = false
```

### Combat System — Damage Pipeline

```
applyDamage(entityId, rawDamage, hitBox, source):
  health = world.getComponent(entityId, HealthComponent)
  if !health || !health.isAlive → return

  // Headshot multiplier
  if hitBox == HEAD:
    rawDamage *= 2.5
    scoreAccumulator.shotsHit++   // already counted in fire, but headshot flag set

  // Armor absorption (2 armor per 1 health unit)
  if health.armor > 0:
    armorDamage = min(health.armor, rawDamage * 2)
    health.armor -= armorDamage
    rawDamage -= armorDamage / 2   // remaining damage after armor

  health.health -= rawDamage
  health.lastDamageTime = currentTime

  if health.health <= 0:
    health.isAlive = false
    eventBus.emit('entity:died', { entityId, source })
  else:
    // Stagger non-lethal hit on enemies
    ai = world.getComponent(entityId, AIComponent)
    if ai && rawDamage > 0:
      ai.staggerTimer = 0.4

    // Arrest eligibility (below 20% health)
    if health.health / health.maxHealth < 0.2:
      eventBus.emit('entity:arrestEligible', { entityId })
```

### AI System — State Machine

The AI system processes all `AIComponent` entities each fixed tick.

```
STATE TRANSITIONS (per enemy per fixed tick):

IDLE:
  if canSeeOrHearPlayer(enemy):
    → ALERT
    alertTimer = 2.0

ALERT:
  alertTimer -= dt
  if confirmedPlayerContact():
    → COMBAT
  if alertTimer <= 0 && !detectingPlayer():
    → IDLE

COMBAT:
  executeArchetypeTactics(enemy)
  if lostSightTimer >= 10.0:
    → ALERT
    lastKnownPlayerPos = null

DEAD / ARRESTED / COWERING:
  no transitions

----

detectingPlayer(enemy):
  dist = distance(enemy.position, player.position)
  if dist > enemy.detectionRadius → false
  angle = angleBetween(enemy.forward, playerDir)
  if angle > enemy.fovAngle/2 → false (outside cone)
  if !lineOfSight(enemy.eye, player.position) → false
  return true

----

executeArchetypeTactics(enemy):
  switch archetype:
    THUG:    rushPlayer() or meleeIfClose()
    GUNNER:  seekCoverOrReposition(); suppressLastKnown()
    SNIPER:  holdPosition(); trackPlayerWithLaserSight()
    BOSS_HVT: takeCover(); if cooldown < 0: throwGrenade()
              if lowHealth: callReinforcements()

----

CIVILIAN:
  if hearsGunfire() or seesEnemyInCombat():
    → COWERING; flee away from sound source via navmesh
```

### Navmesh Pathfinding

The navmesh is baked in Blender (using the Recast/Detour add-on) and exported as a JSON polygon soup. At runtime, `NavMesh.ts` implements a simple A* over navmesh polygons. Enemies query a path at most once per second (path caching reduces CPU cost).

```
Path query:
  findPath(start: Vector3, end: Vector3): Vector3[]
    1. Locate start and end navmesh polygons.
    2. A* over polygon graph weighted by traversal cost.
    3. String-pull (funnel algorithm) to reduce waypoints.
    4. Cache result; recompute only when destination changes > 1m
       or path is blocked.
```

### Alarm and Reinforcement System

```typescript
class AlarmSystem implements System {
  update(dt: number): void {
    const enemies = world.query(AIComponent);
    const inCombat = [...enemies].some(([, ai]) => ai.state === AIState.COMBAT);

    if (inCombat && !this.combatTimer) {
      this.combatTimer = 5.0; // 5-second window to neutralize
    }
    if (this.combatTimer !== null) {
      this.combatTimer -= dt;
      if (this.combatTimer <= 0 && !missionState.alarmActive) {
        missionState.alarmActive = true;
        eventBus.emit('alarm:activated');
      }
    }

    if (missionState.alarmActive) {
      // Check if all radios destroyed → deactivate
      const activeRadios = world.query(DestructibleComponent)
        .filter(([, d]) => d.type === 'RADIO' && d.health > 0);
      if (activeRadios.length === 0) {
        missionState.alarmActive = false;
        this.reinforcementTimer = Infinity;
        return;
      }

      // Spawn reinforcements on interval
      this.reinforcementTimer -= dt;
      if (this.reinforcementTimer <= 0) {
        spawnReinforcements(missionConfig.reinforcementSpawns);
        this.reinforcementTimer = missionConfig.reinforcementInterval;
      }
    }
  }
}
```

### Arrest System

```
Arrest flow:
  1. Enemy health < 20% or baton-struck-from-behind → arrestEligible = true
  2. HUD shows "F - ARREST" prompt while Player faces enemy within 2m
  3. Player presses F → ArrrestAction begins (1.5s animation)
  4. During 1.5s: if enemy takes lethal damage → arrest fails
  5. On completion: ai.state = ARRESTED
                    health.isAlive = true (incapacitated, not dead)
                    scoreAccumulator.enemiesArrested++
                    eventBus.emit('enemy:arrested', { entityId })
  6. If mission HVT is killed → mission failure immediately triggered
```

### Equipment — Flashbang and Smoke Grenade

```
Flashbang throw:
  1. Spawn physics entity with arc trajectory (initial velocity from throw direction + upward component).
  2. After fuseTime (1.5s), detonate:
     a. Query all entities within 8m.
     b. For each: cast ray from detonation to entity.eye.
     c. If ray unobstructed → apply BlindEffect(3s, entity).
     d. BlindEffect on Player: render fullscreen white overlay, fade out over 3s.
     e. BlindEffect on Enemy: set ai.isBlind = true for 3s; enemy stands still.
  3. Play flashbang audio + screen-flash.

Smoke Grenade:
  1. Spawn physics entity; on land, spawn ParticleSystem cloud radius 4m.
  2. Cloud persists 12s then fades.
  3. Line-of-sight checks by AI and weapon hitscan INCLUDE a smoke-density
     attenuation: if ray passes through smoke volume, treat as blocked.

Breach Charge:
  1. Player attaches to tagged wall/door (within 1.5m + facing).
  2. Player detonates (F key): apply blast damage 3m radius.
  3. DestructibleComponent on wall: health = 0 → destroy mesh, open passage.
```

### Physics Integration

Havok is loaded via `@babylonjs/havok`. The `PhysicsAdapter` wraps plugin selection:

```typescript
class PhysicsAdapter {
  async init(scene: Scene): Promise<void> {
    try {
      const havokPlugin = await HavokPlugin.Init();
      scene.enablePhysics(GRAVITY, havokPlugin);
      this.activePlugin = 'havok';
    } catch {
      const cannonPlugin = new CannonJSPlugin(true, 10, Cannon);
      scene.enablePhysics(GRAVITY, cannonPlugin);
      this.activePlugin = 'cannon-es';
      Logger.warn('Falling back to Cannon-es physics');
    }
  }
}
```

Continuous collision detection (CCD) is enabled for the player capsule and all projectile entities to prevent tunneling through thin geometry.

Character movement uses a `PhysicsCharacterController` (Havok) for step-climbing, slope handling, and contact detection. For Cannon-es fallback, a manual capsule-box sweep is used.

### Audio System

Howler.js manages all audio. `AudioAdapter` provides:

- `play3D(key, position, radius)` — sets pannerAttr on the Howl
- `crossFade(from, to, duration)` — volume lerp between two ambient tracks
- `applyReverb(soundId)` — when player is indoors (detected via an AABB "indoor volume" trigger)

```typescript
class AudioSystem implements System {
  update(dt: number): void {
    // Sync 3D positions for all audio emitters
    for (const [id, emitter] of world.query(AudioEmitterComponent)) {
      const t = world.getComponent(id, TransformComponent)!;
      this.adapter.update3DPosition(emitter.soundKey, t.position);
    }

    // Music state machine
    const anyInCombat = [...world.query(AIComponent)]
      .some(([, ai]) => ai.state === AIState.COMBAT);

    if (anyInCombat && this.musicState !== 'combat') {
      this.adapter.crossFade('patrol_music', 'combat_music', 2000);
      this.musicState = 'combat';
    } else if (!anyInCombat && this.musicState !== 'patrol') {
      this.adapter.crossFade('combat_music', 'patrol_music', 4000);
      this.musicState = 'patrol';
    }
  }
}
```

### HUD System

The HUD is a pure HTML/CSS layer above the canvas (`position: absolute; pointer-events: none`). The `HUDSystem` updates DOM elements each frame from ECS state, avoiding canvas drawing costs:

- `#health-bar` — width% driven by `health / maxHealth`
- `#armor-bar` — width% driven by `armor / maxArmor`
- `#ammo-display` — `magazine / reserve`
- `#stamina-warning` — shown when stamina < 25
- `#hit-indicator` — directional arc, CSS rotation + opacity animation
- `#vignette` — CSS `box-shadow` inset, opacity driven by damage magnitude
- `#crosshair` — SVG circle, radius driven by spread cone (px ≈ spread_radians × canvas_height)
- `#objective` — updated on `mission:objectiveUpdated` event
- Suppression blur: Babylon.js `BlurPostProcess` toggled by `HUDSystem` when `suppressionActive`

### Asset Pipeline and Performance

```
Build-time pipeline:
  Blender (.blend)
    → Export glTF 2.0 (.glb) with Draco geometry compression
    → KTX2 / Basis Universal texture compression (toktx CLI)
    → Vite build bundles JS/TS; glb/ktx2 files served from /public/assets

Runtime loading:
  Initial bundle:  main menu assets + mission01 assets ≤ 30MB
  On mission start: SceneLoader.AppendAsync(missionGlbUrl)
                    with progress callback → loading screen %
  LOD: BabylonJS built-in LOD via mesh.addLODLevel(distance, lodMesh)
       applied to all meshes > 50 triangles that appear beyond 30m

Texture streaming:
  KTX2 loader via @babylonjs/core KhronosTextureContainer2
  Mipmaps generated at export time; GPU selects appropriate mip.

Performance targets:
  Draw calls per frame: < 500 (use mesh merging for static geometry)
  Triangle budget: < 500K per scene
  Texture memory: < 256 MB VRAM
```

### Level-of-Detail Strategy

```
LOD levels per character/enemy mesh:
  LOD0 (0–15m):   full mesh   ~3,000 triangles
  LOD1 (15–30m):  50% reduced ~1,500 triangles
  LOD2 (30–60m):  75% reduced ~750 triangles
  LOD3 (60m+):    billboard impostor

Static geometry:
  Buildings, streets: merged into chunks ≤ 2,000 triangles
  Instanced: market stalls, barriers, crates → InstancedMesh
```

### Mission Lifecycle

```
1. Campaign.selectMission(id)
2. MissionLoader.load(config) → AppendAsync glb, load navmesh JSON
3. BriefingController.show(config) → player reads objectives
4. On "Deploy": spawn player capsule at spawnPoint
                spawn enemies per EnemySpawnDef
                spawn civilians
                start MissionTimer
                start AudioSystem patrol music
5. Active gameplay loop
6. On primaryObjectives all complete + player at exfil:
     MissionSystem.complete() → compute score → write SaveData
     DebriefController.show(score, rank)
7. On timer expire or civilian casualties exceeded:
     MissionSystem.fail() → death/fail screen
8. Teardown: scene.dispose(), all entity components cleared
```

### Save and Session Persistence

```typescript
class SaveSystem {
  private readonly KEY = 'saigon_mraa_save';
  private readonly CURRENT_VERSION = 1;

  load(): SaveData {
    try {
      const raw = localStorage.getItem(this.KEY);
      if (!raw) return this.defaultSave();
      const data = JSON.parse(raw) as SaveData;
      return this.migrate(data);
    } catch {
      return this.defaultSave();
    }
  }

  save(data: SaveData): void {
    localStorage.setItem(this.KEY, JSON.stringify({ ...data, version: this.CURRENT_VERSION }));
  }

  private migrate(data: SaveData): SaveData {
    let d = data;
    if (d.version < 1) d = migrateTo1(d);
    // future: if (d.version < 2) d = migrateTo2(d);
    return d;
  }

  private defaultSave(): SaveData {
    return { version: this.CURRENT_VERSION, cumulativeScore: 0,
             rank: Rank.OFFICER, completedMissions: [],
             unlockedWeapons: [WeaponType.PISTOL, WeaponType.BATON],
             unlockedEquipment: [] };
  }
}
```

### Multiplayer (Stretch Goal)

When enabled via a build flag (`VITE_ENABLE_MULTIPLAYER=true`), a thin networking layer wraps game state:

```
Architecture: Authoritative-host model
  - One client acts as host; all physics + AI run on host.
  - Client sends: input snapshot (keys, mouse delta, actions) at 60Hz
  - Host sends: world state delta (entity transforms, health, AI states) at 20Hz
  - Client applies interpolation between received state snapshots.

WebSocket message types:
  C → H: { type: 'input', seq, keys, mouseDelta, actions }
  H → C: { type: 'state', seq, entities: [{id, pos, rot, health, aiState}] }
  H → C: { type: 'event', eventType, payload }   // damage, death, arrest

Reconciliation:
  Client predicts own movement locally; on host state receipt, corrects
  position if prediction error > 0.1m (rubber-band correction).
```

---

## Error Handling

### WebGL Initialization Failure

```typescript
function initBabylon(canvas: HTMLCanvasElement): Engine | null {
  try {
    const engine = new Engine(canvas, true, { preserveDrawingBuffer: false });
    if (!engine.webGLVersion || engine.webGLVersion < 2) {
      showFatalError('WebGL 2.0 is required. Please update your browser or GPU drivers.');
      return null;
    }
    return engine;
  } catch (e) {
    showFatalError('Could not initialize 3D rendering. Please update your browser or GPU drivers.');
    return null;
  }
}
```

### Asset Loading Failure

If a mandatory asset fails to load, the system logs the error and shows a retry prompt. Optional assets (secondary LODs) fail silently.

### Save Data Corruption

Handled in `SaveSystem.load()`: any JSON parse error or missing required field defaults to a fresh save state. The corrupted data is never written back, so the next successful save overwrites it.

### Physics Plugin Fallback

If Havok initialization throws (missing WASM support or CSP restriction), `PhysicsAdapter` falls back to Cannon-es and logs a warning. The gameplay difference is minimal for the player.

### Mission Failure States

Two distinct failure paths:
1. **Player death** (health → 0): instant death screen, retry/menu options.
2. **Objective failure** (HVT killed, civilian cap exceeded, timer expired): objective-failure screen with specific reason displayed.

---

## Testing Strategy

### Overview

The dual-testing approach combines targeted example-based unit tests for specific behaviors with property-based tests for universal correctness guarantees. Given the scope of this game, tests are focused on the pure-logic layers (score calculation, damage pipeline, AI state transitions, movement state machine) and property-based tests validate universal behavioral invariants.

### Unit Tests (Vitest)

Example-based tests cover:
- `ScoreSystem`: specific score formula examples with known inputs/outputs
- `SaveSystem`: migration from v0 → v1, default save on missing data, corruption fallback
- `WeaponSystem`: reload replenishment logic, dry-fire prevention
- `MissionSystem`: objective completion detection, timer expiry
- `AISystem`: specific state transitions (IDLE → ALERT → COMBAT → ALERT)
- `CombatSystem`: specific damage examples (headshot, armor absorption edge cases)

### Property-Based Tests (fast-check)

The feature uses fast-check for property-based testing. Each test runs a minimum of 100 iterations.

Property tests cover the universally quantified correctness properties defined in the Correctness Properties section below.

**Tag format:** `// Feature: saigon-fps-game, Property N: <property text>`

### Integration Tests

- **Asset pipeline**: verify that exported glb + ktx2 files parse without error in Babylon.js loader
- **Physics initialization**: Havok loads and capsule collision resolves correctly in a test scene
- **Audio initialization**: Howler.js context unlocks on user gesture, positional sound updates position correctly
- **Save persistence**: write → reload page → read produces identical SaveData

### Manual / Playtesting

- Frame rate monitoring at target scenes (vendor market, rooftop, night mission)
- Pointer lock acquisition and release on multiple browsers (Chrome, Firefox, Edge)
- Audio cross-fade timing at patrol ↔ combat transitions
- Accessibility: keyboard remapping (future), subtitle rendering for radio VO

---

## Correctness Properties

*A property is a characteristic or behavior that should hold true across all valid executions of a system — essentially, a formal statement about what the system should do. Properties serve as the bridge between human-readable specifications and machine-verifiable correctness guarantees.*

**Property reflection notes:**
- Properties 2 and 3 (health bounds + medkit cap) are consolidated into one health bounds property, since medkit healing and regen are both subsumed by "health stays within [0, maxHealth]."
- Properties covering score components (arrest bonus, civilian penalty, accuracy, stealth bonus) are consolidated into one score formula property that covers the full formula, since each individual component is just a term in the same function.
- Camera pitch clamping and ADS FOV are separate enough to warrant distinct properties.

### Property 1: Armor absorbs damage before health at 2:1 ratio

*For any* character with positive armor and any incoming damage amount D, applying damage should reduce armor by min(armor, D×2) and only reduce health by max(0, D − armor/2). If armor covers the full damage, health is unchanged.

**Validates: Requirements 5.2**

### Property 2: Health and armor values always remain within their bounds

*For any* sequence of damage events, healing events (medkit, regen), and armor pickups applied to a character, the resulting health value should always stay within [0, maxHealth] and armor within [0, maxArmor].

**Validates: Requirements 5.1, 5.5, 5.9, 5.10**

### Property 3: Headshot multiplier is exactly 2.5×

*For any* enemy entity and any positive base damage value, applying damage to the head hitbox should produce a final damage value of exactly baseDamage × 2.5, with no other hitbox receiving this multiplier.

**Validates: Requirements 5.6**

### Property 4: Score formula computes all components correctly and monotonically rewards better performance

*For any* two `ScoreAccumulator` values A and B where A dominates B (A has more arrests, higher accuracy, fewer civilian casualties, and less elapsed time, with all other fields equal), `computeMissionScore(A, config)` should be strictly greater than `computeMissionScore(B, config)`. Additionally, for any accumulator, the civilian penalty component should equal exactly `civiliansKilled × 200`, the arrest bonus should equal exactly `enemiesArrested × 150`, and accuracy should always be clamped to [0, 100].

**Validates: Requirements 9.6, 10.1, 10.2, 10.3, 6.4, 8.5**

### Property 5: Save data round-trip preserves all fields

*For any* valid `SaveData` object, serializing it to a JSON string with `JSON.stringify` and deserializing it with `JSON.parse` should produce an object that is deeply equal to the original, with no field missing or mutated.

**Validates: Requirements 17.1, 17.4**

### Property 6: Stamina is always within bounds and sprinting is gated correctly

*For any* sequence of sprint and rest actions with arbitrary time deltas, the character's stamina value should always remain within [0, maxStamina]. Sprint actions should be rejected (no speed increase applied) whenever stamina is 0, and sprint should not be re-enabled until stamina recovers to at least 25 units.

**Validates: Requirements 2.2, 2.3, 2.4**

### Property 7: Magazine and reserve ammo are always non-negative and bounded after any fire/reload sequence

*For any* weapon definition and any sequence of fire and reload actions, the magazine count should always remain within [0, magazineSize] and reserve ammo should never become negative. Reload replenishment should equal exactly `min(magazineSize − magazine, reserveAmmo)`.

**Validates: Requirements 4.4, 4.6**

### Property 8: Arrested enemies never transition to a combat-capable state

*For any* enemy entity whose `AIState` has been set to `ARRESTED`, no subsequent call to `AISystem.fixedUpdate()` with any time delta or game state should transition that enemy's state to `ALERT`, `COMBAT`, or allow it to emit a fire event.

**Validates: Requirements 6.3**

### Property 9: Camera pitch is always clamped to [−80°, +80°] regardless of mouse input

*For any* sequence of vertical mouse movement deltas (positive or negative, arbitrarily large), the camera pitch value after applying each delta should always remain within [−80°, +80°] and never wrap or overflow.

**Validates: Requirements 3.3**

### Property 10: Alarm state deactivates when the last radio is destroyed

*For any* active mission where the alarm is activated and there are N ≥ 1 radio/jammer entities, destroying all N objects and running one `AlarmSystem` update tick should result in `missionState.alarmActive === false`.

**Validates: Requirements 8.4**

### Property 11: Shotgun always spawns exactly 8 pellet entities within the spread cone

*For any* shotgun firing event where `magazine > 0`, exactly 8 pellet projectile entities should be created, and each pellet's direction vector should lie within the configured spread cone angle of the firing direction.

**Validates: Requirements 4.3**

### Property 12: Rank assignment always matches the defined cumulative score thresholds

*For any* non-negative cumulative score value, the assigned rank should be exactly: `OFFICER` for [0, 4999], `DETECTIVE` for [5000, 14999], `INSPECTOR` for [15000, 29999], and `MRAA_COMMANDER` for [30000, ∞). No score should produce an undefined rank.

**Validates: Requirements 10.5**

### Property 13: Mouse sensitivity scales camera rotation proportionally

*For any* mouse delta (dx, dy) and any positive sensitivity value S, applying the input to the camera should produce a yaw change of exactly `dx × S` and a pitch change of exactly `dy × S` (before clamping), with no nonlinear distortion introduced by the camera system.

**Validates: Requirements 3.2**

### Property 14: Alarm is always activated within one tick after the 5-second combat window elapses

*For any* mission where at least one enemy has been in the `COMBAT` state continuously and the cumulative time since combat began exceeds 5 seconds without neutralization, the next `AlarmSystem.update()` call should set `missionState.alarmActive = true`.

**Validates: Requirements 8.1**
