/**
 * Deterministic 3D Spline Road Generator with Seamless Endless Streaming Support!
 * - Standard Mode: Prebuilds entire finite sprint track + Finish Line Gantry.
 * - Endless Mode (`endless = true`): Seamlessly streams infinite `C^1`-continuous
 *   1,600m highway segments & road-safe landmark props forever with zero seams or leaks!
 */

import {
  type ColorRGB,
  type Mat4,
  clamp,
  lerp,
  mat4Compose,
  mat4Create,
  mat4FromBasis,
} from '../engine/Math3D.js';
import {
  MAT_BRIGHT_GLOW,
  MAT_GLASS,
  MAT_GLOW,
  MAT_SOLID,
  MeshBuilder,
  PROP_CLEARANCE_RADIUS,
  type PropMeshKind,
  createPropGeometry,
} from '../engine/MeshBuilder.js';
import { type GPUMesh, type Renderer3D } from '../engine/Renderer3D.js';
import { SeededRandom } from '../engine/SeededRandom.js';
import { type BiomeTheme, getBiomeTheme } from './BiomeThemes.js';
import { type TrackDefinition } from './TrackCatalog.js';

export interface RoadFrame {
  px: number; py: number; pz: number;
  fx: number; fy: number; fz: number;
  rx: number; ry: number; rz: number;
  ux: number; uy: number; uz: number;
  yaw: number;
  pitch: number;
  bank: number;
}

interface PlacedProp {
  s: number;
  x: number;
  y: number;
  z: number;
  yaw: number;
  sx: number;
  sy: number;
  sz: number;
  kind: PropMeshKind;
  tint: ColorRGB;
}

const SAMPLE_STEP = 2.0;
const MESH_STEP = 4.0;
const BACK_PAD = 90.0;
const FRONT_PAD = 420.0;
const ENDLESS_WINDOW_AHEAD = 2200.0;
const ENDLESS_SLIDE_TRIGGER = 850.0;
const IDENTITY_MAT = mat4Create();
const WHITE: ColorRGB = [1, 1, 1];

export class TrackGenerator {
  readonly propMeshes = new Map<PropMeshKind, GPUMesh>();

  currentTrack: TrackDefinition | null = null;
  currentBiome: BiomeTheme | null = null;
  isEndless = false;

  private roadMesh: GPUMesh | null = null;
  private structureMesh: GPUMesh | null = null;
  private liquidMesh: GPUMesh | null = null;
  private liquidSurfaceMode = 2; // 2=ocean, 4=lava, 5=cloud_sea, 6=synth_laser_grid

  private splineData = new Float32Array(0);
  private sampleCount = 0;
  private minS = -BACK_PAD;
  private maxS = 3500;

  // Persistent harmonic wave parameters for C^1-continuous endless spline extension
  private cFreq1 = 0.0095;
  private cFreq2 = 0.0225;
  private cFreq3 = 0.0390;
  private cPhase1 = 0;
  private cPhase2 = 0;
  private cPhase3 = 0;
  private cYawScale = 0.85;
  private hFreq1 = 0.0085;
  private hFreq2 = 0.0195;
  private hPhase1 = 0;
  private hPhase2 = 0;
  private hAmp = 0.065;

  private endlessPropGeneratedS = 0;
  private endlessPropRng: SeededRandom = new SeededRandom(1);

  private props: PlacedProp[] = [];
  private scratchMat: Mat4 = mat4Create();
  private archRenderFrame: RoadFrame = {
    px: 0, py: 0, pz: 0, fx: 0, fy: 0, fz: -1,
    rx: 1, ry: 0, rz: 0, ux: 0, uy: 1, uz: 0,
    yaw: 0, pitch: 0, bank: 0,
  };

  roadHalfWidth = 7.8;
  barrierHalfWidth = 8.4;

  private readonly renderer: Renderer3D;

  constructor(renderer: Renderer3D) {
    this.renderer = renderer;
    const allPropKinds: PropMeshKind[] = [
      'sakura_tree', 'pine_tree', 'street_lamp', 'skyscraper',
      'mountain_peak', 'volcano_cone', 'basalt_spire', 'kelp_coral',
      'ice_spire', 'solar_tower', 'orbital_rocket', 'floating_obelisk',
      'neon_palm', 'chrome_pyramid', 'giant_sequoia', 'lunar_biodome',
      'wangan_gantry', 'torii_arch', 'holo_ring_arch', 'canyon_rock_arch',
      'suspension_arch', 'marble_temple_arch', 'lunar_truss_arch', 'finish_arch',
    ];
    for (const k of allPropKinds) {
      this.propMeshes.set(k, this.renderer.uploadMesh(createPropGeometry(k)));
    }
  }

  loadTrack(track: TrackDefinition, endless: boolean = false): void {
    if (
      !endless &&
      !this.isEndless &&
      this.currentTrack &&
      this.currentTrack.id === track.id &&
      this.roadMesh
    ) {
      return;
    }

    this.currentTrack = track;
    this.currentBiome = getBiomeTheme(track.biomeId);
    this.isEndless = endless;

    const laneTotalW = track.laneCount * track.laneWidth;
    const shoulderEach = 0.95;
    this.roadHalfWidth = laneTotalW * 0.5 + shoulderEach;
    this.barrierHalfWidth = this.roadHalfWidth - 0.12;

    this.initWaveParams(track);
    this.minS = -BACK_PAD;
    this.maxS = endless ? ENDLESS_WINDOW_AHEAD : (track.lengthMeters + FRONT_PAD);

    this.buildFreshSplineTable();
    this.buildTrackMeshes(track, this.currentBiome);

    this.props = [];
    this.endlessPropRng = new SeededRandom(track.seed ^ 0x2468ace1);
    this.endlessPropGeneratedS = -40;
    this.appendPropsInRange(track, this.currentBiome, -40, this.maxS - 40);
  }

  /**
   * In Endless Free Run, smoothly slide the 3D road spline, GPU meshes, and roadside
   * props forward whenever `focusS` approaches the generated horizon!
   */
  ensureEndlessHorizon(focusS: number): void {
    if (!this.isEndless || !this.currentTrack || !this.currentBiome) return;
    if (focusS < this.maxS - ENDLESS_SLIDE_TRIGGER) return;

    const newMinS = Math.floor((focusS - 200) / MESH_STEP) * MESH_STEP;
    const newMaxS = Math.ceil((focusS + ENDLESS_WINDOW_AHEAD) / MESH_STEP) * MESH_STEP;
    if (newMaxS <= this.maxS) return;

    // Copy overlapping spline samples from [newMinS .. this.maxS] verbatim so visible road never shifts by 0.0001m!
    const keepStartIdx = Math.max(0, Math.round((newMinS - this.minS) / SAMPLE_STEP));
    const keptSamples = Math.max(1, this.sampleCount - keepStartIdx);
    const actualNewMinS = this.minS + keepStartIdx * SAMPLE_STEP;
    const newSampleCount = Math.ceil((newMaxS - actualNewMinS) / SAMPLE_STEP) + 1;

    const nextSpline = new Float32Array(newSampleCount * 15);
    nextSpline.set(this.splineData.subarray(keepStartIdx * 15, (keepStartIdx + keptSamples) * 15), 0);

    // Continue integrating from the exact pose of the last kept sample!
    const lastOff = (keptSamples - 1) * 15;
    let x = nextSpline[lastOff + 0];
    let y = nextSpline[lastOff + 1];
    let z = nextSpline[lastOff + 2];
    let yaw = nextSpline[lastOff + 12];

    // Advance one step from last kept sample to start filling index `keptSamples`
    x += nextSpline[lastOff + 3] * SAMPLE_STEP;
    y += nextSpline[lastOff + 4] * SAMPLE_STEP;
    z += nextSpline[lastOff + 5] * SAMPLE_STEP;

    this.integrateSplineSamples(nextSpline, keptSamples, newSampleCount, actualNewMinS, x, y, z, yaw);

    this.splineData = nextSpline;
    this.sampleCount = newSampleCount;
    this.minS = actualNewMinS;
    this.maxS = actualNewMinS + (newSampleCount - 1) * SAMPLE_STEP;

    // Rebuild window GPU meshes (~1.2ms) & prune old props while appending new props ahead
    this.buildTrackMeshes(this.currentTrack, this.currentBiome);
    this.props = this.props.filter((p) => p.s >= actualNewMinS - 40);
    this.appendPropsInRange(this.currentTrack, this.currentBiome, this.endlessPropGeneratedS, this.maxS - 40);
  }

  private initWaveParams(track: TrackDefinition): void {
    const rng = new SeededRandom(track.seed ^ 0x13579bdf);
    // Multi-scale turns & twists: sweeping bends (~580m), brisk S-chicanes (~260m), & tight apexes (~155m)!
    this.cFreq1 = rng.range(0.0085, 0.0125);
    this.cFreq2 = rng.range(0.0205, 0.0275);
    this.cFreq3 = rng.range(0.0350, 0.0445);
    this.cPhase1 = rng.range(0, Math.PI * 2);
    this.cPhase2 = rng.range(0, Math.PI * 2);
    this.cPhase3 = rng.range(0, Math.PI * 2);
    // Pure straightaways (40% of maps) have cYawScale = 0 -> zero lateral twists or turns!
    this.cYawScale = (track.isStraight || track.curveIntensity <= 0.001)
      ? 0.0
      : (0.52 + track.curveIntensity * 0.68);

    this.hFreq1 = rng.range(0.0068, 0.0108);
    this.hFreq2 = rng.range(0.0165, 0.0245);
    this.hPhase1 = rng.range(0, Math.PI * 2);
    this.hPhase2 = rng.range(0, Math.PI * 2);
    this.hAmp = 0.025 + track.hillIntensity * 0.095;
  }

  private evalBoundedYaw(s: number): number {
    if (this.cYawScale <= 0.0001) return 0.0;
    const startEase = clamp((s - 32) / 110, 0, 1);
    const smoothEase = startEase * startEase * (3 - 2 * startEase);
    const raw = smoothEase * this.cYawScale * (
      0.58 * Math.sin(s * this.cFreq1 + this.cPhase1) +
      0.34 * Math.sin(s * this.cFreq2 + this.cPhase2) +
      0.19 * Math.sin(s * this.cFreq3 + this.cPhase3)
    );
    // Smoothly bounded inside [-1.14, +1.14] rad (±65° -> 130° S-twists, guaranteed non-self-intersecting!)
    return 1.14 * Math.tanh(raw / 1.14);
  }

  private buildFreshSplineTable(): void {
    const totalLen = this.maxS - this.minS;
    this.sampleCount = Math.ceil(totalLen / SAMPLE_STEP) + 1;
    this.splineData = new Float32Array(this.sampleCount * 15);
    this.integrateSplineSamples(this.splineData, 0, this.sampleCount, this.minS, 0, 0, -this.minS, 0);
  }

  private integrateSplineSamples(
    target: Float32Array,
    startIdx: number,
    endCount: number,
    baseMinS: number,
    initX: number,
    initY: number,
    initZ: number,
    initYaw: number
  ): void {
    let x = initX;
    let y = initY;
    let z = initZ;
    void initYaw;

    for (let i = startIdx; i < endCount; i++) {
      const s = baseMinS + i * SAMPLE_STEP;
      const startEase = clamp((s - 32) / 110, 0, 1);

      const yaw = this.evalBoundedYaw(s);
      const kappa = (this.evalBoundedYaw(s + 1.0) - this.evalBoundedYaw(s - 1.0)) * 0.5;

      const slope = startEase * this.hAmp * (
        0.65 * Math.sin(s * this.hFreq1 + this.hPhase1) +
        0.35 * Math.cos(s * this.hFreq2 + this.hPhase2)
      );
      const pitch = Math.atan(slope);
      const bank = clamp(-kappa * 4.8, -0.065, 0.065);

      const cp = Math.cos(pitch);
      const sp = Math.sin(pitch);
      const fx = -Math.sin(yaw) * cp;
      const fy = sp;
      const fz = -Math.cos(yaw) * cp;

      const hrx = Math.cos(yaw);
      const hrz = -Math.sin(yaw);

      const ubx = -hrz * fy;
      const uby = hrz * fx - hrx * fz;
      const ubz = hrx * fy;

      const cb = Math.cos(bank);
      const sb = Math.sin(bank);
      const rx = hrx * cb + ubx * sb;
      const ry = uby * sb;
      const rz = hrz * cb + ubz * sb;

      const ux = ubx * cb - hrx * sb;
      const uy = uby * cb;
      const uz = ubz * cb - hrz * sb;

      const o = i * 15;
      target[o + 0] = x;
      target[o + 1] = y;
      target[o + 2] = z;
      target[o + 3] = fx;
      target[o + 4] = fy;
      target[o + 5] = fz;
      target[o + 6] = rx;
      target[o + 7] = ry;
      target[o + 8] = rz;
      target[o + 9] = ux;
      target[o + 10] = uy;
      target[o + 11] = uz;
      target[o + 12] = yaw;
      target[o + 13] = pitch;
      target[o + 14] = bank;

      x += fx * SAMPLE_STEP;
      y += fy * SAMPLE_STEP;
      z += fz * SAMPLE_STEP;
    }
  }

  private isClearOfCurvingRoad(wx: number, wz: number, sCenter: number, propRadius: number): boolean {
    const minSafeDist = this.roadHalfWidth + propRadius + 9.5;
    const minSq = minSafeDist * minSafeDist;

    const startIdx = Math.max(0, Math.floor((sCenter - 560 - this.minS) / SAMPLE_STEP));
    const endIdx = Math.min(this.sampleCount - 1, Math.ceil((sCenter + 560 - this.minS) / SAMPLE_STEP));

    const d = this.splineData;
    for (let idx = startIdx; idx <= endIdx; idx += 3) {
      const o = idx * 15;
      const dx = wx - d[o];
      const dz = wz - d[o + 2];
      if (dx * dx + dz * dz < minSq) {
        return false;
      }
    }
    return true;
  }

  /** Sample signed horizontal road curvature kappa = dyaw/ds (rad/m) at longitudinal position `s` */
  sampleCurvature(s: number): number {
    const fIdx = clamp((s - this.minS) / SAMPLE_STEP, 1, Math.max(1, this.sampleCount - 2.001));
    const i0 = Math.floor(fIdx);
    const oPrev = (i0 - 1) * 15;
    const oNext = (i0 + 1) * 15;
    return (this.splineData[oNext + 12] - this.splineData[oPrev + 12]) / (2.0 * SAMPLE_STEP);
  }

  sampleRoad(s: number, out: RoadFrame): RoadFrame {
    const fIdx = clamp((s - this.minS) / SAMPLE_STEP, 0, this.sampleCount - 1.0001);
    const i0 = Math.floor(fIdx);
    const t = fIdx - i0;
    const o0 = i0 * 15;
    const o1 = (i0 + 1) * 15;
    const d = this.splineData;

    out.px = lerp(d[o0 + 0], d[o1 + 0], t);
    out.py = lerp(d[o0 + 1], d[o1 + 1], t);
    out.pz = lerp(d[o0 + 2], d[o1 + 2], t);

    out.fx = lerp(d[o0 + 3], d[o1 + 3], t);
    out.fy = lerp(d[o0 + 4], d[o1 + 4], t);
    out.fz = lerp(d[o0 + 5], d[o1 + 5], t);

    out.rx = lerp(d[o0 + 6], d[o1 + 6], t);
    out.ry = lerp(d[o0 + 7], d[o1 + 7], t);
    out.rz = lerp(d[o0 + 8], d[o1 + 8], t);

    out.ux = lerp(d[o0 + 9], d[o1 + 9], t);
    out.uy = lerp(d[o0 + 10], d[o1 + 10], t);
    out.uz = lerp(d[o0 + 11], d[o1 + 11], t);

    out.yaw = lerp(d[o0 + 12], d[o1 + 12], t);
    out.pitch = lerp(d[o0 + 13], d[o1 + 13], t);
    out.bank = lerp(d[o0 + 14], d[o1 + 14], t);
    return out;
  }

  getLaneOffset(laneIndex: number): number {
    const track = this.currentTrack!;
    const centerIdx = (track.laneCount - 1) * 0.5;
    return (laneIndex - centerIdx) * track.laneWidth;
  }

  composeEntityMatrix(
    out: Mat4,
    frame: RoadFrame,
    lateralOffset: number,
    heightOffset: number,
    relYaw: number,
    relRoll: number,
    scaleX: number = 1,
    scaleY: number = 1,
    scaleZ: number = 1,
    relPitch: number = 0
  ): Mat4 {
    const wx = frame.px + frame.rx * lateralOffset + frame.ux * heightOffset;
    const wy = frame.py + frame.ry * lateralOffset + frame.uy * heightOffset;
    const wz = frame.pz + frame.rz * lateralOffset + frame.uz * heightOffset;

    const cy = Math.cos(relYaw), sy = Math.sin(relYaw);
    const f0x = frame.fx * cy + frame.rx * sy;
    const f0y = frame.fy * cy + frame.ry * sy;
    const f0z = frame.fz * cy + frame.rz * sy;

    const r0x = frame.rx * cy - frame.fx * sy;
    const r0y = frame.ry * cy - frame.fy * sy;
    const r0z = frame.rz * cy - frame.fz * sy;

    // Apply suspension / wheelie / fork-dive pitch around vehicle right axis r0
    const cp = Math.cos(relPitch), sp = Math.sin(relPitch);
    const fx = f0x * cp - frame.ux * sp;
    const fy = f0y * cp - frame.uy * sp;
    const fz = f0z * cp - frame.uz * sp;

    const u1x = frame.ux * cp + f0x * sp;
    const u1y = frame.uy * cp + f0y * sp;
    const u1z = frame.uz * cp + f0z * sp;

    const cr = Math.cos(relRoll), sr = Math.sin(relRoll);
    const rx = r0x * cr + u1x * sr;
    const ry = r0y * cr + u1y * sr;
    const rz = r0z * cr + u1z * sr;

    const ux = u1x * cr - r0x * sr;
    const uy = u1y * cr - r0y * sr;
    const uz = u1z * cr - r0z * sr;

    return mat4FromBasis(
      out,
      wx, wy, wz,
      rx, ry, rz,
      ux, uy, uz,
      -fx, -fy, -fz,
      scaleX, scaleY, scaleZ
    );
  }

  private buildTrackMeshes(track: TrackDefinition, biome: BiomeTheme): void {
    const roadMb = new MeshBuilder();
    const structMb = new MeshBuilder();
    const liquidMb = new MeshBuilder();

    if (biome.structureKind === 'lava_causeway') this.liquidSurfaceMode = 4;
    else if (biome.structureKind === 'cloud_causeway') this.liquidSurfaceMode = 5;
    else if (biome.structureKind === 'laser_grid') this.liquidSurfaceMode = 6;
    else this.liquidSurfaceMode = 2;

    const f0: RoadFrame = {
      px: 0, py: 0, pz: 0, fx: 0, fy: 0, fz: -1,
      rx: 1, ry: 0, rz: 0, ux: 0, uy: 1, uz: 0,
      yaw: 0, pitch: 0, bank: 0,
    };
    const f1: RoadFrame = { ...f0 };

    const hw = this.roadHalfWidth;
    const bw = hw + 0.38;
    const bHeight = biome.structureKind === 'glass_tube' ? 1.10 : 0.92;
    const steps = Math.floor((this.maxS - this.minS) / MESH_STEP);

    for (let i = 0; i < steps; i++) {
      const s0 = this.minS + i * MESH_STEP;
      const s1 = s0 + MESH_STEP;
      this.sampleRoad(s0, f0);
      this.sampleRoad(s1, f1);

      const segIdx = Math.floor(s0 / MESH_STEP);

      const pt = (f: RoadFrame, lat: number, up: number): [number, number, number] => [
        f.px + f.rx * lat + f.ux * up,
        f.py + f.ry * lat + f.uy * up,
        f.pz + f.rz * lat + f.uz * up,
      ];

      // 1. Multi-Lane Highway Asphalt
      roadMb.addQuad(
        pt(f0, -hw, 0),
        pt(f0,  hw, 0),
        pt(f1,  hw, 0),
        pt(f1, -hw, 0),
        biome.roadColor,
        MAT_SOLID,
        0, s0, 1, s1
      );

      // 2. Barriers
      const isAccentSeg = ((segIdx % 3) + 3) % 3 === 0;
      const barTopCol = isAccentSeg ? biome.barrierAccentColor : biome.barrierColor;
      const barTopMat = (isAccentSeg && biome.barrierGlow) ? MAT_GLOW : MAT_SOLID;

      structMb.addQuad(pt(f0, -hw, 0), pt(f0, -hw, bHeight), pt(f1, -hw, bHeight), pt(f1, -hw, 0), biome.barrierColor);
      structMb.addQuad(pt(f0, -bw, bHeight), pt(f0, -hw, bHeight), pt(f1, -hw, bHeight), pt(f1, -bw, bHeight), barTopCol, barTopMat);
      structMb.addQuad(pt(f0, hw, bHeight), pt(f0, hw, 0), pt(f1, hw, 0), pt(f1, hw, bHeight), biome.barrierColor);
      structMb.addQuad(pt(f0, hw, bHeight), pt(f0, bw, bHeight), pt(f1, bw, bHeight), pt(f1, hw, bHeight), barTopCol, barTopMat);

      // 3. World-Specific Architectural Cross-Sections
      switch (biome.structureKind) {
        case 'glass_tube': {
          const wallH = 5.4;
          const domeH = 7.6;
          const glassTint: ColorRGB = [0.06, 0.34, 0.44];
          structMb.addQuad(pt(f0, -bw, bHeight), pt(f0, -bw * 0.92, wallH), pt(f1, -bw * 0.92, wallH), pt(f1, -bw, bHeight), glassTint, MAT_GLASS);
          structMb.addQuad(pt(f0, bw * 0.92, wallH), pt(f0, bw, bHeight), pt(f1, bw, bHeight), pt(f1, bw * 0.92, wallH), glassTint, MAT_GLASS);
          structMb.addQuad(pt(f0, -bw * 0.92, wallH), pt(f0, -hw * 0.42, domeH), pt(f1, -hw * 0.42, domeH), pt(f1, -bw * 0.92, wallH), glassTint, MAT_GLASS);
          structMb.addQuad(pt(f0, hw * 0.42, domeH), pt(f0, bw * 0.92, wallH), pt(f1, bw * 0.92, wallH), pt(f1, hw * 0.42, domeH), glassTint, MAT_GLASS);

          if (((segIdx % 4) + 4) % 4 === 0) {
            const ribCol: ColorRGB = [0.08, 0.96, 0.86];
            structMb.addQuad(pt(f0, -hw * 0.44, domeH - 0.08), pt(f0, hw * 0.44, domeH - 0.08), pt(f1, hw * 0.44, domeH - 0.08), pt(f1, -hw * 0.44, domeH - 0.08), ribCol, MAT_BRIGHT_GLOW);
          }
          structMb.addQuad(pt(f0, -30, -2.5), pt(f0, -bw, -0.3), pt(f1, -bw, -0.3), pt(f1, -30, -2.5), biome.terrainColor);
          structMb.addQuad(pt(f0, bw, -0.3), pt(f0, 30, -2.5), pt(f1, 30, -2.5), pt(f1, bw, -0.3), biome.terrainColor);
          break;
        }

        case 'lava_causeway':
        case 'cloud_causeway':
        case 'laser_grid':
        case 'ocean_bridge': {
          const deckCol: ColorRGB = biome.structureKind === 'cloud_causeway'
            ? [0.88, 0.86, 0.80]
            : (biome.structureKind === 'laser_grid' ? [0.14, 0.06, 0.24] : [0.24, 0.26, 0.32]);
          const planeY = biome.structureKind === 'laser_grid' ? -1.4 : -3.0;
          structMb.addQuad(pt(f0, -bw, planeY), pt(f0, -bw, bHeight), pt(f1, -bw, bHeight), pt(f1, -bw, planeY), deckCol);
          structMb.addQuad(pt(f0, bw, bHeight), pt(f0, bw, planeY), pt(f1, bw, planeY), pt(f1, bw, bHeight), deckCol);
          liquidMb.addQuad(pt(f0, -34, planeY), pt(f0, -bw, planeY), pt(f1, -bw, planeY), pt(f1, -34, planeY), biome.terrainColor);
          liquidMb.addQuad(pt(f0, bw, planeY), pt(f0, 34, planeY), pt(f1, 34, planeY), pt(f1, bw, planeY), biome.terrainColor);
          break;
        }

        case 'viaduct': {
          structMb.addQuad(pt(f0, -bw, -1.8), pt(f0, -bw, bHeight), pt(f1, -bw, bHeight), pt(f1, -bw, -1.8), [0.18, 0.20, 0.28]);
          structMb.addQuad(pt(f0, bw, bHeight), pt(f0, bw, -1.8), pt(f1, bw, -1.8), pt(f1, bw, bHeight), [0.18, 0.20, 0.28]);
          break;
        }

        case 'canyon':
        case 'lunar_regolith': {
          const rimH = biome.structureKind === 'lunar_regolith' ? 8.0 : 12.5;
          structMb.addQuad(pt(f0, -19, 0.3), pt(f0, -bw, -0.1), pt(f1, -bw, -0.1), pt(f1, -19, 0.3), biome.shoulderColor);
          structMb.addQuad(pt(f0, bw, -0.1), pt(f0, 19, 0.3), pt(f1, 19, 0.3), pt(f1, bw, -0.1), biome.shoulderColor);
          structMb.addQuad(pt(f0, -32, rimH), pt(f0, -19, 0.3), pt(f1, -19, 0.3), pt(f1, -32, rimH), biome.terrainColor);
          structMb.addQuad(pt(f0, 19, 0.3), pt(f0, 32, rimH), pt(f1, 32, rimH), pt(f1, 19, 0.3), biome.terrainColor);
          break;
        }

        case 'touge': {
          structMb.addQuad(pt(f0, -28, 8.5), pt(f0, -bw, -0.05), pt(f1, -bw, -0.05), pt(f1, -28, 8.5), biome.terrainColor);
          structMb.addQuad(pt(f0, bw, -0.05), pt(f0, 30, -7.5), pt(f1, 30, -7.5), pt(f1, bw, -0.05), biome.terrainColor);
          break;
        }
      }

      // Checkered Start Line (and Finish Line when not in Endless Mode!)
      const isStartStrip = s0 >= -4.0 && s0 < 0.0;
      const isFinishStrip = !this.isEndless && (s0 >= track.lengthMeters && s0 < track.lengthMeters + 4.0);
      if (isStartStrip || isFinishStrip) {
        const cols = track.laneCount * 2;
        const wStep = (hw * 2) / cols;
        for (let c = 0; c < cols; c++) {
          const lx0 = -hw + c * wStep;
          const lx1 = lx0 + wStep;
          const white = (c & 1) === 0;
          structMb.addQuad(
            pt(f0, lx0, 0.025),
            pt(f0, lx1, 0.025),
            pt(f1, lx1, 0.025),
            pt(f1, lx0, 0.025),
            white ? [0.96, 0.97, 0.99] : [0.10, 0.11, 0.14],
            white ? MAT_GLOW : MAT_SOLID
          );
        }
      }
    }

    const roadGeom = roadMb.build();
    const structGeom = structMb.build();
    const liquidGeom = liquidMb.build();

    if (this.roadMesh) this.renderer.updateMesh(this.roadMesh, roadGeom);
    else this.roadMesh = this.renderer.uploadMesh(roadGeom, true);

    if (this.structureMesh) this.renderer.updateMesh(this.structureMesh, structGeom);
    else this.structureMesh = this.renderer.uploadMesh(structGeom, true);

    if (this.liquidMesh) this.renderer.updateMesh(this.liquidMesh, liquidGeom);
    else this.liquidMesh = this.renderer.uploadMesh(liquidGeom, true);
  }

  private appendPropsInRange(track: TrackDefinition, biome: BiomeTheme, fromS: number, toS: number): void {
    if (toS <= fromS) return;
    const rng = this.endlessPropRng;
    const frame: RoadFrame = {
      px: 0, py: 0, pz: 0, fx: 0, fy: 0, fz: -1,
      rx: 1, ry: 0, rz: 0, ux: 0, uy: 1, uz: 0,
      yaw: 0, pitch: 0, bank: 0,
    };
    const hw = this.roadHalfWidth;
    // Exact road-spanning width so arch pillars at local x = ±0.50 stand 1.55m outside left & right road edges!
    const archSpanWidth = (hw + 1.55) * 2.0;

    // 1. Finish Line Gantry Arch (only in finite sprint races!)
    if (!this.isEndless && fromS <= track.lengthMeters && track.lengthMeters <= toS) {
      this.sampleRoad(track.lengthMeters, frame);
      this.props.push({
        s: track.lengthMeters,
        x: frame.px,
        y: frame.py,
        z: frame.pz,
        yaw: -frame.yaw,
        sx: archSpanWidth,
        sy: 1.0,
        sz: 1.0,
        kind: 'finish_arch',
        tint: WHITE,
      });
    }

    // 2. World Signature Overhead Arches (Torii gates, Wangan gantries, Canyon arches, etc.)
    if (biome.archProp && biome.archSpacing > 0) {
      const firstArch = Math.max(100, Math.ceil(fromS / biome.archSpacing) * biome.archSpacing);
      for (let s = firstArch; s < toS; s += biome.archSpacing) {
        if (!this.isEndless && s > track.lengthMeters - 55) break;
        this.sampleRoad(s, frame);
        this.props.push({
          s,
          x: frame.px,
          y: frame.py,
          z: frame.pz,
          yaw: -frame.yaw,
          sx: archSpanWidth,
          sy: 1.0,
          sz: 1.0,
          kind: biome.archProp,
          tint: WHITE,
        });
      }
    }

    // 3. Near Roadside Props (road-clearance verified!)
    if (biome.nearProps.length > 0) {
      const startNear = Math.ceil(fromS / 26) * 26;
      for (let s = startNear; s < toS; s += 26) {
        this.sampleRoad(s, frame);
        for (const side of [-1, 1]) {
          const kind = rng.pick(biome.nearProps);
          const isLamp = kind === 'street_lamp';
          if (isLamp && (Math.round(s / 26) % 2 !== 0)) continue;

          const scale = isLamp ? 1.0 : rng.range(0.85, 1.28);
          const baseClearance = PROP_CLEARANCE_RADIUS[kind] * scale;
          const distOut = isLamp ? (hw + 0.58) : (hw + baseClearance + rng.range(3.5, 15.0));
          const wx = frame.px + frame.rx * (side * distOut);
          const wz = frame.pz + frame.rz * (side * distOut);

          if (!isLamp && !this.isClearOfCurvingRoad(wx, wz, s, baseClearance)) {
            continue;
          }

          const yOff = isLamp
            ? 0
            : (biome.structureKind === 'touge' ? (side < 0 ? 1.0 : -1.8) : -1.1);

          this.props.push({
            s,
            x: wx,
            y: frame.py + frame.ry * (side * distOut) + yOff,
            z: wz,
            yaw: isLamp ? -frame.yaw : rng.range(0, Math.PI * 2),
            sx: isLamp ? (side > 0 ? 1 : -1) : scale,
            sy: scale,
            sz: scale,
            kind,
            tint: WHITE,
          });
        }
      }
    }

    // 4. Far Mega-Landmarks (strictly checked against curving road!)
    if (biome.farProps.length > 0) {
      const startFar = Math.ceil(fromS / 68) * 68;
      for (let s = startFar; s < toS; s += 68) {
        this.sampleRoad(s, frame);
        for (const side of [-1, 1]) {
          if (!rng.chance(0.76)) continue;
          const kind = rng.pick(biome.farProps);
          const scale = rng.range(0.88, 1.30);
          const clearance = PROP_CLEARANCE_RADIUS[kind] * scale;
          const distOut = hw + clearance + rng.range(22.0, 56.0);

          const wx = frame.px + frame.rx * (side * distOut);
          const wz = frame.pz + frame.rz * (side * distOut);

          if (!this.isClearOfCurvingRoad(wx, wz, s, clearance)) {
            continue;
          }

          let yDrop = -2.2;
          if (kind === 'skyscraper') yDrop = -12.0;
          else if (kind === 'orbital_rocket') yDrop = -3.0;
          else if (kind === 'ice_spire') yDrop = -3.4;
          else if (kind === 'floating_obelisk') yDrop = rng.range(-1.0, 6.0);
          else if (kind === 'lunar_biodome') yDrop = 0.2;

          this.props.push({
            s,
            x: wx,
            y: frame.py + frame.ry * (side * distOut) + yDrop,
            z: wz,
            yaw: kind === 'skyscraper' || kind === 'orbital_rocket' ? -frame.yaw : rng.range(0, Math.PI * 2),
            sx: scale,
            sy: scale * rng.range(0.92, 1.24),
            sz: scale,
            kind,
            tint: WHITE,
          });
        }
      }
    }

    this.endlessPropGeneratedS = toS;
    this.props.sort((a, b) => a.s - b.s);
  }

  render(cameraS: number, speedKmh: number, maxAheadMeters: number = 420): void {
    const track = this.currentTrack;
    const biome = this.currentBiome;
    if (!track || !biome || !this.roadMesh || !this.structureMesh) return;

    const motionBlur = clamp((speedKmh - 130) / 200, 0, 1);
    this.renderer.setRoadParams(track.laneCount, track.twoWay, motionBlur);

    this.renderer.drawMesh(this.roadMesh, IDENTITY_MAT, WHITE, 1, false);
    this.renderer.drawMesh(this.structureMesh, IDENTITY_MAT, WHITE, 0, true);

    if (this.liquidMesh && this.liquidMesh.indexCount > 0) {
      this.renderer.drawMesh(this.liquidMesh, IDENTITY_MAT, WHITE, this.liquidSurfaceMode, false);
    }

    const minVisS = cameraS - 35;
    const maxVisS = cameraS + maxAheadMeters;
    let lo = 0;
    let hi = this.props.length;
    while (lo < hi) {
      const mid = (lo + hi) >>> 1;
      if (this.props[mid].s < minVisS) lo = mid + 1;
      else hi = mid;
    }

    for (let i = lo; i < this.props.length; i++) {
      const p = this.props[i];
      if (p.s > maxVisS) break;
      const mesh = this.propMeshes.get(p.kind);
      if (!mesh) continue;
      if (PROP_CLEARANCE_RADIUS[p.kind] === 0) {
        // Overhead road-spanning arch (Torii gate, gantry, temple arch, etc.):
        // Bind directly to exact 3D road Frenet frame at `p.s` so left & right pillars
        // match road yaw, slope, and banking 100% from one side of the road to the other!
        this.sampleRoad(p.s, this.archRenderFrame);
        this.composeEntityMatrix(this.scratchMat, this.archRenderFrame, 0, 0, 0, 0, p.sx, p.sy, p.sz);
      } else {
        mat4Compose(this.scratchMat, p.x, p.y, p.z, p.yaw, 0, 0, p.sx, p.sy, p.sz);
      }
      this.renderer.drawMesh(mesh, this.scratchMat, p.tint, 0, p.kind === 'neon_palm');
    }
  }
}
