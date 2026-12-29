/**
 * 9 Selectable JDM, Rotary, Euro & Exotic Cars (Viper removed, RX-7 Rotary added!).
 * - Starts at an approachable 150 km/h on the Starter AE86 with grounded, realistic
 *   gear-by-gear acceleration scaling smoothly across the roster.
 * - Supports 4-axis Career Performance Upgrades (Engine, Turbo/Gearbox, Handling, Nitro).
 */

import { type CarMeshSpec } from '../engine/MeshBuilder.js';

export type EngineSoundProfile =
  | 'i4_na'
  | 'i4_roadster'
  | 'i4_turbo'
  | 'rotary_13b'
  | 'i6_rb26'
  | 'i6_2jz'
  | 'v8_flat'
  | 'v10_na'
  | 'v12_hybrid'
  | 'bike_i4_screamer'
  | 'bike_v4_desmo'
  | 'bike_h2_supercharged';

export type VehicleCategory = 'car' | 'bike';

export interface CarUpgradeState {
  engine: number;    // 0 .. 5 (+Top Speed)
  turbo: number;     // 0 .. 5 (+Acceleration & Shift Speed)
  handling: number;  // 0 .. 5 (+Turn Rate)
  brakes: number;    // 0 .. 5 (+Braking Stopping Power & Rotor Cooling)
  nitro: number;     // 0 .. 5 (+Nitro Duration & Boost)
}

export const EMPTY_UPGRADES: CarUpgradeState = {
  engine: 0,
  turbo: 0,
  handling: 0,
  brakes: 0,
  nitro: 0,
};

export interface CarSpec {
  id: string;
  index: number;
  vehicleType: VehicleCategory;
  name: string;
  carClass:
    | 'JDM CLASSIC'
    | 'JDM STREET'
    | 'ROTARY ICON'
    | 'JDM LEGEND'
    | 'TRACK GT'
    | 'HYPERCAR'
    | 'SUPERSPORT BIKE'
    | 'SUPERBIKE'
    | 'HYPERBIKE';
  tagline: string;
  engineLabel: string;
  soundProfile: EngineSoundProfile;
  price: number;             // Career Dealership price ($0 = Free Starter Car!)
  upgradeBaseCost: number;   // Base cost per upgrade tier
  gears: number;             // 5, 6, or 7 speeds
  idleRpm: number;
  redlineRpm: number;
  topSpeedKmh: number;       // Starts at 150 km/h!
  nitroBoostKmh: number;
  nitroDurationSec: number;
  accelMps2: number;         // Realistic, progressive acceleration (5.8 .. 13.4 m/s^2)
  lateralSpeedMps: number;
  steerResponse: number;
  hitboxWidth: number;
  hitboxLength: number;
  speedRating: number;
  accelRating: number;
  handlingRating: number;
  defaultColor: string;
  mesh: CarMeshSpec;
}

export const CAR_PAINT_SWATCHES: readonly string[] = [
  '#f8f9fa', // Fujiwara Panda White
  '#ff2a55', // Efini Vintage Red
  '#3a86ff', // Bayside Blue
  '#ffbe0b', // Competition Yellow
  '#00e5ff', // Cyber Cyan
  '#ff9f1c', // Sunset Orange
  '#38b000', // Touge Emerald
  '#9b5de5', // Midnight Purple
  '#2b2d42', // Gunmetal Carbon
  '#fb5607', // Magma Blaze
];

export const CAR_CATALOG: readonly CarSpec[] = [
  {
    id: 'hachi-ae86',
    index: 0,
    vehicleType: 'car',
    name: 'Fujiwara AE86 Trueno',
    carClass: 'JDM CLASSIC',
    tagline: '80s two-tone panda fastback with pop-up headlights & featherweight touge balance',
    engineLabel: '1.6L 4A-GE DOHC Inline-4',
    soundProfile: 'i4_na',
    price: 0,
    upgradeBaseCost: 1200,
    gears: 5,
    idleRpm: 950,
    redlineRpm: 7800,
    topSpeedKmh: 150,
    nitroBoostKmh: 18,
    nitroDurationSec: 2.2,
    accelMps2: 6.2,
    lateralSpeedMps: 15.2,
    steerResponse: 15.5,
    hitboxWidth: 1.68,
    hitboxLength: 4.18,
    speedRating: 38,
    accelRating: 42,
    handlingRating: 86,
    defaultColor: '#f8f9fa',
    mesh: {
      archetype: 'ae86',
      width: 1.70,
      height: 1.34,
      length: 4.20,
      wheelRadius: 0.30,
    },
  },
  {
    id: 'miata-mx',
    index: 1,
    vehicleType: 'car',
    name: 'Kaze Roadster MX',
    carClass: 'JDM CLASSIC',
    tagline: 'Ultra-nimble open-top JDM roadster — narrowest chassis for threading rush-hour gaps',
    engineLabel: '1.8L BP-ZE Roadster Inline-4',
    soundProfile: 'i4_roadster',
    price: 16500,
    upgradeBaseCost: 1850,
    gears: 5,
    idleRpm: 950,
    redlineRpm: 7500,
    topSpeedKmh: 168,
    nitroBoostKmh: 20,
    nitroDurationSec: 2.4,
    accelMps2: 7.0,
    lateralSpeedMps: 16.8,
    steerResponse: 17.5,
    hitboxWidth: 1.64,
    hitboxLength: 3.94,
    speedRating: 45,
    accelRating: 48,
    handlingRating: 95,
    defaultColor: '#ff2a55',
    mesh: {
      archetype: 'miata',
      width: 1.66,
      height: 1.23,
      length: 3.96,
      wheelRadius: 0.29,
    },
  },
  {
    id: 'silvia-s15',
    index: 2,
    vehicleType: 'car',
    name: 'Akina S15 Spec-R',
    carClass: 'JDM STREET',
    tagline: 'Boosted street coupe with exposed front-mount intercooler & turbo flutter',
    engineLabel: '2.0L SR20DET Turbo Inline-4',
    soundProfile: 'i4_turbo',
    price: 38000,
    upgradeBaseCost: 2800,
    gears: 6,
    idleRpm: 900,
    redlineRpm: 7600,
    topSpeedKmh: 190,
    nitroBoostKmh: 24,
    nitroDurationSec: 2.6,
    accelMps2: 7.9,
    lateralSpeedMps: 16.6,
    steerResponse: 15.8,
    hitboxWidth: 1.74,
    hitboxLength: 4.44,
    speedRating: 54,
    accelRating: 58,
    handlingRating: 85,
    defaultColor: '#00e5ff',
    mesh: {
      archetype: 's15',
      width: 1.76,
      height: 1.29,
      length: 4.46,
      wheelRadius: 0.32,
    },
  },
  {
    id: 'rotary-rx7',
    index: 3,
    vehicleType: 'car',
    name: 'Efini RX-7 FD3S',
    carClass: 'ROTARY ICON',
    tagline: 'Legendary sequential twin-turbo 13B Wankel rotary screaming to 9,000 RPM!',
    engineLabel: '1.3L 13B-REW Twin-Rotor Wankel',
    soundProfile: 'rotary_13b',
    price: 72000,
    upgradeBaseCost: 4200,
    gears: 6,
    idleRpm: 1150,
    redlineRpm: 9000,
    topSpeedKmh: 214,
    nitroBoostKmh: 28,
    nitroDurationSec: 2.9,
    accelMps2: 8.8,
    lateralSpeedMps: 17.8,
    steerResponse: 17.2,
    hitboxWidth: 1.76,
    hitboxLength: 4.30,
    speedRating: 64,
    accelRating: 68,
    handlingRating: 93,
    defaultColor: '#ffbe0b',
    mesh: {
      archetype: 'rx7_rotary',
      width: 1.78,
      height: 1.23,
      length: 4.32,
      wheelRadius: 0.32,
    },
  },
  {
    id: 'skyline-r34',
    index: 4,
    vehicleType: 'car',
    name: 'Godzilla GT-R R34',
    carClass: 'JDM LEGEND',
    tagline: 'AWD Wangan titan with iconic quad ring taillights & ferocious RB26 howl',
    engineLabel: '2.6L RB26DETT Twin-Turbo I6',
    soundProfile: 'i6_rb26',
    price: 118000,
    upgradeBaseCost: 5600,
    gears: 6,
    idleRpm: 950,
    redlineRpm: 8200,
    topSpeedKmh: 238,
    nitroBoostKmh: 30,
    nitroDurationSec: 3.1,
    accelMps2: 9.8,
    lateralSpeedMps: 17.6,
    steerResponse: 16.2,
    hitboxWidth: 1.82,
    hitboxLength: 4.58,
    speedRating: 73,
    accelRating: 76,
    handlingRating: 88,
    defaultColor: '#3a86ff',
    mesh: {
      archetype: 'r34_gtr',
      width: 1.84,
      height: 1.36,
      length: 4.60,
      wheelRadius: 0.34,
    },
  },
  {
    id: 'supra-mk4',
    index: 5,
    vehicleType: 'car',
    name: 'Wangan JZA80',
    carClass: 'JDM LEGEND',
    tagline: 'Big-turbo 2JZ highway missile built to dominate midnight expressway straights',
    engineLabel: '3.0L 2JZ-GTE Big-Turbo I6',
    soundProfile: 'i6_2jz',
    price: 168000,
    upgradeBaseCost: 7200,
    gears: 6,
    idleRpm: 900,
    redlineRpm: 7900,
    topSpeedKmh: 260,
    nitroBoostKmh: 34,
    nitroDurationSec: 3.4,
    accelMps2: 10.6,
    lateralSpeedMps: 17.2,
    steerResponse: 15.2,
    hitboxWidth: 1.84,
    hitboxLength: 4.52,
    speedRating: 81,
    accelRating: 83,
    handlingRating: 82,
    defaultColor: '#ff9f1c',
    mesh: {
      archetype: 'supra_mk4',
      width: 1.86,
      height: 1.28,
      length: 4.54,
      wheelRadius: 0.34,
    },
  },
  {
    id: 'bavaria-m',
    index: 6,
    vehicleType: 'car',
    name: 'Bavaria M3 GTR',
    carClass: 'TRACK GT',
    tagline: 'Widebody motorsport touring coupe with straight-cut gear whine & flat-plane V8',
    engineLabel: '4.0L P60B40 Flat-Plane V8',
    soundProfile: 'v8_flat',
    price: 245000,
    upgradeBaseCost: 9600,
    gears: 6,
    idleRpm: 1050,
    redlineRpm: 8400,
    topSpeedKmh: 280,
    nitroBoostKmh: 34,
    nitroDurationSec: 3.4,
    accelMps2: 11.4,
    lateralSpeedMps: 18.8,
    steerResponse: 17.6,
    hitboxWidth: 1.88,
    hitboxLength: 4.56,
    speedRating: 87,
    accelRating: 87,
    handlingRating: 92,
    defaultColor: '#f8f9fa',
    mesh: {
      archetype: 'm3_gtr',
      width: 1.90,
      height: 1.32,
      length: 4.58,
      wheelRadius: 0.34,
    },
  },
  {
    id: 'corsa-v10',
    index: 7,
    vehicleType: 'car',
    name: 'Corsa Huracan V10',
    carClass: 'HYPERCAR',
    tagline: 'Razor-low Italian mid-engine wedge unleashing an 8,600 RPM naturally-aspirated V10 shriek',
    engineLabel: '5.2L Naturally Aspirated V10',
    soundProfile: 'v10_na',
    price: 350000,
    upgradeBaseCost: 12500,
    gears: 7,
    idleRpm: 1100,
    redlineRpm: 8600,
    topSpeedKmh: 304,
    nitroBoostKmh: 36,
    nitroDurationSec: 3.6,
    accelMps2: 12.4,
    lateralSpeedMps: 19.4,
    steerResponse: 18.0,
    hitboxWidth: 1.90,
    hitboxLength: 4.48,
    speedRating: 94,
    accelRating: 93,
    handlingRating: 94,
    defaultColor: '#38b000',
    mesh: {
      archetype: 'huracan_v10',
      width: 1.92,
      height: 1.16,
      length: 4.50,
      wheelRadius: 0.34,
    },
  },
  {
    id: 'shiden-v12',
    index: 8,
    vehicleType: 'car',
    name: 'Shiden V12 Hyper',
    carClass: 'HYPERCAR',
    tagline: 'Le Mans prototype hypercar screaming to 10,200 RPM with active aero & hybrid boost',
    engineLabel: '6.5L Hybrid Screaming V12',
    soundProfile: 'v12_hybrid',
    price: 520000,
    upgradeBaseCost: 18000,
    gears: 7,
    idleRpm: 1250,
    redlineRpm: 10200,
    topSpeedKmh: 328,
    nitroBoostKmh: 40,
    nitroDurationSec: 4.0,
    accelMps2: 13.4,
    lateralSpeedMps: 20.2,
    steerResponse: 18.8,
    hitboxWidth: 1.94,
    hitboxLength: 4.68,
    speedRating: 100,
    accelRating: 99,
    handlingRating: 97,
    defaultColor: '#9b5de5',
    mesh: {
      archetype: 'shiden_v12',
      width: 1.96,
      height: 1.12,
      length: 4.70,
      wheelRadius: 0.35,
    },
  },
  // =========================================================================
  // MOTORCYCLES / SUPERBIKES (Real-Life Counter-Steer & Grounded Sport Lean!)
  // =========================================================================
  {
    id: 'yamaha-r6',
    index: 9,
    vehicleType: 'bike',
    name: 'Akagi YZF-600R',
    carClass: 'SUPERSPORT BIKE',
    tagline: 'Razor-light 600cc supersport bike screaming to 14,800 RPM — effortless counter-steer flicks & lane-splitting',
    engineLabel: '599cc DOHC 16V Screaming I4',
    soundProfile: 'bike_i4_screamer',
    price: 48000,
    upgradeBaseCost: 3200,
    gears: 6,
    idleRpm: 1350,
    redlineRpm: 14800,
    topSpeedKmh: 228,
    nitroBoostKmh: 26,
    nitroDurationSec: 2.8,
    accelMps2: 10.4,
    lateralSpeedMps: 19.6,
    steerResponse: 15.0,
    hitboxWidth: 0.78,
    hitboxLength: 2.08,
    speedRating: 69,
    accelRating: 78,
    handlingRating: 98,
    defaultColor: '#3a86ff',
    mesh: {
      archetype: 'bike_r6',
      width: 0.78,
      height: 1.18,
      length: 2.08,
      wheelRadius: 0.31,
    },
  },
  {
    id: 'ducati-v4r',
    index: 10,
    vehicleType: 'bike',
    name: 'Rosso Desmo V4R',
    carClass: 'SUPERBIKE',
    tagline: 'Italian MotoGP-bred V4 superbike with biplane aero winglets, single-sided swingarm & twin-pulse thunder',
    engineLabel: '998cc 90° Desmosedici Twin-Pulse V4',
    soundProfile: 'bike_v4_desmo',
    price: 145000,
    upgradeBaseCost: 6500,
    gears: 6,
    idleRpm: 1450,
    redlineRpm: 14200,
    topSpeedKmh: 278,
    nitroBoostKmh: 32,
    nitroDurationSec: 3.2,
    accelMps2: 12.6,
    lateralSpeedMps: 20.4,
    steerResponse: 15.8,
    hitboxWidth: 0.80,
    hitboxLength: 2.12,
    speedRating: 86,
    accelRating: 92,
    handlingRating: 97,
    defaultColor: '#ff2a55',
    mesh: {
      archetype: 'bike_panigale',
      width: 0.80,
      height: 1.19,
      length: 2.12,
      wheelRadius: 0.315,
    },
  },
  {
    id: 'hayabusa-1300',
    index: 11,
    vehicleType: 'bike',
    name: 'Peregrine GSX-1300R',
    carClass: 'HYPERBIKE',
    tagline: 'Legendary wind-tunnel Wangan hyperbike —planted high-speed roll stability & twin titanium cannons',
    engineLabel: '1,340cc Wangan Aero Inline-4',
    soundProfile: 'bike_i4_screamer',
    price: 210000,
    upgradeBaseCost: 8500,
    gears: 6,
    idleRpm: 1150,
    redlineRpm: 11200,
    topSpeedKmh: 304,
    nitroBoostKmh: 36,
    nitroDurationSec: 3.6,
    accelMps2: 13.2,
    lateralSpeedMps: 18.8,
    steerResponse: 13.6,
    hitboxWidth: 0.84,
    hitboxLength: 2.18,
    speedRating: 94,
    accelRating: 95,
    handlingRating: 90,
    defaultColor: '#ff9f1c',
    mesh: {
      archetype: 'bike_hayabusa',
      width: 0.84,
      height: 1.20,
      length: 2.18,
      wheelRadius: 0.32,
    },
  },
  {
    id: 'kawasaki-h2r',
    index: 12,
    vehicleType: 'bike',
    name: 'Raijin H2R Carbon',
    carClass: 'HYPERBIKE',
    tagline: 'Centrifugal supercharged track hyperbike with carbon downforce wings & signature impeller chirp',
    engineLabel: '998cc Supercharged Screaming I4',
    soundProfile: 'bike_h2_supercharged',
    price: 395000,
    upgradeBaseCost: 14000,
    gears: 6,
    idleRpm: 1400,
    redlineRpm: 14200,
    topSpeedKmh: 344,
    nitroBoostKmh: 42,
    nitroDurationSec: 4.0,
    accelMps2: 14.6,
    lateralSpeedMps: 20.8,
    steerResponse: 16.2,
    hitboxWidth: 0.82,
    hitboxLength: 2.14,
    speedRating: 100,
    accelRating: 100,
    handlingRating: 96,
    defaultColor: '#38b000',
    mesh: {
      archetype: 'bike_h2r',
      width: 0.82,
      height: 1.19,
      length: 2.14,
      wheelRadius: 0.32,
    },
  },
];

export function getCarById(idOrIndex: string | number): CarSpec {
  if (typeof idOrIndex === 'number') {
    return CAR_CATALOG[Math.max(0, Math.min(CAR_CATALOG.length - 1, idOrIndex | 0))];
  }
  return CAR_CATALOG.find((c) => c.id === idOrIndex) ?? CAR_CATALOG[0];
}

/** Compute effective upgraded vehicle performance stats (including 5-stage Brakes!) */
export function getUpgradedCarStats(spec: CarSpec, upg: CarUpgradeState = EMPTY_UPGRADES): {
  topSpeedKmh: number;
  accelMps2: number;
  lateralSpeedMps: number;
  steerResponse: number;
  brakeDecelMps2: number;
  brakeRating: number;
  nitroBoostKmh: number;
  nitroDurationSec: number;
  shiftDurationSec: number;
} {
  const baseBrakeDecel = (spec.vehicleType === 'bike' ? 24.5 : 22.0) + (spec.handlingRating - 75) * 0.24 + spec.index * 0.45;
  const brakeLvl = upg.brakes ?? 0;
  const brakeDecelMps2 = baseBrakeDecel + brakeLvl * 3.5;
  const baseBrakeRating = Math.min(82, Math.max(52, Math.round(48 + (baseBrakeDecel - 21) * 3.2)));
  return {
    topSpeedKmh: Math.round(spec.topSpeedKmh + upg.engine * 5.5),
    accelMps2: spec.accelMps2 * (1 + upg.turbo * 0.065 + upg.engine * 0.025),
    lateralSpeedMps: spec.lateralSpeedMps * (1 + upg.handling * 0.05),
    steerResponse: spec.steerResponse * (1 + upg.handling * 0.05),
    brakeDecelMps2,
    brakeRating: Math.min(100, baseBrakeRating + brakeLvl * 4),
    nitroBoostKmh: spec.nitroBoostKmh + upg.nitro * 3.0,
    nitroDurationSec: spec.nitroDurationSec + upg.nitro * 0.38,
    shiftDurationSec: Math.max(0.065, 0.145 - upg.turbo * 0.015),
  };
}

export function getUpgradeCost(spec: CarSpec, currentTier: number): number {
  return Math.round(spec.upgradeBaseCost * Math.pow(1.45, currentTier));
}
