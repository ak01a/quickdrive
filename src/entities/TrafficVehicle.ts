/**
 * Pooled AI Traffic Vehicle Entity & Specification Catalog.
 */

import { type ColorRGB } from '../engine/Math3D.js';
import { type TrafficMeshKind } from '../engine/MeshBuilder.js';

export interface TrafficClassSpec {
  kind: TrafficMeshKind;
  width: number;
  height: number;
  length: number;
  slowLaneOnly: boolean;
}

export const TRAFFIC_CLASS_SPECS: Record<TrafficMeshKind, TrafficClassSpec> = {
  compact:    { kind: 'compact',    width: 1.78, height: 1.44, length: 3.95, slowLaneOnly: false },
  sedan:      { kind: 'sedan',      width: 1.88, height: 1.46, length: 4.65, slowLaneOnly: false },
  coupe:      { kind: 'coupe',      width: 1.94, height: 1.36, length: 4.50, slowLaneOnly: false },
  suv:        { kind: 'suv',        width: 2.06, height: 1.76, length: 4.88, slowLaneOnly: false },
  van:        { kind: 'van',        width: 2.10, height: 2.12, length: 5.35, slowLaneOnly: false },
  box_truck:  { kind: 'box_truck',  width: 2.44, height: 3.35, length: 7.60, slowLaneOnly: true },
  semi_truck: { kind: 'semi_truck', width: 2.54, height: 3.75, length: 12.60, slowLaneOnly: true },
  bus:        { kind: 'bus',        width: 2.52, height: 3.45, length: 11.20, slowLaneOnly: true },
};

export const TRAFFIC_PAINTS: readonly ColorRGB[] = [
  [0.88, 0.90, 0.93], // Pearl White
  [0.22, 0.24, 0.28], // Graphite Grey
  [0.58, 0.62, 0.67], // Metallic Silver
  [0.14, 0.34, 0.68], // Cobalt Blue
  [0.78, 0.16, 0.18], // Crimson Red
  [0.88, 0.68, 0.12], // Taxi / Amber Yellow
  [0.14, 0.48, 0.34], // Emerald Green
  [0.42, 0.24, 0.52], // Plum Metallic
  [0.84, 0.42, 0.16], // Copper Orange
  [0.16, 0.56, 0.72], // Teal Blue
];

/** Pooled active traffic instance updated every frame with zero heap allocations */
export class TrafficVehicle {
  active = false;
  id = 0;
  kind: TrafficMeshKind = 'sedan';
  width = 1.88;
  height = 1.46;
  length = 4.65;
  paint: ColorRGB = [0.8, 0.8, 0.85];
  oncoming = false;

  // Road-space coordinates at current timestamp
  s = 0;
  lateralOffset = 0;
  relYaw = 0;         // 0 = +s direction, Math.PI = -s oncoming, plus lane-change steer angle
  signedSpeedMps = 25;// + for same way, - for oncoming
  turnSignal: -1 | 0 | 1 = 0; // -1 = left blinker, +1 = right blinker, 0 = off
  signalBlinkOn = false;
}
