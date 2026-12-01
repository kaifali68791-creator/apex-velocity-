import * as THREE from 'three';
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
  createBushGeometry,
  createGrassTuftGeometry,
  createJerseyBarrierGeometry,
  createNaturalRockGeometry,
  createPalmCanopyGeometry,
  createPalmTrunkGeometry,
  createTrackQueryHelpers,
  sampleCurveSamples,
} from '../trackShared';

function shorelineX(z: number): number {
  return 68 + Math.sin(z * 0.013) * 14 + Math.cos(z * 0.0065) * 9;
}

function coastalGroundBase(x: number, z: number): number {
  const shoreX = shorelineX(z);

  // East of shoreline slopes into sandy beach & ocean seabed
  if (x > shoreX - 24) {
    const tBeach = THREE.MathUtils.smoothstep(x, shoreX - 24, shoreX + 38);
    const duneWave = Math.sin(z * 0.032 + x * 0.02) * 0.45;
    return THREE.MathUtils.lerp(2.2 + duneWave, -3.4, tBeach);
  }

  // West of highway rises gently into scenic coastal bluffs & headland hills
  const inlandDist = Math.max(0, -140 - x);
  const headlandClimb = THREE.MathUtils.smoothstep(inlandDist, 20, 340) * 32;
  const wave1 = Math.sin(x * 0.011) * Math.cos(z * 0.011) * 3.8;
  const wave2 = Math.sin(x * 0.024 + 0.9) * Math.sin(z * 0.02) * 1.6;
  const distFromCenter = Math.hypot(x + 95, z);
  const farHills = THREE.MathUtils.smoothstep(distFromCenter, 290, 620) * 26;

  return 1.6 + wave1 + wave2 + headlandClimb + farHills;
}

export function buildCoastalHighwayTrack(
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

  // Scenic coastal loop: long oceanfront highway along East beach, bluff turnaround on West
  const controlPoints = [
    new THREE.Vector3(32, 2.2, -210),
    new THREE.Vector3(36, 2.0, -50),
    new THREE.Vector3(30, 2.4, 130),
    new THREE.Vector3(10, 4.5, 265),
    new THREE.Vector3(-115, 7.5, 295),
    new THREE.Vector3(-230, 9.2, 210),
    new THREE.Vector3(-255, 6.0, 55),
    new THREE.Vector3(-195, 4.2, -90),
    new THREE.Vector3(-220, 6.8, -225),
    new THREE.Vector3(-105, 4.0, -285),
  ];

  const sampleCount = 720;
  const { samples, totalLength, bounds } = sampleCurveSamples(controlPoints, sampleCount);

  const sampleTerrainInfo = (x: number, z: number): { y: number; minDist: number; roadY: number } => {
    let bestDistSq = Infinity;
    let bestRoadY = 2.0;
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
    const naturalY = coastalGroundBase(x, z);
    const blend = THREE.MathUtils.smoothstep(dist, sidewalkOuter - 0.5, sidewalkOuter + 22);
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

  // 1. Road, Curbs, Sidewalks & Sandy Coastal Verge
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

  const sidewalkMat = trackMat(
    new THREE.MeshStandardMaterial({ map: textures.sidewalkMap, roughness: 0.85, metalness: 0.04 }),
  );
  for (const sideSign of [-1, 1]) {
    const pos: number[] = [];
    const uv: number[] = [];
    const idx: number[] = [];
    const r0 = halfWidth + curbWidth;
    const r1 = sidewalkInner;
    const r2 = sidewalkOuter;
    const r3 = sidewalkOuter + 0.55;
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
        const prev = (i - 1) * 4;
        const curr = i * 4;
        for (let seg = 0; seg < 3; seg++) {
          idx.push(prev + seg, prev + seg + 1, curr + seg, prev + seg + 1, curr + seg + 1, curr + seg);
        }
      }
    }
    const swGeo = trackGeo(new THREE.BufferGeometry());
    swGeo.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
    swGeo.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
    swGeo.setIndex(idx);
    swGeo.computeVertexNormals();
    const m = new THREE.Mesh(swGeo, sidewalkMat);
    m.receiveShadow = true;
    group.add(m);
  }

  const shoulderMat = trackMat(
    new THREE.MeshStandardMaterial({
      map: textures.shoulderGravelMap,
      vertexColors: true,
      roughness: 0.94,
      metalness: 0.0,
      polygonOffset: true,
      polygonOffsetFactor: -1,
      polygonOffsetUnits: -1,
    }),
  );
  const shColInner = new THREE.Color(0x9a8f79);
  const shColMid = new THREE.Color(0xb8a378);
  const shColSand = new THREE.Color(0xd2bd8e);
  const shColGrass = new THREE.Color(0x637d41);

  for (const sideSign of [-1, 1]) {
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

      const isOceanSide = p2.x > shorelineX(p2.z) - 34;
      const outerC = isOceanSide ? shColSand : shColGrass;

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
          outerC.r,
          outerC.g,
          outerC.b,
        );
      } else {
        pos.push(p2.x, p2.y, p2.z, p1.x, p1.y, p1.z, p0.x, p0.y, p0.z);
        uv.push(1, vCoord, 0.35, vCoord, 0, vCoord);
        col.push(
          outerC.r,
          outerC.g,
          outerC.b,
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
          idx.push(prev + seg, prev + seg + 1, curr + seg, prev + seg + 1, curr + seg + 1, curr + seg);
        }
      }
    }
    const shGeo = trackGeo(new THREE.BufferGeometry());
    shGeo.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
    shGeo.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
    shGeo.setAttribute('color', new THREE.Float32BufferAttribute(col, 3));
    shGeo.setIndex(idx);
    shGeo.computeVertexNormals();
    const m = new THREE.Mesh(shGeo, shoulderMat);
    m.receiveShadow = true;
    group.add(m);
  }

  // 2. Guardrails, Reflectors, Jersey Barriers & Streetlights
  const railMat = trackMat(
    new THREE.MeshStandardMaterial({ color: 0xa1aab5, roughness: 0.35, metalness: 0.78, side: THREE.DoubleSide }),
  );
  for (const sideSign of [-1, 1]) {
    const pos: number[] = [];
    const idx: number[] = [];
    let ring = 0;
    for (let i = 0; i <= sampleCount; i += 2) {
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
  }

  const { streetLightPositions, railPostMat, lampHeadMat, lampPoolMat, lampPoolInst, lampHaloMat, lampHaloInst } =
    buildSharedStreetlights(group, samples, halfWidth, sidewalkOuter, textures, castShadow, trackGeo, trackMat);

  const dummy = new THREE.Object3D();
  const railPostGeo = trackGeo(new THREE.BoxGeometry(0.14, 0.95, 0.14));
  const railPostsInst = new THREE.InstancedMesh(railPostGeo, railPostMat, 360);
  railPostsInst.castShadow = castShadow;
  const reflectorGeo = trackGeo(new THREE.BoxGeometry(0.08, 0.14, 0.22));
  const reflectorMat = trackMat(
    new THREE.MeshStandardMaterial({ color: 0xfbbf24, emissive: 0xf59e0b, emissiveIntensity: 0.9, roughness: 0.25 }),
  );
  const reflectorInst = new THREE.InstancedMesh(reflectorGeo, reflectorMat, 140);

  let pIdx = 0;
  let refIdx = 0;
  for (let i = 0; i < sampleCount; i += 4) {
    const s = samples[i];
    const yaw = Math.atan2(s.tangent.x, s.tangent.z);
    for (const sideSign of [-1, 1]) {
      if (pIdx < 360) {
        dummy.position.copy(s.point).addScaledVector(s.right, sideSign * (guardrailOffset + 0.08));
        dummy.position.y += 0.42;
        dummy.rotation.set(0, yaw, 0);
        dummy.scale.set(1, 1, 1);
        dummy.updateMatrix();
        railPostsInst.setMatrixAt(pIdx++, dummy.matrix);
      }
      if (i % 12 === 0 && refIdx < 140) {
        dummy.position.copy(s.point).addScaledVector(s.right, sideSign * (guardrailOffset - 0.05));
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

  const jerseyGeo = trackGeo(createJerseyBarrierGeometry());
  const jerseyMat = trackMat(
    new THREE.MeshStandardMaterial({ map: textures.sidewalkMap, color: 0xe2e8f0, roughness: 0.85, metalness: 0.04 }),
  );
  const jerseyInst = new THREE.InstancedMesh(jerseyGeo, jerseyMat, 60);
  let jIdx = 0;
  for (let i = 0; i < sampleCount && jIdx < 60; i += 3) {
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

  // 3. Sculpted Sandy Beach, Coastal Bluffs & Distant Bay Headlands
  const terrainSize = 1850;
  const terrainSegs = 140;
  const terrainGeo = trackGeo(new THREE.PlaneGeometry(terrainSize, terrainSize, terrainSegs, terrainSegs));
  terrainGeo.rotateX(-Math.PI / 2);

  const tPos = terrainGeo.attributes.position;
  const tColors = new Float32Array(tPos.count * 3);
  const colSandDry = new THREE.Color(0xe6d2a2);
  const colSandWet = new THREE.Color(0xb89f72);
  const colGrassCoast = new THREE.Color(0x5d823d);
  const colGrassDry = new THREE.Color(0x8b8a4e);
  const colBluffRock = new THREE.Color(0x887d6d);
  const cTmp = new THREE.Color();

  for (let v = 0; v < tPos.count; v++) {
    const vx = tPos.getX(v);
    const vz = tPos.getZ(v);
    const info = sampleTerrainInfo(vx, vz);
    tPos.setY(v, info.y);

    const shoreX = shorelineX(vz);
    const patch = 0.5 + 0.5 * Math.sin(vx * 0.03 + vz * 0.024);
    cTmp.lerpColors(colGrassCoast, colGrassDry, patch);

    // Smooth golden beach transition near shoreline
    const beachT = THREE.MathUtils.smoothstep(vx, shoreX - 32, shoreX - 10);
    cTmp.lerp(colSandDry, beachT);
    if (info.y < 0.35) {
      cTmp.lerp(colSandWet, THREE.MathUtils.smoothstep(0.35 - info.y, 0, 1.5));
    }
    if (info.y > 14) {
      cTmp.lerp(colBluffRock, THREE.MathUtils.smoothstep(info.y, 14, 34));
    }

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
      normalScale: new THREE.Vector2(0.65, 0.65),
      vertexColors: true,
      roughness: 0.92,
      metalness: 0.02,
    }),
  );
  const terrainMesh = new THREE.Mesh(terrainGeo, terrainMat);
  terrainMesh.receiveShadow = true;
  group.add(terrainMesh);

  // Western Coastal Headland Hills (only wrapping inland West/North/South so ocean East horizon stays wide open!)
  {
    const ridgeSegs = 80;
    const ridgePos: number[] = [];
    const ridgeCol: number[] = [];
    const ridgeIdx: number[] = [];
    for (let i = 0; i <= ridgeSegs; i++) {
      // Sweep from North-East (+65 deg) around West (+180 deg) to South-East (+295 deg)
      const a = THREE.MathUtils.lerp(0.34 * Math.PI, 1.66 * Math.PI, i / ridgeSegs);
      const peakH = 72 + Math.sin(a * 6) * 24 + Math.cos(a * 11) * 14;
      const ix = Math.cos(a) * 660 - 70;
      const iz = Math.sin(a) * 660;
      const ox = Math.cos(a) * 940 - 70;
      const oz = Math.sin(a) * 940;
      const anchorY = coastalGroundBase(ix, iz) - 8;
      ridgePos.push(ix, anchorY, iz, ox, peakH, oz);
      ridgeCol.push(0.42, 0.48, 0.36, 0.56, 0.61, 0.68);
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
      new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.95, metalness: 0.0, side: THREE.DoubleSide }),
    );
    group.add(new THREE.Mesh(rGeo, rMat));
  }

  // 4. Sparkling Animated Ocean Water Shader & Wooden Beach Pier
  const oceanUniforms = {
    uTime: { value: 0 },
    uNight: { value: 0 },
    uSunset: { value: 0 },
    uWetness: { value: 0 },
  };
  const oceanGeo = trackGeo(new THREE.PlaneGeometry(1550, 2150, 96, 96));
  oceanGeo.rotateX(-Math.PI / 2);
  const oceanMat = trackMat(
    new THREE.ShaderMaterial({
      uniforms: oceanUniforms,
      transparent: true,
      vertexShader: /* glsl */ `
        uniform float uTime;
        varying vec3 vWorldPos;
        void main() {
          vec4 wp = modelMatrix * vec4(position, 1.0);
          float swell = sin(wp.x * 0.07 + uTime * 1.45) * 0.14 + cos(wp.z * 0.055 - uTime * 1.1) * 0.11;
          wp.y += swell;
          vWorldPos = wp.xyz;
          gl_Position = projectionMatrix * viewMatrix * wp;
        }
      `,
      fragmentShader: /* glsl */ `
        uniform float uTime;
        uniform float uNight;
        uniform float uSunset;
        uniform float uWetness;
        varying vec3 vWorldPos;

        void main() {
          float shoreX = 68.0 + sin(vWorldPos.z * 0.013) * 14.0 + cos(vWorldPos.z * 0.0065) * 9.0;
          float distOffshore = max(0.0, vWorldPos.x - shoreX);

          // Procedural wave ripples
          float w1 = sin(vWorldPos.x * 0.24 - uTime * 1.9 + sin(vWorldPos.z * 0.08));
          float w2 = cos(vWorldPos.z * 0.21 + uTime * 1.4 + vWorldPos.x * 0.09);
          float ripple = (w1 + w2) * 0.5;

          vec3 shallowDay = vec3(0.11, 0.68, 0.76);
          vec3 deepDay = vec3(0.03, 0.27, 0.56);
          vec3 waterDay = mix(shallowDay, deepDay, smoothstep(0.0, 95.0, distOffshore));

          vec3 shallowSunset = vec3(0.24, 0.48, 0.58);
          vec3 deepSunset = vec3(0.11, 0.17, 0.36);
          vec3 waterSunset = mix(shallowSunset, deepSunset, smoothstep(0.0, 95.0, distOffshore));

          vec3 shallowNight = vec3(0.04, 0.14, 0.24);
          vec3 deepNight = vec3(0.02, 0.06, 0.14);
          vec3 waterNight = mix(shallowNight, deepNight, smoothstep(0.0, 95.0, distOffshore));

          vec3 baseWater = mix(waterDay, waterSunset, uSunset);
          baseWater = mix(baseWater, waterNight, uNight);
          baseWater = mix(baseWater, baseWater * 0.72 + vec3(0.08, 0.11, 0.15), uWetness * 0.45);

          // Specular sun/sunset/moon reflection sparkles on waves
          vec3 viewDir = normalize(cameraPosition - vWorldPos);
          vec3 nrm = normalize(vec3(ripple * 0.14, 1.0, (w2 - w1) * 0.12));
          vec3 sunDir = normalize(mix(vec3(0.58, 0.58, -0.44), vec3(0.84, 0.20, -0.50), uSunset));
          sunDir = normalize(mix(sunDir, vec3(-0.52, 0.56, 0.64), uNight));
          vec3 halfVec = normalize(sunDir + viewDir);
          float spec = pow(max(dot(nrm, halfVec), 0.0), 42.0);
          vec3 specCol = mix(vec3(1.0, 0.96, 0.85), vec3(1.0, 0.58, 0.24), uSunset);
          specCol = mix(specCol, vec3(0.68, 0.82, 1.0), uNight);
          baseWater += specCol * spec * (1.15 - uWetness * 0.65);

          // Gentle white surf foam near sandy shoreline
          float foamBand = 1.0 - smoothstep(1.5, 11.5, abs(vWorldPos.x - (shoreX + 2.5 + sin(vWorldPos.z * 0.08 + uTime * 1.2) * 1.8)));
          float foamBreaks = smoothstep(0.05, 0.75, 0.5 + 0.5 * ripple);
          baseWater = mix(baseWater, mix(vec3(0.92, 0.97, 0.99), vec3(0.35, 0.42, 0.52), uNight * 0.7), foamBand * foamBreaks * 0.62);

          // Distance horizon haze fade
          float fogDist = length(cameraPosition.xz - vWorldPos.xz);
          float alpha = clamp(smoothstep(-3.0, 5.0, vWorldPos.x - shoreX + 4.0) * 0.94, 0.0, 0.96);
          if (fogDist > 920.0) alpha *= 1.0 - smoothstep(920.0, 1200.0, fogDist);

          gl_FragColor = vec4(baseWater, alpha);
        }
      `,
    }),
  );
  const oceanMesh = new THREE.Mesh(oceanGeo, oceanMat);
  oceanMesh.position.set(810, -0.42, 0);
  group.add(oceanMesh);

  // Wooden Coastal Boardwalk Pier extending out over the surf
  {
    const pierGroup = new THREE.Group();
    const pierDeckMat = trackMat(
      new THREE.MeshStandardMaterial({ map: textures.woodFenceMap, color: 0x9c7b56, roughness: 0.86 }),
    );
    const pierDeckGeo = trackGeo(new THREE.BoxGeometry(44, 0.45, 7.2));
    const pierDeck = new THREE.Mesh(pierDeckGeo, pierDeckMat);
    pierDeck.position.set(78, 1.65, 36);
    pierDeck.castShadow = castShadow;
    pierDeck.receiveShadow = true;
    pierGroup.add(pierDeck);

    const pilingGeo = trackGeo(new THREE.CylinderGeometry(0.24, 0.28, 5.4, 7));
    for (let px = 60; px <= 98; px += 6) {
      for (const pz of [33, 39]) {
        const pil = new THREE.Mesh(pilingGeo, pierDeckMat);
        pil.position.set(px, -0.7, pz);
        pierGroup.add(pil);
      }
    }
    group.add(pierGroup);
  }

  // 5. Start/Finish Gantry, Boost Pads, "MADE BY KAIF" Road Markings & Coastal Overhead Highway Signboards
  const boostPads = buildSharedStartAndBoosts(
    group,
    samples,
    roadWidth,
    halfWidth,
    [
      { frac: 0.14, lat: -3.5 },
      { frac: 0.36, lat: 3.4 },
      { frac: 0.62, lat: -3.4 },
      { frac: 0.86, lat: 3.6 },
    ],
    textures,
    castShadow,
    trackGeo,
    trackMat,
  );

  const coastalRoadSpecs: RoadBrandingSpec[] = [
    { frac: 0.07, type: 'instagram', lane: 'right' },
    { frac: 0.24, type: 'linkedin', lane: 'left' },
    { frac: 0.46, type: 'hii_ik', lane: 'left' },
    { frac: 0.67, type: 'instagram', lane: 'right' },
    { frac: 0.78, type: 'linkedin', lane: 'left' },
    { frac: 0.92, type: 'hii_ik', lane: 'right' },
  ];

  const { roadBrandMat, roadInstagramMat, roadLinkedinMat, roadHiiIkMat } = buildSharedRoadBranding(
    group,
    samples,
    totalLength,
    coastalRoadSpecs,
    textures,
    trackGeo,
    trackMat,
  );

  const { hwMainFaceMat, hwSubFaceMat, hwLampMat } = buildSharedHighwaySignboards(
    group,
    samples,
    0.075,
    [0.27, 0.56, 0.84],
    textures.coastalMainSignMap,
    textures.coastalSubSignMap,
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
    [0.05, 0.26, 0.52, 0.78],
    [0.18, 0.41, 0.66, 0.91],
    [0.11, 0.49, 0.81],
  );

  // Roadside Benches along Coastal Sidewalk
  const benchGeo = trackGeo(createBenchGeometry());
  const benchMat = trackMat(
    new THREE.MeshStandardMaterial({ map: textures.woodFenceMap, color: 0xa47d54, roughness: 0.82 }),
  );
  const benchInst = new THREE.InstancedMesh(benchGeo, benchMat, 22);
  benchInst.castShadow = castShadow;
  let bIdx = 0;
  for (let i = 18; i < sampleCount && bIdx < 22; i += 30) {
    const s = samples[i];
    const sideSign = i % 60 === 18 ? 1 : -1;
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

  // Coastal Cafes, Seaside Villas & Service Station
  const { shopFrontMat, houseFrontMat } = buildSharedRoadsideBuildings(
    group,
    samples,
    [
      { frac: 0.05, side: 1, kind: 'shop', dist: 21.8 },
      { frac: 0.14, side: 1, kind: 'house', dist: 22.4 },
      { frac: 0.22, side: 1, kind: 'shop', dist: 21.8 },
      { frac: 0.31, side: -1, kind: 'house', dist: 22.4 },
      { frac: 0.45, side: 1, kind: 'garage', dist: 24.5 },
      { frac: 0.58, side: -1, kind: 'shop', dist: 21.8 },
      { frac: 0.67, side: 1, kind: 'house', dist: 22.4 },
      { frac: 0.76, side: -1, kind: 'house', dist: 22.4 },
      { frac: 0.89, side: 1, kind: 'shop', dist: 21.8 },
      { frac: 0.95, side: 1, kind: 'garage', dist: 24.5 },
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
    'coastal',
  );

  // 6. Swaying Coconut Palm Trees, Coastal Vegetation & Beach Rocks
  let seed = 7771;
  const nextRand = () => {
    seed = (seed * 16807) % 2147483647;
    return (seed - 1) / 2147483646;
  };
  const colorTmp = new THREE.Color();

  const palmCount = 260;
  const palmTrunkGeo = trackGeo(createPalmTrunkGeometry());
  const palmCanopyGeo = trackGeo(createPalmCanopyGeometry());
  const palmTrunkMat = trackMat(
    new THREE.MeshStandardMaterial({ map: textures.palmBarkMap, color: 0xffffff, roughness: 0.9 }),
  );
  const palmFrondMat = trackMat(
    new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 0.78, side: THREE.DoubleSide }),
  );
  const palmTrunkInst = new THREE.InstancedMesh(palmTrunkGeo, palmTrunkMat, palmCount);
  const palmCanopyInst = new THREE.InstancedMesh(palmCanopyGeo, palmFrondMat, palmCount);
  palmTrunkInst.castShadow = castShadow;
  palmCanopyInst.castShadow = castShadow;
  palmCanopyInst.receiveShadow = true;

  let placedPalms = 0;
  let palmAtt = 0;
  while (placedPalms < palmCount && palmAtt < 3000) {
    palmAtt++;
    let x = 0;
    let z = 0;
    if (placedPalms < 130) {
      const s = samples[Math.floor(nextRand() * sampleCount) % sampleCount];
      const sideSign = nextRand() < 0.5 ? -1 : 1;
      const distOut = sidewalkOuter + 4.5 + nextRand() * 24;
      x = s.point.x + s.right.x * sideSign * distOut;
      z = s.point.z + s.right.z * sideSign * distOut;
    } else {
      const angle = nextRand() * Math.PI * 2;
      const radius = 20 + nextRand() * 340;
      x = Math.cos(angle) * radius - 45;
      z = Math.sin(angle) * radius;
    }
    if (x > shorelineX(z) - 6) continue; // Keep palms on beach/land, not underwater!
    if (!isClearOfTrack(x, z, sidewalkOuter + 3.4)) continue;
    if (!isClearOfStructures(x, z, 5.5)) continue;

    const terr = sampleTerrainInfo(x, z);
    if (terr.y < 0.1 || terr.y > 26) continue;

    const scale = 0.8 + nextRand() * 0.55;
    dummy.position.set(x, terr.y - 0.15, z);
    dummy.rotation.set(0, nextRand() * Math.PI * 2, 0);
    dummy.scale.set(scale, scale * (0.9 + nextRand() * 0.25), scale);
    dummy.updateMatrix();
    palmTrunkInst.setMatrixAt(placedPalms, dummy.matrix);
    palmCanopyInst.setMatrixAt(placedPalms, dummy.matrix);

    colorTmp.setHSL(0.24 + nextRand() * 0.08, 0.48 + nextRand() * 0.14, 0.27 + nextRand() * 0.12);
    palmCanopyInst.setColorAt(placedPalms, colorTmp);
    placedPalms++;
  }
  palmTrunkInst.count = placedPalms;
  palmCanopyInst.count = placedPalms;
  palmTrunkInst.instanceMatrix.needsUpdate = true;
  palmCanopyInst.instanceMatrix.needsUpdate = true;
  if (palmCanopyInst.instanceColor) palmCanopyInst.instanceColor.needsUpdate = true;
  palmTrunkInst.computeBoundingSphere();
  palmCanopyInst.computeBoundingSphere();
  group.add(palmTrunkInst, palmCanopyInst);

  // Coastal Bushes & Dune Grass Tufts
  const bushCount = 220;
  const bushGeo = trackGeo(createBushGeometry());
  const foliageMat = trackMat(new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 0.85 }));
  const bushInst = new THREE.InstancedMesh(bushGeo, foliageMat, bushCount);
  let placedBushes = 0;
  let bAtt = 0;
  while (placedBushes < bushCount && bAtt < 1600) {
    bAtt++;
    const s = samples[Math.floor(nextRand() * sampleCount) % sampleCount];
    const sideSign = nextRand() < 0.5 ? -1 : 1;
    const offset = sidewalkOuter + 2.2 + nextRand() * 20;
    const bx = s.point.x + s.right.x * sideSign * offset;
    const bz = s.point.z + s.right.z * sideSign * offset;
    if (bx > shorelineX(bz) - 5) continue;
    if (!isClearOfTrack(bx, bz, sidewalkOuter + 1.5)) continue;
    if (!isClearOfStructures(bx, bz, 3.2)) continue;
    const terr = sampleTerrainInfo(bx, bz);
    if (terr.y < 0.1) continue;

    const sc = 0.75 + nextRand() * 0.7;
    dummy.position.set(bx, terr.y - 0.08, bz);
    dummy.rotation.set(0, nextRand() * Math.PI * 2, 0);
    dummy.scale.set(sc, sc * 0.85, sc);
    dummy.updateMatrix();
    bushInst.setMatrixAt(placedBushes, dummy.matrix);
    colorTmp.setHSL(0.22 + nextRand() * 0.09, 0.42, 0.28 + nextRand() * 0.12);
    bushInst.setColorAt(placedBushes, colorTmp);
    placedBushes++;
  }
  bushInst.count = placedBushes;
  bushInst.instanceMatrix.needsUpdate = true;
  if (bushInst.instanceColor) bushInst.instanceColor.needsUpdate = true;
  bushInst.computeBoundingSphere();
  group.add(bushInst);

  const grassCount = 380;
  const grassGeo = trackGeo(createGrassTuftGeometry());
  const grassMat = trackMat(
    new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 0.9, side: THREE.DoubleSide }),
  );
  const grassInst = new THREE.InstancedMesh(grassGeo, grassMat, grassCount);
  let placedGrass = 0;
  let gAtt = 0;
  while (placedGrass < grassCount && gAtt < 1800) {
    gAtt++;
    const s = samples[Math.floor(nextRand() * sampleCount) % sampleCount];
    const sideSign = nextRand() < 0.5 ? -1 : 1;
    const offset = sidewalkOuter + 1.4 + nextRand() * 14;
    const gx = s.point.x + s.right.x * sideSign * offset;
    const gz = s.point.z + s.right.z * sideSign * offset;
    if (gx > shorelineX(gz) - 2) continue;
    if (!isClearOfTrack(gx, gz, sidewalkOuter + 1.0)) continue;
    if (!isClearOfStructures(gx, gz, 2.2)) continue;
    const terr = sampleTerrainInfo(gx, gz);
    if (terr.y < 0.0) continue;

    const sc = 0.8 + nextRand() * 0.7;
    dummy.position.set(gx, terr.y - 0.05, gz);
    dummy.rotation.set(0, nextRand() * Math.PI * 2, 0);
    dummy.scale.set(sc, sc * 0.9, sc);
    dummy.updateMatrix();
    grassInst.setMatrixAt(placedGrass, dummy.matrix);
    colorTmp.setHSL(0.18 + nextRand() * 0.1, 0.44, 0.34 + nextRand() * 0.14);
    grassInst.setColorAt(placedGrass, colorTmp);
    placedGrass++;
  }
  grassInst.count = placedGrass;
  grassInst.instanceMatrix.needsUpdate = true;
  if (grassInst.instanceColor) grassInst.instanceColor.needsUpdate = true;
  grassInst.computeBoundingSphere();
  group.add(grassInst);

  // Coastal Jetty & Shoreline Boulders
  const rockCount = 130;
  const rockGeo = trackGeo(createNaturalRockGeometry());
  const rockMat = trackMat(
    new THREE.MeshStandardMaterial({ map: textures.stoneNoiseMap, color: 0xffffff, roughness: 0.92, metalness: 0.04 }),
  );
  const rockInst = new THREE.InstancedMesh(rockGeo, rockMat, rockCount);
  rockInst.castShadow = castShadow;
  rockInst.receiveShadow = true;
  let placedRocks = 0;
  let rAtt = 0;
  while (placedRocks < rockCount && rAtt < 1400) {
    rAtt++;
    const x = -320 + nextRand() * 440;
    const z = -340 + nextRand() * 680;
    if (!isClearOfTrack(x, z, sidewalkOuter + 5.0)) continue;
    if (!isClearOfStructures(x, z, 5.0)) continue;
    const terr = sampleTerrainInfo(x, z);
    if (terr.y < -1.2) continue;

    const sx = 0.8 + nextRand() * 2.0;
    const sy = 0.55 + nextRand() * 1.25;
    const sz = 0.8 + nextRand() * 1.9;
    dummy.position.set(x, terr.y + sy * 0.18, z);
    dummy.rotation.set(nextRand() * 0.35, nextRand() * Math.PI * 2, nextRand() * 0.35);
    dummy.scale.set(sx, sy, sz);
    dummy.updateMatrix();
    rockInst.setMatrixAt(placedRocks, dummy.matrix);
    const shade = 0.44 + nextRand() * 0.18;
    colorTmp.setRGB(shade + 0.06, shade + 0.03, shade - 0.02);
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
    mapId: 'coastal',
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

    oceanUniforms.uTime.value = timeSec;
    oceanUniforms.uNight.value = nightWeight;
    oceanUniforms.uSunset.value = sunsetWeight;
    oceanUniforms.uWetness.value = wetness;

    for (const rMat of [roadBrandMat, roadInstagramMat, roadLinkedinMat, roadHiiIkMat]) {
      rMat.roughness = THREE.MathUtils.lerp(0.56, 0.22, wetness);
      rMat.envMapIntensity = 1.1 + wetness * 0.75 + nightWeight * 0.25;
      rMat.opacity = THREE.MathUtils.lerp(0.94, 0.85, wetness);
    }

    curbMat.roughness = THREE.MathUtils.lerp(0.76, 0.28, wetness);
    sidewalkMat.roughness = THREE.MathUtils.lerp(0.85, 0.32, wetness);
    sidewalkMat.envMapIntensity = 1.0 + wetness * 0.65;
    shoulderMat.roughness = THREE.MathUtils.lerp(0.94, 0.65, wetness);
    terrainMat.roughness = THREE.MathUtils.lerp(0.92, 0.7, wetness);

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
