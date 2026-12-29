/**
 * Local Deterministic AI Rival Simulator (up to 11 Rival Bots for 12-Player Grid).
 * Races the exact same seeded track & traffic as the player, scanning lanes ahead,
 * weaving around trucks & oncoming cars, occasionally crashing in tight bottlenecks,
 * and supporting full Ride-Along Passenger Seat telemetry & interactions!
 */

import { type ColorRGB, clamp, damp, hexToRgb } from '../engine/Math3D.js';
import { SeededRandom } from '../engine/SeededRandom.js';
import { CAR_CATALOG, CAR_PAINT_SWATCHES, getCarById } from '../entities/CarCatalog.js';
import { type TrafficVehicle } from '../entities/TrafficVehicle.js';
import { type TrackDefinition } from '../world/TrackCatalog.js';
import { type TrackGenerator } from '../world/TrackGenerator.js';

export type PassengerActionType = 'horn' | 'lights' | 'wipers';

export interface RivalDriverState {
  id: string;
  name: string;
  isBot: boolean;
  carId: string;
  colorHex: string;
  colorRgb: ColorRGB;

  // Live road telemetry
  s: number;
  lateralOffset: number;
  relYaw: number;
  bodyRoll: number;
  speedKmh: number;
  steerInput: number;
  boosting: boolean;
  headlightsOn: boolean;
  headlightFlashTimer: number;
  hornTimer: number;
  wiperTimer: number;
  wiperPhase: number;
  washerTimer: number;

  crashed: boolean;
  finished: boolean;
  finishTimeSec: number;

  // Bot internal AI fields
  skill: number;          // 0.55 .. 0.98
  targetLat: number;
  lateralVel: number;
  decisionTimer: number;
  cheerCooldown: number;
}

const BOT_CALLSIGNS: readonly string[] = [
  'Kriebl_Ghost',
  'ApexValkyrie',
  'TokyoSlipstream',
  'AutobahnZero',
  'NeonMantis',
  'RedlineV10',
  'ShibuyaHawk',
  'VeloceStrada',
  'HyperThread',
  'NightBorealis',
  'TurbineX',
];

export class LocalRivalSimulator {
  bots: RivalDriverState[] = [];

  spawnBots(count: number, track: TrackDefinition, trackGen: TrackGenerator, defaultHeadlights: boolean): void {
    this.bots = [];
    const clampedCount = clamp(count | 0, 0, 11);
    if (clampedCount === 0) return;

    const rng = new SeededRandom((track.seed ^ 0x99117733) >>> 0);
    const oncomingSplit = track.twoWay ? Math.floor(track.laneCount / 2) : 0;

    for (let i = 0; i < clampedCount; i++) {
      const carIdx = clamp(Math.floor((i / Math.max(1, clampedCount - 1)) * (CAR_CATALOG.length - 1)) + rng.int(-1, 1), 0, CAR_CATALOG.length - 1);
      const spec = CAR_CATALOG[carIdx];
      const colorHex = CAR_PAINT_SWATCHES[(i * 3 + 1) % CAR_PAINT_SWATCHES.length];
      const startLane = oncomingSplit + (i % Math.max(1, track.laneCount - oncomingSplit));
      const startLat = trackGen.getLaneOffset(startLane) + rng.range(-0.4, 0.4);

      this.bots.push({
        id: `bot_${i + 1}`,
        name: BOT_CALLSIGNS[i % BOT_CALLSIGNS.length],
        isBot: true,
        carId: spec.id,
        colorHex,
        colorRgb: hexToRgb(colorHex),
        s: -rng.range(0, 10),
        lateralOffset: startLat,
        relYaw: 0,
        bodyRoll: 0,
        speedKmh: 38,
        steerInput: 0,
        boosting: false,
        headlightsOn: defaultHeadlights,
        headlightFlashTimer: 0,
        hornTimer: 0,
        wiperTimer: 0,
        wiperPhase: 0,
        washerTimer: 0,
        crashed: false,
        finished: false,
        finishTimeSec: 0,
        skill: 0.62 + (i / Math.max(1, clampedCount - 1)) * 0.35,
        targetLat: startLat,
        lateralVel: 0,
        decisionTimer: rng.range(0, 0.12),
        cheerCooldown: rng.range(4.0, 11.0),
      });
    }
  }

  update(
    dt: number,
    runTimeSec: number,
    track: TrackDefinition,
    trackGen: TrackGenerator,
    traffic: readonly TrafficVehicle[],
    playerAlive: boolean,
    onBotCrashed?: (bot: RivalDriverState) => void,
    onBotPassengerCheer?: (fromBotName: string, action: PassengerActionType) => void
  ): void {
    const lanes = track.laneCount;
    const oncomingSplit = track.twoWay ? Math.floor(lanes / 2) : 0;
    const barrierHW = trackGen.barrierHalfWidth;

    for (let b = 0; b < this.bots.length; b++) {
      const bot = this.bots[b];

      // Tick interactive timers
      bot.headlightFlashTimer = Math.max(0, bot.headlightFlashTimer - dt);
      bot.hornTimer = Math.max(0, bot.hornTimer - dt);
      bot.washerTimer = Math.max(0, bot.washerTimer - dt);
      if (bot.wiperTimer > 0) {
        bot.wiperTimer = Math.max(0, bot.wiperTimer - dt);
        bot.wiperPhase += dt * 1.85;
      } else {
        bot.wiperPhase = 0;
      }

      if (bot.crashed) {
        bot.speedKmh = damp(bot.speedKmh, 0, 4.5, dt);
        bot.s += (bot.speedKmh / 3.6) * dt;
        bot.boosting = false;
        // Eliminated bots riding along with a surviving human player occasionally send playful cheers!
        if (playerAlive && onBotPassengerCheer) {
          bot.cheerCooldown -= dt;
          if (bot.cheerCooldown <= 0) {
            bot.cheerCooldown = 9.5 + (b * 3.7);
            const actions: PassengerActionType[] = ['horn', 'lights', 'wipers'];
            onBotPassengerCheer(bot.name, actions[(b + Math.floor(runTimeSec)) % 3]);
          }
        }
        continue;
      }

      if (bot.finished) {
        bot.speedKmh = damp(bot.speedKmh, 140, 1.5, dt);
        bot.s += (bot.speedKmh / 3.6) * dt;
        bot.boosting = false;
        continue;
      }

      const spec = getCarById(bot.carId);

      // Scan ahead for safest lane / gap every ~60-110ms depending on skill
      bot.decisionTimer -= dt;
      if (bot.decisionTimer <= 0) {
        bot.decisionTimer = 0.055 + (1 - bot.skill) * 0.085;
        const lookAheadDist = 75 + bot.skill * 65;

        // Evaluate candidate lateral slots (lane centers + lane-splitting gaps for high-skill bots!)
        let bestLat = bot.targetLat;
        let bestScore = -1e9;

        for (let l = 0; l < lanes; l++) {
          const candLat = trackGen.getLaneOffset(l);
          const isOncomingLane = l < oncomingSplit;
          let minClearanceS = lookAheadDist;

          for (let vIdx = 0; vIdx < traffic.length; vIdx++) {
            const tv = traffic[vIdx];
            const ds = tv.s - bot.s;
            if (ds < -4 || ds > lookAheadDist) continue;
            const latOverlap = Math.abs(tv.lateralOffset - candLat) < (spec.hitboxWidth * 0.5 + tv.width * 0.5 + 0.32);
            if (latOverlap) {
              // Account for closing velocity
              const closingBonus = tv.oncoming ? ds * 0.55 : ds;
              if (closingBonus < minClearanceS) {
                minClearanceS = closingBonus;
              }
            }
          }

          // Prefer staying near current lane unless blocked; slight penalty for oncoming lanes
          const moveCost = Math.abs(candLat - bot.lateralOffset) * 1.4;
          const oncomingPenalty = isOncomingLane ? 22.0 : 0.0;
          const score = minClearanceS * 2.2 - moveCost - oncomingPenalty;
          if (score > bestScore) {
            bestScore = score;
            bestLat = candLat;
          }
        }

        bot.targetLat = clamp(bestLat, -(barrierHW - 1.1), barrierHW - 1.1);
      }

      // Steer smoothly toward targetLat
      const latErr = bot.targetLat - bot.lateralOffset;
      const desiredSteer = clamp(latErr * 0.52, -1, 1);
      bot.steerInput = damp(bot.steerInput, desiredSteer, 14.0, dt);
      const targetLatVel = bot.steerInput * spec.lateralSpeedMps * (0.82 + bot.skill * 0.22);
      bot.lateralVel = damp(bot.lateralVel, targetLatVel, spec.steerResponse, dt);
      bot.lateralOffset = clamp(bot.lateralOffset + bot.lateralVel * dt, -(barrierHW - 0.85), barrierHW - 0.85);

      // Speed control (brake slightly when boxed in, boost on open highway!)
      let dangerDist = 999;
      for (let vIdx = 0; vIdx < traffic.length; vIdx++) {
        const tv = traffic[vIdx];
        const ds = tv.s - bot.s;
        if (ds > -2.5 && ds < 48) {
          if (Math.abs(tv.lateralOffset - bot.lateralOffset) < (spec.hitboxWidth + tv.width) * 0.47) {
            dangerDist = Math.min(dangerDist, ds);
          }
        }
      }

      const cruiseTop = spec.topSpeedKmh * (0.86 + bot.skill * 0.13);
      bot.boosting = dangerDist > 85 && bot.speedKmh > cruiseTop * 0.78 && Math.sin(runTimeSec * 0.8 + b) > 0.55;
      const targetKmh = dangerDist < 26
        ? Math.max(85, cruiseTop * 0.62)
        : cruiseTop + (bot.boosting ? spec.nitroBoostKmh * 0.75 : 0);

      if (targetKmh > bot.speedKmh) {
        bot.speedKmh = Math.min(targetKmh, bot.speedKmh + spec.accelMps2 * 3.1 * dt);
      } else {
        bot.speedKmh = damp(bot.speedKmh, targetKmh, 2.8, dt);
      }
      bot.s += (bot.speedKmh / 3.6) * dt;

      const slip = clamp(bot.lateralVel / Math.max(25, bot.speedKmh / 3.6), -0.20, 0.20);
      bot.relYaw = damp(bot.relYaw, slip * 1.15, 14.0, dt);
      bot.bodyRoll = damp(bot.bodyRoll, -bot.steerInput * 0.08, 12.0, dt);

      // Real Traffic Collision Check for active nearby vehicles!
      if (runTimeSec > 1.8) {
        const bHalfW = spec.hitboxWidth * 0.44;
        const bHalfL = spec.hitboxLength * 0.44;
        for (let vIdx = 0; vIdx < traffic.length; vIdx++) {
          const tv = traffic[vIdx];
          if (Math.abs(tv.s - bot.s) < bHalfL + tv.length * 0.46 &&
              Math.abs(tv.lateralOffset - bot.lateralOffset) < bHalfW + tv.width * 0.45) {
            bot.crashed = true;
            onBotCrashed?.(bot);
            break;
          }
        }
      }

      if (!bot.crashed && bot.s >= track.lengthMeters) {
        bot.finished = true;
        bot.finishTimeSec = runTimeSec;
      }
    }
  }

  applyPassengerAction(targetId: string, action: PassengerActionType): boolean {
    const bot = this.bots.find((b) => b.id === targetId);
    if (!bot) return false;
    if (action === 'horn') bot.hornTimer = 0.34;
    else if (action === 'lights') bot.headlightFlashTimer = 0.70;
    else if (action === 'wipers') {
      bot.washerTimer = 1.65;
      bot.wiperTimer = 2.6;
    }
    return true;
  }
}
