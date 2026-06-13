/**
 * AssetManager.ts
 * Handles glTF/glb mission streaming, KTX2 texture loading, and LOD building.
 *
 * Requirements: 16.1, 16.2, 16.3, 16.4, 16.5
 * Subtask: 1.3
 */

import { Scene } from '@babylonjs/core/scene';
import { SceneLoader } from '@babylonjs/core/Loading/sceneLoader';
import type { ISceneLoaderProgressEvent } from '@babylonjs/core/Loading/sceneLoader';
import { Mesh } from '@babylonjs/core/Meshes/mesh';
import { KhronosTextureContainer2 } from '@babylonjs/core/Misc/khronosTextureContainer2';

// Register glTF/glb loader — side-effect import.
import '@babylonjs/core/Loading/Plugins/babylonFileLoader';
import '@babylonjs/loaders/glTF';

export class AssetManager {
  private readonly _scene: Scene;

  constructor(scene: Scene) {
    this._scene = scene;

    // Register the KTX2 / Basis Universal loader so KTX2-compressed textures
    // are decoded transparently when encountered (Requirement 16.2).
    AssetManager._registerKTX2(scene);
  }

  // ---------------------------------------------------------------------------
  // Requirement 16.3, 16.5 — incremental mission asset streaming
  // ---------------------------------------------------------------------------

  /**
   * Streams a glTF/glb mission asset into the current scene asynchronously.
   * Invokes `onProgress` with a value in [0, 1] as data arrives.
   * Resolves when all geometry and textures are available (Requirement 16.5).
   *
   * @param glbUrl     URL of the `.glb` file to load.
   * @param onProgress Callback receiving fractional progress (0 → 1).
   */
  async loadMission(
    glbUrl: string,
    onProgress: (progress: number) => void,
  ): Promise<void> {
    // Show loading indicator by notifying the caller at 0% immediately.
    onProgress(0);

    await SceneLoader.AppendAsync(
      '',          // rootUrl — empty string; glbUrl is the full path
      glbUrl,
      this._scene,
      (event: ISceneLoaderProgressEvent) => {
        if (event.lengthComputable && event.total > 0) {
          onProgress(event.loaded / event.total);
        }
      },
      '.glb',
    );

    // Signal completion (Requirement 16.5: prevent mission start until ready).
    onProgress(1);
    console.info(`[AssetManager] Mission loaded: ${glbUrl}`);
  }

  // ---------------------------------------------------------------------------
  // Requirement 16.4 — Level-of-Detail
  // ---------------------------------------------------------------------------

  /**
   * Builds LOD levels for the given mesh.
   * For each distance in `distances`, a simplified mesh is created at the
   * corresponding LOD level using `addLODLevel`.
   *
   * The caller is expected to have pre-baked LOD meshes appended to the scene
   * (e.g. named `mesh.name + '_lod1'`, `'_lod2'`, etc.) after `loadMission`.
   * If a pre-baked LOD mesh is not found, `null` is passed to `addLODLevel`
   * which tells Babylon.js to hide the original mesh at that distance.
   *
   * Design LOD table (Requirement 16.4):
   *   LOD0   0–15 m  : full mesh  (~3 000 tri)
   *   LOD1  15–30 m  : 50% reduced
   *   LOD2  30–60 m  : 75% reduced
   *   LOD3  60 m+    : billboard impostor (or null → hidden)
   *
   * @param mesh      The Babylon.js Mesh to add LOD levels to.
   * @param distances Array of camera-distances at which each LOD activates.
   *                  Length should match the number of desired LOD levels.
   */
  buildLOD(mesh: Mesh, distances: number[]): void {
    distances.forEach((distance, index) => {
      const lodName = `${mesh.name}_lod${index + 1}`;
      const lodMesh =
        (this._scene.getMeshByName(lodName) as Mesh | null) ?? null;

      // addLODLevel(distance, mesh | null):
      //   null = hide the mesh beyond this distance.
      mesh.addLODLevel(distance, lodMesh);

      console.info(
        `[AssetManager] LOD${index + 1} for '${mesh.name}' at ${distance}m → '${lodName}' (${lodMesh ? 'found' : 'null/hidden'})`,
      );
    });
  }

  // ---------------------------------------------------------------------------
  // Private helpers
  // ---------------------------------------------------------------------------

  /**
   * Registers the KhronosTextureContainer2 (KTX2/Basis Universal) plugin
   * with the engine so KTX2-compressed textures are decoded automatically
   * (Requirement 16.2).
   */
  private static _registerKTX2(scene: Scene): void {
    try {
      const engine = scene.getEngine();
      // KhronosTextureContainer2 registers itself with the engine on construction.
      new KhronosTextureContainer2(engine);
      console.info('[AssetManager] KTX2 / Basis Universal loader registered.');
    } catch (err) {
      console.warn('[AssetManager] KTX2 loader registration failed.', err);
    }
  }
}
