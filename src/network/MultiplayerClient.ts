/**
 * 12-Player Online & Local Multiplayer Client.
 * Supports:
 *   1. Live WebSocket Room Sync (ws://localhost:8080/ws or custom server URL)
 *   2. Serverless Cross-Tab BroadcastChannel Sync ('quickdrive_mp_v1')
 *   3. Seamless LocalRivalSimulator Bot Fill so up to 12 cars race on the exact
 *      same deterministic road offline or online!
 * All player-to-player collisions are Ghosted (pass-through); only traffic/barriers crash.
 */

import { type ColorRGB, type Mat4, clamp, damp, hexToRgb, mat4Create } from '../engine/Math3D.js';
import { type GPUMesh, type Renderer3D } from '../engine/Renderer3D.js';
import { type RoadFrame, type TrackGenerator } from '../world/TrackGenerator.js';
import { type TrackDefinition } from '../world/TrackCatalog.js';
import { type TrafficVehicle } from '../entities/TrafficVehicle.js';
import {
  LocalRivalSimulator,
  type PassengerActionType,
  type RivalDriverState,
} from './LocalRivalSimulator.js';

export interface LobbyPlayerSummary {
  id: string;
  name: string;
  carId: string;
  colorHex: string;
  isLocal: boolean;
  isBot: boolean;
  crashed: boolean;
  finished: boolean;
  finishTimeSec: number;
}

export class MultiplayerClient {
  enabled = false;
  roomCode = 'QUICK1';
  playerName = 'Player_1';
  localId = `local_${Math.floor(Math.random() * 900000 + 100000)}`;
  botFillCount = 7; // Default 8-car grid (1 player + 7 rivals), configurable 0..11!

  wsUrl = '';
  connectionStatus: 'offline_bots' | 'connecting' | 'ws_connected' | 'tab_mesh' = 'offline_bots';

  private ws: WebSocket | null = null;
  private channel: BroadcastChannel | null = null;
  private remoteHumans = new Map<string, RivalDriverState>();
  readonly botSim = new LocalRivalSimulator();

  private sendAccum = 0;

  // Event hooks into main game loop & HUD
  onRemoteRaceStart?: (trackId: number) => void;
  onPassengerActionReceived?: (fromName: string, targetId: string, action: PassengerActionType) => void;
  onStatusFeed?: (message: string) => void;
  onLobbyChanged?: () => void;

  private scratchFrame: RoadFrame = {
    px: 0, py: 0, pz: 0, fx: 0, fy: 0, fz: -1,
    rx: 1, ry: 0, rz: 0, ux: 0, uy: 1, uz: 0,
    yaw: 0, pitch: 0, bank: 0,
  };
  private scratchMat: Mat4 = mat4Create();

  constructor() {
    if (typeof window !== 'undefined' && window.location.protocol.startsWith('http')) {
      const wsProto = window.location.protocol === 'https:' ? 'wss:' : 'ws:';
      this.wsUrl = `${wsProto}//${window.location.host}/ws`;
    }
    this.setupBroadcastChannel();
  }

  private setupBroadcastChannel(): void {
    if (typeof BroadcastChannel === 'undefined') return;
    try {
      this.channel = new BroadcastChannel('quickdrive_mp_v1');
      this.channel.onmessage = (ev) => {
        const msg = ev.data;
        if (!msg || msg.roomCode !== this.roomCode || msg.senderId === this.localId) return;
        if (this.connectionStatus === 'offline_bots') {
          this.connectionStatus = 'tab_mesh';
        }
        this.handleNetworkMessage(msg);
      };
    } catch {
      this.channel = null;
    }
  }

  connectRoom(roomCode: string, customWsUrl?: string): void {
    this.roomCode = (roomCode.trim().toUpperCase() || 'QUICK1').slice(0, 12);
    if (customWsUrl !== undefined && customWsUrl.trim().length > 0) {
      this.wsUrl = customWsUrl.trim();
    }
    this.enabled = true;
    this.remoteHumans.clear();

    if (this.ws) {
      try { this.ws.close(); } catch {}
      this.ws = null;
    }

    if (this.wsUrl) {
      this.connectionStatus = 'connecting';
      try {
        const sock = new WebSocket(this.wsUrl);
        this.ws = sock;

        sock.onopen = () => {
          this.connectionStatus = 'ws_connected';
          this.sendRaw({
            type: 'join_room',
            roomCode: this.roomCode,
            name: this.playerName,
            carId: 'bavaria-m',
            color: '#3a86ff',
          });
          this.onLobbyChanged?.();
        };

        sock.onmessage = (ev) => {
          try {
            const data = JSON.parse(String(ev.data));
            this.handleNetworkMessage(data);
          } catch {
            // Ignore malformed packets
          }
        };

        sock.onerror = () => {
          if (this.connectionStatus === 'connecting') {
            this.connectionStatus = this.channel ? 'tab_mesh' : 'offline_bots';
            this.onLobbyChanged?.();
          }
        };

        sock.onclose = () => {
          if (this.ws === sock) {
            this.ws = null;
            this.connectionStatus = this.channel ? 'tab_mesh' : 'offline_bots';
            this.onLobbyChanged?.();
          }
        };
      } catch {
        this.connectionStatus = this.channel ? 'tab_mesh' : 'offline_bots';
      }
    } else {
      this.connectionStatus = this.channel ? 'tab_mesh' : 'offline_bots';
    }

    // Announce presence on BroadcastChannel for instant multi-tab play even without server!
    this.broadcastLocal({
      type: 'hello_peer',
      name: this.playerName,
    });
    this.onLobbyChanged?.();
  }

  leaveMultiplayer(): void {
    this.enabled = false;
    this.remoteHumans.clear();
    this.botSim.bots = [];
    if (this.ws) {
      try { this.ws.close(); } catch {}
      this.ws = null;
    }
    this.connectionStatus = 'offline_bots';
    this.onLobbyChanged?.();
  }

  private sendRaw(payload: Record<string, unknown>): void {
    if (this.ws && this.ws.readyState === WebSocket.OPEN) {
      this.ws.send(JSON.stringify(payload));
    }
    this.broadcastLocal(payload);
  }

  private broadcastLocal(payload: Record<string, unknown>): void {
    if (this.channel) {
      try {
        this.channel.postMessage({
          ...payload,
          roomCode: this.roomCode,
          senderId: this.localId,
        });
      } catch {
        // Ignore
      }
    }
  }

  private ensureRemoteHuman(id: string, name: string, carId: string, colorHex: string): RivalDriverState {
    let r = this.remoteHumans.get(id);
    if (!r) {
      r = {
        id,
        name: name || 'Driver',
        isBot: false,
        carId: carId || 'bavaria-m',
        colorHex: colorHex || '#00e5ff',
        colorRgb: hexToRgb(colorHex || '#00e5ff'),
        s: 0,
        lateralOffset: 0,
        relYaw: 0,
        bodyRoll: 0,
        speedKmh: 120,
        steerInput: 0,
        boosting: false,
        headlightsOn: false,
        headlightFlashTimer: 0,
        hornTimer: 0,
        wiperTimer: 0,
        wiperPhase: 0,
        washerTimer: 0,
        crashed: false,
        finished: false,
        finishTimeSec: 0,
        skill: 1,
        targetLat: 0,
        lateralVel: 0,
        decisionTimer: 0,
        cheerCooldown: 0,
      };
      this.remoteHumans.set(id, r);
    } else {
      if (name) r.name = name;
      if (carId) r.carId = carId;
      if (colorHex && colorHex !== r.colorHex) {
        r.colorHex = colorHex;
        r.colorRgb = hexToRgb(colorHex);
      }
    }
    return r;
  }

  private handleNetworkMessage(msg: Record<string, unknown>): void {
    const type = String(msg['type'] || '');

    if (type === 'welcome') {
      if (typeof msg['playerId'] === 'string') {
        this.localId = msg['playerId'];
      }
      return;
    }

    if (type === 'hello_peer') {
      const pid = String(msg['senderId'] || '');
      if (pid && pid !== this.localId) {
        this.ensureRemoteHuman(pid, String(msg['name'] || 'Rival'), 'bavaria-m', '#00e5ff');
        this.broadcastLocal({
          type: 'ack_peer',
          name: this.playerName,
        });
        this.onLobbyChanged?.();
      }
      return;
    }

    if (type === 'ack_peer') {
      const pid = String(msg['senderId'] || '');
      if (pid && pid !== this.localId) {
        this.ensureRemoteHuman(pid, String(msg['name'] || 'Rival'), 'bavaria-m', '#00e5ff');
        this.onLobbyChanged?.();
      }
      return;
    }

    if (type === 'room_state' && Array.isArray(msg['players'])) {
      const seen = new Set<string>();
      for (const p of msg['players'] as Record<string, unknown>[]) {
        const pid = String(p['id'] || '');
        if (!pid || pid === this.localId) continue;
        seen.add(pid);
        const r = this.ensureRemoteHuman(
          pid,
          String(p['name'] || 'Driver'),
          String(p['carId'] || 'bavaria-m'),
          String(p['color'] || '#00e5ff')
        );
        r.crashed = Boolean(p['crashed']);
        r.finished = Boolean(p['finished']);
        r.finishTimeSec = Number(p['finishTime'] || 0);
      }
      // Keep BroadcastChannel peers if WS isn't authoritative
      if (this.connectionStatus === 'ws_connected') {
        for (const k of Array.from(this.remoteHumans.keys())) {
          if (!seen.has(k)) this.remoteHumans.delete(k);
        }
      }
      this.onLobbyChanged?.();
      return;
    }

    if (type === 'race_start') {
      const trackId = Number(msg['trackId'] ?? 0);
      this.onRemoteRaceStart?.(trackId);
      return;
    }

    if (type === 'telemetry') {
      const pid = String(msg['id'] || msg['senderId'] || '');
      if (!pid || pid === this.localId) return;
      const r = this.ensureRemoteHuman(
        pid,
        String(msg['name'] || 'Driver'),
        String(msg['carId'] || 'bavaria-m'),
        String(msg['color'] || '#00e5ff')
      );
      r.targetLat = Number(msg['lat'] ?? r.lateralOffset);
      r.s = Number(msg['s'] ?? r.s);
      r.relYaw = Number(msg['yaw'] ?? 0);
      r.bodyRoll = Number(msg['roll'] ?? 0);
      r.speedKmh = Number(msg['kmh'] ?? 200);
      r.steerInput = Number(msg['steer'] ?? 0);
      r.boosting = Boolean(msg['boost']);
      r.headlightsOn = Boolean(msg['lights']);
      r.crashed = Boolean(msg['crashed']);
      r.finished = Boolean(msg['finished']);
      return;
    }

    if (type === 'player_crashed') {
      const pid = String(msg['id'] || msg['senderId'] || '');
      const r = this.remoteHumans.get(pid);
      if (r && !r.crashed) {
        r.crashed = true;
        this.onStatusFeed?.(`${r.name} CRASHED OUT!`);
      }
      return;
    }

    if (type === 'player_finished') {
      const pid = String(msg['id'] || msg['senderId'] || '');
      const r = this.remoteHumans.get(pid);
      if (r && !r.finished) {
        r.finished = true;
        r.finishTimeSec = Number(msg['time'] || 0);
        this.onStatusFeed?.(`${r.name} FINISHED (${r.finishTimeSec.toFixed(2)}s)!`);
      }
      return;
    }

    if (type === 'passenger_action') {
      const fromName = String(msg['fromName'] || 'Spectator');
      const targetId = String(msg['targetId'] || '');
      const action = String(msg['action'] || 'horn') as PassengerActionType;
      const r = this.remoteHumans.get(targetId);
      if (r) {
        if (action === 'horn') r.hornTimer = 0.35;
        else if (action === 'lights') r.headlightFlashTimer = 0.70;
        else if (action === 'wipers') {
          r.washerTimer = 1.65;
          r.wiperTimer = 2.6;
        }
      }
      this.onPassengerActionReceived?.(fromName, targetId, action);
    }
  }

  /** Broadcast start of a synchronized multiplayer race on `track` */
  requestRaceStart(trackId: number): void {
    if (!this.enabled) return;
    this.sendRaw({
      type: 'start_race',
      trackId,
    });
  }

  /** Reset remote states & spawn deterministic Rival Bots up to max 12 total drivers */
  beginMultiplayerRound(track: TrackDefinition, trackGen: TrackGenerator, defaultHeadlights: boolean): void {
    for (const r of this.remoteHumans.values()) {
      r.crashed = false;
      r.finished = false;
      r.finishTimeSec = 0;
      r.s = 0;
    }
    const maxBotsAllowed = Math.max(0, 11 - this.remoteHumans.size);
    const actualBots = Math.min(this.botFillCount, maxBotsAllowed);
    this.botSim.spawnBots(actualBots, track, trackGen, defaultHeadlights);
  }

  /** All active rival vehicles (both remote human peers and local bots, up to 11) */
  getAllRivals(): RivalDriverState[] {
    const list: RivalDriverState[] = [];
    for (const h of this.remoteHumans.values()) list.push(h);
    for (const b of this.botSim.bots) list.push(b);
    return list;
  }

  getLobbyRoster(localCarId: string, localColorHex: string, localCrashed: boolean, localFinished: boolean, localTime: number): LobbyPlayerSummary[] {
    const roster: LobbyPlayerSummary[] = [
      {
        id: this.localId,
        name: this.playerName,
        carId: localCarId,
        colorHex: localColorHex,
        isLocal: true,
        isBot: false,
        crashed: localCrashed,
        finished: localFinished,
        finishTimeSec: localTime,
      },
    ];
    for (const h of this.remoteHumans.values()) {
      roster.push({
        id: h.id,
        name: h.name,
        carId: h.carId,
        colorHex: h.colorHex,
        isLocal: false,
        isBot: false,
        crashed: h.crashed,
        finished: h.finished,
        finishTimeSec: h.finishTimeSec,
      });
    }
    const maxBots = Math.max(0, 12 - roster.length);
    const botCount = Math.min(this.botFillCount, maxBots);
    for (let i = 0; i < botCount; i++) {
      const b = this.botSim.bots[i];
      roster.push({
        id: b ? b.id : `bot_${i + 1}`,
        name: b ? b.name : `RivalBot_${i + 1}`,
        carId: b ? b.carId : 'corsa-v10',
        colorHex: b ? b.colorHex : '#ff9f1c',
        isLocal: false,
        isBot: true,
        crashed: b ? b.crashed : false,
        finished: b ? b.finished : false,
        finishTimeSec: b ? b.finishTimeSec : 0,
      });
    }
    return roster;
  }

  updateRound(
    dt: number,
    runTimeSec: number,
    track: TrackDefinition,
    trackGen: TrackGenerator,
    traffic: readonly TrafficVehicle[],
    localTelemetry: {
      carId: string;
      colorHex: string;
      s: number;
      lat: number;
      yaw: number;
      roll: number;
      kmh: number;
      steer: number;
      boost: boolean;
      lights: boolean;
      crashed: boolean;
      finished: boolean;
    }
  ): void {
    if (!this.enabled) return;

    // Smoothly interpolate remote human positions between network packets
    for (const h of this.remoteHumans.values()) {
      h.lateralOffset = damp(h.lateralOffset, h.targetLat, 16.0, dt);
      if (!h.crashed && !h.finished) {
        h.s += (h.speedKmh / 3.6) * dt;
      }
      h.headlightFlashTimer = Math.max(0, h.headlightFlashTimer - dt);
      h.hornTimer = Math.max(0, h.hornTimer - dt);
      h.washerTimer = Math.max(0, h.washerTimer - dt);
      if (h.wiperTimer > 0) {
        h.wiperTimer = Math.max(0, h.wiperTimer - dt);
        h.wiperPhase += dt * 1.85;
      } else {
        h.wiperPhase = 0;
      }
    }

    // Step deterministic AI Rival Bots
    this.botSim.update(
      dt,
      runTimeSec,
      track,
      trackGen,
      traffic,
      !localTelemetry.crashed && !localTelemetry.finished,
      (bot) => {
        const pct = Math.round(clamp((bot.s / track.lengthMeters) * 100, 0, 100));
        this.onStatusFeed?.(`${bot.name} CRASHED at ${pct}%!`);
      },
      (fromBotName, action) => {
        // Eliminated bot riding shotgun in player's car triggers playful interaction!
        this.onPassengerActionReceived?.(fromBotName, this.localId, action);
      }
    );

    // Broadcast local telemetry at 20 Hz
    this.sendAccum += dt;
    if (this.sendAccum >= 0.05) {
      this.sendAccum = 0;
      this.sendRaw({
        type: 'telemetry',
        name: this.playerName,
        carId: localTelemetry.carId,
        color: localTelemetry.colorHex,
        s: Number(localTelemetry.s.toFixed(2)),
        lat: Number(localTelemetry.lat.toFixed(2)),
        yaw: Number(localTelemetry.yaw.toFixed(3)),
        roll: Number(localTelemetry.roll.toFixed(3)),
        kmh: Math.round(localTelemetry.kmh),
        steer: Number(localTelemetry.steer.toFixed(2)),
        boost: localTelemetry.boost,
        lights: localTelemetry.lights,
        crashed: localTelemetry.crashed,
        finished: localTelemetry.finished,
      });
    }
  }

  notifyLocalCrashed(progressPct: number): void {
    if (!this.enabled) return;
    this.sendRaw({
      type: 'player_crashed',
      progress: Math.round(progressPct),
    });
  }

  notifyLocalFinished(finishTimeSec: number): void {
    if (!this.enabled) return;
    this.sendRaw({
      type: 'player_finished',
      time: Number(finishTimeSec.toFixed(3)),
    });
  }

  /** Trigger Horn (`H`), Headlights (`L`), or Wipers (`F`) as a Passenger Spectator! */
  sendPassengerInteraction(targetId: string, action: PassengerActionType): void {
    if (!this.enabled) return;
    const handledByBot = this.botSim.applyPassengerAction(targetId, action);
    if (!handledByBot) {
      const rh = this.remoteHumans.get(targetId);
      if (rh) {
        if (action === 'horn') rh.hornTimer = 0.35;
        else if (action === 'lights') rh.headlightFlashTimer = 0.70;
        else if (action === 'wipers') {
          rh.washerTimer = 1.65;
          rh.wiperTimer = 2.6;
        }
      }
    }
    this.sendRaw({
      type: 'passenger_action',
      fromName: this.playerName,
      targetId,
      action,
    });
  }

  /** Render all Ghost-Collision Rival Cars (excluding `spectatedTargetId` when inside their cockpit!) */
  renderRivals(
    runTimeSec: number,
    focusS: number,
    spectatedTargetId: string | null,
    firstPersonSpectate: boolean,
    renderer: Renderer3D,
    trackGen: TrackGenerator,
    carMeshes: ReadonlyMap<string, GPUMesh>
  ): void {
    if (!this.enabled) return;
    const rivals = this.getAllRivals();

    for (let i = 0; i < rivals.length; i++) {
      const r = rivals[i];
      if (firstPersonSpectate && spectatedTargetId === r.id) {
        // We are sitting inside this survivor's passenger seat! Cockpit overlay renders instead.
        continue;
      }
      if (r.s < focusS - 45 || r.s > focusS + 340) continue;

      const mesh = carMeshes.get(r.carId);
      if (!mesh) continue;

      trackGen.sampleRoad(r.s, this.scratchFrame);
      trackGen.composeEntityMatrix(this.scratchMat, this.scratchFrame, r.lateralOffset, 0.0, r.relYaw, r.bodyRoll);

      if (spectatedTargetId === r.id && !firstPersonSpectate) {
        // Solid exterior rendering when chase-spectating a survivor!
        renderer.drawMesh(mesh, this.scratchMat, r.colorRgb);
      } else {
        // Ghost-collision translucent hologram rendering so rivals never block your view or bump you!
        const dist = Math.abs(r.s - focusS);
        const alpha = r.crashed ? 0.22 : clamp(0.26 + (dist / 16.0) * 0.44, 0.26, 0.72);
        renderer.drawGhostMesh(mesh, this.scratchMat, r.colorRgb, alpha, runTimeSec);
      }
    }
  }
}
