/**
 * Player Car Physics, Multi-Speed Gearbox Simulation, Career Upgrades,
 * Interactive Vehicle Systems (Headlights, Horn, Wipers/Spray, Nitro), and 3D Rendering.
 */

import {
  type ColorRGB,
  type Mat4,
  clamp,
  damp,
  hexToRgb,
  mat4Create,
} from '../engine/Math3D.js';
import { type ControlSnapshot } from '../engine/InputManager.js';
import { type CarMeshSpec, createPlayerCarGeometry } from '../engine/MeshBuilder.js';
import { type GPUMesh, type Renderer3D } from '../engine/Renderer3D.js';
import { type RoadFrame, type TrackGenerator } from '../world/TrackGenerator.js';
import {
  CAR_CATALOG,
  type CarSpec,
  type CarUpgradeState,
  EMPTY_UPGRADES,
  getCarById,
  getUpgradedCarStats,
} from './CarCatalog.js';

interface LampSocket {
  x: number;
  y: number;
  z: number;
  halfW: number;
}

interface ExhaustSocket {
  x: number;
  y: number;
  z: number;
  dirX: number;
  dirZ: number;
}

const TAIL_LAMP_SLOTS = 4;
const TAIL_RIBBON_CAP = 32;
const SKID_NODE_CAP = 96;
const TIRE_SMOKE_CAP = 32;

function getTailLampSockets(m: CarMeshSpec): LampSocket[] {
  const w = m.width;
  const L = m.length;
  const wr = m.wheelRadius;
  const baseY = wr * 0.46;

  switch (m.archetype) {
    case 'ae86':
      return [
        { x: -w * 0.30, y: baseY + 0.48, z: L * 0.485, halfW: 0.044 },
        { x:  w * 0.30, y: baseY + 0.48, z: L * 0.485, halfW: 0.044 },
      ];
    case 'miata':
      return [
        { x: -w * 0.32, y: baseY + 0.46, z: L * 0.470, halfW: 0.040 },
        { x:  w * 0.32, y: baseY + 0.46, z: L * 0.470, halfW: 0.040 },
      ];
    case 's15':
      return [
        { x: -w * 0.32, y: baseY + 0.52, z: L * 0.478, halfW: 0.045 },
        { x:  w * 0.32, y: baseY + 0.52, z: L * 0.478, halfW: 0.045 },
      ];
    case 'rx7_rotary':
      // Dual round rotary tail lenses per side!
      return [
        { x: -w * 0.33, y: baseY + 0.46, z: L * 0.492, halfW: 0.034 },
        { x: -w * 0.22, y: baseY + 0.46, z: L * 0.492, halfW: 0.032 },
        { x:  w * 0.22, y: baseY + 0.46, z: L * 0.492, halfW: 0.032 },
        { x:  w * 0.33, y: baseY + 0.46, z: L * 0.492, halfW: 0.034 },
      ];
    case 'r34_gtr':
      // Signature Quad Round Skyline GT-R R34 Taillights (Outer Large + Inner Small)!
      return [
        { x: -w * 0.35, y: baseY + 0.50, z: L * 0.496, halfW: 0.042 },
        { x: -w * 0.20, y: baseY + 0.49, z: L * 0.496, halfW: 0.033 },
        { x:  w * 0.20, y: baseY + 0.49, z: L * 0.496, halfW: 0.033 },
        { x:  w * 0.35, y: baseY + 0.50, z: L * 0.496, halfW: 0.042 },
      ];
    case 'supra_mk4':
      return [
        { x: -w * 0.36, y: baseY + 0.49, z: L * 0.504, halfW: 0.034 },
        { x: -w * 0.25, y: baseY + 0.49, z: L * 0.504, halfW: 0.034 },
        { x:  w * 0.25, y: baseY + 0.49, z: L * 0.504, halfW: 0.034 },
        { x:  w * 0.36, y: baseY + 0.49, z: L * 0.504, halfW: 0.034 },
      ];
    case 'm3_gtr':
      return [
        { x: -w * 0.33, y: baseY + 0.52, z: L * 0.486, halfW: 0.046 },
        { x:  w * 0.33, y: baseY + 0.52, z: L * 0.486, halfW: 0.046 },
      ];
    case 'huracan_v10':
      return [
        { x: -w * 0.32, y: baseY + 0.48, z: L * 0.480, halfW: 0.042 },
        { x:  w * 0.32, y: baseY + 0.48, z: L * 0.480, halfW: 0.042 },
      ];
    case 'shiden_v12':
      return [
        { x: -w * 0.36, y: baseY + 0.44, z: L * 0.490, halfW: 0.040 },
        { x: -w * 0.14, y: baseY + 0.44, z: L * 0.490, halfW: 0.034 },
        { x:  w * 0.14, y: baseY + 0.44, z: L * 0.490, halfW: 0.034 },
        { x:  w * 0.36, y: baseY + 0.44, z: L * 0.490, halfW: 0.040 },
      ];
    case 'bike_r6':
    case 'bike_panigale':
    case 'bike_hayabusa':
    case 'bike_h2r':
      return [
        { x: 0, y: wr + 0.50, z: L * 0.34 + 0.145, halfW: 0.040 },
      ];
  }
}

function getExhaustSockets(m: CarMeshSpec): ExhaustSocket[] {
  const w = m.width;
  const L = m.length;
  const wr = m.wheelRadius;
  const baseY = wr * 0.46;
  const rzBike = L * 0.34;

  switch (m.archetype) {
    case 'ae86':
      return [{ x: -w * 0.28, y: baseY + 0.09, z: L * 0.53, dirX: 0, dirZ: 1 }];
    case 'miata':
      return [{ x:  w * 0.26, y: baseY + 0.09, z: L * 0.51, dirX: 0, dirZ: 1 }];
    case 's15':
      return [{ x: -w * 0.28, y: baseY + 0.11, z: L * 0.54, dirX: -0.06, dirZ: 1 }];
    case 'rx7_rotary':
      return [{ x:  w * 0.26, y: baseY + 0.11, z: L * 0.54, dirX: 0.05, dirZ: 1 }];
    case 'r34_gtr':
      return [
        { x: -w * 0.28, y: baseY + 0.12, z: L * 0.54, dirX: 0, dirZ: 1 },
        { x:  w * 0.28, y: baseY + 0.12, z: L * 0.54, dirX: 0, dirZ: 1 },
      ];
    case 'supra_mk4':
      return [{ x: -w * 0.27, y: baseY + 0.11, z: L * 0.55, dirX: -0.04, dirZ: 1 }];
    case 'm3_gtr':
      // Signature motorsport passenger-side rocker exhaust + rear diffuser flow
      return [{ x:  w * 0.53, y: baseY + 0.11, z: 0.28, dirX: 0.30, dirZ: 0.95 }];
    case 'huracan_v10':
      return [
        { x: -0.14, y: baseY + 0.34, z: L * 0.51, dirX: 0, dirZ: 1 },
        { x:  0.14, y: baseY + 0.34, z: L * 0.51, dirX: 0, dirZ: 1 },
      ];
    case 'shiden_v12':
      return [
        { x: -0.18, y: baseY + 0.28, z: L * 0.50, dirX: 0, dirZ: 1 },
        { x:  0.18, y: baseY + 0.28, z: L * 0.50, dirX: 0, dirZ: 1 },
      ];
    case 'bike_hayabusa':
      return [
        { x: -0.19, y: wr + 0.14, z: rzBike * 0.68 + 0.28, dirX: 0, dirZ: 1 },
        { x:  0.19, y: wr + 0.14, z: rzBike * 0.68 + 0.28, dirX: 0, dirZ: 1 },
      ];
    case 'bike_r6':
    case 'bike_panigale':
    case 'bike_h2r':
      return [{ x: 0.18, y: wr + 0.12, z: rzBike * 0.54 + 0.24, dirX: 0, dirZ: 1 }];
  }
}

export class PlayerCar {
  readonly carMeshes = new Map<string, GPUMesh>();
  readonly crashedBikeMeshes = new Map<string, GPUMesh>();

  spec: CarSpec = CAR_CATALOG[0];
  upgrades: CarUpgradeState = { ...EMPTY_UPGRADES };
  paintHex = '#f8f9fa';
  paintRgb: ColorRGB = hexToRgb('#f8f9fa');

  // Curvilinear track state
  s = 0;
  prevS = 0;
  lateralOffset = 0;
  prevLateralOffset = 0;
  speedMps = 0;
  lateralVelMps = 0;

  relYaw = 0;
  prevRelYaw = 0;
  bodyRoll = 0;
  bodyPitch = 0;
  steerVisual = 0;

  // Real-life Motorcycle 2nd-order Lean & Counter-Steer state
  leanAngle = 0;  // Signed lean in radians (+ = leaning right, - = leaning left, up to ~0.86 rad / 49 deg!)
  leanRate = 0;   // Roll angular velocity (rad/s)

  // Multi-speed Gearbox & RPM telemetry (conveyed cleanly via RPM/audio/accel — zero shift flash!)
  gear = 1;
  rpm = 1200;
  rpmNorm = 0.15;       // 0 .. 1 between idleRpm and redlineRpm
  shiftTimer = 0;       // > 0 during mechanical gear change clutch cut
  onGearShift?: (newGear: number, isUpshift: boolean) => void;

  // Nitro Boost & Braking thermal state
  nitroCharge = 1.0;
  private nitroDepletedLock = false;
  boosting = false;
  braking = false;
  brakeAmount = 0;
  brakeDiscHeat = 0;    // 0 .. 1 thermal brake rotor glow
  autoThrottle = true;

  // Interactive cockpit / passenger systems
  headlightsOn = false;
  headlightFlashTimer = 0;
  hornActive = false;
  hornRemoteTimer = 0;
  wiperTimer = 0;
  wiperPhase = 0;
  washerTimer = 0;

  crashed = false;
  finished = false;

  private scratchFrame: RoadFrame = {
    px: 0, py: 0, pz: 0, fx: 0, fy: 0, fz: -1,
    rx: 1, ry: 0, rz: 0, ux: 0, uy: 1, uz: 0,
    yaw: 0, pitch: 0, bank: 0,
  };
  private scratchMat: Mat4 = mat4Create();
  private flatRoadMat: Mat4 = mat4Create();
  private readonly renderer: Renderer3D;

  // Zero-alloc Optical Shutter-Persistence Tail-Lamp Streak History (up to 4 lamps * TAIL_RIBBON_CAP: [x,y,z, age, alpha])
  private ribbonData = new Float32Array(TAIL_LAMP_SLOTS * TAIL_RIBBON_CAP * 5);
  private ribbonCounts = new Int32Array(TAIL_LAMP_SLOTS);
  private lastRibbonWorldPos = new Float32Array(TAIL_LAMP_SLOTS * 3);

  // Zero-alloc Road Tire Skid-Mark History (up to 2 rear wheels * SKID_NODE_CAP: [lx,ly,lz, rx,ry,rz, age, alpha, linked])
  private skidData = new Float32Array(2 * SKID_NODE_CAP * 9);
  private skidCounts = new Int32Array(2);
  private skidWasActive = false;

  // Zero-alloc Rear-Wheel Tire Friction Smoke Pool ([x, y, z, vx, vy, vz, age, life, size, seed])
  private tireSmokeData = new Float32Array(TIRE_SMOKE_CAP * 10);
  private tireSmokeCount = 0;
  private tireSmokeSpawnAcc = 0;
  private vfxSeedCounter = 1;

  // Telemetry counters for automated verification
  activeTailRibbonSegments = 0;
  activeSkidSegments = 0;

  constructor(
    renderer: Renderer3D,
    sharedMeshes?: Map<string, GPUMesh>,
    sharedCrashedBikes?: Map<string, GPUMesh>
  ) {
    this.renderer = renderer;
    if (sharedMeshes) {
      for (const [k, v] of sharedMeshes.entries()) {
        this.carMeshes.set(k, v);
      }
    } else {
      for (const c of CAR_CATALOG) {
        this.carMeshes.set(c.id, this.renderer.uploadMesh(createPlayerCarGeometry(c.mesh, true)));
      }
    }

    if (sharedCrashedBikes) {
      for (const [k, v] of sharedCrashedBikes.entries()) {
        this.crashedBikeMeshes.set(k, v);
      }
    } else {
      for (const c of CAR_CATALOG) {
        if (c.vehicleType === 'bike') {
          this.crashedBikeMeshes.set(c.id, this.renderer.uploadMesh(createPlayerCarGeometry(c.mesh, false)));
        }
      }
    }
  }

  get isBike(): boolean {
    return this.spec.vehicleType === 'bike';
  }

  get speedKmh(): number {
    return this.speedMps * 3.6;
  }

  get effectiveTopSpeedKmh(): number {
    return getUpgradedCarStats(this.spec, this.upgrades).topSpeedKmh;
  }

  setCarAndPaint(carId: string, hexColor: string, upgrades: CarUpgradeState = EMPTY_UPGRADES): void {
    const prevId = this.spec.id;
    this.spec = getCarById(carId);
    this.upgrades = { ...upgrades };
    this.paintHex = hexColor;
    this.paintRgb = hexToRgb(hexColor);
    if (prevId !== this.spec.id) {
      this.clearVfxHistory();
    }
  }

  clearVfxHistory(): void {
    for (let i = 0; i < TAIL_LAMP_SLOTS; i++) {
      this.ribbonCounts[i] = 0;
    }
    this.skidCounts[0] = 0;
    this.skidCounts[1] = 0;
    this.skidWasActive = false;
    this.tireSmokeCount = 0;
    this.tireSmokeSpawnAcc = 0;
    this.brakeDiscHeat = 0;
    this.activeTailRibbonSegments = 0;
    this.activeSkidSegments = 0;
  }

  resetAtStart(startLateralOffset: number, defaultHeadlights: boolean): void {
    this.s = 0;
    this.prevS = 0;
    this.lateralOffset = startLateralOffset;
    this.prevLateralOffset = startLateralOffset;
    // Start in 1st gear at a gentle 36 km/h roll so acceleration builds naturally through every gear!
    this.speedMps = 36 / 3.6;
    this.lateralVelMps = 0;
    this.relYaw = 0;
    this.prevRelYaw = 0;
    this.bodyRoll = 0;
    this.bodyPitch = 0;
    this.steerVisual = 0;
    this.leanAngle = 0;
    this.leanRate = 0;

    this.gear = 1;
    this.rpm = this.spec.idleRpm + 1400;
    this.rpmNorm = 0.22;
    this.shiftTimer = 0;

    this.nitroCharge = 1.0;
    this.nitroDepletedLock = false;
    this.boosting = false;
    this.braking = false;
    this.brakeAmount = 0;
    this.brakeDiscHeat = 0;

    this.headlightsOn = defaultHeadlights;
    this.headlightFlashTimer = 0;
    this.hornActive = false;
    this.hornRemoteTimer = 0;
    this.wiperTimer = 0;
    this.wiperPhase = 0;
    this.washerTimer = 0;

    this.crashed = false;
    this.finished = false;
    this.clearVfxHistory();
  }

  triggerWasherWipers(): void {
    this.washerTimer = 1.65;
    this.wiperTimer = 2.6;
  }

  triggerHeadlightFlash(): void {
    this.headlightFlashTimer = 0.65;
  }

  triggerRemoteHorn(): void {
    this.hornRemoteTimer = 0.32;
  }

  update(dt: number, input: ControlSnapshot, roadHalfWidth: number, roadCurvature: number = 0): void {
    this.prevS = this.s;
    this.prevLateralOffset = this.lateralOffset;
    this.prevRelYaw = this.relYaw;

    this.headlightFlashTimer = Math.max(0, this.headlightFlashTimer - dt);
    this.hornRemoteTimer = Math.max(0, this.hornRemoteTimer - dt);
    this.washerTimer = Math.max(0, this.washerTimer - dt);
    this.stepVfxAges(dt);

    if (this.wiperTimer > 0 && !this.isBike) {
      this.wiperTimer = Math.max(0, this.wiperTimer - dt);
      this.wiperPhase += dt * 1.85;
    } else {
      this.wiperPhase = 0;
    }

    if (this.crashed) {
      this.speedMps = damp(this.speedMps, 0, 4.2, dt);
      this.lateralVelMps = damp(this.lateralVelMps, 0, 6.0, dt);
      this.s += this.speedMps * dt;
      this.rpm = damp(this.rpm, this.spec.idleRpm, 8.0, dt);
      this.rpmNorm = 0;
      this.boosting = false;
      this.braking = false;
      this.brakeAmount = 0;
      this.brakeDiscHeat = Math.max(0, this.brakeDiscHeat - dt * 0.65);
      this.hornActive = false;
      return;
    }

    const stats = getUpgradedCarStats(this.spec, this.upgrades);
    this.shiftTimer = Math.max(0, this.shiftTimer - dt);

    const effThrottle = input.brake > 0.05
      ? 0
      : (this.autoThrottle ? Math.max(0.85, input.throttle) : input.throttle);
    this.braking = input.brake > 0.08;
    this.brakeAmount = this.braking ? clamp(input.brake, 0, 1) : 0;
    if (this.braking && this.speedKmh > 52) {
      const thermalRate = this.brakeAmount * clamp(this.speedKmh / 175, 0.35, 1.45) * 1.45;
      this.brakeDiscHeat = clamp(this.brakeDiscHeat + thermalRate * dt, 0, 1);
    } else {
      const upgCoolingBonus = (this.upgrades.brakes ?? 0) * 0.14;
      const airflowCool = 0.52 + upgCoolingBonus + this.speedKmh * 0.0032;
      this.brakeDiscHeat = Math.max(0, this.brakeDiscHeat - airflowCool * dt);
    }

    if (this.nitroDepletedLock && this.nitroCharge >= 0.24) {
      this.nitroDepletedLock = false;
    }
    if (!input.boost && this.nitroCharge >= 0.12) {
      this.nitroDepletedLock = false;
    }

    const canBoost = stats.nitroDurationSec > 0 && !this.nitroDepletedLock && this.nitroCharge > 0.005 && !this.braking;
    this.boosting = input.boost && canBoost;
    if (this.boosting) {
      this.nitroCharge = Math.max(0, this.nitroCharge - dt / stats.nitroDurationSec);
      if (this.nitroCharge <= 0.005) {
        this.nitroDepletedLock = true;
        this.boosting = false;
      }
    } else {
      const rechargeRate = this.speedKmh > stats.topSpeedKmh * 0.72 ? 0.09 : 0.045;
      this.nitroCharge = Math.min(1.0, this.nitroCharge + rechargeRate * dt);
    }

    const baseTopMps = stats.topSpeedKmh / 3.6;
    const maxMps = (stats.topSpeedKmh + (this.boosting ? stats.nitroBoostKmh : 0)) / 3.6;

    // Multi-Speed Gearbox Ratios (progressive gear top speeds)
    const G = this.spec.gears;
    const gearMaxSpeedRatio = (g: number): number => {
      // Gear 1 reaches ~32% of base top speed, curving smoothly to 100% in top gear
      const t = g / G;
      return 0.24 + 0.76 * Math.pow(t, 0.86);
    };

    const curGearCeilMps = baseTopMps * gearMaxSpeedRatio(this.gear);
    const prevGearCeilMps = this.gear > 1 ? baseTopMps * gearMaxSpeedRatio(this.gear - 1) : 0;

    // Check Automatic Upshift & Rev-Matched Downshift (conveyed strictly via RPM/engine audio & accel)
    if (this.shiftTimer <= 0) {
      if (this.gear < G && this.speedMps >= curGearCeilMps * 0.91 && !this.braking) {
        this.gear++;
        this.shiftTimer = this.isBike ? stats.shiftDurationSec * 0.72 : stats.shiftDurationSec;
        this.onGearShift?.(this.gear, true);
      } else if (this.gear > 1 && this.speedMps < prevGearCeilMps * 0.78) {
        this.gear--;
        this.shiftTimer = stats.shiftDurationSec * 0.60;
        this.onGearShift?.(this.gear, false);
      }
    }

    // Calculate authentic in-gear RPM — tall top-gear overdrive keeps highway top speed smooth (~84% redline, ~93% w/ Nitro)
    const isTopGear = this.gear >= G;
    const updatedCeilMps = isTopGear
      ? baseTopMps * 1.11
      : baseTopMps * gearMaxSpeedRatio(this.gear);
    const updatedFloorMps = this.gear > 1 ? baseTopMps * gearMaxSpeedRatio(this.gear - 1) * 0.56 : 0;
    const gearSpan = Math.max(4.0, updatedCeilMps - updatedFloorMps);
    const rawGearFrac = clamp((this.speedMps - updatedFloorMps) / gearSpan, 0.06, 0.96);
    const targetRpm = this.spec.idleRpm + rawGearFrac * (this.spec.redlineRpm - this.spec.idleRpm);
    this.rpm = damp(this.rpm, clamp(targetRpm, this.spec.idleRpm, this.spec.redlineRpm * 0.965), 14.0, dt);
    this.rpmNorm = clamp((this.rpm - this.spec.idleRpm) / (this.spec.redlineRpm - this.spec.idleRpm), 0, 1);

    // Realistic Progressive Longitudinal Acceleration & Upgraded Braking Power!
    if (this.braking) {
      const decelRate = stats.brakeDecelMps2;
      this.speedMps = Math.max(25 / 3.6, this.speedMps - decelRate * input.brake * dt);
    } else if (this.shiftTimer > 0) {
      this.speedMps = Math.max(0, this.speedMps - 1.2 * dt);
    } else if (effThrottle > 0.02) {
      const speedRatio = clamp(this.speedMps / maxMps, 0, 1.15);
      const gearAdvantage = 1.28 - (this.gear - 1) / Math.max(1, G - 1) * 0.46;
      const aeroFalloff = Math.max(0.16, 1.08 - speedRatio * speedRatio * 0.86);
      const boostBonus = this.boosting ? (this.isBike ? 9.0 : 7.8) : 0.0;
      const accel = stats.accelMps2 * gearAdvantage * aeroFalloff * effThrottle + boostBonus;

      if (this.speedMps < maxMps) {
        this.speedMps = Math.min(maxMps, this.speedMps + accel * dt);
      } else {
        this.speedMps = damp(this.speedMps, maxMps, 1.8, dt);
      }
    } else {
      this.speedMps = Math.max(30 / 3.6, this.speedMps - 7.5 * dt);
    }

    // Centrifugal cornering pull when the highway curves & twists (kappa > 0 = left turn -> pulls outward +X)
    const centrifugalDrift = clamp(roadCurvature * this.speedMps * this.speedMps * 0.165, -7.6, 7.6);

    if (this.isBike) {
      // =========================================================================
      // REAL-LIFE MOTORCYCLE COUNTER-STEERING, GYROSCOPIC INERTIA & LEAN PHYSICS
      // =========================================================================
      // Grounded, realistic motorcycle lean (~16 deg at low speed up to ~28.5 deg at highway speed)
      // while preserving full lateral lane-carving responsiveness!
      const speedBlend = clamp((this.speedKmh - 42) / 135, 0, 1);
      const maxLeanRad = 0.28 + speedBlend * 0.22; // up to 0.50 rad (~28.6 deg)
      const targetLean = input.steer * maxLeanRad;

      // Gyroscopic wheel precession: lighter flick at mid-speed, planted stability at 280+ km/h
      const gyroStiffness = 1.0 - clamp((this.speedKmh - 110) / 260, 0, 0.28);
      const omega = stats.steerResponse * 0.90 * gyroStiffness;
      const zeta = 0.88; // Near-critical roll damping (crisp S-chicane flicks with zero wobble!)

      const rollAccel = omega * omega * (targetLean - this.leanAngle) - 2.0 * zeta * omega * this.leanRate;
      this.leanRate = clamp(this.leanRate + rollAccel * dt, -4.6, 4.6);
      this.leanAngle = clamp(this.leanAngle + this.leanRate * dt, -0.54, 0.54);

      // Authentic counter-steer bar angle: bars momentarily turn OPPOSITE the roll rate to tip into the lean!
      this.steerVisual = clamp(-this.leanRate * 0.16 + this.leanAngle * 0.34, -1.0, 1.0);

      // Lateral highway carving normalized to the grounded max lean so handling stays razor-sharp!
      const normTan = Math.tan(this.leanAngle * 0.85) / Math.tan(0.50 * 0.85);
      const speedAuthority = clamp(this.speedKmh / 115, 0.52, 1.02);
      const counterImpulse = -this.leanRate * 0.18;
      const targetLatVel = normTan * (stats.lateralSpeedMps * 0.76) * speedAuthority + counterImpulse + centrifugalDrift;
      this.lateralVelMps = damp(this.lateralVelMps, targetLatVel, 22.0, dt);

      this.s += this.speedMps * dt;
      this.lateralOffset += this.lateralVelMps * dt;

      const hardClamp = roadHalfWidth + 0.55;
      if (Math.abs(this.lateralOffset) > hardClamp) {
        this.lateralOffset = clamp(this.lateralOffset, -hardClamp, hardClamp);
        this.leanRate *= 0.5;
      }

      const slipYaw = clamp((this.lateralVelMps - centrifugalDrift) / Math.max(20, this.speedMps), -0.24, 0.24);
      this.relYaw = damp(this.relYaw, slipYaw * 1.12 + this.leanAngle * 0.08, 16.0, dt);
      // Negative relRoll tilts bike + rider INTO the turn (+leanAngle right -> -relRoll tilts top +X right!)
      this.bodyRoll = -this.leanAngle;

      // Telescopic front-fork dive under braking & subtle power-wheelie float in lower gears / Nitro!
      const wheelieTorque = (!this.braking && effThrottle > 0.5)
        ? ((this.gear <= 2 ? -0.055 : -0.018) + (this.boosting ? -0.055 : 0))
        : 0;
      const forkDive = this.braking ? 0.082 * this.brakeAmount : 0;
      const shiftKick = this.shiftTimer > 0 ? 0.022 : 0;
      this.bodyPitch = damp(this.bodyPitch, forkDive + wheelieTorque + shiftKick, 12.5, dt);
    } else {
      // =========================================================================
      // 4-WHEEL AUTOMOTIVE CHASSIS & SUSPENSION ROLL PHYSICS
      // =========================================================================
      this.leanAngle = 0;
      this.leanRate = 0;
      this.steerVisual = damp(this.steerVisual, input.steer, 17.0, dt);
      const speedSteerAuthority = clamp(this.speedKmh / 115, 0.52, 1.05);
      const targetLatVel = input.steer * stats.lateralSpeedMps * speedSteerAuthority + centrifugalDrift;
      this.lateralVelMps = damp(this.lateralVelMps, targetLatVel, stats.steerResponse, dt);

      this.s += this.speedMps * dt;
      this.lateralOffset += this.lateralVelMps * dt;

      const hardClamp = roadHalfWidth + 0.5;
      this.lateralOffset = clamp(this.lateralOffset, -hardClamp, hardClamp);

      const slipYaw = clamp((this.lateralVelMps - centrifugalDrift) / Math.max(20, this.speedMps), -0.20, 0.20);
      this.relYaw = damp(this.relYaw, slipYaw * 1.15, 15.0, dt);
      // Grounded, taut sports-suspension body roll (~1.25 deg max)
      this.bodyRoll = damp(this.bodyRoll, input.steer * 0.022, 13.0, dt);
      const shiftKick = this.shiftTimer > 0 ? -0.014 : 0;
      const targetPitch = (this.braking ? 0.032 * this.brakeAmount : (this.boosting ? -0.024 : -0.006 * effThrottle)) + shiftKick;
      this.bodyPitch = damp(this.bodyPitch, targetPitch, 11.0, dt);
    }

    this.hornActive = input.hornActive || this.hornRemoteTimer > 0;
  }

  get effectiveHeadlights(): number {
    if (this.headlightFlashTimer > 0) {
      return (Math.floor(this.headlightFlashTimer * 14) % 2 === 0) ? 1.55 : 0.65;
    }
    return this.headlightsOn ? 1.0 : 0.0;
  }

  private stepVfxAges(dt: number): void {
    if (dt <= 0) return;
    // 1. Age & prune optical shutter-persistence tail-lamp streak nodes (~0.055s..0.145s realistic ~3m..5m shutter trail!)
    const maxRibbonAge = clamp(
      0.055 + clamp((this.speedKmh - 145) / 155, 0, 1) * 0.072 + (this.boosting ? 0.020 : 0) + (this.braking ? 0.015 : 0),
      0.055,
      0.148
    );
    for (let lamp = 0; lamp < TAIL_LAMP_SLOTS; lamp++) {
      const count = this.ribbonCounts[lamp];
      const base = lamp * TAIL_RIBBON_CAP * 5;
      let keep = 0;
      for (let i = 0; i < count; i++) {
        const o = base + i * 5;
        const nextAge = this.ribbonData[o + 3] + dt;
        if (nextAge < maxRibbonAge) {
          keep = i + 1;
          this.ribbonData[o + 3] = nextAge;
        }
      }
      this.ribbonCounts[lamp] = keep;
    }

    // 2. Age & prune asphalt tire skid-mark nodes
    const maxSkidAge = 3.2;
    for (let wheel = 0; wheel < 2; wheel++) {
      const count = this.skidCounts[wheel];
      const base = wheel * SKID_NODE_CAP * 9;
      let keep = 0;
      for (let i = 0; i < count; i++) {
        const o = base + i * 9;
        const nextAge = this.skidData[o + 6] + dt;
        if (nextAge < maxSkidAge) {
          keep = i + 1;
          this.skidData[o + 6] = nextAge;
        }
      }
      this.skidCounts[wheel] = keep;
    }

    // 3. Step rear-wheel tire friction smoke puffs
    let writeIdx = 0;
    for (let i = 0; i < this.tireSmokeCount; i++) {
      const o = i * 10;
      const age = this.tireSmokeData[o + 6] + dt;
      const life = this.tireSmokeData[o + 7];
      if (age < life) {
        const w = writeIdx * 10;
        const drag = Math.exp(-3.2 * dt);
        const vx = this.tireSmokeData[o + 3] * drag;
        const vy = this.tireSmokeData[o + 4] + 0.85 * dt;
        const vz = this.tireSmokeData[o + 5] * drag;
        this.tireSmokeData[w + 0] = this.tireSmokeData[o + 0] + vx * dt;
        this.tireSmokeData[w + 1] = this.tireSmokeData[o + 1] + vy * dt;
        this.tireSmokeData[w + 2] = this.tireSmokeData[o + 2] + vz * dt;
        this.tireSmokeData[w + 3] = vx;
        this.tireSmokeData[w + 4] = vy;
        this.tireSmokeData[w + 5] = vz;
        this.tireSmokeData[w + 6] = age;
        this.tireSmokeData[w + 7] = life;
        this.tireSmokeData[w + 8] = this.tireSmokeData[o + 8];
        this.tireSmokeData[w + 9] = this.tireSmokeData[o + 9];
        writeIdx++;
      }
    }
    this.tireSmokeCount = writeIdx;
    this.tireSmokeSpawnAcc += dt;
  }

  private pushRibbonSample(lampIdx: number, wx: number, wy: number, wz: number, alpha: number): void {
    const base = lampIdx * TAIL_RIBBON_CAP * 5;
    let count = this.ribbonCounts[lampIdx];
    if (count > 0) {
      const dx = wx - this.ribbonData[base + 0];
      const dy = wy - this.ribbonData[base + 1];
      const dz = wz - this.ribbonData[base + 2];
      const distSq = dx * dx + dy * dy + dz * dz;
      // Fine ~14cm spatial sampling so short curved shutter-streaks stay silky-smooth
      if (distSq > 225.0) {
        this.ribbonCounts[lampIdx] = 0;
        count = 0;
      } else if (distSq < 0.020) {
        return;
      }
    }

    const nextCount = Math.min(TAIL_RIBBON_CAP, count + 1);
    for (let i = nextCount - 1; i >= 1; i--) {
      const dst = base + i * 5;
      const src = base + (i - 1) * 5;
      this.ribbonData[dst + 0] = this.ribbonData[src + 0];
      this.ribbonData[dst + 1] = this.ribbonData[src + 1];
      this.ribbonData[dst + 2] = this.ribbonData[src + 2];
      this.ribbonData[dst + 3] = this.ribbonData[src + 3];
      this.ribbonData[dst + 4] = this.ribbonData[src + 4];
    }
    this.ribbonData[base + 0] = wx;
    this.ribbonData[base + 1] = wy;
    this.ribbonData[base + 2] = wz;
    this.ribbonData[base + 3] = 0.001;
    this.ribbonData[base + 4] = alpha;
    this.ribbonCounts[lampIdx] = nextCount;
  }

  private pushSkidSample(
    wheelIdx: number,
    lx: number, ly: number, lz: number,
    rx: number, ry: number, rz: number,
    alpha: number,
    linked: boolean
  ): void {
    const base = wheelIdx * SKID_NODE_CAP * 9;
    let count = this.skidCounts[wheelIdx];
    const cx = (lx + rx) * 0.5;
    const cy = (ly + ry) * 0.5;
    const cz = (lz + rz) * 0.5;
    if (count > 0) {
      const prevCx = (this.skidData[base + 0] + this.skidData[base + 3]) * 0.5;
      const prevCy = (this.skidData[base + 1] + this.skidData[base + 4]) * 0.5;
      const prevCz = (this.skidData[base + 2] + this.skidData[base + 5]) * 0.5;
      const distSq = (cx - prevCx) * (cx - prevCx) + (cy - prevCy) * (cy - prevCy) + (cz - prevCz) * (cz - prevCz);
      if (distSq > 225.0) {
        this.skidCounts[wheelIdx] = 0;
        count = 0;
      } else if (distSq < 0.22) {
        return;
      }
    }

    const nextCount = Math.min(SKID_NODE_CAP, count + 1);
    for (let i = nextCount - 1; i >= 1; i--) {
      const dst = base + i * 9;
      const src = base + (i - 1) * 9;
      for (let k = 0; k < 9; k++) {
        this.skidData[dst + k] = this.skidData[src + k];
      }
    }
    this.skidData[base + 0] = lx;
    this.skidData[base + 1] = ly;
    this.skidData[base + 2] = lz;
    this.skidData[base + 3] = rx;
    this.skidData[base + 4] = ry;
    this.skidData[base + 5] = rz;
    this.skidData[base + 6] = 0;
    this.skidData[base + 7] = alpha;
    this.skidData[base + 8] = linked ? 1 : 0;
    this.skidCounts[wheelIdx] = nextCount;
  }

  private spawnTireSmokePuff(wx: number, wy: number, wz: number, fwdX: number, fwdY: number, fwdZ: number, intensity: number): void {
    if (this.tireSmokeCount >= TIRE_SMOKE_CAP) return;
    const o = this.tireSmokeCount * 10;
    this.vfxSeedCounter = (this.vfxSeedCounter * 1664525 + 1013904223) >>> 0;
    const r1 = ((this.vfxSeedCounter & 0xffff) / 65535) - 0.5;
    const r2 = (((this.vfxSeedCounter >>> 16) & 0xffff) / 65535);
    const carry = this.speedMps * 0.22;
    this.tireSmokeData[o + 0] = wx + r1 * 0.16;
    this.tireSmokeData[o + 1] = wy + 0.18;
    this.tireSmokeData[o + 2] = wz;
    this.tireSmokeData[o + 3] = fwdX * carry + r1 * 1.5;
    this.tireSmokeData[o + 4] = fwdY * carry + 0.72 + r2 * 0.65;
    this.tireSmokeData[o + 5] = fwdZ * carry + (r2 - 0.5) * 1.3;
    this.tireSmokeData[o + 6] = 0;
    this.tireSmokeData[o + 7] = 0.38 + r2 * 0.20;
    this.tireSmokeData[o + 8] = (0.25 + r2 * 0.10) * (0.80 + 0.45 * intensity);
    this.tireSmokeData[o + 9] = r2;
    this.tireSmokeCount++;
  }

  /** Helper to obtain current cockpit/saddle world position & forward vector for crash rider ejection */
  getWorldTransformPoint(trackGen: TrackGenerator, localX: number, localY: number, localZ: number, outPos: ColorRGB, outFwd: ColorRGB): void {
    const f = this.scratchFrame;
    trackGen.sampleRoad(this.s, f);
    trackGen.composeEntityMatrix(
      this.scratchMat,
      f,
      this.lateralOffset,
      0.0,
      this.relYaw,
      this.bodyRoll,
      1, 1, 1,
      this.bodyPitch
    );
    const m = this.scratchMat;
    outPos[0] = m[0] * localX + m[4] * localY + m[8] * localZ + m[12];
    outPos[1] = m[1] * localX + m[5] * localY + m[9] * localZ + m[13];
    outPos[2] = m[2] * localX + m[6] * localY + m[10] * localZ + m[14];
    // Local -Z is vehicle forward in Quickdrive
    outFwd[0] = -m[8];
    outFwd[1] = -m[9];
    outFwd[2] = -m[10];
  }

  /** Stateless 3D chassis-only draw for Directional Shadow & Planar Reflection passes */
  renderChassisOnly(trackGen: TrackGenerator): void {
    const mesh = (this.crashed && this.isBike)
      ? (this.crashedBikeMeshes.get(this.spec.id) ?? this.carMeshes.get(this.spec.id))
      : this.carMeshes.get(this.spec.id);
    if (!mesh) return;
    const f = this.scratchFrame;
    trackGen.sampleRoad(this.s, f);
    trackGen.composeEntityMatrix(
      this.scratchMat,
      f,
      this.lateralOffset,
      0.0,
      this.relYaw,
      this.bodyRoll,
      1,
      1,
      1,
      this.bodyPitch
    );
    this.renderer.drawMesh(mesh, this.scratchMat, this.paintRgb);
  }

  renderExterior(trackGen: TrackGenerator, timeSec: number, drawChassis: boolean = true): void {
    const mesh = (this.crashed && this.isBike)
      ? (this.crashedBikeMeshes.get(this.spec.id) ?? this.carMeshes.get(this.spec.id))
      : this.carMeshes.get(this.spec.id);
    if (!mesh) return;

    const f = this.scratchFrame;
    trackGen.sampleRoad(this.s, f);

    if (drawChassis) {
      // 1. Contact shadow (sleek narrow footprint on motorcycles!)
      const shadowW = this.isBike ? this.spec.hitboxWidth * 0.58 : this.spec.hitboxWidth * 1.08;
      trackGen.composeEntityMatrix(
        this.scratchMat,
        f,
        this.lateralOffset,
        0.02,
        this.relYaw,
        0,
        shadowW,
        1.0,
        this.spec.hitboxLength * 1.02
      );
      this.renderer.drawMesh(this.renderer.shadowMesh, this.scratchMat);
    }

    // 2. Exact 3D vehicle world matrix (used for chassis + sub-millimeter lamp/wheel/exhaust VFX sockets!)
    trackGen.composeEntityMatrix(
      this.scratchMat,
      f,
      this.lateralOffset,
      0.0,
      this.relYaw,
      this.bodyRoll,
      1,
      1,
      1,
      this.bodyPitch
    );
    if (drawChassis) {
      this.renderer.drawMesh(mesh, this.scratchMat, this.paintRgb);
    }

    const m = this.scratchMat;
    const mSpec = this.spec.mesh;
    const w = mSpec.width;
    const L = mSpec.length;
    const wr = mSpec.wheelRadius;
    const fwdX = -m[8];
    const fwdY = -m[9];
    const fwdZ = -m[10];

    // =========================================================================
    // 3. REALISTIC BRAKING VFX:
    //    - Flat dark rubber tire skid marks on road surface
    //    - Thermal cherry-orange brake-disc rotor glow
    //    - Light rear-wheel tire-friction smoke puffs
    //    - Intensified crimson tail-lamp brake glow anchored on exact lamps
    // =========================================================================
    const emitSkids = !this.crashed && this.braking && this.brakeAmount > 0.14 && this.speedKmh > 42;
    if (emitSkids) {
      // Road-aligned flat matrix (0.058m clearance so 4m road chords never z-occlude tire skids)
      trackGen.composeEntityMatrix(this.flatRoadMat, f, this.lateralOffset, 0.058, this.relYaw, 0, 1, 1, 1, 0);
      const fm = this.flatRoadMat;
      const skidAlpha = clamp((this.speedKmh - 38) / 90, 0.38, 1.0) * clamp(this.brakeAmount, 0.40, 1.0) * 0.86;
      const rearZ = this.isBike ? L * 0.34 : L * 0.30;

      if (this.isBike) {
        const hw = 0.115;
        const lx = fm[0] * (-hw) + fm[8] * rearZ + fm[12];
        const ly = fm[1] * (-hw) + fm[9] * rearZ + fm[13];
        const lz = fm[2] * (-hw) + fm[10] * rearZ + fm[14];
        const rx = fm[0] * hw + fm[8] * rearZ + fm[12];
        const ry = fm[1] * hw + fm[9] * rearZ + fm[13];
        const rz = fm[2] * hw + fm[10] * rearZ + fm[14];
        this.pushSkidSample(0, lx, ly, lz, rx, ry, rz, skidAlpha, this.skidWasActive);
      } else {
        const wheelOffsets = [-w * 0.45, w * 0.45];
        const hw = 0.145;
        for (let wi = 0; wi < 2; wi++) {
          const cxLocal = wheelOffsets[wi];
          const lx = fm[0] * (cxLocal - hw) + fm[8] * rearZ + fm[12];
          const ly = fm[1] * (cxLocal - hw) + fm[9] * rearZ + fm[13];
          const lz = fm[2] * (cxLocal - hw) + fm[10] * rearZ + fm[14];
          const rx = fm[0] * (cxLocal + hw) + fm[8] * rearZ + fm[12];
          const ry = fm[1] * (cxLocal + hw) + fm[9] * rearZ + fm[13];
          const rz = fm[2] * (cxLocal + hw) + fm[10] * rearZ + fm[14];
          this.pushSkidSample(wi, lx, ly, lz, rx, ry, rz, skidAlpha, this.skidWasActive);
        }
      }

      // Light rear-wheel tire-friction smoke puffs trailing right behind the rear tires
      if (this.speedKmh > 55 && this.brakeAmount > 0.24 && this.tireSmokeSpawnAcc >= 0.028) {
        this.tireSmokeSpawnAcc = 0;
        const smokeIntensity = clamp((this.speedKmh - 50) / 140, 0.30, 1.0) * this.brakeAmount;
        const smokeZ = this.isBike ? L * 0.46 : L * 0.48;
        if (this.isBike) {
          const sx = m[8] * smokeZ + m[12];
          const sy = m[9] * smokeZ + m[13];
          const sz = m[10] * smokeZ + m[14];
          this.spawnTireSmokePuff(sx, sy, sz, fwdX, fwdY, fwdZ, smokeIntensity);
        } else {
          for (const side of [-1, 1]) {
            const wxLocal = side * w * 0.44;
            const sx = m[0] * wxLocal + m[8] * smokeZ + m[12];
            const sy = m[1] * wxLocal + m[9] * smokeZ + m[13];
            const sz = m[2] * wxLocal + m[10] * smokeZ + m[14];
            this.spawnTireSmokePuff(sx, sy, sz, fwdX, fwdY, fwdZ, smokeIntensity);
          }
        }
      }
      this.skidWasActive = true;
    } else {
      this.skidWasActive = false;
    }

    // Render persistent asphalt tire skid marks
    let totalSkidSegs = 0;
    const maxSkidAge = 3.2;
    const wheelCount = this.isBike ? 1 : 2;
    for (let wi = 0; wi < wheelCount; wi++) {
      const count = this.skidCounts[wi];
      const base = wi * SKID_NODE_CAP * 9;
      for (let i = 0; i < count - 1; i++) {
        const o0 = base + i * 9;
        if (this.skidData[o0 + 8] < 0.5) continue;
        const o1 = base + (i + 1) * 9;
        const fade0 = Math.pow(clamp(1.0 - this.skidData[o0 + 6] / maxSkidAge, 0, 1), 1.25);
        const fade1 = Math.pow(clamp(1.0 - this.skidData[o1 + 6] / maxSkidAge, 0, 1), 1.25);
        const a0 = this.skidData[o0 + 7] * fade0;
        const a1 = this.skidData[o1 + 7] * fade1;
        if (a0 < 0.005 && a1 < 0.005) continue;
        this.renderer.pushQuadVfx(
          false,
          this.skidData[o0 + 0], this.skidData[o0 + 1], this.skidData[o0 + 2], 0, i * 0.35,
          this.skidData[o0 + 3], this.skidData[o0 + 4], this.skidData[o0 + 5], 1, i * 0.35,
          this.skidData[o1 + 3], this.skidData[o1 + 4], this.skidData[o1 + 5], 1, (i + 1) * 0.35,
          this.skidData[o1 + 0], this.skidData[o1 + 1], this.skidData[o1 + 2], 0, (i + 1) * 0.35,
          0.008, 0.008, 0.010, a0,
          0.008, 0.008, 0.010, a1,
          0
        );
        totalSkidSegs++;
      }
    }
    this.activeSkidSegments = totalSkidSegs;

    // Render light tire-friction smoke puffs
    for (let i = 0; i < this.tireSmokeCount; i++) {
      const o = i * 10;
      const t = clamp(this.tireSmokeData[o + 6] / Math.max(0.01, this.tireSmokeData[o + 7]), 0, 1);
      const size = this.tireSmokeData[o + 8] * (0.85 + t * 2.15);
      const alpha = (1.0 - t) * (1.0 - t) * 0.36;
      const rot = this.tireSmokeData[o + 9] * 6.28 + t * 1.8;
      this.renderer.pushBillboardVfx(
        false,
        this.tireSmokeData[o + 0], this.tireSmokeData[o + 1], this.tireSmokeData[o + 2],
        size, size * 0.88, rot,
        0.78, 0.80, 0.85, alpha,
        1
      );
    }

    // Render subtle cherry-orange heated brake-disc glow at wheel hubs when brakes heat up!
    if (drawChassis && this.brakeDiscHeat > 0.05) {
      const heat = this.brakeDiscHeat;
      const fz = this.isBike ? -L * 0.34 : -L * 0.31;
      const rz = this.isBike ?  L * 0.34 :  L * 0.30;
      if (this.isBike) {
        for (const side of [-1, 1]) {
          const rxLocal = side * 0.095;
          const fx = m[0] * rxLocal + m[4] * wr + m[8] * fz + m[12];
          const fy = m[1] * rxLocal + m[5] * wr + m[9] * fz + m[13];
          const fzW = m[2] * rxLocal + m[6] * wr + m[10] * fz + m[14];
          this.renderer.pushBillboardVfx(true, fx, fy, fzW, 0.16, 0.16, 0, 1.0, 0.30 + heat * 0.22, 0.04, heat * 0.78, 3);
        }
        const bx = m[0] * 0.12 + m[4] * wr + m[8] * rz + m[12];
        const by = m[1] * 0.12 + m[5] * wr + m[9] * rz + m[13];
        const bzW = m[2] * 0.12 + m[6] * wr + m[10] * rz + m[14];
        this.renderer.pushBillboardVfx(true, bx, by, bzW, 0.14, 0.14, 0, 1.0, 0.26 + heat * 0.20, 0.03, heat * 0.62, 3);
      } else {
        for (const side of [-1, 1]) {
          const wxLocal = side * w * 0.505;
          const fx = m[0] * wxLocal + m[4] * wr + m[8] * fz + m[12];
          const fy = m[1] * wxLocal + m[5] * wr + m[9] * fz + m[13];
          const fzW = m[2] * wxLocal + m[6] * wr + m[10] * fz + m[14];
          this.renderer.pushBillboardVfx(true, fx, fy, fzW, 0.20, 0.20, 0, 1.0, 0.32 + heat * 0.22, 0.04, heat * 0.80, 3);

          const rxW = m[0] * wxLocal + m[4] * wr + m[8] * rz + m[12];
          const ryW = m[1] * wxLocal + m[5] * wr + m[9] * rz + m[13];
          const rzW = m[2] * wxLocal + m[6] * wr + m[10] * rz + m[14];
          this.renderer.pushBillboardVfx(true, rxW, ryW, rzW, 0.19, 0.19, 0, 1.0, 0.26 + heat * 0.20, 0.04, heat * 0.68, 3);
        }
      }
    }

    // =========================================================================
    // 4. REALISTIC OPTICAL SHUTTER-PERSISTENCE TAIL-LAMP LIGHT TRAILS
    //    + INTENSIFIED BRAKE TAIL-LAMP GLOW
    // =========================================================================
    const lampSockets = getTailLampSockets(mSpec);
    const ribbonSpeedFactor = !this.crashed
      ? clamp((this.speedKmh - 145) / 140 + (this.boosting ? 0.26 : 0), 0, 1)
      : 0;
    const maxRibbonAge = clamp(
      0.055 + ribbonSpeedFactor * 0.072 + (this.boosting ? 0.020 : 0) + (this.braking ? 0.015 : 0),
      0.055,
      0.148
    );
    let totalRibbonSegs = 0;

    for (let li = 0; li < lampSockets.length; li++) {
      const sock = lampSockets[li];
      const lx = m[0] * sock.x + m[4] * sock.y + m[8] * sock.z + m[12];
      const ly = m[1] * sock.x + m[5] * sock.y + m[9] * sock.z + m[13];
      const lz = m[2] * sock.x + m[6] * sock.y + m[10] * sock.z + m[14];
      this.lastRibbonWorldPos[li * 3 + 0] = lx;
      this.lastRibbonWorldPos[li * 3 + 1] = ly;
      this.lastRibbonWorldPos[li * 3 + 2] = lz;

      // Intensified ruby-red tail-lamp brake glow anchored directly on each tail-lamp lens
      if (this.braking && !this.crashed) {
        const bGlow = 0.55 + 0.45 * this.brakeAmount;
        this.renderer.pushBillboardVfx(
          true, lx, ly, lz,
          sock.halfW * 4.2, sock.halfW * 2.8, 0,
          0.96, 0.03, 0.05, 0.65 * bGlow,
          3
        );
        this.renderer.pushBillboardVfx(
          true, lx, ly, lz,
          sock.halfW * 1.9, sock.halfW * 1.3, 0,
          1.0, 0.24, 0.14, 0.85 * bGlow,
          3
        );
      }

      if (ribbonSpeedFactor > 0.02) {
        // Crisp photographic LED shutter persistence (~0.76 at high speed, ~0.96 under brake/nitro)
        const headAlpha = clamp(
          ribbonSpeedFactor * 0.78 + (this.braking ? 0.24 * this.brakeAmount : 0) + (this.boosting ? 0.18 : 0),
          0,
          0.98
        );
        this.pushRibbonSample(li, lx, ly, lz, headAlpha);
        if (drawChassis) {
          this.renderer.pushBillboardVfx(
            true, lx, ly, lz,
            sock.halfW * 2.3, sock.halfW * 1.6, 0,
            0.98, 0.04, 0.06, headAlpha * 0.68,
            3
          );
        }
      }

      // Render smooth camera-aligned 3D optical light streak from live lens -> short shutter trail!
      const count = this.ribbonCounts[li];
      if (count >= 1 && ribbonSpeedFactor > 0.01) {
        const base = li * TAIL_RIBBON_CAP * 5;
        const camX = this.renderer.camPos[0];
        const camY = this.renderer.camPos[1];
        const camZ = this.renderer.camPos[2];
        const baseHalfW = sock.halfW * (1.12 + 0.34 * ribbonSpeedFactor + (this.braking ? 0.22 : 0));

        let prevX = lx;
        let prevY = ly;
        let prevZ = lz;
        let prevAgeFrac = 0.0;
        let prevAlpha = clamp(
          ribbonSpeedFactor * 0.80 + (this.braking ? 0.24 * this.brakeAmount : 0) + (this.boosting ? 0.18 : 0),
          0,
          0.98
        );
        let prevSx = m[4] * baseHalfW;
        let prevSy = m[5] * baseHalfW;
        let prevSz = m[6] * baseHalfW;
        let hasPrevSide = false;

        for (let i = 0; i < count; i++) {
          const o = base + i * 5;
          const nx = this.ribbonData[o + 0];
          const ny = this.ribbonData[o + 1];
          const nz = this.ribbonData[o + 2];
          const age = this.ribbonData[o + 3];
          const nodeAlpha = this.ribbonData[o + 4];

          const tx = nx - prevX;
          const ty = ny - prevY;
          const tz = nz - prevZ;
          const segLenSq = tx * tx + ty * ty + tz * tz;
          if (segLenSq < 0.0002) continue;

          const ageFrac = clamp(age / maxRibbonAge, 0, 1);
          const taper = 1.0 - ageFrac * 0.68;
          const curHalfW = baseHalfW * taper;

          const vx = camX - nx;
          const vy = camY - ny;
          const vz = camZ - nz;
          let sx = ty * vz - tz * vy;
          let sy = tz * vx - tx * vz;
          let sz = tx * vy - ty * vx;
          const sLen = Math.hypot(sx, sy, sz);
          if (sLen > 1e-5) {
            const inv = curHalfW / sLen;
            sx *= inv; sy *= inv; sz *= inv;
          } else {
            sx = m[4] * curHalfW; sy = m[5] * curHalfW; sz = m[6] * curHalfW;
          }
          if (!hasPrevSide) {
            const headScale = baseHalfW / Math.max(0.001, curHalfW);
            prevSx = sx * headScale;
            prevSy = sy * headScale;
            prevSz = sz * headScale;
            hasPrevSide = true;
          } else if (sx * prevSx + sy * prevSy + sz * prevSz < 0) {
            sx = -sx; sy = -sy; sz = -sz;
          }

          const curAlpha = nodeAlpha * (1.0 - ageFrac);
          if (prevAlpha > 0.003 || curAlpha > 0.003) {
            this.renderer.pushQuadVfx(
              true,
              prevX - prevSx, prevY - prevSy, prevZ - prevSz, 0, prevAgeFrac,
              prevX + prevSx, prevY + prevSy, prevZ + prevSz, 1, prevAgeFrac,
              nx + sx, ny + sy, nz + sz, 1, ageFrac,
              nx - sx, ny - sy, nz - sz, 0, ageFrac,
              0.96, 0.024, 0.036, prevAlpha,
              0.84, 0.012, 0.022, curAlpha,
              2
            );
            totalRibbonSegs++;
          }

          prevX = nx; prevY = ny; prevZ = nz;
          prevAgeFrac = ageFrac;
          prevAlpha = curAlpha;
          prevSx = sx; prevSy = sy; prevSz = sz;
        }
      }
    }
    this.activeTailRibbonSegments = totalRibbonSegs;

    // =========================================================================
    // 5. REALISTIC NITRO EXHAUST BACKFIRE FLAMES, SPEED-STRETCHED EXHAUST TRAILS
    //    & AERODYNAMIC AIR-WAKE STREAKS
    // =========================================================================
    if (this.boosting && !this.crashed) {
      const exhausts = getExhaustSockets(mSpec);
      const camX = this.renderer.camPos[0];
      const camY = this.renderer.camPos[1];
      const camZ = this.renderer.camPos[2];

      for (let ei = 0; ei < exhausts.length; ei++) {
        const ex = exhausts[ei];
        const px = m[0] * ex.x + m[4] * ex.y + m[8] * ex.z + m[12];
        const py = m[1] * ex.x + m[5] * ex.y + m[9] * ex.z + m[13];
        const pz = m[2] * ex.x + m[6] * ex.y + m[10] * ex.z + m[14];

        // World-space exhaust exit direction (rearward +Z or angled side-exit on M3 GTR)
        let dx = m[0] * ex.dirX + m[8] * ex.dirZ;
        let dy = m[1] * ex.dirX + m[9] * ex.dirZ;
        let dz = m[2] * ex.dirX + m[10] * ex.dirZ;
        const dLen = Math.hypot(dx, dy, dz) || 1;
        dx /= dLen; dy /= dLen; dz /= dLen;

        // High-frequency turbulent combustion pulse
        const pulseA = 0.80 + 0.20 * Math.sin(timeSec * 71.0 + ei * 2.7) * Math.cos(timeSec * 47.0);
        const pulseB = 0.76 + 0.24 * Math.sin(timeSec * 53.0 + ei * 1.9);

        // Camera-perpendicular ribbon vector for exhaust flame tongues
        const vx = camX - px;
        const vy = camY - py;
        const vz = camZ - pz;
        let sx = dy * vz - dz * vy;
        let sy = dz * vx - dx * vz;
        let sz = dx * vy - dy * vx;
        const sLen = Math.hypot(sx, sy, sz) || 1;
        sx /= sLen; sy /= sLen; sz /= sLen;

        // Layer 1: Outer Orange-Gold Afterburn Flame Envelope (blue-to-orange transition!)
        const outerLen = (this.isBike ? 0.72 : 1.02) * pulseB;
        const outerW = this.isBike ? 0.11 : 0.155;
        const ox = px + dx * outerLen;
        const oy = py + dy * outerLen;
        const oz = pz + dz * outerLen;
        this.renderer.pushQuadVfx(
          true,
          px - sx * outerW * 0.85, py - sy * outerW * 0.85, pz - sz * outerW * 0.85, 0, 0.12,
          px + sx * outerW * 0.85, py + sy * outerW * 0.85, pz + sz * outerW * 0.85, 1, 0.12,
          ox + sx * outerW * 0.35, oy + sy * outerW * 0.35, oz + sz * outerW * 0.35, 1, 0.98,
          ox - sx * outerW * 0.35, oy - sy * outerW * 0.35, oz - sz * outerW * 0.35, 0, 0.98,
          0.28, 0.72, 1.0, 0.96,
          1.0, 0.42, 0.05, 0.88,
          3
        );

        // Layer 2: Intense Hot Cobalt-Blue Shock-Diamond Inner Core
        const coreLen = (this.isBike ? 0.44 : 0.60) * pulseA;
        const coreW = this.isBike ? 0.065 : 0.092;
        const cx = px + dx * coreLen;
        const cy = py + dy * coreLen;
        const cz = pz + dz * coreLen;
        this.renderer.pushQuadVfx(
          true,
          px - sx * coreW, py - sy * coreW, pz - sz * coreW, 0, 0.08,
          px + sx * coreW, py + sy * coreW, pz + sz * coreW, 1, 0.08,
          cx + sx * coreW * 0.28, cy + sy * coreW * 0.28, cz + sz * coreW * 0.28, 1, 0.95,
          cx - sx * coreW * 0.28, cy - sy * coreW * 0.28, cz - sz * coreW * 0.28, 0, 0.95,
          0.55, 0.90, 1.0, 1.0,
          0.16, 0.58, 1.0, 0.92,
          3
        );

        // Volumetric 3-stage stepped billboards along exhaust jet (hot blue tip -> amber mid -> fiery orange tail)
        // so Chase Cam directly behind the car sees unmistakable blue-to-orange backfire tongues!
        if (drawChassis) {
          this.renderer.pushBillboardVfx(
            true, px + dx * 0.08, py + dy * 0.08, pz + dz * 0.08,
            outerW * 1.45, outerW * 1.35, timeSec * 23.0 + ei,
            0.18, 0.72, 1.0, 0.95 * pulseA,
            3
          );
          this.renderer.pushBillboardVfx(
            true, px + dx * (outerLen * 0.38), py + dy * (outerLen * 0.38), pz + dz * (outerLen * 0.38),
            outerW * 1.75, outerW * 1.60, -timeSec * 19.0 + ei,
            1.0, 0.56, 0.14, 0.86 * pulseB,
            3
          );
          this.renderer.pushBillboardVfx(
            true, px + dx * (outerLen * 0.74), py + dy * (outerLen * 0.74), pz + dz * (outerLen * 0.74),
            outerW * 1.30, outerW * 1.25, timeSec * 15.0,
            1.0, 0.32, 0.04, 0.72 * pulseA,
            3
          );
        }

        // Layer 3: Speed-Stretched Superheated Exhaust Slipstream Trail
        const stretchLen = clamp(this.speedMps * 0.075, 2.2, 6.2);
        const tx = px + dx * stretchLen - fwdX * 0.4;
        const ty = py + dy * stretchLen - fwdY * 0.4 + 0.06;
        const tz = pz + dz * stretchLen - fwdZ * 0.4;
        const trailW = outerW * 0.85;
        this.renderer.pushQuadVfx(
          true,
          ox - sx * trailW * 0.55, oy - sy * trailW * 0.55, oz - sz * trailW * 0.55, 0, 0.0,
          ox + sx * trailW * 0.55, oy + sy * trailW * 0.55, oz + sz * trailW * 0.55, 1, 0.0,
          tx + sx * trailW * 1.35, ty + sy * trailW * 1.35, tz + sz * trailW * 1.35, 1, 1.0,
          tx - sx * trailW * 1.35, ty - sy * trailW * 1.35, tz - sz * trailW * 1.35, 0, 1.0,
          1.0, 0.48, 0.14, 0.34 * pulseB,
          0.95, 0.34, 0.08, 0.0,
          2
        );
      }

      // Layer 4: Subtle Aerodynamic Air-Wake / Wingtip Vortex Streak Filaments
      const wakeLen = clamp(this.speedMps * 0.085, 2.6, 6.8);
      if (this.isBike) {
        for (const side of [-1, 1]) {
          const lx = side * 0.24;
          const ly = wr + 0.52;
          const lz = 0.22;
          const wx0 = m[0] * lx + m[4] * ly + m[8] * lz + m[12];
          const wy0 = m[1] * lx + m[5] * ly + m[9] * lz + m[13];
          const wz0 = m[2] * lx + m[6] * ly + m[10] * lz + m[14];
          this.renderer.pushLine3D(
            wx0, wy0, wz0,
            wx0 - fwdX * wakeLen, wy0 - fwdY * wakeLen + 0.08, wz0 - fwdZ * wakeLen,
            0.78, 0.90, 1.0, 0.22, 0.0
          );
        }
      } else {
        const wingY = wr * 0.46 + 0.78;
        const wingZ = L * 0.44;
        for (const side of [-1, 1]) {
          const lx = side * w * 0.44;
          const wx0 = m[0] * lx + m[4] * wingY + m[8] * wingZ + m[12];
          const wy0 = m[1] * lx + m[5] * wingY + m[9] * wingZ + m[13];
          const wz0 = m[2] * lx + m[6] * wingY + m[10] * wingZ + m[14];
          this.renderer.pushLine3D(
            wx0, wy0, wz0,
            wx0 - fwdX * wakeLen, wy0 - fwdY * wakeLen + 0.06, wz0 - fwdZ * wakeLen,
            0.78, 0.90, 1.0, 0.24, 0.0
          );
        }
      }
    }
  }
}
