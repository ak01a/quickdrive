/**
 * "Ride Along" Passenger-Seat Spectate Manager.
 * When a player crashes out in a multiplayer round, smoothly transitions their
 * camera into the right-hand passenger seat (+0.36m X offset) of a surviving
 * rival's cockpit, lets them cycle between survivors, and dispatches playful
 * Horn (H), Headlight Flash (L), and Windshield Fluid / Wiper (F) interactions!
 */

import { type AudioEngine } from '../engine/AudioEngine.js';
import { type ControlSnapshot } from '../engine/InputManager.js';
import { type PassengerActionType, type RivalDriverState } from './LocalRivalSimulator.js';
import { type MultiplayerClient } from './MultiplayerClient.js';

export class SpectateManager {
  active = false;
  targetId: string | null = null;
  passengerFirstPerson = true; // Default straight into the immersive Passenger Seat!
  private interactionCooldown = 0;

  reset(): void {
    this.active = false;
    this.targetId = null;
    this.passengerFirstPerson = true;
    this.interactionCooldown = 0;
  }

  /** Find all rivals still racing (not crashed and not finished) */
  getSurvivingRivals(mp: MultiplayerClient): RivalDriverState[] {
    return mp.getAllRivals()
      .filter((r) => !r.crashed && !r.finished)
      .sort((a, b) => b.s - a.s); // Sorted by race leader first!
  }

  /** Activate Ride-Along Passenger Spectating if any survivors remain */
  tryEnterPassengerSeat(mp: MultiplayerClient): RivalDriverState | null {
    const survivors = this.getSurvivingRivals(mp);
    if (survivors.length === 0) {
      this.active = false;
      this.targetId = null;
      return null;
    }
    this.active = true;
    this.passengerFirstPerson = true;
    if (!this.targetId || !survivors.some((s) => s.id === this.targetId)) {
      this.targetId = survivors[0].id;
    }
    return survivors.find((s) => s.id === this.targetId) ?? survivors[0];
  }

  cycleTarget(mp: MultiplayerClient, delta: -1 | 1): RivalDriverState | null {
    const survivors = this.getSurvivingRivals(mp);
    if (survivors.length === 0) {
      this.active = false;
      this.targetId = null;
      return null;
    }
    const curIdx = survivors.findIndex((s) => s.id === this.targetId);
    const nextIdx = curIdx < 0
      ? 0
      : (curIdx + delta + survivors.length) % survivors.length;
    this.targetId = survivors[nextIdx].id;
    return survivors[nextIdx];
  }

  triggerAction(
    action: PassengerActionType,
    mp: MultiplayerClient,
    audio: AudioEngine,
    onBannerFeedback?: (label: string) => void
  ): void {
    if (!this.active || !this.targetId || this.interactionCooldown > 0) return;
    this.interactionCooldown = 0.22;

    mp.sendPassengerInteraction(this.targetId, action);

    if (action === 'horn') {
      audio.playHornBurst(0.26);
      onBannerFeedback?.('HONKED HORN! [H]');
    } else if (action === 'lights') {
      audio.playHeadlightClick(true);
      onBannerFeedback?.('FLASHED HEADLIGHTS! [L]');
    } else if (action === 'wipers') {
      audio.playWasherSprayAndWipers();
      onBannerFeedback?.('SPRAYED WINDSHIELD FLUID! [F]');
    }
  }

  update(
    dt: number,
    input: ControlSnapshot,
    mp: MultiplayerClient,
    audio: AudioEngine,
    onActionFeedback?: (label: string) => void
  ): RivalDriverState | null {
    if (!this.active) return null;
    this.interactionCooldown = Math.max(0, this.interactionCooldown - dt);

    const survivors = this.getSurvivingRivals(mp);
    if (survivors.length === 0) {
      // Everyone finished or crashed!
      this.active = false;
      this.targetId = null;
      return null;
    }

    // Auto-hop to next surviving car if current driver crashes or finishes!
    let target = survivors.find((s) => s.id === this.targetId) ?? null;
    if (!target) {
      target = survivors[0];
      this.targetId = target.id;
      onActionFeedback?.(`RIDING ALONG WITH ${target.name.toUpperCase()}`);
    }

    if (input.spectatePrevJustPressed) {
      target = this.cycleTarget(mp, -1);
    } else if (input.spectateNextJustPressed) {
      target = this.cycleTarget(mp, 1);
    }

    if (input.cameraJustPressed) {
      this.passengerFirstPerson = !this.passengerFirstPerson;
    }

    if (input.hornJustPressed) {
      this.triggerAction('horn', mp, audio, onActionFeedback);
    }
    if (input.lightsJustPressed) {
      this.triggerAction('lights', mp, audio, onActionFeedback);
    }
    if (input.wipersJustPressed) {
      this.triggerAction('wipers', mp, audio, onActionFeedback);
    }

    return target;
  }
}
