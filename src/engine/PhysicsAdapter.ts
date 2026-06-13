/**
 * PhysicsAdapter.ts
 * Wraps physics plugin selection: Havok (primary) → Cannon-es (fallback).
 *
 * Requirements: 15.4
 * Subtask: 1.1
 */

import { Scene } from '@babylonjs/core/scene';
import { Vector3 } from '@babylonjs/core/Maths/math.vector';
import { HavokPlugin } from '@babylonjs/core/Physics/v2/Plugins/havokPlugin';
import { CannonJSPlugin } from '@babylonjs/core/Physics/Plugins/cannonJSPlugin';
// Side-effect import: augments Scene with enablePhysics() method.
import '@babylonjs/core/Physics/physicsEngineComponent';
import * as Cannon from 'cannon-es';
import HavokPhysics from '@babylonjs/havok';

/** Gravity applied to the physics world (standard Earth gravity downward). */
const GRAVITY = new Vector3(0, -9.81, 0);

type PhysicsPluginName = 'havok' | 'cannon-es';

export class PhysicsAdapter {
  /** The plugin that is currently active ('havok' or 'cannon-es'). */
  activePlugin: PhysicsPluginName | null = null;

  /**
   * Initialises physics on the given scene.
   * Attempts Havok first; falls back to Cannon-es on any error.
   *
   * Requirements: 15.4
   */
  async init(scene: Scene): Promise<void> {
    try {
      // HavokPhysics() loads the WASM binary asynchronously and returns the
      // binding object expected by the HavokPlugin constructor.
      const havokInstance = await HavokPhysics();
      const havokPlugin = new HavokPlugin(true, havokInstance);
      scene.enablePhysics(GRAVITY, havokPlugin);
      this.activePlugin = 'havok';
      console.info('[PhysicsAdapter] Havok physics plugin initialised.');
    } catch (err) {
      console.warn(
        '[PhysicsAdapter] Havok initialisation failed — falling back to Cannon-es.',
        err,
      );

      // Cannon-es: pass `true` to use the improved solver, 10 sub-steps,
      // and the Cannon namespace imported from cannon-es.
      const cannonPlugin = new CannonJSPlugin(true, 10, Cannon);
      scene.enablePhysics(GRAVITY, cannonPlugin);
      this.activePlugin = 'cannon-es';
      console.info('[PhysicsAdapter] Cannon-es physics plugin initialised.');
    }
  }
}
