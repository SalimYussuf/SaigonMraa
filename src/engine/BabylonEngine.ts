/**
 * BabylonEngine.ts
 * Wraps Babylon.js Engine initialization, WebGL 2.0 detection,
 * render loop management, and disposal.
 *
 * Requirements: 1.1, 1.5, 1.6
 */

import { Engine } from '@babylonjs/core/Engines/engine';
import { Scene } from '@babylonjs/core/scene';

export class BabylonEngine {
  private readonly _engine: Engine;

  private constructor(engine: Engine) {
    this._engine = engine;
  }

  /**
   * Initializes Babylon.js Engine on the given canvas.
   * Detects WebGL 2.0 availability (Requirement 1.6) and shows a
   * human-readable error if it is unavailable.
   */
  static init(canvas: HTMLCanvasElement): BabylonEngine {
    // Proactively check for WebGL 2.0 support before handing off to Babylon.
    if (!BabylonEngine.isWebGL2Available()) {
      BabylonEngine.showWebGLError();
      throw new Error(
        'WebGL 2.0 is not available in this browser/GPU. ' +
          'Please update your browser or GPU drivers.',
      );
    }

    // antialias=true, preserveDrawingBuffer=false for best perf
    const engine = new Engine(canvas, true, {
      preserveDrawingBuffer: false,
      stencil: true,
      disableWebGL2Support: false,
    });

    // Resize engine whenever the window resizes
    window.addEventListener('resize', () => engine.resize());

    console.info('[BabylonEngine] Initialized with WebGL 2.0.');
    return new BabylonEngine(engine);
  }

  /**
   * Returns the raw Babylon.js Engine instance so other adapters can
   * use it to create scenes, register plugins, etc.
   */
  get rawEngine(): Engine {
    return this._engine;
  }

  /**
   * Creates and returns a new Babylon.js Scene attached to this engine.
   */
  createScene(): Scene {
    return new Scene(this._engine);
  }

  /**
   * Starts the Babylon.js render loop (Requirement 1.4).
   * @param callback Called on every frame.
   */
  runRenderLoop(callback: () => void): void {
    this._engine.runRenderLoop(callback);
  }

  /**
   * Stops the render loop and disposes the engine and all its resources.
   */
  dispose(): void {
    this._engine.stopRenderLoop();
    this._engine.dispose();
    console.info('[BabylonEngine] Disposed.');
  }

  // ---------------------------------------------------------------------------
  // Private helpers
  // ---------------------------------------------------------------------------

  /**
   * Returns true if WebGL 2.0 is supported by the current browser.
   */
  private static isWebGL2Available(): boolean {
    try {
      const testCanvas = document.createElement('canvas');
      const ctx = testCanvas.getContext('webgl2');
      return ctx !== null;
    } catch {
      return false;
    }
  }

  /**
   * Makes the #webgl-error overlay visible in the DOM (Requirement 1.6).
   * Falls back gracefully if the element is not found.
   */
  private static showWebGLError(): void {
    const errorEl = document.getElementById('webgl-error');
    if (errorEl) {
      errorEl.classList.add('visible');
    } else {
      // Fallback: create a blocking overlay dynamically
      const div = document.createElement('div');
      div.style.cssText = [
        'position:fixed;inset:0;background:#1a0000;color:#ff4444',
        'font-family:monospace;font-size:1.2rem;display:flex',
        'flex-direction:column;align-items:center;justify-content:center',
        'gap:1rem;text-align:center;padding:2rem;z-index:9999',
      ].join(';');
      div.innerHTML =
        '<h1>WebGL 2.0 Not Supported</h1>' +
        '<p>Your browser or GPU does not support WebGL 2.0, which is required to run Saigon M.R.A.A.</p>' +
        '<p>Please update your browser or GPU drivers and try again.</p>';
      document.body.appendChild(div);
    }
  }
}
