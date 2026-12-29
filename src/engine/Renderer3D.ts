/**
 * High-performance Next-Gen WebGL2 3D Renderer for Quickdrive:
 *  - Seamless Procedural Noise, Tangent-Space Normal Map, Roughness Map & Cavity AO Textures
 *  - 2048x2048 Hardware-PCF + Rotated Vogel-Disk Soft Directional Shadow Mapping (texel-snapped)
 *  - Real-Time Half-Res Mirrored-Camera Planar Reflection Pass
 *  - Subsurface Scattering, Water Caustics, Fresnel Rim Light & 3D Raymarched Volumetric Fog
 *  - Linear HDR RGBA16F MSAA Pipeline + 3-Mip Kawase/Tent Emissive Bloom + ACES Filmic Tone Mapping
 */

import {
  type ColorRGB,
  type Mat4,
  DEG2RAD,
  clamp,
  mat4Compose,
  mat4Create,
  mat4Invert,
  mat4LookAt,
  mat4Multiply,
  mat4Ortho,
  mat4Perspective,
} from './Math3D.js';
import {
  type GeometryBuffer,
  createBikeCockpitGeometry,
  createBikeHandlebarsGeometry,
  createCockpitGeometry,
  createDropShadowGeometry,
  createEjectedDriverGeometry,
  createSteeringWheelGeometry,
  createUnitGlowBox,
  createWiperBladeGeometry,
} from './MeshBuilder.js';
import {
  type ProceduralPbrTextures,
  createProceduralPbrTextures,
} from './ProceduralTextures.js';
import {
  BLOOM_DOWNSAMPLE_FRAG,
  BLOOM_PREFILTER_FRAG,
  BLOOM_UPSAMPLE_FRAG,
  GHOST_FRAG,
  PARTICLE_FRAG,
  PARTICLE_VERT,
  POST_BLUR_VERT,
  POST_COMPOSITE_FRAG,
  SHADOW_FRAG,
  SHADOW_VERT,
  SKY_FRAG,
  SKY_VERT,
  VFX_FRAG,
  VFX_VERT,
  WORLD_FRAG,
  WORLD_VERT,
} from './Shaders.js';

export interface GPUMesh {
  vao: WebGLVertexArrayObject;
  vbo: WebGLBuffer;
  ibo: WebGLBuffer;
  indexCount: number;
}

export interface SceneAtmosphere {
  zenithColor: ColorRGB;
  horizonColor: ColorRGB;
  groundColor: ColorRGB;
  sunDir: ColorRGB;
  sunColor: ColorRGB;
  sunSize: number;
  skyAmbient: ColorRGB;
  groundAmbient: ColorRGB;
  fogColor: ColorRGB;
  fogDensity: number;
  skyMode: number; // 0=day/sunset, 1=neon_night, 2=storm, 3=aurora_snow, 4=tunnel
  wetness: number;
  neonRoad: number;
  causticsIntensity?: number;
  volumetricIntensity?: number;
  bloomStrength?: number;
  exposure?: number;
}

interface BloomMipTarget {
  fbo: WebGLFramebuffer;
  tex: WebGLTexture;
  width: number;
  height: number;
}

interface WorldUniforms {
  uViewProj: WebGLUniformLocation | null;
  uModel: WebGLUniformLocation | null;
  uLightViewProj: WebGLUniformLocation | null;
  uPlanarViewProj: WebGLUniformLocation | null;
  uCamPos: WebGLUniformLocation | null;
  uSunDir: WebGLUniformLocation | null;
  uSunColor: WebGLUniformLocation | null;
  uSkyZenith: WebGLUniformLocation | null;
  uSkyHorizon: WebGLUniformLocation | null;
  uSkyAmbient: WebGLUniformLocation | null;
  uGroundAmbient: WebGLUniformLocation | null;
  uFogColor: WebGLUniformLocation | null;
  uFogDensity: WebGLUniformLocation | null;
  uTint: WebGLUniformLocation | null;
  uSurfaceMode: WebGLUniformLocation | null;
  uLaneCount: WebGLUniformLocation | null;
  uTwoWay: WebGLUniformLocation | null;
  uWetness: WebGLUniformLocation | null;
  uNeonRoad: WebGLUniformLocation | null;
  uMotionBlur: WebGLUniformLocation | null;
  uTime: WebGLUniformLocation | null;
  uHeadlightPos: WebGLUniformLocation | null;
  uHeadlightDir: WebGLUniformLocation | null;
  uHeadlightActive: WebGLUniformLocation | null;
  uNormalMap: WebGLUniformLocation | null;
  uPbrMap: WebGLUniformLocation | null;
  uShadowMap: WebGLUniformLocation | null;
  uPlanarReflTex: WebGLUniformLocation | null;
  uShadowStrength: WebGLUniformLocation | null;
  uPlanarStrength: WebGLUniformLocation | null;
  uCausticsIntensity: WebGLUniformLocation | null;
  uVolumetricIntensity: WebGLUniformLocation | null;
  uRoadBaseY: WebGLUniformLocation | null;
  uClipPlaneY: WebGLUniformLocation | null;
  uClipSign: WebGLUniformLocation | null;
  uIsReflectionPass: WebGLUniformLocation | null;
  uInlineToneMap: WebGLUniformLocation | null;
}

const WHITE_TINT: ColorRGB = [1, 1, 1];
const SHADOW_MAP_SIZE = 1536;
const BLOOM_MIP_COUNT = 3;

export class Renderer3D {
  readonly gl: WebGL2RenderingContext;
  readonly canvas: HTMLCanvasElement;
  readonly pbrTextures: ProceduralPbrTextures;

  private shadowProg: WebGLProgram;
  private skyProg: WebGLProgram;
  private worldProg: WebGLProgram;
  private ghostProg: WebGLProgram;
  private particleProg: WebGLProgram;
  private vfxProg: WebGLProgram;
  private bloomPrefilterProg: WebGLProgram;
  private bloomDownsampleProg: WebGLProgram;
  private bloomUpsampleProg: WebGLProgram;
  private postCompositeProg: WebGLProgram;

  private shadowLocs: Record<string, WebGLUniformLocation | null> = {};
  private skyLocs: Record<string, WebGLUniformLocation | null> = {};
  private worldLocs: WorldUniforms;
  private ghostLocs: Record<string, WebGLUniformLocation | null> = {};
  private particleLocs: Record<string, WebGLUniformLocation | null> = {};
  private vfxLocs: Record<string, WebGLUniformLocation | null> = {};
  private bloomPrefilterLocs: Record<string, WebGLUniformLocation | null> = {};
  private bloomDownLocs: Record<string, WebGLUniformLocation | null> = {};
  private bloomUpLocs: Record<string, WebGLUniformLocation | null> = {};
  private postCompositeLocs: Record<string, WebGLUniformLocation | null> = {};

  private skyQuadVao: WebGLVertexArrayObject;
  private particleVao: WebGLVertexArrayObject;
  private particleVbo: WebGLBuffer;
  private particleFloatBuf = new Float32Array(2048 * 7);
  private particleVertCount = 0;

  private vfxVao: WebGLVertexArrayObject;
  private vfxVbo: WebGLBuffer;
  private alphaVfxBuf = new Float32Array(12288 * 10);
  private addVfxBuf = new Float32Array(12288 * 10);
  private smokeVfxBuf = new Float32Array(12288 * 10);
  private alphaVfxVertCount = 0;
  private addVfxVertCount = 0;
  private smokeVfxVertCount = 0;

  // Directional Soft Shadow Map FBO (2048x2048 DEPTH_COMPONENT24 + hardware PCF)
  private shadowFbo: WebGLFramebuffer | null = null;
  private shadowDepthTex: WebGLTexture | null = null;
  private shadowSupported = false;
  private inShadowPass = false;
  private shadowCasterCount = 0;
  private lastShadowCasters = 0;
  private readonly lightProjMat: Mat4 = mat4Create();
  private readonly lightViewMat: Mat4 = mat4Create();
  readonly lightViewProjMat: Mat4 = mat4Create();

  // Real-Time Half-Res Mirrored Planar Reflection FBO
  private planarFbo: WebGLFramebuffer | null = null;
  private planarColorTex: WebGLTexture | null = null;
  private planarDepthRb: WebGLRenderbuffer | null = null;
  private planarWidth = 0;
  private planarHeight = 0;
  private planarSupported = false;
  private inPlanarPass = false;
  private planarCasterCount = 0;
  private lastPlanarCasters = 0;
  private planarHasValidFrame = false;
  readonly planarViewProjMat: Mat4 = mat4Create();
  private roadBaseY = 0;

  // Offscreen Linear HDR (RGBA16F) MSAA + Resolve + 3-Mip Bloom Pyramid
  private msaaFbo: WebGLFramebuffer | null = null;
  private msaaColorRb: WebGLRenderbuffer | null = null;
  private msaaDepthRb: WebGLRenderbuffer | null = null;
  private resolveFbo: WebGLFramebuffer | null = null;
  private sceneColorTex: WebGLTexture | null = null;
  private bloomMips: BloomMipTarget[] = [];
  private fboWidth = 0;
  private fboHeight = 0;
  private msaaSamples = 1;
  private hdrFloatSupported = false;
  private fboSupported = true;
  private postProcessActive = false;
  private activeBloomStrength = 0.38;
  private activeExposure = 1.18;

  // Built-in shared utility meshes
  readonly glowBoxMesh: GPUMesh;
  readonly shadowMesh: GPUMesh;
  readonly cockpitMesh: GPUMesh;
  readonly steeringWheelMesh: GPUMesh;
  readonly wiperMesh: GPUMesh;
  readonly bikeCockpitMesh: GPUMesh;
  readonly bikeHandlebarsMesh: GPUMesh;
  readonly ejectedDriverMesh: GPUMesh;

  // Camera & saved camera backup for planar reflection pass
  readonly projMat: Mat4 = mat4Create();
  readonly viewMat: Mat4 = mat4Create();
  readonly viewProjMat: Mat4 = mat4Create();
  readonly invViewProjMat: Mat4 = mat4Create();
  private readonly savedProjMat: Mat4 = mat4Create();
  private readonly savedViewMat: Mat4 = mat4Create();
  private readonly savedViewProjMat: Mat4 = mat4Create();
  private readonly savedInvViewProjMat: Mat4 = mat4Create();
  private savedCamPos: ColorRGB = [0, 2, 5];
  private savedRightX = 1; private savedRightY = 0; private savedRightZ = 0;
  private savedUpX = 0; private savedUpY = 1; private savedUpZ = 0;
  private savedVpX = 0; private savedVpY = 0; private savedVpW = 1280; private savedVpH = 720;

  private lastEyeX = 0; private lastEyeY = 2; private lastEyeZ = 5;
  private lastTargetX = 0; private lastTargetY = 1; private lastTargetZ = -10;
  private lastRollRad = 0;
  private lastFovDeg = 65;

  private cockpitProjMat: Mat4 = mat4Create();
  private cockpitModelMat: Mat4 = mat4Create();
  private camRightX = 1;
  private camRightY = 0;
  private camRightZ = 0;
  private camUpX = 0;
  private camUpY = 1;
  private camUpZ = 0;

  camPos: ColorRGB = [0, 2, 5];
  private width = 1280;
  private height = 720;
  private vpX = 0;
  private vpY = 0;
  private vpW = 1280;
  private vpH = 720;

  constructor(canvas: HTMLCanvasElement) {
    this.canvas = canvas;
    const gl = canvas.getContext('webgl2', {
      antialias: true,
      alpha: false,
      depth: true,
      powerPreference: 'high-performance',
    });
    if (!gl) {
      throw new Error('WebGL2 is required to run Quickdrive 3D.');
    }
    this.gl = gl;

    // Enable linear HDR color buffer rendering when supported by GPU
    this.hdrFloatSupported = Boolean(gl.getExtension('EXT_color_buffer_float'));

    // Generate seamless procedural noise, normal map, roughness map & cavity AO textures
    this.pbrTextures = createProceduralPbrTextures(gl);

    this.shadowProg = this.createProgram(SHADOW_VERT, SHADOW_FRAG);
    this.skyProg = this.createProgram(SKY_VERT, SKY_FRAG);
    this.worldProg = this.createProgram(WORLD_VERT, WORLD_FRAG);
    this.ghostProg = this.createProgram(WORLD_VERT, GHOST_FRAG);
    this.particleProg = this.createProgram(PARTICLE_VERT, PARTICLE_FRAG);
    this.vfxProg = this.createProgram(VFX_VERT, VFX_FRAG);
    this.bloomPrefilterProg = this.createProgram(POST_BLUR_VERT, BLOOM_PREFILTER_FRAG);
    this.bloomDownsampleProg = this.createProgram(POST_BLUR_VERT, BLOOM_DOWNSAMPLE_FRAG);
    this.bloomUpsampleProg = this.createProgram(POST_BLUR_VERT, BLOOM_UPSAMPLE_FRAG);
    this.postCompositeProg = this.createProgram(POST_BLUR_VERT, POST_COMPOSITE_FRAG);

    for (const name of ['uLightViewProj', 'uModel']) {
      this.shadowLocs[name] = gl.getUniformLocation(this.shadowProg, name);
    }

    for (const name of [
      'uInvViewProj', 'uZenithColor', 'uHorizonColor', 'uGroundColor',
      'uSunDir', 'uSunColor', 'uSunSize', 'uTime', 'uSkyMode', 'uInlineToneMap',
    ]) {
      this.skyLocs[name] = gl.getUniformLocation(this.skyProg, name);
    }

    this.worldLocs = {
      uViewProj: gl.getUniformLocation(this.worldProg, 'uViewProj'),
      uModel: gl.getUniformLocation(this.worldProg, 'uModel'),
      uLightViewProj: gl.getUniformLocation(this.worldProg, 'uLightViewProj'),
      uPlanarViewProj: gl.getUniformLocation(this.worldProg, 'uPlanarViewProj'),
      uCamPos: gl.getUniformLocation(this.worldProg, 'uCamPos'),
      uSunDir: gl.getUniformLocation(this.worldProg, 'uSunDir'),
      uSunColor: gl.getUniformLocation(this.worldProg, 'uSunColor'),
      uSkyZenith: gl.getUniformLocation(this.worldProg, 'uSkyZenith'),
      uSkyHorizon: gl.getUniformLocation(this.worldProg, 'uSkyHorizon'),
      uSkyAmbient: gl.getUniformLocation(this.worldProg, 'uSkyAmbient'),
      uGroundAmbient: gl.getUniformLocation(this.worldProg, 'uGroundAmbient'),
      uFogColor: gl.getUniformLocation(this.worldProg, 'uFogColor'),
      uFogDensity: gl.getUniformLocation(this.worldProg, 'uFogDensity'),
      uTint: gl.getUniformLocation(this.worldProg, 'uTint'),
      uSurfaceMode: gl.getUniformLocation(this.worldProg, 'uSurfaceMode'),
      uLaneCount: gl.getUniformLocation(this.worldProg, 'uLaneCount'),
      uTwoWay: gl.getUniformLocation(this.worldProg, 'uTwoWay'),
      uWetness: gl.getUniformLocation(this.worldProg, 'uWetness'),
      uNeonRoad: gl.getUniformLocation(this.worldProg, 'uNeonRoad'),
      uMotionBlur: gl.getUniformLocation(this.worldProg, 'uMotionBlur'),
      uTime: gl.getUniformLocation(this.worldProg, 'uTime'),
      uHeadlightPos: gl.getUniformLocation(this.worldProg, 'uHeadlightPos'),
      uHeadlightDir: gl.getUniformLocation(this.worldProg, 'uHeadlightDir'),
      uHeadlightActive: gl.getUniformLocation(this.worldProg, 'uHeadlightActive'),
      uNormalMap: gl.getUniformLocation(this.worldProg, 'uNormalMap'),
      uPbrMap: gl.getUniformLocation(this.worldProg, 'uPbrMap'),
      uShadowMap: gl.getUniformLocation(this.worldProg, 'uShadowMap'),
      uPlanarReflTex: gl.getUniformLocation(this.worldProg, 'uPlanarReflTex'),
      uShadowStrength: gl.getUniformLocation(this.worldProg, 'uShadowStrength'),
      uPlanarStrength: gl.getUniformLocation(this.worldProg, 'uPlanarStrength'),
      uCausticsIntensity: gl.getUniformLocation(this.worldProg, 'uCausticsIntensity'),
      uVolumetricIntensity: gl.getUniformLocation(this.worldProg, 'uVolumetricIntensity'),
      uRoadBaseY: gl.getUniformLocation(this.worldProg, 'uRoadBaseY'),
      uClipPlaneY: gl.getUniformLocation(this.worldProg, 'uClipPlaneY'),
      uClipSign: gl.getUniformLocation(this.worldProg, 'uClipSign'),
      uIsReflectionPass: gl.getUniformLocation(this.worldProg, 'uIsReflectionPass'),
      uInlineToneMap: gl.getUniformLocation(this.worldProg, 'uInlineToneMap'),
    };

    // Assign dedicated non-conflicting texture units on worldProg immediately
    gl.useProgram(this.worldProg);
    gl.uniform1i(this.worldLocs.uNormalMap, 1);
    gl.uniform1i(this.worldLocs.uPbrMap, 2);
    gl.uniform1i(this.worldLocs.uShadowMap, 3);
    gl.uniform1i(this.worldLocs.uPlanarReflTex, 4);

    for (const name of ['uViewProj', 'uModel', 'uCamPos', 'uGhostColor', 'uGhostAlpha', 'uTime']) {
      this.ghostLocs[name] = gl.getUniformLocation(this.ghostProg, name);
    }

    this.particleLocs['uViewProj'] = gl.getUniformLocation(this.particleProg, 'uViewProj');
    this.particleLocs['uInlineToneMap'] = gl.getUniformLocation(this.particleProg, 'uInlineToneMap');
    this.vfxLocs['uViewProj'] = gl.getUniformLocation(this.vfxProg, 'uViewProj');
    this.vfxLocs['uTime'] = gl.getUniformLocation(this.vfxProg, 'uTime');

    for (const name of ['uSceneTex', 'uTexelSize', 'uThreshold', 'uSoftKnee']) {
      this.bloomPrefilterLocs[name] = gl.getUniformLocation(this.bloomPrefilterProg, name);
    }
    for (const name of ['uInputTex', 'uTexelSize']) {
      this.bloomDownLocs[name] = gl.getUniformLocation(this.bloomDownsampleProg, name);
    }
    for (const name of ['uInputTex', 'uTexelSize', 'uRadiusWeight']) {
      this.bloomUpLocs[name] = gl.getUniformLocation(this.bloomUpsampleProg, name);
    }
    for (const name of [
      'uSceneTex', 'uBloomTex', 'uBlurStrength', 'uSplitMode',
      'uBlurStrengthP2', 'uBloomStrength', 'uExposure',
    ]) {
      this.postCompositeLocs[name] = gl.getUniformLocation(this.postCompositeProg, name);
    }

    // Fullscreen quad VAO
    const skyVao = gl.createVertexArray()!;
    const skyVbo = gl.createBuffer()!;
    gl.bindVertexArray(skyVao);
    gl.bindBuffer(gl.ARRAY_BUFFER, skyVbo);
    gl.bufferData(
      gl.ARRAY_BUFFER,
      new Float32Array([-1, -1, 1, -1, -1, 1, -1, 1, 1, -1, 1, 1]),
      gl.STATIC_DRAW
    );
    gl.enableVertexAttribArray(0);
    gl.vertexAttribPointer(0, 2, gl.FLOAT, false, 8, 0);
    gl.bindVertexArray(null);
    this.skyQuadVao = skyVao;

    // Dynamic line/particle VAO
    const pVao = gl.createVertexArray()!;
    const pVbo = gl.createBuffer()!;
    gl.bindVertexArray(pVao);
    gl.bindBuffer(gl.ARRAY_BUFFER, pVbo);
    gl.bufferData(gl.ARRAY_BUFFER, this.particleFloatBuf.byteLength, gl.DYNAMIC_DRAW);
    gl.enableVertexAttribArray(0);
    gl.vertexAttribPointer(0, 3, gl.FLOAT, false, 28, 0);
    gl.enableVertexAttribArray(1);
    gl.vertexAttribPointer(1, 4, gl.FLOAT, false, 28, 12);
    gl.bindVertexArray(null);
    this.particleVao = pVao;
    this.particleVbo = pVbo;

    // Dynamic VFX quad/ribbon VAO
    const vVao = gl.createVertexArray()!;
    const vVbo = gl.createBuffer()!;
    gl.bindVertexArray(vVao);
    gl.bindBuffer(gl.ARRAY_BUFFER, vVbo);
    gl.bufferData(gl.ARRAY_BUFFER, this.alphaVfxBuf.byteLength, gl.DYNAMIC_DRAW);
    gl.enableVertexAttribArray(0);
    gl.vertexAttribPointer(0, 3, gl.FLOAT, false, 40, 0);
    gl.enableVertexAttribArray(1);
    gl.vertexAttribPointer(1, 4, gl.FLOAT, false, 40, 12);
    gl.enableVertexAttribArray(2);
    gl.vertexAttribPointer(2, 3, gl.FLOAT, false, 40, 28);
    gl.bindVertexArray(null);
    this.vfxVao = vVao;
    this.vfxVbo = vVbo;

    this.glowBoxMesh = this.uploadMesh(createUnitGlowBox());
    this.shadowMesh = this.uploadMesh(createDropShadowGeometry());
    this.cockpitMesh = this.uploadMesh(createCockpitGeometry());
    this.steeringWheelMesh = this.uploadMesh(createSteeringWheelGeometry());
    this.wiperMesh = this.uploadMesh(createWiperBladeGeometry());
    this.bikeCockpitMesh = this.uploadMesh(createBikeCockpitGeometry());
    this.bikeHandlebarsMesh = this.uploadMesh(createBikeHandlebarsGeometry());
    this.ejectedDriverMesh = this.uploadMesh(createEjectedDriverGeometry());

    this.initShadowMapBuffer();
    this.bindWorldMaterialTextures();

    gl.enable(gl.DEPTH_TEST);
    gl.depthFunc(gl.LEQUAL);
    gl.enable(gl.CULL_FACE);
    gl.cullFace(gl.BACK);

    this.resize();
  }

  private createProgram(vsSource: string, fsSource: string): WebGLProgram {
    const gl = this.gl;
    const vs = this.compileShader(gl.VERTEX_SHADER, vsSource);
    const fs = this.compileShader(gl.FRAGMENT_SHADER, fsSource);
    const prog = gl.createProgram()!;
    gl.attachShader(prog, vs);
    gl.attachShader(prog, fs);
    gl.linkProgram(prog);
    if (!gl.getProgramParameter(prog, gl.LINK_STATUS)) {
      const log = gl.getProgramInfoLog(prog);
      throw new Error(`Shader link error: ${log}`);
    }
    gl.deleteShader(vs);
    gl.deleteShader(fs);
    return prog;
  }

  private compileShader(type: number, source: string): WebGLShader {
    const gl = this.gl;
    const sh = gl.createShader(type)!;
    gl.shaderSource(sh, source);
    gl.compileShader(sh);
    if (!gl.getShaderParameter(sh, gl.COMPILE_STATUS)) {
      const log = gl.getShaderInfoLog(sh);
      throw new Error(`Shader compile error: ${log}`);
    }
    return sh;
  }

  private initShadowMapBuffer(): void {
    const gl = this.gl;
    const tex = gl.createTexture()!;
    gl.bindTexture(gl.TEXTURE_2D, tex);
    gl.texImage2D(
      gl.TEXTURE_2D,
      0,
      gl.DEPTH_COMPONENT24,
      SHADOW_MAP_SIZE,
      SHADOW_MAP_SIZE,
      0,
      gl.DEPTH_COMPONENT,
      gl.UNSIGNED_INT,
      null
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

    const fbo = gl.createFramebuffer()!;
    gl.bindFramebuffer(gl.FRAMEBUFFER, fbo);
    gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.DEPTH_ATTACHMENT, gl.TEXTURE_2D, tex, 0);
    gl.drawBuffers([gl.NONE]);
    gl.readBuffer(gl.NONE);
    const ok = gl.checkFramebufferStatus(gl.FRAMEBUFFER) === gl.FRAMEBUFFER_COMPLETE;
    gl.bindFramebuffer(gl.FRAMEBUFFER, null);

    this.shadowFbo = fbo;
    this.shadowDepthTex = tex;
    this.shadowSupported = ok;
  }

  private bindWorldMaterialTextures(): void {
    const gl = this.gl;
    gl.activeTexture(gl.TEXTURE1);
    gl.bindTexture(gl.TEXTURE_2D, this.pbrTextures.normalMapTex);
    gl.activeTexture(gl.TEXTURE2);
    gl.bindTexture(gl.TEXTURE_2D, this.pbrTextures.pbrDetailTex);
    gl.activeTexture(gl.TEXTURE3);
    gl.bindTexture(
      gl.TEXTURE_2D,
      (this.shadowSupported && !this.inShadowPass && this.shadowDepthTex)
        ? this.shadowDepthTex
        : this.pbrTextures.dummyShadowTex
    );
    gl.activeTexture(gl.TEXTURE4);
    gl.bindTexture(
      gl.TEXTURE_2D,
      (this.planarSupported && !this.inPlanarPass && this.planarHasValidFrame && this.planarColorTex)
        ? this.planarColorTex
        : this.pbrTextures.dummyBlackTex
    );
    gl.activeTexture(gl.TEXTURE0);
  }

  uploadMesh(geom: GeometryBuffer, dynamic: boolean = false): GPUMesh {
    const gl = this.gl;
    const vao = gl.createVertexArray()!;
    const vbo = gl.createBuffer()!;
    const ibo = gl.createBuffer()!;
    const usage = dynamic ? gl.DYNAMIC_DRAW : gl.STATIC_DRAW;

    gl.bindVertexArray(vao);
    gl.bindBuffer(gl.ARRAY_BUFFER, vbo);
    gl.bufferData(gl.ARRAY_BUFFER, geom.vertices, usage);

    const stride = 12 * 4;
    gl.enableVertexAttribArray(0);
    gl.vertexAttribPointer(0, 3, gl.FLOAT, false, stride, 0);
    gl.enableVertexAttribArray(1);
    gl.vertexAttribPointer(1, 3, gl.FLOAT, false, stride, 12);
    gl.enableVertexAttribArray(2);
    gl.vertexAttribPointer(2, 4, gl.FLOAT, false, stride, 24);
    gl.enableVertexAttribArray(3);
    gl.vertexAttribPointer(3, 2, gl.FLOAT, false, stride, 40);

    gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER, ibo);
    gl.bufferData(gl.ELEMENT_ARRAY_BUFFER, geom.indices, usage);

    gl.bindVertexArray(null);
    return { vao, vbo, ibo, indexCount: geom.indexCount };
  }

  updateMesh(mesh: GPUMesh, geom: GeometryBuffer): void {
    const gl = this.gl;
    gl.bindVertexArray(mesh.vao);
    gl.bindBuffer(gl.ARRAY_BUFFER, mesh.vbo);
    gl.bufferData(gl.ARRAY_BUFFER, geom.vertices, gl.DYNAMIC_DRAW);
    gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER, mesh.ibo);
    gl.bufferData(gl.ELEMENT_ARRAY_BUFFER, geom.indices, gl.DYNAMIC_DRAW);
    gl.bindVertexArray(null);
    mesh.indexCount = geom.indexCount;
  }

  deleteMesh(mesh: GPUMesh): void {
    const gl = this.gl;
    gl.bindVertexArray(null);
    gl.deleteVertexArray(mesh.vao);
    gl.deleteBuffer(mesh.vbo);
    gl.deleteBuffer(mesh.ibo);
  }

  resize(): void {
    const dpr = Math.min(window.devicePixelRatio || 1, 1.75);
    const w = Math.max(1, Math.floor(window.innerWidth * dpr));
    const h = Math.max(1, Math.floor(window.innerHeight * dpr));
    if (this.canvas.width !== w || this.canvas.height !== h) {
      this.canvas.width = w;
      this.canvas.height = h;
    }
    this.width = w;
    this.height = h;
    if (this.fboSupported && (this.fboWidth !== w || this.fboHeight !== h)) {
      this.ensurePostProcessBuffers(w, h);
    }
  }

  private destroyOffscreenBuffers(): void {
    const gl = this.gl;
    if (this.msaaFbo) gl.deleteFramebuffer(this.msaaFbo);
    if (this.msaaColorRb) gl.deleteRenderbuffer(this.msaaColorRb);
    if (this.msaaDepthRb) gl.deleteRenderbuffer(this.msaaDepthRb);
    if (this.resolveFbo) gl.deleteFramebuffer(this.resolveFbo);
    if (this.sceneColorTex) gl.deleteTexture(this.sceneColorTex);
    for (const mip of this.bloomMips) {
      gl.deleteFramebuffer(mip.fbo);
      gl.deleteTexture(mip.tex);
    }
    this.bloomMips = [];
    if (this.planarFbo) gl.deleteFramebuffer(this.planarFbo);
    if (this.planarColorTex) gl.deleteTexture(this.planarColorTex);
    if (this.planarDepthRb) gl.deleteRenderbuffer(this.planarDepthRb);
    this.msaaFbo = null;
    this.msaaColorRb = null;
    this.msaaDepthRb = null;
    this.resolveFbo = null;
    this.sceneColorTex = null;
    this.planarFbo = null;
    this.planarColorTex = null;
    this.planarDepthRb = null;
  }

  private ensurePostProcessBuffers(w: number, h: number): void {
    const gl = this.gl;
    this.destroyOffscreenBuffers();

    const buildWithFormat = (useFloat: boolean): boolean => {
      const internalFmt = useFloat ? gl.RGBA16F : gl.RGBA8;
      const pixelType = useFloat ? gl.HALF_FLOAT : gl.UNSIGNED_BYTE;
      const maxSamples = (gl.getParameter(gl.MAX_SAMPLES) as number) || 1;
      this.msaaSamples = Math.min(4, Math.max(1, maxSamples));

      const createLinearTex = (tw: number, th: number): WebGLTexture => {
        const t = gl.createTexture()!;
        gl.bindTexture(gl.TEXTURE_2D, t);
        gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR);
        gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR);
        gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE);
        gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
        gl.texImage2D(gl.TEXTURE_2D, 0, internalFmt, tw, th, 0, gl.RGBA, pixelType, null);
        gl.bindTexture(gl.TEXTURE_2D, null);
        return t;
      };

      const tex = createLinearTex(w, h);
      const resFbo = gl.createFramebuffer()!;
      gl.bindFramebuffer(gl.FRAMEBUFFER, resFbo);
      gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.TEXTURE_2D, tex, 0);
      this.sceneColorTex = tex;
      this.resolveFbo = resFbo;

      let sceneOk = false;
      if (this.msaaSamples > 1) {
        const mFbo = gl.createFramebuffer()!;
        const cRb = gl.createRenderbuffer()!;
        const dRb = gl.createRenderbuffer()!;
        gl.bindRenderbuffer(gl.RENDERBUFFER, cRb);
        gl.renderbufferStorageMultisample(gl.RENDERBUFFER, this.msaaSamples, internalFmt, w, h);
        gl.bindRenderbuffer(gl.RENDERBUFFER, dRb);
        gl.renderbufferStorageMultisample(gl.RENDERBUFFER, this.msaaSamples, gl.DEPTH_COMPONENT24, w, h);
        gl.bindRenderbuffer(gl.RENDERBUFFER, null);

        gl.bindFramebuffer(gl.FRAMEBUFFER, mFbo);
        gl.framebufferRenderbuffer(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.RENDERBUFFER, cRb);
        gl.framebufferRenderbuffer(gl.FRAMEBUFFER, gl.DEPTH_ATTACHMENT, gl.RENDERBUFFER, dRb);
        sceneOk = gl.checkFramebufferStatus(gl.FRAMEBUFFER) === gl.FRAMEBUFFER_COMPLETE;
        gl.bindFramebuffer(gl.FRAMEBUFFER, resFbo);
        sceneOk = sceneOk && (gl.checkFramebufferStatus(gl.FRAMEBUFFER) === gl.FRAMEBUFFER_COMPLETE);
        this.msaaFbo = mFbo;
        this.msaaColorRb = cRb;
        this.msaaDepthRb = dRb;
      } else {
        const dRb = gl.createRenderbuffer()!;
        gl.bindRenderbuffer(gl.RENDERBUFFER, dRb);
        gl.renderbufferStorage(gl.RENDERBUFFER, gl.DEPTH_COMPONENT24, w, h);
        gl.bindRenderbuffer(gl.RENDERBUFFER, null);
        gl.bindFramebuffer(gl.FRAMEBUFFER, resFbo);
        gl.framebufferRenderbuffer(gl.FRAMEBUFFER, gl.DEPTH_ATTACHMENT, gl.RENDERBUFFER, dRb);
        sceneOk = gl.checkFramebufferStatus(gl.FRAMEBUFFER) === gl.FRAMEBUFFER_COMPLETE;
        this.msaaDepthRb = dRb;
        this.msaaFbo = null;
        this.msaaColorRb = null;
      }

      if (!sceneOk) return false;

      // 3-Mip Emissive Bloom Pyramid (1/2, 1/4, 1/8 resolution)
      let bw = w;
      let bh = h;
      for (let i = 0; i < BLOOM_MIP_COUNT; i++) {
        bw = Math.max(8, bw >> 1);
        bh = Math.max(8, bh >> 1);
        const bTex = createLinearTex(bw, bh);
        const bFbo = gl.createFramebuffer()!;
        gl.bindFramebuffer(gl.FRAMEBUFFER, bFbo);
        gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.TEXTURE_2D, bTex, 0);
        if (gl.checkFramebufferStatus(gl.FRAMEBUFFER) !== gl.FRAMEBUFFER_COMPLETE) {
          return false;
        }
        this.bloomMips.push({ fbo: bFbo, tex: bTex, width: bw, height: bh });
      }

      // 1/3-Res Real-Time Planar Reflection FBO (silky glossy reflection at <0.1ms GPU cost)
      const pw = Math.max(64, Math.floor(w / 3));
      const ph = Math.max(64, Math.floor(h / 3));
      const pTex = createLinearTex(pw, ph);
      const pDepth = gl.createRenderbuffer()!;
      gl.bindRenderbuffer(gl.RENDERBUFFER, pDepth);
      gl.renderbufferStorage(gl.RENDERBUFFER, gl.DEPTH_COMPONENT24, pw, ph);
      gl.bindRenderbuffer(gl.RENDERBUFFER, null);

      const pFbo = gl.createFramebuffer()!;
      gl.bindFramebuffer(gl.FRAMEBUFFER, pFbo);
      gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.TEXTURE_2D, pTex, 0);
      gl.framebufferRenderbuffer(gl.FRAMEBUFFER, gl.DEPTH_ATTACHMENT, gl.RENDERBUFFER, pDepth);
      this.planarSupported = gl.checkFramebufferStatus(gl.FRAMEBUFFER) === gl.FRAMEBUFFER_COMPLETE;
      this.planarFbo = pFbo;
      this.planarColorTex = pTex;
      this.planarDepthRb = pDepth;
      this.planarWidth = pw;
      this.planarHeight = ph;
      this.planarHasValidFrame = false;

      return true;
    };

    if (this.hdrFloatSupported) {
      if (!buildWithFormat(true)) {
        this.destroyOffscreenBuffers();
        this.hdrFloatSupported = false;
        this.fboSupported = buildWithFormat(false);
      } else {
        this.fboSupported = true;
      }
    } else {
      this.fboSupported = buildWithFormat(false);
    }

    gl.bindFramebuffer(gl.FRAMEBUFFER, null);
    this.fboWidth = w;
    this.fboHeight = h;
    this.bindWorldMaterialTextures();
  }

  private bindSceneTarget(): void {
    const gl = this.gl;
    if (this.postProcessActive && this.fboSupported) {
      const target = this.msaaSamples > 1 ? this.msaaFbo : this.resolveFbo;
      gl.bindFramebuffer(gl.FRAMEBUFFER, target);
    } else {
      gl.bindFramebuffer(gl.FRAMEBUFFER, null);
    }
  }

  /** Set active road elevation for height-layered volumetric fog & caustics */
  setRoadElevation(roadY: number): void {
    this.roadBaseY = roadY;
  }

  /**
   * Begin Linear HDR Offscreen Scene Capture (Bloom + Peripheral Motion Blur + ACES Tone Mapping).
   */
  beginPostProcessPass(_blurP1: number = 0, _blurP2: number = 0): void {
    const gl = this.gl;
    this.resize();
    if (this.fboSupported) {
      this.postProcessActive = true;
      this.bindSceneTarget();
      gl.disable(gl.SCISSOR_TEST);
      gl.viewport(0, 0, this.width, this.height);
      gl.clearColor(0, 0, 0, 1);
      gl.clearDepth(1.0);
      gl.clear(gl.COLOR_BUFFER_BIT | gl.DEPTH_BUFFER_BIT);
    } else {
      gl.bindFramebuffer(gl.FRAMEBUFFER, null);
      this.postProcessActive = false;
    }
  }

  /**
   * Begin 2048x2048 Texel-Snapped Soft Directional Shadow Map Caster Pass.
   */
  beginShadowPass(
    focusX: number,
    focusY: number,
    focusZ: number,
    fwdX: number,
    fwdZ: number,
    sunDir: ColorRGB
  ): boolean {
    if (!this.shadowSupported || !this.shadowFbo) return false;
    const gl = this.gl;

    const fLen = Math.hypot(fwdX, fwdZ) || 1.0;
    const nfx = fwdX / fLen;
    const nfz = fwdZ / fLen;

    // Center shadow frustum 36m ahead of player/camera to cover near & mid highway
    const cx = focusX + nfx * 36.0;
    const cy = focusY;
    const cz = focusZ + nfz * 36.0;

    // Clamp effective shadow sun elevation >= 0.24 so sunset/horizon lighting casts crisp long shadows
    let lx = sunDir[0];
    let ly = Math.max(0.24, sunDir[1]);
    let lz = sunDir[2];
    const lLen = Math.hypot(lx, ly, lz) || 1.0;
    lx /= lLen; ly /= lLen; lz /= lLen;

    const halfSpan = 76.0;
    const lightDist = 125.0;
    mat4LookAt(
      this.lightViewMat,
      cx + lx * lightDist,
      cy + ly * lightDist,
      cz + lz * lightDist,
      cx,
      cy,
      cz,
      0, 1, 0
    );

    // Snap light-space origin translation to exact shadow-texel grid to eliminate shadow edge shimmering!
    const texelWorld = (halfSpan * 2.0) / SHADOW_MAP_SIZE;
    this.lightViewMat[12] = Math.floor(this.lightViewMat[12] / texelWorld) * texelWorld;
    this.lightViewMat[13] = Math.floor(this.lightViewMat[13] / texelWorld) * texelWorld;

    mat4Ortho(this.lightProjMat, -halfSpan, halfSpan, -halfSpan, halfSpan, 4.0, 260.0);
    mat4Multiply(this.lightViewProjMat, this.lightProjMat, this.lightViewMat);

    this.inShadowPass = true;
    this.shadowCasterCount = 0;

    // Unbind shadowDepthTex from TEXTURE3 while rendering into shadowFbo (prevents feedback loop)
    gl.activeTexture(gl.TEXTURE3);
    gl.bindTexture(gl.TEXTURE_2D, this.pbrTextures.dummyShadowTex);
    gl.activeTexture(gl.TEXTURE0);

    gl.bindFramebuffer(gl.FRAMEBUFFER, this.shadowFbo);
    gl.disable(gl.SCISSOR_TEST);
    gl.viewport(0, 0, SHADOW_MAP_SIZE, SHADOW_MAP_SIZE);
    gl.colorMask(false, false, false, false);
    gl.enable(gl.DEPTH_TEST);
    gl.depthMask(true);
    gl.disable(gl.BLEND);
    gl.enable(gl.CULL_FACE);
    gl.cullFace(gl.BACK);
    gl.enable(gl.POLYGON_OFFSET_FILL);
    gl.polygonOffset(2.0, 4.0);
    gl.clearDepth(1.0);
    gl.clear(gl.DEPTH_BUFFER_BIT);

    gl.useProgram(this.shadowProg);
    gl.uniformMatrix4fv(this.shadowLocs['uLightViewProj'], false, this.lightViewProjMat);
    return true;
  }

  endShadowPass(): void {
    if (!this.inShadowPass) return;
    const gl = this.gl;
    this.inShadowPass = false;
    this.lastShadowCasters = this.shadowCasterCount;

    gl.disable(gl.POLYGON_OFFSET_FILL);
    gl.colorMask(true, true, true, true);
    this.bindSceneTarget();
    gl.viewport(this.vpX, this.vpY, this.vpW, this.vpH);
    this.bindWorldMaterialTextures();
    gl.useProgram(this.worldProg);
  }

  /**
   * Begin Real-Time Half-Res Mirrored-Camera Planar Reflection Pass across `y = planeY`.
   */
  beginPlanarReflectionPass(planeY: number, atmo: SceneAtmosphere, timeSec: number): boolean {
    if (!this.planarSupported || !this.planarFbo || !this.planarColorTex) return false;
    const gl = this.gl;

    // Save main camera state
    this.savedProjMat.set(this.projMat);
    this.savedViewMat.set(this.viewMat);
    this.savedViewProjMat.set(this.viewProjMat);
    this.savedInvViewProjMat.set(this.invViewProjMat);
    this.savedCamPos[0] = this.camPos[0];
    this.savedCamPos[1] = this.camPos[1];
    this.savedCamPos[2] = this.camPos[2];
    this.savedRightX = this.camRightX; this.savedRightY = this.camRightY; this.savedRightZ = this.camRightZ;
    this.savedUpX = this.camUpX; this.savedUpY = this.camUpY; this.savedUpZ = this.camUpZ;
    this.savedVpX = this.vpX; this.savedVpY = this.vpY; this.savedVpW = this.vpW; this.savedVpH = this.vpH;

    const effPlaneY = Math.min(planeY, this.lastEyeY - 0.22);
    const reflEyeX = this.lastEyeX;
    const reflEyeY = 2.0 * effPlaneY - this.lastEyeY;
    const reflEyeZ = this.lastEyeZ;
    const reflTargetX = this.lastTargetX;
    const reflTargetY = 2.0 * effPlaneY - this.lastTargetY;
    const reflTargetZ = this.lastTargetZ;

    this.inPlanarPass = true;
    this.planarCasterCount = 0;

    // Bind fallback black texture on unit 4 so planarColorTex has zero FBO feedback loop
    gl.activeTexture(gl.TEXTURE4);
    gl.bindTexture(gl.TEXTURE_2D, this.pbrTextures.dummyBlackTex);
    gl.activeTexture(gl.TEXTURE0);

    gl.bindFramebuffer(gl.FRAMEBUFFER, this.planarFbo);
    gl.disable(gl.SCISSOR_TEST);
    this.vpX = 0;
    this.vpY = 0;
    this.vpW = this.planarWidth;
    this.vpH = this.planarHeight;
    gl.viewport(0, 0, this.planarWidth, this.planarHeight);

    // Build mirrored reflection camera (+5 deg guard-band FOV so wave ripple offsets stay in bounds)
    const reflAspect = this.planarWidth / Math.max(1, this.planarHeight);
    mat4Perspective(this.projMat, clamp(this.lastFovDeg + 5.0, 48, 122) * DEG2RAD, reflAspect, 0.30, 520.0);
    mat4LookAt(this.viewMat, reflEyeX, reflEyeY, reflEyeZ, reflTargetX, reflTargetY, reflTargetZ, 0, 1, 0);
    mat4Multiply(this.viewProjMat, this.projMat, this.viewMat);
    mat4Invert(this.invViewProjMat, this.viewProjMat);
    this.planarViewProjMat.set(this.viewProjMat);
    this.camPos[0] = reflEyeX;
    this.camPos[1] = reflEyeY;
    this.camPos[2] = reflEyeZ;

    gl.clearDepth(1.0);
    gl.clear(gl.COLOR_BUFFER_BIT | gl.DEPTH_BUFFER_BIT);

    const inlineTone = this.hdrFloatSupported ? 0 : 1;

    // 1. Draw Mirrored Skybox into Planar Reflection FBO
    gl.disable(gl.DEPTH_TEST);
    gl.depthMask(false);
    gl.disable(gl.CULL_FACE);
    gl.useProgram(this.skyProg);
    gl.uniformMatrix4fv(this.skyLocs['uInvViewProj'], false, this.invViewProjMat);
    gl.uniform3fv(this.skyLocs['uZenithColor'], atmo.zenithColor);
    gl.uniform3fv(this.skyLocs['uHorizonColor'], atmo.horizonColor);
    gl.uniform3fv(this.skyLocs['uGroundColor'], atmo.groundColor);
    gl.uniform3fv(this.skyLocs['uSunDir'], atmo.sunDir);
    gl.uniform3fv(this.skyLocs['uSunColor'], atmo.sunColor);
    gl.uniform1f(this.skyLocs['uSunSize'], atmo.sunSize);
    gl.uniform1f(this.skyLocs['uTime'], timeSec);
    gl.uniform1i(this.skyLocs['uSkyMode'], atmo.skyMode);
    gl.uniform1i(this.skyLocs['uInlineToneMap'], inlineTone);
    gl.bindVertexArray(this.skyQuadVao);
    gl.drawArrays(gl.TRIANGLES, 0, 6);
    gl.bindVertexArray(null);

    // 2. Prepare World Shader for Mirrored Geometry above `effPlaneY`
    gl.enable(gl.DEPTH_TEST);
    gl.depthMask(true);
    gl.enable(gl.CULL_FACE);
    gl.disable(gl.BLEND);

    gl.useProgram(this.worldProg);
    this.uploadWorldCommonUniforms(atmo, timeSec, inlineTone, true, effPlaneY, 1.0);
    return true;
  }

  endPlanarReflectionPass(): void {
    if (!this.inPlanarPass) return;
    const gl = this.gl;
    this.inPlanarPass = false;
    this.planarHasValidFrame = true;
    this.lastPlanarCasters = this.planarCasterCount;

    // Restore main camera state
    this.projMat.set(this.savedProjMat);
    this.viewMat.set(this.savedViewMat);
    this.viewProjMat.set(this.savedViewProjMat);
    this.invViewProjMat.set(this.savedInvViewProjMat);
    this.camPos[0] = this.savedCamPos[0];
    this.camPos[1] = this.savedCamPos[1];
    this.camPos[2] = this.savedCamPos[2];
    this.camRightX = this.savedRightX; this.camRightY = this.savedRightY; this.camRightZ = this.savedRightZ;
    this.camUpX = this.savedUpX; this.camUpY = this.savedUpY; this.camUpZ = this.savedUpZ;
    this.vpX = this.savedVpX; this.vpY = this.savedVpY; this.vpW = this.savedVpW; this.vpH = this.savedVpH;

    this.bindSceneTarget();
    gl.viewport(this.vpX, this.vpY, this.vpW, this.vpH);
    this.bindWorldMaterialTextures();
  }

  /**
   * Resolve MSAA HDR Scene -> Run 3-Mip Emissive Bloom Pyramid -> Peripheral Motion Blur + ACES Filmic Tone Mapping!
   */
  endPostProcessPass(blurP1: number, splitMode: boolean = false, blurP2: number = 0): void {
    if (!this.postProcessActive || !this.sceneColorTex || !this.resolveFbo) return;
    const gl = this.gl;
    gl.disable(gl.SCISSOR_TEST);

    // 1. Resolve MSAA HDR color buffer into linear `sceneColorTex`
    if (this.msaaSamples > 1 && this.msaaFbo) {
      gl.bindFramebuffer(gl.READ_FRAMEBUFFER, this.msaaFbo);
      gl.bindFramebuffer(gl.DRAW_FRAMEBUFFER, this.resolveFbo);
      gl.blitFramebuffer(
        0, 0, this.width, this.height,
        0, 0, this.width, this.height,
        gl.COLOR_BUFFER_BIT,
        gl.NEAREST
      );
      gl.bindFramebuffer(gl.READ_FRAMEBUFFER, null);
      gl.bindFramebuffer(gl.DRAW_FRAMEBUFFER, null);
    }

    gl.disable(gl.DEPTH_TEST);
    gl.depthMask(false);
    gl.disable(gl.CULL_FACE);
    gl.disable(gl.BLEND);
    gl.bindVertexArray(this.skyQuadVao);

    // 2. Multi-Mip Emissive Bloom Pass (Prefilter -> Downsample Pyramid -> Additive Tent Upsample)
    if (this.bloomMips.length >= BLOOM_MIP_COUNT) {
      const m0 = this.bloomMips[0];
      gl.bindFramebuffer(gl.FRAMEBUFFER, m0.fbo);
      gl.viewport(0, 0, m0.width, m0.height);
      gl.useProgram(this.bloomPrefilterProg);
      gl.activeTexture(gl.TEXTURE0);
      gl.bindTexture(gl.TEXTURE_2D, this.sceneColorTex);
      gl.uniform1i(this.bloomPrefilterLocs['uSceneTex'], 0);
      gl.uniform2f(this.bloomPrefilterLocs['uTexelSize'], 1.0 / this.width, 1.0 / this.height);
      gl.uniform1f(this.bloomPrefilterLocs['uThreshold'], this.hdrFloatSupported ? 1.02 : 0.78);
      gl.uniform1f(this.bloomPrefilterLocs['uSoftKnee'], 0.48);
      gl.drawArrays(gl.TRIANGLES, 0, 6);

      // Progressive Downsample: m0 -> m1 -> m2
      gl.useProgram(this.bloomDownsampleProg);
      gl.uniform1i(this.bloomDownLocs['uInputTex'], 0);
      for (let i = 1; i < this.bloomMips.length; i++) {
        const src = this.bloomMips[i - 1];
        const dst = this.bloomMips[i];
        gl.bindFramebuffer(gl.FRAMEBUFFER, dst.fbo);
        gl.viewport(0, 0, dst.width, dst.height);
        gl.bindTexture(gl.TEXTURE_2D, src.tex);
        gl.uniform2f(this.bloomDownLocs['uTexelSize'], 1.0 / src.width, 1.0 / src.height);
        gl.drawArrays(gl.TRIANGLES, 0, 6);
      }

      // Additive Tent Upsample: m2 -> m1 -> m0
      gl.enable(gl.BLEND);
      gl.blendFunc(gl.ONE, gl.ONE);
      gl.useProgram(this.bloomUpsampleProg);
      gl.uniform1i(this.bloomUpLocs['uInputTex'], 0);
      for (let i = this.bloomMips.length - 1; i >= 1; i--) {
        const src = this.bloomMips[i];
        const dst = this.bloomMips[i - 1];
        gl.bindFramebuffer(gl.FRAMEBUFFER, dst.fbo);
        gl.viewport(0, 0, dst.width, dst.height);
        gl.bindTexture(gl.TEXTURE_2D, src.tex);
        gl.uniform2f(this.bloomUpLocs['uTexelSize'], 1.0 / src.width, 1.0 / src.height);
        gl.uniform1f(this.bloomUpLocs['uRadiusWeight'], 0.68);
        gl.drawArrays(gl.TRIANGLES, 0, 6);
      }
      gl.disable(gl.BLEND);
    }

    // 3. Final Composite to Default Backbuffer: Peripheral Motion Blur + Bloom + ACES Filmic Tone Mapping
    gl.bindFramebuffer(gl.FRAMEBUFFER, null);
    gl.viewport(0, 0, this.width, this.height);
    gl.useProgram(this.postCompositeProg);
    gl.activeTexture(gl.TEXTURE0);
    gl.bindTexture(gl.TEXTURE_2D, this.sceneColorTex);
    gl.uniform1i(this.postCompositeLocs['uSceneTex'], 0);

    gl.activeTexture(gl.TEXTURE5);
    gl.bindTexture(
      gl.TEXTURE_2D,
      this.bloomMips.length > 0 ? this.bloomMips[0].tex : this.pbrTextures.dummyBlackTex
    );
    gl.uniform1i(this.postCompositeLocs['uBloomTex'], 5);

    gl.uniform1f(this.postCompositeLocs['uBlurStrength'], blurP1);
    gl.uniform1i(this.postCompositeLocs['uSplitMode'], splitMode ? 1 : 0);
    gl.uniform1f(this.postCompositeLocs['uBlurStrengthP2'], blurP2);
    gl.uniform1f(this.postCompositeLocs['uBloomStrength'], this.activeBloomStrength);
    gl.uniform1f(this.postCompositeLocs['uExposure'], this.hdrFloatSupported ? this.activeExposure : 1.0);

    gl.drawArrays(gl.TRIANGLES, 0, 6);
    gl.bindVertexArray(null);

    gl.activeTexture(gl.TEXTURE5);
    gl.bindTexture(gl.TEXTURE_2D, null);
    gl.activeTexture(gl.TEXTURE0);
    gl.bindTexture(gl.TEXTURE_2D, null);

    gl.enable(gl.DEPTH_TEST);
    gl.depthMask(true);
    gl.enable(gl.CULL_FACE);
    this.bindWorldMaterialTextures();
    gl.useProgram(this.worldProg);
    this.postProcessActive = false;
  }

  get canvasWidth(): number {
    return this.width;
  }

  get canvasHeight(): number {
    return this.height;
  }

  setNormalizedViewport(nx: number, ny: number, nw: number, nh: number): void {
    const gl = this.gl;
    const x0 = Math.round(nx * this.width);
    const y0 = Math.round(ny * this.height);
    const x1 = Math.round((nx + nw) * this.width);
    const y1 = Math.round((ny + nh) * this.height);
    this.vpX = x0;
    this.vpY = y0;
    this.vpW = Math.max(1, x1 - x0);
    this.vpH = Math.max(1, y1 - y0);
    gl.viewport(this.vpX, this.vpY, this.vpW, this.vpH);
    if (nx > 0 || ny > 0 || nw < 0.999 || nh < 0.999) {
      gl.enable(gl.SCISSOR_TEST);
      gl.scissor(this.vpX, this.vpY, this.vpW, this.vpH);
    } else {
      gl.disable(gl.SCISSOR_TEST);
    }
  }

  get aspect(): number {
    return this.vpW / Math.max(1, this.vpH);
  }

  setCamera(
    eyeX: number, eyeY: number, eyeZ: number,
    targetX: number, targetY: number, targetZ: number,
    rollRad: number,
    fovDeg: number
  ): void {
    this.lastEyeX = eyeX; this.lastEyeY = eyeY; this.lastEyeZ = eyeZ;
    this.lastTargetX = targetX; this.lastTargetY = targetY; this.lastTargetZ = targetZ;
    this.lastRollRad = rollRad;
    this.lastFovDeg = fovDeg;

    this.camPos[0] = eyeX;
    this.camPos[1] = eyeY;
    this.camPos[2] = eyeZ;

    let fx = targetX - eyeX;
    let fy = targetY - eyeY;
    let fz = targetZ - eyeZ;
    const fLen = Math.hypot(fx, fy, fz) || 1;
    fx /= fLen; fy /= fLen; fz /= fLen;

    let rx = -fz;
    let rz = fx;
    const rLen = Math.hypot(rx, rz) || 1;
    rx /= rLen; rz /= rLen;

    const u0x = rz * fy;
    const u0y = rz * fx - rx * fz;
    const u0z = -rx * fy;

    const cr = Math.cos(rollRad);
    const sr = Math.sin(rollRad);
    const upX = u0x * cr + rx * sr;
    const upY = u0y * cr;
    const upZ = u0z * cr + rz * sr;

    this.camRightX = rx * cr - u0x * sr;
    this.camRightY = -u0y * sr;
    this.camRightZ = rz * cr - u0z * sr;
    this.camUpX = upX;
    this.camUpY = upY;
    this.camUpZ = upZ;

    mat4Perspective(this.projMat, clamp(fovDeg, 45, 118) * DEG2RAD, this.aspect, 0.22, 680.0);
    mat4LookAt(this.viewMat, eyeX, eyeY, eyeZ, targetX, targetY, targetZ, upX, upY, upZ);
    mat4Multiply(this.viewProjMat, this.projMat, this.viewMat);
    mat4Invert(this.invViewProjMat, this.viewProjMat);
  }

  private uploadWorldCommonUniforms(
    atmo: SceneAtmosphere,
    timeSec: number,
    inlineToneMap: number,
    isReflPass: boolean,
    clipY: number,
    clipSign: number
  ): void {
    const gl = this.gl;
    gl.uniformMatrix4fv(this.worldLocs.uViewProj, false, this.viewProjMat);
    gl.uniformMatrix4fv(this.worldLocs.uLightViewProj, false, this.lightViewProjMat);
    gl.uniformMatrix4fv(this.worldLocs.uPlanarViewProj, false, this.planarViewProjMat);
    gl.uniform3fv(this.worldLocs.uCamPos, this.camPos);
    gl.uniform3fv(this.worldLocs.uSunDir, atmo.sunDir);
    gl.uniform3fv(this.worldLocs.uSunColor, atmo.sunColor);
    gl.uniform3fv(this.worldLocs.uSkyZenith, atmo.zenithColor);
    gl.uniform3fv(this.worldLocs.uSkyHorizon, atmo.horizonColor);
    gl.uniform3fv(this.worldLocs.uSkyAmbient, atmo.skyAmbient);
    gl.uniform3fv(this.worldLocs.uGroundAmbient, atmo.groundAmbient);
    gl.uniform3fv(this.worldLocs.uFogColor, atmo.fogColor);
    gl.uniform1f(this.worldLocs.uFogDensity, atmo.fogDensity);
    gl.uniform1f(this.worldLocs.uWetness, atmo.wetness);
    gl.uniform1f(this.worldLocs.uNeonRoad, atmo.neonRoad);
    gl.uniform1f(this.worldLocs.uTime, timeSec);
    gl.uniform1i(this.worldLocs.uSurfaceMode, 0);
    gl.uniform3fv(this.worldLocs.uTint, WHITE_TINT);
    gl.uniform1f(this.worldLocs.uHeadlightActive, 0.0);

    const shadowStr = (this.shadowSupported && atmo.skyMode !== 4) ? 0.94 : 0.0;
    const planarStr = (!isReflPass && this.planarSupported && this.planarHasValidFrame) ? 0.90 : 0.0;
    const causticsInt = atmo.causticsIntensity ?? 0.0;
    const volInt = atmo.volumetricIntensity ?? 1.0;

    gl.uniform1f(this.worldLocs.uShadowStrength, shadowStr);
    gl.uniform1f(this.worldLocs.uPlanarStrength, planarStr);
    gl.uniform1f(this.worldLocs.uCausticsIntensity, causticsInt);
    gl.uniform1f(this.worldLocs.uVolumetricIntensity, volInt);
    gl.uniform1f(this.worldLocs.uRoadBaseY, this.roadBaseY);
    gl.uniform1f(this.worldLocs.uClipPlaneY, clipY);
    gl.uniform1f(this.worldLocs.uClipSign, clipSign);
    gl.uniform1i(this.worldLocs.uIsReflectionPass, isReflPass ? 1 : 0);
    gl.uniform1i(this.worldLocs.uInlineToneMap, inlineToneMap);
  }

  beginFrame(atmo: SceneAtmosphere, timeSec: number, resetCanvasSize: boolean = true): void {
    const gl = this.gl;
    if (resetCanvasSize) {
      this.resize();
      this.setNormalizedViewport(0, 0, 1, 1);
    }
    this.particleVertCount = 0;
    this.alphaVfxVertCount = 0;
    this.addVfxVertCount = 0;
    this.smokeVfxVertCount = 0;

    this.activeBloomStrength = atmo.bloomStrength ?? 0.38;
    this.activeExposure = atmo.exposure ?? 1.18;
    const inlineTone = (this.postProcessActive && this.hdrFloatSupported) ? 0 : (this.postProcessActive ? 1 : 1);

    this.bindSceneTarget();
    gl.viewport(this.vpX, this.vpY, this.vpW, this.vpH);
    gl.clearDepth(1.0);
    gl.clear(gl.DEPTH_BUFFER_BIT);

    // 1. Draw Procedural FBM Skybox Dome
    gl.disable(gl.DEPTH_TEST);
    gl.depthMask(false);
    gl.disable(gl.CULL_FACE);
    gl.useProgram(this.skyProg);
    gl.uniformMatrix4fv(this.skyLocs['uInvViewProj'], false, this.invViewProjMat);
    gl.uniform3fv(this.skyLocs['uZenithColor'], atmo.zenithColor);
    gl.uniform3fv(this.skyLocs['uHorizonColor'], atmo.horizonColor);
    gl.uniform3fv(this.skyLocs['uGroundColor'], atmo.groundColor);
    gl.uniform3fv(this.skyLocs['uSunDir'], atmo.sunDir);
    gl.uniform3fv(this.skyLocs['uSunColor'], atmo.sunColor);
    gl.uniform1f(this.skyLocs['uSunSize'], atmo.sunSize);
    gl.uniform1f(this.skyLocs['uTime'], timeSec);
    gl.uniform1i(this.skyLocs['uSkyMode'], atmo.skyMode);
    gl.uniform1i(this.skyLocs['uInlineToneMap'], inlineTone);

    gl.bindVertexArray(this.skyQuadVao);
    gl.drawArrays(gl.TRIANGLES, 0, 6);
    gl.bindVertexArray(null);

    // 2. Prepare Main PBR World Shader
    gl.enable(gl.DEPTH_TEST);
    gl.depthMask(true);
    gl.enable(gl.CULL_FACE);
    gl.disable(gl.BLEND);

    this.bindWorldMaterialTextures();
    gl.useProgram(this.worldProg);
    this.uploadWorldCommonUniforms(atmo, timeSec, inlineTone, false, 0.0, 0.0);
  }

  setHeadlightBeam(
    posX: number, posY: number, posZ: number,
    dirX: number, dirY: number, dirZ: number,
    intensity: number
  ): void {
    if (this.inShadowPass) return;
    const gl = this.gl;
    gl.useProgram(this.worldProg);
    gl.uniform3f(this.worldLocs.uHeadlightPos, posX, posY, posZ);
    gl.uniform3f(this.worldLocs.uHeadlightDir, dirX, dirY, dirZ);
    gl.uniform1f(this.worldLocs.uHeadlightActive, intensity);
  }

  setRoadParams(laneCount: number, twoWay: boolean, motionBlur: number): void {
    if (this.inShadowPass) return;
    const gl = this.gl;
    gl.uniform1i(this.worldLocs.uLaneCount, laneCount);
    gl.uniform1i(this.worldLocs.uTwoWay, twoWay ? 1 : 0);
    gl.uniform1f(this.worldLocs.uMotionBlur, clamp(motionBlur, 0, 1));
  }

  drawMesh(
    mesh: GPUMesh,
    modelMat: Mat4,
    tint: ColorRGB = WHITE_TINT,
    surfaceMode: number = 0,
    doubleSided: boolean = false
  ): void {
    if (mesh.indexCount === 0) return;
    const gl = this.gl;

    // Shadow Caster Pass: skip flat road/liquid surfaces & contact shadow decals to prevent self-acne
    if (this.inShadowPass) {
      if (surfaceMode !== 0 || mesh === this.shadowMesh || mesh === this.glowBoxMesh) {
        return;
      }
      if (doubleSided) gl.disable(gl.CULL_FACE);
      gl.uniformMatrix4fv(this.shadowLocs['uModel'], false, modelMat);
      gl.bindVertexArray(mesh.vao);
      gl.drawElements(gl.TRIANGLES, mesh.indexCount, gl.UNSIGNED_INT, 0);
      gl.bindVertexArray(null);
      if (doubleSided) gl.enable(gl.CULL_FACE);
      this.shadowCasterCount++;
      return;
    }

    // Planar Reflection Pass: skip flat reflection receiver planes & contact decals
    if (this.inPlanarPass) {
      if (
        surfaceMode === 1 ||
        surfaceMode === 2 ||
        surfaceMode === 4 ||
        surfaceMode === 5 ||
        surfaceMode === 6 ||
        mesh === this.shadowMesh
      ) {
        return;
      }
      this.planarCasterCount++;
    }

    // Soft Feathered Elliptical Under-Chassis Contact Ambient Occlusion Decal
    if (mesh === this.shadowMesh) {
      gl.enable(gl.BLEND);
      gl.blendFunc(gl.SRC_ALPHA, gl.ONE_MINUS_SRC_ALPHA);
      gl.depthMask(false);
      gl.uniformMatrix4fv(this.worldLocs.uModel, false, modelMat);
      gl.uniform3fv(this.worldLocs.uTint, WHITE_TINT);
      gl.uniform1i(this.worldLocs.uSurfaceMode, 7);
      gl.bindVertexArray(mesh.vao);
      gl.drawElements(gl.TRIANGLES, mesh.indexCount, gl.UNSIGNED_INT, 0);
      gl.bindVertexArray(null);
      gl.depthMask(true);
      gl.disable(gl.BLEND);
      return;
    }

    if (doubleSided) gl.disable(gl.CULL_FACE);
    gl.uniformMatrix4fv(this.worldLocs.uModel, false, modelMat);
    gl.uniform3fv(this.worldLocs.uTint, tint);
    gl.uniform1i(this.worldLocs.uSurfaceMode, surfaceMode);
    gl.bindVertexArray(mesh.vao);
    gl.drawElements(gl.TRIANGLES, mesh.indexCount, gl.UNSIGNED_INT, 0);
    gl.bindVertexArray(null);
    if (doubleSided) gl.enable(gl.CULL_FACE);
  }

  drawGhostMesh(
    mesh: GPUMesh,
    modelMat: Mat4,
    ghostColor: ColorRGB,
    alpha: number,
    timeSec: number
  ): void {
    if (mesh.indexCount === 0 || this.inShadowPass) return;
    const gl = this.gl;
    gl.useProgram(this.ghostProg);
    gl.enable(gl.BLEND);
    gl.blendFunc(gl.SRC_ALPHA, gl.ONE_MINUS_SRC_ALPHA);
    gl.depthMask(false);

    gl.uniformMatrix4fv(this.ghostLocs['uViewProj'], false, this.viewProjMat);
    gl.uniformMatrix4fv(this.ghostLocs['uModel'], false, modelMat);
    gl.uniform3fv(this.ghostLocs['uCamPos'], this.camPos);
    gl.uniform3fv(this.ghostLocs['uGhostColor'], ghostColor);
    gl.uniform1f(this.ghostLocs['uGhostAlpha'], alpha);
    gl.uniform1f(this.ghostLocs['uTime'], timeSec);

    gl.bindVertexArray(mesh.vao);
    gl.drawElements(gl.TRIANGLES, mesh.indexCount, gl.UNSIGNED_INT, 0);
    gl.bindVertexArray(null);

    gl.depthMask(true);
    gl.disable(gl.BLEND);
    gl.useProgram(this.worldProg);
  }

  pushLine3D(
    x0: number, y0: number, z0: number,
    x1: number, y1: number, z1: number,
    r: number, g: number, b: number, a0: number, a1: number = 0.0
  ): void {
    if (this.inShadowPass || this.inPlanarPass) return;
    if (this.particleVertCount + 2 > 2048) return;
    let o = this.particleVertCount * 7;
    const buf = this.particleFloatBuf;
    buf[o++] = x0; buf[o++] = y0; buf[o++] = z0;
    buf[o++] = r;  buf[o++] = g;  buf[o++] = b; buf[o++] = a0;
    buf[o++] = x1; buf[o++] = y1; buf[o++] = z1;
    buf[o++] = r;  buf[o++] = g;  buf[o++] = b; buf[o++] = a1;
    this.particleVertCount += 2;
  }

  flushParticles(): void {
    if (this.particleVertCount === 0) return;
    const gl = this.gl;
    gl.useProgram(this.particleProg);
    gl.enable(gl.BLEND);
    gl.blendFunc(gl.SRC_ALPHA, gl.ONE);
    gl.depthMask(false);

    gl.uniformMatrix4fv(this.particleLocs['uViewProj'], false, this.viewProjMat);
    gl.uniform1i(
      this.particleLocs['uInlineToneMap'],
      (this.postProcessActive && this.hdrFloatSupported) ? 0 : 1
    );
    gl.bindVertexArray(this.particleVao);
    gl.bindBuffer(gl.ARRAY_BUFFER, this.particleVbo);
    gl.bufferSubData(
      gl.ARRAY_BUFFER,
      0,
      this.particleFloatBuf.subarray(0, this.particleVertCount * 7)
    );
    gl.drawArrays(gl.LINES, 0, this.particleVertCount);
    gl.bindVertexArray(null);

    gl.depthMask(true);
    gl.disable(gl.BLEND);
    this.particleVertCount = 0;
    gl.useProgram(this.worldProg);
  }

  pushQuadVfx(
    additive: boolean,
    x0: number, y0: number, z0: number, u0: number, v0: number,
    x1: number, y1: number, z1: number, u1: number, v1: number,
    x2: number, y2: number, z2: number, u2: number, v2: number,
    x3: number, y3: number, z3: number, u3: number, v3: number,
    r0: number, g0: number, b0: number, a0: number,
    r1: number, g1: number, b1: number, a1: number,
    mode: number
  ): void {
    if (this.inShadowPass || this.inPlanarPass) return;
    const isSmoke = !additive && mode === 1;
    const count = additive ? this.addVfxVertCount : (isSmoke ? this.smokeVfxVertCount : this.alphaVfxVertCount);
    if (count + 6 > 12288) return;
    const buf = additive ? this.addVfxBuf : (isSmoke ? this.smokeVfxBuf : this.alphaVfxBuf);
    let o = count * 10;

    buf[o++] = x0; buf[o++] = y0; buf[o++] = z0; buf[o++] = r0; buf[o++] = g0; buf[o++] = b0; buf[o++] = a0; buf[o++] = u0; buf[o++] = v0; buf[o++] = mode;
    buf[o++] = x1; buf[o++] = y1; buf[o++] = z1; buf[o++] = r0; buf[o++] = g0; buf[o++] = b0; buf[o++] = a0; buf[o++] = u1; buf[o++] = v1; buf[o++] = mode;
    buf[o++] = x2; buf[o++] = y2; buf[o++] = z2; buf[o++] = r1; buf[o++] = g1; buf[o++] = b1; buf[o++] = a1; buf[o++] = u2; buf[o++] = v2; buf[o++] = mode;

    buf[o++] = x0; buf[o++] = y0; buf[o++] = z0; buf[o++] = r0; buf[o++] = g0; buf[o++] = b0; buf[o++] = a0; buf[o++] = u0; buf[o++] = v0; buf[o++] = mode;
    buf[o++] = x2; buf[o++] = y2; buf[o++] = z2; buf[o++] = r1; buf[o++] = g1; buf[o++] = b1; buf[o++] = a1; buf[o++] = u2; buf[o++] = v2; buf[o++] = mode;
    buf[o++] = x3; buf[o++] = y3; buf[o++] = z3; buf[o++] = r1; buf[o++] = g1; buf[o++] = b1; buf[o++] = a1; buf[o++] = u3; buf[o++] = v3; buf[o++] = mode;

    if (additive) {
      this.addVfxVertCount += 6;
    } else if (isSmoke) {
      this.smokeVfxVertCount += 6;
    } else {
      this.alphaVfxVertCount += 6;
    }
  }

  pushBillboardVfx(
    additive: boolean,
    cx: number, cy: number, cz: number,
    halfW: number, halfH: number,
    rotRad: number,
    r: number, g: number, b: number, a: number,
    mode: number
  ): void {
    if (this.inShadowPass || this.inPlanarPass) return;
    const c = Math.cos(rotRad);
    const s = Math.sin(rotRad);
    const rx = (this.camRightX * c + this.camUpX * s) * halfW;
    const ry = (this.camRightY * c + this.camUpY * s) * halfW;
    const rz = (this.camRightZ * c + this.camUpZ * s) * halfW;
    const ux = (-this.camRightX * s + this.camUpX * c) * halfH;
    const uy = (-this.camRightY * s + this.camUpY * c) * halfH;
    const uz = (-this.camRightZ * s + this.camUpZ * c) * halfH;

    this.pushQuadVfx(
      additive,
      cx - rx - ux, cy - ry - uy, cz - rz - uz, 0, 0,
      cx + rx - ux, cy + ry - uy, cz + rz - uz, 1, 0,
      cx + rx + ux, cy + ry + uy, cz + rz + uz, 1, 1,
      cx - rx + ux, cy - ry + uy, cz - rz + uz, 0, 1,
      r, g, b, a,
      r, g, b, a,
      mode
    );
  }

  flushVfx(timeSec: number): void {
    if (this.alphaVfxVertCount === 0 && this.addVfxVertCount === 0 && this.smokeVfxVertCount === 0) return;
    const gl = this.gl;
    gl.useProgram(this.vfxProg);
    gl.uniformMatrix4fv(this.vfxLocs['uViewProj'], false, this.viewProjMat);
    gl.uniform1f(this.vfxLocs['uTime'], timeSec);

    gl.enable(gl.DEPTH_TEST);
    gl.depthMask(false);
    gl.disable(gl.CULL_FACE);
    gl.enable(gl.BLEND);
    gl.bindVertexArray(this.vfxVao);
    gl.bindBuffer(gl.ARRAY_BUFFER, this.vfxVbo);

    if (this.alphaVfxVertCount > 0) {
      gl.blendFunc(gl.SRC_ALPHA, gl.ONE_MINUS_SRC_ALPHA);
      gl.bufferSubData(gl.ARRAY_BUFFER, 0, this.alphaVfxBuf.subarray(0, this.alphaVfxVertCount * 10));
      gl.drawArrays(gl.TRIANGLES, 0, this.alphaVfxVertCount);
      this.alphaVfxVertCount = 0;
    }

    if (this.addVfxVertCount > 0) {
      gl.blendFunc(gl.SRC_ALPHA, gl.ONE);
      gl.bufferSubData(gl.ARRAY_BUFFER, 0, this.addVfxBuf.subarray(0, this.addVfxVertCount * 10));
      gl.drawArrays(gl.TRIANGLES, 0, this.addVfxVertCount);
      this.addVfxVertCount = 0;
    }

    if (this.smokeVfxVertCount > 0) {
      gl.blendFunc(gl.SRC_ALPHA, gl.ONE_MINUS_SRC_ALPHA);
      gl.bufferSubData(gl.ARRAY_BUFFER, 0, this.smokeVfxBuf.subarray(0, this.smokeVfxVertCount * 10));
      gl.drawArrays(gl.TRIANGLES, 0, this.smokeVfxVertCount);
      this.smokeVfxVertCount = 0;
    }

    gl.bindVertexArray(null);
    gl.depthMask(true);
    gl.enable(gl.CULL_FACE);
    gl.disable(gl.BLEND);
    gl.useProgram(this.worldProg);
  }

  get lastVfxStats(): { alphaVerts: number; addVerts: number } {
    return { alphaVerts: this.alphaVfxVertCount, addVerts: this.addVfxVertCount };
  }

  get graphicsTelemetry(): {
    hdrFloatActive: boolean;
    msaaSamples: number;
    proceduralNoiseTexSize: number;
    normalMapBound: boolean;
    roughnessAndAoBound: boolean;
    shadowMapSize: number;
    shadowSupported: boolean;
    lastShadowCasters: number;
    planarSupported: boolean;
    planarSize: [number, number];
    lastPlanarCasters: number;
    bloomMipCount: number;
    acesToneMappingActive: boolean;
  } {
    return {
      hdrFloatActive: this.hdrFloatSupported,
      msaaSamples: this.msaaSamples,
      proceduralNoiseTexSize: this.pbrTextures.resolution,
      normalMapBound: Boolean(this.pbrTextures.normalMapTex),
      roughnessAndAoBound: Boolean(this.pbrTextures.pbrDetailTex),
      shadowMapSize: SHADOW_MAP_SIZE,
      shadowSupported: this.shadowSupported,
      lastShadowCasters: this.lastShadowCasters,
      planarSupported: this.planarSupported,
      planarSize: [this.planarWidth, this.planarHeight],
      lastPlanarCasters: this.lastPlanarCasters,
      bloomMipCount: this.bloomMips.length,
      acesToneMappingActive: true,
    };
  }

  drawCockpitOverlay(
    carPaint: ColorRGB,
    steerInput: number,
    seatOffsetX: number,
    wiperPhase: number,
    washerTimer: number,
    shakeX: number,
    shakeY: number,
    atmo: SceneAtmosphere,
    headlightsOn: boolean
  ): void {
    const gl = this.gl;
    gl.clear(gl.DEPTH_BUFFER_BIT);
    this.bindWorldMaterialTextures();
    gl.useProgram(this.worldProg);

    mat4Perspective(this.cockpitProjMat, 68 * DEG2RAD, this.aspect, 0.08, 12.0);
    gl.uniformMatrix4fv(this.worldLocs.uViewProj, false, this.cockpitProjMat);
    gl.uniform3f(this.worldLocs.uCamPos, 0, 0, 0);
    gl.uniform1f(this.worldLocs.uFogDensity, 0.0);
    gl.uniform1f(this.worldLocs.uVolumetricIntensity, 0.0);
    gl.uniform1f(this.worldLocs.uShadowStrength, 0.0);
    gl.uniform1f(this.worldLocs.uPlanarStrength, 0.0);
    gl.uniform1f(this.worldLocs.uCausticsIntensity, 0.0);
    gl.uniform1f(this.worldLocs.uHeadlightActive, 0.0);
    gl.uniform1i(this.worldLocs.uInlineToneMap, 1);
    gl.uniform3f(
      this.worldLocs.uSkyAmbient,
      Math.max(atmo.skyAmbient[0], headlightsOn ? 0.28 : 0.20),
      Math.max(atmo.skyAmbient[1], headlightsOn ? 0.30 : 0.21),
      Math.max(atmo.skyAmbient[2], headlightsOn ? 0.36 : 0.26)
    );

    const shiftX = -seatOffsetX + shakeX * 0.35;
    const shiftY = -0.02 + shakeY * 0.35;

    mat4Compose(this.cockpitModelMat, shiftX, shiftY, 0, 0, 0, 0);
    this.drawMesh(this.cockpitMesh, this.cockpitModelMat, carPaint, 0, true);

    const wheelAngle = -steerInput * 1.15;
    mat4Compose(this.cockpitModelMat, shiftX - 0.36, shiftY - 0.30, -0.60, 0, -0.18, wheelAngle);
    this.drawMesh(this.steeringWheelMesh, this.cockpitModelMat, WHITE_TINT, 0, true);

    const sweepAngle = wiperPhase > 0.001
      ? -1.32 + Math.abs(Math.sin(wiperPhase * Math.PI * 2.0)) * 1.68
      : -1.36;

    for (const pivotX of [-0.42, 0.14]) {
      mat4Compose(this.cockpitModelMat, shiftX + pivotX, shiftY - 0.31, -0.86, 0, 0.35, sweepAngle);
      this.drawMesh(this.wiperMesh, this.cockpitModelMat, WHITE_TINT, 0, true);
    }

    if (washerTimer > 0.01) {
      const intensity = clamp(washerTimer / 1.8, 0, 1);
      for (let i = 0; i < 18; i++) {
        const seed = (i * 73.17) % 1;
        const nozzleX = (i % 2 === 0 ? -0.32 : 0.32) + shiftX;
        const spreadX = nozzleX + ((i * 0.37) % 1 - 0.5) * 0.55;
        const prog = ((1.8 - washerTimer) * 3.5 + seed) % 1.0;
        const y0 = shiftY - 0.32 + prog * 0.48;
        const z0 = -0.88 + prog * 0.12;
        this.pushLine3D(
          spreadX, y0, z0,
          spreadX + (spreadX - nozzleX) * 0.12, y0 + 0.055, z0 + 0.02,
          0.32, 0.88, 1.0, 0.85 * intensity, 0.15 * intensity
        );
      }
      gl.useProgram(this.particleProg);
      gl.enable(gl.BLEND);
      gl.blendFunc(gl.SRC_ALPHA, gl.ONE);
      gl.depthMask(false);
      gl.uniformMatrix4fv(this.particleLocs['uViewProj'], false, this.cockpitProjMat);
      gl.uniform1i(this.particleLocs['uInlineToneMap'], 1);
      gl.bindVertexArray(this.particleVao);
      gl.bindBuffer(gl.ARRAY_BUFFER, this.particleVbo);
      gl.bufferSubData(
        gl.ARRAY_BUFFER,
        0,
        this.particleFloatBuf.subarray(0, this.particleVertCount * 7)
      );
      gl.drawArrays(gl.LINES, 0, this.particleVertCount);
      gl.bindVertexArray(null);
      gl.depthMask(true);
      gl.disable(gl.BLEND);
      this.particleVertCount = 0;
    }
  }

  drawBikeCockpitOverlay(
    bikePaint: ColorRGB,
    barCounterSteer: number,
    shakeX: number,
    shakeY: number,
    atmo: SceneAtmosphere,
    headlightsOn: boolean
  ): void {
    const gl = this.gl;
    gl.clear(gl.DEPTH_BUFFER_BIT);
    this.bindWorldMaterialTextures();
    gl.useProgram(this.worldProg);

    mat4Perspective(this.cockpitProjMat, 72 * DEG2RAD, this.aspect, 0.06, 12.0);
    gl.uniformMatrix4fv(this.worldLocs.uViewProj, false, this.cockpitProjMat);
    gl.uniform3f(this.worldLocs.uCamPos, 0, 0, 0);
    gl.uniform1f(this.worldLocs.uFogDensity, 0.0);
    gl.uniform1f(this.worldLocs.uVolumetricIntensity, 0.0);
    gl.uniform1f(this.worldLocs.uShadowStrength, 0.0);
    gl.uniform1f(this.worldLocs.uPlanarStrength, 0.0);
    gl.uniform1f(this.worldLocs.uCausticsIntensity, 0.0);
    gl.uniform1f(this.worldLocs.uHeadlightActive, 0.0);
    gl.uniform1i(this.worldLocs.uInlineToneMap, 1);
    gl.uniform3f(
      this.worldLocs.uSkyAmbient,
      Math.max(atmo.skyAmbient[0], headlightsOn ? 0.30 : 0.22),
      Math.max(atmo.skyAmbient[1], headlightsOn ? 0.32 : 0.24),
      Math.max(atmo.skyAmbient[2], headlightsOn ? 0.38 : 0.28)
    );

    const sx = shakeX * 0.35;
    const sy = -0.02 + shakeY * 0.35;

    mat4Compose(this.cockpitModelMat, sx, sy, 0, 0, 0, 0);
    this.drawMesh(this.bikeCockpitMesh, this.cockpitModelMat, bikePaint, 0, true);

    mat4Compose(
      this.cockpitModelMat,
      sx,
      sy - 0.34,
      -0.56,
      -barCounterSteer * 0.22,
      -0.14,
      -barCounterSteer * 0.08
    );
    this.drawMesh(this.bikeHandlebarsMesh, this.cockpitModelMat, WHITE_TINT, 0, true);
  }
}
