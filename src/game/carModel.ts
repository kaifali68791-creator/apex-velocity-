import * as THREE from 'three';

export interface CarModelRig {
  root: THREE.Group;
  bodyGroup: THREE.Group;
  frontLeftSteer: THREE.Group;
  frontRightSteer: THREE.Group;
  wheelMeshes: THREE.Group[];
  headlightMat: THREE.MeshStandardMaterial;
  headlightBeamMat: THREE.MeshBasicMaterial;
  headlightBeams: THREE.Mesh[];
  runningLightMat: THREE.MeshStandardMaterial;
  brakeLightMat: THREE.MeshStandardMaterial;
  nitroFlames: THREE.Mesh[];
  dispose: () => void;
}

export interface CarModelOptions {
  carId?: string;
  primaryColor: number;
  accentColor: number;
  contactShadowMap: THREE.Texture;
  carbonWeaveMap?: THREE.Texture;
  tireTreadMap?: THREE.Texture;
  brakeRotorMap?: THREE.Texture;
  grilleMeshMap?: THREE.Texture;
  castShadow: boolean;
}

type CarVariant = 'rosso' | 'cobalt' | 'solaris';

interface BodyStation {
  z: number;
  wSill: number;
  wDoorMid: number;
  wShoulder: number;
  wTop: number;
  wCrease: number;
  ySill: number;
  yDoorMid: number;
  yShoulder: number;
  yTopEdge: number;
  yCrease: number;
  yCenter: number;
}

interface CanopyStation {
  z: number;
  baseW: number;
  roofW: number;
  baseY: number;
  roofY: number;
  crownLift: number;
}

function resolveCarVariant(carId?: string): CarVariant {
  if (carId === 'cobalt') return 'cobalt';
  if (carId === 'solaris') return 'solaris';
  return 'rosso';
}

function archCutout(z: number, centerZ: number, radius: number): number {
  const dz = Math.abs(z - centerZ);
  if (dz >= radius) return 0;
  return Math.sqrt(radius * radius - dz * dz);
}

function smoothstep(edge0: number, edge1: number, x: number): number {
  const t = THREE.MathUtils.clamp((x - edge0) / (edge1 - edge0), 0, 1);
  return t * t * (3 - 2 * t);
}

/**
 * Evaluates a clean, straight-raked bonnet and body cross-section at longitudinal station `z`
 * for each of the three distinct cars (Valkyrie Supersport, Shelby GT Muscle, GT3 Track Legend).
 */
function sampleBodyStation(z: number, variant: CarVariant): BodyStation {
  const isMuscle = variant === 'cobalt';
  const isGT3 = variant === 'solaris';

  // Plan-view width envelope tailored per car identity
  const rearHaunch =
    Math.exp(-Math.pow((z + 1.34) / 0.62, 2)) * (isGT3 ? 0.14 : isMuscle ? 0.085 : 0.12);
  const frontFlare =
    Math.exp(-Math.pow((z - 1.44) / 0.52, 2)) * (isGT3 ? 0.105 : isMuscle ? 0.065 : 0.082);
  const waistPinch =
    Math.exp(-Math.pow((z + 0.05) / 0.64, 2)) * (isMuscle ? 0.018 : 0.052);
  const noseTaper = isMuscle
    ? Math.pow(Math.max(0, (z - 1.72) / 0.60), 1.9) * 0.075
    : isGT3
      ? Math.pow(Math.max(0, (z - 1.56) / 0.76), 1.65) * 0.21
      : Math.pow(Math.max(0, (z - 1.52) / 0.80), 1.5) * 0.295;
  const tailTaper =
    Math.pow(Math.max(0, (-1.70 - z) / 0.58), 1.6) * (isMuscle ? 0.075 : 0.11);

  const wShoulder = (isMuscle ? 0.96 : 0.945) + rearHaunch + frontFlare - waistPinch - noseTaper - tailTaper;
  const wTop = wShoulder * (isMuscle ? 0.84 : isGT3 ? 0.79 : 0.78) - noseTaper * (isMuscle ? 0.05 : 0.14);
  // Wide flat central bonnet plane (`wCrease`); narrower between Porsche's twin raised front fender pods
  const wCrease = wTop * (isMuscle ? 0.56 : isGT3 ? 0.52 : 0.62);

  const doorScallop =
    Math.exp(-Math.pow((z + 0.12) / 0.56, 2)) * (isMuscle ? 0.025 : 0.05);

  // Wheel arch cutouts (preserved consistent with the black wheel arch guards)
  const frontArch = archCutout(z, 1.44, 0.45);
  const rearArch = archCutout(z, -1.38, 0.48);
  const archLift = Math.max(frontArch, rearArch);

  const wSill = wShoulder - 0.05 - (archLift > 0 ? 0.065 : 0);
  const wDoorMid = wShoulder - 0.015 - doorScallop - (archLift > 0 ? 0.032 : 0);
  const ySill = 0.19 + archLift * 1.24;

  // Longitudinal upper profile: straight, clean, realistic automotive bonnet per car
  const cowlZ = isMuscle ? 0.58 : 0.80;
  const noseRollZ = isMuscle ? 2.16 : 2.12;
  const noseEndZ = 2.32;

  const cowlY = isMuscle ? 0.905 : 0.885;
  const noseCornerY = isMuscle ? 0.775 : isGT3 ? 0.655 : 0.672;
  const noseTipY = isMuscle ? 0.575 : isGT3 ? 0.435 : 0.425;

  let yShoulder = 0.78;
  let yTopEdge = 0.84;
  let yCrease = 0.842;
  let yCenter = 0.848;

  if (z > cowlZ) {
    // Linear straight bonnet line from windshield cowl straight to bumper leading edge
    const hoodT = THREE.MathUtils.clamp((z - cowlZ) / (noseRollZ - cowlZ), 0, 1);
    const straightHoodY = THREE.MathUtils.lerp(cowlY, noseCornerY, hoodT);

    // Smooth aerodynamic roll-off ONLY at the front bumper nose tip
    const noseRollT = Math.max(0, (z - noseRollZ) / (noseEndZ - noseRollZ));
    const noseDrop = Math.pow(noseRollT, isMuscle ? 1.65 : 1.42) * (noseCornerY - noseTipY);

    const baseHoodY = straightHoodY - noseDrop;

    // Car-specific front fender & hood sculpting while keeping center bonnet straight & flat
    const gt3FenderPod =
      isGT3 ? Math.exp(-Math.pow((z - 1.64) / 0.46, 2)) * 0.048 : 0;
    const fenderSwell =
      Math.exp(-Math.pow((z - 1.44) / 0.46, 2)) * (isMuscle ? 0.008 : isGT3 ? 0.018 : 0.018) +
      gt3FenderPod;
    const musclePowerDome =
      isMuscle ? Math.sin(THREE.MathUtils.clamp((z - 0.68) / 1.42, 0, 1) * Math.PI) * 0.016 : 0;

    yCrease = baseHoodY + musclePowerDome * 0.85;
    yCenter = baseHoodY + (isMuscle ? 0.016 + musclePowerDome : 0.005);
    yTopEdge = baseHoodY + fenderSwell - noseRollT * 0.01;
    yShoulder = yTopEdge - (isMuscle ? 0.042 : isGT3 ? 0.036 : 0.032) - hoodT * 0.014;
  } else if (z > -0.88) {
    const midStartY = cowlY;
    const midEndY = isMuscle ? 0.912 : 0.905;
    const d = (cowlZ - z) / (cowlZ + 0.88);
    const beltY = THREE.MathUtils.lerp(midStartY, midEndY, smoothstep(0, 1, d));
    yTopEdge = beltY;
    yShoulder = beltY - 0.038;
    yCrease = beltY + 0.005;
    yCenter = beltY + 0.008;
  } else {
    const r = (-0.88 - z) / 1.40;
    const rearStartY = isMuscle ? 0.912 : 0.905;
    const rearEndY = isMuscle ? 0.845 : 0.82;
    const ducktailLift =
      Math.exp(-Math.pow((z + 2.18) / 0.18, 2)) * (isMuscle ? 0.038 : 0.02);
    yTopEdge = THREE.MathUtils.lerp(rearStartY, rearEndY, Math.pow(r, 1.2)) + ducktailLift;
    yShoulder = yTopEdge - 0.038;
    yCrease = yTopEdge + 0.005;
    yCenter = yTopEdge + 0.010;
  }

  // Keep lower side door/arch cutout cleanly meeting outer shoulder without lifting the bonnet center
  yShoulder = Math.max(yShoulder, ySill + 0.048);
  yTopEdge = Math.max(yTopEdge, yShoulder + 0.012);
  const yDoorMid = THREE.MathUtils.lerp(ySill, yShoulder, 0.56);

  return {
    z,
    wSill,
    wDoorMid,
    wShoulder,
    wTop,
    wCrease,
    ySill,
    yDoorMid,
    yShoulder,
    yTopEdge,
    yCrease,
    yCenter,
  };
}

/**
 * Generates a sculpted sports car lower chassis with clean, straight bonnet geometry,
 * smooth fender transitions, and preserved wheel-arch cutouts.
 */
function createLoftedBodyGeometry(variant: CarVariant): THREE.BufferGeometry {
  const zStations: number[] = [];
  const steps = 64;
  for (let i = 0; i <= steps; i++) {
    zStations.push(-2.28 + (i / steps) * 4.6); // -2.28 (rear) to +2.32 (nose)
  }

  const profileCount = 13;
  const stations: BodyStation[] = zStations.map((z) => sampleBodyStation(z, variant));

  const positions: number[] = [];
  const uvs: number[] = [];
  const indices: number[] = [];

  for (let i = 0; i < stations.length; i++) {
    const s = stations[i];
    const v = i / (stations.length - 1);
    const pts: Array<[number, number]> = [
      [-s.wSill + 0.1, s.ySill - 0.035],
      [-s.wSill, s.ySill],
      [-s.wDoorMid, s.yDoorMid],
      [-s.wShoulder, s.yShoulder],
      [-s.wTop, s.yTopEdge],
      [-s.wCrease, s.yCrease],
      [0, s.yCenter],
      [s.wCrease, s.yCrease],
      [s.wTop, s.yTopEdge],
      [s.wShoulder, s.yShoulder],
      [s.wDoorMid, s.yDoorMid],
      [s.wSill, s.ySill],
      [s.wSill - 0.1, s.ySill - 0.035],
    ];

    for (let j = 0; j < profileCount; j++) {
      positions.push(pts[j][0], pts[j][1], s.z);
      uvs.push(j / (profileCount - 1), v);
    }
  }

  for (let i = 0; i < stations.length - 1; i++) {
    for (let j = 0; j < profileCount - 1; j++) {
      const a = i * profileCount + j;
      const b = (i + 1) * profileCount + j;
      const c = (i + 1) * profileCount + (j + 1);
      const d = i * profileCount + (j + 1);
      indices.push(a, b, c, a, c, d);
    }
  }

  const addEndCap = (stationIdx: number, faceForward: boolean) => {
    const s = stations[stationIdx];
    const centerIdx = positions.length / 3;
    positions.push(0, (s.ySill + s.yCenter) * 0.5, s.z);
    uvs.push(0.5, 0.5);

    const ringStart = stationIdx * profileCount;
    for (let j = 0; j < profileCount; j++) {
      const p0 = ringStart + j;
      const p1 = ringStart + ((j + 1) % profileCount);
      // pts trace bottom-left -> up -> top -> down -> bottom-right (clockwise when viewed from +Z)
      if (faceForward) {
        indices.push(centerIdx, p1, p0);
      } else {
        indices.push(centerIdx, p0, p1);
      }
    }
  };
  addEndCap(0, false);
  addEndCap(stations.length - 1, true);

  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  geo.setAttribute('uv', new THREE.Float32BufferAttribute(uvs, 2));
  geo.setIndex(indices);
  geo.computeVertexNormals();
  return geo;
}

/**
 * Evaluates exact greenhouse/roof stations locked flush to the lower body beltline (`sampleBodyStation`)
 * so the windshield, roof panel, side windows, and rear glass form one cohesive automotive silhouette.
 */
function getCanopyBounds(variant: CarVariant) {
  if (variant === 'cobalt') {
    return {
      zRearBase: -1.78,
      zRearRoof: -0.78,
      zFrontRoof: 0.08,
      zFrontBase: 0.64,
    };
  }
  if (variant === 'solaris') {
    return {
      zRearBase: -1.78,
      zRearRoof: -0.62,
      zFrontRoof: 0.16,
      zFrontBase: 0.80,
    };
  }
  return {
    zRearBase: -1.62,
    zRearRoof: -0.58,
    zFrontRoof: 0.20,
    zFrontBase: 0.82,
  };
}

function sampleCanopyStation(z: number, variant: CarVariant): CanopyStation {
  const b = getCanopyBounds(variant);
  const body = sampleBodyStation(z, variant);
  const baseW = body.wTop * 0.945;
  const baseY = body.yTopEdge - 0.008;

  const isMuscle = variant === 'cobalt';
  const isGT3 = variant === 'solaris';
  const peakY = isMuscle ? 1.265 : isGT3 ? 1.248 : 1.235;

  let roofY = peakY;
  let roofFrac = isMuscle ? 0.78 : 0.74;

  if (z > b.zFrontRoof) {
    // Smooth curved windshield rake blending cleanly into the cowl & roof header
    const t = THREE.MathUtils.clamp((z - b.zFrontRoof) / (b.zFrontBase - b.zFrontRoof), 0, 1);
    const s = Math.sin((1 - t) * Math.PI * 0.5);
    const arch = Math.pow(s, isMuscle ? 0.82 : 0.76);
    roofY = THREE.MathUtils.lerp(baseY + 0.01, peakY, arch);
    roofFrac = THREE.MathUtils.lerp(0.68, isMuscle ? 0.78 : 0.74, arch);
  } else if (z >= b.zRearRoof) {
    // Gentle continuous longitudinal crown along the main roof span
    const spanT = (z - b.zRearRoof) / (b.zFrontRoof - b.zRearRoof);
    const roofDome = Math.sin(spanT * Math.PI) * (isGT3 ? 0.022 : isMuscle ? 0.012 : 0.018);
    const rearTapering = (1 - spanT) * (isGT3 ? 0.032 : isMuscle ? 0.01 : 0.016);
    roofY = peakY + roofDome - rearTapering;
    roofFrac = (isMuscle ? 0.78 : 0.74) - (1 - spanT) * 0.02;
  } else {
    // Integrated fastback rear glass sweeping down onto rear deck
    const t = THREE.MathUtils.clamp((b.zRearRoof - z) / (b.zRearRoof - b.zRearBase), 0, 1);
    const rearStartY = peakY - (isGT3 ? 0.032 : isMuscle ? 0.01 : 0.016);
    const fastbackCurve = isGT3 ? Math.pow(t, 1.32) : isMuscle ? Math.pow(t, 1.18) : Math.pow(t, 1.24);
    roofY = THREE.MathUtils.lerp(rearStartY, baseY + 0.012, fastbackCurve);
    roofFrac = THREE.MathUtils.lerp(isMuscle ? 0.76 : 0.72, 0.70, t);
  }

  const roofW = baseW * roofFrac;
  const crownLift = isMuscle ? 0.016 : 0.024;
  return { z, baseW, roofW, baseY, roofY, crownLift };
}

/**
 * Generates a high-resolution, flush-fitted glass greenhouse canopy (windshield, side windows, rear glass).
 */
function createLoftedCanopyGeometry(variant: CarVariant): THREE.BufferGeometry {
  const b = getCanopyBounds(variant);
  const steps = 28;
  const profileCount = 7;
  const positions: number[] = [];
  const uvs: number[] = [];
  const indices: number[] = [];

  for (let i = 0; i <= steps; i++) {
    const v = i / steps;
    const z = THREE.MathUtils.lerp(b.zRearBase, b.zFrontBase, v);
    const c = sampleCanopyStation(z, variant);
    const midW = THREE.MathUtils.lerp(c.baseW, c.roofW, 0.56);
    const midY = THREE.MathUtils.lerp(c.baseY, c.roofY, 0.56) + 0.012;
    const crownMidY = c.roofY + c.crownLift * 0.78;

    const pts: Array<[number, number]> = [
      [-c.baseW, c.baseY],
      [-midW, midY],
      [-c.roofW, c.roofY],
      [0, c.roofY + c.crownLift],
      [c.roofW, c.roofY],
      [midW, midY],
      [c.baseW, c.baseY],
    ];
    // Slightly smooth outer glass tumblehome shoulder
    pts[2][1] = THREE.MathUtils.lerp(c.roofY, crownMidY, 0.2);
    pts[4][1] = pts[2][1];

    for (let j = 0; j < profileCount; j++) {
      positions.push(pts[j][0], pts[j][1], z);
      uvs.push(j / (profileCount - 1), v);
    }
  }

  for (let i = 0; i < steps; i++) {
    for (let j = 0; j < profileCount - 1; j++) {
      const a = i * profileCount + j;
      const bIdx = (i + 1) * profileCount + j;
      const cIdx = (i + 1) * profileCount + (j + 1);
      const d = i * profileCount + (j + 1);
      indices.push(a, bIdx, cIdx, a, cIdx, d);
    }
  }

  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  geo.setAttribute('uv', new THREE.Float32BufferAttribute(uvs, 2));
  geo.setIndex(indices);
  geo.computeVertexNormals();
  return geo;
}

/**
 * Generates a curved, flush-integrated painted roof shell matched directly to the canopy curve
 * (eliminating boxy overhanging roof slabs).
 */
function createCurvedRoofGeometry(variant: CarVariant): THREE.BufferGeometry {
  const b = getCanopyBounds(variant);
  const zStart = b.zRearRoof - (variant === 'cobalt' ? 0.04 : 0.06);
  const zEnd = b.zFrontRoof + 0.05;
  const steps = 16;
  const profileCount = 7;
  const positions: number[] = [];
  const uvs: number[] = [];
  const indices: number[] = [];

  for (let i = 0; i <= steps; i++) {
    const v = i / steps;
    const z = THREE.MathUtils.lerp(zStart, zEnd, v);
    const c = sampleCanopyStation(z, variant);
    const edgeW = c.roofW * 0.96;
    const outerDrop = c.roofY + 0.002;
    const railY = c.roofY + 0.016;
    const innerShoulderY = c.roofY + c.crownLift * 0.85 + 0.012;
    const centerY = c.roofY + c.crownLift + 0.014;

    const pts: Array<[number, number]> = [
      [-edgeW, outerDrop],
      [-edgeW * 0.94, railY],
      [-edgeW * 0.48, innerShoulderY],
      [0, centerY],
      [edgeW * 0.48, innerShoulderY],
      [edgeW * 0.94, railY],
      [edgeW, outerDrop],
    ];

    for (let j = 0; j < profileCount; j++) {
      positions.push(pts[j][0], pts[j][1], z);
      uvs.push(j / (profileCount - 1), v);
    }
  }

  for (let i = 0; i < steps; i++) {
    for (let j = 0; j < profileCount - 1; j++) {
      const a = i * profileCount + j;
      const bIdx = (i + 1) * profileCount + j;
      const cIdx = (i + 1) * profileCount + (j + 1);
      const d = i * profileCount + (j + 1);
      indices.push(a, bIdx, cIdx, a, cIdx, d);
    }
  }

  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  geo.setAttribute('uv', new THREE.Float32BufferAttribute(uvs, 2));
  geo.setIndex(indices);
  geo.computeVertexNormals();
  return geo;
}

/**
 * Generates curved, flush-integrated A-pillars, roof side rails, and C-pillar/buttress sweeps
 * following the exact greenhouse tumblehome curve on both left and right sides.
 */
function createPillarSweepGeometry(
  variant: CarVariant,
  side: -1 | 1,
  zStart: number,
  zEnd: number,
  lowFracFn: (t: number) => number,
  highFracFn: (t: number) => number,
  thickY: number,
  steps = 12,
): THREE.BufferGeometry {
  const positions: number[] = [];
  const uvs: number[] = [];
  const indices: number[] = [];

  for (let i = 0; i <= steps; i++) {
    const t = i / steps;
    const z = THREE.MathUtils.lerp(zStart, zEnd, t);
    const c = sampleCanopyStation(z, variant);
    const fLow = THREE.MathUtils.clamp(lowFracFn(t), 0, 1);
    const fHigh = THREE.MathUtils.clamp(highFracFn(t), 0, 1);

    const wLow = THREE.MathUtils.lerp(c.baseW, c.roofW, fLow) + 0.012;
    const yLow = THREE.MathUtils.lerp(c.baseY, c.roofY, fLow) + 0.004;
    const wHigh = THREE.MathUtils.lerp(c.baseW, c.roofW, fHigh) * 0.96;
    const yHigh = THREE.MathUtils.lerp(c.baseY, c.roofY, fHigh) + 0.008;

    // 4-point wrapped strip oriented so normals always face outward on both sides
    const ring: Array<[number, number]> = [
      [side * (wLow + 0.004), yLow - thickY * 0.3],
      [side * wLow, yLow + thickY],
      [side * wHigh, yHigh + thickY],
      [side * wHigh, yHigh - thickY * 0.25],
    ];
    if (side > 0) ring.reverse();

    for (let j = 0; j < 4; j++) {
      positions.push(ring[j][0], ring[j][1], z);
      uvs.push(j / 3, t);
    }
  }

  for (let i = 0; i < steps; i++) {
    for (let j = 0; j < 3; j++) {
      const a = i * 4 + j;
      const b = (i + 1) * 4 + j;
      const c = (i + 1) * 4 + (j + 1);
      const d = i * 4 + (j + 1);
      indices.push(a, b, c, a, c, d);
    }
  }

  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  geo.setAttribute('uv', new THREE.Float32BufferAttribute(uvs, 2));
  geo.setIndex(indices);
  geo.computeVertexNormals();
  return geo;
}

/**
 * Generates a curved surface-conforming racing stripe / vinyl wrap ribbon on the lower body
 * (`sampleBodyStation`) so graphics hug front bumper, straight hood, and rear deck seamlessly.
 */
function createBodyStripeGeometry(
  variant: CarVariant,
  centerX: number,
  halfWidth: number,
  zStart: number,
  zEnd: number,
  yLift = 0.0045,
  steps = 22,
): THREE.BufferGeometry {
  const positions: number[] = [];
  const uvs: number[] = [];
  const indices: number[] = [];

  const evalBodyTopY = (x: number, s: BodyStation): number => {
    const ax = Math.abs(x);
    if (ax <= s.wCrease) {
      const t = s.wCrease > 0.001 ? ax / s.wCrease : 0;
      return THREE.MathUtils.lerp(s.yCenter, s.yCrease, t);
    }
    const t = THREE.MathUtils.clamp((ax - s.wCrease) / Math.max(0.01, s.wTop - s.wCrease), 0, 1);
    return THREE.MathUtils.lerp(s.yCrease, s.yTopEdge, t);
  };

  for (let i = 0; i <= steps; i++) {
    const v = i / steps;
    const z = THREE.MathUtils.lerp(zStart, zEnd, v);
    const s = sampleBodyStation(z, variant);
    const xL = centerX - halfWidth;
    const xM = centerX;
    const xR = centerX + halfWidth;

    const yL = evalBodyTopY(xL, s) + yLift;
    const yM = evalBodyTopY(xM, s) + yLift;
    const yR = evalBodyTopY(xR, s) + yLift;

    positions.push(xL, yL, z, xM, yM, z, xR, yR, z);
    uvs.push(0, v, 0.5, v, 1, v);

    if (i < steps) {
      const base = i * 3;
      indices.push(base, base + 3, base + 4, base, base + 4, base + 1);
      indices.push(base + 1, base + 4, base + 5, base + 1, base + 5, base + 2);
    }
  }

  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  geo.setAttribute('uv', new THREE.Float32BufferAttribute(uvs, 2));
  geo.setIndex(indices);
  geo.computeVertexNormals();
  return geo;
}

/**
 * Generates a curved surface-conforming racing stripe / vinyl wrap ribbon hugging the painted roof panel.
 */
function createRoofStripeGeometry(
  variant: CarVariant,
  centerX: number,
  halfWidth: number,
  zStart: number,
  zEnd: number,
  yLift = 0.0185,
  steps = 14,
): THREE.BufferGeometry {
  const positions: number[] = [];
  const uvs: number[] = [];
  const indices: number[] = [];

  const evalRoofY = (x: number, c: CanopyStation): number => {
    const edgeW = Math.max(0.1, c.roofW * 0.96);
    const u = THREE.MathUtils.clamp(Math.abs(x) / edgeW, 0, 1);
    return c.roofY + c.crownLift * (1 - u * u * 0.72);
  };

  for (let i = 0; i <= steps; i++) {
    const v = i / steps;
    const z = THREE.MathUtils.lerp(zStart, zEnd, v);
    const c = sampleCanopyStation(z, variant);
    const xL = centerX - halfWidth;
    const xM = centerX;
    const xR = centerX + halfWidth;

    positions.push(
      xL,
      evalRoofY(xL, c) + yLift,
      z,
      xM,
      evalRoofY(xM, c) + yLift,
      z,
      xR,
      evalRoofY(xR, c) + yLift,
      z,
    );
    uvs.push(0, v, 0.5, v, 1, v);

    if (i < steps) {
      const base = i * 3;
      indices.push(base, base + 3, base + 4, base, base + 4, base + 1);
      indices.push(base + 1, base + 4, base + 5, base + 1, base + 5, base + 2);
    }
  }

  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  geo.setAttribute('uv', new THREE.Float32BufferAttribute(uvs, 2));
  geo.setIndex(indices);
  geo.computeVertexNormals();
  return geo;
}

/**
 * Generates a clean body-hugging side-door / rocker panel decal strip between the wheel arches
 * so side racing graphics follow the door contour tightly without sticking out as blocks.
 */
function createSideRockerStripeGeometry(
  variant: CarVariant,
  side: -1 | 1,
  zStart: number,
  zEnd: number,
  vLow: number,
  vHigh: number,
  outOffset = 0.005,
  steps = 12,
): THREE.BufferGeometry {
  const positions: number[] = [];
  const uvs: number[] = [];
  const indices: number[] = [];

  for (let i = 0; i <= steps; i++) {
    const t = i / steps;
    const z = THREE.MathUtils.lerp(zStart, zEnd, t);
    const s = sampleBodyStation(z, variant);

    const xLow = side * (THREE.MathUtils.lerp(s.wSill, s.wDoorMid, vLow) + outOffset);
    const yLow = THREE.MathUtils.lerp(s.ySill, s.yDoorMid, vLow);
    const xHigh = side * (THREE.MathUtils.lerp(s.wSill, s.wDoorMid, vHigh) + outOffset);
    const yHigh = THREE.MathUtils.lerp(s.ySill, s.yDoorMid, vHigh);

    if (side > 0) {
      positions.push(xLow, yLow, z, xHigh, yHigh, z);
    } else {
      positions.push(xHigh, yHigh, z, xLow, yLow, z);
    }
    uvs.push(t, 0, t, 1);

    if (i < steps) {
      const b = i * 2;
      indices.push(b, b + 1, b + 2, b + 1, b + 3, b + 2);
    }
  }

  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  geo.setAttribute('uv', new THREE.Float32BufferAttribute(uvs, 2));
  geo.setIndex(indices);
  geo.computeVertexNormals();
  return geo;
}

/**
 * Generates an authentic curved GT rear wing airfoil geometry.
 */
function createAirfoilWingGeometry(span: number): THREE.BufferGeometry {
  const shape = new THREE.Shape();
  shape.moveTo(-0.22, 0.012);
  shape.quadraticCurveTo(0, 0.058, 0.21, 0.036);
  shape.lineTo(0.225, 0.016);
  shape.quadraticCurveTo(0, 0.01, -0.22, -0.01);
  shape.closePath();

  const geo = new THREE.ExtrudeGeometry(shape, {
    depth: span,
    bevelEnabled: true,
    bevelThickness: 0.014,
    bevelSize: 0.01,
    bevelSegments: 2,
  });
  geo.rotateY(-Math.PI / 2);
  geo.translate(span * 0.5, 0, 0);
  geo.computeVertexNormals();
  return geo;
}

/**
 * Generates a realistic LatheGeometry tire carcass with curved sidewalls & rounded tread shoulders.
 */
function createLatheTireGeometry(outerRadius: number, width: number): THREE.BufferGeometry {
  const hw = width * 0.5;
  const rimR = outerRadius * 0.66;
  const bulge = hw + 0.022;
  const pts: THREE.Vector2[] = [
    new THREE.Vector2(rimR, -hw + 0.016),
    new THREE.Vector2(rimR + 0.042, -bulge),
    new THREE.Vector2(outerRadius - 0.028, -bulge + 0.01),
    new THREE.Vector2(outerRadius, -hw + 0.026),
    new THREE.Vector2(outerRadius, 0),
    new THREE.Vector2(outerRadius, hw - 0.026),
    new THREE.Vector2(outerRadius - 0.028, bulge - 0.01),
    new THREE.Vector2(rimR + 0.042, bulge),
    new THREE.Vector2(rimR, hw - 0.016),
  ];
  const geo = new THREE.LatheGeometry(pts, 32);
  geo.rotateZ(Math.PI / 2);
  geo.computeVertexNormals();
  return geo;
}

/**
 * Generates a sculpted split-Y forged alloy spoke pair.
 */
function createForgedYSpokeGeometry(outerReach: number): THREE.BufferGeometry {
  const shape = new THREE.Shape();
  const rootHalf = 0.024;
  const splitR = outerReach * 0.34;
  const tipHalf = 0.011;
  const tipSpread = outerReach * 0.42;

  shape.moveTo(-rootHalf, 0.042);
  shape.lineTo(rootHalf, 0.042);
  shape.lineTo(rootHalf * 1.15, splitR);
  shape.lineTo(tipSpread + tipHalf, outerReach);
  shape.lineTo(tipSpread - tipHalf, outerReach);
  shape.lineTo(0.014, splitR + 0.024);
  shape.lineTo(0, splitR + 0.032);
  shape.lineTo(-0.014, splitR + 0.024);
  shape.lineTo(-tipSpread + tipHalf, outerReach);
  shape.lineTo(-tipSpread - tipHalf, outerReach);
  shape.lineTo(-rootHalf * 1.15, splitR);
  shape.closePath();

  const geo = new THREE.ExtrudeGeometry(shape, {
    depth: 0.022,
    bevelEnabled: true,
    bevelThickness: 0.005,
    bevelSize: 0.004,
    bevelSegments: 1,
  });
  geo.translate(0, 0, -0.011);
  geo.rotateY(Math.PI / 2);
  geo.computeVertexNormals();
  return geo;
}

/**
 * Generates an extruded, plan-view curved front splitter blade tailored specifically
 * to each car's front nose plan-form (swept McLaren crescent, blunt Mustang chin, or curved GT3 track lip).
 */
function createCurvedSplitterGeometry(variant: CarVariant): THREE.BufferGeometry {
  const shape = new THREE.Shape();
  if (variant === 'rosso') {
    // Sweeping crescent McLaren aero front splitter
    shape.moveTo(-0.88, 1.82);
    shape.lineTo(-0.92, 2.08);
    shape.quadraticCurveTo(-0.68, 2.29, 0.0, 2.38);
    shape.quadraticCurveTo(0.68, 2.29, 0.92, 2.08);
    shape.lineTo(0.88, 1.82);
    shape.closePath();
  } else if (variant === 'cobalt') {
    // Wide squared-off Mustang GT500 front chin splitter
    shape.moveTo(-0.94, 1.84);
    shape.lineTo(-0.95, 2.27);
    shape.lineTo(-0.74, 2.34);
    shape.lineTo(0.74, 2.34);
    shape.lineTo(0.95, 2.27);
    shape.lineTo(0.94, 1.84);
    shape.closePath();
  } else {
    // Wide rounded Porsche GT3 track splitter
    shape.moveTo(-0.94, 1.82);
    shape.lineTo(-0.95, 2.10);
    shape.quadraticCurveTo(-0.62, 2.34, 0.0, 2.39);
    shape.quadraticCurveTo(0.62, 2.34, 0.95, 2.10);
    shape.lineTo(0.94, 1.82);
    shape.closePath();
  }

  const geo = new THREE.ExtrudeGeometry(shape, {
    depth: 0.038,
    bevelEnabled: true,
    bevelThickness: 0.008,
    bevelSize: 0.01,
    bevelSegments: 2,
  });
  // ExtrudeGeometry maps Shape(X, Y) -> 3D (X, Y) and extrudes along +Z.
  // Rotating X by -PI/2 maps Shape.X -> X, Shape.Y -> -Z, Extrude.Z -> +Y;
  // Rotating X by +PI/2 maps Shape.X -> X, Shape.Y -> +Z, Extrude.Z -> -Y!
  geo.rotateX(Math.PI / 2);
  geo.computeVertexNormals();
  return geo;
}

export function buildCarModel(opts: CarModelOptions): CarModelRig {
  const disposables: Array<{ dispose: () => void }> = [];
  const trackGeo = <T extends THREE.BufferGeometry>(g: T): T => {
    disposables.push(g);
    return g;
  };
  const trackMat = <T extends THREE.Material>(m: T): T => {
    disposables.push(m);
    return m;
  };

  const variant = resolveCarVariant(opts.carId);
  const canopyBounds = getCanopyBounds(variant);

  const root = new THREE.Group();
  const bodyGroup = new THREE.Group();
  root.add(bodyGroup);

  // Calibrated automotive PBR materials
  const paintMat = trackMat(
    new THREE.MeshPhysicalMaterial({
      color: opts.primaryColor,
      metalness: 0.78,
      roughness: 0.16,
      clearcoat: 1.0,
      clearcoatRoughness: 0.045,
      envMapIntensity: 1.55,
    }),
  );

  const carbonMat = trackMat(
    new THREE.MeshPhysicalMaterial({
      color: 0x1b202a,
      map: opts.carbonWeaveMap ?? null,
      metalness: 0.24,
      roughness: 0.44,
      clearcoat: 0.55,
      clearcoatRoughness: 0.16,
      envMapIntensity: 1.15,
    }),
  );

  const wrapBlackMat = trackMat(
    new THREE.MeshPhysicalMaterial({
      color: 0x131720,
      metalness: 0.22,
      roughness: 0.28,
      clearcoat: 0.78,
      clearcoatRoughness: 0.1,
      envMapIntensity: 1.35,
      polygonOffset: true,
      polygonOffsetFactor: -2,
      polygonOffsetUnits: -2,
    }),
  );

  const wrapAccentMat = trackMat(
    new THREE.MeshPhysicalMaterial({
      color: opts.accentColor,
      metalness: 0.42,
      roughness: 0.18,
      clearcoat: 0.92,
      clearcoatRoughness: 0.06,
      envMapIntensity: 1.4,
      polygonOffset: true,
      polygonOffsetFactor: -3,
      polygonOffsetUnits: -3,
    }),
  );

  const wrapWhiteMat = trackMat(
    new THREE.MeshPhysicalMaterial({
      color: 0xf8fafc,
      metalness: 0.2,
      roughness: 0.16,
      clearcoat: 0.9,
      clearcoatRoughness: 0.06,
      envMapIntensity: 1.35,
      polygonOffset: true,
      polygonOffsetFactor: -2,
      polygonOffsetUnits: -2,
    }),
  );

  const matteChassisMat = trackMat(
    new THREE.MeshStandardMaterial({
      color: 0x0d1016,
      metalness: 0.1,
      roughness: 0.86,
    }),
  );

  const seamMat = trackMat(
    new THREE.MeshStandardMaterial({
      color: 0x080a0e,
      metalness: 0.2,
      roughness: 0.75,
    }),
  );

  const grilleMat = trackMat(
    new THREE.MeshStandardMaterial({
      color: 0x1e2430,
      map: opts.grilleMeshMap ?? null,
      metalness: 0.45,
      roughness: 0.55,
    }),
  );

  const accentMat = trackMat(
    new THREE.MeshPhysicalMaterial({
      color: opts.accentColor,
      metalness: 0.56,
      roughness: 0.22,
      clearcoat: 0.75,
      clearcoatRoughness: 0.1,
    }),
  );

  const glassMat = trackMat(
    new THREE.MeshPhysicalMaterial({
      color: 0x070e18,
      metalness: 0.14,
      roughness: 0.03,
      clearcoat: 1.0,
      clearcoatRoughness: 0.02,
      envMapIntensity: 1.9,
      transparent: true,
      opacity: 0.62,
      depthWrite: false,
    }),
  );

  const lensMat = trackMat(
    new THREE.MeshPhysicalMaterial({
      color: 0xdbeafe,
      metalness: 0.08,
      roughness: 0.03,
      clearcoat: 1.0,
      clearcoatRoughness: 0.02,
      envMapIntensity: 1.9,
      transparent: true,
      opacity: 0.28,
      depthWrite: false,
    }),
  );

  const mirrorGlassMat = trackMat(
    new THREE.MeshStandardMaterial({
      color: 0xdbe5f0,
      metalness: 0.96,
      roughness: 0.04,
      envMapIntensity: 1.6,
    }),
  );

  const alloyMat = trackMat(
    new THREE.MeshStandardMaterial({
      color: 0xe2e8f0,
      metalness: 0.94,
      roughness: 0.14,
      envMapIntensity: 1.45,
    }),
  );

  const gunmetalMat = trackMat(
    new THREE.MeshStandardMaterial({
      color: 0x363e4f,
      metalness: 0.86,
      roughness: 0.24,
      envMapIntensity: 1.25,
    }),
  );

  const tireMat = trackMat(
    new THREE.MeshStandardMaterial({
      color: 0x1a1c21,
      map: opts.tireTreadMap ?? null,
      metalness: 0.04,
      roughness: 0.85,
    }),
  );

  const rotorMat = trackMat(
    new THREE.MeshStandardMaterial({
      color: 0xcbd5e1,
      map: opts.brakeRotorMap ?? null,
      metalness: 0.88,
      roughness: 0.28,
    }),
  );

  const headlightMat = trackMat(
    new THREE.MeshStandardMaterial({
      color: 0xffffff,
      emissive: 0xe6f4ff,
      emissiveIntensity: 2.6,
      roughness: 0.12,
    }),
  );

  const runningLightMat = trackMat(
    new THREE.MeshStandardMaterial({
      color: 0x991b1b,
      emissive: 0xdc2626,
      emissiveIntensity: 0.6,
      roughness: 0.18,
    }),
  );

  const brakeLightMat = trackMat(
    new THREE.MeshStandardMaterial({
      color: 0xb91c1c,
      emissive: 0xff2a2a,
      emissiveIntensity: 1.2,
      roughness: 0.16,
    }),
  );

  const reverseLightMat = trackMat(
    new THREE.MeshStandardMaterial({
      color: 0xe2e8f0,
      emissive: 0xf8fafc,
      emissiveIntensity: 0.35,
      roughness: 0.2,
    }),
  );

  const dashScreenMat = trackMat(
    new THREE.MeshStandardMaterial({
      color: 0x0f172a,
      emissive: 0x38bdf8,
      emissiveIntensity: 0.95,
      roughness: 0.2,
    }),
  );

  // 1. Soft radial contact shadow directly beneath chassis
  const shadowGeo = trackGeo(new THREE.PlaneGeometry(3.15, 5.55));
  const shadowMat = trackMat(
    new THREE.MeshBasicMaterial({
      map: opts.contactShadowMap,
      transparent: true,
      depthWrite: false,
      opacity: 0.72,
    }),
  );
  const contactShadow = new THREE.Mesh(shadowGeo, shadowMat);
  contactShadow.rotation.x = -Math.PI / 2;
  contactShadow.position.y = 0.02;
  root.add(contactShadow);

  // 2. Sculpted compound-curved lofted body shell with clean straight bonnet
  const loftedBodyGeo = trackGeo(createLoftedBodyGeometry(variant));
  const bodyMesh = new THREE.Mesh(loftedBodyGeo, paintMat);
  bodyMesh.castShadow = opts.castShadow;
  bodyMesh.receiveShadow = true;
  bodyGroup.add(bodyMesh);

  // 3. Solid underbody floor pan & preserved black wheel arch guards + painted arch lips
  const underbodyGeo = trackGeo(new THREE.BoxGeometry(1.44, 0.22, 4.14));
  const underbody = new THREE.Mesh(underbodyGeo, matteChassisMat);
  underbody.position.set(0, 0.29, 0.0);
  bodyGroup.add(underbody);

  // Outer visible black wheel arch guards (`radius 0.455`, exact preserved appearance & coordinates)
  // paired with lower-profile inner wheel-well tub liners (`radius 0.39`) so inner liner never clips flat bonnet.
  const outerGuardBandGeo = trackGeo(new THREE.CylinderGeometry(0.455, 0.455, 0.21, 18, 1, false, 0, Math.PI));
  outerGuardBandGeo.rotateZ(Math.PI / 2);
  const innerWheelTubGeo = trackGeo(new THREE.CylinderGeometry(0.39, 0.39, 0.2, 18, 1, false, 0, Math.PI));
  innerWheelTubGeo.rotateZ(Math.PI / 2);

  const frontArchLipGeo = trackGeo(new THREE.TorusGeometry(0.435, 0.022, 8, 22, Math.PI));
  frontArchLipGeo.rotateY(Math.PI / 2);
  const rearArchLipGeo = trackGeo(new THREE.TorusGeometry(0.465, 0.024, 8, 22, Math.PI));
  rearArchLipGeo.rotateY(Math.PI / 2);

  for (const [wx, wz, isFront] of [
    [-0.82, 1.44, true],
    [0.82, 1.44, true],
    [-0.84, -1.38, false],
    [0.84, -1.38, false],
  ] as Array<[number, number, boolean]>) {
    const sideSign = Math.sign(wx);
    const guardBand = new THREE.Mesh(outerGuardBandGeo, matteChassisMat);
    guardBand.position.set(wx + sideSign * 0.085, 0.37, wz);
    bodyGroup.add(guardBand);

    const innerTub = new THREE.Mesh(innerWheelTubGeo, matteChassisMat);
    innerTub.position.set(wx - sideSign * 0.09, 0.37, wz);
    bodyGroup.add(innerTub);

    const lip = new THREE.Mesh(isFront ? frontArchLipGeo : rearArchLipGeo, paintMat);
    lip.position.set(sideSign * (isFront ? 0.945 : 0.975), 0.36, wz);
    bodyGroup.add(lip);
  }

  // 4. Car-Specific Front Aero Splitters, Canards, Side Skirts & Door Seams
  const splitterGeo = trackGeo(createCurvedSplitterGeometry(variant));
  const splitter = new THREE.Mesh(splitterGeo, variant === 'cobalt' ? matteChassisMat : carbonMat);
  splitter.position.set(0, 0.182, 0);
  splitter.castShadow = opts.castShadow;
  bodyGroup.add(splitter);

  if (variant === 'solaris') {
    // Acid-green GT3 curved front splitter leading-edge aero trim
    const gt3LipShape = new THREE.Shape();
    gt3LipShape.moveTo(-0.92, 2.10);
    gt3LipShape.quadraticCurveTo(-0.60, 2.345, 0.0, 2.395);
    gt3LipShape.quadraticCurveTo(0.60, 2.345, 0.92, 2.10);
    gt3LipShape.lineTo(0.86, 2.08);
    gt3LipShape.quadraticCurveTo(0.56, 2.295, 0.0, 2.345);
    gt3LipShape.quadraticCurveTo(-0.56, 2.295, -0.86, 2.08);
    gt3LipShape.closePath();
    const gt3LipGeo = trackGeo(
      new THREE.ExtrudeGeometry(gt3LipShape, {
        depth: 0.016,
        bevelEnabled: true,
        bevelThickness: 0.004,
        bevelSize: 0.004,
        bevelSegments: 1,
      }),
    );
    gt3LipGeo.rotateX(Math.PI / 2);
    const gt3Lip = new THREE.Mesh(gt3LipGeo, wrapAccentMat);
    gt3Lip.position.set(0, 0.19, 0.004);
    bodyGroup.add(gt3Lip);
  }

  const skirtGeo = trackGeo(new THREE.BoxGeometry(0.14, 0.075, 1.94));
  const skirtFlickGeo = trackGeo(new THREE.BoxGeometry(0.05, 0.16, 0.24));
  const canardGeo = trackGeo(new THREE.BoxGeometry(0.055, 0.13, 0.32));
  const doorHandleGeo = trackGeo(new THREE.BoxGeometry(0.04, 0.032, 0.18));
  const doorFrontSeamGeo = trackGeo(new THREE.BoxGeometry(0.016, 0.44, 0.012));
  const doorRearSeamGeo = trackGeo(new THREE.BoxGeometry(0.016, 0.48, 0.012));
  const sideIntakeFrameGeo = trackGeo(new THREE.BoxGeometry(0.11, 0.3, 0.66));
  const sideIntakeMeshGeo = trackGeo(new THREE.BoxGeometry(0.08, 0.25, 0.56));
  const sideIntakeBladeGeo = trackGeo(new THREE.BoxGeometry(0.11, 0.028, 0.58));

  for (const side of [-1, 1]) {
    const skirt = new THREE.Mesh(skirtGeo, carbonMat);
    skirt.position.set(side * 0.91, 0.185, 0.02);
    bodyGroup.add(skirt);

    const flick = new THREE.Mesh(skirtFlickGeo, carbonMat);
    flick.position.set(side * 0.96, 0.24, -0.82);
    flick.rotation.z = side * -0.14;
    bodyGroup.add(flick);

    if (variant !== 'cobalt') {
      const canard = new THREE.Mesh(canardGeo, carbonMat);
      canard.position.set(side * (variant === 'rosso' ? 0.87 : 0.92), 0.24, 2.04);
      canard.rotation.z = side * 0.16;
      canard.rotation.y = side * -0.18;
      bodyGroup.add(canard);
    }

    if (variant !== 'cobalt') {
      // Side cooling scoop for mid/rear-engine Supersport & GT3
      const intake = new THREE.Mesh(sideIntakeFrameGeo, matteChassisMat);
      intake.position.set(side * 0.895, 0.56, -0.68);
      intake.rotation.y = side * -0.11;
      bodyGroup.add(intake);

      const intakeMesh = new THREE.Mesh(sideIntakeMeshGeo, grilleMat);
      intakeMesh.position.set(side * 0.885, 0.56, -0.68);
      intakeMesh.rotation.y = side * -0.11;
      bodyGroup.add(intakeMesh);

      const intakeBlade = new THREE.Mesh(sideIntakeBladeGeo, paintMat);
      intakeBlade.position.set(side * 0.92, 0.57, -0.68);
      intakeBlade.rotation.y = side * -0.11;
      bodyGroup.add(intakeBlade);
    }

    const handle = new THREE.Mesh(doorHandleGeo, gunmetalMat);
    handle.position.set(side * 0.905, 0.74, -0.18);
    bodyGroup.add(handle);

    const frontSeam = new THREE.Mesh(doorFrontSeamGeo, seamMat);
    frontSeam.position.set(side * 0.915, 0.54, 0.78);
    frontSeam.rotation.x = -0.12;
    bodyGroup.add(frontSeam);

    const rearSeam = new THREE.Mesh(doorRearSeamGeo, seamMat);
    rearSeam.position.set(side * 0.91, 0.56, -0.38);
    rearSeam.rotation.x = 0.08;
    bodyGroup.add(rearSeam);
  }

  // 5. Integrated Glass Greenhouse, Curved Painted Roof Panel & Parametric A/B/C Pillars
  const canopyGeo = trackGeo(createLoftedCanopyGeometry(variant));
  const canopyMesh = new THREE.Mesh(canopyGeo, glassMat);
  canopyMesh.castShadow = opts.castShadow;
  bodyGroup.add(canopyMesh);

  // Curved flush painted roof shell seamlessly matched to windshield & rear window headers
  const roofShellGeo = trackGeo(createCurvedRoofGeometry(variant));
  const roofShell = new THREE.Mesh(roofShellGeo, paintMat);
  roofShell.castShadow = opts.castShadow;
  roofShell.receiveShadow = true;
  bodyGroup.add(roofShell);

  // Swept painted A-pillars, upper side rails, flush B-pillars & rear C-pillars / flying buttresses
  const mirrorStalkGeo = trackGeo(new THREE.BoxGeometry(0.16, 0.032, 0.055));
  const mirrorCapGeo = trackGeo(new THREE.SphereGeometry(0.078, 12, 10));
  mirrorCapGeo.scale(1.25, 0.72, 1.08);
  const mirrorFaceGeo = trackGeo(new THREE.PlaneGeometry(0.14, 0.075));

  for (const side of [-1, 1] as const) {
    // Swept painted A-pillar framing the wraparound windshield edge
    const aPillarGeo = trackGeo(
      createPillarSweepGeometry(
        variant,
        side,
        canopyBounds.zFrontRoof + 0.04,
        canopyBounds.zFrontBase - 0.02,
        () => 0.89,
        () => 1.0,
        0.024,
        10,
      ),
    );
    const aPillar = new THREE.Mesh(aPillarGeo, paintMat);
    aPillar.castShadow = opts.castShadow;
    bodyGroup.add(aPillar);

    // Painted upper roof rail connecting A-pillar to C-pillar seamlessly along top of door glass
    const roofRailGeo = trackGeo(
      createPillarSweepGeometry(
        variant,
        side,
        canopyBounds.zRearRoof - 0.04,
        canopyBounds.zFrontRoof + 0.04,
        () => 0.88,
        () => 1.0,
        0.026,
        10,
      ),
    );
    const roofRail = new THREE.Mesh(roofRailGeo, paintMat);
    bodyGroup.add(roofRail);

    // Gloss-black B-pillar separating front door glass and rear quarter glass along the tumblehome curve
    const bPillarZ = variant === 'cobalt' ? -0.44 : -0.36;
    const bPillarGeo = trackGeo(
      createPillarSweepGeometry(
        variant,
        side,
        bPillarZ - 0.045,
        bPillarZ + 0.045,
        () => 0.04,
        () => 0.95,
        0.016,
        3,
      ),
    );
    const bPillar = new THREE.Mesh(bPillarGeo, seamMat);
    bodyGroup.add(bPillar);

    // Swept painted C-pillar / fastback buttress wrapping seamlessly down onto the rear quarter deck
    const cPillarGeo = trackGeo(
      createPillarSweepGeometry(
        variant,
        side,
        canopyBounds.zRearBase + 0.04,
        canopyBounds.zRearRoof - 0.02,
        (t) => (variant === 'cobalt' ? THREE.MathUtils.lerp(0.45, 0.72, t) : THREE.MathUtils.lerp(0.68, 0.84, t)),
        () => 1.0,
        0.028,
        12,
      ),
    );
    const cPillar = new THREE.Mesh(cPillarGeo, paintMat);
    cPillar.castShadow = opts.castShadow;
    bodyGroup.add(cPillar);

    // Lower beltline dark window trim molding along door glass sill
    const sillTrimGeo = trackGeo(
      createPillarSweepGeometry(
        variant,
        side,
        canopyBounds.zRearBase + 0.16,
        canopyBounds.zFrontBase - 0.12,
        () => 0.0,
        () => 0.06,
        0.016,
        14,
      ),
    );
    const sillTrim = new THREE.Mesh(sillTrimGeo, seamMat);
    bodyGroup.add(sillTrim);

    // Aerodynamic teardrop wing mirror pod + reflective glass face
    const mirrorZ = variant === 'cobalt' ? 0.38 : 0.48;
    const mirrorBody = sampleBodyStation(mirrorZ, variant);
    const stalk = new THREE.Mesh(mirrorStalkGeo, carbonMat);
    stalk.position.set(side * (mirrorBody.wTop + 0.11), mirrorBody.yTopEdge + 0.015, mirrorZ);
    stalk.rotation.z = side * 0.14;
    bodyGroup.add(stalk);

    const mirrorPod = new THREE.Mesh(mirrorCapGeo, paintMat);
    mirrorPod.position.set(side * (mirrorBody.wTop + 0.22), mirrorBody.yTopEdge + 0.055, mirrorZ - 0.02);
    mirrorPod.rotation.y = side * -0.22;
    bodyGroup.add(mirrorPod);

    const mirrorGlass = new THREE.Mesh(mirrorFaceGeo, mirrorGlassMat);
    mirrorGlass.position.set(side * (mirrorBody.wTop + 0.22), mirrorBody.yTopEdge + 0.055, mirrorZ - 0.106);
    mirrorGlass.rotation.y = Math.PI + side * -0.22;
    bodyGroup.add(mirrorGlass);
  }

  // Roof-mounted aerodynamic details tailored per car
  if (variant === 'rosso') {
    // Sculpted low-profile carbon roof intake spine following the roof arch
    const snorkelShape = new THREE.Shape();
    snorkelShape.moveTo(-0.34, 0.0);
    snorkelShape.lineTo(0.28, 0.0);
    snorkelShape.lineTo(0.24, 0.042);
    snorkelShape.quadraticCurveTo(0.0, 0.052, -0.34, 0.008);
    snorkelShape.closePath();

    const snorkelGeo = trackGeo(
      new THREE.ExtrudeGeometry(snorkelShape, {
        depth: 0.22,
        bevelEnabled: true,
        bevelThickness: 0.014,
        bevelSize: 0.012,
        bevelSegments: 2,
      }),
    );
    snorkelGeo.translate(0, 0, -0.11);
    snorkelGeo.rotateY(-Math.PI / 2);
    const roofSnorkel = new THREE.Mesh(snorkelGeo, carbonMat);
    roofSnorkel.position.set(0, 1.242, -0.26);
    bodyGroup.add(roofSnorkel);
  } else if (variant === 'solaris') {
    // Subtle dual GT3 roof vortex aero ribs hugging the exact curved roof cross-section
    for (const rx of [-0.30, 0.30]) {
      const ribGeo = trackGeo(createRoofStripeGeometry(variant, rx, 0.016, -0.58, 0.12, 0.025, 10));
      const rib = new THREE.Mesh(ribGeo, carbonMat);
      bodyGroup.add(rib);
    }
  }

  // Rear engine-bay louvers (Supersport / GT3) or clean fastback deck (Muscle)
  if (variant !== 'cobalt') {
    const engineFloor = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(0.86, 0.06, 0.72)), matteChassisMat);
    engineFloor.position.set(0, 0.82, -1.16);
    bodyGroup.add(engineFloor);

    const plenumGeo = trackGeo(new THREE.BoxGeometry(0.16, 0.08, 0.54));
    for (const px of [-0.17, 0.17]) {
      const plenum = new THREE.Mesh(plenumGeo, gunmetalMat);
      plenum.position.set(px, 0.87, -1.16);
      bodyGroup.add(plenum);

      const plenumStripe = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(0.05, 0.015, 0.46)), accentMat);
      plenumStripe.position.set(px, 0.915, -1.16);
      bodyGroup.add(plenumStripe);
    }

    const louverGeo = trackGeo(new THREE.BoxGeometry(0.76, 0.02, 0.065));
    for (let l = 0; l < 4; l++) {
      const louver = new THREE.Mesh(louverGeo, carbonMat);
      louver.position.set(0, 0.97 - l * 0.038, -0.96 - l * 0.15);
      louver.rotation.x = -0.34;
      bodyGroup.add(louver);
    }
  }

  // Interior Cockpit: Alcantara dash, digital gauge binnacle, flat-bottom steering wheel & bolstered seats
  const dash = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(1.18, 0.16, 0.4)), matteChassisMat);
  dash.position.set(0, 0.77, 0.48);
  bodyGroup.add(dash);

  const gaugeScreen = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(0.24, 0.065, 0.04)), dashScreenMat);
  gaugeScreen.position.set(0.28, 0.86, 0.46);
  bodyGroup.add(gaugeScreen);

  const steerRim = new THREE.Mesh(trackGeo(new THREE.TorusGeometry(0.115, 0.016, 8, 18)), carbonMat);
  steerRim.position.set(0.28, 0.87, 0.29);
  steerRim.rotation.x = -0.25;
  bodyGroup.add(steerRim);

  const steerHub = new THREE.Mesh(trackGeo(new THREE.CylinderGeometry(0.038, 0.038, 0.03, 10)), accentMat);
  steerHub.rotation.x = Math.PI / 2 - 0.25;
  steerHub.position.set(0.28, 0.87, 0.29);
  bodyGroup.add(steerHub);

  const consoleTunnel = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(0.18, 0.14, 0.76)), carbonMat);
  consoleTunnel.position.set(0, 0.69, 0.05);
  bodyGroup.add(consoleTunnel);

  const seatGeo = trackGeo(new THREE.BoxGeometry(0.36, 0.44, 0.16));
  const bolsterGeo = trackGeo(new THREE.BoxGeometry(0.06, 0.36, 0.08));
  for (const sx of [-0.28, 0.28]) {
    const seat = new THREE.Mesh(seatGeo, matteChassisMat);
    seat.position.set(sx, 0.84, -0.24);
    seat.rotation.x = -0.24;
    bodyGroup.add(seat);

    for (const bs of [-0.15, 0.15]) {
      const bolster = new THREE.Mesh(bolsterGeo, accentMat);
      bolster.position.set(sx + bs, 0.86, -0.2);
      bolster.rotation.x = -0.24;
      bodyGroup.add(bolster);
    }
  }

  // Clean flush surface-aligned hood extractor / louver per car identity
  if (variant === 'cobalt') {
    // Mustang Shelby GT500 centered heat-extractor louvers on power dome
    const hoodSlopeAngle = Math.atan2(0.905 - 0.775, 2.16 - 0.58);
    const hCenter = sampleBodyStation(1.36, variant);
    const ventGroup = new THREE.Group();
    ventGroup.position.set(0, hCenter.yCenter + 0.004, 1.36);
    ventGroup.rotation.x = hoodSlopeAngle;
    const cowlRecess = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(0.54, 0.012, 0.36)), seamMat);
    ventGroup.add(cowlRecess);
    for (const vz of [-0.1, 0, 0.1]) {
      const slat = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(0.48, 0.016, 0.028)), carbonMat);
      slat.position.set(0, 0.002, vz);
      ventGroup.add(slat);
    }
    bodyGroup.add(ventGroup);
  } else if (variant === 'solaris') {
    // Porsche GT3 RS twin recessed front NACA/extractor hood ducts flanking center stripe
    const hoodSlopeAngle = Math.atan2(0.885 - 0.655, 2.12 - 0.80);
    const hCenter = sampleBodyStation(1.68, variant);
    for (const side of [-1, 1]) {
      const duct = new THREE.Group();
      duct.position.set(side * 0.26, hCenter.yCenter + 0.002, 1.68);
      duct.rotation.x = hoodSlopeAngle;
      const tray = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(0.14, 0.01, 0.24)), seamMat);
      duct.add(tray);
      const slat = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(0.12, 0.012, 0.025)), carbonMat);
      slat.position.set(0, 0.003, 0.02);
      duct.add(slat);
      bodyGroup.add(duct);
    }
  } else {
    // McLaren clean twin upper-hood aero outlets tucked back near windshield cowl (keeps front nose pure orange)
    const hoodSlopeAngle = Math.atan2(0.885 - 0.672, 2.12 - 0.80);
    const hCenter = sampleBodyStation(1.06, variant);
    for (const side of [-1, 1]) {
      const duct = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(0.2, 0.01, 0.16)), seamMat);
      duct.position.set(side * 0.36, hCenter.yCrease + 0.002, 1.06);
      duct.rotation.x = hoodSlopeAngle;
      duct.rotation.y = side * -0.14;
      bodyGroup.add(duct);
    }
  }

  // 6. Professionally Aligned Surface-Conforming Racing Vinyl Graphics, Stripes & Aero Wings
  const wingSpan = variant === 'solaris' ? 2.18 : variant === 'cobalt' ? 1.88 : 1.98;
  const wingHeight = variant === 'solaris' ? 1.38 : variant === 'cobalt' ? 0.90 : 1.20;
  const wingZ = variant === 'cobalt' ? -1.95 : -2.02;

  if (variant === 'cobalt') {
    // Shelby GT Muscle: Conforming twin white racing stripes across upper nose, straight hood, roof, rear deck & chin
    for (const sx of [-0.165, 0.165]) {
      // Straight muscular hood -> upper front bumper nose lip (breaks cleanly at giant black grille)
      bodyGroup.add(
        new THREE.Mesh(trackGeo(createBodyStripeGeometry(variant, sx, 0.068, 0.60, 2.26, 0.005, 22)), wrapWhiteMat),
      );
      // Lower front chin bumper apron strips below the hexagonal grille
      const chinStripe = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(0.136, 0.024, 0.12)), wrapWhiteMat);
      chinStripe.position.set(sx, 0.194, 2.285);
      bodyGroup.add(chinStripe);

      // Curved roof panel
      bodyGroup.add(
        new THREE.Mesh(trackGeo(createRoofStripeGeometry(variant, sx, 0.068, -0.80, 0.12, 0.0175, 14)), wrapWhiteMat),
      );
      // Rear decklid & tail fascia
      bodyGroup.add(
        new THREE.Mesh(trackGeo(createBodyStripeGeometry(variant, sx, 0.068, -2.26, -1.78, 0.0045, 10)), wrapWhiteMat),
      );
    }

    // Crisp dual white side rocker stripes hugging lower door sills between wheel arches
    for (const side of [-1, 1] as const) {
      bodyGroup.add(
        new THREE.Mesh(
          trackGeo(createSideRockerStripeGeometry(variant, side, -0.82, 0.86, 0.16, 0.25, 0.005, 12)),
          wrapWhiteMat,
        ),
      );
      bodyGroup.add(
        new THREE.Mesh(
          trackGeo(createSideRockerStripeGeometry(variant, side, -0.82, 0.86, 0.09, 0.13, 0.005, 12)),
          wrapWhiteMat,
        ),
      );
    }

    // Muscular painted ducktail spoiler sitting flush on rear deck
    const ducktail = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(1.86, 0.08, 0.26)), paintMat);
    ducktail.position.set(0, 0.87, -2.12);
    ducktail.rotation.x = -0.32;
    bodyGroup.add(ducktail);
  } else if (variant === 'solaris') {
    // GT3 Track Legend: Conforming matte/gloss-black center band + crisp acid-green racing pinstripes
    bodyGroup.add(
      new THREE.Mesh(trackGeo(createBodyStripeGeometry(variant, 0, 0.145, 0.82, 2.26, 0.004, 22)), wrapBlackMat),
    );
    for (const gx of [-0.158, 0.158]) {
      bodyGroup.add(
        new THREE.Mesh(trackGeo(createBodyStripeGeometry(variant, gx, 0.015, 0.82, 2.26, 0.0055, 22)), wrapAccentMat),
      );
    }
    bodyGroup.add(
      new THREE.Mesh(trackGeo(createBodyStripeGeometry(variant, 0, 0.022, 0.82, 2.26, 0.0055, 22)), wrapAccentMat),
    );

    // Curved roof panel continuation
    bodyGroup.add(
      new THREE.Mesh(trackGeo(createRoofStripeGeometry(variant, 0, 0.145, -0.66, 0.20, 0.017, 14)), wrapBlackMat),
    );
    for (const gx of [-0.158, 0.158]) {
      bodyGroup.add(
        new THREE.Mesh(trackGeo(createRoofStripeGeometry(variant, gx, 0.015, -0.66, 0.20, 0.0185, 14)), wrapAccentMat),
      );
    }

    // Rear deck & Kamm tail racing graphic continuation
    bodyGroup.add(
      new THREE.Mesh(trackGeo(createBodyStripeGeometry(variant, 0, 0.145, -2.26, -1.78, 0.004, 10)), wrapBlackMat),
    );
    for (const gx of [-0.158, 0.158]) {
      bodyGroup.add(
        new THREE.Mesh(trackGeo(createBodyStripeGeometry(variant, gx, 0.015, -2.26, -1.78, 0.0055, 10)), wrapAccentMat),
      );
    }

    // Conforming black + acid-green side door rocker stripes tightly wrapped along door sills
    for (const side of [-1, 1] as const) {
      bodyGroup.add(
        new THREE.Mesh(
          trackGeo(createSideRockerStripeGeometry(variant, side, -0.84, 0.88, 0.08, 0.22, 0.005, 14)),
          wrapBlackMat,
        ),
      );
      bodyGroup.add(
        new THREE.Mesh(
          trackGeo(createSideRockerStripeGeometry(variant, side, -0.84, 0.88, 0.22, 0.265, 0.006, 14)),
          wrapAccentMat,
        ),
      );
      // Slim front GT3 bumper dive-plane flic
      const canard = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(0.11, 0.022, 0.28)), carbonMat);
      canard.position.set(side * 0.88, 0.36, 2.02);
      canard.rotation.z = side * 0.22;
      canard.rotation.y = side * -0.18;
      bodyGroup.add(canard);
    }
  } else {
    // Valkyrie Supersport (McLaren): Clean pure orange front bonnet + sleek carbon roof spine & side rocker blades
    bodyGroup.add(
      new THREE.Mesh(trackGeo(createRoofStripeGeometry(variant, 0, 0.105, -0.62, 0.24, 0.017, 14)), wrapBlackMat),
    );
    for (const side of [-1, 1] as const) {
      bodyGroup.add(
        new THREE.Mesh(
          trackGeo(createSideRockerStripeGeometry(variant, side, -0.80, 0.82, 0.10, 0.18, 0.005, 12)),
          wrapBlackMat,
        ),
      );
    }
  }

  if (variant !== 'cobalt') {
    const wingGeo = trackGeo(createAirfoilWingGeometry(wingSpan));
    const wing = new THREE.Mesh(wingGeo, carbonMat);
    wing.position.set(0, wingHeight, wingZ);
    wing.castShadow = opts.castShadow;
    bodyGroup.add(wing);

    const endplateGeo = trackGeo(new THREE.BoxGeometry(0.04, 0.26, 0.52));
    const uprightHeight = variant === 'solaris' ? 0.56 : 0.42;
    const uprightGeo = trackGeo(new THREE.BoxGeometry(0.045, uprightHeight, 0.18));
    for (const side of [-1, 1]) {
      const endplate = new THREE.Mesh(endplateGeo, carbonMat);
      endplate.position.set(side * (wingSpan * 0.5 + 0.02), wingHeight - 0.02, wingZ);
      bodyGroup.add(endplate);

      const endAccent = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(0.046, 0.045, 0.48)), accentMat);
      endAccent.position.set(side * (wingSpan * 0.5 + 0.02), wingHeight + 0.08, wingZ);
      bodyGroup.add(endAccent);

      const upright = new THREE.Mesh(uprightGeo, gunmetalMat);
      upright.position.set(side * 0.45, wingHeight - uprightHeight * 0.5, wingZ + 0.06);
      upright.rotation.x = 0.16;
      bodyGroup.add(upright);
    }
  }

  // 7. Car-Specific Distinct Front Bumpers, Grilles, Air Intakes & Headlights
  const beamGeo = trackGeo(new THREE.ConeGeometry(2.35, 16.0, 14, 1, true));
  beamGeo.translate(0, -8.0, 0);
  beamGeo.rotateX(-Math.PI / 2);
  const headlightBeamMat = trackMat(
    new THREE.MeshBasicMaterial({
      color: 0xfff3d1,
      transparent: true,
      opacity: 0,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
      side: THREE.DoubleSide,
    }),
  );
  const headlightBeams: THREE.Mesh[] = [];

  if (variant === 'rosso') {
    // === CAR 1: VALKYRIE SUPERSPORT (McLaren-inspired: teardrop eye-sockets, diagonal LED blades, sweeping smile mouth) ===
    const lowerSmileCenter = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(0.92, 0.13, 0.14)), grilleMat);
    lowerSmileCenter.position.set(0, 0.255, 2.295);
    bodyGroup.add(lowerSmileCenter);

    const lowerSmileFrame = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(0.96, 0.148, 0.12)), matteChassisMat);
    lowerSmileFrame.position.set(0, 0.255, 2.285);
    bodyGroup.add(lowerSmileFrame);

    // Teardrop McLaren eye-socket outer silhouette
    const eyeShape = new THREE.Shape();
    eyeShape.moveTo(-0.22, -0.045);
    eyeShape.quadraticCurveTo(-0.02, -0.09, 0.22, 0.01);
    eyeShape.quadraticCurveTo(0.26, 0.075, 0.14, 0.095);
    eyeShape.quadraticCurveTo(-0.08, 0.07, -0.22, -0.015);
    eyeShape.closePath();

    const eyeSocketGeo = trackGeo(
      new THREE.ExtrudeGeometry(eyeShape, {
        depth: 0.12,
        bevelEnabled: true,
        bevelThickness: 0.01,
        bevelSize: 0.008,
        bevelSegments: 2,
      }),
    );
    eyeSocketGeo.translate(0, 0, -0.06);

    const bladeDrlGeo = trackGeo(new THREE.BoxGeometry(0.38, 0.024, 0.06));
    const eyeProjGeo = trackGeo(new THREE.CylinderGeometry(0.03, 0.034, 0.055, 14));
    eyeProjGeo.rotateX(Math.PI / 2);

    for (const side of [-1, 1]) {
      const yaw = side * -0.28;
      // Sweeping gloss-black outer bumper mouth wings rising toward headlights
      const wingMouth = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(0.42, 0.125, 0.14)), grilleMat);
      wingMouth.position.set(side * 0.56, 0.295, 2.275);
      wingMouth.rotation.y = yaw;
      wingMouth.rotation.z = side * 0.20;
      bodyGroup.add(wingMouth);

      // Vertical carbon aero vane inside lower corner mouth
      const mouthStrake = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(0.024, 0.12, 0.15)), carbonMat);
      mouthStrake.position.set(side * 0.54, 0.28, 2.295);
      mouthStrake.rotation.y = yaw;
      bodyGroup.add(mouthStrake);

      // Sculpted orange fender cheek fairing wrapping under headlight socket
      const cheekBlade = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(0.28, 0.065, 0.18)), paintMat);
      cheekBlade.position.set(side * 0.67, 0.365, 2.20);
      cheekBlade.rotation.y = yaw;
      cheekBlade.rotation.z = side * 0.20;
      bodyGroup.add(cheekBlade);

      // Deep McLaren teardrop black eye-socket housing seated proud on the sloped nose corner
      const socketGroup = new THREE.Group();
      socketGroup.position.set(side * 0.56, 0.505, 2.215);
      socketGroup.rotation.order = 'YXZ';
      socketGroup.rotation.y = yaw;
      socketGroup.rotation.x = 0.44;
      if (side < 0) socketGroup.scale.x = -1;

      const socket = new THREE.Mesh(eyeSocketGeo, matteChassisMat);
      socketGroup.add(socket);

      // Signature sleek diagonal glowing LED DRL eyebrow blade sweeping upward-outward
      const drlBlade = new THREE.Mesh(bladeDrlGeo, headlightMat);
      drlBlade.position.set(0.01, -0.015, 0.058);
      drlBlade.rotation.z = 0.22;
      socketGroup.add(drlBlade);

      // Dual slim recessed LED projector eyes tucked neatly above DRL blade
      for (const px of [-0.04, 0.075]) {
        const proj = new THREE.Mesh(eyeProjGeo, headlightMat);
        proj.position.set(px, 0.032, 0.048);
        socketGroup.add(proj);
      }

      // Glossy outer lens cover conforming to eye-socket
      const eyeLens = new THREE.Mesh(eyeSocketGeo, lensMat);
      eyeLens.scale.set(0.96, 0.94, 0.4);
      eyeLens.position.z = 0.052;
      socketGroup.add(eyeLens);

      bodyGroup.add(socketGroup);

      const beam = new THREE.Mesh(beamGeo, headlightBeamMat);
      beam.position.set(side * 0.58, 0.50, 2.26);
      beam.rotation.x = 0.06;
      beam.rotation.y = side * -0.05;
      beam.scale.set(1.0, 0.42, 1.0);
      beam.visible = false;
      bodyGroup.add(beam);
      headlightBeams.push(beam);
    }
  } else if (variant === 'cobalt') {
    // === CAR 2: SHELBY GT MUSCLE (Ford Mustang GT500-inspired: massive hexagonal black grille + fierce recessed tri-bar brow headlights) ===
    // Giant trapezoidal/hexagonal Shelby black grille frame & honeycomb mesh
    const hexShape = new THREE.Shape();
    hexShape.moveTo(-0.54, -0.175);
    hexShape.lineTo(-0.60, -0.015);
    hexShape.lineTo(-0.46, 0.155);
    hexShape.lineTo(0.46, 0.155);
    hexShape.lineTo(0.60, -0.015);
    hexShape.lineTo(0.54, -0.175);
    hexShape.closePath();

    const hexBezelGeo = trackGeo(
      new THREE.ExtrudeGeometry(hexShape, {
        depth: 0.11,
        bevelEnabled: true,
        bevelThickness: 0.014,
        bevelSize: 0.012,
        bevelSegments: 2,
      }),
    );
    hexBezelGeo.translate(0, 0, -0.055);

    const grilleBezel = new THREE.Mesh(hexBezelGeo, matteChassisMat);
    grilleBezel.position.set(0, 0.39, 2.295);
    bodyGroup.add(grilleBezel);

    const grilleCore = new THREE.Mesh(hexBezelGeo, grilleMat);
    grilleCore.scale.set(0.94, 0.90, 1.04);
    grilleCore.position.set(0, 0.39, 2.305);
    bodyGroup.add(grilleCore);

    // Bold satin-black horizontal Mustang bumper crash bar bisecting upper & lower grilles
    const centerCrashBar = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(1.16, 0.068, 0.145)), matteChassisMat);
    centerCrashBar.position.set(0, 0.37, 2.315);
    bodyGroup.add(centerCrashBar);

    // Subtle generic brushed-alloy GT grille badge on right side of crash bar
    const grilleBadge = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(0.08, 0.034, 0.022)), alloyMat);
    grilleBadge.position.set(-0.32, 0.45, 2.368);
    bodyGroup.add(grilleBadge);

    const mustHeadGeo = trackGeo(new THREE.BoxGeometry(0.39, 0.115, 0.16));
    const mustProjGeo = trackGeo(new THREE.BoxGeometry(0.068, 0.056, 0.055));
    const triBarGeo = trackGeo(new THREE.BoxGeometry(0.02, 0.072, 0.05));
    const sideIntakeGeo = trackGeo(new THREE.BoxGeometry(0.28, 0.175, 0.12));
    const fogStripGeo = trackGeo(new THREE.BoxGeometry(0.22, 0.024, 0.05));
    const mustLensGeo = trackGeo(new THREE.BoxGeometry(0.38, 0.108, 0.036));

    for (const side of [-1, 1]) {
      const yaw = side * -0.14;
      // Outer trapezoidal lower brake-cooling intakes flanking the main Shelby mouth (proud of z = 2.32 front wall)
      const sideIntake = new THREE.Mesh(sideIntakeGeo, grilleMat);
      sideIntake.position.set(side * 0.74, 0.30, 2.295);
      sideIntake.rotation.y = yaw * 1.25;
      bodyGroup.add(sideIntake);

      const intakeBorder = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(0.31, 0.195, 0.105)), matteChassisMat);
      intakeBorder.position.set(side * 0.74, 0.30, 2.285);
      intakeBorder.rotation.y = yaw * 1.25;
      bodyGroup.add(intakeBorder);

      // Horizontal glowing fog/turn accent blade above outer bumper intake
      const fogStrip = new THREE.Mesh(fogStripGeo, headlightMat);
      fogStrip.position.set(side * 0.74, 0.415, 2.315);
      fogStrip.rotation.y = yaw * 1.25;
      bodyGroup.add(fogStrip);

      // Fierce deep-set horizontal brow Mustang headlamp housing tucked cleanly under hood overhang
      const headGroup = new THREE.Group();
      headGroup.position.set(side * 0.71, 0.565, 2.285);
      headGroup.rotation.y = yaw;
      headGroup.rotation.x = 0.06;

      const housing = new THREE.Mesh(mustHeadGeo, matteChassisMat);
      headGroup.add(housing);

      // Dual sharp Mustang LED projectors on outer side
      for (const px of [0.05, 0.13]) {
        const proj = new THREE.Mesh(mustProjGeo, headlightMat);
        proj.position.set(side * px, 0.0, 0.064);
        headGroup.add(proj);
      }

      // Signature triple slanted glowing Mustang tri-bar DRL fins on inner side (/// and \\\)
      for (let b = 0; b < 3; b++) {
        const bar = new THREE.Mesh(triBarGeo, headlightMat);
        bar.position.set(side * (-0.035 - b * 0.044), -0.005, 0.068);
        bar.rotation.z = side * -0.26;
        headGroup.add(bar);
      }

      const lens = new THREE.Mesh(mustLensGeo, lensMat);
      lens.position.z = 0.086;
      headGroup.add(lens);

      bodyGroup.add(headGroup);

      const beam = new THREE.Mesh(beamGeo, headlightBeamMat);
      beam.position.set(side * 0.70, 0.56, 2.33);
      beam.rotation.x = 0.06;
      beam.rotation.y = side * -0.04;
      beam.scale.set(1.0, 0.42, 1.0);
      beam.visible = false;
      bodyGroup.add(beam);
      headlightBeams.push(beam);
    }
  } else {
    // === CAR 3: GT3 TRACK LEGEND (Porsche 911 GT3 RS-inspired: high tilted oval fender headlights w/ quad-dot DRL + smooth nose + 3 lower track intakes w/ green trim) ===
    // Central wide GT3 lower radiator intake + acid-green aero U-trim frame
    const centerIntakeFrame = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(0.84, 0.175, 0.12)), matteChassisMat);
    centerIntakeFrame.position.set(0, 0.285, 2.29);
    bodyGroup.add(centerIntakeFrame);

    const centerIntakeMesh = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(0.78, 0.145, 0.135)), grilleMat);
    centerIntakeMesh.position.set(0, 0.285, 2.30);
    bodyGroup.add(centerIntakeMesh);

    // Acid-green top & side framing accent around central GT3 radiator intake
    const centerGreenBar = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(0.86, 0.022, 0.14)), wrapAccentMat);
    centerGreenBar.position.set(0, 0.375, 2.295);
    bodyGroup.add(centerGreenBar);

    const podBezelGeo = trackGeo(new THREE.CylinderGeometry(0.145, 0.158, 0.11, 24));
    podBezelGeo.rotateX(Math.PI / 2);
    const podRingGeo = trackGeo(new THREE.TorusGeometry(0.132, 0.015, 10, 24));
    const mainBiLedGeo = trackGeo(new THREE.CylinderGeometry(0.052, 0.056, 0.06, 18));
    mainBiLedGeo.rotateX(Math.PI / 2);
    const mainShroudGeo = trackGeo(new THREE.TorusGeometry(0.056, 0.009, 8, 18));
    const quadDotGeo = trackGeo(new THREE.SphereGeometry(0.014, 10, 8));
    const ovalDomeGeo = trackGeo(new THREE.SphereGeometry(0.136, 18, 12, 0, Math.PI * 2, 0, Math.PI * 0.5));
    ovalDomeGeo.rotateX(Math.PI / 2);
    ovalDomeGeo.scale(1.0, 1.0, 0.42);

    const outerIntakeGeo = trackGeo(new THREE.BoxGeometry(0.36, 0.15, 0.12));
    const bumperDrlGeo = trackGeo(new THREE.BoxGeometry(0.28, 0.022, 0.065));

    for (const side of [-1, 1]) {
      const yaw = side * -0.22;
      // Flared outer brake-cooling intake + horizontal slim LED indicator strip above it (proud of z = 2.32 front wall)
      const outerIntake = new THREE.Mesh(outerIntakeGeo, grilleMat);
      outerIntake.position.set(side * 0.62, 0.285, 2.275);
      outerIntake.rotation.y = yaw;
      bodyGroup.add(outerIntake);

      const outerFrame = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(0.39, 0.17, 0.105)), matteChassisMat);
      outerFrame.position.set(side * 0.62, 0.285, 2.265);
      outerFrame.rotation.y = yaw;
      bodyGroup.add(outerFrame);

      const outerGreenStrut = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(0.022, 0.16, 0.13)), wrapAccentMat);
      outerGreenStrut.position.set(side * 0.44, 0.285, 2.295);
      outerGreenStrut.rotation.z = side * -0.14;
      bodyGroup.add(outerGreenStrut);

      const bumperDrl = new THREE.Mesh(bumperDrlGeo, headlightMat);
      bumperDrl.position.set(side * 0.62, 0.39, 2.29);
      bumperDrl.rotation.y = yaw;
      bodyGroup.add(bumperDrl);

      // Iconic high fender-mounted tilted oval Porsche headlight pod with quad-dot LED DRL
      const podGroup = new THREE.Group();
      podGroup.position.set(side * 0.57, 0.715, 1.96);
      podGroup.rotation.order = 'YXZ';
      podGroup.rotation.y = side * -0.14;
      podGroup.rotation.x = 0.44; // Flush & proud along sloped Porsche front fender
      podGroup.rotation.z = side * -0.16;
      podGroup.scale.set(0.88, 1.18, 1.0); // Classic elongated Porsche oval shape

      const podHousing = new THREE.Mesh(podBezelGeo, matteChassisMat);
      podGroup.add(podHousing);

      const podRim = new THREE.Mesh(podRingGeo, alloyMat);
      podRim.position.z = 0.048;
      podGroup.add(podRim);

      const mainProj = new THREE.Mesh(mainBiLedGeo, headlightMat);
      mainProj.position.z = 0.036;
      podGroup.add(mainProj);

      const mainShroud = new THREE.Mesh(mainShroudGeo, alloyMat);
      mainShroud.position.z = 0.06;
      podGroup.add(mainShroud);

      // Signature Porsche 4-point quad-dot LED daytime running lights
      for (const [dx, dy] of [
        [-0.088, 0.056],
        [0.088, 0.056],
        [-0.088, -0.056],
        [0.088, -0.056],
      ]) {
        const dot = new THREE.Mesh(quadDotGeo, headlightMat);
        dot.position.set(dx, dy, 0.058);
        podGroup.add(dot);
      }

      const domeLens = new THREE.Mesh(ovalDomeGeo, lensMat);
      domeLens.position.z = 0.048;
      podGroup.add(domeLens);

      bodyGroup.add(podGroup);

      const beam = new THREE.Mesh(beamGeo, headlightBeamMat);
      beam.position.set(side * 0.57, 0.65, 2.12);
      beam.rotation.x = 0.08;
      beam.rotation.y = side * -0.04;
      beam.scale.set(1.0, 0.42, 1.0);
      beam.visible = false;
      bodyGroup.add(beam);
      headlightBeams.push(beam);
    }
  }

  // 8. Rear Fascia: Smoked Taillight Housing, Segmented LED Blades, Reverse Accents, Third Brake Lamp & 6-Fin Diffuser
  const rearCavity = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(1.72, 0.23, 0.12)), matteChassisMat);
  rearCavity.position.set(0, 0.62, -2.24);
  bodyGroup.add(rearCavity);

  const centerTailBlade = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(1.56, 0.022, 0.05)), runningLightMat);
  centerTailBlade.position.set(0, 0.68, -2.285);
  bodyGroup.add(centerTailBlade);

  const tailClusterRunningGeo = trackGeo(new THREE.BoxGeometry(0.46, 0.032, 0.055));
  const tailClusterBrakeGeo = trackGeo(new THREE.BoxGeometry(0.38, 0.048, 0.06));
  const reverseBarGeo = trackGeo(new THREE.BoxGeometry(0.18, 0.018, 0.058));
  const tailLensGeo = trackGeo(new THREE.BoxGeometry(0.52, 0.15, 0.038));
  const rearVentGeo = trackGeo(new THREE.BoxGeometry(0.3, 0.12, 0.08));

  for (const side of [-1, 1]) {
    const runBlade = new THREE.Mesh(tailClusterRunningGeo, runningLightMat);
    runBlade.position.set(side * 0.58, 0.60, -2.28);
    runBlade.rotation.y = side * 0.12;
    bodyGroup.add(runBlade);

    const brakePod = new THREE.Mesh(tailClusterBrakeGeo, brakeLightMat);
    brakePod.position.set(side * 0.59, 0.642, -2.284);
    brakePod.rotation.y = side * 0.12;
    bodyGroup.add(brakePod);

    const revStrip = new THREE.Mesh(reverseBarGeo, reverseLightMat);
    revStrip.position.set(side * 0.51, 0.575, -2.284);
    revStrip.rotation.y = side * 0.12;
    bodyGroup.add(revStrip);

    const tLens = new THREE.Mesh(tailLensGeo, lensMat);
    tLens.position.set(side * 0.58, 0.63, -2.298);
    tLens.rotation.y = side * 0.12;
    bodyGroup.add(tLens);

    const rearVent = new THREE.Mesh(rearVentGeo, grilleMat);
    rearVent.position.set(side * 0.68, 0.42, -2.23);
    rearVent.rotation.y = side * 0.18;
    bodyGroup.add(rearVent);
  }

  const highBrakeLamp = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(0.46, 0.025, 0.05)), brakeLightMat);
  highBrakeLamp.position.set(0, 0.78, -2.24);
  bodyGroup.add(highBrakeLamp);

  const diffuser = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(1.56, 0.18, 0.28)), carbonMat);
  diffuser.position.set(0, 0.24, -2.18);
  bodyGroup.add(diffuser);

  const finGeo = trackGeo(new THREE.BoxGeometry(0.032, 0.21, 0.36));
  for (const fx of [-0.66, -0.44, -0.22, 0.22, 0.44, 0.66]) {
    const fin = new THREE.Mesh(finGeo, carbonMat);
    fin.position.set(fx, 0.24, -2.19);
    bodyGroup.add(fin);
  }

  const rainLight = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(0.13, 0.075, 0.08)), brakeLightMat);
  rainLight.position.set(0, 0.28, -2.32);
  bodyGroup.add(rainLight);

  // 9. Quad Beveled Titanium Exhaust Tips + Dynamic Nitro Flame Cones
  const exhaustOuterGeo = trackGeo(new THREE.CylinderGeometry(0.066, 0.062, 0.22, 16));
  exhaustOuterGeo.rotateX(Math.PI / 2);
  const exhaustInnerGeo = trackGeo(new THREE.CylinderGeometry(0.048, 0.048, 0.24, 12));
  exhaustInnerGeo.rotateX(Math.PI / 2);

  const flameGeo = trackGeo(new THREE.ConeGeometry(0.09, 0.8, 10));
  flameGeo.rotateX(-Math.PI / 2);
  const flameMat = trackMat(
    new THREE.MeshBasicMaterial({
      color: 0x38bdf8,
      transparent: true,
      opacity: 0.92,
    }),
  );

  const nitroFlames: THREE.Mesh[] = [];
  for (const side of [-1, 1]) {
    for (const pairOff of [-0.082, 0.082]) {
      const tip = new THREE.Mesh(exhaustOuterGeo, alloyMat);
      tip.position.set(side * 0.42 + pairOff, 0.26, -2.28);
      bodyGroup.add(tip);

      const bore = new THREE.Mesh(exhaustInnerGeo, matteChassisMat);
      bore.position.set(side * 0.42 + pairOff, 0.26, -2.29);
      bodyGroup.add(bore);
    }

    const flame = new THREE.Mesh(flameGeo, flameMat);
    flame.position.set(side * 0.42, 0.26, -2.72);
    flame.visible = false;
    bodyGroup.add(flame);
    nitroFlames.push(flame);
  }

  // 10. Four Realistic Staggered Multi-Piece Forged Alloy Wheels, Semi-Slick Tires & Brembo Brakes (preserved)
  const frontRadius = 0.355;
  const frontWidth = 0.28;
  const rearRadius = 0.378;
  const rearWidth = 0.33;

  const frontTireGeo = trackGeo(createLatheTireGeometry(frontRadius, frontWidth));
  const rearTireGeo = trackGeo(createLatheTireGeometry(rearRadius, rearWidth));

  const barrelFrontGeo = trackGeo(new THREE.CylinderGeometry(0.24, 0.24, frontWidth * 0.84, 24, 1, true));
  barrelFrontGeo.rotateZ(Math.PI / 2);
  const barrelRearGeo = trackGeo(new THREE.CylinderGeometry(0.254, 0.254, rearWidth * 0.84, 24, 1, true));
  barrelRearGeo.rotateZ(Math.PI / 2);

  const frontLipGeo = trackGeo(new THREE.TorusGeometry(0.236, 0.015, 10, 28));
  frontLipGeo.rotateY(Math.PI / 2);
  const rearLipGeo = trackGeo(new THREE.TorusGeometry(0.25, 0.016, 10, 28));
  rearLipGeo.rotateY(Math.PI / 2);

  const frontRotorGeo = trackGeo(new THREE.CylinderGeometry(0.205, 0.205, 0.032, 24));
  frontRotorGeo.rotateZ(Math.PI / 2);
  const rearRotorGeo = trackGeo(new THREE.CylinderGeometry(0.215, 0.215, 0.034, 24));
  rearRotorGeo.rotateZ(Math.PI / 2);

  const frontSpokeGeo = trackGeo(createForgedYSpokeGeometry(0.232));
  const rearSpokeGeo = trackGeo(createForgedYSpokeGeometry(0.246));

  const hubGeo = trackGeo(new THREE.CylinderGeometry(0.048, 0.058, 0.075, 14));
  hubGeo.rotateZ(Math.PI / 2);
  const lugGeo = trackGeo(new THREE.CylinderGeometry(0.011, 0.011, 0.045, 6));
  lugGeo.rotateZ(Math.PI / 2);
  const caliperGeo = trackGeo(new THREE.BoxGeometry(0.11, 0.2, 0.115));

  const frontLeftSteer = new THREE.Group();
  const frontRightSteer = new THREE.Group();
  const wheelMeshes: THREE.Group[] = [];

  const wheelPositions: Array<{ x: number; z: number; isFront: boolean; isLeft: boolean }> = [
    { x: -0.92, z: 1.44, isFront: true, isLeft: true },
    { x: 0.92, z: 1.44, isFront: true, isLeft: false },
    { x: -0.945, z: -1.38, isFront: false, isLeft: true },
    { x: 0.945, z: -1.38, isFront: false, isLeft: false },
  ];

  for (const wp of wheelPositions) {
    const radius = wp.isFront ? frontRadius : rearRadius;
    const width = wp.isFront ? frontWidth : rearWidth;
    const outerSign = wp.isLeft ? -1 : 1;

    const steerGroup = wp.isFront ? (wp.isLeft ? frontLeftSteer : frontRightSteer) : new THREE.Group();
    steerGroup.position.set(wp.x, radius, wp.z);

    const caliper = new THREE.Mesh(caliperGeo, accentMat);
    caliper.position.set(-outerSign * 0.025, 0.055, -0.145);
    steerGroup.add(caliper);

    const spinGroup = new THREE.Group();

    const tire = new THREE.Mesh(wp.isFront ? frontTireGeo : rearTireGeo, tireMat);
    tire.castShadow = opts.castShadow;
    spinGroup.add(tire);

    const barrel = new THREE.Mesh(wp.isFront ? barrelFrontGeo : barrelRearGeo, gunmetalMat);
    spinGroup.add(barrel);

    const lipRing = new THREE.Mesh(wp.isFront ? frontLipGeo : rearLipGeo, alloyMat);
    lipRing.position.x = outerSign * (width * 0.42);
    spinGroup.add(lipRing);

    const rotor = new THREE.Mesh(wp.isFront ? frontRotorGeo : rearRotorGeo, rotorMat);
    rotor.position.x = -outerSign * 0.02;
    spinGroup.add(rotor);

    const faceX = outerSign * (width * 0.31);
    const spokeGeo = wp.isFront ? frontSpokeGeo : rearSpokeGeo;
    for (let s = 0; s < 5; s++) {
      const ang = (s / 5) * Math.PI * 2;
      const spoke = new THREE.Mesh(spokeGeo, alloyMat);
      spoke.position.set(faceX, 0, 0);
      spoke.rotation.x = ang;
      spinGroup.add(spoke);

      const lug = new THREE.Mesh(lugGeo, gunmetalMat);
      const lugAng = ang + Math.PI / 5;
      lug.position.set(faceX + outerSign * 0.022, Math.cos(lugAng) * 0.046, Math.sin(lugAng) * 0.046);
      spinGroup.add(lug);
    }

    const hub = new THREE.Mesh(hubGeo, accentMat);
    hub.position.x = faceX + outerSign * 0.012;
    spinGroup.add(hub);

    steerGroup.add(spinGroup);
    root.add(steerGroup);
    wheelMeshes.push(spinGroup);
  }

  return {
    root,
    bodyGroup,
    frontLeftSteer,
    frontRightSteer,
    wheelMeshes,
    headlightMat,
    headlightBeamMat,
    headlightBeams,
    runningLightMat,
    brakeLightMat,
    nitroFlames,
    dispose: () => {
      for (const item of disposables) {
        item.dispose();
      }
    },
  };
}
