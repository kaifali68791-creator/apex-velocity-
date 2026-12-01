import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { buildCoastalHighwayTrack } from './maps/coastalHighway';
import { buildMountainValleyTrack } from './maps/mountainValley';
import { ProceduralTextureSet } from './textures';
import { buildTrackBranding } from './trackBranding';
import { buildSharedRoadBranding, RoadBrandingSpec } from './trackShared';
import { MapId } from './types';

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

const WORLD_UP = new THREE.Vector3(0, 1, 0);

export function groundHeightAt(x: number, z: number): number {
  const wave1 = Math.sin(x * 0.011) * Math.cos(z * 0.011) * 4.2;
  const wave2 = Math.sin(x * 0.026 + 1.1) * Math.sin(z * 0.021) * 1.8;
  const ridgeNoise =
    Math.abs(Math.sin(x * 0.0055 + 0.7) * Math.cos(z * 0.0062 - 0.4)) * 26 +
    Math.sin(x * 0.014 - z * 0.011) * 6.5;

  const distFromCenter = Math.hypot(x, z);
  const mountainWeight = THREE.MathUtils.smoothstep(distFromCenter, 265, 620);
  const outerClimb = Math.max(0, (distFromCenter - 275) * 0.13);
  const centerMound = Math.max(0, 1 - distFromCenter / 95) * 9.5;

  return -0.7 + wave1 + wave2 + centerMound + mountainWeight * (ridgeNoise + outerClimb);
}

function createGrassTuftGeometry(): THREE.BufferGeometry {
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

function createPineCanopyGeometry(): THREE.BufferGeometry {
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

function createBroadleafCanopyGeometry(): THREE.BufferGeometry {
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

function createBushGeometry(): THREE.BufferGeometry {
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

function createNaturalRockGeometry(): THREE.BufferGeometry {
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

/**
 * Builds a merged wooden park bench geometry (seat slats, backrest, and legs, grounded at y=0, facing +Z).
 */
function createBenchGeometry(): THREE.BufferGeometry {
  const parts: THREE.BufferGeometry[] = [];
  // Seat & backrest planks
  const seat = new THREE.BoxGeometry(1.75, 0.07, 0.48);
  seat.translate(0, 0.46, 0);
  parts.push(seat);

  const back = new THREE.BoxGeometry(1.75, 0.38, 0.06);
  back.rotateX(-0.14);
  back.translate(0, 0.74, -0.22);
  parts.push(back);

  // Left & right legs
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

/**
 * Builds a sloped-profile Concrete Jersey Safety Barrier (2.8m long along Z, grounded at y=0).
 */
function createJerseyBarrierGeometry(): THREE.BufferGeometry {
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

/**
 * Builds a wooden post-and-rail fence segment (3.6m span along Z, grounded at y=0).
 */
function createFenceSegmentGeometry(): THREE.BufferGeometry {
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

/**
 * Builds a wooden utility/electric pole with double crossarm and insulators (grounded at y=0).
 */
function createUtilityPoleGeometry(): THREE.BufferGeometry {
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

export function buildRaceTrack(
  textures: ProceduralTextureSet,
  castShadow: boolean,
  mapId: MapId = 'valley',
): BuiltTrack {
  if (mapId === 'mountain') {
    return buildMountainValleyTrack(textures, castShadow);
  }
  if (mapId === 'coastal') {
    return buildCoastalHighwayTrack(textures, castShadow);
  }

  const disposables: Array<{ dispose: () => void }> = [];
  const trackGeo = <T extends THREE.BufferGeometry>(g: T): T => {
    disposables.push(g);
    return g;
  };
  const trackMat = <T extends THREE.Material>(m: T): T => {
    disposables.push(m);
    return m;
  };

  const group = new THREE.Group();
  const roadWidth = 19.0;
  const halfWidth = roadWidth * 0.5;
  const curbWidth = 1.35;
  const guardrailOffset = halfWidth + curbWidth + 0.15; // 11.0m
  const sidewalkInner = guardrailOffset + 0.12; // 11.12m
  const sidewalkOuter = sidewalkInner + 2.4; // 13.52m

  // Exact preserved circuit spline
  const controlPoints = [
    new THREE.Vector3(0, 0.0, -172),
    new THREE.Vector3(128, 1.5, -170),
    new THREE.Vector3(224, 5.2, -122),
    new THREE.Vector3(246, 8.2, 4),
    new THREE.Vector3(196, 4.4, 118),
    new THREE.Vector3(108, 0.8, 158),
    new THREE.Vector3(34, 2.8, 96),
    new THREE.Vector3(-48, 3.6, 158),
    new THREE.Vector3(-156, 6.2, 164),
    new THREE.Vector3(-234, 9.0, 82),
    new THREE.Vector3(-224, 4.6, -46),
    new THREE.Vector3(-142, 1.0, -152),
  ];

  const curve = new THREE.CatmullRomCurve3(controlPoints, true, 'catmullrom', 0.45);
  const totalLength = curve.getLength();
  const sampleCount = 720;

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

  // Shared terrain height & track-clearance queries so every roadside object sits flush with zero floating/overlap
  const sampleTerrainInfo = (x: number, z: number): { y: number; minDist: number; roadY: number } => {
    let bestDistSq = Infinity;
    let bestRoadY = 0;
    for (let i = 0; i < sampleCount; i += 3) {
      const sp = samples[i].point;
      const dx = x - sp.x;
      const dz = z - sp.z;
      const d2 = dx * dx + dz * dz;
      if (d2 < bestDistSq) {
        bestDistSq = d2;
        bestRoadY = sp.y;
      }
    }
    const dist = Math.sqrt(bestDistSq);
    const naturalY = groundHeightAt(x, z);
    const blend = THREE.MathUtils.smoothstep(dist, sidewalkOuter - 0.5, sidewalkOuter + 24);
    const roadBedY = bestRoadY - 0.42;
    return {
      y: THREE.MathUtils.lerp(roadBedY, naturalY, blend),
      minDist: dist,
      roadY: bestRoadY,
    };
  };

  const isClearOfTrack = (x: number, z: number, margin: number): boolean => {
    for (let i = 0; i < sampleCount; i += 2) {
      const sp = samples[i].point;
      const dx = x - sp.x;
      const dz = z - sp.z;
      if (dx * dx + dz * dz < margin * margin) return false;
    }
    return true;
  };

  const placedStructures: Array<{ x: number; z: number; r: number }> = [];
  const isClearOfStructures = (x: number, z: number, radius: number): boolean => {
    for (const st of placedStructures) {
      const dx = x - st.x;
      const dz = z - st.z;
      const minGap = st.r + radius;
      if (dx * dx + dz * dz < minGap * minGap) return false;
    }
    return true;
  };

  // 1. High-Detail Asphalt Road Surface (PBR normal/roughness maps + world-space cracks, patches & grazing reflections)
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

        // Subtle macro aging & aggregate tone variation across the circuit
        diffuseColor.rgb *= mix(0.88, 1.12, roadMacro);

        // Non-repeating world-space asphalt repair patches & tar seams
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

        // Non-repeating meandering tar-sealed cracks
        vec2 crackWarp = vec2(roadNoise(roadWp * 0.16), roadNoise(roadWp * 0.16 + 17.3)) * 2.2;
        float ridgeA = abs(roadNoise(roadWp * 0.19 + crackWarp) - 0.5);
        float ridgeB = abs(roadNoise(roadWp * 0.37 - crackWarp * 0.7 + 41.2) - 0.5);
        float crackA = 1.0 - smoothstep(0.008, 0.022, ridgeA);
        float crackB = (1.0 - smoothstep(0.006, 0.018, ridgeB)) * smoothstep(0.45, 0.72, roadMacro);
        float roadTarMask = clamp(max(max(crackA * 0.85, crackB * 0.75), patchSeam * 0.9), 0.0, 1.0);

        // Curve braking & apex tire rubber buildup
        float absCurv = abs(vRoadCurv);
        float curvFactor = smoothstep(0.0042, 0.014, absCurv);
        float apexBias = vRoadCurv > 0.0 ? (1.0 - smoothstep(0.12, 0.55, vRoadUv.x)) : (1.0 - smoothstep(0.12, 0.55, 1.0 - vRoadUv.x));
        float roadRubberMask = curvFactor * (0.35 + 0.65 * apexBias) * (0.55 + 0.45 * roadNoise(roadWp * 0.25));

        // Road edge grit & subtle damp reflection zones
        float edgeDist = min(vRoadUv.x, 1.0 - vRoadUv.x);
        float roadEdgeGrit = 1.0 - smoothstep(0.006, 0.036, edgeDist);
        float roadDampMask = smoothstep(0.62, 0.84, roadFbm(roadWp * 0.03 + vec2(9.4, -3.1)));

        // Rain puddles concentrated along wheel-track ruts & low spots when uWetness > 0
        float laneRut = exp(-pow((vRoadUv.x - 0.24) * 9.0, 2.0)) + exp(-pow((vRoadUv.x - 0.76) * 9.0, 2.0));
        float puddleNoise = roadFbm(roadWp * 0.085 + vec2(3.7, -5.2));
        float roadPuddleMask = smoothstep(0.50, 0.68, puddleNoise + laneRut * 0.14) * uWetness;

        // Protect painted white/amber lane markings from heavy darkening
        float paintLum = max(diffuseColor.r, max(diffuseColor.g, diffuseColor.b));
        float paintGuard = 1.0 - smoothstep(0.32, 0.52, paintLum);

        diffuseColor.rgb = mix(diffuseColor.rgb, diffuseColor.rgb * 0.74, roadPatchMask * 0.68 * paintGuard);
        diffuseColor.rgb = mix(diffuseColor.rgb, vec3(0.028, 0.031, 0.038), roadTarMask * 0.86 * (0.35 + 0.65 * paintGuard));
        diffuseColor.rgb = mix(diffuseColor.rgb, diffuseColor.rgb * 0.68, roadRubberMask * 0.58 * paintGuard);
        diffuseColor.rgb = mix(diffuseColor.rgb, vec3(0.26, 0.24, 0.21), roadEdgeGrit * 0.45);
        diffuseColor.rgb *= mix(1.0, 0.80, roadDampMask * 0.52);

        // Wet tarmac darkening & subtle puddle sheen tint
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

        // Rain wetness + mirror-like puddles with subtle animated raindrop shimmer
        float wetBaseRough = mix(roughnessFactor, 0.24, uWetness * 0.82);
        float rippleRing = 0.5 + 0.5 * sin(roadNoise(roadWp * 2.2) * 28.0 - uTime * 9.5);
        roughnessFactor = mix(wetBaseRough, 0.05 + rippleRing * 0.045, roadPuddleMask);`,
      );
  };

  const roadMesh = new THREE.Mesh(roadGeo, roadMat);
  roadMesh.receiveShadow = true;
  group.add(roadMesh);

  // 1b. Flush Retro-Reflective Cat's-Eye Road Studs (visual-only detail along centerline & curves)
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
  const maxStuds = 320;
  const studInst = new THREE.InstancedMesh(studGeo, studMat, maxStuds);
  studInst.receiveShadow = true;
  let stIdx = 0;
  for (let i = 3; i < sampleCount && stIdx < maxStuds; i += 6) {
    const s = samples[i];
    const yaw = Math.atan2(s.tangent.x, s.tangent.z);
    // Centerline reflector stud
    studDummy.position.copy(s.point);
    studDummy.position.y += 0.008;
    studDummy.rotation.set(0, yaw, 0);
    studDummy.scale.set(1, 1, 1);
    studDummy.updateMatrix();
    studInst.setMatrixAt(stIdx++, studDummy.matrix);

    // Shoulder curve studs on sweeping bends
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

  // 2. Inner & Outer Racing Rumble Curbs (smooth normals + curvature-aware stone/paint weathering)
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

  const buildCurbRibbon = (sideSign: number) => {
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
  };
  buildCurbRibbon(-1);
  buildCurbRibbon(1);

  // 3. Raised Concrete Sidewalks (full-resolution 720-segment smooth curve alignment + curb riser + apron)
  const sidewalkMat = trackMat(
    new THREE.MeshStandardMaterial({
      map: textures.sidewalkMap,
      roughness: 0.86,
      metalness: 0.04,
    }),
  );

  const buildSidewalkRibbon = (sideSign: number) => {
    const pos: number[] = [];
    const uv: number[] = [];
    const idx: number[] = [];
    const r0 = halfWidth + curbWidth;
    const r1 = sidewalkInner;
    const r2 = sidewalkOuter;
    const r3 = sidewalkOuter + 0.55;

    let ring = 0;
    for (let i = 0; i <= sampleCount; i++) {
      const s = samples[i % sampleCount];
      const p0 = s.point.clone().addScaledVector(s.right, sideSign * r0);
      const p1 = s.point.clone().addScaledVector(s.right, sideSign * r1);
      const p2 = s.point.clone().addScaledVector(s.right, sideSign * r2);
      const p3 = s.point.clone().addScaledVector(s.right, sideSign * r3);

      p0.y += 0.05;
      p1.y += 0.19;
      p2.y += 0.19;
      p3.y -= 0.45;

      const vCoord = (i / sampleCount) * (totalLength / 6.0);
      if (sideSign > 0) {
        pos.push(p0.x, p0.y, p0.z, p1.x, p1.y, p1.z, p2.x, p2.y, p2.z, p3.x, p3.y, p3.z);
        uv.push(0, vCoord, 0.08, vCoord, 0.92, vCoord, 1, vCoord);
      } else {
        pos.push(p3.x, p3.y, p3.z, p2.x, p2.y, p2.z, p1.x, p1.y, p1.z, p0.x, p0.y, p0.z);
        uv.push(1, vCoord, 0.92, vCoord, 0.08, vCoord, 0, vCoord);
      }

      if (i > 0) {
        const prev = (ring - 1) * 4;
        const curr = ring * 4;
        for (let seg = 0; seg < 3; seg++) {
          const a = prev + seg;
          const b = prev + seg + 1;
          const c = curr + seg;
          const d = curr + seg + 1;
          idx.push(a, b, c, b, d, c);
        }
      }
      ring++;
    }

    const swGeo = trackGeo(new THREE.BufferGeometry());
    swGeo.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
    swGeo.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
    swGeo.setIndex(idx);
    swGeo.computeVertexNormals();

    const mesh = new THREE.Mesh(swGeo, sidewalkMat);
    mesh.receiveShadow = true;
    group.add(mesh);
  };
  buildSidewalkRibbon(-1);
  buildSidewalkRibbon(1);

  // 3b. Crushed Gravel & Earth Verge Skirt (seamless visual connection from sidewalk apron into terrain)
  const shoulderMat = trackMat(
    new THREE.MeshStandardMaterial({
      map: textures.shoulderGravelMap,
      vertexColors: true,
      roughness: 0.95,
      metalness: 0.0,
      polygonOffset: true,
      polygonOffsetFactor: -1,
      polygonOffsetUnits: -1,
    }),
  );
  const shColInner = new THREE.Color(0x7c7466);
  const shColMid = new THREE.Color(0x6d6952);
  const shColOuter = new THREE.Color(0x526536);

  const buildShoulderSkirt = (sideSign: number) => {
    const pos: number[] = [];
    const uv: number[] = [];
    const col: number[] = [];
    const idx: number[] = [];
    const s0 = sidewalkOuter + 0.14;
    const s1 = sidewalkOuter + 1.45;
    const s2 = sidewalkOuter + 5.6;

    for (let i = 0; i <= sampleCount; i++) {
      const s = samples[i % sampleCount];
      const p0 = s.point.clone().addScaledVector(s.right, sideSign * s0);
      const p1 = s.point.clone().addScaledVector(s.right, sideSign * s1);
      const p2 = s.point.clone().addScaledVector(s.right, sideSign * s2);

      const t1 = sampleTerrainInfo(p1.x, p1.z);
      const t2 = sampleTerrainInfo(p2.x, p2.z);

      p0.y -= 0.1;
      p1.y = t1.y + 0.04;
      p2.y = t2.y - 0.16;

      const vCoord = (i / sampleCount) * (totalLength / 8.0);
      if (sideSign > 0) {
        pos.push(p0.x, p0.y, p0.z, p1.x, p1.y, p1.z, p2.x, p2.y, p2.z);
        uv.push(0, vCoord, 0.35, vCoord, 1, vCoord);
        col.push(
          shColInner.r,
          shColInner.g,
          shColInner.b,
          shColMid.r,
          shColMid.g,
          shColMid.b,
          shColOuter.r,
          shColOuter.g,
          shColOuter.b,
        );
      } else {
        pos.push(p2.x, p2.y, p2.z, p1.x, p1.y, p1.z, p0.x, p0.y, p0.z);
        uv.push(1, vCoord, 0.35, vCoord, 0, vCoord);
        col.push(
          shColOuter.r,
          shColOuter.g,
          shColOuter.b,
          shColMid.r,
          shColMid.g,
          shColMid.b,
          shColInner.r,
          shColInner.g,
          shColInner.b,
        );
      }

      if (i > 0) {
        const prev = (i - 1) * 3;
        const curr = i * 3;
        for (let seg = 0; seg < 2; seg++) {
          const a = prev + seg;
          const b = prev + seg + 1;
          const c = curr + seg;
          const d = curr + seg + 1;
          idx.push(a, b, c, b, d, c);
        }
      }
    }

    const shGeo = trackGeo(new THREE.BufferGeometry());
    shGeo.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
    shGeo.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
    shGeo.setAttribute('color', new THREE.Float32BufferAttribute(col, 3));
    shGeo.setIndex(idx);
    shGeo.computeVertexNormals();

    const mesh = new THREE.Mesh(shGeo, shoulderMat);
    mesh.receiveShadow = true;
    group.add(mesh);
  };
  buildShoulderSkirt(-1);
  buildShoulderSkirt(1);

  // 4. Galvanized Steel Guardrails, I-Beam Posts, Reflectors & Concrete Jersey Barriers
  const railMat = trackMat(
    new THREE.MeshStandardMaterial({
      color: 0x9ca3af,
      roughness: 0.36,
      metalness: 0.78,
      side: THREE.DoubleSide,
    }),
  );

  const buildGuardrailBeam = (sideSign: number) => {
    const pos: number[] = [];
    const idx: number[] = [];
    const step = 2;
    let ring = 0;

    for (let i = 0; i <= sampleCount; i += step) {
      const s = samples[i % sampleCount];
      const base = s.point.clone().addScaledVector(s.right, sideSign * guardrailOffset);
      pos.push(base.x, base.y + 0.5, base.z, base.x, base.y + 0.88, base.z);
      if (i > 0) {
        const b = (ring - 1) * 2;
        if (sideSign > 0) {
          idx.push(b, b + 2, b + 1, b + 1, b + 2, b + 3);
        } else {
          idx.push(b, b + 1, b + 2, b + 1, b + 3, b + 2);
        }
      }
      ring++;
    }

    const gGeo = trackGeo(new THREE.BufferGeometry());
    gGeo.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
    gGeo.setIndex(idx);
    gGeo.computeVertexNormals();

    const mesh = new THREE.Mesh(gGeo, railMat);
    mesh.receiveShadow = true;
    mesh.castShadow = castShadow;
    group.add(mesh);
  };
  buildGuardrailBeam(-1);
  buildGuardrailBeam(1);

  const dummy = new THREE.Object3D();
  const postStep = 4;
  const postSampleCount = Math.floor(sampleCount / postStep);
  const totalPosts = postSampleCount * 2;
  const railPostGeo = trackGeo(new THREE.BoxGeometry(0.14, 0.95, 0.14));
  const railPostMat = trackMat(new THREE.MeshStandardMaterial({ color: 0x4b5563, metalness: 0.72, roughness: 0.42 }));
  const railPostsInst = new THREE.InstancedMesh(railPostGeo, railPostMat, totalPosts);
  railPostsInst.castShadow = castShadow;

  const reflectorGeo = trackGeo(new THREE.BoxGeometry(0.08, 0.14, 0.22));
  const reflectorMat = trackMat(
    new THREE.MeshStandardMaterial({
      color: 0xfbbf24,
      emissive: 0xf59e0b,
      emissiveIntensity: 0.9,
      roughness: 0.25,
    }),
  );
  const reflectorCount = Math.floor(sampleCount / 12) * 2;
  const reflectorInst = new THREE.InstancedMesh(reflectorGeo, reflectorMat, reflectorCount);

  let pIdx = 0;
  let refIdx = 0;
  for (let i = 0; i < sampleCount; i += postStep) {
    const s = samples[i];
    const yaw = Math.atan2(s.tangent.x, s.tangent.z);
    for (const sideSign of [-1, 1]) {
      if (pIdx < totalPosts) {
        dummy.position
          .copy(s.point)
          .addScaledVector(s.right, sideSign * (guardrailOffset + 0.08));
        dummy.position.y += 0.42;
        dummy.rotation.set(0, yaw, 0);
        dummy.scale.set(1, 1, 1);
        dummy.updateMatrix();
        railPostsInst.setMatrixAt(pIdx++, dummy.matrix);
      }
      if (i % 12 === 0 && refIdx < reflectorCount) {
        dummy.position
          .copy(s.point)
          .addScaledVector(s.right, sideSign * (guardrailOffset - 0.05));
        dummy.position.y += 0.72;
        dummy.rotation.set(0, yaw, 0);
        dummy.scale.set(1, 1, 1);
        dummy.updateMatrix();
        reflectorInst.setMatrixAt(refIdx++, dummy.matrix);
      }
    }
  }
  railPostsInst.count = pIdx;
  railPostsInst.instanceMatrix.needsUpdate = true;
  railPostsInst.computeBoundingSphere();

  reflectorInst.count = refIdx;
  reflectorInst.instanceMatrix.needsUpdate = true;
  reflectorInst.computeBoundingSphere();
  group.add(railPostsInst, reflectorInst);

  // Concrete Jersey Barriers placed behind guardrails on outer fast corners
  const jerseyGeo = trackGeo(createJerseyBarrierGeometry());
  const jerseyMat = trackMat(
    new THREE.MeshStandardMaterial({
      map: textures.sidewalkMap,
      color: 0xcbd5e1,
      roughness: 0.88,
      metalness: 0.04,
    }),
  );
  const maxJerseys = 70;
  const jerseyInst = new THREE.InstancedMesh(jerseyGeo, jerseyMat, maxJerseys);
  jerseyInst.castShadow = castShadow;
  jerseyInst.receiveShadow = true;

  let jIdx = 0;
  for (let i = 0; i < sampleCount && jIdx < maxJerseys; i += 3) {
    const s = samples[i];
    if (Math.abs(s.curvature) > 0.0078) {
      const outsideSign = s.curvature > 0 ? -1 : 1;
      const yaw = Math.atan2(s.tangent.x, s.tangent.z);
      dummy.position.copy(s.point).addScaledVector(s.right, outsideSign * (sidewalkInner + 0.42));
      dummy.position.y += 0.19;
      dummy.rotation.set(0, yaw, 0);
      dummy.scale.set(1, 1, 1);
      dummy.updateMatrix();
      jerseyInst.setMatrixAt(jIdx++, dummy.matrix);
    }
  }
  jerseyInst.count = jIdx;
  jerseyInst.instanceMatrix.needsUpdate = true;
  jerseyInst.computeBoundingSphere();
  group.add(jerseyInst);

  // 5. Realistic Streetlights along sidewalk + Wooden Electric Utility Poles & Power Wires
  const lampInterval = 18;
  const lampCount = Math.floor(sampleCount / lampInterval);
  const poleColGeo = trackGeo(new THREE.CylinderGeometry(0.08, 0.14, 7.6, 8));
  poleColGeo.translate(0, 3.8, 0);
  const basePlateGeo = trackGeo(new THREE.CylinderGeometry(0.24, 0.28, 0.35, 8));
  basePlateGeo.translate(0, 0.18, 0);
  const armGeo = trackGeo(new THREE.BoxGeometry(2.4, 0.11, 0.12));
  armGeo.translate(-1.1, 7.52, 0);
  const lampPoleGeo = mergeGeometries([poleColGeo, basePlateGeo, armGeo], false);
  poleColGeo.dispose();
  basePlateGeo.dispose();
  armGeo.dispose();
  trackGeo(lampPoleGeo);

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

  // Instanced ground light pools + warm bulb halos under every streetlight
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

  const streetLightPositions: THREE.Vector3[] = [];
  let lIdx = 0;
  for (let i = 6; i < sampleCount && lIdx < lampCount; i += lampInterval) {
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

    // Bulb downward halo
    dummy.position.copy(headPos);
    dummy.position.y -= 0.18;
    dummy.updateMatrix();
    lampHaloInst.setMatrixAt(lIdx, dummy.matrix);

    // Roadway warm golden light pool directly beneath lamp arm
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

  // Utility poles & wires are placed after roadside structures so poles never block driveways or storefronts.

  // 6. Sculpted Natural Valley & Mountain Terrain
  const terrainSize = 1800;
  const terrainSegs = 136;
  const terrainGeo = trackGeo(new THREE.PlaneGeometry(terrainSize, terrainSize, terrainSegs, terrainSegs));
  terrainGeo.rotateX(-Math.PI / 2);

  const tPos = terrainGeo.attributes.position;
  const tColors = new Float32Array(tPos.count * 3);

  const colGravel = new THREE.Color(0x635d4f);
  const colGrassLow = new THREE.Color(0x476533);
  const colGrassWarm = new THREE.Color(0x65743e);
  const colScrub = new THREE.Color(0x75724c);
  const colRock = new THREE.Color(0x7c766e);
  const colPeak = new THREE.Color(0xa6a8ae);
  const cTmp = new THREE.Color();

  for (let v = 0; v < tPos.count; v++) {
    const vx = tPos.getX(v);
    const vz = tPos.getZ(v);
    const info = sampleTerrainInfo(vx, vz);
    tPos.setY(v, info.y);

    const patch = 0.5 + 0.5 * Math.sin(vx * 0.032 + vz * 0.025);
    cTmp.lerpColors(colGrassLow, colGrassWarm, patch);

    if (info.minDist < sidewalkOuter + 6) {
      const shoulderT = THREE.MathUtils.smoothstep(info.minDist, sidewalkOuter, sidewalkOuter + 6);
      cTmp.lerpColors(colGravel, cTmp, shoulderT);
    }

    if (info.y > 12) cTmp.lerp(colScrub, THREE.MathUtils.smoothstep(info.y, 12, 26));
    if (info.y > 24) cTmp.lerp(colRock, THREE.MathUtils.smoothstep(info.y, 24, 46));
    if (info.y > 48) cTmp.lerp(colPeak, THREE.MathUtils.smoothstep(info.y, 48, 72) * 0.75);

    tColors[v * 3] = cTmp.r;
    tColors[v * 3 + 1] = cTmp.g;
    tColors[v * 3 + 2] = cTmp.b;
  }
  terrainGeo.setAttribute('color', new THREE.BufferAttribute(tColors, 3));
  terrainGeo.computeVertexNormals();

  const terrainMat = trackMat(
    new THREE.MeshStandardMaterial({
      map: textures.terrainMap,
      normalMap: textures.terrainNormalMap,
      normalScale: new THREE.Vector2(0.75, 0.75),
      vertexColors: true,
      roughness: 0.94,
      metalness: 0.02,
    }),
  );
  const terrainMesh = new THREE.Mesh(terrainGeo, terrainMat);
  terrainMesh.receiveShadow = true;
  group.add(terrainMesh);

  // 7. Two-Layer Panoramic Alpine Mountain Ridges (seamlessly anchored below valley terrain)
  const buildMountainRing = (
    rInner: number,
    rOuter: number,
    baseHeight: number,
    amp1: number,
    amp2: number,
    phase: number,
    lowCol: [number, number, number],
    highCol: [number, number, number],
  ) => {
    const ridgeSegs = 112;
    const ridgePos: number[] = [];
    const ridgeCol: number[] = [];
    const ridgeIdx: number[] = [];

    for (let i = 0; i <= ridgeSegs; i++) {
      const a = (i / ridgeSegs) * Math.PI * 2;
      const peakHeight =
        baseHeight +
        Math.sin(a * 5 + phase) * amp1 +
        Math.cos(a * 11 - phase * 1.4) * amp2 +
        Math.sin(a * 19 + phase * 0.7) * (amp2 * 0.55);

      const ix = Math.cos(a) * rInner;
      const iz = Math.sin(a) * rInner;
      const ox = Math.cos(a) * rOuter;
      const oz = Math.sin(a) * rOuter;
      const anchorY = groundHeightAt(ix, iz) - 8;

      ridgePos.push(ix, anchorY, iz, ox, peakHeight, oz);
      ridgeCol.push(lowCol[0], lowCol[1], lowCol[2], highCol[0], highCol[1], highCol[2]);

      if (i < ridgeSegs) {
        const b = i * 2;
        ridgeIdx.push(b, b + 2, b + 1, b + 1, b + 2, b + 3);
      }
    }
    const rGeo = trackGeo(new THREE.BufferGeometry());
    rGeo.setAttribute('position', new THREE.Float32BufferAttribute(ridgePos, 3));
    rGeo.setAttribute('color', new THREE.Float32BufferAttribute(ridgeCol, 3));
    rGeo.setIndex(ridgeIdx);
    rGeo.computeVertexNormals();

    const rMat = trackMat(
      new THREE.MeshStandardMaterial({
        vertexColors: true,
        roughness: 0.96,
        metalness: 0.0,
        side: THREE.DoubleSide,
      }),
    );
    group.add(new THREE.Mesh(rGeo, rMat));
  };

  // Near rocky foothills transitioning from terrain edge
  buildMountainRing(655, 860, 74, 30, 19, 0.4, [0.36, 0.39, 0.34], [0.54, 0.56, 0.6]);
  // Far snow-dusted alpine silhouette peaks for atmospheric perspective depth
  buildMountainRing(815, 1110, 148, 52, 30, 1.85, [0.42, 0.45, 0.5], [0.78, 0.82, 0.88]);

  // 8. Start / Finish Line Strip & Overhead Gantry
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
  const podMat = trackMat(new THREE.MeshStandardMaterial({ color: 0xf59e0b, emissive: 0xf59e0b, emissiveIntensity: 1.5 }));
  for (let k = -2; k <= 2; k++) {
    const pod = new THREE.Mesh(podGeo, podMat);
    pod.position.set(k * 1.4, 6.25, 0.5);
    gantryGroup.add(pod);
  }
  group.add(gantryGroup);

  // 9. Boost Pads (unchanged coordinates & dimensions)
  const boostPads: BoostPadZone[] = [];
  const boostPadSpecs = [
    { frac: 0.1, lat: -3.8 },
    { frac: 0.33, lat: 3.6 },
    { frac: 0.58, lat: -3.2 },
    { frac: 0.81, lat: 3.4 },
  ];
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

  // 9b. Realistic Thermoplastic Road Surface Branding (Instagram, LinkedIn, HII IK) — single-lane placement
  const valleyRoadSpecs: RoadBrandingSpec[] = [
    { frac: 0.06, type: 'instagram', lane: 'right' },
    { frac: 0.22, type: 'linkedin', lane: 'left' },
    { frac: 0.44, type: 'hii_ik', lane: 'right' },
    { frac: 0.66, type: 'instagram', lane: 'left' },
    { frac: 0.77, type: 'linkedin', lane: 'left' },
    { frac: 0.91, type: 'hii_ik', lane: 'right' },
  ];

  const { roadBrandMat, roadInstagramMat, roadLinkedinMat, roadHiiIkMat } = buildSharedRoadBranding(
    group,
    samples,
    totalLength,
    valleyRoadSpecs,
    textures,
    trackGeo,
    trackMat,
  );

  // 10. Road Signs: Speed Limit Boards, Curve Warning Signs, Directional Boards & Corner Chevrons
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
    const smp = samples[i];
    if (Math.abs(smp.curvature) > 0.0082) {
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

  // Speed Limit 80 km/h Circular Signs (placed cleanly on right-hand sidewalk edge)
  const speedDiscGeo = trackGeo(new THREE.CylinderGeometry(0.68, 0.68, 0.08, 24));
  speedDiscGeo.rotateX(Math.PI / 2);
  const speedSignMat = trackMat(
    new THREE.MeshStandardMaterial({
      map: textures.speedSignMap,
      roughness: 0.35,
      metalness: 0.1,
    }),
  );
  const signBackMat = trackMat(new THREE.MeshStandardMaterial({ color: 0x64748b, roughness: 0.5, metalness: 0.6 }));

  for (const frac of [0.06, 0.28, 0.52, 0.76, 0.94]) {
    const smp = samples[Math.floor(frac * sampleCount) % sampleCount];
    const sg = new THREE.Group();
    sg.position.copy(smp.point).addScaledVector(smp.right, sidewalkOuter - 0.38);
    sg.position.y += 0.19;
    // Face oncoming drivers (-tangent)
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

  // Amber Diamond Warning Signs before sharp turns
  const warnPlateGeo = trackGeo(new THREE.BoxGeometry(1.15, 1.15, 0.08));
  const warnMat = trackMat(new THREE.MeshStandardMaterial({ map: textures.warningSignMap, roughness: 0.36 }));
  for (const frac of [0.16, 0.4, 0.63, 0.86]) {
    const smp = samples[Math.floor(frac * sampleCount) % sampleCount];
    const wg = new THREE.Group();
    wg.position.copy(smp.point).addScaledVector(smp.right, sidewalkOuter - 0.38);
    wg.position.y += 0.19;
    wg.rotation.y = Math.atan2(-smp.tangent.x, -smp.tangent.z);

    const post = new THREE.Mesh(signPostGeo, railPostMat);
    post.position.y = 1.4;
    post.castShadow = castShadow;
    wg.add(post);

    const diamond = new THREE.Mesh(warnPlateGeo, [signBackMat, signBackMat, signBackMat, signBackMat, warnMat, signBackMat]);
    diamond.position.y = 2.8;
    diamond.rotation.z = Math.PI / 4;
    diamond.castShadow = castShadow;
    wg.add(diamond);
    group.add(wg);
  }

  // Twin-Post Green Highway Directional Signboards
  const dirBoardGeo = trackGeo(new THREE.BoxGeometry(4.4, 2.2, 0.14));
  const dirBoardMat = trackMat(new THREE.MeshStandardMaterial({ map: textures.directionSignMap, roughness: 0.38 }));
  const tallPostGeo = trackGeo(new THREE.CylinderGeometry(0.09, 0.1, 4.4, 8));

  for (const frac of [0.09, 0.48, 0.84]) {
    const smp = samples[Math.floor(frac * sampleCount) % sampleCount];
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

  // 10b. Overhead Highway Signboard Gantries ("MADE BY KAIF")
  const hwGalvMat = trackMat(
    new THREE.MeshStandardMaterial({
      color: 0x94a3b8,
      roughness: 0.34,
      metalness: 0.82,
    }),
  );
  const hwDarkSteelMat = trackMat(
    new THREE.MeshStandardMaterial({
      color: 0x334155,
      roughness: 0.44,
      metalness: 0.72,
    }),
  );
  const hwConcreteMat = trackMat(
    new THREE.MeshStandardMaterial({
      map: textures.stoneNoiseMap,
      color: 0x9ca3af,
      roughness: 0.9,
      metalness: 0.05,
    }),
  );
  const hwMainFaceMat = trackMat(
    new THREE.MeshStandardMaterial({
      map: textures.highwayMainSignMap,
      emissive: 0xdff7ec,
      emissiveMap: textures.highwayMainSignMap,
      emissiveIntensity: 0.1,
      roughness: 0.32,
      metalness: 0.08,
    }),
  );
  const hwSubFaceMat = trackMat(
    new THREE.MeshStandardMaterial({
      map: textures.highwaySubSignMap,
      emissive: 0xdff7ec,
      emissiveMap: textures.highwaySubSignMap,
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

  // Helper to build a cylinder strut between two arbitrary 3D points for truss merging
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

  // A) Flagship Large Main Overhead Highway Portal (main straightaway ahead of start line)
  {
    const mainSmp = samples[Math.floor(0.068 * sampleCount) % sampleCount];
    const portal = new THREE.Group();
    portal.position.copy(mainSmp.point);
    portal.rotation.y = Math.atan2(-mainSmp.tangent.x, -mainSmp.tangent.z);

    const trussParts: THREE.BufferGeometry[] = [];
    const footingParts: THREE.BufferGeometry[] = [];
    const darkParts: THREE.BufferGeometry[] = [];
    const lampParts: THREE.BufferGeometry[] = [];

    const colX = 12.6;
    for (const sx of [-colX, colX]) {
      // Concrete pedestal footing anchored cleanly into sidewalk/ground
      const ped = new THREE.CylinderGeometry(0.62, 0.72, 1.15, 10);
      ped.translate(sx, 0.32, -0.38);
      footingParts.push(ped);

      // Steel base flange + anchor bolts
      const flange = new THREE.CylinderGeometry(0.48, 0.48, 0.12, 12);
      flange.translate(sx, 0.94, -0.38);
      trussParts.push(flange);

      for (let b = 0; b < 6; b++) {
        const ang = (b / 6) * Math.PI * 2;
        const bolt = new THREE.CylinderGeometry(0.036, 0.036, 0.14, 6);
        bolt.translate(sx + Math.cos(ang) * 0.38, 1.0, -0.38 + Math.sin(ang) * 0.38);
        darkParts.push(bolt);
      }

      // Heavy twin vertical steel columns
      const col = new THREE.CylinderGeometry(0.28, 0.32, 9.2, 12);
      col.translate(sx, 5.5, -0.38);
      trussParts.push(col);

      // Column cap plate
      const cap = new THREE.CylinderGeometry(0.35, 0.35, 0.14, 12);
      cap.translate(sx, 10.12, -0.38);
      trussParts.push(cap);
    }

    // 3D Box-Truss Horizontal Bridge spanning 25.8m across highway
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
      // Vertical struts on front & back truss planes + top/bottom cross ties
      trussParts.push(makeStrutGeo(new THREE.Vector3(bx, yBot, zF), new THREE.Vector3(bx, yTop, zF), 0.055));
      trussParts.push(makeStrutGeo(new THREE.Vector3(bx, yBot, zB), new THREE.Vector3(bx, yTop, zB), 0.055));
      trussParts.push(makeStrutGeo(new THREE.Vector3(bx, yTop, zF), new THREE.Vector3(bx, yTop, zB), 0.045));
      trussParts.push(makeStrutGeo(new THREE.Vector3(bx, yBot, zF), new THREE.Vector3(bx, yBot, zB), 0.045));
      if (i < bays) {
        const nx = bx + stepX;
        const up = i % 2 === 0;
        trussParts.push(
          makeStrutGeo(
            new THREE.Vector3(bx, up ? yBot : yTop, zF),
            new THREE.Vector3(nx, up ? yTop : yBot, zF),
            0.048,
          ),
        );
        trussParts.push(
          makeStrutGeo(
            new THREE.Vector3(bx, up ? yBot : yTop, zB),
            new THREE.Vector3(nx, up ? yTop : yBot, zB),
            0.048,
          ),
        );
      }
    }

    // Perimeter Steel Frame, Backing I-Ribs, Corner Gusset Bolts & 4 Under-Mounted Sign Floodlights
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

      // Sign floodlight arm + hood + LED luminaire bar along bottom edge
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

    // Corner frame bolts
    for (const cx of [-bw * 0.5 + 0.2, bw * 0.5 - 0.2]) {
      for (const cy of [by - bh * 0.5 + 0.2, by + bh * 0.5 - 0.2]) {
        const bolt = new THREE.CylinderGeometry(0.04, 0.04, 0.06, 6);
        bolt.rotateX(Math.PI / 2);
        bolt.translate(cx, cy, bz + 0.12);
        darkParts.push(bolt);
      }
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

  // B) Smaller Branded Overhead Cantilever Highway Signboards at Selected Road Locations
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

    for (let b = 0; b < 6; b++) {
      const ang = (b / 6) * Math.PI * 2;
      const bolt = new THREE.CylinderGeometry(0.032, 0.032, 0.12, 6);
      bolt.translate(mastX + Math.cos(ang) * 0.33, 0.94, -0.3 + Math.sin(ang) * 0.33);
      cantDarkParts.push(bolt);
    }

    const mast = new THREE.CylinderGeometry(0.24, 0.28, 7.5, 10);
    mast.translate(mastX, 4.65, -0.3);
    cantTrussParts.push(mast);

    const cap = new THREE.CylinderGeometry(0.3, 0.3, 0.12, 10);
    cap.translate(mastX, 8.42, -0.3);
    cantTrussParts.push(cap);

    // Cantilever horizontal truss arm reaching from right sidewalk (+12.6m) inward over lanes (+1.1m)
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
          makeStrutGeo(
            new THREE.Vector3(bx, up ? yCBot : yCTop, -0.3),
            new THREE.Vector3(nx, up ? yCTop : yCBot, -0.3),
            0.042,
          ),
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

    for (const frac of [0.3, 0.546, 0.864]) {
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

  // 11. Roadside Benches, Litter Bins & Milepost Bollards along Concrete Sidewalks
  const benchGeo = trackGeo(createBenchGeometry());
  const benchMat = trackMat(
    new THREE.MeshStandardMaterial({
      map: textures.woodFenceMap,
      color: 0x9c7248,
      roughness: 0.82,
      metalness: 0.08,
    }),
  );
  const binGeo = trackGeo(new THREE.CylinderGeometry(0.24, 0.2, 0.78, 10));
  binGeo.translate(0, 0.39, 0);
  const binMat = trackMat(new THREE.MeshStandardMaterial({ color: 0x1f2937, roughness: 0.55, metalness: 0.5 }));

  const benchMax = 28;
  const benchInst = new THREE.InstancedMesh(benchGeo, benchMat, benchMax);
  const binInst = new THREE.InstancedMesh(binGeo, binMat, benchMax);
  benchInst.castShadow = castShadow;
  benchInst.receiveShadow = true;
  binInst.castShadow = castShadow;

  let bIdx = 0;
  for (let i = 15; i < sampleCount && bIdx < benchMax; i += 26) {
    const s = samples[i];
    const sideSign = i % 52 === 15 ? 1 : -1;
    const yaw = Math.atan2(s.tangent.x, s.tangent.z);
    // Face inward toward the road
    const faceRoadYaw = yaw + (sideSign > 0 ? -Math.PI / 2 : Math.PI / 2);

    dummy.position.copy(s.point).addScaledVector(s.right, sideSign * (sidewalkOuter - 0.72));
    dummy.position.y += 0.19;
    dummy.rotation.set(0, faceRoadYaw, 0);
    dummy.scale.set(1, 1, 1);
    dummy.updateMatrix();
    benchInst.setMatrixAt(bIdx, dummy.matrix);

    // Paired roadside litter bin next to bench
    dummy.position
      .copy(s.point)
      .addScaledVector(s.right, sideSign * (sidewalkOuter - 0.65))
      .addScaledVector(s.tangent, 1.35);
    dummy.position.y += 0.19;
    dummy.rotation.set(0, 0, 0);
    dummy.updateMatrix();
    binInst.setMatrixAt(bIdx, dummy.matrix);
    bIdx++;
  }
  benchInst.count = bIdx;
  benchInst.instanceMatrix.needsUpdate = true;
  benchInst.computeBoundingSphere();
  binInst.count = bIdx;
  binInst.instanceMatrix.needsUpdate = true;
  binInst.computeBoundingSphere();
  group.add(benchInst, binInst);

  // Roadside White & Red Kilometer Milepost Bollards
  const bollardGeo = trackGeo(new THREE.CylinderGeometry(0.09, 0.11, 0.85, 8));
  bollardGeo.translate(0, 0.425, 0);
  const bollardCapGeo = trackGeo(new THREE.CylinderGeometry(0.095, 0.095, 0.18, 8));
  bollardCapGeo.translate(0, 0.76, 0);
  const bollardMat = trackMat(new THREE.MeshStandardMaterial({ color: 0xf1f5f9, roughness: 0.5 }));
  const bollardRedMat = trackMat(
    new THREE.MeshStandardMaterial({ color: 0xdc2626, emissive: 0x991b1b, emissiveIntensity: 0.35, roughness: 0.4 }),
  );
  const bollardCount = Math.floor(sampleCount / 16);
  const bollardInst = new THREE.InstancedMesh(bollardGeo, bollardMat, bollardCount);
  const bollardCapInst = new THREE.InstancedMesh(bollardCapGeo, bollardRedMat, bollardCount);
  let bolIdx = 0;
  for (let i = 4; i < sampleCount && bolIdx < bollardCount; i += 16) {
    const s = samples[i];
    dummy.position.copy(s.point).addScaledVector(s.right, sidewalkInner + 0.18);
    dummy.position.y += 0.19;
    dummy.rotation.set(0, 0, 0);
    dummy.scale.set(1, 1, 1);
    dummy.updateMatrix();
    bollardInst.setMatrixAt(bolIdx, dummy.matrix);
    bollardCapInst.setMatrixAt(bolIdx, dummy.matrix);
    bolIdx++;
  }
  bollardInst.count = bolIdx;
  bollardInst.instanceMatrix.needsUpdate = true;
  bollardInst.computeBoundingSphere();
  bollardCapInst.count = bolIdx;
  bollardCapInst.instanceMatrix.needsUpdate = true;
  bollardCapInst.computeBoundingSphere();
  group.add(bollardInst, bollardCapInst);

  // 12. Trackside Grandstand near Start/Finish (grounded concrete foundation skirt + tiered seating + canopy pillars)
  const concretePlinthMat = trackMat(
    new THREE.MeshStandardMaterial({ map: textures.stoneNoiseMap, color: 0x64748b, roughness: 0.9 }),
  );
  const standGroup = new THREE.Group();
  const standPlinthGeo = trackGeo(new THREE.BoxGeometry(47.2, 2.4, 12.2));
  const standBaseGeo = trackGeo(new THREE.BoxGeometry(46, 5.2, 11));
  const standTierGeo = trackGeo(new THREE.BoxGeometry(44.8, 0.7, 2.2));
  const standMat = trackMat(
    new THREE.MeshStandardMaterial({
      map: textures.stoneNoiseMap,
      color: 0x334155,
      roughness: 0.76,
      metalness: 0.22,
    }),
  );
  const standTierMat = trackMat(new THREE.MeshStandardMaterial({ color: 0x475569, roughness: 0.72 }));
  const standRoofGeo = trackGeo(new THREE.BoxGeometry(48, 0.6, 12.5));
  const standRoofMat = trackMat(new THREE.MeshStandardMaterial({ color: 0xd97706, roughness: 0.4, metalness: 0.5 }));
  const standPillarGeo = trackGeo(new THREE.BoxGeometry(0.42, 7.2, 0.42));

  const standPlinth = new THREE.Mesh(standPlinthGeo, concretePlinthMat);
  standPlinth.position.y = -1.1;
  standPlinth.receiveShadow = true;
  standGroup.add(standPlinth);

  const standBase = new THREE.Mesh(standBaseGeo, standMat);
  standBase.position.y = 2.6;
  standBase.castShadow = castShadow;
  standBase.receiveShadow = true;
  standGroup.add(standBase);

  for (let tier = 0; tier < 3; tier++) {
    const tMesh = new THREE.Mesh(standTierGeo, standTierMat);
    tMesh.position.set(0, 1.3 + tier * 1.25, 4.4 - tier * 1.8);
    tMesh.receiveShadow = true;
    standGroup.add(tMesh);
  }

  for (const px of [-21, -7, 7, 21]) {
    const pil = new THREE.Mesh(standPillarGeo, steelMat);
    pil.position.set(px, 3.6, 5.4);
    pil.castShadow = castShadow;
    standGroup.add(pil);
  }

  const standRoof = new THREE.Mesh(standRoofGeo, standRoofMat);
  standRoof.position.set(0, 7.35, 0.6);
  standRoof.rotation.x = 0.12;
  standRoof.castShadow = castShadow;
  standGroup.add(standRoof);

  const standPos = samples[12].point.clone().addScaledVector(samples[12].right, -(sidewalkOuter + 12.2));
  const standGround = sampleTerrainInfo(standPos.x, standPos.z);
  standGroup.position.set(standPos.x, standGround.y - 0.15, standPos.z);
  standGroup.lookAt(samples[12].point.x, standGround.y - 0.15, samples[12].point.z);
  group.add(standGroup);
  placedStructures.push({ x: standPos.x, z: standPos.z, r: 29 });

  // 13. Small Shops, Country Houses & Roadside Service Stations (textured walls, night window glow & driveway aprons)
  const roofMat = trackMat(new THREE.MeshStandardMaterial({ map: textures.roofTileMap, roughness: 0.78 }));
  const shopWallMat = trackMat(
    new THREE.MeshStandardMaterial({ map: textures.stoneNoiseMap, color: 0xe7dec8, roughness: 0.85 }),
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
  const awningMat = trackMat(new THREE.MeshStandardMaterial({ color: 0x991b1b, roughness: 0.65 }));

  const houseWallMat = trackMat(
    new THREE.MeshStandardMaterial({ map: textures.stoneNoiseMap, color: 0xded6c6, roughness: 0.86 }),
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
  const canopyTrimMat = trackMat(new THREE.MeshStandardMaterial({ color: 0xf59e0b, roughness: 0.35 }));
  const drivewayMat = trackMat(new THREE.MeshStandardMaterial({ color: 0x3b4048, roughness: 0.88 }));

  // Shared building geometries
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

  const buildingSpots: Array<{ frac: number; side: 1 | -1; kind: 'shop' | 'house' | 'garage'; dist: number }> = [
    { frac: 0.05, side: 1, kind: 'garage', dist: 24.5 },
    { frac: 0.13, side: -1, kind: 'shop', dist: 21.2 },
    { frac: 0.2, side: 1, kind: 'house', dist: 22.0 },
    { frac: 0.27, side: -1, kind: 'house', dist: 22.2 },
    { frac: 0.34, side: 1, kind: 'shop', dist: 21.2 },
    { frac: 0.43, side: -1, kind: 'house', dist: 22.0 },
    { frac: 0.5, side: 1, kind: 'house', dist: 22.2 },
    { frac: 0.62, side: -1, kind: 'shop', dist: 21.2 },
    { frac: 0.71, side: 1, kind: 'house', dist: 22.0 },
    { frac: 0.78, side: -1, kind: 'garage', dist: 24.5 },
    { frac: 0.87, side: 1, kind: 'house', dist: 22.0 },
    { frac: 0.93, side: -1, kind: 'shop', dist: 21.2 },
    { frac: 0.97, side: 1, kind: 'house', dist: 22.2 },
  ];

  for (const spot of buildingSpots) {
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

  // 13b. Wooden Electric Utility Poles & Overhead Power Lines (clearance-checked so they never block storefronts/driveways)
  const utilInterval = 24;
  const maxUtilPoles = Math.floor(sampleCount / utilInterval);
  const utilPoleGeo = trackGeo(createUtilityPoleGeometry());
  const utilPoleMat = trackMat(
    new THREE.MeshStandardMaterial({
      map: textures.woodFenceMap,
      color: 0x6b533b,
      roughness: 0.9,
      metalness: 0.05,
    }),
  );
  const utilPoleInst = new THREE.InstancedMesh(utilPoleGeo, utilPoleMat, maxUtilPoles);
  utilPoleInst.castShadow = castShadow;

  const poleTips: Array<{ left: THREE.Vector3; right: THREE.Vector3 }> = [];
  let uIdx = 0;
  for (let i = 10; i < sampleCount && uIdx < maxUtilPoles; i += utilInterval) {
    const s = samples[i];
    const px = s.point.x + s.right.x * (sidewalkOuter + 1.45);
    const pz = s.point.z + s.right.z * (sidewalkOuter + 1.45);
    if (!isClearOfTrack(px, pz, sidewalkOuter + 0.9)) continue;
    if (!isClearOfStructures(px, pz, 9.5)) continue;

    const terr = sampleTerrainInfo(px, pz);
    const yaw = Math.atan2(s.tangent.x, s.tangent.z);
    dummy.position.set(px, terr.y - 0.15, pz);
    dummy.rotation.set(0, yaw, 0);
    dummy.scale.set(1, 1, 1);
    dummy.updateMatrix();
    utilPoleInst.setMatrixAt(uIdx++, dummy.matrix);

    const topY = terr.y - 0.15 + 9.15;
    poleTips.push({
      left: new THREE.Vector3(px - s.right.x * 0.95, topY, pz - s.right.z * 0.95),
      right: new THREE.Vector3(px + s.right.x * 0.95, topY, pz + s.right.z * 0.95),
    });
  }
  utilPoleInst.count = uIdx;
  utilPoleInst.instanceMatrix.needsUpdate = true;
  utilPoleInst.computeBoundingSphere();
  group.add(utilPoleInst);

  if (poleTips.length > 2) {
    const wireVerts: number[] = [];
    const wireSegs = 6;
    for (let p = 0; p < poleTips.length; p++) {
      const curr = poleTips[p];
      const next = poleTips[(p + 1) % poleTips.length];
      if (curr.left.distanceToSquared(next.left) > 95 * 95) continue;

      for (const sideKey of ['left', 'right'] as const) {
        const a = curr[sideKey];
        const b = next[sideKey];
        for (let seg = 0; seg < wireSegs; seg++) {
          const t0 = seg / wireSegs;
          const t1 = (seg + 1) / wireSegs;
          const sag0 = Math.sin(t0 * Math.PI) * 1.15;
          const sag1 = Math.sin(t1 * Math.PI) * 1.15;
          wireVerts.push(
            THREE.MathUtils.lerp(a.x, b.x, t0),
            THREE.MathUtils.lerp(a.y, b.y, t0) - sag0,
            THREE.MathUtils.lerp(a.z, b.z, t0),
            THREE.MathUtils.lerp(a.x, b.x, t1),
            THREE.MathUtils.lerp(a.y, b.y, t1) - sag1,
            THREE.MathUtils.lerp(a.z, b.z, t1),
          );
        }
      }
    }
    if (wireVerts.length > 0) {
      const wireGeo = trackGeo(new THREE.BufferGeometry());
      wireGeo.setAttribute('position', new THREE.Float32BufferAttribute(wireVerts, 3));
      const wireMat = trackMat(new THREE.LineBasicMaterial({ color: 0x1f2937 }));
      const wireLines = new THREE.LineSegments(wireGeo, wireMat);
      group.add(wireLines);
    }
  }

  // 14. Wooden Post-and-Rail Roadside Fences (clearance-checked against storefronts & driveways)
  const fenceGeo = trackGeo(createFenceSegmentGeometry());
  const fenceMat = trackMat(
    new THREE.MeshStandardMaterial({
      map: textures.woodFenceMap,
      color: 0x8b6b4a,
      roughness: 0.88,
    }),
  );
  const maxFenceSegs = 90;
  const fenceInst = new THREE.InstancedMesh(fenceGeo, fenceMat, maxFenceSegs);
  fenceInst.castShadow = castShadow;
  fenceInst.receiveShadow = true;

  let fIdx = 0;
  const fenceRanges = [
    [0.18, 0.29],
    [0.44, 0.56],
    [0.68, 0.77],
    [0.85, 0.92],
  ];
  for (const [fStart, fEnd] of fenceRanges) {
    const iStart = Math.floor(fStart * sampleCount);
    const iEnd = Math.floor(fEnd * sampleCount);
    for (let i = iStart; i < iEnd && fIdx < maxFenceSegs; i += 2) {
      const s = samples[i];
      const fx = s.point.x + s.right.x * (sidewalkOuter + 0.75);
      const fz = s.point.z + s.right.z * (sidewalkOuter + 0.75);
      if (!isClearOfTrack(fx, fz, sidewalkOuter + 0.45)) continue;
      if (!isClearOfStructures(fx, fz, 10.0)) continue;

      const terr = sampleTerrainInfo(fx, fz);
      const yaw = Math.atan2(s.tangent.x, s.tangent.z);
      dummy.position.set(fx, terr.y - 0.05, fz);
      dummy.rotation.set(0, yaw, 0);
      dummy.scale.set(1, 1, 1);
      dummy.updateMatrix();
      fenceInst.setMatrixAt(fIdx++, dummy.matrix);
    }
  }
  fenceInst.count = fIdx;
  fenceInst.instanceMatrix.needsUpdate = true;
  fenceInst.computeBoundingSphere();
  group.add(fenceInst);

  // 15. Natural Vegetation & Rocks (InstancedMesh, checking track + buildings so nothing overlaps)
  let seed = 1337;
  const nextRand = () => {
    seed = (seed * 16807) % 2147483647;
    return (seed - 1) / 2147483646;
  };
  const colorTmp = new THREE.Color();

  // 15a. Multi-Tier Pine Trees (with fibrous bark texture & natural roadside groves)
  const pineCount = 290;
  const pineTrunkGeo = trackGeo(new THREE.CylinderGeometry(0.24, 0.42, 3.2, 7));
  pineTrunkGeo.translate(0, 1.6, 0);
  const pineCanopyGeo = trackGeo(createPineCanopyGeometry());
  const trunkMat = trackMat(
    new THREE.MeshStandardMaterial({ map: textures.barkMap, color: 0x6b5038, roughness: 0.93 }),
  );
  const foliageMat = trackMat(new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 0.86 }));

  const pineTrunkInst = new THREE.InstancedMesh(pineTrunkGeo, trunkMat, pineCount);
  const pineCanopyInst = new THREE.InstancedMesh(pineCanopyGeo, foliageMat, pineCount);
  pineTrunkInst.castShadow = castShadow;
  pineCanopyInst.castShadow = castShadow;
  pineCanopyInst.receiveShadow = true;

  let placedPines = 0;
  let attempts = 0;
  while (placedPines < pineCount && attempts < 2600) {
    attempts++;
    let x = 0;
    let z = 0;
    if (placedPines < 110) {
      // Natural roadside woodland groves framing curves & mountain passes
      const s = samples[Math.floor(nextRand() * sampleCount) % sampleCount];
      const sideSign = nextRand() < 0.5 ? -1 : 1;
      const distOut = sidewalkOuter + 7.5 + nextRand() * 38;
      x = s.point.x + s.right.x * sideSign * distOut;
      z = s.point.z + s.right.z * sideSign * distOut;
    } else {
      const angle = nextRand() * Math.PI * 2;
      const radius = 25 + nextRand() * 440;
      x = Math.cos(angle) * radius;
      z = Math.sin(angle) * radius;
    }
    if (!isClearOfTrack(x, z, sidewalkOuter + 5.6)) continue;
    if (!isClearOfStructures(x, z, 6.2)) continue;

    const terr = sampleTerrainInfo(x, z);
    if (terr.y > 42) continue;

    const scale = 0.85 + nextRand() * 0.6;
    dummy.position.set(x, terr.y - 0.15, z);
    dummy.rotation.set(0, nextRand() * Math.PI * 2, 0);
    dummy.scale.set(scale, scale * (0.9 + nextRand() * 0.3), scale);
    dummy.updateMatrix();

    pineTrunkInst.setMatrixAt(placedPines, dummy.matrix);
    pineCanopyInst.setMatrixAt(placedPines, dummy.matrix);

    colorTmp.setHSL(0.25 + nextRand() * 0.08, 0.36 + nextRand() * 0.12, 0.21 + nextRand() * 0.12);
    pineCanopyInst.setColorAt(placedPines, colorTmp);
    placedPines++;
  }
  pineTrunkInst.count = placedPines;
  pineCanopyInst.count = placedPines;
  pineTrunkInst.instanceMatrix.needsUpdate = true;
  pineCanopyInst.instanceMatrix.needsUpdate = true;
  if (pineCanopyInst.instanceColor) pineCanopyInst.instanceColor.needsUpdate = true;
  pineTrunkInst.computeBoundingSphere();
  pineCanopyInst.computeBoundingSphere();
  group.add(pineTrunkInst, pineCanopyInst);

  // 15b. Broadleaf Mediterranean Olive / Oak Trees
  const broadCount = 100;
  const broadTrunkGeo = trackGeo(new THREE.CylinderGeometry(0.28, 0.46, 3.0, 7));
  broadTrunkGeo.translate(0, 1.5, 0);
  const broadCanopyGeo = trackGeo(createBroadleafCanopyGeometry());
  const broadTrunkInst = new THREE.InstancedMesh(broadTrunkGeo, trunkMat, broadCount);
  const broadCanopyInst = new THREE.InstancedMesh(broadCanopyGeo, foliageMat, broadCount);
  broadTrunkInst.castShadow = castShadow;
  broadCanopyInst.castShadow = castShadow;
  broadCanopyInst.receiveShadow = true;

  let placedBroad = 0;
  while (placedBroad < broadCount) {
    const angle = nextRand() * Math.PI * 2;
    const radius = 20 + nextRand() * 340;
    const x = Math.cos(angle) * radius;
    const z = Math.sin(angle) * radius;
    if (!isClearOfTrack(x, z, sidewalkOuter + 5.8)) continue;
    if (!isClearOfStructures(x, z, 5.5)) continue;

    const terr = sampleTerrainInfo(x, z);
    if (terr.y > 26) continue;

    const scale = 0.8 + nextRand() * 0.5;
    dummy.position.set(x, terr.y - 0.15, z);
    dummy.rotation.set(0, nextRand() * Math.PI * 2, 0);
    dummy.scale.set(scale, scale * (0.9 + nextRand() * 0.22), scale);
    dummy.updateMatrix();

    broadTrunkInst.setMatrixAt(placedBroad, dummy.matrix);
    broadCanopyInst.setMatrixAt(placedBroad, dummy.matrix);

    colorTmp.setHSL(0.21 + nextRand() * 0.08, 0.34, 0.27 + nextRand() * 0.13);
    broadCanopyInst.setColorAt(placedBroad, colorTmp);
    placedBroad++;
  }
  broadTrunkInst.instanceMatrix.needsUpdate = true;
  broadCanopyInst.instanceMatrix.needsUpdate = true;
  if (broadCanopyInst.instanceColor) broadCanopyInst.instanceColor.needsUpdate = true;
  broadTrunkInst.computeBoundingSphere();
  broadCanopyInst.computeBoundingSphere();
  group.add(broadTrunkInst, broadCanopyInst);

  // 15c. Roadside Bushes & Flowering Shrubs
  const bushCount = 310;
  const bushGeo = trackGeo(createBushGeometry());
  const bushInst = new THREE.InstancedMesh(bushGeo, foliageMat, bushCount);
  bushInst.castShadow = castShadow;
  bushInst.receiveShadow = true;

  let placedBushes = 0;
  for (let i = 0; i < sampleCount && placedBushes < 170; i += 4) {
    const s = samples[i];
    const sideSign = nextRand() < 0.5 ? -1 : 1;
    const offset = sidewalkOuter + 2.0 + nextRand() * 14;
    const bx = s.point.x + s.right.x * sideSign * offset;
    const bz = s.point.z + s.right.z * sideSign * offset;
    if (!isClearOfTrack(bx, bz, sidewalkOuter + 1.2)) continue;
    if (!isClearOfStructures(bx, bz, 3.2)) continue;

    const terr = sampleTerrainInfo(bx, bz);
    const scale = 0.75 + nextRand() * 0.75;
    dummy.position.set(bx, terr.y - 0.08, bz);
    dummy.rotation.set(0, nextRand() * Math.PI * 2, 0);
    dummy.scale.set(scale, scale * (0.8 + nextRand() * 0.35), scale);
    dummy.updateMatrix();
    bushInst.setMatrixAt(placedBushes, dummy.matrix);

    colorTmp.setHSL(0.22 + nextRand() * 0.09, 0.38, 0.24 + nextRand() * 0.14);
    bushInst.setColorAt(placedBushes, colorTmp);
    placedBushes++;
  }
  while (placedBushes < bushCount) {
    const angle = nextRand() * Math.PI * 2;
    const radius = 15 + nextRand() * 340;
    const bx = Math.cos(angle) * radius;
    const bz = Math.sin(angle) * radius;
    if (!isClearOfTrack(bx, bz, sidewalkOuter + 1.5)) continue;
    if (!isClearOfStructures(bx, bz, 3.2)) continue;
    const terr = sampleTerrainInfo(bx, bz);
    if (terr.y > 32) continue;

    const scale = 0.8 + nextRand() * 0.9;
    dummy.position.set(bx, terr.y - 0.08, bz);
    dummy.rotation.set(0, nextRand() * Math.PI * 2, 0);
    dummy.scale.set(scale, scale * 0.85, scale);
    dummy.updateMatrix();
    bushInst.setMatrixAt(placedBushes, dummy.matrix);

    colorTmp.setHSL(0.2 + nextRand() * 0.08, 0.35, 0.24 + nextRand() * 0.12);
    bushInst.setColorAt(placedBushes, colorTmp);
    placedBushes++;
  }
  bushInst.instanceMatrix.needsUpdate = true;
  if (bushInst.instanceColor) bushInst.instanceColor.needsUpdate = true;
  bushInst.computeBoundingSphere();
  group.add(bushInst);

  // 15d. Roadside Grass Tufts
  const grassCount = 620;
  const grassGeo = trackGeo(createGrassTuftGeometry());
  const grassMat = trackMat(
    new THREE.MeshStandardMaterial({
      color: 0xffffff,
      roughness: 0.9,
      metalness: 0.0,
      side: THREE.DoubleSide,
    }),
  );
  const grassInst = new THREE.InstancedMesh(grassGeo, grassMat, grassCount);
  grassInst.receiveShadow = true;

  let placedGrass = 0;
  for (let i = 0; i < sampleCount && placedGrass < 380; i += 2) {
    const s = samples[i];
    const sideSign = i % 4 === 0 ? -1 : 1;
    const offset = sidewalkOuter + 1.1 + nextRand() * 9.5;
    const gx = s.point.x + s.right.x * sideSign * offset;
    const gz = s.point.z + s.right.z * sideSign * offset;
    if (!isClearOfTrack(gx, gz, sidewalkOuter + 0.8)) continue;
    if (!isClearOfStructures(gx, gz, 2.2)) continue;

    const terr = sampleTerrainInfo(gx, gz);
    const sc = 0.8 + nextRand() * 0.7;
    dummy.position.set(gx, terr.y - 0.05, gz);
    dummy.rotation.set(0, nextRand() * Math.PI * 2, 0);
    dummy.scale.set(sc, sc * (0.75 + nextRand() * 0.5), sc);
    dummy.updateMatrix();
    grassInst.setMatrixAt(placedGrass, dummy.matrix);

    colorTmp.setHSL(0.2 + nextRand() * 0.08, 0.42, 0.28 + nextRand() * 0.15);
    grassInst.setColorAt(placedGrass, colorTmp);
    placedGrass++;
  }
  while (placedGrass < grassCount) {
    const angle = nextRand() * Math.PI * 2;
    const radius = 10 + nextRand() * 260;
    const gx = Math.cos(angle) * radius;
    const gz = Math.sin(angle) * radius;
    if (!isClearOfTrack(gx, gz, sidewalkOuter + 1.0)) continue;
    if (!isClearOfStructures(gx, gz, 2.2)) continue;
    const terr = sampleTerrainInfo(gx, gz);
    if (terr.y > 22) continue;

    const sc = 0.85 + nextRand() * 0.8;
    dummy.position.set(gx, terr.y - 0.05, gz);
    dummy.rotation.set(0, nextRand() * Math.PI * 2, 0);
    dummy.scale.set(sc, sc * 0.9, sc);
    dummy.updateMatrix();
    grassInst.setMatrixAt(placedGrass, dummy.matrix);

    colorTmp.setHSL(0.19 + nextRand() * 0.08, 0.38, 0.28 + nextRand() * 0.14);
    grassInst.setColorAt(placedGrass, colorTmp);
    placedGrass++;
  }
  grassInst.instanceMatrix.needsUpdate = true;
  if (grassInst.instanceColor) grassInst.instanceColor.needsUpdate = true;
  grassInst.computeBoundingSphere();
  group.add(grassInst);

  // 15e. Weathered Granite Boulders & Roadside Rocks
  const rockCount = 150;
  const rockGeo = trackGeo(createNaturalRockGeometry());
  const rockMat = trackMat(
    new THREE.MeshStandardMaterial({
      map: textures.stoneNoiseMap,
      color: 0xffffff,
      roughness: 0.92,
      metalness: 0.04,
    }),
  );
  const rockInst = new THREE.InstancedMesh(rockGeo, rockMat, rockCount);
  rockInst.castShadow = castShadow;
  rockInst.receiveShadow = true;

  let placedRocks = 0;
  while (placedRocks < rockCount) {
    const angle = nextRand() * Math.PI * 2;
    const radius = 30 + nextRand() * 420;
    const x = Math.cos(angle) * radius;
    const z = Math.sin(angle) * radius;
    if (!isClearOfTrack(x, z, sidewalkOuter + 4.8)) continue;
    if (!isClearOfStructures(x, z, 5.0)) continue;

    const terr = sampleTerrainInfo(x, z);
    const sx = 0.7 + nextRand() * 1.8;
    const sy = 0.55 + nextRand() * 1.25;
    const sz = 0.7 + nextRand() * 1.7;
    dummy.position.set(x, terr.y + sy * 0.2, z);
    dummy.rotation.set(nextRand() * 0.35, nextRand() * Math.PI * 2, nextRand() * 0.35);
    dummy.scale.set(sx, sy, sz);
    dummy.updateMatrix();
    rockInst.setMatrixAt(placedRocks, dummy.matrix);

    const shade = 0.36 + nextRand() * 0.18;
    colorTmp.setRGB(shade + 0.05, shade + 0.03, shade - 0.01);
    rockInst.setColorAt(placedRocks, colorTmp);
    placedRocks++;
  }
  rockInst.instanceMatrix.needsUpdate = true;
  if (rockInst.instanceColor) rockInst.instanceColor.needsUpdate = true;
  rockInst.computeBoundingSphere();
  group.add(rockInst);

  // 17. Professional Track Branding & Social Media Advertising (Instagram, LinkedIn, KAIF GAMES)
  buildTrackBranding({
    mapId: 'valley',
    group,
    samples,
    totalLength,
    roadWidth,
    sampleTerrainInfo,
    textures,
    castShadow,
    trackGeo,
    trackMat,
  });

  // Minimap coordinate transform (unchanged)
  const pad = 28;
  const spanX = maxX - minX + pad * 2;
  const spanZ = maxZ - minZ + pad * 2;
  const span = Math.max(spanX, spanZ);
  const centerX = (minX + maxX) * 0.5;
  const centerZ = (minZ + maxZ) * 0.5;

  const worldToMinimap = (x: number, z: number) => ({
    x: 0.5 + (x - centerX) / span,
    y: 0.5 + (z - centerZ) / span,
  });

  const minimapPoints: Array<{ x: number; y: number }> = [];
  for (let i = 0; i < sampleCount; i += 6) {
    minimapPoints.push(worldToMinimap(samples[i].point.x, samples[i].point.z));
  }

  // Track query helpers (unchanged)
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
    const distance = ((smp.distance + along) % totalLength + totalLength) % totalLength;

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

  const setAtmosphereState = (
    wetness: number,
    nightWeight: number,
    sunsetWeight: number,
    timeSec: number,
  ) => {
    roadUniforms.uWetness.value = wetness;
    roadUniforms.uTime.value = timeSec;
    roadMat.envMapIntensity = 1.35 + wetness * 0.95 + nightWeight * 0.35;

    for (const rMat of [roadBrandMat, roadInstagramMat, roadLinkedinMat, roadHiiIkMat]) {
      rMat.roughness = THREE.MathUtils.lerp(0.56, 0.22, wetness);
      rMat.envMapIntensity = 1.1 + wetness * 0.75 + nightWeight * 0.25;
      rMat.opacity = THREE.MathUtils.lerp(0.94, 0.85, wetness);
    }

    curbMat.roughness = THREE.MathUtils.lerp(0.76, 0.28, wetness);
    sidewalkMat.roughness = THREE.MathUtils.lerp(0.86, 0.32, wetness);
    sidewalkMat.envMapIntensity = 1.0 + wetness * 0.65;
    shoulderMat.roughness = THREE.MathUtils.lerp(0.95, 0.65, wetness);
    terrainMat.roughness = THREE.MathUtils.lerp(0.94, 0.72, wetness);

    const windowGlow = sunsetWeight * 0.65 + nightWeight * 1.45;
    shopFrontMat.emissiveIntensity = windowGlow;
    houseFrontMat.emissiveIntensity = windowGlow * 0.92;

    lampHeadMat.emissiveIntensity = 0.28 + sunsetWeight * 1.45 + nightWeight * 3.4;
    const poolAlpha = THREE.MathUtils.clamp(
      sunsetWeight * 0.22 + nightWeight * 0.46 + wetness * (nightWeight * 0.14 + sunsetWeight * 0.08),
      0,
      0.66,
    );
    lampPoolMat.opacity = poolAlpha;
    lampPoolInst.visible = poolAlpha > 0.015;

    const haloAlpha = THREE.MathUtils.clamp(sunsetWeight * 0.22 + nightWeight * 0.52, 0, 0.6);
    lampHaloMat.opacity = haloAlpha;
    lampHaloInst.visible = haloAlpha > 0.015;

    const refGlow = 0.45 + sunsetWeight * 0.8 + nightWeight * 1.8 + wetness * 0.35;
    reflectorMat.emissiveIntensity = refGlow;
    studMat.emissiveIntensity = refGlow;

    const hwSignGlow = 0.08 + sunsetWeight * 0.44 + nightWeight * 0.92;
    hwMainFaceMat.emissiveIntensity = hwSignGlow;
    hwSubFaceMat.emissiveIntensity = hwSignGlow;
    hwLampMat.emissiveIntensity = 0.22 + sunsetWeight * 1.35 + nightWeight * 3.1;
  };

  return {
    group,
    totalLength,
    roadWidth,
    halfWidth,
    samples,
    boostPads,
    streetLightPositions,
    minimapPoints,
    bounds: { minX, maxX, minZ, maxZ },
    sampleAtDistance,
    projectOntoTrack,
    worldToMinimap,
    setAtmosphereState,
    dispose: () => {
      for (const item of disposables) {
        item.dispose();
      }
    },
  };
}
