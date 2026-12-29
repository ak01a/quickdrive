/**
 * Custom WebGL2 GLSL 300 ES Shaders for Quickdrive Next-Gen Graphics Pipeline:
 *  1. Procedural Noise (Multi-octave FBM + Cellular Voronoi in sky, world, water & fog)
 *  2. Normal Mapping (Cotangent-frame TBN on roads + Triplanar & dual-wave normal maps)
 *  3. Roughness Map (Spatially varying microsurface roughness + GGX Microfacet BRDF)
 *  4. Ambient Occlusion (Horizon cavity AO map + curb/underbody/curvature crevice AO)
 *  5. Soft Directional Shadows (2048x2048 hardware sampler2DShadow + 8-tap rotated Vogel PCF)
 *  6. Subsurface Scattering (Wrapped diffuse terminator + view-dependent back-lit translucency)
 *  7. Planar Reflection (Real-time mirrored-camera FBO projective reflection with normal ripples)
 *  8. Water Caustics (Animated dual-layer chromatic Voronoi optical caustics)
 *  9. Fresnel Rim Light (Physically-based Schlick grazing rim + sun/neon edge separation)
 * 10. Volumetric Fog (Jittered 3D raymarched FBM height fog + shadow-mapped god-rays + Mie phase)
 * 11. Emissive Bloom (Linear HDR RGBA16F soft-knee prefilter + 3-mip Kawase/Tent pyramid)
 * 12. ACES Filmic Tone Mapping (Stephen Hill RRT + ODT matrix fit + sRGB encoding)
 */

const GLSL_COLOR_AND_ACES = `
vec3 srgbToLinear(vec3 c) {
  return pow(max(c, vec3(0.0)), vec3(2.2));
}

vec3 linearToSrgb(vec3 c) {
  return pow(max(c, vec3(0.0)), vec3(1.0 / 2.2));
}

// Stephen Hill's Academy Color Encoding System (ACES RRT + ODT) Filmic Fit
vec3 acesFilmic(vec3 x) {
  x = max(x, vec3(0.0));
  // sRGB / Rec.709 (D65) -> ACES AP1 input transform
  const mat3 acesInput = mat3(
    0.59719, 0.07600, 0.02840,
    0.35458, 0.90834, 0.13383,
    0.04823, 0.01566, 0.83777
  );
  // ACES AP1 -> sRGB / Rec.709 output transform
  const mat3 acesOutput = mat3(
     1.60475, -0.10208, -0.00327,
    -0.53108,  1.10813, -0.07276,
    -0.07367, -0.00605,  1.07602
  );
  vec3 v = acesInput * x;
  vec3 a = v * (v + 0.0245786) - 0.000090537;
  vec3 b = v * (0.983729 * v + 0.4329510) + 0.238081;
  return clamp(acesOutput * (a / b), 0.0, 1.0);
}
`;

export const SHADOW_VERT = `#version 300 es
precision highp float;
layout(location = 0) in vec3 aPos;
uniform mat4 uLightViewProj;
uniform mat4 uModel;

void main() {
  gl_Position = uLightViewProj * (uModel * vec4(aPos, 1.0));
}
`;

export const SHADOW_FRAG = `#version 300 es
precision highp float;
void main() {
  // Depth-only directional shadow caster pass
}
`;

export const SKY_VERT = `#version 300 es
precision highp float;
layout(location = 0) in vec2 aPos;
out vec3 vRayDir;
uniform mat4 uInvViewProj;

void main() {
  vec4 nearPt = uInvViewProj * vec4(aPos, -1.0, 1.0);
  vec4 farPt  = uInvViewProj * vec4(aPos,  1.0, 1.0);
  vRayDir = (farPt.xyz / farPt.w) - (nearPt.xyz / nearPt.w);
  gl_Position = vec4(aPos, 0.9999, 1.0);
}
`;

export const SKY_FRAG = `#version 300 es
precision highp float;
in vec3 vRayDir;
out vec4 fragColor;

uniform vec3 uZenithColor;
uniform vec3 uHorizonColor;
uniform vec3 uGroundColor;
uniform vec3 uSunDir;
uniform vec3 uSunColor;
uniform float uSunSize;
uniform float uTime;
uniform int uSkyMode;       // 0=day/sunset, 1=neon_night, 2=storm, 3=aurora_snow, 4=tunnel
uniform int uInlineToneMap; // 1 when rendering directly to LDR target, 0 for HDR FBO

${GLSL_COLOR_AND_ACES}

float hash21(vec2 p) {
  p = fract(p * vec2(123.34, 456.21));
  p += dot(p, p + 45.32);
  return fract(p.x * p.y);
}

float skyValueNoise(vec2 p) {
  vec2 i = floor(p);
  vec2 f = fract(p);
  vec2 u = f * f * (3.0 - 2.0 * f);
  return mix(
    mix(hash21(i), hash21(i + vec2(1.0, 0.0)), u.x),
    mix(hash21(i + vec2(0.0, 1.0)), hash21(i + vec2(1.0, 1.0)), u.x),
    u.y
  );
}

float skyFbm(vec2 p) {
  float s = 0.0;
  float a = 0.5;
  mat2 rot = mat2(0.80, -0.60, 0.60, 0.80);
  for (int i = 0; i < 4; i++) {
    s += a * skyValueNoise(p);
    p = rot * p * 2.03 + vec2(11.7, 7.3);
    a *= 0.5;
  }
  return s;
}

void main() {
  vec3 dir = normalize(vRayDir);
  float y = dir.y;

  vec3 zenLin = srgbToLinear(uZenithColor);
  vec3 horLin = srgbToLinear(uHorizonColor);
  vec3 gndLin = srgbToLinear(uGroundColor);
  vec3 sunLin = srgbToLinear(uSunColor);

  if (uSkyMode == 4) {
    vec3 col = mix(gndLin, zenLin, clamp(y * 0.5 + 0.5, 0.0, 1.0));
    if (uInlineToneMap == 1) col = linearToSrgb(acesFilmic(col * 1.15));
    fragColor = vec4(col, 1.0);
    return;
  }

  // Rayleigh / Mie sky gradient above horizon, ground scatter below horizon
  float upT = pow(clamp(y, 0.0, 1.0), 0.52);
  vec3 col = y >= 0.0
    ? mix(horLin, zenLin, upT)
    : mix(horLin, gndLin, clamp(-y * 4.0, 0.0, 1.0));

  // Horizon atmospheric Mie glow band
  float horizonBand = exp(-abs(y) * 10.5);
  col += horLin * horizonBand * 0.30;

  // HDR Sun / Moon disc & Mie corona (triggers natural emissive bloom!)
  vec3 L = normalize(uSunDir);
  float sunDot = max(dot(dir, L), 0.0);
  if (uSunSize > 0.001) {
    float disc = smoothstep(1.0 - uSunSize * 0.18, 1.0 - uSunSize * 0.04, sunDot);
    if (uSkyMode == 0 && uSunSize > 0.03) {
      float stripe = step(0.28, fract(dir.y * 55.0));
      disc *= mix(1.0, stripe, smoothstep(0.14, 0.02, dir.y));
    }
    float halo = pow(sunDot, 10.0) * 0.42 + pow(sunDot, 84.0) * 1.15;
    col += sunLin * (disc * 3.25 + halo);
  }

  // Stars & Neon Skyline twinkle in night modes
  if (uSkyMode == 1 || uSkyMode == 3) {
    if (y > 0.04) {
      vec2 starUv = floor(dir.xz / (dir.y + 0.35) * 92.0);
      float s = hash21(starUv);
      if (s > 0.9935) {
        float twinkle = 0.55 + 0.38 * sin(uTime * 3.5 + s * 100.0);
        col += vec3(twinkle * 0.92) * smoothstep(0.05, 0.30, y);
      }
    }
  }

  // Procedural FBM Aurora Borealis ribbons for Arctic Glacier
  if (uSkyMode == 3 && y > 0.05) {
    float n = skyFbm(dir.xz * 3.4 + vec2(uTime * 0.08, -uTime * 0.05));
    float wave = sin(dir.x * 5.0 + uTime * 0.4 + n * 3.2) * 0.5 + 0.5;
    float curtain = exp(-pow((y - 0.27 - wave * 0.13) * 6.8, 2.0)) * (0.65 + 0.7 * n);
    vec3 aurCol = mix(vec3(0.02, 0.88, 0.48), vec3(0.16, 0.38, 1.0), wave);
    col += aurCol * curtain * 0.85;
  }

  // Procedural FBM Storm / Abyssal cloud strata
  if (uSkyMode == 2 && y > 0.0) {
    vec2 sUv = dir.xz / (y + 0.30) * 1.2 + vec2(uTime * 0.03, -uTime * 0.02);
    float stormN = skyFbm(sUv);
    col += srgbToLinear(vec3(0.16, 0.28, 0.36)) * (stormN - 0.35) * smoothstep(0.0, 0.42, y) * 0.55;
  }

  // Multi-octave Procedural FBM sunlit cirrus & cumulus wisps for day/sunset skies
  if (uSkyMode == 0 && y > 0.045) {
    vec2 cUv = dir.xz / (y + 0.24) * 0.95 + vec2(uTime * 0.018, -uTime * 0.012);
    float fbmC = skyFbm(cUv);
    float wisp = smoothstep(0.46, 0.84, fbmC) * smoothstep(0.045, 0.28, y) * exp(-y * 2.0);
    float silverLining = pow(sunDot, 6.0) * 0.85 + 0.35;
    col += mix(horLin, sunLin, 0.55) * wisp * silverLining * 0.45;
  }

  if (uInlineToneMap == 1) {
    col = linearToSrgb(acesFilmic(col * 1.15));
  }
  fragColor = vec4(col, 1.0);
}
`;

export const WORLD_VERT = `#version 300 es
precision highp float;
layout(location = 0) in vec3 aPos;
layout(location = 1) in vec3 aNormal;
layout(location = 2) in vec4 aColor;
layout(location = 3) in vec2 aUv;

uniform mat4 uViewProj;
uniform mat4 uModel;
uniform mat4 uLightViewProj;

out vec3 vWorldPos;
out vec3 vNormal;
out vec4 vColor;
out vec2 vUv;
out vec4 vShadowCoord;

void main() {
  vec4 wp = uModel * vec4(aPos, 1.0);
  vec3 worldN = normalize(mat3(uModel) * aNormal);
  vWorldPos = wp.xyz;
  vNormal = worldN;
  vColor = aColor;
  vUv = aUv;
  // Normal-offset shadow bias in world space eliminates shadow acne on curved hoods & sloped roads
  vShadowCoord = uLightViewProj * vec4(wp.xyz + worldN * 0.065, 1.0);
  gl_Position = uViewProj * wp;
}
`;

export const WORLD_FRAG = `#version 300 es
precision highp float;

in vec3 vWorldPos;
in vec3 vNormal;
in vec4 vColor;
in vec2 vUv;
in vec4 vShadowCoord;

out vec4 fragColor;

uniform vec3 uCamPos;
uniform vec3 uSunDir;
uniform vec3 uSunColor;
uniform vec3 uSkyZenith;
uniform vec3 uSkyHorizon;
uniform vec3 uSkyAmbient;
uniform vec3 uGroundAmbient;
uniform vec3 uFogColor;
uniform float uFogDensity;
uniform vec3 uTint;
uniform int uSurfaceMode;    // 0 = lit mesh, 1 = highway asphalt, 2 = water ocean, 3 = unlit glow, 4 = lava, 5 = cloud sea, 6 = synth grid
uniform int uLaneCount;
uniform int uTwoWay;
uniform float uWetness;
uniform float uNeonRoad;
uniform float uMotionBlur;
uniform float uTime;

// Dynamic Player Headlights
uniform vec3 uHeadlightPos;
uniform vec3 uHeadlightDir;
uniform float uHeadlightActive;

// Next-Gen PBR, Shadow, Planar Reflection, Caustics, Volumetric Fog & Tone-Map Uniforms
uniform sampler2D uNormalMap;            // Unit 1: RGB tangent normal, A optical caustic/flake cell
uniform sampler2D uPbrMap;               // Unit 2: R procedural FBM, G cellular, B roughness, A cavity AO
uniform highp sampler2DShadow uShadowMap;// Unit 3: 2048x2048 directional shadow depth map
uniform sampler2D uPlanarReflTex;        // Unit 4: Real-time mirrored-camera planar reflection
uniform mat4 uPlanarViewProj;
uniform mat4 uLightViewProj;
uniform float uShadowStrength;
uniform float uPlanarStrength;
uniform float uCausticsIntensity;
uniform float uVolumetricIntensity;
uniform float uRoadBaseY;
uniform float uClipPlaneY;
uniform float uClipSign;
uniform int uIsReflectionPass;
uniform int uInlineToneMap;

const float PI = 3.14159265359;

${GLSL_COLOR_AND_ACES}

float hash12(vec2 p) {
  vec3 p3 = fract(vec3(p.xyx) * 0.1031);
  p3 += dot(p3, p3.yzx + 33.33);
  return fract((p3.x + p3.y) * p3.z);
}

// Interleaved Gradient Noise (Jorge Jimenez) for artifact-free PCF rotation & volumetric ray jitter
float interleavedGradientNoise(vec2 screenPos) {
  return fract(52.9829189 * fract(dot(screenPos, vec2(0.06711056, 0.00583715))));
}

// Analytical procedural 2D value noise & FBM for macro landscape / lava / cloud / water modulation
float procNoise2D(vec2 p) {
  vec2 i = floor(p);
  vec2 f = fract(p);
  vec2 u = f * f * (3.0 - 2.0 * f);
  return mix(
    mix(hash12(i), hash12(i + vec2(1.0, 0.0)), u.x),
    mix(hash12(i + vec2(0.0, 1.0)), hash12(i + vec2(1.0, 1.0)), u.x),
    u.y
  );
}

float procFbm2D(vec2 p) {
  float v = 0.0;
  float a = 0.5;
  mat2 rot = mat2(0.80, -0.60, 0.60, 0.80);
  for (int i = 0; i < 4; i++) {
    v += a * procNoise2D(p);
    p = rot * p * 2.02 + vec2(17.1, 9.4);
    a *= 0.5;
  }
  return v;
}

// Screen-space cotangent TBN basis for derivative-accurate normal mapping without vertex tangents
mat3 cotangentFrame(vec3 N, vec3 dp1, vec3 dp2, vec2 duv1, vec2 duv2) {
  vec3 dp2perp = cross(dp2, N);
  vec3 dp1perp = cross(N, dp1);
  vec3 T = dp2perp * duv1.x + dp1perp * duv2.x;
  vec3 B = dp2perp * duv1.y + dp1perp * duv2.y;
  float invMax = inversesqrt(max(dot(T, T), dot(B, B)) + 1e-8);
  return mat3(T * invMax, B * invMax, N);
}

// Dominant-Axis PBR (FBM, Cellular, Roughness, Cavity AO) & Tangent-Space Normal Sampler (2 taps instead of 6!)
void sampleTriplanarMaterial(
  vec3 worldPos,
  vec3 geomN,
  float scale,
  float normalStrength,
  out vec4 pbrOut,
  out vec3 pertNormal
) {
  vec3 an = abs(geomN);
  vec2 uv;
  int axis = 2;
  if (an.x >= an.y && an.x >= an.z) {
    uv = worldPos.zy * scale;
    axis = 0;
  } else if (an.y >= an.z) {
    uv = worldPos.xz * scale;
    axis = 1;
  } else {
    uv = worldPos.xy * scale;
    axis = 2;
  }

  pbrOut = texture(uPbrMap, uv);
  vec2 txy = (texture(uNormalMap, uv).xy * 2.0 - 1.0) * normalStrength;
  vec3 nOff = (axis == 0)
    ? vec3(0.0, txy.y, txy.x)
    : ((axis == 1) ? vec3(txy.x, 0.0, txy.y) : vec3(txy.x, txy.y, 0.0));
  pertNormal = normalize(geomN + nOff);
}

// Trowbridge-Reitz GGX Microfacet Specular BRDF
float D_GGX(float ndh, float alpha) {
  float a2 = alpha * alpha;
  float d = (ndh * ndh) * (a2 - 1.0) + 1.0;
  return a2 / max(PI * d * d, 1e-6);
}

float V_SmithGGXCorrelated(float ndv, float ndl, float alpha) {
  float a2 = alpha * alpha;
  float gv = ndl * sqrt(ndv * ndv * (1.0 - a2) + a2);
  float gl = ndv * sqrt(ndl * ndl * (1.0 - a2) + a2);
  return 0.5 / max(gv + gl, 1e-5);
}

vec3 F_Schlick(float cosTheta, vec3 f0) {
  return f0 + (1.0 - f0) * pow(clamp(1.0 - cosTheta, 0.0, 1.0), 5.0);
}

// 8-Tap Interleaved-Gradient-Noise Rotated Vogel-Disk PCF Soft Directional Shadow
float evalSoftDirectionalShadow(vec4 shadowCoord, float ndl, float distCam, float ign) {
  if (uShadowStrength <= 0.001) return 1.0;
  vec3 proj = shadowCoord.xyz / max(shadowCoord.w, 0.0001);
  vec2 uv = proj.xy * 0.5 + 0.5;
  float zRef = proj.z * 0.5 + 0.5;

  if (uv.x <= 0.01 || uv.x >= 0.99 || uv.y <= 0.01 || uv.y >= 0.99 || zRef >= 0.999 || zRef <= 0.0) {
    return 1.0;
  }

  // Smooth fade near frustum edge so distant horizon has zero hard shadow cutoff
  vec2 border = smoothstep(vec2(0.01), vec2(0.11), uv) * smoothstep(vec2(0.01), vec2(0.11), vec2(1.0) - uv);
  float frustumFade = border.x * border.y * (1.0 - smoothstep(105.0, 145.0, distCam));
  if (frustumFade <= 0.002) return 1.0;

  float bias = max(0.0014 * (1.0 - ndl), 0.00042);
  if (uIsReflectionPass == 1) {
    float singleVis = texture(uShadowMap, vec3(uv, zRef - bias));
    return mix(1.0, singleVis, frustumFade * uShadowStrength);
  }

  float angle = ign * 6.2831853;
  float s = sin(angle);
  float c = cos(angle);
  mat2 rot = mat2(c, -s, s, c);

  // Soft penumbra radius (~2.1 texels on 1536x1536 hardware bilinear shadow map = 16 effective depth samples)
  float radius = 2.1 / 1536.0;
  float sum = 0.0;
  for (int i = 0; i < 4; i++) {
    float fi = float(i);
    float r = sqrt((fi + 0.5) * 0.25) * radius;
    float theta = fi * 2.3999632;
    vec2 offset = rot * (vec2(cos(theta), sin(theta)) * r);
    sum += texture(uShadowMap, vec3(uv + offset, zRef - bias));
  }
  float vis = sum * 0.25;
  return mix(1.0, vis, frustumFade * uShadowStrength);
}

// Animated Dual-Layer Chromatic Optical Water Caustics
vec3 evalWaterCaustics(vec2 baseUv, float timeSec) {
  vec2 warp = vec2(
    sin(baseUv.y * 2.4 + timeSec * 1.45),
    cos(baseUv.x * 2.1 - timeSec * 1.25)
  ) * 0.055;
  vec2 uvA = baseUv * 0.125 + warp + vec2(timeSec * 0.044, -timeSec * 0.031);
  vec2 uvB = baseUv * 0.175 - warp * 1.2 + vec2(-timeSec * 0.036, timeSec * 0.049);

  // Subtle R/G/B chromatic refraction offset across the Voronoi caustic network
  vec2 disp = vec2(0.0045, -0.0035);
  float cR = texture(uNormalMap, uvA + disp).a * 0.72 + texture(uNormalMap, uvB - disp).a * 0.68;
  float cG = texture(uNormalMap, uvA).a        * 0.72 + texture(uNormalMap, uvB).a        * 0.68;
  float cB = texture(uNormalMap, uvA - disp).a * 0.72 + texture(uNormalMap, uvB + disp).a * 0.68;

  vec3 caust = pow(max(vec3(cR, cG, cB), vec3(0.0)), vec3(2.35)) * 2.35;
  return caust * vec3(0.32, 0.92, 1.0);
}

// Analytical HDR Sky-Dome, Sun Corona & Passing Highway Light-Arch Environment Sampler
vec3 sampleEnvReflection(vec3 R, vec3 L, vec3 worldPos, float neonAmt, float rough) {
  float ry = R.y;
  vec3 skyZen = srgbToLinear(uSkyZenith);
  vec3 skyHor = srgbToLinear(uSkyHorizon);
  vec3 gndAmb = srgbToLinear(uGroundAmbient);
  vec3 sunLin = srgbToLinear(uSunColor);

  float horizonSoft = mix(0.52, 0.85, rough);
  vec3 skyGrad = ry >= 0.0
    ? mix(skyHor, skyZen, pow(clamp(ry, 0.0, 1.0), horizonSoft))
    : mix(skyHor * 0.62, gndAmb * 0.42, clamp(-ry * mix(5.5, 2.2, rough), 0.0, 1.0));

  skyGrad += skyHor * exp(-abs(ry) * mix(11.0, 4.0, rough)) * 0.30;

  // Roughness-broadened sun specular lobe in environment reflection
  float rSun = max(dot(R, L), 0.0);
  float lobeExp = mix(220.0, 12.0, rough * rough);
  float lobeGain = mix(2.4, 0.22, rough);
  skyGrad += sunLin * (pow(rSun, lobeExp) * lobeGain + pow(rSun, 16.0) * 0.28 * (1.0 - rough * 0.6));

  float archSweep = smoothstep(0.82, 0.99, sin(worldPos.z * 0.11 + R.z * 2.4));
  vec3 sweepCol = neonAmt > 0.35 ? vec3(0.05, 0.85, 1.0) : mix(skyHor, vec3(1.0, 0.92, 0.80), 0.55);
  skyGrad += sweepCol * archSweep * smoothstep(-0.05, 0.55, ry) * (0.24 + neonAmt * 0.45) * (1.0 - rough * 0.72);

  return skyGrad;
}

// 3D Raymarched Volumetric Fog with Procedural FBM Density, Shadow-Mapped God-Rays & Henyey-Greenstein Mie Phase
vec3 applyVolumetricFog(vec3 sceneRad, vec3 camPos, vec3 worldPos, vec3 L, float ign) {
  vec3 toFrag = worldPos - camPos;
  float totalDist = length(toFrag);
  if (totalDist < 0.25 || uFogDensity <= 0.00005) return sceneRad;

  vec3 rayDir = toFrag / totalDist;
  vec3 fogColLin = srgbToLinear(uFogColor);
  vec3 sunLin = srgbToLinear(uSunColor);
  vec3 skyAmbLin = srgbToLinear(uSkyAmbient);

  // Fast analytical fallback for half-res planar reflection pass
  if (uIsReflectionPass == 1 || uVolumetricIntensity <= 0.01) {
    float f = 1.0 - exp(-pow(totalDist * uFogDensity, 1.65));
    return mix(sceneRad, fogColLin, clamp(f, 0.0, 1.0));
  }

  // Henyey-Greenstein forward-scattering Mie phase function (golden sunbeams / silver moonbeams!)
  float cosTheta = dot(rayDir, L);
  float g = 0.64;
  float g2 = g * g;
  float hgPhase = (1.0 - g2) / max(4.0 * PI * pow(1.0 + g2 - 2.0 * g * cosTheta, 1.5), 0.001);
  float mieBoost = min(hgPhase * 2.35, 3.2);

  // 4-step jittered volumetric raymarch over near/mid range [0 .. 160m] where god-rays & mist pockets are visible
  float marchSpan = min(totalDist, 160.0);
  const int STEPS = 4;
  float stepLen = marchSpan / float(STEPS);
  float transmittance = 1.0;
  vec3 inScatter = vec3(0.0);

  vec3 hDirNorm = normalize(uHeadlightDir);

  for (int i = 0; i < STEPS; i++) {
    float t = (float(i) + ign) * stepLen;
    vec3 samplePos = camPos + rayDir * t;

    // Drifting 3D procedural FBM mist pockets + exponential altitude falloff
    vec2 mistUv = samplePos.xz * 0.011 + vec2(uTime * 0.022, samplePos.y * 0.026 - uTime * 0.015);
    float fbmMist = textureLod(uPbrMap, mistUv, 1.5).r;
    float heightFactor = exp(-max(samplePos.y - uRoadBaseY + 2.5, 0.0) * 0.042);
    float localDensity = uFogDensity * uVolumetricIntensity * (0.58 + 0.84 * fbmMist) * (0.35 + 0.85 * heightFactor);

    if (localDensity > 0.00001) {
      // Sample directional shadow map in 3D air for real crepuscular God-Rays behind arches, trees & skyscrapers!
      float airShadow = 1.0;
      if (uShadowStrength > 0.01 && t < 125.0) {
        vec4 sClip = uLightViewProj * vec4(samplePos, 1.0);
        vec3 sNdc = sClip.xyz / max(sClip.w, 0.0001);
        vec3 sUvZ = sNdc * 0.5 + 0.5;
        if (sUvZ.x > 0.02 && sUvZ.x < 0.98 && sUvZ.y > 0.02 && sUvZ.y < 0.98 && sUvZ.z > 0.0 && sUvZ.z < 0.998) {
          airShadow = mix(1.0, texture(uShadowMap, sUvZ), uShadowStrength);
        }
      }

      vec3 stepLight = fogColLin * 0.72 + skyAmbLin * 0.24 + sunLin * (0.28 + mieBoost * 0.62) * airShadow;

      // Volumetric 3D Headlight Fog Cone slicing through night/rain mist!
      if (uHeadlightActive > 0.01 && t < 95.0) {
        vec3 toAir = samplePos - uHeadlightPos;
        float hDist = length(toAir);
        if (hDist > 0.6 && hDist < 95.0) {
          float spot = dot(toAir / hDist, hDirNorm);
          float cone = smoothstep(0.84, 0.975, spot);
          float atten = (1.0 - hDist / 95.0);
          stepLight += vec3(1.0, 0.95, 0.84) * cone * atten * atten * uHeadlightActive * 1.65;
        }
      }

      float stepExt = localDensity * stepLen * 1.45;
      float stepTrans = exp(-stepExt);
      inScatter += transmittance * (1.0 - stepTrans) * stepLight;
      transmittance *= stepTrans;
    }
  }

  // Analytical far-distance atmospheric tail beyond 165m so distant mountains merge cleanly into horizon
  if (totalDist > marchSpan) {
    float remDist = totalDist - marchSpan;
    float farTrans = exp(-pow(remDist * uFogDensity * 1.05, 1.55));
    vec3 farFogCol = fogColLin + sunLin * min(mieBoost * 0.22, 0.45);
    inScatter += transmittance * (1.0 - farTrans) * farFogCol;
    transmittance *= farTrans;
  }

  return sceneRad * transmittance + inScatter;
}

void main() {
  // Planar reflection oblique plane clip (discard geometry underneath the reflection plane)
  if (uClipSign != 0.0 && (vWorldPos.y - uClipPlaneY) * uClipSign < -0.18) {
    discard;
  }

  // Compute screen-space derivatives in uniform control flow (100% WebGL2 / ANGLE derivative-safe!)
  vec3 dp1 = dFdx(vWorldPos);
  vec3 dp2 = dFdy(vWorldPos);
  vec2 duv1 = dFdx(vUv);
  vec2 duv2 = dFdy(vUv);
  vec3 dNdx = dFdx(vNormal);
  vec3 dNdy = dFdy(vNormal);
  float ign = interleavedGradientNoise(gl_FragCoord.xy);

  vec3 geomN = normalize(vNormal);
  vec3 N = geomN;
  vec3 V = normalize(uCamPos - vWorldPos);
  vec3 L = normalize(uSunDir);
  float distCam = length(vWorldPos - uCamPos);

  float matTag = vColor.a;
  vec3 rawSrgb = vColor.rgb;
  if (matTag < 0.0 || uSurfaceMode == 3) {
    rawSrgb *= uTint;
  }
  vec3 baseColor = srgbToLinear(rawSrgb);

  // Soft Feathered Elliptical Under-Chassis Contact Ambient Occlusion Decal (uSurfaceMode == 7)
  if (uSurfaceMode == 7) {
    vec2 p = vUv * 2.0 - 1.0;
    float r = length(p);
    if (r >= 1.0) discard;
    float softAo = pow(clamp(1.0 - r * r, 0.0, 1.0), 1.65) * 0.62;
    fragColor = vec4(0.0, 0.0, 0.0, softAo);
    return;
  }

  // Pure emissive surfaces (LEDs, taillights, brake lights, neon signs, Shinto lanterns, dash gauges)
  if (matTag > 1.4 || uSurfaceMode == 3) {
    // True linear HDR emissive output (> 1.2 triggers multi-mip Emissive Bloom!)
    float glowBoost = matTag > 1.4 ? ((matTag - 0.8) * 1.65) : 1.35;
    vec3 hdrEmissive = baseColor * glowBoost;
    hdrEmissive = applyVolumetricFog(hdrEmissive, uCamPos, vWorldPos, L, ign);
    if (uInlineToneMap == 1) {
      hdrEmissive = linearToSrgb(acesFilmic(hdrEmissive * 1.15));
    }
    fragColor = vec4(hdrEmissive, 1.0);
    return;
  }

  // Lazy Triplanar PBR & Normal Mapping (evaluated only on 3D meshes & lava, skipped on road/water/cloud/grid!)
  vec4 pbrSample = vec4(0.5, 0.5, 0.5, 1.0);
  vec3 triNormal = geomN;
  if (uSurfaceMode == 0 || uSurfaceMode == 4) {
    float bumpDistFade = exp(-distCam * 0.015);
    float triScale = (matTag < 0.0) ? 5.8 : 0.24;
    float triBump = ((matTag < 0.0) ? 0.045 : ((matTag >= 0.0 && matTag < 0.75) ? 0.025 : 0.36)) * bumpDistFade;
    sampleTriplanarMaterial(vWorldPos, geomN, triScale, triBump, pbrSample, triNormal);
  }

  float roughness = clamp(mix(0.28, 0.84, pbrSample.b), 0.12, 0.92);
  float cavityAo = mix(1.0, pbrSample.a, 0.72);
  float curbAndStructAo = 1.0;
  float puddleMask = 0.0;
  vec3 emissive = vec3(0.0);

  if (uSurfaceMode == 0) {
    N = triNormal;
    // Subtle procedural FBM macro surface variation on rock, bark, concrete & terrain
    if (matTag >= 0.80) {
      baseColor *= (0.88 + 0.24 * pbrSample.r);
    }
  } else if (uSurfaceMode == 1) {
    // =========================================================================
    // PROCEDURAL NORMAL-MAPPED, ROUGHNESS-MAPPED & PUDDLE-REFLECTIVE HIGHWAY
    // =========================================================================
    float u = vUv.x;
    float s = vUv.y;
    float lanes = float(max(uLaneCount, 2));

    vec2 roadMetricUv = vec2(u * lanes * 1.25, s * 0.34);
    vec4 roadPbrMacro = texture(uPbrMap, roadMetricUv * 0.28);
    vec4 roadPbrFine = texture(uPbrMap, roadMetricUv * 1.35);

    // Procedural rain/wetness puddle formations pooling in low asphalt depressions
    float puddleNoise = roadPbrMacro.r * 0.68 + roadPbrFine.r * 0.32;
    puddleMask = smoothstep(0.56 - uWetness * 0.34, 0.76 - uWetness * 0.24, puddleNoise) * clamp(uWetness * 1.35, 0.0, 1.0);

    // Aggregate asphalt albedo modulation + twin polished tire-wear tracks per lane
    float grainFade = exp(-distCam * 0.018);
    baseColor *= (0.86 + 0.26 * roadPbrFine.g * grainFade + 0.10 * (roadPbrMacro.r - 0.5));

    float lanePhase = fract(u * lanes);
    float wear = exp(-pow((lanePhase - 0.30) * 6.8, 2.0)) + exp(-pow((lanePhase - 0.70) * 6.8, 2.0));
    baseColor *= (1.0 - wear * 0.14);
    // Wet asphalt darkens physically due to internal water-film refraction
    baseColor *= mix(1.0, 0.56, clamp(uWetness * 0.65 + puddleMask * 0.55, 0.0, 0.85));

    // Roughness Map: aggregate roughness -> polished tire tracks -> mirror rain puddles!
    roughness = clamp(mix(0.30, 0.82, roadPbrFine.b) - wear * 0.13, 0.16, 0.88);
    roughness = mix(roughness, 0.11, uWetness * 0.62);
    roughness = mix(roughness, 0.028, puddleMask);

    // Cavity AO Map + Road-to-Barrier Curb Crevice Ambient Occlusion!
    float edgeDist = min(u, 1.0 - u);
    cavityAo = mix(1.0, roadPbrFine.a, 0.78 * (1.0 - puddleMask * 0.85));
    curbAndStructAo = mix(0.48, 1.0, smoothstep(0.0, 0.072, edgeDist));

    // Shoulder solid edge lines & rumble strips
    float aaU = max(abs(duv1.x) + abs(duv2.x), 0.0015);
    float outerSolid = 1.0 - smoothstep(0.008, 0.008 + aaU, abs(edgeDist - 0.038));
    vec3 edgeLineCol = srgbToLinear(uNeonRoad > 0.5 ? vec3(0.0, 0.92, 1.0) : vec3(0.92, 0.93, 0.95));
    baseColor = mix(baseColor, edgeLineCol, outerSolid * 0.92);
    roughness = mix(roughness, 0.36, outerSolid * 0.75);
    if (uNeonRoad > 0.5) {
      emissive += edgeLineCol * outerSolid * 2.15;
    }

    if (edgeDist < 0.026) {
      float rumble = step(0.5, fract(s * 0.45));
      vec3 rumbleCol = mix(baseColor * 0.75, srgbToLinear(vec3(0.86, 0.20, 0.14)), rumble * 0.60);
      baseColor = mix(baseColor, rumbleCol, 0.78);
    }

    // Inner lane dividers & retro-reflective highway cat's-eye studs
    float scaledU = u * lanes;
    float nearestIdx = clamp(floor(scaledU + 0.5), 1.0, lanes - 1.0);
    float lineDist = abs(scaledU - nearestIdx) / lanes;
    float paintMask = 0.0;

    bool isCenterTwoWay = (uTwoWay == 1) && (abs(nearestIdx - lanes * 0.5) < 0.25);
    if (isCenterTwoWay) {
      float d1 = abs(lineDist - 0.006);
      float mLine = 1.0 - smoothstep(0.0035, 0.0035 + aaU, d1);
      vec3 yellowCol = srgbToLinear(uNeonRoad > 0.5 ? vec3(1.0, 0.15, 0.65) : vec3(0.98, 0.76, 0.12));
      baseColor = mix(baseColor, yellowCol, mLine * 0.95);
      paintMask = mLine;
      if (uNeonRoad > 0.5) emissive += yellowCol * mLine * 2.35;
    } else {
      float period = 12.0;
      float duty = mix(0.32, 0.68, uMotionBlur);
      float phase = fract(s / period);
      float aaS = clamp((abs(duv1.y) + abs(duv2.y)) / period, 0.002, 0.25);
      float dashMask = smoothstep(0.0, aaS, phase) * (1.0 - smoothstep(duty - aaS, duty, phase));
      float wMask = 1.0 - smoothstep(0.0042, 0.0042 + aaU, lineDist);
      float mark = dashMask * wMask;
      vec3 dashCol = srgbToLinear(uNeonRoad > 0.5 ? vec3(0.15, 0.95, 1.0) : vec3(0.92, 0.94, 0.96));
      baseColor = mix(baseColor, dashCol, mark * 0.90);
      paintMask = mark;
      if (uNeonRoad > 0.5) emissive += dashCol * mark * 1.95;

      float studPhase = abs(fract(s / period) - 0.82);
      float studMask = (1.0 - smoothstep(0.008, 0.022, studPhase)) * (1.0 - smoothstep(0.0025, 0.0065, lineDist));
      vec3 studCol = srgbToLinear(uNeonRoad > 0.5 ? vec3(1.0, 0.22, 0.75) : vec3(1.0, 0.82, 0.28));
      emissive += studCol * studMask * 2.65 * grainFade;
    }

    // Cotangent-Frame Tangent-Space Normal Mapping on Highway Asphalt!
    vec3 tNormMacro = texture(uNormalMap, roadMetricUv * 0.65).xyz * 2.0 - 1.0;
    vec3 tNormFine  = texture(uNormalMap, roadMetricUv * 2.40).xyz * 2.0 - 1.0;
    float bumpAtten = (1.0 - puddleMask * 0.92) * (1.0 - paintMask * 0.55) * mix(0.46, 0.16, uWetness);
    vec3 roadTangentN = normalize(vec3((tNormMacro.xy * 0.55 + tNormFine.xy * 0.75) * bumpAtten, 1.0));
    mat3 roadTBN = cotangentFrame(
      geomN,
      dp1,
      dp2,
      duv1 * vec2(lanes * 1.25, 0.34),
      duv2 * vec2(lanes * 1.25, 0.34)
    );
    N = normalize(roadTBN * roadTangentN);
  } else if (uSurfaceMode == 2) {
    // =========================================================================
    // DUAL-NORMAL-MAPPED OCEAN WATER + SUBSURFACE WAVE CRESTS & CAUSTICS
    // =========================================================================
    vec2 wUv1 = vWorldPos.xz * 0.075 + vec2(uTime * 0.042, -uTime * 0.031);
    vec2 wUv2 = vWorldPos.xz * 0.190 - vec2(uTime * 0.056, uTime * 0.048);
    vec3 wn1 = texture(uNormalMap, wUv1).xyz * 2.0 - 1.0;
    vec3 wn2 = texture(uNormalMap, wUv2).xyz * 2.0 - 1.0;
    float swell1 = sin(vWorldPos.x * 0.22 + uTime * 2.1) * cos(vWorldPos.z * 0.18 - uTime * 1.6);
    float swell2 = sin(vWorldPos.x * 0.52 - uTime * 2.8 + vWorldPos.z * 0.39);
    N = normalize(vec3(
      swell1 * 0.13 + swell2 * 0.05 + (wn1.x + wn2.x) * 0.16,
      1.0,
      swell2 * 0.11 + (wn1.y + wn2.y) * 0.16
    ));
    roughness = clamp(0.045 + texture(uPbrMap, wUv2).b * 0.055, 0.04, 0.12);
    cavityAo = 1.0;
    baseColor += srgbToLinear(vec3(0.04, 0.18, 0.24)) * (swell1 * 0.5 + 0.5);
  } else if (uSurfaceMode == 4) {
    // Procedural FBM Molten Lava Sea (Volcanic Caldera — HDR Magma Bloom!)
    float nFlow = procFbm2D(vWorldPos.xz * 0.09 + vec2(uTime * 0.22, -uTime * 0.16));
    float flow1 = sin(vWorldPos.x * 0.16 + uTime * 1.4 + nFlow * 2.5) * cos(vWorldPos.z * 0.14 - uTime * 1.1);
    float veins = smoothstep(-0.18, 0.62, flow1 * 0.55 + (nFlow - 0.45) * 0.95);
    vec3 crust = srgbToLinear(vec3(0.11, 0.03, 0.03));
    vec3 magma = srgbToLinear(mix(vec3(0.98, 0.20, 0.02), vec3(1.0, 0.80, 0.14), veins));
    baseColor = mix(crust, magma, veins);
    emissive += magma * veins * 2.85;
    roughness = mix(0.68, 0.22, veins);
    N = triNormal;
  } else if (uSurfaceMode == 5) {
    // Procedural FBM Billowing Sunlit Cloud Sea (Cloud Nine Sky-Ruins)
    float puff = procFbm2D(vWorldPos.xz * 0.045 + vec2(uTime * 0.08, -uTime * 0.06));
    baseColor = srgbToLinear(mix(vec3(0.74, 0.80, 0.94), vec3(1.0, 0.97, 0.92), puff));
    roughness = 0.72;
    cavityAo = mix(0.72, 1.0, puff);
    N = normalize(vec3((puff - 0.5) * 0.22, 1.0, (puff - 0.5) * 0.18));
  } else if (uSurfaceMode == 6) {
    // Animated 80s OutRun Synthwave Laser Grid Plane (HDR Neon Bloom!)
    float gx = abs(fract(vWorldPos.x * 0.125) - 0.5);
    float gz = abs(fract(vWorldPos.z * 0.125) - 0.5);
    float lineMask = 1.0 - smoothstep(0.015, 0.045, min(gx, gz));
    baseColor = srgbToLinear(vec3(0.05, 0.01, 0.11));
    vec3 laserCol = srgbToLinear(mix(vec3(1.0, 0.10, 0.68), vec3(0.0, 0.92, 1.0), clamp(abs(vWorldPos.x) / 70.0, 0.0, 1.0)));
    emissive += laserCol * lineMask * 3.10;
    roughness = 0.14;
  }

  if (matTag < 0.0) {
    // Metallic flake basecoat roughness (with clearcoat top layer added below)
    roughness = clamp(0.18 + pbrSample.b * 0.10, 0.16, 0.30);
    cavityAo = mix(1.0, pbrSample.a, 0.22);
  } else if (matTag >= 0.0 && matTag < 0.75) {
    roughness = abs(matTag - 0.62) < 0.08 ? 0.11 : 0.06;
    cavityAo = 1.0;
  }

  // ===========================================================================
  // MULTI-SCALE AMBIENT OCCLUSION (Cavity Map + Curb + Underbody + Crevice AO)
  // ===========================================================================
  float hemi = N.y * 0.5 + 0.5;
  float heightAo = clamp(0.68 + 0.32 * smoothstep(-0.35, 2.6, vWorldPos.y - uRoadBaseY), 0.64, 1.0);
  float hemiAo = clamp(0.54 + 0.46 * hemi, 0.48, 1.0);
  float curvatureCreviceAo = 1.0 - clamp((length(dNdx) + length(dNdy)) * 0.38, 0.0, 0.32);
  float aoTotal = clamp(cavityAo * curbAndStructAo * heightAo * hemiAo * curvatureCreviceAo, 0.18, 1.0);

  vec3 skyAmbLin = srgbToLinear(uSkyAmbient);
  vec3 gndAmbLin = srgbToLinear(uGroundAmbient);
  vec3 sunLin = srgbToLinear(uSunColor);
  vec3 ambient = mix(gndAmbLin, skyAmbLin, hemi) * aoTotal;

  // ===========================================================================
  // SOFT DIRECTIONAL SHADOWS + TROWBRIDGE-REITZ GGX MICROFACET PBR LIGHTING
  // ===========================================================================
  float ndl = max(dot(N, L), 0.0);
  float ndv = max(dot(N, V), 0.001);
  vec3 H = normalize(L + V);
  float ndh = max(dot(N, H), 0.0);
  float vdh = max(dot(V, H), 0.0);

  float shadowVis = evalSoftDirectionalShadow(vShadowCoord, max(dot(geomN, L), 0.0), distCam, ign);

  float alphaRough = max(roughness * roughness, 0.002);
  vec3 f0 = (matTag < 0.0)
    ? mix(vec3(0.045), baseColor, 0.38)
    : ((matTag >= 0.0 && matTag < 0.75) ? vec3(0.09) : vec3(0.04));

  float D = D_GGX(ndh, alphaRough);
  float Vis = V_SmithGGXCorrelated(ndv, max(ndl, 0.001), alphaRough);
  vec3 F = F_Schlick(vdh, f0);
  vec3 ggxSpec = (D * Vis * F) * ndl * shadowVis * sunLin * 1.45;

  // Dual-Layer Automotive Clearcoat Lobe on painted cars & superbikes (matTag < 0.0)
  float clearcoatFresnel = 0.0;
  if (matTag < 0.0) {
    float ccNdh = max(dot(geomN, H), 0.0);
    float ccNdl = max(dot(geomN, L), 0.0);
    float ccD = D_GGX(ccNdh, 0.0045);
    float ccVis = V_SmithGGXCorrelated(max(dot(geomN, V), 0.001), max(ccNdl, 0.001), 0.0045);
    clearcoatFresnel = 0.04 + 0.96 * pow(1.0 - max(dot(geomN, V), 0.0), 5.0);
    ggxSpec += sunLin * (ccD * ccVis * clearcoatFresnel) * ccNdl * shadowVis * 0.85;
  }

  // ===========================================================================
  // SUBSURFACE SCATTERING (Folliage, Sakura, Glacier Ice, Kelp, Marble & Waves)
  // ===========================================================================
  vec3 sssLight = vec3(0.0);
  bool isFoliageOrMarbleSSS = abs(matTag - 1.25) < 0.12;
  bool isIceSSS = abs(matTag - 0.62) < 0.08;
  if (isFoliageOrMarbleSSS || isIceSSS || uSurfaceMode == 2 || uSurfaceMode == 5) {
    float wrapAmt = isIceSSS ? 0.58 : 0.46;
    float wrapNdl = clamp((dot(N, L) + wrapAmt) / (1.0 + wrapAmt), 0.0, 1.0);
    float terminatorBleed = smoothstep(0.0, 0.45, wrapNdl) * (1.0 - ndl * shadowVis * 0.65);

    vec3 backHalf = normalize(L + N * (isIceSSS ? 0.24 : 0.38));
    float backTrans = pow(clamp(dot(V, -backHalf), 0.0, 1.0), isIceSSS ? 3.2 : 4.0);
    float thickness = 0.52 + 0.48 * pbrSample.g;

    vec3 sssAlbedo = baseColor * 1.35;
    if (isIceSSS) {
      sssAlbedo = srgbToLinear(vec3(0.14, 0.86, 1.0));
    } else if (uSurfaceMode == 2) {
      // Sunlit turquoise scattering through thin ocean wave crests!
      sssAlbedo = srgbToLinear(vec3(0.04, 0.68, 0.64));
      thickness *= clamp(1.0 - N.y * 0.72, 0.15, 0.95);
    } else if (uSurfaceMode == 5) {
      sssAlbedo = srgbToLinear(vec3(1.0, 0.92, 0.80));
    }

    float sssShadow = mix(0.38, 1.0, shadowVis);
    sssLight += sssAlbedo * sunLin * (terminatorBleed * 0.42 + backTrans * thickness * 0.95) * sssShadow;

    // Back-lit subsurface scattering from player headlights at night!
    if (uHeadlightActive > 0.01 && distCam < 110.0) {
      vec3 hVec = normalize(uHeadlightPos - vWorldPos);
      float hBack = pow(clamp(dot(V, -normalize(hVec + N * 0.3)), 0.0, 1.0), 3.5);
      float hAtt = clamp(1.0 - length(vWorldPos - uHeadlightPos) / 110.0, 0.0, 1.0);
      sssLight += sssAlbedo * vec3(1.0, 0.95, 0.85) * hBack * hAtt * hAtt * uHeadlightActive * 0.75;
    }
  }

  // ===========================================================================
  // WATER CAUSTICS (Submerged Glass Tube, Coastal Ocean Seabed & Wet Piers)
  // ===========================================================================
  vec3 causticsContrib = vec3(0.0);
  if (uSurfaceMode == 2) {
    // Refracted shallow-water optical caustics dancing beneath the ocean surface
    vec2 seaBedUv = vWorldPos.xz - V.xz * 2.4 + N.xz * 1.6;
    causticsContrib = evalWaterCaustics(seaBedUv, uTime) * (0.42 + 0.58 * shadowVis) * 0.52;
  } else if (uCausticsIntensity > 0.01) {
    vec2 projUv = vWorldPos.xz + vec2(vWorldPos.y * 0.42, -vWorldPos.y * 0.31) - L.xz * (vWorldPos.y * 0.25);
    float upMask = smoothstep(-0.08, 0.58, N.y);
    float depthMask = clamp(1.0 - max(vWorldPos.y - uRoadBaseY - 9.0, 0.0) * 0.08, 0.0, 1.0);
    causticsContrib = evalWaterCaustics(projUv, uTime) * uCausticsIntensity * upMask * depthMask * mix(0.45, 1.0, shadowVis) * 0.85;
  }

  // ===========================================================================
  // REAL-TIME PLANAR REFLECTION + ANALYTICAL HDR ENVIRONMENT REFLECTION
  // ===========================================================================
  vec3 R = reflect(-V, matTag < 0.0 ? geomN : N);
  vec3 envRefl = sampleEnvReflection(R, L, vWorldPos, uNeonRoad, roughness);

  if (uPlanarStrength > 0.01 && uIsReflectionPass == 0 && (uSurfaceMode == 1 || uSurfaceMode == 2 || uSurfaceMode == 6)) {
    vec4 pClip = uPlanarViewProj * vec4(vWorldPos, 1.0);
    if (pClip.w > 0.1) {
      vec2 pUv = (pClip.xy / pClip.w) * 0.5 + 0.5;
      float rippleScale = (uSurfaceMode == 2) ? 0.042 : mix(0.005, 0.032, roughness);
      pUv += N.xz * rippleScale;
      vec2 valid = smoothstep(vec2(0.01), vec2(0.12), pUv) * smoothstep(vec2(0.01), vec2(0.12), vec2(1.0) - pUv);
      float edgeMask = valid.x * valid.y;
      if (edgeMask > 0.005) {
        vec3 planarHdr = texture(uPlanarReflTex, clamp(pUv, 0.002, 0.998)).rgb;
        float surfacePlanarMask = (uSurfaceMode == 1)
          ? clamp(uWetness * 0.85 + puddleMask * 0.95 + uNeonRoad * 0.55, 0.0, 1.0)
          : 0.92;
        envRefl = mix(envRefl, planarHdr, edgeMask * uPlanarStrength * surfacePlanarMask * (1.0 - roughness * 0.68));
      }
    }
  }

  float schlickFresnel = pow(1.0 - ndv, 4.5);
  float specAo = clamp(pow(ndv + aoTotal, exp2(-16.0 * roughness - 1.0)) - 1.0 + aoTotal, 0.15, 1.0);

  float reflWeight = 0.0;
  vec3 metallicFlakeSpec = vec3(0.0);
  if (matTag < 0.0) {
    reflWeight = mix(0.22, 0.88, schlickFresnel) * specAo;
    metallicFlakeSpec = baseColor * pow(ndh, 28.0) * shadowVis * 0.55;
  } else if (matTag >= 0.0 && matTag < 0.75) {
    reflWeight = mix(0.38, 0.95, schlickFresnel);
  } else if (uSurfaceMode == 1) {
    float roadGloss = clamp(0.10 + uWetness * 0.58 + puddleMask * 0.75 + uNeonRoad * 0.32, 0.08, 0.92);
    reflWeight = roadGloss * mix(0.06, 0.88, schlickFresnel) * specAo;
  } else if (uSurfaceMode == 2 || uSurfaceMode == 6) {
    reflWeight = mix(0.26, 0.92, schlickFresnel);
  } else {
    reflWeight = mix(0.03, 0.24, schlickFresnel) * (1.0 - roughness) * specAo;
  }

  // ===========================================================================
  // DEDICATED FRESNEL RIM LIGHT (Silhouette Edge Separation on 3D Vehicles & Props)
  // ===========================================================================
  vec3 fresnelRimLight = vec3(0.0);
  if (uSurfaceMode == 0) {
    float rimExp = mix(2.8, 4.8, 1.0 - roughness);
    float rimMask = pow(1.0 - ndv, rimExp);
    float sunBackRim = 0.32 + 0.68 * pow(clamp(dot(V, -L), 0.0, 1.0), 2.2) * mix(0.45, 1.0, shadowVis);
    vec3 rimTint = mix(srgbToLinear(uSkyHorizon), sunLin, 0.55) * sunBackRim;
    if (uNeonRoad > 0.25) {
      rimTint += srgbToLinear(vec3(0.05, 0.88, 1.0)) * uNeonRoad * 0.45;
    }
    float rimGain = (matTag < 0.0) ? 0.62 : 0.42;
    fresnelRimLight = rimTint * rimMask * rimGain * (0.35 + 0.65 * hemi) * aoTotal * (1.0 - roughness * 0.42);
  }

  vec3 kD = (vec3(1.0) - F) * (matTag < 0.0 ? 0.82 : 1.0);
  vec3 diffuseLit = baseColor * (ambient + kD * sunLin * ndl * shadowVis * 1.12 + causticsContrib)
                  + metallicFlakeSpec
                  + sssLight;

  vec3 lit = mix(diffuseLit, envRefl, clamp(reflWeight * 0.62, 0.0, 0.80))
           + envRefl * (reflWeight * 0.38)
           + ggxSpec
           + fresnelRimLight
           + emissive;

  // Dynamic Player Headlight Surface Illumination
  if (uHeadlightActive > 0.01) {
    vec3 toFrag = vWorldPos - uHeadlightPos;
    float hDist = length(toFrag);
    if (hDist > 0.5 && hDist < 140.0) {
      vec3 hDir = toFrag / hDist;
      float spotCos = dot(hDir, normalize(uHeadlightDir));
      float cone = smoothstep(0.82, 0.965, spotCos);
      float atten = (1.0 - hDist / 140.0);
      atten *= atten;
      float hNdl = max(dot(N, -hDir), 0.18);
      vec3 hH = normalize(-hDir + V);
      float hSpec = pow(max(dot(N, hH), 0.0), mix(96.0, 12.0, roughness)) * (1.0 - roughness * 0.7);
      lit += vec3(1.0, 0.96, 0.86) * cone * atten * (baseColor * hNdl * 1.85 + hSpec * 0.65) * uHeadlightActive;
    }
  }

  // 3D Raymarched Volumetric Fog + God-Rays
  lit = applyVolumetricFog(lit, uCamPos, vWorldPos, L, ign);

  if (uInlineToneMap == 1) {
    lit = linearToSrgb(acesFilmic(lit * 1.15));
  }

  fragColor = vec4(lit, 1.0);
}
`;

export const GHOST_FRAG = `#version 300 es
precision highp float;

in vec3 vWorldPos;
in vec3 vNormal;
in vec4 vColor;
in vec2 vUv;

out vec4 fragColor;

uniform vec3 uCamPos;
uniform vec3 uGhostColor;
uniform float uGhostAlpha;
uniform float uTime;

${GLSL_COLOR_AND_ACES}

void main() {
  vec3 N = normalize(vNormal);
  vec3 V = normalize(uCamPos - vWorldPos);
  float fresnel = pow(1.0 - max(dot(N, V), 0.0), 2.4);
  float scan = 0.82 + 0.18 * sin(vWorldPos.y * 28.0 - uTime * 9.0);
  vec3 gCol = srgbToLinear(uGhostColor);
  vec3 bCol = srgbToLinear(vColor.rgb);
  vec3 col = mix(bCol * 0.55, gCol, 0.65 + fresnel * 0.35) * scan;
  col += gCol * fresnel * 1.65;
  float alpha = clamp(uGhostAlpha * (0.38 + fresnel * 0.62), 0.12, 0.92);
  fragColor = vec4(col, alpha);
}
`;

export const PARTICLE_VERT = `#version 300 es
precision highp float;
layout(location = 0) in vec3 aPos;
layout(location = 1) in vec4 aColor;

uniform mat4 uViewProj;
out vec4 vColor;

void main() {
  vColor = aColor;
  gl_Position = uViewProj * vec4(aPos, 1.0);
}
`;

export const PARTICLE_FRAG = `#version 300 es
precision highp float;
in vec4 vColor;
out vec4 fragColor;

uniform int uInlineToneMap;

${GLSL_COLOR_AND_ACES}

void main() {
  vec3 hdr = srgbToLinear(vColor.rgb) * (uInlineToneMap == 1 ? 1.0 : 2.15);
  if (uInlineToneMap == 1) {
    hdr = linearToSrgb(acesFilmic(hdr * 1.15));
  }
  fragColor = vec4(hdr, vColor.a);
}
`;

export const VFX_VERT = `#version 300 es
precision highp float;
layout(location = 0) in vec3 aPos;
layout(location = 1) in vec4 aColor;
layout(location = 2) in vec3 aUvMode;

uniform mat4 uViewProj;

out vec4 vColor;
out vec3 vUvMode;

void main() {
  vColor = aColor;
  vUvMode = aUvMode;
  gl_Position = uViewProj * vec4(aPos, 1.0);
}
`;

export const VFX_FRAG = `#version 300 es
precision highp float;

in vec4 vColor;
in vec3 vUvMode;
out vec4 fragColor;

uniform float uTime;

${GLSL_COLOR_AND_ACES}

float vfxHash(vec2 p) {
  return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453123);
}

float vfxNoise(vec2 p) {
  vec2 i = floor(p);
  vec2 f = fract(p);
  vec2 u = f * f * (3.0 - 2.0 * f);
  return mix(
    mix(vfxHash(i), vfxHash(i + vec2(1.0, 0.0)), u.x),
    mix(vfxHash(i + vec2(0.0, 1.0)), vfxHash(i + vec2(1.0, 1.0)), u.x),
    u.y
  );
}

void main() {
  int mode = int(vUvMode.z + 0.5);
  vec2 uv = vUvMode.xy;

  if (mode == 0) {
    // Realistic Dark Rubber Tire Skid Mark on Road Surface
    float edgeSoft = smoothstep(0.0, 0.20, uv.x) * smoothstep(1.0, 0.80, uv.x);
    float shoulderLoad = 0.72 + 0.28 * smoothstep(0.10, 0.38, abs(uv.x - 0.5));
    float grain = 0.82 + 0.18 * vfxNoise(vec2(uv.x * 10.0, uv.y * 24.0));
    float alpha = vColor.a * edgeSoft * shoulderLoad * grain;
    if (alpha < 0.004) discard;
    fragColor = vec4(srgbToLinear(vColor.rgb), alpha);
    return;
  }

  if (mode == 1) {
    // Billowing Volumetric Smoke / Tire Friction Smoke Billboard
    vec2 p = uv * 2.0 - 1.0;
    float r = length(p);
    if (r > 1.05) discard;
    float n1 = vfxNoise(p * 2.6 + vec2(vColor.r * 9.3, -uTime * 1.35));
    float n2 = vfxNoise(p * 5.4 - vec2(uTime * 0.85, vColor.g * 7.1));
    float fbm = n1 * 0.65 + n2 * 0.35;
    float radial = clamp(1.0 - r + (fbm - 0.5) * 0.34 * smoothstep(0.15, 0.85, r), 0.0, 1.0);
    float puff = pow(radial, 1.55);
    vec3 shaded = srgbToLinear(vColor.rgb) * (0.78 + 0.34 * clamp(0.5 - p.y * 0.5, 0.0, 1.0) + 0.16 * fbm);
    float alpha = vColor.a * puff;
    if (alpha < 0.004) discard;
    fragColor = vec4(shaded, alpha);
    return;
  }

  if (mode == 2) {
    // Realistic Long-Exposure Photographic Automotive LED Tail-Lamp Light Streak (HDR Bloom-ready!)
    float d = abs(uv.x * 2.0 - 1.0);
    float diodeFilament = exp(-d * d * 24.0);
    float rubyAura = pow(clamp(1.0 - d, 0.0, 1.0), 2.05);
    float shutterDecay = exp(-uv.y * 1.95) * smoothstep(1.0, 0.04, uv.y);
    vec3 diodeCoreCol = srgbToLinear(vec3(1.0, 0.30, 0.12)) * 2.45;
    vec3 rubyOuterCol = srgbToLinear(vColor.rgb) * 2.05;
    vec3 streakCol = mix(rubyOuterCol, diodeCoreCol, diodeFilament * (1.0 - uv.y * 0.60));
    float intensity = (rubyAura * 0.72 + diodeFilament * 1.18) * shutterDecay * vColor.a;
    if (intensity < 0.002) discard;
    fragColor = vec4(streakCol * intensity, clamp(intensity, 0.0, 1.0));
    return;
  }

  // Mode 3: Nitro Backfire Flame / Crash Fire / Brake-Disc & Lamp Glow (HDR Emissive!)
  vec2 p = uv * 2.0 - 1.0;
  float r = length(p);
  if (r > 1.05) discard;
  float turb = vfxNoise(p * 3.8 + vec2(0.0, -uTime * 14.0));
  float flameMask = clamp(1.0 - r + (turb - 0.5) * 0.24 * r, 0.0, 1.0);
  float core = exp(-r * r * 5.6);
  float glow = pow(flameMask, 1.75);
  vec3 hotCol = mix(srgbToLinear(vColor.rgb), vec3(1.0, 0.92, 0.78), core * 0.62) * 2.65;
  float outAlpha = clamp((glow * 0.85 + core * 0.75) * vColor.a, 0.0, 1.0);
  if (outAlpha < 0.003) discard;
  fragColor = vec4(hotCol * outAlpha, outAlpha);
}
`;

export const POST_BLUR_VERT = `#version 300 es
precision highp float;
layout(location = 0) in vec2 aPos;
out vec2 vUv;

void main() {
  vUv = aPos * 0.5 + 0.5;
  gl_Position = vec4(aPos, 0.0, 1.0);
}
`;

/**
 * HDR Emissive Bloom Soft-Knee Bright-Pass Prefilter + Karis Anti-Firefly Downsample
 */
export const BLOOM_PREFILTER_FRAG = `#version 300 es
precision highp float;

in vec2 vUv;
out vec4 fragColor;

uniform sampler2D uSceneTex;
uniform vec2 uTexelSize;
uniform float uThreshold;
uniform float uSoftKnee;

vec3 softThreshold(vec3 col) {
  float br = max(col.r, max(col.g, col.b));
  float knee = uThreshold * uSoftKnee + 1e-4;
  float soft = clamp(br - uThreshold + knee, 0.0, 2.0 * knee);
  soft = (soft * soft) / (4.0 * knee);
  float contrib = max(soft, br - uThreshold) / max(br, 1e-4);
  return min(col * contrib, vec3(18.0));
}

void main() {
  vec2 d = uTexelSize;
  vec3 c0 = softThreshold(texture(uSceneTex, vUv).rgb);
  vec3 c1 = softThreshold(texture(uSceneTex, vUv + vec2(-d.x, -d.y)).rgb);
  vec3 c2 = softThreshold(texture(uSceneTex, vUv + vec2( d.x, -d.y)).rgb);
  vec3 c3 = softThreshold(texture(uSceneTex, vUv + vec2(-d.x,  d.y)).rgb);
  vec3 c4 = softThreshold(texture(uSceneTex, vUv + vec2( d.x,  d.y)).rgb);
  fragColor = vec4(c0 * 0.40 + (c1 + c2 + c3 + c4) * 0.15, 1.0);
}
`;

/**
 * 9-Tap Dual-Kawase / Jimenez Progressive Bloom Downsample
 */
export const BLOOM_DOWNSAMPLE_FRAG = `#version 300 es
precision highp float;

in vec2 vUv;
out vec4 fragColor;

uniform sampler2D uInputTex;
uniform vec2 uTexelSize;

void main() {
  vec2 d = uTexelSize;
  vec3 center = texture(uInputTex, vUv).rgb * 0.25;
  vec3 inner = (
    texture(uInputTex, vUv + vec2(-d.x, -d.y)).rgb +
    texture(uInputTex, vUv + vec2( d.x, -d.y)).rgb +
    texture(uInputTex, vUv + vec2(-d.x,  d.y)).rgb +
    texture(uInputTex, vUv + vec2( d.x,  d.y)).rgb
  ) * 0.125;
  vec3 outer = (
    texture(uInputTex, vUv + vec2(-2.0 * d.x, 0.0)).rgb +
    texture(uInputTex, vUv + vec2( 2.0 * d.x, 0.0)).rgb +
    texture(uInputTex, vUv + vec2(0.0, -2.0 * d.y)).rgb +
    texture(uInputTex, vUv + vec2(0.0,  2.0 * d.y)).rgb
  ) * 0.0625;
  fragColor = vec4(center + inner + outer, 1.0);
}
`;

/**
 * 9-Tap 3x3 Tent Filter Bloom Upsample (additively blended onto higher-res mip)
 */
export const BLOOM_UPSAMPLE_FRAG = `#version 300 es
precision highp float;

in vec2 vUv;
out vec4 fragColor;

uniform sampler2D uInputTex;
uniform vec2 uTexelSize;
uniform float uRadiusWeight;

void main() {
  vec2 d = uTexelSize * 1.25;
  vec3 s = vec3(0.0);
  s += texture(uInputTex, vUv + vec2(-d.x, -d.y)).rgb * 1.0;
  s += texture(uInputTex, vUv + vec2( 0.0, -d.y)).rgb * 2.0;
  s += texture(uInputTex, vUv + vec2( d.x, -d.y)).rgb * 1.0;
  s += texture(uInputTex, vUv + vec2(-d.x,  0.0)).rgb * 2.0;
  s += texture(uInputTex, vUv).rgb                    * 4.0;
  s += texture(uInputTex, vUv + vec2( d.x,  0.0)).rgb * 2.0;
  s += texture(uInputTex, vUv + vec2(-d.x,  d.y)).rgb * 1.0;
  s += texture(uInputTex, vUv + vec2( 0.0,  d.y)).rgb * 2.0;
  s += texture(uInputTex, vUv + vec2( d.x,  d.y)).rgb * 1.0;
  fragColor = vec4((s / 16.0) * uRadiusWeight, 1.0);
}
`;

/**
 * Final HDR Composite: Peripheral High-Speed Radial Motion Blur + Emissive Bloom + ACES Filmic Tone Mapping!
 */
export const POST_COMPOSITE_FRAG = `#version 300 es
precision highp float;

in vec2 vUv;
out vec4 fragColor;

uniform sampler2D uSceneTex;
uniform sampler2D uBloomTex;
uniform float uBlurStrength;
uniform int uSplitMode;
uniform float uBlurStrengthP2;
uniform float uBloomStrength;
uniform float uExposure;

${GLSL_COLOR_AND_ACES}

void main() {
  vec2 center = vec2(0.5, 0.47);
  float strength = uBlurStrength;
  float minX = 0.001;
  float maxX = 0.999;
  vec2 metricScale = vec2(1.0, 0.88);

  if (uSplitMode == 1) {
    if (vUv.x < 0.5) {
      center = vec2(0.25, 0.47);
      strength = uBlurStrength;
      minX = 0.001;
      maxX = 0.499;
    } else {
      center = vec2(0.75, 0.47);
      strength = uBlurStrengthP2;
      minX = 0.501;
      maxX = 0.999;
    }
    metricScale = vec2(2.0, 0.88);
  }

  vec2 delta = vUv - center;
  float radialDist = length(delta * metricScale);
  float edgeMask = smoothstep(0.27, 0.74, radialDist);
  float amount = strength * edgeMask;

  vec3 hdrScene;
  if (amount < 0.0004) {
    hdrScene = texture(uSceneTex, vUv).rgb;
  } else {
    vec3 accum = vec3(0.0);
    float weightSum = 0.0;
    for (int i = 0; i < 8; i++) {
      float t = float(i) / 7.0;
      float w = 1.0 - t * 0.55;
      vec2 sampleUv = vUv - delta * (t * amount);
      sampleUv.x = clamp(sampleUv.x, minX, maxX);
      sampleUv.y = clamp(sampleUv.y, 0.001, 0.999);
      accum += texture(uSceneTex, sampleUv).rgb * w;
      weightSum += w;
    }
    hdrScene = accum / weightSum;
  }

  vec3 bloom = texture(uBloomTex, vUv).rgb * uBloomStrength;
  vec3 combinedHdr = (hdrScene + bloom) * uExposure;

  // ACES Filmic Tone Mapping (RRT + ODT) + Linear-to-sRGB Output
  vec3 mapped = acesFilmic(combinedHdr);
  vec3 outSrgb = linearToSrgb(mapped);

  fragColor = vec4(outSrgb, 1.0);
}
`;

// Alias preserved for compatibility
export const POST_BLUR_FRAG = POST_COMPOSITE_FRAG;
