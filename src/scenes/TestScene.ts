/**
 * TestScene.ts
 *
 * A self-contained test room built from Babylon.js procedural geometry.
 * No external assets required.
 *
 * Layout:
 *   - 30×30 m ground plane
 *   - 4 walls (N/S/E/W), each 30 m wide × 4 m tall × 0.5 m thick
 *   - 4 scatter obstacles of varying size (vaultable where height 0.5–1.2 m)
 *   - Hemispheric ambient light + directional key-light
 */

import type { Scene } from '@babylonjs/core/scene';
import type { PhysicsAdapter } from '../engine/PhysicsAdapter';
import { Vector3 } from '@babylonjs/core/Maths/math.vector';
import { Color3 } from '@babylonjs/core/Maths/math.color';
import { HemisphericLight } from '@babylonjs/core/Lights/hemisphericLight';
import { DirectionalLight } from '@babylonjs/core/Lights/directionalLight';
import { MeshBuilder } from '@babylonjs/core/Meshes/meshBuilder';
import { StandardMaterial } from '@babylonjs/core/Materials/standardMaterial';
import { PhysicsImpostor } from '@babylonjs/core/Physics/v1/physicsImpostor';

// ---------------------------------------------------------------------------
// Helpers
// ---------------------------------------------------------------------------

/** Creates and assigns a StandardMaterial with a flat diffuse color. */
function makeMaterial(name: string, scene: Scene, hex: Color3): StandardMaterial {
  const mat = new StandardMaterial(name, scene);
  mat.diffuseColor = hex;
  mat.specularColor = new Color3(0.05, 0.05, 0.05);
  return mat;
}

// ---------------------------------------------------------------------------
// createTestScene
// ---------------------------------------------------------------------------

export function createTestScene(scene: Scene, _physicsAdapter: PhysicsAdapter): void {
  const usePhysics = scene.getPhysicsEngine() !== null;

  // -------------------------------------------------------------------------
  // Lighting
  // -------------------------------------------------------------------------

  const hemi = new HemisphericLight('hemiLight', new Vector3(0, 1, 0), scene);
  hemi.intensity = 0.6;
  hemi.groundColor = new Color3(0.15, 0.15, 0.2);

  const sun = new DirectionalLight('sunLight', new Vector3(-1, -2, -1).normalize(), scene);
  sun.intensity = 1.0;
  sun.position = new Vector3(10, 20, 10);

  // -------------------------------------------------------------------------
  // Materials
  // -------------------------------------------------------------------------

  const concreteMat = makeMaterial('concrete', scene, new Color3(0.45, 0.45, 0.42));
  const wallMat = makeMaterial('wall', scene, new Color3(0.38, 0.37, 0.35));
  const obstacleMat = makeMaterial('obstacle', scene, new Color3(0.55, 0.50, 0.40));

  // -------------------------------------------------------------------------
  // Ground
  // -------------------------------------------------------------------------

  const ground = MeshBuilder.CreateGround('ground', { width: 30, height: 30, subdivisions: 1 }, scene);
  ground.material = concreteMat;
  ground.receiveShadows = true;
  if (usePhysics) {
    ground.physicsImpostor = new PhysicsImpostor(
      ground,
      PhysicsImpostor.BoxImpostor,
      { mass: 0, restitution: 0.0, friction: 0.9 },
      scene,
    );
  }

  // -------------------------------------------------------------------------
  // Walls  (BoxImpostor, mass=0 = static)
  // Half-extents:  width=30, height=4, depth=0.5
  // Placed at ±15 on the relevant axis.
  // -------------------------------------------------------------------------

  const wallDefs: Array<{ name: string; pos: Vector3; w: number; h: number; d: number }> = [
    { name: 'wallN', pos: new Vector3(0, 2, 15),  w: 30,  h: 4, d: 0.5 },
    { name: 'wallS', pos: new Vector3(0, 2, -15), w: 30,  h: 4, d: 0.5 },
    { name: 'wallE', pos: new Vector3(15, 2, 0),  w: 0.5, h: 4, d: 30  },
    { name: 'wallW', pos: new Vector3(-15, 2, 0), w: 0.5, h: 4, d: 30  },
  ];

  for (const wd of wallDefs) {
    const wall = MeshBuilder.CreateBox(wd.name, { width: wd.w, height: wd.h, depth: wd.d }, scene);
    wall.position = wd.pos;
    wall.material = wallMat;
    if (usePhysics) {
      wall.physicsImpostor = new PhysicsImpostor(
        wall,
        PhysicsImpostor.BoxImpostor,
        { mass: 0, restitution: 0.0, friction: 0.9 },
        scene,
      );
    }
  }

  // -------------------------------------------------------------------------
  // Scatter obstacles
  // Heights: 0.8 m (vaultable), 1.0 m (vaultable), 1.5 m (cover, not vaultable), 0.6 m (vaultable)
  // -------------------------------------------------------------------------

  const obstacleDefs: Array<{
    name: string;
    pos: Vector3;
    w: number;
    h: number;
    d: number;
    vaultable: boolean;
  }> = [
    { name: 'crate1',   pos: new Vector3(4, 0.4, 6),   w: 1.2, h: 0.8, d: 1.2,  vaultable: true  },
    { name: 'crate2',   pos: new Vector3(-5, 0.5, 4),  w: 1.0, h: 1.0, d: 1.0,  vaultable: true  },
    { name: 'cover1',   pos: new Vector3(6, 0.75, -4), w: 2.5, h: 1.5, d: 0.5,  vaultable: false },
    { name: 'lowblock', pos: new Vector3(-3, 0.3, -6), w: 1.5, h: 0.6, d: 1.5,  vaultable: true  },
  ];

  for (const od of obstacleDefs) {
    const obs = MeshBuilder.CreateBox(od.name, { width: od.w, height: od.h, depth: od.d }, scene);
    obs.position = od.pos;
    obs.material = obstacleMat;
    obs.receiveShadows = true;
    obs.metadata = { vaultable: od.vaultable };
    if (usePhysics) {
      obs.physicsImpostor = new PhysicsImpostor(
        obs,
        PhysicsImpostor.BoxImpostor,
        { mass: 0, restitution: 0.0, friction: 0.8 },
        scene,
      );
    }
  }
}
