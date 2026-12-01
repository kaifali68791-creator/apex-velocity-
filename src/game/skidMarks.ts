import * as THREE from 'three';
import { BuiltTrack } from './track';

const MAX_SEGMENTS = 1800;
const VERTS_PER_SEG = 4;
const INDICES_PER_SEG = 6;
const MAX_WHEELS = 16; // Up to 4 cars x 4 wheels

const MIN_STEP_DIST = 0.42;
const MAX_STEP_DIST = 4.2;
const ROAD_SURFACE_OFFSET = 0.024;
const HOLD_SECONDS = 10.5;
const TOTAL_LIFE_SECONDS = 16.0;

interface WheelTrailState {
  active: boolean;
  lastX: number;
  lastY: number;
  lastZ: number;
  leftX: number;
  leftY: number;
  leftZ: number;
  rightX: number;
  rightY: number;
  rightZ: number;
  lastOpacity: number;
  lastTime: number;
  vCoord: number;
}

export interface SurfaceSample {
  onRoad: boolean;
  y: number;
  upX: number;
  upY: number;
  upZ: number;
  lateralOffset: number;
  sampleIndex: number;
}

function createSkidMarkTexture(): THREE.CanvasTexture {
  const width = 128;
  const height = 64;
  const canvas = document.createElement('canvas');
  canvas.width = width;
  canvas.height = height;
  const ctx = canvas.getContext('2d')!;

  ctx.clearRect(0, 0, width, height);

  // Soft shoulder fade + realistic multi-rib tire contact patch across U (x)
  for (let x = 0; x < width; x++) {
    const u = x / (width - 1);
    // Taper smoothly to 0 at outer tire shoulders so quads have no hard rectangular edges
    const edgeFade =
      Math.min(1, u / 0.16) * Math.min(1, (1 - u) / 0.16);

    // 3 subtle rain-evacuation tread grooves matching carModel tireTreadMap proportions
    const g1 = Math.abs(u - 0.36) < 0.032 ? 0.62 : 1.0;
    const g2 = Math.abs(u - 0.5) < 0.032 ? 0.62 : 1.0;
    const g3 = Math.abs(u - 0.64) < 0.032 ? 0.62 : 1.0;
    const treadMask = Math.min(g1, g2, g3);

    // Slightly heavier contact pressure along inner & outer tread shoulders
    const shoulderWeight = 0.86 + 0.14 * Math.cos((u - 0.5) * Math.PI * 2);

    for (let y = 0; y < height; y++) {
      // Fine deterministic longitudinal rubber scrub grain
      const grainSeed = Math.sin(x * 19.37 + y * 3.17) * 43758.5453;
      const grain = 0.84 + 0.16 * (grainSeed - Math.floor(grainSeed));
      const alpha = THREE.MathUtils.clamp(edgeFade * treadMask * shoulderWeight * grain, 0, 1);

      ctx.fillStyle = `rgba(14, 15, 18, ${alpha.toFixed(3)})`;
      ctx.fillRect(x, y, 1, 1);
    }
  }

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.wrapS = THREE.ClampToEdgeWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.needsUpdate = true;
  return tex;
}

export function sampleTrackSurfaceAt(
  track: BuiltTrack,
  worldX: number,
  worldZ: number,
  hintIndex: number | undefined,
  out: SurfaceSample,
): void {
  const samples = track.samples;
  const sampleCount = samples.length;
  if (sampleCount === 0) {
    out.onRoad = false;
    return;
  }

  let bestIdx = 0;
  let bestDistSq = Infinity;

  if (hintIndex !== undefined && hintIndex >= 0 && hintIndex < sampleCount) {
    const windowRadius = 36;
    for (let offset = -windowRadius; offset <= windowRadius; offset++) {
      const idx = (hintIndex + offset + sampleCount) % sampleCount;
      const p = samples[idx].point;
      const dx = worldX - p.x;
      const dz = worldZ - p.z;
      const d2 = dx * dx + dz * dz;
      if (d2 < bestDistSq) {
        bestDistSq = d2;
        bestIdx = idx;
      }
    }
    if (bestDistSq > 46 * 46) {
      bestDistSq = Infinity;
    }
  }

  if (bestDistSq === Infinity) {
    for (let idx = 0; idx < sampleCount; idx++) {
      const p = samples[idx].point;
      const dx = worldX - p.x;
      const dz = worldZ - p.z;
      const d2 = dx * dx + dz * dz;
      if (d2 < bestDistSq) {
        bestDistSq = d2;
        bestIdx = idx;
      }
    }
  }

  const smp = samples[bestIdx];
  const dx = worldX - smp.point.x;
  const dz = worldZ - smp.point.z;
  const along = dx * smp.tangent.x + dz * smp.tangent.z;
  const lateralOffset = dx * smp.right.x + dz * smp.right.z;
  const segLen = track.totalLength / sampleCount;

  // Interpolate both forward and backward along spline so elevation matches the exact road mesh plane
  let y: number;
  let upX: number;
  let upY: number;
  let upZ: number;

  if (along >= 0) {
    const nextSmp = samples[(bestIdx + 1) % sampleCount];
    const t = THREE.MathUtils.clamp(along / segLen, 0, 1);
    y = THREE.MathUtils.lerp(smp.point.y, nextSmp.point.y, t);
    upX = THREE.MathUtils.lerp(smp.up.x, nextSmp.up.x, t);
    upY = THREE.MathUtils.lerp(smp.up.y, nextSmp.up.y, t);
    upZ = THREE.MathUtils.lerp(smp.up.z, nextSmp.up.z, t);
  } else {
    const prevSmp = samples[(bestIdx - 1 + sampleCount) % sampleCount];
    const t = THREE.MathUtils.clamp(1 + along / segLen, 0, 1);
    y = THREE.MathUtils.lerp(prevSmp.point.y, smp.point.y, t);
    upX = THREE.MathUtils.lerp(prevSmp.up.x, smp.up.x, t);
    upY = THREE.MathUtils.lerp(prevSmp.up.y, smp.up.y, t);
    upZ = THREE.MathUtils.lerp(prevSmp.up.z, smp.up.z, t);
  }

  const upLen = Math.hypot(upX, upY, upZ) || 1;
  out.onRoad = Math.abs(lateralOffset) <= track.halfWidth + 0.48;
  out.y = y;
  out.upX = upX / upLen;
  out.upY = upY / upLen;
  out.upZ = upZ / upLen;
  out.lateralOffset = lateralOffset;
  out.sampleIndex = bestIdx;
}

export class SkidMarkSystem {
  public readonly mesh: THREE.Mesh;
  private readonly geometry: THREE.BufferGeometry;
  private readonly material: THREE.ShaderMaterial;
  private readonly texture: THREE.CanvasTexture;

  private readonly positions: Float32Array;
  private readonly uvs: Float32Array;
  private readonly metas: Float32Array; // [spawnTime, opacity]
  private readonly posAttr: THREE.BufferAttribute;
  private readonly uvAttr: THREE.BufferAttribute;
  private readonly metaAttr: THREE.BufferAttribute;

  private readonly wheelStates: WheelTrailState[] = [];
  private readonly surfScratch: SurfaceSample = {
    onRoad: false,
    y: 0,
    upX: 0,
    upY: 1,
    upZ: 0,
    lateralOffset: 0,
    sampleIndex: 0,
  };

  private segmentCursor = 0;
  private dirty = false;

  constructor() {
    this.positions = new Float32Array(MAX_SEGMENTS * VERTS_PER_SEG * 3);
    this.uvs = new Float32Array(MAX_SEGMENTS * VERTS_PER_SEG * 2);
    this.metas = new Float32Array(MAX_SEGMENTS * VERTS_PER_SEG * 2);

    // Park unused vertices safely out of frame with spawnTime = -1000
    for (let i = 0; i < MAX_SEGMENTS * VERTS_PER_SEG; i++) {
      this.positions[i * 3 + 1] = -500;
      this.metas[i * 2] = -1000;
      this.metas[i * 2 + 1] = 0;
    }

    const indices = new Uint16Array(MAX_SEGMENTS * INDICES_PER_SEG);
    for (let s = 0; s < MAX_SEGMENTS; s++) {
      const vBase = s * VERTS_PER_SEG;
      const iBase = s * INDICES_PER_SEG;
      indices[iBase] = vBase;
      indices[iBase + 1] = vBase + 1;
      indices[iBase + 2] = vBase + 2;
      indices[iBase + 3] = vBase + 1;
      indices[iBase + 4] = vBase + 3;
      indices[iBase + 5] = vBase + 2;
    }

    this.geometry = new THREE.BufferGeometry();
    this.posAttr = new THREE.BufferAttribute(this.positions, 3);
    this.posAttr.setUsage(THREE.DynamicDrawUsage);
    this.uvAttr = new THREE.BufferAttribute(this.uvs, 2);
    this.uvAttr.setUsage(THREE.DynamicDrawUsage);
    this.metaAttr = new THREE.BufferAttribute(this.metas, 2);
    this.metaAttr.setUsage(THREE.DynamicDrawUsage);

    this.geometry.setAttribute('position', this.posAttr);
    this.geometry.setAttribute('uv', this.uvAttr);
    this.geometry.setAttribute('aMeta', this.metaAttr);
    this.geometry.setIndex(new THREE.BufferAttribute(indices, 1));

    this.texture = createSkidMarkTexture();
    this.material = new THREE.ShaderMaterial({
      uniforms: {
        uMap: { value: this.texture },
        uTime: { value: 0 },
        uHoldSec: { value: HOLD_SECONDS },
        uFadeSec: { value: TOTAL_LIFE_SECONDS },
        uRainDim: { value: 1.0 },
        uFogColor: { value: new THREE.Color(0xc7dff0) },
        uFogDensity: { value: 0.00112 },
      },
      transparent: true,
      depthWrite: false,
      side: THREE.DoubleSide,
      polygonOffset: true,
      polygonOffsetFactor: -4,
      polygonOffsetUnits: -4,
      vertexShader: /* glsl */ `
        attribute vec2 aMeta;
        varying vec2 vUv;
        varying vec2 vMeta;
        varying float vFogDepth;

        void main() {
          vUv = uv;
          vMeta = aMeta;
          vec4 mvPosition = modelViewMatrix * vec4(position, 1.0);
          vFogDepth = max(0.0, -mvPosition.z);
          gl_Position = projectionMatrix * mvPosition;
        }
      `,
      fragmentShader: /* glsl */ `
        uniform sampler2D uMap;
        uniform float uTime;
        uniform float uHoldSec;
        uniform float uFadeSec;
        uniform float uRainDim;
        uniform vec3 uFogColor;
        uniform float uFogDensity;
        varying vec2 vUv;
        varying vec2 vMeta;
        varying float vFogDepth;

        void main() {
          float age = uTime - vMeta.x;
          if (age < 0.0 || age >= uFadeSec) discard;

          float lifeFade = 1.0 - smoothstep(uHoldSec, uFadeSec, age);
          vec4 tex = texture2D(uMap, vUv);
          float alpha = clamp(tex.a * vMeta.y * lifeFade * uRainDim, 0.0, 0.94);
          if (alpha <= 0.005) discard;

          vec3 rubberCol = vec3(0.042, 0.044, 0.050);
          float fogFactor = 1.0 - exp(-uFogDensity * uFogDensity * vFogDepth * vFogDepth);
          rubberCol = mix(rubberCol, uFogColor, clamp(fogFactor, 0.0, 1.0));
          gl_FragColor = vec4(rubberCol, alpha);
        }
      `,
    });

    this.mesh = new THREE.Mesh(this.geometry, this.material);
    this.mesh.frustumCulled = false;
    this.mesh.renderOrder = 2;

    for (let i = 0; i < MAX_WHEELS; i++) {
      this.wheelStates.push({
        active: false,
        lastX: 0,
        lastY: 0,
        lastZ: 0,
        leftX: 0,
        leftY: 0,
        leftZ: 0,
        rightX: 0,
        rightY: 0,
        rightZ: 0,
        lastOpacity: 0,
        lastTime: 0,
        vCoord: 0,
      });
    }
  }

  public recordWheelContact(
    wheelIndex: number,
    worldX: number,
    worldZ: number,
    travelDirX: number,
    travelDirZ: number,
    tireWidth: number,
    opacity: number,
    track: BuiltTrack,
    hintIndex: number,
    timeSec: number,
  ): void {
    if (wheelIndex < 0 || wheelIndex >= MAX_WHEELS) return;
    if (opacity <= 0.02) {
      this.endWheel(wheelIndex);
      return;
    }

    const state = this.wheelStates[wheelIndex];
    sampleTrackSurfaceAt(track, worldX, worldZ, hintIndex, this.surfScratch);
    if (!this.surfScratch.onRoad) {
      state.active = false;
      return;
    }

    const dirLen = Math.hypot(travelDirX, travelDirZ);
    if (dirLen < 1e-4) return;
    const fx = travelDirX / dirLen;
    const fz = travelDirZ / dirLen;

    // Cross(forward, roadUp) gives lateral right vector tangent to sloped road surface
    let rx = -fz * this.surfScratch.upY;
    let ry = fz * this.surfScratch.upX - fx * this.surfScratch.upZ;
    let rz = fx * this.surfScratch.upY;
    const rLen = Math.hypot(rx, ry, rz) || 1;
    rx /= rLen;
    ry /= rLen;
    rz /= rLen;

    const px = worldX + this.surfScratch.upX * ROAD_SURFACE_OFFSET;
    const py = this.surfScratch.y + this.surfScratch.upY * ROAD_SURFACE_OFFSET;
    const pz = worldZ + this.surfScratch.upZ * ROAD_SURFACE_OFFSET;

    const halfW = tireWidth * 0.5;
    const curLeftX = px - rx * halfW;
    const curLeftY = py - ry * halfW;
    const curLeftZ = pz - rz * halfW;
    const curRightX = px + rx * halfW;
    const curRightY = py + ry * halfW;
    const curRightZ = pz + rz * halfW;

    if (!state.active) {
      state.active = true;
      state.lastX = px;
      state.lastY = py;
      state.lastZ = pz;
      state.leftX = curLeftX;
      state.leftY = curLeftY;
      state.leftZ = curLeftZ;
      state.rightX = curRightX;
      state.rightY = curRightY;
      state.rightZ = curRightZ;
      // Soft feathered start edge
      state.lastOpacity = opacity * 0.25;
      state.lastTime = timeSec;
      state.vCoord = 0;
      return;
    }

    const dx = px - state.lastX;
    const dy = py - state.lastY;
    const dz = pz - state.lastZ;
    const stepDist = Math.hypot(dx, dy, dz);

    if (stepDist < MIN_STEP_DIST) return;
    if (stepDist > MAX_STEP_DIST) {
      // Discontinuity (teleport or reset): restart ribbon cleanly without stretching
      state.lastX = px;
      state.lastY = py;
      state.lastZ = pz;
      state.leftX = curLeftX;
      state.leftY = curLeftY;
      state.leftZ = curLeftZ;
      state.rightX = curRightX;
      state.rightY = curRightY;
      state.rightZ = curRightZ;
      state.lastOpacity = opacity * 0.25;
      state.lastTime = timeSec;
      state.vCoord = 0;
      return;
    }

    const nextV = state.vCoord + stepDist * 0.75;
    const clampedOpacity = THREE.MathUtils.clamp(opacity, 0, 0.94);

    // Write connected quad [prevLeft, prevRight, curLeft, curRight] into ring buffer
    const seg = this.segmentCursor;
    this.segmentCursor = (this.segmentCursor + 1) % MAX_SEGMENTS;
    const vBase = seg * VERTS_PER_SEG;

    const pIdx0 = vBase * 3;
    this.positions[pIdx0] = state.leftX;
    this.positions[pIdx0 + 1] = state.leftY;
    this.positions[pIdx0 + 2] = state.leftZ;

    this.positions[pIdx0 + 3] = state.rightX;
    this.positions[pIdx0 + 4] = state.rightY;
    this.positions[pIdx0 + 5] = state.rightZ;

    this.positions[pIdx0 + 6] = curLeftX;
    this.positions[pIdx0 + 7] = curLeftY;
    this.positions[pIdx0 + 8] = curLeftZ;

    this.positions[pIdx0 + 9] = curRightX;
    this.positions[pIdx0 + 10] = curRightY;
    this.positions[pIdx0 + 11] = curRightZ;

    const uIdx0 = vBase * 2;
    this.uvs[uIdx0] = 0;
    this.uvs[uIdx0 + 1] = state.vCoord;
    this.uvs[uIdx0 + 2] = 1;
    this.uvs[uIdx0 + 3] = state.vCoord;
    this.uvs[uIdx0 + 4] = 0;
    this.uvs[uIdx0 + 5] = nextV;
    this.uvs[uIdx0 + 6] = 1;
    this.uvs[uIdx0 + 7] = nextV;

    this.metas[uIdx0] = state.lastTime;
    this.metas[uIdx0 + 1] = state.lastOpacity;
    this.metas[uIdx0 + 2] = state.lastTime;
    this.metas[uIdx0 + 3] = state.lastOpacity;
    this.metas[uIdx0 + 4] = timeSec;
    this.metas[uIdx0 + 5] = clampedOpacity;
    this.metas[uIdx0 + 6] = timeSec;
    this.metas[uIdx0 + 7] = clampedOpacity;

    state.lastX = px;
    state.lastY = py;
    state.lastZ = pz;
    state.leftX = curLeftX;
    state.leftY = curLeftY;
    state.leftZ = curLeftZ;
    state.rightX = curRightX;
    state.rightY = curRightY;
    state.rightZ = curRightZ;
    state.lastOpacity = clampedOpacity;
    state.lastTime = timeSec;
    state.vCoord = nextV;
    this.dirty = true;
  }

  public endWheel(wheelIndex: number): void {
    if (wheelIndex >= 0 && wheelIndex < MAX_WHEELS) {
      this.wheelStates[wheelIndex].active = false;
    }
  }

  public endCar(carIndex: number): void {
    const base = carIndex * 4;
    for (let w = 0; w < 4; w++) {
      this.endWheel(base + w);
    }
  }

  public update(timeSec: number, rainFactor: number, fogColor: THREE.Color, fogDensity: number): void {
    this.material.uniforms.uTime.value = timeSec;
    this.material.uniforms.uRainDim.value = THREE.MathUtils.lerp(1.0, 0.74, rainFactor);
    (this.material.uniforms.uFogColor.value as THREE.Color).copy(fogColor);
    this.material.uniforms.uFogDensity.value = fogDensity;

    if (this.dirty) {
      this.posAttr.needsUpdate = true;
      this.uvAttr.needsUpdate = true;
      this.metaAttr.needsUpdate = true;
      this.dirty = false;
    }
  }

  public clear(): void {
    for (let i = 0; i < MAX_SEGMENTS * VERTS_PER_SEG; i++) {
      this.positions[i * 3 + 1] = -500;
      this.metas[i * 2] = -1000;
      this.metas[i * 2 + 1] = 0;
    }
    for (const s of this.wheelStates) {
      s.active = false;
    }
    this.segmentCursor = 0;
    this.posAttr.needsUpdate = true;
    this.uvAttr.needsUpdate = true;
    this.metaAttr.needsUpdate = true;
    this.dirty = false;
  }

  public getLiveSegmentCount(timeSec: number): number {
    let count = 0;
    for (let s = 0; s < MAX_SEGMENTS; s++) {
      const t = this.metas[s * VERTS_PER_SEG * 2 + 4]; // leading edge spawnTime
      if (t >= 0 && timeSec - t < TOTAL_LIFE_SECONDS) {
        count++;
      }
    }
    return count;
  }

  public dispose(): void {
    this.geometry.dispose();
    this.material.dispose();
    this.texture.dispose();
  }
}
