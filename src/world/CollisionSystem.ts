/**
 * Frame-Rate Independent Swept OBB Collision & High-Speed Near-Miss System.
 * Sub-steps player motion in <= 0.55m increments and performs exact 2D Separating
 * Axis Theorem (SAT) Oriented Bounding Box checks in road curvilinear space so
 * speeds of 380+ km/h never tunnel through traffic or barriers.
 */

import { clamp, lerp } from '../engine/Math3D.js';
import { type TrafficVehicle } from '../entities/TrafficVehicle.js';

export interface CollisionResult {
  crashed: boolean;
  reason: 'traffic' | 'barrier' | null;
  impactS: number;
  impactLat: number;
  hitVehicleId: number;
}

export interface NearMissEvent {
  vehicleId: number;
  pan: number;            // -1 (passed on left) .. +1 (passed on right)
  closingSpeedKmh: number;
  clearanceMeters: number;
}

const HITBOX_FAIRNESS_SCALE = 0.94; // Slight arcade trim so razor-thin mirror passes reward skill

/** Exact 2D OBB intersection using Separating Axis Theorem */
function obbOverlap2D(
  ax: number, az: number, ahw: number, ahl: number, aYaw: number,
  bx: number, bz: number, bhw: number, bhl: number, bYaw: number
): boolean {
  const dx = bx - ax;
  const dz = bz - az;

  // Quick bounding circle rejection
  const maxR = ahw + ahl + bhw + bhl;
  if (dx * dx + dz * dz > maxR * maxR) return false;

  const ca = Math.cos(aYaw), sa = Math.sin(aYaw);
  const cb = Math.cos(bYaw), sb = Math.sin(bYaw);

  // Local axes for A: RightA = (ca, -sa), ForwardA = (sa, ca) in (lat, s) plane
  const aRx = ca, aRz = -sa;
  const aFx = sa, aFz = ca;

  // Local axes for B
  const bRx = cb, bRz = -sb;
  const bFx = sb, bFz = cb;

  // Test 4 separating axes: aR, aF, bR, bF
  const axes: [number, number][] = [
    [aRx, aRz],
    [aFx, aFz],
    [bRx, bRz],
    [bFx, bFz],
  ];

  for (let i = 0; i < 4; i++) {
    const ux = axes[i][0];
    const uz = axes[i][1];
    const distProj = Math.abs(dx * ux + dz * uz);
    const rA = ahw * Math.abs(aRx * ux + aRz * uz) + ahl * Math.abs(aFx * ux + aFz * uz);
    const rB = bhw * Math.abs(bRx * ux + bRz * uz) + bhl * Math.abs(bFx * ux + bFz * uz);
    if (distProj > rA + rB) {
      return false;
    }
  }

  return true;
}

export class CollisionSystem {
  private awardedNearMissIds = new Set<number>();

  resetRun(): void {
    this.awardedNearMissIds.clear();
  }

  /**
   * Perform swept sub-stepped OBB collision check from previous pose to current pose,
   * plus high-speed Near-Miss detection.
   */
  checkPlayerStep(
    prevS: number,
    prevLat: number,
    prevYaw: number,
    currS: number,
    currLat: number,
    currYaw: number,
    carWidth: number,
    carLength: number,
    playerSpeedKmh: number,
    barrierHalfWidth: number,
    traffic: readonly TrafficVehicle[],
    prevDt: number,
    outNearMisses: NearMissEvent[]
  ): CollisionResult {
    outNearMisses.length = 0;

    const pHalfW = carWidth * 0.5 * HITBOX_FAIRNESS_SCALE;
    const pHalfL = carLength * 0.5 * HITBOX_FAIRNESS_SCALE;

    const moveDist = Math.hypot(currS - prevS, currLat - prevLat);
    const steps = Math.max(1, Math.min(16, Math.ceil(moveDist / 0.55)));

    for (let step = 1; step <= steps; step++) {
      const t = step / steps;
      const subS = lerp(prevS, currS, t);
      const subLat = lerp(prevLat, currLat, t);
      const subYaw = lerp(prevYaw, currYaw, t);
      const rewindSec = (1 - t) * prevDt;

      // 1. Road Barrier Collision Check
      const effHalfWidth = pHalfW * Math.abs(Math.cos(subYaw)) + pHalfL * Math.abs(Math.sin(subYaw));
      if (Math.abs(subLat) + effHalfWidth > barrierHalfWidth) {
        return {
          crashed: true,
          reason: 'barrier',
          impactS: subS,
          impactLat: Math.sign(subLat) * (barrierHalfWidth - 0.1),
          hitVehicleId: -1,
        };
      }

      // 2. Swept Traffic Vehicle OBB Check
      for (let i = 0; i < traffic.length; i++) {
        const v = traffic[i];
        // Interpolate traffic vehicle back to exact sub-step instant so high closing speeds (>450 km/h) never skip!
        const vSubS = v.s - v.signedSpeedMps * rewindSec;
        if (Math.abs(vSubS - subS) > pHalfL + v.length * 0.5 + 2.5) {
          continue;
        }

        const tHalfW = v.width * 0.5 * HITBOX_FAIRNESS_SCALE;
        const tHalfL = v.length * 0.5 * HITBOX_FAIRNESS_SCALE;

        if (obbOverlap2D(
          subLat, subS, pHalfW, pHalfL, subYaw,
          v.lateralOffset, vSubS, tHalfW, tHalfL, v.relYaw
        )) {
          return {
            crashed: true,
            reason: 'traffic',
            impactS: (subS + vSubS) * 0.5,
            impactLat: (subLat + v.lateralOffset) * 0.5,
            hitVehicleId: v.id,
          };
        }
      }
    }

    // 3. Near-Miss Detection (when safe and traveling at high speed >= 155 km/h)
    if (playerSpeedKmh >= 155) {
      for (let i = 0; i < traffic.length; i++) {
        const v = traffic[i];
        if (this.awardedNearMissIds.has(v.id)) continue;

        const longGap = Math.abs(currS - v.s) - (pHalfL + v.length * 0.5);
        if (longGap < 0.85) {
          const latGap = Math.abs(currLat - v.lateralOffset) - (pHalfW + v.width * 0.5);
          if (latGap >= 0 && latGap < 1.25) {
            this.awardedNearMissIds.add(v.id);
            const pan = clamp((v.lateralOffset - currLat) / 3.2, -1, 1);
            const closingSpeedKmh = Math.abs(playerSpeedKmh - v.signedSpeedMps * 3.6);
            outNearMisses.push({
              vehicleId: v.id,
              pan,
              closingSpeedKmh,
              clearanceMeters: Number(latGap.toFixed(2)),
            });
          }
        }
      }
    }

    return {
      crashed: false,
      reason: null,
      impactS: currS,
      impactLat: currLat,
      hitVehicleId: -1,
    };
  }
}
