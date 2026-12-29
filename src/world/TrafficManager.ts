/**
 * 100% Deterministic Pooled Traffic Manager with Infinite Endless Mode Support!
 * Supports 'empty' (Zen Cruise), 'light', 'normal', 'heavy', and 'extreme' presets.
 */

import { type ColorRGB, type Mat4, mat4Create, smoothstep } from '../engine/Math3D.js';
import { type TrafficMeshKind, createTrafficVehicleGeometry } from '../engine/MeshBuilder.js';
import { type GPUMesh, type Renderer3D } from '../engine/Renderer3D.js';
import { SeededRandom } from '../engine/SeededRandom.js';
import {
  TRAFFIC_CLASS_SPECS,
  TRAFFIC_PAINTS,
  TrafficVehicle,
} from '../entities/TrafficVehicle.js';
import {
  TRAFFIC_INTENSITY_MULTIPLIER,
  type TrackDefinition,
  type TrafficIntensityPreset,
} from './TrackCatalog.js';
import { type RoadFrame, type TrackGenerator } from './TrackGenerator.js';

interface TrafficBlueprint {
  id: number;
  kind: TrafficMeshKind;
  width: number;
  height: number;
  length: number;
  paint: ColorRGB;
  oncoming: boolean;
  baseLane: number;
  targetLane: number;
  laneChangeStartSec: number;
  laneChangeDurationSec: number;
  sSpawn: number;
  spawnTimeSec: number;
  signedSpeedMps: number;
}

const POOL_SIZE = 112;
const AMBER_BLINK_COLOR: ColorRGB = [1.0, 0.65, 0.05];

export class TrafficManager {
  readonly meshes = new Map<TrafficMeshKind, GPUMesh>();
  private readonly pool: TrafficVehicle[] = [];
  readonly activeVehicles: TrafficVehicle[] = [];

  private blueprints: TrafficBlueprint[] = [];
  private isEndless = false;
  lastRunSeed = 0;

  // Endless streaming state
  private endlessRng: SeededRandom = new SeededRandom(1);
  private endlessNextId = 1;
  private endlessCursorS = 88;
  private endlessOpenLane = 1;
  private endlessLaneSpeedMps: number[] = [];
  private endlessLastLaneS: Float64Array = new Float64Array(6);
  private endlessIntensity: TrafficIntensityPreset = 'normal';

  private scratchFrame: RoadFrame = {
    px: 0, py: 0, pz: 0, fx: 0, fy: 0, fz: -1,
    rx: 1, ry: 0, rz: 0, ux: 0, uy: 1, uz: 0,
    yaw: 0, pitch: 0, bank: 0,
  };
  private scratchMat: Mat4 = mat4Create();
  private signalMat: Mat4 = mat4Create();
  private readonly renderer: Renderer3D;
  private readonly trackGen: TrackGenerator;

  constructor(renderer: Renderer3D, trackGen: TrackGenerator) {
    this.renderer = renderer;
    this.trackGen = trackGen;
    const kinds: TrafficMeshKind[] = [
      'compact', 'sedan', 'coupe', 'suv',
      'van', 'box_truck', 'semi_truck', 'bus',
    ];
    for (const k of kinds) {
      this.meshes.set(k, this.renderer.uploadMesh(createTrafficVehicleGeometry(k)));
    }
    for (let i = 0; i < POOL_SIZE; i++) {
      this.pool.push(new TrafficVehicle());
    }
  }

  /** Generate a fresh 32-bit random seed every run so traffic positions, lanes & cars vary each game! */
  private freshRandomSeed(): number {
    const a = (Math.random() * 0xffffffff) >>> 0;
    const b = ((performance.now() * 1000) | 0) >>> 0;
    return ((a ^ b ^ 0x9e3779b9) >>> 0) || 1;
  }

  loadTrack(
    track: TrackDefinition,
    intensity: TrafficIntensityPreset = 'normal',
    endless: boolean = false,
    explicitSeed?: number
  ): void {
    this.isEndless = endless;
    this.endlessIntensity = intensity;
    this.blueprints = [];

    const mult = TRAFFIC_INTENSITY_MULTIPLIER[intensity] ?? 1.0;
    if (mult <= 0.001) {
      // 'empty' Zen Highway Cruise — zero AI traffic!
      this.lastRunSeed = 0;
      return;
    }

    const runSeed = explicitSeed !== undefined ? (explicitSeed >>> 0) : this.freshRandomSeed();
    this.lastRunSeed = runSeed;
    this.endlessRng = new SeededRandom(runSeed);
    this.endlessNextId = 1;
    this.endlessCursorS = 80 + this.endlessRng.range(0, 26);

    const lanes = track.laneCount;
    const oncomingSplit = track.twoWay ? Math.floor(lanes / 2) : 0;
    this.endlessOpenLane = this.endlessRng.int(oncomingSplit, lanes - 1);
    this.endlessLastLaneS = new Float64Array(lanes).fill(-9999);
    this.endlessLaneSpeedMps = [];

    for (let l = 0; l < lanes; l++) {
      const isOncoming = l < oncomingSplit;
      if (isOncoming) {
        const laneRatio = oncomingSplit > 1 ? l / (oncomingSplit - 1) : 0.5;
        const kmh = track.trafficSpeedMinKmh + laneRatio * (track.trafficSpeedMaxKmh - track.trafficSpeedMinKmh) * 0.92;
        this.endlessLaneSpeedMps.push(-(kmh / 3.6));
      } else {
        const forwardLanes = lanes - oncomingSplit;
        const idxFromRight = (lanes - 1) - l;
        const laneRatio = forwardLanes > 1 ? idxFromRight / (forwardLanes - 1) : 0.5;
        const kmh = track.trafficSpeedMinKmh + laneRatio * (track.trafficSpeedMaxKmh - track.trafficSpeedMinKmh);
        this.endlessLaneSpeedMps.push(kmh / 3.6);
      }
    }

    if (endless) {
      this.spawnTrafficWavesUpTo(track, 1450, 0);
    } else {
      const maxSpawnS = track.lengthMeters + (track.twoWay ? 2800 : 550);
      this.spawnTrafficWavesUpTo(track, maxSpawnS, 0);
    }
  }

  private spawnTrafficWavesUpTo(track: TrackDefinition, targetMaxS: number, refTimeSec: number): void {
    const mult = TRAFFIC_INTENSITY_MULTIPLIER[this.endlessIntensity] ?? 1.0;
    if (mult <= 0.001) return;

    const effDensity = Math.max(0.16, Math.min(1.45, track.trafficDensity * mult));
    const baseSpacing = Math.max(22, 74 - effDensity * 36);
    const rng = this.endlessRng;
    const lanes = track.laneCount;
    const oncomingSplit = track.twoWay ? Math.floor(lanes / 2) : 0;

    const passengerPool: readonly TrafficMeshKind[] = ['compact', 'sedan', 'sedan', 'coupe', 'suv', 'van'];
    const heavyPool: readonly TrafficMeshKind[] = ['box_truck', 'semi_truck', 'bus', 'van'];

    while (this.endlessCursorS < targetMaxS) {
      this.endlessCursorS += rng.range(baseSpacing * 0.78, baseSpacing * 1.24);
      this.endlessOpenLane = Math.max(0, Math.min(lanes - 1, this.endlessOpenLane + rng.int(-1, 1)));

      const candidates: number[] = [];
      for (let l = 0; l < lanes; l++) {
        if (l !== this.endlessOpenLane) candidates.push(l);
      }

      for (let i = candidates.length - 1; i > 0; i--) {
        const j = rng.int(0, i);
        const tmp = candidates[i];
        candidates[i] = candidates[j];
        candidates[j] = tmp;
      }

      const maxCarsInWave = Math.max(1, Math.min(candidates.length, Math.ceil(lanes * effDensity * 0.68)));
      const countInWave = rng.int(1, maxCarsInWave);

      for (let c = 0; c < countInWave; c++) {
        const lane = candidates[c];
        const isOncoming = lane < oncomingSplit;
        const jitterS = this.endlessCursorS + rng.range(-7.5, 7.5);

        const isOuterSlowLane = (isOncoming && lane === 0) || (!isOncoming && lane === lanes - 1);
        const kind: TrafficMeshKind = (isOuterSlowLane && rng.chance(0.44))
          ? rng.pick(heavyPool)
          : rng.pick(passengerPool);
        const spec = TRAFFIC_CLASS_SPECS[kind];

        const minGap = spec.length + 18.0;
        if (jitterS - this.endlessLastLaneS[lane] < minGap) {
          continue;
        }
        this.endlessLastLaneS[lane] = jitterS;

        const paint = rng.pick(TRAFFIC_PAINTS);
        // Individual driver speed personality (±12% around lane speed) so traffic packs breathe organically!
        const speedMps = this.endlessLaneSpeedMps[lane] * rng.range(0.88, 1.12);

        let targetLane = lane;
        let lcStart = 999999;
        const lcDur = rng.range(1.55, 2.15);

        if (!isOncoming && !spec.slowLaneOnly && track.laneChangeRate > 0.05 && rng.chance(track.laneChangeRate * 0.42)) {
          const dir = rng.sign();
          const candTarget = lane + dir;
          if (candTarget >= oncomingSplit && candTarget < lanes && candTarget !== this.endlessOpenLane) {
            if (Math.abs(jitterS - this.endlessLastLaneS[candTarget]) > 22.0) {
              targetLane = candTarget;
              const distAhead = Math.max(40, jitterS - (refTimeSec > 0 ? this.endlessCursorS - 950 : 0));
              const estArrivalSec = refTimeSec + distAhead / Math.max(22, 58 - speedMps);
              lcStart = Math.max(refTimeSec + 1.0, estArrivalSec - rng.range(1.4, 3.6));
              this.endlessLastLaneS[candTarget] = Math.max(this.endlessLastLaneS[candTarget], jitterS);
            }
          }
        }

        this.blueprints.push({
          id: this.endlessNextId++,
          kind,
          width: spec.width,
          height: spec.height,
          length: spec.length,
          paint,
          oncoming: isOncoming,
          baseLane: lane,
          targetLane,
          laneChangeStartSec: lcStart,
          laneChangeDurationSec: lcDur,
          sSpawn: jitterS,
          spawnTimeSec: refTimeSec,
          signedSpeedMps: speedMps,
        });
      }
    }
  }

  update(runTimeSec: number, focusS: number): void {
    for (let i = 0; i < this.activeVehicles.length; i++) {
      this.activeVehicles[i].active = false;
    }
    this.activeVehicles.length = 0;

    const track = this.trackGen.currentTrack;
    if (!track) return;

    // In Endless Free Run, continuously stream new traffic waves ahead and prune passed traffic!
    if (this.isEndless && TRAFFIC_INTENSITY_MULTIPLIER[this.endlessIntensity] > 0) {
      if (focusS + 1150 > this.endlessCursorS) {
        // Prune vehicles well behind player so blueprint array stays tiny forever!
        this.blueprints = this.blueprints.filter((bp) => {
          const curS = bp.sSpawn + bp.signedSpeedMps * (runTimeSec - bp.spawnTimeSec);
          return curS > focusS - 140;
        });
        this.spawnTrafficWavesUpTo(track, focusS + 1450, runTimeSec);
      }
    }

    const minS = focusS - 65;
    const maxS = focusS + 390;
    const blinkPhase = Math.floor(runTimeSec * 4.5) % 2 === 0;

    let poolIdx = 0;
    const bps = this.blueprints;

    for (let i = 0; i < bps.length; i++) {
      const bp = bps[i];
      const curS = bp.sSpawn + bp.signedSpeedMps * (runTimeSec - bp.spawnTimeSec);
      if (curS < minS || curS > maxS) continue;
      if (poolIdx >= POOL_SIZE) break;

      const v = this.pool[poolIdx++];
      v.active = true;
      v.id = bp.id;
      v.kind = bp.kind;
      v.width = bp.width;
      v.height = bp.height;
      v.length = bp.length;
      v.paint = bp.paint;
      v.oncoming = bp.oncoming;
      v.s = curS;
      v.signedSpeedMps = bp.signedSpeedMps;

      const baseLat = this.trackGen.getLaneOffset(bp.baseLane);
      if (bp.targetLane !== bp.baseLane) {
        const targetLat = this.trackGen.getLaneOffset(bp.targetLane);
        const dtLc = runTimeSec - bp.laneChangeStartSec;
        const dirSign = bp.targetLane > bp.baseLane ? 1 : -1;

        if (dtLc < -1.35) {
          v.lateralOffset = baseLat;
          v.relYaw = bp.oncoming ? Math.PI : 0;
          v.turnSignal = 0;
        } else if (dtLc < 0) {
          v.lateralOffset = baseLat;
          v.relYaw = bp.oncoming ? Math.PI : 0;
          v.turnSignal = dirSign as -1 | 1;
        } else if (dtLc < bp.laneChangeDurationSec) {
          const u = dtLc / bp.laneChangeDurationSec;
          const sCurve = smoothstep(0, 1, u);
          v.lateralOffset = baseLat + (targetLat - baseLat) * sCurve;
          const steerBell = Math.sin(u * Math.PI);
          v.relYaw = (bp.oncoming ? Math.PI : 0) + dirSign * 0.11 * steerBell;
          v.turnSignal = dirSign as -1 | 1;
        } else {
          v.lateralOffset = targetLat;
          v.relYaw = bp.oncoming ? Math.PI : 0;
          v.turnSignal = 0;
        }
      } else {
        v.lateralOffset = baseLat;
        v.relYaw = bp.oncoming ? Math.PI : 0;
        v.turnSignal = 0;
      }

      v.signalBlinkOn = v.turnSignal !== 0 && blinkPhase;
      this.activeVehicles.push(v);
    }
  }

  render(): void {
    const f = this.scratchFrame;

    for (let i = 0; i < this.activeVehicles.length; i++) {
      const v = this.activeVehicles[i];
      const mesh = this.meshes.get(v.kind);
      if (!mesh) continue;

      this.trackGen.sampleRoad(v.s, f);

      this.trackGen.composeEntityMatrix(
        this.scratchMat,
        f,
        v.lateralOffset,
        0.02,
        v.relYaw,
        0,
        v.width * 1.06,
        1.0,
        v.length * 1.04
      );
      this.renderer.drawMesh(this.renderer.shadowMesh, this.scratchMat);

      this.trackGen.composeEntityMatrix(
        this.scratchMat,
        f,
        v.lateralOffset,
        0.0,
        v.relYaw,
        0
      );
      this.renderer.drawMesh(mesh, this.scratchMat, v.paint);

      if (v.signalBlinkOn) {
        const sideX = v.turnSignal * (v.width * 0.44);
        const rearS = v.s + (v.oncoming ? v.length * 0.49 : -v.length * 0.49);
        this.trackGen.sampleRoad(rearS, f);
        this.trackGen.composeEntityMatrix(
          this.signalMat,
          f,
          v.lateralOffset + sideX,
          0.66,
          v.relYaw,
          0,
          0.24,
          0.14,
          0.14
        );
        this.renderer.drawMesh(this.renderer.glowBoxMesh, this.signalMat, AMBER_BLINK_COLOR, 3);
      }
    }
  }
}
