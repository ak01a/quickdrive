/**
 * Interactive 60 FPS WebGL2 3D Dealership Turntable for the Garage!
 * Upgraded with PBR Normal/Roughness/AO Maps, Fresnel Rim Light, Stencil-Masked
 * Real-Time Turntable Planar Mirror Reflection, and ACES Filmic Tone Mapping!
 * Reuses a single persistent WebGL2 context so switching cars or revisiting Garage is 0ms.
 */

import {
  type ColorRGB,
  type Mat4,
  DEG2RAD,
  clamp,
  hexToRgb,
  mat4Compose,
  mat4Create,
  mat4LookAt,
  mat4Multiply,
  mat4Perspective,
} from '../engine/Math3D.js';
import {
  type GeometryBuffer,
  MAT_BRIGHT_GLOW,
  MAT_GLASS,
  MAT_PAINT,
  MeshBuilder,
  createDropShadowGeometry,
  createPlayerCarGeometry,
} from '../engine/MeshBuilder.js';
import {
  type ProceduralPbrTextures,
  createProceduralPbrTextures,
} from '../engine/ProceduralTextures.js';
import { WORLD_FRAG, WORLD_VERT } from '../engine/Shaders.js';
import { CAR_CATALOG, getCarById } from '../entities/CarCatalog.js';

interface ShowroomMesh {
  vao: WebGLVertexArrayObject;
  vbo: WebGLBuffer;
  ibo: WebGLBuffer;
  indexCount: number;
}

const WHITE_TINT: ColorRGB = [1, 1, 1];
const IDENTITY_MAT: Mat4 = mat4Create();

function createShowroomPedestalGeometry(): GeometryBuffer {
  const mb = new MeshBuilder();
  const segs = 36;
  const rInner = 2.68;
  const rRim = 2.82;
  const rOuter = 2.95;

  const deckCol: ColorRGB = [0.10, 0.12, 0.17];
  const spokeCol: ColorRGB = [0.17, 0.21, 0.29];
  const neonCyan: ColorRGB = [0.05, 0.90, 1.0];
  const bezelMetal: ColorRGB = [0.36, 0.42, 0.52];

  for (let i = 0; i < segs; i++) {
    const a0 = (i / segs) * Math.PI * 2;
    const a1 = ((i + 1) / segs) * Math.PI * 2;
    const c0 = Math.cos(a0), s0 = Math.sin(a0);
    const c1 = Math.cos(a1), s1 = Math.sin(a1);

    const rMid = rInner * 0.48;
    mb.addQuad(
      [0, -0.005, 0],
      [c1 * rMid, -0.005, s1 * rMid],
      [c0 * rMid, -0.005, s0 * rMid],
      [0, -0.005, 0],
      i % 2 === 0 ? deckCol : [0.12, 0.14, 0.20],
      MAT_PAINT
    );
    mb.addQuad(
      [c0 * rMid, -0.005, s0 * rMid],
      [c1 * rMid, -0.005, s1 * rMid],
      [c1 * rInner, -0.005, s1 * rInner],
      [c0 * rInner, -0.005, s0 * rInner],
      i % 3 === 0 ? spokeCol : deckCol,
      MAT_GLASS
    );

    mb.addQuad(
      [c0 * rInner, 0.002, s0 * rInner],
      [c1 * rInner, 0.002, s1 * rInner],
      [c1 * rRim, 0.002, s1 * rRim],
      [c0 * rRim, 0.002, s0 * rRim],
      neonCyan,
      MAT_BRIGHT_GLOW
    );

    mb.addQuad(
      [c0 * rRim, 0.002, s0 * rRim],
      [c1 * rRim, 0.002, s1 * rRim],
      [c1 * rOuter, -0.14, s1 * rOuter],
      [c0 * rOuter, -0.14, s0 * rOuter],
      bezelMetal,
      MAT_GLASS
    );
  }

  return mb.build();
}

export class GarageShowroom3D {
  readonly canvas: HTMLCanvasElement;
  private gl: WebGL2RenderingContext | null = null;
  private prog: WebGLProgram | null = null;
  private pbrTextures: ProceduralPbrTextures | null = null;
  private locs: Record<string, WebGLUniformLocation | null> = {};

  private vehicleMeshes = new Map<string, ShowroomMesh>();
  private pedestalMesh: ShowroomMesh | null = null;
  private shadowMesh: ShowroomMesh | null = null;

  private activeCarId = 'hachi-ae86';
  private activePaintRgb: ColorRGB = [0.97, 0.98, 0.99];
  private reflectTintRgb: ColorRGB = [0.35, 0.36, 0.40];
  private autoSpin = true;
  private turntableYaw = 0.58;
  private targetPitch = 0.24;
  private dragging = false;
  private lastPointerX = 0;
  private lastPointerY = 0;

  private revActive = false;
  private revRpmNorm = 0;

  private rafId = 0;
  private lastTimeMs = 0;
  private running = false;
  private renderedFrames = 0;

  private projMat: Mat4 = mat4Create();
  private viewMat: Mat4 = mat4Create();
  private viewProjMat: Mat4 = mat4Create();
  private modelMat: Mat4 = mat4Create();

  constructor() {
    this.canvas = document.createElement('canvas');
    this.canvas.id = 'garage-showroom-canvas';
    this.canvas.className = 'garage-showroom-canvas';
    this.initWebGL();
    this.bindOrbitEvents();
    this.tick = this.tick.bind(this);
  }

  private initWebGL(): void {
    const gl = this.canvas.getContext('webgl2', {
      antialias: true,
      alpha: true,
      depth: true,
      stencil: true,
      premultipliedAlpha: false,
    });
    if (!gl) return;
    this.gl = gl;

    const vs = this.compile(gl, gl.VERTEX_SHADER, WORLD_VERT);
    const fs = this.compile(gl, gl.FRAGMENT_SHADER, WORLD_FRAG);
    const prog = gl.createProgram()!;
    gl.attachShader(prog, vs);
    gl.attachShader(prog, fs);
    gl.linkProgram(prog);
    gl.deleteShader(vs);
    gl.deleteShader(fs);
    if (!gl.getProgramParameter(prog, gl.LINK_STATUS)) {
      return;
    }
    this.prog = prog;
    this.pbrTextures = createProceduralPbrTextures(gl);

    for (const u of [
      'uViewProj', 'uModel', 'uLightViewProj', 'uPlanarViewProj',
      'uCamPos', 'uSunDir', 'uSunColor',
      'uSkyZenith', 'uSkyHorizon', 'uSkyAmbient', 'uGroundAmbient',
      'uFogColor', 'uFogDensity', 'uTint', 'uSurfaceMode',
      'uWetness', 'uNeonRoad', 'uMotionBlur', 'uTime', 'uHeadlightActive',
      'uNormalMap', 'uPbrMap', 'uShadowMap', 'uPlanarReflTex',
      'uShadowStrength', 'uPlanarStrength', 'uCausticsIntensity',
      'uVolumetricIntensity', 'uRoadBaseY', 'uClipPlaneY', 'uClipSign',
      'uIsReflectionPass', 'uInlineToneMap',
    ]) {
      this.locs[u] = gl.getUniformLocation(prog, u);
    }

    gl.useProgram(prog);
    gl.uniform1i(this.locs['uNormalMap'], 1);
    gl.uniform1i(this.locs['uPbrMap'], 2);
    gl.uniform1i(this.locs['uShadowMap'], 3);
    gl.uniform1i(this.locs['uPlanarReflTex'], 4);

    for (const c of CAR_CATALOG) {
      this.vehicleMeshes.set(c.id, this.upload(gl, createPlayerCarGeometry(c.mesh, true)));
    }
    this.pedestalMesh = this.upload(gl, createShowroomPedestalGeometry());
    this.shadowMesh = this.upload(gl, createDropShadowGeometry());

    gl.enable(gl.DEPTH_TEST);
    gl.depthFunc(gl.LEQUAL);
    gl.enable(gl.CULL_FACE);
    gl.cullFace(gl.BACK);
  }

  private compile(gl: WebGL2RenderingContext, type: number, src: string): WebGLShader {
    const sh = gl.createShader(type)!;
    gl.shaderSource(sh, src);
    gl.compileShader(sh);
    return sh;
  }

  private upload(gl: WebGL2RenderingContext, geom: GeometryBuffer): ShowroomMesh {
    const vao = gl.createVertexArray()!;
    const vbo = gl.createBuffer()!;
    const ibo = gl.createBuffer()!;
    gl.bindVertexArray(vao);
    gl.bindBuffer(gl.ARRAY_BUFFER, vbo);
    gl.bufferData(gl.ARRAY_BUFFER, geom.vertices, gl.STATIC_DRAW);
    const stride = 48;
    gl.enableVertexAttribArray(0);
    gl.vertexAttribPointer(0, 3, gl.FLOAT, false, stride, 0);
    gl.enableVertexAttribArray(1);
    gl.vertexAttribPointer(1, 3, gl.FLOAT, false, stride, 12);
    gl.enableVertexAttribArray(2);
    gl.vertexAttribPointer(2, 4, gl.FLOAT, false, stride, 24);
    gl.enableVertexAttribArray(3);
    gl.vertexAttribPointer(3, 2, gl.FLOAT, false, stride, 40);
    gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER, ibo);
    gl.bufferData(gl.ELEMENT_ARRAY_BUFFER, geom.indices, gl.STATIC_DRAW);
    gl.bindVertexArray(null);
    return { vao, vbo, ibo, indexCount: geom.indexCount };
  }

  private bindOrbitEvents(): void {
    this.canvas.addEventListener('pointerdown', (e) => {
      this.dragging = true;
      this.autoSpin = false;
      this.lastPointerX = e.clientX;
      this.lastPointerY = e.clientY;
      try {
        this.canvas.setPointerCapture(e.pointerId);
      } catch {
        // Ignore synthetic pointer events
      }
    });

    this.canvas.addEventListener('pointermove', (e) => {
      if (!this.dragging) return;
      const dx = e.clientX - this.lastPointerX;
      const dy = e.clientY - this.lastPointerY;
      this.lastPointerX = e.clientX;
      this.lastPointerY = e.clientY;
      this.turntableYaw += dx * 0.011;
      this.targetPitch = clamp(this.targetPitch + dy * 0.005, 0.08, 0.52);
    });

    const stopDrag = (): void => {
      this.dragging = false;
    };
    this.canvas.addEventListener('pointerup', stopDrag);
    this.canvas.addEventListener('pointercancel', stopDrag);
  }

  mountInto(container: HTMLElement, carId: string, hexColor: string): void {
    this.setVehicle(carId, hexColor);
    if (this.canvas.parentElement !== container) {
      container.innerHTML = '';
      container.appendChild(this.canvas);
    }
    if (!this.running) {
      this.running = true;
      this.lastTimeMs = performance.now();
      this.renderFrame(0.016, this.lastTimeMs * 0.001);
      this.rafId = requestAnimationFrame(this.tick);
    } else {
      this.renderFrame(0.016, performance.now() * 0.001);
    }
  }

  setVehicle(carId: string, hexColor: string): void {
    this.activeCarId = carId;
    this.activePaintRgb = hexToRgb(hexColor);
  }

  setAnglePreset(preset: 'front34' | 'side' | 'rear' | 'spin'): void {
    if (preset === 'spin') {
      this.autoSpin = true;
      return;
    }
    this.autoSpin = false;
    if (preset === 'front34') {
      this.turntableYaw = 0.62;
      this.targetPitch = 0.23;
    } else if (preset === 'side') {
      this.turntableYaw = Math.PI * 0.5;
      this.targetPitch = 0.16;
    } else if (preset === 'rear') {
      this.turntableYaw = Math.PI - 0.55;
      this.targetPitch = 0.22;
    }
  }

  setRevState(active: boolean, rpmNorm: number): void {
    this.revActive = active;
    this.revRpmNorm = rpmNorm;
  }

  pause(): void {
    this.running = false;
    this.dragging = false;
    this.revActive = false;
    if (this.rafId) {
      cancelAnimationFrame(this.rafId);
      this.rafId = 0;
    }
  }

  get telemetry(): { ready: boolean; activeCarId: string; renderedFrames: number; width: number; height: number } {
    return {
      ready: Boolean(this.gl && this.prog && this.vehicleMeshes.has(this.activeCarId)),
      activeCarId: this.activeCarId,
      renderedFrames: this.renderedFrames,
      width: this.canvas.width,
      height: this.canvas.height,
    };
  }

  private tick(nowMs: number): void {
    if (!this.running || !this.canvas.isConnected) {
      this.pause();
      return;
    }
    const dt = Math.min(0.05, Math.max(0.001, (nowMs - this.lastTimeMs) * 0.001));
    this.lastTimeMs = nowMs;
    this.renderFrame(dt, nowMs * 0.001);
    this.rafId = requestAnimationFrame(this.tick);
  }

  renderFrame(dt: number, timeSec: number): void {
    const gl = this.gl;
    const prog = this.prog;
    const pbr = this.pbrTextures;
    if (!gl || !prog || !pbr || !this.pedestalMesh || !this.shadowMesh) return;

    const rect = this.canvas.getBoundingClientRect();
    const dpr = Math.min(window.devicePixelRatio || 1, 1.75);
    const w = Math.max(260, Math.floor((rect.width || 420) * dpr));
    const h = Math.max(200, Math.floor((rect.height || 300) * dpr));
    if (this.canvas.width !== w || this.canvas.height !== h) {
      this.canvas.width = w;
      this.canvas.height = h;
    }

    if (this.autoSpin && !this.dragging) {
      this.turntableYaw = (this.turntableYaw + dt * 0.48) % (Math.PI * 2);
    }

    const spec = getCarById(this.activeCarId);
    const isBike = spec.vehicleType === 'bike';
    const dist = isBike ? 3.35 : 5.05;
    const lookY = isBike ? 0.56 : 0.54;
    const eyeX = Math.sin(this.turntableYaw) * Math.cos(this.targetPitch) * dist;
    const eyeY = lookY + Math.sin(this.targetPitch) * dist;
    const eyeZ = -Math.cos(this.turntableYaw) * Math.cos(this.targetPitch) * dist;

    mat4Perspective(this.projMat, 42 * DEG2RAD, w / Math.max(1, h), 0.15, 50.0);
    mat4LookAt(this.viewMat, eyeX, eyeY, eyeZ, 0, lookY, 0, 0, 1, 0);
    mat4Multiply(this.viewProjMat, this.projMat, this.viewMat);

    gl.viewport(0, 0, w, h);
    gl.clearColor(0.03, 0.05, 0.10, 0.72);
    gl.clearDepth(1.0);
    gl.clearStencil(0);
    gl.clear(gl.COLOR_BUFFER_BIT | gl.DEPTH_BUFFER_BIT | gl.STENCIL_BUFFER_BIT);

    gl.useProgram(prog);
    gl.activeTexture(gl.TEXTURE1);
    gl.bindTexture(gl.TEXTURE_2D, pbr.normalMapTex);
    gl.activeTexture(gl.TEXTURE2);
    gl.bindTexture(gl.TEXTURE_2D, pbr.pbrDetailTex);
    gl.activeTexture(gl.TEXTURE3);
    gl.bindTexture(gl.TEXTURE_2D, pbr.dummyShadowTex);
    gl.activeTexture(gl.TEXTURE4);
    gl.bindTexture(gl.TEXTURE_2D, pbr.dummyBlackTex);
    gl.activeTexture(gl.TEXTURE0);

    gl.uniformMatrix4fv(this.locs['uViewProj'], false, this.viewProjMat);
    gl.uniformMatrix4fv(this.locs['uLightViewProj'], false, IDENTITY_MAT);
    gl.uniformMatrix4fv(this.locs['uPlanarViewProj'], false, IDENTITY_MAT);
    gl.uniform3f(this.locs['uCamPos'], eyeX, eyeY, eyeZ);
    gl.uniform3f(this.locs['uSunDir'], 0.42, 0.76, -0.50);
    gl.uniform3f(this.locs['uSunColor'], 1.0, 0.97, 0.92);
    gl.uniform3f(this.locs['uSkyZenith'], 0.10, 0.22, 0.45);
    gl.uniform3f(this.locs['uSkyHorizon'], 0.32, 0.72, 0.96);
    gl.uniform3f(this.locs['uSkyAmbient'], 0.56, 0.62, 0.74);
    gl.uniform3f(this.locs['uGroundAmbient'], 0.24, 0.28, 0.36);
    gl.uniform3f(this.locs['uFogColor'], 0.04, 0.06, 0.12);
    gl.uniform1f(this.locs['uFogDensity'], 0.0);
    gl.uniform1f(this.locs['uWetness'], 0.18);
    gl.uniform1f(this.locs['uNeonRoad'], 0.0);
    gl.uniform1f(this.locs['uMotionBlur'], 0.0);
    gl.uniform1f(this.locs['uTime'], timeSec);
    gl.uniform1f(this.locs['uHeadlightActive'], 0.0);
    gl.uniform1f(this.locs['uShadowStrength'], 0.0);
    gl.uniform1f(this.locs['uPlanarStrength'], 0.0);
    gl.uniform1f(this.locs['uCausticsIntensity'], 0.0);
    gl.uniform1f(this.locs['uVolumetricIntensity'], 0.0);
    gl.uniform1f(this.locs['uRoadBaseY'], 0.0);
    gl.uniform1f(this.locs['uClipPlaneY'], 0.0);
    gl.uniform1f(this.locs['uClipSign'], 0.0);
    gl.uniform1i(this.locs['uIsReflectionPass'], 0);
    gl.uniform1i(this.locs['uInlineToneMap'], 1);
    gl.uniform1i(this.locs['uSurfaceMode'], 0);

    const mesh = this.vehicleMeshes.get(spec.id);
    const revRoll = this.revActive
      ? Math.sin(timeSec * 58.0) * (0.008 + this.revRpmNorm * 0.018)
      : 0;
    const revPitch = this.revActive ? -this.revRpmNorm * 0.014 : 0;
    const bikeStandRoll = isBike && !this.revActive ? -0.06 : revRoll;

    // 1. Turntable Pedestal (writes stencil = 1 for real-time floor planar reflection!)
    gl.enable(gl.STENCIL_TEST);
    gl.stencilFunc(gl.ALWAYS, 1, 0xff);
    gl.stencilOp(gl.KEEP, gl.KEEP, gl.REPLACE);
    gl.disable(gl.CULL_FACE);
    mat4Compose(this.modelMat, 0, 0, 0, 0, 0, 0);
    gl.uniformMatrix4fv(this.locs['uModel'], false, this.modelMat);
    gl.uniform3fv(this.locs['uTint'], WHITE_TINT);
    gl.bindVertexArray(this.pedestalMesh.vao);
    gl.drawElements(gl.TRIANGLES, this.pedestalMesh.indexCount, gl.UNSIGNED_INT, 0);

    // 2. Stencil-Masked Real-Time Planar Reflection of Vehicle inside Glossy Turntable Floor!
    if (mesh) {
      gl.clear(gl.DEPTH_BUFFER_BIT);
      gl.stencilFunc(gl.EQUAL, 1, 0xff);
      gl.stencilOp(gl.KEEP, gl.KEEP, gl.KEEP);
      gl.enable(gl.CULL_FACE);
      gl.frontFace(gl.CW);
      gl.enable(gl.BLEND);
      gl.blendFunc(gl.ONE, gl.ONE_MINUS_SRC_COLOR);

      this.reflectTintRgb[0] = this.activePaintRgb[0] * 0.24;
      this.reflectTintRgb[1] = this.activePaintRgb[1] * 0.24;
      this.reflectTintRgb[2] = this.activePaintRgb[2] * 0.26;

      mat4Compose(this.modelMat, 0, -0.016, 0, 0, -revPitch, -bikeStandRoll, 1, -1, 1);
      gl.uniformMatrix4fv(this.locs['uModel'], false, this.modelMat);
      gl.uniform3fv(this.locs['uTint'], this.reflectTintRgb);
      gl.uniform1f(this.locs['uClipPlaneY'], 0.0);
      gl.uniform1f(this.locs['uClipSign'], -1.0);
      gl.bindVertexArray(mesh.vao);
      gl.drawElements(gl.TRIANGLES, this.pedestalMesh ? mesh.indexCount : 0, gl.UNSIGNED_INT, 0);

      gl.uniform1f(this.locs['uClipSign'], 0.0);
      gl.frontFace(gl.CCW);
      gl.disable(gl.BLEND);
    }
    gl.disable(gl.STENCIL_TEST);

    // Restore true pedestal depth buffer so upright tires sit cleanly on top of deck
    gl.clear(gl.DEPTH_BUFFER_BIT);
    gl.colorMask(false, false, false, false);
    gl.disable(gl.CULL_FACE);
    mat4Compose(this.modelMat, 0, 0, 0, 0, 0, 0);
    gl.uniformMatrix4fv(this.locs['uModel'], false, this.modelMat);
    gl.bindVertexArray(this.pedestalMesh.vao);
    gl.drawElements(gl.TRIANGLES, this.pedestalMesh.indexCount, gl.UNSIGNED_INT, 0);
    gl.colorMask(true, true, true, true);

    // 3. Soft Feathered Elliptical Vehicle Contact Ambient Occlusion Decal
    gl.enable(gl.BLEND);
    gl.blendFunc(gl.SRC_ALPHA, gl.ONE_MINUS_SRC_ALPHA);
    gl.depthMask(false);
    const shW = isBike ? spec.hitboxWidth * 0.58 : spec.hitboxWidth * 1.08;
    mat4Compose(this.modelMat, 0, 0.014, 0, 0, 0, 0, shW, 1.0, spec.hitboxLength * 1.02);
    gl.uniformMatrix4fv(this.locs['uModel'], false, this.modelMat);
    gl.uniform1i(this.locs['uSurfaceMode'], 7);
    gl.bindVertexArray(this.shadowMesh.vao);
    gl.drawElements(gl.TRIANGLES, this.shadowMesh.indexCount, gl.UNSIGNED_INT, 0);
    gl.uniform1i(this.locs['uSurfaceMode'], 0);
    gl.depthMask(true);
    gl.disable(gl.BLEND);

    // 4. Sculpted 3D Car or Superbike + Live Torque Vibration + ACES Filmic Tone Mapping!
    gl.enable(gl.CULL_FACE);
    if (mesh) {
      mat4Compose(this.modelMat, 0, 0.01, 0, 0, revPitch, bikeStandRoll);
      gl.uniformMatrix4fv(this.locs['uModel'], false, this.modelMat);
      gl.uniform3fv(this.locs['uTint'], this.activePaintRgb);
      gl.bindVertexArray(mesh.vao);
      gl.drawElements(gl.TRIANGLES, mesh.indexCount, gl.UNSIGNED_INT, 0);
    }

    gl.bindVertexArray(null);
    this.renderedFrames++;
  }
}
