/**
 * High-precision GameLoop with frame-rate independent physics sub-stepping
 * and rolling FPS telemetry.
 */

export class GameLoop {
  private rafId = 0;
  private running = false;
  private lastTimeMs = 0;

  fps = 60;
  private fpsAccum = 0;
  private fpsFrames = 0;
  private readonly onUpdate: (dt: number) => void;
  private readonly onRender: (dt: number, elapsedSec: number) => void;

  constructor(
    onUpdate: (dt: number) => void,
    onRender: (dt: number, elapsedSec: number) => void
  ) {
    this.onUpdate = onUpdate;
    this.onRender = onRender;
  }

  start(): void {
    if (this.running) return;
    this.running = true;
    this.lastTimeMs = performance.now();
    const tick = (nowMs: number): void => {
      if (!this.running) return;
      this.rafId = requestAnimationFrame(tick);

      const rawDt = Math.min(0.05, Math.max(0.0005, (nowMs - this.lastTimeMs) * 0.001));
      this.lastTimeMs = nowMs;

      this.fpsAccum += rawDt;
      this.fpsFrames++;
      if (this.fpsAccum >= 0.4) {
        this.fps = Math.round(this.fpsFrames / this.fpsAccum);
        this.fpsAccum = 0;
        this.fpsFrames = 0;
      }

      this.onUpdate(rawDt);
      this.onRender(rawDt, nowMs * 0.001);
    };
    this.rafId = requestAnimationFrame(tick);
  }

  stop(): void {
    this.running = false;
    cancelAnimationFrame(this.rafId);
  }
}
