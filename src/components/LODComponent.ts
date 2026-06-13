import { defineComponent } from '../ecs/types';

/**
 * LODComponent — attached to meshes that use distance-based detail reduction.
 *
 * `meshIds` and `distances` are parallel arrays:
 *   meshIds[i]    — Babylon mesh name for LOD level i
 *   distances[i]  — camera distance (metres) at which level i activates
 *
 * The AssetManager / LOD system picks the highest-detail level whose
 * distance threshold the camera has not yet exceeded.
 */
export interface LODComponent {
  /** Babylon mesh names, one per LOD level (index 0 = highest detail). */
  meshIds: string[];
  /** Distance thresholds in metres corresponding to each LOD level. */
  distances: number[];
  /** Index of the currently active LOD level. */
  currentLOD: number;
}

/** ComponentType symbol used to key the ComponentStore for LODComponent. */
export const LODComponent = defineComponent<LODComponent>();
