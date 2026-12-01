import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { ProceduralTextureSet } from '../textures';
import { buildTrackBranding } from '../trackBranding';
import {
  BuiltTrack,
  GeoReg,
  MatReg,
  buildSharedAsphaltRoad,
  buildSharedCurbs,
  buildSharedHighwaySignboards,
  buildSharedRoadBranding,
  RoadBrandingSpec,
  buildSharedRoadSigns,
  buildSharedRoadsideBuildings,
  buildSharedStartAndBoosts,
  buildSharedStreetlights,
  createBenchGeometry,
  createBroadleafCanopyGeometry,
  createBushGeometry,
  createGrassTuftGeometry,
  createJerseyBarrierGeometry,
  createNaturalRockGeometry,
  createPineCanopyGeometry,
  createTrackQueryHelpers,
  sampleCurveSamples,
} from '../trackShared';

function mountainGroundBase(x: number, z: number): number {
  const wave1 = Math.sin(x * 0.012 + 0.4) * Math.cos(z * 0.011 - 0.3) * 6.5;
  const wave2 = Math.sin(x * 0.025 - z * 0.018) * 3.2;
  const ridge =
    Math.abs(Math.sin(x * 0.0068 + 1.1) * Math.cos(z * 0.0064 + 0.5)) * 44 +
    Math.sin(x * 0.015 + z * 0.012) * 9.0;

  const distFromCenter = Math.hypot(x, z);
  const rimWeight = THREE.MathUtils.smoothstep(distFromCenter, 290, 680);
  const outerClimb = Math.max(0, (distFromCenter - 310) * 0.16);
  const centerPeak = Math.max(0, 1 - distFromCenter / 125) * 28.0;

  return 7.5 + wave1 + wave2 + centerPeak + rimWeight * (ridge + outerClimb);
}

export function buildMountainValleyTrack(
  textures: ProceduralTextureSet,
  castShadow: boolean,
): BuiltTrack {
  const disposables: Array<{ dispose: () => void }> = [];
  const trackGeo: GeoReg = <T extends THREE.BufferGeometry>(g: T): T => {
    disposables.push(g);
    return g;
  };
  const trackMat: MatReg = <T extends THREE.Material>(m: T): T => {
    disposables.push(m);
    return m;
  };

  const group = new THREE.Group();
  const roadWidth = 19.0;
  const halfWidth = roadWidth * 0.5;
  const curbWidth = 1.35;
  const guardrailOffset = halfWidth + curbWidth + 0.15;
  const sidewalkInner = guardrailOffset + 0.12;
  const sidewalkOuter = sidewalkInner + 2.4;

  // Closed alpine loop featuring gorge viaduct bridge (east) & mountain tunnel (west)
  const controlPoints = [
    new THREE.Vector3(0, 12.0, -215),
    new THREE.Vector3(150, 13.5, -212),
    new THREE.Vector3(265, 19.5, -145),
    new THREE.Vector3(295, 22.0, -15),
    new THREE.Vector3(255, 18.5, 125),
    new THREE.Vector3(145, 14.0, 205),
    new THREE.Vector3(30, 10.5, 140),
    new THREE.Vector3(-95, 12.5, 210),
    new THREE.Vector3(-235, 16.5, 175),
    new THREE.Vector3(-290, 18.0, 45),
    new THREE.Vector3(-265, 15.5, -95),
    new THREE.Vector3(-155, 12.5, -195),
  ];

  const sampleCount = 720;
  const { samples, totalLength, bounds } = sampleCurveSamples(controlPoints, sampleCount);

  // Feature Zones (indices out of 720)
  const bridgeStartIdx = 134;
  const bridgeEndIdx = 224;
  const tunnelStartIdx = 508;
  const tunnelEndIdx = 584;

  const isBridge = (idx: number) => idx >= bridgeStartIdx && idx <= bridgeEndIdx;
  const isTunnel = (idx: number) => idx >= tunnelStartIdx && idx <= tunnelEndIdx;

  // Terrain sampling with gorge canyon under the bridge & rocky ridge over the tunnel
  const sampleTerrainInfo = (x: number, z: number): { y: number; minDist: number; roadY: number; nearestIdx: number } => {
    let bestDistSq = Infinity;
    let bestIdx = 0;
    for (let i = 0; i < sampleCount; i += 2) {
      const sp = samples[i].point;
      const dx = x - sp.x;
      const dz = z - sp.z;
      const d2 = dx * dx + dz * dz;
      if (d2 < bestDistSq) {
        bestDistSq = d2;
        bestIdx = i;
      }
    }
    const dist = Math.sqrt(bestDistSq);
    const roadY = samples[bestIdx].point.y;
    let naturalY = mountainGroundBase(x, z);

    // Carve deep canyon & river gorge beneath the East viaduct bridge
    const gorgeCenterZ = -18 + Math.sin(x * 0.015) * 26;
    const gorgeDistZ = Math.abs(z - gorgeCenterZ);
    const inEastCanyon = THREE.MathUtils.smoothstep(x, 185, 255) * (1 - THREE.MathUtils.smoothstep(x, 385, 510));
    const gorgeProfile = (1 - THREE.MathUtils.smoothstep(gorgeDistZ, 28, 92)) * inEastCanyon;
    if (gorgeProfile > 0.005) {
      naturalY = THREE.MathUtils.lerp(naturalY, -11.5, gorgeProfile);
    }

    // Sculpt mountain shoulders outside the tunnel while keeping the tunnel footprint completely clear below road level
    if (bestIdx >= tunnelStartIdx - 14 && bestIdx <= tunnelEndIdx + 14) {
      const enterW = THREE.MathUtils.smoothstep(bestIdx, tunnelStartIdx - 7, tunnelStartIdx + 1);
      const exitW = 1 - THREE.MathUtils.smoothstep(bestIdx, tunnelEndIdx - 1, tunnelEndIdx + 7);
      const inTunnelWeight = Math.min(enterW, exitW);

      const flankWeight = THREE.MathUtils.smoothstep(dist, 24.0, 54.0);
      const ridgeHeight =
        roadY +
        14.0 +
        Math.sin(x * 0.045 + z * 0.032) * 5.2 +
        Math.cos(z * 0.028 - x * 0.015) * 4.2 +
        flankWeight * 16.0;

      // Inside dist <= 24m (well outside the 12.4m tunnel walls), keep terrain cleanly below the road bed
      // so 12.5m terrain quads can never slice through tunnel walls or roadway.
      const tunnelFloorY = roadY - 0.95;
      const tunnelTerrainY = THREE.MathUtils.lerp(tunnelFloorY, ridgeHeight, flankWeight);
      naturalY = THREE.MathUtils.lerp(naturalY, tunnelTerrainY, inTunnelWeight);

      if (inTunnelWeight > 0.05 && dist < 24.5) {
        const roadBedY = roadY - 0.44;
        return {
          y: THREE.MathUtils.lerp(roadBedY, tunnelFloorY, inTunnelWeight),
          minDist: dist,
          roadY,
          nearestIdx: bestIdx,
        };
      }
    }

    // Under the bridge span, do NOT pull canyon floor up to bridge deck height!
    if (isBridge(bestIdx)) {
      const abutmentBlend =
        Math.max(
          1 - THREE.MathUtils.smoothstep(bestIdx, bridgeStartIdx, bridgeStartIdx + 9),
          THREE.MathUtils.smoothstep(bestIdx, bridgeEndIdx - 9, bridgeEndIdx),
        );
      const y = THREE.MathUtils.lerp(naturalY, roadY - 0.44, abutmentBlend * (1 - THREE.MathUtils.smoothstep(dist, sidewalkOuter, sidewalkOuter + 20)));
      return { y, minDist: dist, roadY, nearestIdx: bestIdx };
    }

    const blend = THREE.MathUtils.smoothstep(dist, sidewalkOuter - 0.5, sidewalkOuter + 24);
    const roadBedY = roadY - 0.44;
    return {
      y: THREE.MathUtils.lerp(roadBedY, naturalY, blend),
      minDist: dist,
      roadY,
      nearestIdx: bestIdx,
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

  // 1. Road, Curbs, "MADE BY KAIF" Markings, Start/Finish & Boost Pads
  const { roadUniforms, roadMat, studMat } = buildSharedAsphaltRoad(
    group,
    samples,
    totalLength,
    halfWidth,
    textures,
    trackGeo,
    trackMat,
  );
  const { curbMat } = buildSharedCurbs(
    group,
    samples,
    totalLength,
    halfWidth,
    curbWidth,
    textures,
    trackGeo,
    trackMat,
  );

  // Sidewalks & Gravel Verge (only outside bridge span!)
  const sidewalkMat = trackMat(
    new THREE.MeshStandardMaterial({ map: textures.sidewalkMap, roughness: 0.86, metalness: 0.04 }),
  );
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

  const buildSidewalkSection = (startI: number, endI: number, sideSign: number) => {
    const pos: number[] = [];
    const uv: number[] = [];
    const idx: number[] = [];
    const r0 = halfWidth + curbWidth;
    const r1 = sidewalkInner;
    const r2 = sidewalkOuter;
    const r3 = sidewalkOuter + 0.55;

    let ring = 0;
    for (let i = startI; i <= endI; i++) {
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
      if (ring > 0) {
        const prev = (ring - 1) * 4;
        const curr = ring * 4;
        for (let seg = 0; seg < 3; seg++) {
          idx.push(prev + seg, prev + seg + 1, curr + seg, prev + seg + 1, curr + seg + 1, curr + seg);
        }
      }
      ring++;
    }
    const geo = trackGeo(new THREE.BufferGeometry());
    geo.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
    geo.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
    geo.setIndex(idx);
    geo.computeVertexNormals();
    const m = new THREE.Mesh(geo, sidewalkMat);
    m.receiveShadow = true;
    group.add(m);
  };

  for (const sideSign of [-1, 1]) {
    buildSidewalkSection(0, bridgeStartIdx, sideSign);
    buildSidewalkSection(bridgeEndIdx, sampleCount, sideSign);
  }

  // Verge skirt outside bridge and tunnel interior
  const shColInner = new THREE.Color(0x7c7466);
  const shColMid = new THREE.Color(0x63664b);
  const shColOuter = new THREE.Color(0x3f5b2d);
  const buildVergeSection = (startI: number, endI: number, sideSign: number) => {
    const pos: number[] = [];
    const uv: number[] = [];
    const col: number[] = [];
    const idx: number[] = [];
    const s0 = sidewalkOuter + 0.14;
    const s1 = sidewalkOuter + 1.5;
    const s2 = sidewalkOuter + 6.2;
    let ring = 0;
    for (let i = startI; i <= endI; i++) {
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
      if (ring > 0) {
        const prev = (ring - 1) * 3;
        const curr = ring * 3;
        for (let seg = 0; seg < 2; seg++) {
          idx.push(prev + seg, prev + seg + 1, curr + seg, prev + seg + 1, curr + seg + 1, curr + seg);
        }
      }
      ring++;
    }
    const geo = trackGeo(new THREE.BufferGeometry());
    geo.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
    geo.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
    geo.setAttribute('color', new THREE.Float32BufferAttribute(col, 3));
    geo.setIndex(idx);
    geo.computeVertexNormals();
    const m = new THREE.Mesh(geo, shoulderMat);
    m.receiveShadow = true;
    group.add(m);
  };
  for (const sideSign of [-1, 1]) {
    buildVergeSection(0, bridgeStartIdx - 2, sideSign);
    buildVergeSection(bridgeEndIdx + 2, tunnelStartIdx - 1, sideSign);
    buildVergeSection(tunnelEndIdx + 1, sampleCount, sideSign);
  }

  // 2. Viaduct Gorge Bridge Structure (Deck Slab, Parapet Barriers, Steel Safety Rails & Tall Canyon Piers)
  const bridgeConcreteMat = trackMat(
    new THREE.MeshStandardMaterial({
      map: textures.stoneNoiseMap,
      color: 0xb6bcc4,
      roughness: 0.84,
      metalness: 0.06,
    }),
  );
  const railMat = trackMat(
    new THREE.MeshStandardMaterial({
      color: 0x9ca3af,
      roughness: 0.36,
      metalness: 0.78,
      side: THREE.DoubleSide,
    }),
  );

  {
    // Continuous concrete bridge deck box-girder underneath bridge span
    const deckPos: number[] = [];
    const deckIdx: number[] = [];
    const wDeck = halfWidth + curbWidth + 0.9;
    let ring = 0;
    for (let i = bridgeStartIdx; i <= bridgeEndIdx; i++) {
      const s = samples[i];
      const lTop = s.point.clone().addScaledVector(s.right, -wDeck);
      const rTop = s.point.clone().addScaledVector(s.right, wDeck);
      const lBot = s.point.clone().addScaledVector(s.right, -(wDeck - 1.2));
      const rBot = s.point.clone().addScaledVector(s.right, wDeck - 1.2);
      lTop.y -= 0.04;
      rTop.y -= 0.04;
      lBot.y -= 2.2;
      rBot.y -= 2.2;

      deckPos.push(
        lTop.x,
        lTop.y,
        lTop.z,
        lBot.x,
        lBot.y,
        lBot.z,
        rBot.x,
        rBot.y,
        rBot.z,
        rTop.x,
        rTop.y,
        rTop.z,
      );
      if (ring > 0) {
        const p = (ring - 1) * 4;
        const c = ring * 4;
        for (let seg = 0; seg < 3; seg++) {
          deckIdx.push(p + seg, c + seg, p + seg + 1, p + seg + 1, c + seg, c + seg + 1);
        }
      }
      ring++;
    }
    const deckGeo = trackGeo(new THREE.BufferGeometry());
    deckGeo.setAttribute('position', new THREE.Float32BufferAttribute(deckPos, 3));
    deckGeo.setIndex(deckIdx);
    deckGeo.computeVertexNormals();
    const deckMesh = new THREE.Mesh(deckGeo, bridgeConcreteMat);
    deckMesh.castShadow = castShadow;
    deckMesh.receiveShadow = true;
    group.add(deckMesh);

    // Concrete Bridge Parapet Walls along both bridge edges
    for (const sideSign of [-1, 1]) {
      const parPos: number[] = [];
      const parIdx: number[] = [];
      const rIn = guardrailOffset - 0.1;
      const rOut = guardrailOffset + 0.65;
      let pRing = 0;
      for (let i = bridgeStartIdx; i <= bridgeEndIdx; i++) {
        const s = samples[i];
        const a = s.point.clone().addScaledVector(s.right, sideSign * rIn);
        const b = s.point.clone().addScaledVector(s.right, sideSign * rIn);
        const c = s.point.clone().addScaledVector(s.right, sideSign * rOut);
        const d = s.point.clone().addScaledVector(s.right, sideSign * rOut);
        a.y += 0.02;
        b.y += 1.15;
        c.y += 1.15;
        d.y -= 0.1;

        if (sideSign > 0) {
          parPos.push(a.x, a.y, a.z, b.x, b.y, b.z, c.x, c.y, c.z, d.x, d.y, d.z);
        } else {
          parPos.push(d.x, d.y, d.z, c.x, c.y, c.z, b.x, b.y, b.z, a.x, a.y, a.z);
        }
        if (pRing > 0) {
          const prev = (pRing - 1) * 4;
          const curr = pRing * 4;
          for (let seg = 0; seg < 3; seg++) {
            parIdx.push(prev + seg, prev + seg + 1, curr + seg, prev + seg + 1, curr + seg + 1, curr + seg);
          }
        }
        pRing++;
      }
      const pGeo = trackGeo(new THREE.BufferGeometry());
      pGeo.setAttribute('position', new THREE.Float32BufferAttribute(parPos, 3));
      pGeo.setIndex(parIdx);
      pGeo.computeVertexNormals();
      const pMesh = new THREE.Mesh(pGeo, bridgeConcreteMat);
      pMesh.castShadow = castShadow;
      pMesh.receiveShadow = true;
      group.add(pMesh);
    }

    // Tall Concrete Viaduct Piers descending cleanly into gorge floor
    const pierParts: THREE.BufferGeometry[] = [];
    for (let i = bridgeStartIdx + 12; i <= bridgeEndIdx - 12; i += 18) {
      const s = samples[i];
      const yaw = Math.atan2(s.tangent.x, s.tangent.z);
      const q = new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(0, 1, 0), yaw);

      const deckBotY = s.point.y - 2.0;
      const groundY = -16.0;
      const pierH = Math.max(8, deckBotY - groundY);

      for (const sx of [-5.8, 5.8]) {
        const col = new THREE.BoxGeometry(2.4, pierH, 2.8);
        col.applyQuaternion(q);
        const colPos = s.point.clone().addScaledVector(s.right, sx);
        col.translate(colPos.x, groundY + pierH * 0.5, colPos.z);
        pierParts.push(col);
      }

      const capBeam = new THREE.BoxGeometry(17.5, 1.8, 3.2);
      capBeam.applyQuaternion(q);
      capBeam.translate(s.point.x, deckBotY - 0.8, s.point.z);
      pierParts.push(capBeam);
    }
    if (pierParts.length > 0) {
      const piersGeo = trackGeo(mergeGeometries(pierParts, false));
      pierParts.forEach((g) => g.dispose());
      const piersMesh = new THREE.Mesh(piersGeo, bridgeConcreteMat);
      piersMesh.castShadow = castShadow;
      piersMesh.receiveShadow = true;
      group.add(piersMesh);
    }
  }

  // Sparkling Mountain Gorge River flowing beneath the bridge
  {
    const riverMat = trackMat(
      new THREE.MeshStandardMaterial({
        color: 0x0e7490,
        roughness: 0.14,
        metalness: 0.25,
        envMapIntensity: 1.4,
      }),
    );
    const riverPts = [
      new THREE.Vector3(165, -8.4, -55),
      new THREE.Vector3(245, -8.5, -24),
      new THREE.Vector3(310, -8.6, -10),
      new THREE.Vector3(410, -8.8, 12),
      new THREE.Vector3(540, -9.0, 28),
    ];
    const rCurve = new THREE.CatmullRomCurve3(riverPts);
    const rSegs = 40;
    const rPos: number[] = [];
    const rIdx: number[] = [];
    for (let i = 0; i <= rSegs; i++) {
      const u = i / rSegs;
      const p = rCurve.getPointAt(u);
      const t = rCurve.getTangentAt(u).normalize();
      const n = new THREE.Vector3(-t.z, 0, t.x).normalize();
      const w = 16 + Math.sin(u * Math.PI * 3) * 3.5;
      rPos.push(p.x - n.x * w, p.y, p.z - n.z * w, p.x + n.x * w, p.y, p.z + n.z * w);
      if (i < rSegs) {
        const b = i * 2;
        rIdx.push(b, b + 1, b + 2, b + 1, b + 3, b + 2);
      }
    }
    const rGeo = trackGeo(new THREE.BufferGeometry());
    rGeo.setAttribute('position', new THREE.Float32BufferAttribute(rPos, 3));
    rGeo.setIndex(rIdx);
    rGeo.computeVertexNormals();
    const riverMesh = new THREE.Mesh(rGeo, riverMat);
    riverMesh.receiveShadow = true;
    group.add(riverMesh);
  }

  // 3. Hollow Arched Mountain Rock Tunnel (Clean Concrete Vault, Portals, Wingwalls, Ceiling LED Lights & Sculpted Rock Massif)
  const tunnelWallMat = trackMat(
    new THREE.MeshStandardMaterial({
      map: textures.tunnelWallMap,
      roughness: 0.66,
      metalness: 0.08,
      side: THREE.DoubleSide,
    }),
  );
  const tunnelPortalMat = trackMat(
    new THREE.MeshStandardMaterial({
      map: textures.stoneNoiseMap,
      color: 0x767d87,
      roughness: 0.84,
      metalness: 0.06,
    }),
  );
  const tunnelFixtureMat = trackMat(
    new THREE.MeshStandardMaterial({
      color: 0x1e242d,
      roughness: 0.45,
      metalness: 0.62,
    }),
  );
  const tunnelLampMat = trackMat(
    new THREE.MeshStandardMaterial({
      color: 0xfffbeb,
      emissive: 0xffd584,
      emissiveIntensity: 2.3,
      roughness: 0.2,
    }),
  );
  const tunnelMarkerMat = trackMat(
    new THREE.MeshStandardMaterial({
      color: 0xfbbf24,
      emissive: 0xf59e0b,
      emissiveIntensity: 1.4,
      roughness: 0.25,
    }),
  );

  {
    // Smooth arched concrete vault profile in local (lat, y):
    // Left floor (-12.4, -0.4) -> wall (-12.4, 4.2) -> 20-step semicircular arch to crown (0, 10.2) -> right wall -> right floor
    const archSteps = 20;
    const innerHalfW = 12.4;
    const wallH = 4.2;
    const crownExtraH = 6.0;
    const profilePts: Array<[number, number]> = [];
    const profileVs: number[] = [];
    profilePts.push([-innerHalfW, -0.4]);
    profileVs.push(0.02);
    for (let a = 0; a <= archSteps; a++) {
      const frac = a / archSteps;
      const theta = Math.PI - frac * Math.PI; // PI (left) -> 0 (right)
      const px = Math.cos(theta) * innerHalfW;
      const py = wallH + Math.sin(theta) * crownExtraH;
      profilePts.push([px, py]);
      // Symmetric UV: 0.27 at both lower wall springlines rising to 1.0 at ceiling crown
      profileVs.push(0.27 + Math.sin(theta) * 0.73);
    }
    profilePts.push([innerHalfW, -0.4]);
    profileVs.push(0.02);

    const ringsCount = profilePts.length;
    const tunPos: number[] = [];
    const tunUv: number[] = [];
    const tunIdx: number[] = [];

    let rRing = 0;
    for (let i = tunnelStartIdx; i <= tunnelEndIdx; i++) {
      const s = samples[i];
      const uAlong = (i - tunnelStartIdx) / (tunnelEndIdx - tunnelStartIdx);
      for (let p = 0; p < ringsCount; p++) {
        const [lx, ly] = profilePts[p];
        const wp = s.point.clone().addScaledVector(s.right, lx);
        wp.y += ly;
        tunPos.push(wp.x, wp.y, wp.z);
        tunUv.push(uAlong, profileVs[p]);
      }
      if (rRing > 0) {
        const prev = (rRing - 1) * ringsCount;
        const curr = rRing * ringsCount;
        for (let p = 0; p < ringsCount - 1; p++) {
          tunIdx.push(prev + p, curr + p, prev + p + 1, prev + p + 1, curr + p, curr + p + 1);
        }
      }
      rRing++;
    }
    const tunGeo = trackGeo(new THREE.BufferGeometry());
    tunGeo.setAttribute('position', new THREE.Float32BufferAttribute(tunPos, 3));
    tunGeo.setAttribute('uv', new THREE.Float32BufferAttribute(tunUv, 2));
    tunGeo.setIndex(tunIdx);
    tunGeo.computeVertexNormals();
    const tunMesh = new THREE.Mesh(tunGeo, tunnelWallMat);
    tunMesh.receiveShadow = true;
    tunMesh.castShadow = castShadow;
    group.add(tunMesh);

    // Concrete Portal Arch Headwalls, Top Coping Ledge & Flared Mountain Wingwalls at entry & exit
    const portalShape = new THREE.Shape();
    portalShape.moveTo(-16.6, -2.5);
    portalShape.lineTo(-16.6, 12.6);
    portalShape.lineTo(16.6, 12.6);
    portalShape.lineTo(16.6, -2.5);
    portalShape.lineTo(innerHalfW, -2.5);
    for (let a = archSteps; a >= 0; a--) {
      const theta = Math.PI - (a / archSteps) * Math.PI;
      portalShape.lineTo(Math.cos(theta) * innerHalfW, wallH + Math.sin(theta) * crownExtraH);
    }
    portalShape.lineTo(-innerHalfW, -2.5);
    portalShape.closePath();

    const portalGeo = trackGeo(
      new THREE.ExtrudeGeometry(portalShape, {
        depth: 2.4,
        bevelEnabled: true,
        bevelThickness: 0.18,
        bevelSize: 0.16,
        bevelSegments: 2,
      }),
    );
    portalGeo.translate(0, 0, -1.2);
    portalGeo.computeVertexNormals();

    const copingGeo = trackGeo(new THREE.BoxGeometry(34.4, 0.75, 2.9));
    // Sloped retaining wingwall shape (in local X-Y extruded by thickness 1.1m)
    const wingShape = new THREE.Shape();
    wingShape.moveTo(0, -2.5);
    wingShape.lineTo(6.2, -2.5);
    wingShape.lineTo(6.2, 3.6);
    wingShape.lineTo(0, 10.8);
    wingShape.closePath();
    const wingGeo = trackGeo(
      new THREE.ExtrudeGeometry(wingShape, {
        depth: 1.15,
        bevelEnabled: true,
        bevelThickness: 0.1,
        bevelSize: 0.1,
        bevelSegments: 1,
      }),
    );
    wingGeo.translate(0, 0, -0.575);
    wingGeo.computeVertexNormals();

    const beaconGeo = trackGeo(new THREE.BoxGeometry(0.28, 0.75, 0.28));

    for (const [endIdx, outwardDir] of [
      [tunnelStartIdx, -1],
      [tunnelEndIdx, 1],
    ] as Array<[number, -1 | 1]>) {
      const smp = samples[endIdx];
      const yaw = Math.atan2(smp.tangent.x, smp.tangent.z);

      const portalGroup = new THREE.Group();
      portalGroup.position.copy(smp.point);
      portalGroup.rotation.y = yaw;

      const pMesh = new THREE.Mesh(portalGeo, tunnelPortalMat);
      pMesh.castShadow = castShadow;
      pMesh.receiveShadow = true;
      portalGroup.add(pMesh);

      const coping = new THREE.Mesh(copingGeo, tunnelPortalMat);
      coping.position.set(0, 12.85, 0);
      coping.castShadow = castShadow;
      coping.receiveShadow = true;
      portalGroup.add(coping);

      for (const sideSign of [-1, 1] as const) {
        const wing = new THREE.Mesh(wingGeo, tunnelPortalMat);
        wing.position.set(sideSign * 15.8, 0, outwardDir * 0.75);
        // Rotate extruded +X wing outward & away from portal mouth (never encroaching on roadway)
        const baseY = outwardDir < 0 ? Math.PI * 0.5 : -Math.PI * 0.5;
        wing.rotation.y = baseY + sideSign * outwardDir * 0.42;
        wing.castShadow = castShadow;
        wing.receiveShadow = true;
        portalGroup.add(wing);

        const beacon = new THREE.Mesh(beaconGeo, tunnelMarkerMat);
        beacon.position.set(sideSign * 13.3, 4.4, outwardDir * 1.32);
        portalGroup.add(beacon);
      }

      group.add(portalGroup);
    }

    // Evenly spaced Recessed LED Ceiling Light Fixtures + Wall Delineator Markers inside tunnel
    const tunFixtureGeo = trackGeo(new THREE.BoxGeometry(2.15, 0.22, 3.35));
    const tunLampGeo = trackGeo(new THREE.BoxGeometry(1.78, 0.12, 3.05));
    const maxTunLamps = 16;
    const tunFixtureInst = new THREE.InstancedMesh(tunFixtureGeo, tunnelFixtureMat, maxTunLamps);
    const tunLampInst = new THREE.InstancedMesh(tunLampGeo, tunnelLampMat, maxTunLamps);
    const tDummy = new THREE.Object3D();
    const tBasis = new THREE.Matrix4();
    let tlIdx = 0;
    for (let i = tunnelStartIdx + 3; i <= tunnelEndIdx - 3 && tlIdx < maxTunLamps; i += 5) {
      const s = samples[i];
      tBasis.makeBasis(s.right, s.up, s.tangent);
      tDummy.quaternion.setFromRotationMatrix(tBasis);

      tDummy.position.copy(s.point).addScaledVector(s.up, 10.12);
      tDummy.updateMatrix();
      tunFixtureInst.setMatrixAt(tlIdx, tDummy.matrix);

      tDummy.position.copy(s.point).addScaledVector(s.up, 10.02);
      tDummy.updateMatrix();
      tunLampInst.setMatrixAt(tlIdx, tDummy.matrix);
      tlIdx++;
    }
    tunFixtureInst.count = tlIdx;
    tunFixtureInst.instanceMatrix.needsUpdate = true;
    tunFixtureInst.computeBoundingSphere();
    tunLampInst.count = tlIdx;
    tunLampInst.instanceMatrix.needsUpdate = true;
    tunLampInst.computeBoundingSphere();
    group.add(tunFixtureInst, tunLampInst);

    const wallMarkerGeo = trackGeo(new THREE.BoxGeometry(0.10, 0.22, 0.72));
    const maxWallMarkers = 40;
    const wallMarkerInst = new THREE.InstancedMesh(wallMarkerGeo, tunnelMarkerMat, maxWallMarkers);
    let wmIdx = 0;
    for (let i = tunnelStartIdx + 3; i <= tunnelEndIdx - 3 && wmIdx + 2 <= maxWallMarkers; i += 4) {
      const s = samples[i];
      tBasis.makeBasis(s.right, s.up, s.tangent);
      tDummy.quaternion.setFromRotationMatrix(tBasis);
      for (const sideSign of [-1, 1]) {
        tDummy.position.copy(s.point).addScaledVector(s.right, sideSign * (innerHalfW - 0.10));
        tDummy.position.y += 1.65;
        tDummy.updateMatrix();
        wallMarkerInst.setMatrixAt(wmIdx++, tDummy.matrix);
      }
    }
    wallMarkerInst.count = wmIdx;
    wallMarkerInst.instanceMatrix.needsUpdate = true;
    wallMarkerInst.computeBoundingSphere();
    group.add(wallMarkerInst);
  }

  // 4. Guardrails & Posts outside bridge (bridge has concrete parapets)
  const buildGuardrailSpan = (startI: number, endI: number, sideSign: number) => {
    const pos: number[] = [];
    const idx: number[] = [];
    let ring = 0;
    for (let i = startI; i <= endI; i += 2) {
      const s = samples[i % sampleCount];
      const base = s.point.clone().addScaledVector(s.right, sideSign * guardrailOffset);
      pos.push(base.x, base.y + 0.5, base.z, base.x, base.y + 0.88, base.z);
      if (ring > 0) {
        const b = (ring - 1) * 2;
        if (sideSign > 0) idx.push(b, b + 2, b + 1, b + 1, b + 2, b + 3);
        else idx.push(b, b + 1, b + 2, b + 1, b + 3, b + 2);
      }
      ring++;
    }
    const gGeo = trackGeo(new THREE.BufferGeometry());
    gGeo.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
    gGeo.setIndex(idx);
    gGeo.computeVertexNormals();
    const m = new THREE.Mesh(gGeo, railMat);
    m.receiveShadow = true;
    m.castShadow = castShadow;
    group.add(m);
  };
  for (const sideSign of [-1, 1]) {
    buildGuardrailSpan(0, bridgeStartIdx, sideSign);
    buildGuardrailSpan(bridgeEndIdx, sampleCount, sideSign);
  }

  // Streetlights (skip bridge and tunnel interior — tunnel has its own LED ceiling fixtures)
  const { streetLightPositions, railPostMat, lampHeadMat, lampPoolMat, lampPoolInst, lampHaloMat, lampHaloInst } =
    buildSharedStreetlights(
      group,
      samples,
      halfWidth,
      sidewalkOuter,
      textures,
      castShadow,
      trackGeo,
      trackMat,
      (i) => isBridge(i) || isTunnel(i),
    );

  // Add tunnel interior warm light positions into streetLightPositions so cars driving through tunnel get rich illumination!
  for (let i = tunnelStartIdx + 8; i <= tunnelEndIdx - 8; i += 18) {
    const s = samples[i];
    streetLightPositions.push(new THREE.Vector3(s.point.x, s.point.y + 8.6, s.point.z));
  }

  // Guardrail posts & reflectors
  const dummy = new THREE.Object3D();
  const railPostGeo = trackGeo(new THREE.BoxGeometry(0.14, 0.95, 0.14));
  const maxPosts = 360;
  const railPostsInst = new THREE.InstancedMesh(railPostGeo, railPostMat, maxPosts);
  railPostsInst.castShadow = castShadow;

  const reflectorGeo = trackGeo(new THREE.BoxGeometry(0.08, 0.14, 0.22));
  const reflectorMat = trackMat(
    new THREE.MeshStandardMaterial({ color: 0xfbbf24, emissive: 0xf59e0b, emissiveIntensity: 0.9, roughness: 0.25 }),
  );
  const reflectorInst = new THREE.InstancedMesh(reflectorGeo, reflectorMat, 160);

  let pIdx = 0;
  let refIdx = 0;
  for (let i = 0; i < sampleCount; i += 4) {
    const s = samples[i];
    const yaw = Math.atan2(s.tangent.x, s.tangent.z);
    for (const sideSign of [-1, 1]) {
      if (!isBridge(i) && pIdx < maxPosts) {
        dummy.position.copy(s.point).addScaledVector(s.right, sideSign * (guardrailOffset + 0.08));
        dummy.position.y += 0.42;
        dummy.rotation.set(0, yaw, 0);
        dummy.scale.set(1, 1, 1);
        dummy.updateMatrix();
        railPostsInst.setMatrixAt(pIdx++, dummy.matrix);
      }
      if (i % 12 === 0 && refIdx < 160) {
        dummy.position.copy(s.point).addScaledVector(s.right, sideSign * (guardrailOffset - 0.05));
        dummy.position.y += isBridge(i) ? 0.95 : 0.72;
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

  // Jersey Barriers on outer steep mountain bends
  const jerseyGeo = trackGeo(createJerseyBarrierGeometry());
  const jerseyMat = trackMat(
    new THREE.MeshStandardMaterial({ map: textures.sidewalkMap, color: 0xcbd5e1, roughness: 0.88, metalness: 0.04 }),
  );
  const jerseyInst = new THREE.InstancedMesh(jerseyGeo, jerseyMat, 80);
  jerseyInst.castShadow = castShadow;
  let jIdx = 0;
  for (let i = 0; i < sampleCount && jIdx < 80; i += 3) {
    if (isBridge(i) || isTunnel(i)) continue;
    const s = samples[i];
    if (Math.abs(s.curvature) > 0.0072) {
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

  // 5. Sculpted Mountain Terrain & Alpine Ridges
  const terrainSize = 1850;
  const terrainSegs = 148;
  const terrainGeo = trackGeo(new THREE.PlaneGeometry(terrainSize, terrainSize, terrainSegs, terrainSegs));
  terrainGeo.rotateX(-Math.PI / 2);

  const tPos = terrainGeo.attributes.position;
  const tColors = new Float32Array(tPos.count * 3);
  const colGravel = new THREE.Color(0x5c574d);
  const colGrassDeep = new THREE.Color(0x35592b);
  const colGrassWarm = new THREE.Color(0x4e6c37);
  const colRock = new THREE.Color(0x706c66);
  const colAlpinePeak = new THREE.Color(0xb6bcc6);
  const cTmp = new THREE.Color();

  for (let v = 0; v < tPos.count; v++) {
    const vx = tPos.getX(v);
    const vz = tPos.getZ(v);
    const info = sampleTerrainInfo(vx, vz);
    tPos.setY(v, info.y);

    const patch = 0.5 + 0.5 * Math.sin(vx * 0.028 + vz * 0.024);
    cTmp.lerpColors(colGrassDeep, colGrassWarm, patch);
    if (info.minDist < sidewalkOuter + 6 && !isBridge(info.nearestIdx)) {
      cTmp.lerpColors(colGravel, cTmp, THREE.MathUtils.smoothstep(info.minDist, sidewalkOuter, sidewalkOuter + 6));
    }
    if (info.y < 1.5) cTmp.lerp(colRock, THREE.MathUtils.smoothstep(1.5 - info.y, 0, 10));
    if (info.y > 22) cTmp.lerp(colRock, THREE.MathUtils.smoothstep(info.y, 22, 42));
    if (info.y > 46) cTmp.lerp(colAlpinePeak, THREE.MathUtils.smoothstep(info.y, 46, 74) * 0.8);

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
      normalScale: new THREE.Vector2(0.8, 0.8),
      vertexColors: true,
      roughness: 0.94,
      metalness: 0.02,
    }),
  );
  const terrainMesh = new THREE.Mesh(terrainGeo, terrainMat);
  terrainMesh.receiveShadow = true;
  group.add(terrainMesh);

  // 5b. Dedicated 3D Craggy Mountain Massif Overpass Shell wrapping strictly OUTSIDE & OVER the tunnel
  {
    const latStations = [
      -62, -52, -43, -35, -28, -22.5, -18.2, -16.0, -14.2, -11.5, -8.0, -4.0, 0, 4.0, 8.0, 11.5, 14.2, 16.0, 18.2,
      22.5, 28, 35, 43, 52, 62,
    ];
    const mColCount = latStations.length;
    const mRings = tunnelEndIdx - tunnelStartIdx + 1;
    const mPos: number[] = [];
    const mUv: number[] = [];
    const mCol: number[] = [];
    const mIdx: number[] = [];
    const wp = new THREE.Vector3();

    for (let r = 0; r < mRings; r++) {
      const idx = tunnelStartIdx + r;
      const s = samples[idx];
      const uAlong = r / (mRings - 1);
      // Rise from portal coping height at ends (u=0,1) to tall alpine ridge across the massif center
      const archEnvelope = Math.sin(Math.pow(Math.sin(uAlong * Math.PI), 0.72) * Math.PI * 0.5);
      // Pull end rings slightly inside behind portal headwalls so rock never juts ahead of concrete coping
      const endShift = r === 0 ? 0.9 : r === mRings - 1 ? -0.9 : 0;

      for (let c = 0; c < mColCount; c++) {
        const lat = latStations[c];
        const absLat = Math.abs(lat);
        wp.copy(s.point).addScaledVector(s.right, lat).addScaledVector(s.tangent, endShift);

        const ridgeNoise =
          Math.abs(Math.sin(wp.x * 0.042 + wp.z * 0.036)) * 5.8 +
          Math.sin(wp.x * 0.095 - wp.z * 0.082) * 2.4 +
          Math.cos(wp.z * 0.058 + wp.x * 0.025) * 2.8;

        const basePeakY = s.point.y + 12.1 + archEnvelope * (14.5 + ridgeNoise);
        const lateralFalloff = THREE.MathUtils.smoothstep(absLat, 14.0, 50.0);
        const terrBelow = sampleTerrainInfo(wp.x, wp.z).y - 6.5;

        let wy = THREE.MathUtils.lerp(basePeakY, terrBelow, Math.pow(lateralFalloff, 0.92));

        // Hard mathematical clearance invariant: never enter the 12.4m x 10.2m tunnel envelope!
        if (absLat < 15.8) {
          const archFloor =
            absLat < 12.4 ? 4.2 + Math.sqrt(Math.max(0, 1 - Math.pow(absLat / 12.4, 2))) * 6.0 : 4.2;
          const minSafeY = s.point.y + Math.max(9.2, archFloor + 1.45);
          wy = Math.max(wy, minSafeY);
        } else if (absLat >= 15.8 && (r === 0 || r === mRings - 1)) {
          // Tuck outer ends neatly behind wingwalls & down into terrain skirt
          wy = Math.min(wy, THREE.MathUtils.lerp(s.point.y + 10.2, terrBelow, THREE.MathUtils.smoothstep(absLat, 16.0, 26.0)));
        }
        if (absLat > 45) {
          wy -= THREE.MathUtils.smoothstep(absLat, 45, 62) * 10.0;
        }

        mPos.push(wp.x, wy, wp.z);
        mUv.push(wp.x * 0.025, wp.z * 0.025);

        const relH = wy - s.point.y;
        cTmp.copy(colRock);
        if (relH < 10) {
          cTmp.lerpColors(colGrassDeep, colRock, THREE.MathUtils.smoothstep(relH, 2, 10));
        } else if (relH > 23) {
          cTmp.lerp(colAlpinePeak, THREE.MathUtils.smoothstep(relH, 23, 33) * 0.72);
        }
        const shadeVar = 0.88 + 0.14 * Math.sin(wp.x * 0.11 + wp.z * 0.09);
        mCol.push(cTmp.r * shadeVar, cTmp.g * shadeVar, cTmp.b * shadeVar);
      }

      if (r > 0) {
        const prev = (r - 1) * mColCount;
        const curr = r * mColCount;
        for (let c = 0; c < mColCount - 1; c++) {
          mIdx.push(prev + c, prev + c + 1, curr + c, prev + c + 1, curr + c + 1, curr + c);
        }
      }
    }

    const massifGeo = trackGeo(new THREE.BufferGeometry());
    massifGeo.setAttribute('position', new THREE.Float32BufferAttribute(mPos, 3));
    massifGeo.setAttribute('uv', new THREE.Float32BufferAttribute(mUv, 2));
    massifGeo.setAttribute('color', new THREE.Float32BufferAttribute(mCol, 3));
    massifGeo.setIndex(mIdx);
    massifGeo.computeVertexNormals();

    const massifMesh = new THREE.Mesh(massifGeo, terrainMat);
    massifMesh.receiveShadow = true;
    massifMesh.castShadow = castShadow;
    group.add(massifMesh);
  }

  // Two-Layer Panoramic Alpine Mountain Peaks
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
    const ridgeSegs = 120;
    const ridgePos: number[] = [];
    const ridgeCol: number[] = [];
    const ridgeIdx: number[] = [];
    for (let i = 0; i <= ridgeSegs; i++) {
      const a = (i / ridgeSegs) * Math.PI * 2;
      const peakHeight =
        baseHeight +
        Math.sin(a * 6 + phase) * amp1 +
        Math.cos(a * 13 - phase * 1.4) * amp2 +
        Math.sin(a * 21 + phase * 0.6) * (amp2 * 0.55);
      const ix = Math.cos(a) * rInner;
      const iz = Math.sin(a) * rInner;
      const ox = Math.cos(a) * rOuter;
      const oz = Math.sin(a) * rOuter;
      const anchorY = mountainGroundBase(ix, iz) - 10;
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
      new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.96, metalness: 0.0, side: THREE.DoubleSide }),
    );
    group.add(new THREE.Mesh(rGeo, rMat));
  };
  buildMountainRing(680, 910, 108, 36, 24, 0.8, [0.33, 0.36, 0.34], [0.56, 0.58, 0.62]);
  buildMountainRing(860, 1180, 195, 62, 36, 2.2, [0.42, 0.46, 0.52], [0.85, 0.88, 0.93]);

  // 6. Start/Finish Gantry, Boost Pads, "MADE BY KAIF" Road Markings & Overhead Highway Signboards
  const boostPads = buildSharedStartAndBoosts(
    group,
    samples,
    roadWidth,
    halfWidth,
    [
      { frac: 0.12, lat: -3.5 },
      { frac: 0.36, lat: 3.4 },
      { frac: 0.61, lat: -3.6 },
      { frac: 0.85, lat: 3.5 },
    ],
    textures,
    castShadow,
    trackGeo,
    trackMat,
  );

  const mountainRoadSpecs: RoadBrandingSpec[] = [
    { frac: 0.065, type: 'linkedin', lane: 'right' },
    { frac: 0.24, type: 'instagram', lane: 'left' },
    { frac: 0.45, type: 'hii_ik', lane: 'right' },
    { frac: 0.65, type: 'instagram', lane: 'right' },
    { frac: 0.88, type: 'linkedin', lane: 'left' },
    { frac: 0.93, type: 'hii_ik', lane: 'right' },
  ];

  const { roadBrandMat, roadInstagramMat, roadLinkedinMat, roadHiiIkMat } = buildSharedRoadBranding(
    group,
    samples,
    totalLength,
    mountainRoadSpecs,
    textures,
    trackGeo,
    trackMat,
  );

  const { hwMainFaceMat, hwSubFaceMat, hwLampMat } = buildSharedHighwaySignboards(
    group,
    samples,
    0.072,
    [0.34, 0.58, 0.88],
    textures.mountainMainSignMap,
    textures.mountainSubSignMap,
    textures,
    castShadow,
    trackGeo,
    trackMat,
  );

  buildSharedRoadSigns(
    group,
    samples,
    sidewalkOuter,
    sampleTerrainInfo,
    railPostMat,
    textures,
    castShadow,
    trackGeo,
    trackMat,
    [0.05, 0.31, 0.55, 0.83],
    [0.16, 0.44, 0.68, 0.94],
    [0.1, 0.52, 0.86],
    (i) => isBridge(i) || isTunnel(i),
  );

  // Roadside Benches (clear of bridge/tunnel)
  const benchGeo = trackGeo(createBenchGeometry());
  const benchMat = trackMat(
    new THREE.MeshStandardMaterial({ map: textures.woodFenceMap, color: 0x8f663e, roughness: 0.82 }),
  );
  const benchInst = new THREE.InstancedMesh(benchGeo, benchMat, 18);
  benchInst.castShadow = castShadow;
  let bIdx = 0;
  for (let i = 16; i < sampleCount && bIdx < 18; i += 36) {
    if (isBridge(i) || isTunnel(i)) continue;
    const s = samples[i];
    const sideSign = i % 72 === 16 ? 1 : -1;
    const yaw = Math.atan2(s.tangent.x, s.tangent.z);
    dummy.position.copy(s.point).addScaledVector(s.right, sideSign * (sidewalkOuter - 0.72));
    dummy.position.y += 0.19;
    dummy.rotation.set(0, yaw + (sideSign > 0 ? -Math.PI / 2 : Math.PI / 2), 0);
    dummy.scale.set(1, 1, 1);
    dummy.updateMatrix();
    benchInst.setMatrixAt(bIdx++, dummy.matrix);
  }
  benchInst.count = bIdx;
  benchInst.instanceMatrix.needsUpdate = true;
  benchInst.computeBoundingSphere();
  group.add(benchInst);

  // Alpine Lodges, Chalet Houses & Mountain Pit-Stop Station
  const { shopFrontMat, houseFrontMat } = buildSharedRoadsideBuildings(
    group,
    samples,
    [
      { frac: 0.04, side: 1, kind: 'garage', dist: 24.5 },
      { frac: 0.12, side: -1, kind: 'house', dist: 22.5 },
      { frac: 0.39, side: 1, kind: 'shop', dist: 21.8 },
      { frac: 0.46, side: -1, kind: 'house', dist: 22.5 },
      { frac: 0.59, side: 1, kind: 'house', dist: 22.5 },
      { frac: 0.64, side: -1, kind: 'shop', dist: 21.8 },
      { frac: 0.87, side: 1, kind: 'house', dist: 22.5 },
      { frac: 0.94, side: -1, kind: 'garage', dist: 24.5 },
    ],
    sidewalkOuter,
    sampleTerrainInfo,
    isClearOfTrack,
    isClearOfStructures,
    placedStructures,
    textures,
    castShadow,
    trackGeo,
    trackMat,
    'alpine',
  );

  // 7. Dense Alpine Pine Forests, Bushes, Grass Tufts & Granite Cliff Boulders
  let seed = 4242;
  const nextRand = () => {
    seed = (seed * 16807) % 2147483647;
    return (seed - 1) / 2147483646;
  };
  const colorTmp = new THREE.Color();

  const pineCount = 440;
  const pineTrunkGeo = trackGeo(new THREE.CylinderGeometry(0.24, 0.44, 3.4, 7));
  pineTrunkGeo.translate(0, 1.7, 0);
  const pineCanopyGeo = trackGeo(createPineCanopyGeometry());
  const trunkMat = trackMat(
    new THREE.MeshStandardMaterial({ map: textures.barkMap, color: 0x5c432e, roughness: 0.93 }),
  );
  const foliageMat = trackMat(new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 0.86 }));

  const pineTrunkInst = new THREE.InstancedMesh(pineTrunkGeo, trunkMat, pineCount);
  const pineCanopyInst = new THREE.InstancedMesh(pineCanopyGeo, foliageMat, pineCount);
  pineTrunkInst.castShadow = castShadow;
  pineCanopyInst.castShadow = castShadow;
  pineCanopyInst.receiveShadow = true;

  let placedPines = 0;
  let attempts = 0;
  while (placedPines < pineCount && attempts < 3600) {
    attempts++;
    let x = 0;
    let z = 0;
    if (placedPines < 180) {
      const s = samples[Math.floor(nextRand() * sampleCount) % sampleCount];
      const sideSign = nextRand() < 0.5 ? -1 : 1;
      const distOut = sidewalkOuter + 7.5 + nextRand() * 48;
      x = s.point.x + s.right.x * sideSign * distOut;
      z = s.point.z + s.right.z * sideSign * distOut;
    } else {
      const angle = nextRand() * Math.PI * 2;
      const radius = 25 + nextRand() * 470;
      x = Math.cos(angle) * radius;
      z = Math.sin(angle) * radius;
    }
    if (!isClearOfTrack(x, z, sidewalkOuter + 6.5)) continue;
    if (!isClearOfStructures(x, z, 6.2)) continue;

    const terr = sampleTerrainInfo(x, z);
    if (terr.y < -5.5 || terr.y > 54) continue;

    const scale = 0.95 + nextRand() * 0.75;
    dummy.position.set(x, terr.y - 0.15, z);
    dummy.rotation.set(0, nextRand() * Math.PI * 2, 0);
    dummy.scale.set(scale, scale * (0.95 + nextRand() * 0.35), scale);
    dummy.updateMatrix();
    pineTrunkInst.setMatrixAt(placedPines, dummy.matrix);
    pineCanopyInst.setMatrixAt(placedPines, dummy.matrix);

    colorTmp.setHSL(0.28 + nextRand() * 0.08, 0.38 + nextRand() * 0.12, 0.17 + nextRand() * 0.11);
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

  // Broadleaf alpine trees
  const broadCount = 80;
  const broadTrunkGeo = trackGeo(new THREE.CylinderGeometry(0.26, 0.44, 3.0, 7));
  broadTrunkGeo.translate(0, 1.5, 0);
  const broadCanopyGeo = trackGeo(createBroadleafCanopyGeometry());
  const broadTrunkInst = new THREE.InstancedMesh(broadTrunkGeo, trunkMat, broadCount);
  const broadCanopyInst = new THREE.InstancedMesh(broadCanopyGeo, foliageMat, broadCount);
  broadTrunkInst.castShadow = castShadow;
  broadCanopyInst.castShadow = castShadow;
  let placedBroad = 0;
  let broadAtt = 0;
  while (placedBroad < broadCount && broadAtt < 900) {
    broadAtt++;
    const angle = nextRand() * Math.PI * 2;
    const radius = 25 + nextRand() * 340;
    const x = Math.cos(angle) * radius;
    const z = Math.sin(angle) * radius;
    if (!isClearOfTrack(x, z, sidewalkOuter + 6.5)) continue;
    if (!isClearOfStructures(x, z, 5.5)) continue;
    const terr = sampleTerrainInfo(x, z);
    if (terr.y < -4 || terr.y > 32) continue;

    const scale = 0.8 + nextRand() * 0.5;
    dummy.position.set(x, terr.y - 0.15, z);
    dummy.rotation.set(0, nextRand() * Math.PI * 2, 0);
    dummy.scale.set(scale, scale, scale);
    dummy.updateMatrix();
    broadTrunkInst.setMatrixAt(placedBroad, dummy.matrix);
    broadCanopyInst.setMatrixAt(placedBroad, dummy.matrix);
    colorTmp.setHSL(0.24 + nextRand() * 0.08, 0.36, 0.24 + nextRand() * 0.11);
    broadCanopyInst.setColorAt(placedBroad, colorTmp);
    placedBroad++;
  }
  broadTrunkInst.count = placedBroad;
  broadCanopyInst.count = placedBroad;
  broadTrunkInst.instanceMatrix.needsUpdate = true;
  broadCanopyInst.instanceMatrix.needsUpdate = true;
  if (broadCanopyInst.instanceColor) broadCanopyInst.instanceColor.needsUpdate = true;
  broadTrunkInst.computeBoundingSphere();
  broadCanopyInst.computeBoundingSphere();
  group.add(broadTrunkInst, broadCanopyInst);

  // Bushes & Grass Tufts
  const bushCount = 260;
  const bushGeo = trackGeo(createBushGeometry());
  const bushInst = new THREE.InstancedMesh(bushGeo, foliageMat, bushCount);
  let placedBushes = 0;
  let bushAtt = 0;
  while (placedBushes < bushCount && bushAtt < 1800) {
    bushAtt++;
    const s = samples[Math.floor(nextRand() * sampleCount) % sampleCount];
    const sideSign = nextRand() < 0.5 ? -1 : 1;
    const offset = sidewalkOuter + 2.5 + nextRand() * 24;
    const bx = s.point.x + s.right.x * sideSign * offset;
    const bz = s.point.z + s.right.z * sideSign * offset;
    if (!isClearOfTrack(bx, bz, sidewalkOuter + 2.0)) continue;
    if (!isClearOfStructures(bx, bz, 3.2)) continue;
    const terr = sampleTerrainInfo(bx, bz);
    if (terr.y < -6 || terr.y > 40) continue;

    const sc = 0.75 + nextRand() * 0.75;
    dummy.position.set(bx, terr.y - 0.08, bz);
    dummy.rotation.set(0, nextRand() * Math.PI * 2, 0);
    dummy.scale.set(sc, sc * 0.85, sc);
    dummy.updateMatrix();
    bushInst.setMatrixAt(placedBushes, dummy.matrix);
    colorTmp.setHSL(0.24 + nextRand() * 0.08, 0.38, 0.22 + nextRand() * 0.12);
    bushInst.setColorAt(placedBushes, colorTmp);
    placedBushes++;
  }
  bushInst.count = placedBushes;
  bushInst.instanceMatrix.needsUpdate = true;
  if (bushInst.instanceColor) bushInst.instanceColor.needsUpdate = true;
  bushInst.computeBoundingSphere();
  group.add(bushInst);

  const grassCount = 460;
  const grassGeo = trackGeo(createGrassTuftGeometry());
  const grassMat = trackMat(
    new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 0.9, side: THREE.DoubleSide }),
  );
  const grassInst = new THREE.InstancedMesh(grassGeo, grassMat, grassCount);
  let placedGrass = 0;
  let gAtt = 0;
  while (placedGrass < grassCount && gAtt < 2000) {
    gAtt++;
    const s = samples[Math.floor(nextRand() * sampleCount) % sampleCount];
    const sideSign = nextRand() < 0.5 ? -1 : 1;
    const offset = sidewalkOuter + 1.4 + nextRand() * 14;
    const gx = s.point.x + s.right.x * sideSign * offset;
    const gz = s.point.z + s.right.z * sideSign * offset;
    if (!isClearOfTrack(gx, gz, sidewalkOuter + 1.2)) continue;
    if (!isClearOfStructures(gx, gz, 2.2)) continue;
    const terr = sampleTerrainInfo(gx, gz);
    if (terr.y < -4 || terr.y > 35) continue;

    const sc = 0.8 + nextRand() * 0.7;
    dummy.position.set(gx, terr.y - 0.05, gz);
    dummy.rotation.set(0, nextRand() * Math.PI * 2, 0);
    dummy.scale.set(sc, sc * 0.9, sc);
    dummy.updateMatrix();
    grassInst.setMatrixAt(placedGrass, dummy.matrix);
    colorTmp.setHSL(0.22 + nextRand() * 0.08, 0.42, 0.26 + nextRand() * 0.14);
    grassInst.setColorAt(placedGrass, colorTmp);
    placedGrass++;
  }
  grassInst.count = placedGrass;
  grassInst.instanceMatrix.needsUpdate = true;
  if (grassInst.instanceColor) grassInst.instanceColor.needsUpdate = true;
  grassInst.computeBoundingSphere();
  group.add(grassInst);

  // Granite Cliff Boulders (larger dramatic alpine rocks along mountain walls & gorge slopes)
  const rockCount = 190;
  const rockGeo = trackGeo(createNaturalRockGeometry());
  const rockMat = trackMat(
    new THREE.MeshStandardMaterial({ map: textures.stoneNoiseMap, color: 0xffffff, roughness: 0.92, metalness: 0.04 }),
  );
  const rockInst = new THREE.InstancedMesh(rockGeo, rockMat, rockCount);
  rockInst.castShadow = castShadow;
  rockInst.receiveShadow = true;
  let placedRocks = 0;
  let rAtt = 0;
  while (placedRocks < rockCount && rAtt < 1600) {
    rAtt++;
    const angle = nextRand() * Math.PI * 2;
    const radius = 35 + nextRand() * 440;
    const x = Math.cos(angle) * radius;
    const z = Math.sin(angle) * radius;
    if (!isClearOfTrack(x, z, sidewalkOuter + 5.8)) continue;
    if (!isClearOfStructures(x, z, 5.5)) continue;
    const terr = sampleTerrainInfo(x, z);
    if (terr.nearestIdx >= tunnelStartIdx - 8 && terr.nearestIdx <= tunnelEndIdx + 8 && terr.minDist < 26.0) continue;
    const sx = 0.9 + nextRand() * 2.4;
    const sy = 0.7 + nextRand() * 1.8;
    const sz = 0.9 + nextRand() * 2.2;
    dummy.position.set(x, terr.y + sy * 0.18, z);
    dummy.rotation.set(nextRand() * 0.35, nextRand() * Math.PI * 2, nextRand() * 0.35);
    dummy.scale.set(sx, sy, sz);
    dummy.updateMatrix();
    rockInst.setMatrixAt(placedRocks, dummy.matrix);
    const shade = 0.38 + nextRand() * 0.18;
    colorTmp.setRGB(shade + 0.04, shade + 0.02, shade);
    rockInst.setColorAt(placedRocks, colorTmp);
    placedRocks++;
  }
  rockInst.count = placedRocks;
  rockInst.instanceMatrix.needsUpdate = true;
  if (rockInst.instanceColor) rockInst.instanceColor.needsUpdate = true;
  rockInst.computeBoundingSphere();
  group.add(rockInst);

  // Professional Track Branding & Social Media Advertising (Instagram, LinkedIn, KAIF GAMES)
  buildTrackBranding({
    mapId: 'mountain',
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

  const { worldToMinimap, minimapPoints, sampleAtDistance, projectOntoTrack } = createTrackQueryHelpers(
    samples,
    totalLength,
    bounds,
  );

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

    tunnelLampMat.emissiveIntensity = 1.8 + nightWeight * 1.5;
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
    bounds,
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
