# Implementation Plan: Saigon FPS — M.R.A.A. Tactical Operations

## Overview

Implement the browser-based FPS in a bottom-up order: Engine Adapters → ECS Core → Components → Systems → Game Logic → UI → Content → Tests. Each task builds directly on the previous layer, ensuring no orphaned code. All implementation uses TypeScript 5.x with Babylon.js 6.x, Havok physics, Howler.js audio, and Vitest + fast-check for testing.

---

## Tasks

- [x] 1. Bootstrap project structure, tooling, and engine adapter shell
  - Initialize Vite 5 + TypeScript 5 project with the module structure defined in the design (`src/engine/`, `src/ecs/`, `src/systems/`, `src/components/`, `src/missions/`, `src/ui/`, `src/utils/`)
  - Install pinned dependencies: `@babylonjs/core@^6`, `@babylonjs/havok`, `cannon-es`, `howler`, `@types/howler`, `vitest`, `fast-check`
  - Create `src/main.ts` entry point that obtains the canvas element and calls `BabylonEngine.init(canvas)`
  - Create `src/engine/BabylonEngine.ts`: initialize Babylon.js `Engine`, detect WebGL 2.0, and show a human-readable error message if WebGL 2.0 is unavailable; expose `runRenderLoop` and `dispose`
  - _Requirements: 1.1, 1.5, 1.6_

  - [x] 1.1 Create `PhysicsAdapter` with Havok primary and Cannon-es fallback
    - Implement `PhysicsAdapter.init(scene)` that attempts `HavokPlugin.Init()`, falls back to `CannonJSPlugin` on error, and logs which plugin was selected
    - _Requirements: 15.4_

  - [x] 1.2 Create `AudioAdapter` wrapping Howler.js
    - Implement `play3D(key, position, radius)`, `crossFade(from, to, durationMs)`, `applyReverb(soundId)`, and `update3DPosition(key, position)` methods
    - _Requirements: 13.2, 13.3, 13.4, 13.6_

  - [x] 1.3 Create `AssetManager` for glTF streaming and LOD
    - Implement `loadMission(glbUrl, onProgress)` using `SceneLoader.AppendAsync`; implement `buildLOD(mesh, distances[])` using Babylon.js `addLODLevel`; integrate KTX2 loader via `KhronosTextureContainer2`
    - _Requirements: 16.1, 16.2, 16.3, 16.4, 16.5_

- [x] 2. Implement ECS core
  - [x] 2.1 Create `src/ecs/types.ts`
    - Define `EntityId = number`, `ComponentType<T>` symbol, and `System` interface with `update(dt: number): void` and optional `fixedUpdate(dt: number): void`
    - _Requirements: 1.5_

  - [x] 2.2 Create `ComponentStore` and `World`
    - Implement `ComponentStore`: typed `Map<EntityId, T>` per component type; `set`, `get`, `delete`, `deleteAll`, `entries` methods
    - Implement `World`: `createEntity()`, `addComponent<T>()`, `getComponent<T>()`, `query<T>()` (iterable over `[EntityId, T]` pairs), `destroyEntity()`
    - _Requirements: 1.5_

  - [x] 2.3 Create `SystemRunner` and `EventBus`
    - `SystemRunner`: register systems, dispatch `fixedUpdate` at 60 Hz accumulator, dispatch variable `update` each frame
    - `EventBus`: typed publish/subscribe (`emit`, `on`, `off`) covering events: `entity:died`, `entity:arrestEligible`, `enemy:arrested`, `alarm:activated`, `mission:objectiveUpdated`
    - _Requirements: 1.5_

- [x] 3. Define all component interfaces
  - Create one file per component in `src/components/` matching the interfaces in the design document:
    - `TransformComponent`, `HealthComponent`, `WeaponComponent`, `StaminaComponent`, `MovementStateComponent`, `AIComponent`, `PhysicsBodyComponent`, `AudioEmitterComponent`, `DestructibleComponent`, `EquipmentComponent`, `MissionObjectiveComponent`, `LODComponent`
  - Export all component types and the `ComponentType` symbols used to key the `ComponentStore`
  - _Requirements: 2.x, 4.x, 5.x, 7.x, 11.x, 14.x_

- [x] 4. Implement `MovementSystem` and stamina logic
  - [x] 4.1 Implement player movement state machine
    - Wire WASD input to capsule velocity relative to camera yaw
    - Implement state transitions: `STANDING ↔ CROUCHING`, `STANDING → SPRINTING`, `SPRINTING → SLIDING (0.8s) → CROUCHING`, `ANY → CLIMBING` (near climbable surface), using `MovementStateComponent`
    - Apply speed table from design (STANDING 4.5 m/s, CROUCHING 2.9, SPRINTING 7.2, SLIDING 8.5→0, CLIMBING 2.0)
    - Implement stamina drain (20 u/s sprinting), recovery (10 u/s), and sprint lockout at 0 stamina until ≥25 units via `StaminaComponent`
    - _Requirements: 2.1, 2.2, 2.3, 2.4, 2.5, 2.10_

  - [x] 4.2 Write property test for stamina bounds and sprint gating (Property 6)
    - **Property 6: Stamina always within [0, maxStamina]; sprint rejected when stamina is 0; sprint re-enabled only at ≥25 units**
    - **Validates: Requirements 2.2, 2.3, 2.4**

  - [x] 4.3 Implement lean, vault, and climb mechanics
    - Lean: translate+rotate camera origin ±0.25 m on right axis (Q/E), short ray check for obstruction, capsule does not move
    - Vault: forward ray from chest height; if hits vaultable obstacle (height 0.5–1.2 m, depth < 0.8 m) on F key, animate capsule along Bezier arc over 0.5 s with physics disabled during arc
    - Climb: while interact key held and adjacent to climbable tag, allow vertical movement at 2.0 m/s
    - _Requirements: 2.7, 2.8, 2.9, 2.11_

  - [ ]* 4.4 Write unit tests for movement state machine transitions
    - Test each state transition path, slide timer countdown, stamina edge cases (exactly 0, exactly 25)
    - _Requirements: 2.2, 2.3, 2.5, 2.10_

- [ ] 5. Implement `CameraSystem` with pointer lock and ADS
  - [ ] 5.1 Implement pointer lock and mouse-look
    - Request pointer lock on canvas click; update camera yaw += `dx × sensitivity`, pitch = `clamp(pitch + dy × sensitivity, −80°, +80°)`; pause and show pause menu on Escape
    - Position camera at `player.position + (0, eyeHeight, 0) + leanOffset + slideOffset`
    - _Requirements: 3.1, 3.2, 3.3, 3.4_

  - [ ]* 5.2 Write property test for pitch clamping (Property 9)
    - **Property 9: Camera pitch always within [−80°, +80°] for any sequence of mouse deltas**
    - **Validates: Requirements 3.3**

  - [ ] 5.3 Implement ADS FOV lerp
    - On right mouse button down/up, lerp FOV between 75° and 55° over 120 ms; scale sensitivity by `adsFOV / normalFOV` while ADS active
    - _Requirements: 3.5, 3.6_

  - [ ]* 5.4 Write property test for mouse sensitivity proportionality (Property 13)
    - **Property 13: Yaw change equals dx × S and pitch change equals dy × S (before clamping) for any delta and any positive sensitivity S**
    - **Validates: Requirements 3.2**

- [ ] 6. Implement `WeaponSystem` — hitscan, shotgun projectile, reload, recoil
  - [ ] 6.1 Implement fire pipeline
    - Hitscan (Pistol, SMG, AR): compute spread cone, cast ray, report hit entity to `CombatSystem.applyDamage`; decrement magazine; apply recoil kick to camera
    - Shotgun: spawn 8 `ShotgunPellet` physics entities per shot, each with a direction within `spreadCone`; recoil profile applied
    - Gate on `isReloading`, dry-fire audio cue when `magazine == 0`
    - Track `shotsFired` in `ScoreAccumulator`
    - _Requirements: 4.1, 4.2, 4.3, 4.4, 4.5, 4.8_

  - [ ]* 6.2 Write property test for shotgun pellet count and cone (Property 11)
    - **Property 11: Shotgun always spawns exactly 8 pellet entities; each direction lies within the configured spread cone**
    - **Validates: Requirements 4.3**

  - [ ] 6.3 Implement reload pipeline
    - On R key: if `!isReloading && magazine < magazineSize && reserveAmmo > 0`, set `isReloading = true`, `reloadTimer = reloadDuration`; on timer complete: `replenish = min(magazineSize - magazine, reserveAmmo)`, update both; prevent firing while reloading
    - _Requirements: 4.6, 4.7_

  - [ ]* 6.4 Write property test for magazine/reserve ammo bounds (Property 7)
    - **Property 7: Magazine always in [0, magazineSize]; reserveAmmo always ≥ 0; reload replenishment equals min(magazineSize − magazine, reserveAmmo)**
    - **Validates: Requirements 4.4, 4.6**

  - [ ] 6.5 Implement Baton melee and arrest eligibility trigger
    - On baton strike: check if target is behind player or below 20% HP; if so, emit `entity:arrestEligible`; apply melee damage via `CombatSystem.applyDamage`
    - _Requirements: 4.9, 4.10_

- [ ] 7. Implement `CombatSystem` — damage pipeline, stagger, death
  - [ ] 7.1 Implement `applyDamage` pipeline
    - Headshot multiplier: `rawDamage *= 2.5` when `hitBox === HEAD`
    - Armor absorption: `armorDamage = min(armor, rawDamage × 2); armor -= armorDamage; rawDamage -= armorDamage / 2`
    - Apply remaining damage to `health.health`; set `lastDamageTime`
    - Emit `entity:died` at ≤0 HP; set `isAlive = false`; enemy drops weapon entity
    - Emit `entity:arrestEligible` when `health / maxHealth < 0.2`
    - Apply stagger (`ai.staggerTimer = 0.4`) on non-lethal hit
    - _Requirements: 5.2, 5.6, 5.7, 5.8_

  - [ ]* 7.2 Write property test for armor absorption at 2:1 ratio (Property 1)
    - **Property 1: For any positive damage D and any armor value, armor reduces by min(armor, D×2) and health reduces by max(0, D − armor/2)**
    - **Validates: Requirements 5.2**

  - [ ]* 7.3 Write property test for health/armor always within bounds (Property 2)
    - **Property 2: For any sequence of damage, healing, and armor-pickup events, health stays in [0, maxHealth] and armor stays in [0, maxArmor]**
    - **Validates: Requirements 5.1, 5.5, 5.9, 5.10**

  - [ ]* 7.4 Write property test for headshot multiplier exactness (Property 3)
    - **Property 3: Damage to head hitbox equals baseDamage × 2.5 exactly; no other hitbox receives this multiplier**
    - **Validates: Requirements 5.6**

  - [ ] 7.5 Implement player health regen and Medkit/Armor pickup
    - Regen: when `health ≤ 25` and `currentTime − lastDamageTime ≥ 8s`, regen at 5 u/s up to 25 units max; regen disabled when `health > 25`
    - Medkit pickup: restore 50 HP capped at `maxHealth`; Body Armor pickup: restore armor to `maxArmor`
    - _Requirements: 5.4, 5.5, 5.9, 5.10_

- [ ] 8. Checkpoint — core combat loop working
  - Ensure all tests pass, ask the user if questions arise.

- [ ] 9. Implement `AISystem` — state machine, archetype tactics, navmesh pathfinding
  - [ ] 9.1 Implement `NavMesh` A* pathfinding with funnel algorithm
    - Load navmesh JSON (polygon soup), implement A* over polygon graph, apply string-pull (funnel algorithm), cache result per enemy (recompute only if destination changes > 1 m or path blocked)
    - _Requirements: 7.10_

  - [ ] 9.2 Implement AI state machine (IDLE → ALERT → COMBAT)
    - Per fixed tick: `detectingPlayer` check (distance, FOV cone, line-of-sight ray); IDLE → ALERT on detection; ALERT → COMBAT on confirmed contact; COMBAT → ALERT after 10 s lost sight; update `lostSightTimer`, `alertTimer`, `lastKnownPlayerPos`
    - _Requirements: 7.2, 7.3, 7.4, 7.5_

  - [ ] 9.3 Implement archetype tactics
    - THUG: rush player, melee at close range
    - GUNNER: seek cover via navmesh, suppress last known position
    - SNIPER: hold elevated position, render laser-sight beam
    - BOSS_HVT: take cover, throw grenade on cooldown, call reinforcements at low HP
    - CIVILIAN: flee away from gunfire/combat via navmesh, enter COWERING state
    - _Requirements: 7.1, 7.6, 7.7, 7.9_

  - [ ]* 9.4 Write unit tests for AI state transitions
    - Cover each transition path; test stagger timer blocking actions; test lost-sight 10s timeout
    - _Requirements: 7.3, 7.4, 7.5_

- [ ] 10. Implement Arrest system
  - [ ] 10.1 Implement arrest action flow
    - When enemy is `arrestEligible` and player faces enemy within 2 m: show "F - ARREST" HUD prompt
    - On F key: begin 1.5 s arrest action; if enemy takes lethal damage during action → cancel; on completion: set `ai.state = ARRESTED`, increment `scoreAccumulator.enemiesArrested`, emit `enemy:arrested`
    - If mission HVT is killed → emit mission failure immediately
    - _Requirements: 6.1, 6.2, 6.3, 6.5_

  - [ ]* 10.2 Write property test for arrested enemy state immutability (Property 8)
    - **Property 8: No `AISystem.fixedUpdate()` call should transition ARRESTED state to ALERT, COMBAT, or allow a fire event**
    - **Validates: Requirements 6.3**

- [ ] 11. Implement `AlarmSystem` and reinforcement spawning
  - [ ] 11.1 Implement alarm activation and radio destruction
    - 5-second combat window: start `combatTimer` when any enemy enters COMBAT; if timer reaches 0 without neutralization, set `alarmActive = true`, emit `alarm:activated`
    - On radio/jammer `DestructibleComponent.health` reaching 0: check if all radios destroyed; if so, `alarmActive = false`, stop reinforcement timer
    - _Requirements: 8.1, 8.2, 8.4_

  - [ ]* 11.2 Write property test for alarm activation timing (Property 14)
    - **Property 14: Alarm is set to active within one tick after cumulative combat time exceeds 5 seconds**
    - **Validates: Requirements 8.1**

  - [ ]* 11.3 Write property test for alarm deactivation on last radio destroyed (Property 10)
    - **Property 10: Destroying all N radio entities and running one AlarmSystem tick results in `alarmActive === false`**
    - **Validates: Requirements 8.4**

  - [ ] 11.4 Implement reinforcement spawning
    - While `alarmActive` and radios remain: decrement `reinforcementTimer`; on 0 → call `spawnReinforcements(missionConfig.reinforcementSpawns)`, reset timer to `missionConfig.reinforcementInterval`
    - _Requirements: 8.3_

- [ ] 12. Implement `PhysicsSystem` and destructibles
  - [ ] 12.1 Integrate Havok/Cannon character controller and rigid bodies
    - Player capsule: use `PhysicsCharacterController` (Havok) or manual capsule-box sweep (Cannon-es fallback); enable CCD for capsule and all projectile entities
    - Rigid bodies for dropped weapons, thrown equipment, dynamic level objects
    - Apply force vectors and torque on shotgun pellet/explosion impact
    - _Requirements: 15.1, 15.2, 15.3_

  - [ ] 12.2 Implement `DestructibleComponent` effects
    - When `health` reaches 0: destroy mesh; trigger effect by `effectType`:
      - `EXPLOSION` (motorbike): `blastRadius` damage + physics impulse to nearby entities
      - `STUN` (electrical box): apply 2 s stun to all entities within 4 m
      - `SHATTER` (glass): particle effect + mesh removal
      - `OPEN` (door): open/destroy door geometry; stagger enemies within 1.5 m if door-kick
    - _Requirements: 14.3, 14.4, 14.5, 11.4, 11.5_

- [ ] 13. Implement `EquipmentSystem` — flashbang, smoke grenade, breach charge
  - [ ] 13.1 Implement Flashbang throw and blind effect
    - Spawn physics arc entity; on fuse (1.5 s): query entities within 8 m, ray-check LOS; apply 3 s `BlindEffect` to player (fullscreen white overlay) and enemies (`ai.isBlind = true`)
    - _Requirements: 11.2_

  - [ ] 13.2 Implement Smoke Grenade cloud
    - Spawn particle system cloud (4 m radius, 12 s); smoke attenuation in LOS checks for AI detection and hitscan: ray through smoke volume treated as blocked
    - _Requirements: 11.3_

  - [ ] 13.3 Implement Breach Charge placement and detonation
    - Attach to tagged wall/door within 1.5 m; on F-key detonate: blast damage 3 m radius, set `DestructibleComponent.health = 0` on target geometry
    - _Requirements: 11.4_

- [ ] 14. Implement `ScoreSystem` and `MissionSystem`
  - [ ] 14.1 Implement score formula and per-mission metrics tracking
    - Track `ScoreAccumulator` fields: `elapsedTime`, `shotsFired`, `shotsHit`, `enemiesArrested`, `enemiesKilled`, `civiliansKilled`, `civiliansSaved`, `evidenceCollected`, `alarmTriggered`
    - Implement `computeMissionScore(acc, config)` exactly as per design formula: `baseScore(1000) + timeBonus + accuracyBonus + arrestBonus + civilianBonus + evidenceBonus + stealthBonus + nonLethalBonus − civilianPenalty`
    - Accuracy clamped to [0, 100]
    - _Requirements: 9.6, 10.1, 10.2, 10.3, 6.4, 6.6, 8.5_

  - [ ]* 14.2 Write property test for score formula correctness and monotonicity (Property 4)
    - **Property 4: Dominating accumulator produces strictly greater score; civilian penalty equals civiliansKilled × 200; arrest bonus equals enemiesArrested × 150; accuracy clamped to [0, 100]**
    - **Validates: Requirements 9.6, 10.1, 10.2, 10.3, 6.4, 8.5**

  - [ ] 14.3 Implement rank thresholds and rank-up notification
    - Assign rank: OFFICER [0–4999], DETECTIVE [5000–14999], INSPECTOR [15000–29999], MRAA_COMMANDER [30000+]; on threshold crossing, emit rank-up notification and unlock associated weapons/equipment
    - _Requirements: 10.5, 10.6_

  - [ ]* 14.4 Write property test for rank assignment (Property 12)
    - **Property 12: For any non-negative score, assigned rank matches the defined threshold; no score produces an undefined rank**
    - **Validates: Requirements 10.5**

  - [ ] 14.5 Implement `MissionSystem` lifecycle
    - Primary objective completion detection (all `isPrimary` objectives satisfied + player at exfil) → trigger success
    - Timer expiry → mission failure; civilian casualty count exceeds `maxCivilianCasualties` → immediate failure
    - Emit `mission:objectiveUpdated` when objective state changes
    - _Requirements: 9.1, 9.2, 9.3, 9.4, 10.4_

- [ ] 15. Checkpoint — complete systems integration test
  - Ensure all tests pass, ask the user if questions arise.

- [ ] 16. Implement `SaveSystem` with versioned JSON and migration
  - [ ] 16.1 Implement `SaveSystem` load, save, and migration
    - `load()`: read `saigon_mraa_save` from localStorage; catch parse errors and corrupt data → return `defaultSave()`; call `migrate(data)` to run sequential version migrations
    - `save(data)`: write with `version: CURRENT_VERSION`
    - `defaultSave()`: version 1, score 0, rank OFFICER, empty completed missions, PISTOL + BATON unlocked
    - _Requirements: 17.1, 17.2, 17.3, 17.4, 10.7, 10.8_

  - [ ]* 16.2 Write property test for save data round-trip (Property 5)
    - **Property 5: serialize(SaveData) then deserialize produces a deeply equal object with no field missing or mutated**
    - **Validates: Requirements 17.1, 17.4**

  - [ ]* 16.3 Write unit tests for SaveSystem
    - Test: default save on missing data; corruption fallback; v0→v1 migration; write then reload produces identical `SaveData`
    - _Requirements: 17.3, 17.4_

- [ ] 17. Implement `AudioSystem` with positional 3D audio and music cross-fade
  - [ ] 17.1 Wire `AudioSystem` to `AudioAdapter`
    - Each frame: sync `AudioEmitterComponent` 3D positions to Howler panner; detect combat state change → `crossFade('patrol_music', 'combat_music', 2000)` and reverse on combat end (4000 ms)
    - Play ambient city soundscape as looping stereo background during missions
    - Apply reverb filter when player is inside an AABB "indoor volume" trigger
    - _Requirements: 13.1, 13.2, 13.3, 13.4, 13.6_

  - [ ] 17.2 Implement radio dispatch voice lines with subtitles
    - On `mission:objectiveUpdated` and key events: play VO audio key, render Vietnamese subtitle text with English overlay in HUD
    - _Requirements: 13.5_

- [ ] 18. Implement `HUDSystem` and HTML/CSS HUD overlay
  - [ ] 18.1 Implement core HUD elements
    - Create `index.html` overlay structure with `#health-bar`, `#armor-bar`, `#ammo-display`, `#objective`, `#stamina-warning`, `#hit-indicator`, `#vignette`, `#crosshair` (SVG)
    - `HUDSystem.update(dt)`: update each DOM element from ECS state; show stamina warning when `stamina < 25`; update crosshair radius from `spreadCone`
    - _Requirements: 12.1, 12.6, 12.7_

  - [ ] 18.2 Implement hit direction arc, damage vignette, and suppression blur
    - Hit indicator: directional arc appears for 1.5 s on damage, CSS rotation set from damage source direction
    - Vignette: `box-shadow` inset opacity proportional to damage received, fade over 0.5 s
    - Suppression blur: `BlurPostProcess` toggled by `HUDSystem` when `suppressionActive` (receiving fire within 3 m)
    - _Requirements: 12.2, 12.3, 12.4_

- [ ] 19. Implement UI controllers — menus, briefing, debrief
  - [ ] 19.1 Implement `MenuController` (main menu, pause menu)
    - Main menu: "Start Campaign", "Continue", "New Game" (with confirmation to clear localStorage), "Settings"
    - Pause menu (Escape): pause simulation, release pointer lock, display mission map, mission log, evidence photos, resume/quit
    - _Requirements: 3.4, 12.5, 17.2, 17.3_

  - [ ] 19.2 Implement `BriefingController` and `DebriefController`
    - Briefing: display mission location, narrative, primary + secondary objectives before mission start
    - Debrief: display score breakdown, rank change, earned unlocks; read from `ScoreAccumulator` + `computeMissionScore` result
    - _Requirements: 9.5, 9.6, 9.8, 10.6_

- [ ] 20. Implement `MissionLoader`, `Campaign`, and mission configs
  - [ ] 20.1 Implement `MissionLoader` and `Campaign` orchestrator
    - `MissionLoader.load(config)`: call `AssetManager.loadMission(glbUrl)`, load navmesh JSON, spawn player at `spawnPoint`, spawn enemies and civilians per `EnemySpawnDef`, start `MissionTimer`
    - `Campaign`: ordered array of 10–15 `MissionConfig` entries, increasing difficulty; after mission complete, advance index and write `SaveData`; on last mission complete, show campaign-complete screen with cumulative score and rank
    - _Requirements: 9.7, 9.8, 17.1, 17.2_

  - [ ] 20.2 Stub mission configs for missions 01–05
    - Create `src/missions/missions/mission01.ts` through `mission05.ts` as typed `MissionConfig` objects; define `primaryObjectives`, `enemySpawns`, `reinforcementSpawns`, `destructibleObjects`, `hvtEntityId` (where applicable), `maxCivilianCasualties`, `equipmentLoadout`
    - _Requirements: 9.1, 9.2, 9.7_

- [ ] 21. Implement asset pipeline tooling and LOD
  - [ ] 21.1 Configure Vite build and asset pipeline scripts
    - Configure Vite to bundle JS/TS under 30 MB initial budget; set up npm scripts for: `draco-compress` (glTF Draco), `ktx2-compress` (toktx CLI), `build`, `dev`, `test`
    - Verify initial bundle (main menu + mission01 assets) stays within 30 MB
    - _Requirements: 16.1, 16.2, 16.3_

  - [ ] 21.2 Implement LOD levels for character and enemy meshes
    - Apply 4-level LOD to all character/enemy meshes: LOD0 (0–15 m, ~3000 tri), LOD1 (15–30 m, ~1500), LOD2 (30–60 m, ~750), LOD3 (60 m+, billboard impostor)
    - Merge static geometry into ≤2000-tri chunks; use `InstancedMesh` for repeated objects (market stalls, barriers, crates)
    - _Requirements: 16.4_

- [ ] 22. Checkpoint — full game loop playable end-to-end
  - Ensure all tests pass, ask the user if questions arise.

- [ ] 23. Implement environment details and Saigon visual elements
  - [ ] 23.1 Add environment tags and Saigon visuals to mission scenes
    - Tag climbable geometry (`ladder`, `drainpipe`), vaultable obstacles, breachable walls/doors, destructible objects, indoor AABB volumes, exfil triggers
    - Apply Saigon visual materials: neon sign textures, propaganda poster textures, Vietnamese signage text, Ao Dai civilian materials, street food cart meshes
    - _Requirements: 14.1, 14.2, 14.6_

  - [ ] 23.2 Implement day/night lighting configuration
    - Per `MissionConfig.dayNight`: set ambient light intensity and color temperature; apply `HemisphericLight` + `DirectionalLight` for day, reduced intensity + cool hue for night
    - _Requirements: 14.7_

- [ ] 24. Integration and final wiring
  - [ ] 24.1 Wire all systems into the main game loop
    - In `main.ts`: instantiate `World`, `EventBus`, `SystemRunner`; register all systems in correct order (physics/movement/AI in fixed-step; camera/weapon/combat/audio/HUD/mission in variable); connect `Campaign` orchestrator to `BabylonEngine` render loop
    - Connect UI controllers to `EventBus` events and `Campaign` state
    - _Requirements: 1.4, 9.x_

  - [ ]* 24.2 Write integration tests for save persistence and physics initialization
    - Save persistence: `SaveSystem.save(data)` → `SaveSystem.load()` returns identical object
    - Physics initialization: Havok loads in test environment, capsule resolves collision correctly in a minimal test scene
    - _Requirements: 15.4, 17.1, 17.4_

  - [ ]* 24.3 Write integration tests for asset pipeline and audio initialization
    - Asset pipeline: exported `.glb` + `.ktx2` files parse without error in `AssetManager`
    - Audio: Howler.js context unlocks on user gesture; `update3DPosition` updates panner position correctly
    - _Requirements: 13.2, 16.1, 16.2_

- [ ] 25. Final checkpoint — all systems verified, all property tests passing
  - Ensure all tests pass, ask the user if questions arise.

---

## Notes

- Tasks marked with `*` are optional and can be skipped for a faster MVP; core systems still function without them
- Each task references specific requirements for full traceability
- The 14 property-based tests (fast-check) each carry their Property number and validate universal invariants that cannot be easily covered by example-based tests alone
- Unit tests (Vitest) cover specific examples, edge cases, and state machine transitions
- Checkpoints at tasks 8, 15, 22, and 25 ensure incremental validation at meaningful milestones
- Requirement 18 (Multiplayer) is a stretch goal and is not included in this task list; it can be added as a separate phase once the single-player campaign is complete
- All code tags must include: `// Feature: saigon-fps-game, Property N: <text>` for property-based tests as specified in the design

## Task Dependency Graph

```json
{
  "waves": [
    { "id": 0, "tasks": ["1.1", "1.2", "1.3", "2.1"] },
    { "id": 1, "tasks": ["2.2", "2.3"] },
    { "id": 2, "tasks": ["3.1"] },
    { "id": 3, "tasks": ["4.1", "5.1", "6.1", "7.1", "9.1"] },
    { "id": 4, "tasks": ["4.2", "4.3", "5.2", "5.3", "6.2", "6.3", "7.2", "7.3", "7.4", "7.5", "9.2"] },
    { "id": 5, "tasks": ["4.4", "5.4", "6.4", "6.5", "9.3", "10.1", "11.1", "12.1"] },
    { "id": 6, "tasks": ["9.4", "10.2", "11.2", "11.3", "11.4", "12.2", "13.1", "13.2", "13.3"] },
    { "id": 7, "tasks": ["14.1", "14.3", "14.5", "16.1", "17.1", "18.1"] },
    { "id": 8, "tasks": ["14.2", "14.4", "16.2", "16.3", "17.2", "18.2"] },
    { "id": 9, "tasks": ["19.1", "19.2", "20.1", "21.1"] },
    { "id": 10, "tasks": ["20.2", "21.2", "23.1", "23.2"] },
    { "id": 11, "tasks": ["24.1"] },
    { "id": 12, "tasks": ["24.2", "24.3"] }
  ]
}
```
