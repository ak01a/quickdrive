/**
 * Ultra-Realistic Physical Crank-Angle Car Engine Synthesizer (Web Audio API + AudioWorklet).
 *
 * Synthesizes authentic IRL automotive acoustics at 44.1/48 kHz sample rate with zero external assets:
 *   - Real crankshaft phase (0..720 deg) & cylinder-by-cylinder firing intervals:
 *       * Inline-4 DOHC (AE86 4A-GE / Roadster): crisp 180-deg pulses + twin-cam intake rasp
 *       * Turbo Inline-4 (Silvia S15 SR20DET): deep JDM cannon muffler waveguide + compressor surge
 *       * 13B-REW Wankel Twin-Rotor (RX-7 FD3S): lumpy idle port-overlap "brap-brap" -> 9,000 RPM rotary howl
 *       * RB26DETT / 2JZ-GTE Inline-6: silky 120-deg six-cylinder harmonic wail + high-boost turbo spool
 *       * Cross/Flat V8 (M3 GTR): muscular V8 exhaust runner cadence + straight-cut spur gear whine
 *       * 90-deg V10 (Huracan): authentic uneven 54°/90° firing intervals producing the IRL V10 fifth-shriek
 *       * 60-deg V12 (Shiden Hyper): 12-cylinder equal-length megaphone header wail to 10,200 RPM
 *   - 1D Acoustic Exhaust Pipe Waveguide (delay line + feedback + muffler absorption)
 *   - Turbulent combustion gas rush + intake induction roar under throttle load
 *   - Realistic fuel-cut Rev-Limiter bounce when held at redline + overrun decel exhaust crackles/burbles
 *   - Continuous Hold-to-Rev showroom system (revs as long as button is held, burbles down on release!)
 */

import { clamp, damp } from './Math3D.js';
import { type EngineSoundProfile } from '../entities/CarCatalog.js';

interface EngineSpecParams {
  id: number;
  firingAnglesDeg: number[]; // Firing angles across 720-deg (4-stroke) cycle
  pipeDelaySamples: number;  // Acoustic exhaust pipe length resonance (at 48kHz)
  pipeFeedback: number;      // Metallic header vs deep muffled resonance
  mufflerCutoffNorm: number; // Base exhaust warmth (0.04 = deep bassy, 0.22 = raspy screamer)
  intakeBark: number;        // Induction airbox growl under throttle
  gasTurbulence: number;     // Exhaust gas whoosh/chuff realism
  pulseDecay: number;        // Sharpness of exhaust valve blowdown
  rotaryPortOverlap: number; // >0 gives authentic Wankel idle/low-RPM brap misfire cadence
  hasTurbo: boolean;
  turboFlutter: boolean;
  gearWhine: number;
}

const PROFILE_SPECS: Record<EngineSoundProfile, EngineSpecParams> = {
  i4_na: {
    id: 0,
    firingAnglesDeg: [0, 180, 360, 540],
    pipeDelaySamples: 138,
    pipeFeedback: 0.44,
    mufflerCutoffNorm: 0.11,
    intakeBark: 0.52,
    gasTurbulence: 0.26,
    pulseDecay: 7.2,
    rotaryPortOverlap: 0,
    hasTurbo: false,
    turboFlutter: false,
    gearWhine: 0.02,
  },
  i4_roadster: {
    id: 1,
    firingAnglesDeg: [0, 180, 360, 540],
    pipeDelaySamples: 122,
    pipeFeedback: 0.48,
    mufflerCutoffNorm: 0.13,
    intakeBark: 0.46,
    gasTurbulence: 0.24,
    pulseDecay: 7.8,
    rotaryPortOverlap: 0,
    hasTurbo: false,
    turboFlutter: false,
    gearWhine: 0.02,
  },
  i4_turbo: {
    id: 2,
    firingAnglesDeg: [0, 176, 360, 536], // Slight unequal-header turbo manifold rumble!
    pipeDelaySamples: 168,
    pipeFeedback: 0.38,
    mufflerCutoffNorm: 0.085,
    intakeBark: 0.36,
    gasTurbulence: 0.34,
    pulseDecay: 6.4,
    rotaryPortOverlap: 0,
    hasTurbo: true,
    turboFlutter: true,
    gearWhine: 0.05,
  },
  rotary_13b: {
    id: 3,
    // 13B Twin-Rotor: 6 rotor combustion events per 2 eccentric shaft revolutions, crisp peripheral/bridge-port pulse!
    firingAnglesDeg: [0, 120, 240, 360, 480, 600],
    pipeDelaySamples: 96,
    pipeFeedback: 0.58,
    mufflerCutoffNorm: 0.165,
    intakeBark: 0.48,
    gasTurbulence: 0.30,
    pulseDecay: 5.4,
    rotaryPortOverlap: 1.0, // Signature 13B brap-brap-brap idle & low-RPM bridgeport cadence!
    hasTurbo: true,
    turboFlutter: true,
    gearWhine: 0.06,
  },
  i6_rb26: {
    id: 4,
    firingAnglesDeg: [0, 120, 240, 360, 480, 600],
    pipeDelaySamples: 112,
    pipeFeedback: 0.54,
    mufflerCutoffNorm: 0.135,
    intakeBark: 0.56,
    gasTurbulence: 0.30,
    pulseDecay: 7.6,
    rotaryPortOverlap: 0,
    hasTurbo: true,
    turboFlutter: false,
    gearWhine: 0.12,
  },
  i6_2jz: {
    id: 5,
    firingAnglesDeg: [0, 120, 240, 360, 480, 600],
    pipeDelaySamples: 146,
    pipeFeedback: 0.46,
    mufflerCutoffNorm: 0.105,
    intakeBark: 0.48,
    gasTurbulence: 0.38,
    pulseDecay: 6.8,
    rotaryPortOverlap: 0,
    hasTurbo: true,
    turboFlutter: true,
    gearWhine: 0.06,
  },
  v8_flat: {
    id: 6,
    // Muscular V8 firing with subtle cross/flat header bank offset for authentic V8 throatiness!
    firingAnglesDeg: [0, 90, 200, 270, 360, 450, 560, 630],
    pipeDelaySamples: 132,
    pipeFeedback: 0.46,
    mufflerCutoffNorm: 0.125,
    intakeBark: 0.60,
    gasTurbulence: 0.28,
    pulseDecay: 8.2,
    rotaryPortOverlap: 0,
    hasTurbo: false,
    turboFlutter: false,
    gearWhine: 0.46, // Iconic M3 GTR straight-cut gearbox whine!
  },
  v10_na: {
    id: 7,
    // Real-world 90-deg V10 uneven firing order (54° - 90° - 54° - 90°...) -> signature Huracan V10 howl!
    firingAnglesDeg: [0, 54, 144, 198, 288, 342, 432, 486, 576, 630],
    pipeDelaySamples: 86,
    pipeFeedback: 0.56,
    mufflerCutoffNorm: 0.175,
    intakeBark: 0.62,
    gasTurbulence: 0.25,
    pulseDecay: 9.0,
    rotaryPortOverlap: 0,
    hasTurbo: false,
    turboFlutter: false,
    gearWhine: 0.14,
  },
    v12_hybrid: {
    id: 8,
    firingAnglesDeg: [0, 60, 120, 180, 240, 300, 360, 420, 480, 540, 600, 660],
    pipeDelaySamples: 68,
    pipeFeedback: 0.60,
    mufflerCutoffNorm: 0.175,
    intakeBark: 0.56,
    gasTurbulence: 0.22,
    pulseDecay: 9.2,
    rotaryPortOverlap: 0,
    hasTurbo: false,
    turboFlutter: false,
    gearWhine: 0.28,
  },
  bike_i4_screamer: {
    id: 9,
    // 600cc / 1300cc Inline-4 Sportbike: ultra-short titanium slip-on header + crisp 14,500 RPM shriek!
    firingAnglesDeg: [0, 180, 360, 540],
    pipeDelaySamples: 72,
    pipeFeedback: 0.56,
    mufflerCutoffNorm: 0.165,
    intakeBark: 0.58,
    gasTurbulence: 0.22,
    pulseDecay: 8.8,
    rotaryPortOverlap: 0,
    hasTurbo: false,
    turboFlutter: false,
    gearWhine: 0.16,
  },
  bike_v4_desmo: {
    id: 10,
    // 998cc 90-deg Twin-Pulse Desmo V4 (MotoGP 0°-90°-290°-380° big-bang cadence!)
    firingAnglesDeg: [0, 90, 290, 380],
    pipeDelaySamples: 88,
    pipeFeedback: 0.54,
    mufflerCutoffNorm: 0.15,
    intakeBark: 0.62,
    gasTurbulence: 0.26,
    pulseDecay: 8.0,
    rotaryPortOverlap: 0,
    hasTurbo: false,
    turboFlutter: false,
    gearWhine: 0.18,
  },
  bike_h2_supercharged: {
    id: 11,
    // 998cc Centrifugal Supercharged Hyperbike: ferocious blown I4 + impeller whistle & chirp!
    firingAnglesDeg: [0, 180, 360, 540],
    pipeDelaySamples: 76,
    pipeFeedback: 0.58,
    mufflerCutoffNorm: 0.16,
    intakeBark: 0.60,
    gasTurbulence: 0.28,
    pulseDecay: 8.6,
    rotaryPortOverlap: 0,
    hasTurbo: true,
    turboFlutter: true,
    gearWhine: 0.34,
  },
};

/**
 * Dedicated 48kHz AudioWorklet source: simulates real crank angle, cylinder blowdown pulses,
 * turbulent combustion gas noise, 1D exhaust pipe waveguide, rev-limiter chop, & overrun crackles!
 */
const ENGINE_WORKLET_CODE = `
const PROFILES = ${JSON.stringify(Object.values(PROFILE_SPECS))};
const TWO_CYCLE_RAD = Math.PI * 4.0; // 720 degrees

class PhysicalEngineProcessor extends AudioWorkletProcessor {
  constructor() {
    super();
    this.profileIdx = 0;
    this.crankRad = 0.0;
    this.smoothRpm = 1000.0;
    this.smoothThrottle = 0.0;
    this.prevThrottle = 0.0;
    this.overrunEnergy = 0.0;
    this.limiterCut = false;
    this.limiterPhase = 0.0;
    this.brapCounter = 0;

    // 1D Exhaust Pipe Waveguide delay line
    this.pipeBuf = new Float32Array(1024);
    this.pipeWrite = 0;

    // Multi-stage acoustic filters (muffler lowpass, cabinet body resonance, DC blocker)
    this.lp1 = 0.0;
    this.lp2 = 0.0;
    this.intakeLp = 0.0;
    this.dcX = 0.0;
    this.dcY = 0.0;

    // Active combustion pulse envelope & turbulent gas burst
    this.pulseEnv = 0.0;
    this.pulsePhase = 0.0;
    this.crackleEnv = 0.0;
    this.noiseSeed = 22222;

    // Per-cylinder manufacturing/runner variance so engine never sounds robotic
    this.cylGains = [1.0, 0.92, 1.07, 0.95, 1.04, 0.91, 1.06, 0.94, 1.03, 0.96, 1.05, 0.93];

    this.port.onmessage = (e) => {
      if (e.data && typeof e.data.profileId === 'number') {
        this.profileIdx = Math.max(0, Math.min(PROFILES.length - 1, e.data.profileId | 0));
      }
    };
  }

  static get parameterDescriptors() {
    return [
      { name: 'rpm', defaultValue: 1000, minValue: 500, maxValue: 18000, automationRate: 'k-rate' },
      { name: 'redline', defaultValue: 8000, minValue: 5000, maxValue: 18000, automationRate: 'k-rate' },
      { name: 'throttle', defaultValue: 0, minValue: 0, maxValue: 1.5, automationRate: 'k-rate' },
      { name: 'gain', defaultValue: 0, minValue: 0, maxValue: 2.0, automationRate: 'k-rate' },
      { name: 'limiterMode', defaultValue: 0, minValue: 0, maxValue: 1, automationRate: 'k-rate' }
    ];
  }

  fastNoise() {
    this.noiseSeed = (Math.imul(this.noiseSeed, 1664525) + 1013904223) | 0;
    return (this.noiseSeed >> 16) / 32768.0;
  }

  process(_inputs, outputs, parameters) {
    const out = outputs[0][0];
    if (!out) return true;

    const targetRpm = parameters.rpm[0];
    const redline = parameters.redline[0];
    const targetThrottle = parameters.throttle[0];
    const outGain = parameters.gain[0];
    const limiterMode = parameters.limiterMode[0];

    if (outGain < 0.0002) {
      out.fill(0);
      this.smoothRpm = targetRpm;
      return true;
    }

    const spec = PROFILES[this.profileIdx] || PROFILES[0];
    const angles = spec.firingAnglesDeg;
    const numEvents = angles.length;
    const sr = sampleRate;

    // Detect sudden throttle lift at high RPM -> charge exhaust overrun crackles/burbles!
    if (this.prevThrottle - targetThrottle > 0.25 && this.smoothRpm > 3200) {
      this.overrunEnergy = Math.min(1.0, this.overrunEnergy + 0.85);
    }
    this.prevThrottle = targetThrottle;

    const delayLen = Math.max(24, Math.min(900, Math.round(spec.pipeDelaySamples * (sr / 48000))));

    for (let i = 0; i < out.length; i++) {
      this.smoothRpm += (targetRpm - this.smoothRpm) * 0.0028;
      this.smoothThrottle += (targetThrottle - this.smoothThrottle) * 0.004;

      // Smooth soft-governor ONLY in neutral Hold-to-Rev (limiterMode > 0.5).
      // During highway driving (limiterMode == 0), zero ignition chop so max-RPM cruising is 100% smooth!
      let effRpm = this.smoothRpm;
      let fuelSparkActive = 1.0;
      if (limiterMode > 0.5 && effRpm >= redline * 0.992 && this.smoothThrottle > 0.35) {
        this.limiterPhase += 1 / sr;
        const wave = 0.5 + 0.5 * Math.sin(this.limiterPhase * Math.PI * 2.0 * 9.5);
        effRpm -= 110.0 * wave;
        fuelSparkActive = 0.72 + 0.28 * (1.0 - wave);
      } else {
        this.limiterPhase = 0.0;
      }

      const prevRad = this.crankRad;
      const dRad = (Math.max(550, effRpm) / 60.0) * (Math.PI * 2.0) / sr;
      this.crankRad += dRad;
      const wrapped = this.crankRad >= TWO_CYCLE_RAD;
      if (wrapped) {
        this.crankRad -= TWO_CYCLE_RAD;
      }

      const rpmRatio = Math.min(1.05, effRpm / Math.max(5000, redline));
      const portResonanceHz = 110 + rpmRatio * 185 + (spec.rotaryPortOverlap > 0 ? 68 : 0);
      const portPhaseStep = (portResonanceHz * Math.PI * 2.0) / sr;

      // Check if any cylinder / rotor crossed its exhaust-valve opening angle on this sample (with subsample interpolation!)
      for (let c = 0; c < numEvents; c++) {
        const fireRad = angles[c] * (Math.PI / 180.0);
        let crossed = false;
        let overshootRad = 0.0;
        if (!wrapped) {
          if (prevRad < fireRad && this.crankRad >= fireRad) {
            crossed = true;
            overshootRad = this.crankRad - fireRad;
          }
        } else {
          if (prevRad < fireRad) {
            crossed = true;
            overshootRad = (this.crankRad + TWO_CYCLE_RAD) - fireRad;
          } else if (this.crankRad >= fireRad) {
            crossed = true;
            overshootRad = this.crankRad - fireRad;
          }
        }

        if (crossed) {
          this.brapCounter = (this.brapCounter + 1) & 1023;
          let cylAmp = this.cylGains[c % 12] * (0.95 + 0.05 * this.fastNoise());

          // 13B Rotary port-overlap lumpy idle / low-RPM brap cadence!
          if (spec.rotaryPortOverlap > 0.5 && effRpm < 3100 && this.smoothThrottle < 0.32) {
            const brapMod = ((this.brapCounter % 5) < 2) ? 0.18 : 1.38;
            cylAmp *= brapMod;
          }

          const loadScale = 0.38 + 0.62 * Math.min(1.2, this.smoothThrottle);
          // Smooth high-RPM Overlap Blending so pulses fuse into a rich, velvety exhaust wail with zero buzz!
          const hiRpmSmooth = Math.max(0.32, 0.58 - rpmRatio * 0.22);
          this.pulseEnv = Math.min(1.55, this.pulseEnv * hiRpmSmooth + cylAmp * loadScale * fuelSparkActive * (1.0 - rpmRatio * 0.16));
          const subFrac = dRad > 1e-6 ? Math.max(0.0, Math.min(1.0, overshootRad / dRad)) : 0.0;
          this.pulsePhase = subFrac * portPhaseStep;
        }
      }

      // Overrun unburnt-fuel exhaust crackles & pops on deceleration!
      if (this.overrunEnergy > 0.01) {
        this.overrunEnergy *= 0.99994;
        if (this.smoothThrottle < 0.15 && Math.abs(this.fastNoise()) > 0.9987) {
          this.crackleEnv = 0.60 + 0.50 * Math.abs(this.fastNoise());
        }
      }

      // Synthesize physical exhaust valve blowdown wave + turbulent gas rush
      this.pulsePhase += portPhaseStep;
      const decayStep = Math.exp(-(spec.pulseDecay * (1.0 + rpmRatio * 1.45)) * (250.0 / sr));
      this.pulseEnv *= decayStep;

      const noise = this.fastNoise();
      const waveFront = Math.sin(this.pulsePhase) + 0.38 * Math.sin(this.pulsePhase * 2.0 + 0.4);
      const gasChuff = noise * spec.gasTurbulence * (0.35 + 0.65 * this.smoothThrottle) * (1.0 - rpmRatio * 0.25);
      const rawCyl = this.pulseEnv * (waveFront * 0.80 + gasChuff);

      // Decel exhaust pop impulse
      this.crackleEnv *= 0.992;
      const crackleSig = this.crackleEnv * noise * 1.20;

      // 1D Exhaust Pipe Waveguide (circular delay buffer + tailpipe reflection)
      const readIdx = (this.pipeWrite - delayLen + 1024) & 1023;
      const delayed = this.pipeBuf[readIdx];
      const pipeIn = rawCyl + crackleSig + delayed * (spec.pipeFeedback * (1.0 - rpmRatio * 0.14));
      this.pipeBuf[this.pipeWrite] = Math.tanh(pipeIn * 0.90);
      this.pipeWrite = (this.pipeWrite + 1) & 1023;

      // Warm Muffler + Throttle Induction Filter (capped smoothly at 0.38 so peak RPM stays warm & musical, never shrill!)
      const dynCut = Math.min(0.38, spec.mufflerCutoffNorm * (0.75 + rpmRatio * 1.65) * (0.65 + 0.55 * this.smoothThrottle));
      this.lp1 += dynCut * (pipeIn - this.lp1);
      this.lp2 += Math.min(0.56, dynCut * 1.35) * (this.lp1 - this.lp2);

      // Deep induction airbox bark under heavy throttle load
      const induction = Math.tanh(rawCyl * 1.65) * spec.intakeBark * this.smoothThrottle;
      this.intakeLp += 0.075 * (induction - this.intakeLp);

      const combined = this.lp2 * 0.82 + this.intakeLp * 0.50 + delayed * 0.22;

      // DC Blocker + Warm Analog Saturation
      const dcOut = combined - this.dcX + 0.995 * this.dcY;
      this.dcX = combined;
      this.dcY = dcOut;

      out[i] = Math.tanh(dcOut * 1.25) * outGain;
    }

    return true;
  }
}

registerProcessor('qd-physical-engine', PhysicalEngineProcessor);
`;

export class AudioEngine {
  private ctx: AudioContext | null = null;
  private masterGain: GainNode | null = null;
  private noiseBuffer: AudioBuffer | null = null;

  private activeProfile: EngineSoundProfile = 'i4_na';

  // Primary 48kHz Physical AudioWorklet Engine Node
  private workletNode: AudioWorkletNode | null = null;
  private workletReady = false;
  private workletInitStarted = false;

  // Fallback oscillator chain (used for first ~30ms while AudioWorklet module compiles, or if unsupported)
  private fallbackOscA: OscillatorNode | null = null;
  private fallbackOscB: OscillatorNode | null = null;
  private fallbackFilter: BiquadFilterNode | null = null;
  private fallbackGain: GainNode | null = null;

  // Auxiliary mechanical layers: Straight-cut Gearbox Whine & Turbocharger Spool Air-Rush
  private oscWhine: OscillatorNode | null = null;
  private whineGain: GainNode | null = null;
  private oscTurboWhistle: OscillatorNode | null = null;
  private turboWhistleGain: GainNode | null = null;
  private turboAirSource: AudioBufferSourceNode | null = null;
  private turboAirFilter: BiquadFilterNode | null = null;
  private turboAirGain: GainNode | null = null;

  // High-speed Aerodynamic Wind Rush
  private windSource: AudioBufferSourceNode | null = null;
  private windFilter: BiquadFilterNode | null = null;
  private windGain: GainNode | null = null;

  // Dual-tone Car Horn
  private hornOscA: OscillatorNode | null = null;
  private hornOscB: OscillatorNode | null = null;
  private hornGain: GainNode | null = null;

  // Realistic Brake Pad Rotor Bite + Tire Threshold Scrub/Squeal
  private brakeScrubSource: AudioBufferSourceNode | null = null;
  private brakeScrubFilter: BiquadFilterNode | null = null;
  private brakeScrubGain: GainNode | null = null;
  private brakeSquealOscA: OscillatorNode | null = null;
  private brakeSquealOscB: OscillatorNode | null = null;
  private brakeSquealFilter: BiquadFilterNode | null = null;
  private brakeSquealGain: GainNode | null = null;

  // Continuous Hold-to-Rev Garage / Setup state!
  private manualRevHeld = false;
  private manualRevCooldown = 0; // Keeps engine burbling down naturally to idle after releasing button!
  private manualRevProfile: EngineSoundProfile = 'i4_na';
  private manualRevIdleRpm = 950;
  private manualRevRedlineRpm = 7800;
  private manualRevCurrentRpm = 950;

  masterVolume = 0.70;
  engineVolume = 0.85;
  sfxVolume = 0.85;
  voiceVolume = 0.95;
  voiceEnabled = true;
  muted = false;

  // Story Character Voiceover Engine (Web Speech API + Web Audio Formant Vocal Fallback)
  private cachedSpeechVoices: SpeechSynthesisVoice[] = [];
  private speechVoicesHooked = false;
  private voiceSeqId = 0;
  private voiceSpeaking = false;
  private activeVoiceCharId = 'kenji';
  private activeVoiceEngine: 'speech_synthesis' | 'formant_synth' | 'idle' = 'idle';
  private voiceSpokenCount = 0;
  private voiceEndTimer = 0;
  private activeFormantNodes: { stop: () => void }[] = [];
  private onVoiceEndCb?: () => void;

  constructor() {
    this.initSpeechVoiceCache();
  }

  private initSpeechVoiceCache(): void {
    if (typeof window === 'undefined' || !('speechSynthesis' in window) || this.speechVoicesHooked) return;
    this.speechVoicesHooked = true;
    try {
      const refresh = (): void => {
        try {
          this.cachedSpeechVoices = window.speechSynthesis.getVoices() || [];
        } catch {
          this.cachedSpeechVoices = [];
        }
      };
      refresh();
      window.speechSynthesis.addEventListener?.('voiceschanged', refresh);
    } catch {
      // Ignore restricted speech contexts
    }
  }

  unlock(): void {
    if (!this.ctx) {
      const AudioCtx = window.AudioContext || (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
      if (!AudioCtx) return;
      this.ctx = new AudioCtx({ latencyHint: 'interactive' });
      this.setupGraph();
    }
    if (this.ctx && this.ctx.state === 'suspended') {
      this.ctx.resume().catch(() => {});
    }
  }

  private setupGraph(): void {
    const ctx = this.ctx!;
    this.masterGain = ctx.createGain();
    this.masterGain.gain.value = this.muted ? 0 : this.masterVolume;
    this.masterGain.connect(ctx.destination);

    // Pre-bake 2-second pink/turbulent noise buffer
    const len = ctx.sampleRate * 2;
    const buf = ctx.createBuffer(1, len, ctx.sampleRate);
    const data = buf.getChannelData(0);
    let b0 = 0, b1 = 0, b2 = 0;
    for (let i = 0; i < len; i++) {
      const white = Math.random() * 2 - 1;
      b0 = 0.99765 * b0 + white * 0.0990460;
      b1 = 0.96300 * b1 + white * 0.2965164;
      b2 = 0.57000 * b2 + white * 1.0526913;
      data[i] = clamp((b0 + b1 + b2 + white * 0.1848) * 0.22, -1, 1);
    }
    this.noiseBuffer = buf;

    // Fallback instant engine chain (silenced automatically as soon as AudioWorklet activates)
    this.fallbackFilter = ctx.createBiquadFilter();
    this.fallbackFilter.type = 'lowpass';
    this.fallbackFilter.frequency.value = 600;
    this.fallbackGain = ctx.createGain();
    this.fallbackGain.gain.value = 0;
    this.fallbackOscA = ctx.createOscillator();
    this.fallbackOscA.type = 'sawtooth';
    this.fallbackOscB = ctx.createOscillator();
    this.fallbackOscB.type = 'triangle';
    this.fallbackOscA.connect(this.fallbackFilter);
    this.fallbackOscB.connect(this.fallbackFilter);
    this.fallbackFilter.connect(this.fallbackGain);
    this.fallbackGain.connect(this.masterGain);
    this.fallbackOscA.start();
    this.fallbackOscB.start();

    // Load 48kHz Physical Crank-Angle AudioWorklet via inline Blob URL!
    if (ctx.audioWorklet && !this.workletInitStarted) {
      this.workletInitStarted = true;
      const blob = new Blob([ENGINE_WORKLET_CODE], { type: 'application/javascript' });
      const blobUrl = URL.createObjectURL(blob);
      ctx.audioWorklet.addModule(blobUrl).then(() => {
        URL.revokeObjectURL(blobUrl);
        if (!this.ctx || !this.masterGain) return;
        const node = new AudioWorkletNode(this.ctx, 'qd-physical-engine');
        // Warm cabinet/body EQ shaping after waveguide
        const bodySub = this.ctx.createBiquadFilter();
        bodySub.type = 'lowshelf';
        bodySub.frequency.value = 145;
        bodySub.gain.value = 4.5;

        const presence = this.ctx.createBiquadFilter();
        presence.type = 'peaking';
        presence.frequency.value = 1350;
        presence.Q.value = 1.1;
        presence.gain.value = 2.8;

        node.connect(bodySub);
        bodySub.connect(presence);
        presence.connect(this.masterGain);

        node.port.postMessage({ profileId: PROFILE_SPECS[this.activeProfile].id });
        this.workletNode = node;
        this.workletReady = true;
        if (this.fallbackGain) {
          this.fallbackGain.gain.setValueAtTime(0, this.ctx.currentTime);
        }
      }).catch(() => {
        this.workletReady = false;
      });
    }

    // Straight-cut Gearbox Whine
    this.oscWhine = ctx.createOscillator();
    this.oscWhine.type = 'sine';
    this.whineGain = ctx.createGain();
    this.whineGain.gain.value = 0;
    this.oscWhine.connect(this.whineGain);
    this.whineGain.connect(this.masterGain);
    this.oscWhine.start();

    // Realistic Turbocharger Spool (Filtered Air Suction + Subtle Turbine Blade Whistle)
    this.oscTurboWhistle = ctx.createOscillator();
    this.oscTurboWhistle.type = 'sine';
    this.turboWhistleGain = ctx.createGain();
    this.turboWhistleGain.gain.value = 0;
    this.oscTurboWhistle.connect(this.turboWhistleGain);
    this.turboWhistleGain.connect(this.masterGain);
    this.oscTurboWhistle.start();

    this.turboAirSource = ctx.createBufferSource();
    this.turboAirSource.buffer = this.noiseBuffer;
    this.turboAirSource.loop = true;
    this.turboAirFilter = ctx.createBiquadFilter();
    this.turboAirFilter.type = 'bandpass';
    this.turboAirFilter.frequency.value = 2400;
    this.turboAirFilter.Q.value = 2.6;
    this.turboAirGain = ctx.createGain();
    this.turboAirGain.gain.value = 0;
    this.turboAirSource.connect(this.turboAirFilter);
    this.turboAirFilter.connect(this.turboAirGain);
    this.turboAirGain.connect(this.masterGain);
    this.turboAirSource.start();

    // Aerodynamic Wind Rush
    this.windSource = ctx.createBufferSource();
    this.windSource.buffer = this.noiseBuffer;
    this.windSource.loop = true;
    this.windFilter = ctx.createBiquadFilter();
    this.windFilter.type = 'bandpass';
    this.windFilter.frequency.value = 450;
    this.windFilter.Q.value = 0.9;
    this.windGain = ctx.createGain();
    this.windGain.gain.value = 0;
    this.windSource.connect(this.windFilter);
    this.windFilter.connect(this.windGain);
    this.windGain.connect(this.masterGain);
    this.windSource.start();

    // Dual-Tone Car Horn
    const hornFilter = ctx.createBiquadFilter();
    hornFilter.type = 'lowpass';
    hornFilter.frequency.value = 1650;
    this.hornGain = ctx.createGain();
    this.hornGain.gain.value = 0;
    this.hornOscA = ctx.createOscillator();
    this.hornOscA.type = 'sawtooth';
    this.hornOscA.frequency.value = 415;
    this.hornOscB = ctx.createOscillator();
    this.hornOscB.type = 'sawtooth';
    this.hornOscB.frequency.value = 515;
    this.hornOscA.connect(hornFilter);
    this.hornOscB.connect(hornFilter);
    hornFilter.connect(this.hornGain);
    this.hornGain.connect(this.masterGain);
    this.hornOscA.start();
    this.hornOscB.start();

    // Realistic Ventilated Disc-Brake Pad Friction & Tire Scrub + Threshold Squeal
    this.brakeScrubSource = ctx.createBufferSource();
    this.brakeScrubSource.buffer = this.noiseBuffer;
    this.brakeScrubSource.loop = true;
    this.brakeScrubFilter = ctx.createBiquadFilter();
    this.brakeScrubFilter.type = 'bandpass';
    this.brakeScrubFilter.frequency.value = 680;
    this.brakeScrubFilter.Q.value = 1.35;
    this.brakeScrubGain = ctx.createGain();
    this.brakeScrubGain.gain.value = 0;
    this.brakeScrubSource.connect(this.brakeScrubFilter);
    this.brakeScrubFilter.connect(this.brakeScrubGain);
    this.brakeScrubGain.connect(this.masterGain);
    this.brakeScrubSource.start();

    this.brakeSquealFilter = ctx.createBiquadFilter();
    this.brakeSquealFilter.type = 'bandpass';
    this.brakeSquealFilter.frequency.value = 1920;
    this.brakeSquealFilter.Q.value = 3.8;
    this.brakeSquealGain = ctx.createGain();
    this.brakeSquealGain.gain.value = 0;
    this.brakeSquealOscA = ctx.createOscillator();
    this.brakeSquealOscA.type = 'triangle';
    this.brakeSquealOscA.frequency.value = 1740;
    this.brakeSquealOscB = ctx.createOscillator();
    this.brakeSquealOscB.type = 'sine';
    this.brakeSquealOscB.frequency.value = 2310;
    this.brakeSquealOscA.connect(this.brakeSquealFilter);
    this.brakeSquealOscB.connect(this.brakeSquealFilter);
    this.brakeSquealFilter.connect(this.brakeSquealGain);
    this.brakeSquealGain.connect(this.masterGain);
    this.brakeSquealOscA.start();
    this.brakeSquealOscB.start();
  }

  setEngineProfile(profile: EngineSoundProfile): void {
    if (this.activeProfile === profile) return;
    this.activeProfile = profile;
    if (this.workletNode) {
      this.workletNode.port.postMessage({ profileId: PROFILE_SPECS[profile].id });
    }
  }

  setVolumes(
    master: number,
    engine: number,
    sfx: number,
    muted: boolean,
    voiceVolume: number = this.voiceVolume,
    voiceEnabled: boolean = this.voiceEnabled
  ): void {
    this.masterVolume = clamp(master, 0, 1);
    this.engineVolume = clamp(engine, 0, 1);
    this.sfxVolume = clamp(sfx, 0, 1);
    this.voiceVolume = clamp(voiceVolume, 0, 1);
    const wasVoiceEnabled = this.voiceEnabled;
    this.voiceEnabled = voiceEnabled;
    this.muted = muted;
    if (this.masterGain && this.ctx) {
      this.masterGain.gain.setTargetAtTime(muted ? 0 : this.masterVolume, this.ctx.currentTime, 0.03);
    }
    if ((muted || !voiceEnabled) && (wasVoiceEnabled || this.voiceSpeaking)) {
      this.stopStoryVoice();
    }
  }

  /**
   * Begin Continuous Hold-to-Rev in Garage / Free Run Setup!
   * Holds throttle wide open for as long as the user holds the button, bouncing off redline!
   */
  startHoldRev(profile: EngineSoundProfile, idleRpm: number, redlineRpm: number): void {
    this.unlock();
    this.manualRevProfile = profile;
    this.manualRevIdleRpm = idleRpm;
    this.manualRevRedlineRpm = redlineRpm;
    if (!this.manualRevHeld && this.manualRevCooldown <= 0) {
      this.manualRevCurrentRpm = idleRpm;
    }
    this.manualRevHeld = true;
    this.manualRevCooldown = 1.45;
  }

  /** Release Hold-to-Rev: engine drops naturally to idle with overrun crackles & turbo flutter! */
  stopHoldRev(): void {
    if (!this.manualRevHeld) return;
    this.manualRevHeld = false;
    this.manualRevCooldown = 1.35;
    // Trigger authentic turbo flutter / blow-off hiss if revved above 4,200 RPM!
    if (this.manualRevCurrentRpm > 4200 && PROFILE_SPECS[this.manualRevProfile].hasTurbo) {
      this.playGearShift(this.manualRevProfile, true);
    }
  }

  /** Short tap preview (e.g. when clicking a car card once in the Garage list) */
  playGarageRevPreview(profile: EngineSoundProfile, idleRpm: number, redlineRpm: number): void {
    this.startHoldRev(profile, idleRpm, redlineRpm);
    window.setTimeout(() => {
      // Only auto-release if user isn't actively holding the rev button!
      if (this.manualRevCooldown > 1.0 && !document.querySelector('#btn-rev-sound:active')) {
        this.stopHoldRev();
      }
    }, 520);
  }

  getManualRevTelemetry(): { active: boolean; held: boolean; rpm: number; rpmNorm: number } {
    const active = this.manualRevHeld || this.manualRevCooldown > 0.05;
    const norm = clamp(
      (this.manualRevCurrentRpm - this.manualRevIdleRpm) / Math.max(1000, this.manualRevRedlineRpm - this.manualRevIdleRpm),
      0,
      1
    );
    return { active, held: this.manualRevHeld, rpm: this.manualRevCurrentRpm, rpmNorm: norm };
  }

  /** Step continuous Hold-to-Rev physics while in Menus / Garage */
  updateMenuRev(dt: number): void {
    if (!this.manualRevHeld && this.manualRevCooldown <= 0) {
      this.driveEngineNodes(false, this.activeProfile, 1000, 8000, 0, 0, 0, false, false, false);
      return;
    }

    if (this.manualRevHeld) {
      this.manualRevCooldown = 1.05;
      // Snappy unloaded neutral flywheel acceleration straight up to redline limiter!
      const span = this.manualRevRedlineRpm - this.manualRevIdleRpm;
      const climbRate = span * 2.45;
      this.manualRevCurrentRpm = Math.min(
        this.manualRevRedlineRpm * 1.006,
        this.manualRevCurrentRpm + climbRate * dt
      );
    } else {
      this.manualRevCooldown = Math.max(0, this.manualRevCooldown - dt);
      // Realistic flywheel RPM decay back down to lumpy idle with exhaust burbles
      this.manualRevCurrentRpm = damp(this.manualRevCurrentRpm, this.manualRevIdleRpm, 4.6, dt);
    }

    const rpmNorm = clamp(
      (this.manualRevCurrentRpm - this.manualRevIdleRpm) / Math.max(1000, this.manualRevRedlineRpm - this.manualRevIdleRpm),
      0,
      1
    );
    const fadeGain = this.manualRevHeld ? 1.0 : clamp(this.manualRevCooldown / 0.45, 0, 1);

    this.driveEngineNodes(
      fadeGain > 0.01,
      this.manualRevProfile,
      this.manualRevCurrentRpm,
      this.manualRevRedlineRpm,
      rpmNorm,
      0,
      this.manualRevHeld ? 1.0 : 0.04,
      false,
      false,
      false,
      fadeGain,
      0,
      true
    );
  }

  /** Update real-car/bike engine & braking audio during active gameplay */
  updateVehicleAudio(
    active: boolean,
    profile: EngineSoundProfile,
    rpm: number,
    rpmNorm: number,
    speedKmh: number,
    throttle: number,
    shifting: boolean,
    boosting: boolean,
    hornHeld: boolean,
    redlineRpm: number = 8000,
    brakeAmount: number = 0
  ): void {
    if (!active) {
      this.driveEngineNodes(false, profile, 1000, redlineRpm, 0, 0, 0, false, false, false, 1.0, 0, false);
      return;
    }
    this.manualRevHeld = false;
    this.manualRevCooldown = 0;
    this.driveEngineNodes(true, profile, rpm, redlineRpm, rpmNorm, speedKmh, throttle, shifting, boosting, hornHeld, 1.0, brakeAmount, false);
  }

  private driveEngineNodes(
    active: boolean,
    profile: EngineSoundProfile,
    rpm: number,
    redlineRpm: number,
    rpmNorm: number,
    speedKmh: number,
    throttle: number,
    shifting: boolean,
    boosting: boolean,
    hornHeld: boolean,
    envelopeScale: number = 1.0,
    brakeAmount: number = 0,
    isNeutralRev: boolean = false
  ): void {
    if (!this.ctx || !this.windGain || !this.hornGain) return;
    this.setEngineProfile(profile);
    const now = this.ctx.currentTime;

    if (!active) {
      if (this.workletNode) {
        this.workletNode.parameters.get('gain')?.setTargetAtTime(0, now, 0.04);
      }
      if (this.fallbackGain) {
        this.fallbackGain.gain.setTargetAtTime(0, now, 0.04);
      }
      this.windGain.gain.setTargetAtTime(0, now, 0.05);
      this.turboWhistleGain!.gain.setTargetAtTime(0, now, 0.04);
      this.turboAirGain!.gain.setTargetAtTime(0, now, 0.04);
      this.whineGain!.gain.setTargetAtTime(0, now, 0.04);
      this.hornGain.gain.setTargetAtTime(0, now, 0.03);
      this.brakeScrubGain?.gain.setTargetAtTime(0, now, 0.03);
      this.brakeSquealGain?.gain.setTargetAtTime(0, now, 0.03);
      return;
    }

    const spec = PROFILE_SPECS[profile];
    const effThrottle = shifting ? 0.02 : (throttle + (boosting ? 0.35 : 0));
    const shiftDip = shifting ? 0.38 : 1.0;
    const targetGain = (0.34 + rpmNorm * 0.18) * shiftDip * this.engineVolume * envelopeScale;

    if (this.workletReady && this.workletNode) {
      const pRpm = this.workletNode.parameters.get('rpm')!;
      const pRed = this.workletNode.parameters.get('redline')!;
      const pThr = this.workletNode.parameters.get('throttle')!;
      const pGain = this.workletNode.parameters.get('gain')!;
      const pLim = this.workletNode.parameters.get('limiterMode');

      pRpm.setTargetAtTime(rpm, now, 0.020);
      pRed.setValueAtTime(redlineRpm, now);
      pThr.setTargetAtTime(effThrottle, now, 0.022);
      pGain.setTargetAtTime(targetGain, now, 0.022);
      if (pLim) {
        pLim.setValueAtTime(isNeutralRev ? 1.0 : 0.0, now);
      }
    } else if (this.fallbackOscA && this.fallbackOscB && this.fallbackGain && this.fallbackFilter) {
      // Instant fallback before AudioWorklet finishes initializing
      const pulses = spec.firingAnglesDeg.length * 0.5;
      const hz = Math.max(22, (rpm / 60) * pulses * 0.5);
      this.fallbackOscA.frequency.setTargetAtTime(hz, now, 0.02);
      this.fallbackOscB.frequency.setTargetAtTime(hz * 2, now, 0.02);
      this.fallbackFilter.frequency.setTargetAtTime(280 + rpmNorm * 1800, now, 0.025);
      this.fallbackGain.gain.setTargetAtTime(targetGain * 0.25, now, 0.025);
    }

    // Straight-cut Gearbox Whine (scales with wheel speed km/h!)
    const whineFreq = 360 + speedKmh * 7.6;
    this.oscWhine!.frequency.setTargetAtTime(whineFreq, now, 0.03);
    this.whineGain!.gain.setTargetAtTime(
      spec.gearWhine * clamp(speedKmh / 230, 0, 1) * 0.042 * shiftDip * this.engineVolume * envelopeScale,
      now,
      0.03
    );

    // Realistic Turbocharger Spool (Filtered Air Suction + Subtle High-Frequency Turbine Blade Whistle)
    const hasSpool = spec.hasTurbo || boosting;
    if (hasSpool) {
      const boostLoad = clamp(rpmNorm * throttle + (boosting ? 0.55 : 0), 0, 1.3);
      this.oscTurboWhistle!.frequency.setTargetAtTime(1650 + rpmNorm * 2400, now, 0.04);
      this.turboWhistleGain!.gain.setTargetAtTime(
        boostLoad * 0.014 * shiftDip * this.engineVolume * envelopeScale,
        now,
        0.04
      );
      this.turboAirFilter!.frequency.setTargetAtTime(1800 + rpmNorm * 1900, now, 0.04);
      this.turboAirGain!.gain.setTargetAtTime(
        boostLoad * 0.055 * shiftDip * this.engineVolume * envelopeScale,
        now,
        0.04
      );
    } else {
      this.turboWhistleGain!.gain.setTargetAtTime(0, now, 0.04);
      this.turboAirGain!.gain.setTargetAtTime(0, now, 0.04);
    }

    // Aerodynamic Wind Rush
    const windNorm = clamp((speedKmh - 95) / 230, 0, 1.2);
    this.windFilter!.frequency.setTargetAtTime(340 + windNorm * 1150, now, 0.05);
    this.windGain.gain.setTargetAtTime(windNorm * windNorm * 0.12 * this.sfxVolume, now, 0.05);

    // Realistic Brake Pad Friction + Tire Load Scrub & High-Speed Threshold Squeal!
    const brkSpeedFactor = clamp((speedKmh - 28) / 115, 0, 1.25);
    const brkLoad = clamp(brakeAmount, 0, 1) * brkSpeedFactor;
    if (this.brakeScrubGain && this.brakeScrubFilter && this.brakeSquealGain && this.brakeSquealOscA && this.brakeSquealOscB) {
      const scrubHz = 460 + speedKmh * 2.4;
      this.brakeScrubFilter.frequency.setTargetAtTime(scrubHz, now, 0.03);
      this.brakeScrubGain.gain.setTargetAtTime(brkLoad * 0.20 * this.sfxVolume, now, 0.025);

      const squealLoad = brakeAmount > 0.35 && speedKmh > 65
        ? clamp((brakeAmount - 0.35) * 1.5, 0, 1) * clamp((speedKmh - 65) / 120, 0, 1)
        : 0;
      const flutter = Math.sin(now * 29.0) * 32.0 + Math.cos(now * 47.0) * 18.0;
      this.brakeSquealOscA.frequency.setTargetAtTime(1680 + speedKmh * 1.4 + flutter, now, 0.02);
      this.brakeSquealOscB.frequency.setTargetAtTime(2260 + speedKmh * 1.8 - flutter * 0.7, now, 0.02);
      this.brakeSquealGain.gain.setTargetAtTime(squealLoad * 0.026 * this.sfxVolume, now, 0.03);
    }

    this.hornGain.gain.setTargetAtTime(hornHeld ? 0.14 * this.sfxVolume : 0, now, 0.015);
  }

  /** Play mechanical transmission shift clack + JDM turbo flutter (`stu-tu-tu`) or BOV / exhaust pop! */
  playGearShift(profile: EngineSoundProfile, isUpshift: boolean): void {
    this.unlock();
    if (!this.ctx || !this.masterGain || !this.noiseBuffer) return;
    const now = this.ctx.currentTime;
    const spec = PROFILE_SPECS[profile];

    // 1. Solid mechanical shifter linkage thump
    const clack = this.ctx.createOscillator();
    clack.type = 'triangle';
    clack.frequency.setValueAtTime(isUpshift ? 180 : 145, now);
    clack.frequency.exponentialRampToValueAtTime(46, now + 0.048);
    const cg = this.ctx.createGain();
    cg.gain.setValueAtTime(0.15 * this.sfxVolume, now);
    cg.gain.exponentialRampToValueAtTime(0.001, now + 0.055);
    clack.connect(cg);
    cg.connect(this.masterGain);
    clack.start(now);
    clack.stop(now + 0.06);

    if (isUpshift) {
      // 2A. JDM Compressor Surge Flutter (`stu-tu-tu`) or Clean BOV Release (`psshh`)
      if (spec.hasTurbo) {
        const src = this.ctx.createBufferSource();
        src.buffer = this.noiseBuffer;
        const bp = this.ctx.createBiquadFilter();
        bp.type = 'bandpass';
        const isSuperchargedH2 = profile === 'bike_h2_supercharged';
        bp.frequency.setValueAtTime(isSuperchargedH2 ? 4150 : (spec.turboFlutter ? 2550 : 3300), now);
        bp.frequency.exponentialRampToValueAtTime(isSuperchargedH2 ? 2200 : 1350, now + 0.25);
        bp.Q.value = isSuperchargedH2 ? 6.5 : (spec.turboFlutter ? 4.6 : 1.7);

        const tg = this.ctx.createGain();
        if (spec.turboFlutter) {
          tg.gain.setValueAtTime(0.001, now);
          tg.gain.linearRampToValueAtTime(0.16 * this.sfxVolume, now + 0.02);
          tg.gain.linearRampToValueAtTime(0.025 * this.sfxVolume, now + 0.065);
          tg.gain.linearRampToValueAtTime(0.12 * this.sfxVolume, now + 0.098);
          tg.gain.linearRampToValueAtTime(0.02 * this.sfxVolume, now + 0.142);
          tg.gain.linearRampToValueAtTime(0.075 * this.sfxVolume, now + 0.175);
          tg.gain.exponentialRampToValueAtTime(0.001, now + 0.25);
        } else {
          tg.gain.setValueAtTime(0.14 * this.sfxVolume, now);
          tg.gain.exponentialRampToValueAtTime(0.001, now + 0.19);
        }

        src.connect(bp);
        bp.connect(tg);
        tg.connect(this.masterGain);
        src.start(now);
        src.stop(now + 0.27);
      }

      // 2B. Exhaust Flame Backfire Thump (Rotary, GT-R, Supra, V10, V12)
      if (spec.rotaryPortOverlap > 0 || profile === 'v10_na' || profile === 'v12_hybrid' || profile === 'i6_rb26' || profile === 'i6_2jz') {
        const pop = this.ctx.createOscillator();
        pop.type = 'triangle';
        pop.frequency.setValueAtTime(135, now + 0.03);
        pop.frequency.exponentialRampToValueAtTime(32, now + 0.125);
        const pg = this.ctx.createGain();
        pg.gain.setValueAtTime(0.20 * this.sfxVolume, now + 0.03);
        pg.gain.exponentialRampToValueAtTime(0.001, now + 0.135);
        pop.connect(pg);
        pg.connect(this.masterGain);
        pop.start(now + 0.03);
        pop.stop(now + 0.14);
      }
    }
  }

  playHornBurst(durationSec: number = 0.24): void {
    this.unlock();
    if (!this.ctx || !this.masterGain) return;
    const now = this.ctx.currentTime;
    const g = this.ctx.createGain();
    const f = this.ctx.createBiquadFilter();
    f.type = 'lowpass';
    f.frequency.value = 1650;
    g.gain.setValueAtTime(0.001, now);
    g.gain.linearRampToValueAtTime(0.14 * this.sfxVolume, now + 0.015);
    g.gain.setValueAtTime(0.14 * this.sfxVolume, now + durationSec - 0.03);
    g.gain.exponentialRampToValueAtTime(0.0001, now + durationSec);

    const o1 = this.ctx.createOscillator();
    const o2 = this.ctx.createOscillator();
    o1.type = 'sawtooth';
    o2.type = 'sawtooth';
    o1.frequency.value = 415;
    o2.frequency.value = 515;

    o1.connect(f);
    o2.connect(f);
    f.connect(g);
    g.connect(this.masterGain);
    o1.start(now);
    o2.start(now);
    o1.stop(now + durationSec + 0.02);
    o2.stop(now + durationSec + 0.02);
  }

  playNearMissWhoosh(pan: number, closingSpeedKmh: number): void {
    this.unlock();
    if (!this.ctx || !this.masterGain || !this.noiseBuffer) return;
    const now = this.ctx.currentTime;
    const intensity = clamp(closingSpeedKmh / 200, 0.35, 1.35);

    const src = this.ctx.createBufferSource();
    src.buffer = this.noiseBuffer;

    const filter = this.ctx.createBiquadFilter();
    filter.type = 'bandpass';
    filter.Q.value = 2.2;
    filter.frequency.setValueAtTime(1650 * intensity, now);
    filter.frequency.exponentialRampToValueAtTime(240, now + 0.28);

    const panner = this.ctx.createStereoPanner();
    panner.pan.value = clamp(pan, -1, 1);

    const gain = this.ctx.createGain();
    gain.gain.setValueAtTime(0.001, now);
    gain.gain.linearRampToValueAtTime(0.28 * intensity * this.sfxVolume, now + 0.045);
    gain.gain.exponentialRampToValueAtTime(0.0001, now + 0.30);

    src.connect(filter);
    filter.connect(panner);
    panner.connect(gain);
    gain.connect(this.masterGain);

    src.start(now);
    src.stop(now + 0.32);
  }

  playCrashImpact(): void {
    this.unlock();
    if (!this.ctx || !this.masterGain || !this.noiseBuffer) return;
    const now = this.ctx.currentTime;

    const osc = this.ctx.createOscillator();
    osc.type = 'triangle';
    osc.frequency.setValueAtTime(125, now);
    osc.frequency.exponentialRampToValueAtTime(24, now + 0.42);

    const subGain = this.ctx.createGain();
    subGain.gain.setValueAtTime(0.52 * this.sfxVolume, now);
    subGain.gain.exponentialRampToValueAtTime(0.001, now + 0.48);

    osc.connect(subGain);
    subGain.connect(this.masterGain);
    osc.start(now);
    osc.stop(now + 0.50);

    const src = this.ctx.createBufferSource();
    src.buffer = this.noiseBuffer;

    const hp = this.ctx.createBiquadFilter();
    hp.type = 'bandpass';
    hp.frequency.setValueAtTime(2100, now);
    hp.frequency.exponentialRampToValueAtTime(520, now + 0.55);
    hp.Q.value = 0.85;

    const nGain = this.ctx.createGain();
    nGain.gain.setValueAtTime(0.45 * this.sfxVolume, now);
    nGain.gain.exponentialRampToValueAtTime(0.001, now + 0.60);

    src.connect(hp);
    hp.connect(nGain);
    nGain.connect(this.masterGain);
    src.start(now);
    src.stop(now + 0.62);
  }

  playHeadlightClick(on: boolean): void {
    this.unlock();
    if (!this.ctx || !this.masterGain) return;
    const now = this.ctx.currentTime;
    const osc = this.ctx.createOscillator();
    osc.type = 'square';
    osc.frequency.setValueAtTime(on ? 1850 : 1380, now);
    osc.frequency.exponentialRampToValueAtTime(420, now + 0.025);

    const g = this.ctx.createGain();
    g.gain.setValueAtTime(0.11 * this.sfxVolume, now);
    g.gain.exponentialRampToValueAtTime(0.001, now + 0.03);

    osc.connect(g);
    g.connect(this.masterGain);
    osc.start(now);
    osc.stop(now + 0.035);
  }

  playWasherSprayAndWipers(): void {
    this.unlock();
    if (!this.ctx || !this.masterGain || !this.noiseBuffer) return;
    const now = this.ctx.currentTime;

    const src = this.ctx.createBufferSource();
    src.buffer = this.noiseBuffer;
    const bp = this.ctx.createBiquadFilter();
    bp.type = 'bandpass';
    bp.frequency.value = 3900;
    bp.Q.value = 1.8;

    const g = this.ctx.createGain();
    g.gain.setValueAtTime(0.001, now);
    g.gain.linearRampToValueAtTime(0.14 * this.sfxVolume, now + 0.04);
    g.gain.exponentialRampToValueAtTime(0.001, now + 0.45);

    src.connect(bp);
    bp.connect(g);
    g.connect(this.masterGain);
    src.start(now);
    src.stop(now + 0.48);

    for (const offset of [0.12, 0.58]) {
      const wOsc = this.ctx.createOscillator();
      wOsc.type = 'sine';
      wOsc.frequency.setValueAtTime(260, now + offset);
      wOsc.frequency.linearRampToValueAtTime(420, now + offset + 0.18);
      const wg = this.ctx.createGain();
      wg.gain.setValueAtTime(0.001, now + offset);
      wg.gain.linearRampToValueAtTime(0.045 * this.sfxVolume, now + offset + 0.06);
      wg.gain.exponentialRampToValueAtTime(0.0005, now + offset + 0.22);
      wOsc.connect(wg);
      wg.connect(this.masterGain);
      wOsc.start(now + offset);
      wOsc.stop(now + offset + 0.24);
    }
  }

  playCountdownBeep(isGo: boolean): void {
    this.unlock();
    if (!this.ctx || !this.masterGain) return;
    const now = this.ctx.currentTime;
    const osc = this.ctx.createOscillator();
    osc.type = 'triangle';
    osc.frequency.value = isGo ? 880 : 440;

    const g = this.ctx.createGain();
    g.gain.setValueAtTime(0.18 * this.sfxVolume, now);
    g.gain.exponentialRampToValueAtTime(0.001, now + (isGo ? 0.32 : 0.16));

    osc.connect(g);
    g.connect(this.masterGain);
    osc.start(now);
    osc.stop(now + (isGo ? 0.34 : 0.18));
  }

  playPurchaseChime(): void {
    this.unlock();
    if (!this.ctx || !this.masterGain) return;
    const now = this.ctx.currentTime;
    [587.33, 880.0, 1174.66].forEach((freq, idx) => {
      const t = now + idx * 0.055;
      const o = this.ctx!.createOscillator();
      o.type = 'triangle';
      o.frequency.value = freq;
      const g = this.ctx!.createGain();
      g.gain.setValueAtTime(0.16 * this.sfxVolume, t);
      g.gain.exponentialRampToValueAtTime(0.001, t + 0.24);
      o.connect(g);
      g.connect(this.masterGain!);
      o.start(t);
      o.stop(t + 0.26);
    });
  }

  playFinishChime(isGoldOrPB: boolean): void {
    this.unlock();
    if (!this.ctx || !this.masterGain) return;
    const now = this.ctx.currentTime;
    const notes = isGoldOrPB ? [523.25, 659.25, 783.99, 1046.5] : [440, 554.37, 659.25];
    notes.forEach((freq, idx) => {
      const t = now + idx * 0.075;
      const osc = this.ctx!.createOscillator();
      osc.type = 'triangle';
      osc.frequency.value = freq;
      const g = this.ctx!.createGain();
      g.gain.setValueAtTime(0.18 * this.sfxVolume, t);
      g.gain.exponentialRampToValueAtTime(0.001, t + 0.36);
      osc.connect(g);
      g.connect(this.masterGain!);
      osc.start(t);
      osc.stop(t + 0.38);
    });
  }

  /** Subtle radio-telemetry voice blip during animated Career story typewriter dialogue */
  playStoryBlip(basePitchHz: number = 520): void {
    // Suppress mechanical typewriter blips while full spoken character voiceover is active!
    if (this.voiceSpeaking && this.voiceEnabled) return;
    if (this.muted || !this.ctx || !this.masterGain || this.ctx.state !== 'running') return;
    const now = this.ctx.currentTime;
    const osc = this.ctx.createOscillator();
    osc.type = 'triangle';
    const jitter = (Math.random() - 0.5) * 48;
    osc.frequency.setValueAtTime(basePitchHz + jitter, now);
    osc.frequency.exponentialRampToValueAtTime(Math.max(180, (basePitchHz + jitter) * 0.82), now + 0.028);

    const g = this.ctx.createGain();
    g.gain.setValueAtTime(0.032 * this.sfxVolume, now);
    g.gain.exponentialRampToValueAtTime(0.0005, now + 0.032);
    osc.connect(g);
    g.connect(this.masterGain);
    osc.start(now);
    osc.stop(now + 0.035);
  }

  /** Authentic two-way street-racer radio push-to-talk mic click + squelch */
  private playRadioPttClick(opening: boolean): void {
    if (this.muted || !this.ctx || !this.masterGain || !this.noiseBuffer || this.ctx.state !== 'running') return;
    const now = this.ctx.currentTime;
    const vol = clamp(this.voiceVolume * 0.85, 0, 1);
    if (vol <= 0.01) return;

    const src = this.ctx.createBufferSource();
    src.buffer = this.noiseBuffer;
    const bp = this.ctx.createBiquadFilter();
    bp.type = 'bandpass';
    bp.frequency.value = opening ? 1480 : 1120;
    bp.Q.value = 3.2;

    const ng = this.ctx.createGain();
    ng.gain.setValueAtTime(0.055 * vol, now);
    ng.gain.exponentialRampToValueAtTime(0.0005, now + 0.042);
    src.connect(bp);
    bp.connect(ng);
    ng.connect(this.masterGain);
    src.start(now);
    src.stop(now + 0.046);

    const pip = this.ctx.createOscillator();
    pip.type = 'sine';
    pip.frequency.setValueAtTime(opening ? 1320 : 980, now);
    const pg = this.ctx.createGain();
    pg.gain.setValueAtTime(0.032 * vol, now);
    pg.gain.exponentialRampToValueAtTime(0.0005, now + 0.028);
    pip.connect(pg);
    pg.connect(this.masterGain);
    pip.start(now);
    pip.stop(now + 0.032);
  }

  private getCharacterVoiceSpec(characterId: string): {
    gender: 'male' | 'female';
    ttsPitch: number;
    ttsRate: number;
    formantF0: number;
    voiceOffset: number;
  } {
    const id = characterId.toLowerCase();
    if (id.includes('reina')) return { gender: 'female', ttsPitch: 1.15, ttsRate: 1.05, formantF0: 214, voiceOffset: 0 };
    if (id.includes('sora')) return { gender: 'female', ttsPitch: 1.22, ttsRate: 1.08, formantF0: 228, voiceOffset: 1 };
    if (id.includes('nova')) return { gender: 'female', ttsPitch: 1.25, ttsRate: 1.09, formantF0: 236, voiceOffset: 2 };
    if (id.includes('elena')) return { gender: 'female', ttsPitch: 1.07, ttsRate: 1.01, formantF0: 198, voiceOffset: 0 };
    if (id.includes('viktor')) return { gender: 'male', ttsPitch: 0.72, ttsRate: 0.92, formantF0: 104, voiceOffset: 1 };
    if (id.includes('kuro')) return { gender: 'male', ttsPitch: 0.78, ttsRate: 0.94, formantF0: 114, voiceOffset: 2 };
    if (id.includes('kenji')) return { gender: 'male', ttsPitch: 0.85, ttsRate: 0.96, formantF0: 125, voiceOffset: 0 };
    if (id.includes('ryosuke')) return { gender: 'male', ttsPitch: 0.93, ttsRate: 0.99, formantF0: 138, voiceOffset: 1 };
    if (id.includes('cipher')) return { gender: 'male', ttsPitch: 1.12, ttsRate: 1.06, formantF0: 168, voiceOffset: 2 };
    return { gender: 'male', ttsPitch: 1.01, ttsRate: 1.04, formantF0: 148, voiceOffset: 0 };
  }

  private sanitizeSpeechText(raw: string): string {
    return raw
      .replace(/\[[^\]]*\]/g, ' ')
      .replace(/^["“]+|["”]+$/g, '')
      .replace(/\bkm\/h\b/gi, 'kilometers per hour')
      .replace(/\bMt\./g, 'Mount')
      .replace(/\bAE86\b/g, 'A E 86')
      .replace(/\bRX-7\b/g, 'R X 7')
      .replace(/\bFD3S\b/g, 'F D 3 S')
      .replace(/\bGT-R\b/g, 'G T R')
      .replace(/\bR34\b/g, 'R 34')
      .replace(/\bS15\b/g, 'S 15')
      .replace(/\bH2R\b/g, 'H 2 R')
      .replace(/\bV4R\b/g, 'V 4 R')
      .replace(/\b13B\b/g, '13 B')
      .replace(/\b2JZ\b/g, '2 J Z')
      .replace(/\bC1\b/g, 'C 1')
      .replace(/\s+/g, ' ')
      .trim();
  }

  private pickSpeechVoice(gender: 'male' | 'female', offset: number): SpeechSynthesisVoice | null {
    if (typeof window === 'undefined' || !('speechSynthesis' in window)) return null;
    if (this.cachedSpeechVoices.length === 0) {
      try {
        this.cachedSpeechVoices = window.speechSynthesis.getVoices() || [];
      } catch {
        this.cachedSpeechVoices = [];
      }
    }
    if (this.cachedSpeechVoices.length === 0) return null;

    const enVoices = this.cachedSpeechVoices.filter((v) => /^en(-|_|$)/i.test(v.lang));
    const pool = enVoices.length > 0 ? enVoices : this.cachedSpeechVoices;

    const femaleRx = /\b(zira|aria|jenny|samantha|victoria|karen|moira|tessa|fiona|sara|sonia|libby|natasha|female|woman)\b/i;
    const maleRx = /\b(mark|david|guy|christopher|eric|ryan|daniel|alex|fred|george|james|liam|male|man)\b/i;

    const matched = pool.filter((v) => (gender === 'female' ? femaleRx.test(v.name) : maleRx.test(v.name)));
    // Prefer Online/Natural voices when available
    matched.sort((a, b) => {
      const aNat = /natural|online|neural|google/i.test(a.name) ? 1 : 0;
      const bNat = /natural|online|neural|google/i.test(b.name) ? 1 : 0;
      return bNat - aNat;
    });

    if (matched.length > 0) {
      return matched[offset % matched.length];
    }
    return pool[offset % pool.length] ?? pool[0];
  }

  /**
   * Speak a Career Story / Cutscene / Mission Briefing line out loud!
   * Uses real OS/Browser SpeechSynthesis voices tailored per character, with an automatic
   * Web Audio vowel-formant vocal synthesizer fallback when no TTS voices are installed.
   */
  speakStoryLine(rawText: string, characterId: string = 'kenji', onEnd?: () => void): void {
    this.stopStoryVoice();
    if (this.muted || !this.voiceEnabled || this.masterVolume <= 0.01 || this.voiceVolume <= 0.01) {
      onEnd?.();
      return;
    }

    const clean = this.sanitizeSpeechText(rawText);
    if (!clean) {
      onEnd?.();
      return;
    }

    this.unlock();
    const seq = ++this.voiceSeqId;
    this.activeVoiceCharId = characterId;
    this.onVoiceEndCb = onEnd;
    this.voiceSpokenCount++;
    this.playRadioPttClick(true);

    const spec = this.getCharacterVoiceSpec(characterId);
    const chosenVoice = this.pickSpeechVoice(spec.gender, spec.voiceOffset);

    if (typeof window !== 'undefined' && 'speechSynthesis' in window && chosenVoice) {
      try {
        const utter = new SpeechSynthesisUtterance(clean);
        utter.voice = chosenVoice;
        utter.lang = chosenVoice.lang || 'en-US';
        utter.pitch = clamp(spec.ttsPitch, 0.5, 1.6);
        utter.rate = clamp(spec.ttsRate, 0.75, 1.35);
        utter.volume = clamp(this.masterVolume * this.voiceVolume, 0.05, 1.0);

        this.voiceSpeaking = true;
        this.activeVoiceEngine = 'speech_synthesis';

        const finish = (): void => {
          if (seq !== this.voiceSeqId) return;
          if (this.voiceEndTimer) {
            clearTimeout(this.voiceEndTimer);
            this.voiceEndTimer = 0;
          }
          this.voiceSpeaking = false;
          this.activeVoiceEngine = 'idle';
          this.playRadioPttClick(false);
          const cb = this.onVoiceEndCb;
          this.onVoiceEndCb = undefined;
          cb?.();
        };

        utter.onend = finish;
        utter.onerror = finish;

        // Safety watchdog in case browser TTS stalls on a long string
        const maxEstMs = Math.max(2800, clean.length * 85);
        this.voiceEndTimer = window.setTimeout(finish, maxEstMs);

        window.speechSynthesis.speak(utter);
        return;
      } catch {
        // Fall through to procedural formant vocal synthesizer
      }
    }

    // Procedural Web Audio Glottal + F1/F2 Vowel-Formant Voice Fallback (zero external dependencies!)
    this.speakFormantFallback(clean, spec.formantF0, seq);
  }

  private speakFormantFallback(cleanText: string, baseF0: number, seq: number): void {
    if (!this.ctx || !this.masterGain) {
      this.voiceSpeaking = true;
      this.activeVoiceEngine = 'formant_synth';
      const estMs = Math.min(4500, Math.max(900, cleanText.length * 42));
      this.voiceEndTimer = window.setTimeout(() => {
        if (seq !== this.voiceSeqId) return;
        this.voiceSpeaking = false;
        this.activeVoiceEngine = 'idle';
        const cb = this.onVoiceEndCb;
        this.onVoiceEndCb = undefined;
        cb?.();
      }, estMs);
      return;
    }

    const ctx = this.ctx;
    const now = ctx.currentTime + 0.03;
    const words = cleanText.split(/\s+/).slice(0, 48);
    const outGain = ctx.createGain();
    const level = clamp(this.voiceVolume * 0.22, 0.02, 0.26);
    outGain.gain.value = level;
    outGain.connect(this.masterGain);

    const glottal = ctx.createOscillator();
    glottal.type = 'sawtooth';
    glottal.frequency.setValueAtTime(baseF0, now);

    const sub = ctx.createOscillator();
    sub.type = 'triangle';
    sub.frequency.setValueAtTime(baseF0 * 0.5, now);
    const subGain = ctx.createGain();
    subGain.gain.value = 0.35;
    sub.connect(subGain);

    const f1 = ctx.createBiquadFilter();
    f1.type = 'bandpass';
    f1.Q.value = 5.2;
    f1.frequency.setValueAtTime(520, now);

    const f2 = ctx.createBiquadFilter();
    f2.type = 'bandpass';
    f2.Q.value = 6.5;
    f2.frequency.setValueAtTime(1480, now);

    const envGain = ctx.createGain();
    envGain.gain.setValueAtTime(0.0001, now);

    glottal.connect(f1);
    glottal.connect(f2);
    subGain.connect(f1);
    f1.connect(envGain);
    f2.connect(envGain);
    envGain.connect(outGain);

    const vowelFormants: Record<string, [number, number]> = {
      a: [730, 1090],
      e: [530, 1840],
      i: [290, 2240],
      o: [570, 860],
      u: [320, 890],
    };

    let cursor = now;
    for (let wi = 0; wi < words.length; wi++) {
      const w = words[wi];
      const sylCount = Math.max(1, Math.min(3, Math.ceil(w.length / 3.4)));
      const hasQuestion = w.includes('?');
      const hasStop = /[.,!?;:—-]/.test(w);

      for (let si = 0; si < sylCount; si++) {
        const slice = w.slice(si * 2, si * 2 + 3).toLowerCase();
        const vMatch = slice.match(/[aeiou]/);
        const [vf1, vf2] = vowelFormants[vMatch ? vMatch[0] : 'e'] ?? [530, 1500];
        const dur = 0.072 + ((wi + si) % 3) * 0.016;
        const pitchContour = hasQuestion ? 1.14 : (si === 0 ? 1.05 : 0.96);
        const f0 = baseF0 * pitchContour * (0.97 + ((wi * 7 + si * 3) % 5) * 0.015);

        glottal.frequency.setTargetAtTime(f0, cursor, 0.018);
        sub.frequency.setTargetAtTime(f0 * 0.5, cursor, 0.018);
        f1.frequency.setTargetAtTime(vf1 * (baseF0 > 185 ? 1.14 : 1.0), cursor, 0.016);
        f2.frequency.setTargetAtTime(vf2 * (baseF0 > 185 ? 1.12 : 1.0), cursor, 0.016);

        envGain.gain.setTargetAtTime(0.95, cursor, 0.012);
        envGain.gain.setTargetAtTime(0.08, cursor + dur * 0.76, 0.016);
        cursor += dur + 0.014;
      }
      cursor += hasStop ? 0.12 : 0.032;
    }

    envGain.gain.setTargetAtTime(0.0001, cursor, 0.02);
    const stopTime = cursor + 0.08;
    glottal.start(now);
    sub.start(now);
    glottal.stop(stopTime);
    sub.stop(stopTime);

    const handle = {
      stop: () => {
        try {
          outGain.gain.cancelScheduledValues(ctx.currentTime);
          outGain.gain.setValueAtTime(0, ctx.currentTime);
          glottal.stop();
          sub.stop();
        } catch {
          // Ignore already stopped oscillators
        }
      },
    };
    this.activeFormantNodes.push(handle);
    this.voiceSpeaking = true;
    this.activeVoiceEngine = 'formant_synth';

    const totalMs = Math.max(250, Math.round((stopTime - ctx.currentTime) * 1000));
    this.voiceEndTimer = window.setTimeout(() => {
      if (seq !== this.voiceSeqId) return;
      this.activeFormantNodes.length = 0;
      this.voiceSpeaking = false;
      this.activeVoiceEngine = 'idle';
      this.playRadioPttClick(false);
      const cb = this.onVoiceEndCb;
      this.onVoiceEndCb = undefined;
      cb?.();
    }, totalMs);
  }

  /** Immediately stop any active Career story or cutscene voiceover */
  stopStoryVoice(): void {
    this.voiceSeqId++;
    if (this.voiceEndTimer) {
      clearTimeout(this.voiceEndTimer);
      this.voiceEndTimer = 0;
    }
    for (const n of this.activeFormantNodes) {
      n.stop();
    }
    this.activeFormantNodes.length = 0;
    if (typeof window !== 'undefined' && 'speechSynthesis' in window) {
      try {
        window.speechSynthesis.cancel();
      } catch {
        // Ignore
      }
    }
    this.voiceSpeaking = false;
    this.activeVoiceEngine = 'idle';
    this.onVoiceEndCb = undefined;
  }

  getStoryVoiceTelemetry(): {
    speaking: boolean;
    characterId: string;
    engine: 'speech_synthesis' | 'formant_synth' | 'idle';
    spokenCount: number;
  } {
    return {
      speaking: this.voiceSpeaking,
      characterId: this.activeVoiceCharId,
      engine: this.activeVoiceEngine,
      spokenCount: this.voiceSpokenCount,
    };
  }

  /** Cinematic atmospheric whoosh + radio chime when opening a Career story cutscene beat */
  playCutsceneTransition(): void {
    this.unlock();
    if (!this.ctx || !this.masterGain || !this.noiseBuffer) return;
    const now = this.ctx.currentTime;

    const src = this.ctx.createBufferSource();
    src.buffer = this.noiseBuffer;
    const bp = this.ctx.createBiquadFilter();
    bp.type = 'bandpass';
    bp.Q.value = 2.4;
    bp.frequency.setValueAtTime(320, now);
    bp.frequency.exponentialRampToValueAtTime(1650, now + 0.18);
    bp.frequency.exponentialRampToValueAtTime(420, now + 0.38);

    const ng = this.ctx.createGain();
    ng.gain.setValueAtTime(0.001, now);
    ng.gain.linearRampToValueAtTime(0.11 * this.sfxVolume, now + 0.12);
    ng.gain.exponentialRampToValueAtTime(0.0005, now + 0.40);
    src.connect(bp);
    bp.connect(ng);
    ng.connect(this.masterGain);
    src.start(now);
    src.stop(now + 0.42);

    const chime = this.ctx.createOscillator();
    chime.type = 'sine';
    chime.frequency.setValueAtTime(660, now + 0.04);
    chime.frequency.exponentialRampToValueAtTime(990, now + 0.22);
    const cg = this.ctx.createGain();
    cg.gain.setValueAtTime(0.06 * this.sfxVolume, now + 0.04);
    cg.gain.exponentialRampToValueAtTime(0.0005, now + 0.26);
    chime.connect(cg);
    cg.connect(this.masterGain);
    chime.start(now + 0.04);
    chime.stop(now + 0.28);
  }
}
