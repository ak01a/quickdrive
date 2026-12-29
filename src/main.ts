/**
 * Quickdrive 3D v3 — Master Game Controller & Multi-Mode Orchestrator.
 * Features:
 *   1. Endless Free Run Mode (Infinite road/traffic streaming + Car/Upgrade/Map/Time-of-Day/Traffic Studio!)
 *   2. 48 kHz Physical Crank-Angle Engine Audio + Continuous Press-and-Hold Revving
 *   3. Stabilized Uninterrupted Background Menu Car Cruise
 *   4. Flicker-Free 2-Player Split-Screen Duel (WASD vs. Arrow Keys with smoothed per-player FOV)
 *   5. 6-Chapter Story Career Mode ("Midnight Syndicate: Highway Zero") & 12P Online Ride-Along
 */

import { AudioEngine } from './engine/AudioEngine.js';
import { GameLoop } from './engine/GameLoop.js';
import { type ControlSnapshot, InputManager } from './engine/InputManager.js';
import { type ColorRGB, type Mat4, clamp, damp, lerp, mat4Compose, mat4Create } from './engine/Math3D.js';
import { Renderer3D, type SceneAtmosphere } from './engine/Renderer3D.js';
import { EMPTY_UPGRADES, getCarById } from './entities/CarCatalog.js';
import { GhostPlayer, GhostRecorder } from './entities/GhostCar.js';
import { PlayerCar } from './entities/PlayerCar.js';
import { type PassengerActionType, type RivalDriverState } from './network/LocalRivalSimulator.js';
import { MultiplayerClient } from './network/MultiplayerClient.js';
import { SpectateManager } from './network/SpectateManager.js';
import { getCareerMission } from './ui/CareerData.js';
import { HUD } from './ui/HUD.js';
import { Menus } from './ui/Menus.js';
import { Persistence, formatCash } from './ui/Persistence.js';
import {
  type BiomeTheme,
  type TimeOfDayPreset,
  getBiomeTheme,
  resolveAtmosphere,
} from './world/BiomeThemes.js';
import { CollisionSystem, type NearMissEvent } from './world/CollisionSystem.js';
import {
  TRACK_CATALOG,
  type TrackDefinition,
  type TrafficIntensityPreset,
  getTrackById,
} from './world/TrackCatalog.js';
import { type RoadFrame, TrackGenerator } from './world/TrackGenerator.js';
import { TrafficManager } from './world/TrafficManager.js';

type PlayPhase =
  | 'menu_attract'
  | 'racing'
  | 'split_racing'
  | 'crash_slowmo'
  | 'crashed_overlay'
  | 'spectating'
  | 'finished'
  | 'split_finished'
  | 'paused';

type ActiveMode = 'endless_freerun' | 'sprint' | 'career' | 'split' | 'multiplayer';

interface SparkParticle {
  x: number; y: number; z: number;
  vx: number; vy: number; vz: number;
  life: number;
  maxLife: number;
  r: number; g: number; b: number;
}

interface EjectedRider {
  x: number; y: number; z: number;
  vx: number; vy: number; vz: number;
  fwdX: number; fwdZ: number;
  approxS: number;
  yaw: number; pitch: number; roll: number;
  yawVel: number; pitchVel: number; rollVel: number;
  paintRgb: ColorRGB;
  groundY: number;
  bounces: number;
}

interface WreckEmitter {
  car: PlayerCar;
  age: number;
  fireAcc: number;
  smokeAcc: number;
  emberAcc: number;
}

interface WreckParticle {
  kind: 'fire' | 'smoke';
  x: number; y: number; z: number;
  vx: number; vy: number; vz: number;
  age: number;
  maxLife: number;
  startSize: number;
  endSize: number;
  rot: number;
  rotVel: number;
  r: number; g: number; b: number;
  alpha: number;
}

class QuickdriveGame {
  private readonly renderer: Renderer3D;
  private readonly input: InputManager;
  private readonly audio: AudioEngine;
  private readonly persistence: Persistence;
  private readonly trackGen: TrackGenerator;
  private readonly traffic: TrafficManager;
  private readonly collisionsP1: CollisionSystem;
  private readonly collisionsP2: CollisionSystem;
  private readonly player: PlayerCar;
  private readonly player2: PlayerCar;
  private readonly menuCar: PlayerCar;
  private readonly ghostRecorder: GhostRecorder;
  private readonly ghostPlayer: GhostPlayer;
  private readonly mp: MultiplayerClient;
  private readonly spectate: SpectateManager;
  private readonly hud: HUD;
  private readonly menus: Menus;
  private readonly loop: GameLoop;
  private readonly flashEl: HTMLElement;

  private phase: PlayPhase = 'menu_attract';
  private activeMode: ActiveMode = 'endless_freerun';
  private activeCareerMissionId: number | null = null;

  private activeTrack: TrackDefinition;
  private activeBiome: BiomeTheme;
  private activeTimeOfDay: TimeOfDayPreset = 'default';
  private activeAtmosphere: SceneAtmosphere;
  private activeDefaultLights = false;

  private runTimeSec = 0;
  private attractTimeSec = 0;
  private menuCruiseS = 40;
  private crashSlowmoTimer = 0;
  private lastCrashReason: 'traffic' | 'barrier' = 'traffic';
  private impactSpeedKmh = 0;

  private peakSpeedKmh = 0;
  private nearMissCount = 0;
  private nearMissEvents: NearMissEvent[] = [];

  // 2-Player Split-Screen state (with dedicated smooth FOVs to prevent any Nitro flicker!)
  private p1CamMode: 'cockpit' | 'chase' = 'chase';
  private p2CamMode: 'cockpit' | 'chase' = 'chase';
  private p1SmoothFov = 72;
  private p2SmoothFov = 72;
  private p1MotionBlur = 0;
  private p2MotionBlur = 0;
  private p1FinishTime = 0;
  private p2FinishTime = 0;
  private p1PeakSpeed = 0;
  private p2PeakSpeed = 0;

  private sparks: SparkParticle[] = [];
  private ejectedRiders: EjectedRider[] = [];
  private wreckEmitters: WreckEmitter[] = [];
  private wreckParticles: WreckParticle[] = [];
  private ragdollMat: Mat4 = mat4Create();
  private ragdollShadowMat: Mat4 = mat4Create();
  private crashSampleFrame: RoadFrame = {
    px: 0, py: 0, pz: 0, fx: 0, fy: 0, fz: -1,
    rx: 1, ry: 0, rz: 0, ux: 0, uy: 1, uz: 0,
    yaw: 0, pitch: 0, bank: 0,
  };
  private crashTmpPos: ColorRGB = [0, 0, 0];
  private crashTmpFwd: ColorRGB = [0, 0, -1];

  private smoothFov = 72;
  private smoothCamBank = 0;
  private smoothMotionBlur = 0;
  private shakeIntensity = 0;

  private camFrame: RoadFrame = {
    px: 0, py: 0, pz: 0, fx: 0, fy: 0, fz: -1,
    rx: 1, ry: 0, rz: 0, ux: 0, uy: 1, uz: 0,
    yaw: 0, pitch: 0, bank: 0,
  };
  private lookFrame: RoadFrame = {
    px: 0, py: 0, pz: 0, fx: 0, fy: 0, fz: -1,
    rx: 1, ry: 0, rz: 0, ux: 0, uy: 1, uz: 0,
    yaw: 0, pitch: 0, bank: 0,
  };

  constructor() {
    const canvas = document.getElementById('game-canvas') as HTMLCanvasElement;
    const uiRoot = document.getElementById('ui-root') as HTMLElement;
    this.flashEl = document.getElementById('screen-flash') as HTMLElement;

    this.persistence = new Persistence();
    this.renderer = new Renderer3D(canvas);
    this.input = new InputManager(canvas);
    this.audio = new AudioEngine();
    this.trackGen = new TrackGenerator(this.renderer);
    this.traffic = new TrafficManager(this.renderer, this.trackGen);
    this.collisionsP1 = new CollisionSystem();
    this.collisionsP2 = new CollisionSystem();

    this.player = new PlayerCar(this.renderer);
    this.player2 = new PlayerCar(this.renderer, this.player.carMeshes, this.player.crashedBikeMeshes);
    this.menuCar = new PlayerCar(this.renderer, this.player.carMeshes, this.player.crashedBikeMeshes);

    this.player.onGearShift = (_newGear, isUpshift) => {
      if (this.phase === 'racing' || this.phase === 'split_racing') {
        this.audio.playGearShift(this.player.spec.soundProfile, isUpshift);
      }
    };
    this.player2.onGearShift = (_newGear, isUpshift) => {
      if (this.phase === 'split_racing') {
        this.audio.playGearShift(this.player2.spec.soundProfile, isUpshift);
      }
    };

    this.ghostRecorder = new GhostRecorder();
    this.ghostPlayer = new GhostPlayer();
    this.mp = new MultiplayerClient();
    this.spectate = new SpectateManager();

    this.applySettingsFromProfile();

    this.activeTrack = getTrackById(this.persistence.profile.selectedTrackId);
    this.activeBiome = getBiomeTheme(this.activeTrack.biomeId);
    const resolved = resolveAtmosphere(this.activeBiome, 'default');
    this.activeAtmosphere = resolved.atmosphere;
    this.activeDefaultLights = resolved.defaultHeadlights;

    this.loadTrackWorld(this.activeTrack, 'normal', false, 'default');

    const selCarId = this.persistence.profile.selectedCarId;
    this.player.setCarAndPaint(
      selCarId,
      this.persistence.getCarColor(selCarId),
      this.persistence.getCarUpgrades(selCarId)
    );
    // Lock a dedicated, unchanging hero car for the background menu highway cruise!
    this.menuCar.setCarAndPaint(selCarId, this.persistence.getCarColor(selCarId), EMPTY_UPGRADES);
    this.menuCar.speedMps = 40;
    this.menuCar.lateralOffset = this.trackGen.getLaneOffset(Math.min(this.activeTrack.laneCount - 1, 1));
    this.resetPlayerOnGrid();

    this.hud = new HUD(uiRoot);
    this.hud.onSpectateSwitch = (delta) => {
      const t = this.spectate.cycleTarget(this.mp, delta);
      if (t) this.hud.showCallout(`RIDING WITH ${t.name.toUpperCase()}`, 'cyan', 0.8);
    };
    this.hud.onPassengerActionClick = (act) => {
      this.spectate.triggerAction(act, this.mp, this.audio, (msg) => {
        this.hud.showCallout(msg, 'cyan', 0.75);
      });
    };
    this.hud.onQuickRestartClick = () => {
      this.instantRestart();
    };

    this.menus = new Menus(uiRoot, this.persistence, this.mp, {
      onStartEndlessFreeRun: () => this.startEndlessFreeRun(),
      onStartSprintTrack: (trackId) => this.startSprintRun(trackId),
      onStartCareerMission: (missionId) => this.startCareerMissionRun(missionId),
      onStartSplitScreenDuel: (trackId) => this.startSplitScreenRun(trackId),
      onStartMultiplayerRace: (trackId) => {
        this.mp.requestRaceStart(trackId);
        this.startMultiplayerRun(trackId);
      },
      onInstantRestart: () => this.instantRestart(),
      onNextTrackOrMission: () => this.advanceToNextTrackOrMission(),
      onResumeGame: () => this.resumeFromPause(),
      onReturnMainMenu: () => this.returnToMainMenu(),
      onCarEquipped: (carId, colorHex) => {
        // Keep background menuCar completely unchanged while in menus; update active race car only
        if (this.phase !== 'menu_attract') {
          this.player.setCarAndPaint(carId, colorHex, this.persistence.getCarUpgrades(carId));
        }
      },
      onHoldRevStart: (carId) => {
        const sp = getCarById(carId);
        this.audio.startHoldRev(sp.soundProfile, sp.idleRpm, sp.redlineRpm);
      },
      onHoldRevStop: () => {
        this.audio.stopHoldRev();
      },
      onCarPurchasedOrUpgraded: (carId) => {
        this.audio.playPurchaseChime();
        if (this.phase !== 'menu_attract' && carId === this.persistence.profile.selectedCarId) {
          this.player.setCarAndPaint(
            carId,
            this.persistence.getCarColor(carId),
            this.persistence.getCarUpgrades(carId)
          );
        }
      },
      onPreviewWorldChanged: (trackId, timeOfDay = 'default') => {
        this.loadTrackWorld(getTrackById(trackId), this.persistence.profile.prefs.trafficIntensity, false, timeOfDay);
      },
      onSettingsChanged: () => {
        this.applySettingsFromProfile();
        this.traffic.loadTrack(this.activeTrack, this.persistence.profile.prefs.trafficIntensity, this.trackGen.isEndless);
      },
      onEnterRideAlongNow: () => this.enterSpectateMode(),
      onStoryVoiceBlip: (pitchHz) => this.audio.playStoryBlip(pitchHz),
      onStoryCutsceneWhoosh: () => this.audio.playCutsceneTransition(),
      onSpeakStoryLine: (text, charId, onEnd) => this.audio.speakStoryLine(text, charId, onEnd),
      onStopStoryVoice: () => this.audio.stopStoryVoice(),
    });

    this.setupMultiplayerHooks();
    this.setupGlobalShortcuts();

    const unlockOnce = (): void => {
      this.audio.unlock();
    };
    window.addEventListener('pointerdown', unlockOnce, { passive: true });
    window.addEventListener('keydown', unlockOnce, { passive: true });

    this.loop = new GameLoop(
      (dt) => this.update(dt),
      (dt, elapsedSec) => this.render(dt, elapsedSec)
    );
    this.loop.start();
  }

  private setupMultiplayerHooks(): void {
    this.mp.onLobbyChanged = () => {
      this.menus.refreshMultiplayerIfOpen();
    };
    this.mp.onRemoteRaceStart = (trackId) => {
      if (this.phase === 'menu_attract' || this.menus.currentScreen === 'multiplayer') {
        this.startMultiplayerRun(trackId);
      }
    };
    this.mp.onStatusFeed = (message) => {
      this.hud.pushFeedMessage(message);
    };
    this.mp.onPassengerActionReceived = (fromName, targetId, action) => {
      if (targetId === this.mp.localId && this.phase === 'racing') {
        this.applyLocalPassengerInteraction(fromName, action);
      }
    };
  }

  private applyLocalPassengerInteraction(fromName: string, action: PassengerActionType): void {
    if (action === 'horn') {
      this.player.triggerRemoteHorn();
      this.audio.playHornBurst(0.26);
      this.hud.pushFeedMessage(`📣 ${fromName} honked your horn!`);
    } else if (action === 'lights') {
      this.player.triggerHeadlightFlash();
      this.audio.playHeadlightClick(true);
      this.hud.pushFeedMessage(`💡 ${fromName} flashed your headlights!`);
    } else if (action === 'wipers') {
      this.player.triggerWasherWipers();
      this.audio.playWasherSprayAndWipers();
      this.hud.pushFeedMessage(`💦 ${fromName} sprayed your windshield!`);
    }
  }

  private setupGlobalShortcuts(): void {
    window.addEventListener('keydown', (e) => {
      const tag = (e.target as HTMLElement | null)?.tagName;
      if (tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT') return;

      if (e.code === 'Enter' && this.phase === 'finished') {
        e.preventDefault();
        this.advanceToNextTrackOrMission();
      }
    });
  }

  private applySettingsFromProfile(): void {
    const prof = this.persistence.profile;
    this.input.settings = { ...prof.input };
    this.player.autoThrottle = prof.prefs.autoThrottle;
    this.player2.autoThrottle = prof.prefs.autoThrottle;
    this.smoothFov = prof.prefs.baseFov;
    this.p1SmoothFov = prof.prefs.baseFov;
    this.p2SmoothFov = prof.prefs.baseFov;
    this.audio.setVolumes(
      prof.prefs.masterVolume,
      prof.prefs.engineVolume,
      prof.prefs.sfxVolume,
      prof.prefs.muted,
      prof.prefs.voiceVolume,
      prof.prefs.voiceEnabled
    );
  }

  private loadTrackWorld(
    track: TrackDefinition,
    intensity: TrafficIntensityPreset,
    endless: boolean,
    timeOfDay: TimeOfDayPreset = 'default'
  ): void {
    this.activeTrack = track;
    this.activeBiome = getBiomeTheme(track.biomeId);
    this.activeTimeOfDay = timeOfDay;
    const resolved = resolveAtmosphere(this.activeBiome, timeOfDay);
    this.activeAtmosphere = resolved.atmosphere;
    this.activeDefaultLights = resolved.defaultHeadlights;

    this.trackGen.loadTrack(track, endless);
    this.traffic.loadTrack(track, intensity, endless);
    if (!endless) {
      this.ghostPlayer.load(this.persistence.loadGhost(track.id));
    } else {
      this.ghostPlayer.load(null);
    }
  }

  private resetPlayerOnGrid(): void {
    const track = this.activeTrack;
    const oncomingSplit = track.twoWay ? Math.floor(track.laneCount / 2) : 0;
    const startLane = Math.min(track.laneCount - 1, oncomingSplit + Math.floor((track.laneCount - oncomingSplit) * 0.5));
    const startLat = this.trackGen.getLaneOffset(startLane);
    this.player.resetAtStart(startLat, this.activeDefaultLights);
  }

  private startEndlessFreeRun(): void {
    this.audio.unlock();
    const fr = this.persistence.profile.freeRun;
    this.activeMode = 'endless_freerun';
    this.activeCareerMissionId = null;
    this.mp.leaveMultiplayer();
    this.loadTrackWorld(getTrackById(fr.trackId), fr.trafficIntensity, true, fr.timeOfDay);
    this.instantRestart();
  }

  private startSprintRun(trackId: number): void {
    this.audio.unlock();
    this.activeMode = 'sprint';
    this.activeCareerMissionId = null;
    this.persistence.profile.selectedTrackId = trackId;
    this.persistence.saveProfile();
    this.mp.leaveMultiplayer();
    this.loadTrackWorld(getTrackById(trackId), this.persistence.profile.prefs.trafficIntensity, false, 'default');
    this.instantRestart();
  }

  private startCareerMissionRun(missionId: number): void {
    this.audio.unlock();
    const mission = getCareerMission(missionId);
    this.activeMode = 'career';
    this.activeCareerMissionId = mission.id;
    this.persistence.profile.activeCareerMissionId = mission.id;
    this.persistence.profile.selectedTrackId = mission.trackId;

    if (!this.persistence.isCarOwned(this.persistence.profile.selectedCarId)) {
      this.persistence.profile.selectedCarId = this.persistence.profile.ownedCarIds[0] ?? 'hachi-ae86';
    }
    this.persistence.saveProfile();

    this.mp.leaveMultiplayer();
    this.loadTrackWorld(getTrackById(mission.trackId), mission.trafficIntensity, false, 'default');
    this.instantRestart();
    // Play concise in-character radio comms launch voice line as the mission starts!
    this.audio.speakStoryLine(mission.launchVoiceLine, mission.voiceId);
  }

  private startSplitScreenRun(trackId: number): void {
    this.audio.unlock();
    this.activeMode = 'split';
    this.activeCareerMissionId = null;
    this.persistence.profile.selectedTrackId = trackId;
    this.persistence.saveProfile();
    this.mp.leaveMultiplayer();
    this.loadTrackWorld(getTrackById(trackId), this.persistence.profile.prefs.trafficIntensity, false, 'default');
    this.instantRestart();
  }

  private startMultiplayerRun(trackId: number): void {
    this.audio.unlock();
    this.activeMode = 'multiplayer';
    this.activeCareerMissionId = null;
    this.persistence.profile.selectedTrackId = trackId;
    this.persistence.saveProfile();
    const track = getTrackById(trackId);
    this.loadTrackWorld(track, this.persistence.profile.prefs.trafficIntensity, false, 'default');
    this.mp.enabled = true;
    this.instantRestart();
  }

  private instantRestart(): void {
    this.audio.unlock();
    this.audio.stopStoryVoice();
    const prof = this.persistence.profile;

    this.runTimeSec = 0;
    this.crashSlowmoTimer = 0;
    this.peakSpeedKmh = 0;
    this.nearMissCount = 0;
    this.clearCrashEffects();
    this.smoothMotionBlur = 0;
    this.p1MotionBlur = 0;
    this.p2MotionBlur = 0;
    this.shakeIntensity = 0;
    this.flashEl.classList.remove('active');
    this.hud.clearFeed();
    this.input.resetTransientSteer();
    this.spectate.reset();

    if (this.activeMode === 'split') {
      // Fresh random traffic seed on every 2P Split-Screen race & restart!
      this.traffic.loadTrack(this.activeTrack, prof.prefs.trafficIntensity, false);
      this.player.setCarAndPaint(prof.splitP1CarId, prof.splitP1Color, EMPTY_UPGRADES);
      this.player2.setCarAndPaint(prof.splitP2CarId, prof.splitP2Color, EMPTY_UPGRADES);

      const oncomingSplit = this.activeTrack.twoWay ? Math.floor(this.activeTrack.laneCount / 2) : 0;
      const p1Lane = Math.min(this.activeTrack.laneCount - 1, oncomingSplit);
      const p2Lane = Math.min(this.activeTrack.laneCount - 1, oncomingSplit + 1);
      const p1Lat = this.trackGen.getLaneOffset(p1Lane);
      const p2Lat = p2Lane !== p1Lane ? this.trackGen.getLaneOffset(p2Lane) : p1Lat + 2.4;

      this.player.resetAtStart(p1Lat, this.activeDefaultLights);
      this.player2.resetAtStart(p2Lat, this.activeDefaultLights);

      this.p1CamMode = 'chase';
      this.p2CamMode = 'chase';
      this.p1SmoothFov = prof.prefs.baseFov;
      this.p2SmoothFov = prof.prefs.baseFov;
      this.p1FinishTime = 0;
      this.p2FinishTime = 0;
      this.p1PeakSpeed = 0;
      this.p2PeakSpeed = 0;

      this.collisionsP1.resetRun();
      this.collisionsP2.resetRun();
      this.menus.showScreen('none');
      this.input.setGameplayActive(true);
      this.phase = 'split_racing';
      this.traffic.update(0, 0);
      this.audio.playCountdownBeep(true);
      this.hud.showCallout('2P DUEL — GO!', 'cyan', 0.65);
      return;
    }

    if (this.activeMode === 'endless_freerun') {
      const fr = prof.freeRun;
      this.loadTrackWorld(getTrackById(fr.trackId), fr.trafficIntensity, true, fr.timeOfDay);
      this.player.setCarAndPaint(fr.carId, fr.colorHex, fr.upgrades);
    } else {
      const selCarId = prof.selectedCarId;
      this.player.setCarAndPaint(
        selCarId,
        this.persistence.getCarColor(selCarId),
        this.persistence.getCarUpgrades(selCarId)
      );
      if (this.activeMode === 'career' && this.activeCareerMissionId !== null) {
        const m = getCareerMission(this.activeCareerMissionId);
        this.traffic.loadTrack(this.activeTrack, m.trafficIntensity, false);
      } else {
        this.traffic.loadTrack(this.activeTrack, prof.prefs.trafficIntensity, false);
      }
    }

    this.resetPlayerOnGrid();
    this.collisionsP1.resetRun();
    this.ghostRecorder.reset();
    if (this.activeMode !== 'endless_freerun') {
      this.ghostPlayer.load(this.persistence.loadGhost(this.activeTrack.id));
    } else {
      this.ghostPlayer.load(null);
    }

    if (this.mp.enabled) {
      this.mp.beginMultiplayerRound(this.activeTrack, this.trackGen, this.activeDefaultLights);
    }

    this.menus.showScreen('none');
    this.input.setGameplayActive(true);
    this.phase = 'racing';

    this.traffic.update(0, 0);
    if (this.activeMode !== 'endless_freerun') {
      this.ghostRecorder.recordTick(0, this.player.s, this.player.lateralOffset, 0, 0);
    }
    this.audio.playCountdownBeep(true);
    this.hud.showCallout(this.activeMode === 'endless_freerun' ? 'ENDLESS FREE RUN!' : 'GO!', 'cyan', 0.65);
  }

  private advanceToNextTrackOrMission(): void {
    if (this.activeMode === 'career' && this.activeCareerMissionId !== null) {
      const nextMid = Math.min(
        this.persistence.profile.unlockedCareerMissionId,
        this.activeCareerMissionId + 1
      );
      this.startCareerMissionRun(nextMid);
      return;
    }

    const nextId = (this.activeTrack.id + 1) % TRACK_CATALOG.length;
    if (this.mp.enabled) {
      this.mp.requestRaceStart(nextId);
      this.startMultiplayerRun(nextId);
    } else {
      this.startSprintRun(nextId);
    }
  }

  private resumeFromPause(): void {
    if (this.phase !== 'paused') return;
    this.menus.showScreen('none');
    this.input.setGameplayActive(true);
    this.phase = this.activeMode === 'split' ? 'split_racing' : 'racing';
  }

  private returnToMainMenu(): void {
    const returnScreen = this.activeMode === 'career' ? 'career' : 'main';
    this.phase = 'menu_attract';
    this.clearCrashEffects();
    this.smoothMotionBlur = 0;
    this.p1MotionBlur = 0;
    this.p2MotionBlur = 0;
    this.spectate.reset();
    this.input.setGameplayActive(false);
    this.audio.updateVehicleAudio(false, 'i4_na', 1000, 0, 0, 0, false, false, false);
    this.hud.clearFeed();

    // Ensure background attract highway is a finite loop with the player's equipped car
    this.loadTrackWorld(this.activeTrack, 'normal', false, 'default');
    const selCarId = this.persistence.profile.selectedCarId;
    this.player.setCarAndPaint(
      selCarId,
      this.persistence.getCarColor(selCarId),
      this.persistence.getCarUpgrades(selCarId)
    );
    this.menus.showScreen(returnScreen);
  }

  private enterSpectateMode(): void {
    const target = this.spectate.tryEnterPassengerSeat(this.mp);
    if (target) {
      this.phase = 'spectating';
      this.menus.showScreen('none');
      this.input.setGameplayActive(true);
      this.hud.showCallout(`PASSENGER SEAT · ${target.name.toUpperCase()}`, 'cyan', 1.2);
    } else {
      this.showCrashCard(0, false, 0);
    }
  }

  private showCrashCard(consolationCash: number, isNewEndlessRec: boolean, bestEndlessM: number): void {
    this.phase = 'crashed_overlay';
    this.input.setGameplayActive(false);
    const pct = clamp((this.player.s / this.activeTrack.lengthMeters) * 100, 0, 99.9);
    const survivors = this.mp.enabled ? this.spectate.getSurvivingRivals(this.mp).length > 0 : false;
    this.menus.showScreen('crashed', {
      progressPct: pct,
      distanceMeters: Math.max(0, this.player.s),
      bestEndlessMeters: bestEndlessM,
      isNewEndlessRecord: isNewEndlessRec,
      isEndless: this.activeMode === 'endless_freerun',
      speedAtImpactKmh: this.impactSpeedKmh,
      reason: this.lastCrashReason,
      consolationCash,
      isCareer: this.activeMode === 'career',
      isMultiplayer: this.mp.enabled,
      hasSurvivors: survivors,
    });
  }

  private triggerFlash(kind: 'crash' | 'nearmiss' | 'finish'): void {
    this.flashEl.className = `screen-flash flash-${kind}`;
    void this.flashEl.offsetWidth;
    this.flashEl.classList.add('active');
    window.setTimeout(() => {
      this.flashEl.classList.remove('active');
    }, kind === 'crash' ? 380 : 220);
  }

  private clearCrashEffects(): void {
    this.sparks.length = 0;
    this.ejectedRiders.length = 0;
    this.wreckEmitters.length = 0;
    this.wreckParticles.length = 0;
  }

  private triggerVehicleCrashSequence(
    car: PlayerCar,
    impactSpeedKmh: number,
    impactS: number,
    impactLat: number
  ): void {
    this.spawnCrashSparks(impactS, impactLat);

    // 1. Spawn & launch 3D driver / rider forward out of cockpit or saddle with inherited momentum & ragdoll tumble!
    const launchLocalY = car.isBike ? 1.05 : 0.98;
    const launchLocalZ = car.isBike ? -0.18 : -0.32;
    car.getWorldTransformPoint(this.trackGen, 0, launchLocalY, launchLocalZ, this.crashTmpPos, this.crashTmpFwd);

    const impactMps = Math.max(16, impactSpeedKmh / 3.6);
    const launchFwdSpeed = Math.max(21.0, impactMps * 0.70);
    const launchUpSpeed = 8.2 + clamp(impactMps * 0.08, 0, 5.2);
    const sideScatter = (Math.random() - 0.5) * 3.8;
    const rightX = -this.crashTmpFwd[2];
    const rightZ = this.crashTmpFwd[0];

    this.trackGen.sampleRoad(car.s, this.crashSampleFrame);
    const rollSign = Math.random() < 0.5 ? -1 : 1;

    this.ejectedRiders.push({
      x: this.crashTmpPos[0],
      y: this.crashTmpPos[1] + 0.22,
      z: this.crashTmpPos[2],
      vx: this.crashTmpFwd[0] * launchFwdSpeed + rightX * sideScatter,
      vy: this.crashTmpFwd[1] * launchFwdSpeed + launchUpSpeed,
      vz: this.crashTmpFwd[2] * launchFwdSpeed + rightZ * sideScatter,
      fwdX: this.crashTmpFwd[0],
      fwdZ: this.crashTmpFwd[2],
      approxS: car.s + 0.8,
      yaw: this.crashSampleFrame.yaw + car.relYaw,
      pitch: -0.52,
      roll: car.bodyRoll,
      yawVel: (Math.random() - 0.5) * 5.2,
      pitchVel: -(9.6 + Math.random() * 4.2),
      rollVel: rollSign * (4.8 + Math.random() * 3.8),
      paintRgb: [car.paintRgb[0], car.paintRgb[1], car.paintRgb[2]],
      groundY: this.crashSampleFrame.py + 0.34,
      bounces: 0,
    });

    // 2. Attach layered Fire + Billowing Dark Smoke emitter to wrecked vehicle's hood & cabin!
    this.wreckEmitters.push({
      car,
      age: 0,
      fireAcc: 0.1,
      smokeAcc: 0.1,
      emberAcc: 0,
    });

    // Immediate burst of initial explosion flames & thick dark smoke plumes
    for (let i = 0; i < 10; i++) {
      this.emitWreckFireAndSmoke(car, true, true);
    }
  }

  private emitWreckFireAndSmoke(car: PlayerCar, spawnFire: boolean, spawnSmoke: boolean): void {
    if (this.wreckParticles.length > 300) return;
    const L = car.spec.mesh.length;
    const w = car.spec.mesh.width;
    const isHood = Math.random() < 0.55;
    // Emit ABOVE the crumpled hood surface AND out of shattered cabin roof/windows so Chase Cam sees full flames & smoke!
    const lx = car.isBike
      ? (Math.random() - 0.5) * 0.24
      : (isHood ? (Math.random() - 0.5) * w * 0.48 : (Math.random() - 0.5) * w * 0.58);
    const ly = car.isBike
      ? 0.62
      : (isHood ? 0.90 + Math.random() * 0.16 : 1.22 + Math.random() * 0.18);
    const lz = car.isBike
      ? (isHood ? -0.10 : 0.26)
      : (isHood ? -L * 0.24 : 0.06 + (Math.random() - 0.5) * 0.36);

    car.getWorldTransformPoint(this.trackGen, lx, ly, lz, this.crashTmpPos, this.crashTmpFwd);

    if (spawnFire) {
      const tier = Math.random();
      let fr = 1.0, fg = 0.42, fb = 0.05;
      if (tier < 0.32) {
        // Incandescent yellow-white inner flame core
        fr = 1.0; fg = 0.86; fb = 0.32;
      } else if (tier > 0.72) {
        // Deep ember crimson-orange outer tongue
        fr = 0.96; fg = 0.18; fb = 0.03;
      }
      this.wreckParticles.push({
        kind: 'fire',
        x: this.crashTmpPos[0] + (Math.random() - 0.5) * 0.20,
        y: this.crashTmpPos[1] + Math.random() * 0.14,
        z: this.crashTmpPos[2] + (Math.random() - 0.5) * 0.20,
        vx: this.crashTmpFwd[0] * car.speedMps * 0.22 + (Math.random() - 0.5) * 1.5,
        vy: 2.5 + Math.random() * 2.8,
        vz: this.crashTmpFwd[2] * car.speedMps * 0.22 + (Math.random() - 0.5) * 1.5,
        age: 0,
        maxLife: 0.34 + Math.random() * 0.28,
        startSize: car.isBike ? 0.32 : (isHood ? 0.52 : 0.46),
        endSize: car.isBike ? 0.64 : 1.06,
        rot: Math.random() * Math.PI * 2,
        rotVel: (Math.random() - 0.5) * 4.8,
        r: fr, g: fg, b: fb,
        alpha: 0.94,
      });
    }

    if (spawnSmoke) {
      const shade = 0.065 + Math.random() * 0.065;
      this.wreckParticles.push({
        kind: 'smoke',
        x: this.crashTmpPos[0] + (Math.random() - 0.5) * 0.32,
        y: this.crashTmpPos[1] + 0.36 + Math.random() * 0.24,
        z: this.crashTmpPos[2] + (Math.random() - 0.5) * 0.32,
        vx: (Math.random() - 0.5) * 1.8,
        vy: 3.6 + Math.random() * 2.4,
        vz: (Math.random() - 0.5) * 1.8,
        age: 0,
        maxLife: 1.55 + Math.random() * 0.95,
        startSize: car.isBike ? 0.42 : 0.58,
        endSize: car.isBike ? 1.75 : 2.55,
        rot: Math.random() * Math.PI * 2,
        rotVel: (Math.random() - 0.5) * 1.6,
        r: shade, g: shade * 1.02, b: shade * 1.06,
        alpha: 0.84,
      });
    }
  }

  private updateCrashEffects(dt: number): void {
    // 1. Step 3D Ejected Riders (momentum, gravity, road bounce, asphalt scrape sparks & ragdoll tumble)
    for (let i = 0; i < this.ejectedRiders.length; i++) {
      const r = this.ejectedRiders[i];
      r.vy -= 22.5 * dt;
      const airDrag = Math.exp(-0.38 * dt);
      r.vx *= airDrag;
      r.vz *= airDrag;

      r.x += r.vx * dt;
      r.y += r.vy * dt;
      r.z += r.vz * dt;

      const alongSpeed = r.vx * r.fwdX + r.vz * r.fwdZ;
      r.approxS += Math.max(0, alongSpeed) * dt;
      this.trackGen.sampleRoad(r.approxS, this.crashSampleFrame);
      r.groundY = this.crashSampleFrame.py + 0.34;

      r.yaw += r.yawVel * dt;
      r.pitch += r.pitchVel * dt;
      r.roll += r.rollVel * dt;

      if (r.y <= r.groundY) {
        r.y = r.groundY;
        if (r.vy < -1.85 && r.bounces < 4) {
          r.vy = -r.vy * 0.42;
          r.vx *= 0.78;
          r.vz *= 0.78;
          r.pitchVel *= 0.74;
          r.rollVel *= 0.78;
          r.bounces++;
          // Emit scrape sparks when helmet/suit bounces on the asphalt!
          for (let s = 0; s < 8; s++) {
            this.sparks.push({
              x: r.x, y: r.y - 0.18, z: r.z,
              vx: r.vx * 0.45 + (Math.random() - 0.5) * 7.0,
              vy: 1.8 + Math.random() * 4.5,
              vz: r.vz * 0.45 + (Math.random() - 0.5) * 7.0,
              life: 0.25 + Math.random() * 0.25,
              maxLife: 0.5,
              r: 1.0, g: 0.72, b: 0.22,
            });
          }
        } else {
          r.vy = 0;
          const slideFriction = Math.exp(-3.2 * dt);
          r.vx *= slideFriction;
          r.vz *= slideFriction;
          r.pitchVel *= slideFriction;
          r.rollVel *= slideFriction;
          r.yawVel *= slideFriction;
          // Settle flat on road once sliding slows down
          r.pitch = damp(r.pitch, -Math.PI * 0.5, 4.0, dt);
        }
      }
    }

    // 2. Emit continuous roaring fire & billowing dark smoke from wrecked vehicles
    for (let i = 0; i < this.wreckEmitters.length; i++) {
      const em = this.wreckEmitters[i];
      em.age += dt;
      em.fireAcc += dt;
      em.smokeAcc += dt;
      em.emberAcc += dt;

      while (em.fireAcc >= 0.022) {
        em.fireAcc -= 0.022;
        this.emitWreckFireAndSmoke(em.car, true, false);
      }
      while (em.smokeAcc >= 0.042) {
        em.smokeAcc -= 0.042;
        this.emitWreckFireAndSmoke(em.car, false, true);
      }
      if (em.emberAcc >= 0.14) {
        em.emberAcc = 0;
        em.car.getWorldTransformPoint(this.trackGen, 0, 0.62, -0.45, this.crashTmpPos, this.crashTmpFwd);
        this.sparks.push({
          x: this.crashTmpPos[0],
          y: this.crashTmpPos[1],
          z: this.crashTmpPos[2],
          vx: (Math.random() - 0.5) * 6.5,
          vy: 4.5 + Math.random() * 7.0,
          vz: (Math.random() - 0.5) * 6.5,
          life: 0.35 + Math.random() * 0.35,
          maxLife: 0.7,
          r: 1.0, g: 0.58, b: 0.12,
        });
      }
    }

    // 3. Step wreck fire & billowing dark smoke particles
    for (let i = this.wreckParticles.length - 1; i >= 0; i--) {
      const p = this.wreckParticles[i];
      p.age += dt;
      if (p.age >= p.maxLife) {
        this.wreckParticles.splice(i, 1);
        continue;
      }
      if (p.kind === 'smoke') {
        p.vx += Math.sin(p.age * 4.5 + p.rot) * 0.85 * dt;
        p.vy = damp(p.vy, 3.4, 1.5, dt);
      } else {
        p.vy += 2.2 * dt;
      }
      p.x += p.vx * dt;
      p.y += p.vy * dt;
      p.z += p.vz * dt;
      p.rot += p.rotVel * dt;
    }

    this.updateSparks(dt);
  }

  private renderCrashEffects(): void {
    // 1. Render 3D tumbling Ejected Drivers/Riders + ground contact shadows
    for (let i = 0; i < this.ejectedRiders.length; i++) {
      const r = this.ejectedRiders[i];
      const heightAboveRoad = Math.max(0, r.y - r.groundY);
      const shadowScale = clamp(1.0 - heightAboveRoad * 0.14, 0.38, 1.0);
      mat4Compose(this.ragdollShadowMat, r.x, r.groundY - 0.31, r.z, r.yaw, 0, 0, 0.85 * shadowScale, 1.0, 1.15 * shadowScale);
      this.renderer.drawMesh(this.renderer.shadowMesh, this.ragdollShadowMat);

      mat4Compose(this.ragdollMat, r.x, r.y, r.z, r.yaw, r.pitch, r.roll);
      this.renderer.drawMesh(this.renderer.ejectedDriverMesh, this.ragdollMat, r.paintRgb);
    }

    // 2. Queue billowing dark smoke (alpha Mode 1) and roaring hood/cabin fire flames (additive Mode 3)
    for (let i = 0; i < this.wreckParticles.length; i++) {
      const p = this.wreckParticles[i];
      const t = clamp(p.age / p.maxLife, 0, 1);
      const size = lerp(p.startSize, p.endSize, p.kind === 'smoke' ? Math.pow(t, 0.72) : t);
      if (p.kind === 'smoke') {
        const env = Math.sin(Math.min(1, t * 3.8) * Math.PI * 0.5) * Math.pow(1.0 - t, 1.15);
        this.renderer.pushBillboardVfx(
          false,
          p.x, p.y, p.z,
          size, size * 0.92, p.rot,
          p.r, p.g, p.b, p.alpha * env,
          1
        );
      } else {
        const env = Math.sin(Math.min(1, t * 4.5) * Math.PI * 0.5) * Math.pow(1.0 - t, 1.35);
        const cr = lerp(p.r, 0.92, t * 0.5);
        const cg = lerp(p.g, 0.14, t * 0.72);
        const cb = lerp(p.b, 0.02, t * 0.85);
        this.renderer.pushBillboardVfx(
          true,
          p.x, p.y, p.z,
          size * 0.82, size * 1.18, p.rot,
          cr, cg, cb, p.alpha * env,
          3
        );
      }
    }
  }

  private spawnCrashSparks(s: number, lat: number): void {
    this.trackGen.sampleRoad(s, this.camFrame);
    const bx = this.camFrame.px + this.camFrame.rx * lat + this.camFrame.ux * 0.65;
    const by = this.camFrame.py + this.camFrame.ry * lat + this.camFrame.uy * 0.65;
    const bz = this.camFrame.pz + this.camFrame.rz * lat + this.camFrame.uz * 0.65;

    for (let i = 0; i < 56; i++) {
      const a = Math.random() * Math.PI * 2;
      const spd = 7 + Math.random() * 26;
      const warm = Math.random() > 0.25;
      this.sparks.push({
        x: bx,
        y: by,
        z: bz,
        vx: Math.cos(a) * spd + this.camFrame.fx * 10,
        vy: 3.5 + Math.random() * 15,
        vz: Math.sin(a) * spd + this.camFrame.fz * 10,
        life: 0.45 + Math.random() * 0.55,
        maxLife: 1.0,
        r: 1.0,
        g: warm ? 0.62 : 0.94,
        b: warm ? 0.14 : 0.82,
      });
    }
  }

  private updateSparks(dt: number): void {
    for (let i = this.sparks.length - 1; i >= 0; i--) {
      const sp = this.sparks[i];
      sp.life -= dt;
      if (sp.life <= 0) {
        this.sparks.splice(i, 1);
        continue;
      }
      sp.vy -= 24.0 * dt;
      sp.x += sp.vx * dt;
      sp.y = Math.max(0.05, sp.y + sp.vy * dt);
      sp.z += sp.vz * dt;
    }
  }

  private updateSplitScreen(rawDt: number): void {
    const splitCtrl = this.input.pollSplitScreen(rawDt);

    if (splitCtrl.restartJustPressed) {
      this.instantRestart();
      return;
    }
    if (splitCtrl.pauseJustPressed) {
      if (this.phase === 'split_racing') {
        this.phase = 'paused';
        this.input.setGameplayActive(false);
        this.audio.updateVehicleAudio(false, 'i4_na', 1000, 0, 0, 0, false, false, false);
        this.menus.showScreen('pause');
      } else if (this.phase === 'split_finished') {
        this.returnToMainMenu();
      }
      return;
    }

    if (this.phase === 'split_finished') {
      this.updateCrashEffects(rawDt);
      return;
    }

    if (splitCtrl.p1.cameraJustPressed) {
      this.p1CamMode = this.p1CamMode === 'cockpit' ? 'chase' : 'cockpit';
    }
    if (splitCtrl.p2.cameraJustPressed) {
      this.p2CamMode = this.p2CamMode === 'cockpit' ? 'chase' : 'cockpit';
    }
    if (splitCtrl.p1.lightsJustPressed) {
      this.player.headlightsOn = !this.player.headlightsOn;
      this.audio.playHeadlightClick(this.player.headlightsOn);
    }
    if (splitCtrl.p2.lightsJustPressed) {
      this.player2.headlightsOn = !this.player2.headlightsOn;
      this.audio.playHeadlightClick(this.player2.headlightsOn);
    }

    this.runTimeSec += rawDt;

    if (!this.player.finished) {
      const k1 = this.trackGen.sampleCurvature(this.player.s);
      this.player.update(rawDt, splitCtrl.p1, this.trackGen.roadHalfWidth, k1);
      this.p1PeakSpeed = Math.max(this.p1PeakSpeed, this.player.speedKmh);
    } else {
      this.player.speedMps = damp(this.player.speedMps, 90 / 3.6, 1.5, rawDt);
      this.player.s += this.player.speedMps * rawDt;
    }

    if (!this.player2.finished) {
      const k2 = this.trackGen.sampleCurvature(this.player2.s);
      this.player2.update(rawDt, splitCtrl.p2, this.trackGen.roadHalfWidth, k2);
      this.p2PeakSpeed = Math.max(this.p2PeakSpeed, this.player2.speedKmh);
    } else {
      this.player2.speedMps = damp(this.player2.speedMps, 90 / 3.6, 1.5, rawDt);
      this.player2.s += this.player2.speedMps * rawDt;
    }

    if (!this.player.crashed && !this.player.finished) {
      this.traffic.update(this.runTimeSec, this.player.s);
      const col1 = this.collisionsP1.checkPlayerStep(
        this.player.prevS, this.player.prevLateralOffset, this.player.prevRelYaw,
        this.player.s, this.player.lateralOffset, this.player.relYaw,
        this.player.spec.hitboxWidth, this.player.spec.hitboxLength,
        this.player.speedKmh, this.trackGen.barrierHalfWidth,
        this.traffic.activeVehicles, rawDt, this.nearMissEvents
      );
      if (col1.crashed) {
        const impactSpd1 = this.player.speedKmh;
        this.player.crashed = true;
        this.audio.playCrashImpact();
        this.triggerVehicleCrashSequence(this.player, impactSpd1, col1.impactS, col1.impactLat);
        this.hud.pushFeedMessage('💥 PLAYER 1 CRASHED!');
      } else if (this.player.s >= this.activeTrack.lengthMeters) {
        this.player.finished = true;
        this.p1FinishTime = this.runTimeSec;
        this.audio.playFinishChime(true);
        this.hud.pushFeedMessage(`🏁 P1 FINISHED (${this.p1FinishTime.toFixed(2)}s)!`);
      }
    }

    if (!this.player2.crashed && !this.player2.finished) {
      this.traffic.update(this.runTimeSec, this.player2.s);
      const col2 = this.collisionsP2.checkPlayerStep(
        this.player2.prevS, this.player2.prevLateralOffset, this.player2.prevRelYaw,
        this.player2.s, this.player2.lateralOffset, this.player2.relYaw,
        this.player2.spec.hitboxWidth, this.player2.spec.hitboxLength,
        this.player2.speedKmh, this.trackGen.barrierHalfWidth,
        this.traffic.activeVehicles, rawDt, this.nearMissEvents
      );
      if (col2.crashed) {
        const impactSpd2 = this.player2.speedKmh;
        this.player2.crashed = true;
        this.audio.playCrashImpact();
        this.triggerVehicleCrashSequence(this.player2, impactSpd2, col2.impactS, col2.impactLat);
        this.hud.pushFeedMessage('💥 PLAYER 2 CRASHED!');
      } else if (this.player2.s >= this.activeTrack.lengthMeters) {
        this.player2.finished = true;
        this.p2FinishTime = this.runTimeSec;
        this.audio.playFinishChime(true);
        this.hud.pushFeedMessage(`🏁 P2 FINISHED (${this.p2FinishTime.toFixed(2)}s)!`);
      }
    }

    const leadP = (!this.player.crashed && (this.player2.crashed || this.player.speedKmh >= this.player2.speedKmh))
      ? this.player
      : (!this.player2.crashed ? this.player2 : null);

    const maxBrakeSplit = Math.max(this.player.brakeAmount, this.player2.brakeAmount);
    if (leadP) {
      this.audio.updateVehicleAudio(
        true,
        leadP.spec.soundProfile,
        leadP.rpm,
        leadP.rpmNorm,
        leadP.speedKmh,
        leadP.braking ? 0 : 0.85,
        leadP.shiftTimer > 0,
        leadP.boosting,
        splitCtrl.p1.hornActive || splitCtrl.p2.hornActive,
        leadP.spec.redlineRpm,
        maxBrakeSplit
      );
    } else {
      this.audio.updateVehicleAudio(false, 'i4_na', 1000, 0, 0, 0, false, false, false);
    }

    const p1Done = this.player.crashed || this.player.finished;
    const p2Done = this.player2.crashed || this.player2.finished;
    const p1WonBySurvival = this.player2.crashed && !this.player.crashed && this.player.s > this.player2.s + 35;
    const p2WonBySurvival = this.player.crashed && !this.player2.crashed && this.player2.s > this.player.s + 35;

    if ((p1Done && p2Done) || p1WonBySurvival || p2WonBySurvival) {
      this.finishSplitScreenDuel();
    }

    this.updateCrashEffects(rawDt);

    const p1Pct = clamp((this.player.s / this.activeTrack.lengthMeters) * 100, 0, 100);
    const p2Pct = clamp((this.player2.s / this.activeTrack.lengthMeters) * 100, 0, 100);
    this.hud.update(rawDt, {
      visible: this.phase === 'split_racing',
      dial: {
        speedKmh: this.player.speedKmh,
        gear: this.player.gear,
        rpm: this.player.rpm,
        rpmNorm: this.player.rpmNorm,
        nitroCharge: this.player.nitroCharge,
        boosting: this.player.boosting,
        crashed: this.player.crashed,
      },
      runTimeSec: this.runTimeSec,
      progressPct: Math.max(p1Pct, p2Pct),
      pbDeltaSec: null,
      track: this.activeTrack,
      biome: this.activeBiome,
      cameraMode: this.p1CamMode,
      headlightsOn: this.player.headlightsOn,
      fps: this.loop.fps,
      activeDevice: 'keyboard',
      isMultiplayer: false,
      spectatingTarget: null,
      survivingCount: 2,
      totalDrivers: 2,
      splitScreen: {
        p1: {
          speedKmh: this.player.speedKmh,
          gear: this.player.gear,
          rpm: this.player.rpm,
          rpmNorm: this.player.rpmNorm,
          nitroCharge: this.player.nitroCharge,
          boosting: this.player.boosting,
          crashed: this.player.crashed,
          progressPct: p1Pct,
          camMode: this.p1CamMode,
        },
        p2: {
          speedKmh: this.player2.speedKmh,
          gear: this.player2.gear,
          rpm: this.player2.rpm,
          rpmNorm: this.player2.rpmNorm,
          nitroCharge: this.player2.nitroCharge,
          boosting: this.player2.boosting,
          crashed: this.player2.crashed,
          progressPct: p2Pct,
          camMode: this.p2CamMode,
        },
        leadGapMeters: this.player.s - this.player2.s,
      },
    });
  }

  private finishSplitScreenDuel(): void {
    this.phase = 'split_finished';
    this.input.setGameplayActive(false);
    this.audio.updateVehicleAudio(false, 'i4_na', 1000, 0, 0, 0, false, false, false);
    this.audio.playFinishChime(true);

    let winner: 'p1' | 'p2' | 'draw' = 'draw';
    if (this.player.finished && this.player2.finished) {
      winner = this.p1FinishTime <= this.p2FinishTime ? 'p1' : 'p2';
    } else if (this.player.finished || (!this.player.crashed && this.player2.crashed)) {
      winner = 'p1';
    } else if (this.player2.finished || (!this.player2.crashed && this.player.crashed)) {
      winner = 'p2';
    } else if (Math.abs(this.player.s - this.player2.s) > 1.0) {
      winner = this.player.s > this.player2.s ? 'p1' : 'p2';
    }

    this.menus.showScreen('split_finished', {
      track: this.activeTrack,
      winner,
      p1Finished: this.player.finished,
      p2Finished: this.player2.finished,
      p1TimeSec: this.p1FinishTime,
      p2TimeSec: this.p2FinishTime,
      p1Pct: clamp((this.player.s / this.activeTrack.lengthMeters) * 100, 0, 100),
      p2Pct: clamp((this.player2.s / this.activeTrack.lengthMeters) * 100, 0, 100),
      p1SpeedPeak: this.p1PeakSpeed,
      p2SpeedPeak: this.p2PeakSpeed,
    });
  }

  private update(rawDt: number): void {
    if (this.phase === 'split_racing' || this.phase === 'split_finished') {
      this.updateSplitScreen(rawDt);
      return;
    }

    const ctrl: ControlSnapshot = this.input.poll(rawDt);

    // 1. Uninterrupted Background Menu Cruise + Continuous Hold-to-Rev Physics!
    if (this.phase === 'menu_attract') {
      this.attractTimeSec += rawDt;

      // Smoothly cruise the dedicated menuCar down the highway across ALL menu screens (never changing car or snapping!)
      const loopSpan = Math.max(400, this.activeTrack.lengthMeters - 220);
      this.menuCruiseS = (this.menuCruiseS + 40 * rawDt) % loopSpan;
      const targetMenuLat = this.trackGen.getLaneOffset(Math.min(this.activeTrack.laneCount - 1, 1));
      this.menuCar.s = this.menuCruiseS;
      this.menuCar.lateralOffset = damp(this.menuCar.lateralOffset, targetMenuLat, 6.0, rawDt);
      this.menuCar.speedMps = 40;
      this.menuCar.relYaw = 0;
      this.menuCar.bodyRoll = 0;
      this.menuCar.headlightsOn = this.activeDefaultLights;
      this.traffic.update(this.attractTimeSec, this.menuCruiseS);

      // Step continuous press-and-hold engine revving & update live tachometer bar!
      this.audio.updateMenuRev(rawDt);
      const revState = this.audio.getManualRevTelemetry();
      this.menus.updateLiveRevMeter(revState.active, revState.rpm, revState.rpmNorm);

      this.hud.update(rawDt, this.buildHudState(ctrl, null));
      this.hud.updateRivalNameplates(false, [], 0, null, this.renderer.viewProjMat, this.trackGen);
      return;
    }

    if (ctrl.restartJustPressed) {
      this.instantRestart();
      return;
    }

    if (ctrl.pauseJustPressed) {
      if (this.phase === 'racing') {
        this.phase = 'paused';
        this.input.setGameplayActive(false);
        this.audio.updateVehicleAudio(false, 'i4_na', 1000, 0, 0, 0, false, false, false);
        this.menus.showScreen('pause');
        return;
      } else if (this.phase === 'paused') {
        this.resumeFromPause();
        return;
      } else if (this.phase === 'spectating' || this.phase === 'crashed_overlay' || this.phase === 'finished') {
        this.returnToMainMenu();
        return;
      }
    }

    if (this.phase === 'paused') {
      return;
    }

    if (ctrl.cameraJustPressed && this.phase !== 'spectating') {
      const prefs = this.persistence.profile.prefs;
      prefs.cameraMode = prefs.cameraMode === 'cockpit' ? 'chase' : 'cockpit';
      this.persistence.saveProfile();
      this.hud.showCallout(
        prefs.cameraMode === 'cockpit' ? 'COCKPIT VIEW' : 'CHASE CAMERA',
        'cyan',
        0.65
      );
    }

    if (this.phase === 'racing') {
      if (ctrl.lightsJustPressed) {
        this.player.headlightsOn = !this.player.headlightsOn;
        this.audio.playHeadlightClick(this.player.headlightsOn);
      }
      if (ctrl.wipersJustPressed) {
        this.player.triggerWasherWipers();
        this.audio.playWasherSprayAndWipers();
      }
    }

    const timeScale = this.phase === 'crash_slowmo' ? 0.48 : 1.0;
    const simDt = rawDt * timeScale;

    if (this.phase === 'racing' || this.mp.enabled) {
      this.runTimeSec += simDt;
    }

    if (this.phase === 'racing') {
      const roadKappa = this.trackGen.sampleCurvature(this.player.s);
      this.player.update(simDt, ctrl, this.trackGen.roadHalfWidth, roadKappa);
      this.peakSpeedKmh = Math.max(this.peakSpeedKmh, this.player.speedKmh);

      // Seamlessly extend infinite highway & traffic ahead in Endless Free Run!
      if (this.activeMode === 'endless_freerun') {
        this.trackGen.ensureEndlessHorizon(this.player.s);
      }

      this.traffic.update(this.runTimeSec, this.player.s);

      const col = this.collisionsP1.checkPlayerStep(
        this.player.prevS,
        this.player.prevLateralOffset,
        this.player.prevRelYaw,
        this.player.s,
        this.player.lateralOffset,
        this.player.relYaw,
        this.player.spec.hitboxWidth,
        this.player.spec.hitboxLength,
        this.player.speedKmh,
        this.trackGen.barrierHalfWidth,
        this.traffic.activeVehicles,
        simDt,
        this.nearMissEvents
      );

      if (col.crashed) {
        this.handlePlayerCrash(col.reason ?? 'traffic', col.impactS, col.impactLat);
      } else {
        for (const nm of this.nearMissEvents) {
          this.nearMissCount++;
          this.audio.playNearMissWhoosh(nm.pan, nm.closingSpeedKmh);
          this.triggerFlash('nearmiss');
          this.hud.showCallout(
            `NEAR MISS! ×${this.nearMissCount} (+$90)`,
            'gold',
            0.85
          );
        }

        if (this.activeMode !== 'endless_freerun') {
          this.ghostRecorder.recordTick(
            this.runTimeSec,
            this.player.s,
            this.player.lateralOffset,
            this.player.relYaw,
            this.player.bodyRoll
          );

          if (this.player.s >= this.activeTrack.lengthMeters) {
            this.handlePlayerFinish();
          }
        }
      }
    } else if (this.phase === 'crash_slowmo') {
      this.player.update(simDt, ctrl, this.trackGen.roadHalfWidth);
      this.traffic.update(this.runTimeSec, this.player.s);
      this.crashSlowmoTimer -= rawDt;
      if (this.crashSlowmoTimer <= 0) {
        if (this.activeMode === 'endless_freerun') {
          const rec = this.persistence.recordEndlessRun(
            this.activeTrack.id,
            this.player.s,
            this.nearMissCount
          );
          this.showCrashCard(rec.earnedCash, rec.isNewRecord, rec.bestMeters);
        } else {
          const pct = clamp((this.player.s / this.activeTrack.lengthMeters) * 100, 0, 99.9);
          const hustleCash = this.persistence.awardCrashHustleCash(pct, this.nearMissCount);
          if (this.mp.enabled && this.spectate.getSurvivingRivals(this.mp).length > 0) {
            this.enterSpectateMode();
          } else {
            this.showCrashCard(hustleCash, false, 0);
          }
        }
      }
    } else if (this.phase === 'crashed_overlay') {
      this.player.update(rawDt * 0.55, ctrl, this.trackGen.roadHalfWidth);
      this.traffic.update(this.runTimeSec, this.player.s);
    } else if (this.phase === 'finished') {
      this.player.speedMps = damp(this.player.speedMps, 95 / 3.6, 1.8, rawDt);
      this.player.s += this.player.speedMps * rawDt;
      this.traffic.update(this.runTimeSec, this.player.s);
    }

    let spectatedRival: RivalDriverState | null = null;
    if (this.mp.enabled) {
      const focusS = this.phase === 'spectating' && this.spectate.targetId
        ? (this.mp.getAllRivals().find((r) => r.id === this.spectate.targetId)?.s ?? this.player.s)
        : this.player.s;
      if (this.phase === 'spectating' || this.phase === 'crashed_overlay') {
        this.traffic.update(this.runTimeSec, focusS);
      }

      this.mp.updateRound(
        simDt,
        this.runTimeSec,
        this.activeTrack,
        this.trackGen,
        this.traffic.activeVehicles,
        {
          carId: this.player.spec.id,
          colorHex: this.player.paintHex,
          s: this.player.s,
          lat: this.player.lateralOffset,
          yaw: this.player.relYaw,
          roll: this.player.bodyRoll,
          kmh: this.player.speedKmh,
          steer: this.player.steerVisual,
          boost: this.player.boosting,
          lights: this.player.headlightsOn,
          crashed: this.player.crashed,
          finished: this.player.finished,
        }
      );

      if (this.phase === 'spectating') {
        spectatedRival = this.spectate.update(rawDt, ctrl, this.mp, this.audio, (msg) => {
          this.hud.showCallout(msg, 'cyan', 0.85);
        });
        if (!spectatedRival) {
          this.showCrashCard(0, false, 0);
        }
      }
    }

    this.updateCrashEffects(this.phase === 'crash_slowmo' ? rawDt * 0.72 : rawDt);

    // Drive 48kHz Physical Crank-Angle Engine & Braking Audio
    if (this.phase === 'racing') {
      this.audio.updateVehicleAudio(
        true,
        this.player.spec.soundProfile,
        this.player.rpm,
        this.player.rpmNorm,
        this.player.speedKmh,
        ctrl.brake > 0.05 ? 0 : Math.max(this.player.autoThrottle ? 0.85 : 0, ctrl.throttle),
        this.player.shiftTimer > 0,
        this.player.boosting,
        this.player.hornActive,
        this.player.spec.redlineRpm,
        this.player.brakeAmount
      );
    } else if (this.phase === 'spectating' && spectatedRival) {
      const rSpec = getCarById(spectatedRival.carId);
      const estNorm = clamp(spectatedRival.speedKmh / rSpec.topSpeedKmh, 0.2, 0.95);
      const estRpm = rSpec.idleRpm + estNorm * (rSpec.redlineRpm - rSpec.idleRpm);
      this.audio.updateVehicleAudio(
        true,
        rSpec.soundProfile,
        estRpm,
        estNorm,
        spectatedRival.speedKmh,
        0.85,
        false,
        spectatedRival.boosting,
        spectatedRival.hornTimer > 0,
        rSpec.redlineRpm
      );
    } else {
      this.audio.updateVehicleAudio(false, 'i4_na', 1000, 0, 0, 0, false, false, false);
    }

    this.hud.update(rawDt, this.buildHudState(ctrl, spectatedRival));
  }

  private handlePlayerCrash(reason: 'traffic' | 'barrier', impactS: number, impactLat: number): void {
    const preImpactKmh = this.player.speedKmh;
    this.player.crashed = true;
    this.lastCrashReason = reason;
    this.impactSpeedKmh = preImpactKmh;
    this.shakeIntensity = 0.52;
    this.crashSlowmoTimer = this.mp.enabled ? 0.92 : 0.85;
    this.phase = 'crash_slowmo';

    this.audio.playCrashImpact();
    this.triggerFlash('crash');
    this.triggerVehicleCrashSequence(this.player, preImpactKmh, impactS, impactLat);

    if (this.mp.enabled) {
      const pct = (this.player.s / this.activeTrack.lengthMeters) * 100;
      this.mp.notifyLocalCrashed(pct);
    }
  }

  private handlePlayerFinish(): void {
    this.player.finished = true;
    this.phase = 'finished';
    this.input.setGameplayActive(false);

    const prevDist = this.activeTrack.lengthMeters - this.player.prevS;
    const stepDist = Math.max(0.001, this.player.s - this.player.prevS);
    const frac = clamp(prevDist / stepDist, 0, 1);
    const exactTime = Math.max(0.1, this.runTimeSec - (1 - frac) * 0.016);

    const ghostData = this.ghostRecorder.finalize(
      this.activeTrack.id,
      this.player.spec.id,
      this.player.paintHex,
      exactTime,
      this.activeTrack.lengthMeters,
      this.player.lateralOffset
    );

    const activeMission = (this.activeMode === 'career' && this.activeCareerMissionId !== null)
      ? getCareerMission(this.activeCareerMissionId)
      : null;

    const res = this.persistence.recordFinish(
      this.activeTrack,
      exactTime,
      this.nearMissCount,
      ghostData,
      activeMission
    );
    this.audio.playFinishChime(res.isNewPB || res.earnedMedal === 'gold' || res.missionCleared);
    this.triggerFlash('finish');

    if (this.mp.enabled) {
      this.mp.notifyLocalFinished(exactTime);
    }

    const standings = this.mp.enabled
      ? this.mp.getLobbyRoster(this.player.spec.id, this.player.paintHex, false, true, exactTime)
          .sort((a, b) => {
            if (a.finished && b.finished) return a.finishTimeSec - b.finishTimeSec;
            if (a.finished) return -1;
            if (b.finished) return 1;
            if (a.crashed !== b.crashed) return a.crashed ? 1 : -1;
            return 0;
          })
      : [];

    this.menus.showScreen('finished', {
      track: this.activeTrack,
      finalTimeSec: exactTime,
      prevPB: res.prevPB,
      isNewPB: res.isNewPB,
      earnedMedal: res.earnedMedal,
      earnedCash: res.earnedCash,
      careerMissionTitle: activeMission ? activeMission.title : null,
      careerMissionCleared: res.missionCleared,
      peakSpeedKmh: this.peakSpeedKmh,
      nearMissCount: this.nearMissCount,
      isMultiplayer: this.mp.enabled,
      standings,
    });
  }

  private buildHudState(ctrl: ControlSnapshot, spectatedRival: RivalDriverState | null) {
    const hudVisible =
      this.phase === 'racing' ||
      this.phase === 'crash_slowmo' ||
      this.phase === 'spectating';

    const focusS = spectatedRival ? spectatedRival.s : this.player.s;
    const focusKmh = spectatedRival ? spectatedRival.speedKmh : this.player.speedKmh;
    const isEndless = this.activeMode === 'endless_freerun';
    const progressPct = isEndless ? 0 : clamp((focusS / this.activeTrack.lengthMeters) * 100, 0, 100);
    const pbDelta = (spectatedRival || isEndless)
      ? null
      : this.ghostPlayer.computeLiveDelta(this.runTimeSec, this.player.s);

    const allRivals = this.mp.enabled ? this.mp.getAllRivals() : [];
    const survivingRivals = allRivals.filter((r) => !r.crashed).length;
    const localAlive = this.player.crashed ? 0 : 1;

    const careerBanner = (this.activeMode === 'career' && this.activeCareerMissionId !== null)
      ? `CAREER M${this.activeCareerMissionId + 1} · ${formatCash(this.persistence.profile.cash)}`
      : null;

    return {
      visible: hudVisible,
      dial: {
        speedKmh: focusKmh,
        gear: spectatedRival ? Math.min(6, Math.max(1, Math.ceil(focusKmh / 48))) : this.player.gear,
        rpm: spectatedRival ? 6800 : this.player.rpm,
        rpmNorm: spectatedRival ? 0.78 : this.player.rpmNorm,
        nitroCharge: spectatedRival ? 1 : this.player.nitroCharge,
        boosting: spectatedRival ? spectatedRival.boosting : this.player.boosting,
        crashed: this.player.crashed && !spectatedRival,
      },
      runTimeSec: this.runTimeSec,
      progressPct,
      isEndless,
      distanceMeters: Math.max(0, this.player.s),
      bestEndlessMeters: this.persistence.getEndlessBestMeters(this.activeTrack.id),
      pbDeltaSec: pbDelta,
      track: this.activeTrack,
      biome: this.activeBiome,
      cameraMode: (this.phase === 'spectating'
        ? (this.spectate.passengerFirstPerson ? 'cockpit' : 'chase')
        : this.persistence.profile.prefs.cameraMode),
      headlightsOn: spectatedRival ? spectatedRival.headlightsOn : this.player.headlightsOn,
      fps: this.loop.fps,
      activeDevice: ctrl.activeDevice,
      isMultiplayer: this.mp.enabled,
      spectatingTarget: spectatedRival,
      survivingCount: survivingRivals + localAlive,
      totalDrivers: allRivals.length + 1,
      careerCashBanner: careerBanner,
      splitScreen: null,
    };
  }

  /** Flicker-Free Dual-Viewport 2-Player Split-Screen Renderer! */
  private renderSplitScreenFrame(dt: number, elapsedSec: number): void {
    this.renderer.resize();
    const prefs = this.persistence.profile.prefs;

    // Smooth per-player FOVs & peripheral motion blur with damp() so Nitro engagement never flickers!
    const targetFov1 = prefs.baseFov + clamp((this.player.speedKmh - 90) / 220, 0, 1.1) * 18 + (this.player.boosting ? 5.2 : 0);
    const targetFov2 = prefs.baseFov + clamp((this.player2.speedKmh - 90) / 220, 0, 1.1) * 18 + (this.player2.boosting ? 5.2 : 0);
    this.p1SmoothFov = damp(this.p1SmoothFov, targetFov1, 7.5, dt);
    this.p2SmoothFov = damp(this.p2SmoothFov, targetFov2, 7.5, dt);

    const blurTarget1 = (!this.player.crashed && this.phase === 'split_racing')
      ? clamp((this.player.speedKmh - 165) / 170, 0, 1.0) * 0.032 + (this.player.boosting ? 0.018 : 0)
      : 0;
    const blurTarget2 = (!this.player2.crashed && this.phase === 'split_racing')
      ? clamp((this.player2.speedKmh - 165) / 170, 0, 1.0) * 0.032 + (this.player2.boosting ? 0.018 : 0)
      : 0;
    this.p1MotionBlur = damp(this.p1MotionBlur, blurTarget1, 8.5, dt);
    this.p2MotionBlur = damp(this.p2MotionBlur, blurTarget2, 8.5, dt);

    this.renderer.beginPostProcessPass(this.p1MotionBlur, this.p2MotionBlur);

    const renderHalfWorld = (
      vpX: number,
      car: PlayerCar,
      rivalCar: PlayerCar,
      camMode: 'cockpit' | 'chase',
      smoothedFov: number
    ): void => {
      this.renderer.setNormalizedViewport(vpX, 0, 0.5, 1.0);
      this.traffic.update(this.runTimeSec, car.s);

      const isFP = camMode === 'cockpit' && !car.crashed;

      if (isFP) {
        this.trackGen.sampleRoad(car.s + 0.15, this.camFrame);
        this.trackGen.sampleRoad(car.s + 40.0, this.lookFrame);
        const seatShift = car.isBike ? Math.sin(car.leanAngle) * 0.24 : -0.36;
        const totLat = car.lateralOffset + seatShift;
        const eyeH = car.isBike ? 1.12 * Math.cos(car.leanAngle * 0.35) : 1.06;
        const eyeX = this.camFrame.px + this.camFrame.rx * totLat + this.camFrame.ux * eyeH;
        const eyeY = this.camFrame.py + this.camFrame.ry * totLat + this.camFrame.uy * eyeH;
        const eyeZ = this.camFrame.pz + this.camFrame.rz * totLat + this.camFrame.uz * eyeH;
        const lookLat = car.lateralOffset + (car.isBike ? 0 : -0.18) + car.relYaw * 14.0;
        const tx = this.lookFrame.px + this.lookFrame.rx * lookLat + this.lookFrame.ux * 1.02;
        const ty = this.lookFrame.py + this.lookFrame.ry * lookLat + this.lookFrame.uy * 1.02;
        const tz = this.lookFrame.pz + this.lookFrame.rz * lookLat + this.lookFrame.uz * 1.02;
        const fpRollScale = car.isBike ? 0.24 : 0.18;
        this.renderer.setCamera(eyeX, eyeY, eyeZ, tx, ty, tz, -(this.camFrame.bank * 0.35 + car.bodyRoll * fpRollScale), smoothedFov);
      } else {
        const backDist = car.isBike
          ? lerp(4.1, 4.9, clamp(car.speedKmh / 300, 0, 1))
          : lerp(5.4, 6.2, clamp(car.speedKmh / 300, 0, 1));
        const chaseH = car.isBike ? 1.66 : 1.95;
        this.trackGen.sampleRoad(car.s - backDist, this.camFrame);
        this.trackGen.sampleRoad(car.s + 22.0, this.lookFrame);
        const eyeX = this.camFrame.px + this.camFrame.rx * (car.lateralOffset * 0.92) + this.camFrame.ux * chaseH;
        const eyeY = this.camFrame.py + this.camFrame.ry * (car.lateralOffset * 0.92) + this.camFrame.uy * chaseH;
        const eyeZ = this.camFrame.pz + this.camFrame.rz * (car.lateralOffset * 0.92) + this.camFrame.uz * chaseH;
        const tx = this.lookFrame.px + this.lookFrame.rx * car.lateralOffset + this.lookFrame.ux * 0.95;
        const ty = this.lookFrame.py + this.lookFrame.ry * car.lateralOffset + this.lookFrame.uy * 0.95;
        const tz = this.lookFrame.pz + this.lookFrame.rz * car.lateralOffset + this.lookFrame.uz * 0.95;
        const chaseRollScale = car.isBike ? 0.14 : 0.18;
        this.renderer.setCamera(eyeX, eyeY, eyeZ, tx, ty, tz, -(this.camFrame.bank * 0.32 + car.bodyRoll * chaseRollScale), smoothedFov);
      }

      this.trackGen.sampleRoad(car.s + 12.0, this.lookFrame);
      const roadRefY = this.lookFrame.py;
      this.renderer.setRoadElevation(roadRefY);

      if (this.renderer.beginShadowPass(
        this.lookFrame.px,
        this.lookFrame.py,
        this.lookFrame.pz,
        this.lookFrame.fx,
        this.lookFrame.fz,
        this.activeAtmosphere.sunDir
      )) {
        this.trackGen.render(car.s, car.speedKmh, 150);
        this.traffic.render();
        car.renderChassisOnly(this.trackGen);
        if (Math.abs(rivalCar.s - car.s) < 160) {
          rivalCar.renderChassisOnly(this.trackGen);
        }
        this.renderer.endShadowPass();
      }

      const reflPlaneY = (
        this.activeAtmosphere.wetness <= 0.05 &&
        this.activeAtmosphere.neonRoad <= 0.1 &&
        this.activeBiome.structureKind === 'ocean_bridge'
      ) ? (roadRefY - 3.0) : roadRefY;

      if (this.renderer.beginPlanarReflectionPass(reflPlaneY, this.activeAtmosphere, elapsedSec)) {
        this.trackGen.render(car.s, car.speedKmh, 250);
        this.traffic.render();
        if (!isFP) {
          car.renderChassisOnly(this.trackGen);
        }
        if (Math.abs(rivalCar.s - car.s) < 220) {
          rivalCar.renderChassisOnly(this.trackGen);
        }
        this.renderer.endPlanarReflectionPass();
      }

      this.renderer.setNormalizedViewport(vpX, 0, 0.5, 1.0);
      this.renderer.beginFrame(this.activeAtmosphere, elapsedSec, false);

      if (car.effectiveHeadlights > 0.01) {
        this.trackGen.sampleRoad(car.s + 2.0, this.camFrame);
        this.renderer.setHeadlightBeam(
          this.camFrame.px + this.camFrame.rx * car.lateralOffset + this.camFrame.ux * 0.65,
          this.camFrame.py + this.camFrame.ry * car.lateralOffset + this.camFrame.uy * 0.65,
          this.camFrame.pz + this.camFrame.rz * car.lateralOffset + this.camFrame.uz * 0.65,
          this.camFrame.fx, this.camFrame.fy - 0.03, this.camFrame.fz,
          car.effectiveHeadlights
        );
      }

      this.trackGen.render(car.s, car.speedKmh);
      this.traffic.render();

      car.renderExterior(this.trackGen, elapsedSec, !isFP);
      if (Math.abs(rivalCar.s - car.s) < 360) {
        rivalCar.renderExterior(this.trackGen, elapsedSec, true);
      }

      this.renderCrashEffects();
      this.renderer.flushVfx(elapsedSec);

      this.emitSpeedAndWeatherParticles(car.s, car.lateralOffset, car.speedKmh, car.boosting, elapsedSec);
      for (let i = 0; i < this.sparks.length; i++) {
        const sp = this.sparks[i];
        const a = clamp(sp.life / sp.maxLife, 0, 1);
        this.renderer.pushLine3D(sp.x, sp.y, sp.z, sp.x - sp.vx * 0.04, sp.y - sp.vy * 0.04, sp.z - sp.vz * 0.04, sp.r, sp.g, sp.b, a, 0);
      }
      this.renderer.flushParticles();
    };

    renderHalfWorld(0.0, this.player, this.player2, this.p1CamMode, this.p1SmoothFov);
    renderHalfWorld(0.5, this.player2, this.player, this.p2CamMode, this.p2SmoothFov);
    this.renderer.endPostProcessPass(this.p1MotionBlur, true, this.p2MotionBlur);

    const renderHalfCockpit = (vpX: number, car: PlayerCar, camMode: 'cockpit' | 'chase'): void => {
      if (camMode !== 'cockpit' || car.crashed) return;
      this.renderer.setNormalizedViewport(vpX, 0, 0.5, 1.0);
      if (car.isBike) {
        this.renderer.drawBikeCockpitOverlay(
          car.paintRgb, car.steerVisual, 0, 0, this.activeAtmosphere, car.effectiveHeadlights > 0.1
        );
      } else {
        this.renderer.drawCockpitOverlay(
          car.paintRgb, car.steerVisual, -0.36, car.wiperPhase, car.washerTimer,
          0, 0, this.activeAtmosphere, car.effectiveHeadlights > 0.1
        );
      }
    };
    renderHalfCockpit(0.0, this.player, this.p1CamMode);
    renderHalfCockpit(0.5, this.player2, this.p2CamMode);
    this.renderer.setNormalizedViewport(0, 0, 1, 1);
  }

  private render(dt: number, elapsedSec: number): void {
    if (this.phase === 'split_racing' || this.phase === 'split_finished') {
      this.renderSplitScreenFrame(dt, elapsedSec);
      return;
    }

    const prefs = this.persistence.profile.prefs;
    this.shakeIntensity = damp(this.shakeIntensity, 0, 5.5, dt);

    const activeSubjCar = this.phase === 'menu_attract' ? this.menuCar : this.player;
    let subjS = activeSubjCar.s;
    let subjLat = activeSubjCar.lateralOffset;
    let subjYaw = activeSubjCar.relYaw;
    let subjRoll = activeSubjCar.bodyRoll;
    let subjSteer = activeSubjCar.steerVisual;
    let subjKmh = activeSubjCar.speedKmh;
    let subjBoost = activeSubjCar.boosting;
    let subjPaint: ColorRGB = activeSubjCar.paintRgb;
    let subjHeadlight = activeSubjCar.effectiveHeadlights;
    let subjWiperPhase = activeSubjCar.wiperPhase;
    let subjWasherTimer = activeSubjCar.washerTimer;
    let isSubjectBike = activeSubjCar.isBike;
    let subjLean = activeSubjCar.leanAngle;
    let isFirstPerson = prefs.cameraMode === 'cockpit';
    if (this.phase === 'crash_slowmo' || this.phase === 'crashed_overlay') {
      // Pull out cleanly to external chase view on crash so driver/rider ejection, fire & smoke are visible!
      isFirstPerson = false;
    }
    let seatOffsetX = isSubjectBike ? Math.sin(subjLean) * 0.24 : -0.36;

    let spectatedId: string | null = null;
    if (this.phase === 'spectating' && this.spectate.targetId) {
      const r = this.mp.getAllRivals().find((x) => x.id === this.spectate.targetId);
      if (r) {
        spectatedId = r.id;
        isSubjectBike = getCarById(r.carId).vehicleType === 'bike';
        subjS = r.s;
        subjLat = r.lateralOffset;
        subjYaw = r.relYaw;
        subjRoll = r.bodyRoll;
        subjSteer = r.steerInput;
        subjKmh = r.speedKmh;
        subjBoost = r.boosting;
        subjPaint = r.colorRgb;
        subjHeadlight = r.headlightFlashTimer > 0
          ? ((Math.floor(r.headlightFlashTimer * 14) % 2 === 0) ? 1.55 : 0.65)
          : (r.headlightsOn ? 1.0 : 0.0);
        subjWiperPhase = r.wiperPhase;
        subjWasherTimer = r.washerTimer;
        isFirstPerson = this.spectate.passengerFirstPerson;
        seatOffsetX = isSubjectBike ? 0.0 : +0.36;
      }
    }

    const speedRatio = clamp((subjKmh - 165) / 180, 0, 1.2);
    const microAmp = speedRatio * speedRatio * 0.015 + this.shakeIntensity * 0.22;
    const shakeX = Math.sin(elapsedSec * 61.3) * microAmp;
    const shakeY = Math.cos(elapsedSec * 73.7) * microAmp;

    const targetFov = this.phase === 'menu_attract'
      ? 58
      : prefs.baseFov + clamp((subjKmh - 95) / 240, 0, 1.15) * 22 + (subjBoost ? 6.0 : 0);
    this.smoothFov = damp(this.smoothFov, targetFov, 8.0, dt);

    const blurActivePhase = this.phase === 'racing' || this.phase === 'spectating' || this.phase === 'finished';
    const targetMotionBlur = blurActivePhase
      ? clamp((subjKmh - 165) / 170, 0, 1.0) * 0.032 + (subjBoost ? 0.018 : 0.0)
      : 0.0;
    this.smoothMotionBlur = damp(this.smoothMotionBlur, targetMotionBlur, 8.5, dt);

    if (this.phase === 'menu_attract') {
      // Consistent, uninterrupted cinematic highway tracking camera across ALL menu screens!
      this.trackGen.sampleRoad(subjS - 6.2, this.camFrame);
      this.trackGen.sampleRoad(subjS + 24.0, this.lookFrame);
      const eyeX = this.camFrame.px + this.camFrame.rx * (subjLat + 1.55) + this.camFrame.ux * 2.10;
      const eyeY = this.camFrame.py + this.camFrame.ry * (subjLat + 1.55) + this.camFrame.uy * 2.10;
      const eyeZ = this.camFrame.pz + this.camFrame.rz * (subjLat + 1.55) + this.camFrame.uz * 2.10;
      const tx = this.lookFrame.px + this.lookFrame.rx * subjLat + this.lookFrame.ux * 0.98;
      const ty = this.lookFrame.py + this.lookFrame.ry * subjLat + this.lookFrame.uy * 0.98;
      const tz = this.lookFrame.pz + this.lookFrame.rz * subjLat + this.lookFrame.uz * 0.98;
      this.renderer.setCamera(eyeX, eyeY, eyeZ, tx, ty, tz, -this.camFrame.bank * 0.25, this.smoothFov);
      isFirstPerson = false;
    } else if (isFirstPerson) {
      this.trackGen.sampleRoad(subjS + 0.15, this.camFrame);
      this.trackGen.sampleRoad(subjS + 42.0, this.lookFrame);

      const totLat = subjLat + seatOffsetX + shakeX;
      const eyeH = (isSubjectBike ? 1.12 * Math.cos(subjLean * 0.35) : 1.06) + shakeY;
      const eyeX = this.camFrame.px + this.camFrame.rx * totLat + this.camFrame.ux * eyeH;
      const eyeY = this.camFrame.py + this.camFrame.ry * totLat + this.camFrame.uy * eyeH;
      const eyeZ = this.camFrame.pz + this.camFrame.rz * totLat + this.camFrame.uz * eyeH;

      const lookLat = subjLat + (isSubjectBike ? 0 : seatOffsetX * 0.5) + subjYaw * 16.0;
      const tx = this.lookFrame.px + this.lookFrame.rx * lookLat + this.lookFrame.ux * 1.02;
      const ty = this.lookFrame.py + this.lookFrame.ry * lookLat + this.lookFrame.uy * 1.02;
      const tz = this.lookFrame.pz + this.lookFrame.rz * lookLat + this.lookFrame.uz * 1.02;

      const fpBankScale = isSubjectBike ? 0.24 : 0.18;
      const targetBank = -(this.camFrame.bank * 0.35 + subjRoll * fpBankScale);
      this.smoothCamBank = damp(this.smoothCamBank, targetBank, 13.5, dt);
      this.renderer.setCamera(eyeX, eyeY, eyeZ, tx, ty, tz, this.smoothCamBank, this.smoothFov);
    } else {
      const backDist = isSubjectBike
        ? lerp(4.1, 4.9, clamp(subjKmh / 330, 0, 1))
        : lerp(5.4, 6.3, clamp(subjKmh / 330, 0, 1));
      this.trackGen.sampleRoad(subjS - backDist, this.camFrame);
      this.trackGen.sampleRoad(subjS + 24.0, this.lookFrame);

      const camLat = subjLat * (isSubjectBike ? 0.92 : 0.88) + shakeX;
      const camH = (isSubjectBike ? 1.66 : 1.92) + shakeY;
      const eyeX = this.camFrame.px + this.camFrame.rx * camLat + this.camFrame.ux * camH;
      const eyeY = this.camFrame.py + this.camFrame.ry * camLat + this.camFrame.uy * camH;
      const eyeZ = this.camFrame.pz + this.camFrame.rz * camLat + this.camFrame.uz * camH;

      const tx = this.lookFrame.px + this.lookFrame.rx * subjLat + this.lookFrame.ux * 0.92;
      const ty = this.lookFrame.py + this.lookFrame.ry * subjLat + this.lookFrame.uy * 0.92;
      const tz = this.lookFrame.pz + this.lookFrame.rz * subjLat + this.lookFrame.uz * 0.92;

      const chaseBankScale = isSubjectBike ? 0.14 : 0.18;
      const targetBank = -(this.camFrame.bank * 0.32 + subjRoll * chaseBankScale);
      this.smoothCamBank = damp(this.smoothCamBank, targetBank, 10.5, dt);
      this.renderer.setCamera(eyeX, eyeY, eyeZ, tx, ty, tz, this.smoothCamBank, this.smoothFov);
    }

    this.trackGen.sampleRoad(subjS + 12.0, this.lookFrame);
    const roadRefY = this.lookFrame.py;
    this.renderer.setRoadElevation(roadRefY);

    this.renderer.beginPostProcessPass(this.smoothMotionBlur);

    // 1. Soft Directional Shadow Caster Pass (2048x2048 texel-snapped sun frustum)
    if (this.renderer.beginShadowPass(
      this.lookFrame.px,
      this.lookFrame.py,
      this.lookFrame.pz,
      this.lookFrame.fx,
      this.lookFrame.fz,
      this.activeAtmosphere.sunDir
    )) {
      this.trackGen.render(subjS, subjKmh, 155);
      this.traffic.render();
      if (this.phase === 'menu_attract') {
        this.menuCar.renderChassisOnly(this.trackGen);
      } else {
        this.player.renderChassisOnly(this.trackGen);
      }
      for (let i = 0; i < this.ejectedRiders.length; i++) {
        const r = this.ejectedRiders[i];
        mat4Compose(this.ragdollMat, r.x, r.y, r.z, r.yaw, r.pitch, r.roll);
        this.renderer.drawMesh(this.renderer.ejectedDriverMesh, this.ragdollMat, r.paintRgb);
      }
      this.renderer.endShadowPass();
    }

    // 2. Real-Time Half-Res Mirrored Planar Reflection Pass (wet road puddles, neon highway & ocean water)
    const reflPlaneY = (
      this.activeAtmosphere.wetness <= 0.05 &&
      this.activeAtmosphere.neonRoad <= 0.1 &&
      this.activeBiome.structureKind === 'ocean_bridge'
    ) ? (roadRefY - 3.0) : roadRefY;

    if (this.renderer.beginPlanarReflectionPass(reflPlaneY, this.activeAtmosphere, elapsedSec)) {
      this.trackGen.render(subjS, subjKmh, 270);
      this.traffic.render();
      if (this.phase === 'menu_attract') {
        this.menuCar.renderChassisOnly(this.trackGen);
      } else if (!isFirstPerson || this.phase === 'spectating') {
        this.player.renderChassisOnly(this.trackGen);
      }
      this.renderer.endPlanarReflectionPass();
    }

    this.renderer.setNormalizedViewport(0, 0, 1, 1);
    this.renderer.beginFrame(this.activeAtmosphere, elapsedSec, false);

    if (subjHeadlight > 0.01) {
      this.trackGen.sampleRoad(subjS + 2.1, this.camFrame);
      const hx = this.camFrame.px + this.camFrame.rx * subjLat + this.camFrame.ux * 0.68;
      const hy = this.camFrame.py + this.camFrame.ry * subjLat + this.camFrame.uy * 0.68;
      const hz = this.camFrame.pz + this.camFrame.rz * subjLat + this.camFrame.uz * 0.68;
      const cy = Math.cos(subjYaw), sy = Math.sin(subjYaw);
      const dx = this.camFrame.fx * cy + this.camFrame.rx * sy;
      const dy = this.camFrame.fy * cy + this.camFrame.ry * sy - 0.035;
      const dz = this.camFrame.fz * cy + this.camFrame.rz * sy;
      this.renderer.setHeadlightBeam(hx, hy, hz, dx, dy, dz, subjHeadlight);
    }

    this.trackGen.render(subjS, subjKmh);
    this.traffic.render();

    if (this.phase === 'menu_attract') {
      this.menuCar.renderExterior(this.trackGen, elapsedSec, true);
    } else if (this.phase === 'spectating') {
      this.player.renderExterior(this.trackGen, elapsedSec, true);
    } else {
      this.player.renderExterior(this.trackGen, elapsedSec, !isFirstPerson);
    }

    if ((this.phase === 'racing' || this.phase === 'finished') && this.activeMode !== 'endless_freerun') {
      this.ghostPlayer.render(
        this.runTimeSec,
        this.player.s,
        this.renderer,
        this.trackGen,
        this.player.carMeshes
      );
    }

    if (this.mp.enabled && this.phase !== 'menu_attract') {
      this.mp.renderRivals(
        this.runTimeSec,
        subjS,
        spectatedId,
        isFirstPerson,
        this.renderer,
        this.trackGen,
        this.player.carMeshes
      );
      this.hud.updateRivalNameplates(
        true,
        this.mp.getAllRivals(),
        subjS,
        spectatedId,
        this.renderer.viewProjMat,
        this.trackGen
      );
    } else {
      this.hud.updateRivalNameplates(false, [], 0, null, this.renderer.viewProjMat, this.trackGen);
    }

    this.renderCrashEffects();
    this.renderer.flushVfx(elapsedSec);

    this.emitSpeedAndWeatherParticles(subjS, subjLat, subjKmh, subjBoost, elapsedSec);
    for (let i = 0; i < this.sparks.length; i++) {
      const sp = this.sparks[i];
      const a = clamp(sp.life / sp.maxLife, 0, 1);
      this.renderer.pushLine3D(
        sp.x, sp.y, sp.z,
        sp.x - sp.vx * 0.045, sp.y - sp.vy * 0.045, sp.z - sp.vz * 0.045,
        sp.r, sp.g, sp.b, a, 0
      );
    }
    this.renderer.flushParticles();
    this.renderer.endPostProcessPass(this.smoothMotionBlur, false, 0);

    if (isFirstPerson && this.phase !== 'menu_attract') {
      if (isSubjectBike) {
        this.renderer.drawBikeCockpitOverlay(
          subjPaint,
          subjSteer,
          shakeX,
          shakeY,
          this.activeAtmosphere,
          subjHeadlight > 0.1
        );
      } else {
        this.renderer.drawCockpitOverlay(
          subjPaint,
          subjSteer,
          seatOffsetX,
          subjWiperPhase,
          subjWasherTimer,
          shakeX,
          shakeY,
          this.activeAtmosphere,
          subjHeadlight > 0.1
        );
      }
    }
  }

  private emitSpeedAndWeatherParticles(
    subjS: number,
    subjLat: number,
    subjKmh: number,
    boosting: boolean,
    timeSec: number
  ): void {
    if (subjKmh > 175 && this.phase !== 'menu_attract') {
      const intensity = clamp((subjKmh - 175) / 155, 0, 1) * (boosting ? 1.25 : 1.0);
      const lineCount = Math.floor(12 + intensity * 24);

      for (let i = 0; i < lineCount; i++) {
        const zCycle = ((i * 13.73 - timeSec * (subjKmh * 0.55)) % 46 + 46) % 46;
        const sPos = subjS + 4.0 + zCycle;
        this.trackGen.sampleRoad(sPos, this.camFrame);

        const angle = (i * 2.39996) % (Math.PI * 2);
        const radX = 3.2 + (i % 5) * 1.15;
        const radY = 1.6 + (i % 4) * 0.65;
        const lat = subjLat + Math.cos(angle) * radX;
        const up = Math.max(0.35, 1.4 + Math.sin(angle) * radY);

        const x0 = this.camFrame.px + this.camFrame.rx * lat + this.camFrame.ux * up;
        const y0 = this.camFrame.py + this.camFrame.ry * lat + this.camFrame.uy * up;
        const z0 = this.camFrame.pz + this.camFrame.rz * lat + this.camFrame.uz * up;

        const streakLen = 2.0 + intensity * 4.2;
        const x1 = x0 - this.camFrame.fx * streakLen;
        const y1 = y0 - this.camFrame.fy * streakLen;
        const z1 = z0 - this.camFrame.fz * streakLen;

        const r = boosting ? 0.35 : 0.88;
        const g = boosting ? 0.92 : 0.95;
        const b = 1.0;
        this.renderer.pushLine3D(x0, y0, z0, x1, y1, z1, r, g, b, 0.32 * intensity, 0.0);
      }
    }

    const weather = this.activeBiome.weather;
    if (weather === 'none') return;

    const count = weather === 'rain' ? 68 : 40;
    for (let i = 0; i < count; i++) {
      const sOff = ((i * 9.41 - timeSec * 36.0) % 58 + 58) % 58;
      const sPos = subjS + 2.0 + sOff;
      this.trackGen.sampleRoad(sPos, this.camFrame);

      const lat = (((i * 17.3) % 28) - 14);
      const fallSpeed = weather === 'rain' ? 22.0 : (weather === 'snow' ? 4.5 : 2.8);
      const up = ((12.0 - ((timeSec * fallSpeed + i * 1.77) % 11.5)) + 11.5) % 11.5 + 0.2;

      const x0 = this.camFrame.px + this.camFrame.rx * lat + this.camFrame.ux * up;
      const y0 = this.camFrame.py + this.camFrame.ry * lat + this.camFrame.uy * up;
      const z0 = this.camFrame.pz + this.camFrame.rz * lat + this.camFrame.uz * up;

      if (weather === 'rain') {
        this.renderer.pushLine3D(
          x0, y0, z0,
          x0 - this.camFrame.fx * 0.85, y0 + 0.95, z0 - this.camFrame.fz * 0.85,
          0.62, 0.78, 0.98, 0.42, 0.05
        );
      } else if (weather === 'snow') {
        this.renderer.pushLine3D(
          x0, y0, z0,
          x0 - this.camFrame.fx * 0.35 + 0.06, y0 + 0.14, z0 - this.camFrame.fz * 0.35,
          0.92, 0.97, 1.0, 0.65, 0.20
        );
      } else if (weather === 'sakura') {
        const sway = Math.sin(timeSec * 3.2 + i) * 0.20;
        this.renderer.pushLine3D(
          x0, y0, z0,
          x0 + sway, y0 + 0.14, z0 + 0.12,
          1.0, 0.72, 0.86, 0.80, 0.35
        );
      } else if (weather === 'embers') {
        const riseY = 0.2 + ((timeSec * 5.0 + i * 1.9) % 11.0);
        const ex = this.camFrame.px + this.camFrame.rx * lat + this.camFrame.ux * riseY;
        const ey = this.camFrame.py + this.camFrame.ry * lat + this.camFrame.uy * riseY;
        const ez = this.camFrame.pz + this.camFrame.rz * lat + this.camFrame.uz * riseY;
        this.renderer.pushLine3D(
          ex, ey, ez,
          ex, ey - 0.22, ez,
          1.0, 0.48, 0.10, 0.75, 0.10
        );
      }
    }
  }
}

window.addEventListener('DOMContentLoaded', () => {
  const game = new QuickdriveGame();
  (window as unknown as Record<string, unknown>).__qdGame = game;
});
