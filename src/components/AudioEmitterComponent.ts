import { defineComponent } from '../ecs/types';

/**
 * AudioEmitterComponent — marks an entity as a 3-D positional audio source.
 * The AudioSystem reads this each tick and keeps the Howler panner in sync
 * with the entity's TransformComponent position.
 */
export interface AudioEmitterComponent {
  /** Key into the AudioAdapter sound map that identifies which Howl to play. */
  soundKey: string;
  /** Maximum audible distance in metres. */
  radius: number;
  /** Playback volume in [0, 1]. */
  volume: number;
  loop: boolean;
  isPlaying: boolean;
}

/** ComponentType symbol used to key the ComponentStore for AudioEmitterComponent. */
export const AudioEmitterComponent = defineComponent<AudioEmitterComponent>();
