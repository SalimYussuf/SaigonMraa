/**
 * AudioAdapter.ts
 * Wraps Howler.js for positional 3D audio, cross-fade, reverb, and
 * per-frame emitter position updates.
 *
 * Requirements: 13.2, 13.3, 13.4, 13.6
 * Subtask: 1.2
 */

import { Howl, Howler } from 'howler';
import type { HowlOptions } from 'howler';
import { Vector3 } from '@babylonjs/core/Maths/math.vector';

/** Shape describing how a sound was registered. */
interface SoundEntry {
  howl: Howl;
  /** Active Howler sound instance id, if playing. */
  soundId?: number;
}

export class AudioAdapter {
  /** Registry of loaded sounds keyed by their unique string key. */
  private readonly _sounds = new Map<string, SoundEntry>();

  // ---------------------------------------------------------------------------
  // Sound registration
  // ---------------------------------------------------------------------------

  /**
   * Registers (preloads) a sound so it can later be played by key.
   * For 3D spatialized sounds pass `spatial: true`.
   *
   * @param key    Unique identifier (e.g. 'pistol_fire', 'patrol_music').
   * @param src    URL(s) to the audio file.
   * @param options Additional Howl options.
   */
  register(
    key: string,
    src: string | string[],
    options: Omit<HowlOptions, 'src'> = {},
  ): void {
    if (this._sounds.has(key)) return;

    const howl = new Howl({
      src: Array.isArray(src) ? src : [src],
      preload: true,
      ...options,
    });

    this._sounds.set(key, { howl });
  }

  // ---------------------------------------------------------------------------
  // Requirement 13.2 — positional 3D audio
  // ---------------------------------------------------------------------------

  /**
   * Plays a 3D spatialized sound at the given world position.
   * Sets Howler panner attributes for distance-based attenuation.
   *
   * Requirements: 13.2
   *
   * @param key      Registered sound key.
   * @param position World position of the audio emitter.
   * @param radius   Maximum audible distance in metres.
   */
  play3D(key: string, position: Vector3, radius: number): void {
    const entry = this._getEntry(key);
    if (!entry) return;

    // Configure 3-D panner before playing
    entry.howl.pannerAttr({
      panningModel: 'HRTF',
      distanceModel: 'inverse',
      refDistance: 1,
      maxDistance: radius,
      rolloffFactor: 1,
    });

    entry.howl.pos(position.x, position.y, position.z);
    const id = entry.howl.play();
    entry.soundId = id;
  }

  // ---------------------------------------------------------------------------
  // Requirement 13.3 & 13.4 — music cross-fade
  // ---------------------------------------------------------------------------

  /**
   * Linearly cross-fades from one ambient track to another.
   * Volume of `from` lerps to 0; volume of `to` lerps from 0 to its current
   * target volume over `durationMs` milliseconds.
   *
   * Requirements: 13.3, 13.4
   *
   * @param from       Key of the currently playing track to fade out.
   * @param to         Key of the track to fade in.
   * @param durationMs Duration of the cross-fade in milliseconds.
   */
  crossFade(from: string, to: string, durationMs: number): void {
    const fromEntry = this._getEntry(from);
    const toEntry = this._getEntry(to);

    if (fromEntry) {
      const fromId = fromEntry.soundId;
      // Fade out the current track
      if (fromId !== undefined) {
        fromEntry.howl.fade(fromEntry.howl.volume(), 0, durationMs, fromId);
        fromEntry.howl.once(
          'fade',
          () => {
            fromEntry.howl.stop(fromId);
          },
          fromId,
        );
      } else {
        fromEntry.howl.fade(fromEntry.howl.volume(), 0, durationMs);
        fromEntry.howl.once('fade', () => {
          fromEntry.howl.stop();
        });
      }
    }

    if (toEntry) {
      // Start at volume 0 and fade in
      const toId = toEntry.howl.play();
      toEntry.soundId = toId;
      toEntry.howl.volume(0, toId);
      toEntry.howl.fade(0, 1, durationMs, toId);
    }
  }

  // ---------------------------------------------------------------------------
  // Requirement 13.6 — reverb for indoor gunshots
  // ---------------------------------------------------------------------------

  /**
   * Applies a Web Audio reverb (convolver) node to the specified sound.
   * Uses Howler's raw Web Audio context to insert a ConvolverNode.
   *
   * Requirements: 13.6
   *
   * @param soundId Registered sound key to apply reverb to.
   */
  applyReverb(soundId: string): void {
    const entry = this._getEntry(soundId);
    if (!entry) return;

    const ctx = Howler.ctx as AudioContext | undefined;
    if (!ctx) {
      console.warn('[AudioAdapter] Web Audio context not available for reverb.');
      return;
    }

    // Create a simple convolver-based reverb via an impulse response buffer.
    const convolver = ctx.createConvolver();
    const irBuffer = AudioAdapter._createImpulseResponse(ctx, 2.0, 2.0, false);
    convolver.buffer = irBuffer;

    // Splice the convolver between Howler's master gain and the destination.
    // Howler exposes `masterGain`; we connect our node in series.
    const masterGain = (Howler as unknown as { masterGain: GainNode }).masterGain;
    if (masterGain) {
      masterGain.disconnect();
      masterGain.connect(convolver);
      convolver.connect(ctx.destination);
      console.info(`[AudioAdapter] Reverb applied to '${soundId}'.`);
    }
  }

  // ---------------------------------------------------------------------------
  // Requirement 13.2 — per-frame emitter position update
  // ---------------------------------------------------------------------------

  /**
   * Updates the spatial position of a currently-playing 3D sound emitter.
   * Call this each frame to keep audio in sync with moving entities.
   *
   * Requirements: 13.2
   *
   * @param key      Registered sound key.
   * @param position New world position.
   */
  update3DPosition(key: string, position: Vector3): void {
    const entry = this._getEntry(key);
    if (!entry) return;

    if (entry.soundId !== undefined) {
      entry.howl.pos(position.x, position.y, position.z, entry.soundId);
    } else {
      entry.howl.pos(position.x, position.y, position.z);
    }
  }

  // ---------------------------------------------------------------------------
  // Convenience helpers
  // ---------------------------------------------------------------------------

  /**
   * Plays a registered sound (non-spatial / 2-D).
   */
  play(key: string): void {
    const entry = this._getEntry(key);
    if (!entry) return;
    entry.soundId = entry.howl.play();
  }

  /**
   * Stops a registered sound.
   */
  stop(key: string): void {
    const entry = this._getEntry(key);
    if (!entry) return;
    entry.howl.stop();
    entry.soundId = undefined;
  }

  /**
   * Returns true if the specified sound is currently playing.
   */
  isPlaying(key: string): boolean {
    const entry = this._getEntry(key);
    if (!entry) return false;
    if (entry.soundId !== undefined) {
      return entry.howl.playing(entry.soundId);
    }
    return entry.howl.playing();
  }

  // ---------------------------------------------------------------------------
  // Private helpers
  // ---------------------------------------------------------------------------

  private _getEntry(key: string): SoundEntry | undefined {
    const entry = this._sounds.get(key);
    if (!entry) {
      console.warn(`[AudioAdapter] Sound '${key}' is not registered.`);
    }
    return entry;
  }

  /**
   * Generates a synthetic impulse response buffer for a simple reverb effect.
   *
   * @param ctx      Web Audio context.
   * @param duration Reverb tail length in seconds.
   * @param decay    Exponential decay rate.
   * @param reverse  Whether to reverse the impulse.
   */
  private static _createImpulseResponse(
    ctx: AudioContext,
    duration: number,
    decay: number,
    reverse: boolean,
  ): AudioBuffer {
    const sampleRate = ctx.sampleRate;
    const length = Math.floor(sampleRate * duration);
    const impulse = ctx.createBuffer(2, length, sampleRate);

    for (let channel = 0; channel < 2; channel++) {
      const channelData = impulse.getChannelData(channel);
      for (let i = 0; i < length; i++) {
        const n = reverse ? length - i : i;
        channelData[i] =
          (Math.random() * 2 - 1) * Math.pow(1 - n / length, decay);
      }
    }
    return impulse;
  }
}
