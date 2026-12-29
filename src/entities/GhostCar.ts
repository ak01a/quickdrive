/**
 * Personal Best (PB) Ghost Recorder, Compact Serializer, Hologram Renderer,
 * and Live Millisecond Split-Time Delta Evaluator.
 */

import { type ColorRGB, type Mat4, clamp, lerp, mat4Create } from '../engine/Math3D.js';
import { type GPUMesh, type Renderer3D } from '../engine/Renderer3D.js';
import { type RoadFrame, type TrackGenerator } from '../world/TrackGenerator.js';

export interface GhostReplayData {
  trackId: number;
  carId: string;
  colorHex: string;
  finishTimeSec: number;
  sampleIntervalSec: number;
  // Quantized flat array [s*100, lat*100, yaw*1000, roll*1000, ...] for compact localStorage persistence
  packed: number[];
}

const SAMPLE_DT = 0.05; // 20 Hz recording, smoothly interpolated at 60-240 Hz
const PB_GHOST_TINT: ColorRGB = [0.22, 0.94, 1.0];

export class GhostRecorder {
  private packed: number[] = [];
  private nextSampleTime = 0;

  reset(): void {
    this.packed = [];
    this.nextSampleTime = 0;
  }

  recordTick(runTimeSec: number, s: number, lat: number, yaw: number, roll: number): void {
    if (runTimeSec + 1e-5 < this.nextSampleTime) return;
    this.packed.push(
      Math.round(s * 100),
      Math.round(lat * 100),
      Math.round(yaw * 1000),
      Math.round(roll * 1000)
    );
    this.nextSampleTime += SAMPLE_DT;
  }

  finalize(trackId: number, carId: string, colorHex: string, finishTimeSec: number, finalS: number, lat: number): GhostReplayData {
    // Ensure final finish-line sample is captured
    this.packed.push(Math.round(finalS * 100), Math.round(lat * 100), 0, 0);
    return {
      trackId,
      carId,
      colorHex,
      finishTimeSec: Number(finishTimeSec.toFixed(3)),
      sampleIntervalSec: SAMPLE_DT,
      packed: this.packed.slice(),
    };
  }
}

export class GhostPlayer {
  private data: GhostReplayData | null = null;
  private sampleCount = 0;

  private scratchFrame: RoadFrame = {
    px: 0, py: 0, pz: 0, fx: 0, fy: 0, fz: -1,
    rx: 1, ry: 0, rz: 0, ux: 0, uy: 1, uz: 0,
    yaw: 0, pitch: 0, bank: 0,
  };
  private scratchMat: Mat4 = mat4Create();

  load(replay: GhostReplayData | null): void {
    this.data = replay;
    this.sampleCount = replay ? Math.floor(replay.packed.length / 4) : 0;
  }

  get hasGhost(): boolean {
    return this.data !== null && this.sampleCount >= 2;
  }

  get pbTimeSec(): number | null {
    return this.data ? this.data.finishTimeSec : null;
  }

  /**
   * Compute live split/PB time delta (in seconds) at player's current distance `playerS`.
   * Negative = AHEAD of Personal Best pace! Positive = BEHIND Personal Best pace.
   */
  computeLiveDelta(runTimeSec: number, playerS: number): number | null {
    if (!this.data || this.sampleCount < 2 || playerS < 15) return null;

    const pk = this.data.packed;
    const targetS100 = playerS * 100;

    // Binary search monotonically increasing longitudinal position s
    let lo = 0;
    let hi = this.sampleCount - 1;
    if (targetS100 >= pk[hi * 4]) {
      return runTimeSec - this.data.finishTimeSec;
    }

    while (lo + 1 < hi) {
      const mid = (lo + hi) >>> 1;
      if (pk[mid * 4] <= targetS100) lo = mid;
      else hi = mid;
    }

    const s0 = pk[lo * 4];
    const s1 = pk[hi * 4];
    const frac = s1 > s0 ? clamp((targetS100 - s0) / (s1 - s0), 0, 1) : 0;
    const ghostTimeAtS = (lo + frac) * this.data.sampleIntervalSec;
    return runTimeSec - ghostTimeAtS;
  }

  /** Render translucent hologram Personal Best Ghost Car */
  render(
    runTimeSec: number,
    playerS: number,
    renderer: Renderer3D,
    trackGen: TrackGenerator,
    carMeshes: ReadonlyMap<string, GPUMesh>
  ): void {
    if (!this.data || this.sampleCount < 2) return;
    if (runTimeSec > this.data.finishTimeSec + 0.6) return;

    const mesh = carMeshes.get(this.data.carId);
    if (!mesh) return;

    const fIdx = clamp(runTimeSec / this.data.sampleIntervalSec, 0, this.sampleCount - 1.0001);
    const i0 = Math.floor(fIdx);
    const t = fIdx - i0;
    const o0 = i0 * 4;
    const o1 = Math.min(this.sampleCount - 1, i0 + 1) * 4;
    const pk = this.data.packed;

    const s = lerp(pk[o0], pk[o1], t) * 0.01;
    const lat = lerp(pk[o0 + 1], pk[o1 + 1], t) * 0.01;
    const yaw = lerp(pk[o0 + 2], pk[o1 + 2], t) * 0.001;
    const roll = lerp(pk[o0 + 3], pk[o1 + 3], t) * 0.001;

    // Fade ghost gently when right on top of the player's cockpit so it never blocks vision!
    const distToPlayer = Math.abs(s - playerS);
    const alpha = clamp(0.18 + (distToPlayer / 14.0) * 0.44, 0.18, 0.60);

    trackGen.sampleRoad(s, this.scratchFrame);
    trackGen.composeEntityMatrix(this.scratchMat, this.scratchFrame, lat, 0.0, yaw, roll);
    renderer.drawGhostMesh(mesh, this.scratchMat, PB_GHOST_TINT, alpha, runTimeSec);
  }
}
