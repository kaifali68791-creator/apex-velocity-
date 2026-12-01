import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { GeoReg, MatReg, TrackSample } from './trackShared';
import { ProceduralTextureSet } from './textures';

export type BrandType = 'instagram' | 'linkedin' | 'kaif';
export type BillboardType = 'large' | 'medium' | 'barrier' | 'gantry';

export interface BrandingPlacementSpec {
  frac: number;
  lat: number;
  brand: BrandType;
  type: BillboardType;
  yawOffset?: number;
}

export interface TrackBrandingOptions {
  mapId: 'valley' | 'mountain' | 'coastal';
  group: THREE.Group;
  samples: TrackSample[];
  totalLength: number;
  roadWidth: number;
  sampleTerrainInfo: (x: number, z: number) => { y: number; minDist: number; roadY: number };
  textures: ProceduralTextureSet;
  castShadow: boolean;
  trackGeo: GeoReg;
  trackMat: MatReg;
}

/**
 * Procedural helper to build a connecting cylinder strut between two 3D points
 */
function makeStrut(p1: THREE.Vector3, p2: THREE.Vector3, radius: number, segs = 6): THREE.BufferGeometry {
  const dir = new THREE.Vector3().subVectors(p2, p1);
  const len = dir.length();
  const g = new THREE.CylinderGeometry(radius, radius, len, segs);
  const mid = new THREE.Vector3().addVectors(p1, p2).multiplyScalar(0.5);
  const quat = new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 1, 0), dir.normalize());
  const mat4 = new THREE.Matrix4().compose(mid, quat, new THREE.Vector3(1, 1, 1));
  g.applyMatrix4(mat4);
  return g;
}

/**
 * Builds realistic, professionally sponsored billboards, overhead gantries, and trackside
 * sponsor barriers for Instagram (@kaifa1i), LinkedIn (kaifa1i), and KAIF GAMES.
 */
export function buildTrackBranding(opts: TrackBrandingOptions) {
  const {
    mapId,
    group,
    samples,
    totalLength,
    sampleTerrainInfo,
    textures,
    castShadow,
    trackGeo,
    trackMat,
  } = opts;

  const sampleCount = samples.length;

  // 1. Shared Materials
  const igBoardMat = trackMat(
    new THREE.MeshStandardMaterial({
      map: textures.instagramBoardMap,
      emissive: 0xffffff,
      emissiveMap: textures.instagramBoardMap,
      emissiveIntensity: 0.18,
      roughness: 0.28,
      metalness: 0.1,
    }),
  );

  const igBannerMat = trackMat(
    new THREE.MeshStandardMaterial({
      map: textures.instagramBannerMap,
      emissive: 0xffffff,
      emissiveMap: textures.instagramBannerMap,
      emissiveIntensity: 0.18,
      roughness: 0.28,
      metalness: 0.1,
    }),
  );

  const liBoardMat = trackMat(
    new THREE.MeshStandardMaterial({
      map: textures.linkedinBoardMap,
      emissive: 0xffffff,
      emissiveMap: textures.linkedinBoardMap,
      emissiveIntensity: 0.18,
      roughness: 0.28,
      metalness: 0.1,
    }),
  );

  const liBannerMat = trackMat(
    new THREE.MeshStandardMaterial({
      map: textures.linkedinBannerMap,
      emissive: 0xffffff,
      emissiveMap: textures.linkedinBannerMap,
      emissiveIntensity: 0.18,
      roughness: 0.28,
      metalness: 0.1,
    }),
  );

  const kgBoardMat = trackMat(
    new THREE.MeshStandardMaterial({
      map: textures.kaifGamesBoardMap,
      emissive: 0xffffff,
      emissiveMap: textures.kaifGamesBoardMap,
      emissiveIntensity: 0.22,
      roughness: 0.28,
      metalness: 0.15,
    }),
  );

  const kgBannerMat = trackMat(
    new THREE.MeshStandardMaterial({
      map: textures.kaifGamesBannerMap,
      emissive: 0xffffff,
      emissiveMap: textures.kaifGamesBannerMap,
      emissiveIntensity: 0.22,
      roughness: 0.28,
      metalness: 0.15,
    }),
  );

  const frameDarkMat = trackMat(
    new THREE.MeshStandardMaterial({
      color: 0x1e293b,
      roughness: 0.44,
      metalness: 0.82,
    }),
  );

  const steelGalvMat = trackMat(
    new THREE.MeshStandardMaterial({
      color: 0x94a3b8,
      roughness: 0.36,
      metalness: 0.88,
    }),
  );

  const concreteMat = trackMat(
    new THREE.MeshStandardMaterial({
      map: textures.stoneNoiseMap,
      color: 0x9ca3af,
      roughness: 0.92,
      metalness: 0.04,
    }),
  );

  const lampMat = trackMat(
    new THREE.MeshStandardMaterial({
      color: 0xfffbeb,
      emissive: 0xfff4cc,
      emissiveIntensity: 0.5,
      roughness: 0.2,
    }),
  );

  const signBackMat = trackMat(
    new THREE.MeshStandardMaterial({
      color: 0x334155,
      roughness: 0.55,
      metalness: 0.65,
    }),
  );

  const getFaceMat = (brand: BrandType, isBanner: boolean): THREE.Material => {
    if (brand === 'instagram') return isBanner ? igBannerMat : igBoardMat;
    if (brand === 'linkedin') return isBanner ? liBannerMat : liBoardMat;
    return isBanner ? kgBannerMat : kgBoardMat;
  };

  // 2. Map-Specific Placement Schedules
  const valleyPlacements: BrandingPlacementSpec[] = [
    { frac: 0.04, lat: 14.5, brand: 'kaif', type: 'large' },
    { frac: 0.08, lat: -13.5, brand: 'instagram', type: 'medium' },
    { frac: 0.14, lat: 10.8, brand: 'linkedin', type: 'barrier' },
    { frac: 0.16, lat: 10.8, brand: 'instagram', type: 'barrier' },
    { frac: 0.23, lat: -15.0, brand: 'linkedin', type: 'large' },
    { frac: 0.29, lat: 13.5, brand: 'kaif', type: 'medium' },
    { frac: 0.36, lat: -15.5, brand: 'instagram', type: 'large' },
    { frac: 0.41, lat: 10.8, brand: 'linkedin', type: 'barrier' },
    { frac: 0.48, lat: 0, brand: 'instagram', type: 'gantry' },
    { frac: 0.55, lat: 14.8, brand: 'linkedin', type: 'large' },
    { frac: 0.63, lat: -13.5, brand: 'kaif', type: 'medium' },
    { frac: 0.69, lat: -10.8, brand: 'instagram', type: 'barrier' },
    { frac: 0.76, lat: 15.0, brand: 'instagram', type: 'large' },
    { frac: 0.83, lat: -13.5, brand: 'linkedin', type: 'medium' },
    { frac: 0.89, lat: 10.8, brand: 'kaif', type: 'barrier' },
    { frac: 0.95, lat: -14.5, brand: 'kaif', type: 'large' },
  ];

  const mountainPlacements: BrandingPlacementSpec[] = [
    { frac: 0.05, lat: 14.8, brand: 'instagram', type: 'large' },
    { frac: 0.10, lat: -10.8, brand: 'linkedin', type: 'barrier' },
    { frac: 0.16, lat: 13.8, brand: 'kaif', type: 'medium' },
    { frac: 0.21, lat: -15.2, brand: 'linkedin', type: 'large' },
    { frac: 0.35, lat: 14.8, brand: 'instagram', type: 'large' },
    { frac: 0.41, lat: -13.5, brand: 'kaif', type: 'medium' },
    { frac: 0.46, lat: 10.8, brand: 'linkedin', type: 'barrier' },
    { frac: 0.50, lat: -15.0, brand: 'instagram', type: 'large' },
    { frac: 0.64, lat: 15.5, brand: 'linkedin', type: 'large' },
    { frac: 0.70, lat: -10.8, brand: 'kaif', type: 'barrier' },
    { frac: 0.75, lat: 0, brand: 'kaif', type: 'gantry' },
    { frac: 0.81, lat: -13.8, brand: 'instagram', type: 'medium' },
    { frac: 0.87, lat: 15.0, brand: 'linkedin', type: 'large' },
    { frac: 0.93, lat: 10.8, brand: 'instagram', type: 'barrier' },
    { frac: 0.97, lat: -14.8, brand: 'kaif', type: 'large' },
  ];

  const coastalPlacements: BrandingPlacementSpec[] = [
    { frac: 0.05, lat: 14.8, brand: 'linkedin', type: 'large' },
    { frac: 0.09, lat: -10.8, brand: 'instagram', type: 'barrier' },
    { frac: 0.15, lat: 14.0, brand: 'kaif', type: 'medium' },
    { frac: 0.23, lat: -15.5, brand: 'instagram', type: 'large' },
    { frac: 0.31, lat: 10.8, brand: 'linkedin', type: 'barrier' },
    { frac: 0.39, lat: 0, brand: 'linkedin', type: 'gantry' },
    { frac: 0.45, lat: 15.8, brand: 'kaif', type: 'large' },
    { frac: 0.51, lat: -15.0, brand: 'instagram', type: 'large' },
    { frac: 0.57, lat: 13.8, brand: 'linkedin', type: 'medium' },
    { frac: 0.64, lat: -10.8, brand: 'kaif', type: 'barrier' },
    { frac: 0.72, lat: 15.2, brand: 'instagram', type: 'large' },
    { frac: 0.79, lat: -13.8, brand: 'kaif', type: 'medium' },
    { frac: 0.85, lat: 10.8, brand: 'instagram', type: 'barrier' },
    { frac: 0.90, lat: -15.0, brand: 'linkedin', type: 'large' },
    { frac: 0.96, lat: 14.5, brand: 'kaif', type: 'large' },
  ];

  const placements =
    mapId === 'valley' ? valleyPlacements : mapId === 'mountain' ? mountainPlacements : coastalPlacements;

  // 3. Procedural Billboard Builders
  for (const spec of placements) {
    const sDist = spec.frac * totalLength;
    const smpIdx = Math.floor((sDist / totalLength) * sampleCount) % sampleCount;
    const smp = samples[smpIdx];

    // Gantry special handling
    if (spec.type === 'gantry') {
      const gantryGroup = new THREE.Group();
      gantryGroup.position.copy(smp.point);
      gantryGroup.rotation.y = Math.atan2(-smp.tangent.x, -smp.tangent.z);

      const spanW = 25.0;
      const clearH = 7.6;
      const boardW = 11.2;
      const boardH = 2.6;

      const trussParts: THREE.BufferGeometry[] = [];
      const footParts: THREE.BufferGeometry[] = [];
      const darkParts: THREE.BufferGeometry[] = [];
      const lampParts: THREE.BufferGeometry[] = [];

      for (const colX of [-spanW * 0.5, spanW * 0.5]) {
        const ped = new THREE.CylinderGeometry(0.65, 0.78, 1.2, 10);
        ped.translate(colX, 0.35, 0);
        footParts.push(ped);

        const col = new THREE.CylinderGeometry(0.3, 0.34, clearH + 1.8, 12);
        col.translate(colX, (clearH + 1.8) * 0.5, 0);
        trussParts.push(col);

        const cap = new THREE.CylinderGeometry(0.38, 0.38, 0.16, 12);
        cap.translate(colX, clearH + 1.85, 0);
        trussParts.push(cap);
      }

      // Horizontal cross chords
      for (const cy of [clearH - 0.4, clearH + 1.6]) {
        for (const cz of [-0.3, 0.3]) {
          const chord = new THREE.CylinderGeometry(0.1, 0.1, spanW, 8);
          chord.rotateZ(Math.PI / 2);
          chord.translate(0, cy, cz);
          trussParts.push(chord);
        }
      }

      // Diagonal web struts
      const bays = 10;
      const stepX = spanW / bays;
      for (let b = 0; b < bays; b++) {
        const x0 = -spanW * 0.5 + b * stepX;
        const x1 = x0 + stepX;
        trussParts.push(makeStrut(new THREE.Vector3(x0, clearH - 0.4, 0), new THREE.Vector3(x1, clearH + 1.6, 0), 0.045));
        trussParts.push(makeStrut(new THREE.Vector3(x1, clearH - 0.4, 0), new THREE.Vector3(x0, clearH + 1.6, 0), 0.045));
      }

      // Border framing
      const frameTop = new THREE.BoxGeometry(boardW + 0.22, 0.14, 0.25);
      frameTop.translate(0, clearH + boardH * 0.5 + 0.05, 0.35);
      const frameBot = new THREE.BoxGeometry(boardW + 0.22, 0.14, 0.25);
      frameBot.translate(0, clearH - boardH * 0.5 - 0.05, 0.35);
      darkParts.push(frameTop, frameBot);

      // Spotlights
      for (const lx of [-3.8, -1.2, 1.2, 3.8]) {
        const hood = new THREE.BoxGeometry(0.72, 0.12, 0.24);
        hood.translate(lx, clearH - boardH * 0.5 - 0.08, 0.72);
        darkParts.push(hood);

        const bulb = new THREE.BoxGeometry(0.62, 0.04, 0.16);
        bulb.translate(lx, clearH - boardH * 0.5 - 0.02, 0.7);
        lampParts.push(bulb);
      }

      const mergedTruss = trackGeo(mergeGeometries(trussParts, false));
      trussParts.forEach((g) => g.dispose());
      const mergedFoot = trackGeo(mergeGeometries(footParts, false));
      footParts.forEach((g) => g.dispose());
      const mergedDark = trackGeo(mergeGeometries(darkParts, false));
      darkParts.forEach((g) => g.dispose());
      const mergedLamp = trackGeo(mergeGeometries(lampParts, false));
      lampParts.forEach((g) => g.dispose());

      const trussMesh = new THREE.Mesh(mergedTruss, steelGalvMat);
      trussMesh.castShadow = castShadow;
      trussMesh.receiveShadow = true;

      const footMesh = new THREE.Mesh(mergedFoot, concreteMat);
      footMesh.castShadow = castShadow;
      footMesh.receiveShadow = true;

      const darkMesh = new THREE.Mesh(mergedDark, frameDarkMat);
      darkMesh.castShadow = castShadow;

      const lampMesh = new THREE.Mesh(mergedLamp, lampMat);

      const bannerMat = getFaceMat(spec.brand, true);
      const boardGeo = trackGeo(new THREE.BoxGeometry(boardW, boardH, 0.18));
      const boardMesh = new THREE.Mesh(boardGeo, [
        signBackMat,
        signBackMat,
        signBackMat,
        signBackMat,
        bannerMat,
        signBackMat,
      ]);
      boardMesh.position.set(0, clearH, 0.35);
      boardMesh.castShadow = castShadow;
      boardMesh.receiveShadow = true;

      gantryGroup.add(trussMesh, footMesh, darkMesh, lampMesh, boardMesh);
      group.add(gantryGroup);
      continue;
    }

    // Roadside / Hillside placement position
    const worldPos = smp.point.clone().addScaledVector(smp.right, spec.lat);
    const terr = sampleTerrainInfo(worldPos.x, worldPos.z);
    const groundY = Math.max(smp.point.y, terr.y);

    const bGroup = new THREE.Group();
    bGroup.position.set(worldPos.x, groundY, worldPos.z);

    // Orient facing oncoming car traffic with slight inward angle toward road center
    const inwardBias = spec.lat > 0 ? 0.18 : -0.18;
    const baseYaw = Math.atan2(-smp.tangent.x, -smp.tangent.z) + inwardBias + (spec.yawOffset ?? 0);
    bGroup.rotation.y = baseYaw;

    if (spec.type === 'large') {
      // Flagship High-Rise Highway / Hillside Billboard (7.8m x 4.0m on steel mast)
      const bWidth = 7.8;
      const bHeight = 4.0;
      const mastHeight = 6.2;
      const centerY = mastHeight + bHeight * 0.5 - 0.2;

      const partsSteel: THREE.BufferGeometry[] = [];
      const partsDark: THREE.BufferGeometry[] = [];
      const partsConc: THREE.BufferGeometry[] = [];
      const partsLamp: THREE.BufferGeometry[] = [];

      // Heavy concrete footing block
      const foot = new THREE.BoxGeometry(2.0, 1.0, 2.0);
      foot.translate(0, 0.45, 0);
      partsConc.push(foot);

      // Steel mast column + flange + base gussets
      const flange = new THREE.CylinderGeometry(0.72, 0.72, 0.16, 12);
      flange.translate(0, 0.98, 0);
      partsSteel.push(flange);

      const mast = new THREE.CylinderGeometry(0.38, 0.42, mastHeight, 14);
      mast.translate(0, mastHeight * 0.5 + 0.9, 0);
      partsSteel.push(mast);

      // Rear A-frame bracing struts
      for (const side of [-1, 1]) {
        const p1 = new THREE.Vector3(0, mastHeight * 0.7, -0.2);
        const p2 = new THREE.Vector3(side * (bWidth * 0.35), centerY + bHeight * 0.25, -0.35);
        partsSteel.push(makeStrut(p1, p2, 0.065));

        const p3 = new THREE.Vector3(side * (bWidth * 0.35), centerY - bHeight * 0.3, -0.35);
        partsSteel.push(makeStrut(p1, p3, 0.065));
      }

      // Outer frame border around billboard
      const topFrame = new THREE.BoxGeometry(bWidth + 0.24, 0.16, 0.26);
      topFrame.translate(0, centerY + bHeight * 0.5 + 0.08, 0);
      const botFrame = new THREE.BoxGeometry(bWidth + 0.24, 0.16, 0.26);
      botFrame.translate(0, centerY - bHeight * 0.5 - 0.08, 0);
      const leftFrame = new THREE.BoxGeometry(0.16, bHeight + 0.24, 0.26);
      leftFrame.translate(-bWidth * 0.5 - 0.08, centerY, 0);
      const rightFrame = new THREE.BoxGeometry(0.16, bHeight + 0.24, 0.26);
      rightFrame.translate(bWidth * 0.5 + 0.08, centerY, 0);
      partsDark.push(topFrame, botFrame, leftFrame, rightFrame);

      // Walkway grating catwalk along bottom of board
      const catwalk = new THREE.BoxGeometry(bWidth + 0.4, 0.08, 0.65);
      catwalk.translate(0, centerY - bHeight * 0.5 - 0.2, 0.32);
      partsSteel.push(catwalk);

      const rail = new THREE.BoxGeometry(bWidth + 0.4, 0.06, 0.06);
      rail.translate(0, centerY - bHeight * 0.5 + 0.28, 0.64);
      partsSteel.push(rail);

      // Top floodlight arms & fixture heads
      for (const lx of [-2.7, -0.9, 0.9, 2.7]) {
        const arm = new THREE.BoxGeometry(0.07, 0.07, 0.85);
        arm.translate(lx, centerY + bHeight * 0.5 + 0.18, 0.42);
        partsDark.push(arm);

        const hood = new THREE.BoxGeometry(0.68, 0.14, 0.26);
        hood.translate(lx, centerY + bHeight * 0.5 + 0.12, 0.84);
        hood.rotateX(0.24);
        partsDark.push(hood);

        const bulb = new THREE.BoxGeometry(0.58, 0.04, 0.18);
        bulb.translate(lx, centerY + bHeight * 0.5 + 0.05, 0.82);
        bulb.rotateX(0.24);
        partsLamp.push(bulb);
      }

      const mergedSteel = trackGeo(mergeGeometries(partsSteel, false));
      partsSteel.forEach((g) => g.dispose());
      const mergedDark = trackGeo(mergeGeometries(partsDark, false));
      partsDark.forEach((g) => g.dispose());
      const mergedConc = trackGeo(mergeGeometries(partsConc, false));
      partsConc.forEach((g) => g.dispose());
      const mergedLamp = trackGeo(mergeGeometries(partsLamp, false));
      partsLamp.forEach((g) => g.dispose());

      const mSteel = new THREE.Mesh(mergedSteel, steelGalvMat);
      mSteel.castShadow = castShadow;
      mSteel.receiveShadow = true;
      const mDark = new THREE.Mesh(mergedDark, frameDarkMat);
      mDark.castShadow = castShadow;
      const mConc = new THREE.Mesh(mergedConc, concreteMat);
      mConc.castShadow = castShadow;
      mConc.receiveShadow = true;
      const mLamp = new THREE.Mesh(mergedLamp, lampMat);

      // Billboard display board with custom brand artwork
      const faceMat = getFaceMat(spec.brand, false);
      const boardGeo = trackGeo(new THREE.BoxGeometry(bWidth, bHeight, 0.2));
      const boardMesh = new THREE.Mesh(boardGeo, [
        signBackMat,
        signBackMat,
        signBackMat,
        signBackMat,
        faceMat,
        signBackMat,
      ]);
      boardMesh.position.set(0, centerY, 0.02);
      boardMesh.castShadow = castShadow;
      boardMesh.receiveShadow = true;

      bGroup.add(mSteel, mDark, mConc, mLamp, boardMesh);
    } else if (spec.type === 'medium') {
      // Medium Roadside Dual-Post Sponsor Billboard (5.0m x 2.5m)
      const bWidth = 5.0;
      const bHeight = 2.5;
      const centerY = 3.2;

      const partsSteel: THREE.BufferGeometry[] = [];
      const partsDark: THREE.BufferGeometry[] = [];
      const partsConc: THREE.BufferGeometry[] = [];
      const partsLamp: THREE.BufferGeometry[] = [];

      for (const px of [-bWidth * 0.38, bWidth * 0.38]) {
        const ped = new THREE.CylinderGeometry(0.38, 0.44, 0.8, 8);
        ped.translate(px, 0.35, 0);
        partsConc.push(ped);

        const post = new THREE.CylinderGeometry(0.14, 0.14, 4.4, 10);
        post.translate(px, 2.2, 0);
        partsSteel.push(post);

        const cap = new THREE.CylinderGeometry(0.18, 0.18, 0.1, 10);
        cap.translate(px, 4.45, 0);
        partsSteel.push(cap);
      }

      // Framing
      const topFrame = new THREE.BoxGeometry(bWidth + 0.18, 0.12, 0.2);
      topFrame.translate(0, centerY + bHeight * 0.5 + 0.06, 0);
      const botFrame = new THREE.BoxGeometry(bWidth + 0.18, 0.12, 0.2);
      botFrame.translate(0, centerY - bHeight * 0.5 - 0.06, 0);
      const leftFrame = new THREE.BoxGeometry(0.12, bHeight + 0.18, 0.2);
      leftFrame.translate(-bWidth * 0.5 - 0.06, centerY, 0);
      const rightFrame = new THREE.BoxGeometry(0.12, bHeight + 0.18, 0.2);
      rightFrame.translate(bWidth * 0.5 + 0.06, centerY, 0);
      partsDark.push(topFrame, botFrame, leftFrame, rightFrame);

      // Spotlights
      for (const lx of [-1.5, 1.5]) {
        const hood = new THREE.BoxGeometry(0.64, 0.12, 0.22);
        hood.translate(lx, centerY + bHeight * 0.5 + 0.08, 0.5);
        hood.rotateX(0.2);
        partsDark.push(hood);

        const bulb = new THREE.BoxGeometry(0.54, 0.04, 0.14);
        bulb.translate(lx, centerY + bHeight * 0.5 + 0.02, 0.48);
        bulb.rotateX(0.2);
        partsLamp.push(bulb);
      }

      const mergedSteel = trackGeo(mergeGeometries(partsSteel, false));
      partsSteel.forEach((g) => g.dispose());
      const mergedDark = trackGeo(mergeGeometries(partsDark, false));
      partsDark.forEach((g) => g.dispose());
      const mergedConc = trackGeo(mergeGeometries(partsConc, false));
      partsConc.forEach((g) => g.dispose());
      const mergedLamp = trackGeo(mergeGeometries(partsLamp, false));
      partsLamp.forEach((g) => g.dispose());

      const mSteel = new THREE.Mesh(mergedSteel, steelGalvMat);
      mSteel.castShadow = castShadow;
      const mDark = new THREE.Mesh(mergedDark, frameDarkMat);
      mDark.castShadow = castShadow;
      const mConc = new THREE.Mesh(mergedConc, concreteMat);
      mConc.castShadow = castShadow;
      const mLamp = new THREE.Mesh(mergedLamp, lampMat);

      const faceMat = getFaceMat(spec.brand, false);
      const boardGeo = trackGeo(new THREE.BoxGeometry(bWidth, bHeight, 0.16));
      const boardMesh = new THREE.Mesh(boardGeo, [
        signBackMat,
        signBackMat,
        signBackMat,
        signBackMat,
        faceMat,
        signBackMat,
      ]);
      boardMesh.position.set(0, centerY, 0.02);
      boardMesh.castShadow = castShadow;
      boardMesh.receiveShadow = true;

      bGroup.add(mSteel, mDark, mConc, mLamp, boardMesh);
    } else {
      // Trackside Run-Off / Curb Sponsor Barrier Panel (3.4m x 1.1m)
      const bWidth = 3.4;
      const bHeight = 1.1;
      const centerY = 0.95;

      const partsSteel: THREE.BufferGeometry[] = [];
      const partsDark: THREE.BufferGeometry[] = [];

      // Ground feet & A-frame kickstand braces
      for (const bx of [-bWidth * 0.38, bWidth * 0.38]) {
        const foot = new THREE.BoxGeometry(0.14, 0.06, 0.9);
        foot.translate(bx, 0.03, -0.2);
        partsSteel.push(foot);

        const strut = makeStrut(new THREE.Vector3(bx, 0.03, -0.6), new THREE.Vector3(bx, centerY + 0.3, -0.08), 0.032);
        partsSteel.push(strut);
      }

      // Border frame
      const frame = new THREE.BoxGeometry(bWidth + 0.1, bHeight + 0.1, 0.12);
      frame.translate(0, centerY, -0.01);
      partsDark.push(frame);

      const mergedSteel = trackGeo(mergeGeometries(partsSteel, false));
      partsSteel.forEach((g) => g.dispose());
      const mergedDark = trackGeo(mergeGeometries(partsDark, false));
      partsDark.forEach((g) => g.dispose());

      const mSteel = new THREE.Mesh(mergedSteel, steelGalvMat);
      mSteel.castShadow = castShadow;
      const mDark = new THREE.Mesh(mergedDark, frameDarkMat);
      mDark.castShadow = castShadow;

      const bannerMat = getFaceMat(spec.brand, true);
      const boardGeo = trackGeo(new THREE.BoxGeometry(bWidth, bHeight, 0.1));
      const boardMesh = new THREE.Mesh(boardGeo, [
        signBackMat,
        signBackMat,
        signBackMat,
        signBackMat,
        bannerMat,
        signBackMat,
      ]);
      boardMesh.position.set(0, centerY, 0.02);
      // Subtle 6-degree backward lean for driver visibility
      boardMesh.rotation.x = -0.1;
      boardMesh.castShadow = castShadow;
      boardMesh.receiveShadow = true;

      bGroup.add(mSteel, mDark, boardMesh);
    }

    group.add(bGroup);
  }
}
