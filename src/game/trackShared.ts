import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { ProceduralTextureSet } from './textures';

export interface TrackSample {
  point: THREE.Vector3;
  tangent: THREE.Vector3;
  right: THREE.Vector3;
  up: THREE.Vector3;
  distance: number;
  curvature: number;
}

export interface BoostPadZone {
  distance: number;
  lateralOffset: number;
  length: number;
  width: number;
  mesh: THREE.Mesh;
}

export interface TrackProjection {
  sampleIndex: number;
  distance: number;
  lateralOffset: number; // + = right of tangent, - = left of tangent
  trackY: number;
  tangent: THREE.Vector3;
  right: THREE.Vector3;
  curvature: number;
}

export interface BuiltTrack {
  group: THREE.Group;
  totalLength: number;
  roadWidth: number;
  halfWidth: number;
  samples: TrackSample[];
  boostPads: BoostPadZone[];
  streetLightPositions: THREE.Vector3[];
  minimapPoints: Array<{ x: number; y: number }>;
  bounds: { minX: number; maxX: number; minZ: number; maxZ: number };
  sampleAtDistance: (s: number, outPoint?: THREE.Vector3, outTangent?: THREE.Vector3, outRight?: THREE.Vector3) => void;
  projectOntoTrack: (pos: THREE.Vector3, hintIndex?: number) => TrackProjection;
  worldToMinimap: (x: number, z: number) => { x: number; y: number };
  setAtmosphereState: (wetness: number, nightWeight: number, sunsetWeight: number, timeSec: number) => void;
  dispose: () => void;
}

export const WORLD_UP = new THREE.Vector3(0, 1, 0);

export type GeoReg = <T extends THREE.BufferGeometry>(g: T) => T;
export type MatReg = <T extends THREE.Material>(m: T) => T;

export function createGrassTuftGeometry(): THREE.BufferGeometry {
  const blades: THREE.BufferGeometry[] = [];
  for (let i = 0; i < 3; i++) {
    const angle = (i * Math.PI) / 3;
    const plane = new THREE.PlaneGeometry(0.95, 0.72, 1, 2);
    const pos = plane.attributes.position;
    for (let v = 0; v < pos.count; v++) {
      const y = pos.getY(v);
      if (y > 0.2) {
        pos.setX(v, pos.getX(v) * 0.45);
        pos.setZ(v, 0.12);
      } else if (y > -0.1) {
        pos.setX(v, pos.getX(v) * 0.8);
      }
    }
    plane.translate(0, 0.34, 0);
    plane.rotateY(angle);
    plane.computeVertexNormals();
    blades.push(plane);
  }
  const merged = mergeGeometries(blades, false);
  blades.forEach((b) => b.dispose());
  return merged;
}

export function createPineCanopyGeometry(): THREE.BufferGeometry {
  const tiers: THREE.BufferGeometry[] = [];
  const specs = [
    { r: 2.35, h: 3.4, y: 3.4 },
    { r: 1.85, h: 3.0, y: 5.1 },
    { r: 1.25, h: 2.5, y: 6.7 },
  ];
  for (const s of specs) {
    const c = new THREE.ConeGeometry(s.r, s.h, 8);
    c.translate(0, s.y, 0);
    tiers.push(c);
  }
  const merged = mergeGeometries(tiers, false);
  tiers.forEach((t) => t.dispose());
  return merged;
}

export function createBroadleafCanopyGeometry(): THREE.BufferGeometry {
  const lobes: THREE.BufferGeometry[] = [];
  const offsets: Array<[number, number, number, number]> = [
    [0, 4.4, 0, 1.9],
    [-1.1, 3.8, 0.6, 1.35],
    [1.15, 3.9, -0.5, 1.4],
    [0.2, 4.0, 1.05, 1.25],
    [-0.3, 4.1, -1.0, 1.3],
  ];
  for (const [ox, oy, oz, r] of offsets) {
    const g = new THREE.IcosahedronGeometry(r, 1);
    g.scale(1.12, 0.82, 1.12);
    g.translate(ox, oy, oz);
    lobes.push(g);
  }
  const merged = mergeGeometries(lobes, false);
  lobes.forEach((l) => l.dispose());
  return merged;
}

export function createBushGeometry(): THREE.BufferGeometry {
  const clumps: THREE.BufferGeometry[] = [];
  const specs: Array<[number, number, number, number]> = [
    [0, 0.55, 0, 0.82],
    [-0.55, 0.42, 0.28, 0.62],
    [0.52, 0.44, -0.25, 0.64],
  ];
  for (const [ox, oy, oz, r] of specs) {
    const g = new THREE.IcosahedronGeometry(r, 1);
    g.scale(1.15, 0.8, 1.1);
    g.translate(ox, oy, oz);
    clumps.push(g);
  }
  const merged = mergeGeometries(clumps, false);
  clumps.forEach((c) => c.dispose());
  return merged;
}

export function createNaturalRockGeometry(): THREE.BufferGeometry {
  const geo = new THREE.DodecahedronGeometry(2.2, 1);
  const pos = geo.attributes.position;
  for (let i = 0; i < pos.count; i++) {
    const x = pos.getX(i);
    const y = pos.getY(i);
    const z = pos.getZ(i);
    const n = 0.82 + 0.34 * Math.abs(Math.sin(x * 1.9 + y * 2.7 + z * 1.3));
    pos.setXYZ(i, x * n, y * (y < 0 ? 0.62 : n * 0.85), z * n);
  }
  geo.computeVertexNormals();
  return geo;
}

export function createBenchGeometry(): THREE.BufferGeometry {
  const parts: THREE.BufferGeometry[] = [];
  const seat = new THREE.BoxGeometry(1.75, 0.07, 0.48);
  seat.translate(0, 0.46, 0);
  parts.push(seat);

  const back = new THREE.BoxGeometry(1.75, 0.38, 0.06);
  back.rotateX(-0.14);
  back.translate(0, 0.74, -0.22);
  parts.push(back);

  for (const sx of [-0.72, 0.72]) {
    const leg = new THREE.BoxGeometry(0.08, 0.46, 0.44);
    leg.translate(sx, 0.23, 0);
    parts.push(leg);
    const arm = new THREE.BoxGeometry(0.06, 0.2, 0.46);
    arm.translate(sx, 0.56, 0);
    parts.push(arm);
  }
  const merged = mergeGeometries(parts, false);
  parts.forEach((p) => p.dispose());
  return merged;
}

export function createJerseyBarrierGeometry(): THREE.BufferGeometry {
  const shape = new THREE.Shape();
  shape.moveTo(-0.32, 0);
  shape.lineTo(0.32, 0);
  shape.lineTo(0.28, 0.16);
  shape.lineTo(0.11, 0.42);
  shape.lineTo(0.09, 0.92);
  shape.lineTo(-0.09, 0.92);
  shape.lineTo(-0.11, 0.42);
  shape.lineTo(-0.28, 0.16);
  shape.closePath();

  const geo = new THREE.ExtrudeGeometry(shape, {
    depth: 2.8,
    bevelEnabled: true,
    bevelThickness: 0.02,
    bevelSize: 0.02,
    bevelSegments: 1,
  });
  geo.translate(0, 0, -1.4);
  geo.computeVertexNormals();
  return geo;
}

export function createFenceSegmentGeometry(): THREE.BufferGeometry {
  const parts: THREE.BufferGeometry[] = [];
  const post1 = new THREE.BoxGeometry(0.14, 1.15, 0.14);
  post1.translate(0, 0.57, -1.8);
  const post2 = new THREE.BoxGeometry(0.14, 1.15, 0.14);
  post2.translate(0, 0.57, 1.8);
  const railTop = new THREE.BoxGeometry(0.06, 0.12, 3.65);
  railTop.translate(0, 0.95, 0);
  const railMid = new THREE.BoxGeometry(0.06, 0.12, 3.65);
  railMid.translate(0, 0.55, 0);
  parts.push(post1, post2, railTop, railMid);
  const merged = mergeGeometries(parts, false);
  parts.forEach((p) => p.dispose());
  return merged;
}

export function createUtilityPoleGeometry(): THREE.BufferGeometry {
  const parts: THREE.BufferGeometry[] = [];
  const pole = new THREE.CylinderGeometry(0.12, 0.19, 9.6, 8);
  pole.translate(0, 4.8, 0);
  parts.push(pole);

  const armUpper = new THREE.BoxGeometry(2.3, 0.14, 0.14);
  armUpper.translate(0, 8.9, 0);
  const armLower = new THREE.BoxGeometry(1.7, 0.12, 0.12);
  armLower.translate(0, 8.15, 0);
  parts.push(armUpper, armLower);

  for (const ix of [-0.95, 0.95]) {
    const ins = new THREE.CylinderGeometry(0.055, 0.065, 0.22, 6);
    ins.translate(ix, 9.08, 0);
    parts.push(ins);
  }
  const merged = mergeGeometries(parts, false);
  parts.forEach((p) => p.dispose());
  return merged;
}

/**
 * Curved coconut palm trunk (grounded at y=0, leaning naturally toward +X near crown y=9.4m).
 */
export function createPalmTrunkGeometry(): THREE.BufferGeometry {
  const parts: THREE.BufferGeometry[] = [];
  const segs = 7;
  const totalH = 9.4;
  const segH = totalH / segs;

  for (let i = 0; i < segs; i++) {
    const t0 = i / segs;
    const t1 = (i + 1) / segs;
    const tMid = (t0 + t1) * 0.5;
    const rBot = THREE.MathUtils.lerp(0.36, 0.17, t0);
    const rTop = THREE.MathUtils.lerp(0.36, 0.17, t1);
    const x0 = Math.pow(t0, 1.8) * 1.45;
    const x1 = Math.pow(t1, 1.8) * 1.45;
    const y0 = t0 * totalH;
    const y1 = t1 * totalH;
    const tiltZ = -Math.atan2(x1 - x0, y1 - y0);

    const cyl = new THREE.CylinderGeometry(rTop, rBot, segH * 1.08, 7);
    cyl.rotateZ(tiltZ);
    cyl.translate(Math.pow(tMid, 1.8) * 1.45, tMid * totalH, 0);
    parts.push(cyl);
  }
  const merged = mergeGeometries(parts, false);
  parts.forEach((p) => p.dispose());
  return merged;
}

/**
 * Radiating arching tropical palm frond crown positioned at the palm trunk tip (1.45, 9.3, 0).
 */
export function createPalmCanopyGeometry(): THREE.BufferGeometry {
  const fronds: THREE.BufferGeometry[] = [];
  const frondCount = 9;
  const crownX = 1.45;
  const crownY = 9.3;

  for (let i = 0; i < frondCount; i++) {
    const az = (i / frondCount) * Math.PI * 2 + (i % 2) * 0.18;
    const droop = i % 2 === 0 ? 0.28 : 0.08;
    const len = 3.8 + (i % 3) * 0.42;

    // 3-segment drooping arched frond blade
    const blade = new THREE.PlaneGeometry(1.15, len, 2, 5);
    blade.rotateX(-Math.PI / 2);
    const pos = blade.attributes.position;
    for (let v = 0; v < pos.count; v++) {
      const z = pos.getZ(v); // -len/2 .. +len/2
      const t = (z + len * 0.5) / len; // 0 (stem) -> 1 (tip)
      const x = pos.getX(v);
      // Taper tip & stem, bend downwards in parabolic arc
      const widthScale = Math.sin(Math.pow(t, 0.72) * Math.PI) * 1.15 + 0.12;
      const archY = Math.sin(t * Math.PI * 0.65) * 0.65 - t * t * (1.25 + droop) - Math.abs(x) * 0.22;
      pos.setXYZ(v, x * widthScale, archY, t * len);
    }
    blade.rotateY(az);
    blade.translate(crownX, crownY, 0);
    blade.computeVertexNormals();
    fronds.push(blade);
  }

  const merged = mergeGeometries(fronds, false);
  fronds.forEach((f) => f.dispose());
  return merged;
}

export function sampleCurveSamples(
  controlPoints: THREE.Vector3[],
  sampleCount: number,
): {
  samples: TrackSample[];
  totalLength: number;
  bounds: { minX: number; maxX: number; minZ: number; maxZ: number };
} {
  const curve = new THREE.CatmullRomCurve3(controlPoints, true, 'catmullrom', 0.45);
  const totalLength = curve.getLength();

  const samples: TrackSample[] = [];
  let minX = Infinity;
  let maxX = -Infinity;
  let minZ = Infinity;
  let maxZ = -Infinity;

  for (let i = 0; i < sampleCount; i++) {
    const u = i / sampleCount;
    const point = curve.getPointAt(u);
    const tangent = curve.getTangentAt(u).normalize();
    const right = new THREE.Vector3().crossVectors(tangent, WORLD_UP).normalize();
    const up = new THREE.Vector3().crossVectors(right, tangent).normalize();

    if (point.x < minX) minX = point.x;
    if (point.x > maxX) maxX = point.x;
    if (point.z < minZ) minZ = point.z;
    if (point.z > maxZ) maxZ = point.z;

    samples.push({
      point,
      tangent,
      right,
      up,
      distance: u * totalLength,
      curvature: 0,
    });
  }

  for (let i = 0; i < sampleCount; i++) {
    const prev = samples[(i - 2 + sampleCount) % sampleCount];
    const next = samples[(i + 2) % sampleCount];
    const dTan = new THREE.Vector3().subVectors(next.tangent, prev.tangent);
    const ds = (4 / sampleCount) * totalLength;
    samples[i].curvature = dTan.dot(samples[i].right) / Math.max(1, ds);
  }

  return { samples, totalLength, bounds: { minX, maxX, minZ, maxZ } };
}

export function createTrackQueryHelpers(
  samples: TrackSample[],
  totalLength: number,
  bounds: { minX: number; maxX: number; minZ: number; maxZ: number },
) {
  const sampleCount = samples.length;
  const pad = 28;
  const spanX = bounds.maxX - bounds.minX + pad * 2;
  const spanZ = bounds.maxZ - bounds.minZ + pad * 2;
  const span = Math.max(spanX, spanZ);
  const centerX = (bounds.minX + bounds.maxX) * 0.5;
  const centerZ = (bounds.minZ + bounds.maxZ) * 0.5;

  const worldToMinimap = (x: number, z: number) => ({
    x: 0.5 + (x - centerX) / span,
    y: 0.5 + (z - centerZ) / span,
  });

  const minimapPoints: Array<{ x: number; y: number }> = [];
  for (let i = 0; i < sampleCount; i += 6) {
    minimapPoints.push(worldToMinimap(samples[i].point.x, samples[i].point.z));
  }

  const sampleAtDistance = (
    s: number,
    outPoint?: THREE.Vector3,
    outTangent?: THREE.Vector3,
    outRight?: THREE.Vector3,
  ) => {
    const wrapped = ((s % totalLength) + totalLength) % totalLength;
    const exactIdx = (wrapped / totalLength) * sampleCount;
    const i0 = Math.floor(exactIdx) % sampleCount;
    const i1 = (i0 + 1) % sampleCount;
    const alpha = exactIdx - Math.floor(exactIdx);

    const a = samples[i0];
    const b = samples[i1];
    if (outPoint) outPoint.lerpVectors(a.point, b.point, alpha);
    if (outTangent) outTangent.lerpVectors(a.tangent, b.tangent, alpha).normalize();
    if (outRight) outRight.lerpVectors(a.right, b.right, alpha).normalize();
  };

  const _tmpDiff = new THREE.Vector3();
  const projectOntoTrack = (pos: THREE.Vector3, hintIndex?: number): TrackProjection => {
    let bestIdx = 0;
    let bestDistSq = Infinity;

    if (hintIndex !== undefined && hintIndex >= 0 && hintIndex < sampleCount) {
      const windowRadius = 42;
      for (let offset = -windowRadius; offset <= windowRadius; offset++) {
        const idx = (hintIndex + offset + sampleCount) % sampleCount;
        const p = samples[idx].point;
        const dx = pos.x - p.x;
        const dz = pos.z - p.z;
        const d2 = dx * dx + dz * dz;
        if (d2 < bestDistSq) {
          bestDistSq = d2;
          bestIdx = idx;
        }
      }
      if (bestDistSq > 48 * 48) {
        bestDistSq = Infinity;
      }
    }

    if (bestDistSq === Infinity) {
      for (let idx = 0; idx < sampleCount; idx++) {
        const p = samples[idx].point;
        const dx = pos.x - p.x;
        const dz = pos.z - p.z;
        const d2 = dx * dx + dz * dz;
        if (d2 < bestDistSq) {
          bestDistSq = d2;
          bestIdx = idx;
        }
      }
    }

    const smp = samples[bestIdx];
    _tmpDiff.subVectors(pos, smp.point);
    const along = _tmpDiff.dot(smp.tangent);
    const lateralOffset = _tmpDiff.dot(smp.right);
    const nextSmp = samples[(bestIdx + 1) % sampleCount];
    const segLen = totalLength / sampleCount;
    const t = THREE.MathUtils.clamp(along / segLen, -0.5, 1.5);
    const trackY = THREE.MathUtils.lerp(smp.point.y, nextSmp.point.y, THREE.MathUtils.clamp(t, 0, 1));
    const distance = (((smp.distance + along) % totalLength) + totalLength) % totalLength;

    return {
      sampleIndex: bestIdx,
      distance,
      lateralOffset,
      trackY,
      tangent: smp.tangent,
      right: smp.right,
      curvature: smp.curvature,
    };
  };

  return { worldToMinimap, minimapPoints, sampleAtDistance, projectOntoTrack };
}

export function buildSharedAsphaltRoad(
  group: THREE.Group,
  samples: TrackSample[],
  totalLength: number,
  halfWidth: number,
  textures: ProceduralTextureSet,
  trackGeo: GeoReg,
  trackMat: MatReg,
) {
  const sampleCount = samples.length;
  const roadPos: number[] = [];
  const roadNorm: number[] = [];
  const roadUv: number[] = [];
  const roadCurv: number[] = [];
  const roadIdx: number[] = [];

  for (let i = 0; i <= sampleCount; i++) {
    const idx = i % sampleCount;
    const s = samples[idx];
    const sPrev = samples[(idx - 3 + sampleCount) % sampleCount];
    const sNext = samples[(idx + 3) % sampleCount];
    const smoothCurv = (sPrev.curvature + s.curvature * 2 + sNext.curvature) * 0.25;

    const leftPt = s.point.clone().addScaledVector(s.right, -halfWidth);
    const rightPt = s.point.clone().addScaledVector(s.right, halfWidth);
    const vCoord = (i / sampleCount) * (totalLength / 26);

    roadPos.push(leftPt.x, leftPt.y, leftPt.z, rightPt.x, rightPt.y, rightPt.z);
    roadNorm.push(s.up.x, s.up.y, s.up.z, s.up.x, s.up.y, s.up.z);
    roadUv.push(0, vCoord, 1, vCoord);
    roadCurv.push(smoothCurv, smoothCurv);

    if (i < sampleCount) {
      const b = i * 2;
      roadIdx.push(b, b + 1, b + 2, b + 1, b + 3, b + 2);
    }
  }

  const roadGeo = trackGeo(new THREE.BufferGeometry());
  roadGeo.setAttribute('position', new THREE.Float32BufferAttribute(roadPos, 3));
  roadGeo.setAttribute('normal', new THREE.Float32BufferAttribute(roadNorm, 3));
  roadGeo.setAttribute('uv', new THREE.Float32BufferAttribute(roadUv, 2));
  roadGeo.setAttribute('aCurvature', new THREE.Float32BufferAttribute(roadCurv, 1));
  roadGeo.setIndex(roadIdx);
  roadGeo.computeVertexNormals();

  const roadUniforms = {
    uWetness: { value: 0 },
    uTime: { value: 0 },
  };
  const roadMat = trackMat(
    new THREE.MeshStandardMaterial({
      map: textures.asphaltMap,
      normalMap: textures.asphaltNormalMap,
      normalScale: new THREE.Vector2(0.58, 0.58),
      roughnessMap: textures.asphaltRoughnessMap,
      roughness: 1.0,
      metalness: 0.06,
      envMapIntensity: 1.35,
    }),
  );
  roadMat.customProgramCacheKey = () => 'apex-asphalt-v2';
  roadMat.onBeforeCompile = (shader) => {
    shader.uniforms.uWetness = roadUniforms.uWetness;
    shader.uniforms.uTime = roadUniforms.uTime;

    shader.vertexShader = shader.vertexShader
      .replace(
        '#include <common>',
        `#include <common>
        attribute float aCurvature;
        varying vec3 vRoadWorldPos;
        varying vec2 vRoadUv;
        varying float vRoadCurv;`,
      )
      .replace(
        '#include <begin_vertex>',
        `#include <begin_vertex>
        vRoadUv = uv;
        vRoadCurv = aCurvature;`,
      )
      .replace(
        '#include <project_vertex>',
        `#include <project_vertex>
        vRoadWorldPos = ( modelMatrix * vec4( transformed, 1.0 ) ).xyz;`,
      );

    shader.fragmentShader = shader.fragmentShader
      .replace(
        '#include <common>',
        `#include <common>
        uniform float uWetness;
        uniform float uTime;
        varying vec3 vRoadWorldPos;
        varying vec2 vRoadUv;
        varying float vRoadCurv;

        float roadHash(vec2 p) {
          return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453123);
        }

        float roadNoise(vec2 p) {
          vec2 i = floor(p);
          vec2 f = fract(p);
          vec2 u = f * f * (3.0 - 2.0 * f);
          return mix(
            mix(roadHash(i), roadHash(i + vec2(1.0, 0.0)), u.x),
            mix(roadHash(i + vec2(0.0, 1.0)), roadHash(i + vec2(1.0, 1.0)), u.x),
            u.y
          );
        }

        float roadFbm(vec2 p) {
          float v = 0.0;
          float a = 0.5;
          for (int k = 0; k < 3; k++) {
            v += a * roadNoise(p);
            p *= 2.03;
            a *= 0.5;
          }
          return v;
        }`,
      )
      .replace(
        '#include <color_fragment>',
        `#include <color_fragment>
        vec2 roadWp = vRoadWorldPos.xz;
        float roadMacro = roadFbm(roadWp * 0.045);

        diffuseColor.rgb *= mix(0.88, 1.12, roadMacro);

        vec2 patchCell = floor(roadWp * 0.065);
        vec2 patchLocal = fract(roadWp * 0.065) - 0.5;
        float patchSeed = roadHash(patchCell);
        float roadPatchMask = 0.0;
        float patchSeam = 0.0;
        if (patchSeed > 0.74) {
          vec2 pSize = vec2(0.18 + 0.16 * fract(patchSeed * 13.7), 0.14 + 0.18 * fract(patchSeed * 29.3));
          vec2 dPatch = abs(patchLocal) - pSize;
          float sdfPatch = max(dPatch.x, dPatch.y);
          roadPatchMask = 1.0 - smoothstep(-0.015, 0.012, sdfPatch);
          patchSeam = (1.0 - smoothstep(0.0, 0.022, abs(sdfPatch))) * step(sdfPatch, 0.025);
        }

        vec2 crackWarp = vec2(roadNoise(roadWp * 0.16), roadNoise(roadWp * 0.16 + 17.3)) * 2.2;
        float ridgeA = abs(roadNoise(roadWp * 0.19 + crackWarp) - 0.5);
        float ridgeB = abs(roadNoise(roadWp * 0.37 - crackWarp * 0.7 + 41.2) - 0.5);
        float crackA = 1.0 - smoothstep(0.008, 0.022, ridgeA);
        float crackB = (1.0 - smoothstep(0.006, 0.018, ridgeB)) * smoothstep(0.45, 0.72, roadMacro);
        float roadTarMask = clamp(max(max(crackA * 0.85, crackB * 0.75), patchSeam * 0.9), 0.0, 1.0);

        float absCurv = abs(vRoadCurv);
        float curvFactor = smoothstep(0.0042, 0.014, absCurv);
        float apexBias = vRoadCurv > 0.0 ? (1.0 - smoothstep(0.12, 0.55, vRoadUv.x)) : (1.0 - smoothstep(0.12, 0.55, 1.0 - vRoadUv.x));
        float roadRubberMask = curvFactor * (0.35 + 0.65 * apexBias) * (0.55 + 0.45 * roadNoise(roadWp * 0.25));

        float edgeDist = min(vRoadUv.x, 1.0 - vRoadUv.x);
        float roadEdgeGrit = 1.0 - smoothstep(0.006, 0.036, edgeDist);
        float roadDampMask = smoothstep(0.62, 0.84, roadFbm(roadWp * 0.03 + vec2(9.4, -3.1)));

        float laneRut = exp(-pow((vRoadUv.x - 0.24) * 9.0, 2.0)) + exp(-pow((vRoadUv.x - 0.76) * 9.0, 2.0));
        float puddleNoise = roadFbm(roadWp * 0.085 + vec2(3.7, -5.2));
        float roadPuddleMask = smoothstep(0.50, 0.68, puddleNoise + laneRut * 0.14) * uWetness;

        float paintLum = max(diffuseColor.r, max(diffuseColor.g, diffuseColor.b));
        float paintGuard = 1.0 - smoothstep(0.32, 0.52, paintLum);

        diffuseColor.rgb = mix(diffuseColor.rgb, diffuseColor.rgb * 0.74, roadPatchMask * 0.68 * paintGuard);
        diffuseColor.rgb = mix(diffuseColor.rgb, vec3(0.028, 0.031, 0.038), roadTarMask * 0.86 * (0.35 + 0.65 * paintGuard));
        diffuseColor.rgb = mix(diffuseColor.rgb, diffuseColor.rgb * 0.68, roadRubberMask * 0.58 * paintGuard);
        diffuseColor.rgb = mix(diffuseColor.rgb, vec3(0.26, 0.24, 0.21), roadEdgeGrit * 0.45);
        diffuseColor.rgb *= mix(1.0, 0.80, roadDampMask * 0.52);

        diffuseColor.rgb *= mix(1.0, mix(0.56, 0.82, 1.0 - paintGuard), uWetness);
        diffuseColor.rgb = mix(diffuseColor.rgb, diffuseColor.rgb * 0.76, roadPuddleMask * 0.48);`,
      )
      .replace(
        '#include <roughnessmap_fragment>',
        `#include <roughnessmap_fragment>
        roughnessFactor = mix(roughnessFactor, 0.50, roadPatchMask * 0.55);
        roughnessFactor = mix(roughnessFactor, 0.23, roadTarMask * 0.92);
        roughnessFactor = mix(roughnessFactor, 0.27, roadDampMask * 0.68);
        roughnessFactor = mix(roughnessFactor, 0.94, roadEdgeGrit * 0.85);
        roughnessFactor = clamp(roughnessFactor - roadRubberMask * 0.14, 0.18, 0.96);

        float wetBaseRough = mix(roughnessFactor, 0.24, uWetness * 0.82);
        float rippleRing = 0.5 + 0.5 * sin(roadNoise(roadWp * 2.2) * 28.0 - uTime * 9.5);
        roughnessFactor = mix(wetBaseRough, 0.05 + rippleRing * 0.045, roadPuddleMask);`,
      );
  };

  const roadMesh = new THREE.Mesh(roadGeo, roadMat);
  roadMesh.receiveShadow = true;
  group.add(roadMesh);

  // Retro-reflective Cat's-Eye Road Studs
  const studGeo = trackGeo(new THREE.BoxGeometry(0.14, 0.02, 0.16));
  const studMat = trackMat(
    new THREE.MeshStandardMaterial({
      color: 0xfef3c7,
      emissive: 0xf59e0b,
      emissiveIntensity: 0.95,
      roughness: 0.22,
      metalness: 0.65,
    }),
  );
  const studDummy = new THREE.Object3D();
  const maxStuds = 340;
  const studInst = new THREE.InstancedMesh(studGeo, studMat, maxStuds);
  studInst.receiveShadow = true;
  let stIdx = 0;
  for (let i = 3; i < sampleCount && stIdx < maxStuds; i += 6) {
    const s = samples[i];
    const yaw = Math.atan2(s.tangent.x, s.tangent.z);
    studDummy.position.copy(s.point);
    studDummy.position.y += 0.008;
    studDummy.rotation.set(0, yaw, 0);
    studDummy.scale.set(1, 1, 1);
    studDummy.updateMatrix();
    studInst.setMatrixAt(stIdx++, studDummy.matrix);

    if (Math.abs(s.curvature) > 0.0058 && stIdx + 2 <= maxStuds) {
      for (const sideSign of [-1, 1]) {
        studDummy.position.copy(s.point).addScaledVector(s.right, sideSign * (halfWidth - 0.65));
        studDummy.position.y += 0.008;
        studDummy.updateMatrix();
        studInst.setMatrixAt(stIdx++, studDummy.matrix);
      }
    }
  }
  studInst.count = stIdx;
  studInst.instanceMatrix.needsUpdate = true;
  studInst.computeBoundingSphere();
  group.add(studInst);

  return { roadUniforms, roadMat, studMat };
}

export function buildSharedCurbs(
  group: THREE.Group,
  samples: TrackSample[],
  totalLength: number,
  halfWidth: number,
  curbWidth: number,
  textures: ProceduralTextureSet,
  trackGeo: GeoReg,
  trackMat: MatReg,
) {
  const sampleCount = samples.length;
  const curbColA = new THREE.Color(0xcbd5e1);
  const curbColB = new THREE.Color(0xffffff);
  const curbInnerTint = new THREE.Color(0xb8b8be);
  const curbTmp = new THREE.Color();

  const curbMat = trackMat(
    new THREE.MeshStandardMaterial({
      map: textures.curbMap,
      vertexColors: true,
      roughness: 0.76,
      metalness: 0.04,
    }),
  );

  for (const sideSign of [-1, 1]) {
    const pos: number[] = [];
    const norm: number[] = [];
    const uv: number[] = [];
    const col: number[] = [];
    const idx: number[] = [];
    const innerR = halfWidth;
    const outerR = halfWidth + curbWidth;

    for (let i = 0; i <= sampleCount; i++) {
      const s = samples[i % sampleCount];
      const pA = s.point.clone().addScaledVector(s.right, sideSign * innerR);
      const pB = s.point.clone().addScaledVector(s.right, sideSign * outerR);
      pA.y += 0.025;
      pB.y += 0.055;
      const vCoord = (i / sampleCount) * (totalLength / 4.2);

      const cornerVivid = THREE.MathUtils.smoothstep(Math.abs(s.curvature), 0.0035, 0.011);
      curbTmp.lerpColors(curbColA, curbColB, cornerVivid);
      const innerCol = curbTmp.clone().multiply(curbInnerTint);

      if (sideSign > 0) {
        pos.push(pA.x, pA.y, pA.z, pB.x, pB.y, pB.z);
        uv.push(0, vCoord, 1, vCoord);
        col.push(innerCol.r, innerCol.g, innerCol.b, curbTmp.r, curbTmp.g, curbTmp.b);
      } else {
        pos.push(pB.x, pB.y, pB.z, pA.x, pA.y, pA.z);
        uv.push(1, vCoord, 0, vCoord);
        col.push(curbTmp.r, curbTmp.g, curbTmp.b, innerCol.r, innerCol.g, innerCol.b);
      }
      norm.push(0, 1, 0, 0, 1, 0);

      if (i < sampleCount) {
        const b = i * 2;
        idx.push(b, b + 1, b + 2, b + 1, b + 3, b + 2);
      }
    }

    const cGeo = trackGeo(new THREE.BufferGeometry());
    cGeo.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
    cGeo.setAttribute('normal', new THREE.Float32BufferAttribute(norm, 3));
    cGeo.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
    cGeo.setAttribute('color', new THREE.Float32BufferAttribute(col, 3));
    cGeo.setIndex(idx);
    cGeo.computeVertexNormals();

    const mesh = new THREE.Mesh(cGeo, curbMat);
    mesh.receiveShadow = true;
    group.add(mesh);
  }

  return { curbMat };
}

export type RoadMarkingType = 'instagram' | 'linkedin' | 'hii_ik';
export type RoadMarkingLane = 'left' | 'right';

export interface RoadBrandingSpec {
  frac: number;
  type: RoadMarkingType;
  lane: RoadMarkingLane;
}

export function buildSharedRoadBranding(
  group: THREE.Group,
  samples: TrackSample[],
  totalLength: number,
  specs: RoadBrandingSpec[] | number[],
  textures: ProceduralTextureSet,
  trackGeo: GeoReg,
  trackMat: MatReg,
) {
  const sampleCount = samples.length;
  // Road width is 19.0m (halfWidth = 9.5m).
  // Center dashed line occupies [-0.19m, +0.19m]; outer shoulder/amber lines start at ±8.28m.
  // Placing a 7.30m wide panel centered at ±4.35m spans [±0.70m, ±8.00m] strictly inside ONE lane.
  const panelHalfW = 3.65;
  const laneOffsetMag = 4.35;
  const brandLength = 28.0;
  const brandSegs = 14;

  // Convert numbers to specs alternating among 'instagram', 'linkedin', 'hii_ik' and lanes if number[] is passed
  const normalizedSpecs: RoadBrandingSpec[] =
    typeof specs[0] === 'number'
      ? (specs as number[]).map((frac, idx) => ({
          frac,
          type: (idx % 3 === 0 ? 'instagram' : idx % 3 === 1 ? 'linkedin' : 'hii_ik') as RoadMarkingType,
          lane: (idx % 2 === 0 ? 'right' : 'left') as RoadMarkingLane,
        }))
      : (specs as RoadBrandingSpec[]);

  const roadInstagramMat = trackMat(
    new THREE.MeshStandardMaterial({
      map: textures.roadInstagramMap,
      emissive: 0xffffff,
      emissiveMap: textures.roadInstagramMap,
      emissiveIntensity: 0.18,
      bumpMap: textures.asphaltBump,
      bumpScale: 0.032,
      roughness: 0.56,
      metalness: 0.04,
      envMapIntensity: 1.1,
      transparent: true,
      opacity: 0.96,
      depthWrite: false,
      polygonOffset: true,
      polygonOffsetFactor: -3,
      polygonOffsetUnits: -3,
    }),
  );

  const roadLinkedinMat = trackMat(
    new THREE.MeshStandardMaterial({
      map: textures.roadLinkedinMap,
      emissive: 0xffffff,
      emissiveMap: textures.roadLinkedinMap,
      emissiveIntensity: 0.18,
      bumpMap: textures.asphaltBump,
      bumpScale: 0.032,
      roughness: 0.56,
      metalness: 0.04,
      envMapIntensity: 1.1,
      transparent: true,
      opacity: 0.96,
      depthWrite: false,
      polygonOffset: true,
      polygonOffsetFactor: -3,
      polygonOffsetUnits: -3,
    }),
  );

  const roadHiiIkMat = trackMat(
    new THREE.MeshStandardMaterial({
      map: textures.roadHiiIkMap,
      emissive: 0xffffff,
      emissiveMap: textures.roadHiiIkMap,
      emissiveIntensity: 0.20,
      bumpMap: textures.asphaltBump,
      bumpScale: 0.032,
      roughness: 0.56,
      metalness: 0.04,
      envMapIntensity: 1.1,
      transparent: true,
      opacity: 0.96,
      depthWrite: false,
      polygonOffset: true,
      polygonOffsetFactor: -3,
      polygonOffsetUnits: -3,
    }),
  );

  const rbPt = new THREE.Vector3();
  const rbRight = new THREE.Vector3();
  const rbUp = new THREE.Vector3();

  const buckets: Record<RoadMarkingType, { pos: number[]; norm: number[]; uv: number[]; idx: number[] }> = {
    instagram: { pos: [], norm: [], uv: [], idx: [] },
    linkedin: { pos: [], norm: [], uv: [], idx: [] },
    hii_ik: { pos: [], norm: [], uv: [], idx: [] },
  };

  for (const item of normalizedSpecs) {
    const bucket = buckets[item.type];
    const centerDist = item.frac * totalLength;
    const baseVertex = bucket.pos.length / 3;
    const laneCenter = item.lane === 'left' ? -laneOffsetMag : laneOffsetMag;
    const leftEdgeOffset = laneCenter - panelHalfW;
    const rightEdgeOffset = laneCenter + panelHalfW;

    for (let k = 0; k <= brandSegs; k++) {
      const t = k / brandSegs;
      const sDist = (((centerDist + (t - 0.5) * brandLength) % totalLength) + totalLength) % totalLength;
      const exactIdx = (sDist / totalLength) * sampleCount;
      const i0 = Math.floor(exactIdx) % sampleCount;
      const i1 = (i0 + 1) % sampleCount;
      const alpha = exactIdx - Math.floor(exactIdx);

      const s0 = samples[i0];
      const s1 = samples[i1];
      rbPt.lerpVectors(s0.point, s1.point, alpha);
      rbRight.lerpVectors(s0.right, s1.right, alpha).normalize();
      rbUp.lerpVectors(s0.up, s1.up, alpha).normalize();

      const lx = rbPt.x + rbRight.x * leftEdgeOffset + rbUp.x * 0.015;
      const ly = rbPt.y + rbRight.y * leftEdgeOffset + rbUp.y * 0.015;
      const lz = rbPt.z + rbRight.z * leftEdgeOffset + rbUp.z * 0.015;

      const rx = rbPt.x + rbRight.x * rightEdgeOffset + rbUp.x * 0.015;
      const ry = rbPt.y + rbRight.y * rightEdgeOffset + rbUp.y * 0.015;
      const rz = rbPt.z + rbRight.z * rightEdgeOffset + rbUp.z * 0.015;

      bucket.pos.push(lx, ly, lz, rx, ry, rz);
      bucket.norm.push(rbUp.x, rbUp.y, rbUp.z, rbUp.x, rbUp.y, rbUp.z);
      bucket.uv.push(0, t, 1, t);

      if (k < brandSegs) {
        const b = baseVertex + k * 2;
        bucket.idx.push(b, b + 1, b + 2, b + 1, b + 3, b + 2);
      }
    }
  }

  const typeMap: Array<{ type: RoadMarkingType; mat: THREE.Material }> = [
    { type: 'instagram', mat: roadInstagramMat },
    { type: 'linkedin', mat: roadLinkedinMat },
    { type: 'hii_ik', mat: roadHiiIkMat },
  ];

  for (const { type, mat } of typeMap) {
    const bucket = buckets[type];
    if (bucket.pos.length === 0) continue;
    const geo = trackGeo(new THREE.BufferGeometry());
    geo.setAttribute('position', new THREE.Float32BufferAttribute(bucket.pos, 3));
    geo.setAttribute('normal', new THREE.Float32BufferAttribute(bucket.norm, 3));
    geo.setAttribute('uv', new THREE.Float32BufferAttribute(bucket.uv, 2));
    geo.setIndex(bucket.idx);

    const mesh = new THREE.Mesh(geo, mat);
    mesh.receiveShadow = true;
    group.add(mesh);
  }

  return {
    roadBrandMat: roadInstagramMat,
    roadInstagramMat,
    roadLinkedinMat,
    roadHiiIkMat,
  };
}

export function buildSharedStartAndBoosts(
  group: THREE.Group,
  samples: TrackSample[],
  roadWidth: number,
  halfWidth: number,
  boostPadSpecs: Array<{ frac: number; lat: number }>,
  textures: ProceduralTextureSet,
  castShadow: boolean,
  trackGeo: GeoReg,
  trackMat: MatReg,
): BoostPadZone[] {
  const sampleCount = samples.length;
  const startSample = samples[0];

  const startMat = trackMat(
    new THREE.MeshStandardMaterial({
      map: textures.startLineMap,
      roughness: 0.65,
      polygonOffset: true,
      polygonOffsetFactor: -1,
      polygonOffsetUnits: -1,
    }),
  );
  const startStripGeo = trackGeo(new THREE.PlaneGeometry(roadWidth, 4.2));
  startStripGeo.rotateX(-Math.PI / 2);
  const startStrip = new THREE.Mesh(startStripGeo, startMat);
  startStrip.position.copy(startSample.point);
  startStrip.position.y += 0.03;
  startStrip.quaternion.setFromUnitVectors(new THREE.Vector3(0, 0, 1), startSample.tangent);
  group.add(startStrip);

  const gantryGroup = new THREE.Group();
  gantryGroup.position.copy(startSample.point);
  gantryGroup.quaternion.setFromUnitVectors(new THREE.Vector3(0, 0, 1), startSample.tangent);

  const pillarGeo = trackGeo(new THREE.BoxGeometry(0.95, 8.2, 0.95));
  const steelMat = trackMat(new THREE.MeshStandardMaterial({ color: 0x1e293b, metalness: 0.78, roughness: 0.32 }));
  for (const side of [-1, 1]) {
    const pillar = new THREE.Mesh(pillarGeo, steelMat);
    pillar.position.set(side * (halfWidth + 2.5), 4.0, 0);
    pillar.castShadow = castShadow;
    gantryGroup.add(pillar);
  }
  const crossGeo = trackGeo(new THREE.BoxGeometry(roadWidth + 6.2, 2.2, 0.9));
  const bannerMat = trackMat(
    new THREE.MeshStandardMaterial({
      map: textures.gantryBannerMap,
      roughness: 0.38,
      metalness: 0.25,
      emissive: 0x1e293b,
      emissiveIntensity: 0.35,
    }),
  );
  const crossBeam = new THREE.Mesh(crossGeo, bannerMat);
  crossBeam.position.set(0, 7.6, 0);
  crossBeam.castShadow = castShadow;
  gantryGroup.add(crossBeam);

  const podGeo = trackGeo(new THREE.SphereGeometry(0.28, 12, 12));
  const podMat = trackMat(
    new THREE.MeshStandardMaterial({ color: 0xf59e0b, emissive: 0xf59e0b, emissiveIntensity: 1.5 }),
  );
  for (let k = -2; k <= 2; k++) {
    const pod = new THREE.Mesh(podGeo, podMat);
    pod.position.set(k * 1.4, 6.25, 0.5);
    gantryGroup.add(pod);
  }
  group.add(gantryGroup);

  const boostPads: BoostPadZone[] = [];
  const boostGeo = trackGeo(new THREE.PlaneGeometry(3.8, 7.8));
  boostGeo.rotateX(-Math.PI / 2);
  const boostMat = trackMat(
    new THREE.MeshStandardMaterial({
      map: textures.boostPadMap,
      emissive: 0x06b6d4,
      emissiveMap: textures.boostPadMap,
      emissiveIntensity: 1.15,
      roughness: 0.3,
      polygonOffset: true,
      polygonOffsetFactor: -2,
      polygonOffsetUnits: -2,
    }),
  );

  for (const spec of boostPadSpecs) {
    const sIdx = Math.floor(spec.frac * sampleCount) % sampleCount;
    const smp = samples[sIdx];
    const padMesh = new THREE.Mesh(boostGeo, boostMat);
    padMesh.position.copy(smp.point).addScaledVector(smp.right, spec.lat);
    padMesh.position.y += 0.04;
    padMesh.quaternion.setFromUnitVectors(new THREE.Vector3(0, 0, 1), smp.tangent);
    group.add(padMesh);
    boostPads.push({
      distance: smp.distance,
      lateralOffset: spec.lat,
      length: 8.2,
      width: 4.2,
      mesh: padMesh,
    });
  }

  return boostPads;
}

export function buildSharedHighwaySignboards(
  group: THREE.Group,
  samples: TrackSample[],
  mainFrac: number,
  subFracs: number[],
  mainMap: THREE.Texture,
  subMap: THREE.Texture,
  textures: ProceduralTextureSet,
  castShadow: boolean,
  trackGeo: GeoReg,
  trackMat: MatReg,
) {
  const sampleCount = samples.length;
  const hwGalvMat = trackMat(new THREE.MeshStandardMaterial({ color: 0x94a3b8, roughness: 0.34, metalness: 0.82 }));
  const hwDarkSteelMat = trackMat(new THREE.MeshStandardMaterial({ color: 0x334155, roughness: 0.44, metalness: 0.72 }));
  const hwConcreteMat = trackMat(
    new THREE.MeshStandardMaterial({ map: textures.stoneNoiseMap, color: 0x9ca3af, roughness: 0.9, metalness: 0.05 }),
  );
  const signBackMat = trackMat(new THREE.MeshStandardMaterial({ color: 0x64748b, roughness: 0.5, metalness: 0.6 }));
  const hwMainFaceMat = trackMat(
    new THREE.MeshStandardMaterial({
      map: mainMap,
      emissive: 0xdff7ec,
      emissiveMap: mainMap,
      emissiveIntensity: 0.1,
      roughness: 0.32,
      metalness: 0.08,
    }),
  );
  const hwSubFaceMat = trackMat(
    new THREE.MeshStandardMaterial({
      map: subMap,
      emissive: 0xdff7ec,
      emissiveMap: subMap,
      emissiveIntensity: 0.1,
      roughness: 0.34,
      metalness: 0.08,
    }),
  );
  const hwLampMat = trackMat(
    new THREE.MeshStandardMaterial({
      color: 0xfffbeb,
      emissive: 0xfff4cc,
      emissiveIntensity: 0.3,
      roughness: 0.2,
    }),
  );

  const makeStrutGeo = (p1: THREE.Vector3, p2: THREE.Vector3, radius: number, segs = 6): THREE.BufferGeometry => {
    const dir = new THREE.Vector3().subVectors(p2, p1);
    const len = dir.length();
    const g = new THREE.CylinderGeometry(radius, radius, len, segs);
    const mid = new THREE.Vector3().addVectors(p1, p2).multiplyScalar(0.5);
    const quat = new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 1, 0), dir.normalize());
    const mat4 = new THREE.Matrix4().compose(mid, quat, new THREE.Vector3(1, 1, 1));
    g.applyMatrix4(mat4);
    return g;
  };

  // Main Overhead Highway Portal ("MADE BY KAIF")
  {
    const mainSmp = samples[Math.floor(mainFrac * sampleCount) % sampleCount];
    const portal = new THREE.Group();
    portal.position.copy(mainSmp.point);
    portal.rotation.y = Math.atan2(-mainSmp.tangent.x, -mainSmp.tangent.z);

    const trussParts: THREE.BufferGeometry[] = [];
    const footingParts: THREE.BufferGeometry[] = [];
    const darkParts: THREE.BufferGeometry[] = [];
    const lampParts: THREE.BufferGeometry[] = [];

    const colX = 12.6;
    for (const sx of [-colX, colX]) {
      const ped = new THREE.CylinderGeometry(0.62, 0.72, 1.15, 10);
      ped.translate(sx, 0.32, -0.38);
      footingParts.push(ped);

      const flange = new THREE.CylinderGeometry(0.48, 0.48, 0.12, 12);
      flange.translate(sx, 0.94, -0.38);
      trussParts.push(flange);

      for (let b = 0; b < 6; b++) {
        const ang = (b / 6) * Math.PI * 2;
        const bolt = new THREE.CylinderGeometry(0.036, 0.036, 0.14, 6);
        bolt.translate(sx + Math.cos(ang) * 0.38, 1.0, -0.38 + Math.sin(ang) * 0.38);
        darkParts.push(bolt);
      }

      const col = new THREE.CylinderGeometry(0.28, 0.32, 9.2, 12);
      col.translate(sx, 5.5, -0.38);
      trussParts.push(col);

      const cap = new THREE.CylinderGeometry(0.35, 0.35, 0.14, 12);
      cap.translate(sx, 10.12, -0.38);
      trussParts.push(cap);
    }

    const spanLen = colX * 2 + 0.6;
    const zF = -0.18;
    const zB = -0.62;
    const yBot = 7.45;
    const yTop = 9.55;
    for (const cy of [yBot, yTop]) {
      for (const cz of [zF, zB]) {
        const chord = new THREE.CylinderGeometry(0.11, 0.11, spanLen, 8);
        chord.rotateZ(Math.PI / 2);
        chord.translate(0, cy, cz);
        trussParts.push(chord);
      }
    }

    const bays = 12;
    const stepX = (colX * 2) / bays;
    for (let i = 0; i <= bays; i++) {
      const bx = -colX + i * stepX;
      trussParts.push(makeStrutGeo(new THREE.Vector3(bx, yBot, zF), new THREE.Vector3(bx, yTop, zF), 0.055));
      trussParts.push(makeStrutGeo(new THREE.Vector3(bx, yBot, zB), new THREE.Vector3(bx, yTop, zB), 0.055));
      trussParts.push(makeStrutGeo(new THREE.Vector3(bx, yTop, zF), new THREE.Vector3(bx, yTop, zB), 0.045));
      trussParts.push(makeStrutGeo(new THREE.Vector3(bx, yBot, zF), new THREE.Vector3(bx, yBot, zB), 0.045));
      if (i < bays) {
        const nx = bx + stepX;
        const up = i % 2 === 0;
        trussParts.push(
          makeStrutGeo(new THREE.Vector3(bx, up ? yBot : yTop, zF), new THREE.Vector3(nx, up ? yTop : yBot, zF), 0.048),
        );
        trussParts.push(
          makeStrutGeo(new THREE.Vector3(bx, up ? yBot : yTop, zB), new THREE.Vector3(nx, up ? yTop : yBot, zB), 0.048),
        );
      }
    }

    const bw = 11.8;
    const bh = 3.5;
    const by = 8.5;
    const bz = 0.06;

    const topFrame = new THREE.BoxGeometry(bw + 0.24, 0.14, 0.28);
    topFrame.translate(0, by + bh * 0.5 + 0.06, bz);
    const botFrame = new THREE.BoxGeometry(bw + 0.24, 0.14, 0.28);
    botFrame.translate(0, by - bh * 0.5 - 0.06, bz);
    const leftFrame = new THREE.BoxGeometry(0.14, bh + 0.24, 0.28);
    leftFrame.translate(-bw * 0.5 - 0.06, by, bz);
    const rightFrame = new THREE.BoxGeometry(0.14, bh + 0.24, 0.28);
    rightFrame.translate(bw * 0.5 + 0.06, by, bz);
    trussParts.push(topFrame, botFrame, leftFrame, rightFrame);

    for (const rx of [-4.4, -1.5, 1.5, 4.4]) {
      const rib = new THREE.BoxGeometry(0.14, bh + 0.2, 0.18);
      rib.translate(rx, by, -0.09);
      darkParts.push(rib);

      const arm = new THREE.BoxGeometry(0.08, 0.07, 0.92);
      arm.translate(rx, by - bh * 0.5 - 0.08, 0.45);
      darkParts.push(arm);

      const hood = new THREE.BoxGeometry(0.74, 0.12, 0.26);
      hood.translate(rx, by - bh * 0.5 - 0.04, 0.88);
      darkParts.push(hood);

      const bulb = new THREE.BoxGeometry(0.64, 0.04, 0.16);
      bulb.translate(rx, by - bh * 0.5 + 0.03, 0.86);
      lampParts.push(bulb);
    }

    const portalTrussGeo = trackGeo(mergeGeometries(trussParts, false));
    trussParts.forEach((g) => g.dispose());
    const portalFootGeo = trackGeo(mergeGeometries(footingParts, false));
    footingParts.forEach((g) => g.dispose());
    const portalDarkGeo = trackGeo(mergeGeometries(darkParts, false));
    darkParts.forEach((g) => g.dispose());
    const portalLampGeo = trackGeo(mergeGeometries(lampParts, false));
    lampParts.forEach((g) => g.dispose());

    const trussMesh = new THREE.Mesh(portalTrussGeo, hwGalvMat);
    trussMesh.castShadow = castShadow;
    trussMesh.receiveShadow = true;
    const footMesh = new THREE.Mesh(portalFootGeo, hwConcreteMat);
    footMesh.castShadow = castShadow;
    footMesh.receiveShadow = true;
    const darkMesh = new THREE.Mesh(portalDarkGeo, hwDarkSteelMat);
    darkMesh.castShadow = castShadow;
    const lampMesh = new THREE.Mesh(portalLampGeo, hwLampMat);

    const mainBoardGeo = trackGeo(new THREE.BoxGeometry(bw, bh, 0.2));
    const mainBoard = new THREE.Mesh(mainBoardGeo, [
      signBackMat,
      signBackMat,
      signBackMat,
      signBackMat,
      hwMainFaceMat,
      signBackMat,
    ]);
    mainBoard.position.set(0, by, bz);
    mainBoard.castShadow = castShadow;
    mainBoard.receiveShadow = true;

    portal.add(trussMesh, footMesh, darkMesh, lampMesh, mainBoard);
    group.add(portal);
  }

  // Secondary Overhead Cantilever Signboards ("MADE BY KAIF")
  {
    const cantTrussParts: THREE.BufferGeometry[] = [];
    const cantFootParts: THREE.BufferGeometry[] = [];
    const cantDarkParts: THREE.BufferGeometry[] = [];
    const cantLampParts: THREE.BufferGeometry[] = [];

    const mastX = 12.6;
    const ped = new THREE.CylinderGeometry(0.54, 0.64, 1.1, 10);
    ped.translate(mastX, 0.3, -0.3);
    cantFootParts.push(ped);

    const flange = new THREE.CylinderGeometry(0.42, 0.42, 0.12, 10);
    flange.translate(mastX, 0.89, -0.3);
    cantTrussParts.push(flange);

    const mast = new THREE.CylinderGeometry(0.24, 0.28, 7.5, 10);
    mast.translate(mastX, 4.65, -0.3);
    cantTrussParts.push(mast);

    const cap = new THREE.CylinderGeometry(0.3, 0.3, 0.12, 10);
    cap.translate(mastX, 8.42, -0.3);
    cantTrussParts.push(cap);

    const armStart = 1.1;
    const armEnd = mastX;
    const armLen = armEnd - armStart;
    const armMidX = (armStart + armEnd) * 0.5;
    const yCBot = 6.2;
    const yCTop = 7.75;
    for (const cy of [yCBot, yCTop]) {
      const boom = new THREE.CylinderGeometry(0.095, 0.105, armLen, 8);
      boom.rotateZ(Math.PI / 2);
      boom.translate(armMidX, cy, -0.3);
      cantTrussParts.push(boom);
    }

    const cBays = 6;
    const cStep = armLen / cBays;
    for (let i = 0; i <= cBays; i++) {
      const bx = armStart + i * cStep;
      cantTrussParts.push(makeStrutGeo(new THREE.Vector3(bx, yCBot, -0.3), new THREE.Vector3(bx, yCTop, -0.3), 0.048));
      if (i < cBays) {
        const nx = bx + cStep;
        const up = i % 2 === 0;
        cantTrussParts.push(
          makeStrutGeo(new THREE.Vector3(bx, up ? yCBot : yCTop, -0.3), new THREE.Vector3(nx, up ? yCTop : yCBot, -0.3), 0.042),
        );
      }
    }

    const sbw = 6.8;
    const sbh = 2.3;
    const sbx = 4.75;
    const sby = 6.95;
    const sbz = -0.02;

    const topF = new THREE.BoxGeometry(sbw + 0.2, 0.12, 0.24);
    topF.translate(sbx, sby + sbh * 0.5 + 0.05, sbz);
    const botF = new THREE.BoxGeometry(sbw + 0.2, 0.12, 0.24);
    botF.translate(sbx, sby - sbh * 0.5 - 0.05, sbz);
    const lF = new THREE.BoxGeometry(0.12, sbh + 0.2, 0.24);
    lF.translate(sbx - sbw * 0.5 - 0.05, sby, sbz);
    const rF = new THREE.BoxGeometry(0.12, sbh + 0.2, 0.24);
    rF.translate(sbx + sbw * 0.5 + 0.05, sby, sbz);
    cantTrussParts.push(topF, botF, lF, rF);

    for (const rx of [sbx - 2.1, sbx, sbx + 2.1]) {
      const rib = new THREE.BoxGeometry(0.12, sbh + 0.16, 0.18);
      rib.translate(rx, sby, -0.17);
      cantDarkParts.push(rib);
    }

    for (const lx of [sbx - 1.7, sbx + 1.7]) {
      const arm = new THREE.BoxGeometry(0.07, 0.06, 0.78);
      arm.translate(lx, sby - sbh * 0.5 - 0.06, 0.34);
      cantDarkParts.push(arm);

      const hood = new THREE.BoxGeometry(0.62, 0.1, 0.22);
      hood.translate(lx, sby - sbh * 0.5 - 0.02, 0.7);
      cantDarkParts.push(hood);

      const bulb = new THREE.BoxGeometry(0.52, 0.035, 0.14);
      bulb.translate(lx, sby - sbh * 0.5 + 0.04, 0.68);
      cantLampParts.push(bulb);
    }

    const cantTrussGeo = trackGeo(mergeGeometries(cantTrussParts, false));
    cantTrussParts.forEach((g) => g.dispose());
    const cantFootGeo = trackGeo(mergeGeometries(cantFootParts, false));
    cantFootParts.forEach((g) => g.dispose());
    const cantDarkGeo = trackGeo(mergeGeometries(cantDarkParts, false));
    cantDarkParts.forEach((g) => g.dispose());
    const cantLampGeo = trackGeo(mergeGeometries(cantLampParts, false));
    cantLampParts.forEach((g) => g.dispose());
    const cantBoardGeo = trackGeo(new THREE.BoxGeometry(sbw, sbh, 0.18));

    const subBoardMaterials = [
      signBackMat,
      signBackMat,
      signBackMat,
      signBackMat,
      hwSubFaceMat,
      signBackMat,
    ];

    for (const frac of subFracs) {
      const smp = samples[Math.floor(frac * sampleCount) % sampleCount];
      const cg = new THREE.Group();
      cg.position.copy(smp.point);
      cg.rotation.y = Math.atan2(-smp.tangent.x, -smp.tangent.z);

      const tMesh = new THREE.Mesh(cantTrussGeo, hwGalvMat);
      tMesh.castShadow = castShadow;
      tMesh.receiveShadow = true;
      const fMesh = new THREE.Mesh(cantFootGeo, hwConcreteMat);
      fMesh.castShadow = castShadow;
      fMesh.receiveShadow = true;
      const dMesh = new THREE.Mesh(cantDarkGeo, hwDarkSteelMat);
      dMesh.castShadow = castShadow;
      const lMesh = new THREE.Mesh(cantLampGeo, hwLampMat);
      const bMesh = new THREE.Mesh(cantBoardGeo, subBoardMaterials);
      bMesh.position.set(sbx, sby, sbz);
      bMesh.castShadow = castShadow;
      bMesh.receiveShadow = true;

      cg.add(tMesh, fMesh, dMesh, lMesh, bMesh);
      group.add(cg);
    }
  }

  return { hwMainFaceMat, hwSubFaceMat, hwLampMat };
}

export function buildSharedStreetlights(
  group: THREE.Group,
  samples: TrackSample[],
  halfWidth: number,
  sidewalkOuter: number,
  textures: ProceduralTextureSet,
  castShadow: boolean,
  trackGeo: GeoReg,
  trackMat: MatReg,
  skipFn?: (i: number) => boolean,
) {
  const sampleCount = samples.length;
  const lampInterval = 18;
  const lampCount = Math.floor(sampleCount / lampInterval);
  const railPostMat = trackMat(new THREE.MeshStandardMaterial({ color: 0x4b5563, metalness: 0.72, roughness: 0.42 }));

  const poleColGeo = new THREE.CylinderGeometry(0.08, 0.14, 7.6, 8);
  poleColGeo.translate(0, 3.8, 0);
  const basePlateGeo = new THREE.CylinderGeometry(0.24, 0.28, 0.35, 8);
  basePlateGeo.translate(0, 0.18, 0);
  const armGeo = new THREE.BoxGeometry(2.4, 0.11, 0.12);
  armGeo.translate(-1.1, 7.52, 0);
  const lampPoleGeo = trackGeo(mergeGeometries([poleColGeo, basePlateGeo, armGeo], false));
  poleColGeo.dispose();
  basePlateGeo.dispose();
  armGeo.dispose();

  const lampHeadGeo = trackGeo(new THREE.BoxGeometry(0.72, 0.15, 0.34));
  const lampHeadMat = trackMat(
    new THREE.MeshStandardMaterial({
      color: 0xfffbeb,
      emissive: 0xfde68a,
      emissiveIntensity: 1.45,
      roughness: 0.25,
    }),
  );

  const lampPoleInst = new THREE.InstancedMesh(lampPoleGeo, railPostMat, lampCount);
  const lampHeadInst = new THREE.InstancedMesh(lampHeadGeo, lampHeadMat, lampCount);
  lampPoleInst.castShadow = castShadow;

  const lampPoolGeo = trackGeo(new THREE.PlaneGeometry(16.5, 16.5));
  lampPoolGeo.rotateX(-Math.PI / 2);
  const lampPoolMat = trackMat(
    new THREE.MeshBasicMaterial({
      map: textures.lightPoolMap,
      color: 0xffc978,
      transparent: true,
      opacity: 0,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
      polygonOffset: true,
      polygonOffsetFactor: -3,
      polygonOffsetUnits: -3,
    }),
  );
  const lampPoolInst = new THREE.InstancedMesh(lampPoolGeo, lampPoolMat, lampCount);
  lampPoolInst.visible = false;

  const lampHaloGeo = trackGeo(new THREE.PlaneGeometry(3.4, 3.4));
  lampHaloGeo.rotateX(Math.PI / 2);
  const lampHaloMat = trackMat(
    new THREE.MeshBasicMaterial({
      map: textures.lightPoolMap,
      color: 0xffe4a8,
      transparent: true,
      opacity: 0,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
      side: THREE.DoubleSide,
    }),
  );
  const lampHaloInst = new THREE.InstancedMesh(lampHaloGeo, lampHaloMat, lampCount);
  lampHaloInst.visible = false;

  const dummy = new THREE.Object3D();
  const streetLightPositions: THREE.Vector3[] = [];
  let lIdx = 0;

  for (let i = 6; i < sampleCount && lIdx < lampCount; i += lampInterval) {
    if (skipFn && skipFn(i)) continue;
    const s = samples[i];
    const yaw = Math.atan2(s.tangent.x, s.tangent.z);
    const sideSign = -1;
    const basePos = s.point.clone().addScaledVector(s.right, sideSign * (sidewalkOuter - 0.35));

    dummy.position.copy(basePos);
    dummy.position.y += 0.19;
    dummy.rotation.set(0, yaw + Math.PI, 0);
    dummy.scale.set(1, 1, 1);
    dummy.updateMatrix();
    lampPoleInst.setMatrixAt(lIdx, dummy.matrix);

    const headPos = basePos.clone().addScaledVector(s.right, -sideSign * 2.05);
    headPos.y += 7.62;
    streetLightPositions.push(headPos.clone());
    dummy.position.copy(headPos);
    dummy.rotation.set(0, yaw, 0);
    dummy.updateMatrix();
    lampHeadInst.setMatrixAt(lIdx, dummy.matrix);

    dummy.position.copy(headPos);
    dummy.position.y -= 0.18;
    dummy.updateMatrix();
    lampHaloInst.setMatrixAt(lIdx, dummy.matrix);

    const poolPos = s.point.clone().addScaledVector(s.right, sideSign * (halfWidth * 0.68));
    dummy.position.copy(poolPos);
    dummy.position.y += 0.05;
    dummy.rotation.set(0, yaw, 0);
    dummy.updateMatrix();
    lampPoolInst.setMatrixAt(lIdx, dummy.matrix);

    lIdx++;
  }

  lampPoleInst.count = lIdx;
  lampPoleInst.instanceMatrix.needsUpdate = true;
  lampPoleInst.computeBoundingSphere();
  lampHeadInst.count = lIdx;
  lampHeadInst.instanceMatrix.needsUpdate = true;
  lampHeadInst.computeBoundingSphere();
  lampPoolInst.count = lIdx;
  lampPoolInst.instanceMatrix.needsUpdate = true;
  lampPoolInst.computeBoundingSphere();
  lampHaloInst.count = lIdx;
  lampHaloInst.instanceMatrix.needsUpdate = true;
  lampHaloInst.computeBoundingSphere();
  group.add(lampPoleInst, lampHeadInst, lampPoolInst, lampHaloInst);

  return { streetLightPositions, railPostMat, lampHeadMat, lampPoolMat, lampPoolInst, lampHaloMat, lampHaloInst };
}

export function buildSharedRoadSigns(
  group: THREE.Group,
  samples: TrackSample[],
  sidewalkOuter: number,
  sampleTerrainInfo: (x: number, z: number) => { y: number; minDist: number; roadY: number },
  railPostMat: THREE.Material,
  textures: ProceduralTextureSet,
  castShadow: boolean,
  trackGeo: GeoReg,
  trackMat: MatReg,
  speedFracs: number[],
  warnFracs: number[],
  dirFracs: number[],
  skipFn?: (i: number) => boolean,
) {
  const sampleCount = samples.length;
  const chevronMat = trackMat(
    new THREE.MeshStandardMaterial({
      map: textures.chevronSignMap,
      emissive: 0xf59e0b,
      emissiveMap: textures.chevronSignMap,
      emissiveIntensity: 0.45,
      roughness: 0.4,
    }),
  );
  const signPostGeo = trackGeo(new THREE.CylinderGeometry(0.065, 0.065, 2.8, 8));
  const chevronBoardGeo = trackGeo(new THREE.BoxGeometry(3.4, 1.7, 0.16));

  for (let i = 0; i < sampleCount; i += 14) {
    if (skipFn && skipFn(i)) continue;
    const smp = samples[i];
    if (Math.abs(smp.curvature) > 0.0078) {
      const outsideSign = smp.curvature > 0 ? -1 : 1;
      const signGroup = new THREE.Group();
      const pos = smp.point.clone().addScaledVector(smp.right, outsideSign * (sidewalkOuter + 0.6));
      const signTerr = sampleTerrainInfo(pos.x, pos.z);
      signGroup.position.set(pos.x, signTerr.y - 0.06, pos.z);
      signGroup.lookAt(smp.point.x - smp.tangent.x * 8, signTerr.y - 0.06, smp.point.z - smp.tangent.z * 8);

      const post = new THREE.Mesh(signPostGeo, railPostMat);
      post.position.y = 1.4;
      post.castShadow = castShadow;
      signGroup.add(post);

      const board = new THREE.Mesh(chevronBoardGeo, chevronMat);
      board.position.y = 2.6;
      board.castShadow = castShadow;
      signGroup.add(board);

      group.add(signGroup);
    }
  }

  const speedDiscGeo = trackGeo(new THREE.CylinderGeometry(0.68, 0.68, 0.08, 24));
  speedDiscGeo.rotateX(Math.PI / 2);
  const speedSignMat = trackMat(
    new THREE.MeshStandardMaterial({ map: textures.speedSignMap, roughness: 0.35, metalness: 0.1 }),
  );
  const signBackMat = trackMat(new THREE.MeshStandardMaterial({ color: 0x64748b, roughness: 0.5, metalness: 0.6 }));

  for (const frac of speedFracs) {
    const idx = Math.floor(frac * sampleCount) % sampleCount;
    if (skipFn && skipFn(idx)) continue;
    const smp = samples[idx];
    const sg = new THREE.Group();
    sg.position.copy(smp.point).addScaledVector(smp.right, sidewalkOuter - 0.38);
    sg.position.y += 0.19;
    sg.rotation.y = Math.atan2(-smp.tangent.x, -smp.tangent.z);

    const post = new THREE.Mesh(signPostGeo, railPostMat);
    post.position.y = 1.4;
    post.castShadow = castShadow;
    sg.add(post);

    const face = new THREE.Mesh(speedDiscGeo, [signBackMat, speedSignMat, signBackMat]);
    face.position.y = 2.75;
    face.castShadow = castShadow;
    sg.add(face);
    group.add(sg);
  }

  const warnPlateGeo = trackGeo(new THREE.BoxGeometry(1.15, 1.15, 0.08));
  const warnMat = trackMat(new THREE.MeshStandardMaterial({ map: textures.warningSignMap, roughness: 0.36 }));
  for (const frac of warnFracs) {
    const idx = Math.floor(frac * sampleCount) % sampleCount;
    if (skipFn && skipFn(idx)) continue;
    const smp = samples[idx];
    const wg = new THREE.Group();
    wg.position.copy(smp.point).addScaledVector(smp.right, sidewalkOuter - 0.38);
    wg.position.y += 0.19;
    wg.rotation.y = Math.atan2(-smp.tangent.x, -smp.tangent.z);

    const post = new THREE.Mesh(signPostGeo, railPostMat);
    post.position.y = 1.4;
    post.castShadow = castShadow;
    wg.add(post);

    const diamond = new THREE.Mesh(warnPlateGeo, [
      signBackMat,
      signBackMat,
      signBackMat,
      signBackMat,
      warnMat,
      signBackMat,
    ]);
    diamond.position.y = 2.8;
    diamond.rotation.z = Math.PI / 4;
    diamond.castShadow = castShadow;
    wg.add(diamond);
    group.add(wg);
  }

  const dirBoardGeo = trackGeo(new THREE.BoxGeometry(4.4, 2.2, 0.14));
  const dirBoardMat = trackMat(new THREE.MeshStandardMaterial({ map: textures.directionSignMap, roughness: 0.38 }));
  const tallPostGeo = trackGeo(new THREE.CylinderGeometry(0.09, 0.1, 4.4, 8));

  for (const frac of dirFracs) {
    const idx = Math.floor(frac * sampleCount) % sampleCount;
    if (skipFn && skipFn(idx)) continue;
    const smp = samples[idx];
    const dg = new THREE.Group();
    const dx = smp.point.x + smp.right.x * -(sidewalkOuter + 1.4);
    const dz = smp.point.z + smp.right.z * -(sidewalkOuter + 1.4);
    const dTerr = sampleTerrainInfo(dx, dz);
    dg.position.set(dx, dTerr.y - 0.06, dz);
    dg.rotation.y = Math.atan2(-smp.tangent.x, -smp.tangent.z);

    for (const px of [-1.45, 1.45]) {
      const p = new THREE.Mesh(tallPostGeo, railPostMat);
      p.position.set(px, 2.2, 0);
      p.castShadow = castShadow;
      dg.add(p);
    }
    const board = new THREE.Mesh(dirBoardGeo, [
      signBackMat,
      signBackMat,
      signBackMat,
      signBackMat,
      dirBoardMat,
      signBackMat,
    ]);
    board.position.y = 3.85;
    board.castShadow = castShadow;
    dg.add(board);
    group.add(dg);
  }
}

export function buildSharedRoadsideBuildings(
  group: THREE.Group,
  samples: TrackSample[],
  spots: Array<{ frac: number; side: 1 | -1; kind: 'shop' | 'house' | 'garage'; dist: number }>,
  sidewalkOuter: number,
  sampleTerrainInfo: (x: number, z: number) => { y: number; minDist: number; roadY: number },
  isClearOfTrack: (x: number, z: number, margin: number) => boolean,
  isClearOfStructures: (x: number, z: number, radius: number) => boolean,
  placedStructures: Array<{ x: number; z: number; r: number }>,
  textures: ProceduralTextureSet,
  castShadow: boolean,
  trackGeo: GeoReg,
  trackMat: MatReg,
  theme: 'alpine' | 'coastal' = 'alpine',
) {
  const sampleCount = samples.length;
  const concretePlinthMat = trackMat(
    new THREE.MeshStandardMaterial({ map: textures.stoneNoiseMap, color: 0x64748b, roughness: 0.9 }),
  );
  const roofMat = trackMat(
    new THREE.MeshStandardMaterial({
      map: textures.roofTileMap,
      color: theme === 'coastal' ? 0xd97757 : 0xffffff,
      roughness: 0.78,
    }),
  );
  const shopWallMat = trackMat(
    new THREE.MeshStandardMaterial({
      map: textures.stoneNoiseMap,
      color: theme === 'coastal' ? 0xf8f4ec : 0xe7dec8,
      roughness: 0.85,
    }),
  );
  const shopFrontMat = trackMat(
    new THREE.MeshStandardMaterial({
      map: textures.shopFacadeMap,
      emissive: 0xffd27d,
      emissiveMap: textures.shopEmissiveMap,
      emissiveIntensity: 0,
      roughness: 0.72,
    }),
  );
  const awningMat = trackMat(
    new THREE.MeshStandardMaterial({
      color: theme === 'coastal' ? 0x0284c7 : 0x991b1b,
      roughness: 0.65,
    }),
  );

  const houseWallMat = trackMat(
    new THREE.MeshStandardMaterial({
      map: textures.stoneNoiseMap,
      color: theme === 'coastal' ? 0xf4efe6 : 0xded6c6,
      roughness: 0.86,
    }),
  );
  const houseFrontMat = trackMat(
    new THREE.MeshStandardMaterial({
      map: textures.houseFacadeMap,
      emissive: 0xffcf70,
      emissiveMap: textures.houseEmissiveMap,
      emissiveIntensity: 0,
      roughness: 0.78,
    }),
  );
  const chimneyMat = trackMat(
    new THREE.MeshStandardMaterial({ map: textures.stoneNoiseMap, color: 0x78716c, roughness: 0.9 }),
  );

  const garageWallMat = trackMat(
    new THREE.MeshStandardMaterial({ map: textures.stoneNoiseMap, color: 0xcbd5e1, roughness: 0.72 }),
  );
  const garageFrontMat = trackMat(new THREE.MeshStandardMaterial({ map: textures.garageFacadeMap, roughness: 0.65 }));
  const canopyMat = trackMat(new THREE.MeshStandardMaterial({ color: 0x1e293b, roughness: 0.45, metalness: 0.4 }));
  const canopyTrimMat = trackMat(
    new THREE.MeshStandardMaterial({
      color: theme === 'coastal' ? 0x38bdf8 : 0xf59e0b,
      roughness: 0.35,
    }),
  );
  const drivewayMat = trackMat(new THREE.MeshStandardMaterial({ color: 0x3b4048, roughness: 0.88 }));

  const plinthGeo = trackGeo(new THREE.BoxGeometry(11.4, 2.0, 8.6));
  const shopApronGeo = trackGeo(new THREE.BoxGeometry(11.8, 0.16, 4.4));
  const shopBodyGeo = trackGeo(new THREE.BoxGeometry(10.8, 4.4, 7.6));
  const shopAwningGeo = trackGeo(new THREE.BoxGeometry(11.0, 0.25, 2.2));
  const shopRoofTrimGeo = trackGeo(new THREE.BoxGeometry(11.2, 0.4, 8.0));
  const acBoxGeo = trackGeo(new THREE.BoxGeometry(1.5, 0.8, 1.2));

  const houseBodyGeo = trackGeo(new THREE.BoxGeometry(10.0, 6.4, 8.2));
  const houseRoofGeo = trackGeo(new THREE.ConeGeometry(7.6, 3.2, 4));
  houseRoofGeo.rotateY(Math.PI / 4);
  const chimneyGeo = trackGeo(new THREE.BoxGeometry(0.85, 2.2, 0.85));

  const garBodyGeo = trackGeo(new THREE.BoxGeometry(12.6, 4.8, 7.6));
  const garPlinthGeo = trackGeo(new THREE.BoxGeometry(14.0, 2.0, 13.6));
  const garApronGeo = trackGeo(new THREE.BoxGeometry(13.6, 0.16, 6.2));
  const garCanopyGeo = trackGeo(new THREE.BoxGeometry(13.2, 0.45, 5.2));
  const garCanopyStripeGeo = trackGeo(new THREE.BoxGeometry(13.3, 0.14, 5.3));
  const garPillarGeo = trackGeo(new THREE.BoxGeometry(0.45, 4.4, 0.45));
  const pumpGeo = trackGeo(new THREE.BoxGeometry(0.85, 1.85, 0.65));

  const buildShop = (): THREE.Group => {
    const g = new THREE.Group();
    const plinth = new THREE.Mesh(plinthGeo, concretePlinthMat);
    plinth.position.y = -0.9;
    plinth.receiveShadow = true;
    g.add(plinth);

    const apron = new THREE.Mesh(shopApronGeo, drivewayMat);
    apron.position.set(0, 0.04, 5.8);
    apron.receiveShadow = true;
    g.add(apron);

    const body = new THREE.Mesh(shopBodyGeo, [
      shopWallMat,
      shopWallMat,
      shopWallMat,
      shopWallMat,
      shopFrontMat,
      shopWallMat,
    ]);
    body.position.y = 2.2;
    body.castShadow = castShadow;
    body.receiveShadow = true;
    g.add(body);

    const awning = new THREE.Mesh(shopAwningGeo, awningMat);
    awning.position.set(0, 3.1, 4.7);
    awning.rotation.x = 0.22;
    awning.castShadow = castShadow;
    g.add(awning);

    const roofTrim = new THREE.Mesh(shopRoofTrimGeo, canopyMat);
    roofTrim.position.y = 4.55;
    g.add(roofTrim);

    const ac = new THREE.Mesh(acBoxGeo, garageWallMat);
    ac.position.set(2.4, 5.1, -1.2);
    g.add(ac);
    return g;
  };

  const buildHouse = (): THREE.Group => {
    const g = new THREE.Group();
    const plinth = new THREE.Mesh(plinthGeo, concretePlinthMat);
    plinth.position.y = -0.9;
    plinth.receiveShadow = true;
    g.add(plinth);

    const body = new THREE.Mesh(houseBodyGeo, [
      houseFrontMat,
      houseFrontMat,
      houseWallMat,
      houseWallMat,
      houseFrontMat,
      houseFrontMat,
    ]);
    body.position.y = 3.2;
    body.castShadow = castShadow;
    body.receiveShadow = true;
    g.add(body);

    const roof = new THREE.Mesh(houseRoofGeo, roofMat);
    roof.position.y = 7.95;
    roof.scale.set(1.12, 1.0, 0.96);
    roof.castShadow = castShadow;
    g.add(roof);

    const chimney = new THREE.Mesh(chimneyGeo, chimneyMat);
    chimney.position.set(-2.6, 8.2, -1.4);
    chimney.castShadow = castShadow;
    g.add(chimney);
    return g;
  };

  const buildServiceGarage = (): THREE.Group => {
    const g = new THREE.Group();
    const plinth = new THREE.Mesh(garPlinthGeo, concretePlinthMat);
    plinth.position.set(0, -0.9, 2.1);
    plinth.receiveShadow = true;
    g.add(plinth);

    const apron = new THREE.Mesh(garApronGeo, drivewayMat);
    apron.position.set(0, 0.06, 6.2);
    apron.receiveShadow = true;
    g.add(apron);

    const body = new THREE.Mesh(garBodyGeo, [
      garageWallMat,
      garageWallMat,
      garageWallMat,
      garageWallMat,
      garageFrontMat,
      garageWallMat,
    ]);
    body.position.set(0, 2.4, 0);
    body.castShadow = castShadow;
    body.receiveShadow = true;
    g.add(body);

    const canopy = new THREE.Mesh(garCanopyGeo, canopyMat);
    canopy.position.set(0, 4.4, 5.8);
    canopy.castShadow = castShadow;
    g.add(canopy);

    const canopyStripe = new THREE.Mesh(garCanopyStripeGeo, canopyTrimMat);
    canopyStripe.position.set(0, 4.65, 5.8);
    g.add(canopyStripe);

    for (const px of [-5.2, 5.2]) {
      const pil = new THREE.Mesh(garPillarGeo, garageWallMat);
      pil.position.set(px, 2.2, 7.6);
      pil.castShadow = castShadow;
      g.add(pil);
    }
    for (const fx of [-2.4, 2.4]) {
      const pump = new THREE.Mesh(pumpGeo, awningMat);
      pump.position.set(fx, 0.92, 6.2);
      pump.castShadow = castShadow;
      g.add(pump);
    }
    return g;
  };

  for (const spot of spots) {
    const s = samples[Math.floor(spot.frac * sampleCount) % sampleCount];
    const bx = s.point.x + s.right.x * spot.side * spot.dist;
    const bz = s.point.z + s.right.z * spot.side * spot.dist;

    if (!isClearOfTrack(bx, bz, sidewalkOuter + 6.2)) continue;
    if (!isClearOfStructures(bx, bz, 12.5)) continue;

    const terr = sampleTerrainInfo(bx, bz);
    const bGroup =
      spot.kind === 'shop'
        ? buildShop()
        : spot.kind === 'garage'
          ? buildServiceGarage()
          : buildHouse();

    bGroup.position.set(bx, terr.y + 0.05, bz);
    bGroup.lookAt(s.point.x, terr.y + 0.05, s.point.z);
    group.add(bGroup);
    placedStructures.push({ x: bx, z: bz, r: spot.kind === 'garage' ? 14.5 : 12.0 });
  }

  return { shopFrontMat, houseFrontMat };
}
