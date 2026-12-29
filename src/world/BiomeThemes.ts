/**
 * 12 Wildly Creative, Architecturally Distinct Racing Worlds + Time-of-Day Lighting Engine!
 * Every world features bespoke 3D mega-structures and road cross-sections, and Free Run
 * allows overriding Time of Day ('default' | 'dawn' | 'day' | 'sunset' | 'night') on ANY map!
 */

import { type ColorRGB } from '../engine/Math3D.js';
import { type PropMeshKind } from '../engine/MeshBuilder.js';
import { type SceneAtmosphere } from '../engine/Renderer3D.js';

export type BiomeId =
  | 'haruna_touge'
  | 'wangan_night'
  | 'canyon_arches'
  | 'cyber_skybridge'
  | 'underwater_tube'
  | 'arctic_glacier'
  | 'volcanic_caldera'
  | 'spaceport_orbital'
  | 'sky_ruins'
  | 'synth_outrun'
  | 'redwood_canopy'
  | 'lunar_colony';

export type TimeOfDayPreset = 'default' | 'dawn' | 'day' | 'sunset' | 'night';

export type WeatherStyle = 'none' | 'sakura' | 'rain' | 'snow' | 'embers';
export type RoadStructureKind =
  | 'touge'
  | 'viaduct'
  | 'glass_tube'
  | 'lava_causeway'
  | 'ocean_bridge'
  | 'canyon'
  | 'cloud_causeway'
  | 'laser_grid'
  | 'lunar_regolith';

export interface BiomeTheme {
  id: BiomeId;
  index: number;
  name: string;
  subtitle: string;
  accentHex: string;
  atmosphere: SceneAtmosphere;
  roadColor: ColorRGB;
  shoulderColor: ColorRGB;
  terrainColor: ColorRGB;
  barrierColor: ColorRGB;
  barrierAccentColor: ColorRGB;
  barrierGlow: boolean;
  structureKind: RoadStructureKind;
  defaultHeadlights: boolean;
  weather: WeatherStyle;
  nearProps: readonly PropMeshKind[];
  farProps: readonly PropMeshKind[];
  archProp: PropMeshKind | null;
  archSpacing: number;
}

export const BIOME_THEMES: readonly BiomeTheme[] = [
  {
    id: 'haruna_touge',
    index: 0,
    name: 'Mt. Haruna Sakura Pass',
    subtitle: 'Japanese mountain pass lined with cherry blossoms, Shinto Torii gates & Mt. Fuji views',
    accentHex: '#ff7eb6',
    atmosphere: {
      zenithColor: [0.16, 0.34, 0.68],
      horizonColor: [0.98, 0.68, 0.74],
      groundColor: [0.18, 0.24, 0.22],
      sunDir: [0.28, 0.22, -0.93],
      sunColor: [1.0, 0.84, 0.72],
      sunSize: 0.032,
      skyAmbient: [0.54, 0.46, 0.56],
      groundAmbient: [0.22, 0.26, 0.22],
      fogColor: [0.92, 0.68, 0.76],
      fogDensity: 0.0024,
      skyMode: 0,
      wetness: 0.16,
      neonRoad: 0.0,
      causticsIntensity: 0.0,
      volumetricIntensity: 1.18,
      bloomStrength: 0.36,
      exposure: 1.16,
    },
    roadColor: [0.19, 0.20, 0.23],
    shoulderColor: [0.28, 0.32, 0.26],
    terrainColor: [0.17, 0.29, 0.19],
    barrierColor: [0.88, 0.89, 0.92],
    barrierAccentColor: [0.88, 0.18, 0.16],
    barrierGlow: false,
    structureKind: 'touge',
    defaultHeadlights: false,
    weather: 'sakura',
    nearProps: ['sakura_tree', 'pine_tree'],
    farProps: ['mountain_peak'],
    archProp: 'torii_arch',
    archSpacing: 190,
  },
  {
    id: 'wangan_night',
    index: 1,
    name: 'Tokyo Wangan Midnight',
    subtitle: 'Elevated Shuto Expressway with glowing green highway gantries & megacity towers',
    accentHex: '#00f5d4',
    atmosphere: {
      zenithColor: [0.03, 0.05, 0.12],
      horizonColor: [0.14, 0.20, 0.32],
      groundColor: [0.03, 0.04, 0.07],
      sunDir: [-0.20, 0.30, -0.93],
      sunColor: [1.0, 0.78, 0.48],
      sunSize: 0.018,
      skyAmbient: [0.24, 0.28, 0.38],
      groundAmbient: [0.14, 0.12, 0.16],
      fogColor: [0.10, 0.15, 0.24],
      fogDensity: 0.0028,
      skyMode: 1,
      wetness: 0.52,
      neonRoad: 0.0,
      causticsIntensity: 0.0,
      volumetricIntensity: 1.05,
      bloomStrength: 0.48,
      exposure: 1.24,
    },
    roadColor: [0.13, 0.14, 0.17],
    shoulderColor: [0.20, 0.22, 0.26],
    terrainColor: [0.05, 0.06, 0.10],
    barrierColor: [0.34, 0.38, 0.44],
    barrierAccentColor: [1.0, 0.68, 0.18],
    barrierGlow: true,
    structureKind: 'viaduct',
    defaultHeadlights: true,
    weather: 'none',
    nearProps: ['street_lamp'],
    farProps: ['skyscraper'],
    archProp: 'wangan_gantry',
    archSpacing: 150,
  },
  {
    id: 'canyon_arches',
    index: 2,
    name: 'Monument Canyon Arches',
    subtitle: 'Colossal natural sandstone arches spanning desert straights & solar mirror towers',
    accentHex: '#ff9f1c',
    atmosphere: {
      zenithColor: [0.14, 0.44, 0.82],
      horizonColor: [0.98, 0.70, 0.40],
      groundColor: [0.62, 0.30, 0.16],
      sunDir: [-0.25, 0.42, -0.87],
      sunColor: [1.0, 0.88, 0.60],
      sunSize: 0.030,
      skyAmbient: [0.56, 0.46, 0.38],
      groundAmbient: [0.38, 0.22, 0.14],
      fogColor: [0.94, 0.66, 0.40],
      fogDensity: 0.0023,
      skyMode: 0,
      wetness: 0.04,
      neonRoad: 0.0,
      causticsIntensity: 0.0,
      volumetricIntensity: 1.15,
      bloomStrength: 0.35,
      exposure: 1.15,
    },
    roadColor: [0.22, 0.20, 0.19],
    shoulderColor: [0.72, 0.38, 0.22],
    terrainColor: [0.74, 0.36, 0.19],
    barrierColor: [0.80, 0.64, 0.48],
    barrierAccentColor: [1.0, 0.72, 0.15],
    barrierGlow: false,
    structureKind: 'canyon',
    defaultHeadlights: false,
    weather: 'none',
    nearProps: [],
    farProps: ['solar_tower'],
    archProp: 'canyon_rock_arch',
    archSpacing: 165,
  },
  {
    id: 'cyber_skybridge',
    index: 3,
    name: 'Cyberpunk Neon Sky-Bridge',
    subtitle: 'Suspended high-altitude neon causeway threading giant holographic energy rings',
    accentHex: '#00f0ff',
    atmosphere: {
      zenithColor: [0.02, 0.02, 0.09],
      horizonColor: [0.28, 0.04, 0.40],
      groundColor: [0.04, 0.01, 0.09],
      sunDir: [0.0, 0.18, -0.98],
      sunColor: [1.0, 0.18, 0.76],
      sunSize: 0.048,
      skyAmbient: [0.22, 0.26, 0.46],
      groundAmbient: [0.14, 0.06, 0.22],
      fogColor: [0.18, 0.04, 0.30],
      fogDensity: 0.0029,
      skyMode: 1,
      wetness: 0.78,
      neonRoad: 1.0,
      causticsIntensity: 0.0,
      volumetricIntensity: 1.25,
      bloomStrength: 0.54,
      exposure: 1.22,
    },
    roadColor: [0.08, 0.09, 0.15],
    shoulderColor: [0.10, 0.12, 0.22],
    terrainColor: [0.04, 0.04, 0.08],
    barrierColor: [0.14, 0.16, 0.28],
    barrierAccentColor: [0.0, 0.96, 1.0],
    barrierGlow: true,
    structureKind: 'viaduct',
    defaultHeadlights: true,
    weather: 'rain',
    nearProps: [],
    farProps: ['skyscraper'],
    archProp: 'holo_ring_arch',
    archSpacing: 110,
  },
  {
    id: 'underwater_tube',
    index: 4,
    name: 'Abyssal Underwater Tube',
    subtitle: 'Submerged trans-oceanic glass tunnel surrounded by bioluminescent coral & kelp',
    accentHex: '#06d6a0',
    atmosphere: {
      zenithColor: [0.01, 0.16, 0.28],
      horizonColor: [0.04, 0.46, 0.58],
      groundColor: [0.02, 0.12, 0.18],
      sunDir: [0.0, 0.88, -0.47],
      sunColor: [0.35, 0.95, 0.92],
      sunSize: 0.0,
      skyAmbient: [0.22, 0.52, 0.58],
      groundAmbient: [0.08, 0.24, 0.28],
      fogColor: [0.03, 0.34, 0.46],
      fogDensity: 0.0036,
      skyMode: 2,
      wetness: 0.38,
      neonRoad: 0.0,
      causticsIntensity: 1.0,
      volumetricIntensity: 1.35,
      bloomStrength: 0.44,
      exposure: 1.22,
    },
    roadColor: [0.12, 0.16, 0.20],
    shoulderColor: [0.16, 0.24, 0.28],
    terrainColor: [0.04, 0.20, 0.24],
    barrierColor: [0.22, 0.42, 0.48],
    barrierAccentColor: [0.10, 0.98, 0.82],
    barrierGlow: true,
    structureKind: 'glass_tube',
    defaultHeadlights: true,
    weather: 'none',
    nearProps: ['kelp_coral'],
    farProps: [],
    archProp: null,
    archSpacing: 0,
  },
  {
    id: 'arctic_glacier',
    index: 5,
    name: 'Aurora Glacier Bridge',
    subtitle: 'Suspension highway spanning turquoise polar waters & crystalline ice spires',
    accentHex: '#90e0ef',
    atmosphere: {
      zenithColor: [0.04, 0.11, 0.25],
      horizonColor: [0.24, 0.50, 0.68],
      groundColor: [0.06, 0.28, 0.42],
      sunDir: [0.25, 0.22, -0.94],
      sunColor: [0.80, 0.94, 1.0],
      sunSize: 0.022,
      skyAmbient: [0.38, 0.52, 0.66],
      groundAmbient: [0.28, 0.40, 0.50],
      fogColor: [0.24, 0.48, 0.64],
      fogDensity: 0.0028,
      skyMode: 3,
      wetness: 0.48,
      neonRoad: 0.0,
      causticsIntensity: 0.42,
      volumetricIntensity: 1.15,
      bloomStrength: 0.42,
      exposure: 1.20,
    },
    roadColor: [0.20, 0.24, 0.30],
    shoulderColor: [0.80, 0.88, 0.95],
    terrainColor: [0.78, 0.88, 0.96],
    barrierColor: [0.78, 0.85, 0.92],
    barrierAccentColor: [0.18, 0.92, 0.96],
    barrierGlow: true,
    structureKind: 'ocean_bridge',
    defaultHeadlights: true,
    weather: 'snow',
    nearProps: [],
    farProps: ['ice_spire'],
    archProp: 'suspension_arch',
    archSpacing: 180,
  },
  {
    id: 'volcanic_caldera',
    index: 6,
    name: 'Volcanic Lava Caldera',
    subtitle: 'Obsidian causeway suspended above rivers of glowing magma & erupting cones',
    accentHex: '#ff4d00',
    atmosphere: {
      zenithColor: [0.09, 0.03, 0.04],
      horizonColor: [0.78, 0.22, 0.05],
      groundColor: [0.42, 0.08, 0.02],
      sunDir: [0.12, 0.16, -0.98],
      sunColor: [1.0, 0.48, 0.12],
      sunSize: 0.035,
      skyAmbient: [0.42, 0.20, 0.16],
      groundAmbient: [0.48, 0.16, 0.05],
      fogColor: [0.62, 0.18, 0.05],
      fogDensity: 0.0031,
      skyMode: 0,
      wetness: 0.16,
      neonRoad: 0.0,
      causticsIntensity: 0.0,
      volumetricIntensity: 1.28,
      bloomStrength: 0.54,
      exposure: 1.18,
    },
    roadColor: [0.12, 0.10, 0.11],
    shoulderColor: [0.18, 0.12, 0.11],
    terrainColor: [0.14, 0.08, 0.07],
    barrierColor: [0.24, 0.18, 0.18],
    barrierAccentColor: [1.0, 0.38, 0.04],
    barrierGlow: true,
    structureKind: 'lava_causeway',
    defaultHeadlights: true,
    weather: 'embers',
    nearProps: ['basalt_spire'],
    farProps: ['volcano_cone'],
    archProp: null,
    archSpacing: 0,
  },
  {
    id: 'spaceport_orbital',
    index: 7,
    name: 'Orbital Spaceport Causeway',
    subtitle: 'High-speed launch complex flanked by towering orbital rockets under twilight stars',
    accentHex: '#ffd166',
    atmosphere: {
      zenithColor: [0.02, 0.04, 0.14],
      horizonColor: [0.88, 0.46, 0.22],
      groundColor: [0.12, 0.14, 0.20],
      sunDir: [-0.30, 0.14, -0.94],
      sunColor: [1.0, 0.76, 0.44],
      sunSize: 0.028,
      skyAmbient: [0.38, 0.38, 0.50],
      groundAmbient: [0.20, 0.18, 0.24],
      fogColor: [0.58, 0.34, 0.24],
      fogDensity: 0.0024,
      skyMode: 1,
      wetness: 0.32,
      neonRoad: 0.0,
      causticsIntensity: 0.30,
      volumetricIntensity: 1.05,
      bloomStrength: 0.44,
      exposure: 1.20,
    },
    roadColor: [0.16, 0.17, 0.21],
    shoulderColor: [0.24, 0.26, 0.32],
    terrainColor: [0.14, 0.16, 0.20],
    barrierColor: [0.68, 0.72, 0.78],
    barrierAccentColor: [1.0, 0.78, 0.18],
    barrierGlow: true,
    structureKind: 'ocean_bridge',
    defaultHeadlights: false,
    weather: 'none',
    nearProps: ['street_lamp'],
    farProps: ['orbital_rocket'],
    archProp: 'wangan_gantry',
    archSpacing: 220,
  },
  {
    id: 'sky_ruins',
    index: 8,
    name: 'Cloud Nine Sky-Ruins',
    subtitle: 'Ancient marble colonnades & levitating crystal obelisks above a sunlit sea of clouds',
    accentHex: '#ffe066',
    atmosphere: {
      zenithColor: [0.18, 0.52, 0.92],
      horizonColor: [0.95, 0.92, 0.86],
      groundColor: [0.85, 0.88, 0.96],
      sunDir: [0.18, 0.36, -0.91],
      sunColor: [1.0, 0.96, 0.82],
      sunSize: 0.036,
      skyAmbient: [0.62, 0.66, 0.74],
      groundAmbient: [0.48, 0.46, 0.44],
      fogColor: [0.90, 0.90, 0.92],
      fogDensity: 0.0022,
      skyMode: 0,
      wetness: 0.16,
      neonRoad: 0.0,
      causticsIntensity: 0.0,
      volumetricIntensity: 1.12,
      bloomStrength: 0.40,
      exposure: 1.12,
    },
    roadColor: [0.34, 0.33, 0.31],
    shoulderColor: [0.88, 0.86, 0.80],
    terrainColor: [0.92, 0.94, 0.98],
    barrierColor: [0.94, 0.92, 0.86],
    barrierAccentColor: [1.0, 0.82, 0.22],
    barrierGlow: true,
    structureKind: 'cloud_causeway',
    defaultHeadlights: false,
    weather: 'none',
    nearProps: [],
    farProps: ['floating_obelisk'],
    archProp: 'marble_temple_arch',
    archSpacing: 165,
  },
  {
    id: 'synth_outrun',
    index: 9,
    name: 'Synthwave OutRun Grid',
    subtitle: '80s laser-wireframe vector dimension with neon palms, chrome pyramids & sliced sun',
    accentHex: '#ff2a85',
    atmosphere: {
      zenithColor: [0.04, 0.01, 0.14],
      horizonColor: [0.82, 0.08, 0.52],
      groundColor: [0.08, 0.01, 0.16],
      sunDir: [0.0, 0.09, -0.995],
      sunColor: [1.0, 0.52, 0.18],
      sunSize: 0.072,
      skyAmbient: [0.32, 0.18, 0.44],
      groundAmbient: [0.22, 0.06, 0.28],
      fogColor: [0.46, 0.05, 0.36],
      fogDensity: 0.0027,
      skyMode: 0,
      wetness: 0.72,
      neonRoad: 1.0,
      causticsIntensity: 0.0,
      volumetricIntensity: 1.10,
      bloomStrength: 0.56,
      exposure: 1.22,
    },
    roadColor: [0.07, 0.05, 0.14],
    shoulderColor: [0.14, 0.04, 0.24],
    terrainColor: [0.06, 0.01, 0.12],
    barrierColor: [0.16, 0.08, 0.28],
    barrierAccentColor: [1.0, 0.12, 0.72],
    barrierGlow: true,
    structureKind: 'laser_grid',
    defaultHeadlights: true,
    weather: 'none',
    nearProps: ['neon_palm'],
    farProps: ['chrome_pyramid'],
    archProp: 'holo_ring_arch',
    archSpacing: 145,
  },
  {
    id: 'redwood_canopy',
    index: 10,
    name: 'Giant Redwood Skywalk',
    subtitle: 'Elevated timber-and-steel forest causeway weaving through colossal 55m sequoia trunks',
    accentHex: '#52b788',
    atmosphere: {
      zenithColor: [0.14, 0.42, 0.56],
      horizonColor: [0.76, 0.84, 0.62],
      groundColor: [0.12, 0.22, 0.12],
      sunDir: [-0.28, 0.34, -0.89],
      sunColor: [1.0, 0.92, 0.66],
      sunSize: 0.026,
      skyAmbient: [0.44, 0.52, 0.42],
      groundAmbient: [0.20, 0.26, 0.14],
      fogColor: [0.64, 0.76, 0.56],
      fogDensity: 0.0028,
      skyMode: 0,
      wetness: 0.18,
      neonRoad: 0.0,
      causticsIntensity: 0.0,
      volumetricIntensity: 1.38,
      bloomStrength: 0.36,
      exposure: 1.18,
    },
    roadColor: [0.20, 0.19, 0.18],
    shoulderColor: [0.38, 0.24, 0.14],
    terrainColor: [0.13, 0.26, 0.13],
    barrierColor: [0.46, 0.28, 0.16],
    barrierAccentColor: [0.95, 0.72, 0.20],
    barrierGlow: false,
    structureKind: 'touge',
    defaultHeadlights: false,
    weather: 'sakura',
    nearProps: ['giant_sequoia', 'pine_tree'],
    farProps: ['giant_sequoia'],
    archProp: null,
    archSpacing: 0,
  },
  {
    id: 'lunar_colony',
    index: 11,
    name: 'Lunar Crater Moonbase',
    subtitle: 'Low-orbit regolith expressway past glowing geodesic biodomes under a giant blue Earthrise',
    accentHex: '#48cae4',
    atmosphere: {
      zenithColor: [0.005, 0.01, 0.03],
      horizonColor: [0.04, 0.08, 0.16],
      groundColor: [0.18, 0.20, 0.23],
      sunDir: [0.16, 0.22, -0.96],
      sunColor: [0.28, 0.72, 1.0], // Blue Earthrise disc on the starlit lunar horizon!
      sunSize: 0.062,
      skyAmbient: [0.24, 0.28, 0.36],
      groundAmbient: [0.18, 0.19, 0.22],
      fogColor: [0.05, 0.08, 0.14],
      fogDensity: 0.0018,
      skyMode: 1,
      wetness: 0.10,
      neonRoad: 0.0,
      causticsIntensity: 0.0,
      volumetricIntensity: 0.45,
      bloomStrength: 0.46,
      exposure: 1.24,
    },
    roadColor: [0.18, 0.20, 0.24],
    shoulderColor: [0.42, 0.44, 0.48],
    terrainColor: [0.34, 0.36, 0.40],
    barrierColor: [0.74, 0.78, 0.84],
    barrierAccentColor: [0.18, 0.90, 1.0],
    barrierGlow: true,
    structureKind: 'lunar_regolith',
    defaultHeadlights: true,
    weather: 'none',
    nearProps: [],
    farProps: ['lunar_biodome'],
    archProp: 'lunar_truss_arch',
    archSpacing: 175,
  },
];

export function getBiomeTheme(idOrIndex: BiomeId | string | number): BiomeTheme {
  if (typeof idOrIndex === 'number') {
    return BIOME_THEMES[Math.max(0, Math.min(BIOME_THEMES.length - 1, idOrIndex))];
  }
  return BIOME_THEMES.find((b) => b.id === idOrIndex) ?? BIOME_THEMES[0];
}

/**
 * Resolve final scene lighting & skybox atmosphere given an optional Time-of-Day override!
 */
export function resolveAtmosphere(biome: BiomeTheme, timeOfDay: TimeOfDayPreset): {
  atmosphere: SceneAtmosphere;
  defaultHeadlights: boolean;
} {
  if (timeOfDay === 'default') {
    return { atmosphere: biome.atmosphere, defaultHeadlights: biome.defaultHeadlights };
  }

  const base = biome.atmosphere;

  if (timeOfDay === 'dawn') {
    return {
      defaultHeadlights: false,
      atmosphere: {
        ...base,
        zenithColor: [0.16, 0.24, 0.54],
        horizonColor: [0.96, 0.62, 0.68],
        groundColor: [0.22, 0.18, 0.26],
        sunDir: [0.24, 0.14, -0.96],
        sunColor: [1.0, 0.78, 0.66],
        sunSize: 0.034,
        skyAmbient: [0.48, 0.42, 0.54],
        groundAmbient: [0.22, 0.20, 0.26],
        fogColor: [0.88, 0.58, 0.66],
        fogDensity: 0.0028,
        skyMode: 0,
      },
    };
  }

  if (timeOfDay === 'day') {
    return {
      defaultHeadlights: false,
      atmosphere: {
        ...base,
        zenithColor: [0.10, 0.44, 0.86],
        horizonColor: [0.68, 0.86, 0.98],
        groundColor: [0.28, 0.34, 0.38],
        sunDir: [0.32, 0.62, -0.72],
        sunColor: [1.0, 0.97, 0.90],
        sunSize: 0.022,
        skyAmbient: [0.58, 0.64, 0.74],
        groundAmbient: [0.30, 0.32, 0.30],
        fogColor: [0.68, 0.84, 0.96],
        fogDensity: 0.0021,
        skyMode: 0,
      },
    };
  }

  if (timeOfDay === 'sunset') {
    return {
      defaultHeadlights: false,
      atmosphere: {
        ...base,
        zenithColor: [0.16, 0.07, 0.32],
        horizonColor: [0.98, 0.40, 0.20],
        groundColor: [0.24, 0.10, 0.14],
        sunDir: [0.05, 0.10, -0.99],
        sunColor: [1.0, 0.58, 0.22],
        sunSize: 0.052,
        skyAmbient: [0.48, 0.30, 0.40],
        groundAmbient: [0.24, 0.14, 0.16],
        fogColor: [0.92, 0.40, 0.24],
        fogDensity: 0.0027,
        skyMode: 0,
      },
    };
  }

  // 'night'
  return {
    defaultHeadlights: true,
    atmosphere: {
      ...base,
      zenithColor: [0.015, 0.025, 0.075],
      horizonColor: [0.07, 0.10, 0.20],
      groundColor: [0.02, 0.02, 0.05],
      sunDir: [-0.22, 0.34, -0.91],
      sunColor: [0.76, 0.86, 1.0], // Crisp silver moon
      sunSize: 0.020,
      skyAmbient: [0.16, 0.20, 0.30],
      groundAmbient: [0.08, 0.09, 0.14],
      fogColor: [0.05, 0.08, 0.15],
      fogDensity: 0.0032,
      skyMode: 1,
    },
  };
}
