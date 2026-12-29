/**
 * Procedural 3D Stylized Mesh Builder for Quickdrive.
 * Includes 9 bespoke, individually sculpted JDM, Rotary & Exotic car silhouettes
 * and creative architectural landmarks for all 8 worlds.
 *
 * Interleaved vertex layout (12 floats = 48 bytes):
 *   [px, py, pz,  nx, ny, nz,  r, g, b, matTag,  u, v]
 */

import { type ColorRGB, type Vec3 } from './Math3D.js';

export interface GeometryBuffer {
  vertices: Float32Array;
  indices: Uint32Array;
  indexCount: number;
}

export const MAT_PAINT = -1.0;
export const MAT_GLASS = 0.5;
export const MAT_ICE_SSS = 0.62;
export const MAT_SOLID = 1.0;
export const MAT_SSS = 1.25;
export const MAT_GLOW = 2.4;
export const MAT_BRIGHT_GLOW = 3.2;

export type CarBodyArchetype =
  | 'ae86'
  | 'miata'
  | 's15'
  | 'rx7_rotary'
  | 'r34_gtr'
  | 'supra_mk4'
  | 'm3_gtr'
  | 'huracan_v10'
  | 'shiden_v12'
  | 'bike_r6'
  | 'bike_panigale'
  | 'bike_hayabusa'
  | 'bike_h2r';

export interface CarMeshSpec {
  archetype: CarBodyArchetype;
  width: number;
  height: number;
  length: number;
  wheelRadius: number;
}

export class MeshBuilder {
  private verts: number[] = [];
  private indices: number[] = [];
  private vertCount = 0;

  clear(): void {
    this.verts.length = 0;
    this.indices.length = 0;
    this.vertCount = 0;
  }

  pushVertex(
    px: number, py: number, pz: number,
    nx: number, ny: number, nz: number,
    c: ColorRGB, matTag: number = MAT_SOLID,
    u: number = 0, v: number = 0
  ): number {
    this.verts.push(px, py, pz, nx, ny, nz, c[0], c[1], c[2], matTag, u, v);
    return this.vertCount++;
  }

  addQuad(
    p0: Vec3, p1: Vec3, p2: Vec3, p3: Vec3,
    color: ColorRGB, matTag: number = MAT_SOLID,
    u0: number = 0, v0: number = 0, u1: number = 1, v1: number = 1
  ): void {
    const ux = p1[0] - p0[0], uy = p1[1] - p0[1], uz = p1[2] - p0[2];
    const vx = p3[0] - p0[0], vy = p3[1] - p0[1], vz = p3[2] - p0[2];
    let nx = uy * vz - uz * vy;
    let ny = uz * vx - ux * vz;
    let nz = ux * vy - uy * vx;
    const len = Math.hypot(nx, ny, nz) || 1;
    nx /= len; ny /= len; nz /= len;

    const i0 = this.pushVertex(p0[0], p0[1], p0[2], nx, ny, nz, color, matTag, u0, v0);
    const i1 = this.pushVertex(p1[0], p1[1], p1[2], nx, ny, nz, color, matTag, u1, v0);
    const i2 = this.pushVertex(p2[0], p2[1], p2[2], nx, ny, nz, color, matTag, u1, v1);
    const i3 = this.pushVertex(p3[0], p3[1], p3[2], nx, ny, nz, color, matTag, u0, v1);
    this.indices.push(i0, i1, i2, i0, i2, i3);
  }

  addTri(p0: Vec3, p1: Vec3, p2: Vec3, color: ColorRGB, matTag: number = MAT_SOLID): void {
    const ux = p1[0] - p0[0], uy = p1[1] - p0[1], uz = p1[2] - p0[2];
    const vx = p2[0] - p0[0], vy = p2[1] - p0[1], vz = p2[2] - p0[2];
    let nx = uy * vz - uz * vy;
    let ny = uz * vx - ux * vz;
    let nz = ux * vy - uy * vx;
    const len = Math.hypot(nx, ny, nz) || 1;
    nx /= len; ny /= len; nz /= len;
    const i0 = this.pushVertex(p0[0], p0[1], p0[2], nx, ny, nz, color, matTag);
    const i1 = this.pushVertex(p1[0], p1[1], p1[2], nx, ny, nz, color, matTag);
    const i2 = this.pushVertex(p2[0], p2[1], p2[2], nx, ny, nz, color, matTag);
    this.indices.push(i0, i1, i2);
  }

  addBox(
    cx: number, cy: number, cz: number,
    sx: number, sy: number, sz: number,
    color: ColorRGB, matTag: number = MAT_SOLID
  ): void {
    this.addTaperedBox(cx, cy - sy * 0.5, cz, sx, sz, sy, sx, sz, 0, 0, color, matTag);
  }

  addTaperedBox(
    cx: number, y0: number, cz: number,
    botSx: number, botSz: number,
    height: number,
    topSx: number, topSz: number,
    topOffX: number, topOffZ: number,
    color: ColorRGB, matTag: number = MAT_SOLID
  ): void {
    const bx0 = cx - botSx * 0.5, bx1 = cx + botSx * 0.5;
    const bz0 = cz - botSz * 0.5, bz1 = cz + botSz * 0.5;
    const tx0 = cx + topOffX - topSx * 0.5, tx1 = cx + topOffX + topSx * 0.5;
    const tz0 = cz + topOffZ - topSz * 0.5, tz1 = cz + topOffZ + topSz * 0.5;
    const y1 = y0 + height;

    const bFL: Vec3 = [bx0, y0, bz0];
    const bFR: Vec3 = [bx1, y0, bz0];
    const bRR: Vec3 = [bx1, y0, bz1];
    const bRL: Vec3 = [bx0, y0, bz1];

    const tFL: Vec3 = [tx0, y1, tz0];
    const tFR: Vec3 = [tx1, y1, tz0];
    const tRR: Vec3 = [tx1, y1, tz1];
    const tRL: Vec3 = [tx0, y1, tz1];

    this.addQuad(tFL, tRL, tRR, tFR, color, matTag);
    this.addQuad(bFL, bFR, bRR, bRL, color, matTag);
    this.addQuad(bFR, bFL, tFL, tFR, color, matTag);
    this.addQuad(bRL, bRR, tRR, tRL, color, matTag);
    this.addQuad(bRR, bFR, tFR, tRR, color, matTag);
    this.addQuad(bFL, bRL, tRL, tFL, color, matTag);
  }

  addWheel(
    cx: number, cy: number, cz: number,
    radius: number, width: number,
    rimColor: ColorRGB = [0.78, 0.81, 0.86],
    segments: number = 14
  ): void {
    const tireCol: ColorRGB = [0.09, 0.09, 0.11];
    const rotorCol: ColorRGB = [0.55, 0.58, 0.64];
    const caliperCol: ColorRGB = [0.92, 0.16, 0.14];
    const x0 = cx - width * 0.5;
    const x1 = cx + width * 0.5;
    const outX = cx >= 0 ? x1 + 0.005 : x0 - 0.005;
    const rotorX = cx >= 0 ? x1 - 0.018 : x0 + 0.018;
    const sign = cx >= 0 ? 1 : -1;

    for (let i = 0; i < segments; i++) {
      const a0 = (i / segments) * Math.PI * 2;
      const a1 = ((i + 1) / segments) * Math.PI * 2;
      const y0 = cy + Math.sin(a0) * radius;
      const z0 = cz + Math.cos(a0) * radius;
      const y1 = cy + Math.sin(a1) * radius;
      const z1 = cz + Math.cos(a1) * radius;

      this.addQuad([x0, y0, z0], [x1, y0, z0], [x1, y1, z1], [x0, y1, z1], tireCol, MAT_SOLID);

      const ry0 = cy + Math.sin(a0) * radius * 0.68;
      const rz0 = cz + Math.cos(a0) * radius * 0.68;
      const ry1 = cy + Math.sin(a1) * radius * 0.68;
      const rz1 = cz + Math.cos(a1) * radius * 0.68;
      const spokeCol = (i % 2 === 0) ? rimColor : rotorCol;
      if (sign > 0) {
        this.addTri([outX, cy, cz], [outX, ry1, rz1], [outX, ry0, rz0], spokeCol, MAT_GLASS);
        this.addQuad([outX, ry0, rz0], [outX, ry1, rz1], [outX, y1, z1], [outX, y0, z0], tireCol, MAT_SOLID);
      } else {
        this.addTri([outX, cy, cz], [outX, ry0, rz0], [outX, ry1, rz1], spokeCol, MAT_GLASS);
        this.addQuad([outX, y0, z0], [outX, y1, z1], [outX, ry1, rz1], [outX, ry0, rz0], tireCol, MAT_SOLID);
      }
    }
    // Performance brake caliper visible behind alloy spokes!
    this.addBox(rotorX, cy + radius * 0.34, cz - radius * 0.22, 0.025, radius * 0.34, radius * 0.26, caliperCol, MAT_PAINT);
  }

  /** Add two-sided motorcycle sport tire + dual drilled brake rotors + alloy wheel! */
  addBikeWheel(
    cy: number, cz: number,
    radius: number, width: number,
    rimColor: ColorRGB,
    dualFrontRotors: boolean,
    segments: number = 16
  ): void {
    const tireCol: ColorRGB = [0.08, 0.09, 0.11];
    const goldRotor: ColorRGB = [0.85, 0.70, 0.28];
    const hw = width * 0.5;
    const crownW = width * 0.32;

    for (let i = 0; i < segments; i++) {
      const a0 = (i / segments) * Math.PI * 2;
      const a1 = ((i + 1) / segments) * Math.PI * 2;
      const s0 = Math.sin(a0), c0 = Math.cos(a0);
      const s1 = Math.sin(a1), c1 = Math.cos(a1);

      // Rounded sport-slick tire crown (essential when leaning 49 degrees!)
      const rCrown = radius;
      const rShoulder = radius * 0.92;
      const rBead = radius * 0.68;

      // Center tread band
      this.addQuad(
        [-crownW, cy + s0 * rCrown, cz + c0 * rCrown],
        [ crownW, cy + s0 * rCrown, cz + c0 * rCrown],
        [ crownW, cy + s1 * rCrown, cz + c1 * rCrown],
        [-crownW, cy + s1 * rCrown, cz + c1 * rCrown],
        tireCol, MAT_SOLID
      );
      // Left & right rounded tire shoulders + alloy rims on BOTH sides!
      this.addQuad(
        [-hw, cy + s0 * rShoulder, cz + c0 * rShoulder],
        [-crownW, cy + s0 * rCrown, cz + c0 * rCrown],
        [-crownW, cy + s1 * rCrown, cz + c1 * rCrown],
        [-hw, cy + s1 * rShoulder, cz + c1 * rShoulder],
        tireCol, MAT_SOLID
      );
      this.addQuad(
        [crownW, cy + s0 * rCrown, cz + c0 * rCrown],
        [hw, cy + s0 * rShoulder, cz + c0 * rShoulder],
        [hw, cy + s1 * rShoulder, cz + c1 * rShoulder],
        [crownW, cy + s1 * rCrown, cz + c1 * rCrown],
        tireCol, MAT_SOLID
      );

      // Sidewalls & alloy rim spokes on both -X and +X faces
      this.addQuad(
        [-hw, cy + s0 * rBead, cz + c0 * rBead],
        [-hw, cy + s0 * rShoulder, cz + c0 * rShoulder],
        [-hw, cy + s1 * rShoulder, cz + c1 * rShoulder],
        [-hw, cy + s1 * rBead, cz + c1 * rBead],
        tireCol, MAT_SOLID
      );
      this.addQuad(
        [hw, cy + s0 * rShoulder, cz + c0 * rShoulder],
        [hw, cy + s0 * rBead, cz + c0 * rBead],
        [hw, cy + s1 * rBead, cz + c1 * rBead],
        [hw, cy + s1 * rShoulder, cz + c1 * rShoulder],
        tireCol, MAT_SOLID
      );

      const spokeCol = (i % 2 === 0) ? rimColor : [0.20, 0.22, 0.26] as ColorRGB;
      this.addTri([-hw * 0.65, cy, cz], [-hw * 0.65, cy + s0 * rBead, cz + c0 * rBead], [-hw * 0.65, cy + s1 * rBead, cz + c1 * rBead], spokeCol, MAT_GLASS);
      this.addTri([ hw * 0.65, cy, cz], [ hw * 0.65, cy + s1 * rBead, cz + c1 * rBead], [ hw * 0.65, cy + s0 * rBead, cz + c0 * rBead], spokeCol, MAT_GLASS);

      if (dualFrontRotors || i % 2 === 0) {
        const rDisc = radius * 0.50;
        const rx = dualFrontRotors ? hw + 0.012 : -hw - 0.010;
        this.addTri([ rx, cy, cz], [ rx, cy + s1 * rDisc, cz + c1 * rDisc], [ rx, cy + s0 * rDisc, cz + c0 * rDisc], goldRotor, MAT_GLASS);
        if (dualFrontRotors) {
          this.addTri([-rx, cy, cz], [-rx, cy + s0 * rDisc, cz + c0 * rDisc], [-rx, cy + s1 * rDisc, cz + c1 * rDisc], goldRotor, MAT_GLASS);
        }
      }
    }
  }

  /** Add flat circular disc facing +Z or -Z (for round R34/Supra/Miata lights!) */
  addZDisc(
    cx: number, cy: number, cz: number,
    radius: number, facePositiveZ: boolean,
    color: ColorRGB, matTag: number = MAT_BRIGHT_GLOW, segments: number = 10
  ): void {
    for (let i = 0; i < segments; i++) {
      const a0 = (i / segments) * Math.PI * 2;
      const a1 = ((i + 1) / segments) * Math.PI * 2;
      const p0: Vec3 = [cx + Math.cos(a0) * radius, cy + Math.sin(a0) * radius, cz];
      const p1: Vec3 = [cx + Math.cos(a1) * radius, cy + Math.sin(a1) * radius, cz];
      if (facePositiveZ) {
        this.addTri([cx, cy, cz], p0, p1, color, matTag);
      } else {
        this.addTri([cx, cy, cz], p1, p0, color, matTag);
      }
    }
  }

  addVerticalCone(
    cx: number, y0: number, cz: number,
    botRadius: number, topRadius: number, height: number,
    segments: number, color: ColorRGB, matTag: number = MAT_SOLID
  ): void {
    const y1 = y0 + height;
    for (let i = 0; i < segments; i++) {
      const a0 = (i / segments) * Math.PI * 2;
      const a1 = ((i + 1) / segments) * Math.PI * 2;
      const c0 = Math.cos(a0), s0 = Math.sin(a0);
      const c1 = Math.cos(a1), s1 = Math.sin(a1);
      const b0: Vec3 = [cx + c0 * botRadius, y0, cz + s0 * botRadius];
      const b1: Vec3 = [cx + c1 * botRadius, y0, cz + s1 * botRadius];
      if (topRadius <= 0.001) {
        this.addTri(b1, b0, [cx, y1, cz], color, matTag);
      } else {
        const t0: Vec3 = [cx + c0 * topRadius, y1, cz + s0 * topRadius];
        const t1: Vec3 = [cx + c1 * topRadius, y1, cz + s1 * topRadius];
        this.addQuad(b1, b0, t0, t1, color, matTag);
      }
    }
  }

  build(): GeometryBuffer {
    return {
      vertices: new Float32Array(this.verts),
      indices: new Uint32Array(this.indices),
      indexCount: this.indices.length,
    };
  }
}

/**
 * Individually Sculpted 3D Car Builder for all 9 JDM, Rotary, Euro & Exotic Cars!
 * Each archetype has unmistakable bodywork, headlights, taillights, wings, and rims.
 */
export function createPlayerCarGeometry(spec: CarMeshSpec, includeRider: boolean = true): GeometryBuffer {
  const mb = new MeshBuilder();
  const w = spec.width;
  const L = spec.length;
  const wr = spec.wheelRadius;
  const baseY = wr * 0.46;

  const paint: ColorRGB = [1.0, 1.0, 1.0];
  const paintShade: ColorRGB = [0.90, 0.90, 0.92];
  const pandaBlack: ColorRGB = [0.11, 0.12, 0.14];
  const carbon: ColorRGB = [0.14, 0.15, 0.18];
  const glass: ColorRGB = [0.09, 0.14, 0.21];
  const silver: ColorRGB = [0.80, 0.84, 0.90];
  const bronzeRim: ColorRGB = [0.74, 0.56, 0.28];
  const gunmetalRim: ColorRGB = [0.28, 0.30, 0.35];
  const goldRim: ColorRGB = [0.88, 0.72, 0.24];
  const warmHead: ColorRGB = [1.0, 0.93, 0.72];
  const xenonHead: ColorRGB = [0.86, 0.96, 1.0];
  const amber: ColorRGB = [1.0, 0.58, 0.08];
  const tailRed: ColorRGB = [1.0, 0.10, 0.16];
  const titaniumTip: ColorRGB = [0.35, 0.65, 0.95];

  const addFourWheels = (rimCol: ColorRGB, wideRear: boolean = false): void => {
    const fz = -L * 0.31;
    const rz = L * 0.30;
    const wx = w * 0.46;
    mb.addWheel(-wx, wr, fz, wr, 0.23, rimCol);
    mb.addWheel( wx, wr, fz, wr, 0.23, rimCol);
    const rr = wideRear ? wr * 1.04 : wr;
    const rw = wideRear ? 0.28 : 0.24;
    mb.addWheel(-wx, rr, rz, rr, rw, rimCol);
    mb.addWheel( wx, rr, rz, rr, rw, rimCol);
    // Painted aerodynamic side mirrors with reflective mirror glass on all cars!
    for (const sx of [-1, 1]) {
      mb.addBox(sx * (w * 0.50), baseY + 0.62, -L * 0.12, 0.13, 0.075, 0.11, paint, MAT_PAINT);
      mb.addBox(sx * (w * 0.50), baseY + 0.62, -L * 0.12 + 0.056, 0.10, 0.055, 0.01, silver, MAT_GLASS);
    }
  };

  /** Sculpted 3D Superbike + Tucked Racing Rider Builder! */
  const buildMotorcycleWithRider = (
    rimCol: ColorRGB,
    frameCol: ColorRGB,
    hasWinglets: boolean,
    twinExhaust: boolean,
    bulbousBusa: boolean
  ): void => {
    const fz = -L * 0.34;
    const rz =  L * 0.34;
    // 1. Front 120mm & Rear 200mm Sport-Slick Wheels + Dual Drilled Gold Brake Rotors
    mb.addBikeWheel(wr, fz, wr * 0.96, 0.13, rimCol, true);
    mb.addBikeWheel(wr * 1.02, rz, wr * 1.02, 0.21, rimCol, false);

    // 2. Inverted Gold Telescopic Front Forks + Front Fender
    const forkCol: ColorRGB = [0.86, 0.68, 0.22];
    for (const sx of [-1, 1]) {
      mb.addTaperedBox(sx * 0.105, wr, fz, 0.042, 0.042, 0.54, 0.046, 0.046, 0, 0.18, forkCol, MAT_GLASS);
    }
    mb.addTaperedBox(0, wr * 1.85, fz - 0.02, 0.16, 0.28, 0.07, 0.13, 0.20, 0, 0.02, paint, MAT_PAINT);

    // 3. Engine Crankcase, Exposed Frame / Trellis & Rear Swingarm
    mb.addBox(0, wr + 0.10, 0.02, 0.28, 0.30, 0.56, carbon, MAT_SOLID);
    mb.addBox(-0.155, wr + 0.22, -0.08, 0.035, 0.16, 0.54, frameCol, MAT_GLASS);
    mb.addBox( 0.155, wr + 0.22, -0.08, 0.035, 0.16, 0.54, frameCol, MAT_GLASS);
    // Rear swingarm
    mb.addBox(-0.13, wr + 0.03, rz * 0.56, 0.04, 0.09, 0.62, silver, MAT_GLASS);
    if (spec.archetype !== 'bike_panigale') {
      mb.addBox( 0.13, wr + 0.03, rz * 0.56, 0.04, 0.09, 0.62, silver, MAT_GLASS);
    }

    // 4. Sculpted Aerodynamic Front Nose Fairing + Smoked Bubble Windscreen + Fuel Tank + Tail Cowl
    const bodyW = bulbousBusa ? 0.48 : 0.42;
    mb.addTaperedBox(0, wr + 0.06, -0.14, bodyW * 0.86, 0.78, 0.34, bodyW, 0.86, 0, -0.08, paint, MAT_PAINT);
    // Aggressive Nose Cowl & Twin Slanted LED Eyes
    mb.addTaperedBox(0, wr + 0.36, fz - 0.02, bodyW * 0.92, 0.46, 0.24, bodyW * 0.62, 0.34, 0, 0.10, paint, MAT_PAINT);
    for (const sx of [-1, 1]) {
      mb.addBox(sx * 0.11, wr + 0.46, fz - 0.22, 0.11, 0.055, 0.06, xenonHead, MAT_BRIGHT_GLOW);
      if (hasWinglets) {
        // MotoGP / H2R Biplane Carbon Downforce Winglets!
        mb.addBox(sx * (bodyW * 0.64), wr + 0.42, fz - 0.04, 0.16, 0.025, 0.18, carbon, MAT_SOLID);
        mb.addBox(sx * (bodyW * 0.60), wr + 0.34, fz + 0.02, 0.13, 0.022, 0.15, carbon, MAT_SOLID);
      }
    }
    // Glossy Smoked Bubble Windscreen
    mb.addTaperedBox(0, wr + 0.56, fz + 0.08, 0.28, 0.30, 0.20, 0.20, 0.20, 0, 0.12, glass, MAT_GLASS);

    // Sculpted Fuel Tank
    mb.addTaperedBox(0, wr + 0.38, -0.05, bodyW * 0.90, 0.50, 0.24, 0.28, 0.38, 0, 0.02, paint, MAT_PAINT);

    // Upswept Racing Tail Section + LED Tail Blade
    const tailW = bulbousBusa ? 0.34 : 0.26;
    mb.addTaperedBox(0, wr + 0.34, rz * 0.72, tailW, 0.64, 0.20, tailW * 0.68, 0.46, 0, 0.12, paint, MAT_PAINT);
    mb.addBox(0, wr + 0.50, rz + 0.14, tailW * 0.66, 0.065, 0.05, tailRed, MAT_BRIGHT_GLOW);

    // Titanium Exhaust System
    if (twinExhaust) {
      for (const sx of [-1, 1]) {
        mb.addBox(sx * 0.19, wr + 0.14, rz * 0.68, 0.085, 0.095, 0.56, titaniumTip, MAT_GLASS);
      }
    } else {
      mb.addBox(0.18, wr + 0.12, rz * 0.54, 0.078, 0.09, 0.46, titaniumTip, MAT_GLASS);
    }

    // 5. Full 3D Tucked Racing Rider (Leathers, Aero Hump, Arms on Clip-Ons, Knees & Full-Face Visor Helmet!)
    if (includeRider) {
      const suitDark: ColorRGB = [0.12, 0.13, 0.16];
      const visorMirror: ColorRGB = [0.06, 0.18, 0.28];
      // Rider pelvis & thighs hugging tank + knee sliders!
      mb.addBox(0, wr + 0.46, 0.24, 0.30, 0.16, 0.28, suitDark, MAT_SOLID);
      for (const sx of [-1, 1]) {
        // Thigh + lower leg tucked onto rearset footpegs
        mb.addTaperedBox(sx * 0.19, wr + 0.28, 0.12, 0.11, 0.34, 0.18, 0.10, 0.30, 0, -0.04, suitDark, MAT_SOLID);
        mb.addBox(sx * 0.235, wr + 0.33, 0.02, 0.03, 0.08, 0.09, paint, MAT_PAINT); // Knee slider!
        mb.addBox(sx * 0.17, wr + 0.16, 0.26, 0.085, 0.12, 0.26, carbon, MAT_SOLID); // Racing boot
        // Forearms reaching forward to clip-on handlebars
        mb.addTaperedBox(sx * 0.17, wr + 0.50, -0.22, 0.085, 0.34, 0.11, 0.075, 0.28, -sx * 0.02, -0.08, paint, MAT_PAINT);
      }
      // Tucked aerodynamic rider torso + painted shoulder armor + speed hump!
      mb.addTaperedBox(0, wr + 0.54, 0.08, 0.34, 0.50, 0.22, 0.28, 0.42, 0, -0.10, suitDark, MAT_SOLID);
      mb.addTaperedBox(0, wr + 0.72, 0.12, 0.22, 0.34, 0.11, 0.14, 0.22, 0, 0.04, paint, MAT_PAINT);
      // Full-Face Aero Racing Helmet + Reflective Dark Visor!
      mb.addTaperedBox(0, wr + 0.72, -0.22, 0.23, 0.27, 0.23, 0.19, 0.22, 0, 0.03, paint, MAT_PAINT);
      mb.addBox(0, wr + 0.82, -0.345, 0.20, 0.095, 0.04, visorMirror, MAT_GLASS);
    }
  };

  switch (spec.archetype) {
    case 'ae86': {
      // 80s JDM Two-Tone Panda Fastback (Fujiwara AE86 Trueno)
      // Black lower Panda skirt & bumpers!
      mb.addTaperedBox(0, baseY + 0.04, 0, w * 0.98, L * 0.99, 0.28, w, L * 0.98, 0, 0, pandaBlack, MAT_SOLID);
      // Upper painted beltline & wedge nose
      mb.addTaperedBox(0, baseY + 0.31, 0.04, w * 0.97, L * 0.95, 0.34, w * 0.90, L * 0.89, 0, 0.10, paint, MAT_PAINT);
      // Panda black rub-strip along doors
      mb.addBox(0, baseY + 0.33, 0, w * 0.99, 0.045, L * 0.82, pandaBlack, MAT_SOLID);
      // Crisp boxy 80s fastback greenhouse + sloped rear hatch glass
      mb.addTaperedBox(0, baseY + 0.64, 0.26, w * 0.84, L * 0.56, 0.52, w * 0.72, L * 0.34, 0, -0.14, glass, MAT_GLASS);
      mb.addBox(0, baseY + 1.16, 0.12, w * 0.70, 0.035, L * 0.32, paint, MAT_PAINT);
      // Iconic Pop-Up Flip-Up Headlights!
      for (const sx of [-1, 1]) {
        mb.addBox(sx * w * 0.32, baseY + 0.67, -L * 0.43, 0.24, 0.15, 0.20, pandaBlack, MAT_SOLID);
        mb.addBox(sx * w * 0.32, baseY + 0.67, -L * 0.43 - 0.102, 0.20, 0.11, 0.02, warmHead, MAT_BRIGHT_GLOW);
        mb.addBox(sx * w * 0.34, baseY + 0.24, -L * 0.495, 0.22, 0.07, 0.03, amber, MAT_GLOW);
      }
      // Rear ducktail lip & rectangular 80s JDM red/amber taillights
      mb.addBox(0, baseY + 0.68, L * 0.45, w * 0.86, 0.08, 0.12, pandaBlack, MAT_SOLID);
      mb.addBox(-w * 0.30, baseY + 0.48, L * 0.482, 0.34, 0.12, 0.04, tailRed, MAT_GLOW);
      mb.addBox( w * 0.30, baseY + 0.48, L * 0.482, 0.34, 0.12, 0.04, tailRed, MAT_GLOW);
      mb.addBox(0, baseY + 0.48, L * 0.480, w * 0.84, 0.13, 0.02, pandaBlack, MAT_SOLID);
      // Single JDM left exhaust pipe + Watanabe dark gunmetal wheels
      mb.addBox(-w * 0.28, baseY + 0.09, L * 0.50, 0.09, 0.08, 0.12, silver, MAT_GLASS);
      addFourWheels(gunmetalRim, false);
      break;
    }

    case 'miata': {
      // Compact Open-Top JDM Roadster (Kaze Roadster MX)
      mb.addBox(0, baseY + 0.05, 0, w * 0.94, 0.10, L * 0.95, carbon, MAT_SOLID);
      // Curvy soap-bar lower & upper body
      mb.addTaperedBox(0, baseY + 0.09, 0, w, L * 0.97, 0.34, w * 0.96, L * 0.93, 0, 0.04, paint, MAT_PAINT);
      mb.addTaperedBox(0, baseY + 0.42, 0.03, w * 0.95, L * 0.90, 0.20, w * 0.84, L * 0.78, 0, 0.08, paintShade, MAT_PAINT);
      // Smiling oval front intake
      mb.addBox(0, baseY + 0.19, -L * 0.485, w * 0.48, 0.11, 0.04, pandaBlack, MAT_SOLID);
      // Pop-up round roadster lamps!
      for (const sx of [-1, 1]) {
        mb.addBox(sx * w * 0.31, baseY + 0.62, -L * 0.39, 0.21, 0.14, 0.18, paint, MAT_PAINT);
        mb.addZDisc(sx * w * 0.31, baseY + 0.62, -L * 0.39 - 0.095, 0.07, false, warmHead, MAT_BRIGHT_GLOW);
      }
      // Raked windshield frame + open cockpit interior + twin chrome rollbar hoops!
      mb.addTaperedBox(0, baseY + 0.60, -0.26, w * 0.80, 0.42, 0.38, w * 0.72, 0.12, 0, 0.14, glass, MAT_GLASS);
      mb.addBox(0, baseY + 0.56, 0.18, w * 0.74, 0.08, 0.82, pandaBlack, MAT_SOLID);
      // Seats & Twin Chrome Roll Hoops
      for (const sx of [-0.24, 0.24]) {
        mb.addBox(sx, baseY + 0.68, 0.32, 0.26, 0.28, 0.14, [0.18, 0.15, 0.15], MAT_SOLID);
        mb.addBox(sx, baseY + 0.78, 0.44, 0.22, 0.28, 0.04, silver, MAT_GLASS);
      }
      // Oval roadster taillights
      mb.addZDisc(-w * 0.32, baseY + 0.46, L * 0.465, 0.085, true, tailRed, MAT_GLOW);
      mb.addZDisc( w * 0.32, baseY + 0.46, L * 0.465, 0.085, true, tailRed, MAT_GLOW);
      mb.addBox(w * 0.26, baseY + 0.09, L * 0.48, 0.09, 0.08, 0.10, silver, MAT_GLASS);
      addFourWheels(silver, false);
      break;
    }

    case 's15': {
      // Sleek JDM Turbo Drift Coupe (Akina S15 Spec-R)
      // Aggressive aero side skirts & front drift splitter
      mb.addBox(0, baseY + 0.05, 0, w * 1.01, 0.08, L * 0.99, carbon, MAT_SOLID);
      mb.addTaperedBox(0, baseY + 0.09, 0, w, L * 0.97, 0.36, w * 0.94, L * 0.93, 0, 0.06, paint, MAT_PAINT);
      mb.addTaperedBox(0, baseY + 0.44, 0.06, w * 0.94, L * 0.90, 0.22, w * 0.85, L * 0.80, 0, 0.12, paintShade, MAT_PAINT);
      // Exposed Silver Front-Mount Intercooler (FMIC) in bumper!
      mb.addBox(0, baseY + 0.20, -L * 0.485, w * 0.50, 0.16, 0.05, pandaBlack, MAT_SOLID);
      mb.addBox(0, baseY + 0.20, -L * 0.488, w * 0.40, 0.13, 0.05, silver, MAT_GLASS);
      // Vented carbon hood panel
      mb.addBox(0, baseY + 0.665, -L * 0.24, w * 0.46, 0.02, 0.68, carbon, MAT_SOLID);
      // Sleek coupe greenhouse
      mb.addTaperedBox(0, baseY + 0.64, 0.18, w * 0.82, L * 0.48, 0.44, w * 0.66, L * 0.28, 0, 0.10, glass, MAT_GLASS);
      mb.addBox(0, baseY + 1.08, 0.28, w * 0.64, 0.03, L * 0.26, paint, MAT_PAINT);
      // Swept aggressive projector headlights
      mb.addBox(-w * 0.33, baseY + 0.48, -L * 0.465, 0.28, 0.085, 0.10, xenonHead, MAT_BRIGHT_GLOW);
      mb.addBox( w * 0.33, baseY + 0.48, -L * 0.465, 0.28, 0.085, 0.10, xenonHead, MAT_BRIGHT_GLOW);
      // Aero JDM Drift Wing
      mb.addBox(-w * 0.30, baseY + 0.78, L * 0.43, 0.04, 0.22, 0.16, carbon, MAT_SOLID);
      mb.addBox( w * 0.30, baseY + 0.78, L * 0.43, 0.04, 0.22, 0.16, carbon, MAT_SOLID);
      mb.addBox(0, baseY + 0.90, L * 0.45, w * 0.92, 0.04, 0.22, carbon, MAT_SOLID);
      // Taillights & Burnt-Titanium Angled Cannon Exhaust
      mb.addBox(-w * 0.32, baseY + 0.52, L * 0.472, 0.32, 0.10, 0.05, tailRed, MAT_GLOW);
      mb.addBox( w * 0.32, baseY + 0.52, L * 0.472, 0.32, 0.10, 0.05, tailRed, MAT_GLOW);
      mb.addBox(-w * 0.28, baseY + 0.11, L * 0.495, 0.13, 0.12, 0.16, titaniumTip, MAT_GLASS);
      addFourWheels(bronzeRim, true);
      break;
    }

    case 'rx7_rotary': {
      // Iconic Efini RX-7 FD3S Twin-Rotor JDM Legend!
      mb.addBox(0, baseY + 0.05, 0, w * 0.98, 0.08, L * 0.97, carbon, MAT_SOLID);
      // Ultra-low sculpted wide-haunch rotary body
      mb.addTaperedBox(0, baseY + 0.08, 0, w, L * 0.96, 0.32, w * 0.95, L * 0.92, 0, 0.08, paint, MAT_PAINT);
      // Wide sculpted rear RX-7 fender haunches
      mb.addTaperedBox(0, baseY + 0.26, L * 0.22, w * 1.03, L * 0.42, 0.28, w * 0.90, L * 0.36, 0, 0, paint, MAT_PAINT);
      // Long low sloping rotary nose
      mb.addTaperedBox(0, baseY + 0.38, -0.05, w * 0.92, L * 0.86, 0.20, w * 0.82, L * 0.72, 0, 0.18, paintShade, MAT_PAINT);
      // Teardrop fastback glass canopy + Double-Bubble Roof!
      mb.addTaperedBox(0, baseY + 0.56, 0.22, w * 0.78, L * 0.46, 0.42, w * 0.60, L * 0.25, 0, 0.08, glass, MAT_GLASS);
      mb.addBox(-w * 0.14, baseY + 0.985, 0.26, w * 0.25, 0.045, L * 0.22, paint, MAT_PAINT);
      mb.addBox( w * 0.14, baseY + 0.985, 0.26, w * 0.25, 0.045, L * 0.22, paint, MAT_PAINT);
      // Recessed pop-up covers + sleek glowing RX-7 99-spec bumper combo lights!
      for (const sx of [-1, 1]) {
        mb.addBox(sx * w * 0.30, baseY + 0.49, -L * 0.39, 0.24, 0.03, 0.22, pandaBlack, MAT_SOLID);
        mb.addBox(sx * w * 0.31, baseY + 0.24, -L * 0.475, 0.24, 0.075, 0.05, xenonHead, MAT_BRIGHT_GLOW);
        mb.addBox(sx * w * 0.18, baseY + 0.24, -L * 0.475, 0.09, 0.07, 0.05, amber, MAT_GLOW);
      }
      // Iconic FD3S Curved Hoop Rear Spoiler!
      mb.addBox(-w * 0.38, baseY + 0.68, L * 0.42, 0.05, 0.22, 0.18, paint, MAT_PAINT);
      mb.addBox( w * 0.38, baseY + 0.68, L * 0.42, 0.05, 0.22, 0.18, paint, MAT_PAINT);
      mb.addBox(0, baseY + 0.80, L * 0.43, w * 0.82, 0.05, 0.20, paint, MAT_PAINT);
      // Full-Width Smoked Black Taillight Visor + Glowing Dual Red Rotary Circles!
      mb.addBox(0, baseY + 0.46, L * 0.465, w * 0.88, 0.13, 0.04, pandaBlack, MAT_SOLID);
      for (const sx of [-1, 1]) {
        mb.addZDisc(sx * w * 0.33, baseY + 0.46, L * 0.488, 0.052, true, tailRed, MAT_BRIGHT_GLOW);
        mb.addZDisc(sx * w * 0.22, baseY + 0.46, L * 0.488, 0.048, true, tailRed, MAT_BRIGHT_GLOW);
      }
      // Rotary rear diffuser + Big single cannon muffler
      mb.addBox(w * 0.26, baseY + 0.11, L * 0.485, 0.14, 0.13, 0.16, silver, MAT_GLASS);
      addFourWheels(goldRim, true);
      break;
    }

    case 'r34_gtr': {
      // Godzilla Skyline GT-R R34 — Muscular Box-Flare JDM Icon!
      mb.addBox(0, baseY + 0.06, 0, w * 1.0, 0.10, L * 1.0, carbon, MAT_SOLID);
      // Squared muscular body + aggressive front/rear box fender flares
      mb.addTaperedBox(0, baseY + 0.10, 0, w * 0.98, L * 0.98, 0.42, w * 0.94, L * 0.95, 0, 0.03, paint, MAT_PAINT);
      mb.addBox(0, baseY + 0.28, -L * 0.30, w * 1.03, 0.26, 0.88, paint, MAT_PAINT);
      mb.addBox(0, baseY + 0.30,  L * 0.29, w * 1.04, 0.28, 0.92, paint, MAT_PAINT);
      mb.addTaperedBox(0, baseY + 0.50, 0.02, w * 0.92, L * 0.92, 0.18, w * 0.86, L * 0.86, 0, 0.04, paintShade, MAT_PAINT);
      // Giant Silver RB26 Front-Mount Intercooler + Dark GT-R Grille!
      mb.addBox(0, baseY + 0.21, -L * 0.492, w * 0.54, 0.18, 0.04, silver, MAT_GLASS);
      mb.addBox(0, baseY + 0.46, -L * 0.488, w * 0.42, 0.09, 0.04, pandaBlack, MAT_SOLID);
      // NACA Hood Duct
      mb.addBox(w * 0.16, baseY + 0.685, -L * 0.26, 0.14, 0.02, 0.28, pandaBlack, MAT_SOLID);
      // Upright GT-R Coupe Greenhouse
      mb.addTaperedBox(0, baseY + 0.66, 0.16, w * 0.82, L * 0.47, 0.46, w * 0.70, L * 0.31, 0, 0.06, glass, MAT_GLASS);
      mb.addBox(0, baseY + 1.12, 0.22, w * 0.68, 0.035, L * 0.29, paint, MAT_PAINT);
      // Squared Xenon Headlights
      mb.addBox(-w * 0.33, baseY + 0.48, -L * 0.485, 0.26, 0.10, 0.05, xenonHead, MAT_BRIGHT_GLOW);
      mb.addBox( w * 0.33, baseY + 0.48, -L * 0.485, 0.26, 0.10, 0.05, xenonHead, MAT_BRIGHT_GLOW);
      // Two-Pillar Elevated BNR34 Rear Wing
      mb.addBox(-w * 0.28, baseY + 0.80, L * 0.43, 0.05, 0.24, 0.20, paint, MAT_PAINT);
      mb.addBox( w * 0.28, baseY + 0.80, L * 0.43, 0.05, 0.24, 0.20, paint, MAT_PAINT);
      mb.addBox(0, baseY + 0.92, L * 0.44, w * 0.90, 0.045, 0.22, carbon, MAT_SOLID);
      // SIGNATURE QUAD ROUND GT-R R34 TAILLIGHTS (Outer Large + Inner Small)!
      for (const sx of [-1, 1]) {
        mb.addZDisc(sx * w * 0.35, baseY + 0.50, L * 0.492, 0.082, true, tailRed, MAT_BRIGHT_GLOW);
        mb.addZDisc(sx * w * 0.20, baseY + 0.49, L * 0.492, 0.062, true, tailRed, MAT_BRIGHT_GLOW);
      }
      mb.addBox(-w * 0.28, baseY + 0.12, L * 0.50, 0.13, 0.11, 0.14, titaniumTip, MAT_GLASS);
      mb.addBox( w * 0.28, baseY + 0.12, L * 0.50, 0.13, 0.11, 0.14, titaniumTip, MAT_GLASS);
      addFourWheels(bronzeRim, true);
      break;
    }

    case 'supra_mk4': {
      // Wangan JZA80 Supra MK4 — Flowing Grand Tourer + Iconic Tall Hoop Spoiler!
      mb.addBox(0, baseY + 0.05, 0, w * 0.98, 0.09, L * 0.97, carbon, MAT_SOLID);
      mb.addTaperedBox(0, baseY + 0.09, 0, w, L * 0.97, 0.36, w * 0.95, L * 0.92, 0, 0.07, paint, MAT_PAINT);
      mb.addTaperedBox(0, baseY + 0.44, 0.06, w * 0.93, L * 0.88, 0.20, w * 0.83, L * 0.76, 0, 0.12, paintShade, MAT_PAINT);
      // Wide rounded rear fenders & side brake cooling scoop
      mb.addBox(0, baseY + 0.32, L * 0.26, w * 1.03, 0.28, 0.95, paint, MAT_PAINT);
      mb.addBox(-w * 0.49, baseY + 0.28, 0.65, 0.06, 0.12, 0.28, pandaBlack, MAT_SOLID);
      mb.addBox( w * 0.49, baseY + 0.28, 0.65, 0.06, 0.12, 0.28, pandaBlack, MAT_SOLID);
      // Front intercooler mouth
      mb.addBox(0, baseY + 0.20, -L * 0.482, w * 0.52, 0.16, 0.05, pandaBlack, MAT_SOLID);
      mb.addBox(0, baseY + 0.19, -L * 0.485, w * 0.42, 0.12, 0.05, silver, MAT_GLASS);
      // Flowing GT fastback greenhouse
      mb.addTaperedBox(0, baseY + 0.61, 0.24, w * 0.80, L * 0.46, 0.43, w * 0.63, L * 0.24, 0, 0.08, glass, MAT_GLASS);
      mb.addBox(0, baseY + 1.04, 0.32, w * 0.61, 0.035, L * 0.22, paint, MAT_PAINT);
      // Covered triple-pod Supra headlights
      mb.addBox(-w * 0.31, baseY + 0.48, -L * 0.46, 0.28, 0.095, 0.10, xenonHead, MAT_BRIGHT_GLOW);
      mb.addBox( w * 0.31, baseY + 0.48, -L * 0.46, 0.28, 0.095, 0.10, xenonHead, MAT_BRIGHT_GLOW);
      // ICONIC TALL CURVED SUPRA MK4 HOOP WING!
      mb.addTaperedBox(-w * 0.41, baseY + 0.62, L * 0.42, 0.06, 0.22, 0.36, 0.05, 0.18, 0.05, 0.03, paint, MAT_PAINT);
      mb.addTaperedBox( w * 0.41, baseY + 0.62, L * 0.42, 0.06, 0.22, 0.36, 0.05, 0.18, -0.05, 0.03, paint, MAT_PAINT);
      mb.addBox(0, baseY + 0.98, L * 0.45, w * 0.78, 0.05, 0.19, paint, MAT_PAINT);
      // Dark pod taillights with 4 glowing lenses per side
      mb.addBox(-w * 0.31, baseY + 0.49, L * 0.48, 0.34, 0.11, 0.04, pandaBlack, MAT_SOLID);
      mb.addBox( w * 0.31, baseY + 0.49, L * 0.48, 0.34, 0.11, 0.04, pandaBlack, MAT_SOLID);
      for (const sx of [-1, 1]) {
        mb.addZDisc(sx * w * 0.36, baseY + 0.49, L * 0.502, 0.042, true, tailRed, MAT_BRIGHT_GLOW);
        mb.addZDisc(sx * w * 0.25, baseY + 0.49, L * 0.502, 0.042, true, tailRed, MAT_BRIGHT_GLOW);
      }
      mb.addBox(-w * 0.27, baseY + 0.11, L * 0.50, 0.15, 0.14, 0.16, silver, MAT_GLASS);
      addFourWheels(silver, true);
      break;
    }

    case 'm3_gtr': {
      // Bavaria M3 GTR — Widebody Euro Touring Car!
      mb.addBox(0, baseY + 0.05, 0, w * 1.04, 0.09, L * 1.01, carbon, MAT_SOLID);
      mb.addTaperedBox(0, baseY + 0.09, 0, w * 0.94, L * 0.97, 0.42, w * 0.90, L * 0.94, 0, 0.03, paint, MAT_PAINT);
      // Aggressive Widebody Box Fenders!
      mb.addTaperedBox(0, baseY + 0.10, -L * 0.30, w * 1.05, 0.95, 0.38, w * 0.96, 0.82, 0, 0, paint, MAT_PAINT);
      mb.addTaperedBox(0, baseY + 0.10,  L * 0.29, w * 1.06, 0.98, 0.40, w * 0.96, 0.84, 0, 0, paint, MAT_PAINT);
      mb.addTaperedBox(0, baseY + 0.49, 0.02, w * 0.90, L * 0.90, 0.18, w * 0.84, L * 0.82, 0, 0.06, paintShade, MAT_PAINT);
      // Twin Kidney Grilles on nose!
      mb.addBox(-0.13, baseY + 0.46, -L * 0.488, 0.20, 0.13, 0.04, silver, MAT_GLASS);
      mb.addBox( 0.13, baseY + 0.46, -L * 0.488, 0.20, 0.13, 0.04, silver, MAT_GLASS);
      mb.addBox(-0.13, baseY + 0.46, -L * 0.492, 0.16, 0.09, 0.04, pandaBlack, MAT_SOLID);
      mb.addBox( 0.13, baseY + 0.46, -L * 0.492, 0.16, 0.09, 0.04, pandaBlack, MAT_SOLID);
      // V8 Hood Louvers
      mb.addBox(-0.24, baseY + 0.675, -L * 0.22, 0.18, 0.02, 0.42, carbon, MAT_SOLID);
      mb.addBox( 0.24, baseY + 0.675, -L * 0.22, 0.18, 0.02, 0.42, carbon, MAT_SOLID);
      // Touring coupe cabin
      mb.addTaperedBox(0, baseY + 0.65, 0.14, w * 0.80, L * 0.48, 0.46, w * 0.68, L * 0.30, 0, 0.06, glass, MAT_GLASS);
      mb.addBox(0, baseY + 1.11, 0.20, w * 0.66, 0.035, L * 0.28, carbon, MAT_SOLID);
      // Halo headlights + Motorsport GT Wing + Side-exit exhaust!
      mb.addBox(-w * 0.34, baseY + 0.47, -L * 0.482, 0.26, 0.10, 0.05, xenonHead, MAT_BRIGHT_GLOW);
      mb.addBox( w * 0.34, baseY + 0.47, -L * 0.482, 0.26, 0.10, 0.05, xenonHead, MAT_BRIGHT_GLOW);
      mb.addBox(-w * 0.28, baseY + 0.84, L * 0.44, 0.04, 0.32, 0.18, carbon, MAT_SOLID);
      mb.addBox( w * 0.28, baseY + 0.84, L * 0.44, 0.04, 0.32, 0.18, carbon, MAT_SOLID);
      mb.addBox(0, baseY + 1.00, L * 0.46, w * 1.02, 0.045, 0.26, carbon, MAT_SOLID);
      mb.addBox(-w * 0.33, baseY + 0.52, L * 0.482, 0.30, 0.12, 0.05, tailRed, MAT_GLOW);
      mb.addBox( w * 0.33, baseY + 0.52, L * 0.482, 0.30, 0.12, 0.05, tailRed, MAT_GLOW);
      mb.addBox( w * 0.51, baseY + 0.10, 0.22, 0.08, 0.07, 0.22, silver, MAT_GLASS);
      addFourWheels(silver, true);
      break;
    }

    case 'huracan_v10': {
      // Corsa Huracan V10 — Ultra-Low Cab-Forward Italian Mid-Engine Wedge!
      mb.addBox(0, baseY + 0.04, 0, w * 1.0, 0.07, L * 0.99, carbon, MAT_SOLID);
      // Extreme razor-sharp front wedge!
      mb.addTaperedBox(0, baseY + 0.07, 0, w, L * 0.97, 0.28, w * 0.94, L * 0.90, 0, 0.14, paint, MAT_PAINT);
      mb.addTaperedBox(0, baseY + 0.34, 0.12, w * 0.94, L * 0.84, 0.20, w * 0.84, L * 0.68, 0, 0.20, paintShade, MAT_PAINT);
      // Cab-forward supercar glasshouse
      mb.addTaperedBox(0, baseY + 0.50, -0.10, w * 0.78, L * 0.44, 0.38, w * 0.58, L * 0.22, 0, 0.06, glass, MAT_GLASS);
      mb.addBox(0, baseY + 0.88, -0.04, w * 0.56, 0.03, L * 0.20, paint, MAT_PAINT);
      // Side Carbon Mid-Engine Air Intakes + Slatted Rear V10 Engine Louvers!
      mb.addBox(-w * 0.47, baseY + 0.38, 0.48, 0.08, 0.24, 0.55, carbon, MAT_SOLID);
      mb.addBox( w * 0.47, baseY + 0.38, 0.48, 0.08, 0.24, 0.55, carbon, MAT_SOLID);
      for (let s = 0; s < 4; s++) {
        mb.addBox(0, baseY + 0.62 - s * 0.025, 0.68 + s * 0.24, w * 0.46, 0.025, 0.14, carbon, MAT_SOLID);
      }
      // Sharp Y-LED Headlights & Y-Taillights + High Twin Center Exhausts!
      mb.addBox(-w * 0.34, baseY + 0.34, -L * 0.455, 0.26, 0.055, 0.14, xenonHead, MAT_BRIGHT_GLOW);
      mb.addBox( w * 0.34, baseY + 0.34, -L * 0.455, 0.26, 0.055, 0.14, xenonHead, MAT_BRIGHT_GLOW);
      mb.addBox(-w * 0.32, baseY + 0.48, L * 0.475, 0.34, 0.055, 0.05, tailRed, MAT_BRIGHT_GLOW);
      mb.addBox( w * 0.32, baseY + 0.48, L * 0.475, 0.34, 0.055, 0.05, tailRed, MAT_BRIGHT_GLOW);
      // Performante Forged Wing
      mb.addBox(-w * 0.26, baseY + 0.66, L * 0.43, 0.04, 0.20, 0.16, carbon, MAT_SOLID);
      mb.addBox( w * 0.26, baseY + 0.66, L * 0.43, 0.04, 0.20, 0.16, carbon, MAT_SOLID);
      mb.addBox(0, baseY + 0.76, L * 0.45, w * 0.92, 0.04, 0.22, carbon, MAT_SOLID);
      mb.addBox(-0.14, baseY + 0.34, L * 0.485, 0.10, 0.09, 0.08, titaniumTip, MAT_GLASS);
      mb.addBox( 0.14, baseY + 0.34, L * 0.485, 0.10, 0.09, 0.08, titaniumTip, MAT_GLASS);
      addFourWheels(gunmetalRim, true);
      break;
    }

    case 'shiden_v12': {
      // Shiden V12 Hyper — Le Mans Prototype Hypercar with Venturi Pontoons & Shark Fin!
      mb.addBox(0, baseY + 0.04, 0, w * 1.0, 0.06, L * 1.0, carbon, MAT_SOLID);
      // Narrow central monocoque fuselage
      mb.addTaperedBox(0, baseY + 0.07, 0.05, w * 0.56, L * 0.94, 0.36, w * 0.48, L * 0.82, 0, 0.08, paint, MAT_PAINT);
      // Separate Sculpted Left & Right Aero Wheel-Arch Pontoons!
      for (const sx of [-1, 1]) {
        mb.addTaperedBox(sx * w * 0.34, baseY + 0.07, -L * 0.28, w * 0.31, 1.35, 0.42, w * 0.24, 1.05, 0, 0.08, paint, MAT_PAINT);
        mb.addTaperedBox(sx * w * 0.34, baseY + 0.07,  L * 0.25, w * 0.32, 1.55, 0.45, w * 0.25, 1.25, 0, 0.06, paint, MAT_PAINT);
        // Side aero bridge connecting front & rear pontoons
        mb.addBox(sx * w * 0.38, baseY + 0.24, 0, w * 0.22, 0.18, 1.45, paintShade, MAT_PAINT);
        // Cyan LED Fang DRLs on front pontoons
        mb.addBox(sx * w * 0.36, baseY + 0.36, -L * 0.46, 0.06, 0.16, 0.18, [0.15, 0.95, 1.0], MAT_BRIGHT_GLOW);
      }
      // Fighter-Jet Teardrop Glass Canopy!
      mb.addTaperedBox(0, baseY + 0.40, -0.12, w * 0.50, L * 0.42, 0.40, w * 0.34, L * 0.20, 0, 0.06, glass, MAT_GLASS);
      // LMP Dorsal Carbon Shark Fin + Full-Width Active Wing!
      mb.addBox(0, baseY + 0.68, 0.92, 0.035, 0.34, 1.45, carbon, MAT_SOLID);
      mb.addBox(-w * 0.46, baseY + 0.65, L * 0.44, 0.04, 0.36, 0.34, carbon, MAT_SOLID);
      mb.addBox( w * 0.46, baseY + 0.65, L * 0.44, 0.04, 0.36, 0.34, carbon, MAT_SOLID);
      mb.addBox(0, baseY + 0.82, L * 0.45, w * 0.96, 0.04, 0.28, paint, MAT_PAINT);
      // Full-Width Crimson Laser Rear Light Blade!
      mb.addBox(0, baseY + 0.44, L * 0.485, w * 0.94, 0.055, 0.05, tailRed, MAT_BRIGHT_GLOW);
      addFourWheels(goldRim, true);
      break;
    }

    case 'bike_r6': {
      buildMotorcycleWithRider(goldRim, silver, false, false, false);
      break;
    }
    case 'bike_panigale': {
      buildMotorcycleWithRider(gunmetalRim, silver, true, false, false);
      break;
    }
    case 'bike_hayabusa': {
      buildMotorcycleWithRider(goldRim, carbon, false, true, true);
      break;
    }
    case 'bike_h2r': {
      buildMotorcycleWithRider([0.20, 0.85, 0.32], [0.18, 0.88, 0.32], true, false, false);
      break;
    }
  }

  return mb.build();
}

/** First-Person Cockpit Mesh (dashboard, A-pillars, roofline, side mirrors, painted hood nose) */
export function createCockpitGeometry(): GeometryBuffer {
  const mb = new MeshBuilder();
  const dashDark: ColorRGB = [0.08, 0.09, 0.11];
  const dashTrim: ColorRGB = [0.15, 0.17, 0.21];
  const pillarCol: ColorRGB = [0.10, 0.11, 0.14];
  const gaugeGlow: ColorRGB = [0.0, 0.88, 1.0];
  const shiftGlow: ColorRGB = [1.0, 0.28, 0.42];
  const mirrorGlass: ColorRGB = [0.22, 0.30, 0.40];
  const whitePaint: ColorRGB = [1.0, 1.0, 1.0];

  mb.addTaperedBox(0, -0.44, -1.68, 1.66, 1.35, 0.13, 1.38, 1.25, 0, -0.05, whitePaint, MAT_PAINT);
  mb.addBox(-0.46, -0.30, -1.62, 0.12, 0.03, 1.15, [0.92, 0.92, 0.94], MAT_PAINT);
  mb.addBox( 0.46, -0.30, -1.62, 0.12, 0.03, 1.15, [0.92, 0.92, 0.94], MAT_PAINT);

  mb.addTaperedBox(0, -0.55, -0.82, 1.72, 0.62, 0.25, 1.62, 0.48, 0, -0.04, dashDark, MAT_SOLID);
  mb.addTaperedBox(-0.36, -0.31, -0.78, 0.46, 0.28, 0.11, 0.38, 0.22, 0, 0.02, dashTrim, MAT_SOLID);
  mb.addBox(-0.36, -0.26, -0.66, 0.30, 0.065, 0.02, gaugeGlow, MAT_BRIGHT_GLOW);
  mb.addBox(-0.36, -0.215, -0.658, 0.20, 0.016, 0.02, shiftGlow, MAT_BRIGHT_GLOW);

  mb.addBox(0.05, -0.30, -0.68, 0.26, 0.12, 0.03, dashTrim, MAT_SOLID);
  mb.addBox(0.05, -0.30, -0.662, 0.22, 0.09, 0.015, [0.12, 0.72, 0.95], MAT_GLOW);

  mb.addTaperedBox(-0.82, -0.32, -0.92, 0.085, 0.12, 0.74, 0.07, 0.10, 0.11, 0.42, pillarCol, MAT_SOLID);
  mb.addTaperedBox( 0.82, -0.32, -0.92, 0.085, 0.12, 0.74, 0.07, 0.10, -0.11, 0.42, pillarCol, MAT_SOLID);

  mb.addBox(0, 0.42, -0.50, 1.52, 0.08, 0.22, pillarCol, MAT_SOLID);
  mb.addBox(0, 0.31, -0.58, 0.26, 0.065, 0.03, dashTrim, MAT_SOLID);
  mb.addBox(0, 0.31, -0.562, 0.24, 0.052, 0.01, mirrorGlass, MAT_GLASS);

  mb.addBox(-0.96, -0.18, -0.88, 0.18, 0.10, 0.12, whitePaint, MAT_PAINT);
  mb.addBox(-0.96, -0.18, -0.818, 0.15, 0.075, 0.01, mirrorGlass, MAT_GLASS);
  mb.addBox( 0.96, -0.18, -0.88, 0.18, 0.10, 0.12, whitePaint, MAT_PAINT);
  mb.addBox( 0.96, -0.18, -0.818, 0.15, 0.075, 0.01, mirrorGlass, MAT_GLASS);

  return mb.build();
}

export function createSteeringWheelGeometry(): GeometryBuffer {
  const mb = new MeshBuilder();
  const leather: ColorRGB = [0.11, 0.12, 0.15];
  const metal: ColorRGB = [0.62, 0.66, 0.72];
  const stripe: ColorRGB = [0.0, 0.90, 1.0];
  const r = 0.145;
  const segs = 24;

  for (let i = 0; i < segs; i++) {
    const a = ((i + 0.5) / segs) * Math.PI * 2;
    const mx = Math.cos(a) * r;
    const my = Math.sin(a) * r;
    const fy = my < -r * 0.78 ? -r * 0.78 : my;
    const isTopCenter = i === 5 || i === 6;
    mb.addBox(
      mx, fy, 0,
      0.024, 0.024, 0.022,
      isTopCenter ? stripe : leather,
      isTopCenter ? MAT_GLOW : MAT_SOLID
    );
  }
  mb.addBox(0, -0.01, 0, 0.072, 0.065, 0.028, leather, MAT_SOLID);
  mb.addBox(-0.075, -0.01, 0, 0.10, 0.018, 0.016, metal, MAT_GLASS);
  mb.addBox( 0.075, -0.01, 0, 0.10, 0.018, 0.016, metal, MAT_GLASS);
  mb.addBox(0, -0.065, 0, 0.020, 0.09, 0.016, metal, MAT_GLASS);
  return mb.build();
}

export function createWiperBladeGeometry(): GeometryBuffer {
  const mb = new MeshBuilder();
  mb.addBox(0, 0.24, 0, 0.018, 0.48, 0.018, [0.08, 0.09, 0.11], MAT_SOLID);
  mb.addBox(0, 0.30, 0.008, 0.028, 0.34, 0.012, [0.16, 0.18, 0.22], MAT_SOLID);
  return mb.build();
}

/**
 * 3D Ejected Driver / Rider Ragdoll Mesh (centered on torso/pelvis center-of-mass for tumbling).
 * Tinted via MAT_PAINT so helmet, shoulder armor, and racing stripes match the crashed vehicle!
 */
export function createEjectedDriverGeometry(): GeometryBuffer {
  const mb = new MeshBuilder();
  const whitePaint: ColorRGB = [1.0, 1.0, 1.0];
  const suitDark: ColorRGB = [0.12, 0.13, 0.17];
  const suitTrim: ColorRGB = [0.22, 0.24, 0.30];
  const bootCarbon: ColorRGB = [0.08, 0.09, 0.11];
  const visorMirror: ColorRGB = [0.06, 0.19, 0.30];

  // Pelvis & Belt
  mb.addBox(0, -0.08, 0, 0.32, 0.16, 0.22, suitDark, MAT_SOLID);
  mb.addBox(0, 0.01, 0, 0.33, 0.045, 0.23, whitePaint, MAT_PAINT);

  // Armored Racing Torso + Aero Back Hump + Chest Livery Stripe
  mb.addTaperedBox(0, 0.03, 0, 0.34, 0.22, 0.42, 0.38, 0.24, 0, 0, suitDark, MAT_SOLID);
  mb.addBox(0, 0.25, -0.115, 0.16, 0.34, 0.03, whitePaint, MAT_PAINT);
  mb.addTaperedBox(0, 0.16, 0.13, 0.20, 0.12, 0.24, 0.14, 0.08, 0, 0.02, whitePaint, MAT_PAINT);

  // Neck Collar + Full-Face Aero Racing Helmet + Reflective Visor
  mb.addBox(0, 0.48, -0.01, 0.16, 0.07, 0.16, suitTrim, MAT_SOLID);
  mb.addTaperedBox(0, 0.51, -0.01, 0.25, 0.28, 0.25, 0.21, 0.24, 0, -0.02, whitePaint, MAT_PAINT);
  mb.addBox(0, 0.63, -0.145, 0.21, 0.095, 0.04, visorMirror, MAT_GLASS);

  // Outstretched Flailing Arms (angled outward & forward for unmistakable 3D tumbling silhouette)
  for (const sx of [-1, 1]) {
    // Painted Shoulder Armor Cap
    mb.addBox(sx * 0.23, 0.40, 0, 0.12, 0.11, 0.13, whitePaint, MAT_PAINT);
    // Upper arm angled outward
    mb.addTaperedBox(sx * 0.32, 0.36, -0.03, 0.10, 0.10, 0.22, 0.09, 0.09, sx * 0.16, -0.08, suitDark, MAT_SOLID);
    // Forearm + gauntlet glove angled forward/up
    mb.addTaperedBox(sx * 0.47, 0.54, -0.11, 0.09, 0.09, 0.22, 0.08, 0.08, sx * 0.09, -0.12, whitePaint, MAT_PAINT);
    mb.addBox(sx * 0.56, 0.76, -0.23, 0.09, 0.10, 0.10, bootCarbon, MAT_SOLID);

    // Spread Thigh + Slightly Bent Lower Leg + Knee Slider + Racing Boot
    mb.addTaperedBox(sx * 0.13, -0.42, -0.04, 0.13, 0.14, 0.30, 0.14, 0.15, -sx * 0.05, 0.04, suitDark, MAT_SOLID);
    mb.addBox(sx * 0.18, -0.43, -0.10, 0.04, 0.09, 0.08, whitePaint, MAT_PAINT);
    mb.addTaperedBox(sx * 0.17, -0.74, 0.04, 0.11, 0.12, 0.32, 0.12, 0.13, -sx * 0.03, -0.08, suitTrim, MAT_SOLID);
    mb.addBox(sx * 0.18, -0.78, -0.02, 0.11, 0.11, 0.24, bootCarbon, MAT_SOLID);
  }

  return mb.build();
}

/** First-Person Motorcycle Rider View (Nose Cowl, Smoked Bubble Windscreen, Mirrors & TFT Shift Dash!) */
export function createBikeCockpitGeometry(): GeometryBuffer {
  const mb = new MeshBuilder();
  const whitePaint: ColorRGB = [1.0, 1.0, 1.0];
  const carbon: ColorRGB = [0.11, 0.12, 0.15];
  const glass: ColorRGB = [0.08, 0.16, 0.25];
  const mirrorGlass: ColorRGB = [0.20, 0.30, 0.42];
  const tftGlow: ColorRGB = [0.05, 0.92, 1.0];
  const shiftLed: ColorRGB = [1.0, 0.22, 0.42];

  // Painted front fairing nose + fuel tank crown below rider's chin
  mb.addTaperedBox(0, -0.46, -0.76, 0.48, 0.56, 0.16, 0.34, 0.42, 0, -0.06, whitePaint, MAT_PAINT);
  mb.addTaperedBox(0, -0.44, -0.34, 0.34, 0.32, 0.12, 0.26, 0.24, 0, 0.02, whitePaint, MAT_PAINT);

  // Smoked racing bubble windscreen
  mb.addTaperedBox(0, -0.30, -0.82, 0.40, 0.24, 0.22, 0.28, 0.14, 0, 0.08, glass, MAT_GLASS);

  // Carbon instrument stay + Full-color MotoGP TFT Digital Dash & Shift Lights
  mb.addBox(0, -0.31, -0.70, 0.22, 0.12, 0.04, carbon, MAT_SOLID);
  mb.addBox(0, -0.30, -0.675, 0.19, 0.085, 0.015, tftGlow, MAT_BRIGHT_GLOW);
  mb.addBox(0, -0.248, -0.674, 0.16, 0.014, 0.015, shiftLed, MAT_BRIGHT_GLOW);

  // Fairing-mounted aero mirrors
  for (const sx of [-1, 1]) {
    mb.addBox(sx * 0.38, -0.22, -0.76, 0.14, 0.065, 0.08, whitePaint, MAT_PAINT);
    mb.addBox(sx * 0.38, -0.22, -0.718, 0.11, 0.048, 0.01, mirrorGlass, MAT_GLASS);
  }

  return mb.build();
}

/** First-Person Motorcycle Clip-On Handlebars, Gold Fork Tops, Brake Reservoir & Rider Gloves! */
export function createBikeHandlebarsGeometry(): GeometryBuffer {
  const mb = new MeshBuilder();
  const metal: ColorRGB = [0.68, 0.72, 0.78];
  const goldFork: ColorRGB = [0.88, 0.70, 0.22];
  const gripDark: ColorRGB = [0.10, 0.11, 0.14];
  const gloveCol: ColorRGB = [0.16, 0.18, 0.22];

  // Triple-clamp yoke + center steering stem nut + gold fork caps
  mb.addBox(0, 0, 0, 0.26, 0.03, 0.07, metal, MAT_GLASS);
  mb.addBox(-0.11, 0.018, 0, 0.045, 0.025, 0.045, goldFork, MAT_GLASS);
  mb.addBox( 0.11, 0.018, 0, 0.045, 0.025, 0.045, goldFork, MAT_GLASS);

  // Left & Right angled clip-on bars + levers + rider gauntlets + front brake fluid reservoir cup!
  for (const sx of [-1, 1]) {
    mb.addBox(sx * 0.22, -0.015, 0.04, 0.20, 0.024, 0.024, gripDark, MAT_SOLID);
    mb.addBox(sx * 0.24, -0.015, -0.02, 0.14, 0.012, 0.018, metal, MAT_GLASS);
    mb.addBox(sx * 0.23, -0.01, 0.05, 0.095, 0.055, 0.085, gloveCol, MAT_SOLID);
  }
  mb.addBox(0.16, 0.045, -0.01, 0.032, 0.042, 0.032, [0.90, 0.85, 0.55], MAT_GLASS);

  return mb.build();
}

export type TrafficMeshKind =
  | 'compact' | 'sedan' | 'coupe' | 'suv'
  | 'van' | 'box_truck' | 'semi_truck' | 'bus';

export function createTrafficVehicleGeometry(kind: TrafficMeshKind): GeometryBuffer {
  const mb = new MeshBuilder();
  const paint: ColorRGB = [1.0, 1.0, 1.0];
  const dark: ColorRGB = [0.14, 0.15, 0.17];
  const glass: ColorRGB = [0.11, 0.16, 0.23];
  const headCol: ColorRGB = [1.0, 0.96, 0.86];
  const tailCol: ColorRGB = [0.95, 0.12, 0.16];

  if (kind === 'box_truck') {
    mb.addBox(0, 0.35, 0, 2.35, 0.25, 7.3, dark, MAT_SOLID);
    mb.addTaperedBox(0, 0.45, -2.55, 2.28, 2.0, 1.75, 2.12, 1.72, 0, 0.12, paint, MAT_PAINT);
    mb.addBox(0, 1.75, -2.68, 2.05, 0.72, 1.48, glass, MAT_GLASS);
    mb.addBox(0, 1.92, 1.05, 2.44, 2.75, 5.10, [0.92, 0.93, 0.95], MAT_SOLID);
    mb.addBox(0, 2.25, 1.05, 2.46, 0.42, 5.05, paint, MAT_PAINT);
    mb.addBox(-0.82, 0.78, -3.57, 0.36, 0.16, 0.06, headCol, MAT_BRIGHT_GLOW);
    mb.addBox( 0.82, 0.78, -3.57, 0.36, 0.16, 0.06, headCol, MAT_BRIGHT_GLOW);
    mb.addBox(-0.92, 0.75, 3.62, 0.38, 0.16, 0.06, tailCol, MAT_GLOW);
    mb.addBox( 0.92, 0.75, 3.62, 0.38, 0.16, 0.06, tailCol, MAT_GLOW);
    mb.addWheel(-1.08, 0.44, -2.45, 0.44, 0.28);
    mb.addWheel( 1.08, 0.44, -2.45, 0.44, 0.28);
    mb.addWheel(-1.08, 0.44, 2.15, 0.44, 0.32);
    mb.addWheel( 1.08, 0.44, 2.15, 0.44, 0.32);
    return mb.build();
  }

  if (kind === 'semi_truck') {
    mb.addBox(0, 0.40, 0, 2.40, 0.26, 12.2, dark, MAT_SOLID);
    mb.addTaperedBox(0, 0.50, -4.55, 2.42, 3.1, 1.35, 2.30, 2.9, 0, 0.1, paint, MAT_PAINT);
    mb.addTaperedBox(0, 1.80, -4.15, 2.30, 1.9, 1.55, 2.12, 1.5, 0, 0.15, paint, MAT_PAINT);
    mb.addBox(0, 2.25, -4.45, 2.15, 0.68, 1.35, glass, MAT_GLASS);
    mb.addBox(0, 2.20, 1.55, 2.54, 3.05, 8.90, [0.88, 0.90, 0.93], MAT_SOLID);
    mb.addBox(0, 2.35, 1.55, 2.56, 0.50, 8.85, paint, MAT_PAINT);
    mb.addBox(-0.88, 0.88, -6.12, 0.38, 0.18, 0.06, headCol, MAT_BRIGHT_GLOW);
    mb.addBox( 0.88, 0.88, -6.12, 0.38, 0.18, 0.06, headCol, MAT_BRIGHT_GLOW);
    mb.addBox(-0.96, 0.85, 6.02, 0.42, 0.18, 0.06, tailCol, MAT_GLOW);
    mb.addBox( 0.96, 0.85, 6.02, 0.42, 0.18, 0.06, tailCol, MAT_GLOW);
    for (const wz of [-5.0, -2.9, 3.8, 5.0]) {
      mb.addWheel(-1.14, 0.48, wz, 0.48, 0.30);
      mb.addWheel( 1.14, 0.48, wz, 0.48, 0.30);
    }
    return mb.build();
  }

  if (kind === 'bus') {
    mb.addTaperedBox(0, 0.35, 0, 2.52, 11.0, 2.95, 2.42, 10.7, 0, 0.10, paint, MAT_PAINT);
    mb.addBox(0, 2.22, -0.1, 2.48, 0.92, 10.55, glass, MAT_GLASS);
    mb.addBox(-0.88, 0.82, -5.52, 0.40, 0.18, 0.06, headCol, MAT_BRIGHT_GLOW);
    mb.addBox( 0.88, 0.82, -5.52, 0.40, 0.18, 0.06, headCol, MAT_BRIGHT_GLOW);
    mb.addBox(-0.92, 0.92, 5.52, 0.40, 0.22, 0.06, tailCol, MAT_GLOW);
    mb.addBox( 0.92, 0.92, 5.52, 0.40, 0.22, 0.06, tailCol, MAT_GLOW);
    mb.addWheel(-1.14, 0.46, -3.55, 0.46, 0.30);
    mb.addWheel( 1.14, 0.46, -3.55, 0.46, 0.30);
    mb.addWheel(-1.14, 0.46,  3.35, 0.46, 0.30);
    mb.addWheel( 1.14, 0.46,  3.35, 0.46, 0.30);
    return mb.build();
  }

  const cfg = {
    compact: { w: 1.78, L: 3.95, bodyH: 0.68, cabH: 0.56, cabL: 2.35, cabZ: 0.22, wr: 0.31 },
    sedan:   { w: 1.88, L: 4.65, bodyH: 0.70, cabH: 0.54, cabL: 2.45, cabZ: 0.12, wr: 0.33 },
    coupe:   { w: 1.94, L: 4.50, bodyH: 0.64, cabH: 0.48, cabL: 2.15, cabZ: 0.18, wr: 0.33 },
    suv:     { w: 2.06, L: 4.88, bodyH: 0.84, cabH: 0.66, cabL: 3.25, cabZ: 0.35, wr: 0.38 },
    van:     { w: 2.10, L: 5.35, bodyH: 0.96, cabH: 0.88, cabL: 4.25, cabZ: 0.25, wr: 0.36 },
  }[kind];

  const baseY = cfg.wr * 0.5;
  mb.addBox(0, baseY + 0.06, 0, cfg.w * 0.96, 0.12, cfg.L * 0.96, dark, MAT_SOLID);
  mb.addTaperedBox(
    0, baseY + 0.10, 0,
    cfg.w, cfg.L * 0.97,
    cfg.bodyH,
    cfg.w * 0.92, cfg.L * 0.91,
    0, 0.08,
    paint, MAT_PAINT
  );
  mb.addTaperedBox(
    0, baseY + cfg.bodyH + 0.06, cfg.cabZ,
    cfg.w * 0.86, cfg.cabL,
    cfg.cabH,
    cfg.w * 0.72, cfg.cabL * (kind === 'van' || kind === 'suv' ? 0.84 : 0.64),
    0, 0.10,
    glass, MAT_GLASS
  );
  mb.addBox(
    0, baseY + cfg.bodyH + cfg.cabH + 0.07, cfg.cabZ + 0.10,
    cfg.w * 0.70, 0.04, cfg.cabL * (kind === 'van' || kind === 'suv' ? 0.80 : 0.60),
    paint, MAT_PAINT
  );

  const ly = baseY + cfg.bodyH * 0.62;
  mb.addBox(-cfg.w * 0.33, ly, -cfg.L * 0.485, cfg.w * 0.22, 0.11, 0.06, headCol, MAT_BRIGHT_GLOW);
  mb.addBox( cfg.w * 0.33, ly, -cfg.L * 0.485, cfg.w * 0.22, 0.11, 0.06, headCol, MAT_BRIGHT_GLOW);
  mb.addBox(-cfg.w * 0.33, ly + 0.04, cfg.L * 0.485, cfg.w * 0.24, 0.12, 0.06, tailCol, MAT_GLOW);
  mb.addBox( cfg.w * 0.33, ly + 0.04, cfg.L * 0.485, cfg.w * 0.24, 0.12, 0.06, tailCol, MAT_GLOW);

  const wx = cfg.w * 0.45;
  mb.addWheel(-wx, cfg.wr, -cfg.L * 0.31, cfg.wr, 0.22);
  mb.addWheel( wx, cfg.wr, -cfg.L * 0.31, cfg.wr, 0.22);
  mb.addWheel(-wx, cfg.wr,  cfg.L * 0.31, cfg.wr, 0.22);
  mb.addWheel( wx, cfg.wr,  cfg.L * 0.31, cfg.wr, 0.22);

  return mb.build();
}

export function createUnitGlowBox(): GeometryBuffer {
  const mb = new MeshBuilder();
  mb.addBox(0, 0, 0, 1, 1, 1, [1, 1, 1], MAT_BRIGHT_GLOW);
  return mb.build();
}

export function createDropShadowGeometry(): GeometryBuffer {
  const mb = new MeshBuilder();
  mb.addQuad(
    [-0.5, 0.02, -0.5],
    [-0.5, 0.02,  0.5],
    [ 0.5, 0.02,  0.5],
    [ 0.5, 0.02, -0.5],
    [0.03, 0.03, 0.05],
    MAT_SOLID
  );
  return mb.build();
}

export type PropMeshKind =
  | 'sakura_tree'
  | 'pine_tree'
  | 'street_lamp'
  | 'skyscraper'
  | 'mountain_peak'
  | 'volcano_cone'
  | 'basalt_spire'
  | 'kelp_coral'
  | 'ice_spire'
  | 'solar_tower'
  | 'orbital_rocket'
  | 'floating_obelisk'
  | 'neon_palm'
  | 'chrome_pyramid'
  | 'giant_sequoia'
  | 'lunar_biodome'
  | 'wangan_gantry'
  | 'torii_arch'
  | 'holo_ring_arch'
  | 'canyon_rock_arch'
  | 'suspension_arch'
  | 'marble_temple_arch'
  | 'lunar_truss_arch'
  | 'finish_arch';

/** Horizontal bounding radius (meters) of each roadside prop for road-overlap prevention! */
export const PROP_CLEARANCE_RADIUS: Record<PropMeshKind, number> = {
  sakura_tree: 4.5,
  pine_tree: 4.0,
  street_lamp: 1.5,
  skyscraper: 13.0,
  mountain_peak: 32.0,
  volcano_cone: 36.0,
  basalt_spire: 8.5,
  kelp_coral: 5.5,
  ice_spire: 9.5,
  solar_tower: 10.0,
  orbital_rocket: 14.0,
  floating_obelisk: 9.0,
  neon_palm: 4.5,
  chrome_pyramid: 24.0,
  giant_sequoia: 10.5,
  lunar_biodome: 18.0,
  wangan_gantry: 0,
  torii_arch: 0,
  holo_ring_arch: 0,
  canyon_rock_arch: 0,
  suspension_arch: 0,
  marble_temple_arch: 0,
  lunar_truss_arch: 0,
  finish_arch: 0,
};

export function createPropGeometry(kind: PropMeshKind): GeometryBuffer {
  const mb = new MeshBuilder();

  switch (kind) {
    case 'sakura_tree': {
      mb.addVerticalCone(0, 0, 0, 0.42, 0.24, 3.2, 6, [0.28, 0.18, 0.16]);
      mb.addTaperedBox(0, 2.8, 0, 4.4, 4.4, 2.4, 3.2, 3.2, 0, 0, [1.0, 0.68, 0.80], MAT_SSS);
      mb.addTaperedBox(-0.6, 4.6, 0.4, 3.1, 3.1, 2.0, 1.5, 1.5, 0, 0, [1.0, 0.82, 0.90], MAT_SSS);
      mb.addBox(0.7, 4.2, -0.5, 2.2, 1.6, 2.2, [0.98, 0.56, 0.72], MAT_SSS);
      break;
    }
    case 'pine_tree': {
      mb.addVerticalCone(0, 0, 0, 0.38, 0.24, 2.6, 6, [0.30, 0.20, 0.14]);
      mb.addVerticalCone(0, 2.0, 0, 2.6, 0.4, 4.2, 6, [0.10, 0.34, 0.20], MAT_SSS);
      mb.addVerticalCone(0, 4.6, 0, 2.0, 0.2, 3.8, 6, [0.13, 0.40, 0.23], MAT_SSS);
      mb.addVerticalCone(0, 7.0, 0, 1.3, 0.0, 3.2, 6, [0.16, 0.46, 0.26], MAT_SSS);
      break;
    }
    case 'street_lamp': {
      mb.addBox(0, 4.4, 0, 0.18, 8.8, 0.18, [0.32, 0.35, 0.40]);
      mb.addBox(-1.2, 8.7, 0, 2.5, 0.14, 0.16, [0.32, 0.35, 0.40]);
      mb.addBox(-2.1, 8.58, 0, 0.78, 0.12, 0.32, [1.0, 0.88, 0.62], MAT_BRIGHT_GLOW);
      break;
    }
    case 'skyscraper': {
      mb.addBox(0, 28, 0, 13, 56, 13, [0.09, 0.11, 0.18]);
      for (let h = 6; h <= 50; h += 5.5) {
        mb.addBox(0, h, -6.55, 11.0, 0.75, 0.1, [0.95, 0.82, 0.48], MAT_GLOW);
        mb.addBox(-6.55, h + 2, 0, 0.1, 0.75, 11.0, [0.18, 0.86, 1.0], MAT_GLOW);
        mb.addBox( 6.55, h + 2, 0, 0.1, 0.75, 11.0, [1.0, 0.25, 0.65], MAT_GLOW);
      }
      mb.addBox(0, 56.4, 0, 13.4, 0.6, 13.4, [1.0, 0.20, 0.45], MAT_BRIGHT_GLOW);
      break;
    }
    case 'mountain_peak': {
      // Mt. Fuji / Alpine snow-crowned mountain peak
      mb.addVerticalCone(0, -2, 0, 26, 7.5, 34, 8, [0.24, 0.28, 0.40]);
      mb.addVerticalCone(0, 30, 0, 8.2, 2.6, 12, 8, [0.94, 0.96, 1.0], MAT_SSS);
      break;
    }
    case 'volcano_cone': {
      // Towering Active Volcano with Glowing Lava Crater & Magma Veins!
      mb.addVerticalCone(0, -2, 0, 30, 8.5, 38, 8, [0.14, 0.09, 0.08]);
      mb.addVerticalCone(0, 35.5, 0, 8.6, 6.2, 2.5, 8, [1.0, 0.35, 0.04], MAT_BRIGHT_GLOW);
      mb.addBox(0, 18, -14, 1.8, 28, 1.8, [1.0, 0.42, 0.05], MAT_GLOW);
      break;
    }
    case 'basalt_spire': {
      mb.addVerticalCone(0, -1, 0, 5.2, 0.6, 22, 5, [0.16, 0.12, 0.13]);
      mb.addVerticalCone(2.6, -1, 1.2, 3.4, 0.3, 14, 5, [0.20, 0.14, 0.14]);
      mb.addBox(0, 4.5, -2.4, 0.5, 8.0, 0.5, [1.0, 0.45, 0.05], MAT_BRIGHT_GLOW);
      break;
    }
    case 'kelp_coral': {
      // Deep-sea bioluminescent & translucent coral + giant kelp fronds outside the underwater glass tube
      mb.addBox(0, 7.5, 0, 0.6, 15.0, 0.6, [0.06, 0.76, 0.60], MAT_SSS);
      mb.addBox(-1.4, 5.5, 0.5, 1.8, 11.0, 0.5, [0.10, 0.88, 0.70], MAT_SSS);
      mb.addVerticalCone(1.6, 0, -0.8, 2.8, 0.6, 6.5, 6, [1.0, 0.28, 0.68], MAT_BRIGHT_GLOW);
      break;
    }
    case 'ice_spire': {
      // Translucent crystalline glacier monolith with internal cyan subsurface scattering
      mb.addVerticalCone(0, -1, 0, 6.5, 0.4, 26, 5, [0.58, 0.86, 0.98], MAT_ICE_SSS);
      mb.addVerticalCone(-3.0, -1, 1.5, 4.0, 0.2, 16, 5, [0.74, 0.93, 1.0], MAT_ICE_SSS);
      break;
    }
    case 'solar_tower': {
      // Desert Concentrated-Solar Power Tower with blazing golden beacon!
      mb.addVerticalCone(0, 0, 0, 3.6, 1.8, 34, 8, [0.78, 0.74, 0.68]);
      mb.addBox(0, 36.5, 0, 4.2, 5.2, 4.2, [1.0, 0.92, 0.58], MAT_BRIGHT_GLOW);
      break;
    }
    case 'orbital_rocket': {
      // 58-meter Multi-Stage Orbital Rocket + Launch Umbilical Gantry!
      mb.addVerticalCone(0, 2, 0, 3.2, 3.2, 38, 10, [0.92, 0.94, 0.97]);
      mb.addVerticalCone(0, 16, 0, 3.25, 3.25, 6, 10, [0.12, 0.14, 0.18]);
      mb.addVerticalCone(0, 40, 0, 3.2, 0.1, 12, 10, [0.95, 0.96, 0.98]);
      // Side boosters
      mb.addVerticalCone(-4.1, 2, 0, 1.4, 1.4, 24, 8, [0.90, 0.92, 0.95]);
      mb.addVerticalCone( 4.1, 2, 0, 1.4, 1.4, 24, 8, [0.90, 0.92, 0.95]);
      // Glowing pre-launch ignition plume underneath!
      mb.addVerticalCone(0, -1, 0, 4.8, 2.2, 3.5, 8, [1.0, 0.62, 0.15], MAT_BRIGHT_GLOW);
      // Steel Umbilical Tower beside rocket
      mb.addBox(7.2, 24, 0, 3.2, 48, 3.2, [0.42, 0.24, 0.18]);
      mb.addBox(3.6, 34, 0, 5.2, 1.2, 1.4, [0.48, 0.28, 0.20]);
      break;
    }
    case 'wangan_gantry': {
      // Authentic Overhead Japanese Shuto Expressway Green Sign Gantry (pillars at x = ±0.50 -> outside both barriers!)
      mb.addBox(-0.50, 3.8, 0, 0.036, 12.6, 0.45, [0.52, 0.56, 0.62]);
      mb.addBox( 0.50, 3.8, 0, 0.036, 12.6, 0.45, [0.52, 0.56, 0.62]);
      mb.addBox(0, 8.8, 0, 1.06, 0.40, 0.45, [0.52, 0.56, 0.62]);
      // Glowing Emerald-Green Japanese Expressway Sign Boards
      mb.addBox(-0.22, 8.8, -0.28, 0.34, 1.55, 0.08, [0.04, 0.52, 0.28], MAT_GLOW);
      mb.addBox( 0.22, 8.8, -0.28, 0.34, 1.55, 0.08, [0.04, 0.52, 0.28], MAT_GLOW);
      mb.addBox(-0.22, 8.9, -0.33, 0.26, 0.22, 0.03, [0.95, 0.98, 0.96], MAT_BRIGHT_GLOW);
      mb.addBox( 0.22, 8.9, -0.33, 0.26, 0.22, 0.03, [0.95, 0.98, 0.96], MAT_BRIGHT_GLOW);
      break;
    }
    case 'torii_arch': {
      // Traditional Vermilion-Red Shinto Torii Gate Spanning Cleanly From Left Roadside to Right Roadside!
      // Pillars anchored at x = -0.50 and +0.50 (strictly outside left & right barriers when scaled by archSpanWidth!)
      const vermilion: ColorRGB = [0.89, 0.16, 0.11];
      const blackCap: ColorRGB = [0.09, 0.09, 0.12];
      const goldTrim: ColorRGB = [1.0, 0.80, 0.24];
      // Grounded black stone daiishi plinths outside left & right shoulders
      mb.addBox(-0.50, -0.8, 0, 0.072, 3.8, 1.05, blackCap);
      mb.addBox( 0.50, -0.8, 0, 0.072, 3.8, 1.05, blackCap);
      // Tall vermilion pillars spanning up from y = 0.8 to y = 10.4
      mb.addBox(-0.50, 5.6, 0, 0.048, 9.8, 0.78, vermilion);
      mb.addBox( 0.50, 5.6, 0, 0.048, 9.8, 0.78, vermilion);
      // Lower tie-beam (nuki) + central vertical tablet (gakuzuka)
      mb.addBox(0, 8.5, 0, 1.16, 0.48, 0.56, vermilion);
      mb.addBox(0, 9.35, 0, 0.045, 1.35, 0.62, blackCap);
      mb.addBox(0, 9.35, -0.33, 0.032, 0.95, 0.05, goldTrim, MAT_GLOW);
      // Sweeping upper kasagi lintel + black cap with upturned Shinto eaves!
      mb.addBox(0, 10.2, 0, 1.26, 0.56, 0.86, vermilion);
      mb.addBox(0, 10.62, 0, 1.32, 0.32, 0.96, blackCap);
      mb.addBox(-0.63, 10.82, 0, 0.09, 0.28, 0.98, blackCap);
      mb.addBox( 0.63, 10.82, 0, 0.09, 0.28, 0.98, blackCap);
      // Warm Shinto lanterns hanging high overhead beneath the crossbeam
      mb.addBox(-0.32, 7.95, 0, 0.04, 0.55, 0.45, [1.0, 0.78, 0.35], MAT_BRIGHT_GLOW);
      mb.addBox( 0.32, 7.95, 0, 0.04, 0.55, 0.45, [1.0, 0.78, 0.35], MAT_BRIGHT_GLOW);
      break;
    }
    case 'holo_ring_arch': {
      // Giant Futuristic 180-deg Glowing Energy Ring Portal from x = -0.50 to +0.50!
      const segs = 12;
      for (let i = 0; i <= segs; i++) {
        const a = (i / segs) * Math.PI;
        const cx = Math.cos(a) * 0.50;
        const cy = Math.sin(a) * 10.5;
        const col: ColorRGB = i % 2 === 0 ? [0.0, 0.95, 1.0] : [1.0, 0.18, 0.75];
        mb.addBox(cx, cy, 0, 0.06, 1.8, 0.75, col, MAT_BRIGHT_GLOW);
      }
      break;
    }
    case 'canyon_rock_arch': {
      // Natural Monumental Red-Sandstone Stone Arch Spanning Across Canyon Highway!
      const redRock: ColorRGB = [0.76, 0.32, 0.18];
      const warmRock: ColorRGB = [0.86, 0.44, 0.24];
      mb.addTaperedBox(-0.56, -2.5, 0, 0.18, 4.5, 13.0, 0.14, 3.6, 0.06, 0, redRock);
      mb.addTaperedBox( 0.56, -2.5, 0, 0.18, 4.5, 13.0, 0.14, 3.6, -0.06, 0, redRock);
      mb.addTaperedBox(0, 10.0, 0, 1.26, 3.6, 2.8, 1.04, 2.8, 0, 0, warmRock);
      break;
    }
    case 'suspension_arch': {
      const steel: ColorRGB = [0.76, 0.82, 0.90];
      mb.addBox(-0.50, 9.5, 0, 0.055, 25.0, 1.4, steel);
      mb.addBox( 0.50, 9.5, 0, 0.055, 25.0, 1.4, steel);
      mb.addBox(0, 11.5, 0, 1.06, 0.9, 1.2, steel);
      mb.addBox(0, 19.5, 0, 1.06, 0.9, 1.2, steel);
      mb.addBox(0, 11.0, -0.65, 0.90, 0.22, 0.15, [0.20, 0.95, 0.85], MAT_BRIGHT_GLOW);
      break;
    }
    case 'floating_obelisk': {
      // Levitating Celestial Marble Island + Glowing Gold Crystal Monolith!
      mb.addVerticalCone(0, 3.0, 0, 0.3, 6.5, 6.0, 6, [0.88, 0.86, 0.82]);
      mb.addBox(0, 9.4, 0, 11.5, 0.9, 11.5, [0.95, 0.94, 0.90]);
      mb.addVerticalCone(0, 10.0, 0, 2.2, 0.8, 18.0, 4, [0.96, 0.95, 0.92]);
      mb.addVerticalCone(0, 28.0, 0, 0.9, 0.0, 4.5, 4, [1.0, 0.82, 0.24], MAT_BRIGHT_GLOW);
      mb.addBox(0, 18.0, 0, 4.8, 0.35, 4.8, [1.0, 0.84, 0.28], MAT_BRIGHT_GLOW);
      break;
    }
    case 'marble_temple_arch': {
      // Classical Fluted Marble Colonnade + Golden Celestial Halo spanning Sky-Ruins!
      const marble: ColorRGB = [0.95, 0.94, 0.90];
      const gold: ColorRGB = [1.0, 0.82, 0.24];
      mb.addBox(-0.50, 4.2, 0, 0.055, 13.6, 1.1, marble, MAT_SSS);
      mb.addBox( 0.50, 4.2, 0, 0.055, 13.6, 1.1, marble, MAT_SSS);
      mb.addBox(0, 11.2, 0, 1.14, 0.85, 1.3, marble, MAT_SSS);
      mb.addTaperedBox(0, 11.6, 0, 1.18, 1.4, 2.2, 0.08, 1.2, 0, 0, marble, MAT_SSS);
      mb.addBox(0, 11.55, -0.68, 1.08, 0.22, 0.08, gold, MAT_BRIGHT_GLOW);
      break;
    }
    case 'neon_palm': {
      // Glowing OutRun Laser-Wireframe Palm Tree!
      mb.addVerticalCone(0, 0, 0, 0.36, 0.20, 8.8, 6, [1.0, 0.12, 0.68], MAT_GLOW);
      for (let i = 0; i < 6; i++) {
        const a = (i / 6) * Math.PI * 2;
        const dx = Math.cos(a) * 2.9;
        const dz = Math.sin(a) * 2.9;
        mb.addTri([0, 9.0, 0], [dx - dz * 0.24, 7.4, dz + dx * 0.24], [dx + dz * 0.24, 7.4, dz - dx * 0.24], [0.0, 0.96, 1.0], MAT_BRIGHT_GLOW);
      }
      break;
    }
    case 'chrome_pyramid': {
      // Colossal Mirrored Synthwave Pyramid with Glowing Magenta Apex!
      mb.addVerticalCone(0, -1, 0, 22.0, 2.8, 28.0, 4, [0.12, 0.08, 0.24], MAT_GLASS);
      mb.addVerticalCone(0, 27.0, 0, 2.9, 0.0, 5.5, 4, [1.0, 0.14, 0.75], MAT_BRIGHT_GLOW);
      break;
    }
    case 'giant_sequoia': {
      // Towering 52m Giant Redwood Trunk + Lush High Forest Canopy!
      mb.addVerticalCone(0, -3, 0, 4.4, 2.6, 36.0, 8, [0.44, 0.20, 0.12]);
      mb.addVerticalCone(0, 26.0, 0, 9.5, 3.2, 14.0, 7, [0.09, 0.36, 0.16], MAT_SSS);
      mb.addVerticalCone(0, 36.0, 0, 7.2, 1.2, 12.0, 7, [0.13, 0.44, 0.19], MAT_SSS);
      mb.addVerticalCone(0, 45.0, 0, 4.2, 0.0, 8.5, 7, [0.18, 0.52, 0.22], MAT_SSS);
      break;
    }
    case 'lunar_biodome': {
      // Moonbase Geodesic Habitat Biodome + Glowing Cyan Observation Ring + Solar Wing!
      mb.addVerticalCone(0, -1, 0, 14.0, 10.5, 5.5, 10, [0.72, 0.75, 0.80]);
      mb.addVerticalCone(0, 4.5, 0, 10.5, 2.5, 5.5, 10, [0.18, 0.55, 0.78], MAT_GLASS);
      mb.addVerticalCone(0, 3.8, 0, 11.2, 11.2, 0.7, 10, [0.15, 0.95, 1.0], MAT_BRIGHT_GLOW);
      mb.addBox(12.0, 3.5, 0, 7.0, 0.25, 4.2, [0.12, 0.26, 0.62], MAT_GLASS);
      break;
    }
    case 'lunar_truss_arch': {
      // Spaceframe Moonbase Solar/Comm Archway!
      const alloy: ColorRGB = [0.78, 0.81, 0.86];
      mb.addBox(-0.50, 4.0, 0, 0.045, 12.8, 0.8, alloy);
      mb.addBox( 0.50, 4.0, 0, 0.045, 12.8, 0.8, alloy);
      mb.addBox(0, 10.0, 0, 1.08, 0.65, 0.9, alloy);
      mb.addBox(0, 9.6, -0.48, 0.94, 0.16, 0.08, [0.20, 0.88, 1.0], MAT_BRIGHT_GLOW);
      break;
    }
    case 'finish_arch': {
      mb.addBox(-0.50, 3.8, 0, 0.045, 12.4, 0.9, [0.18, 0.20, 0.25]);
      mb.addBox( 0.50, 3.8, 0, 0.045, 12.4, 0.9, [0.18, 0.20, 0.25]);
      mb.addBox(0, 9.5, 0, 1.08, 1.3, 0.95, [0.12, 0.14, 0.18]);
      for (let c = -4; c <= 4; c++) {
        const isWhite = (c & 1) === 0;
        mb.addBox(
          c * 0.098, 9.5, -0.50,
          0.092, 0.88, 0.06,
          isWhite ? [1.0, 1.0, 1.0] : [0.10, 0.95, 0.55],
          MAT_BRIGHT_GLOW
        );
      }
      break;
    }
  }

  return mb.build();
}
