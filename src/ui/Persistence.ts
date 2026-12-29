/**
 * LocalStorage Persistence for Quickdrive v3:
 * Manages Story Career progression, Cash ($), Owned Cars, 4-Axis Car Upgrades,
 * Endless Free Run Custom Setup (Car, Upgrades, Map, Time of Day, Traffic Intensity)
 * & Best Distances (km), 2-Player Split-Screen selections, PBs, Medals, and Ghosts.
 */

import { DEFAULT_INPUT_SETTINGS, type InputSettings } from '../engine/InputManager.js';
import {
  CAR_CATALOG,
  type CarUpgradeState,
  EMPTY_UPGRADES,
  getCarById,
  getUpgradeCost,
} from '../entities/CarCatalog.js';
import { type GhostReplayData } from '../entities/GhostCar.js';
import { type TimeOfDayPreset } from '../world/BiomeThemes.js';
import {
  TRACK_CATALOG,
  type TrackDefinition,
  type TrafficIntensityPreset,
} from '../world/TrackCatalog.js';
import { CAREER_MISSIONS, type CareerMission } from './CareerData.js';

export type MedalTier = 'none' | 'completed' | 'bronze' | 'silver' | 'gold';

export interface FreeRunSetupConfig {
  carId: string;
  colorHex: string;
  upgrades: CarUpgradeState;
  trackId: number;
  timeOfDay: TimeOfDayPreset;
  trafficIntensity: TrafficIntensityPreset;
}

export interface AudioAndGamePrefs {
  masterVolume: number;
  engineVolume: number;
  sfxVolume: number;
  voiceVolume: number;
  voiceEnabled: boolean;
  muted: boolean;
  baseFov: number;
  autoThrottle: boolean;
  cameraMode: 'cockpit' | 'chase';
  unlockAllTracks: boolean;
  trafficIntensity: TrafficIntensityPreset;
}

export interface SaveProfile {
  version: number;
  playerName: string;
  roomCode: string;
  botFillCount: number;
  selectedTrackId: number;
  selectedCarId: string;
  carColors: Record<string, string>;

  // Endless Free Run Custom Config & Best Distances
  freeRun: FreeRunSetupConfig;
  endlessBestMeters: Record<number, number>;

  // Career Mode Economy, Garage Ownership & Upgrades
  cash: number;
  ownedCarIds: string[];
  carUpgrades: Record<string, CarUpgradeState>;
  activeCareerMissionId: number;
  unlockedCareerMissionId: number;
  completedMissionIds: number[];
  seenChapterIntros: number[];

  // 2-Player Split-Screen Preferences (WASD vs Arrows)
  splitP1CarId: string;
  splitP1Color: string;
  splitP2CarId: string;
  splitP2Color: string;

  bestTimes: Record<number, number>;
  medals: Record<number, MedalTier>;
  unlockedTrackIds: number[];
  input: InputSettings;
  prefs: AudioAndGamePrefs;
}

const PROFILE_KEY = 'quickdrive_3d_profile_v3';
const GHOST_PREFIX = 'quickdrive_3d_ghost_v3_';

const MEDAL_RANK: Record<MedalTier, number> = {
  none: 0,
  completed: 1,
  bronze: 2,
  silver: 3,
  gold: 4,
};

function defaultUnlockedTrackIds(): number[] {
  const ids: number[] = [];
  for (const t of TRACK_CATALOG) {
    if (t.trackInBiome <= 2) {
      ids.push(t.id);
    }
  }
  return ids;
}

export function evaluateMedal(track: TrackDefinition, timeSec: number): MedalTier {
  if (timeSec <= track.goldTimeSec) return 'gold';
  if (timeSec <= track.silverTimeSec) return 'silver';
  if (timeSec <= track.bronzeTimeSec) return 'bronze';
  return 'completed';
}

export class Persistence {
  profile: SaveProfile;

  constructor() {
    this.profile = this.loadProfile();
  }

  private createDefaultProfile(): SaveProfile {
    const carColors: Record<string, string> = {};
    const carUpgrades: Record<string, CarUpgradeState> = {};
    for (const c of CAR_CATALOG) {
      carColors[c.id] = c.defaultColor;
      carUpgrades[c.id] = { ...EMPTY_UPGRADES };
    }
    return {
      version: 3,
      playerName: `Driver_${Math.floor(Math.random() * 900 + 100)}`,
      roomCode: 'QUICK1',
      botFillCount: 7,
      selectedTrackId: 0,
      selectedCarId: 'hachi-ae86',
      carColors,
      freeRun: {
        carId: 'hachi-ae86',
        colorHex: '#f8f9fa',
        upgrades: { ...EMPTY_UPGRADES },
        trackId: 0,
        timeOfDay: 'default',
        trafficIntensity: 'normal',
      },
      endlessBestMeters: {},
      cash: 800,
      ownedCarIds: ['hachi-ae86'],
      carUpgrades,
      activeCareerMissionId: 0,
      unlockedCareerMissionId: 0,
      completedMissionIds: [],
      seenChapterIntros: [],
      splitP1CarId: 'rotary-rx7',
      splitP1Color: '#ffbe0b',
      splitP2CarId: 'skyline-r34',
      splitP2Color: '#3a86ff',
      bestTimes: {},
      medals: {},
      unlockedTrackIds: defaultUnlockedTrackIds(),
      input: { ...DEFAULT_INPUT_SETTINGS },
      prefs: {
        masterVolume: 0.70,
        engineVolume: 0.85,
        sfxVolume: 0.85,
        voiceVolume: 0.95,
        voiceEnabled: true,
        muted: false,
        baseFov: 72,
        autoThrottle: true,
        cameraMode: 'chase',
        unlockAllTracks: false,
        trafficIntensity: 'normal',
      },
    };
  }

  private loadProfile(): SaveProfile {
    const fallback = this.createDefaultProfile();
    try {
      const raw = localStorage.getItem(PROFILE_KEY);
      if (!raw) return fallback;
      const parsed = JSON.parse(raw) as Partial<SaveProfile>;

      const validCar = CAR_CATALOG.some((c) => c.id === parsed.selectedCarId)
        ? parsed.selectedCarId!
        : fallback.selectedCarId;

      const mergedUpgrades: Record<string, CarUpgradeState> = { ...fallback.carUpgrades };
      if (parsed.carUpgrades) {
        for (const [cid, u] of Object.entries(parsed.carUpgrades)) {
          mergedUpgrades[cid] = { ...EMPTY_UPGRADES, ...u };
        }
      }

      const parsedFree = parsed.freeRun ?? fallback.freeRun;
      const validFreeCar = CAR_CATALOG.some((c) => c.id === parsedFree.carId)
        ? parsedFree.carId
        : fallback.freeRun.carId;

      return {
        ...fallback,
        ...parsed,
        selectedCarId: validCar,
        selectedTrackId: Math.min(TRACK_CATALOG.length - 1, Math.max(0, parsed.selectedTrackId ?? 0)),
        carColors: { ...fallback.carColors, ...(parsed.carColors ?? {}) },
        freeRun: {
          ...fallback.freeRun,
          ...parsedFree,
          carId: validFreeCar,
          trackId: Math.min(TRACK_CATALOG.length - 1, Math.max(0, parsedFree.trackId ?? 0)),
          upgrades: { ...EMPTY_UPGRADES, ...(parsedFree.upgrades ?? {}) },
        },
        endlessBestMeters: { ...(parsed.endlessBestMeters ?? {}) },
        ownedCarIds: Array.isArray(parsed.ownedCarIds) && parsed.ownedCarIds.length > 0
          ? Array.from(new Set(['hachi-ae86', ...parsed.ownedCarIds]))
          : fallback.ownedCarIds,
        carUpgrades: mergedUpgrades,
        completedMissionIds: Array.isArray(parsed.completedMissionIds) ? parsed.completedMissionIds : [],
        seenChapterIntros: Array.isArray(parsed.seenChapterIntros) ? parsed.seenChapterIntros : [],
        bestTimes: { ...(parsed.bestTimes ?? {}) },
        medals: { ...(parsed.medals ?? {}) },
        unlockedTrackIds: Array.isArray(parsed.unlockedTrackIds)
          ? Array.from(new Set([...fallback.unlockedTrackIds, ...parsed.unlockedTrackIds]))
          : fallback.unlockedTrackIds,
        input: { ...fallback.input, ...(parsed.input ?? {}) },
        prefs: { ...fallback.prefs, ...(parsed.prefs ?? {}) },
      };
    } catch {
      return fallback;
    }
  }

  saveProfile(): void {
    try {
      localStorage.setItem(PROFILE_KEY, JSON.stringify(this.profile));
    } catch {
      // Ignore storage quota errors
    }
  }

  isCarOwned(carId: string): boolean {
    return this.profile.ownedCarIds.includes(carId);
  }

  getCarUpgrades(carId: string): CarUpgradeState {
    if (!this.profile.carUpgrades[carId]) {
      this.profile.carUpgrades[carId] = { ...EMPTY_UPGRADES };
    }
    return this.profile.carUpgrades[carId];
  }

  buyCar(carId: string): boolean {
    const spec = getCarById(carId);
    if (this.isCarOwned(carId)) return true;
    if (this.profile.cash < spec.price) return false;
    this.profile.cash -= spec.price;
    this.profile.ownedCarIds.push(carId);
    this.profile.selectedCarId = carId;
    this.saveProfile();
    return true;
  }

  buyCarUpgrade(carId: string, axis: keyof CarUpgradeState): boolean {
    if (!this.isCarOwned(carId)) return false;
    const spec = getCarById(carId);
    const upg = this.getCarUpgrades(carId);
    const curLvl = upg[axis];
    if (curLvl >= 5) return false;
    const cost = getUpgradeCost(spec, curLvl);
    if (this.profile.cash < cost) return false;
    this.profile.cash -= cost;
    upg[axis] = curLvl + 1;
    this.saveProfile();
    return true;
  }

  isTrackUnlocked(trackId: number): boolean {
    if (this.profile.prefs.unlockAllTracks) return true;
    return this.profile.unlockedTrackIds.includes(trackId);
  }

  getCarColor(carId: string): string {
    return this.profile.carColors[carId] ?? CAR_CATALOG.find((c) => c.id === carId)?.defaultColor ?? '#f8f9fa';
  }

  setCarColor(carId: string, hex: string): void {
    this.profile.carColors[carId] = hex;
    this.saveProfile();
  }

  getBestTime(trackId: number): number | null {
    const v = this.profile.bestTimes[trackId];
    return typeof v === 'number' ? v : null;
  }

  getEndlessBestMeters(trackId: number): number {
    return this.profile.endlessBestMeters[trackId] ?? 0;
  }

  /** Record Endless Free Run distance & award Career Cash ($) for km driven + Near-Misses! */
  recordEndlessRun(trackId: number, distanceMeters: number, nearMissCount: number): {
    isNewRecord: boolean;
    bestMeters: number;
    earnedCash: number;
  } {
    const prevBest = this.getEndlessBestMeters(trackId);
    const cleanMeters = Math.max(0, Math.round(distanceMeters));
    const isNewRecord = cleanMeters > prevBest && cleanMeters >= 100;
    const bestMeters = Math.max(prevBest, cleanMeters);
    if (isNewRecord) {
      this.profile.endlessBestMeters[trackId] = bestMeters;
    }

    const earnedCash = Math.round((cleanMeters / 1000) * 260 + nearMissCount * 60 + (isNewRecord ? 350 : 0));
    if (earnedCash > 0) {
      this.profile.cash += earnedCash;
    }
    this.saveProfile();
    return { isNewRecord, bestMeters, earnedCash };
  }

  getMedal(trackId: number): MedalTier {
    return this.profile.medals[trackId] ?? 'none';
  }

  getMedalCounts(): { gold: number; silver: number; bronze: number; completed: number } {
    let gold = 0, silver = 0, bronze = 0, completed = 0;
    for (const m of Object.values(this.profile.medals)) {
      if (m === 'gold') gold++;
      else if (m === 'silver') silver++;
      else if (m === 'bronze') bronze++;
      else if (m === 'completed') completed++;
    }
    return { gold, silver, bronze, completed };
  }

  awardCrashHustleCash(progressPct: number, nearMissCount: number): number {
    if (progressPct < 20 && nearMissCount === 0) return 0;
    const earned = Math.round(progressPct * 4.5 + nearMissCount * 65);
    this.profile.cash += earned;
    this.saveProfile();
    return earned;
  }

  recordFinish(
    track: TrackDefinition,
    timeSec: number,
    nearMissCount: number,
    ghostData: GhostReplayData,
    careerMission: CareerMission | null
  ): {
    isNewPB: boolean;
    prevPB: number | null;
    earnedMedal: MedalTier;
    earnedCash: number;
    missionCleared: boolean;
    unlockedNewMission: boolean;
  } {
    const prevPB = this.getBestTime(track.id);
    const isNewPB = prevPB === null || timeSec < prevPB;

    if (isNewPB) {
      this.profile.bestTimes[track.id] = Number(timeSec.toFixed(3));
      this.saveGhost(track.id, ghostData);
    }

    const earnedMedal = evaluateMedal(track, timeSec);
    const prevMedal = this.getMedal(track.id);
    if (MEDAL_RANK[earnedMedal] > MEDAL_RANK[prevMedal]) {
      this.profile.medals[track.id] = earnedMedal;
    }

    const nextId = track.id + 1;
    if (nextId < TRACK_CATALOG.length && !this.profile.unlockedTrackIds.includes(nextId)) {
      this.profile.unlockedTrackIds.push(nextId);
    }

    let earnedCash = 480 + track.difficulty * 260 + nearMissCount * 65;
    if (earnedMedal === 'gold') earnedCash += 900;
    else if (earnedMedal === 'silver') earnedCash += 480;
    else if (earnedMedal === 'bronze') earnedCash += 220;

    let missionCleared = false;
    let unlockedNewMission = false;

    if (careerMission) {
      const beatTarget = timeSec <= careerMission.targetTimeSec;
      missionCleared = beatTarget || careerMission.id === 0;
      earnedCash = careerMission.baseRewardCash + nearMissCount * 90;
      if (beatTarget) {
        earnedCash += 600;
      }
      if (missionCleared && !this.profile.completedMissionIds.includes(careerMission.id)) {
        this.profile.completedMissionIds.push(careerMission.id);
        earnedCash += careerMission.firstClearBonusCash;

        const nextMissionId = Math.min(CAREER_MISSIONS.length - 1, careerMission.id + 1);
        if (nextMissionId > this.profile.unlockedCareerMissionId) {
          this.profile.unlockedCareerMissionId = nextMissionId;
          this.profile.activeCareerMissionId = nextMissionId;
          unlockedNewMission = true;
        }
        const nextBiome = CAREER_MISSIONS[nextMissionId].unlocksBiome;
        for (const t of TRACK_CATALOG) {
          if (t.biomeId === nextBiome && !this.profile.unlockedTrackIds.includes(t.id)) {
            this.profile.unlockedTrackIds.push(t.id);
          }
        }
      }
    }

    this.profile.cash += earnedCash;
    this.saveProfile();

    return {
      isNewPB,
      prevPB,
      earnedMedal,
      earnedCash,
      missionCleared,
      unlockedNewMission,
    };
  }

  saveGhost(trackId: number, ghost: GhostReplayData): void {
    try {
      localStorage.setItem(`${GHOST_PREFIX}${trackId}`, JSON.stringify(ghost));
    } catch {
      try {
        for (let i = 0; i < localStorage.length; i++) {
          const k = localStorage.key(i);
          if (k && k.startsWith(GHOST_PREFIX) && k !== `${GHOST_PREFIX}${trackId}`) {
            localStorage.removeItem(k);
            break;
          }
        }
        localStorage.setItem(`${GHOST_PREFIX}${trackId}`, JSON.stringify(ghost));
      } catch {
        // Ignore
      }
    }
  }

  loadGhost(trackId: number): GhostReplayData | null {
    try {
      const raw = localStorage.getItem(`${GHOST_PREFIX}${trackId}`);
      if (!raw) return null;
      return JSON.parse(raw) as GhostReplayData;
    } catch {
      return null;
    }
  }
}

export function formatCash(amount: number): string {
  return `$${Math.round(amount).toLocaleString('en-US')}`;
}

export function formatRaceTime(sec: number): string {
  const safe = Math.max(0, sec);
  const mins = Math.floor(safe / 60);
  const rem = safe - mins * 60;
  const whole = Math.floor(rem);
  const ms = Math.floor((rem - whole) * 1000 + 0.5);
  if (ms >= 1000) {
    return formatRaceTime(safe + 0.0005);
  }
  const mm = String(mins).padStart(2, '0');
  const ss = String(whole).padStart(2, '0');
  const mmm = String(ms).padStart(3, '0');
  return `${mm}:${ss}.${mmm}`;
}

export function formatSignedDelta(deltaSec: number): string {
  const sign = deltaSec <= 0 ? '-' : '+';
  return `${sign}${Math.abs(deltaSec).toFixed(2)}s`;
}
