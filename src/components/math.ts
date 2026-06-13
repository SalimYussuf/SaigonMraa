/**
 * Plain-object math primitives used by ECS components.
 *
 * These are intentionally framework-agnostic (no Babylon.js dependency)
 * so components remain pure data structs that are easy to test and serialize.
 */

/** A point or direction in 3-D space. */
export interface Vector3 {
  x: number;
  y: number;
  z: number;
}

/** A unit quaternion representing a 3-D rotation. */
export interface Quaternion {
  x: number;
  y: number;
  z: number;
  w: number;
}
