/**
 * Seamless Procedural Noise & PBR Material Texture Synthesizer (Zero External Assets).
 * Generates tileable, mipmapped WebGL2 textures at startup:
 *   1. `pbrDetailTex` (RGBA8, 256x256, REPEAT + trilinear mipmaps):
 *      - R: 5-octave periodic Perlin-FBM procedural noise [0..1]
 *      - G: Dual-scale periodic Worley/Voronoi cellular & caustic basis [0..1]
 *      - B: Microsurface Roughness map [0..1]
 *      - A: Multi-direction horizon-sampled Cavity Ambient Occlusion (AO) map [0..1]
 *   2. `normalMapTex` (RGBA8, 256x256, REPEAT + trilinear mipmaps):
 *      - RGB: Sobel tangent-space surface normal map (nx, ny, nz) * 0.5 + 0.5
 *      - A: High-frequency metallic flake & optical caustic phase channel [0..1]
 *   3. Safe 1x1 fallback textures (`dummyShadowTex` for sampler2DShadow, `dummyBlackTex` for planar FBO)
 */

export interface ProceduralPbrTextures {
  normalMapTex: WebGLTexture;
  pbrDetailTex: WebGLTexture;
  dummyShadowTex: WebGLTexture;
  dummyBlackTex: WebGLTexture;
  resolution: number;
}

const TEX_SIZE = 256;

function hash2i(ix: number, iy: number, seed: number): number {
  let h = (ix * 374761393 + iy * 668265263 + seed * 1442695041) | 0;
  h = (h ^ (h >>> 13)) | 0;
  h = Math.imul(h, 1274126177);
  return ((h ^ (h >>> 16)) >>> 0) / 4294967296;
}

function fade(t: number): number {
  return t * t * t * (t * (t * 6 - 15) + 10);
}

function lerpNum(a: number, b: number, t: number): number {
  return a + (b - a) * t;
}

/** Seamless toroidal 2D gradient Perlin noise over integer `period` */
function perlinPeriodic(u: number, v: number, period: number, seed: number): number {
  const x = u * period;
  const y = v * period;
  const x0 = Math.floor(x);
  const y0 = Math.floor(y);
  const fx = x - x0;
  const fy = y - y0;

  const ix0 = ((x0 % period) + period) % period;
  const iy0 = ((y0 % period) + period) % period;
  const ix1 = (ix0 + 1) % period;
  const iy1 = (iy0 + 1) % period;

  const gradDot = (gxIdx: number, gyIdx: number, dx: number, dy: number): number => {
    const angle = hash2i(gxIdx, gyIdx, seed) * Math.PI * 2.0;
    return Math.cos(angle) * dx + Math.sin(angle) * dy;
  };

  const n00 = gradDot(ix0, iy0, fx, fy);
  const n10 = gradDot(ix1, iy0, fx - 1.0, fy);
  const n01 = gradDot(ix0, iy1, fx, fy - 1.0);
  const n11 = gradDot(ix1, iy1, fx - 1.0, fy - 1.0);

  const sx = fade(fx);
  const sy = fade(fy);
  return lerpNum(lerpNum(n00, n10, sx), lerpNum(n01, n11, sx), sy);
}

/** Multi-octave seamless periodic Fractional Brownian Motion mapped to [0..1] */
function fbmPeriodic(u: number, v: number, basePeriod: number, octaves: number, seed: number): number {
  let sum = 0.0;
  let amp = 0.5;
  let norm = 0.0;
  let freq = basePeriod;
  for (let i = 0; i < octaves; i++) {
    sum += perlinPeriodic(u, v, freq, seed + i * 97) * amp;
    norm += amp;
    amp *= 0.5;
    freq *= 2;
  }
  const vNorm = sum / Math.max(1e-5, norm);
  return Math.max(0.0, Math.min(1.0, vNorm * 0.85 + 0.5));
}

/** Seamless toroidal Worley / Voronoi cellular F1 & F2 distances */
function worleyPeriodic(u: number, v: number, cells: number, seed: number): { f1: number; edge: number } {
  const px = u * cells;
  const py = v * cells;
  const cx = Math.floor(px);
  const cy = Math.floor(py);

  let d1 = 99.0;
  let d2 = 99.0;

  for (let oy = -1; oy <= 1; oy++) {
    for (let ox = -1; ox <= 1; ox++) {
      const nx = cx + ox;
      const ny = cy + oy;
      const wx = ((nx % cells) + cells) % cells;
      const wy = ((ny % cells) + cells) % cells;

      const jx = hash2i(wx, wy, seed);
      const jy = hash2i(wx, wy, seed + 313);
      const dx = (nx + 0.12 + jx * 0.76) - px;
      const dy = (ny + 0.12 + jy * 0.76) - py;
      const dist = Math.hypot(dx, dy);
      if (dist < d1) {
        d2 = d1;
        d1 = dist;
      } else if (dist < d2) {
        d2 = dist;
      }
    }
  }

  return {
    f1: Math.min(1.0, d1),
    edge: Math.min(1.0, d2 - d1),
  };
}

let cachedData: {
  pbrBytes: Uint8Array;
  normalBytes: Uint8Array;
} | null = null;

function ensureCpuTextureData(): { pbrBytes: Uint8Array; normalBytes: Uint8Array } {
  if (cachedData) return cachedData;

  const N = TEX_SIZE;
  const heightField = new Float32Array(N * N);
  const fbmField = new Float32Array(N * N);
  const cellField = new Float32Array(N * N);
  const causticField = new Float32Array(N * N);
  const roughField = new Float32Array(N * N);

  for (let y = 0; y < N; y++) {
    const v = y / N;
    for (let x = 0; x < N; x++) {
      const u = x / N;
      const idx = y * N + x;

      const macroFbm = fbmPeriodic(u, v, 4, 5, 101);
      const fineFbm = fbmPeriodic(u, v, 16, 4, 509);
      const cellCoarse = worleyPeriodic(u, v, 12, 911);
      const cellFine = worleyPeriodic(u, v, 28, 1607);

      // Aggregate stone / surface relief heightfield
      const pebble = Math.max(0.0, 1.0 - cellFine.f1 * 1.15);
      const crack = Math.min(1.0, cellCoarse.edge * 2.4);
      const h = macroFbm * 0.42 + fineFbm * 0.28 + pebble * 0.20 + crack * 0.10;

      heightField[idx] = h;
      fbmField[idx] = macroFbm;
      cellField[idx] = Math.max(0.0, Math.min(1.0, pebble * 0.62 + (1.0 - cellCoarse.f1) * 0.38));

      // Optical water-caustic ridge focus: sharp bright filaments along Voronoi bisectors!
      const cA = Math.pow(Math.max(0.0, 1.0 - cellCoarse.edge * 1.65), 3.4);
      const cB = Math.pow(Math.max(0.0, 1.0 - cellFine.edge * 1.85), 3.0);
      causticField[idx] = Math.max(0.0, Math.min(1.0, cA * 0.68 + cB * 0.48));

      // Spatially varying microsurface Roughness Map:
      // Raised aggregate tops are polished smoother (~0.24); recessed pores & cracks are rougher (~0.82)
      const baseRough = 0.78 - pebble * 0.34 - (macroFbm - 0.5) * 0.22 + (1.0 - crack) * 0.16 + (fineFbm - 0.5) * 0.18;
      roughField[idx] = Math.max(0.08, Math.min(0.96, baseRough));
    }
  }

  const pbrBytes = new Uint8Array(N * N * 4);
  const normalBytes = new Uint8Array(N * N * 4);
  const mask = N - 1;

  // 8-direction unit offsets for multi-radius horizon-based Ambient Occlusion
  const dirs: readonly [number, number][] = [
    [1, 0], [-1, 0], [0, 1], [0, -1],
    [1, 1], [-1, 1], [1, -1], [-1, -1],
  ];

  for (let y = 0; y < N; y++) {
    for (let x = 0; x < N; x++) {
      const idx = y * N + x;
      const hCenter = heightField[idx];

      // 1. Sobel 3x3 periodic derivative for crisp Tangent-Space Normal Map
      const tl = heightField[((y - 1) & mask) * N + ((x - 1) & mask)];
      const tc = heightField[((y - 1) & mask) * N + x];
      const tr = heightField[((y - 1) & mask) * N + ((x + 1) & mask)];
      const ml = heightField[y * N + ((x - 1) & mask)];
      const mr = heightField[y * N + ((x + 1) & mask)];
      const bl = heightField[((y + 1) & mask) * N + ((x - 1) & mask)];
      const bc = heightField[((y + 1) & mask) * N + x];
      const br = heightField[((y + 1) & mask) * N + ((x + 1) & mask)];

      const dX = (tr + 2.0 * mr + br) - (tl + 2.0 * ml + bl);
      const dY = (bl + 2.0 * bc + br) - (tl + 2.0 * tc + tr);
      const bumpStrength = 2.65;
      let nx = -dX * bumpStrength;
      let ny = -dY * bumpStrength;
      let nz = 1.0;
      const nLen = Math.hypot(nx, ny, nz) || 1.0;
      nx /= nLen;
      ny /= nLen;
      nz /= nLen;

      // 2. Multi-radius 8-direction Horizon Cavity Ambient Occlusion Map
      let occ = 0.0;
      for (let d = 0; d < dirs.length; d++) {
        const dx = dirs[d][0];
        const dy = dirs[d][1];
        const invDist1 = 1.0 / Math.hypot(dx, dy);
        let maxSlope = 0.0;
        for (let step = 1; step <= 4; step++) {
          const sx = (x + dx * step) & mask;
          const sy = (y + dy * step) & mask;
          const dh = heightField[sy * N + sx] - hCenter;
          if (dh > 0.0) {
            const slope = (dh * 6.8 * invDist1) / step;
            if (slope > maxSlope) maxSlope = slope;
          }
        }
        occ += maxSlope / Math.sqrt(1.0 + maxSlope * maxSlope);
      }
      const ao = Math.max(0.24, Math.min(1.0, 1.0 - (occ / dirs.length) * 0.88));

      const o = idx * 4;
      pbrBytes[o + 0] = Math.round(fbmField[idx] * 255);
      pbrBytes[o + 1] = Math.round(cellField[idx] * 255);
      pbrBytes[o + 2] = Math.round(roughField[idx] * 255);
      pbrBytes[o + 3] = Math.round(ao * 255);

      normalBytes[o + 0] = Math.round((nx * 0.5 + 0.5) * 255);
      normalBytes[o + 1] = Math.round((ny * 0.5 + 0.5) * 255);
      normalBytes[o + 2] = Math.round((nz * 0.5 + 0.5) * 255);
      normalBytes[o + 3] = Math.round(causticField[idx] * 255);
    }
  }

  cachedData = { pbrBytes, normalBytes };
  return cachedData;
}

export function createProceduralPbrTextures(gl: WebGL2RenderingContext): ProceduralPbrTextures {
  const { pbrBytes, normalBytes } = ensureCpuTextureData();
  const anisoExt =
    gl.getExtension('EXT_texture_filter_anisotropic') ||
    gl.getExtension('WEBKIT_EXT_texture_filter_anisotropic');
  const maxAniso = anisoExt
    ? Math.min(8, gl.getParameter(anisoExt.MAX_TEXTURE_MAX_ANISOTROPY_EXT) as number)
    : 1;

  const uploadRepeatTex = (bytes: Uint8Array): WebGLTexture => {
    const tex = gl.createTexture()!;
    gl.bindTexture(gl.TEXTURE_2D, tex);
    gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA8, TEX_SIZE, TEX_SIZE, 0, gl.RGBA, gl.UNSIGNED_BYTE, bytes);
    gl.generateMipmap(gl.TEXTURE_2D);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.REPEAT);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.REPEAT);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR_MIPMAP_LINEAR);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR);
    if (anisoExt && maxAniso > 1) {
      gl.texParameterf(gl.TEXTURE_2D, anisoExt.TEXTURE_MAX_ANISOTROPY_EXT, maxAniso);
    }
    gl.bindTexture(gl.TEXTURE_2D, null);
    return tex;
  };

  const normalMapTex = uploadRepeatTex(normalBytes);
  const pbrDetailTex = uploadRepeatTex(pbrBytes);

  // 1x1 depth=1.0 shadow compare fallback texture (always lit = 1.0 when shadows disabled)
  const dummyShadowTex = gl.createTexture()!;
  gl.bindTexture(gl.TEXTURE_2D, dummyShadowTex);
  gl.texImage2D(
    gl.TEXTURE_2D,
    0,
    gl.DEPTH_COMPONENT24,
    1,
    1,
    0,
    gl.DEPTH_COMPONENT,
    gl.UNSIGNED_INT,
    new Uint32Array([0xffffffff])
  );
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_BASE_LEVEL, 0);
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAX_LEVEL, 0);
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR);
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR);
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE);
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_COMPARE_MODE, gl.COMPARE_REF_TO_TEXTURE);
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_COMPARE_FUNC, gl.LEQUAL);
  gl.bindTexture(gl.TEXTURE_2D, null);

  // 1x1 black color fallback texture (bound during planar reflection render to prevent FBO feedback loops)
  const dummyBlackTex = gl.createTexture()!;
  gl.bindTexture(gl.TEXTURE_2D, dummyBlackTex);
  gl.texImage2D(
    gl.TEXTURE_2D,
    0,
    gl.RGBA8,
    1,
    1,
    0,
    gl.RGBA,
    gl.UNSIGNED_BYTE,
    new Uint8Array([0, 0, 0, 255])
  );
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR);
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR);
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE);
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
  gl.bindTexture(gl.TEXTURE_2D, null);

  return {
    normalMapTex,
    pbrDetailTex,
    dummyShadowTex,
    dummyBlackTex,
    resolution: TEX_SIZE,
  };
}
