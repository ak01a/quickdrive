/**
 * Unified Input Manager supporting Keyboard, Mouse Steering (Cursor & Pointer-Lock),
 * and Browser Gamepad / Steering Wheel API with customizable sensitivity & deadzones.
 */

import { clamp } from './Math3D.js';

export interface InputSettings {
  mouseSteerEnabled: boolean;
  mousePointerLock: boolean;
  mouseSensitivity: number;   // 0.3 .. 2.5
  mouseDeadzone: number;      // 0.0 .. 0.25
  keySteerSensitivity: number;// 0.5 .. 2.0
  gamepadSensitivity: number; // 0.5 .. 2.5
  gamepadDeadzone: number;    // 0.02 .. 0.30
}

export interface ControlSnapshot {
  steer: number;          // -1 (left) .. +1 (right)
  throttle: number;       // 0 .. 1
  brake: number;          // 0 .. 1
  boost: boolean;
  restartJustPressed: boolean;
  cameraJustPressed: boolean;
  hornActive: boolean;
  hornJustPressed: boolean;
  lightsJustPressed: boolean;
  wipersJustPressed: boolean;
  pauseJustPressed: boolean;
  spectatePrevJustPressed: boolean;
  spectateNextJustPressed: boolean;
  activeDevice: 'keyboard' | 'mouse' | 'gamepad';
}

export const DEFAULT_INPUT_SETTINGS: InputSettings = {
  mouseSteerEnabled: false,
  mousePointerLock: false,
  mouseSensitivity: 1.0,
  mouseDeadzone: 0.03,
  keySteerSensitivity: 1.0,
  gamepadSensitivity: 1.15,
  gamepadDeadzone: 0.08,
};

export class InputManager {
  settings: InputSettings = { ...DEFAULT_INPUT_SETTINGS };

  private keysDown = new Set<string>();
  private keysJustPressed = new Set<string>();

  private mouseNormX = 0;       // -1 .. +1 cursor position relative to viewport center
  private pointerLockedSteer = 0;
  private mouseLeftDown = false;
  private mouseRightDown = false;
  private mouseMovedRecently = 0;

  private prevPadButtons: boolean[] = [];
  private keySmoothSteer = 0;
  private p1SmoothSteer = 0;
  private p2SmoothSteer = 0;
  private activeDevice: 'keyboard' | 'mouse' | 'gamepad' = 'keyboard';
  private gameplayActive = false;
  private readonly canvas: HTMLCanvasElement;

  constructor(canvas: HTMLCanvasElement) {
    this.canvas = canvas;
    window.addEventListener('keydown', (e) => {
      // Ignore shortcuts while typing in text inputs (e.g., player name or room code)
      const tag = (e.target as HTMLElement | null)?.tagName;
      if (tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT') {
        if (e.code === 'Escape') {
          (e.target as HTMLElement).blur();
        }
        return;
      }

      if (!this.keysDown.has(e.code)) {
        this.keysJustPressed.add(e.code);
      }
      this.keysDown.add(e.code);
      this.activeDevice = 'keyboard';

      if (['Space', 'ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight'].includes(e.code) && this.gameplayActive) {
        e.preventDefault();
      }
    });

    window.addEventListener('keyup', (e) => {
      this.keysDown.delete(e.code);
    });

    window.addEventListener('blur', () => {
      this.keysDown.clear();
      this.mouseLeftDown = false;
      this.mouseRightDown = false;
    });

    window.addEventListener('mousemove', (e) => {
      if (document.pointerLockElement === this.canvas) {
        this.pointerLockedSteer = clamp(
          this.pointerLockedSteer + (e.movementX / 360) * this.settings.mouseSensitivity,
          -1,
          1
        );
        this.mouseMovedRecently = 1.5;
        this.activeDevice = 'mouse';
      } else if (this.settings.mouseSteerEnabled && this.gameplayActive) {
        const nx = (e.clientX / Math.max(1, window.innerWidth)) * 2 - 1;
        this.mouseNormX = clamp(nx, -1, 1);
        this.mouseMovedRecently = 1.5;
        this.activeDevice = 'mouse';
      }
    });

    this.canvas.addEventListener('mousedown', (e) => {
      if (!this.gameplayActive) return;
      if (this.settings.mouseSteerEnabled && this.settings.mousePointerLock) {
        if (document.pointerLockElement !== this.canvas && this.canvas.requestPointerLock) {
          try {
            this.canvas.requestPointerLock();
          } catch {
            // Ignore pointer lock rejection in restricted contexts
          }
        }
      }
      if (e.button === 0) this.mouseLeftDown = true;
      if (e.button === 2) this.mouseRightDown = true;
    });

    window.addEventListener('mouseup', (e) => {
      if (e.button === 0) this.mouseLeftDown = false;
      if (e.button === 2) this.mouseRightDown = false;
    });

    this.canvas.addEventListener('contextmenu', (e) => {
      if (this.gameplayActive && this.settings.mouseSteerEnabled) {
        e.preventDefault();
      }
    });
  }

  setGameplayActive(active: boolean): void {
    this.gameplayActive = active;
    if (!active) {
      this.mouseLeftDown = false;
      this.mouseRightDown = false;
      if (document.pointerLockElement === this.canvas && document.exitPointerLock) {
        try {
          document.exitPointerLock();
        } catch {
          // Ignore
        }
      }
    }
  }

  resetTransientSteer(): void {
    this.keySmoothSteer = 0;
    this.p1SmoothSteer = 0;
    this.p2SmoothSteer = 0;
    this.pointerLockedSteer = 0;
  }

  /**
   * Poll dedicated 2-Player Local Split-Screen controls on a single keyboard:
   * - Player 1: W/A/S/D + Left Shift/Space (Boost) + C (Camera) + H (Horn) + L (Lights) + F (Wipers)
   * - Player 2: Arrow Keys + Right Shift/Enter/Numpad0 (Boost) + M/Slash (Camera) + K (Horn) + O (Lights)
   */
  pollSplitScreen(dt: number): {
    p1: ControlSnapshot;
    p2: ControlSnapshot;
    restartJustPressed: boolean;
    pauseJustPressed: boolean;
  } {
    const steerRate = 9.0 * this.settings.keySteerSensitivity;
    const centerRate = 11.5 * this.settings.keySteerSensitivity;

    // Player 1 (WASD)
    const p1Raw = (this.keysDown.has('KeyD') ? 1 : 0) - (this.keysDown.has('KeyA') ? 1 : 0);
    if (p1Raw !== 0) {
      this.p1SmoothSteer = clamp(this.p1SmoothSteer + p1Raw * steerRate * dt, -1, 1);
    } else if (Math.abs(this.p1SmoothSteer) < centerRate * dt) {
      this.p1SmoothSteer = 0;
    } else {
      this.p1SmoothSteer -= Math.sign(this.p1SmoothSteer) * centerRate * dt;
    }

    // Player 2 (Arrow Keys)
    const p2Raw = (this.keysDown.has('ArrowRight') ? 1 : 0) - (this.keysDown.has('ArrowLeft') ? 1 : 0);
    if (p2Raw !== 0) {
      this.p2SmoothSteer = clamp(this.p2SmoothSteer + p2Raw * steerRate * dt, -1, 1);
    } else if (Math.abs(this.p2SmoothSteer) < centerRate * dt) {
      this.p2SmoothSteer = 0;
    } else {
      this.p2SmoothSteer -= Math.sign(this.p2SmoothSteer) * centerRate * dt;
    }

    const restartJustPressed = this.keysJustPressed.has('KeyR');
    const pauseJustPressed = this.keysJustPressed.has('Escape');

    const p1: ControlSnapshot = {
      steer: this.p1SmoothSteer,
      throttle: this.keysDown.has('KeyW') ? 1 : 0,
      brake: this.keysDown.has('KeyS') ? 1 : 0,
      boost: this.keysDown.has('ShiftLeft') || this.keysDown.has('Space'),
      restartJustPressed,
      cameraJustPressed: this.keysJustPressed.has('KeyC'),
      hornActive: this.keysDown.has('KeyH'),
      hornJustPressed: this.keysJustPressed.has('KeyH'),
      lightsJustPressed: this.keysJustPressed.has('KeyL'),
      wipersJustPressed: this.keysJustPressed.has('KeyF'),
      pauseJustPressed,
      spectatePrevJustPressed: false,
      spectateNextJustPressed: false,
      activeDevice: 'keyboard',
    };

    const p2: ControlSnapshot = {
      steer: this.p2SmoothSteer,
      throttle: this.keysDown.has('ArrowUp') ? 1 : 0,
      brake: this.keysDown.has('ArrowDown') ? 1 : 0,
      boost: this.keysDown.has('ShiftRight') || this.keysDown.has('Enter') || this.keysDown.has('Numpad0'),
      restartJustPressed,
      cameraJustPressed: this.keysJustPressed.has('KeyM') || this.keysJustPressed.has('Slash'),
      hornActive: this.keysDown.has('KeyK'),
      hornJustPressed: this.keysJustPressed.has('KeyK'),
      lightsJustPressed: this.keysJustPressed.has('KeyO'),
      wipersJustPressed: false,
      pauseJustPressed,
      spectatePrevJustPressed: false,
      spectateNextJustPressed: false,
      activeDevice: 'keyboard',
    };

    this.keysJustPressed.clear();
    return { p1, p2, restartJustPressed, pauseJustPressed };
  }

  poll(dt: number): ControlSnapshot {
    this.mouseMovedRecently = Math.max(0, this.mouseMovedRecently - dt);

    // 1. Keyboard Steering & Throttle
    const keyLeft = this.keysDown.has('KeyA') || this.keysDown.has('ArrowLeft');
    const keyRight = this.keysDown.has('KeyD') || this.keysDown.has('ArrowRight');
    const rawKeySteer = (keyRight ? 1 : 0) - (keyLeft ? 1 : 0);

    const steerRate = 9.5 * this.settings.keySteerSensitivity;
    const centerRate = 12.0 * this.settings.keySteerSensitivity;
    if (rawKeySteer !== 0) {
      this.keySmoothSteer = clamp(this.keySmoothSteer + rawKeySteer * steerRate * dt, -1, 1);
      this.activeDevice = 'keyboard';
    } else {
      if (Math.abs(this.keySmoothSteer) < centerRate * dt) {
        this.keySmoothSteer = 0;
      } else {
        this.keySmoothSteer -= Math.sign(this.keySmoothSteer) * centerRate * dt;
      }
    }

    let throttle = (this.keysDown.has('KeyW') || this.keysDown.has('ArrowUp')) ? 1 : 0;
    let brake = (this.keysDown.has('KeyS') || this.keysDown.has('ArrowDown')) ? 1 : 0;
    let boost = this.keysDown.has('Space') || this.keysDown.has('ShiftLeft');

    let restartJustPressed = this.keysJustPressed.has('KeyR');
    let cameraJustPressed = this.keysJustPressed.has('KeyC');
    let hornActive = this.keysDown.has('KeyH');
    let hornJustPressed = this.keysJustPressed.has('KeyH');
    let lightsJustPressed = this.keysJustPressed.has('KeyL');
    let wipersJustPressed = this.keysJustPressed.has('KeyF');
    let pauseJustPressed = this.keysJustPressed.has('Escape') || this.keysJustPressed.has('KeyP');
    let spectatePrevJustPressed =
      this.keysJustPressed.has('BracketLeft') ||
      this.keysJustPressed.has('KeyQ') ||
      this.keysJustPressed.has('ArrowLeft') ||
      this.keysJustPressed.has('KeyA');
    let spectateNextJustPressed =
      this.keysJustPressed.has('BracketRight') ||
      this.keysJustPressed.has('KeyE') ||
      this.keysJustPressed.has('ArrowRight') ||
      this.keysJustPressed.has('KeyD');

    let steer = this.keySmoothSteer;

    // 2. Mouse Steering (when enabled)
    if (this.settings.mouseSteerEnabled && this.gameplayActive) {
      let mSteer = 0;
      if (document.pointerLockElement === this.canvas) {
        mSteer = this.pointerLockedSteer;
      } else {
        const dz = this.settings.mouseDeadzone;
        const absX = Math.abs(this.mouseNormX);
        if (absX > dz) {
          const norm = (absX - dz) / Math.max(0.01, 1 - dz);
          mSteer = Math.sign(this.mouseNormX) * clamp(norm * 1.45 * this.settings.mouseSensitivity, 0, 1);
        }
      }
      if (rawKeySteer === 0 && (this.mouseMovedRecently > 0 || Math.abs(mSteer) > 0.02)) {
        steer = mSteer;
      }
      if (this.mouseLeftDown) throttle = 1;
      if (this.mouseRightDown) {
        throttle = 1;
        boost = true;
      }
    }

    // 3. Browser Gamepad / Racing Wheel Polling
    const pads = navigator.getGamepads ? navigator.getGamepads() : [];
    for (let i = 0; i < pads.length; i++) {
      const pad = pads[i];
      if (!pad || !pad.connected) continue;

      const axis0 = pad.axes[0] ?? 0;
      const dz = this.settings.gamepadDeadzone;
      if (Math.abs(axis0) > dz) {
        const norm = (Math.abs(axis0) - dz) / Math.max(0.01, 1 - dz);
        const curved = Math.pow(norm, 1.35) * this.settings.gamepadSensitivity;
        steer = Math.sign(axis0) * clamp(curved, 0, 1);
        this.activeDevice = 'gamepad';
      }

      const rt = pad.buttons[7]?.value ?? 0;
      const lt = pad.buttons[6]?.value ?? 0;
      if (rt > 0.05) {
        throttle = Math.max(throttle, rt);
        this.activeDevice = 'gamepad';
      }
      if (lt > 0.05) {
        brake = Math.max(brake, lt);
        this.activeDevice = 'gamepad';
      }
      if (pad.buttons[0]?.pressed || pad.buttons[2]?.pressed) {
        boost = true;
      }
      if (pad.buttons[1]?.pressed) {
        hornActive = true;
      }

      const pressed = (idx: number): boolean => Boolean(pad.buttons[idx]?.pressed);
      const justPressed = (idx: number): boolean => pressed(idx) && !this.prevPadButtons[idx];

      if (justPressed(3)) restartJustPressed = true;      // Y / Triangle = Instant Restart
      if (justPressed(8) || justPressed(11)) cameraJustPressed = true; // Select / R3 = Camera
      if (justPressed(1)) hornJustPressed = true;         // B = Horn
      if (justPressed(5)) lightsJustPressed = true;       // RB = Headlights
      if (justPressed(4)) wipersJustPressed = true;       // LB = Wipers/Spray
      if (justPressed(9)) pauseJustPressed = true;        // Start = Pause
      if (justPressed(14)) spectatePrevJustPressed = true;// D-Pad Left
      if (justPressed(15)) spectateNextJustPressed = true;// D-Pad Right

      this.prevPadButtons = pad.buttons.map((b) => b.pressed);
      break;
    }

    this.keysJustPressed.clear();

    return {
      steer: clamp(steer, -1, 1),
      throttle: clamp(throttle, 0, 1),
      brake: clamp(brake, 0, 1),
      boost,
      restartJustPressed,
      cameraJustPressed,
      hornActive,
      hornJustPressed,
      lightsJustPressed,
      wipersJustPressed,
      pauseJustPressed,
      spectatePrevJustPressed,
      spectateNextJustPressed,
      activeDevice: this.activeDevice,
    };
  }
}
