# Requirements Document

## Introduction

Saigon FPS is a browser-based, single-player first-person shooter set in the urban districts of Ho Chi Minh City (Saigon). The player takes the role of a member of the Saigon Mobile Rapid Action Unit (M.R.A.A.), tasked with neutralizing organized crime across a campaign of 10–15 escalating missions. The game runs entirely in the browser using Babylon.js and Vite + TypeScript, targets an initial load under 30 MB, and emphasizes tactical combat, arrest mechanics, civilian protection, and a richly atmospheric Vietnamese urban environment.

## Glossary

- **Game**: The browser-based FPS application as a whole.
- **Player**: The human user controlling the protagonist officer.
- **Character**: The in-game first-person avatar controlled by the Player.
- **Enemy**: An AI-controlled hostile NPC (Thug, Gunner, Sniper, or Boss HVT).
- **Civilian**: An AI-controlled non-hostile NPC present in mission areas.
- **HVT**: High-Value Target — a Boss-class Enemy that is the primary arrest/elimination objective of a mission.
- **Mission**: A discrete, self-contained gameplay session with defined objectives, a map, and a scoring phase.
- **Campaign**: The ordered sequence of 10–15 Missions presented to the Player.
- **Scene**: The Babylon.js 3D rendering context for a Mission or menu.
- **Level**: The 3D geometry and layout of a Mission's playable area.
- **AI_Controller**: The subsystem that drives Enemy and Civilian behavior via state machines.
- **Combat_System**: The subsystem handling hit detection, damage, recoil, and death.
- **Movement_System**: The subsystem handling Character locomotion, collision, and traversal.
- **Weapon**: A held item with firing, reload, and ammo state (Pistol, SMG, Shotgun, Assault Rifle, Baton).
- **Equipment**: A consumable item carried by the Character (Flashbang, Smoke Grenade, Breach Charge, Medkit, Body Armor).
- **Alarm_State**: A global mission flag indicating that Enemies are aware of the Player's presence and reinforcements may spawn.
- **Cover**: A Level geometry feature that Enemies use to reduce their exposure to gunfire.
- **Score**: A numeric summary of Player performance across a Mission, factoring time, accuracy, arrests, kills, civilians saved, and evidence gathered.
- **Rank**: A progression tier earned across the Campaign (Officer → Detective → Inspector → M.R.A.A. Commander).
- **HUD**: The minimal on-screen overlay displaying health, armor, ammo, weapon, objective compass, and hit direction indicator.
- **Physics_Engine**: Havok (via Babylon.js) or Cannon-es, handling rigid-body simulation and collision.
- **Audio_Engine**: Howler.js, handling positional and ambient audio playback.
- **Asset_Pipeline**: The Blender → glTF export and texture compression workflow.

---

## Requirements

### Requirement 1: Core Rendering and Scene Initialization

**User Story:** As a Player, I want the game to load and render a 3D scene in my browser without installing anything, so that I can play immediately on any modern desktop.

#### Acceptance Criteria

1. THE Game SHALL initialize a Babylon.js WebGL rendering context within the browser on page load without requiring any browser plugin or installation.
2. WHEN the Game loads, THE Game SHALL display the main menu within 5 seconds on a connection delivering 10 Mbps or faster.
3. THE Game SHALL target an initial asset bundle size of 30 MB or less, excluding assets streamed after the first scene is interactive.
4. THE Game SHALL run at a minimum of 30 frames per second on hardware meeting the baseline specification (dedicated GPU with WebGL 2.0 support, 8 GB RAM).
5. THE Game SHALL use Vite as the build system and TypeScript as the implementation language throughout the codebase.
6. WHEN a WebGL 2.0 context cannot be created, THE Game SHALL display a human-readable error message instructing the Player to update their browser or GPU drivers.

---

### Requirement 2: Player Movement and Traversal

**User Story:** As a Player, I want responsive first-person movement with traversal options like vaulting, crouching, and leaning, so that I can navigate the urban environment tactically.

#### Acceptance Criteria

1. THE Movement_System SHALL move the Character in the direction corresponding to the WASD keys relative to the camera's horizontal orientation.
2. WHEN the Player holds the sprint key (Left Shift), THE Movement_System SHALL increase the Character's movement speed by 60% and decrease the Character's Stamina at a rate of 20 units per second.
3. WHILE the Character's Stamina is 0, THE Movement_System SHALL prevent sprinting until Stamina recovers to at least 25 units.
4. THE Character's Stamina SHALL recover at a rate of 10 units per second while the Character is not sprinting.
5. WHEN the Player presses the crouch key (C), THE Movement_System SHALL lower the Character's collision capsule height by 40% and reduce movement speed by 35%.
6. WHEN the Player presses the jump key (Space) and the Character is on a surface, THE Movement_System SHALL apply an upward impulse to the Character.
7. WHEN the Player presses the lean-left key (Q) or lean-right key (E), THE Movement_System SHALL translate and rotate the camera 25 cm laterally without moving the Character's collision capsule.
8. WHEN the Character's movement path intersects a vault-eligible obstacle (height between 0.5 m and 1.2 m, depth less than 0.8 m), THE Movement_System SHALL allow the Player to vault over it by pressing the interact key (F).
9. WHEN the Character is adjacent to a climbable surface (ladder or drainpipe tagged as climbable), THE Movement_System SHALL allow vertical movement along it while the interact key (F) is held.
10. WHEN the Player initiates a sprint and then presses the crouch key while moving, THE Movement_System SHALL execute a slide lasting 0.8 seconds before transitioning to the crouch state.
11. THE Movement_System SHALL apply collision detection against all static Level geometry and prevent the Character from passing through it.

---

### Requirement 3: First-Person Camera and Pointer Lock

**User Story:** As a Player, I want precise mouse-look controls with pointer lock, so that aiming feels accurate and immersive.

#### Acceptance Criteria

1. WHEN the Player clicks the game canvas, THE Game SHALL request pointer lock on the canvas element, capturing mouse movement for camera control.
2. WHILE pointer lock is active, THE Game SHALL rotate the camera yaw and pitch in proportion to raw mouse movement delta, scaled by the Player's configured mouse sensitivity.
3. THE Game SHALL clamp camera pitch to a range of −80° to +80° to prevent gimbal flip.
4. WHEN pointer lock is released (Escape key), THE Game SHALL pause gameplay and display the pause menu.
5. WHEN the Player activates aim-down-sights (right mouse button), THE Game SHALL reduce the camera field-of-view by 20° over 120 ms to simulate ADS zoom.
6. WHEN the Player releases aim-down-sights, THE Game SHALL restore the camera field-of-view to its default value over 120 ms.

---

### Requirement 4: Weapon System

**User Story:** As a Player, I want a set of firearms with realistic handling — recoil, reload, ammo limits — so that combat feels weighty and decisions about ammo management matter.

#### Acceptance Criteria

1. THE Game SHALL provide the following Weapon types: Pistol (default, always available), SMG, Shotgun, and Assault Rifle.
2. THE Combat_System SHALL model hitscan hit detection for the Pistol, SMG, and Assault Rifle.
3. THE Combat_System SHALL model individual projectile simulation for the Shotgun, spawning 8 pellets per shot with spread derived from a configurable cone angle.
4. WHEN the Player fires a Weapon with remaining ammo in the current magazine, THE Combat_System SHALL consume one round, apply recoil to the camera, and emit a raycast (or projectiles for the Shotgun) from the barrel.
5. WHEN a Weapon's magazine is empty and the Player attempts to fire, THE Game SHALL play a dry-fire audio cue and prevent firing until the Weapon is reloaded.
6. WHEN the Player presses the reload key (R) and the current Weapon's magazine is not full and reserve ammo is available, THE Combat_System SHALL begin a reload animation lasting the Weapon's configured reload duration, then replenish the magazine from reserve ammo.
7. WHILE a Weapon is reloading, THE Combat_System SHALL prevent firing.
8. THE Combat_System SHALL apply recoil as a randomized upward and lateral camera kick whose magnitude is proportional to the Weapon's configured recoil profile.
9. THE Game SHALL provide a Baton as a melee Weapon available at all times with unlimited uses.
10. WHEN the Player strikes an Enemy with the Baton from behind or strikes a wounded Enemy, THE Combat_System SHALL trigger the arrest-eligible state on that Enemy.

---

### Requirement 5: Damage Model and Health System

**User Story:** As a Player, I want a health and armor system with headshot mechanics and partial regeneration, so that tactical positioning and accuracy are meaningfully rewarded.

#### Acceptance Criteria

1. THE Character SHALL have a maximum health of 100 units and a maximum armor of 100 units.
2. WHEN the Character receives damage, THE Combat_System SHALL first deplete armor (if any remains) before depleting health, at a ratio of 2 armor units absorbed per 1 health unit.
3. WHEN the Character's health reaches 0, THE Game SHALL trigger the mission-failure state and display the death screen.
4. WHILE the Character's health is above 25 units, THE Combat_System SHALL not regenerate health.
5. WHEN the Character's health is 25 units or below and the Character has not taken damage for 8 seconds, THE Combat_System SHALL regenerate health at a rate of 5 units per second up to a maximum of 25 units.
6. WHEN a hitscan ray or projectile strikes an Enemy's head hitbox, THE Combat_System SHALL multiply the base weapon damage by 2.5.
7. WHEN an Enemy receives a non-lethal hit, THE AI_Controller SHALL apply a stagger reaction, interrupting the Enemy's current action for 0.4 seconds.
8. WHEN an Enemy's health reaches 0, THE AI_Controller SHALL transition the Enemy to the dead state, dropping their held Weapon on the ground.
9. THE Character SHALL be able to pick up a Body Armor item from the Level or from a dead Enemy to restore armor up to the maximum value.
10. THE Character SHALL be able to use a Medkit item to restore 50 health units, not exceeding the maximum health value.

---

### Requirement 6: Arrest and Non-Lethal System

**User Story:** As a Player, I want to arrest criminals rather than kill them, so that I can earn bonus score and fulfill non-lethal mission objectives.

#### Acceptance Criteria

1. WHEN an Enemy is in the arrest-eligible state (wounded below 20% health or struck from behind by the Baton), THE Game SHALL display an arrest prompt to the Player.
2. WHEN the Player activates the arrest action (F key) on an arrest-eligible Enemy, THE Combat_System SHALL transition the Enemy to the arrested state within 1.5 seconds.
3. WHILE an Enemy is in the arrested state, THE AI_Controller SHALL prevent that Enemy from taking any combat action.
4. THE Score system SHALL award 150 bonus score points for each Enemy successfully arrested.
5. WHEN a mission designates an HVT as a mandatory arrest, THE Mission SHALL transition to the mission-failure state if the HVT is killed rather than arrested.
6. THE Score system SHALL calculate a non-lethal completion bonus of 500 points when all Enemies in a Mission are arrested rather than killed.

---

### Requirement 7: Enemy AI Behavior

**User Story:** As a Player, I want enemies that react intelligently — patrolling, taking cover, flanking — so that each encounter feels dynamic and challenging.

#### Acceptance Criteria

1. THE AI_Controller SHALL implement four Enemy archetypes: Thug (melee/pistol, minimal tactics), Gunner (uses Cover, suppresses, attempts flanking), Sniper (holds elevated position, emits a visible laser-sight warning beam), and Boss HVT (armored, uses grenades, can call reinforcements).
2. THE AI_Controller SHALL implement three behavior states for each Enemy: Idle, Alert, and Combat, with defined transitions between them.
3. WHEN an Enemy in the Idle state detects the Player within its configured detection radius and line-of-sight cone, THE AI_Controller SHALL transition that Enemy to the Alert state.
4. WHEN an Enemy in the Alert state detects confirmed Player presence (visual or audio), THE AI_Controller SHALL transition that Enemy to the Combat state.
5. WHEN an Enemy in the Combat state loses line-of-sight to the Player for 10 consecutive seconds, THE AI_Controller SHALL transition that Enemy back to the Alert state.
6. WHILE an Enemy is in the Combat state, THE AI_Controller SHALL direct Gunner-type Enemies to move between Cover positions using navigation mesh pathfinding.
7. WHEN a Gunner Enemy reaches a Cover position, THE AI_Controller SHALL cause the Enemy to suppress the Player's last known position by firing bursts.
8. WHEN the Alarm_State is active, THE AI_Controller SHALL spawn reinforcement Enemies at designated spawn points at a rate and count defined by the Mission configuration.
9. WHEN a Civilian detects gunfire or an Enemy in Combat state within 15 m, THE AI_Controller SHALL cause the Civilian to run away from the source and enter the cowering state.
10. THE AI_Controller SHALL use a navigation mesh to compute pathfinding routes for all Enemies navigating the Level.

---

### Requirement 8: Alarm and Reinforcement System

**User Story:** As a Player, I want a dynamic alarm system where stealth prevents reinforcements and destroying radios gives me tactical control over escalation.

#### Acceptance Criteria

1. WHEN an Enemy transitions to the Combat state and is not neutralized within 5 seconds, THE Game SHALL activate the Alarm_State for the current Mission.
2. WHEN the Player destroys a radio or jammer object in the Level, THE Game SHALL prevent further reinforcement spawning from that object's associated spawn group.
3. WHILE the Alarm_State is active and at least one active radio or jammer remains, THE AI_Controller SHALL continue spawning reinforcements at the configured interval.
4. WHEN all radios and jammers in the Level are destroyed, THE Game SHALL deactivate the Alarm_State regardless of remaining Enemies.
5. WHEN the Mission starts without triggering the Alarm_State, THE Score system SHALL award a stealth bonus of 300 points.

---

### Requirement 9: Mission Structure and Objectives

**User Story:** As a Player, I want clearly defined mission objectives with primary and side goals, so that I know what to accomplish and have reasons to engage beyond just combat.

#### Acceptance Criteria

1. THE Mission SHALL define at least one primary objective, which must be completed for mission success (examples: arrest HVT, eliminate all Enemies, reach exfil point).
2. THE Mission SHALL define zero or more side objectives, whose completion is optional but contributes to Score (examples: confiscate firearms, save all Civilians, non-lethal completion, gather evidence).
3. WHEN all primary objectives are completed and the Character reaches the exfil point within the Mission timer, THE Game SHALL transition to the debrief screen.
4. WHEN the Mission timer expires before all primary objectives are completed, THE Game SHALL transition to the mission-failure state.
5. THE Game SHALL present a briefing screen before each Mission displaying the mission location, narrative context, and all objectives.
6. WHEN the Player completes a Mission, THE Score system SHALL compute and display the final Score using the formula: base_score + time_bonus + accuracy_bonus + arrest_bonus + civilian_bonus + evidence_bonus − civilian_casualty_penalty.
7. THE Campaign SHALL contain between 10 and 15 Missions ordered by increasing difficulty.
8. WHEN the Player completes all Campaign Missions, THE Game SHALL display a campaign-complete screen with cumulative Score and earned Rank.

---

### Requirement 10: Scoring and Progression

**User Story:** As a Player, I want a rank and unlock system that rewards skilled play, so that I have long-term motivation to improve and replay missions.

#### Acceptance Criteria

1. THE Score system SHALL track the following per-Mission metrics: elapsed time, shots fired, shots hit, Enemies arrested, Enemies killed, Civilians saved, Civilians killed, and evidence items collected.
2. THE Score system SHALL calculate accuracy as (shots_hit / shots_fired) × 100, clamped between 0 and 100.
3. THE Score system SHALL deduct 200 points per Civilian killed by the Player.
4. WHEN a Mission's civilian casualty count exceeds the Mission's configured maximum allowable casualties, THE Game SHALL trigger the mission-failure state immediately.
5. THE Game SHALL define four Rank tiers: Officer (0–4,999 cumulative score), Detective (5,000–14,999), Inspector (15,000–29,999), and M.R.A.A. Commander (30,000+).
6. WHEN the Player's cumulative Score crosses a Rank threshold, THE Game SHALL display a rank-up notification and unlock any Weapons or Equipment associated with that Rank.
7. THE Game SHALL persist cumulative Score, current Rank, and completed Mission states in browser local storage so that progress is retained between sessions.
8. WHEN local storage data is absent or corrupted, THE Game SHALL initialize a new save state at Rank Officer with zero cumulative Score.

---

### Requirement 11: Equipment and Consumables

**User Story:** As a Player, I want tactical equipment like flashbangs and breach charges, so that I can approach encounters with varied strategies.

#### Acceptance Criteria

1. THE Character SHALL be able to carry and use the following Equipment types: Flashbang, Smoke Grenade, Breach Charge, Medkit, and Body Armor.
2. WHEN the Player throws a Flashbang and it detonates within 8 m of an Enemy or the Player with line-of-sight to the blast, THE Combat_System SHALL apply a 3-second blindness effect to that entity.
3. WHEN the Player deploys a Smoke Grenade, THE Game SHALL render a volumetric smoke cloud with a 4 m radius that persists for 12 seconds, blocking line-of-sight for both the Player and Enemies.
4. WHEN the Player places a Breach Charge on a breachable wall or door and detonates it, THE Game SHALL destroy or open the target geometry and apply a blast-damage radius of 3 m.
5. WHEN the Player kicks a door (F key while facing a door within 1.5 m), THE Game SHALL open or destroy the door and stagger any Enemy within 1.5 m on the other side.
6. THE Game SHALL limit each Equipment type to a maximum carry count defined per item in the Mission configuration (e.g., 2 Flashbangs, 1 Breach Charge).

---

### Requirement 12: HUD and User Interface

**User Story:** As a Player, I want a clean, minimal HUD and a pause menu with map and mission log, so that I can stay informed without cluttering my view.

#### Acceptance Criteria

1. THE HUD SHALL display the following elements at all times during active gameplay: current health (bottom-left), current armor (bottom-left), current weapon name and magazine count / reserve ammo (bottom-right), and active objective text (top or compass area).
2. THE HUD SHALL render a hit-direction indicator — a directional arc at the screen edge — that appears for 1.5 seconds when the Character receives damage.
3. WHEN the Character receives damage, THE HUD SHALL display a red vignette overlay whose intensity is proportional to the damage received, fading over 0.5 seconds.
4. WHEN the Character is being suppressed (receiving fire within 3 m), THE HUD SHALL apply a blur post-process effect to the scene.
5. WHEN the Player opens the pause menu (Escape key), THE Game SHALL pause simulation, release pointer lock, and display the pause menu containing: mission map, mission log, evidence photos collected, and resume/quit options.
6. THE Game SHALL display a crosshair that expands in proportion to the current Weapon's spread when the Character is moving or firing.
7. WHEN the Character's Stamina drops below 25 units, THE HUD SHALL display a visual stamina warning indicator.

---

### Requirement 13: Audio System

**User Story:** As a Player, I want immersive positional audio and dynamic music, so that the city feels alive and combat feels intense.

#### Acceptance Criteria

1. THE Audio_Engine SHALL play ambient city soundscape (motorbike engines, honking, rain, street vendor chatter) as a looping stereo background track during active missions.
2. THE Audio_Engine SHALL apply positional (3D spatialized) audio to all Weapon fire, footstep, and Enemy voice events, attenuating with distance according to a configured falloff curve.
3. WHEN the Game transitions from patrol (no Enemies in Combat state) to combat (at least one Enemy in Combat state), THE Audio_Engine SHALL cross-fade from the ambient patrol music track to the combat music track within 2 seconds.
4. WHEN all Enemies in Combat state are neutralized, THE Audio_Engine SHALL cross-fade back to the patrol music track within 4 seconds.
5. THE Audio_Engine SHALL play radio dispatch voice lines in Vietnamese with English subtitle overlays when mission objectives are updated or key events occur.
6. WHEN the Player fires a Weapon indoors, THE Audio_Engine SHALL apply a reverb filter to the gunshot audio event.

---

### Requirement 14: Environment and Destructibles

**User Story:** As a Player, I want a Saigon-flavored urban environment with destructible elements and dynamic hazards, so that the world feels reactive and battles have environmental consequences.

#### Acceptance Criteria

1. THE Level SHALL include geometry representing Saigon urban districts: street level with market stalls, multi-story buildings with balconies and rooftop access, alleyways, and at least one riverside or elevated structure per Mission.
2. THE Level SHALL include climbable drainpipes and ladders providing rooftop and balcony access where indicated in the Mission layout.
3. WHEN the Player or an explosion applies sufficient force to a tagged destructible object (motorbike, electrical box, thin wall), THE Physics_Engine SHALL simulate destruction and apply relevant gameplay effects (explosion radius damage for motorbikes, stun radius for electrical boxes).
4. WHEN an electrical box is destroyed, THE Game SHALL apply a 2-second stun effect to all Enemies and the Player within 4 m.
5. THE Level SHALL include interactive glass surfaces that shatter when struck by a projectile or explosion.
6. THE Game SHALL render Saigon-style visual elements: neon signs, street food carts, Ao Dai fashion on Civilians, propaganda poster textures, and Vietnamese text on signage.
7. THE Game SHALL support both day and night lighting configurations per Mission, with corresponding ambient light intensity and color temperature adjustments.

---

### Requirement 15: Physics Integration

**User Story:** As a Player, I want physically simulated objects and collision, so that the environment feels grounded and combat interactions are believable.

#### Acceptance Criteria

1. THE Physics_Engine SHALL simulate rigid-body physics for dropped Weapons, thrown Equipment items, and tagged dynamic Level objects.
2. THE Physics_Engine SHALL compute continuous collision detection for the Character and all projectile objects to prevent tunneling through geometry.
3. WHEN a Shotgun pellet or explosion impulse is applied to a physics-enabled object, THE Physics_Engine SHALL apply the corresponding force vector and torque to that object.
4. THE Game SHALL use Havok (via Babylon.js plugin) as the primary Physics_Engine, with Cannon-es as the documented fallback.

---

### Requirement 16: Asset Pipeline and Performance

**User Story:** As a developer, I want a well-defined asset pipeline and performance budgets, so that the game loads fast and runs smoothly in the browser.

#### Acceptance Criteria

1. THE Asset_Pipeline SHALL export all 3D models from Blender in glTF 2.0 format (.glb) with Draco mesh compression applied.
2. THE Asset_Pipeline SHALL compress all diffuse and normal map textures to KTX2 / Basis Universal format before deployment.
3. THE Game SHALL load Mission assets using incremental streaming, so that the initial page load delivers the main menu and first Mission assets within the 30 MB budget.
4. THE Game SHALL implement Level-of-Detail (LOD) reduction for meshes beyond 30 m from the Character to maintain the 30 fps minimum frame rate budget.
5. WHEN texture streaming is in progress, THE Game SHALL display a loading indicator and prevent the Mission from starting until all required assets are available.

---

### Requirement 17: Save and Session Persistence

**User Story:** As a Player, I want my progress saved automatically, so that I don't lose campaign advancement between browser sessions.

#### Acceptance Criteria

1. WHEN a Mission is completed, THE Game SHALL write the updated cumulative Score, Rank, completed Mission index, and unlocked Weapons/Equipment to browser local storage.
2. WHEN the Player returns to the main menu after completing a Mission, THE Game SHALL read local storage and resume the Campaign from the next Mission in sequence.
3. WHEN the Player selects "New Game" from the main menu, THE Game SHALL prompt for confirmation before clearing local storage and resetting all progress.
4. THE Game SHALL store save data in a versioned JSON structure so that future game updates can migrate existing save data without data loss.

---

### Requirement 18: Multiplayer (Stretch Goal)

**User Story:** As a Player, I want an optional co-op or versus multiplayer mode, so that I can play with or against friends in the same mission areas.

#### Acceptance Criteria

1. WHERE the multiplayer feature is enabled, THE Game SHALL support at least 2 concurrent Players in the same Mission instance via a WebSocket-based networking layer.
2. WHERE the multiplayer feature is enabled, THE Game SHALL synchronize Character position, weapon state, and Enemy AI state across all connected Players at a tick rate of 20 Hz or higher.
3. WHERE the multiplayer feature is enabled, THE Game SHALL designate one client as the authoritative host for physics and AI simulation, with other clients receiving state updates.
