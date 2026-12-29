/**
 * 60 Curated Deterministic Seeded Tracks across all 12 Creative Worlds (5 per World).
 * Every track guarantees >= 3 spacious lanes (3, 4, 5, or 6 lanes).
 */

import { hashString } from '../engine/SeededRandom.js';
import { BIOME_THEMES, type BiomeId } from './BiomeThemes.js';

export type TrafficIntensityPreset = 'empty' | 'light' | 'normal' | 'heavy' | 'extreme';

export const TRAFFIC_INTENSITY_MULTIPLIER: Record<TrafficIntensityPreset, number> = {
  empty: 0.0,
  light: 0.55,
  normal: 1.0,
  heavy: 1.42,
  extreme: 1.85,
};

export interface TrackDefinition {
  id: number;                // 0 .. 59
  code: string;
  name: string;
  biomeId: BiomeId;
  biomeIndex: number;
  trackInBiome: number;      // 1 .. 5
  seed: number;
  difficulty: 1 | 2 | 3 | 4 | 5;
  laneCount: number;         // Strictly >= 3 (3, 4, 5, or 6 lanes!)
  laneWidth: number;
  twoWay: boolean;
  isStraight: boolean;       // True on 40% of maps (24/60): pure straight high-speed expressways with zero twists/turns!
  lengthMeters: number;
  curveIntensity: number;
  hillIntensity: number;
  trafficDensity: number;
  trafficSpeedMinKmh: number;
  trafficSpeedMaxKmh: number;
  laneChangeRate: number;
  goldTimeSec: number;
  silverTimeSec: number;
  bronzeTimeSec: number;
}

const WORLD_TRACK_NAMES: Record<BiomeId, readonly string[]> = {
  haruna_touge: [
    'Sakura Foothills',
    'Five-Hairpin Approach',
    'Torii Blossom Run',
    'Fuji Panorama Pass',
    'Akina Downhill Legend',
  ],
  wangan_night: [
    'Shibaura Ramp',
    'Daikoku Loop',
    'Bayshore Midnight',
    'C1 Inner Ring',
    'Yokohane Express',
  ],
  canyon_arches: [
    'Sandstone Gateway',
    'Heliostat Straight',
    'Navajo Twin-Arch',
    'Mirage Six-Lane',
    'Red Mesa Showdown',
  ],
  cyber_skybridge: [
    'Neo-Kowloon Ascent',
    'Holo-Portal Sector',
    'Chroma Overpass',
    'Quantum Six-Way',
    'Synthgrid Zenith',
  ],
  underwater_tube: [
    'Coral Trench Conduit',
    'Biolume Express',
    'Mariana Glassway',
    'Pelagic Crossflow',
    'Abyssal Pressure',
  ],
  arctic_glacier: [
    'Aurora Causeway',
    'Iceberg Suspension',
    'Borealis Whiteout',
    'Svalbard Crossing',
    'Polar Vortex Six',
  ],
  volcanic_caldera: [
    'Basalt Causeway',
    'Magma River Run',
    'Pyroclast Ridge',
    'Obsidian Crossflow',
    'Caldera Eruption',
  ],
  spaceport_orbital: [
    'Pad-39 Approach',
    'Gantry Boulevard',
    'Booster Ignition',
    'Stratosphere Six',
    'Orbital Countdown',
  ],
  sky_ruins: [
    'Olympus Causeway',
    'Aether Colonnade',
    'Sunlit Nimbus Six',
    'Celestial Obelisk',
    'Pantheon Horizon',
  ],
  synth_outrun: [
    'Lasergrid 1986',
    'Cassette Horizon',
    'Chrome Pyramid Run',
    'OutRun Vector Six',
    'VHS Redline',
  ],
  redwood_canopy: [
    'Sequoia Skywalk',
    'Sunbeam Treetops',
    'Timberline Viaduct',
    'Ancient Grove Four',
    'Emerald Giant Run',
  ],
  lunar_colony: [
    'Tranquility Base',
    'Earthrise Boulevard',
    'Tycho Crater Rim',
    'Biodome Sector Six',
    'Apollo Overdrive',
  ],
};

/**
 * Exactly 2 of the 5 tracks in every world (24 / 60 = 40.0% of all maps) are pure,
 * laser-straight high-speed expressways with zero lateral twists or turns!
 */
const STRAIGHT_TRACK_INDICES: Record<BiomeId, readonly [number, number]> = {
  haruna_touge: [0, 2],      // Sakura Foothills, Torii Blossom Run
  wangan_night: [2, 4],      // Bayshore Midnight, Yokohane Express
  canyon_arches: [1, 3],     // Heliostat Straight, Mirage Six-Lane
  cyber_skybridge: [1, 3],   // Holo-Portal Sector, Quantum Six-Way
  underwater_tube: [1, 2],   // Biolume Express, Mariana Glassway
  arctic_glacier: [0, 4],    // Aurora Causeway, Polar Vortex Six
  volcanic_caldera: [0, 1],  // Basalt Causeway, Magma River Run
  spaceport_orbital: [1, 3], // Gantry Boulevard, Stratosphere Six
  sky_ruins: [0, 2],         // Olympus Causeway, Sunlit Nimbus Six
  synth_outrun: [0, 3],      // Lasergrid 1986, OutRun Vector Six
  redwood_canopy: [1, 3],    // Sunbeam Treetops, Ancient Grove Four
  lunar_colony: [0, 1],      // Tranquility Base, Earthrise Boulevard
};

function buildTrackCatalog(): TrackDefinition[] {
  const catalog: TrackDefinition[] = [];
  let globalId = 0;

  const lanePresets = [3, 4, 4, 5, 6];

  for (let bIdx = 0; bIdx < BIOME_THEMES.length; bIdx++) {
    const biome = BIOME_THEMES[bIdx];
    const names = WORLD_TRACK_NAMES[biome.id];
    const straightPair = STRAIGHT_TRACK_INDICES[biome.id];

    for (let tIdx = 0; tIdx < names.length; tIdx++) {
      const name = names[tIdx];
      const progInBiome = tIdx / Math.max(1, names.length - 1);
      const campaignProg = Math.min(1, globalId / 45);

      const rawDifficulty = Math.round(1 + progInBiome * 2.2 + campaignProg * 2.0);
      const difficulty = Math.max(1, Math.min(5, rawDifficulty)) as 1 | 2 | 3 | 4 | 5;

      const lanes = lanePresets[(tIdx + (bIdx % 2)) % lanePresets.length];
      const twoWay = lanes >= 4 ? (tIdx % 2 === 1) : (tIdx === 4);

      const isStraight = straightPair[0] === tIdx || straightPair[1] === tIdx;
      const lengthMeters = Math.round((3000 + tIdx * 420 + (bIdx % 8) * 150) / 50) * 50;
      const tougeBonus = (biome.id === 'haruna_touge' || biome.id === 'redwood_canopy' || biome.id === 'canyon_arches') ? 0.24 : 0.12;
      const curveIntensity = isStraight
        ? 0.0
        : Number(Math.min(0.98, 0.44 + progInBiome * 0.38 + tougeBonus).toFixed(2));
      const hillIntensity = isStraight
        ? Number((0.04 + progInBiome * 0.08).toFixed(2))
        : (biome.structureKind === 'glass_tube' || biome.structureKind === 'laser_grid'
          ? Number((0.14 + progInBiome * 0.22).toFixed(2))
          : Number(Math.min(0.95, 0.28 + progInBiome * 0.46 + (bIdx % 3) * 0.08).toFixed(2)));

      const trafficDensity = Number(Math.min(0.92, 0.34 + progInBiome * 0.30 + campaignProg * 0.22).toFixed(2));
      const trafficSpeedMinKmh = Math.round(58 + campaignProg * 22);
      const trafficSpeedMaxKmh = Math.round(86 + campaignProg * 34);
      const laneChangeRate = Number(Math.min(0.80, 0.14 + progInBiome * 0.36 + campaignProg * 0.22).toFixed(2));

      const expectedKmh = 136 + campaignProg * 145 + progInBiome * 16;
      const goldAvgMps = expectedKmh / 3.6;
      const goldTimeSec = Number((lengthMeters / goldAvgMps).toFixed(2));
      const silverTimeSec = Number((goldTimeSec * 1.13).toFixed(2));
      const bronzeTimeSec = Number((goldTimeSec * 1.28).toFixed(2));

      const seed = (hashString(`QUICKDRIVE_V3_${biome.id}_${tIdx}_${name}`) ^ 0x51d72000) >>> 0;
      const code = `W${String(bIdx + 1).padStart(2, '0')}-${String(tIdx + 1).padStart(2, '0')}`;

      catalog.push({
        id: globalId,
        code,
        name,
        biomeId: biome.id,
        biomeIndex: bIdx,
        trackInBiome: tIdx + 1,
        seed,
        difficulty,
        laneCount: lanes,
        laneWidth: lanes >= 5 ? 3.85 : 3.98,
        twoWay,
        isStraight,
        lengthMeters,
        curveIntensity,
        hillIntensity,
        trafficDensity,
        trafficSpeedMinKmh,
        trafficSpeedMaxKmh,
        laneChangeRate,
        goldTimeSec,
        silverTimeSec,
        bronzeTimeSec,
      });

      globalId++;
    }
  }

  return catalog;
}

export const TRACK_CATALOG: readonly TrackDefinition[] = buildTrackCatalog();

export function getTrackById(id: number): TrackDefinition {
  return TRACK_CATALOG[Math.max(0, Math.min(TRACK_CATALOG.length - 1, id | 0))];
}

export function getTracksByBiome(biomeId: BiomeId): TrackDefinition[] {
  return TRACK_CATALOG.filter((t) => t.biomeId === biomeId);
}
