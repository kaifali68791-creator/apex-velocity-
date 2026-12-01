import * as THREE from 'three';

interface ParticleSlot {
  active: boolean;
  age: number;
  maxAge: number;
  px: number;
  py: number;
  pz: number;
  vx: number;
  vy: number;
  vz: number;
  startScale: number;
  endScale: number;
  color: THREE.Color;
}

const POOL_SIZE = 160;
const _dummy = new THREE.Object3D();

export class ParticlePool {
  public readonly mesh: THREE.InstancedMesh;
  private readonly geometry: THREE.BufferGeometry;
  private readonly material: THREE.MeshBasicMaterial;
  private readonly slots: ParticleSlot[] = [];
  private cursor = 0;

  constructor() {
    this.geometry = new THREE.IcosahedronGeometry(0.28, 0);
    this.material = new THREE.MeshBasicMaterial({
      color: 0xffffff,
      transparent: true,
      opacity: 0.72,
      depthWrite: false,
    });
    this.mesh = new THREE.InstancedMesh(this.geometry, this.material, POOL_SIZE);
    this.mesh.frustumCulled = false;

    const zeroColor = new THREE.Color(0xffffff);
    for (let i = 0; i < POOL_SIZE; i++) {
      this.slots.push({
        active: false,
        age: 0,
        maxAge: 0.5,
        px: 0,
        py: -100,
        pz: 0,
        vx: 0,
        vy: 0,
        vz: 0,
        startScale: 0.5,
        endScale: 1.5,
        color: new THREE.Color(0xffffff),
      });
      _dummy.position.set(0, -100, 0);
      _dummy.scale.setScalar(0.0001);
      _dummy.updateMatrix();
      this.mesh.setMatrixAt(i, _dummy.matrix);
      this.mesh.setColorAt(i, zeroColor);
    }
    this.mesh.instanceMatrix.needsUpdate = true;
    if (this.mesh.instanceColor) this.mesh.instanceColor.needsUpdate = true;
  }

  public spawn(
    x: number,
    y: number,
    z: number,
    vx: number,
    vy: number,
    vz: number,
    hexColor: number,
    startScale: number,
    endScale: number,
    maxAge: number,
  ): void {
    const slot = this.slots[this.cursor];
    this.cursor = (this.cursor + 1) % POOL_SIZE;

    slot.active = true;
    slot.age = 0;
    slot.maxAge = maxAge;
    slot.px = x;
    slot.py = y;
    slot.pz = z;
    slot.vx = vx;
    slot.vy = vy;
    slot.vz = vz;
    slot.startScale = startScale;
    slot.endScale = endScale;
    slot.color.setHex(hexColor);
    this.mesh.setColorAt((this.cursor - 1 + POOL_SIZE) % POOL_SIZE, slot.color);
  }

  public update(dt: number): void {
    let anyColorDirty = false;
    for (let i = 0; i < POOL_SIZE; i++) {
      const s = this.slots[i];
      if (!s.active) {
        _dummy.position.set(0, -120, 0);
        _dummy.scale.setScalar(0.0001);
        _dummy.updateMatrix();
        this.mesh.setMatrixAt(i, _dummy.matrix);
        continue;
      }

      s.age += dt;
      if (s.age >= s.maxAge) {
        s.active = false;
        _dummy.position.set(0, -120, 0);
        _dummy.scale.setScalar(0.0001);
        _dummy.updateMatrix();
        this.mesh.setMatrixAt(i, _dummy.matrix);
        continue;
      }

      const t = s.age / s.maxAge;
      s.px += s.vx * dt;
      s.py += s.vy * dt;
      s.pz += s.vz * dt;
      s.vy *= 0.96;

      const scale = THREE.MathUtils.lerp(s.startScale, s.endScale, t) * (1 - t * 0.65);
      _dummy.position.set(s.px, s.py, s.pz);
      _dummy.rotation.set(s.age * 3, s.age * 2, 0);
      _dummy.scale.setScalar(Math.max(0.01, scale));
      _dummy.updateMatrix();
      this.mesh.setMatrixAt(i, _dummy.matrix);
      anyColorDirty = true;
    }

    this.mesh.instanceMatrix.needsUpdate = true;
    if (anyColorDirty && this.mesh.instanceColor) {
      this.mesh.instanceColor.needsUpdate = true;
    }
  }

  public dispose(): void {
    this.geometry.dispose();
    this.material.dispose();
  }
}

interface SmokeSlot {
  active: boolean;
  age: number;
  maxAge: number;
  px: number;
  py: number;
  pz: number;
  vx: number;
  vy: number;
  vz: number;
  startSize: number;
  endSize: number;
  baseAlpha: number;
  rot: number;
  rotSpeed: number;
  shade: number;
}

const SMOKE_POOL_SIZE = 280;

function createSmokePuffTexture(): THREE.CanvasTexture {
  const size = 128;
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d')!;

  ctx.clearRect(0, 0, size, size);
  // Multi-lobe organic cloud puff for soft billowing smoke without blocky edges
  const lobes: Array<[number, number, number, number]> = [
    [64, 64, 56, 0.55],
    [48, 56, 36, 0.34],
    [80, 58, 34, 0.32],
    [60, 78, 38, 0.30],
    [74, 44, 28, 0.25],
  ];
  for (const [cx, cy, r, peak] of lobes) {
    const g = ctx.createRadialGradient(cx, cy, 2, cx, cy, r);
    g.addColorStop(0, `rgba(255, 255, 255, ${peak})`);
    g.addColorStop(0.45, `rgba(248, 250, 252, ${peak * 0.55})`);
    g.addColorStop(0.8, `rgba(240, 244, 248, ${peak * 0.14})`);
    g.addColorStop(1, 'rgba(240, 244, 248, 0)');
    ctx.fillStyle = g;
    ctx.fillRect(0, 0, size, size);
  }

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.wrapS = THREE.ClampToEdgeWrapping;
  tex.wrapT = THREE.ClampToEdgeWrapping;
  tex.needsUpdate = true;
  return tex;
}

export class TireSmokePool {
  public readonly mesh: THREE.Mesh;
  private readonly geometry: THREE.InstancedBufferGeometry;
  private readonly material: THREE.ShaderMaterial;
  private readonly texture: THREE.CanvasTexture;
  private readonly centerSizeAttr: THREE.InstancedBufferAttribute;
  private readonly alphaRotShadeAttr: THREE.InstancedBufferAttribute;
  private readonly centerSizeData: Float32Array;
  private readonly alphaRotShadeData: Float32Array;
  private readonly slots: SmokeSlot[] = [];
  private cursor = 0;

  constructor() {
    const basePlane = new THREE.PlaneGeometry(1, 1);
    this.geometry = new THREE.InstancedBufferGeometry();
    this.geometry.index = basePlane.index;
    this.geometry.attributes.position = basePlane.attributes.position;
    this.geometry.attributes.uv = basePlane.attributes.uv;
    this.geometry.instanceCount = SMOKE_POOL_SIZE;

    this.centerSizeData = new Float32Array(SMOKE_POOL_SIZE * 4);
    this.alphaRotShadeData = new Float32Array(SMOKE_POOL_SIZE * 4);

    this.centerSizeAttr = new THREE.InstancedBufferAttribute(this.centerSizeData, 4);
    this.centerSizeAttr.setUsage(THREE.DynamicDrawUsage);
    this.alphaRotShadeAttr = new THREE.InstancedBufferAttribute(this.alphaRotShadeData, 4);
    this.alphaRotShadeAttr.setUsage(THREE.DynamicDrawUsage);

    this.geometry.setAttribute('aCenterSize', this.centerSizeAttr);
    this.geometry.setAttribute('aAlphaRotShade', this.alphaRotShadeAttr);

    this.texture = createSmokePuffTexture();
    this.material = new THREE.ShaderMaterial({
      uniforms: {
        uMap: { value: this.texture },
        uFogColor: { value: new THREE.Color(0xc7dff0) },
        uFogDensity: { value: 0.00112 },
      },
      transparent: true,
      depthWrite: false,
      vertexShader: /* glsl */ `
        attribute vec4 aCenterSize;
        attribute vec4 aAlphaRotShade;
        varying vec2 vUv;
        varying float vAlpha;
        varying float vShade;
        varying float vFogDepth;

        void main() {
          vUv = uv;
          float alpha = aAlphaRotShade.x;
          float rot = aAlphaRotShade.y;
          vShade = aAlphaRotShade.z;

          vec4 mvCenter = viewMatrix * vec4(aCenterSize.xyz, 1.0);
          float camDist = max(0.0, -mvCenter.z);
          // Fade out smoothly very close to camera so tire smoke never obscures driver vision
          float nearCamFade = smoothstep(2.2, 5.4, camDist);
          vAlpha = alpha * nearCamFade;
          vFogDepth = camDist;

          float c = cos(rot);
          float s = sin(rot);
          vec2 rotated = vec2(
            position.x * c - position.y * s,
            position.x * s + position.y * c
          ) * aCenterSize.w;

          mvCenter.xy += rotated;
          gl_Position = projectionMatrix * mvCenter;
        }
      `,
      fragmentShader: /* glsl */ `
        uniform sampler2D uMap;
        uniform vec3 uFogColor;
        uniform float uFogDensity;
        varying vec2 vUv;
        varying float vAlpha;
        varying float vShade;
        varying float vFogDepth;

        void main() {
          if (vAlpha <= 0.003) discard;
          vec4 tex = texture2D(uMap, vUv);
          float outAlpha = tex.a * vAlpha;
          if (outAlpha <= 0.004) discard;

          vec3 smokeCol = tex.rgb * vec3(vShade, vShade, min(1.0, vShade + 0.02));
          float fogFactor = 1.0 - exp(-uFogDensity * uFogDensity * vFogDepth * vFogDepth);
          smokeCol = mix(smokeCol, uFogColor, clamp(fogFactor, 0.0, 1.0));
          gl_FragColor = vec4(smokeCol, outAlpha);
        }
      `,
    });

    this.mesh = new THREE.Mesh(this.geometry, this.material);
    this.mesh.frustumCulled = false;
    this.mesh.renderOrder = 4;

    for (let i = 0; i < SMOKE_POOL_SIZE; i++) {
      this.slots.push({
        active: false,
        age: 0,
        maxAge: 0.6,
        px: 0,
        py: -120,
        pz: 0,
        vx: 0,
        vy: 0,
        vz: 0,
        startSize: 0.4,
        endSize: 1.4,
        baseAlpha: 0,
        rot: 0,
        rotSpeed: 0,
        shade: 0.85,
      });
      this.centerSizeData[i * 4 + 1] = -120;
    }
  }

  public spawn(
    x: number,
    y: number,
    z: number,
    vx: number,
    vy: number,
    vz: number,
    startSize: number,
    endSize: number,
    baseAlpha: number,
    maxAge: number,
    shade = 0.86,
  ): void {
    const idx = this.cursor;
    this.cursor = (this.cursor + 1) % SMOKE_POOL_SIZE;
    const s = this.slots[idx];

    s.active = true;
    s.age = 0;
    s.maxAge = maxAge;
    s.px = x;
    s.py = y;
    s.pz = z;
    s.vx = vx;
    s.vy = vy;
    s.vz = vz;
    s.startSize = startSize;
    s.endSize = endSize;
    s.baseAlpha = baseAlpha;
    s.rot = Math.random() * Math.PI * 2;
    s.rotSpeed = (Math.random() - 0.5) * 2.2;
    s.shade = shade;
  }

  public setFog(fogColor: THREE.Color, fogDensity: number): void {
    (this.material.uniforms.uFogColor.value as THREE.Color).copy(fogColor);
    this.material.uniforms.uFogDensity.value = fogDensity;
  }

  public clear(): void {
    for (let i = 0; i < SMOKE_POOL_SIZE; i++) {
      this.slots[i].active = false;
      this.centerSizeData[i * 4 + 1] = -120;
      this.centerSizeData[i * 4 + 3] = 0;
      this.alphaRotShadeData[i * 4] = 0;
    }
    this.centerSizeAttr.needsUpdate = true;
    this.alphaRotShadeAttr.needsUpdate = true;
  }

  public update(dt: number): void {
    const drag = Math.exp(-2.8 * dt);
    for (let i = 0; i < SMOKE_POOL_SIZE; i++) {
      const s = this.slots[i];
      const o4 = i * 4;
      if (!s.active) {
        this.alphaRotShadeData[o4] = 0;
        this.centerSizeData[o4 + 3] = 0;
        continue;
      }

      s.age += dt;
      if (s.age >= s.maxAge) {
        s.active = false;
        this.alphaRotShadeData[o4] = 0;
        this.centerSizeData[o4 + 3] = 0;
        continue;
      }

      const t = s.age / s.maxAge;
      s.vx *= drag;
      s.vz *= drag;
      s.vy = Math.max(0.15, s.vy * Math.exp(-1.5 * dt));
      s.px += s.vx * dt;
      s.py += s.vy * dt;
      s.pz += s.vz * dt;
      s.rot += s.rotSpeed * dt;

      // Smooth fade-in then natural dissipation
      const fadeIn = Math.min(1, t / 0.14);
      const fadeOut = Math.pow(1 - t, 1.45);
      const alpha = s.baseAlpha * fadeIn * fadeOut;
      const size = THREE.MathUtils.lerp(s.startSize, s.endSize, Math.pow(t, 0.72));

      this.centerSizeData[o4] = s.px;
      this.centerSizeData[o4 + 1] = s.py;
      this.centerSizeData[o4 + 2] = s.pz;
      this.centerSizeData[o4 + 3] = size;

      this.alphaRotShadeData[o4] = alpha;
      this.alphaRotShadeData[o4 + 1] = s.rot;
      this.alphaRotShadeData[o4 + 2] = s.shade;
    }

    this.centerSizeAttr.needsUpdate = true;
    this.alphaRotShadeAttr.needsUpdate = true;
  }

  public dispose(): void {
    this.geometry.dispose();
    this.material.dispose();
    this.texture.dispose();
  }
}
