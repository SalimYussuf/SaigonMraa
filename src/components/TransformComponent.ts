import { defineComponent } from '../ecs/types';
import type { Vector3, Quaternion } from './math';

/**
 * TransformComponent — owned by every spatial entity.
 * Stores world-space position, rotation, and scale.
 */
export interface TransformComponent {
  position: Vector3;
  rotation: Quaternion;
  scale: Vector3;
}

/** ComponentType symbol used to key the ComponentStore for TransformComponent. */
export const TransformComponent = defineComponent<TransformComponent>();
