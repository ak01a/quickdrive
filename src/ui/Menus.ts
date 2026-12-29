/**
 * Enhanced Motorsport / JDM Cyber-Arcade UI Menus (Quickdrive v3):
 * - Endless Free Run Studio (Select any Car, tune 0-5 Upgrades, Map, Time of Day, & Traffic Intensity!)
 * - Continuous Press-and-Hold "HOLD TO REV" button with live 60 FPS RPM Limiter Bar
 * - Story Career Campaign ("Midnight Syndicate: Highway Zero") + Dealership & Upgrades
 * - 2-Player Local Split-Screen Duel (WASD vs. Arrow Keys)
 * - 12 Creative Worlds & 60 Multi-Lane Tracks
 */

import {
  CAR_CATALOG,
  CAR_PAINT_SWATCHES,
  type CarUpgradeState,
  getCarById,
  getUpgradeCost,
  getUpgradedCarStats,
} from '../entities/CarCatalog.js';
import { type LobbyPlayerSummary, type MultiplayerClient } from '../network/MultiplayerClient.js';
import {
  BIOME_THEMES,
  type BiomeId,
  type TimeOfDayPreset,
  getBiomeTheme,
} from '../world/BiomeThemes.js';
import {
  TRACK_CATALOG,
  type TrackDefinition,
  type TrafficIntensityPreset,
  getTrackById,
  getTracksByBiome,
} from '../world/TrackCatalog.js';
import {
  CAREER_CHAPTERS,
  CAREER_MISSIONS,
  getCareerChapter,
  getCareerMission,
} from './CareerData.js';
import {
  CareerSceneAnimator,
  StoryTypewriter,
  buildEqualizerBarsHtml,
  getSpeakerAvatarId,
  renderChapterCutsceneModalHtml,
  renderCharacterAvatarSvg,
} from './CareerStoryStage.js';
import { GarageShowroom3D } from './GarageShowroom3D.js';
import {
  type MedalTier,
  type Persistence,
  formatCash,
  formatRaceTime,
  formatSignedDelta,
} from './Persistence.js';

export type UIMenuScreen =
  | 'none'
  | 'main'
  | 'freerun'
  | 'career'
  | 'tracks'
  | 'garage'
  | 'split_setup'
  | 'multiplayer'
  | 'settings'
  | 'pause'
  | 'crashed'
  | 'finished'
  | 'split_finished';

export interface FinishSummary {
  track: TrackDefinition;
  finalTimeSec: number;
  prevPB: number | null;
  isNewPB: boolean;
  earnedMedal: MedalTier;
  earnedCash: number;
  careerMissionTitle: string | null;
  careerMissionCleared: boolean;
  peakSpeedKmh: number;
  nearMissCount: number;
  isMultiplayer: boolean;
  standings: LobbyPlayerSummary[];
}

export interface SplitFinishSummary {
  track: TrackDefinition;
  winner: 'p1' | 'p2' | 'draw';
  p1Finished: boolean;
  p2Finished: boolean;
  p1TimeSec: number;
  p2TimeSec: number;
  p1Pct: number;
  p2Pct: number;
  p1SpeedPeak: number;
  p2SpeedPeak: number;
}

export interface CrashSummary {
  progressPct: number;
  distanceMeters: number;
  bestEndlessMeters: number;
  isNewEndlessRecord: boolean;
  isEndless: boolean;
  speedAtImpactKmh: number;
  reason: 'traffic' | 'barrier';
  consolationCash: number;
  isCareer: boolean;
  isMultiplayer: boolean;
  hasSurvivors: boolean;
}

export interface MenuCallbacks {
  onStartEndlessFreeRun: () => void;
  onStartSprintTrack: (trackId: number) => void;
  onStartCareerMission: (missionId: number) => void;
  onStartSplitScreenDuel: (trackId: number) => void;
  onStartMultiplayerRace: (trackId: number) => void;
  onInstantRestart: () => void;
  onNextTrackOrMission: () => void;
  onResumeGame: () => void;
  onReturnMainMenu: () => void;
  onCarEquipped: (carId: string, colorHex: string) => void;
  onHoldRevStart: (carId: string) => void;
  onHoldRevStop: () => void;
  onCarPurchasedOrUpgraded: (carId: string) => void;
  onPreviewWorldChanged: (trackId: number, timeOfDay?: TimeOfDayPreset) => void;
  onSettingsChanged: () => void;
  onEnterRideAlongNow: () => void;
  onStoryVoiceBlip?: (pitchHz: number) => void;
  onStoryCutsceneWhoosh?: () => void;
  onSpeakStoryLine?: (text: string, characterId: string, onEnd?: () => void) => void;
  onStopStoryVoice?: () => void;
}

function sliderFillStyle(val: number, min: number, max: number): string {
  const pct = Math.max(0, Math.min(100, ((val - min) / Math.max(1e-6, max - min)) * 100));
  return `--fill:${pct.toFixed(1)}%`;
}

function renderTrafficIntensityPills(
  active: TrafficIntensityPreset,
  idPrefix: string = 'traf',
  includeEmpty: boolean = false
): string {
  const opts: { key: TrafficIntensityPreset; label: string }[] = [
    ...(includeEmpty ? [{ key: 'empty' as TrafficIntensityPreset, label: 'EMPTY' }] : []),
    { key: 'light', label: 'LIGHT' },
    { key: 'normal', label: 'NORMAL' },
    { key: 'heavy', label: 'HEAVY' },
    { key: 'extreme', label: 'EXTREME' },
  ];
  return `
    <div class="seg-pills" id="${idPrefix}-pills">
      ${opts.map((o) => `
        <button type="button" class="seg-pill ${o.key === active ? 'active' : ''}" data-intensity="${o.key}">
          ${o.label}
        </button>
      `).join('')}
    </div>
  `;
}

function renderTimeOfDayPills(active: TimeOfDayPreset, idPrefix: string = 'tod'): string {
  const opts: { key: TimeOfDayPreset; label: string }[] = [
    { key: 'default', label: 'SIGNATURE' },
    { key: 'dawn', label: '🌅 DAWN' },
    { key: 'day', label: '☀ DAY' },
    { key: 'sunset', label: '🌇 SUNSET' },
    { key: 'night', label: '🌙 NIGHT' },
  ];
  return `
    <div class="seg-pills" id="${idPrefix}-pills">
      ${opts.map((o) => `
        <button type="button" class="seg-pill ${o.key === active ? 'active' : ''}" data-tod="${o.key}">
          ${o.label}
        </button>
      `).join('')}
    </div>
  `;
}

export class Menus {
  currentScreen: UIMenuScreen = 'main';
  private activeBiomeFilter: BiomeId = 'haruna_touge';
  private activeChapterTab = 0;
  private garagePreviewCarId = 'hachi-ae86';
  private garageReturnScreen: UIMenuScreen = 'main';

  // Animated Career Story Stage, Cutscene Theater & 3D Garage Showroom controllers
  private hubSceneAnim: CareerSceneAnimator | null = null;
  private cutsceneAnim: CareerSceneAnimator | null = null;
  private hubTypewriter = new StoryTypewriter();
  private cutsceneTypewriter = new StoryTypewriter();
  private careerStoryFeedMode: 'chapter' | 'mission' = 'chapter';
  private showroom3D: GarageShowroom3D | null = null;

  getShowroom3D(): GarageShowroom3D {
    if (!this.showroom3D) {
      this.showroom3D = new GarageShowroom3D();
    }
    return this.showroom3D;
  }

  private readonly root: HTMLElement;
  private readonly persistence: Persistence;
  private readonly mp: MultiplayerClient;
  private readonly cb: MenuCallbacks;

  constructor(
    container: HTMLElement,
    persistence: Persistence,
    mp: MultiplayerClient,
    cb: MenuCallbacks
  ) {
    this.persistence = persistence;
    this.mp = mp;
    this.cb = cb;

    this.root = document.createElement('div');
    this.root.id = 'qd-menus';
    this.root.className = 'qd-menus';
    container.appendChild(this.root);

    // Ensure releasing mouse/touch anywhere always releases Hold-to-Rev cleanly!
    window.addEventListener('pointerup', () => this.cb.onHoldRevStop());
    window.addEventListener('pointercancel', () => this.cb.onHoldRevStop());
    window.addEventListener('blur', () => this.cb.onHoldRevStop());

    const curTrack = getTrackById(this.persistence.profile.selectedTrackId);
    this.activeBiomeFilter = curTrack.biomeId;
    this.garagePreviewCarId = this.persistence.profile.selectedCarId;
    this.activeChapterTab = getCareerMission(this.persistence.profile.activeCareerMissionId).chapterIndex;
    this.showScreen('main');
  }

  /** Update live 60 FPS tachometer bar & 3D showroom torque vibration while holding Rev! */
  updateLiveRevMeter(active: boolean, rpm: number, rpmNorm: number): void {
    this.showroom3D?.setRevState(active, rpmNorm);
    const fill = this.root.querySelector('#live-rev-fill') as HTMLElement | null;
    const label = this.root.querySelector('#live-rev-rpm') as HTMLElement | null;
    if (!fill || !label) return;

    const pct = active ? Math.round(rpmNorm * 100) : 0;
    fill.style.width = `${pct}%`;
    fill.classList.toggle('redline', rpmNorm >= 0.90);
    label.textContent = active ? `${Math.round(rpm).toLocaleString()} RPM` : 'IDLE';
  }

  private bindHoldRevButton(carId: string): void {
    const revBtn = this.root.querySelector('#btn-rev-sound') as HTMLElement | null;
    if (!revBtn) return;

    revBtn.addEventListener('pointerdown', (e) => {
      e.preventDefault();
      revBtn.classList.add('rev-active');
      this.cb.onHoldRevStart(carId);
    });

    const release = (): void => {
      revBtn.classList.remove('rev-active');
      this.cb.onHoldRevStop();
    };
    revBtn.addEventListener('pointerup', release);
    revBtn.addEventListener('pointerleave', release);
    revBtn.addEventListener('pointercancel', release);
  }

  private disposeStoryAnimations(): void {
    this.hubSceneAnim?.dispose();
    this.hubSceneAnim = null;
    this.cutsceneAnim?.dispose();
    this.cutsceneAnim = null;
    this.hubTypewriter.stop();
    this.cutsceneTypewriter.stop();
    this.cb.onStopStoryVoice?.();
  }

  showScreen(
    screen: UIMenuScreen,
    extra?: FinishSummary | CrashSummary | SplitFinishSummary
  ): void {
    this.cb.onHoldRevStop();
    this.disposeStoryAnimations();
    if (screen !== 'garage') {
      this.showroom3D?.pause();
    }
    this.currentScreen = screen;
    if (screen === 'none') {
      this.root.innerHTML = '';
      this.root.classList.add('hidden');
      return;
    }

    this.root.classList.remove('hidden');

    switch (screen) {
      case 'main':
        this.renderMainMenu();
        break;
      case 'freerun':
        this.renderFreeRunStudio();
        break;
      case 'career':
        this.renderCareerMode();
        break;
      case 'tracks':
        this.renderTrackSelect();
        break;
      case 'garage':
        this.renderGarage();
        break;
      case 'split_setup':
        this.renderSplitSetup();
        break;
      case 'multiplayer':
        this.renderMultiplayerLobby();
        break;
      case 'settings':
        this.renderSettings();
        break;
      case 'pause':
        this.renderPauseMenu();
        break;
      case 'crashed':
        this.renderCrashOverlay(extra as CrashSummary);
        break;
      case 'finished':
        this.renderFinishScreen(extra as FinishSummary);
        break;
      case 'split_finished':
        this.renderSplitFinishScreen(extra as SplitFinishSummary);
        break;
    }
  }

  refreshMultiplayerIfOpen(): void {
    if (this.currentScreen === 'multiplayer') {
      this.renderMultiplayerLobby();
    }
  }

  private renderMainMenu(): void {
    const prof = this.persistence.profile;
    const frTrack = getTrackById(prof.freeRun.trackId);
    const frBiome = getBiomeTheme(frTrack.biomeId);
    const frCar = getCarById(prof.freeRun.carId);
    const frStats = getUpgradedCarStats(frCar, prof.freeRun.upgrades);

    const careerCar = getCarById(prof.selectedCarId);
    const careerStats = getUpgradedCarStats(careerCar, this.persistence.getCarUpgrades(careerCar.id));
    const medals = this.persistence.getMedalCounts();
    const curMission = getCareerMission(prof.activeCareerMissionId);
    const curChap = getCareerChapter(curMission.chapterIndex);
    const bestEndlessKm = (this.persistence.getEndlessBestMeters(frTrack.id) / 1000).toFixed(2);

    this.root.innerHTML = `
      <div class="menu-shell main-menu-layout">
        <div class="brand-hero">
          <div class="brand-top-row">
            <div>
              <div class="brand-kicker">AUTHENTIC JDM & EXOTIC HIGHWAY SIM-ARCADE</div>
              <h1 class="brand-title">QUICK<span>DRIVE</span></h1>
            </div>
            <div class="hero-telemetry-pills">
              <div class="active-car-chip">
                <span class="color-dot" style="background:${this.persistence.getCarColor(careerCar.id)}"></span>
                <div>
                  <span class="wallet-lbl">EQUIPPED RIDE</span>
                  <strong>${careerCar.name} · ${careerStats.topSpeedKmh} km/h</strong>
                </div>
              </div>
              <div class="cash-wallet-pill">
                <span class="wallet-lbl">BANKROLL</span>
                <strong>${formatCash(prof.cash)}</strong>
              </div>
            </div>
          </div>

          <div class="brand-medals">
            <span class="m-pill m-gold">★ ${medals.gold} GOLD</span>
            <span class="m-pill m-silver">★ ${medals.silver} SILVER</span>
            <span class="m-pill m-bronze">★ ${medals.bronze} BRONZE</span>
            <span class="m-pill m-total">📖 CAREER ${prof.completedMissionIds.length} / ${CAREER_MISSIONS.length}</span>
            <span class="m-pill">🏍 9 CARS + 4 SUPERBIKES</span>
            <span class="m-pill">🌏 12 WORLDS</span>
          </div>
        </div>

        <div class="main-grid">
          <div class="menu-nav-card">
            <button type="button" class="nav-btn primary-cta" id="btn-career">
              <div class="nav-btn-row">
                <span class="btn-main">📖 CAREER STORY CAMPAIGN</span>
                <span class="nav-tag">CH ${curChap.index + 1}</span>
              </div>
              <span class="btn-sub">${curChap.title} · Mission ${curMission.id + 1}: ${curMission.title}</span>
            </button>

            <button type="button" class="nav-btn freerun-cta" id="btn-freerun">
              <div class="nav-btn-row">
                <span class="btn-main">♾ ENDLESS FREE RUN</span>
                <span class="nav-tag gold">CARS & BIKES</span>
              </div>
              <span class="btn-sub">Choose Any Car or Bike, Dealership Upgrades, World, Time of Day & Traffic</span>
            </button>

            <button type="button" class="nav-btn" id="btn-garage">
              <div class="nav-btn-row">
                <span class="btn-main">🏎 DEALERSHIP & TUNING GARAGE</span>
                <span class="nav-tag">${prof.ownedCarIds.length}/${CAR_CATALOG.length}</span>
              </div>
              <span class="btn-sub">Buy Cars & Superbikes · Hold-to-Rev 48kHz Exhaust · Upgrade Parts</span>
            </button>

            <button type="button" class="nav-btn" id="btn-split">
              <div class="nav-btn-row">
                <span class="btn-main">👥 2-PLAYER SPLIT-SCREEN</span>
                <span class="nav-tag">WASD vs ARROWS</span>
              </div>
              <span class="btn-sub">Side-by-side dual viewport head-to-head race on one keyboard</span>
            </button>

            <div class="nav-dual-row">
              <button type="button" class="nav-btn compact-nav" id="btn-tracks">
                <span class="btn-main">🛣 60 SPRINT TRACKS</span>
                <span class="btn-sub">Time Trials & Ghosts</span>
              </button>
              <button type="button" class="nav-btn compact-nav" id="btn-mp">
                <span class="btn-main">🌐 12P ONLINE</span>
                <span class="btn-sub">Ride-Along Spectate</span>
              </button>
              <button type="button" class="nav-btn compact-nav" id="btn-settings">
                <span class="btn-main">⚙ SETTINGS</span>
                <span class="btn-sub">Audio & Input</span>
              </button>
            </div>
          </div>

          <div class="stage-summary-card" style="--accent: ${frBiome.accentHex}">
            <div>
              <div class="summary-badge">ENDLESS FREE RUN PRESET · ${frBiome.name.toUpperCase()}</div>
              <h2>${frCar.name}</h2>
              <p class="summary-desc">${frCar.engineLabel} · ${frBiome.subtitle}</p>
            </div>

            <div class="summary-stats">
              <div><label>TUNED TOP SPEED</label><strong>${frStats.topSpeedKmh} km/h (+${Math.round(frStats.nitroBoostKmh)})</strong></div>
              <div><label>TIME OF DAY</label><strong>${prof.freeRun.timeOfDay.toUpperCase()}</strong></div>
              <div><label>TRAFFIC DENSITY</label><strong>${prof.freeRun.trafficIntensity.toUpperCase()} (${frTrack.laneCount}L)</strong></div>
              <div><label>ENDLESS RECORD</label><strong>${bestEndlessKm} km</strong></div>
            </div>

            <button type="button" class="primary-btn full-w" id="btn-instant-endless">
              ▶ QUICK LAUNCH ENDLESS RUN
            </button>

            <div class="controls-mini-legend">
              <span><kbd>W/A/S/D</kbd> Drive</span>
              <span><kbd>SPACE</kbd> Nitro</span>
              <span><kbd>C</kbd> Cockpit/Chase</span>
              <span><kbd>L</kbd> Lights</span>
              <span><kbd>R</kbd> Instant Restart</span>
            </div>
          </div>
        </div>
      </div>
    `;

    this.root.querySelector('#btn-career')!.addEventListener('click', () => {
      this.activeChapterTab = getCareerMission(prof.activeCareerMissionId).chapterIndex;
      this.showScreen('career');
    });
    this.root.querySelector('#btn-freerun')!.addEventListener('click', () => {
      this.showScreen('freerun');
    });
    this.root.querySelector('#btn-instant-endless')!.addEventListener('click', () => {
      this.mp.leaveMultiplayer();
      this.cb.onStartEndlessFreeRun();
    });
    this.root.querySelector('#btn-garage')!.addEventListener('click', () => {
      this.garagePreviewCarId = prof.selectedCarId;
      this.garageReturnScreen = 'main';
      this.showScreen('garage');
    });
    this.root.querySelector('#btn-split')!.addEventListener('click', () => {
      this.showScreen('split_setup');
    });
    this.root.querySelector('#btn-tracks')!.addEventListener('click', () => this.showScreen('tracks'));
    this.root.querySelector('#btn-mp')!.addEventListener('click', () => {
      if (!this.mp.enabled) {
        this.mp.playerName = prof.playerName;
        this.mp.botFillCount = prof.botFillCount;
        this.mp.connectRoom(prof.roomCode);
      }
      this.showScreen('multiplayer');
    });
    this.root.querySelector('#btn-settings')!.addEventListener('click', () => this.showScreen('settings'));
  }

  /**
   * Dedicated Endless Free Run Studio!
   * Customize Car, 0-5 Upgrade Levels, World/Map, Time of Day, & Traffic Intensity,
   * plus Press-and-Hold 48kHz Engine Rev Testing!
   */
  private renderFreeRunStudio(): void {
    const prof = this.persistence.profile;
    const fr = prof.freeRun;
    const car = getCarById(fr.carId);
    const stats = getUpgradedCarStats(car, fr.upgrades);
    const track = getTrackById(fr.trackId);
    const biome = getBiomeTheme(track.biomeId);
    const bestKm = (this.persistence.getEndlessBestMeters(track.id) / 1000).toFixed(2);

    const carsGroup = CAR_CATALOG.filter((c) => c.vehicleType === 'car').map((c) => {
      const sel = c.id === fr.carId ? 'selected' : '';
      return `<option value="${c.id}" ${sel}>🏎 ${c.name} — ${c.topSpeedKmh} km/h (${c.engineLabel})</option>`;
    }).join('');
    const bikesGroup = CAR_CATALOG.filter((c) => c.vehicleType === 'bike').map((c) => {
      const sel = c.id === fr.carId ? 'selected' : '';
      return `<option value="${c.id}" ${sel}>🏍 ${c.name} — ${c.topSpeedKmh} km/h (${c.engineLabel})</option>`;
    }).join('');
    const carOptions = `
      <optgroup label="🏎 JDM, ROTARY & EXOTIC CARS (9)">${carsGroup}</optgroup>
      <optgroup label="🏍 SUPERBIKES — REAL COUNTER-STEER & LEAN PHYSICS (4)">${bikesGroup}</optgroup>
    `;

    const worldOptions = BIOME_THEMES.map((b) => {
      const sel = b.id === biome.id ? 'selected' : '';
      return `<option value="${b.id}" ${sel}>W${String(b.index + 1).padStart(2, '0')} · ${b.name}</option>`;
    }).join('');

    const mapTracks = getTracksByBiome(biome.id);
    const trackOptions = mapTracks.map((t) => {
      const sel = t.id === track.id ? 'selected' : '';
      const shapeLbl = t.isStraight ? '📏 Straightaway' : '🌀 Twists & Turns';
      return `<option value="${t.id}" ${sel}>${t.name} (${t.laneCount}L · ${shapeLbl} · ${t.twoWay ? '2-Way' : '1-Way'})</option>`;
    }).join('');

    const swatchesHtml = CAR_PAINT_SWATCHES.map((hex) => {
      const sel = hex.toLowerCase() === fr.colorHex.toLowerCase() ? 'selected' : '';
      return `<button type="button" class="paint-swatch ${sel}" data-hex="${hex}" style="background:${hex}"></button>`;
    }).join('');

    const renderFreeRunDealershipUpgradeRow = (
      axis: keyof CarUpgradeState,
      label: string,
      benefit: string
    ): string => {
      const lvl = fr.upgrades[axis];
      const maxed = lvl >= 5;
      const pips = Array.from({ length: 5 }, (_, i) =>
        `<span class="u-pip clickable ${i < lvl ? 'filled' : ''}" data-fr-pip="${axis}" data-lvl="${i + 1}" title="Set Stage ${i + 1}"></span>`
      ).join('');
      return `
        <div class="upg-row">
          <div class="upg-info">
            <div class="upg-title">${label} <small>${benefit}</small></div>
            <div class="upg-pips">${pips}</div>
          </div>
          <div class="upg-btn-pair">
            <button type="button" class="upg-step-btn" data-fr-upg-dec="${axis}" ${lvl <= 0 ? 'disabled' : ''} title="Lower Stage">−</button>
            <button type="button" class="upg-btn ${!maxed ? 'ready' : ''}" data-fr-upg-inc="${axis}" ${maxed ? 'disabled' : ''}>
              ${maxed ? 'MAXED' : `+ STAGE ${lvl + 1}`}
            </button>
          </div>
        </div>
      `;
    };

    this.root.innerHTML = `
      <div class="menu-shell panel-wide">
        <div class="panel-header">
          <div>
            <div class="panel-kicker">INFINITE STREAMING HIGHWAY · FULL CUSTOM SANDBOX</div>
            <h2>♾ ENDLESS FREE RUN STUDIO</h2>
          </div>
          <button type="button" class="sec-btn" id="btn-fr-back">← MAIN MENU</button>
        </div>

        <div class="freerun-grid">
          <!-- Left Column: Car, Custom Upgrades & Hold-to-Rev Sound Check -->
          <div class="set-group">
            <h3>1. VEHICLE, UPGRADES & EXHAUST SOUND CHECK</h3>
            <div class="mp-field">
              <label>SELECT ANY CAR OR SUPERBIKE (ALL ${CAR_CATALOG.length} UNLOCKED IN FREE RUN)</label>
              <select id="sel-fr-car" class="modern-select">${carOptions}</select>
            </div>

            <div class="rev-box">
              <button type="button" class="rev-hold-btn" id="btn-rev-sound">
                🔊 HOLD TO REV ENGINE
              </button>
              <div class="rev-meter-col">
                <div class="rev-meter-top">
                  <span>${car.vehicleType === 'bike' ? '🏍' : '🏎'} ${car.engineLabel}</span>
                  <strong id="live-rev-rpm">IDLE</strong>
                </div>
                <div class="rev-meter-bar">
                  <div class="rev-meter-fill" id="live-rev-fill"></div>
                </div>
              </div>
            </div>

            <div class="fr-stats-strip">
              <div><label>TOP SPEED</label><strong>${stats.topSpeedKmh} km/h</strong></div>
              <div><label>WITH NITRO</label><strong>${Math.round(stats.topSpeedKmh + stats.nitroBoostKmh)} km/h</strong></div>
              <div><label>GEARBOX</label><strong>${car.gears}-SPEED</strong></div>
              <div><label>REDLINE</label><strong>${car.redlineRpm.toLocaleString()}</strong></div>
            </div>

            <div class="upgrades-panel" id="fr-dealership-upgrades">
              <div class="upg-header-row">
                <label class="sec-label" style="margin:0">PERFORMANCE UPGRADES</label>
                <div class="upg-quick-btns">
                  <button type="button" class="upg-mini-btn" id="btn-fr-upg-stock">STOCK</button>
                  <button type="button" class="upg-mini-btn ready" id="btn-fr-upg-max">MAX ALL</button>
                </div>
              </div>
              ${renderFreeRunDealershipUpgradeRow('engine', 'Engine Tune', '+6 km/h Top Speed')}
              ${renderFreeRunDealershipUpgradeRow('turbo', 'Turbo & Gearbox', '+Accel & Faster Shifts')}
              ${renderFreeRunDealershipUpgradeRow('handling', car.vehicleType === 'bike' ? 'Öhlins Forks & Slicks' : 'Coilovers & Tires', car.vehicleType === 'bike' ? '+Lean Flick & Grip' : '+Turn Grip')}
              ${renderFreeRunDealershipUpgradeRow('brakes', car.vehicleType === 'bike' ? 'Brembo Radial Brakes' : 'Carbon-Ceramic Brakes', '+Stopping Power')}
              ${renderFreeRunDealershipUpgradeRow('nitro', 'Nitrous System', '+Boost Capacity')}
            </div>

            <div class="swatch-row">
              <span class="field-lbl" style="margin-right:6px">PAINT:</span>
              ${swatchesHtml}
              <input type="color" id="inp-fr-color" value="${fr.colorHex}" />
            </div>
          </div>

          <!-- Right Column: World, Road Layout, Time of Day & Traffic Intensity -->
          <div class="set-group">
            <h3>2. WORLD, TIME OF DAY & TRAFFIC DENSITY</h3>

            <div class="mp-field">
              <label>CREATIVE WORLD (12 ARCHITECTURAL BIOMES)</label>
              <select id="sel-fr-world" class="modern-select">${worldOptions}</select>
            </div>

            <div class="mp-field">
              <label>HIGHWAY LAYOUT (MINIMUM 3 LANES)</label>
              <select id="sel-fr-track" class="modern-select">${trackOptions}</select>
            </div>

            <div class="world-preview-card" style="--accent:${biome.accentHex}">
              <div class="summary-badge">${biome.name.toUpperCase()} · RECORD: ${bestKm} KM</div>
              <p class="summary-desc">${biome.subtitle}</p>
            </div>

            <div class="mp-field">
              <label>TIME OF DAY LIGHTING</label>
              ${renderTimeOfDayPills(fr.timeOfDay, 'fr-tod')}
            </div>

            <div class="mp-field">
              <label>TRAFFIC INTENSITY</label>
              ${renderTrafficIntensityPills(fr.trafficIntensity, 'fr-traf', true)}
            </div>

            <button type="button" class="primary-btn full-w launch-big-btn" id="btn-fr-launch">
              ▶ LAUNCH ENDLESS FREE RUN
            </button>
          </div>
        </div>
      </div>
    `;

    // Mount interactive 60 FPS 3D Showroom Turntable for the selected Car or Superbike!
    const srSlot = this.root.querySelector('#garage-showroom-slot') as HTMLElement | null;
    if (srSlot) {
      this.getShowroom3D().mountInto(srSlot, car.id, currentHex);
    }

    this.root.querySelectorAll('[data-sr-cam]').forEach((btn) => {
      btn.addEventListener('click', () => {
        const preset = btn.getAttribute('data-sr-cam') as 'front34' | 'side' | 'rear' | 'spin';
        this.getShowroom3D().setAnglePreset(preset);
      });
    });

    this.bindHoldRevButton(car.id);

    this.root.querySelector('#btn-fr-back')!.addEventListener('click', () => {
      // Restore default biome time-of-day on return
      this.cb.onPreviewWorldChanged(prof.selectedTrackId, 'default');
      this.showScreen('main');
    });

    this.root.querySelector('#sel-fr-car')!.addEventListener('change', (e) => {
      const newCarId = (e.target as HTMLSelectElement).value || CAR_CATALOG[0].id;
      fr.carId = newCarId;
      fr.colorHex = this.persistence.getCarColor(newCarId);
      this.persistence.saveProfile();
      this.renderFreeRunStudio();
    });

    this.root.querySelectorAll('[data-fr-upg-inc]').forEach((btn) => {
      btn.addEventListener('click', () => {
        const axis = btn.getAttribute('data-fr-upg-inc') as keyof CarUpgradeState;
        fr.upgrades[axis] = Math.min(5, fr.upgrades[axis] + 1);
        this.persistence.saveProfile();
        this.cb.onCarPurchasedOrUpgraded(fr.carId);
        this.renderFreeRunStudio();
      });
    });

    this.root.querySelectorAll('[data-fr-upg-dec]').forEach((btn) => {
      btn.addEventListener('click', () => {
        const axis = btn.getAttribute('data-fr-upg-dec') as keyof CarUpgradeState;
        fr.upgrades[axis] = Math.max(0, fr.upgrades[axis] - 1);
        this.persistence.saveProfile();
        this.renderFreeRunStudio();
      });
    });

    this.root.querySelectorAll('[data-fr-pip]').forEach((pip) => {
      pip.addEventListener('click', () => {
        const axis = pip.getAttribute('data-fr-pip') as keyof CarUpgradeState;
        const lvl = Number(pip.getAttribute('data-lvl'));
        fr.upgrades[axis] = fr.upgrades[axis] === lvl ? lvl - 1 : lvl;
        this.persistence.saveProfile();
        this.renderFreeRunStudio();
      });
    });

    this.root.querySelector('#btn-fr-upg-stock')?.addEventListener('click', () => {
      fr.upgrades = { engine: 0, turbo: 0, handling: 0, brakes: 0, nitro: 0 };
      this.persistence.saveProfile();
      this.renderFreeRunStudio();
    });

    this.root.querySelector('#btn-fr-upg-max')?.addEventListener('click', () => {
      fr.upgrades = { engine: 5, turbo: 5, handling: 5, brakes: 5, nitro: 5 };
      this.persistence.saveProfile();
      this.cb.onCarPurchasedOrUpgraded(fr.carId);
      this.renderFreeRunStudio();
    });

    this.root.querySelectorAll('.paint-swatch').forEach((sw) => {
      sw.addEventListener('click', () => {
        fr.colorHex = sw.getAttribute('data-hex')!;
        this.persistence.saveProfile();
        this.renderFreeRunStudio();
      });
    });

    const colInp = this.root.querySelector('#inp-fr-color') as HTMLInputElement;
    colInp.addEventListener('input', () => {
      fr.colorHex = colInp.value;
      this.persistence.saveProfile();
    });

    this.root.querySelector('#sel-fr-world')!.addEventListener('change', (e) => {
      const bId = (e.target as HTMLSelectElement).value as BiomeId;
      const firstTrack = getTracksByBiome(bId)[0];
      if (firstTrack) {
        fr.trackId = firstTrack.id;
        this.persistence.saveProfile();
        this.cb.onPreviewWorldChanged(fr.trackId, fr.timeOfDay);
        this.renderFreeRunStudio();
      }
    });

    this.root.querySelector('#sel-fr-track')!.addEventListener('change', (e) => {
      fr.trackId = Number((e.target as HTMLSelectElement).value);
      this.persistence.saveProfile();
      this.cb.onPreviewWorldChanged(fr.trackId, fr.timeOfDay);
      this.renderFreeRunStudio();
    });

    this.root.querySelectorAll('#fr-tod-pills .seg-pill').forEach((btn) => {
      btn.addEventListener('click', () => {
        fr.timeOfDay = btn.getAttribute('data-tod') as TimeOfDayPreset;
        this.persistence.saveProfile();
        this.cb.onPreviewWorldChanged(fr.trackId, fr.timeOfDay);
        this.renderFreeRunStudio();
      });
    });

    this.root.querySelectorAll('#fr-traf-pills .seg-pill').forEach((btn) => {
      btn.addEventListener('click', () => {
        fr.trafficIntensity = btn.getAttribute('data-intensity') as TrafficIntensityPreset;
        this.persistence.saveProfile();
        this.renderFreeRunStudio();
      });
    });

    this.root.querySelector('#btn-fr-launch')!.addEventListener('click', () => {
      this.mp.leaveMultiplayer();
      this.cb.onStartEndlessFreeRun();
    });
  }

  private bindIntensityPills(prefix: string, onAfterChange?: () => void): void {
    const wrap = this.root.querySelector(`#${prefix}-pills`);
    if (!wrap) return;
    wrap.querySelectorAll('.seg-pill').forEach((btn) => {
      btn.addEventListener('click', () => {
        const val = btn.getAttribute('data-intensity') as TrafficIntensityPreset;
        this.persistence.profile.prefs.trafficIntensity = val;
        this.persistence.saveProfile();
        this.cb.onSettingsChanged();
        onAfterChange?.();
      });
    });
  }

  private renderCareerMode(): void {
    const prof = this.persistence.profile;
    const maxUnlockedChap = getCareerMission(prof.unlockedCareerMissionId).chapterIndex;
    const chap = getCareerChapter(this.activeChapterTab);
    const chapMissions = CAREER_MISSIONS.filter((m) => m.chapterIndex === chap.index);

    if (!this.persistence.isCarOwned(prof.selectedCarId)) {
      prof.selectedCarId = prof.ownedCarIds[0] ?? 'hachi-ae86';
      this.persistence.saveProfile();
      this.cb.onCarEquipped(prof.selectedCarId, this.persistence.getCarColor(prof.selectedCarId));
    }

    const activeCar = getCarById(prof.selectedCarId);
    const activeStats = getUpgradedCarStats(activeCar, this.persistence.getCarUpgrades(activeCar.id));

    const chapterTabsHtml = CAREER_CHAPTERS.map((c) => {
      const locked = c.index > maxUnlockedChap;
      const active = c.index === chap.index ? 'active' : '';
      return `
        <button type="button" class="biome-tab ${active} ${locked ? 'locked' : ''}" data-chap="${c.index}" style="--bcol:${c.accentHex}">
          <span class="b-num">CH ${c.index + 1}</span>
          <span class="b-name">${c.characterBadge}</span>
        </button>
      `;
    }).join('');

    const missionsHtml = chapMissions.map((m) => {
      const unlocked = m.id <= prof.unlockedCareerMissionId;
      const cleared = prof.completedMissionIds.includes(m.id);
      const selected = m.id === prof.activeCareerMissionId;
      const track = getTrackById(m.trackId);
      const world = getBiomeTheme(track.biomeId);
      const roadKind = track.isStraight ? '📏 Straight' : '🌀 Curves';

      return `
        <div class="career-mission-card ${selected ? 'selected' : ''} ${unlocked ? '' : 'locked'}" data-mid="${m.id}">
          <div class="cm-top">
            <span class="cm-num">MISSION ${m.id + 1}</span>
            <span class="cm-status ${cleared ? 'cleared' : ''}">${cleared ? '✓ COMPLETED' : (unlocked ? 'AVAILABLE' : '🔒 LOCKED')}</span>
          </div>
          <h3>${m.title}</h3>
          <div class="cm-world" style="color:${world.accentHex}">${world.name} · ${track.name} (${track.laneCount}L · ${roadKind})</div>
          <p class="cm-brief">"${m.briefing}" — <em>${m.speaker}</em></p>
          <div class="cm-rewards">
            <span>⏱ Target: <strong>${formatRaceTime(m.targetTimeSec)}</strong></span>
            <span>🚦 Traffic: <strong>${m.trafficIntensity.toUpperCase()}</strong></span>
            <span class="cash-tag">💵 ${formatCash(m.baseRewardCash)}${!cleared ? ` + ${formatCash(m.firstClearBonusCash)} Bonus` : ''}</span>
          </div>
        </div>
      `;
    }).join('');

    const selectedMission = getCareerMission(prof.activeCareerMissionId);
    const isMissionMode = this.careerStoryFeedMode === 'mission' && selectedMission.chapterIndex === chap.index;
    const stageSpeaker = isMissionMode ? `${selectedMission.speaker.toUpperCase()} · MISSION ${selectedMission.id + 1} COMMS` : chap.characterName;
    const stageRole = isMissionMode ? `Target: ${formatRaceTime(selectedMission.targetTimeSec)} · ${getTrackById(selectedMission.trackId).name}` : chap.characterRole;
    const stageAvatar = isMissionMode ? getSpeakerAvatarId(selectedMission.speaker, chap.avatarId) : chap.avatarId;
    const stageDialogue = isMissionMode
      ? `"${selectedMission.briefing}"`
      : chap.storyIntro;

    this.root.innerHTML = `
      <div class="menu-shell panel-wide">
        <div class="panel-header">
          <div>
            <div class="panel-kicker">STORY CAMPAIGN · MIDNIGHT SYNDICATE: HIGHWAY ZERO</div>
            <h2>${chap.title}</h2>
          </div>
          <div class="header-actions">
            <div class="cash-wallet-pill">
              <span class="wallet-lbl">CASH</span>
              <strong>${formatCash(prof.cash)}</strong>
            </div>
            <button type="button" class="primary-btn" id="btn-career-garage">
              🔧 GARAGE & UPGRADES (${activeCar.name} · ${activeStats.topSpeedKmh} km/h)
            </button>
            <button type="button" class="sec-btn" id="btn-career-back">← MENU</button>
          </div>
        </div>

        <div class="biome-tabs career-tabs">${chapterTabsHtml}</div>

        <!-- Live 60 FPS Animated Story Stage + Animated Character Portrait + Typewriter Comms -->
        <div class="animated-story-stage" id="career-hub-stage" style="--accent:${chap.accentHex}">
          <canvas id="career-stage-canvas" class="career-stage-canvas"></canvas>
          <div class="career-stage-scrim"></div>

          <div class="career-stage-content">
            <div class="story-avatar-box" id="career-hub-avatar">
              ${renderCharacterAvatarSvg(stageAvatar, chap.accentHex)}
              <div class="cs-scanlines"></div>
            </div>

            <div class="story-comms-body">
              <div class="story-comms-header">
                <div class="story-persona">
                  <div class="persona-badge">${chap.characterBadge}</div>
                  <div>
                    <strong id="career-stage-speaker">${stageSpeaker}</strong>
                    <span id="career-stage-role">${stageRole}</span>
                  </div>
                </div>

                <div class="story-stage-actions">
                  ${buildEqualizerBarsHtml()}
                  <div class="story-mode-pills">
                    <button type="button" class="story-pill ${!isMissionMode ? 'active' : ''}" id="btn-story-tab-chap">📖 STORY</button>
                    <button type="button" class="story-pill ${isMissionMode ? 'active' : ''}" id="btn-story-tab-mis">📡 BRIEFING</button>
                  </div>
                  <button type="button" class="story-pill" id="btn-hub-voice-replay" title="Replay Character Voiceover">🔁 REPLAY</button>
                  <button type="button" class="story-pill ${prof.prefs.voiceEnabled ? 'active' : ''}" id="btn-hub-voice-toggle">
                    ${prof.prefs.voiceEnabled ? '🔊 VOICE ON' : '🔇 VOICE OFF'}
                  </button>
                  <button type="button" class="cutscene-play-btn" id="btn-play-cutscene">
                    🎬 PLAY CUTSCENE
                  </button>
                </div>
              </div>

              <p class="story-text" id="career-story-click-area" title="Click to reveal full transmission">
                <span id="career-story-typewriter"></span><span class="tw-cursor">▌</span>
              </p>
            </div>
          </div>
        </div>

        <div class="career-missions-grid">${missionsHtml}</div>

        <div class="panel-footer">
          <span class="footer-hint">
            Driving: <strong>${activeCar.name}</strong> (${activeStats.topSpeedKmh} km/h, ${activeCar.gears}-Speed). Win races & stack Near-Misses to earn cash for cars, bikes & upgrades!
          </span>
          <button type="button" class="primary-btn" id="btn-career-launch">
            ▶ START MISSION ${selectedMission.id + 1}: ${selectedMission.title.toUpperCase()}
          </button>
        </div>
      </div>
    `;

    // Mount 60 FPS animated chapter scene & typewriter voice transmission!
    this.disposeStoryAnimations();
    const stageCanvas = this.root.querySelector('#career-stage-canvas') as HTMLCanvasElement | null;
    if (stageCanvas) {
      this.hubSceneAnim = new CareerSceneAnimator(stageCanvas, chap.index, isMissionMode ? 'focus' : 'wide');
    }
    const twEl = this.root.querySelector('#career-story-typewriter') as HTMLElement | null;
    const stageWrap = this.root.querySelector('#career-hub-stage') as HTMLElement | null;
    const willAutoOpenCutscene = !prof.seenChapterIntros.includes(chap.index);
    const speakHubLine = (): void => {
      if (prof.prefs.voiceEnabled && !prof.prefs.muted) {
        this.hubTypewriter.setExternalVoiceActive(true);
        this.cb.onSpeakStoryLine?.(stageDialogue, stageAvatar, () => {
          this.hubTypewriter.setExternalVoiceActive(false);
        });
      } else {
        this.hubTypewriter.setExternalVoiceActive(false);
        this.cb.onStopStoryVoice?.();
      }
    };
    if (twEl) {
      this.hubTypewriter.start(
        twEl,
        stageWrap,
        stageDialogue,
        chap.cutsceneBeats[0]?.pitchHz ?? 480,
        (hz) => this.cb.onStoryVoiceBlip?.(hz)
      );
      if (!willAutoOpenCutscene) {
        speakHubLine();
      }
    }

    this.root.querySelector('#btn-hub-voice-replay')?.addEventListener('click', () => {
      speakHubLine();
    });

    this.root.querySelector('#btn-hub-voice-toggle')?.addEventListener('click', () => {
      prof.prefs.voiceEnabled = !prof.prefs.voiceEnabled;
      this.persistence.saveProfile();
      this.cb.onSettingsChanged();
      const tBtn = this.root.querySelector('#btn-hub-voice-toggle');
      if (tBtn) {
        tBtn.textContent = prof.prefs.voiceEnabled ? '🔊 VOICE ON' : '🔇 VOICE OFF';
        tBtn.classList.toggle('active', prof.prefs.voiceEnabled);
      }
      speakHubLine();
    });

    this.root.querySelector('#career-story-click-area')?.addEventListener('click', () => {
      if (this.hubTypewriter.isTyping) {
        this.hubTypewriter.completeImmediately();
      }
    });

    this.root.querySelector('#btn-story-tab-chap')?.addEventListener('click', () => {
      this.careerStoryFeedMode = 'chapter';
      this.renderCareerMode();
    });

    this.root.querySelector('#btn-story-tab-mis')?.addEventListener('click', () => {
      this.careerStoryFeedMode = 'mission';
      this.renderCareerMode();
    });

    this.root.querySelector('#btn-play-cutscene')?.addEventListener('click', () => {
      this.openChapterCutscene(chap.index);
    });

    this.root.querySelector('#btn-career-back')!.addEventListener('click', () => this.showScreen('main'));
    this.root.querySelector('#btn-career-garage')!.addEventListener('click', () => {
      this.garagePreviewCarId = prof.selectedCarId;
      this.garageReturnScreen = 'career';
      this.showScreen('garage');
    });

    this.root.querySelectorAll('.career-tabs .biome-tab').forEach((btn) => {
      btn.addEventListener('click', () => {
        const cIdx = Number(btn.getAttribute('data-chap'));
        if (cIdx > maxUnlockedChap) return;
        this.activeChapterTab = cIdx;
        this.careerStoryFeedMode = 'chapter';
        const firstM = CAREER_MISSIONS.find((m) => m.chapterIndex === cIdx && m.id <= prof.unlockedCareerMissionId);
        if (firstM) {
          prof.activeCareerMissionId = firstM.id;
          this.persistence.saveProfile();
          this.cb.onPreviewWorldChanged(firstM.trackId);
        }
        this.renderCareerMode();
      });
    });

    this.root.querySelectorAll('.career-mission-card').forEach((card) => {
      card.addEventListener('click', () => {
        const mid = Number(card.getAttribute('data-mid'));
        if (mid > prof.unlockedCareerMissionId) return;
        if (prof.activeCareerMissionId === mid) {
          this.cb.onStartCareerMission(mid);
          return;
        }
        prof.activeCareerMissionId = mid;
        this.careerStoryFeedMode = 'mission';
        this.persistence.saveProfile();
        this.cb.onPreviewWorldChanged(getCareerMission(mid).trackId);
        this.renderCareerMode();
      });
    });

    this.root.querySelector('#btn-career-launch')!.addEventListener('click', () => {
      this.cb.onStartCareerMission(prof.activeCareerMissionId);
    });

    // Auto-play the chapter's animated cutscene the very first time the player enters an unseen chapter!
    if (!prof.seenChapterIntros.includes(chap.index)) {
      prof.seenChapterIntros.push(chap.index);
      this.persistence.saveProfile();
      this.openChapterCutscene(chap.index);
    }
  }

  /** Open Full-Screen Interactive Multi-Beat Animated Chapter Cutscene Theater! */
  private openChapterCutscene(chapterIndex: number): void {
    const chap = getCareerChapter(chapterIndex);
    let beatIdx = 0;

    // Pause hub typewriter while full-screen cutscene plays
    this.hubTypewriter.completeImmediately();
    this.cutsceneAnim?.dispose();
    this.cutsceneTypewriter.stop();

    const host = document.createElement('div');
    host.id = 'career-cutscene-host';
    this.root.querySelector('#career-cutscene-host')?.remove();
    this.root.appendChild(host);

    const closeCutscene = (): void => {
      this.cutsceneAnim?.dispose();
      this.cutsceneAnim = null;
      this.cutsceneTypewriter.stop();
      this.cb.onStopStoryVoice?.();
      host.remove();
    };

    const mountBeat = (idx: number): void => {
      beatIdx = idx;
      const beat = chap.cutsceneBeats[beatIdx];
      const prof = this.persistence.profile;
      this.cb.onStoryCutsceneWhoosh?.();

      host.innerHTML = renderChapterCutsceneModalHtml(chap, beatIdx, prof.prefs.voiceEnabled);
      const csCanvas = host.querySelector('#cutscene-live-canvas') as HTMLCanvasElement | null;
      this.cutsceneAnim?.dispose();
      if (csCanvas) {
        this.cutsceneAnim = new CareerSceneAnimator(csCanvas, chap.index, beat.shot);
      }

      const txtEl = host.querySelector('#cs-typewriter-txt') as HTMLElement | null;
      const wrapEl = host.querySelector('#cs-dialogue-wrap') as HTMLElement | null;
      const speakCurrentBeat = (): void => {
        if (prof.prefs.voiceEnabled && !prof.prefs.muted) {
          this.cutsceneTypewriter.setExternalVoiceActive(true);
          this.cb.onSpeakStoryLine?.(beat.text, beat.avatarId, () => {
            this.cutsceneTypewriter.setExternalVoiceActive(false);
          });
        } else {
          this.cutsceneTypewriter.setExternalVoiceActive(false);
          this.cb.onStopStoryVoice?.();
        }
      };

      if (txtEl) {
        this.cutsceneTypewriter.start(
          txtEl,
          wrapEl,
          beat.text,
          beat.pitchHz,
          (hz) => this.cb.onStoryVoiceBlip?.(hz)
        );
        speakCurrentBeat();
      }

      host.querySelector('#btn-cs-voice-replay')?.addEventListener('click', () => {
        speakCurrentBeat();
      });

      host.querySelector('#btn-cs-voice-toggle')?.addEventListener('click', () => {
        prof.prefs.voiceEnabled = !prof.prefs.voiceEnabled;
        this.persistence.saveProfile();
        this.cb.onSettingsChanged();
        const vBtn = host.querySelector('#btn-cs-voice-toggle');
        if (vBtn) {
          vBtn.textContent = prof.prefs.voiceEnabled ? '🔊 VOICE: ON' : '🔇 VOICE: OFF';
        }
        speakCurrentBeat();
      });

      host.querySelector('#btn-cs-skip')?.addEventListener('click', () => {
        closeCutscene();
      });

      const advanceOrReveal = (): void => {
        if (this.cutsceneTypewriter.isTyping) {
          this.cutsceneTypewriter.completeImmediately();
          return;
        }
        if (beatIdx + 1 < chap.cutsceneBeats.length) {
          mountBeat(beatIdx + 1);
        } else {
          closeCutscene();
        }
      };

      host.querySelector('#btn-cs-next')?.addEventListener('click', advanceOrReveal);
      host.querySelector('.cs-speech-text')?.addEventListener('click', advanceOrReveal);
    };

    mountBeat(0);
  }

  private renderGarage(): void {
    const prof = this.persistence.profile;
    const car = getCarById(this.garagePreviewCarId);
    const owned = this.persistence.isCarOwned(car.id);
    const upg = this.persistence.getCarUpgrades(car.id);
    const stats = getUpgradedCarStats(car, upg);
    const currentHex = this.persistence.getCarColor(car.id);

    const carListHtml = CAR_CATALOG.map((c) => {
      const isOwned = this.persistence.isCarOwned(c.id);
      const isEquipped = c.id === prof.selectedCarId;
      const active = c.id === car.id ? 'active' : '';
      const dotCol = this.persistence.getCarColor(c.id);
      const cStats = getUpgradedCarStats(c, this.persistence.getCarUpgrades(c.id));
      const vIcon = c.vehicleType === 'bike' ? '🏍' : '🏎';
      return `
        <button type="button" class="garage-car-item ${active}" data-car-id="${c.id}">
          <span class="color-dot" style="background:${dotCol}"></span>
          <div class="g-car-meta">
            <strong>${vIcon} ${c.name}</strong>
            <span>${c.carClass} · ${cStats.topSpeedKmh} km/h</span>
          </div>
          <span class="own-badge ${isOwned ? 'owned' : 'price'}">${isEquipped ? 'EQUIPPED' : (isOwned ? 'OWNED' : formatCash(c.price))}</span>
        </button>
      `;
    }).join('');

    const swatchesHtml = CAR_PAINT_SWATCHES.map((hex) => {
      const sel = hex.toLowerCase() === currentHex.toLowerCase() ? 'selected' : '';
      return `<button type="button" class="paint-swatch ${sel}" data-hex="${hex}" style="background:${hex}" title="${hex}"></button>`;
    }).join('');

    const renderUpgradeRow = (axis: keyof CarUpgradeState, label: string, benefit: string): string => {
      const lvl = upg[axis];
      const maxed = lvl >= 5;
      const cost = getUpgradeCost(car, lvl);
      const canAfford = owned && !maxed && prof.cash >= cost;
      const pips = Array.from({ length: 5 }, (_, i) => `<span class="u-pip ${i < lvl ? 'filled' : ''}"></span>`).join('');
      return `
        <div class="upg-row">
          <div class="upg-info">
            <div class="upg-title">${label} <small>${benefit}</small></div>
            <div class="upg-pips">${pips}</div>
          </div>
          <button type="button" class="upg-btn ${canAfford ? 'ready' : ''}" data-upg="${axis}" ${!canAfford ? 'disabled' : ''}>
            ${!owned ? 'LOCKED' : (maxed ? 'MAXED' : `+ ${formatCash(cost)}`)}
          </button>
        </div>
      `;
    };

    const canBuyCar = !owned && prof.cash >= car.price;

    this.root.innerHTML = `
      <div class="menu-shell garage-layout">
        <div class="panel-header">
          <div>
            <div class="panel-kicker">JDM & EXOTIC DEALERSHIP · 48kHz EXHAUST DYNO</div>
            <h2>${car.name.toUpperCase()} <span class="sub-engine">(${car.engineLabel})</span></h2>
          </div>
          <div class="header-actions">
            <div class="cash-wallet-pill">
              <span class="wallet-lbl">CASH</span>
              <strong>${formatCash(prof.cash)}</strong>
            </div>
            <button type="button" class="sec-btn" id="btn-garage-back">← BACK</button>
          </div>
        </div>

        <div class="garage-columns">
          <div class="garage-list">${carListHtml}</div>

          <div class="garage-center-dyno">
            <div class="garage-showroom-card">
              <div class="showroom-topbar">
                <span class="showroom-hint">🖱 DRAG TO ORBIT 360°</span>
                <div class="showroom-cam-pills">
                  <button type="button" class="upg-mini-btn" data-sr-cam="front34">3/4</button>
                  <button type="button" class="upg-mini-btn" data-sr-cam="side">SIDE</button>
                  <button type="button" class="upg-mini-btn" data-sr-cam="rear">REAR</button>
                  <button type="button" class="upg-mini-btn ready" data-sr-cam="spin">↻ SPIN</button>
                </div>
              </div>
              <div class="garage-showroom-slot" id="garage-showroom-slot"></div>
            </div>

            <div class="rev-box dyno-floating-box">
              <button type="button" class="rev-hold-btn" id="btn-rev-sound">
                🔊 HOLD TO REV
              </button>
              <div class="rev-meter-col">
                <div class="rev-meter-top">
                  <span>DYNO TACHOMETER</span>
                  <strong id="live-rev-rpm">IDLE</strong>
                </div>
                <div class="rev-meter-bar">
                  <div class="rev-meter-fill" id="live-rev-fill"></div>
                </div>
              </div>
            </div>
          </div>

          <div class="garage-specs-card">
            <div class="specs-top-row">
              <span class="class-pill">${car.carClass}</span>
              <span class="rpm-pill">${car.redlineRpm.toLocaleString()} RPM REDLINE</span>
            </div>
            <p class="car-tagline">${car.tagline}</p>

            <div class="stat-bars">
              <div class="stat-row">
                <span>TOP SPEED: <strong>${stats.topSpeedKmh} km/h</strong> (+${Math.round(stats.nitroBoostKmh)} Nitro)</span>
                <div class="s-bar"><div style="width:${Math.min(100, Math.round((stats.topSpeedKmh / 355) * 100))}%"></div></div>
              </div>
              <div class="stat-row">
                <span>ACCELERATION & ${car.gears}-SPEED GEARBOX</span>
                <div class="s-bar"><div style="width:${Math.min(100, car.accelRating + upg.turbo * 5)}%"></div></div>
              </div>
              <div class="stat-row">
                <span>HANDLING / TURN RATE</span>
                <div class="s-bar"><div style="width:${Math.min(100, car.handlingRating + upg.handling * 3)}%"></div></div>
              </div>
              <div class="stat-row">
                <span>BRAKING POWER: <strong>${Math.round(stats.brakeDecelMps2)} m/s²</strong></span>
                <div class="s-bar"><div style="width:${stats.brakeRating}%"></div></div>
              </div>
            </div>

            <div class="upgrades-panel">
              <label class="sec-label">PERFORMANCE UPGRADES</label>
              ${renderUpgradeRow('engine', 'Engine Tune', '+6 km/h Top Speed')}
              ${renderUpgradeRow('turbo', 'Turbo & Gearbox', '+Accel & Faster Shifts')}
              ${renderUpgradeRow('handling', car.vehicleType === 'bike' ? 'Öhlins Forks & Slicks' : 'Coilovers & Tires', '+Turn Grip')}
              ${renderUpgradeRow('brakes', car.vehicleType === 'bike' ? 'Brembo Radial Brakes' : 'Carbon-Ceramic Brakes', '+Stopping Power')}
              ${renderUpgradeRow('nitro', 'Nitrous System', '+Boost Capacity')}
            </div>

            <div class="paint-section">
              <label class="sec-label">CUSTOM CLEARCOAT PAINT</label>
              <div class="swatch-row">
                ${swatchesHtml}
                <input type="color" id="inp-custom-color" value="${currentHex}" title="Custom Paint" />
              </div>
            </div>

            ${owned
              ? `<button type="button" class="primary-btn full-w" id="btn-equip-car">
                  ${prof.selectedCarId === car.id ? '✓ EQUIPPED — READY TO RACE' : '▶ EQUIP THIS CAR'}
                 </button>`
              : `<button type="button" class="primary-btn full-w ${canBuyCar ? 'buy-ready' : 'locked-btn'}" id="btn-buy-car" ${canBuyCar ? '' : 'disabled'}>
                  ${canBuyCar ? `💵 BUY CAR FOR ${formatCash(car.price)}` : `🔒 NEED ${formatCash(car.price)} (EARN IN RACES)`}
                 </button>`
            }
          </div>
        </div>
      </div>
    `;

    // Mount interactive 60 FPS 3D Showroom Turntable for the selected Car or Superbike!
    const srSlot = this.root.querySelector('#garage-showroom-slot') as HTMLElement | null;
    if (srSlot) {
      this.getShowroom3D().mountInto(srSlot, car.id, currentHex);
    }

    this.root.querySelectorAll('[data-sr-cam]').forEach((btn) => {
      btn.addEventListener('click', () => {
        const preset = btn.getAttribute('data-sr-cam') as 'front34' | 'side' | 'rear' | 'spin';
        this.getShowroom3D().setAnglePreset(preset);
      });
    });

    this.bindHoldRevButton(car.id);

    this.root.querySelector('#btn-garage-back')!.addEventListener('click', () => {
      this.showScreen(this.garageReturnScreen);
    });

    this.root.querySelectorAll('.garage-car-item').forEach((btn) => {
      btn.addEventListener('click', () => {
        const cId = btn.getAttribute('data-car-id')!;
        this.garagePreviewCarId = cId;
        // Note: We do NOT swap the background highway car unless equipped, keeping background smooth!
        if (this.persistence.isCarOwned(cId)) {
          prof.selectedCarId = cId;
          this.persistence.saveProfile();
          this.cb.onCarEquipped(cId, this.persistence.getCarColor(cId));
        }
        this.renderGarage();
      });
    });

    this.root.querySelectorAll('.upg-btn').forEach((btn) => {
      btn.addEventListener('click', () => {
        const axis = btn.getAttribute('data-upg') as keyof CarUpgradeState;
        if (this.persistence.buyCarUpgrade(car.id, axis)) {
          this.cb.onCarPurchasedOrUpgraded(car.id);
          this.renderGarage();
        }
      });
    });

    const buyBtn = this.root.querySelector('#btn-buy-car');
    if (buyBtn) {
      buyBtn.addEventListener('click', () => {
        if (this.persistence.buyCar(car.id)) {
          this.cb.onCarPurchasedOrUpgraded(car.id);
          this.cb.onCarEquipped(car.id, this.persistence.getCarColor(car.id));
          this.renderGarage();
        }
      });
    }

    const equipBtn = this.root.querySelector('#btn-equip-car');
    if (equipBtn) {
      equipBtn.addEventListener('click', () => {
        prof.selectedCarId = car.id;
        this.persistence.saveProfile();
        this.cb.onCarEquipped(car.id, this.persistence.getCarColor(car.id));
        this.showScreen(this.garageReturnScreen);
      });
    }

    this.root.querySelectorAll('.paint-swatch').forEach((sw) => {
      sw.addEventListener('click', () => {
        const hex = sw.getAttribute('data-hex')!;
        this.persistence.setCarColor(car.id, hex);
        if (prof.selectedCarId === car.id) {
          this.cb.onCarEquipped(car.id, hex);
        }
        this.renderGarage();
      });
    });

    const colorInput = this.root.querySelector('#inp-custom-color') as HTMLInputElement;
    colorInput.addEventListener('input', () => {
      this.persistence.setCarColor(car.id, colorInput.value);
      this.showroom3D?.setVehicle(car.id, colorInput.value);
      if (prof.selectedCarId === car.id) {
        this.cb.onCarEquipped(car.id, colorInput.value);
      }
    });
  }

  private renderSplitSetup(): void {
    const prof = this.persistence.profile;

    const carOptionsFor = (selectedId: string): string => {
      const cars = CAR_CATALOG.filter((c) => c.vehicleType === 'car')
        .map((c) => `<option value="${c.id}" ${c.id === selectedId ? 'selected' : ''}>🏎 ${c.name} (${c.topSpeedKmh} km/h · ${c.carClass})</option>`).join('');
      const bikes = CAR_CATALOG.filter((c) => c.vehicleType === 'bike')
        .map((c) => `<option value="${c.id}" ${c.id === selectedId ? 'selected' : ''}>🏍 ${c.name} (${c.topSpeedKmh} km/h · ${c.carClass})</option>`).join('');
      return `<optgroup label="🏎 CARS">${cars}</optgroup><optgroup label="🏍 SUPERBIKES">${bikes}</optgroup>`;
    };

    const trackOptions = TRACK_CATALOG.map((t) => {
      const sel = t.id === prof.selectedTrackId ? 'selected' : '';
      return `<option value="${t.id}" ${sel}>${t.code} · ${t.name} (${getBiomeTheme(t.biomeId).name} · ${t.laneCount}L · ${t.isStraight ? 'Straight' : 'Curves'})</option>`;
    }).join('');

    this.root.innerHTML = `
      <div class="menu-shell panel-medium">
        <div class="panel-header">
          <div>
            <div class="panel-kicker">LOCAL HEAD-TO-HEAD · SINGLE KEYBOARD</div>
            <h2>2-PLAYER SPLIT-SCREEN DUEL</h2>
          </div>
          <button type="button" class="sec-btn" id="btn-split-back">← BACK</button>
        </div>

        <div class="split-setup-grid">
          <div class="split-player-card p1-card">
            <div class="sp-badge">PLAYER 1 · LEFT SCREEN</div>
            <h3>WASD CONTROLS</h3>
            <div class="sp-keys">
              <span><kbd>W/A/S/D</kbd> Drive & Steer</span>
              <span><kbd>LEFT SHIFT</kbd> Nitro</span>
              <span><kbd>C</kbd> Camera</span>
              <span><kbd>H</kbd> Horn</span>
            </div>
            <label class="field-lbl">P1 VEHICLE</label>
            <select id="sel-p1-car" class="modern-select">${carOptionsFor(prof.splitP1CarId)}</select>
            <label class="field-lbl">P1 PAINT COLOR</label>
            <input type="color" id="inp-p1-col" value="${prof.splitP1Color}" />
          </div>

          <div class="split-player-card p2-card">
            <div class="sp-badge p2">PLAYER 2 · RIGHT SCREEN</div>
            <h3>ARROW KEY CONTROLS</h3>
            <div class="sp-keys">
              <span><kbd>↑/←/↓/→</kbd> Drive & Steer</span>
              <span><kbd>ENTER / R-SHIFT</kbd> Nitro</span>
              <span><kbd>M</kbd> Camera</span>
              <span><kbd>K</kbd> Horn</span>
            </div>
            <label class="field-lbl">P2 VEHICLE</label>
            <select id="sel-p2-car" class="modern-select">${carOptionsFor(prof.splitP2CarId)}</select>
            <label class="field-lbl">P2 PAINT COLOR</label>
            <input type="color" id="inp-p2-col" value="${prof.splitP2Color}" />
          </div>
        </div>

        <div class="mp-config-bar">
          <div class="mp-field grow">
            <label>DUEL WORLD & TRACK (MINIMUM 3 LANES)</label>
            <select id="sel-split-track" class="modern-select">${trackOptions}</select>
          </div>
          <div class="mp-field">
            <label>TRAFFIC INTENSITY</label>
            ${renderTrafficIntensityPills(prof.prefs.trafficIntensity, 'split-traf')}
          </div>
        </div>

        <div class="panel-footer">
          <span class="footer-hint">Both players race the exact same deterministic traffic side-by-side! First to the Finish Arch (or furthest survivor) wins.</span>
          <button type="button" class="primary-btn" id="btn-split-go">▶ START 2-PLAYER DUEL</button>
        </div>
      </div>
    `;

    this.bindIntensityPills('split-traf', () => this.renderSplitSetup());
    this.root.querySelector('#btn-split-back')!.addEventListener('click', () => this.showScreen('main'));

    const syncChoices = (): void => {
      prof.splitP1CarId = (this.root.querySelector('#sel-p1-car') as HTMLSelectElement).value;
      prof.splitP1Color = (this.root.querySelector('#inp-p1-col') as HTMLInputElement).value;
      prof.splitP2CarId = (this.root.querySelector('#sel-p2-car') as HTMLSelectElement).value;
      prof.splitP2Color = (this.root.querySelector('#inp-p2-col') as HTMLInputElement).value;
      prof.selectedTrackId = Number((this.root.querySelector('#sel-split-track') as HTMLSelectElement).value);
      this.persistence.saveProfile();
      this.cb.onPreviewWorldChanged(prof.selectedTrackId);
    };

    this.root.querySelectorAll('select, input[type="color"]').forEach((el) => el.addEventListener('change', syncChoices));
    this.root.querySelector('#btn-split-go')!.addEventListener('click', () => {
      syncChoices();
      this.cb.onStartSplitScreenDuel(prof.selectedTrackId);
    });
  }

  private renderTrackSelect(): void {
    const prof = this.persistence.profile;
    const biome = getBiomeTheme(this.activeBiomeFilter);
    const tracks = getTracksByBiome(this.activeBiomeFilter);

    const biomeTabsHtml = BIOME_THEMES.map((b) => {
      const active = b.id === this.activeBiomeFilter ? 'active' : '';
      return `<button type="button" class="biome-tab ${active}" data-biome="${b.id}" style="--bcol:${b.accentHex}">
        <span class="b-num">W${b.index + 1}</span>
        <span class="b-name">${b.name}</span>
      </button>`;
    }).join('');

    const cardsHtml = tracks.map((t) => {
      const unlocked = this.persistence.isTrackUnlocked(t.id);
      const selected = t.id === prof.selectedTrackId ? 'selected' : '';
      const medal = this.persistence.getMedal(t.id);
      const pb = this.persistence.getBestTime(t.id);
      const stars = '★'.repeat(t.difficulty) + '☆'.repeat(5 - t.difficulty);

      return `
        <div class="track-card ${selected} ${unlocked ? '' : 'locked'}" data-track-id="${t.id}">
          <div class="tc-top">
            <span class="tc-code">${t.code}</span>
            <span class="tc-stars">${stars}</span>
            <span class="tc-medal medal-${medal}">${medal === 'none' ? (unlocked ? 'OPEN' : 'LOCKED') : medal.toUpperCase()}</span>
          </div>
          <h3 class="tc-name">${t.name}</h3>
          <div class="tc-tags">
            <span class="tag">${t.laneCount} Lanes</span>
            <span class="tag">${t.isStraight ? '📏 Straight' : '🌀 Curves'}</span>
            <span class="tag ${t.twoWay ? 'tag-warn' : ''}">${t.twoWay ? '⚡ Oncoming' : 'One-Way'}</span>
            <span class="tag">${(t.lengthMeters / 1000).toFixed(2)} km</span>
          </div>
          <div class="tc-times">
            <span>🥇 ${formatRaceTime(t.goldTimeSec)}</span>
            <span>PB: <strong>${pb !== null ? formatRaceTime(pb) : '—'}</strong></span>
          </div>
        </div>
      `;
    }).join('');

    this.root.innerHTML = `
      <div class="menu-shell panel-wide">
        <div class="panel-header">
          <div>
            <div class="panel-kicker">12 CREATIVE WORLDS · 60 SPRINT TIME-TRIAL TRACKS</div>
            <h2><span style="color:${biome.accentHex}">${biome.name.toUpperCase()}</span></h2>
          </div>
          <div class="header-actions">
            ${renderTrafficIntensityPills(prof.prefs.trafficIntensity, 'trk-traf')}
            <label class="modern-switch">
              <input type="checkbox" id="chk-unlock-all" ${prof.prefs.unlockAllTracks ? 'checked' : ''} />
              <span class="switch-track"></span>
              <span class="switch-lbl">Unlock All</span>
            </label>
            <button type="button" class="sec-btn" id="btn-back-main">← BACK</button>
          </div>
        </div>

        <div class="biome-tabs world-tabs-4">${biomeTabsHtml}</div>
        <div class="track-grid">${cardsHtml}</div>

        <div class="panel-footer">
          <span class="footer-hint">${biome.subtitle}</span>
          <button type="button" class="primary-btn" id="btn-launch-track">▶ SPRINT RACE ${getTrackById(prof.selectedTrackId).name.toUpperCase()}</button>
        </div>
      </div>
    `;

    this.bindIntensityPills('trk-traf', () => this.renderTrackSelect());

    this.root.querySelector('#btn-back-main')!.addEventListener('click', () => this.showScreen('main'));
    this.root.querySelector('#chk-unlock-all')!.addEventListener('change', (e) => {
      prof.prefs.unlockAllTracks = (e.target as HTMLInputElement).checked;
      this.persistence.saveProfile();
      this.renderTrackSelect();
    });

    this.root.querySelectorAll('.biome-tab').forEach((btn) => {
      btn.addEventListener('click', () => {
        const bId = btn.getAttribute('data-biome') as BiomeId;
        this.activeBiomeFilter = bId;
        const firstInBiome = getTracksByBiome(bId)[0];
        if (firstInBiome && this.persistence.isTrackUnlocked(firstInBiome.id)) {
          prof.selectedTrackId = firstInBiome.id;
          this.persistence.saveProfile();
          this.cb.onPreviewWorldChanged(firstInBiome.id);
        }
        this.renderTrackSelect();
      });
    });

    this.root.querySelectorAll('.track-card').forEach((card) => {
      card.addEventListener('click', () => {
        const id = Number(card.getAttribute('data-track-id'));
        if (!this.persistence.isTrackUnlocked(id)) return;
        if (prof.selectedTrackId === id) {
          this.mp.leaveMultiplayer();
          this.cb.onStartSprintTrack(id);
          return;
        }
        prof.selectedTrackId = id;
        this.persistence.saveProfile();
        this.cb.onPreviewWorldChanged(id);
        this.renderTrackSelect();
      });
    });

    this.root.querySelector('#btn-launch-track')!.addEventListener('click', () => {
      this.mp.leaveMultiplayer();
      this.cb.onStartSprintTrack(prof.selectedTrackId);
    });
  }

  private renderMultiplayerLobby(): void {
    const prof = this.persistence.profile;
    const carColor = this.persistence.getCarColor(prof.selectedCarId);
    const roster = this.mp.getLobbyRoster(prof.selectedCarId, carColor, false, false, 0);

    const statusLabel = {
      ws_connected: '🟢 LIVE WEBSOCKET SERVER CONNECTED (UP TO 12 PLAYERS)',
      tab_mesh: '🟢 CROSS-TAB BROADCAST MESH + RIVAL BOTS READY',
      connecting: '🟡 CONNECTING TO WEBSOCKET ROOM...',
      offline_bots: '🔵 OFFLINE BOT RIVAL GRID READY',
    }[this.mp.connectionStatus];

    const trackOptions = TRACK_CATALOG.map((t) => {
      const sel = t.id === prof.selectedTrackId ? 'selected' : '';
      return `<option value="${t.id}" ${sel}>${t.code} · ${t.name} (${getBiomeTheme(t.biomeId).name} · ${t.laneCount}L)</option>`;
    }).join('');

    const slotsHtml = Array.from({ length: 12 }, (_, idx) => {
      const p = roster[idx];
      if (!p) {
        return `<div class="mp-slot empty"><span>SLOT ${idx + 1} · OPEN</span></div>`;
      }
      const badge = p.isLocal ? 'YOU' : (p.isBot ? 'AI RIVAL' : 'ONLINE');
      return `
        <div class="mp-slot occupied ${p.isLocal ? 'is-you' : ''}">
          <span class="color-dot" style="background:${p.colorHex}"></span>
          <div class="mp-slot-info">
            <strong>${p.name}</strong>
            <span>${getCarById(p.carId).name}</span>
          </div>
          <span class="mp-role-tag">${badge}</span>
        </div>
      `;
    }).join('');

    this.root.innerHTML = `
      <div class="menu-shell panel-wide">
        <div class="panel-header">
          <div>
            <div class="panel-kicker">${statusLabel}</div>
            <h2>12-PLAYER ONLINE LOBBY & RIDE-ALONG</h2>
          </div>
          <button type="button" class="sec-btn" id="btn-mp-back">← LEAVE LOBBY</button>
        </div>

        <div class="mp-config-bar">
          <div class="mp-field">
            <label>CALLSIGN</label>
            <input type="text" id="inp-mp-name" maxlength="16" value="${prof.playerName}" />
          </div>
          <div class="mp-field">
            <label>ROOM CODE</label>
            <input type="text" id="inp-mp-room" maxlength="10" value="${this.mp.roomCode}" />
          </div>
          <div class="mp-field mp-ws-field">
            <label>WEBSOCKET SERVER URL</label>
            <input type="text" id="inp-mp-ws" value="${this.mp.wsUrl}" placeholder="ws://localhost:8080/ws" />
          </div>
          <button type="button" class="sec-btn" id="btn-mp-sync">SYNC ROOM</button>
        </div>

        <div class="mp-config-bar secondary-bar">
          <div class="mp-field grow">
            <label>SHARED DETERMINISTIC TRACK</label>
            <select id="sel-mp-track" class="modern-select">${trackOptions}</select>
          </div>
          <div class="mp-field">
            <label>AI RIVAL FILL: <strong>${this.mp.botFillCount}</strong> BOTS</label>
            <input type="range" class="modern-slider" id="rng-mp-bots" min="0" max="11" step="1"
              value="${this.mp.botFillCount}" style="${sliderFillStyle(this.mp.botFillCount, 0, 11)}" />
          </div>
        </div>

        <div class="mp-slots-grid">${slotsHtml}</div>

        <div class="panel-footer">
          <span class="footer-hint">
            Crash out mid-race to ride shotgun in a survivor's passenger seat (<kbd>H</kbd> Horn · <kbd>L</kbd> Lights · <kbd>F</kbd> Wipers)!
          </span>
          <button type="button" class="primary-btn" id="btn-mp-start">▶ START ${roster.length}-CAR RACE</button>
        </div>
      </div>
    `;

    this.root.querySelector('#btn-mp-back')!.addEventListener('click', () => {
      this.mp.leaveMultiplayer();
      this.showScreen('main');
    });

    this.root.querySelector('#btn-mp-sync')!.addEventListener('click', () => {
      const nameVal = (this.root.querySelector('#inp-mp-name') as HTMLInputElement).value.trim() || 'Driver';
      const roomVal = (this.root.querySelector('#inp-mp-room') as HTMLInputElement).value.trim().toUpperCase() || 'QUICK1';
      const wsVal = (this.root.querySelector('#inp-mp-ws') as HTMLInputElement).value.trim();

      prof.playerName = nameVal;
      prof.roomCode = roomVal;
      this.persistence.saveProfile();

      this.mp.playerName = nameVal;
      this.mp.connectRoom(roomVal, wsVal);
      this.renderMultiplayerLobby();
    });

    const botRange = this.root.querySelector('#rng-mp-bots') as HTMLInputElement;
    botRange.addEventListener('input', () => {
      const count = Number(botRange.value);
      this.mp.botFillCount = count;
      prof.botFillCount = count;
      this.persistence.saveProfile();
      this.renderMultiplayerLobby();
    });

    const trackSel = this.root.querySelector('#sel-mp-track') as HTMLSelectElement;
    trackSel.addEventListener('change', () => {
      const tid = Number(trackSel.value);
      prof.selectedTrackId = tid;
      this.persistence.saveProfile();
      this.cb.onPreviewWorldChanged(tid);
    });

    this.root.querySelector('#btn-mp-start')!.addEventListener('click', () => {
      const nameVal = (this.root.querySelector('#inp-mp-name') as HTMLInputElement).value.trim() || 'Driver';
      prof.playerName = nameVal;
      this.mp.playerName = nameVal;
      this.persistence.saveProfile();
      this.cb.onStartMultiplayerRace(prof.selectedTrackId);
    });
  }

  private renderSettings(): void {
    const inp = this.persistence.profile.input;
    const prefs = this.persistence.profile.prefs;

    this.root.innerHTML = `
      <div class="menu-shell panel-medium">
        <div class="panel-header">
          <div>
            <div class="panel-kicker">TRAFFIC DENSITY · INPUT TUNING · 48kHz ENGINE SYNTH</div>
            <h2>CONTROLS & SETTINGS</h2>
          </div>
          <button type="button" class="primary-btn" id="btn-set-back">✓ SAVE & CLOSE</button>
        </div>

        <div class="settings-top-banner">
          <div>
            <strong>DEFAULT TRAFFIC INTENSITY</strong>
            <span>Applies to Sprint Races, 2P Duel & Online Lobbies</span>
          </div>
          ${renderTrafficIntensityPills(prefs.trafficIntensity, 'set-traf')}
        </div>

        <div class="settings-grid">
          <div class="set-group">
            <h3>DRIVING & STEERING CONTROLS</h3>
            <label class="modern-switch">
              <input type="checkbox" id="set-mouse-enable" ${inp.mouseSteerEnabled ? 'checked' : ''} />
              <span class="switch-track"></span>
              <span class="switch-lbl">Direct Mouse Steering (+ Click Boost)</span>
            </label>
            <label class="modern-switch">
              <input type="checkbox" id="set-mouse-lock" ${inp.mousePointerLock ? 'checked' : ''} />
              <span class="switch-track"></span>
              <span class="switch-lbl">Pointer-Lock Relative Mouse Mode</span>
            </label>
            <label class="modern-switch">
              <input type="checkbox" id="set-auto-throttle" ${prefs.autoThrottle ? 'checked' : ''} />
              <span class="switch-track"></span>
              <span class="switch-lbl">Arcade Auto-Throttle (Cruise unless Braking)</span>
            </label>

            <div class="set-slider">
              <div class="slider-lbl-row"><span>Mouse Sensitivity</span><strong id="val-msens">${inp.mouseSensitivity.toFixed(2)}×</strong></div>
              <input type="range" class="modern-slider" id="rng-msens" min="0.3" max="2.5" step="0.05"
                value="${inp.mouseSensitivity}" style="${sliderFillStyle(inp.mouseSensitivity, 0.3, 2.5)}" />
            </div>
            <div class="set-slider">
              <div class="slider-lbl-row"><span>Mouse Center Deadzone</span><strong id="val-mdz">${Math.round(inp.mouseDeadzone * 100)}%</strong></div>
              <input type="range" class="modern-slider" id="rng-mdz" min="0" max="0.25" step="0.01"
                value="${inp.mouseDeadzone}" style="${sliderFillStyle(inp.mouseDeadzone, 0, 0.25)}" />
            </div>
            <div class="set-slider">
              <div class="slider-lbl-row"><span>Keyboard Steer Speed</span><strong id="val-ksens">${inp.keySteerSensitivity.toFixed(2)}×</strong></div>
              <input type="range" class="modern-slider" id="rng-ksens" min="0.5" max="2.0" step="0.05"
                value="${inp.keySteerSensitivity}" style="${sliderFillStyle(inp.keySteerSensitivity, 0.5, 2.0)}" />
            </div>
          </div>

          <div class="set-group">
            <h3>GAMEPAD, OPTICS & AUDIO MIXER</h3>
            <div class="set-slider">
              <div class="slider-lbl-row"><span>Gamepad / Wheel Sensitivity</span><strong id="val-gsens">${inp.gamepadSensitivity.toFixed(2)}×</strong></div>
              <input type="range" class="modern-slider" id="rng-gsens" min="0.5" max="2.5" step="0.05"
                value="${inp.gamepadSensitivity}" style="${sliderFillStyle(inp.gamepadSensitivity, 0.5, 2.5)}" />
            </div>
            <div class="set-slider">
              <div class="slider-lbl-row"><span>Gamepad Stick Deadzone</span><strong id="val-gdz">${Math.round(inp.gamepadDeadzone * 100)}%</strong></div>
              <input type="range" class="modern-slider" id="rng-gdz" min="0.02" max="0.30" step="0.01"
                value="${inp.gamepadDeadzone}" style="${sliderFillStyle(inp.gamepadDeadzone, 0.02, 0.30)}" />
            </div>
            <div class="set-slider">
              <div class="slider-lbl-row"><span>Base Camera FOV</span><strong id="val-fov">${prefs.baseFov}°</strong></div>
              <input type="range" class="modern-slider" id="rng-fov" min="62" max="92" step="1"
                value="${prefs.baseFov}" style="${sliderFillStyle(prefs.baseFov, 62, 92)}" />
            </div>
            <div class="set-slider">
              <div class="slider-lbl-row"><span>Master Volume</span><strong id="val-mvol">${Math.round(prefs.masterVolume * 100)}%</strong></div>
              <input type="range" class="modern-slider" id="rng-mvol" min="0" max="1" step="0.05"
                value="${prefs.masterVolume}" style="${sliderFillStyle(prefs.masterVolume, 0, 1)}" />
            </div>
            <div class="set-slider">
              <div class="slider-lbl-row"><span>IRL Engine & Exhaust Level</span><strong id="val-evol">${Math.round(prefs.engineVolume * 100)}%</strong></div>
              <input type="range" class="modern-slider" id="rng-evol" min="0" max="1" step="0.05"
                value="${prefs.engineVolume}" style="${sliderFillStyle(prefs.engineVolume, 0, 1)}" />
            </div>
            <div class="set-slider">
              <div class="slider-lbl-row"><span>Gearshift, Turbo & Doppler SFX</span><strong id="val-svol">${Math.round(prefs.sfxVolume * 100)}%</strong></div>
              <input type="range" class="modern-slider" id="rng-svol" min="0" max="1" step="0.05"
                value="${prefs.sfxVolume}" style="${sliderFillStyle(prefs.sfxVolume, 0, 1)}" />
            </div>
            <label class="modern-switch" style="margin-top:4px">
              <input type="checkbox" id="set-voice-enable" ${prefs.voiceEnabled ? 'checked' : ''} />
              <span class="switch-track"></span>
              <span class="switch-lbl">Story Character Voice Acting</span>
            </label>
            <div class="set-slider">
              <div class="slider-lbl-row"><span>Story Voiceover Level</span><strong id="val-vvol">${Math.round(prefs.voiceVolume * 100)}%</strong></div>
              <input type="range" class="modern-slider" id="rng-vvol" min="0" max="1" step="0.05"
                value="${prefs.voiceVolume}" style="${sliderFillStyle(prefs.voiceVolume, 0, 1)}" />
            </div>
          </div>
        </div>
      </div>
    `;

    this.bindIntensityPills('set-traf', () => this.renderSettings());

    const sync = (): void => {
      inp.mouseSteerEnabled = (this.root.querySelector('#set-mouse-enable') as HTMLInputElement).checked;
      inp.mousePointerLock = (this.root.querySelector('#set-mouse-lock') as HTMLInputElement).checked;
      prefs.autoThrottle = (this.root.querySelector('#set-auto-throttle') as HTMLInputElement).checked;

      const updateSlider = (id: string): number => {
        const el = this.root.querySelector(id) as HTMLInputElement;
        const val = Number(el.value);
        el.setAttribute('style', sliderFillStyle(val, Number(el.min), Number(el.max)));
        return val;
      };

      inp.mouseSensitivity = updateSlider('#rng-msens');
      inp.mouseDeadzone = updateSlider('#rng-mdz');
      inp.keySteerSensitivity = updateSlider('#rng-ksens');
      inp.gamepadSensitivity = updateSlider('#rng-gsens');
      inp.gamepadDeadzone = updateSlider('#rng-gdz');
      prefs.baseFov = updateSlider('#rng-fov');
      prefs.masterVolume = updateSlider('#rng-mvol');
      prefs.engineVolume = updateSlider('#rng-evol');
      prefs.sfxVolume = updateSlider('#rng-svol');
      prefs.voiceVolume = updateSlider('#rng-vvol');
      prefs.voiceEnabled = (this.root.querySelector('#set-voice-enable') as HTMLInputElement).checked;

      this.root.querySelector('#val-msens')!.textContent = `${inp.mouseSensitivity.toFixed(2)}×`;
      this.root.querySelector('#val-mdz')!.textContent = `${Math.round(inp.mouseDeadzone * 100)}%`;
      this.root.querySelector('#val-ksens')!.textContent = `${inp.keySteerSensitivity.toFixed(2)}×`;
      this.root.querySelector('#val-gsens')!.textContent = `${inp.gamepadSensitivity.toFixed(2)}×`;
      this.root.querySelector('#val-gdz')!.textContent = `${Math.round(inp.gamepadDeadzone * 100)}%`;
      this.root.querySelector('#val-fov')!.textContent = `${prefs.baseFov}°`;
      this.root.querySelector('#val-mvol')!.textContent = `${Math.round(prefs.masterVolume * 100)}%`;
      this.root.querySelector('#val-evol')!.textContent = `${Math.round(prefs.engineVolume * 100)}%`;
      this.root.querySelector('#val-svol')!.textContent = `${Math.round(prefs.sfxVolume * 100)}%`;
      this.root.querySelector('#val-vvol')!.textContent = `${Math.round(prefs.voiceVolume * 100)}%`;

      this.persistence.saveProfile();
      this.cb.onSettingsChanged();
    };

    this.root.querySelectorAll('input').forEach((el) => el.addEventListener('input', sync));
    this.root.querySelector('#btn-set-back')!.addEventListener('click', () => this.showScreen('main'));
  }

  private renderPauseMenu(): void {
    this.root.innerHTML = `
      <div class="overlay-card pause-card">
        <div class="panel-kicker">RUN PAUSED</div>
        <h2>PAUSED</h2>
        <div class="overlay-buttons">
          <button type="button" class="primary-btn" id="btn-resume">▶ RESUME (<kbd>ESC</kbd>)</button>
          <button type="button" class="sec-btn" id="btn-pause-restart">↻ INSTANT RESTART (<kbd>R</kbd>)</button>
          <button type="button" class="sec-btn" id="btn-pause-quit">✕ EXIT TO MENU</button>
        </div>
      </div>
    `;
    this.root.querySelector('#btn-resume')!.addEventListener('click', () => this.cb.onResumeGame());
    this.root.querySelector('#btn-pause-restart')!.addEventListener('click', () => this.cb.onInstantRestart());
    this.root.querySelector('#btn-pause-quit')!.addEventListener('click', () => this.cb.onReturnMainMenu());
  }

  private renderCrashOverlay(summary: CrashSummary): void {
    const causeText = summary.reason === 'barrier' ? 'GUARDRAIL IMPACT' : 'TRAFFIC COLLISION';

    if (summary.isEndless) {
      const km = (summary.distanceMeters / 1000).toFixed(2);
      const bestKm = (summary.bestEndlessMeters / 1000).toFixed(2);
      this.root.innerHTML = `
        <div class="overlay-card finish-card" id="crash-click-zone">
          <div class="panel-kicker">${causeText} AT ${Math.round(summary.speedAtImpactKmh)} KM/H</div>
          <h2 class="finish-title">${summary.isNewEndlessRecord ? '🏆 NEW RECORD!' : 'RUN ENDED'}</h2>
          <div class="finish-time">${km} KM</div>
          <div class="finish-pb ${summary.isNewEndlessRecord ? 'is-pb' : ''}">
            BEST DISTANCE: ${bestKm} KM
          </div>
          ${summary.consolationCash > 0
            ? `<div class="cash-earned-pill">+${formatCash(summary.consolationCash)} BANKED</div>`
            : ''}
          <div class="overlay-buttons">
            <button type="button" class="primary-btn" id="btn-crash-retry">↻ RUN AGAIN (<kbd>R</kbd>)</button>
            <button type="button" class="sec-btn" id="btn-crash-freerun-cfg">⚙ CHANGE SETUP</button>
            <button type="button" class="sec-btn" id="btn-crash-menu">MENU</button>
          </div>
        </div>
      `;

      this.root.querySelector('#btn-crash-retry')!.addEventListener('click', (e) => {
        e.stopPropagation();
        this.cb.onInstantRestart();
      });
      this.root.querySelector('#btn-crash-freerun-cfg')!.addEventListener('click', (e) => {
        e.stopPropagation();
        this.cb.onReturnMainMenu();
        this.showScreen('freerun');
      });
      this.root.querySelector('#btn-crash-menu')!.addEventListener('click', (e) => {
        e.stopPropagation();
        this.cb.onReturnMainMenu();
      });
      this.root.querySelector('#crash-click-zone')!.addEventListener('click', () => {
        this.cb.onInstantRestart();
      });
      return;
    }

    this.root.innerHTML = `
      <div class="overlay-card crash-card" id="crash-click-zone">
        <div class="crash-flash-tag">${causeText} · ${Math.round(summary.speedAtImpactKmh)} KM/H</div>
        <h2 class="crash-title">CRASHED</h2>
        <div class="crash-progress">${summary.progressPct.toFixed(1)}% COMPLETED</div>
        ${summary.consolationCash > 0
          ? `<div class="cash-earned-pill">+${formatCash(summary.consolationCash)} DISTANCE & NEAR-MISS CASH</div>`
          : ''}
        <div class="overlay-buttons">
          <button type="button" class="primary-btn danger-btn" id="btn-crash-retry">↻ PRESS [R] OR CLICK TO RESTART</button>
          ${summary.isCareer
            ? `<button type="button" class="sec-btn" id="btn-crash-career-garage">🔧 UPGRADE CAR</button>`
            : ''}
          ${summary.isMultiplayer && summary.hasSurvivors
            ? `<button type="button" class="sec-btn" id="btn-crash-spectate">💺 RIDE SHOTGUN SPECTATE</button>`
            : ''}
          <button type="button" class="sec-btn" id="btn-crash-menu">MENU</button>
        </div>
      </div>
    `;

    this.root.querySelector('#btn-crash-retry')!.addEventListener('click', (e) => {
      e.stopPropagation();
      this.cb.onInstantRestart();
    });
    const cgBtn = this.root.querySelector('#btn-crash-career-garage');
    if (cgBtn) {
      cgBtn.addEventListener('click', (e) => {
        e.stopPropagation();
        this.cb.onReturnMainMenu();
        this.garagePreviewCarId = this.persistence.profile.selectedCarId;
        this.garageReturnScreen = 'career';
        this.showScreen('garage');
      });
    }
    const specBtn = this.root.querySelector('#btn-crash-spectate');
    if (specBtn) {
      specBtn.addEventListener('click', (e) => {
        e.stopPropagation();
        this.cb.onEnterRideAlongNow();
      });
    }
    this.root.querySelector('#btn-crash-menu')!.addEventListener('click', (e) => {
      e.stopPropagation();
      this.cb.onReturnMainMenu();
    });
    this.root.querySelector('#crash-click-zone')!.addEventListener('click', () => {
      this.cb.onInstantRestart();
    });
  }

  private renderFinishScreen(summary: FinishSummary): void {
    const pbText = summary.isNewPB
      ? (summary.prevPB !== null
          ? `NEW PERSONAL BEST! (${formatSignedDelta(summary.finalTimeSec - summary.prevPB)})`
          : 'NEW PERSONAL BEST! GHOST SAVED')
      : (summary.prevPB !== null
          ? `${formatSignedDelta(summary.finalTimeSec - summary.prevPB)} vs PB (${formatRaceTime(summary.prevPB)})`
          : '');

    const careerBanner = summary.careerMissionTitle
      ? `<div class="career-result-tag ${summary.careerMissionCleared ? 'cleared' : ''}">
           ${summary.careerMissionCleared ? `✓ MISSION CLEARED: ${summary.careerMissionTitle.toUpperCase()}` : `FINISHED · BEAT TARGET TIME TO ADVANCE`}
         </div>`
      : '';

    this.root.innerHTML = `
      <div class="overlay-card finish-card">
        <div class="panel-kicker">${summary.track.code} · ${summary.track.name.toUpperCase()}</div>
        <h2 class="finish-title">FINISH!</h2>
        ${careerBanner}
        <div class="finish-medal-badge medal-${summary.earnedMedal}">
          ${summary.earnedMedal.toUpperCase()} MEDAL
        </div>
        <div class="finish-time">${formatRaceTime(summary.finalTimeSec)}</div>
        <div class="cash-earned-pill">+${formatCash(summary.earnedCash)} EARNED (BANK: ${formatCash(this.persistence.profile.cash)})</div>
        <div class="finish-pb ${summary.isNewPB ? 'is-pb' : ''}">${pbText}</div>

        <div class="finish-metrics">
          <div><label>PEAK SPEED</label><strong>${Math.round(summary.peakSpeedKmh)} km/h</strong></div>
          <div><label>NEAR MISSES</label><strong>${summary.nearMissCount}</strong></div>
        </div>

        <div class="overlay-buttons">
          <button type="button" class="primary-btn" id="btn-fin-next">▶ NEXT (<kbd>ENTER</kbd>)</button>
          <button type="button" class="sec-btn" id="btn-fin-retry">↻ RETRY (<kbd>R</kbd>)</button>
          <button type="button" class="sec-btn" id="btn-fin-garage">🔧 GARAGE</button>
          <button type="button" class="sec-btn" id="btn-fin-menu">MENU</button>
        </div>
      </div>
    `;

    this.root.querySelector('#btn-fin-next')!.addEventListener('click', () => this.cb.onNextTrackOrMission());
    this.root.querySelector('#btn-fin-retry')!.addEventListener('click', () => this.cb.onInstantRestart());
    this.root.querySelector('#btn-fin-garage')!.addEventListener('click', () => {
      const wasCareer = Boolean(summary.careerMissionTitle);
      this.cb.onReturnMainMenu();
      this.garagePreviewCarId = this.persistence.profile.selectedCarId;
      this.garageReturnScreen = wasCareer ? 'career' : 'main';
      this.showScreen('garage');
    });
    this.root.querySelector('#btn-fin-menu')!.addEventListener('click', () => this.cb.onReturnMainMenu());
  }

  private renderSplitFinishScreen(summary: SplitFinishSummary): void {
    const headline = summary.winner === 'p1'
      ? '🏆 PLAYER 1 (WASD) WINS!'
      : (summary.winner === 'p2' ? '🏆 PLAYER 2 (ARROWS) WINS!' : '⚡ DEAD HEAT DRAW!');

    const p1Stat = summary.p1Finished
      ? `FINISHED IN ${formatRaceTime(summary.p1TimeSec)}`
      : `CRASHED AT ${summary.p1Pct.toFixed(1)}%`;
    const p2Stat = summary.p2Finished
      ? `FINISHED IN ${formatRaceTime(summary.p2TimeSec)}`
      : `CRASHED AT ${summary.p2Pct.toFixed(1)}%`;

    this.root.innerHTML = `
      <div class="overlay-card finish-card">
        <div class="panel-kicker">2-PLAYER SPLIT-SCREEN DUEL · ${summary.track.name.toUpperCase()}</div>
        <h2 class="finish-title">${headline}</h2>

        <div class="finish-standings">
          <div class="st-row ${summary.winner === 'p1' ? 'is-you' : ''}">
            <span>PLAYER 1 (WASD)</span>
            <span>${p1Stat} · ${Math.round(summary.p1SpeedPeak)} km/h</span>
          </div>
          <div class="st-row ${summary.winner === 'p2' ? 'is-you' : ''}">
            <span>PLAYER 2 (ARROWS)</span>
            <span>${p2Stat} · ${Math.round(summary.p2SpeedPeak)} km/h</span>
          </div>
        </div>

        <div class="overlay-buttons">
          <button type="button" class="primary-btn" id="btn-sp-rematch">↻ REMATCH (<kbd>R</kbd>)</button>
          <button type="button" class="sec-btn" id="btn-sp-setup">CHANGE CARS / TRACK</button>
          <button type="button" class="sec-btn" id="btn-sp-menu">MAIN MENU</button>
        </div>
      </div>
    `;

    this.root.querySelector('#btn-sp-rematch')!.addEventListener('click', () => this.cb.onInstantRestart());
    this.root.querySelector('#btn-sp-setup')!.addEventListener('click', () => {
      this.cb.onReturnMainMenu();
      this.showScreen('split_setup');
    });
    this.root.querySelector('#btn-sp-menu')!.addEventListener('click', () => this.cb.onReturnMainMenu());
  }
}
